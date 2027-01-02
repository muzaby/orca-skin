// 0370 IT-02 — 설치된 OpenCode를 판정하는 규칙과 화면에 알리는 이유의 경계(보호 시험 · 설계 턴 작성, 구현자
// 수정 불가). 폴더 모양과 파일의 첫 바이트, `--version`의 출력은 npm·bun으로 설치해 본 그대로다(plan §8).
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, dirname, isAbsolute, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { SessionAdapter } from '../../../../node/adapters/common/types'
import { AdapterRegistry } from '../../common/registry'
import { findOpenCodeCli, judgeOpenCodeCli, type OpenCodeCli } from './cli'

/** 설치 스크립트가 돌지 않았을 때 실행 파일 자리에 있는 글 — `@opencode/cli` 2.4.6·2.6.7이 같다. */
const PLACEHOLDER = `echo "Error: @opencode/cli's postinstall script was not run." >&2
echo "" >&2
echo "This occurs when installation scripts are disabled." >&2
echo "Run the package postinstall script or reinstall with scripts enabled." >&2
exit 1
`
const PROGRAM = {
  win32: Buffer.from('MZ\x90\x00', 'latin1'),
  linux: Buffer.from('\x7fELF', 'latin1'),
  darwin: Buffer.from('cffaedfe', 'hex')
}
const V2 = ['node_modules', '@opencode', 'cli', 'bin', 'opencode.exe']

let root = ''
beforeEach(() => void (root = mkdtempSync(join(tmpdir(), 'oo-0370-cli-'))))
afterEach(() => rmSync(root, { recursive: true, force: true }))

function put(content: string | Buffer, ...path: string[]): string {
  const file = join(root, ...path)
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, content)
  return file
}
const path = (...directories: string[]): NodeJS.ProcessEnv => ({
  PATH: directories.map((directory) => join(root, directory)).join(delimiter)
})

describe('찾기', () => {
  it('Windows의 npm 전역 폴더에서는 셸 스크립트가 아니라 패키지 안의 실행 파일을 쓴다', () => {
    put('@node …', 'npm', 'opencode.cmd')
    put('#!/bin/sh', 'npm', 'opencode')
    const program = put(PROGRAM.win32, 'npm', ...V2)
    expect(findOpenCodeCli(undefined, path('npm'), 'win32')).toBe(program)
  })

  it('PATH에 실행 파일이 바로 있으면 그것을 쓴다', () => {
    const windows = put(PROGRAM.win32, 'bun', 'opencode.exe')
    const linux = put(PROGRAM.linux, 'bin', 'opencode')
    expect(findOpenCodeCli(undefined, path('none', 'bun'), 'win32')).toBe(windows)
    expect(findOpenCodeCli('', path('none', 'bin'), 'linux')).toBe(linux)
  })

  it('PATH에서 앞에 있는 것이 이긴다 — 터미널에서 실행되는 것과 같다', () => {
    const old = put(PROGRAM.win32, 'first', 'node_modules', 'opencode-ai', 'bin', 'opencode.exe')
    put(PROGRAM.win32, 'second', ...V2)
    expect(findOpenCodeCli(undefined, path('first', 'second'), 'win32')).toBe(old)
  })

  it('하네스 설정에 적은 경로만 본다', () => {
    const chosen = put(PROGRAM.linux, 'chosen', 'opencode')
    put(PROGRAM.linux, 'bin', 'opencode')
    expect(findOpenCodeCli(chosen, path('bin'), 'linux')).toBe(chosen)
    expect(findOpenCodeCli(join(root, '없음'), path('bin'), 'linux')).toBeUndefined()
    expect(findOpenCodeCli('opencode', path('bin'), 'linux')).toBeUndefined()
    const script = put('@node …', 'npm', 'opencode.cmd')
    expect(findOpenCodeCli(script, path('bin'), 'win32')).toBeUndefined()
  })

  it('상대 경로는 쓰지 않는다 — 앱의 작업 폴더에 있는 파일을 실행하게 된다', () => {
    // 임시 폴더는 다른 드라이브일 수 있어, 작업 폴더에서 상대 경로로 닿는 `adapters/opencode`를 쓴다
    const program = relative(process.cwd(), fileURLToPath(new URL('..', import.meta.url)))
    const directory = dirname(program)
    expect(isAbsolute(program)).toBe(false)
    expect(existsSync(join(directory, 'opencode'))).toBe(true)
    expect(findOpenCodeCli(program, {}, 'linux')).toBeUndefined()
    const PATH = ['', directory].join(delimiter)
    expect(findOpenCodeCli(undefined, { PATH }, 'linux')).toBeUndefined()
  })

  it('PATH가 없으면 없는 것이다', () => {
    expect(findOpenCodeCli(undefined, {}, 'linux')).toBeUndefined()
  })
})

