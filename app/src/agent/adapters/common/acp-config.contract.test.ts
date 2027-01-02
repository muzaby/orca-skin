// 0352 IT-01 · AR-01 — 에이전트 포트의 설정 옵션 계약(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
//
// ACP v2 session-config-options: 목록은 늘 전체이고 바뀔 때 `config_option_update` 로 알리며 요청한 쪽의 몫은 응답보다
// 먼저다. 모르는 id·선택형이 아닌 값·받지 않는 값은 -32602, 하네스 적용·목록 읽기 실패는 -32603 이고 설정은 그대로다.
// 하네스를 흉내 내는 명세로 공통 모듈(`createAcpConfig`)을 본다.

import { describe, expect, it } from 'vitest'
import type { AcpSessionConfigOption } from '../../../shared/acp/v2'
import { ACP_CONFIG_DEFAULT, createAcpConfig, type AcpConfigSpec } from './acp-config'
import { AcpPortError } from './acp-port'

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
function rig(overrides: Partial<AcpConfigSpec> = {}) {
  const log: string[] = []
  const emitted: AcpSessionConfigOption[][] = []
  const spec: AcpConfigSpec = {
    configId: 'mode',
    name: '모드',
    category: 'mode',
    initial: 'default',
    options: () => [
      { value: 'default', name: '기본' },
      { value: 'plan', name: '계획' }
    ],
    accepts: (value) => ['default', 'plan'].includes(value),
    apply: (value) => {
      log.push(`apply ${value}`)
    },
    ...overrides
  }
  const effort: AcpConfigSpec = {
    configId: 'effort',
    name: '생각 수준',
    category: 'thought_level',
    initial: ACP_CONFIG_DEFAULT,
    options: () => [{ value: 'low', name: 'low' }],
    accepts: (value) => value === 'low',
    apply: () => undefined
  }
  const config = createAcpConfig([spec, effort], (options) => {
    log.push(
      `update ${options.map((option) => `${option.configId}=${String(option.currentValue)}`).join(',')}`
    )
    emitted.push(options)
  })
  return { config, log, emitted }
}

const code = async (promise: Promise<unknown>): Promise<number | undefined> =>
  promise.then(
    () => undefined,
    (error: unknown) => (error instanceof AcpPortError ? error.error.code : NaN)
  )

describe('0352 IT-01 설정 옵션 계약', () => {
  it('목록은 전체이고 지금 값이 선택지에 없으면 선택지에 더해 알린다', () => {
    const r = rig()
    r.config.announce()
    expect(r.emitted).toEqual([
      [
        {
          configId: 'mode',
          name: '모드',
          category: 'mode',
          type: 'select',
          currentValue: 'default',
          options: [
            { value: 'default', name: '기본' },
            { value: 'plan', name: '계획' }
          ]
        },
        {
          configId: 'effort',
          name: '생각 수준',
          category: 'thought_level',
          type: 'select',
          currentValue: ACP_CONFIG_DEFAULT,
          options: [
            { value: ACP_CONFIG_DEFAULT, name: ACP_CONFIG_DEFAULT },
            { value: 'low', name: 'low' }
          ]
        }
      ]
    ])
    expect(r.config.value('mode')).toBe('default')
    expect(r.config.value('nope')).toBeUndefined()
  })

  it('바꾸면 적용 → 갱신 → 응답 차례이고, 응답은 바뀐 뒤의 전체 목록이다', async () => {
    const r = rig()
    const response = await r.config
      .set({ sessionId: 's', configId: 'mode', type: 'id', value: 'plan' })
      .then((value) => {
        r.log.push('response')
        return value
      })
    expect(r.log).toEqual(['apply plan', 'update mode=plan,effort=default', 'response'])
    expect(response.configOptions).toEqual(r.emitted[0])
    expect(r.config.value('mode')).toBe('plan')
  })

  it('지금 값과 같으면 하네스를 부르지 않고 알리지도 않는다', async () => {
    const r = rig()
    const response = await r.config.set({
      sessionId: 's',
      configId: 'mode',
      type: 'id',
      value: 'default'
    })
    expect(r.log).toEqual([])
    expect(response.configOptions.map((option) => option.currentValue)).toEqual([
      'default',
      ACP_CONFIG_DEFAULT
    ])
  })

  it('모르는 id · 선택형이 아닌 값 · 받지 않는 값은 -32602 이고 그대로다', async () => {
    const r = rig()
    expect(
      await code(r.config.set({ sessionId: 's', configId: 'nope', type: 'id', value: 'x' }))
    ).toBe(-32602)
    expect(
      await code(r.config.set({ sessionId: 's', configId: 'mode', type: 'boolean', value: true }))
    ).toBe(-32602)
    expect(
      await code(r.config.set({ sessionId: 's', configId: 'mode', type: 'id', value: 'bypass' }))
    ).toBe(-32602)
    expect(r.log).toEqual([])
    expect(r.config.value('mode')).toBe('default')
  })

  it('하네스 적용 실패와 목록 읽기 실패는 -32603 이고 그대로다', async () => {
    const failing = rig({
      apply: () => {
        throw new Error('sdk rejected')
      }
    })
    expect(
      await code(
        failing.config.set({ sessionId: 's', configId: 'mode', type: 'id', value: 'plan' })
      )
    ).toBe(-32603)
    expect(failing.config.value('mode')).toBe('default')
    expect(failing.emitted).toEqual([])

    const unreadable = rig({
      accepts: async () => {
        throw new Error('catalog unavailable')
      }
    })
    expect(
      await code(
        unreadable.config.set({ sessionId: 's', configId: 'mode', type: 'id', value: 'plan' })
      )
    ).toBe(-32603)
    expect(unreadable.config.value('mode')).toBe('default')
  })

  it('하네스가 스스로 바꾼 값은 다를 때만 알리고, 모르는 id 는 버린다', () => {
    const r = rig()
    r.config.report('mode', 'default')
    r.config.report('nope', 'x')
    expect(r.log).toEqual([])
    r.config.report('mode', 'plan')
    expect(r.log).toEqual(['update mode=plan,effort=default'])
    expect(r.config.value('mode')).toBe('plan')
  })

  it('동시에 온 요청은 받은 차례대로 하나씩 적용한다', async () => {
    const order: string[] = []
    let release: () => void = () => undefined
    const gate = new Promise<void>((resolve) => (release = resolve))
    const r = rig({
      accepts: () => true,
      apply: async (value) => {
        order.push(`start ${value}`)
        if (value === 'plan') await gate
        order.push(`end ${value}`)
      }
    })
    const first = r.config.set({ sessionId: 's', configId: 'mode', type: 'id', value: 'plan' })
    const second = r.config.set({ sessionId: 's', configId: 'mode', type: 'id', value: 'other' })
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(order).toEqual(['start plan'])
    release()
    await Promise.all([first, second])
    expect(order).toEqual(['start plan', 'end plan', 'start other', 'end other'])
    expect(r.config.value('mode')).toBe('other')
  })
})
