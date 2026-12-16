// 턴 persist — 어댑터가 yield 한 NormalizedEvent 를 DB 에 순서 보존 parts 로 기록
// (provider-runtime.md §7). 한 턴의 모든 assistant 파트는 같은 메시지에 누적되고
// telemetry(턴 종료)에서 reset 한다. 질문 도구의 답은 실행 쪽이 턴 상태를 고친 뒤 결과만 보내고
// 여기서는 도구 결과 파트로 쓴다(`recordAskAnswers`).

import { isDeepStrictEqual } from 'node:util'
import type { ArtifactRef } from '../../../shared/artifacts'
import type { AgentKind } from '../../../shared/agent-kind'
import type { BackgroundEvent, ProviderMessageEvent } from '../../../shared/background-task'
import type {
  TurnAskAnswer,
  UserCommitBatch,
  UserCommitResult
} from '../../../node/shared/peer-protocol'
import type { ReceivedMessageOrigin } from '../../../shared/session-schedules'
import type { AttachmentView, DiffRequirementAnchor, TurnFailureReceipt } from '../../../shared/ipc'
import type { SessionEvent, ToolSettlement } from '../../../shared/session-events'
import { segmentOf, segmentOutcome } from '../../../shared/session-segment'
import { acpChildToolRun } from '../../../node/shared/acp-child-session'
import { subagentNoticePart } from '../../../shared/ipc'
import { responseBoundaryPart } from '../../../shared/response-boundary'
import type { DbQueries } from '../../infra/db'
import type { LineageRelation, MessagePartInsert } from '../../../node/infra/db/types'
import { previewOf } from '../../infra/ipc/dto'
import { getLogger } from '../../../node/infra/log/registry'
import type { TurnContext } from '../../../node/contracts/turn'
import { toolCallPartPayload } from './tool-call-payload'
import { artifactReceiptId } from '../../../node/features/history/artifact-receipt'

export { artifactReceiptId }

const META = 'com.orcinus-orca/'

// ACP `_meta["com.orcinus-orca/<이름>"]` 의 문자열 값.
function metaString(meta: unknown, name: string): string | undefined {
  const value = (meta as Record<string, unknown> | null | undefined)?.[META + name]
  return typeof value === 'string' ? value : undefined
}

// ACP 내용 블록의 글.
function contentText(content: unknown): string {
  return Array.isArray(content)
    ? content
        .map((block: { type?: unknown; text?: unknown }) =>
          block?.type === 'text' && typeof block.text === 'string' ? block.text : ''
        )
        .join('')
    : ''
}

// 세션이 정해지기 전에 온 계획 도구 호출(세션 확정 때 쓴다).
type PlanToolCall = NonNullable<TurnContext['pendingPlanToolCalls']>[number]

// 0064 continuity — fork/handoff 도착 물질화 훅(구조적 포트). 구현은 features/orchestration
// 의 materializeContinuityArrival 이고 저장 수신기(app/data-host/persistence-receiver)가 주입한다 — feature
// 교차 import 금지 해소책 (b)/(c).
type ContinuityArrivalHook = (arrival: {
  childSessionId: string
  parentSessionId: string
  relation: LineageRelation
  createdAt: number
}) => void

type ResponseBoundaryPolicy = (kind: AgentKind) => boolean

interface ArtifactLinker {
  linkOutput?(
    sessionId: string,
    publicationId: string,
    owner: { toolRunId?: string; messageId?: number; responseId?: string }
  ): ArtifactRef | null
  linkPublication(
    sessionId: string,
    toolRunId: string,
    publicationId: string,
    parentToolRunId?: string
  ): ArtifactRef | null
}

function userMessageParts(
  batch: Pick<UserCommitBatch, 'text' | 'attachmentViews' | 'requirements' | 'origin'>
): Pick<MessagePartInsert, 'type' | 'payloadJson'>[] {
  const parts: Pick<MessagePartInsert, 'type' | 'payloadJson'>[] = [
    {
      type: 'text',
      payloadJson: JSON.stringify({
        text: batch.text,
        ...(batch.origin ? { origin: batch.origin } : {})
      })
    }
  ]
  if (batch.attachmentViews?.length) {
    parts.push({
      type: 'attachment',
      payloadJson: JSON.stringify({ attachments: batch.attachmentViews })
    })
  }
  if (batch.requirements?.length) {
    parts.push({
      type: 'diff_requirements',
      payloadJson: JSON.stringify({ requirements: batch.requirements })
    })
  }
  return parts
}

