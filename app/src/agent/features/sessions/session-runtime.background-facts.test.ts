// 0363 ST-01 · SD-01 — 처리기는 ACP 확장으로 받은 백그라운드 사실 · 원본 기록을 지금 길과 같은 수명으로 넘긴다(보호 시험 ·
// 설계 턴 작성, 구현자 수정 불가).
//
// - 현재 채널이 낸 확장 알림 `_com.orcinus-orca/background_fact`(몸통 `fact`) · `_com.orcinus-orca/provider_message`(몸통
//   `record`)의 값은 받은 차례 그대로 턴 요청의 관찰자(`onProviderEvent`)에 간다 — 턴 중이든 턴이 끝나 쉬는 동안이든.
// - 채널이 내려가면 마지막 비재생 수신(사실 · 원본 기록)의 세대 · 차례 + 1 · 세션으로 연결 종료 사실(uuid
//   `host:retire:<세대>`)을 낸다 — 재생 수신은 원천을 옮기지 않는다.
// - 내려간 채널의 늦은 확장 알림은 관찰자에 가지 않고 그림자 client 로만 간다.
// - 관찰자가 던지면 처리기는 그 채널을 내리고, 원문 없이 'Provider event observation failed' 로 알린다.
//
// 0364(S-12): 흉내 채널은 응답의 끝을 옛 이벤트 묶음 대신 ACP `state_update` 로 알린다.

import { describe, expect, it, vi } from 'vitest'
import type { TurnRequest } from '../../adapters/common/turn'
import type { AcpClientPort } from '../../adapters/common/acp-port'
import type { RuntimeSessionAdapter } from '../../../node/contracts/ports'
import { makeClassifiedError } from '../../../node/infra/errors'
import { getLogger } from '../../../node/infra/log/registry'
import { SessionRuntime } from './session-runtime'

type Channel = ReturnType<RuntimeSessionAdapter['sendMessage']>

const FACT = '_com.orcinus-orca/background_fact'
const RECORD = '_com.orcinus-orca/provider_message'

type Entry = Record<string, unknown> & { type: string; sessionId: string }

const source = (sequence: number, replay = false): Record<string, unknown> => ({
  generation: 'g1',
  sequence,
  receivedAt: 1000 + sequence,
  replay,
  uuid: `m-${sequence}${replay ? '-replay' : ''}`
})
const snapshot = (sequence: number): Entry => ({
  type: 'background.snapshot',
  sessionId: 's1',
  source: source(sequence),
  tasks: [{ taskId: 'b1', taskType: 'local_bash' }]
})
const record = (sequence: number, raw: unknown): Entry => ({
  type: 'provider.message',
  sessionId: 's1',
  source: source(sequence),
  raw
})
const task = (sequence: number, replay = false): Entry => ({
  type: 'background.task',
  sessionId: 's1',
  source: source(sequence, replay),
  taskId: 'b1',
  phase: 'notification',
  patch: { status: 'completed' }
})

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
function fixture() {
  let client: AcpClientPort | undefined
  let finish!: () => void
  const closed = new Promise<void>((resolve) => {
    finish = resolve
  })
  const close = vi.fn(() => finish())
  const live = {
    run: async () => {
      await closed
      return { unbound: [] }
    },
    close,
    providerGeneration: 'g1',
    pushTurn: async () => ({ kind: 'accepted' }),
    setPermissionMode: async () => {},
    interrupt: async () => undefined,
    setModel: async () => {},
    stopTask: async () => {},
    backgroundTask: async () => false
  } as unknown as Channel
  const adapter: RuntimeSessionAdapter = {
    id: 'claude',
    complete: async () => '',
    sendMessage: (req) => {
      client = req.acpClient as AcpClientPort
      return live
    },
    classifyError: (error) =>
      makeClassifiedError('stream_error', String(error), { retryable: true })
  }
  const shadow = { update: vi.fn(), extension: vi.fn() }
  const runtime = new SessionRuntime(adapter, 'persistent', shadow)
  const request = (observe: (entry: Entry) => void): TurnRequest => ({
    sessionId: 's1',
    text: 'hi',
    cwd: '/w',
    extensions: { skills: [] },
    onProviderEvent: observe as never
  })
  return {
    runtime,
    close,
    shadow,
    request,
    client: () => client!,
    fact: (fact: Entry, via = client!) =>
      via.extension!({ sessionId: fact.sessionId, update: { sessionUpdate: FACT, fact } as never }),
    record: (entry: Entry, via = client!) =>
      via.extension!({
        sessionId: entry.sessionId,
        update: { sessionUpdate: RECORD, record: entry } as never
      }),
    end: () => {
      client!.update({
        sessionId: 's1',
        update: { sessionUpdate: 'state_update', state: 'running' }
      })
      client!.update({
        sessionId: 's1',
        update: { sessionUpdate: 'state_update', state: 'idle', stopReason: 'end_turn' }
      })
    }
  }
}

