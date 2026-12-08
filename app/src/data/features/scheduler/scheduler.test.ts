import { errorReportHub } from '../../../node/infra/error-report'
import { setRootLogger } from '../../../node/infra/log/registry'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Scheduler } from './scheduler'
import { UPDATE_CHECK_INTERVAL_MS } from '../../../shared/ipc'
import type { RunRecorder, ScheduleRunStatus } from './types'

class MemoryRecorder implements RunRecorder {
  rows: {
    id: number
    jobKey: string
    startedAt: number
    finishedAt?: number
    status: ScheduleRunStatus
    error?: string | null
  }[] = []

  start(jobKey: string, startedAt: number): number {
    const id = this.rows.length + 1
    this.rows.push({ id, jobKey, startedAt, status: 'running' })
    return id
  }

  finish(
    id: number,
    finishedAt: number,
    status: Exclude<ScheduleRunStatus, 'running'>,
    error?: string | null
  ): void {
    const row = this.rows.find((r) => r.id === id)
    if (!row) throw new Error('missing row')
    row.finishedAt = finishedAt
    row.status = status
    row.error = error
  }
}

describe('Scheduler', () => {
  it('registers a cron schedule and exposes nextRun', () => {
    const recorder = new MemoryRecorder()
    const scheduler = new Scheduler(recorder)
    scheduler.register('usage-recompute', () => {})

    scheduler.schedule('usage-recompute', { cron: '0 */1 * * *', enabled: true })

    expect(scheduler.nextRun('usage-recompute')).toBeInstanceOf(Date)
    scheduler.stopAll()
  })

  // cron 가지는 그 식의 다음 시각으로 타이머를 건다 — 간격 타이머로 바뀌면 시각이 달라진다.
  it('cron 스케줄의 다음 실행은 cron 식이 정한 시각이다', () => {
    vi.useFakeTimers()
    try {
      vi.setSystemTime(new Date(2026, 0, 6, 9, 20, 0))
      const scheduler = new Scheduler(new MemoryRecorder())
      scheduler.register('usage-recompute', () => {})
      scheduler.schedule('usage-recompute', { cron: '0 */1 * * *', enabled: true })
      expect(scheduler.nextRun('usage-recompute')?.getTime()).toBe(
        new Date(2026, 0, 6, 10, 0, 0).getTime()
      )
      scheduler.stopAll()
    } finally {
      vi.useRealTimers()
    }
  })

  // 0179 — cron 검증은 `infra/cron` 이 소유한다(구 `cron-validate.ts` 재노출 셸 제거).
  // 잘못된 표현식이 조용히 등록되면 그 잡은 영영 발화하지 않으므로 등록 시점에 던져야 한다.
  it('잘못된 cron 표현식은 등록 시점에 거부한다', () => {
    const scheduler = new Scheduler(new MemoryRecorder())
    scheduler.register('usage-recompute', () => {})

    expect(() =>
      scheduler.schedule('usage-recompute', { cron: 'not a cron', enabled: true })
    ).toThrow()
    expect(scheduler.nextRun('usage-recompute')).toBeNull()
    scheduler.stopAll()
  })

  it('records success and error runs', async () => {
    let now = 100
    const recorder = new MemoryRecorder()
    const scheduler = new Scheduler(recorder, () => now++)
    scheduler.register('usage-recompute', () => {})
    scheduler.register('failing', () => {
      throw new Error('boom')
    })

    await scheduler.runNow('usage-recompute')
    await scheduler.runNow('failing')

    expect(recorder.rows).toMatchObject([
      { jobKey: 'usage-recompute', status: 'success', error: null },
      { jobKey: 'failing', status: 'error', error: 'boom' }
    ])
  })

  it('records skipped when the same job overlaps', async () => {
    const recorder = new MemoryRecorder()
    let release: (() => void) | undefined
    const scheduler = new Scheduler(recorder)
    scheduler.register(
      'usage-recompute',
      () =>
        new Promise<void>((resolve) => {
          release = resolve
        })
    )

    const first = scheduler.runNow('usage-recompute')
    await scheduler.runNow('usage-recompute')
    release?.()
    await first

    expect(recorder.rows.map((r) => r.status)).toEqual(['success', 'skipped'])
  })

  it('disposes scheduled jobs and prevents later registration', () => {
    const scheduler = new Scheduler(new MemoryRecorder())
    scheduler.register('usage-recompute', vi.fn())
    scheduler.schedule('usage-recompute', { cron: '0 */1 * * *', enabled: true })

    scheduler.stopAll()

    expect(scheduler.nextRun('usage-recompute')).toBeNull()
    expect(() => scheduler.register('other', vi.fn())).toThrow('Scheduler is disposed')
  })
})

