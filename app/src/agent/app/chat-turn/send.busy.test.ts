import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ClientRef, RequestEvent } from '../../../node/contracts/client'
import type { DiffRequirementAnchor } from '../../../shared/ipc'
import { PendingMessageQueue } from '../../features/chat/pending-message-queue'
import {
  SessionChainLeaseRegistry,
  clientLeaseKey,
  sessionLeaseKey
} from '../../features/sessions/session-chain-lease'
import { normalizeAttachments } from '../../../node/features/chat/attachments'
import { sendChatEvent } from '../../../node/infra/ipc/send'
import { handleChatSend } from './send'
import type { ChatRuntimeDeps, NormalizedAttachments } from './deps'
import { withFakeData } from '../context.testfixture'

vi.mock('../../../node/features/chat/attachments', () => ({ normalizeAttachments: vi.fn() }))
vi.mock('../../../node/infra/ipc/send', () => ({ sendChatEvent: vi.fn() }))
vi.mock('./resolve-turn', () => ({ resolveTurn: vi.fn(), resolveTurnProvider: vi.fn() }))

afterEach(() => {
  vi.restoreAllMocks()
  vi.clearAllMocks()
})

describe('handleChatSend busy submission', () => {
  it.each([undefined, 'work'] as const)(
    'accepts an inherited/equal Work request while preparing (%s)',
    async (agentKind) => {
      const owner = {} as ClientRef
      const queue = new PendingMessageQueue()
      const leases = new SessionChainLeaseRegistry<ClientRef>()
      const key = clientLeaseKey('draft1')
      const first = leases.acquire({
        logicalKey: key,
        sessionId: null,
        owner,
        requestedProviderKey: null,
        agentKind: 'work'
      }).lease
      const acquireChain = vi.fn((input) => leases.acquire(input))
      vi.mocked(normalizeAttachments).mockResolvedValueOnce({
        attachmentTexts: [],
        attachmentImages: []
      })
      const deps = {
        ctx: {
          mockAdapter: null,
          debugMock: { enabled: false },
          registry: { getActive: () => ({ id: 'claude' }) }
        },
        supervisor: { acquireChain, getChainByKey: (value: string) => leases.getByKey(value) },
        pendingMessages: queue,
        listenRelease: new Map(),
        isUpdateInstallPending: () => false
      } as unknown as ChatRuntimeDeps
      await handleChatSend(deps, { sender: owner } as RequestEvent, {
        sessionId: null,
        projectId: null,
        text: 'follow-up',
        clientRequestId: 'draft1',
        agentKind
      })
      expect(acquireChain).toHaveBeenCalledWith(expect.objectContaining({ agentKind: 'work' }))
      expect(leases.getByKey(key)).toBe(first)
      expect(queue.pending('draft1')).toEqual([expect.objectContaining({ text: 'follow-up' })])
      expect(sendChatEvent).toHaveBeenLastCalledWith(
        owner,
        expect.objectContaining({ type: 'prompt.queued' })
      )
    }
  )
  it.each(['sessionId', 'forkFrom', 'handoffFrom'] as const)(
    'rejects explicit mismatch with the %s DB identity before any lease is created',
    async (sourceField) => {
      const owner = {} as ClientRef
      const acquireChain = vi.fn()
      const dbRead = vi.fn(() => ({ agent_kind: 'work' }))
      vi.mocked(normalizeAttachments).mockResolvedValueOnce({
        attachmentTexts: [],
        attachmentImages: []
      })
      const deps = {
        ctx: withFakeData({
          mockAdapter: null,
          debugMock: { enabled: false },
          registry: { getActive: () => ({ id: 'claude' }) },
          db: { getSessionById: dbRead }
        }),
        supervisor: { acquireChain, getChainByKey: vi.fn() },
        isUpdateInstallPending: () => false
      } as unknown as ChatRuntimeDeps
      await handleChatSend(deps, { sender: owner } as RequestEvent, {
        sessionId: null,
        projectId: null,
        text: 'different kind',
        [sourceField]: 'source',
        agentKind: 'code'
      })
      expect(dbRead).toHaveBeenCalledWith('source')
      expect(acquireChain).not.toHaveBeenCalled()
      expect(sendChatEvent).toHaveBeenLastCalledWith(
        owner,
        expect.objectContaining({
          type: 'prompt.cancelled',
          oo: expect.objectContaining({
            error: expect.objectContaining({ category: 'schema_validation_error' })
          })
        })
      )
    }
  )
  // 0324 — 백그라운드 작업 기록은 데이터 호스트에 있다. 이어 가는 세션의 턴은 세션 행과 함께
  // 기록을 받아 두고(첫 관찰의 동기 복원), 받기 실패는 전송을 막지 않는다.
  it.each([
    ['sessionId', ['s1'], false],
    ['sessionId', ['s1'], true],
    ['forkFrom', [], false],
    ['handoffFrom', [], false]
  ] as const)(
    'background records for %s are fetched with the session row (%j, failing=%s)',
    async (sourceField, expected, failing) => {
      const owner = {} as ClientRef
      const order: string[] = []
      const dbRead = vi.fn(() => {
        order.push('row')
        return { agent_kind: 'work' }
      })
      const prefetchBackgroundEvents = vi.fn(async () => {
        order.push('records')
        if (failing) throw new Error('peer gone')
      })
      vi.mocked(normalizeAttachments).mockResolvedValueOnce({
        attachmentTexts: [],
        attachmentImages: []
      })
      const deps = {
        ctx: withFakeData({
          mockAdapter: null,
          debugMock: { enabled: false },
          registry: { getActive: () => ({ id: 'claude' }) },
          db: { getSessionById: dbRead }
        }),
        supervisor: { acquireChain: vi.fn(), getChainByKey: vi.fn() },
        prefetchBackgroundEvents,
        isUpdateInstallPending: () => false
      } as unknown as ChatRuntimeDeps
      await handleChatSend(deps, { sender: owner } as RequestEvent, {
        sessionId: null,
        projectId: null,
        text: 'different kind',
        [sourceField]: 's1',
        agentKind: 'code'
      })
      expect(prefetchBackgroundEvents.mock.calls).toEqual(expected.map((id) => [id]))
      // 받기 실패여도 판정은 그대로 진행된다(여기서는 종류 불일치 거부).
      expect(sendChatEvent).toHaveBeenLastCalledWith(
        owner,
        expect.objectContaining({
          type: 'prompt.cancelled',
          oo: expect.objectContaining({
            error: expect.objectContaining({ category: 'schema_validation_error' })
          })
        })
      )
      if (expected.length) expect(order).toContain('records')
    }
  )
  it.each([false, true])(
    'rejects mismatched birth before lease admission and queue mutation (confirmed=%s)',
    async (confirmed) => {
      const owner = {} as ClientRef
      const queue = new PendingMessageQueue()
      const leases = new SessionChainLeaseRegistry<ClientRef>()
      const sessionId = confirmed ? 's1' : null
      const logicalKey = confirmed ? sessionLeaseKey('s1') : clientLeaseKey('draft1')
      leases.acquire({
        logicalKey,
        sessionId,
        owner,
        requestedProviderKey: null,
        agentKind: 'work'
      })
      const acquireChain = vi.fn((input) => leases.acquire(input))
      const snapshot = leases.all()
      vi.mocked(normalizeAttachments).mockResolvedValueOnce({
        attachmentTexts: [],
        attachmentImages: []
      })
      const deps = {
        ctx: withFakeData({
          mockAdapter: null,
          debugMock: { enabled: false },
          registry: { getActive: () => ({ id: 'claude' }) },
          db: { getSessionById: () => (confirmed ? { agent_kind: 'work' } : undefined) }
        }),
        supervisor: { acquireChain, getChainByKey: (key: string) => leases.getByKey(key) },
        pendingMessages: queue,
        listenRelease: new Map(),
        isUpdateInstallPending: () => false
      } as unknown as ChatRuntimeDeps
      await handleChatSend(deps, { sender: owner } as RequestEvent, {
        sessionId,
        projectId: null,
        text: 'must not queue',
        clientRequestId: 'draft1',
        agentKind: 'code'
      })
      expect(acquireChain).not.toHaveBeenCalled()
      expect(queue.pending(sessionId ?? 'draft1')).toEqual([])
      expect(leases.all()).toEqual(snapshot)
      expect(sendChatEvent).toHaveBeenLastCalledWith(
        owner,
        expect.objectContaining({
          type: 'prompt.cancelled',
          oo: expect.objectContaining({
            error: expect.objectContaining({ category: 'schema_validation_error' })
          })
        })
      )
    }
  )
  it('normalizes before admission, then synchronously queues the full payload and releases listen', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(100)
    const owner = {} as ClientRef
    const queue = new PendingMessageQueue()
    const leases = new SessionChainLeaseRegistry<ClientRef>()
    const leaseInput = {
      logicalKey: sessionLeaseKey('s1'),
      sessionId: 's1',
      owner,
      requestedProviderKey: null
    }
    leases.acquire(leaseInput)
    const order: string[] = []
    const listenRelease = new Map([['s1', () => order.push('listen-released')]])
    let completeNormalization!: (value: NormalizedAttachments) => void
    vi.mocked(normalizeAttachments).mockReturnValueOnce(
      new Promise((resolve) => {
        completeNormalization = resolve
      })
    )
    const acquireChain = vi.fn((input) => {
      order.push('admitted')
      // An await between admission and enqueue lets the active chain observe an empty queue.
      queueMicrotask(() => order.push(`next-microtask:${queue.pending('s1').length}`))
      return leases.acquire(input)
    })
    const db = {
      getSessionById: () => ({ agent_kind: 'code' }),
      updateSessionProviderKey: vi.fn()
    }
    const deps = {
      ctx: withFakeData({
        mockAdapter: null,
        debugMock: { enabled: false },
        registry: { getActive: () => ({ id: 'claude' }) },
        db
      }),
      supervisor: { acquireChain, getChainByKey: (key: string) => leases.getByKey(key) },
      pendingMessages: queue,
      listenRelease,
      isUpdateInstallPending: () => false
    } as unknown as ChatRuntimeDeps
    const requirement: DiffRequirementAnchor = {
      sessionId: 's1',
      baselineCommit: 'base',
      filePath: 'a.ts',
      oldLine: null,
      newLine: 2,
      hunkHeader: '@@ -0,0 +2 @@',
      contextBefore: [],
      contextAfter: [],
      comment: 'preserve',
      createdAt: 1
    }
    const attachmentViews = [
      { id: 'attachment', name: 'note.txt', mimeType: 'text/plain', kind: 'file' as const }
    ]
    const request = handleChatSend(deps, { sender: owner } as RequestEvent, {
      sessionId: 's1',
      projectId: null,
      text: 'queued text',
      clientRequestId: 'queued-1',
      requirements: [requirement],
      attachmentViews
    })
    expect(acquireChain).not.toHaveBeenCalled()
    const attachmentTexts: NormalizedAttachments['attachmentTexts'] = [
      {
        id: 'attachment',
        name: 'note.txt',
        mimeType: 'text/plain',
        path: 'C:/tmp/input.txt',
        sourceKind: 'dialog'
      }
    ]
    const storedViews = attachmentViews.map((view) => ({
      ...view,
      path: 'C:/tmp/input.txt',
      sha256: 'a'.repeat(64)
    }))
    completeNormalization({ attachmentTexts, attachmentImages: [], attachmentViews: storedViews })
    await request
    expect(db.updateSessionProviderKey).not.toHaveBeenCalled()
    expect(order).toEqual(['admitted', 'listen-released', 'next-microtask:1'])
    expect(queue.pending('s1')).toEqual([
      expect.objectContaining({
        id: 'queued-1',
        text: 'queued text',
        createdAt: 101,
        attachmentTexts,
        requirements: [requirement],
        attachmentViews: storedViews
      })
    ])
    // 창 대응 §10-A: 대기 줄 적재는 `prompt.queued`(acp 내용 블록 · oo 의 id·시각·앵커·첨부 보기)다.
    expect(sendChatEvent).toHaveBeenCalledExactlyOnceWith(owner, {
      type: 'prompt.queued',
      sessionId: 's1',
      acp: [{ type: 'text', text: 'queued text' }],
      oo: {
        id: 'queued-1',
        createdAt: 101,
        requirements: [requirement],
        attachmentViews: storedViews
      }
    })
  })
})

