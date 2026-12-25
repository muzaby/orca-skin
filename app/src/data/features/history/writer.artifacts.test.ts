import { describe, expect, it, vi, type Mock } from 'vitest'
import Database from 'better-sqlite3'
import type { ArtifactRef } from '../../../shared/artifacts'
import type { SessionEvent } from '../../../shared/session-events'
import type { TurnContext } from '../../../node/contracts/turn'
import { DbQueries } from '../../infra/db/queries'
import { applyMigrations } from '../../infra/db/migrate'
import { HistoryWriter } from './writer'

const artifact: ArtifactRef = {
  publicationId: 'pub-1',
  artifactFileId: 'file-1',
  title: 'Report',
  filename: 'report.md',
  kind: 'markdown',
  category: 'artifact',
  sizeBytes: 10,
  publishedAt: 1
}
const receipt = JSON.stringify({
  type: 'orcinus-orca.artifact.published',
  version: 1,
  publicationId: 'pub-1'
})
const completion = (
  result: unknown,
  options: { sessionId?: string; isError?: boolean; parentToolRunId?: string } = {}
): SessionEvent<'session.tool'> => ({
  type: 'session.tool',
  sessionId: options.parentToolRunId
    ? `subagent:${options.parentToolRunId}`
    : (options.sessionId ?? 's1'),
  acp: {
    sessionUpdate: 'tool_call_update',
    toolCallId: 'original-tool',
    status: options.isError ? 'failed' : 'completed',
    rawOutput: result
  }
})
function harness(): {
  writer: HistoryWriter
  turn: TurnContext
  linkPublication: Mock<() => ArtifactRef | null>
} {
  const db = { upsertToolResultPartInSession: vi.fn() } as unknown as DbQueries
  const linkPublication = vi.fn((): ArtifactRef | null => artifact)
  const writer = new HistoryWriter(db, () => false, undefined, { linkPublication })
  const turn = {
    dbSessionId: 's1',
    currentAssistantMessageId: 999,
    askResolved: new Map()
  } as unknown as TurnContext
  return { writer, turn, linkPublication }
}

