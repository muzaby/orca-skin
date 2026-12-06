// 호스트 프로세스의 시작 순서 (0324 4b·4c · AC18′ · AC46 · AC5′).
import { afterEach, describe, expect, it, vi } from 'vitest'

const order: string[] = []
const log = { info: vi.fn(), warn: vi.fn(), error: vi.fn(), child: () => log }
const mocks = vi.hoisted(() => ({
  initLog: vi.fn(),
  closeLog: vi.fn(),
  flushLogSync: vi.fn(),
  setStallThread: vi.fn(),
  startLoopStallMonitor: vi.fn(),
  reportError: vi.fn()
}))

vi.mock('../infra/log', () => ({
  initLog: mocks.initLog,
  closeLog: mocks.closeLog,
  flushLogSync: mocks.flushLogSync
}))
vi.mock('../infra/perf/stall-monitor', () => ({
  setStallThread: mocks.setStallThread,
  startLoopStallMonitor: mocks.startLoopStallMonitor
}))
vi.mock('../infra/error-report', () => ({ reportError: mocks.reportError }))

import { hostEnvironment, setHostEnvironment } from '../infra/host-environment'
import { testHostEnvironment } from '../infra/host-environment.testfixture'
import { hasIpcTransport, ipcTransport, setIpcTransport } from '../infra/ipc/transport'
import { setShellServices, shellServices } from '../infra/shell-services'
import {
  runHostProcess,
  startHostProcess,
  type HostAssembly,
  type HostProcessContext
} from './host-process'
import { hostEnvironmentArg, type ParentPort } from './host-runtime'

const flush = async (): Promise<void> => {
  for (let i = 0; i < 10; i++) await Promise.resolve()
}

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
function setup(
  name: 'data-host' | 'agent-host',
  start: () => Promise<{ type: 'ready' }> = async () => ({ type: 'ready' }),
  serving?: () => Promise<void>
) {
  order.length = 0
  mocks.initLog.mockImplementation((process: string) => {
    order.push(`log:${process}`)
    return log
  })
  mocks.setStallThread.mockImplementation((thread: string) => void order.push(`thread:${thread}`))
  mocks.startLoopStallMonitor.mockImplementation(
    (thread: string) => void order.push(`monitor:${thread}`)
  )
  const posted: unknown[] = []
  const parent: ParentPort = { postMessage: (message) => posted.push(message), on: () => {} }
  const exit = vi.fn()
  const environment = testHostEnvironment()
  let context: HostProcessContext | undefined
  let onError: ((kind: 'rejection' | 'exception', error: unknown) => void) | undefined
  const assembly: HostAssembly = {
    start: vi.fn(() => {
      order.push('start')
      return start() as never
    }),
    attachPeer: vi.fn(),
    shutdown: vi.fn(),
    ...(serving ? { serving } : {})
  }
  const created = runHostProcess({
    name,
    parent,
    argv: ['node', 'entry.js', hostEnvironmentArg(environment)],
    exit,
    create: (given) => {
      // 조립을 만드는 시점에 환경·전송·셸 서비스가 이미 서 있어야 한다.
      order.push(
        `create:env=${hostEnvironment().userData === environment.userData}:transport=${hasIpcTransport()}`
      )
      context = given
      return assembly
    },
    onProcessError: (listener) => {
      onError = listener
    }
  })
  return {
    created,
    assembly,
    posted,
    exit,
    environment,
    context: () => context!,
    onError: () => onError!
  }
}

afterEach(() => {
  setHostEnvironment(null)
  setIpcTransport(null)
  setShellServices(null)
  vi.clearAllMocks()
})

