import Database from 'better-sqlite3'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AppMessagePart, LoadedSession } from '../../../shared/ipc'
import type {
  NativeHistoryMessage,
  NativeHistoryResult,
  NativeHistorySnapshot
} from '../../adapters/common/native-history'
import {
  readOpenCodeHistory,
  type NativeReadDependencies
} from '../../../agent/adapters/opencode/v1/native-history'
import { openFileDatabase } from '../../infra/db/file-database'
import { applyMigrations } from '../../../data/infra/db/migrate'
import { DbQueries } from '../../../data/infra/db/queries'
import { refreshNativeHistory } from '../../../data/features/history/native-sync'
import { loadSession } from '../../../data/features/history/reader'

let db: Database.Database
let queries: DbQueries

beforeEach(() => {
  db = new Database(':memory:')
  db.pragma('foreign_keys = ON')
  applyMigrations(db)
  queries = new DbQueries(db)
  queries.insertProject({ id: 'project', name: 'Project', instructions: '', createdAt: 1 })
  queries.insertSession({
    id: 'session',
    backend: 'opencode',
    title: 'Native history',
    projectId: 'project',
    cwd: 'C:/fixture/worktree',
    createdAt: 1
  })
})

afterEach(() => db.close())

function local(text: string, role: 'user' | 'assistant' = 'assistant'): number {
  const id = queries.appendMessage({ sessionId: 'session', role, content: text, createdAt: 2 })
  queries.appendPart({
    messageId: id,
    type: 'text',
    toolRunId: null,
    payloadJson: JSON.stringify({ text })
  })
  return id
}

function native(
  id: string,
  text: string,
  role: 'user' | 'assistant' = 'assistant'
): NativeHistoryMessage {
  return { id, role, createdAt: 2, parts: [{ type: 'text', text }] }
}

function snapshot(
  messages: NativeHistoryMessage[],
  revision = 'revision-1'
): NativeHistorySnapshot {
  return {
    sessionId: 'session',
    cwd: 'C:/fixture/worktree',
    sourceKey: 'fixture-native-store',
    revision,
    messages,
    raw: { storageOnly: true }
  }
}

async function sync(value: NativeHistorySnapshot): Promise<LoadedSession['nativeSync']> {
  return refreshNativeHistory('session', {
    db: queries,
    isBusy: () => false,
    read: async () => ({ status: 'ready', snapshot: value })
  })
}

function loaded(): LoadedSession | null {
  return loadSession(queries, 'session', () => 'C:/fallback')
}

function transcriptText(): string[] {
  return (
    loaded()?.messages.flatMap((message) =>
      message.parts.flatMap((part) => (part.type === 'text' ? [part.text] : []))
    ) ?? []
  )
}

