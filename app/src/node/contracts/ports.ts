import type { LiveTurn, SessionAdapter } from '../adapters/common/types'
import type { TurnRequest } from '../../agent/adapters/common/turn'
import type { SessionRuntimeState } from '../../agent/contracts/session-state'

// 런타임 거버넌스 계약. adapters 의 ports&adapters 정본(`LiveTurn`·`SessionAdapter`·`CompleteRequest`)을
// 재선언하지 않고 그 위에 얇게 얹는다(handoff 0063 — 구조적 중복 제거). 어댑터가 정의하는 것과
// 동일한 것은 alias 로, 런타임 거버넌스가 *더하는* 것만 새 필드로 선언한다.

// 거버넌스가 얹힌 live 핸들 표면 — `TurnContext.live` 가 담는 값(`SessionRuntime`)의 타입.
// 어댑터 raw 핸들(`LiveTurn`) 위에 abort 표시 훅(markAborted)과 원인 플래그(cancelled)를
// 더한다. 이 표면은 SessionRuntime 이 소유(어댑터 raw 핸들엔 없음)하므로 optional 로 둔다 —
// raw `LiveTurn` 도 이 타입에 대입 가능(선택 필드 부재 허용).
// 채널 실행(`run`)과 ACP 연결(`agent`)은 SessionRuntime 이 소유하므로 이 표면에서 뺀다.
export interface RuntimeLiveTurn extends Omit<LiveTurn, 'run' | 'agent'> {
  markAborted?(cause: 'user_cancelled' | 'retry'): void
  readonly spawnedModel?: string
  readonly spawnedPermissionModel?: string
  readonly cancelled?: boolean
  /** 현재 사용자 응답 또는 CLI 자동 응답이 진행 중인지. 부재는 중단할 응답 없음으로 취급한다. */
  readonly responding?: boolean
}

// 어댑터 계약의 부분집합 — 런타임(턴 실행)이 실제로 쓰는 표면만 골라 재사용한다(단일 정본은
// adapters/types). 설치 수명주기(describe·isInstalled·install)는 registry/app 소관이라 제외한다
// (Interface Segregation — SessionRuntime 은 턴 실행 표면만 의존).
export type RuntimeTitleAdapter = Pick<SessionAdapter, 'id' | 'complete'>
export interface RuntimeSessionAdapter extends Pick<
  SessionAdapter,
  'id' | 'complete' | 'prepareTurn' | 'classifyError' | 'restartRevision' | 'acpPrompt'
> {
  sendMessage(req: TurnRequest): LiveTurn
}

// 런타임 **거버넌스** 표면(0151) — RuntimeLiveTurn 에 턴 중단을 더한다.
//
// `interrupt()` 는 "이 턴을 중단 표시" 하는 행위다 — `markAborted` 가 채널에 ACP `session/cancel` 을 보내고 기다리지
// 않는다. 영수증(still_queued)은 비동기로 도착해 `TurnRequest.captureInterruptReceipt` 위임으로 컴포지션 루트에 올라간다.
// 반환값으로 받을 수 있는 자리가 아니다.
export interface GovernedLiveTurn extends RuntimeLiveTurn {
  interrupt(): Promise<void>
}

// Supervisor/RuntimePool 이 관리하는 SessionRuntime 표면 — 거버넌스 live 핸들 위에 보존 판정에
// 필요한 최소(현재 상태 + reusable close 정책)를 더한다. SessionRuntime 이 구조적으로 만족한다(0054).
export interface ManagedRuntime extends GovernedLiveTurn {
  readonly state: SessionRuntimeState
  readonly reusable: boolean
  close(): void
  /** 채널이 내려가기 시작할 때마다 부른다 — `settled` 는 닫으며 낸 것까지 다 받으면 풀린다. 감독자가 건다. */
  onRetiring?: (settled: Promise<void>) => void
}
