// 서버를 띄우지 않고 OpenCode 2.x의 설정 파일에서 MCP와 플러그인을 읽는다.
// 파일의 차례는 서버와 같다. 같은 이름의 MCP는 뒤 파일이 이기고, 플러그인은 모두 더한다.
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, dirname, join, parse, resolve } from 'node:path'
import type { ProjectResourcePolicy } from '../../../../node/adapters/common/project-resources'
import { parseOpenCodeConfig } from '../../../../node/adapters/opencode/config'
import type { NativeResource } from '../../../../shared/native-resources'
import { isRecord } from '../../../../shared/obj'

type Environment = Readonly<Record<string, string | undefined>>
interface Declared {
  /** `broken`은 서버가 읽지 못해 버리는 항목이다. */
  mcp: Map<string, { enabled: boolean; broken: boolean; file: string }>
  plugins: Set<string>
}

const documents = (directory: string): string[] =>
  ['opencode.json', 'opencode.jsonc'].map((name) => join(directory, name))
const isOn = (value = ''): boolean => /^(?:1|true)$/i.test(value)
const digest = (text: string): string => createHash('sha256').update(text).digest('hex')

/** 전역 설정 파일. `OPENCODE_CONFIG_DIR`이 있으면 그 폴더만 읽는다(1.x는 두 폴더를 모두 읽었다). */
export function openCodeGlobalConfigFiles(
  env: Environment = process.env,
  home = homedir()
): string[] {
  const root = join(env.XDG_CONFIG_HOME || join(home, '.config'), 'opencode')
  return documents(env.OPENCODE_CONFIG_DIR || root)
}

function systemDirectory(env: Environment): string {
  if (process.platform === 'darwin') return '/Library/Application Support/opencode'
  if (process.platform !== 'win32') return '/etc/opencode'
  return join(parse(env.SystemRoot || 'C:\\Windows').root, 'ProgramData', 'opencode')
}

/** 위 폴더부터 `cwd`까지 */
function ancestors(cwd: string): string[] {
  const directories = [resolve(cwd)]
  while (dirname(directories[0]) !== directories[0]) directories.unshift(dirname(directories[0]))
  return directories
}

async function read(file: string): Promise<Record<string, unknown> | undefined> {
  try {
    const config = parseOpenCodeConfig(await readFile(file, 'utf8'))
    return isRecord(config) ? config : undefined
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined
    throw new Error('OpenCode 설정 파일을 읽을 수 없습니다.', { cause: error })
  }
}

const isRunnable = ({ type, command, url }: Record<string, unknown>): boolean =>
  type === 'remote'
    ? typeof url === 'string' && url !== ''
    : type === 'local' &&
      Array.isArray(command) &&
      command.length > 0 &&
      command.every((part) => typeof part === 'string')

async function declared(files: Iterable<string>): Promise<Declared> {
  const result: Declared = { mcp: new Map(), plugins: new Set() }
  for (const file of files) {
    const { mcp, plugin, plugins } = (await read(file)) ?? {}
    const { servers, ...legacy } = isRecord(mcp) ? mcp : {}
    // `timeout`은 MCP의 이름이 아니다
    delete legacy.timeout
    const add = (entries: unknown, isOff: (entry: Record<string, unknown>) => boolean): void => {
      for (const [id, entry] of Object.entries(isRecord(entries) ? entries : {})) {
        if (!isRecord(entry)) continue
        const broken = !isRunnable(entry)
        // 버린 항목은 앞 파일의 것을 바꾸지 못한다
        if (broken && result.mcp.has(id)) continue
        result.mcp.set(id, { enabled: !isOff(entry), broken, file })
      }
    }
    // 1.x는 `mcp` 바로 아래에 적고 `enabled`로 끈다. 2.x는 `mcp.servers` 아래에 적고 `disabled`로 끈다.
    add(legacy, ({ enabled }) => enabled === false)
    add(servers, ({ disabled }) => disabled === true)
    for (const entry of [plugin, plugins].flatMap((list) => (Array.isArray(list) ? list : []))) {
      const spec = Array.isArray(entry) ? entry[0] : isRecord(entry) ? entry.package : entry
      // `-이름`과 내장 이름은 끄고 켜는 값이다
      if (typeof spec === 'string' && !/^(?:-|opencode\.)/.test(spec)) result.plugins.add(spec)
    }
  }
  return result
}

