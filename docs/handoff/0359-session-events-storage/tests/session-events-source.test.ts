// 0359 IT-01 · AR-01 — 저장의 ACP 는 처리기가 받은 그 값이다(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
//
// AT-01 과 같은 조립(하네스)과 시나리오로, 처리기 client 의 안쪽이 받은 ACP 갱신(`session/update` — 확장 갱신 제외)과
// 저장 프레임의 세션 이벤트가 실은 ACP 값을 대조한다(T-01 · T-07).
// - 저장 프레임이 실은 `{ sessionId, acp }` 열은 처리기가 받은 `{ sessionId, update }` 열과 같다 — 값을 고치거나 새로
//   만들지 않고, 받은 차례 그대로, 빠짐없이 싣는다(이 시나리오들에는 처리기가 흡수하는 이벤트가 없다).
// - 짝 장치(T-03): DB 의 어시스턴트 메시지 묶음 키 집합(메시지 행 · 실패 영수증)은 화면 중계 이벤트의 어시스턴트 메시지 묶음
//   키 집합과 같다.
//
// 0360 S-12 정정(설계 턴): 창 중계가 옛 이벤트에서 세션 이벤트로 바뀐다(0360 D-001). 화면 쪽 메시지 묶음 키는 두 모양에서
// 모두 읽는다 — 옛 이벤트는 `messageKey`, 세션 이벤트는 `oo.messageKey`. 판정(DB 키 집합 = 화면 키 집합)은 그대로다.

import { describe, expect, it, vi } from 'vitest'
import type { SDKUserMessage } from '@anthropic-ai/claude-agent-sdk'

const sdk = vi.hoisted(() => ({ script: [] as Array<(uuid: string) => unknown[]>, turn: 0 }))

vi.mock('@anthropic-ai/claude-agent-sdk', () => ({
  query: (args: { prompt: AsyncIterable<SDKUserMessage> }) => ({
    async *[Symbol.asyncIterator]() {
      for await (const message of args.prompt) {
        const step = sdk.script[sdk.turn++]
        if (!step) throw new Error('대본에 없는 입력')
        for (const item of step(String(message.uuid))) yield item
      }
    },
    setPermissionMode: async () => {},
    setModel: async () => {},
    applyFlagSettings: async () => {},
    interrupt: async () => undefined
  })
}))
vi.mock('../../src/node/infra/ipc/send', () => ({ sendChatEvent: vi.fn() }))

import { createPersistenceReceiver } from '../../src/data/app/data-host/persistence-receiver'
import { runClaudeTurns } from './session-events-harness.testfixture'
import {
  createFakeStore,
  createPeerLink,
  EVENT_METHODS,
  SCENARIOS
} from './session-events-storage.testfixture'

const assistantKeys = (keys: Iterable<unknown>): string[] =>
  [
    ...new Set(
      [...keys].filter((key): key is string => typeof key === 'string' && key.startsWith('a:'))
    )
  ].sort()

describe('0359 IT-01 단일 원천', () => {
  for (const [name, scenario] of Object.entries(SCENARIOS)) {
    it(`${name} — 저장 프레임의 ACP 는 처리기가 받은 갱신 열 그대로이고 메시지 묶음 키는 화면과 같다`, async () => {
      sdk.script = scenario.turns.map((turn) => turn.sdk)
      sdk.turn = 0
      const received: Array<{ sessionId: string; update: unknown }> = []
      const store = createFakeStore()
      const receiver = createPersistenceReceiver({
        db: store.db,
        usage: () => store.usage as never,
        notifyAgent: () => undefined
      })
      const peer = createPeerLink(receiver)
      const run = await runClaudeTurns({
        link: peer.link,
        acpClient: {
          update: (notification) =>
            received.push(
              structuredClone({ sessionId: notification.sessionId, update: notification.update })
            ),
          extension: () => undefined
        },
        agentKind: scenario.agentKind,
        cwd: 'C:/oo/0359',
        prompts: scenario.turns.map(({ id, text }) => ({ id, text }))
      })

      expect(run.failures).toEqual([])
      expect(received.length).toBeGreaterThan(0)
      const stored = peer.frames.flatMap((frame) => {
        if (!EVENT_METHODS.has(frame.method)) return []
        const event = frame.payload.event as { sessionId: string; acp?: unknown } | undefined
        return event?.acp === undefined ? [] : [{ sessionId: event.sessionId, update: event.acp }]
      })
      expect(stored).toEqual(received)

      const screen = assistantKeys(
        run.screen.map((ev) => {
          const shown = ev as { messageKey?: unknown; oo?: { messageKey?: unknown } }
          return shown.messageKey ?? shown.oo?.messageKey
        })
      )
      const snapshot = store.snapshot()
      const db = assistantKeys([
        ...snapshot.messages
          .filter((message) => message.role === 'assistant')
          .map((message) => message.messageKey),
        ...snapshot.failures.map(
          (row) =>
            (row as { failure?: { assistantMessageKey?: unknown } }).failure?.assistantMessageKey
        )
      ])
      expect(db.length).toBeGreaterThan(0)
      expect(db).toEqual(screen)
    })
  }
})
