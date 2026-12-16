// 세션 처리기의 ACP 상태(0350 · ADR-018) — 채널이 낸 `session/update` 로 하네스의 foreground 상태를
// 안다. 처리기는 응답 중 판단과 구간의 끝을 이벤트 종류가 아니라 이 상태로 정한다. 갱신은 그대로
// 안쪽 client(그림자 기록기)로도 간다. 구간 수는 처리기 안의 구간 키다 — 창·저장에 싣지 않는다.
// 하위 세션(`subagent_update` 로 소개된 세션)의 `state_update` 는 그 하위 세션의 상태라 세지 않는다(ADR-019).

import type { OoAcpExtensionNotification } from '../../adapters/common/acp-extensions'
import type { AcpUpdateSessionNotification } from '../../../shared/acp/v2'
import { segmentOf } from '../../../shared/session-segment'
import { ACP_ORIGIN_META, type AcpClientPort } from '../../adapters/common/acp-port'

/** `unknown` 은 아직 어느 어댑터도 내지 않는다(H3b) — idle 이 아니므로 응답 중으로 본다. */
export type AcpForeground = 'idle' | 'running' | 'requires_action' | 'unknown'

export interface AcpSessionState extends AcpClientPort {
  /** 하네스가 마지막으로 알린 foreground 상태. 채널이 없으면 `idle`. */
  readonly foreground: AcpForeground
  /** running·requires_action 에서 idle 로 바뀐 횟수 — 끝난 구간 수. */
  readonly endedSegments: number
  /** 채널 세션 상태 갱신(`_meta`)이 마지막으로 실은 구간 id(0360 R6). */
  readonly currentSegment: string | undefined
  /** 채널 세션이 마지막으로 알린 설정 옵션의 지금 값(configId → 값, ADR-020). 채널이 없으면 비어 있다. */
  readonly config: ReadonlyMap<string, string>
  /** 설정 옵션을 알린 채널 세션의 id — 처리기가 `set_config_option` 에 싣는다. */
  readonly configSession: string | undefined
  /** 확장 갱신은 상태를 바꾸지 않고 안쪽 client 로만 넘긴다. */
  extension(notification: OoAcpExtensionNotification): void
  /** 채널이 내려가면 상태를 `idle` 로 되돌리고 설정 옵션을 비운다. 끝난 구간 수는 바꾸지 않는다. */
  reset(): void
  /**
   * 하네스 작업 id → 멈출 ACP 대상(ADR-025). 채널이 cancel 능력을 알렸고 아직 끝나지 않은 터미널(id = 작업 id) · 합성 도구
   * 호출(`task:<작업 id>`) · 하위 세션(작업 `_meta` 의 taskId)만. 없으면 undefined.
   */
  cancelTarget(taskId: string): AcpCancelTarget | undefined
  /** 도구 호출이 난 세션(그 도구 호출의 갱신을 본 세션). 모르면 채널 세션. */
  toolCallSession(toolCallId: string): string | undefined
}

export type AcpCancelTarget =
  | { kind: 'terminal'; sessionId: string; terminalId: string }
  | { kind: 'tool_call'; sessionId: string; toolCallId: string }
  | { kind: 'session'; sessionId: string }

/**
 * 채널 세션의 삽입 관찰(0354 · ADR-022) — 출처 `_meta` 가 없는 `user_message`(처리기가 보낸 prompt 의 삽입)를 받은
 * 그 자리에서 부른다. 하위 세션과 하네스 입력(출처 `_meta`, D-004 — 지금 길)은 부르지 않는다.
 */
export interface AcpSessionObservers {
  onInserted?(sessionId: string, messageId: string): void
}

