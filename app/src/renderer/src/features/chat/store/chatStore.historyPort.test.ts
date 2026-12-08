import { expect, it, vi } from 'vitest'
import { HISTORY_BODY_BYTES, type HistoryPageReply } from '../../../../../shared/history-page'
import {
  deferredMessage,
  historyBodyReplies,
  largeBodyText,
  textParts
} from '../../../../../shared/contract-history-parts.testfixture'
import { sessionApi } from '../../../shared/api/ipc'
import { createSessionLoadClient } from '../../../shared/api/transport/session-load'
import { installHistoryWorker } from '../../../shared/compute/historyWorker.testfixture'
import * as errors from '../../../shared/errors'
import { readDeferredParts } from '../lib/transcript/deferredBody'
import { chatActions, useChatStore, type SessionEntry } from './chatStore'
import { installChatStoreHarness } from './chatStore.testHarness'

installHistoryWorker()

const CHANNELS = { refresh: 'refresh', cancel: 'cancel', page: 'page' }
const SESSION = {
  backend: 'claude' as const,
  agentKind: 'code' as const,
  title: 'history',
  providerKey: null,
  modelFamily: null,
  projectId: null,
  cwd: '.',
  extraDirs: [] as string[],
  userMessageCount: 12,
  complete: false as const
}

// 데이터 호스트가 이력 페이지 채널에 답하는 모양 — 요청 식별 필드를 되돌리고, 나머지는 계약 표본이 만든 값이다.
type PageRequest = {
  kind: string
  sessionId: string
  requestId: number
  openGeneration: number
  offset?: number
}
function fakeDataPort(serve: (request: PageRequest) => Record<string, unknown>): {
  client: ReturnType<typeof createSessionLoadClient>
  requests: PageRequest[]
} {
  const requests: PageRequest[] = []
  const client = createSessionLoadClient({
    channels: CHANNELS,
    async invoke(channel, payload) {
      const request = payload as PageRequest
      if (channel !== CHANNELS.page) throw Error('unexpected channel ' + channel)
      requests.push(request)
      return {
        sessionId: request.sessionId,
        requestId: request.requestId,
        openGeneration: request.openGeneration,
        ...serve(request)
      } as HistoryPageReply
    },
    send: () => {}
  })
  return { client, requests }
}

it('reads a deferred search-hit body chunk by chunk through the history port and replaces the message', async () => {
  const sessionId = 'session'
  const start = 'm:7'
  const generation = 'generation-a'
  const text = largeBodyText()
  const body = historyBodyReplies(textParts(text), generation, HISTORY_BODY_BYTES)
  const locator = {
    v: 1 as const,
    session: sessionId,
    source: 'local' as const,
    identity: 'hit',
    epoch: 'e'
  }
  const { client, requests } = fakeDataPort((request) =>
    request.kind === 'target'
      ? {
          status: 'ok',
          targetMessage: start,
          session: {
            id: sessionId,
            ...SESSION,
            messages: [
              deferredMessage({
                session: sessionId,
                generation,
                id: start,
                role: 'assistant',
                createdAt: 63,
                bytes: body[0].bytes
              })
            ],
            // 검색 적중은 이력 가운데라 앞·뒤 가장자리가 모두 있다 — 뒤가 없으면 최신 쪽에 합쳐져 별도 보기가 되지 않는다.
            history: {
              generation,
              before: { kind: 'withinTurn', cursor: 'before-a' },
              after: { kind: 'withinTurn', cursor: 'after-a' }
            }
          }
        }
      : { ...body.find((chunk) => chunk.offset === request.offset)! }
  )
  try {
    installChatStoreHarness()
    const page = vi.spyOn(sessionApi, 'page').mockImplementation(client.page)
    vi.spyOn(sessionApi, 'cancelLoad').mockImplementation(client.cancelLoad)
    expect(await chatActions.openSearchHit(locator, false)).toBe(true)
    await vi.waitFor(() => {
      expect(
        useChatStore
          .getState()
          .sessions[sessionId].search?.view?.messages.find((message) => message.id === start)
          ?.parts[0]
      ).toMatchObject({ type: 'text', text })
    })
    expect(body.length).toBeGreaterThan(1)
    expect(requests.filter((request) => request.kind === 'body').map((r) => r.offset)).toEqual(
      body.map((chunk) => chunk.offset)
    )
    expect(page.mock.calls.filter(([q]) => q.kind === 'body').length).toBeGreaterThan(1)
  } finally {
    vi.restoreAllMocks()
  }
})

