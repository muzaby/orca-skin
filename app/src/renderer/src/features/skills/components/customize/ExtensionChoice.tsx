import type { Backend } from '../../../../../../shared/ipc'
import type { NativeResource } from '../../../../../../shared/native-resources'
import { harnessSourceTitle } from '../../../../../../shared/extension-sources'
import { useI18n } from '../../../../shared/i18n'
import { CatalogToggle } from './CatalogToggle'

export type CatalogEntry = { backend: Backend; resource: NativeResource }

// 카드(기본)는 토글뿐이다 — 연결 상태 점·글을 두지 않는다(0332 D-021·D-027). 상세 머리의 토글도 이 카드
// 형태를 쓴다(D-029). 상세 본문(`details`)은 제한 사유·재시도만 보인다 — 하네스·상태는 상세 보조 줄이,
// 다음 입력 적용·세션 관측은 보이지 않는다(D-028·D-033). 보일 것이 없으면 그리지 않는다.
export function ExtensionChoice({
  entry: { backend, resource },
  failedTarget,
  onToggle,
  details = false
}: {
  entry: CatalogEntry
  failedTarget?: boolean
  onToggle?: (backend: Backend, resource: NativeResource, desired?: boolean) => void | Promise<void>
  details?: boolean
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
        {toggle}
      </div>
    )
  if (!reason && retryTarget === undefined) return null
  return (
    <div data-extension-details={backend} className="min-w-0 text-caption text-ink3">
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
    </div>
  )
}

// Orcinus orca가 관리하는 MCP(사용자 MCP·내장 서비스)는 하네스별 항목이 여럿이어도 토글 1개로
// 전역 관리한다(0332 D-034). 켜짐 = 모든 하네스 항목이 켜짐. 누르면 반대 값을, 그 값이 아니고 바꿀 수
// 있는 항목마다 한 번씩 쓴다.
export function ManagedChoice({
  entries,
  name,
  onToggle
}: {
  entries: readonly CatalogEntry[]
  name: string
  onToggle?: (backend: Backend, resource: NativeResource, desired?: boolean) => void | Promise<void>
}): React.JSX.Element {
  const on = entries.every(({ resource }) => resource.selected ?? resource.enabled)
  return (
    <div data-managed-choice="" className="flex shrink-0 items-center">
      <CatalogToggle
        name={name}
        enabled={on}
        canToggle={entries.some(({ resource }) => resource.canToggle)}
        onToggle={async () => {
          const desired = !on
          await Promise.all(
            entries
              .filter(
                ({ resource }) =>
                  resource.canToggle && (resource.selected ?? resource.enabled) !== desired
              )
              .map(({ backend, resource }) => onToggle?.(backend, resource, desired))
          )
        }}
      />
    </div>
  )
}
