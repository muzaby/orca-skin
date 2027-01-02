import type { ChildProcess, spawn } from 'node:child_process'
import { EventEmitter } from 'node:events'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PassThrough } from 'node:stream'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { OpenCodeEvent } from './client'
import { until } from './fake-server.testfixture'
import { OpenCodeServers } from './server'

interface Fake {
  child: ChildProcess
  config: { provider?: { p: { models: Record<string, object> } }; plugins: string[] }
  say(): void
  fail(): void
  emit(type: string): void
  ended: boolean
}
const state = vi.hoisted(() => ({
  fakes: [] as Fake[],
  /** 카탈로그에 있는 모델 */
  released: [] as string[],
  models: undefined as (() => void) | undefined
}))

vi.mock('./client', () => ({
  createOpenCodeClient: ({ url }: { url: string }) => {
    const fake = state.fakes[Number(new URL(url).port) - 50_000]
    const events: OpenCodeEvent[] = []
    let wake = (): void => undefined
    fake.emit = (type) => {
      events.push({ id: type, type, created: 0, data: {} } as unknown as OpenCodeEvent)
      wake()
    }
    fake.emit('server.connected')
    return {
      server: { info: async () => ({ version: '2.6.7' }) },
      event: {
        subscribe: async function* ({ signal }: { signal: AbortSignal }) {
          signal.addEventListener('abort', () => wake())
          while (!signal.aborted) {
            while (events.length) yield events.shift()
            await new Promise<void>((resolve) => (wake = resolve))
          }
        }
      },
      plugin: { list: async () => ({ data: [{}] }) },
      debug: { location: { list: async () => [] } },
      model: {
        list: async () => {
          state.models?.()
          const ids = Object.keys(fake.config.provider?.p.models ?? {})
          return {
            data: ids.map((id) => ({
              providerID: 'p',
              id,
              time: { released: state.released.includes(id) ? 1 : 0 }
            }))
          }
        }
      }
    }
  }
}))

let root = ''
let servers: OpenCodeServers
let quick = true
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'oo-engine-'))
  Object.assign(state, { fakes: [], released: [], models: undefined })
  quick = true
  const cli = join(root, process.platform === 'win32' ? 'opencode.exe' : 'opencode')
  writeFileSync(cli, process.platform === 'win32' ? 'MZ' : '#!/bin/sh\n')
  servers = new OpenCodeServers({
    dataDirectory: join(root, 'data'),
    executablePath: () => cli,
    fetchImpl: fetch,
    readVersion: async () => 'opencode v2.6.7',
    mcp: {},
    spawnProcess: ((_file: string, _args: string[], { env }: { env: NodeJS.ProcessEnv }) => {
      const child = Object.assign(new EventEmitter(), {
        pid: state.fakes.length + 1,
        stdin: new PassThrough(),
        stdout: new PassThrough()
      })
      const index = state.fakes.length
      const fake: Fake = {
        child: child as unknown as ChildProcess,
        config: JSON.parse(env.OPENCODE_CONFIG_CONTENT!),
        say: () => void child.stdout.write(`{"url":"http://127.0.0.1:${50_000 + index}"}\n`),
        fail: () => void child.emit('exit', 1),
        emit: () => undefined,
        ended: false
      }
      child.stdin.on('finish', () => {
        fake.ended = true
        child.emit('exit', 0)
      })
      child.stdin.resume()
      state.fakes.push(fake)
      if (quick) fake.say()
      return child
    }) as unknown as typeof spawn
  })
})
afterEach(async () => {
  await servers.close()
  rmSync(root, { recursive: true, force: true })
})
const engine = (
  models: Record<string, object>,
  name = 'e'
): Parameters<OpenCodeServers['acquire']>[0] => ({
  engine: name,
  cwd: root,
  config: { provider: { p: { models } } }
})
const limits = ({ config }: Fake): object =>
  Object.fromEntries(
    Object.entries(config.provider!.p.models).map(([id, model]) => [id, 'limit' in model])
  )

