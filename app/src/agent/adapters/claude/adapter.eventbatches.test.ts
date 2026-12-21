import { loadClaudeSdk } from './sdk'
// 0165 AC5 → 0362 D-003 — **한 SDK 메시지가 만든 ACP 갱신은 한 묶음으로 나간다**. `result` 가 사용량과
// 끝(idle 오류)을 함께 만들 때 끝이 앞 갱신보다 먼저 나가면 처리기가 첫 끝에서 구간을 닫고 나머지가 다음 턴에
// 귀속된다(보고 ①). 배치 열은 사라졌으므로 같은 자리를 ACP 갱신의 순서로 잠근다.
import { describe, it, expect, vi } from 'vitest'

const { queryMock, messages } = vi.hoisted(() => {
  const messages: unknown[] = []
  return {
    messages,
    queryMock: vi.fn(() => ({
      async *[Symbol.asyncIterator]() {
        await acpStreamGate()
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
import { acpStreamGate, startHeldAcpTurn, type AcpUpdateBody } from '../common/acp-records.testfixture'

const baseReq = (): TurnRequest => ({
  sessionId: 's1',
  text: 'hello',
  cwd: '/tmp',
  extensions: { skills: [] }
})

// 실제 턴은 init 으로 시작한다 — 수명 기계는 init 의 세션 id 에 묶인 뒤에만 끝 갱신을 낸다.
const init = (): unknown => ({ type: 'system', subtype: 'init', session_id: 's1', tools: [] })

async function collectUpdates(req = baseReq()): Promise<AcpUpdateBody[]> {
  const held = await startHeldAcpTurn(new ClaudeAdapter(), req)
  const { updates } = await held.collect()
  held.live.close()
  return [...updates]
}

const kinds = (updates: readonly AcpUpdateBody[]): string[] =>
  updates.map((body) => body.update.sessionUpdate)

describe('ClaudeAdapter — ACP 갱신의 메시지 묶음 (AC5 · D-003)', () => {
  it('실패 result 의 사용량과 끝은 한 묶음이고 끝이 마지막이다', async () => {
    messages.length = 0
    messages.push(init(), {
      type: 'result',
      subtype: 'error_during_execution',
      session_id: 's1',
      duration_ms: 10,
      is_error: true,
      num_turns: 1,
      usage: { input_tokens: 1, output_tokens: 1 }
    })

    const updates = await collectUpdates()
    // 쪼개지지 않았다 — 사용량 다음에 끝(idle 오류)이 같은 묶음으로 오고, 그 뒤에 갱신이 없다.
    const tail = updates.slice(-2)
    expect(tail.map((body) => body.update.sessionUpdate)).toEqual(['usage_update', 'state_update'])
    expect(tail[1].update).toMatchObject({ stopReason: 'error' })
  })

  it.each([true, false])(
    'retains the query exception and only carries a real consumption receipt after submit (%s)',
    async (consumed) => {
      messages.length = 0
      messages.push(init())
      if (consumed)
        messages.push({
          type: 'assistant',
          uuid: 'answer',
          session_id: 's1',
          user_message_uuid: 'accepted',
          message: { content: [{ type: 'text', text: 'part' }] }
        })
      messages.push(new Error('stream interrupted'))
      const updates = await collectUpdates({ ...baseReq(), promptUuid: 'accepted' })
      // 끝은 항상 하나이고 오류 종류를 실어 나른다 — 응답 입력 표지는 실제 소비가 있을 때만 붙는다.
      const ends = updates.filter(
        (body) => body.update.sessionUpdate === 'state_update' && body.update.stopReason === 'error'
      )
      expect(ends).toHaveLength(1)
      expect(ends[0].update._meta).toMatchObject({
        'com.orcinus-orca/error': { category: 'stream_error', message: 'stream interrupted' },
        'com.orcinus-orca/failure': consumed ? { responseInputIds: ['accepted'] } : expect.anything()
      })
      if (!consumed) {
        expect(ends[0].update._meta).not.toHaveProperty('com.orcinus-orca/failure.responseInputIds')
      }
    }
  )

  it('같은 턴의 갱신은 SDK 메시지 순서를 지킨다 — 본문 뒤 끝', async () => {
    messages.length = 0
    messages.push(
      init(),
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

    const sequence = kinds(await collectUpdates())
    expect(sequence.indexOf('agent_message_chunk')).toBeLessThan(sequence.lastIndexOf('state_update'))
    expect(sequence.at(-1)).toBe('state_update')
  })

  it('미지 메시지는 ACP 본문 없이 원본 기록 확장 갱신으로 보존한다', async () => {
    messages.length = 0
    messages.push(init(), { type: 'system', subtype: 'unknown_kind', session_id: 's1' })
    const held = await startHeldAcpTurn(new ClaudeAdapter(), baseReq())
    const { records, updates } = await held.collect()
    held.live.close()
    // 원본 메시지는 내용 갱신이 아니라 확장 갱신으로 온다(0362 D-007) — 내용 갱신 열에는 들지 않는다.
    expect(kinds(updates)).not.toContain('agent_message_chunk')
    expect(records).toContainEqual(expect.objectContaining({ type: 'provider.message', raw: messages[0] }))
  })
})

// Exercise the warm channel path; sdk.test.ts covers the cold import boundary.
await loadClaudeSdk()
