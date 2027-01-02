// 0377 ST-01 — 설치본과 같은 번들에서 멈추고 껐다 켠다(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { backgroundPending } from '../../src/shared/background-task'
import { scaledBudget } from '../test-time.mjs'
import {
  alive,
  isResult,
  lastRole,
  lastText,
  linger,
  shell,
  until,
  using,
  versions
} from './opencode-v2-channel.testfixture'
import { apps, conversation, lines, writing } from './opencode-v2-hosts.testfixture'

vi.setConfig(scaledBudget({ testTimeout: 60_000, hookTimeout: 30_000 }))

/** 프로젝트에 `go`가 생기면 끝나는 명령 */
const WAITS = `node -e "const t=setInterval(()=>require('fs').existsSync('go')&&clearInterval(t),50)"`

describe.skipIf(!versions.length).each(versions.length ? versions : ['없음'])(
  'OpenCode %s로 켠 앱의 멈춤',
  (version) => {
    const open = apps(version)

    it('답변 중에 보낸 질문을 지금 보내면 답변을 멈추고 이어서 답한다', async () => {
      const app = await open()
      const hold = Promise.withResolvers<void>()
      app.at.script = (chat) =>
        lastText(chat) === '"하나"' ? { text: '쓰던 답', hold: hold.promise } : '나중 답'
      const first = app.ask('하나')
      await until(() => writing(app), '답변이 보이기 시작')
      await app.ask('둘')
      await app.call('chatSteerSendNow', { sessionId: app.sessionId })
      await first
      await until(() => lines(app.shown()).at(-1) === 'assistant 나중 답', '둘째 답변')
      hold.resolve()
      expect(await conversation(app)).toEqual([
        'user 하나',
        'assistant 쓰던 답',
        'user 둘',
        'assistant 나중 답'
      ])
    })

    it('답변을 멈추거나 MCP를 더해도 백그라운드 명령은 계속 돌고, 끝나면 그 결과에 답한다', async () => {
      const app = await open()
      const hold = Promise.withResolvers<void>()
      app.at.script = (chat) => {
        if (isResult(chat)) return '끝난 것을 봤다'
        if (lastRole(chat) === 'tool') return { text: '쓰던 답', hold: hold.promise }
        if (lastText(chat) === '"둘"') return '둘째 답'
        return { tools: [shell(WAITS, { background: true })] }
      }
      const first = app.ask('하나')
      await until(() => writing(app), '답변이 보이기 시작')
      // 앱은 기록을 저장한 뒤에야 명령이 도는 것을 안다. 그 전에 멈추면 대화까지 끝낸다(INDEX 후보 0367 ②)
      await until(
        async () =>
          backgroundPending(await app.call('chatBackgroundState', { sessionId: app.sessionId })),
        '앱이 도는 명령을 앎'
      )
      await app.call('chatCancel', { sessionId: app.sessionId })
      hold.resolve()
      const [command, ...args] = app.at.mcp('notes').command
      await app.call('mcpAdd', { name: 'notes', transport: 'stdio', command, args })
      await app.ask('둘')
      await until(() => lines(app.shown()).at(-1)?.endsWith('둘째 답'), '둘째 답변')
      writeFileSync(join(app.cwd, 'go'), '')
      await until(() => lines(app.shown()).at(-1)?.endsWith('끝난 것을 봤다'), '결과에 답함')
      await first
      expect(await conversation(app)).toEqual([
        'user 하나',
        'assistant tool_call tool_result',
        'assistant 쓰던 답',
        'user 둘',
        'assistant 둘째 답',
        expect.stringMatching(/^user <background-result .*state="completed"/),
        'assistant 끝난 것을 봤다'
      ])
    })

    it('껐다 켜도 이어서 묻고, 명령이 도는 중에 꺼도 남는 것이 없다', async () => {
      const app = await open()
      await app.ask('하나')
      await app.quit()
      await app.start()
      await app.ask('둘')
      expect(
        app.at.chats
          .at(-1)!
          .messages.map(({ role }) => role)
          .slice(1)
      ).toEqual(['user', 'assistant', 'user'])
      expect(lines(await app.reopened())).toEqual([
        'user 하나',
        'assistant ok',
        'user 둘',
        'assistant ok'
      ])
      const mark = `left-${version}-${process.pid}`
      app.at.script = using([shell(linger(mark))])
      void app.ask('셋')
      await until(() => alive(mark), '명령이 돎')
      await app.quit()
      expect(await alive(mark)).toBe(false)
    })
  }
)
