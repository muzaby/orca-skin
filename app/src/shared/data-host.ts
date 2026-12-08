// 세션 페이지 취소와 갱신 응답 계약 (0324 · 0334).

import { z } from 'zod'
import type { LoadedSession, RefreshSessionResult } from './ipc'

export const SESSION_LOAD_CANCELLED = '세션 로드가 취소됐다'

// 창 → 데이터 호스트: 취소할 페이지 요청 번호(창 안에서 유일).
export const SessionLoadRequestIdSchema = z.number().int().nonnegative()
export const SessionLoadCancelSchema = z.object({ requestId: SessionLoadRequestIdSchema }).strict()

export type SessionRefreshReply =
  | Exclude<RefreshSessionResult, { status: 'updated' }>
  | { status: 'updated'; session: LoadedSession }
