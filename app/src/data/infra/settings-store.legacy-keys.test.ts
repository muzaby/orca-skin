import { expect, it, vi } from 'vitest'
import { SettingsStore } from './settings-store'

vi.mock('electron-store', () => ({ default: class MockElectronStore {} }))

// 0341 — `extension-catalog.test.ts`(에이전트)에서 나뉜 데이터 쪽 절반: 저장소가 구 키를 어떻게 다루는가.
it('retains saved native choices, discards project choices and rejects direct settings patches', () => {
  // `projectMcpChoices` 는 스키마에서 사라진 구 키다 — 남은 바이트가 로드를 막거나 다른 키를
  // 지우면 안 되고, patch 로 되살아나서도 안 된다.
  const legacy = {
    nativeExtensionChoices: { claude: { 'plugin:old': true } },
    projectMcpChoices: { '/A': { docs: false } },
    language: 'English'
  }
  const backend = { store: { ...legacy } as Record<string, unknown> }
  const settings = new SettingsStore('test', backend)
  expect(settings.getAll().language).toBe('English')
  expect(settings.getAll()).not.toHaveProperty('projectMcpChoices')
  settings.patch({ nativeExtensionChoices: {} } as never)
  settings.patch({ projectMcpChoices: { '/B': { docs: true } } } as never)
  expect(backend.store.nativeExtensionChoices).toEqual(legacy.nativeExtensionChoices)
  expect(settings.getAll()).not.toHaveProperty('projectMcpChoices')
  expect(settings.getAll().language).toBe('English')
  expect(JSON.stringify(backend.store)).not.toContain('/B')
})
