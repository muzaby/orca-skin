import { describe, it, expect } from 'vitest'
import {
  OpenContextFileRequestSchema,
  OpenPathRequestSchema,
  SendChatMessageSchema,
  SetPermissionModeSchema
} from './protocol'

const base = { sessionId: null, projectId: null, text: 'hi' }

describe('SendChatMessageSchema — 제품 에이전트 종류', () => {
  it.each(['code', 'work'])('종류 %s를 모델·권한 선택과 별도로 전달한다', (agentKind) => {
    const parsed = SendChatMessageSchema.parse({
      ...base,
      agentKind,
      providerKey: 'claude-bedrock',
      modelFamily: 'sonnet',
      permissionMode: 'plan'
    })
    expect(parsed).toMatchObject({
      agentKind,
      providerKey: 'claude-bedrock',
      modelFamily: 'sonnet',
      permissionMode: 'plan'
    })
  })

  it('생략값을 파서에서 code로 덮지 않아 기존 세션·lease의 상속을 보존한다', () => {
    expect(SendChatMessageSchema.parse(base).agentKind).toBeUndefined()
    expect(
      SendChatMessageSchema.parse({ ...base, sessionId: 'existing-work' }).agentKind
    ).toBeUndefined()
    expect(
      SendChatMessageSchema.parse({ ...base, forkFrom: 'existing-work' }).agentKind
    ).toBeUndefined()
  })

  it.each(['coding', 'claude', 'opencode', 'bypass', 'cowork', '', null, true])(
    '다른 축이나 미등록 값 %s는 종류로 수용하지 않는다',
    (agentKind) => {
      expect(SendChatMessageSchema.safeParse({ ...base, agentKind }).success).toBe(false)
    }
  )

  it('클라이언트의 프로필 지침·키는 실행 입력으로 통과시키지 않는다', () => {
    const parsed = SendChatMessageSchema.parse({
      ...base,
      agentKind: 'work',
      agentInstructions: 'untrusted client instructions',
      agentProfileKey: 'client-chosen-key'
    })
    expect(parsed).not.toHaveProperty('agentInstructions')
    expect(parsed).not.toHaveProperty('agentProfileKey')
  })
})

const requirementAnchor = (overrides: Record<string, unknown> = {}): Record<string, unknown> => ({
  sessionId: 'session-1',
  baselineCommit: '3486398aecbc2b97e42d3dba1aae8d13b18d186c',
  filePath: 'app/src/agent/adapters/claude/adapter.ts',
  oldLine: 51,
  newLine: 60,
  hunkHeader: '@@ -51,2 +60,3 @@',
  contextBefore: ['before 1', 'before 2'],
  contextAfter: ['after 1'],
  comment: '이 블록은 유지되어야 한다.',
  createdAt: 1_725_000_000_000,
  ...overrides
})

describe('SendChatMessageSchema — permissionMode (정규화 6종)', () => {
  it('permissionMode/model 선택 필드 부재를 허용', () => {
    expect(SendChatMessageSchema.safeParse(base).success).toBe(true)
  })

  it('providerKey/modelFamily optional 필드를 허용한다', () => {
    expect(
      SendChatMessageSchema.safeParse({
        ...base,
        providerKey: 'claude-bedrock',
        modelFamily: 'sonnet'
      }).success
    ).toBe(true)
  })

  it('정규화 6종을 모두 허용', () => {
    for (const mode of [
      'default',
      'accept_edits',
      'plan',
      'dont_ask',
      'bypass',
      'auto_classified'
    ]) {
      expect(SendChatMessageSchema.safeParse({ ...base, permissionMode: mode }).success).toBe(true)
    }
  })

  it('SDK camelCase(acceptEdits/bypassPermissions)나 알 수 없는 모드를 거부', () => {
    for (const mode of ['acceptEdits', 'bypassPermissions', 'nope']) {
      expect(SendChatMessageSchema.safeParse({ ...base, permissionMode: mode }).success).toBe(false)
    }
  })
})

describe('SendChatMessageSchema — cwd', () => {
  it('새 세션 cwd payload 를 허용하고 빈 문자열은 거부한다', () => {
    expect(SendChatMessageSchema.safeParse({ ...base, cwd: '/repo/orcinus-orca' }).success).toBe(
      true
    )
    expect(SendChatMessageSchema.safeParse({ ...base, cwd: null }).success).toBe(true)
    expect(SendChatMessageSchema.safeParse({ ...base, cwd: '' }).success).toBe(false)
  })
})

