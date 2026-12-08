// 계약 표본 — 세션 디렉터리·삭제 핸들러(데이터 호스트) ↔ 에이전트 정리 (0341). import 없음.
//
// 데이터 호스트의 세션 핸들러는 에이전트 호스트에 두 가지를 요청한다 — 바쁨 판정(`sessionBusy`)과 삭제 때의
// 런타임 폐기(`discardSession`). 추가 폴더는 데이터가 `sessions.extra_dirs` 열에 JSON 배열 문자열로 저장하고
// 에이전트가 resume 에서 그 열만 읽는다. 두 실행 주체의 시험이 같은 표본을 본다 — 표본이 바뀌면 양쪽 시험이
// 함께 바뀌어야 하므로 한쪽만 고쳐서는 통과하지 못한다.

export const SESSION_OPS_SAMPLE = {
  // 데이터 호스트가 에이전트 호스트에 보내는 요청 이름(`agent-ops`).
  requests: { busy: 'sessionBusy', discard: 'discardSession' },
  // `sessionBusy` 의 답 — 대화 락이 준비 중이어도(활성 자식이 아직 없어도) 바쁘다. 락이 없으면 쉰다.
  busy: { sessionId: 'work', whilePreparing: true, idle: false },
  // 추가 폴더 열 — 저장된 모양과 에이전트가 resume 에서 해석하는 목록. 요청에 실린 값(`forged`)은 따르지 않는다.
  extraDirs: {
    sessionId: 'work',
    resolved: ['C:/ref/a', 'C:/ref/b'],
    stored: '["C:/ref/a","C:/ref/b"]',
    forged: ['C:/forged']
  },
  // 삭제 — 에이전트가 런타임을 폐기해도 데이터가 보관하는 백그라운드 저널 한 건.
  discard: {
    sessionId: 's1',
    journalEvent: {
      type: 'background.task',
      sessionId: 's1',
      source: { generation: 'g', sequence: 1, receivedAt: 1, replay: false },
      taskId: 'task',
      phase: 'notification',
      patch: { status: 'completed' }
    }
  }
}
