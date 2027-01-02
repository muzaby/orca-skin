import type { Event, Part, AssistantMessage } from '@opencode-ai/sdk/v2'
import type { ProviderReportedTelemetry } from '../../../../shared/ipc'
import type { HarnessEvent } from '../../common/harness-event'
import { lastOpenCodeStep, openCodeContextWindow, openCodeStepContext } from './context-usage'
import { classifyOpenCodeError } from './errors'

function reportedCount(value: number | undefined): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : 0
}

const TOOL_NAMES: Record<string, string> = {
  read: 'Read',
  write: 'Write',
  edit: 'Edit',
  bash: 'Bash',
  glob: 'Glob',
  grep: 'Grep',
  webfetch: 'WebFetch',
  websearch: 'WebSearch',
  task: 'Task',
  todowrite: 'TodoWrite',
  question: 'AskUserQuestion',
  skill: 'Skill'
}

export function normalizeOpenCodeTool(
  name: string,
  input: Record<string, unknown>
): {
  name: string
  input: Record<string, unknown>
} {
  const mapped = { ...input }
  if ('filePath' in input) mapped.file_path = input.filePath
  if ('oldString' in input) mapped.old_string = input.oldString
  if ('newString' in input) mapped.new_string = input.newString
  if ('replaceAll' in input) mapped.replace_all = input.replaceAll
  if (name === 'task') mapped.subagent_type = input.subagent_type ?? input.agent
  return { name: TOOL_NAMES[name] ?? name, input: mapped }
}

/** Per-turn state. Repeated snapshots cannot duplicate persisted parts or usage. */
export class OpenCodeEventMapper {
  private readonly messages = new Map<string, 'assistant' | 'user'>()
  private readonly texts = new Map<
    string,
    { type: 'text' | 'reasoning'; text: string; messageID: string }
  >()
  private readonly completed = new Set<string>()
  private readonly startedTools = new Set<string>()
  private readonly finishedTools = new Set<string>()
  private readonly usage = new Map<string, AssistantMessage>()
  private readonly seenEvents = new Set<string>()
  private readonly promptMessages = new Set<string>()
  private readonly retiredMessages = new Set<string>()
  private readonly retiredPrompts = new Set<string>()
  private promptCreatedAt: number | undefined
  private aborted = false
  terminal = false
  sawAssistant = false

  constructor(
    readonly sessionId: string,
    private readonly promptId?: string,
    private readonly config: Record<string, unknown> = {}
  ) {
    if (promptId) this.promptMessages.add(promptId)
  }

  ownsMessage(id: string): boolean {
    return this.messages.get(id) === 'assistant' && !this.retiredMessages.has(id)
  }

  acceptPrompt(id: string): void {
    if (!this.terminal) {
      this.promptMessages.add(id)
      return
    }
    for (const prompt of this.promptMessages) this.retiredPrompts.add(prompt)
    this.promptMessages.clear()
    this.promptMessages.add(id)
    this.terminal = false
    this.aborted = false
    this.sawAssistant = false
    this.texts.clear()
    this.usage.clear()
    this.promptCreatedAt = undefined
  }

  map(event: Event): HarnessEvent[] {
    if (this.terminal) return []
    const props = event.properties
    if (!('sessionID' in props) || props.sessionID !== this.sessionId) return []
    if (event.id && this.seenEvents.has(event.id)) return []
    if (event.id) this.seenEvents.add(event.id)
    switch (event.type) {
      case 'message.updated': {
        const message = event.properties.info
        if (this.retiredMessages.has(message.id) || this.retiredPrompts.has(message.id)) return []
        // A resumed session may still emit updates for an earlier turn. Synthetic
        // user messages created by compaction after this prompt remain in scope.
        if (this.promptId) {
          if (message.role === 'user') {
            if (this.promptMessages.has(message.id)) this.promptCreatedAt = message.time.created
            if (
              this.promptCreatedAt !== undefined &&
              message.time.created >= this.promptCreatedAt
            ) {
              this.promptMessages.add(message.id)
            }
          } else if (!this.promptMessages.has(message.parentID)) return []
        }
        this.messages.set(message.id, message.role)
        if (message.role !== 'assistant') return []
        this.sawAssistant = true
        this.usage.set(message.id, message)
        if (message.error?.name === 'MessageAbortedError') {
          this.aborted = true
          return []
        }
        if (message.error) {
          this.terminal = true
          return [
            {
              type: 'error',
              sessionId: this.sessionId,
              responseInputIds: [message.parentID],
              nativeMessageId: message.id,
              error: classifyOpenCodeError(message.error)
            }
          ]
        }
        return []
      }
      case 'message.part.updated':
        return this.part(event.properties.part)
      case 'message.part.delta': {
        const p = event.properties
        if (!this.ownsMessage(p.messageID) || p.field !== 'text' || this.completed.has(p.partID))
          return []
        const current = this.texts.get(p.partID)
        if (!current) return []
        current.text += p.delta
        return [
          {
            type: current.type === 'reasoning' ? 'message.reasoning.delta' : 'message.delta',
            sessionId: this.sessionId,
            delta: { text: p.delta }
          }
        ]
      }
      case 'session.error':
        if (event.properties.error?.name === 'MessageAbortedError') {
          this.aborted = true
          return []
        }
        this.terminal = true
        return [
          {
            type: 'error',
            sessionId: this.sessionId,
            error: classifyOpenCodeError(event.properties.error)
          }
        ]
      case 'session.compacted':
        return [{ type: 'session.compacted', sessionId: this.sessionId }]
      default:
        return []
    }
  }

