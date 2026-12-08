import { afterEach, describe, expect, it, vi } from 'vitest'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { claudeNativePaths } from '../../../node/adapters/claude/native-paths'
import { planFileTarget } from './plan-file'
import { guardToolAccess, resolveGuardRoots } from './workspace-guard'

const roots: string[] = []
afterEach(async () => {
  vi.unstubAllEnvs()
  for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true })
})

describe('Claude native root consumers', () => {
  it('imports settings and permits plan writes at the same custom native root', async () => {
    const root = await mkdtemp(path.join(tmpdir(), 'orcinus-orca-native-paths-'))
    roots.push(root)
    const native = path.join(root, 'native')
    await mkdir(native)
    vi.stubEnv('CLAUDE_CONFIG_DIR', native)
    const plans = claudeNativePaths((key) => process.env[key]).plans
    expect(plans).toBe(path.join(native, 'plans'))
    const plan = path.join(plans, 'test.md')
    expect(planFileTarget('Write', { file_path: plan }, plans)).toBe(plan)
    const guard = resolveGuardRoots(path.join(root, 'workspace'))
    expect(guardToolAccess('Write', { file_path: plan }, guard)).toBeNull()
    expect(
      guardToolAccess('Write', { file_path: path.join(root, 'outside.md') }, guard)
    ).not.toBeNull()
  })

  it('does not turn a custom native root into filesystem-wide write permission', () => {
    expect(() =>
      resolveGuardRoots(path.resolve('workspace'), [], path.parse(process.cwd()).root)
    ).toThrow('native root')
  })
})
