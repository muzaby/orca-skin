// 0374 AT-01 · AT-02 — 1.x에서 보이던 화면이 그대로다(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
// `opencode-1x-screen.golden.json`은 2.x를 넣기 전의 앱이 `opencode-1x-conversation.json`을 그린 글이다.
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { fromLoadedMessage } from '../../src/renderer/src/features/chat/reducer/chatReducer'
import type { ApprovalResolution, PermissionAction } from '../../src/shared/ipc'
import { scaledBudget } from '../test-time.mjs'
import { oldApp, oldStore } from './opencode-1x.testfixture'
import { app, type App } from './opencode-v2-app.testfixture'
import {
  delegate,
  isChild,
  isResult,
  shell,
  versions,
  worlds,
  type Chat,
  type Reply,
  type Script,
  type World
} from './opencode-v2-channel.testfixture'
import { draw, type Card, type Drawn } from './opencode-v2-screen.testfixture'
import { chatWindow } from './opencode-v2-window.testfixture'

vi.mock('../../src/node/infra/ipc/send', () => ({ sendChatEvent: () => undefined }))
vi.mock('@tanstack/react-virtual', async (original) => {
  const module = await original<typeof import('@tanstack/react-virtual')>()
  const initialRect = { width: 1200, height: 100_000 }
  return {
    ...module,
    useVirtualizer: (options: Parameters<typeof module.useVirtualizer>[0]) =>
      module.useVirtualizer({ ...options, initialRect })
  }
})
vi.setConfig(scaledBudget({ testTimeout: 60_000, hookTimeout: 30_000 }))