describe('호스트 프로세스 시작', () => {
  it.each(['data-host', 'agent-host'] as const)(
    '%s — 환경 → 로그 → 멈춤 계측 → 전송 → 조립 순서로 서고, 시작이 끝나면 준비를 한 번 알린다',
    async (name) => {
      const h = setup(name)
      expect(order).toEqual([
        `log:${name}`,
        `thread:${name}`,
        `monitor:${name}`,
        'create:env=true:transport=true',
        'start'
      ])
      // 이벤트 루프 멈춤 계측은 그 호스트 이름으로 한 번만 시작한다(AC5′).
      expect(mocks.startLoopStallMonitor).toHaveBeenCalledExactlyOnceWith(name)
      expect(h.created).toBe(h.assembly)
      expect(ipcTransport()).toBe(h.context().transport)
      expect(shellServices()).toBe(h.context().shell)
      expect(h.posted).toEqual([])
      await flush()
      expect(h.posted).toEqual([{ type: 'ready' }])
      expect(h.exit).not.toHaveBeenCalled()
    }
  )

  // 0324 — 셸은 준비 직후 창 포트를 넘긴다. 조립이 요청을 처리할 수 있기 전(에이전트 호스트는 첫 설정
  // 사본 전)에 온 창 요청은 기다렸다가 처리한다.
  it('창 요청은 조립의 serving 이 끝난 뒤 처리된다', async () => {
    let open!: () => void
    const serving = vi.fn(() => new Promise<void>((resolve) => (open = resolve)))
    const h = setup('agent-host', undefined, serving)
    expect(serving).toHaveBeenCalledOnce()
    const handler = vi.fn(() => 'catalog')
    h.context().transport.handle('oo:x', handler)
    const posted: unknown[] = []
    let deliver: (data: unknown) => void = () => {}
    h.context().transport.connect(
      {
        post: (message) => posted.push(message),
        onMessage: (listener) => (deliver = listener),
        onClose: () => {},
        start: () => {},
        close: () => {}
      },
      { clientId: 1, trusted: true }
    )
    deliver({ kind: 'invoke', id: 1, channel: 'oo:x' })
    await flush()
    expect(handler).not.toHaveBeenCalled()
    expect(posted).toEqual([])
    open()
    await flush()
    expect(posted).toEqual([{ kind: 'result', id: 1, ok: true, value: 'catalog' }])
  })

  it('준비 메시지는 조립이 돌려준 것 그대로다 — 데이터 호스트의 UI 언어 사본이 실린다', async () => {
    const ready = { type: 'ready' as const, mirror: { uiLocale: 'en' } }
    const h = setup('data-host', async () => ready)
    await flush()
    expect(h.posted).toEqual([ready])
  })

  it('시작이 던지면 준비를 알리지 않고 로그를 비운 뒤 종료 코드 1로 끝낸다', async () => {
    const failure = new Error('db locked')
    const h = setup('data-host', async () => {
      throw failure
    })
    await flush()
    expect(h.posted).toEqual([])
    expect(log.error).toHaveBeenCalledWith('host.start.failed', failure, { host: 'data-host' })
    expect(mocks.flushLogSync).toHaveBeenCalledOnce()
    expect(h.exit).toHaveBeenCalledExactlyOnceWith(1)
  })

  // 조립 생성자가 설정 사본처럼 아직 없는 것을 읽어 던지면, 전역 예외 처리기가 삼켜 준비 없이 멈췄다(r1.15).
  it('조립 생성이 던지면 준비를 알리지 않고 로그를 비운 뒤 종료 코드 1로 끝낸다', () => {
    const failure = new Error('settings copy not received')
    const posted: unknown[] = []
    const exit = vi.fn()
    mocks.initLog.mockImplementation(() => log)
    expect(() =>
      runHostProcess({
        name: 'agent-host',
        parent: { postMessage: (message) => posted.push(message), on: () => {} },
        argv: ['node', 'entry.js', hostEnvironmentArg(testHostEnvironment())],
        exit,
        create: () => {
          throw failure
        }
      })
    ).toThrow(failure)
    expect(posted).toEqual([])
    expect(log.error).toHaveBeenCalledWith('host.start.failed', failure, {
      host: 'agent-host',
      stage: 'create'
    })
    expect(mocks.flushLogSync).toHaveBeenCalledOnce()
    expect(exit).toHaveBeenCalledExactlyOnceWith(1)
  })

  it('조립이 셸에 보내는 메시지는 부모 포트로 간다', () => {
    const h = setup('data-host')
    h.context().toShell({ type: 'peer.ensure' })
    expect(h.posted).toEqual([{ type: 'peer.ensure' }])
  })

  it.each([
    ['rejection', 'app.unhandled.rejection'],
    ['exception', 'app.uncaught.exception']
  ] as const)('전역 %s 는 오류 보고 1건으로 남기고 로그를 비운다', (kind, event) => {
    const h = setup('agent-host')
    const error = new Error('boom')
    h.onError()(kind, error)
    expect(mocks.reportError).toHaveBeenCalledExactlyOnceWith({
      event,
      scope: 'app',
      title: 'unexpected',
      level: 'error',
      error
    })
    expect(mocks.flushLogSync).toHaveBeenCalledOnce()
  })
})

