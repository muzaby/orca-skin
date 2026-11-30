import type { NativeResource } from '../../../../../shared/native-resources'
import type { StatusTone } from '../../../shared/ui/Status'

type Status = NativeResource['status']

// 연결 상태 점 색 규칙의 정본(0332 D-024). 카드와 상세 보조 줄이 같은 함수를 쓴다.
const TONES: Record<Status, StatusTone> = {
  connected: 'green',
  enabled: 'green',
  pending: 'amber',
  'needs-auth': 'amber',
  failed: 'red',
  disabled: 'slate',
  configured: 'slate',
  installed: 'slate'
}
const RANK: Record<StatusTone, number> = { red: 3, amber: 2, green: 1, slate: 0, blue: 0 }

export function statusTone(status: Status): StatusTone {
  return TONES[status]
}

/** 항목 상태와 세션 관측 중 가장 강한 색 — 빨강 > 노랑 > 초록 > 회색. */
export function connectionTone(
  resource: Pick<NativeResource, 'status' | 'observations'>
): StatusTone {
  return [resource.status, ...(resource.observations ?? []).map((item) => item.status)]
    .map(statusTone)
    .reduce((best, tone) => (RANK[tone] > RANK[best] ? tone : best), 'slate' as StatusTone)
}

/** 여러 하네스 항목 중 대표 — 가장 강한 색과 그 항목의 상태. */
export function strongestConnection(
  resources: readonly Pick<NativeResource, 'status' | 'observations'>[]
): { tone: StatusTone; status: Status } | undefined {
  let best: { tone: StatusTone; status: Status } | undefined
  for (const resource of resources) {
    const tone = connectionTone(resource)
    if (!best || RANK[tone] > RANK[best.tone]) {
      const observed = (resource.observations ?? []).find(
        (item) => statusTone(item.status) === tone
      )
      best = {
        tone,
        status:
          statusTone(resource.status) === tone
            ? resource.status
            : (observed?.status ?? resource.status)
      }
    }
  }
  return best
}
