import { memo, useRef, useState } from 'react'
import { useSessionsState } from '../store/sessionsStore'
import { navIconState, type NavIconState } from '../lib/navIconState'
import { ArcSpinner } from '../../../shared/ui/ArcSpinner'
import { Dot } from '../../../shared/ui/Status'
import { Icon, type IconName } from '../../../shared/ui/Icon'
import { KebabButton } from '../../../shared/ui/KebabButton'
import { MenuItem } from '../../../shared/ui/MenuItem'
import { Popover } from '../../../shared/ui/Popover'
import type { CatalogRowPosition } from '../../../shared/ui/virtual/VirtualCatalogList'
import { CatalogListRow } from '../../../shared/ui/CatalogListRow'
import { RenameInput } from '../../../shared/ui/RenameInput'
import { openConfirmDialog } from '../../../shared/ui/confirmDialogStore'
import { useI18n } from '../../../shared/i18n'
import type { SessionListItem } from '../../../../../shared/ipc'
import type { AgentKind } from '../../../../../shared/agent-kind'
import type { MessageKey } from '../../../shared/i18n'

const STATUS_LABEL: Record<Exclude<NavIconState, 'default'>, MessageKey> = {
  'in-progress': 'sessions.status.generating',
  'unseen-complete': 'sessions.status.completed',
  'awaiting-response': 'sessions.status.awaitingResponse'
}

export interface SessionAgentAppearance {
  readonly navIcon: IconName
  readonly label: MessageKey
}
export type AgentAppearanceResolver = (kind: AgentKind) => SessionAgentAppearance

// 한 시점에 한 행만 메뉴 / rename 모드. 각 행이 로컬 state 를 갖고 자기 popover 를
// anchor 한다. Popover atom 의 outside-click 핸들러가 다른 행 클릭 시 자동 닫음.
// Sidebar 와 ProjectDetailScreen 양쪽에서 재사용 (kebab/rename/delete UX 통일).
export interface SessionRowProps {
  appearance: SessionAgentAppearance
  variant?: 'nav' | 'catalog'
  session: SessionListItem
  isActive: boolean
  onSelect?: (sessionId: string) => void
  onDelete?: (sessionId: string) => void
  onRename?: (sessionId: string, title: string) => void
  // continuity draft(미물질화, 0064 r4) 행은 rename 불가 — 마커 제목이 main 의 initialTitle
  // 에서 오므로 draft 단계 rename 은 물질화 시 덮여 유실된다. 메뉴에서 항목을 숨긴다.
  renameable?: boolean
  // 0129 고정 토글 — 핸들러가 있으면 kebab 에 고정/해제 항목이 나온다. pinned=현재 상태.
  onTogglePin?: (sessionId: string, pinned: boolean) => void
  pinned?: boolean
  // catalog 전용(0335 ΔV2 — ProjectCatalogRow 와 같은 카드): 가상 창 위치, 제목 옆 고정 표시,
  // 둘째 줄 작업 폴더.
  position?: CatalogRowPosition
  catalogDetail?: boolean
}

