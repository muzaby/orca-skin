// OpenCode 마지막 단계 컨텍스트의 저장 쪽 — 에이전트 쪽 `src/agent/app/chat-turn/context-usage.test.ts` 가 어댑터가 내는
// 사용량(계약 표본)을 보고, 여기서는 그 사용량을 원장에 쓰고 같은 파일을 다시 열어 도넛·비용이 복원되는지 본다.
import Database from 'better-sqlite3'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { openFileDatabase } from '../../../node/infra/db/file-database'
import { USAGE_SAMPLE } from '../../../node/shared/contract-usage.testfixture'
import type { TurnContext } from '../../../node/contracts/turn'
import { applyMigrations } from '../../infra/db/migrate'
import { DbQueries } from '../../infra/db/queries'
import { usageRowToTelemetry } from '../../infra/ipc/dto'
import { UsageTracker } from './tracker'

// 세션을 다시 열 때 마지막 턴 사용량을 읽어 내는 경로(`loadSessionMetadata` 와 같은 두 호출).
function lastTelemetry(queries: DbQueries, sessionId: string): unknown {
  const usage = queries.usage.getLatestTurnUsage(sessionId)
  return usage ? usageRowToTelemetry(usage.turn, usage.modelUsage) : undefined
}

const turn = { dbSessionId: 's1', currentAssistantMessageId: null } as TurnContext
function seed(queries: DbQueries): void {
  queries.insertSession({
    id: 's1',
    backend: 'opencode',
    title: 'Usage',
    projectId: null,
    cwd: 'C:/work',
    createdAt: 1
  })
}

describe('OpenCode last-step usage in the ledger', () => {
  it('keeps billing totals and restores the donut context after reopening the file', () => {
    const root = mkdtempSync(join(tmpdir(), 'orcinus-orca-context-'))
    const file = join(root, 'test.db')
    let db = openFileDatabase(file, { initialize: applyMigrations })
    try {
      let queries = new DbQueries(db)
      seed(queries)
      new UsageTracker(queries.usage).recordTurnUsage(turn, {
        type: 'telemetry',
        sessionId: 's1',
        usage: structuredClone(USAGE_SAMPLE.opencode.turnUsage) as never
      })
      db.close()
      db = openFileDatabase(file, { initialize: applyMigrations })
      queries = new DbQueries(db)
      expect(lastTelemetry(queries, 's1')).toMatchObject(USAGE_SAMPLE.opencode.restored)
      expect(queries.usage.sumSessionCostUsd('s1')).toBe(USAGE_SAMPLE.opencode.turnUsage.costUsd)
    } finally {
      db.close()
      rmSync(root, { recursive: true, force: true })
    }
  })
  it('restores an explicitly empty latest step instead of the previous nonzero context', () => {
    const db = new Database(':memory:')
    try {
      applyMigrations(db)
      const queries = new DbQueries(db)
      seed(queries)
      const tracker = new UsageTracker(queries.usage)
      tracker.recordTurnUsage(turn, {
        type: 'telemetry',
        sessionId: 's1',
        usage: structuredClone(USAGE_SAMPLE.opencode.previousTurnUsage) as never
      })
      tracker.recordTurnUsage(turn, {
        type: 'telemetry',
        sessionId: 's1',
        usage: structuredClone(USAGE_SAMPLE.opencode.emptyLatestTurnUsage) as never
      })
      expect(lastTelemetry(queries, 's1')).toMatchObject({
        contextTokens: 0,
        contextWindow: 200000
      })
    } finally {
      db.close()
    }
  })
})
