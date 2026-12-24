// 0367 IT-01 하네스 — 실제 보내기 길을 화면 store 까지 잇는다(보호 픽스처 · 설계 턴 작성, 구현자 수정 불가).
//
// 화면 store 의 보내기 · 중단 → 실제 `chat:send` · `chat:cancel` 핸들러 · 점유(lease) · 점유 스냅숏 · 대기열 · 턴 조정자 · 처리기 ·
// 세션 발행기 → 화면 store 의 수신. 흉내는 하네스 채널(ACP agent 대본)과 저장뿐이다. 창으로 가는 이벤트마다 화면 상태를 적는다.
// 시험 파일이 `vi.mock` 으로 창 전송 · 첨부 · git 조회 · 임시 폴더를 바꾼 뒤 이 파일을 불러온다.

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { vi } from 'vitest'
import { CHANNELS, type SendChatMessage } from '../../src/shared/ipc'
import type { AcpSessionUpdate } from '../../src/shared/acp/v2'
import type { SessionEvent } from '../../src/shared/session-events'
import type { ClientRef } from '../../src/node/contracts/client'
import type { LiveTurn } from '../../src/node/adapters/common/types'
import { makeClassifiedError } from '../../src/node/infra/errors'
import { fakeClient } from '../../src/node/infra/ipc/client.testfixture'
import {
  invokeChannel,
  resetTestTransport
} from '../../src/node/infra/ipc/test-transport.testfixture'
import { fakeAcpAgent } from '../../src/agent/adapters/common/acp-connection.testfixture'
import { OpenCodeAdapter } from '../../src/agent/adapters/opencode/v1/adapter'
import { registerChatHandlers } from '../../src/agent/app/chat-turn'
import { withFakeData } from '../../src/agent/app/context.testfixture'
import { createHarnessSettingsService } from '../../src/agent/app/harnesses/registry'
import { passthroughRuntimeConfig } from '../../src/agent/app/runtime-config.testfixture'
import { PermissionModeController } from '../../src/agent/features/approvals/permission-mode-controller'
import { BackgroundTaskTracker } from '../../src/agent/features/chat/background-tasks'
import { PendingMessageQueue } from '../../src/agent/features/chat/pending-message-queue'
import {
  SessionActivityProjector,
  sessionForeground
} from '../../src/agent/features/chat/session-activity-projector'
import { createSessionPublisher } from '../../src/agent/features/sessions/session-publisher'
import { SessionRuntime } from '../../src/agent/features/sessions/session-runtime'
import { RuntimeSupervisor } from '../../src/agent/features/sessions/supervisor'
import { clientLeaseKey } from '../../src/agent/shared/lease-key'
import { initialChatState } from '../../src/renderer/src/features/chat/reducer/chatReducer'
import {
  chatActions,
  ingestChatEvent,
  useChatStore
} from '../../src/renderer/src/features/chat/store/chatStore'
import {
  flushRaf,
  installChatStoreHarness
} from '../../src/renderer/src/features/chat/store/chatStore.testHarness'

const SESSION_META = 'com.orcinus-orca/session'
const PROVIDER = {
  provider: {
    local: {
      npm: '@ai-sdk/openai-compatible',
      options: { baseURL: 'https://local.test/v1' },
      models: { first: { name: 'First' } }
    }
  }
}

/** 하네스 채널의 한 입력 — 채널이 낼 것을 대본이 고른다. */
export interface DeskPrompt {
  /** 새 대화의 세션 id 를 확정한다. */
  name(sessionId: string): void
  /** 입력을 받았다고 알린다(하네스 삽입). */
  insert(): void
  running(): void
  text(value: string): void
  idle(stopReason: 'end_turn' | 'cancelled' | 'error'): void
  /** 채널이 아무 말 없이 끝난다. */
  hangUp(): void
  /** 이 채널이 중단 요청을 받았다. */
  cancelled: Promise<void>
}
export type DeskScript = (prompt: DeskPrompt) => Promise<void> | void

