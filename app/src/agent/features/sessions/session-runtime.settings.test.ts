// 0352 표 C2 — 처리기 설정 단계(`SessionRuntime.applySettings` · `setConfig` · `setModel` · `setPermissionMode`).
import { describe, expect, it, vi } from 'vitest'
import type {
  AcpSessionConfigOption,
  AcpSetSessionConfigOptionRequest
} from '../../../shared/acp/v2'
import type { TurnRequest } from '../../adapters/common/turn'
import { fakeAcpAgent } from '../../adapters/common/acp-connection.testfixture'
import {
  ACP_INTERNAL_ERROR,
  ACP_INVALID_PARAMS,
  AcpPortError
} from '../../adapters/common/acp-port'
import type { LiveTurn } from '../../../node/adapters/common/types'
import type { RuntimeSessionAdapter } from '../../../node/contracts/ports'
import { makeClassifiedError } from '../../../node/infra/errors'
import { SessionRuntime } from './session-runtime'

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
  onSetConfigOption?: (req: AcpSetSessionConfigOptionRequest) => Promise<void>
}) {
  const {
    advertised = { model: 'sonnet', effort: 'high', permission_mode: 'default' },
    sessionIdForUpdate = 'chan-1',
    onSetConfigOption
  } = opts
  const setCalls: AcpSetSessionConfigOptionRequest[] = []
  const liveSetModel = vi.fn(async () => {})
  const { agent, client, settled } = fakeAcpAgent({
    setConfigOption: async (request) => {
      setCalls.push(request)
      if (onSetConfigOption) await onSetConfigOption(request)
      config[request.configId] = String(request.value)
      announce()
      return { configOptions: Object.entries(config).map(([id, value]) => option(id, value)) }
    }
  })
  const endTurn = (): void => {
    client.update({
      sessionId: 's1',
      update: { sessionUpdate: 'state_update', state: 'running' }
    })
    client.update({
      sessionId: 's1',
      update: { sessionUpdate: 'state_update', state: 'idle', stopReason: 'end_turn' }
    })
  }
  const pushTurn = vi.fn(async () => {
    endTurn()
    return { kind: 'accepted' as const }
  })
  const config = { ...advertised }
  const announce = (): void => {
    if (Object.keys(config).length === 0) return
    client.update({
      sessionId: sessionIdForUpdate,
      update: {
        sessionUpdate: 'config_option_update',
        configOptions: Object.entries(config).map(([id, value]) => option(id, value))
      }
    })
  }
  const live: LiveTurn = {
    agent,
    run: () => new Promise(() => undefined),
    close: () => {},
    pushTurn,
    setPermissionMode: async () => {},
    setModel: liveSetModel,
    stopTask: async () => {},
    backgroundTask: async () => false
  }
  const adapter = {
    id: 'claude',
    complete: async () => '',
    sendMessage: () => {
      announce()
      endTurn()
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
  return { runtime, setCalls, liveSetModel, pushTurn, send }
}

describe('SessionRuntime — 표 C2 (VP-04)', () => {
  it('설정을 하나도 알리지 않은 채널에는 설정을 보내지 않는다', async () => {
    const rig = createRig({ advertised: {} })
    await rig.send({ model: 'sonnet' })
    await rig.send({ text: 'second', model: 'haiku', effort: 'low' })
    expect(rig.setCalls).toEqual([])
    expect(rig.pushTurn).toHaveBeenCalledTimes(1)
  })

  it('요청 sessionId 는 설정을 알린 채널 세션이다', async () => {
    const rig = createRig({ sessionIdForUpdate: 'chan-42' })
    await rig.send({ model: 'sonnet' })
    await rig.send({ text: 'second', model: 'haiku' })
    expect(rig.setCalls[0]?.sessionId).toBe('chan-42')
  })

  it('값이 없는 필드는 건너뛴다', async () => {
    const rig = createRig({ advertised: { model: 'sonnet', effort: 'high' } })
    await rig.send({ model: 'sonnet' })
    await rig.send({ text: 'second', model: 'haiku' })
    expect(rig.setCalls).toHaveLength(1)
    expect(rig.setCalls[0]?.configId).toBe('model')
  })

  it('받지 않는 값(-32602)이 아닌 오류는 그 메시지의 턴 오류로 전파하고 채널을 내린다', async () => {
    const rig = createRig({
      onSetConfigOption: async () => {
        throw new AcpPortError({ code: ACP_INTERNAL_ERROR, message: 'unexpected harness failure' })
      }
    })
    await rig.send({ model: 'sonnet' })
    await expect(rig.send({ text: 'second', model: 'haiku' })).rejects.toThrow(
      'unexpected harness failure'
    )
    expect(rig.pushTurn).not.toHaveBeenCalled()
    expect(rig.runtime.channelAlive).toBe(false)
  })

  it('권한 판단 모델이 없으면 모델 값으로 spawnedPermissionModel 을 갱신한다', async () => {
    const rig = createRig({ advertised: { model: 'sonnet' } })
    await rig.send({ model: 'sonnet' })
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
    await rig.runtime.setModel('haiku')
    expect(rig.setCalls).toEqual([])
    expect(rig.liveSetModel).toHaveBeenCalledWith('haiku')
  })

  it('setModel() 에 값이 없으면 default 로 보낸다', async () => {
    const rig = createRig({ advertised: { model: 'sonnet' } })
    await rig.send({ model: 'sonnet' })
    await rig.runtime.setModel()
    expect(rig.setCalls).toEqual([
      { sessionId: 'chan-1', configId: 'model', type: 'id', value: 'default' }
    ])
  })

  it('모델 설정을 알린 채널의 setModel(값) 은 그 값을 포트로 보낸다', async () => {
    const rig = createRig({ advertised: { model: 'sonnet' } })
    await rig.send({ model: 'sonnet' })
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
    rig.setCalls.length = 0
    await rig.send({ text: 'second', harnessAgent: 'nope' })
    expect(rig.setCalls.map((c) => c.value)).toEqual(['nope', 'default'])
    expect(rig.pushTurn).toHaveBeenCalledTimes(1)
  })

  it('받지 않는 에이전트의 default 복구가 -32603 이면 턴 오류로 전파한다', async () => {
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
    await expect(internalFail.send({ text: 'second', harnessAgent: 'nope' })).rejects.toMatchObject(
      { code: ACP_INTERNAL_ERROR, message: 'internal' }
    )
    expect(internalFail.pushTurn).not.toHaveBeenCalled()
  })
})
