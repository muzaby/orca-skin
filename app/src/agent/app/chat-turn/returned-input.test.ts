// 0301 ΔV1·ΔV2 VP-16 — 시작 단계에서 보내지 못한 턴 입력의 회수(§10 J′ · J1 · D-017).
// `chat:send` 실제 핸들러 + 실제 TurnCoordinator·SessionRuntime·PendingMessageQueue 를 잇는다.
// held 상태가 판정 입력이라 큐는 mock 하지 않는다. SDK 경계(adapter.sendMessage)만 대체한다.
import type { ClientRef } from '../../../node/contracts/client'
import type { TurnContext } from '../../../node/contracts/turn'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { CHANNELS } from '../../../shared/ipc'
import type { AcpUpdateSessionNotification } from '../../../shared/acp/v2'
import type { SessionEvent } from '../../../shared/session-events'
import { fakeAcpAgent, type FakeAcpAgent } from '../../adapters/common/acp-connection.testfixture'
import type { TurnRequest } from '../../adapters/common/turn'
import type { LiveTurn } from '../../../node/adapters/common/types'
import { OpenCodeAdapter } from '../../adapters/opencode/v1/adapter'
import { PermissionModeController } from '../../features/approvals/permission-mode-controller'
import { BackgroundTaskTracker } from '../../features/chat/background-tasks'
import { PendingMessageQueue } from '../../features/chat/pending-message-queue'
import { SessionRuntime } from '../../features/sessions/session-runtime'
import { RuntimeSupervisor } from '../../features/sessions/supervisor'
import { makeClassifiedError } from '../../../node/infra/errors'
import { createHarnessSettingsService } from '../harnesses/registry'
import { passthroughRuntimeConfig } from '../runtime-config.testfixture'

const harness = vi.hoisted(() => ({
  events: [] as Array<{
    type: string
    sessionId?: string
    ids?: string[]
    error?: unknown
    oo?: Record<string, unknown>
  }>
}))

import { sendChatEvent } from '../../../node/infra/ipc/send'
vi.mock('../../infra/git/probe', async (original) => ({
  ...(await original<typeof import('../../infra/git/probe')>()),
  probeRepo: vi.fn(async () => ({ kind: 'not-repo' as const }))
}))
vi.mock('../../../node/features/chat/attachments', () => ({
  normalizeAttachments: async () => ({ attachmentTexts: [], attachmentImages: [] })
}))
vi.mock('../../../node/infra/config/temp-path', () => ({
  prepareTemporaryFilesPath: async () => '/tmp/orcinus-orca'
}))
vi.mock('../../../node/infra/ipc/send', () => ({
  broadcastBackgroundEvent: vi.fn(),
  sendChatEvent: vi.fn((_owner: unknown, event: (typeof harness.events)[number]) => {
    harness.events.push(event)
  })
}))

import { registerChatHandlers } from '.'
import { withFakeData } from '../context.testfixture'
import {
  invokeChannel,
  resetTestTransport
} from '../../../node/infra/ipc/test-transport.testfixture'

const document = {
  provider: {
    local: {
      npm: '@ai-sdk/openai-compatible',
      options: { baseURL: 'https://local.test/v1' },
      models: { first: { name: 'First' } }
    }
  }
}

let root = ''
afterEach(() => {
  if (root) rmSync(root, { recursive: true, force: true })
  root = ''
})

/** 흉내 채널 — `run` 이 갱신을 내고 끝난다. */
function liveTurn(run: (channel: FakeAcpAgent) => Promise<void> | void): LiveTurn {
  const fake = fakeAcpAgent()
  return {
    agent: fake.agent,
    run: async () => {
      await run(fake)
      return { unbound: [] }
    },
    close: () => {},
    setPermissionMode: async () => {},
    setModel: async () => {},
    stopTask: async () => {},
    backgroundTask: async () => false
  }
}

