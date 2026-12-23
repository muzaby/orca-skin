// 0350 IT-01 · AR-01 — 세션 런타임이 채널에 연결하는 ACP client 는 처리기의 상태 추적기다(보호 시험 ·
// 설계 턴 작성, 구현자 수정 불가).
//
// 어댑터가 낸 갱신은 처리기 상태를 바꾸고 그 턴의 이벤트로 간다(0347 IT-03 승계).
// 내려간 채널이 늦게 낸 갱신은 처리기 상태를 바꾸지 않는다.
// 0364(S-12): 흉내 채널은 옛 이벤트 묶음 없이 채널 실행(`run`)만 갖는다.
// 0366(S-12): 갱신은 SDK 연결로 닿는다 — 단언 전에 배달을 기다린다. 그림자 기록기가 없어 받은 것은 턴 이벤트로 본다.

import { expect, it } from 'vitest'
import type { AcpUpdateSessionNotification } from '../../../shared/acp/v2'
import { fakeAcpAgent, type FakeAcpAgent } from '../../adapters/common/acp-connection.testfixture'
import type { TurnRequest } from '../../adapters/common/turn'
import type { RuntimeSessionAdapter } from '../../../node/contracts/ports'
import { makeClassifiedError } from '../../../node/infra/errors'
import { SessionRuntime } from './session-runtime'

type Channel = ReturnType<RuntimeSessionAdapter['sendMessage']>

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
async function fixture() {
  const channels: FakeAcpAgent[] = []
  const received: { sessionId: string; update: unknown }[] = []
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
    id: 'opencode',
    complete: async () => '',
    sendMessage: spawn,
    classifyError: (error: unknown) => makeClassifiedError('stream_error', String(error))
  } as RuntimeSessionAdapter
  const runtime = new SessionRuntime(adapter, 'persistent')
  const request: TurnRequest = {
    sessionId: 's1',
    text: 'hi',
    cwd: '/w',
    extensions: { skills: [] }
  }
  void (async () => {
    for await (const { sessionId, acp } of runtime.send(request) as AsyncIterable<{
      sessionId: string
      acp: unknown
    }>)
      received.push({ sessionId, update: acp })
  })()
  await tick()
  expect(channels).toHaveLength(1)
  return { runtime, channel: channels[0]!, received }
}

it('0350 IT-01 연결한 client 가 받은 갱신은 처리기 상태를 바꾸고, 그 턴의 이벤트로 그대로 간다', async () => {
  const { runtime, channel, received } = await fixture()
  channel.client.update(state('running'))
  await channel.settled()
  expect(runtime.channelBusy).toBe(true)
  expect(runtime.responding).toBe(true)
  channel.client.update(inserted)
  await channel.settled()
  expect(runtime.channelBusy).toBe(true)
  channel.client.update(state('idle'))
  await channel.settled()
  expect(runtime.channelBusy).toBe(false)
  await tick()
  expect(received).toEqual([state('running'), inserted, state('idle')])
  runtime.close()
})

it('0350 IT-01 내려간 채널의 늦은 갱신은 처리기 상태를 바꾸지 않는다', async () => {
  const { runtime, channel, received } = await fixture()
  channel.client.update(state('running'))
  await channel.settled()
  expect(runtime.channelBusy).toBe(true)
  runtime.teardownChannel()
  expect(runtime.channelBusy).toBe(false)
  // 닫는 동안에도, 닫힌 뒤에도 새 채널 자리의 상태는 그대로다.
  channel.client.update(state('running'))
  await channel.settled()
  expect(runtime.channelBusy).toBe(false)
  await tick()
  const before = received.length
  channel.client.update(state('running'))
  await channel.settled()
  await tick()
  expect(runtime.channelBusy).toBe(false)
  expect(received).toHaveLength(before)
  runtime.close()
})