// 턴 영속(history) — 사용량 집계(UsageTracker)·제목 생성(TitleGenerator)은 별개 버스 구독자로
// 분리됐다(0062). 여기 telemetry 처리는 assistant 메시지 마감 + 다음 턴 대비 reset 만 담당한다.
export class HistoryWriter {
  private readonly disposedProviderSessions = new Set<string>()
  private readonly pendingProviderEvents = new Map<
    string,
    Array<{
      event: BackgroundEvent | ProviderMessageEvent
      committed: () => void
    }>
  >()

  /** The journal is committed before a canonical fact is exposed to consumers. */
  persistProviderEvent(event: BackgroundEvent | ProviderMessageEvent, committed: () => void): void {
    if (this.disposedProviderSessions.has(event.sessionId)) return
    if (!this.db.getSessionById(event.sessionId)) {
      const pending = this.pendingProviderEvents.get(event.sessionId) ?? []
      pending.push({ event, committed })
      this.pendingProviderEvents.set(event.sessionId, pending)
      return
    }
    if (this.db.background.append(event)) committed()
  }

  forgetProviderSession(sessionId: string): void {
    this.disposedProviderSessions.add(sessionId)
    this.pendingProviderEvents.delete(sessionId)
  }

  private flushProviderEvents(sessionId: string): void {
    const pending = this.pendingProviderEvents.get(sessionId)
    this.pendingProviderEvents.delete(sessionId)
    for (const item of pending ?? []) this.persistProviderEvent(item.event, item.committed)
  }

  constructor(
    private readonly db: DbQueries,
    private readonly shouldPersistResponseBoundary: ResponseBoundaryPolicy,
    private readonly onContinuityArrival?: ContinuityArrivalHook,
    private readonly artifacts?: ArtifactLinker
  ) {}

  // user 메시지 1건을 messages row + text 파트로 영속한다(content 는 FTS5 캐시).
  // 첨부가 있으면 text 파트 뒤에 attachment 파트(트랜스크립트 썸네일 영속분)를 덧붙인다.
  persistUserMessage(
    sessionId: string,
    text: string,
    createdAt: number,
    attachmentViews?: AttachmentView[],
    requirements?: DiffRequirementAnchor[],
    origin?: ReceivedMessageOrigin,
    messageKey?: string
  ): number {
    const id = this.db.appendMessage({
      sessionId,
      role: 'user',
      content: text,
      createdAt,
      messageKey
    })
    for (const part of userMessageParts({ text, attachmentViews, requirements, origin })) {
      this.db.appendPart({ messageId: id, toolRunId: null, ...part })
    }
    return id
  }

  // 사용자 메시지 커밋(0067 AC6) — **echo 관측 시점의 단일 영속 경로**. 턴 프롬프트·프렐류드
  // (이월)·steer 게이트 배치가 전부 여기로 커밋된다(구 persistSteerUserMessage 일반화).
  // 소비 확정 = 응답 경계. 진행 중 어시스턴트 메시지(소비 전 응답)를 먼저 마감·리셋해 user row
  // 가 그 뒤 idx 로 정렬되고, 이후 어시스턴트 파트는 ensureAssistantMessage 가 새 메시지로
  // 만든다 → 재로드 정렬 [응답-전][user][응답-후] = 라이브와 동일. preview/provider_key 갱신도
  // preview·메시지는 커밋 시점 소유. provider_key·last_model은 기존 세션 idle send에서
  // 먼저 기록하며 여기서는 같은 턴 값으로 갱신한다.
  commitUserMessage(turn: TurnContext, batch: UserCommitBatch): UserCommitResult | null {
    const sessionId = turn.dbSessionId
    if (!sessionId) return null
    const existing =
      batch.messageKey === undefined
        ? undefined
        : this.db.findMessageByKey(sessionId, batch.messageKey)
    if (existing) {
      if (existing.role !== 'user') throw new Error('User message key belongs to an assistant')
      if (!this.userMessageMatches(existing.id, batch)) {
        throw new Error('User message key was already committed with different content')
      }
      return { id: existing.id, created: false }
    }

    const id = this.db.commitUserWrite(() => {
      this.finalizeAssistantMessage(turn)
      const id = this.persistUserMessage(
        sessionId,
        batch.text,
        batch.createdAt,
        batch.attachmentViews,
        batch.requirements,
        batch.origin,
        batch.messageKey
      )
      if (batch.nativeMessageId) {
        this.db.nativeHistory?.bind(id, batch.nativeMessageId)
        this.db.nativeHistory?.acceptRecovery?.(sessionId, batch.nativeMessageId)
      }
      this.db.updateSessionPreview(sessionId, previewOf(batch.text), batch.createdAt)
      this.db.updateSessionProviderKey(
        sessionId,
        turn.providerKey,
        batch.createdAt,
        turn.modelFamily ?? null
      )
      return id
    })
    this.clearAssistantMessage(turn)
    return { id, created: true }
  }

