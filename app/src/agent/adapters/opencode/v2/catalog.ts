import { realpath } from 'node:fs/promises'
import {
  openCodeSkillRoots,
  parseOpenCodeModels,
  withinSkillRoot
} from '../../../../node/adapters/opencode/config'
import { OPENCODE_DEFAULT_AGENTS } from '../../../../shared/harness'
import type { AgentEnvironment } from '../../../../shared/ipc'
import type {
  NativeCommand,
  NativeComposerCatalog,
  NativeResource
} from '../../../../shared/native-resources'
import { isRecord } from '../../../../shared/obj'
import type { HarnessListedModel } from '../../common/harness-config'
import type { OpenCodeClient } from './client'
import { openCodePlugin } from './configured-resources'
import { isOpenCodeVariantOff } from './engine'

/** 폴더 하나에서 읽는 목록. 화면이 보기만 할 때도 읽으므로 무엇도 시작하지 않는다. */
export class OpenCodeLists {
  private readonly location: { location: { directory: string } }

  constructor(
    private readonly client: OpenCodeClient,
    directory: string,
    /** 엔진 설정 */
    private readonly config?: Record<string, unknown>,
    private readonly env?: Readonly<Record<string, string>>
  ) {
    this.location = { location: { directory } }
  }

  async agents(signal?: AbortSignal): Promise<NativeComposerCatalog['agents']> {
    const { data } = await this.client.agent.list(this.location, { signal })
    return data
      .filter(({ mode, hidden }) => mode !== 'subagent' && !hidden)
      .map(({ id, description, model }) => ({
        // 앱은 에이전트를 1.x의 이름으로 저장했다. 2.x에서는 그것이 ID다.
        name: id,
        description,
        ...(model ? { model: `${model.providerID}/${model.id}` } : {}),
        ...(model?.variant ? { variant: model.variant } : {})
      }))
  }

  async models(signal?: AbortSignal): Promise<(HarnessListedModel & { variants: string[] })[]> {
    const { data } = await this.client.model.list(this.location, { signal })
    return data.map((model) => ({
      id: `${model.providerID}/${model.id}`,
      name: model.name,
      variants: model.variants
        .map(({ id }) => id)
        .filter((variant) => !isOpenCodeVariantOff(this.config, model, variant))
    }))
  }

  async plugins(signal?: AbortSignal): Promise<NativeResource[]> {
    const { data } = await this.client.plugin.list(this.location, { signal })
    return data.flatMap(({ source, state }): NativeResource[] => {
      if (source.type !== 'package' && source.type !== 'local') return []
      const spec = source.type === 'local' ? source.path : source.target
      return [openCodePlugin(spec, state.status === 'active' ? 'enabled' : 'failed')]
    })
  }

  /** `/이름`으로 부르는 명령과 스킬. 스킬 목록에는 OpenCode의 스킬 폴더에 있는 것만 보인다. */
  async commands(signal?: AbortSignal): Promise<NativeCommand[]> {
    const { directory } = this.location.location
    const [commands, skills, roots] = await Promise.all([
      this.client.command.list(this.location, { signal }),
      this.client.skill.list(this.location, { signal }),
      openCodeSkillRoots(directory, { ...process.env, ...this.env })
    ])
    const row = (
      { name, description = '' }: { name: string; description?: string },
      skill: boolean
    ): NativeCommand => ({ name, description, argumentHint: '', source: 'harness', skill })
    return [
      ...commands.data.map((command) => row(command, false)),
      ...(await Promise.all(
        skills.data.map(async (skill) => {
          const file = await realpath(skill.path).catch(() => skill.path)
          return row(
            skill,
            roots.some((root) => withinSkillRoot(file, root))
          )
        })
      ))
    ]
  }
}

/** 서버를 띄우지 않고 엔진 설정에서 만드는 목록 */
export function openCodeCatalog(
  entry: AgentEnvironment,
  config: Record<string, unknown>
): AgentEnvironment {
  const agents: Record<string, unknown> = {
    ...Object.fromEntries(OPENCODE_DEFAULT_AGENTS.map((name) => [name, {}])),
    ...(isRecord(config.agent) ? config.agent : {})
  }
  return {
    ...entry,
    // 호스트에서 읽은 행의 모델은 그 결과를 그대로 쓴다
    models: entry.source === 'runtime' ? entry.models : parseOpenCodeModels(config),
    agents: Object.entries(agents).flatMap(([name, value]) => {
      if (!isRecord(value) || value.hidden || value.disable || value.mode === 'subagent') return []
      const { description } = value
      return [{ name, ...(typeof description === 'string' ? { description } : {}) }]
    })
  }
}
