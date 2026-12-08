import { describe, expect, it } from 'vitest'
import type { Message } from '../../../reducer/chatReducer'
import { newTranscriptChanges, recordChange } from '../../../lib/transcript/changeLog'
import { createOpenCodeBlockModel, type OpenCodeBlock } from './openCodeBlocks'

const user: Message = {
  id: 'u:10',
  role: 'user',
  createdAt: 10,
  parts: [{ type: 'text', text: 'prompt' }]
}

function blocksFrom(
  messages: readonly Message[],
  options?: Parameters<ReturnType<typeof createOpenCodeBlockModel>['advance']>[1]
): OpenCodeBlock[] {
  const model = createOpenCodeBlockModel()
  const snapshot = model.advance({ messages, transcriptChanges: newTranscriptChanges() }, options)
  return Array.from({ length: snapshot.count }, (_, index) => snapshot.blockAt(index)!)
}

describe('OpenCode timeline projection', () => {
  it('hides automatic feeds by default and reveals them when showAutomaticFeeds is enabled', () => {
    const reminder: Message = {
      id: 'u:1',
      role: 'user',
      createdAt: 1,
      parts: [
        {
          type: 'text',
          text: '<system-reminder>internal</system-reminder>',
          origin: { kind: 'automatic' }
        }
      ]
    }
    const answer: Message = {
      id: 'a:11',
      role: 'assistant',
      createdAt: 11,
      parts: [{ type: 'text', text: 'answer' }]
    }
    const source = [reminder, user, answer]
    const hidden = blocksFrom(source, { showAutomaticFeeds: false })
    const revealed = blocksFrom(source, { showAutomaticFeeds: true })
    expect(hidden.map((r) => r.kind)).toEqual(['user', 'segment', 'meta'])
    const hiddenUser = hidden.find((r) => r.kind === 'user')
    const revealedUser = revealed.find((r) => r.kind === 'user')
    expect(hiddenUser?.kind === 'user' && hiddenUser.turn.messages).toHaveLength(1)
    expect(revealedUser?.kind === 'user' && revealedUser.turn.messages).toHaveLength(2)
  })

  it('distinguishes same-timestamp messages by message id and preserves keys on prepend', () => {
    const m1: Message = {
      id: 'u:same-1',
      role: 'user',
      createdAt: 10,
      parts: [{ type: 'text', text: 'first' }]
    }
    const a1: Message = {
      id: 'a:same-1',
      role: 'assistant',
      createdAt: 10,
      parts: [{ type: 'text', text: 'reply' }]
    }
    const model = createOpenCodeBlockModel()
    let changes = newTranscriptChanges()
    const baseSnap = model.advance({ messages: [m1, a1], transcriptChanges: changes })
    const baseKeys = Array.from({ length: baseSnap.count }, (_, i) => baseSnap.blockAt(i)!.key)
    const olderUser: Message = {
      id: 'u:older',
      role: 'user',
      createdAt: 1,
      parts: [{ type: 'text', text: 'older' }]
    }
    const olderAssistant: Message = {
      id: 'a:older',
      role: 'assistant',
      createdAt: 2,
      parts: [{ type: 'text', text: 'older reply' }]
    }
    changes = recordChange(changes, { kind: 'prepend', ids: [olderUser.id, olderAssistant.id] })
    const prependedSnap = model.advance({
      messages: [olderUser, olderAssistant, m1, a1],
      transcriptChanges: changes
    })
    const prependedKeys = Array.from(
      { length: prependedSnap.count },
      (_, i) => prependedSnap.blockAt(i)!.key
    )
    expect(prependedKeys.slice(-baseKeys.length)).toEqual(baseKeys)
  })

  it('emits live text block without reasoning prose when live presence is active', () => {
    const rows = blocksFrom([user], {
      liveText: true,
      liveReasoning: true,
      pending: true
    })
    expect(rows.some((r) => r.kind === 'segment' && r.segment.kind === 'reasoning')).toBe(false)
    expect(
      rows.some(
        (r) => r.kind === 'segment' && r.segment.kind === 'text' && r.streaming && r.live === true
      )
    ).toBe(true)
  })
})
