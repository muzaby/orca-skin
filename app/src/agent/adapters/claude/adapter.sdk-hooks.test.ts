// 0343 IT-01 (AR-01 ↔ IT-01 · AC2·AC3) — Claude SDK hook 조립 경계.
//
// 결정형 hook 계약(정규화 hook 집합)을 지운 뒤에도 Claude 턴이 `query()` 에 넘기는 `options.hooks` 는
// 어댑터 내부 정책 일곱 개만으로 지금과 같은 모양이어야 한다(D-001·D-003). 그리고 어떤 SDK hook 도
// 도구 실행을 미리 허가(`allow`)하지 않는다 — 허가는 승인 콜백(`canUseTool`)이 정한다(D-002).
//
// 요청의 `extensions` 에는 `hooks` 필드가 없다. 지우기 전 코드는 이 요청에서 조립 중에 던진다.

import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

type Callback = (
  input: unknown,
  toolUseId: unknown,
  opts: { signal: AbortSignal }
) => Promise<unknown>
type Matcher = { matcher?: string; hooks: Callback[] }
type HookMap = Record<string, Matcher[]>

const h = vi.hoisted(() => {
  const state = { options: null as null | Record<string, unknown> }
  return {
    state,
    queryMock: vi.fn((args: { options?: Record<string, unknown> }) => {
      state.options = args.options ?? {}
      return {
        async *[Symbol.asyncIterator]() {
          yield { type: 'system', subtype: 'init', session_id: 's1', model: 'm' }
          yield {
            type: 'result',
            subtype: 'success',
            session_id: 's1',
            duration_ms: 1,
            is_error: false,
            num_turns: 1,
            usage: { input_tokens: 1, output_tokens: 1 }
          }
        },
        setPermissionMode: vi.fn(),
        interrupt: vi.fn(),
        setModel: vi.fn()
      }
    })
  }
})

vi.mock('@anthropic-ai/claude-agent-sdk', () => ({ query: h.queryMock }))

import { ClaudeAdapter } from './adapter'
import type { TurnRequest } from '../common/turn'
import { sendPrepared } from './prepared.testfixture'

let cwd: string

beforeEach(() => {
  h.queryMock.mockClear()
  h.state.options = null
  cwd = mkdtempSync(join(tmpdir(), 'oo-sdk-hooks-'))
})

afterEach(() => {
  rmSync(cwd, { recursive: true, force: true })
})

/** 한 턴을 끝까지 돌리고 SDK가 받은 options 를 돌려준다. */
async function runTurn(extra: Partial<TurnRequest> = {}): Promise<Record<string, unknown>> {
  const request = {
    sessionId: 's1',
    text: 'hello',
    cwd,
    extensions: { skills: [] },
    ...extra
  } as TurnRequest
  const live = await sendPrepared(new ClaudeAdapter(), request)
  for await (const batch of live.eventBatches) void batch
  expect(h.queryMock, 'SDK query 가 불리지 않았다').toHaveBeenCalledOnce()
  return h.state.options ?? {}
}

/** 이벤트별 매처 모양: [matcher 문자열 또는 null, 콜백 수]. */
function shape(hooks: HookMap): Record<string, [string | null, number][]> {
  return Object.fromEntries(
    Object.entries(hooks)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([event, matchers]) => [
        event,
        matchers.map((m): [string | null, number] => [m.matcher ?? null, m.hooks.length])
      ])
  )
}

async function preToolDecisions(
  hooks: HookMap,
  toolName: string,
  toolInput: Record<string, unknown>
): Promise<unknown[]> {
  const decisions: unknown[] = []
  for (const matcher of hooks.PreToolUse ?? []) {
    for (const callback of matcher.hooks) {
      const out = (await callback(
        {
          hook_event_name: 'PreToolUse',
          session_id: 's1',
          cwd,
          tool_name: toolName,
          tool_input: toolInput
        },
        'tool-1',
        { signal: new AbortController().signal }
      )) as { hookSpecificOutput?: { permissionDecision?: unknown } } | undefined
      decisions.push(out?.hookSpecificOutput?.permissionDecision)
    }
  }
  return decisions
}

