import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { OpenCodeClient } from './client'
import { pause } from './conversation.testfixture'
import { openCodePolicyGuard, releasedOpenCodePolicy, type OpenCodePolicyGuard } from './policy'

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
  type Read = (signal: AbortSignal) => object[] | Promise<object[]>
  let root = ''
  let path = ''
  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'oo-policy-'))
    path = join(root, 'policy.json')
  })
  afterEach(() => {
    vi.useRealTimers()
    rmSync(root, { recursive: true, force: true })
  })
  const open = new AbortController().signal
  const silent = (): Promise<object[]> => new Promise(() => undefined)
  const guard = (
    content: string | undefined,
    read: Read,
    server = open
  ): { get: ReturnType<typeof vi.fn>; at: OpenCodePolicyGuard } => {
    const get = vi.fn(async (_input: unknown, options: { signal: AbortSignal }) =>
      read(options.signal)
    )
    const client = { config: { get } } as unknown as OpenCodeClient
    return { get, at: openCodePolicyGuard(client, '/work', { path, content }, server) }
  }
  const failure = (work: Promise<void>): Promise<Error | undefined> =>
    work.then(
      () => undefined,
      (error: Error) => error
    )
  const restored = (): Promise<void> =>
    vi.waitFor(() => expect(readFileSync(path, 'utf8')).toBe('POLICY'))

  it('막혀 있으면 그 폴더의 설정을 한 번 읽고 지나간다', async () => {
    const { at, get } = guard('POLICY', () => [document(undefined, deny)])
    await at.check()
    expect(at.released).toBeUndefined()
    await at.restore(open)
    expect(get).toHaveBeenCalledTimes(2)
    expect(get).toHaveBeenCalledWith({ location: { directory: '/work' } }, expect.anything())
    expect(() => readFileSync(path)).toThrow()
  })

  it('답변 중에는 되돌리지 않고 어느 파일 때문인지 알린다', async () => {
    const { at } = guard('POLICY', () => [document(project, allow)])
    await at.check()
    expect(at.released).toMatchObject({
      category: 'permission_denied',
      message: expect.stringContaining(project)
    })
    expect(() => readFileSync(path)).toThrow()
  })

  it('답변 앞에서는 앱의 파일을 되돌리고 서버가 읽을 때까지 기다린다', async () => {
    let reads = 0
    const { at } = guard('POLICY', () => [document(project, ++reads < 3 ? allow : deny)])
    await at.restore(open)
    expect(reads).toBe(3)
    expect(at.released).toBeUndefined()
    expect(readFileSync(path, 'utf8')).toBe('POLICY')
  })

  it('되돌려도 풀려 있으면 5초 뒤에 알리고, 막은 문서가 없으면 앱의 파일을 가리킨다', async () => {
    const { at, get } = guard('POLICY', () => [])
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout'] })
    const failed = failure(at.restore(open))
    // 파일 쓰기는 가짜 시계 밖이다
    await restored()
    for (let i = 0; i < 60; i++) await vi.advanceTimersByTimeAsync(100)
    expect((await failed)?.message).toContain(path)
    // 처음 한 번, 그 뒤 5초 동안 0.1초마다
    expect(get).toHaveBeenCalledTimes(51)
  })

  it('사용자의 파일은 고치지 않는다', async () => {
    const { at, get } = guard(undefined, () => [document(project, allow)])
    await expect(at.restore(open)).rejects.toThrow(project)
    expect(get).toHaveBeenCalledOnce()
    expect(() => readFileSync(path)).toThrow()
  })

  it('답변 중에는 5초 안에 확인하지 못하면 풀린 것으로 보고, 늦게 온 답은 쓰지 않는다', async () => {
    const late = Promise.withResolvers<object[]>()
    const signals: AbortSignal[] = []
    const { at } = guard('POLICY', (signal) => {
      signals.push(signal)
      return late.promise
    })
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout'] })
    const checking = at.check()
    await vi.advanceTimersByTimeAsync(4_900)
    expect([at.released, signals[0].aborted]).toEqual([undefined, false])
    await vi.advanceTimersByTimeAsync(100)
    await checking
    expect(at.released?.message).toBe('OpenCode 설정을 확인하지 못했습니다.')
    expect(signals[0].aborted).toBe(true)
    late.resolve([document(undefined, deny)])
    await vi.advanceTimersByTimeAsync(0)
    expect(at.released).toBeDefined()
  })

  it('답변 중에 확인을 거절당해도 풀린 것으로 본다', async () => {
    const { at } = guard('POLICY', () => Promise.reject(new Error('거절')))
    await at.check()
    expect(at.released?.message).toBe('거절')
  })

  it('답변 앞에서는 답이 늦어도 기다리고, 되돌리기 전에 읽은 것일 수 있는 답만으로는 알리지 않는다', async () => {
    const { at, get } = guard('POLICY', async () => {
      const reads = get.mock.calls.length
      if (reads < 3) await pause(30_000)
      return [document(project, reads < 3 ? allow : deny)]
    })
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout'] })
    const done = vi.fn()
    const restoring = at.restore(open).then(done)
    await vi.advanceTimersByTimeAsync(29_900)
    expect(get).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(100)
    await restored()
    await vi.advanceTimersByTimeAsync(30_000)
    expect(get).toHaveBeenCalledTimes(2)
    expect(done).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(200)
    await restoring
    expect(get).toHaveBeenCalledTimes(3)
  })

  it('답을 기다리는 사이에 또 바뀌면 끊고 다시 묻되, 처음 물은 때부터 5초 안에 정한다', async () => {
    const answers = [document(project, allow), document(undefined, deny)]
    const pending: PromiseWithResolvers<object[]>[] = []
    const signals: AbortSignal[] = []
    const { at } = guard('POLICY', (signal) => {
      signals.push(signal)
      pending.push(Promise.withResolvers<object[]>())
      return pending.at(-1)!.promise
    })
    const checks = [at.check(), at.check()]
    // 답을 기다리는 것은 하나뿐이다
    expect(signals.map(({ aborted }) => aborted)).toEqual([true, false])
    pending[1].resolve([answers[1]])
    pending[0].resolve([answers[0]])
    await Promise.all(checks)
    expect(at.released).toBeUndefined()

    vi.useFakeTimers({ toFake: ['Date', 'setTimeout'] })
    for (let edit = 0; edit < 5; edit += 1) {
      void at.check()
      await vi.advanceTimersByTimeAsync(1_000)
    }
    expect(at.released?.message).toBe('OpenCode 설정을 확인하지 못했습니다.')
    expect(signals.every(({ aborted }, index) => aborted || index === 1)).toBe(true)
  })

  it('답변 앞에서 나중에 확인한 것이 있으면, 늦게 끝난 답변 중의 확인은 쓰지 않는다', async () => {
    const { at, get } = guard('POLICY', () =>
      get.mock.calls.length === 1 ? silent() : [document(undefined, deny)]
    )
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout'] })
    const checking = at.check()
    await at.restore(open)
    await vi.advanceTimersByTimeAsync(5_000)
    await checking
    expect(at.released).toBeUndefined()
  })

  it('답변 앞의 확인보다 나중에 보낸 확인이 먼저 답했으면 다시 읽는다', async () => {
    const first = Promise.withResolvers<object[]>()
    const { at, get } = guard(undefined, () => {
      const at = get.mock.calls.length
      // 질문을 넘기려는 사이에 프로젝트 설정이 바뀌었다
      return at === 1 ? first.promise : [document(project, allow)]
    })
    const restoring = failure(at.restore(open))
    await at.check()
    first.resolve([document(undefined, deny)])
    expect((await restoring)?.message).toContain(project)
    expect(get).toHaveBeenCalledTimes(3)
  })

  it.each(['첫 확인', '되돌린 뒤 대기', '되돌린 뒤 재확인'])(
    '%s 중에 질문을 멈추면 답을 기다리지 않는다',
    async (stage) => {
      const signals: AbortSignal[] = []
      const caller = new AbortController()
      const { at, get } = guard('POLICY', (signal) => {
        signals.push(signal)
        if (stage === '첫 확인' || signals.length > 1) return silent()
        return [document(project, allow)]
      })
      vi.useFakeTimers({ toFake: ['Date', 'setTimeout'] })
      const failed = failure(at.restore(caller.signal))
      if (stage === '첫 확인') await vi.waitFor(() => expect(get).toHaveBeenCalledTimes(1))
      else {
        await restored()
        if (stage === '되돌린 뒤 재확인') {
          await vi.advanceTimersByTimeAsync(100)
          await vi.waitFor(() => expect(get).toHaveBeenCalledTimes(2))
        }
      }
      caller.abort(new DOMException('멈췄다', 'AbortError'))
      expect((await failed)?.name).toBe('AbortError')
      if (stage === '되돌린 뒤 대기') expect(get).toHaveBeenCalledTimes(1)
      else expect(signals.at(-1)?.aborted).toBe(true)
    }
  )

  it.each(['답변 중', '되돌린 뒤 대기'])('%s에 서버가 끝나면 즉시 멈춘다', async (stage) => {
    const server = new AbortController()
    const { at, get } = guard(
      'POLICY',
      () => (stage === '답변 중' ? silent() : [document(project, allow)]),
      server.signal
    )
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout'] })
    const failed = stage === '답변 중' ? at.check() : failure(at.restore(open))
    if (stage === '되돌린 뒤 대기') await restored()
    server.abort(new DOMException('서버 종료', 'AbortError'))
    await failed
    if (stage === '답변 중') expect(at.released?.name).toBe('AbortError')
    else expect(await failed).toMatchObject({ name: 'AbortError' })
    expect(get).toHaveBeenCalledTimes(1)
  })
})