const PAGE = 'http://127.0.0.1:36137/page'
/** 1.x에서 보이던 화면 */
const golden = ({ home }: World, cwd: string, page = PAGE): Drawn => {
  const file = join(import.meta.dirname, 'opencode-1x-screen.golden.json')
  const inJson = (path: string): string => JSON.stringify(path).slice(1, -1)
  return JSON.parse(
    readFileSync(file, 'utf8')
      .replaceAll('@HOME@/project', () => inJson(cwd))
      .replaceAll('@HOME@', () => inJson(home))
      .replaceAll(PAGE, page)
  ) as Drawn
}
/** 시험이 여는 웹 페이지 */
async function webPage(): Promise<string> {
  const server = createServer((_, response) => response.end('web body'))
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  onTestFinished(() => void server.close())
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}/page`
}
/** 경로의 구분자와 찾은 파일의 차례는 OS마다 다르다. */
const alike = ({ body, ...card }: Card): Card => {
  const lines = body.replaceAll('\\', '/').split('\n')
  return { ...card, body: (card.head.startsWith('Glob ') ? lines.sort() : lines).join('\n') }
}
const seen = (opened: App): Drawn => draw(opened.shown().map(fromLoadedMessage), opened.tasks())
/** 도구 · 질문 · 오류와 사용자의 글이 보이는 줄 */
const rows = ({ lines }: Drawn): string[] =>
  lines.filter((line) => /^(?:tools|ask|error|user): ./.test(line))

const questions = [
  {
    question: 'Which?',
    header: 'Pick',
    options: [
      { label: 'A', description: 'a' },
      { label: 'B', description: 'b' }
    ]
  }
]
const todos = [
  { content: 'first', status: 'completed' },
  { content: 'second', status: 'in_progress' }
]
/** 1.x에서 시킨 것과 같은 일 */
const steps = (chat: Chat, page: string): Reply[] => [
  { text: 'Let me look.', tools: [{ name: 'read', args: { path: 'a.txt' } }] },
  {
    tools: [
      { name: 'edit', args: { path: 'a.txt', oldString: 'two', newString: 'TWO' } },
      { name: 'write', args: { path: 'b.txt', content: 'new file\n' } }
    ]
  },
  {
    tools: [
      shell('echo hi; exit 3'),
      { name: 'glob', args: { pattern: '*.txt' } },
      { name: 'grep', args: { pattern: 'one' } }
    ]
  },
  {
    tools: [
      { name: 'todowrite', args: { todos } },
      { name: 'skill', args: { id: 'helper' } },
      ...(hasWeb(chat) ? [{ name: 'webfetch', args: { url: page, format: 'text' } }] : [])
    ]
  },
  { tools: [{ ...delegate, args: { ...delegate.args, description: 'sub work' } }] },
  { tools: [{ name: 'read', args: { path: 'missing.txt' } }] },
  { text: 'All done.' }
]
/** 2.7.0에는 웹 페이지를 읽는 도구가 없다. */
const hasWeb = ({ tools }: Chat): boolean =>
  tools.some(({ function: { name } }) => name === 'webfetch')
const script =
  (page: string): Script =>
  (chat) => {
    if (isChild(chat)) return 'sub result'
    if (isResult(chat)) return 'got it'
    const asked = chat.messages.findLastIndex(({ role }) => role === 'user')
    const step = chat.messages.slice(asked).filter(({ role }) => role === 'assistant').length
    if (JSON.stringify(chat.messages[asked]).includes('tools please'))
      return steps(chat, page)[step]
    return step ? 'You picked.' : { tools: [{ name: 'question', args: { questions } }] }
  }
const decide = (action: PermissionAction): ApprovalResolution => ({
  behavior: 'allow',
  ...(action.kind === 'ask_question'
    ? { updatedInput: { questions, answers: { 'Which?': 'A' } } }
    : {})
})
/** 결과의 글을 서버가 다르게 적는 카드. 나머지는 펼친 것까지 같다. */
const BODIES: Record<string, unknown> = {
  '읽기 a.txt': expect.stringContaining('1: one\n2: two\n3: three'),
  '읽기 missing.txt 에이전트 실패': expect.stringContaining('File not found: '),
  '셸 echo hi; exit 3': expect.stringMatching(/^\$ echo hi; exit 3 hi/),
  '할 일': expect.stringContaining('✓ first completed ○ second in_progress '),
  helper: expect.stringContaining('Skill body')
}

describe.skipIf(!versions.length).each(versions.length ? versions : ['없음'])(
  'OpenCode %s 대화의 화면',
  (version) => {
    const world = worlds(version)

    it('1.x에서 나눈 대화는 보이던 그대로다', async () => {
      const at = await world()
      const cwd = await at.folder('project')
      const old = await oldStore(at, cwd)
      const kept = app(at, cwd, {
        database: await oldApp(old, cwd, old.archive),
        sessionId: old.id
      })
      expect(seen(kept)).toEqual(golden(at, cwd))
      expect(await kept.reopen()).toBe('ready')
      expect(seen(kept)).toEqual(golden(at, cwd))

      // 앱이 보관하지 않은 대화에는 OpenCode가 옮기지 않은 것이 없다: 명령으로 맡긴 하위 작업, 요약한 글(0373)
      const bare = app(at, cwd, { database: await oldApp(old, cwd), sessionId: old.id })
      expect(await bare.reopen()).toBe('ready')
      const { cards, ...before } = golden(at, cwd)
      const after = seen(bare)
      expect(after.cards).toEqual(cards.filter(({ head }) => head !== 'General checks'))
      expect(after.todos).toBe(before.todos)
      expect(rows(after)).toEqual(
        rows(golden(at, cwd)).filter((line) => line !== 'tools: General checks')
      )
    })

    it('같은 일을 2.x에서 시켜도 같은 카드로 보인다. 저장한 뒤에도, 다시 열어도 같다', async () => {
      const at = await world()
      at.autoApprove = true
      const page = await webPage()
      at.script = script(page)
      const cwd = await at.folder('project', {
        'a.txt': 'one\ntwo\nthree\n',
        '.opencode/skills/helper/SKILL.md': '---\nname: helper\ndescription: helps\n---\nSkill body'
      })
      const live = chatWindow(cwd)
      const opened = app(at, cwd, { decide, window: live })
      await opened.ask('tools please')
      await opened.ask('ask please')
      expect(opened.failures).toEqual([])
      const views = [draw(live.session()!.messages, opened.tasks()), seen(opened)]
      opened.leave()
      expect(await opened.reopen()).toBe('ready')
      views.push(seen(opened))

      const web = hasWeb(at.chats[0])
      const before = golden(at, cwd, page)
      const done = before.cards.slice(0, 12).filter(({ kind }) => web || kind !== 'web')
      const lines = rows(before)
        .filter((line) => /^(?:tools|ask): /.test(line) && (web || !line.includes(page)))
        .slice(0, web ? 10 : 9)
      for (const view of views) {
        expect(view.cards.map(alike)).toEqual(
          done.map(alike).map((card) => ({ ...card, body: BODIES[card.head] ?? card.body }))
        )
        expect(rows(view).filter((line) => /^(?:tools|ask): /.test(line))).toEqual(lines)
        expect(view.todos).toBe(before.todos)
        expect(view.panel).toEqual([
          expect.stringContaining('활성 0 · 완료 1 소스 a.txt'),
          expect.stringMatching(/활성 · 0 .* 완료 · 1 sub work 에이전트 완료$/)
        ])
      }
    })
  }
)
