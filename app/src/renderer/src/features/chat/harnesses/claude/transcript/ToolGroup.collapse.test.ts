// 0332 AC19 · EP-15 ① — Claude 도구 그룹 본문은 공통 펼침 영역(`Collapsible`)이 소유한다.
// 그룹 버튼이 그 영역의 열림을 바꾸고, 닫히면 `inert`로 접힌 뒤 본문(카드)을 놓는다.
import { createElement } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import {
  installFakeDom,
  type FakeDom,
  type FakeNode
} from '../../../../../shared/ui/renderHarness.testfixture'
import type { ToolCall } from '../../../reducer/chatReducer'
import { agentUiPolicy } from '../../../lib/agentPresentation'
import { ClaudeToolGroup } from './ToolGroup'

vi.mock('react', async (original) => ({
  ...(await original<typeof import('react')>()),
  ...(await import('../../../../../shared/ui/renderHarness.testfixture')).fakeHooks
}))
vi.mock('../../../../../shared/i18n', () => ({ useI18n: () => ({ tr: (key: string) => key }) }))
vi.mock('./registry', () => ({
  toolRendererRegistry: { resolve: () => ({ kind: 'generic', Body: () => null }) }
}))
vi.mock('../../common/transcript/ForegroundShellActions', () => ({
  ForegroundShellActions: () => null
}))

let dom: FakeDom
const nodes = (root: FakeNode): FakeNode[] => [root, ...root.children.flatMap(nodes)]
const calls: ToolCall[] = [
  {
    toolUseId: 'a',
    name: 'Bash',
    input: { command: 'ls' },
    result: { output: 'x', isError: false }
  },
  {
    toolUseId: 'b',
    name: 'Read',
    input: { file_path: 'a.ts' },
    result: { output: 'y', isError: false }
  }
] as ToolCall[]
beforeEach(() => {
  vi.useFakeTimers()
  dom = installFakeDom({ innerWidth: 1200, innerHeight: 900 })
})
afterEach(() => {
  dom.unmount()
  vi.useRealTimers()
})

function group(): FakeNode {
  return dom.body.querySelector('[data-claude-tool-group]')!
}
function region(): FakeNode {
  return group().querySelector('[data-collapsible]')!
}
function cards(): number {
  return nodes(region()).filter((node) => node.getAttribute('data-focus-id') === 'toggle').length
}

it('EP-15 ① the group button opens and closes the shared region and releases the cards', () => {
  dom.render(
    createElement(ClaudeToolGroup, { calls, transcriptPolicy: agentUiPolicy('code').transcript })
  )
  const button = nodes(group()).find((node) => node.tag === 'button')!
  expect(button.getAttribute('aria-expanded')).toBe('true')
  expect(region().getAttribute('data-collapsible')).toBe('open')
  expect(region().props.inert).toBe(false)
  expect(cards()).toBe(2)

  dom.click(button)
  expect(button.getAttribute('aria-expanded')).toBe('false')
  expect(region().getAttribute('data-collapsible')).toBe('closing')
  expect(region().props.inert).toBe(true)
  expect(cards()).toBe(2)
  dom.advance(300)
  expect(region().getAttribute('data-collapsible')).toBe('closed')
  expect(cards()).toBe(0)

  dom.click(button)
  expect(region().getAttribute('data-collapsible')).toBe('open')
  expect(region().props.inert).toBe(false)
  expect(cards()).toBe(2)
})
