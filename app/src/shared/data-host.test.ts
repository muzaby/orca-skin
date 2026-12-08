import { describe, expect, it } from 'vitest'
import {
  SESSION_LOAD_CANCELLED,
  SessionLoadCancelSchema,
  SessionLoadRequestIdSchema
} from './data-host'

describe('세션 로드 취소 스키마', () => {
  it('음이 아닌 정수 requestId만 허용하고 추가 키를 거부한다', () => {
    expect(SESSION_LOAD_CANCELLED).toBe('세션 로드가 취소됐다')
    expect(SessionLoadRequestIdSchema.safeParse(0).success).toBe(true)
    expect(SessionLoadRequestIdSchema.safeParse(-1).success).toBe(false)
    expect(SessionLoadRequestIdSchema.safeParse(1.5).success).toBe(false)
    expect(SessionLoadCancelSchema.safeParse({ requestId: 7 }).success).toBe(true)
    expect(SessionLoadCancelSchema.safeParse({ requestId: 7, extra: true }).success).toBe(false)
    expect(SessionLoadCancelSchema.safeParse({}).success).toBe(false)
  })
})