describe('OpenContextFileRequestSchema', () => {
  it('requires a nonempty path and a bounded nonempty session id', () => {
    expect(
      OpenContextFileRequestSchema.safeParse({ path: '/work/a.md', sessionId: 'work' }).success
    ).toBe(true)
    expect(
      OpenContextFileRequestSchema.safeParse({ path: '/work/a.md', sessionId: 's'.repeat(256) })
        .success
    ).toBe(true)
    for (const request of [
      { path: '', sessionId: 'work' },
      { path: '/work/a.md' },
      { path: '/work/a.md', sessionId: '' },
      { path: '/work/a.md', sessionId: 's'.repeat(257) }
    ])
      expect(OpenContextFileRequestSchema.safeParse(request).success).toBe(false)
  })
})

describe('OpenPathRequestSchema', () => {
  it('열 경로를 검증한다', () => {
    expect(
      OpenPathRequestSchema.safeParse({ path: '/repo/orcinus-orca', mode: 'directory' }).success
    ).toBe(true)
    expect(OpenPathRequestSchema.safeParse({ path: '', mode: 'directory' }).success).toBe(false)
  })

  // 0211 ΔV5 D-108 — 모드는 **필수**다. optional 로 두고 미지정을 파일 허용으로 접으면
  // 기존 호출부가 조용히 넓어진다(fail-open).
  it('모드가 없거나 목록 밖이면 거절한다', () => {
    expect(OpenPathRequestSchema.safeParse({ path: '/repo/orcinus-orca' }).success).toBe(false)
    expect(
      OpenPathRequestSchema.safeParse({ path: '/repo/orcinus-orca', mode: 'any' }).success
    ).toBe(false)
    expect(OpenPathRequestSchema.safeParse({ path: '/repo/a.ts', mode: 'reveal' }).success).toBe(
      true
    )
  })
})

describe('SetPermissionModeSchema', () => {
  it('유효한 sessionId + 정규화 모드를 허용', () => {
    expect(SetPermissionModeSchema.safeParse({ sessionId: 's1', mode: 'bypass' }).success).toBe(
      true
    )
  })

  it('빈 sessionId 를 거부', () => {
    expect(SetPermissionModeSchema.safeParse({ sessionId: '', mode: 'plan' }).success).toBe(false)
  })

  it('알 수 없는 모드를 거부', () => {
    expect(
      SetPermissionModeSchema.safeParse({ sessionId: 's1', mode: 'acceptEdits' }).success
    ).toBe(false)
  })
})

describe('SendChatMessageSchema — effort', () => {
  it('effort 5종을 모두 허용한다', () => {
    for (const effort of ['low', 'medium', 'high', 'xhigh', 'max']) {
      expect(SendChatMessageSchema.safeParse({ ...base, effort }).success).toBe(true)
    }
  })

  it('알 수 없는 effort 를 거부한다', () => {
    expect(SendChatMessageSchema.safeParse({ ...base, effort: 'extreme' }).success).toBe(false)
  })
})

describe('SendChatMessageSchema — attachments', () => {
  const base = { sessionId: null, projectId: null, text: 'hello' }

  it('defaults attachments to [] for legacy payloads', () => {
    const parsed = SendChatMessageSchema.parse(base)
    expect(parsed.attachments).toEqual([])
  })

  it('accepts path and inline composer attachment variants', () => {
    expect(
      SendChatMessageSchema.safeParse({
        ...base,
        attachments: [
          {
            kind: 'path',
            path: '/home/user/a.md',
            name: 'a.md',
            mimeType: 'text/markdown',
            sourceKind: 'dialog'
          },
          {
            kind: 'inline',
            data: 'abc',
            name: 'paste.png',
            mimeType: 'image/png',
            sourceKind: 'clipboard'
          }
        ]
      }).success
    ).toBe(true)
  })
})

