import type { ProviderReportedTelemetry } from '../../../../shared/ipc'
import type { HarnessEvent } from '../../common/harness-event'
import type { OpenCodeEvent } from './client'
import {
  OpenCodeTextFeed,
  type OpenCodeAssistantMessage,
  type OpenCodeMessage,
  type OpenCodeTextPart,
  type OpenCodeToolPart
} from './text-feed'
import { normalizeOpenCodeTool } from './tools'

export type OpenCodeEventOf<T extends OpenCodeEvent['type']> = Extract<OpenCodeEvent, { type: T }>

/** 도구 호출 하나. `runId`는 앱에 알리는 번호다. */
export interface OpenCodeToolCall {
  runId: string
  /** 서버의 도구 이름 */
  name: string
  input: Record<string, unknown>
  status: 'running' | 'completed' | 'error'
  result: string
  metadata: Readonly<Record<string, unknown>>
  startedAt: number
}

interface Tool extends OpenCodeToolCall {
  messageID: string
  announced: boolean
}

/** 답변의 내용. 하위 작업의 것은 부모 세션에 도구 호출 번호를 달아 알린다. */
type ContentEvent = Extract<
  HarnessEvent,
  {
    type:
      | 'message.delta'
      | 'message.completed'
      | 'message.reasoning.delta'
      | 'message.reasoning'
      | 'tool.call.started'
      | 'tool.call.completed'
  }
>

type Step = Pick<OpenCodeAssistantMessage, 'model' | 'finish' | 'cost' | 'tokens'>

/**
 * 세션 하나의 답변 하나. 서버의 이벤트와 다시 읽은 메시지를 하네스 이벤트로 바꾼다.
 * 같은 것이 두 번 와도(연결이 끊긴 뒤 다시 읽으면 겹친다) 한 번만 내보낸다.
 */
export class OpenCodeAnswer {
  private readonly feed: OpenCodeTextFeed
  /** 조각이 나갔고 끝나지 않은 본문 — 메시지마다 */
  private readonly open = new Map<string, Set<string>>()
  private readonly finished = new Set<string>()
  private readonly tools = new Map<string, Tool>()
  private readonly steps = new Map<string, Step>()

  constructor(
    private readonly deps: {
      /** 앱에 알리는 세션 */
      sessionId: string
      /** 하위 작업이면 그 세션과 그것을 띄운 도구 호출 */
      child?: { sessionID: string; runId: string }
      read(): Promise<readonly OpenCodeMessage[]>
      /** 도구 호출의 시작과 끝은 그 호출과 함께 온다. */
      emit(event: HarnessEvent, call?: OpenCodeToolCall): void
      /** 도구 호출이 진행됐다. */
      progress(call: OpenCodeToolCall): void
      /** 다시 읽은 것 중 답변이 아닌 메시지 */
      message?(message: Exclude<OpenCodeMessage, OpenCodeAssistantMessage>): void
    }
  ) {
    this.feed = new OpenCodeTextFeed({
      read: deps.read,
      emit: (part, text) => this.text(part, text),
      ended: (part, text) => this.complete(part, text),
      other: (message, tool) => {
        if (message.type !== 'assistant') deps.message?.(message)
        else if (tool) this.snapshot(message, tool)
        else this.steps.set(message.id, message)
      }
    })
  }

  /** 다시 읽는 중이면 끝나는 약속. 그동안 온 이벤트는 그 뒤에 넘겨야 한다. */
  get reading(): Promise<void> | undefined {
    return this.feed.busy ? this.feed.settled() : undefined
  }

  /** 마지막 모델 호출의 메시지와 끝난 이유 */
  get last(): { messageID: string; finish?: string } | undefined {
    const last = [...this.steps].at(-1)
    return last && { messageID: last[0], finish: last[1].finish }
  }

  apply(event: OpenCodeEvent): void {
    if (this.feed.apply(event)) return
    const { type, data } = event
    switch (type) {
      case 'session.step.started':
        this.steps.set(data.assistantMessageID, { model: data.model })
        break
      case 'session.step.streamed':
      case 'session.step.failed':
        this.announce(data.assistantMessageID)
        break
      case 'session.step.ended': {
        const step = this.steps.get(data.assistantMessageID)
        if (step) Object.assign(step, { finish: data.finish, cost: data.cost, tokens: data.tokens })
        break
      }
      case 'session.tool.input.started':
        this.tool(data.assistantMessageID, data.id).name = data.name
        break
      case 'session.tool.called':
        this.call(this.tool(data.assistantMessageID, data.id), data.input, event.created)
        break
      case 'session.tool.progress':
        this.progress(this.tool(data.assistantMessageID, data.id), data.metadata)
        break
      case 'session.tool.success':
      case 'session.tool.failed':
        this.end(
          this.tool(data.assistantMessageID, data.id),
          type === 'session.tool.failed' ? data.error.message : textOf(data.content),
          type === 'session.tool.failed',
          data.metadata,
          event.created
        )
    }
  }

  /** 이벤트를 놓쳤다. */
  resync(): void {
    this.feed.resync()
  }

  /** 더는 내보내지 않는다. */
  close(): void {
    this.feed.close()
  }

