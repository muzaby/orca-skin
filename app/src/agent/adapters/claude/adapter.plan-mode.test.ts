import { loadClaudeSdk } from './sdk'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import type { HookCallback, Options, PermissionResult } from '@anthropic-ai/claude-agent-sdk'
import { acpApprovalClient } from '../common/acp-requests.testfixture'

const fixture = vi.hoisted(() => ({
  options: undefined as unknown,
  steps: [] as (() => Promise<unknown>)[]
}))
vi.mock('@anthropic-ai/claude-agent-sdk', () => ({
  query: vi.fn(({ options }) => {
    fixture.options = options
    return {
      async *[Symbol.asyncIterator]() {
        await acpStreamGate()
        // 승인은 응답이 열린 뒤에만 묻는다 — 첫 단계 앞에 본문 한 줄로 응답을 연다(수명 기계 규칙).
        yield { type: 'assistant', session_id: 's', message: { content: [] } }
        for (const step of fixture.steps) {
          const message = await step()
          if (message) yield message
        }
      },
      close: vi.fn(),
      interrupt: vi.fn(),
      setPermissionMode: vi.fn(),
      setModel: vi.fn()
    }
  })
}))
import { ClaudeAdapter, makeCanUseTool } from './adapter'
import type { ApprovalResolution, PermissionAction } from '../../../shared/ipc'
import { NORMALIZED_MODES } from '../../../shared/permission-mode'
import { toClaudePermissionMode } from '../../shared/harnesses/claude/permission-mode'
import { acpStreamGate, startHeldAcpTurn } from '../common/acp-records.testfixture'
import type { AcpSessionUpdate } from '../../../shared/acp/v2'

const roots: string[] = []
afterEach(async () => {
  for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true })
  fixture.steps.length = 0
})
const options = (): Options => fixture.options as Options
const signal = (): AbortSignal => new AbortController().signal
function call(
  id: string,
  input: Record<string, unknown>,
  agentID?: string
): Promise<PermissionResult | null> {
  return options().canUseTool!('ExitPlanMode', input, {
    signal: signal(),
    requestId: `request-${id}`,
    toolUseID: id,
    ...(agentID ? { agentID } : {})
  } as never)
}
async function hook(
  event: 'PostToolUse' | 'Stop',
  value: Record<string, unknown> = {}
): Promise<void> {
  for (const matcher of options().hooks?.[event] ?? []) {
    if (matcher.matcher && !new RegExp(matcher.matcher).test(String(value.tool_name))) continue
    for (const callback of matcher.hooks as HookCallback[])
      await callback({ hook_event_name: event, ...value } as never, undefined, { signal: signal() })
  }
}
const assistant = (
  id: string,
  name: string,
  input: unknown,
  child = false
): Record<string, unknown> => ({
  type: 'assistant',
  session_id: 's',
  uuid: `message-${id}`,
  ...(child ? { parent_tool_use_id: 'agent-call' } : {}),
  message: { content: [{ type: 'tool_use', id, name, input }] }
})
async function setup(
  resolution: ApprovalResolution = { behavior: 'allow' },
  getMainApprovalSignal?: () => AbortSignal | undefined
): Promise<{
  plans: string
  actions: PermissionAction[]
  modes: unknown[][]
  approvalSignals: (AbortSignal | undefined)[]
  events: AcpSessionUpdate[]
  consume: () => Promise<void>
}> {
  const root = await mkdtemp(path.join(tmpdir(), 'orcinus-orca-plan-mode-'))
  roots.push(root)
  const plans = path.join(root, 'plans')
  await mkdir(plans)
  const actions: PermissionAction[] = []
  const modes: unknown[][] = []
  const approvalSignals: (AbortSignal | undefined)[] = []
  // 받은 ACP 갱신을 차례대로 모은다 — 스트림은 연결과 initialize 가 끝난 뒤에 흐른다(잡힌 턴, 승인 응답도 같은 연결).
  const events: AcpSessionUpdate[] = []
  const held = await startHeldAcpTurn(new ClaudeAdapter(), {
    sessionId: 's',
    text: 'plan',
    cwd: root,
    env: { CLAUDE_CONFIG_DIR: root },
    extensions: { skills: [] },
    getMainApprovalSignal,
    onPermissionModeChanged: (sid, mode) => modes.push([sid, mode])
  } as never)
  const live = held.live
  // 단계는 `consume` 전에 밀린다 — 수집기는 그때 붙여 스트림을 흘린다.
  const attach = (): Promise<unknown> =>
    held.attach(
      ({ update }) => void events.push(update as AcpSessionUpdate),
      acpApprovalClient(async (action, approvalSignal) => {
        actions.push(action)
        approvalSignals.push(approvalSignal)
        return resolution
      })
    )
  return {
    plans,
    actions,
    modes,
    approvalSignals,
    events,
    consume: async () => {
      try {
        await attach()
        await held.collect()
      } finally {
        live.close()
      }
    }
  }
}

