// 0373 AT-02 — 앱에서 나눈 대화를 다시 열면 보이던 것과 같다(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import type { ApprovalResolution, PermissionAction } from '../../src/shared/ipc'
import { scaledBudget } from '../test-time.mjs'
import { app, visible } from './opencode-v2-app.testfixture'
import {
  delegate,
  isChild,
  isResult,
  lastRole,
  linger,
  shell,
  versions,
  worlds,
  type Reply,
  type Script
} from './opencode-v2-channel.testfixture'

vi.mock('../../src/node/infra/ipc/send', () => ({ sendChatEvent: () => undefined }))
vi.setConfig(scaledBudget({ testTimeout: 60_000, hookTimeout: 30_000 }))

const PNG =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
const questions = [
  {
    question: '어느 쪽?',
    header: '고르기',
    options: [
      { label: '왼쪽', description: '왼쪽' },
      { label: '오른쪽', description: '오른쪽' }
    ]
  }
]
const using = (...tools: NonNullable<Reply['tools']>): Reply => ({ text: '해 보겠다', tools })
/** 질문마다 모델이 하는 일 */
const TURNS: Record<string, Reply> = {
  안녕: { text: '반갑다' },
  파일: using(
    { name: 'read', args: { path: 'a.txt' } },
    { name: 'edit', args: { path: 'a.txt', oldString: 'two', newString: 'TWO' } },
    shell(`node -e "process.exit(3)"`),
    { name: 'read', args: { path: 'none.txt' } }
  ),
  '할 일': using({
    name: 'todowrite',
    args: { todos: [{ content: '첫째', status: 'completed' }] }
  }),
  질문: using({ name: 'question', args: { questions } }),
  맡겨: using(delegate),
  나중에: using(shell(`node -e "setTimeout(() => {}, 300)"`, { background: true })),
  멈춰: using(shell(linger('0373-stop'))),
  거절: { status: 400 },
  '/helper 도와': { text: '도왔다' },
  끝: { text: '잘 가' }
}
const script: Script = (chat) => {
  if (isChild(chat)) return '하위 작업의 답'
  if (isResult(chat)) return '결과를 받았다'
  if (lastRole(chat) === 'tool') return '했다'
  const asked = JSON.stringify(chat.messages.findLast(({ role }) => role === 'user')?.content)
  const turn = Object.keys(TURNS).find((text) => asked.includes(text.split(' ').at(-1)!))
  return TURNS[turn!]
}
const decide = (action: PermissionAction): ApprovalResolution => ({
  behavior: 'allow',
  ...(action.kind === 'ask_question'
    ? { updatedInput: { questions, answers: { [questions[0].question]: '왼쪽' } } }
    : {})
})

describe.skipIf(!versions.length).each(versions.length ? versions : ['없음'])(
  'OpenCode %s에서 나눈 대화',
  (version) => {
    const world = worlds(version)

    it.each(['code', 'work'] as const)('%s: 다시 열어도 보이던 것과 같다', async (kind) => {
      const at = await world()
      at.autoApprove = true
      at.script = script
      const cwd = await at.folder('프로젝트', {
        'a.txt': 'one\ntwo\n',
        '.opencode/skills/helper/SKILL.md': '---\nname: helper\ndescription: 돕기\n---\n도와라'
      })
      const opened = app(at, cwd, { kind, decide })
      const attached = { id: 'f', name: 'a.txt', mimeType: 'text/plain' }
      const image = { id: 'i', name: 'dot.png', mimeType: 'image/png' }
      for (const text of Object.keys(TURNS)) {
        const asked =
          text === '안녕'
            ? opened.ask(text, {
                attachmentTexts: [{ ...attached, sourceKind: 'dialog', path: join(cwd, 'a.txt') }],
                attachmentImages: [{ ...image, sourceKind: 'clipboard', data: PNG }],
                attachmentViews: [
                  { ...attached, kind: 'file' },
                  { ...image, kind: 'image' }
                ]
              })
            : opened.ask(text)
        if (text === '멈춰') {
          await vi.waitFor(() =>
            expect(opened.shown().at(-1)!.parts.at(-1)!.type).toBe('tool_call')
          )
          opened.stop()
        }
        await asked
      }
      expect(opened.failures).toEqual([expect.stringMatching(/^OpenCode 응답이 실패했습니다/)])
      const asked = opened.shown().filter(({ id }) => id.startsWith('u:'))
      expect(asked.map(({ parts }) => parts[0])).toEqual(
        Object.keys(TURNS).map((text) => ({ type: 'text', text }))
      )

      const before = visible(opened.shown())
      const calls = at.chats.length
      opened.leave()
      expect(await opened.reopen()).toBe('ready')
      expect(visible(opened.shown())).toEqual(before)
      expect(await opened.reopen()).toBe('unchanged')
      expect([at.chats.length, at.pids.length]).toEqual([calls, 1])
    })
  }
)
