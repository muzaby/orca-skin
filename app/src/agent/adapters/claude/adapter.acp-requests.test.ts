// 0355 IT-01 · AR-01 — Claude 채널은 사용자 응답 요청을 ACP 요청으로 처리기 client 에 낸다(보호 시험 · 설계 턴 작성,
// 구현자 수정 불가).
//
// SDK 는 흉내 query 다(실제 CLI 는 0347 AT 사본이 잠근다). canUseTool 의 도구 승인·계획 검토는 `session/request_permission`,
// AskUserQuestion 은 `elicitation/create`(form)다(design §6 · ADR-023). 요청의 모양(세션 · 제목 · 선택지 · subject ·
// form 속성 · 공급자 좌표 `_meta`)과 응답 → SDK 결정의 대응을 본다. main 요청이 나가 있는 동안만 채널 세션이 requires_action
// 이고, 하위 에이전트 요청은 그 작업(task_id = agentID)을 띄운 Agent 도구의 하위 세션 `subagent:<도구 id>` 로 간다. 그 작업을
// 모르는 하위 요청 · 묻는 메서드가 없는 client 에는 묻지 않는다.
// 0366(S-12): 요청은 채널의 ACP 연결로 간다. 연결은 스폰 뒤에 붙으므로 도구 승인 게이트는 언제나 있고, client 가
// `request_permission` 을 모르면 거부다(닫힌 기본값).

import { describe, expect, it, vi } from 'vitest'
import type {
  AcpCreateElicitationRequest,
  AcpCreateElicitationResponse,
  AcpRequestPermissionRequest,
  AcpRequestPermissionResponse,
  AcpSessionUpdate
} from '../../../shared/acp/v2'

const { queryMock, messages } = vi.hoisted(() => {
  const messages: unknown[] = []
  const feed = { wake: undefined as undefined | (() => void) }
  return {
    messages,
    feed,
    queryMock: vi.fn(() => ({
      async *[Symbol.asyncIterator]() {
        let i = 0
        for (;;) {
          if (i < messages.length) {
            yield messages[i++]
            continue
          }
          await new Promise<void>((resolve) => (feed.wake = resolve))
        }
      },
      setPermissionMode: vi.fn(),
      interrupt: vi.fn(async () => undefined),
      setModel: vi.fn()
    }))
  }
})

vi.mock('@anthropic-ai/claude-agent-sdk', () => ({ query: queryMock }))

import { ClaudeAdapter } from './adapter'
import { connectAcp, type AcpTestClient } from '../common/acp-connection.testfixture'
import { sendPrepared } from './prepared.testfixture'

const PROVIDER = 'com.orcinus-orca/providerRequest'
const RESOLUTION = 'com.orcinus-orca/resolution'
let settled: () => Promise<void> = async () => undefined
// 지금까지 오간 것이 모두 닿게 한다.
async function flush(): Promise<void> {
  await new Promise<void>((resolve) => setImmediate(resolve))
  await settled()
}

type Sent =
  | { method: 'session/request_permission'; params: AcpRequestPermissionRequest }
  | { method: 'elicitation/create'; params: AcpCreateElicitationRequest }

