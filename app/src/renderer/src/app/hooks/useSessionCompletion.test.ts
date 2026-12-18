import type { TestWireEvent } from '../../../../shared/test-wire-event.testfixture'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { subscribeSessionAttention } from './useSessionCompletion'
import { chatActions, ingestChatEvent, useChatStore } from '../../features/chat/store/chatStore'
import { flushRaf, installChatStoreHarness } from '../../features/chat/store/chatStore.testHarness'
import { activitySnapshot } from '../../features/chat/activity.testfixture'
import { sessionsActions, useSessionsStore } from '../../features/sessions/store/sessionsStore'
import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { load } from 'cheerio'
import { ArcSpinner } from '../../shared/ui/ArcSpinner'
import { SessionRow } from '../../features/sessions/components/SessionRow'
import type { PermissionAction, SessionListItem } from '../../../../shared/ipc'
import {
  legacyToSessionEvent,
  channelStateEvent
} from '../../features/chat/legacySessionEvent.testfixture'
let unsubscribe: () => void
beforeEach(() => {
  installChatStoreHarness({ inflight: true })
  useSessionsStore.setState({ unseenAttention: new Map(), viewedSessionId: null })
  unsubscribe = subscribeSessionAttention()
})
afterEach(() => unsubscribe())
const marked = (): boolean => useSessionsStore.getState().unseenAttention.has('s')
describe('r5 normal completion across app features', () => {
  it('existing turn.ended marks a non-viewed session while preserving its tick', () => {
    sessionsActions.setViewedSession('other')
    ingestChatEvent(legacyToSessionEvent({ type: 'turn.ended', sessionId: 's' }))
    expect(marked()).toBe(true)
    expect(useChatStore.getState().sessions.s.session.turnEndTick).toBe(1)
  })
  it('active chatStore key on another route still counts as non-viewed', () => {
    expect(useChatStore.getState().activeKey).toBe('s')
    sessionsActions.setViewedSession(null)
    ingestChatEvent(legacyToSessionEvent({ type: 'turn.ended', sessionId: 's' }))
    expect(marked()).toBe(true)
  })
  it('viewed route is excluded and viewing later permanently acknowledges it', () => {
    sessionsActions.setViewedSession('s')
    ingestChatEvent(legacyToSessionEvent({ type: 'turn.ended', sessionId: 's' }))
    expect(marked()).toBe(false)
    sessionsActions.setViewedSession(null)
    ingestChatEvent(legacyToSessionEvent({ type: 'turn.ended', sessionId: 's' }))
    expect(marked()).toBe(true)
    sessionsActions.setViewedSession('s')
    sessionsActions.setViewedSession(null)
    expect(marked()).toBe(false)
  })
  it('intermediate and child assistant messages, telemetry, errors and aborts do not create completion', () => {
    ingestChatEvent(
      legacyToSessionEvent({
        type: 'message.completed',
        sessionId: 's',
        message: { text: 'intermediate' }
      })
    )
    ingestChatEvent(
      legacyToSessionEvent({
        type: 'message.completed',
        sessionId: 's',
        parentToolRunId: 'child',
        message: { text: 'child' }
      })
    )
    ingestChatEvent(legacyToSessionEvent({ type: 'telemetry', sessionId: 's' }))
    ingestChatEvent(
      legacyToSessionEvent({ type: 'turn.aborted', sessionId: 's', reason: 'user_cancelled' })
    )
    ingestChatEvent(
      legacyToSessionEvent({
        type: 'error',
        sessionId: 's',
        error: { category: 'stream_error', message: 'failed', retryable: false }
      })
    )
    expect(marked()).toBe(false)
  })
  it('unknown/deleted/identity-less late events and unsubscribed events are ignored', () => {
    ingestChatEvent(legacyToSessionEvent({ type: 'turn.ended', sessionId: 'unknown' }))
    ingestChatEvent(legacyToSessionEvent({ type: 'turn.ended' }))
    expect(useSessionsStore.getState().unseenAttention.size).toBe(0)
    unsubscribe()
    ingestChatEvent(legacyToSessionEvent({ type: 'turn.ended', sessionId: 's' }))
    expect(marked()).toBe(false)
    unsubscribe = subscribeSessionAttention()
    chatActions.handleSessionDeleted('s')
    ingestChatEvent(legacyToSessionEvent({ type: 'turn.ended', sessionId: 's' }))
    expect(marked()).toBe(false)
  })
})

