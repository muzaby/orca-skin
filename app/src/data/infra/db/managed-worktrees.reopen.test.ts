// AC12 · AC13 — VP-06 (nullable row → bind → reopen). 격리 작업 폴더 행이 세션에 묶이는 저장 쪽.
//
// `managed-worktrees.test.ts` 는 묶는 쿼리를 한 번 부른다. 여기서는 `HistoryWriter` 가 `session.updated` 를
// 영속할 때 실제로 부르는 지점(`insertSession` — 세션 행의 cwd 가 격리 폴더의 후손이면 그 행을 묶는다)과, 같은
// 파일을 새 핸들로 다시 열어도 묶임·executionCwd 가 남는지 본다. 에이전트 쪽 시험
// (`src/agent/app/chat-turn/worktree-bind.test.ts`)은 저장된 세션 메타에서 다음 턴의 cwd 가 나오는지 본다.
import type Database from 'better-sqlite3'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { openFileDatabase } from '../../../node/infra/db/file-database'
import { warmFileSqlite } from '../../../node/infra/db/warm-file-sqlite'
import { applyMigrations } from './migrate'
import { DbQueries } from './queries'

// 프로세스 최초의 파일 sqlite 생성 비용을 케이스 예산 밖에서 치른다 — 근거는 헬퍼 헤더.
beforeAll(warmFileSqlite)

const dirs: string[] = []
// 열어 둔 sqlite 핸들은 **지우기 전에** 전부 닫는다. Windows 는 열린 파일을 unlink 하지 못해
// `rm()` 이 EBUSY 로 죽는다. 연 자리에서 등록하고 여기서 한 번에 닫는다.
const handles: Database.Database[] = []
afterEach(async () => {
  for (const handle of handles.splice(0)) if (handle.open) handle.close()
  await Promise.all(dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })))
})

const MANAGED = '/managed/repoid/wtid'
const EXECUTION = `${MANAGED}/packages/web`
const SOURCE = '/repo/packages/web'

// 모든 핸들이 이 한 곳을 지난다. 매번 **새 핸들**이다 — 재시작 케이스는 닫힌 파일을 다시 여는 것이 계약이다.
function openHandle(file: string): Database.Database {
  const db = openFileDatabase(file)
  handles.push(db)
  return db
}

async function openDb(): Promise<{ file: string; db: Database.Database; q: DbQueries }> {
  const dir = await mkdtemp(join(tmpdir(), 'orcinus-orca-bind-'))
  dirs.push(dir)
  const file = join(dir, 'orcinus-orca.db')
  const db = openHandle(file)
  applyMigrations(db)
  const q = new DbQueries(db)
  q.insertManagedWorktree({
    id: 'w1',
    repoRoot: '/repo',
    sourceCwd: SOURCE,
    worktreeRoot: MANAGED,
    branch: 'work/x',
    baseOid: 'a'.repeat(40),
    createdAt: 1
  })
  return { file, db, q }
}

// `HistoryWriter` 의 `session.updated` 영속이 부르는 그 호출 — 세션 행을 cwd 와 함께 만든다.
function persistSession(q: DbQueries, cwd: string): void {
  q.insertSession({
    id: 's1',
    backend: 'claude',
    title: 'work',
    projectId: null,
    createdAt: 2,
    cwd,
    agentKind: 'code'
  })
}

describe('managed worktree bind on session persistence → reopen (AC12 · AC13)', () => {
  it('session.updated 영속이 unbound row 를 그 세션에 묶는다 — writer 층이 그 지점이다', async () => {
    const { q } = await openDb()
    expect(q.getManagedWorktreeBySession('s1')).toBeNull()

    persistSession(q, EXECUTION)

    expect(q.getManagedWorktreeBySession('s1')).toMatchObject({ id: 'w1', session_id: 's1' })
  })

  it('keeps the bound executionCwd and the worktree link after reopening the database file', async () => {
    const { file, db, q } = await openDb()
    persistSession(q, EXECUTION)
    db.close()

    // 앱 재시작 — 같은 파일을 새 핸들로 연다.
    const q2 = new DbQueries(openHandle(file))

    expect(q2.getSessionById('s1')?.cwd).toBe(EXECUTION)
    expect(q2.getManagedWorktreeBySession('s1')).toMatchObject({ worktree_root: MANAGED })
  })

  it('source cwd 로 시작한 세션은 어떤 row 에도 묶이지 않는다 — 조상만 묶는다', async () => {
    const { q } = await openDb()

    persistSession(q, SOURCE)

    expect(q.getManagedWorktreeBySession('s1')).toBeNull()
  })

  it('keeps the recovered source cwd and the cleared worktree link after reopening the file', async () => {
    // 작업 폴더가 사라져 폴백한 두 쓰기(세션 cwd → source, 행 삭제)가 같은 파일을 다시 열어도 그대로다.
    const { file, db, q } = await openDb()
    persistSession(q, EXECUTION)
    q.updateSessionCwd('s1', SOURCE, 99)
    q.deleteManagedWorktree('w1')
    db.close()

    const q2 = new DbQueries(openHandle(file))

    expect(q2.getSessionById('s1')?.cwd).toBe(SOURCE)
    expect(q2.getManagedWorktreeBySession('s1')).toBeNull()
  })
})
