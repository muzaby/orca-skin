// ACP v2 세션 설정 옵션(ADR-020) — 에이전트 포트가 하네스 설정을 선택형 옵션으로 알리고 바꾼다.
//
// 규칙(ACP v2 session-config-options):
// - 목록은 늘 전체다. 바뀔 때마다 `config_option_update` 로 알리고, 요청한 쪽의 몫은 응답보다 먼저 낸다.
// - 모르는 configId · 선택형이 아닌 값 · 받지 않는 값은 -32602 이고 설정은 그대로다.
// - 하네스에 적용하다 실패하면 -32603 이고 설정은 그대로다. 지금 값과 같으면 하네스를 부르지 않는다.
// - 하네스가 스스로 바꾼 값(예: Claude 의 계획 승인 뒤 권한 모드)은 `report` 로 알린다.
// 하네스를 모른다 — 선택지·받는 값·적용은 하네스별 명세가 준다.

import type {
  AcpSessionConfigOption,
  AcpSessionConfigOptionCategory,
  AcpSessionConfigSelectOption,
  AcpSetSessionConfigOptionRequest,
  AcpSetSessionConfigOptionResponse
} from '../../../shared/acp/v2'
import { ACP_INTERNAL_ERROR, ACP_INVALID_PARAMS, AcpPortError } from './acp-port'

/** 하네스 기본값을 뜻하는 값 id — 요청에 값이 없을 때의 지금 값이다. */
export const ACP_CONFIG_DEFAULT = 'default'

export interface AcpConfigSpec {
  configId: string
  name: string
  category: AcpSessionConfigOptionCategory
  /** 시작 값. */
  initial: string
  /** 알릴 선택지(지금 값은 늘 더해진다). */
  options(): AcpSessionConfigSelectOption[]
  /** 이 값으로 바꿀 수 있는가. 거짓이면 -32602, 던지면(목록을 읽지 못함) -32603. */
  accepts(value: string): boolean | Promise<boolean>
  /** 하네스에 적용한다. 던지면 -32603. */
  apply(value: string): void | Promise<void>
}

export interface AcpConfig {
  /** 지금 목록(전체). */
  list(): AcpSessionConfigOption[]
  /** 지금 값. 모르는 id 는 undefined. */
  value(configId: string): string | undefined
  set(request: AcpSetSessionConfigOptionRequest): Promise<AcpSetSessionConfigOptionResponse>
  /** 하네스가 스스로 바꾼 값 — 다르면 목록을 알린다. 모르는 id 는 버린다. */
  report(configId: string, value: string): void
  /** 지금 목록을 알린다(채널을 열 때 · 선택지가 바뀔 때). */
  announce(): void
}

const invalid = (message: string): AcpPortError =>
  new AcpPortError({ code: ACP_INVALID_PARAMS, message })

export function createAcpConfig(
  specs: readonly AcpConfigSpec[],
  emit: (configOptions: AcpSessionConfigOption[]) => void
): AcpConfig {
  const current = new Map(specs.map((spec) => [spec.configId, spec.initial]))
  let queue: Promise<unknown> = Promise.resolve()

  const list = (): AcpSessionConfigOption[] =>
    specs.map((spec) => {
      const value = current.get(spec.configId)!
      const options = spec.options()
      const all = options.some((option) => option.value === value)
        ? options
        : [{ value, name: value }, ...options]
      return {
        configId: spec.configId,
        name: spec.name,
        category: spec.category,
        type: 'select',
        currentValue: value,
        options: all as [AcpSessionConfigSelectOption, ...AcpSessionConfigSelectOption[]]
      }
    })
  const announce = (): void => emit(list())

  const apply = async (
    request: AcpSetSessionConfigOptionRequest
  ): Promise<AcpSetSessionConfigOptionResponse> => {
    const spec = specs.find((item) => item.configId === request.configId)
    if (!spec) throw invalid(`모르는 설정: ${request.configId}`)
    if (request.type !== 'id') throw invalid(`선택형 설정이다: ${request.configId}`)
    const value = request.value
    if (value === current.get(spec.configId)) return { configOptions: list() }
    let accepted: boolean
    try {
      accepted = await spec.accepts(value)
    } catch (error) {
      throw new AcpPortError({
        code: ACP_INTERNAL_ERROR,
        message: error instanceof Error ? error.message : String(error)
      })
    }
    if (!accepted) throw invalid(`받지 않는 값: ${request.configId}=${value}`)
    try {
      await spec.apply(value)
    } catch (error) {
      throw new AcpPortError({
        code: ACP_INTERNAL_ERROR,
        message: error instanceof Error ? error.message : String(error)
      })
    }
    current.set(spec.configId, value)
    announce()
    return { configOptions: list() }
  }

  return {
    list,
    value: (configId) => current.get(configId),
    set(request) {
      const run = queue.then(() => apply(request))
      queue = run.catch(() => undefined)
      return run
    },
    report(configId, value) {
      if (!current.has(configId) || current.get(configId) === value) return
      current.set(configId, value)
      announce()
    },
    announce
  }
}
