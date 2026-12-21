import type { HarnessEvent } from '../common/harness-event'
import type {
  ApprovalResolution,
  ClassifiedError,
  MockScenarioId,
  PermissionAction,
  ProviderReportedTelemetry
} from '../../../shared/ipc'

export type MockStep =
  | { kind: 'emit'; event: MockEventTemplate }
  | { kind: 'delay'; ms: number }
  | {
      kind: 'approval'
      action: PermissionAction
      allow?: MockStep[] | ((resolution: ApprovalResolution) => MockStep[])
      deny?: MockStep[] | ((resolution: ApprovalResolution) => MockStep[])
    }
  | { kind: 'telemetry' }

// `K extends keyof T` 였다 — 유니온 전체의 **공통** 키만 허용하므로 `sessionId` 가 없는
// variant 가 하나 생기면(0211 `worktree.preparing`) 제약이 깨진다. `Omit` 자체는 키가
// 아닌 값도 받으므로 제약을 `PropertyKey` 로 낮춘다 — 동작은 그대로다.
type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never
type MockEventTemplate = DistributiveOmit<HarnessEvent, 'sessionId'> & {
  sessionId?: string
}

interface MockCtx {
  sessionId: string
  cwd: string
  contextUsageRatio: number
  signal?: AbortSignal
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>
  requestApproval?: (action: PermissionAction) => Promise<ApprovalResolution>
}

const PROVIDER = 'claude' as const
const MODEL = 'mock-sonnet'
const CONTEXT_WINDOW = 200_000
// 서브에이전트 시연 모델 id — modelDisplayLabel 이 'Haiku 4.5' 로 매핑.
const SUBAGENT_MODEL = 'claude-haiku-4-5'

export const SCENARIOS: Record<MockScenarioId, MockStep[]> = {
  text_streaming: [
    ...prelude(),
    ...textFragment(),
    ...closing('안녕하세요. 텍스트 스트리밍 mock 응답입니다.')
  ],
  reasoning: [
    ...prelude(),
    ...reasoningFragment(),
    ...closing('추론 블록을 포함한 mock 응답입니다.')
  ],
  tool_calls: [...prelude(), ...toolCallsFragment()],
  tool_approval: [...prelude(), ...toolApprovalFragment()],
  ask_question: [...prelude(), ...askQuestionFragment()],
  plan_review: [...prelude(), planApproval('mock-plan-1', '1. 요구사항 확인\n2. 구현\n3. 테스트')],
  subagent_task: [...prelude(), ...subagentTaskFragment()],
  subagent_task_child: [...prelude(), ...subagentTaskChildFragment()],
  subagent_task_aborted: [...prelude(), ...subagentTaskAbortedFragment()],
  subagent_task_multi: [...prelude(), ...subagentTaskMultiFragment()],
  subagent_task_running: [...prelude(), ...subagentTaskRunningFragment()],
  agent_task_board: [...prelude(), ...agentTaskBoardFragment()],
  error: [...prelude(), ...errorFragment()],
  full: [
    ...prelude(),
    emit({ type: 'message.delta', delta: { text: '전체 시나리오를 시작합니다.' } }),
    ...textFragment(),
    ...reasoningFragment(),
    ...toolCallsFragment(),
    ...toolApprovalFragment(),
    ...askQuestionFragment(),
    ...planReviewFragment(),
    ...errorJumpFragment()
  ]
}

function textFragment(): MockStep[] {
  return [
    emit({ type: 'message.delta', delta: { text: '안녕하세요. ' } }),
    delay(80),
    emit({ type: 'message.delta', delta: { text: '텍스트 스트리밍 mock 응답입니다.' } }),
    delay(80)
  ]
}

function reasoningFragment(): MockStep[] {
  return [
    emit({ type: 'message.reasoning.delta', delta: { text: '먼저 요청을 분해하고 ' } }),
    delay(80),
    emit({ type: 'message.reasoning.delta', delta: { text: '필요한 도구를 확인합니다.' } }),
    emit({ type: 'message.reasoning', text: '먼저 요청을 분해하고 필요한 도구를 확인합니다.' })
  ]
}

