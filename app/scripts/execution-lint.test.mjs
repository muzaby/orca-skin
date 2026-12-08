// 0340 IT-02 — 새 배치에서 ESLint 경계 (plan §7 AC10 · §10 레이어 규칙 L1~L7).
//
// 레이어는 실행 주체 자리(`src/<주체>/`)가 아니라 그 아래 나머지 경로(`app/` · `features/<X>/` ·
// `adapters/<엔진>/` · `contracts/` · `infra/` · `shared/`)가 정한다. 주체가 달라도 같은 레이어 규칙이
// 걸리고, 같은 feature · 같은 엔진은 주체를 건너도 한 덩어리다. 대상 파일은 이동 뒤 실제 트리에 있는
// 파일이고, 검사하는 쪽은 가상 파일(`probe.ts`)이다 — 순환 검사는 실제 파일 그래프가 필요해 끈다.
import assert from 'node:assert/strict'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'
import { ESLint } from 'eslint'

const APP = join(dirname(fileURLToPath(import.meta.url)), '..')
const eslint = new ESLint({
  cache: false,
  cwd: APP,
  overrideConfig: { rules: { 'import/no-cycle': 'off' } }
})

async function lint(filePath, source) {
  const [result] = await eslint.lintText(source, { filePath: join(APP, filePath) })
  return result.messages
}
const ns = (spec) => `import * as m from '${spec}'\nvoid m\n`

/** `filePath` 에 `source` 를 두면 `ruleId` 오류가 난다. */
async function rejects(ruleId, filePath, source) {
  const messages = await lint(filePath, source)
  assert.ok(
    messages.some((m) => m.ruleId === ruleId && m.severity === 2),
    `${filePath}: ${ruleId} 기대 — ${JSON.stringify(messages)}`
  )
}
/** `filePath` 에 `source` 를 두면 `ruleIds` 중 어느 것도 나지 않는다. */
async function accepts(ruleIds, filePath, source) {
  const messages = await lint(filePath, source)
  const hit = messages.filter((m) => ruleIds.includes(m.ruleId))
  assert.deepEqual(hit, [], `${filePath}: ${ruleIds.join('·')} 없어야 한다`)
}

const BOUNDARY = 'boundaries/dependencies'

describe('IT-02 레이어 경계는 주체와 무관하게 걸린다 (L1~L4)', () => {
  it('L1 다른 feature 는 주체가 달라도 import 할 수 없다', async () => {
    await rejects(
      BOUNDARY,
      'src/agent/features/chat/probe.ts',
      ns('../../../data/features/history/native-sync')
    )
  })

  it('L1 같은 feature 는 주체를 건너 import 할 수 있다', async () => {
    await accepts(
      [BOUNDARY],
      'src/agent/features/chat/probe.ts',
      ns('../../../node/features/chat/attachments')
    )
  })

  it('L2 infra 는 features · app 을 import 할 수 없다 (같은 주체 · 다른 주체 모두)', async () => {
    await rejects(BOUNDARY, 'src/node/infra/probe.ts', ns('../features/chat/attachments'))
    await rejects(BOUNDARY, 'src/node/infra/probe.ts', ns('../app/host-runtime'))
    await rejects(BOUNDARY, 'src/data/infra/probe.ts', ns('../../node/features/chat/attachments'))
  })

  it('L2 features 는 다른 주체의 infra 를 import 할 수 있다', async () => {
    await accepts(
      [BOUNDARY],
      'src/data/features/history/probe.ts',
      ns('../../../node/infra/config/paths')
    )
  })

  it('L3 주체 아래 shared 는 shared 만 import 한다', async () => {
    await rejects(BOUNDARY, 'src/agent/shared/probe.ts', ns('../../node/infra/config/paths'))
    await accepts([BOUNDARY], 'src/agent/shared/probe.ts', ns('../../shared/ipc'))
  })

  it('L4 하네스 구현은 주체가 달라도 다른 엔진을 import 할 수 없고, 같은 엔진은 건너 쓴다', async () => {
    await rejects(
      BOUNDARY,
      'src/agent/adapters/claude/probe.ts',
      ns('../../../node/adapters/opencode/config')
    )
    await rejects(
      'harness/ownership',
      'src/agent/adapters/claude/probe.ts',
      ns('../../../node/adapters/opencode/config')
    )
    await accepts(
      [BOUNDARY, 'harness/ownership'],
      'src/agent/adapters/claude/probe.ts',
      ns('../../../node/adapters/claude/native-paths')
    )
  })

  it('L4 하네스 공통 모듈은 다른 주체의 구현도 import 할 수 없다', async () => {
    await rejects(
      'harness/ownership',
      'src/node/adapters/common/probe.ts',
      ns('../../../agent/adapters/claude/adapter')
    )
  })
})

