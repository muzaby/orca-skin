// 사용자 응답 요청 ↔ ACP v2(ADR-023). 도구 승인·계획 검토는 `session/request_permission`, 질문은 `elicitation/create`
// (form) 다. 에이전트 쪽(어댑터)은 승인 동작을 요청으로 내고(`acpUserRequest`) 응답을 해소로 읽는다(`acpUserResolution`).
// client 쪽(처리기)은 요청을 승인 동작으로 읽고(`acpUserAction`) 해소를 응답으로 낸다(`acpUserResponse`). 넷은 서로의
// 역이다 — ACP 필드가 없는 값만 `_meta` 에 싣는다(요청: 공급자 좌표 · 응답: 해소의 남은 필드).

import type {
  AcpCreateElicitationRequest,
  AcpCreateElicitationResponse,
  AcpElicitationContentValue,
  AcpElicitationPropertySchema,
  AcpEnumOption,
  AcpPermissionOption,
  AcpPermissionOptionKind,
  AcpRequestPermissionRequest,
  AcpRequestPermissionResponse
} from '../../../shared/acp/v2'
import type {
  ApprovalResolution,
  AskQuestion,
  PermissionAction,
  PlanFeedback,
  ProviderApprovalRequest
} from '../../../shared/ipc'
import { isRecord } from '../../../shared/obj'
import { methods } from './acp-sdk'
import { acpToolKind } from './acp-content'
import type { AcpClientSink } from './acp-port'
import type { AcpLifecycle } from './acp-lifecycle'

/** 요청 `_meta` — 공급자가 준 요청 좌표(`ProviderApprovalRequest`). */
export const ACP_PROVIDER_REQUEST_META = 'com.orcinus-orca/providerRequest'
/** 응답 `_meta` — ACP 필드가 없는 해소 값(`message`·`interrupt`·`planFeedback`·`updatedInput`). */
export const ACP_RESOLUTION_META = 'com.orcinus-orca/resolution'
/** 계획 검토 요청의 도구 이름. */
export const PLAN_REVIEW_TOOL = 'ExitPlanMode'

export type AcpUserRequest =
  | { method: typeof methods.client.session.requestPermission; params: AcpRequestPermissionRequest }
  | { method: typeof methods.client.elicitation.create; params: AcpCreateElicitationRequest }
export type AcpUserResponse = AcpRequestPermissionResponse | AcpCreateElicitationResponse

const option = (kind: AcpPermissionOptionKind, name: string): AcpPermissionOption => ({
  optionId: kind,
  name,
  kind
})
const TOOL_OPTIONS: [AcpPermissionOption, ...AcpPermissionOption[]] = [
  option('allow_once', '허용'),
  option('allow_always', '세션 동안 허용'),
  option('reject_once', '거부')
]
const PLAN_OPTIONS: [AcpPermissionOption, ...AcpPermissionOption[]] = [
  option('allow_once', '승인'),
  option('reject_once', '거부')
]

const providerMeta = (action: PermissionAction): { _meta?: Record<string, unknown> } =>
  action.providerRequest ? { _meta: { [ACP_PROVIDER_REQUEST_META]: action.providerRequest } } : {}

const otherKey = (index: number): string => `q${index}_other`

function questionProperty(question: AskQuestion): AcpElicitationPropertySchema {
  const base = { title: question.header, description: question.question }
  const choices = question.options.map((item): AcpEnumOption => ({
    const: item.label,
    title: item.label,
    description: item.description
  }))
  if (choices.length === 0) return { type: 'string', ...base }
  const [first, ...rest] = choices
  return question.multiSelect
    ? { type: 'array', ...base, items: { anyOf: [first!, ...rest] } }
    : { type: 'string', ...base, oneOf: [first!, ...rest] }
}

/**
 * 승인 동작 → ACP 요청(에이전트 쪽). `sessionId` 는 요청이 속한 세션(채널 또는 하위 세션), `toolCallId` 는 그 요청을
 * 낸 도구 호출(그 세션 내용 갱신의 id)이다.
 */
