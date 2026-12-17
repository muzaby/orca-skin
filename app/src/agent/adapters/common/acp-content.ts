// 대화 내용 → ACP v2 내용 갱신(ADR-019). 하네스를 모른다 — 두 채널이 어댑터 출력(NormalizedEvent)에서
// 같은 규칙으로 갱신을 만든다. 상태는 셋뿐이다: 열린 메시지 id · 소개한 하위 세션 · 도구 호출이 난 세션.
//
// 규칙:
// - 메시지·생각: 조각은 그 세션·종류의 열린 메시지 id 로 붙고, 완성 이벤트가 같은 id 로 내용을 정한 뒤 닫는다.
//   응답의 끝(사용량 · 오류 · 중단)에서 열린 id 를 버린다. id 는 이 대응이 만든다(하네스 id 는 `_meta`).
// - 도구 호출: toolCallId = toolRunId. 시작은 in_progress, 결과는 completed · failed(오류) · cancelled(실행 안 됨),
//   철회는 cancelled. 갱신은 그 도구가 난 세션으로 간다.
// - 하위 에이전트: 부모 도구 호출 X 안의 일은 하위 세션 `subagent:X` 의 갱신이다. 그 세션의 첫 갱신 전에 X 가 난
//   세션에 `subagent_update` 와 X 의 내용 조각 `{ type: 'session' }` 을 먼저 낸다(ACP 소개 규칙).
//   작업 단계(subagent.task)는 하위 세션의 `state_update` 와 부모 쪽 `subagent_update.state` 거울로 낸다.
// - ACP 필드가 없는 표시 값은 같은 이름의 `_meta["com.orcinus-orca/<필드>"]` 에 원형으로 싣는다.
// - 하네스 입력 삽입·끝·오류는 수명 기계가 낸다. 처리기·창이 만드는 이벤트는 포트 밖이다.

import { randomUUID } from 'node:crypto'
import {
  OO_BACKGROUND_FACT,
  OO_OUTPUT_CAPTURED_UPDATE,
  OO_PROVIDER_MESSAGE,
  OO_SCHEDULES_UPDATE,
  type OoAcpExtensionNotification,
  type OoAcpSessionUpdate,
  type OoProviderRecord
} from './acp-extensions'
import type { BackgroundFact, ProviderMessageEvent } from '../../../shared/background-task'
import type {
  AcpBackgroundWork,
  AcpMeta,
  AcpStateUpdate,
  AcpToolCallStatus,
  AcpToolKind
} from '../../../shared/acp/v2'
import type { NormalizedEvent } from '../../../shared/ipc'
import { withRetractedMeta, withSessionMeta } from '../../../shared/acp-oo-meta'
import { ACP_INTERNAL_ERROR, type AcpLifecycleSignal } from './acp-port'
import { acpChildSession, acpChildToolRun } from '../../../shared/acp-child-session'

const META = 'com.orcinus-orca/'

export { acpChildSession }

const TOOL_KINDS: Record<string, AcpToolKind> = {
  read: 'read',
  notebookread: 'read',
  edit: 'edit',
  multiedit: 'edit',
  write: 'edit',
  notebookedit: 'edit',
  patch: 'edit',
  grep: 'search',
  glob: 'search',
  ls: 'search',
  list: 'search',
  bash: 'execute',
  bashoutput: 'execute',
  webfetch: 'fetch',
  websearch: 'fetch',
  exitplanmode: 'switch_mode',
  enterplanmode: 'switch_mode'
}

/** 도구 이름 → ACP 도구 종류. 대소문자를 가리지 않고, 표에 없으면 other. */
export function acpToolKind(toolName: string): AcpToolKind {
  return TOOL_KINDS[toolName.toLowerCase()] ?? 'other'
}

const defined = (fields: Record<string, unknown>): [string, unknown][] =>
  Object.entries(fields).filter(([, value]) => value !== undefined)

/** 정의된 값만 `com.orcinus-orca/<이름>` 키로 담는다. 하나도 없으면 undefined. */
function meta(fields: Record<string, unknown>): AcpMeta | undefined {
  const entries = defined(fields)
  return entries.length ? Object.fromEntries(entries.map(([k, v]) => [META + k, v])) : undefined
}
const withMeta = <T extends object>(update: T, fields: Record<string, unknown>): T => {
  const value = meta(fields)
  return value ? { ...update, _meta: value } : update
}