export function createAcpSessionState(
  inner: AcpClientPort,
  observers: AcpSessionObservers = {}
): AcpSessionState {
  let foreground: AcpForeground = 'idle'
  let endedSegments = 0
  let currentSegment: string | undefined
  const children = new Set<string>()
  let config: ReadonlyMap<string, string> = new Map()
  let configSession: string | undefined
  let channelSession: string | undefined
  // 멈출 대상 색인(ADR-025) — cancel 능력을 알렸는지와 끝났는지.
  const terminals = new Map<string, { session: string; cancel: boolean; exited: boolean }>()
  const toolCalls = new Map<string, { session: string; cancel: boolean; final: boolean }>()
  const childTasks = new Map<string, { taskId?: string; cancel: boolean; done: boolean }>()
  const index = (notification: AcpUpdateSessionNotification): void => {
    const update = notification.update
    if (update.sessionUpdate === 'terminal_update') {
      const known = terminals.get(update.terminalId) ?? {
        session: notification.sessionId,
        cancel: false,
        exited: false
      }
      if (update.capabilities !== undefined) known.cancel = Boolean(update.capabilities?.cancel)
      if (update.exitStatus) known.exited = true
      terminals.set(update.terminalId, known)
    } else if (update.sessionUpdate === 'tool_call_update') {
      const known = toolCalls.get(update.toolCallId) ?? {
        session: notification.sessionId,
        cancel: false,
        final: false
      }
      if (update.capabilities !== undefined) known.cancel = Boolean(update.capabilities?.cancel)
      if (
        update.status === 'completed' ||
        update.status === 'failed' ||
        update.status === 'cancelled'
      )
        known.final = true
      toolCalls.set(update.toolCallId, known)
    } else if (update.sessionUpdate === 'subagent_update') {
      const known = childTasks.get(update.sessionId) ?? { cancel: false, done: false }
      if (update.capabilities !== undefined) known.cancel = Boolean(update.capabilities?.cancel)
      const task = (update._meta as Record<string, unknown> | null | undefined)?.[
        'com.orcinus-orca/task'
      ] as { taskId?: unknown } | undefined
      if (typeof task?.taskId === 'string') known.taskId = task.taskId
      if (update.state?.state === 'idle') known.done = true
      childTasks.set(update.sessionId, known)
    }
  }
  return {
    cancelTarget(taskId) {
      const terminal = terminals.get(taskId)
      if (terminal?.cancel && !terminal.exited)
        return { kind: 'terminal', sessionId: terminal.session, terminalId: taskId }
      const toolCallId = `task:${taskId}`
      const tool = toolCalls.get(toolCallId)
      if (tool?.cancel && !tool.final)
        return { kind: 'tool_call', sessionId: tool.session, toolCallId }
      for (const [sessionId, child] of childTasks)
        if (child.taskId === taskId && child.cancel && !child.done)
          return { kind: 'session', sessionId }
      return undefined
    },
    toolCallSession(toolCallId) {
      return toolCalls.get(toolCallId)?.session ?? channelSession
    },
    get config() {
      return config
    },
    get configSession() {
      return configSession
    },
    get foreground() {
      return foreground
    },
    get endedSegments() {
      return endedSegments
    },
    get currentSegment() {
      return currentSegment
    },
    reset() {
      foreground = 'idle'
      currentSegment = undefined
      config = new Map()
      configSession = undefined
      channelSession = undefined
      terminals.clear()
      toolCalls.clear()
      childTasks.clear()
    },
    extension(notification) {
      try {
        inner.extension?.(notification)
      } catch {
        // 확장 갱신은 처리기 상태를 바꾸지 않는다. 그림자 기록 실패도 처리기를 멈추지 않는다.
      }
    },
    update(notification: AcpUpdateSessionNotification) {
      const update = notification.update
      if (update.sessionUpdate === 'subagent_update') children.add(update.sessionId)
      if (!children.has(notification.sessionId)) channelSession = notification.sessionId
      index(notification)
      if (
        update.sessionUpdate === 'user_message' &&
        !children.has(notification.sessionId) &&
        update._meta?.[ACP_ORIGIN_META] === undefined
      )
        observers.onInserted?.(notification.sessionId, update.messageId)
      if (update.sessionUpdate === 'state_update' && !children.has(notification.sessionId)) {
        const segment = segmentOf(update._meta)
        if (segment !== undefined) currentSegment = segment
        if (update.state === 'idle' && foreground !== 'idle') endedSegments += 1
        foreground = update.state
      }
      if (
        update.sessionUpdate === 'config_option_update' &&
        !children.has(notification.sessionId)
      ) {
        config = new Map(
          update.configOptions.map((option) => [option.configId, String(option.currentValue)])
        )
        configSession = notification.sessionId
      }
      try {
        inner.update(notification)
      } catch {
        // client 는 던지지 않는다는 계약이다. 그림자 기록 실패가 처리기를 멈추지 않는다.
      }
    }
  }
}
