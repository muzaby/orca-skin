// 0363 AT-01 · R-01 — 백그라운드 기록과 패널은 그대로이고 기록 · 창 페이로드는 세션 이벤트다(보호 시험 · 설계 턴 작성,
// 구현자 수정 불가).
//
// 0359 와 같은 조립(하네스 — 처리기 · Claude 어댑터(SDK 흉내) · 턴 조정자 · 세션 발행기 · 저장 송신기)에 백그라운드
// 경로(하네스 `background`)를 더해 실제 저장 수신기 · 기록기 · 실제 기록 질의(`BackgroundTaskQueries`) · 가짜 기록 DB 로
// 잇고, 창으로 방송된 통지를 실제 패널 store(`ingestBackgroundEvent`)에 넣는다.
// - 기록 요청(`provider.event`)의 페이로드는 사실 세션 이벤트(작업 · 도구 호출 · 제어 → `session.task`, 실시간 목록 ·
//   연결 → `session.state`, `oo.backgroundFact` 하나 · ACP 값 없음) 또는 하네스 원본 기록(`provider.message`)이다.
// - 창 통지는 사실 세션 이벤트뿐이고(원본은 창으로 가지 않는다), 그 사실은 기록된 사실 행과 같은 차례 · 같은 값이다.
// - DB 에 남는 행(세션 · 세대 · 차례 · 받은 시각 · 종류 · 페이로드)은 기준 트리(e266741)에서 같은 입력으로 뜬 골든과 같고,
//   행 키는 기준 트리의 키 규칙이다(DB 형식 그대로 — 0362 D-007 · D-019).
// - 복원 읽기(`list`)는 기록된 사실을 행 모양 그대로 돌려준다.
// - 패널 상태는 골든과 같다(D-008 — 동작 보존).
// - 골든은 실행 환경에 기대지 않는다 — 설치 값(SDK 버전 · CLI 경로)이 달라도 정규화한 값이 같다(ΔV1).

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
import { BackgroundTaskQueries } from '../../src/data/infra/db/background-task-queries'
import {
  ingestBackgroundEvent,
  useBackgroundStore
} from '../../src/renderer/src/features/chat/store/backgroundStore'
import { runClaudeTurns } from './session-events-harness.testfixture'
import { createFakeStore, createPeerLink } from './session-events-storage.testfixture'
import {
  BACKGROUND_SCENARIOS,
  createJournal,
  referenceKey,
  SESSION_ID,
  stableBackground
} from './background-facts.testfixture'

type Json = Record<string, unknown>

const GOLDEN = JSON.parse(
  readFileSync(new URL('./background-facts.golden.json', import.meta.url), 'utf8')
) as Record<string, { rows: unknown[]; panel: unknown }>

const TASK_KINDS = new Set(['background.task', 'background.call', 'background.control'])
const STATE_KINDS = new Set(['background.snapshot', 'background.connection'])

/** 사실 세션 이벤트면 그 사실을, 아니면 undefined 를 낸다 — 모양이 어긋나면 실패한다. */
function factOf(payload: Json): Json | undefined {
  if (payload.type === 'provider.message') return undefined
  expect(['session.task', 'session.state']).toContain(payload.type)
  expect(payload).not.toHaveProperty('acp')
  expect(Object.keys(payload).sort()).toEqual(['oo', 'sessionId', 'type'])
  const oo = payload.oo as Json
  expect(Object.keys(oo)).toEqual(['backgroundFact'])
  const fact = oo.backgroundFact as Json
  expect(payload.sessionId).toBe(fact.sessionId)
  expect((payload.type === 'session.task' ? TASK_KINDS : STATE_KINDS).has(String(fact.type))).toBe(
    true
  )
  return fact
}

const settle = async (): Promise<void> => {
  for (let i = 0; i < 5; i++) await new Promise((resolve) => setTimeout(resolve, 0))
}

