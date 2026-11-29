import { createElement, type ReactElement } from 'react'
import { renderWithTranscript as renderToStaticMarkup } from '../../harnesses/registries/transcript.testfixture'
import { beforeEach, expect, it, vi } from 'vitest'
import { AssistantTurn } from '../../harnesses/claude/transcript/AssistantTurn'
import { Exchange } from '../../harnesses/claude/transcript/Exchange'
import { TranscriptView } from './TranscriptView'
import { agentUiPolicy } from '../../lib/agentPresentation'
import { groupTurns, type Turn } from '../../lib/turns'
import { initialChatState } from '../../reducer/chatReducer'
import { installChatStoreHarness } from '../../store/chatStore.testHarness'
import { useChatStore } from '../../store/chatStore'
import { acquireArtifacts, refreshArtifactList, useArtifactStore } from '../../store/artifactStore'
import type { ArtifactRef } from '../../../../../../shared/artifacts'

vi.mock('../../../../shared/ui/markdown/Markdown', () => ({
  Markdown: ({ source }: { source: string }) => createElement('p', null, source)
}))
vi.mock('../markdown/StreamingMarkdown', () => ({
  StreamingMarkdown: ({ source }: { source: string }) => createElement('p', null, source)
}))
vi.mock('@tanstack/react-virtual', () => ({
  useVirtualizer: (options: { count: number }) => ({
    getVirtualItems: () =>
      Array.from({ length: options.count }, (_, index) => ({ index, start: index * 40 })),
    getTotalSize: () => options.count * 40,
    measureElement: vi.fn()
  })
}))

const file: ArtifactRef = {
  publicationId: 'ordinary',
  artifactFileId: 'file',
  title: 'Final report',
  filename: 'final.pptx',
  kind: 'file',
  category: 'file',
  sizeBytes: 123,
  publishedAt: 1
}
const artifact: ArtifactRef = {
  ...file,
  publicationId: 'published',
  artifactFileId: 'published-file',
  category: 'artifact',
  title: 'Published report'
}
const turn: Turn = {
  role: 'assistant',
  startIndex: 0,
  messages: [
    {
      id: 'm-50',
      role: 'assistant',
      createdAt: 1,
      parts: [
        { type: 'response_boundary', boundary: { phase: 'begin', id: 'response' } },
        { type: 'text', text: 'committed-body' },
        { type: 'artifact', artifact: file },
        { type: 'artifact', artifact },
        { type: 'artifact', artifact: file }
      ]
    }
  ]
}
const workTranscript = agentUiPolicy('work').transcript
// 0335 EP-4: one spinner box per instance (its 5 marks are root <svg>s).
const spark = 'data-spark-spinner'
const card = (id: string): string => `data-artifact-preview="${id}"`

function render(element: ReactElement): string {
  Object.assign(useChatStore.getInitialState(), useChatStore.getState())
  Object.assign(useArtifactStore.getInitialState(), useArtifactStore.getState())
  return renderToStaticMarkup(element)
}

beforeEach(() => {
  installChatStoreHarness({
    inflight: true,
    turnStartedAt: 1,
    activity: { ...initialChatState.activity, foreground: 'streaming' }
  })
  useChatStore.setState((state) => ({
    sessions: {
      s: {
        ...state.sessions.s,
        live: { text: 'live-body', reasoning: '', reasoningVisible: false }
      }
    }
  }))
  useArtifactStore.setState({ sessions: {} })
})

