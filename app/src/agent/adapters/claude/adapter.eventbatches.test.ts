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
import type { AcpSessionUpdate } from '../../../shared/acp/v2'
import { sendPrepared } from './prepared.testfixture'
import { providerValueClient } from '../common/acp-background-facts.testfixture'
import { connectAcp, type AcpTestClient } from '../common/acp-connection.testfixture'

const baseReq = (): TurnRequest => ({
  sessionId: 's1',
  text: 'hello',
  cwd: '/tmp',
  extensions: { skills: [] }
})

async function collectRun(
  client?: AcpTestClient,
  req = baseReq()
): Promise<{
  updates: AcpSessionUpdate[]
  unbound: readonly unknown[]
}> {
  const updates: AcpSessionUpdate[] = []
  const live = connectAcp(await sendPrepared(new ClaudeAdapter(), req), {
    ...client,
    update: (note) => {
      updates.push(note.update)
      client?.update(note)
    }
  })
  const result = await live.run()
  return { updates, unbound: result.unbound }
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

    const { updates } = await collectRun()
    const usageIndex = updates.findIndex((u) => u.sessionUpdate === 'usage_update')
    expect(usageIndex).toBeGreaterThanOrEqual(0)
    const idleErrorIndex = updates.findIndex(
      (u, i) =>
        i > usageIndex &&
        u.sessionUpdate === 'state_update' &&
        u.state === 'idle' &&
        Boolean((u._meta as Record<string, unknown> | undefined)?.['com.orcinus-orca/error'])
    )
    expect(idleErrorIndex).toBeGreaterThan(usageIndex)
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
      const { updates, unbound } = await collectRun(undefined, {
        ...baseReq(),
        promptUuid: 'accepted'
      })
      expect(updates.filter((u) => u.sessionUpdate === 'user_message')).toHaveLength(
        consumed ? 1 : 0
      )
      const errors = [
        ...updates
          .filter(
            (u) =>
              u.sessionUpdate === 'state_update' &&
              u.state === 'idle' &&
              Boolean((u._meta as Record<string, unknown> | undefined)?.['com.orcinus-orca/error'])
          )
          .map((u) => {
            const meta = u._meta as Record<string, unknown>
            const failure = meta['com.orcinus-orca/failure'] as
              { responseInputIds?: string[] } | undefined
            return {
              error: meta['com.orcinus-orca/error'],
              responseInputIds: failure?.responseInputIds
            }
          }),
        ...unbound.map((item) => {
          const rec = item as { error?: unknown; responseInputIds?: string[] }
          return {
            error: rec.error ?? item,
            responseInputIds: rec.responseInputIds
          }
        })
      ]
      expect(errors).toMatchObject([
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

    const { updates } = await collectRun()
    const messageIndex = updates.findIndex(
      (u) =>
        u.sessionUpdate === 'agent_message_chunk' || u.sessionUpdate === ('agent_message' as string)
    )
    const usageIndex = updates.findIndex((u) => u.sessionUpdate === 'usage_update')
    expect(usageIndex).toBeGreaterThanOrEqual(0)
    expect(messageIndex).toBeLessThan(usageIndex)
  })

  it('미지 메시지는 transcript 없는 원본 전용 배치로 보존한다', async () => {
    messages.length = 0
    messages.push({ type: 'system', subtype: 'unknown_kind', session_id: 's1' })
    const { client, values } = providerValueClient()
    const { updates } = await collectRun(client)
    expect(updates.filter((u) => u.sessionUpdate === 'agent_message_chunk')).toEqual([])
    expect(values).toContainEqual(
      expect.objectContaining({ type: 'provider.message', raw: messages[0] })
    )
  })
})

// Exercise the warm channel path; sdk.test.ts covers the cold import boundary.
await loadClaudeSdk()