describe('판정', () => {
  const judge = (output: string, platform: keyof typeof PROGRAM = 'linux'): Promise<OpenCodeCli> =>
    judgeOpenCodeCli(put(PROGRAM[platform], 'opencode.exe'), async () => output, {}, platform)

  it.each([
    ['opencode v2.4.6\n', '2.4.6'],
    ['opencode v2.6.7\n', '2.6.7'],
    ['2.10.0', '2.10.0'],
    ['opencode v2.5.0-beta.1', '2.5.0-beta.1'],
    ['2.4.6+build.3', '2.4.6+build.3']
  ])('%j — 쓸 수 있다', async (output, version) => {
    for (const platform of ['win32', 'linux', 'darwin'] as const)
      expect(await judge(output, platform)).toEqual({
        usable: true,
        path: join(root, 'opencode.exe'),
        version
      })
  })

  it.each([
    ['1.18.27\n', '1.18.27', /npm uninstall -g opencode-ai.*npm i -g @opencode\/cli/],
    ['opencode v2.4.5', '2.4.5', /2\.4\.6 이상이 필요합니다/],
    ['opencode v2.4.6-beta.1', '2.4.6-beta.1', /2\.4\.6 이상이 필요합니다/],
    ['opencode v3.0.0', '3.0.0', /2\.x/],
    ['0.0.0-dev-202612', '0.0.0-dev-202612', /2\.x/],
    ['v22.24.0', '22.24.0', /2\.x/]
  ])('%j — 지원하지 않는다', async (output, version, message) => {
    expect(await judge(output)).toEqual({
      usable: false,
      reason: 'unsupported',
      message: expect.stringMatching(message),
      path: join(root, 'opencode.exe'),
      version
    })
  })

  it.each(['', 'Usage: opencode [command]', 'opencode v2'])(
    '%j — 버전을 확인하지 못했다',
    async (output) => {
      expect(await judge(output)).toMatchObject({ usable: false, reason: 'failed' })
    }
  )

  it('설치 스크립트가 돌지 않았으면 실행하지 않고 알린다', async () => {
    const file = put(PLACEHOLDER, 'npm', ...V2)
    const run = vi.fn()
    for (const platform of ['win32', 'linux', 'darwin'] as const)
      expect(await judgeOpenCodeCli(file, run, {}, platform)).toEqual({
        usable: false,
        reason: 'incomplete',
        message: expect.stringMatching(/설치 스크립트를 허용/),
        path: file
      })
    expect(run).not.toHaveBeenCalled()
  })

  it('Node 스크립트로 된 실행 파일도 실행해 본다', async () => {
    const file = put('#!/usr/bin/env node\n', 'opencode')
    const run = async (): Promise<string> => '1.18.27'
    expect(await judgeOpenCodeCli(file, run, {}, 'linux')).toMatchObject({ reason: 'unsupported' })
  })

  it('실행하지 못하면 확인하지 못한 것이다', async () => {
    const file = put(PROGRAM.linux, 'opencode')
    const run = vi.fn().mockRejectedValue(new Error('EACCES'))
    expect(await judgeOpenCodeCli(file, run, {}, 'linux')).toMatchObject({ reason: 'failed' })
    // Windows는 실행할 수 없는 파일을 띄우면 콜백이 아니라 예외를 낸다
    run.mockImplementation(() => {
      throw new Error('spawn UNKNOWN')
    })
    expect(await judgeOpenCodeCli(file, run, {}, 'linux')).toMatchObject({ reason: 'failed' })
  })

  it('없으면 설치를, 적은 경로가 틀렸으면 경로 확인을 안내한다', async () => {
    const run = vi.fn()
    expect(await judgeOpenCodeCli(undefined, run, path('none'), 'linux')).toEqual({
      usable: false,
      reason: 'missing',
      message: expect.stringMatching(/npm i -g @opencode\/cli/)
    })
    expect(await judgeOpenCodeCli(join(root, '없음'), run, {}, 'linux')).toEqual({
      usable: false,
      reason: 'missing',
      message: expect.stringMatching(/절대 경로/)
    })
    expect(run).not.toHaveBeenCalled()
  })
})

it('설치가 끝나지 않은 OpenCode를 다시 설치하고 앱으로 돌아오면 다시 확인한다', async () => {
  const probe = vi.fn().mockResolvedValue({ installed: true, usable: false, reason: 'incomplete' })
  let identity = 'a'
  const registry = new AdapterRegistry(
    [
      { id: 'opencode', isInstalled: probe, executableIdentity: () => identity }
    ] as unknown as SessionAdapter[],
    null
  )
  await registry.refreshInstallState()
  expect(registry.availability('opencode').unavailableReason).toBe('incomplete')
  registry.focusRecheck()
  expect(probe).toHaveBeenCalledTimes(1)
  identity = 'b'
  probe.mockResolvedValue({ installed: true, usable: true, version: '2.6.7' })
  registry.focusRecheck()
  expect(await registry.settled('opencode')).toMatchObject({ usable: true })
})
