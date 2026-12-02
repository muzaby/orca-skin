import { memo, useEffect, useId, useMemo, useRef, useState } from 'react'
import { formatRelativeDay, useI18n } from '../../../shared/i18n'
import { Icon } from '../../../shared/ui/Icon'
import { CatalogTabs } from '../../../shared/ui/CatalogTabs'
import { CatalogSearch } from '../../../shared/ui/CatalogSearch'
import { useCatalogSearch } from '../../../shared/hooks/useCatalogSearch'
import { CATALOG_VIRTUALIZE_AFTER } from '../../../shared/ui/virtual/limits'
import {
  VirtualCatalogList,
  type CatalogRowPosition
} from '../../../shared/ui/virtual/VirtualCatalogList'
import { isPinnedSession } from '../lib/sessionPlacement'
import { useAllSessions } from '../hooks/useAllSessions'
import { useBodySearch, type BodyHits } from '../hooks/useBodySearch'
import { renderSnippet } from '../lib/searchSnippet'
import { filterAllSessions, type AllSessionsTab } from '../lib/allSessionsFilter'
import { SessionRow, type AgentAppearanceResolver } from './SessionRow'
import type { SessionListItem } from '../../../../../shared/ipc'

export interface AllSessionsViewProps {
  agentAppearance: AgentAppearanceResolver
  currentSessionId: string | null
  onSelect: (id: string) => void
  onDelete: (id: string) => void
  onRename: (id: string, title: string) => void
  onTogglePin: (id: string, pinned: boolean) => void
}

export interface AllSessionsScreenProps extends AllSessionsViewProps {
  sessions: readonly SessionListItem[]
  loading: boolean
  // 테스트 주입용 — 없으면 헤더 검색과 같은 FTS 채널(useBodySearch)로 본문을 찾는다.
  bodyHits?: BodyHits | null
}

const keyOf = (session: SessionListItem): string => session.id

