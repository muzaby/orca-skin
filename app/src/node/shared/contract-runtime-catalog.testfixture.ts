// 런타임 카탈로그 계약 표본(0341) — 데이터 호스트가 Gate 인증으로 받은 런타임 모델 행과 실행 구성을 에이전트
// 호스트에 주는 모양. 아무것도 import 하지 않는다. 데이터 쪽은 아래 `contribution`·`augmented` 에서 실제 서비스가
// `environment`·`config` 를 만드는지, 에이전트 쪽은 그 둘을 받아 턴의 provider·모델·실행 환경을 정하는지 본다.

export const RUNTIME_CATALOG_SAMPLE = {
  claude: {
    // 데이터 호스트 입력 — 배포가 선언한 contribution 과 augmenter 가 가져온 값.
    contribution: {
      authId: 'gate',
      key: 'claude-corp',
      harnessId: 'claude',
      modelProviderId: 'corp'
    },
    augmented: {
      runtimeEnv: { ANTHROPIC_DEFAULT_HAIKU_MODEL: 'claude-haiku-5-5' },
      availableModels: ['haiku'],
      validUntil: 60_000
    },
    // 에이전트가 받는 응답 — `harnessEnvironments` 의 런타임 행과 `harnessRuntimeConfig` 의 실행 구성.
    environment: {
      key: 'claude-corp',
      adapter: 'claude',
      provider: 'corp',
      supported: true,
      source: 'runtime',
      readOnly: true,
      models: [
        {
          alias: 'haiku',
          model: 'haiku',
          isCustom: false,
          oneMillionContext: false,
          isDefault: true,
          resolvedModel: 'claude-haiku-5-5'
        }
      ]
    },
    config: {
      key: 'claude-corp',
      harnessId: 'claude',
      modelProviderId: 'corp',
      runtimeEnv: { ANTHROPIC_DEFAULT_HAIKU_MODEL: 'claude-haiku-5-5' },
      availableModels: ['haiku'],
      validUntil: 60_000
    }
  },
  opencode: {
    contribution: {
      authId: 'opencode-llm',
      key: 'opencode-corp',
      harnessId: 'opencode',
      modelProviderId: 'corp'
    },
    // 호스트 설정 해석값(`settings`)과 augmenter 가 가져온 모델 상세.
    hostSettings: {
      providerKey: 'opencode-corp',
      provider: 'corp',
      settings: {},
      sourceRevision: 'missing'
    },
    augmented: {
      runtimeEnv: {},
      availableModels: ['corp/a', 'corp/b'],
      modelDetails: { 'corp/b': { name: 'B 모델', variants: ['high'] } }
    },
    environment: {
      key: 'opencode-corp',
      adapter: 'opencode',
      provider: 'corp',
      supported: true,
      source: 'runtime',
      readOnly: true,
      models: [
        {
          alias: 'a',
          model: 'corp/a',
          providerId: 'corp',
          isCustom: true,
          oneMillionContext: false,
          isDefault: true,
          variants: []
        },
        {
          alias: 'B 모델',
          model: 'corp/b',
          providerId: 'corp',
          isCustom: true,
          oneMillionContext: false,
          isDefault: false,
          variants: ['high']
        }
      ]
    },
    config: {
      key: 'opencode-corp',
      harnessId: 'opencode',
      modelProviderId: 'corp',
      settings: {
        providerKey: 'opencode-corp',
        provider: 'corp',
        settings: {},
        sourceRevision: 'missing'
      },
      runtimeEnv: {},
      availableModels: ['corp/a', 'corp/b'],
      modelDetails: { 'corp/b': { name: 'B 모델', variants: ['high'] } }
    }
  }
}
