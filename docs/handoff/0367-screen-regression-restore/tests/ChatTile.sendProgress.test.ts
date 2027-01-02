// 0367 AT-01 · AT-02 — 보낸 순간부터 스피너와 상태 표시가 마지막 답변 바로 아래에 보이고, 사용자 메시지 버블 아래에는 전송 상태
// 글이 없다(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
//
// 실제 화면 store 의 보내기 · 수신 → `ChatTile` → 하네스 타임라인 → 가상 목록을 가짜 DOM 에 그린다. 흉내는 스크롤 제어기와
// transcript 밖의 자식(제목 줄 · 입력창 · 우측 패널)뿐이다. 글은 한국어 화면 그대로 본다.

import { createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { i18n } from '../../../shared/i18n'
import {
  installFakeDom,
  type FakeDom,
  type FakeNode
} from '../../../shared/ui/renderHarness.testfixture'
import { chatActions, ingestChatEvent, useChatStore } from '../store/chatStore'
import { flushRaf, installChatStoreHarness } from '../store/chatStore.testHarness'
import { ChatTile } from './ChatTile'

vi.mock('react', async (original) => ({
  ...(await original<typeof import('react')>()),
  ...(await import('../../../shared/ui/renderHarness.testfixture')).fakeHooks,
  useId: () => 'send-progress'
}))
vi.mock('zustand', async (original) => {
  const { createFakeZustand } = await import('./transcript/viewportTestBridge.testfixture')
  return createFakeZustand(original)
})
vi.mock('zustand/react/shallow', () => ({
  useShallow: <T, U>(select: (state: T) => U) => select
}))
vi.mock('@tanstack/react-virtual', async () => {
  const { useRealVirtualizerWithFakeHooks } =
    await import('./transcript/viewportTestBridge.testfixture')
  return { useVirtualizer: useRealVirtualizerWithFakeHooks }
})
vi.mock('../../../shared/i18n', async (original) => {
  const source = await original<typeof import('../../../shared/i18n')>()
  return { ...source, useI18n: () => ({ tr: source.i18n.t.bind(source.i18n), locale: 'ko' }) }
})
// 두 번째 전송부터 앵커가 선다 — 여기서는 앵커가 선 화면만 본다(앵커를 세우는 규칙은 `useScrollAnchor` 의 것이다).
vi.mock('./transcript/HarnessScrollController', () => ({
  HarnessScrollController: ({ children }: { children: (scroll: unknown) => unknown }) =>
    children({ scrollRef, contentRef: { current: null }, onScroll: () => {}, anchored: true })
}))
vi.mock('./ChatTitleBar', () => ({ ChatTitleBar: () => null }))
vi.mock('./transcript/LineageBanner', () => ({ LineageBanner: () => null }))
vi.mock('./Composer', () => ({ Composer: () => null }))
vi.mock('./rightpanel/RightPanelFrame', () => ({ RightPanelFrame: () => null }))

const NOW = Date.UTC(2026, 0, 2, 3, 4)
const VIEWPORT = 600
const SCREENS = [
  ['claude', 'code'],
  ['claude', 'work'],
  ['opencode', 'code']
] as const

const scrollRef: { current: FakeNode | null } = { current: null }
let dom: FakeDom
beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(NOW)
})
afterEach(() => {
  dom.unmount()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

/** 한 번 묻고 답한 저장된 대화를 보고 있다. */
function open(backend: 'claude' | 'opencode', agentKind: 'code' | 'work'): void {
  installChatStoreHarness({
    backend,
    agentKind,
    messages: [
      { id: 'u:1', role: 'user', createdAt: NOW, parts: [{ type: 'text', text: '첫 질문' }] },
      { id: 'a:1', role: 'assistant', createdAt: NOW, parts: [{ type: 'text', text: '첫 답' }] }
    ]
  })
  const { oo } = window as unknown as { oo: unknown }
  dom = installFakeDom({
    innerWidth: 900,
    innerHeight: VIEWPORT,
    layout: () => ({ rect: { top: 0, left: 0, width: 600, height: 40 } })
  })
  Object.assign(window, { oo })
  Object.assign(document, { fonts: { addEventListener: vi.fn(), removeEventListener: vi.fn() } })
  vi.stubGlobal('getComputedStyle', () => ({ lineHeight: '22px', fontSize: '14px' }))
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe = vi.fn()
      unobserve = vi.fn()
      disconnect = vi.fn()
    }
  )
  dom.render(createElement(ChatTile, { canAbort: false, backendLabel: backend }))
  Object.assign(scrollRef.current!, { clientHeight: VIEWPORT })
}