describe('native history with the migrated SQLite archive', () => {
  it('keeps row identities and touches only changed messages while deleting absent native IDs', async () => {
    await sync(
      snapshot([native('keep', 'stable'), native('change', 'before'), native('remove', 'obsolete')])
    )
    const rows = (): unknown[] =>
      db.prepare('SELECT id, native_id FROM native_history_messages ORDER BY native_id').all()
    const before = rows()
    db.exec(`CREATE TABLE fixture_updates (native_id TEXT);
      CREATE TRIGGER fixture_update AFTER UPDATE ON native_history_messages BEGIN INSERT INTO fixture_updates VALUES (NEW.native_id); END;`)
    await sync(snapshot([native('keep', 'stable'), native('change', 'after')], 'next'))
    expect(rows()).toEqual(
      before.filter((row) => (row as { native_id: string }).native_id !== 'remove')
    )
    expect(db.prepare('SELECT native_id FROM fixture_updates').all()).toEqual([
      { native_id: 'change' }
    ])
    expect(queries.searchMessages('before')).toEqual([])
    expect(queries.searchMessages('after')).toHaveLength(1)
    const prepare = vi.spyOn(db, 'prepare')
    try {
      queries.nativeHistory.get('session')
      queries.nativeHistory.observe('session')
      queries.nativeHistory.bindings('session')
      queries.nativeHistory.search('stable', 10)
      expect(prepare).not.toHaveBeenCalled()
    } finally {
      prepare.mockRestore()
    }
  })
  it('atomically stores the snapshot, local frontier and searchable native text without replacing local rows', async () => {
    const frontier = local('archivedobsolete')
    const original = queries.loadParts('session')
    const value = snapshot([
      native('native-user', 'terminalquestion', 'user'),
      native('native-answer', 'terminalanswer')
    ])

    expect(await sync(value)).toMatchObject({ status: 'ready' })
    expect(queries.nativeHistory.get('session')).toEqual({
      payload_json: JSON.stringify({ ...value, raw: undefined }),
      cursor_json: null,
      local_frontier: frontier,
      synced_at: expect.any(Number)
    })
    expect(transcriptText()).toEqual(['terminalquestion', 'terminalanswer'])
    expect(queries.loadParts('session')).toEqual(original)
    expect(queries.searchMessages('archivedobsolete')).toEqual([])
    expect(queries.searchMessages('terminalanswer')).toEqual([
      expect.objectContaining({
        session_id: 'session',
        role: 'assistant',
        message_id: expect.any(Number)
      })
    ])
    expect(queries.searchMessages('terminalanswer')[0].message_id).toBeLessThan(0)
    expect(loaded()).not.toHaveProperty('raw')
    expect(loaded()).not.toHaveProperty('sourceKey')
    expect(loaded()?.messages[0]?.id).toBe('n:native-user')

    // Re-running the production migration runner must not replace the archived snapshot.
    applyMigrations(db)
    expect(queries.nativeHistory.get('session')?.payload_json).toBe(
      JSON.stringify({ ...value, raw: undefined })
    )
    expect(db.pragma('foreign_key_check')).toEqual([])
  })

  it('replaces repeated native IDs and their old FTS content without accumulating duplicate messages', async () => {
    local('legacy')
    await sync(snapshot([native('same-id', 'previouskeyword')]))
    const updated = snapshot([native('same-id', 'replacementkeyword')], 'revision-2')
    expect(await sync(updated)).toMatchObject({ status: 'ready' })
    expect(await sync(updated)).toMatchObject({ status: 'ready' })

    expect(db.prepare('SELECT native_id, content FROM native_history_messages').all()).toEqual([
      { native_id: 'same-id', content: 'replacementkeyword' }
    ])
    expect(transcriptText()).toEqual(['replacementkeyword'])
    expect(queries.searchMessages('previouskeyword')).toEqual([])
    expect(queries.searchMessages('replacementkeyword')).toHaveLength(1)
    expect(db.prepare('SELECT COUNT(*) AS count FROM native_history_snapshots').get()).toEqual({
      count: 1
    })
  })

  it('preserves live rows after the frontier and absorbs them once in the next complete native snapshot', async () => {
    const before = local('before')
    const first = native('first-id', 'before')
    await sync(snapshot([first]))
    const tail = local('livetext')
    expect(tail).toBeGreaterThan(before)
    expect(transcriptText()).toEqual(['before', 'livetext'])
    expect(queries.searchMessages('livetext')).toEqual([
      expect.objectContaining({ message_id: tail })
    ])

    expect(
      await sync(snapshot([first, native('tail-id', 'livetext')], 'revision-2'))
    ).toMatchObject({ status: 'ready' })
    expect(queries.nativeHistory.get('session')?.local_frontier).toBe(tail)
    expect(transcriptText()).toEqual(['before', 'livetext'])
    const hits = queries.searchMessages('livetext')
    expect(hits).toHaveLength(1)
    expect(hits[0].message_id).toBeLessThan(0)
    expect(queries.loadParts('session')).toHaveLength(2)
  })

  it('rolls back snapshot, frontier, native rows and FTS when a write fails after partial insertion', async () => {
    local('firstlocal')
    await sync(snapshot([native('first-id', 'originalkeyword')]))
    const previous = queries.nativeHistory.get('session')
    const nativeRows = db.prepare('SELECT * FROM native_history_messages').all()
    local('unabsorbedtail')
    db.exec(`CREATE TRIGGER fixture_native_insert_failure BEFORE INSERT ON native_history_messages
      WHEN NEW.native_id = 'reject' BEGIN SELECT RAISE(ABORT, 'fixture write failure'); END;`)

    expect(
      await sync(
        snapshot(
          [native('accepted-first', 'partialkeyword'), native('reject', 'rejectedkeyword')],
          'revision-2'
        )
      )
    ).toEqual({ status: 'unavailable', message: expect.any(String) })

    expect(queries.nativeHistory.get('session')).toEqual(previous)
    expect(db.prepare('SELECT * FROM native_history_messages').all()).toEqual(nativeRows)
    expect(transcriptText()).toEqual(['originalkeyword', 'unabsorbedtail'])
    expect(queries.searchMessages('originalkeyword')).toHaveLength(1)
    expect(queries.searchMessages('unabsorbedtail')).toHaveLength(1)
    expect(queries.searchMessages('partialkeyword')).toEqual([])
    expect(queries.searchMessages('rejectedkeyword')).toEqual([])
  })

  it('rejects a stale transaction version and a late read after a local write', async () => {
    local('before')
    await sync(snapshot([native('first', 'before')]))
    const previous = queries.nativeHistory.get('session')
    const observed = queries.nativeHistory.observe('session')
    const read = vi.fn<() => Promise<NativeHistoryResult>>()
    let resolve!: (value: NativeHistoryResult) => void
    read.mockReturnValue(
      new Promise((done) => {
        resolve = done
      })
    )
    const pending = refreshNativeHistory('session', { db: queries, isBusy: () => false, read })
    // 바쁨 판정이 비동기다(0324 — 에이전트 호스트에 묻는다). 읽기가 시작된 뒤의 로컬 쓰기를 만든다.
    await vi.waitFor(() => expect(read).toHaveBeenCalledOnce())
    local('duringread')
    const next = snapshot([native('different', 'stalesnapshot')], 'revision-2')
    expect(
      queries.nativeHistory.replace({
        sessionId: 'session',
        payloadJson: JSON.stringify(next),
        frontier: observed.frontier,
        expectedVersion: observed.version,
        messages: [],
        now: 100
      })
    ).toBe(false)
    resolve({ status: 'ready', snapshot: next })

    expect(await pending).toEqual({ status: 'busy' })
    expect(read).toHaveBeenCalledOnce()
    expect(queries.nativeHistory.get('session')).toEqual(previous)
    expect(transcriptText()).toEqual(['before', 'duringread'])
    expect(queries.searchMessages('stalesnapshot')).toEqual([])
  })

  it.each(['missing', 'unavailable', 'migration-required'] as const)(
    'keeps the prior snapshot and local tail when native read reports %s',
    async (status) => {
      local('oldlocal')
      await sync(snapshot([native('stable', 'archivednative')]))
      const previous = queries.nativeHistory.get('session')
      local('newlocaltail')
      expect(
        await refreshNativeHistory('session', {
          db: queries,
          isBusy: () => false,
          read: async () => ({ status, message: 'fixture native problem' })
        })
      ).toEqual({ status, message: 'fixture native problem' })
      expect(queries.nativeHistory.get('session')).toEqual(previous)
      expect(transcriptText()).toEqual(['archivednative', 'newlocaltail'])
      expect(queries.searchMessages('archivednative')).toHaveLength(1)
      expect(queries.searchMessages('newlocaltail')).toHaveLength(1)
    }
  )

  it('joins a user attachment only by its native ID and retains unmapped metadata without duplicate body text', async () => {
    const mapped = local('samebody', 'user')
    const orphan = local('samebody', 'user')
    const attachment: AppMessagePart = {
      type: 'attachment',
      attachments: [
        {
          id: 'attachment',
          name: 'sample.png',
          kind: 'image',
          mimeType: 'image/png',
          previewDataUrl: 'data:image/png;base64,fixture',
          path: 'C:/fixture/sample.png'
        }
      ]
    }
    const orphanAttachment: AppMessagePart = {
      type: 'attachment',
      attachments: [{ id: 'orphan', name: 'legacy.txt', kind: 'file', mimeType: 'text/plain' }]
    }
    for (const [messageId, part] of [
      [mapped, attachment],
      [orphan, orphanAttachment]
    ] as const) {
      const { type, ...payload } = part
      queries.appendPart({ messageId, type, toolRunId: null, payloadJson: JSON.stringify(payload) })
    }
    queries.nativeHistory.bind(mapped, 'native-user')
    queries.nativeHistory.bind(mapped, 'native-user')
    const original = queries.loadParts('session')

    expect(await sync(snapshot([native('native-user', 'samebody', 'user')]))).toMatchObject({
      status: 'ready'
    })
    const view = loaded()
    expect(view?.messages).toEqual([
      {
        id: 'm:1',
        role: 'user',
        createdAt: 2,
        parts: [{ type: 'text', text: 'samebody' }, attachment]
      },
      { id: 'm:2#o', role: 'user', createdAt: 2, parts: [orphanAttachment] }
    ])
    expect(view?.nativeSync).toEqual({ status: 'ready', message: expect.any(String) })
    expect(queries.nativeHistory.bindings('session')).toEqual([
      { message_id: mapped, native_message_id: 'native-user' }
    ])
    expect(queries.loadParts('session')).toEqual(original)
  })

  it('hides every discovery path while retaining snapshot, source rows, usage, artifacts, journal and worktree', async () => {
    queries.insertManagedWorktree({
      id: 'worktree',
      repoRoot: 'C:/fixture/repo',
      sourceCwd: 'C:/fixture/repo',
      worktreeRoot: 'C:/fixture/worktree',
      branch: 'work/native',
      baseOid: 'a'.repeat(40),
      createdAt: 1
    })
    queries.bindManagedWorktreeForCwd('session', 'C:/fixture/worktree')
    const id = local('localkeyword')
    queries.nativeHistory.bind(id, 'native-answer')
    queries.usage.insertTurnUsage({
      sessionId: 'session',
      messageId: id,
      createdAt: 2,
      inputTokens: 10,
      outputTokens: 4,
      cacheCreationInputTokens: null,
      cacheReadInputTokens: null,
      totalCostUsd: 0.25
    })
    db.prepare(
      `INSERT INTO artifact_files
      (id, relative_path, filename, kind, size_bytes, hash, created_at)
      VALUES ('file', 'fixture/output.md', 'output.md', 'markdown', 10, 'fixturehash', 2)`
    ).run()
    db.prepare(
      `INSERT INTO session_artifacts
      (id, session_id, artifact_file_id, message_id, tool_run_id, title, input_source, published_at)
      VALUES ('artifact', 'session', 'file', ?, 'tool', 'Output', 'fixture', 2)`
    ).run(id)
    db.prepare(
      `INSERT INTO background_task_events
      (session_id, generation, sequence, received_at, event_type, event_key, payload_json)
      VALUES ('session', 'generation', 1, 2, 'task.completed', 'event', '{}')`
    ).run()
    await sync(snapshot([native('native-answer', 'nativekeyword')]))
    local('tailkeyword')

    const tables = [
      'messages',
      'message_parts',
      'turn_usage',
      'artifact_files',
      'session_artifacts',
      'background_task_events',
      'managed_worktrees',
      'native_history_snapshots',
      'native_history_messages',
      'native_message_bindings'
    ]
    const preserved = tables.map((table) => db.prepare(`SELECT * FROM ${table}`).all())
    expect(queries.listSessions()).toHaveLength(1)
    expect(queries.listSessionsByProject('project')).toHaveLength(1)
    expect(queries.searchMessages('nativekeyword')).toHaveLength(1)
    expect(queries.searchMessages('tailkeyword')).toHaveLength(1)
    expect(loaded()?.costUsd).toBe(0.25)

    queries.hideSession('session', 100)
    queries.hideSession('session', 200)
    queries.insertSession({
      id: 'session',
      backend: 'opencode',
      title: 'late init',
      projectId: 'project',
      createdAt: 3
    })
    expect(queries.listSessions()).toEqual([])
    expect(queries.listSessionsByProject('project')).toEqual([])
    expect(queries.getSessionById('session')).toBeUndefined()
    expect(queries.searchMessages('nativekeyword')).toEqual([])
    expect(queries.searchMessages('tailkeyword')).toEqual([])
    expect(queries.searchMessages('localkeyword')).toEqual([])
    expect(loaded()).toBeNull()
    expect(db.prepare('SELECT hidden_at FROM sessions WHERE id = ?').get('session')).toEqual({
      hidden_at: 100
    })
    expect(tables.map((table) => db.prepare(`SELECT * FROM ${table}`).all())).toEqual(preserved)
    expect(db.pragma('foreign_key_check')).toEqual([])

    const read = vi.fn()
    expect(
      await refreshNativeHistory('session', { db: queries, isBusy: () => false, read })
    ).toEqual({
      status: 'missing',
      message: expect.any(String)
    })
    expect(read).not.toHaveBeenCalled()
    const observed = queries.nativeHistory.observe('session')
    expect(
      queries.nativeHistory.replace({
        sessionId: 'session',
        payloadJson: '{}',
        frontier: observed.frontier,
        expectedVersion: observed.version,
        messages: [],
        now: 300
      })
    ).toBe(false)
    expect(tables.map((table) => db.prepare(`SELECT * FROM ${table}`).all())).toEqual(preserved)
  })
})

