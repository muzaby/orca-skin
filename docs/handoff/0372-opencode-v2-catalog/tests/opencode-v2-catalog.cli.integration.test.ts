// 0372 AT-02 — OpenCode 2.x의 목록 · 모델 · 제공자 · 앱이 관리하는 MCP를 실제 CLI로 본다(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import type { ManagedMcpSnapshot } from '../../src/node/adapters/common/managed-mcp'
import {
  catalogWorlds,
  contents,
  countingModel,
  httpMcp,
  lastText,
  settles,
  soon,
  toolsOf,
  until,
  using,
  versions
} from './opencode-v2-catalog.testfixture'
import { scaledBudget } from '../test-time.mjs'

vi.setConfig(scaledBudget({ testTimeout: 60_000, hookTimeout: 30_000 }))

describe.skipIf(!versions.length).each(versions.length ? versions : ['없음'])(
  'OpenCode %s 목록',
  (version) => {
    const world = catalogWorlds(version)

    it('고를 것을 읽고, 대화와 제목 만들기까지 서버 하나를 함께 쓴다', async () => {
      const at = await world()
      const cwd = await at.folder('프로젝트', {
        '.opencode/agents/reviewer.md': '---\ndescription: 검토\nmode: primary\n---\n검토해',
        '.opencode/agents/helper.md': '---\ndescription: 돕기\nmode: subagent\n---\n도와',
        '.opencode/skills/demo/SKILL.md': '---\nname: demo\ndescription: 데모\n---\n본문',
        '.opencode/commands/hello.md': '---\ndescription: 인사\n---\n안녕',
        '.opencode/plugins/mine.js': "export default { id: 'demo.mine', setup() { return {} } }",
        '.opencode/plugins/old.js': 'export const Old = async () => ({})'
      })
      const lease = await at.compose(cwd)
      const agents = await lease.read('agents', soon())
      expect(agents.map(({ name }) => name).sort()).toEqual(['build', 'plan', 'reviewer'])
      expect(agents.find(({ name }) => name === 'reviewer')?.description).toBe('검토')
      const models = await lease.read('models', soon())
      expect(models.filter(({ id }) => id.startsWith('mock/'))).toMatchObject([
        { id: 'mock/m1', variants: [] },
        { id: 'mock/m2', variants: ['deep'] }
      ])
      const plugins = await lease.read('plugins', soon())
      expect(plugins.map(({ name, status }) => `${name} ${status}`).sort()).toEqual([
        'mine.js enabled',
        'old.js failed'
      ])
      expect(JSON.stringify(plugins)).not.toContain(at.root)
      const c = at.open(cwd)
      await c.send('하나')
      await c.idles(1)
      const { env, providerSettings } = at.request(cwd)
      await at.adapter.complete({ prompt: '제목', cwd, env, providerSettings })
      const { commands, composer } = await c.live.nativeResources!()
      expect(commands).toContainEqual({
        name: 'hello',
        description: '인사',
        argumentHint: '',
        source: 'harness',
        skill: false
      })
      expect(commands!.find(({ name }) => name === 'demo')?.skill).toBe(true)
      expect(composer!.agents.map(({ name }) => name).sort()).toEqual(['build', 'plan', 'reviewer'])
      expect(at.started.size).toBe(1)
      await lease.release()
      await c.close()
    })

    it('OpenCode를 처음 쓰는 PC에서 엔진 둘을 함께 써도 모두 답한다', async () => {
      const at = await world()
      const cwd = await at.folder('프로젝트')
      const engines = ['one', 'two'].map((providerKey) => ({
        ...at.request(cwd).providerSettings!,
        providerKey,
        settings: { ...at.request(cwd).providerSettings!.settings, username: providerKey }
      }))
      const open = engines.map((providerSettings) => at.open(cwd, { providerSettings }))
      await Promise.all(open.map((c) => c.send('하나')))
      await Promise.all(open.map((c) => c.idles(1)))
      expect(open.map(({ lines }) => lines.includes('text ok'))).toEqual([true, true])
      expect(at.started.size).toBe(2)
      await Promise.all(open.map((c) => c.close()))
    })

    it('엔진 없이 사용자의 설정에 있는 제공자의 모델을 읽는다', async () => {
      const at = await world()
      at.global({
        provider: {
          corp: {
            npm: '@ai-sdk/openai-compatible',
            options: { baseURL: at.url, apiKey: 'x' },
            models: { big: { name: 'Big' }, small: {} }
          }
        }
      })
      const { env } = at.request(at.root)
      const models = await at.adapter.listProviderModels!('corp', { signal: soon(), env })
      expect(models.map(({ id, name }) => [id, name])).toEqual([
        ['corp/big', 'Big'],
        ['corp/small', 'small']
      ])
      await expect(at.adapter.listProviderModels!('none', { signal: soon(), env })).rejects.toThrow(
        "'none'"
      )
    })

    it('프로젝트가 다른 제공자만 쓰게 해도 고른 엔진으로 답한다', async () => {
      const at = await world({ config: { enabled_providers: ['mock'] } })
      const cwd = await at.folder('프로젝트', {
        'opencode.json': { enabled_providers: ['anthropic'] }
      })
      const c = at.open(cwd)
      await c.send('하나')
      await c.idles(1)
      expect(c.lines).toContain('text ok')
      await c.close()
    })

    it('전역 설정이 엔진의 제공자를 막으면 고칠 파일과 키를 알린다', async () => {
      for (const [config, key] of [
        [{ enabled_providers: ['anthropic'] }, 'enabled_providers'],
        [{ disabled_providers: ['mock'] }, 'disabled_providers']
      ] as const) {
        const at = await world({ config: { enabled_providers: ['mock'] } })
        at.global(config)
        const c = at.open(await at.folder('프로젝트'), { model: 'mock/m1' })
        const error = await c.send('하나').then(
          () => undefined,
          (error: Error) => error
        )
        expect(error?.message).toContain("'mock' 제공자를 막았습니다")
        expect(error?.message).toContain(join(at.home, 'config', 'opencode', 'opencode.json'))
        expect(error?.message).toContain(key)
        expect(at.chats).toHaveLength(0)
        await c.close()
      }
    })

    it('한도를 적지 않은 모델은 긴 대화도 요약하지 않고, 이미지는 빼고 답한다', async () => {
      const at = await world()
      let tokens = 185_000
      const model = await countingModel(() => tokens)
      const cwd = await at.folder('프로젝트')
      const request = at.request(cwd)
      const mock = {
        npm: '@ai-sdk/openai-compatible',
        options: { baseURL: model.url, apiKey: 'x' }
      }
      const settings = { model: 'mock/m1', provider: { mock: { ...mock, models: { m1: {} } } } }
      const c = at.open(cwd, { providerSettings: { ...request.providerSettings!, settings } })
      await c.send('하나')
      await c.idles(1)
      tokens = 100
      const image = { type: 'image', mimeType: 'image/png', data: PIXEL }
      await c.send('둘', { prompt: [{ type: 'text', text: '둘' }, image] })
      await c.idles(2)
      expect(JSON.stringify(model.chats.at(-1))).toContain('둘')
      expect(JSON.stringify(model.chats.at(-1))).not.toContain(PIXEL)
      await c.send('셋')
      await c.idles(3)
      expect(model.chats).toHaveLength(3)
      expect(c.lines.filter((line) => line === 'text ok')).toHaveLength(3)
      await c.close()
      model.close()
    })

    it('카탈로그에 있는 모델의 한도와 변형은 그대로 쓴다', async () => {
      const at = await world()
      const cwd = await at.folder('프로젝트')
      const settings = {
        model: 'openai/gpt-5.5',
        provider: {
          openai: { options: { baseURL: at.url, apiKey: 'x' }, models: { 'gpt-5.5': {}, mine: {} } }
        }
      }
      const request = at.request(cwd)
      const lease = await at.compose(cwd, {
        providerSettings: { ...request.providerSettings!, settings }
      })
      const models = await lease.read('models', soon())
      const of = (id: string): string[] | undefined => models.find((it) => it.id === id)?.variants
      expect(of('openai/gpt-5.5')).toContain('high')
      expect(of('openai/mine')).toEqual([])
      await lease.release()
    })

    it('앱이 관리하는 MCP를 쓰고, 비밀값을 파일에 남기지 않는다', async () => {
      const at = await world()
      const token = 'managed-secret-token'
      const http = await httpMcp(token, 'lookup')
      at.managed.endpoints.set('wiki', { url: http.url, token })
      const identity = {
        kind: 'builtin',
        sourceId: 'wiki',
        name: '위키',
        mentionId: 'wiki'
      } as const
      const value: ManagedMcpSnapshot = {
        revision: 1,
        users: {
          mine: { ...stdio(at.mcp('mine')), env: { MARK: 'user-secret-value' } }
        },
        plugins: new Map([
          [
            'wiki',
            {
              identity,
              server: { descriptor: { id: 'wiki' } } as never,
              authorized: () => true,
              credentialRevision: () => 1
            }
          ]
        ])
      }
      at.managed.value = value
      const cwd = await at.folder('프로젝트')
      const lease = await at.compose(cwd)
      lease.activate!()
      const items = await lease.read('mcp', soon())
      expect(
        items.map(({ name, origin, managedSource }) => [name, origin, managedSource?.kind])
      ).toEqual([
        ['mine', 'orcinus-orca', 'user'],
        ['위키', 'orcinus-orca', 'builtin']
      ])
      const [mine, wiki] = items.map(({ id }) => id)
      await settles(lease, wiki, 'connected')
      await settles(lease, mine, 'connected')
      const c = at.open(cwd)
      at.script = using([{ name: `${wiki}_lookup`, args: {} }])
      await c.send('@wiki 찾아줘')
      await c.idles(1)
      expect(http.calls).toEqual(['lookup'])
      expect(lastText(at.chats.at(-1)!)).toContain('HTTP lookup')
      expect(JSON.stringify(at.chats[0].messages)).toContain(
        JSON.stringify(JSON.stringify({ [items[0].mentionId!]: mine, wiki })).slice(1, -1)
      )
      const written = contents(at.root)
      expect(written).not.toContain(token)
      expect(written).not.toContain('user-secret-value')
      // 앱에서 지우면 다음 질문부터 없다
      at.managed.value = { revision: 2, users: {}, plugins: new Map() }
      await at.adapter.reconcileConnections!()
      at.script = () => 'ok'
      await c.send('둘')
      await c.idles(2)
      expect(toolsOf(at).filter((name) => name.startsWith('orcinus_orca_'))).toEqual([])
      expect(at.managed.released).toBeGreaterThan(0)
      await until(async () => !(await lease.read('mcp', soon())).length, '목록에서 없어짐')
      await lease.release()
      await c.close()
      http.close()
    })
  }
)
const PIXEL =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='
const stdio = ({
  command: [command, ...args]
}: {
  command: string[]
}): { command: string; args: string[] } => ({ command, args })
