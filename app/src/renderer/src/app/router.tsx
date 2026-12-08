import { Navigate, Route, Routes } from 'react-router-dom'
import { ChatPage } from '../pages/ChatPage'
import { NewChatLandingPage } from '../pages/NewChatLandingPage'
import { ProjectsPage } from '../pages/ProjectsPage'
import { SchedulesPage } from '../pages/SchedulesPage'
import { ProjectLandingPage } from '../pages/ProjectLandingPage'
import { AgentPage } from '../pages/AgentPage'
import { CapturesPage } from '../pages/CapturesPage'
import { SessionsPage } from '../pages/SessionsPage'
import { ArtifactsPage } from '../pages/ArtifactsPage'
import { PluginsPage } from '../pages/PluginsPage'
import type { ArtifactsViewProps } from '../features/artifacts'
import { BootRedirector } from './BootRedirector'

// path 라우팅의 진실의 출처. 화면 ID → element 매핑.
// - `/`         : BootRedirector — lastSessionId 가 있으면 /chat/<id>, 없으면 /new 로 replace
// - `/new`      : 빈 새 대화 (ChatPage, sessionId 없음)
// - `/chat`     : /new 로 redirect (trailing slash 도 react-router 가 정규화)
// - `/chat/:sessionId` : ChatPage (useParams 로 sessionId 획득 → useChatRouteSync 가 로드)
// - `/projects` : 프로젝트 목록
// - `/projects/:projectId` : ProjectLandingPage
// - `/scheduled` : 예약 작업 목록
// - 그 외       : `/new` 로 fallback
export function AppRouter({
  artifactCatalog,
  onDeleteProject
}: {
  artifactCatalog: ArtifactsViewProps
  onDeleteProject: (projectId: string) => void
}): React.JSX.Element {
  return (
    <Routes>
      <Route path="/" element={<BootRedirector />} />
      <Route path="/new" element={<NewChatLandingPage />} />
      {/* 세션 생성 전 실패한 새 대화 초안(0337 D-007). */}
      <Route path="/new/:draftKey" element={<NewChatLandingPage />} />
      <Route path="/chat" element={<Navigate to="/new" replace />} />
      <Route path="/chat/:sessionId" element={<ChatPage />} />
      <Route path="/projects" element={<ProjectsPage />} />
      <Route path="/scheduled" element={<SchedulesPage />} />
      <Route path="/artifacts" element={<ArtifactsPage {...artifactCatalog} />} />
      <Route path="/plugins" element={<PluginsPage />} />
      <Route
        path="/projects/:projectId"
        element={<ProjectLandingPage onDeleteProject={onDeleteProject} />}
      />
      <Route path="/agent" element={<AgentPage />} />
      <Route path="/captures" element={<CapturesPage />} />
      <Route path="/sessions" element={<SessionsPage />} />
      <Route path="*" element={<Navigate to="/new" replace />} />
    </Routes>
  )
}
