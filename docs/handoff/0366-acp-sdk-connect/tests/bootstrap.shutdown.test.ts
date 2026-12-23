// 0366 ST-05 · SD-05 — 앱 종료는 채널이 닫으며 낸 마지막 사실까지 받은 뒤에 끝난다(보호 시험 · 설계 턴 작성, 구현자 수정
// 불가).
//
// 실제 조립(`AgentBootstrap`) · 감독자 · 세션 런타임을 쓰고 채널만 흉내다(SDK `agent()` 앱). 하네스를 띄우는 `start()` 대신
// 등록(`register`)만 지나고, 런타임은 감독자(`supervisor`)에 바로 놓는다. 데이터 호스트는 이 종료가 풀린 뒤에 내려가므로, 그
// 전에 닿지 않은 사실은 저장되지 않는다.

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
import { SessionRuntime } from '../../features/sessions/session-runtime'
import type { RuntimeSupervisor } from '../../features/sessions/supervisor'
import { AgentBootstrap } from './bootstrap'

vi.mock('../../../node/infra/net/net-fetch', () => ({ netFetch: vi.fn() }))
afterEach(() => setHostEnvironment(null))

type Host = { register(): void; supervisor: RuntimeSupervisor<ClientRef> }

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

describe('0366 ST-05 앱 종료', () => {
  it.each([
    ['도는 채널이 먼저 닫힌다', 's2', 's1'],
    ['쉬는 채널이 먼저 닫힌다', 's1', 's2']
  ])(
    '쉬는 채널과 도는 채널을 함께 닫고, 모두가 닫으며 낸 사실과 연결 종료를 받은 뒤에 풀린다 — %s',
    async (_, first, last) => {
      installTestHostEnvironment()
      const log: string[] = []
      const closing = new Map<string, () => void>()
      /** 턴 하나를 지난 런타임 — `idle` 이면 그 턴이 끝났고, 아니면 아직 돈다. */
      const open = async (sessionId: string, idle: boolean): Promise<SessionRuntime> => {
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
                update: update({
                  sessionUpdate: 'state_update',
                  state: 'idle',
                  stopReason: 'end_turn'
                })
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
        const runtime = new SessionRuntime({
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
        })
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
        await vi.waitFor(() => expect(log).toContain(`사실 ${sessionId} 1`))
        if (idle) await turn
        else void turn.catch(() => undefined)
        return runtime
      }
      const host = new AgentBootstrap({
        shell: {},
        transport: {},
        toShell: () => undefined
      } as never)
      const { supervisor } = ((host as unknown as Host).register(), host as unknown as Host)
      const context = (sessionId: string, live: SessionRuntime | null): TurnContext<ClientRef> =>
        ({
          controller: new AbortController(),
          owner: fakeClient(1),
          live,
          dbSessionId: sessionId,
          openToolRuns: new Map(),
          askPendingIds: [],
          askResolved: new Map(),
          subagentTaskIds: new Map(),
          subagentTypes: new Map(),
          stoppedSubagents: new Set()
        }) as unknown as TurnContext<ClientRef>

      // 쉬는 채널 — 끝난 턴이 감독자에 돌려준 런타임이다.
      supervisor.releaseRuntime('s1', await open('s1', true))
      // 도는 채널 — 진행 중인 턴이 쥔 런타임이다.
      const active = await open('s2', false)
      const { lease } = supervisor.acquireChain({
        agentKind: 'work',
        logicalKey: sessionLeaseKey('s2'),
        sessionId: 's2',
        owner: fakeClient(1),
        requestedProviderKey: null
      })
      supervisor.activateChain(lease.leaseId, active, null, context('s2', active))
      log.length = 0

      let done = false
      const shutdown = host.shutdown().then(() => {
        done = true
      })
      // 두 채널에 함께 닫기를 청한다 — 하나가 답하기를 기다렸다 다음을 닫지 않는다.
      await vi.waitFor(() => expect([...closing.keys()].sort()).toEqual(['s1', 's2']))
      closing.get(first)!()
      await vi.waitFor(() => expect(log).toContain(`terminated ${first}`))
      // 풀렸다면 다음 작업까지는 드러난다.
      await new Promise((resolve) => setImmediate(resolve))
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
})
