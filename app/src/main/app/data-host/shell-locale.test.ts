import { describe, expect, it } from 'vitest'
import { HostToShellSchema, type HostToShell } from '../../../shared/host-protocol'
import type { SettingsPatchListener } from '../../infra/settings-store'
import { shellReadyMessage, watchShellLocale } from './shell-locale'

// 0324 EP-14 — 셸의 UI 언어 사본은 데이터 호스트의 설정 패치에서 온다.
describe('셸 UI 언어 사본 알림', () => {
  it('uiLocale 이 바뀐 패치만 셸에 알린다', () => {
    let listener!: SettingsPatchListener
    const sent: HostToShell[] = []
    watchShellLocale({ onPatch: (next) => (listener = next) }, (message) => sent.push(message))
    listener({ uiLocale: 'en' } as never, ['theme'])
    expect(sent).toEqual([])
    listener({ uiLocale: 'en' } as never, ['theme', 'uiLocale'])
    expect(sent).toEqual([{ type: 'shell.mirror', mirror: { uiLocale: 'en' } }])
  })
})

// 0336 EP-06 — 준비 메시지는 셸 부팅 게이트가 읽을 자동 업데이트 모드를 싣는다.
describe('데이터 호스트 준비 메시지', () => {
  it.each([false, true])('autoUpdate=%s 를 그대로 싣고 셸 스키마를 통과한다', (autoUpdate) => {
    const message = shellReadyMessage({ uiLocale: 'en', autoUpdate })
    expect(message).toEqual({ type: 'ready', mirror: { uiLocale: 'en' }, autoUpdate })
    expect(HostToShellSchema.parse(message)).toEqual(message)
  })
})
