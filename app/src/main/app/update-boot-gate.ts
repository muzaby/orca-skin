// 업데이트 부팅 게이트 (0336) — 앱 시작 때 찾은 새 버전을 앱을 열기 전에 설치할지 정한다.
//
// 셸이 시작하자마자 확인을 1회 시작하고(호스트 기동과 병렬), 데이터 호스트의 준비 메시지가 자동 업데이트
// 모드를 알려 오면 결정한다. 켜짐 + 확인 시작 후 `BOOT_UPDATE_DECISION_TIMEOUT_MS` 안에 새 버전 → 내려받아
// 설치, 그 밖(꺼짐·없음·실패·시간 초과·다운로드 실패·호스트 실패) → 앱을 연다. 게이트가 열린 뒤의 발견은
// 헤더 표시만 한다 — 이 모듈은 열린 뒤 아무것도 하지 않는다(D-005).
//
// **별도 파일인 이유**: `updater.ts` 는 electron 을 물어 vitest 로 실행할 수 없다. 이 파일은 포트·시계만
// 받아 결정 규칙(plan §10 EP-04 B1~B12)을 단위 테스트한다.

import {
  DEFAULT_AUTO_UPDATE,
  type UpdateBootGate,
  type UpdateCheckResult,
  type UpdateInstallResult
} from '../../shared/ipc'

// 확인 시작부터 결정까지의 상한(D-010). 오프라인·폐쇄망에서 피드가 응답하지 않아도 앱은 이 뒤에 열린다.
export const BOOT_UPDATE_DECISION_TIMEOUT_MS = 5_000

// `UpdateController` 가 구조적으로 만족하는 메서드들 — 셸 조립(`index.ts`)이 넘긴다.
export interface UpdateBootGatePort {
  // 사용자가 부르지 않은 확인 — 실패를 화면 오류로 올리지 않는다(`check(true)`).
  check(): Promise<UpdateCheckResult>
  download(): Promise<UpdateCheckResult>
  install(): Promise<UpdateInstallResult>
  // 재시작 게이트가 지금 설치를 허용하는가.
  canInstall(): boolean
  publish(gate: UpdateBootGate): void
  // 부팅 자동 설치의 다운로드 실패 — 새 버전은 남겨 헤더로 수동 재시도하게 한다(D-011).
  restoreAvailable(message: string): void
}

export interface UpdateBootGateClock {
  setTimeout(callback: () => void, ms: number): unknown
  clearTimeout(handle: unknown): void
}

type CheckOutcome = { settled: false } | { settled: true; available: boolean }

export class UpdateBootGateMachine {
  private gate: UpdateBootGate = 'pending'
  private started = false
  private auto: boolean | undefined
  private outcome: CheckOutcome = { settled: false }
  private timedOut = false
  private timer: unknown = undefined
  // 설치가 재시작 게이트에 막혀 게이트 재계산을 기다리는 중.
  private installWaiting = false

  constructor(
    private readonly port: UpdateBootGatePort,
    private readonly clock: UpdateBootGateClock
  ) {}

  current(): UpdateBootGate {
    return this.gate
  }

  // 셸 시작 때 1회 — 확인과 상한 타이머를 시작한다.
  start(): void {
    if (this.started) return
    this.started = true
    this.timer = this.clock.setTimeout(() => {
      this.timer = undefined
      this.timedOut = true
      if (this.auto === true && !this.outcome.settled) this.open()
    }, BOOT_UPDATE_DECISION_TIMEOUT_MS)
    this.port.check().then(
      (result) => this.settle(result.ok && result.state.status === 'available'),
      () => this.settle(false)
    )
  }

  // 데이터 호스트 준비 메시지의 모드 — 첫 값만 쓴다(재기동한 데이터 호스트의 두 번째 준비는 무시).
  mode(autoUpdate: boolean): void {
    if (this.auto !== undefined) return
    this.auto = autoUpdate
    if (!autoUpdate) {
      this.open()
      return
    }
    if (this.outcome.settled) this.decide()
    else if (this.timedOut) this.open()
  }

  // 두 호스트가 준비됐다 — 준비 메시지에 모드가 없었으면 기본값으로 정한다.
  hostsReady(): void {
    if (this.auto === undefined) this.mode(DEFAULT_AUTO_UPDATE)
  }

  // 호스트 기동 실패 — 부팅 실패 화면이 이어받도록 앱을 연다.
  hostsFailed(): void {
    if (this.gate !== 'open') this.open()
  }

  // 재시작 게이트가 다시 계산됐다 — 막혔던 부팅 설치를 다시 시도한다.
  gateRefreshed(): void {
    if (!this.installWaiting || this.gate !== 'installing') return
    if (!this.port.canInstall()) return
    this.installWaiting = false
    void this.tryInstall()
  }

  // 상한 뒤에 온 결과는 "새 버전 없음"과 같다 — 늦게 찾은 새 버전은 사용 중 발견이다(D-010).
  private settle(available: boolean): void {
    if (this.outcome.settled) return
    this.outcome = { settled: true, available: available && !this.timedOut }
    if (this.auto === true) this.decide()
  }

  private decide(): void {
    if (this.gate !== 'pending') return
    if (this.outcome.settled && this.outcome.available) void this.runInstall()
    else this.open()
  }

  private async runInstall(): Promise<void> {
    this.clearTimer()
    this.gate = 'installing'
    this.port.publish('installing')
    const downloaded = await this.port
      .download()
      .catch((error: unknown): UpdateCheckResult | Error =>
        error instanceof Error ? error : new Error(String(error))
      )
    if (this.gate !== 'installing') return
    if (downloaded instanceof Error || !downloaded.ok) {
      const message =
        downloaded instanceof Error
          ? downloaded.message
          : (downloaded.state.error ?? downloaded.state.lastError ?? '')
      this.port.restoreAvailable(message)
      this.open()
      return
    }
    await this.tryInstall()
  }

  private async tryInstall(): Promise<void> {
    // 재진입 없음: 재시도는 `installWaiting` 을 내린 뒤에만 부르고, 그 값은 이전 설치가 끝나야 오른다.
    let result: UpdateInstallResult
    try {
      result = await this.port.install()
    } catch (error) {
      result = { ok: false, reason: 'internal-error', message: String(error) }
    }
    if (this.gate !== 'installing') return
    // 성공은 앱 종료 경로다 — 게이트는 `installing` 그대로 둔다.
    if (result.ok) return
    if (result.reason === 'not-idle') {
      this.installWaiting = true
      return
    }
    this.open()
  }

  private open(): void {
    this.clearTimer()
    this.installWaiting = false
    if (this.gate === 'open') return
    this.gate = 'open'
    this.port.publish('open')
  }

  private clearTimer(): void {
    if (this.timer === undefined) return
    this.clock.clearTimeout(this.timer)
    this.timer = undefined
  }
}
