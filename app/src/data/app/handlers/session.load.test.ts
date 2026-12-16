import Database from 'better-sqlite3'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { HistoryPageReply } from '../../../shared/history-page'
import {
  CHANNELS,
  type ChatActivitySnapshot,
  type LoadedSession,
  type RefreshSessionResult
} from '../../../shared/ipc'
import type {
  NativeHistoryResult,
  NativeHistorySnapshot
} from '../../../node/adapters/common/native-history'
import { refreshNativeHistory } from '../../features/history/native-sync'
import { applyMigrations } from '../../infra/db/migrate'
import { DbQueries } from '../../infra/db/queries'
import { fakeClient } from '../../../node/infra/ipc/client.testfixture'
import {
  invokeChannel,
  resetTestTransport
} from '../../../node/infra/ipc/test-transport.testfixture'
import { registerSessionHandlers } from './session'

let db: Database.Database
let queries: DbQueries
const fallback = vi.fn((projectId?: string | null) => `/fallback/${projectId ?? 'default'}`)
let nextRequest = 1

beforeEach(() => {
  fallback.mockClear()
  nextRequest = 1
  db = new Database(':memory:')
  db.pragma('foreign_keys = ON')
  applyMigrations(db)
  queries = new DbQueries(db)
})
afterEach(() => db.close())

function setup(
  getActivity?: (id: string) => ChatActivitySnapshot,
  refreshHistory?: (id: string) => Promise<LoadedSession['nativeSync']>
): void {
  resetTestTransport()
  registerSessionHandlers(
    { db: queries, getCwd: fallback, settings: { getAll: vi.fn(), patch: vi.fn() } },
    { getActivity, refreshHistory }
  )
}

async function loadLatest(
  sessionId: string,
  getActivity?: (id: string) => ChatActivitySnapshot,
  refreshHistory?: (id: string) => Promise<LoadedSession['nativeSync']>
): Promise<LoadedSession | null> {
  setup(getActivity, refreshHistory)
  const id = nextRequest++
  const reply = (await invokeChannel(
    CHANNELS.sessionHistoryPage,
    { kind: 'latest', sessionId, requestId: id, openGeneration: id },
    fakeClient()
  )) as HistoryPageReply
  if (reply.status === 'missing') return null
  if (reply.status === 'ok') return reply.session
  throw new Error(`Unable to load session history: ${reply.status}`)
}

function session(id = 's1', cwd: string | null = null): number {
  queries.insertSession({
    id,
    backend: 'claude',
    title: id,
    projectId: null,
    createdAt: 1,
    providerKey: 'claude-local',
    cwd
  })
  const messageId = queries.appendMessage({
    sessionId: id,
    role: 'assistant',
    content: '',
    createdAt: 2,
    complete: 0
  })
  queries.appendPart({ messageId, type: 'text', toolRunId: null, payloadJson: '{"text":"answer"}' })
  return messageId
}

