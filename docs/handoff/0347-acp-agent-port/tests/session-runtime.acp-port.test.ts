// 0347 IT-03 · AR-03 — 세션 런타임이 채널을 열 때 ACP client 를 연결한다(보호 시험 · 설계 턴 작성,
// 구현자 수정 불가). 어댑터가 낸 갱신은 그 연결로만 가고, 처리기 이벤트 열은 그 갱신에서 만든다
// (0364 S-12 — 그림자 단계의 옛 이벤트 열을 갱신으로 바꿨다). 끝난 채널이 늦게 낸 갱신은 던지지 않고 버려진다.
// 0366(S-12): client 는 요청에 실리지 않고 채널의 agent 앱(`LiveTurn.agent`)에 연결된다 — 그림자 기록기는 없다.

import { expect, it } from 'vitest'
import type { AcpUpdateSessionNotification } from '../../../shared/acp/v2'
import { fakeAcpAgent, type FakeAcpAgent } from '../../adapters/common/acp-connection.testfixture'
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

function turnScoped(fake: FakeAcpAgent): Channel {
  return {
    agent: fake.agent,
    run: async () => {
      for (const notification of UPDATES) fake.client.update(notification)
      return { unbound: [] }
    },
    close: () => undefined,
    setPermissionMode: async () => undefined,
    setModel: async () => undefined,
    stopTask: async () => undefined,
    backgroundTask: async () => false
  } as unknown as Channel
}

function adapter(fake: FakeAcpAgent): RuntimeSessionAdapter {
  return {
    id: 'claude',
    complete: async () => '',
    sendMessage: () => turnScoped(fake),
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

it('0347 IT-03 런타임이 채널의 agent 에 연결하고, 어댑터 갱신은 그 연결로 와 처리기 이벤트가 된다', async () => {
  const fake = fakeAcpAgent()
  const runtime = new SessionRuntime(adapter(fake), 'oneshot')
  const out = await collect(runtime.send(request()))
  expect(out).toEqual(sourced)
})

it('0347 IT-03 끝난 채널이 늦게 낸 갱신은 던지지 않고 버려진다', async () => {
  const fake = fakeAcpAgent()
  const runtime = new SessionRuntime(adapter(fake), 'oneshot')
  const out = await collect(runtime.send(request()))
  expect(out).toEqual(sourced)
  const { client } = fake
  expect(() => {
    client.update(running)
    client.update({
      sessionId: 's1',
      update: {
        sessionUpdate: 'user_message',
        messageId: 'm1',
        content: [{ type: 'text', text: 'secret prompt' }],
        _meta: { 'com.orcinus-orca/origin': { kind: 'scheduled' } }
      }
    })
    client.update({
      sessionId: 's1',
      update: { sessionUpdate: 'state_update', state: 'idle', stopReason: 'end_turn' }
    })
  }).not.toThrow()
  await fake.settled()
  expect(runtime.channelBusy).toBe(false)
  expect(runtime.hasUnframedBacklog).toBe(false)
})