// 묻는 메서드를 가진 처리기 client 흉내 — 받은 요청을 적고, 시험이 정한 응답을 낸다(응답 전까지 요청은 나가 있다).
// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
function recorder(options: { permission?: boolean; elicitation?: boolean } = {}) {
  const sent: Sent[] = []
  const updates: { sessionId: string; update: AcpSessionUpdate }[] = []
  const replies: ((value: unknown) => void)[] = []
  const pending = (): Promise<never> => new Promise((resolve) => replies.push(resolve as never))
  const client: AcpTestClient = {
    update: (notification) => void updates.push(notification),
    ...(options.permission === false
      ? {}
      : {
          requestPermission: (params: AcpRequestPermissionRequest) => {
            sent.push({ method: 'session/request_permission', params })
            return pending()
          }
        }),
    ...(options.elicitation === false
      ? {}
      : {
          createElicitation: (params: AcpCreateElicitationRequest) => {
            sent.push({ method: 'elicitation/create', params })
            return pending()
          }
        })
  }
  return {
    client,
    sent,
    states: (sessionId = 's1'): string[] =>
      updates.flatMap((note) =>
        note.sessionId === sessionId && note.update.sessionUpdate === 'state_update'
          ? [note.update.state]
          : []
      ),
    reply(value: AcpRequestPermissionResponse | AcpCreateElicitationResponse): void {
      replies.shift()!(value)
    },
    // 요청의 그 종류 선택지를 고른다.
    choose(kind: string, meta?: Record<string, unknown>): void {
      const last = sent.at(-1)!.params as AcpRequestPermissionRequest
      const optionId = last.options.find((option) => option.kind === kind)!.optionId
      replies.shift()!({
        outcome: { outcome: 'selected', optionId },
        ...(meta ? { _meta: { [RESOLUTION]: meta } } : {})
      })
    }
  }
}

type CanUseTool = (
  name: string,
  input: Record<string, unknown>,
  options: object
) => Promise<unknown>

async function open(client: AcpTestClient, prelude: unknown[] = []): Promise<CanUseTool> {
  messages.length = 0
  messages.push({ type: 'system', subtype: 'init', session_id: 's1' }, ...prelude)
  // 흉내 호출 기록은 사례 사이에 쌓인다 — 이 채널이 연 query 를 기다린다.
  const before = queryMock.mock.calls.length
  const live = connectAcp(
    await sendPrepared(new ClaudeAdapter(), {
      sessionId: 's1',
      text: 'hello',
      cwd: '/tmp',
      extensions: { skills: [] }
    }),
    client
  )
  settled = live.acp.settled
  void live.run().catch(() => undefined)
  await vi.waitFor(() => expect(queryMock.mock.calls.length).toBeGreaterThan(before))
  for (let i = 0; i < 5; i++) await flush()
  const call = queryMock.mock.calls.at(-1) as unknown as [{ options: { canUseTool: CanUseTool } }]
  return call[0].options.canUseTool
}

const call = (toolUseID: string, requestId: string, agentID?: string): object => ({
  toolUseID,
  requestId,
  signal: new AbortController().signal,
  ...(agentID ? { agentID } : {})
})

