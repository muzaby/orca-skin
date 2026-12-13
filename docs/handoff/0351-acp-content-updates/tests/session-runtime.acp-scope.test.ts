// 0351 ST-01 · SD-01 — 처리기 상태는 채널 세션의 것이다(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
//
// `subagent_update` 로 소개된 하위 세션의 `state_update` 는 그 하위 세션의 상태라 응답 중 판단·끝난 구간을 바꾸지
// 않는다(ACP v2 subagents — 하위 세션은 자기 상태를 자기 sessionId 로 낸다). 내용 갱신·확장 갱신도 상태를 바꾸지 않고
// 주입한 client(그림자 기록기)에 그대로 간다. 내려간 채널의 늦은 확장 갱신은 그림자로만 간다.
// ΔV1(D-015): 확장 알림의 타입은 포트(`AcpClientPort`)에서 얻는다.

import { expect, it } from 'vitest'
import type { AcpUpdateSessionNotification } from '../../../shared/acp/v2'
import type { TurnRequest } from '../../adapters/common/turn'
import type { AcpClientPort } from '../../adapters/common/acp-port'
import type { LiveTurn, ProviderMessageBatch } from '../../../node/adapters/common/types'
import type { RuntimeSessionAdapter } from '../../../node/contracts/ports'
import { makeClassifiedError } from '../../../node/infra/errors'
import { SessionRuntime } from './session-runtime'

const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0))

const MAIN = 's1'
const CHILD = 'subagent:t9'
const running = (sessionId: string): AcpUpdateSessionNotification => ({
  sessionId,
  update: { sessionUpdate: 'state_update', state: 'running' }
})
const idle = (sessionId: string): AcpUpdateSessionNotification => ({
  sessionId,
  update: { sessionUpdate: 'state_update', state: 'idle', stopReason: 'end_turn' }
})
const announce: AcpUpdateSessionNotification = {
  sessionId: MAIN,
  update: { sessionUpdate: 'subagent_update', sessionId: CHILD, title: 'Explore' }
}
const chunk: AcpUpdateSessionNotification = {
  sessionId: CHILD,
  update: {
    sessionUpdate: 'agent_message_chunk',
    messageId: 'm',
    content: { type: 'text', text: 'x' }
  }
}
type ExtensionNote = Parameters<NonNullable<AcpClientPort['extension']>>[0]
const schedules: ExtensionNote = {
  sessionId: MAIN,
  update: { sessionUpdate: '_com.orcinus-orca/schedules', schedules: [] }
}

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
function fixture() {
  const clients: AcpClientPort[] = []
  const received: Array<AcpUpdateSessionNotification | ExtensionNote> = []
  const spawn = (): LiveTurn => {
    let closed = false
    let wake: (() => void) | null = null
    const queue: ProviderMessageBatch[] = []
    return {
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
  }
  const adapter = {
    id: 'claude',
    complete: async () => '',
    sendMessage: (req: TurnRequest) => {
      clients.push(req.acpClient!)
      return spawn()
    },
    classifyError: (error: unknown) => makeClassifiedError('stream_error', String(error))
  } as RuntimeSessionAdapter
  const runtime = new SessionRuntime(adapter, 'persistent', {
    update: (notification) => received.push(notification),
    extension: (notification) => received.push(notification)
  })
  const request: TurnRequest = {
    sessionId: MAIN,
    text: 'hi',
    cwd: '/w',
    extensions: { skills: [] }
  }
  return { runtime, clients, received, request }
}

async function opened(): Promise<ReturnType<typeof fixture> & { client: AcpClientPort }> {
  const f = fixture()
  void (async () => {
    for await (const event of f.runtime.send(f.request)) void event
  })()
  await tick()
  expect(f.clients).toHaveLength(1)
  return { ...f, client: f.clients[0]! }
}

it('0351 ST-01 소개된 하위 세션의 running 은 채널을 응답 중으로 만들지 않는다', async () => {
  const f = await opened()
  f.client.update(announce)
  f.client.update(running(CHILD))
  f.client.update(chunk)
  expect(f.runtime.channelBusy).toBe(false)
  f.client.update(running(MAIN))
  expect(f.runtime.channelBusy).toBe(true)
  f.runtime.close()
})

it('0351 ST-01 하위 세션의 idle 은 채널 세션의 구간을 끝내지 않고, 채널 세션의 idle 만 끝낸다', async () => {
  const f = await opened()
  f.client.update(running(MAIN))
  f.client.update(announce)
  f.client.update(running(CHILD))
  f.client.update(idle(CHILD))
  expect(f.runtime.channelBusy).toBe(true)
  f.client.update(idle(MAIN))
  expect(f.runtime.channelBusy).toBe(false)
  expect(f.received).toEqual([running(MAIN), announce, running(CHILD), idle(CHILD), idle(MAIN)])
  f.runtime.close()
})

it('0351 ST-01 소개 전에는 그 세션 id 를 하위 세션으로 보지 않는다 — 소개가 먼저 와야 한다', async () => {
  const f = await opened()
  f.client.update(running(CHILD))
  expect(f.runtime.channelBusy).toBe(true)
  f.runtime.close()
})

it('0351 ST-01 확장 갱신은 상태를 바꾸지 않고 주입한 client 에 가며, 내려간 채널의 것은 그림자로만 간다', async () => {
  const f = await opened()
  f.client.update(running(MAIN))
  f.client.extension?.(schedules)
  expect(f.runtime.channelBusy).toBe(true)
  expect(f.received.at(-1)).toEqual(schedules)
  f.runtime.teardownChannel()
  f.client.extension?.(schedules)
  expect(f.runtime.channelBusy).toBe(false)
  expect(f.received.filter((note) => note === schedules)).toHaveLength(2)
  f.runtime.close()
})
