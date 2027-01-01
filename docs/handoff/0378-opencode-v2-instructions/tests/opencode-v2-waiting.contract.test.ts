// 0378 ΔV2 IT-02 — 서버의 답이 없거나 늦을 때 앱이 겪는 일: 세션 처리기와 OpenCode 2.x 채널
// (보호 시험 · 설계 턴 작성, 구현자 수정 불가).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ProcessorEvent } from '../../contracts/session-facts'
import type { ClientRef } from '../../../node/contracts/client'
import type { TurnContext } from '../../../node/contracts/turn'
import { OpenCodeAdapter } from '../../adapters/opencode/v2/adapter'
import { FakeOpenCode } from '../../adapters/opencode/v2/fake-server.testfixture'
import {
  disturb,
  freeze,
  holds,
  pass,
  within,
  type Fate
} from '../../adapters/opencode/v2/virtual-clock.testfixture'
import { PendingMessageQueue } from '../../features/chat/pending-message-queue'
import type { SessionActivityProjector } from '../../features/chat/session-activity-projector'
import { SessionRuntime } from '../../features/sessions/session-runtime'
import { buildTurnRequest } from './turn-request'

vi.mock('../../../node/infra/log', async () => import('../../../node/infra/log/registry'))
vi.mock('../../../node/infra/ipc/send', () => ({ sendChatEvent: vi.fn() }))

const JOBS = 'experimental.job.list'
const PUT = 'experimental.session.instructions.entry.put'

let thaw: () => void
let server: FakeOpenCode
let runtime: SessionRuntime
/** 요청을 앞으로 `times`번 이렇게 다룬다. */
let ruin: (request: string, fate: Fate, times?: number) => void
beforeEach(() => {
  thaw = freeze()
  server = new FakeOpenCode('/work', { path: '/user/config.json' } as never)
  let ruined: { request: string; fate: Fate; left: number } | undefined
  ruin = (request, fate, times = Infinity) => void (ruined = { request, fate, left: times })
  disturb(server, (name) =>
    ruined?.request === name && ruined.left-- > 0 ? ruined.fate : undefined
  )
  const preferences = { instructions: '', autoApprovePermissions: false }
  runtime = new SessionRuntime(new OpenCodeAdapter(server.servers, () => preferences))
})
afterEach(async () => {
  runtime.close()
  await pass(100)
  thaw()
})

interface Asked {
  /** 입력란으로 돌아온 글 */
  returned(): string[]
  /** 답변이 끝나기까지 받은 것. 실패하면 그 이유다. */
  done: Promise<string[]>
}
/** 앱에서 묻는다. */
function ask(text: string): Asked {
  const sessionId = [...server.sessions.keys()][0] ?? null
  const pending = new PendingMessageQueue()
  const key = sessionId ?? 'draft'
  const batch = pending.reserveItem(key, pending.enqueue(key, { text }).id, 'chain')!
  const activity = {
    setWaitPhase: () => undefined,
    setResidualAttempts: () => undefined
  } as unknown as SessionActivityProjector
  const request = buildTurnRequest(
    {
      wc: {} as ClientRef,
      pendingMessages: pending,
      activity,
      queueKey: key,
      getActiveTurn: () => ({ dbSessionId: sessionId }) as TurnContext<ClientRef>,
      getInitialBatches: () => [batch]
    },
    {
      sessionId,
      cwd: '/work',
      text: batch.text,
      promptUuid: batch.uuid,
      extensions: { skills: [], systemPromptParts: { shared: 'SHARED', session: 'SESSION' } }
    }
  )
  const done = read(runtime.send(request)).catch(({ message }: Error) => [`실패 ${message}`])
  return { done, returned: () => pending.pending(key).map((item) => item.text) }
}
async function read(events: AsyncIterable<ProcessorEvent>): Promise<string[]> {
  const lines: string[] = []
  for await (const event of events) {
    const { acp } = event as { acp?: Record<string, unknown> }
    const text = ((acp?.content ?? []) as { text?: string }[])[0]?.text
    if (event.type === 'processor.inserted') lines.push(event.text)
    else if (acp?.sessionUpdate === 'agent_message') lines.push(`답 ${text}`)
    else if (acp?.state === 'idle' && acp.stopReason) lines.push(`끝 ${acp.stopReason}`)
  }
  return lines
}
const answered = (text: string): string[] => [text, '답 ok', '끝 end_turn']
/** 첫 질문에 답하고 쉬는 대화 */
async function resting(): Promise<void> {
  expect(await within(1_000, ask('첫째').done)).toBe(true)
  await pass(3_000)
  expect(server.session().entries.size).toBe(0)
}

