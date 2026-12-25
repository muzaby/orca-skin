// 0353 AT-01 · R-01·R-02 — Claude: 모든 입력이 포트 prompt 로 가도 하네스 입력은 지금과 같다(보호 시험 · 설계 턴 작성,
// 구현자 수정 불가).
//
// 실제 대기열(PendingMessageQueue) · 요청 조립(buildTurnRequest) · 처리기(SessionRuntime) · Claude 어댑터로 같은 차례의
// 턴(첨부·요구 앵커가 든 첫 턴 → 이어지는 턴 → 이월 프렐류드와 다시 띄우기 → 복구 이력)을 두 번 보낸다 — 포트 길(채널을
// 열기만 하고 prompt)과 지금 길(포트 prompt 를 알리지 않는 같은 어댑터). SDK 가 받는 사용자 메시지(내용·uuid·차례)가
// 같아야 한다. SDK 흉내는 삽입을 알리지 않는다 — 처리기는 삽입을 기다리지 않고 보내는 순간 전달됨이다(D-003).
// 0366 S-12 정정(설계 턴): 포트 prompt 는 SDK 연결로 가 메서드로 볼 수 없다 — 옛 입력 길(`submitInitial`·`pushTurn`)을 한 번도
// 부르지 않고 SDK 가 일곱 메시지를 모두 받는지로 본다.

import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { describe, expect, it, vi } from 'vitest'
import type { SDKUserMessage } from '@anthropic-ai/claude-agent-sdk'
import type { ClientRef } from '../../../node/contracts/client'
import type { TurnContext } from '../../../node/contracts/turn'
import type { SteerFlushBatch, TurnRequest } from '../../adapters/common/turn'
import type { LiveTurn } from '../../../node/adapters/common/types'
import type { SessionActivityProjector } from '../../features/chat/session-activity-projector'
import { PendingMessageQueue } from '../../features/chat/pending-message-queue'
import { SessionRuntime } from '../../features/sessions/session-runtime'
import { buildTurnRequest } from './turn-request'

const sdk = vi.hoisted(() => ({
  calls: [] as { seen: SDKUserMessage[] }[],
  answer: new Set<string>(),
  onRead: undefined as undefined | (() => void)
}))

vi.mock('@anthropic-ai/claude-agent-sdk', () => ({
  query: (args: { prompt: AsyncIterable<SDKUserMessage> }) => {
    const call = { seen: [] as SDKUserMessage[] }
    sdk.calls.push(call)
    return {
      async *[Symbol.asyncIterator]() {
        yield {
          type: 'system',
          subtype: 'init',
          session_id: 's1',
          model: 'm',
          uuid: crypto.randomUUID()
        }
        for await (const message of args.prompt) {
          call.seen.push(message)
          sdk.onRead?.()
          if (!sdk.answer.has(String(message.uuid))) continue
          yield {
            type: 'assistant',
            session_id: 's1',
            parent_tool_use_id: null,
            uuid: crypto.randomUUID(),
            message: {
              id: crypto.randomUUID(),
              role: 'assistant',
              content: [{ type: 'text', text: '답' }]
            }
          }
          yield {
            type: 'result',
            subtype: 'success',
            session_id: 's1',
            is_error: false,
            result: '답',
            uuid: crypto.randomUUID(),
            duration_ms: 1,
            num_turns: 1,
            total_cost_usd: 0,
            usage: { input_tokens: 1, output_tokens: 1 }
          }
        }
      },
      setPermissionMode: async () => {},
      setModel: async () => {},
      applyFlagSettings: async () => {},
      interrupt: async () => undefined
    }
  }
}))
vi.mock('../../../node/infra/ipc/send', () => ({ sendChatEvent: vi.fn() }))

import { ClaudeAdapter } from '../../adapters/claude/adapter'

const logPath = join(tmpdir(), 'oo-0353', 'build.log')
const image = {
  id: 'img-1',
  name: 'shot.png',
  mimeType: 'image/png',
  data: 'AAAA',
  sourceKind: 'clipboard' as const
}

type Lane = {
  runtime: SessionRuntime
  queue: PendingMessageQueue
  opens: TurnRequest[]
  legacyInputs: number
  call: number
}

