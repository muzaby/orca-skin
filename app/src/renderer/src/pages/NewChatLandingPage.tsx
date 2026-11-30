import { useProjectsState } from '../features/projects'
import { useLocation, useNavigate } from 'react-router-dom'
import { ChatTile, Landing, useChatSession } from '../features/chat'
import { useBackendCapabilities, useBackendLabel } from '../features/backend'
import { useUsageForTelemetryProvider } from '../features/chat'
import { useOpenSettings, providerTabId } from '../features/settings'

// `/new` 라우트의 랜딩 페이지.
// - 빈 대화: 하네스별 랜딩. 입력 인스턴스는 유지하고 외형·컨텍스트 위치만 전환한다.
// - 메시지가 한 번이라도 추가되면 (= 사용자가 첫 메시지를 송신한 직후): 일반
//   ChatTile 레이아웃으로 자연 전환. init 이벤트로 `sessionId` 가 발급되는 즉시
//   `useChatRouteSync` Direction 2 가 URL 을 `/chat/<id>` 로 replace 하여 ChatPage
//   가 인계받는다.
export function NewChatLandingPage(): React.JSX.Element {
  // 첫 send 의 낙관 커밋(0068)이 messages 를 즉시 채워 같은 렌더 사이클에 ChatTile 로
  // 전환된다. !inflight 는 이중 방어 — 어떤 경로로든 턴이 시작되면 랜딩에 갇히지 않는다.
  // 한 번이라도 보낸 초안(sendCount > 0)은 첫 전송이 세션 전에 실패해 말풍선이 지워져도
  // 대화 화면에 남아 오류 배너를 보인다(0337 D-005).
  const isEmpty = useChatSession(
    (s) => s.messages.length === 0 && !s.loadingSession && !s.inflight && s.sendCount === 0
  )
  const backend = useChatSession((s) => s.backend)
  const projects = useProjectsState((s) => s.list)
  const projectsLoading = useProjectsState((s) => s.loading)
  const projectId = useChatSession((s) => s.pendingProjectId ?? s.projectId)
  const projectPath = useProjectsState(
    (s) => s.list.find((project) => project.id === projectId)?.cwd ?? null
  )
  const projectName = useProjectsState(
    (s) => s.list.find((project) => project.id === projectId)?.name ?? null
  )
  const backendLabel = useBackendLabel()
  const capabilities = useBackendCapabilities()
  // 능력 서술자가 로드됐는데 sessionAbort 가 아니면 중단 게이팅(미로드면 현행 동작 유지).
  const canAbort = capabilities ? capabilities.cancellation.sessionAbort === true : true
  // 도넛 사용량 한도 — **마지막 telemetry 시점의 provider** 기준(0186). 모델을 바꿔도 새 턴이
  // 끝나기 전에는 숫자가 바뀌지 않는다.
  const usageLimits = useUsageForTelemetryProvider()
  const openSettings = useOpenSettings()
  const navigate = useNavigate()
  // '+' 메뉴 '플러그인 관리' → 플러그인 페이지(첫 탭 = 플러그인, 0259 D-003).
  const onManagePlugins = (): void => void navigate('/plugins')
  const onOpenUsageSettings = (key?: string): void =>
    openSettings(key ? providerTabId(key) : 'usage')
  // Skills 페이지의 "채팅에서 사용해보기" 가 nav state 로 전달한 컴포저 프리필(`/<스킬명> `).
  const location = useLocation()
  const composerDraft =
    typeof (location.state as { composerDraft?: unknown } | null)?.composerDraft === 'string'
      ? (location.state as { composerDraft: string }).composerDraft
      : undefined

  if (isEmpty) {
    return (
      <Landing
        backend={backend}
        composerProps={{
          landingProjects: { items: projects, loading: projectsLoading },
          backendLabel,
          canAbort,
          usageLimits,
          onOpenUsageSettings,
          onManagePlugins,
          initialDraft: composerDraft
        }}
      />
    )
  }
  return (
    <ChatTile
      projectName={projectName}
      projectPath={projectPath}
      backendLabel={backendLabel}
      canAbort={canAbort}
      usageLimits={usageLimits}
      onOpenUsageSettings={onOpenUsageSettings}
      onManagePlugins={onManagePlugins}
      initialDraft={composerDraft}
    />
  )
}
