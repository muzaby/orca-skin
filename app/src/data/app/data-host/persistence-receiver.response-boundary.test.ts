import Database from 'better-sqlite3'
import { describe, expect, it, vi } from 'vitest'
import { PERSISTENCE_SCENARIOS } from '../../../node/shared/contract-persistence.testfixture'
import { loadSession } from '../../features/history/reader'
import { applyMigrations } from '../../infra/db/migrate'
import { DbQueries } from '../../infra/db/queries'
import { replayFrames } from './persistence-replay.testfixture'
import { createPersistenceReceiver } from './persistence-receiver'

describe('Work response boundary composition (data)', () => {
  it('persists the actual coordinator stream around initial and steer user commits in live order', async () => {
    const connection = new Database(':memory:')
    try {
      applyMigrations(connection)
      const queries = new DbQueries(connection)
      queries.insertSession({
        id: 's1',
        backend: 'claude',
        title: null,
        projectId: null,
        createdAt: 1,
        agentKind: 'work'
      })
      const notifyAgent = vi.fn()
      const receiver = createPersistenceReceiver({
        db: queries,
        usage: () => undefined,
        notifyAgent
      })
      const frames = PERSISTENCE_SCENARIOS.boundary!
      await replayFrames(receiver, frames)
      expect(notifyAgent).not.toHaveBeenCalled()

      // Work 구간은 ACP 상태 갱신의 세그먼트 id 로 정해지고(0360 D-006), 저장은 그 id 로 시작·끝 조각을 쓴다.
      // 끝 사유는 end_turn 이라 ended 다. 구간은 첫 표시 내용이 있는 어시스턴트 메시지에서 열리고, 스티어 뒤 이어진
      // 어시스턴트 메시지에서 닫힌다 — 재로드에서도 같은 열로 나온다.
      const restored = loadSession(queries, 's1', () => '/fallback')!
      expect(restored.messages.map((message) => message.role)).toEqual([
        'user',
        'assistant',
        'user',
        'assistant'
      ])
      expect(
        restored.messages
          .flatMap((message) => message.parts)
          .filter((part) => part.type === 'response_boundary')
          .map((part) => part.boundary)
      ).toEqual([
        { phase: 'begin', id: 'seg-1' },
        { phase: 'end', id: 'seg-1', outcome: 'ended' }
      ])
      const [, firstAnswer, , lastAnswer] = restored.messages
      expect(firstAnswer!.parts.map((part) => part.type)).toContain('response_boundary')
      expect(lastAnswer!.parts.map((part) => part.type)).toContain('response_boundary')
      expect(
        restored.messages
          .filter((message) => message.role === 'assistant')
          .every((message) => !message.incomplete)
      ).toBe(true)
    } finally {
      connection.close()
    }
  })
})
