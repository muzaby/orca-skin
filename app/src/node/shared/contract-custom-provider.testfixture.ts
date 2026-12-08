// 사용자 provider 설정 계약 표본(0341) — 사용자의 OpenCode 전역 설정을 가져와 엔진 문서로 저장하는 흐름의 값.
// 아무것도 import 하지 않는다. 에이전트 쪽은 이 문서를 엔진 핸들러에 저장하고 턴 실행 구성으로 받는지,
// 데이터 쪽은 같은 문서에서 실행 구성과 모델 행을 만드는지 본다.

export const CUSTOM_PROVIDER_SAMPLE = {
  // 사용자 전역 설정(`$XDG_CONFIG_HOME/opencode/opencode.json`) — 가져오기의 입력.
  globalSettings: {
    model: 'other/extra',
    instructions: ['global.md'],
    provider: {
      local: {
        npm: '@ai-sdk/openai-compatible',
        name: 'Local',
        options: { baseURL: 'https://example.test/v1', timeout: 8000 },
        models: { first: { name: 'First', limit: { context: 1234 } }, removed: { name: 'Removed' } }
      },
      other: {
        npm: '@ai-sdk/openai-compatible',
        options: { baseURL: 'https://other.test/v1' },
        models: { extra: { name: 'Extra' } }
      }
    }
  },
  // 가져온 초안에서 모델을 고르고 저장 요청으로 보내는 독립 문서(provider 하나씩).
  documents: {
    local: {
      $schema: 'https://opencode.ai/config.json',
      enabled_providers: ['local'],
      provider: {
        local: {
          npm: '@ai-sdk/openai-compatible',
          name: 'Local',
          options: { baseURL: 'https://example.test/v1' },
          whitelist: ['first'],
          models: { first: { name: 'First' } }
        }
      }
    },
    other: {
      $schema: 'https://opencode.ai/config.json',
      enabled_providers: ['other'],
      provider: {
        other: {
          npm: '@ai-sdk/openai-compatible',
          name: 'other',
          options: { baseURL: 'https://other.test/v1' },
          whitelist: ['extra'],
          models: { extra: { name: 'Extra' } }
        }
      }
    }
  },
  // 저장한 문서에서 데이터 호스트가 목록에 내는 모델(provider 접두 포함).
  models: { local: ['local/first'], other: ['other/extra'] }
}
