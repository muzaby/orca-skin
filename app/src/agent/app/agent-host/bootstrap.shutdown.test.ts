// 0366 ST-05 · SD-05 — 앱 종료는 채널이 닫으며 낸 마지막 사실까지 받은 뒤에 끝난다(보호 시험 · 설계 턴 작성, 구현자 수정
// 불가).
//
// 실제 조립(`AgentBootstrap`) · 감독자 · 세션 런타임을 쓰고 채널만 흉내다(SDK `agent()` 앱). 하네스를 띄우는 `start()` 대신
// 등록(`register`)만 지나고, 런타임은 턴이 받는 길(`acquireTurnRuntime`)로 받는다. 데이터 호스트는 이 종료가 풀린 뒤에
// 내려가므로, 그 전에 닿지 않은 사실은 저장되지 않는다.

import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AcpSessionUpdate } from '../../../shared/acp/v2'
import type { ClientRef } from '../../../node/contracts/client'
import type { TurnContext } from '../../../node/contracts/turn'
import { makeClassifiedError } from '../../../node/infra/errors'
import { setHostEnvironment } from '../../../node/infra/host-environment'
import { installTestHostEnvironment } from '../../../node/infra/host-environment.testfixture'
import { fakeClient } from '../../../node/infra/ipc/client.testfixture'
import { fakeAcpAgent } from '../../adapters/common/acp-connection.testfixture'
import { sessionLeaseKey } from '../../features/sessions/session-chain-lease'
import type { SessionRuntime } from '../../features/sessions/session-runtime'
import type { RuntimeSupervisor } from '../../features/sessions/supervisor'
import { acquireTurnRuntime } from '../chat-turn/runtime-entry'
import { AgentBootstrap } from './bootstrap'

vi.mock('../../../node/infra/net/net-fetch', () => ({ netFetch: vi.fn() }))
afterEach(() => setHostEnvironment(null))

const update = (value: object): AcpSessionUpdate => value as AcpSessionUpdate
const snapshot = (sessionId: string, sequence: number): AcpSessionUpdate =>
  update({
    sessionUpdate: '_com.orcinus-orca/background_fact',
    fact: {
      type: 'background.snapshot',
      sessionId,
      source: {
        generation: 'g',
        sequence,
        receivedAt: sequence,
        replay: false,
        uuid: `${sessionId}-${sequence}`
      },
      tasks: []
    }
  })

/** 턴 하나를 지난 런타임과 그 턴의 정리(`send.ts`). */
interface Opened {
  runtime: SessionRuntime
  /** 정상으로 끝난 턴 — 런타임을 감독자에 돌려주고 체인을 놓는다. 세션 id 가 없으면 보관하지 않는다. */
  release(sessionId?: string | null): void
  /** 보내기 전에 그만둔 턴 — 런타임을 바로 닫고 체인을 놓는다. */
  abandon(): void
  /** 하네스가 스스로 끝난다. */
  exit(): void
}

interface Started {
  host: AgentBootstrap
  supervisor: RuntimeSupervisor<ClientRef>
  log: string[]
  /** 닫기 요청을 받은 채널 — 부르면 그 요청에 답한다. */
  closing: Map<string, () => void>
  /** `idle` 이면 그 턴의 응답이 끝났고, 아니면 아직 돈다. */
  open(sessionId: string, idle: boolean): Promise<Opened>
}

function start(): Started {
  installTestHostEnvironment()
  const host = new AgentBootstrap({ shell: {}, transport: {}, toShell: () => undefined } as never)
  const inner = host as unknown as { register(): void; supervisor: RuntimeSupervisor<ClientRef> }
  inner.register()
  const { supervisor } = inner
  const log: string[] = []
  const closing = new Map<string, () => void>()
  const open = async (sessionId: string, idle: boolean): Promise<Opened> => {
    const fake = fakeAcpAgent({
      prompt: () => {
        fake.client.update({ sessionId, update: snapshot(sessionId, 1) })
        fake.client.update({
          sessionId,
          update: update({ sessionUpdate: 'state_update', state: 'running' })
        })
        if (idle)
          fake.client.update({
            sessionId,
            update: update({ sessionUpdate: 'state_update', state: 'idle', stopReason: 'end_turn' })
          })
        return new Promise(() => undefined)
      },
      close: () => {
        log.push(`닫기 ${sessionId}`)
        fake.client.update({ sessionId, update: snapshot(sessionId, 2) })
        return new Promise<void>((resolve) => closing.set(sessionId, resolve))
      }
    })
    const run = Promise.withResolvers<{ unbound: readonly [] }>()
    const { lease } = supervisor.acquireChain({
      agentKind: 'work',
      logicalKey: sessionLeaseKey(sessionId),
      sessionId,
      owner: fakeClient(1),
      requestedProviderKey: null
    })
    const context = {
      controller: new AbortController(),
      owner: fakeClient(1),
      live: null,
      dbSessionId: sessionId,
      extraDirs: [],
      openToolRuns: new Map(),
      askPendingIds: [],
      askResolved: new Map(),
      subagentTaskIds: new Map(),
      subagentTypes: new Map(),
      stoppedSubagents: new Set()
    } as unknown as TurnContext<ClientRef>
    const entry = await acquireTurnRuntime(
      {
        supervisor,
        lease,
        adapter: {
          id: 'claude',
          acpPrompt: true,
          complete: async () => '',
          classifyError: (error) => makeClassifiedError('stream_error', String(error)),
          sendMessage: () => ({
            agent: fake.agent,
            run: () => run.promise,
            close: () => run.resolve({ unbound: [] }),
            setPermissionMode: async () => {},
            setModel: async () => {},
            stopTask: async () => {},
            backgroundTask: async () => false
          })
        },
        buildExtensions: () => ({ skills: [] })
      },
      context,
      {
        sessionId,
        resolved: {
          providerKey: null,
          prepared: { runtimeEnvFingerprint: undefined, envFingerprint: '' }
        },
        sessionProviderKey: null
      }
    )
    if (!entry.ok) throw new Error('런타임을 받지 못했다')
    const { runtime } = entry
    context.live = runtime
    const turn = (async () => {
      for await (const event of runtime.send({
        sessionId,
        text: 'hi',
        cwd: '/w',
        extensions: { skills: [] },
        promptUuid: 'main',
        onProviderEvent: (value) =>
          log.push(
            value.type === 'background.connection'
              ? `${value.state} ${sessionId}`
              : `사실 ${sessionId} ${value.source.sequence}`
          )
      }))
        void event
    })()
    if (idle) await turn
    else void turn.catch(() => undefined)
    await vi.waitFor(() => expect(log).toContain(`사실 ${sessionId} 1`))
    return {
      runtime,
      release: (to = sessionId) => {
        supervisor.release(context)
        supervisor.releaseRuntime(to, runtime)
        supervisor.releaseChain(lease.leaseId)
      },
      abandon: () => {
        supervisor.release(context)
        runtime.close()
        supervisor.releaseChain(lease.leaseId)
      },
      exit: () => run.resolve({ unbound: [] })
    }
  }
  return { host, supervisor, log, closing, open }
}

