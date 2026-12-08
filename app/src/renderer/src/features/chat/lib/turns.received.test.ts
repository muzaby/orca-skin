import { describe, expect, it } from 'vitest'
import { turnCopyText, turnEquals, type Turn } from './turns'
import {
  createClaudeBlockModel,
  type ClaudeBlock
} from '../harnesses/claude/transcript/claudeBlocks'
import { newTranscriptChanges, recordChange } from './transcript/changeLog'
import type { Message } from '../reducer/chatReducer'
import type { ReceivedMessageOrigin } from '../../../../../shared/session-schedules'

const literal = '<task-notification>사용자가 직접 입력한 본문</task-notification>'
let recvSeq = 0
const message = (
  role: Message['role'],
  text: string,
  origin?: ReceivedMessageOrigin,
  createdAt = 1
): Message => ({
  id: `recv-${++recvSeq}`,
  role,
  createdAt,
  parts: [{ type: 'text', text, ...(origin ? { origin } : {}) }]
})

function projectBlocks(
  messages: readonly Message[],
  showAutomaticFeeds = false,
  reserve = false
): ClaudeBlock[] {
  const model = createClaudeBlockModel({ mode: 'code', sessionKey: 's' })
  const snapshot = model.advance(
    { messages, transcriptChanges: newTranscriptChanges() },
    {
      showAutomaticFeeds,
      inflight: false,
      hasLive: false,
      reserve,
      forkable: true,
      hasSession: true
    }
  )
  return Array.from({ length: snapshot.count }, (_, index) => snapshot.blockAt(index)!)
}

function projectTurns(messages: readonly Message[], showAutomaticFeeds = false): Turn[] {
  return projectBlocks(messages, showAutomaticFeeds).flatMap((block) =>
    block.kind === 'user' || block.kind === 'meta' ? [block.turn] : []
  )
}

