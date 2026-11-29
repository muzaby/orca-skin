import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { agentUiPolicy } from '../features/chat/lib/agentPresentation'
import { useChatSession } from '../features/chat'
import { AllSessionsView, sessionsActions, splitNavProjects } from '../features/sessions'
import { useProjectsState } from '../features/projects'
import { useSessionActions } from './useSessionActions'

// 0335 D-016·D-017: "모든 대화" — the Nav's "더 보기" opens this page (central content area).
export function SessionsPage(): React.JSX.Element {
  const navigate = useNavigate()
  const projects = useProjectsState((s) => s.list)
  const pinnedProjectIds = useMemo(
    () => new Set(splitNavProjects(projects).pinned.map((p) => p.id)),
    [projects]
  )
  const currentSessionId = useChatSession((s) => s.sessionId)
  const actions = useSessionActions({ redirectAfterActiveDelete: '/sessions' })
  return (
    <AllSessionsView
      agentAppearance={agentUiPolicy}
      pinnedProjectIds={pinnedProjectIds}
      currentSessionId={currentSessionId ?? null}
      onSelect={(id) => navigate(`/chat/${id}`)}
      onDelete={actions.onDeleteSession}
      onRename={actions.onRenameSession}
      onTogglePin={(id, pinned) => void sessionsActions.setPinned(id, pinned)}
    />
  )
}
