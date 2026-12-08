import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parseClaudeModels } from '../../../../node/features/harnesses/claude/model-parser'
import type { ParsedModel } from '../../../../node/features/harnesses/common/models'
import { HarnessSettingsService } from '../../../../node/features/harnesses/common/settings'
import { createHarnessRuntimeConfigService } from './runtime-config'

const parseSettings = (_harnessId: string, settings: Record<string, unknown>): ParsedModel[] =>
  parseClaudeModels(settings)

let root: string

function writeFile(p: string, content: string): void {
  mkdirSync(join(p, '..'), { recursive: true })
  writeFileSync(p, content, 'utf8')
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'orcinus-orca-provider-settings-'))
})
afterEach(() => {
  rmSync(root, { recursive: true, force: true })
})

describe('HarnessSettingsService', () => {
  function seedSource(modelProviderId: string, settings: string): string {
    const file = join(root, 'sources', 'settings', 'claude', modelProviderId, 'settings.json')
    writeFile(file, settings)
    return file
  }

  it('모델 목록 보정 없이 최소 설정 좌표를 runtime 서비스에 직접 주입한다', async () => {
    seedSource('anthropic', '{}')
    const loader = vi.fn(async () => ({ settings: { model: 'configured-model' } }))
    const settings = new HarnessSettingsService({ claude: loader }, root, parseSettings)
    const runtime = createHarnessRuntimeConfigService({ settings })
    const target = {
      key: 'claude-anthropic',
      harnessId: 'claude',
      modelProviderId: 'anthropic'
    } satisfies Parameters<HarnessSettingsService['resolve']>[0]

    expect(await runtime.resolve(target)).toMatchObject({
      ...target,
      settings: { providerKey: target.key, settings: { model: 'configured-model' } },
      runtimeEnv: {}
    })
    expect(loader).toHaveBeenCalledOnce()
  })
})
