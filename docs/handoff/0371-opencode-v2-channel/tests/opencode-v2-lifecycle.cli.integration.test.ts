// 0371 AT-03 — OpenCode 2.x 채널의 중단 · 끝내기 · 끊김을 실제 CLI로 본다(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
import { afterEach, describe, expect, it, vi } from 'vitest'
import { acpPromptUnsent } from '../../src/agent/adapters/common/acp-port'
import {
  delegate,
  isChild,
  isResult,
  lastRole,
  lastText,
  linger,
  pause,
  relay,
  running,
  shell,
  until,
  using,
  versions,
  world,
  type Script,
  type World
} from './opencode-v2-channel.testfixture'
import { scaledBudget, scaleMs } from '../test-time.mjs'

vi.setConfig(scaledBudget({ testTimeout: 60_000, hookTimeout: 30_000 }))
const alive = async (mark: string): Promise<boolean> => (await running(mark)).length > 0
/** 하위 작업에 명령 하나를 맡기는 모델 */
const handOver =
  (command: string): Script =>
  (chat, turn) =>
    using([isChild(chat) ? shell(command) : delegate])(chat, turn)
const lifecycle = (lines: string[]): string[] =>
  lines.filter((line) => /^(user|running|idle)/.test(line))

describe.skipIf(!versions.length).each(versions.length ? versions : ['없음'])(
  'OpenCode %s 중단과 끝내기',
  (version) => {
    const worlds: World[] = []
    const start = async (options?: Parameters<typeof world>[1]): Promise<World> => {
      const at = await world(version, options)
      worlds.push(at)
      return at
    }
    afterEach(async () => {
      for (const at of worlds.splice(0).reverse()) await at.dispose()
    })

    it('언제 멈춰도 남는 답변이 없고, 답하지 않은 질문은 돌려준다', async () => {
      const at = await start()
      const cwd = await at.folder('멈춤')
      const c = at.open(cwd)
      at.script = (chat) =>
        lastText(chat).includes('질문') ? { text: 'answer', hold: pause(1_000) } : 'ok'
      await c.send('처음')
      await c.idles(1)
      const { client } = await at.server(cwd)
      const outcomes = new Set<string>()
      for (let i = 0; i < 24; i++) {
        at.chats.length = 0
        const before = c.lines.length
        const sent = c.send(`질문${i}`).then(
          () => '답변',
          (error) => acpPromptUnsent(error) ?? String(error)
        )
        await pause(i * 2)
        const stopping = c.live.interrupt()
        // 홀수 번에는 멈추기를 기다리지 않고 바로 보낸다
        const hurried = i % 2 ? c.send(`다음${i}`) : undefined
        await stopping
        const outcome = await sent
        outcomes.add(outcome)
        if (!hurried) {
          expect(await client.session.active()).toEqual({})
          expect(await client.session.inbox.list({ sessionID: c.sessionId })).toEqual([])
        }
        await (hurried ?? c.send(`다음${i}`))
        await until(() => c.lines.at(-1) === 'idle end_turn')
        expect(lifecycle(c.lines.slice(before))).toEqual([
          ...(outcome === 'retry' ? [] : [`user 질문${i}`, 'running', 'idle cancelled']),
          `user 다음${i}`,
          'running',
          'idle end_turn'
        ])
        expect(at.chats.filter((chat) => lastText(chat).includes(`다음${i}`))).toHaveLength(1)
      }
      expect([...outcomes].sort()).toEqual(['retry', '답변'])
      await c.close()
    })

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

    it('비정상 종료한 대화에 질문을 보내면 그 질문에만 답한다', async () => {
      const at = await start()
      const mark = `oo-mark-${Date.now()}`
      const cwd = await at.folder('비정상')
      const c = at.open(cwd)
      at.script = using([shell(linger(mark))])
      await c.send('명령')
      await until(() => alive(mark))
      const waiting = c.send('남은 질문').catch((error) => error)
      await until(
        async () =>
          (await (await at.server(cwd)).client.session.inbox.list({ sessionID: c.sessionId }))
            .length
      )
      process.kill(at.pids[0], 'SIGKILL')
      // 강제로 끝난 서버의 명령은 남는다. 시험이 치운다
      for (const pid of await running(mark)) process.kill(pid)
      await c.ended
      expect(c.lines.at(-1)).toBe('idle error')
      expect(acpPromptUnsent(await waiting)).toBe('failed')
      at.chats.length = 0
      at.script = () => 'fresh'
      const again = at.open(cwd, { sessionId: c.sessionId })
      await again.send('새 질문')
      await again.idles(1)
      await pause(300)
      expect(lifecycle(again.lines)).toEqual(['user 새 질문', 'running', 'idle end_turn'])
      expect(at.chats).toHaveLength(1)
      expect(lastText(at.chats[0])).toContain('새 질문')
      await again.close()
    })

    it('앱이 비정상 종료해 서버가 스스로 끝난 대화도 새 질문에만 답하고 명령을 다시 실행하지 않는다', async () => {
      const at = await start()
      const mark = `oo-mark-${Date.now()}`
      const cwd = await at.folder('앱 비정상')
      const c = at.open(cwd)
      at.script = using([shell(linger(mark))])
      await c.send('명령')
      await until(() => alive(mark))
      // 앱이 죽으면 서버의 표준 입력만 닫힌다
      await at.servers.close()
      await c.ended
      await until(async () => !(await alive(mark)))
      const next = await start({ home: at.home })
      next.script = (chat) => (lastText(chat).includes('새 질문') ? 'fresh' : at.script(chat, 0))
      const again = next.open(cwd, { sessionId: c.sessionId })
      await again.send('새 질문')
      await again.idles(1)
      await pause(300)
      expect(lifecycle(again.lines)).toEqual(['user 새 질문', 'running', 'idle end_turn'])
      expect(again.asked).toEqual([])
      expect(await running(mark)).toEqual([])
      await again.close()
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

    it('이벤트 연결이 끊긴 사이의 글과 승인 요청과 끝을 이어서 보인다', async () => {
      const at = await start()
      const line = await relay()
      at.redirect = line.redirect
      const cwd = await at.folder('끊김')
      const c = at.open(cwd)
      const held = Promise.withResolvers<void>()
      at.script = (chat) =>
        lastRole(chat) === 'tool'
          ? 'after the tool'
          : { text: 'before the cut', hold: held.promise, tools: [shell('echo hi')] }
      await c.send('해줘')
      await c.seen(/^text before/)
      line.cut()
      held.resolve()
      const { client } = await at.server(cwd)
      await until(async () => (await client.permission.list({ sessionID: c.sessionId })).length)
      expect(c.asked).toHaveLength(0)
      line.mend()
      await c.idles(1)
      expect(c.asked).toHaveLength(1)
      expect(c.lines.filter((l) => /^(message|tool|idle)/.test(l))).toEqual([
        'message before the cut',
        'tool Bash in_progress',
        'tool  completed',
        'message after the tool',
        'idle end_turn'
      ])
      // 답변이 끝난 것도 놓칠 수 있다
      at.script = () => ({ text: 'quick', hold: pause(150) })
      await c.send('또')
      line.cut()
      await until(async () => !Object.keys(await client.session.active()).length)
      await pause(100)
      line.mend()
      await c.idles(2)
      expect(c.lines.slice(-2)).toEqual(['message quick', 'idle end_turn'])
      await c.close()
      line.close()
    })
  }
)
