import type { AppMessagePart, TurnFailureReceipt } from '../../../../../../shared/ipc'
import type { SessionEvent } from '../../../../../../shared/session-events'
import type { ChatState, Message } from '../../reducer/chatReducer'

export type FailureEvent = SessionEvent<'session.state'>
export type SavedFailure = Extract<AppMessagePart, { type: 'error' }> & {
  failure: TurnFailureReceipt
}

export function validFailure(state: ChatState, event: FailureEvent): boolean {
  const receipt = event.oo?.failure
  return (
    !!receipt &&
    !!event.oo?.error &&
    !!event.sessionId &&
    state.sessionId === event.sessionId &&
    !!receipt.failureId &&
    Number.isSafeInteger(receipt.occurredAt) &&
    receipt.occurredAt >= 0 &&
    (receipt.ownerUserMessageKey.startsWith('u:') ||
      receipt.ownerUserMessageKey.startsWith('i:')) &&
    receipt.ownerUserMessageKey.length > 2 &&
    receipt.assistantMessageKey.length > 2 &&
    receipt.assistantMessageKey.startsWith('a:') &&
    receipt.assistantMessageKey === event.oo.messageKey
  )
}

function hasFailure(message: Message, id: string): boolean {
  return message.parts.some((part) => part.type === 'error' && part.failure?.failureId === id)
}

export function receiptEndsTurn(state: ChatState, event: FailureEvent): boolean {
  if (!validFailure(state, event)) return false
  const receipt = event.oo!.failure!
  if (
    state.acknowledgedFailures.has(receipt.failureId) ||
    !state.turnInputKeys.includes(receipt.ownerUserMessageKey)
  )
    return false
  if (!state.messages.some((m) => m.id === receipt.ownerUserMessageKey && m.role === 'user'))
    return false
  const assistant = state.messages.find((m) => m.id === receipt.assistantMessageKey)
  return !assistant || (assistant.role === 'assistant' && !hasFailure(assistant, receipt.failureId))
}

function findBoundaryOwner(messages: readonly Message[], boundaryId: string): number {
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    if (
      messages[i].parts.some(
        (part) => part.type === 'response_boundary' && part.boundary.id === boundaryId
      )
    )
      return i
  }
  return -1
}

// A delayed page may predate the SQLite ACK. Replay it only where its committed input is loaded,
// or where a matching Work response boundary is already present in the live transcript.
export function restoreTurnFailures(
  messages: Message[],
  failures: Iterable<SavedFailure>,
  insertedOwner?: string
): Message[] {
  let result = messages
  for (const part of failures) {
    const receipt = part.failure
    if (insertedOwner !== undefined && receipt.ownerUserMessageKey !== insertedOwner) continue
    const owner = result.findIndex((message) => message.id === receipt.ownerUserMessageKey)
    if (owner < 0 || result[owner].role !== 'user') {
      if (insertedOwner !== undefined || !receipt.responseBoundaryId) continue
      const boundaryIdx = findBoundaryOwner(result, receipt.responseBoundaryId)
      if (boundaryIdx < 0) continue
      const assistant = result.findIndex((message) => message.id === receipt.assistantMessageKey)
      if (assistant >= 0) {
        if (hasFailure(result[assistant], receipt.failureId)) continue
        if (result === messages) result = messages.slice()
        result[assistant] = { ...result[assistant], parts: [...result[assistant].parts, part] }
      } else {
        if (result === messages) result = messages.slice()
        result.splice(boundaryIdx + 1, 0, {
          role: 'assistant',
          id: receipt.assistantMessageKey,
          createdAt: receipt.occurredAt,
          parts: [part]
        })
      }
      continue
    }
    let end = owner + 1
    while (end < result.length && result[end].role !== 'user') end++
    const assistant = result.findIndex((message) => message.id === receipt.assistantMessageKey)
    if (assistant >= 0) {
      if (
        assistant <= owner ||
        assistant >= end ||
        hasFailure(result[assistant], receipt.failureId)
      )
        continue
      if (result === messages) result = messages.slice()
      result[assistant] = { ...result[assistant], parts: [...result[assistant].parts, part] }
    } else {
      if (result === messages) result = messages.slice()
      result.splice(end, 0, {
        role: 'assistant',
        id: receipt.assistantMessageKey,
        createdAt: receipt.occurredAt,
        parts: [part]
      })
    }
  }
  return result
}
