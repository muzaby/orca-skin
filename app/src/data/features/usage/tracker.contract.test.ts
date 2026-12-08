// 사용량 계약 — 소비 측(데이터 호스트). 같은 표본을 에이전트 호스트의 `map.usage.contract.test.ts` 가 어댑터 wire 에서 만든다.
// 여기서는 그 `telemetry.usage` 를 실제 원장에 쓰고, 세션을 다시 열었을 때 같은 컨텍스트·비용이 복원되는지 본다.
import Database from 'better-sqlite3'
import { afterEach, expect, it } from 'vitest'
import { USAGE_SAMPLE } from '../../../node/shared/contract-usage.testfixture'
import type { TurnContext } from '../../../node/contracts/turn'
import { applyMigrations } from '../../infra/db/migrate'
import { DbQueries } from '../../infra/db/queries'
import { usageRowToTelemetry } from '../../infra/ipc/dto'
import { UsageTracker } from './tracker'

const opened: Database.Database[] = []
afterEach(() => {
  for (const db of opened.splice(0)) db.close()
})
function setup(): DbQueries {
  const db = new Database(':memory:')
  opened.push(db)
  applyMigrations(db)
  const queries = new DbQueries(db)
  queries.insertSession({
    id: 'sess-1',
    backend: 'claude',
    title: 'Usage',
    projectId: null,
    cwd: 'C:/work',
    createdAt: 1
  })
  return queries
}
// 세션을 다시 열 때 마지막 턴 사용량을 읽어 내는 경로(`loadSessionMetadata` 와 같은 두 호출).
function lastTelemetry(queries: DbQueries, sessionId: string): unknown {
  const usage = queries.usage.getLatestTurnUsage(sessionId)
  return usage ? usageRowToTelemetry(usage.turn, usage.modelUsage) : undefined
}

const turn = { dbSessionId: 'sess-1', currentAssistantMessageId: null } as TurnContext

it('records the adapter turn usage in the ledger and restores the same context and cost on reopen', () => {
  const queries = setup()
  new UsageTracker(queries.usage).recordTurnUsage(turn, {
    type: 'telemetry',
    sessionId: 'sess-1',
    usage: structuredClone(USAGE_SAMPLE.claude.turnUsage) as never
  })
  expect(lastTelemetry(queries, 'sess-1')).toMatchObject(USAGE_SAMPLE.claude.restored)
  expect(queries.usage.sumSessionCostUsd('sess-1')).toBe(USAGE_SAMPLE.claude.turnUsage.costUsd)
})