  private userMessageMatches(id: number, batch: UserCommitBatch): boolean {
    const expected = userMessageParts(batch)
    const actual = this.db.committedUserParts(id)
    if (
      actual.length !== expected.length ||
      !actual.every(
        (part, index) =>
          part.type === expected[index].type &&
          isDeepStrictEqual(JSON.parse(part.payload_json), JSON.parse(expected[index].payloadJson))
      )
    ) {
      return false
    }
    if (batch.nativeMessageId) {
      const bindings = this.db.nativeHistory?.messageBindings(id) ?? []
      if (bindings.length === 0) this.db.nativeHistory?.bind(id, batch.nativeMessageId)
      else if (bindings.some((binding) => binding !== batch.nativeMessageId)) return false
    }
    return true
  }

  // assistant 메시지 마감 — content(FTS5 캐시)를 파트 누적분으로 이 시점 1회만 동기화한다.
  // 스트리밍 중 블록마다 전체 content 를 재기록하면 FTS 트리거(messages_au)가 매번 전체를
  // 재색인해 응답 길이에 초선형 비용이 든다(0107) — 기록은 메시지가 닫히는 경계로 미룬다.
  // finalize 이전 비정상 종료의 FTS 공백은 rebuildIncompleteMessageContent(부팅·세션 send)가 복구.
  private finalizeAssistantMessage(turn: TurnContext): void {
    if (turn.currentAssistantMessageId == null) return
    this.db.updateMessageContent(turn.currentAssistantMessageId, turn.assistantText)
    this.db.markMessageComplete(turn.currentAssistantMessageId)
  }

  // 진행 중 assistant 메시지를 마감하고 reset 한다 — 마감+리셋 쌍의 단일 경로.
  // 버스 밖 턴 종료 경계(chatCancel 등)와 내부 경계(user 커밋·telemetry)가 공유한다.
  finalizeTurn(turn: TurnContext): void {
    this.finalizeAssistantMessage(turn)
    this.clearAssistantMessage(turn)
  }

  private clearAssistantMessage(turn: TurnContext): void {
    turn.currentAssistantMessageId = null
    delete turn.currentAssistantMessageKey
    turn.assistantText = ''
  }

  // 현재 assistant 메시지를 보장(없으면 빈 메시지 생성 + text 캐시 리셋)하고 id 를 반환한다.
  // 한 턴의 reasoning/text/tool_*/error 파트를 같은 메시지에 순서대로 묶기 위한 진입점.
  private ensureAssistantMessage(turn: TurnContext, sessionId: string, key?: string): number {
    if (key !== undefined && key !== turn.currentAssistantMessageKey) {
      const existing = this.db.findMessageByKey(sessionId, key)
      if (existing) {
        if (existing.role !== 'assistant')
          throw new Error('Assistant message key belongs to a user')
        return existing.id
      }
      this.finalizeTurn(turn)
    }
    if (turn.currentAssistantMessageId == null) {
      turn.currentAssistantMessageId = this.db.appendMessage({
        sessionId,
        role: 'assistant',
        content: '',
        createdAt: Date.now(),
        complete: 0,
        messageKey: key
      })
      turn.currentAssistantMessageKey = key
      turn.assistantText = ''
    }
    if (turn.responseBoundary) {
      turn.responseBoundary.messageId = turn.currentAssistantMessageId
    }
    return turn.currentAssistantMessageId
  }

