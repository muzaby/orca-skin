// 0367 AT-03 · R-03 — 백그라운드 작업 패널은 작업만 말한다. 작업 목록의 연결 상태를 설명하는 글은 없다(보호 시험 · 설계 턴
// 작성, 구현자 수정 불가).
//
// 진짜 패널 내용을 연결 상태마다 그려 한국어 글을 읽는다. 작업마다의 상태(실행 중 · 완료 · 지난 실행)는 작업 카드의 것이다.

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { load } from 'cheerio'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  applyBackgroundEvent,
  emptyBackgroundState,
  type BackgroundSessionState
} from '../../../../../../../shared/background-task'
import { i18n } from '../../../../../shared/i18n'
import { useBackgroundStore } from '../../../store/backgroundStore'
import { useChatStore } from '../../../store/chatStore'
import { PanelNavigationContext } from '../../common/rightpanel/panelNavigation'
import { CanonicalBackgroundContent } from './CanonicalBackgroundContent'

const session =
  useChatStore.getInitialState().sessions[useChatStore.getInitialState().activeKey]!.session
const backgrounds = useBackgroundStore.getInitialState()
const before = { sessionId: session.sessionId, sessions: backgrounds.sessions }
beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(60_000)
})
afterEach(() => {
  vi.useRealTimers()
  session.sessionId = before.sessionId
  backgrounds.sessions = before.sessions
})

/** 패널에 보이는 글. */
function panel(state: BackgroundSessionState): string {
  session.sessionId = 's'
  backgrounds.sessions = { s: { state, loading: false } }
  const markup = renderToStaticMarkup(
    createElement(
      PanelNavigationContext.Provider,
      {
        value: {
          layer: { kind: 'tile', id: 'subagent' },
          active: true,
          canGoBack: false,
          back: () => {},
          close: () => {}
        }
      },
      createElement(CanonicalBackgroundContent)
    )
  )
  return load(markup)('[data-background-tasks]').text()
}

const running = (): BackgroundSessionState =>
  applyBackgroundEvent(emptyBackgroundState(), {
    type: 'background.task',
    sessionId: 's',
    source: { generation: 'g', sequence: 1, receivedAt: 1, replay: false },
    taskId: 'task-1',
    patch: { status: 'running', description: '문서 읽기', isBackgrounded: true }
  } as never)

describe('0367 AT-03 백그라운드 작업 패널', () => {
  it.each(['connected', 'resynchronizing', 'disconnected', 'terminated'] as const)(
    '작업이 없으면 없다는 말만 한다 — %s',
    (connection) => {
      expect(panel({ ...emptyBackgroundState(), connection })).toBe(i18n.t('background.empty'))
    }
  )

  it.each(['resynchronizing', 'disconnected'] as const)(
    '작업이 있으면 연결된 때와 같은 글이다 — %s',
    (connection) => {
      const connected = panel({ ...running(), connection: 'connected' })
      expect(connected).toContain('문서 읽기')
      expect(panel({ ...running(), connection })).toBe(connected)
    }
  )
})
