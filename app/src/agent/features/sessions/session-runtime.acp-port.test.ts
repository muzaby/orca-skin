// 0347 IT-03 · AR-03 — 세션 런타임이 채널을 열 때 ACP client 를 싣는다(보호 시험 · 설계 턴 작성,
// 구현자 수정 불가). 어댑터가 낸 갱신은 런타임이 가진 client 로만 가고, 처리기 이벤트 열은 그 갱신에서 만든다
// (0364 S-12 — 그림자 단계의 옛 이벤트 열을 갱신으로 바꿨다). client 를 주지 않으면 그림자 기록기가 실리고 갱신을
// 받아도 던지지 않는다.

import { expect, it } from 'vitest'
import type { AcpUpdateSessionNotification } from '../../../shared/acp/v2'
import type { TurnRequest } from '../../adapters/common/turn'
import type { RuntimeSessionAdapter } from '../../../node/contracts/ports'
import { makeClassifiedError } from '../../../node/infra/errors'
import { SessionRuntime } from './session-runtime'

type Channel = ReturnType<RuntimeSessionAdapter['sendMessage']>

const running: AcpUpdateSessionNotification = {
  sessionId: 's1',
  update: { sessionUpdate: 'state_update', state: 'running' }
}
const UPDATES: AcpUpdateSessionNotification[] = [
  running,
  {
    sessionId: 's1',
    update: {
      sessionUpdate: 'agent_message_chunk',
      messageId: 'a1',
      content: { type: 'text', text: 'hi' }
    }
  },
  {
    sessionId: 's1',
    update: { sessionUpdate: 'state_update', state: 'idle', stopReason: 'end_turn' }
  }
]

function turnScoped(req: TurnRequest): Channel {
  return {
    run: async () => {
      for (const notification of UPDATES) req.acpClient?.update(notification)
      return { unbound: [] }
    },
    close: () => undefined,
    setPermissionMode: async () => undefined,
    interrupt: async () => undefined,
    setModel: async () => undefined,
    stopTask: async () => undefined,
    backgroundTask: async () => false
  } as unknown as Channel
}

function adapter(onSend: (req: TurnRequest) => void): RuntimeSessionAdapter {
  return {
    id: 'claude',
    complete: async () => '',
    sendMessage: (req: TurnRequest) => {
      onSend(req)
      return turnScoped(req)
    },
    classifyError: (err: unknown) => makeClassifiedError('stream_error', String(err))
  } as RuntimeSessionAdapter
}

const request = (): TurnRequest => ({
  sessionId: 's1',
  text: 'hi',
  cwd: '/w',
  extensions: { skills: [] }
})

async function collect(iterable: AsyncIterable<unknown>): Promise<unknown[]> {
  const out: unknown[] = []
  for await (const item of iterable) out.push(item)
  return out
}

/** 처리기 이벤트가 싣는 원 갱신. */
const sourced = UPDATES.map(({ sessionId, update }) =>
  expect.objectContaining({ sessionId, acp: update })
)

it('0347 IT-03 spawn 요청에 런타임의 client 가 실리고, 어댑터 갱신은 그 client 로 가며 처리기 이벤트는 그 갱신이다', async () => {
  const received: AcpUpdateSessionNotification[] = []
  let sent: TurnRequest | undefined
  const runtime = new SessionRuntime(
    adapter((req) => {
      sent = req
    }),
    'oneshot',
    { update: (notification) => received.push(notification) }
  )
  const out = await collect(runtime.send(request()))
  expect(sent?.acpClient).toBeDefined()
  expect(received).toEqual(UPDATES)
  expect(out).toEqual(sourced)
})

it('0347 IT-03 client 를 주지 않으면 그림자 기록기가 실리고, 어떤 갱신을 받아도 던지지 않는다', async () => {
  let sent: TurnRequest | undefined
  const runtime = new SessionRuntime(
    adapter((req) => {
      sent = req
    }),
    'oneshot'
  )
  const out = await collect(runtime.send(request()))
  expect(out).toEqual(sourced)
  const client = sent?.acpClient
  expect(client).toBeDefined()
  expect(() => {
    client!.update(running)
    client!.update({
      sessionId: 's1',
      update: {
        sessionUpdate: 'user_message',
        messageId: 'm1',
        content: [{ type: 'text', text: 'secret prompt' }],
        _meta: { 'com.orcinus-orca/origin': { kind: 'scheduled' } }
      }
    })
    client!.update({
      sessionId: 's1',
      update: { sessionUpdate: 'state_update', state: 'idle', stopReason: 'end_turn' }
    })
  }).not.toThrow()
})