/** 작업 단계 → 하위 세션 상태. started 는 running, 정착은 idle(완료 end_turn · 실패 error · 멈춤 cancelled). */
function taskState(
  event: Extract<NormalizedEvent, { type: 'subagent.task' }>
): AcpStateUpdate | undefined {
  if (event.phase === 'started') return { state: 'running' }
  if (event.phase !== 'settled' || !event.status) return undefined
  if (event.status === 'completed') return { state: 'idle', stopReason: 'end_turn' }
  if (event.status === 'stopped') return { state: 'idle', stopReason: 'cancelled' }
  return {
    state: 'idle',
    stopReason: 'error',
    error: { code: ACP_INTERNAL_ERROR, message: event.summary ?? 'subagent failed' }
  }
}

export interface AcpContent {
  /** 한 하네스 신호에서 나온 어댑터 출력 → 보낼 내용 신호(순서 그대로). */
  map(events: readonly NormalizedEvent[]): AcpLifecycleSignal[]
  /**
   * 한 하네스 신호의 백그라운드 이벤트 → 터미널 · 합성 도구 호출 갱신과 채널 세션의 백그라운드 목록(ADR-024).
   * 같은 신호의 `map` 보다 먼저 부른다 — 작업 종류를 먼저 알아야 셸 작업을 하위 세션으로 내지 않는다.
   */
  background(events: readonly (BackgroundFact | ProviderMessageEvent)[]): AcpLifecycleSignal[]
  /**
   * 멈출 수 있는 대상의 하네스 작업(ADR-025) — cancel 능력을 알렸고 아직 끝나지 않은 터미널 · 합성 도구 호출 · 하위 세션만.
   * `foreground` 는 아직 전경인 하위 작업을 띄운 도구 id 다(멈추기 전에 백그라운드로 돌려야 하는 하네스가 있다).
   */
  cancellable(
    target: { terminalId: string } | { toolCallId: string } | { sessionId: string }
  ): { taskId: string; foreground?: string } | undefined
}

type TaskKind = 'terminal' | 'subagent' | 'tool'

/** 작업 종류 — 셸은 터미널, 에이전트는 하위 세션, 그 밖은 합성 도구 호출. 종류가 없고 하위 세션 id 가 있으면 하위 세션. */
function taskKind(taskType: string | undefined, agentId?: string): TaskKind | undefined {
  if (taskType === 'local_bash') return 'terminal'
  if (taskType === 'local_agent') return 'subagent'
  if (taskType) return 'tool'
  return agentId ? 'subagent' : undefined
}
const taskEnded = (status: string | undefined): boolean =>
  status === 'completed' ||
  status === 'failed' ||
  status === 'error' ||
  status === 'killed' ||
  status === 'stopped'
const toolStatusOf = (status: string | undefined): AcpToolCallStatus =>
  status === 'completed'
    ? 'completed'
    : status === 'failed' || status === 'error'
      ? 'failed'
      : 'cancelled'
/** 하네스 도구 호출이 없는 백그라운드 작업에 처리기가 세우는 도구 호출 id. */
export const acpTaskToolCall = (taskId: string): string => `task:${taskId}`

/**
 * 하네스 원본 메시지 기록의 확장 알림(0362 D-007). 처리기는 이것을 `provider.event` 로만 보낸다 — 창으로 가지 않는다.
 * 수명 기계(`createAcpLifecycle`)를 거치지 않는다: 세션이 묶이기 전 메시지도 잃지 않으려고 연결에 바로 보낸다.
 */
export function providerRecordNotification(record: OoProviderRecord): OoAcpExtensionNotification {
  return {
    sessionId: record.sessionId,
    update: {
      sessionUpdate: OO_PROVIDER_MESSAGE,
      providerSessionId: record.sessionId,
      source: record.source,
      raw: record.raw,
      ...(record.interpretationErrors ? { interpretationErrors: record.interpretationErrors } : {})
    }
  }
}