  /** 답변 하나의 사용량. 문맥은 마지막 모델 호출의 입력이다. 서버는 캐시에서 읽은 만큼을 입력에서 뺀다. */
  usage(contextWindow: (model: string) => number): ProviderReportedTelemetry | undefined {
    const steps = [...this.steps.values()].filter((step) => step.tokens)
    const last = steps.at(-1)
    if (!last) return undefined
    const sum = (read: (step: Step) => number | undefined): number =>
      steps.reduce((total, step) => total + (read(step) ?? 0), 0)
    const model = `${last.model.providerID}/${last.model.id}`
    const { input, cache } = last.tokens!
    return {
      model,
      inputTokens: sum(({ tokens }) => tokens!.input),
      outputTokens: sum(({ tokens }) => tokens!.output),
      cacheReadTokens: sum(({ tokens }) => tokens!.cache.read),
      cacheCreationTokens: sum(({ tokens }) => tokens!.cache.write),
      costUsd: sum(({ cost }) => cost),
      contextTokens: input + cache.read + cache.write,
      contextWindow: contextWindow(model)
    }
  }

  private emit(event: ContentEvent, call?: OpenCodeToolCall): void {
    const { child } = this.deps
    this.deps.emit(child ? { ...event, parentToolRunId: child.runId } : event, call)
  }

  private text(part: OpenCodeTextPart, text: string): void {
    const open = this.open.get(part.messageID) ?? new Set()
    this.open.set(part.messageID, open.add(partKey(part)))
    const { sessionId } = this.deps
    const type = part.kind === 'text' ? 'message.delta' : 'message.reasoning.delta'
    this.emit({ type, sessionId, delta: { text } })
  }

  private complete(part: OpenCodeTextPart, text: string): void {
    const key = partKey(part)
    if (this.finished.has(key)) return
    this.finished.add(key)
    const { sessionId } = this.deps
    const nativeMessageId = part.messageID
    if (text && part.kind === 'text')
      this.emit({ type: 'message.completed', sessionId, nativeMessageId, message: { text } })
    else if (text) this.emit({ type: 'message.reasoning', sessionId, nativeMessageId, text })
    const open = this.open.get(part.messageID)
    if (open?.delete(key) && !open.size) this.announce(part.messageID)
  }

  private tool(messageID: string, id: string): Tool {
    const key = `${messageID}/${id}`
    let tool = this.tools.get(key)
    if (!tool) {
      const { child } = this.deps
      tool = {
        runId: child ? `${child.sessionID}:${id}` : id,
        messageID,
        name: '',
        input: {},
        status: 'running',
        result: '',
        metadata: {},
        startedAt: 0,
        announced: false
      }
      this.tools.set(key, tool)
    }
    return tool
  }

  private snapshot(message: OpenCodeAssistantMessage, part: OpenCodeToolPart): void {
    const { state, time } = part
    if (state.status === 'streaming') return
    const tool = this.tool(message.id, part.id)
    tool.name = part.name
    this.call(tool, state.input, time.ran ?? time.created)
    if (state.metadata) this.progress(tool, state.metadata)
    if (state.status === 'running') return
    const failed = state.status === 'error'
    this.end(
      tool,
      failed ? state.error.message : textOf(state.content),
      failed,
      state.metadata,
      time.completed ?? time.created
    )
  }

  /** 서버는 도구 앞에 쓴 본문의 끝을 도구 호출보다 늦게 알린다. 그 끝을 먼저 내보낸다. */
  private call(tool: Tool, input: Readonly<Record<string, unknown>>, at: number): void {
    if (tool.startedAt) return
    tool.input = input
    tool.startedAt = at
    if (!this.open.get(tool.messageID)?.size) this.announce(tool.messageID)
  }

  private announce(messageID: string): void {
    const { sessionId } = this.deps
    for (const tool of this.tools.values()) {
      if (tool.messageID !== messageID || tool.announced || !tool.startedAt) continue
      tool.announced = true
      const { name, input } = normalizeOpenCodeTool(tool.name, tool.input)
      this.emit(
        {
          type: 'tool.call.started',
          sessionId,
          nativeMessageId: messageID,
          toolRunId: tool.runId,
          toolName: name,
          args: input,
          providerTool: { name: tool.name, input: tool.input }
        },
        tool
      )
    }
  }

  private progress(tool: Tool, metadata: Readonly<Record<string, unknown>>): void {
    this.announce(tool.messageID)
    if (tool.status !== 'running') return
    tool.metadata = { ...tool.metadata, ...metadata }
    this.deps.progress(tool)
  }

  private end(
    tool: Tool,
    result: string,
    isError: boolean,
    metadata: Readonly<Record<string, unknown>> | undefined,
    at: number
  ): void {
    // 앱이 비정상 종료해 끊긴 앞 답변의 도구다. 서버가 다음 답변을 시작할 때 실패로 적는다.
    if (!tool.name) return
    // 입력을 읽지 못한 호출은 시작 없이 실패한다
    this.call(tool, {}, at)
    this.announce(tool.messageID)
    if (tool.status !== 'running') return
    tool.status = isError ? 'error' : 'completed'
    tool.result = result
    tool.metadata = { ...tool.metadata, ...metadata }
    this.emit(
      {
        type: 'tool.call.completed',
        sessionId: this.deps.sessionId,
        nativeMessageId: tool.messageID,
        toolRunId: tool.runId,
        result,
        isError,
        durationMs: Math.max(0, at - tool.startedAt),
        ...(metadata ? { structuredOutput: metadata } : {})
      },
      tool
    )
  }
}

const partKey = (part: OpenCodeTextPart): string => `${part.messageID}/${part.kind}/${part.ordinal}`

const textOf = (content: readonly { type: string; text?: string }[]): string =>
  content.flatMap((item) => (item.type === 'text' ? [item.text] : [])).join('\n')