const answer = (sessionId: string): AcpUpdateSessionNotification[] => [
  { sessionId, update: { sessionUpdate: 'state_update', state: 'running' } },
  {
    sessionId,
    update: {
      sessionUpdate: 'agent_message_chunk',
      messageId: 'm1',
      content: { type: 'text', text: 'answer' }
    }
  },
  { sessionId, update: { sessionUpdate: 'state_update', state: 'idle', stopReason: 'end_turn' } }
]

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
function install() {
  resetTestTransport()
  harness.events.length = 0
  root = mkdtempSync(join(tmpdir(), 'orcinus-orca-returned-input-'))
  const directory = join(root, 'sources', 'settings', 'opencode', 'local')
  mkdirSync(directory, { recursive: true })
  writeFileSync(join(directory, 'settings.json'), JSON.stringify(document))
  const adapter = new OpenCodeAdapter(
    { acquire: vi.fn(), installed: vi.fn(), close: vi.fn() } as never,
    vi.fn()
  )
  const harnessSettings = createHarnessSettingsService(root)
  // 데이터 호스트의 실행 구성·카탈로그 자리 — 기본 배포는 런타임 모델 기여를 선언하지 않아 settings 를 그대로 통과시킨다.
  const { harnessRuntime, runtimeModelCatalog } = passthroughRuntimeConfig(harnessSettings)
  const sendMessage = vi.fn<(request: TurnRequest) => LiveTurn>(() => {
    throw new Error('sendMessage was not scripted')
  })
  const newRuntime = (): SessionRuntime =>
    new SessionRuntime({
      id: 'opencode',
      sendMessage,
      complete: async () => '',
      classifyError: (error) => makeClassifiedError('stream_error', String(error))
    })
  // 실제 supervisor — 진행 중 체인에 같은 세션으로 보낸 입력이 busy 예약이 되려면 lease 가 실재해야
  // 한다. 런타임 생성만 SDK 경계(sendMessage)를 가진 SessionRuntime 으로 바꾼다.
  const supervisor = new RuntimeSupervisor<ClientRef>()
  const acquire = supervisor.acquireRuntime.bind(supervisor)
  vi.spyOn(supervisor, 'acquireRuntime').mockImplementation(((sessionId: string | null) =>
    acquire(sessionId, newRuntime)) as typeof supervisor.acquireRuntime)
  // A known runtime means the saved conversation needs no native history read.
  const peek = supervisor.peekRuntime.bind(supervisor)
  vi.spyOn(supervisor, 'peekRuntime').mockImplementation(
    (sessionId) => peek(sessionId) ?? (sessionId === 's1' ? newRuntime() : undefined)
  )
  const pendingMessages = new PendingMessageQueue()
  const relay = vi.fn()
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
          id === 's1' || id === 'n1'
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
    // history 구독자(`features/history/writer.ts`)가 session.info(oo.patch) 에서 세션 ID 를 턴에 싣는다 —
    // 영속 대신 그 한 효과만 대신한다.
    // 발행기 흉내 — 저장 확인 중계는 저장 송신기의 relay 로, 나머지는 창으로 간다(옛 forward 배선과 같다).
    publisher: {
      publish: (input: {
        route: string
        turn: TurnContext<ClientRef>
        owner?: ClientRef
        event: SessionEvent
      }) => {
        if (input.route === 'turn') {
          if (input.event.type === 'session.info' && input.event.oo?.patch) {
            input.turn.dbSessionId = input.event.sessionId
          }
        } else if (input.route === 'relay') {
          // 저장 확인 중계는 relay 스파이로, 나머지 중계(오류·취소 등)는 창으로(옛 forward 배선).
          if (input.event.type === 'prompt.accepted') relay(input.turn, input.event)
          else sendChatEvent(input.turn.owner, input.event as never)
        } else if (input.route === 'direct')
          sendChatEvent(input.owner as ClientRef, input.event as never)
      }
    },
    approvals: { isSessionAllowed: vi.fn(), register: vi.fn() },
    persistence: {
      persist: vi.fn(),
      relay,
      flushAskAnswers: vi.fn(),
      finalizeTurn: vi.fn(),
      commitUserMessage: vi.fn(() => 1)
    },
    permissionModes: new PermissionModeController(),
    pendingMessages,
    backgroundTasks: new BackgroundTaskTracker(),
    activity: {
      setTransport: vi.fn(),
      setResidualAttempts: vi.fn(),
      setWaitPhase: vi.fn(),
      setSchedules: vi.fn(),
      clear: vi.fn()
    },
    isUpdateInstallPending: () => false,
    worktrees: {
      hasManagedWorktree: () => false,
      prepare: vi.fn(),
      recoverMissingWorktree: vi.fn(async () => ({ kind: 'none' }))
    }
  } as never)
  return { sendMessage, pendingMessages, supervisor, relay }
}