// ACP 판정 — 도구 시작·완료는 같은 `tool_call_update` 의 상태로 낸다(acp-content).
const toolStarted = (events: AcpSessionUpdate[], id?: string): AcpSessionUpdate | undefined =>
  events.find(
    (e) =>
      e.sessionUpdate === 'tool_call_update' &&
      e.status === 'in_progress' &&
      (id === undefined || e.toolCallId === id)
  )
const toolCompleted = (events: AcpSessionUpdate[], id: string): AcpSessionUpdate | undefined =>
  events.find(
    (e) => e.sessionUpdate === 'tool_call_update' && e.status === 'completed' && e.toolCallId === id
  )
const errorIdle = (events: AcpSessionUpdate[]): AcpSessionUpdate[] =>
  events.filter(
    (e) => e.sessionUpdate === 'state_update' && e.state === 'idle' && e.stopReason === 'error'
  )
const sessionPatches = (events: AcpSessionUpdate[]): AcpSessionUpdate[] =>
  events.filter((e) => e.sessionUpdate === 'session_info_update')

describe('0249 plan mode callback and handler paths', () => {
  it('actual query factory forwards main approval scope and never reads the getter for child calls', async () => {
    const main = new AbortController()
    const next = new AbortController()
    let current = main.signal
    const getMainApprovalSignal = vi.fn(() => current)
    const f = await setup({ behavior: 'allow' }, getMainApprovalSignal)
    fixture.steps.push(
      async () => ({
        type: 'system',
        subtype: 'task_started',
        task_id: 'live-child',
        tool_use_id: 'agent-live'
      }),
      async () => {
        expect((await call('first-main', { plan: '# First' }))?.behavior).toBe('allow')
        expect(getMainApprovalSignal).toHaveBeenCalledOnce()
        expect(f.approvalSignals[0]).toBeInstanceOf(AbortSignal)
        expect(f.approvalSignals[0]!.aborted).toBe(false)
        main.abort()
        // main 이 거둔 뒤의 main 승인은 묻지 않고 거부한다(대기 중 취소의 와이어 신호는 acp-requests 시험이 본다).
        expect((await call('cancelled-main', {}))?.behavior).toBe('deny')
        expect(f.actions).toHaveLength(1)
        current = next.signal
        expect((await call('next-main', { plan: '# Next' }))?.behavior).toBe('allow')
        expect(getMainApprovalSignal).toHaveBeenCalledTimes(3)
        const sdk = new AbortController()
        expect(
          (
            await options().canUseTool!('ExitPlanMode', { plan: '# Child' }, {
              signal: sdk.signal,
              requestId: 'child',
              toolUseID: 'child',
              agentID: 'live-child'
            } as never)
          )?.behavior
        ).toBe('allow')
        expect(getMainApprovalSignal).toHaveBeenCalledTimes(3)
        // 승인 신호는 와이어를 건너 받는 쪽의 신호다 — 같은 객체가 아니고, 취소는 `$/cancel_request` 로 전해진다.
        expect(f.approvalSignals.at(-1)).toBeInstanceOf(AbortSignal)
        expect(f.actions).toHaveLength(3)
      }
    )
    await f.consume()
    // SDK iterator 안의 assertion은 adapter가 오류 이벤트로 정규화할 수 있다.
    // 소비가 끝난 테스트 경계에서도 query 배선과 전체 callback 진행을 검증한다.
    expect(errorIdle(f.events)).toEqual([])
    expect(getMainApprovalSignal).toHaveBeenCalledTimes(3)
    expect(f.actions).toHaveLength(3)
  })
  it('started reads available data; the approval callback re-reads the later authoritative file', async () => {
    const f = await setup()
    const file = path.join(f.plans, 'current.md')
    const raw = { allowedPrompts: [{ tool: 'Bash', prompt: '빌드한다' }] }
    let result: PermissionResult | null | undefined
    fixture.steps.push(
      async () => {
        await writeFile(file, '# Before')
        await hook('PostToolUse', {
          tool_name: 'Write',
          tool_input: { file_path: file },
          tool_response: {}
        })
        return assistant('exit', 'ExitPlanMode', raw)
      },
      async () => {
        // 도구 시작 갱신은 이 단계보다 뒤에 도착할 수 있다 — 도착을 기다린다.
        await vi.waitFor(() =>
          expect(toolStarted(f.events)).toMatchObject({
            rawInput: { ...raw, plan: '# Before', planFilePath: file }
          })
        )
        await writeFile(file, '# At approval')
        result = await call('exit', raw)
      }
    )
    await f.consume()
    expect(f.actions[0]).toMatchObject({
      kind: 'plan_review',
      request: { plan: '# At approval' },
      input: { ...raw, plan: '# At approval', planFilePath: file },
      providerRequest: { toolUseId: 'exit' }
    })
    expect(result).toMatchObject({ updatedInput: f.actions[0].input })
    expect(raw).not.toHaveProperty('plan')
  })
  it('callback before started preserves identity and duplicate request promise; Stop resets new calls', async () => {
    const f = await setup()
    const file = path.join(f.plans, 'reviewed.md')
    const raw = { allowedPrompts: [] }
    fixture.steps.push(
      async () => {
        await writeFile(file, '# Reviewed')
        await hook('PostToolUse', {
          tool_name: 'Write',
          tool_input: { file_path: file },
          tool_response: {}
        })
        const first = call('old', raw)
        const duplicate = call('old', raw)
        expect(first).toBe(duplicate)
        await first
        await hook('Stop')
        return assistant('old', 'ExitPlanMode', raw)
      },
      async () => {
        await call('new', raw)
        return assistant('new', 'ExitPlanMode', raw)
      }
    )
    await f.consume()
    expect(f.actions).toHaveLength(2)
    expect(f.actions[0].input).toEqual({ ...raw, plan: '# Reviewed', planFilePath: file })
    expect(f.actions[1].input).toBe(raw)
    expect(f.actions[1]).toMatchObject({ request: { plan: '' } })
  })
  it.each([{ behavior: 'deny' }, { behavior: 'deny', message: '수정' }] as const)(
    'retains reviewed canonical input for deny/revise %j',
    async (resolution) => {
      const f = await setup(resolution)
      const file = path.join(f.plans, 'denied.md')
      let result: PermissionResult | null | undefined
      fixture.steps.push(async () => {
        await writeFile(file, '# Reviewed')
        result = await call('denied', { planFilePath: file, extra: true })
      })
      await f.consume()
      expect(f.actions[0].input).toEqual({ planFilePath: file, plan: '# Reviewed', extra: true })
      expect(result).toMatchObject({ behavior: 'deny' })
      expect(result).not.toHaveProperty('updatedPermissions')
    }
  )
  it('child input and Enter/result contracts remain independent of the main plan file', async () => {
    const f = await setup()
    const file = path.join(f.plans, 'main.md')
    const childInput = { allowedPrompts: [] }
    const enterInput = {}
    fixture.steps.push(
      async () => ({
        type: 'system',
        subtype: 'task_started',
        task_id: 'child',
        tool_use_id: 'agent-call'
      }),
      async () => {
        await writeFile(file, '# Main only')
        await hook('PostToolUse', {
          tool_name: 'Write',
          tool_input: { file_path: file },
          tool_response: {}
        })
        const childResult = await call('child', childInput, 'child')
        expect(childResult).toMatchObject({ updatedInput: childInput })
        expect(childResult).not.toHaveProperty('updatedPermissions')
        expect(
          await options().canUseTool!('EnterPlanMode', enterInput, { signal: signal() } as never)
        ).toMatchObject({ behavior: 'allow', updatedInput: enterInput })
        return assistant('child', 'ExitPlanMode', childInput, true)
      },
      async () => assistant('enter', 'EnterPlanMode', enterInput),
      async () => ({
        type: 'user',
        session_id: 's',
        uuid: 'enter-result',
        message: {
          content: [{ type: 'tool_result', tool_use_id: 'enter', content: 'Entered plan mode' }]
        },
        tool_use_result: { message: 'Entered plan mode' }
      }),
      async () => assistant('exit-main', 'ExitPlanMode', {}),
      async () => ({
        type: 'user',
        session_id: 's',
        uuid: 'exit-result',
        message: {
          content: [{ type: 'tool_result', tool_use_id: 'exit-main', content: '# Main only' }]
        },
        tool_use_result: { plan: '# Main only', filePath: file, planWasEdited: false }
      })
    )
    await f.consume()
    expect(f.actions[0]).toMatchObject({ request: { plan: '' }, input: childInput })
    expect(f.actions[0].input).toBe(childInput)
    // 하위 세션 귀속은 갱신의 sessionId 가 싣는다(acp-content) — 몸통 판정은 입력 · 결과만 본다.
    expect(toolStarted(f.events, 'child')).toMatchObject({ rawInput: childInput })
    expect(toolStarted(f.events, 'enter')).toMatchObject({ rawInput: {} })
    expect(toolCompleted(f.events, 'enter')).toMatchObject({
      _meta: expect.objectContaining({
        'com.orcinus-orca/structuredOutput': expect.objectContaining({
          message: 'Entered plan mode'
        })
      })
    })
    expect(toolCompleted(f.events, 'exit-main')).toMatchObject({
      _meta: expect.objectContaining({
        'com.orcinus-orca/structuredOutput': expect.objectContaining({
          plan: '# Main only',
          filePath: file
        })
      })
    })
  })
  it('child callback never asks for main files or narrative even without provider request metadata', async () => {
    const getPlanFiles = vi.fn()
    const getPlanNarrative = vi.fn()
    const request = vi.fn().mockResolvedValue({ behavior: 'allow' })
    const input = { plan: '# Child own' }
    const canUse = makeCanUseTool(request, { getPlanFiles, getPlanNarrative })
    const result = await canUse('ExitPlanMode', input, {
      signal: signal(),
      agentID: 'child'
    } as never)
    expect(result).toMatchObject({ updatedInput: input })
    expect(getPlanFiles).not.toHaveBeenCalled()
    expect(getPlanNarrative).not.toHaveBeenCalled()
    expect(request.mock.calls[0][0].request.plan).toBe('# Child own')
  })
  it('only actual main live init/status mode reports reach the observer', async () => {
    const f = await setup()
    fixture.steps.push(async () => ({
      type: 'system',
      subtype: 'init',
      session_id: 's',
      permissionMode: 'plan'
    }))
    for (const mode of NORMALIZED_MODES)
      fixture.steps.push(async () => ({
        type: 'system',
        subtype: 'status',
        session_id: 's',
        status: null,
        permissionMode: toClaudePermissionMode(mode)
      }))
    for (const overrides of [
      { permissionMode: 'unknown' },
      {},
      { permissionMode: 'plan', isReplay: true },
      { permissionMode: 'plan', parent_tool_use_id: 'child' },
      { permissionMode: 'plan', agent_id: 'child' },
      { permissionMode: 'plan', session_id: '' },
      { permissionMode: 'plan', subtype: 'permission_mode_changed' }
    ])
      fixture.steps.push(async () => ({
        type: 'system',
        subtype: 'status',
        session_id: 's',
        ...overrides
      }))
    await f.consume()
    expect(f.modes).toEqual([['s', 'plan'], ...NORMALIZED_MODES.map((mode) => ['s', mode])])
    expect(sessionPatches(f.events)).toHaveLength(1)
  })
})

// Exercise the warm channel path; sdk.test.ts covers the cold import boundary.
await loadClaudeSdk()
