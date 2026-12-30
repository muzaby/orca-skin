// 0371 — OpenCode 2.x 채널을 ACP 연결 너머에서 보는 대화(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
import { connectAcp, type ConnectedTurn } from '../../common/acp-connection.testfixture'
import { pause, until } from './fake-server.testfixture'

export { pause, until }

export interface Conversation {
  live: ConnectedTurn
  /** 앱이 받은 것을 온 순서대로 짧게 적은 것 */
  lines: string[]
  /** 받은 알림 원본 */
  updates: { sessionId: string; update: { sessionUpdate: string } }[]
  asked: Asked[]
  /** 답하기 전에 앱이 거둔 승인 요청 */
  withdrawn: Asked[]
  readonly sessionId: string
  /** 그 이름의 하위 작업에 마지막으로 알린 능력 */
  child(title: string): { sessionId: string; capabilities?: unknown }
  send(text: string, extra?: object): Promise<{ messageId: string }>
  /** 구간이 n번 끝날 때까지 */
  idles(count: number): Promise<void>
  seen(line: string | RegExp): Promise<void>
  close(): Promise<void>
  ended: Promise<unknown>
}
export interface Asked {
  sessionId: string
  title: string
  toolCallId?: string
}
/** 승인은 고를 선택지의 종류를, 질문은 답(양식의 값)이나 `decline`을 돌려준다. */
export type Decide = (request: Asked) => string | object | Promise<string | object>

type Update = {
  sessionUpdate: string
  state?: string
  stopReason?: string
  messageId?: string
  title?: string
  status?: string
  content?: unknown
}

export function converse(turn: Parameters<typeof connectAcp>[0], decide: Decide): Conversation {
  const lines: string[] = []
  const updates: Conversation['updates'] = []
  const asked: Conversation['asked'] = []
  const withdrawn: Conversation['withdrawn'] = []
  let root = ''
  const text = (content: unknown): string => {
    const blocks = Array.isArray(content) ? content : [content]
    return blocks.map((block) => (block as { text?: string })?.text ?? '').join('')
  }
  const line = (update: Update): string | undefined => {
    switch (update.sessionUpdate) {
      case 'user_message':
        return `user ${text(update.content)}`
      case 'state_update':
        return update.state === 'idle' ? `idle ${update.stopReason ?? ''}`.trim() : update.state
      case 'agent_message_chunk':
        return `text ${text(update.content)}`
      case 'agent_message':
        return `message ${text(update.content)}`
      case 'tool_call_update':
        return update.status ? `tool ${update.title ?? ''} ${update.status}` : undefined
      case 'notice':
        return `notice ${update.title}`
    }
    return undefined
  }
  const live = connectAcp(turn, {
    update: (notification) => {
      const { sessionId, update } = notification as { sessionId: string; update: Update }
      root ||= sessionId
      updates.push({ sessionId, update })
      const shown = line(update)
      if (shown) lines.push(sessionId === root ? shown : `(하위) ${shown}`)
    },
    requestPermission: async (request, signal) => {
      const { sessionId, title, subject, options } = request as unknown as {
        sessionId: string
        title: string
        subject: { toolCall: { toolCallId: string } }
        options: { optionId: string; kind: string }[]
      }
      const question = { sessionId, title, toolCallId: subject.toolCall.toolCallId }
      asked.push(question)
      signal?.addEventListener('abort', () => withdrawn.push(question))
      const kind = await decide(question)
      const option = options.find((item) => item.kind === kind)
      return option
        ? { outcome: { outcome: 'selected', optionId: option.optionId } }
        : { outcome: { outcome: 'cancelled' } }
    },
    createElicitation: async (request) => {
      const { sessionId, message, toolCallId } = request as Record<string, unknown> & {
        sessionId: string
        toolCallId?: string
      }
      const question = { sessionId, title: String(message), toolCallId }
      asked.push(question)
      const content = await decide(question)
      return typeof content === 'object'
        ? { action: 'accept', content: content as Record<string, string> }
        : { action: 'decline' }
    }
  })
  const ended = live.run()
  let key = 0
  const conversation: Conversation = {
    live,
    lines,
    updates,
    asked,
    withdrawn,
    get sessionId() {
      return root
    },
    child: (title) => {
      type Child = { title?: string; sessionId: string; capabilities?: unknown }
      const told = updates.flatMap(({ update }) =>
        update.sessionUpdate === 'subagent_update' ? [update as unknown as Child] : []
      )
      const { sessionId } = told.find((it) => it.title === title)!
      const last = told.findLast(
        (it) => it.sessionId === sessionId && it.capabilities !== undefined
      )
      return { sessionId, capabilities: last?.capabilities }
    },
    send: (text, extra = {}) =>
      live.acp.prompt({
        sessionId: root,
        prompt: [{ type: 'text', text }],
        idempotencyKey: `k${++key}`,
        ...extra
      } as Parameters<typeof live.acp.prompt>[0]) as Promise<{ messageId: string }>,
    idles: async (count) => {
      // 끝 사유가 없는 것은 백그라운드 목록이 바뀌었다는 알림이다
      const read = (): boolean => lines.filter((item) => item.startsWith('idle ')).length >= count
      await until(read, `idle ${count}회`).catch((error) => {
        throw new Error(`${error.message}\n${lines.join('\n')}`)
      })
    },
    seen: async (wanted) => {
      const read = (): boolean =>
        lines.some((item) => (wanted instanceof RegExp ? wanted.test(item) : item === wanted))
      await until(read, String(wanted)).catch((error) => {
        throw new Error(`${error.message}\n${lines.join('\n')}`)
      })
    },
    close: async () => {
      await live.acp.close()
      await ended
    },
    ended
  }
  return conversation
}
