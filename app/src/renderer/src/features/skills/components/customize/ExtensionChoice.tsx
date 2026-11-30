import type { Backend } from '../../../../../../shared/ipc'
import type { NativeResource } from '../../../../../../shared/native-resources'
import { harnessSourceTitle } from '../../../../../../shared/extension-sources'
import { useI18n } from '../../../../shared/i18n'
import { CatalogToggle } from './CatalogToggle'
import { ConnectionDot } from './ConnectionDot'
import { connectionTone } from '../../lib/connectionTone'
import { HarnessLogo } from '../../../../shared/ui/HarnessLogo'

export type CatalogEntry = { backend: Backend; resource: NativeResource }

// 카드(기본)는 토글 좌우에 글자를 두지 않는다 — [하네스 로고][연결 상태 점][토글](0332 D-021).
// 상세(`details`)는 하네스·상태 글과 다음 입력 적용·제한 사유·재시도를 함께 보인다.
export function ExtensionChoice({
  entry: { backend, resource },
  locked,
  failedTarget,
  onToggle,
  details = false,
  showHarness = false
}: {
  entry: CatalogEntry
  locked?: boolean
  failedTarget?: boolean
  onToggle?: (backend: Backend, resource: NativeResource, desired?: boolean) => void | Promise<void>
  details?: boolean
  /** 카드에서 같은 항목의 하네스를 구분해야 할 때 로고를 둔다. */
  showHarness?: boolean
}): React.JSX.Element {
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
      locked={locked}
      onToggle={() => onToggle?.(backend, resource)}
    />
  )
  if (!details)
    return (
      <div data-extension-choice={backend} className="flex shrink-0 items-center gap-g2">
        {showHarness && (
          <span aria-hidden className="inline-flex">
            <HarnessLogo backend={backend} className="size-3.5 shrink-0" />
          </span>
        )}
        <ConnectionDot tone={connectionTone(resource)} />
        {toggle}
      </div>
    )
  return (
    <div className="min-w-0 text-caption text-ink3">
      <div className="flex flex-wrap items-center gap-g2">
        <span>{harnessSourceTitle(backend)}</span>
        <ConnectionDot tone={connectionTone(resource)} />
        <span>{tr(`chat.nativeResources.${resource.status}`)}</span>
        <CatalogToggle
          name={`${harnessSourceTitle(backend)} · ${resource.name}`}
          enabled={resource.selected ?? resource.enabled}
          canToggle={resource.canToggle}
          locked={locked}
          onToggle={() => onToggle?.(backend, resource)}
        />
      </div>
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
          <button
            type="button"
            disabled={locked}
            onClick={() => void onToggle?.(backend, resource, retryTarget)}
          >
            {tr('chat.nativeResources.retry')}
          </button>
        </div>
      )}
      {details &&
        resource.observations?.map((observation) => (
          <p key={observation.sessionId}>
            {observation.sessionId} · {tr(`chat.nativeResources.${observation.status}`)}{' '}
            {observation.reason}
          </p>
        ))}
    </div>
  )
}