describe('SendChatMessageSchema — requirements', () => {
  const base = { sessionId: null, projectId: null, text: 'hello' }

  it('defaults requirements to [] for legacy payloads', () => {
    const parsed = SendChatMessageSchema.parse(base)
    expect(parsed.requirements).toEqual([])
  })

  it('parses exact 10-key anchors and does not preserve UI-only keys', () => {
    const parsed = SendChatMessageSchema.parse({
      ...base,
      requirements: [
        {
          ...requirementAnchor(),
          id: 'ui-only',
          located: false,
          extra: 'drop-me'
        }
      ]
    })

    expect(parsed.requirements).toEqual([requirementAnchor()])
    expect(Object.keys(parsed.requirements[0] ?? {}).sort()).toEqual(
      [
        'baselineCommit',
        'comment',
        'contextAfter',
        'contextBefore',
        'createdAt',
        'filePath',
        'hunkHeader',
        'newLine',
        'oldLine',
        'sessionId'
      ].sort()
    )
  })

  it('accepts nullable old/new lines for added or deleted hunks', () => {
    expect(
      SendChatMessageSchema.safeParse({
        ...base,
        requirements: [requirementAnchor({ oldLine: null, newLine: 9 })]
      }).success
    ).toBe(true)
    expect(
      SendChatMessageSchema.safeParse({
        ...base,
        requirements: [requirementAnchor({ oldLine: 9, newLine: null })]
      }).success
    ).toBe(true)
  })

  it('rejects invalid path, cap, and epoch inputs', () => {
    expect(
      SendChatMessageSchema.safeParse({
        ...base,
        requirements: [requirementAnchor({ filePath: '../secret.txt' })]
      }).success
    ).toBe(false)
    expect(
      SendChatMessageSchema.safeParse({
        ...base,
        requirements: [requirementAnchor({ filePath: '/abs/path.txt' })]
      }).success
    ).toBe(false)
    expect(
      SendChatMessageSchema.safeParse({
        ...base,
        requirements: [requirementAnchor({ contextBefore: ['1', '2', '3', '4'] })]
      }).success
    ).toBe(false)
    expect(
      SendChatMessageSchema.safeParse({
        ...base,
        requirements: [requirementAnchor({ contextAfter: ['x'.repeat(201)] })]
      }).success
    ).toBe(false)
    expect(
      SendChatMessageSchema.safeParse({
        ...base,
        requirements: [requirementAnchor({ comment: 'x'.repeat(2001) })]
      }).success
    ).toBe(false)
    expect(
      SendChatMessageSchema.safeParse({
        ...base,
        requirements: [requirementAnchor({ createdAt: 1.5 })]
      }).success
    ).toBe(false)
  })
})

describe('SendChatMessageSchema — forkFrom/handoffFrom (0064)', () => {
  it('forkFrom 단독(새 세션 + text)을 허용한다', () => {
    expect(SendChatMessageSchema.safeParse({ ...base, forkFrom: 'src-1' }).success).toBe(true)
  })

  it('handoffFrom 은 text 생략(빈 문자열)을 허용한다 — main 이 자동 메시지로 대체', () => {
    expect(
      SendChatMessageSchema.safeParse({ ...base, text: '', handoffFrom: 'src-1' }).success
    ).toBe(true)
  })

  it('handoffFrom 없이 빈 text 는 거부한다(기존 min(1) 보존)', () => {
    expect(SendChatMessageSchema.safeParse({ ...base, text: '' }).success).toBe(false)
  })

  it('forkFrom/handoffFrom 동시 지정은 거부한다(상호 배타)', () => {
    expect(
      SendChatMessageSchema.safeParse({ ...base, forkFrom: 'a', handoffFrom: 'b' }).success
    ).toBe(false)
  })

  it('resume send(sessionId != null)와의 조합은 거부한다(새 세션 전용)', () => {
    expect(
      SendChatMessageSchema.safeParse({ ...base, sessionId: 's1', forkFrom: 'a' }).success
    ).toBe(false)
    expect(
      SendChatMessageSchema.safeParse({ ...base, sessionId: 's1', text: '', handoffFrom: 'a' })
        .success
    ).toBe(false)
  })

  it('빈 문자열 forkFrom/handoffFrom 은 거부한다', () => {
    expect(SendChatMessageSchema.safeParse({ ...base, forkFrom: '' }).success).toBe(false)
    expect(SendChatMessageSchema.safeParse({ ...base, handoffFrom: '' }).success).toBe(false)
  })
})

describe('SendChatMessageSchema — continuityLang (0127)', () => {
  it('fork/handoff 와 함께 ko/en 을 허용한다', () => {
    for (const continuityLang of ['ko', 'en']) {
      expect(
        SendChatMessageSchema.safeParse({ ...base, forkFrom: 'src-1', continuityLang }).success
      ).toBe(true)
      expect(
        SendChatMessageSchema.safeParse({ ...base, text: '', handoffFrom: 'src-1', continuityLang })
          .success
      ).toBe(true)
    }
  })

  it('continuity 없이 단독 지정은 거부한다(fork/handoff 전용)', () => {
    expect(SendChatMessageSchema.safeParse({ ...base, continuityLang: 'ko' }).success).toBe(false)
  })

  it('ko/en 외 값은 거부한다', () => {
    expect(
      SendChatMessageSchema.safeParse({ ...base, forkFrom: 'src-1', continuityLang: 'ja' }).success
    ).toBe(false)
  })
})
