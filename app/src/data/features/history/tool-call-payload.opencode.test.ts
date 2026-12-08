// OpenCode 도구 호출 이력 계약 — 소비 측(데이터 호스트). 같은 표본을 에이전트 호스트의
// `src/agent/adapters/opencode/v1/map.history.contract.test.ts` 가 생산한다.
import { describe, expect, it } from 'vitest'
import { NATIVE_HISTORY_SAMPLE } from '../../../node/shared/contract-native-history.testfixture'
import { partFromRow } from '../../infra/ipc/dto'
import { toolCallPartPayload } from './tool-call-payload'

describe('OpenCode history payload roundtrip', () => {
  it('reloads normalized arguments and the exact provider name/input together', () => {
    const started = structuredClone(NATIVE_HISTORY_SAMPLE.toolCall.started)
    const payload = toolCallPartPayload(started as never)
    expect(payload).toEqual(NATIVE_HISTORY_SAMPLE.toolCall.payload)

    const part = partFromRow({
      message_id: 1,
      message_key: null,
      role: 'assistant',
      created_at: 1,
      complete: 1,
      message_idx: 0,
      part_idx: 0,
      type: 'tool_call',
      tool_run_id: started.toolRunId,
      payload_json: JSON.stringify(payload)
    })
    expect(part).toMatchObject(NATIVE_HISTORY_SAMPLE.toolCall.part)
  })
})
