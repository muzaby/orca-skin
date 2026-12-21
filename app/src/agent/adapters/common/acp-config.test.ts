// 0352 표 C1 — 설정 모듈(`createAcpConfig`) 보호 IT-01 밖 분기.
import { describe, expect, it, vi } from 'vitest'
import { createAcpConfig, type AcpConfigSpec } from './acp-config'
import { ACP_INTERNAL_ERROR, ACP_INVALID_PARAMS } from './acp-port'

function makeSpec(overrides: Partial<AcpConfigSpec> = {}): AcpConfigSpec {
  return {
    configId: 'mode',
    name: '모드',
    category: 'mode',
    initial: 'default',
    options: () => [
      { value: 'default', name: '기본' },
      { value: 'plan', name: '계획' }
    ],
    accepts: () => true,
    apply: () => undefined,
    ...overrides
  }
}

describe('createAcpConfig — 표 C1 (VP-07)', () => {
  it('받는 값이 느슨한 명세(accepts: () => true)에 선택형 아닌 값이면 -32602 이다', async () => {
    const apply = vi.fn()
    const config = createAcpConfig([makeSpec({ apply })], vi.fn())
    await expect(
      config.set({ sessionId: 's', configId: 'mode', type: 'boolean', value: true })
    ).rejects.toMatchObject({ error: { code: ACP_INVALID_PARAMS } })
    expect(apply).not.toHaveBeenCalled()
  })

  it('적용·목록 읽기가 Error 를 던지면 그 message 로 -32603, Error 아닌 값을 던지면 String(error) 로 -32603 이다', async () => {
    const configErrApply = createAcpConfig(
      [
        makeSpec({
          apply: () => {
            throw new Error('boom-apply')
          }
        })
      ],
      vi.fn()
    )
    await expect(
      configErrApply.set({ sessionId: 's', configId: 'mode', type: 'id', value: 'plan' })
    ).rejects.toMatchObject({
      error: { code: ACP_INTERNAL_ERROR, message: 'boom-apply' }
    })

    const configStrApply = createAcpConfig(
      [
        makeSpec({
          apply: () => {
            throw 42
          }
        })
      ],
      vi.fn()
    )
    await expect(
      configStrApply.set({ sessionId: 's', configId: 'mode', type: 'id', value: 'plan' })
    ).rejects.toMatchObject({
      error: { code: ACP_INTERNAL_ERROR, message: '42' }
    })

    const configErrAccepts = createAcpConfig(
      [
        makeSpec({
          accepts: () => {
            throw new Error('boom-accepts')
          }
        })
      ],
      vi.fn()
    )
    await expect(
      configErrAccepts.set({ sessionId: 's', configId: 'mode', type: 'id', value: 'plan' })
    ).rejects.toMatchObject({
      error: { code: ACP_INTERNAL_ERROR, message: 'boom-accepts' }
    })

    const configStrAccepts = createAcpConfig(
      [
        makeSpec({
          accepts: () => {
            throw 'raw-accepts-fail'
          }
        })
      ],
      vi.fn()
    )
    await expect(
      configStrAccepts.set({ sessionId: 's', configId: 'mode', type: 'id', value: 'plan' })
    ).rejects.toMatchObject({
      error: { code: ACP_INTERNAL_ERROR, message: 'raw-accepts-fail' }
    })
  })

  it('지금 값이 이미 선택지에 있으면 list() 가 중복 선택지를 더하지 않는다', () => {
    const config = createAcpConfig([makeSpec({ initial: 'plan' })], vi.fn())
    const [item] = config.list()
    expect(item?.currentValue).toBe('plan')
    expect(item?.type === 'select' ? item.options : undefined).toEqual([
      { value: 'default', name: '기본' },
      { value: 'plan', name: '계획' }
    ])
  })

  it('value() 는 모르는 id 에 대해 undefined 를 돌려준다', () => {
    const config = createAcpConfig([makeSpec()], vi.fn())
    expect(config.value('mode')).toBe('default')
    expect(config.value('unknown-id')).toBeUndefined()
  })

  it('report() 로 바꾼 값은 이후 set() 시 같으면 하네스를 부르지 않는다', async () => {
    const apply = vi.fn()
    const emit = vi.fn()
    const config = createAcpConfig([makeSpec({ apply })], emit)
    config.report('mode', 'plan')
    expect(emit).toHaveBeenCalledTimes(1)
    expect(config.value('mode')).toBe('plan')
    await config.set({ sessionId: 's', configId: 'mode', type: 'id', value: 'plan' })
    expect(apply).not.toHaveBeenCalled()
    expect(emit).toHaveBeenCalledTimes(1)
  })
})
