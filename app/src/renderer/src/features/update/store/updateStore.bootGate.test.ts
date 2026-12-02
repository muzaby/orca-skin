import { afterEach, expect, it, vi } from 'vitest'
vi.hoisted(() => {
  vi.stubGlobal('__APP_VERSION__', '0.0.0')
})
import { initUpdate, updateActions, useUpdateStore } from './updateStore'

afterEach(() => vi.unstubAllGlobals())

it.each([true, false])('0304 update lookup waits for readiness (%s)', async (success) => {
  let ready!: () => void
  let fail!: (reason: Error) => void
  const pending = new Promise<void>((resolve, reject) => {
    ready = resolve
    fail = reject
  })
  const next = {
    status: 'idle' as const,
    currentVersion: '3.4.5',
    boot: 'open' as const,
    canInstall: false
  }
  const state = vi.fn().mockResolvedValue(next)
  useUpdateStore.setState({ dummyMode: false, actionError: null })
  vi.stubGlobal('window', { oo: { boot: { whenReady: () => pending }, update: { state } } })
  const initialized = initUpdate()
  expect(state).not.toHaveBeenCalled()
  await Promise.resolve()
  await Promise.resolve()
  expect(state).not.toHaveBeenCalled()
  if (success) ready()
  else fail(new Error('boot failed'))
  await initialized
  expect(state).toHaveBeenCalledTimes(success ? 1 : 0)
  expect(useUpdateStore.getState().actionError).toBeNull()
  if (success) expect(useUpdateStore.getState().state).toEqual(next)
})

// 0336 AC15 — 렌더러의 부팅 게이트 값: 처음 pending, 셸 판정을 읽지 못하면 연다, 더미 리셋은 연다.
it('0336 starts with the boot gate pending until the shell answers', () => {
  expect(useUpdateStore.getInitialState().state.boot).toBe('pending')
})

it('0336 opens the boot gate when the state lookup fails after readiness', async () => {
  useUpdateStore.setState({
    dummyMode: false,
    actionError: null,
    state: { ...useUpdateStore.getInitialState().state, boot: 'pending' }
  })
  vi.stubGlobal('window', {
    oo: {
      boot: { whenReady: () => Promise.resolve() },
      update: { state: () => Promise.reject(new Error('lookup failed')) }
    }
  })
  await initUpdate()
  expect(useUpdateStore.getState().state.boot).toBe('open')
  expect(useUpdateStore.getState().actionError).toEqual({ raw: 'lookup failed' })
})

it('0336 keeps the boot gate as the shell reports it', async () => {
  useUpdateStore.setState({ dummyMode: false, actionError: null })
  vi.stubGlobal('window', {
    oo: {
      boot: { whenReady: () => Promise.resolve() },
      update: {
        state: () =>
          Promise.resolve({
            status: 'downloading',
            currentVersion: '1',
            boot: 'installing',
            canInstall: true
          })
      }
    }
  })
  await initUpdate()
  expect(useUpdateStore.getState().state.boot).toBe('installing')
})

it('0336 resets the dummy update to an open boot gate', () => {
  updateActions.setDummy(true)
  expect(useUpdateStore.getState().state.boot).toBe('open')
  updateActions.setDummy(false)
  expect(useUpdateStore.getState().state).toMatchObject({ status: 'idle', boot: 'open' })
})
