import { mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { OpenCodeServers } from './server'

let root = ''
beforeEach(() => void (root = mkdtempSync(join(tmpdir(), 'oo-servers-'))))
afterEach(() => rmSync(root, { recursive: true, force: true }))

function setup(output: string): {
  servers: OpenCodeServers
  read: ReturnType<typeof vi.fn>
  path: string
} {
  const path = join(root, process.platform === 'win32' ? 'opencode.exe' : 'opencode')
  const read = vi.fn(async () => output)
  const servers = new OpenCodeServers({
    dataDirectory: root,
    executablePath: () => path,
    fetchImpl: fetch,
    readVersion: read
  })
  return { servers, read, path }
}
const install = (path: string, at: number): void => {
  writeFileSync(path, process.platform === 'win32' ? 'MZ' : '#!')
  utimesSync(path, at, at)
}

it('실행 파일이 그대로면 버전을 한 번만 읽고, 바뀌면 다시 읽는다', async () => {
  const { servers, read, path } = setup('opencode v2.6.7')
  install(path, 1)
  const before = servers.executableIdentity()
  await Promise.all([servers.cli(), servers.cli()])
  expect(await servers.cli()).toMatchObject({ usable: true })
  expect(read).toHaveBeenCalledTimes(1)
  install(path, 2)
  expect(servers.executableIdentity()).not.toBe(before)
  await servers.cli()
  expect(read).toHaveBeenCalledTimes(2)
})
it('확인하지 못한 결과는 기억하지 않는다. 지원하지 않는 버전은 기억한다', async () => {
  const { servers, read, path } = setup('')
  install(path, 1)
  await servers.cli()
  await servers.cli()
  expect(read).toHaveBeenCalledTimes(2)
  read.mockResolvedValue('1.18.27')
  await servers.cli()
  await servers.cli()
  expect(read).toHaveBeenCalledTimes(3)
})
it('없으면 식별 값이 없고, 설치하면 다시 확인한다', async () => {
  const { servers, path } = setup('opencode v2.6.7')
  expect(servers.executableIdentity()).toBeUndefined()
  expect(await servers.cli()).toMatchObject({ reason: 'missing' })
  install(path, 1)
  expect(await servers.cli()).toMatchObject({ usable: true })
})