export function acpUserRequest(
  action: PermissionAction,
  target: { sessionId: string; toolCallId?: string }
): AcpUserRequest {
  const { sessionId, toolCallId } = target
  if (action.kind === 'ask_question') {
    const properties: Record<string, AcpElicitationPropertySchema> = {}
    action.request.questions.forEach((question, index) => {
      properties[`q${index}`] = questionProperty(question)
      if (question.options.length > 0) properties[otherKey(index)] = { type: 'string' }
    })
    properties.response = { type: 'string' }
    return {
      method: methods.client.elicitation.create,
      params: {
        sessionId,
        mode: 'form',
        message: action.request.questions.map((question) => question.question).join('\n'),
        requestedSchema: { type: 'object', properties },
        ...(toolCallId !== undefined ? { toolCallId } : {}),
        ...providerMeta(action)
      }
    }
  }
  const toolName = action.kind === 'plan_review' ? PLAN_REVIEW_TOOL : action.toolName
  const input = action.input
  return {
    method: methods.client.session.requestPermission,
    params: {
      sessionId,
      title: toolName,
      options: action.kind === 'plan_review' ? PLAN_OPTIONS : TOOL_OPTIONS,
      subject: {
        type: 'tool_call',
        toolCall: {
          toolCallId: toolCallId ?? '',
          title: toolName,
          name: toolName,
          kind: acpToolKind(toolName),
          status: 'pending',
          ...(action.kind === 'plan_review'
            ? {
                content: [
                  {
                    type: 'content' as const,
                    content: { type: 'text' as const, text: action.request.plan }
                  }
                ]
              }
            : {}),
          ...(input !== undefined ? { rawInput: input } : {})
        }
      },
      ...providerMeta(action)
    }
  }
}

function resolutionMeta(meta: unknown): Record<string, unknown> {
  const value = isRecord(meta) ? meta[ACP_RESOLUTION_META] : undefined
  return isRecord(value) ? value : {}
}

function denial(meta: unknown): ApprovalResolution {
  const extra = resolutionMeta(meta)
  return {
    behavior: 'deny',
    ...(typeof extra.message === 'string' ? { message: extra.message } : {}),
    ...(extra.interrupt === true ? { interrupt: true } : {}),
    ...(isRecord(extra.planFeedback)
      ? { planFeedback: extra.planFeedback as unknown as PlanFeedback }
      : {})
  }
}

function questionsOf(request: AcpCreateElicitationRequest): AskQuestion[] {
  const properties = request.requestedSchema.properties
  const questions: AskQuestion[] = []
  for (let index = 0; properties[`q${index}`] !== undefined; index++) {
    const property = properties[`q${index}`]!
    const choices: AcpEnumOption[] =
      property.type === 'array'
        ? 'anyOf' in property.items && property.items.anyOf
          ? property.items.anyOf
          : ((property.items as { enum?: string[] }).enum ?? []).map((value) => ({
              const: value,
              title: value
            }))
        : property.type === 'string'
          ? (property.oneOf ??
            (property.enum ?? []).map((value) => ({ const: value, title: value })))
          : []
    questions.push({
      header: property.title ?? '',
      question: property.description ?? '',
      multiSelect: property.type === 'array',
      options: choices.map((choice) => ({
        label: choice.const,
        description: choice.description ?? ''
      }))
    })
  }
  return questions
}

