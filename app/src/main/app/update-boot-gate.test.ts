// 0336 EP-04 — 부팅 게이트 결정 규칙 B1~B12 (plan §10 규칙 표의 행마다 한 케이스).
import { describe, expect, it, vi } from 'vitest'
import {
  BOOT_UPDATE_DECISION_TIMEOUT_MS,
  UpdateBootGateMachine,
  type UpdateBootGatePort
} from './update-boot-gate'
import type {
  UpdateCheckResult,
  UpdateInstallResult,
  UpdateState,
  UpdateStateStatus
} from '../../shared/ipc'

function state(status: UpdateStateStatus, extra: Partial<UpdateState> = {}): UpdateState {
  return { status, currentVersion: '1.0.0', boot: 'pending', canInstall: true, ...extra }
}

interface Deferred<T> {
  promise: Promise<T>
  resolve(value: T): void
  reject(error: unknown): void
}
function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void
  let reject!: (error: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

// 수동 시계 — 게이트가 건 타이머를 테스트가 지정한 경과로만 부른다.
function manualClock(): {
  setTimeout(callback: () => void, ms: number): unknown
  clearTimeout(handle: unknown): void
  advance(ms: number): void
} {
  let now = 0
  const timers = new Map<number, { at: number; callback: () => void }>()
  let next = 1
  return {
    setTimeout(callback, ms) {
      const id = next++
      timers.set(id, { at: now + ms, callback })
      return id
    },
    clearTimeout(handle) {
      timers.delete(handle as number)
    },
    advance(ms) {
      now += ms
      for (const [id, timer] of [...timers]) {
        if (timer.at <= now) {
          timers.delete(id)
          timer.callback()
        }
      }
    }
  }
}

const flush = async (): Promise<void> => {
  for (let i = 0; i < 6; i++) await Promise.resolve()
}

function setup(): {
  gate: UpdateBootGateMachine
  clock: ReturnType<typeof manualClock>
  check: Deferred<UpdateCheckResult>
  download: Deferred<UpdateCheckResult>
  installs: Deferred<UpdateInstallResult>[]
  published: string[]
  port: {
    check: ReturnType<typeof vi.fn>
    download: ReturnType<typeof vi.fn>
    install: ReturnType<typeof vi.fn>
    canInstall: ReturnType<typeof vi.fn>
    restoreAvailable: ReturnType<typeof vi.fn>
  }
} {
  const clock = manualClock()
  const check = deferred<UpdateCheckResult>()
  const download = deferred<UpdateCheckResult>()
  const installs: Deferred<UpdateInstallResult>[] = []
  const published: string[] = []
  const port = {
    check: vi.fn(() => check.promise),
    download: vi.fn(() => download.promise),
    install: vi.fn(() => {
      const d = deferred<UpdateInstallResult>()
      installs.push(d)
      return d.promise
    }),
    canInstall: vi.fn(() => false),
    restoreAvailable: vi.fn()
  }
  const gate = new UpdateBootGateMachine(
    { ...port, publish: (g) => published.push(g) } satisfies UpdateBootGatePort,
    clock
  )
  return { gate, clock, check, download, installs, published, port }
}

const AVAILABLE: UpdateCheckResult = { ok: true, state: state('available') }

describe('0336 부팅 게이트', () => {
  it('B1 start 는 확인을 정확히 1회 시작하고 모드·호스트 준비 뒤에도 더 부르지 않는다', async () => {
    const t = setup()
    t.gate.start()
    t.gate.start()
    expect(t.port.check).toHaveBeenCalledTimes(1)
    t.gate.mode(false)
    t.gate.hostsReady()
    await flush()
    expect(t.port.check).toHaveBeenCalledTimes(1)
  })

  it.each(['before', 'after'] as const)(
    'B2 꺼짐 모드는 확인 결과와 무관하게 곧바로 연다 (결과 %s)',
    async (order) => {
      const t = setup()
      t.gate.start()
      if (order === 'after') {
        t.check.resolve(AVAILABLE)
        await flush()
      }
      t.gate.mode(false)
      expect(t.published).toEqual(['open'])
      if (order === 'before') {
        t.check.resolve(AVAILABLE)
        await flush()
      }
      expect(t.published).toEqual(['open'])
      expect(t.port.download).not.toHaveBeenCalled()
    }
  )

  it('B3·B9 켜짐 + 시작 확인 available 이면 installing → 다운로드 1회 → 설치 1회, 성공 뒤 더 알리지 않는다', async () => {
    const t = setup()
    t.gate.start()
    t.gate.mode(true)
    expect(t.published).toEqual([])
    t.check.resolve(AVAILABLE)
    await flush()
    expect(t.published).toEqual(['installing'])
    expect(t.port.download).toHaveBeenCalledTimes(1)
    expect(t.port.install).not.toHaveBeenCalled()
    t.download.resolve({ ok: true, state: state('ready') })
    await flush()
    expect(t.port.install).toHaveBeenCalledTimes(1)
    t.installs[0].resolve({ ok: true })
    await flush()
    t.clock.advance(BOOT_UPDATE_DECISION_TIMEOUT_MS)
    expect(t.published).toEqual(['installing'])
    expect(t.gate.current()).toBe('installing')
  })

  it('B3 결과가 모드보다 먼저 와도 같은 경로다', async () => {
    const t = setup()
    t.gate.start()
    t.check.resolve(AVAILABLE)
    await flush()
    expect(t.published).toEqual([])
    t.gate.mode(true)
    await flush()
    expect(t.published).toEqual(['installing'])
    expect(t.port.download).toHaveBeenCalledTimes(1)
  })

  it.each([
    { ok: false, reason: 'not-available', state: state('idle') },
    { ok: false, reason: 'check-failed', state: state('idle', { lastError: 'x' }) },
    { ok: false, reason: 'feed-not-configured', state: state('idle') }
  ] satisfies UpdateCheckResult[])('B4 켜짐 + $reason 이면 연다', async (result) => {
    const t = setup()
    t.gate.start()
    t.gate.mode(true)
    t.check.resolve(result)
    await flush()
    expect(t.published).toEqual(['open'])
    expect(t.port.download).not.toHaveBeenCalled()
  })

  it('B4 ok 여도 status 가 available 이 아니면 연다', async () => {
    const t = setup()
    t.gate.start()
    t.gate.mode(true)
    t.check.resolve({ ok: true, state: state('downloading') })
    await flush()
    expect(t.published).toEqual(['open'])
    expect(t.port.download).not.toHaveBeenCalled()
  })

  it('B4 ok 가 아니면 status 가 available 이어도 연다', async () => {
    const t = setup()
    t.gate.start()
    t.gate.mode(true)
    t.check.resolve({ ok: false, reason: 'check-failed', state: state('available') })
    await flush()
    expect(t.published).toEqual(['open'])
    expect(t.port.download).not.toHaveBeenCalled()
  })

  it('B5 켜짐 + 확인 예외면 연다', async () => {
    const t = setup()
    t.gate.start()
    t.gate.mode(true)
    t.check.reject(new Error('boom'))
    await flush()
    expect(t.published).toEqual(['open'])
  })

  it('B6 켜짐 + 상한 안에 결과가 없으면 상한에 열고 늦은 available 은 내려받지 않는다', async () => {
    const t = setup()
    t.gate.start()
    t.gate.mode(true)
    t.clock.advance(BOOT_UPDATE_DECISION_TIMEOUT_MS - 1)
    expect(t.published).toEqual([])
    t.clock.advance(1)
    expect(t.published).toEqual(['open'])
    t.check.resolve(AVAILABLE)
    await flush()
    expect(t.published).toEqual(['open'])
    expect(t.port.download).not.toHaveBeenCalled()
  })

  it('B6 상한은 5초다 (D-010)', () => {
    expect(BOOT_UPDATE_DECISION_TIMEOUT_MS).toBe(5_000)
  })

  it('B6 상한이 모드보다 먼저 지나면 모드를 받는 즉시 연다', async () => {
    const t = setup()
    t.gate.start()
    t.clock.advance(BOOT_UPDATE_DECISION_TIMEOUT_MS)
    expect(t.published).toEqual([])
    t.gate.mode(true)
    expect(t.published).toEqual(['open'])
  })

  it('B6 상한 뒤에 온 결과는 모드가 더 늦게 와도 쓰지 않는다', async () => {
    const t = setup()
    t.gate.start()
    t.clock.advance(BOOT_UPDATE_DECISION_TIMEOUT_MS)
    t.check.resolve(AVAILABLE)
    await flush()
    t.gate.mode(true)
    await flush()
    expect(t.published).toEqual(['open'])
    expect(t.port.download).not.toHaveBeenCalled()
  })

  it('B6 상한 안에 온 결과는 모드가 상한 뒤에 와도 쓴다 — 타이머는 결정에 끼지 않는다', async () => {
    const t = setup()
    t.gate.start()
    t.check.resolve(AVAILABLE)
    await flush()
    t.clock.advance(BOOT_UPDATE_DECISION_TIMEOUT_MS)
    expect(t.published).toEqual([])
    t.gate.mode(true)
    await flush()
    expect(t.published).toEqual(['installing'])
  })

  it('B6 결과가 먼저 와서 결정됐으면 상한이 지나도 더 알리지 않는다', async () => {
    const t = setup()
    t.gate.start()
    t.gate.mode(true)
    t.check.resolve({ ok: false, reason: 'not-available', state: state('idle') })
    await flush()
    t.clock.advance(BOOT_UPDATE_DECISION_TIMEOUT_MS)
    expect(t.published).toEqual(['open'])
  })

  it('B7 두 번째 모드는 무시한다', async () => {
    const t = setup()
    t.gate.start()
    t.gate.mode(false)
    t.gate.mode(true)
    t.check.resolve(AVAILABLE)
    await flush()
    expect(t.published).toEqual(['open'])
    expect(t.port.download).not.toHaveBeenCalled()
  })

  it('B7 판정 전 두 번째 모드(꺼짐)도 무시한다', async () => {
    const t = setup()
    t.gate.start()
    t.gate.mode(true)
    t.gate.mode(false)
    expect(t.published).toEqual([])
    t.check.resolve(AVAILABLE)
    await flush()
    expect(t.published).toEqual(['installing'])
  })

  it('B8 다운로드 실패면 available 로 되돌리고 연다 — 설치는 부르지 않는다', async () => {
    const t = setup()
    t.gate.start()
    t.gate.mode(true)
    t.check.resolve(AVAILABLE)
    await flush()
    t.download.resolve({
      ok: false,
      reason: 'download-failed',
      state: state('error', { error: 'net', lastError: 'older' })
    })
    await flush()
    expect(t.port.restoreAvailable).toHaveBeenCalledExactlyOnceWith('net')
    expect(t.published).toEqual(['installing', 'open'])
    expect(t.port.install).not.toHaveBeenCalled()
  })

  it('B8 오류 문구가 없으면 lastError 를 쓰고, 다운로드 예외도 같은 경로다', async () => {
    const a = setup()
    a.gate.start()
    a.gate.mode(true)
    a.check.resolve(AVAILABLE)
    await flush()
    a.download.resolve({ ok: false, state: state('error', { lastError: 'older' }) })
    await flush()
    expect(a.port.restoreAvailable).toHaveBeenCalledExactlyOnceWith('older')

    const b = setup()
    b.gate.start()
    b.gate.mode(true)
    b.check.resolve(AVAILABLE)
    await flush()
    b.download.reject(new Error('socket'))
    await flush()
    expect(b.port.restoreAvailable).toHaveBeenCalledExactlyOnceWith('socket')
    expect(b.published).toEqual(['installing', 'open'])
  })

  it('B10 설치가 not-idle 이면 기다리고, 게이트 재계산에서 설치 가능할 때만 1회 더 부른다', async () => {
    const t = setup()
    t.gate.start()
    t.gate.mode(true)
    t.check.resolve(AVAILABLE)
    await flush()
    t.download.resolve({ ok: true, state: state('ready') })
    await flush()
    t.installs[0].resolve({ ok: false, reason: 'not-idle', message: 'busy' })
    await flush()
    expect(t.published).toEqual(['installing'])
    t.gate.gateRefreshed()
    await flush()
    expect(t.port.install).toHaveBeenCalledTimes(1)
    t.port.canInstall.mockReturnValue(true)
    t.gate.gateRefreshed()
    t.gate.gateRefreshed()
    await flush()
    expect(t.port.install).toHaveBeenCalledTimes(2)
    expect(t.gate.current()).toBe('installing')
  })

  it('B10 기다리는 설치가 없으면 게이트 재계산은 아무것도 부르지 않는다', async () => {
    const t = setup()
    t.port.canInstall.mockReturnValue(true)
    t.gate.start()
    t.gate.gateRefreshed()
    t.gate.mode(false)
    t.gate.gateRefreshed()
    await flush()
    expect(t.port.install).not.toHaveBeenCalled()
  })

  it.each([
    { ok: false, reason: 'internal-error', message: 'x' },
    { ok: false, reason: 'not-ready', message: 'x' }
  ] satisfies UpdateInstallResult[])('B11 설치 $reason 이면 연다', async (result) => {
    const t = setup()
    t.gate.start()
    t.gate.mode(true)
    t.check.resolve(AVAILABLE)
    await flush()
    t.download.resolve({ ok: true, state: state('ready') })
    await flush()
    t.installs[0].resolve(result)
    await flush()
    expect(t.published).toEqual(['installing', 'open'])
  })

  it('B11′ 설치 포트가 예외를 던지면 internal-error 와 같이 연다 (0336 ΔV1)', async () => {
    const t = setup()
    t.gate.start()
    t.gate.mode(true)
    t.check.resolve(AVAILABLE)
    await flush()
    t.download.resolve({ ok: true, state: state('ready') })
    await flush()
    t.installs[0].reject(new Error('boom'))
    await flush()
    expect(t.published).toEqual(['installing', 'open'])
    expect(t.gate.current()).toBe('open')
  })

  it.each([
    { ok: true, state: state('ready') },
    { ok: false, reason: 'download-failed', state: state('error', { error: 'net' }) }
  ] satisfies UpdateCheckResult[])(
    'B12′ 설치 중 호스트 실패로 연 뒤 다운로드가 끝나도(ok=$ok) 설치·복귀·추가 알림이 없다 (0336 ΔV1)',
    async (result) => {
      const t = setup()
      t.gate.start()
      t.gate.mode(true)
      t.check.resolve(AVAILABLE)
      await flush()
      t.gate.hostsFailed()
      t.download.resolve(result)
      await flush()
      expect(t.port.install).not.toHaveBeenCalled()
      expect(t.port.restoreAvailable).not.toHaveBeenCalled()
      expect(t.published).toEqual(['installing', 'open'])
    }
  )

  it('B12 호스트 실패는 판정 전 게이트를 연다', () => {
    const t = setup()
    t.gate.start()
    t.gate.hostsFailed()
    expect(t.published).toEqual(['open'])
    t.gate.hostsFailed()
    expect(t.published).toEqual(['open'])
  })

  it('B12 호스트 실패는 설치 중 게이트도 연다', async () => {
    const t = setup()
    t.gate.start()
    t.gate.mode(true)
    t.check.resolve(AVAILABLE)
    await flush()
    t.gate.hostsFailed()
    expect(t.published).toEqual(['installing', 'open'])
  })

  it('B12 준비 메시지에 모드가 없었으면 호스트 준비 때 기본값(켜짐)으로 정한다', async () => {
    const t = setup()
    t.gate.start()
    t.check.resolve(AVAILABLE)
    await flush()
    t.gate.hostsReady()
    await flush()
    expect(t.published).toEqual(['installing'])
  })

  it('B12 모드를 이미 받았으면 호스트 준비는 아무것도 바꾸지 않는다', async () => {
    const t = setup()
    t.gate.start()
    t.gate.mode(false)
    t.check.resolve(AVAILABLE)
    t.gate.hostsReady()
    await flush()
    expect(t.published).toEqual(['open'])
    expect(t.port.download).not.toHaveBeenCalled()
  })
})
