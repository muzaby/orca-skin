import type { AgentEnvironment } from '../../../../../../shared/ipc'
import { orderAgentEnvironments } from '../../../../../../shared/harness'
import { Icon } from '../../../../shared/ui/Icon'

import { useI18n } from '../../../../shared/i18n'
import { HarnessLogo } from '../../../../shared/ui/HarnessLogo'
import { MenuItem, MenuTitle } from '../../../../shared/ui/MenuItem'
import { modelPresentation } from '../../harnesses/modelPresentation'
import { modelKey, type ModelSelection } from './modelSelection'

interface ModelMenuProps {
  agents: AgentEnvironment[]
  sessionBackend: string | null
  selection: ModelSelection | null
  onPick: (selection: ModelSelection) => void
}

// harness-provider 키(`<harnessId>-<modelProviderId>`)로만 묶고, 그 아래는 모델 한 줄씩.
// Claude는 실제 모델 식별자를, OpenCode는 native 카탈로그 이름을 표시한다.
// 선택 키는 모두 modelKey로 유지하므로 표시 이름이 같아도 실행 대상을 구분한다.
// 활자는 모드 팝오버와 같은 계단을 쓴다(MenuTitle 11px / 라벨 13px / 보조 11.5px).
export function ModelMenu({
  agents,
  sessionBackend,
  selection,
  onPick
}: ModelMenuProps): React.JSX.Element {
  const { tr } = useI18n()
  const visible = orderAgentEnvironments(
    agents.filter(
      (agent) => agent.supported && (!sessionBackend || agent.adapter === sessionBackend)
    )
  )
  if (visible.length === 0) {
    return (
      <div className="w-[260px] px-3 py-2 text-[12px] text-ink3">
        {tr('chat.composer.noModels')}
      </div>
    )
  }
  return (
    <div role="none" className="flex max-h-[320px] w-[300px] flex-col overflow-auto scroll-surface">
      <MenuTitle>{tr('chat.composer.modelMenuTitle')}</MenuTitle>
      {visible.map((agent) => (
        <div key={agent.key} className="pt-1">
          <MenuTitle
            leading={
              (agent.adapter === 'claude' || agent.adapter === 'opencode') && (
                <HarnessLogo backend={agent.adapter} className="size-3.5 shrink-0" />
              )
            }
          >
            <span className="uppercase tracking-[0.06em]">{agent.key}</span>
          </MenuTitle>
          {agent.models.map((model) => {
            // 행 식별자 = 선택 식별자(`modelKey`) — `[1m]` 을 실으므로 `X` 와 `X[1m]` 이 서로 다른
            // key 를 갖고 활성 표시도 한 행에만 켜진다. base 이름으로 돌아가면 두 행이 한 항목이
            // 되어 React key 가 충돌하고 체크가 둘 다 켜진다.
            const modelId = modelKey(model)
            const active = selection?.providerKey === agent.key && selection.modelFamily === modelId
            return (
              <MenuItem
                key={`${agent.key}/${modelId}`}
                role="menuitemradio"
                aria-checked={active}
                onClick={() =>
                  onPick({
                    providerKey: agent.key,
                    modelFamily: modelId,
                    modelAlias: model.alias,
                    ...(model.resolvedModel !== undefined
                      ? { resolvedModel: model.resolvedModel }
                      : {}),
                    adapter: agent.adapter
                  })
                }
              >
                <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-ink">
                  {modelPresentation(agent.adapter).menu({ alias: model.alias, identity: modelId })}
                </span>
                {model.oneMillionContext && (
                  <span className="shrink-0 text-[11.5px] text-ink3">1M</span>
                )}
                {model.isDefault && (
                  <span className="shrink-0 text-[11.5px] text-rust">default</span>
                )}
                {active && <Icon name="check" size={12} className="shrink-0" />}
              </MenuItem>
            )
          })}
        </div>
      ))}
    </div>
  )
}