const tick = async (): Promise<void> => {
  for (let i = 0; i < 5; i++) await new Promise((resolve) => setTimeout(resolve, 0))
}

async function collect<T>(iterable: AsyncIterable<T>): Promise<T[]> {
  const out: T[] = []
  for await (const item of iterable) out.push(item)
  return out
}

describe('0363 ST-01 처리기의 백그라운드 사실 수명', () => {
  it('현재 채널의 사실 · 원본 기록은 받은 차례로 관찰자에 가고, 채널이 내려가면 마지막 비재생 원천으로 연결 종료를 낸다', async () => {
    const f = fixture()
    const seen: Entry[] = []
    const running = collect(f.runtime.send(f.request((entry) => seen.push(entry))))
    await tick()
    f.fact(snapshot(0))
    f.record(record(1, { type: 'system', subtype: 'background_tasks_changed' }))
    f.fact(task(7, true))
    f.end()
    await running
    // 턴이 끝나 쉬는 동안 온 사실도 같은 관찰자에 간다.
    f.fact(task(2))
    await tick()
    expect(seen).toEqual([
      snapshot(0),
      record(1, { type: 'system', subtype: 'background_tasks_changed' }),
      task(7, true),
      task(2)
    ])

    const old = f.client()
    f.runtime.close()
    expect(f.close).toHaveBeenCalledTimes(1)
    expect(seen.slice(4)).toEqual([
      {
        type: 'background.connection',
        sessionId: 's1',
        source: {
          generation: 'g1',
          sequence: 3,
          receivedAt: expect.any(Number),
          replay: false,
          uuid: 'host:retire:g1'
        },
        state: 'terminated'
      }
    ])

    // 내려간 채널의 늦은 알림은 관찰자에 가지 않고 그림자로만 간다.
    const late = task(4)
    f.fact(late, old)
    await tick()
    expect(seen).toHaveLength(5)
    expect(f.shadow.extension).toHaveBeenLastCalledWith({
      sessionId: 's1',
      update: { sessionUpdate: FACT, fact: late }
    })
  })

  it('원본 기록도 원천을 옮긴다 — 마지막 수신이 원본이면 그 차례 + 1 로 종료를 낸다', async () => {
    const f = fixture()
    const seen: Entry[] = []
    const running = collect(f.runtime.send(f.request((entry) => seen.push(entry))))
    await tick()
    f.fact(snapshot(0))
    f.record(record(5, { type: 'result' }))
    f.end()
    await running
    f.runtime.close()
    expect(seen.at(-1)).toMatchObject({
      type: 'background.connection',
      sessionId: 's1',
      source: { generation: 'g1', sequence: 6, replay: false, uuid: 'host:retire:g1' },
      state: 'terminated'
    })
  })

  it('관찰자가 던지면 그 채널을 내리고 원문 없이 알린다', async () => {
    const warning = vi.spyOn(getLogger().child('engine'), 'warn')
    const f = fixture()
    const running = collect(
      f.runtime.send(
        f.request(() => {
          throw new Error('raw private payload')
        })
      )
    )
    await tick()
    f.end()
    await running
    f.record(record(0, { private: true }))
    await tick()
    expect(f.close).toHaveBeenCalledTimes(1)
    expect(f.runtime.channelToken).toBeNull()
    expect(JSON.stringify(warning.mock.calls)).not.toContain('raw private payload')
    expect(warning).toHaveBeenCalledWith(
      'engine.channel.error',
      expect.objectContaining({ message: 'Error: Provider event observation failed' })
    )
    warning.mockRestore()
  })
})