describe('0363 AT-01 백그라운드 기록 · 패널', () => {
  it('골든은 시나리오마다 하나다', () => {
    expect(Object.keys(GOLDEN).sort()).toEqual(Object.keys(BACKGROUND_SCENARIOS).sort())
  })

  it('정규화한 패널 상태는 설치 환경에 기대지 않는다', () => {
    // 골든을 뜬 PC 에서는 새어 나온 환경 값도 골든과 같아 아래 대조가 보지 못한다 — 두 환경의 값을 넣어 본다.
    const panel = (sdkVersion: string, cliPath: string): unknown => {
      useBackgroundStore.setState({ sessions: {}, panels: {} })
      ingestBackgroundEvent({
        type: 'session.state',
        sessionId: SESSION_ID,
        oo: {
          backgroundFact: {
            type: 'background.connection',
            sessionId: SESSION_ID,
            source: {
              generation: 'g1',
              sequence: 0,
              receivedAt: 1,
              replay: false,
              uuid: 'bg-init'
            },
            state: 'connected',
            sdkVersion,
            cliPath
          }
        }
      })
      const state = useBackgroundStore.getState().sessions[SESSION_ID]!.state
      expect(state).toMatchObject({ sdkVersion, cliPath })
      expect(Object.keys(state.seenEvents ?? {})).toHaveLength(1)
      return stableBackground(state)
    }
    expect(panel('1.0.0', '/opt/oo/node_modules/claude')).toEqual(
      panel('2.0.0', 'C:\\Users\\홍 길동\\node_modules\\claude.exe')
    )
  })

  for (const [name, scenario] of Object.entries(BACKGROUND_SCENARIOS)) {
    it(`${name} — 기록 · 창 페이로드는 세션 이벤트이고 DB 행과 패널은 지금 길과 같다`, async () => {
      sdk.script = scenario.turns.map((turn) => turn.sdk)
      sdk.turn = 0
      const store = createFakeStore()
      const journal = createJournal()
      ;(store.db as { background: unknown }).background = new BackgroundTaskQueries(journal.db)
      const receiver = createPersistenceReceiver({
        db: store.db,
        usage: () => store.usage as never,
        notifyAgent: () => undefined
      })
      const peer = createPeerLink(receiver)
      const window: Json[] = []
      const run = await runClaudeTurns({
        link: peer.link,
        acpClient: { update: () => undefined, extension: () => undefined },
        agentKind: scenario.agentKind,
        cwd: 'C:/oo/0363',
        prompts: scenario.turns.map(({ id, text }) => ({ id, text })),
        background: { publish: (event) => window.push(structuredClone(event) as Json) }
      })
      await settle()
      expect(run.failures).toEqual([])

      // 기록 요청 — 사실은 세션 이벤트로, 원본은 원본 기록으로 한 번씩 간다.
      const record = peer.frames
        .filter((frame) => frame.method === 'provider.event')
        .map((frame) => frame.payload as Json)
      expect(record.length).toBeGreaterThan(0)
      const recorded = record.map((payload) => factOf(payload) ?? payload)
      expect(recorded.some((entry) => entry.type === 'provider.message')).toBe(true)
      expect(recorded.some((entry) => entry.type !== 'provider.message')).toBe(true)

      // DB 행 — 기록 요청마다 한 행이고, 행 키는 기준 규칙이다.
      expect(journal.rejected()).toBe(0)
      expect(journal.rows.map((row) => JSON.parse(row.payload))).toEqual(recorded)
      for (const row of journal.rows) {
        const payload = JSON.parse(row.payload) as Json & { source: Json }
        expect(row.eventKey).toBe(referenceKey(payload))
        expect(row.eventType).toBe(payload.type)
        expect(row.sessionId).toBe(payload.sessionId)
        expect(row.generation).toBe(payload.source.generation)
        expect(row.sequence).toBe(payload.source.sequence)
        expect(row.receivedAt).toBe(payload.source.receivedAt)
      }

      // 창 — 사실 세션 이벤트만, 기록된 사실 행 그대로.
      expect(window.length).toBeGreaterThan(0)
      const shown = window.map((event) => {
        const fact = factOf(event)
        expect(fact).toBeDefined()
        return fact
      })
      const facts = recorded.filter((entry) => entry.type !== 'provider.message')
      expect(shown).toEqual(facts)
      expect(new BackgroundTaskQueries(journal.db).list(SESSION_ID)).toEqual(facts)

      // 패널 — 창 통지를 실제 store 에 넣은 상태.
      useBackgroundStore.setState({ sessions: {}, panels: {} })
      for (const event of window) ingestBackgroundEvent(structuredClone(event) as never)

      expect(
        stableBackground({
          rows: journal.rows.map((row) => ({
            ...Object.fromEntries(Object.entries(row).filter(([key]) => key !== 'eventKey')),
            payload: JSON.parse(row.payload)
          })),
          panel: useBackgroundStore.getState().sessions[SESSION_ID]?.state ?? null
        })
      ).toEqual(GOLDEN[name])
    })
  }
})
