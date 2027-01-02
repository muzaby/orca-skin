// 0378 AT-01 — 앱의 지시문이 답변마다 있고 끝나면 남지 않는지, 비정상 종료한 대화를 이어 쓰는지 실제 CLI로 본다
// (보호 시험 · 설계 턴 작성, 구현자 수정 불가).
import { writeFile } from 'node:fs/promises'
import { connect, createServer, type AddressInfo } from 'node:net'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import type { TurnRequest } from '../../src/agent/adapters/common/turn'
import {
  alive,
  delegate,
  isChild,
  isResult,
  lastRole,
  linger,
  pause,
  running,
  shell,
  until,
  using,
  versions,
  worlds,
  type Chat,
  type World
} from './opencode-v2-channel.testfixture'
import { scaledBudget } from '../test-time.mjs'

vi.setConfig(scaledBudget({ testTimeout: 60_000, hookTimeout: 30_000 }))

const parts = (session = ''): Pick<TurnRequest, 'extensions'> => ({
  extensions: { skills: [], systemPromptParts: { shared: 'SHARED-RULE', session } }
})
const RULED = parts('SESSION-RULE')
/** 모델이 받은 글에서 지시문이 유효한지. 서버는 뺀 지시문을 지우지 않고 이제 따르지 말라고 덧붙인다. */
const ruled = ({ messages }: Chat): boolean => {
  const text = JSON.stringify(messages)
  return text.lastIndexOf('SESSION-RULE') > text.lastIndexOf('no longer applies')
}
/** `file`이 생기면 끝나는 명령 */
const waiting = (file: string): string =>
  `node -e "setInterval(() => { if (require('fs').existsSync('${file.replaceAll('\\', '/')}')) process.exit() }, 20)"`
/** 서버가 이 대화에서 할 일이 없어지고, 대화에 지시문이 남지 않는다. */
const settled = async (
  at: World,
  cwd: string,
  extra: Partial<TurnRequest>,
  sessionID: string,
  /** 서버를 다시 띄우기 전에 시작한 작업은 비정상 종료가 남긴 기록이라 없어지지 않는다. */
  since = 0
): Promise<void> => {
  const { client } = await at.server(cwd, extra)
  await until(async () => {
    // 서버는 결과가 답변을 깨운 뒤에 작업을 뺀다. 그래서 작업부터 본다
    const jobs = await client.experimental.job.list({ sessionID, descendants: true })
    if (jobs.some(({ time }) => time.started >= since)) return false
    return !Object.keys(await client.session.active()).length
  }, '서버가 쉰다')
  const { entry } = client.experimental.session.instructions
  await until(async () => !(await entry.list({ sessionID })).length, '지시문을 뺀다')
}
/** `path`로 가는 요청을 `release`까지 붙든다. */
const hold = async (
  at: World,
  path: string
): Promise<{ reached: Promise<void>; release(): void }> => {
  const reached = Promise.withResolvers<void>()
  const released = Promise.withResolvers<void>()
  const direct = at.redirect
  let port = 0
  const gate = createServer((socket) => {
    reached.resolve()
    void released.promise.then(() => {
      const upstream = connect(port, '127.0.0.1')
      for (const side of [socket, upstream]) side.on('error', () => undefined)
      socket.pipe(upstream).pipe(socket)
    })
  })
  await new Promise<void>((done) => gate.listen(0, '127.0.0.1', done))
  at.redirect = (url) => {
    const target = new URL(url)
    if (target.pathname !== path) return direct(url)
    port = Number(target.port)
    target.port = String((gate.address() as AddressInfo).port)
    return target.href
  }
  return {
    reached: reached.promise,
    release: () => {
      at.redirect = direct
      released.resolve()
      gate.close()
    }
  }
}