async function send(payload: Record<string, unknown>): Promise<void> {
  await invokeChannel(CHANNELS.chatSend, {
    projectId: null,
    agentKind: 'code',
    providerKey: 'opencode-local',
    modelFamily: null,
    ...payload
  })
}

const cancelled = (): Array<{ type: string; sessionId?: string; ids?: string[] }> =>
  harness.events
    .filter((event) => (event as { type: string }).type === 'prompt.cancelled')
    .map((event) => {
      const se = event as unknown as { sessionId: string; oo?: { ids?: string[] } }
      return { type: 'message.cancelled', sessionId: se.sessionId, ids: se.oo?.ids ?? [] }
    })
const errors = (): unknown[] =>
  harness.events
    .filter(
      (event) =>
        event.type === 'error' ||
        ((event as { type: string }).type === 'session.state' &&
          (event as unknown as { oo?: { error?: unknown } }).oo?.error !== undefined)
    )
    .map((event) =>
      event.type === 'error'
        ? event.error
        : (event as unknown as { oo?: { error?: unknown } }).oo?.error
    )

describe('chat:send returns an input that never left the start phase (0301 D-017 · §10 J′)', () => {
  it('J(i) a stored session takes the input back and does not send it with the next message', async () => {
    const f = install()
    f.sendMessage.mockImplementationOnce(() => {
      throw new Error('원래-오류')
    })
    await send({ sessionId: 's1', text: '질문-가', clientRequestId: 'req-1' })

    expect(errors()).toHaveLength(1)
    expect(String((errors()[0] as { message: string }).message)).toContain('원래-오류')
    expect(cancelled()).toEqual([{ type: 'message.cancelled', sessionId: 's1', ids: ['req-1'] }])
    expect(f.pendingMessages.pending('s1')).toEqual([])
    expect(f.sendMessage).toHaveBeenCalledTimes(1)

    f.sendMessage.mockImplementationOnce(() =>
      liveTurn(({ client }) => answer('s1').forEach(client.update))
    )
    await send({ sessionId: 's1', text: '질문-나', clientRequestId: 'req-2' })

    expect(f.sendMessage).toHaveBeenCalledTimes(2)
    const prompt = f.sendMessage.mock.calls[1]![0]
    expect(prompt.text).toContain('질문-나')
    expect(
      [prompt.text, ...(prompt.preludes ?? []).map((batch) => batch.text)].join('\n')
    ).not.toContain('질문-가')
    expect(cancelled()).toHaveLength(1)
  })

  it('J(ii) a new conversation takes the input back without telling the renderer', async () => {
    const f = install()
    f.sendMessage.mockImplementationOnce(() => {
      throw new Error('원래-오류')
    })
    await send({ sessionId: null, backend: 'opencode', text: '질문-다', clientRequestId: 'req-3' })

    expect(errors()).toHaveLength(1)
    expect(cancelled()).toEqual([])
    expect(f.pendingMessages.pending('req-3')).toEqual([])
    expect(f.sendMessage).toHaveBeenCalledTimes(1)
  })

  it('J(iii) a turn that finished normally takes nothing back', async () => {
    const f = install()
    f.sendMessage.mockImplementationOnce(() =>
      liveTurn(({ client }) => answer('s1').forEach(client.update))
    )
    await send({ sessionId: 's1', text: '질문-라', clientRequestId: 'req-4' })

    expect(f.relay).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ dbSessionId: 's1' }),
      expect.objectContaining({
        type: 'prompt.accepted',
        oo: expect.objectContaining({ messageKey: 'u:req-4' })
      })
    )
    expect(harness.events.some((event) => event.type === 'prompt.accepted')).toBe(false)
    expect(errors()).toEqual([])
    expect(cancelled()).toEqual([])
    expect(f.sendMessage).toHaveBeenCalledTimes(1)
  })

  it('J(iv) a flush turn that fails synchronously takes back its own flush input', async () => {
    const f = install()
    f.sendMessage.mockImplementationOnce(() =>
      liveTurn(({ client }) => {
        // 응답 중 예약 — 진행 중 체인에 같은 세션으로 보낸 입력은 held 로 적재된다.
        void send({ sessionId: 's1', text: '예약-마', clientRequestId: 'req-5' })
        answer('s1').forEach(client.update)
      })
    )
    f.sendMessage.mockImplementationOnce(() => {
      throw new Error('원래-오류')
    })
    await send({ sessionId: 's1', text: '질문-바', clientRequestId: 'req-6' })
    await vi.waitFor(() => expect(cancelled()).toHaveLength(1))

    expect(f.sendMessage).toHaveBeenCalledTimes(2)
    expect(f.sendMessage.mock.calls[1]![0].text).toContain('예약-마')
    expect(cancelled()).toEqual([{ type: 'message.cancelled', sessionId: 's1', ids: ['req-5'] }])
    expect(f.pendingMessages.pending('s1')).toEqual([])
  })
  it('J(v) a new conversation that got its session id takes back under that id', async () => {
    const f = install()
    f.sendMessage.mockImplementationOnce(() =>
      liveTurn(async ({ client, settled }) => {
        client.update({
          sessionId: 'n1',
          update: {
            sessionUpdate: 'session_info_update',
            _meta: { 'com.orcinus-orca/session': {} }
          }
        })
        await settled()
        await new Promise((resolve) => setTimeout(resolve, 0))
        // 세션 ID 를 받은 renderer 가 그 ID 로 응답 중 예약한다.
        await send({ sessionId: 'n1', text: '예약-사', clientRequestId: 'req-8' })
        answer('n1').forEach(client.update)
      })
    )
    f.sendMessage.mockImplementationOnce(() => {
      throw new Error('원래-오류')
    })
    await send({ sessionId: null, backend: 'opencode', text: '질문-아', clientRequestId: 'req-7' })
    await vi.waitFor(() => expect(cancelled()).toHaveLength(1))

    expect(f.sendMessage).toHaveBeenCalledTimes(2)
    expect(cancelled()).toEqual([{ type: 'message.cancelled', sessionId: 'n1', ids: ['req-8'] }])
    expect(f.pendingMessages.pending('n1')).toEqual([])
    expect(f.pendingMessages.pending('req-7')).toEqual([])
  })

  it('J(vi) a merged flush batch returns every reserved id in input order', async () => {
    const f = install()
    let endChannel!: () => void
    const channelEnd = new Promise<void>((resolve) => {
      endChannel = resolve
    })
    const pushTurn = vi.fn<NonNullable<LiveTurn['pushTurn']>>()
    let queuedBoth = false
    // 채널 생존 중 reserveHeld가 두 예약을 한 배치로 합친 뒤 채널을 내린다.
    // 그 배치를 새 spawn이 보내다 동기 실패하는 경로이며, 큐·런타임은 실제 구현이다.
    const unsubscribe = f.pendingMessages.subscribe(() => {
      if (queuedBoth && f.pendingMessages.pending('s1').length === 0) {
        queuedBoth = false
        ;(f.supervisor.peekRuntime('s1') as SessionRuntime).teardownChannel()
      }
    })
    f.sendMessage.mockImplementationOnce(() => ({
      ...liveTurn(async ({ client }) => {
        await send({ sessionId: 's1', text: '예약-가1', clientRequestId: 'req-a' })
        await send({ sessionId: 's1', text: '예약-가2', clientRequestId: 'req-b' })
        queuedBoth = true
        answer('s1').forEach(client.update)
        await channelEnd
      }),
      close: endChannel,
      pushTurn
    }))
    f.sendMessage.mockImplementationOnce(() => {
      throw new Error('원래-오류')
    })
    try {
      await send({ sessionId: 's1', text: '질문-처음', clientRequestId: 'req-10' })
    } finally {
      unsubscribe()
      endChannel()
    }

    expect(f.sendMessage).toHaveBeenCalledTimes(2)
    expect(pushTurn).not.toHaveBeenCalled()
    const flush = f.sendMessage.mock.calls[1]![0]
    expect(flush.text).toContain('예약-가1\n\n예약-가2')
    expect(flush.preludes ?? []).toEqual([])
    expect(errors()).toHaveLength(1)
    expect(String((errors()[0] as { message: string }).message)).toContain('원래-오류')
    expect(cancelled()).toEqual([
      { type: 'message.cancelled', sessionId: 's1', ids: ['req-a', 'req-b'] }
    ])
    expect(f.pendingMessages.pending('s1')).toEqual([])

    f.sendMessage.mockImplementationOnce(() =>
      liveTurn(({ client }) => answer('s1').forEach(client.update))
    )
    await send({ sessionId: 's1', text: '질문-다음', clientRequestId: 'req-after-flush' })

    expect(f.sendMessage).toHaveBeenCalledTimes(3)
    const next = f.sendMessage.mock.calls[2]![0]
    expect(next.text).toContain('질문-다음')
    const nextInput = [next.text, ...(next.preludes ?? []).map((batch) => batch.text)].join('\n')
    expect(nextInput).not.toContain('예약-가1')
    expect(nextInput).not.toContain('예약-가2')
    expect(cancelled()).toHaveLength(1)
    expect(errors()).toHaveLength(1)
  })

  it('J(vii) a cold spawn returns both the carried prelude and the main batch in order', async () => {
    const f = install()
    f.pendingMessages.enqueue('s1', { text: '대기-자' }, undefined, 'p-9')
    f.sendMessage.mockImplementationOnce(() => {
      throw new Error('원래-오류')
    })
    await send({ sessionId: 's1', text: '질문-차', clientRequestId: 'req-11' })

    expect(f.sendMessage).toHaveBeenCalledTimes(1)
    const first = f.sendMessage.mock.calls[0]![0]
    expect(first.preludes).toEqual([expect.objectContaining({ ids: ['p-9'], text: '대기-자' })])
    expect(first.text).toContain('질문-차')
    expect(errors()).toHaveLength(1)
    expect(String((errors()[0] as { message: string }).message)).toContain('원래-오류')
    expect(cancelled()).toEqual([
      { type: 'message.cancelled', sessionId: 's1', ids: ['p-9', 'req-11'] }
    ])
    expect(f.pendingMessages.pending('s1')).toEqual([])

    f.sendMessage.mockImplementationOnce(() =>
      liveTurn(({ client }) => answer('s1').forEach(client.update))
    )
    await send({ sessionId: 's1', text: '질문-다음', clientRequestId: 'req-12' })

    expect(f.sendMessage).toHaveBeenCalledTimes(2)
    const next = f.sendMessage.mock.calls[1]![0]
    expect(next.text).toContain('질문-다음')
    const nextInput = [next.text, ...(next.preludes ?? []).map((batch) => batch.text)].join('\n')
    expect(nextInput).not.toContain('대기-자')
    expect(nextInput).not.toContain('질문-차')
    expect(cancelled()).toHaveLength(1)
    expect(errors()).toHaveLength(1)
  })
})
