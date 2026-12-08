// 받은 입력 형식 계약 — 생산 측(에이전트). 같은 표본을 데이터 호스트의 `writer.received.test.ts` 가
// 저장·되읽기 쪽에서 소비한다.
import { describe, expect, it } from 'vitest'
import {
  RECEIVED_INPUT_SAMPLE,
  type ReceivedInputSampleItem
} from '../../node/shared/contract-received-input.testfixture'
import type { ReceivedMessageOrigin } from '../../shared/session-schedules'
import { withReceivedInputFormat } from './received-input'

const classified = RECEIVED_INPUT_SAMPLE.inputs.filter(
  (
    item
  ): item is Required<Pick<ReceivedInputSampleItem, 'classify' | 'base' | 'origin'>> &
    ReceivedInputSampleItem => item.classify !== undefined
)

describe('받은 입력 형식 계약 — 분류', () => {
  it.each(classified.map((item) => [item.classify, item] as const))(
    '봉투 %s 의 형식 표지는 표본이 데이터 호스트에 약속한 origin 이다',
    (_classify, item) => {
      expect(withReceivedInputFormat(item.classify, item.base as ReceivedMessageOrigin)).toEqual(
        item.origin
      )
    }
  )

  it('표본 입력은 분류 입력과 이미 표지가 붙은 입력, 표지 없는 사용자 입력을 모두 담는다', () => {
    const inputs = RECEIVED_INPUT_SAMPLE.inputs
    expect(inputs.some((item) => item.classify !== undefined)).toBe(true)
    expect(inputs.some((item) => item.classify === undefined && item.origin !== undefined)).toBe(
      true
    )
    expect(inputs.some((item) => item.origin === undefined)).toBe(true)
  })
})
