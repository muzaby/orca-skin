import { describe, expect, it } from 'vitest'
import { SESSION_LOAD_CANCELLED } from '../../../../../shared/data-host'
import type { LoadedMessage } from '../../../../../shared/ipc'
import { HISTORY_PAGE_PARTS, type HistoryQuery } from '../../../../../shared/history-page'
import { createSessionLoadClient } from './session-load'

const CHANNELS = { refresh: 'refresh', cancel: 'cancel', page: 'history-page' }
const message = (text: string): LoadedMessage => ({
  id: text,
  role: 'user',
  createdAt: 1,
  parts: [{ type: 'text', text }]
})

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
function setup() {
  const calls: Array<{ channel: string; payload: { sessionId: string; requestId: number } }> = []
  const replies = new Map<number, (value: unknown) => void>()
  const sent: Array<[string, unknown]> = []
  const client = createSessionLoadClient({
    invoke: (channel, payload) => {
      const request = payload as { sessionId: string; requestId: number }
      calls.push({ channel, payload: request })
      return new Promise((resolve) => replies.set(request.requestId, resolve))
    },
    send: (channel, payload) => void sent.push([channel, payload]),
    channels: CHANNELS
  })
  return {
    client,
    calls,
    sent,
    reply: (requestId: number, value: unknown) => replies.get(requestId)!(value)
  }
}

describe('bounded history page replies', () => {
  const ok = {
    status: 'ok',
    requestId: 0,
    openGeneration: 0,
    sessionId: 's',
    session: {
      id: 's',
      backend: 'claude',
      agentKind: 'code',
      title: null,
      complete: false,
      history: { generation: 'gen' },
      messages: [message('tail')]
    }
  }
  it('accepts one matching page and keeps refresh on the bounded path', async () => {
    const port = setup()
    const first = port.client.loadLatest('s')
    expect(port.calls[0]).toEqual({
      channel: 'history-page',
      payload: { sessionId: 's', kind: 'latest', openGeneration: 0, requestId: 0 }
    })
    port.reply(0, ok)
    expect(await first).toEqual(ok.session)
    const refresh = port.client.refresh('s')
    expect(port.calls[1].payload).toMatchObject({ requestId: 1, openGeneration: 1 })
    port.reply(1, { status: 'unchanged' })
    expect(await refresh).toEqual({ status: 'unchanged' })
  })
  const ref = { kind: 'parts' as const, message: 'tail', session: 's', generation: 'gen', bytes: 8 }
  const withRef = (patch: Partial<typeof ref>): typeof ok.session => ({
    ...ok.session,
    messages: [{ ...message('tail'), parts: [], deferredBody: { ...ref, ...patch } }]
  })
  it.each([
    ['inner session', { ...ok.session, id: 'wrong' }],
    [
      'total parts',
      {
        ...ok.session,
        messages: ['a', 'b'].map((id) => ({
          ...message(id),
          parts: Array(Math.floor(HISTORY_PAGE_PARTS / 2) + 1).fill({ type: 'text', text: 'x' })
        }))
      }
    ],
    ['ref session', withRef({ session: 'other' })],
    ['ref generation', withRef({ generation: 'other' })],
    ['ref owner', withRef({ message: 'other' })]
  ])('rejects a structurally valid page with a mismatched %s', async (_field, session) => {
    const port = setup()
    const pending = port.client.loadLatest('s')
    port.reply(0, { ...ok, session })
    await expect(pending).rejects.toThrow('Mismatched history reply')
  })
  it.each([
    ['missing generation', { generation: '' }],
    ['non-positive bytes', { bytes: 0 }],
    ['offset', { offset: 2 }],
    ['nonadvancing', { nextOffset: 1 }],
    ['beyond reference', { nextOffset: 9 }],
    ['premature done', { done: true }],
    ['missing done', { nextOffset: 8, done: false }],
    ['page instead of body', ok]
  ])('checks the body response against its request (%s)', async (_case, patch) => {
    const port = setup()
    const pending = port.client.page({
      sessionId: 's',
      openGeneration: 0,
      kind: 'body',
      ref,
      offset: 1
    })
    port.reply(0, {
      ...ok,
      status: 'body',
      generation: ref.generation,
      bytes: ref.bytes,
      offset: 1,
      nextOffset: 4,
      done: false,
      base64: 'YWJj',
      ...patch
    })
    await expect(pending).rejects.toThrow('Mismatched history reply')
  })
  it('AC19 validates a body against the served generation and total byte count', async () => {
    const port = setup()
    const updated = {
      ...ok,
      status: 'body' as const,
      generation: 'current',
      bytes: 16,
      offset: 8,
      nextOffset: 16,
      done: true,
      base64: 'YWFhYWFhYWE='
    }
    const query = { sessionId: 's', openGeneration: 0, kind: 'body' as const, ref, offset: 8 }
    const pending = port.client.page(query)
    port.reply(0, updated)
    await expect(pending).resolves.toEqual(updated)
    const shortened = port.client.page(query)
    port.reply(1, { ...updated, requestId: 1, bytes: 3, offset: 0, nextOffset: 3, base64: 'YWJj' })
    await expect(shortened).resolves.toMatchObject({ generation: 'current', bytes: 3, offset: 0 })
    const invalid = port.client.page(query)
    port.reply(2, { ...updated, requestId: 2, bytes: 12 })
    await expect(invalid).rejects.toThrow('Mismatched history reply')
  })
  it('rejects confirmation for a different cached message and cancels a target already in flight', async () => {
    const port = setup()
    const query: HistoryQuery = {
      kind: 'target',
      sessionId: 's',
      openGeneration: 5,
      locator: { v: 1, session: 's', source: 'local', epoch: 'e', identity: 'tail' },
      cached: { generation: 'gen', messageKey: 'tail' }
    }
    const pending = port.client.page(query)
    port.reply(0, {
      sessionId: 's',
      openGeneration: 5,
      requestId: 0,
      status: 'useCached',
      generation: 'gen',
      messageKey: 'other'
    })
    await expect(pending).rejects.toThrow('Mismatched history reply')
    const late = port.client.page(query)
    port.client.cancelLoad('s', 5)
    port.reply(1, { ...ok, openGeneration: 5, requestId: 1 })
    await expect(late).rejects.toThrow(SESSION_LOAD_CANCELLED)
  })
  it.each([
    { sessionId: 'other' },
    { requestId: 71 },
    { openGeneration: 72 },
    { status: 'unknown' },
    { session: { ...ok.session, messages: [message('tail'), message('tail')] } },
    { session: { ...ok.session, messages: [], history: null } }
  ])('rejects mismatched or incomplete replies %j', async (patch) => {
    const port = setup()
    const first = port.client.loadLatest('s')
    port.reply(0, { ...ok, ...patch })
    await expect(first).rejects.toThrow('Mismatched history reply')
  })
})