  // 질문 도구의 답을 현재 어시스턴트 메시지의 도구 결과 파트로 쓴다 — 저장이 다른 프로세스면(0324 EP-15)
  // 실행 쪽이 턴 상태를 고친 뒤 이 결과만 보낸다.
  recordAskAnswers(turn: TurnContext, answers: readonly TurnAskAnswer[]): void {
    const sessionId = turn.dbSessionId
    if (!sessionId) return
    for (const answer of answers) {
      if (answer.messageKey === undefined && turn.currentAssistantMessageId == null) continue
      const messageId = this.ensureAssistantMessage(turn, sessionId, answer.messageKey)
      this.db.upsertToolResultPartInSession(
        sessionId,
        messageId,
        answer.toolUseId,
        JSON.stringify({
          result: answer.output,
          isError: false,
          ...(answer.parentToolRunId ? { parentToolRunId: answer.parentToolRunId } : {})
        })
      )
    }
  }

  // 턴 실패 영수증(처리기가 정한 사실) — 응답을 확인한 요청으로만 온다.
  commitFailure(
    turn: TurnContext | undefined,
    event: SessionEvent<'session.state'>
  ): TurnFailureReceipt | null {
    const { sessionId } = event
    const failure = event.oo?.failure
    const error = event.oo?.error
    if (!failure || !sessionId || !error) return null
    if (
      (turn && turn.dbSessionId !== sessionId) ||
      event.oo?.messageKey !== failure.assistantMessageKey ||
      !failure.failureId ||
      !/^(u|i):.+/.test(failure.ownerUserMessageKey) ||
      !/^a:.+/.test(failure.assistantMessageKey) ||
      !Number.isSafeInteger(failure.occurredAt) ||
      failure.occurredAt < 0
    )
      throw new Error('Invalid turn failure identity')
    // This write never changes the active assistant cache. A late receipt may belong to
    // an already closed row; a rollback leaves the current stream untouched.
    return this.db.commitTurnFailure(
      sessionId,
      failure,
      error,
      turn !== undefined,
      event.oo?.nativeMessageId
    )
  }

