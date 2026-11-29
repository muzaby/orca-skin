import { useCallback, useEffect, useState } from 'react'
import { matchPath, useLocation } from 'react-router-dom'
import { DEFAULT_ROUTE_INFO, ROUTES, type RouteInfo } from '../shared/navigation'
import { useI18n } from '../shared/i18n'
import { Header } from './Header'
import { Sidebar } from './Sidebar'
import { OverlayLayer } from './OverlayLayer'
import { RouteSurface } from './RouteSurface'
import { AppRouter } from './router'
import { installScrollHoverPause } from '../shared/ui/scroll/scrollHoverPause'
import { PRODUCT_DISPLAY_NAME } from '../../../shared/product'
import { useChatRouteSync } from './hooks/useChatRouteSync'
import { useChatSessionsSync } from './hooks/useChatSessionsSync'
import { useCompletionNotifier } from './hooks/useCompletionNotifier'
import { useScheduledPromptRelay } from './hooks/useScheduledPromptRelay'
import { useSessionCompletion } from './hooks/useSessionCompletion'
import { useSessionHandlers } from './hooks/useSessionHandlers'
import { useSidebarSlots } from './hooks/useSidebarSlots'
import { useArtifactCatalogViewer } from './hooks/useArtifactCatalogViewer'
import { useProjectDeletion } from './hooks/useProjectDeletion'

// 셸 조립 진입점. App.tsx 의 Provider 합성 직하에서 호출되며, 라우팅에 무관한
// 고정 골격 (Header + Sidebar + main + OverlayLayer) 을 한 곳에서 직접 조립한다.
// cross-feature wiring (chat→sessions 동기화, 세션 핸들러 합성, slot 안정화) 은
// app/hooks/ 의 hook 으로 위임 — AppLayout 본체는 조립만 한다.
export function AppLayout(): React.JSX.Element {
  // 0335 EP-8 ③: one document-level hover pause for every scroll box.
  useEffect(() => installScrollHoverPause(document), [])
  const { pathname } = useLocation()
  const { tr } = useI18n()
  const info = matchRouteInfo(pathname)

  useChatRouteSync()
  useChatSessionsSync()
  useCompletionNotifier()
  useScheduledPromptRelay()
  const handlers = useSessionHandlers()
  useSessionCompletion(handlers.currentSessionId)
  const onDeleteProject = useProjectDeletion()
  const slots = useSidebarSlots(handlers, onDeleteProject)
  const artifactCatalog = useArtifactCatalogViewer()

  // 대화 검색 모달은 셸 단일 인스턴스 — 열기는 Header, 렌더는 OverlayLayer 한 곳.
  // 두 노드 모두 app/ 셸 레이어 안에 있으므로 Context 없이 useState 로 lift.
  const [searchOpen, setSearchOpen] = useState(false)
  const openSearch = useCallback(() => setSearchOpen(true), [])
  const closeSearch = useCallback(() => setSearchOpen(false), [])

  return (
    <div
      className="app-frame-root flex h-full w-full flex-col overflow-hidden bg-bg [font-family:var(--font-app)] text-[13px] leading-[1.45] text-ink"
      data-screen-label={`${PRODUCT_DISPLAY_NAME} · ${tr(info.labelKey)}`}
    >
      <Header onOpenSearch={openSearch} />
      <div className="app-frame-grid relative grid min-h-0 flex-1 grid-cols-1 grid-rows-1 [&>*]:[grid-area:1/1]">
        <div className="app-frame-body z-0 flex min-h-0 min-w-0">
          <Sidebar {...slots} />
          <RouteSurface route={info}>
            <AppRouter artifactCatalog={artifactCatalog} onDeleteProject={onDeleteProject} />
          </RouteSurface>
        </div>
        <OverlayLayer searchOpen={searchOpen} onCloseSearch={closeSearch} />
      </div>
    </div>
  )
}

function matchRouteInfo(pathname: string): RouteInfo {
  for (const r of ROUTES) {
    if (matchPath(r.pattern, pathname)) return r
  }
  return DEFAULT_ROUTE_INFO
}
