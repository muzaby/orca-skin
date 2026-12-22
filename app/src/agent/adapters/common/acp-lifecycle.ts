// ACP v2 수명 기계 — 어댑터가 하네스 신호를 넣으면 ACP `session/update`(user_message · state_update)를
// 규칙대로 내고 prompt 의 삽입 응답을 푼다(ADR-017). 하네스를 모른다 — 신호는 하네스별 대응이 만든다.
//
// 규칙(ACP v2 prompt lifecycle):
// - 삽입: messageId 마다 user_message 한 번. 그 뒤에 그 messageId 를 기다리던 prompt 가 풀린다.
// - foreground: idle → running → (승인 대기) requires_action → running → idle. 같은 상태는 다시 내지 않는다.
// - 끝: running·requires_action 에서만 idle 을 낸다. cancel 요청 뒤의 끝은 오류여도 cancelled 다.
// - 세션 id 를 정하기 전 갱신은 순서대로 모았다가 정할 때 보낸다. 하위 세션의 내용 갱신도 같은 줄에 선다.
// - 닫기: 진행 중이면 idle(cancelled), 삽입을 기다리던 prompt 는 요청 취소(-32800)로 거부한다.

import { randomUUID } from 'node:crypto'
import { isOoAcpExtension, type OoAcpSessionUpdate } from './acp-extensions'
import { SEGMENT_META } from '../../../shared/session-segment'
import type {
  AcpError,
  AcpPromptResponse,
  AcpSessionUpdate,
  AcpStopReason
} from '../../../shared/acp/v2'
import type { AcpBackgroundWork } from '../../../shared/acp/v2'
import type { ClassifiedError } from '../../../shared/ipc'
import { errorOfMeta, OO_NATIVE_MESSAGE_META, withErrorMeta, withFailureMeta } from './acp-oo-meta'
import {
  ACP_ORIGIN_META,
  ACP_REQUEST_CANCELLED,
  AcpPortError,
  type AcpClientPort,
  type AcpLifecycleSignal
} from './acp-port'

export type AcpForegroundState = 'idle' | 'running' | 'requires_action'

export interface AcpLifecycle {
  readonly state: AcpForegroundState
  /** 세션 id 를 정한다. 정하기 전 갱신은 이때 순서대로 보내고, 바뀌면 뒤 갱신부터 새 id 다. */
  bind(sessionId: string): void
  apply(signal: AcpLifecycleSignal): void
  /** 이 messageId 의 삽입을 기다린다. 이미 삽입됐으면 바로 풀린다. */
  inserted(messageId: string): Promise<AcpPromptResponse>
  /** cancel 요청 — 진행 중인 foreground 의 다음 끝을 cancelled 로 보고한다. idle 이면 아무것도 하지 않는다. */
  cancelRequested(): void
  /**
   * 사용자 응답 요청을 낸다(ADR-023) — `session` 이 없으면 채널 세션이다. 세션을 정하기 전이면 정해질 때까지
   * 기다린다. 채널 세션의 요청이 나가 있는 동안 requires_action 이고, 하위 세션의 요청은 상태를 바꾸지 않는다.
   */
  request<T>(session: string | undefined, send: (sessionId: string) => Promise<T>): Promise<T>
  /** 채널이 닫힌다. 뒤 신호는 버린다. */
  close(): void
  /** 세션을 정하지 못한 채 닫힌 채널의 분류된 실패 — 보낼 세션이 없어 갱신으로 내지 못했다. 닫은 뒤에만 찬다. */
  readonly unbound: readonly ClassifiedError[]
}

type Waiter = { resolve(response: AcpPromptResponse): void; reject(error: unknown): void }
type WithMetaUpdate = { sessionUpdate?: unknown; _meta?: Record<string, unknown> | null }
type UserMessage = Extract<AcpSessionUpdate, { sessionUpdate: 'user_message' }>

