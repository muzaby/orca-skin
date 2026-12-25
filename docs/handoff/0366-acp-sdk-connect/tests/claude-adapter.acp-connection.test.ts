// 0366 IT-02 · AR-02 — Claude 채널은 SDK 연결의 요청에 하네스의 결과로 답한다(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
//
// SDK 는 흉내 query 다. 앞 보호 시험(0353 · 0355 · 0357 · 0364)이 덮는 모양 · 능력 · 삽입은 다시 재지 않는다.
// - 닫기: `session/close` 의 답은 채널이 닫으며 낸 갱신 뒤에 온다.
// - 중단: `session/cancel` 은 답이 없는 알림이라 결과를 확장 요청이 돌려준다 — 남은 입력 · 모름 · 실패를 구별한다.
// - 거부: 하네스 오류는 그 메시지로 온다. 넘기지 못한 입력은 어댑터의 분류를 싣고 온다.
// - 승인: 이미 취소된 요청은 사용자에게 묻지 않고 거부한다.

import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AcpSessionUpdate } from '../../../shared/acp/v2'

type CanUseTool = (name: string, input: object, options: object) => Promise<unknown>

const sdk = vi.hoisted(() => ({
  messages: [] as unknown[],
  interrupt: vi.fn<() => Promise<unknown>>(),
  stopTask: vi.fn<() => Promise<void>>(),
  canUseTool: undefined as CanUseTool | undefined
}))

vi.mock('@anthropic-ai/claude-agent-sdk', () => ({
  query: (args: { options: { canUseTool: CanUseTool } }) => {
    sdk.canUseTool = args.options.canUseTool
    return {
      async *[Symbol.asyncIterator]() {
        yield* sdk.messages
        await new Promise(() => undefined)
      },
      interrupt: sdk.interrupt,
      stopTask: sdk.stopTask,
      setPermissionMode: async () => undefined,
      setModel: async () => undefined
    }
  }
}))

import {
  connectAcp,
  type AcpTestClient,
  type ConnectedTurn
} from '../common/acp-connection.testfixture'
import { acpPromptRequest } from '../common/acp-prompt'
import { ClaudeAdapter } from './adapter'
import { sendPrepared } from './prepared.testfixture'

const S = 's1'
const init = { type: 'system', subtype: 'init', session_id: S, uuid: 'init-1', model: 'm' }
const answer = {
  type: 'assistant',
  session_id: S,
  parent_tool_use_id: null,
  uuid: 'answer-1',
  message: { id: 'msg-1', role: 'assistant', content: [{ type: 'text', text: '답' }] }
}
const shell = [
  {
    type: 'assistant',
    session_id: S,
    parent_tool_use_id: null,
    uuid: 'a-1',
    message: {
      id: 'm-1',
      role: 'assistant',
      content: [
        {
          type: 'tool_use',
          id: 'toolu_1',
          name: 'Bash',
          input: { command: 'sleep 30', run_in_background: true }
        }
      ]
    }
  },
  {
    type: 'system',
    subtype: 'task_started',
    session_id: S,
    uuid: 'task-1',
    task_id: 'b1',
    tool_use_id: 'toolu_1',
    description: 'sleep',
    task_type: 'local_bash',
    is_backgrounded: true
  }
]

const label = (update: AcpSessionUpdate): string =>
  update.sessionUpdate === 'state_update'
    ? `${update.state}${update.state === 'idle' ? `(${update.stopReason ?? '-'})` : ''}`
    : update.sessionUpdate

/** 하네스가 `messages` 를 모두 낸 채널. */
async function open(
  messages: unknown[],
  client: Partial<AcpTestClient> = {},
  openOnly = false
): Promise<{ live: ConnectedTurn; labels: string[] }> {
  sdk.messages = messages
  const labels: string[] = []
  const live = connectAcp(
    await sendPrepared(new ClaudeAdapter(), {
      sessionId: S,
      text: '질문',
      cwd: '/tmp',
      extensions: { skills: [] },
      ...(openOnly ? { openOnly: true as const } : {})
    }),
    { update: ({ update }) => void labels.push(label(update)), ...client }
  )
  void live.run().catch(() => undefined)
  for (let i = 0; i < 10; i++) await new Promise((resolve) => setImmediate(resolve))
  await live.acp.settled()
  return { live, labels }
}