const requestActions: PermissionAction[] = [
  { kind: 'tool_approval', toolName: 'Bash', input: { command: 'echo hello' } },
  { kind: 'ask_question', request: { requestId: 'ask', questions: [] } },
  { kind: 'plan_review', request: { requestId: 'plan', plan: '# Plan' } }
]
function request(action: PermissionAction = requestActions[0], sessionId?: string): TestWireEvent {
  return { type: 'permission.requested', sessionId, approvalId: 'a', origin: 'agent', action }
}
const row: SessionListItem = {
  id: 's',
  backend: 'claude',
  agentKind: 'code',
  title: 'Session',
  updatedAt: 1,
  preview: null,
  projectId: null,
  cwd: null,
  pinnedAt: null
}
function icon(sessionId = row.id, isActive = false): ReturnType<typeof load> {
  // Zustand SSR reads getInitialState; render the actual production event's state and restore it.
  const initial = useSessionsStore.getInitialState()
  const original = { ...initial }
  Object.assign(initial, useSessionsStore.getState())
  try {
    return load(
      renderToStaticMarkup(
        createElement(SessionRow, {
          session: { ...row, id: sessionId },
          isActive,
          appearance: { navIcon: 'terminal2', label: 'chat.agent.code' }
        })
      )
    )
  } finally {
    Object.assign(initial, original)
  }
}

