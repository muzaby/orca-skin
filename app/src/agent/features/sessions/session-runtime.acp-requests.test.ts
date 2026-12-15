// 0355 ST-01 · SD-01 — 처리기 client 가 사용자 응답 요청(ACP)을 지금 승인 위임으로 잇는다(보호 시험 · 설계 턴 작성, 구현자
// 수정 불가).
//
// 포트 어댑터(`acpPrompt`)는 승인 위임(`requestApproval`)을 직접 받지 않고 client 의 `requestPermission`·`createElicitation`
// 을 받는다. 처리기는 요청을 지금 승인 동작으로 읽어 그 프레임의 승인 위임에 넘기고, 해소를 ACP 응답으로 낸다(design §6 ·
// ADR-023): 고른 선택지는 요청의 같은 종류 선택지 · ACP 필드가 없는 해소 값은 응답 `_meta["com.orcinus-orca/resolution"]` ·
// 요청이 취소되면(`$/cancel_request` = signal) `cancelled`·`cancel` · 내려간 채널의 늦은 요청은 위임에 닿지 않는다. 지금 길
// 어댑터는 승인 위임을 그대로 받는다.

import { describe, expect, it } from 'vitest'
import type {
  AcpCreateElicitationRequest,
  AcpRequestPermissionRequest
} from '../../../shared/acp/v2'
import type { ApprovalResolution, NormalizedEvent, PermissionAction } from '../../../shared/ipc'
import type { TurnRequest } from '../../adapters/common/turn'
import type { AcpAgentPort, AcpClientPort } from '../../adapters/common/acp-port'
import type { LiveTurn, ProviderMessageBatch } from '../../../node/adapters/common/types'
import type { RuntimeSessionAdapter } from '../../../node/contracts/ports'
import { makeClassifiedError } from '../../../node/infra/errors'
import { SessionRuntime } from './session-runtime'

const RESOLUTION = 'com.orcinus-orca/resolution'
const PROVIDER = 'com.orcinus-orca/providerRequest'
const providerRequest = { requestId: 'r1', toolUseId: 'toolu_1', generation: 'g1' }

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
function fixture(options: { acpPrompt?: boolean } = {}) {
  const received: TurnRequest[] = []
  let end: (() => void) | undefined
  const open = (req: TurnRequest): LiveTurn => {
    received.push(req)
    const queue: ProviderMessageBatch[] = []
    let wake: (() => void) | null = null
    let ended = false
    end = () => {
      queue.push({ sequence: queue.length, events: [{ type: 'telemetry', sessionId: 's1' }] })
      wake?.()
    }
    const acp: AcpAgentPort = {
      prompt: async () => ({ messageId: 'm1' }),
      cancel: async () => {}
    }
    return {
      eventBatches: (async function* () {
        for (;;) {
          while (queue.length > 0) yield queue.shift()!
          if (ended) return
          await new Promise<void>((resolve) => {
            wake = resolve
          })
        }
      })(),
      close: () => {
        ended = true
        wake?.()
      },
      pushTurn: async () => ({ kind: 'accepted' }),
      setPermissionMode: async () => {},
      interrupt: async () => undefined,
      setModel: async () => {},
      stopTask: async () => {},
      backgroundTask: async () => false,
      acp
    }
  }
  const adapter = {
    id: 'claude',
    ...(options.acpPrompt === false ? {} : { acpPrompt: true as const }),
    complete: async () => '',
    sendMessage: open,
    classifyError: (error: unknown) => makeClassifiedError('stream_error', String(error))
  } as RuntimeSessionAdapter
  const runtime = new SessionRuntime(adapter, 'persistent')
  const actions: PermissionAction[] = []
  const signals: (AbortSignal | undefined)[] = []
  let decide: (
    action: PermissionAction,
    signal?: AbortSignal
  ) => Promise<ApprovalResolution> = async () => ({ behavior: 'allow' })
  // 채널을 열고 그 채널의 client 를 돌려준다. 프레임은 `finish()` 가 끝낸다.
  const start = async (): Promise<{
    client: AcpClientPort
    req: TurnRequest
    finish(): Promise<NormalizedEvent[]>
  }> => {
    const events: NormalizedEvent[] = []
    const running = (async () => {
      for await (const event of runtime.send({
        sessionId: 's1',
        text: 'main text',
        promptUuid: 'main',
        cwd: '/w',
        extensions: { skills: [] },
        requestApproval: (action, signal) => {
          actions.push(action)
          signals.push(signal)
          return decide(action, signal)
        }
      }))
        events.push(event)
    })()
    for (let i = 0; i < 50 && received.length === 0; i++)
      await new Promise((resolve) => setTimeout(resolve, 0))
    const req = received.at(-1)!
    return {
      req,
      client: req.acpClient as AcpClientPort,
      finish: async () => {
        end?.()
        await running
        return events
      }
    }
  }
  return {
    runtime,
    start,
    actions,
    signals,
    answer(next: typeof decide) {
      decide = next
    }
  }
}

