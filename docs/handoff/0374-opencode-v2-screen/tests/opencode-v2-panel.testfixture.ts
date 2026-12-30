// 0374 — 오른쪽 패널과 대화의 하위 작업 카드를 앱의 사실로 그리고 누른다(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
// 화면 저장소 · 패널 · 카드 · 중단 요청은 앱의 코드 그대로고, DOM만 가짜다. 쓰는 시험은 `react`와 `zustand`를 가짜 DOM의 것으로 바꾼다.
import { createElement, type ReactElement } from 'react'
import { chatApi } from '../../src/renderer/src/shared/api/ipc'
import {
  installFakeDom,
  type FakeNode
} from '../../src/renderer/src/shared/ui/renderHarness.testfixture'
import { OpenCodeToolCard } from '../../src/renderer/src/features/chat/harnesses/opencode/transcript/ToolCard'
import {
  TimelineDisclosureContext,
  TimelineViewState
} from '../../src/renderer/src/features/chat/harnesses/opencode/transcript/viewState'
import { openCodeTileById } from '../../src/renderer/src/features/chat/harnesses/opencode/rightpanel/tileRegistry'
import { partsToolCalls } from '../../src/renderer/src/features/chat/lib/parts'
import { fromLoadedMessage } from '../../src/renderer/src/features/chat/reducer/chatReducer'
import { refreshBackgroundState } from '../../src/renderer/src/features/chat/store/backgroundStore'
import { useChatSession } from '../../src/renderer/src/features/chat/store/chatStore'
import type { App } from './opencode-v2-app.testfixture'
import { chatWindow, type ChatWindow } from './opencode-v2-window.testfixture'

export interface Panel {
  window: ChatWindow
  /** 중단 요청을 받을 앱 */
  connect(open: App): void
  /** 저장된 대화를 화면에 연다. */
  show(open: App): Promise<void>
  /** 답변이 끝났다. */
  idle(): boolean
  /** 패널의 요약 */
  summary(): string
  /** 패널에서 그 하위 작업의 줄에 보이는 글 */
  row(name: string): string
  /** 그 줄의 중단 버튼을 누른다. 버튼이 없거나 누를 수 없으면 거짓이다. */
  stop(name: string): boolean
  /** 대화에서 그 일의 펼친 카드에 보이는 글 */
  card(name: string): string
  /** 실패를 알리는 글 */
  alerts(): string[]
}

const STOP = '중단'

const inside = (node: FakeNode): FakeNode[] =>
  node.children.flatMap((child) => [child, ...inside(child)])

const unfolded = new TimelineViewState()
unfolded.disclosures.get = () => true

function Screen(): ReactElement {
  const calls = partsToolCalls(useChatSession((state) => state.messages).flatMap((m) => m.parts))
  return createElement(
    'main',
    {},
    createElement('section', { id: 'summary' }, createElement(openCodeTileById('task').Content)),
    createElement('section', { id: 'agents' }, createElement(openCodeTileById('subagent').Content)),
    createElement(
      'section',
      { id: 'cards' },
      createElement(
        TimelineDisclosureContext.Provider,
        { value: unfolded },
        calls.map((call) =>
          createElement('div', { key: call.toolUseId }, createElement(OpenCodeToolCard, { call }))
        )
      )
    )
  )
}

export function panel(cwd: string): Panel {
  const at = chatWindow(cwd, (run) => dom.act(run))
  let app: App
  const { oo } = window as unknown as { oo: { chat: Partial<typeof chatApi> } }
  Object.assign(oo.chat, {
    stopBackgroundTask: (request) => app.stopTask(request),
    backgroundState: async () => app.tasks()
  } satisfies Partial<typeof chatApi>)
  const dom = installFakeDom({ innerWidth: 1200, innerHeight: 900 })
  Object.assign(window, { oo })
  const section = (id: string): FakeNode => {
    dom.act(() => dom.markDirty())
    return inside(dom.body).find(({ tag, props }) => tag === 'section' && props.id === id)!
  }
  /** 다른 하위 작업의 이름은 없고 이 이름은 있는 가장 큰 자리 */
  const place = (id: string, name: string): FakeNode | undefined => {
    const names = partsToolCalls(at.session()!.messages.flatMap((m) => m.parts))
      .map(({ input }) => (input as { description?: string }).description)
      .filter((other): other is string => !!other && other !== name)
    return inside(section(id)).find(
      ({ textContent }) =>
        textContent.includes(name) && !names.some((other) => textContent.includes(other))
    )
  }
  dom.render(createElement(Screen))
  return {
    window: at,
    connect: (open) => void (app = open),
    show: async (open) => {
      app = open
      const id = open.sessionId!
      dom.act(() => at.enter(id, { messages: open.shown().map(fromLoadedMessage), sendCount: 1 }))
      await refreshBackgroundState(id)
    },
    idle: () => !at.session()?.inflight,
    summary: () => section('summary').textContent,
    row: (name) => place('agents', name)?.textContent ?? '',
    stop: (name) => {
      const row = place('agents', name)
      const button = (row ? inside(row) : []).find(
        ({ tag, props }) => tag === 'button' && props['aria-label'] === STOP && !props.disabled
      )
      if (!button) return false
      dom.act(() => (button.props.onClick as (event: object) => void)({ currentTarget: button }))
      return true
    },
    card: (name) => place('cards', name)?.textContent ?? '',
    alerts: () =>
      inside(section('agents'))
        .filter(({ props }) => props.role === 'alert')
        .map(({ textContent }) => textContent)
  }
}
