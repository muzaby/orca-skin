import type { HarnessEvent } from '../common/harness-event'
import { deferClaudeQuery, loadClaudeSdk } from './sdk'
import { DEFAULT_CLAUDE_OUTPUT_STYLE, type ClaudePreferences } from '../../../shared/harness'
import { extensionChoices } from '../../../node/adapters/common/extension-control'
import { readClaudeInputDefinitions } from './input-definitions'
import type { OoMcpConfig } from '../../../node/adapters/common/mcp-config'
import { applyClaudeInputResources, claudeInputResources } from './input-resources'
import { canonicalJson } from '../../../shared/obj'
import { observeClaudePluginNames } from '../../../node/adapters/claude/plugin-observations'
import { claudeNativeResources } from './native-resources'
import {
  claudePluginDefaults,
  readClaudePluginCatalogAsync,
  type ClaudePluginCatalog
} from '../../../node/adapters/claude/plugin-catalog'
import { persistClaudePluginState } from './plugin-state'
import { ClaudeProjectReconciliation } from './project-reconciliation'
import { claudeProjectSettingsFiles, readClaudeProjectSettings } from './project-settings'
// ClaudeAdapter — @anthropic-ai/claude-agent-sdk 의 query() 함수를 통해 Claude Code 와 통신.
// CLI spawn 방식은 폐기 (Phase 3, 2026-05-18) — 외부 계약은 TRD §7.1,
// 내부 매핑은 architecture.md §5.4, SDK API 명세는 docs/spec/claude/agent-sdk/typescript.md 참조.

import type {
  CanUseTool,
  Options,
  PermissionResult,
  SDKMessage
} from '@anthropic-ai/claude-agent-sdk'
import type { Base64ImageSource } from '@anthropic-ai/sdk/resources/messages'
import { acpChildToolRun } from '../../../shared/acp-child-session'
import { PRODUCT_SLUG } from '../../../shared/product'
import { gitRootLineage } from '../../../node/adapters/common/git-root'
import { pluginPathKey } from '../../../node/adapters/claude/project-path'
import { McpAdmissionError } from '../common/turn'
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import type { AgentKind } from '../../../shared/agent-kind'
import {
  fromClaudePermissionMode,
  toClaudePermissionMode
} from '../../shared/harnesses/claude/permission-mode'
import type {
  ApprovalResolution,
  AskQuestion,
  ClassifiedError,
  DiffRequirementAnchor,
  PermissionAction,
  ProviderDescriptor
} from '../../../shared/ipc'
import {
  NORMALIZED_MODES,
  PLAN_APPROVED_MODE,
  type NormalizedPermissionMode
} from '../../../shared/permission-mode'
import type { SessionSchedule } from '../../../shared/session-schedules'
import { getTemporaryFilesPath } from '../../../node/infra/config/temp-path'
import { formatAttachmentPromptBlock } from '../common/attachment-prompt'
import { formatDiffRequirementsPrompt } from '../common/diff-requirements'
import type { AdapterSpawnEnvPatch } from '../common/harness-config'
import type {
  NativeHistoryRequest,
  NativeHistoryResult
} from '../../../node/adapters/common/native-history'
import { recoveredPrompt } from '../../../node/adapters/common/recovery'
import { isRiskyTool } from '../common/risky-tools'
import { runtimeApprovalToolNames } from '../../../node/adapters/common/runtime-tool-policy'
import type {
  ExtractedAttachmentImage,
  ExtractedAttachmentText,
  TurnContinuation,
  TurnRequest
} from '../common/turn'
import type { CompleteRequest, LiveTurn, SessionAdapter } from '../../../node/adapters/common/types'
import {
  adaptExecutionConfig,
  adaptPlugins,
  adaptSkills,
  adaptSystemPrompt,
  makeInputReceiptHook,
  makeTurnEndHook,
  mergeHooks,
  withPostCompactHook
} from './adapt'
import { claudeAgentKindEnv } from './agent-kind-env'
import { ClaudeBackgroundMapper } from './background'
import { envLookup, modelForCli } from './context-policy'
import { CLAUDE_DESCRIPTOR } from './descriptor'
import { buildEditPreview, nodeEditPreviewReader } from './edit-preview'
import { claudeErrorClassifier, errorEvent } from './error-classifier'
import { resolveClaudeExecutable, resolveClaudeExecutableIdentity } from './executable'
import { ClaudeInputReceipts } from './input-receipts'
import { ClaudeAcpSignals } from './acp-signals'
import {
  acpChildSession,
  backgroundFactNotification,
  createAcpContent,
  providerRecordNotification
} from '../common/acp-content'
import { ACP_CONFIG_DEFAULT, createAcpConfig } from '../common/acp-config'
import type { OoProviderRecord } from '../common/acp-extensions'
import type { BackgroundFact } from '../../../shared/background-task'
import type { EffortLevel } from '../../../shared/ipc'

// effort 설정 옵션의 선택지 — SDK `applyFlagSettings({ effortLevel })` 가 받는 값(`shared/ipc.ts` EffortLevel).
const EFFORT_LEVELS: readonly EffortLevel[] = ['low', 'medium', 'high', 'xhigh', 'max']
import { createAcpLifecycle } from '../common/acp-lifecycle'
import { acpUserRequester } from '../common/acp-requests'
import { OO_BACKGROUND_TOOL_CALL } from '../common/acp-extensions'
import {
  ACP_INTERNAL_ERROR,
  ACP_INVALID_PARAMS,
  ACP_METHOD_NOT_FOUND,
  ACP_REQUEST_CANCELLED,
  AcpPortError,
  acpPromptUnsentError,
  withAcpContent,
  type AcpLifecycleSignal
} from '../common/acp-port'
import { acpAgentApp, aliasSessionSink, createAcpSink } from '../common/acp-connection'
import { createAcpPromptQueue } from '../common/acp-prompt'
import { claudeToNormalized, type MapContext } from './map'
import { readClaudeNativeHistory } from './native-history'
import { claudeNativePaths } from '../../../node/adapters/claude/native-paths'
import { makeOutputFilesHook } from './output-files'
import { formatPlanFeedbackPrompt } from './plan-feedback'
import {
  makePlanFileHook,
  nodePlanFileReader,
  readDeclaredPlanFile,
  readTrackedPlanFile,
  type PlanFile,
  type PlanFileCell
} from './plan-file'
import { resolvePlanReview } from './plan-text'
import { adaptRuntimeTools } from './runtime-tools'
import { readClaudeSessionSchedules } from './schedules'
import { createSessionInputStream, type TurnInputContent } from './streaming-input'
import { makeWorkspaceGuardHook, resolveGuardRoots } from './workspace-guard'
import { makeMcpExclusionHook } from './mcp-exclusion'

const requireFn = createRequire(import.meta.url)

// 설치된 SDK 버전은 프로세스 수명 동안 바뀌지 않는다 — 채널마다 package.json 을 다시 읽지 않는다.
let sdkVersion: string | undefined
function sdkPackageVersion(): string {
  sdkVersion ??= (
    JSON.parse(
      readFileSync(
        join(dirname(requireFn.resolve('@anthropic-ai/claude-agent-sdk')), 'package.json'),
        'utf8'
      )
    ) as { version: string }
  ).version
  return sdkVersion
}

// 멈출 수 없는 터미널·도구 호출 — 모르는 · 끝난 · cancel 능력을 알리지 않은 대상(ACP -32602).
const notCancellable = (): AcpPortError =>
  new AcpPortError({ code: ACP_INVALID_PARAMS, message: 'Not cancellable' })

// SDK 가 spawn 할 claude 실행 파일 경로(**앱 동봉 번들 단일 출처** — 호스트 설치본은 안 본다,
// 0215 D-028). 부팅 1회 해석. undefined 면 옵션을 생략해 SDK 기본 해석에 위임(dev/비패키징 —
// 같은 번들 파일에 도달한다). 근거·패키징 배경은 claude-executable.ts.
// query options 스프레드용으로 파생 옵션을 1회 만든다(runCompletion·sendMessage 공용).
const claudeExecutable = resolveClaudeExecutable()
const claudeExecutableOption = claudeExecutable
  ? { pathToClaudeCodeExecutable: claudeExecutable }
  : {}

// AskUserQuestion 회피 안내 — skip(deny) 시 Claude 에 전달할 거부 메시지.
const ASK_SKIP_MESSAGE = '사용자가 질문에 답하지 않고 건너뛰었습니다. 최선의 판단으로 진행하세요.'
// 계획 거부 — 에이전트가 재제안·재작성하지 않고 멈추도록 지시. 거부는 clean deny(interrupt 없음)로
// 보내 이 메시지가 모델에 전달되게 하고, 모델이 짧게 응답한 뒤 턴이 자연 종료되도록 한다.
const PLAN_REJECT_MESSAGE =
  '사용자가 계획을 거부했습니다. 다른 계획이나 제안 없이 여기서 중단하세요.'