function toolCallsFragment(): MockStep[] {
  return [
    emit({ type: 'message.delta', delta: { text: '파일을 읽어보겠습니다.' } }),
    emit({
      type: 'tool.call.started',
      toolRunId: 'mock-read-1',
      toolName: 'Read',
      args: { file_path: 'README.md' }
    }),
    delay(120),
    emit({
      type: 'tool.call.completed',
      toolRunId: 'mock-read-1',
      result: { content: '# Orcinus orca\nMock file result' },
      isError: false,
      durationMs: 120
    })
  ]
}

function toolApprovalFragment(): MockStep[] {
  return [
    emit({ type: 'message.delta', delta: { text: '위험 도구 실행 권한을 요청합니다.' } }),
    {
      kind: 'approval',
      action: {
        kind: 'tool_approval',
        toolName: 'Bash',
        input: { command: 'rm -rf /tmp/mock-orcinus-orca-debug' }
      },
      allow: [
        emit({
          type: 'tool.call.started',
          toolRunId: 'mock-bash-1',
          toolName: 'Bash',
          args: { command: 'rm -rf /tmp/mock-orcinus-orca-debug' }
        }),
        delay(120),
        emit({
          type: 'tool.call.completed',
          toolRunId: 'mock-bash-1',
          result: { stdout: 'mock ok' },
          isError: false,
          durationMs: 120
        })
      ],
      deny: []
    }
  ]
}

function askQuestionFragment(): MockStep[] {
  return [
    emit({ type: 'message.delta', delta: { text: '진행 방향을 선택해 주세요.' } }),
    emit({
      type: 'tool.call.started',
      toolRunId: 'mock-ask-1',
      toolName: 'AskUserQuestion',
      args: {
        questions: [
          {
            question: '어떤 방식으로 진행할까요?',
            header: '진행 방식',
            multiSelect: false,
            options: [
              { label: '빠르게', description: '핵심만 처리합니다.' },
              { label: '꼼꼼히', description: '검증을 더 강화합니다.' }
            ]
          }
        ]
      }
    }),
    {
      kind: 'approval',
      action: {
        kind: 'ask_question',
        request: {
          requestId: '',
          questions: [
            {
              question: '어떤 방식으로 진행할까요?',
              header: '진행 방식',
              multiSelect: false,
              options: [
                { label: '빠르게', description: '핵심만 처리합니다.' },
                { label: '꼼꼼히', description: '검증을 더 강화합니다.' }
              ]
            }
          ]
        }
      },
      allow: (resolution) => [
        emit({
          type: 'message.delta',
          delta: {
            text: `답변을 반영했습니다: ${JSON.stringify(
              resolution.behavior === 'allow'
                ? (resolution.updatedInput ?? { answers: {} })
                : { answers: {} }
            )}`
          }
        })
      ],
      deny: [
        emit({
          type: 'message.delta',
          delta: { text: '질문이 건너뛰어져 기본 경로로 진행합니다.' }
        })
      ]
    }
  ]
}

function subagentTaskFragment(): MockStep[] {
  return [
    emit({ type: 'message.delta', delta: { text: '검토용 서브에이전트를 호출합니다.' } }),
    emit({
      type: 'tool.call.started',
      toolRunId: 'mock-subagent-task-1',
      toolName: 'Task',
      args: {
        description: '로그 분석 서브에이전트',
        prompt: '최근 실행 로그를 점검하고 실패 원인을 요약해줘.',
        subagent_type: 'Explore'
      }
    }),
    ...subagentStart('mock-subagent-task-1', 'Explore', '로그 분석 서브에이전트'),
    delay(120),
    // child 답변 텍스트(parentToolRunId) — 완료 서브에이전트의 실제 답변 캡처 경로.
    emit({
      type: 'message.completed',
      message: {
        text: '최근 실행 로그를 확인했습니다. 재시도 가능한 네트워크 오류 1건이 있었고 데이터 손상은 없습니다.'
      },
      parentToolRunId: 'mock-subagent-task-1'
    }),
    subagentSettled('mock-subagent-task-1', 120, 0),
    emit({
      type: 'tool.call.completed',
      toolRunId: 'mock-subagent-task-1',
      result: {
        summary: '최근 실행 로그에서 재시도 가능한 네트워크 오류 1건을 확인했습니다.',
        findings: ['timeout after 30s', 'retryable network error', 'no data corruption']
      },
      isError: false,
      durationMs: 120,
      subagentMeta: { model: SUBAGENT_MODEL, durationMs: 120, toolUses: 0 }
    }),
    ...closing('서브에이전트 검토 결과를 반영했습니다.')
  ]
}

