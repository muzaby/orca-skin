// 0359 AT-01 · R-01 — 저장 결과는 그대로이고 저장 스트림은 세션 이벤트다(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
//
// 실제 처리기 · Claude 어댑터(SDK 흉내) · 턴 조정자 · 세션 발행기 · 저장 송신기(조립은 하네스)를 실제 저장 수신기 · 기록기에
// 피어 링크(구조화 복제)로 잇고 기록기 아래에 가짜 DB 를 둔다. 시나리오마다
// - 이벤트를 싣는 저장 프레임(`turn.event` · `turn.artifactEvent` · `turn.failureEvent`)의 페이로드는 세션 이벤트(`event`)다
//   — 옛 이벤트(`ev`)를 싣지 않는다(T-06).
// - 저장이 실패하지 않고, DB 에 남는 행(세션 · 메시지 · 파트 · 실패 · 사용량 연결)은 기준 트리(53c385d2f)에서
//   같은 입력으로 뜬 골든과 같다(T-05 · D-004 — DB 형식 그대로).

import { readFileSync } from 'node:fs'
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
  SESSION_EVENT_TYPES,
  stable,
  type StorageSnapshot
} from './session-events-storage.testfixture'

const GOLDEN = JSON.parse(
  readFileSync(new URL('./session-events-storage.golden.json', import.meta.url), 'utf8')
) as Record<string, StorageSnapshot>

const CWD = 'C:/oo/0359'

describe('0359 AT-01 저장 결과', () => {
  it('골든은 시나리오마다 하나다', () => {
    expect(Object.keys(GOLDEN).sort()).toEqual(Object.keys(SCENARIOS).sort())
  })

  for (const [name, scenario] of Object.entries(SCENARIOS)) {
    it(`${name} — 저장 프레임은 세션 이벤트이고 DB 에 남는 행은 지금 길과 같다`, async () => {
      sdk.script = scenario.turns.map((turn) => turn.sdk)
      sdk.turn = 0
      const store = createFakeStore()
      const notified: unknown[] = []
      const receiver = createPersistenceReceiver({
        db: store.db,
        usage: () => store.usage as never,
        notifyAgent: (method, payload) => notified.push({ method, payload })
      })
      const peer = createPeerLink(receiver)
      const run = await runClaudeTurns({
        link: peer.link,
        acpClient: { update: () => undefined, extension: () => undefined },
        agentKind: scenario.agentKind,
        cwd: CWD,
        prompts: scenario.turns.map(({ id, text }) => ({ id, text }))
      })

      expect(run.failures).toEqual([])
      expect(notified).toEqual([])
      const events = peer.frames.filter((frame) => EVENT_METHODS.has(frame.method))
      expect(events.length).toBeGreaterThan(0)
      for (const frame of events) {
        expect(frame.payload).not.toHaveProperty('ev')
        const event = frame.payload.event as { type?: unknown; sessionId?: unknown } | undefined
        expect(SESSION_EVENT_TYPES).toContain(event?.type)
        expect(typeof event?.sessionId).toBe('string')
      }
      expect(stable(store.snapshot())).toEqual(GOLDEN[name])
    })
  }
})
