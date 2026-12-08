import Database from 'better-sqlite3'
import { expect, it, vi } from 'vitest'
import {
  HISTORY_BODY_BYTES,
  HISTORY_PAGE_BYTES,
  type HistoryPageReply,
  type HistoryEdge,
  type HistoryQuery
} from '../../../shared/history-page'
import { CHANNELS } from '../../../shared/ipc'
import type { RefreshSessionResult } from '../../../shared/ipc'
import {
  deferredMessage,
  historyBodyReplies,
  largeBodyText,
  textParts
} from '../../../shared/contract-history-parts.testfixture'
import { HistoryIndex } from '../../features/history/turn-index'
import { applyMigrations } from '../../infra/db/migrate'
import { DbQueries } from '../../infra/db/queries'
import { fakeClient } from '../../../node/infra/ipc/client.testfixture'
import { invokeChannel, sendChannel } from '../../../node/infra/ipc/test-transport.testfixture'
import { registerSessionLoadHandlers } from './session-load'

type BodyReply = Extract<HistoryPageReply, { status: 'body' }>

// 요청 식별 필드(`sessionId`·`requestId`·`openGeneration`)를 뺀 본문 응답 — 표본(`historyBodyReplies`)과 같은 모양.
const bodyFields = (
  reply: BodyReply
): Omit<BodyReply, 'sessionId' | 'requestId' | 'openGeneration'> => ({
  status: reply.status,
  generation: reply.generation,
  bytes: reply.bytes,
  base64: reply.base64,
  offset: reply.offset,
  nextOffset: reply.nextOffset,
  done: reply.done
})

const decodeBody = (replies: readonly BodyReply[]): unknown =>
  JSON.parse(Buffer.concat(replies.map((r) => Buffer.from(r.base64, 'base64'))).toString())

// 창 전송 계층이 하는 일과 같은 모양의 호출 — 요청마다 새 `requestId` 를 붙여 핸들러를 부르고 응답 크기를 잰다.
function historyPort(sender: ReturnType<typeof fakeClient>): {
  wire: { channel: string; bytes: number }[]
  page(query: HistoryQuery): Promise<HistoryPageReply>
  refresh(sessionId: string): Promise<RefreshSessionResult>
  // 본문 조각을 처음부터 끝까지 이어서 읽는다.
  readBody(
    ref: Extract<HistoryQuery, { kind: 'body' }>['ref'],
    openGeneration: number
  ): Promise<BodyReply[]>
} {
  const wire: { channel: string; bytes: number }[] = []
  let nextId = 0
  const call = async (channel: string, payload: unknown): Promise<unknown> => {
    const response = await invokeChannel(channel, payload, sender)
    wire.push({ channel, bytes: Buffer.byteLength(JSON.stringify(response)) })
    return response
  }
  const page = async (query: HistoryQuery): Promise<HistoryPageReply> =>
    (await call(CHANNELS.sessionHistoryPage, { ...query, requestId: nextId++ })) as HistoryPageReply
  return {
    wire,
    page,
    refresh: async (sessionId) => {
      const requestId = nextId++
      return (await call(CHANNELS.sessionRefresh, {
        sessionId,
        requestId,
        openGeneration: requestId
      })) as RefreshSessionResult
    },
    readBody: async (ref, openGeneration) => {
      const replies: BodyReply[] = []
      for (let offset = 0; ;) {
        const reply = await page({
          kind: 'body',
          sessionId: ref.session,
          ref,
          openGeneration,
          offset
        })
        if (reply.status !== 'body') throw Error(reply.status)
        replies.push(reply)
        if (reply.done) return replies
        offset = reply.nextOffset
      }
    }
  }
}