// 서브에이전트(Task) 라이브 메타 시연 — 실환경 SDK task_*/child model 이벤트를 mock 직접 emit.
function subagentStart(toolUseId: string, subagentType: string, description: string): MockStep[] {
  return [
    emit({
      type: 'subagent.task',
      toolUseId,
      phase: 'started',
      taskId: `task-${toolUseId}`,
      subagentType,
      description
    }),
    // 모델 캡처(실환경: child assistant message.model).
    emit({ type: 'subagent.task', toolUseId, phase: 'progress', model: SUBAGENT_MODEL })
  ]
}

function subagentProgress(toolUseId: string, lastToolName: string, toolUses: number): MockStep {
  return emit({ type: 'subagent.task', toolUseId, phase: 'progress', lastToolName, toolUses })
}

function subagentSettled(
  toolUseId: string,
  durationMs: number,
  toolUses: number,
  status: 'completed' | 'failed' | 'stopped' = 'completed'
): MockStep {
  return emit({
    type: 'subagent.task',
    toolUseId,
    phase: 'settled',
    taskId: `task-${toolUseId}`,
    status,
    durationMs,
    toolUses
  })
}

function childReadSteps(parentToolRunId: string, toolRunId: string, filePath: string): MockStep[] {
  return [
    emit({
      type: 'tool.call.started',
      toolRunId,
      parentToolRunId,
      toolName: 'Read',
      args: { file_path: filePath }
    }),
    delay(60),
    emit({
      type: 'tool.call.completed',
      toolRunId,
      parentToolRunId,
      result: { content: `mock child content from ${filePath}` },
      isError: false,
      durationMs: 60
    })
  ]
}

function subagentTaskChildFragment(): MockStep[] {
  return [
    emit({
      type: 'message.delta',
      delta: { text: '서브에이전트 child transcript 를 재현합니다.' }
    }),
    emit({
      type: 'tool.call.started',
      toolRunId: 'mock-subagent-child-parent',
      toolName: 'Task',
      args: {
        description: 'child transcript 수집',
        prompt: 'README 와 로그를 읽고 요약해줘.',
        subagent_type: 'Explore'
      }
    }),
    ...subagentStart('mock-subagent-child-parent', 'Explore', 'child transcript 수집'),
    ...childReadSteps('mock-subagent-child-parent', 'mock-subagent-child-read', 'README.md'),
    emit({
      type: 'message.completed',
      message: {
        text: 'README 와 로그를 모두 읽었습니다. 핵심 구조와 최근 변경 사항을 요약했습니다.'
      },
      parentToolRunId: 'mock-subagent-child-parent'
    }),
    subagentSettled('mock-subagent-child-parent', 92_000, 1),
    emit({
      type: 'tool.call.completed',
      toolRunId: 'mock-subagent-child-parent',
      result: {
        summary: 'child transcript 수집 완료',
        tokenCount: 20600
      },
      isError: false,
      durationMs: 92_000,
      subagentMeta: { model: SUBAGENT_MODEL, durationMs: 92_000, toolUses: 1 }
    }),
    ...closing('child transcript 검토가 끝났습니다.')
  ]
}

