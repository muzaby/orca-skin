// 0336 VP-07 — RootGate 가 업데이트 상태의 부팅 게이트를 최상위 화면 판정에 넘긴다(store → rootFrame → 화면).
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { UpdateState } from '../../../shared/ipc'
const fixture = vi.hoisted(() => ({
  update: {
    status: 'idle',
    currentVersion: '1.0.0',
    boot: 'open',
    canInstall: true
  } as UpdateState
}))
vi.mock('../shared/api/ipc', () => ({ getPlatform: () => 'win32' }))
vi.mock('./WinControls', () => ({ WinControls: () => null }))
vi.mock('./AppLayout', () => ({ AppLayout: () => createElement('main', { 'data-app': '' }) }))
vi.mock('./BootFailureFrame', () => ({
  BootFailureFrame: () => createElement('p', null, 'FAILED')
}))
vi.mock('./GateFrame', () => ({ GateFrame: () => createElement('p', null, 'GATE') }))
vi.mock('./hooks/useSessionCompletion', () => ({ useSessionAttentionSubscription: () => {} }))
vi.mock('./boot/bootStore', () => ({
  bootActions: { runBoot: vi.fn() },
  useBootStore: (selector: (s: { phase: string; errorMessage: null }) => unknown) =>
    selector({ phase: 'ready', errorMessage: null })
}))
vi.mock('../features/providers/hooks/useProviderGate', () => ({
  useProviderGate: () => ({
    gate: { required: false, passed: true, bypassed: false, dailyRelogin: [] },
    resuming: false,
    providers: [],
    step: null,
    busy: false
  })
}))
vi.mock('../features/update', () => ({ useUpdateState: () => fixture.update }))
import '../shared/i18n'
import { ko } from '../shared/i18n/resources/ko'
import { RootGate } from './RootGate'

beforeEach(() => {
  fixture.update = { status: 'idle', currentVersion: '1.0.0', boot: 'open', canInstall: true }
})

describe('0336 RootGate 업데이트 부팅 게이트 배선', () => {
  it('open 이면 메인 UI 다', () => {
    expect(renderToStaticMarkup(createElement(RootGate))).toContain('data-app')
  })

  it('pending 이면 부팅이 끝났어도 대기 화면이다', () => {
    fixture.update = { ...fixture.update, boot: 'pending' }
    const html = renderToStaticMarkup(createElement(RootGate))
    expect(html).not.toContain('data-app')
    expect(html).toContain(`<span class="sr-only">${ko.boot.preparingSr}</span>`)
  })

  it('installing 이면 진행 문구가 있는 업데이트 화면이다', () => {
    fixture.update = {
      ...fixture.update,
      boot: 'installing',
      status: 'downloading',
      progress: { percent: 30 }
    }
    const html = renderToStaticMarkup(createElement(RootGate))
    expect(html).not.toContain('data-app')
    expect(html).toContain(`${ko.update.status.downloading} 30%`)
  })
})
