import { useRef, useState } from 'react'
import { PluginDetailHeader } from './PluginDetailHeader'
import { ConnectionDot } from './ConnectionDot'
import type { StatusTone } from '../../../../shared/ui/Status'
import type { NativeResource } from '../../../../../../shared/native-resources'
import { Icon } from '../../../../shared/ui/Icon'
import { MenuItem } from '../../../../shared/ui/MenuItem'
import { Modal, ModalActions } from '../../../../shared/ui/Modal'
import { Popover } from '../../../../shared/ui/Popover'
import type { McpServer } from '../../../../../../shared/ipc'
import { useI18n } from '../../../../shared/i18n'

// MCP 서버 상세. 헤더 우측 구성은 SkillDetail 과 같다 — 활성 상태는 **토글**이 갖고,
// 그 밖의 동작(편집·제거)은 케밥 메뉴에 모은다. 버튼을 나란히 늘리면 파괴적 동작이
// 일상 동작과 같은 무게로 보인다.
export function McpDetail({
  server,
  controls,
  choices,
  connection,
  onEdit,
  onRemove
}: {
  server: McpServer
  /** 머리 오른쪽 케밥 왼쪽 — 하네스별 토글(0332 D-029). */
  controls?: React.ReactNode
  choices: React.ReactNode
  /** 하네스 항목들의 대표 연결 상태(0332 D-024). */
  connection?: { tone: StatusTone; status: NativeResource['status'] }
  onEdit: () => void
  onRemove: () => Promise<void>
}): React.JSX.Element {
  const { tr } = useI18n()
  const [menuOpen, setMenuOpen] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [removing, setRemoving] = useState(false)
  const menuRef = useRef<HTMLButtonElement>(null)
  const summary =
    server.transport === 'http'
      ? server.url
      : [server.command, ...server.args].filter(Boolean).join(' ')

  const remove = async (): Promise<void> => {
    setRemoving(true)
    try {
      await onRemove()
      setConfirmOpen(false)
    } finally {
      setRemoving(false)
    }
  }

  return (
    <div className="min-w-0 py-6">
      <PluginDetailHeader
        icon="mcp"
        title={server.name}
        control={controls}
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
          <span key="transport" className="font-mono uppercase">
            {server.transport}
          </span>,
          connection && (
            <span key="status" className="inline-flex items-center gap-g2">
              <ConnectionDot tone={connection.tone} />
              {tr(`chat.nativeResources.${connection.status}`)}
            </span>
          )
        ]}
      />

      {choices}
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
          icon="edit"
          onClick={() => {
            setMenuOpen(false)
            onEdit()
          }}
        >
          {tr('skills.mcpDetail.edit')}
        </MenuItem>
        <MenuItem
          role="menuitem"
          icon="trash"
          danger
          onClick={() => {
            setMenuOpen(false)
            setConfirmOpen(true)
          }}
        >
          {tr('skills.mcpDetail.remove')}
        </MenuItem>
      </Popover>

      <p className="mt-p7 text-body leading-relaxed text-ink2">
        {server.description || summary || tr('common.noDescription')}
      </p>
      <div className="mt-p8 rounded-r5 border border-border bg-bg2 p-p7 text-footnote">
        <div className="mb-g4 text-caption text-ink3">{tr('skills.mcpDetail.configSummary')}</div>
        <pre className="m-0 whitespace-pre-wrap break-all font-mono text-ink2">
          {JSON.stringify(
            server.transport === 'http'
              ? { url: server.url, authEnvKey: server.authEnvKey }
              : { command: server.command, args: server.args, authEnvKey: server.authEnvKey },
            null,
            2
          )}
        </pre>
      </div>

      <Modal
        open={confirmOpen}
        title={tr('skills.mcpDetail.removeTitle')}
        onClose={() => setConfirmOpen(false)}
        width={560}
      >
        <p className="text-body leading-relaxed text-ink2">
          {tr('skills.mcpDetail.removeConfirmBody')}
        </p>
        <pre className="mt-p6 overflow-auto rounded-r4 bg-bg2 p-p6 font-mono text-code text-ink2">
          {server.name}
        </pre>
        <div className="mt-5 flex justify-end gap-2">
          <ModalActions
            onCancel={() => setConfirmOpen(false)}
            onConfirm={() => void remove()}
            confirmLabel={
              removing ? tr('skills.mcpDetail.removing') : tr('skills.mcpDetail.remove')
            }
            confirmDisabled={removing}
          />
        </div>
      </Modal>
    </div>
  )
}
