// 0362 IT-02 — 어댑터가 내는 옛 이벤트의 필드는 모두 ACP 자리(표준 필드 · `_meta` · 확장 갱신)에서 되읽힌다.
// 읽기 규칙은 이 파일의 표가 정본이다(0362 §10-A). 표에 없는 필드는 EXCLUDED 의 근거가 있어야 한다 — 필드가 늘면
// 표본 타입(Required)이 typecheck 에서, 어댑터가 새 종류를 내면 종류 대조가 실행에서 깨진다.
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { NormalizedEvent } from '../../../shared/ipc'
import { acpChildSession, acpChildToolRun } from '../../../shared/acp-child-session'
import { createAcpContent } from './acp-content'
import { OO_OUTPUT_CAPTURED_UPDATE, OO_SCHEDULES_UPDATE } from './acp-extensions'

type Kind = NormalizedEvent['type']
type Of<K extends Kind> = Extract<NormalizedEvent, { type: K }>
type Update = Record<string, unknown> & {
  sessionUpdate: string
  _meta?: Record<string, unknown>
}
type Sent = { update: Update; session?: string }
/** 봉투 필드를 뺀 전 필드 표본 — 필드가 늘면 typecheck 가 깨진다. */
type Full<K extends Kind> = Required<Omit<Of<K>, 'sessionId' | 'messageKey' | 'messageKeySource'>> &
  Pick<Of<K>, Extract<keyof Of<K>, 'sessionId'>>

const KINDS = [
  'artifact.published',
  'chat.activity',
  'error',
  'input.echo',
  'input.received',
  'message.cancelled',
  'message.committed',
  'message.completed',
  'message.delta',
  'message.queued',
  'message.reasoning',
  'message.reasoning.delta',
  'message.submitted',
  'output.captured',
  'permission.requested',
  'permission.resolved',
  'response.boundary',
  'session.compacted',
  'session.schedules',
  'session.updated',
  'subagent.task',
  'telemetry',
  'tool.call.completed',
  'tool.call.retracted',
  'tool.call.started',
  'turn.aborted',
  'turn.ended',
  'turn.retrying',
  'worktree.preparing'
] as const satisfies readonly Kind[]
type Unlisted = Exclude<Kind, (typeof KINDS)[number]>
const allListed: Unlisted extends never ? true : Unlisted = true

/** 모든 종류에서 빼는 필드 — 어댑터 출력의 사실이 아니다. */
const ENVELOPE: Record<string, string> = {
  sessionId: '알림 봉투 — 수명 기계가 묶은 채널 세션 id(IT-03 · IT-04 가 본다)',
  messageKey: '송신기가 붙인다 — 어댑터는 싣지 않는다(D-012)',
  messageKeySource: '송신기가 붙인다 — 어댑터는 싣지 않는다(D-012)'
}
/** 종류별로 빼는 필드와 근거. */
const EXCLUDED: Partial<Record<Kind, Record<string, string>>> = {
  telemetry: {
    userMessageUuid: '읽는 생산 소스 없음(어댑터 밖 grep 0)',
    userMessageUuids: '읽는 생산 소스 없음(어댑터 밖 grep 0)',
    queuedTurnCount: '읽는 생산 소스 없음(어댑터 밖 grep 0)'
  },
  'tool.call.completed': { artifact: '어댑터가 싣지 않는다 — 처리기가 붙인다' },
  'output.captured': { responseId: '어댑터가 싣지 않는다 — 처리기가 붙인다' }
}
/** 내용 대응이 아니라 수명 기계 갱신이 싣는 종류 — 확인하는 시험. */
const LIFECYCLE: Partial<Record<Kind, string>> = {
  error: '구간을 닫는 idle `state_update` 의 `_meta` error · failure — IT-03 · IT-04',
  'input.received': '`user_message` messageId · content · `_meta` origin(D-014) — 0354 보호 시험',
  'input.echo': '삽입 `user_message` messageId — 0354 보호 시험',
  'turn.aborted': 'idle 끝 사유 cancelled — reason 을 읽는 생산 소스 없음(0350 보호 시험)'
}
const RETIRED: Partial<Record<Kind, string>> = {
  'turn.ended': '끝은 idle 이다(ADR-015) — 읽는 생산 소스 없음'
}

