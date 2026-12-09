import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  makeClaudeHookCallback,
  mergeHooks,
  adaptEnv,
  adaptExecutionConfig,
  adaptHooks,
  adaptPlugins,
  adaptSettings,
  adaptSettingSources,
  adaptSkills,
  adaptSystemPrompt,
  toClaudeHookOutput,
  toContext,
  extractCompactSummary,
  withPostCompactHook
} from './adapt'
import type { NormalizedHookHandler } from '../common/hooks'
import type { SkillInfo } from '../../../shared/ipc'
import { PRODUCT_SLUG } from '../../../shared/product'

describe('adaptPlugins', () => {
  let pluginRoot: string

  beforeEach(() => {
    pluginRoot = mkdtempSync(join(tmpdir(), 'orcinus-orca-plugin-'))
  })
  afterEach(() => {
    rmSync(pluginRoot, { recursive: true, force: true })
  })

  function seedManifest(dir: string): void {
    mkdirSync(join(dir, '.claude-plugin'), { recursive: true })
    writeFileSync(join(dir, '.claude-plugin', 'plugin.json'), '{"name":"x"}', 'utf8')
  }

  it('plugin root 부재(미지정/빈 배열/빈 값) 시 옵션 생략', () => {
    expect(adaptPlugins(undefined)).toEqual({})
    expect(adaptPlugins([])).toEqual({})
    expect(adaptPlugins(['', undefined, null])).toEqual({})
  })

  it('매니페스트(.claude-plugin/plugin.json)가 없으면 해당 root 생략 (deploy 실패/미실행 방어)', () => {
    // 경로 문자열은 있으나 실제 플러그인 매니페스트가 없는 경우 — 존재하지 않는 local plugin
    // 경로를 SDK 에 넘기지 않는다(AC#5·엣지케이스#2). 전부 탈락이면 옵션 자체 생략.
    expect(adaptPlugins([pluginRoot])).toEqual({})
  })

  it('매니페스트가 존재하면 local plugin 옵션을 만든다', () => {
    seedManifest(pluginRoot)
    expect(adaptPlugins([pluginRoot])).toEqual({
      plugins: [{ type: 'local', path: pluginRoot }]
    })
  })

  it('복수 root(Orcinus orca + user 래퍼, 0117) — 유효한 것만 순서 보존으로 담는다', () => {
    const oo = join(pluginRoot, 'orcinus-orca')
    const wrapper = join(pluginRoot, 'claude')
    const broken = join(pluginRoot, 'no-manifest')
    seedManifest(oo)
    seedManifest(wrapper)
    mkdirSync(broken, { recursive: true })
    expect(adaptPlugins([oo, broken, wrapper])).toEqual({
      plugins: [
        { type: 'local', path: oo },
        { type: 'local', path: wrapper }
      ]
    })
  })
})

describe('adaptSettingSources (0117)', () => {
  it('user 를 배제한 project/local 을 항상 명시한다', () => {
    expect(adaptSettingSources()).toEqual({ settingSources: ['project', 'local'] })
  })
})

describe('adaptSystemPrompt', () => {
  it('빈/공백 append 는 옵션 생략', () => {
    expect(adaptSystemPrompt(undefined)).toEqual({})
    expect(adaptSystemPrompt('   ')).toEqual({})
  })

  it('텍스트가 있으면 claude_code preset + append', () => {
    expect(adaptSystemPrompt('rules')).toEqual({
      systemPrompt: { type: 'preset', preset: 'claude_code', append: 'rules' }
    })
  })
})

