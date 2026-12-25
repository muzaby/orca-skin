// 0362 IT-03 Claude — 분류된 실패는 그 구간을 닫는 idle 의 `_meta`(error · failure)에, 세션 확정은
// `session_info_update` 의 `_meta` session 에 실린다. 끝 사유는 하네스가 말한 그대로다(max_turn_requests 등).
// 0366(S-12): 갱신은 채널의 ACP 연결로 받는다.
import { describe, expect, it, vi } from 'vitest'
import type { SDKUserMessage } from '@anthropic-ai/claude-agent-sdk'
import type { AcpUpdateSessionNotification } from '../../../shared/acp/v2'
import type { ClassifiedError } from '../../../shared/ipc'

const sdk = vi.hoisted(() => ({
  script: ((): unknown[] => []) as (uuid: string) => unknown[],
  throwAfter: false
}))

vi.mock('@anthropic-ai/claude-agent-sdk', () => ({
  query: (args: { prompt: AsyncIterable<SDKUserMessage> }) => ({
    async *[Symbol.asyncIterator]() {
      for await (const message of args.prompt) {
        for (const item of sdk.script(String(message.uuid))) yield item
        if (sdk.throwAfter) throw new Error('하네스 프로세스가 끝났다')
      }
    },
    setPermissionMode: async () => {},
    setModel: async () => {},
    applyFlagSettings: async () => {},
    interrupt: async () => undefined
  })
}))

import { ClaudeAdapter } from './adapter'
import { connectAcp } from '../common/acp-connection.testfixture'
import { sendPrepared } from './prepared.testfixture'
import { carriedFacts } from '../common/acp-fact-carrier.testfixture'

const S = 'ses_claude'
const init = (uuid: string): unknown => ({
  type: 'system',
  subtype: 'init',
  session_id: S,
  model: 'm',
  cwd: 'C:/w',
  tools: ['Read'],
  claude_code_version: '2.0.0',
  uuid: 'init-1',
  user_message_uuids: [uuid]
})
const assistant = (text: string): unknown => ({
  type: 'assistant',
  session_id: S,
  parent_tool_use_id: null,
  uuid: 'assistant-1',
  message: {
    id: 'msg_1',
    role: 'assistant',
    content: [{ type: 'text', text }]
  }
})
const result = (extra: Record<string, unknown>): unknown => ({
  type: 'result',
  subtype: 'success',
  session_id: S,
  is_error: false,
  result: '',
  uuid: 'result-1',
  duration_ms: 1,
  num_turns: 1,
  total_cost_usd: 0.01,
  usage: { input_tokens: 10, output_tokens: 5 },
  ...extra
})

async function run(
  script: (uuid: string) => unknown[],
  options: { resume?: boolean; throwAfter?: boolean; promptUuid?: string } = {}
): Promise<{
  notes: AcpUpdateSessionNotification[]
  unbound: readonly ClassifiedError[]
}> {
  sdk.script = script
  sdk.throwAfter = options.throwAfter === true
  const notes: AcpUpdateSessionNotification[] = []
  const live = connectAcp(
    await sendPrepared(new ClaudeAdapter(), {
      ...(options.resume ? { sessionId: S } : {}),
      ...(options.promptUuid ? { promptUuid: options.promptUuid } : {}),
      text: '질문',
      cwd: 'C:/w',
      extensions: { skills: [] }
    } as never),
    { update: (note) => void notes.push(note) }
  )
  const ended = live.run()
  await vi.waitFor(() => expect(carriedFacts(notes).errors).toHaveLength(1), { interval: 2 })
  live.close()
  return { notes, unbound: (await ended).unbound }
}

const idles = (notes: AcpUpdateSessionNotification[]): Array<Record<string, unknown>> =>
  notes.flatMap((note) =>
    note.update.sessionUpdate === 'state_update' &&
    (note.update as { state?: unknown }).state === 'idle'
      ? [note.update as unknown as Record<string, unknown>]
      : []
  )