it('정책이 풀려 남은 일을 묻는 요청에 답이 없어도 다음 질문에 답한다', async () => {
  await resting()
  ruin(JOBS, { silent: 'lost' }, 1)
  server.release()
  await pass(20)
  server.documents = server.deny()
  const second = ask('둘째')
  expect(await within(6_000, second.done)).toBe(true)
  expect(await second.done).toEqual(answered('둘째'))
  expect(server.acquired).toHaveLength(1)
})

it('지시문을 넣는 요청에 답이 없으면 이유와 함께 입력란으로 돌려주고, 다음 질문은 같은 채널에서 잇는다', async () => {
  await resting()
  ruin(PUT, { silent: 'lost' }, 1)
  const second = ask('둘째')
  expect(await within(6_000, second.done)).toBe(true)
  expect(await second.done).toEqual(['실패 OpenCode가 대답하지 않습니다.'])
  expect(second.returned()).toEqual(['둘째'])
  const third = ask('셋째')
  expect(await within(1_000, third.done)).toBe(true)
  expect(await third.done).toEqual(answered('셋째'))
  expect(server.acquired).toHaveLength(1)
})

it('답을 기다리는 질문을 멈추면 바로 입력란으로 돌려주고, 다음 질문에는 그 질문의 지시문이 남지 않는다', async () => {
  await resting()
  ruin(PUT, { before: 300 }, 1)
  const second = ask('둘째')
  await pass(100)
  void runtime.interrupt()
  expect(await within(50, second.done)).toBe(true)
  expect(second.returned()).toEqual(['둘째'])
  const third = ask('셋째')
  expect(await within(6_000, third.done)).toBe(true)
  expect(await third.done).toEqual(answered('셋째'))
  await pass(3_000)
  expect(server.session().entries.size).toBe(0)
})

it('쓰던 대화에 남은 답변을 멈추지 못하면 새 채널을 되풀이해 열지 않고 이유를 알린다', async () => {
  // 비정상 종료한 앱이 남긴 답변이 멈추라는 요청을 따르지 않는다
  const session = server.session('ses_1')
  session.running = new AbortController()
  const first = ask('첫째')
  expect(await within(20_000, first.done)).toBe(true)
  expect(await first.done).toEqual(['실패 OpenCode가 답변을 멈추지 않았습니다.'])
  expect(first.returned()).toEqual(['첫째'])
  expect(server.acquired).toHaveLength(1)
  session.running = undefined
  const second = ask('둘째')
  expect(await within(10_000, second.done)).toBe(true)
  expect(await second.done).toEqual(answered('둘째'))
})

describe('앱이 대화를 닫는다', () => {
  it.each([
    ['서버가 늦게 받아도', { before: 300 }],
    ['받았다는 답이 늦어도', { after: 300 }]
  ])('넘기던 질문을 %s 닫힌 뒤에 답하지 않고 지시문도 남지 않는다', async (_name, fate) => {
    await resting()
    server.reply = (run) => run.until(new Promise(() => undefined))
    ruin('session.prompt', fate)
    void ask('둘째')
    await within(
      1_000,
      holds(() => server.calls.at(-1)?.startsWith('config.get'))
    )
    await pass(50)
    runtime.close()
    expect(
      await within(
        1_000,
        holds(() => server.released === 1)
      )
    ).toBe(true)
    const { messages } = server.session()
    const count = messages.length
    await pass(1_000)
    expect(server.session()).toMatchObject({ running: undefined, inbox: [] })
    expect(messages).toHaveLength(count)
    expect(server.session().entries.size).toBe(0)
  })
})
