import Database from 'better-sqlite3'
import { expect, it } from 'vitest'
import type {
  NativeHistoryResult,
  NativeHistorySnapshot
} from '../../../node/adapters/common/native-history'
import { restoreRecoveryResult } from '../../../node/features/history/native-recovery'
import { applyMigrations } from '../../infra/db/migrate'
import { DbQueries } from '../../infra/db/queries'
import { readHistoryPage } from './history-page'
import { refreshNativeHistory } from './native-sync'
import { loadSession } from './reader'
import { HistoryIndex } from './turn-index'

// 에이전트 호스트의 `native-session.restored-history.test.ts` 가 원본 파일 → 동기화 결과를 만든다. 여기서는 그
// 결과(어댑터가 낼 법한 스냅샷)를 받은 데이터 호스트가 보관 대화·검색·쪽 읽기를 어떻게 남기는지 본다.
const id = 'restored-session'
const cwd = '/work/restored'
const uuid = '8ab5ea0b-7ad2-424a-875c-e218a9e4d419'
const answerId = 'e914fc58-b3be-4c9c-96e6-7cf5ebd0cb70'
const prompt = 'bd546287-d5d4-48db-91f8-060b33318907'
const reply = '7d659565-4a42-4f87-ab67-f15981c928dd'

function snapshot(
  revision: string,
  messages: NativeHistorySnapshot['messages']
): NativeHistoryResult {
  return {
    status: 'ready',
    snapshot: { sessionId: id, cwd, sourceKey: 'claude-file', revision, messages }
  }
}
const text = (value: string): Array<{ type: 'text'; text: string }> => [
  { type: 'text', text: value }
]

it('keeps the archive searchable and follows only the replacement Claude file after the old UUID returns', async () => {
  const sqlite = new Database(':memory:')
  try {
    sqlite.pragma('foreign_keys = ON')
    applyMigrations(sqlite)
    const db = new DbQueries(sqlite)
    db.insertSession({ id, backend: 'claude', createdAt: 1, title: null, projectId: null, cwd })
    const sync = (read: NativeHistoryResult): ReturnType<typeof refreshNativeHistory> =>
      refreshNativeHistory(id, { db, isBusy: () => false, read: async () => read })

    // 처음 원본 — 보관 대화로 남는다.
    expect(
      (
        await sync(
          snapshot('r1', [
            { id: uuid, role: 'user', createdAt: 1, parts: text('archiveterm') },
            { id: answerId, role: 'assistant', createdAt: 2, parts: text('answer') }
          ])
        )
      ).status
    ).toBe('ready')

    // 원본이 사라져 에이전트가 대체 세션을 만들었다 — 복구 준비 쓰기와 첫 입력 영수증.
    const archive = loadSession(db, id, () => cwd)!.messages
    const observed = db.nativeHistory.observe(id)
    db.nativeHistory.prepareRecovery({
      sessionId: id,
      nativeId: 'replacement-native-id',
      freshStart: true,
      archiveJson: JSON.stringify(archive),
      frontier: observed.frontier,
      expectedVersion: observed.version,
      messages: archive.map((message, index) => ({
        id: String(index),
        role: message.role,
        createdAt: message.createdAt,
        content: message.parts.flatMap((part) => (part.type === 'text' ? [part.text] : [])).join('')
      }))
    })
    db.nativeHistory.recoveryPrompt(id, prompt, 'currentterm')

    // 에이전트는 대체 파일만 읽고 복구 접두를 가려 돌려준다(옛 UUID 의 'returnedterm' 은 오지 않는다).
    const restored = restoreRecoveryResult(
      snapshot('r2', [
        { id: prompt, role: 'user', createdAt: 3, parts: text('archiveterm + currentterm') },
        { id: reply, role: 'assistant', createdAt: 4, parts: text('replacement answer') }
      ]),
      id,
      db.nativeHistory.recovery(id)
    )
    expect((await sync(restored)).status).toBe('ready')

    const full = loadSession(db, id, () => cwd)!
    expect(full.id).toBe(id)
    expect(full.messages.map((m) => m.id)).toEqual(
      [uuid, answerId, prompt, reply].map((key) => 'n:' + key)
    )
    expect(db.searchMessages('returnedterm')).toEqual([])
    const index = new HistoryIndex(db)
    const published = await index.prepare(id)
    expect(published?.generation).toBeTruthy()
    for (const [term, source, key] of [
      ['archiveterm', 'archive', uuid],
      ['currentterm', 'native', prompt]
    ]) {
      const hits = db.searchMessages(term)
      expect(hits).toHaveLength(1)
      expect(hits[0].locator).toMatchObject({ source, session: id })
      const page = readHistoryPage(
        { db, getCwd: () => cwd },
        {
          sessionId: id,
          requestId: 1,
          openGeneration: 2,
          kind: 'target',
          locator: hits[0].locator!
        },
        published!.generation
      )
      expect(page).toMatchObject({
        status: 'ok',
        targetMessage: 'n:' + key,
        session: {
          id,
          messages: expect.arrayContaining([
            {
              ...full.messages.find((m) => m.id === 'n:' + key),
              parts: [{ type: 'text', text: term }]
            }
          ])
        }
      })
    }
    index.stop()
  } finally {
    sqlite.close()
  }
})
