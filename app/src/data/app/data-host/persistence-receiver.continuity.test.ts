// Conversation Continuity 계약 — 소비 측(데이터 호스트). 에이전트가 새 세션 첫 턴에 보내는 프레임(계약 표본)을
// 실제 수신기·저장기·도착 물질화(fork 는 실제 display 복사)에 넣어, 출발 세션이 심긴 DB 에 세션 행·계보·
// 이력이 남는지 본다 — 실기에서 "세션은 생기는데 렌더러에 아무것도 안 보이는" 회귀 방지.
import Database from 'better-sqlite3'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { PeerMethod } from '../../../node/shared/peer-protocol'
import {
  CONTINUITY_SAMPLE as SAMPLE,
  type ContinuityFrame
} from '../../../node/shared/contract-continuity.testfixture'
import { applyMigrations } from '../../infra/db/migrate'
import { DbQueries } from '../../infra/db/queries'
import { createPersistenceReceiver } from './persistence-receiver'

const connections: Database.Database[] = []

afterEach(() => {
  for (const connection of connections.splice(0)) connection.close()
})

function seededDb(): DbQueries {
  const raw = new Database(':memory:')
  connections.push(raw)
  raw.pragma('foreign_keys = ON')
  applyMigrations(raw)
  const db = new DbQueries(raw)
  const { id, title, turns } = SAMPLE.source
  db.insertSession({ id, backend: 'claude', title, projectId: null, createdAt: 1 })
  turns.forEach((turn, index) => {
    const message = db.appendMessage({
      sessionId: id,
      role: turn.role as 'user' | 'assistant',
      content: turn.text,
      createdAt: index + 1
    })
    db.appendPart({
      messageId: message,
      type: 'text',
      toolRunId: null,
      payloadJson: JSON.stringify({ text: turn.text })
    })
  })
  return db
}

// 프레임을 도착 순서대로 넣는다 — 요청은 응답을 기다린 뒤 다음 프레임을 넣는다.
async function replay(db: DbQueries, frames: readonly ContinuityFrame[]): Promise<unknown[]> {
  const notifyAgent = vi.fn()
  const receiver = createPersistenceReceiver({ db, usage: () => undefined, notifyAgent })
  const answers: unknown[] = []
  for (const frame of frames) {
    const payload = structuredClone(frame.payload)
    const method = frame.method as PeerMethod
    if (frame.kind === 'notify') receiver.notify(method, payload)
    else answers.push(await receiver.request(method, payload))
  }
  expect(notifyAgent).not.toHaveBeenCalled()
  return answers
}

describe('continuity 계약 — 도착 턴 수신 (0064 r2)', () => {
  it('핸드오프 프레임은 세션 행(마커 제목)·계보·자동 메시지 하나를 복사 없이 남긴다', async () => {
    const db = seededDb()
    const [commit] = await replay(db, SAMPLE.handoff.frames)

    expect(commit).toMatchObject({ created: true })
    expect(db.getSessionById(SAMPLE.handoff.sessionId)?.title).toBe(SAMPLE.handoff.stored.title)
    expect(db.getLineage(SAMPLE.handoff.sessionId)).toMatchObject(SAMPLE.handoff.stored.lineage)
    const parts = db.loadParts(SAMPLE.handoff.sessionId)
    expect(parts.map((p) => [p.role, p.type])).toEqual(SAMPLE.handoff.stored.parts)
    expect(JSON.parse(parts[0].payload_json).text).toBe(SAMPLE.handoff.message)
  })

  it('분기 프레임은 원본 이력을 복사하고 마커 뒤에 새 발화를 남긴다', async () => {
    const db = seededDb()
    await replay(db, SAMPLE.fork.frames)

    expect(db.getLineage(SAMPLE.fork.sessionId)).toMatchObject(SAMPLE.fork.stored.lineage)
    const parts = db.loadParts(SAMPLE.fork.sessionId)
    expect(parts.map((p) => [p.role, p.type])).toEqual(SAMPLE.fork.stored.parts)
    expect(parts[3].message_idx).toBeGreaterThan(parts[2].message_idx)
    // 원본 무변경.
    expect(db.loadParts(SAMPLE.source.id)).toHaveLength(SAMPLE.source.turns.length)
  })
})
