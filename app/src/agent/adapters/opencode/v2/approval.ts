import type { ApprovalResolution, PermissionAction } from '../../../../shared/ipc'
import { isRecord } from '../../../../shared/obj'
import type { OpenCodeClient } from './client'
import { openCodeErrorTag } from './errors'
import type { OpenCodeEventOf } from './events'
import { normalizeOpenCodeTool } from './tools'

export type OpenCodePermission = OpenCodeEventOf<'permission.asked'>['data']
export type OpenCodeForm = OpenCodeEventOf<'form.created'>['data']['form']

/** 답하기 전에 서버가 먼저 끝낸 요청 */
const SETTLED: ReadonlySet<string | undefined> = new Set([
  'PermissionNotFoundError',
  'FormNotFoundError',
  'FormAlreadySettledError',
  'SessionNotFoundError'
])
const EXCLUDED =
  'This MCP server was not ready for this message, so its tools are unavailable. Continue without it.'
const UNSUPPORTED = 'This client cannot show this form. Continue without the answer.'

/**
 * 서버가 답을 기다리는 권한과 질문을 앱에 묻고 답을 돌려준다.
 * 권한은 늘 이번 한 번만 허용한다 — 서버에 저장되는 허용은 같은 프로젝트의 다른 대화에도 적용된다.
 */
export class OpenCodeApprovals {
  private readonly seen = new Set<string>()
  private readonly cards = new Map<string, { sessionID: string; card: AbortController }>()

  constructor(
    private readonly deps: {
      client: {
        permission: Pick<OpenCodeClient['permission'], 'reply'>
        session: { form: Pick<OpenCodeClient['session']['form'], 'reply' | 'cancel'> }
      }
      /** 묻는다. `callID`는 그 요청을 낸 도구 호출이다. */
      ask(
        action: PermissionAction,
        from: { sessionID: string; callID?: string },
        signal: AbortSignal
      ): Promise<ApprovalResolution>
      /** 이 세션의 요청을 그만 물을 신호. 이미 풀려 있으면 답하지 않는다. */
      signals(sessionID: string): AbortSignal[]
      autoApprove(): boolean
      /** 이번 질문에서 뺀 MCP 서버의 도구. 자동 수락이어도 허용하지 않는다. */
      excluded(action: string): boolean
      /** 답을 서버에 넘기지 못했다. */
      failed(error: unknown): void
    }
  ) {}

  permission({ id, sessionID, action, resources, metadata, source }: OpenCodePermission): void {
    void this.open(id, sessionID, async (signal) => {
      const reply = (decision: 'once' | 'reject', message?: string): Promise<unknown> =>
        this.deps.client.permission.reply(
          { sessionID, requestID: id, decision, message },
          { signal }
        )
      if (this.deps.excluded(action)) return reply('reject', EXCLUDED)
      if (this.deps.autoApprove()) return reply('once')
      const { behavior } = await this.deps.ask(
        {
          kind: 'tool_approval',
          toolName: normalizeOpenCodeTool(action, {}).name,
          input: { patterns: resources, ...metadata }
        },
        { sessionID, callID: source?.id ?? id },
        signal
      )
      signal.throwIfAborted()
      // 이유를 붙이면 모델이 멈추지 않고 이어 간다
      return reply(behavior === 'allow' ? 'once' : 'reject')
    })
  }

  form({ id, sessionID, fields, metadata }: OpenCodeForm): void {
    const { form } = this.deps.client.session
    void this.open(id, sessionID, async (signal) => {
      if (metadata?.kind !== 'question')
        return form.cancel({ sessionID, formID: id, message: UNSUPPORTED }, { signal })
      const questions = fields.map((field) => {
        const { options = [] } = field as { options?: { label: string; description?: string }[] }
        return {
          header: field.title ?? '',
          question: field.description ?? '',
          multiSelect: field.type === 'multiselect',
          options: options.map(({ label, description = '' }) => ({ label, description }))
        }
      })
      const callID = isRecord(metadata.tool) ? String(metadata.tool.id) : undefined
      const resolution = await this.deps.ask(
        { kind: 'ask_question', request: { requestId: id, questions } },
        { sessionID, callID },
        signal
      )
      signal.throwIfAborted()
      if (resolution.behavior === 'deny') return form.cancel({ sessionID, formID: id }, { signal })
      const input = isRecord(resolution.updatedInput) ? resolution.updatedInput : {}
      const answers = isRecord(input.answers) ? input.answers : {}
      const answer: Record<string, string | string[]> = {}
      fields.forEach((field, index) => {
        const value = answers[questions[index].question]
        if (typeof value === 'string' || Array.isArray(value)) answer[field.key] = value
      })
      return form.reply({ sessionID, formID: id, answer }, { signal })
    })
  }

  /** 서버가 요청을 끝냈다. 떠 있던 카드를 닫고, 보낸 답의 응답도 더 기다리지 않는다. */
  settled(id: string): void {
    this.cards.get(id)?.card.abort()
    this.cards.delete(id)
  }

  /** 연결이 끊겼던 사이에 끝난 요청의 카드를 닫고, 놓친 요청을 묻는다. */
  sync(
    sessionID: string,
    permissions: readonly OpenCodePermission[],
    forms: readonly OpenCodeForm[]
  ): void {
    const waiting = new Set([...permissions, ...forms].map(({ id }) => id))
    for (const [id, card] of this.cards)
      if (card.sessionID === sessionID && !waiting.has(id)) {
        this.settled(id)
        // 앞 답변의 끝을 늦게 읽고 닫았을 수 있다. 서버가 아직 기다리면 다시 묻는다.
        this.seen.delete(id)
      }
    for (const request of permissions) this.permission(request)
    for (const form of forms) this.form(form)
  }

  private async open(
    id: string,
    sessionID: string,
    run: (signal: AbortSignal) => Promise<unknown>
  ): Promise<void> {
    if (this.seen.has(id)) return
    this.seen.add(id)
    const card = new AbortController()
    this.cards.set(id, { sessionID, card })
    const signal = AbortSignal.any([card.signal, ...this.deps.signals(sessionID)])
    try {
      signal.throwIfAborted()
      await run(signal)
    } catch (error) {
      if (!signal.aborted && !SETTLED.has(openCodeErrorTag(error))) this.deps.failed(error)
    } finally {
      if (this.cards.get(id)?.card === card) this.cards.delete(id)
    }
  }
}