it('opens and refreshes the latest turn, then reads both sides of a large search target and its body over the history port', async () => {
  const sqlite = new Database(':memory:')
  sqlite.pragma('foreign_keys=ON')
  applyMigrations(sqlite)
  const db = new DbQueries(sqlite)
  const index = new HistoryIndex(db)
  const sessionId = 'session'
  const openGeneration = 9
  const sender = fakeClient()
  const { wire, page, refresh, readBody } = historyPort(sender)
  const turnKeys: string[][] = []
  const text = largeBodyText()
  try {
    db.insertSession({
      id: sessionId,
      backend: 'claude',
      title: 'history',
      projectId: null,
      createdAt: 0
    })
    sqlite.transaction(() => {
      for (let turn = 1; turn <= 100; turn++) {
        const keys: string[] = []
        for (let i = 0; i < (turn === 63 ? 600 : 2); i++) {
          const label = turn === 63 && i === 300 ? 'needle' : 'turn ' + turn + ' message ' + i
          const id = db.appendMessage({
            sessionId,
            role: i === 0 ? 'user' : 'assistant',
            content: label,
            createdAt: turn
          })
          db.appendPart({
            messageId: id,
            type: 'text',
            toolRunId: null,
            payloadJson: JSON.stringify({ text: label === 'needle' ? text : label })
          })
          keys.push('m:' + id)
        }
        turnKeys.push(keys)
      }
    })()
    registerSessionLoadHandlers(
      { db, getCwd: () => '.' },
      { historyIndex: index, refreshHistory: async () => ({ status: 'ready' }) }
    )
    const all = vi.spyOn(db, 'loadParts')
    await index.prepare(sessionId)
    all.mockClear()
    const readParts = db.historyIndex.parts.bind(db.historyIndex)
    vi.spyOn(db.historyIndex, 'parts').mockImplementationOnce((...args) => {
      const value = readParts(...args)
      sendChannel(CHANNELS.sessionLoadCancel, { requestId: 9123 }, sender)
      return value
    })
    expect(
      await invokeChannel(
        CHANNELS.sessionHistoryPage,
        {
          kind: 'latest',
          sessionId,
          openGeneration,
          requestId: 9123
        },
        sender
      )
    ).toMatchObject({ status: 'cancelled', requestId: 9123 })
    const loaded = await page({ kind: 'latest', sessionId, openGeneration })
    if (loaded.status !== 'ok') throw Error(loaded.status)
    expect(loaded.session.messages.map((m) => m.id)).toEqual(turnKeys.slice(-5).flat())
    const refreshed = await refresh(sessionId)
    expect(refreshed.status === 'updated' && refreshed.session.messages.length).toBe(
      turnKeys.slice(-5).flat().length
    )
    expect(refreshed.status === 'updated' && refreshed.session.messages.map((m) => m.id)).toEqual(
      turnKeys.slice(-5).flat()
    )
    expect(wire.map((f) => f.channel)).toEqual([
      CHANNELS.sessionHistoryPage,
      CHANNELS.sessionRefresh
    ])
    expect(await page({ kind: 'latest', sessionId: 'absent', openGeneration })).toMatchObject({
      status: 'missing',
      sessionId: 'absent',
      openGeneration
    })
    const locator = db.searchMessages('needle')[0].locator!
    const query = { kind: 'target' as const, locator, sessionId, openGeneration }
    const target = await page(query)
    if (target.status !== 'ok') throw Error(target.status)
    const start = turnKeys[62][300]
    expect(target.targetMessage).toBe(start)
    expect(target.session.messages[0].id).toBe(start)
    const { generation } = target.session.history
    expect(await page({ ...query, cached: { generation, messageKey: start } })).toMatchObject({
      status: 'useCached',
      messageKey: start
    })
    expect(
      await page({ ...query, cached: { generation, messageKey: turnKeys[99][0] } })
    ).toMatchObject({ status: 'ok', targetMessage: start })
    // 본문이 쪽에 들어가지 않아 미뤄지고, 본문 조각은 표본 생성 함수의 출력과 같다(창이 그대로 읽는 계약).
    const ref = target.session.messages[0].deferredBody!
    expect(ref.message).toBe(start)
    const expectedBody = historyBodyReplies(textParts(text), generation, HISTORY_BODY_BYTES)
    expect(target.session.messages[0]).toEqual(
      deferredMessage({
        session: sessionId,
        generation,
        id: start,
        role: 'assistant',
        createdAt: 63,
        bytes: expectedBody[0].bytes
      })
    )
    const body = await readBody(ref, openGeneration)
    expect(body.length).toBeGreaterThan(1)
    expect(body.map(bodyFields)).toEqual(expectedBody)
    expect(decodeBody(body)).toEqual(textParts(text))
    const collected = target.session.messages.map((m) => m.id)
    for (const direction of ['before', 'after'] as const) {
      let edge: HistoryEdge | undefined = target.session.history[direction]
      expect(edge?.kind).toBe('withinTurn')
      const seen = new Set<string>()
      while (edge?.kind === 'withinTurn') {
        expect(seen.has(edge.cursor)).toBe(false)
        seen.add(edge.cursor)
        const next = await page({
          kind: 'withinTurn',
          sessionId,
          openGeneration,
          direction,
          cursor: edge.cursor
        })
        if (next.status !== 'ok') throw Error(next.status)
        const ids = next.session.messages.map((m) => m.id)
        if (direction === 'before') collected.unshift(...ids)
        else collected.push(...ids)
        edge = next.session.history[direction]
      }
      const kind = direction === 'before' ? 'earlierTurn' : 'laterTurn'
      expect(edge?.kind).toBe(kind)
      const adjacent = await page({ kind, sessionId, openGeneration, cursor: edge!.cursor })
      expect(adjacent.status === 'ok' && adjacent.session.messages.map((m) => m.id)).toEqual(
        direction === 'before' ? turnKeys.slice(57, 62).flat() : turnKeys[63]
      )
    }
    // Start one unit before turn 68. Its fifth turn is oversized and leaves
    // a withinUnit cursor that the real transport must round-trip.
    const hit = db.searchMessages('turn 68 message 0')[0].locator!
    const found = await page({ kind: 'target', locator: hit, sessionId, openGeneration })
    if (found.status !== 'ok') throw Error(found.status)
    const batch = await page({
      kind: 'earlierTurn',
      cursor: found.session.history.before!.cursor,
      sessionId,
      openGeneration
    })
    if (batch.status !== 'ok') throw Error(batch.status)
    const unit = batch.session.history.before!
    expect(unit.kind).toBe('withinUnit')
    const token = JSON.parse(Buffer.from(unit.cursor, 'base64url').toString())
    const forged = Buffer.from(JSON.stringify([...token.slice(0, 7), token[5] + 1])).toString(
      'base64url'
    )
    expect(
      await page({ kind: 'withinUnit', sessionId, openGeneration, cursor: forged })
    ).toMatchObject({ status: 'invalid' })
    // 0331 R7-E7-4a — non-withinUnit rejects extra fields; withinUnit rejects 7 or 10 fields.
    const earlierToken = JSON.parse(
      Buffer.from(found.session.history.before!.cursor, 'base64url').toString()
    )
    const extraEarlier = Buffer.from(JSON.stringify([...earlierToken, 0])).toString('base64url')
    expect(
      await page({ kind: 'earlierTurn', sessionId, openGeneration, cursor: extraEarlier })
    ).toMatchObject({ status: 'invalid' })
    const shortUnit = Buffer.from(JSON.stringify(token.slice(0, 7))).toString('base64url')
    expect(
      await page({ kind: 'withinUnit', sessionId, openGeneration, cursor: shortUnit })
    ).toMatchObject({ status: 'invalid' })
    const longUnit = Buffer.from(JSON.stringify([...token.slice(0, 9), 'extra'])).toString(
      'base64url'
    )
    expect(
      await page({ kind: 'withinUnit', sessionId, openGeneration, cursor: longUnit })
    ).toMatchObject({ status: 'invalid' })
    // 0331 R7-E7-4c — a real turn start above next.turn passes floor >= lower and header(floor).turn === floor,
    // so only floor > next.turn rejects it.
    const turn64Start = db.historyIndex.byKey(sessionId, generation, turnKeys[63][0])!.turn
    const aboveNext = Buffer.from(
      JSON.stringify([...token.slice(0, 7), turn64Start, token[8]])
    ).toString('base64url')
    expect(
      await page({ kind: 'withinUnit', sessionId, openGeneration, cursor: aboveNext })
    ).toMatchObject({ status: 'invalid' })
    // 0331 D-2a — a floor below the unit floor is forged too. Turn 0 starts at ordinal 0,
    // so only the lower-bound check rejects it.
    expect(token[7]).toBeGreaterThan(0)
    const below = Buffer.from(JSON.stringify([...token.slice(0, 7), 0, token[8]])).toString(
      'base64url'
    )
    expect(
      await page({ kind: 'withinUnit', sessionId, openGeneration, cursor: below })
    ).toMatchObject({ status: 'invalid' })
    const more = await page({ kind: 'withinUnit', sessionId, openGeneration, cursor: unit.cursor })
    expect(more.status === 'ok' && more.session.messages.at(-1)?.id).toBe(
      turnKeys[62][turnKeys[62].indexOf(batch.session.messages[0].id) - 1]
    )
    expect(collected).toEqual(turnKeys[62])
    expect(all).not.toHaveBeenCalled()
    expect(sender.sent).toHaveLength(0)
    expect(Math.max(...wire.map((f) => f.bytes))).toBeLessThanOrEqual(HISTORY_PAGE_BYTES)
  } finally {
    index.stop()
    sqlite.close()
    vi.restoreAllMocks()
  }
})