it('stores per-session cursors atomically, restores them through a new query owner, and preserves them on failure', async () => {
  const value = snapshot([native('a1', 'cursororiginal')])
  const cursor = {
    version: 1 as const,
    sourceKey: value.sourceKey,
    revision: value.revision,
    checkpoint: { offset: 123 }
  }
  expect(queries.nativeHistory.get('session')).toBeUndefined()
  await refreshNativeHistory('session', {
    db: queries,
    isBusy: () => false,
    read: async (previous) => {
      expect(previous).toBeUndefined()
      return { status: 'ready', snapshot: value, cursor }
    }
  })
  const reopened = new DbQueries(db)
  expect(JSON.parse(reopened.nativeHistory.get('session')!.cursor_json!)).toEqual(cursor)
  queries.insertSession({
    id: 'other',
    backend: 'claude',
    title: null,
    projectId: null,
    createdAt: 1
  })
  expect(queries.nativeHistory.get('other')).toBeUndefined()
  const before = queries.nativeHistory.get('session')
  const version = queries.nativeHistory.observe('session').version
  expect(
    await refreshNativeHistory('session', {
      db: reopened,
      isBusy: () => false,
      read: async (previous) => {
        expect(previous?.snapshot).toEqual({ ...value, raw: undefined })
        expect(previous?.cursor).toEqual(cursor)
        expect(previous?.raw?.()).toEqual(value.raw)
        return { status: 'unchanged' }
      }
    })
  ).toEqual({ status: 'unchanged' })
  expect(queries.nativeHistory.observe('session').version).toBe(version)
  db.exec(
    "CREATE TRIGGER cursor_failure BEFORE INSERT ON native_history_messages BEGIN SELECT RAISE(ABORT, 'fixture'); END"
  )
  const next = snapshot([native('a2', 'cursorchanged')], 'next')
  expect(
    (
      await refreshNativeHistory('session', {
        db: queries,
        isBusy: () => false,
        read: async () => ({
          status: 'ready',
          snapshot: next,
          cursor: { ...cursor, revision: 'next', checkpoint: { offset: 999 } }
        })
      })
    )?.status
  ).toBe('unavailable')
  expect(queries.nativeHistory.get('session')).toEqual(before)
  expect(queries.searchMessages('cursororiginal')).toHaveLength(1)
  expect(queries.searchMessages('cursorchanged')).toHaveLength(0)
})