describe.skipIf(!versions.length).each(versions.length ? versions : ['없음'])(
  'OpenCode %s 앱의 지시문',
  (version) => {
    const start = worlds(version)

    it('질문을 넘기는 사이에 백그라운드 명령이 끝나도 답변마다 있고, 다 끝나면 남지 않는다', async () => {
      const at = await start()
      const cwd = await at.folder('넘기는 사이')
      const file = join(cwd, 'end')
      at.script = (_, turn) =>
        turn === 1 ? { tools: [shell(waiting(file), { background: true })] } : 'ok'
      const c = at.open(cwd, RULED)
      await c.send('첫 질문')
      await c.idles(1)
      const { reached, release } = await hold(at, '/api/config')
      const second = c.send('둘째 질문')
      await reached
      await writeFile(file, '')
      await c.idles(2)
      await pause(300)
      release()
      await second
      await c.idles(3)
      expect(at.chats.map(ruled)).toEqual([true, true, true, true])
      await settled(at, cwd, RULED, c.sessionId)
      await c.close()
    })

    it('하위 작업의 명령이 그 작업보다 늦게 끝나도 답변마다 있고, 다 끝나면 남지 않는다', async () => {
      const at = await start()
      const cwd = await at.folder('늦은 명령')
      const file = join(cwd, 'end')
      at.script = (chat) => {
        if (isResult(chat) || lastRole(chat) === 'tool') return 'ok'
        return { tools: [isChild(chat) ? shell(waiting(file), { background: true }) : delegate] }
      }
      const c = at.open(cwd, RULED)
      await c.send('맡겨줘')
      // 하위 작업이 명령을 시작하고 답변을 마칠 때까지
      await until(() => at.chats.filter(isChild).length === 2)
      await pause(1_000)
      await writeFile(file, '')
      await settled(at, cwd, RULED, c.sessionId)
      expect(at.chats.filter(isChild).length).toBeGreaterThan(2)
      const main = at.chats.filter((chat) => !isChild(chat))
      expect(main.filter(isResult).length).toBeGreaterThan(0)
      expect(main.map(ruled)).toEqual(main.map(() => true))
      await c.close()
    })

    /** 도는 명령이 있는 채로 비정상 종료한다. */
    const crash = async (at: World, by: '서버가' | '앱이', mark: string): Promise<void> => {
      if (by === '앱이') {
        // 앱이 죽으면 서버의 표준 입력만 닫힌다
        await at.servers.close()
        return void (await until(async () => !(await alive(mark))))
      }
      for (const pid of at.pids) process.kill(pid, 'SIGKILL')
      // 강제로 끝난 서버의 명령은 남는다. 시험이 치운다
      for (const pid of await running(mark)) {
        try {
          process.kill(pid)
        } catch {
          // 그 사이에 스스로 끝났다
        }
      }
    }
    const lifecycle = (lines: string[]): string[] =>
      lines.filter((line) => /^(user|running|idle)/.test(line))

    it.each([
      ['서버가', '명령'],
      ['서버가', '하위 작업'],
      ['앱이', '명령'],
      ['앱이', '하위 작업']
    ] as const)(
      '%s 비정상 종료할 때 백그라운드에서 %s이 돌던 대화도 새 질문에만 답하고 다시 실행하지 않는다',
      async (by, work) => {
        const at = await start()
        const mark = `oo-mark-${Date.now()}`
        const cwd = await at.folder('비정상')
        const long = shell(linger(mark), { background: work === '명령' })
        at.script = (chat) => {
          if (isResult(chat) || lastRole(chat) === 'tool') return 'ok'
          return { tools: [work === '명령' || isChild(chat) ? long : delegate] }
        }
        const c = at.open(cwd, RULED)
        await c.send('첫 질문')
        await c.idles(1)
        await until(() => alive(mark))
        await crash(at, by, mark)
        await c.ended
        // 앱도 다시 켠다
        const since = Date.now()
        const next = await start({ home: at.home })
        next.script = () => 'fresh'
        const again = next.open(cwd, { ...RULED, sessionId: c.sessionId })
        await again.send('새 질문')
        await again.idles(1)
        await settled(next, cwd, RULED, c.sessionId, since)
        expect(lifecycle(again.lines)).toEqual(['user 새 질문', 'running', 'idle end_turn'])
        expect(next.chats.map(ruled)).toEqual([true])
        expect(await running(mark)).toEqual([])
        await again.close()
      }
    )

    it('비정상 종료한 대화를 지시문 없이 이어 쓰면 그때의 지시문을 쓰지도 남기지도 않는다', async () => {
      const at = await start()
      const mark = `oo-mark-${Date.now()}`
      const cwd = await at.folder('비정상')
      at.script = using([shell(linger(mark))])
      const c = at.open(cwd, RULED)
      await c.send('첫 질문')
      await until(() => alive(mark))
      await crash(at, '서버가', mark)
      await c.ended
      at.chats.length = 0
      at.script = () => 'fresh'
      const again = at.open(cwd, { ...parts(), sessionId: c.sessionId })
      await again.send('새 질문')
      await again.idles(1)
      expect(at.chats.map(ruled)).toEqual([false])
      await settled(at, cwd, parts(), c.sessionId)
      await again.close()
    })
  }
)
