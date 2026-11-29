import { memo, useRef } from 'react'
import { useI18n } from '../../../shared/i18n'
import { VirtualCatalogList } from '../../../shared/ui/virtual/VirtualCatalogList'
import { isPinnedSession } from '../lib/sessionPlacement'
import { useNavSections } from '../hooks/useNavSections'
import { SessionRow, type AgentAppearanceResolver } from './SessionRow'
import type { SessionListItem } from '../../../../../shared/ipc'

export interface AllSessionsViewProps {
  agentAppearance: AgentAppearanceResolver
  // Same partition input as the Nav's SessionList (0203 ΔV1 EP-9: props only).
  pinnedProjectIds: ReadonlySet<string>
  currentSessionId: string | null
  onSelect: (id: string) => void
  onDelete: (id: string) => void
  onRename: (id: string, title: string) => void
  onTogglePin: (id: string, pinned: boolean) => void
}

const keyOf = (session: SessionListItem): string => session.id

// 0335 D-016·D-017: the "모든 대화" page — the Nav's recent column without the 50-row cap, in the
// same order, rendered in the central content area. Rows are the catalog variant of SessionRow.
export const AllSessionsView = memo(function AllSessionsView({
  agentAppearance,
  pinnedProjectIds,
  currentSessionId,
  onSelect,
  onDelete,
  onRename,
  onTogglePin
}: AllSessionsViewProps): React.JSX.Element {
  const { tr } = useI18n()
  const { recent } = useNavSections(pinnedProjectIds)
  const scroller = useRef<HTMLDivElement>(null)
  const renderRow = (session: SessionListItem): React.JSX.Element => (
    <SessionRow
      key={session.id}
      variant="catalog"
      session={session}
      appearance={agentAppearance(session.agentKind)}
      isActive={session.id === currentSessionId}
      onSelect={onSelect}
      onDelete={onDelete}
      onRename={onRename}
      onTogglePin={onTogglePin}
      pinned={isPinnedSession(session)}
    />
  )
  return (
    <section data-all-sessions="" className="flex min-h-0 min-w-0 flex-1 pb-2 pr-2">
      <div ref={scroller} className="min-h-0 min-w-0 flex-1 overflow-y-auto scroll-surface">
        <div className="mx-auto w-full max-w-[960px] px-8 pb-10 pt-10">
          <h1 className="m-0 font-serif text-[30px] font-medium tracking-[-0.02em] text-ink">
            {tr('nav.sessions')}
            <span className="ml-2.5 align-middle font-sans text-footnote font-normal tracking-normal text-ink3">
              {tr('common.count', { count: recent.length })}
            </span>
          </h1>
          <div className="mt-6">
            {recent.length === 0 ? (
              <div className="px-1 text-[12px] text-ink3">{tr('sessions.empty')}</div>
            ) : (
              <VirtualCatalogList
                items={recent}
                owner={scroller}
                documentKey="all-sessions"
                keyOf={keyOf}
                renderRow={renderRow}
              />
            )}
          </div>
        </div>
      </div>
    </section>
  )
})