// 일반 도구 거부 기본 사유 (resolution.message 부재 시).
const TOOL_DENY_MESSAGE = '사용자가 도구 실행을 거부했습니다.'
// 단일 권한 콜백(requestApproval)을 claude 의 canUseTool 로 어댑트한다. SDK 고유의
// canUseTool/PermissionResult/도구이름(AskUserQuestion·ExitPlanMode) 형태를 어댑터 내부에만
// 가둬, 어댑터 경계(TurnRequest)는 중립 콜백 하나(requestApproval: PermissionAction →
// ApprovalResolution)만 노출한다 — opencode 어댑터가 동일 콜백을 자기 메커니즘으로 소비 가능.
// 순수 매핑이라 단위 테스트 대상.
//
// - AskUserQuestion → ask_question. allow 면 updatedInput 의 answers/response 를 questions 와
//   함께 echo(도구 처리 규약). deny 면 ASK_SKIP_MESSAGE.
// - ExitPlanMode → plan_review. allow=실행(input echo) / deny+message=수정(피드백) /
//   deny(message 없음)=거부(중단).
// - 위험 도구(isRiskyTool) → tool_approval. resolution 을 PermissionResult 로 직접 매핑.
// - 안전 도구(또는 콜백 미주입) → allow passthrough(현행 무-권한-UI 동작 보존).
// 서브에이전트 호출 도구 이름 — v2.x 에서 'Task'→'Agent' 로 바뀌어 둘 다 본다(가이드 §4).
function isSubagentTool(toolName: string): boolean {
  return toolName === 'Agent' || toolName === 'Task'
}

function subagentTypeOf(input: unknown): string | undefined {
  const v = (input as { subagent_type?: unknown })?.subagent_type
  return typeof v === 'string' && v.trim() !== '' ? v : undefined
}

// 중단된 서브에이전트 재호출 거부 사유(가이드 §6-A) — 메인이 우회 경로를 모색하도록 유도.
const SUBAGENT_BLOCKED_MESSAGE =
  '사용자가 이 작업을 취소했습니다. 해당 서브에이전트를 다시 호출하지 말고 다른 방식으로 진행하세요.'

interface CanUseToolOptions {
  providerGeneration?: string
  planApprovalMode?: NormalizedPermissionMode
  getMainApprovalSignal?: () => AbortSignal | undefined
  // 중단된 서브에이전트 타입이면 재호출을 deny(가이드 §6-A). 미주입이면 차단 없음.
  isSubagentBlocked?: (subagentType: string | undefined) => boolean
  // 이번 턴 메인 에이전트의 마지막 서술(0215). `ExitPlanMode` 입력에 계획이 실려 오지 않는
  // 모델에서 파일 출처·입력 다음의 폴백이다.
  getPlanNarrative?: () => string | undefined
  getPlanFiles?: (input: unknown) => Promise<{ tracked?: PlanFile; declared?: PlanFile }>
  // readOnlyHint가 true가 아닌 runtime MCP 도구의 완전한 SDK 이름 집합. 미주입이면
  // 기존 위험 도구 정책만 적용한다.
  runtimeApprovalToolNames?: ReadonlySet<string>
}

export function makeCanUseTool(
  requestApproval?: (
    action: PermissionAction,
    signal?: AbortSignal,
    toolCallId?: string
  ) => Promise<ApprovalResolution>,
  opts: CanUseToolOptions = {}
): CanUseTool {
  type CanUseToolArgs = Parameters<CanUseTool>
  const decisions = new Map<string, Promise<PermissionResult>>()
  // options.signal: SDK 가 이 권한요청을 취소하면(control_cancel_request) abort 된다. requestApproval
  // 로 전달해 broker 가 그 신호로도 해소되게 한다 — 무시하면 canUseTool 이 영영 await 에 걸린다.
  const decide = async (
    toolName: CanUseToolArgs[0],
    input: CanUseToolArgs[1],
    options: CanUseToolArgs[2]
  ): Promise<PermissionResult> => {
    const signal = options?.signal
    const providerRequest =
      typeof options?.requestId === 'string' && typeof options.toolUseID === 'string'
        ? {
            requestId: options.requestId,
            toolUseId: options.toolUseID,
            ...(typeof options.agentID === 'string' ? { agentId: options.agentID } : {}),
            ...(opts.providerGeneration ? { generation: opts.providerGeneration } : {})
          }
        : undefined
    // 서브에이전트 호출 — 재호출 차단(deny)만 판정하고 입력은 passthrough(0143). CLI 2.1.198+
    // 기본 = 백그라운드이며 Orcinus orca 런타임(listen 턴)이 이를 기본 경로로 소화한다. run_in_background
    // 는 주입하지 않는다 — 모델이 명시한 값(동기 실행 opt-out 포함)을 그대로 존중한다.
    if (isSubagentTool(toolName)) {
      const subagentType = subagentTypeOf(input)
      if (opts.isSubagentBlocked?.(subagentType)) {
        return { behavior: 'deny', message: SUBAGENT_BLOCKED_MESSAGE }
      }
      return { behavior: 'allow', updatedInput: input }
    }
    const needsApproval =
      requestApproval !== undefined &&
      (toolName === 'AskUserQuestion' ||
        toolName === 'ExitPlanMode' ||
        isRiskyTool(toolName) ||
        opts.runtimeApprovalToolNames?.has(toolName) === true)
    const childRequest = options?.agentID !== undefined
    // 요청이 속한 세션과 requires_action 은 요청기(처리기 client 로 가는 ACP 요청)가 정한다(ADR-023).
    const ask = (action: PermissionAction, waitSignal?: AbortSignal): Promise<ApprovalResolution> =>
      requestApproval!(action, waitSignal, options?.toolUseID)
    // 첫 await 전에 원래 main 턴 소유권을 잡는다. await 뒤 최신 턴 getter를 다시 읽지 않는다.
    const mainSignal = needsApproval && !childRequest ? opts.getMainApprovalSignal?.() : undefined
    const approvalSignal = mainSignal
      ? signal
        ? AbortSignal.any([mainSignal, signal])
        : mainSignal
      : signal
    if (needsApproval && approvalSignal?.aborted) {
      return { behavior: 'deny', message: TOOL_DENY_MESSAGE }
    }
    if (toolName === 'AskUserQuestion' && requestApproval) {
      const questions = Array.isArray((input as { questions?: unknown }).questions)
        ? (input as { questions: AskQuestion[] }).questions
        : []
      const res = await ask(
        {
          kind: 'ask_question',
          request: { requestId: '', questions },
          ...(providerRequest ? { input, providerRequest } : {})
        },
        approvalSignal
      )
      if (res.behavior === 'deny') {
        return { behavior: 'deny', message: ASK_SKIP_MESSAGE }
      }
      const ui = (res.updatedInput ?? {}) as {
        answers?: Record<string, string | string[]>
        response?: unknown
      }
      return {
        behavior: 'allow',
        updatedInput: {
          ...input,
          answers: ui.answers ?? {},
          ...(typeof ui.response === 'string' ? { response: ui.response } : {})
        }
      }
    }
    if (toolName === 'ExitPlanMode' && requestApproval) {
      // 파일 정본은 입력이 차 있어도 확인한다. CLI 주입 캐시가 낡았거나 custom 인프라가
      // 필드를 잘못 파싱한 경우 요청 본문과 allow 입력을 함께 보정한다(0249 ΔV1).
      const files = childRequest ? undefined : await opts.getPlanFiles?.(input)
      const resolved = resolvePlanReview(input, {
        ...files,
        narrative: childRequest ? undefined : opts.getPlanNarrative?.()
      })
      const res = await ask(
        {
          kind: 'plan_review',
          request: { requestId: '', plan: resolved.plan },
          ...(providerRequest ? { input: resolved.updatedInput, providerRequest } : {})
        },
        approvalSignal
      )
      if (res.behavior === 'allow') {
        // 계획 승인 = plan 모드 종료. 모드 전환을 **allow 응답에 동봉**해 단일 control_response 로
        // 원자 적용한다 — 별도 setPermissionMode control_request 를 쓰면 allow 가 먼저 도착해
        // 모델이 이미 다음 도구를 부르기 시작하는 순서 경쟁이 남는다. destination='session' 은
        // 인메모리 세션 스코프(설정 파일 미기록) — localSettings/projectSettings 는 쓰지 않는다.
        return {
          behavior: 'allow',
          updatedInput: resolved.updatedInput,
          ...(childRequest
            ? {}
            : {
                updatedPermissions: [
                  {
                    type: 'setMode',
                    mode: toClaudePermissionMode(opts.planApprovalMode ?? PLAN_APPROVED_MODE),
                    destination: 'session'
                  }
                ]
              })
        }
      }
      // deny: planFeedback(구조화 코멘트) 우선 — 자기서술 블록이라 '사용자 수정 요청:' 프리픽스
      // 없이 직렬화. 없으면 message(단순 수정), 둘 다 없으면 거부(reject — turn abort 는 router).
      if (res.planFeedback) {
        return { behavior: 'deny', message: formatPlanFeedbackPrompt(res.planFeedback) }
      }
      if (res.message) {
        return { behavior: 'deny', message: '사용자 수정 요청: ' + res.message }
      }
      return { behavior: 'deny', message: PLAN_REJECT_MESSAGE }
    }
    if (
      requestApproval &&
      (isRiskyTool(toolName) || opts.runtimeApprovalToolNames?.has(toolName))
    ) {
      const res = await ask(
        {
          kind: 'tool_approval',
          toolName,
          input,
          ...(providerRequest ? { providerRequest } : {})
        },
        approvalSignal
      )
      if (res.behavior === 'allow') {
        return {
          behavior: 'allow',
          updatedInput: (res.updatedInput as Record<string, unknown> | undefined) ?? input
        }
      }
      return {
        behavior: 'deny',
        message: res.message ?? TOOL_DENY_MESSAGE,
        ...(res.interrupt ? { interrupt: res.interrupt } : {})
      }
    }
    return { behavior: 'allow', updatedInput: input }
  }

  // SDK Query 하나의 수명 동안 requestId+generation을 보존한다. 재전달이 pending/settled 어느
  // 상태에서 와도 같은 Promise를 돌려 UI와 control response의 중복을 막고, Query 퇴역 시
  // 클로저와 함께 전체 세대 캐시가 회수된다.
  return (toolName, input, options) => {
    if (typeof options?.requestId !== 'string') return decide(toolName, input, options)
    const key = JSON.stringify([opts.providerGeneration ?? '', options.requestId])
    const existing = decisions.get(key)
    if (existing) return existing
    const decision = decide(toolName, input, options)
    decisions.set(key, decision)
    return decision
  }
}

