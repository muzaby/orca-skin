import { existsSync, statSync } from 'node:fs'
import { open } from 'node:fs/promises'
import { delimiter, isAbsolute, join } from 'node:path'
import type { HarnessUnavailableReason } from '../../../../shared/ipc'

/** 지원하는 가장 낮은 버전 — 0369 D-012. */
export const MINIMUM_OPENCODE_VERSION = '2.4.6'

export type OpenCodeCli =
  | { usable: true; path: string; version: string; reason?: undefined }
  | {
      usable: false
      reason: HarnessUnavailableReason
      message: string
      path?: string
      version?: string
    }

const MISSING =
  'OpenCode 실행 파일을 찾을 수 없습니다. `npm i -g @opencode/cli`로 설치하거나 하네스 설정에서 경로를 지정해 주세요.'
const INVALID_PATH = '하네스 설정에 적은 OpenCode 실행 파일의 절대 경로를 확인해 주세요.'
const LEGACY =
  '1.x는 지원하지 않습니다. npm으로 설치했다면 `npm uninstall -g opencode-ai`로 먼저 지우고 `npm i -g @opencode/cli`를 실행해 주세요.'
const INCOMPLETE =
  'OpenCode 설치가 끝나지 않았습니다. 패키지 관리자에서 설치 스크립트를 허용한 뒤 `@opencode/cli`를 다시 설치해 주세요.'
const FAILED = 'OpenCode 버전을 확인하지 못했습니다. 하네스 설정의 실행 파일을 확인해 주세요.'

/** PATH에서 셸과 같은 순서로 찾는다. npm 전역 폴더에는 실행 파일 대신 셸 스크립트만 있어 패키지 안을 본다. */
export function findOpenCodeCli(
  configured: string | undefined,
  env: NodeJS.ProcessEnv = process.env,
  platform: NodeJS.Platform = process.platform
): string | undefined {
  if (configured) {
    const executable = platform !== 'win32' || configured.toLowerCase().endsWith('.exe')
    return executable && isAbsolute(configured) && existsSync(configured) ? configured : undefined
  }
  const name = platform === 'win32' ? 'opencode.exe' : 'opencode'
  for (const directory of (env.PATH ?? '').split(delimiter)) {
    // 상대 경로와 빈 항목은 앱의 작업 폴더를 가리킨다
    if (!isAbsolute(directory)) continue
    const modules = join(directory, 'node_modules')
    for (const candidate of [
      join(directory, name),
      join(modules, '@opencode', 'cli', 'bin', 'opencode.exe'),
      join(modules, 'opencode-ai', 'bin', name)
    ])
      if (existsSync(candidate)) return candidate
  }
  return undefined
}

/** 같은 파일인지 — 다시 설치하면 달라진다. */
export function openCodeExecutableIdentity(path: string): string {
  const stat = statSync(path, { throwIfNoEntry: false })
  return JSON.stringify([path, stat?.mtimeMs, stat?.ctimeMs, stat?.size])
}

const NATIVE = ['7f454c46', 'cffaedfe', 'cefaedfe', 'cafebabe']
/** 설치 스크립트가 돌지 않으면 실행 파일 자리에 안내문이 남는다. 크기로는 가르지 못한다(bun의 실행 파일은 8 KB). */
async function isProgram(path: string, platform: NodeJS.Platform): Promise<boolean> {
  try {
    const file = await open(path, 'r')
    try {
      const { buffer, bytesRead } = await file.read(Buffer.alloc(4), 0, 4, 0)
      const head = buffer.subarray(0, bytesRead)
      const start = head.toString('latin1', 0, 2)
      if (platform === 'win32') return start === 'MZ'
      return start === '#!' || NATIVE.includes(head.toString('hex'))
    } finally {
      await file.close()
    }
  } catch {
    return true
  }
}

const VERSION = /^(?:opencode\s+)?v?((\d+)\.(\d+)\.(\d+)(-[\w.-]+)?(?:\+[\w.-]+)?)$/
const MINIMUM = MINIMUM_OPENCODE_VERSION.split('.').map(Number)

function judgeVersion(path: string, [, version, ...rest]: RegExpExecArray): OpenCodeCli {
  const numbers = rest.slice(0, 3).map(Number)
  const refuse = (message: string): OpenCodeCli => ({
    usable: false,
    reason: 'unsupported',
    message: `OpenCode ${message}`,
    path,
    version
  })
  if (numbers[0] === 1) return refuse(LEGACY)
  if (numbers[0] !== MINIMUM[0])
    return refuse(
      `${version}은(는) 지원하지 않습니다. 2.x(${MINIMUM_OPENCODE_VERSION} 이상)를 설치해 주세요.`
    )
  const order = numbers[1] - MINIMUM[1] || numbers[2] - MINIMUM[2] || (rest[3] ? -1 : 0)
  if (order < 0)
    return refuse(
      `${MINIMUM_OPENCODE_VERSION} 이상이 필요합니다(지금 ${version}). \`opencode upgrade\`로 업데이트해 주세요.`
    )
  return { usable: true, path, version }
}

/** 서버를 띄우기 전에 실행 파일을 판정한다. `readVersion`은 `--version`의 출력을 돌려준다. */
export async function judgeOpenCodeCli(
  configured: string | undefined,
  readVersion: (path: string) => Promise<string>,
  env: NodeJS.ProcessEnv = process.env,
  platform: NodeJS.Platform = process.platform
): Promise<OpenCodeCli> {
  const path = findOpenCodeCli(configured, env, platform)
  if (!path)
    return { usable: false, reason: 'missing', message: configured ? INVALID_PATH : MISSING }
  if (!(await isProgram(path, platform)))
    return { usable: false, reason: 'incomplete', message: INCOMPLETE, path }
  let match: RegExpExecArray | null = null
  try {
    match = VERSION.exec((await readVersion(path)).trim())
  } catch {
    /* 실행하지 못함 */
  }
  if (!match) return { usable: false, reason: 'failed', message: FAILED, path }
  return judgeVersion(path, match)
}
