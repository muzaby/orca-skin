// 0360 IT-01 · AR-01 — 창이 받는 ACP 는 처리기가 받은 그 값이고 저장과 같다(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
//
// 0359 와 같은 조립으로 시나리오를 돌리고 세 열을 대조한다(D-001 · T-01).
// - 창 프레임이 실은 `{ sessionId, acp }` 열 = 처리기 client 안쪽이 받은 `{ sessionId, update }` 열(확장 갱신 제외) — 값을
//   고치거나 새로 만들지 않고 받은 차례 그대로, 빠짐없이.
// - 창 열 = 저장 프레임이 실은 열 — 화면과 저장은 같은 세션 이벤트를 받는다.
// - 창의 수명 끝은 idle 하나다: 시나리오마다 채널 세션의 끝 사유 있는 idle 이 턴마다 한 번, 마지막 프레임 가까이에 있다.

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
  SCENARIOS,
  SESSION_ID
} from './session-events-storage.testfixture'

type Carried = { sessionId: string; update: unknown }

const carried = (events: unknown[]): Carried[] =>
  events.flatMap((value) => {
    const event = value as { sessionId?: string; acp?: unknown } | undefined
    return event?.acp === undefined
      ? []
      : [{ sessionId: String(event.sessionId), update: event.acp }]
  })

describe('0360 IT-01 창 단일 원천', () => {
  for (const [name, scenario] of Object.entries(SCENARIOS)) {
    it(`${name} — 창의 ACP 열 = 처리기가 받은 열 = 저장의 ACP 열`, async () => {
      sdk.script = scenario.turns.map((turn) => turn.sdk)
      sdk.turn = 0
      const received: Carried[] = []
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

      const screen = carried(run.screen)
      const stored = carried(
        peer.frames
          .filter((frame) => EVENT_METHODS.has(frame.method))
          .map((frame) => frame.payload.event)
      )
      expect(screen).toEqual(received)
      expect(screen).toEqual(stored)

      const ends = screen.filter(({ sessionId, update }) => {
        const u = update as { sessionUpdate?: string; state?: string; stopReason?: string }
        return (
          sessionId === SESSION_ID &&
          u.sessionUpdate === 'state_update' &&
          u.state === 'idle' &&
          u.stopReason !== undefined
        )
      })
      expect(ends).toHaveLength(scenario.turns.length)
    })
  }
})