describe('0254 생성 중 스피너', () => {
  const state = (active = false, id = 's'): string | undefined =>
    icon(id, active)('[data-context="session-status"]').attr('data-state') ?? 'default'
  const resolve = (): void =>
    ingestChatEvent(
      legacyToSessionEvent({
        type: 'permission.resolved',
        sessionId: 's',
        approvalId: 'a',
        resolution: { behavior: 'deny' }
      })
    )
  const ask = (action: PermissionAction): TestWireEvent => {
    if (action.kind === 'ask_question')
      return request({ ...action, request: { ...action.request, requestId: 'a' } }, 's')
    if (action.kind === 'plan_review')
      return request({ ...action, request: { ...action.request, requestId: 'a' } }, 's')
    return request(action, 's')
  }

  it('0293 projects optimistic send and delta activity to the arc spinner including viewed rows', () => {
    installChatStoreHarness({ inflight: false })
    const before = icon()('[data-context="session-agent-kind"]').toString()
    expect(state()).toBe('default')
    expect(chatActions.send('hello')).toBe(true)
    // 보내기는 보류 버블만 세운다 — 진행 표시는 채널 세션 running 에서 켠다(D-003 · D-004).
    expect(state()).toBe('default')
    ingestChatEvent(channelStateEvent('s', 'running'))
    expect(state()).toBe('in-progress')
    sessionsActions.setViewedSession('s')
    const $ = icon('s', true)
    const status = $('[data-context="session-status"]')
    expect(status.attr('data-state')).toBe('in-progress')
    expect(status.attr('role')).toBe('img')
    expect(status.attr('aria-label')).toBe('답변 생성 중')
    expect(status.find('svg').attr('width')).toBe('12')
    expect(status.find('svg').attr('height')).toBe('12')
    expect(status.find('svg').attr('class')?.split(' ').sort()).toEqual(
      ['text-ink3', 'animate-spin', 'motion-reduce:animate-none'].sort()
    )
    expect(status.find('path').attr('d')).toBe(
      load(renderToStaticMarkup(createElement(ArcSpinner)))('path').attr('d')
    )
    expect($('[data-context="session-agent-kind"]').toString()).toBe(before)
    ingestChatEvent(legacyToSessionEvent({ type: 'telemetry', sessionId: 's' }))
    ingestChatEvent(
      legacyToSessionEvent({ type: 'message.delta', sessionId: 's', delta: { text: 'answer' } })
    )
    flushRaf()
    expect(state(true)).toBe('in-progress')
  })
  it('0293 keeps the agent icon identical across the viewed state sequence', () => {
    sessionsActions.setViewedSession('s')
    const before = icon('s', true)('[data-context="session-agent-kind"]').toString()
    const states = [state(true)]
    for (const event of [
      ask(requestActions[0]),
      {
        type: 'permission.resolved',
        sessionId: 's',
        approvalId: 'a',
        resolution: { behavior: 'deny' }
      },
      { type: 'telemetry', sessionId: 's' },
      { type: 'turn.ended', sessionId: 's' }
    ] as TestWireEvent[]) {
      ingestChatEvent(legacyToSessionEvent(event))
      states.push(state(true))
      expect(icon('s', true)('[data-context="session-agent-kind"]').toString()).toBe(before)
    }
    // telemetry 는 진행을 끝내지 않는다(D-003) — 끝은 채널 idle 하나다.
    expect(states).toEqual(['in-progress', 'default', 'in-progress', 'in-progress', 'default'])
  })

  for (const active of [false, true]) {
    it.each(requestActions)(
      `$kind suspends generation and resumes after resolution; active=${active}`,
      (action) => {
        sessionsActions.setViewedSession(active ? 's' : null)
        expect(state(active)).toBe('in-progress')
        ingestChatEvent(legacyToSessionEvent(ask(action)))
        expect(state(active)).toBe(active ? 'default' : 'awaiting-response')
        resolve()
        expect(state(active)).toBe('in-progress')
      }
    )
  }
  it.each(requestActions)('child $kind also suspends the spinner', (action) => {
    ingestChatEvent(
      legacyToSessionEvent(
        ask({
          ...action,
          providerRequest: { requestId: 'child', toolUseId: 'use', agentId: 'agent' }
        })
      )
    )
    expect(state()).toBe('awaiting-response')
    resolve()
    expect(state()).toBe('in-progress')
  })

  it.each(['turn.aborted', 'CANCEL_CHAT'] as const)(
    '%s removes generation without completion',
    (type) => {
      if (type === 'CANCEL_CHAT') chatActions.cancel()
      else ingestChatEvent(legacyToSessionEvent({ type, sessionId: 's', reason: 'user_cancelled' }))
      expect(state()).toBe('default')
      expect(marked()).toBe(false)
      ingestChatEvent(legacyToSessionEvent({ type: 'turn.ended', sessionId: 's' }))
      expect(state()).toBe('unseen-complete')
      sessionsActions.setViewedSession('s')
      expect(state(true)).toBe('default')
    }
  )
  it.each(['telemetry', 'error'] as const)(
    '%s keeps generation until the channel idle (D-003)',
    (type) => {
      if (type === 'telemetry') ingestChatEvent(legacyToSessionEvent({ type, sessionId: 's' }))
      else
        ingestChatEvent(
          legacyToSessionEvent({
            type,
            sessionId: 's',
            error: { category: 'stream_error', message: 'failed', retryable: false }
          })
        )
      expect(state()).toBe('in-progress')
      expect(marked()).toBe(false)
      ingestChatEvent(legacyToSessionEvent({ type: 'turn.ended', sessionId: 's' }))
      expect(state()).toBe('unseen-complete')
      sessionsActions.setViewedSession('s')
      expect(state(true)).toBe('default')
    }
  )
  it.each(['listening', 'ready'] as const)('%s with no open turn has no spinner', (transport) => {
    installChatStoreHarness({ inflight: false })
    ingestChatEvent(
      legacyToSessionEvent(activitySnapshot(1, transport, { foreground: 'streaming' }))
    )
    expect(state()).toBe('default')
  })
  it.each(['completed', 'awaiting-response'] as const)(
    'generation precedes retained %s attention without deleting it',
    (attention) => {
      if (attention === 'completed') sessionsActions.markCompleted('s')
      else sessionsActions.markAwaitingResponse('s')
      expect(state()).toBe('in-progress')
      expect(useSessionsStore.getState().unseenAttention.get('s')).toBe(attention)
      ingestChatEvent(legacyToSessionEvent({ type: 'telemetry', sessionId: 's' }))
      expect(state()).toBe('in-progress')
      expect(useSessionsStore.getState().unseenAttention.get('s')).toBe(attention)
      ingestChatEvent(legacyToSessionEvent({ type: 'turn.ended', sessionId: 's' }))
      expect(useSessionsStore.getState().generatingSessionIds.size).toBe(0)
      // 정상 끝은 완료 표시로 바꾼다 — 진행 중에 남아 있던 확인 대기도 끝난 뒤에는 완료로 본다(0254 끝 규칙).
      expect(useSessionsStore.getState().unseenAttention.get('s')).toBe('completed')
      expect(state()).toBe('unseen-complete')
    }
  )
  it('observes the full non-viewed state sequence', () => {
    const states = [state()]
    ingestChatEvent(legacyToSessionEvent(ask(requestActions[0])))
    states.push(state())
    resolve()
    states.push(state())
    ingestChatEvent(legacyToSessionEvent({ type: 'telemetry', sessionId: 's' }))
    states.push(state())
    ingestChatEvent(legacyToSessionEvent({ type: 'turn.ended', sessionId: 's' }))
    states.push(state())
    // telemetry 는 진행을 끝내지 않는다(D-003) — 끝은 채널 idle(turn.ended 의 옛 자리)이다.
    expect(states).toEqual([
      'in-progress',
      'awaiting-response',
      'in-progress',
      'in-progress',
      'unseen-complete'
    ])
  })
  it('does not write the sessions store for repeated delta frames', () => {
    unsubscribe()
    const sink = vi.spyOn(sessionsActions, 'setGeneratingSessions')
    unsubscribe = subscribeSessionAttention()
    sink.mockClear()
    const before = useSessionsStore.getState().generatingSessionIds
    for (let index = 0; index < 10; index++) {
      ingestChatEvent(
        legacyToSessionEvent({ type: 'message.delta', sessionId: 's', delta: { text: 'x' } })
      )
      flushRaf()
    }
    expect(sink).not.toHaveBeenCalled()
    expect(useSessionsStore.getState().generatingSessionIds).toBe(before)
    sink.mockRestore()
  })
  it('keeps unknown or identity-less terminal events inert and removes a deleted entry', () => {
    const before = useSessionsStore.getState().generatingSessionIds
    ingestChatEvent(legacyToSessionEvent({ type: 'turn.ended', sessionId: 'unknown' }))
    ingestChatEvent(legacyToSessionEvent({ type: 'turn.ended' }))
    expect(useSessionsStore.getState().generatingSessionIds).toBe(before)
    chatActions.handleSessionDeleted('s')
    expect(useSessionsStore.getState().generatingSessionIds.size).toBe(0)
  })
  it('projects continuity draft keys then replaces them with the promoted session id', () => {
    const entry = useChatStore.getState().sessions.s
    useChatStore.setState({
      sessions: {
        'draft:continuity': { ...entry, session: { ...entry.session, sessionId: null } }
      },
      activeKey: 'draft:continuity',
      pendingNewChatKey: 'draft:continuity'
    })
    expect(state(false, 'draft:continuity')).toBe('in-progress')
    ingestChatEvent(
      legacyToSessionEvent({ type: 'session.updated', sessionId: 'promoted', patch: {} })
    )
    expect(useSessionsStore.getState().generatingSessionIds).toEqual(new Set(['promoted']))
    expect(state(false, 'promoted')).toBe('in-progress')
  })
  it('cleans up generation and synchronizes current state immediately on reinstall', () => {
    unsubscribe()
    const before = useSessionsStore.getState().generatingSessionIds
    chatActions.cancel()
    expect(useSessionsStore.getState().generatingSessionIds).toBe(before)
    unsubscribe = subscribeSessionAttention()
    expect(useSessionsStore.getState().generatingSessionIds.size).toBe(0)
  })
})