function lane(port: boolean): Lane {
  const adapter = new ClaudeAdapter()
  // 지금 길 — 포트 prompt 를 알리지 않는 같은 어댑터(입력을 spawn 요청·`pushTurn` 으로 받는 어댑터의 길).
  if (!port) (adapter as { acpPrompt?: true }).acpPrompt = undefined
  const lane: Lane = {
    runtime: new SessionRuntime(adapter),
    queue: new PendingMessageQueue(),
    opens: [],
    legacyInputs: 0,
    call: 0
  }
  const sendMessage = adapter.sendMessage.bind(adapter)
  adapter.sendMessage = (request) => {
    lane.opens.push(request)
    const live: LiveTurn = sendMessage(request)
    const { submitInitial, pushTurn } = live
    return {
      ...live,
      ...(submitInitial
        ? {
            submitInitial: (signal) => {
              lane.legacyInputs += 1
              return submitInitial(signal)
            }
          }
        : {}),
      ...(pushTurn
        ? {
            pushTurn: (next) => {
              lane.legacyInputs += 1
              return pushTurn(next)
            }
          }
        : {})
    }
  }
  return lane
}

function request(
  l: Lane,
  main: SteerFlushBatch,
  extra: Partial<TurnRequest> & { preludes?: SteerFlushBatch[] } = {}
): TurnRequest {
  const turn = { dbSessionId: 's1', blockedSubagents: new Set<string>() } as TurnContext<ClientRef>
  return buildTurnRequest(
    {
      wc: {} as ClientRef,
      pendingMessages: l.queue,
      activity: {
        setResidualAttempts: vi.fn(),
        setSchedules: vi.fn(),
        setWaitPhase: vi.fn()
      } as unknown as SessionActivityProjector,
      queueKey: 's1',
      getActiveTurn: () => turn,
      getInitialBatches: () => [...(extra.preludes ?? []), main]
    },
    {
      sessionId: 's1',
      cwd: tmpdir(),
      extensions: { skills: [] },
      text: main.text,
      promptUuid: main.uuid,
      ...(main.attachmentTexts ? { attachmentTexts: main.attachmentTexts } : {}),
      ...(main.attachmentImages ? { attachmentImages: main.attachmentImages } : {}),
      ...(main.requirements ? { requirements: main.requirements } : {}),
      ...extra
    }
  )
}

function reserve(
  l: Lane,
  id: string,
  payload: Parameters<PendingMessageQueue['enqueue']>[1]
): SteerFlushBatch {
  l.queue.enqueue('s1', payload, Date.now(), id)
  return l.queue.reserveItem('s1', id, 'chain')!
}

async function run(l: Lane, req: TurnRequest, answer: string): Promise<void> {
  sdk.answer.add(answer)
  for await (const event of l.runtime.send(req)) void event
}

// 같은 차례의 턴 넷 — 첫 턴(첨부·요구 앵커) → 이어지는 턴 → 프렐류드와 다시 띄우기 → 복구 이력.
async function scenario(l: Lane, onPrompt: (id: string) => void): Promise<boolean[]> {
  const submittedAtRead: boolean[] = []
  sdk.onRead = () => submittedAtRead.push(l.queue.hasSubmitted('s1'))
  const first = reserve(l, 'a0000000-0000-4000-8000-000000000001', {
    text: '빌드 로그를 봐 줘',
    attachmentTexts: [
      {
        id: 'att-1',
        name: 'build.log',
        mimeType: 'text/plain',
        sizeBytes: 10,
        sourceKind: 'dialog',
        path: logPath
      }
    ],
    attachmentImages: [image],
    requirements: [
      {
        sessionId: 's1',
        baselineCommit: 'abc',
        filePath: 'src/a.ts',
        oldLine: 1,
        newLine: 2,
        hunkHeader: '@@ -1 +2 @@',
        contextBefore: [],
        contextAfter: [],
        comment: '여기를 고쳐 줘',
        createdAt: 1
      }
    ]
  })
  await run(l, request(l, first), first.uuid)
  const second = reserve(l, 'a0000000-0000-4000-8000-000000000002', {
    text: '이어서',
    attachmentImages: [image]
  })
  await run(l, request(l, second), second.uuid)
  l.runtime.teardownChannel()
  const carried = reserve(l, 'a0000000-0000-4000-8000-000000000003', { text: '이월 하나' })
  const held = reserve(l, 'a0000000-0000-4000-8000-000000000004', {
    text: '이월 둘',
    attachmentImages: [image]
  })
  const main = reserve(l, 'a0000000-0000-4000-8000-000000000005', { text: '다시 띄운 뒤' })
  await run(l, request(l, main, { preludes: [carried, held] }), main.uuid)
  l.runtime.teardownChannel()
  const leftover = reserve(l, 'a0000000-0000-4000-8000-000000000006', { text: '복구 전 이월' })
  const recovered = reserve(l, 'a0000000-0000-4000-8000-000000000007', {
    text: '복구 뒤',
    attachmentImages: [image]
  })
  await run(
    l,
    request(l, recovered, {
      preludes: [leftover],
      recovery: { history: '이전 대화 기록', freshStart: true, onPrompt }
    }),
    recovered.uuid
  )
  sdk.onRead = undefined
  l.runtime.close()
  return submittedAtRead
}

