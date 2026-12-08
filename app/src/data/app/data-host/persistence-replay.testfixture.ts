// 저장 스트림의 가짜 송신기 — 계약 표본의 프레임을 도착 순서대로 수신기에 넣고 요청 응답이 표본과 같은지 본다.
// 데이터 호스트 시험은 에이전트 호스트(송신기·코디네이터)를 띄우지 않고 이 재생으로 수신기를 돌린다.

import { expect } from 'vitest'
import type { PeerMethod } from '../../../node/shared/peer-protocol'
import type { PersistenceFrame } from '../../../node/shared/contract-persistence.testfixture'
import type { PersistenceReceiver } from './persistence-receiver'

// 응답을 기다리지 않고 다음 프레임을 넣는다 — 송신기는 요청 뒤에도 기다리지 않고 보내므로 순서가 같다
// (세션이 아직 없으면 `provider.event` 는 보류됐다가 뒤 프레임이 세션을 만든 뒤 응답한다).
export async function replayFrames(
  receiver: PersistenceReceiver,
  frames: readonly PersistenceFrame[]
): Promise<void> {
  const answers: Array<{ frame: PersistenceFrame; answer: Promise<unknown> }> = []
  for (const frame of frames) {
    const payload = structuredClone(frame.payload)
    const method = frame.method as PeerMethod
    if (frame.kind === 'notify') receiver.notify(method, payload)
    else answers.push({ frame, answer: Promise.resolve(receiver.request(method, payload)) })
  }
  for (const { frame, answer } of answers) {
    expect((await answer) ?? null, `${frame.method} 응답`).toEqual(frame.answer ?? null)
  }
}
