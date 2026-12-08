import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AppErrorReport } from '../../../../shared/app-error'
import { ERROR_REPORT_SAMPLE } from '../../../../shared/contract-error-report.testfixture'
import { errorToastStore } from './errorToastStore'
import { connectMainErrorReports } from './mainErrorBridge'

afterEach(() => {
  for (const { id } of errorToastStore.getState().toasts) errorToastStore.getState().dismiss(id)
  vi.unstubAllGlobals()
})

// 데이터 호스트가 창에 주는 보고(계약 표본)를 창이 받는 방식 — 가짜 다리(`drain`·`onReport`)로 넣는다.
function connect(drained: AppErrorReport[]): {
  push: (report: AppErrorReport) => void
  connected: Promise<() => void>
} {
  let onReport: ((report: AppErrorReport) => void) | undefined
  const connected = connectMainErrorReports({
    onReport: (fn) => {
      onReport = fn
      return () => {
        onReport = undefined
      }
    },
    drain: async () => drained
  })
  return { push: (report) => onReport?.(report), connected }
}

describe('main error report → toast', () => {
  it('shows the drained report with its target, adds a live report on top, and does not log main reports again', async () => {
    const { early, live } = ERROR_REPORT_SAMPLE
    const rendererLog = vi.fn()
    vi.stubGlobal('window', { oo: { log: { error: rendererLog } } })
    const { push, connected } = connect([early.report])
    const disconnect = await connected
    expect(errorToastStore.getState().toasts).toHaveLength(1)
    expect(errorToastStore.getState().toasts[0].detail).toBe(early.report.detail)
    expect(errorToastStore.getState().toasts[0].target).toEqual(early.report.target)

    push(live.report)
    expect(errorToastStore.getState().toasts).toHaveLength(2)
    expect(errorToastStore.getState().toasts[0].detail).toBe(live.report.detail)
    expect(errorToastStore.getState().toasts[0].target).toEqual(live.report.target)
    // 같은 보고가 통지와 drain 으로 두 번 와도 한 번만 보인다.
    push(live.report)
    expect(errorToastStore.getState().toasts).toHaveLength(2)
    expect(rendererLog).not.toHaveBeenCalled()
    disconnect()
  })

  it('shows a report that was held while the window was closed on the next drain, without a target', async () => {
    const { afterDestroyed } = ERROR_REPORT_SAMPLE
    vi.stubGlobal('window', { oo: { log: { error: vi.fn() } } })
    const { connected } = connect([afterDestroyed.report])
    const disconnect = await connected
    expect(errorToastStore.getState().toasts.map((toast) => toast.detail)).toEqual([
      afterDestroyed.report.detail
    ])
    expect(errorToastStore.getState().toasts[0].target).toBeUndefined()
    disconnect()
  })
})