describe('session history page IPC restores the persisted latest view', () => {
  it('returns null only for missing sessions and restores the identity of an empty session', async () => {
    const activity = vi.fn()
    expect(await loadLatest('missing', activity)).toBeNull()
    queries.insertSession({
      id: 'empty',
      backend: 'claude',
      title: null,
      projectId: null,
      createdAt: 1
    })
    expect(activity).not.toHaveBeenCalled()
    expect(await loadLatest('empty', activity)).toMatchObject({
      id: 'empty',
      backend: 'claude',
      messages: []
    })
  })

  it('preserves ordered parts, incomplete state, usage, cost, lineage, worktree, cwd and activity', async () => {
    session('parent')
    queries.insertManagedWorktree({
      id: 'wt',
      repoRoot: '/repo',
      sourceCwd: '/repo/src',
      worktreeRoot: '/managed/wt',
      branch: 'work/test',
      baseOid: 'a'.repeat(40),
      createdAt: 1
    })
    const messageId = session('s1', '/managed/wt')
    queries.appendPart({
      messageId,
      type: 'tool_result',
      toolRunId: 'tool-1',
      payloadJson: '{"result":"done","isError":false}'
    })
    const userId = queries.appendMessage({
      sessionId: 's1',
      role: 'user',
      content: 'next',
      createdAt: 3
    })
    queries.appendPart({
      messageId: userId,
      type: 'text',
      toolRunId: null,
      payloadJson: '{"text":"next"}'
    })
    queries.insertLineage({
      childSessionId: 's1',
      parentSessionId: 'parent',
      relation: 'fork',
      forkPointMessageIdx: null,
      createdAt: 4
    })
    const usageId = queries.usage.insertTurnUsage({
      sessionId: 's1',
      messageId,
      createdAt: 5,
      inputTokens: 10,
      outputTokens: 2,
      cacheCreationInputTokens: null,
      cacheReadInputTokens: null,
      totalCostUsd: 1.5
    })
    queries.usage.insertTurnModelUsage({
      turnUsageId: usageId,
      model: 'model-a',
      inputTokens: 10,
      outputTokens: 2,
      cacheCreationInputTokens: null,
      cacheReadInputTokens: null,
      costUsd: 1.5,
      contextWindow: 200000
    })
    const activity: ChatActivitySnapshot = {
      type: 'chat.activity',
      sessionId: 's1',
      revision: 2,
      foreground: 'idle',
      transport: 'idle',
      queuedCount: 0,
      deliveryPendingCount: 0,
      residualCount: 0,
      backgroundTaskCount: 0
    }
    expect(await loadLatest('s1', () => activity)).toMatchObject({
      id: 's1',
      backend: 'claude',
      agentKind: 'code',
      title: 's1',
      providerKey: 'claude-local',
      modelFamily: 'model-a',
      projectId: null,
      cwd: '/managed/wt',
      extraDirs: [],
      messages: [
        {
          id: `m:${messageId}`,
          role: 'assistant',
          createdAt: 2,
          incomplete: true,
          parts: [
            { type: 'text', text: 'answer' },
            { type: 'tool_result', toolRunId: 'tool-1', result: 'done', isError: false }
          ]
        },
        { id: `m:${userId}`, role: 'user', createdAt: 3, parts: [{ type: 'text', text: 'next' }] }
      ],
      lastTelemetry: {
        model: 'model-a',
        inputTokens: 10,
        outputTokens: 2,
        costUsd: 1.5,
        modelUsage: {
          'model-a': { inputTokens: 10, outputTokens: 2, costUsd: 1.5, contextWindow: 200000 }
        }
      },
      costUsd: 1.5,
      lineage: { parentSessionId: 'parent', relation: 'fork', parentTitle: 'parent' },
      worktree: { sourceCwd: '/repo/src', repoRoot: '/repo' },
      activity
    })
    expect(fallback).not.toHaveBeenCalled()
  })

  it('uses cwd fallback and omits absent metadata without inventing payload for invalid JSON', async () => {
    const id = session()
    queries.appendPart({
      messageId: id,
      type: 'reasoning',
      toolRunId: null,
      payloadJson: 'invalid json'
    })
    expect(await loadLatest('s1')).toMatchObject({
      id: 's1',
      backend: 'claude',
      agentKind: 'code',
      title: 's1',
      providerKey: 'claude-local',
      modelFamily: null,
      projectId: null,
      cwd: '/fallback/default',
      extraDirs: [],
      messages: [
        {
          id: 'm:1',
          role: 'assistant',
          createdAt: 2,
          incomplete: true,
          parts: [{ type: 'text', text: 'answer' }, { type: 'reasoning' }]
        }
      ]
    })
    expect(fallback).toHaveBeenCalledWith(null)
  })

  it('omits lineage after parent deletion and returns null if metadata disappears', async () => {
    session('parent')
    session()
    queries.insertLineage({
      childSessionId: 's1',
      parentSessionId: 'parent',
      relation: 'handoff',
      forkPointMessageIdx: null,
      createdAt: 3
    })
    queries.deleteSession('parent')
    expect(await loadLatest('s1')).not.toHaveProperty('lineage')
    vi.spyOn(queries, 'getSessionById').mockReturnValue(undefined)
    expect(await loadLatest('s1')).toBeNull()
  })

  it('turns storage errors into unavailable page replies', async () => {
    session()
    vi.spyOn(queries.historyIndex, 'parts').mockImplementation(() => {
      throw new Error('fixture read failure')
    })
    await expect(loadLatest('s1')).rejects.toThrow('Unable to load session history: unavailable')
  })
})

