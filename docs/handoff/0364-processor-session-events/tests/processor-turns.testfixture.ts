// 0364 턴 대본 픽스처(보호 — 설계 턴 작성, 구현자 수정 불가).
//
// Claude 하네스가 내는 SDK 메시지 대본이다. 0359 의 일곱 시나리오가 다루지 않는 길 — 실행되지 않은 도구 · 철회 · 백그라운드
// 작업 · 하네스 자체 입력 · 턴 뒤 자동 응답 · 사용자 중단 · 실패가 끝나는 여러 모양 · Work 구간 — 을 하나씩 지난다.
// 메시지 uuid 는 고정이라 골든과 같은 값이 다시 나온다.
//
// `$` 로 시작하는 항목은 메시지가 아니라 SDK 흉내에 주는 지시다(시험 파일의 `query` 흉내가 읽는다).
//
// 골든은 줄 목록이다 — 행 하나 · 파트 하나가 한 줄이고, 줄은 그 값의 모든 칸을 적는다(`rowLines` · `windowLines`).

import { BACKGROUND_SCENARIOS } from './background-facts.testfixture'

type Json = Record<string, unknown>

/** SDK 흉내에 주는 지시 — 메시지로 내지 않는다. `Error` 를 두면 그 자리에서 스트림이 그 오류로 끝난다. */
export type Directive =
  /** 등록된 `UserPromptSubmit` 훅을 부른다. */
  | { $hook: { prompt: string; source: string; prompt_id?: string } }
  /** 앞 메시지가 모두 처리된 뒤 사용자가 응답을 중단한다. */
  | { $interrupt: true }
  /** 하네스가 `result` 없이 스트림을 닫는다. */
  | { $end: true }

export interface TurnScript {
  /** 대기열 항목 id(사용자 메시지 키의 원천이자 창의 보류 버블 id). */
  id: string
  text: string
  /** 이 입력을 받은 하네스가 차례로 내는 것. `uuid` 는 넘긴 입력의 uuid 다. */
  sdk(uuid: string): Array<Json | Directive | Error>
}

export interface TurnScenario {
  agentKind: 'code' | 'work'
  /** 턴이 끝난 뒤 채널에 남은 일을 입력 없는 듣기 턴으로 받는다. */
  listen?: true
  /** 다음 입력을 보내기 전에 채널이 쉴 때까지 기다린다. */
  settle?: true
  turns: TurnScript[]
}

export const SESSION_ID = 's1'
const FIRST = 'd0000000-0000-4000-8000-000000000001'
const SECOND = 'd0000000-0000-4000-8000-000000000002'

// ── 골든 줄 ────────────────────────────────────────────────────────────────────────────────

const literal = (value: unknown): string => {
  if (typeof value === 'string') return `'${value.replace(/['\\\n]/g, (c) => `\\${c}`)}'`
  if (Array.isArray(value)) return `[${value.map(literal).join(', ')}]`
  if (value && typeof value === 'object')
    return `{${Object.entries(value)
      .map(([key, item]) => `${key}: ${literal(item)}`)
      .join(', ')}}`
  return String(value)
}

/** 메시지는 파트를 뺀 칸 한 줄과 파트마다 한 줄(들여 쓴다). */
const messageLines = ({ parts, ...message }: Json): string[] => [
  `message ${literal(message)}`,
  ...((parts as unknown[]) ?? []).map((part) => `  ${literal(part)}`)
]

/** DB 에 남은 행 — 세션 · 메시지 · 실패 · 산출물 연결 · 사용량. 작업 기록 행은 0363 골든이 본다. */
export function rowLines(rows: Json): string[] {
  const list = (key: string): Json[] => (rows[key] as Json[]) ?? []
  return [
    ...list('sessions').map((row) => `session ${literal(row)}`),
    ...list('messages').flatMap(messageLines),
    ...list('failures').map((row) => `failure ${literal(row)}`),
    ...list('artifacts').map((row) => `artifact ${literal(row)}`),
    ...list('usage').map((row) => `usage ${literal(row)}`)
  ]
}

