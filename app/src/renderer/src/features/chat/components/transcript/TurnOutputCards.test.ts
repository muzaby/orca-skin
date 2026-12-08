import { createElement, type ReactElement } from 'react'
import { renderWithTranscript as renderToStaticMarkup } from '../../harnesses/registries/transcript.testfixture'
import { beforeEach, expect, it, vi } from 'vitest'
import { TranscriptView } from './TranscriptView'
import { createClaudeBlockModel } from '../../harnesses/claude/transcript/claudeBlocks'
import { newTranscriptChanges, recordChange } from '../../lib/transcript/changeLog'
import { initialChatState, type Message } from '../../reducer/chatReducer'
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
const turnMessages: Message[] = [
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
// 0335 EP-4: one spinner box per instance (its 5 marks are root <svg>s).
const spark = 'data-spark-spinner'
const card = (id: string): string => `data-artifact-preview="${id}"`

function render(element: ReactElement): string {
  Object.assign(useChatStore.getInitialState(), useChatStore.getState())
  Object.assign(useArtifactStore.getInitialState(), useArtifactStore.getState())
  return renderToStaticMarkup(element)
}

function renderView(agentKind: 'work' | 'code', messages: Message[], inflight: boolean): string {
  return render(
    createElement(TranscriptView, {
      agentKind,
      messages,
      pendingSteer: [],
      inflight,
      loadingSession: false,
      anchored: false,
      scrollRef: { current: null },
      contentRef: { current: null },
      onScroll: vi.fn()
    })
  )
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
    const html = renderView(
      kind,
      [
        {
          id: 'm-104',
          role: 'user',
          createdAt: 0,
          parts: [{ type: 'text', text: 'first-user' }]
        },
        ...turnMessages
      ],
      true
    )
    expect(html.indexOf('first-user')).toBeLessThan(html.indexOf('committed-body'))
    expect(html.indexOf('committed-body')).toBeLessThan(html.indexOf(card('ordinary')))
    expect(html.indexOf(card('ordinary'))).toBeLessThan(html.indexOf(card('published')))
    expect(html.indexOf(card('published'))).toBeLessThan(html.indexOf('live-body'))
    expect(html.indexOf('live-body')).toBeLessThan(html.indexOf(spark))
    expect(html.split(spark)).toHaveLength(2)
    expect(html.split(card('ordinary'))).toHaveLength(2)
  }
)

it.each(['work', 'code'] as const)(
  '%s puts completed cards immediately after the body and before metadata (0249 AC17)',
  (kind) => {
    const html = renderView(kind, turnMessages, false)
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
    const firstMessage = turnMessages[0]
    const html = renderView(
      kind,
      [
        {
          ...firstMessage,
          parts: [...firstMessage.parts, { type: 'artifact', artifact: second }]
        },
        {
          id: 'm-186',
          role: 'assistant',
          createdAt: 2,
          parts: [updated, latest, updated, legacy].map((item) => ({
            type: 'artifact' as const,
            artifact: item
          }))
        }
      ],
      false
    )
    const ids = [...html.matchAll(/data-artifact-preview="([^"]+)"/g)].map((match) => match[1])
    expect(ids).toEqual(['latest', 'published', 'other', 'legacy'])
    expect(html).not.toContain(card('ordinary'))
    expect(html).not.toContain(card('updated'))
    expect(html).toContain('모두 저장')
  }
)

it.each([
  { messages: [] as Message[] },
  {
    messages: [
      {
        id: 'm-215',
        role: 'user' as const,
        createdAt: 1,
        parts: [{ type: 'text' as const, text: 'first-user' }]
      }
    ]
  }
])('keeps the pending fallback while no assistant turn exists (%j)', ({ messages }) => {
  const html = renderView('work', messages, true)
  expect(html).toContain('live-body')
  expect(html.split(spark)).toHaveLength(2)
})

it('preserves earlier turn refs after latest output replacement, and never places ownerless files at the session tail', async () => {
  const replacement = { ...file, publicationId: 'updated', artifactFileId: 'updated-file' }
  Object.assign(window.oo, { artifacts: { list: vi.fn().mockResolvedValue([replacement]) } })
  const release = acquireArtifacts('s', [], true)
  await refreshArtifactList('s')
  const messages: Message[] = [
    ...turnMessages,
    {
      id: 'm-241',
      role: 'user',
      createdAt: 2,
      parts: [{ type: 'text', text: 'second-user' }]
    },
    {
      id: 'm-247',
      role: 'assistant',
      createdAt: 3,
      parts: [{ type: 'text', text: 'second-answer' }]
    }
  ]
  const html = renderView('work', messages, false)
  expect(html).toContain(card('ordinary'))
  expect(html.indexOf(card('ordinary'))).toBeLessThan(html.indexOf('second-user'))
  expect(html).not.toContain(card('updated'))

  const model = createClaudeBlockModel({ mode: 'work', sessionKey: 's' })
  let changes = newTranscriptChanges()
  const before = model.advance({ messages, transcriptChanges: changes }, { hasSession: true })
  const beforeBlocks = Array.from({ length: before.count }, (_, i) => before.blockAt(i)!)
  const nextMessages = messages.map((message, index) =>
    index === 0
      ? {
          ...message,
          parts: [...message.parts, { type: 'artifact' as const, artifact: replacement }]
        }
      : message
  )
  changes = recordChange(changes, {
    kind: 'replace',
    id: messages[0].id,
    partsFrom: messages[0].parts.length
  })
  const next = model.advance(
    { messages: nextMessages, transcriptChanges: changes },
    { hasSession: true }
  )
  const beforeArtifacts = beforeBlocks.find((b) => b.kind === 'artifacts')
  const nextArtifacts = Array.from({ length: next.count }, (_, i) => next.blockAt(i)!).find(
    (b) => b.kind === 'artifacts'
  )
  expect(nextArtifacts).not.toBe(beforeArtifacts)
  const secondUserIdx = beforeBlocks.findIndex((b) => b.kind === 'user' && b.messageId === 'm-241')
  expect(secondUserIdx).toBeGreaterThan(-1)
  for (let i = secondUserIdx; i < beforeBlocks.length; i++) {
    expect(next.blockAt(i)).toBe(beforeBlocks[i])
  }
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
      const html = renderView(agentKind, turnMessages, false)
      return {
        cards: html.includes('data-artifact-preview='),
        empty: (html.match(/<div data-index="\d+"[^>]*><\/div>/g) ?? []).length
      }
    }
    expect(rows(null)).toEqual({ cards: false, empty: 0 })
    expect(rows('s')).toEqual({ cards: true, empty: 0 })
  }
)
