// SettingsStore 캐시 불변식 (0092) — read(getAll)는 디스크 쓰기를 유발하지 않는다.
// 실제 electron-store 는 electron 런타임이 필요하므로 mock 하고, 주입 backend 로
// `.store` 대입(=디스크 쓰기) 횟수를 계수한다.

import { describe, expect, it, vi } from 'vitest'

vi.mock('electron-store', () => ({ default: class MockElectronStore {} }))

import { SettingsStore, type RawSettingsBackend } from './settings-store'
import { SettingsPatchSchema } from '../../node/shared/protocol'

type Raw = Record<string, unknown>

function countingBackend(initial: Raw = {}): RawSettingsBackend & { writes: number } {
  let raw = initial
  return {
    writes: 0,
    get store(): Raw {
      return raw
    },
    set store(value: Raw) {
      raw = value
      this.writes += 1
    }
  }
}

describe('SettingsStore (0092 — write-on-read 제거)', () => {
  it('getAll 반복 호출은 최초 1회(마이그레이션)만 디스크에 쓴다', () => {
    const backend = countingBackend()
    const store = new SettingsStore('1.0.0', backend)

    const first = store.getAll()
    store.getAll()
    store.getAll()

    expect(backend.writes).toBe(1)
    // 캐시 반환이 매번 같은 내용(동일 참조)이다.
    expect(store.getAll()).toBe(first)
  })

  it('patch 는 쓰기 1회를 추가하고 이후 getAll 은 쓰기 없이 반영값을 돌려준다', () => {
    const backend = countingBackend()
    const store = new SettingsStore('1.0.0', backend)
    const before = store.getAll()
    expect(backend.writes).toBe(1)

    const patched = store.patch({ theme: before.theme })
    expect(backend.writes).toBe(2)

    expect(store.getAll()).toBe(patched)
    expect(backend.writes).toBe(2)
  })

  it('깨진 디스크 데이터는 기본값으로 복원된다 (기존 불변식 유지)', () => {
    const backend = countingBackend({ theme: 12345, garbage: true })
    const store = new SettingsStore('1.0.0', backend)

    const settings = store.getAll()
    expect(typeof settings.theme).toBe('string')
    expect(backend.store).not.toHaveProperty('garbage')
  })
})

// 0336 D-006 — 자동 업데이트는 최상위 `autoUpdate`(기본 켜짐)이고, 옛 0156 확인 주기 키
// `scheduler.updateCheck` 는 스키마에서 빠져 첫 로드의 재기록에서 사라진다(값을 옮기지 않는다).
describe('SettingsStore — autoUpdate (0336)', () => {
  it('autoUpdate 기본값은 켜짐이다', () => {
    const store = new SettingsStore('1.0.0', countingBackend())

    expect(store.getAll().autoUpdate).toBe(true)
  })

  it('옛 scheduler.updateCheck 는 로드 뒤 디스크에서 사라지고 autoUpdate 로 옮겨지지 않는다', () => {
    const backend = countingBackend({
      scheduler: {
        usageRecompute: { enabled: true, cron: '0 */1 * * *' },
        updateCheck: { enabled: false, intervalHours: 24 }
      }
    })
    const store = new SettingsStore('1.0.0', backend)

    const settings = store.getAll()
    expect(settings.autoUpdate).toBe(true)
    expect(settings.scheduler).toEqual({
      usageRecompute: { enabled: true, cron: '0 */1 * * *' }
    })
    expect(backend.store.scheduler).toEqual({
      usageRecompute: { enabled: true, cron: '0 */1 * * *' }
    })
    expect(backend.store.autoUpdate).toBe(true)
  })

  it('저장된 false 는 유지되고 boolean 이 아닌 값은 켜짐으로 복구된다', () => {
    expect(
      new SettingsStore('1.0.0', countingBackend({ autoUpdate: false })).getAll().autoUpdate
    ).toBe(false)
    expect(
      new SettingsStore('1.0.0', countingBackend({ autoUpdate: 'yes' })).getAll().autoUpdate
    ).toBe(true)
  })

  it('autoUpdate 패치는 저장되고 형제 설정을 바꾸지 않는다', () => {
    const store = new SettingsStore('1.0.0', countingBackend())
    const before = store.getAll()

    const next = store.patch({ autoUpdate: false })

    expect(next.autoUpdate).toBe(false)
    expect(store.getAll().autoUpdate).toBe(false)
    expect(next.scheduler).toEqual(before.scheduler)
    expect(next.notifyOnComplete).toBe(before.notifyOnComplete)
    expect(store.patch({ autoUpdate: true }).autoUpdate).toBe(true)
  })

  it('usageRecompute 패치가 autoUpdate 를 되돌리지 않는다', () => {
    const store = new SettingsStore('1.0.0', countingBackend())
    store.patch({ autoUpdate: false })

    const next = store.patch({ scheduler: { usageRecompute: { enabled: true } } })

    expect(next.autoUpdate).toBe(false)
    expect(next.scheduler.usageRecompute.enabled).toBe(true)
  })

  it('패치 스키마는 autoUpdate 를 받고 boolean 이 아니면 거부한다', () => {
    const store = new SettingsStore('1.0.0', countingBackend())

    expect(SettingsPatchSchema.parse({ autoUpdate: false })).toEqual({ autoUpdate: false })
    expect(() => store.patch({ autoUpdate: 'off' })).toThrow()
  })

  // 파생 상태(게이트 판정·사용량 뷰)를 소유한 쪽이 이 통지로 다시 민다 — 키를 놓치면
  // "설정은 바뀌었는데 화면은 그대로" 가 된다.
  it('onPatch 는 이번 patch 가 건드린 키만 알린다', () => {
    const store = new SettingsStore('1.0.0', countingBackend())
    const seen: readonly string[][] = []
    const calls: string[][] = seen as string[][]
    store.onPatch((_next, keys) => calls.push([...keys]))

    store.patch({ theme: 'dark' })
    // 값이 null 인 지우기도 **변경**이다 — 한도 해제가 여기서 빠지면 도넛이 옛 퍼센트에 남는다.
    store.patch({ spendingLimitUsd: null })

    expect(calls[0]).toEqual(['theme'])
    expect(calls[1]).toEqual(['spendingLimitUsd'])
  })
})

