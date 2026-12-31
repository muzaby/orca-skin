// 0377 AT-02 — 앱의 내장 MCP와 앱에 더한 MCP를 실제 CLI로 쓴다(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
// 1.x로 같은 것을 보던 0339의 보호 시험을 대신한다. 내장 도구가 부르는 사내 서비스만 가짜다.
// 메일 도구가 SQLite를 열므로 better-sqlite3가 Node용이어야 한다(`node scripts/ensure-sqlite-abi.mjs node`).
import { join } from 'node:path'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { createOpenCodeAdapter } from '../../src/agent/adapters/opencode'
import { managedMcpAlias } from '../../src/agent/adapters/opencode/v2/managed-mcp'
import { createPluginBinding } from '../../src/data/app/deployment/plugins'
import { createManagedMcp } from '../../src/data/app/managed-mcp'
import type { PluginAuth } from '../../src/data/contracts/auth'
import { confluenceTools } from '../../src/data/features/plugins/confluence/tools'
import { jiraTools } from '../../src/data/features/plugins/jira/tools'
import { mailTools } from '../../src/data/features/plugins/mail/tools'
import type { OoMcpConfig } from '../../src/node/adapters/common/mcp-config'
import { scaledBudget } from '../test-time.mjs'
import {
  catalogWorlds,
  httpMcp,
  lastRole,
  toolsOf,
  until,
  versions,
  type CatalogWorld
} from './opencode-v2-catalog.testfixture'
import { CLIS, processes, type Script } from './opencode-v2-channel.testfixture'

const data = vi.hoisted(() => ({ root: '' }))
vi.mock('../../src/data/infra/config/user-data-path', () => ({
  userDataPath: async () => data.root
}))
vi.setConfig(scaledBudget({ testTimeout: 60_000, hookTimeout: 30_000 }))

const SECRET = `secret-${process.pid}-${Date.now()}`
/** 모델이 부르는 도구와 그 인자 */
const TOOLS = {
  wiki: [managedMcpAlias('builtin', 'wiki') + '_confluence_search', { text: '찾을 말' }],
  jira: [managedMcpAlias('builtin', 'jira') + '_jira_getIssue', { issueKey: 'QA-288' }],
  mail: [managedMcpAlias('builtin', 'mail') + '_mail_search', { query: '찾을 말' }],
  later: [managedMcpAlias('builtin', 'later') + '_jira_getIssue', { issueKey: 'QA-289' }],
  mine: [managedMcpAlias('user', 'mine') + '_ping', {}],
  site: [managedMcpAlias('user', 'site') + '_lookup', {}]
} as const
type Tool = keyof typeof TOOLS
const calling =
  (...tools: Tool[]): Script =>
  (chat) =>
    lastRole(chat) === 'tool'
      ? '끝'
      : { tools: tools.map((tool) => ({ name: TOOLS[tool][0], args: TOOLS[tool][1] })) }

interface Deployed {
  managed: ReturnType<typeof createManagedMcp>
  login: Record<string, 'valid' | 'none'>
  /** 지금까지 불린 것. 메일은 보관한 것에서 찾으므로 서비스를 부르지 않는다. */
  calls(): string[]
}
/** 데이터 호스트가 에이전트 호스트에 넘기는 그대로 앱의 MCP를 붙인다. */
async function deploy(at: CatalogWorld, version: string): Promise<Deployed> {
  data.root = at.root
  const called: string[] = []
  const login: Deployed['login'] = { later: 'none' }
  const service = (authId: string, origin: string, body: unknown): PluginAuth => ({
    authId,
    origin,
    label: authId,
    snapshot: () => ({
      authId,
      status: login[authId] ?? 'valid',
      verified: true,
      credentialRevision: 1
    }),
    request: async () => {
      called.push(authId)
      return {
        ok: true,
        status: 200,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
        finalUrl: origin
      }
    },
    withCredential: vi.fn()
  })
  const issue = (summary: string): object => ({
    id: '288',
    key: 'QA-288',
    fields: { summary, issuetype: { name: 'Task' }, status: { name: 'Open' } }
  })
  const wiki = service('wiki', 'https://wiki.test', {
    results: [{ id: '1', title: '위키 문서', type: 'page', _links: { webui: '/pages/1' } }],
    start: 0,
    limit: 25,
    size: 1,
    totalSize: 1,
    _links: { base: 'https://wiki.test' }
  })
  const jira = service('jira', 'https://jira.test', issue('지라 이슈'))
  const mail = service('mail', 'pop3://mail.test:110', {})
  const later = service('later', 'https://jira.test', issue('나중 이슈'))
  const site = await httpMcp(SECRET, 'lookup')
  onTestFinished(site.close)
  const { command, environment } = at.mcp('mine', { mark: '환경변수' })
  const users: OoMcpConfig = {
    mine: { command: command[0], args: command.slice(1), env: environment as never },
    site: { type: 'http', url: site.url, headers: { Authorization: `Bearer ${SECRET}` } }
  }
  const registry = { add: () => undefined, remove: () => undefined }
  const managed = createManagedMcp(
    { enabledConfig: () => users, resolver: () => () => undefined },
    [
      createPluginBinding({ auth: wiki, server: confluenceTools(wiki), registry }),
      createPluginBinding({ auth: jira, server: jiraTools(jira), registry }),
      createPluginBinding({ auth: mail, server: mailTools(mail, { accountId: 'one' }), registry }),
      createPluginBinding({ auth: later, server: jiraTools(later), registry })
    ]
  )
  onTestFinished(() => managed.mcpBridge.close())
  at.adapter = createOpenCodeAdapter({
    dataDirectory: join(at.root, '앱', 'opencode'),
    preferences: () => ({ instructions: '', executablePath: CLIS[version] }),
    fetchImpl: (input, init) => {
      const { url } = new Request(input, init)
      at.started.add(new URL(url).origin)
      return fetch(url, init)
    },
    managedMcp: {
      snapshot: () => managed.source.snapshot(),
      peek: () => managed.source.peek(),
      acquire: (snapshot) => managed.mcpBridge.acquire(snapshot)
    },
    extensionControl: { global: () => at.choices } as never
  }) as CatalogWorld['adapter']
  return {
    managed,
    login,
    calls: () => [
      ...called,
      ...Array<string>(at.calls('mine')).fill('mine'),
      ...site.calls.map(() => 'site')
    ]
  }
}

