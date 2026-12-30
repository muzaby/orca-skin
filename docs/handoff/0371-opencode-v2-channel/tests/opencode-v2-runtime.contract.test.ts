// 0371 IT-01 — 세션 처리기와 OpenCode 2.x 채널의 연결(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ProcessorEvent } from '../../contracts/session-facts'
import type { ClientRef } from '../../../node/contracts/client'
import type { TurnContext } from '../../../node/contracts/turn'
import { OpenCodeAdapter } from '../../adapters/opencode/v2/adapter'
import { until } from '../../adapters/opencode/v2/conversation.testfixture'
import { FakeOpenCode } from '../../adapters/opencode/v2/fake-server.testfixture'
import type { OpenCodeServers } from '../../adapters/opencode/v2/server'
import { BackgroundTaskTracker } from '../../features/chat/background-tasks'
import { PendingMessageQueue } from '../../features/chat/pending-message-queue'
import type { SessionActivityProjector } from '../../features/chat/session-activity-projector'
import { SessionRuntime } from '../../features/sessions/session-runtime'
import { buildTurnRequest } from './turn-request'

vi.mock('../../../node/infra/log', async () => import('../../../node/infra/log/registry'))
vi.mock('../../../node/infra/ipc/send', () => ({ sendChatEvent: vi.fn() }))

let server: FakeOpenCode
let adapter: OpenCodeAdapter
let runtime: SessionRuntime
let tasks: BackgroundTaskTracker
/** 앱이 받은 대기 표시 */
let phases: unknown[]
beforeEach(() => {
  tasks = new BackgroundTaskTracker()
  phases = []
  server = new FakeOpenCode()
  open(server.servers)
})
afterEach(async () => {
  server.before = undefined
  runtime.close()
  await adapter.close()
})
const open = (servers: OpenCodeServers): void => {
  adapter = new OpenCodeAdapter(servers, () => undefined)
  runtime = new SessionRuntime(adapter)
}

/** 입력란에서 보낸 질문 하나 */
function question(
  text: string,
  sessionId: string | null = null
): {
  request: ReturnType<typeof buildTurnRequest>
  pending: PendingMessageQueue
} {
  const pending = new PendingMessageQueue()
  const key = sessionId ?? 'draft'
  const batch = pending.reserveItem(key, pending.enqueue(key, { text }).id, 'chain')!
  const activity = {
    setWaitPhase: (_: string, phase: { kind: string } | null) => phases.push(phase?.kind ?? null),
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
      extensions: { skills: [], systemPromptAppend: 'BOTH' },
      onProviderEvent: (event) => {
        if (event.type !== 'provider.message') tasks.observe(event)
      }
    }
  )
  return { request, pending }
}

const ask = ({ request }: Pick<ReturnType<typeof question>, 'request'>): Promise<string[]> =>
  collect(runtime.send(request))

/** 답변 하나가 끝날 때까지 받은 것을 짧게 적는다. */
async function collect(events: AsyncIterable<ProcessorEvent>): Promise<string[]> {
  const lines: string[] = []
  for await (const event of events) {
    const { acp } = event as { acp?: Record<string, unknown> }
    const { message } = (acp?.error ?? {}) as { message?: string }
    const text = ((acp?.content ?? []) as { text?: string }[])[0]?.text
    if (event.type === 'processor.inserted') lines.push(`inserted ${event.text}`)
    else if (acp?.sessionUpdate === 'agent_message') lines.push(`answer ${text}`)
    else if (acp?.state === 'idle' && acp.stopReason)
      lines.push(`idle ${acp.stopReason} ${message ?? ''}`.trim())
    else if (acp?.sessionUpdate === 'user_message' && text?.startsWith('<')) lines.push(text)
  }
  return lines
}
const called = (name: string): string[] => server.calls.filter((call) => call.startsWith(name))