describe('SettingsStore — 0256 대화 텍스트 크기·너비', () => {
  it('두 키 patch 는 저장되고 같은 backend 의 새 인스턴스(재시작)에서 유지된다 (AC4·AC5·ST-01)', () => {
    const backend = countingBackend()
    new SettingsStore('1.0.0', backend).patch({
      transcriptTextSize: 'large',
      transcriptWidth: 'narrow'
    })
    expect(new SettingsStore('1.0.0', backend).getAll()).toMatchObject({
      transcriptTextSize: 'large',
      transcriptWidth: 'narrow'
    })
  })

  it('density patch 는 결과와 디스크에 남지 않는다 (AC3)', () => {
    const backend = countingBackend({ density: 'compact' })
    const store = new SettingsStore('1.0.0', backend)
    const result = store.patch({ density: 'compact' })
    expect(result).not.toHaveProperty('density')
    expect(backend.store).not.toHaveProperty('density')
  })
})

describe('SettingsStore harness isolation', () => {
  it('merges separate harness preferences and restores them after restart', () => {
    const backend = countingBackend()
    const store = new SettingsStore('1.0.0', backend)
    store.patch({ harnesses: { claude: { instructions: 'Claude only' } }, lastBackend: 'claude' })
    store.patch({
      harnesses: {
        opencode: { instructions: 'OpenCode only', executablePath: 'C:/tools/opencode.exe' }
      },
      lastBackend: 'opencode'
    })
    expect(new SettingsStore('1.0.0', backend).getAll()).toMatchObject({
      lastBackend: 'opencode',
      harnesses: {
        claude: { instructions: 'Claude only' },
        opencode: { instructions: 'OpenCode only', executablePath: 'C:/tools/opencode.exe' }
      }
    })
  })
})

it('persists global choices through the main-only setter, unrelated patches and restarts', () => {
  const backend = countingBackend()
  const store = new SettingsStore('test', backend)
  store.patch({ language: 'sentinel' })
  const choices = { claude: { 'plugin:one': false }, opencode: { 'mcp:two': true } }
  store.setNativeExtensionChoices(choices)
  expect(store.getAll().nativeExtensionChoices).toEqual(choices)
  expect(store.getAll().language).toBe('sentinel')
  store.patch({ theme: 'dark', nativeExtensionChoices: { claude: { 'plugin:one': true } } })
  expect(store.getAll().nativeExtensionChoices).toEqual(choices)
  expect(new SettingsStore('test', backend).getAll()).toMatchObject({
    nativeExtensionChoices: choices,
    theme: 'dark',
    language: 'sentinel'
  })
  expect(backend.store.settingsVersion).toBe(2)
})