describe('adaptSkills', () => {
  const skill = (
    name: string,
    sourceKind: 'orcinus-orca' | 'adapter',
    enabled: boolean
  ): SkillInfo => ({
    name,
    description: '',
    sourceId: sourceKind === 'orcinus-orca' ? 'orcinus-orca' : 'adapter:claude',
    sourceLabel: sourceKind === 'orcinus-orca' ? 'Orcinus orca 스킬' : 'CLAUDE 스킬',
    sourceKind,
    enabled,
    canToggle: sourceKind === 'orcinus-orca',
    canRemove: sourceKind === 'orcinus-orca',
    skillPath: `/x/${name}/SKILL.md`,
    skillDir: `/x/${name}`
  })

  it('알려진 스킬이 없으면 skills:all 로 둔다(스캔 누락 보호)', () => {
    expect(adaptSkills([])).toEqual({ skills: 'all' })
  })

  it('활성 Orcinus orca + 모든 어댑터 스킬만 활성 목록으로 반환한다(비활성 Orcinus orca 제외, 어댑터는 claude: 네임스페이스 — 0117)', () => {
    const skills = [
      skill('a', 'orcinus-orca', true),
      skill('b', 'orcinus-orca', false),
      skill('native', 'adapter', true)
    ]
    expect(adaptSkills(skills)).toEqual({ skills: [`${PRODUCT_SLUG}:a`, 'claude:native'] })
  })

  it('adds native plugin skills without enabling disabled Orcinus orca skills', () => {
    expect(
      adaptSkills(
        [skill('on', 'orcinus-orca', true), skill('off', 'orcinus-orca', false)],
        ['frontend-design:frontend-design']
      )
    ).toEqual({
      skills: [`${PRODUCT_SLUG}:on`, 'frontend-design:frontend-design']
    })
  })

  it('이미 네임스페이스된 Orcinus orca 스킬은 중복 prefix 하지 않는다', () => {
    expect(adaptSkills([skill(`${PRODUCT_SLUG}:ready`, 'orcinus-orca', true)])).toEqual({
      skills: [`${PRODUCT_SLUG}:ready`]
    })
  })
})

describe('adaptSettings', () => {
  it('settings 부재 시 옵션을 생략하고 settingSources 를 주입하지 않는다', () => {
    expect(adaptSettings(undefined)).toEqual({})
  })

  it('빈 settings 객체는 settings 옵션을 생략한다', () => {
    expect(adaptSettings({})).toEqual({})
  })

  it('settings 가 있으면 **인라인 JSON 문자열**로 직렬화해 주입한다 (handoff 0015)', () => {
    const raw = { model: 'claude-sonnet-4-6', permissions: { allow: ['Read'] } }
    const out = adaptSettings(raw) as { settings: string }
    expect('settingSources' in out).toBe(false)
    // SDK transport 가 문자열만 지원하므로 객체가 아니라 문자열이어야 한다.
    expect(typeof out.settings).toBe('string')
    expect(JSON.parse(out.settings)).toEqual(raw)
  })

  it('env 를 그대로 보존해 직렬화한다 (handoff 0028 — ~/.claude 덮어쓰기, env↛argv 분리 폐기)', () => {
    const raw = { env: { ANTHROPIC_API_KEY: 'plain-key' }, model: 'm' }
    const out = adaptSettings(raw) as { settings: string }
    expect(JSON.parse(out.settings)).toEqual(raw)
  })
})

describe('adaptEnv', () => {
  it('base 가 없거나 비면 옵션 생략 (SDK 기본 env 상속)', () => {
    expect(adaptEnv(undefined)).toEqual({})
    expect(adaptEnv({})).toEqual({})
  })

  it('base(시스템/턴 env)가 있으면 options.env 로 그대로 넘긴다', () => {
    expect(adaptEnv({ PATH: '/bin', A: 'a' })).toEqual({ env: { PATH: '/bin', A: 'a' } })
  })
})

