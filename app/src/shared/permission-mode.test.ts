import { describe, it, expect } from 'vitest'
import {
  coercePermissionMode,
  coerceAutoPermissionModeForModelName,
  DEFAULT_PERMISSION_MODE,
  NORMALIZED_MODES,
  PLAN_APPROVED_MODE,
  fromUiPermissionMode,
  type NormalizedPermissionMode
} from './permission-mode'
import {
  toClaudePermissionMode,
  fromClaudePermissionMode,
  type ClaudePermissionMode
} from '../agent/shared/harnesses/claude/permission-mode'

describe('permission-mode 정규화', () => {
  it('NORMALIZED_MODES 는 6종이고 중복이 없다', () => {
    expect(NORMALIZED_MODES).toHaveLength(6)
    expect(new Set(NORMALIZED_MODES).size).toBe(6)
  })

  it('toClaudePermissionMode 는 6종 전수를 SDK camelCase 로 매핑한다', () => {
    const expected: Record<NormalizedPermissionMode, ClaudePermissionMode> = {
      default: 'default',
      accept_edits: 'acceptEdits',
      plan: 'plan',
      dont_ask: 'dontAsk',
      bypass: 'bypassPermissions',
      auto_classified: 'auto'
    }
    for (const mode of NORMALIZED_MODES) {
      expect(toClaudePermissionMode(mode)).toBe(expected[mode])
    }
  })

  it('매핑 결과는 SDK PermissionMode 6종 유니온에 속한다', () => {
    const sdkUnion: ClaudePermissionMode[] = [
      'default',
      'acceptEdits',
      'bypassPermissions',
      'plan',
      'dontAsk',
      'auto'
    ]
    for (const mode of NORMALIZED_MODES) {
      expect(sdkUnion).toContain(toClaudePermissionMode(mode))
    }
  })

  it('SDK 보고 6종을 정규화하고 unknown·미지정 값은 무시한다(0249 VP-38)', () => {
    const cases = [
      ['default', 'default'],
      ['acceptEdits', 'accept_edits'],
      ['plan', 'plan'],
      ['dontAsk', 'dont_ask'],
      ['bypassPermissions', 'bypass'],
      ['auto', 'auto_classified']
    ] as const
    for (const [sdk, normalized] of cases) {
      expect(fromClaudePermissionMode(sdk)).toBe(normalized)
    }
    for (const value of [undefined, null, '', 'unknown', 'accept_edits', 'PLAN', {}, 1]) {
      expect(fromClaudePermissionMode(value)).toBeUndefined()
    }
  })

  it('fromUiPermissionMode 는 UI 2종을 정규화 어휘로 올린다', () => {
    expect(fromUiPermissionMode('plan')).toBe('plan')
    expect(fromUiPermissionMode('acceptEdits')).toBe('accept_edits')
  })

  it('round-trip: UI → 정규화 → SDK 는 유효한 SDK 값을 낸다', () => {
    expect(toClaudePermissionMode(fromUiPermissionMode('plan'))).toBe('plan')
    expect(toClaudePermissionMode(fromUiPermissionMode('acceptEdits'))).toBe('acceptEdits')
  })
})

// 기본 권한 모드의 SSOT (AC18 · D-012).
//
// **이 describe 혼자로는 계약이 성립하지 않는다.** 계약은 "두 소비처가 이 상수 하나를 읽는다"
// 인데 소비처는 renderer(`chatReducer.initialChatState`)와 main(`PermissionModeController`)에
// 나뉘어 있고, 레이어 경계상 한 테스트가 둘 다 import 할 수 없다.
//
// 그래서 세 자리가 모두 **리터럴** 을 단언한다 — 여기(상수) ·
// `chatReducer.permission.test.ts` · `permission-mode-controller.test.ts`.
// `DEFAULT_PERMISSION_MODE` 를 바꾸면 셋이 **함께** 빨개진다. 한쪽이 자기 리터럴로 되돌아가면
// 그 하나만 초록으로 남아 드리프트가 드러난다. (`toBe(DEFAULT_PERMISSION_MODE)` 로 적으면
// 항등식이라 무엇을 바꿔도 통과한다 — 그래서 쓰지 않는다.)
describe('DEFAULT_PERMISSION_MODE — 렌더러·main 공용 기본값', () => {
  it('현재 기본은 auto_classified 다 (D-012 — plan 에서 옮겼다)', () => {
    expect(DEFAULT_PERMISSION_MODE).toBe('auto_classified')
  })

  it('정규화 모드 전수에 속한다', () => {
    expect(NORMALIZED_MODES).toContain(DEFAULT_PERMISSION_MODE)
  })

  it('SDK 어휘로 매핑된다 — 소비처가 그대로 넘겨도 깨지지 않는다', () => {
    expect(toClaudePermissionMode(DEFAULT_PERMISSION_MODE)).toBe('auto')
  })

  it('계획 승인 모드와는 다른 값이다 — 둘을 한 상수로 합치지 않는다', () => {
    expect(DEFAULT_PERMISSION_MODE).not.toBe(PLAN_APPROVED_MODE)
  })
})