describe('HistoryWriter artifact receipt', () => {
  it('persists ordinary output in its original tool or response message, including reload and reuse', () => {
    const db = new Database(':memory:')
    try {
      applyMigrations(db)
      const q = new DbQueries(db)
      for (const id of ['s1', 'other'])
        q.insertSession({ id, backend: 'claude', title: null, projectId: null, createdAt: 1 })
      const writer = new HistoryWriter(q, () => true, undefined, q.artifacts)
      const turn = {
        dbSessionId: 's1',
        agentKind: 'work',
        currentAssistantMessageId: null,
        assistantText: '',
        providerKey: null,
        askResolved: new Map()
      } as unknown as TurnContext
      const ordinary = { ...artifact, category: 'file' as const }
      q.artifacts.createPublication({
        ...ordinary,
        sessionId: 's1',
        relativePath: 'report.md',
        hash: 'hash',
        inputSource: 'C:/Users/me/AppData/Local/Temp/report.md'
      })
      writer.persist(turn, {
        type: 'session.state',
        sessionId: 's1',
        acp: {
          sessionUpdate: 'state_update',
          state: 'running',
          _meta: { 'com.orcinus-orca/segment': 'first-response' }
        }
      })
      writer.persist(turn, {
        type: 'session.tool',
        sessionId: 's1',
        acp: {
          sessionUpdate: 'tool_call_update',
          toolCallId: 'write-first',
          status: 'in_progress',
          name: 'Write',
          rawInput: { file_path: 'report.md' }
        }
      })
      const first = turn.currentAssistantMessageId
      writer.persist(turn, {
        type: 'session.state',
        sessionId: 's1',
        acp: {
          sessionUpdate: 'state_update',
          state: 'idle',
          stopReason: 'end_turn',
          _meta: { 'com.orcinus-orca/segment': 'first-response' }
        }
      })
      writer.commitUserMessage(turn, { text: 'next', createdAt: 2 })
      writer.persist(turn, {
        type: 'session.state',
        sessionId: 's1',
        acp: {
          sessionUpdate: 'state_update',
          state: 'running',
          _meta: { 'com.orcinus-orca/segment': 'second-response' }
        }
      })
      writer.persist(turn, {
        type: 'session.message',
        sessionId: 's1',
        acp: {
          sessionUpdate: 'agent_message',
          messageId: 'm1',
          content: [{ type: 'text', text: 'next answer' }]
        }
      })
      const second = turn.currentAssistantMessageId
      const captured = (
        extra: { sessionId?: string; toolCallId?: string; publicationId?: string } = {}
      ): SessionEvent<'artifact.published'> => ({
        type: 'artifact.published',
        sessionId: extra.sessionId ?? 's1',
        oo: {
          publicationId: extra.publicationId ?? ordinary.publicationId,
          ...(extra.toolCallId ? { toolCallId: extra.toolCallId } : {})
        }
      })
      const late = writer.persist(turn, captured({ toolCallId: 'write-first' }))
      writer.persist(turn, captured({ toolCallId: 'write-first' }))
      const stop = writer.persist(turn, captured())
      writer.persist(turn, captured())
      expect(late).toEqual(ordinary)
      expect(stop).toEqual(ordinary)
      expect(turn.responseBoundary?.id).toBe('second-response')
      const loaded = new DbQueries(db).loadParts('s1').filter((part) => part.type === 'artifact')
      expect(loaded.map((part) => part.message_id)).toEqual([first, second])
      expect(loaded.map((part) => JSON.parse(part.payload_json).artifact)).toEqual([
        ordinary,
        ordinary
      ])
      for (const bad of [
        captured({ sessionId: 'other' }),
        captured({ toolCallId: 'missing' }),
        captured({ publicationId: 'foreign' })
      ]) {
        expect(writer.persist(turn, bad)).toBeUndefined()
      }
      expect(q.loadParts('other')).toEqual([])
    } finally {
      db.close()
    }
  })
  it.each([undefined, 'parent-tool'])(
    'uses the persisted original tool call after steer and reload (parent=%s)',
    (parentToolRunId) => {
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
        queries.insertSession({
          id: 'other',
          backend: 'claude',
          title: null,
          projectId: null,
          createdAt: 1
        })
        const writer = new HistoryWriter(queries, () => false, undefined, queries.artifacts)
        const turn = {
          dbSessionId: 's1',
          currentAssistantMessageId: null,
          assistantText: '',
          providerKey: null,
          askResolved: new Map()
        } as unknown as TurnContext
        writer.persist(turn, {
          type: 'session.tool',
          sessionId: parentToolRunId ? `subagent:${parentToolRunId}` : 's1',
          acp: {
            sessionUpdate: 'tool_call_update',
            toolCallId: 'original-tool',
            status: 'in_progress',
            name: 'mcp__orcinus_orca_artifacts__publish_artifact',
            rawInput: { path: 'report.md' }
          }
        })
        const originalMessageId = turn.currentAssistantMessageId
        queries.artifacts.createPublication({
          ...artifact,
          sessionId: 's1',
          relativePath: 'file-1/report.md',
          hash: 'hash',
          inputSource: 'C:/work/report.md'
        })
        writer.commitUserMessage(turn, { text: 'steer', createdAt: 2 })
        writer.persist(turn, {
          type: 'session.message',
          sessionId: 's1',
          acp: {
            sessionUpdate: 'agent_message',
            messageId: 'm2',
            content: [{ type: 'text', text: 'next answer' }]
          }
        })
        const newerMessageId = turn.currentAssistantMessageId
        expect(newerMessageId).not.toBe(originalMessageId)
        const linked = writer.persist(
          turn,
          completion([{ type: 'text', text: receipt }], { parentToolRunId })
        )
        writer.persist(turn, completion(receipt))
        expect(linked).toEqual(artifact)
        const fresh = new DbQueries(db)
        const cards = fresh.loadParts('s1').filter((part) => part.type === 'artifact')
        expect(cards).toHaveLength(1)
        expect(cards[0].message_id).toBe(originalMessageId)
        expect(JSON.parse(cards[0].payload_json)).toEqual({
          artifact,
          ...(parentToolRunId ? { parentToolRunId } : {})
        })
        expect(fresh.loadParts('other')).toEqual([])
      } finally {
        db.close()
      }
    }
  )

  it.each([receipt, [{ type: 'text', text: receipt }]])(
    'links only the original result identity and enriches the relay event',
    (result) => {
      const { writer, turn, linkPublication } = harness()
      const linked = writer.persist(turn, completion(result))
      expect(linkPublication).toHaveBeenCalledExactlyOnceWith(
        's1',
        'original-tool',
        'pub-1',
        undefined
      )
      expect(linked).toEqual(artifact)
      expect(turn.currentAssistantMessageId).toBe(999)
    }
  )

  it.each([
    'ordinary result',
    { type: 'orcinus-orca.artifact.published', version: 1, publicationId: 'pub-1' },
    JSON.stringify({ type: 'orcinus-orca.artifact.published', version: 2, publicationId: 'pub-1' }),
    JSON.stringify({ type: 'orcinus-orca.artifact.published', version: 1, publicationId: '' }),
    [
      { type: 'text', text: receipt },
      { type: 'text', text: receipt }
    ]
  ])('does not turn non-receipts into artifacts', (result) => {
    const { writer, turn, linkPublication } = harness()
    const linked = writer.persist(turn, completion(result))
    expect(linkPublication).not.toHaveBeenCalled()
    expect(linked).toBeUndefined()
  })

  it('rejects error and cross-session results and leaves failed links unlinked', () => {
    const { writer, turn, linkPublication } = harness()
    writer.persist(turn, completion(receipt, { isError: true }))
    writer.persist(turn, completion(receipt, { sessionId: 'other' }))
    expect(linkPublication).not.toHaveBeenCalled()
    linkPublication.mockReturnValue(null)
    expect(writer.persist(turn, completion(receipt))).toBeUndefined()
  })
})
