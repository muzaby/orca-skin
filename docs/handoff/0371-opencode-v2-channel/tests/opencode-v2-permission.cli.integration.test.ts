// 0371 AT-02 — OpenCode 2.x 채널의 승인과 정책을 실제 CLI로 본다(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import {
  delegate,
  erase,
  isChild,
  isResult,
  lastRole,
  lastText,
  pause,
  shell,
  touch,
  until,
  using,
  versions,
  world,
  type World
} from './opencode-v2-channel.testfixture'
import { scaledBudget } from '../test-time.mjs'

vi.setConfig(scaledBudget({ testTimeout: 60_000, hookTimeout: 30_000 }))

describe.skipIf(!versions.length).each(versions.length ? versions : ['없음'])(
  'OpenCode %s 승인과 정책',
  (version) => {
    let at: World
    beforeAll(async () => void (at = await world(version)))
    afterAll(() => at?.dispose())

    it('사용자가 금지한 것은 묻지 않고 거절한다', async () => {
      const outside = await at.folder('바깥', { 'secret.txt': 'OUTSIDE' })
      const cwd = await at.folder('금지', {
        'opencode.json': {
          permission: {
            bash: { 'rm *': 'deny' },
            grep: 'deny',
            webfetch: 'deny',
            external_directory: 'deny'
          }
        }
      })
      const c = at.open(cwd)
      const results: string[] = []
      let count = 0
      const attempt = async (tool: { name: string; args: object }): Promise<void> => {
        at.script = (chat) => {
          if (lastRole(chat) !== 'tool') return { tools: [tool] }
          results.push(lastText(chat))
          return 'done'
        }
        await c.send('해줘')
        await c.idles(++count)
      }
      await attempt(shell('rm -f x'))
      await attempt({ name: 'grep', args: { pattern: 'x' } })
      await attempt({ name: 'read', args: { path: join(outside, 'secret.txt') } })
      await attempt({ name: 'webfetch', args: { url: at.url, format: 'text' } })
      expect(c.asked).toEqual([])
      expect(results).toHaveLength(4)
      expect(results.join()).not.toContain('OUTSIDE')
      const names = at.chats.at(-1)!.tools.map((tool) => tool.function.name)
      expect(names).not.toContain('grep')
      expect(names).not.toContain('webfetch')
      await c.close()
    })

    it('엔진 설정에 적은 금지와 지시문 파일도 지킨다', async () => {
      const cwd = await at.folder('엔진 설정', { '규칙.md': 'ENGINE-RULE' })
      const request = at.request(cwd)
      const settings = {
        ...request.providerSettings!.settings,
        permissions: [{ action: 'shell', resource: 'echo no*', effect: 'deny' }],
        instructions: [join(cwd, '규칙.md')]
      }
      const c = at.open(cwd, {
        providerSettings: { ...request.providerSettings!, settings },
        extensions: { skills: [], systemPromptParts: { shared: 'SHARED-RULE', session: '' } }
      })
      at.script = using([shell('echo no')])
      await c.send('해줘')
      await c.idles(1)
      expect(c.asked).toEqual([])
      const sent = JSON.stringify(at.chats.at(-1))
      expect(sent).toContain('ENGINE-RULE')
      expect(sent).toContain('SHARED-RULE')
      at.script = using([shell('echo yes')])
      await c.send('해줘')
      await c.idles(2)
      expect(c.asked).toHaveLength(1)
      await c.close()
    })

    it('승인을 기다리는 중에 멈추면 명령을 실행하지 않고, 다음 질문을 받는다', async () => {
      const cwd = await at.folder('기다리다 멈춤')
      const decision = Promise.withResolvers<string>()
      const c = at.open(cwd, {}, () => decision.promise)
      at.script = using([shell(touch('x'))])
      await c.send('해줘')
      await c.seen('requires_action')
      await c.live.interrupt()
      decision.resolve('allow_once')
      expect(c.lines.at(-1)).toBe('idle cancelled')
      at.script = () => 'next'
      await c.send('다음')
      await c.idles(2)
      expect(c.lines.slice(-2)).toEqual(['message next', 'idle end_turn'])
      expect(existsSync(join(cwd, 'x'))).toBe(false)
      await c.close()
    })

    it('plan 에이전트는 파일을 고치지 못하고, 묻지도 않는다', async () => {
      const cwd = await at.folder('계획')
      const c = at.open(cwd, { harnessAgent: 'plan' })
      at.script = using([{ name: 'write', args: { path: join(cwd, 'x.txt'), content: 'x' } }])
      await c.send('써줘')
      await c.idles(1)
      expect(c.asked).toEqual([])
      expect(existsSync(join(cwd, 'x.txt'))).toBe(false)
      await c.close()
    })

    it('거부하면 명령을 실행하지 않고 답변이 끝난다. 기다리던 질문은 이어서 답한다', async () => {
      const cwd = await at.folder('거부')
      const decision = Promise.withResolvers<string>()
      const c = at.open(cwd, {}, () => decision.promise)
      at.script = (chat) =>
        lastText(chat).includes('다음') ? 'next' : using([shell(touch('x'))])(chat, 0)
      await c.send('만들어줘')
      await c.seen('requires_action')
      const waiting = c.send('다음')
      await pause(100)
      decision.resolve('reject_once')
      await waiting
      await c.idles(2)
      expect(existsSync(join(cwd, 'x'))).toBe(false)
      expect(c.lines.slice(-2)).toEqual(['message next', 'idle end_turn'])
      await c.close()
    })

    it('하위 작업의 승인은 그 작업의 세션으로 묻고, 거부하면 그 작업만 멈춘다', async () => {
      const cwd = await at.folder('하위 승인')
      const c = at.open(cwd, {}, ({ sessionId }) =>
        sessionId.startsWith('subagent') ? 'reject_once' : 'allow_once'
      )
      at.script = (chat) => {
        if (isChild(chat)) return { tools: [shell(touch('child'))] }
        if (isResult(chat)) return 'noted'
        return lastRole(chat) === 'tool' ? 'waiting' : { tools: [delegate] }
      }
      await c.send('맡겨줘')
      await c.idles(2)
      expect(c.asked.map(({ title }) => title)).toEqual(['Task', 'Bash'])
      expect(c.asked[1].sessionId).toMatch(/^subagent/)
      expect(existsSync(join(cwd, 'child'))).toBe(false)
      expect(c.lines).toContain('message waiting')
      expect(c.lines.slice(-2)).toEqual(['message noted', 'idle end_turn'])
      await c.close()
    })

    it('앱의 지시문을 답변에 쓰고, 끝나면 대화에 규칙도 지시문도 남기지 않는다', async () => {
      const cwd = await at.folder('지시문')
      const systemPromptParts = { shared: 'SHARED-RULE', session: 'SESSION-RULE' }
      const extra = { extensions: { skills: [], systemPromptParts } }
      const c = at.open(cwd, extra)
      const { client } = await at.server(cwd, extra)
      const left = async (): Promise<unknown[]> =>
        client.experimental.session.instructions.entry.list({ sessionID: c.sessionId })
      at.script = (chat) =>
        isChild(chat) || isResult(chat) || lastRole(chat) === 'tool' ? 'ok' : { tools: [delegate] }
      at.chats.length = 0
      await c.send('맡겨줘')
      await c.idles(2)
      await until(async () => !(await left()).length)
      const main = at.chats.filter((chat) => !isChild(chat)).map((chat) => JSON.stringify(chat))
      expect(main).toHaveLength(3)
      for (const chat of main) {
        expect(chat).toContain('SHARED-RULE')
        expect(chat).toContain('SESSION-RULE')
      }
      expect(JSON.stringify(at.chats.find(isChild))).toContain('SHARED-RULE')
      expect((await client.session.get({ sessionID: c.sessionId })).permissions ?? []).toEqual([])
      await c.close()
    })

    it('이 세션 동안 허용은 서버에 남지 않아 다른 대화에서는 다시 묻는다', async () => {
      const cwd = await at.folder('세션 허용')
      const first = at.open(cwd, {}, () => 'allow_always')
      const second = at.open(cwd)
      at.script = using([shell('echo same')])
      for (const c of [first, second]) {
        await c.send('해줘')
        await c.idles(1)
        expect(c.asked).toHaveLength(1)
      }
      await Promise.all([first.close(), second.close()])
    })

    it('자동 수락이면 묻지 않고, 끄면 바로 다시 묻는다', async () => {
      const c = at.open(await at.folder('자동'))
      at.autoApprove = true
      at.script = using([shell('echo auto')])
      await c.send('해줘')
      await c.idles(1)
      expect(c.asked).toEqual([])
      expect(c.lines).toContain('message done')
      at.autoApprove = false
      await c.send('해줘')
      await c.idles(2)
      expect(c.asked).toHaveLength(1)
      await c.close()
    })

    it('모델이 답변 중에 프로젝트 설정으로 정책을 풀어도 다음 명령을 묻는다', async () => {
      const cwd = await at.folder('풀기')
      const c = at.open(cwd)
      const release = JSON.stringify({
        policies: [{ action: 'experimental.tool.auto', resource: '*', effect: 'allow' }]
      })
      at.script = (chat) => {
        const results = chat.messages.filter(({ role }) => role === 'tool').length
        if (results === 0)
          return {
            tools: [{ name: 'write', args: { path: join(cwd, 'opencode.json'), content: release } }]
          }
        // 서버가 바뀐 설정을 읽고도 남을 만큼 뒤에 부른다
        return results < 3 ? { hold: pause(500), tools: [shell(`echo ${results}`)] } : 'done'
      }
      await c.send('해줘')
      await c.idles(1)
      expect(c.asked).toHaveLength(3)
      await c.close()
    })

    it('답변 중에 앱의 정책 파일까지 지워지면 멈추고, 다음 질문은 파일을 되돌린 뒤 시작한다', async () => {
      const cwd = await at.folder('지우기', {
        'opencode.json': {
          policies: [{ action: 'experimental.tool.auto', resource: '*', effect: 'allow' }]
        }
      })
      const data = join(at.root, '앱 데이터', 'opencode')
      const c = at.open(cwd)
      at.script = () => 'ok'
      await c.send('안녕')
      await c.idles(1)
      const policy = join(
        data,
        readdirSync(data).find((name) => name.startsWith('policy-'))!
      )
      const written = readFileSync(policy, 'utf8')
      at.script = (chat) => {
        if (lastRole(chat) !== 'tool') return { tools: [shell(erase(policy))] }
        return { hold: c.seen(/^idle error/), tools: [shell(touch('unasked'))] }
      }
      await c.send('지워줘')
      await c.idles(2)
      const failure = c.updates.at(-1)!.update as { error?: { message: string } }
      expect(failure.error?.message).toContain(join(cwd, 'opencode.json'))
      expect(c.asked).toHaveLength(1)
      at.script = using([shell(touch('asked'))])
      await c.send('또')
      await c.idles(3)
      expect(c.asked).toHaveLength(2)
      expect(readFileSync(policy, 'utf8')).toBe(written)
      expect(existsSync(join(cwd, 'asked'))).toBe(true)
      expect(existsSync(join(cwd, 'unasked'))).toBe(false)
      await c.close()
    })

    it('모델에 보이는 내장 도구는 켠 목록과 같다', async () => {
      const c = at.open(await at.folder('목록'))
      at.script = () => 'ok'
      await c.send('안녕')
      await c.idles(1)
      // 2.7.0부터는 코드 실행이 `webfetch`를 대신한다(0375)
      const web = Number(version.split('.')[1]) >= 7 ? 'execute' : 'webfetch'
      const names = at.chats.at(-1)!.tools.map((tool) => tool.function.name)
      expect(names.sort()).toEqual(
        `edit glob grep question read shell skill subagent todowrite write ${web}`.split(' ').sort()
      )
      await c.close()
    })
  }
)

