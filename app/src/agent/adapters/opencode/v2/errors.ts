import type { ClassifiedError } from '../../../../shared/ipc'
import { isRecord } from '../../../../shared/obj'
import { makeClassifiedError } from '../../../../node/infra/errors'

type Category = ClassifiedError['category']

/** 앱이 만든 오류. 문구를 그대로 보여 준다. */
export class OpenCodeChannelError extends Error {
  constructor(
    message: string,
    readonly category: Category = 'provider_connection_error'
  ) {
    super(message)
  }
}

/** 서버 API가 던지는 오류의 종류. 앱이 만든 오류와 연결 오류에는 없다. */
export function openCodeErrorTag(error: unknown): string | undefined {
  return error instanceof Error && '_tag' in error ? String(error._tag) : undefined
}

/**
 * 서버와 제공자의 오류를 앱의 분류로 옮긴다. 제공자의 원문에는 인증값이 섞일 수 있어 정해진 문구만 내보낸다.
 * `overflow` — 같은 답변에서 자동 요약이 실패했다. 서버는 문맥 한도 초과를 따로 알려 주지 않는다.
 */
export function classifyOpenCodeError(error: unknown, overflow = false): ClassifiedError {
  const result = (category: Category, text: string): ClassifiedError =>
    makeClassifiedError(category, text, { provider: 'opencode', retryable: false })
  if (error instanceof OpenCodeChannelError) return result(error.category, error.message)
  if (openCodeErrorTag(error) === 'InvalidRequestError' && 'field' in (error as object))
    return result(
      'stream_error',
      'OpenCode가 첨부 파일을 읽지 못했습니다. 파일이 그대로 있는지 확인해 주세요.'
    )
  if (error instanceof Error && !openCodeErrorTag(error) && error.name !== 'ClientError')
    return result('provider_connection_error', error.message)

  const { type, status, message, response } = isRecord(error) ? error : {}
  if (status === 403 && isRestrictedFreeTier(message, response))
    return result(
      'permission_denied',
      'OpenCode 무료 모델은 공급자 정책상 OpenCode 앱에서만 사용할 수 있어 Orcinus orca의 요청이 거절되었습니다(403). 엔진 및 모델에서 외부 앱 사용이 허용된 공급자를 설정한 뒤 모델을 선택해 주세요.'
    )
  if (status === 403)
    return result(
      'permission_denied',
      'OpenCode 모델 공급자가 요청을 거절했습니다(403). 공급자의 모델 사용 권한과 계정 정책을 확인해 주세요.'
    )
  if (status === 401 || type === 'provider.auth')
    return result(
      'auth_error',
      'OpenCode 모델 인증에 실패했습니다. 엔진 및 모델에서 공급자의 API 키와 인증 설정을 확인해 주세요.'
    )
  if (status === 429 || type === 'provider.rate-limit')
    return result(
      'provider_connection_error',
      'OpenCode 모델 공급자의 요청 한도에 도달했습니다(429). 사용량과 잔액을 확인한 뒤 다시 시도해 주세요.'
    )
  if (type === 'compaction.failed' || (overflow && type === 'provider.invalid-request'))
    return result(
      'stream_error',
      'OpenCode 모델의 컨텍스트 한도를 초과했습니다. 새 대화에서 다시 시도해 주세요.'
    )
  return result(
    'stream_error',
    'OpenCode 응답이 실패했습니다. 모델 공급자와 서버 연결 상태를 확인한 뒤 다시 시도해 주세요.'
  )
}

const RESTRICTED = /free tier can only be used from within OpenCode/i

function isRestrictedFreeTier(message: unknown, response: unknown): boolean {
  const body = isRecord(response) ? response.body : undefined
  return RESTRICTED.test(String(message)) || RESTRICTED.test(String(body))
}
