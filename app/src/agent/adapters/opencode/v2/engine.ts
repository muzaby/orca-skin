import { isRecord } from '../../../../shared/obj'

/** 서버에 넘길 엔진 설정 */
export interface OpenCodeEngine {
  /** 다른 설정 파일보다 뒤에 읽히는 자리에 넣을 것 */
  content: Record<string, unknown>
  /** 쓸 제공자를 고르는 값. 앞선 파일이 이기므로 프로젝트 설정보다 먼저 읽히는 자리에 넣는다. */
  providers: Record<string, unknown>
  /** 앱이 빈 값을 채운 모델(`provider/model`) */
  filled: string[]
}

const PROVIDER_LISTS = ['enabled_providers', 'disabled_providers']

/**
 * 적지 않은 값을 1.x와 같게 채운다. 2.x는 모르는 모델에 한도 200,000 토큰과 이미지 입력과 변형 셋을 붙인다.
 * 카탈로그에 있는 모델(`known`)은 그대로 둔다. 채우면 카탈로그의 값을 잃는다.
 */
export function openCodeEngine(
  config: Record<string, unknown> = {},
  known: ReadonlySet<string> = new Set()
): OpenCodeEngine {
  const content = { ...config }
  const providers: Record<string, unknown> = {}
  for (const name of PROVIDER_LISTS)
    if (content[name] !== undefined) {
      providers[name] = content[name]
      delete content[name]
    }
  const filled: string[] = []
  const fill = (id: string, model: Record<string, unknown>): Record<string, unknown> => {
    const values = {
      limit: { context: 0, output: 0 },
      modalities: { input: ['text'], output: ['text'] },
      ...(model.reasoning === true ? {} : { variants: {} }),
      ...model
    }
    if (known.has(id) || Object.keys(values).length === Object.keys(model).length) return model
    filled.push(id)
    return values
  }
  if (isRecord(content.provider))
    content.provider = Object.fromEntries(
      Object.entries(content.provider).map(([provider, value]) => {
        if (!isRecord(value) || !isRecord(value.models)) return [provider, value]
        const models = Object.entries(value.models).map(([model, details]) => [
          model,
          fill(`${provider}/${model}`, isRecord(details) ? details : {})
        ])
        return [provider, { ...value, models: Object.fromEntries(models) }]
      })
    )
  return { content, providers, filled }
}

/** 엔진 설정에서 끈 변형. 2.x는 끈 변형도 목록에 낸다. */
export function isOpenCodeVariantOff(
  config: Record<string, unknown> | undefined,
  { providerID, id }: { providerID: string; id: string },
  variant: string
): boolean {
  const at = (value: unknown, key: string): unknown => (isRecord(value) ? value[key] : undefined)
  const model = at(at(at(config?.provider, providerID), 'models'), id)
  return at(at(at(model, 'variants'), variant), 'disabled') === true
}