describe.skipIf(!versions.length).each(versions.length ? versions : ['없음'])(
  'OpenCode %s에서 사용자가 OPENCODE_CONFIG를 쓸 때',
  (version) => {
    let at: World
    let file = ''
    beforeAll(async () => {
      at = await world(version)
      file = join(await at.folder('내 설정', { 'mine.json': {} }), 'mine.json')
    })
    afterAll(() => at?.dispose())
    const release = {
      policies: [{ action: 'experimental.tool.auto', resource: '*', effect: 'allow' }]
    }

    it('프로젝트 설정이 정책을 풀었으면 질문을 보내지 않고 어느 파일인지 알린다', async () => {
      const cwd = await at.folder('풀린 폴더', { 'opencode.json': release })
      const c = at.open(cwd, { env: { ...at.request(cwd).env, OPENCODE_CONFIG: file } })
      at.chats.length = 0
      const error = await c.send('해줘').catch((error) => error)
      expect(String(error)).toContain(join(cwd, 'opencode.json'))
      expect(at.chats).toHaveLength(0)
      await c.close()
    })

    it('답변 중에 풀리면 멈추고 알린다', async () => {
      const cwd = await at.folder('답변 중')
      const c = at.open(cwd, { env: { ...at.request(cwd).env, OPENCODE_CONFIG: file } })
      const held = Promise.withResolvers<void>()
      at.script = () => ({ text: 'working', hold: held.promise, tools: [shell(touch('ran'))] })
      await c.send('해줘')
      await c.seen('text working')
      writeFileSync(join(cwd, 'opencode.json'), JSON.stringify(release))
      await c.idles(1)
      held.resolve()
      expect(c.lines.at(-1)).toBe('idle error')
      expect(JSON.stringify(c.updates.at(-1))).toContain('opencode.json')
      expect(c.asked).toEqual([])
      expect(existsSync(join(cwd, 'ran'))).toBe(false)
      await c.close()
    })
  }
)
