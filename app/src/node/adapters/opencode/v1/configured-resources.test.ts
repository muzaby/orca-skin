import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { expect, it } from 'vitest'
import {
  configuredOpenCodePluginSkillDirectories,
  configuredOpenCodeResources,
  globalOpenCodeResources,
  openCodeMcpScope
} from './configured-resources'
import { openCodeDiscovery } from './discovery-cache'

it('discovers global config.json and excludes the default workspace and its .opencode files', async () => {
  const root = await mkdtemp(join(tmpdir(), 'orcinus-orca-global-config-'))
  try {
    const global = join(root, 'config', 'opencode')
    await mkdir(global, { recursive: true })
    await mkdir(join(root, '.opencode'), { recursive: true })
    await writeFile(
      join(global, 'config.json'),
      JSON.stringify({
        mcp: { docs: { type: 'remote', enabled: false, url: 'PRIVATE_URL' } },
        plugin: ['plugin-global']
      })
    )
    openCodeDiscovery.invalidate()
    await writeFile(join(root, 'opencode.json'), JSON.stringify({ mcp: { project: {} } }))
    openCodeDiscovery.invalidate()
    await writeFile(
      join(root, '.opencode', 'opencode.json'),
      JSON.stringify({ mcp: { hidden: {} } })
    )
    openCodeDiscovery.invalidate()
    const items = await globalOpenCodeResources({ XDG_CONFIG_HOME: join(root, 'config') }, root)
    expect(items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'docs', enabled: false, canToggle: true, canOpen: true }),
        expect.objectContaining({
          name: 'plugin-global',
          enabled: true,
          canToggle: false,
          canOpen: false
        })
      ])
    )
    expect(items).toHaveLength(2)
    expect(JSON.stringify(items)).not.toContain('PRIVATE_URL')
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