export interface DeskStep {
  /** 무엇이 왔는가 — 창 이벤트 이름과 요점. */
  what: string
  /** 보고 있는 대화의 진행 표시. */
  progress: boolean
  /** 답을 기다리는 새 대화가 다음 새 대화의 보내기를 막고 있는가. */
  holdsNewChat: boolean
}

export interface Desk {
  steps: DeskStep[]
  send(text: string): void
  stop(): void
  newChat(): void
  /** `what` 으로 시작하는 단계가 올 때까지 기다린다. */
  until(what: string): Promise<void>
  /** 마지막으로 보낸 뒤 에이전트가 점유를 풀고 보낸 요청이 모두 답을 받을 때까지 기다린다. */
  quiet(): Promise<void>
  session(): ReturnType<typeof useChatStore.getState>['sessions'][string]['session']
  dispose(): void
}

const describeEvent = (event: SessionEvent): string => {
  const { type, acp, oo } = event as {
    type: string
    acp?: { sessionUpdate?: string; state?: string; stopReason?: string }
    oo?: {
      activity?: { foreground: string; transport: string }
      retry?: unknown
      error?: unknown
      failure?: unknown
    }
  }
  const facts = [
    type,
    acp?.sessionUpdate === 'state_update'
      ? `${acp.state} ${acp.stopReason ?? ''}`.trim()
      : acp?.sessionUpdate,
    oo?.activity ? `${oo.activity.foreground}/${oo.activity.transport}` : '',
    oo?.retry ? 'retry' : '',
    oo?.error ? 'error' : ''
  ]
  return facts.filter(Boolean).join(' ')
}