// `prepareTurn` 이 스폰 전에 읽어 둔 것. `sendMessage` 는 디스크의 플러그인 설정을 다시 읽지 않는다.
interface ClaudeTurnPreparation {
  readonly kind: 'claude-turn'
  readonly pluginDefaults: Record<string, boolean>
  readonly deploymentRevision?: number
  readonly nativeDefinitions: OoMcpConfig
  readonly choices: Record<string, boolean>
  readonly plugins: ClaudePluginCatalog
}

// 준비 없이 온 요청은 실패다 — 동기 읽기로 대신하지 않는다(스폰 경계에 디렉토리 순회를 되돌린다).
function claudePreparation(value: unknown): ClaudeTurnPreparation {
  if ((value as ClaudeTurnPreparation | undefined)?.kind !== 'claude-turn') {
    throw new Error('Claude turn was not prepared')
  }
  return value as ClaudeTurnPreparation
}

export class ClaudeAdapter implements SessionAdapter {
  constructor(
    private readonly extensionControl?: import('../../../node/adapters/common/extension-control').ExtensionControl,
    private readonly preferences?: () => ClaudePreferences | undefined
  ) {}
  async recoverSession({
    sessionId
  }: NativeHistoryRequest): Promise<{ sessionId: string; freshStart: boolean }> {
    let replacement = randomUUID()
    while (replacement === sessionId) replacement = randomUUID()
    return { sessionId: replacement, freshStart: true }
  }

  readHistory(req: NativeHistoryRequest): Promise<NativeHistoryResult> {
    return readClaudeNativeHistory(req)
  }
  readonly id = 'claude' as const
  // 모든 입력을 포트 prompt 로 받는다 — 처리기는 채널을 열기만 하고 prompt 를 보낸다(0353 · ADR-021).
  readonly acpPrompt = true as const

  agentSpawnEnv(agentKind: AgentKind): AdapterSpawnEnvPatch {
    return claudeAgentKindEnv(agentKind)
  }

  // 정적 능력 서술자 (claude-probe.ts 의 단일 출처를 반환 — drift 없음).
  describe(): ProviderDescriptor {
    return CLAUDE_DESCRIPTOR
  }

  // 어댑터 소유 에러 정규화 — claude 분류기에 위임하고 provider 는 자기 id 로 채운다.
  classifyError(error: unknown, phase: string): ClassifiedError {
    return claudeErrorClassifier.classify(error, { provider: this.id, phase })
  }

  async isInstalled(): Promise<{ installed: boolean; version?: string; usable: boolean }> {
    try {
      const pkg = requireFn('@anthropic-ai/claude-agent-sdk/package.json') as { version?: string }
      return { installed: true, version: pkg.version, usable: true }
    } catch {
      return { installed: false, usable: true }
    }
  }

  // SDK 의 optionalDependencies 가 platform binary 를 자동 동봉하므로 별도 설치 절차 없음.
  // 인터페이스 호환을 위해 즉시 complete 를 yield. opencode 어댑터 도입 시점에 본 메소드를
  // SessionAdapter 에서 optional 로 낮추거나 별도 인터페이스로 분리하는 것을 검토.
  async *install(): AsyncIterable<{ step: string; log?: string; error?: string; done?: boolean }> {
    yield { step: 'complete', done: true }
  }

  async complete(req: CompleteRequest): Promise<string> {
    // 모델은 호출자가 요청 전에 결정해 CompleteRequest.model 로 넘긴다 (저가 모델 보유 시
    // 그것을, 없으면 provider default — title-generation/resolveTurnProvider). 어댑터는 받은
    // model 그대로 실행하며, model 미지정이면 runCompletion 이 생략해 SDK 기본 모델을 쓴다.
    // 실패-후-재시도 폴백은 두지 않는다(사전 결정으로 대체). 실패는 호출자가 graceful 처리.
    return this.runCompletion(req)
  }

  private async runCompletion(req: CompleteRequest): Promise<string> {
    const abortController = new AbortController()
    const onAbort = (): void => abortController.abort()
    if (req.signal?.aborted) abortController.abort()
    else req.signal?.addEventListener('abort', onAbort, { once: true })

    // provider settings flag 주입 — sendMessage 경로와 대칭.
    // settingSources 는 ['project','local'] 로 명시해 user 소스를 배제한다(handoff 0117 — 0028
    // 의 "생략=기본 소스 상속" supersede). provider settings(env 포함 인라인 JSON, adaptSettings)
    // 가 사용자 전역 ~/.claude/settings.json 개입 없이 적용된다.
    // options.env(adaptEnv)에는 시스템(턴) env 만.
    const options: Options = {
      abortController,
      maxTurns: 1,
      tools: [],
      allowedTools: [],
      // 제목 생성 complete 경로는 도구/스킬/MCP 가 필요 없는 1-shot 요약이다.
      // plugin 로딩은 chat sendMessage 경로에만 적용한다.
      persistSession: false,
      ...claudeExecutableOption,
      ...adaptExecutionConfig(req.providerSettings?.settings, req.env, getTemporaryFilesPath()),
      ...(req.cwd ? { cwd: req.cwd } : {}),
      ...(req.model ? { model: req.model } : {})
    }

    try {
      const chunks: string[] = []
      const { query } = await loadClaudeSdk()
      for await (const msg of query({ prompt: req.prompt, options })) {
        const text = assistantText(msg)
        if (text) chunks.push(text)
      }
      return chunks.join('').trim()
    } finally {
      req.signal?.removeEventListener('abort', onAbort)
    }
  }

  // **장수명 세션 채널**을 연다(0067 — 구 PR③ 옵션 A 의 턴-스코프 폐기). prompt 를 세션 수명
  // 동안 열려있는 AsyncIterable 로 넘겨, result 후에도 서브프로세스가 살아남아 후속 턴을
  // `pushTurn`(라이브 setter + content push)으로 이어받는다. 스트림 절단(1 프레임=1 턴)은
  // SessionRuntime 몫이고, 입력 close 는 세션 폐기(LRU 축출·종료·respawn 경계·에러)에서만.
  async prepareTurn(req: TurnRequest, signal: AbortSignal): Promise<ClaudeTurnPreparation> {
    const nativeRoot = claudeNativePaths(
      envLookup(req.env, req.providerSettings?.settings, process.env),
      undefined,
      req.cwd
    ).root
    const deploymentRevision = this.extensionControl?.deploymentRevision?.()
    const choices = this.extensionControl?.global('claude') ?? {}
    const flags = extensionChoices(choices, 'plugin')
    const pluginDefaults = claudePluginDefaults(nativeRoot, req.providerSettings?.settings)
    signal.throwIfAborted()
    const plugins = await readClaudePluginCatalogAsync(
      req.cwd,
      nativeRoot,
      req.providerSettings?.settings ?? {},
      true,
      pluginDefaults,
      flags
    )
    const nativeDefinitions = await readClaudeInputDefinitions(
      req.cwd,
      nativeRoot,
      !!envLookup(
        req.env,
        req.providerSettings?.settings,
        process.env
      )('CLAUDE_CONFIG_DIR')?.trim(),
      choices
    )
    signal.throwIfAborted()
    return {
      kind: 'claude-turn',
      pluginDefaults,
      plugins,
      choices,
      nativeDefinitions,
      deploymentRevision
    }
  }

  sendMessage(req: TurnRequest): LiveTurn {
    const prepared = claudePreparation(req.prepared)
    return this.openChannel(req, prepared)
  }