it.each(['work', 'code'] as const)(
  '%s renders user, committed and live text, both output categories, then one spark last',
  (kind) => {
    const html = render(
      createElement(Exchange, {
        transcriptPolicy: agentUiPolicy(kind).transcript,
        exchange: {
          startIndex: 0,
          turns: [
            {
              role: 'user',
              startIndex: 0,
              messages: [
                {
                  id: 'm-104',
                  role: 'user',
                  createdAt: 0,
                  parts: [{ type: 'text', text: 'first-user' }]
                }
              ]
            },
            { ...turn, startIndex: 1 }
          ]
        },
        reserve: false,
        pending: true
      })
    )
    expect(html.indexOf('first-user')).toBeLessThan(html.indexOf('committed-body'))
    expect(html.indexOf('committed-body')).toBeLessThan(html.indexOf('live-body'))
    expect(html.indexOf('live-body')).toBeLessThan(html.indexOf(card('ordinary')))
    expect(html.indexOf(card('ordinary'))).toBeLessThan(html.indexOf(card('published')))
    expect(html.indexOf(card('published'))).toBeLessThan(html.indexOf(spark))
    expect(html.split(spark)).toHaveLength(2)
    expect(html.split(card('ordinary'))).toHaveLength(2)
  }
)

it.each(['work', 'code'] as const)(
  '%s puts completed cards immediately after the body and before metadata (0249 AC17)',
  (kind) => {
    const html = render(
      createElement(Exchange, {
        exchange: { startIndex: 0, turns: [turn] },
        transcriptPolicy: agentUiPolicy(kind).transcript,
        reserve: false,
        pending: false
      })
    )
    expect(html).toContain(card('ordinary'))
    expect(html).toContain('group-hover/msg:opacity-100')
    expect(html.indexOf('committed-body')).toBeLessThan(html.indexOf(card('ordinary')))
    expect(html.indexOf(card('published'))).toBeLessThan(
      html.indexOf('group-hover/msg:opacity-100')
    )
    expect(html).not.toContain('live-body')
    expect(html).not.toContain(spark)
  }
)

it.each(['work', 'code'] as const)(
  '%s keeps only the newest ordinary file at its first position while preserving published artifacts (0249 AC15·AC16)',
  (kind) => {
    const second = {
      ...file,
      publicationId: 'other',
      artifactFileId: 'other-file',
      filename: 'other.md'
    }
    const updated = {
      ...file,
      publicationId: 'updated',
      artifactFileId: 'updated-file',
      publishedAt: 2
    }
    const latest = {
      ...file,
      publicationId: 'latest',
      artifactFileId: 'latest-file',
      publishedAt: 3
    }
    const legacy = {
      ...file,
      publicationId: 'legacy',
      artifactFileId: 'legacy-file',
      category: undefined
    }
    const firstMessage = turn.messages[0]
    const html = render(
      createElement(AssistantTurn, {
        transcriptPolicy: agentUiPolicy(kind).transcript,
        pending: false,
        turn: {
          ...turn,
          messages: [
            {
              ...firstMessage,
              parts: [...firstMessage.parts, { type: 'artifact', artifact: second }]
            },
            {
              id: 'm-186',
              role: 'assistant',
              createdAt: 2,
              parts: [updated, latest, updated, legacy].map((artifact) => ({
                type: 'artifact' as const,
                artifact
              }))
            }
          ]
        }
      })
    )
    const ids = [...html.matchAll(/data-artifact-preview="([^"]+)"/g)].map((match) => match[1])
    expect(ids).toEqual(['latest', 'published', 'other', 'legacy'])
    expect(html).not.toContain(card('ordinary'))
    expect(html).not.toContain(card('updated'))
    expect(html).toContain('모두 저장')
  }
)

it.each([
  { turns: [] },
  {
    turns: [
      {
        ...turn,
        role: 'user' as const,
        messages: [
          {
            id: 'm-215',
            role: 'user' as const,
            createdAt: 1,
            parts: [{ type: 'text' as const, text: 'first-user' }]
          }
        ]
      }
    ]
  }
])('keeps the pending fallback while no assistant turn exists (%j)', ({ turns }) => {
  const html = render(
    createElement(Exchange, {
      transcriptPolicy: workTranscript,
      exchange: { startIndex: 0, turns },
      reserve: false,
      pending: true
    })
  )
  expect(html).toContain('live-body')
  expect(html.split(spark)).toHaveLength(2)
})