export function openDesk(input: {
  /** 창으로 나가는 이벤트의 자리 — 시험 파일의 `sendChatEvent` 흉내가 부른다. */
  connect(receive: (event: unknown) => void): void
  /** 입력마다 한 대본. `Error` 면 그 입력의 채널을 열지 못한다. */
  scripts: Array<DeskScript | Error>
}): Desk {
  const scripts = [...input.scripts]
  const owner: ClientRef = fakeClient(1)
  const root = mkdtempSync(join(tmpdir(), 'orcinus-orca-send-progress-'))
  const directory = join(root, 'sources', 'settings', 'opencode', 'local')
  mkdirSync(directory, { recursive: true })
  writeFileSync(join(directory, 'settings.json'), JSON.stringify(PROVIDER))
  resetTestTransport()

  const steps: DeskStep[] = []
  const waiters = new Set<() => void>()
  const session: Desk['session'] = () => {
    const state = useChatStore.getState()
    return state.sessions[state.activeKey]!.session
  }
  const note = (what: string): void => {
    steps.push({
      what,
      progress: session().inflight,
      holdsNewChat: useChatStore.getState().pendingNewChatKey !== null
    })
    for (const wake of [...waiters]) wake()
  }
  const receive = (event: unknown): void => {
    const copy = structuredClone(event) as SessionEvent
    ingestChatEvent(copy)
    flushRaf()
    note(describeEvent(copy))
  }
  input.connect(receive)

  // ── 흉내 하네스 — 채널 하나가 입력을 차례로 받는다(장수명).
  const known = new Set(['s1'])
  const open = (): LiveTurn => {
    if (scripts[0] instanceof Error) throw scripts.shift()
    const ended = Promise.withResolvers<{ unbound: readonly [] }>()
    const cancelled = Promise.withResolvers<void>()
    let id = 's1'
    const update = (value: unknown): void =>
      fake.client.update({ sessionId: id, update: value as AcpSessionUpdate })
    const fake = fakeAcpAgent({
      prompt: (request) => {
        const script = scripts.shift()
        if (!script || script instanceof Error) throw new Error('대본에 없는 입력')
        const messageId = `m:${String(request.idempotencyKey)}`
        // 채널은 입력을 받은 순간 응답하고, 답변은 그 뒤에 낸다.
        const received = Promise.withResolvers<void>()
        void Promise.resolve(
          script({
            name: (sessionId) => {
              id = sessionId
              known.add(sessionId)
              update({ sessionUpdate: 'session_info_update', _meta: { [SESSION_META]: {} } })
            },
            insert: () => {
              update({ sessionUpdate: 'user_message', messageId })
              received.resolve()
            },
            running: () => update({ sessionUpdate: 'state_update', state: 'running' }),
            text: (value) =>
              update({
                sessionUpdate: 'agent_message_chunk',
                messageId: `a:${messageId}`,
                content: { type: 'text', text: value }
              }),
            idle: (stopReason) =>
              update({ sessionUpdate: 'state_update', state: 'idle', stopReason }),
            hangUp: () => ended.resolve({ unbound: [] }),
            cancelled: cancelled.promise
          })
        ).then(received.resolve, received.reject)
        return received.promise.then(() => ({ messageId }) as never)
      },
      cancel: async () => {
        cancelled.resolve()
        return undefined
      }
    })
    return {
      agent: fake.agent,
      run: () => ended.promise,
      close: () => ended.resolve({ unbound: [] }),
      setPermissionMode: async () => {},
      setModel: async () => {},
      stopTask: async () => {},
      backgroundTask: async () => false
    } as LiveTurn
  }

  // ── 실제 에이전트 쪽 조립(`bootstrap.ts` 와 같은 이음새).
  const adapter = new OpenCodeAdapter(
    { acquire: vi.fn(), installed: vi.fn(), close: vi.fn() } as never,
    vi.fn()
  )
  const harnessSettings = createHarnessSettingsService(root)
  const { harnessRuntime, runtimeModelCatalog } = passthroughRuntimeConfig(harnessSettings)
  const classifyError = (error: unknown): ReturnType<typeof makeClassifiedError> =>
    makeClassifiedError('stream_error', String(error))
  vi.spyOn(adapter, 'classifyError').mockImplementation(classifyError as never)
  const runtime = (): SessionRuntime =>
    new SessionRuntime({
      id: 'opencode',
      acpPrompt: true,
      sendMessage: open,
      complete: async () => '',
      classifyError
    })
  const supervisor = new RuntimeSupervisor<ClientRef>()
  const acquire = supervisor.acquireRuntime.bind(supervisor)
  vi.spyOn(supervisor, 'acquireRuntime').mockImplementation(((sessionId: string | null) =>
    acquire(sessionId, runtime)) as typeof supervisor.acquireRuntime)
  // 아는 런타임이 있으면 저장된 대화의 원본 이력을 읽지 않는다.
  const peek = supervisor.peekRuntime.bind(supervisor)
  vi.spyOn(supervisor, 'peekRuntime').mockImplementation(
    (sessionId) => peek(sessionId) ?? (known.has(sessionId) ? runtime() : undefined)
  )
  const pendingMessages = new PendingMessageQueue()
  const backgroundTasks = new BackgroundTaskTracker()
  const activity = new SessionActivityProjector({
    queue: pendingMessages,
    backgroundTasks,
    leases: {
      subscribe: (listener) => supervisor.subscribeLeases(listener),
      foreground: (sessionId, transport) =>
        sessionForeground(
          supervisor.getChainBySession(sessionId) ??
            supervisor.getChainByKey(clientLeaseKey(sessionId)),
          transport
        )
    },
    emit: (snapshot) =>
      receive({
        type: 'session.activity',
        sessionId: snapshot.sessionId,
        oo: { activity: snapshot }
      })
  })
  const publisher = createSessionPublisher<ClientRef>({
    // 저장 대신 — 확정된 세션 id 를 턴에 싣는 한 효과만 남긴다.
    persist: (turn, event) => {
      if (event.type === 'session.info' && event.oo?.patch) turn.dbSessionId = event.sessionId
    },
    title: () => undefined,
    relay: (_turn, event) => receive(event),
    sendChat: (_owner, event) => receive(event),
    broadcastBackground: () => undefined,
    reportStageError: (stage, error) => {
      throw new Error(`${stage}: ${String(error)}`)
    }
  })
  registerChatHandlers({
    ctx: withFakeData({
      mockAdapter: null,
      debugMock: { enabled: false },
      registry: { getActive: () => adapter, get: () => adapter },
      harnessSettings,
      harnessRuntime,
      runtimeModelCatalog,
      db: {
        updateSessionProviderKey: vi.fn(),
        getSessionById: (id: string) =>
          known.has(id)
            ? {
                backend: 'opencode',
                agent_kind: 'code',
                provider_key: 'opencode-local',
                cwd: '/workspace',
                project_id: null
              }
            : undefined,
        ensurePathProject: vi.fn((project: { id: string }) => project)
      },
      settings: { getAll: () => ({}) },
      mcp: { resolver: () => () => undefined },
      extensions: { build: vi.fn(() => ({ skills: [] })) },
      workProfilePluginPath: '/unused',
      ensureExtensionsDeployedForTurn: async () => {},
      getCwd: () => '/workspace'
    }),
    supervisor,
    publisher,
    approvals: { isSessionAllowed: vi.fn(), register: vi.fn() },
    persistence: {
      persist: vi.fn(),
      relay: vi.fn(),
      flushAskAnswers: vi.fn(),
      finalizeTurn: vi.fn(),
      commitFailure: vi.fn(async () => undefined),
      commitUserMessage: vi.fn(() => 1)
    },
    permissionModes: new PermissionModeController(),
    pendingMessages,
    backgroundTasks,
    activity,
    isUpdateInstallPending: () => false,
    worktrees: {
      hasManagedWorktree: () => false,
      prepare: vi.fn(),
      recoverMissingWorktree: vi.fn(async () => ({ kind: 'none' }))
    }
  } as never)

  // ── 화면 — 저장된 대화 `s1` 을 보고 있다.
  const jobs: Promise<unknown>[] = []
  const agentSession = { backend: 'opencode' as const, providerKey: 'opencode-local' }
  const live = { text: '', reasoning: '', reasoningVisible: false }
  const { chatSend } = installChatStoreHarness()
  const show = (key: string, sessionId: string | null): void =>
    useChatStore.setState((state) => ({
      sessions: {
        ...state.sessions,
        [key]: {
          session: { ...initialChatState, ...agentSession, sessionId },
          live,
          subagentMeta: {}
        }
      },
      activeKey: key
    }))
  show('s1', 's1')
  chatSend.mockImplementation((payload: SendChatMessage) => {
    const job = invokeChannel(CHANNELS.chatSend, payload, owner)
    jobs.push(job)
    return job
  })
  const bridge = (globalThis as unknown as { window: { oo: { chat: { cancel: unknown } } } }).window
  bridge.oo.chat.cancel = (sessionId: string) =>
    invokeChannel(CHANNELS.chatCancel, { sessionId }, owner)

  const waitFor = (holds: () => boolean): Promise<void> =>
    new Promise((resolve) => {
      const check = (): void => {
        if (!holds()) return
        waiters.delete(check)
        resolve()
      }
      waiters.add(check)
      check()
    })
  /** 마지막으로 보낸 뒤의 단계. */
  const sinceSend = (): DeskStep[] =>
    steps.slice(steps.findLastIndex((step) => step.what === '보냄'))
  return {
    steps,
    session,
    send: (text) => {
      if (!chatActions.send(text)) throw new Error('보내기를 거부했다')
      note('보냄')
    },
    stop: () => {
      chatActions.cancel()
      note('중단')
    },
    newChat: () => show('__new__', null),
    until: (what) => waitFor(() => sinceSend().some((step) => step.what.startsWith(what))),
    quiet: async () => {
      await waitFor(
        () =>
          sinceSend().findLast((step) => step.what.startsWith('session.activity'))?.what ===
          'session.activity idle/idle'
      )
      await Promise.all(jobs)
    },
    dispose: () => {
      activity.dispose()
      rmSync(root, { recursive: true, force: true })
    }
  }
}
