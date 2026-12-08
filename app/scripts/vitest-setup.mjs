// vitest setupFiles (0294) — 테스트 파일마다 실행된다.
//
// ① 호스트 격리: 임시 루트를 만들어 HOME·USERPROFILE·XDG·(win32)ProgramData·git 설정을 그 아래로
//    바꾸고 하네스·git 변수를 지운다. 전역 git 설정은 고정 내용(`HERMETIC_GIT_CONFIG`, 0298)이다. 자식 프로세스는 process.env 를 상속하므로 함께 격리된다.
// ② `vi.waitFor` 배율: 무옵션 기본 `BASE_WAIT_FOR_MS × 배율`, 명시 timeout 도 × 배율.
//    가짜 타이머 의미는 그대로다(vitest 는 poll 마다 interval 만큼만 시계를 민다).
// ③ 파일 종료 시 루트 정리 — 실패는 삼킨다. 남는 것은 OS 임시 폴더뿐이고 실제 홈은 쓰이지 않았다.
// ⑤ 실행 중 소스 읽기 가드 (0341): 시험이 다른 실행 주체의 소스를 fs 로 읽으면 그 읽기를 막고 기록해, 시험 코드가
//    오류를 삼켜도 그 시험(수집·훅 안이면 파일)이 red 다. unit·io 두 프로젝트 모두 이 setup 을 쓴다.

import fs, { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { syncBuiltinESMExports } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, afterEach, beforeEach, expect, vi } from 'vitest'
import { drainGuardViolations, installSourceReadGuard } from './test-pools.mjs'
import { HERMETIC_GIT_CONFIG, hermeticDirectories, hermeticTestEnv } from './test-host.mjs'
import { scaledWaitForOptions } from './test-time.mjs'
import { judgeSourceRead } from './ui-thread-rules.mjs'

const HOST = Symbol.for('orcinus-orca.test.host')
const WAIT_FOR_SCALED = Symbol.for('orcinus-orca.test.waitFor.scaled')

const previous = globalThis[HOST]
const originalHome = previous?.originalHome ?? process.env.HOME ?? process.env.USERPROFILE ?? ''
// 실경로로 고정한다 — Windows 러너의 tmpdir() 는 8.3 짧은 이름(`RUNNER~1`)이라, 그대로 홈으로 쓰면
// realpath(긴 이름)로 비교하는 production 경로 검사(첨부 홈 하위 판정)가 갈린다. 실제 USERPROFILE 은 긴 이름이다.
const root = realpathSync.native(mkdtempSync(join(tmpdir(), 'orcinus-orca-test-host-')))
const { set, remove } = hermeticTestEnv({ env: process.env, root, platform: process.platform })
for (const dir of hermeticDirectories(set)) mkdirSync(dir, { recursive: true })
writeFileSync(set.GIT_CONFIG_GLOBAL, HERMETIC_GIT_CONFIG)
for (const key of remove) delete process.env[key]
Object.assign(process.env, set)
globalThis[HOST] = { root, originalHome }

if (!vi.waitFor[WAIT_FOR_SCALED]) {
  const original = vi.waitFor
  const scaled = (callback, options) => original(callback, scaledWaitForOptions(options))
  scaled[WAIT_FOR_SCALED] = true
  vi.waitFor = scaled
}

afterAll(() => {
  try {
    rmSync(root, { recursive: true, force: true, maxRetries: 3 })
  } catch {
    // Windows EBUSY 등 — 임시 폴더 잔여만 남는다.
  }
})

// ④ 요청·통지 전송 (0324 EP-8′·EP-9) — 케이스마다 새 테스트 전송(`createTestTransport`)을 건다.
//    호스트가 소유한 채널의 핸들러는 production 에서 창 포트로 요청을 받고 보낸 창은 `ClientRef` 다 —
//    셸 전송(`ipcMain`·`WebContents`)으로 부르면 production 에 없는 경로를 탄다. 핸들러를 부르는
//    테스트는 `currentTestTransport().invoke(채널, 값, fakeClient())` 를 쓴다. 셸 전송 자체는
//    `electron-transport.test.ts` 가 따로 시험한다.
beforeEach(async () => {
  const [transport, fixture] = await Promise.all([
    import('../src/node/infra/ipc/transport.ts'),
    import('../src/node/infra/ipc/test-transport.testfixture.ts')
  ])
  transport.setIpcTransport(fixture.createTestTransport())
})

// ⑤ 귀속 — 지금 도는 시험의 파일(`expect.getState().testPath`), 수집 중이면 워커가 맡은 파일.
//    위반은 호출 시점에 기록되고 아래 afterEach·afterAll 이 비우며 throw 한다.
const sourceReads = installSourceReadGuard({
  fs,
  sync: syncBuiltinESMExports,
  appDir: fileURLToPath(new URL('..', import.meta.url)),
  judge: judgeSourceRead,
  testFile: () => expect.getState().testPath ?? globalThis.__vitest_worker__?.filepath
})
const drainSourceReads = () => {
  const error = drainGuardViolations(sourceReads)
  if (error) throw error
}
afterEach(drainSourceReads)
afterAll(drainSourceReads)