describe('세션 처리기와 OpenCode 채널', () => {
  it('첫 질문에서 대화를 만들고 다음 질문을 같은 채널에서 잇는다', async () => {
    expect(await ask(question('첫째'))).toEqual(['inserted 첫째', 'answer ok', 'idle end_turn'])
    expect(phases).toEqual(['server', 'project', 'session', 'mcp', 'send', 'model', null])
    phases.length = 0
    const { id } = server.session()
    expect(await ask(question('둘째', id))).toEqual(['inserted 둘째', 'answer ok', 'idle end_turn'])
    expect(phases).toEqual(['mcp', 'send', 'model', null])
    expect(server.acquired).toHaveLength(1)
    expect(called('session.create')).toHaveLength(1)
    runtime.close()
    await until(() => server.released === 1)
  })

  it.each(['대화를 만들기 전', '답변에 들어가기 전'])(
    '%s에 멈추면 질문을 입력란으로 돌려주고 다음 질문은 정상으로 답한다',
    async (when) => {
      const early = when === '대화를 만들기 전'
      const at = early ? 'ready' : 'deliver'
      server.before = (name) => (name === at ? new Promise(() => undefined) : undefined)
      const first = question('첫째')
      const { pending } = first
      const result = ask(first).catch(String)
      await until(() =>
        early ? server.acquired.length : server.sessions.size && server.session().inbox.length
      )
      await runtime.interrupt()
      expect(await result).toContain('RequestError')
      // 예약이 풀려 대기 중인 입력으로 돌아온다. 화면은 이것을 입력란에 넣는다.
      expect(pending.hasSubmitted('draft')).toBe(false)
      expect(pending.pending('draft').map(({ text }) => text)).toEqual(['첫째'])
      server.before = undefined
      const next = question('다음', early ? null : server.session().id)
      expect(await ask(next)).toEqual(['inserted 다음', 'answer ok', 'idle end_turn'])
      expect([...server.sessions.values()].flatMap(({ inbox }) => inbox)).toEqual([])
    }
  )

  it('답변 중에 멈추면 받은 데까지 보이고, 앱을 닫으면 서버의 답변까지 멈춘 뒤에 서버를 놓는다', async () => {
    server.reply = (run) => {
      run.text('partial')
      return run.until(new Promise(() => undefined))
    }
    const first = ask(question('첫째'))
    await until(() => server.sessions.size && server.session().messages.length === 2)
    await runtime.interrupt()
    expect(await first).toEqual(['inserted 첫째', 'answer partial', 'idle cancelled'])
    const second = ask(question('둘째', server.session().id)).catch(() => [])
    await until(() => called('session.prompt').length === 2 && server.session().running)
    runtime.close()
    await second
    await until(() => server.released === 1)
    expect(server.session().running).toBeUndefined()
    expect(server.session().inbox).toEqual([])
  })

  it('서버가 끝난 뒤의 질문은 새 서버에서 같은 대화로 한 번만 답한다', async () => {
    const replacement = new FakeOpenCode()
    const { servers } = server
    runtime.close()
    await adapter.close()
    open({
      cli: servers.cli,
      executableIdentity: servers.executableIdentity,
      close: servers.close,
      acquire: (input: Parameters<OpenCodeServers['acquire']>[0]) =>
        (server.end.signal.aborted ? replacement : server).servers.acquire(input)
    } as OpenCodeServers)
    await ask(question('첫째'))
    const { id } = server.session()
    replacement.session(id)
    server.crash()
    const second = question('둘째', id)
    expect(await ask(second)).toEqual(['inserted 둘째', 'answer ok', 'idle end_turn'])
    expect(second.pending.hasSubmitted(id)).toBe(true)
    expect(called('session.prompt')).toEqual(['session.prompt 첫째'])
    expect(replacement.calls.filter((call) => call.startsWith('session.prompt'))).toEqual([
      'session.prompt 둘째'
    ])
    expect(replacement.calls).not.toContain('session.create')
  })

  it('제공자가 거절한 답변은 정해진 문구로 한 번만 실패하고 채널은 남는다', async () => {
    server.reply = () => {
      throw { type: 'provider.auth', status: 401, message: 'secret-body' }
    }
    const lines = await ask(question('첫째'))
    expect(lines).toEqual(['inserted 첫째', expect.stringMatching(/^idle error .*인증에 실패/)])
    server.reply = (run) => run.text('ok')
    expect(await ask(question('둘째', server.session().id))).toContain('idle end_turn')
    expect(server.acquired).toHaveLength(1)
  })

  it('작업 목록의 하위 작업 하나만 멈추고, 명령과 끝난 작업은 멈출 수 없다고 답한다', async () => {
    server.reply = async (run) => {
      if (run.texts[0].startsWith('맡긴')) return run.until(new Promise(() => undefined))
      if (run.texts[0] !== '질문') return run.text('noted')
      run.delegate('맡긴1')
      run.delegate('맡긴2')
      run.background('명령')
    }
    await ask(question('질문'))
    const { id: sessionID } = server.session()
    const task = (id: string): { taskId: string; status?: string } =>
      Object.values(tasks.getState(sessionID).tasks).find(({ taskId }) => taskId.includes(id))!
    const listening = collect(runtime.listen(question('무시', sessionID).request))
    await runtime.stopTask(task('맡긴1').taskId)
    expect(server.jobs.map(({ id }) => id)).toEqual(['맡긴2', '명령'])
    expect(await listening).toEqual([
      '<background-result state="cancelled">x</background-result>',
      'answer noted',
      'idle end_turn'
    ])
    expect(['맡긴1', '맡긴2', '명령'].map((id) => task(id).status)).toEqual([
      'stopped',
      'running',
      'running'
    ])
    for (const id of ['맡긴1', '명령'])
      await expect(runtime.stopTask(task(id).taskId)).rejects.toThrow('cannot be stopped')
    expect(server.jobs).toHaveLength(2)
  })

  it('백그라운드 명령이 도는 동안 기다리고, 그 결과에 서버가 스스로 한 답변을 받는다', async () => {
    const shell = { id: 'sh1', kind: 'shell', shellID: 'sh1', command: 'x' } as const
    server.reply = (run) => {
      const { sessionID } = run
      const call = run.tool('shell', { command: 'x', background: true })
      const assistantMessageID = server.session().messages.at(-1)!.id
      const metadata = { shellID: 'sh1' }
      const { id } = call
      server.emit('session.tool.progress', { sessionID, assistantMessageID, id, metadata })
      server.job({ ...shell, sessionID, status: 'running' })
      call.end('moved', metadata)
    }
    await ask(question('첫째'))
    const { id: sessionID } = server.session()
    expect(tasks.hasPending(sessionID)).toBe(true)
    server.reply = (run) => run.text('noted')
    const listening = collect(runtime.listen(question('무시', sessionID).request))
    server.job({ ...shell, sessionID, status: 'completed' })
    const result = '<background-result kind="shell">out</background-result>'
    server.synthetic(sessionID, result, { shellID: 'sh1', state: 'completed' })
    expect(await listening).toEqual([result, 'answer noted', 'idle end_turn'])
    expect(tasks.hasPending(sessionID)).toBe(false)
  })
})
