import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { AcpLifecycle } from './acp-lifecycle'
import {
  ACP_INTERNAL_ERROR,
  ACP_INVALID_PARAMS,
  ACP_REQUEST_CANCELLED,
  AcpPortError,
  acpPromptUnsent,
  acpPromptUnsentError
} from './acp-port'
import { acpPromptInput, acpPromptRequest, createAcpPromptQueue } from './acp-prompt'

const tick = (): Promise<void> => new Promise((resolve) => setImmediate(resolve))

describe('acpPromptRequest / acpPromptInput — 표 C1 (VP-05·08)', () => {
  const filePath = join(tmpdir(), 'oo-0353-ut', 'note.txt')

  it('크기 없는 텍스트 첨부는 size 를, 경로 없는 이미지는 uri 를, 키 없으면 idempotencyKey 를, 요구 앵커 [] 는 _meta 를 싣지 않는다', () => {
    const req = acpPromptRequest('s1', {
      text: 'hi',
      attachmentTexts: [
        {
          id: 't1',
          name: 'note.txt',
          mimeType: 'text/plain',
          sourceKind: 'dialog',
          path: filePath
        }
      ],
      attachmentImages: [
        {
          id: 'i1',
          name: 'clip.png',
          mimeType: 'image/png',
          data: 'AAAA',
          sourceKind: 'clipboard'
        }
      ],
      requirements: []
    })
    expect(req).not.toHaveProperty('idempotencyKey')
    expect(req).not.toHaveProperty('_meta')
    const [, image, link] = req.prompt as unknown as Record<string, unknown>[]
    expect(image).not.toHaveProperty('uri')
    expect(link).not.toHaveProperty('size')
  })

  it('_meta 없는 resource_link 는 fileURLToPath(uri) · id=uri · mime=text/plain 을 쓴다', () => {
    const uri = pathToFileURL(filePath).href
    const out = acpPromptInput({
      prompt: [{ type: 'resource_link', uri, name: 'note.txt' }]
    })
    expect(out.attachmentTexts).toEqual([
      {
        id: uri,
        name: 'note.txt',
        mimeType: 'text/plain',
        sourceKind: 'dialog',
        path: fileURLToPath(uri)
      }
    ])
  })

  it('_meta 없는 image 는 기본 id · 이름 · 출처를 쓴다', () => {
    const out = acpPromptInput({
      prompt: [{ type: 'image', data: 'BBBB', mimeType: 'image/png' }]
    })
    expect(out.attachmentImages).toEqual([
      {
        id: 'image-0',
        name: 'image',
        sourceKind: 'dialog',
        mimeType: 'image/png',
        data: 'BBBB'
      }
    ])
  })

  it('text 블록 여럿은 빈 줄로 잇는다', () => {
    const out = acpPromptInput({
      prompt: [
        { type: 'text', text: '첫째' },
        { type: 'text', text: '둘째' }
      ]
    })
    expect(out.text).toBe('첫째\n\n둘째')
  })
})

const fakeLifecycle = (): Pick<AcpLifecycle, 'inserted'> => ({
  inserted: async (messageId: string) => ({ messageId }) as never
})

