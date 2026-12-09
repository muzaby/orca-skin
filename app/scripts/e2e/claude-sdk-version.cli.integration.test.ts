// 0342 AT-01 (R-01 · D-001) — Orcinus orca 가 고정한 Claude Agent SDK 와 그 번들 CLI 가 같은 판인지 본다.
// 보호 시험이다: 원본은 docs/handoff/0342-sdk-update-0-3-337/tests/ 에 있고 사본은 원본과 같아야 한다.
// 하한(0.3.337 · 2.1.337)만 잠근다 — 다음 SDK 갱신이 이 시험을 지우지 않고도 통과하게 한다.
import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { expect, it, vi } from 'vitest'
import { resolveClaudeExecutableIdentity } from '../../src/agent/adapters/claude/executable'
import { scaleMs, scaledBudget } from '../test-time.mjs'

vi.setConfig(scaledBudget({ testTimeout: 60_000, hookTimeout: 30_000 }))

const SDK = '@anthropic-ai/claude-agent-sdk'
const APP = join(dirname(fileURLToPath(import.meta.url)), '..', '..')

interface LockEntry {
  version?: string
  optionalDependencies?: Record<string, string>
  dependencies?: Record<string, string>
}

function versionParts(version: string): number[] {
  const match = /^(\d+)\.(\d+)\.(\d+)/.exec(version.trim())
  if (!match) throw new Error(`버전 형식이 아니다: ${version}`)
  return match.slice(1, 4).map(Number)
}

function atLeast(version: string, floor: string): boolean {
  const actual = versionParts(version)
  const minimum = versionParts(floor)
  for (let i = 0; i < 3; i++) if (actual[i] !== minimum[i]) return actual[i] > minimum[i]
  return true
}

async function readJson<T>(path: string): Promise<T> {
  return JSON.parse(await readFile(path, 'utf8')) as T
}

// SDK 는 package.json 을 exports 에 두지 않는다 — 해석된 진입점에서 패키지 루트를 거슬러 찾는다.
async function installedSdk(): Promise<{ version: string; claudeCodeVersion: string }> {
  let dir = dirname(createRequire(import.meta.url).resolve(SDK))
  for (;;) {
    const manifest = join(dir, 'package.json')
    if (existsSync(manifest)) {
      const parsed = await readJson<{ name?: string; version: string; claudeCodeVersion: string }>(
        manifest
      )
      if (parsed.name === SDK) return parsed
    }
    const parent = dirname(dir)
    if (parent === dir) throw new Error(`${SDK} 패키지 루트를 찾지 못했다`)
    dir = parent
  }
}

it('0342 AC1 — SDK 는 정확한 0.3.337 이상으로 고정되고 잠금 파일의 SDK·플랫폼 바이너리가 같은 판이다', async () => {
  const manifest = await readJson<{ dependencies: Record<string, string> }>(
    join(APP, 'package.json')
  )
  const pinned = manifest.dependencies[SDK]
  expect(pinned).toMatch(/^\d+\.\d+\.\d+$/)
  expect(atLeast(pinned, '0.3.337'), `pinned ${pinned}`).toBe(true)

  const lock = await readJson<{ packages: Record<string, LockEntry> }>(
    join(APP, 'package-lock.json')
  )
  expect(lock.packages['']?.dependencies?.[SDK]).toBe(pinned)
  const locked = lock.packages[`node_modules/${SDK}`]
  expect(locked?.version).toBe(pinned)
  const platforms = Object.entries(locked?.optionalDependencies ?? {}).filter(([name]) =>
    name.startsWith(`${SDK}-`)
  )
  expect(platforms.map(([name]) => name)).toContain(`${SDK}-win32-x64`)
  for (const [name, range] of platforms) {
    expect(range, name).toBe(pinned)
    expect(lock.packages[`node_modules/${name}`]?.version, name).toBe(pinned)
  }

  const installed = await installedSdk()
  expect(installed.version).toBe(pinned)
})

it('0342 AC1 — 번들 CLI 는 2.1.337 이상이고 설치된 SDK 가 선언한 판이다', async () => {
  const installed = await installedSdk()
  expect(atLeast(installed.claudeCodeVersion, '2.1.337'), installed.claudeCodeVersion).toBe(true)
  const executable = resolveClaudeExecutableIdentity()
  expect(executable, '이 플랫폼의 번들 CLI').toBeTruthy()
  const { stdout } = await promisify(execFile)(executable!, ['--version'], {
    timeout: scaleMs(20_000),
    windowsHide: true
  })
  expect(stdout.trim().split(/\s+/)[0]).toBe(installed.claudeCodeVersion)
})
