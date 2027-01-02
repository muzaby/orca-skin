// 0356 ST-02 · SD-02 — 처리기 상태는 백그라운드 목록의 다시 알림을 끝난 구간으로 세지 않는다(보호 시험 · 설계 턴 작성,
// 구현자 수정 불가).
//
// 목록이 바뀔 때의 `state_update`(같은 상태 · background)는 상태 전이가 아니다(ACP: 다시 보낸 idle 은 새 끝이 아니다).
// 처리기 상태(응답 중 · 끝난 구간 수)는 그대로이고, 터미널 갱신은 상태를 바꾸지 않는다.
// 0366(S-12): 처리기 상태는 갱신을 다른 client 로 넘기지 않는다(그림자 기록기 삭제).

import { describe, expect, it } from 'vitest'
import type { AcpUpdateSessionNotification } from '../../../shared/acp/v2'
import { createAcpSessionState } from './acp-session-state'

// 인자 없이 만든다 — 갱신을 넘길 client 를 받지 않는다.
const create = createAcpSessionState as () => ReturnType<typeof createAcpSessionState>

describe('0356 ST-02 처리기 상태와 백그라운드 목록', () => {
  it('목록의 다시 알림은 끝난 구간이 아니고, 터미널 갱신은 상태를 바꾸지 않는다', () => {
    const state = create()
    const notes: AcpUpdateSessionNotification[] = [
      { sessionId: 's1', update: { sessionUpdate: 'state_update', state: 'running' } },
      { sessionId: 's1', update: { sessionUpdate: 'terminal_update', terminalId: 'b1' } },
      {
        sessionId: 's1',
        update: {
          sessionUpdate: 'state_update',
          state: 'running',
          background: [{ type: 'terminal', terminalId: 'b1' }]
        }
      },
      {
        sessionId: 's1',
        update: {
          sessionUpdate: 'state_update',
          state: 'idle',
          stopReason: 'end_turn',
          background: [{ type: 'terminal', terminalId: 'b1' }]
        }
      },
      {
        sessionId: 's1',
        update: { sessionUpdate: 'terminal_update', terminalId: 'b1', exitStatus: {} }
      },
      { sessionId: 's1', update: { sessionUpdate: 'state_update', state: 'idle', background: [] } }
    ]
    for (const note of notes) state.update(note)
    expect(state.foreground).toBe('idle')
    expect(state.endedSegments).toBe(1)
  })
})