/** 풀렸다면 다음 작업까지는 드러난다. */
const nextTask = (): Promise<void> => new Promise((resolve) => setImmediate(resolve))

describe('0366 ST-05 앱 종료', () => {
  it.each([
    ['도는 채널이 먼저 닫힌다', 's2', 's1'],
    ['쉬는 채널이 먼저 닫힌다', 's1', 's2']
  ])(
    '쉬는 채널과 도는 채널을 함께 닫고, 모두가 닫으며 낸 사실과 연결 종료를 받은 뒤에 풀린다 — %s',
    async (_, first, last) => {
      const { host, log, closing, open } = start()
      ;(await open('s1', true)).release()
      await open('s2', false)
      log.length = 0

      let done = false
      const shutdown = host.shutdown().then(() => {
        done = true
      })
      // 두 채널에 함께 닫기를 청한다 — 하나가 답하기를 기다렸다 다음을 닫지 않는다.
      await vi.waitFor(() => expect([...closing.keys()].sort()).toEqual(['s1', 's2']))
      closing.get(first)!()
      await vi.waitFor(() => expect(log).toContain(`terminated ${first}`))
      await nextTask()
      expect(done).toBe(false)
      closing.get(last)!()
      await shutdown
      expect([...log].sort()).toEqual([
        'terminated s1',
        'terminated s2',
        '닫기 s1',
        '닫기 s2',
        '사실 s1 2',
        '사실 s2 2'
      ])
      // 닫으며 낸 사실이 연결 종료보다 먼저다.
      for (const id of ['s1', 's2'])
        expect(log.indexOf(`사실 ${id} 2`)).toBeLessThan(log.indexOf(`terminated ${id}`))
    }
  )

  // 종료가 시작되기 전에 내려가기 시작한 채널 — 풀에도 진행 중인 턴에도 없을 수 있지만, 닫으며 낸 것은 아직 오는 중이다(D-093).
  const other = { state: 'live', reusable: true, close: () => undefined } as never
  it.each<[string, boolean, (started: Started, turn: Opened) => void | Promise<void>]>([
    [
      '업데이트 설치 준비',
      true,
      ({ host }, turn) => {
        turn.release()
        host.prepareInstall()
      }
    ],
    [
      '쉬는 세션의 전체 중단',
      true,
      ({ supervisor }, turn) => {
        turn.release()
        supervisor.discardRuntime('s1')
      }
    ],
    [
      '도는 세션의 전체 중단',
      false,
      ({ supervisor }, turn) => {
        supervisor.discardRuntime('s1')
        turn.release()
      }
    ],
    [
      '쉬는 채널 수의 상한',
      true,
      ({ supervisor }, turn) => {
        turn.release()
        for (const id of ['x1', 'x2', 'x3', 'x4', 'x5']) supervisor.releaseRuntime(id, other)
      }
    ],
    [
      '같은 세션의 다른 런타임으로 교체',
      true,
      ({ supervisor }, turn) => {
        turn.release()
        supervisor.releaseRuntime('s1', other)
      }
    ],
    ['보관하지 않는 반납', true, (_, turn) => turn.release(null)],
    ['보내기 전에 그만둔 턴', true, (_, turn) => turn.abandon()],
    ['런타임은 두고 채널만 내리기', true, (_, turn) => turn.runtime.teardownChannel()],
    [
      '스스로 끝난 채널의 전체 중단',
      true,
      async ({ supervisor, closing }, turn) => {
        turn.release()
        turn.exit()
        await vi.waitFor(() => expect(closing.has('s1')).toBe(true))
        supervisor.discardRuntime('s1')
      }
    ]
  ])('먼저 내려가기 시작한 채널도 다 내려간 뒤에 풀린다 — %s', async (_, idle, begin) => {
    const started = start()
    const { host, log, closing, open } = started
    const turn = await open('s1', idle)
    log.length = 0
    await begin(started, turn)

    let done = false
    const shutdown = host.shutdown().then(() => {
      done = true
    })
    await vi.waitFor(() => expect([...closing.keys()]).toEqual(['s1']))
    await nextTask()
    expect(done).toBe(false)
    closing.get('s1')!()
    await shutdown
    expect(log).toEqual(['닫기 s1', '사실 s1 2', 'terminated s1'])
  })
})