// 0335 ΔV2 '모든 대화' — DB 의 대화 전체를 프로젝트 목록 페이지(ProjectsScreen)와 같은 틀로
// 보인다: 제목·개수, 전체/고정됨 탭, 검색 아이콘. 행은 SessionRow 의 catalog 변형이고 우측에
// 날짜(ArtifactCatalogRow 선례)를 둔다. 검색은 제목 + 본문(앱 헤더 검색과 같은 FTS)이다.
export function AllSessionsScreen({
  sessions,
  loading,
  agentAppearance,
  currentSessionId,
  onSelect,
  onDelete,
  onRename,
  onTogglePin,
  bodyHits: injectedBodyHits
}: AllSessionsScreenProps): React.JSX.Element {
  const { tr, locale } = useI18n()
  const [tab, setTab] = useState<AllSessionsTab>('all')
  const [query, setQuery] = useState('')
  const search = useCatalogSearch(() => setQuery(''))
  const activeTabRef = useRef<HTMLButtonElement>(null)
  const unpinningId = useRef<string | null>(null)
  const id = useId()
  const [scroller, setScroller] = useState<HTMLDivElement | null>(null)
  const listScroller = useMemo(() => ({ current: scroller }), [scroller])
  const normalizedQuery = query.trim().toLocaleLowerCase()
  const searchedBodyHits = useBodySearch(injectedBodyHits === undefined ? query : '')
  const bodyHits = injectedBodyHits === undefined ? searchedBodyHits : injectedBodyHits
  const visible = useMemo(
    () => filterAllSessions(sessions, tab, query, bodyHits),
    [sessions, tab, query, bodyHits]
  )
  // 고정됨 탭에서 고정을 풀어 행이 사라지면 초점을 탭으로 돌린다(ProjectsScreen 선례).
  useEffect(() => {
    if (unpinningId.current == null || visible.some((s) => s.id === unpinningId.current)) return
    unpinningId.current = null
    if (document.activeElement === document.body)
      activeTabRef.current?.focus({ preventScroll: true })
  }, [visible])

  const renderRow = (
    session: SessionListItem,
    position?: CatalogRowPosition
  ): React.JSX.Element => (
    <SessionRow
      key={session.id}
      variant="catalog"
      position={position}
      catalogPinMark
      catalogDetail={detailOf(session, normalizedQuery ? bodyHits?.get(session.id) : undefined)}
      catalogTrailing={
        <span className="hidden shrink-0 text-caption text-ink3 @[560px]/catalog:block">
          {formatRelativeDay(session.updatedAt, locale)}
        </span>
      }
      session={session}
      appearance={agentAppearance(session.agentKind)}
      isActive={session.id === currentSessionId}
      onSelect={onSelect}
      onDelete={onDelete}
      onRename={onRename}
      onTogglePin={(sessionId, pinned) => {
        if (tab === 'pinned' && !pinned) unpinningId.current = sessionId
        onTogglePin(sessionId, pinned)
      }}
      pinned={isPinnedSession(session)}
    />
  )
  return (
    <section data-all-sessions="" className="flex min-h-0 min-w-0 flex-1 pb-2 pr-2">
      <div
        ref={setScroller}
        className="@container/catalog min-h-0 min-w-0 flex-1 overflow-y-auto scroll-surface"
      >
        <div className="mx-auto w-full max-w-[960px] px-8 pb-10 pt-10">
          <h1 className="m-0 font-serif text-[30px] font-medium tracking-[-0.02em] text-ink">
            {tr('nav.sessions')}
            <span className="ml-2.5 align-middle font-sans text-footnote font-normal tracking-normal text-ink3">
              {tr('common.count', { count: sessions.length })}
            </span>
          </h1>
          <CatalogSearch
            id={id}
            label={tr('sessions.search')}
            placeholder={tr('sessions.searchPlaceholder')}
            value={query}
            onChange={setQuery}
            controls={search}
          >
            <CatalogTabs
              id={id}
              label={tr('nav.sessions')}
              value={tab}
              items={(['all', 'pinned'] as const).map((value) => ({
                value,
                label: tr(`artifactCatalog.${value}`)
              }))}
              onChange={setTab}
              activeTabRef={activeTabRef}
              marker="data-sessions-tab"
            />
          </CatalogSearch>
          <div
            key={tab}
            role="tabpanel"
            data-surface-entry=""
            id={`${id}-items`}
            aria-labelledby={`${id}-${tab}`}
            aria-busy={loading}
          >
            {loading && sessions.length === 0 ? (
              <p role="status" className="py-16 text-center text-footnote text-ink3">
                {tr('common.loading')}
              </p>
            ) : visible.length === 0 ? (
              <div className="flex flex-col items-center gap-3 py-16 text-center text-ink3">
                <Icon
                  name={normalizedQuery ? 'search' : tab === 'pinned' ? 'pin' : 'chat'}
                  size={28}
                />
                <p role="status" className="text-footnote">
                  {tr(
                    normalizedQuery
                      ? 'sessions.noMatches'
                      : tab === 'pinned'
                        ? 'sessions.emptyPinned'
                        : 'sessions.empty'
                  )}
                </p>
              </div>
            ) : visible.length > CATALOG_VIRTUALIZE_AFTER ? (
              <VirtualCatalogList
                items={visible}
                owner={listScroller}
                documentKey={JSON.stringify([tab, normalizedQuery])}
                keyOf={keyOf}
                renderRow={renderRow}
              />
            ) : (
              <ul className="m-0 list-none divide-y divide-border p-0">
                {visible.map((session) => renderRow(session))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}

// 둘째 줄 — 본문 검색 일치면 그 발췌(헤더 검색과 같은 강조), 아니면 작업 폴더.
function detailOf(session: SessionListItem, snippet: string | undefined): React.ReactNode {
  if (snippet)
    return (
      <span data-sessions-snippet="" className="truncate text-caption text-ink3">
        {renderSnippet(snippet)}
      </span>
    )
  return session.cwd ? (
    <span className="truncate text-caption text-ink3" title={session.cwd}>
      {session.cwd}
    </span>
  ) : undefined
}

// 스토어 어댑터 — 화면은 props 만 받아 SSR 렌더 단언이 성립한다(useNavSections 와 같은 이유).
export const AllSessionsView = memo(function AllSessionsView(
  props: AllSessionsViewProps
): React.JSX.Element {
  const { list, loading } = useAllSessions()
  return <AllSessionsScreen {...props} sessions={list} loading={loading} />
})
