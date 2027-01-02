// 0371 AT-03 — OpenCode 2.x 채널의 하위 작업과 백그라운드 명령을 실제 CLI로 본다(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
import { describe, expect, it, vi } from 'vitest'
import {
  alive,
  delegate,
  isChild,
  isResult,
  lastRole,
  lastText,
  linger,
  pause,
  processes,
  running,
  shell,
  until,
  using,
  versions,
  worlds,
  type Script
} from './opencode-v2-channel.testfixture'
import { scaledBudget, scaleMs } from '../test-time.mjs'

vi.setConfig(scaledBudget({ testTimeout: 60_000, hookTimeout: 30_000 }))
/** 하위 작업에 명령 하나를 맡기는 모델 */
const handOver =
  (command: string): Script =>
  (chat, turn) =>
    using([isChild(chat) ? shell(command) : delegate])(chat, turn)

describe.skipIf(!versions.length).each(versions.length ? versions : ['없음'])(
  'OpenCode %s 하위 작업',
  (version) => {
    const start = worlds(version)

    it('하위 작업이 명령을 실행하는 중에 대화를 끝내면 남는 것이 없고, 다음에 켠 OpenCode도 이어 하지 않는다', async () => {
      const at = await start()
      const mark = `oo-mark-${Date.now()}`
      const cwd = await at.folder('하위')
      const c = at.open(cwd)
      at.script = handOver(linger(mark))
      await c.send('맡겨줘')
      await c.idles(1)
      await until(() => alive(mark))
      const { client } = await at.server(cwd)
      await c.close()
      expect(await running(mark)).toEqual([])
      expect(await client.session.active()).toEqual({})
      expect(await client.experimental.job.list({})).toEqual([])
      expect(c.lines.filter((line) => line.startsWith('idle'))).toHaveLength(1)
      await at.adapter.close()
      at.chats.length = 0
      const next = await start({ home: at.home })
      const terminal = await next.server(cwd)
      await (await terminal.folders.acquire(cwd)).ready()
      await pause(500)
      expect(await terminal.client.session.active()).toEqual({})
      expect(at.chats).toHaveLength(0)
      expect(next.chats).toHaveLength(0)
    })

    it('하위 작업 하나를 멈추면 그것이 시작한 명령까지 없어지고, 다른 하위 작업은 계속 돈다', async () => {
      const at = await start()
      const c = at.open(await at.folder('하나만'))
      const mark = `oo-mark-${Date.now()}`
      const command = (name: string, extra?: object): ReturnType<typeof shell> =>
        shell(linger(`${mark}-${name}`), extra)
      const task = (name: string): typeof delegate => ({
        ...delegate,
        args: { ...delegate.args, description: name, prompt: name }
      })
      let results = 0
      at.script = (chat) => {
        const used = lastRole(chat) === 'tool'
        if (isChild(chat) && JSON.stringify(chat.messages).includes('TASK-TWO'))
          return { tools: [command('two')] }
        if (isChild(chat))
          return { tools: [used ? command('front') : command('back', { background: true })] }
        if (isResult(chat)) return `got ${++results}`
        return used ? 'started' : { tools: [task('TASK-ONE'), task('TASK-TWO')] }
      }
      const left = async (): Promise<string[]> => {
        const all = await processes()
        const names = ['back', 'front', 'two']
        return names.filter((name) => all.some((it) => it.command.includes(`${mark}-${name}`)))
      }
      await c.send('맡겨줘')
      await until(async () => (await left()).length === 3)
      await c.idles(1)
      const { sessionId, capabilities } = c.child('TASK-ONE')
      expect(capabilities).toEqual({ cancel: {} })
      const calls = at.chats.filter(isChild).length
      await c.live.acp.cancel({ sessionId })
      expect(await left()).toEqual(['two'])
      // 모델은 멈췄다는 결과를 받고 한 번 답한다
      await c.idles(2)
      await pause(300)
      const shown = c.lines.filter((line) => /^(user|message|idle) /.test(line))
      expect(shown).toEqual([
        'user 맡겨줘',
        'message started',
        'idle end_turn',
        expect.stringMatching(/^user <background-result .*state="cancelled"/),
        'message got 1',
        'idle end_turn'
      ])
      expect(at.chats.filter(isChild)).toHaveLength(calls)
      expect(c.child('TASK-ONE').capabilities).toBeNull()
      expect(c.child('TASK-TWO').capabilities).toEqual({ cancel: {} })
      await c.close()
      expect(await left()).toEqual([])
    })

    it('앱을 끄면 셸이 기다리는 3초 안에 하위 작업의 명령과 서버가 모두 없어진다', async () => {
      const at = await start()
      const mark = `oo-mark-${Date.now()}`
      const c = at.open(await at.folder('끄기'))
      at.script = handOver(linger(mark))
      await c.send('맡겨줘')
      await until(() => alive(mark))
      const started = Date.now()
      await at.adapter.close()
      const took = Date.now() - started
      expect(await running(mark)).toEqual([])
      expect(took).toBeLessThan(scaleMs(2_800))
      for (const pid of at.pids) expect(() => process.kill(pid, 0)).toThrow()
    })

    it('하위 작업과 백그라운드 명령의 결과가 오면 스스로 답하고, 실패한 작업의 원문은 내보내지 않는다', async () => {
      const at = await start()
      const c = at.open(await at.folder('백그라운드'))
      let results = 0
      at.script = (chat) => {
        const last = lastText(chat)
        if (isChild(chat)) return { status: 401, body: { error: { message: 'secret-body' } } }
        if (isResult(chat)) return `got ${++results}`
        if (lastRole(chat) === 'tool') return 'started'
        return {
          tools: [last.includes('맡겨') ? delegate : shell('echo out-line', { background: true })]
        }
      }
      // 결과는 답변이 도는 중에 오면 그 답변에 들어가고, 끝난 뒤에 오면 새 답변을 시작한다
      for (const [n, text] of ['맡겨줘', '백그라운드로'].entries()) {
        await c.send(text)
        await c.seen(`message got ${n + 1}`)
        await until(() => c.lines.at(-1) === 'idle end_turn')
      }
      expect(c.lines.filter((line) => line.startsWith('message'))).toEqual([
        'message started',
        'message got 1',
        'message started',
        'message got 2'
      ])
      expect(JSON.stringify(c.updates)).not.toContain('secret-body')
      // 도는 동안에는 목록에 있고 끝나면 비워진다
      const lists = c.updates.flatMap(({ update }) => {
        const { background } = update as { background?: unknown[] }
        return background ? [background.length] : []
      })
      expect(lists).toContain(1)
      expect(lists.at(-1)).toBe(0)
      await c.close()
    })
  }
)