it('preserves earlier turn refs after latest output replacement, and never places ownerless files at the session tail', async () => {
  const replacement = { ...file, publicationId: 'updated', artifactFileId: 'updated-file' }
  Object.assign(window.oo, { artifacts: { list: vi.fn().mockResolvedValue([replacement]) } })
  const release = acquireArtifacts('s', [], true)
  await refreshArtifactList('s')
  const messages = [
    ...turn.messages,
    {
      id: 'm-241',
      role: 'user' as const,
      createdAt: 2,
      parts: [{ type: 'text' as const, text: 'second-user' }]
    },
    {
      id: 'm-247',
      role: 'assistant' as const,
      createdAt: 3,
      parts: [{ type: 'text' as const, text: 'second-answer' }]
    }
  ]
  const html = render(
    createElement(TranscriptView, {
      agentKind: 'work',
      messages,
      pendingSteer: [],
      inflight: false,
      loadingSession: false,
      anchored: false,
      scrollRef: { current: null },
      contentRef: { current: null },
      onScroll: vi.fn()
    })
  )
  expect(html).toContain(card('ordinary'))
  expect(html.indexOf(card('ordinary'))).toBeLessThan(html.indexOf('second-user'))
  expect(html).not.toContain(card('updated'))
  const beforeTurns = groupTurns(messages)
  const nextTurns = groupTurns(
    messages.map((message, index) =>
      index === 0
        ? {
            ...message,
            parts: [...message.parts, { type: 'artifact' as const, artifact: replacement }]
          }
        : message
    )
  )
  const compare = (Exchange as unknown as { compare: (a: unknown, b: unknown) => boolean }).compare
  expect(
    compare(
      { exchange: { startIndex: 0, turns: [beforeTurns[0]] } },
      { exchange: { startIndex: 0, turns: [nextTurns[0]] } }
    )
  ).toBe(false)
  expect(
    compare(
      { exchange: { startIndex: 1, turns: beforeTurns.slice(1) } },
      { exchange: { startIndex: 1, turns: nextTurns.slice(1) } }
    )
  ).toBe(true)
  release()
})

// 0331 ΔV6 EP-20 ⑥ — 카드가 세션 ID를 기다리는 동안 Timeline 은 산출물 행을 만들지 않는다(D-029).
it.each(['work', 'code'] as const)(
  'AC18 waits for a session id before it forms the %s turn output row',
  (agentKind) => {
    const rows = (sessionId: string | null): { cards: boolean; empty: number } => {
      useChatStore.setState((state) => ({
        sessions: {
          s: { ...state.sessions.s, session: { ...state.sessions.s.session, sessionId } }
        }
      }))
      const html = render(
        createElement(TranscriptView, {
          agentKind,
          messages: turn.messages,
          pendingSteer: [],
          inflight: false,
          loadingSession: false,
          anchored: false,
          scrollRef: { current: null },
          contentRef: { current: null },
          onScroll: vi.fn()
        })
      )
      return {
        cards: html.includes(card('ordinary')),
        empty: (html.match(/<div[^>]*data-index="\d+"[^>]*><\/div>/g) ?? []).length
      }
    }
    expect(rows(null)).toEqual({ cards: false, empty: 0 })
    expect(rows('s')).toEqual({ cards: true, empty: 0 })
  }
)

it('keeps the first pending response visible before any exchange is committed', () => {
  const html = render(
    createElement(TranscriptView, {
      agentKind: 'work',
      messages: [],
      pendingSteer: [],
      inflight: true,
      loadingSession: false,
      anchored: false,
      scrollRef: { current: null },
      contentRef: { current: null },
      onScroll: vi.fn()
    })
  )
  expect(html).toContain('live-body')
  expect(html.split(spark)).toHaveLength(2)
})
