// 0370 IT-03 — OpenCode 2.x 패키지와 프로세스 기동의 경계(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
// 실제 `eslint.config.mjs`에 가상 파일을 넣어 본다. 새 파일의 배치 등록은 `check-ui-thread.mjs`가 본다.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { ESLint } from 'eslint'

const APP = join(dirname(fileURLToPath(import.meta.url)), '..')
const eslint = new ESLint({
  cache: false,
  cwd: APP,
  overrideConfig: { rules: { 'import/no-cycle': 'off' } }
})
const errors = async (file, source) =>
  (await eslint.lintText(source, { filePath: join(APP, file) }))[0].messages
    .filter((message) => message.severity === 2)
    .map((message) => message.ruleId)
const V1 = 'src/agent/adapters/opencode/v1/adapter.ts'
const V2 = 'src/agent/adapters/opencode/v2/client.ts'

it('버전마다 자기 패키지만 쓴다. 어댑터 밖에서는 어느 것도 쓰지 않는다', async () => {
  for (const [name, own] of [
    ['@opencode-ai/sdk/v2/client', V1],
    ['@opencode/client', V2],
    ['@opencode/client/promise', V2]
  ])
    for (const source of [
      `import * as sdk from '${name}'\nvoid sdk\n`,
      `export * from '${name}'\n`,
      `void import('${name}')\n`,
      `export type Sdk = import('${name}').Client\n`
    ]) {
      const rule = 'harness/sdk-version'
      assert.ok(!(await errors(own, source)).includes(rule), `${own} ← ${name}`)
      for (const file of [
        own === V1 ? V2 : V1,
        'src/agent/adapters/opencode/index.ts',
        'src/node/adapters/opencode/config.ts',
        'src/renderer/src/features/engine/harnesses/opencode/index.ts'
      ])
        assert.ok((await errors(file, source)).includes(rule), `${file} ← ${name}`)
    }
})

it('서버 프로세스는 server.ts에서만 띄운다', async () => {
  const source = "import { spawn } from 'node:child_process'\nvoid spawn\n"
  const rule = 'no-restricted-imports'
  assert.ok(!(await errors('src/agent/adapters/opencode/v2/server.ts', source)).includes(rule))
  for (const file of ['cli.ts', 'folders.ts'])
    assert.ok((await errors(`src/agent/adapters/opencode/v2/${file}`, source)).includes(rule), file)
})

it('클라이언트는 정확한 버전으로 고정하고, 번들에 들어가므로 설치본의 의존성에는 넣지 않는다', () => {
  const read = (file) => JSON.parse(readFileSync(join(APP, file), 'utf8'))
  const { dependencies, devDependencies } = read('package.json')
  assert.match(devDependencies['@opencode/client'], /^2\.\d+\.\d+$/)
  assert.equal(dependencies['@opencode/client'], undefined)
  assert.equal(
    read('package-lock.json').packages['node_modules/@opencode/client'].version,
    devDependencies['@opencode/client']
  )
})
