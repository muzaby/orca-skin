// 하네스 이력 복구의 데이터 쪽 — 에이전트 호스트의 `native-session.test.ts` 가 가짜 데이터 호스트로 보는 약속을
// 진짜 SQLite 위에서 본다: 복구 준비가 보관 대화·검색·영수증을 어떻게 남기는가.
import Database from 'better-sqlite3'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { NativeHistoryResult } from '../../../node/adapters/common/native-history'
import { restoreRecoveryResult } from '../../../node/features/history/native-recovery'
import type { TurnContext } from '../../../node/contracts/turn'
import { openFileDatabase } from '../../../node/infra/db/file-database'
import { applyMigrations } from '../../infra/db/migrate'
import { DbQueries } from '../../infra/db/queries'
import { refreshNativeHistory } from './native-sync'
import { loadSession } from './reader'
import { HistoryWriter } from './writer'

let db: Database.Database
let queries: DbQueries
const sessionId = 'orcinus-orca-session'
const cwd = (): string => 'C:/work'

function open(file: string): void {
  db = file === ':memory:' ? new Database(':memory:') : openFileDatabase(file)
  db.pragma('foreign_keys = ON')
  applyMigrations(db)
  queries = new DbQueries(db)
  queries.insertSession({
    id: sessionId,
    backend: 'opencode',
    title: 'Archive',
    projectId: null,
    cwd: cwd(),
    createdAt: 1
  })
  append('archivedquestion')
  append('archivedanswer', 'assistant')
}
function append(text: string, role: 'user' | 'assistant' = 'user'): void {
  const id = queries.appendMessage({ sessionId, role, content: text, createdAt: Date.now() })
  queries.appendPart({
    messageId: id,
    type: 'text',
    toolRunId: null,
    payloadJson: JSON.stringify({ text })
  })
}
function texts(): string[] {
  return loadSession(queries, sessionId, cwd)!.messages.flatMap((message) =>
    message.parts.flatMap((part) => (part.type === 'text' ? [part.text] : []))
  )
}
function native(messages: Array<{ id: string; text: string }>): NativeHistoryResult {
  return {
    status: 'ready',
    snapshot: {
      sessionId: 'native-new',
      cwd: cwd(),
      sourceKey: 'native-file',
      revision: 'revision',
      messages: messages.map(({ id, text }) => ({
        id,
        role: 'user',
        createdAt: 1,
        parts: [{ type: 'text', text }]
      }))
    }
  }
}
// 에이전트의 복구 준비가 데이터 호스트에 보내는 쓰기(`nativePrepareRecovery`)와 같은 입력.
function prepareRecovery(nativeId: string, expectedVersion?: number): void {
  const archive = loadSession(queries, sessionId, cwd)!.messages
  const before = queries.nativeHistory.observe(sessionId)
  queries.nativeHistory.prepareRecovery({
    sessionId,
    nativeId,
    freshStart: false,
    archiveJson: JSON.stringify(archive),
    frontier: before.frontier,
    expectedVersion: expectedVersion ?? before.version,
    messages: archive.map((message, index) => ({
      id: String(index),
      role: message.role,
      createdAt: message.createdAt,
      content: message.parts.flatMap((part) => (part.type === 'text' ? [part.text] : [])).join('\n')
    }))
  })
}

beforeEach(() => open(':memory:'))
afterEach(() => db.close())