  // 세션 이벤트 하나를 DB 에 쓴다(0359 · ADR-027 — 행 모양은 그대로). ACP 값은 포트가 낸 그대로이고 Orcinus orca 고유
  // 값은 `oo` 다. 확인한 산출물 참조가 있으면 돌려준다(수신기가 응답으로 보낸다).
  persist(turn: TurnContext, event: SessionEvent): ArtifactRef | undefined {
    const now = Date.now()
    let persistedMessageId: number | undefined
    let nativeMessageId: string | undefined
    let artifact: ArtifactRef | undefined
    switch (event.type) {
      case 'session.state': {
        // 채널 세션의 상태 갱신 — running 은 Work 구간을 정하고(시작 조각은 첫 표시 내용에서), 끝 사유 있는 idle 은
        // 구간을 끝 결과로 닫고 진행 중 어시스턴트 메시지를 마감한다(0360 D-006).
        const acp = event.acp
        if (acp?.sessionUpdate !== 'state_update' || event.sessionId !== turn.dbSessionId) break
        const segment = segmentOf(acp._meta)
        const work = this.shouldPersistResponseBoundary(turn.agentKind)
        if (acp.state === 'running' && work && segment !== undefined && !turn.responseBoundary)
          turn.pendingSegment = segment
        if (acp.state === 'idle' && acp.stopReason != null) {
          delete turn.pendingSegment
          const open = turn.responseBoundary
          if (work && open && open.id === segment) {
            const { type, ...payload } = responseBoundaryPart({
              phase: 'end',
              id: open.id,
              outcome: segmentOutcome(acp.stopReason)
            })
            this.db.appendPart({
              messageId: open.messageId,
              type,
              toolRunId: null,
              payloadJson: JSON.stringify(payload)
            })
            delete turn.responseBoundary
          }
          this.finalizeTurn(turn)
        }
        break
      }
      case 'session.info':
        if (event.oo?.patch) this.confirmSession(turn, event.sessionId, now)
        break
      case 'session.message': {
        const acp = event.acp
        if (!turn.dbSessionId || !acp) break
        if (acp.sessionUpdate !== 'agent_message' && acp.sessionUpdate !== 'agent_thought') break
        const parentToolRunId = acpChildToolRun(event.sessionId)
        const text = contentText(acp.content)
        const id = this.ensureAssistantMessage(turn, turn.dbSessionId, event.oo?.messageKey)
        if (parentToolRunId === undefined) this.openSegment(turn, id)
        persistedMessageId = id
        nativeMessageId = metaString(acp._meta, 'nativeMessageId')
        if (acp.sessionUpdate === 'agent_thought') {
          const signature = metaString(acp._meta, 'signature')
          this.db.appendPart({
            messageId: id,
            type: 'reasoning',
            toolRunId: null,
            payloadJson: JSON.stringify({
              text,
              ...(parentToolRunId !== undefined ? { parentToolRunId } : {}),
              ...(signature !== undefined ? { signature } : {})
            })
          })
          break
        }
        this.db.appendPart({
          messageId: id,
          type: 'text',
          toolRunId: null,
          payloadJson: JSON.stringify({
            text,
            ...(parentToolRunId !== undefined ? { parentToolRunId } : {})
          })
        })
        // 서브에이전트(Task) child 텍스트는 메인 메시지 content/preview 를 오염시키지 않는다 —
        // 우측 패널 child 트랜스크립트 전용. assistantText 누적·세션 프리뷰 갱신은 최상위 텍스트만.
        // content(FTS 캐시) 기록은 메시지 마감 시 1회(finalizeAssistantMessage, 0107).
        if (parentToolRunId === undefined) {
          if (id === turn.currentAssistantMessageId) {
            turn.assistantText += text
            this.db.updateSessionPreview(turn.dbSessionId, previewOf(text), now)
          } else {
            this.db.appendMessageContent(id, text)
          }
        }
        break
      }
      case 'session.tool': {
        const settled = event.oo?.settled
        if (settled) {
          if (!turn.dbSessionId) break
          const id = this.ensureAssistantMessage(turn, turn.dbSessionId, event.oo?.messageKey)
          if (settled.parentToolRunId === undefined) this.openSegment(turn, id)
          persistedMessageId = id
          artifact = this.persistToolResult(turn, id, {
            ...settled,
            ownSession: event.sessionId === turn.dbSessionId
          })
          break
        }
        const acp = event.acp
        if (acp?.sessionUpdate !== 'tool_call_update') break
        nativeMessageId = metaString(acp._meta, 'nativeMessageId')
        const parentToolRunId = acpChildToolRun(event.sessionId)
        if (acp.status === 'in_progress') {
          persistedMessageId = this.persistToolCall(turn, event.sessionId, {
            toolCallId: acp.toolCallId,
            toolName: acp.name ?? acp.title ?? '',
            args: acp.rawInput,
            providerTool: (acp._meta as Record<string, unknown> | undefined)?.[
              META + 'providerTool'
            ],
            parentToolRunId,
            messageKey: event.oo?.messageKey
          })
          break
        }
        if (acp.status !== 'completed' && acp.status !== 'failed' && acp.status !== 'cancelled')
          break
        if (!turn.dbSessionId) break
        const meta = (acp._meta ?? {}) as Record<string, unknown>
        const id = this.ensureAssistantMessage(turn, turn.dbSessionId, event.oo?.messageKey)
        if (parentToolRunId === undefined) this.openSegment(turn, id)
        persistedMessageId = id
        artifact = this.persistToolResult(turn, id, {
          toolCallId: acp.toolCallId,
          result: event.oo?.askAnswer ?? acp.rawOutput,
          isError:
            acp.status === 'failed' || (acp.status === 'cancelled' && event.oo?.isError === true),
          ...(meta[META + 'durationMs'] !== undefined
            ? { durationMs: meta[META + 'durationMs'] as number }
            : {}),
          ...(parentToolRunId !== undefined ? { parentToolRunId } : {}),
          ...(meta[META + 'subagentMeta'] !== undefined
            ? { subagentMeta: meta[META + 'subagentMeta'] as ToolSettlement['subagentMeta'] }
            : {}),
          ...(meta[META + 'structuredOutput'] !== undefined
            ? { structuredOutput: meta[META + 'structuredOutput'] }
            : {}),
          ...(meta[META + 'nonExecution'] !== undefined
            ? { nonExecution: meta[META + 'nonExecution'] as ToolSettlement['nonExecution'] }
            : {}),
          ownSession: event.sessionId === turn.dbSessionId || parentToolRunId !== undefined
        })
        break
      }
      case 'session.permission': {
        const review = event.oo?.planReview
        if (
          !review ||
          (event.sessionId && turn.dbSessionId && event.sessionId !== turn.dbSessionId)
        )
          break
        const sessionId = event.sessionId || turn.dbSessionId || undefined
        ;(turn.planToolInputs ??= new Map()).set(review.toolCallId, {
          input: review.input as Record<string, unknown>,
          ...(sessionId !== undefined ? { sessionId } : {})
        })
        if (turn.dbSessionId && turn.currentAssistantMessageId !== null) {
          this.db.updateToolCallInput(
            turn.dbSessionId,
            turn.currentAssistantMessageId,
            review.toolCallId,
            'ExitPlanMode',
            review.input
          )
        }
        break
      }
      case 'artifact.published': {
        const publicationId = event.oo?.publicationId
        if (!publicationId || !turn.dbSessionId || event.sessionId !== turn.dbSessionId) break
        const boundary = turn.responseBoundary
        const toolRunId = event.oo?.toolCallId
        artifact =
          this.artifacts?.linkOutput?.(turn.dbSessionId, publicationId, {
            ...(toolRunId
              ? { toolRunId }
              : {
                  messageId: boundary?.messageId ?? undefined,
                  responseId: boundary?.id
                })
          }) ?? undefined
        break
      }
      case 'session.compaction': {
        // SDK 네이티브 압축 완료 경계(0064) — 재로드 후에도 표시되도록 파트로 영속한다.
        const acp = event.acp
        if (!turn.dbSessionId || acp?.sessionUpdate !== 'compaction_update') break
        if (acp.status !== 'completed') break
        const meta = (acp._meta ?? {}) as Record<string, unknown>
        const id = this.ensureAssistantMessage(turn, turn.dbSessionId, event.oo?.messageKey)
        this.openSegment(turn, id)
        persistedMessageId = id
        nativeMessageId = metaString(acp._meta, 'nativeMessageId')
        this.db.appendPart({
          messageId: id,
          type: 'compact_boundary',
          toolRunId: null,
          payloadJson: JSON.stringify({
            ...(meta[META + 'trigger'] !== undefined ? { trigger: meta[META + 'trigger'] } : {}),
            ...(meta[META + 'preTokens'] !== undefined
              ? { preTokens: meta[META + 'preTokens'] }
              : {}),
            ...(meta[META + 'postTokens'] !== undefined
              ? { postTokens: meta[META + 'postTokens'] }
              : {})
          })
        })
        break
      }
      case 'session.task': {
        // 백그라운드 완료 통지(0143)만 파트로 영속한다 — 처리기가 정한 알림(`oo.notice`).
        const notice = event.oo?.notice
        if (!turn.dbSessionId || !notice) break
        const id = this.ensureAssistantMessage(turn, turn.dbSessionId, event.oo?.messageKey)
        this.openSegment(turn, id)
        persistedMessageId = id
        // 파트 내용은 renderer 와 같은 빌더로 만든다(0149) — 라이브/재로드 동치의 전제.
        const { type, ...noticePayload } = subagentNoticePart({
          toolUseId: notice.toolCallId,
          ...(notice.status !== undefined ? { status: notice.status } : {}),
          ...(notice.durationMs !== undefined ? { durationMs: notice.durationMs } : {}),
          ...(notice.summary !== undefined ? { summary: notice.summary } : {})
        })
        this.db.appendPart({
          messageId: id,
          type,
          toolRunId: notice.toolCallId,
          payloadJson: JSON.stringify(noticePayload)
        })
        break
      }
      // 조각 · 삽입 · 설정 · 백그라운드 목록 · 하위 세션 소개는 저장하지 않는다(지금과 같다).
    }
    const bindingMessageId = persistedMessageId ?? turn.currentAssistantMessageId
    if (nativeMessageId && event.sessionId === turn.dbSessionId && bindingMessageId != null) {
      this.db.nativeHistory?.bind(bindingMessageId, nativeMessageId)
    }
    return artifact
  }