it('stops reading a deferred body when the open generation is no longer current', async () => {
  const sessionId = 'session'
  const generation = 'generation-a'
  const text = largeBodyText()
  const body = historyBodyReplies(textParts(text), generation, HISTORY_BODY_BYTES)
  const ref = {
    kind: 'parts' as const,
    session: sessionId,
    generation,
    message: 'm:7',
    bytes: body[0].bytes
  }
  const { client } = fakeDataPort((request) => ({
    ...body.find((chunk) => chunk.offset === request.offset)!
  }))
  let current = true
  await expect(
    readDeferredParts(
      ref,
      9,
      async (query) => {
        const chunk = await client.page(query)
        current = false
        return chunk
      },
      () => current
    )
  ).rejects.toThrow('Stale history body')
  expect(await readDeferredParts(ref, 9, client.page, () => true)).toEqual(textParts(text))
})

it('re-reads a republished body from the new generation and prepends the five current turns', async () => {
  const sessionId = 'republished'
  const generationA = 'generation-a'
  const generationB = 'generation-b'
  const initial = 'old '.repeat(90_000)
  const updated = 'current '.repeat(60_000)
  const oldBody = historyBodyReplies(textParts(initial), generationA, HISTORY_BODY_BYTES)
  const newBody = historyBodyReplies(textParts(updated), generationB, HISTORY_BODY_BYTES)
  const turns: string[][] = []
  for (let i = 0; i < 12; i++) turns.push(['m:' + (2 * i + 1), 'm:' + (2 * i + 2)])
  const plain = (turnIndexes: number[]): Record<string, unknown>[] =>
    turnIndexes.flatMap((i) =>
      (['user', 'assistant'] as const).map((role, n) => ({
        id: turns[i][n],
        role,
        createdAt: i,
        parts: [{ type: 'text', text: role + ' ' + i }]
      }))
    )
  const last = deferredMessage({
    session: sessionId,
    generation: generationA,
    id: turns[11][1],
    role: 'assistant',
    createdAt: 11,
    bytes: oldBody[0].bytes
  })
  let republished = false
  const { client, requests } = fakeDataPort((request) => {
    if (request.kind === 'latest')
      return {
        status: 'ok',
        session: {
          id: sessionId,
          ...SESSION,
          messages: [...plain([7, 8, 9, 10]), ...plain([11]).slice(0, 1), last],
          history: { generation: generationA, before: { kind: 'earlierTurn', cursor: 'before-a' } }
        }
      }
    if (request.kind === 'body') {
      // 첫 조각을 준 직후 같은 메시지의 본문이 바뀌어 다음 응답부터 새 세대다.
      const served = republished ? newBody : oldBody
      republished = true
      return { ...served.find((chunk) => chunk.offset === request.offset)! }
    }
    if (request.kind === 'earlierTurn')
      return {
        status: 'ok',
        session: {
          id: sessionId,
          ...SESSION,
          messages: plain([2, 3, 4, 5, 6]),
          history: {
            generation: generationB,
            before: { kind: 'earlierTurn', cursor: 'before-b' },
            after: { kind: 'laterTurn', cursor: 'after-b' }
          }
        }
      }
    throw Error('unexpected request ' + request.kind)
  })
  try {
    installChatStoreHarness()
    vi.stubGlobal('requestAnimationFrame', () => 1)
    vi.spyOn(sessionApi, 'load').mockImplementation(client.loadLatest)
    vi.spyOn(sessionApi, 'page').mockImplementation(client.page)
    const report = vi.spyOn(errors, 'reportError').mockImplementation(() => {})
    await chatActions.loadSession(sessionId)
    expect(report).not.toHaveBeenCalled()
    const entry = (): SessionEntry => useChatStore.getState().sessions[sessionId]
    await vi.waitFor(() =>
      expect(entry().session.messages.at(-1)?.parts).toEqual([{ type: 'text', text: updated }])
    )
    const bodyRequests = requests.filter((request) => request.kind === 'body')
    // 옛 세대로 시작해 둘째 조각에서 새 세대를 알고 처음부터 다시 읽는다.
    expect(bodyRequests.slice(0, 3).map((r) => r.offset)).toEqual([0, HISTORY_BODY_BYTES, 0])
    expect(bodyRequests.slice(3).map((r) => r.offset)).toEqual(
      newBody.slice(1).map((chunk) => chunk.offset)
    )
    expect(entry().history?.generation).toBe(generationA)
    expect(chatActions.readPrevious(sessionId)).toBe(true)
    await vi.waitFor(() => expect(entry().history?.generation).toBe(generationB))
    expect(entry().session.messages.map((m) => m.id)).toEqual(turns.slice(2).flat())
    expect(entry().history?.beforeState).toBeUndefined()
    expect(report).not.toHaveBeenCalled()
  } finally {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  }
})
