import { describe, expect, it, vi } from 'vitest'
import type { OpenCodeClient } from './client'
import {
  openCodeChanges,
  openCodeContextWindow,
  openCodeModelRef,
  type OpenCodeChoice
} from './choice'

const m1 = { providerID: 'p', id: 'a/m1' }
const m2 = { providerID: 'p', id: 'm2' }
const other = { providerID: 'q', id: 'm2' }
const client = (): OpenCodeClient =>
  ({
    agent: { list: vi.fn(async () => ({ data: [{ id: 'build' }, { id: 'plan' }] })) },
    model: {
      list: vi.fn(async () => ({
        data: [
          { ...m1, variants: [] },
          { ...m2, variants: [{ id: 'deep' }] },
          { ...other, variants: [] }
        ]
      })),
      default: vi.fn(async () => ({ data: { ...m1, variants: [] } }))
    }
  }) as unknown as OpenCodeClient

describe('고른 것을 대화에 맞춘다', () => {
  it.each<[string, object, OpenCodeChoice, object]>([
    ['고르지 않은 새 대화', {}, {}, {}],
    [
      '새 대화에 고른 것',
      {},
      { agent: 'plan', model: 'p/m2', variant: 'deep' },
      { agent: 'plan', model: { ...m2, variant: 'deep' } }
    ],
    ['이미 같은 대화', { agent: 'plan', model: m2 }, { agent: 'plan', model: 'p/m2' }, {}],
    ['모델 이름에 빗금', {}, { model: 'p/a/m1' }, { model: m1 }],
    ['같은 제공자의 다른 모델', { model: m1 }, { model: 'p/m2' }, { model: m2 }],
    ['다른 제공자의 같은 이름', { model: m2 }, { model: 'q/m2' }, { model: other }],
    [
      '변형만 바꿨다',
      { model: m2 },
      { model: 'p/m2', variant: 'deep' },
      { model: { ...m2, variant: 'deep' } }
    ],
    ['변형을 뺐다', { model: { ...m2, variant: 'deep' } }, { model: 'p/m2' }, { model: m2 }],
    [
      '고르지 않았는데 대화에 남은 것은 기본값으로 돌린다',
      { agent: 'plan', model: m2 },
      {},
      { agent: 'build', model: m1 }
    ],
    ['대화에 남은 것이 기본값이면 에이전트는 그대로다', { agent: 'build' }, {}, {}]
  ])('%s', async (_name, current, choice, expected) => {
    expect(await openCodeChanges(client(), '/w', current, choice)).toEqual(expected)
  })

  it.each<[string, OpenCodeChoice]>([
    ["'none' 에이전트", { agent: 'none' }],
    ["'p/none' 모델", { model: 'p/none' }],
    ["'x/m2' 모델", { model: 'x/m2' }],
    ["'none' 모델 변형", { model: 'p/m2', variant: 'none' }]
  ])('%s이 없으면 보내지 않는다', async (name, choice) => {
    await expect(openCodeChanges(client(), '/w', {}, choice)).rejects.toThrow(name)
  })

  it('기본 모델이 없으면 그렇다고 알린다', async () => {
    const at = client()
    vi.mocked(at.model.default).mockResolvedValue({ data: null } as never)
    await expect(openCodeChanges(at, '/w', { model: m2 }, {})).rejects.toThrow("'기본' 모델")
  })

  it('바꿀 것이 없으면 목록도 읽지 않는다', async () => {
    const at = client()
    await openCodeChanges(at, '/w', { agent: 'plan' }, { agent: 'plan' })
    expect(at.agent.list).not.toHaveBeenCalled()
    expect(at.model.list).not.toHaveBeenCalled()
  })
})

it('모델은 provider/model 형식이다', () => {
  expect(openCodeModelRef('p/a/b')).toEqual({ providerID: 'p', id: 'a/b' })
  for (const model of ['m', '/m', 'p/']) expect(() => openCodeModelRef(model)).toThrow('형식')
})

it.each([
  ['p/a/m1', 1_000],
  ['p/m2', 200_000],
  ['x/m2', 200_000],
  ['p/zero', 200_000],
  ['p/text', 200_000]
])('%s의 문맥 한도는 %i이다', (model, expected) => {
  const limit = (context: unknown): object => ({ limit: { context } })
  const models = { 'a/m1': limit(1_000), m2: {}, zero: limit(0), text: limit('1') }
  expect(openCodeContextWindow({ provider: { p: { models } } }, model)).toBe(expected)
})