const idleOf = (notes: AcpUpdateSessionNotification[]): unknown[] =>
  idles(notes).map((update) => update.stopReason)

describe('0362 IT-03 Claude — 실패와 세션 확정의 ACP 자리', () => {
  it('실행 오류 결과 — idle(error)이 분류와 응답 입력 id 를 싣고, 세션 확정은 session_info_update 로 간다', async () => {
    const { notes, unbound } = await run((uuid) => [
      init(uuid),
      assistant('하다가'),
      result({
        subtype: 'error_during_execution',
        is_error: true,
        errors: ['하네스 실행 오류']
      })
    ])
    expect(unbound).toEqual([])
    expect(carriedFacts(notes).errors).toEqual([
      {
        sessionId: S,
        error: {
          category: 'stream_error',
          message: '하네스 실행 오류',
          retryable: true,
          provider: 'claude'
        }
      }
    ])
    expect(carriedFacts(notes).sessions).toEqual([
      {
        sessionId: S,
        patch: { model: 'm', cwd: 'C:/w', agentTools: ['Read'], cliVersion: '2.0.0' }
      }
    ])
    expect(idleOf(notes)).toContain('error')
  })

  it('최대 턴 — 끝 사유는 max_turn_requests 그대로이고 같은 idle 이 분류를 싣는다', async () => {
    const { notes, unbound } = await run((uuid) => [
      init(uuid),
      assistant('계속'),
      result({ subtype: 'error_max_turns', is_error: false })
    ])
    expect(unbound).toEqual([])
    expect(carriedFacts(notes).errors).toEqual([
      {
        sessionId: S,
        error: {
          category: 'stream_error',
          message: 'Claude result failed (error_max_turns)',
          retryable: true,
          provider: 'claude'
        }
      }
    ])
    expect(idleOf(notes)).toEqual(['max_turn_requests'])
  })

  it('이어 하던 세션에서 하네스가 던지면 — 분류된 실패가 idle 하나에 실리고 보낸 입력 id 를 싣는다', async () => {
    const { notes, unbound } = await run((uuid) => [init(uuid), assistant('하다가')], {
      resume: true,
      throwAfter: true,
      promptUuid: 'u_prompt'
    })
    expect(unbound).toEqual([])
    expect(carriedFacts(notes).errors).toEqual([
      {
        sessionId: S,
        error: {
          category: 'stream_error',
          message: '하네스 프로세스가 끝났다',
          retryable: true,
          provider: 'claude'
        },
        failure: { responseInputIds: ['u_prompt'] }
      }
    ])
    expect(idleOf(notes)).toEqual(['error'])
    expect(idles(notes)[0]!._meta).toMatchObject({
      'com.orcinus-orca/failure': { responseInputIds: ['u_prompt'] }
    })
  })

  it('턴이 끝난 뒤 하네스가 던지면 — 끝 사유 없는 idle 을 한 번 더 알려 분류를 싣는다', async () => {
    const { notes, unbound } = await run(
      (uuid) => [init(uuid), assistant('답'), result({ subtype: 'success' })],
      { throwAfter: true }
    )
    expect(unbound).toEqual([])
    expect(carriedFacts(notes).errors).toEqual([
      {
        sessionId: S,
        error: {
          category: 'stream_error',
          message: '하네스 프로세스가 끝났다',
          retryable: true,
          provider: 'claude'
        }
      }
    ])
    expect(idles(notes)).toHaveLength(2)
    expect(idleOf(notes)[0]).toBe('end_turn')
    expect(Object.hasOwn(idles(notes)[1]!, 'stopReason')).toBe(false)
    expect(Object.hasOwn(idles(notes)[1]!, 'error')).toBe(false)
    // 끝난 응답의 입력은 이 실패의 주인이 아니다 — failure 자리가 없다.
    expect(idles(notes)[1]!._meta).not.toHaveProperty(['com.orcinus-orca/failure'])
  })
})