it('merges a partial harness preference without clearing siblings', () => {
  const backend = countingBackend()
  const store = new SettingsStore('test', backend)
  store.patch({
    harnesses: {
      claude: {
        instructions: 'Claude sentinel',
        executablePath: 'claude-path',
        outputStyle: 'Learning'
      },
      opencode: {
        instructions: 'OpenCode sentinel',
        executablePath: 'opencode-path',
        autoApprovePermissions: true
      }
    }
  })
  store.patch({ harnesses: { claude: { outputStyle: 'Proactive' } }, lastCwd: 'C:/chosen' })
  store.patch({ harnesses: { opencode: { autoApprovePermissions: false } } })
  expect(new SettingsStore('test', backend).getAll()).toMatchObject({
    lastCwd: 'C:/chosen',
    harnesses: {
      claude: {
        instructions: 'Claude sentinel',
        executablePath: 'claude-path',
        outputStyle: 'Proactive'
      },
      opencode: {
        instructions: 'OpenCode sentinel',
        executablePath: 'opencode-path',
        autoApprovePermissions: false
      }
    }
  })
})
it('defaults absent or damaged harness preferences and rejects damaged patches', () => {
  const store = new SettingsStore(
    'test',
    countingBackend({
      harnesses: {
        claude: { outputStyle: 'damaged' },
        opencode: { autoApprovePermissions: 'true' }
      }
    })
  )
  expect(store.getAll().harnesses).toMatchObject({
    claude: { outputStyle: 'Concise' },
    opencode: { autoApprovePermissions: true }
  })
  expect(() => store.patch({ harnesses: { claude: { outputStyle: 'damaged' } } })).toThrow()
  expect(() =>
    store.patch({ harnesses: { opencode: { autoApprovePermissions: 'true' } } })
  ).toThrow()
})

it('0293 turns OpenCode auto-approve on by default while keeping saved choices', () => {
  for (const harnesses of [
    undefined,
    { claude: { outputStyle: 'Learning', instructions: 'sibling' } },
    { opencode: { instructions: 'keep' } },
    { opencode: { autoApprovePermissions: 'true' } },
    { opencode: { autoApprovePermissions: false } },
    { opencode: { autoApprovePermissions: true } }
  ]) {
    const backend = countingBackend(harnesses ? { harnesses } : {})
    const store = new SettingsStore('test', backend)
    const expected = harnesses?.opencode?.autoApprovePermissions !== false
    expect(store.getAll().harnesses?.opencode?.autoApprovePermissions).toBe(expected)
    expect(
      (backend.store.harnesses as { opencode: { autoApprovePermissions: boolean } }).opencode
        .autoApprovePermissions
    ).toBe(expected)
    if (harnesses?.claude) expect(store.getAll().harnesses?.claude).toMatchObject(harnesses.claude)
    if (harnesses?.opencode?.instructions)
      expect(store.getAll().harnesses?.opencode?.instructions).toBe('keep')
  }
})

it('moves and removes only user source preferences when a server is renamed or deleted', () => {
  const store = new SettingsStore('test', countingBackend({}))
  store.setNativeExtensionChoice('claude', 'managed:user:a', false)
  store.setNativeExtensionChoice('opencode', 'managed:user:a', true)
  store.setNativeExtensionChoice('claude', 'mcp:a', true)
  store.setNativeExtensionChoice('claude', 'managed:builtin:a', true)
  store.patch({ mcpEnabled: { b: true } }, { from: 'managed:user:a', to: 'managed:user:b' })
  expect(store.getAll().nativeExtensionChoices).toEqual({
    claude: { 'managed:user:b': false, 'managed:builtin:a': true, 'mcp:a': true },
    opencode: { 'managed:user:b': true }
  })
  store.patch({ mcpEnabled: {} }, { from: 'managed:user:b' })
  expect(store.getAll().nativeExtensionChoices).toEqual({
    claude: { 'managed:builtin:a': true, 'mcp:a': true },
    opencode: {}
  })
})

it.each([
  [{}, { work: 360, code: 520 }],
  [{ rightPanelWidths: { work: 410 } }, { work: 410, code: 520 }],
  [{ rightPanelWidths: { work: 100, code: 2000 } }, { work: 360, code: 520 }]
])('AC1 settings defaults and bounds %j', (raw, widths) => {
  expect(new SettingsStore('1.0.0', countingBackend(raw)).getAll()).toMatchObject({
    rightPanelOpen: false,
    rightPanelWidths: widths
  })
})

it('AC1 round-trips right panel settings', () => {
  const disk = countingBackend()
  const settings = new SettingsStore('1.0.0', disk)
  settings.patch({ rightPanelOpen: true, rightPanelWidths: { work: 410, code: 600 } })
  expect(new SettingsStore('1.0.0', disk).getAll()).toMatchObject({
    rightPanelOpen: true,
    rightPanelWidths: { work: 410, code: 600 }
  })
})

