import type { TestWireEvent } from '../../../../../shared/test-wire-event.testfixture'
import { describe, expect, it } from 'vitest'
import { chatReducer, initialChatState, type ChatState } from './chatReducer'
import { partsArtifacts } from '../lib/parts'
import { turnEquals } from '../lib/turns'

import { legacyToSessionEvent } from '../legacySessionEvent.testfixture'

const artifact = {
  publicationId: 'p1',
  artifactFileId: 'f1',
  title: 'Report',
  filename: 'report.md',
  kind: 'markdown' as const,
  sizeBytes: 12,
  publishedAt: 1
}
const start: ChatState = {
  ...initialChatState,
  sessionId: 's',
  messages: [
    {
      id: 'm-20',
      role: 'assistant',
      createdAt: 1,
      parts: [{ type: 'tool_call', toolRunId: 'original', toolName: 'publish_artifact', args: {} }]
    },
    { id: 'm-25', role: 'user', createdAt: 2, parts: [{ type: 'text', text: 'next' }] },
    { id: 'm-26', role: 'assistant', createdAt: 3, parts: [{ type: 'text', text: 'later answer' }] }
  ]
}
const complete = (toolRunId = 'original', isError = false): TestWireEvent => ({
  type: 'tool.call.completed',
  sessionId: 's',
  toolRunId,
  result: 'ok',
  isError,
  artifact
})

describe('artifact publication ownership', () => {
  it('attaches a late artifact only to the original call message and invalidates its turn memo', () => {
    const next = chatReducer(start, { type: 'RECV_EVENT', event: legacyToSessionEvent(complete()) })
    expect(partsArtifacts(next.messages[0].parts)).toEqual([artifact])
    expect(partsArtifacts(next.messages[2].parts)).toEqual([])
    expect(next.messages[1]).toBe(start.messages[1])
    expect(
      turnEquals(
        { role: 'assistant', startIndex: 0, messages: [start.messages[0]] },
        { role: 'assistant', startIndex: 0, messages: [next.messages[0]] }
      )
    ).toBe(false)
  })
  it('does not invent a card for an unknown call or failed result; duplicate completion keeps one card', () => {
    for (const event of [complete('missing'), complete('original', true)]) {
      expect(
        chatReducer(start, {
          type: 'RECV_EVENT',
          event: legacyToSessionEvent(event)
        }).messages.flatMap((m) => partsArtifacts(m.parts))
      ).toEqual([])
    }
    const once = chatReducer(start, { type: 'RECV_EVENT', event: legacyToSessionEvent(complete()) })
    const twice = chatReducer(once, { type: 'RECV_EVENT', event: legacyToSessionEvent(complete()) })
    expect(partsArtifacts(twice.messages[0].parts)).toEqual([artifact])
  })
  it('a list notification cannot append a transcript part or open a panel', () => {
    expect(
      chatReducer(start, {
        type: 'RECV_EVENT',
        event: { type: 'artifact.published', sessionId: 's', oo: { artifact } }
      })
    ).toBe(start)
  })
  it('reload preserves the artifact reference on its original message', () => {
    const live = chatReducer(start, { type: 'RECV_EVENT', event: legacyToSessionEvent(complete()) })
    const loaded = chatReducer(initialChatState, {
      type: 'LOAD_SESSION',
      session: {
        agentKind: 'code',
        id: 's',
        backend: 'claude',
        title: 'report',
        messages: live.messages.map((message, index) => ({
          ...message,
          id: message.id ?? String(index)
        }))
      }
    })
    expect(loaded.messages.map((message) => message.parts)).toEqual(
      live.messages.map((message) => message.parts)
    )
    expect(partsArtifacts(loaded.messages[0].parts)).toEqual([artifact])
  })
})