function subagentTaskAbortedFragment(): MockStep[] {
  return [
    emit({ type: 'message.delta', delta: { text: '중단되는 서브에이전트를 재현합니다.' } }),
    emit({
      type: 'tool.call.started',
      toolRunId: 'mock-subagent-aborted-parent',
      toolName: 'Task',
      args: {
        description: '중단 경로 검증',
        prompt: '긴 로그 분석을 시작하지만 중간에 중단됩니다.',
        subagent_type: 'Explore'
      }
    }),
    ...subagentStart('mock-subagent-aborted-parent', 'Explore', '중단 경로 검증'),
    emit({
      type: 'tool.call.started',
      toolRunId: 'mock-subagent-aborted-child',
      parentToolRunId: 'mock-subagent-aborted-parent',
      toolName: 'Bash',
      args: { command: 'sleep 30 && tail -100 app.log' }
    }),
    delay(60),
    emit({
      type: 'tool.call.completed',
      toolRunId: 'mock-subagent-aborted-child',
      parentToolRunId: 'mock-subagent-aborted-parent',
      result: { message: '작업이 중단되었습니다.', reason: 'aborted' },
      isError: true,
      durationMs: 60
    }),
    subagentSettled('mock-subagent-aborted-parent', 92_000, 1, 'stopped'),
    emit({
      type: 'tool.call.completed',
      toolRunId: 'mock-subagent-aborted-parent',
      result: {
        message: '서브에이전트가 중단되었습니다.',
        reason: 'aborted',
        tokenCount: 40000
      },
      isError: true,
      durationMs: 92_000,
      subagentMeta: { model: SUBAGENT_MODEL, durationMs: 92_000, toolUses: 1 }
    })
  ]
}

function subagentTaskMultiFragment(): MockStep[] {
  return [
    emit({ type: 'message.delta', delta: { text: '복수 서브에이전트를 동시에 실행합니다.' } }),
    // 두 Task 를 먼저 시작 → 둘 다 진행 중인 동안 그룹 헤더 "실행 중 에이전트 2개" 가 보인다.
    emit({
      type: 'tool.call.started',
      toolRunId: 'mock-subagent-multi-a',
      toolName: 'Task',
      args: {
        description: '문서 점검',
        prompt: '문서를 읽어줘.',
        subagent_type: 'Explore'
      }
    }),
    emit({
      type: 'tool.call.started',
      toolRunId: 'mock-subagent-multi-b',
      toolName: 'Task',
      args: {
        description: '테스트 점검',
        prompt: '테스트 로그를 확인해줘.',
        subagent_type: 'Explore'
      }
    }),
    ...subagentStart('mock-subagent-multi-a', 'Explore', '문서 점검'),
    ...subagentStart('mock-subagent-multi-b', 'Explore', '테스트 점검'),
    delay(4000),
    ...childReadSteps('mock-subagent-multi-a', 'mock-subagent-multi-a-read', 'docs/PRD.md'),
    ...childReadSteps('mock-subagent-multi-b', 'mock-subagent-multi-b-read', 'app/test.log'),
    emit({
      type: 'message.completed',
      message: { text: '문서를 점검했습니다. PRD 의 핵심 범위를 정리했습니다.' },
      parentToolRunId: 'mock-subagent-multi-a'
    }),
    subagentSettled('mock-subagent-multi-a', 21_000, 1),
    emit({
      type: 'tool.call.completed',
      toolRunId: 'mock-subagent-multi-a',
      result: { summary: '문서 점검 완료', tokenCount: 20600 },
      isError: false,
      durationMs: 21_000,
      subagentMeta: { model: SUBAGENT_MODEL, durationMs: 21_000, toolUses: 1 }
    }),
    emit({
      type: 'message.completed',
      message: { text: '테스트 로그를 확인했습니다. 실패 케이스는 없습니다.' },
      parentToolRunId: 'mock-subagent-multi-b'
    }),
    subagentSettled('mock-subagent-multi-b', 92_000, 1),
    emit({
      type: 'tool.call.completed',
      toolRunId: 'mock-subagent-multi-b',
      result: { summary: '테스트 점검 완료', tokenCount: 40000 },
      isError: false,
      durationMs: 92_000,
      subagentMeta: { model: SUBAGENT_MODEL, durationMs: 92_000, toolUses: 1 }
    }),
    ...closing('복수 서브에이전트 검토가 끝났습니다.')
  ]
}