describe('adaptExecutionConfig Windows defaults', () => {
  afterEach(() => vi.unstubAllEnvs())

  it('pins the host temp root in both channels without changing inherited OS temp or caller settings', () => {
    vi.stubEnv('CLAUDE_CODE_TMPDIR', 'C:/broad-temp')
    vi.stubEnv('ORCINUS_ORCA_TEMP_TEST_INHERITED', 'preserved')
    const settings = {
      env: {
        claude_code_tmpdir: 'C:/other-broad',
        API_KEY: 'fixture',
        CLAUDE_CODE_USE_POWERSHELL_TOOL: '0'
      }
    }
    const before = { ...process.env }
    const out = adaptExecutionConfig(settings, undefined, 'C:/Temp/orcinus-orca')
    expect(out.env).toMatchObject({
      CLAUDE_CODE_TMPDIR: 'C:/Temp/orcinus-orca',
      ORCINUS_ORCA_TEMP_TEST_INHERITED: 'preserved'
    })
    expect(out.env).not.toHaveProperty('claude_code_tmpdir')
    expect(JSON.parse(out.settings as string).env).toEqual({
      CLAUDE_CODE_TMPDIR: 'C:/Temp/orcinus-orca',
      API_KEY: 'fixture',
      CLAUDE_CODE_USE_POWERSHELL_TOOL: '0'
    })
    for (const key of ['TEMP', 'TMP', 'TMPDIR', 'PATH']) expect(out.env?.[key]).toBe(before[key])
    expect(process.env).toEqual(before)
    expect(settings.env.claude_code_tmpdir).toBe('C:/other-broad')
  })

  it('overrides explicit temp aliases while preserving the supplied env and PowerShell precedence', () => {
    const env = {
      PATH: '/fixture',
      TMP: 'C:/os-temp',
      claude_code_tmpdir: 'C:/wide1',
      CLAUDE_CODE_TMPDIR: 'C:/wide2',
      CLAUDE_CODE_USE_POWERSHELL_TOOL: '0'
    }
    const settings = { env: { Claude_Code_Tmpdir: 'C:/wide3', OTHER: 'value' } }
    const out = adaptExecutionConfig(settings, env, 'C:/Temp/orcinus-orca')
    expect(out.env).toEqual({
      PATH: '/fixture',
      TMP: 'C:/os-temp',
      CLAUDE_CODE_TMPDIR: 'C:/Temp/orcinus-orca',
      CLAUDE_CODE_USE_POWERSHELL_TOOL: '0',
      CLAUDE_CODE_MAX_CONTEXT_TOKENS: '200000'
    })
    expect(JSON.parse(out.settings as string).env).toEqual({
      OTHER: 'value',
      CLAUDE_CODE_TMPDIR: 'C:/Temp/orcinus-orca'
    })
    expect(env.CLAUDE_CODE_TMPDIR).toBe('C:/wide2')
    expect(settings.env.Claude_Code_Tmpdir).toBe('C:/wide3')
  })

  it('기존 설치의 빈 설정에 기본값을 제공하고 subprocess env 상속을 유지한다', () => {
    vi.stubEnv('CLAUDE_CODE_USE_POWERSHELL_TOOL', undefined)
    const out = adaptExecutionConfig()
    expect(JSON.parse(out.settings as string)).toEqual({
      skipWebFetchPreflight: true,
      env: { CLAUDE_CODE_USE_POWERSHELL_TOOL: '1' }
    })
    expect(out).not.toHaveProperty('env')
    expect(out.settingSources).toEqual(['project', 'local'])
  })

  it('provider의 명시 설정이 process fallback과 기본값을 이긴다', () => {
    vi.stubEnv('CLAUDE_CODE_USE_POWERSHELL_TOOL', '1')
    const settings = {
      skipWebFetchPreflight: false,
      env: { CLAUDE_CODE_USE_POWERSHELL_TOOL: '0', API_KEY: 'fixture' }
    }
    expect(JSON.parse(adaptExecutionConfig(settings).settings as string)).toEqual(settings)
    expect(settings.env).toEqual({ CLAUDE_CODE_USE_POWERSHELL_TOOL: '0', API_KEY: 'fixture' })
  })

  it('settings-only 경로에서도 명시된 process 값을 보존한다', () => {
    vi.stubEnv('CLAUDE_CODE_USE_POWERSHELL_TOOL', '0')
    expect(JSON.parse(adaptExecutionConfig().settings as string).env).toEqual({
      CLAUDE_CODE_USE_POWERSHELL_TOOL: '0'
    })
  })

  it('호출자가 settings와 env를 함께 주어도 기본값이 명시 settings env와 충돌하지 않는다', () => {
    const out = adaptExecutionConfig(
      { env: { CLAUDE_CODE_USE_POWERSHELL_TOOL: '0' } },
      { PATH: '/fixture' }
    )
    expect(out.env).toEqual({ PATH: '/fixture', CLAUDE_CODE_MAX_CONTEXT_TOKENS: '200000' })
    expect(JSON.parse(out.settings as string).env).toEqual({ CLAUDE_CODE_USE_POWERSHELL_TOOL: '0' })
  })

  it.each([undefined, '0', '1'])(
    '조립된 env의 명시값 %s를 유지하고 settings에 되넣지 않는다',
    (value) => {
      const env = { PATH: '/fixture', ...(value ? { CLAUDE_CODE_USE_POWERSHELL_TOOL: value } : {}) }
      const out = adaptExecutionConfig({ model: 'fixture' }, env)
      expect(out.env).toEqual({
        CLAUDE_CODE_USE_POWERSHELL_TOOL: value ?? '1',
        CLAUDE_CODE_MAX_CONTEXT_TOKENS: '200000',
        ...env
      })
      expect(JSON.parse(out.settings as string)).toEqual({
        skipWebFetchPreflight: true,
        model: 'fixture'
      })
      expect(env).toEqual({
        PATH: '/fixture',
        ...(value ? { CLAUDE_CODE_USE_POWERSHELL_TOOL: value } : {})
      })
    }
  )
})

