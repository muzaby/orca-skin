// 0337 EP-3 ④: the longest known server prefix owns an OpenCode tool permission.
import { expect, it } from 'vitest'
import { isExcludedOpenCodeTool, openCodeMcpServerOf } from './mcp-exclusion'

it('picks the longest sanitized server prefix', () => {
  expect(openCodeMcpServerOf('tool_search', ['tool', 'other'])).toBe('tool')
  expect(openCodeMcpServerOf('a_b_x', ['a', 'a_b'])).toBe('a_b')
  expect(openCodeMcpServerOf('a_b_x', ['a_b', 'a'])).toBe('a_b')
  expect(openCodeMcpServerOf('orcinus-orca_jira_issue', ['orcinus-orca:jira'])).toBe(
    'orcinus-orca:jira'
  )
  expect(openCodeMcpServerOf('bash', ['tool'])).toBeUndefined()
})

it('rejects only tools owned by an excluded server', () => {
  const excluded = new Set(['a'])
  expect(isExcludedOpenCodeTool('a_search', excluded, ['a', 'a_b'])).toBe(true)
  expect(isExcludedOpenCodeTool('a_b_search', excluded, ['a', 'a_b'])).toBe(false)
  expect(isExcludedOpenCodeTool('bash', excluded, ['a'])).toBe(false)
  expect(isExcludedOpenCodeTool('a_search', new Set(), ['a'])).toBe(false)
  // 서버가 아직 알리지 않은 이름이어도 뺀 것은 뺀 것이다
  expect(isExcludedOpenCodeTool('a_search', excluded, [])).toBe(true)
})
