// 사용자 provider 설정 계약 — 데이터 호스트 쪽. 같은 표본을 에이전트 호스트의
// `engine.opencode.integration.test.ts` 가 엔진 핸들러로 저장하고 턴 실행 구성으로 받는다.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  createHarnessSettingsService,
  parseHarnessRuntimeModels
} from '../../node/app/harnesses/config-registry'
import { CUSTOM_PROVIDER_SAMPLE as SAMPLE } from '../../node/shared/contract-custom-provider.testfixture'
import { createRuntimeModelCatalog } from '../features/harnesses/common/runtime-catalog'
import { createHarnessRuntimeConfigService } from '../features/harnesses/common/runtime-config'

const roots: string[] = []
afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true })
})

function stored(): ReturnType<typeof createHarnessSettingsService> {
  const root = mkdtempSync(join(tmpdir(), 'orcinus-orca-custom-provider-'))
  roots.push(root)
  for (const provider of ['local', 'other'] as const) {
    const dir = join(root, 'sources', 'settings', 'opencode', provider)
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, 'settings.json'), JSON.stringify(SAMPLE.documents[provider], null, 2))
  }
  return createHarnessSettingsService(root)
}

describe('사용자 provider 설정 계약 — 데이터 호스트', () => {
  it.each(['local', 'other'] as const)(
    '%s 문서에서 표본이 말한 모델 행과 문서 그대로의 실행 구성을 만든다',
    async (provider) => {
      const settings = stored()
      const runtime = createHarnessRuntimeConfigService({ settings, augmenters: {} })
      const catalog = createRuntimeModelCatalog({
        parseModels: parseHarnessRuntimeModels,
        contributions: [],
        runtime,
        snapshotOf: () => {
          throw new Error('기본 배포는 런타임 모델 기여를 선언하지 않는다')
        }
      })
      const key = `opencode-${provider}`

      const rows = catalog.merge(
        settings.adapters().flatMap((adapter) => settings.list(adapter)) as never
      )
      const config = await runtime.resolve({
        key,
        harnessId: 'opencode',
        modelProviderId: provider
      })

      expect(rows.find((row) => row.key === key)?.models.map((model) => model.model)).toEqual(
        SAMPLE.models[provider]
      )
      expect(config?.settings?.settings).toEqual(SAMPLE.documents[provider])
    }
  )
})
