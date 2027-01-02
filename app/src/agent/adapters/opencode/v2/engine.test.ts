import { describe, expect, it } from 'vitest'
import { isOpenCodeVariantOff, openCodeEngine } from './engine'

const FILLED = {
  limit: { context: 0, output: 0 },
  modalities: { input: ['text'], output: ['text'] },
  variants: {}
}
const engine = (
  models: unknown,
  known: string[] = []
): { models: unknown; filled: ReturnType<typeof openCodeEngine>['filled'] } => {
  const { content, filled } = openCodeEngine({ provider: { p: { models } } }, new Set(known))
  return { models: (content.provider as { p: { models: unknown } }).p.models, filled }
}

describe('적지 않은 값을 채운다', () => {
  it.each<[string, unknown, object]>([
    ['이름만 적었다', { name: 'M' }, { name: 'M', ...FILLED }],
    ['아무것도 적지 않았다', {}, FILLED],
    ['객체가 아니다', null, FILLED],
    ['한도를 적었다', { limit: { context: 9 } }, { ...FILLED, limit: { context: 9 } }],
    [
      '이미지를 받는다고 적었다',
      { modalities: { input: ['text', 'image'] } },
      { ...FILLED, modalities: { input: ['text', 'image'] } }
    ],
    ['변형을 적었다', { variants: { deep: {} } }, { ...FILLED, variants: { deep: {} } }],
    [
      '추론 모델이다',
      { reasoning: true },
      { reasoning: true, limit: FILLED.limit, modalities: FILLED.modalities }
    ],
    ['추론 모델이 아니다', { reasoning: false }, { reasoning: false, ...FILLED }]
  ])('%s', (_name, model, expected) => {
    expect(engine({ 'a/m': model })).toEqual({ models: { 'a/m': expected }, filled: ['p/a/m'] })
  })

  it('제공자의 다른 설정은 그대로 둔다', () => {
    const p = { npm: 'sdk', options: { baseURL: 'http://p' }, models: { m: {} } }
    expect(openCodeEngine({ provider: { p } }).content).toEqual({
      provider: { p: { ...p, models: { m: FILLED } } }
    })
  })

  it('카탈로그에 있는 모델과 모두 적은 모델은 그대로 둔다', () => {
    const models = { known: { name: 'K' }, full: { ...FILLED, name: 'F' }, mine: {} }
    expect(engine(models, ['p/known', 'q/mine'])).toEqual({
      models: { ...models, mine: FILLED },
      filled: ['p/mine']
    })
  })

  it('모델을 적지 않은 제공자와 다른 설정은 그대로 둔다', () => {
    const provider = { a: { options: {} }, b: null, c: { models: [] } }
    expect(openCodeEngine({ model: 'a/m', provider })).toEqual({
      content: { model: 'a/m', provider },
      providers: {},
      filled: []
    })
    expect(openCodeEngine()).toEqual({ content: {}, providers: {}, filled: [] })
    expect(openCodeEngine({ provider: 'text' }).content).toEqual({ provider: 'text' })
  })
})

it('쓸 제공자를 고르는 값은 따로 뺀다', () => {
  const config = { model: 'p/m', enabled_providers: ['p'], disabled_providers: [] }
  expect(openCodeEngine(config)).toMatchObject({
    content: { model: 'p/m' },
    providers: { enabled_providers: ['p'], disabled_providers: [] }
  })
  expect(openCodeEngine(config).content).toEqual({ model: 'p/m' })
  expect(config.enabled_providers).toEqual(['p'])
  expect(openCodeEngine({ enabled_providers: ['p'] }).providers).toEqual({
    enabled_providers: ['p']
  })
})

it.each([
  ['p', 'm', 'off', true],
  ['p', 'm', 'on', false],
  ['p', 'm', 'none', false],
  ['p', 'x', 'off', false],
  ['q', 'm', 'off', false]
])('%s/%s의 %s 변형을 껐는지는 %s이다', (providerID, id, variant, expected) => {
  const variants = { off: { disabled: true }, on: { disabled: false } }
  const config = { provider: { p: { models: { m: { variants } } } } }
  expect(isOpenCodeVariantOff(config, { providerID, id }, variant)).toBe(expected)
  expect(isOpenCodeVariantOff(undefined, { providerID, id }, variant)).toBe(false)
})