it('resolves JSONC MCP declarations in global, custom and project scopes without parsing URL comments', async () => {
  const root = await mkdtemp(join(tmpdir(), 'orcinus-orca-open-config-'))
  const cwd = join(root, 'project')
  const global = join(root, 'config', 'opencode', 'opencode.json')
  const custom = join(root, 'override.json')
  const project = join(cwd, 'opencode.jsonc')
  try {
    await mkdir(join(cwd, '.git'), { recursive: true })
    await mkdir(dirname(global), { recursive: true })
    await writeFile(global, JSON.stringify({ mcp: { global: {}, shared: {} } }))
    openCodeDiscovery.invalidate()
    await writeFile(custom, JSON.stringify({ mcp: { custom: {}, shared: {} } }))
    openCodeDiscovery.invalidate()
    await writeFile(
      project,
      '{ /* config */ "mcp": { "shared": { "url": "https://host/a//b", }, }, }'
    )
    openCodeDiscovery.invalidate()
    const env = { XDG_CONFIG_HOME: join(root, 'config'), OPENCODE_CONFIG: custom }
    expect((await configuredOpenCodeResources(cwd, env)).map((item) => item.id).sort()).toEqual([
      'custom',
      'global',
      'shared'
    ])
    expect(
      (await configuredOpenCodeResources(cwd, { ...env, OPENCODE_DISABLE_PROJECT_CONFIG: 'true' }))
        .map((item) => item.id)
        .sort()
    ).toEqual(['custom', 'global', 'shared'])
    await writeFile(project, '{"mcp":')
    openCodeDiscovery.invalidate()
    await expect(configuredOpenCodeResources(cwd, env)).rejects.toThrow('설정 파일')
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

it('retains plugin skill roots through cached metadata and refreshes removed installations', async () => {
  // Windows tmpdir() can be an 8.3 short path; installations resolve through realpath.
  const root = await realpath(await mkdtemp(join(tmpdir(), 'orcinus-orca-plugin-skills-')))
  const plugin = join(root, 'plugin'),
    config = join(root, 'config', 'opencode')
  const env = { XDG_CONFIG_HOME: join(root, 'config') }
  try {
    await mkdir(plugin)
    await mkdir(config, { recursive: true })
    await writeFile(join(plugin, 'package.json'), '{"name":"fixture"}')
    await writeFile(join(plugin, 'index.js'), 'throw new Error("must not execute")')
    await writeFile(
      join(config, 'opencode.json'),
      JSON.stringify({
        plugin: [pathToFileURL(join(plugin, 'index.js')).href],
        skills: { paths: [join(plugin, 'extra'), join(root, 'outside')] }
      })
    )
    const expected = [join(plugin, 'skills'), join(plugin, 'skill'), join(plugin, 'extra')]
    expect(await configuredOpenCodePluginSkillDirectories(root, env)).toEqual(expected)
    expect(await configuredOpenCodePluginSkillDirectories(root, env)).toEqual(expected)
    await rm(plugin, { recursive: true })
    openCodeDiscovery.invalidate()
    expect(await configuredOpenCodePluginSkillDirectories(root, env)).toEqual([])
  } finally {
    openCodeDiscovery.invalidate()
    await rm(root, { recursive: true, force: true })
  }
})

it('compares global and directory targets before the startup override, including enabled-only and ambiguous declarations', async () => {
  const root = await mkdtemp(join(tmpdir(), 'orcinus-orca-mcp-provenance-'))
  try {
    const env = { XDG_CONFIG_HOME: join(root, 'config') }
    const global = join(env.XDG_CONFIG_HOME, 'opencode', 'config.json')
    await mkdir(dirname(global), { recursive: true })
    await writeFile(
      global,
      JSON.stringify({
        mcp: {
          docs: { type: 'remote', url: 'https://G', headers: { Authorization: 'private-token' } },
          helper: { type: 'local', command: ['native', '--G'], environment: { variant: 'A' } },
          ambiguous: { enabled: false }
        }
      })
    )
    const cwdA = join(root, 'A'),
      cwdB = join(root, 'B')
    for (const cwd of [cwdA, cwdB]) await mkdir(join(cwd, '.git'), { recursive: true })
    await writeFile(
      join(cwdA, 'opencode.json'),
      JSON.stringify({
        mcp: {
          docs: { type: 'remote', url: 'https://P' },
          helper: { environment: { variant: 'B' } }
        }
      })
    )
    await writeFile(
      join(cwdB, 'opencode.json'),
      JSON.stringify({
        mcp: {
          docs: { enabled: false },
          helper: { enabled: true }
        }
      })
    )
    const a = await openCodeMcpScope(cwdA, env, {})
    const b = await openCodeMcpScope(cwdB, env, {})
    expect(a.defaults).toEqual({})
    expect(a.restricted).toEqual(new Set(['docs', 'helper', 'ambiguous']))
    expect(b.defaults).toEqual({ docs: false, helper: true })
    expect(b.restricted).toEqual(new Set(['ambiguous']))
    expect(
      (
        await openCodeMcpScope(cwdB, env, {
          mcp: { docs: { type: 'remote', url: 'https://profile' } }
        })
      ).defaults
    ).toEqual({ helper: true })
    expect(
      (
        await openCodeMcpScope(cwdB, env, {
          mcp: { docs: { type: 'remote', url: 'https://G', enabled: true } }
        })
      ).defaults
    ).toEqual({ docs: true, helper: true })
    expect(JSON.stringify(b)).not.toContain('private-token')
  } finally {
    openCodeDiscovery.invalidate()
    await rm(root, { recursive: true, force: true })
  }
})

it('leaves an unidentifiable global MCP and a same-named plugin fixed (0333 T3)', async () => {
  const root = await mkdtemp(join(tmpdir(), 'orcinus-orca-open-config-'))
  try {
    const global = join(root, 'config', 'opencode')
    await mkdir(global, { recursive: true })
    await writeFile(
      join(global, 'config.json'),
      JSON.stringify({
        mcp: {
          docs: { type: 'remote', url: 'https://docs.test/mcp' },
          vague: { type: 'remote' }
        },
        plugin: ['docs']
      })
    )
    openCodeDiscovery.invalidate()
    const items = await globalOpenCodeResources({ XDG_CONFIG_HOME: join(root, 'config') }, root)
    const of = (kind: string, id: string): (typeof items)[number] | undefined =>
      items.find((item) => item.kind === kind && item.id === id)
    expect(of('mcp', 'docs')).toMatchObject({ canToggle: true })
    expect(of('mcp', 'vague')).toMatchObject({
      canToggle: false,
      controlReason: '전역 MCP의 실행 대상을 확인할 수 없습니다.'
    })
    expect(items.filter((item) => item.kind === 'plugin')).toEqual([
      expect.objectContaining({ canToggle: false })
    ])
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})
