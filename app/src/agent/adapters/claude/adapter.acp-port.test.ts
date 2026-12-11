// 0347 VP-09 UT — Claude 채널 배선(목록 E): init 의 세션 id 로 bind, 프레임 신호가 그 배치보다 먼저,
// 넘긴 입력은 deliver 뒤 삽입, text 밖 prompt 는 -32602, 스트림 실패는 idle(error -32603).
// SDK 는 흉내 query 로 바꾼다 — 실제 CLI 는 scripts/e2e 의 AT 가 잠근다.
import { describe, expect, it, vi } from 'vitest'
import type { AcpSessionUpdate } from '../../../shared/acp/v2'
import { ACP_INVALID_PARAMS, AcpPortError } from '../common/acp-port'

const { queryMock, messages } = vi.hoisted(() => {
  const messages: unknown[] = []
  return {
    messages,
    queryMock: vi.fn(() => ({
      async *[Symbol.asyncIterator]() {
        for (const msg of messages) {
          if (msg instanceof Error) throw msg
          yield msg
        }
        // 입력 스트림이 닫히기 전까지 기다리지 않는다 — 끝난 흉내 query 는 즉시 끝난다.
      },
      setPermissionMode: vi.fn(),
      interrupt: vi.fn(async () => undefined),
      setModel: vi.fn()
    }))
  }
})

vi.mock('@anthropic-ai/claude-agent-sdk', () => ({ query: queryMock }))

import { ClaudeAdapter } from './adapter'
import type { TurnRequest } from '../common/turn'
import type { ProviderMessageBatch } from '../../../node/adapters/common/types'
import { sendPrepared } from './prepared.testfixture'

const baseReq = (updates: AcpSessionUpdate[][] = []): TurnRequest => ({
  sessionId: 's1',
  text: 'hello',
  cwd: '/tmp',
  extensions: { skills: [] },
  acpClient: {
    update: ({ update }) => {
      updates.at(-1)?.push(update) ?? updates.push([update])
    }
  }
})

describe('ClaudeAdapter — ACP 채널 배선 (0347 목록 E)', () => {
  it('프레임의 삽입 신호는 그 프레임 배치를 내기 전에 나온다', async () => {
    messages.length = 0
    messages.push({
      type: 'assistant',
      session_id: 's1',
      user_message_uuids: ['p1'],
      message: { content: [{ type: 'text', text: '응답' }] }
    })
    const order: string[] = []
    const live = await sendPrepared(new ClaudeAdapter(), {
      ...baseReq(),
      promptUuid: 'p1',
      acpClient: {
        update: ({ update }) => order.push(`update:${update.sessionUpdate}`)
      }
    })
    for await (const batch of live.eventBatches as AsyncIterable<ProviderMessageBatch>) {
      order.push(`batch:${batch.events.map((ev) => ev.type).join(',')}`)
    }
    const inserted = order.indexOf('update:user_message')
    expect(inserted).toBeGreaterThanOrEqual(0)
    expect(inserted).toBeLessThan(order.findIndex((entry) => entry.startsWith('batch:')))
  })

  it('init 의 세션 id 로 갱신을 보내고, 스트림 실패는 idle(error -32603)으로 끝난다', async () => {
    messages.length = 0
    const updates: AcpSessionUpdate[][] = []
    messages.push({ type: 'system', subtype: 'init', session_id: 's1' })
    messages.push({ type: 'assistant', session_id: 's1', message: { content: [{ type: 'text', text: '일부' }] } })
    messages.push(new Error('stream interrupted'))
    const live = await sendPrepared(new ClaudeAdapter(), baseReq(updates))
    for await (const _ of live.eventBatches) void _
    const flat = updates.flat()
    expect(flat.at(-1)).toMatchObject({
      sessionUpdate: 'state_update',
      state: 'idle',
      stopReason: 'error',
      error: { code: -32603 }
    })
  })

  it('text 밖 블록이 든 prompt 는 -32602 로 거부하고 하네스에 넘기지 않는다', async () => {
    messages.length = 0
    const live = await sendPrepared(new ClaudeAdapter(), baseReq())
    const error = await live
      .acp!.prompt({
        sessionId: 's1',
        prompt: [{ type: 'image', data: 'AAAA', mimeType: 'image/png' }]
      } as never)
      .catch((e: unknown) => e)
    expect(error).toBeInstanceOf(AcpPortError)
    expect((error as AcpPortError).error.code).toBe(ACP_INVALID_PARAMS)
    live.close()
  })

  it('acpClient 를 주지 않으면 갱신을 버리고도 어댑터가 끝난다', async () => {
    messages.length = 0
    messages.push({ type: 'result', subtype: 'success', session_id: 's1', is_error: false, stop_reason: 'end_turn', num_turns: 1, usage: { input_tokens: 1, output_tokens: 1 } })
    const req = baseReq()
    delete (req as { acpClient?: unknown }).acpClient
    const live = await sendPrepared(new ClaudeAdapter(), req)
    await expect(
      (async () => {
        for await (const _ of live.eventBatches) void _
      })()
    ).resolves.toBeUndefined()
  })
})
