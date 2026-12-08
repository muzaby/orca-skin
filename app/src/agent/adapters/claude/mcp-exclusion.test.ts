// 0337 EP-3 ②: which excluded server a Claude tool name belongs to.
import { expect, it } from 'vitest'
import { claudeMcpServerOf } from './mcp-exclusion'

it('matches the raw and the normalized server segment and ignores non-MCP tools', () => {
  const servers = ['docs', 'plugin:orcinus-orca:jira']
  expect(claudeMcpServerOf('mcp__docs__search', servers)).toBe('docs')
  expect(claudeMcpServerOf('mcp__plugin_orcinus-orca_jira__issue', servers)).toBe(
    'plugin:orcinus-orca:jira'
  )
  expect(claudeMcpServerOf('mcp__plugin:orcinus-orca:jira__issue', servers)).toBe(
    'plugin:orcinus-orca:jira'
  )
  expect(claudeMcpServerOf('mcp__docsearch__x', servers)).toBeUndefined()
  expect(claudeMcpServerOf('Read', servers)).toBeUndefined()
})
