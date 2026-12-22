// 채널 실행(0364) — 처리기는 ACP 갱신만 읽으므로, 어댑터 출력 묶음은 어댑터가 스스로 끝까지 흘린다(값은 갱신으로 이미 나갔다).
// 묶음이 사라지면(5단계) 이 파일도 함께 지운다.

import type { LiveTurn, ProviderMessageBatch } from '../../../node/adapters/common/types'
import type { AcpLifecycle } from './acp-lifecycle'

/** `LiveTurn.run` 의 구현 — 흐름이 끝나면 어느 세션에도 묶이지 못한 실패를 돌려준다. */
export function channelRun(
  batches: AsyncIterable<ProviderMessageBatch>,
  lifecycle: AcpLifecycle
): LiveTurn['run'] {
  return async () => {
    for await (const batch of batches) void batch
    return { unbound: lifecycle.unbound }
  }
}