// 0215 VP-15 (MD-03 ↔ UT) — 지원하지 않는 모델에서의 '자동' 강등.
describe('coerceAutoPermissionMode (AT-12·AT-14 · D-010)', () => {
  it('haiku + auto_classified 는 accept_edits 로 내려앉는다', () => {
    expect(coercePermissionMode('auto_classified', { alias: 'haiku', model: null }, 'code')).toBe(
      'accept_edits'
    )
    expect(
      coercePermissionMode(
        'auto_classified',
        { alias: 'custom', model: 'claude-haiku-4-5' },
        'code'
      )
    ).toBe('accept_edits')
  })

  it('비-haiku 는 그대로다 — 양성 짝', () => {
    expect(
      coercePermissionMode(
        'auto_classified',
        { alias: 'sonnet', model: 'claude-sonnet-4-6' },
        'code'
      )
    ).toBe('auto_classified')
  })

  // 0258 AC8 — 정식 ID 의 Haiku 5.5 는 자동을 지원한다(CLI 2.1.296 init permissionMode 'auto' 실측).
  // 별칭만(model null)은 0215 규칙대로 강등된다(위 케이스).
  it('claude-haiku-5-5 + auto_classified 는 그대로다', () => {
    expect(
      coercePermissionMode('auto_classified', { alias: 'haiku', model: 'claude-haiku-5-5' }, 'code')
    ).toBe('auto_classified')
    expect(
      coerceAutoPermissionModeForModelName('auto_classified', 'claude-haiku-5-5', 'code')
    ).toBe('auto_classified')
  })

  it('auto 가 아닌 모드는 haiku 에서도 손대지 않는다', () => {
    for (const mode of ['default', 'accept_edits', 'plan', 'dont_ask', 'bypass'] as const) {
      expect(coercePermissionMode(mode, { alias: 'haiku', model: null }, 'code')).toBe(mode)
    }
  })

  it('이름만 아는 호출부(main)는 이름 축으로만 판정한다 (D-011)', () => {
    expect(
      coerceAutoPermissionModeForModelName('auto_classified', 'claude-haiku-4-5', 'code')
    ).toBe('accept_edits')
    expect(
      coerceAutoPermissionModeForModelName('auto_classified', 'claude-sonnet-4-6', 'code')
    ).toBe('auto_classified')
    // r4: 구체적인 지원 모델을 확인할 수 없으면 자동을 허용하지 않는다.
    expect(coerceAutoPermissionModeForModelName('auto_classified', undefined, 'code')).toBe(
      'accept_edits'
    )
  })
})

describe('0304 resolved permission evidence', () => {
  it.each(['work', 'code'] as const)('uses evidence priority for %s', (kind) => {
    const fallback = kind === 'work' ? 'default' : 'accept_edits'
    expect(
      coercePermissionMode(
        'auto_classified',
        { alias: 'haiku', model: 'haiku', resolvedModel: 'claude-haiku-5-5' },
        kind
      )
    ).toBe('auto_classified')
    expect(coercePermissionMode('auto_classified', { alias: 'haiku', model: 'haiku' }, kind)).toBe(
      fallback
    )
    expect(
      coercePermissionMode(
        'auto_classified',
        { alias: 'haiku', model: 'claude-haiku-5-5', resolvedModel: 'claude-haiku-4-5' },
        kind
      )
    ).toBe(fallback)
  })
})
