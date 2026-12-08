// OpenCode native 이력 계약 — 생산 측(에이전트 어댑터). 같은 표본을 데이터 호스트의
// `src/data/features/history/native-sync.opencode.db.test.ts` 가 소비한다.
import { describe, expect, it } from 'vitest'
import { NATIVE_HISTORY_SAMPLE } from '../../../../node/shared/contract-native-history.testfixture'
import { readOpenCodeHistory, type NativeReadDependencies } from './native-history'

const SAMPLE = NATIVE_HISTORY_SAMPLE.opencode

function clientOf(): Awaited<ReturnType<NativeReadDependencies['client']>> {
  return {
    session: {
      get: async () => ({ data: structuredClone(SAMPLE.source), response: new Response() }),
      messages: async () => ({ data: structuredClone(SAMPLE.body), response: new Response() })
    }
  } as unknown as Awaited<ReturnType<NativeReadDependencies['client']>>
}

const read = (
  previous?: Parameters<typeof readOpenCodeHistory>[0]['previous']
): ReturnType<typeof readOpenCodeHistory> =>
  readOpenCodeHistory(
    { sessionId: SAMPLE.sessionId, cwd: SAMPLE.cwd, previous },
    {
      client: async () => clientOf(),
      sourceKey: async () => SAMPLE.sourceKey,
      probe: async () => structuredClone(SAMPLE.probe) as never
    }
  )

describe('OpenCode native 이력 계약 — 읽기 결과', () => {
  it('client 응답과 변경 탐지로 표본이 말한 스냅샷·커서·원본을 낸다', async () => {
    expect(await read()).toEqual(SAMPLE.result)
  })

  it('데이터 호스트가 준 이전 스냅샷·커서와 같으면 바뀐 게 없다고 답한다', async () => {
    // 원본(`raw`)은 데이터 호스트가 지연 읽기 함수로 준다 — 이어 읽기가 성립할 때만 부른다.
    const previous = {
      ...structuredClone(SAMPLE.previous),
      raw: async () => structuredClone(SAMPLE.result.snapshot.raw)
    }
    expect(await read(previous as never)).toEqual(SAMPLE.unchanged)
  })
})
