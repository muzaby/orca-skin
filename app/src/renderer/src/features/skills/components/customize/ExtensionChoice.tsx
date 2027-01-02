import type { Backend } from '../../../../../../shared/ipc'
import type { NativeResource } from '../../../../../../shared/native-resources'
import { harnessSourceTitle } from '../../../../shared/extension-sources'
import { CatalogToggle } from './CatalogToggle'

export type CatalogEntry = { backend: Backend; resource: NativeResource }

// 토글 하나다 — 카드와 상세 머리가 함께 쓴다(0332 D-027·D-029). 연결 상태는 상세 보조 줄이 점과 글로 한 번 말한다. 제한 사유 ·
// 연결 실패 · 저장 실패를 여기서 글로 설명하지 않는다(0367 D-005).
export function ExtensionChoice({
  entry: { backend, resource },
  onToggle
}: {
  entry: CatalogEntry
  onToggle?: (backend: Backend, resource: NativeResource, desired?: boolean) => void | Promise<void>
}): React.JSX.Element {
  return (
    <div data-extension-choice={backend} className="flex shrink-0 items-center gap-g2">
      <CatalogToggle
        name={`${harnessSourceTitle(backend)} · ${resource.name}`}
        enabled={resource.selected ?? resource.enabled}
        canToggle={resource.canToggle}
        onToggle={() => onToggle?.(backend, resource)}
      />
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