describe('0249 response attention across app features', () => {
  it.each(requestActions)('$kind uses the same blue ball as completion', (action) => {
    ingestChatEvent(legacyToSessionEvent(request(action, 's')))
    expect(useSessionsStore.getState().unseenAttention.get('s')).toBe('awaiting-response')
    const awaiting = icon()('[data-context="session-status"]')
    expect(awaiting.attr('data-state')).toBe('awaiting-response')
    expect(awaiting.find('.bg-selected').length === 1).toBe(true)
    expect(awaiting.find('svg')).toHaveLength(0)
    ingestChatEvent(legacyToSessionEvent({ type: 'turn.ended', sessionId: 's' }))
    const completed = icon()('[data-context="session-status"]')
    expect(completed.attr('data-state')).toBe('unseen-complete')
    expect(completed.find('.bg-selected').attr('class')).toBe(
      awaiting.find('.bg-selected').attr('class')
    )
    expect(completed.attr('aria-label')).toBe('답변 완료')
    expect(awaiting.attr('aria-label')).toBe('응답 대기')
  })
  it('viewed requests stay unmarked and opening acknowledges a request permanently', () => {
    sessionsActions.setViewedSession('s')
    ingestChatEvent(legacyToSessionEvent(request(requestActions[0], 's')))
    expect(marked()).toBe(false)
    sessionsActions.setViewedSession(null)
    ingestChatEvent(legacyToSessionEvent(request(requestActions[1], 's')))
    expect(marked()).toBe(true)
    sessionsActions.setViewedSession('s')
    sessionsActions.setViewedSession(null)
    expect(marked()).toBe(false)
    expect(icon()('[data-context="session-status"]').attr('data-state') ?? 'default').toBe(
      'default'
    )
  })
  it('unknown, absent, mismatched, pending-fallback, deleted and unsubscribed requests are ignored', () => {
    ingestChatEvent(legacyToSessionEvent(request(requestActions[0], 'unknown')))
    ingestChatEvent(legacyToSessionEvent(request()))
    const entry = useChatStore.getState().sessions.s
    useChatStore.setState({
      sessions: { s: { ...entry, session: { ...entry.session, sessionId: 'different' } } }
    })
    ingestChatEvent(legacyToSessionEvent(request(requestActions[0], 's')))
    useChatStore.setState({
      sessions: { draft: { ...entry, session: { ...entry.session, sessionId: null } } },
      pendingNewChatKey: 'draft',
      activeKey: 'draft'
    })
    ingestChatEvent(legacyToSessionEvent(request(requestActions[0], 'future')))
    expect(useSessionsStore.getState().unseenAttention.size).toBe(0)
    installChatStoreHarness({ inflight: true })
    unsubscribe()
    ingestChatEvent(legacyToSessionEvent(request(requestActions[0], 's')))
    expect(marked()).toBe(false)
    unsubscribe = subscribeSessionAttention()
    chatActions.handleSessionDeleted('s')
    ingestChatEvent(legacyToSessionEvent(request(requestActions[0], 's')))
    expect(marked()).toBe(false)
  })
  it('RootGate owns the attention effect and AppLayout owns only viewed state', () => {
    const source = readFileSync(new URL('./useSessionCompletion.ts', import.meta.url), 'utf8')
    const root = readFileSync(new URL('../RootGate.tsx', import.meta.url), 'utf8')
    const layout = readFileSync(new URL('../AppLayout.tsx', import.meta.url), 'utf8')
    expect(root).toMatch(/^\s*useSessionAttentionSubscription\(\)$/m)
    const attentionHook = source.slice(
      source.indexOf('export function useSessionAttentionSubscription'),
      source.indexOf('// 메인 셸이 없으면')
    )
    expect(attentionHook).toContain('useEffect(subscribeSessionAttention, [])')
    const viewedHook = source.slice(source.indexOf('export function useSessionCompletion('))
    expect(viewedHook).not.toContain('subscribeSessionAttention')
    expect(viewedHook).toContain('return () => sessionsActions.setViewedSession(null)')
    expect(layout).toContain('useSessionCompletion(')
    expect(source).not.toContain('subscribeSessionCompletions')
  })
})

