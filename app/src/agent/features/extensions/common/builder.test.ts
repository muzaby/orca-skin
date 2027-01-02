import { describe, expect, it } from 'vitest'
import { ExtensionBuilder, type ProjectContextStore } from './builder'
import type { Settings, SkillInfo } from '../../../../shared/ipc'
import type { RuntimeToolSource } from '../../../../data/adapters/common/runtime-tools'

function makeSettings(over: Partial<Settings> = {}): Settings {
  return { language: '한국어', accountInstructions: '', ...over } as Settings
}

// 데이터 호스트의 프로젝트 조회 자리 — 세션 → 프로젝트 이름·지침. 세션이 프로젝트에 묶이는 조회(SQL 조인)는
// 데이터 쪽 `src/data/infra/db/ensure-path-project.test.ts` 가 실제 저장소로 본다.
interface FakeStore extends ProjectContextStore {
  insertProject(row: { id: string; name: string; instructions: string; createdAt: number }): void
  insertSession(row: { id: string; projectId: string | null }): void
}
function seedDb(): FakeStore {
  const projects = new Map<string, { name: string; instructions: string }>()
  const sessions = new Map<string, string | null>()
  return {
    insertProject: (row) => {
      projects.set(row.id, { name: row.name, instructions: row.instructions })
    },
    insertSession: (row) => {
      sessions.set(row.id, row.projectId)
    },
    getProjectContextForSession: (sessionId) => {
      const projectId = sessions.get(sessionId)
      return (projectId && projects.get(projectId)) || null
    },
    getProject: (projectId) => projects.get(projectId) ?? null
  }
}

describe('ExtensionBuilder.systemPromptAppend', () => {
  it('resume 경로: 헤더(# orcinus-orca/# User/# Project) 뒤에 프로젝트 지침이 붙는다', async () => {
    const db = seedDb()
    db.insertProject({
      id: 'p1',
      name: '센서 QA',
      instructions: '항상 근거를 붙여라',
      createdAt: 1
    })
    db.insertSession({ id: 's1', projectId: 'p1' })

    const builder = new ExtensionBuilder(
      db,
      () => [],
      () => makeSettings({ accountInstructions: '간결하게' }),
      '1.0.0'
    )
    const { systemPromptAppend } = await builder.build('s1', null)

    expect(systemPromptAppend).toContain('# Orcinus orca')
    expect(systemPromptAppend).toContain('Orcinus orca version: 1.0.0')
    expect(systemPromptAppend).toContain('Preferred language: 한국어')
    expect(systemPromptAppend).toContain('Account instructions: 간결하게')
    expect(systemPromptAppend).toContain('Active project: 센서 QA')
    // 프로젝트 지침은 '# Project' 섹션 안에 'Project instructions:' 로 포맷화되어 편입.
    expect(systemPromptAppend).toContain('Project instructions:\n항상 근거를 붙여라')
    expect(systemPromptAppend!.indexOf('# Project')).toBeLessThan(
      systemPromptAppend!.indexOf('항상 근거를 붙여라')
    )
  })

  it('새 채팅 경로(projectId): 세션 없이 프로젝트명/지침을 조회한다', async () => {
    const db = seedDb()
    db.insertProject({ id: 'p2', name: 'Alpha', instructions: 'TDD 로 진행', createdAt: 1 })

    const builder = new ExtensionBuilder(
      db,
      () => [],
      () => makeSettings(),
      '2.0.0'
    )
    const { systemPromptAppend } = await builder.build(null, 'p2')

    expect(systemPromptAppend).toContain('Active project: Alpha')
    expect(systemPromptAppend).toContain('TDD 로 진행')
  })

  it('프로젝트 없는 세션: 헤더만(# Project 섹션·지침 없음)', async () => {
    const db = seedDb()
    db.insertSession({ id: 's2', projectId: null })

    const builder = new ExtensionBuilder(
      db,
      () => [],
      () => makeSettings(),
      '1.0.0'
    )
    const { systemPromptAppend } = await builder.build('s2', null)

    expect(systemPromptAppend).toContain('# Orcinus orca')
    expect(systemPromptAppend).toContain('Preferred language: 한국어')
    expect(systemPromptAppend).not.toContain('# Project')
  })
})