const oo = (update: Update, name: string): unknown => update._meta?.[`com.orcinus-orca/${name}`]
const defined = (value: Record<string, unknown>): Record<string, unknown> =>
  Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined))
const pick = (sent: Sent[], test: (update: Update) => boolean): Sent[] =>
  sent.filter(({ update }) => test(update))
const one = (sent: Sent[], test: (update: Update) => boolean): Sent => {
  const found = pick(sent, test)
  expect(found).toHaveLength(1)
  return found[0]!
}
const parentOf = (session: string | undefined): string | undefined =>
  session === undefined ? undefined : acpChildToolRun(session)
const text = (update: Update): string => (update.content as { text: string }).text
const firstText = (update: Update): string => (update.content as Array<{ text: string }>)[0]!.text

/** 읽기 규칙 — ACP 갱신만 보고 옛 이벤트의 필드를 되살린다. */
type Row = {
  samples: Array<{
    name: string
    before?: NormalizedEvent[]
    event: NormalizedEvent
  }>
  read(sent: Sent[]): Record<string, unknown>
}

const PARENT = 'toolu_parent'
const startedParent: NormalizedEvent = {
  type: 'tool.call.started',
  sessionId: 's1',
  toolRunId: PARENT,
  toolName: 'Task',
  args: { description: '조사' }
}
const artifact = {
  publicationId: 'pub1',
  artifactFileId: 'file1',
  title: '보고서',
  filename: 'report.md',
  kind: 'markdown' as const,
  category: 'artifact' as const,
  sizeBytes: 10,
  publishedAt: 1
}

const messageDelta: Full<'message.delta'> & { type: 'message.delta' } = {
  type: 'message.delta',
  sessionId: 's1',
  delta: { text: '조각' },
  parentToolRunId: PARENT
}
const reasoningDelta: Full<'message.reasoning.delta'> & {
  type: 'message.reasoning.delta'
} = {
  type: 'message.reasoning.delta',
  sessionId: 's1',
  delta: { text: '생각 조각' },
  parentToolRunId: PARENT
}
const messageCompleted: Full<'message.completed'> & {
  type: 'message.completed'
} = {
  type: 'message.completed',
  sessionId: 's1',
  nativeMessageId: 'msg_1',
  message: { text: '답' },
  parentToolRunId: PARENT
}
const reasoning: Full<'message.reasoning'> & { type: 'message.reasoning' } = {
  type: 'message.reasoning',
  sessionId: 's1',
  nativeMessageId: 'msg_2',
  text: '생각',
  signature: 'sig',
  parentToolRunId: PARENT
}
const toolStarted: Full<'tool.call.started'> & { type: 'tool.call.started' } = {
  type: 'tool.call.started',
  sessionId: 's1',
  nativeMessageId: 'msg_3',
  toolRunId: 'toolu_1',
  toolName: 'Edit',
  args: { file_path: 'a.ts', old_string: 'a', new_string: 'b' },
  providerTool: { name: 'edit', input: { filePath: 'a.ts' } },
  parentToolRunId: PARENT,
  editPreview: { kind: 'diff', hunks: 1 }
}
const toolCancelled: Omit<Full<'tool.call.completed'>, 'artifact'> & {
  type: 'tool.call.completed'
} = {
  type: 'tool.call.completed',
  sessionId: 's1',
  nativeMessageId: 'msg_4',
  toolRunId: 'toolu_1',
  result: '거부됨',
  isError: true,
  durationMs: 12,
  parentToolRunId: PARENT,
  subagentMeta: { model: 'm', durationMs: 3, toolUses: 2 },
  structuredOutput: { ok: false },
  nonExecution: {
    source: 'sdk',
    kind: 'user-rejected',
    userFeedback: '아니요'
  }
}
const retracted: Full<'tool.call.retracted'> & { type: 'tool.call.retracted' } = {
  type: 'tool.call.retracted',
  sessionId: 's1',
  toolRunIds: ['toolu_1', 'toolu_2']
}
const subagent: Full<'subagent.task'> & { type: 'subagent.task' } = {
  type: 'subagent.task',
  sessionId: 's1',
  toolUseId: PARENT,
  phase: 'settled',
  taskId: 'task_1',
  subagentType: 'general-purpose',
  description: '조사',
  model: 'm',
  durationMs: 40,
  toolUses: 3,
  lastToolName: 'Grep',
  status: 'failed',
  summary: '실패 요약',
  runState: 'paused',
  isBackgrounded: true,
  background: true
}
const telemetry: Omit<
  Full<'telemetry'>,
  'userMessageUuid' | 'userMessageUuids' | 'queuedTurnCount'