/** ACP 응답 → 해소(에이전트 쪽). 답이 없거나 · 닫음 · 모르는 값은 허락이 아니다. */
export function acpUserResolution(
  request: AcpUserRequest,
  response: AcpUserResponse | undefined
): ApprovalResolution {
  if (request.method === methods.client.elicitation.create) {
    const answer = response as AcpCreateElicitationResponse | undefined
    if (answer?.action !== 'accept') return denial(answer?._meta)
    const content = answer.content ?? {}
    const answers: Record<string, string | string[]> = {}
    questionsOf(request.params).forEach((question, index) => {
      const picked = content[`q${index}`]
      const other = content[otherKey(index)]
      const typed = typeof other === 'string' && other.trim() !== '' ? other : undefined
      if (question.multiSelect) {
        const values = [
          ...(Array.isArray(picked) ? picked.filter((value) => typeof value === 'string') : []),
          ...(typed !== undefined ? [typed] : [])
        ]
        if (values.length > 0) answers[question.question] = values
      } else if (typed !== undefined) answers[question.question] = typed
      else if (typeof picked === 'string') answers[question.question] = picked
    })
    const reply = content.response
    return {
      behavior: 'allow',
      updatedInput: { answers, ...(typeof reply === 'string' ? { response: reply } : {}) }
    }
  }
  const outcome = (response as AcpRequestPermissionResponse | undefined)?.outcome
  const chosen =
    outcome?.outcome === 'selected'
      ? request.params.options.find((item) => item.optionId === outcome.optionId)
      : undefined
  if (chosen?.kind !== 'allow_once' && chosen?.kind !== 'allow_always')
    return denial(response?._meta)
  const extra = resolutionMeta(response?._meta)
  const subject = request.params.subject
  const toolName =
    (subject?.type === 'tool_call' ? subject.toolCall.name : undefined) ?? request.params.title
  return {
    behavior: 'allow',
    ...('updatedInput' in extra ? { updatedInput: extra.updatedInput } : {}),
    ...(chosen.kind === 'allow_always'
      ? { updatedPermissions: [{ toolName, scope: 'session' as const }] }
      : {})
  }
}

function providerRequestOf(meta: unknown): ProviderApprovalRequest | undefined {
  const value = isRecord(meta) ? meta[ACP_PROVIDER_REQUEST_META] : undefined
  if (
    !isRecord(value) ||
    typeof value.requestId !== 'string' ||
    typeof value.toolUseId !== 'string'
  )
    return undefined
  return {
    requestId: value.requestId,
    toolUseId: value.toolUseId,
    ...(typeof value.agentId === 'string' ? { agentId: value.agentId } : {}),
    ...(typeof value.generation === 'string' ? { generation: value.generation } : {})
  }
}

/** ACP 요청 → 승인 동작(client 쪽). 도구 종류가 `switch_mode` 이고 계획 글이 있으면 계획 검토다. */
export function acpUserAction(request: AcpUserRequest): PermissionAction {
  const providerRequest = providerRequestOf(request.params._meta)
  const coordinates = providerRequest ? { providerRequest } : {}
  if (request.method === methods.client.elicitation.create)
    return {
      kind: 'ask_question',
      request: { requestId: '', questions: questionsOf(request.params) },
      ...coordinates
    }
  const subject = request.params.subject
  const toolCall = subject?.type === 'tool_call' ? subject.toolCall : undefined
  const plan = (toolCall?.content ?? []).flatMap((item) =>
    item.type === 'content' && item.content.type === 'text' ? [item.content.text] : []
  )
  if (toolCall?.kind === 'switch_mode' && plan.length > 0)
    return {
      kind: 'plan_review',
      request: { requestId: '', plan: plan.join('\n') },
      ...(toolCall.rawInput !== undefined ? { input: toolCall.rawInput } : {}),
      ...coordinates
    }
  return {
    kind: 'tool_approval',
    toolName: toolCall?.name ?? request.params.title,
    input: toolCall?.rawInput,
    ...coordinates
  }
}

function resolutionFields(resolution: ApprovalResolution): Record<string, unknown> {
  if (resolution.behavior === 'allow')
    return 'updatedInput' in resolution && resolution.updatedInput !== undefined
      ? { updatedInput: resolution.updatedInput }
      : {}
  return {
    ...(resolution.message !== undefined ? { message: resolution.message } : {}),
    ...(resolution.interrupt ? { interrupt: true } : {}),
    ...(resolution.planFeedback !== undefined ? { planFeedback: resolution.planFeedback } : {})
  }
}

const withResolution = <T extends object>(response: T, fields: Record<string, unknown>): T =>
  Object.keys(fields).length > 0
    ? { ...response, _meta: { [ACP_RESOLUTION_META]: fields } }
    : response