describe('Claude SDK hook 조립 — 어댑터 내부 정책만 (0343 AC2)', () => {
  it('확장에 hooks 필드가 없어도 턴이 끝나고, 출력 파일이 꺼진 턴의 SDK hook 은 다섯 이벤트 일곱 매처다', async () => {
    const options = await runTurn()
    expect(shape(options.hooks as HookMap)).toEqual({
      PostCompact: [[null, 1]],
      PostToolUse: [['Write|Edit', 1]],
      PreToolUse: [
        [null, 1],
        [null, 1]
      ],
      Stop: [
        [null, 1],
        [null, 1]
      ],
      UserPromptSubmit: [[null, 1]]
    })
  })

  it('출력 파일이 켜진 턴은 쓰기 수집(PostToolUse)과 종료 수집(Stop) 매처가 하나씩 더 붙는다', async () => {
    const options = await runTurn({
      runtimeToolContext: {
        cwd,
        extraDirs: [],
        getSignal: () => new AbortController().signal,
        waitForSession: async () => 's1'
      },
      extensions: {
        skills: [],
        outputFiles: { directory: cwd, capture: vi.fn(async () => undefined) }
      }
    } as Partial<TurnRequest>)
    expect(shape(options.hooks as HookMap)).toEqual({
      PostCompact: [[null, 1]],
      PostToolUse: [
        ['Write|Edit', 1],
        ['Write|Edit', 1]
      ],
      PreToolUse: [
        [null, 1],
        [null, 1]
      ],
      Stop: [
        [null, 1],
        [null, 1],
        [null, 1]
      ],
      UserPromptSubmit: [[null, 1]]
    })
  })
})

describe('SDK hook 은 막기만 하고 허가하지 않는다 (0343 AC3)', () => {
  it('작업 폴더 밖 쓰기는 PreToolUse 에서 deny 된다', async () => {
    const options = await runTurn()
    const outside = join(tmpdir(), `oo-outside-${Date.now()}`, 'x.txt')
    const decisions = await preToolDecisions(options.hooks as HookMap, 'Write', {
      file_path: outside,
      content: 'x'
    })
    expect(decisions).toContain('deny')
  })

  it.each([
    ['Write', () => ({ file_path: join(cwd, 'a.txt'), content: 'x' })],
    ['Read', () => ({ file_path: join(cwd, 'a.txt') })],
    ['Bash', () => ({ command: 'ls' })],
    ['mcp__demo__ping', () => ({})]
  ])('%s 는 어떤 PreToolUse hook 도 결정을 내지 않는다(allow 포함)', async (tool, input) => {
    const options = await runTurn()
    const decisions = await preToolDecisions(options.hooks as HookMap, tool, input())
    expect(decisions.length).toBe(2)
    expect(decisions.filter((d) => d !== undefined)).toEqual([])
  })

  // 0355(S-12): 포트 어댑터는 사용자 응답 요청을 처리기 client 로 낸다(ADR-023) — 묻는 길은 승인 콜백 또는
  // client 의 `requestPermission` 이다. 둘 다 주면 지금 코드와 새 코드에서 같은 것을 본다.
  it('승인 콜백이 있으면 canUseTool 이 SDK 에 실리고, 없으면 옵션 자체가 없다', async () => {
    const withApproval = await runTurn({
      requestApproval: vi.fn(async () => ({ behavior: 'deny' }) as never),
      acpClient: {
        update: () => undefined,
        requestPermission: async () => ({ outcome: { outcome: 'cancelled' as const } })
      } as TurnRequest['acpClient']
    })
    expect(typeof withApproval.canUseTool).toBe('function')
    h.queryMock.mockClear()
    const without = await runTurn()
    expect(without.canUseTool).toBeUndefined()
  })
})