describe('하네스 이력 복구 — 데이터 호스트 저장', () => {
  it('원본 레코드는 표시 스냅샷과 따로 저장되고 원본이 사라져도 표시는 그대로다', async () => {
    const value = native([{ id: 'retained', text: 'retained source question' }])
    if (value.status !== 'ready') throw new Error('snapshot required')
    await refreshNativeHistory(sessionId, {
      db: queries,
      isBusy: () => false,
      read: async () => ({
        ...value,
        snapshot: { ...value.snapshot, sessionId, raw: [{ original: 'retained raw' }] }
      })
    })
    expect(JSON.parse(queries.nativeHistory.get(sessionId)!.payload_json)).not.toHaveProperty('raw')
    expect(JSON.parse(queries.nativeHistory.raw(sessionId)!)).toEqual([
      { original: 'retained raw' }
    ])
    const displayed = texts()
    expect(displayed).toContain('retained source question')
    prepareRecovery('replacement')
    expect(texts()).toEqual(displayed)
  })

  it('복구 준비는 보관 대화와 검색을 한 번씩만 남기고 이전 스냅샷을 비운다', () => {
    prepareRecovery('native-new')
    expect(texts()).toEqual(['archivedquestion', 'archivedanswer'])
    expect(queries.getSessionById(sessionId)?.backend).toBe('opencode')
    expect(queries.nativeHistory.recovery(sessionId)?.native_id).toBe('native-new')
    expect(queries.nativeHistory.get(sessionId)).toBeUndefined()
    expect(queries.searchMessages('archivedanswer')).toHaveLength(1)
  })

  it('그 사이 다른 쓰기가 끼면 복구 준비가 거부되고 보관 대화가 그대로 남는다', () => {
    const observed = queries.nativeHistory.observe(sessionId)
    append('concurrent message')
    expect(() => prepareRecovery('unused-native', observed.version)).toThrow(
      'Conversation changed during native recovery'
    )
    expect(queries.nativeHistory.recovery(sessionId)).toBeUndefined()
    expect(texts()).toEqual(['archivedquestion', 'archivedanswer', 'concurrent message'])
  })

  it('가려진 복구 입력만 표시되고 두 번째 만료에도 첫 세대 행이 겹치지 않는다', async () => {
    prepareRecovery('native-new')
    queries.nativeHistory.recoveryPrompt(sessionId, 'first-prompt', 'new request')
    const restored = restoreRecoveryResult(
      native([{ id: 'first-prompt', text: 'ARCHIVE PREFIX + new request' }]),
      sessionId,
      queries.nativeHistory.recovery(sessionId)
    )
    expect(
      await refreshNativeHistory(sessionId, {
        db: queries,
        isBusy: () => false,
        read: async () => restored
      })
    ).toMatchObject({ status: 'ready' })
    expect(texts()).toEqual(['archivedquestion', 'archivedanswer', 'new request'])
    queries.nativeHistory.acceptRecovery(sessionId, 'first-prompt')
    expect(queries.nativeHistory.recovery(sessionId)?.accepted).toBe(1)
    prepareRecovery('native-newer')
    expect(texts()).toEqual(['archivedquestion', 'archivedanswer', 'new request'])
    expect(queries.nativeHistory.get(sessionId)).toBeUndefined()
    expect(db.pragma('foreign_key_check')).toEqual([])
  })
})

describe('하네스 이력 복구 — 다시 시작', () => {
  it('대체 identity 와 영수증이 다시 열어도 남고 기록기가 사용자 행을 기록하면 정산된다', () => {
    const root = mkdtempSync(join(tmpdir(), 'orcinus-orca-recovery-'))
    const file = join(root, 'recovery.db')
    db.close()
    open(file)
    try {
      prepareRecovery('native-new')
      queries.nativeHistory.recoveryPrompt(sessionId, 'receipt', 'only new input')
      db.close()
      db = openFileDatabase(file)
      queries = new DbQueries(db)
      expect(queries.nativeHistory.recovery(sessionId)).toMatchObject({
        native_id: 'native-new',
        prompt_id: 'receipt',
        accepted: 0
      })
      expect(texts()).toEqual(['archivedquestion', 'archivedanswer'])
      const turn = {
        dbSessionId: sessionId,
        currentAssistantMessageId: null,
        pendingAskAnswers: [],
        askPendingIds: [],
        askResolved: new Map(),
        providerKey: null
      } as unknown as TurnContext
      new HistoryWriter(queries, () => false).commitUserMessage(turn, {
        text: 'only new input',
        nativeMessageId: 'receipt',
        createdAt: 2
      })
      expect(queries.nativeHistory.recovery(sessionId)?.accepted).toBe(1)
      expect(texts()).toEqual(['archivedquestion', 'archivedanswer', 'only new input'])
    } finally {
      db.close()
      db = new Database(':memory:') // afterEach 가 닫을 하나만 남긴다.
      rmSync(root, { recursive: true, force: true })
    }
  })
})
