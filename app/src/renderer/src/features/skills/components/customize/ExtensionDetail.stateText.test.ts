// 0367 AT-03 · R-03 — 플러그인 상세는 상태를 보조 줄에서 한 번만 말한다. 본문은 연결 상태 · 제한 · 저장 실패가 무엇이든 같다
// (보호 시험 · 설계 턴 작성, 구현자 수정 불가).
//
// 진짜 플러그인 화면(목록 → 항목 → 우측 상세)을 가짜 DOM 에 띄우고 한국어 글을 그대로 읽는다. 흉내는 IPC 뿐이다.
// - 본문 = 상세 패널에서 머리(아이콘 · 제목 · 보조 줄 · 조작)를 뺀 글.
// - 저장 실패는 화면의 글이 아니라 토스트가 알린다.

import { createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { StateCreator } from 'zustand/vanilla'
import type { ProviderConnectionInfo } from '../../../../../../shared/ipc'
import type { NativeResource } from '../../../../../../shared/native-resources'
import { errorToastStore } from '../../../../shared/errors/errorToastStore'
import { installFakeDom, type FakeDom } from '../../../../shared/ui/renderHarness.testfixture'
import { ExtensionsCatalogView } from './ExtensionsCatalogView'

vi.mock('react', async (original) => ({
  ...(await original<typeof import('react')>()),
  ...(await import('../../../../shared/ui/renderHarness.testfixture')).fakeHooks,
  useId: () => 'state-text'
}))
vi.mock(
  'react-dom',
  async () => (await import('../../../../shared/ui/renderHarness.testfixture')).fakeReactDom
)
// 진짜 store 의 동작과 구독을 쓰고 React 이음새만 하네스에 맞춘다.
vi.mock('zustand', async (original) => {
  const actual = await original<typeof import('zustand')>()
  const { fakeHooks } = await import('../../../../shared/ui/renderHarness.testfixture')
  const create = (initializer?: StateCreator<unknown>): unknown => {
    if (!initializer) return create
    const store = actual.createStore(initializer)
    return Object.assign(
      (selector: (state: unknown) => unknown = (state) => state) =>
        fakeHooks.useSyncExternalStore(store.subscribe, () => selector(store.getState())),
      store
    )
  }
  return { ...actual, create }
})
vi.mock('../../../../shared/i18n', async (original) => {
  const source = await original<typeof import('../../../../shared/i18n')>()
  return { ...source, useI18n: () => ({ tr: source.i18n.t.bind(source.i18n), locale: 'ko' }) }
})
vi.mock('react-router-dom', () => ({ useNavigate: () => vi.fn() }))
const api = vi.hoisted(() => ({
  read: vi.fn(),
  write: vi.fn(),
  providers: vi.fn(),
  mcpList: vi.fn()
}))
vi.mock('../../../../shared/api/ipc', async (original) => ({
  ...(await original<typeof import('../../../../shared/api/ipc')>()),
  skillApi: { list: async () => [] },
  mcpApi: { list: api.mcpList },
  providerApi: { state: api.providers, onState: () => () => {} },
  sessionApi: {
    globalExtensions: api.read,
    setGlobalExtension: api.write,
    onExtensionsChanged: () => () => undefined
  }
}))

const REFUSED = '서버가 연결을 거부했다'
/** 항목이 놓일 수 있는 상태 — 하네스 항목과, 내장 서비스면 그 호스트 연결. */
const STATES = {
  연결됨: { status: 'connected' },
  '연결 실패': { status: 'failed' },
  '세션에서 실패': {
    status: 'configured',
    observations: [{ sessionId: 's', status: 'failed', reason: REFUSED }]
  },
  '인증 필요': { status: 'needs-auth' },
  '연결 중': { status: 'pending' },
  꺼짐: { status: 'disabled', selected: false, enabled: false },
  '바꿀 수 없음': { status: 'failed', canToggle: false },
  '사유가 있는 제한': { status: 'failed', canToggle: false, controlReason: REFUSED }
} satisfies Record<string, Partial<NativeResource>>
type StateName = keyof typeof STATES
const HOST: Partial<Record<StateName, ProviderConnectionInfo>> = {
  '연결 실패': { state: 'failed', message: REFUSED },
  '세션에서 실패': { state: 'idle', message: null },
  '연결 중': { state: 'checking', message: null }
}

const ITEMS = {
  '하네스 MCP': { tab: 2, row: 'claude:docs', id: 'docs', managedSource: undefined },
  '사용자 MCP': {
    tab: 2,
    row: 'github',
    id: 'managed:user:github',
    managedSource: { kind: 'user', sourceId: 'github' }
  },
  '내장 서비스': {
    tab: 0,
    row: 'service',
    id: 'managed:builtin:service',
    managedSource: { kind: 'builtin', sourceId: 'service' }
  }
} as const
type ItemName = keyof typeof ITEMS

let dom: FakeDom
beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe = vi.fn()
      disconnect = vi.fn()
    }
  )
  api.write.mockReset()
  errorToastStore.setState({ toasts: [] })
})
afterEach(() => {
  dom.unmount()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const flush = async (): Promise<void> => {
  for (let i = 0; i < 30; i++) await Promise.resolve()
  dom.act(() => {})
}

/** 항목 하나를 그 상태로 두고 우측 상세를 연다. */
async function open(item: ItemName, state: StateName): Promise<void> {
  const { tab, row, id, managedSource } = ITEMS[item]
  const resource = {
    id,
    name: row,
    kind: 'mcp',
    enabled: true,
    selected: true,
    canToggle: true,
    canOpen: false,
    managedSource,
    ...STATES[state]
  }
  // 관리 항목은 두 하네스가 저마다 상태를 낸다 — 같은 말이 하네스 수만큼 되풀이되던 자리다.
  api.read.mockImplementation(async (backend: string) => ({
    state: 'connected',
    items: managedSource || backend === 'claude' ? [resource] : []
  }))
  api.mcpList.mockResolvedValue([
    {
      id: 'github',
      name: 'github',
      description: '이슈를 읽고 쓴다',
      transport: 'stdio',
      enabled: true,
      command: 'npx',
      args: [],
      authEnvKey: null,
      url: null,
      hasAuth: false
    }
  ])
  api.providers.mockResolvedValue({
    providers: [
      {
        id: 'service',
        label: 'service',
        kind: 'service',
        authScheme: 'login-free',
        auth: [],
        activeAuthKind: null,
        // 로그인 프리의 상태는 호스트 연결을 따른다.
        status: state === '연결됨' ? 'valid' : 'none',
        tools: ['mcp__service-tools__search'],
        principal: null,
        expiresAt: null,
        origin: '',
        connection: HOST[state] ?? { state: 'connected', message: null }
      }
    ],
    step: null
  })
  dom = installFakeDom({ innerWidth: 1280, innerHeight: 900 })
  dom.render(createElement(ExtensionsCatalogView))
  await flush()
  dom.click(dom.queryAll('[role="tab"]')[tab]!)
  await flush()
  dom.click(
    dom
      .query(`[data-extensions-row="${row}"]`)!
      .querySelectorAll('[type="button"]')
      .find((node) => node.props.role !== 'switch')!
  )
  dom.frame()
  dom.advance(200)
  await flush()
}
const panelText = (): string => dom.query('[data-extension-detail-panel]')!.textContent
const header = (): string => dom.query('[data-plugin-detail-header]')!.textContent
const meta = (): string => dom.query('[data-plugin-detail-meta]')!.textContent
const body = (): string => panelText().slice(panelText().indexOf(header()) + header().length)

describe.each(Object.keys(ITEMS) as ItemName[])('0367 AT-03 플러그인 상세 — %s', (item) => {
  it('본문은 상태가 무엇이든 같다 — 상태는 보조 줄이 말한다', async () => {
    await open(item, '연결됨')
    const settled = body()
    const seen = new Set([meta()])
    for (const state of Object.keys(STATES) as StateName[]) {
      dom.unmount()
      await open(item, state)
      expect(body(), state).toBe(settled)
      seen.add(meta())
    }
    // 보조 줄은 상태를 가른다 — 본문에서 지운 말이 화면에서 사라진 것이 아니다.
    expect(seen.size).toBeGreaterThan(1)
  })

  it('실패했다는 말은 패널에 한 번이다', async () => {
    await open(item, '연결 실패')
    expect(panelText().split('실패')).toHaveLength(2)
    expect(meta()).toContain('실패')
    expect(panelText()).not.toContain('다시 시도')
    expect(panelText()).not.toContain(REFUSED)
  })

  it('저장하지 못하면 본문은 그대로이고 토스트가 알린다', async () => {
    await open(item, '연결됨')
    const settled = body()
    api.write.mockRejectedValue(new Error('쓰지 못했다'))
    dom.click(dom.query('[data-plugin-detail-actions]')!.querySelector('[role="switch"]')!)
    await flush()
    expect(api.write).toHaveBeenCalled()
    expect(body()).toBe(settled)
    expect(errorToastStore.getState().toasts).toMatchObject([{ detail: '쓰지 못했다' }])
  })
})
