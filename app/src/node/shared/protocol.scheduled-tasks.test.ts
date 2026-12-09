// 예약 작업 trigger — IPC 스키마 쪽. cron 변환·판정 자체는 src/shared/scheduled-tasks.test.ts.
import { describe, expect, it } from 'vitest'
import { isValidTrigger, type TriggerSpec } from '../../shared/scheduled-tasks'
import { TriggerSpecSchema } from './protocol'

describe('triggerToCron', () => {
  it.each<[string, TriggerSpec]>([
    ['요일 0개', { kind: 'custom', days: [], at: { hour: 9, minute: 0 } }],
    ['요일 중복', { kind: 'custom', days: [1, 1], at: { hour: 9, minute: 0 } }],
    ['시 범위 밖', { kind: 'daily', at: { hour: 24, minute: 0 } }],
    ['분 범위 밖', { kind: 'daily', at: { hour: 9, minute: 60 } }],
    ['요일 범위 밖', { kind: 'weekly', day: 7 as never, at: { hour: 9, minute: 0 } }],
    ['소수 시각', { kind: 'daily', at: { hour: 9.5, minute: 0 } }]
  ])('거부: %s', (_name, trigger) => {
    // IPC 스키마도 같은 규칙으로 거부한다(EP-2 자리 ①).
    expect(isValidTrigger(trigger)).toBe(false)
    expect(TriggerSpecSchema.safeParse(trigger).success).toBe(false)
  })

  it('IPC 스키마가 유효한 네 형태를 그대로 통과시킨다', () => {
    const triggers: TriggerSpec[] = [
      { kind: 'hourly' },
      { kind: 'daily', at: { hour: 9, minute: 30 } },
      { kind: 'weekly', day: 3, at: { hour: 7, minute: 0 } },
      { kind: 'custom', days: [1, 4], at: { hour: 22, minute: 30 } }
    ]
    for (const trigger of triggers) expect(TriggerSpecSchema.parse(trigger)).toEqual(trigger)
  })
})