const send = (text: string): void => dom.act(() => void chatActions.send(text))
const ingest = (...events: Array<Record<string, unknown>>): void =>
  dom.act(() => {
    for (const event of events) ingestChatEvent({ sessionId: 's', ...event } as never)
    flushRaf()
  })
const state = (value: 'running' | 'idle', stopReason?: string): Record<string, unknown> => ({
  type: 'session.state',
  acp: { sessionUpdate: 'state_update', state: value, ...(stopReason ? { stopReason } : {}) }
})
const activity = (
  revision: number,
  waitPhase?: Record<string, unknown>
): Record<string, unknown> => ({
  type: 'session.activity',
  oo: {
    activity: {
      sessionId: 's',
      revision,
      foreground: 'preparing',
      transport: 'idle',
      queuedCount: 0,
      deliveryPendingCount: 0,
      residualCount: 0,
      backgroundTaskCount: 0,
      waitPhase
    }
  }
})
const sentMessage = (): { id: string; clientId?: string; pending?: boolean } =>
  useChatStore.getState().sessions.s!.session.messages.at(-1)! as never
const accepted = (text: string): Record<string, unknown> => ({
  type: 'prompt.accepted',
  acp: { messageId: 'native-2' },
  oo: { ids: [sentMessage().clientId], messageKey: 'u:2', rowId: 2, createdAt: NOW, text }
})
const answer = (text: string): Record<string, unknown> => ({
  type: 'session.message',
  acp: { sessionUpdate: 'agent_message', messageId: 'a-2', content: [{ type: 'text', text }] },
  oo: { messageKey: 'a:2' }
})

// ── 화면 읽기
/** 답변의 진행 표시 — 상태 글 한 줄이고 하네스의 스피너가 든다. */
const status = (): FakeNode | null => dom.query('[aria-live="polite"]')
const spinner = (): FakeNode | null =>
  status()?.querySelector('[data-spark-spinner]') ??
  status()?.querySelector('[data-component="opencode-spinner"]') ??
  null
const rows = (): FakeNode[] =>
  dom
    .queryAll('[data-index]')
    .sort((a, b) => Number(a.props['data-index']) - Number(b.props['data-index']))
const screenText = (): string => dom.query('[data-transcript-viewport]')!.textContent
/** 화면에 위에서 아래로 선 차례. */
const order = (...texts: string[]): string[] =>
  [...texts].sort((a, b) => screenText().lastIndexOf(a) - screenText().lastIndexOf(b))

