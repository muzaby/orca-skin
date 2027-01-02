import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  configuredOpenCodeResources,
  globalOpenCodeMcpFile,
  globalOpenCodeResources,
  openCodeGlobalConfigFiles,
  openCodeGlobalPluginFingerprint,
  openCodePlugin,
  openCodeProjectResources
} from './configured-resources'

let root = ''
let env: Record<string, string>
const write = async (path: string, content: unknown): Promise<string> => {
  const file = join(root, path)
  await mkdir(dirname(file), { recursive: true })
  await writeFile(file, typeof content === 'string' ? content : JSON.stringify(content))
  return file
}
const a = { type: 'local', command: ['a'] }
const b = { type: 'local', command: ['b'] }
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'oo-configured-'))
  env = { XDG_CONFIG_HOME: join(root, 'config') }
  await mkdir(join(root, 'p', 'q'), { recursive: true })
})
afterEach(() => rm(root, { recursive: true, force: true }))
const shown = async (): Promise<string[]> => {
  const items = await configuredOpenCodeResources(join(root, 'p', 'q'), env, join(root, 'system'))
  return items.map(({ name, status }) => `${name} ${status}`)
}

describe('대화가 없는 폴더에 보일 것', () => {
  it('전역 · 사용자가 정한 파일 · 위 폴더부터 이 폴더까지 · 관리자의 파일을 서버의 차례로 읽는다', async () => {
    env.OPENCODE_CONFIG = await write('mine.json', { mcp: { custom: a, x: a } })
    await write('config/opencode/opencode.json', { mcp: { global: a, x: a } })
    const c = '{ /* 주석 */ "mcp": { "c": {"type": "remote", "url": "http://c"}, } }'
    await write('config/opencode/opencode.jsonc', c)
    await write('opencode.json', { mcp: { up: a, x: { ...a, enabled: false } } })
    await write('p/.opencode/opencode.json', { mcp: { dot: a, y: { ...a, enabled: false } } })
    await write('p/q/opencode.json', { mcp: { here: a, y: a, x: { enabled: true } } })
    await write('system/opencode.json', { mcp: { here: { ...a, enabled: false }, admin: a } })
    expect(await shown()).toEqual([
      'global configured',
      'x disabled',
      'c configured',
      'custom configured',
      'up configured',
      'here disabled',
      'y disabled',
      'dot configured',
      'admin configured'
    ])
    for (const [value, on] of [
      ['1', true],
      ['true', true],
      ['0', false],
      ['false', false]
    ] as const) {
      env.OPENCODE_DISABLE_PROJECT_CONFIG = value
      expect((await shown()).includes('up configured')).toBe(!on)
      expect(await shown()).toContain('admin configured')
    }
  })

  it('1.x와 2.x의 형식을 함께 읽고, 끄는 값은 그 형식의 것만 본다', async () => {
    await write('p/q/opencode.json', {
      mcp: {
        timeout: { startup: 1 },
        same: { ...a, enabled: false },
        old: { ...a, disabled: true },
        oldOff: { ...a, enabled: false },
        servers: { same: b, new: { ...b, enabled: false }, newOff: { ...b, disabled: true } }
      }
    })
    expect(await shown()).toEqual([
      'same configured',
      'old configured',
      'oldOff disabled',
      'new configured',
      'newOff disabled'
    ])
  })

  it('잘못 적은 항목은 버리고 앞 파일의 것을 쓴다', async () => {
    await write('config/opencode/opencode.json', {
      mcp: { kept: a, off: { ...a, enabled: false } }
    })
    await write('p/q/opencode.json', {
      mcp: {
        kept: { enabled: false },
        none: null,
        off: 'text',
        typeless: { command: ['a'] },
        text: { type: 'local', command: 'a' },
        servers: { kept: { disabled: true }, blank: { type: 'remote' } }
      }
    })
    expect(await shown()).toEqual(['kept configured', 'off disabled'])
  })

  it('플러그인은 두 형식을 모두 읽고, 내장한 것을 켜고 끄는 값은 뺀다', async () => {
    await write('config/opencode/opencode.json', { plugin: ['one', ['two', {}], 3] })
    await write('p/q/opencode.json', {
      plugins: ['-opencode.tool.*', 'opencode.tool.shell', { package: 'three' }, 'one', {}]
    })
    expect(await shown()).toEqual(['one configured', 'two configured', 'three configured'])
  })

  it('같은 파일은 한 번만 읽고, 상대 경로는 이 폴더에서 찾는다', async () => {
    env.OPENCODE_CONFIG_DIR = join(root, 'p', 'q')
    env.OPENCODE_CONFIG = 'mine.json'
    await write('p/q/opencode.json', { mcp: { x: a } })
    await write('p/q/mine.json', { mcp: { x: { ...a, enabled: false } } })
    expect(await shown()).toEqual(['x disabled'])
  })

  it('없는 파일은 넘어가고, 망가진 파일은 알린다', async () => {
    expect(await shown()).toEqual([])
    await write('p/q/opencode.json', '[]')
    expect(await shown()).toEqual([])
    await write('p/q/opencode.json', '{')
    await expect(shown()).rejects.toThrow('읽을 수 없습니다')
  })
})

