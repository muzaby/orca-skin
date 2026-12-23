// 0366 IT-01 · AR-01 — 어댑터가 낸 값은 SDK 연결을 건너도 그대로다(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
//
// SDK 는 모르는 칸을 지우고 형식이 틀린 갱신을 콘솔에만 적고 버린다 — 조용히 사라진다. 그래서 어댑터 시험의 공용 client
// (`connectAcp`)는 채널이 낸 원문과 받은 값을 늘 대조한다. Claude · OpenCode · 개발용 흉내의 채널 시험이 모두 그 client 를
// 쓰므로, 그 시험이 지나가는 갱신은 전부 대조된다. 여기서는 그 대조가 네 가지 손실을 잡는지 본다.

import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AcpRequestPermissionRequest, AcpSessionUpdate } from '../../../shared/acp/v2'
import { makeClassifiedError } from '../../../node/infra/errors'
import { connectAcp, fakeAcpAgent } from './acp-connection.testfixture'

afterEach(() => vi.restoreAllMocks())

const known: object[] = [
  {
    sessionUpdate: 'tool_call_update',
    toolCallId: 't1',
    status: 'in_progress',
    name: 'Bash',
    rawInput: { command: 'ls', nested: { list: [1, null, '가'] } },
    _meta: { 'com.orcinus-orca/providerRequest': { protocol: 'claude', requestId: 'r1' } }
  },
  {
    sessionUpdate: 'state_update',
    state: 'idle',
    stopReason: 'error',
    error: { code: -32603, message: '실패' },
    _meta: { 'com.orcinus-orca/error': makeClassifiedError('stream_error', '실패') }
  },
  {
    sessionUpdate: '_com.orcinus-orca/schedules',
    schedules: [{ id: 'cron-1', schedule: '0 9 * * *', recurring: true, prompt: '예약' }]
  }
]

/** 갱신을 낸 채널을 client 에 잇고, 그때까지 낸 것을 대조한다. */
async function cross(updates: readonly object[]): Promise<object[]> {
  const received: object[] = []
  const fake = fakeAcpAgent()
  const live = connectAcp(
    {
      agent: fake.agent,
      run: async () => {
        for (const update of updates)
          fake.client.update({ sessionId: 's1', update: update as AcpSessionUpdate })
        return { unbound: [] }
      },
      close: () => undefined,
      setPermissionMode: async () => undefined,
      setModel: async () => undefined,
      stopTask: async () => undefined,
      backgroundTask: async () => false
    },
    {
      update: ({ update }) => void received.push(update),
      extension: ({ update }) => void received.push(update),
      requestPermission: async () => ({ outcome: { outcome: 'cancelled' } })
    }
  )
  await live.run()
  await fake.client.requestPermission({
    sessionId: 's1',
    title: 'Write',
    options: [{ optionId: 'allow_once', name: '허용', kind: 'allow_once' }]
  } as AcpRequestPermissionRequest)
  await live.acp.settled()
  return received
}

describe('0366 IT-01 연결을 건너는 값', () => {
  it('표준 갱신 · 확장 사실 · 확장 갱신 · 요청은 낸 값 그대로 낸 차례로 닿는다', async () => {
    expect(await cross(known)).toEqual(known)
  })

  it.each<[string, object]>([
    ['SDK 가 모르는 칸을 지운 갱신', { sessionUpdate: 'state_update', state: 'running', extra: 1 }],
    ['형식이 틀려 버려진 갱신', { sessionUpdate: 'usage_update', used: -1, size: 10 }],
    [
      'JSON 이 아닌 값을 실은 갱신',
      {
        sessionUpdate: 'state_update',
        state: 'running',
        _meta: { 'com.orcinus-orca/error': new Error('원 오류') }
      }
    ]
  ])('%s — 대조가 잡는다', async (_, update) => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    await expect(cross([known[0], update, known[2]])).rejects.toThrow()
  })
})
