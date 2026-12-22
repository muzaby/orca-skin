// 0364 AT-01 · R-01 — 처리기가 ACP 만 읽어도 저장되는 행과 새 대화 창에 남는 대화는 정한 결과와 같다(보호 시험 · 설계 턴
// 작성, 구현자 수정 불가).
//
// 0359 · 0360 과 같은 조립(하네스 — Claude 어댑터(SDK 흉내) · 처리기 · 턴 조정자 · 세션 발행기 · 저장 송신기 → 실제 저장
// 수신기 · 기록기 · 가짜 DB)으로 `TURN_SCENARIOS` 를 돌린다. 창은 사용자가 새 대화에서 첫 입력을 보낸 직후의 상태(세션 id 가
// 없는 초안 · 보류 버블)에서 시작해 송신기가 중계한 프레임을 실제 화면 store 에 차례로 넣는다.
// - DB 행(세션 · 메시지 · 파트 · 실패 · 사용량)과 창 대화(세션 키 · 메시지 · 오류 · 진행 표시가 바뀐 차례)는 골든과 같다.
// - 골든은 기준 트리(5871cdf)에서 뜬 값이고, 결과를 일부러 바꾼 시나리오만 새 계약의 값이다 — 목록과 이유는 plan §8-B.
// - 턴은 던지지 않고, 저장 실패 · 발행 단계 실패가 없다.

import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import type { SDKUserMessage } from '@anthropic-ai/claude-agent-sdk'

type HookMatcher = {
  hooks: Array<(input: unknown, id: undefined, options: { signal: AbortSignal }) => unknown>
}
const sdk = vi.hoisted(() => ({
  script: [] as Array<(uuid: string) => unknown[]>,
  turn: 0,
  interrupt: () => {}
}))

vi.mock('@anthropic-ai/claude-agent-sdk', () => ({
  query: (args: {
    prompt: AsyncIterable<SDKUserMessage>
    options?: { hooks?: Record<string, HookMatcher[]> }
  }) => ({
    async *[Symbol.asyncIterator]() {
      // 앞에 낸 메시지가 처리기 · 조정자 · 송신기를 모두 지날 때까지 양보한다.
      const settled = async (): Promise<void> => {
        for (let index = 0; index < 20; index += 1)
          await new Promise((resolve) => setImmediate(resolve))
      }
      for await (const message of args.prompt) {
        const step = sdk.script[sdk.turn++]
        if (!step) throw new Error('대본에 없는 입력')
        for (const item of step(String(message.uuid))) {
          if (item instanceof Error) throw item
          const directive = item as {
            $hook?: object
            $interrupt?: true
            $end?: true
          }
          if (directive.$end) return
          if (directive.$interrupt) {
            await settled()
            sdk.interrupt()
            await settled()
          } else if (directive.$hook) {
            for (const matcher of args.options?.hooks?.UserPromptSubmit ?? [])
              for (const hook of matcher.hooks)
                await hook(
                  {
                    hook_event_name: 'UserPromptSubmit',
                    session_id: 's1',
                    ...directive.$hook
                  },
                  undefined,
                  { signal: new AbortController().signal }
                )
          } else yield item
        }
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
import {
  chatReducer,
  initialChatState
} from '../../src/renderer/src/features/chat/reducer/chatReducer'
import { ingestChatEvent, useChatStore } from '../../src/renderer/src/features/chat/store/chatStore'
import {
  flushRaf,
  installChatStoreHarness
} from '../../src/renderer/src/features/chat/store/chatStore.testHarness'
import {
  rowLines,
  TURN_SCENARIOS,
  windowLines,
  type TurnScenario
} from './processor-turns.testfixture'
import { runClaudeTurns } from './session-events-harness.testfixture'
import { createFakeStore, createPeerLink, stable } from './session-events-storage.testfixture'

const GOLDEN = JSON.parse(
  readFileSync(new URL('./processor-turns.golden.json', import.meta.url), 'utf8')
) as Record<string, { rows: string[]; window: string[] }>

const DRAFT = 'draft:0364'

// 새 대화에서 첫 입력을 보낸 창에 프레임을 넣고, 남은 대화를 읽는다.
function windowAfter(scenario: TurnScenario, frames: readonly unknown[]): Record<string, unknown> {
  installChatStoreHarness()
  const first = scenario.turns[0]!
  useChatStore.setState({
    sessions: {
      [DRAFT]: {
        clientKey: DRAFT,
        session: chatReducer(
          { ...initialChatState, agentKind: scenario.agentKind, cwd: '/repo' },
          {
            type: 'APPEND_COMMITTED_USER_MESSAGE',
            text: first.text,
            clientId: first.id,
            pending: true
          }
        ),
        live: { text: '', reasoning: '', reasoningVisible: false },
        subagentMeta: {},
        pendingSteer: []
      }
    },
    activeKey: DRAFT,
    pendingNewChatKey: DRAFT
  } as never)
  const progress: boolean[] = []
  for (const frame of frames) {
    ingestChatEvent(structuredClone(frame) as never)
    flushRaf()
    const entries = Object.values(useChatStore.getState().sessions)
    const working = entries.some((entry) => entry.session.inflight)
    if (progress.at(-1) !== working) progress.push(working)
  }
  flushRaf()
  return Object.fromEntries(
    Object.entries(useChatStore.getState().sessions).map(([key, entry]) => [
      key,
      {
        messages: entry.session.messages,
        error: entry.session.error ?? null,
        live: { text: entry.live.text, reasoning: entry.live.reasoning },
        progress
      }
    ])
  )
}

describe('0364 AT-01 저장과 화면', () => {
  it('골든은 시나리오마다 하나다', () => {
    expect(Object.keys(GOLDEN).sort()).toEqual(Object.keys(TURN_SCENARIOS).sort())
  })

  for (const [name, scenario] of Object.entries(TURN_SCENARIOS)) {
    it(`${name} — DB 에 남는 행과 창에 남는 대화는 골든과 같다`, async () => {
      sdk.script = scenario.turns.map((turn) => turn.sdk)
      sdk.turn = 0
      const store = createFakeStore()
      const notified: unknown[] = []
      const receiver = createPersistenceReceiver({
        db: store.db,
        usage: () => store.usage as never,
        notifyAgent: (method, payload) => notified.push({ method, payload })
      })
      const run = await runClaudeTurns({
        link: createPeerLink(receiver).link,
        acpClient: { update: () => undefined, extension: () => undefined },
        agentKind: scenario.agentKind,
        cwd: 'C:/oo/0364',
        prompts: scenario.turns.map(({ id, text }) => ({ id, text })),
        background: { publish: () => undefined },
        onTurn: ({ interrupt }) => {
          sdk.interrupt = interrupt
        },
        ...(scenario.listen ? { listen: true } : {}),
        ...(scenario.settle ? { settle: true } : {})
      })
      expect(run.failures).toEqual([])
      expect(notified).toEqual([])
      const left = stable({
        rows: store.snapshot() as unknown as Record<string, unknown>,
        window: windowAfter(scenario, run.screen)
      })
      expect({
        rows: rowLines(left.rows),
        window: windowLines(left.window)
      }).toEqual(GOLDEN[name])
    })
  }
})