// 단일 서브에이전트가 child 도구(Bash)를 실행 중인 상태를 유지 — 단일 항목 진행 중 메타
// `에이전트 실행 중 {model} · {현재 도구} · {도구수}` + 경과시간 라이브 틱 관찰용.
// 0204 — 작업 타일 시연. 일반 Task(TaskCreate → TaskUpdate → TaskList 보정)와 진행 중
// background 작업을 한 턴에서 낸다. 구조화 출력(structuredOutput)이 목록 파생의 유일한
// 권위 입력이므로 SDK Task*Output 형태를 그대로 싣는다.
function taskToolCall(
  toolRunId: string,
  toolName: string,
  args: unknown,
  structuredOutput: unknown
): MockStep[] {
  return [
    emit({ type: 'tool.call.started', toolRunId, toolName, args }),
    emit({
      type: 'tool.call.completed',
      toolRunId,
      result: 'ok',
      isError: false,
      durationMs: 12,
      structuredOutput
    })
  ]
}

function agentTaskBoardFragment(): MockStep[] {
  return [
    emit({
      type: 'message.delta',
      delta: { text: '작업 목록을 만들고 백그라운드 작업을 띄웁니다.' }
    }),
    ...taskToolCall(
      'mock-task-create-1',
      'TaskCreate',
      { subject: 'API 수정', description: '핸들러 정리' },
      { task: { id: '1', subject: 'API 수정' } }
    ),
    ...taskToolCall(
      'mock-task-create-2',
      'TaskCreate',
      { subject: '문서 갱신', description: 'README 반영' },
      { task: { id: '2', subject: '문서 갱신' } }
    ),
    ...taskToolCall(
      'mock-task-create-3',
      'TaskCreate',
      { subject: '요구사항 분석', description: '명세 읽기' },
      { task: { id: '3', subject: '요구사항 분석' } }
    ),
    delay(400),
    ...taskToolCall(
      'mock-task-update-1',
      'TaskUpdate',
      { taskId: '1', status: 'in_progress' },
      {
        success: true,
        taskId: '1',
        updatedFields: ['status'],
        statusChange: { from: 'pending', to: 'in_progress' }
      }
    ),
    delay(600),
    ...taskToolCall(
      'mock-task-update-3',
      'TaskUpdate',
      { taskId: '3', status: 'completed' },
      {
        success: true,
        taskId: '3',
        updatedFields: ['status'],
        statusChange: { from: 'pending', to: 'completed' }
      }
    ),
    delay(400),
    // 보정 — Claude 측이 4번을 새로 알고 있고 2번은 이미 진행 중이다.
    ...taskToolCall(
      'mock-task-list',
      'TaskList',
      {},
      {
        tasks: [
          { id: '1', subject: 'API 수정', status: 'in_progress', blockedBy: [] },
          { id: '2', subject: '문서 갱신', status: 'in_progress', blockedBy: ['1'] },
          { id: '3', subject: '요구사항 분석', status: 'completed', blockedBy: [] },
          { id: '4', subject: '린트 실행', status: 'pending', blockedBy: [] }
        ]
      }
    ),
    delay(400),
    // 진행 중 background 작업 — 중단 버튼 실기 대상.
    emit({
      type: 'tool.call.started',
      toolRunId: 'mock-task-board-bg',
      toolName: 'Task',
      args: {
        description: '테스트 실행',
        prompt: '전체 테스트를 돌려줘.',
        subagent_type: 'Explore'
      }
    }),
    ...subagentStart('mock-task-board-bg', 'Explore', '테스트 실행'),
    emit({
      type: 'tool.call.completed',
      toolRunId: 'mock-task-board-bg',
      result: { status: 'async_launched', agentId: 'mock-agent-1' },
      isError: false
    }),
    subagentProgress('mock-task-board-bg', 'Bash', 8),
    delay(2000),
    subagentProgress('mock-task-board-bg', 'Bash', 17),
    delay(2000),
    subagentProgress('mock-task-board-bg', 'Bash', 24),
    ...closing('작업 목록과 백그라운드 작업을 우측 작업 타일에서 확인하세요.')
  ]
}

