// 에이전트 호스트 시험이 데이터 호스트의 제품(SettingsStore·DB·핸들러)을 열지 않고 데이터 피어를
// 흉내 내는 자리(0341). 에이전트가 실제로 읽는 것은 데이터 호스트가 보낸 **사본**(`SettingsMirror`)과
// 피어 요청의 **응답**(`DataPort`)뿐이다 — 이 파일은 그 둘을 에이전트 쪽 제품(`createSettingsMirror`)과
// 계약 표본으로만 채운다.

import type { Settings } from '../../node/shared/protocol'
import { createSettingsMirror, type SettingsMirror } from './agent-host/settings-mirror'

export interface SeededSettings extends SettingsMirror {
  // 데이터 호스트가 쓰기를 반영해 보낸 `settings.patch` 통지 — 바뀐 뒤의 **전체**를 준다.
  publish(next: Partial<Settings>): void
}

// 데이터 호스트가 첫 연결에 보낸 `settings.snapshot` 을 받은 뒤의 사본.
export function seededSettings(initial: Partial<Settings> = {}): SeededSettings {
  const mirror = createSettingsMirror({ requestWrite: async () => undefined })
  mirror.applySnapshot(initial)
  return Object.assign(mirror, {
    publish(next: Partial<Settings>): void {
      mirror.applyPatch({ settings: next, changedKeys: Object.keys(next) })
    }
  })
}

export interface FakeNativeChoices {
  getAll(): Settings
  // 데이터 호스트가 선택을 저장하고 낸 통지까지 반영한 revision 을 돌려준다.
  setNativeExtensionChoice(backend: 'claude' | 'opencode', key: string, enabled: boolean): number
}

// 확장 선택의 저장·통지 왕복 — 저장은 데이터 호스트 몫이고 에이전트는 통지로 바뀐 사본을 읽는다.
export function fakeNativeChoices(initial: Partial<Settings> = {}): FakeNativeChoices {
  const settings = seededSettings(initial)
  return {
    getAll: () => settings.getAll(),
    setNativeExtensionChoice(backend, key, enabled) {
      const current = settings.getAll()
      const choices = current.nativeExtensionChoices ?? {}
      const revision = (current.nativeExtensionRevision ?? 0) + 1
      settings.publish({
        ...current,
        nativeExtensionChoices: { ...choices, [backend]: { ...choices[backend], [key]: enabled } },
        nativeExtensionRevision: revision
      })
      return revision
    }
  }
}
