import { useMemo } from 'react'
import { ShimmerText } from '../../../../../shared/ui/ShimmerText'
import { formatElapsed, useElapsed } from '../../../../../shared/ui/elapsed'
import { useI18n, type MessageKey } from '../../../../../shared/i18n'
import {
  modelDisplayLabel,
  deriveSubagentTaskStatus,
  type SubagentTaskStatus
} from '../../../lib/parts'
import { formatDurationLabel, toolDescription } from '../../../lib/toolMeta'
import { chatActions, useSubagentMeta, useTranscriptView } from '../../../store/chatStore'
import { useDisclosure } from '../../../store/disclosureStore'
import type { ToolCall } from '../../../reducer/chatReducer'
import { TranscriptActionRow } from './TranscriptActionRow'
import { InlineSubagentDetail } from './InlineSubagentDetail'
import type { AgentTranscriptPresentation } from '../../../lib/agentPresentation'

// 서브에이전트(Task) 행의 상태별 접두 동사 키 — 렌더에서 tr() 해석(0096 패턴). 진행 중만 shimmer.
const PREFIX_KEY: Record<SubagentTaskStatus, MessageKey> = {
  running: 'chat.toolMeta.agentStatus.running',
  completed: 'chat.toolMeta.agentStatus.completed',
  aborted: 'chat.toolMeta.agentStatus.aborted',
  rejected: 'chat.toolMeta.agentStatus.rejected',
  cancelled: 'chat.toolMeta.agentStatus.cancelled',
  not_executed: 'chat.toolMeta.agentStatus.not_executed',
  failed: 'chat.toolMeta.agentStatus.failed'
}

// 서브에이전트 Task 전용 행 — 일반 ToolCard 와 동일한 행 DOM/인터랙션(클릭 시 우측 패널)을
// 갖되, 라벨을 참고 UI 양식으로 구성한다. child 메타(모델·현재 도구·도구수·경과시간)는
// store 의 증분 패널 색인에서 파생한다.
//
// 포맷(진행 중):
//  · 그룹 내: `에이전트 실행 중 {model} {title} {elapsed}`
//  · 단일:    `에이전트 실행 중 {model} · {현재 child 도구} · {child 도구수}`
// 완료/중단/실패: `에이전트 {상태} {model} {title}` (+ 완료 시 durationLabel).
export function AgentTaskRow({
  call,
  inGroup = false,
  transcriptPolicy,
  blockKey,
  partKey
}: {
  call: ToolCall
  inGroup?: boolean
  transcriptPolicy: AgentTranscriptPresentation
  blockKey?: string
  partKey?: string
}): React.JSX.Element {
  const { tr } = useI18n()
  const subagentTasks = useTranscriptView('subagentTasks')
  const resolvedBlockKey = blockKey ?? `tool:${call.toolUseId}`
  const [expanded, setExpanded] = useDisclosure(resolvedBlockKey, false)
  const summary = useMemo(
    () => subagentTasks.find((t) => t.toolUseId === call.toolUseId),
    [subagentTasks, call.toolUseId]
  )
  // 라이브 메타(진행 중 모델·시간·현재도구·도구수) — SDK task_*/child model 에서 누적.
  const live = useSubagentMeta(call.toolUseId)

  const status: SubagentTaskStatus = summary?.status ?? deriveSubagentTaskStatus(call)
  const running = status === 'running'
  // 진행 중 경과시간 앵커 — 라이브 메타의 startedAtMs(첫 task 이벤트 수신 시각)를 우선 사용해
  // 매 초 로컬 틱한다. 라이브 메타가 없으면(예: 세션 복원 직후) durationLabel 로 폴백.
  const elapsedSec = useElapsed(running ? (live?.startedAtMs ?? null) : null)

  // 모델: 라이브 메타 모델 → summary(영속/subagent_type) → 폴백.
  const model = live?.model
    ? modelDisplayLabel(live.model)
    : (summary?.agentLabel ?? tr('chat.toolMeta.agentFallback'))
  const title = summary?.description ?? toolDescription(call)
  const isBad = status === 'failed'
  const currentTool = live?.lastToolName ?? summary?.currentChildLabel ?? '…'
  const toolCount = live?.toolUses ?? summary?.childToolCount ?? 0

  // 메타 문자열(접두 동사 우측). nbsp 가 아니라 일반 공백으로 단어 구분.
  let detail: string
  const elapsed = elapsedSec > 0 ? ` ${formatElapsed(elapsedSec)}` : ''
  if (running && !inGroup) {
    // 단일 항목: 모델 · 현재 도구 · 도구수 (+ 경과시간) — 피드백 3(개별 시간 추적).
    detail = `${model} · ${currentTool} · ${toolCount}${elapsed}`
  } else if (running) {
    detail = `${model} ${title}${elapsed}`
  } else {
    const durationLabel = formatDurationLabel(tr, summary?.durationMs)
    const duration = durationLabel ? ` ${durationLabel}` : ''
    detail = `${model} ${title}${duration}`
  }

  const activate = (origin: HTMLElement): void => {
    if (transcriptPolicy.inlineSubagentDetail) setExpanded(!expanded)
    else chatActions.openSubagentTask(call.toolUseId, origin)
  }

  const row = (
    <>
      <TranscriptActionRow
        groupClassName="group/tool"
        onActivate={activate}
        expanded={transcriptPolicy.inlineSubagentDetail ? expanded : undefined}
      >
        <ShimmerText
          active={!isBad && running}
          className={`shrink-0 ${isBad ? 'text-bad' : running ? '' : 'group-hover/tool:text-t9'}`}
        >
          {tr(PREFIX_KEY[status])}
        </ShimmerText>
        {running && <span className="sr-only">{tr('common.running')}</span>}
        <span className="min-w-0 truncate group-hover/tool:text-t9">{detail}</span>
      </TranscriptActionRow>
      {transcriptPolicy.inlineSubagentDetail && expanded && (
        <InlineSubagentDetail toolRunId={call.toolUseId} transcriptPolicy={transcriptPolicy} />
      )}
    </>
  )
  return partKey ? <div data-part-key={partKey}>{row}</div> : row
}
