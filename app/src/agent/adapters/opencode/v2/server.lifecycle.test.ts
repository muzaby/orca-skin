// 0370 ST-01 — OpenCode 서버의 수명(보호 시험 · 설계 턴 작성, 구현자 수정 불가). 프로세스와 HTTP만 가짜이고
// 클라이언트는 실제 `@opencode/client`다. plan §5의 서버 상태표를 한 줄씩 본다.
import type { ChildProcess, spawn } from 'node:child_process'
import { EventEmitter } from 'node:events'
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PassThrough } from 'node:stream'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { scaleMs } from '../../../../../scripts/test-time.mjs'
import { OpenCodeServers, OpenCodeUnavailableError, type OpenCodeServerRequest } from './server'

interface Fake {
  child: ChildProcess
  args: readonly string[]
  env: NodeJS.ProcessEnv
  /** 띄우는 순간의 정책 파일 */
  policy: string
  say(line: string): void
  exit(code?: number): void
  exited: boolean
  /** false면 이벤트 연결을 받지 않는다. */
  accepts: boolean
  cut(): void
}
interface Behavior {
  /** 첫 줄. null이면 아무 말도 하지 않는다. */
  line?: string | null
  /** 운영체제가 실행하지 못한다. */
  fails?: boolean
  /** 이벤트 연결을 받지 않는다. */
  refuses?: boolean
  /** stdin이 닫혀도 끝나지 않는다. `immortal`은 강제로 끝내도 남는다. */
  stubborn?: boolean | 'immortal'
}

let root = ''
let fakes: Fake[] = []
let version = 'opencode v2.6.7'
let behavior: Behavior = {}
const killed: ChildProcess[] = []
const all: OpenCodeServers[] = []

/** 가짜 시계를 밀지 않고 실제 I/O와 마이크로태스크를 기다린다. */
async function turns(count: number): Promise<void> {
  for (let i = 0; i < count; i++) await new Promise((resolve) => setImmediate(resolve))
}
/** 파일을 쓰는 데 걸리는 시간은 PC마다 다르다. 차례를 세지 않고 실제 시간으로 기다린다. */
async function real(done: () => unknown): Promise<void> {
  const end = performance.now() + scaleMs(4_000)
  for (; !done(); await turns(1)) if (performance.now() > end) throw new Error('일어나지 않았다')
}
const later = (ms: number): Promise<unknown> => vi.advanceTimersByTimeAsync(ms)

function start(args: readonly string[], env: NodeJS.ProcessEnv): ChildProcess {
  const { line = `{"url":"http://127.0.0.1:${50_000 + fakes.length}"}`, stubborn, fails } = behavior
  const streams = new Set<ReadableStreamDefaultController<Uint8Array>>()
  const child = Object.assign(new EventEmitter(), {
    pid: fails ? undefined : 1_000 + fakes.length,
    exitCode: null as number | null,
    signalCode: null,
    stdin: new PassThrough(),
    stdout: new PassThrough(),
    stderr: new PassThrough(),
    kill: () => true
  })
  const fake: Fake & { port: number; streams: typeof streams } = {
    child: child as unknown as ChildProcess,
    args,
    env,
    policy: readFileSync(env.OPENCODE_CONFIG!, 'utf8'),
    port: 50_000 + fakes.length,
    streams,
    exited: !!fails,
    accepts: !behavior.refuses,
    say: (text) => void child.stdout.write(`${text}\n`),
    exit(code = 0) {
      if (fake.exited) return
      fake.exited = true
      child.exitCode = code
      fake.cut()
      child.emit('exit', code)
    },
    cut() {
      for (const stream of streams) stream.error(new Error('cut'))
      streams.clear()
    }
  }
  child.stdin.on('finish', () => stubborn || fake.exit())
  child.stdin.resume()
  fakes.push(fake)
  if (fails) setImmediate(() => child.emit('error', new Error('spawn EACCES')))
  else if (line !== null) fake.say(line)
  return fake.child
}

