import { loadClaudeSdk } from './sdk'
// 0165 AC5 — **한 SDK 메시지 = 한 배치**. 정규화가 한 메시지에서 여러 이벤트를 만들 때
// (`result` → `[telemetry, error]`) 그 묶음이 쪼개지면 SessionRuntime 이 첫 terminal 에서 프레임을
// 닫고 나머지가 프레임 밖으로 새어 **다음 턴에 귀속**된다(보고 ①).
import { describe, it, expect, vi } from 'vitest'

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
      },
      setPermissionMode: vi.fn(),
      interrupt: vi.fn(),
      setModel: vi.fn()
    }))
  }
})

vi.mock('@anthropic-ai/claude-agent-sdk', () => ({ query: queryMock }))

import { ClaudeAdapter } from './adapter'
import type { TurnRequest } from '../common/turn'
import type { ProviderMessageBatch } from '../../../node/adapters/common/types'
import { sendPrepared } from './prepared.testfixture'
import { tapProviderRecords } from '../common/acp-records.testfixture'

const baseReq = (): TurnRequest => ({
  sessionId: 's1',
  text: 'hello',
  cwd: '/tmp',
  extensions: { skills: [] }
})

async function collectBatches(req = baseReq()): Promise<ProviderMessageBatch[]> {
  const live = await sendPrepared(new ClaudeAdapter(), req)
  const out: ProviderMessageBatch[] = []
  for await (const batch of live.eventBatches) out.push(batch)
  return out
}

describe('ClaudeAdapter — provider 메시지 원자 배치 (AC5)', () => {
  it('한 SDK 메시지가 만든 이벤트는 **한 배치**로 나온다 — 실패 result 의 telemetry+error', async () => {
    messages.length = 0
    messages.push({
      type: 'result',
      subtype: 'error_during_execution',
      session_id: 's1',
      duration_ms: 10,
      is_error: true,
      num_turns: 1,
      usage: { input_tokens: 1, output_tokens: 1 }
    })

    const batches = await collectBatches()
    // 쪼개지지 않았다 — terminal 두 개가 **한 배치** 안에 있다(배치가 더 생겨도 실패한다).
    expect(batches).toHaveLength(1)
    expect(batches[0].events.map((ev) => ev.type)).toEqual(['telemetry', 'error'])
  })

  it.each([true, false])(
    'retains the query exception and only carries a real consumption receipt after submit (%s)',
    async (consumed) => {
      messages.length = 0
      if (consumed)
        messages.push({
          type: 'assistant',
          uuid: 'answer',
          session_id: 's1',
          user_message_uuid: 'accepted',
          message: { content: [{ type: 'text', text: 'part' }] }
        })
      messages.push(new Error('stream interrupted'))
      const events = (await collectBatches({ ...baseReq(), promptUuid: 'accepted' })).flatMap(
        (b) => b.events
      )
      expect(events.filter((ev) => ev.type === 'input.echo')).toHaveLength(consumed ? 1 : 0)
      expect(events.filter((ev) => ev.type === 'error')).toMatchObject([
        {
          responseInputIds: ['accepted'],
          error: { message: 'stream interrupted', category: 'stream_error' }
        }
      ])
    }
  )

  it('sequence 는 배치마다 단조 증가한다 — 라우팅이 순서를 신뢰할 수 있어야 한다', async () => {
    messages.length = 0
    messages.push(
      {
        type: 'assistant',
        session_id: 's1',
        message: { content: [{ type: 'text', text: '안녕' }] }
      },
      {
        type: 'result',
        subtype: 'success',
        session_id: 's1',
        duration_ms: 10,
        is_error: false,
        num_turns: 1,
        usage: { input_tokens: 1, output_tokens: 1 }
      }
    )

    // 입력이 결정적이다 — assistant 1 + result 1 = 배치 2개.
    expect((await collectBatches()).map((batch) => batch.sequence)).toEqual([0, 1])
  })

  it('미지 메시지는 transcript 없는 원본 전용 배치로 보존한다', async () => {
    messages.length = 0
    messages.push({ type: 'system', subtype: 'unknown_kind', session_id: 's1' })
    // `every` 는 빈 배열에서도 참이라 아무것도 검사하지 못한다 — 배치 자체가 없어야 한다.
    const live = await sendPrepared(new ClaudeAdapter(), baseReq())
    const tap = await tapProviderRecords(live)
    const batches: ProviderMessageBatch[] = []
    for await (const batch of live.eventBatches) batches.push(batch)
    expect(batches).toHaveLength(1)
    expect(batches[0].events).toEqual([])
    // 원본 메시지는 배치가 아니라 확장 갱신으로 온다(0362 D-007) — 배치는 사실 칸을 싣지 않는다(D-019).
    expect(batches[0]).not.toHaveProperty('providerEvents')
    expect(await tap.settle()).toContainEqual(
      expect.objectContaining({ type: 'provider.message', raw: messages[0] })
    )
  })
})

// Exercise the warm channel path; sdk.test.ts covers the cold import boundary.
await loadClaudeSdk()