export function openCodePlugin(
  spec: string,
  status: NativeResource['status']
): Pick<NativeResource, 'id' | 'name' | 'kind' | 'status' | 'enabled' | 'canToggle'> {
  const named = /^(?:@[\w.-]+\/)?[\w.-]+(?:@[^/\\:]+)?$/.test(spec) && !spec.startsWith('.')
  return {
    id: `plugin:${digest(spec)}`,
    // 경로와 주소에는 비밀값이 섞일 수 있어 이름만 보인다
    name: named ? spec : basename(spec.split(/[?#]/)[0].replaceAll('\\', '/')) || 'Plugin',
    kind: 'plugin',
    status,
    enabled: status !== 'failed',
    canToggle: false
  }
}

const row = (id: string, enabled: boolean): NativeResource => ({
  id,
  name: id,
  kind: 'mcp',
  enabled,
  status: enabled ? 'configured' : 'disabled',
  canToggle: false
})

/** 아직 대화가 없는 폴더에 보일 것 */
export async function configuredOpenCodeResources(
  cwd: string,
  env: Environment = process.env,
  system = systemDirectory(env)
): Promise<NativeResource[]> {
  const directories = ancestors(cwd)
  const project = isOn(env.OPENCODE_DISABLE_PROJECT_CONFIG)
    ? []
    : [
        ...directories.flatMap(documents),
        ...directories.flatMap((directory) => documents(join(directory, '.opencode')))
      ]
  const { mcp, plugins } = await declared(
    new Set([
      ...openCodeGlobalConfigFiles(env),
      ...(env.OPENCODE_CONFIG ? [resolve(cwd, env.OPENCODE_CONFIG)] : []),
      ...project,
      ...documents(system)
    ])
  )
  return [
    ...[...mcp].flatMap(([id, { enabled, broken }]) => (broken ? [] : [row(id, enabled)])),
    ...[...plugins].map((spec) => openCodePlugin(spec, 'configured'))
  ]
}

/** 설정 화면에 보일 사용자의 전역 설정. MCP는 앱에서 켜고 끌 수 있다. */
export async function globalOpenCodeResources(
  env: Environment = process.env,
  home = homedir()
): Promise<NativeResource[]> {
  const { mcp, plugins } = await declared(openCodeGlobalConfigFiles(env, home))
  return [
    ...[...mcp].map(([id, { enabled, broken }]) => ({
      ...row(id, enabled),
      canToggle: !broken,
      ...(broken ? { controlReason: '전역 MCP의 실행 대상을 확인할 수 없습니다.' } : {}),
      canOpen: true
    })),
    ...[...plugins].map((spec) => ({
      ...openCodePlugin(spec, 'configured'),
      controlReason: 'OpenCode SDK에서 플러그인 실행 상태를 확인하거나 전환할 수 없습니다.',
      canOpen: false
    }))
  ]
}

export async function globalOpenCodeMcpFile(id: string): Promise<string | undefined> {
  return (await declared(openCodeGlobalConfigFiles())).mcp.get(id)?.file
}

/** 전역 플러그인이 바뀌었는지 가르는 값 */
export async function openCodeGlobalPluginFingerprint(
  env: Environment = process.env,
  home = homedir()
): Promise<string> {
  const configs = await Promise.all(openCodeGlobalConfigFiles(env, home).map(read))
  return JSON.stringify(configs.map((config) => [config?.plugin, config?.plugins]))
}

export const openCodeProjectResources: ProjectResourcePolicy = {
  files: (cwd) => [...documents(cwd), ...documents(join(cwd, '.opencode'))],
  read: async (cwd) => {
    const configs = await Promise.all(openCodeProjectResources.files(cwd).map(read))
    const extensions = configs.map((config) => [config?.mcp, config?.plugin, config?.plugins])
    return { revision: digest(JSON.stringify(extensions)) }
  }
}
