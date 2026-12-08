import {
  useDismissMissingSubagent,
  useSubagentDetail
} from '../../common/rightpanel/panelNavigation'
import { panelActions } from '../../../store/rightPanelStore'
import { useEffect, useState } from 'react'
import { Button } from '../../../../../shared/ui/Button'
import { formatElapsed, useElapsed } from '../../../../../shared/ui/elapsed'
import { useI18n } from '../../../../../shared/i18n'
import type { MessageKey } from '../../../../../shared/i18n'
import type { ToolCall } from '../../../reducer/chatReducer'
import {
  backgroundKey,
  type BackgroundCallRecord,
  type BackgroundSessionState,
  type BackgroundTaskRecord
} from '../../../../../../../shared/background-task'
import { canStopBackgroundTask } from '../../../lib/backgroundPresentation'
import { isAgentTaskName } from '../../../lib/parts'
import { BackgroundCard } from '../../common/rightpanel/BackgroundCard'
import { BackgroundModelLabel } from '../../common/rightpanel/BackgroundModelLabel'
import { BackgroundTaskGroup } from '../../common/rightpanel/BackgroundTaskGroup'
import { InlineSubagentDetail } from '../../common/transcript/InlineSubagentDetail'
import { ToolCard } from '../transcript/ToolCard'
import { agentUiPolicy } from '../../../lib/agentPresentation'
import { useChatSession, useTranscriptView } from '../../../store/chatStore'
import {
  refreshBackgroundState,
  dismissCompletedBackgroundItems,
  toggleBackgroundGroup,
  useBackgroundStore
} from '../../../store/backgroundStore'
import {
  backgroundPanelSelection,
  callForBackgroundTask,
  backgroundCallDisplay,
  backgroundTaskDisplay,
  type BackgroundDisplayStatus,
  projectBackgroundPanel,
  backgroundCallTitle,
  backgroundCallToToolCall,
  backgroundElapsedSeconds,
  requestBackgroundTaskStop
} from '../../../lib/canonicalBackground'

const DISPLAY_LABEL: Record<BackgroundDisplayStatus, MessageKey> = {
  running: 'background.running',
  completed: 'background.completed',
  failed: 'background.failed',
  stopped: 'background.stopped',
  aborted: 'background.stopped',
  launch: 'background.launch',
  pending: 'background.pending',
  unknown: 'background.unknown',
  unconfirmed: 'background.unconfirmed',
  rejected: 'background.rejected',
  cancelled: 'background.cancelled',
  not_executed: 'background.not_executed'
}