describe('startHostProcess 진입점 배선', () => {
  const originalArgv = process.argv
  const proc = process as unknown as { parentPort?: ParentPort }
  const originalParentPort = proc.parentPort
  let baselineRejections: NodeJS.UnhandledRejectionListener[] = []
  let baselineExceptions: NodeJS.UncaughtExceptionListener[] = []

  const snapshotListeners = (): void => {
    baselineRejections = process.listeners('unhandledRejection')
    baselineExceptions = process.listeners('uncaughtException')
  }

  afterEach(() => {
    process.argv = originalArgv
    if (originalParentPort === undefined) {
      delete proc.parentPort
    } else {
      proc.parentPort = originalParentPort
    }
    for (const listener of process.listeners('unhandledRejection')) {
      if (!baselineRejections.includes(listener)) {
        process.off('unhandledRejection', listener)
      }
    }
    for (const listener of process.listeners('uncaughtException')) {
      if (!baselineExceptions.includes(listener)) {
        process.off('uncaughtException', listener)
      }
    }
    vi.restoreAllMocks()
  })

  it.each(['data-host', 'agent-host'] as const)(
    '%s — process.parentPort·argv·exit·전역 예외 구독을 runHostProcess 에 연결한다',
    async (name) => {
      snapshotListeners()
      mocks.initLog.mockImplementation(() => log)
      const posted: unknown[] = []
      proc.parentPort = { postMessage: (message) => posted.push(message), on: () => {} }
      const environment = testHostEnvironment()
      process.argv = ['node', 'entry.js', hostEnvironmentArg(environment)]
      const exitSpy = vi.spyOn(process, 'exit').mockImplementation((() => undefined) as never)
      const assembly: HostAssembly = {
        start: async () => ({ type: 'ready' }),
        attachPeer: vi.fn(),
        shutdown: vi.fn()
      }

      const created = startHostProcess(name, () => assembly)
      expect(created).toBe(assembly)
      expect(hostEnvironment().userData).toBe(environment.userData)
      await flush()
      expect(posted).toEqual([{ type: 'ready' }])
      expect(exitSpy).not.toHaveBeenCalled()

      const addedRejection = process
        .listeners('unhandledRejection')
        .find((listener) => !baselineRejections.includes(listener))
      const addedException = process
        .listeners('uncaughtException')
        .find((listener) => !baselineExceptions.includes(listener))
      expect(addedRejection).toBeTypeOf('function')
      expect(addedException).toBeTypeOf('function')

      const reason = new Error('unhandled-reason')
      addedRejection!(reason, Promise.resolve())
      expect(mocks.reportError).toHaveBeenCalledWith({
        event: 'app.unhandled.rejection',
        scope: 'app',
        title: 'unexpected',
        level: 'error',
        error: reason
      })

      const boom = new Error('uncaught-boom')
      addedException!(boom, 'uncaughtException')
      expect(mocks.reportError).toHaveBeenCalledWith({
        event: 'app.uncaught.exception',
        scope: 'app',
        title: 'unexpected',
        level: 'error',
        error: boom
      })
      expect(mocks.flushLogSync).toHaveBeenCalledTimes(2)
    }
  )

  it('조립 시작 실패 시 process.exit(1) 을 호출한다', async () => {
    snapshotListeners()
    mocks.initLog.mockImplementation(() => log)
    proc.parentPort = { postMessage: () => {}, on: () => {} }
    process.argv = ['node', 'entry.js', hostEnvironmentArg(testHostEnvironment())]
    const exitSpy = vi.spyOn(process, 'exit').mockImplementation((() => undefined) as never)

    startHostProcess('data-host', () => ({
      start: async () => {
        throw new Error('boot failed')
      },
      attachPeer: vi.fn(),
      shutdown: vi.fn()
    }))

    await flush()
    expect(exitSpy).toHaveBeenCalledExactlyOnceWith(1)
  })
})
