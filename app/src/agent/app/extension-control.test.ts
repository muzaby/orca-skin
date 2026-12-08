import { expect, it, vi } from 'vitest'
import { extensionControl } from './extension-control'
import { createSettingsMirror } from './agent-host/settings-mirror'
import { createPeerLink } from '../../node/infra/ipc/peer-link'
import { createPeerLoopback } from '../../node/infra/ipc/peer-loopback.testfixture'
import { SettingsSchema, type Settings } from '../../node/shared/protocol'

// 데이터 호스트 자리 — 확장 선택 쓰기를 받아 개정을 올리고, **답하기 전에** 바뀐 설정을 패치 통지로 알린다.
// 실제 설정 저장소가 요청을 합쳐 쓰고 같은 순서로 알리는지는 데이터 쪽
// `src/data/app/data-host/agent-link.extension-control.test.ts` 가 본다.
function fakeDataHost(): {
  link: ReturnType<typeof createPeerLink<'data'>>
  state: { settings: Settings; fail: boolean }
} {
  const state = { settings: SettingsSchema.parse({ language: 'before' }), fail: false }
  const link: ReturnType<typeof createPeerLink<'data'>> = createPeerLink({
    side: 'data',
    onNotify: vi.fn(),
    onRequest(method, payload) {
      if (method !== 'data.write') throw new Error(`unexpected request: ${method}`)
      const { op, args } = payload as { op: string; args: [string, string, boolean] }
      if (op !== 'setNativeExtensionChoice') throw new Error(`unexpected op: ${op}`)
      if (state.fail) throw new Error('disk full')
      const [backend, key, enabled] = args
      const choices = state.settings.nativeExtensionChoices ?? {}
      const revision = (state.settings.nativeExtensionRevision ?? 0) + 1
      state.settings = {
        ...state.settings,
        nativeExtensionChoices: {
          ...choices,
          [backend]: { ...choices[backend as 'claude'], [key]: enabled }
        },
        nativeExtensionRevision: revision
      }
      link.notify('settings.patch', {
        settings: state.settings,
        changedKeys: ['nativeExtensionChoices', 'nativeExtensionRevision']
      })
      return revision
    }
  })
  link.onConnected(() => link.notify('settings.snapshot', state.settings))
  return { link, state }
}

it('merges concurrent per-harness saves on the data host and publishes each durable revision before replying', async () => {
  const host = fakeDataHost()
  const mirror = createSettingsMirror({ requestWrite: vi.fn() })
  const agent = createPeerLink({
    side: 'agent',
    onRequest: vi.fn(),
    onNotify(method, value) {
      if (method === 'settings.snapshot') mirror.applySnapshot(value)
      if (method === 'settings.patch') mirror.applyPatch(value)
    }
  })
  const control = extensionControl({
    get: () => mirror.getAll().nativeExtensionChoices,
    setChoice: (backend, key, enabled) =>
      agent.request('data.write', { op: 'setNativeExtensionChoice', args: [backend, key, enabled] })
  })
  const ports = createPeerLoopback()
  host.link.attach(ports.data)
  agent.attach(ports.agent)
  await vi.waitFor(() => expect(mirror.ready()).toBe(true))
  await Promise.all([
    control.setGlobal('claude', 'mcp:same', true),
    control.setGlobal('opencode', 'mcp:same', false),
    control.setGlobal('claude', 'managed:user:same', false)
  ])
  // 답이 돌아온 뒤에는 사본이 이미 마지막 개정이다 — 선택은 사본(통지)에서만 읽는다.
  expect(mirror.getAll().nativeExtensionRevision).toBe(3)
  expect(control.global('claude')).toEqual({ 'mcp:same': true, 'managed:user:same': false })
  expect(control.global('opencode')).toEqual({ 'mcp:same': false })
  host.state.fail = true
  await expect(control.setGlobal('claude', 'mcp:same', false)).rejects.toThrow('disk full')
  // 저장이 실패하면 사본도 바뀌지 않는다.
  expect(mirror.getAll().nativeExtensionRevision).toBe(3)
  expect(control.global('claude')).toEqual({ 'mcp:same': true, 'managed:user:same': false })
})
