import Database from 'better-sqlite3'
import { afterEach, expect, it } from 'vitest'
import type { BackgroundEvent, ProviderMessageEvent } from '../../../shared/background-task'
import { backgroundFactOf } from '../../../shared/background-session-event'
import type { SessionEvent } from '../../../shared/session-events'
import { PERSISTENCE_SCENARIOS } from '../../../node/shared/contract-persistence.testfixture'
import type { TurnContext } from '../../../node/contracts/turn'
import { applyMigrations } from '../../infra/db/migrate'
import { DbQueries } from '../../infra/db/queries'
import { HistoryWriter } from './writer'

const connections: Database.Database[] = []

afterEach(() => {
  for (const connection of connections.splice(0)) connection.close()
})

type BackgroundJournalEvent = BackgroundEvent | ProviderMessageEvent

it('journals before relay, captures late terminal output, and reloads without raw/currentness leakage', () => {
  const connection = new Database(':memory:')
  connections.push(connection)
  applyMigrations(connection)
  const db = new DbQueries(connection)
  const writer = new HistoryWriter(db, () => false)
  const frames = PERSISTENCE_SCENARIOS.background!
  const sessionAt = frames.findIndex((frame) => frame.method === 'turn.event')
  const committed: BackgroundJournalEvent[] = []
  // 와이어(0362 D-019 · D-007): 사실은 세션 이벤트 `provider.event`, 원본 메시지는 `provider.record`.
  const journalOf = (frame: (typeof frames)[number]): BackgroundJournalEvent | undefined =>
    frame.method === 'provider.record'
      ? (frame.payload as ProviderMessageEvent)
      : backgroundFactOf(frame.payload as SessionEvent)
  const isJournal = (frame: (typeof frames)[number]): boolean =>
    frame.method === 'provider.event' || frame.method === 'provider.record'
  const persistProvider = (frame: (typeof frames)[number]): void => {
    const event = journalOf(frame)!
    writer.persistProviderEvent(event, () => {
      // 저장이 확인된 뒤에야 공개된다 — 확인 시점에 그 세션의 기록이 이미 DB 에 있다.
      expect(db.background.list(event.sessionId, true).length).toBeGreaterThan(0)
      committed.push(event)
    })
  }
  const turn = {
    titleAdapter: { id: 'claude' },
    agentKind: 'code',
    providerKey: 'p',
    isNewSession: false
  } as TurnContext

  // 세션이 아직 없으면 기록은 보류된다.
  for (const frame of frames.slice(0, sessionAt)) {
    if (isJournal(frame)) persistProvider(frame)
  }
  expect(committed).toHaveLength(0)
  expect(db.background.list('s')).toEqual([])

  // 세션이 생기면 보류분을 기록하고, 이어지는 기록은 곧바로 기록한다.
  for (const frame of frames.slice(sessionAt)) {
    if (isJournal(frame)) persistProvider(frame)
    else if (frame.method === 'turn.event') {
      writer.persist(
        turn,
        (frame.payload as { event: Parameters<HistoryWriter['persist']>[1] }).event
      )
    }
  }
  const sent = frames.filter(isJournal).map((frame) => journalOf(frame) as BackgroundJournalEvent)
  expect(committed).toEqual(sent)

  // 현재 사실만 남고 raw 는 raw 조회에만 있으며 대화 파트는 만들지 않는다.
  const stored = db.background.list('s')
  expect(stored.map((event) => event.type)).not.toContain('background.output')
  expect(stored.map((event) => event.type)).toEqual(
    sent.filter((event) => event.type !== 'provider.message').map((event) => event.type)
  )
  expect(JSON.stringify(stored)).not.toContain('RAW_ONLY')
  expect(JSON.stringify(db.background.list('s', true))).toContain('RAW_ONLY')
  expect(db.loadParts('s')).toEqual([])
})