/** 창에 남은 대화 — 세션 키마다 대화 밖의 칸 한 줄과 메시지. */
export function windowLines(sessions: Json): string[] {
  return Object.entries(sessions).flatMap(([key, value]) => {
    const { messages, ...rest } = value as Json
    return [`${key} ${literal(rest)}`, ...(messages as Json[]).flatMap(messageLines)]
  })
}

// ── SDK 메시지 ─────────────────────────────────────────────────────────────────────────────

const init = (uuid: string, n: string): Json => ({
  type: 'system',
  subtype: 'init',
  session_id: SESSION_ID,
  model: 'm',
  uuid: `${n}-init`,
  user_message_uuids: [uuid]
})
const system = (n: string, subtype: string, extra: Json): Json => ({
  type: 'system',
  subtype,
  session_id: SESSION_ID,
  uuid: `${n}-system`,
  ...extra
})
const assistant = (n: string, content: Json[], extra: Json = {}): Json => ({
  type: 'assistant',
  session_id: SESSION_ID,
  parent_tool_use_id: null,
  uuid: `${n}-assistant`,
  ...extra,
  message: { id: `${n}-msg`, role: 'assistant', content }
})
/** 두 번째 입력부터는 그 입력에 대한 답임을 첫 답이 알린다. */
const answerTo = (uuid: string): Json => ({ user_message_uuids: [uuid] })
const toolResult = (
  n: string,
  toolUseId: string,
  content: string,
  extra: Json = {},
  isError = false
): Json => ({
  type: 'user',
  session_id: SESSION_ID,
  parent_tool_use_id: null,
  uuid: `${n}-user`,
  ...extra,
  message: {
    role: 'user',
    content: [
      {
        type: 'tool_result',
        tool_use_id: toolUseId,
        content,
        is_error: isError
      }
    ]
  }
})
const result = (n: string, text: string, extra: Json = {}): Json => ({
  type: 'result',
  subtype: 'success',
  session_id: SESSION_ID,
  is_error: false,
  result: text,
  uuid: `${n}-result`,
  duration_ms: 1,
  num_turns: 1,
  total_cost_usd: 0.01,
  usage: { input_tokens: 10, output_tokens: 5 },
  ...extra
})
const failedResult = (n: string, message: string, extra: Json = {}): Json =>
  result(n, '', {
    subtype: 'error_during_execution',
    is_error: true,
    errors: [message],
    ...extra
  })
const abortedResult = (n: string, reason = 'aborted_streaming'): Json =>
  failedResult(n, '중단', { terminal_reason: reason })
const stream = (n: string, delta: Json): Json => ({
  type: 'stream_event',
  session_id: SESSION_ID,
  parent_tool_use_id: null,
  uuid: `${n}-stream`,
  event: { type: 'content_block_delta', delta }
})
const text = (value: string): Json => ({ type: 'text', text: value })
const tool = (id: string, name: string, input: Json = {}): Json => ({
  type: 'tool_use',
  id,
  name,
  input
})

// 백그라운드 작업 — 띄운 도구 · 작업 id · 작업 종류.
const agentTask = (n: string, taskId: string, toolUseId: string): Json =>
  system(n, 'task_started', {
    task_id: taskId,
    tool_use_id: toolUseId,
    task_type: 'local_agent',
    subagent_type: 'general-purpose',
    description: '찾기'
  })
const agentLaunched = (n: string, taskId: string, toolUseId: string): Json =>
  toolResult(n, toolUseId, 'launched', {
    tool_use_result: {
      isAsync: true,
      status: 'async_launched',
      agentId: taskId,
      description: '찾기',
      prompt: 'p',
      outputFile: 'o'
    }
  })
