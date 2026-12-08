// 저장 스트림의 가짜 피어 링크 — 송신기가 내는 프레임을 기록하고, 요청에는 계약 표본이 말한 응답을 준다.
// 에이전트 호스트 시험은 데이터 호스트(수신기·DB)를 띄우지 않고 이 링크로 송신기를 돌린다.

import type { PersistenceFrame } from '../../../node/shared/contract-persistence.testfixture'

export interface ReplayLink {
  // 송신기에 주는 링크 — `PersistenceSenderDeps['link']` 와 구조가 같다.
  readonly link: {
    notify(method: string, payload?: unknown): boolean
    request(method: string, payload?: unknown): Promise<unknown>
    onClosed(listener: () => void): () => void
  }
  // 지금까지 송신기가 낸 프레임. 요청의 `answer` 는 표본이 말한 값이다.
  readonly frames: PersistenceFrame[]
  // 데이터 호스트가 죽은 것처럼 닫힘 구독자를 부른다.
  close(): void
}

// `expected` 는 표본의 프레임 열이다 — n 번째로 나간 프레임이 요청이면 표본 n 번째의 응답을 준다.
export function replayLink(expected: readonly PersistenceFrame[]): ReplayLink {
  const frames: PersistenceFrame[] = []
  const closed = new Set<() => void>()
  return {
    frames,
    link: {
      notify(method, payload) {
        frames.push({ kind: 'notify', method, payload: structuredClone(payload) })
        return true
      },
      request(method, payload) {
        const sample = expected[frames.length]
        const answer = sample?.kind === 'request' && sample.method === method ? sample.answer : null
        frames.push({
          kind: 'request',
          method,
          payload: structuredClone(payload),
          answer: answer ?? null
        })
        return Promise.resolve(structuredClone(answer ?? null))
      },
      onClosed(listener) {
        closed.add(listener)
        return () => void closed.delete(listener)
      }
    },
    close() {
      for (const listener of [...closed]) listener()
    }
  }
}