  private openChannel(req: TurnRequest, prepared: ClaudeTurnPreparation): LiveTurn {
    const { pluginDefaults, plugins: nativePlugins } = prepared
    const {
      sessionId,
      text,
      cwd,
      signal,
      extensions,
      env,
      permissionMode,
      model,
      effort,
      isSubagentBlocked
    } = req

    const nativeId = req.nativeSessionId ?? sessionId
    const routeSessionId = (id: string): string => (sessionId && id === nativeId ? sessionId : id)

    let appliedOutputStyle = this.preferences?.()?.outputStyle ?? DEFAULT_CLAUDE_OUTPUT_STYLE
    const settings: Record<string, unknown> = {
      ...req.providerSettings?.settings,
      outputStyle: appliedOutputStyle
    }
    const contextEnv = envLookup(env, settings, process.env)
    const executionModel = modelForCli(model, contextEnv, settings?.model)

    // 매퍼 컨텍스트 — sessionId 는 init(=session.updated)에서 갱신된다(resume 면 초기값이 그 id).
    // handoffArrival(0127): 핸드오프 도착 턴 표식 — 경계 이전 승계 컨텍스트 usage 를 매퍼가 무효화.
    const ctx: MapContext = {
      sessionId: sessionId ?? '',
      cwd,
      ...(req.handoff === true ? { handoffArrival: true } : {})
    }
    const cliIdentity = claudeExecutable ?? resolveClaudeExecutableIdentity()
    const backgroundMapper = new ClaudeBackgroundMapper({
      sdkVersion: sdkPackageVersion(),
      ...(cliIdentity ? { cliPath: cliIdentity } : {})
    })

    const abortController = new AbortController()
    const onAbort = (): void => abortController.abort()
    if (signal?.aborted) abortController.abort()
    else signal?.addEventListener('abort', onAbort)

    // 세션-스코프 입력 스트림 — close() 까지 미종료(streaming-input.ts 가 불변식 격리).
    // 응답 중 입력은 로컬 held 로 남는다. 응답 종료 후 앱의 자동 연속 턴이 병합 배치를
    // pushTurn 으로 전달하며, 도구 경계에서는 입력을 회수하거나 주입하지 않는다.
    // 스폰 초기 입력 = 프렐류드(채널 사망 후 이월 배치 — 각자 uuid 로 개별 echo→커밋) 다음에
    // 본 프롬프트. CLI 는 턴 시작에 전부 coalesce 해 개별 user 메시지로 소비한다(명세 C9).
    const batchContent = (
      b: Pick<TurnContinuation, 'text' | 'attachmentTexts' | 'attachmentImages' | 'requirements'>
    ): TurnInputContent =>
      buildTurnContent(
        b.text,
        b.attachmentTexts ?? [],
        b.attachmentImages ?? [],
        b.requirements ?? []
      )
    const latestChoices = (): Record<string, boolean> =>
      this.extensionControl?.global('claude') ?? {}
    const deploymentChanged = (): boolean =>
      prepared.deploymentRevision !== this.extensionControl?.deploymentRevision?.()
    const startup = claudeInputResources(
      extensions,
      prepared.choices,
      nativePlugins,
      prepared.nativeDefinitions
    )
    let appliedChoices = canonicalJson(prepared.choices)
    // 열기만 하는 채널(0353)은 입력을 넣지 않는다 — 프렐류드·본 프롬프트는 포트 prompt 로 차례로 온다.
    const initialInputs = req.openOnly
      ? []
      : [
          ...(req.preludes ?? []).map((b) => ({ content: batchContent(b), uuid: b.uuid })),
          {
            content: batchContent({ ...req, text: recoveredPrompt(req.recovery?.history, text) }),
            ...(req.promptUuid !== undefined ? { uuid: req.promptUuid } : {})
          }
        ]
    if (!req.openOnly && req.recovery && req.promptUuid) req.recovery.onPrompt(req.promptUuid)
    const receipts = new ClaudeInputReceipts()
    // ACP 싱크(0362 D-004) — 수명 기계와 사용자 응답 요청은 연결의 client 문맥으로 보낸다. 연결 전 갱신은 쌓는다.
    // 네이티브 세션 id 의 갱신은 Orcinus orca 세션 id 로 바꿔 보낸다(0348) — 싱크에서 한 번만 바꾼다.
    const acpSink = createAcpSink()
    const acpOut =
      req.nativeSessionId && req.sessionId && req.nativeSessionId !== req.sessionId
        ? aliasSessionSink(acpSink.sink, req.nativeSessionId, req.sessionId)
        : acpSink.sink
    // ACP v2 에이전트 포트(0347) — 하네스 신호를 수명 기계에 넣는다. 아직 판정에는 쓰지 않는다.
    const lifecycle = createAcpLifecycle(acpOut, sessionId ?? '')
    // 갱신을 수명 기계에 넣는다 — 처리기는 연결 순서대로 받는다(0362 D-004).
    const applyBatchAcp = (signals: readonly AcpLifecycleSignal[]): void => {
      for (const signal of signals) lifecycle.apply(signal)
    }
    // 원본 메시지 기록(0362 D-007) — 수명 기계를 거치지 않고 연결 순서대로 보낸다(세션이 묶이기 전 메시지도 간다).
    // 기록의 세션은 표시 세션으로 바꿔 보낸다 — 배치 쪽 `routeNativeSession` 과 같은 규칙이다(0348 복구).
    const sendProviderRecords = (records: readonly OoProviderRecord[]): void => {
      for (const record of records) acpOut.extension?.(providerRecordNotification(record))
    }
    // 백그라운드 사실은 확장 알림으로 보낸다(0362 D-019) — 배치는 그 뒤에 라우팅 자리로만 나간다. 세션은 표시 세션으로 바꾼다.
    const sendBackgroundFacts = (facts: readonly BackgroundFact[]): void => {
      for (const fact of facts)
        acpOut.extension?.(
          backgroundFactNotification({ ...fact, sessionId: routeSessionId(fact.sessionId) })
        )
    }
    // 사용자 응답 요청(ADR-023) — main 요청은 채널 세션, 하위 에이전트 요청은 그 작업(task_id = agentID)을 띄운
    // Agent 도구의 하위 세션이다. 그 작업을 아직 모르면 요청을 낼 세션이 없다 — 허락이 아니다.
    const approve = acpUserRequester(acpOut, lifecycle, (action, toolCallId) => {
      const agentId = action.providerRequest?.agentId
      if (agentId === undefined) return { toolCallId }
      const parent = ctx.taskToolUseById?.get(agentId)
      return parent ? { sessionId: acpChildSession(parent), toolCallId } : undefined
    })
    const acpSignals = new ClaudeAcpSignals()
    // Claude 는 작업을 하나씩 멈출 수 있다(SDK stopTask) — 터미널 · 합성 도구 호출 · 하위 세션에 cancel 능력을 알린다(ADR-025).
    const acpContent = createAcpContent(undefined, { cancel: true })
    // 설정 옵션(ADR-020) — 모델·권한 모드·effort. 적용은 SDK 라이브 setter 다(채널을 다시 띄우지 않는다).
    const modelChoices = req.modelOptions ?? []
    const acpConfig = createAcpConfig(
      [
        {
          configId: 'model',
          name: '모델',
          category: 'model',
          initial: model ?? ACP_CONFIG_DEFAULT,
          options: () => modelChoices,
          accepts: (value) =>
            modelChoices.length === 0 || modelChoices.some((choice) => choice.value === value),
          apply: (value) =>
            handle.setModel(
              modelForCli(
                value === ACP_CONFIG_DEFAULT ? undefined : value,
                contextEnv,
                settings?.model
              )
            )
        },
        {
          configId: 'permission_mode',
          name: '권한 모드',
          category: 'mode',
          initial: permissionMode ?? 'default',
          options: () => NORMALIZED_MODES.map((mode) => ({ value: mode, name: mode })),
          accepts: (value) => (NORMALIZED_MODES as readonly string[]).includes(value),
          apply: async (value) => {
            await handle.setPermissionMode(
              toClaudePermissionMode(value as NormalizedPermissionMode)
            )
          }
        },
        {
          configId: 'effort',
          name: '생각 수준',
          category: 'thought_level',
          initial: effort ?? ACP_CONFIG_DEFAULT,
          options: () => EFFORT_LEVELS.map((level) => ({ value: level, name: level })),
          accepts: (value) => (EFFORT_LEVELS as readonly string[]).includes(value),
          apply: async (value) => {
            await handle.applyFlagSettings({ effortLevel: value as EffortLevel })
          }
        }
      ],
      (configOptions) =>
        lifecycle.apply({
          kind: 'update',
          update: { sessionUpdate: 'config_option_update', configOptions }
        })
    )
    acpConfig.announce()
    if (!req.openOnly) {
      for (const b of req.preludes ?? [])
        acpSignals.deliver(b.uuid, [{ type: 'text', text: b.text }])
      if (req.promptUuid !== undefined)
        acpSignals.deliver(req.promptUuid, [{ type: 'text', text: req.text }])
    }
    const checkInitial = !req.openOnly && (!!this.extensionControl || !!startup.targets.length)
    if (!checkInitial) for (const item of initialInputs) receipts.submitted(item.content, item.uuid)
    const input = createSessionInputStream(checkInitial ? [] : initialInputs)
    const pushInput = (content: TurnInputContent, uuid?: string): boolean => {
      if (!input.push(content, uuid)) return false
      receipts.submitted(content, uuid)
      return true
    }

    // 압축 요약 surface (0064 r3) — PostCompact hook 이 전달한 compact_summary 를 assistant
    // 메시지로 승격할 대기열. hook 콜백은 스트림 밖에서 도착하므로 events() 가 SDK 메시지
    // 경계마다 드레인해 [compact 구분선 → 요약 메시지] 순서로 합류시킨다.
    const compactSummaries: string[] = []

    // 턴 종료 신호 대기열 (0211 ΔV6 D-115). `Stop` hook 은 스트림 밖에서 도착하므로 압축 요약과
    // 같은 형태로 적재하고 events() 가 SDK 메시지 경계마다 드레인한다. 예약 스냅샷도
    // 동기적으로 복사만 하며 hook 안에서 조회나 renderer 응답을 기다리지 않는다.
    const scheduleSnapshots: SessionSchedule[][] = []
    const capturedOutputs: Array<{
      event: Extract<HarnessEvent, { type: 'output.captured' }>
      signal: AbortSignal
      responseScope?: number
    }> = []
    // The initial input already owns a response, even if its Stop hook races the
    // iterator's first assistant message. Later responses reopen on main input/output.
    let responseScope = 1
    let responseOpen = true
    let submittedPrompt = req.promptUuid
    let completedResponse = false

    // Workspace 격리(0075) — 작업 폴더(cwd) 밖 r/w 를 PreToolUse 가드 훅으로 막는다. additionalDirectories
    // 는 옵션과 훅이 **같은 배열**을 공유해 드리프트를 막는다(가이드 §5). 값은 컴포저 참조 경로
    // 신규 칩 또는 유휴 Work의 명시 폴더 추가가 DB를 거쳐 턴 요청에 실린다.
    const additionalDirectories: string[] = [
      ...new Set([
        ...(req.extraDirs ?? []),
        getTemporaryFilesPath(),
        ...(extensions.outputFiles ? [extensions.outputFiles.directory] : [])
      ])
    ]
    const runtimeToolApprovalNames = runtimeApprovalToolNames(startup.runtimeTools)
    // 실행 전 편집 미리보기(0229) — 가드 훅과 **같은 입력**으로 루트를 턴당 1회 푼다. 편집이 쓸 수
    // 없는 경로는 미리보기로도 읽지 않는다.
    const nativePaths = claudeNativePaths(contextEnv, undefined, cwd)
    // Local SDK roots use @inline; their marketplace keys cannot disable them.
    const nativePluginFlags = {
      ...pluginDefaults,
      ...Object.fromEntries(
        nativePlugins.installations.flatMap((plugin) => [
          [plugin.key, false],
          [`${plugin.name}@inline`, plugin.enabled]
        ])
      )
    }
    const previewRoots = resolveGuardRoots(cwd, additionalDirectories, nativePaths.root)
    const readForPreview = nodeEditPreviewReader()
    const plansDir = nativePaths.plans
    const planFileCell: PlanFileCell = {}
    const readForPlan = nodePlanFileReader()
    const getPlanFiles = async (
      input: unknown
    ): Promise<{ tracked?: PlanFile; declared?: PlanFile }> => ({
      tracked: await readTrackedPlanFile(planFileCell, readForPlan),
      declared: await readDeclaredPlanFile(input, plansDir, readForPlan)
    })

    // MCP servers this input could not confirm — the PreToolUse gate denies their tools (0337).
    let excludedMcp: ReadonlySet<string> = new Set()
    const handle = deferClaudeQuery((sdk) =>
      sdk.query({
        prompt: input.stream,
        options: {
          // fork/handoff(0064) — forkFrom 세션의 이력 복사본으로 시작하되 SDK 가 새 session_id
          // 를 발급한다(원본 불변). 새 id 는 init(session.updated)에서 ctx 로 흡수된다.
          ...(req.recovery?.freshStart
            ? { sessionId: nativeId ?? undefined }
            : { resume: req.forkFrom ?? nativeId ?? undefined }),
          ...(req.forkFrom !== undefined ? { forkSession: true } : {}),
          includePartialMessages: true,
          agentProgressSummaries: true,
          perTaskStopAffordance: true,
          // steer echo 의 전제 조건(0060 D5). CLI 는 mid-turn drain 한 큐 커맨드(steer)를
          // `--replay-user-messages` 일 때만 user(isReplay: content=원문, uuid=source_uuid=Orcinus orca
          // batch uuid) 메시지로 output 스트림에 되돌린다 — 기본 off 라 echo 가 아예 안 와서
          // D1 커밋 신호가 영영 발화하지 않았다(v0.3.143 바이너리 직렬화 게이트 실측:
          // `replayUserMessages: h=!1` + `h && attachment.type==="queued_command"` 분기).
          // SDK Options 에 1급 필드가 없어 extraArgs(값 null = bare flag)로 넘긴다.
          // 부작용인 턴 첫 프롬프트 replay echo 는 coordinator 의 매칭 실패 무시로 흡수된다.
          extraArgs: { 'replay-user-messages': null },
          // 서브에이전트(Task) child 의 text/thinking 블록도 forward 받는다 — 기본은 tool_use/
          // tool_result 만 와서 서브에이전트 답변이 우측 패널에 안 보였다(handoff 0044 피드백 2).
          forwardSubagentText: true,
          cwd,
          // 작업 폴더 밖 파일툴 write 스코프를 넓히지 않도록 SDK 내장 스코프에도 동일 배열을 반영(가드 훅과 짝).
          additionalDirectories,
          abortController,
          // claude 실행 파일 경로(앱 동봉 번들 단일 출처). undefined 면 생략해 SDK 기본 해석.
          ...claudeExecutableOption,
          ...adaptSystemPrompt(extensions.systemPromptAppend),
          // Orcinus orca plugin + 사용자 ~/.claude/skills 래퍼 plugin(0117) — user 소스 배제로 끊긴
          // ~/.claude/skills 를 dist/claude/plugins/claude(정션/심링크)로 보전한다.
          ...adaptPlugins(extensions.pluginRoots, nativePlugins.roots),
          ...adaptSkills(extensions.skills, nativePlugins.skills),
          // provider settings flag 주입 — settings(env 포함 인라인 JSON 문자열, flag 레이어).
          // settingSources 는 ['project','local'] 로 명시해 user 소스를 배제한다(handoff 0117 —
          // 0028 의 "생략=기본 소스 상속" supersede). provider settings 가 사용자 전역
          // ~/.claude/settings.json 개입 없이 적용된다.
          // options.env(adaptEnv)에는 시스템(턴) env 만 — orcinus-orca.json 앱 env.
          ...adaptExecutionConfig(
            nativePlugins.installations.length
              ? {
                  ...settings,
                  enabledPlugins: {
                    ...(settings?.enabledPlugins as Record<string, unknown>),
                    ...nativePluginFlags
                  }
                }
              : settings,
            env,
            getTemporaryFilesPath()
          ),
          disallowedTools: ['WebSearch'],
          ...(startup.runtimeTools?.servers.size || Object.keys(startup.external).length
            ? {
                mcpServers: {
                  ...startup.external,
                  ...adaptRuntimeTools(
                    sdk.createSdkMcpServer,
                    startup.runtimeTools,
                    req.runtimeToolContext
                  ).mcpServers
                }
              }
            : {}),
          // hooks = 어댑터 내부 정책 조각(계획 파일·출력 파일·입력 수신·턴 종료·작업 폴더 가드·MCP 제외)을
          // 병합한 위에 어댑터 내부 PostCompact(압축 요약 수집, manual 만·0064) 를 덧씌운다.
          ...withPostCompactHook(
            mergeHooks(
              makePlanFileHook(planFileCell, plansDir),
              makeOutputFilesHook(
                extensions.outputFiles,
                req.runtimeToolContext,
                (artifact, toolRunId, signal, scope) => {
                  capturedOutputs.push({
                    event: {
                      type: 'output.captured',
                      sessionId: ctx.sessionId,
                      artifact,
                      ...(toolRunId ? { toolRunId } : {})
                    },
                    signal,
                    responseScope: scope
                  })
                },
                () => (responseOpen ? responseScope : undefined)
              ),
              makeInputReceiptHook((input) => {
                if (!responseOpen) {
                  responseOpen = true
                  responseScope++
                }
                receipts.prompt(input)
                for (const signal of acpSignals.hook()) lifecycle.apply(signal)
              }),
              // 턴 종료(Stop) — git 변경 목록 싱크의 유일한 계기다(0211 ΔV6 D-115, §10 EP-46 ①).
              makeTurnEndHook((input) => {
                const schedules = readClaudeSessionSchedules(input)
                if (schedules !== undefined) {
                  scheduleSnapshots.push(schedules)
                }
              }),
              // 격리 가드(PreToolUse) — 모든 툴·모든 모드보다 먼저 밖 경로를 자른다(0075). 안·예외는
              // pass-through 라 아래 canUseTool/permissionMode 흐름은 그대로 유지된다.
              makeWorkspaceGuardHook(cwd, additionalDirectories, nativePaths.root),
              makeMcpExclusionHook(() => excludedMcp)
            ),
            (summary) => compactSummaries.push(summary)
          ),
          // canUseTool — AskUserQuestion·ExitPlanMode·위험 도구를 requestApproval 로 게이트하고
          // 안전 도구는 allow passthrough. 콜백 미주입(opencode 등) 시 옵션 자체를 생략해 현행
          // 자동 통과 동작을 유지한다.
          ...(approve
            ? {
                canUseTool: makeCanUseTool(approve, {
                  getMainApprovalSignal: req.getMainApprovalSignal,
                  providerGeneration: backgroundMapper.generation,
                  runtimeApprovalToolNames: runtimeToolApprovalNames,
                  ...(req.planApprovalMode ? { planApprovalMode: req.planApprovalMode } : {}),
                  // 매퍼가 쓰는 **같은 ctx** 를 읽는다(0215 EP-01) — 이 인자를 빼면 계획을
                  // 입력에 싣지 않는 모델에서 우측 패널이 다시 빈다.
                  getPlanNarrative: () => ctx.lastAssistantText,
                  getPlanFiles,
                  ...(isSubagentBlocked ? { isSubagentBlocked } : {})
                })
              }
            : {}),
          // 권한 모드 (정규화 6종 → SDK PermissionMode). 부재 시 SDK 기본(default) 동작.
          // 시작 모드를 명시할 때 bypass 가용성도 함께 연다(0261 D-001·D-004) — CLI 는 이 플래그(또는
          // bypass 시작) 없이 spawn 한 채널의 라이브 `setPermissionMode('bypassPermissions')` 를 거부한다.
          // 가용성일 뿐 시작 모드는 위 명시값이고, `disableBypassPermissionsMode` 정책은 계속 전환을 막는다.
          ...(permissionMode
            ? {
                permissionMode: toClaudePermissionMode(permissionMode),
                allowDangerouslySkipPermissions: true
              }
            : {}),
          ...(executionModel ? { model: executionModel } : {}),
          ...(effort ? { effort } : {})
        }
      })
    )

    let mutationScope: Promise<string> | undefined
    const admitInput = async (
      submit: () => boolean,
      turnSignal?: AbortSignal,
      canSubmit?: () => boolean
    ): Promise<import('../../../node/adapters/common/types').AdapterSubmissionOutcome> => {
      const signals = [abortController.signal]
      if (turnSignal) signals.push(turnSignal)
      const admissionSignal = AbortSignal.any(signals)
      while (true) {
        admissionSignal.throwIfAborted()
        const choices = latestChoices()
        const revision = canonicalJson(choices)
        const next = claudeInputResources(
          extensions,
          choices,
          nativePlugins,
          prepared.nativeDefinitions
        )
        if (deploymentChanged() || next.spawnKey !== startup.spawnKey)
          return { kind: 'restartBeforeAccept' }
        const current = (): boolean =>
          !deploymentChanged() && canonicalJson(latestChoices()) === revision
        let excluded: readonly string[] = []
        if (next.targets.length) {
          // An MCP failure never fails the input (0337 D-001): unconfirmed servers are
          // excluded and their tools denied by the PreToolUse gate. Only abort propagates.
          let result: { excluded: string[]; unregistered: string[] }
          try {
            mutationScope ??= gitRootLineage(cwd).then(({ root }) =>
              canonicalJson([pluginPathKey(projectFiles[3]), pluginPathKey(root)])
            )
            result = await applyClaudeInputResources(
              handle,
              await mutationScope,
              next.targets,
              current,
              admissionSignal
            )
          } catch {
            // The mutation scope lookup failed before any target was examined.
            admissionSignal.throwIfAborted()
            if (!current()) continue
            result = { excluded: next.targets.map((target) => target.name), unregistered: [] }
          }
          if (
            result.unregistered.length &&
            canonicalJson(extensionChoices(choices, 'mcp')) !==
              canonicalJson(extensionChoices(prepared.choices, 'mcp'))
          )
            return { kind: 'restartBeforeAccept' }
          admissionSignal.throwIfAborted()
          if (!current()) continue
          excluded = result.excluded
        }
        if (canSubmit && !canSubmit())
          throw new McpAdmissionError('전송 대기 중 입력이 변경됐습니다.')
        appliedChoices = revision
        excludedMcp = new Set(excluded)
        return submit()
          ? { kind: 'accepted' }
          : { kind: 'rejectedBeforeAccept', reason: 'stream_closed' }
      }
    }
    // 포트 prompt(0353 · ADR-021) — 함께 도착한 prompt 묶음을 한 번의 입장으로 넘긴다(지금 스폰 입력과 같다).
    // 요청 키가 SDK 메시지 uuid 다(echo 상관키 — 처리기의 배치 uuid). 열기만 한 채널의 `promptUuid` prompt 에
    // 복구 이력을 붙인다.
    const prompts = createAcpPromptQueue(lifecycle, async (group, control) => {
      const outputStyle = this.preferences?.()?.outputStyle ?? DEFAULT_CLAUDE_OUTPUT_STYLE
      if (outputStyle !== appliedOutputStyle) {
        await handle.applyFlagSettings({ outputStyle })
        appliedOutputStyle = outputStyle
      }
      const items = group.map(({ input: next, key, content }) => {
        const recovering = req.openOnly === true && key === req.promptUuid
        return {
          uuid: key ?? randomUUID(),
          content,
          recovering,
          message: batchContent(
            recovering ? { ...next, text: recoveredPrompt(req.recovery?.history, next.text) } : next
          )
        }
      })
      const outcome = await admitInput(() => {
        if (!control.handing()) return false
        for (const item of items) {
          acpSignals.deliver(item.uuid, item.content)
          if (!pushInput(item.message, item.uuid)) return false
          submittedPrompt = item.uuid
        }
        return true
      }, control.signal)
      if (outcome.kind === 'restartBeforeAccept')
        throw acpPromptUnsentError('restart', ACP_REQUEST_CANCELLED, '하네스 입력 자원이 바뀌었다')
      if (outcome.kind !== 'accepted')
        throw acpPromptUnsentError(
          'failed',
          ACP_INTERNAL_ERROR,
          '입력 스트림이 닫혔다',
          new Error('submission_rejected:stream_closed')
        )
      for (const item of items) if (item.recovering) req.recovery?.onPrompt(item.uuid)
      return items.map((item) => item.uuid)
    })
    let closed = false
    const close = (): void => {
      if (closed) return
      closed = true
      capturedOutputs.length = 0
      input.close()
      receipts.close()
      lifecycle.close()
      handle.close?.()
    }

    // 대기 중인 압축 요약을 assistant 메시지 이벤트로 비운다 — persist(text 파트)와 렌더
    // (마크다운 메시지)가 일반 message.completed 경로를 그대로 탄다. 새 세션(fork/handoff)에서
    // init 이 늦으면 ctx.sessionId 가 아직 '' — 그 동안은 보류한다(sessionId 없는 이벤트는
    // persist 가 드롭해 재로드에서 요약이 유실된다, 0064 r4). 스트림 종료 시엔 최종 드레인이
    // 표시만이라도 살리도록 무조건 비운다.
    function* drainCompactSummaries(force = false): Iterable<HarnessEvent> {
      if (ctx.sessionId === '' && !force) return
      while (compactSummaries.length > 0) {
        yield {
          type: 'message.completed',
          sessionId: ctx.sessionId,
          message: { text: compactSummaries.shift()! }
        }
      }
    }

    function* drainSchedules(): Iterable<HarnessEvent> {
      while (scheduleSnapshots.length > 0) {
        const schedules = scheduleSnapshots.shift()!
        ctx.sessionSchedules = schedules
        ctx.pendingWakeup = false
        yield {
          type: 'session.schedules',
          sessionId: ctx.sessionId,
          schedules,
          pendingWakeup: false
        }
      }
    }

    const managedIdentities = new Map<string, { kind: 'builtin' | 'user'; sourceId: string }>()
    for (const [id, plugin] of extensions.managedMcp?.plugins ?? [])
      managedIdentities.set(id, { kind: 'builtin', sourceId: plugin.identity.sourceId })
    for (const name of Object.keys(
      extensions.managedMcp?.definitions ?? extensions.managedMcp?.users ?? {}
    ))
      managedIdentities.set(`plugin:${PRODUCT_SLUG}:${name}`, { kind: 'user', sourceId: name })
    const resources = claudeNativeResources(
      handle,
      extensions.pluginRoots,
      [...(extensions.runtimeTools?.servers.keys() ?? [])],
      nativePlugins.installations,
      nativePluginFlags,
      async (key, enabled) => {
        signal?.throwIfAborted()
        await persistClaudePluginState(cwd, key, enabled)
        // This Query applied the choice before saving it; the watcher must not report it pending.
        projectResources.acknowledge(key, enabled)
      },
      managedIdentities
    )

    const configDirSpecified = !!contextEnv('CLAUDE_CONFIG_DIR')?.trim()
    const projectResources = new ClaudeProjectReconciliation({
      cwd,
      root: nativePaths.root,
      configDirSpecified,
      plugins: nativePlugins,
      explicit: () => latestChoices(),
      list: () => resources.list(),
      set: (...args) => resources.set(...args)
    })
    const projectFiles = claudeProjectSettingsFiles(cwd, nativePaths.root, configDirSpecified)
    const projectPolicy = {
      files: () => projectFiles,
      read: async () => ({
        revision: readClaudeProjectSettings(cwd, nativePaths.root, configDirSpecified).revision
      })
    }
    // ACP 발행 드라이버(0362 D-003) — 하네스 메시지를 ACP 알림으로만 낸다. 끝은 `finished` 로 알린다.
    async function runEvents(): Promise<void> {
      try {
        for await (const msg of handle) {
          if (msg.type === 'system' && msg.subtype === 'init') {
            observeClaudePluginNames(msg.plugins ?? [])
            resources.observePlugins(msg.plugins ?? [])
            resources.observeCommands(msg.slash_commands ?? [])
            const mainInit = !('parent_tool_use_id' in msg) || msg.parent_tool_use_id == null
            if (mainInit && typeof msg.session_id === 'string')
              lifecycle.bind(routeSessionId(msg.session_id))
          }
          const provider = backgroundMapper.map(msg, ctx.sessionId)
          if (!provider) continue
          // 원본 메시지(provider.message)는 ACP 확장 갱신으로 보낸다(0362 D-007). 배치에는 백그라운드 사실만 싣는다.
          const providerRecords = provider.events.flatMap((event) =>
            event.type === 'provider.message'
              ? [{ ...event, sessionId: routeSessionId(event.sessionId) }]
              : []
          )
          const providerFacts = provider.events.filter(
            (event): event is BackgroundFact => event.type !== 'provider.message'
          )
          if (
            msg.type === 'result' &&
            (provider.source.replay ||
              receipts.pastResponse(msg) ||
              (typeof msg.uuid === 'string' && ctx.resultUuids?.has(msg.uuid)))
          ) {
            // 이 경로는 내용 갱신을 만들지 않는다 — 원본 기록 갱신만 같은 연결로 보낸다.
            sendProviderRecords(providerRecords)
            sendBackgroundFacts(providerFacts)
            continue
          }
          const mainMessage = !('parent_tool_use_id' in msg) || msg.parent_tool_use_id == null
          if (
            !responseOpen &&
            mainMessage &&
            (msg.type === 'assistant' || msg.type === 'stream_event')
          ) {
            responseOpen = true
            responseScope++
          }
          const events = claudeToNormalized(msg, ctx).flatMap<HarnessEvent>((event) => {
            if (
              event.type === 'error' &&
              !event.responseInputIds &&
              mainMessage &&
              submittedPrompt
            ) {
              // The first response on a Query has no earlier terminal that could be mistaken for it.
              const prior = receipts.currentResponseInputs()
              if (prior.length) event.responseInputIds = prior
              else if (!completedResponse && !req.sessionId)
                event.responseInputIds = [submittedPrompt]
            }
            if (event.type === 'tool.call.started') {
              const hunks = buildEditPreview(
                event.toolName,
                event.args,
                previewRoots,
                readForPreview
              )
              return [hunks ? { ...event, editPreview: { structuredPatch: hunks } } : event]
            }
            if (event.type !== 'input.received' && event.type !== 'input.echo') return [event]
            const reconciled = receipts.reconcile(event)
            return reconciled ? [reconciled] : []
          })
          // 끝 오류의 응답 입력 — 결과 프레임이 입력을 싣지 않으면 받은 응답 입력이거나 첫 응답의 제출 입력이다.
          // 완료 표시(아래 블록)가 제출 입력을 지우기 전에 정한다(옛 error 사건의 채움과 같은 순서).
          const failedInputs: string[] | undefined =
            mainMessage && submittedPrompt
              ? receipts.currentResponseInputs().length > 0
                ? receipts.currentResponseInputs()
                : !completedResponse && !req.sessionId
                  ? [submittedPrompt]
                  : undefined
              : undefined
          if (
            mainMessage &&
            !('agent_id' in msg && msg.agent_id != null) &&
            !provider.source.replay &&
            msg.type === 'system' &&
            (msg.subtype === 'init' || msg.subtype === 'status')
          ) {
            const mode = fromClaudePermissionMode(msg.permissionMode)
            if (mode) acpConfig.report('permission_mode', mode)
            if (mode && typeof msg.session_id === 'string' && msg.session_id.trim() !== '') {
              // init 은 session.updated 소비 전이므로 composition 이 세션을 확정할 때까지 보류한다.
              // status 는 표시/controller 에만 전달하고 세션 생성 이벤트로 바꾸지 않는다.
              req.onPermissionModeChanged?.(routeSessionId(msg.session_id), mode)
            }
          }
          for (const event of events) {
            if (
              event.type === 'tool.call.started' &&
              event.toolName === 'ExitPlanMode' &&
              !event.parentToolRunId &&
              !provider.source.replay
            ) {
              event.args = resolvePlanReview(
                event.args,
                await getPlanFiles(event.args)
              ).updatedInput
            }
          }
          if (msg.type === 'assistant' || msg.type === 'stream_event' || msg.type === 'result') {
            events.unshift(...receipts.response(msg, ctx.sessionId))
            events.unshift(...receipts.drain(ctx.sessionId))
          }
          if (msg.type === 'result') receipts.finishResponse()
          // Stop callback은 이미 출력된 tool_result의 소비보다 먼저 도착할 수 있다.
          // 그 영수증들을 모두 처리한 result 경계에서 정본을 적용하되 telemetry보다 먼저 보낸다.
          if (msg.type === 'result') {
            // Stop captures belong to this result, before telemetry closes its assistant message.
            // Tool captures carry their original call ID, including late child results.
            const terminal = events.findIndex((event) => event.type === 'telemetry')
            events.splice(
              terminal < 0 ? events.length : terminal,
              0,
              ...capturedOutputs
                .splice(0)
                .filter(
                  (capture) =>
                    !capture.signal.aborted &&
                    (capture.event.toolRunId !== undefined ||
                      capture.responseScope === responseScope)
                )
                .map((capture) => capture.event)
            )
            events.unshift(...drainSchedules())
            responseOpen = false
            submittedPrompt = undefined
            completedResponse = true
          }
          // hook 은 다음 SDK 메시지(compact_boundary/result)보다 먼저 완료되므로 메시지 뒤
          // 드레인이 [구분선 → 요약] 순서를 만든다.
          events.push(...drainCompactSummaries())
          const received = events.flatMap((event) =>
            event.type === 'input.received'
              ? [{ uuid: event.uuid ?? randomUUID(), text: event.text, origin: event.origin }]
              : []
          )
          sendProviderRecords(providerRecords)
          sendBackgroundFacts(providerFacts)
          // 백그라운드 이벤트를 먼저 — 작업 종류를 알아야 셸 작업을 하위 세션으로 내지 않는다(ADR-024).
          applyBatchAcp(
            withAcpContent(
              acpSignals
                .map(msg, received)
                .map((signal) =>
                  failedInputs !== undefined &&
                  signal.kind === 'ended' &&
                  signal.stopReason === 'error' &&
                  signal.failure === undefined
                    ? { ...signal, failure: { responseInputIds: failedInputs } }
                    : signal
                ),
              [...acpContent.background(provider.events), ...acpContent.map(events)]
            )
          )
        }
        const summaries = [
          ...receipts.drain(ctx.sessionId),
          ...drainSchedules(),
          ...drainCompactSummaries(true)
        ]
        applyBatchAcp(acpContent.map(summaries))
      } catch (err) {
        // 응답 전에 실패해도 이미 받은 자동 입력은 삽입으로 남긴다 — 결과 프레임이 없으니 드레인이 그 입력을 낸다(D-008).
        const drained = receipts.drain(ctx.sessionId)
        const events: HarnessEvent[] = [...drained, ...drainSchedules()]
        const receivedOnError = drained.flatMap((event) =>
          event.type === 'input.received'
            ? [
                {
                  kind: 'inserted' as const,
                  messageId: event.uuid ?? randomUUID(),
                  content: [{ type: 'text' as const, text: event.text }],
                  origin: event.origin
                }
              ]
            : []
        )
        // 의도적 중단(턴 취소 / 계획 거부)은 에러가 아니므로 error 이벤트를 내지 않는다
        // (user_cancelled 로 분류되지만 emit 안 함 — 설계 결정 3).
        if (!abortController.signal.aborted) {
          const classified = claudeErrorClassifier.classify(err, {
            provider: 'claude',
            phase: 'sendMessage'
          })
          const event = errorEvent(classified, ctx.sessionId)
          // 응답을 연 신호 없이 실패할 수 있다 — 끝은 열린 응답에만 들므로 먼저 연다(D-008).
          lifecycle.apply({ kind: 'running' })
          for (const signal of receivedOnError) lifecycle.apply(signal)
          lifecycle.apply({
            kind: 'ended',
            stopReason: 'error',
            error: { code: ACP_INTERNAL_ERROR, message: classified.message },
            classified,
            ...(submittedPrompt ? { failure: { responseInputIds: [submittedPrompt] } } : {})
          })
          // The iterator itself failed during this submitted response, rather than replaying
          // a provider terminal. A queued/rolled-back input still lacks a committed owner.
          if (submittedPrompt) event.responseInputIds = [submittedPrompt]
          events.push(event)
        }
        applyBatchAcp(acpContent.map(events))
      } finally {
        // 어떤 경로로 끝나든 입력 스트림을 닫아(멱등) 핸들/서브프로세스 누수를 막는다.
        close()
        signal?.removeEventListener('abort', onAbort)
      }
    }

    return {
      inputResourcesChanged: () =>
        deploymentChanged() || canonicalJson(latestChoices()) !== appliedChoices,
      ...(checkInitial
        ? {
            submitInitial: (turnSignal?: AbortSignal) =>
              admitInput(
                () => initialInputs.every((item) => pushInput(item.content, item.uuid)),
                turnSignal,
                req.canSubmitInitial
              )
          }
        : {}),
      projectResourcePolicy: () => projectPolicy,
      reconcileNativeResources: (revision, isIdle) => projectResources.reconcile(revision, isIdle),
      nativeResourcesApplied: (revision) => projectResources.covers(revision),
      providerGeneration: backgroundMapper.generation,
      nativeResources: async () => {
        const [items, commands] = await Promise.all([
          resources.list(),
          resources.commands().catch(() => undefined)
        ])
        return {
          state: 'connected',
          generation: backgroundMapper.generation,
          items: projectResources.preview(items),
          ...(commands !== undefined ? { commands } : {}),
          ...(commands === undefined ? { partial: true } : {})
        }
      },
      reinitialize: async () => {
        await handle.reinitialize()
      },
      finished: runEvents(),
      close,
      // 후속 턴은 입력만 push 한다. 모델·권한 모드·effort 는 처리기가 그 전에 포트 설정 옵션으로 바꾼다(ADR-020).
      // providerSettings/extensions는 respawn 경계(호출자 소관)다.
      pushTurn: async (next) => {
        const outputStyle = this.preferences?.()?.outputStyle ?? DEFAULT_CLAUDE_OUTPUT_STYLE
        if (outputStyle !== appliedOutputStyle) {
          await handle.applyFlagSettings({ outputStyle })
          appliedOutputStyle = outputStyle
        }
        return admitInput(
          () => {
            if (next.promptUuid !== undefined)
              acpSignals.deliver(next.promptUuid, [{ type: 'text', text: next.text }])
            const pushed = pushInput(batchContent(next), next.promptUuid)
            if (pushed) submittedPrompt = next.promptUuid
            return pushed
          },
          next.signal,
          next.canSubmit
        )
      },
      // 라이브 control — 스트리밍 입력 모드라야 동작하는 SDK Query 메서드에 위임.
      // SDK 0.3.337 은 `{ mode? }` 응답을 돌려주지만 포트 계약은 `Promise<void>` 다 — 응답은 버리고 거부는
      // 그대로 전파한다(0342 D-005). 실효 모드는 CLI `system/init`·`system/status` 로 안다(0249 ΔV3).
      // 포트 밖 직접 제어 — SDK 거부를 그대로 던지고(0212 AC25), 성공하면 설정 옵션에 알린다(ADR-020).
      setPermissionMode: async (mode) => {
        await handle.setPermissionMode(toClaudePermissionMode(mode))
        acpConfig.report('permission_mode', mode)
      },
      // 중단 영수증(0151 AC10) — SDK 0.3.2xx 의 `interrupt()` 는 `SDKControlInterruptResponse |
      // undefined` 를 돌려준다(`sdk.d.ts:2293`). 구 구현은 이를 폐기해 "중단 뒤에도 실행될 잔여"
      // 를 앱이 알 수 없었다. `undefined`(구형 CLI = `interrupt_receipt_v1` 미보유)는 **그대로**
      // 전파한다 — 빈 배열로 뭉개면 "잔여 없음" 과 "잔여 미상" 이 구분되지 않는다.
      // `cancel_queued:true` 는 공개 `interrupt()` 시그니처에 인자가 없어 도달 불가하므로
      // (`sdk.mjs` 가 `{subtype:"interrupt"}` 하드코딩) 잔여 취소는 이 경로로 할 수 없다.
      interrupt: async () => {
        // 넘기기 전의 prompt 는 바로 거부한다(ACP session/cancel) — 처리기가 그 입력을 사용자에게 돌려준다.
        prompts.cancelUnsent()
        lifecycle.cancelRequested()
        const res = await handle.interrupt()
        if (!res || !Array.isArray(res.still_queued)) return undefined
        return { stillQueued: res.still_queued.filter((u): u is string => typeof u === 'string') }
      },
      agent: acpAgentApp(
        {
          // 모든 Orcinus orca 입력(0353) — 블록을 턴 입력으로 되돌려 지금과 같은 SDK 사용자 메시지를 만든다.
          prompt: (request) => prompts.prompt(request),
          cancel: async ({ sessionId }) => {
            // 하위 세션의 session/cancel — 그 하위 작업만 멈춘다. 전경이면 먼저 백그라운드로 돌린다(SDK stopTask 는
            // 백그라운드 작업만 멈춘다). 멈출 수 없는 하위 세션이면 아무것도 하지 않는다(알림이라 답이 없다).
            if (acpChildToolRun(sessionId) !== undefined) {
              const target = acpContent.cancellable({ sessionId })
              if (!target) return
              if (target.foreground) await handle.backgroundTasks(target.foreground)
              await handle.stopTask(target.taskId)
              return
            }
            prompts.cancelUnsent()
            lifecycle.cancelRequested()
            await handle.interrupt()
          },
          setConfigOption: (request) => acpConfig.set(request),
          // terminal/cancel · tool_call/cancel — 알린 cancel 능력이 살아 있는 대상만(ADR-025). 응답은 받았다는 뜻이다.
          cancelTerminal: async ({ terminalId }) => {
            const target = acpContent.cancellable({ terminalId })
            if (!target) throw notCancellable()
            await handle.stopTask(target.taskId)
            return {}
          },
          cancelToolCall: async ({ toolCallId }) => {
            const target = acpContent.cancellable({ toolCallId })
            if (!target) throw notCancellable()
            await handle.stopTask(target.taskId)
            return {}
          },
          // Orcinus orca 확장 — 전경 하위 에이전트를 백그라운드로(ACP v2 에 없는 요청, ADR-025).
          extension: async (request) => {
            if (request.method !== OO_BACKGROUND_TOOL_CALL)
              throw new AcpPortError({
                code: ACP_METHOD_NOT_FOUND,
                message: 'Unknown extension method'
              })
            return { backgrounded: await handle.backgroundTasks(request.params.toolCallId) }
          }
        },
        (connection) => acpSink.bind(connection)
      ),
      setModel: async (model) => {
        await handle.setModel(modelForCli(model, contextEnv, settings?.model))
        acpConfig.report('model', model ?? ACP_CONFIG_DEFAULT)
      },
      // 서브에이전트 단위 중단 — task_started/notification 의 task_id 로 stopTask.
      stopTask: (taskId) => handle.stopTask(taskId),
      // foreground 서브에이전트를 백그라운드로(필요 시 stopTask 전 fallback). tool_use id 로 단건.
      backgroundTask: (toolUseId) => handle.backgroundTasks(toolUseId)
    }
  }
}

