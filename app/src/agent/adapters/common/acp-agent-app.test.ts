// 어댑터 채널의 agent 앱(ADR-030) — 연결로 받은 요청을 어댑터 함수로 옮기고, 거부를 ACP 오류로 바꾼다.

import { describe, expect, it, vi } from 'vitest'
import { makeClassifiedError } from '../../../node/infra/errors'
import type { AcpRequestPermissionRequest } from '../../../shared/acp/v2'
import { acpAgentApp, createAcpAgentOutput, type AcpAgentHandlers } from './acp-agent-app'
import {
  ACP_INVALID_PARAMS,
  ACP_METHOD_NOT_FOUND,
  ACP_PROMPT_UNSENT,
  ACP_REQUEST_CANCELLED,
  AcpPortError,
  acpPromptUnsentError
} from './acp-port'
import { OO_DELIVERED } from './acp-extensions'
import { client, methods, PROTOCOL_VERSION } from './acp-sdk'

const log = vi.hoisted(() => ({ error: vi.fn() }))
vi.mock('../../../node/infra/log/registry', () => ({ getLogger: () => ({ child: () => log }) }))

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
function open(handlers: Partial<AcpAgentHandlers> = {}, capabilities: object = {}) {
  const asked: string[] = []
  const output = createAcpAgentOutput()
  const app = acpAgentApp(output, {
    classifyError: (error) =>
      makeClassifiedError('stream_error', error instanceof Error ? error.message : '없음'),
    cancel: async () => undefined,
    close: () => undefined,
    ...handlers
  })
  const connect = (): ReturnType<ReturnType<typeof client>['connect']> => {
    const connection = client({ name: 'test' })
      .onRequest(methods.client.session.requestPermission, ({ params }) => {
        asked.push(params.title ?? '')
        return { outcome: { outcome: 'selected' as const, optionId: 'a' } }
      })
      .onRequest(methods.client.elicitation.create, () => {
        asked.push('form')
        return { action: 'cancel' as const }
      })
      .connect(app)
    void connection.agent.request(methods.agent.initialize, {
      protocolVersion: PROTOCOL_VERSION,
      info: { name: 'test', version: '1' },
      capabilities
    })
    return connection
  }
  return { asked, output, connect }
}
const permission = (title: string): AcpRequestPermissionRequest => ({
  sessionId: 's1',
  title,
  subject: { type: 'tool_call', toolCall: { toolCallId: title } },
  options: [{ optionId: 'a', name: '허락', kind: 'allow_once' }]
})
const prompt = { sessionId: 's1', prompt: [{ type: 'text' as const, text: 'x' }] }

describe('acpAgentApp — 거부', () => {
  it.each([
    ['_com.orcinus-orca/tool_call/background', undefined],
    ['_com.orcinus-orca/tool_call/background', { toolCallId: 't1' }],
    ['_com.orcinus-orca/tool_call/background', { sessionId: 's1' }],
    ['_com.orcinus-orca/session/cancel_result', undefined],
    ['_com.orcinus-orca/session/cancel_result', { sessionId: 1 }]
  ])('모양이 틀린 확장 요청 %s %j 는 잘못된 인자다', async (method, params) => {
    const backgroundToolCall = vi.fn(async () => ({ backgrounded: true }))
    const { agent } = open({ backgroundToolCall }).connect()
    await expect(agent.request(method, params)).rejects.toMatchObject({ code: ACP_INVALID_PARAMS })
    expect(backgroundToolCall).not.toHaveBeenCalled()
  })

  it.each([
    [new Error('SDK 거부'), 'SDK 거부'],
    ['문자열 거부', '문자열 거부']
  ])('하네스 오류 %s 의 메시지로 답한다', async (reason, message) => {
    const { agent } = open({ cancelTerminal: () => Promise.reject(reason) }).connect()
    await expect(
      agent.request(methods.agent.terminal.cancel, { sessionId: 's1', terminalId: 't' })
    ).rejects.toMatchObject({ message })
  })

  it('넘기지 않은 거부 — 원 오류를 기록하고 그 분류를 싣는다', async () => {
    log.error.mockClear()
    const cause = new Error('원 오류')
    const { agent } = open({
      prompt: () => Promise.reject(acpPromptUnsentError('failed', -32603, '넘기지 못했다', cause))
    }).connect()
    await expect(agent.request(methods.agent.session.prompt, prompt)).rejects.toMatchObject({
      data: {
        [ACP_PROMPT_UNSENT]: 'failed',
        'com.orcinus-orca/error': makeClassifiedError('stream_error', '원 오류')
      }
    })
    expect(log.error.mock.calls).toEqual([['acp.prompt.unsent', cause, { unsent: 'failed' }]])
  })

  it('원 오류가 없는 거부는 거부 자신을 분류하고 기록하지 않는다', async () => {
    log.error.mockClear()
    const { agent } = open({
      prompt: () => Promise.reject(acpPromptUnsentError('retry', ACP_REQUEST_CANCELLED, '취소'))
    }).connect()
    await expect(agent.request(methods.agent.session.prompt, prompt)).rejects.toMatchObject({
      data: { 'com.orcinus-orca/error': makeClassifiedError('stream_error', '취소') }
    })
    expect(log.error).not.toHaveBeenCalled()
  })

  it('넘긴 뒤의 거부는 그대로다 — 분류도 기록도 없다', async () => {
    log.error.mockClear()
    const { agent } = open({
      prompt: () => Promise.reject(new AcpPortError({ code: -32603, message: '닫힘' }))
    }).connect()
    const rejection = await agent
      .request(methods.agent.session.prompt, prompt)
      .catch((error: unknown) => error)
    expect(rejection).toMatchObject({ code: -32603, message: '닫힘' })
    expect((rejection as { data?: unknown }).data).toBeUndefined()
    expect(log.error).not.toHaveBeenCalled()
  })
})

