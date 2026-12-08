import { expect, it, vi } from 'vitest'
import { seededSettings } from '../context.testfixture'
import { createAdapterRegistry } from './registry'
const captured = vi.hoisted(() => ({
  claude: undefined as (() => unknown) | undefined,
  opencode: undefined as (() => unknown) | undefined
}))
vi.mock('electron-store', () => ({ default: class {} }))
vi.mock('../../adapters/claude/adapter', () => ({
  ClaudeAdapter: class {
    id = 'claude'
    constructor(_control: unknown, preferences: () => unknown) {
      captured.claude = preferences
    }
  }
}))
vi.mock('../../adapters/opencode/v1/adapter', () => ({
  OpenCodeAdapter: class {
    id = 'opencode'
    constructor(
      _server: unknown,
      _fetch: unknown,
      _db: unknown,
      _control: unknown,
      preferences: () => unknown
    ) {
      captured.opencode = preferences
    }
  }
}))
it('passes saved harness preferences to adapters live', () => {
  const settings = seededSettings()
  createAdapterRegistry({
    dataDirectory: 'unused',
    preferences: (id) => settings.getAll().harnesses?.[id],
    fetchImpl: vi.fn()
  })
  settings.publish({
    harnesses: {
      claude: { instructions: 'c', outputStyle: 'Learning' },
      opencode: { instructions: 'o', autoApprovePermissions: true }
    }
  })
  expect(captured.claude!()).toMatchObject({ instructions: 'c', outputStyle: 'Learning' })
  expect(captured.opencode!()).toMatchObject({ instructions: 'o', autoApprovePermissions: true })
  settings.publish({
    harnesses: {
      claude: { instructions: 'c', outputStyle: 'Proactive' },
      opencode: { instructions: 'o', autoApprovePermissions: false }
    }
  })
  expect(captured.claude!()).toMatchObject({ instructions: 'c', outputStyle: 'Proactive' })
  expect(captured.opencode!()).toMatchObject({ instructions: 'o', autoApprovePermissions: false })
})

it('0293 passes the default OpenCode auto-approve before any preference is saved', () => {
  const settings = seededSettings()
  createAdapterRegistry({
    dataDirectory: 'unused',
    preferences: (id) => settings.getAll().harnesses?.[id],
    fetchImpl: vi.fn()
  })
  expect(captured.opencode!()).toMatchObject({ autoApprovePermissions: true })
  settings.publish({ harnesses: { opencode: { instructions: '', autoApprovePermissions: false } } })
  expect(captured.opencode!()).toMatchObject({ autoApprovePermissions: false })
})
