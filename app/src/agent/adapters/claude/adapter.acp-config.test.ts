// 0352 표 C5 — Claude 채널 설정 명세(MD-03 · VP-09).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AcpSessionConfigOption } from '../../../shared/acp/v2'
import type { AcpUpdateBody } from '../common/acp-records.testfixture'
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
import { ACP_INTERNAL_ERROR, ACP_INVALID_PARAMS } from '../common/acp-port'
import type { TurnRequest } from '../common/turn'
import type { LiveTurn } from '../../../node/adapters/common/types'
import { sendPrepared } from './prepared.testfixture'
import { tapProviderRecords, type ProviderRecordTap } from '../common/acp-records.testfixture'
import { methods } from '../common/acp-sdk'

const channels: LiveTurn[] = []
afterEach(() => {
  for (const ch of channels.splice(0)) ch.close()
})
beforeEach(() => {
  vi.clearAllMocks()
})

/** 턴을 시작하고 갱신 수집기를 붙인다 — 시작 시 config_option_update 는 `initialize` 뒤에 흘러서 수집기가 받는다. */
async function spawn(
  overrides: Partial<TurnRequest> = {}
): Promise<{ channel: LiveTurn; tap: ProviderRecordTap; updates: AcpSessionConfigOption[][] }> {
  const updates: AcpSessionConfigOption[][] = []
  const channel = await sendPrepared(new ClaudeAdapter(), {
    sessionId: 's1',
    text: 'hi',
    cwd: '/tmp',
    extensions: { skills: [] },
    ...overrides
  })
  channels.push(channel)
  const tap = await tapProviderRecords(channel, (body: AcpUpdateBody) => {
    if (body.update.sessionUpdate === 'config_option_update') {
      updates.push(body.update.configOptions as AcpSessionConfigOption[])
    }
  })
  await vi.waitFor(() => {
    if (updates.length === 0) throw new Error('config_option_update not yet received')
  })
  return { channel, tap, updates }
}

/** 설정 요청 — 갱신을 받는 같은 연결로 부른다. 거부면 JSON-RPC 오류 코드를 돌려준다. */
const setConfig = (
  tap: ProviderRecordTap,
  configId: string,
  value: string
): Promise<unknown> =>
  tap.request(methods.agent.session.setConfigOption, { sessionId: 's', configId, type: 'id', value })

const code = async (p: Promise<unknown>): Promise<number | undefined> =>
  p.then(
    () => undefined,
    (e: unknown) => {
      const c = (e as { code?: unknown }).code
      return typeof c === 'number' ? c : NaN
    }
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
        setConfig(restricted.tap, 'model', 'opus')
      )
    ).toBe(ACP_INVALID_PARAMS)
    await setConfig(restricted.tap, 'model', 'haiku')
    expect(setModel).toHaveBeenCalledWith('haiku')

    const unrestricted = await spawn({ model: 'sonnet' })
    await setConfig(unrestricted.tap, 'model', 'any-custom-model')
    expect(setModel).toHaveBeenLastCalledWith('any-custom-model')
    await setConfig(unrestricted.tap, 'model', 'default')
    expect(setModel).toHaveBeenLastCalledWith(undefined)
  })

  it('권한 모드 값 전부를 SDK 모드로 바꾸고, effort 도 적용하며, default 로 되돌리기는 -32602 이다', async () => {
    const { channel, tap } = await spawn({ effort: 'high', permissionMode: 'default' })
    for (const mode of NORMALIZED_MODES) {
      if (mode === 'default') continue
      await setConfig(tap, 'permission_mode', mode)
    }
    expect(setPermissionMode).toHaveBeenCalledTimes(NORMALIZED_MODES.length - 1)

    await setConfig(tap, 'effort', 'low')
    expect(applyFlagSettings).toHaveBeenCalledWith({ effortLevel: 'low' })

    expect(
      await code(
        setConfig(tap, 'effort', 'default')
      )
    ).toBe(ACP_INVALID_PARAMS)
  })

  it('init·status 의 권한 모드가 다르면 config_option_update 로 알린다', async () => {
    const { channel, updates } = await spawn({ permissionMode: 'default' })
    const modes = () =>
      updates.map((u) => u.find((o) => o.configId === 'permission_mode')?.currentValue)
    pushMessage({ type: 'system', subtype: 'init', session_id: 's1', permissionMode: 'plan' })
    await vi.waitFor(() => expect(modes()).toContain('plan'))
    pushMessage({
      type: 'system',
      subtype: 'status',
      session_id: 's1',
      permissionMode: 'acceptEdits'
    })
    await vi.waitFor(() => expect(modes()).toEqual(['default', 'plan', 'accept_edits']))
    channel.close()
  })

  it('pushTurn 은 setter 를 부르지 않고, 직접 제어의 SDK 거부를 그대로 던진다', async () => {
    const { channel, tap } = await spawn()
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
        setConfig(tap, 'effort', 'low')
      )
    ).toBe(ACP_INTERNAL_ERROR)
  })
})