it('renames an MCP when no native choice was ever saved (0333 §9.1)', () => {
  const store = new SettingsStore('1.0.0', countingBackend())
  expect(store.getAll().nativeExtensionChoices).toBeUndefined()
  expect(() =>
    store.patch(
      { mcpEnabled: { next: true } },
      { from: 'managed:user:old', to: 'managed:user:next' }
    )
  ).not.toThrow()
  expect(store.getAll().mcpEnabled).toMatchObject({ next: true })
})

it('merges per-harness choices, preserves sibling keys and raw fields, and increments revision (0333 E7 P1)', () => {
  const backend = countingBackend({ language: 'sentinel' })
  const store = new SettingsStore('1.0.0', backend)
  store.getAll()
  backend.store = { ...backend.store, externalRawKey: 'keep-me' }
  const notifications: string[][] = []
  store.onPatch((_next, keys) => notifications.push([...keys]))

  expect(store.setNativeExtensionChoice('claude', 'plugin:a', false)).toBe(1)
  expect(store.getAll()).toMatchObject({
    language: 'sentinel',
    nativeExtensionRevision: 1,
    nativeExtensionChoices: { claude: { 'plugin:a': false } }
  })
  expect(backend.store).toMatchObject({
    language: 'sentinel',
    externalRawKey: 'keep-me',
    nativeExtensionRevision: 1,
    nativeExtensionChoices: { claude: { 'plugin:a': false } }
  })

  expect(store.setNativeExtensionChoice('claude', 'mcp:b', true)).toBe(2)
  expect(store.setNativeExtensionChoice('opencode', 'mcp:b', false)).toBe(3)
  expect(store.getAll()).toMatchObject({
    language: 'sentinel',
    nativeExtensionRevision: 3,
    nativeExtensionChoices: {
      claude: { 'plugin:a': false, 'mcp:b': true },
      opencode: { 'mcp:b': false }
    }
  })
  expect(notifications).toEqual([
    ['nativeExtensionChoices', 'nativeExtensionRevision'],
    ['nativeExtensionChoices', 'nativeExtensionRevision'],
    ['nativeExtensionChoices', 'nativeExtensionRevision']
  ])
})

it('moves/removes choices only in harnesses that hold the key and keeps revision unchanged when absent (0333 E7 P2)', () => {
  const backend = countingBackend({
    nativeExtensionChoices: {
      claude: { 'managed:user:a': false, 'mcp:keep': true },
      opencode: { 'mcp:other': true }
    }
  })
  const store = new SettingsStore('1.0.0', backend)
  const notifications: string[][] = []
  store.onPatch((_next, keys) => notifications.push([...keys]))

  // Starts without nativeExtensionRevision; moving a key saved in only one harness initializes revision to 1.
  store.patch({ mcpEnabled: { b: true } }, { from: 'managed:user:a', to: 'managed:user:b' })
  expect(store.getAll().nativeExtensionRevision).toBe(1)
  expect(store.getAll().nativeExtensionChoices).toEqual({
    claude: { 'managed:user:b': false, 'mcp:keep': true },
    opencode: { 'mcp:other': true }
  })
  expect(Object.hasOwn(store.getAll().nativeExtensionChoices!.opencode!, 'managed:user:b')).toBe(
    false
  )
  expect(notifications.at(-1)).toEqual([
    'mcpEnabled',
    'nativeExtensionChoices',
    'nativeExtensionRevision'
  ])

  // Subsequent deletion increments existing revision (1 -> 2).
  store.patch({ mcpEnabled: {} }, { from: 'managed:user:b' })
  expect(store.getAll().nativeExtensionRevision).toBe(2)
  expect(store.getAll().nativeExtensionChoices).toEqual({
    claude: { 'mcp:keep': true },
    opencode: { 'mcp:other': true }
  })

  // Moving a key absent from every harness leaves revision, choices, and changedKeys untouched.
  store.patch({ mcpEnabled: { c: true } }, { from: 'managed:user:absent', to: 'managed:user:c' })
  expect(store.getAll().nativeExtensionRevision).toBe(2)
  expect(store.getAll().nativeExtensionChoices).toEqual({
    claude: { 'mcp:keep': true },
    opencode: { 'mcp:other': true }
  })
  expect(Object.hasOwn(store.getAll().nativeExtensionChoices!.claude!, 'managed:user:c')).toBe(
    false
  )
  expect(notifications.at(-1)).toEqual(['mcpEnabled'])

  // Regular patch without movedChoice works when nativeExtensionChoices is populated.
  store.patch({ language: 'English' })
  expect(store.getAll().language).toBe('English')
  expect(store.getAll().nativeExtensionRevision).toBe(2)
})
