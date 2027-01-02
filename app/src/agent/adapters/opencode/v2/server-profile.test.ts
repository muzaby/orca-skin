import {
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  utimesSync,
  writeFileSync
} from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  OPENCODE_POLICIES,
  openCodePathKey,
  openCodeServerProfile,
  writeOpenCodeFile,
  type OpenCodeServerProfile
} from './server-profile'

let root = ''
beforeEach(() => void (root = mkdtempSync(join(tmpdir(), 'oo-profile-'))))
afterEach(() => {
  vi.unstubAllEnvs()
  rmSync(root, { recursive: true, force: true })
})
type Options = Partial<Parameters<typeof openCodeServerProfile>[0]>
const profile = (options: Options = {}): OpenCodeServerProfile =>
  openCodeServerProfile({ executable: 'cli', dataDirectory: join(root, 'data'), ...options })
const content = (of: OpenCodeServerProfile): Record<string, unknown> =>
  JSON.parse(of.environment.OPENCODE_CONFIG_CONTENT!)

describe('승인 정책', () => {
  it('질문과 할 일 말고는 모두 묻는다 — 파일과 주입 설정에 같은 것을 둔다', () => {
    expect(OPENCODE_POLICIES).toEqual([
      { action: 'experimental.tool.auto', resource: '*', effect: 'deny' },
      { action: 'experimental.tool.auto', resource: 'question:*', effect: 'allow' },
      { action: 'experimental.tool.auto', resource: 'todowrite:*', effect: 'allow' }
    ])
    const made = profile()
    expect(JSON.parse(made.policy!.content)).toEqual({ policies: OPENCODE_POLICIES })
    expect(content(made).policies).toEqual(OPENCODE_POLICIES)
    expect(made.policy!.path).toBe(made.environment.OPENCODE_CONFIG)
    expect(made.policy!.path.startsWith(join(root, 'data', 'policy-'))).toBe(true)
  })
  it.each([
    ['절대 경로', resolve('/etc/oc.json'), resolve('/etc/oc.json')],
    ['상대 경로', 'oc.json', resolve('/work', 'oc.json')]
  ])('사용자의 OPENCODE_CONFIG(%s)는 그대로 둔다', (_name, value, expected) => {
    const made = profile({ env: { OPENCODE_CONFIG: value }, cwd: resolve('/work') })
    expect(made.policy).toBeUndefined()
    expect(made.environment.OPENCODE_CONFIG).toBe(expected)
    expect(content(made).policies).toEqual(OPENCODE_POLICIES)
  })
  it('빈 OPENCODE_CONFIG는 없는 것과 같다', () => {
    expect(profile({ env: { OPENCODE_CONFIG: '' } }).policy).toBeDefined()
  })
})

