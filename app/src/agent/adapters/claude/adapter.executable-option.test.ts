import { loadClaudeSdk } from './sdk'
// AC38 (0215 ΔV4 · EP-29) — 해석된 실행 파일 경로가 **두 query() 호출 모두**에 실린다.
//
// 해석기 자체는 claude-executable.test.ts 가 잠근다. 여기서 보는 것은 배선이다: 한쪽 스프레드가
// 빠지면 그 경로만 SDK 기본 해석으로 돌아가고, dev 에서는 같은 바이너리라 조용히 통과한 뒤
// 패키징에서만 asar spawn 실패로 터진다(0105 의 원래 버그). 두 슬롯을 각각 단언한다.

import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest'
import { randomUUID } from 'node:crypto'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Options } from '@anthropic-ai/claude-agent-sdk'
import { prepareHarnessConfig, type ResolvedHarnessSettings } from '../common/harness-config'
import type { RuntimeToolSnapshot } from '../../../data/adapters/common/runtime-tools'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'

// vi.mock 팩토리는 호이스팅되므로 sentinel 도 vi.hoisted 로 만든다.
// `live` 턴 안의 승인은 응답이 열린 뒤에만 묻는다 — 승인 시험은 `turnOpen` 을 켜서 어시스턴트 발화로 응답을 연 채 스트림을 붙잡는다.
const { SENTINEL, queryMock, turn } = vi.hoisted(() => ({
  SENTINEL: '/bundled/app.asar.unpacked/node_modules/@anthropic-ai/x/claude',
  turn: { open: false },
  queryMock: vi.fn((req: unknown) => {
    void req
    if (turn.open) {
      let end!: () => void
      const ended = new Promise<void>((resolve) => (end = resolve))
      const messages: unknown[] = [
        { type: 'assistant', message: { content: [{ type: 'text', text: '계획' }] } }
      ]
      let next = 0
      const iterable = {
        [Symbol.asyncIterator](): AsyncIterator<never> {
          return {
            next: async () => {
              if (next < messages.length) return { done: false, value: messages[next++] as never }
              await ended
              return { done: true, value: undefined as never }
            }
          }
        }
      } as AsyncIterable<never> & {
        setPermissionMode: () => void
        interrupt: () => void
        setModel: () => void
        close: () => void
      }
      iterable.setPermissionMode = vi.fn()
      iterable.interrupt = vi.fn(() => end())
      iterable.setModel = vi.fn()
      iterable.close = vi.fn(() => end())
      return iterable
    }
    const iterable = {
      [Symbol.asyncIterator](): AsyncIterator<never> {
        return { next: async () => ({ done: true, value: undefined as never }) }
      }
    } as AsyncIterable<never> & {
      setPermissionMode: () => void
      interrupt: () => void
      setModel: () => void
    }
    iterable.setPermissionMode = vi.fn()
    iterable.interrupt = vi.fn()
    iterable.setModel = vi.fn()
    return iterable
  })
}))

vi.mock('@anthropic-ai/claude-agent-sdk', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@anthropic-ai/claude-agent-sdk')>()),
  query: queryMock
}))
vi.mock('./executable', () => ({ resolveClaudeExecutable: () => SENTINEL }))

import { ClaudeAdapter } from './adapter'
import type { TurnRequest } from '../common/turn'
import { getTemporaryFilesPath } from '../../../node/infra/config/temp-path'
import { sendPrepared } from './prepared.testfixture'
import { acpApprovalClient } from '../common/acp-requests.testfixture'
import { tapProviderRecords } from '../common/acp-records.testfixture'

// Native catalog discovery must not read the developer's installed plugins.
const isolatedConfig = join(tmpdir(), `orcinus-orca-executable-config-${randomUUID()}`)
beforeEach(() => vi.stubEnv('CLAUDE_CONFIG_DIR', isolatedConfig))
afterEach(() => vi.unstubAllEnvs())

function optionsOfFirstCall(): Options {
  return (
    queryMock.mock.calls[0]?.[0] as {
      options: Options
    }
  ).options
}

