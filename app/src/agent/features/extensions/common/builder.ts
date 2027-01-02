// ExtensionBuilder — DB 지침 · 스킬 메타 · plugin 경로 · runtime tool snapshot을 읽어 백엔드
// 중립 TurnExtensions 로 조립한다. MCP 설정은 별도 plugin 배포 경로가 소유한다.
// 어댑터/백엔드를 전혀 모른다. router 에 흩어져 있던 지침 조회를 이리로 이주해
// "이 확장 리소스는 어디서 조립하지?"를 단일 위치로 모은다 (설계검토 §9 1단계).
//
// systemPromptAppend = 구조화 헤더(# orcinus-orca/# User/# Project). 프로젝트 name·지침은 '# Project'
// 섹션 안에 함께 포맷화된다(라운드 2). 세션마다·매 턴 가변이라 여기서 매 턴 조회·재조립한다. 헤더는
// buildSystemHeader(순수)가 조립한다. (정적 정책 append 체인 prompts/ 는 handoff 0062 에서 제거.)
//

import type { Backend, Settings, SkillInfo } from '../../../../shared/ipc'
import type { TurnExtensions } from '../../../adapters/common/turn'
import type { RuntimeToolSource } from '../../../../data/adapters/common/runtime-tools'
import { joinSections, systemHeaderSections, withHarnessInstructions } from './system-header'

export interface ExtensionProfile {
  agentInstructions?: string
  agentProfileKey?: string
  pluginRoots?: readonly string[]
}

// 턴마다 읽는 프로젝트 이름·지침 — 실행 쪽에서는 데이터 호스트 요청이다(0324 EP-16).
type ProjectContext = { name: string; instructions: string }
export interface ProjectContextStore {
  getProjectContextForSession(
    sessionId: string
  ): ProjectContext | null | Promise<ProjectContext | null>
  getProject(projectId: string): ProjectContext | null | Promise<ProjectContext | null>
}

export class ExtensionBuilder {
  constructor(
    private readonly db: ProjectContextStore,
    private readonly skills: () => SkillInfo[],
    private readonly settings: () => Settings,
    private readonly ooVersion: string,
    private readonly pluginRoots?: () => string[],
    private readonly runtimeTools?: RuntimeToolSource,
    private readonly managedMcp?: import('../../../../node/adapters/common/managed-mcp').ManagedMcpSource
  ) {}

  /**
   * 모든 대화에 같은 지시문. 대화를 보낼 때의 `systemPromptParts.shared`(하네스 지시문까지 붙인 것)와 같다.
   * 입력란의 목록이나 제목처럼 대화가 아닌 일도 같은 값을 넘겨야 대화와 서버 하나를 함께 쓴다.
   */
  sharedInstructions(harnessId: Backend): string {
    const { language, accountInstructions, harnesses } = this.settings()
    const sections = systemHeaderSections({
      ooVersion: this.ooVersion,
      language,
      accountInstructions
    })
    return withHarnessInstructions(
      joinSections(sections.filter(({ shared }) => shared)),
      harnesses?.[harnessId]?.instructions
    )
  }

  // sessionId 가 있으면 resume 경로(세션→프로젝트 조회), 없으면 새 채팅(projectId 직접 조회).
  // 새 채팅이면 projectId 를, resume 면 null 을 넘긴다.
  async build(
    sessionId: string | null,
    projectId: string | null,
    profile?: ExtensionProfile
  ): Promise<TurnExtensions> {
    // 프로젝트 name+instructions는 매 턴 재조회한다. SDK 시스템 지침 적용은 채널 spawn 시점이며
    // warm 채널에 즉시 갱신하는 계약은 아니다. resume은 세션 바인딩, 새 채팅은 projectId를 쓴다.
    let projectName: string | undefined
    let instructions: string | undefined
    if (sessionId) {
      const ctx = await this.db.getProjectContextForSession(sessionId)
      if (ctx) {
        if (ctx.name.trim() !== '') projectName = ctx.name
        if (ctx.instructions.trim() !== '') instructions = ctx.instructions
      }
    } else if (projectId) {
      const p = await this.db.getProject(projectId)
      if (p) {
        if (p.name.trim() !== '') projectName = p.name
        if (p.instructions.trim() !== '') instructions = p.instructions
      }
    }

    // 구조화 헤더(사용자 정보 + 실행환경 구성) 조립. 매 턴 최신 settings 를 읽는다. 프로젝트 지침은
    // 헤더의 '# Project' 섹션 안에 name 과 함께 포맷화되어 편입된다(라운드 2). 헤더는 '# Orcinus orca' 상시라
    // 빈 문자열이 될 수 없으므로 append = 헤더 단일 문자열이다.
    const s = this.settings()
    const sections = systemHeaderSections({
      ooVersion: this.ooVersion,
      agentInstructions: profile?.agentInstructions,
      language: s.language,
      accountInstructions: s.accountInstructions,
      projectName,
      projectInstructions: instructions
    })

    // 후보 경로만 나열한다 — 존재/매니페스트 검증은 어댑터(adaptPlugins)가 root 별로 수행(0117).
    const pluginRoots = [...(this.pluginRoots?.() ?? []), ...(profile?.pluginRoots ?? [])]

    return {
      ...(profile?.agentProfileKey ? { agentProfileKey: profile.agentProfileKey } : {}),
      ...(this.runtimeTools ? { runtimeTools: this.runtimeTools.snapshot() } : {}),
      ...(this.managedMcp ? { managedMcp: this.managedMcp.snapshot() } : {}),
      ...(pluginRoots.length > 0 ? { pluginRoots } : {}),
      // 가시화 메타 (어댑트는 어댑터의 항상-on skills 경로가 구동).
      skills: this.skills(),
      systemPromptAppend: joinSections(sections),
      systemPromptParts: {
        shared: joinSections(sections.filter(({ shared }) => shared)),
        session: joinSections(sections.filter(({ shared }) => !shared))
      }
    }
  }
}
