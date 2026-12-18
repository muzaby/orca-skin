import { loadClaudeSdk } from './sdk'
import { nativePluginId } from './configured-resources'
// 0212 r3 — **어댑터 → SDK 제어 홉의 인자 충실도**(AC25 production path 의 마지막 화살표).
//
// `SessionRuntime.backgroundTask` 가 부르는 포트의 실제 구현이 여기다. 상위 홉을 전부 잠가도
// 이 람다가 인자를 흘리면 다른 태스크가 백그라운드로 간다 — verify r2 가 §10 EP-14 의
// `실패 의미` 로 적은 상태다. 재측정(2026-09-02): `handle.backgroundTasks(toolUseId + '-x')`
// 로 오염시켜도 2798케이스가 전건 초록이었다.
//
// 이 파일이 없으면 `claude.ts:503-507` 세 줄의 인자 전달을 보는 단언이 0이 된다.

import type {
  McpServerStatus,
  SDKControlSetPermissionModeResponse,
  SDKMessage
} from '@anthropic-ai/claude-agent-sdk'
import { randomUUID } from 'node:crypto'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { queryMock, control, messages } = vi.hoisted(() => {
  const messages: SDKMessage[] = []
  const control = {
    mcpServerStatus: vi.fn(async (): Promise<McpServerStatus[]> => [
      { name: 'native-A', status: 'connected' }
    ]),
    toggleMcpServer: vi.fn<(name: string, enabled: boolean) => Promise<void>>(async () => {}),
    setModel: vi.fn(async () => {}),
    stopTask: vi.fn(async () => {}),
    backgroundTasks: vi.fn(async () => true),
    // SDK 0.3.337 반환형 — 응답({ mode? })이나 undefined(0342 D-005).
    setPermissionMode: vi.fn(
      async (): Promise<SDKControlSetPermissionModeResponse | undefined> => undefined
    ),
    interrupt: vi.fn(async () => undefined)
  }
  return {
    control,
    messages,
    queryMock: vi.fn(() => {
      const iterable = {
        async *[Symbol.asyncIterator]() {
          await acpStreamGate()
          for (const message of messages) yield message
        },
        ...control
      }
      return iterable as unknown as AsyncIterable<never>
    })
  }
})

vi.mock('@anthropic-ai/claude-agent-sdk', async (original) => ({
  ...(await original<typeof import('@anthropic-ai/claude-agent-sdk')>()),
  query: queryMock
}))

import type { TurnRequest } from '../common/turn'
import { ClaudeAdapter } from './adapter'
import { sendPrepared } from './prepared.testfixture'
import { acpStreamGate, startHeldAcpTurn } from '../common/acp-records.testfixture'

const isolatedConfig = join(tmpdir(), `orcinus-orca-live-control-config-${randomUUID()}`)
beforeEach(() => vi.stubEnv('CLAUDE_CONFIG_DIR', isolatedConfig))
afterEach(() => vi.unstubAllEnvs())

const baseReq = (): TurnRequest => ({
  sessionId: null,
  text: 'hello',
  cwd: '/tmp',
  extensions: { skills: [] }
})

