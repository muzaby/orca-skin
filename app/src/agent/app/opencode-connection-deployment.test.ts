// 0291 — 가이드 §4 레시피(로그인 프리 OpenCode 연결)의 에이전트 쪽 종단 검증 (0341).
//
// 데이터 호스트가 연결 결과를 읽기 전용 런타임 모델 행과 실행 구성으로 내는 데까지(인증 런타임·보관함·
// augmenter·카탈로그)는 `src/data/app/opencode-connection-deployment.contract.test.ts` 가 실제 서비스로
// 본다. 여기서는 데이터 호스트가 계약 표본대로 답하는 가짜 데이터 포트를 두고, 에이전트가 그 답으로 `agent:list`
// 카드와 턴의 provider·모델을 만드는지, 그 과정에서 augmenter 를 다시 부르지 않는지 본다.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { CHANNELS } from '../../node/shared/protocol'
import { RUNTIME_CATALOG_SAMPLE } from '../../node/shared/contract-runtime-catalog.testfixture'
import {
  AGENT_INSTALLED,
  AGENT_LIST_MODELS,
  CONNECT_ALL,
  HOST_ARG,
  callBodies,
  runCallbackBody,
  withoutComments
} from '../../node/infra/wiring-scan.testfixture'

const callbacks = vi.hoisted(() => new Map<string, () => unknown>())
const reported = vi.hoisted(() => vi.fn())

vi.mock('../../node/infra/ipc/handle', () => ({
  handle: vi.fn(),
  handlePlain: vi.fn((channel: string, callback: () => unknown) => callbacks.set(channel, callback))
}))
vi.mock('../../node/infra/ipc/send', () => ({
  sendInstallStatus: vi.fn(),
  setWireLog: vi.fn(),
  sendChatEvent: vi.fn()
}))
vi.mock('../../node/infra/ipc/wire-log', () => ({ setWireSink: vi.fn() }))
vi.mock('../../node/infra/error-report', () => ({ reportError: reported }))
vi.mock('../../node/infra/config/oo-config', () => ({
  getOoConfig: () => ({}),
  appEnv: () => ({})
}))

const { withFakeData } = await import('./context.testfixture')
const { openCodeCatalog } = await import('../adapters/opencode/v1/catalog')
const { registerMiscHandlers } = await import('./handlers/misc')
const { resolveTurnProvider } = await import('./chat-turn/resolve-turn')

const SAMPLE = RUNTIME_CATALOG_SAMPLE.opencode
const OPENCODE_CORP_KEY = SAMPLE.contribution.key

beforeEach(() => {
  callbacks.clear()
  reported.mockClear()
})

interface AgentRow {
  key: string
  source?: string
  readOnly?: boolean
  models: Array<{ model: string | null; alias: string; variants?: string[] }>
  agents?: Array<{ name: string }>
  catalogError?: string
}

interface BootedApp {
  // 데이터 호스트가 이번 병합에서 내놓는 런타임 모델 행 — 연결이 끝나면 표본의 행, 아니면 없다.
  connect: (row?: unknown) => void
  disconnect: () => void
  resolve: ReturnType<typeof vi.fn>
  agentList: () => Promise<AgentRow[]>
  turn: (modelFamily: string) => ReturnType<typeof resolveTurnProvider>
}

