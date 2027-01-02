// 턴-후 연속 루프의 다음 스텝 판정(0143, 순수) — chat-turn 의 while 루프가 매 반복 호출한다.
// 핵심 불변식: **pushTurn(held flush)은 "CLI 메인 루프 유휴 + unframed 백로그 없음" 채널에서만**.
// CLI 가 자동(알림) 턴을 진행 중이거나 프레임 밖 적체가 남아 있으면 listen 드레인을 먼저 돌려
// 그 턴의 terminal/이벤트가 다음(steer) 프레임에 오귀속되는 것(steer 세션 사망 — 0143 버그 a)을
// 구조적으로 차단한다.
import type { AbortContinuation } from '../../../node/contracts/turn'

type AbortResumePolicy = { resume: boolean }

// 응답 중단 뒤 체인을 이어 갈지를 한 곳에서 해석한다. 백그라운드 수신은 어느 쪽이든 보존한다.
export function abortResumePolicy(continuation: AbortContinuation | undefined): AbortResumePolicy {
  return { resume: continuation !== undefined }
}

type PostTurnStep = 'listen' | 'flush' | 'break'

interface PostTurnState {
  // held pending(steer 예약) 잔여 존재
  havePending: boolean
  // 미정착 백그라운드 서브에이전트 존재(BackgroundTaskTracker)
  haveTasks: boolean
  haveSchedules?: boolean
  // 장수명 채널 생존(SessionRuntime.channelAlive)
  channelAlive: boolean
  // CLI 메인 루프 mid-turn(SessionRuntime.channelBusy — 백그라운드 스코프 이벤트 제외)
  channelBusy: boolean
  // 프레임 밖 적체 존재(SessionRuntime.hasUnframedBacklog)
  hasBacklog: boolean
  // **CLI 에 넘겼으나 아직 echo 를 못 받은 예약**(batch.state === 'submitted') 존재(0154).
  // held 와 별개 집합이라 havePending 으로는 보이지 않는다 — 이 입력이 없으면 턴 체인이
  // "우리가 영수증을 기다리는 중" 을 모른 채 끊긴다.
  haveUnconfirmed: boolean
}

// 이 스텝이 세션을 계속 붙들고 있는가(0153) — renderer 의 busy(listening) 신호를 구동한다.
//
// **왜 필요한가**: 구 구조는 `listen` 스텝에서만 대기 시작 edge를 보냈다. 그런데 `flush`
// 스텝(held 를 연속 턴으로 잇는 경로)도 main 은 명백히 busy 인데 renderer 에는 아무 신호가 없어,
// `telemetry` 로 inflight 를 내린 renderer 가 **idle 로 오판**했다. 그 창에서 들어온 send 는
// 낙관 커밋 경로를 타 정식 버블이 즉시 서고, main 은 같은 메시지를 held 로 받아 **잔여 배치 뒤**에
// 커밋한다 → 라이브 순서와 DB(`idx`) 순서가 갈린다(재시작 시 버블 위치 재조정의 정체).
//
// `break` 만이 세션을 놓는 유일한 스텝이다.
export function postTurnHoldsSession(step: PostTurnStep): boolean {
  return step !== 'break'
}

// 0350 — 새 체인의 첫 입력을 보류하는가(D-002). 살아 있는 채널이 응답 중이거나(포트 running·
// requires_action · 취소한 응답의 잔여) 프레임 밖 적체가 있으면, 그 구간을 먼저 들어야 첫 입력의 답에
// 앞 구간의 출력이 섞이지 않는다. 보류하면 채널을 내리지 않고 idle 뒤 flush 로 보낸다.
// 세션이 아직 없는 턴(sessionId null)은 보류하지 않는다 — 첫 실행이 세션을 정하고, 턴-후 루프는 세션이 있어야 돈다.
export function holdsInitialInput(s: {
  sessionId: string | null
  channelAlive: boolean
  channelBusy: boolean
  hasBacklog: boolean
}): boolean {
  return s.sessionId !== null && s.channelAlive && (s.channelBusy || s.hasBacklog)
}

export function decidePostTurnStep(s: PostTurnState): PostTurnStep {
  // 채널 사망 — 들을 것이 없다. held 는 respawn 콜드 패스(flush 분기의 takeForRespawn)로 이월.
  if (!s.channelAlive) return s.havePending ? 'flush' : 'break'
  if (s.havePending) {
    // held 가 있어도 CLI 진행 중/백로그 잔존이면 listen 드레인 선행 — 그 턴 종료 후 재평가.
    if (s.channelBusy || s.hasBacklog) return 'listen'
    return 'flush'
  }
  // 미확정 예약 유예(0154) — flush 할 held 는 없지만 CLI 에 넘긴 배치의 영수증(steer origin 은
  // **echo 뿐**)을 아직 못 받았다. echo 는 CLI 가 그 메시지를 실제로 소비할 때 오므로 직전 턴의
  // terminal 보다 늦을 수 있다(실측: 도구 호출 한 번을 통째로 건너뛴 뒤 도착). 여기서 곧장
  // break 하면 "기다린 적 없이" 고아 판정이 된다.
  //
  // 유예는 호출자가 강등(submitted→orphaned)으로 **1라운드에 묶는다** — 강등은 단조이고 이 술어는
  // submitted 만 세므로, 미확정 사유의 listen 은 배치당 최대 1회다(무한 대기 불가).
  if (s.haveUnconfirmed) return 'listen'
  return s.haveTasks || s.haveSchedules || s.channelBusy || s.hasBacklog ? 'listen' : 'break'
}
