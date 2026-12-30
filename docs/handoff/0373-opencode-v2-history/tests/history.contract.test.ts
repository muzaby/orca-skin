// 0373 ST-01 — 원본에서 대화를 한 번 읽는 계약(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
// 실제 CLI로는 만들기 어려운 순서를, 실측한 규칙을 흉내 내는 서버로 만든다.
import { createHash } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type {
  NativeHistoryMessage,
  NativeHistoryRequest,
  NativeHistoryResult
} from '../../../../node/adapters/common/native-history'
import type { OpenCodeClient } from './client'
import { readOpenCodeHistory } from './history'

type Message = Awaited<ReturnType<OpenCodeClient['message']['list']>>['data'][number]
type Migration = Awaited<ReturnType<OpenCodeClient['experimental']['migration']['v1']['status']>>
type Reading = Parameters<typeof readOpenCodeHistory>[1]

const SESSION = 'ses_1'
const CWD = '/work/프로젝트'
const DATABASE = '/data/opencode.db'
const sourceKey = createHash('sha256')
  .update(JSON.stringify([DATABASE, CWD]))
  .digest('hex')
const model = { providerID: 'mock', id: 'm1' }
const user = (id: string, text = id): Message => ({ id, type: 'user', text, time: { created: 1 } })
const answer = (id: string, text = id): Message => ({
  id,
  type: 'assistant',
  agent: 'build',
  model,
  time: { created: 2 },
  content: [{ type: 'text', text }]
})
const idle = (id: string): Message => ({
  id,
  type: 'idle',
  outcome: 'succeeded',
  time: { created: 3 }
})
/** 질문 하나와 그 답 */
const turn = (name: string): Message[] => [
  user(`${name}-물음`),
  answer(`${name}-답`),
  idle(`${name}-끝`)
]
const lost = (tag: string): Error => Object.assign(new Error('secret'), { name: tag, _tag: tag })

let session: {
  directory: string
  updated: number
  busy?: number
  idle?: number
  revert?: string
  exists: boolean
}
let messages: Message[]
let migration: () => Migration
let database: () => Promise<string>
/** 목록을 한 쪽 읽을 때마다 */
let onList: () => void
let lists: number
let asked: number
let failure: Error | undefined
const server = {
  database: () => database(),
  client: {
    session: {
      get: async () => {
        if (++asked > 1000) throw new Error('끝없이 묻는다')
        if (failure) throw failure
        if (!session.exists) throw lost('SessionNotFoundError')
        const { directory, updated, busy, idle, revert } = session
        return {
          id: SESSION,
          location: { directory },
          time: { created: 1, updated, busy, idle },
          ...(revert ? { revert: { messageID: revert } } : {})
        }
      }
    },
    message: {
      list: async (input: { limit?: number; order?: string; cursor?: string }) => {
        if (++lists > 20) throw new Error('끝없이 읽는다')
        onList()
        if (input.cursor && input.order) throw lost('InvalidCursorError')
        const limit = input.limit ?? 50
        if (limit > 200) throw lost('InvalidRequestError')
        const [from, order] = input.cursor?.split(' ') ?? ['0', input.order ?? 'desc']
        const all = order === 'asc' ? messages : messages.toReversed()
        const data = all.slice(Number(from), Number(from) + limit)
        // 마지막 쪽도 다음 쪽의 위치를 준다
        const next = data.length ? `${Number(from) + data.length} ${order}` : null
        return { data, cursor: { next, previous: null } }
      }
    },
    experimental: { migration: { v1: { status: async () => migration() } } }
  }
} as unknown as Reading

/** 앱이 보관한 대화 */
let kept: NonNullable<NativeHistoryRequest['previous']> | undefined
const read = async (): Promise<NativeHistoryResult> => {
  const result = await readOpenCodeHistory(
    { sessionId: SESSION, cwd: CWD, ...(kept ? { previous: kept } : {}) },
    server
  )
  if (result.status === 'ready')
    kept = { snapshot: result.snapshot, ...(result.cursor ? { cursor: result.cursor } : {}) }
  return result
}
const shown = (): string[] =>
  kept!.snapshot.messages.flatMap(({ parts }) =>
    parts.map((part) => (part.type === 'text' ? part.text : part.type))
  )
const wrote = (...added: Message[]): void => {
  messages.push(...added)
  session.updated++
}
/** 1.x 앱이 보관해 둔 대화. 옮긴 뒤의 원본에는 없는 것이 들어 있다. */
const archived = (...items: [id: string, text: string, sourceIds?: string[]][]): void => {
  const stored = items.map(([id, text, sourceIds]): NativeHistoryMessage => ({
    id,
    role: 'user',
    createdAt: 1,
    parts: [{ type: 'text', text }],
    ...(sourceIds ? { sourceIds } : {})
  }))
  kept = {
    snapshot: { sessionId: SESSION, cwd: CWD, sourceKey, revision: '7', messages: stored },
    cursor: {
      version: 1,
      sourceKey,
      revision: '7',
      checkpoint: { kind: 'opencode-sqlite', sequence: 7 }
    }
  }
}