describe('session refresh IPC updates native history and serves bounded latest pages', () => {
  function value(): NativeHistorySnapshot {
    return {
      sessionId: 's1',
      cwd: '/fixture',
      sourceKey: 'fixture-native-store',
      revision: 'revision-1',
      messages: [
        {
          id: 'native-original',
          role: 'assistant',
          createdAt: 2,
          parts: [{ type: 'text', text: 'answer' }]
        }
      ],
      raw: { mainOnly: true }
    }
  }

  function refresher(
    read: () => Promise<NativeHistoryResult>
  ): (id: string) => Promise<LoadedSession['nativeSync']> {
    return (id) => refreshNativeHistory(id, { db: queries, isBusy: () => false, read })
  }

  async function openAndRefresh(
    sessionId: string,
    refresh: (id: string) => Promise<LoadedSession['nativeSync']>
  ): Promise<LoadedSession | null> {
    const cached = await loadLatest(sessionId, undefined, refresh)
    const id = nextRequest++
    const result = (await invokeChannel(
      CHANNELS.sessionRefresh,
      { sessionId, requestId: id, openGeneration: id },
      fakeClient()
    )) as RefreshSessionResult
    if (result.status === 'updated') return result.session
    return cached && { ...cached, ...('message' in result ? { nativeSync: result } : {}) }
  }

  it('imports terminal user, assistant and tool messages and reopens twice without duplication', async () => {
    session()
    const original = queries.loadParts('s1')
    const first = value()
    const next: NativeHistorySnapshot = {
      ...first,
      revision: 'revision-2',
      messages: [
        ...first.messages,
        {
          id: 'native-user',
          role: 'user',
          createdAt: 3,
          parts: [{ type: 'text', text: 'terminal question' }]
        },
        {
          id: 'native-assistant',
          role: 'assistant',
          createdAt: 4,
          parts: [
            {
              type: 'tool_call',
              toolRunId: 'read-1',
              toolName: 'Read',
              args: { file_path: '/fixture/sample.md' }
            },
            { type: 'tool_result', toolRunId: 'read-1', result: 'sample contents', isError: false },
            { type: 'text', text: 'terminal answer' }
          ]
        }
      ]
    }
    const read = vi
      .fn<() => Promise<NativeHistoryResult>>()
      .mockResolvedValueOnce({ status: 'ready', snapshot: first })
      .mockResolvedValue({ status: 'ready', snapshot: next })
    const refresh = refresher(read)

    expect((await openAndRefresh('s1', refresh))?.messages).toHaveLength(1)
    const reopened = await openAndRefresh('s1', refresh)
    expect(reopened?.messages).toEqual(
      next.messages.map(({ id, role, createdAt, parts }) => ({
        id: `n:${id}`,
        role,
        createdAt,
        parts
      }))
    )
    expect((await openAndRefresh('s1', refresh))?.messages).toEqual(reopened?.messages)
    expect(read).toHaveBeenCalledTimes(3)
    expect(queries.searchMessages('terminal')).toHaveLength(2)
    expect(queries.loadParts('s1')).toEqual(original)
    expect(JSON.stringify(reopened)).not.toMatch(/mainOnly|sourceKey|snapshot/)
  })

  it.each(['missing', 'unavailable'] as const)(
    'returns the last snapshot with a %s warning instead of an empty session',
    async (status) => {
      session()
      const read = vi
        .fn<() => Promise<NativeHistoryResult>>()
        .mockResolvedValueOnce({ status: 'ready', snapshot: value() })
        .mockResolvedValue({ status, message: 'fixture native problem' })
      const refresh = refresher(read)
      const before = await openAndRefresh('s1', refresh)
      const after = await openAndRefresh('s1', refresh)

      expect(after?.messages).toEqual(before?.messages)
      expect(after?.nativeSync).toEqual({ status, message: 'fixture native problem' })
      expect(after?.messages).toHaveLength(1)
      expect(queries.nativeHistory.get('s1')).toBeDefined()
    }
  )

  it('does not reopen or query a hidden session', async () => {
    session()
    queries.hideSession('s1')
    const read = vi.fn<() => Promise<NativeHistoryResult>>()
    const activity = vi.fn()
    expect(await loadLatest('s1', activity, refresher(read))).toBeNull()
    expect(read).not.toHaveBeenCalled()
    expect(activity).not.toHaveBeenCalled()
    expect(queries.loadParts('s1')).toHaveLength(1)
  })
})

it('returns DB latest page without starting the slow native reader until refresh is invoked', async () => {
  session()
  const refresh = vi.fn(() => new Promise<LoadedSession['nativeSync']>(() => {}))
  const result = await loadLatest('s1', undefined, refresh)
  expect(result?.messages[0].parts).toEqual([{ type: 'text', text: 'answer' }])
  expect(result?.backend).toBe('claude')
  expect(refresh).not.toHaveBeenCalled()
  void invokeChannel(
    CHANNELS.sessionRefresh,
    { sessionId: 's1', requestId: 9, openGeneration: 9 },
    fakeClient()
  )
  expect(refresh).toHaveBeenCalledExactlyOnceWith('s1')
})

it('splits legacy inline raw before refreshNativeHistory opens the observation window', async () => {
  session()
  const value: NativeHistorySnapshot = {
    sessionId: 's1',
    cwd: '/w',
    sourceKey: 'legacy',
    revision: 'one',
    messages: [{ id: 'n1', role: 'user', createdAt: 1, parts: [{ type: 'text', text: 'legacy' }] }],
    raw: [{ uuid: 'preserved' }]
  }
  db.prepare(
    'INSERT INTO native_history_snapshots (session_id, payload_json, local_frontier, synced_at) VALUES (?,?,0,1)'
  ).run('s1', JSON.stringify(value))
  const compact = vi.spyOn(queries.nativeHistory, 'compactLegacyRaw')
  const observe = vi.spyOn(queries.nativeHistory, 'observe')
  expect(
    await refreshNativeHistory('s1', {
      db: queries,
      isBusy: () => false,
      read: async () => ({ status: 'unchanged' })
    })
  ).toEqual({ status: 'unchanged' })
  expect(compact).toHaveBeenCalledWith('s1')
  expect(compact.mock.invocationCallOrder[0]).toBeLessThan(observe.mock.invocationCallOrder[0])
  expect(JSON.parse(queries.nativeHistory.raw('s1')!)).toEqual(value.raw)
  expect(JSON.parse(queries.nativeHistory.get('s1')!.payload_json)).not.toHaveProperty('raw')
  // 재시도 시 이미 분리된 행은 다시 쓰지 않는다(변경 0).
  expect(queries.nativeHistory.compactLegacyRaw('s1')).toBe(0)
})
