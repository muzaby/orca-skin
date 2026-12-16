import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ESLint } from 'eslint'

const eslint = new ESLint({ cache: false })
const cases = [
  [
    'external relative runner',
    'src/agent/features/worktrees/service.ts',
    "import { runGit } from '../../infra/git/runner'; void runGit",
    'import/no-restricted-paths'
  ],
  [
    'internal relative runner',
    'src/agent/infra/git/repository.ts',
    "import { runGit } from './runner'; void runGit",
    'import/no-restricted-paths'
  ],
  [
    'runner re-export',
    'src/agent/infra/git/repository.ts',
    "export { runGit } from './runner'",
    'import/no-restricted-paths'
  ],
  [
    'dynamic runner',
    'src/agent/infra/git/repository.ts',
    "void import('./runner')",
    'import/no-restricted-paths'
  ],
  [
    'plugin relative runner',
    'src/data/features/plugins/confluence/tools.ts',
    "import { runGit } from '../../../../agent/infra/git/runner'; void runGit",
    'import/no-restricted-paths'
  ],
  [
    'plugin dynamic runner',
    'src/data/features/plugins/confluence/tools.ts',
    "void import('../../../../agent/infra/git/runner')",
    'import/no-restricted-paths'
  ],
  [
    'child_process',
    'src/agent/features/worktrees/service.ts',
    "import { execFile } from 'child_process'; void execFile",
    'no-restricted-imports'
  ],
  [
    'node:child_process',
    'src/agent/features/worktrees/service.ts',
    "import { execFile } from 'node:child_process'; void execFile",
    'no-restricted-imports'
  ],
  [
    'arbitrary adapter child_process',
    'src/agent/adapters/opencode/v1/adapter.ts',
    "import { spawn } from 'node:child_process'; void spawn",
    'no-restricted-imports'
  ],
  [
    'dynamic child_process',
    'src/agent/features/worktrees/service.ts',
    "void import('node:child_process')",
    'no-restricted-syntax'
  ],
  [
    'dynamic bare child_process',
    'src/agent/features/worktrees/service.ts',
    "void import('child_process')",
    'no-restricted-syntax'
  ]
]
for (const [name, filePath, source, ruleId] of cases) {
  test(`Git boundary rejects ${name}`, async () => {
    const [result] = await eslint.lintText(source, { filePath })
    assert.ok(
      result.messages.some((message) => message.ruleId === ruleId && message.severity === 2),
      JSON.stringify(result.messages)
    )
  })
}

test('Git gateway and runner are the permitted execution boundary', async () => {
  for (const [filePath, source] of [
    ['src/agent/infra/git/gateway.ts', "import { runGit } from './runner'; void runGit"],
    [
      'src/agent/infra/git/runner.ts',
      "import { execFile } from 'node:child_process'; void execFile"
    ]
  ]) {
    const [result] = await eslint.lintText(source, { filePath })
    assert.deepEqual(
      result.messages.filter((message) =>
        ['no-restricted-imports', 'no-restricted-syntax', 'import/no-restricted-paths'].includes(
          message.ruleId
        )
      ),
      []
    )
  }
})

test('Plugin implementations may directly execute host programs', async () => {
  for (const moduleName of ['child_process', 'node:child_process']) {
    for (const source of [
      `import { execFile } from '${moduleName}'; void execFile`,
      `void import('${moduleName}')`
    ]) {
      const [result] = await eslint.lintText(source, {
        filePath: 'src/data/features/plugins/confluence/tools.ts'
      })
      assert.deepEqual(
        result.messages.filter((message) =>
          ['no-restricted-imports', 'no-restricted-syntax', 'import/no-restricted-paths'].includes(
            message.ruleId
          )
        ),
        []
      )
    }
  }
})

test('Only the OpenCode server owner may spawn its managed process', async () => {
  const [result] = await eslint.lintText("import { spawn } from 'node:child_process'; void spawn", {
    filePath: 'src/agent/adapters/opencode/v1/server.ts'
  })
  assert.deepEqual(
    result.messages.filter((message) =>
      ['no-restricted-imports', 'no-restricted-syntax'].includes(message.ruleId)
    ),
    []
  )
})