describe('주입 설정', () => {
  it('엔진 설정을 넘기되 앱이 정한 값이 이긴다', () => {
    const made = profile({
      config: {
        model: 'a/b',
        provider: { a: {} },
        share: 'auto',
        snapshots: true,
        automations: true,
        plugin: ['x'],
        experimental: { todo: false, other: 1 },
        policies: []
      }
    })
    expect(content(made)).toMatchObject({
      model: 'a/b',
      provider: { a: {} },
      share: 'disabled',
      snapshots: false,
      automations: false,
      experimental: { todo: true, subagent_depth: 1, location_idle_timeout: false },
      policies: OPENCODE_POLICIES
    })
    expect(content(made)).not.toHaveProperty('plugin')
  })

  const DENY_EXECUTE = { action: 'execute', resource: '*', effect: 'deny' }
  it('모델에는 켠 내장 도구만 보인다', () => {
    const { plugins, permissions, instructions } = content(profile())
    expect(plugins).toEqual([
      '-opencode.tool.*',
      '-opencode.tools',
      '-opencode.tools.*',
      ...[
        ...['shell', 'read', 'edit', 'write', 'patch', 'glob', 'grep', 'skill', 'subagent'],
        ...['webfetch', 'question', 'todo', 'input.repair']
      ].map((name) => `opencode.tool.${name}`)
    ])
    expect(permissions).toEqual([DENY_EXECUTE])
    expect(instructions).toEqual([])
  })

  it('엔진 설정에 적은 목록은 앞에 남기고 앱의 것을 뒤에 둔다', () => {
    const rule = { action: 'bash', resource: 'rm *', effect: 'deny' }
    const config = { permissions: [rule], plugins: ['./mine.ts'], instructions: ['./RULES.md'] }
    const made = profile({ config, instructions: 'SHARED' })
    const { permissions, plugins, instructions } = content(made) as Record<string, unknown[]>
    expect(permissions).toEqual([rule, DENY_EXECUTE])
    expect(plugins.slice(0, 2)).toEqual(['./mine.ts', '-opencode.tool.*'])
    expect(instructions).toEqual(['./RULES.md', made.instructions!.path])
  })

  it('쓸 제공자를 고르는 값은 먼저 읽히는 파일에 둔다. 그 자리를 사용자가 쓰면 주입 설정에 둔다', () => {
    const providers = { enabled_providers: ['a'] }
    const made = profile({ providers })
    expect(JSON.parse(made.policy!.content)).toEqual({ ...providers, policies: OPENCODE_POLICIES })
    expect(content(made)).not.toHaveProperty('enabled_providers')
    const config = { model: 'a/m' }
    const own = profile({ config, providers, env: { OPENCODE_CONFIG: resolve('/mine.json') } })
    expect(own.policy).toBeUndefined()
    expect(content(own)).toMatchObject({ ...config, ...providers })
  })

  it('MCP를 앱이 등록하면 서버가 스스로 등록하지 않게 한다', () => {
    const last = (options: Options): unknown => (content(profile(options)).plugins as []).at(-1)
    expect(last({ ownMcp: true })).toBe('-opencode.config.mcp')
    expect(last({})).toBe('opencode.tool.input.repair')
  })

  it('목록이 아닌 값은 버린다', () => {
    const config = { permissions: 'allow', plugins: {}, instructions: 'a.md' }
    expect(content(profile({ config }))).toMatchObject({
      permissions: [DENY_EXECUTE],
      instructions: []
    })
  })
})

describe('공통 지시문', () => {
  it('파일로 두고 그 경로를 넘긴다. 내용이 다르면 다른 서버다', () => {
    const none = profile()
    const one = profile({ instructions: 'ONE' })
    const two = profile({ instructions: 'TWO' })
    expect(none.instructions).toBeUndefined()
    expect(one.instructions?.content).toBe('ONE')
    expect(one.instructions?.path).toMatch(/instructions-[0-9a-f]{16}\.md$/)
    expect(new Set([none.key, one.key, two.key]).size).toBe(3)
    expect(profile({ instructions: 'ONE' })).toEqual(one)
  })
})