describe('createAcpPromptQueue — 표 C2 (VP-05·08)', () => {
  it('넘긴 id 가 묶음보다 적으면 빠진 prompt 는 failed 다', async () => {
    const queue = createAcpPromptQueue(fakeLifecycle(), async () => ['m1'])
    const p1 = queue.prompt({ sessionId: 's1', prompt: [{ type: 'text', text: 'a' }] })
    const p2 = queue.prompt({ sessionId: 's1', prompt: [{ type: 'text', text: 'b' }] })
    const [r1, r2] = await Promise.allSettled([p1, p2])
    expect(r1.status).toBe('fulfilled')
    expect(r2.status).toBe('rejected')
    if (r2.status === 'rejected') {
      expect(acpPromptUnsent(r2.reason)).toBe('failed')
      expect((r2.reason as AcpPortError).error.code).toBe(ACP_INTERNAL_ERROR)
    }
  })

  it('handing 뒤 던지면 취소 여부와 무관하게 failed 다', async () => {
    const queue = createAcpPromptQueue(fakeLifecycle(), async (_group, control) => {
      expect(control.handing()).toBe(true)
      queue.cancelUnsent()
      throw new Error('hand failed after handing')
    })
    const err = await queue
      .prompt({ sessionId: 's1', prompt: [{ type: 'text', text: 'a' }] })
      .catch((e) => e)
    expect(acpPromptUnsent(err)).toBe('failed')
    expect((err as AcpPortError).error.message).toBe('hand failed after handing')
  })

  it('기다리는 것 없는 cancelUnsent 는 아무 일도 하지 않는다', () => {
    const queue = createAcpPromptQueue(fakeLifecycle(), async () => [])
    expect(() => queue.cancelUnsent()).not.toThrow()
  })

  it('묶음이 시작되기 전 취소는 기다리던 prompt 를 모두 retry(-32800) 로 거부한다', async () => {
    let called = 0
    const queue = createAcpPromptQueue(fakeLifecycle(), async () => {
      called += 1
      return ['m1']
    })
    const p1 = queue.prompt({ sessionId: 's1', prompt: [{ type: 'text', text: 'a' }] })
    const p2 = queue.prompt({ sessionId: 's1', prompt: [{ type: 'text', text: 'b' }] })
    queue.cancelUnsent()
    const [r1, r2] = await Promise.allSettled([p1, p2])
    await tick()
    expect(called).toBe(0)
    for (const r of [r1, r2]) {
      expect(r.status).toBe('rejected')
      if (r.status === 'rejected') {
        expect(acpPromptUnsent(r.reason)).toBe('retry')
        expect((r.reason as AcpPortError).error.code).toBe(ACP_REQUEST_CANCELLED)
      }
    }
  })

  it('기다리는 동안 같은 키는 같은 promise 를 돌려주고, null 키는 묶지 않는다', async () => {
    let handed = 0
    const queue = createAcpPromptQueue(fakeLifecycle(), async (group) => {
      handed += group.length
      return group.map((_, idx) => `m-${idx}`)
    })
    const a1 = queue.prompt({
      sessionId: 's1',
      prompt: [{ type: 'text', text: 'a' }],
      idempotencyKey: 'k1'
    })
    const a2 = queue.prompt({
      sessionId: 's1',
      prompt: [{ type: 'text', text: 'a' }],
      idempotencyKey: 'k1'
    })
    const n1 = queue.prompt({
      sessionId: 's1',
      prompt: [{ type: 'text', text: 'n1' }],
      idempotencyKey: null
    })
    const n2 = queue.prompt({
      sessionId: 's1',
      prompt: [{ type: 'text', text: 'n2' }],
      idempotencyKey: null
    })
    expect(a1).toBe(a2)
    expect(n1).not.toBe(n2)
    await expect(Promise.all([a1, n1, n2])).resolves.toHaveLength(3)
    expect(handed).toBe(3)
  })

  it('file URL 이 아닌 resource_link uri 는 -32602 failed 로 거부한다', async () => {
    const queue = createAcpPromptQueue(fakeLifecycle(), async () => [])
    const err = await queue
      .prompt({
        sessionId: 's1',
        prompt: [{ type: 'resource_link', uri: 'https://example.com/a', name: 'a' }]
      })
      .catch((e) => e)
    expect(acpPromptUnsent(err)).toBe('failed')
    expect((err as AcpPortError).error.code).toBe(ACP_INVALID_PARAMS)
  })

  it('받지 않는 블록의 거부 메시지는 acpPromptInput 의 메시지와 같다', async () => {
    const queue = createAcpPromptQueue(fakeLifecycle(), async () => [])
    const badReq = {
      sessionId: 's1',
      prompt: [{ type: 'resource', resource: { uri: 'file:///a', text: 'x' } }] as [
        { type: 'resource'; resource: { uri: string; text: string } }
      ]
    }
    let directMessage = ''
    try {
      acpPromptInput(badReq)
    } catch (e) {
      directMessage = (e as Error).message
    }
    const err = await queue.prompt(badReq).catch((e) => e)
    expect((err as AcpPortError).error.message).toBe(directMessage)
    expect((err as AcpPortError).error.code).toBe(ACP_INVALID_PARAMS)
  })

  it('Error 아닌 값을 던지면 문자열 메시지로 failed 거부한다', async () => {
    const queue = createAcpPromptQueue(fakeLifecycle(), async () => {
      throw 42
    })
    const err = await queue
      .prompt({ sessionId: 's1', prompt: [{ type: 'text', text: 'a' }] })
      .catch((e) => e)
    expect(acpPromptUnsent(err)).toBe('failed')
    expect((err as AcpPortError).error.message).toBe('42')
    expect((err as AcpPortError).cause).toBe(42)
  })

  it('어댑터가 정한 unsent 거부는 그대로 전달하고 오류 뒤 키를 비운다', async () => {
    let calls = 0
    const queue = createAcpPromptQueue(fakeLifecycle(), async () => {
      calls += 1
      if (calls === 1) throw acpPromptUnsentError('restart', ACP_REQUEST_CANCELLED, 'restart me')
      return ['m-ok']
    })
    await expect(
      queue.prompt({
        sessionId: 's1',
        prompt: [{ type: 'text', text: 'a' }],
        idempotencyKey: 'k-retry'
      })
    ).rejects.toMatchObject({ error: { code: ACP_REQUEST_CANCELLED } })
    await expect(
      queue.prompt({
        sessionId: 's1',
        prompt: [{ type: 'text', text: 'a' }],
        idempotencyKey: 'k-retry'
      })
    ).resolves.toEqual({ messageId: 'm-ok' })
    expect(calls).toBe(2)
  })
})
