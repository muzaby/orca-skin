// 데이터 포트 계약 — 소비 측(에이전트 호스트). 같은 표본을 데이터 호스트의
// `data-ops.contract.test.ts` 가 생산한다.
import { describe, expect, it, vi } from 'vitest'
import type { NativeHistoryResult } from '../../../node/adapters/common/native-history'
import { DATA_PORT_SAMPLE as SAMPLE } from '../../../node/shared/contract-data-port.testfixture'
import { fakeDataPort, sampleDataAnswers } from '../context.testfixture'
import { prepareNativeSession } from './native-session'

const request = { sessionId: SAMPLE.sessionId, cwd: SAMPLE.stored.cwd }

describe('데이터 포트 계약 — 응답 소비', () => {
  it('표본 응답의 이전 스냅샷과 커서를 하네스 이어 읽기 입력으로 넘기고 원본은 이어 읽을 때만 묻는다', async () => {
    const data = fakeDataPort({ query: sampleDataAnswers() })
    const readHistory = vi.fn(async (): Promise<NativeHistoryResult> => ({ status: 'unchanged' }))

    const result = await prepareNativeSession({ readHistory }, request, data)

    expect(result).toEqual({ ok: true, value: { nativeSessionId: SAMPLE.sessionId } })
    expect(readHistory).toHaveBeenCalledTimes(1)
    expect(readHistory).toHaveBeenCalledWith({
      ...request,
      previous: {
        snapshot: SAMPLE.answers.nativeHistoryPrevious.snapshot,
        cursor: SAMPLE.answers.nativeHistoryPrevious.cursor,
        raw: expect.any(Function)
      }
    })
    expect(data.calls.map((call) => call.op)).toEqual(['nativeRecovery', 'nativeHistoryPrevious'])

    const previous = (
      readHistory.mock.calls[0] as unknown as [{ previous: { raw: () => unknown } }]
    )[0].previous
    expect(await previous.raw()).toEqual(SAMPLE.answers.nativeHistoryRaw)
    expect(data.calls.map((call) => call.op)).toEqual([
      'nativeRecovery',
      'nativeHistoryPrevious',
      'nativeHistoryRaw'
    ])
  })

  it('저장된 이전 스냅샷이 없다고 답하면 이어 읽기 입력 없이 읽는다', async () => {
    const data = fakeDataPort({
      query: { ...sampleDataAnswers(), nativeHistoryPrevious: () => undefined }
    })
    const readHistory = vi.fn(async (): Promise<NativeHistoryResult> => ({ status: 'unchanged' }))

    await prepareNativeSession({ readHistory }, request, data)

    expect(readHistory).toHaveBeenCalledWith({ ...request, previous: undefined })
  })
})