describe('적지 않은 값을 채운 엔진 설정으로 띄운다', () => {
  it('모르는 모델이면 그 서버를 그대로 쓴다', async () => {
    const [one, two] = await Promise.all([
      servers.acquire(engine({ mine: {} })),
      servers.acquire(engine({ mine: {} }))
    ])
    expect(one.client).toBe(two.client)
    expect(state.fakes.map(limits)).toEqual([{ mine: true }])
    expect(state.fakes[0].config.plugins.at(-1)).toBe('-opencode.config.mcp')
  })

  it('카탈로그에 있는 모델을 채웠으면 채우지 않은 서버로 바꾸고, 그 뒤로는 처음부터 채우지 않는다', async () => {
    state.released = ['gpt']
    const models = { gpt: {}, mine: {} }
    const leases = await Promise.all([
      servers.acquire(engine(models)),
      servers.acquire(engine(models))
    ])
    expect(state.fakes.map(limits)).toEqual([
      { gpt: true, mine: true },
      { gpt: false, mine: true }
    ])
    expect(leases[0].client).toBe(leases[1].client)
    await until(() => state.fakes[0].ended, '잘못 채운 서버를 닫음')
    expect(state.fakes[1].ended).toBe(false)
    await servers.acquire(engine({ gpt: {} }, 'other'))
    expect(state.fakes.map(limits).at(-1)).toEqual({ gpt: false })
    expect(state.fakes).toHaveLength(3)
  })

  it('채운 것이 없거나 폴더 없이 빌리면 모델 목록을 읽지 않는다', async () => {
    const read = vi.fn()
    state.models = read
    const full = { limit: {}, modalities: {}, variants: {} }
    await servers.acquire(engine({ full }))
    await servers.acquire({ engine: 'none', cwd: root })
    await servers.acquire({ ...engine({ mine: {} }), cwd: undefined })
    expect(read).not.toHaveBeenCalled()
    await servers.acquire(engine({ mine: {} }))
    expect(read).toHaveBeenCalledOnce()
  })

  it('확인하지 못하면 서버를 놓고 까닭을 던진다', async () => {
    state.models = () => {
      throw new Error('목록을 읽지 못했다')
    }
    await expect(servers.acquire(engine({ mine: {} }))).rejects.toThrow('목록을 읽지 못했다')
    servers.retireAll()
    await until(() => state.fakes[0].ended, '쓰는 이가 없어 닫음')
  })
})

describe('처음 뜨는 서버', () => {
  it('하나가 뜰 때까지는 차례로 띄우고, 그 뒤로는 함께 띄운다', async () => {
    quick = false
    const leases = ['a', 'b', 'c'].map((name) => servers.acquire(engine({ [name]: {} }, name)))
    await until(() => state.fakes.length, '첫 서버')
    await new Promise((done) => setTimeout(done, 50))
    expect(state.fakes).toHaveLength(1)
    state.fakes[0].say()
    await until(() => state.fakes.length === 3, '나머지는 함께')
    for (const fake of state.fakes.slice(1)) fake.say()
    await Promise.all(leases)
  })

  it('첫 서버가 뜨지 못하면 다음 것이 혼자 뜬다', async () => {
    quick = false
    const [first, ...others] = ['a', 'b', 'c'].map((name) =>
      servers.acquire(engine({ [name]: {} }, name))
    )
    await until(() => state.fakes.length, '첫 서버')
    state.fakes[0].fail()
    await expect(first).rejects.toThrow('종료되었습니다')
    await until(() => state.fakes.length === 2, '둘째 서버')
    await new Promise((done) => setTimeout(done, 50))
    expect(state.fakes).toHaveLength(2)
    state.fakes[1].say()
    await until(() => state.fakes.length === 3, '셋째 서버')
    state.fakes[2].say()
    await Promise.all(others)
  })
})

it('목록을 바꾸는 이벤트를 모아서 한 번 알린다', async () => {
  const changed = vi.fn()
  servers.changed = changed
  await servers.acquire(engine({}))
  const { emit } = state.fakes[0]
  emit('session.text.delta')
  await new Promise((done) => setTimeout(done, 150))
  expect(changed).not.toHaveBeenCalled()
  for (const type of [
    'mcp.status.changed',
    'mcp.status.changed',
    'config.updated',
    'plugin.updated'
  ])
    emit(type)
  await until(() => changed.mock.calls.length, '알림')
  await new Promise((done) => setTimeout(done, 150))
  expect(changed).toHaveBeenCalledTimes(1)
  emit('plugin.updated')
  await until(() => changed.mock.calls.length === 2, '다음 알림')
})