describe('0353 AT-01 Claude 포트 prompt', () => {
  it('첨부·요구 앵커·프렐류드·복구 이력까지 SDK 가 받는 사용자 메시지는 지금 길과 같고, 보낸 순간 전달됨이다', async () => {
    const portPrompts: string[] = []
    const legacyPrompts: string[] = []
    const port = lane(true)
    const portStart = sdk.calls.length
    const portSubmitted = await scenario(port, (id) => portPrompts.push(id))
    const portCalls = sdk.calls.slice(portStart)
    const legacy = lane(false)
    const legacyStart = sdk.calls.length
    await scenario(legacy, (id) => legacyPrompts.push(id))
    const legacyCalls = sdk.calls.slice(legacyStart)

    // 채널 셋(첫 턴 · 다시 띄우기 · 복구)이고, 포트 길은 열기만 한 채널에 prompt 로 보냈다.
    expect(portCalls).toHaveLength(3)
    expect(port.opens.map((open) => open.openOnly)).toEqual([true, true, true])
    expect(port.legacyInputs).toBe(0)
    expect(legacy.legacyInputs).toBeGreaterThan(0)
    expect(portCalls.flatMap((call) => call.seen.map((message) => message.uuid))).toEqual([
      'a0000000-0000-4000-8000-000000000001',
      'a0000000-0000-4000-8000-000000000002',
      'a0000000-0000-4000-8000-000000000003',
      'a0000000-0000-4000-8000-000000000004',
      'a0000000-0000-4000-8000-000000000005',
      'a0000000-0000-4000-8000-000000000006',
      'a0000000-0000-4000-8000-000000000007'
    ])

    // SDK 가 받은 사용자 메시지(내용 · uuid · 차례)가 지금 길과 같다.
    expect(portCalls.map((call) => call.seen)).toEqual(legacyCalls.map((call) => call.seen))
    expect(portCalls[0].seen.map((message) => message.uuid)).toEqual([
      'a0000000-0000-4000-8000-000000000001',
      'a0000000-0000-4000-8000-000000000002'
    ])
    // 복구 이력은 promptUuid 의 메시지에만 붙고 이월 메시지에는 없다.
    expect(portCalls[2].seen).toHaveLength(2)
    expect(JSON.stringify(portCalls[2].seen[0].message.content)).not.toContain('이전 대화 기록')
    expect(JSON.stringify(portCalls[2].seen[1].message.content)).toContain('이전 대화 기록')
    expect(portPrompts).toEqual(['a0000000-0000-4000-8000-000000000007'])
    expect(legacyPrompts).toEqual(portPrompts)

    // 보낸 순간 전달됨 — SDK 가 입력을 읽을 때 예약은 이미 전달됨이다(삽입을 기다리지 않는다).
    expect(portSubmitted.length).toBeGreaterThan(0)
    expect(portSubmitted.every(Boolean)).toBe(true)
  })
})
