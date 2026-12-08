// 런타임 카탈로그 계약 — 생산 측(데이터 호스트). 같은 표본을 에이전트 호스트의
// `resolve-turn.runtime-catalog.test.ts` 가 소비한다.
import { describe, expect, it } from 'vitest'
import type { AgentEnvironment } from '../../shared/ipc'
import { parseHarnessRuntimeModels } from '../../node/app/harnesses/config-registry'
import { RUNTIME_CATALOG_SAMPLE as SAMPLE } from '../../node/shared/contract-runtime-catalog.testfixture'
import { createRuntimeModelCatalog } from '../features/harnesses/common/runtime-catalog'
import { createHarnessRuntimeConfigService } from '../features/harnesses/common/runtime-config'

async function produce(name: 'claude' | 'opencode'): Promise<{
  environment: unknown
  config: unknown
  readOnly: boolean
}> {
  const sample = SAMPLE[name]
  const hostSettings = 'hostSettings' in sample ? sample.hostSettings : undefined
  const runtime = createHarnessRuntimeConfigService({
    settings: { resolve: async () => hostSettings as never },
    augmenters: { [sample.contribution.key]: { resolve: async () => sample.augmented as never } },
    clock: () => 0
  })
  const snapshot = {
    authId: sample.contribution.authId,
    status: 'valid',
    verified: true,
    credentialRevision: 1
  } as never
  const catalog = createRuntimeModelCatalog({
    parseModels: parseHarnessRuntimeModels,
    contributions: [sample.contribution],
    snapshotOf: () => snapshot,
    runtime
  })
  await catalog.reconcile(sample.contribution.authId, snapshot)
  return {
    environment: catalog.merge([], sample.contribution.harnessId)[0],
    config: await runtime.resolve(sample.contribution as never),
    readOnly: catalog.isReadOnly(sample.contribution.key)
  }
}

describe('런타임 카탈로그 계약 — 응답 생산', () => {
  it.each(['claude', 'opencode'] as const)(
    '%s 런타임 키는 표본이 말한 읽기 전용 행과 실행 구성을 낸다',
    async (name) => {
      const produced = await produce(name)

      expect(produced.environment).toEqual(SAMPLE[name].environment)
      expect(produced.config).toEqual(SAMPLE[name].config)
      expect(produced.readOnly).toBe(true)
    }
  )
})

describe('런타임 카탈로그 계약 — 다른 기여 보존', () => {
  it('다른 key 를 무효화해도 선언된 런타임 행이 남고 무필터 목록과 adapter 후보가 같은 런타임 key 집합을 본다', async () => {
    const sample = SAMPLE.claude
    const runtime = createHarnessRuntimeConfigService({
      settings: { resolve: async () => undefined },
      augmenters: { [sample.contribution.key]: { resolve: async () => sample.augmented as never } },
      clock: () => 0
    })
    const snapshot = {
      authId: sample.contribution.authId,
      status: 'valid',
      verified: true,
      credentialRevision: 1
    } as never
    const catalog = createRuntimeModelCatalog({
      parseModels: parseHarnessRuntimeModels,
      contributions: [sample.contribution],
      snapshotOf: () => snapshot,
      runtime
    })
    await catalog.reconcile(sample.contribution.authId, snapshot)

    // 편집한 key(`claude-local`)만 무효화한다.
    await catalog.invalidate('claude-local')
    runtime.invalidate('claude-local', 'harness-settings-crud')

    expect(catalog.list().map((entry) => entry.key)).toEqual([sample.contribution.key])
    expect(runtime.cached(sample.contribution.key)).toBeDefined()
    // `agent:list`(무필터)와 턴 후보(`adapter` 필터)가 같은 런타임 key 집합을 봐야 한다.
    const settings = [
      { key: 'claude-local', adapter: 'claude', provider: 'local', models: [], supported: true },
      { key: 'claude-corp', adapter: 'claude', provider: 'corp', models: [], supported: true },
      { key: 'other-local', adapter: 'other', provider: 'local', models: [], supported: false }
    ] as AgentEnvironment[]
    const listed = catalog.merge(settings)
    const candidates = catalog.merge(settings, 'claude')
    const runtimeKeys = (rows: AgentEnvironment[]): string[] =>
      rows
        .filter((row) => row.source === 'runtime')
        .map((row) => row.key)
        .sort()

    expect(runtimeKeys(listed)).toEqual([sample.contribution.key])
    expect(runtimeKeys(candidates)).toEqual(runtimeKeys(listed))
    // adapter 필터는 양쪽(settings·runtime)에 함께 걸린다 — 한쪽에만 걸면 두 소비처가 갈린다.
    expect(listed.map((row) => row.key).sort()).toEqual([
      'claude-corp',
      'claude-local',
      'other-local'
    ])
    expect(candidates.map((row) => row.key).sort()).toEqual(['claude-corp', 'claude-local'])
  })
})
