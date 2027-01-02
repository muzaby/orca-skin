// 실제 OpenCode CLI로 도는 시험의 준비 (0370) — 지원하는 가장 낮은 버전과 고정 버전을 받아 두고 vitest에 넘긴다.
//
//   node scripts/opencode-cli.mjs                 두 버전을 받아 두기만 한다
//   node scripts/opencode-cli.mjs <시험 파일> …   받은 뒤 그 시험을 돌린다. 종료 코드는 vitest의 것이다
//
// 플랫폼 패키지(약 270 MB) 하나만 받아 `node_modules/.cache`에 둔다. PC에 설치된 OpenCode와 PATH는 쓰지 않는다.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync } from 'node:fs'
import { delimiter, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const APP = join(dirname(fileURLToPath(import.meta.url)), '..')
const CACHE = join(APP, 'node_modules', '.cache', 'opencode-cli')
const read = (file) => readFileSync(join(APP, file), 'utf8')

/** [가장 낮은 버전, 고정 버전] — 값의 정본은 판정 코드와 `package.json`이다. */
export function versions() {
  const minimum = /MINIMUM_OPENCODE_VERSION = '([\d.]+)'/.exec(
    read('src/agent/adapters/opencode/v2/cli.ts')
  )[1]
  return [minimum, JSON.parse(read('package.json')).devDependencies['@opencode/client']]
}

function npmCli() {
  const candidates = [
    process.env.npm_execpath,
    ...(process.env.PATH ?? process.env.Path ?? '')
      .split(delimiter)
      .flatMap((dir) => [
        join(dir, 'node_modules/npm/bin/npm-cli.js'),
        join(dir, '../lib/node_modules/npm/bin/npm-cli.js')
      ])
  ]
  const found = candidates.find((file) => file?.endsWith('.js') && existsSync(file))
  if (!found) throw new Error('npm을 찾을 수 없다')
  return found
}

export function ensure(version) {
  const windows = process.platform === 'win32'
  const name = `cli-${windows ? 'windows' : process.platform}-${process.arch}`
  const binary = join(
    'node_modules',
    '@opencode',
    name,
    'bin',
    windows ? 'opencode.exe' : 'opencode'
  )
  const target = join(CACHE, version)
  if (!existsSync(join(target, binary))) {
    const partial = `${target}.partial`
    rmSync(partial, { recursive: true, force: true })
    mkdirSync(partial, { recursive: true })
    const { status } = spawnSync(
      process.execPath,
      [
        npmCli(),
        ...['install', `@opencode/${name}@${version}`, '--prefix', partial],
        ...['--ignore-scripts', '--no-audit', '--no-fund', '--loglevel=error']
      ],
      { stdio: 'inherit', windowsHide: true }
    )
    if (status !== 0 || !existsSync(join(partial, binary)))
      throw new Error(`OpenCode CLI ${version}을 받지 못했다`)
    rmSync(target, { recursive: true, force: true })
    renameSync(partial, target)
  }
  return join(target, binary)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const clis = Object.fromEntries(versions().map((version) => [version, ensure(version)]))
  const tests = process.argv.slice(2)
  if (tests.length) {
    const vitest = join(APP, 'node_modules', 'vitest', 'vitest.mjs')
    const { status } = spawnSync(process.execPath, [vitest, 'run', ...tests], {
      cwd: APP,
      env: { ...process.env, ORCINUS_ORCA_OPENCODE_CLIS: JSON.stringify(clis) },
      stdio: 'inherit',
      windowsHide: true
    })
    process.exit(status ?? 1)
  }
}