describe('claudeExecutableOption 배선', () => {
  it('sendMessage 경로가 해석 결과를 SDK 로 넘긴다', async () => {
    queryMock.mockClear()
    const req: TurnRequest = {
      sessionId: null,
      text: 'hello',
      // workspace 가드가 cwd 를 루트로 요구한다(claude.cwd.test.ts 와 같은 최소 형태).
      cwd: '/ws/project',
      extensions: { skills: [] }
    }
    await sendPrepared(new ClaudeAdapter(), req)
    expect(optionsOfFirstCall().pathToClaudeCodeExecutable).toBe(SENTINEL)
  })

  it('complete(runCompletion) 경로도 같은 결과를 넘긴다', async () => {
    queryMock.mockClear()
    await new ClaudeAdapter().complete({ prompt: 'title please' })
    expect(optionsOfFirstCall().pathToClaudeCodeExecutable).toBe(SENTINEL)
  })
})

describe('Claude 공통 실행 옵션', () => {
  it.each(['work', 'code'])(
    'pins SDK internal temp for %s and completion despite broad env/settings overrides',
    async (kind) => {
      const root = getTemporaryFilesPath()
      const env = { PATH: '/fixture/bin', CLAUDE_CODE_TMPDIR: 'C:/wide-env', TMP: 'C:/os-temp' }
      const providerSettings: ResolvedHarnessSettings = {
        providerKey: 'fixture',
        provider: 'claude',
        sourceRevision: '1',
        settings: { env: { claude_code_tmpdir: 'C:/wide-settings', OTHER: 'preserve' } }
      }
      const adapter = new ClaudeAdapter()
      queryMock.mockClear()
      await sendPrepared(adapter, {
        sessionId: null,
        text: 'fixture',
        cwd: '/ws/project',
        env,
        providerSettings,
        extensions: {
          ...(kind === 'work' ? { agentProfileKey: 'work:fixture' } : {}),
          skills: []
        }
      })
      const conversation = optionsOfFirstCall()
      queryMock.mockClear()
      await adapter.complete({ prompt: 'title', env, providerSettings })
      for (const options of [conversation, optionsOfFirstCall()]) {
        expect(options.env).toMatchObject({
          CLAUDE_CODE_TMPDIR: root,
          PATH: '/fixture/bin',
          TMP: 'C:/os-temp'
        })
        expect(JSON.parse(options.settings as string).env).toEqual({
          CLAUDE_CODE_TMPDIR: root,
          OTHER: 'preserve'
        })
      }
      expect(conversation.additionalDirectories).toContain(root)
    }
  )
  it('the query SDK server receives the channel context and returns its receipt', async () => {
    queryMock.mockClear()
    const channelSignal = new AbortController().signal
    const runtimeTools: RuntimeToolSnapshot = {
      revision: 1,
      servers: new Map([
        [
          'records',
          {
            descriptor: {
              id: 'records',
              connectorId: 'fixture',
              tools: [{ name: 'lookup', description: 'lookup' }]
            },
            implementations: [
              {
                name: 'lookup',
                inputSchema: {},
                handler: async (_input, context) => ({
                  content: [
                    {
                      type: 'text',
                      text:
                        context && !('scope' in context)
                          ? await context.waitForSession(context.getSignal())
                          : 'missing'
                    }
                  ]
                })
              }
            ]
          }
        ]
      ])
    }
    const live = await sendPrepared(new ClaudeAdapter(), {
      sessionId: null,
      text: 'hello',
      cwd: '/ws/project',
      extensions: { skills: [], runtimeTools },
      runtimeToolContext: {
        cwd: '/ws/project',
        extraDirs: [],
        getSignal: () => channelSignal,
        waitForSession: async () => 'confirmed-session'
      }
    })
    const config = optionsOfFirstCall().mcpServers!.records
    if (config.type !== 'sdk') throw new Error('expected SDK server')
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair()
    await config.instance.connect(serverTransport)
    const client = new Client({ name: 'query-fixture', version: '1' })
    try {
      await client.connect(clientTransport)
      const result = await client.callTool({ name: 'lookup', arguments: {} })
      expect(result.content).toEqual([{ type: 'text', text: 'confirmed-session' }])
    } finally {
      await client.close()
      live.close()
    }
  })

  it('대화 query는 plugin과 메모리 도구를 계속 소비한다', async () => {
    const pluginRoot = mkdtempSync(join(tmpdir(), 'orcinus-orca-query-plugin-'))
    try {
      mkdirSync(join(pluginRoot, '.claude-plugin'))
      writeFileSync(join(pluginRoot, '.claude-plugin', 'plugin.json'), '{"name":"fixture"}')
      const runtimeTools: RuntimeToolSnapshot = {
        revision: 1,
        servers: new Map([
          [
            'records',
            {
              descriptor: {
                id: 'records',
                connectorId: 'fixture',
                tools: [{ name: 'lookup', description: 'Read records' }]
              },
              implementations: [
                {
                  name: 'lookup',
                  inputSchema: {},
                  handler: async () => ({ content: [{ type: 'text', text: 'fixture' }] })
                }
              ]
            }
          ]
        ])
      }
      queryMock.mockClear()
      await sendPrepared(new ClaudeAdapter(), {
        sessionId: null,
        text: 'hello',
        cwd: '/ws/project',
        env: { CLAUDE_CONFIG_DIR: join(pluginRoot, 'isolated-config') },
        extensions: {
          skills: [],
          pluginRoots: [pluginRoot],
          runtimeTools
        }
      })
      const options = optionsOfFirstCall()
      expect(options.plugins).toEqual([{ type: 'local', path: pluginRoot }])
      expect(options.mcpServers?.records).toMatchObject({ type: 'sdk', name: 'records' })
    } finally {
      rmSync(pluginRoot, { recursive: true, force: true })
    }
  })

  it.each([undefined, {}, { env: { API_KEY: 'fixture' }, model: 'fixture-model' }])(
    'complete/send가 공통 settings/env/source와 대화 전용 스타일·도구 정책을 보존한다: %j',
    async (settings) => {
      const providerSettings: ResolvedHarnessSettings | undefined = settings
        ? { providerKey: 'fixture', provider: 'claude', sourceRevision: '1', settings }
        : undefined
      const env = settings
        ? { PATH: '/fixture/bin', APP_VALUE: 'fixture', CLAUDE_CONFIG_DIR: isolatedConfig }
        : undefined
      const adapter = new ClaudeAdapter()
      queryMock.mockClear()
      await adapter.complete({ prompt: 'title', providerSettings, env })
      const completion = optionsOfFirstCall()
      queryMock.mockClear()
      await sendPrepared(adapter, {
        sessionId: null,
        text: 'hello',
        cwd: '/ws/project',
        providerSettings,
        env,
        extensions: { skills: [] }
      })
      const conversation = optionsOfFirstCall()
      for (const options of [completion, conversation]) {
        expect(options.settingSources).toEqual(['project', 'local'])
        const root = getTemporaryFilesPath()
        if (env)
          expect(options.env).toEqual({
            CLAUDE_CODE_USE_POWERSHELL_TOOL: '1',
            // 0342 D-004 — 사용자 값이 없으면 complete·send 두 경로 모두 모르는 모델 창 200K 를 넣는다.
            CLAUDE_CODE_MAX_CONTEXT_TOKENS: '200000',
            ...env,
            CLAUDE_CODE_TMPDIR: root
          })
        else {
          expect(options.env?.CLAUDE_CODE_TMPDIR).toBe(root)
          expect(options.env?.CLAUDE_CODE_MAX_CONTEXT_TOKENS).toBe('200000')
          expect(
            Object.entries(process.env).every(
              ([key, value]) =>
                key.toUpperCase() === 'CLAUDE_CODE_TMPDIR' || options.env?.[key] === value
            )
          ).toBe(true)
        }
        expect(JSON.parse(options.settings as string)).toEqual({
          skipWebFetchPreflight: true,
          ...settings,
          ...(options === conversation ? { outputStyle: 'Concise' } : {}),
          env: {
            ...(env
              ? settings?.env
              : {
                  CLAUDE_CODE_USE_POWERSHELL_TOOL:
                    process.env.CLAUDE_CODE_USE_POWERSHELL_TOOL ?? '1'
                }),
            CLAUDE_CODE_TMPDIR: root
          }
        })
      }
      expect(completion.tools).toEqual([])
      expect(completion.allowedTools).toEqual([])
      expect(completion.maxTurns).toBe(1)
      expect(completion.persistSession).toBe(false)
      expect(completion).not.toHaveProperty('hooks')
      expect(completion).not.toHaveProperty('plugins')
      expect(completion).not.toHaveProperty('mcpServers')
      expect(conversation).not.toHaveProperty('maxTurns')
      expect(conversation).not.toHaveProperty('persistSession')
      expect(conversation.hooks?.PreToolUse).toBeDefined()
      expect(conversation.hooks?.Stop).toBeDefined()
      expect(conversation).not.toHaveProperty('allowedTools')
      expect(conversation).not.toHaveProperty('tools')
      expect(conversation.disallowedTools).toEqual(['WebSearch'])
    }
  )

  it.each(['work', 'code'])(
    '%s 대화는 도구 노출과 PowerShell 승인 정책을 분리한다',
    async (kind) => {
      const requestApproval = vi
        .fn()
        .mockResolvedValueOnce({ behavior: 'allow', updatedInput: { command: 'approved command' } })
        .mockResolvedValueOnce({ behavior: 'deny', message: 'fixture deny' })
      queryMock.mockClear()
      turn.open = true
      const live = await sendPrepared(new ClaudeAdapter(), {
        sessionId: 'fixture-session',
        text: 'hello',
        cwd: '/ws/project',
        extensions: {
          ...(kind === 'work' ? { agentProfileKey: 'work:fixture' } : {}),
          skills: []
        }
      })
      const tap = await tapProviderRecords(live, undefined, acpApprovalClient(requestApproval))
      await vi.waitFor(() => {
        if (!tap.updates.some((u) => u.update.sessionUpdate === 'agent_message')) {
          throw new Error('response not yet open')
        }
      })
      turn.open = false
      const options = optionsOfFirstCall()
      expect(options).not.toHaveProperty('allowedTools')
      expect(options).not.toHaveProperty('tools')
      expect(options.disallowedTools).toEqual(['WebSearch'])
      const input = { command: "Set-Content -LiteralPath 'output.txt' -Value 'fixture'" }
      const context = {
        signal: new AbortController().signal,
        toolUseID: 'fixture-call',
        requestId: 'fixture-request'
      }
      expect(await options.canUseTool!('PowerShell', input, context)).toEqual({
        behavior: 'allow',
        updatedInput: { command: 'approved command' }
      })
      expect(
        await options.canUseTool!('PowerShell', input, {
          ...context,
          requestId: 'second-request',
          toolUseID: 'second-call'
        })
      ).toEqual({
        behavior: 'deny',
        message: 'fixture deny'
      })
      expect(requestApproval).toHaveBeenCalledTimes(2)
      expect(requestApproval).toHaveBeenCalledWith(
        {
          kind: 'tool_approval',
          toolName: 'PowerShell',
          input,
          providerRequest: {
            generation: expect.any(String),
            toolUseId: 'fixture-call',
            requestId: 'fixture-request'
          }
        },
        // 요청의 취소 신호는 ACP 요청마다 새로 만들어진다 — 같은 객체가 아니라 신호 자체여야 한다.
        expect.any(AbortSignal)
      )
    }
  )

  it.each(['process', 'app', 'provider', 'runtime', 'custom'])(
    '%s의 명시 env를 실제 설정 조립부터 query까지 보존한다',
    async (highest) => {
      const layers = ['process', 'app', 'provider', 'runtime', 'custom']
      const values = layers.map((layer, index) => {
        const env: Record<string, string> = {}
        if (index <= layers.indexOf(highest)) {
          env.CLAUDE_CODE_USE_POWERSHELL_TOOL = layer === highest ? '0' : '1'
        }
        return env
      })
      const settings = { env: values[2], skipWebFetchPreflight: false }
      const prepared = prepareHarnessConfig({
        config: {
          key: 'fixture',
          harnessId: 'claude',
          modelProviderId: 'fixture',
          settings: { providerKey: 'fixture', provider: 'claude', sourceRevision: '1', settings },
          runtimeEnv: values[3]
        },
        baseEnv: () => ({ PATH: '/fixture/bin', CLAUDE_CONFIG_DIR: isolatedConfig, ...values[0] }),
        appEnv: { APP_VALUE: 'fixture', ...values[1] },
        customEnv: () => values[4]
      })
      queryMock.mockClear()
      await sendPrepared(new ClaudeAdapter(), {
        sessionId: null,
        text: 'hello',
        cwd: '/ws/project',
        ...prepared,
        extensions: { skills: [] }
      })
      const options = optionsOfFirstCall()
      expect(options.env?.CLAUDE_CODE_USE_POWERSHELL_TOOL).toBe('0')
      expect(JSON.parse(options.settings as string)).toEqual({
        skipWebFetchPreflight: false,
        outputStyle: 'Concise',
        env: { CLAUDE_CODE_TMPDIR: getTemporaryFilesPath() }
      })
      expect(settings.env).toBe(values[2])
    }
  )
})

