import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { ClaudeBackgroundMapper } from '../../adapters/claude/background'
import type { BackgroundEvent } from '../../../shared/background-task'
import { backgroundFactOf, backgroundSessionEvent } from '../../../shared/background-session-event'
import type { SessionEvent } from '../../../shared/session-events'
import {
  applyBackgroundEvent,
  backgroundKey,
  backgroundPending,
  emptyBackgroundState
} from '../../../shared/background-task'
import type { SDKTaskStartedMessage } from '@anthropic-ai/claude-agent-sdk'
import { PERSISTENCE_SCENARIOS } from '../../../node/shared/contract-persistence.testfixture'
import { BackgroundController } from '../../features/chat/background-controller'
import { BackgroundTaskTracker } from '../../features/chat/background-tasks'
import { replayLink } from '../agent-host/persistence-link.testfixture'
import {
  BACKGROUND_OUTPUT_FILE,
  runBackgroundScenario
} from '../agent-host/persistence-scenarios.testfixture'
import { createPersistenceSender } from '../agent-host/persistence-sender'

// 표본 프레임은 고정된 시각·식별자로 만들어졌다 — 같은 값으로 돌려야 같은 프레임이 나온다.
const ids = vi.hoisted(() => ({ next: 0 }))
vi.mock('node:crypto', async (importOriginal) => ({
  ...(await importOriginal<typeof import('node:crypto')>()),
  randomUUID: () => `uuid-${++ids.next}`
}))

beforeEach(() => {
  ids.next = 0
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-01-02T03:04:05Z'))
})

afterEach(() => {
  vi.useRealTimers()
})

const tick = (): Promise<void> => new Promise((resolve) => setImmediate(resolve))
const settle = async (): Promise<void> => {
  await tick()
  await tick()
}

it('observes an actual status-less SDK start after a failed Workflow receipt until the next snapshot', () => {
  const mapper = new ClaudeBackgroundMapper()
  let state = emptyBackgroundState()
  const receive = (raw: unknown): void => {
    for (const event of mapper.map(raw, 's')?.events ?? []) {
      if (event.type !== 'provider.message') state = applyBackgroundEvent(state, event)
    }
  }
  receive({ type: 'system', subtype: 'init', session_id: 's' })
  receive({ type: 'system', subtype: 'background_tasks_changed', session_id: 's', tasks: [] })
  receive({
    type: 'assistant',
    message: { content: [{ type: 'tool_use', id: 'wf', name: 'Workflow', input: {} }] }
  })
  receive({
    type: 'user',
    message: { content: [{ type: 'tool_result', tool_use_id: 'wf', content: 'startup failed' }] },
    tool_use_result: {
      status: 'async_launched',
      taskId: 'task',
      runId: 'run',
      error: 'syntax error'
    }
  })
  expect(Object.values(state.tasks)).toHaveLength(0)
  const started: SDKTaskStartedMessage = {
    type: 'system',
    subtype: 'task_started',
    task_id: 'task',
    tool_use_id: 'wf',
    task_type: 'local_workflow',
    description: 'actual start',
    session_id: 's',
    uuid: '00000000-0000-0000-0000-000000000001'
  }
  receive(started)
  const key = backgroundKey(mapper.generation, 'task')
  expect(state.tasks[key].status).toBe('running')
  expect(state.tasks[key].liveMembership).toBe('unknown')
  expect(state.liveTaskIds).toEqual([])
  expect(state.calls[backgroundKey(mapper.generation, 'wf')].launchFailure).toBeDefined()
  expect(backgroundPending(state)).toBe(true)
  receive({
    type: 'system',
    subtype: 'task_progress',
    session_id: 's',
    task_id: 'task',
    description: 'progress after start',
    usage: { total_tokens: 1, tool_uses: 1, duration_ms: 10 }
  })
  expect(state.tasks[key].liveMembership).toBe('unknown')
  expect(backgroundPending(state)).toBe(true)
  receive({ type: 'system', subtype: 'background_tasks_changed', session_id: 's', tasks: [] })
  expect(state.tasks[key].liveMembership).toBe('excluded')
  expect(backgroundPending(state)).toBe(false)
  receive({
    type: 'system',
    subtype: 'task_notification',
    session_id: 's',
    task_id: 'task',
    status: 'completed'
  })
  receive({ ...started, uuid: '00000000-0000-0000-0000-000000000002' })
  expect(state.tasks[key].status).toBe('completed')
  expect(backgroundPending(state)).toBe(false)
})

it('journals before relay, captures late terminal output, and reloads without raw/currentness leakage', async () => {
  const sample = PERSISTENCE_SCENARIOS.background!
  const replay = replayLink(sample)
  const sender = createPersistenceSender({
    newId: () => 'unused',
    link: replay.link as never,
    sendEvent: () => {},
    failTurn: () => {}
  })
  const published: BackgroundEvent[] = []
  // 공개된 이벤트마다 그 저장 요청이 먼저 나가 있었다 — 저장이 확인된 뒤에만 공개한다.
  const journaled = (event: BackgroundEvent): boolean =>
    replay.frames.some(
      (frame) =>
        frame.method === 'provider.event' &&
        JSON.stringify(frame.payload) === JSON.stringify(backgroundSessionEvent(event))
    )
  const { controller } = await runBackgroundScenario(sender, published, settle, journaled)
  expect(replay.frames).toEqual(sample)
  const task = Object.values(controller.state('s').tasks)[0]
  expect(task.outputRefs![0]).toMatchObject({
    field: 'output_file',
    value: BACKGROUND_OUTPUT_FILE,
    kind: 'file'
  })
  expect(JSON.stringify(published)).not.toContain('RAW_ONLY')
  // 저장 쪽이 남긴 기록(raw 없는 현재 사실)에서 다시 읽으면 연결은 끊긴 상태이고 작업 결과는 남는다.
  const journal = sample
    .filter((frame) => frame.method === 'provider.event')
    .map((frame) => backgroundFactOf(frame.payload as SessionEvent))
    .filter((event): event is BackgroundEvent => event !== undefined)
  const reloaded = new BackgroundController({
    tracker: new BackgroundTaskTracker(),
    persist: () => {},
    load: () => journal,
    publish: () => {},
    runtime: () => undefined
  }).state('s')
  expect(reloaded.connection).toBe('disconnected')
  expect(reloaded.liveKnown).toBe(false)
  expect(Object.values(reloaded.tasks)[0].status).toBe('completed')
})