> & {
  type: 'telemetry'
} = {
  type: 'telemetry',
  sessionId: 's1',
  usage: {
    contextTokens: 100,
    model: 'm',
    inputTokens: 10,
    outputTokens: 5,
    cacheReadTokens: 1,
    cacheCreationTokens: 2,
    costUsd: 0.01,
    durationMs: 9,
    numTurns: 1,
    contextWindow: 200000,
    modelUsage: {}
  }
}
const compacted: Full<'session.compacted'> & { type: 'session.compacted' } = {
  type: 'session.compacted',
  sessionId: 's1',
  nativeMessageId: 'msg_5',
  trigger: 'auto',
  preTokens: 900,
  postTokens: 100
}
const schedules: Full<'session.schedules'> & { type: 'session.schedules' } = {
  type: 'session.schedules',
  sessionId: 's1',
  schedules: [{ id: 'w1', schedule: '*/5 * * * *', recurring: true, prompt: '확인' }],
  pendingWakeup: true
}
const captured: Omit<Full<'output.captured'>, 'responseId'> & {
  type: 'output.captured'
} = {
  type: 'output.captured',
  sessionId: 's1',
  artifact,
  toolRunId: 'toolu_1'
}
const sessionUpdated: Full<'session.updated'> & { type: 'session.updated' } = {
  type: 'session.updated',
  sessionId: 's1',
  patch: {
    backend: 'claude',
    projectId: null,
    projectCreated: false,
    agentKind: 'code',
    model: 'm',
    permissionMode: 'default',
    cwd: 'C:/w',
    worktree: null,
    agentTools: ['Read'],
    cliVersion: '2.0.0'
  }
}

const toolUpdate = (status: string) => (update: Update) =>
  update.sessionUpdate === 'tool_call_update' && update.status === status