describe('IT-02 OpenCode 버전 경계 (L5)', () => {
  it('버전 중립 입구는 다른 주체에 있는 같은 엔진의 버전 구현을 쓴다', async () => {
    await accepts(
      ['harness/version-boundary'],
      'src/agent/adapters/opencode/index.ts',
      ns('../../../node/adapters/opencode/v1/settings')
    )
    await accepts(
      ['harness/version-boundary'],
      'src/node/adapters/opencode/config.ts',
      ns('./v1/settings')
    )
  })

  it('같은 버전 구현은 주체를 건너 서로 쓴다', async () => {
    await accepts(
      ['harness/version-boundary'],
      'src/agent/adapters/opencode/v1/probe.ts',
      ns('../../../../node/adapters/opencode/v1/settings')
    )
  })

  it('입구가 아닌 파일은 다른 주체의 버전 구현을 쓸 수 없다', async () => {
    await rejects(
      'harness/version-boundary',
      'src/agent/adapters/opencode/probe.ts',
      ns('./v1/adapter')
    )
    await rejects(
      'harness/version-boundary',
      'src/agent/features/chat/probe.ts',
      ns('../../../node/adapters/opencode/v1/settings')
    )
    // 입구 이름(`index.ts`)이어도 엔진 폴더 밖이면 입구가 아니다.
    await rejects(
      'harness/version-boundary',
      'src/agent/features/chat/index.ts',
      ns('../../../node/adapters/opencode/v1/settings')
    )
  })

  it('OpenCode SDK 는 어느 주체든 v1 안에서만 import 한다', async () => {
    const sdk =
      "import { createOpencodeClient } from '@opencode-ai/sdk/v2/client'\nvoid createOpencodeClient\n"
    await rejects('harness/sdk-version', 'src/agent/adapters/opencode/index.ts', sdk)
    await rejects('harness/sdk-version', 'src/node/adapters/opencode/config.ts', sdk)
    await accepts(['harness/sdk-version'], 'src/node/adapters/opencode/v1/probe.ts', sdk)
    await accepts(['harness/sdk-version'], 'src/agent/adapters/opencode/v1/probe.ts', sdk)
  })
})

describe('IT-02 프로세스 실행 · Git runner · 콘솔 (L6 · L7)', () => {
  const spawn = "import { execFile } from 'node:child_process'\nvoid execFile\n"

  it('L6 node 쪽 네 자리 어디서든 `child_process` 는 등록 파일 밖에서 막힌다', async () => {
    for (const file of [
      'src/main/app/shell/probe.ts',
      'src/agent/features/chat/probe.ts',
      'src/data/features/history/probe.ts',
      'src/node/infra/probe.ts',
      'src/agent/adapters/opencode/v1/adapter.ts'
    ])
      await rejects('no-restricted-imports', file, spawn)
    await rejects(
      'no-restricted-syntax',
      'src/data/features/history/probe.ts',
      "void import('node:child_process')\n"
    )
  })

  it('L6 등록 파일(Git runner · gateway · 셸 실행 · OpenCode 서버 · Plugin)은 `child_process` 를 쓴다', async () => {
    for (const file of [
      'src/agent/infra/git/runner.ts',
      'src/agent/infra/git/gateway.ts',
      'src/node/infra/shell/shell-runner.ts',
      'src/agent/adapters/opencode/v1/server.ts',
      'src/data/features/plugins/mail/probe.ts'
    ])
      await accepts(['no-restricted-imports', 'no-restricted-syntax'], file, spawn)
  })

  it('L6 Git runner 는 gateway 밖의 어느 주체에서도 import 할 수 없다', async () => {
    await rejects(
      'import/no-restricted-paths',
      'src/data/features/plugins/confluence/probe.ts',
      ns('../../../../agent/infra/git/runner')
    )
    await rejects(
      'import/no-restricted-paths',
      'src/node/infra/probe.ts',
      ns('../../agent/infra/git/runner')
    )
    await accepts(['import/no-restricted-paths'], 'src/agent/infra/git/gateway.ts', ns('./runner'))
  })

  it('L7 콘솔 직접 호출은 로깅 인프라 안에서만 된다', async () => {
    await accepts(['no-console'], 'src/node/infra/log/probe.ts', 'console.log(1)\n')
    await rejects('no-console', 'src/data/features/history/probe.ts', 'console.log(1)\n')
    await rejects('no-console', 'src/agent/shared/probe.ts', 'console.log(1)\n')
  })
})
