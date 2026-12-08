import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { configuredOpenCodeResources } from '../../../../node/adapters/opencode/v1/configured-resources'
import { openCodeDiscovery } from '../../../../node/adapters/opencode/v1/discovery-cache'
import { effectiveOpenCodePlugins } from '../../../../node/adapters/opencode/v1/global-plugins'
import { readOpenCodeProjectSettings } from './project-settings'

vi.mock('node:fs/promises', async (original) => {
  const fs = await original<typeof import('node:fs/promises')>()
  return { ...fs, readFile: vi.fn(fs.readFile), realpath: vi.fn(fs.realpath) }
})
let root: string, cwd: string, env: NodeJS.ProcessEnv, now: number
beforeEach(async () => {
  now = Date.now()
  vi.spyOn(Date, 'now').mockImplementation(() => now)
  // Windows tmpdir() can be an 8.3 short path; installations resolve through realpath.
  root = await realpath(await mkdtemp(join(tmpdir(), 'orcinus-orca-discovery-')))
  cwd = join(root, 'project', 'child')
  await mkdir(cwd, { recursive: true })
  await mkdir(join(root, 'project', '.git'))
  env = { XDG_CONFIG_HOME: join(root, 'config'), XDG_CACHE_HOME: join(root, 'cache') }
  openCodeDiscovery.invalidate()
  vi.mocked(readFile).mockClear()
  vi.mocked(realpath).mockClear()
})
afterEach(async () => {
  openCodeDiscovery.invalidate()
  vi.restoreAllMocks()
  await rm(root, { recursive: true, force: true })
})

it('shares global/project file probes and sees a dirty barrier before the one-second deadline', async () => {
  const file = join(cwd, 'opencode.json')
  await writeFile(file, '{"mcp":{"first":{}}}')
  await Promise.all([configuredOpenCodeResources(cwd, env), readOpenCodeProjectSettings(cwd)])
  expect(vi.mocked(readFile).mock.calls.filter(([path]) => path === file)).toHaveLength(1)
  await writeFile(file, '{"mcp":{"other":{}}}')
  openCodeDiscovery.invalidate()
  expect((await readOpenCodeProjectSettings(cwd)).mcp).toEqual({ other: true })
  await mkdir(join(root, 'config', 'opencode'), { recursive: true })
  await writeFile(join(root, 'config', 'opencode', 'opencode.json'), '{"plugin":["p"]}')
  openCodeDiscovery.invalidate()
  vi.mocked(readFile).mockClear()
  await Promise.all([effectiveOpenCodePlugins(env), configuredOpenCodeResources(cwd, env)])
  expect(
    vi
      .mocked(readFile)
      .mock.calls.filter(([path]) => path === join(root, 'config', 'opencode', 'opencode.json'))
  ).toHaveLength(1)
})
