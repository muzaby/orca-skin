// 0211 ΔV6 AT-70·AT-71 / VP-71·VP-72 — 턴 종료 tick 과 컴포저 행 닫기 (D-114·D-115).
//
// 배선의 두 끝을 잰다. main 이 `turn.ended` 를 내는 축은 `adapters/claude/turn-end-hook.test.ts` 가
// 갖고, 여기서는 **renderer 가 그것을 세는가**(§10 EP-46 ④)와 **닫힘이 그 수로 풀리는가**
// (§10 EP-48 ②)를 본다. 둘 중 하나만 있으면 이벤트는 오는데 아무도 세지 않거나, 한 번 닫은
// 행이 영영 돌아오지 않는다.

import { describe, expect, it } from 'vitest'
import { chatReducer, initialChatState, type ChatState } from './chatReducer'
import { legacyToSessionEvent } from '../legacySessionEvent.testfixture'

// 턴 끝은 채널 세션(state.sessionId)의 idle 상태 갱신이다(0360 D-003 · D-007: `turn.ended` 는 창으로 가지 않는다).
const channel: ChatState = { ...initialChatState, sessionId: 's1' }

const recv = (state: ChatState, type: 'turn.ended' | 'turn.aborted'): ChatState =>
  chatReducer(state, {
    type: 'RECV_EVENT',
    event: legacyToSessionEvent(
      type === 'turn.ended'
        ? { type, sessionId: 's1' }
        : { type, sessionId: 's1', reason: 'user_cancelled' }
    )
  })

describe('턴 종료 tick (AT-71 · §10 EP-46 ④)', () => {
  it('0243 AC8 — 비사용자 중단도 오류 없이 입력 대기 상태로 돌아간다', () => {
    const after = chatReducer(
      { ...channel, inflight: true, turnStartedAt: 100 },
      {
        type: 'RECV_EVENT',
        event: legacyToSessionEvent({
          type: 'turn.aborted',
          sessionId: 's1',
          reason: 'interrupted'
        })
      }
    )
    expect(after.inflight).toBe(false)
    expect(after.turnStartedAt).toBeNull()
    expect(after.error).toBeUndefined()
  })
  it('끝 사유 있는 idle 마다 1 오른다 — 중단과 다른 이벤트는 올리지 않는다', () => {
    const one = recv(channel, 'turn.ended')
    const two = recv(one, 'turn.ended')

    expect(channel.turnEndTick).toBe(0)
    expect(one.turnEndTick).toBe(1)
    expect(two.turnEndTick).toBe(2)
    // 중단은 작업 결과물을 만들지 않았다 — 계기가 아니다(0211 D-114).
    expect(recv(two, 'turn.aborted').turnEndTick).toBe(2)
  })

  it('모델 출력·사용량은 진행도 턴 종료 계기도 건드리지 않는다 (H10)', () => {
    const busy = {
      ...channel,
      inflight: true,
      activity: { ...channel.activity, transport: 'ready' as const }
    }
    const after = chatReducer(busy, {
      type: 'RECV_EVENT',
      event: legacyToSessionEvent({ type: 'telemetry', sessionId: 's1' })
    })

    expect(after.inflight).toBe(true)
    expect(after.activity.transport).toBe('ready')
    expect(after.turnEndTick).toBe(0)
  })
})

describe('컴포저 행 닫기 (AT-70 · §10 EP-48 ②)', () => {
  it('닫으면 현재 tick 을 적고, 다음 `turn.ended` 가 그 값을 넘긴다', () => {
    const afterTurn = recv(channel, 'turn.ended')
    const closed = chatReducer(afterTurn, { type: 'CLOSE_GIT_ROW' })

    expect(closed.gitRowClosedAtTick).toBe(1)
    expect(closed.turnEndTick).toBe(1)

    const next = recv(closed, 'turn.ended')
    // 표식은 그대로 두고 tick 만 올린다 — 두 값이 갈리는 것이 복귀의 전부다(별도 해제 없음).
    expect(next.gitRowClosedAtTick).toBe(1)
    expect(next.turnEndTick).toBe(2)
  })

  it('다시 닫으면 새 tick 을 적는다 — 매 턴 닫을 수 있다', () => {
    let state = recv(channel, 'turn.ended')
    state = chatReducer(state, { type: 'CLOSE_GIT_ROW' })
    state = recv(state, 'turn.ended')
    state = chatReducer(state, { type: 'CLOSE_GIT_ROW' })

    expect(state.gitRowClosedAtTick).toBe(2)
  })
})

describe('사이드바 세그먼트는 멱등이다 (AT-75 · §10 EP-51 ②)', () => {
  it('같은 값을 두 번 보내도 상태가 뒤집히지 않는다', () => {
    let state = chatReducer(initialChatState, { type: 'SET_DIFF_SIDEBAR_VISIBLE', visible: true })
    expect(state.gitSnapshot.sidebarVisible).toBe(true)

    state = chatReducer(state, { type: 'SET_DIFF_SIDEBAR_VISIBLE', visible: true })
    expect(state.gitSnapshot.sidebarVisible).toBe(true)

    state = chatReducer(state, { type: 'SET_DIFF_SIDEBAR_VISIBLE', visible: false })
    expect(state.gitSnapshot.sidebarVisible).toBe(false)
  })
})
