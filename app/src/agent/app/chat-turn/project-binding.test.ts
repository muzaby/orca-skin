import { describe, expect, it } from 'vitest'
import { fakeDataPort } from '../context.testfixture'
import { bindStartingProject } from './project-binding'

// 데이터 호스트의 프로젝트 저장소 자리 — 경로 키(`cwdKey`)로 같은 프로젝트를 돌려준다. 실제 저장소(SQLite)가 같은
// 키를 같은 행으로 묶는지는 데이터 쪽 `ensure-path-project.test.ts` 가 본다.
interface Row {
  id: string
  name: string
  instructions: string
  cwd: string | null
  cwdKey: string | null
}
function fakeProjects(seed: Row[] = []): { rows: Row[]; data: ReturnType<typeof fakeDataPort> } {
  const rows = [...seed]
  const data = fakeDataPort({
    query: { getProject: (id: string) => rows.find((row) => row.id === id) } as never,
    write: {
      ensurePathProject: (row: Row) => {
        const existing = rows.find((candidate) => candidate.cwdKey === row.cwdKey)
        if (existing) return existing
        rows.push({ ...row })
        return row
      }
    } as never
  })
  return { rows, data }
}

describe('first session project binding against the data port', () => {
  it('reuses a normalized path, keeps same names at different paths and exposes cwd in DTO', async () => {
    const { rows, data } = fakeProjects()
    const first = await bindStartingProject(data, 'C:\\A\\Demo\\', null, 'C:\\Users\\me\\Desktop')
    const again = await bindStartingProject(data, 'c:/a/demo', null, 'C:\\Users\\me\\Desktop')
    const other = await bindStartingProject(data, 'C:\\B\\Demo', null, 'C:\\Users\\me\\Desktop')
    expect(first.created).toBe(true)
    expect(again).toEqual({ projectId: first.projectId, created: false })
    expect(other.created).toBe(true)
    expect(other.projectId).not.toBe(first.projectId)
    expect(rows.map((p) => p.name)).toEqual(['Demo', 'Demo'])
    expect(rows.find((p) => p.id === first.projectId)).toMatchObject({ cwd: 'C:\\A\\Demo' })
    // 사용자가 이름·지침을 고친 프로젝트는 다시 같은 경로로 열어도 그대로 쓴다.
    Object.assign(rows[0], { name: 'Custom', instructions: 'Keep instructions' })
    expect(await bindStartingProject(data, 'c:/a/demo', null, 'C:\\Desktop')).toEqual({
      projectId: first.projectId,
      created: false
    })
    expect(rows[0]).toMatchObject({ name: 'Custom', instructions: 'Keep instructions' })
  })
  it('keeps an explicit legacy project at its default and uses a new path after cwd selection', async () => {
    const { rows, data } = fakeProjects([
      {
        id: 'legacy',
        name: 'Old name',
        instructions: 'Original instructions',
        cwd: null,
        cwdKey: null
      }
    ])
    expect(await bindStartingProject(data, 'C:\\Desktop', 'legacy', 'C:\\Desktop')).toEqual({
      projectId: 'legacy',
      created: false
    })
    const changed = await bindStartingProject(data, 'C:\\Other', 'legacy', 'C:\\Desktop')
    expect(changed.projectId).not.toBe('legacy')
    expect(changed.created).toBe(true)
    expect(rows.find((p) => p.id === 'legacy')).toMatchObject({
      cwd: null,
      instructions: 'Original instructions'
    })
    expect(rows.find((p) => p.id === changed.projectId)).toMatchObject({
      cwd: 'C:\\Other',
      instructions: ''
    })
  })
  it('writes project membership separately from an isolated execution cwd and preserves it on reload', async () => {
    // 프로젝트는 격리 전 원본 경로로 묶이고, 격리된 실행 폴더는 세션 행에만 간다(그 저장은 데이터 쪽 시험).
    const { rows, data } = fakeProjects()
    const { projectId } = await bindStartingProject(data, 'C:\\Source\\Repo', null, 'C:\\Desktop')
    expect(rows.find((p) => p.id === projectId)?.cwd).toBe('C:\\Source\\Repo')
    expect(data.calls.filter((call) => call.op === 'ensurePathProject')).toHaveLength(1)
  })
})
