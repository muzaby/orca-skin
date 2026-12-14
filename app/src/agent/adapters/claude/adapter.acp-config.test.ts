// 0352 표 C5 — Claude 채널 설정 명세(MD-03 · VP-09).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AcpSessionConfigOption, AcpUpdateSessionNotification } from '../../../shared/acp/v2'
import { NORMALIZED_MODES } from '../../../shared/permission-mode'

const { queryMock, setModel, setPermissionMode, applyFlagSettings, pushMessage } = vi.hoisted(
  () => {
    const setModel = vi.fn(async () => {})
    const setPermissionMode = vi.fn(async () => {})
    const applyFlagSettings = vi.fn(async () => {})
    let push: ((msg: unknown) => void) | undefined
    return {
      setModel,
      setPermissionMode,
      applyFlagSettings,
      pushMessage: (msg: unknown) => push?.(msg),
      queryMock: vi.fn(() => {
        const queue: unknown[] = []
        let wake: (() => void) | undefined
        let ended = false
        push = (msg) => {
          queue.push(msg)
          const w = wake
          wake = undefined
          w?.()
        }
        return {
          async *[Symbol.asyncIterator]() {
            while (!ended) {
              while (queue.length > 0) yield queue.shift()
              if (ended) break
              await new Promise<void>((resolve) => {
                wake = resolve
              })
            }
          },
          setPermissionMode,
          interrupt: vi.fn(),
          setModel,
          close: vi.fn(() => {
            ended = true
            const w = wake
            wake = undefined
            w?.()
          }),
          applyFlagSettings
        }
      })
    }
  }
)

vi.mock('@anthropic-ai/claude-agent-sdk', () => ({ query: queryMock }))

import { ClaudeAdapter } from './adapter'
import { ACP_INTERNAL_ERROR, ACP_INVALID_PARAMS, AcpPortError } from '../common/acp-port'
import type { TurnRequest } from '../common/turn'
import type { LiveTurn } from '../../../node/adapters/common/types'
import { sendPrepared } from './prepared.testfixture'

const channels: LiveTurn[] = []
afterEach(() => {
  for (const ch of channels.splice(0)) ch.close()
})
beforeEach(() => {
  vi.clearAllMocks()
})

async function spawn(
  overrides: Partial<TurnRequest> = {}
): Promise<{ channel: LiveTurn; updates: AcpSessionConfigOption[][] }> {
  const updates: AcpSessionConfigOption[][] = []
  const channel = await sendPrepared(new ClaudeAdapter(), {
    sessionId: 's1',
    text: 'hi',
    cwd: '/tmp',
    extensions: { skills: [] },
    acpClient: {
      update: (note: AcpUpdateSessionNotification) => {
        if (note.update.sessionUpdate === 'config_option_update') {
          updates.push(note.update.configOptions)
        }
      }
    },
    ...overrides
  })
  channels.push(channel)
  return { channel, updates }
}

const code = async (p: Promise<unknown>): Promise<number | undefined> =>
  p.then(
    () => undefined,
    (e: unknown) => (e instanceof AcpPortError ? e.error.code : NaN)
  )