// 0342 D-004 — CLI 2.1.323 부터 모르는 모델 ID 의 창 기본값이 1M 이라, 사용자가 정하지 않았으면
// subprocess env 에 200K 를 넣는다. 단언은 상수가 아니라 리터럴로 쓴다(상수를 import 하면 상수를 바꾸는
// 고장이 시험 쪽 기대값도 함께 바꿔 살아남는다).
describe('adaptExecutionConfig 모르는 모델의 창 기본값 (0342 D-004)', () => {
  const ROOT = 'C:/Temp/orcinus-orca'
  afterEach(() => vi.unstubAllEnvs())

  it('조립 env·settings env 에 키가 없으면 subprocess env 에만 200000 을 넣는다', () => {
    const env = { OTHER: 'x' }
    const out = adaptExecutionConfig(undefined, env, ROOT)
    expect(out.env).toMatchObject({
      CLAUDE_CODE_MAX_CONTEXT_TOKENS: '200000',
      OTHER: 'x',
      CLAUDE_CODE_TMPDIR: ROOT
    })
    expect(JSON.parse(out.settings as string).env).not.toHaveProperty(
      'CLAUDE_CODE_MAX_CONTEXT_TOKENS'
    )
    expect(env).toEqual({ OTHER: 'x' })
  })

  it('조립 env 에 사용자 값이 있으면 그대로 두고 다른 키를 더하지 않는다', () => {
    const env = { CLAUDE_CODE_MAX_CONTEXT_TOKENS: '500000' }
    const out = adaptExecutionConfig(undefined, env, ROOT)
    expect(out.env).toEqual({
      CLAUDE_CODE_USE_POWERSHELL_TOOL: '1',
      CLAUDE_CODE_MAX_CONTEXT_TOKENS: '500000',
      CLAUDE_CODE_TMPDIR: ROOT
    })
  })

  it('이름의 대소문자만 다른 사용자 키도 사용자 값으로 보고 같은 이름을 두 번 넣지 않는다', () => {
    const out = adaptExecutionConfig(undefined, { claude_code_max_context_tokens: '500000' }, ROOT)
    expect(out.env).toMatchObject({ claude_code_max_context_tokens: '500000' })
    expect(out.env).not.toHaveProperty('CLAUDE_CODE_MAX_CONTEXT_TOKENS')
    expect(
      Object.keys(out.env ?? {}).filter(
        (key) => key.toUpperCase() === 'CLAUDE_CODE_MAX_CONTEXT_TOKENS'
      )
    ).toEqual(['claude_code_max_context_tokens'])
  })

  it('provider settings env 에 키가 있으면 주입하지 않는다 — flag env 가 그 값을 그대로 가진다', () => {
    const out = adaptExecutionConfig(
      { env: { CLAUDE_CODE_MAX_CONTEXT_TOKENS: '500000' } },
      { PATH: '/fixture' },
      ROOT
    )
    expect(out.env).not.toHaveProperty('CLAUDE_CODE_MAX_CONTEXT_TOKENS')
    expect(JSON.parse(out.settings as string).env).toMatchObject({
      CLAUDE_CODE_MAX_CONTEXT_TOKENS: '500000'
    })
  })

  it('settings env 가 객체여도 키가 없으면 주입한다', () => {
    const out = adaptExecutionConfig({ env: { OTHER: 'y' } }, { PATH: '/fixture' }, ROOT)
    expect(out.env).toMatchObject({ CLAUDE_CODE_MAX_CONTEXT_TOKENS: '200000' })
    expect(JSON.parse(out.settings as string).env).toMatchObject({ OTHER: 'y' })
  })

  it('조립 env 가 없으면 상속 env 사본에 더하고 임시 루트를 쓴다(상속 env 는 바꾸지 않는다)', () => {
    vi.stubEnv('ORCINUS_ORCA_WINDOW_TEST_INHERITED', 'kept')
    const before = { ...process.env }
    const out = adaptExecutionConfig(undefined, undefined, ROOT)
    expect(out.env).toMatchObject({
      CLAUDE_CODE_MAX_CONTEXT_TOKENS: '200000',
      CLAUDE_CODE_TMPDIR: ROOT,
      ORCINUS_ORCA_WINDOW_TEST_INHERITED: 'kept'
    })
    expect(process.env).toEqual(before)
    expect(process.env).not.toHaveProperty('CLAUDE_CODE_MAX_CONTEXT_TOKENS')
  })

  it('조립 env 가 없어도 상속 env 에 사용자 값이 있으면 그 값을 쓴다', () => {
    vi.stubEnv('CLAUDE_CODE_MAX_CONTEXT_TOKENS', '300000')
    const out = adaptExecutionConfig(undefined, undefined, ROOT)
    expect(out.env).toMatchObject({ CLAUDE_CODE_MAX_CONTEXT_TOKENS: '300000' })
  })

  it('조립 env 가 없고 settings env 에 키가 있으면 상속 env 에 주입하지 않는다', () => {
    const out = adaptExecutionConfig(
      { env: { CLAUDE_CODE_MAX_CONTEXT_TOKENS: '500000' } },
      undefined,
      ROOT
    )
    expect(out.env).not.toHaveProperty('CLAUDE_CODE_MAX_CONTEXT_TOKENS')
  })

  it('임시 루트도 조립 env 도 없으면 env 를 만들지 않는다(SDK 의 process env 상속에 맡긴다)', () => {
    const out = adaptExecutionConfig()
    expect(out).not.toHaveProperty('env')
  })
})