export function CanonicalBackgroundContent(): React.JSX.Element {
  const sessionId = useChatSession((s) => s.sessionId)
  const kind = useChatSession((s) => s.agentKind)
  const persistedModels = useTranscriptView('persistedBackgroundModels')
  const transcriptResults = useTranscriptView('transcriptResults')
  const view = useBackgroundStore((s) => (sessionId ? s.sessions[sessionId] : undefined))
  const panel = useBackgroundStore((s) => (sessionId ? s.panels[sessionId] : undefined))
  const { tr } = useI18n()
  useEffect(() => {
    if (sessionId && !view) void refreshBackgroundState(sessionId)
  }, [sessionId, view])
  const detail = useSubagentDetail()
  const projection = view
    ? projectBackgroundPanel(
        view.state,
        backgroundPanelSelection(view.state, detail),
        panel,
        transcriptResults
      )
    : undefined
  useDismissMissingSubagent(!!(projection?.selectedTask || projection?.selectedCall))
  if (!sessionId || !view || !projection)
    return <p className="p-4 text-footnote text-t6">{tr('background.loading')}</p>
  const state = view.state
  const { tasks, calls, selectedTask, selectedCall } = projection
  if (selectedTask || selectedCall) {
    return (
      <CanonicalBackgroundDetail
        task={selectedTask}
        call={selectedCall}
        transcript={transcriptResults.get(selectedCall?.toolUseId ?? '')}
        transcriptPolicy={agentUiPolicy(kind).transcript}
      />
    )
  }
  const rows = tasks.map((task) => {
    const call = callForBackgroundTask(state, task)
    const transcript = transcriptResults.get(call?.toolUseId ?? task.toolUseId ?? '')
    const { settled } = backgroundTaskDisplay(state, task, call, transcript)
    return { task, call, transcript, settled }
  })
  return (
    <div
      className="flex min-h-0 flex-1 flex-col gap-3 overflow-auto scroll-surface p-3"
      data-background-tasks
    >
      {state.connection !== 'connected' && (
        <p role="status" className="text-footnote text-t6">
          {tr(`background.${state.connection}`)}
        </p>
      )}
      {view.loading && <p role="status">{tr('background.loading')}</p>}
      {view.error && (
        <p role="alert" className="text-footnote text-bad">
          {view.error}
        </p>
      )}
      {!tasks.length && !calls.length && (
        <p className="text-footnote text-t6">{tr('background.empty')}</p>
      )}
      {(['running', 'completed'] as const).map((group) => {
        const groupedTasks = rows.filter((row) => row.settled === (group === 'completed'))
        const groupedCalls = calls.filter(
          (call) =>
            backgroundCallDisplay(state, call, transcriptResults.get(call.toolUseId)).settled ===
            (group === 'completed')
        )
        return (
          <BackgroundTaskGroup
            key={group}
            group={group}
            count={groupedTasks.length + groupedCalls.length}
            collapsed={panel?.collapsed?.[group] ?? false}
            onToggle={() => toggleBackgroundGroup(sessionId, group)}
            onClear={() => dismissCompletedBackgroundItems(sessionId, [], transcriptResults)}
          >
            {groupedTasks.map(({ task, call, transcript }) => (
              <BackgroundTaskCard
                key={backgroundKey(task.generation, task.taskId)}
                sessionId={sessionId}
                state={state}
                task={task}
                call={call}
                transcript={transcript}
                persistedModel={persistedModels.get(task.toolUseId ?? call?.toolUseId ?? '')}
                onOpen={(origin) =>
                  panelActions.navigate({
                    kind: 'detail',
                    selection: {
                      id: 'subagent',
                      backgroundKind: 'task',
                      selectedId: backgroundKey(task.generation, task.taskId)
                    },
                    origin
                  })
                }
              />
            ))}
            {groupedCalls.map((call) => (
              <BackgroundCallCard
                key={backgroundKey(call.generation, call.toolUseId)}
                call={call}
                state={state}
                transcript={transcriptResults.get(call.toolUseId)}
                persistedModel={persistedModels.get(call.toolUseId)}
                onOpen={(origin) =>
                  panelActions.navigate({
                    kind: 'detail',
                    selection: {
                      id: 'subagent',
                      backgroundKind: 'call',
                      selectedId: backgroundKey(call.generation, call.toolUseId)
                    },
                    origin
                  })
                }
              />
            ))}
          </BackgroundTaskGroup>
        )
      })}
    </div>
  )
}

export function BackgroundTaskCard({
  sessionId,
  state,
  task,
  call,
  transcript,
  persistedModel,
  onOpen
}: {
  sessionId: string
  state: BackgroundSessionState
  task: BackgroundTaskRecord
  call?: BackgroundCallRecord
  transcript?: ToolCall['result']
  persistedModel?: string
  onOpen?: (origin: HTMLElement) => void
}): React.JSX.Element {
  const { tr } = useI18n()
  const [error, setError] = useState<string>()
  const [requesting, setRequesting] = useState(false)
  const display = backgroundTaskDisplay(state, task, call, transcript)
  const terminal = display.settled
  const canStop = !terminal && canStopBackgroundTask(task, state.generation, state.connection)
  const elapsedTick = useElapsed(terminal ? null : task.firstSeenAt)
  const elapsedSeconds = terminal
    ? backgroundElapsedSeconds(task, task.lastSeenAt, display.endedAt)
    : Math.max(elapsedTick, backgroundElapsedSeconds(task))
  const stop = async (): Promise<void> => {
    setRequesting(true)
    setError(undefined)
    try {
      await requestBackgroundTaskStop(sessionId, task)
    } catch (err) {
      setError(String(err))
    } finally {
      setRequesting(false)
    }
  }
  const mode =
    task.isBackgrounded === false
      ? 'foreground'
      : (call?.mode ?? (task.liveMembership === 'included' ? 'background' : undefined))
  const title = task.description || call?.toolName || task.taskType || task.taskId
  return (
    <BackgroundCard
      title={title}
      ariaLabel={tr('chat.subagentTile.openTranscriptAria', { description: title })}
      onOpen={onOpen}
      data-background-task={task.taskId}
      data-background-generation={task.generation}
    >
      <div
        className={`mt-g1 pl-5 text-footnote ${display.status === 'failed' ? 'text-bad' : 'text-ink3'}`}
      >
        {isAgentTaskName(call?.toolName ?? '') || task.subagentType ? (
          <BackgroundModelLabel
            toolUseId={call?.toolUseId ?? task.toolUseId}
            model={call?.model}
            persistedModel={persistedModel}
          />
        ) : (
          call?.toolName || task.taskType || tr('common.unknown')
        )}
        {' · '}
        {tr(
          task.stop && !terminal
            ? task.stop.state === 'failed'
              ? 'background.stopFailed'
              : `background.${task.stop.state}`
            : DISPLAY_LABEL[display.status]
        )}
        {` · ${formatElapsed(elapsedSeconds)}`}
        {mode && ` · ${tr(`background.${mode}`)}`}
        {task.ambient && ` · ${tr('background.ambient')}`}
        {terminal && task.liveMembership === 'included' && ` · ${tr('background.sync')}`}
        {(task.generation !== state.generation || state.connection === 'terminated') &&
          ` · ${tr('background.terminated')}`}
      </div>
      <div className="mt-g1 flex items-center pl-5 text-footnote text-ink3">
        <span className="min-w-0 truncate">
          {task.totalTokens !== undefined &&
            `${tr('background.tokens', { count: task.totalTokens })} · `}
          {tr('background.toolUses', { count: task.toolUses ?? 0 })}
          {task.lastToolName && ` · ${task.lastToolName}`}
          {call?.retry != null && ` · ${tr('background.retry')}`}
          {call?.heartbeat && ` · ${tr('background.heartbeat')}`}
          {' · '}
          <span className="font-medium text-t7 group-hover/subagent:underline">
            {tr('chat.subagentTile.viewTranscript')}
          </span>
        </span>
        {canStop && (
          <Button
            iconOnly
            variant="uncontained"
            size="small"
            leadingIcon="stop"
            aria-label={tr('common.stop')}
            title={tr('common.stop')}
            className="ml-g2 shrink-0"
            disabled={requesting}
            onClick={(event) => {
              event.stopPropagation()
              void stop()
            }}
          />
        )}
      </div>
      {(task.stop?.error || error) && (
        <p role="alert" className="mt-0.5 break-words pl-5 text-footnote text-bad">
          {task.stop?.error || error}
        </p>
      )}
    </BackgroundCard>
  )
}

