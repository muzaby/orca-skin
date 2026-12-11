// 0347 IT-03 · AR-03 — 세션 런타임이 채널을 열 때 ACP client 를 싣는다(보호 시험 · 설계 턴 작성,
// 구현자 수정 불가). 그림자 단계라 창으로 가는 이벤트 열은 그대로이고, 어댑터가 낸 갱신은 런타임이
// 가진 client 로만 간다. client 를 주지 않으면 그림자 기록기가 실리고 갱신을 받아도 던지지 않는다.

import { expect, it } from 'vitest'
import type { AcpUpdateSessionNotification } from '../../../shared/acp/v2'
import type { NormalizedEvent } from '../../../shared/ipc'
import type { TurnRequest } from '../../adapters/common/turn'
import type { LiveTurn } from '../../../node/adapters/common/types'
import type { RuntimeSessionAdapter } from '../../../node/contracts/ports'
import { makeClassifiedError } from '../../../node/infra/errors'
import { SessionRuntime } from './session-runtime'

const EVENTS: NormalizedEvent[] = [
  { type: 'message.delta', sessionId: 's1', delta: { text: 'hi' } },
  { type: 'telemetry', sessionId: 's1' } as NormalizedEvent
]

function turnScoped(events: NormalizedEvent[]): LiveTurn {
  return {
    eventBatches: (async function* () {
      yield { sequence: 0, events }
    })(),
    close: () => undefined,
    setPermissionMode: async () => undefined,
    interrupt: async () => undefined,
    setModel: async () => undefined,
    stopTask: async () => undefined,
    backgroundTask: async () => false
  }
}

function adapter(onSend: (req: TurnRequest) => void): RuntimeSessionAdapter {
  return {
    id: 'claude',
    complete: async () => '',
    sendMessage: (req: TurnRequest) => {
      onSend(req)
      return turnScoped(EVENTS)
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

async function collect<T>(iterable: AsyncIterable<T>): Promise<T[]> {
  const out: T[] = []
  for await (const item of iterable) out.push(item)
  return out
}

const running: AcpUpdateSessionNotification = {
  sessionId: 's1',
  update: { sessionUpdate: 'state_update', state: 'running' }
}

it('0347 IT-03 spawn 요청에 런타임의 client 가 실리고, 어댑터 갱신은 그 client 로 가며 창 이벤트 열은 그대로다', async () => {
  const received: AcpUpdateSessionNotification[] = []
  let sent: TurnRequest | undefined
  const runtime = new SessionRuntime(
    adapter((req) => {
      sent = req
      req.acpClient?.update(running)
    }),
    'oneshot',
    { update: (notification) => received.push(notification) }
  )
  const out = await collect(runtime.send(request()))
  expect(sent?.acpClient).toBeDefined()
  expect(received).toEqual([running])
  expect(out).toEqual(EVENTS)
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
  expect(out).toEqual(EVENTS)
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
