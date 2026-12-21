// 0352 ST-02 · SD-01 — 값이 없는 턴별 설정의 뜻(보호 시험 · 설계 턴 작성(ΔV1), 구현자 수정 불가).
// 모델·권한 모드·effort 는 값이 없으면 그대로이고, 에이전트·변형은 하네스 기본값이다 — 0352 전 OpenCode 는 둘을 prompt
// 마다 실었고 없으면 기본값으로 보냈다(verify 1 D1). 받지 않는 에이전트·변형은 기본값으로 되돌려 그 설정 없이 보낸다.
import { expect, it } from 'vitest'
import type { AcpSessionConfigOption } from '../../../shared/acp/v2'
import type { TurnContinuation, TurnRequest } from '../../adapters/common/turn'
import { AcpPortError, type AcpAgentPort, type AcpClientPort } from '../../adapters/common/acp-port'
import type { LiveTurn, ProviderMessageBatch } from '../../../node/adapters/common/types'
import type { RuntimeSessionAdapter } from '../../../node/contracts/ports'
import { makeClassifiedError } from '../../../node/infra/errors'
import { SessionRuntime } from './session-runtime'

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
  let client: AcpClientPort | undefined
  const announce = (): void =>
    client?.update({
      sessionId: 's1',
      update: {
        sessionUpdate: 'config_option_update',
        configOptions: Object.entries(config).map(([id, value]) => option(id, value))
      }
    })
  const acp: AcpAgentPort = {
    prompt: async () => ({ messageId: 'm' }),
    cancel: async () => {},
    setConfigOption: async (request) => {
      log.push(`set ${request.configId}=${String(request.value)}`)
      const code = failures[request.configId]
      if (code !== undefined) throw new AcpPortError({ code, message: 'fixture' })
      config[request.configId] = String(request.value)
      announce()
      return { configOptions: Object.entries(config).map(([id, value]) => option(id, value)) }
    }
  }
  let wake: (() => void) | null = null
  const queue: ProviderMessageBatch[] = []
  const live: LiveTurn = {
    eventBatches: (async function* () {
      for (;;) {
        while (queue.length > 0) yield queue.shift()!
        await new Promise<void>((resolve) => {
          wake = resolve
        })
      }
    })(),
    close: () => {},
    pushTurn: async (next) => {
      log.push(`push ${next.text}`)
      pushed.push(next)
      queue.push({ sequence: queue.length, events: [{ type: 'telemetry', sessionId: 's1' }] })
      wake?.()
      return { kind: 'accepted' }
    },
    setPermissionMode: async (mode) => {
      log.push(`live-mode ${mode}`)
    },
    interrupt: async () => undefined,
    setModel: async () => {},
    stopTask: async () => {},
    backgroundTask: async () => false,
    acp
  }
  const adapter = {
    id: 'claude',
    complete: async () => '',
    sendMessage: (req: TurnRequest) => {
      client = req.acpClient
      announce()
      queue.push({ sequence: 0, events: [{ type: 'telemetry', sessionId: 's1' }] })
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
  }
  return { runtime, log, pushed, send }
}

it('0352 ST-02 에이전트·변형이 없는 턴은 기본값으로 되돌리고, 이미 기본값이면 보내지 않는다', async () => {
  const f = fixture({ model: 'm', agent: 'default', variant: 'default' })
  await f.send({ model: 'm' })
  await tick()
  f.log.length = 0
  await f.send({ text: 'second', model: 'm', harnessAgent: 'plan', modelVariant: 'high' })
  expect(f.log).toEqual(['set agent=plan', 'set variant=high', 'push second'])
  f.log.length = 0
  await f.send({ text: 'third', model: 'm' })
  expect(f.log).toEqual(['set agent=default', 'set variant=default', 'push third'])
  f.log.length = 0
  await f.send({ text: 'fourth', model: 'm' })
  expect(f.log).toEqual(['push fourth'])
})

it('0352 ST-02 받지 않는 변형은 기본값으로 되돌려 그 설정 없이 보낸다', async () => {
  const rejected = fixture({ model: 'm', variant: 'high' }, { variant: -32602 })
  await rejected.send({ model: 'm', modelVariant: 'high' })
  await tick()
  rejected.log.length = 0
  await rejected.send({ text: 'second', model: 'm', modelVariant: 'nope' })
  expect(rejected.log).toEqual(['set variant=nope', 'set variant=default', 'push second'])
})

it('0352 ST-02 모델·권한 모드·effort 는 값이 없으면 그대로다', async () => {
  const f = fixture({ model: 'sonnet', permission_mode: 'plan', effort: 'high' })
  await f.send({ model: 'sonnet', permissionMode: 'plan', effort: 'high' })
  await tick()
  f.log.length = 0
  await f.send({ text: 'second' })
  expect(f.log).toEqual(['push second'])
})
