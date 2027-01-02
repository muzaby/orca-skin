// 0374 — OpenCode 대화를 화면으로 그려 보이는 글을 읽는다(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
// 대화 · 할 일 · 오른쪽 패널은 앱의 컴포넌트 그대로다. 쓰는 시험은 `@tanstack/react-virtual`에 보이는 높이를 준다.
import { load } from 'cheerio'
import { createElement, type ReactElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { TranscriptView } from '../../src/renderer/src/features/chat/components/transcript/TranscriptView'
import { AboveInput } from '../../src/renderer/src/features/chat/harnesses/opencode/composer/AboveInput'
import { OpenCodeToolCard } from '../../src/renderer/src/features/chat/harnesses/opencode/transcript/ToolCard'
import {
  TimelineDisclosureContext,
  TimelineViewState
} from '../../src/renderer/src/features/chat/harnesses/opencode/transcript/viewState'
import { harnessRightPanel } from '../../src/renderer/src/features/chat/harnesses/registries/rightpanel'
import { partsToolCalls } from '../../src/renderer/src/features/chat/lib/parts'
import type { Message } from '../../src/renderer/src/features/chat/reducer/chatReducer'
import { useBackgroundStore } from '../../src/renderer/src/features/chat/store/backgroundStore'
import { useChatStore } from '../../src/renderer/src/features/chat/store/chatStore'
import { installChatStoreHarness } from '../../src/renderer/src/features/chat/store/chatStore.testHarness'
import type { BackgroundSessionState } from '../../src/shared/background-task'

export interface Card {
  kind: string
  outcome: string
  /** 접힌 카드에 보이는 글 */
  head: string
  /** 펼치면 보이는 글. 모델이 부른 원래 입력은 뺀다. */
  body: string
}
export interface Drawn {
  /** 위에서부터 보이는 줄 */
  lines: string[]
  cards: Card[]
  /** 입력란 위의 할 일 */
  todos: string
  /** 오른쪽 패널의 요약과 하위 에이전트 */
  panel: string[]
}

/** 정적으로 그리는 React는 스토어의 처음 상태를 읽는다. */
function html(element: ReactElement): ReturnType<typeof load> {
  for (const store of [useChatStore, useBackgroundStore])
    Object.assign(store.getInitialState(), store.getState())
  return load(renderToStaticMarkup(element))
}
/** 보이는 글. 지금 시각에 따라 바뀌는 것은 뺀다. 메시지의 시각은 하루가 지나면 날짜로 보인다. */
const text = ($: ReturnType<typeof load>, selector = 'body'): string =>
  $(selector)
    .find('*')
    .contents()
    .toArray()
    .flatMap((node) => (node.type === 'text' && node.data.trim() ? [node.data.trim()] : []))
    .join(' ')
    .replace(/\S+ 전(?= |$)|방금(?= |$)|오[전후] \d+:\d+|\d+월 \d+일/g, '')
    .trim()

export function draw(messages: Message[], background?: BackgroundSessionState): Drawn {
  installChatStoreHarness({ backend: 'opencode', agentKind: 'code', messages, sendCount: 1 })
  useBackgroundStore.setState({
    sessions: background ? { s: { state: background, loading: false } } : {}
  })
  const calls = partsToolCalls(messages.flatMap(({ parts }) => parts))
  const opened = new TimelineViewState()
  for (const { toolUseId } of calls) opened.disclosures.set(`tool:${toolUseId}`, true)
  const card = (call: (typeof calls)[number], value?: TimelineViewState): ReturnType<typeof load> =>
    html(
      createElement(
        TimelineDisclosureContext.Provider,
        { value: value ?? null },
        createElement(OpenCodeToolCard, { call })
      )
    )
  const timeline = html(
    createElement(TranscriptView, {
      backend: 'opencode',
      agentKind: 'code',
      messages,
      inflight: false,
      pendingSteer: [],
      loadingSession: false,
      anchored: true,
      scrollRef: { current: null },
      contentRef: { current: null },
      onScroll: () => undefined
    })
  )
  const { tileById } = harnessRightPanel('opencode').configuration
  return {
    lines: timeline('[data-timeline-row]')
      .toArray()
      .map(
        (row) => `${timeline(row).attr('data-timeline-row')}: ${text(load(timeline.html(row)))}`
      ),
    cards: calls.map((call) => {
      const $ = card(call, opened)
      const about = $('[data-component="opencode-tool"]')
      $('[data-slot="collapsible-trigger"], details:has(> pre)').remove()
      return {
        kind: about.attr('data-tool-kind')!,
        outcome: about.attr('data-outcome')!,
        head: text(card(call)),
        body: text($)
      }
    }),
    todos: text(html(createElement(AboveInput, { inflight: true }))),
    panel: (['task', 'subagent'] as const).map((id) =>
      text(html(createElement(tileById(id).Content)))
    )
  }
}