describe('adaptHooks', () => {
  it('빈 normalized 는 옵션 생략 (실런타임 경로 — options.hooks 미주입)', () => {
    expect(adaptHooks({ normalized: {} })).toEqual({})
  })

  it('핸들러가 있으면 hooks 매처를 만든다', () => {
    const out = adaptHooks({
      normalized: { 'before-tool': [() => ({})] }
    }) as { hooks: Record<string, unknown[]> }
    expect(out.hooks).toBeDefined()
    expect(out.hooks.PreToolUse).toHaveLength(1)
  })
})

describe('toContext', () => {
  it('snake_case → camelCase 매핑 + raw 패스스루', () => {
    const signal = new AbortController().signal
    const input = {
      session_id: 's1',
      cwd: '/x',
      tool_name: 'Write',
      tool_input: { file_path: '/x/.env' }
    }
    const ctx = toContext('before-tool', input, signal)
    expect(ctx.event).toBe('before-tool')
    expect(ctx.sessionId).toBe('s1')
    expect(ctx.cwd).toBe('/x')
    expect(ctx.toolName).toBe('Write')
    expect(ctx.toolInput).toEqual({ file_path: '/x/.env' })
    expect(ctx.raw).toBe(input)
  })

  it('after-tool 의 tool_response 를 toolOutput 으로 매핑', () => {
    const ctx = toContext('after-tool', { tool_response: 'done' }, new AbortController().signal)
    expect(ctx.toolOutput).toBe('done')
  })
})