  // Work 구간 시작 조각 — running 이 정한 구간의 첫 표시 내용 앞에 쓴다(0360 D-006).
  private openSegment(turn: TurnContext, messageId: number): void {
    const id = turn.pendingSegment
    if (id === undefined) return
    delete turn.pendingSegment
    const { type, ...payload } = responseBoundaryPart({ phase: 'begin', id })
    this.db.appendPart({ messageId, type, toolRunId: null, payloadJson: JSON.stringify(payload) })
    turn.responseBoundary = { id, messageId }
  }

  // claude 의 system/init — sessionId 발급 시점. sessions row 생성 + 세션 메타 선반영.
  private confirmSession(turn: TurnContext, sessionId: string, now: number): void {
    turn.dbSessionId = sessionId
    // continuity 는 마커 제목([분기]/[핸드오프] <원본>) 오버라이드, 그 외엔 첫 발화 preview.
    const title =
      turn.initialTitle ?? (turn.pendingUserText ? previewOf(turn.pendingUserText, 60) : null)
    this.db.insertSession({
      id: sessionId,
      // backend 출처는 이 턴이 잠긴 어댑터(0010 세션-어댑터 바인딩) — 리터럴 금지(0016).
      backend: turn.titleAdapter.id,
      agentKind: turn.agentKind,
      title,
      projectId: turn.pendingProjectId,
      createdAt: now,
      providerKey: turn.providerKey,
      cwd: turn.cwd,
      extraDirs: turn.extraDirs,
      baselineOid: turn.sessionBaseline,
      baselineRef: turn.sessionBaselineRef
    })
    this.flushProviderEvents(sessionId)
    // 세션 생성 경계(0124 카탈로그) — sessionId 발급 시점(system/init)이 생성의 진실.
    if (turn.isNewSession) {
      getLogger()
        .child('session')
        .info('session.create.completed', { sessionId, provider: turn.titleAdapter.id })
    }
    // 0064 continuity — fork/handoff 도착 물질화(lineage + fork 만 display 복사).
    // fork 복사가 원본 idx 를 보존하므로 아래 user 발화 영속(MAX(idx)+1)보다 먼저 실행해
    // 새 발화가 복사 이력 뒤로 정렬되게 한다.
    if (turn.lineage) {
      this.onContinuityArrival?.({
        childSessionId: sessionId,
        parentSessionId: turn.lineage.parentSessionId,
        relation: turn.lineage.relation,
        createdAt: now
      })
    }
    // 0067 AC6: user row 영속은 echo 커밋(commitUserMessage) 단일 경로 — 여기서는 세션
    // 메타(preview/provider_key/title)만 선반영해 nav 표시를 즉시 세운다.
    if (turn.pendingUserText) {
      this.db.updateSessionPreview(sessionId, previewOf(turn.pendingUserText), now)
      if (turn.isNewSession)
        this.db.updateSessionProviderKey(sessionId, turn.providerKey, now, turn.modelFamily ?? null)
      if (title) this.db.updateSessionTitle(sessionId, title)
      turn.pendingUserText = null
    }
    // permission이 먼저 왔거나 started 당시 세션이 아직 없었던 계획 호출을 보존한다.
    // 보정 Map은 지우지 않는다: Stop/승인 해소 뒤 같은 호출이 늦게 와도 정본이 같다.
    const pendingPlans = turn.pendingPlanToolCalls
    delete turn.pendingPlanToolCalls
    for (const pending of pendingPlans ?? []) {
      if (pending.sessionId && pending.sessionId !== sessionId) continue
      this.persistToolCall(turn, sessionId, pending)
    }
  }