describe('사용자의 전역 설정', () => {
  it('실행 대상을 알 수 있는 MCP만 앱에서 켜고 끈다', async () => {
    await write('config/opencode/opencode.json', {
      mcp: {
        local: a,
        remote: { type: 'remote', url: 'http://r' },
        blank: { type: 'remote', url: '' },
        empty: { type: 'local', command: [] },
        mixed: { type: 'local', command: ['a', 1] },
        toggle: { enabled: false }
      },
      plugin: ['one']
    })
    const items = await globalOpenCodeResources(env, root)
    expect(items.filter(({ canToggle }) => canToggle).map(({ id }) => id)).toEqual([
      'local',
      'remote'
    ])
    expect(items.map(({ canOpen }) => canOpen)).toEqual([true, true, true, true, true, true, false])
    expect(items.map(({ controlReason }) => !!controlReason)).toEqual([
      false,
      false,
      true,
      true,
      true,
      true,
      true
    ])
  })

  it('`OPENCODE_CONFIG_DIR`은 전역 폴더를 대신한다', async () => {
    const at = (folder: string): string[] => [
      join(folder, 'opencode.json'),
      join(folder, 'opencode.jsonc')
    ]
    expect(openCodeGlobalConfigFiles({}, '/home/me')).toEqual(at('/home/me/.config/opencode'))
    expect(openCodeGlobalConfigFiles(env, '/home/me')).toEqual(at(join(root, 'config/opencode')))
    expect(openCodeGlobalConfigFiles({ ...env, OPENCODE_CONFIG_DIR: '/mine' })).toEqual(at('/mine'))
  })

  it('그 MCP를 마지막으로 적은 파일을 연다', async () => {
    const before = process.env.OPENCODE_CONFIG_DIR
    process.env.OPENCODE_CONFIG_DIR = join(root, 'mine')
    try {
      await write('mine/opencode.json', { mcp: { x: a, y: a } })
      const last = await write('mine/opencode.jsonc', { mcp: { x: b } })
      expect(await globalOpenCodeMcpFile('x')).toBe(last)
      expect(await globalOpenCodeMcpFile('y')).toBe(join(root, 'mine', 'opencode.json'))
      expect(await globalOpenCodeMcpFile('z')).toBeUndefined()
    } finally {
      if (before === undefined) delete process.env.OPENCODE_CONFIG_DIR
      else process.env.OPENCODE_CONFIG_DIR = before
    }
  })

  it('플러그인이 바뀌면 값이 달라지고, 다른 설정은 보지 않는다', async () => {
    const read = (): Promise<string> => openCodeGlobalPluginFingerprint(env, root)
    const seen = [await read()]
    for (const content of [{ plugin: ['a'] }, { plugins: ['a'] }, { plugins: ['b'] }]) {
      await write('config/opencode/opencode.json', content)
      seen.push(await read())
    }
    expect(new Set(seen).size).toBe(4)
    await write('config/opencode/opencode.json', { plugins: ['b'], model: 'p/m' })
    expect(await read()).toBe(seen[3])
  })
})

it('프로젝트의 확장 설정이 바뀌면 판이 달라진다', async () => {
  const cwd = join(root, 'p', 'q')
  expect(openCodeProjectResources.files(cwd)).toEqual([
    join(cwd, 'opencode.json'),
    join(cwd, 'opencode.jsonc'),
    join(cwd, '.opencode', 'opencode.json'),
    join(cwd, '.opencode', 'opencode.jsonc')
  ])
  const read = async (): Promise<string> => (await openCodeProjectResources.read(cwd)).revision
  const seen = [await read()]
  for (const [file, content] of [
    ['p/q/opencode.json', { mcp: { x: a } }],
    ['p/q/opencode.json', { mcp: { x: { ...a, enabled: false } } }],
    ['p/q/.opencode/opencode.jsonc', { plugins: ['a'] }],
    ['p/q/opencode.jsonc', { plugin: ['a'] }]
  ] as const) {
    await write(file, content)
    seen.push(await read())
  }
  expect(new Set(seen).size).toBe(5)
  await write('p/q/opencode.jsonc', { plugin: ['a'], model: 'p/m' })
  expect(await read()).toBe(seen[4])
})

it.each([
  ['name', 'name'],
  ['@corp/tool@1.0.0', '@corp/tool@1.0.0'],
  ['./plugins/mine.js', 'mine.js'],
  ['.hidden', '.hidden'],
  ['C:\\Users\\me\\mine.js', 'mine.js'],
  ['git+https://user:secret@host/tool.git?token=secret#v1', 'tool.git'],
  ['file:///home/me/tool/', 'tool'],
  ['?secret', 'Plugin']
])('플러그인 %s는 %s로 보인다', (spec, name) => {
  expect(openCodePlugin(spec, 'configured')).toMatchObject({ name, enabled: true })
  expect(openCodePlugin(spec, 'failed').enabled).toBe(false)
})
