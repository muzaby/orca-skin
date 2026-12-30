import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { OpenCodeClient } from './client'
import { openCodePolicyGuard, releasedOpenCodePolicy } from './policy'

const AUTO = 'experimental.tool.auto'
const app = resolve('/data/policy.json')
const project = resolve('/work/opencode.json')
const deny = { action: AUTO, resource: '*', effect: 'deny' }
const allow = { action: AUTO, resource: '*', effect: 'allow' }
type Policy = typeof deny
const document = (path: string | undefined, ...policies: Policy[]): object => ({
  type: 'document',
  path,
  info: { policies }
})
type Entries = Parameters<typeof releasedOpenCodePolicy>[0]

describe('정책이 풀렸는지', () => {
  const released = (documents: object[], source: object): unknown =>
    releasedOpenCodePolicy(documents as unknown as Entries, { path: app, ...source })
  const mine = { content: '{}' }
  it.each<[string, object[], object, { path?: string } | undefined]>([
    [
      '앱의 파일이 프로젝트보다 앞이다',
      [document(app, deny), document(project, allow)],
      mine,
      undefined
    ],
    [
      '앱의 파일이 없으면 프로젝트가 이긴다',
      [document(project, allow), document(undefined, deny)],
      mine,
      { path: project }
    ],
    [
      '앱의 파일이 없어도 막은 문서가 앞이면 묻는다',
      [document(project, deny), document(undefined, allow)],
      mine,
      undefined
    ],
    ['막은 문서가 하나도 없다', [document(project)], mine, {}],
    ['문서가 하나도 없다', [], mine, {}],
    [
      '정책을 적지 않은 문서는 지나친다',
      [{ type: 'document', path: project, info: {} }, document(undefined, deny)],
      mine,
      undefined
    ],
    [
      '앱의 파일보다 앞선 전역 설정은 따른다',
      [document('/home/opencode.json', allow), document(app, deny)],
      mine,
      undefined
    ],
    [
      '앱의 파일이 비었으면 그 뒤를 본다',
      [document('/home/opencode.json', deny), document(app), document(project, allow)],
      mine,
      { path: project }
    ],
    [
      '사용자의 파일 다음부터 본다',
      [document(app, allow), document(project), document(undefined, deny)],
      {},
      undefined
    ],
    [
      '사용자의 파일 뒤에서 프로젝트가 풀었다',
      [document(app, deny), document(project, allow), document(undefined, deny)],
      {},
      { path: project }
    ],
    ['뒤에 적은 문장이 이긴다', [document(app, deny, allow)], mine, { path: app }],
    ['뒤에 적은 문장이 막는다', [document(app, allow, deny)], mine, undefined],
    [
      '한 도구만 풀어도 풀린 것이다',
      [document(app, deny, { ...allow, resource: 'shell:*' })],
      mine,
      { path: app }
    ],
    [
      '질문과 할 일은 승인이 필요 없다',
      [
        document(
          app,
          deny,
          { ...allow, resource: 'question:*' },
          { ...allow, resource: 'todowrite:*' }
        )
      ],
      mine,
      undefined
    ],
    [
      '일부만 막은 문장은 나머지를 막지 않는다',
      [document(app, { ...deny, resource: 'shell:*' }), document(project, allow)],
      mine,
      { path: project }
    ],
    [
      '다른 정책은 보지 않는다',
      [document(app, deny, { ...allow, action: 'provider.use' })],
      mine,
      undefined
    ],
    [
      '문서가 아닌 항목은 건너뛴다',
      [{ type: 'directory', path: project }, document(app, deny)],
      mine,
      undefined
    ]
  ])('%s', (_name, documents, source, expected) => {
    expect(released(documents, source)).toEqual(expected)
  })
})