function subagentTaskRunningFragment(): MockStep[] {
  return [
    emit({ type: 'message.delta', delta: { text: '진행 중 서브에이전트를 재현합니다.' } }),
    emit({
      type: 'tool.call.started',
      toolRunId: 'mock-subagent-running-parent',
      toolName: 'Task',
      args: {
        description: '구현 구조 탐색',
        prompt: 'app 구현 구조를 조사해줘.',
        subagent_type: 'Explore'
      }
    }),
    ...subagentStart('mock-subagent-running-parent', 'Explore', '구현 구조 탐색'),
    // child Bash 가 결과 없이 진행 중 → 단일 항목 메타가 '· Bash · N' 로 표시된다.
    emit({
      type: 'tool.call.started',
      toolRunId: 'mock-subagent-running-child',
      parentToolRunId: 'mock-subagent-running-parent',
      toolName: 'Bash',
      args: { command: 'rg --files app/src | wc -l' }
    }),
    // 라이브 진행 — 현재 도구·도구수 증가 + 경과시간 틱 관찰(피드백 3 개별 시간 추적).
    subagentProgress('mock-subagent-running-parent', 'Bash', 3),
    delay(2000),
    subagentProgress('mock-subagent-running-parent', 'Bash', 5),
    delay(2000),
    subagentProgress('mock-subagent-running-parent', 'Bash', 7),
    delay(2000),
    emit({
      type: 'tool.call.completed',
      toolRunId: 'mock-subagent-running-child',
      parentToolRunId: 'mock-subagent-running-parent',
      result: { content: 'mock bash output' },
      isError: false,
      durationMs: 6000
    }),
    emit({
      type: 'message.completed',
      message: { text: 'app 구현 구조를 조사했습니다. 4-layer feature 아키텍처를 확인했습니다.' },
      parentToolRunId: 'mock-subagent-running-parent'
    }),
    subagentSettled('mock-subagent-running-parent', 6200, 7),
    emit({
      type: 'tool.call.completed',
      toolRunId: 'mock-subagent-running-parent',
      result: { summary: '구현 구조 탐색 완료', tokenCount: 12000 },
      isError: false,
      durationMs: 6200,
      subagentMeta: { model: SUBAGENT_MODEL, durationMs: 6200, toolUses: 7 }
    }),
    ...closing('진행 중 서브에이전트 재현이 끝났습니다.')
  ]
}

function planReviewFragment(): MockStep[] {
  return [
    emit({ type: 'message.delta', delta: { text: '계획을 검토해 주세요.' } }),
    {
      kind: 'approval',
      action: {
        kind: 'plan_review',
        request: {
          requestId: 'mock-full-plan',
          plan: '1. 텍스트\n2. 추론\n3. 도구\n4. 승인\n5. 질문'
        }
      },
      allow: [
        emit({ type: 'message.delta', delta: { text: '계획 승인 후 다음 단계로 진행합니다.' } })
      ],
      deny: [
        emit({ type: 'message.delta', delta: { text: '계획 거부 후에도 에러 점프를 재현합니다.' } })
      ]
    }
  ]
}

function errorFragment(): MockStep[] {
  return [
    emit({ type: 'message.delta', delta: { text: '처리 중입니다…' } }),
    delay(80),
    emit({ type: 'message.delta', delta: { text: '문제가 발생했습니다.' } }),
    emit({ type: 'error', error: mockError('mock stream retryable error') })
  ]
}

function errorJumpFragment(): MockStep[] {
  return [
    emit({
      type: 'message.delta',
      delta: { text: '마지막 도구 호출에서 에러 점프를 재현합니다.' }
    }),
    emit({
      type: 'tool.call.started',
      toolRunId: 'mock-error-jump',
      toolName: 'Bash',
      args: { command: 'exit 1' }
    }),
    emit({ type: 'error', error: mockError('full scenario tool error jump') })
  ]
}

export async function* runScenario(steps: MockStep[], ctx: MockCtx): AsyncGenerator<HarnessEvent> {
  for (const step of steps) {
    if (ctx.signal?.aborted) return
    if (step.kind === 'emit') {
      yield withEnvelope(step.event, ctx)
      continue
    }
    if (step.kind === 'delay') {
      await (ctx.sleep ?? sleep)(step.ms, ctx.signal)
      continue
    }
    if (step.kind === 'telemetry') {
      yield withEnvelope({ type: 'telemetry', usage: usageForRatio(ctx.contextUsageRatio) }, ctx)
      continue
    }

    const resolution = ctx.requestApproval
      ? await ctx.requestApproval(step.action)
      : ({ behavior: 'allow' } satisfies ApprovalResolution)
    if (ctx.signal?.aborted || (resolution.behavior === 'deny' && resolution.interrupt)) return
    const branch = resolution.behavior === 'allow' ? step.allow : step.deny
    const branchSteps = typeof branch === 'function' ? branch(resolution) : (branch ?? [])
    yield* runScenario(branchSteps, ctx)
  }
}

