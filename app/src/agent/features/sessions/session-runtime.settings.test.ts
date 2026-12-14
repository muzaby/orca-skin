// 0352 표 C2 — 처리기 설정 단계(`SessionRuntime.applySettings` · `setConfig` · `setModel` · `setPermissionMode`).
import { describe, expect, it, vi } from 'vitest'
import type {
  AcpSessionConfigOption,
  AcpSetSessionConfigOptionRequest
} from '../../../shared/acp/v2'
import type { TurnRequest } from '../../adapters/common/turn'
import {
  ACP_INTERNAL_ERROR,
  ACP_INVALID_PARAMS,
  AcpPortError,
  type AcpAgentPort,
  type AcpClientPort
} from '../../adapters/common/acp-port'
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
function createRig(opts: {
  advertised?: Record<string, string>
  sessionIdForUpdate?: string
  hasSetConfigOption?: boolean
  onSetConfigOption?: (req: AcpSetSessionConfigOptionRequest) => Promise<void>
}) {
  const {
    advertised = { model: 'sonnet', effort: 'high', permission_mode: 'default' },
    sessionIdForUpdate = 'chan-1',
    hasSetConfigOption = true,
    onSetConfigOption
  } = opts
  const effectiveSessionId =
    'sessionIdForUpdate' in opts ? opts.sessionIdForUpdate : sessionIdForUpdate
  const setCalls: AcpSetSessionConfigOptionRequest[] = []
  const liveSetModel = vi.fn(async () => {})
  const pushTurn = vi.fn(async () => {
    queue.push({ sequence: queue.length, events: [{ type: 'telemetry', sessionId: 's1' }] })
    wake?.()
    return { kind: 'accepted' as const }
  })
  const config = { ...advertised }
  let client: AcpClientPort | undefined
  const announce = (): void => {
    if (Object.keys(config).length === 0) return
    client?.update({
      sessionId: effectiveSessionId as string,
      update: {
        sessionUpdate: 'config_option_update',
        configOptions: Object.entries(config).map(([id, value]) => option(id, value))
      }
    })
  }
  const acp: AcpAgentPort = {
    prompt: async () => ({ messageId: 'm' }),
    cancel: async () => {},
    ...(hasSetConfigOption
      ? {
          setConfigOption: async (request: AcpSetSessionConfigOptionRequest) => {
            setCalls.push(request)
            if (onSetConfigOption) await onSetConfigOption(request)
            config[request.configId] = String(request.value)
            announce()
            return {
              configOptions: Object.entries(config).map(([id, value]) => option(id, value))
            }
          }
        }
      : {})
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
    pushTurn,
    setPermissionMode: async () => {},
    interrupt: async () => undefined,
    setModel: liveSetModel,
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
  return { runtime, setCalls, liveSetModel, pushTurn, send }
}

describe('SessionRuntime — 표 C2 (VP-04)', () => {
  it('포트에 setConfigOption 이 없으면 설정을 보내지 않는다', async () => {
    const rig = createRig({ hasSetConfigOption: false })
    await rig.send({ model: 'sonnet' })
    await tick()
    await rig.send({ text: 'second', model: 'haiku', effort: 'low' })
    expect(rig.setCalls).toEqual([])
    expect(rig.pushTurn).toHaveBeenCalledTimes(1)
  })

  it('요청 sessionId 는 추적기의 configSession 이고, 모르면 빈 문자열이다', async () => {
    const known = createRig({ sessionIdForUpdate: 'chan-42' })
    await known.send({ model: 'sonnet' })
    await tick()
    await known.send({ text: 'second', model: 'haiku' })
    expect(known.setCalls[0]?.sessionId).toBe('chan-42')

    const unknown = createRig({ sessionIdForUpdate: undefined as unknown as string })
    await unknown.send({ model: 'sonnet' })
    await tick()
    await unknown.send({ text: 'second', model: 'haiku' })
    expect(unknown.setCalls[0]?.sessionId).toBe('')
  })

  it('값이 없는 필드는 건너뛴다', async () => {
    const rig = createRig({ advertised: { model: 'sonnet', effort: 'high' } })
    await rig.send({ model: 'sonnet' })
    await tick()
    await rig.send({ text: 'second', model: 'haiku' })
    expect(rig.setCalls).toHaveLength(1)
    expect(rig.setCalls[0]?.configId).toBe('model')
  })

  it('AcpPortError 가 아닌 오류는 턴 오류로 전파하고 채널을 내린다', async () => {
    const rig = createRig({
      onSetConfigOption: async () => {
        throw new Error('unexpected transport failure')
      }
    })
    await rig.send({ model: 'sonnet' })
    await tick()
    await expect(rig.send({ text: 'second', model: 'haiku' })).rejects.toThrow(
      'unexpected transport failure'
    )
    expect(rig.pushTurn).not.toHaveBeenCalled()
    expect(rig.runtime.channelAlive).toBe(false)
  })

  it('권한 판단 모델이 없으면 모델 값으로 spawnedPermissionModel 을 갱신한다', async () => {
    const rig = createRig({ advertised: { model: 'sonnet' } })
    await rig.send({ model: 'sonnet' })
    await tick()
    await rig.send({ text: 'second', model: 'haiku' })
    expect(rig.runtime.spawnedModel).toBe('haiku')
    expect(rig.runtime.spawnedPermissionModel).toBe('haiku')
  })

  it('살아 있는 채널이 없으면 setModel 은 아무것도 안 한다', async () => {
    const rig = createRig({})
    await expect(rig.runtime.setModel('haiku')).resolves.toBeUndefined()
    expect(rig.setCalls).toEqual([])
    expect(rig.liveSetModel).not.toHaveBeenCalled()
  })

  it('모델 설정을 알리지 않은 채널의 setModel 은 직접 제어로 간다', async () => {
    const rig = createRig({ advertised: { effort: 'high' } })
    await rig.send({})
    await tick()
    await rig.runtime.setModel('haiku')
    expect(rig.setCalls).toEqual([])
    expect(rig.liveSetModel).toHaveBeenCalledWith('haiku')
  })

  it('setModel() 에 값이 없으면 default 로 보낸다', async () => {
    const rig = createRig({ advertised: { model: 'sonnet' } })
    await rig.send({ model: 'sonnet' })
    await tick()
    await rig.runtime.setModel()
    expect(rig.setCalls).toEqual([
      { sessionId: 'chan-1', configId: 'model', type: 'id', value: 'default' }
    ])
  })

  it('모델 설정을 알린 채널의 setModel(값) 은 그 값을 포트로 보낸다', async () => {
    const rig = createRig({ advertised: { model: 'sonnet' } })
    await rig.send({ model: 'sonnet' })
    await tick()
    await rig.runtime.setModel('haiku')
    expect(rig.setCalls).toEqual([
      { sessionId: 'chan-1', configId: 'model', type: 'id', value: 'haiku' }
    ])
    expect(rig.liveSetModel).not.toHaveBeenCalled()
  })

  it('값 없는 에이전트가 default(-32602) 로 거절되면 default 를 두 번 보내지 않는다', async () => {
    const rig = createRig({
      advertised: { agent: 'plan' },
      onSetConfigOption: async (req) => {
        if (req.configId === 'agent' && req.value === 'default') {
          throw new AcpPortError({ code: ACP_INVALID_PARAMS, message: 'no default' })
        }
      }
    })
    await rig.send({ harnessAgent: 'plan' })
    await tick()
    rig.setCalls.length = 0
    await rig.send({ text: 'second' })
    expect(rig.setCalls).toEqual([
      { sessionId: 'chan-1', configId: 'agent', type: 'id', value: 'default' }
    ])
  })

  it('받지 않는 에이전트의 default 복구가 -32602 면 건너뛰고 보낸다', async () => {
    const rig = createRig({
      advertised: { agent: 'plan' },
      onSetConfigOption: async (req) => {
        if (req.configId === 'agent') {
          throw new AcpPortError({ code: ACP_INVALID_PARAMS, message: 'rejected' })
        }
      }
    })
    await rig.send({ harnessAgent: 'plan' })
    await tick()
    rig.setCalls.length = 0
    await rig.send({ text: 'second', harnessAgent: 'nope' })
    expect(rig.setCalls.map((c) => c.value)).toEqual(['nope', 'default'])
    expect(rig.pushTurn).toHaveBeenCalledTimes(1)
  })

  it('받지 않는 에이전트의 default 복구가 -32603 또는 일반 오류면 턴 오류로 전파한다', async () => {
    const internalFail = createRig({
      advertised: { agent: 'plan' },
      onSetConfigOption: async (req) => {
        if (req.value === 'nope') {
          throw new AcpPortError({ code: ACP_INVALID_PARAMS, message: 'nope' })
        }
        if (req.value === 'default') {
          throw new AcpPortError({ code: ACP_INTERNAL_ERROR, message: 'internal' })
        }
      }
    })
    await internalFail.send({ harnessAgent: 'plan' })
    await tick()
    await expect(
      internalFail.send({ text: 'second', harnessAgent: 'nope' })
    ).rejects.toBeInstanceOf(AcpPortError)
    expect(internalFail.pushTurn).not.toHaveBeenCalled()

    const genericFail = createRig({
      advertised: { agent: 'plan' },
      onSetConfigOption: async (req) => {
        if (req.value === 'nope') {
          throw new AcpPortError({ code: ACP_INVALID_PARAMS, message: 'nope' })
        }
        if (req.value === 'default') {
          throw new Error('fallback boom')
        }
      }
    })
    await genericFail.send({ harnessAgent: 'plan' })
    await tick()
    await expect(genericFail.send({ text: 'second', harnessAgent: 'nope' })).rejects.toThrow(
      'fallback boom'
    )
    expect(genericFail.pushTurn).not.toHaveBeenCalled()
  })
})
