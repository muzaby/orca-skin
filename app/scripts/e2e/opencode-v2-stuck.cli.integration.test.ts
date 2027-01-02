// 0372 ΔV1 AT-03 — 답하지 않는 것이 있어도 질문과 목록이 나가는지 실제 CLI로 본다(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
import { join } from 'node:path'
import { Agent, fetch as send } from 'undici'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Conversation } from '../../src/agent/adapters/opencode/v2/conversation.testfixture'
import {
  catalogWorlds,
  lastText,
  soon,
  statusOf,
  toolsOf,
  until,
  versions,
  type CatalogWorld
} from './opencode-v2-catalog.testfixture'
import { scaledBudget } from '../test-time.mjs'

vi.setConfig(scaledBudget({ testTimeout: 60_000, hookTimeout: 30_000 }))

/** 앱이 서버에 보내는 요청 */
const REQUESTS: [string, RegExp][] = [
  ['GET', /\/api\/config$/],
  ['GET', /\/api\/mcp$/],
  ['PUT', /\/api\/experimental\/mcp\/docs$/],
  ['POST', /\/api\/experimental\/mcp\/docs\/connect$/]
]
const answered = async (at: CatalogWorld, c: Conversation, text: string): Promise<void> => {
  await c.send(text)
  await until(() => at.chats.length && lastText(at.chats.at(-1)!).includes(text), text)
}

describe.skipIf(!versions.length).each(versions.length ? versions : ['없음'])(
  'OpenCode %s 답이 없는 것',
  (version) => {
    const world = catalogWorlds(version)
    /** 서버는 받는데 답을 잃을 요청 */
    let lost: { method: string; path: RegExp; reached(): void } | undefined
    beforeEach(() => {
      lost = undefined
      // 앱의 통신(Chromium)은 한 주소에 연결을 여섯 개까지만 잇고, 나머지는 자리가 날 때까지 기다린다
      const dispatcher = new Agent({ connections: 6 })
      const limited = async (url: string, init: RequestInit = {}): Promise<unknown> => {
        const { method = 'GET', signal } = init
        const mine = lost?.method === method && lost.path.test(new URL(url).pathname) && lost
        const request = (signal?: AbortSignal | null): ReturnType<typeof send> =>
          send(url, { ...init, signal, dispatcher } as never)
        if (!mine) return request(signal)
        lost = undefined
        // 앱이 끊어도 서버는 끝까지 처리한다
        void request().then((response) => response.arrayBuffer())
        mine.reached()
        return new Promise((_, reject) =>
          signal?.addEventListener('abort', () => reject(signal.reason))
        )
      }
      vi.stubGlobal('fetch', limited)
    })
    afterEach(() => void vi.unstubAllGlobals())

    it('답하지 않는 MCP가 여덟 개여도 목록과 질문이 나간다', async () => {
      const at = await world()
      const names = Array.from({ length: 8 }, (_, index) => `s${index}`)
      const silent = names.map((name) => [name, at.mcp(name, { silent: true })])
      at.global({ mcp: { ...Object.fromEntries(silent), docs: at.mcp('docs') } })
      const cwd = await at.folder('프로젝트')
      const lease = await at.compose(cwd)
      lease.activate!()
      const c = at.open(cwd)
      await answered(at, c, '하나')
      expect(toolsOf(at)).toContain('docs_ping')
      const items = await lease.read('mcp', soon())
      expect(names.map((name) => statusOf(items, name))).toEqual(names.map(() => 'pending'))
      await answered(at, c, '둘')
      await lease.release()
      await c.close()
    })

    it('지운 폴더를 열어 본 뒤에도 다른 폴더의 목록과 대화는 시작한다', async () => {
      const at = await world()
      const cwd = await at.folder('프로젝트')
      const given = at.request(cwd).providerSettings!
      const { mock } = given.settings!.provider as { mock: object }
      // 값을 적지 않은 모델이 있으면 카탈로그에 있는 것인지 서버에 묻는다
      const settings = { ...given.settings, provider: { mock: { ...mock, models: { m1: {} } } } }
      const engine = { providerSettings: { ...given, settings } }
      await expect(at.compose(join(at.root, 'gone'), engine)).rejects.toThrow()
      const lease = await at.compose(cwd, engine)
      const models = await lease.read('models', soon())
      expect(models.map(({ id }) => id)).toContain('mock/m1')
      await lease.release()
      const c = at.open(cwd, engine)
      await answered(at, c, '하나')
      await c.close()
    })

    it('답을 잃은 요청이 있어도 멈추면 바로 돌아오고, 다음 질문은 그 MCP로 답한다', async () => {
      const at = await world()
      at.global({ mcp: { docs: at.mcp('docs') } })
      for (const [index, [method, path]] of REQUESTS.entries()) {
        // 처음 여는 폴더에서는 첫 질문이 모두 보낸다
        const c = at.open(await at.folder(`프로젝트 ${index}`))
        const { promise, resolve } = Promise.withResolvers<void>()
        lost = { method, path, reached: resolve }
        const stopped = c.send('멈출 질문').catch(() => undefined)
        await promise
        await c.live.interrupt()
        await stopped
        await answered(at, c, `질문 ${index}`)
        expect(toolsOf(at)).toContain('docs_ping')
        await c.close()
      }
    })
  }
)
