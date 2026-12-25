// 처리기의 client 앱(ADR-030) — 메서드마다 ACP 요청 하나, 중단은 알림과 결과 요청 한 쌍, 닫기는 답을 받은 뒤에 끊는다.

import { describe, expect, it } from 'vitest'
import { agent, methods, PROTOCOL_VERSION } from '../../adapters/common/acp-sdk'
import { fakeAcpAgent } from '../../adapters/common/acp-connection.testfixture'
import { connectAcpChannel, type AcpChannelHandlers } from './acp-channel'

const none: AcpChannelHandlers = {
  update: () => undefined,
  requestPermission: async () => ({ outcome: { outcome: 'cancelled' } }),
  createElicitation: async () => ({ action: 'cancel' })
}

describe('connectAcpChannel', () => {
  it.each([
    [{ stillQueued: ['u1'] }, { stillQueued: ['u1'] }],
    [{ stillQueued: [] }, { stillQueued: [] }],
    [undefined, undefined]
  ])('중단의 결과 %j → %j', async (receipt, expected) => {
    const sessions: string[] = []
    const fake = fakeAcpAgent({
      cancel: async ({ sessionId }) => {
        sessions.push(sessionId)
        return receipt
      }
    })
    const channel = connectAcpChannel(fake.agent, none)
    await expect(channel.cancel('s1')).resolves.toEqual(expected)
    expect(sessions).toEqual(['s1'])
  })

  it('받지 못한 중단은 채널의 메시지로 거부한다', async () => {
    const fake = fakeAcpAgent({ cancel: () => Promise.reject(new Error('멈추지 못했다')) })
    const channel = connectAcpChannel(fake.agent, none)
    await expect(channel.cancel('s1')).rejects.toMatchObject({ code: -32603 })
  })

  it('닫기는 채널의 답을 기다린 뒤 연결을 끊고, 닫힌 채널을 다시 닫아도 풀린다', async () => {
    const order: string[] = []
    const answer = Promise.withResolvers<void>()
    const app = agent({ name: 'test' })
      .onRequest(methods.agent.initialize, () => ({
        protocolVersion: PROTOCOL_VERSION,
        info: { name: 'test', version: '1' },
        capabilities: {}
      }))
      .onRequest(methods.agent.session.close, async () => {
        order.push('요청')
        await answer.promise
        return {}
      })
      .onConnect((connection) => {
        connection.signal.addEventListener('abort', () => order.push('끊김'), { once: true })
      })
    const channel = connectAcpChannel(app, none)
    const closed = channel.close('s1').then(() => order.push('풀림'))
    await expect.poll(() => order).toEqual(['요청'])
    await new Promise((resolve) => setTimeout(resolve, 5))
    expect(order).toEqual(['요청'])
    answer.resolve()
    await closed
    await expect.poll(() => [...order].sort()).toEqual(['끊김', '요청', '풀림'])
    await expect(channel.close('s1')).resolves.toBeUndefined()
    await expect(channel.delivered()).resolves.toBeUndefined()
  })
})