beforeEach(() => {
  session = { directory: CWD, updated: 100, busy: 1, idle: 2, exists: true }
  messages = []
  migration = () => ({ status: 'completed' })
  database = async () => DATABASE
  onList = () => undefined
  lists = asked = 0
  kept = failure = undefined
})
afterEach(() => vi.useRealTimers())

describe('목록을 읽는다', () => {
  it.each([1, 200, 201, 400, 401])('%i개를 오래된 것부터 하나도 빠짐없이 읽는다', async (count) => {
    messages = Array.from({ length: count }, (_, index) => user(`m${index}`))
    expect((await read()).status).toBe('ready')
    expect(shown()).toEqual(messages.map(({ id }) => id))
  })

  it('바뀌지 않은 대화는 목록을 읽지 않고, 바뀌면 다시 읽는다', async () => {
    messages = turn('하나')
    expect((await read()).status).toBe('ready')
    const before = lists
    expect(await read()).toEqual({ status: 'unchanged' })
    expect(lists).toBe(before)
    wrote(...turn('둘'))
    expect((await read()).status).toBe('ready')
    expect(shown()).toEqual(['하나-물음', '하나-답', '둘-물음', '둘-답'])
  })

  it('1.x 앱과 같은 식으로 저장한 자리를 가린다', async () => {
    messages = turn('하나')
    const result = await read()
    expect(result).toMatchObject({
      cursor: { version: 1, sourceKey, revision: '100' },
      snapshot: { sessionId: SESSION, cwd: CWD, sourceKey, revision: '100' }
    })
  })

  it('되돌린 뒤의 것은 보이지 않고, 되돌리기를 취소하면 다시 보인다. 원본은 모두 보관한다', async () => {
    messages = [...turn('하나'), ...turn('둘')]
    session.revert = '둘-물음'
    expect(await read()).toMatchObject({ snapshot: { raw: { messages } } })
    expect(shown()).toEqual(['하나-물음', '하나-답'])
    session.revert = undefined
    session.updated++
    await read()
    expect(shown()).toEqual(['하나-물음', '하나-답', '둘-물음', '둘-답'])
  })
})

describe('지금 읽을 수 없으면 보관한 대화를 그대로 둔다', () => {
  it.each([
    ['답변하는 중', { busy: 5, idle: 4 }, 'busy'],
    ['첫 답변을 하는 중', { busy: 5, idle: undefined }, 'busy'],
    ['답변이 끝남', { busy: 5, idle: 5 }, 'ready'],
    ['질문한 적 없음', { busy: undefined, idle: undefined }, 'ready']
  ])('%s', async (_, time, status) => {
    messages = turn('하나')
    Object.assign(session, time)
    expect((await read()).status).toBe(status)
    expect(lists > 0).toBe(status === 'ready')
  })

  it('읽는 사이에 바뀌면 미루고, 다음에 읽는다', async () => {
    messages = turn('하나')
    onList = () => {
      onList = () => undefined
      wrote(...turn('둘'))
    }
    expect((await read()).status).toBe('busy')
    expect(kept).toBeUndefined()
    expect((await read()).status).toBe('ready')
    expect(shown()).toHaveLength(4)
  })

  it('다른 폴더로 옮겨진 대화는 읽지 않는다', async () => {
    session.directory = '/work/다른 곳'
    expect((await read()).status).toBe('migration-required')
    expect(lists).toBe(0)
  })

  it('저장한 자리를 모르면 갱신만 미룬다', async () => {
    messages = turn('하나')
    database = async () => {
      throw new Error('secret')
    }
    const result = await read()
    expect(result.status).toBe('busy')
    expect(JSON.stringify(result)).not.toContain('secret')
    expect(lists).toBe(0)
  })
})