describe('fork admission before runtime and queue allocation', () => {
  it.each([
    {
      backend: 'opencode',
      forkSupported: true,
      error: {
        category: 'schema_validation_error',
        message: expect.stringContaining('하네스 또는 작업 종류를 변경할 수 없습니다'),
        retryable: false
      }
    },
    { backend: 'claude', forkSupported: false, error: { category: 'capability_unsupported' } },
    { backend: 'claude', forkSupported: true, error: null }
  ] as const)(
    'checks the source harness and fork capability (backend=$backend, fork=$forkSupported)',
    async ({ backend, forkSupported, error }) => {
      const owner = {} as ClientRef
      const leases = new SessionChainLeaseRegistry<ClientRef>()
      const queue = new PendingMessageQueue()
      const draft = 'draft-fork'
      const source = 'display-parent'
      leases.acquire({
        logicalKey: clientLeaseKey(draft),
        sessionId: null,
        owner,
        requestedProviderKey: null,
        backend: 'claude',
        agentKind: 'code'
      })
      const acquireChain = vi.fn((input) => leases.acquire(input))
      const getSessionById = vi.fn((id: string) =>
        id === source ? { backend: 'claude', agent_kind: 'code' } : undefined
      )
      const sendMessage = vi.fn()
      const claude = {
        id: 'claude',
        describe: () => ({ session: { fork: forkSupported } }),
        sendMessage
      }
      const opencode = {
        id: 'opencode',
        describe: () => ({ session: { fork: true } }),
        sendMessage
      }
      const deps = {
        ctx: withFakeData({
          mockAdapter: null,
          debugMock: { enabled: false },
          registry: {
            getActive: () => opencode,
            get: (id: 'claude' | 'opencode') => ({ claude, opencode })[id]
          },
          db: { getSessionById }
        }),
        pendingMessages: queue,
        listenRelease: new Map(),
        supervisor: { acquireChain, getChainByKey: (key: string) => leases.getByKey(key) },
        isUpdateInstallPending: () => false
      } as unknown as ChatRuntimeDeps
      vi.mocked(normalizeAttachments).mockResolvedValue({
        attachmentTexts: [],
        attachmentImages: []
      })
      await handleChatSend(deps, { sender: owner } as RequestEvent, {
        sessionId: null,
        forkFrom: source,
        clientRequestId: draft,
        projectId: null,
        text: 'follow-up',
        backend
      })
      expect(getSessionById).toHaveBeenCalledWith(source)
      expect(sendMessage).not.toHaveBeenCalled()
      if (error) {
        expect(sendChatEvent).toHaveBeenCalledExactlyOnceWith(
          owner,
          expect.objectContaining({
            type: 'prompt.cancelled',
            oo: expect.objectContaining({ error: expect.objectContaining(error) })
          })
        )
        expect(acquireChain).not.toHaveBeenCalled()
        expect(queue.pending(draft)).toEqual([])
      } else {
        expect(acquireChain).toHaveBeenCalledExactlyOnceWith(
          expect.objectContaining({ backend: 'claude' })
        )
        expect(queue.pending(draft)).toEqual([expect.objectContaining({ text: 'follow-up' })])
        expect(sendChatEvent).toHaveBeenLastCalledWith(
          owner,
          expect.objectContaining({ type: 'prompt.queued' })
        )
      }
    }
  )
})
