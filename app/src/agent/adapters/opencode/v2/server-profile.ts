import { createHash, randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, isAbsolute, join, resolve } from 'node:path'
import { harnessEnvFingerprint } from '../../common/harness-config'

const AUTO = 'experimental.tool.auto'
/** 묻지 않고 실행되는 도구를 없앤다. 질문과 할 일은 승인이 필요 없다(0369 §9). */
export const OPENCODE_POLICIES = [
  { action: AUTO, resource: '*', effect: 'deny' },
  { action: AUTO, resource: 'question:*', effect: 'allow' },
  { action: AUTO, resource: 'todowrite:*', effect: 'allow' }
] as const

/** 켤 내장 도구(0369 §9). 버전이 오르며 도구가 늘어도 모델에는 이 목록만 보인다. */
const TOOLS = [
  'shell',
  'read',
  'edit',
  'write',
  'patch',
  'glob',
  'grep',
  'skill',
  'subagent',
  'webfetch',
  'question',
  'todo',
  'input.repair'
]
const PLUGINS = [
  '-opencode.tool.*',
  '-opencode.tools',
  '-opencode.tools.*',
  ...TOOLS.map((name) => `opencode.tool.${name}`)
]
/** 설정에 적힌 MCP를 서버가 스스로 등록하지 않게 한다. 폴더를 열기만 해도 모두 연결하기 때문이다. */
const OWN_MCP = '-opencode.config.mcp'

/** 앱이 만들어 서버에 경로로 넘기는 파일 */
export interface OpenCodeFile {
  path: string
  content: string
}

export interface OpenCodeServerProfile {
  key: string
  cwd: string
  environment: NodeJS.ProcessEnv
  policy?: OpenCodeFile
  /** 모든 대화에 똑같이 넣는 지시문 */
  instructions?: OpenCodeFile
}

/** Windows의 환경 변수 이름은 대소문자를 가리지 않는다. */
const canonical = (name: string): string =>
  process.platform === 'win32' ? name.toUpperCase() : name

const CREDENTIALS = ['OPENCODE_PASSWORD', 'OPENCODE_SERVER_PASSWORD', 'OPENCODE_SERVER_USERNAME']
const PATHS = [
  'OPENCODE_CONFIG',
  'OPENCODE_CONFIG_DIR',
  'OPENCODE_MODELS_PATH',
  'OPENCODE_DB',
  'NPM_CONFIG_USERCONFIG',
  'NODE_EXTRA_CA_CERTS'
]

/** 폴더와 서버를 가르는 경로 비교 값. */
export function openCodePathKey(path: string, platform = process.platform): string {
  const value = resolve(path)
  return platform === 'win32' ? value.toLowerCase() : value
}

function serverConfig(
  config: Record<string, unknown> | undefined,
  instructions: OpenCodeFile | undefined,
  ownMcp: boolean
): string {
  /** 엔진 설정에 적힌 목록. 앱이 정한 것을 그 뒤에 둔다. 뒤에 적은 것이 이긴다. */
  const own = (name: string): unknown[] => {
    const value = config?.[name]
    return Array.isArray(value) ? value : []
  }
  return JSON.stringify({
    ...config,
    // 예전에 저장한 제공자 설정에 남은 1.x 플러그인 선언
    plugin: undefined,
    share: 'disabled',
    snapshots: false,
    automations: false,
    experimental: { todo: true, subagent_depth: 1, location_idle_timeout: false },
    policies: OPENCODE_POLICIES,
    // 다른 도구를 코드로 부르는 도구. 목록으로는 꺼지지 않는다.
    permissions: [...own('permissions'), { action: 'execute', resource: '*', effect: 'deny' }],
    plugins: [...own('plugins'), ...PLUGINS, ...(ownMcp ? [OWN_MCP] : [])],
    instructions: [...own('instructions'), ...(instructions ? [instructions.path] : [])]
  })
}

function appFile(directory: string, name: string, type: string, content: string): OpenCodeFile {
  const digest = createHash('sha256').update(content).digest('hex').slice(0, 16)
  return { path: join(directory, `${name}-${digest}.${type}`), content }
}

export function openCodeServerProfile(options: {
  /** 실행 파일의 식별 값(`openCodeExecutableIdentity`) */
  executable: string
  dataDirectory: string
  config?: Record<string, unknown>
  /** 쓸 제공자를 고르는 값. 프로젝트 설정보다 먼저 읽혀야 이긴다. */
  providers?: Record<string, unknown>
  env?: Readonly<Record<string, string>>
  cwd?: string
  instructions?: string
  /** MCP를 앱이 등록한다. */
  ownMcp?: boolean
}): OpenCodeServerProfile {
  const { dataDirectory } = options
  const environment: NodeJS.ProcessEnv = { ...process.env, ...options.env }
  const source = resolve(options.cwd || homedir())
  let relativeXdg = false
  let userConfig = false
  for (const [key, value] of Object.entries(environment)) {
    const name = canonical(key)
    if (CREDENTIALS.includes(name)) delete environment[key]
    if (!value) continue
    if (name === 'OPENCODE_CONFIG') userConfig = true
    if (isAbsolute(value) || value === ':memory:') continue
    // 주소. 한 글자는 Windows의 드라이브다
    if (/^[a-z][a-z\d+.-]+:/i.test(value)) continue
    if (/^XDG_(?:DATA|CONFIG|STATE|CACHE)_HOME$/.test(name)) relativeXdg = true
    else if (PATHS.includes(name)) environment[key] = resolve(source, value)
  }
  // 프로젝트 설정보다 먼저 읽히는 자리다. 사용자가 이미 쓰고 있으면 그대로 둔다.
  const first = { ...options.providers, policies: OPENCODE_POLICIES }
  const policy = userConfig
    ? undefined
    : appFile(dataDirectory, 'policy', 'json', `${JSON.stringify(first, null, 2)}\n`)
  if (policy) environment.OPENCODE_CONFIG = policy.path
  const instructions = options.instructions
    ? appFile(dataDirectory, 'instructions', 'md', options.instructions)
    : undefined
  environment.OPENCODE_CONFIG_CONTENT = serverConfig(
    policy ? options.config : { ...options.config, ...options.providers },
    instructions,
    options.ownMcp === true
  )
  const cwd = relativeXdg ? source : homedir()
  return {
    key: harnessEnvFingerprint({
      executable: options.executable,
      environment: JSON.stringify(
        Object.entries(environment).sort(([a], [b]) => a.localeCompare(b))
      ),
      cwd
    }),
    cwd,
    environment,
    policy,
    instructions
  }
}

/** 이름이 내용으로 정해지므로 떠 있는 서버가 쓰는 파일은 바뀌지 않는다. 고쳐진 파일은 되돌린다. */
export async function writeOpenCodeFile({ path, content }: OpenCodeFile): Promise<void> {
  if ((await readFile(path, 'utf8').catch(() => undefined)) === content) return
  await mkdir(dirname(path), { recursive: true })
  const temporary = `${path}.${randomUUID()}.tmp`
  await writeFile(temporary, content)
  await rename(temporary, path)
}
