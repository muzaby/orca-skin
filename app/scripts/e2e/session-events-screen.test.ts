// 0360 AT-01 · R-01 — 화면에 남는 대화는 그대로이고 창 채팅 통지는 세션 이벤트다(보호 시험 · 설계 턴 작성, 구현자 수정
// 불가).
//
// 0359 와 같은 조립(하네스 — 처리기 · Claude 어댑터(SDK 흉내) · 턴 조정자 · 세션 발행기 · 저장 송신기 → 실제 저장 수신기 ·
// 기록기 · 가짜 DB)으로 시나리오를 돌리고, 송신기가 창으로 중계한 프레임을 실제 화면 store(`ingestChatEvent`)에 넣는다.
// - 창 프레임은 모두 세션 이벤트다(이름 열다섯 중 하나) — 옛 이벤트를 창으로 보내지 않는다(D-001 · D-007).
// - 턴이 끝난 뒤 화면 대화(메시지 · 파트) · 진행 표시 · 오류는 기준 트리(b8e535f33)에서 같은 입력으로 뜬 골든과
//   같다(D-002 — 화면이 ACP 값을 직접 읽어도 보이는 대화는 같다).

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
import { initialChatState } from '../../src/renderer/src/features/chat/reducer/chatReducer'
import { ingestChatEvent, useChatStore } from '../../src/renderer/src/features/chat/store/chatStore'
import {
  flushRaf,
  installChatStoreHarness
} from '../../src/renderer/src/features/chat/store/chatStore.testHarness'
import { runClaudeTurns } from './session-events-harness.testfixture'
import {
  createFakeStore,
  createPeerLink,
  SCENARIOS,
  SESSION_EVENT_TYPES,
  stable
} from './session-events-storage.testfixture'

const GOLDEN = JSON.parse(
  readFileSync(new URL('./session-events-screen.golden.json', import.meta.url), 'utf8')
) as Record<string, unknown>

describe('0360 AT-01 화면 결과', () => {
  it('골든은 시나리오마다 하나다', () => {
    expect(Object.keys(GOLDEN).sort()).toEqual(Object.keys(SCENARIOS).sort())
  })

  for (const [name, scenario] of Object.entries(SCENARIOS)) {
    it(`${name} — 창 프레임은 세션 이벤트이고 화면에 남는 대화는 지금 길과 같다`, async () => {
      sdk.script = scenario.turns.map((turn) => turn.sdk)
      sdk.turn = 0
      const store = createFakeStore()
      const receiver = createPersistenceReceiver({
        db: store.db,
        usage: () => store.usage as never,
        notifyAgent: () => undefined
      })
      const peer = createPeerLink(receiver)
      const run = await runClaudeTurns({
        link: peer.link,
        acpClient: { update: () => undefined, extension: () => undefined },
        agentKind: scenario.agentKind,
        cwd: 'C:/oo/0359',
        prompts: scenario.turns.map(({ id, text }) => ({ id, text }))
      })
      expect(run.failures).toEqual([])
      expect(run.screen.length).toBeGreaterThan(0)
      for (const frame of run.screen) {
        const event = frame as { type?: unknown; sessionId?: unknown }
        expect(SESSION_EVENT_TYPES).toContain(event.type)
        expect(typeof event.sessionId).toBe('string')
      }

      installChatStoreHarness()
      useChatStore.setState({
        sessions: {
          s1: {
            session: {
              ...initialChatState,
              sessionId: 's1',
              agentKind: scenario.agentKind,
              cwd: '/repo'
            },
            live: { text: '', reasoning: '', reasoningVisible: false },
            subagentMeta: {}
          }
        },
        activeKey: 's1'
      } as never)
      for (const frame of run.screen) {
        ingestChatEvent(structuredClone(frame) as never)
        flushRaf()
      }
      flushRaf()
      const entry = useChatStore.getState().sessions.s1!
      expect(
        stable({
          messages: entry.session.messages,
          inflight: entry.session.inflight,
          error: entry.session.error ?? null
        })
      ).toEqual(GOLDEN[name])
    })
  }
})
