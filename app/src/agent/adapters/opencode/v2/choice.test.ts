import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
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
    },
    config: { get: vi.fn(async () => []) }
  }) as unknown as OpenCodeClient

const at = (
  made: OpenCodeClient,
  policy = { path: '/app/policy.json', content: '{}' }
): Parameters<typeof openCodeChanges>[0] => ({
  client: made,
  directory: '/w',
  policy
})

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
    expect(await openCodeChanges(at(client()), current, choice)).toEqual(expected)
  })

  it.each<[string, OpenCodeChoice]>([
    ["'none' 에이전트", { agent: 'none' }],
    ["'p/none' 모델", { model: 'p/none' }],
    ["'x/m2' 모델", { model: 'x/m2' }],
    ["'none' 모델 변형", { model: 'p/m2', variant: 'none' }]
  ])('%s이 없으면 보내지 않는다', async (name, choice) => {
    await expect(openCodeChanges(at(client()), {}, choice)).rejects.toThrow(name)
  })

  it('기본 모델이 없으면 그렇다고 알린다', async () => {
    const none = client()
    vi.mocked(none.model.default).mockResolvedValue({ data: null } as never)
    await expect(openCodeChanges(at(none), { model: m2 }, {})).rejects.toThrow("'기본' 모델")
  })

  it('바꿀 것이 없으면 목록도 읽지 않는다', async () => {
    const same = client()
    await openCodeChanges(at(same), { agent: 'plan' }, { agent: 'plan' })
    expect(same.agent.list).not.toHaveBeenCalled()
    expect(same.model.list).not.toHaveBeenCalled()
  })
})

describe('제공자를 막은 설정을 알린다', () => {
  let folder: string | undefined
  afterEach(async () => {
    if (folder) await rm(folder, { recursive: true })
    folder = undefined
  })
  const use = (resource: string, effect: string, action = 'provider.use'): object => ({
    action,
    resource,
    effect
  })
  const document = (policies?: object[], path?: string): object => ({
    type: 'document',
    ...(path ? { path } : {}),
    info: { policies }
  })
  const explain = (
    entries: object[],
    policy?: { path: string; content?: string }
  ): Promise<string> => {
    const made = client()
    vi.mocked(made.config.get).mockResolvedValue(entries as never)
    const place = policy ? at(made, policy as never) : at(made)
    return openCodeChanges(place, {}, { model: 'x/m2' }).then(
      () => '',
      (error: Error) => error.message
    )
  }
  const NONE = "'x/m2' 모델이 없습니다"

  it.each([
    ['막지 않았다', [document([use('y', 'deny')]), document()], NONE],
    ['다른 동작을 막았다', [document([use('x', 'deny', 'mcp.use')])], NONE],
    ['폴더는 문서가 아니다', [{ type: 'directory', path: '/p' }], NONE],
    ['앞 문서가 이긴다', [document([use('x', 'allow')]), document([use('*', 'deny')], '/b')], NONE],
    ['뒤 문장이 이긴다', [document([use('*', 'deny'), use('x', 'allow')], '/a')], NONE],
    ['막은 문장이 뒤다', [document([use('x', 'allow'), use('*', 'deny')], '/a')], '/a의 policies'],
    ['점은 글자 그대로다', [document([use('.', 'deny')], '/a')], NONE],
    ['별표가 여럿이다', [document([use('*x*', 'deny')], '/a')], '/a의 policies'],
    [
      '경로가 없으면 엔진 설정이다',
      [document([use('x', 'deny')])],
      '엔진 설정의 enabled_providers'
    ],
    [
      '앱이 만든 파일이면 엔진 설정이다',
      [document([use('x', 'deny')], '/app/policy.json')],
      '엔진 설정의 enabled_providers'
    ]
  ])('%s', async (_name, entries, message) => {
    expect(await explain(entries)).toContain(message)
  })

  it.each([
    [{ enabled_providers: ['y'] }, 'enabled_providers'],
    [{ enabled_providers: ['x'], disabled_providers: ['x'] }, 'disabled_providers'],
    [{ enabled_providers: ['x'] }, 'policies'],
    [{ policies: [] }, 'policies'],
    ['망가진 파일', 'policies']
  ])('%j이면 %s를 고치라고 한다', async (content, key) => {
    folder = await mkdtemp(join(tmpdir(), 'oo-choice-'))
    const path = join(folder, 'opencode.json')
    await writeFile(path, typeof content === 'string' ? content : JSON.stringify(content))
    const entries = [document([use('x', 'deny')], path)]
    const message = await explain(entries)
    expect(message).toContain("'x' 제공자를 막았습니다")
    expect(message).toContain(`${path}의 ${key}를`)
    // 사용자가 쓰던 `OPENCODE_CONFIG`는 사용자의 파일이다
    expect(await explain(entries, { path })).toContain(`${path}의 ${key}를`)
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
