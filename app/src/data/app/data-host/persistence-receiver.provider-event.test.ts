// 0363 MD-02 · C16 — 수신기는 기록 요청 페이로드의 기록 값을 그대로 기록하고, 값이 없으면 던진다(구현자 UT).
import { describe, expect, it, vi } from 'vitest'
import type { BackgroundFact, ProviderMessageRecord } from '../../../shared/background-task'
import { backgroundFactEvent, providerRecordPayload } from '../../../shared/background-fact-event'
import type { HistoryWriter } from '../../features/history/writer'
import { createPersistenceReceiver } from './persistence-receiver'

const source = { generation: 'g1', sequence: 1, receivedAt: 1, replay: false }
const fact = {
  type: 'background.task',
  sessionId: 's1',
  source,
  taskId: 't1',
  phase: 'started',
  patch: {}
} as unknown as BackgroundFact
const record: ProviderMessageRecord = { type: 'provider.message', sessionId: 's1', source, raw: {} }

function receiver(): { request: (payload: unknown) => unknown; persisted: unknown[] } {
  const persisted: unknown[] = []
  const writer = {
    persistProviderEvent: vi.fn((event: unknown, committed: () => void) => {
      persisted.push(event)
      committed()
    })
  } as unknown as HistoryWriter
  const r = createPersistenceReceiver({
    db: {} as never,
    usage: () => undefined,
    notifyAgent: () => undefined,
    writer
  })
  return { request: (payload) => r.request('provider.event', payload), persisted }
}

describe('provider.event 수신', () => {
  it('사실 세션 이벤트는 그 사실을, 원본 기록은 그대로 기록하고 기록한 뒤 true 로 답한다', async () => {
    const { request, persisted } = receiver()
    await expect(request(providerRecordPayload(fact))).resolves.toBe(true)
    await expect(request(providerRecordPayload(record))).resolves.toBe(true)
    expect(persisted).toEqual([fact, record])
  })

  it('사실을 싣지 않은 세션 이벤트는 기록하지 않고 던진다', () => {
    const { request, persisted } = receiver()
    const empty = { ...backgroundFactEvent(fact), oo: {} }
    expect(() => request(empty)).toThrow('provider.event 에 기록할 값이 없다')
    expect(persisted).toEqual([])
  })
})
