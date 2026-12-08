// AC12 · AC15 · AC16 · WP-07 · WP-17 — worktree 소실 폴백의 **두 쓰기**(세션 cwd 를 source 로 · 작업 폴더 행 지우기).
//
// `prepare-worktree.test.ts` 는 그 위의 배선(갈래 선택·통지·respawn 전달)을 fake 로 잠근다. 여기서는 판정 자체와
// 그 쓰기 요청을 본다 — 폴백이 메모리에서만 일어나면 다음 턴이 같은 죽은 경로를 다시 읽는다. 쓰기가 실제 SQLite 에
// 남아 다시 열어도 그대로인지는 데이터 쪽 `src/data/infra/db/managed-worktrees.reopen.test.ts` 가 본다.
//
// **컴포지션 루트에 둔다** — 폴백은 `features/worktrees`, resume 해석은 `app/chat-turn` 이라 이 계약은 두 레이어의
// 합성이다. feature 안에 두면 `boundaries/dependencies` 가 막는다(`worktree-bind.test.ts` 와 같은 이유).

import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { resolveTurnCwd } from './turn-context'
import { WorktreeService, type WorktreeStore } from '../../features/worktrees/service'

const dirs: string[] = []
afterEach(async () => {
  await Promise.all(dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })))
})

type ManagedRow = NonNullable<Awaited<ReturnType<WorktreeStore['getManagedWorktreeBySession']>>>

// 데이터 호스트의 작업 폴더 저장소 자리 — 세션 cwd 와 작업 폴더 행 하나를 메모리에 두고 쓰기 요청을 기록한다.
function fakeStore(
  row: ManagedRow,
  cwd: string
): {
  store: WorktreeStore
  writes: string[]
  session: { cwd: string }
  rows: ManagedRow[]
} {
  const session = { cwd }
  const rows = [row]
  const writes: string[] = []
  return {
    session,
    rows,
    writes,
    store: {
      insertManagedWorktree: () => {
        writes.push('insert')
      },
      getManagedWorktreeBySession: (sessionId) => (sessionId === 's1' ? (rows[0] ?? null) : null),
      updateSessionCwd: (_sessionId, next) => {
        writes.push(`cwd:${next}`)
        session.cwd = next
      },
      deleteManagedWorktree: (id) => {
        writes.push(`delete:${id}`)
        rows.splice(0, rows.length, ...rows.filter((candidate) => candidate.id !== id))
      }
    }
  }
}

async function fixture(): Promise<
  ReturnType<typeof fakeStore> & { source: string; worktreeRoot: string }
> {
  const dir = await mkdtemp(join(tmpdir(), 'orcinus-orca-recover-'))
  dirs.push(dir)
  // source 는 **실재하는** 디렉토리여야 한다 — 폴백은 되돌릴 곳이 있을 때만 성립한다.
  const source = dir
  const worktreeRoot = join(dir, 'gone', 'work-x')
  const fake = fakeStore(
    {
      id: 'w1',
      session_id: 's1',
      repo_root: source,
      source_cwd: source,
      worktree_root: worktreeRoot,
      branch: 'work/x',
      base_oid: 'a'.repeat(40),
      created_at: 1
    } as ManagedRow,
    worktreeRoot
  )
  return { ...fake, source, worktreeRoot }
}

describe('worktree 소실 폴백 (AC12 · AC15 · AC16)', () => {
  it('경로가 사라지면 session.cwd 를 source 로 옮기고 metadata 를 지운다 (AC15)', async () => {
    const { store, session, rows, source, worktreeRoot } = await fixture()
    const service = new WorktreeService(store, '/unused')

    const result = await service.recoverMissingWorktree({
      sessionId: 's1',
      executionCwd: worktreeRoot,
      now: 99
    })

    expect(result).toEqual({
      kind: 'recovered',
      executionCwd: source,
      lostWorktreeRoot: worktreeRoot
    })
    expect(session.cwd).toBe(source)
    // metadata 를 남기면 다음 턴이 이미 없는 worktree 를 다시 폴백 대상으로 본다.
    expect(await store.getManagedWorktreeBySession('s1')).toBeNull()
    expect(rows).toEqual([])
  })

  it('재시작해도 source cwd 로 resume 한다 — 폴백이 1회성이 아니다 (AC16)', async () => {
    const { store, session, source, worktreeRoot } = await fixture()
    await new WorktreeService(store, '/unused').recoverMissingWorktree({
      sessionId: 's1',
      executionCwd: worktreeRoot
    })

    // 다음 턴은 저장된 세션 메타(폴백이 쓴 cwd)에서 cwd 를 읽는다.
    expect(
      resolveTurnCwd(
        { sessionId: 's1', projectId: null },
        { cwd: session.cwd } as never,
        () => '/fallback'
      )
    ).toBe(source)
  })

  it('경로가 살아 있으면 아무것도 쓰지 않는다 — 정상 resume 이 폴백으로 오염되지 않는다 (AC19)', async () => {
    const { store, writes, source } = await fixture()

    const result = await new WorktreeService(store, '/unused').recoverMissingWorktree({
      sessionId: 's1',
      executionCwd: source
    })

    expect(result).toEqual({ kind: 'none' })
    expect(writes).toEqual([])
    expect((await store.getManagedWorktreeBySession('s1'))?.id).toBe('w1')
  })

  it('원본마저 없으면 unrecoverable 이고 DB 를 건드리지 않는다', async () => {
    const { store, session, rows, writes, worktreeRoot } = await fixture()
    // source 를 지운 상태를 만든다 — row 의 source_cwd 를 존재하지 않는 경로로 바꾼다.
    rows[0] = { ...rows[0], source_cwd: join(worktreeRoot, 'nowhere') }

    const result = await new WorktreeService(store, '/unused').recoverMissingWorktree({
      sessionId: 's1',
      executionCwd: worktreeRoot
    })

    expect(result.kind).toBe('unrecoverable')
    expect(writes).toEqual([])
    expect((await store.getManagedWorktreeBySession('s1'))?.id).toBe('w1')
    expect(session.cwd).toBe(worktreeRoot)
  })
})