const ROWS: Partial<Record<Kind, Row>> = {
  'message.delta': {
    samples: [{ name: '하위 세션 조각', event: messageDelta }],
    read(sent) {
      const { update, session } = one(sent, (u) => u.sessionUpdate === 'agent_message_chunk')
      return defined({
        type: 'message.delta',
        delta: { text: text(update) },
        parentToolRunId: parentOf(session)
      })
    }
  },
  'message.reasoning.delta': {
    samples: [{ name: '하위 세션 생각 조각', event: reasoningDelta }],
    read(sent) {
      const { update, session } = one(sent, (u) => u.sessionUpdate === 'agent_thought_chunk')
      return defined({
        type: 'message.reasoning.delta',
        delta: { text: text(update) },
        parentToolRunId: parentOf(session)
      })
    }
  },
  'message.completed': {
    samples: [{ name: '하위 세션 완성', event: messageCompleted }],
    read(sent) {
      const { update, session } = one(sent, (u) => u.sessionUpdate === 'agent_message')
      return defined({
        type: 'message.completed',
        nativeMessageId: oo(update, 'nativeMessageId'),
        message: { text: firstText(update) },
        parentToolRunId: parentOf(session)
      })
    }
  },
  'message.reasoning': {
    samples: [{ name: '하위 세션 생각', event: reasoning }],
    read(sent) {
      const { update, session } = one(sent, (u) => u.sessionUpdate === 'agent_thought')
      return defined({
        type: 'message.reasoning',
        nativeMessageId: oo(update, 'nativeMessageId'),
        text: firstText(update),
        signature: oo(update, 'signature'),
        parentToolRunId: parentOf(session)
      })
    }
  },
  'tool.call.started': {
    samples: [{ name: '하위 세션 도구 시작', event: toolStarted }],
    read(sent) {
      const { update, session } = one(sent, toolUpdate('in_progress'))
      return defined({
        type: 'tool.call.started',
        nativeMessageId: oo(update, 'nativeMessageId'),
        toolRunId: update.toolCallId,
        toolName: update.name,
        args: update.rawInput,
        providerTool: oo(update, 'providerTool'),
        parentToolRunId: parentOf(session),
        editPreview: oo(update, 'editPreview')
      })
    }
  },
  'tool.call.completed': {
    samples: [
      {
        name: '실행 안 됨(cancelled) — 오류 여부를 `_meta` 로',
        before: [toolStarted],
        event: toolCancelled
      },
      {
        name: '실패',
        before: [{ ...toolStarted, parentToolRunId: undefined }],
        event: {
          type: 'tool.call.completed',
          sessionId: 's1',
          toolRunId: 'toolu_1',
          result: 'x',
          isError: true
        }
      },
      {
        name: '완료',
        before: [{ ...toolStarted, parentToolRunId: undefined }],
        event: {
          type: 'tool.call.completed',
          sessionId: 's1',
          toolRunId: 'toolu_1',
          result: 'ok',
          isError: false
        }
      }
    ],
    read(sent) {
      const { update, session } = one(
        sent,
        (u) => u.sessionUpdate === 'tool_call_update' && u.status !== 'in_progress'
      )
      const isError =
        update.status === 'failed'
          ? true
          : update.status === 'completed'
            ? false
            : oo(update, 'isError')
      return defined({
        type: 'tool.call.completed',
        nativeMessageId: oo(update, 'nativeMessageId'),
        toolRunId: update.toolCallId,
        result: update.rawOutput,
        isError,
        durationMs: oo(update, 'durationMs'),
        parentToolRunId: parentOf(session),
        subagentMeta: oo(update, 'subagentMeta'),
        structuredOutput: oo(update, 'structuredOutput'),
        nonExecution: oo(update, 'nonExecution')
      })
    }
  },
  'tool.call.retracted': {
    samples: [{ name: '거둔 도구 둘', before: [toolStarted], event: retracted }],
    read(sent) {
      const marked = pick(sent, (u) => toolUpdate('cancelled')(u) && oo(u, 'retracted') === true)
      return {
        type: 'tool.call.retracted',
        toolRunIds: marked.map(({ update }) => update.toolCallId)
      }
    }
  },
  'subagent.task': {
    samples: [
      {
        name: '정착(실패 · 백그라운드)',
        before: [startedParent],
        event: subagent
      }
    ],
    read(sent) {
      const { update } = one(
        sent,
        (u) => u.sessionUpdate === 'subagent_update' && oo(u, 'task') !== undefined
      )
      return defined({
        type: 'subagent.task',
        toolUseId: acpChildToolRun(update.sessionId as string),
        ...(oo(update, 'task') as Record<string, unknown>)
      })
    }
  },
  telemetry: {
    samples: [{ name: '사용량 전부', event: telemetry }],
    read(sent) {
      const { update } = one(sent, (u) => u.sessionUpdate === 'usage_update')
      return defined({ type: 'telemetry', usage: oo(update, 'usage') })
    }
  },
  'session.compacted': {
    samples: [{ name: '자동 압축', event: compacted }],
    read(sent) {
      const { update } = one(sent, (u) => u.sessionUpdate === 'compaction_update')
      return defined({
        type: 'session.compacted',
        nativeMessageId: oo(update, 'nativeMessageId'),
        trigger: oo(update, 'trigger'),
        preTokens: oo(update, 'preTokens'),
        postTokens: oo(update, 'postTokens')
      })
    }
  },
  'session.schedules': {
    samples: [{ name: '예약 목록', event: schedules }],
    read(sent) {
      const { update } = one(sent, (u) => u.sessionUpdate === OO_SCHEDULES_UPDATE)
      return defined({
        type: 'session.schedules',
        schedules: update.schedules,
        pendingWakeup: update.pendingWakeup
      })
    }
  },
  'output.captured': {
    samples: [{ name: '산출물', event: captured }],
    read(sent) {
      const { update } = one(sent, (u) => u.sessionUpdate === OO_OUTPUT_CAPTURED_UPDATE)
      return defined({
        type: 'output.captured',
        artifact: update.artifact,
        toolRunId: update.toolCallId
      })
    }
  },
  'session.updated': {
    samples: [{ name: '세션 확정 패치', event: sessionUpdated }],
    read(sent) {
      const { update, session } = one(sent, (u) => u.sessionUpdate === 'session_info_update')
      expect(session).toBeUndefined()
      return defined({ type: 'session.updated', patch: oo(update, 'session') })
    }
  }
}