  private part(part: Part): HarnessEvent[] {
    if (!this.ownsMessage(part.messageID)) return []
    this.sawAssistant = true
    if (part.type === 'text' || part.type === 'reasoning') {
      if (this.completed.has(part.id)) return []
      const previous = this.texts.get(part.id)?.text ?? ''
      this.texts.set(part.id, { type: part.type, text: part.text, messageID: part.messageID })
      const events: HarnessEvent[] = []
      if (part.text.startsWith(previous) && part.text.length > previous.length) {
        events.push({
          type: part.type === 'text' ? 'message.delta' : 'message.reasoning.delta',
          sessionId: this.sessionId,
          delta: { text: part.text.slice(previous.length) }
        })
      }
      if (part.time?.end !== undefined) events.push(...this.finishText(part.id))
      return events
    }
    if (part.type !== 'tool' || part.state.status === 'pending') return []
    const events: HarnessEvent[] = []
    if (!this.startedTools.has(part.callID)) {
      this.startedTools.add(part.callID)
      const normalized = normalizeOpenCodeTool(part.tool, part.state.input)
      events.push({
        type: 'tool.call.started',
        sessionId: this.sessionId,
        nativeMessageId: part.messageID,
        toolRunId: part.callID,
        toolName: normalized.name,
        args: normalized.input,
        providerTool: { name: part.tool, input: part.state.input }
      })
    }
    if (
      (part.state.status === 'completed' || part.state.status === 'error') &&
      !this.finishedTools.has(part.callID)
    ) {
      this.finishedTools.add(part.callID)
      events.push({
        type: 'tool.call.completed',
        sessionId: this.sessionId,
        nativeMessageId: part.messageID,
        toolRunId: part.callID,
        result: part.state.status === 'completed' ? part.state.output : part.state.error,
        isError: part.state.status === 'error',
        durationMs: Math.max(0, part.state.time.end - part.state.time.start),
        ...(part.state.metadata ? { structuredOutput: part.state.metadata } : {})
      })
    }
    return events
  }

  private finishText(id: string): HarnessEvent[] {
    const part = this.texts.get(id)
    if (!part || this.completed.has(id)) return []
    this.completed.add(id)
    if (!part.text) return []
    return part.type === 'text'
      ? [
          {
            type: 'message.completed',
            sessionId: this.sessionId,
            nativeMessageId: part.messageID,
            message: { text: part.text }
          }
        ]
      : [
          {
            type: 'message.reasoning',
            sessionId: this.sessionId,
            nativeMessageId: part.messageID,
            text: part.text
          }
        ]
  }

  finish(): HarnessEvent[] {
    if (this.terminal) return []
    this.terminal = true
    const events = [...this.texts.keys()].flatMap((id) => this.finishText(id))
    const usage: ProviderReportedTelemetry = {
      inputTokens: 0,
      outputTokens: 0,
      cacheReadTokens: 0,
      cacheCreationTokens: 0,
      costUsd: 0
    }
    for (const message of this.usage.values()) {
      this.retiredMessages.add(message.id)
      usage.model = `${message.providerID}/${message.modelID}`
      usage.inputTokens! += reportedCount(message.tokens?.input)
      usage.outputTokens! += reportedCount(message.tokens?.output)
      usage.cacheReadTokens! += reportedCount(message.tokens?.cache?.read)
      usage.cacheCreationTokens! += reportedCount(message.tokens?.cache?.write)
      usage.costUsd! += reportedCount(message.cost)
    }
    const last = lastOpenCodeStep(this.usage.values())
    if (last) usage.model = `${last.providerID}/${last.modelID}`
    usage.contextTokens = openCodeStepContext(last)
    usage.contextWindow = openCodeContextWindow(this.config, usage.model)
    return [
      ...events,
      { type: 'telemetry', sessionId: this.sessionId, usage },
      ...(this.aborted
        ? [
            {
              type: 'turn.aborted' as const,
              sessionId: this.sessionId,
              reason: 'user_cancelled' as const
            }
          ]
        : [])
    ]
  }
}
