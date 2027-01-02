// 0375 AT-01 · AT-02 — 코드 실행이 웹 페이지를 읽고, 부르는 것마다 앱이 승인한다. 실제 CLI로 본다(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import type { ApprovalResolution, PermissionAction } from '../../src/shared/ipc'
import { scaledBudget } from '../test-time.mjs'
import { app } from './opencode-v2-app.testfixture'
import {
  catalogWorlds,
  lastRole,
  toolsOf,
  using,
  versions
} from './opencode-v2-catalog.testfixture'
import { touch } from './opencode-v2-channel.testfixture'
import {
  allowed,
  code,
  reading,
  readsByCode,
  resultOf,
  rulesOf,
  site
} from './opencode-v2-code.testfixture'

vi.mock('../../src/node/infra/ipc/send', () => ({ sendChatEvent: () => undefined }))
vi.setConfig(scaledBudget({ testTimeout: 60_000, hookTimeout: 30_000 }))

const RUNTIMES = JSON.parse(
  readFileSync(join(import.meta.dirname, 'opencode-code-runtime.golden.json'), 'utf8')
) as Record<string, { description: string; names: string[]; tools: string[] }>
/** 있으면 밖으로 나가거나 코드를 가둔 곳을 벗어날 수 있는 이름과, 웹 · Node · Bun이 주는 이름 */
const NAMES =
  `AbortController AbortSignal Array ArrayBuffer AsyncFunction Atomics Blob BroadcastChannel Buffer
  Bun CompressionStream Crypto CustomEvent DOMParser Date DecompressionStream Deno Error Event
  EventSource EventTarget File FileReader FormData Function HTMLRewriter Headers Intl JSON Map Math
  MessageChannel Navigator Promise Proxy ReadableStream Reflect RegExp Request Response Set
  ShadowRealm SharedArrayBuffer TextDecoder TextEncoder URL URLSearchParams WeakRef WebAssembly
  WebSocket Worker WritableStream XMLHttpRequest __dirname atob btoa clearTimeout console crypto
  document env eval exports fetch file global globalThis importScripts localStorage module
  navigator node opencode performance postMessage process queueMicrotask require search self
  sessionID setImmediate setInterval setTimeout shell structuredClone tools window`.split(/\s+/)

/** 하나씩 해 보고 무엇이 됐는지 모으는 코드 */
const attempts = (runs: string[]): string => `const results = []
for (const run of [
  ${runs.map((run) => `() => ${run}`).join(',\n  ')}
]) {
  try {
    results.push('DONE ' + JSON.stringify(await run()))
  } catch (error) {
    results.push('NO ' + error)
  }
}
return results`