describe('ClaudeAdapter — live 제어 위임의 인자 (0212 AC25 경로 끝)', () => {
  it('converts every normalized live permission mode at the native SDK boundary', async () => {
    control.setPermissionMode.mockClear()
    const live = await sendPrepared(new ClaudeAdapter(), baseReq())
    for (const mode of [
      'default',
      'accept_edits',
      'plan',
      'dont_ask',
      'bypass',
      'auto_classified'
    ] as const) {
      await live.setPermissionMode(mode)
    }
    expect(control.setPermissionMode.mock.calls).toEqual([
      ['default'],
      ['acceptEdits'],
      ['plan'],
      ['dontAsk'],
      ['bypassPermissions'],
      ['auto']
    ])
    live.close()
  })
  // 0342 D-005 — SDK 응답({ mode })은 버리고 `undefined` 로 끝난다. 응답 값은 기본(undefined)과 다르게 준다.
  it('setPermissionMode 는 SDK 응답을 버리고 undefined 로 끝난다', async () => {
    control.setPermissionMode.mockClear()
    control.setPermissionMode.mockResolvedValueOnce({ mode: 'plan' })
    const live = await sendPrepared(new ClaudeAdapter(), baseReq())
    await expect(live.setPermissionMode('plan')).resolves.toBeUndefined()
    expect(control.setPermissionMode.mock.calls).toEqual([['plan']])
    live.close()
  })

  it('setPermissionMode 는 SDK 거부를 같은 오류로 전파한다', async () => {
    control.setPermissionMode.mockClear()
    const refused = new Error('permission mode refused')
    control.setPermissionMode.mockRejectedValueOnce(refused)
    const live = await sendPrepared(new ClaudeAdapter(), baseReq())
    await expect(live.setPermissionMode('bypass')).rejects.toBe(refused)
    expect(control.setPermissionMode.mock.calls).toEqual([['bypassPermissions']])
    live.close()
  })

  // 두 번 부르고 값을 다르게 준다 — 한 번이면 인자를 상수로 굳힌 위임도 통과한다.
  it('backgroundTask 는 받은 toolUseId 로 SDK backgroundTasks 를 부르고 반환을 그대로 돌려준다', async () => {
    const live = await sendPrepared(new ClaudeAdapter(), baseReq())

    expect(await live.backgroundTask('use1')).toBe(true)
    expect(await live.backgroundTask('use2')).toBe(true)

    expect(control.backgroundTasks.mock.calls).toEqual([['use1'], ['use2']])
  })

  it('stopTask·setModel 도 받은 값을 그대로 넘긴다 — 같은 형상의 형제 위임이다', async () => {
    const live = await sendPrepared(new ClaudeAdapter(), baseReq())

    await live.stopTask('task-1')
    await live.stopTask('task-2')
    await live.setModel('opus')
    await live.setModel('sonnet')

    expect(control.stopTask.mock.calls).toEqual([['task-1'], ['task-2']])
    expect(control.setModel.mock.calls).toEqual([['opus'], ['sonnet']])
  })
})

it('wires native status, loaded plugins, injected exclusions and read-only MCP guards to the Query', async () => {
  control.toggleMcpServer.mockClear()
  messages.push({
    type: 'system',
    subtype: 'init',
    session_id: 'native-session',
    uuid: 'init-id',
    tools: [],
    slash_commands: ['native-plugin:review', 'orcinus-orca:internal'],
    mcp_servers: [],
    plugins: [
      { name: 'native-plugin', path: '/native' },
      { name: 'orcinus-orca', path: '/injected' }
    ]
  } as unknown as SDKMessage)
  const request = baseReq()
  request.extensions.pluginRoots = ['/injected']
  request.extensions.runtimeTools = {
    revision: 1,
    servers: new Map([
      [
        'runtime-A',
        { descriptor: { id: 'runtime-A', connectorId: 'fixture', tools: [] }, implementations: [] }
      ]
    ])
  }
  control.mcpServerStatus.mockResolvedValueOnce([
    { name: 'native-A', status: 'connected' },
    { name: 'runtime-A', status: 'connected' }
  ])
  const held = await startHeldAcpTurn(new ClaudeAdapter(), request)
  const live = held.live
  // init 이 연결 상태를 정한다 — 스트림이 끝날 때까지 기다리면 init 처리는 끝나 있다(배치 순회 대신).
  try {
    await held.collect()
    const result = await live.nativeResources?.()
    expect(result).toEqual({
      state: 'connected',
      generation: live.providerGeneration,
      commands: [
        { name: 'native-plugin:review', description: '', argumentHint: '', source: 'plugin' }
      ],
      items: [
        {
          id: 'native-A',
          name: 'native-A',
          kind: 'mcp',
          status: 'connected',
          enabled: true,
          canToggle: false
        },
        {
          id: nativePluginId('/native'),
          name: 'native-plugin',
          kind: 'plugin',
          status: 'enabled',
          enabled: true,
          canToggle: false
        }
      ]
    })
    expect(control.toggleMcpServer).not.toHaveBeenCalled()
  } finally {
    live.close()
    messages.length = 0
  }
})

// Exercise the warm channel path; sdk.test.ts covers the cold import boundary.
await loadClaudeSdk()
