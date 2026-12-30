import { expect, it } from 'vitest'
import { normalizeOpenCodeTool } from './tools'

it.each([
  ['read', { path: 'a', offset: 1 }, 'Read', { path: 'a', offset: 1, file_path: 'a' }],
  ['write', { path: 'a' }, 'Write', { path: 'a', file_path: 'a' }],
  [
    'edit',
    { path: 'a', oldString: 'b', newString: 'c', replaceAll: false },
    'Edit',
    {
      path: 'a',
      oldString: 'b',
      newString: 'c',
      replaceAll: false,
      file_path: 'a',
      old_string: 'b',
      new_string: 'c',
      replace_all: false
    }
  ],
  ['subagent', { agent: 'general' }, 'Task', { agent: 'general', subagent_type: 'general' }],
  ['shell', { command: 'ls' }, 'Bash', { command: 'ls' }],
  ['glob', {}, 'Glob', {}],
  ['grep', {}, 'Grep', {}],
  ['webfetch', {}, 'WebFetch', {}],
  ['websearch', {}, 'WebSearch', {}],
  ['todowrite', {}, 'TodoWrite', {}],
  ['question', {}, 'AskUserQuestion', {}],
  ['skill', {}, 'Skill', {}],
  ['patch', { patchText: 'p' }, 'patch', { patchText: 'p' }],
  ['docs_search', { path: 'a' }, 'docs_search', { path: 'a' }]
])('%s', (name, input, expected, mapped) => {
  expect(normalizeOpenCodeTool(name, input)).toEqual({ name: expected, input: mapped })
})