describe('답변 앞과 답변 중의 확인', () => {
  let root = ''
  beforeEach(() => void (root = mkdtempSync(join(tmpdir(), 'oo-policy-'))))
  afterEach(() => {
    vi.useRealTimers()
    rmSync(root, { recursive: true, force: true })
  })
  const guard = (
    content: string | undefined,
    read: () => object[]
  ): {
    path: string
    get: ReturnType<typeof vi.fn>
    at: ReturnType<typeof openCodePolicyGuard>
  } => {
    const path = join(root, 'policy.json')
    const get = vi.fn(async () => read())
    const client = { config: { get } } as unknown as OpenCodeClient
    const { signal } = new AbortController()
    return { path, get, at: openCodePolicyGuard(client, '/work', { path, content }, signal) }
  }

  it('막혀 있으면 그 폴더의 설정을 한 번 읽고 지나간다', async () => {
    const { at, get, path } = guard('POLICY', () => [document(undefined, deny)])
    await at.check()
    await at.restore()
    expect(get).toHaveBeenCalledTimes(2)
    expect(get).toHaveBeenCalledWith({ location: { directory: '/work' } }, expect.anything())
    expect(() => readFileSync(path)).toThrow()
  })

  it('답변 중에는 되돌리지 않고 어느 파일 때문인지 알린다', async () => {
    const { at, path } = guard('POLICY', () => [document(project, allow)])
    await expect(at.check()).rejects.toMatchObject({
      category: 'permission_denied',
      message: expect.stringContaining(project)
    })
    expect(() => readFileSync(path)).toThrow()
  })

  it('답변 앞에서는 앱의 파일을 되돌리고 서버가 읽을 때까지 기다린다', async () => {
    let reads = 0
    const { at, path } = guard('POLICY', () => [document(project, ++reads < 3 ? allow : deny)])
    await at.restore()
    expect(reads).toBe(3)
    expect(readFileSync(path, 'utf8')).toBe('POLICY')
  })

  it('되돌려도 풀려 있으면 5초 뒤에 알리고, 막은 문서가 없으면 앱의 파일을 가리킨다', async () => {
    const { at, get, path } = guard('POLICY', () => [])
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout'] })
    const failed = at.restore().catch((error: Error) => error)
    // 파일 쓰기는 가짜 시계 밖이다
    await vi.waitFor(() => expect(readFileSync(path, 'utf8')).toBe('POLICY'))
    for (let i = 0; i < 60; i++) await vi.advanceTimersByTimeAsync(100)
    expect((await failed)?.message).toContain(path)
    // 처음 한 번, 그 뒤 5초 동안 0.1초마다
    expect(get).toHaveBeenCalledTimes(51)
  })

  it('사용자의 파일은 고치지 않는다', async () => {
    const { at, get, path } = guard(undefined, () => [document(project, allow)])
    await expect(at.restore()).rejects.toThrow(project)
    expect(get).toHaveBeenCalledOnce()
    expect(() => readFileSync(path)).toThrow()
  })

  it('첫 config.get이 답하지 않으면 check와 restore 모두 5초 뒤에 실패하고 신호를 끊는다', async () => {
    const path = join(root, 'policy.json')
    const signals: (AbortSignal | undefined)[] = []
    const get = vi.fn(
      (_input: unknown, options?: { signal?: AbortSignal }) =>
        new Promise<object[]>(() => void signals.push(options?.signal))
    )
    const client = { config: { get } } as unknown as OpenCodeClient
    const at = openCodePolicyGuard(
      client,
      '/work',
      { path, content: 'POLICY' },
      new AbortController().signal
    )
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout'] })
    const checking = at.check().catch((error: Error) => error)
    await vi.advanceTimersByTimeAsync(4_900)
    expect(signals[0]?.aborted).toBe(false)
    await vi.advanceTimersByTimeAsync(100)
    expect((await checking)?.message).toBe('OpenCode 설정을 확인하지 못했습니다.')
    expect(signals[0]?.aborted).toBe(true)

    const restoring = at.restore().catch((error: Error) => error)
    await vi.advanceTimersByTimeAsync(4_900)
    expect(signals[1]?.aborted).toBe(false)
    await vi.advanceTimersByTimeAsync(100)
    expect((await restoring)?.message).toBe('OpenCode 설정을 확인하지 못했습니다.')
    expect(signals[1]?.aborted).toBe(true)
  })

  it('되돌린 뒤 config.get이 답하지 않아도 첫 대기와 합쳐 5초 뒤에 알린다', async () => {
    const path = join(root, 'policy.json')
    const first = Promise.withResolvers<object[]>()
    let secondSignal: AbortSignal | undefined
    const get = vi.fn((_input: unknown, options?: { signal?: AbortSignal }) => {
      if (get.mock.calls.length === 1) return first.promise
      secondSignal = options?.signal
      return new Promise<object[]>(() => undefined)
    })
    const client = { config: { get } } as unknown as OpenCodeClient
    const at = openCodePolicyGuard(
      client,
      '/work',
      { path, content: 'POLICY' },
      new AbortController().signal
    )
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout'] })
    const settled = vi.fn()
    const failed = at
      .restore()
      .catch((error: Error) => error)
      .finally(settled)
    await vi.advanceTimersByTimeAsync(2_000)
    first.resolve([document(project, allow)])
    await vi.waitFor(() => expect(readFileSync(path, 'utf8')).toBe('POLICY'))
    await vi.advanceTimersByTimeAsync(2_800)
    expect(settled).not.toHaveBeenCalled()
    expect(secondSignal?.aborted).toBe(false)
    await vi.advanceTimersByTimeAsync(100)
    expect((await failed)?.message).toContain(project)
    expect(secondSignal?.aborted).toBe(true)
  })

  it.each(['첫 확인', '되돌린 뒤 대기', '되돌린 뒤 재확인'])(
    '%s 중에 호출 신호가 취소되면 5초를 기다리지 않고 멈춘다',
    async (stage) => {
      const path = join(root, 'policy.json')
      let activeSignal: AbortSignal | undefined
      const caller = new AbortController()
      const get = vi.fn((_input: unknown, options?: { signal?: AbortSignal }) => {
        activeSignal = options?.signal
        if (stage === '첫 확인') return new Promise<object[]>(() => undefined)
        if (get.mock.calls.length === 1) return Promise.resolve([document(project, allow)])
        return new Promise<object[]>(() => undefined)
      })
      const client = { config: { get } } as unknown as OpenCodeClient
      const at = openCodePolicyGuard(
        client,
        '/work',
        { path, content: 'POLICY' },
        new AbortController().signal
      )
      vi.useFakeTimers({ toFake: ['Date', 'setTimeout'] })
      const failed = at.restore(caller.signal).catch((error: Error) => error)
      if (stage === '첫 확인') await vi.waitFor(() => expect(get).toHaveBeenCalledTimes(1))
      else {
        await vi.waitFor(() => expect(readFileSync(path, 'utf8')).toBe('POLICY'))
        if (stage === '되돌린 뒤 재확인') {
          await vi.advanceTimersByTimeAsync(100)
          await vi.waitFor(() => expect(get).toHaveBeenCalledTimes(2))
        }
      }
      caller.abort(new DOMException('멈췄다', 'AbortError'))
      expect((await failed)?.name).toBe('AbortError')
      if (stage !== '되돌린 뒤 대기') expect(activeSignal?.aborted).toBe(true)
      else expect(get).toHaveBeenCalledTimes(1)
    }
  )

  it('되돌린 뒤 대기 중에 서버가 끝나면 즉시 멈춘다', async () => {
    const path = join(root, 'policy.json')
    const server = new AbortController()
    const get = vi.fn(async () => [document(project, allow)])
    const client = { config: { get } } as unknown as OpenCodeClient
    const at = openCodePolicyGuard(client, '/work', { path, content: 'POLICY' }, server.signal)
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout'] })
    const failed = at.restore().catch((error: Error) => error)
    await vi.waitFor(() => expect(readFileSync(path, 'utf8')).toBe('POLICY'))
    server.abort(new DOMException('서버 종료', 'AbortError'))
    expect((await failed)?.name).toBe('AbortError')
    expect(get).toHaveBeenCalledTimes(1)
  })
})
