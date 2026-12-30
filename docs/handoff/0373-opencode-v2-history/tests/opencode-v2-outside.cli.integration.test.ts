// 0373 AT-03 — 앱 밖에서 더하거나 지운 대화를 다시 연다(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
import { describe, expect, it, vi } from 'vitest'
import type { LoadedMessage } from '../../src/shared/ipc'
import { scaledBudget } from '../test-time.mjs'
import { app, visible, type App } from './opencode-v2-app.testfixture'
import { lastText, versions, worlds, type World } from './opencode-v2-channel.testfixture'

vi.mock('../../src/node/infra/ipc/send', () => ({ sendChatEvent: () => undefined }))
vi.setConfig(scaledBudget({ testTimeout: 60_000, hookTimeout: 30_000 }))

/** 메시지마다 누가 무엇을 썼는지 */
const lines = (messages: LoadedMessage[]): string[] =>
  messages.map(({ role, parts }) => {
    const shown = parts.map((part) => {
      if (part.type === 'text') return part.text
      if (part.type === 'tool_call') return `${part.toolName} ${JSON.stringify(part.args)}`
      if (part.type === 'tool_result') return `→ ${String(part.result).trim()}`
      return part.type === 'compact_boundary' ? `요약 ${part.trigger}` : part.type
    })
    return `${role}: ${shown.join(' | ')}`
  })

describe.skipIf(!versions.length).each(versions.length ? versions : ['없음'])(
  'OpenCode %s 밖에서 바뀐 대화',
  (version) => {
    const world = worlds(version)
    /** 앱에서 한 번 묻고 닫은 대화 */
    const talked = async (at: World, cwd: string): Promise<App> => {
      at.script = () => '사과를 기억했다'
      const opened = app(at, cwd)
      await opened.ask('사과를 기억해')
      opened.leave()
      return opened
    }

    it('터미널에서 더한 것은 뒤에 붙고, 터미널에서 되돌린 것은 보이지 않는다', async () => {
      const at = await world()
      const cwd = await at.folder('프로젝트', {
        '.opencode/commands/greet.md': '---\ndescription: 인사\n---\n$ARGUMENTS에게 인사해',
        '.opencode/skills/helper/SKILL.md': '---\nname: helper\ndescription: 돕기\n---\n도와라'
      })
      const opened = await talked(at, cwd)
      const sessionID = opened.sessionId!
      const mine = ['user: 사과를 기억해', 'assistant: 사과를 기억했다']

      // 터미널은 같은 저장소를 쓰는 다른 서버다
      const terminal = await world({ home: at.home })
      const SUMMARY = '## Objective\n- 사과'
      terminal.script = (chat) =>
        lastText(chat).includes('## Objective') ? SUMMARY : '터미널의 답'
      const { client } = await terminal.server(cwd)
      const { id } = await client.session.prompt({ sessionID, text: '터미널의 질문' })
      await client.session.wait({ sessionID })
      await client.session.command({ sessionID, name: 'greet', text: '밥' })
      await client.session.wait({ sessionID })
      await client.session.skill({ sessionID, id: 'helper' })
      await client.session.wait({ sessionID })
      await client.session.compact({ sessionID })
      await client.session.wait({ sessionID })
      await client.session.shell({ sessionID, command: 'node -e "console.log(7)"' })
      await client.session.wait({ sessionID })
      expect(await opened.reopen()).toBe('ready')
      expect(lines(opened.shown())).toEqual([
        ...mine,
        'user: 터미널의 질문',
        'assistant: 터미널의 답',
        'user: 밥에게 인사해',
        'assistant: 터미널의 답',
        'user: /helper',
        'assistant: 터미널의 답',
        'assistant: 요약 manual',
        'assistant: Bash {"command":"node -e \\"console.log(7)\\""} | → 7'
      ])

      await client.session.revert.stage({ sessionID, messageID: id })
      expect(await opened.reopen()).toBe('ready')
      expect(lines(opened.shown())).toEqual(mine)
      at.script = () => '다시 답했다'
      await opened.ask('다시')
      opened.leave()
      expect(await opened.reopen()).toBe('ready')
      expect(lines(opened.shown())).toEqual([...mine, 'user: 다시', 'assistant: 다시 답했다'])
    })

    it('지워진 대화는 보관한 내용이 남고, 보내면 그 내용을 넣은 새 대화로 이어진다', async () => {
      const at = await world()
      const cwd = await at.folder('프로젝트')
      const opened = await talked(at, cwd)
      const { sessionId } = opened
      const before = visible(opened.shown())
      const { client } = await at.server(cwd)
      const stored = async (): Promise<string[]> =>
        (await client.session.list({})).data.map(({ id }) => id)
      await client.session.remove({ sessionID: sessionId! })
      expect(await opened.reopen()).toBe('missing')
      expect(visible(opened.shown())).toEqual(before)
      // 열기만 해서는 새 대화를 만들지 않는다
      expect(await stored()).toEqual([])

      at.chats.length = 0
      at.script = () => '사과'
      await opened.ask('무엇을 기억했지?')
      expect([opened.blocked, opened.failures, opened.sessionId]).toEqual([
        undefined,
        [],
        sessionId
      ])
      expect(lastText(at.chats[0])).toMatch(/사과를 기억했다.*무엇을 기억했지\?/s)
      const after = visible(opened.shown())
      expect(after.slice(0, 2)).toEqual(before)
      expect(lines(opened.shown()).slice(2)).toEqual(['user: 무엇을 기억했지?', 'assistant: 사과'])
      opened.leave()
      expect(await opened.reopen()).toBe('ready')
      expect(visible(opened.shown())).toEqual(after)

      // 앱을 다시 켜도 만든 대화 하나를 이어 쓴다
      await at.adapter.close()
      const again = await world({ home: at.home })
      again.script = () => '또 사과'
      const second = app(again, cwd, { database: opened.database, sessionId })
      await second.ask('또?')
      expect([second.blocked, second.failures]).toEqual([undefined, []])
      expect(JSON.stringify(again.chats[0].messages)).toContain('무엇을 기억했지?')
      expect((await (await again.server(cwd)).client.session.list({})).data).toHaveLength(1)
      expect(lines(second.shown()).slice(-2)).toEqual(['user: 또?', 'assistant: 또 사과'])
    })
  }
)