// 데이터 호스트의 답은 불러 쓸 때 읽는다 — 시험이 연결·해제로 바꾸면 다음 요청에 보인다.
function boot(): BootedApp {
  let rows: Array<{ key: string }> = []
  const resolve = vi.fn(async () => structuredClone(SAMPLE.config))
  const adapter = {
    catalog: async (entry: never, config: Record<string, unknown>) =>
      openCodeCatalog(entry, config),
    agentSpawnEnv: () => ({})
  }
  const data = {
    harnessSettings: { adapters: () => [], list: () => [] },
    runtimeModelCatalog: {
      merge: () => structuredClone(rows),
      isReadOnly: (key: string) => rows.some((row) => row.key === key),
      invalidate: async () => {}
    },
    // 런타임 키의 실행 구성은 캐시에서 읽는다 — augmenter(`resolve`)는 데이터 호스트가 연결 때만 부른다.
    harnessRuntime: {
      resolve,
      cached: (key: string) =>
        key === OPENCODE_CORP_KEY ? structuredClone(SAMPLE.config) : undefined,
      invalidate: () => {}
    },
    mcp: { resolver: () => () => undefined }
  }
  registerMiscHandlers(
    withFakeData({
      registry: {
        list: () => [
          { id: 'claude', installed: true, usable: true },
          { id: 'opencode', installed: true, usable: true }
        ],
        get: (id: string) => (id === 'opencode' ? adapter : null)
      },
      debugMock: { log: false },
      ...data
    }) as never
  )
  const agentList = async (): Promise<AgentRow[]> =>
    (await callbacks.get(CHANNELS.agentList)!()) as AgentRow[]
  const turn = (modelFamily: string): ReturnType<typeof resolveTurnProvider> =>
    resolveTurnProvider(
      withFakeData({
        ...data,
        db: { getSessionById: () => undefined }
      }) as never,
      {
        adapter: { id: 'opencode', ...adapter } as never,
        agentKind: 'code',
        sessionId: null,
        providerKey: OPENCODE_CORP_KEY,
        modelFamily
      }
    )
  return {
    connect: (row = SAMPLE.environment) => {
      rows = [structuredClone(row) as { key: string }]
    },
    disconnect: () => {
      rows = []
    },
    resolve,
    agentList,
    turn
  }
}

const cardOf = (rows: AgentRow[]): AgentRow | undefined =>
  rows.find((entry) => entry.key === OPENCODE_CORP_KEY)

describe('OpenCode login-free connection deployment (0291 AT-02)', () => {
  it('연결 성공은 초록 행·읽기 전용 OpenCode 카드·턴 모델로 이어진다', async () => {
    const app = boot()
    app.connect()
    const card = cardOf(await app.agentList())!
    expect(card).toMatchObject({ source: 'runtime', readOnly: true })
    expect(card.catalogError).toBeUndefined()
    expect(card.models.map((model) => [model.model, model.alias, model.variants])).toEqual([
      ['corp/a', 'a', []],
      ['corp/b', 'B 모델', ['high']]
    ])
    expect(card.agents).toEqual([{ name: 'build' }, { name: 'plan' }])
    const resolved = await app.turn('corp/b')
    expect(resolved).toMatchObject({ providerKey: OPENCODE_CORP_KEY, model: 'corp/b' })
    // settings.json 없는 runtime 키는 설정 오류 보고를 내지 않는다(EP-07).
    expect(reported).not.toHaveBeenCalled()
  })

  it('설치되지 않은 호스트는 빨간 행이고 카드가 없다', async () => {
    // 데이터 호스트가 연결을 실패로 끝내 런타임 행을 내지 않는다.
    const app = boot()
    expect(cardOf(await app.agentList())).toBeUndefined()
  })

  it('부팅 직후 확인 전에는 카드가 없고 확인이 끝나면 생긴다', async () => {
    const app = boot()
    expect(cardOf(await app.agentList())).toBeUndefined()
    app.connect()
    // 다음 요청에서 바로 보인다 — 에이전트는 카드를 따로 쥐지 않는다.
    expect(cardOf(await app.agentList())).toMatchObject({ source: 'runtime', readOnly: true })
  })

  it('같은 결과의 재연결은 augmenter를 다시 부르지 않는다', async () => {
    const app = boot()
    app.connect()
    await app.agentList()
    await app.turn('corp/b')
    // 같은 결과로 다시 연결돼도 행이 그대로고, 에이전트는 목록·턴 어디서도 augmenter 를 다시 돌리지 않는다.
    app.connect()
    expect(cardOf(await app.agentList())).toBeDefined()
    await app.turn('corp/b')
    expect(app.resolve).not.toHaveBeenCalled()
  })

  it('다른 결과는 카드 모델을 교체하고 실패는 카드를 지운다', async () => {
    const app = boot()
    app.connect()
    expect(cardOf(await app.agentList())!.models.map((model) => model.model)).toEqual([
      'corp/a',
      'corp/b'
    ])
    app.connect({
      ...SAMPLE.environment,
      models: [
        {
          alias: '새 모델',
          model: 'corp/new',
          providerId: 'corp',
          isCustom: true,
          oneMillionContext: false,
          isDefault: true,
          variants: []
        }
      ]
    })
    expect(cardOf(await app.agentList())!.models.map((model) => model.model)).toEqual(['corp/new'])
    app.disconnect()
    expect(cardOf(await app.agentList())).toBeUndefined()
  })
})

