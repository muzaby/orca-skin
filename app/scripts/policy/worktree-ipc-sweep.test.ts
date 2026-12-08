// EP-04 음성 축 — 네 주체(main·agent·data·node)의 features 를 가로질러 본다. 한 실행 주체 안의
// 시험이 아니라 `scripts/policy/` 에 두고 `ALLOWED.n` 에 등록한다(0341). 원래는 agent 의
// `features/worktrees/ipc-integration.test.ts` 에 곁들여 있었다.

import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { sourceFiles, stripCommentsAndStrings } from '../../src/node/infra/source-scan'

// EP-04 음성 축 — 지금은 사실이지만 그것을 지키는 장치가 없었다(verify r11 D26).
// 프로세스를 여는 축과 infra 의 git 실행기를 부르는 축. 술어는 불변식의 주어다 —
// "feature 가 git 프로세스를 직접 만든다". `import` 지정자는 문자열이지만 산문이 아니라
// 코드라 **원문**에서 본다(`stripCommentsAndStrings` 가 문자열을 지운다).
const CHILD_PROCESS_IMPORT = /(?:from|import)\s*['"](?:node:)?child_process['"]/
const CALL_AXIS = /\brunGit\s*\(|\bexecFile\s*\(|\bspawn\s*\(/

describe('feature 는 git 명령을 직접 만들지 않는다 (EP-04)', () => {
  const srcRoot = fileURLToPath(new URL('../../src', import.meta.url))
  const featureRoots = ['main', 'agent', 'data', 'node']
    .map((dir) => join(srcRoot, dir, 'features'))
    .filter((dir) => existsSync(dir))
  const infraGit = join(srcRoot, 'agent', 'infra', 'git')
  const offends = (file: string): boolean =>
    CHILD_PROCESS_IMPORT.test(readFileSync(file, 'utf8')) ||
    CALL_AXIS.test(stripCommentsAndStrings(readFileSync(file, 'utf8')))

  it('features/** 어디에서도 git 프로세스를 직접 만들지 않는다', () => {
    // 대상 집합이 비면 아래 0건은 전수가 아니라 아무것도 안 본 결과다.
    const files = featureRoots.flatMap((root) => sourceFiles(root))
    expect(files.length).toBeGreaterThan(20)
    expect(files.filter(offends).map((f) => f.slice(srcRoot.length + 1))).toEqual([])
  })

  it('그 술어가 실제로 두 축을 본다 — 눈이 없는 0건은 전수의 증거가 아니다', () => {
    // 축마다 실제로 그것을 하는 파일에서 참을 본다. `runner.ts` 가 프로세스를 열고,
    // `gateway.ts` 는 그 실행기를 부른다. 한 축이 눈이 멀면 여기서 드러난다.
    expect(offends(join(infraGit, 'runner.ts'))).toBe(true)
    expect(
      CALL_AXIS.test(stripCommentsAndStrings(readFileSync(join(infraGit, 'gateway.ts'), 'utf8')))
    ).toBe(true)
    // 주석 속 `spawn(resume)` 같은 산문은 호출이 아니다 — 그것까지 세면 분모가 오염된다.
    expect(CALL_AXIS.test(stripCommentsAndStrings('// spawn( 예정'))).toBe(false)
  })
})
