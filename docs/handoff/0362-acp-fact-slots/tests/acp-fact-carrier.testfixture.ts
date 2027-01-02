// 0362 IT-03 · IT-04 공용 — 처리기 client 가 받은 ACP 에서 실패 분류와 세션 확정이 실린 자리를 읽는다(0365 S-12).
// 기대값은 시험이 직접 적는다 — 어댑터 안의 해석 결과는 포트 밖에서 볼 수 없다(0365 D-070).
import type { AcpUpdateSessionNotification } from '../../../shared/acp/v2'

type Meta = Record<string, unknown> | null | undefined
const meta = (update: object): Meta => (update as { _meta?: Meta })._meta
const at = (value: Meta, name: string): unknown => value?.[`com.orcinus-orca/${name}`]
const defined = (value: Record<string, unknown>): Record<string, unknown> =>
  Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined))

export interface CarriedFacts {
  /** 분류를 싣는 idle — 알림 세션 · 분류 · 실패 소유. */
  errors: unknown[]
  /** 세션 확정 패치를 싣는 `session_info_update` — 알림 세션 · 패치. */
  sessions: unknown[]
}

export function carriedFacts(notes: readonly AcpUpdateSessionNotification[]): CarriedFacts {
  return {
    errors: notes.flatMap((note) =>
      note.update.sessionUpdate === 'state_update' &&
      (note.update as { state?: unknown }).state === 'idle' &&
      at(meta(note.update), 'error') !== undefined
        ? [
            defined({
              sessionId: note.sessionId,
              error: at(meta(note.update), 'error'),
              failure: at(meta(note.update), 'failure')
            })
          ]
        : []
    ),
    sessions: notes.flatMap((note) =>
      note.update.sessionUpdate === 'session_info_update' &&
      at(meta(note.update), 'session') !== undefined
        ? [{ sessionId: note.sessionId, patch: at(meta(note.update), 'session') }]
        : []
    )
  }
}