describe('0255 attention and generation while the login gate is shown', () => {
  it('updates generation during the gate and displays the current turn after re-entry', () => {
    installChatStoreHarness({ inflight: false })
    sessionsActions.setViewedSession('s')
    // AppLayout cleanup on gate entry. RootGate's subscription remains installed.
    sessionsActions.setViewedSession(null)
    expect(chatActions.send('overnight')).toBe(true)
    ingestChatEvent(channelStateEvent('s', 'running'))
    expect(useSessionsStore.getState().generatingSessionIds).toEqual(new Set(['s']))
    sessionsActions.setViewedSession('s')
    expect(icon('s', true)('[data-context="session-status"]').attr('data-state') ?? 'default').toBe(
      'in-progress'
    )
    sessionsActions.setViewedSession(null)
    ingestChatEvent(legacyToSessionEvent({ type: 'telemetry', sessionId: 's' }))
    ingestChatEvent(legacyToSessionEvent({ type: 'turn.ended', sessionId: 's' }))
    expect(useSessionsStore.getState().generatingSessionIds.size).toBe(0)
    expect(useSessionsStore.getState().unseenAttention.get('s')).toBe('completed')
    expect(icon()('[data-context="session-status"]').attr('data-state')).toBe('unseen-complete')
    sessionsActions.setViewedSession('s')
    expect(marked()).toBe(false)
    expect(icon('s', true)('[data-context="session-status"]').attr('data-state') ?? 'default').toBe(
      'default'
    )
  })

  it.each(requestActions)('$kind keeps awaiting attention during the gate', (action) => {
    sessionsActions.setViewedSession('s')
    sessionsActions.setViewedSession(null)
    ingestChatEvent(legacyToSessionEvent(request(action, 's')))
    expect(useSessionsStore.getState().unseenAttention.get('s')).toBe('awaiting-response')
    expect(useSessionsStore.getState().generatingSessionIds.size).toBe(0)
    expect(icon()('[data-context="session-status"]').attr('data-state') ?? 'default').toBe(
      'awaiting-response'
    )
    sessionsActions.setViewedSession('s')
    expect(marked()).toBe(false)
    expect(icon('s', true)('[data-context="session-status"]').attr('data-state') ?? 'default').toBe(
      'default'
    )
  })
})

