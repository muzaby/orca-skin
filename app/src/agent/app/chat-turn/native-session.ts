import type { ClassifiedError } from '../../../shared/ipc'
import type { NativeHistoryRequest } from '../../../node/adapters/common/native-history'
import type { SessionAdapter } from '../../../node/adapters/common/types'
import {
  archivePrompt,
  recoveryArchive,
  recoveryFitsContext
} from '../../../node/features/history/native-recovery'
import type { DataPort } from '../context'
import { makeClassifiedError } from '../../../node/infra/errors'

export interface NativeSessionPreparation {
  nativeSessionId?: string
  recoveryHistory?: string
  recoveryFreshStart?: boolean
}

/** Only a confirmed absence permits reconstruction. Network/auth failures never fork history. */
export async function prepareNativeSession(
  adapter: Pick<SessionAdapter, 'readHistory' | 'recoverSession'>,
  request: NativeHistoryRequest,
  data: DataPort,
  input: { text: string; contextWindow: number; extra?: string } = {
    text: '',
    contextWindow: 200000
  }
): Promise<{ ok: true; value: NativeSessionPreparation } | { ok: false; error: ClassifiedError }> {
  if (!adapter.readHistory) return { ok: true, value: {} }
  const overBudget = (history: string): { ok: false; error: ClassifiedError } | undefined =>
    recoveryFitsContext(history, input.text, input.contextWindow, input.extra)
      ? undefined
      : {
          ok: false,
          error: makeClassifiedError(
            'schema_validation_error',
            '보관 대화와 새 입력이 모델의 안전한 입력 한도를 초과하여 전송을 중단했습니다. 보관 대화는 유지됩니다. 더 큰 컨텍스트 모델을 선택하거나 새 대화에서 시작해 주세요.'
          )
        }
  try {
    const recovery = await data.query.nativeRecovery(request.sessionId)
    const nativeId = recovery?.native_id ?? request.sessionId
    const stored =
      recovery && !recovery.accepted
        ? undefined
        : await data.query.nativeHistoryPrevious(request.sessionId)
    // 원본 레코드는 어댑터가 이어 읽을 때만 묻는다.
    const previous = stored
      ? {
          snapshot: stored.snapshot,
          cursor: stored.cursor,
          raw: () => data.query.nativeHistoryRaw(request.sessionId)
        }
      : undefined
    const result = await adapter.readHistory({
      ...request,
      sessionId: nativeId,
      previous: previous
        ? { ...previous, snapshot: { ...previous.snapshot, sessionId: nativeId } }
        : undefined
    })
    if (result.status === 'missing' && adapter.recoverSession) {
      const archive = await data.query.loadSessionArchive(request.sessionId)
      if (!archive) throw new Error('Conversation was removed during recovery')
      const history = archivePrompt(archive.messages)
      const blocked = overBudget(history)
      if (blocked) return blocked
      const before = await data.query.nativeObserve(request.sessionId)
      const created = await adapter.recoverSession({ ...request, sessionId: nativeId })
      await data.write.nativePrepareRecovery({
        sessionId: request.sessionId,
        nativeId: created.sessionId,
        freshStart: created.freshStart,
        archiveJson: JSON.stringify(archive.messages),
        frontier: before.frontier,
        expectedVersion: before.version,
        messages: archive.messages.map((message, index) => ({
          id: String(index),
          role: message.role,
          createdAt: message.createdAt,
          content: message.parts
            .filter((part) => part.type === 'text')
            .map((part) => (part.type === 'text' ? part.text : ''))
            .join('\n')
        }))
      })
      return {
        ok: true,
        value: {
          nativeSessionId: created.sessionId,
          recoveryHistory: history,
          recoveryFreshStart: created.freshStart
        }
      }
    }
    if (result.status === 'ready' || result.status === 'busy' || result.status === 'unchanged') {
      if (recovery && !recovery.accepted) {
        const received =
          result.status === 'ready' &&
          result.snapshot.messages.some(
            (message) =>
              message.id === recovery.prompt_id ||
              message.sourceIds?.includes(recovery.prompt_id ?? '')
          )
        if (received && recovery.prompt_id)
          await data.write.nativeAcceptRecovery(request.sessionId, recovery.prompt_id)
        else if (result.status === 'ready' && result.snapshot.messages.length === 0) {
          const history = archivePrompt(recoveryArchive(recovery))
          const blocked = overBudget(history)
          if (blocked) return blocked
          return {
            ok: true,
            value: {
              nativeSessionId: nativeId,
              recoveryHistory: history,
              recoveryFreshStart: false
            }
          }
        } else if (!received) throw new Error('Native recovery is still settling')
      }
      return { ok: true, value: { nativeSessionId: nativeId } }
    }
    return { ok: false, error: makeClassifiedError('schema_validation_error', result.message) }
  } catch {
    return {
      ok: false,
      error: makeClassifiedError(
        'schema_validation_error',
        '하네스 원본을 확인하거나 복구할 수 없습니다. 보관 대화는 유지됩니다. 연결과 접근 권한을 확인한 후 다시 시도해 주세요.'
      )
    }
  }
}
