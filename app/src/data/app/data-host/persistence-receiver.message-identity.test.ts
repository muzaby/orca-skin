/**
 * VP-02 · ST-01 · AC1 (data side) — 에이전트 호스트 송신기가 낸 프레임(계약 표본)을 수신기가 받아
 * 저장하고 재로드한 목록이 고정 입력의 기대와 같다.
 */
import Database from 'better-sqlite3'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  ST01_CONFIRMED_FAILURE,
  ST01_EXPECTED_MESSAGES,
  ST01_SESSION_ID,
  summarizeMessage
} from '../../../shared/message-identity.testfixture'
import { PERSISTENCE_SCENARIOS } from '../../../node/shared/contract-persistence.testfixture'
import { loadSession } from '../../features/history/reader'
import { applyMigrations } from '../../infra/db/migrate'
import { DbQueries } from '../../infra/db/queries'
import { replayFrames } from './persistence-replay.testfixture'
import { createPersistenceReceiver } from './persistence-receiver'

describe('VP-02 ST-01 message-identity integration (data)', () => {
  const cleanups: Array<() => void> = []

  afterEach(() => {
    while (cleanups.length > 0) cleanups.pop()?.()
  })

  it('라이브 번호 열과 재로드 목록이 고정 입력의 기대와 같다', async () => {
    const sqlite = new Database(':memory:')
    cleanups.push(() => sqlite.close())
    applyMigrations(sqlite)
    const db = new DbQueries(sqlite)
    db.insertSession({
      id: ST01_SESSION_ID,
      backend: 'claude',
      title: 'st01',
      projectId: null,
      createdAt: 1,
      agentKind: 'code'
    })
    const notifyAgent = vi.fn()
    const receiver = createPersistenceReceiver({ db, usage: () => undefined, notifyAgent })
    const frames = PERSISTENCE_SCENARIOS.identity!
    const failureAt = frames.findIndex((frame) => frame.method === 'turn.failureEvent')

    await replayFrames(receiver, frames.slice(0, failureAt))
    expect(sqlite.prepare('SELECT COUNT(*) AS count FROM turn_failures').get()).toEqual({
      count: 0
    })

    // The committed steer owns C. Recommitting the same input must preserve both row identities.
    await replayFrames(receiver, frames.slice(failureAt))
    expect(notifyAgent).not.toHaveBeenCalled()

    const loaded = loadSession(db, ST01_SESSION_ID, () => '/tmp')
    expect(loaded).not.toBeNull()
    const reloadedSummary = loaded!.messages.map((m) =>
      summarizeMessage({ id: m.id, role: m.role, parts: m.parts })
    )
    expect(reloadedSummary).toEqual(ST01_EXPECTED_MESSAGES)
    expect(loaded!.messages.at(-1)?.parts.at(-1)).toEqual({
      type: 'error',
      error: {
        category: 'stream_error',
        message: 'confirmed continuation failure',
        retryable: true
      },
      failure: ST01_CONFIRMED_FAILURE
    })
    const stored = sqlite
      .prepare(
        `
      SELECT f.owner_message_id AS ownerRow, p.message_id AS assistantRow, m.message_key AS assistantKey
      FROM turn_failures f JOIN message_parts p ON p.id = f.part_id JOIN messages m ON m.id = p.message_id
      WHERE f.session_id = ?
    `
      )
      .all(ST01_SESSION_ID)
    expect(stored).toEqual([{ ownerRow: 3, assistantRow: 5, assistantKey: 'a:3' }])
  })
})