describe('0249 ΔV3.1 — draft 승격 뒤 승인 주의 표시', () => {
  function pendingDraft(action: PermissionAction): void {
    const state = useChatStore.getState()
    const entry = state.sessions.s
    useChatStore.setState({
      sessions: {
        ...state.sessions,
        draft: { ...entry, session: { ...entry.session, sessionId: null } }
      },
      pendingNewChatKey: 'draft'
    })
    const pendingAction: PermissionAction =
      action.kind === 'ask_question'
        ? { ...action, request: { ...action.request, requestId: 'a' } }
        : action.kind === 'plan_review'
          ? { ...action, request: { ...action.request, requestId: 'a' } }
          : action
    ingestChatEvent(legacyToSessionEvent(request(pendingAction)))
  }

  it.each(requestActions)(
    '$kind는 noid 순간 표시 없이 승격한 실제 세션에 같은 파랑을 만든다',
    (action) => {
      pendingDraft(action)
      expect(useSessionsStore.getState().unseenAttention.size).toBe(0)
      ingestChatEvent(
        legacyToSessionEvent({ type: 'session.updated', sessionId: 'promoted', patch: {} })
      )
      expect(useSessionsStore.getState().unseenAttention.get('promoted')).toBe('awaiting-response')
      expect(useSessionsStore.getState().unseenAttention.has('s')).toBe(false)
      const awaiting = icon('promoted')('[data-context="session-status"]')
      expect(awaiting.attr('data-state')).toBe('awaiting-response')
      expect(awaiting.find('.bg-selected').length === 1).toBe(true)
      expect(awaiting.find('svg')).toHaveLength(0)
      const attention = useSessionsStore.getState().unseenAttention
      ingestChatEvent(
        legacyToSessionEvent({
          type: 'session.updated',
          sessionId: 'promoted',
          patch: { permissionMode: 'plan' }
        })
      )
      expect(useSessionsStore.getState().unseenAttention).toBe(attention)
      sessionsActions.setViewedSession('promoted')
      sessionsActions.setViewedSession(null)
      ingestChatEvent(
        legacyToSessionEvent({ type: 'session.updated', sessionId: 'promoted', patch: {} })
      )
      expect(useSessionsStore.getState().unseenAttention.size).toBe(0)
      expect(
        icon('promoted')('[data-context="session-status"]').attr('data-state') ?? 'default'
      ).toBe('default')
    }
  )

  it.each(requestActions)(
    '$kind를 init 전에 해결하면 승격은 대기 표시를 만들지 않는다',
    (action) => {
      pendingDraft(action)
      ingestChatEvent(
        legacyToSessionEvent({
          type: 'permission.resolved',
          approvalId: 'a',
          resolution: { behavior: 'deny' }
        })
      )
      ingestChatEvent(
        legacyToSessionEvent({ type: 'session.updated', sessionId: 'promoted', patch: {} })
      )
      expect(useSessionsStore.getState().unseenAttention.size).toBe(0)
    }
  )

  it('실제 열람 가드는 승격 대기를 억제하고 activeKey만 같은 다른 route에서는 표시한다', () => {
    pendingDraft(requestActions[2])
    sessionsActions.setViewedSession('promoted')
    ingestChatEvent(
      legacyToSessionEvent({ type: 'session.updated', sessionId: 'promoted', patch: {} })
    )
    expect(useSessionsStore.getState().unseenAttention.size).toBe(0)
    installChatStoreHarness({ inflight: true })
    sessionsActions.setViewedSession(null)
    pendingDraft(requestActions[2])
    useChatStore.setState({ activeKey: 'draft' })
    ingestChatEvent(
      legacyToSessionEvent({ type: 'session.updated', sessionId: 'route-away', patch: {} })
    )
    expect(useChatStore.getState().activeKey).toBe('route-away')
    expect(useSessionsStore.getState().unseenAttention.get('route-away')).toBe('awaiting-response')
  })

  it('구독을 해제한 뒤의 승격과 승인 없는 새 세션은 표시를 만들지 않는다', () => {
    pendingDraft(requestActions[2])
    unsubscribe()
    ingestChatEvent(
      legacyToSessionEvent({ type: 'session.updated', sessionId: 'promoted', patch: {} })
    )
    expect(useSessionsStore.getState().unseenAttention.size).toBe(0)
    installChatStoreHarness({ inflight: true })
    unsubscribe = subscribeSessionAttention()
    const state = useChatStore.getState()
    useChatStore.setState({
      sessions: {
        ...state.sessions,
        draft: { ...state.sessions.s, session: { ...state.sessions.s.session, sessionId: null } }
      },
      pendingNewChatKey: 'draft'
    })
    ingestChatEvent(
      legacyToSessionEvent({ type: 'session.updated', sessionId: 'without-approval', patch: {} })
    )
    expect(useSessionsStore.getState().unseenAttention.size).toBe(0)
  })
})
