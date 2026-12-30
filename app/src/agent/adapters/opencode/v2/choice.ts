import { isRecord } from '../../../../shared/obj'
import type { OpenCodeClient } from './client'
import { OpenCodeChannelError } from './errors'

/** 대화에 고른 것. 없으면 OpenCode의 기본값을 쓴다. */
export interface OpenCodeChoice {
  /** `provider/model` */
  model?: string
  variant?: string
  agent?: string
}

type Session = Awaited<ReturnType<OpenCodeClient['session']['get']>>
type Selected = Pick<Session, 'agent' | 'model'>

/**
 * 고른 값을 대화에 맞춘다. 지금과 같으면 그대로 두고, 다르면 바꿀 값을 돌려준다.
 * 서버는 없는 이름도 받고 답변을 시작한 뒤에야 실패하므로 여기서 확인한다.
 * 아무것도 고르지 않았는데 대화에 값이 있으면 슬래시 명령이나 터미널이 바꿔 둔 것이라 기본값으로 되돌린다.
 */
export async function openCodeChanges(
  client: OpenCodeClient,
  directory: string,
  current: Selected,
  choice: OpenCodeChoice,
  signal?: AbortSignal
): Promise<Selected> {
  const location = { location: { directory } }
  const changes: Selected = {}
  if (choice.agent !== current.agent) {
    const agents = (await client.agent.list(location, { signal })).data
    const agent = choice.agent ? agents.find(({ id }) => id === choice.agent) : agents[0]
    if (!agent) throw missing(`'${choice.agent}' 에이전트`)
    if (agent.id !== current.agent) changes.agent = agent.id
  }
  const wanted = choice.model ? openCodeModelRef(choice.model) : undefined
  const { variant } = choice
  if (
    wanted?.id !== current.model?.id ||
    wanted?.providerID !== current.model?.providerID ||
    variant !== current.model?.variant
  ) {
    const model = wanted
      ? (await client.model.list(location, { signal })).data.find(
          ({ id, providerID }) => id === wanted.id && providerID === wanted.providerID
        )
      : (await client.model.default(location, { signal })).data
    if (!model) throw missing(`'${choice.model ?? '기본'}' 모델`)
    if (variant && !model.variants.some(({ id }) => id === variant))
      throw missing(`'${variant}' 모델 변형`)
    changes.model = { id: model.id, providerID: model.providerID, variant }
  }
  return changes
}

const missing = (name: string): Error =>
  new OpenCodeChannelError(`OpenCode에 ${name}이 없습니다. 다시 고른 뒤 보내 주세요.`)

export function openCodeModelRef(model: string): { providerID: string; id: string } {
  const slash = model.indexOf('/')
  if (slash < 1 || slash === model.length - 1)
    throw new OpenCodeChannelError('OpenCode 모델은 provider/model 형식이어야 합니다.')
  return { providerID: model.slice(0, slash), id: model.slice(slash + 1) }
}

const child = (value: unknown, key: string): unknown => (isRecord(value) ? value[key] : undefined)

/** 엔진 설정에 적힌 모델의 문맥 한도. */
export function openCodeContextWindow(config: Record<string, unknown>, model: string): number {
  const [provider, ...id] = model.split('/')
  const models = child(child(config.provider, provider), 'models')
  const context = child(child(child(models, id.join('/')), 'limit'), 'context')
  return typeof context === 'number' && context > 0 ? context : 200_000
}
