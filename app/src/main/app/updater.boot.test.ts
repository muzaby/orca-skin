// 0336 EP-08 — 컨트롤러의 부팅 게이트 상태: 초기 pending · setBootGate 알림 · 다른 patch 의 보존 ·
// 다운로드 실패 뒤 available 복귀(D-011).
import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest'
import type { UpdateState } from '../../shared/ipc'

const sent = vi.hoisted(() => ({ states: [] as UpdateState[] }))
vi.mock('electron', () => ({ app: { getVersion: () => '1.2.3', isPackaged: true } }))
vi.mock('../../node/infra/config/oo-config', () => ({ getOoConfig: () => ({}) }))
vi.mock('../../node/infra/ipc/send', () => ({
  broadcastUpdateState: (state: UpdateState) => sent.states.push(state),
  broadcastUpdateProgress: () => {}
}))

import { UpdateController } from './updater'

type Listener = (...args: unknown[]) => void
interface FakeUpdater {
  autoDownload: boolean
  autoInstallOnAppQuit: boolean
  listeners: Map<string, Listener>
  on(event: string, listener: Listener): FakeUpdater
  checkForUpdates: Mock<() => Promise<unknown>>
  downloadUpdate: Mock<() => Promise<unknown>>
  quitAndInstall: Mock<(isSilent?: boolean, isForceRunAfter?: boolean) => void>
}
function fakeUpdater(): FakeUpdater {
  const listeners = new Map<string, Listener>()
  return {
    autoDownload: true,
    autoInstallOnAppQuit: true,
    listeners,
    on(event, listener) {
      listeners.set(event, listener)
      return this
    },
    checkForUpdates: vi.fn(async (): Promise<unknown> => undefined),
    downloadUpdate: vi.fn(async (): Promise<unknown> => undefined),
    quitAndInstall: vi.fn<(isSilent?: boolean, isForceRunAfter?: boolean) => void>()
  }
}

function controller(): { updates: UpdateController; updater: ReturnType<typeof fakeUpdater> } {
  const updater = fakeUpdater()
  const updates = new UpdateController({
    updater,
    restartGateState: () => ({
      isGenerating: false,
      activeToolCallCount: 0,
      activeDbWriteCount: 0,
      isIndexing: false
    }),
    prepareForUpdateInstall: () => {}
  })
  return { updates, updater }
}

beforeEach(() => {
  sent.states.length = 0
})

describe('0336 UpdateController 부팅 게이트 상태', () => {
  it('처음에는 boot=pending 이고 electron-updater 자동 다운로드는 계속 꺼져 있다', () => {
    const { updates, updater } = controller()
    expect(updates.getState().boot).toBe('pending')
    expect(updater.autoDownload).toBe(false)
    expect(updater.autoInstallOnAppQuit).toBe(false)
  })

  it('setBootGate 는 boot 를 바꾸고 알리며, 같은 값은 다시 알리지 않는다', () => {
    const { updates } = controller()
    updates.setBootGate('installing')
    expect(updates.getState().boot).toBe('installing')
    expect(sent.states.at(-1)?.boot).toBe('installing')
    const count = sent.states.length
    updates.setBootGate('installing')
    expect(sent.states).toHaveLength(count)
    updates.setBootGate('open')
    expect(sent.states.at(-1)?.boot).toBe('open')
  })

  it('다른 상태 변화는 boot 를 보존한다', () => {
    const { updates, updater } = controller()
    updates.setBootGate('open')
    updater.listeners.get('update-available')?.({ version: '2.0.0' })
    expect(updates.getState()).toMatchObject({ status: 'available', boot: 'open' })
    updates.refreshGate()
    expect(updates.getState().boot).toBe('open')
  })

  it('restoreAvailable 은 오류 화면 없이 available 로 되돌리고 lastError 만 남긴다', async () => {
    const { updates, updater } = controller()
    updater.listeners.get('update-available')?.({ version: '2.0.0' })
    updater.downloadUpdate.mockRejectedValueOnce(new Error('net down'))
    const result = await updates.download()
    expect(result.ok).toBe(false)
    expect(updates.getState()).toMatchObject({ status: 'error', error: 'net down' })
    updates.restoreAvailable('restored: net down')
    const after = updates.getState()
    expect(after).toMatchObject({ status: 'available', lastError: 'restored: net down' })
    expect(after.error).toBeUndefined()
    expect(after.progress).toBeUndefined()
    expect(after.availableVersion).toBe('2.0.0')
  })

  it('restoreAvailable 에 문구가 없으면 이전 lastError 를 지우지 않는다', () => {
    const { updates, updater } = controller()
    updater.listeners.get('error')?.(new Error('older'))
    updates.restoreAvailable('')
    expect(updates.getState()).toMatchObject({ status: 'available', lastError: 'older' })
  })
})