describe('toClaudeHookOutput', () => {
  it('before-tool deny → permissionDecision', () => {
    const out = toClaudeHookOutput('before-tool', { decision: 'deny', reason: 'no' }) as {
      hookSpecificOutput: {
        hookEventName: string
        permissionDecision: string
        permissionDecisionReason: string
      }
    }
    expect(out.hookSpecificOutput.hookEventName).toBe('PreToolUse')
    expect(out.hookSpecificOutput.permissionDecision).toBe('deny')
    expect(out.hookSpecificOutput.permissionDecisionReason).toBe('no')
  })

  it('after-tool → additionalContext + updatedToolOutput', () => {
    const out = toClaudeHookOutput('after-tool', {
      injectContext: 'ctx',
      updatedToolOutput: 'replaced'
    }) as { hookSpecificOutput: { additionalContext: string; updatedToolOutput: unknown } }
    expect(out.hookSpecificOutput.additionalContext).toBe('ctx')
    expect(out.hookSpecificOutput.updatedToolOutput).toBe('replaced')
  })

  it('continue:false 는 최상위로', () => {
    const out = toClaudeHookOutput('on-turn-end', { continue: false }) as { continue: boolean }
    expect(out.continue).toBe(false)
  })
})

describe('makeClaudeHookCallback', () => {
  // .env-protect 핸들러 — 단위 테스트 픽스처(빌트인 미탑재, 래퍼가 deny 를 만드는지만 증명).
  const protectEnv: NormalizedHookHandler = (ctx) => {
    const input = ctx.toolInput as { file_path?: string } | undefined
    const name = input?.file_path?.split('/').pop()
    if (name === '.env') return { decision: 'deny', reason: 'Cannot modify .env files' }
    return {}
  }

  it('가짜 snake_case PreToolUse(.env) → permissionDecision deny', async () => {
    const cb = makeClaudeHookCallback('before-tool', [protectEnv])
    const result = (await cb(
      {
        session_id: 's',
        cwd: '/x',
        tool_name: 'Write',
        tool_input: { file_path: '/x/.env' },
        hook_event_name: 'PreToolUse'
      } as never,
      undefined,
      { signal: new AbortController().signal }
    )) as { hookSpecificOutput?: { permissionDecision?: string } }
    expect(result.hookSpecificOutput?.permissionDecision).toBe('deny')
  })

  it('.env 가 아니면 변경 없이 허용 ({})', async () => {
    const cb = makeClaudeHookCallback('before-tool', [protectEnv])
    const result = await cb(
      {
        session_id: 's',
        cwd: '/x',
        tool_name: 'Write',
        tool_input: { file_path: '/x/app.ts' },
        hook_event_name: 'PreToolUse'
      } as never,
      undefined,
      { signal: new AbortController().signal }
    )
    expect(result).toEqual({})
  })
})

