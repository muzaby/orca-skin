import { expect, it } from 'vitest'
import { catalogResourceKey, type NativeResource } from './native-resources'

it('separates a native row from an Orcinus orca row with the same id (0333 §9.1)', () => {
  const native: NativeResource = {
    id: 'docs',
    name: 'docs',
    kind: 'mcp',
    status: 'configured',
    enabled: true,
    canToggle: true
  }
  const managed: NativeResource = { ...native, managedSource: { kind: 'user', sourceId: 'docs' } }
  const builtin: NativeResource = {
    ...native,
    managedSource: { kind: 'builtin', sourceId: 'docs' }
  }
  const keys = [native, managed, builtin].map((item) => catalogResourceKey('opencode', item))
  expect(new Set(keys).size).toBe(3)
})