it('upgrades a cursorless archive on its first native read', async () => {
  const value = snapshot([native('a1', 'legacy')])
  await sync(value)
  await refreshNativeHistory('session', {
    db: queries,
    isBusy: () => false,
    read: async (previous) => {
      expect(previous?.cursor).toBeUndefined()
      expect(previous?.snapshot).toEqual({ ...value, raw: undefined })
      expect(previous?.raw?.()).toEqual(value.raw)
      return {
        status: 'ready',
        snapshot: value,
        cursor: {
          version: 1,
          sourceKey: value.sourceKey,
          revision: value.revision,
          checkpoint: { sequence: 8 }
        }
      }
    }
  })
  expect(JSON.parse(queries.nativeHistory.get('session')!.cursor_json!).checkpoint).toEqual({
    sequence: 8
  })
})

it('persists the committed cursor after closing and reopening a file database', async () => {
  const root = mkdtempSync(join(tmpdir(), 'orcinus-orca-cursor-restart-'))
  const file = join(root, 'cache.db')
  try {
    const value = snapshot([native('saved', 'persisted')])
    await refreshNativeHistory('session', {
      db: queries,
      isBusy: () => false,
      read: async () => ({
        status: 'ready',
        snapshot: value,
        cursor: {
          version: 1,
          sourceKey: value.sourceKey,
          revision: value.revision,
          checkpoint: { offset: 456 }
        }
      })
    })
    await db.backup(file)
    const reopened = openFileDatabase(file)
    try {
      applyMigrations(reopened)
      const restored = new DbQueries(reopened)
      expect(
        JSON.parse(restored.nativeHistory.get('session')!.cursor_json!).checkpoint.offset
      ).toBe(456)
      expect(loadSession(restored, 'session', () => 'C:/fallback')?.backend).toBe('opencode')
      expect(restored.searchMessages('persisted')).toHaveLength(1)
    } finally {
      reopened.close()
    }
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

it('commits the OpenCode reader result and checkpoint through the common transaction', async () => {
  const source = { id: 'session', directory: 'C:/fixture/worktree' }
  const body = [
    {
      info: { id: 'native-u', role: 'user', time: { created: 1 } },
      parts: [
        {
          id: 'u-part',
          messageID: 'native-u',
          sessionID: 'session',
          type: 'text',
          text: 'external question'
        }
      ]
    },
    {
      info: {
        id: 'native-a',
        role: 'assistant',
        parentID: 'native-u',
        cost: 0,
        tokens: { input: 1, output: 1, reasoning: 0, cache: { read: 0, write: 0 } },
        time: { created: 2, completed: 3 },
        finish: 'stop'
      },
      parts: [
        {
          id: 'a-part',
          messageID: 'native-a',
          sessionID: 'session',
          type: 'text',
          text: 'external answer'
        }
      ]
    }
  ]
  const request = { sessionId: 'session', cwd: source.directory }
  const client = {
    session: {
      get: async () => ({ data: source, response: new Response() }),
      messages: async () => ({ data: body, response: new Response() })
    }
  } as unknown as Awaited<ReturnType<NativeReadDependencies['client']>>
  const read = async (
    previous?: import('../../adapters/common/native-history').NativeHistoryRequest['previous']
  ): Promise<NativeHistoryResult> =>
    readOpenCodeHistory(
      { ...request, previous },
      {
        client: async () => client,
        sourceKey: async () => 'native-db',
        probe: async () => ({ kind: 'opencode-sqlite', sequence: 4, digest: 'native-projection' })
      }
    )
  expect(
    await refreshNativeHistory('session', { db: queries, isBusy: () => false, read })
  ).toMatchObject({ status: 'ready' })
  expect(transcriptText()).toEqual(['external question', 'external answer'])
  expect(JSON.parse(queries.nativeHistory.raw('session')!)).toEqual({
    session: source,
    messages: body
  })
  expect(JSON.parse(queries.nativeHistory.get('session')!.cursor_json!).checkpoint).toMatchObject({
    sequence: 4,
    digest: 'native-projection'
  })
  expect(await refreshNativeHistory('session', { db: queries, isBusy: () => false, read })).toEqual(
    { status: 'unchanged' }
  )
})

it.each(
  [[{ uuid: 'raw-original' }], { nested: [1, true] }, 'raw-text', 42, false, null].map((raw) => [
    raw
  ])
)('atomically splits a legacy raw value once and keeps display reads lean: %j', async (raw) => {
  const value = { ...snapshot([native('raw-message', 'display remains')]), raw }
  const before = queries.nativeHistory.observe('session')
  queries.nativeHistory.replace({
    sessionId: 'session',
    payloadJson: JSON.stringify(value),
    frontier: before.frontier,
    expectedVersion: before.version,
    messages: [],
    now: 1
  })
  // Recreate a legacy row, whose new column has not been populated yet.
  db.prepare('UPDATE native_history_snapshots SET raw_json=NULL WHERE session_id=?').run('session')
  expect(queries.nativeHistory.compactLegacyRaw('session')).toBe(1)
  expect(JSON.parse(queries.nativeHistory.raw('session')!)).toEqual(raw)
  expect(JSON.parse(queries.nativeHistory.get('session')!.payload_json)).not.toHaveProperty('raw')
  expect(queries.nativeHistory.get('session')).not.toHaveProperty('raw_json')
  expect(queries.nativeHistory.compactLegacyRaw('session')).toBe(0)
  expect(transcriptText()).toContain('display remains')
  expect(await sync(value)).toMatchObject({ status: 'ready' })
  expect(JSON.parse(queries.nativeHistory.raw('session')!)).toEqual(raw)
})
