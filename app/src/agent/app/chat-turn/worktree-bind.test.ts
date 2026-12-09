// AC12 · AC13 — VP-08 (양성 resume). 격리 작업 폴더에서 시작한 세션을 다시 열 때 다음 턴의 cwd.
//
// 세션 행이 격리 폴더에 묶이는 저장(`insertSession` 의 묶기 · 같은 파일을 다시 열기)은 데이터 호스트 몫이라 데이터 쪽
// `src/data/infra/db/managed-worktrees.reopen.test.ts` 가 실제 SQLite 로 본다. 여기서는 데이터 호스트가 저장된
// 세션 메타를 돌려준다고 두고(가짜 포트), 에이전트가 그 값으로 다음 턴의 cwd 를 정하는지 본다.
//
// **컴포지션 루트에 둔다** — resume 은 `app/chat-turn` 이다.
import { describe, expect, it } from 'vitest'
import { fakeDataPort } from '../context.testfixture'
import { resolveTurnCwd } from './turn-context'

const MANAGED = '/managed/repoid/wtid'
const EXECUTION = `${MANAGED}/packages/web`

describe('stored managed worktree binding → resume (AC12 · AC13)', () => {
  it('재시작해도 같은 executionCwd 로 resume 한다 — 저장된 값이 다음 턴의 cwd 다', async () => {
    // 데이터 호스트가 다시 열린 파일에서 읽어 돌려주는 세션 메타와 묶인 작업 폴더.
    const data = fakeDataPort({
      query: {
        getSessionById: (id: string) => (id === 's1' ? { id, cwd: EXECUTION } : undefined),
        getManagedWorktreeBySession: (id: string) =>
          id === 's1' ? { id: 'w1', session_id: 's1', worktree_root: MANAGED } : null
      } as never
    })
    const meta = await data.query.getSessionById('s1')

    expect(meta?.cwd).toBe(EXECUTION)
    expect(await data.query.getManagedWorktreeBySession('s1')).toMatchObject({
      worktree_root: MANAGED
    })
    // resume 턴의 cwd 는 payload 가 아니라 저장된 세션 메타에서 나온다.
    expect(
      resolveTurnCwd(
        { sessionId: 's1', projectId: null, cwd: '/repo/packages/web' },
        meta as never,
        () => '/fallback'
      )
    ).toBe(EXECUTION)
  })
})
