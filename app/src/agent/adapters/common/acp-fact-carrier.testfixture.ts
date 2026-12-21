// 0362 IT-03 · IT-04 공용 — 어댑터가 낸 옛 `error` · `session.updated` 와, 같은 실행에서 처리기 client 가 받은 ACP 를 맞댄다.
// 세션 id 없는 오류(세션을 묶기 전의 실패)는 0364 가 운반을 정한다(0362 D-028) — 여기서는 따로 센다.
import type { AcpUpdateSessionNotification } from '../../../shared/acp/v2'
import type { NormalizedEvent } from '../../../shared/ipc'

type Meta = Record<string, unknown> | null | undefined
const meta = (update: object): Meta => (update as { _meta?: Meta })._meta
const at = (value: Meta, name: string): unknown => value?.[`com.orcinus-orca/${name}`]
const defined = (value: Record<string, unknown>): Record<string, unknown> =>
  Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined))

export interface CarriedFacts {
  /** 옛 `error`(세션 id 있음) — 세션 · 분류(cause 없음) · 실패 소유. */
  errors: { expected: unknown[]; actual: unknown[] }
  /** 옛 `session.updated` — 세션 · 패치. */
  sessions: { expected: unknown[]; actual: unknown[] }
  /** 세션 id 없는 옛 `error` 수(0364 몫). */
  unbound: number
}

export function carriedFacts(
  events: readonly NormalizedEvent[],
  notes: readonly AcpUpdateSessionNotification[]
): CarriedFacts {
  const errors = events.filter(
    (event): event is Extract<NormalizedEvent, { type: 'error' }> => event.type === 'error'
  )
  const bound = errors.filter((event) => event.sessionId)
  const idles = notes.filter(
    (note) =>
      note.update.sessionUpdate === 'state_update' &&
      (note.update as { state?: unknown }).state === 'idle' &&
      at(meta(note.update), 'error') !== undefined
  )
  return {
    errors: {
      expected: bound.map((event) => {
        const { category, message, retryable, provider } = event.error
        const failure = defined({
          responseInputIds: event.responseInputIds?.length ? event.responseInputIds : undefined,
          nativeMessageId: event.nativeMessageId || undefined
        })
        return defined({
          sessionId: event.sessionId,
          error: defined({ category, message, retryable, provider }),
          failure: Object.keys(failure).length > 0 ? failure : undefined
        })
      }),
      actual: idles.map((note) =>
        defined({
          sessionId: note.sessionId,
          error: at(meta(note.update), 'error'),
          failure: at(meta(note.update), 'failure')
        })
      )
    },
    sessions: {
      expected: events.flatMap((event) =>
        event.type === 'session.updated' ? [{ sessionId: event.sessionId, patch: event.patch }] : []
      ),
      actual: notes.flatMap((note) =>
        note.update.sessionUpdate === 'session_info_update' &&
        at(meta(note.update), 'session') !== undefined
          ? [
              {
                sessionId: note.sessionId,
                patch: at(meta(note.update), 'session')
              }
            ]
          : []
      )
    },
    unbound: errors.length - bound.length
  }
}