it('AC3″ resolves a republished body through the real port and AC19 prepends the five current turns', async () => {
  const sqlite = new Database(':memory:')
  sqlite.pragma('foreign_keys=ON')
  applyMigrations(sqlite)
  const db = new DbQueries(sqlite)
  const index = new HistoryIndex(db)
  const sessionId = 'republished'
  const openGeneration = 1
  const sender = fakeClient()
  const { page, readBody } = historyPort(sender)
  const initial = 'old '.repeat(90_000)
  const updated = 'current '.repeat(60_000)
  try {
    db.insertSession({
      id: sessionId,
      backend: 'claude',
      title: 'current history',
      projectId: null,
      createdAt: 0
    })
    const turns: string[][] = []
    let target = 0
    for (let i = 0; i < 12; i++) {
      const keys: string[] = []
      for (const role of ['user', 'assistant'] as const) {
        const text = i === 11 && role === 'assistant' ? initial : role + ' ' + i
        const id = db.appendMessage({ sessionId, role, content: text, createdAt: i })
        db.appendPart({
          messageId: id,
          type: 'text',
          toolRunId: null,
          payloadJson: JSON.stringify({ text })
        })
        keys.push('m:' + id)
        target = id
      }
      turns.push(keys)
    }
    registerSessionLoadHandlers({ db, getCwd: () => '.' }, { historyIndex: index })
    const opened = await page({ kind: 'latest', sessionId, openGeneration })
    if (opened.status !== 'ok') throw Error(opened.status)
    expect(opened.session.messages.map((m) => m.id)).toEqual(turns.slice(7).flat())
    const staleGeneration = opened.session.history.generation
    const ref = opened.session.messages.at(-1)!.deferredBody!
    const oldBody = historyBodyReplies(textParts(initial), staleGeneration, HISTORY_BODY_BYTES)
    expect(ref.bytes).toBe(oldBody[0].bytes)
    const first = await page({ kind: 'body', sessionId, ref, openGeneration, offset: 0 })
    expect(first.status === 'body' && bodyFields(first)).toEqual(oldBody[0])
    // 본문 조각을 읽는 사이 같은 메시지의 본문이 바뀌어 새 세대로 다시 만들어진다.
    sqlite
      .prepare('UPDATE message_parts SET payload_json=? WHERE message_id=?')
      .run(JSON.stringify({ text: updated }), target)
    const second = await page({
      kind: 'body',
      sessionId,
      ref,
      openGeneration,
      offset: HISTORY_BODY_BYTES
    })
    if (second.status !== 'body') throw Error(second.status)
    const currentGeneration = second.generation
    expect(currentGeneration).not.toBe(staleGeneration)
    const newBody = historyBodyReplies(textParts(updated), currentGeneration, HISTORY_BODY_BYTES)
    // 옛 세대를 가리킨 요청도 새 세대의 같은 위치 조각과 새 총 바이트를 받는다 — 읽는 쪽이 처음부터 다시 읽을 근거다.
    expect(bodyFields(second)).toEqual(newBody[1])
    const restarted = await readBody(
      { ...ref, generation: currentGeneration, bytes: second.bytes },
      openGeneration
    )
    expect(restarted.map(bodyFields)).toEqual(newBody)
    expect(decodeBody(restarted)).toEqual(textParts(updated))
    // 옛 세대에서 받은 앞쪽 커서도 현재 세대의 같은 앞 다섯 턴을 현재 세대 이름으로 돌려준다 — 창은 이 응답으로 세대를 바꾸며 이어 붙인다.
    const before = opened.session.history.before!
    expect(before.kind).toBe('earlierTurn')
    const prepended = await page({
      kind: 'earlierTurn',
      sessionId,
      openGeneration,
      cursor: before.cursor
    })
    if (prepended.status !== 'ok') throw Error(prepended.status)
    expect(prepended.session.history.generation).toBe(currentGeneration)
    expect(prepended.session.messages.map((m) => m.id)).toEqual(turns.slice(2, 7).flat())
    expect(prepended.session.history.before?.kind).toBe('earlierTurn')
    expect(prepended.session.history.after?.kind).toBe('laterTurn')
    // 새 세대의 최신 쪽은 같은 다섯 턴이고 마지막 메시지의 본문 위치가 새 세대·새 바이트 수를 가리킨다.
    const current = await page({ kind: 'latest', sessionId, openGeneration })
    if (current.status !== 'ok') throw Error(current.status)
    expect(current.session.history.generation).toBe(currentGeneration)
    expect(current.session.messages.map((m) => m.id)).toEqual(turns.slice(7).flat())
    expect(current.session.messages.at(-1)!.deferredBody).toMatchObject({
      generation: currentGeneration,
      bytes: newBody[0].bytes
    })
  } finally {
    index.stop()
    sqlite.close()
  }
})

