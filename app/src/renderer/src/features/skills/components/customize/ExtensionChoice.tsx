import type { Backend } from '../../../../../../shared/ipc'
import type { NativeResource } from '../../../../../../shared/native-resources'
import { harnessSourceTitle } from '../../../../../../shared/extension-sources'
import { useI18n } from '../../../../shared/i18n'
import { CatalogToggle } from './CatalogToggle'
import { HarnessLogo } from '../../../../shared/ui/HarnessLogo'

export type CatalogEntry = { backend: Backend; resource: NativeResource }

// 카드(기본)는 [하네스 로고(두 하네스일 때)][토글]뿐이다 — 연결 상태 점·글을 두지 않는다(0332 D-021·D-027).
// 상세 머리의 토글도 이 카드 형태를 쓴다(D-029). 상세 본문(`details`)은 다음 입력 적용·제한 사유·재시도·
// 세션 관측만 보인다 — 하네스·상태는 상세 보조 줄이 갖는다(D-028). 보일 것이 없으면 그리지 않는다.
export function ExtensionChoice({
  entry: { backend, resource },
  failedTarget,
  onToggle,
  details = false,
  showHarness = false
}: {
  entry: CatalogEntry
  failedTarget?: boolean
  onToggle?: (backend: Backend, resource: NativeResource, desired?: boolean) => void | Promise<void>
  details?: boolean
  /** 카드에서 같은 항목의 하네스를 구분해야 할 때 로고를 둔다. */
  showHarness?: boolean
}): React.JSX.Element | null {
  const { tr } = useI18n()
  const reason =
    resource.controlReason ??
    (!resource.canToggle ? tr('chat.nativeResources.readOnlyReason') : undefined)
  const failedConnection =
    resource.status === 'failed' || resource.observations?.some((s) => s.status === 'failed')
  const retryTarget =
    failedTarget ?? (failedConnection && resource.canToggle ? resource.selected : undefined)
  const toggle = (
    <CatalogToggle
      name={`${harnessSourceTitle(backend)} · ${resource.name}`}
      enabled={resource.selected ?? resource.enabled}
      canToggle={resource.canToggle}
      onToggle={() => onToggle?.(backend, resource)}
    />
  )
  if (!details)
    return (
      <div data-extension-choice={backend} className="flex shrink-0 items-center gap-g2">
        {showHarness && (
          <span aria-hidden data-harness-logo={backend} className="inline-flex">
            <HarnessLogo backend={backend} className="size-3.5 shrink-0" />
          </span>
        )}
        {toggle}
      </div>
    )
  const observations = resource.observations ?? []
  if (!resource.pendingSessions && !reason && retryTarget === undefined && !observations.length)
    return null
  return (
    <div data-extension-details={backend} className="min-w-0 text-caption text-ink3">
      {!!resource.pendingSessions && (
        <p>{tr('chat.nativeResources.nextInput', { count: resource.pendingSessions })}</p>
      )}
      {reason && <p>{reason}</p>}
      {retryTarget !== undefined && (
        <div role="alert">
          {tr(
            failedTarget !== undefined
              ? 'chat.nativeResources.saveFailed'
              : 'chat.nativeResources.failed'
          )}{' '}
          <button type="button" onClick={() => void onToggle?.(backend, resource, retryTarget)}>
            {tr('chat.nativeResources.retry')}
          </button>
        </div>
      )}
      {observations.map((observation) => (
        <p key={observation.sessionId}>
          {observation.sessionId} · {tr(`chat.nativeResources.${observation.status}`)}{' '}
          {observation.reason}
        </p>
      ))}
    </div>
  )
}
