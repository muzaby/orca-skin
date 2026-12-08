// AC1 · AC2 · VP-09 — renderer payload → main schema → worktree service → git 까지 **한 경로**로 잇는다.
//
// 조각별 테스트는 이미 있다(`protocol.worktree.test.ts` 스키마 · `runner.test.ts` execFile 인자 ·
// `service.test.ts` 생성). 조각이 각각 맞아도 **그 사이를 실제로 흐르는지**는 별개 축이고,
// 이 경로가 끊기면 renderer 가 보낸 값이 조용히 기본값으로 대체된다.
//
// EP-04 음성 축(feature 는 git 명령을 직접 만들지 않는다)은 네 주체의 features 를 가로지르는
// 스윕이라 이 파일 밖 `scripts/policy/worktree-ipc-sweep.test.ts` 가 갖는다(0341).

import { mkdtemp, realpath } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createRepo, execGit as exec, removeTempRoots } from '../../infra/git/temp-repo.testfixture'
import { SendChatMessageSchema } from '../../../node/shared/protocol'
import type { DbQueries } from '../../../data/infra/db'
import { isWithinDir } from '../../../node/infra/config/paths'
import { listWorktrees } from '../../infra/git/worktree'
import { WorktreeService } from './service'
import { scaledBudget } from '../../../../scripts/test-time.mjs'

// **파일 예산 117s** — 최악 케이스(AC1 · AC2)는 실제 git 을 직렬로 13회 띄운다(저장소 준비 5 +
// `prepare()` 6 + `worktree list` 1 + `rev-parse` 1). self-hosted windows 러너의 실측 spawn 은
// 약 6s 로 레포 기준(약 2s)의 3배라, 상한을 13 × 6s × 1.5(여유) = 117s 로 잡는다.
// 글로벌 20s(`vitest.config.ts`)는 그대로 두고 **이 파일만** 넓힌다 — 전역을 올리면 git 을
// 쓰지 않는 3천여 케이스의 멈춤 보고까지 함께 늦어진다. 훅도 같은 값이다: 예산이 끊긴
// 케이스는 git 핸들을 연 채 죽고, 남은 고아가 정리 `rm` 을 EBUSY 로 밀어 케이스 하나의
// 실패가 스위트 전체로 번진다.
vi.setConfig(scaledBudget({ testTimeout: 117_000, hookTimeout: 117_000 }))

const roots: string[] = []
// 정리는 `removeTempRoots` 하나로 모은다 — `rm` 을 직접 부르면 끊긴 케이스가 남긴 고아 git
// 자식을 그대로 밟아 EBUSY/EPERM 이 난다(픽스처 주석 참고).
afterEach(() => removeTempRoots(roots.splice(0)))

describe('renderer payload → schema → service → git (AC1 · AC2 · VP-09)', () => {
  it('renderer 가 보낸 격리 요청이 실제 worktree 와 branch 로 도착한다', async () => {
    const { root: repo } = await createRepo(roots, {
      commits: [{ message: 'init' }]
    })
    const managed = await mkdtemp(join(tmpdir(), 'orcinus-orca-ipc-managed-'))
    roots.push(managed)

    // renderer 가 실제로 보내는 형상 그대로 신뢰 경계를 건넌다.
    const parsed = SendChatMessageSchema.safeParse({
      sessionId: null,
      projectId: null,
      text: 'fix auth redirect',
      cwd: repo,
      worktreeIsolation: true,
      attachmentViews: []
    })
    expect(parsed.success).toBe(true)
    if (!parsed.success) return

    const rows: Array<{ branch: string; worktreeRoot: string; baseOid: string }> = []
    const db = {
      insertManagedWorktree: (row: { branch: string; worktreeRoot: string; baseOid: string }) =>
        rows.push(row)
    } as unknown as DbQueries

    const result = await new WorktreeService(db, managed).prepare({
      sourceCwd: parsed.data.cwd!,
      firstPrompt: parsed.data.text
    })

    expect(result.kind).toBe('managed')
    // git 이 실제로 그 branch 를 그 경로에 만들었는지 — 서비스 반환값이 아니라 git 에게 묻는다.
    const listed = await listWorktrees(repo)
    // **경로는 문자열로 비교하지 않는다.** Windows 에서 git 은 `C:/…`, Node 는 `C:\…` 로 같은
    // 경로를 적고 temp 루트가 junction 일 수도 있다(r2·r3 가 같은 축에서 열렸다). 두 값을
    // realpath 로 접은 뒤 양방향 containment 로 **동일성**을 본다 — `service.test.ts` 와 같은 형태다.
    const recorded = await realpath(rows[0].worktreeRoot)
    const entry = (
      await Promise.all(
        (listed ?? []).map(async (e) => ({ ...e, canonical: await realpath(e.path) }))
      )
    ).find((e) => isWithinDir(e.canonical, recorded) && isWithinDir(recorded, e.canonical))
    expect(entry, 'git 목록에 managed worktree 가 없다').toBeDefined()
    expect(entry?.branch).toBe(rows[0].branch)
    expect(rows[0].branch.startsWith('work/')).toBe(true)
    const head = (await exec('git', ['-C', repo, 'rev-parse', 'HEAD'])).stdout.trim()
    expect(rows[0].baseOid).toBe(head)
  })

  it('스키마가 막는 조합은 service 에 도달하지 않는다 (AC7)', () => {
    const base = {
      projectId: null,
      text: 'work',
      cwd: '/repo',
      worktreeIsolation: true,
      attachmentViews: []
    }
    expect(SendChatMessageSchema.safeParse({ ...base, sessionId: 's1' }).success).toBe(false)
    expect(
      SendChatMessageSchema.safeParse({ ...base, sessionId: null, forkFrom: 's1' }).success
    ).toBe(false)
    expect(
      SendChatMessageSchema.safeParse({ ...base, sessionId: null, handoffFrom: 's1' }).success
    ).toBe(false)
    expect(SendChatMessageSchema.safeParse({ ...base, sessionId: null }).success).toBe(true)
  })
})
