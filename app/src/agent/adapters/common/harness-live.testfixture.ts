// 시험 보조 — 사건 묶음을 ACP 갱신으로 내는 어댑터 채널(0362 D-003). 실제 mock 어댑터(`claude/mock.ts`)와 같은
// 경로를 탄다: 사건 → `publishHarnessAcp` → 수명 기계 → 연결된 agent 앱. 턴 호출자(세션 런타임·턴 조립)는 ACP 연결로만 본다.
//
// 사건(`HarnessEvent`)은 어댑터 사설 어휘라 이 보조는 어댑터 쪽 시험 자리에서만 쓴다. 끝 사건(`telemetry`) 하나가 idle 로 닫는다.

import type { LiveTurn } from '../../../node/adapters/common/types'
import { acpAgentApp, createAcpSink } from './acp-connection'
import { createAcpContent } from './acp-content'
import { createAcpLifecycle } from './acp-lifecycle'
import { publishHarnessAcp } from './acp-publish'
import type { HarnessEvent } from './harness-event'

export interface HarnessLive {
  readonly live: LiveTurn
  /** 턴을 연다(running) — 열린 턴이 없으면 끝 사건은 idle 을 내지 않는다. */
  open(): void
  /** 사건 하나를 ACP 갱신으로 낸다(연결 전에 불러도 연결 뒤에 보낸다). */
  emit(event: HarnessEvent): void
  /** 스트림을 끝낸다 — 오류를 주면 `finished` 가 거부된다. */
  finish(error?: Error): void
}

export function harnessLive(sessionId: string, onClose: () => void = () => {}): HarnessLive {
  const acpSink = createAcpSink()
  const lifecycle = createAcpLifecycle(acpSink.sink, sessionId)
  const content = createAcpContent(undefined, { cancel: false })
  // 턴을 먼저 연다 — 끝(idle)은 열린 턴에서만 나간다.
  lifecycle.apply({ kind: 'running' })
  let settle: { resolve(): void; reject(error: Error): void } | undefined
  const finished = new Promise<void>((resolve, reject) => {
    settle = { resolve, reject }
  })
  // 거부가 아무도 기다리지 않을 때 처리되지 않은 거부로 새지 않게 한다.
  finished.catch(() => undefined)
  let closed = false
  const live: LiveTurn = {
    agent: acpAgentApp(
      {
        prompt: async () => {
          throw new Error('harness-live 는 포트 prompt 를 받지 않는다')
        },
        cancel: async () => {}
      },
      (connection) => acpSink.bind(connection)
    ),
    finished,
    close: () => {
      if (closed) return
      closed = true
      onClose()
      settle?.resolve()
    },
    // 장수명 채널 — 후속 턴을 입력 채널에 받는다(0067 · 같은 채널 재사용).
    pushTurn: async () => {
      // 같은 채널의 다음 턴도 연다 — 끝(idle)은 열린 턴에서만 나간다.
      lifecycle.apply({ kind: 'running' })
      return { kind: 'accepted' }
    },
    setPermissionMode: async () => {},
    interrupt: async () => undefined,
    setModel: async () => {},
    stopTask: async () => {},
    backgroundTask: async () => false
  }
  return {
    live,
    open: () => lifecycle.apply({ kind: 'running' }),
    emit: (event) => publishHarnessAcp(lifecycle, content, [event]),
    finish: (error) => {
      if (error) settle?.reject(error)
      else settle?.resolve()
      closed = true
    }
  }
}

/**
 * 사건을 내고 끝나는 한 턴짜리 채널 — 실패면 `finished` 가 그 오류로 거부된다(옛 스트림 throw 자리).
 * 사건은 연결이 열린 뒤 받는 차례대로 간다.
 */
export function scriptedHarnessLive(events: readonly HarnessEvent[], failure?: Error): LiveTurn {
  const h = harnessLive('scripted')
  for (const event of events) h.emit(event)
  h.finish(failure)
  return h.live
}