describe('0355 IT-01 Claude 채널의 사용자 응답 요청', () => {
  it('위험 도구 — session/request_permission 의 모양, 선택지 → SDK 결정, 나가 있는 동안만 requires_action', async () => {
    const r = recorder()
    const canUseTool = await open(r.client)
    const asked = canUseTool('Bash', { command: 'ls' }, call('toolu_1', 'r1'))
    await flush()
    expect(r.sent).toEqual([
      {
        method: 'session/request_permission',
        params: {
          sessionId: 's1',
          title: 'Bash',
          options: [
            { optionId: 'allow_once', name: '허용', kind: 'allow_once' },
            { optionId: 'allow_always', name: '세션 동안 허용', kind: 'allow_always' },
            { optionId: 'reject_once', name: '거부', kind: 'reject_once' }
          ],
          subject: {
            type: 'tool_call',
            toolCall: {
              toolCallId: 'toolu_1',
              title: 'Bash',
              name: 'Bash',
              kind: 'execute',
              status: 'pending',
              rawInput: { command: 'ls' }
            }
          },
          _meta: {
            [PROVIDER]: { requestId: 'r1', toolUseId: 'toolu_1', generation: expect.any(String) }
          }
        }
      }
    ])
    expect(r.states().at(-1)).toBe('requires_action')
    r.choose('allow_always')
    expect(await asked).toEqual({ behavior: 'allow', updatedInput: { command: 'ls' } })
    await flush()
    expect(r.states().at(-1)).toBe('running')

    const denied = canUseTool('Bash', { command: 'rm x' }, call('toolu_2', 'r2'))
    await flush()
    r.choose('reject_once', { message: '안 돼', interrupt: true })
    expect(await denied).toEqual({ behavior: 'deny', message: '안 돼', interrupt: true })
    const dismissed = canUseTool('Bash', { command: 'rm y' }, call('toolu_3', 'r3'))
    await flush()
    r.reply({ outcome: { outcome: 'cancelled' } })
    expect(await dismissed).toEqual({
      behavior: 'deny',
      message: '사용자가 도구 실행을 거부했습니다.'
    })
  })

  it('AskUserQuestion — elicitation/create(form)의 속성 q<i>·q<i>_other·response, 받은 답 → SDK 입력', async () => {
    const r = recorder()
    const canUseTool = await open(r.client)
    const input = {
      questions: [
        {
          question: 'Pick one?',
          header: 'Pick',
          multiSelect: false,
          options: [
            { label: 'A', description: 'first' },
            { label: 'B', description: 'second' }
          ]
        }
      ]
    }
    const asked = canUseTool('AskUserQuestion', input, call('toolu_q', 'rq'))
    await flush()
    expect(r.sent).toEqual([
      {
        method: 'elicitation/create',
        params: {
          sessionId: 's1',
          mode: 'form',
          message: 'Pick one?',
          toolCallId: 'toolu_q',
          requestedSchema: {
            type: 'object',
            properties: {
              q0: {
                type: 'string',
                title: 'Pick',
                description: 'Pick one?',
                oneOf: [
                  { const: 'A', title: 'A', description: 'first' },
                  { const: 'B', title: 'B', description: 'second' }
                ]
              },
              q0_other: { type: 'string' },
              response: { type: 'string' }
            }
          },
          _meta: {
            [PROVIDER]: { requestId: 'rq', toolUseId: 'toolu_q', generation: expect.any(String) }
          }
        }
      }
    ])
    expect(r.states().at(-1)).toBe('requires_action')
    r.reply({ action: 'accept', content: { q0: 'B', response: '메모' } })
    expect(await asked).toEqual({
      behavior: 'allow',
      updatedInput: { ...input, answers: { 'Pick one?': 'B' }, response: '메모' }
    })
    const typed = canUseTool('AskUserQuestion', input, call('toolu_q2', 'rq2'))
    await flush()
    r.reply({ action: 'accept', content: { q0: 'A', q0_other: '직접 쓴 답' } })
    expect(await typed).toEqual({
      behavior: 'allow',
      updatedInput: { ...input, answers: { 'Pick one?': '직접 쓴 답' } }
    })
    const skipped = canUseTool('AskUserQuestion', input, call('toolu_q3', 'rq3'))
    await flush()
    r.reply({ action: 'decline' })
    expect(await skipped).toEqual({
      behavior: 'deny',
      message: '사용자가 질문에 답하지 않고 건너뛰었습니다. 최선의 판단으로 진행하세요.'
    })
  })

  it('계획 검토 — switch_mode 도구 호출에 계획 글을 싣고, 거부 + resolution 메모는 수정 요청이다', async () => {
    const r = recorder()
    const canUseTool = await open(r.client)
    const asked = canUseTool('ExitPlanMode', { plan: '# 계획' }, call('toolu_p', 'rp'))
    for (let i = 0; i < 5; i++) await flush()
    const sent = r.sent[0]!
    expect(sent.method).toBe('session/request_permission')
    const params = sent.params as AcpRequestPermissionRequest
    expect(params.title).toBe('ExitPlanMode')
    expect(params.options).toEqual([
      { optionId: 'allow_once', name: '승인', kind: 'allow_once' },
      { optionId: 'reject_once', name: '거부', kind: 'reject_once' }
    ])
    expect(params.subject).toEqual({
      type: 'tool_call',
      toolCall: expect.objectContaining({
        toolCallId: 'toolu_p',
        name: 'ExitPlanMode',
        kind: 'switch_mode',
        status: 'pending',
        content: [{ type: 'content', content: { type: 'text', text: '# 계획' } }]
      })
    })
    r.choose('reject_once', { message: '더 짧게' })
    expect(await asked).toEqual({ behavior: 'deny', message: '사용자 수정 요청: 더 짧게' })
    const approved = canUseTool('ExitPlanMode', { plan: '# 계획' }, call('toolu_p2', 'rp2'))
    for (let i = 0; i < 5; i++) await flush()
    r.choose('allow_once')
    expect(await approved).toEqual(
      expect.objectContaining({
        behavior: 'allow',
        updatedPermissions: [expect.objectContaining({ type: 'setMode', destination: 'session' })]
      })
    )
  })

  it('하위 에이전트 — 그 작업을 띄운 Agent 도구의 하위 세션으로 내고 채널 상태를 바꾸지 않는다. 모르는 작업은 묻지 않는다', async () => {
    const r = recorder()
    const canUseTool = await open(r.client, [
      {
        type: 'system',
        subtype: 'task_started',
        session_id: 's1',
        task_id: 'agent-7',
        tool_use_id: 'toolu_agent',
        description: 'child work',
        subagent_type: 'general-purpose'
      }
    ])
    const asked = canUseTool('Bash', { command: 'ls' }, call('toolu_c', 'rc', 'agent-7'))
    await flush()
    const params = r.sent[0]!.params as AcpRequestPermissionRequest
    expect(params.sessionId).toBe('subagent:toolu_agent')
    expect(params.subject).toEqual({
      type: 'tool_call',
      toolCall: expect.objectContaining({ toolCallId: 'toolu_c', name: 'Bash' })
    })
    expect(params._meta).toEqual({
      [PROVIDER]: expect.objectContaining({
        requestId: 'rc',
        toolUseId: 'toolu_c',
        agentId: 'agent-7'
      })
    })
    expect(r.states()).not.toContain('requires_action')
    r.choose('allow_once')
    expect(await asked).toEqual({ behavior: 'allow', updatedInput: { command: 'ls' } })
    expect(
      await canUseTool('Bash', { command: 'ls' }, call('toolu_x', 'rx', 'agent-unknown'))
    ).toEqual({
      behavior: 'deny',
      message: '사용자가 도구 실행을 거부했습니다.'
    })
    expect(r.sent).toHaveLength(1)
  })

  it('묻는 메서드가 없는 client — request_permission 이 없으면 거부하고, form 이 없으면 질문은 건너뛴다', async () => {
    const unasked = await open(recorder({ permission: false }).client)
    expect(await unasked('Bash', { command: 'ls' }, call('toolu_a', 'ra'))).toEqual({
      behavior: 'deny',
      message: '사용자가 도구 실행을 거부했습니다.'
    })
    const r = recorder({ elicitation: false })
    const canUseTool = await open(r.client)
    expect(
      await canUseTool(
        'AskUserQuestion',
        { questions: [{ question: 'Q?', header: 'H', multiSelect: false, options: [] }] },
        call('toolu_q', 'rq')
      )
    ).toEqual({
      behavior: 'deny',
      message: '사용자가 질문에 답하지 않고 건너뛰었습니다. 최선의 판단으로 진행하세요.'
    })
    expect(r.sent).toEqual([])
    expect(r.states()).not.toContain('requires_action')
    const asked = canUseTool('Bash', { command: 'ls' }, call('toolu_b', 'rb'))
    await flush()
    expect(r.sent.map((sent) => sent.method)).toEqual(['session/request_permission'])
    r.choose('allow_once')
    expect(await asked).toEqual({ behavior: 'allow', updatedInput: { command: 'ls' } })
  })
})