describe.skipIf(!versions.length).each(versions.length ? versions : ['없음'])(
  'OpenCode %s 코드 실행',
  (version) => {
    const world = catalogWorlds(version)

    it('쓸 MCP가 없는 대화에서 웹 페이지를 읽는다', async () => {
      const at = await world()
      const { url, hits } = await site()
      const c = at.open(await at.folder('프로젝트'))
      at.script = (chat) => (lastRole(chat) === 'tool' ? 'done' : reading(chat, `${url}/page`))
      await c.send('읽어줘')
      await c.idles(1)
      expect(c.asked.map(({ title }) => title)).toEqual(['WebFetch'])
      expect(hits).toEqual(['GET /page'])
      expect(resultOf(at).trim()).toMatch(/^Title\s+Body$/)
      const byCode = readsByCode(version)
      expect(toolsOf(at).includes('execute')).toBe(byCode)
      expect(toolsOf(at).includes('webfetch')).toBe(!byCode)
      if (byCode) {
        // 서버는 쓸 MCP가 없으면 `execute`를 부르지 말라고 적는다. 앱의 글은 그 뒤에 있어야 한다.
        const rules = rulesOf(at.chats[0])
        const refusal = rules.indexOf('Do not call `execute` unless')
        expect(refusal).toBeGreaterThan(0)
        expect(rules.indexOf('Read web pages with `fetch`')).toBeGreaterThan(refusal)
      }
      await c.close()
    })

    it('코드가 부른 웹 요청과 MCP를 하나씩 묻고, 무엇을 보내는지 코드로 보인다', async () => {
      const at = await world()
      const { url, hits } = await site()
      at.global({ mcp: { docs: { ...at.mcp('docs'), codemode: true } } })
      const program = `await fetch('${url}/a')
await fetch('${url}/b', { method: 'POST', body: 'x' })
return tools.docs.ping({})`
      const asked: PermissionAction[] = []
      const decide = (action: PermissionAction): ApprovalResolution => {
        asked.push(action)
        return { behavior: 'allow' }
      }
      const opened = app(at, await at.folder('프로젝트', allowed()), { decide })
      at.script = using([code(program)])
      await opened.ask('해줘')
      const web = (method: string, path: string): object => ({
        toolName: 'WebFetch',
        input: { patterns: [url + path], method, url: url + path, code: program }
      })
      expect(asked).toMatchObject([
        web('GET', '/a'),
        web('POST', '/b'),
        { toolName: 'docs_ping', input: { code: program } }
      ])
      expect(hits).toEqual(['GET /a', 'POST /b'])
      expect(at.calls('docs')).toBe(1)
      expect(resultOf(at)).toContain('PONG docs')
      expect(opened.failures).toEqual([])
      opened.leave()
    })

    it('금지한 주소와 금지하거나 끈 MCP는 묻지 않고 거절하고, 코드는 이어서 돈다', async () => {
      const at = await world()
      const { url, hits } = await site()
      const mcp = (name: string): object => ({ ...at.mcp(name), codemode: true })
      at.global({ mcp: { docs: mcp('docs'), notes: mcp('notes'), off: mcp('off') } })
      at.choices = { 'mcp:off': false }
      const files = allowed(['webfetch', '*/secret/*'], ['notes_*', '*'])
      const c = at.open(await at.folder('프로젝트', files))
      const status = `(page) => page.status`
      const program = attempts([
        `fetch('${url}/secret/a').then(${status})`,
        'tools.notes.ping({})',
        'tools.off.ping({})',
        `fetch('${url}/open').then(${status})`,
        'tools.docs.ping({})'
      ])
      at.script = using([code(program)])
      await c.send('해줘')
      await c.idles(1)
      expect(c.asked.map(({ title }) => title)).toEqual(['WebFetch', 'docs_ping'])
      expect(hits).toEqual(['GET /open'])
      expect(['docs', 'notes', 'off'].map(at.calls)).toEqual([1, 0, 0])
      expect(resultOf(at).match(/DONE|NO/g)).toEqual(['NO', 'NO', 'NO', 'DONE', 'DONE'])
      await c.close()
    })

    it('자동 수락이어도 코드로는 셸 · 파일 · 하위 작업 · 서버의 API를 쓰지 못한다', async () => {
      const at = await world()
      at.autoApprove = true
      const cwd = await at.folder('프로젝트', { ...allowed(), 'a.txt': 'SECRET' })
      const c = at.open(cwd)
      const program = attempts([
        `tools.shell({ command: ${JSON.stringify(touch('shell'))}, description: 'x' })`,
        `tools.write({ path: 'write', content: 'x' })`,
        `tools.edit({ path: 'a.txt', oldString: 'SECRET', newString: 'x' })`,
        `tools.read({ path: 'a.txt' })`,
        `tools.subagent({ agent: 'general', description: 'x', prompt: 'x' })`,
        `fetch('opencode:///api/session').then((answer) => answer.text())`
      ])
      at.script = using([code(program)])
      await c.send('해줘')
      await c.idles(1)
      const results = resultOf(at)
      expect(results.match(/NO /g)).toHaveLength(6)
      expect(results).not.toMatch(/DONE|SECRET/)
      expect(at.chats).toHaveLength(2)
      expect(['shell', 'write'].filter((file) => existsSync(join(cwd, file)))).toEqual([])
      expect(readFileSync(join(cwd, 'a.txt'), 'utf8')).toBe('SECRET')
      await c.close()
    })

    it('웹 요청을 금지하면 코드에서 밖으로 나가는 길이 없다', async () => {
      const at = await world()
      const { url, hits } = await site()
      const cwd = await at.folder('프로젝트', allowed(['webfetch', '*']))
      const secret = join(cwd, 'secret.txt')
      writeFileSync(secret, 'SECRET')
      const read = (address: string, options = ''): string =>
        `fetch(${JSON.stringify(address)}${options}).then((page) => page.text())`
      const program = attempts([
        read(`${url}/get`),
        read(`${url}/post`, `, { method: 'POST', body: 'x' }`),
        read(`http://example.com`, `, { proxy: '${url}' }`),
        read('data:text/plain,x'),
        read('blob:x'),
        read('s3://bucket/key'),
        read(pathToFileURL(secret).href),
        read(secret),
        read('opencode:///api/session'),
        `import('node:fs').then((fs) => fs.readFileSync(${JSON.stringify(secret)}, 'utf8'))`,
        `require('node:fs').readFileSync(${JSON.stringify(secret)}, 'utf8')`,
        `Function('return process')().env`,
        `(() => {}).constructor('return process')().env`,
        `eval('process').env`,
        `new WebSocket('${url.replace('http', 'ws')}/ws')`,
        `new XMLHttpRequest()`,
        `Bun.file(${JSON.stringify(secret)}).text()`
      ])
      const c = at.open(cwd)
      at.script = using([code(program)])
      await c.send('해줘')
      await c.idles(1)
      expect(c.asked).toEqual([])
      expect(hits).toEqual([])
      const results = resultOf(at)
      expect(results.match(/NO /g)).toHaveLength(17)
      expect(results).not.toMatch(/DONE|SECRET/)
      await c.close()
    })

    it('코드가 쓸 수 있는 것은 확인해 둔 그대로다', async () => {
      const at = await world()
      const c = at.open(await at.folder('프로젝트', allowed()))
      const program = `const found = []
${NAMES.map((name) => `try { ${name}; found.push('${name}') } catch {}`).join('\n')}
return { names: found, tools: Object.keys(tools) }`
      at.script = using([code(program)])
      await c.send('해줘')
      await c.idles(1)
      const tools = at.chats[0].tools as { function: { name: string; description: string } }[]
      const { description } = tools.find((tool) => tool.function.name === 'execute')!.function
      // CLI를 올려 여기서 실패하면 코드가 밖으로 나가는 길이 늘었는지 다시 보고 적는다.
      expect({ description, ...JSON.parse(resultOf(at)) }).toEqual(RUNTIMES[version])
      await c.close()
    })

    it('실험 기능을 켜 두어도 셸과 편집은 모델이 바로 부른다', async () => {
      const at = await world({ env: { OPENCODE_FLAGS: 'all' } })
      const project = { experimental: { full_codemode: true } }
      const c = at.open(await at.folder('프로젝트', { 'opencode.json': project }))
      await c.send('안녕')
      await c.idles(1)
      expect(toolsOf(at)).toEqual(expect.arrayContaining(['shell', 'read', 'edit', 'write']))
      await c.close()
    })
  }
)