  // 도구 호출 파트 — ExitPlanMode 의 계획 입력은 계획 검토가 고친 정본으로 쓴다.
  private persistToolCall(
    turn: TurnContext,
    sessionId: string,
    call: PlanToolCall
  ): number | undefined {
    const input = { ...call }
    if (call.toolName === 'ExitPlanMode' && call.parentToolRunId === undefined) {
      if (turn.dbSessionId && sessionId && sessionId !== turn.dbSessionId) return undefined
      const resolved = turn.planToolInputs?.get(call.toolCallId)
      const owner = turn.dbSessionId ?? (sessionId || undefined)
      if (resolved && (resolved.sessionId === undefined || resolved.sessionId === owner)) {
        input.args = resolved.input
      }
      if (!turn.dbSessionId) {
        ;(turn.pendingPlanToolCalls ??= []).push({ ...input, sessionId })
        return undefined
      }
    }
    if (!turn.dbSessionId) return undefined
    const id = this.ensureAssistantMessage(turn, turn.dbSessionId, input.messageKey)
    if (input.parentToolRunId === undefined) this.openSegment(turn, id)
    this.db.appendPart({
      messageId: id,
      type: 'tool_call',
      toolRunId: input.toolCallId,
      // 라이브 전용 필드(`editPreview`)를 거르는 규칙은 순수 모듈이 갖는다(0229 §10 EP-Δ5).
      payloadJson: JSON.stringify(
        toolCallPartPayload({
          toolName: input.toolName,
          args: input.args,
          ...(input.providerTool ? { providerTool: input.providerTool as never } : {}),
          ...(input.parentToolRunId !== undefined ? { parentToolRunId: input.parentToolRunId } : {})
        })
      )
    })
    return id
  }