// 0261 AC3 · EP-01 — bypass 가용성 플래그는 **시작 모드를 명시한 대화 spawn 에만** 실린다(D-001·D-004).
// 이 플래그가 빠지면 default 등으로 시작한 장수명 채널의 라이브 bypass 전환을 CLI 가 거부한다
// (`…not launched with --dangerously-skip-permissions`). 형제 슬롯(대화 ↔ 제목 complete)은 계약이 달라
// 두 query 를 각각 단언한다.
describe('allowDangerouslySkipPermissions (0261 AC3 · EP-01)', () => {
  const base: TurnRequest = {
    sessionId: null,
    text: 'hello',
    cwd: '/ws/project',
    extensions: { skills: [] }
  }

  it.each([
    ['default', 'default'],
    ['bypass', 'bypassPermissions']
  ] as const)('대화 query 는 명시 모드(%s)와 함께 플래그를 싣는다', async (mode, sdk) => {
    queryMock.mockClear()
    await sendPrepared(new ClaudeAdapter(), { ...base, permissionMode: mode })
    const options = optionsOfFirstCall()
    expect(options.permissionMode).toBe(sdk)
    expect(options.allowDangerouslySkipPermissions).toBe(true)
  })

  it('모드를 명시하지 않은 대화 query 는 플래그도 싣지 않는다', async () => {
    queryMock.mockClear()
    await sendPrepared(new ClaudeAdapter(), base)
    const options = optionsOfFirstCall()
    expect(options).not.toHaveProperty('permissionMode')
    expect(options).not.toHaveProperty('allowDangerouslySkipPermissions')
  })

  it('제목 생성 complete() 는 플래그를 싣지 않는다', async () => {
    queryMock.mockClear()
    await new ClaudeAdapter().complete({ prompt: 'title please' })
    expect(optionsOfFirstCall()).not.toHaveProperty('allowDangerouslySkipPermissions')
  })
})

it('passes an external MCP selected outside the bundle even without runtime tools (0333 E3 · §9.2-5)', async () => {
  queryMock.mockClear()
  const external = { type: 'http' as const, url: 'https://external.test/mcp' }
  // 선택 MCP 가 확인될 때까지 첫 입력은 붙잡히므로 입력 수락을 기다리지 않고 준비 → 턴 시작만 한다.
  const adapter = new ClaudeAdapter({ global: () => ({ 'managed:user:ext': true }) })
  const req: TurnRequest = {
    sessionId: null,
    text: 'hello',
    cwd: '/ws/project',
    extensions: {
      skills: [],
      managedMcp: {
        revision: 1,
        users: {},
        definitions: { ext: external },
        desired: { ext: false },
        plugins: new Map()
      }
    }
  }
  const prepared = await adapter.prepareTurn?.(req, new AbortController().signal)
  adapter.sendMessage(prepared === undefined ? req : { ...req, prepared })
  expect(optionsOfFirstCall().mcpServers).toMatchObject({ 'plugin:orcinus-orca:ext': external })
})

// Exercise the warm channel path; sdk.test.ts covers the cold import boundary.
await loadClaudeSdk()
