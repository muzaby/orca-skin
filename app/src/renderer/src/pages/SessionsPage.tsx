import { useNavigate } from 'react-router-dom'
import { agentUiPolicy } from '../features/chat/lib/agentPresentation'
import { useChatSession } from '../features/chat'
import { AllSessionsView, sessionsActions } from '../features/sessions'
import { useSessionActions } from './useSessionActions'

// 0335 D-016·ΔV2: "모든 대화" — the Nav's "더 보기" opens every stored conversation here.
export function SessionsPage(): React.JSX.Element {
  const navigate = useNavigate()
  const currentSessionId = useChatSession((s) => s.sessionId)
  const actions = useSessionActions({ redirectAfterActiveDelete: '/sessions' })
  return (
    <AllSessionsView
      agentAppearance={agentUiPolicy}
      currentSessionId={currentSessionId ?? null}
      onSelect={(id) => navigate(`/chat/${id}`)}
      onDelete={actions.onDeleteSession}
      onRename={actions.onRenameSession}
      onTogglePin={(id, pinned) => void sessionsActions.setPinned(id, pinned)}
    />
  )
}