it('EP-7 ③ converts a republished withinUnit cursor whose next turn falls below the new unit floor into earlierTurn', async () => {
  const sqlite = new Database(':memory:')
  sqlite.pragma('foreign_keys=ON')
  applyMigrations(sqlite)
  const db = new DbQueries(sqlite)
  const index = new HistoryIndex(db)
  const sessionId = 's-repub-unit'
  const sender = fakeClient()
  try {
    db.insertSession({
      id: sessionId,
      backend: 'claude',
      title: 'repub-unit',
      projectId: null,
      createdAt: 0
    })
    let splitMessageId = 0
    sqlite.transaction(() => {
      for (let turn = 1; turn <= 8; turn++) {
        const count = turn === 4 ? 130 : 2
        for (let i = 0; i < count; i++) {
          const id = db.appendMessage({
            sessionId,
            role: i === 0 ? 'user' : 'assistant',
            content: `t${turn}-m${i}`,
            createdAt: turn
          })
          db.appendPart({
            messageId: id,
            type: 'text',
            toolRunId: null,
            payloadJson: JSON.stringify({ text: `t${turn}-m${i}` })
          })
          if (turn === 4 && i === 10) splitMessageId = id
        }
      }
    })()
    registerSessionLoadHandlers({ db, getCwd: () => '.' }, { historyIndex: index })
    await index.prepare(sessionId)
    const latest = (await invokeChannel(
      CHANNELS.sessionHistoryPage,
      { kind: 'latest', sessionId, openGeneration: 1, requestId: 1 },
      sender
    )) as HistoryPageReply
    if (latest.status !== 'ok') throw Error(latest.status)
    const unit = latest.session.history.before
    expect(unit?.kind).toBe('withinUnit')
    expect(latest.session.messages[0].id).toBe(`m:${splitMessageId}`)
    // Promoting the cursor's anchor message to a user turn splits turn 4 so the 5-turn unit
    // headed at turn 8 now starts at that message, placing the previous message below lower.
    sqlite.prepare('UPDATE messages SET role = ? WHERE id = ?').run('user', splitMessageId)
    await index.prepare(sessionId)
    const next = (await invokeChannel(
      CHANNELS.sessionHistoryPage,
      {
        kind: 'withinUnit',
        sessionId,
        openGeneration: 1,
        requestId: 2,
        cursor: unit!.cursor
      },
      sender
    )) as HistoryPageReply
    expect(next.status).toBe('ok')
    if (next.status !== 'ok') throw Error(next.status)
    expect(next.session.messages).toEqual([])
    expect(next.session.history.before?.kind).toBe('earlierTurn')
  } finally {
    index.stop()
    sqlite.close()
  }
})