describe('mergeHooks', () => {
  const matcher = (): { hooks: unknown[] } => ({ hooks: [async () => ({})] })

  it('hooks 조각이 하나도 없으면 {} (옵션 미주입 보존)', () => {
    expect(mergeHooks({}, {})).toEqual({})
  })

  it('단일 조각은 그대로 통과한다', () => {
    const a = { hooks: { PreToolUse: [matcher()] } }
    expect(mergeHooks(a, {})).toEqual({ hooks: { PreToolUse: a.hooks.PreToolUse } })
  })

  it('서로 다른 이벤트는 보존, 같은 이벤트는 매처 배열 concat', () => {
    const pre = matcher()
    const batch1 = matcher()
    const batch2 = matcher()
    const merged = mergeHooks(
      { hooks: { PreToolUse: [pre], PostToolBatch: [batch1] } },
      { hooks: { PostToolBatch: [batch2] } }
    ) as { hooks: Record<string, unknown[]> }
    expect(merged.hooks.PreToolUse).toEqual([pre])
    expect(merged.hooks.PostToolBatch).toEqual([batch1, batch2])
  })
})

describe('withPostCompactHook (0064 r3)', () => {
  const invoke = async (
    onSummary: (s: string) => void,
    input: Record<string, unknown>,
    base: object = {}
  ): Promise<void> => {
    const { hooks } = withPostCompactHook(base, onSummary)
    const matchers = hooks.PostCompact!
    const cb = matchers[matchers.length - 1]!.hooks[0]!
    await cb(input as never, undefined, { signal: new AbortController().signal })
  }

  it('manual 압축의 compact_summary 를 onSummary 로 전달한다', async () => {
    const seen: string[] = []
    await invoke((s) => seen.push(s), {
      hook_event_name: 'PostCompact',
      trigger: 'manual',
      compact_summary: '① 배경… ② 목표…'
    })
    expect(seen).toEqual(['① 배경… ② 목표…'])
  })

  it('auto 압축·빈 요약은 무시한다 (일반 턴 transcript 비오염)', async () => {
    const seen: string[] = []
    await invoke((s) => seen.push(s), { trigger: 'auto', compact_summary: '요약' })
    await invoke((s) => seen.push(s), { trigger: 'manual', compact_summary: '   ' })
    await invoke((s) => seen.push(s), { trigger: 'manual' })
    expect(seen).toEqual([])
  })

  it('<analysis>/<summary> 원문에서 summary 내용만 승격한다 (r4 피드백 3)', async () => {
    const seen: string[] = []
    await invoke((s) => seen.push(s), {
      hook_event_name: 'PostCompact',
      trigger: 'manual',
      compact_summary:
        '<analysis>\n생각 과정…\n</analysis>\n<summary>\n1. 배경: …\n2. 목표: …\n</summary>'
    })
    expect(seen).toEqual(['1. 배경: …\n2. 목표: …'])
  })

  it('사용자 hooks 조각을 보존한 채 PostCompact 를 병합한다', () => {
    const userMatcher = { hooks: [] }
    const merged = withPostCompactHook(
      { hooks: { PreToolUse: [userMatcher], PostCompact: [userMatcher] } },
      () => undefined
    )
    expect(merged.hooks.PreToolUse).toEqual([userMatcher])
    expect(merged.hooks.PostCompact).toHaveLength(2)
    expect(merged.hooks.PostCompact![0]).toBe(userMatcher)
  })
})

describe('extractCompactSummary (0064 r4)', () => {
  it('summary 태그 내용만 추출한다', () => {
    expect(extractCompactSummary('<analysis>사고</analysis>\n<summary>요약 본문</summary>')).toBe(
      '요약 본문'
    )
  })

  it('summary 태그가 없으면 analysis 블럭·잔여 태그를 제거한 본문으로 폴백한다', () => {
    expect(extractCompactSummary('<analysis>사고</analysis>\n남은 본문')).toBe('남은 본문')
    expect(extractCompactSummary('태그 없는 요약')).toBe('태그 없는 요약')
  })

  it('summary 내용이 여러 줄이어도 앞뒤 공백만 정리한다', () => {
    expect(extractCompactSummary('<summary>\n1. A\n\n2. B\n</summary>')).toBe('1. A\n\n2. B')
  })
})
