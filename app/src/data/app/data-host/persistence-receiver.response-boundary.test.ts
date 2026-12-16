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

      // 송신기가 낸 경계 이벤트가 보낸 순서 그대로 저장돼 재로드에서도 같은 열로 나온다.
      const sent = frames
        .filter((frame) => frame.method === 'turn.event')
        .map(
          (frame) =>
            (frame.payload as { event: { type: string; oo?: { responseBoundary?: unknown } } })
              .event
        )
        .filter((ev) => ev.type === 'session.state' && ev.oo?.responseBoundary !== undefined)
        .map((ev) => ev.oo!.responseBoundary)
      expect(sent.map((boundary) => (boundary as { phase: string }).phase)).toEqual([
        'begin',
        'end',
        'begin',
        'end'
      ])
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
      ).toEqual(sent)
      expect(sent[1]).toMatchObject({ outcome: 'unknown' })
      expect(sent[3]).toMatchObject({ outcome: 'ended' })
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
