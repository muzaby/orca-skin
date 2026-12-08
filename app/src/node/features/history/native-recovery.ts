import type { LoadedMessage } from '../../../shared/ipc'
import { archivedMessageId } from '../../../shared/message-id'
import type { NativeHistoryResult } from '../../adapters/common/native-history'
import type { NativeRecoveryRow } from '../../../data/infra/db/native-history-queries'
import { recoveredPrompt } from '../../adapters/common/recovery'

/** Conservative byte upper bound, leaving room for native instructions/tools and output. */
export function recoveryFitsContext(
  history: string,
  text: string,
  contextWindow: number,
  extra = ''
): boolean {
  const window = Number.isFinite(contextWindow) && contextWindow > 0 ? contextWindow : 200000
  return (
    Buffer.byteLength(recoveredPrompt(history, text) + extra, 'utf8') <= Math.floor(window * 0.8)
  )
}

/** Native storage still owns current history. The prefix is a sealed, expired generation. */
export function recoveryArchive(row?: NativeRecoveryRow): LoadedMessage[] {
  if (!row) return []
  const messages = JSON.parse(row.archive_json) as (Omit<LoadedMessage, 'id'> & { id?: string })[]
  return messages.map((message, index) => ({
    ...message,
    id: message.id ?? archivedMessageId(index)
  }))
}

export function restoreRecoveryResult(
  result: NativeHistoryResult,
  sessionId: string,
  recovery?: NativeRecoveryRow
): NativeHistoryResult {
  if (result.status !== 'ready') return result
  return {
    ...result,
    snapshot: {
      ...result.snapshot,
      sessionId,
      messages: result.snapshot.messages.map((message) =>
        recovery?.prompt_id &&
        (message.id === recovery.prompt_id || message.sourceIds?.includes(recovery.prompt_id)) &&
        message.role === 'user'
          ? {
              ...message,
              parts: [
                { type: 'text', text: recovery.prompt_text ?? '' },
                ...message.parts.filter((part) => part.type !== 'text')
              ]
            }
          : message
      )
    }
  }
}

export function archivePrompt(messages: LoadedMessage[]): string {
  // JSON quoting preserves roles/tool results as data instead of turning their text into instructions.
  return JSON.stringify(messages.map(({ role, parts }) => ({ role, parts })))
}
