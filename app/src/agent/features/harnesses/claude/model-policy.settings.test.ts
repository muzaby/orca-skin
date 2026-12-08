import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parseClaudeModels } from '../../../../node/features/harnesses/claude/model-parser'
import type { ParsedModel } from '../../../../node/features/harnesses/common/models'
import { listProviders } from '../../../../node/features/harnesses/common/settings'
import { defaultProvider, resolveTitleModel } from './model-policy'

let root: string
const settingsDir = (): string => join(root, 'sources', 'settings', 'claude')

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'orcinus-orca-provider-settings-'))
})
afterEach(() => {
  rmSync(root, { recursive: true, force: true })
})

describe('listProviders / listAdapters', () => {
  it('defaultProvider 는 anthropic 우선, 없으면 이름순 첫 항목', () => {
    mkdirSync(join(settingsDir(), 'vertex'), { recursive: true })
    mkdirSync(join(settingsDir(), 'bedrock'), { recursive: true })
    expect(defaultProvider(listProviders('claude', root, parseClaudeModels))?.modelProviderId).toBe(
      'bedrock'
    )
    mkdirSync(join(settingsDir(), 'anthropic'), { recursive: true })
    expect(defaultProvider(listProviders('claude', root, parseClaudeModels))?.modelProviderId).toBe(
      'anthropic'
    )
  })
})

describe('model helpers (alias 기준)', () => {
  const models: ParsedModel[] = [
    {
      alias: 'sonnet',
      model: 'claude-sonnet-4-6',
      isCustom: false,
      oneMillionContext: false,
      isDefault: true
    },
    { alias: 'haiku', model: null, isCustom: false, oneMillionContext: false, isDefault: false }
  ]

  it('resolveTitleModel 은 haiku 보유 시 haiku, 없으면 default, 빈 배열이면 undefined', () => {
    // haiku 보유 → bare alias(haiku, null 모델).
    expect(resolveTitleModel(models)).toBe('haiku')
    // haiku 없음 → default 모델로 폴백.
    expect(resolveTitleModel([models[0]])).toBe('claude-sonnet-4-6')
    expect(resolveTitleModel([])).toBeUndefined()
  })
})