describe('acpAgentApp — 기다렸다 답하기', () => {
  it.each([
    ['close', methods.agent.session.close, { sessionId: 's1' }],
    ['delivered', OO_DELIVERED, {}]
  ])('%s — 어댑터가 돌려준 약속이 끝난 뒤에 답한다', async (handler, method, params) => {
    const done = Promise.withResolvers<void>()
    const { agent } = open({ [handler]: () => done.promise }).connect()
    const order: string[] = []
    const answer = agent.request(method, params).then(() => order.push('답'))
    // 같은 연결의 다른 요청은 먼저 답한다
    await agent.request('_com.orcinus-orca/session/cancel_result', { sessionId: 's1' })
    order.push('어댑터')
    done.resolve()
    await answer
    expect(order).toEqual(['어댑터', '답'])
  })

  it('delivered 를 두지 않은 어댑터는 바로 답한다', async () => {
    const { agent } = open().connect()
    expect(await agent.request(OO_DELIVERED, {})).toEqual({})
  })
})

describe('createAcpAgentOutput — 묻기', () => {
  it('연결되기 전에 낸 요청은 연결 뒤에 묻고, 그 사이 취소된 요청은 묻지 않는다', async () => {
    const h = open()
    const cancelled = new AbortController()
    const answers = Promise.allSettled([
      h.output.requestPermission(permission('첫째')),
      h.output.requestPermission(permission('둘째'), cancelled.signal)
    ])
    cancelled.abort()
    h.connect()
    expect(await answers).toMatchObject([
      { status: 'fulfilled', value: { outcome: { optionId: 'a' } } },
      { status: 'rejected', reason: { code: ACP_REQUEST_CANCELLED } }
    ])
    expect(h.asked).toEqual(['첫째'])
  })

  it.each([
    [{}, []],
    [{ elicitation: { form: {} } }, ['form']]
  ])('질문은 form 을 알린 client 에만 묻는다 — %j', async (capabilities, asked) => {
    const h = open({}, capabilities)
    h.connect()
    const answer = h.output.createElicitation({
      sessionId: 's1',
      mode: 'form',
      message: '질문',
      requestedSchema: { type: 'object', properties: {} }
    })
    if (asked.length > 0) await expect(answer).resolves.toEqual({ action: 'cancel' })
    else await expect(answer).rejects.toMatchObject({ code: ACP_METHOD_NOT_FOUND })
    expect(h.asked).toEqual(asked)
  })

  it('초기화 전에 닫힌 연결 — 모아 둔 것을 조용히 버린다', async () => {
    const h = open()
    h.output.update({
      sessionId: 's1',
      update: { sessionUpdate: 'state_update', state: 'running' }
    })
    h.connect().close()
    await new Promise((resolve) => setTimeout(resolve, 5))
    expect(h.asked).toEqual([])
  })
})