describe('1.x 앱이 보관한 대화', () => {
  it('원본에 없는 것까지 그대로 두고 새로 쓴 것만 붙인다. 그 뒤로도 그대로다', async () => {
    archived(['m1', '물음'], ['m2', '옮기지 않는 글'], ['m3', '답', ['m3', 'm4']])
    messages = [user('m1'), answer('m3', '바뀐 답'), answer('m4'), idle('m5')]
    await read()
    const old = ['물음', '옮기지 않는 글', '답']
    expect(shown()).toEqual(old)
    wrote(...turn('하나'))
    await read()
    expect(shown()).toEqual([...old, '하나-물음', '하나-답'])
    // 2.x에서 읽은 것은 보관본이 아니다. 바뀌면 바뀐 대로 보인다.
    messages[messages.length - 2] = answer('하나-답', '고친 답')
    session.updated++
    await read()
    expect(shown()).toEqual([...old, '하나-물음', '고친 답'])
  })

  it('요약은 보관한 요약 글까지 둔다', async () => {
    archived(['m1', '물음'], ['m2', '요약 시작'], ['m3', '요약한 글'], ['m4', '이어진 물음'])
    const summary: Message = {
      id: 'm2',
      type: 'compaction',
      status: 'completed',
      reason: 'manual',
      summary: '요약한 글',
      time: { created: 2 }
    }
    messages = [user('m1'), summary]
    await read()
    expect(shown()).toEqual(['물음', '요약 시작', '요약한 글'])
    messages = [user('m1'), summary, user('m4')]
    archived(['m1', '물음'], ['m2', '요약 시작'], ['m3', '요약한 글'], ['m4', '이어진 물음'])
    await read()
    expect(shown()).toEqual(['물음', '요약 시작', '요약한 글', '이어진 물음'])
  })

  it('되돌려 지운 것은 보관본에서도 뺀다', async () => {
    archived(['m1', '물음'], ['m2', '답'], ['m3', '되돌린 물음'], ['m4', '되돌린 답'])
    messages = [user('m1'), answer('m2'), ...turn('다시')]
    await read()
    expect(shown()).toEqual(['물음', '답', '다시-물음', '다시-답'])
  })

  it('다른 자리의 대화는 섞지 않는다', async () => {
    archived(['m1', '물음'])
    kept!.snapshot.sourceKey = kept!.cursor!.sourceKey = '다른 자리'
    messages = [user('m1', '원본의 물음')]
    await read()
    expect(shown()).toEqual(['원본의 물음'])
  })
})

describe('원본이 없다고 하면', () => {
  /** 가짜 시계에서 읽기를 시작한다 */
  const start = (): { result?: NativeHistoryResult } => {
    vi.useFakeTimers()
    session.exists = false
    messages = turn('하나')
    const reading: { result?: NativeHistoryResult } = {}
    void read().then((result) => (reading.result = result))
    return reading
  }
  const running = (numerator?: number, denominator?: number): Migration => ({
    status: 'running',
    progress: { label: 'sessions', numerator, denominator }
  })

  it('다 옮긴 뒤에도 없어야 지워진 것이다', async () => {
    const reading = start()
    await vi.advanceTimersByTimeAsync(1000)
    expect(reading.result?.status).toBe('missing')
  })

  it.each<[string, Migration]>([
    ['옮기는 중', running(1, 9)],
    ['옮기기 전', { status: 'required' }]
  ])('%s이면 옮길 때까지 기다린다', async (_, state) => {
    migration = () => state
    const reading = start()
    await vi.advanceTimersByTimeAsync(20_000)
    expect(reading.result).toBeUndefined()
    session.exists = true
    await vi.advanceTimersByTimeAsync(1000)
    expect(reading.result?.status).toBe('ready')
  })

  it('다 옮겼다는 답과 함께 나타난 대화를 지워진 것으로 보지 않는다', async () => {
    migration = () => {
      session.exists = true
      return { status: 'completed' }
    }
    const reading = start()
    await vi.advanceTimersByTimeAsync(1000)
    expect(reading.result?.status).toBe('ready')
  })

  it.each<[string, Migration, RegExp]>([
    ['어디까지 옮겼는지', running(3, 9), /옮기고 있습니다\(3\/9\)\./],
    ['옮기는 중이라고', running(), /옮기고 있습니다\./],
    ['옮기는 중이라고', { status: 'required' }, /옮기고 있습니다\./]
  ])('30초가 지나도 옮기지 못하면 %s 알린다', async (_, state, message) => {
    migration = () => state
    const reading = start()
    await vi.advanceTimersByTimeAsync(29_000)
    expect(reading.result).toBeUndefined()
    await vi.advanceTimersByTimeAsync(2000)
    expect(reading.result).toEqual({
      status: 'unavailable',
      message: expect.stringMatching(message)
    })
  })

  it('옮기다 실패했으면 곧바로 알린다. 서버의 원문은 보이지 않는다', async () => {
    const states: Migration[] = [running(), { status: 'error', error: 'secret' }]
    migration = () => states.shift() ?? { status: 'error', error: 'secret' }
    const reading = start()
    await vi.advanceTimersByTimeAsync(1000)
    expect(reading.result).toEqual({
      status: 'unavailable',
      message: expect.stringMatching(/옮기지 못했습니다/)
    })
    expect(JSON.stringify(reading.result)).not.toContain('secret')
  })

  it('다른 오류는 지워진 것이 아니다', async () => {
    failure = lost('UnauthorizedError')
    await expect(read()).rejects.toBe(failure)
  })
})