beforeEach(() => {
  sdk.interrupt.mockReset()
  sdk.stopTask.mockReset()
})

describe('0366 IT-02 Claude 채널의 답', () => {
  it('session/close 의 답은 닫으며 낸 하던 응답의 끝 뒤에 온다', async () => {
    const { live, labels } = await open([init, answer])
    labels.length = 0
    await live.acp.close()
    expect(labels).toEqual(['idle(cancelled)'])
  })

  it.each<[string, () => Promise<unknown>, unknown]>([
    ['남은 입력을 알면 그 목록', async () => ({ still_queued: ['u-9'] }), { stillQueued: ['u-9'] }],
    ['모르면 값이 없다', async () => undefined, undefined],
    [
      '멈추지 못하면 하네스의 오류',
      async () => {
        throw new Error('Not running')
      },
      { code: -32603, message: 'Not running' }
    ]
  ])('중단의 결과는 확장 요청이 돌려준다 — %s', async (_, interrupt, expected) => {
    sdk.interrupt.mockImplementation(interrupt)
    const { live } = await open([init, answer])
    const outcome = await live.acp.cancel({ sessionId: S }).catch((error: unknown) => error)
    if (outcome instanceof Error) expect(outcome).toMatchObject(expected as object)
    else expect(outcome).toEqual(expected)
    expect(sdk.interrupt).toHaveBeenCalledOnce()
    live.close()
  })

  it('하네스가 거부한 작업 중지는 하네스의 메시지로 거부한다', async () => {
    sdk.stopTask.mockRejectedValue(new Error('No task found with ID: b1'))
    const { live } = await open([init, answer, ...shell])
    await expect(live.acp.cancelTerminal({ sessionId: S, terminalId: 'b1' })).rejects.toMatchObject(
      { code: -32603, message: 'No task found with ID: b1' }
    )
    live.close()
  })

  it('넘기지 못한 입력의 거부는 어댑터의 분류를 싣는다', async () => {
    const { live } = await open([init], {}, true)
    live.close()
    const rejected = await live.acp
      .prompt(acpPromptRequest(S, { text: '늦은 입력' }, 'k-1'))
      .catch((error: unknown) => error)
    const { category, message, retryable } = new ClaudeAdapter().classifyError(
      new Error('submission_rejected:stream_closed'),
      'sendMessage'
    )
    expect(rejected).toMatchObject({
      data: {
        'com.orcinus-orca/unsent': 'failed',
        'com.orcinus-orca/error': { category, message, retryable, provider: 'claude' }
      }
    })
  })

  it('이미 취소된 승인은 묻지 않고 거부하고, 도는 중 취소된 승인은 늦은 허락도 거부다', async () => {
    const asked: string[] = []
    const replies: ((value: never) => void)[] = []
    const { live } = await open([init, answer], {
      requestPermission: ({ title }) => {
        asked.push(title)
        return new Promise((resolve) => replies.push(resolve as never))
      }
    })
    const use = (name: string, signal: AbortSignal): Promise<unknown> =>
      sdk.canUseTool!(
        name,
        { command: 'ls' },
        { signal, toolUseID: `toolu_${name}`, requestId: name }
      )
    expect(await use('Bash', AbortSignal.abort())).toMatchObject({ behavior: 'deny' })
    const later = new AbortController()
    const pending = use('Write', later.signal)
    await vi.waitFor(() => expect(asked).toEqual(['Write']))
    later.abort()
    replies[0]!({ outcome: { outcome: 'selected', optionId: 'allow_once' } } as never)
    expect(await pending).toMatchObject({ behavior: 'deny' })
    expect(asked).toEqual(['Write'])
    live.close()
  })
})
