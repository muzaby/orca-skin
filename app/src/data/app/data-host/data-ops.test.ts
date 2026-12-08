import { expect, it, vi } from 'vitest'
import type { NativeResource } from '../../../shared/native-resources'
import type { DbQueries } from '../../infra/db'

vi.mock('electron-store', () => ({ default: class MockElectronStore {} }))

import { SettingsStore } from '../../infra/settings-store'
import { createDataWriteOps, type DataHostOps } from './data-ops'

function managedRow(sourceId: string, canToggle: boolean): NativeResource {
  return {
    id: `managed:user:${sourceId}`,
    name: sourceId,
    kind: 'mcp',
    origin: 'orcinus-orca',
    managedSource: { kind: 'user', sourceId },
    canOpen: false,
    canToggle,
    enabled: true,
    selected: true,
    status: 'configured'
  }
}

function hostWith(items: NativeResource[]): DataHostOps {
  return {
    skills: () => [],
    runtimeToolCall: vi.fn(),
    runtimeToolCancel: vi.fn(),
    managedMcpAcquire: vi.fn(),
    managedMcpRelease: vi.fn(),
    captureOutput: vi.fn(),
    managedExtensionCatalog: () => items,
    extensionsDeployed: vi.fn()
  }
}

it('validates managed keys against toggleable catalog entries and allows native or uninjected saves (0333 E7 C4)', () => {
  const backend = { store: {} as Record<string, unknown> }
  const settings = new SettingsStore('1.0.0', backend)
  const db = {} as DbQueries
  const ops = createDataWriteOps({
    db,
    settings,
    defaultCwd: () => '',
    host: hostWith([managedRow('docs', true), managedRow('locked', false)])
  })

  // Matching toggleable managed item saves and bumps revision.
  expect(ops.setNativeExtensionChoice('claude', 'managed:user:docs', false)).toBe(1)
  expect(settings.getAll().nativeExtensionChoices).toEqual({
    claude: { 'managed:user:docs': false }
  })

  // Unknown managed key is rejected even when another toggleable item is in the catalog.
  expect(() => ops.setNativeExtensionChoice('claude', 'managed:user:ghost', true)).toThrow(
    '변경하려는 서버'
  )
  // Non-toggleable managed item is rejected without writing.
  expect(() => ops.setNativeExtensionChoice('claude', 'managed:user:locked', false)).toThrow(
    '변경하려는 서버'
  )
  expect(settings.getAll().nativeExtensionRevision).toBe(1)
  expect(settings.getAll().nativeExtensionChoices).toEqual({
    claude: { 'managed:user:docs': false }
  })

  // Native keys bypass the managed catalog check and save normally.
  expect(ops.setNativeExtensionChoice('claude', 'mcp:docs', true)).toBe(2)
  expect(settings.getAll().nativeExtensionChoices).toEqual({
    claude: { 'managed:user:docs': false, 'mcp:docs': true }
  })

  // When host/managedExtensionCatalog is not injected, managed keys save directly.
  const withoutCatalog = createDataWriteOps({ db, settings, defaultCwd: () => '' })
  expect(withoutCatalog.setNativeExtensionChoice('opencode', 'managed:user:any', true)).toBe(3)
  expect(settings.getAll().nativeExtensionChoices?.opencode).toEqual({ 'managed:user:any': true })
})
