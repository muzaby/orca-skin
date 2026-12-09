import { expect, it } from 'vitest'
import { extensionChoices, resourceChoiceKey } from './extension-control'

it('maps only one kind of choice to harness keys', () => {
  const choices = { 'plugin:tools@market': false, 'plugin:other': true, 'mcp:tools@market': true }
  expect(extensionChoices(choices, 'plugin')).toEqual({ 'tools@market': false, other: true })
  expect(extensionChoices(choices, 'mcp')).toEqual({ 'tools@market': true })
})

it('keys an Orcinus orca item by its source, not by a native name it shares (0333 §9.1)', () => {
  const base = { kind: 'mcp' as const, name: 'docs', id: 'docs', status: 'configured' as const }
  const native = { ...base, enabled: true, canToggle: true }
  const managed = { ...native, managedSource: { kind: 'user' as const, sourceId: 'docs' } }
  expect(resourceChoiceKey(native)).toBe('mcp:docs')
  expect(resourceChoiceKey(managed)).toBe('managed:user:docs')
})
