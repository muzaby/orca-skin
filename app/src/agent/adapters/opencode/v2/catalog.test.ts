import { mkdir, mkdtemp, realpath, rm, symlink, writeFile } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { AgentEnvironment } from '../../../../shared/ipc'
import { openCodeCatalog, OpenCodeLists } from './catalog'
import type { OpenCodeClient } from './client'

const lists = (
  data: Record<string, unknown[]>,
  config?: Record<string, unknown>,
  cwd = '/w'
): OpenCodeLists => {
  const list = (name: string): object => ({ list: async () => ({ data: data[name] ?? [] }) })
  const names = ['agent', 'model', 'plugin', 'command', 'skill']
  const client = Object.fromEntries(names.map((name) => [name, list(name)]))
  return new OpenCodeLists(client as unknown as OpenCodeClient, cwd, config)
}

it('에이전트는 ID로 고르고, 하위 작업용과 숨긴 것은 보이지 않는다', async () => {
  const agent = [
    { id: 'build', name: 'Build', mode: 'primary', hidden: false },
    { id: 'all', name: 'All', mode: 'all', hidden: false, description: '설명' },
    { id: 'title', name: 'Title', mode: 'primary', hidden: true },
    { id: 'general', name: 'General', mode: 'subagent', hidden: false },
    {
      id: 'review',
      name: 'Review',
      mode: 'primary',
      hidden: false,
      model: { providerID: 'p', id: 'a/m', variant: 'deep' }
    }
  ]
  expect(await lists({ agent }).agents()).toEqual([
    { name: 'build' },
    { name: 'all', description: '설명' },
    { name: 'review', model: 'p/a/m', variant: 'deep' }
  ])
})

it('엔진 설정에서 끈 변형은 목록에 없다', async () => {
  const model = [
    { providerID: 'p', id: 'm', name: 'M', variants: [{ id: 'low' }, { id: 'high' }] },
    { providerID: 'q', id: 'm', name: 'Q', variants: [{ id: 'low' }] }
  ]
  const models = { m: { variants: { low: { disabled: true } } } }
  expect(await lists({ model }, { provider: { p: { models } } }).models()).toEqual([
    { id: 'p/m', name: 'M', variants: ['high'] },
    { id: 'q/m', name: 'Q', variants: ['low'] }
  ])
  expect((await lists({ model }).models())[0].variants).toEqual(['low', 'high'])
})

it('플러그인은 사용자의 것만, 경로와 주소를 뺀 이름으로 보인다', async () => {
  const active = { status: 'active' }
  const plugin = [
    { source: { type: 'builtin' }, state: active },
    { source: { type: 'sdk' }, state: active },
    { source: { type: 'package', target: '@corp/tool@1.0.0' }, state: active },
    { source: { type: 'package', target: 'git+https://u:secret@host/repo.git#v1' }, state: active },
    {
      source: { type: 'local', path: 'C:\\Users\\me\\old.js' },
      state: { status: 'failed', error: 'secret' }
    }
  ]
  const items = await lists({ plugin }).plugins()
  expect(items.map(({ name, status, enabled }) => [name, status, enabled])).toEqual([
    ['@corp/tool@1.0.0', 'enabled', true],
    ['repo.git', 'enabled', true],
    ['old.js', 'failed', false]
  ])
  expect(new Set(items.map(({ id }) => id)).size).toBe(3)
  expect(JSON.stringify(items)).not.toContain('secret')
})

describe('슬래시로 부르는 것', () => {
  let root = ''
  // Windows의 임시 폴더는 짧은 이름(`RUNNER~1`)일 수 있다. 사라진 파일은 긴 이름으로 바꿀 수 없다.
  beforeEach(async () => {
    root = await realpath(await mkdtemp(join(tmpdir(), 'oo-catalog-')))
  })
  afterEach(() => rm(root, { recursive: true, force: true }))

  it('OpenCode의 스킬 폴더에 있는 것만 스킬이다', async () => {
    const cwd = join(root, 'a', 'b')
    const own = join(root, 'a', '.opencode', 'skills')
    const shared = join(root, 'shared')
    for (const path of [join(cwd), join(own, 'mine'), shared, join(homedir(), '.config')])
      await mkdir(path, { recursive: true })
    await writeFile(join(own, 'mine', 'SKILL.md'), '')
    await writeFile(join(shared, 'SKILL.md'), '')
    await symlink(shared, join(own, 'linked'), 'junction')
    const skill = [
      { id: 'mine', name: 'mine', description: '내 것', path: join(own, 'mine', 'SKILL.md') },
      { id: 'linked', name: 'linked', path: join(own, 'linked', 'SKILL.md') },
      { id: 'gone', name: 'gone', path: join(own, 'gone', 'SKILL.md') },
      { id: 'other', name: 'other', path: join(shared, 'SKILL.md') }
    ]
    const command = [{ name: 'hello', description: '인사' }, { name: 'bare' }]
    const row = { argumentHint: '', source: 'harness' }
    expect(await lists({ command, skill }, undefined, cwd).commands()).toEqual([
      { ...row, name: 'hello', description: '인사', skill: false },
      { ...row, name: 'bare', description: '', skill: false },
      { ...row, name: 'mine', description: '내 것', skill: true },
      { ...row, name: 'linked', description: '', skill: false },
      { ...row, name: 'gone', description: '', skill: true },
      { ...row, name: 'other', description: '', skill: false }
    ])
  })
})

describe('서버를 띄우지 않고 만드는 목록', () => {
  const entry = {
    source: 'app',
    models: [{ model: 'kept' }],
    agents: []
  } as unknown as AgentEnvironment
  const config = {
    provider: { p: { models: { m: { name: 'M' } } } },
    agent: {
      review: { description: '검토' },
      hidden: { hidden: true },
      off: { disable: true },
      child: { mode: 'subagent' },
      plan: { disable: true },
      broken: 'text'
    }
  }

  it('엔진 설정의 모델과, 고를 수 있는 에이전트를 낸다', () => {
    const { models, agents } = openCodeCatalog(entry, config)
    expect(models.map(({ model }) => model)).toEqual(['p/m'])
    expect(agents).toEqual([{ name: 'build' }, { name: 'review', description: '검토' }])
    expect(openCodeCatalog(entry, {}).agents).toEqual([{ name: 'build' }, { name: 'plan' }])
  })

  it('호스트에서 읽은 행의 모델은 그대로 둔다', () => {
    const { models } = openCodeCatalog({ ...entry, source: 'runtime' }, config)
    expect(models).toEqual(entry.models)
  })
})