const taskEnded = (
  n: string,
  taskId: string,
  toolUseId: string,
  status: string,
  summary: string,
  extra: Json = {}
): Json =>
  system(n, 'task_notification', {
    task_id: taskId,
    tool_use_id: toolUseId,
    status,
    summary,
    output_file: 'o',
    ...extra
  })
const TASK_USAGE = { usage: { duration_ms: 5, tool_uses: 2, total_tokens: 1 } }

const prompt = (value: string, source: string, extra: Json = {}): Directive => ({
  $hook: { prompt: value, source, ...extra }
})
const INTERRUPT: Directive = { $interrupt: true }
const END: Directive = { $end: true }

const one = (sdk: TurnScript['sdk'], agentKind: 'code' | 'work' = 'code'): TurnScenario => ({
  agentKind,
  turns: [{ id: FIRST, text: '질문', sdk }]
})
const two = (
  first: TurnScript['sdk'],
  second: TurnScript['sdk'],
  options: Pick<TurnScenario, 'listen' | 'settle'> & {
    agentKind?: 'code' | 'work'
  } = {}
): TurnScenario => ({
  agentKind: 'code',
  ...options,
  turns: [
    { id: FIRST, text: '하나', sdk: first },
    { id: SECOND, text: '둘', sdk: second }
  ]
})

// ── 시나리오 ───────────────────────────────────────────────────────────────────────────────

