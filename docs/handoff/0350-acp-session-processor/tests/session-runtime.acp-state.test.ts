// 0350 IT-01 · AR-01 — 세션 런타임이 채널에 싣는 ACP client 는 처리기의 상태 추적기다(보호 시험 ·
// 설계 턴 작성, 구현자 수정 불가).
//
// 어댑터가 낸 갱신은 처리기 상태를 바꾸고 주입한 client(그림자 기록기)에도 그대로 간다(0347 IT-03 승계).
// 내려간 채널이 늦게 낸 갱신은 처리기 상태를 바꾸지 않고 그림자로만 간다.

import { expect, it } from 'vitest'
import type { AcpUpdateSessionNotification } from '../../../shared/acp/v2'
import type { TurnRequest } from '../../adapters/common/turn'
import type { AcpClientPort } from '../../adapters/common/acp-port'
import type { LiveTurn, ProviderMessageBatch } from '../../../node/adapters/common/types'
import type { RuntimeSessionAdapter } from '../../../node/contracts/ports'
import { makeClassifiedError } from '../../../node/infra/errors'
import { SessionRuntime } from './session-runtime'

const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0))

const state = (value: 'idle' | 'running'): AcpUpdateSessionNotification => ({
  sessionId: 's1',
  update:
    value === 'idle'
      ? { sessionUpdate: 'state_update', state: 'idle' }
      : { sessionUpdate: 'state_update', state: 'running' }
})
const inserted: AcpUpdateSessionNotification = {
  sessionId: 's1',
  update: { sessionUpdate: 'user_message', messageId: 'm1' }
}

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
function fixture() {
  const clients: AcpClientPort[] = []
  const received: AcpUpdateSessionNotification[] = []
  const lives: Array<{ close: () => void }> = []
  const spawn = (): LiveTurn => {
    let closed = false
    let wake: (() => void) | null = null
    const queue: ProviderMessageBatch[] = []
    const live: LiveTurn = {
      eventBatches: (async function* () {
        while (!closed) {
          while (queue.length > 0) yield queue.shift()!
          await new Promise<void>((resolve) => {
            wake = resolve
          })
        }
      })(),
      close: () => {
        closed = true
        wake?.()
      },
      pushTurn: async () => ({ kind: 'accepted' }),
      setPermissionMode: async () => {},
      interrupt: async () => undefined,
      setModel: async () => {},
      stopTask: async () => {},
      backgroundTask: async () => false
    }
    lives.push(live)
    return live
  }
  const adapter = {
    id: 'opencode',
    complete: async () => '',
    sendMessage: (req: TurnRequest) => {
      clients.push(req.acpClient!)
      return spawn()
    },
    classifyError: (error: unknown) => makeClassifiedError('stream_error', String(error))
  } as RuntimeSessionAdapter
  const runtime = new SessionRuntime(adapter, 'persistent', {
    update: (notification) => received.push(notification)
  })
  const request: TurnRequest = {
    sessionId: 's1',
    text: 'hi',
    cwd: '/w',
    extensions: { skills: [] }
  }
  return { runtime, clients, received, request }
}

it('0350 IT-01 어댑터에 실린 client 의 갱신은 처리기 상태를 바꾸고, 주입한 client 에도 그대로 간다', async () => {
  const f = fixture()
  void (async () => {
    for await (const event of f.runtime.send(f.request)) void event
  })()
  await tick()
  expect(f.clients).toHaveLength(1)
  const [client] = f.clients
  client.update(state('running'))
  expect(f.runtime.channelBusy).toBe(true)
  expect(f.runtime.responding).toBe(true)
  client.update(inserted)
  expect(f.runtime.channelBusy).toBe(true)
  client.update(state('idle'))
  expect(f.runtime.channelBusy).toBe(false)
  expect(f.received).toEqual([state('running'), inserted, state('idle')])
  f.runtime.close()
})

it('0350 IT-01 내려간 채널의 늦은 갱신은 처리기 상태를 바꾸지 않고 주입한 client 로만 간다', async () => {
  const f = fixture()
  void (async () => {
    for await (const event of f.runtime.send(f.request)) void event
  })()
  await tick()
  const [client] = f.clients
  client.update(state('running'))
  expect(f.runtime.channelBusy).toBe(true)
  f.runtime.teardownChannel()
  expect(f.runtime.channelBusy).toBe(false)
  client.update(state('running'))
  expect(f.runtime.channelBusy).toBe(false)
  expect(f.received.at(-1)).toEqual(state('running'))
  f.runtime.close()
})