function prelude(): MockStep[] {
  return [emit({ type: 'session.updated', patch: { model: MODEL } })]
}

function closing(text: string): MockStep[] {
  return [emit({ type: 'message.completed', message: { text } }), { kind: 'telemetry' }]
}

function planApproval(requestId: string, plan: string): MockStep {
  return {
    kind: 'approval',
    action: { kind: 'plan_review', request: { requestId, plan } },
    allow: [
      emit({
        type: 'tool.call.started',
        toolRunId: 'mock-plan-exec',
        toolName: 'TodoWrite',
        args: { todos: ['요구사항 확인', '구현', '테스트'] }
      }),
      emit({
        type: 'tool.call.completed',
        toolRunId: 'mock-plan-exec',
        result: { ok: true },
        isError: false,
        durationMs: 20
      }),
      ...closing('계획이 승인되어 실행을 시작했습니다.')
    ],
    deny: (resolution) => {
      if (resolution.behavior === 'deny' && resolution.interrupt) return []
      return [
        emit({
          type: 'message.delta',
          delta: {
            text: `피드백 반영: ${resolution.behavior === 'deny' ? (resolution.message ?? '수정') : '수정'}`
          }
        }),
        {
          kind: 'approval',
          action: {
            kind: 'plan_review',
            request: {
              requestId: `${requestId}-revise`,
              plan: `${plan}\n4. 피드백 반영: ${
                resolution.behavior === 'deny' ? (resolution.message ?? '수정 요청') : '수정 요청'
              }`
            }
          },
          allow: [...closing('수정 계획이 승인되었습니다.')],
          deny: [...closing('수정 계획도 거부되어 중단합니다.')]
        }
      ]
    }
  }
}

function emit(event: MockEventTemplate): MockStep {
  return { kind: 'emit', event }
}

function delay(ms: number): MockStep {
  return { kind: 'delay', ms }
}

function withEnvelope(event: MockEventTemplate, ctx: MockCtx): HarnessEvent {
  const sessionId = 'sessionId' in event && event.sessionId ? event.sessionId : ctx.sessionId
  if (event.type === 'session.updated') {
    return {
      ...event,
      sessionId,
      patch: { ...event.patch, cwd: event.patch.cwd ?? ctx.cwd }
    } as HarnessEvent
  }
  return { ...event, sessionId } as HarnessEvent
}

function usageForRatio(ratio: number): ProviderReportedTelemetry {
  const total = Math.round(ratio * CONTEXT_WINDOW)
  const cacheReadTokens = Math.floor(total * 0.2)
  const cacheCreationTokens = Math.floor(total * 0.1)
  const inputTokens = total - cacheReadTokens - cacheCreationTokens
  const outputTokens = Math.max(1, Math.round(total * 0.01))
  return {
    model: MODEL,
    inputTokens,
    outputTokens,
    cacheReadTokens,
    cacheCreationTokens,
    costUsd: 0,
    // SDK 실측 경로(0134) 패리티 — mock-sonnet 폴백값과 동일한 200k 를 명시해 도넛 비율
    // 시뮬레이션(ratio 계산)이 실측/폴백 어느 경로로도 같은 값을 낸다.
    contextWindow: CONTEXT_WINDOW,
    modelUsage: {
      [MODEL]: {
        inputTokens,
        outputTokens,
        cacheReadTokens,
        cacheCreationTokens,
        costUsd: 0,
        contextWindow: CONTEXT_WINDOW
      }
    }
  }
}

function mockError(message: string): ClassifiedError {
  return {
    category: 'stream_error',
    message,
    retryable: true,
    provider: PROVIDER
  }
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) return Promise.resolve()
  return new Promise((resolve) => {
    const id = setTimeout(resolve, ms)
    signal?.addEventListener(
      'abort',
      () => {
        clearTimeout(id)
        resolve()
      },
      { once: true }
    )
  })
}
