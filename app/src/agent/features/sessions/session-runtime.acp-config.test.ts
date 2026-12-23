// 0352 ST-01 · SD-01 — 처리기는 턴별 설정을 push 전에 포트 설정 옵션으로 바꾼다(보호 시험 · 설계 턴 작성,
// 구현자 수정 불가). 채널이 알린 설정 중 지금 값과 다른 것만 보내고, 받지 않는 값(-32602)은 건너뛰며, 하네스 적용
// 실패는 그 턴의 오류다. 모델을 바꾸면 채널의 지금 모델이 바뀐다. 대화 중 권한 모드 변경도 포트로 간다.
// 0364(S-12): 흉내 채널은 응답의 시작과 끝을 옛 이벤트 묶음 대신 ACP `state_update` 로 알린다.
// 0366(S-12): 설정 요청은 SDK 연결로 가고, 거부는 그 코드 · 메시지의 ACP 오류로 돌아온다(연결을 건너며 클래스는 지워진다).

import { expect, it } from 'vitest'
import type { AcpSessionConfigOption } from '../../../shared/acp/v2'
import type { TurnContinuation, TurnRequest } from '../../adapters/common/turn'
import { fakeAcpAgent } from '../../adapters/common/acp-connection.testfixture'
import { AcpPortError } from '../../adapters/common/acp-port'
import type { RuntimeSessionAdapter } from '../../../node/contracts/ports'
import { makeClassifiedError } from '../../../node/infra/errors'
import { SessionRuntime } from './session-runtime'

type Channel = ReturnType<RuntimeSessionAdapter['sendMessage']>

const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0))

const option = (configId: string, currentValue: string): AcpSessionConfigOption => ({
  configId,
  name: configId,
  type: 'select',
  currentValue,
  options: [{ value: currentValue, name: currentValue }]
})

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
function fixture(advertised: Record<string, string>, failures: Record<string, number> = {}) {
  const log: string[] = []
  const pushed: TurnContinuation[] = []
  const config = { ...advertised }
  const { agent, client, settled } = fakeAcpAgent({
    setConfigOption: async (request) => {
      log.push(`set ${request.configId}=${String(request.value)}`)
      const code = failures[request.configId]
      if (code !== undefined) throw new AcpPortError({ code, message: 'fixture' })
      config[request.configId] = String(request.value)
      announce()
      return { configOptions: Object.entries(config).map(([id, value]) => option(id, value)) }
    }
  })
  const announce = (): void =>
    client.update({
      sessionId: 's1',
      update: {
        sessionUpdate: 'config_option_update',
        configOptions: Object.entries(config).map(([id, value]) => option(id, value))
      }
    })
  const answer = (): void => {
    client.update({ sessionId: 's1', update: { sessionUpdate: 'state_update', state: 'running' } })
    client.update({
      sessionId: 's1',
      update: { sessionUpdate: 'state_update', state: 'idle', stopReason: 'end_turn' }
    })
  }
  const live = {
    agent,
    run: () => {
      answer()
      return new Promise(() => {})
    },
    close: () => {},
    pushTurn: async (next: TurnContinuation) => {
      log.push(`push ${next.text}`)
      pushed.push(next)
      answer()
      return { kind: 'accepted' }
    },
    setPermissionMode: async (mode: string) => {
      log.push(`live-mode ${mode}`)
    },
    setModel: async () => {},
    stopTask: async () => {},
    backgroundTask: async () => false
  } as unknown as Channel
  const adapter = {
    id: 'claude',
    complete: async () => '',
    sendMessage: () => {
      announce()
      return live
    },
    classifyError: (error: unknown) => makeClassifiedError('stream_error', String(error))
  } as RuntimeSessionAdapter
  const runtime = new SessionRuntime(adapter, 'persistent')
  const base: TurnRequest = {
    sessionId: 's1',
    text: 'first',
    cwd: '/w',
    extensions: { skills: [] }
  }
  const send = async (req: Partial<TurnRequest>): Promise<void> => {
    for await (const event of runtime.send({ ...base, ...req })) void event
    await settled()
  }
  return { runtime, log, pushed, send }
}

it('0352 ST-01 바뀐 설정만 push 전에 포트로 보내고, push 에는 설정을 싣지 않는다', async () => {
  const f = fixture({ model: 'sonnet', permission_mode: 'default', effort: 'high' })
  await f.send({ model: 'sonnet', permissionMode: 'default', effort: 'high' })
  await tick()
  f.log.length = 0
  await f.send({
    text: 'second',
    model: 'haiku',
    permissionModel: 'claude-haiku-resolved',
    permissionMode: 'default',
    effort: 'low',
    harnessAgent: 'plan'
  })
  expect(f.log).toEqual(['set model=haiku', 'set effort=low', 'push second'])
  expect(f.pushed.at(-1)).toEqual({ text: 'second' })
  expect(f.runtime.spawnedModel).toBe('haiku')
  expect(f.runtime.spawnedPermissionModel).toBe('claude-haiku-resolved')
})

it('0352 ST-01 받지 않는 값(-32602)은 건너뛰고 보낸다', async () => {
  const f = fixture({ model: 'sonnet', effort: 'high' }, { effort: -32602 })
  await f.send({ model: 'sonnet', effort: 'high' })
  await tick()
  f.log.length = 0
  await f.send({ text: 'second', model: 'sonnet', effort: 'max' })
  expect(f.log).toEqual(['set effort=max', 'push second'])
})

it('0352 ST-01 하네스 적용 실패(-32603)는 그 턴의 오류이고 입력을 보내지 않으며 채널을 내린다(지금의 setter 실패와 같다)', async () => {
  const f = fixture({ model: 'sonnet' }, { model: -32603 })
  await f.send({ model: 'sonnet' })
  await tick()
  f.log.length = 0
  await expect(f.send({ text: 'second', model: 'haiku' })).rejects.toMatchObject({
    code: -32603,
    message: 'fixture'
  })
  expect(f.log).toEqual(['set model=haiku'])
  expect(f.runtime.channelAlive).toBe(false)
})

it('0352 ST-01 대화 중 권한 모드 변경은 알린 설정이면 포트로, 아니면 채널의 직접 제어로 간다', async () => {
  const claude = fixture({ permission_mode: 'default' })
  await claude.send({})
  await tick()
  claude.log.length = 0
  await claude.runtime.setPermissionMode('plan')
  expect(claude.log).toEqual(['set permission_mode=plan'])

  const opencode = fixture({ model: 'm', agent: 'default' })
  await opencode.send({})
  await tick()
  opencode.log.length = 0
  await opencode.runtime.setPermissionMode('plan')
  expect(opencode.log).toEqual(['live-mode plan'])
})
