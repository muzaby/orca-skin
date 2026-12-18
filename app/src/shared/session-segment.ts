// Work 응답 구간(0360 D-006 · ADR-028) — 수명 기계가 running 구간마다 정하는 구간 id 의 ACP 확장 키와 끝 결과 규칙. 수명 기계
// (에이전트 호스트) · 기록기(데이터 호스트) · 화면이 같은 규칙을 쓴다.

/** 상태 갱신 `_meta` 의 구간 id 키(ADR-019 확장 규칙). */
export const SEGMENT_META = 'com.orcinus-orca/segment'

export type SegmentOutcome = 'ended' | 'aborted' | 'failed'

/** idle 끝 사유 → 구간 결과. 취소는 중단, 오류는 실패, 그 밖의 끝은 끝남이다. */
export function segmentOutcome(stopReason: string): SegmentOutcome {
  if (stopReason === 'cancelled') return 'aborted'
  if (stopReason === 'error') return 'failed'
  return 'ended'
}

/** 상태 갱신 `_meta` 의 구간 id. 없거나 빈 값이면 undefined. */
export function segmentOf(meta: unknown): string | undefined {
  const id = (meta as Record<string, unknown> | null | undefined)?.[SEGMENT_META]
  return typeof id === 'string' && id !== '' ? id : undefined
}
