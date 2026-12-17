// 0362 D-007 — 하네스 원본 메시지 기록은 ACP 확장 갱신(`_com.orcinus-orca/provider_message`)으로 처리기에 온다.
// 처리기는 그것을 받은 차례대로 `onProviderEvent`(저장 규약 기록)에 넘기고, 배치의 백그라운드 사실은 그 뒤에 넘긴다.
// 내려간 채널의 기록은 배치의 잔여와 같이 버린다.

import { expect, it } from 'vitest'
import type { TurnRequest } from '../../adapters/common/turn'
import type { LiveTurn, ProviderMessageBatch } from '../../../node/adapters/common/types'
import type { RuntimeSessionAdapter } from '../../../node/contracts/ports'
import type { OoProviderRecord } from '../../adapters/common/acp-extensions'
import type { AcpAgentHandlers } from '../../adapters/common/acp-port'
import { makeClassifiedError } from '../../../node/infra/errors'
import { acpAgentApp, createAcpSink, type AcpSink } from '../../adapters/common/acp-connection'
import { providerRecordNotification } from '../../adapters/common/acp-content'
import { SessionRuntime } from './session-runtime'

const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0))

const req = (): TurnRequest => ({
  sessionId: 's1',
  text: 'hi',
  cwd: '/w',
  extensions: { skills: [] }
})

const record = (raw: unknown): OoProviderRecord => ({
  type: 'provider.message',
  sessionId: 's1',
  source: { generation: 'g1', sequence: 1, receivedAt: 1, replay: false },
  raw
})

function fixture(): {
  runtime: SessionRuntime
  emitBatch: (events: ProviderMessageBatch['events']) => void
  recordSent: (event: OoProviderRecord) => void
} {
  const acp: AcpSink = createAcpSink()
  // 이 시험은 프롬프트를 보내지 않는다 — 처리기 쪽 연결과 배달 경계만 쓴다.
  const handlers: AcpAgentHandlers = {
    prompt: () => new Promise(() => undefined),
    cancel: async () => undefined
  }
  const queue: ProviderMessageBatch[] = []
  let closed = false
  let wake: (() => void) | null = null
  let nextSequence = 0
  const emitBatch = (events: ProviderMessageBatch['events']): void => {
    queue.push({ sequence: nextSequence++, events })
    wake?.()
    wake = null
  }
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
    backgroundTask: async () => false,
    // 처리기가 잇는 agent 앱 — 어댑터 쪽 싱크가 같은 연결로 갱신을 보낸다(운영과 같은 배선).
    agent: acpAgentApp(handlers, (connection) => acp.bind(connection))
  }
  const adapter = {
    id: 'claude',
    complete: async () => '',
    sendMessage: () => live,
    classifyError: (error: unknown) => makeClassifiedError('stream_error', String(error))
  } as unknown as RuntimeSessionAdapter
  const runtime = new SessionRuntime(adapter, 'persistent')
  const recordSent = (event: OoProviderRecord): void => {
    acp.sink.extension?.(providerRecordNotification(event))
  }
  return { runtime, emitBatch, recordSent }
}

it('0362 D-007 — 확장 갱신으로 받은 원본 기록을 배치 전에 기록 순서대로 넘긴다', async () => {
  const f = fixture()
  const seen: unknown[] = []
  const iter = f.runtime
    .send({ ...req(), onProviderEvent: (event) => seen.push(event) })
    [Symbol.asyncIterator]()
  const first = iter.next()
  f.emitBatch([{ type: 'message.delta', sessionId: 's1', delta: { text: 'before' } }])
  await first
  await iter.return?.()
  const a = record({ subtype: 'task_started', n: 1 })
  const b = record({ subtype: 'task_updated', n: 2 })
  f.recordSent(a)
  f.recordSent(b)
  f.emitBatch([])
  await tick()
  expect(seen).toEqual([a, b])
  f.runtime.close()
})

it('0362 D-007 — 내려간 채널의 원본 기록은 기록하지 않는다', async () => {
  const f = fixture()
  const seen: unknown[] = []
  const iter = f.runtime
    .send({ ...req(), onProviderEvent: (event) => seen.push(event) })
    [Symbol.asyncIterator]()
  const first = iter.next()
  f.emitBatch([{ type: 'message.delta', sessionId: 's1', delta: { text: 'before' } }])
  await first
  await iter.return?.()
  f.runtime.close()
  const late = record({ subtype: 'late' })
  f.recordSent(late)
  await tick()
  expect(seen).not.toContainEqual(late)
})