describe('received input transcript projection', () => {
  it('does not leave an empty user turn when only empty human parts remain', () => {
    const mixed = message('user', '<system-reminder>hidden</system-reminder>', {
      kind: 'automatic'
    })
    mixed.parts.push({ type: 'text', text: '  ' }, { type: 'attachment', attachments: [] })
    expect(projectBlocks([mixed])).toEqual([])
    expect(mixed.parts).toHaveLength(3)
  })

  it.each([false, true])(
    'retains human parts and attachments in mixed messages (reveal=%s)',
    (showAutomaticFeeds) => {
      const hidden = message('user', '<system-reminder>internal</system-reminder>', {
        kind: 'automatic'
      })
      const human = { type: 'text' as const, text: '<system-reminder>human XML</system-reminder>' }
      const attachment = {
        type: 'attachment' as const,
        attachments: [
          { id: 'file', name: 'sample.md', kind: 'file' as const, mimeType: 'text/markdown' }
        ]
      }
      const automatic = {
        type: 'text' as const,
        text: '<task-notification>done</task-notification>',
        origin: { kind: 'task' as const, format: 'tagged' as const }
      }
      const mixed: Message = {
        id: 'm-40',
        role: 'user',
        createdAt: 2,
        parts: [...hidden.parts, human, automatic, attachment]
      }
      const assistant = message(
        'assistant',
        '<system-reminder>tool/assistant result</system-reminder>',
        { kind: 'automatic', format: 'system-reminder' }
      )
      const input = [hidden, mixed, assistant]
      const original = structuredClone(input)
      const blocks = projectBlocks(input, showAutomaticFeeds)
      const userBlock = blocks.find(
        (b): b is Extract<ClaudeBlock, { kind: 'user' }> => b.kind === 'user'
      )!
      expect(userBlock.key).toBe(`${showAutomaticFeeds ? hidden.id : mixed.id}:user`)
      const projectedMixed = userBlock.turn.messages.at(-1)!
      expect(projectedMixed.parts).toEqual(showAutomaticFeeds ? mixed.parts : [human, attachment])
      expect(projectedMixed.parts).toContain(human)
      expect(projectedMixed.parts.at(-1)).toBe(attachment)
      if (showAutomaticFeeds) {
        expect(userBlock.turn.messages[0]).toBe(hidden)
        expect(projectedMixed).toBe(mixed)
      }
      const turns = projectTurns(input, showAutomaticFeeds)
      expect(turns[1].messages[0]).toBe(assistant)
      expect(turnCopyText(turns[0])).toBe(
        showAutomaticFeeds
          ? `<system-reminder>internal</system-reminder>\n\n<system-reminder>internal</system-reminder>${human.text}${automatic.text}`
          : human.text
      )
      expect(input).toEqual(original)
      const reminderTurns = projectTurns([hidden], showAutomaticFeeds)
      expect(reminderTurns).toHaveLength(showAutomaticFeeds ? 1 : 0)
      if (showAutomaticFeeds) expect(reminderTurns[0].messages[0]).toBe(hidden)
    }
  )

  it.each(['tagged', 'plain', undefined] as const)(
    'reveals non-reminder automatic input with %s format and preserves unchanged identity',
    (format) => {
      const automatic = message('user', literal, { kind: 'task', ...(format ? { format } : {}) })
      expect(projectTurns([automatic])).toEqual([])
      expect(projectTurns([automatic], true)[0].messages[0]).toBe(automatic)
    }
  )

  it.each(['system-reminder', undefined] as const)(
    'reveals %s reminders only when enabled while preserving identical handwritten text',
    (format) => {
      const automatic = message('user', '<system-reminder>model only</system-reminder>', {
        kind: 'automatic',
        ...(format ? { format } : {})
      })
      const human = message(
        'user',
        automatic.parts[0].type === 'text' ? automatic.parts[0].text : ''
      )
      expect(projectTurns([automatic, human])[0].messages).toEqual([human])
      const revealed = projectTurns([automatic, human], true)[0]
      expect(revealed.messages).toEqual([automatic, human])
      expect(revealed.messages[0]).toBe(automatic)
      expect(revealed.messages[1]).toBe(human)
    }
  )

  it.each(['automatic', 'scheduled', 'task', 'channel', 'peer'] as const)(
    'hides %s input while retaining literal user input, assistant output and stable block keys',
    (kind) => {
      const automatic = message('user', literal, { kind }, 10)
      const human = message('user', literal, undefined, 10)
      const reply = message('assistant', '처리 결과', { kind }, 10)
      const nextUser = message('user', '다음 입력', undefined, 10)
      const input = [automatic, human, reply, nextUser]
      const original = structuredClone(input)
      const blocks = projectBlocks(input, false, true)
      const userBlocks = blocks.filter(
        (b): b is Extract<ClaudeBlock, { kind: 'user' }> => b.kind === 'user'
      )
      expect(userBlocks.map((b) => b.key)).toEqual([`${human.id}:user`, `${nextUser.id}:user`])
      expect(userBlocks.map((b) => b.reserveTarget)).toEqual([false, true])
      const turns = projectTurns(input)
      expect(turns[0].messages).toEqual([human])
      expect(turns[1].messages[0]).toBe(reply)
      expect(turnCopyText(turns[0])).toBe(literal)
      expect(projectTurns(input, true)[0].messages).toEqual([automatic, human])
      expect(input).toEqual(original)
    }
  )

  it('adds no empty block and keeps earlier block references across a hidden received input', () => {
    const model = createClaudeBlockModel({ mode: 'code', sessionKey: 's' })
    const input = [
      message('user', '질문', undefined, 5),
      message('assistant', '이전 답변', undefined, 5)
    ]
    let changes = newTranscriptChanges()
    const before = model.advance({ messages: input, transcriptChanges: changes })
    const beforeBlocks = Array.from({ length: before.count }, (_, i) => before.blockAt(i)!)
    const automatic = message('user', '자동 이벤트', { kind: 'task' }, 5)
    changes = recordChange(changes, { kind: 'append', ids: [automatic.id] })
    const after = model.advance({ messages: [...input, automatic], transcriptChanges: changes })
    expect(projectTurns([automatic])).toEqual([])
    expect(after.count).toBe(before.count)
    for (let i = 0; i < beforeBlocks.length; i++) {
      expect(after.blockAt(i)).toBe(beforeBlocks[i])
    }
    const beforeAssistant = beforeBlocks.find((b) => b.kind === 'meta')!
    const afterAssistant = after.blockAt(after.count - 1)!
    if (beforeAssistant.kind === 'meta' && afterAssistant.kind === 'meta') {
      expect(turnEquals(beforeAssistant.turn, afterAssistant.turn)).toBe(true)
    }
    const reply = message('assistant', '후속 결과', undefined, 5)
    expect(projectTurns([...input, automatic, reply])[1].messages).toEqual([input[1], reply])
  })
})
