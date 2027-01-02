// 0371 AT-03 — OpenCode 2.x 채널의 중단 · 비정상 종료 · 끊김을 실제 CLI로 본다(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
import { describe, expect, it, vi } from 'vitest'
import { acpPromptUnsent } from '../../src/agent/adapters/common/acp-port'
import {
  alive,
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
  worlds
} from './opencode-v2-channel.testfixture'
import { scaledBudget } from '../test-time.mjs'

vi.setConfig(scaledBudget({ testTimeout: 60_000, hookTimeout: 30_000 }))
const lifecycle = (lines: string[]): string[] =>
  lines.filter((line) => /^(user|running|idle)/.test(line))

describe.skipIf(!versions.length).each(versions.length ? versions : ['없음'])(
  'OpenCode %s 중단과 끊김',
  (version) => {
    const start = worlds(version)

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
      for (const pid of await running(mark)) {
        try {
          process.kill(pid)
        } catch {
          // 그 사이에 스스로 끝났다
        }
      }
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
