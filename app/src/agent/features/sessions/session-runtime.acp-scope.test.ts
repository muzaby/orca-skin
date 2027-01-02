// 0351 ST-01 · SD-01 — 처리기 상태는 채널 세션의 것이다(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
//
// `subagent_update` 로 소개된 하위 세션의 `state_update` 는 그 하위 세션의 상태라 응답 중 판단·끝난 구간을 바꾸지
// 않는다(ACP v2 subagents — 하위 세션은 자기 상태를 자기 sessionId 로 낸다). 내용 갱신·확장 갱신도 상태를 바꾸지 않고
// 처리기에 그대로 간다. 내려간 채널의 늦은 확장 갱신은 아무것도 바꾸지 않는다.
// 0364(S-12): 흉내 채널은 옛 이벤트 묶음 없이 채널 실행(`run`)만 갖는다.
// 0366(S-12): 갱신은 SDK 연결로 닿는다 — 단언 전에 배달을 기다린다. 그림자 기록기가 없어 내용 갱신은 턴 이벤트로, 확장
// 갱신은 예약 위임으로 받은 것을 본다.

import { expect, it } from 'vitest'
import type { AcpUpdateSessionNotification } from '../../../shared/acp/v2'
import { fakeAcpAgent, type FakeAcpAgent } from '../../adapters/common/acp-connection.testfixture'
import type { OoAcpExtensionNotification } from '../../adapters/common/acp-extensions'
import type { TurnRequest } from '../../adapters/common/turn'
import type { RuntimeSessionAdapter } from '../../../node/contracts/ports'
import { makeClassifiedError } from '../../../node/infra/errors'
import { SessionRuntime } from './session-runtime'

type Channel = ReturnType<RuntimeSessionAdapter['sendMessage']>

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
const schedules: OoAcpExtensionNotification = {
  sessionId: MAIN,
  update: { sessionUpdate: '_com.orcinus-orca/schedules', schedules: [] }
}

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
function fixture() {
  const channels: FakeAcpAgent[] = []
  const received: { sessionId: string; update: unknown }[] = []
  const scheduled: string[] = []
  const spawn = (): Channel => {
    let finish!: () => void
    const closed = new Promise<void>((resolve) => {
      finish = resolve
    })
    const channel = fakeAcpAgent()
    channels.push(channel)
    return {
      agent: channel.agent,
      run: async () => {
        await closed
        return { unbound: [] }
      },
      close: () => finish(),
      pushTurn: async () => ({ kind: 'accepted' }),
      setPermissionMode: async () => {},
      setModel: async () => {},
      stopTask: async () => {},
      backgroundTask: async () => false
    } as unknown as Channel
  }
  const adapter = {
    id: 'claude',
    complete: async () => '',
    sendMessage: spawn,
    classifyError: (error: unknown) => makeClassifiedError('stream_error', String(error))
  } as RuntimeSessionAdapter
  const runtime = new SessionRuntime(adapter, 'persistent')
  const request: TurnRequest = {
    sessionId: MAIN,
    text: 'hi',
    cwd: '/w',
    extensions: { skills: [] },
    onSessionSchedules: (sessionId) => {
      scheduled.push(sessionId)
    }
  }
  return { runtime, channels, received, scheduled, request }
}

async function opened(): Promise<
  ReturnType<typeof fixture> & {
    /** 갱신을 차례로 내고 처리기에 닿기를 기다린다. */
    emit(...notes: (AcpUpdateSessionNotification | OoAcpExtensionNotification)[]): Promise<void>
  }
> {
  const f = fixture()
  void (async () => {
    for await (const { sessionId, acp } of f.runtime.send(f.request) as AsyncIterable<{
      sessionId: string
      acp: unknown
    }>)
      f.received.push({ sessionId, update: acp })
  })()
  await tick()
  expect(f.channels).toHaveLength(1)
  const channel = f.channels[0]!
  return {
    ...f,
    emit: async (...notes) => {
      for (const note of notes) channel.client.update(note as AcpUpdateSessionNotification)
      await channel.settled()
    }
  }
}

it('0351 ST-01 소개된 하위 세션의 running 은 채널을 응답 중으로 만들지 않는다', async () => {
  const f = await opened()
  await f.emit(announce, running(CHILD), chunk)
  expect(f.runtime.channelBusy).toBe(false)
  await f.emit(running(MAIN))
  expect(f.runtime.channelBusy).toBe(true)
  f.runtime.close()
})

it('0351 ST-01 하위 세션의 idle 은 채널 세션의 구간을 끝내지 않고, 채널 세션의 idle 만 끝낸다', async () => {
  const f = await opened()
  await f.emit(running(MAIN), announce, running(CHILD), idle(CHILD))
  expect(f.runtime.channelBusy).toBe(true)
  await f.emit(idle(MAIN))
  expect(f.runtime.channelBusy).toBe(false)
  await tick()
  expect(f.received).toEqual([running(MAIN), announce, running(CHILD), idle(CHILD), idle(MAIN)])
  f.runtime.close()
})

it('0351 ST-01 소개 전에는 그 세션 id 를 하위 세션으로 보지 않는다 — 소개가 먼저 와야 한다', async () => {
  const f = await opened()
  await f.emit(running(CHILD))
  expect(f.runtime.channelBusy).toBe(true)
  f.runtime.close()
})

it('0351 ST-01 확장 갱신은 상태를 바꾸지 않고 처리기에 가며, 내려간 채널의 것은 아무것도 바꾸지 않는다', async () => {
  const f = await opened()
  await f.emit(running(MAIN), schedules)
  expect(f.runtime.channelBusy).toBe(true)
  expect(f.scheduled).toEqual([MAIN])
  f.runtime.teardownChannel()
  await tick()
  const before = f.scheduled.length
  await f.emit(schedules)
  await tick()
  expect(f.runtime.channelBusy).toBe(false)
  expect(f.scheduled).toHaveLength(before)
  f.runtime.close()
})
