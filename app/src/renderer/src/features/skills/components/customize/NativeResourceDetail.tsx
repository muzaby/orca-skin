import { useRef, useState } from 'react'
import type { Backend } from '../../../../../../shared/ipc'
import type { NativeResource } from '../../../../../../shared/native-resources'
import { useI18n } from '../../../../shared/i18n'
import { Icon } from '../../../../shared/ui/Icon'
import { MenuItem } from '../../../../shared/ui/MenuItem'
import { Popover } from '../../../../shared/ui/Popover'
import { toggleConnection } from '../../lib/connectionTone'
import { ConnectionDot } from './ConnectionDot'
import { ExtensionChoice, type CatalogEntry } from './ExtensionChoice'
import { PluginDetailHeader } from './PluginDetailHeader'

// 하네스 네이티브 플러그인·MCP 상세(0332 D-028·D-029). 머리 오른쪽은 스킬 상세와 같은 [토글][케밥]이고,
// 보조 줄은 연결 상태(점 + 글)뿐이다 — 하네스 이름과 본문 하단의 같은 상태 줄은 두지 않는다. 설정 위치는
// 케밥 메뉴의 ‘폴더에서 보기’(스킬 탭과 같은 이름)로 연다.
export function NativeResourceDetail({
  entry,
  failedTarget,
  onToggle,
  onOpen
}: {
  entry: CatalogEntry
  failedTarget?: boolean
  onToggle: (backend: Backend, resource: NativeResource, desired?: boolean) => void | Promise<void>
  onOpen: () => void
}): React.JSX.Element {
  const { tr } = useI18n()
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef<HTMLButtonElement>(null)
  const { resource } = entry
  // 점·글은 토글과 같은 상태를 말한다(0332 D-032).
  const state = toggleConnection(resource)
  return (
    <div className="flex flex-col gap-g6 py-6">
      <PluginDetailHeader
        icon={resource.kind === 'mcp' ? 'mcp' : 'electricalServices'}
        title={resource.name}
        control={<ExtensionChoice entry={entry} onToggle={onToggle} />}
        menu={
          <button
            ref={menuRef}
            type="button"
            aria-label={tr('common.more')}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((v) => !v)}
            className="grid h-7 w-7 cursor-pointer place-items-center rounded-r4 border-0 bg-transparent text-ink3 hover:bg-fill-uncontained-hover hover:text-ink2"
          >
            <Icon name="kebab" size={15} />
          </button>
        }
        meta={[
          <span key="status" className="inline-flex items-center gap-g2">
            <ConnectionDot tone={state.tone} />
            {tr(`chat.nativeResources.${state.status}`)}
          </span>
        ]}
      />
      <Popover
        open={menuOpen}
        anchorRef={menuRef}
        onClose={() => setMenuOpen(false)}
        placement="bottom"
        align="end"
        className="min-w-[200px]"
      >
        <MenuItem
          role="menuitem"
          icon="folder"
          disabled={resource.canOpen === false}
          onClick={() => {
            setMenuOpen(false)
            onOpen()
          }}
        >
          {tr('skills.detail.showInFolder')}
        </MenuItem>
      </Popover>
      {resource.description && <p>{resource.description}</p>}
      <ExtensionChoice entry={entry} details failedTarget={failedTarget} onToggle={onToggle} />
    </div>
  )
}
