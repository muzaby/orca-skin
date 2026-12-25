// 0353 IT-01 · AR-01 — 처리기 ↔ 어댑터 prompt 계약(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
//
// 처리기가 만드는 `session/prompt` 요청(`acpPromptRequest`)과 어댑터가 되돌리는 턴 입력(`acpPromptInput`)이 왕복으로
// 같고 블록이 ACP 표준 모양(text · image · resource_link · 요청 `_meta`)인지, 어댑터 대기열(`createAcpPromptQueue`)이
// 받은 차례 · 앞 입력의 묶음 · 같은 키 · 넘기기 전 취소 · 거부의 다음 길(`ACP_PROMPT_UNSENT`)을 지키는지 본다.
// 0366(S-12): 연결이 prompt 를 하나씩 배달하므로 묶음은 같은 동기 구간이 아니라 앞 입력 표지로 정한다. 수명 기계는 언제나
// 출력을 받는다.

import { pathToFileURL } from 'node:url'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { describe, expect, it } from 'vitest'
import type { AcpPromptRequest } from '../../../shared/acp/v2'
import type { DiffRequirementAnchor } from '../../../shared/ipc'
import { createAcpLifecycle } from './acp-lifecycle'
import { ACP_PROMPT_UNSENT, AcpPortError, acpPromptUnsent, acpPromptUnsentError } from './acp-port'
import {
  ACP_ATTACHMENT_META,
  ACP_REQUIREMENTS_META,
  acpPromptInput,
  acpPromptRequest,
  createAcpPromptQueue,
  type AcpPromptHand,
  type AcpPromptHanding
} from './acp-prompt'

const anchor: DiffRequirementAnchor = {
  sessionId: 's1',
  baselineCommit: 'abc123',
  filePath: 'src/a.ts',
  oldLine: 3,
  newLine: 4,
  hunkHeader: '@@ -3 +4 @@',
  contextBefore: ['a'],
  contextAfter: ['b'],
  comment: '이 줄을 고쳐 줘',
  createdAt: 1
}
const logPath = join(tmpdir(), 'oo-0353', 'build log.txt')
const shotPath = join(tmpdir(), 'oo-0353', 'shot.png')

const input = {
  text: '빌드가 왜 깨졌지?',
  attachmentTexts: [
    {
      id: 'att-1',
      name: 'build log.txt',
      mimeType: 'text/plain',
      sizeBytes: 12,
      sourceKind: 'dialog' as const,
      path: logPath,
      sha256: 'aa'
    }
  ],
  attachmentImages: [
    {
      id: 'img-1',
      name: 'clip.png',
      mimeType: 'image/png',
      sizeBytes: 3,
      data: 'AAAA',
      sourceKind: 'clipboard' as const
    },
    {
      id: 'img-2',
      name: 'shot.png',
      mimeType: 'image/png',
      data: 'BBBB',
      sourceKind: 'drag_drop' as const,
      path: shotPath,
      sha256: 'bb'
    }
  ],
  requirements: [anchor]
}

const tick = (): Promise<void> => new Promise((resolve) => setImmediate(resolve))

describe('0353 IT-01 prompt 블록 ↔ 턴 입력', () => {
  it('본문은 첫 text 블록, 이미지는 image, 텍스트 첨부는 resource_link, 요구 앵커는 요청 _meta 이고 같은 턴 입력으로 되돌아온다', () => {
    const request = acpPromptRequest('s1', input, 'batch-1')
    expect(request.sessionId).toBe('s1')
    expect(request.idempotencyKey).toBe('batch-1')
    expect(request.prompt[0]).toEqual({ type: 'text', text: '빌드가 왜 깨졌지?' })
    expect(request.prompt.map((block) => block.type)).toEqual([
      'text',
      'image',
      'image',
      'resource_link'
    ])
    const [, clip, shot, log] = request.prompt as unknown as Record<string, unknown>[]
    expect(clip).toMatchObject({ type: 'image', data: 'AAAA', mimeType: 'image/png' })
    expect(clip).not.toHaveProperty('uri')
    expect(shot).toMatchObject({ uri: pathToFileURL(shotPath).href, data: 'BBBB' })
    expect(log).toMatchObject({
      type: 'resource_link',
      uri: pathToFileURL(logPath).href,
      name: 'build log.txt',
      mimeType: 'text/plain',
      size: 12
    })
    // 블록에 이미 있는 base64 는 _meta 에 다시 싣지 않는다.
    for (const block of [clip, shot])
      expect((block._meta as Record<string, object>)[ACP_ATTACHMENT_META]).not.toHaveProperty(
        'data'
      )
    expect(request._meta?.[ACP_REQUIREMENTS_META]).toEqual([anchor])
    expect(acpPromptInput(request)).toEqual(input)
  })

  it('첨부·요구 앵커가 없으면 text 블록 하나이고, 키가 없으면 idempotencyKey 도 없다', () => {
    expect(acpPromptRequest('s1', { text: '안녕' })).toEqual({
      sessionId: 's1',
      prompt: [{ type: 'text', text: '안녕' }]
    })
    expect(acpPromptInput(acpPromptRequest('s1', { text: '안녕' }, 'k'))).toEqual({ text: '안녕' })
  })

  it('받지 않는 블록(resource)은 -32602 다', () => {
    const request = {
      sessionId: 's1',
      prompt: [
        { type: 'text', text: 'x' },
        { type: 'resource', resource: { uri: 'file:///a.ts', text: 'x' } }
      ]
    } as AcpPromptRequest
    const error = (() => {
      try {
        acpPromptInput(request)
      } catch (caught) {
        return caught
      }
      return undefined
    })()
    expect(error).toBeInstanceOf(AcpPortError)
    expect((error as AcpPortError).error.code).toBe(-32602)
  })
})

