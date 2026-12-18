import Database from 'better-sqlite3'
import { expect, it, vi } from 'vitest'
import type { TurnBegin } from '../../../node/shared/peer-protocol'
import { PERSISTENCE_SCENARIOS } from '../../../node/shared/contract-persistence.testfixture'
import { applyMigrations } from '../../infra/db/migrate'
import { DbQueries } from '../../infra/db/queries'
import { replayFrames } from './persistence-replay.testfixture'
import { createPersistenceReceiver } from './persistence-receiver'

type Source = 'work' | 'claude' | 'opencode' | 'throw' | 'unaccepted' | 'stale' | 'listen'

it.each<Source>(['work', 'claude', 'opencode', 'throw', 'unaccepted', 'stale', 'listen'])(
  'joins the %s failure to the committed response input across the host protocol',
  async (source) => {
    const raw = new Database(':memory:')
    try {
      applyMigrations(raw)
      const db = new DbQueries(raw)
      const frames = PERSISTENCE_SCENARIOS['failure-' + source]!
      // 세션은 첫 턴이 시작되기 전에 있었다 — 시작 프레임이 말하는 하네스·종류로 만든다.
      const begin = frames.find((frame) => frame.method === 'turn.begin')!.payload as TurnBegin
      db.insertSession({
        id: begin.fields.dbSessionId as string,
        backend: begin.backend as 'claude' | 'opencode',
        agentKind: begin.fields.agentKind as 'work' | 'code',
        createdAt: 100,
        projectId: null,
        title: null
      })
      const notifyAgent = vi.fn()
      const receiver = createPersistenceReceiver({ db, usage: () => undefined, notifyAgent })
      await replayFrames(receiver, frames)
      expect(notifyAgent).not.toHaveBeenCalled()

      // 영수증을 받은 이벤트 — 송신기가 `failure` 를 붙여 보낸 오류들이다.
      const failures = frames
        .filter((frame) => frame.method === 'turn.failureEvent')
        .map(
          (frame) =>
            (
              frame.payload as {
                event: {
                  oo: {
                    error: { message: string; category: string }
                    failure: Record<string, string>
                  }
                }
              }
            ).event.oo
        )
      const rows = raw
        .prepare(
          `
        SELECT u.message_key owner, a.message_key assistant, p.payload_json payload
        FROM turn_failures f JOIN messages u ON u.id=f.owner_message_id
        JOIN message_parts p ON p.id=f.part_id JOIN messages a ON a.id=p.message_id
        ORDER BY p.id
      `
        )
        .all() as Array<{ owner: string; assistant: string; payload: string }>
      if (source === 'unaccepted' || source === 'stale') {
        expect(rows).toEqual([])
        expect(failures).toEqual([])
        return
      }
      expect(rows).toHaveLength(2)
      expect(failures).toHaveLength(2)
      for (const [index, ev] of failures.entries()) {
        const i = index + 1
        // 수신 입력은 하네스 메시지 id 로 식별한다(D-014) — 키는 `i:<messageId>`.
        const expectedOwner = source === 'listen' ? 'i:provider-input-' + i : 'u:a' + i + ',b' + i
        expect(ev.failure).toMatchObject({
          failureId: 'failure-' + i,
          ownerUserMessageKey: expectedOwner,
          assistantMessageKey: 'a:' + i,
          occurredAt: 1234
        })
        expect(rows[index]).toMatchObject({ owner: expectedOwner, assistant: 'a:' + i })
        expect(JSON.parse(rows[index]!.payload)).toEqual({ error: ev.error, failure: ev.failure })
        expect(ev.error.message).toBe(
          source === 'opencode'
            ? 'OpenCode 모델의 컨텍스트 한도를 초과했습니다. 새 대화에서 다시 시도해 주세요.'
            : 'Failure'
        )
        expect(ev.error.category).toBe('stream_error')
      }
    } finally {
      raw.close()
    }
  }
)
