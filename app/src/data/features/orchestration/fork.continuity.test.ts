// 0064 r2 — fork/handoff 도착 물질화 (소비 측 · 도착 세션 DB). 에이전트가 새 세션 첫 턴에 싣는 계보(계약 표본)로
// 도착 물질화를 돌려, 세션 행 + lineage 영속(fork 는 display 복사 + '분기된 지점' 마커까지)과 새 발화의 idx 가
// 복사 이력 뒤인지 본다 — 실기에서 "세션은 생기는데 렌더러에 아무것도 안 보이는" 회귀 방지.
// 저장기(HistoryWriter)·저장 수신기를 지나는 종단은 `app/data-host/persistence-receiver.continuity.test.ts`.
import Database from 'better-sqlite3'
import { describe, expect, it } from 'vitest'
import { CONTINUITY_SAMPLE as SAMPLE } from '../../../node/shared/contract-continuity.testfixture'
import { applyMigrations } from '../../infra/db/migrate'
import { DbQueries } from '../../infra/db/queries'
import { materializeContinuityArrival } from './fork'

function makeDb(): DbQueries {
  const db = new Database(':memory:')
  db.pragma('foreign_keys = ON')
  applyMigrations(db)
  return new DbQueries(db)
}

function seedSource(q: DbQueries): void {
  const { id, title, turns } = SAMPLE.source
  q.insertSession({ id, backend: 'claude', title, projectId: null, createdAt: 1 })
  turns.forEach((turn, index) => {
    const message = q.appendMessage({
      sessionId: id,
      role: turn.role as 'user' | 'assistant',
      content: turn.text,
      createdAt: index + 1
    })
    q.appendPart({
      messageId: message,
      type: 'text',
      toolRunId: null,
      payloadJson: JSON.stringify({ text: turn.text })
    })
  })
}

// 도착 세션 행 — 에이전트가 `session.updated` 로 만든 세션(저장기가 insertSession 한다).
function arrive(q: DbQueries, arrival: typeof SAMPLE.handoff | typeof SAMPLE.fork): void {
  q.insertSession({
    id: arrival.sessionId,
    backend: 'claude',
    title: 'initialTitle' in arrival ? arrival.initialTitle : null,
    projectId: null,
    createdAt: 3
  })
  materializeContinuityArrival(
    q,
    {
      childSessionId: arrival.sessionId,
      parentSessionId: arrival.lineage.parentSessionId,
      relation: arrival.lineage.relation as 'handoff' | 'fork',
      createdAt: 3
    },
    (db, parent, child) => db.copyMessagesToSession(parent, child)
  )
}

// 도착 직후 첫 user 발화 — 저장기가 이 위치에서 영속한다.
function sendFirst(q: DbQueries, sessionId: string, text: string): void {
  const message = q.appendMessage({ sessionId, role: 'user', content: text, createdAt: 4 })
  q.appendPart({
    messageId: message,
    type: 'text',
    toolRunId: null,
    payloadJson: JSON.stringify({ text })
  })
}

describe('continuity 도착 파이프라인 (0064 r2)', () => {
  it('handoff — sessions 행 + lineage(handoff, 복사 없음) 영속, 에코는 coordinator 미발행(r4 — send 시점 조기 에코)', () => {
    const q = makeDb()
    seedSource(q)
    arrive(q, SAMPLE.handoff)
    sendFirst(q, SAMPLE.handoff.sessionId, SAMPLE.handoff.message)

    // DB — 세션행(마커 초기 제목) + 계보 + 자동 메시지(user)만(display 복사 없음).
    expect(q.getSessionById(SAMPLE.handoff.sessionId)?.title).toBe(SAMPLE.handoff.stored.title)
    expect(q.getLineage(SAMPLE.handoff.sessionId)).toMatchObject(SAMPLE.handoff.stored.lineage)
    const parts = q.loadParts(SAMPLE.handoff.sessionId)
    expect(parts.map((p) => [p.role, p.type])).toEqual(SAMPLE.handoff.stored.parts)
    expect(JSON.parse(parts[0].payload_json).text).toBe(SAMPLE.handoff.message)
    // 에코는 코디네이터가 내지 않는다 — 화면 이벤트 순서는 에이전트 쪽 `persistence-sender.continuity.test.ts` 가 본다.
  })

  it('fork — display 복사 + lineage(fork), 새 발화는 복사 이력 뒤 idx, 에코 없음', () => {
    const q = makeDb()
    seedSource(q)
    arrive(q, SAMPLE.fork)
    sendFirst(q, SAMPLE.fork.sessionId, SAMPLE.fork.message)

    expect(q.getLineage(SAMPLE.fork.sessionId)).toMatchObject(SAMPLE.fork.stored.lineage)
    const parts = q.loadParts(SAMPLE.fork.sessionId)
    // 복사된 [user, assistant] 이력 + '분기된 지점' 마커(r5) + 새 user 발화가 그 뒤에.
    expect(parts.map((p) => [p.role, p.type])).toEqual(SAMPLE.fork.stored.parts)
    expect(parts[3].message_idx).toBeGreaterThan(parts[2].message_idx)
    // 원본 무변경.
    expect(q.loadParts(SAMPLE.source.id)).toHaveLength(SAMPLE.source.turns.length)
  })
})
