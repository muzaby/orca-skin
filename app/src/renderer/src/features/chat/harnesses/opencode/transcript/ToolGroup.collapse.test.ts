// 0332 AC19 · EP-15 ⑤ — OpenCode 탐색 그룹 본문은 공통 펼침 영역(`Collapsible`)이 소유한다.
// 그룹 버튼이 그 영역의 열림을 바꾸고, 닫히면 `inert`로 접힌 뒤 안쪽 도구 카드를 놓는다.
import { createElement } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import {
  installFakeDom,
  type FakeDom,
  type FakeNode
} from '../../../../../shared/ui/renderHarness.testfixture'
import type { ToolCall } from '../../../reducer/chatReducer'
import { transcriptPresentation } from '../../../lib/agentPresentation'
import { OpenCodeToolGroup } from './ToolGroup'

vi.mock('react', async (original) => ({
  ...(await original<typeof import('react')>()),
  ...(await import('../../../../../shared/ui/renderHarness.testfixture')).fakeHooks,
  useContext: () => null
}))
vi.mock('../../../../../shared/i18n', () => ({ useI18n: () => ({ tr: (key: string) => key }) }))
vi.mock('../../../hooks/useSmallDiffSyntax', () => ({ useSmallDiffSyntax: () => new Map() }))

let dom: FakeDom
const nodes = (root: FakeNode): FakeNode[] => [root, ...root.children.flatMap(nodes)]
const calls: ToolCall[] = [
  {
    toolUseId: 'r',
    name: 'Read',
    input: { filePath: 'a.ts' },
    result: { output: 'a', isError: false }
  },
  { toolUseId: 'g', name: 'Grep', input: { pattern: 'x' }, result: { output: 'b', isError: false } }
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
  return dom.body.querySelector('[data-component="context-tool-group"]')!
}
// 그룹 자신의 영역 — 안쪽 카드의 영역보다 문서 순서가 앞이다.
function region(): FakeNode {
  return group().querySelector('[data-collapsible]')!
}
function cards(): number {
  return nodes(region()).filter((node) => node.getAttribute('data-component') === 'opencode-tool')
    .length
}

it('EP-15 ⑤ the exploration group button opens and closes the shared region and releases the cards', () => {
  dom.render(
    createElement(OpenCodeToolGroup, {
      calls,
      transcriptPolicy: transcriptPresentation('code', 'opencode')
    })
  )
  const button = nodes(group()).find((node) => node.tag === 'button')!
  expect(button.getAttribute('aria-expanded')).toBe('false')
  expect(region().getAttribute('data-collapsible')).toBe('closed')
  expect(region().props.inert).toBe(true)
  expect(cards()).toBe(0)

  dom.click(button)
  expect(button.getAttribute('aria-expanded')).toBe('true')
  expect(region().getAttribute('data-collapsible')).toBe('open')
  expect(region().props.inert).toBe(false)
  expect(cards()).toBe(2)

  dom.click(button)
  expect(region().getAttribute('data-collapsible')).toBe('closing')
  expect(region().props.inert).toBe(true)
  expect(cards()).toBe(2)
  dom.advance(300)
  expect(region().getAttribute('data-collapsible')).toBe('closed')
  expect(cards()).toBe(0)
})
