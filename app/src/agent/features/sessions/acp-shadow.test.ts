import { describe, expect, it, vi, type Mock } from 'vitest'
import { createAcpShadow, type AcpShadowLog } from './acp-shadow'

function logSpy(): { log: AcpShadowLog; info: Mock<AcpShadowLog['info']> } {
  const info = vi.fn<AcpShadowLog['info']>()
  return { log: { info } as AcpShadowLog, info }
}

describe('그림자 기록기 — 갱신 종류마다 기록 필드', () => {
  it('state_update 는 상태와 idle 의 끝 이유를 기록한다', () => {
    const { log, info } = logSpy()
    const client = createAcpShadow('claude', log)
    client.update({ sessionId: 's1', update: { sessionUpdate: 'state_update', state: 'running' } })
    client.update({
      sessionId: 's1',
      update: { sessionUpdate: 'state_update', state: 'idle', stopReason: 'end_turn' }
    })
    expect(info).toHaveBeenNthCalledWith(1, 'acp.update', {
      provider: 'claude',
      sessionId: 's1',
      update: 'state_update',
      state: 'running'
    })
    expect(info).toHaveBeenNthCalledWith(2, 'acp.update', {
      provider: 'claude',
      sessionId: 's1',
      update: 'state_update',
      state: 'idle',
      stopReason: 'end_turn'
    })
  })

  it('user_message 는 messageId 와 출처 종류만 기록한다', () => {
    const { log, info } = logSpy()
    createAcpShadow('claude', log).update({
      sessionId: 's1',
      update: {
        sessionUpdate: 'user_message',
        messageId: 'm1',
        content: [{ type: 'text', text: '비밀 본문' }],
        _meta: { 'com.orcinus-orca/origin': { kind: 'hook', text: '출처 본문' } }
      } as never
    })
    const data = info.mock.calls[0]![1]!
    expect(data).toEqual({
      provider: 'claude',
      sessionId: 's1',
      update: 'user_message',
      messageId: 'm1',
      origin: 'hook'
    })
    expect(JSON.stringify(info.mock.calls)).not.toContain('비밀 본문')
    expect(JSON.stringify(info.mock.calls)).not.toContain('출처 본문')
  })

  it('끝 이유는 idle 에서만 기록하고, idle 이어도 끝 이유가 없으면 키를 만들지 않는다', () => {
    const { log, info } = logSpy()
    const client = createAcpShadow('opencode', log)
    client.update({
      sessionId: 's1',
      update: { sessionUpdate: 'state_update', state: 'running', stopReason: 'end_turn' } as never
    })
    client.update({ sessionId: 's1', update: { sessionUpdate: 'state_update', state: 'idle' } })
    expect(info.mock.calls[0]![1]).not.toHaveProperty('stopReason')
    expect(info.mock.calls[1]![1]).not.toHaveProperty('stopReason')
  })

  it('출처 값이 없거나 객체가 아니거나 kind 가 없으면 origin 을 기록하지 않고, 그래도 기록은 남는다', () => {
    const { log, info } = logSpy()
    const client = createAcpShadow('opencode', log)
    const userMessage = (meta: unknown): void =>
      client.update({
        sessionId: 's1',
        update: { sessionUpdate: 'user_message', messageId: 'm2', _meta: meta } as never
      })
    userMessage(undefined)
    userMessage({ 'com.orcinus-orca/origin': null })
    userMessage({ 'com.orcinus-orca/origin': 'hook' })
    userMessage({ 'com.orcinus-orca/origin': { text: '출처 없는 객체' } })
    expect(info).toHaveBeenCalledTimes(4)
    for (const [, data] of info.mock.calls) expect(data).not.toHaveProperty('origin')
  })

  it('로그가 던져도 update 는 던지지 않는다', () => {
    const log = {
      info: () => {
        throw new Error('기록 고장')
      }
    }
    const client = createAcpShadow('claude', log)
    expect(() =>
      client.update({
        sessionId: 's1',
        update: { sessionUpdate: 'state_update', state: 'running' }
      })
    ).not.toThrow()
  })
})