describe.skipIf(!versions.length).each(versions.length ? versions : ['없음'])(
  'OpenCode %s에서 앱의 MCP',
  (version) => {
    const world = catalogWorlds(version)

    it('승인한 것만 부르고, 비밀값은 화면과 명령줄에 나오지 않는다', async () => {
      const at = await world()
      const { calls } = await deploy(at, version)
      let decide = (): string | Promise<string> => 'allow_once'
      const c = at.open(await at.folder('프로젝트'), {}, () => decide())
      at.script = calling('wiki', 'jira', 'mail', 'mine', 'site')
      await c.send('모두 불러줘')
      await c.idles(1)
      expect(c.asked).toHaveLength(5)
      expect(calls()).toEqual(['wiki', 'jira', 'mine', 'site'])
      const results = JSON.stringify(at.chats.at(-1)!.messages)
      for (const result of ['위키 문서', '지라 이슈', 'cacheAsOf', 'PONG 환경변수', 'HTTP lookup'])
        expect(results).toContain(result)
      const { items } = (await c.live.nativeResources!())!
      expect(items.map(({ origin, status }) => `${origin} ${status}`)).toEqual(
        Array(5).fill('orcinus-orca connected')
      )
      expect(JSON.stringify([items, await processes()])).not.toContain(SECRET)

      decide = () => 'reject_once'
      await c.send('거부한다')
      await c.idles(2)
      decide = () => new Promise(() => undefined)
      const before = c.asked.length
      await c.send('답하지 않고 멈춘다')
      await until(() => c.asked.length > before, '승인 요청')
      await c.live.interrupt()
      await c.idles(3)
      expect(c.lines.at(-1)).toBe('idle cancelled')
      expect(calls()).toHaveLength(4)
      await c.close()
    })

    it('끄고 켠 것과 나중에 로그인한 것을 그 대화의 다음 질문부터 따른다', async () => {
      const at = await world()
      const { calls, login, managed } = await deploy(at, version)
      const c = at.open(await at.folder('프로젝트'))
      const all = ['wiki', 'jira', 'later', 'mine', 'site'] as const
      at.script = calling(...all)
      const ask = async (text: string, count: number): Promise<{ seen: Tool[]; ran: string[] }> => {
        const before = calls().length
        await c.send(text)
        await c.idles(count)
        const names = toolsOf(at)
        return {
          seen: all.filter((tool) => names.includes(TOOLS[tool][0])),
          ran: calls().slice(before)
        }
      }
      expect((await ask('하나', 1)).seen).toEqual(['wiki', 'jira', 'mine', 'site'])
      Object.assign(at.choices, { 'managed:builtin:jira': false, 'managed:user:site': false })
      expect((await ask('둘', 2)).seen).toEqual(['wiki', 'mine'])
      expect(calls().filter((name) => ['jira', 'site', 'later'].includes(name))).toHaveLength(2)
      Object.assign(at.choices, { 'managed:builtin:jira': true, 'managed:user:site': true })
      login.later = 'valid'
      managed.source.refresh()
      expect((await ask('셋', 3)).seen).toEqual([...all])
      expect(calls()).toContain('later')
      expect(at.started.size).toBe(1)
      await c.close()
    })
  }
)