export const TURN_SCENARIOS: Record<string, TurnScenario> = {
  // 글 · 생각이 조각으로 온 뒤 완성본이 온다.
  stream: one((uuid) => [
    init(uuid, 'st1'),
    stream('st2', { type: 'thinking_delta', thinking: '음' }),
    assistant('st3', [{ type: 'thinking', thinking: '음', signature: 's' }]),
    stream('st4', { type: 'text_delta', text: '답' }),
    assistant('st5', [text('답')]),
    result('st6', '답')
  ]),
  // 본문 없이 압축만 하고 끝난 응답 — 그 메시지도 끝난다.
  compactOnly: one((uuid) => [
    init(uuid, 'co1'),
    system('co2', 'compact_boundary', {
      compact_metadata: { trigger: 'manual', pre_tokens: 1000, post_tokens: 100 }
    }),
    result('co3', '')
  ]),

  // ── 실행되지 않은 도구 ──
  // 사용자가 거절했다 — 실행되지 않음(거절 의견을 싣는다).
  denied: one((uuid) => [
    init(uuid, 'de1'),
    assistant('de2', [tool('toolu_de', 'Bash', { command: 'rm' })]),
    toolResult(
      'de3',
      'toolu_de',
      '거부됨',
      {
        tool_result_meta: [
          {
            id: 'toolu_de',
            non_execution_kind: 'user-rejected',
            user_feedback: '하지 마'
          }
        ]
      },
      true
    ),
    assistant('de4', [text('알겠습니다')]),
    result('de5', '알겠습니다')
  ]),
  // 하네스가 건너뛰었다 — 오류가 아닌 실행되지 않음.
  skipped: one((uuid) => [
    init(uuid, 'sk1'),
    assistant('sk2', [tool('toolu_sk', 'Bash', { command: 'ls' })]),
    toolResult('sk3', 'toolu_sk', '건너뜀', {
      tool_result_meta: [{ id: 'toolu_sk', non_execution_kind: 'cancelled' }]
    }),
    assistant('sk4', [text('알겠습니다')]),
    result('sk5', '알겠습니다')
  ]),
  // 결과가 오지 않은 채 응답이 끝난다.
  orphan: one((uuid) => [
    init(uuid, 'or1'),
    assistant('or2', [text('읽겠습니다'), tool('toolu_or', 'Read', { file_path: 'a' })]),
    result('or3', '끝')
  ]),

  // ── 하네스가 거둔 도구 호출(0239) ──
  // 새 메시지가 앞 메시지를 대신한다 — 열린 도구는 실행되지 않음으로 끝난다.
  retractReplaced: one((uuid) => [
    init(uuid, 'rr1'),
    assistant('rr2', [text('읽겠습니다'), tool('toolu_rr', 'Read', { file_path: 'a' })]),
    assistant('rr3', [text('다시 하겠습니다')], {
      supersedes: ['rr2-assistant']
    }),
    result('rr4', '다시')
  ]),
  // 거부 폴백이 앞 메시지를 거둔다.
  retractRefused: one((uuid) => [
    init(uuid, 'rf1'),
    assistant('rf2', [tool('toolu_rf', 'Read', { file_path: 'a' })]),
    system('rf3', 'model_refusal_fallback', {
      retracted_message_uuids: ['rf2-assistant']
    }),
    assistant('rf4', [text('다른 답')]),
    result('rf5', '다른 답')
  ]),
  // 거둔 뒤 늦은 결과가 온다.
  retractLateResult: one((uuid) => [
    init(uuid, 'rl1'),
    assistant('rl2', [tool('toolu_rl', 'Read', { file_path: 'a' })]),
    assistant('rl3', [text('다시')], { supersedes: ['rl2-assistant'] }),
    toolResult('rl4', 'toolu_rl', '늦은 결과'),
    result('rl5', '다시')
  ]),
  // 이미 결과가 있는 도구는 거둬도 그대로다.
  retractAfterResult: one((uuid) => [
    init(uuid, 'ra1'),
    assistant('ra2', [tool('toolu_ra', 'Read', { file_path: 'a' })]),
    toolResult('ra3', 'toolu_ra', '내용'),
    assistant('ra4', [text('다시')], { supersedes: ['ra2-assistant'] }),
    result('ra5', '다시')
  ]),

  // ── 작업 ──
  // 백그라운드 셸이 턴 안에서 뜨고 끝난다(0363 대본).
  shell: BACKGROUND_SCENARIOS.shell as TurnScenario,
  // 백그라운드 셸이 실패로 끝난다.
  shellFailed: one((uuid) => [
    init(uuid, 'sf1'),
    assistant('sf2', [tool('toolu_sf', 'Bash', { command: 'false', run_in_background: true })]),
    system('sf3', 'task_started', {
      task_id: 'bashf',
      tool_use_id: 'toolu_sf',
      task_type: 'local_bash',
      description: 'false'
    }),
    system('sf4', 'task_updated', {
      task_id: 'bashf',
      patch: { is_backgrounded: true }
    }),
    toolResult('sf5', 'toolu_sf', 'running in background'),
    assistant('sf6', [text('띄웠다')]),
    system('sf7', 'task_updated', {
      task_id: 'bashf',
      patch: { status: 'killed', error: '죽음' }
    }),
    result('sf8', '띄웠다')
  ]),
  // 전경 셸의 작업 끝 알림이 도구 결과보다 먼저 온다 — 도구 결과가 남는다.
  shellForeground: one((uuid) => [
    init(uuid, 'sg1'),
    assistant('sg2', [tool('toolu_sg', 'Bash', { command: 'sleep 9' })]),
    system('sg3', 'task_started', {
      task_id: 'bashg',
      tool_use_id: 'toolu_sg',
      task_type: 'local_bash',
      description: 'sleep 9'
    }),
    taskEnded('sg4', 'bashg', 'toolu_sg', 'completed', '끝'),
    toolResult('sg5', 'toolu_sg', 'ok'),
    assistant('sg6', [text('끝')]),
    result('sg7', '끝')
  ]),
  // 셸도 에이전트도 아닌 작업.
  monitor: one((uuid) => [
    init(uuid, 'mo1'),
    assistant('mo2', [tool('toolu_mo', 'Monitor', { command: 'tail' })]),
    system('mo3', 'task_started', {
      task_id: 'mon1',
      tool_use_id: 'toolu_mo',
      task_type: 'monitor',
      description: '지켜보기'
    }),
    system('mo4', 'background_tasks_changed', {
      tasks: [{ task_id: 'mon1', task_type: 'monitor', description: '지켜보기' }]
    }),
    toolResult('mo5', 'toolu_mo', 'started'),
    assistant('mo6', [text('지켜본다')]),
    taskEnded('mo7', 'mon1', 'toolu_mo', 'completed', '관찰 끝'),
    result('mo8', '지켜본다')
  ]),
  // 백그라운드 하위 에이전트가 턴 안에서 끝난다 — 완료 알림을 남긴다.
  taskBackground: one((uuid) => [
    init(uuid, 'tb1'),
    assistant('tb2', [
      tool('toolu_tb', 'Agent', {
        description: '찾기',
        prompt: 'p',
        run_in_background: true
      })
    ]),
    agentTask('tb3', 'task1', 'toolu_tb'),
    agentLaunched('tb4', 'task1', 'toolu_tb'),
    assistant('tb5', [text('띄웠습니다')]),
    taskEnded('tb6', 'task1', 'toolu_tb', 'completed', '끝났다', TASK_USAGE),
    result('tb7', '띄웠습니다')
  ]),
  // 전경 하위 에이전트가 도구를 쓰다 멈춘다.
  taskForeground: one((uuid) => [
    init(uuid, 'tf1'),
    assistant('tf2', [tool('toolu_tf', 'Agent', { description: '찾기', prompt: 'p' })]),
    agentTask('tf3', 'task2', 'toolu_tf'),
    assistant('tf4', [text('하위 글'), tool('toolu_child', 'Read', { file_path: 'c' })], {
      parent_tool_use_id: 'toolu_tf'
    }),
    taskEnded('tf5', 'task2', 'toolu_tf', 'stopped', '멈췄다'),
    toolResult('tf6', 'toolu_tf', '하위 결과'),
    assistant('tf7', [text('끝')]),
    result('tf8', '끝')
  ]),
  // 턴이 끝난 뒤 하위 에이전트의 글 · 도구 · 완료가 오고 자동 응답이 이어진다.
  taskAfterTurn: {
    ...one((uuid) => [
      init(uuid, 'ta1'),
      assistant('ta2', [
        tool('toolu_ta', 'Agent', {
          description: '찾기',
          prompt: 'p',
          run_in_background: true
        })
      ]),
      agentTask('ta3', 'task3', 'toolu_ta'),
      agentLaunched('ta4', 'task3', 'toolu_ta'),
      assistant('ta5', [text('띄웠습니다')]),
      result('ta6', '띄웠습니다'),
      assistant('ta7', [text('하위 본문'), tool('toolu_tac', 'Read', { file_path: 'a' })], {
        parent_tool_use_id: 'toolu_ta'
      }),
      toolResult('ta8', 'toolu_tac', '내용', {
        parent_tool_use_id: 'toolu_ta'
      }),
      taskEnded('ta9', 'task3', 'toolu_ta', 'completed', '끝났다', TASK_USAGE),
      assistant('taa', [text('결과를 정리하면')]),
      result('tab', '결과를 정리하면')
    ]),
    listen: true
  },
  // 중단한 응답의 꼬리를 버리는 동안 하위 에이전트의 글과 완료가 온다 — 하위 에이전트 일은 버리지 않는다.
  taskWhileDraining: {
    ...one((uuid) => [
      init(uuid, 'td1'),
      assistant('td2', [
        tool('toolu_td', 'Agent', {
          description: '찾기',
          prompt: 'p',
          run_in_background: true
        })
      ]),
      agentTask('td3', 'task4', 'toolu_td'),
      agentLaunched('td4', 'task4', 'toolu_td'),
      assistant('td5', [text('띄웠')]),
      INTERRUPT,
      assistant('td6', [text('버릴 꼬리')]),
      assistant('td7', [text('하위 본문')], { parent_tool_use_id: 'toolu_td' }),
      taskEnded('td8', 'task4', 'toolu_td', 'completed', '끝났다', TASK_USAGE),
      abortedResult('td9'),
      assistant('tda', [text('자동 답')]),
      result('tdb', '자동 답')
    ]),
    listen: true,
    settle: true
  },

  // ── 하네스 자체 입력과 자동 응답 ──
  // 훅으로만 알려진 자체 입력.
  ownInputHook: one((uuid) => [
    init(uuid, 'oh1'),
    assistant('oh2', [text('첫 답')]),
    prompt('예약된 일', 'schedule_wakeup'),
    assistant('oh3', [text('예약 답')]),
    result('oh4', '예약 답')
  ]),
  // 메시지로 온 자체 입력 — 하네스 메시지 id 가 있다.
  ownInputMessage: one((uuid) => [
    init(uuid, 'om1'),
    assistant('om2', [text('첫 답')]),
    {
      type: 'user',
      session_id: SESSION_ID,
      parent_tool_use_id: null,
      uuid: 'om3-user',
      isSynthetic: true,
      message: { role: 'user', content: '완료 알림' }
    },
    assistant('om4', [text('둘째 답')]),
    result('om5', '둘째 답')
  ]),
  // 자체 입력을 알린 뒤 답 없이 스트림이 닫힌다 — 그 입력은 남는다.
  ownInputThenClosed: one((uuid) => [
    init(uuid, 'oc1'),
    assistant('oc2', [text('첫 답')]),
    prompt('예약된 일', 'schedule_wakeup'),
    END
  ]),
  // 자체 입력을 알린 뒤 스트림이 끊긴다 — 그 입력이 실패보다 먼저 남는다.
  ownInputThenFail: one((uuid) => [
    init(uuid, 'of1'),
    assistant('of2', [text('첫 답')]),
    prompt('예약된 일', 'schedule_wakeup'),
    new Error('spawn died')
  ]),
  // 턴 뒤 하네스가 스스로 연 응답을 듣기 턴이 받는다.
  autoReply: {
    ...one((uuid) => [
      init(uuid, 'ar1'),
      assistant('ar2', [text('첫 답')]),
      result('ar3', '첫 답'),
      prompt('예약 입력', 'cron', { prompt_id: 'pr1' }),
      assistant('ar4', [text('자동 답')]),
      result('ar5', '자동 답')
    ]),
    listen: true
  },
  // Work 의 자동 응답 뒤에 다음 입력이 이어진다 — 구간이 하나씩 열리고 닫힌다.
  autoReplyWork: two(
    (uuid) => [
      init(uuid, 'aw1'),
      assistant('aw2', [text('첫 답')]),
      result('aw3', '첫 답'),
      assistant('aw4', [text('자동 답')]),
      result('aw5', '자동 답')
    ],
    (uuid) => [assistant('aw6', [text('둘째 답')], answerTo(uuid)), result('aw7', '둘째 답')],
    { listen: true, agentKind: 'work' }
  ),
  // 새 대화에서 훅이 세션 확정보다 먼저 온다(실제 하네스 차례).
  hookBeforeInit: one(
    (uuid) => [
      prompt('질문', 'sdk'),
      init(uuid, 'hb1'),
      assistant('hb2', [text('작업한 답')]),
      result('hb3', '작업한 답')
    ],
    'work'
  ),

  // ── 실패로 끝나는 여러 모양 ──
  // 글을 내다 스트림이 끊긴다.
  failAfterText: one((uuid) => [
    init(uuid, 'ft1'),
    assistant('ft2', [text('하다가')]),
    new Error('spawn died')
  ]),
  // 도구가 열린 채 스트림이 끊긴다.
  failWithOpenTool: one((uuid) => [
    init(uuid, 'fo1'),
    assistant('fo2', [text('하다가'), tool('toolu_fo', 'Bash', { command: 'ls' })]),
    new Error('spawn died')
  ]),
  // 세션을 정하기 전에 끊긴다 — 어느 세션에도 묶이지 못한 실패.
  failUnbound: one(() => [new Error('spawn died')]),
  // 세션만 정하고 끊긴다.
  failAfterInit: one((uuid) => [init(uuid, 'fi1'), new Error('spawn died')]),
  // 실패한 응답이 끝난 뒤 스트림 오류가 또 온다 — 첫 실패만 남는다.
  failTwice: {
    ...one((uuid) => [
      init(uuid, 'fd1'),
      assistant('fd2', [text('하다가')]),
      failedResult('fd3', '하네스 실행 오류'),
      new Error('exit 1')
    ]),
    listen: true
  },
  // 최대 턴에 걸린다.
  maxTurns: one((uuid) => [
    init(uuid, 'mt1'),
    assistant('mt2', [text('하다가')]),
    failedResult('mt3', '최대 턴', { subtype: 'error_max_turns' })
  ]),
  // 하네스가 중단으로 끝낸다(사용자 중단이 아니다).
  harnessAborted: one((uuid) => [
    init(uuid, 'ha1'),
    assistant('ha2', [text('하다가')]),
    abortedResult('ha3')
  ]),
  // 실패한 턴 뒤 다음 턴이 이어진다.
  failThenNext: two(
    (uuid) => [
      init(uuid, 'fn1'),
      assistant('fn2', [text('하다가')]),
      failedResult('fn3', '하네스 실행 오류')
    ],
    (uuid) => [assistant('fn4', [text('둘째 답')], answerTo(uuid)), result('fn5', '둘째 답')]
  ),
  // `result` 없이 스트림이 닫힌다.
  endWithoutResult: one((uuid) => [init(uuid, 'ew1'), assistant('ew2', [text('답')]), END]),
  // 도구가 열린 채 `result` 없이 닫힌다.
  endWithOpenTool: one((uuid) => [
    init(uuid, 'eo1'),
    assistant('eo2', [text('답'), tool('toolu_eo', 'Bash', { command: 'ls' })]),
    END
  ]),

  // ── Work 구간 ──
  // 내용이 있는 구간이 실패로 닫힌다 — 실패 영수증이 그 구간을 가리킨다.
  workError: one(
    (uuid) => [
      init(uuid, 'we1'),
      assistant('we2', [text('하다가')]),
      failedResult('we3', '하네스 실행 오류')
    ],
    'work'
  ),
  workFail: one(
    (uuid) => [init(uuid, 'wf1'), assistant('wf2', [text('하다가')]), new Error('spawn died')],
    'work'
  ),
  // 구간이 시작한 뒤 첫 내용보다 먼저 백그라운드 목록이 바뀐다 — 실패는 그대로 그 구간의 메시지에 붙는다.
  workErrorAfterRelist: one(
    (uuid) => [
      init(uuid, 'wr1'),
      stream('wr2', { type: 'text_delta', text: '하다' }),
      system('wr3', 'background_tasks_changed', {
        tasks: [{ task_id: 'bashr', task_type: 'local_bash', description: 'sleep 9' }]
      }),
      assistant('wr4', [text('하다가')]),
      failedResult('wr5', '하네스 실행 오류')
    ],
    'work'
  ),
  // 압축 뒤 조각만 온 구간이 실패한다 — 그 구간에 저장된 내용이 없다.
  workErrorAfterCompact: one(
    (uuid) => [
      init(uuid, 'wc1'),
      system('wc2', 'compact_boundary', {
        compact_metadata: { trigger: 'auto', pre_tokens: 1000, post_tokens: 100 }
      }),
      stream('wc3', { type: 'text_delta', text: '하다' }),
      failedResult('wc4', '하네스 실행 오류')
    ],
    'work'
  ),
  // 도구 둘이 열린 채 구간이 끝난다 — 둘 다 구간의 끝보다 먼저 정착한다.
  workOrphans: one(
    (uuid) => [
      init(uuid, 'wo1'),
      assistant('wo2', [
        tool('toolu_woa', 'Read', { file_path: 'a' }),
        tool('toolu_wob', 'Read', { file_path: 'b' })
      ]),
      result('wo3', '끝')
    ],
    'work'
  ),
  workFailAfterInit: one((uuid) => [init(uuid, 'wi1'), new Error('spawn died')], 'work'),
  // 훅으로 열린 구간이 내용 없이 실패한다 — 영수증이 가리킬 구간이 없다.
  workEmptyError: one(
    (uuid) => [prompt('질문', 'sdk'), init(uuid, 'wm1'), failedResult('wm2', '하네스 실행 오류')],
    'work'
  ),
  workEmptyFail: one(
    (uuid) => [prompt('질문', 'sdk'), init(uuid, 'wn1'), new Error('spawn died')],
    'work'
  ),
  // 하위 에이전트의 글이 구간 안에 온다.
  workSubagent: one(
    (uuid) => [
      init(uuid, 'ws1'),
      assistant('ws2', [tool('toolu_ws', 'Agent', { description: '찾기', prompt: '찾아라' })]),
      assistant('ws3', [text('하위가 찾았다')], {
        parent_tool_use_id: 'toolu_ws'
      }),
      toolResult('ws4', 'toolu_ws', '하위 결과'),
      assistant('ws5', [text('끝')]),
      result('ws6', '끝')
    ],
    'work'
  ),

  // ── 사용자 중단 ──
  // 중단하자마자 다음 입력을 보낸다 — 늦은 글은 버린다.
  interruptThenNext: two(
    (uuid) => [
      init(uuid, 'in1'),
      assistant('in2', [text('하다가')]),
      INTERRUPT,
      assistant('in3', [text('늦은 글')]),
      abortedResult('in4')
    ],
    (uuid) => [assistant('in5', [text('둘째 답')], answerTo(uuid)), result('in6', '둘째 답')]
  ),
  // 열린 도구를 중단한다 — 하네스가 늦게 결과를 준다.
  interruptOpenTool: two(
    (uuid) => [
      init(uuid, 'io1'),
      assistant('io2', [text('하다가'), tool('toolu_io', 'Bash', { command: 'ls' })]),
      INTERRUPT,
      toolResult('io3', 'toolu_io', '중단됨', {
        tool_result_meta: [{ id: 'toolu_io', non_execution_kind: 'cancelled' }]
      }),
      abortedResult('io4', 'aborted_tools')
    ],
    (uuid) => [assistant('io5', [text('둘째 답')], answerTo(uuid)), result('io6', '둘째 답')]
  ),
  // 중단한 뒤 스트림이 닫힌다 — 다음 입력은 새 채널로 간다.
  interruptThenClosed: two(
    (uuid) => [init(uuid, 'ic1'), assistant('ic2', [text('하다가')]), INTERRUPT, END],
    (uuid) => [
      init(uuid, 'ic3'),
      assistant('ic4', [text('둘째 답')], answerTo(uuid)),
      result('ic5', '둘째 답')
    ]
  ),
  // 중단한 채널이 쉰 뒤 같은 채널로 다음 입력을 보낸다.
  interruptThenSettled: two(
    (uuid) => [
      init(uuid, 'is1'),
      assistant('is2', [text('하다가')]),
      INTERRUPT,
      assistant('is3', [text('늦은 글')]),
      abortedResult('is4')
    ],
    (uuid) => [assistant('is5', [text('둘째 답')], answerTo(uuid)), result('is6', '둘째 답')],
    { settle: true }
  ),
  interruptThenSettledWork: two(
    (uuid) => [
      init(uuid, 'iw1'),
      assistant('iw2', [text('하다가')]),
      INTERRUPT,
      assistant('iw3', [text('늦은 글')]),
      abortedResult('iw4')
    ],
    (uuid) => [assistant('iw5', [text('둘째 답')], answerTo(uuid)), result('iw6', '둘째 답')],
    { settle: true, agentKind: 'work' }
  )
}