/**
 * 하네스 신호 한 묶음을 차례로 적용한다. 본문 없이 끝난 응답(로컬 명령 · running 전 중단)은 구간이 열린 적이 없으므로 빈
 * 구간으로 알린다 — 처리기는 구간의 끝만 턴의 끝으로 읽는다. 실패가 함께 있으면 그 실패를 싣는 idle 이 끝이다.
 */
export function applyAcpSignals(
  lifecycle: Pick<AcpLifecycle, 'apply'>,
  signals: readonly AcpLifecycleSignal[]
): void {
  const has = (kind: AcpLifecycleSignal['kind']): boolean =>
    signals.some((signal) => signal.kind === kind)
  if (has('ended') && !has('failed')) lifecycle.apply({ kind: 'running' })
  for (const signal of signals) lifecycle.apply(signal)
}

const notInserted = (): AcpPortError =>
  new AcpPortError({ code: ACP_REQUEST_CANCELLED, message: '채널이 닫혀 삽입되지 않았다' })

export function createAcpLifecycle(
  client?: AcpClientPort,
  sessionId = '',
  newId: () => string = randomUUID
): AcpLifecycle {
  let bound = sessionId
  // 지금 running 구간의 id — idle 에서 running 으로 들어갈 때 정하고, 구간을 닫는 idle 에 싣는다.
  let segment: string | undefined
  const withSegment = <T extends object>(update: T): T =>
    segment
      ? {
          ...update,
          _meta: { ...(update as { _meta?: object })._meta, [SEGMENT_META]: segment }
        }
      : update
  let state: AcpForegroundState = 'idle'
  let cancelling = false
  let closed = false
  const blocked = new Set<string>()
  const seen = new Set<string>()
  const waiters = new Map<string, Waiter[]>()
  const held: { update: OoAcpSessionUpdate; session?: string }[] = []
  const binding: { resolve(sessionId: string): void; reject(error: unknown): void }[] = []
  let requests = 0
  // 아직 싣지 않은 분류된 실패(0362) — 받은 차례대로 idle 하나에 하나씩 싣는다.
  const failures: Extract<AcpLifecycleSignal, { kind: 'failed' }>[] = []
  const withFailure = <T extends WithMetaUpdate>(update: T): T => {
    const failure = failures.shift()
    if (!failure) return update
    const { error, responseInputIds, nativeMessageId } = failure
    const ids = {
      ...(responseInputIds?.length ? { responseInputIds } : {}),
      ...(nativeMessageId ? { nativeMessageId } : {})
    }
    const carried = withErrorMeta(update, error)
    return (Object.keys(ids).length > 0 ? withFailureMeta(carried, ids) : carried) as T
  }
  // idle 에서 남은 실패마다 idle 을 다시 알린다 — 끝 사유 없이(지금 끝난 턴이 없다: 화면 · 저장이 끝으로 세지 않는다).
  const announceFailures = (): void => {
    while (failures.length > 0)
      send(
        withBackground(
          withFailure({ sessionUpdate: 'state_update' as const, state: 'idle' as const })
        )
      )
  }
  // 백그라운드 목록 — 처음 알린 뒤로는 모든 state_update 가 싣는다(ADR-024). 알리기 전에는 싣지 않는다(not reported).
  let background: AcpBackgroundWork[] | undefined
  const withBackground = <T extends object>(update: T): T =>
    background ? { ...update, background } : update

  const send = (update: OoAcpSessionUpdate, session?: string): void => {
    if (!bound) {
      held.push({ update, session })
      return
    }
    try {
      const sessionId = session ?? bound
      if (isOoAcpExtension(update)) client?.extension?.({ sessionId, update })
      else client?.update({ sessionId, update })
    } catch {
      // client 는 던지지 않는다는 계약이다. 던져도 하네스 흐름은 멈추지 않는다.
    }
  }
  const enter = (next: 'running' | 'requires_action'): void => {
    if (state === next) return
    if (state === 'idle') segment = newId()
    state = next
    send(withBackground(withSegment({ sessionUpdate: 'state_update' as const, state: next })))
  }
  const end = (stopReason: AcpStopReason, error?: AcpError): void => {
    if (state === 'idle') return
    state = 'idle'
    blocked.clear()
    const update: AcpSessionUpdate = cancelling
      ? { sessionUpdate: 'state_update', state: 'idle', stopReason: 'cancelled' }
      : stopReason === 'error'
        ? { sessionUpdate: 'state_update', state: 'idle', stopReason, error }
        : { sessionUpdate: 'state_update', state: 'idle', stopReason }
    cancelling = false
    send(withBackground(withSegment(withFailure(update))))
    segment = undefined
    announceFailures()
  }

  const unbound: ClassifiedError[] = []

  const machine: AcpLifecycle = {
    get state() {
      return state
    },
    unbound,
    bind(id) {
      if (!id) return
      bound = id
      for (const { update, session } of held.splice(0)) send(update, session)
      for (const waiter of binding.splice(0)) waiter.resolve(id)
    },
    apply(signal) {
      if (closed) return
      switch (signal.kind) {
        case 'inserted': {
          if (seen.has(signal.messageId)) return
          seen.add(signal.messageId)
          const update: UserMessage = { sessionUpdate: 'user_message', messageId: signal.messageId }
          if (signal.content) update.content = signal.content
          if (signal.origin)
            update._meta = {
              [ACP_ORIGIN_META]: signal.origin,
              ...(signal.nativeMessageId
                ? { [OO_NATIVE_MESSAGE_META]: signal.nativeMessageId }
                : {})
            }
          send(update)
          for (const waiter of waiters.get(signal.messageId) ?? [])
            waiter.resolve({ messageId: signal.messageId })
          waiters.delete(signal.messageId)
          return
        }
        case 'running':
          if (state === 'idle') enter('running')
          return
        case 'blocked':
          if (state === 'idle') enter('running')
          blocked.add(signal.key)
          enter('requires_action')
          return
        case 'unblocked':
          if (blocked.delete(signal.key) && blocked.size === 0) enter('running')
          return
        case 'ended':
          end(signal.stopReason, signal.error)
          return
        case 'failed':
          failures.push(signal)
          if (state === 'idle') announceFailures()
          return
        case 'update':
          send(signal.update, signal.session)
          return
        case 'background':
          // 같은 목록이면 알리지 않는다. 바뀌면 지금 상태를 다시 알린다 — 상태 전이가 아니다(idle 이면 끝 사유 없이).
          if (JSON.stringify(background) === JSON.stringify(signal.work)) return
          background = signal.work
          send({ sessionUpdate: 'state_update', state, background } as AcpSessionUpdate)
      }
    },
    inserted(messageId) {
      if (seen.has(messageId)) return Promise.resolve({ messageId })
      if (closed) return Promise.reject(notInserted())
      return new Promise<AcpPromptResponse>((resolve, reject) => {
        waiters.set(messageId, [...(waiters.get(messageId) ?? []), { resolve, reject }])
      })
    },
    cancelRequested() {
      cancelling = state !== 'idle'
    },
    async request(session, sendRequest) {
      if (closed) throw notInserted()
      const channel =
        bound || (await new Promise<string>((resolve, reject) => binding.push({ resolve, reject })))
      const sessionId = session ?? channel
      if (sessionId !== channel) return sendRequest(sessionId)
      const key = `request:${++requests}`
      machine.apply({ kind: 'blocked', key })
      try {
        return await sendRequest(sessionId)
      } finally {
        machine.apply({ kind: 'unblocked', key })
      }
    },
    close() {
      end('cancelled')
      closed = true
      for (const { update } of held.splice(0)) {
        const error = errorOfMeta((update as WithMetaUpdate)._meta)
        if (error) unbound.push(error)
      }
      for (const waiter of binding.splice(0)) waiter.reject(notInserted())
      for (const waiter of [...waiters.values()].flat()) waiter.reject(notInserted())
      waiters.clear()
    }
  }
  return machine
}
