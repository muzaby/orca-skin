// 0378 ΔV3 — 가짜 시계와, 요청마다 늦거나 답하지 않는 서버(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
// 몇 초짜리 기다림을 바로 보고, 실제 시간에 기대지 않아 같은 입력이면 늘 같은 순서로 돈다.
import { vi } from 'vitest'
import { pause, type FakeOpenCode } from './fake-server.testfixture'

const next = setImmediate

/** 시계를 멈춘다. 돌려준 함수가 다시 돌린다. */
export function freeze(): () => void {
  vi.useFakeTimers({
    toFake: ['setTimeout', 'clearTimeout', 'setImmediate', 'clearImmediate', 'Date']
  })
  // 메시지 채널로 차례를 넘기는 코드도 가짜 시계를 따르게 한다
  vi.stubGlobal('MessageChannel', undefined)
  return () => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  }
}

/** `work`가 끝나거나 `ms`가 지날 때까지 시계를 돌린다. 끝났으면 참이다. */
export async function within(ms: number, work: Promise<unknown>): Promise<boolean> {
  let done = false
  let late = false
  const finish = (): void => void (done = true)
  work.then(finish, finish)
  void pause(ms).then(() => void (late = true))
  for (;;) {
    // 밀린 일을 모두 마친 뒤에 시계를 움직인다
    await new Promise((resolve) => next(resolve))
    if (done || late) return done
    vi.advanceTimersToNextTimer()
  }
}
/** 시계를 `ms`만큼 돌린다. */
export const pass = (ms: number): Promise<boolean> => within(ms, new Promise(() => undefined))
/** `read`가 참이 될 때까지 기다린다. 시계는 `within`이 돌린다. 오래 기다릴수록 드물게 본다. */
export async function holds(read: () => unknown): Promise<void> {
  for (let wait = 5; !read(); wait = Math.min(wait + 1, 50)) await pause(wait)
}

/** 요청 하나의 운명 */
export interface Fate {
  /** 서버가 처리하기까지 */
  before?: number | Promise<unknown>
  /** 처리한 뒤 답이 오기까지 */
  after?: number
  /** 답이 오지 않는다. `lost`는 서버가 받지 못했고, `mute`는 처리했는데 답만 잃었다. */
  silent?: 'lost' | 'mute'
  error?: Error
}
type Request = (...args: unknown[]) => Promise<unknown>

/** 앱의 통신은 한 서버에 연결을 여섯 개까지 잇는다(실측 — 0370 plan §8). 하나는 이벤트가 쓴다. */
const CONNECTIONS = 5

/**
 * 요청마다 `fate`를 따르게 한다. 부른 쪽이 끊으면 바로 거부하지만 서버는 그대로 처리한다(실측 — plan §8 표 G).
 * 연결이 모자라면 앞의 요청이 답을 받거나 끊긴 뒤에 나간다. 돌려준 함수는 답을 기다리는 요청을 말한다.
 */
export function disturb(
  server: FakeOpenCode,
  fate: (name: string) => Fate | undefined
): () => string[] {
  const never = new Promise<never>(() => undefined)
  const open = new Set<{ name: string }>()
  const waiting: (() => void)[] = []
  let free = CONNECTIONS
  const connect = (): Promise<void> => {
    if (free > 0) return Promise.resolve(void (free -= 1))
    return new Promise((resolve) => waiting.push(resolve))
  }
  const release = (): void => {
    const turn = waiting.shift()
    if (turn) turn()
    else free += 1
  }
  const send =
    (name: string, request: Request): Request =>
    async (...args) => {
      const { signal } = (args.at(-1) ?? {}) as { signal?: AbortSignal }
      signal?.throwIfAborted()
      const given = Promise.withResolvers<never>()
      const mine = { name }
      const leave = (): void => {
        open.delete(mine)
        given.reject(signal!.reason)
      }
      signal?.addEventListener('abort', leave, { once: true })
      open.add(mine)
      const connected = connect()
      try {
        await Promise.race([connected, given.promise])
        const { before, after, silent, error } = fate(name) ?? {}
        const work = (async () => {
          if (silent === 'lost') await never
          if (before) await (typeof before === 'number' ? pause(before) : before)
          if (error) throw error
          const result = await request(signal && args.length === 1 ? {} : args[0])
          if (silent) await never
          if (after) await pause(after)
          return result
        })()
        return await Promise.race([work, given.promise])
      } finally {
        open.delete(mine)
        void connected.then(release)
      }
    }
  const wrap = (node: object, path = ''): object =>
    Object.fromEntries(
      Object.entries(node).map(([key, value]) => {
        const name = `${path}${key}`
        return [key, typeof value === 'function' ? send(name, value) : wrap(value, `${name}.`)]
      })
    )
  Object.assign(server, { client: wrap(server.client) })
  return () => [...open].map(({ name }) => name)
}
