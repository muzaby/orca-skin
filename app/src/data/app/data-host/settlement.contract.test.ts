// 턴 이벤트 계약 — 저장·복원 측(데이터 호스트). 에이전트가 낸 이벤트 열(`contract-turn-events`)을 수신기가 받아 저장하고
// `loadSession` 이 돌려준 세션이 `contract-history-parts` 의 표본과 같은지 본다. 같은 표본을 창이 `LOAD_SESSION` 에 넣는다.
import Database from 'better-sqlite3'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SETTLEMENT_LOADED } from '../../../shared/contract-history-parts.testfixture'
import {
  SETTLEMENT_FLOWS,
  SETTLEMENT_SCENARIOS
} from '../../../shared/contract-turn-events.testfixture'
import { loadSession } from '../../features/history/reader'
import { HistoryWriter } from '../../features/history/writer'
import { applyMigrations } from '../../infra/db/migrate'
import { DbQueries } from '../../infra/db/queries'
import { createPersistenceReceiver } from './persistence-receiver'

afterEach(() => vi.restoreAllMocks())

describe('턴 이벤트 계약 — 저장·복원(데이터)', () => {
  it.each(SETTLEMENT_SCENARIOS)(
    '%s 턴의 이벤트 열을 저장하면 복원한 세션이 표본과 같다',
    (scenario) => {
      vi.spyOn(Date, 'now').mockReturnValue(1000)
      const db = new Database(':memory:')
      try {
        applyMigrations(db)
        const queries = new DbQueries(db)
        queries.insertSession({
          id: 's1',
          backend: 'claude',
          title: null,
          projectId: null,
          createdAt: 1
        })
        const failures: string[] = []
        const receiver = createPersistenceReceiver({
          db: queries,
          writer: new HistoryWriter(queries, () => false),
          usage: () => undefined,
          notifyAgent: (_method, payload) => void failures.push(payload.message)
        })
        receiver.notify('turn.begin', {
          turnKey: 'turn_1',
          backend: '',
          fields: { agentKind: 'code', dbSessionId: 's1', providerKey: null }
        })
        for (const event of structuredClone(SETTLEMENT_FLOWS[scenario].sessionEvents))
          receiver.notify('turn.event', { turnKey: 'turn_1', event })
        expect(failures).toEqual([])
        expect(loadSession(queries, 's1', () => '/w')).toEqual(SETTLEMENT_LOADED[scenario])
        // 도구 결과는 늦게 와도 하나뿐이다 — 철회된 호출의 결과가 중복 행으로 남지 않는다.
        expect(queries.loadParts('s1').filter((part) => part.type === 'tool_result')).toHaveLength(
          1
        )
      } finally {
        db.close()
      }
    }
  )
})
