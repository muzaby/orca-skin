import { readFile } from 'node:fs/promises'
import { parseOpenCodeConfig } from '../../../../node/adapters/opencode/config'
import { isRecord } from '../../../../shared/obj'
import type { OpenCodeClient } from './client'
import { OpenCodeChannelError } from './errors'
import type { OpenCodePolicySource } from './policy'
import { openCodePathKey } from './server-profile'

/** 대화에 고른 것. 없으면 OpenCode의 기본값을 쓴다. */
export interface OpenCodeChoice {
  /** `provider/model` */
  model?: string
  variant?: string
  agent?: string
}

type Session = Awaited<ReturnType<OpenCodeClient['session']['get']>>
type Selected = Pick<Session, 'agent' | 'model'>
interface Place {
  client: OpenCodeClient
  directory: string
  policy: OpenCodePolicySource
}

/**
 * 고른 값을 대화에 맞춘다. 지금과 같으면 그대로 두고, 다르면 바꿀 값을 돌려준다.
 * 서버는 없는 이름도 받고 답변을 시작한 뒤에야 실패하므로 여기서 확인한다.
 * 아무것도 고르지 않았는데 대화에 값이 있으면 슬래시 명령이나 터미널이 바꿔 둔 것이라 기본값으로 되돌린다.
 */
export async function openCodeChanges(
  { client, directory, policy }: Place,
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
    if (!model) {
      const entries = wanted && (await client.config.get(location, { signal }))
      const blocked = entries && (await blockedProvider(entries, wanted.providerID, policy))
      throw blocked
        ? new OpenCodeChannelError(blocked)
        : missing(`'${choice.model ?? '기본'}' 모델`)
    }
    if (variant && !model.variants.some(({ id }) => id === variant))
      throw missing(`'${variant}' 모델 변형`)
    changes.model = { id: model.id, providerID: model.providerID, variant }
  }
  return changes
}

/**
 * 설정이 제공자를 막았으면 무엇을 고칠지 알린다. 막힌 제공자의 모델은 목록에 없을 뿐이라 서버는 까닭을 말하지 않는다.
 * 앞선 문서가 이기고, 한 문서 안에서는 뒤에 적힌 문장이 이긴다.
 */
async function blockedProvider(
  entries: Awaited<ReturnType<OpenCodeClient['config']['get']>>,
  provider: string,
  source: OpenCodePolicySource
): Promise<string | undefined> {
  for (const entry of entries) {
    if (entry.type !== 'document') continue
    const statement = (entry.info.policies ?? []).findLast(
      ({ action, resource }) => action === 'provider.use' && matches(resource, provider)
    )
    if (!statement) continue
    if (statement.effect === 'allow') return undefined
    const { path } = entry
    const blocked = `OpenCode 설정이 '${provider}' 제공자를 막았습니다.`
    // 앱이 넘긴 것은 엔진 설정에 적힌 값이다
    if (!path || (source.content && openCodePathKey(path) === openCodePathKey(source.path)))
      return `${blocked} 엔진 설정의 enabled_providers와 disabled_providers를 확인한 뒤 다시 보내 주세요.`
    const file = await readFile(path, 'utf8')
      .then(parseOpenCodeConfig)
      .catch(() => undefined)
    const listed = (name: string): boolean | undefined => {
      const names = isRecord(file) ? file[name] : undefined
      return Array.isArray(names) ? names.includes(provider) : undefined
    }
    let key = 'policies'
    if (listed('enabled_providers') === false) key = 'enabled_providers'
    else if (listed('disabled_providers')) key = 'disabled_providers'
    return `${blocked} ${path}의 ${key}를 고친 뒤 다시 보내 주세요.`
  }
  return undefined
}

/** `*`는 아무 글자나 여러 개다. */
const matches = (pattern: string, name: string): boolean =>
  new RegExp(
    `^${pattern
      .split('*')
      .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
      .join('.*')}$`
  ).test(name)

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
export function openCodeContextWindow(config: Record<string, unknown>, model = ''): number {
  const [provider, ...id] = model.split('/')
  const models = child(child(config.provider, provider), 'models')
  const context = child(child(child(models, id.join('/')), 'limit'), 'context')
  return typeof context === 'number' && context > 0 ? context : 200_000
}