describe('0353 IT-01 거부의 다음 길', () => {
  it('ACP_PROMPT_UNSENT data 를 읽고, 원 오류는 cause 다', () => {
    const cause = new Error('boom')
    const error = acpPromptUnsentError('restart', -32800, '은퇴', cause)
    expect(error.error).toEqual({
      code: -32800,
      message: '은퇴',
      data: { [ACP_PROMPT_UNSENT]: 'restart' }
    })
    expect(error.cause).toBe(cause)
    expect(acpPromptUnsent(error)).toBe('restart')
    expect(acpPromptUnsent(acpPromptUnsentError('retry', -32603, 'x'))).toBe('retry')
    expect(acpPromptUnsent(new AcpPortError({ code: -32800, message: '닫힘' }))).toBeUndefined()
    expect(acpPromptUnsent(new Error('x'))).toBeUndefined()
  })
})

type Settled =
  | { state: 'pending' }
  | { state: 'resolved'; value: unknown }
  | { state: 'rejected'; reason: unknown }
const watch = (promise: Promise<unknown>): { readonly now: Settled } => {
  let now: Settled = { state: 'pending' }
  promise.then(
    (value) => (now = { state: 'resolved', value }),
    (reason: unknown) => (now = { state: 'rejected', reason })
  )
  return {
    get now() {
      return now
    }
  }
}
/** `prelude` — 뒤따르는 본 prompt 와 한 묶음이라는 표지를 싣는다. */
const text = (value: string, key?: string, prelude = false): AcpPromptRequest => {
  const request = acpPromptRequest('s1', { text: value }, key)
  return prelude
    ? { ...request, _meta: { ...request._meta, 'com.orcinus-orca/prelude': true } }
    : request
}

function harness(hand: AcpPromptHand): {
  queue: ReturnType<typeof createAcpPromptQueue>
  insert(messageId: string): void
} {
  const lifecycle = createAcpLifecycle({ update: () => undefined }, 's1')
  const queue = createAcpPromptQueue(lifecycle, hand)
  const insert = (messageId: string): void => lifecycle.apply({ kind: 'inserted', messageId })
  return { queue, insert }
}