const toolRequest = (meta = true): AcpRequestPermissionRequest => ({
  sessionId: 's1',
  title: 'Bash',
  options: [
    { optionId: 'once', name: '허용', kind: 'allow_once' },
    { optionId: 'always', name: '세션 동안 허용', kind: 'allow_always' },
    { optionId: 'no', name: '거부', kind: 'reject_once' }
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
  ...(meta ? { _meta: { [PROVIDER]: providerRequest } } : {})
})

const planRequest: AcpRequestPermissionRequest = {
  sessionId: 's1',
  title: 'ExitPlanMode',
  options: [
    { optionId: 'ok', name: '승인', kind: 'allow_once' },
    { optionId: 'no', name: '거부', kind: 'reject_once' }
  ],
  subject: {
    type: 'tool_call',
    toolCall: {
      toolCallId: 'toolu_1',
      title: 'ExitPlanMode',
      name: 'ExitPlanMode',
      kind: 'switch_mode',
      status: 'pending',
      content: [{ type: 'content', content: { type: 'text', text: '# 계획\n1. 고친다' } }],
      rawInput: { plan: '# 계획\n1. 고친다' }
    }
  },
  _meta: { [PROVIDER]: providerRequest }
}

const questionRequest: AcpCreateElicitationRequest = {
  sessionId: 's1',
  mode: 'form',
  message: '어느 쪽?\n무엇을 켤까?',
  toolCallId: 'toolu_1',
  requestedSchema: {
    type: 'object',
    properties: {
      q0: {
        type: 'string',
        title: '방향',
        description: '어느 쪽?',
        oneOf: [
          { const: '왼쪽', title: '왼쪽', description: '왼쪽으로' },
          { const: '오른쪽', title: '오른쪽', description: '오른쪽으로' }
        ]
      },
      q0_other: { type: 'string' },
      q1: {
        type: 'array',
        title: '기능',
        description: '무엇을 켤까?',
        items: {
          anyOf: [
            { const: '검색', title: '검색', description: '찾기' },
            { const: '색인', title: '색인', description: '목록' }
          ]
        }
      },
      q1_other: { type: 'string' },
      response: { type: 'string' }
    }
  },
  _meta: { [PROVIDER]: providerRequest }
}

describe('0355 ST-01 처리기 client 의 사용자 응답 요청', () => {
  it('포트 어댑터는 승인 위임 대신 client 의 요청 메서드를 받고, 지금 길 어댑터는 승인 위임을 그대로 받는다', async () => {
    const port = fixture()
    const opened = await port.start()
    expect(opened.req.requestApproval).toBeUndefined()
    expect(typeof opened.client.requestPermission).toBe('function')
    expect(typeof opened.client.createElicitation).toBe('function')
    await opened.finish()
    const legacy = fixture({ acpPrompt: false })
    const old = await legacy.start()
    expect(typeof old.req.requestApproval).toBe('function')
    await old.finish()
  })

  it('도구 승인 — 요청을 지금 승인 동작으로 읽고, 해소를 같은 종류의 선택지와 resolution _meta 로 낸다', async () => {
    const f = fixture()
    const { client, finish } = await f.start()
    f.answer(async () => ({
      behavior: 'allow',
      updatedPermissions: [{ toolName: 'Bash', scope: 'session' }]
    }))
    expect(await client.requestPermission!(toolRequest())).toEqual({
      outcome: { outcome: 'selected', optionId: 'always' }
    })
    f.answer(async () => ({ behavior: 'allow' }))
    expect(await client.requestPermission!(toolRequest(false))).toEqual({
      outcome: { outcome: 'selected', optionId: 'once' }
    })
    f.answer(async () => ({ behavior: 'deny', message: '안 돼', interrupt: true }))
    expect(await client.requestPermission!(toolRequest())).toEqual({
      outcome: { outcome: 'selected', optionId: 'no' },
      _meta: { [RESOLUTION]: { message: '안 돼', interrupt: true } }
    })
    expect(f.actions).toEqual([
      { kind: 'tool_approval', toolName: 'Bash', input: { command: 'ls' }, providerRequest },
      { kind: 'tool_approval', toolName: 'Bash', input: { command: 'ls' } },
      { kind: 'tool_approval', toolName: 'Bash', input: { command: 'ls' }, providerRequest }
    ])
    await finish()
  })

  it('계획 검토 — switch_mode 도구 호출의 계획 글이 승인 동작의 계획이고, 수정 요청은 거부 + resolution _meta 다', async () => {
    const f = fixture()
    const { client, finish } = await f.start()
    const planFeedback = {
      comments: [{ id: 'c1', quote: '고친다', start: 7, end: 10, body: '어떻게?' }]
    }
    f.answer(async () => ({ behavior: 'deny', planFeedback }))
    expect(await client.requestPermission!(planRequest)).toEqual({
      outcome: { outcome: 'selected', optionId: 'no' },
      _meta: { [RESOLUTION]: { planFeedback } }
    })
    f.answer(async () => ({ behavior: 'allow' }))
    expect(await client.requestPermission!(planRequest)).toEqual({
      outcome: { outcome: 'selected', optionId: 'ok' }
    })
    expect(f.actions[0]).toEqual({
      kind: 'plan_review',
      request: { requestId: '', plan: '# 계획\n1. 고친다' },
      input: { plan: '# 계획\n1. 고친다' },
      providerRequest
    })
    await finish()
  })

  it('질문 — form 속성이 질문 목록이고, 답은 고른 값(q<i>) · 직접 입력(q<i>_other) · 자유 회신(response)으로 간다', async () => {
    const f = fixture()
    const { client, finish } = await f.start()
    f.answer(async () => ({
      behavior: 'allow',
      updatedInput: {
        answers: { '어느 쪽?': '오른쪽', '무엇을 켤까?': ['검색', '직접 쓴 것'] },
        response: '메모'
      }
    }))
    expect(await client.createElicitation!(questionRequest)).toEqual({
      action: 'accept',
      content: { q0: '오른쪽', q1: ['검색'], q1_other: '직접 쓴 것', response: '메모' }
    })
    f.answer(async () => ({ behavior: 'deny' }))
    expect(await client.createElicitation!(questionRequest)).toEqual({ action: 'decline' })
    expect(f.actions[0]).toEqual({
      kind: 'ask_question',
      request: {
        requestId: '',
        questions: [
          {
            header: '방향',
            question: '어느 쪽?',
            multiSelect: false,
            options: [
              { label: '왼쪽', description: '왼쪽으로' },
              { label: '오른쪽', description: '오른쪽으로' }
            ]
          },
          {
            header: '기능',
            question: '무엇을 켤까?',
            multiSelect: true,
            options: [
              { label: '검색', description: '찾기' },
              { label: '색인', description: '목록' }
            ]
          }
        ]
      },
      providerRequest
    })
    await finish()
  })

  it('요청이 취소되면($/cancel_request) 위임의 신호도 풀리고 cancelled · cancel 로 답한다', async () => {
    const f = fixture()
    const { client, finish } = await f.start()
    f.answer(
      (_action, signal) =>
        new Promise((resolve) =>
          signal?.addEventListener('abort', () => resolve({ behavior: 'deny' }), { once: true })
        )
    )
    const permission = new AbortController()
    const pending = client.requestPermission!(toolRequest(), permission.signal)
    await new Promise((resolve) => setTimeout(resolve, 0))
    permission.abort()
    expect(await pending).toEqual({ outcome: { outcome: 'cancelled' } })
    expect(f.signals[0]?.aborted).toBe(true)
    const question = new AbortController()
    const asking = client.createElicitation!(questionRequest, question.signal)
    await new Promise((resolve) => setTimeout(resolve, 0))
    question.abort()
    expect(await asking).toEqual({ action: 'cancel' })
    await finish()
  })

  it('이미 취소된 요청은 승인 위임에 닿지 않고 cancelled · cancel 이다', async () => {
    const f = fixture()
    const { client, finish } = await f.start()
    const gone = AbortSignal.abort()
    expect(await client.requestPermission!(toolRequest(), gone)).toEqual({
      outcome: { outcome: 'cancelled' }
    })
    expect(await client.createElicitation!(questionRequest, gone)).toEqual({ action: 'cancel' })
    expect(f.actions).toEqual([])
    await finish()
  })

  it('응답을 기다리는 동안 채널이 내려가면 해소와 무관하게 cancelled 다', async () => {
    const f = fixture()
    const { client, finish } = await f.start()
    let release: (resolution: ApprovalResolution) => void = () => undefined
    f.answer(() => new Promise((resolve) => (release = resolve)))
    const pending = client.requestPermission!(toolRequest())
    await new Promise((resolve) => setTimeout(resolve, 0))
    await finish()
    f.runtime.teardownChannel()
    release({ behavior: 'allow' })
    expect(await pending).toEqual({ outcome: { outcome: 'cancelled' } })
  })

  it('내려간 채널의 늦은 요청은 승인 위임에 닿지 않고 cancelled 다', async () => {
    const f = fixture()
    const { client, finish } = await f.start()
    await finish()
    f.runtime.teardownChannel()
    expect(await client.requestPermission!(toolRequest())).toEqual({
      outcome: { outcome: 'cancelled' }
    })
    expect(await client.createElicitation!(questionRequest)).toEqual({ action: 'cancel' })
    expect(f.actions).toEqual([])
  })
})