describe('ClaudeAdapter — 설정 옵션 (표 C5 · VP-09)', () => {
  it('세 설정의 시작 값은 요청 값이 없으면 default 이고, 있으면 그 값이다', async () => {
    const empty = await spawn()
    expect(empty.updates[0]?.map((o) => [o.configId, o.currentValue])).toEqual([
      ['model', 'default'],
      ['permission_mode', 'default'],
      ['effort', 'default']
    ])

    const filled = await spawn({
      model: 'claude-sonnet',
      permissionMode: 'plan',
      effort: 'high'
    })
    expect(filled.updates[0]?.map((o) => [o.configId, o.currentValue])).toEqual([
      ['model', 'claude-sonnet'],
      ['permission_mode', 'plan'],
      ['effort', 'high']
    ])
  })

  it('모델 선택지가 있으면 그 목록만 받고 밖 모델은 -32602, 없으면 아무 모델이나 받는다', async () => {
    const restricted = await spawn({
      model: 'sonnet',
      modelOptions: [
        { value: 'sonnet', name: 'Sonnet' },
        { value: 'haiku', name: 'Haiku' }
      ]
    })
    const modelOption = restricted.updates[0]?.find((o) => o.configId === 'model')
    expect(modelOption?.type === 'select' ? modelOption.options : undefined).toEqual([
      { value: 'sonnet', name: 'Sonnet' },
      { value: 'haiku', name: 'Haiku' }
    ])
    expect(
      await code(
        restricted.channel.acp!.setConfigOption!({
          sessionId: 's',
          configId: 'model',
          type: 'id',
          value: 'opus'
        })
      )
    ).toBe(ACP_INVALID_PARAMS)
    await restricted.channel.acp!.setConfigOption!({
      sessionId: 's',
      configId: 'model',
      type: 'id',
      value: 'haiku'
    })
    expect(setModel).toHaveBeenCalledWith('haiku')

    const unrestricted = await spawn({ model: 'sonnet' })
    await unrestricted.channel.acp!.setConfigOption!({
      sessionId: 's',
      configId: 'model',
      type: 'id',
      value: 'any-custom-model'
    })
    expect(setModel).toHaveBeenLastCalledWith('any-custom-model')
    await unrestricted.channel.acp!.setConfigOption!({
      sessionId: 's',
      configId: 'model',
      type: 'id',
      value: 'default'
    })
    expect(setModel).toHaveBeenLastCalledWith(undefined)
  })

  it('권한 모드 값 전부를 SDK 모드로 바꾸고, effort 도 적용하며, default 로 되돌리기는 -32602 이다', async () => {
    const { channel } = await spawn({ effort: 'high', permissionMode: 'default' })
    for (const mode of NORMALIZED_MODES) {
      if (mode === 'default') continue
      await channel.acp!.setConfigOption!({
        sessionId: 's',
        configId: 'permission_mode',
        type: 'id',
        value: mode
      })
    }
    expect(setPermissionMode).toHaveBeenCalledTimes(NORMALIZED_MODES.length - 1)

    await channel.acp!.setConfigOption!({
      sessionId: 's',
      configId: 'effort',
      type: 'id',
      value: 'low'
    })
    expect(applyFlagSettings).toHaveBeenCalledWith({ effortLevel: 'low' })

    expect(
      await code(
        channel.acp!.setConfigOption!({
          sessionId: 's',
          configId: 'effort',
          type: 'id',
          value: 'default'
        })
      )
    ).toBe(ACP_INVALID_PARAMS)
  })

  it('init·status 의 권한 모드가 다르면 config_option_update 로 알린다', async () => {
    const { channel, updates } = await spawn({ permissionMode: 'default' })
    const pump = (async () => {
      for await (const _batch of channel.eventBatches) void _batch
    })()
    pushMessage({ type: 'system', subtype: 'init', session_id: 's1', permissionMode: 'plan' })
    await new Promise((r) => setTimeout(r, 10))
    pushMessage({
      type: 'system',
      subtype: 'status',
      session_id: 's1',
      permissionMode: 'acceptEdits'
    })
    await new Promise((r) => setTimeout(r, 10))
    channel.close()
    await pump

    const modes = updates.map((u) => u.find((o) => o.configId === 'permission_mode')?.currentValue)
    expect(modes).toEqual(['default', 'plan', 'accept_edits'])
  })

  it('pushTurn 은 setter 를 부르지 않고, 직접 제어의 SDK 거부를 그대로 던진다', async () => {
    const { channel } = await spawn()
    await channel.pushTurn!({ text: 'next' })
    expect(setModel).not.toHaveBeenCalled()
    expect(setPermissionMode).not.toHaveBeenCalled()
    expect(applyFlagSettings).not.toHaveBeenCalled()

    const sdkErr = new Error('sdk permission denied')
    setPermissionMode.mockRejectedValueOnce(sdkErr)
    await expect(channel.setPermissionMode('plan')).rejects.toBe(sdkErr)

    const modelErr = new Error('sdk model denied')
    setModel.mockRejectedValueOnce(modelErr)
    await expect(channel.setModel('haiku')).rejects.toBe(modelErr)

    // 포트 setConfigOption 은 -32603 으로 감싼다
    applyFlagSettings.mockRejectedValueOnce(new Error('flag denied'))
    expect(
      await code(
        channel.acp!.setConfigOption!({
          sessionId: 's',
          configId: 'effort',
          type: 'id',
          value: 'low'
        })
      )
    ).toBe(ACP_INTERNAL_ERROR)
  })
})