describe('0353 IT-01 어댑터 prompt 대기열', () => {
  it('앞 입력은 뒤따르는 본 prompt 와 받은 차례의 한 묶음으로 넘기고, 각자 삽입 뒤에만 그 messageId 로 풀린다', async () => {
    const groups: AcpPromptHanding[][] = []
    const { queue, insert } = harness(async (group, control) => {
      groups.push(group)
      expect(control.handing()).toBe(true)
      return group.map((item) => `m-${item.key}`)
    })
    const first = watch(queue.prompt(text('앞', 'a', true)))
    await tick()
    // 본 prompt 가 오기 전에는 넘기지 않는다.
    expect(groups).toEqual([])
    const second = watch(queue.prompt(text('본', 'b')))
    await tick()
    expect(groups.map((group) => group.map((item) => [item.key, item.input.text]))).toEqual([
      [
        ['a', '앞'],
        ['b', '본']
      ]
    ])
    expect(groups[0][1].content).toEqual([{ type: 'text', text: '본' }])
    expect(first.now.state).toBe('pending')
    insert('m-b')
    await tick()
    expect(second.now).toEqual({ state: 'resolved', value: { messageId: 'm-b' } })
    expect(first.now.state).toBe('pending')
    insert('m-a')
    await tick()
    expect(first.now).toEqual({ state: 'resolved', value: { messageId: 'm-a' } })
  })

  it('앞 묶음을 넘기는 동안 온 prompt 는 그 뒤 다음 묶음으로 넘긴다', async () => {
    const groups: string[][] = []
    const gate = Promise.withResolvers<void>()
    const { queue } = harness(async (group, control) => {
      groups.push(group.map((item) => item.key!))
      if (groups.length === 1) await gate.promise
      control.handing()
      return group.map((item) => `m-${item.key}`)
    })
    void queue.prompt(text('1', 'k1'))
    await tick()
    void queue.prompt(text('2', 'k2'))
    await tick()
    expect(groups).toEqual([['k1']])
    gate.resolve()
    await tick()
    expect(groups).toEqual([['k1'], ['k2']])
  })

  it('같은 idempotencyKey 는 같은 응답이고 한 번만 넘기며, 오류 뒤에는 같은 키로 다시 넘긴다', async () => {
    let calls = 0
    let fail = true
    const { queue, insert } = harness(async (group, control) => {
      calls += 1
      if (fail) throw new Error('boom')
      control.handing()
      return group.map(() => 'm-1')
    })
    const failed = queue.prompt(text('x', 'k'))
    expect(queue.prompt(text('x', 'k'))).toBe(failed)
    await expect(failed).rejects.toBeInstanceOf(AcpPortError)
    expect(calls).toBe(1)
    fail = false
    const retried = queue.prompt(text('x', 'k'))
    expect(retried).not.toBe(failed)
    await tick()
    expect(calls).toBe(2)
    insert('m-1')
    await expect(retried).resolves.toEqual({ messageId: 'm-1' })
  })

  it('넘기기 전 취소는 retry(-32800)로 바로 거부하고, 그 묶음은 넘기지 않는다', async () => {
    const gate = Promise.withResolvers<void>()
    const handed: boolean[] = []
    let signal: AbortSignal | undefined
    const { queue } = harness(async (group, control) => {
      signal = control.signal
      await gate.promise
      handed.push(control.handing())
      return group.map(() => 'never')
    })
    const order: string[] = []
    const pending = queue.prompt(text('x', 'k'))
    pending.catch(() => order.push('rejected'))
    await tick()
    queue.cancelUnsent()
    // 거부는 cancelUnsent 안에서 정해진다 — 그 뒤에 줄 선 일보다 먼저 처리기에 닿는다.
    queueMicrotask(() => order.push('later'))
    await tick()
    expect(order).toEqual(['rejected', 'later'])
    const reason = await pending.catch((error: unknown) => error)
    expect(reason).toBeInstanceOf(AcpPortError)
    expect((reason as AcpPortError).error.code).toBe(-32800)
    expect(acpPromptUnsent(reason)).toBe('retry')
    expect(signal?.aborted).toBe(true)
    gate.resolve()
    await tick()
    expect(handed).toEqual([false])
  })

  it('넘긴 뒤의 취소는 거부하지 않고 삽입을 기다린다', async () => {
    const gate = Promise.withResolvers<void>()
    const { queue, insert } = harness(async (group, control) => {
      control.handing()
      await gate.promise
      return group.map(() => 'm-1')
    })
    const pending = watch(queue.prompt(text('x', 'k')))
    await tick()
    queue.cancelUnsent()
    gate.resolve()
    await tick()
    expect(pending.now.state).toBe('pending')
    insert('m-1')
    await tick()
    expect(pending.now).toEqual({ state: 'resolved', value: { messageId: 'm-1' } })
  })

  it('하네스의 일반 오류는 failed(원 오류는 cause)이고, 어댑터가 정한 거부는 그대로 간다', async () => {
    const boom = new Error('boom')
    const restart = acpPromptUnsentError('restart', -32800, '은퇴')
    const closed = new AcpPortError({ code: -32800, message: '채널이 닫혀 삽입되지 않았다' })
    const thrown = [boom, restart, closed]
    const { queue } = harness(async () => {
      throw thrown.shift()
    })
    const first = await queue.prompt(text('1')).catch((error: unknown) => error)
    expect(acpPromptUnsent(first)).toBe('failed')
    expect((first as AcpPortError).cause).toBe(boom)
    expect(await queue.prompt(text('2')).catch((error: unknown) => error)).toBe(restart)
    const third = await queue.prompt(text('3')).catch((error: unknown) => error)
    expect(third).toBe(closed)
    expect(acpPromptUnsent(third)).toBeUndefined()
  })

  it('받지 않는 블록은 넘기지 않고 failed(-32602)로 거부한다', async () => {
    let calls = 0
    const { queue } = harness(async () => {
      calls += 1
      return []
    })
    const rejected = await queue
      .prompt({
        sessionId: 's1',
        prompt: [{ type: 'resource', resource: { uri: 'file:///a.ts', text: 'x' } }]
      } as AcpPromptRequest)
      .catch((error: unknown) => error)
    expect((rejected as AcpPortError).error.code).toBe(-32602)
    expect(acpPromptUnsent(rejected)).toBe('failed')
    await tick()
    expect(calls).toBe(0)
  })
})
