// 데이터 포트 계약 표본(0341) — 에이전트 호스트가 데이터 호스트에 부탁하는 연산의 **응답 모양**.
//
// 이 파일은 아무것도 import 하지 않는다(어느 실행 주체의 제품 코드도 끌어오지 않는다). 두 주체의 시험이
// 같은 값을 상대경로로 import 한다 — 데이터 호스트는 표본이 말하는 저장 상태에서 **그 응답을 만드는지**(생산),
// 에이전트 호스트는 **그 응답을 받아 이어 읽기 입력을 만드는지**(소비)를 본다. 한쪽 모양이 바뀌면 표본을 통해
// 다른 쪽 시험이 red 가 된다.

export const DATA_PORT_SESSION_ID = 'session-port-1'

const SNAPSHOT_MESSAGES = [
  {
    id: 'native-user-1',
    role: 'user' as const,
    createdAt: 1000,
    parts: [{ type: 'text' as const, text: 'port sample question' }]
  },
  {
    id: 'native-assistant-1',
    role: 'assistant' as const,
    createdAt: 2000,
    parts: [{ type: 'text' as const, text: 'port sample answer' }]
  }
]

// 하네스 원본 레코드 — 크고 드물게 쓰여 `nativeHistoryRaw` 로 따로 건너온다.
const NATIVE_RAW = {
  records: [
    { id: 'native-user-1', kind: 'user', body: 'port sample question' },
    { id: 'native-assistant-1', kind: 'assistant', body: 'port sample answer' }
  ]
}

export const DATA_PORT_SAMPLE = {
  sessionId: DATA_PORT_SESSION_ID,
  // 데이터 호스트가 저장해 둔 하네스 이력 — 생산 측은 이 상태에서 아래 `answers` 를 낸다.
  stored: {
    cwd: '/work/port-cwd',
    frontier: 4,
    nowMs: 3000,
    snapshot: {
      sessionId: DATA_PORT_SESSION_ID,
      cwd: '/work/port-cwd',
      sourceKey: 'source-port',
      revision: 'rev-port-2',
      messages: SNAPSHOT_MESSAGES
    },
    cursor: {
      version: 1 as const,
      sourceKey: 'source-port',
      revision: 'rev-port-2',
      checkpoint: { offset: 7, sequence: 2 }
    },
    raw: NATIVE_RAW
  },
  // 피어 연산 응답 — 구조화 복제가 되는 값뿐이다.
  answers: {
    // 이전 스냅샷과 **짝이 맞는** 어댑터 체크포인트. 이어 읽기는 이 커서가 있어야 성립한다.
    nativeHistoryPrevious: {
      snapshot: {
        sessionId: DATA_PORT_SESSION_ID,
        cwd: '/work/port-cwd',
        sourceKey: 'source-port',
        revision: 'rev-port-2',
        messages: SNAPSHOT_MESSAGES
      },
      cursor: {
        version: 1 as const,
        sourceKey: 'source-port',
        revision: 'rev-port-2',
        checkpoint: { offset: 7, sequence: 2 }
      }
    },
    nativeHistoryRaw: NATIVE_RAW
  }
}
