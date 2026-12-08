// 0341 settings 계약 — 노드(생산): 저장 문서를 실제 스키마로 파싱하면 계약 표본이 말하는 설정 스냅샷이 나온다.
import { expect, it } from 'vitest'
import {
  SETTINGS_CASES,
  SETTINGS_DEFAULTS,
  settingsCase,
  type SettingsCaseName
} from '../../shared/contract-settings.testfixture'
import { SettingsSchema } from './protocol'

const names = Object.keys(SETTINGS_CASES) as SettingsCaseName[]

it('빈 저장 문서는 계약 표본의 기본 스냅샷으로 채워진다', () => {
  expect(SettingsSchema.parse({})).toEqual(SETTINGS_DEFAULTS)
})

it.each(names)('저장 문서 %s 는 표본의 스냅샷으로 파싱된다', (name) => {
  expect(SettingsSchema.parse(SETTINGS_CASES[name].input)).toEqual(settingsCase(name))
})

it('자동 업데이트는 미지정·잘못된 값이면 켜짐이고 저장된 꺼짐만 꺼짐이다', () => {
  expect(SettingsSchema.parse({}).autoUpdate).toBe(true)
  expect(SettingsSchema.parse({ autoUpdate: 'yes' }).autoUpdate).toBe(true)
  expect(SettingsSchema.parse({ autoUpdate: true }).autoUpdate).toBe(true)
  expect(SettingsSchema.parse({ autoUpdate: false }).autoUpdate).toBe(false)
})

// 0228 D-002 — 저장값이 없거나 손상되면 첫 실행 고정값이다.
it('마지막 에이전트 종류는 미지정·손상이면 work 이고 저장된 code 는 유지된다', () => {
  expect(SettingsSchema.parse({}).lastAgentKind).toBe('work')
  expect(SettingsSchema.parse({ lastAgentKind: 'bogus' }).lastAgentKind).toBe('work')
  expect(SettingsSchema.parse({ lastAgentKind: 'code' }).lastAgentKind).toBe('code')
})