function expected(event: NormalizedEvent): Record<string, unknown> {
  const skip = { ...ENVELOPE, ...(EXCLUDED[event.type] ?? {}) }
  return defined(
    Object.fromEntries(Object.entries(event).filter(([key]) => !Object.hasOwn(skip, key)))
  )
}

function sentBy(before: NormalizedEvent[], event: NormalizedEvent): Sent[] {
  let n = 0
  const content = createAcpContent(() => `id${++n}`)
  content.map(before)
  return content.map([event]).flatMap((signal) =>
    signal.kind === 'update'
      ? [
          {
            update: signal.update as unknown as Update,
            ...(signal.session ? { session: signal.session } : {})
          }
        ]
      : []
  )
}

function adapterSources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return adapterSources(path)
    return /\.ts$/.test(name) && !/\.test\.|testfixture/.test(name) ? [path] : []
  })
}

describe('0362 IT-02 ACP 자리 — 옛 이벤트 필드를 ACP 만으로 되읽는다', () => {
  it('종류 목록은 옛 이벤트 합집합 전부다', () => {
    expect(allListed).toBe(true)
    expect(new Set(KINDS).size).toBe(KINDS.length)
  })

  it('어댑터 소스가 언급하는 옛 종류는 모두 읽기 규칙 · 수명 기계 · 퇴역 중 한 곳에 있다', () => {
    const adapters = fileURLToPath(new URL('..', import.meta.url))
    const text = adapterSources(adapters)
      .map((path) => readFileSync(path, 'utf8'))
      .join('\n')
    const mentioned = KINDS.filter((kind) => text.includes(`'${kind}'`))
    const placed = (kind: Kind): boolean =>
      ROWS[kind] !== undefined || LIFECYCLE[kind] !== undefined || RETIRED[kind] !== undefined
    expect(mentioned.filter((kind) => !placed(kind))).toEqual([])
    expect(mentioned.length).toBeGreaterThanOrEqual(18)
  })

  for (const [kind, row] of Object.entries(ROWS) as Array<[Kind, Row]>)
    for (const sample of row.samples)
      it(`${kind} — ${sample.name}`, () => {
        expect(sample.event.type).toBe(kind)
        const sent = sentBy(sample.before ?? [], sample.event)
        expect(row.read(sent)).toEqual(expected(sample.event))
      })

  it('하위 세션 id 는 부모 도구 id 로 되돌아간다', () => {
    expect(acpChildToolRun(acpChildSession(PARENT))).toBe(PARENT)
  })
})