function BackgroundCallCard({
  state,
  call,
  transcript,
  persistedModel,
  onOpen
}: {
  state: BackgroundSessionState
  call: BackgroundCallRecord
  transcript?: ToolCall['result']
  persistedModel?: string
  onOpen: (origin: HTMLElement) => void
}): React.JSX.Element {
  const { tr } = useI18n()
  const display = backgroundCallDisplay(state, call, transcript)
  const title = backgroundCallTitle(call)
  return (
    <BackgroundCard
      title={title}
      ariaLabel={tr('chat.subagentTile.openTranscriptAria', { description: title })}
      onOpen={onOpen}
      data-background-call={call.toolUseId}
      data-background-generation={call.generation}
    >
      <div
        className={`mt-g1 pl-5 text-footnote ${display.status === 'failed' ? 'text-bad' : 'text-ink3'}`}
      >
        {isAgentTaskName(call.toolName ?? '') ? (
          <BackgroundModelLabel
            toolUseId={call.toolUseId}
            model={call.model}
            persistedModel={persistedModel}
          />
        ) : (
          call.toolName || tr('common.unknown')
        )}{' '}
        · {tr(DISPLAY_LABEL[display.status])}
      </div>
      <div className="mt-g1 pl-5 text-footnote text-ink3">
        {call.awaitingTask && `${tr('background.noTaskId')} · `}
        <span className="font-medium text-t7 group-hover/subagent:underline">
          {tr('chat.subagentTile.viewTranscript')}
        </span>
      </div>
    </BackgroundCard>
  )
}

function CanonicalBackgroundDetail({
  task,
  call,
  transcript,
  transcriptPolicy
}: {
  task?: BackgroundTaskRecord
  call?: BackgroundCallRecord
  transcript?: ToolCall['result']
  transcriptPolicy: import('../../../lib/agentPresentation').AgentTranscriptPresentation
}): React.JSX.Element {
  const { tr } = useI18n()
  return (
    <div
      className="flex min-h-0 flex-1 flex-col overflow-auto scroll-surface px-p5 py-p4"
      data-background-detail={task?.taskId}
      data-background-call-detail={call?.toolUseId}
    >
      {call ? (
        isAgentTaskName(call.toolName ?? '') ? (
          <InlineSubagentDetail
            toolRunId={call.toolUseId}
            transcriptPolicy={transcriptPolicy}
            framed={false}
          />
        ) : (
          <div data-background-tool-call={call.toolUseId}>
            <ToolCard
              call={backgroundCallToToolCall(call, transcript)}
              transcriptPolicy={{ ...transcriptPolicy, showTaskAgentLabel: false }}
              presentation="detail-body"
            />
          </div>
        )
      ) : (
        <p className="text-footnote text-ink3">{tr('background.noTaskId')}</p>
      )}
    </div>
  )
}
