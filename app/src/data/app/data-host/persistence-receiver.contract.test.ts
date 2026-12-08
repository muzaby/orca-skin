// 저장 스트림 계약 — 소비 측(데이터 호스트). 같은 표본을 에이전트 호스트의
// `persistence-sender.contract.test.ts` 가 생산한다.
import Database from 'better-sqlite3'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { PeerMethod } from '../../../node/shared/peer-protocol'
import { PERSISTENCE_SAMPLE as SAMPLE } from '../../../node/shared/contract-persistence.testfixture'
import { applyMigrations } from '../../infra/db/migrate'
import { DbQueries } from '../../infra/db/queries'
import { createPersistenceReceiver } from './persistence-receiver'

const connections: Database.Database[] = []

afterEach(() => {
  for (const connection of connections.splice(0)) connection.close()
})

describe('저장 스트림 계약 — 수신', () => {
  it('표본 프레임을 도착 순서대로 받으면 표본이 말한 세션·메시지·파트가 저장된다', () => {
    const raw = new Database(':memory:')
    connections.push(raw)
    applyMigrations(raw)
    const db = new DbQueries(raw)
    const notifyAgent = vi.fn()
    const receiver = createPersistenceReceiver({ db, usage: () => undefined, notifyAgent })

    for (const frame of SAMPLE.frames) {
      receiver.notify(frame.method as PeerMethod, structuredClone(frame.payload))
    }

    expect(notifyAgent).not.toHaveBeenCalled()
    expect(db.getSessionById(SAMPLE.sessionId)).toMatchObject(SAMPLE.stored.session)
    const rows = db.loadParts(SAMPLE.sessionId)
    expect(rows[0]).toMatchObject(SAMPLE.stored.message)
    expect(rows.map((row) => ({ type: row.type, tool_run_id: row.tool_run_id }))).toEqual(
      SAMPLE.stored.parts
    )
  })
})