// interval 스펙(0156) — "앱 시작 시각 기준 N시간" 은 cron 으로 표현할 수 없어 별도 경로다.
describe('Scheduler — interval jobs', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('fires repeatedly at the interval, first run one period after scheduling', async () => {
    const action = vi.fn()
    const scheduler = new Scheduler(new MemoryRecorder())
    scheduler.register('update-check', action)

    scheduler.schedule('update-check', { intervalMs: 6 * 60 * 60 * 1000, enabled: true })

    // 시작 직후에는 발화하지 않는다 — 시작 시 1회 확인은 컴포지션 루트가 따로 수행하므로
    // 여기서 즉시 발화하면 부팅 시 두 번 확인하게 된다.
    await vi.advanceTimersByTimeAsync(6 * 60 * 60 * 1000 - 1)
    expect(action).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(1)
    expect(action).toHaveBeenCalledTimes(1)

    await vi.advanceTimersByTimeAsync(12 * 60 * 60 * 1000)
    expect(action).toHaveBeenCalledTimes(3)

    scheduler.stopAll()
  })

  it('does not schedule when disabled, and unschedules a previously enabled job', async () => {
    const action = vi.fn()
    const scheduler = new Scheduler(new MemoryRecorder())
    scheduler.register('update-check', action)

    scheduler.schedule('update-check', { intervalMs: 1000, enabled: false })
    await vi.advanceTimersByTimeAsync(5000)
    expect(action).not.toHaveBeenCalled()
    expect(scheduler.nextRun('update-check')).toBeNull()

    scheduler.schedule('update-check', { intervalMs: 1000, enabled: true })
    await vi.advanceTimersByTimeAsync(1000)
    expect(action).toHaveBeenCalledTimes(1)

    scheduler.schedule('update-check', { intervalMs: 1000, enabled: false })
    await vi.advanceTimersByTimeAsync(5000)
    expect(action).toHaveBeenCalledTimes(1)

    scheduler.stopAll()
  })

  it('stopAll clears the interval timer', async () => {
    const action = vi.fn()
    const scheduler = new Scheduler(new MemoryRecorder())
    scheduler.register('update-check', action)
    scheduler.schedule('update-check', { intervalMs: 1000, enabled: true })

    scheduler.stopAll()
    await vi.advanceTimersByTimeAsync(10_000)

    expect(action).not.toHaveBeenCalled()
  })

  it('rejects a non-positive or non-integer interval', () => {
    const scheduler = new Scheduler(new MemoryRecorder())
    scheduler.register('update-check', vi.fn())

    expect(() => scheduler.schedule('update-check', { intervalMs: 0 })).toThrow(
      'Invalid scheduler interval'
    )
    expect(() => scheduler.schedule('update-check', { intervalMs: -1000 })).toThrow(
      'Invalid scheduler interval'
    )
    expect(() => scheduler.schedule('update-check', { intervalMs: 1.5 })).toThrow(
      'Invalid scheduler interval'
    )
    scheduler.stopAll()
  })

  it('records interval runs and skips an overlapping run', async () => {
    const recorder = new MemoryRecorder()
    const scheduler = new Scheduler(recorder)
    let release: (() => void) | undefined
    scheduler.register(
      'update-check',
      () =>
        new Promise<void>((resolve) => {
          release = resolve
        })
    )
    scheduler.schedule('update-check', { intervalMs: 1000, enabled: true })

    await vi.advanceTimersByTimeAsync(1000)
    await vi.advanceTimersByTimeAsync(1000)
    release?.()
    await vi.advanceTimersByTimeAsync(0)

    expect(recorder.rows.map((r) => r.jobKey)).toEqual(['update-check', 'update-check'])
    expect(recorder.rows[1]).toMatchObject({
      status: 'skipped',
      error: 'Previous run is still active'
    })

    scheduler.stopAll()
  })

  // 회귀: applySettings 는 무관한 설정 쓰기(lastSessionId 등)마다 불린다. 스펙이 그대로인데도
  // 재생성하면 카운트다운이 매번 0으로 돌아가 주기가 영영 오지 않는다.
  it('re-applying an unchanged spec does not restart the countdown', async () => {
    const action = vi.fn()
    const scheduler = new Scheduler(new MemoryRecorder())
    scheduler.register('update-check', action)
    const spec = { enabled: true, intervalMs: 6 * 60 * 60 * 1000 } as const

    scheduler.schedule('update-check', spec)
    await vi.advanceTimersByTimeAsync(4 * 60 * 60 * 1000)
    scheduler.schedule('update-check', { ...spec }) // 값은 같고 참조만 다른 스펙
    await vi.advanceTimersByTimeAsync(2 * 60 * 60 * 1000)

    expect(action).toHaveBeenCalledTimes(1)

    scheduler.stopAll()
  })

  // 0336 D-003 — 업데이트 확인은 설정이 아니라 6시간 고정 주기다. 설정 재적용(설정 저장 경로)이 주기를
  // 끄거나 다시 세지 않는다.
  it('applySettings keeps the update check on a fixed 6-hour interval regardless of settings', async () => {
    const usage = vi.fn()
    const update = vi.fn()
    const scheduler = new Scheduler(new MemoryRecorder())
    scheduler.register('usage-recompute', usage)
    scheduler.register('update-check', update)

    scheduler.applySettings({ usageRecompute: { enabled: false, cron: '0 */1 * * *' } })

    expect(scheduler.nextRun('usage-recompute')).toBeNull()
    await vi.advanceTimersByTimeAsync(UPDATE_CHECK_INTERVAL_MS - 1)
    expect(update).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(update).toHaveBeenCalledTimes(1)

    scheduler.applySettings({ usageRecompute: { enabled: true, cron: '0 */1 * * *' } })
    await vi.advanceTimersByTimeAsync(UPDATE_CHECK_INTERVAL_MS)
    expect(update).toHaveBeenCalledTimes(2)
    expect(UPDATE_CHECK_INTERVAL_MS).toBe(6 * 60 * 60 * 1000)

    scheduler.stopAll()
  })
})

describe('scheduler failure transition reporting', () => {
  afterEach(() => {
    setRootLogger(null)
    vi.restoreAllMocks()
  })
  it('reports first failure and failure after success, but logs every failed run', async () => {
    const log = { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn(), child: () => log }
    setRootLogger(log)
    const publish = vi.spyOn(errorReportHub, 'publish').mockImplementation(() => {})
    const action = vi
      .fn()
      .mockRejectedValueOnce(new Error('one'))
      .mockRejectedValueOnce(new Error('two'))
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error('three'))
    const scheduler = new Scheduler(new MemoryRecorder())
    scheduler.register('usage-fetch', action)
    for (let i = 0; i < 4; i++) await scheduler.runNow('usage-fetch')
    expect(log.error).toHaveBeenCalledTimes(3)
    expect(publish.mock.calls.map(([r]) => r.detail)).toEqual([
      'usage-fetch: one',
      'usage-fetch: three'
    ])
    scheduler.stopAll()
  })
})
