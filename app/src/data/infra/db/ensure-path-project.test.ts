import Database from 'better-sqlite3'
import { randomUUID } from 'node:crypto'
import { afterEach, expect, it } from 'vitest'
import { projectPath } from '../../../node/infra/config/project-path'
import { toProject } from '../ipc/dto'
import { applyMigrations } from './migrate'
import { DbQueries } from './queries'

// 첫 세션이 프로젝트를 묶을 때 에이전트 호스트가 부르는 `ensurePathProject` 의 저장 쪽 — 에이전트 쪽 시험
// (`src/agent/app/chat-turn/project-binding.test.ts`)은 같은 연산에 가짜로 답한다.
const opened: Database.Database[] = []
afterEach(() => {
  for (const db of opened.splice(0)) db.close()
})
function setup(): DbQueries {
  const db = new Database(':memory:')
  opened.push(db)
  db.pragma('foreign_keys = ON')
  applyMigrations(db)
  return new DbQueries(db)
}
function bind(db: DbQueries, sourceCwd: string): { id: string; created: boolean } {
  const path = projectPath(sourceCwd)
  const candidate = randomUUID()
  const row = db.ensurePathProject({
    id: candidate,
    name: path.name,
    instructions: '',
    cwd: path.cwd,
    cwdKey: path.key,
    createdAt: 1
  })
  return { id: row.id, created: row.id === candidate }
}

it('ensures one project per normalized path key and keeps user edits across re-entry', () => {
  const db = setup()
  const first = bind(db, 'C:\\A\\Demo\\')
  const again = bind(db, 'c:/a/demo')
  const other = bind(db, 'C:\\B\\Demo')
  expect(first.created).toBe(true)
  expect(again).toEqual({ id: first.id, created: false })
  expect(other.created).toBe(true)
  expect(other.id).not.toBe(first.id)
  expect(db.listProjects().map((p) => p.name)).toEqual(['Demo', 'Demo'])
  expect(toProject(db.getProject(first.id)!)).toMatchObject({ cwd: 'C:\\A\\Demo' })
  db.updateProject(first.id, { name: 'Custom', instructions: 'Keep instructions' }, 10)
  expect(bind(db, 'c:/a/demo')).toEqual({ id: first.id, created: false })
  expect(db.getProject(first.id)).toMatchObject({
    name: 'Custom',
    instructions: 'Keep instructions'
  })
})

it('stores a new path project beside a legacy project without touching it', () => {
  const db = setup()
  db.insertProject({
    id: 'legacy',
    name: 'Old name',
    instructions: 'Original instructions',
    createdAt: 1
  })
  const changed = bind(db, 'C:\\Other')
  expect(changed.created).toBe(true)
  expect(db.getProject('legacy')).toMatchObject({
    cwd: null,
    instructions: 'Original instructions'
  })
  expect(db.getProject(changed.id)).toMatchObject({ cwd: 'C:\\Other', instructions: '' })
})

it('stores session membership apart from an isolated execution cwd and keeps it on reload', () => {
  const db = setup()
  const { id: projectId } = bind(db, 'C:\\Source\\Repo')
  db.insertSession({
    id: 's1',
    backend: 'claude',
    projectId,
    title: 'Work',
    createdAt: 1,
    cwd: 'C:\\isolated\\w1',
    agentKind: 'code'
  })
  expect(db.getSessionById('s1')).toMatchObject({
    project_id: projectId,
    cwd: 'C:\\isolated\\w1'
  })
  expect(db.listSessionsByProject(projectId).map((s) => s.id)).toEqual(['s1'])
  expect(db.getProject(projectId)?.cwd).toBe('C:\\Source\\Repo')
})

it('resolves a session project name and instructions through its membership', () => {
  // 에이전트 호스트의 지침 조립(`ExtensionBuilder`)이 매 턴 요청하는 조회 — 에이전트 쪽 `builder.test.ts` 는 가짜로 답한다.
  const db = setup()
  db.insertProject({ id: 'p1', name: '센서 QA', instructions: '항상 근거를 붙여라', createdAt: 1 })
  db.insertSession({ id: 's1', backend: 'claude', title: null, projectId: 'p1', createdAt: 1 })
  db.insertSession({ id: 's2', backend: 'claude', title: null, projectId: null, createdAt: 1 })
  expect(db.getProjectContextForSession('s1')).toEqual({
    name: '센서 QA',
    instructions: '항상 근거를 붙여라'
  })
  expect(db.getProjectContextForSession('s2')).toBeNull()
  expect(db.getProjectContextForSession('missing')).toBeNull()
  expect(db.getProject('p1')).toMatchObject({ name: '센서 QA', instructions: '항상 근거를 붙여라' })
})
