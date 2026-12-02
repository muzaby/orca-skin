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

/**
 * 상세 보조 줄의 점·글 — 토글과 같은 상태를 말한다(0332 D-032). 꺼짐 → 회색 ‘비활성화’, 켜짐 →
 * 연결 실패·인증 필요·연결 중이면 그 색·글, 그 밖이면 초록 + 연결됨/활성화.
 */
export function toggleConnection(
  resource: Pick<NativeResource, 'status' | 'observations' | 'selected' | 'enabled'>
): { tone: StatusTone; status: Status } {
  if (!(resource.selected ?? resource.enabled)) return { tone: 'slate', status: 'disabled' }
  const tone = connectionTone(resource)
  if (tone === 'red' || tone === 'amber') {
    const status =
      statusTone(resource.status) === tone
        ? resource.status
        : ((resource.observations ?? []).find((item) => statusTone(item.status) === tone)?.status ??
          resource.status)
    return { tone, status }
  }
  return { tone: 'green', status: resource.status === 'connected' ? 'connected' : 'enabled' }
}

/** 관리 항목(하네스 여럿)의 대표 — 토글 1개와 같은 켜짐 조건(모두 켜짐, D-034). */
export function managedConnection(
  resources: readonly Pick<NativeResource, 'status' | 'observations' | 'selected' | 'enabled'>[],
  /** 켜져도 쓸 수 없는 인증 상태 — 사용자 MCP의 인증 변수 값이 비었다(0332 D-035). */
  { needsAuth = false }: { needsAuth?: boolean } = {}
): { tone: StatusTone; status: Status } | undefined {
  if (!resources.length) return undefined
  const on = resources.every((resource) => resource.selected ?? resource.enabled)
  if (!on) return { tone: 'slate', status: 'disabled' }
  const states = resources.map(toggleConnection)
  const failed = states.find((state) => state.tone === 'red')
  if (failed) return failed
  if (needsAuth) return { tone: 'amber', status: 'needs-auth' }
  return (
    states.find((state) => state.tone === 'amber') ??
    states.find((state) => state.status === 'connected') ??
    states[0]
  )
}
