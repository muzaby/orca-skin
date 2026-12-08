// 데이터 포트 계약 — 생산 측(데이터 호스트). 같은 표본을 에이전트 호스트의
// `native-session.contract.test.ts` 가 소비한다.
import Database from 'better-sqlite3'
import { afterEach, describe, expect, it } from 'vitest'
import {
  DATA_PORT_SAMPLE as SAMPLE,
  DATA_PORT_SESSION_ID
} from '../../../node/shared/contract-data-port.testfixture'
import { applyMigrations } from '../../infra/db/migrate'
import { DbQueries } from '../../infra/db/queries'
import { createDataQueryOps } from './data-ops'

const connections: Database.Database[] = []

afterEach(() => {
  for (const connection of connections.splice(0)) connection.close()
})

function storedDb(): DbQueries {
  const raw = new Database(':memory:')
  connections.push(raw)
  applyMigrations(raw)
  const db = new DbQueries(raw)
  db.insertSession({
    id: DATA_PORT_SESSION_ID,
    backend: 'claude',
    title: null,
    projectId: null,
    createdAt: 1
  })
  const observed = db.nativeHistory.observe(DATA_PORT_SESSION_ID)
  const saved = db.nativeHistory.replace({
    sessionId: DATA_PORT_SESSION_ID,
    frontier: SAMPLE.stored.frontier,
    expectedVersion: observed.version,
    now: SAMPLE.stored.nowMs,
    payloadJson: JSON.stringify(SAMPLE.stored.snapshot),
    cursorJson: JSON.stringify(SAMPLE.stored.cursor),
    rawJson: JSON.stringify(SAMPLE.stored.raw),
    messages: SAMPLE.stored.snapshot.messages.map((message) => ({
      id: message.id,
      role: message.role,
      createdAt: message.createdAt,
      content: message.parts.map((part) => part.text).join('')
    }))
  })
  if (!saved) throw new Error('표본 이력을 심지 못했다')
  return db
}

describe('데이터 포트 계약 — 응답 생산', () => {
  it('저장된 하네스 이력에서 표본이 말한 이전 스냅샷과 짝이 맞는 커서를 낸다', () => {
    const ops = createDataQueryOps({ db: storedDb(), defaultCwd: () => SAMPLE.stored.cwd })

    expect(ops.nativeHistoryPrevious(SAMPLE.sessionId)).toEqual(
      SAMPLE.answers.nativeHistoryPrevious
    )
  })

  it('원본 레코드는 이전 스냅샷과 따로 표본 그대로 낸다', () => {
    const ops = createDataQueryOps({ db: storedDb(), defaultCwd: () => SAMPLE.stored.cwd })

    expect(ops.nativeHistoryRaw(SAMPLE.sessionId)).toEqual(SAMPLE.answers.nativeHistoryRaw)
  })

  it('저장된 이력이 없는 세션에는 이전 스냅샷이 없다고 답한다', () => {
    const ops = createDataQueryOps({ db: storedDb(), defaultCwd: () => SAMPLE.stored.cwd })

    expect(ops.nativeHistoryPrevious('session-without-history')).toBeUndefined()
  })
})