const request = async (input: unknown, init?: RequestInit): Promise<Response> => {
  const url = new URL(String(input))
  const fake = fakes.find((item) => (item as unknown as { port: number }).port === Number(url.port))
  if (!fake || fake.exited) throw new TypeError('fetch failed')
  const expected = Buffer.from(`opencode:${fake.env.OPENCODE_PASSWORD}`).toString('base64')
  if (new Headers(init?.headers).get('authorization') !== `Basic ${expected}`)
    return new Response('', { status: 401 })
  if (url.pathname === '/api/info')
    return Response.json({ version: '2.6.7', pid: 1, urls: [], paths: { tmp: '' } })
  if (!fake.accepts) throw new TypeError('fetch failed')
  const { streams } = fake as unknown as { streams: Set<ReadableStreamDefaultController> }
  return new Response(
    new ReadableStream({
      start(controller) {
        streams.add(controller)
        controller.enqueue(
          new TextEncoder().encode('data: {"type":"server.connected","data":{}}\n\n')
        )
        init?.signal?.addEventListener('abort', () => streams.delete(controller))
      }
    }),
    { headers: { 'content-type': 'text/event-stream' } }
  )
}

function servers(dataDirectory = join(root, 'data')): OpenCodeServers {
  const cli = join(root, process.platform === 'win32' ? 'opencode.exe' : 'opencode')
  writeFileSync(cli, process.platform === 'win32' ? 'MZ' : '#!/bin/sh\n')
  const created = new OpenCodeServers({
    dataDirectory,
    executablePath: () => cli,
    fetchImpl: request as typeof fetch,
    readVersion: async () => version,
    spawnProcess: ((_file: string, args: string[], options: { env: NodeJS.ProcessEnv }) =>
      start(args, options.env)) as unknown as typeof spawn,
    killTree: async (child) => {
      killed.push(child)
      if (behavior.stubborn !== 'immortal') fakes.find((fake) => fake.child === child)!.exit(1)
    }
  })
  all.push(created)
  return created
}
const engine = (name: string, token = 'a'): OpenCodeServerRequest => ({
  engine: name,
  config: { model: `${name}/${token}` }
})
const alive = (): number => fakes.filter((fake) => !fake.exited).length

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date']
  })
  root = mkdtempSync(join(tmpdir(), 'oo-0370-st-'))
  fakes = []
  killed.length = 0
  version = 'opencode v2.6.7'
  behavior = {}
})
afterEach(async () => {
  const closing = all.splice(0).map((item) => item.close())
  await later(5_000)
  await Promise.all(closing)
  vi.useRealTimers()
  // 닫힌 뒤에도 정책 파일을 쓰는 중일 수 있다
  await rm(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
})

describe('띄우기', () => {
  it('정책 파일을 먼저 쓰고, 비밀번호는 환경 변수로만 넘긴다', async () => {
    const server = await servers().acquire(engine('a'))
    expect(server.version).toBe('2.6.7')
    const [{ args, env, policy }] = fakes
    expect(args).toEqual(['serve', '--stdio', '--hostname', '127.0.0.1', '--port', '0'])
    expect(env.OPENCODE_PASSWORD!.length).toBeGreaterThanOrEqual(32)
    expect(JSON.parse(policy).policies[0]).toEqual({
      action: 'experimental.tool.auto',
      resource: '*',
      effect: 'deny'
    })
    expect(policy).not.toContain(env.OPENCODE_PASSWORD)
    expect(env.OPENCODE_CONFIG_CONTENT).not.toContain(env.OPENCODE_PASSWORD)
  })

  it('정책 파일을 쓸 수 없으면 띄우지 않는다', async () => {
    writeFileSync(join(root, 'data'), '폴더가 아니다')
    await expect(servers().acquire(engine('a'))).rejects.toThrow()
    expect(fakes).toHaveLength(0)
  })

  it('같은 설정으로 동시에 부르면 하나만 띄워 함께 쓴다', async () => {
    const pool = servers()
    const starting = vi.fn()
    const [one, two] = await Promise.all([
      pool.acquire({ ...engine('a'), onStarting: starting }),
      pool.acquire({ ...engine('a'), onStarting: starting })
    ])
    expect(fakes).toHaveLength(1)
    expect(two.client).toBe(one.client)
    expect(starting).toHaveBeenCalledTimes(2)
    await pool.acquire({ ...engine('a'), onStarting: starting })
    expect(starting).toHaveBeenCalledTimes(2)
  })

  it.each([
    ['1.x', '1.18.27', 'unsupported', /opencode-ai/],
    ['낮은 2.x', 'opencode v2.4.5', 'unsupported', /2\.4\.6 이상/]
  ])('%s면 띄우지 않고 이유를 알린다', async (_name, output, reason, message) => {
    version = output
    const error = await servers()
      .acquire(engine('a'))
      .catch((cause: unknown) => cause)
    expect(error).toBeInstanceOf(OpenCodeUnavailableError)
    expect(error).toMatchObject({ reason, message: expect.stringMatching(message) })
    expect(fakes).toHaveLength(0)
  })

  it.each([
    ['주소가 아닌 말을 함', '준비 중'],
    ['다른 PC의 주소를 냄', '{"url":"http://10.0.0.1:50000"}']
  ])('%s — 닫고 실패를 알린다. 다음에는 다시 띄운다', async (_name, line) => {
    behavior = { line }
    const pool = servers()
    await expect(pool.acquire(engine('a'))).rejects.toThrow(/주소/)
    await real(() => fakes[0].exited)
    behavior = {}
    await pool.acquire(engine('a'))
    expect(fakes).toHaveLength(2)
  })

  it('준비 전에 끝나면 실패를 알린다', async () => {
    behavior = { line: null }
    const waiting = servers().acquire(engine('a'))
    waiting.catch(() => undefined)
    await real(() => fakes.length)
    fakes[0].exit(1)
    await expect(waiting).rejects.toThrow(/종료되었습니다/)
  })

  it('실행하지 못하면 실패를 알리고, 다음에는 다시 띄운다', async () => {
    behavior = { fails: true }
    const pool = servers()
    await expect(pool.acquire(engine('a'))).rejects.toThrow(/실행하지 못했습니다.*EACCES/)
    behavior = {}
    await pool.acquire(engine('a'))
    expect(fakes).toHaveLength(2)
    await later(5_000)
    expect(killed).toEqual([])
  })

  it.each([
    ['주소를 내지 않아', { line: null }],
    ['이벤트 연결을 받지 않아', { refuses: true }]
  ])('%s 15초 안에 준비되지 않으면 닫는다', async (_name, slow) => {
    behavior = slow
    const waiting = servers().acquire(engine('a'))
    waiting.catch(() => undefined)
    await real(() => fakes.length)
    await later(14_900)
    expect(fakes[0].exited).toBe(false)
    await later(200)
    await expect(waiting).rejects.toThrow(/제한 시간/)
    await real(() => fakes[0].exited)
  })
})

describe('남기기와 닫기', () => {
  it('대화가 모두 끝나도 앱을 끝낼 때까지 남고, 다음 대화가 이어 쓴다', async () => {
    const pool = servers()
    ;(await pool.acquire(engine('a'))).release()
    await later(3_600_000)
    expect(alive()).toBe(1)
    const again = await pool.acquire(engine('a'))
    expect(again.signal.aborted).toBe(false)
    expect(fakes).toHaveLength(1)
  })

  it('엔진 설정이 바뀌면 옛 서버는 쓰던 대화가 끝난 뒤 닫히고, 다른 엔진의 서버는 남는다', async () => {
    const pool = servers()
    ;(await pool.acquire(engine('b'))).release()
    const old = await pool.acquire(engine('a', '1'))
    const other = await pool.acquire(engine('a', '1'))
    const fresh = await pool.acquire(engine('a', '2'))
    fresh.release()
    old.release()
    old.release()
    await later(5_000)
    expect(alive()).toBe(3)
    expect(old.signal.aborted).toBe(false)
    other.release()
    await real(() => fakes[1].exited)
    expect(old.signal.aborted).toBe(true)
    expect(fakes.map((fake) => fake.exited)).toEqual([false, true, false])
  })

  it('쓰는 대화가 없던 옛 서버는 설정이 바뀌는 즉시 닫힌다', async () => {
    const pool = servers()
    ;(await pool.acquire(engine('a', '1'))).release()
    await pool.acquire(engine('a', '2'))
    await real(() => fakes[0].exited)
    expect(fakes[1].exited).toBe(false)
  })

  it('옛 설정으로 돌아오면 아직 떠 있는 서버를 다시 쓴다', async () => {
    const pool = servers()
    const old = await pool.acquire(engine('a', '1'))
    await pool.acquire(engine('a', '2'))
    const back = await pool.acquire(engine('a', '1'))
    expect(back.client).toBe(old.client)
    expect(fakes).toHaveLength(2)
  })

  it('닫히는 중인 서버는 새 대화에 쓰지 않는다', async () => {
    behavior = { stubborn: true }
    const pool = servers()
    ;(await pool.acquire(engine('a', '1'))).release()
    await pool.acquire(engine('a', '2'))
    const back = await pool.acquire(engine('a', '1'))
    expect(fakes[0].exited).toBe(false)
    expect(back.signal.aborted).toBe(false)
    expect(fakes).toHaveLength(3)
  })

  it('retireAll — 쉬는 서버는 바로, 쓰는 서버는 대화가 끝난 뒤 닫힌다. 새 대화는 새 서버다', async () => {
    const pool = servers()
    ;(await pool.acquire(engine('a'))).release()
    const busy = await pool.acquire(engine('b'))
    pool.retireAll()
    await real(() => fakes[0].exited)
    expect(busy.signal.aborted).toBe(false)
    await pool.acquire(engine('b'))
    expect(fakes).toHaveLength(3)
    busy.release()
    await real(() => fakes[1].exited)
    expect(fakes[2].exited).toBe(false)
  })

  it('서버가 스스로 끝나면 쓰던 대화에 알리고, 다음 대화는 새 서버에서 시작한다', async () => {
    const pool = servers()
    const server = await pool.acquire(engine('a'))
    fakes[0].child.stdin!.emit('error', new Error('EPIPE'))
    fakes[0].exit(1)
    expect(server.signal.aborted).toBe(true)
    expect(String(server.signal.reason)).toMatch(/종료되었습니다/)
    server.release()
    const next = await pool.acquire(engine('a'))
    expect(next.signal.aborted).toBe(false)
    expect(fakes).toHaveLength(2)
    // 끝난 프로세스의 번호는 다른 프로그램의 것일 수 있다
    await later(5_000)
    expect(killed).toEqual([])
  })

  it('이벤트 연결을 30초 동안 되살리지 못하면 서버를 닫고 대화에 알린다', async () => {
    const pool = servers()
    const server = await pool.acquire(engine('a'))
    fakes[0].accepts = false
    fakes[0].cut()
    await later(25_000)
    expect(server.signal.aborted).toBe(false)
    await later(10_000)
    expect(server.signal.aborted).toBe(true)
    expect(String(server.signal.reason)).toMatch(/이벤트 연결/)
    await real(() => fakes[0].exited)
  })
})

describe('앱을 끝낼 때', () => {
  it('stdin을 닫아 끝낸다. 강제로 끝내지 않는다', async () => {
    const pool = servers()
    await pool.acquire(engine('a'))
    await pool.acquire(engine('b'))
    await pool.close()
    expect(alive()).toBe(0)
    await later(5_000)
    expect(killed).toEqual([])
    await expect(pool.acquire(engine('a'))).rejects.toThrow(/종료/)
    expect(fakes).toHaveLength(2)
  })

  it.each([
    ['', true],
    [' 그래도 남으면 더 기다리지 않는다', 'immortal']
  ] as const)(
    '끝나지 않는 서버는 프로세스 트리를 끝내고, 셸이 기다리는 3초 안에 마친다%s',
    async (_name, stubborn) => {
      behavior = { stubborn }
      const pool = servers()
      await pool.acquire(engine('a'))
      const done = vi.fn()
      void pool.close().then(done)
      await later(500)
      expect(killed).toEqual([])
      await later(2_300)
      expect(killed).toEqual([fakes[0].child])
      expect(done).toHaveBeenCalled()
    }
  )

  it('띄우는 중이던 서버도 남기지 않는다', async () => {
    behavior = { line: null }
    const pool = servers()
    const waiting = pool.acquire(engine('a'))
    waiting.catch(() => undefined)
    await real(() => fakes.length)
    await pool.close()
    await expect(waiting).rejects.toThrow()
    expect(alive()).toBe(0)
  })

  it('띄우기 직전이던 서버는 띄우지 않는다', async () => {
    const pool = servers()
    const closing = { done: Promise.resolve() }
    const onStarting = (): void => void (closing.done = pool.close())
    await expect(pool.acquire({ ...engine('a'), onStarting })).rejects.toThrow(/닫았습니다/)
    await closing.done
    await turns(2_000)
    expect(fakes).toHaveLength(0)
  })

  it('새 대화에 쓰지 않기로 한 서버도 닫는다', async () => {
    const pool = servers()
    await pool.acquire(engine('a'))
    pool.retireAll()
    await pool.close()
    expect(alive()).toBe(0)
    expect(existsSync(fakes[0].env.OPENCODE_CONFIG!)).toBe(true)
  })
})
