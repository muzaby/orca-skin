// 0374 IT-01 — 2.x 서버가 보내는 도구의 이름 · 입력 · 결과가 카드가 읽는 것으로 이어진다(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
// 입력과 결과는 2.4.6 · 2.6.7 · 2.7.0에서 실제로 받은 모양이다(0374 plan §8 표 B).
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { describeTool } from '../../src/renderer/src/features/chat/harnesses/opencode/toolPresentation'
import type { OpenCodeToolView } from '../../src/renderer/src/features/chat/harnesses/opencode/toolPresentation.types'
import { partsToolCalls } from '../../src/renderer/src/features/chat/lib/parts'
import { fakeApp, views } from './opencode-v2-fake-app.testfixture'

vi.mock('../../src/node/infra/ipc/send', () => ({ sendChatEvent: () => undefined }))

const CWD = resolve('/work')
const at = (path: string): string => resolve(CWD, path)
const PATCH = 'Index: a.txt\n===\n--- a.txt\n+++ a.txt\n@@ -1,1 +1,1 @@\n-two\n+TWO\n'
const changed = { file: 'a.txt', patch: PATCH, status: 'modified', additions: 1, deletions: 1 }
const todos = [
  { content: '첫째', status: 'completed' },
  { content: '둘째', status: 'in_progress' }
]
interface Tool {
  name: string
  input: Record<string, unknown>
  result: string
  metadata: Record<string, unknown>
  view: Partial<OpenCodeToolView>
}
const TOOLS: Record<string, Tool> = {
  읽기: {
    name: 'read',
    input: { path: 'a.txt' },
    result: 'Read file a.txt, lines 1-1\n1: one',
    metadata: { truncated: false },
    view: { kind: 'read', path: at('a.txt'), subtitle: at('a.txt') }
  },
  '홈 폴더의 파일 읽기': {
    name: 'read',
    input: { path: '~/notes.md', offset: 3, limit: 5 },
    result: '3: x',
    metadata: { truncated: false },
    view: { kind: 'read', path: join(homedir(), 'notes.md'), arguments: 'offset=3 limit=5' }
  },
  편집: {
    name: 'edit',
    input: { path: 'a.txt', oldString: 'two', newString: 'TWO' },
    result: 'Edited a.txt (1 replacement)',
    metadata: { files: [changed], truncated: false },
    view: { kind: 'edit', path: at('a.txt'), files: [{ path: 'a.txt', patch: PATCH }] }
  },
  '새 파일(2.6.7까지)': {
    name: 'write',
    input: { path: 'sub/b.txt', content: 'new\n' },
    result: 'Created file successfully: sub/b.txt',
    metadata: { truncated: false },
    view: { kind: 'write', files: [{ path: at('sub/b.txt'), before: '', after: 'new\n' }] }
  },
  '새 파일(2.7.0)': {
    name: 'write',
    input: { path: 'c.txt', content: 'new\n' },
    result: 'Created file successfully: c.txt',
    metadata: { files: [{ ...changed, file: 'c.txt', status: 'added' }], truncated: false },
    view: { kind: 'write', files: [{ path: at('c.txt'), before: '', after: 'new\n' }] }
  },
  '여러 파일 고치기': {
    name: 'patch',
    input: { patchText: '*** Begin Patch\n*** End Patch' },
    result: 'Applied patch',
    metadata: { files: [changed, { ...changed, file: 'd.txt', status: 'added' }] },
    view: {
      kind: 'edit',
      files: [
        { path: 'a.txt', patch: PATCH },
        { path: 'd.txt', patch: PATCH }
      ]
    }
  },
  명령: {
    name: 'shell',
    input: { command: 'npm test', description: '시험' },
    result: '\u001b[32mok\u001b[0m\n\nExit code: 1',
    metadata: { status: 'completed', truncated: false, exit: 1 },
    view: { kind: 'shell', command: 'npm test', subtitle: 'npm test', output: 'ok\n\nExit code: 1' }
  },
  '파일 찾기': {
    name: 'glob',
    input: { pattern: '*.txt' },
    result: at('a.txt'),
    metadata: { count: 1, truncated: false },
    view: { kind: 'search', name: 'glob', arguments: 'pattern=*.txt', output: at('a.txt') }
  },
  '글 찾기': {
    name: 'grep',
    input: { pattern: 'one', include: '*.txt' },
    result: 'Found 1 matches',
    metadata: { matches: 1, truncated: false },
    view: { kind: 'search', name: 'grep', arguments: 'pattern=one include=*.txt' }
  },
  '할 일': {
    name: 'todowrite',
    input: { todos },
    result: 'Todos updated: 1/2 completed',
    metadata: { todos, truncated: false },
    view: {
      kind: 'todo',
      todos: [
        { text: '첫째', status: 'completed' },
        { text: '둘째', status: 'in_progress' }
      ]
    }
  },
  스킬: {
    name: 'skill',
    input: { id: 'helper' },
    result: '<skill_content name="helper">본문</skill_content>',
    metadata: { name: 'helper', directory: '/skills/helper', truncated: false },
    view: { kind: 'generic', name: 'skill', subtitle: 'helper' }
  },
  '웹 페이지': {
    name: 'webfetch',
    input: { url: 'https://example.com/page', format: 'text' },
    result: 'body',
    metadata: { contentType: 'text/html', truncated: false },
    view: { kind: 'web', url: 'https://example.com/page' }
  },
  'MCP의 도구': {
    name: 'demo_add',
    input: { a: 1 },
    result: '2',
    metadata: { truncated: false },
    view: { kind: 'generic', name: 'demo_add', output: '2', files: [] }
  }
}

describe('2.x 도구의 카드', () => {
  let shown: Record<string, OpenCodeToolView[]>
  beforeAll(async () => {
    const app = fakeApp(CWD)
    app.server.reply = (run) => {
      for (const { name, input, result, metadata } of Object.values(TOOLS))
        run.tool(name, input).end(result, metadata)
      run.text('했습니다')
    }
    await app.opened.ask('해줘')
    expect(app.opened.failures).toEqual([])
    shown = Object.fromEntries(
      Object.entries(await views(app)).map(([place, messages]) => [
        place,
        partsToolCalls(messages.flatMap(({ parts }) => parts)).map((call) => describeTool(call))
      ])
    )
  })

  it.each(['답변 중', '저장한 뒤', '다시 연 뒤'])('%s', (place) => {
    const expected = Object.values(TOOLS).map(({ name, input, view }) => ({
      name,
      outcome: 'completed',
      original: { name, input },
      ...view
    }))
    expect(shown[place]).toMatchObject(expected)
  })
})