// 턴 입력 content 조립 — 첨부 유무/종류에 따라 string vs content-block 배열을 고른다.
// 텍스트 첨부는 CLI @파일 멘션으로 위임한다. CLI는 마지막 텍스트 블록에서만
// 멘션을 확장하므로 이미지 블록들을 먼저 두고 텍스트를 마지막에 둔다.
export function buildTurnContent(
  text: string,
  attachmentTexts: ExtractedAttachmentText[],
  attachmentImages: ExtractedAttachmentImage[],
  requirements: DiffRequirementAnchor[]
): TurnInputContent {
  const mergedTextParts = [text]
  for (const image of attachmentImages) {
    if (image.path)
      mergedTextParts.push(
        formatAttachmentPromptBlock({
          ...image,
          text: '',
          charsOriginal: 0,
          charsIncluded: 0,
          truncated: false
        })
      )
  }
  if (attachmentTexts.length > 0) {
    mergedTextParts.push(attachmentTexts.map((a) => `@"${a.path}"`).join('\n'))
  }
  if (requirements.length > 0) {
    mergedTextParts.push(formatDiffRequirementsPrompt(requirements))
  }
  const mergedText = mergedTextParts.join('\n\n')
  if (attachmentImages.length === 0) return mergedText
  return [
    ...attachmentImages.map((img) => ({
      type: 'image' as const,
      source: {
        type: 'base64',
        media_type: img.mimeType,
        data: img.data
      } as Base64ImageSource
    })),
    { type: 'text', text: mergedText }
  ]
}

function assistantText(msg: SDKMessage): string {
  if (msg.type !== 'assistant') return ''
  const content = msg.message.content
  if (!Array.isArray(content)) return ''
  return content
    .map((block) => {
      if (typeof block === 'object' && block != null && 'type' in block && block.type === 'text') {
        return typeof block.text === 'string' ? block.text : ''
      }
      return ''
    })
    .join('')
}