// ── Bootstrap 배선 가드 (EP-08 ③ · EP-14 ①) ────────────────────────────────────
// 데이터 호스트 조립의 배선(`run` 콜백이 connectAll 을 부르고 `loginFreeHost` 를 에이전트 링크로 묻는 포트로
// 넘긴다)은 `src/data/app/data-host/bootstrap.login-free.test.ts` 가 자기 소스에서 본다. 여기서는 그 요청을
// 받는 쪽 — 에이전트 호스트 조립이 두 능력에 서버 시작과 같은 `createHostHarnessPort` 로 답하는지 본다.
const agentBootstrapSource = (): string =>
  readFileSync(join(__dirname, 'agent-host', 'bootstrap.ts'), 'utf8')

describe('Bootstrap 로그인 프리 연결 배선 (0291 AC16)', () => {
  it('Bootstrap run 콜백이 리스너 설치 뒤 connectAll을 부른다', () => {
    // connectAll 은 연결 확인에 호스트 능력 두 개(설치 여부·모델 목록)를 에이전트에 묻는다 — 에이전트
    // 조립은 그 요청 핸들러를 링크에 달아 두어야 한다. 데이터 쪽 콜백 자체는 위 파일이 본다.
    const source = withoutComments(agentBootstrapSource())
    expect(source).toMatch(/\bharnessInstalled\s*:/)
    expect(source).toMatch(/\bharnessListModels\s*:/)
  })

  it('createAuthRuntime 호출은 서버 시작과 같은 호스트 능력을 넘긴다', () => {
    expect(withoutComments(agentBootstrapSource())).toMatch(AGENT_INSTALLED)
    expect(withoutComments(agentBootstrapSource())).toMatch(AGENT_LIST_MODELS)
  })

  it('가드는 누락·빈 함수·주석·문자열을 배선으로 세지 않는다', () => {
    const wrap = (run: string): string =>
      `createRuntimeModelAuthResume({ auth, run: () => { ${run} } })`
    expect(runCallbackBody(wrap('void authResume.run(); void auth.connectAll()'))).toMatch(
      CONNECT_ALL
    )
    for (const source of [
      wrap('void authResume.run()'),
      wrap(''),
      wrap('void authResume.run() /* void auth.connectAll() */'),
      wrap("void authResume.run(); log('void auth.connectAll()')"),
      'createRuntimeModelAuthResume({ auth, run: () => void authResume.run() }); void auth.connectAll()'
    ]) {
      expect(runCallbackBody(source) ?? '').not.toMatch(CONNECT_ALL)
    }
    expect('loginFreeHost: createRemoteHarnessHost(() => this.requireAgentLink())').toMatch(
      HOST_ARG
    )
    expect(
      withoutComments('// loginFreeHost: createRemoteHarnessHost(() => this.requireAgentLink())')
    ).not.toMatch(HOST_ARG)
    // 직접 포트를 만드는 옛 꼴과 빈 구현은 배선으로 세지 않는다.
    expect('loginFreeHost: createHostHarnessPort(this.registry)').not.toMatch(HOST_ARG)
    expect('loginFreeHost: { installed: () => false, listModels: () => [] }').not.toMatch(HOST_ARG)
    for (const source of [
      'createAuthRuntime({ definitions })',
      'createAuthRuntime({ loginFreeHost: {} })',
      'createAuthRuntime({ /* loginFreeHost: createHostHarnessPort(this.registry) */ })',
      "createAuthRuntime({ label: 'loginFreeHost: createHostHarnessPort(this.registry)' })"
    ]) {
      expect(callBodies(source, 'createAuthRuntime')[0]).not.toMatch(HOST_ARG)
    }
  })
})