describe('환경 변수', () => {
  it('사용자의 서버 계정은 넘기지 않는다', () => {
    const names = ['OPENCODE_PASSWORD', 'OPENCODE_SERVER_PASSWORD', 'OPENCODE_SERVER_USERNAME']
    vi.stubEnv(names[0], 'x')
    const { environment } = profile({ env: { [names[1]]: 'y', [names[2]]: 'z', KEEP: 'k' } })
    for (const name of names) expect(environment[name]).toBeUndefined()
    expect(environment.KEEP).toBe('k')
  })
  it('경로는 엔진의 작업 폴더를 기준으로 절대 경로로 바꾼다', () => {
    const { environment, cwd } = profile({
      cwd: resolve('/work'),
      env: {
        OPENCODE_DB: 'a.db',
        OPENCODE_CONFIG_DIR: resolve('/abs'),
        OPENCODE_MODELS_PATH: 'https://x/y',
        NODE_EXTRA_CA_CERTS: '',
        OTHER: 'rel'
      }
    })
    expect(environment.OPENCODE_DB).toBe(resolve('/work', 'a.db'))
    expect(environment.OPENCODE_CONFIG_DIR).toBe(resolve('/abs'))
    expect(environment.OPENCODE_MODELS_PATH).toBe('https://x/y')
    expect(environment.NODE_EXTRA_CA_CERTS).toBe('')
    expect(environment.OTHER).toBe('rel')
    expect(cwd).toBe(homedir())
  })
  it('PC의 환경 변수를 넘기고, 엔진에 적은 값이 이긴다', () => {
    vi.stubEnv('OO_ONE', 'pc')
    vi.stubEnv('OO_TWO', 'pc')
    expect(profile({ env: { OO_TWO: 'engine' } }).environment).toMatchObject({
      OO_ONE: 'pc',
      OO_TWO: 'engine'
    })
  })
  it('드라이브 문자는 주소가 아니다', () => {
    const cwd = resolve('/work')
    const { environment } = profile({ cwd, env: { OPENCODE_DB: 'c:a.db' } })
    expect(environment.OPENCODE_DB).toBe(resolve(cwd, 'c:a.db'))
  })
  it('메모리 DB는 경로가 아니다', () => {
    expect(profile({ env: { OPENCODE_DB: ':memory:' } }).environment.OPENCODE_DB).toBe(':memory:')
  })
  it('XDG 경로가 상대면 그 폴더에서 띄운다', () => {
    const made = profile({ cwd: resolve('/work'), env: { XDG_DATA_HOME: 'data' } })
    expect(made.cwd).toBe(resolve('/work'))
    expect(made.environment.XDG_DATA_HOME).toBe('data')
  })
})

describe('서버를 가르는 값', () => {
  it('프로젝트 폴더가 달라도 설정이 같으면 같은 서버다', () => {
    const base = { config: { model: 'a' }, env: { A: '1', B: '2' } }
    const { key } = profile({ ...base, cwd: resolve('/one') })
    expect(profile({ ...base, cwd: resolve('/two') }).key).toBe(key)
    expect(profile({ ...base, env: { B: '2', A: '1' } }).key).toBe(key)
  })
  it.each<[string, Options]>([
    ['실행 파일', { executable: 'new' }],
    ['엔진 설정', { config: { model: 'b' } }],
    ['환경 변수', { env: { A: '2' } }],
    ['상대 XDG의 기준 폴더', { env: { XDG_DATA_HOME: 'd' }, cwd: resolve('/two') }]
  ])('%s이(가) 다르면 다른 서버다', (_name, change) => {
    const base: Options = change.cwd
      ? { env: { XDG_DATA_HOME: 'd' }, cwd: resolve('/one') }
      : { config: { model: 'a' }, env: { A: '1' } }
    expect(profile({ ...base, ...change }).key).not.toBe(profile(base).key)
  })
  it('같은 폴더의 다른 표기를 같게 본다', () => {
    expect(openCodePathKey(`${root}/x/..`)).toBe(openCodePathKey(root))
    expect(openCodePathKey('/A', 'win32')).toBe(openCodePathKey('/a', 'win32'))
    expect(openCodePathKey('/A', 'linux')).not.toBe(openCodePathKey('/a', 'linux'))
  })
})

describe('정책 파일', () => {
  it('없으면 만들고, 같으면 건드리지 않고, 다르면 되돌린다', async () => {
    const { policy } = profile()
    await writeOpenCodeFile(policy!)
    expect(readFileSync(policy!.path, 'utf8')).toBe(policy!.content)
    utimesSync(policy!.path, 1, 1)
    await writeOpenCodeFile(policy!)
    expect(statSync(policy!.path).mtimeMs).toBe(1_000)
    writeFileSync(policy!.path, '{}')
    await writeOpenCodeFile(policy!)
    expect(readFileSync(policy!.path, 'utf8')).toBe(policy!.content)
    expect(readdirSync(join(root, 'data'))).toHaveLength(1)
  })
  it('쓰지 못하면 실패한다', async () => {
    writeFileSync(join(root, 'data'), '')
    await expect(writeOpenCodeFile(profile().policy!)).rejects.toThrow()
  })
})
