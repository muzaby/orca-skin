import { afterEach, describe, expect, it, vi } from 'vitest'
import { AppErrorReportSchema, type AppErrorReport } from '../../shared/app-error'
import { CHANNELS } from '../../shared/ipc'
import { ERROR_REPORT_SAMPLE } from '../../shared/contract-error-report.testfixture'
import { errorReportHub, reportError } from '../../node/infra/error-report'
import { setRootLogger } from '../../node/infra/log/registry'
import { fakeClient } from '../../node/infra/ipc/client.testfixture'
import {
  setIpcTransport,
  type IpcTransport,
  type InvokeListener
} from '../../node/infra/ipc/transport'
import { installErrorReportSink } from './error-report-sink'
import { registerErrorHandlers } from './handlers/error'

vi.mock('../../node/infra/log', () => ({ flushLogSync: vi.fn(), logDirectory: vi.fn() }))

// 데이터 호스트의 전송과 같은 모양 — 핸들러 표와 지금 열린 창.
const handlers = new Map<string, InvokeListener>()
const sender = fakeClient(42)
const transport: IpcTransport = {
  handle: (channel, listener) => void handlers.set(channel, listener),
  on: () => {},
  clients: () => (sender.isClosed() ? [] : [sender]),
  primaryClient: () => sender
}

// `id` 는 보고마다 새로 만드는 UUID — 표본과는 나머지 필드로 맞춘다.
const wire = (
  report: (typeof ERROR_REPORT_SAMPLE)[keyof typeof ERROR_REPORT_SAMPLE]['report']
): Record<string, unknown> => ({
  ...report,
  id: expect.any(String)
})

afterEach(() => {
  errorReportHub.forget(42)
  errorReportHub.markReady(99)
  errorReportHub.forget(99)
  setRootLogger(null)
  setIpcTransport(null)
})

describe('main → IPC → renderer reporting', () => {
  it('drains an early report through the registered handler, delivers live reports, and forgets destroyed senders', () => {
    const { early, live, afterDestroyed } = ERROR_REPORT_SAMPLE
    const error = vi.fn()
    const log = { error, warn: vi.fn(), info: vi.fn(), debug: vi.fn(), child: () => log }
    setRootLogger(log)
    reportError({ ...early.input, error: new Error(early.input.message) })
    expect(sender.sent).toEqual([])
    setIpcTransport(transport)
    installErrorReportSink()
    registerErrorHandlers()
    const handle = (): AppErrorReport[] =>
      handlers.get(CHANNELS.errorDrain)!({ sender, trusted: true }, undefined) as AppErrorReport[]

    const drained = handle()
    expect(drained).toEqual([wire(early.report)])
    expect(AppErrorReportSchema.safeParse(drained[0]).success).toBe(true)
    expect(handle()).toEqual([])
    expect(sender.watchers()).toBe(1)

    reportError({ ...live.input, error: live.input.message })
    expect(sender.sent).toEqual([
      { channel: CHANNELS.errorReportEvent, payload: wire(live.report) }
    ])
    expect(AppErrorReportSchema.safeParse(sender.sent[0].payload).success).toBe(true)
    expect(error).toHaveBeenCalledTimes(2)

    sender.close()
    reportError({ ...afterDestroyed.input, error: afterDestroyed.input.message })
    expect(sender.sent).toHaveLength(1)
    expect(handle()).toEqual([wire(afterDestroyed.report)])
  })
})