describe('ExtensionBuilder.systemPromptParts', () => {
  it('작업 종류와 프로젝트만 대화의 것이고 나머지는 모든 대화에 같다', async () => {
    const db = seedDb()
    db.insertProject({ id: 'p1', name: '센서 QA', instructions: '근거', createdAt: 1 })
    const settings = makeSettings({ accountInstructions: '간결하게' })
    const builder = new ExtensionBuilder(
      db,
      () => [],
      () => settings,
      '1.0.0'
    )
    const work = { agentInstructions: 'Work fixture' }
    const { systemPromptAppend, systemPromptParts } = await builder.build(null, 'p1', work)
    const headings = (text: string): string[] => text.match(/^# .+$/gm) ?? []
    expect(headings(systemPromptParts!.shared)).toEqual(['# Orcinus orca', '# Tools', '# User'])
    expect(systemPromptParts!.shared).toContain('Account instructions: 간결하게')
    expect(systemPromptParts!.session).toBe(
      '# Agent\nWork fixture\n\n# Project\nActive project: 센서 QA\nProject instructions:\n근거'
    )
    expect(headings(systemPromptAppend!)).toEqual([
      '# Orcinus orca',
      '# Agent',
      '# Tools',
      '# User',
      '# Project'
    ])
    const { systemPromptParts: plain } = await builder.build(null, null)
    expect(plain).toEqual({ shared: systemPromptParts!.shared, session: '' })
  })
})

describe('ExtensionBuilder.sharedInstructions', () => {
  it('대화를 보낼 때의 공통 지시문에 그 하네스의 지시문을 붙인 것이다', async () => {
    let settings = makeSettings({
      accountInstructions: '간결하게',
      harnesses: { claude: { instructions: 'C' }, opencode: { instructions: 'O' } } as never
    })
    const builder = new ExtensionBuilder(
      seedDb(),
      () => [],
      () => settings,
      '1.0.0'
    )
    const { systemPromptParts } = await builder.build(null, null, { agentInstructions: 'Work' })
    expect(builder.sharedInstructions('opencode')).toBe(`${systemPromptParts!.shared}\n\nO`)
    expect(builder.sharedInstructions('claude')).toBe(`${systemPromptParts!.shared}\n\nC`)
    settings = makeSettings()
    const plain = await builder.build(null, null)
    expect(builder.sharedInstructions('opencode')).toBe(plain.systemPromptParts!.shared)
  })
})

describe('ExtensionBuilder.runtimeTools', () => {
  it('adds only the profile header/key and preserves the exact tool snapshot, plugins and skills', async () => {
    const snapshot = { revision: 17, servers: new Map() }
    const skills: SkillInfo[] = []
    const builder = new ExtensionBuilder(
      seedDb(),
      () => skills,
      () => makeSettings(),
      '1',
      () => ['/plugins/existing'],
      { snapshot: () => snapshot }
    )
    const code = await builder.build(null, null)
    const work = await builder.build(null, null, {
      agentInstructions: 'Work fixture',
      agentProfileKey: 'work:1'
    })
    expect(work.agentProfileKey).toBe('work:1')
    expect(code).not.toHaveProperty('agentProfileKey')
    expect(work.runtimeTools).toBe(snapshot)
    expect(work.skills).toBe(skills)
    expect(work.pluginRoots).toEqual(code.pluginRoots)
    expect(work.systemPromptAppend?.replace('# Agent\nWork fixture\n\n', '')).toBe(
      code.systemPromptAppend
    )
  })
  it('build는 plugin·skill·지침을 보존하면서 배포용 MCP 데이터를 만들지 않는다', async () => {
    const skill: SkillInfo = {
      name: 'review',
      description: 'Review a result',
      sourceId: 'fixture',
      sourceLabel: 'Fixture',
      enabled: true,
      sourceKind: 'orcinus-orca',
      canToggle: true,
      canRemove: true,
      skillPath: '/skills/review/SKILL.md',
      skillDir: '/skills/review'
    }
    const builder = new ExtensionBuilder(
      seedDb(),
      () => [skill],
      () => makeSettings(),
      '1.0.0',
      () => ['/plugins/orcinus-orca', '/plugins/user']
    )
    const extensions = await builder.build(null, null)
    expect(extensions).not.toHaveProperty('mcp')
    expect(extensions.pluginRoots).toEqual(['/plugins/orcinus-orca', '/plugins/user'])
    expect(extensions.skills).toEqual([skill])
    expect(extensions).not.toHaveProperty('hooks')
    expect(extensions.systemPromptAppend).toContain('Orcinus orca version: 1.0.0')
  })

  it('forwards the injected empty registry snapshot with revision zero', async () => {
    const source: RuntimeToolSource = {
      snapshot: () => ({ revision: 0, servers: new Map() })
    }
    const builder = new ExtensionBuilder(
      seedDb(),
      () => [],
      () => makeSettings(),
      '1.0.0',
      undefined,
      source
    )

    expect((await builder.build(null, null)).runtimeTools).toEqual({
      revision: 0,
      servers: new Map()
    })
  })
})