describe.each(SCREENS)('0367 AT-01 보내기 진행 표시 (%s/%s)', (backend, agentKind) => {
  it('보낸 순간 스피너와 상태 표시가 서고 끝날 때까지 이어진다', () => {
    open(backend, agentKind)
    expect(status()).toBeNull()

    send('둘째 질문')
    expect(spinner()).not.toBeNull()

    ingest(activity(1, { kind: 'history' }))
    expect(status()!.textContent).toContain('이전 대화를 확인하는 중…')
    ingest(accepted('둘째 질문'))
    expect(spinner()).not.toBeNull()
    ingest(state('running'), answer('둘째 답'))
    expect(spinner()).not.toBeNull()

    ingest(state('idle', 'end_turn'))
    expect(status()).toBeNull()
  })

  it('사용자 메시지 버블 아래에 전송 상태를 말하는 글이 없다 — 확인 전후의 메시지가 같다', () => {
    open(backend, agentKind)
    send('둘째 질문')
    const before = rows().at(-1)!
    expect(sentMessage().pending).toBe(true)
    expect(before.textContent).toContain('둘째 질문')
    const text = before.textContent

    ingest(accepted('둘째 질문'))
    expect(sentMessage()).toMatchObject({ id: 'u:2' })
    expect(sentMessage().pending).toBeUndefined()
    expect(rows().at(-1)!.textContent).toBe(text)
  })

  it('다시 시도 중이면 몇 번째인지와 사유가 상태 표시 위에 보이고, 답변이 시작되면 사라진다', () => {
    open(backend, agentKind)
    send('둘째 질문')
    const retrying = i18n.t('errors.retrying', { attempt: 1, max: 3 })
    ingest({
      type: 'session.notice',
      oo: {
        retry: {
          attempt: 1,
          maxRetries: 3,
          error: { category: 'network_error', message: '연결', retryable: true }
        }
      }
    })
    expect(screenText()).toContain(retrying)
    expect(order(status()!.textContent, retrying)).toEqual([retrying, status()!.textContent])

    ingest(state('running'))
    expect(screenText()).not.toContain(retrying)
    expect(spinner()).not.toBeNull()
  })

  it('보내지 못하면 스피너가 사라지고 오류가 보인다', () => {
    open(backend, agentKind)
    send('둘째 질문')
    ingest({
      type: 'prompt.cancelled',
      oo: {
        ids: [sentMessage().clientId],
        error: { category: 'network_error', message: '보내지 못했다', retryable: false }
      }
    })
    expect(status()).toBeNull()
    expect(dom.query('[data-transcript-error]')!.textContent).toContain('보내지 못했다')
  })
})

describe('0367 AT-02 진행 표시의 자리 (Claude)', () => {
  const spacer = (): FakeNode => dom.query('[data-reserve-spacer]')!

  it.each(['code', 'work'] as const)(
    '여백은 진행 표시 위가 아니라 아래에 남는다 — 답변이 없을 때도, 이어질 때도 (%s)',
    (agentKind) => {
      open('claude', agentKind)
      const viewport = dom.query('[data-transcript-viewport]')!
      const check = (): void => {
        // 여백은 하단 묶음의 최소 높이다 — 고정 높이로 진행 표시를 밀어내지 않는다.
        expect(spacer().props.style).toEqual({ minHeight: expect.any(Number) })
        expect((spacer().props.style as { minHeight: number }).minHeight).toBeGreaterThan(0)
        expect(spacer().contains(status()!)).toBe(true)
        expect(viewport.children.at(-1)).toBe(spacer())
      }
      send('둘째 질문')
      check()
      ingest(accepted('둘째 질문'), state('running'), answer('둘째 답'))
      check()
      // 답변이 끝나도 여백은 다음 메시지까지 남는다.
      ingest(state('idle', 'end_turn'))
      expect((spacer().props.style as { minHeight: number }).minHeight).toBeGreaterThan(0)
      expect(spacer().children).toHaveLength(0)
    }
  )

  it.each(['code', 'work'] as const)(
    '진행 표시는 답변 바로 뒤에 서고, 다음 차례를 기다리는 메시지와 오류는 그 아래에 선다 (%s)',
    (agentKind) => {
      open('claude', agentKind)
      send('둘째 질문')
      ingest(accepted('둘째 질문'), state('running'), answer('둘째 답'))
      send('기다리는 질문')
      ingest({
        type: 'session.state',
        oo: { error: { category: 'network_error', message: '끊겼다', retryable: false } }
      })
      const now = status()!.textContent
      expect(order('끊겼다', '기다리는 질문', now, '둘째 답')).toEqual([
        '둘째 답',
        now,
        '기다리는 질문',
        '끊겼다'
      ])
    }
  )
})