/** 해소 → ACP 응답(client 쪽). 취소된 요청 · 해소 없음은 `cancelled`·`cancel` 이다. */
export function acpUserResponse(
  request: AcpUserRequest,
  resolution: ApprovalResolution | undefined,
  cancelled: boolean
): AcpUserResponse {
  if (request.method === methods.client.elicitation.create) {
    if (cancelled || !resolution) return { action: 'cancel' }
    if (resolution.behavior === 'deny')
      return withResolution({ action: 'decline' as const }, resolutionFields(resolution))
    const input = isRecord(resolution.updatedInput) ? resolution.updatedInput : {}
    const answers = isRecord(input.answers) ? input.answers : {}
    const content: Record<string, AcpElicitationContentValue> = {}
    questionsOf(request.params).forEach((question, index) => {
      const value = answers[question.question]
      if (value === undefined) return
      const labels = new Set(question.options.map((item) => item.label))
      const values = (Array.isArray(value) ? value : [value]).filter(
        (item): item is string => typeof item === 'string'
      )
      const picked = values.filter((item) => labels.has(item))
      const typed = values.filter((item) => !labels.has(item))
      if (question.options.length === 0) {
        if (values.length > 0) content[`q${index}`] = values.join(', ')
        return
      }
      if (question.multiSelect) {
        if (picked.length > 0) content[`q${index}`] = picked
      } else if (picked.length > 0) content[`q${index}`] = picked[0]!
      if (typed.length > 0) content[otherKey(index)] = typed.join(', ')
    })
    if (typeof input.response === 'string') content.response = input.response
    return { action: 'accept', content }
  }
  if (cancelled || !resolution) return { outcome: { outcome: 'cancelled' } }
  const kind: AcpPermissionOptionKind =
    resolution.behavior === 'deny'
      ? 'reject_once'
      : resolution.updatedPermissions?.length
        ? 'allow_always'
        : 'allow_once'
  const chosen =
    request.params.options.find((item) => item.kind === kind) ??
    (kind === 'allow_always'
      ? request.params.options.find((item) => item.kind === 'allow_once')
      : undefined)
  if (!chosen) return { outcome: { outcome: 'cancelled' } }
  return withResolution(
    { outcome: { outcome: 'selected' as const, optionId: chosen.optionId } },
    resolutionFields(resolution)
  )
}

/**
 * 어댑터의 승인 요청기 — 승인 동작을 ACP 요청으로 처리기 client 에 낸다. `target` 이 undefined 면 그 요청을 낼 세션을
 * 모른다(낼 수 없다 — 허락이 아니다). 묻는 메서드가 없는 client 는 묻지 않는다. client 가 거부해도 허락이 아니다.
 * `requestPermission` 이 없으면 undefined — 어댑터는 승인 게이트를 걸지 않는다(지금 길과 같다).
 */
export function acpUserRequester(
  client: AcpClientSink | undefined,
  lifecycle: AcpLifecycle,
  target: (
    action: PermissionAction,
    toolCallId: string | undefined
  ) => { sessionId?: string; toolCallId?: string } | undefined
):
  | ((
      action: PermissionAction,
      signal?: AbortSignal,
      toolCallId?: string
    ) => Promise<ApprovalResolution>)
  | undefined {
  if (!client?.requestPermission) return undefined
  return async (action, signal, toolCallId) => {
    const where = target(action, toolCallId)
    if (!where || (action.kind === 'ask_question' && !client.createElicitation))
      return { behavior: 'deny' }
    return lifecycle
      .request(where.sessionId, async (sessionId) => {
        const request = acpUserRequest(action, { sessionId, toolCallId: where.toolCallId })
        const response = await (
          request.method === methods.client.elicitation.create
            ? client.createElicitation!(request.params, signal)
            : client.requestPermission!(request.params, signal)
        ).catch(() => undefined)
        return acpUserResolution(request, response)
      })
      .catch((): ApprovalResolution => ({ behavior: 'deny' }))
  }
}