describe('captured ordinary output ownership', () => {
  const file = { ...artifact, category: 'file' as const }
  const captured = (
    origin: Pick<Extract<TestWireEvent, { type: 'output.captured' }>, 'toolRunId' | 'responseId'>
  ): TestWireEvent => ({ type: 'output.captured', sessionId: 's', artifact: file, ...origin })
  const withBoundary: ChatState = {
    ...start,
    messages: start.messages.map((message, index) =>
      index === 0
        ? {
            ...message,
            parts: [
              { type: 'response_boundary', boundary: { phase: 'begin', id: 'response-1' } },
              ...message.parts
            ]
          }
        : message
    )
  }

  it.each([{ toolRunId: 'original' }, { responseId: 'response-1' }])(
    'attaches late output to the original message from %j and preserves unrelated identities',
    (origin) => {
      const next = chatReducer(withBoundary, {
        type: 'RECV_EVENT',
        event: legacyToSessionEvent(captured(origin))
      })
      expect(partsArtifacts(next.messages[0].parts)).toEqual([file])
      expect(next.messages[0]).not.toBe(withBoundary.messages[0])
      expect(next.messages.slice(1)).toEqual(withBoundary.messages.slice(1))
      expect(next.messages[1]).toBe(withBoundary.messages[1])
      expect(next.messages[2]).toBe(withBoundary.messages[2])
      expect(next.inflight).toBe(withBoundary.inflight)
    }
  )

  it.each([
    {},
    { toolRunId: 'missing' },
    { responseId: 'missing' },
    { toolRunId: 'missing', responseId: 'response-1' }
  ])('does not guess a tail or substitute response ownership for %j', (origin) => {
    expect(
      chatReducer(withBoundary, {
        type: 'RECV_EVENT',
        event: legacyToSessionEvent(captured(origin))
      })
    ).toBe(withBoundary)
  })

  it('ignores captures whose artifact was rejected by Main', () => {
    expect(
      chatReducer(withBoundary, {
        type: 'RECV_EVENT',
        event: legacyToSessionEvent({
          type: 'output.captured',
          sessionId: 's',
          toolRunId: 'original'
        })
      })
    ).toBe(withBoundary)
  })

  it('deduplicates one publication across adjacent assistant messages in the same turn', () => {
    const sameTurn: ChatState = {
      ...withBoundary,
      messages: [
        withBoundary.messages[0],
        {
          id: 'm-151',
          role: 'assistant',
          createdAt: 2,
          parts: [{ type: 'artifact', artifact: file }]
        },
        ...withBoundary.messages.slice(1)
      ]
    }
    expect(
      chatReducer(sameTurn, {
        type: 'RECV_EVENT',
        event: legacyToSessionEvent(captured({ toolRunId: 'original' }))
      })
    ).toBe(sameTurn)
  })

  it('deduplicates repeated delivery and retains the same file in a later explicit turn after reload', () => {
    const once = chatReducer(withBoundary, {
      type: 'RECV_EVENT',
      event: legacyToSessionEvent(captured({ toolRunId: 'original' }))
    })
    expect(
      chatReducer(once, {
        type: 'RECV_EVENT',
        event: legacyToSessionEvent(captured({ toolRunId: 'original' }))
      })
    ).toBe(once)
    // R1: 구간 조각은 Work 세션에서 구간의 첫 표시 내용과 함께 쓰인다 — 두 번째 구간에 도구 결과를 둔다.
    const workOnce: ChatState = { ...once, agentKind: 'work' }
    const laterBoundary = chatReducer(workOnce, {
      type: 'RECV_EVENT',
      event: legacyToSessionEvent({
        type: 'response.boundary',
        sessionId: 's',
        boundary: { phase: 'begin', id: 'response-2' }
      })
    })
    const laterDisplay = chatReducer(laterBoundary, {
      type: 'RECV_EVENT',
      event: legacyToSessionEvent({
        type: 'tool.call.completed',
        sessionId: 's',
        toolRunId: 'later-tool',
        result: 'ok',
        isError: false
      })
    })
    const later = chatReducer(laterDisplay, {
      type: 'RECV_EVENT',
      event: legacyToSessionEvent(captured({ responseId: 'response-2' }))
    })
    const loaded = chatReducer(initialChatState, {
      type: 'LOAD_SESSION',
      session: {
        agentKind: 'work',
        id: 's',
        backend: 'claude',
        title: 'files',
        messages: later.messages.map((message, index) => ({
          ...message,
          id: message.id ?? String(index)
        }))
      }
    })
    expect(partsArtifacts(loaded.messages[0].parts)).toEqual([file])
    expect(partsArtifacts(loaded.messages[2].parts)).toEqual([file])
  })
})