/**
 * 백그라운드 사실의 확장 알림(0362 D-019). 처리기는 받은 차례대로 세션 이벤트(`oo.backgroundFact`)로 발행한다. 수명 기계를
 * 거치지 않는다 — 사실은 목록 · 작업 상태 갱신과 따로 흐르고(0356), 원천 자리가 없다.
 */
export function backgroundFactNotification(fact: BackgroundFact): OoAcpExtensionNotification {
  return {
    sessionId: fact.sessionId,
    update: { sessionUpdate: OO_BACKGROUND_FACT, fact }
  }
}

export function createAcpContent(
  newId: () => string = randomUUID,
  options: { cancel?: boolean } = {}
): AcpContent {
  // 하네스가 작업을 하나씩 멈출 수 있으면 터미널 · 합성 도구 호출 · 하위 세션에 cancel 능력을 알리고 끝에서 거둔다(ADR-025).
  const can = options.cancel === true ? { capabilities: { cancel: {} } } : {}
  const cannot = options.cancel === true ? { capabilities: null } : {}
  const childTask = new Map<string, string>()
  const childDone = new Set<string>()
  const backgrounded = new Set<string>()
  const open = new Map<string, string>()
  const announced = new Set<string>()
  const toolSession = new Map<string, string | undefined>()
  const toolTitle = new Map<string, string>()
  const toolCommand = new Map<string, string>()
  // 백그라운드(ADR-024): 작업 종류 · 작업을 띄운 도구 호출 · 지금 목록의 작업 · 알린 터미널 · 세운 도구 호출 · 마지막 목록.
  const kinds = new Map<string, TaskKind>()
  const taskTool = new Map<string, string>()
  const members = new Map<string, string | undefined>()
  let leveled = false
  const terminals = new Map<string, { command?: string; exited: boolean; referenced: boolean }>()
  const tasks = new Map<string, { final: boolean }>()
  let listed: AcpBackgroundWork[] | undefined
  let out: AcpLifecycleSignal[] = []
  // 지금 대응 중인 어댑터 출력의 번호(배치 안 자리) — 그 사이에 낸 갱신이 그 원천을 가리킨다(0362 · 배달 원천 번호).
  let owner: number | undefined
  const emit = (update: OoAcpSessionUpdate, session?: string): void => {
    const source = owner === undefined ? {} : { owner }
    out.push(
      session
        ? { kind: 'update', update, session, ...source }
        : { kind: 'update', update, ...source }
    )
  }
  // 하위 세션 X 를 처음 쓰기 전에 X 가 난 세션에 소개한다. 반환값은 하위 세션 id.
  const child = (toolRunId: string, title?: string, fallback?: string): string => {
    const id = acpChildSession(toolRunId)
    if (announced.has(id)) return id
    announced.add(id)
    const parent = toolSession.get(toolRunId)
    const name = title ?? toolTitle.get(toolRunId) ?? fallback
    emit(
      {
        sessionUpdate: 'subagent_update',
        sessionId: id,
        ...(name ? { title: name } : {}),
        ...can
      },
      parent
    )
    emit(
      {
        sessionUpdate: 'tool_call_content_chunk',
        toolCallId: toolRunId,
        content: { type: 'session', sessionId: id }
      },
      parent
    )
    return id
  }
  // 터미널 — 처음이면 알리고(명령을 알면 함께), 띄운 도구 호출에 터미널 내용을 한 번 붙인다.
  const terminal = (taskId: string): void => {
    const tool = taskTool.get(taskId)
    const command = tool ? toolCommand.get(tool) : undefined
    let known = terminals.get(taskId)
    if (!known) {
      known = { exited: false, referenced: false, ...(command ? { command } : {}) }
      terminals.set(taskId, known)
      emit({
        sessionUpdate: 'terminal_update',
        terminalId: taskId,
        ...(command ? { command } : {}),
        ...can
      })
    } else if (command && known.command !== command) {
      known.command = command
      emit({ sessionUpdate: 'terminal_update', terminalId: taskId, command })
    }
    if (tool && !known.referenced) {
      known.referenced = true
      emit(
        {
          sessionUpdate: 'tool_call_content_chunk',
          toolCallId: tool,
          content: { type: 'terminal', terminalId: taskId }
        },
        toolSession.get(tool)
      )
    }
  }
  const exited = (taskId: string): void => {
    const known = terminals.get(taskId)
    if (!known || known.exited) return
    known.exited = true
    emit({ sessionUpdate: 'terminal_update', terminalId: taskId, exitStatus: {}, ...cannot })
  }
  // 하네스 도구 호출이 없는 작업 — 도구 호출을 세워 알리고(in_progress), 끝나면 끝 상태로 닫는다.
  const task = (taskId: string, title: string | undefined): void => {
    if (tasks.has(taskId)) return
    tasks.set(taskId, { final: false })
    emit({
      sessionUpdate: 'tool_call_update',
      toolCallId: acpTaskToolCall(taskId),
      title: title ?? taskId,
      kind: 'other',
      status: 'in_progress',
      ...can
    })
  }
  const settle = (taskId: string, status: AcpToolCallStatus): void => {
    const known = tasks.get(taskId)
    if (!known || known.final) return
    known.final = true
    emit({
      sessionUpdate: 'tool_call_update',
      toolCallId: acpTaskToolCall(taskId),
      status,
      ...cannot
    })
  }

  return {
    cancellable(target) {
      if (options.cancel !== true) return undefined
      if ('terminalId' in target) {
        const known = terminals.get(target.terminalId)
        return known && !known.exited ? { taskId: target.terminalId } : undefined
      }
      if ('toolCallId' in target) {
        for (const [taskId, known] of tasks)
          if (acpTaskToolCall(taskId) === target.toolCallId)
            return known.final ? undefined : { taskId }
        return undefined
      }
      const taskId = childTask.get(target.sessionId)
      if (taskId === undefined || childDone.has(target.sessionId)) return undefined
      // 전경 하위 작업은 멈추기 전에 백그라운드로 돌려야 하는 하네스가 있다 — 띄운 도구 id 를 함께 준다.
      const foreground = acpChildToolRun(target.sessionId)
      return backgrounded.has(taskId) || members.has(taskId) ? { taskId } : { taskId, foreground }
    },
    background(events) {
      out = []
      owner = undefined
      for (const event of events) {
        // 원본 메시지는 `providerRecordNotification` 이 따로 보낸다 — 수명 기계를 거치지 않는다(0362 D-007).
        if (event.type === 'provider.message') continue
        if (event.type === 'background.snapshot') {
          // 하네스가 목록(level)을 알리면 그것이 목록이다 — 바꿔 끼운다.
          leveled = true
          members.clear()
          for (const entry of event.tasks) {
            const kind = taskKind(entry.taskType)
            if (kind) kinds.set(entry.taskId, kind)
            if (!entry.ambient) members.set(entry.taskId, entry.description)
          }
          continue
        }
        if (event.type !== 'background.task') continue
        const { taskId, patch } = event
        if (event.toolUseId) taskTool.set(taskId, event.toolUseId)
        if (patch.isBackgrounded === true) backgrounded.add(taskId)
        const kind = taskKind(patch.taskType, patch.agentId)
        if (kind && !kinds.has(taskId)) kinds.set(taskId, kind)
        const ended = taskEnded(patch.status) || event.phase === 'notification'
        if (!leveled) {
          // 목록 신호가 없는 하네스 — 백그라운드 작업의 시작이 넣고 끝이 뺀다.
          if (ended) members.delete(taskId)
          else if (patch.isBackgrounded === true && patch.ambient !== true)
            members.set(taskId, patch.description ?? members.get(taskId))
        }
        const known = kinds.get(taskId)
        if (known === 'terminal' && (members.has(taskId) || terminals.has(taskId))) {
          terminal(taskId)
          if (ended) exited(taskId)
        }
        if (known === 'tool' && ended) settle(taskId, toolStatusOf(patch.status))
      }
      const work: AcpBackgroundWork[] = []
      for (const [taskId, description] of members) {
        const kind = kinds.get(taskId)
        if (kind === 'subagent') {
          const tool = taskTool.get(taskId)
          // 띄운 도구를 아직 모르는 에이전트는 알 때까지 목록에 넣지 않는다(알린 뒤 목록에).
          if (tool) work.push({ type: 'subagent', sessionId: child(tool, description) })
        } else if (kind === 'terminal') {
          terminal(taskId)
          work.push({ type: 'terminal', terminalId: taskId })
        } else if (kind === 'tool') {
          task(taskId, description)
          work.push({ type: 'tool_call', toolCallId: acpTaskToolCall(taskId) })
        }
      }
      // 목록에서 빠지는 작업은 그 전에 끝을 알린다.
      const live = new Set<string>()
      for (const w of work) {
        if (w.type === 'terminal') live.add(`t:${w.terminalId}`)
        else if (w.type === 'tool_call') live.add(`w:${w.toolCallId}`)
      }
      for (const item of listed ?? [])
        if (item.type === 'terminal') {
          if (!live.has(`t:${item.terminalId}`)) exited(item.terminalId)
        } else if (item.type === 'tool_call') {
          if (!live.has(`w:${item.toolCallId}`))
            settle(item.toolCallId.slice('task:'.length), 'cancelled')
        }
      if (listed ? JSON.stringify(listed) !== JSON.stringify(work) : work.length > 0) {
        listed = work
        out.push({ kind: 'background', work })
      }
      return out
    },
    map(events) {
      out = []
      const scope = (parentToolRunId: string | undefined): string | undefined =>
        parentToolRunId ? child(parentToolRunId) : undefined
      const messageId = (kind: string, session: string | undefined): string => {
        const key = `${kind}:${session ?? ''}`
        let id = open.get(key)
        if (!id) {
          id = newId()
          open.set(key, id)
        }
        return id
      }
      const close = (kind: string, session: string | undefined): void => {
        open.delete(`${kind}:${session ?? ''}`)
      }

      for (const [index, event] of events.entries()) {
        owner = index
        switch (event.type) {
          case 'message.delta':
          case 'message.reasoning.delta': {
            const session = scope(event.parentToolRunId)
            const kind = event.type === 'message.delta' ? 'message' : 'thought'
            emit(
              {
                sessionUpdate: kind === 'message' ? 'agent_message_chunk' : 'agent_thought_chunk',
                messageId: messageId(kind, session),
                content: { type: 'text', text: event.delta.text }
              },
              session
            )
            break
          }
          case 'message.completed': {
            const session = scope(event.parentToolRunId)
            const id = messageId('message', session)
            close('message', session)
            emit(
              withMeta(
                {
                  sessionUpdate: 'agent_message' as const,
                  messageId: id,
                  content: [{ type: 'text' as const, text: event.message.text }]
                },
                { nativeMessageId: event.nativeMessageId }
              ),
              session
            )
            break
          }
          case 'message.reasoning': {
            const session = scope(event.parentToolRunId)
            const id = messageId('thought', session)
            close('thought', session)
            emit(
              withMeta(
                {
                  sessionUpdate: 'agent_thought' as const,
                  messageId: id,
                  content: [{ type: 'text' as const, text: event.text }]
                },
                { nativeMessageId: event.nativeMessageId, signature: event.signature }
              ),
              session
            )
            break
          }
          case 'tool.call.started': {
            const session = scope(event.parentToolRunId)
            toolSession.set(event.toolRunId, session)
            const description = (event.args as { description?: unknown } | null)?.description
            if (typeof description === 'string' && description.trim() !== '')
              toolTitle.set(event.toolRunId, description)
            const command = (event.args as { command?: unknown } | null)?.command
            if (typeof command === 'string') toolCommand.set(event.toolRunId, command)
            emit(
              withMeta(
                {
                  sessionUpdate: 'tool_call_update' as const,
                  toolCallId: event.toolRunId,
                  title: event.toolName,
                  name: event.toolName,
                  kind: acpToolKind(event.toolName),
                  status: 'in_progress' as const,
                  rawInput: event.args
                },
                {
                  nativeMessageId: event.nativeMessageId,
                  providerTool: event.providerTool,
                  editPreview: event.editPreview
                }
              ),
              session
            )
            break
          }
          case 'tool.call.completed': {
            const session = event.parentToolRunId
              ? scope(event.parentToolRunId)
              : toolSession.get(event.toolRunId)
            const status: AcpToolCallStatus = event.nonExecution
              ? 'cancelled'
              : event.isError
                ? 'failed'
                : 'completed'
            emit(
              withMeta(
                {
                  sessionUpdate: 'tool_call_update' as const,
                  toolCallId: event.toolRunId,
                  status,
                  rawOutput: event.result
                },
                {
                  nativeMessageId: event.nativeMessageId,
                  durationMs: event.durationMs,
                  subagentMeta: event.subagentMeta,
                  structuredOutput: event.structuredOutput,
                  nonExecution: event.nonExecution
                }
              ),
              session
            )
            break
          }
          case 'tool.call.retracted':
            // 거둔(폴백 재시도) 도구 호출은 cancelled 이되 `_meta` 표지로 실행 안 됨과 가른다(0362 D-013).
            for (const toolRunId of event.toolRunIds)
              emit(
                withRetractedMeta({
                  sessionUpdate: 'tool_call_update',
                  toolCallId: toolRunId,
                  status: 'cancelled'
                }),
                toolSession.get(toolRunId)
              )
            break
          case 'subagent.task': {
            // 셸·그 밖의 작업은 하위 세션이 아니다 — 터미널 · 합성 도구 호출로 간다(background).
            const known = event.taskId ? kinds.get(event.taskId) : undefined
            if (known && known !== 'subagent') break
            const id = child(event.toolUseId, event.description, event.subagentType)
            const parent = toolSession.get(event.toolUseId)
            const task = Object.fromEntries(
              defined({
                phase: event.phase,
                taskId: event.taskId,
                subagentType: event.subagentType,
                description: event.description,
                model: event.model,
                durationMs: event.durationMs,
                toolUses: event.toolUses,
                lastToolName: event.lastToolName,
                status: event.status,
                summary: event.summary,
                runState: event.runState,
                isBackgrounded: event.isBackgrounded,
                background: event.background
              })
            )
            const state = taskState(event)
            if (event.taskId) childTask.set(id, event.taskId)
            // 하위 작업이 끝나면 멈출 대상이 아니다 — cancel 능력을 거둔다.
            const ended = state?.state === 'idle'
            if (ended) childDone.add(id)
            if (state) emit({ sessionUpdate: 'state_update', ...state }, id)
            emit(
              {
                sessionUpdate: 'subagent_update',
                sessionId: id,
                ...(state ? { state } : {}),
                ...(ended ? cannot : {}),
                _meta: { [META + 'task']: task }
              },
              parent
            )
            break
          }
          case 'session.updated':
            // 하네스가 아는 세션 확정 패치는 session_info_update 의 `_meta` 로 싣는다(0362 D-005).
            emit(withSessionMeta({ sessionUpdate: 'session_info_update' as const }, event.patch))
            break
          case 'telemetry':
            open.clear()
            if (event.usage)
              emit(
                withMeta(
                  {
                    sessionUpdate: 'usage_update' as const,
                    ...(event.usage.contextTokens !== undefined
                      ? { used: event.usage.contextTokens }
                      : {}),
                    ...(event.usage.contextWindow !== undefined
                      ? { size: event.usage.contextWindow }
                      : {}),
                    ...(event.usage.costUsd !== undefined
                      ? { cost: { amount: event.usage.costUsd, currency: 'USD' } }
                      : {})
                  },
                  { usage: event.usage }
                )
              )
            break
          case 'error':
          case 'turn.aborted':
            open.clear()
            break
          case 'session.compacted':
            emit(
              withMeta(
                {
                  sessionUpdate: 'compaction_update' as const,
                  compactionId: newId(),
                  status: 'completed' as const
                },
                {
                  nativeMessageId: event.nativeMessageId,
                  trigger: event.trigger,
                  preTokens: event.preTokens,
                  postTokens: event.postTokens
                }
              )
            )
            break
          case 'session.schedules':
            emit({
              sessionUpdate: OO_SCHEDULES_UPDATE,
              schedules: event.schedules,
              ...(event.pendingWakeup !== undefined ? { pendingWakeup: event.pendingWakeup } : {})
            })
            break
          case 'output.captured':
            emit({
              sessionUpdate: OO_OUTPUT_CAPTURED_UPDATE,
              ...(event.toolRunId ? { toolCallId: event.toolRunId } : {}),
              ...(event.artifact ? { artifact: event.artifact } : {})
            })
            break
          default:
            break
        }
      }
      owner = undefined
      return out
    }
  }
}