// memo(0108) — 제목 이벤트/목록 재조회가 목록 배열 identity 를 갈아도, sessionsStore 가
// 비변경 엔티티의 참조를 보존하므로(patchSession 패치 + mergeItems 동일값 bail-out)
// 실제로 바뀐 행만 재렌더된다.
export const SessionRow = memo(function SessionRow({
  appearance,
  variant = 'nav',
  session,
  isActive,
  onSelect,
  onDelete,
  onRename,
  renameable = true,
  onTogglePin,
  pinned = false,
  position,
  catalogDetail = false
}: SessionRowProps): React.JSX.Element {
  const { tr } = useI18n()
  const [menuOpen, setMenuOpen] = useState(false)
  const [renaming, setRenaming] = useState(false)
  const kebabRef = useRef<HTMLButtonElement>(null)
  const attention = useSessionsState((state) => state.unseenAttention.get(session.id))
  const generating = useSessionsState((state) => state.generatingSessionIds.has(session.id))
  const iconState = navIconState({ generating, attention, isActive })
  const modeIcon = (
    <span
      role="img"
      aria-label={tr(appearance.label)}
      data-context="session-agent-kind"
      className="inline-flex shrink-0"
    >
      <Icon name={appearance.navIcon} size={variant === 'catalog' ? 20 : 14} />
    </span>
  )

  const label = (session.title?.trim() || session.preview?.trim() || tr('common.newChat')).slice(
    0,
    60
  )

  // 메뉴 항목이 하나도 없으면(이름변경 불가 + 삭제 핸들러 없음 — 활성 '새 대화' draft 행)
  // kebab 자체를 렌더하지 않는다(0065). 고정 토글이 있으면 메뉴를 노출한다.
  const hasMenu = renameable || onDelete != null || onTogglePin != null
  const statusSlot = (hide: string): React.JSX.Element | null =>
    iconState === 'default' || (hasMenu && menuOpen) ? null : (
      <span
        role="img"
        aria-label={tr(STATUS_LABEL[iconState])}
        data-context="session-status"
        data-state={iconState}
        className={`grid h-5 w-5 shrink-0 place-items-center ${hide}`}
      >
        {iconState === 'in-progress' ? <ArcSpinner /> : <Dot tone="blue" />}
      </span>
    )
  const statusHide = hasMenu
    ? variant === 'catalog'
      ? 'group-hover/catalog-row:hidden'
      : 'group-hover/session:hidden'
    : ''

  const startRename = (): void => {
    setMenuOpen(false)
    setRenaming(true)
  }

  const commitRename = (next: string): void => {
    const trimmed = next.trim()
    setRenaming(false)
    if (trimmed === '' || trimmed === label) return
    onRename?.(session.id, trimmed)
  }

  const cancelRename = (): void => {
    setRenaming(false)
  }

  if (renaming) {
    const Root = variant === 'catalog' ? 'li' : 'div'
    return (
      <Root
        className={`app-frame-session-row flex items-center gap-1.5 rounded-md px-2 py-[5px] text-[12.5px] ${
          isActive ? 'bg-fill-uncontained-active text-ink' : 'text-t7'
        }`}
        data-context="session"
        data-state={isActive ? 'active' : 'inactive'}
        data-behavior="interactive renaming"
        data-session-id={session.id}
      >
        {modeIcon}
        <RenameInput
          initial={label}
          onCommit={commitRename}
          onCancel={cancelRename}
          maxLength={120}
          ariaLabel={tr('sessions.renameAria')}
          autoSize
        />
        {statusSlot('ml-auto')}
      </Root>
    )
  }

  const actions = hasMenu && (
    <>
      <KebabButton
        ref={kebabRef}
        open={menuOpen}
        onToggle={(e) => {
          e.stopPropagation()
          setMenuOpen((v) => !v)
        }}
        revealClass={
          variant === 'catalog' ? 'group-hover/catalog-row:grid' : 'group-hover/session:grid'
        }
        ariaLabel={tr('sessions.menuAria')}
      />
      <Popover open={menuOpen} anchorRef={kebabRef} onClose={() => setMenuOpen(false)}>
        <div role="menu" className="flex w-[140px] flex-col py-1">
          {onTogglePin != null && (
            <MenuItem
              role="menuitem"
              icon="pin"
              iconSize={12}
              onClick={(e) => {
                e.stopPropagation()
                setMenuOpen(false)
                onTogglePin(session.id, !pinned)
              }}
            >
              <span>{tr(pinned ? 'common.unpin' : 'common.pin')}</span>
            </MenuItem>
          )}
          {renameable && (
            <MenuItem
              role="menuitem"
              icon="edit"
              iconSize={12}
              onClick={(e) => {
                e.stopPropagation()
                startRename()
              }}
            >
              <span>{tr('common.rename')}</span>
            </MenuItem>
          )}
          {onDelete != null && (
            <MenuItem
              role="menuitem"
              danger
              icon="trash"
              iconSize={12}
              onClick={(e) => {
                e.stopPropagation()
                setMenuOpen(false)
                openConfirmDialog({
                  title: tr('sessions.deleteDialogTitle'),
                  message: `${tr('sessions.deleteDialogMessage')} ${tr('chat.artifacts.retainedOnSessionDelete')}`,
                  confirmLabel: tr('common.delete'),
                  danger: true,
                  onConfirm: () => onDelete(session.id)
                })
              }}
            >
              <span>{tr('common.delete')}</span>
            </MenuItem>
          )}
        </div>
      </Popover>
    </>
  )

  if (variant === 'catalog') {
    return (
      <CatalogListRow
        {...position}
        data-context="project-session"
        data-session-id={session.id}
        selected={isActive}
        icon={modeIcon}
        title={
          <>
            <span className="truncate" title={label}>
              {label}
            </span>
            {catalogDetail && pinned && (
              <Icon name="pin" size={13} className="shrink-0 text-ink3" />
            )}
          </>
        }
        detail={
          catalogDetail && session.cwd ? (
            <span className="truncate text-caption text-ink3" title={session.cwd}>
              {session.cwd}
            </span>
          ) : undefined
        }
        openProps={{ onClick: () => onSelect?.(session.id) }}
        actions={
          <>
            {statusSlot(statusHide)}
            {actions}
          </>
        }
      />
    )
  }

  return (
    <div
      onClick={() => onSelect?.(session.id)}
      className={`app-frame-session-row group/session relative flex cursor-pointer items-center gap-1.5 rounded-md px-2 py-[5px] text-[12.5px] transition-colors ${
        isActive ? 'bg-fill-uncontained-active text-ink' : 'text-t7 hover:bg-fill-uncontained-hover'
      }`}
      data-context="session"
      data-state={isActive ? 'active' : 'inactive'}
      data-behavior="interactive selectable"
      data-session-id={session.id}
      title={label}
    >
      {modeIcon}
      <span className="min-w-0 flex-1 overflow-hidden text-ellipsis whitespace-nowrap">
        {label}
      </span>
      {statusSlot(statusHide)}
      {actions}
    </div>
  )
})