  // 도구 결과 파트 upsert + 게시 영수증 연결(DB 가 확인한 참조).
  private persistToolResult(
    turn: TurnContext,
    messageId: number,
    result: ToolSettlement & { ownSession: boolean }
  ): ArtifactRef | undefined {
    if (!turn.dbSessionId) return undefined
    // 합성으로 이미 답변을 채운 AskUserQuestion id 에 실제 tool_result 가 뒤늦게 오면
    // 저장된 answers 로 재주입해 빈 output 으로 덮어쓰지 않게 한다.
    const resolved = turn.askResolved.get(result.toolCallId)
    const value = resolved
      ? {
          answers: resolved.answers,
          ...(resolved.response !== undefined ? { response: resolved.response } : {})
        }
      : result.result
    this.db.upsertToolResultPartInSession(
      turn.dbSessionId,
      messageId,
      result.toolCallId,
      JSON.stringify({
        result: value ?? null,
        isError: result.isError,
        ...(result.durationMs !== undefined ? { durationMs: result.durationMs } : {}),
        ...(result.parentToolRunId !== undefined
          ? { parentToolRunId: result.parentToolRunId }
          : {}),
        // 부모 Task 면 서브에이전트 메타(모델·시간·도구수) 영속 — 재로드 후 카드/행 복원.
        ...(result.subagentMeta !== undefined ? { subagentMeta: result.subagentMeta } : {}),
        // 구조화 출력 영속(0204 §10 EP-07) — 작업 타일과 편집 diff 카드가 재로드 후에도 같은 파생을 세운다.
        ...(result.structuredOutput !== undefined
          ? { structuredOutput: result.structuredOutput }
          : {}),
        // 비실행 사유(0239 EP-01 ⑤) — 재로드 후에도 거부·취소·실행되지 않음 분류가 같게 선다.
        ...(result.nonExecution !== undefined ? { nonExecution: result.nonExecution } : {})
      })
    )
    if (result.isError || !result.ownSession || !this.artifacts) return undefined
    const publicationId = artifactReceiptId(value)
    if (!publicationId) return undefined
    return (
      this.artifacts.linkPublication(
        turn.dbSessionId,
        result.toolCallId,
        publicationId,
        result.parentToolRunId
      ) ?? undefined
    )
  }
}
