// 0372 ΔV1 ST-03 — 엔진 모델을 확인하지 못해도 그 대화만 돌아온다(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
// 앱이 값을 채운 모델이 카탈로그에 있는지는 서버가 떠야 안다. 확인은 대화마다 제 폴더에서 하고, 규칙은 0372 plan §5-A다.
import type { spawn } from 'node:child_process'
import { EventEmitter } from 'node:events'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PassThrough } from 'node:stream'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { OpenCodeServers, type OpenCodeServerLease } from './server'
import { freeze, pass, within } from './virtual-clock.testfixture'

const SOON = 100
/** 멈출 수 없는 곳에서 부른 확인이 끝나기까지. 10초와 그 뒤의 짧은 일이다. */
const LIMIT = 10_100

interface At {
  location: { directory: string }
}
const state = vi.hoisted(() => ({
  /** 없어진 폴더 */
  gone: [] as string[],
  /** 모델 목록을 물어도 답이 없는 폴더 */
  silent: [] as string[],
  /** 모델 목록을 물은 폴더 */
  asked: [] as string[],
  unanswered: 0
}))
vi.mock('./client', async (original) => ({
  ...(await original<typeof import('./client')>()),
  createOpenCodeClient: () => {
    const open = ({ location: { directory } }: At): string => {
      if (state.gone.includes(directory)) throw new Error(`Location not found: ${directory}`)
      return directory
    }
    return {
      server: { info: async () => ({ version: '2.6.7' }) },
      event: {
        subscribe: async function* ({ signal }: { signal: AbortSignal }) {
          yield { id: '1', type: 'server.connected', created: 0, data: {} }
          await new Promise((done) => signal.addEventListener('abort', done))
        }
      },
      debug: { location: { list: async () => [] } },
      plugin: {
        list: async (at: At) => {
          open(at)
          return { data: [{}] }
        }
      },
      model: {
        list: async (at: At, { signal }: { signal?: AbortSignal } = {}) => {
          const directory = open(at)
          state.asked.push(directory)
          if (!state.silent.includes(directory)) return { data: [] }
          state.unanswered++
          return new Promise((_, reject) =>
            signal?.addEventListener('abort', () => {
              state.unanswered--
              reject(signal.reason)
            })
          )
        }
      }
    }
  }
}))

let root = ''
let servers: OpenCodeServers
let thaw: () => void
const folder = (name: string): string => join(root, name)
/** 모르는 모델 하나가 있는 엔진으로 그 폴더에서 대화를 연다. */
const start = (name?: string, signal?: AbortSignal): Promise<OpenCodeServerLease> =>
  servers.acquire(
    {
      engine: 'e',
      cwd: name && folder(name),
      config: { provider: { p: { models: { mine: {} } } } }
    },
    signal
  )

beforeEach(async () => {
  root = mkdtempSync(join(tmpdir(), 'oo-check-'))
  Object.assign(state, { gone: [], silent: [], asked: [], unanswered: 0 })
  const cli = join(root, process.platform === 'win32' ? 'opencode.exe' : 'opencode')
  writeFileSync(cli, process.platform === 'win32' ? 'MZ' : '#!/bin/sh\n')
  servers = new OpenCodeServers({
    dataDirectory: join(root, 'data'),
    executablePath: () => cli,
    fetchImpl: fetch,
    readVersion: async () => 'opencode v2.6.7',
    mcp: {},
    spawnProcess: (() => {
      const child = Object.assign(new EventEmitter(), {
        pid: 1,
        stdin: new PassThrough(),
        stdout: new PassThrough()
      })
      child.stdin.on('finish', () => child.emit('exit', 0))
      child.stdin.resume()
      child.stdout.write('{"url":"http://127.0.0.1:50000"}\n')
      return child
    }) as unknown as typeof spawn
  })
  // 서버는 실제 시간에 띄워 둔다. 폴더 없이 빌리면 모델을 확인하지 않는다
  await start()
  thaw = freeze()
  vi.spyOn(AbortSignal, 'timeout').mockImplementation((ms) => {
    const limit = new AbortController()
    setTimeout(() => limit.abort(new DOMException('제한 시간', 'TimeoutError')), ms)
    return limit.signal
  })
})
afterEach(async () => {
  vi.restoreAllMocks()
  thaw()
  await servers.close()
  rmSync(root, { recursive: true, force: true })
})

it('없어진 폴더에서 실패한 뒤에도 다른 폴더의 대화는 시작한다', async () => {
  state.gone = [folder('gone')]
  await expect(start('gone')).rejects.toThrow('Location not found')
  expect(await within(SOON, start('work'))).toBe(true)
  await start('work')
})

it('없어진 폴더와 함께 시작해도 다른 폴더의 대화는 시작한다', async () => {
  state.gone = [folder('gone')]
  const results = Promise.allSettled([start('gone'), start('work')])
  expect(await within(SOON, results)).toBe(true)
  expect((await results).map(({ status }) => status)).toEqual(['rejected', 'fulfilled'])
})

it('답이 없으면 그 대화만 멈출 때까지 기다리고, 멈추면 요청을 끊고 바로 돌아온다', async () => {
  state.silent = [folder('stuck')]
  const control = new AbortController()
  const stuck = start('stuck', control.signal)
  expect(await within(60_000, stuck)).toBe(false)
  const other = start('work')
  expect(await within(SOON, other)).toBe(true)
  await other
  control.abort(new Error('멈춤'))
  expect(await within(SOON, stuck)).toBe(true)
  await expect(stuck).rejects.toThrow('멈춤')
  expect(state.unanswered).toBe(0)
})

it('멈춘 뒤의 대화는 새로 확인하고, 한 번 확인하면 어느 폴더에서도 다시 묻지 않는다', async () => {
  state.silent = [folder('work')]
  const control = new AbortController()
  const stopped = start('work', control.signal)
  await pass(500)
  control.abort(new Error('멈춤'))
  await within(SOON, stopped)
  state.silent = []
  expect(await within(SOON, start('work'))).toBe(true)
  await start('other')
  expect(state.asked).toEqual([folder('work'), folder('work')])
})

it('멈출 수 없는 곳에서 부르면 10초 안에 그만두고, 다음에 다시 확인한다', async () => {
  state.silent = [folder('work')]
  const list = start('work')
  expect(await within(LIMIT, list)).toBe(true)
  await expect(list).rejects.toThrow('제한 시간')
  expect(state.unanswered).toBe(0)
  state.silent = []
  expect(await within(SOON, start('work'))).toBe(true)
})
