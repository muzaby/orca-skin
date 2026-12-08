// 계약 표본 — 배포 구성(데이터 호스트 배포 조립 → 에이전트 호스트 harness-config) (0341). import 없음.
//
// 배포가 선언한 config API 가 인증된 요청으로 만든 실행 구성(`config`)을 에이전트가 받아 spawn env 로 만든다.
// 두 실행 주체의 시험이 같은 표본을 본다:
// - 데이터 쪽은 가상 배포의 augmenter 가 BoundAuth 응답으로 `config` 를 만드는지 본다.
// - 에이전트 쪽은 `config` 와 `baseEnv` 를 `prepareHarnessConfig` 에 넣어 `env` 가 나오는지 본다.
// 표본이 바뀌면 양쪽 시험이 함께 바뀌어야 하므로 한쪽만 고쳐서는 통과하지 못한다.

export const DEPLOYMENT_SAMPLE = {
  // 에이전트 호스트가 자기 환경에서 물려받는 기본 env.
  baseEnv: { PATH: '/usr/bin' },
  // 가이드 §4 config API — credential 한 값이 아니라 URL·모델 변수까지 실린다.
  configApi: {
    target: { key: 'claude-corp', harnessId: 'claude', modelProviderId: 'corp' },
    config: {
      key: 'claude-corp',
      harnessId: 'claude',
      modelProviderId: 'corp',
      runtimeEnv: {
        ANTHROPIC_AUTH_TOKEN: 'llm-token',
        ANTHROPIC_BASE_URL: 'https://llm.example.corp',
        ANTHROPIC_DEFAULT_OPUS_MODEL: 'corp-opus'
      }
    },
    env: {
      PATH: '/usr/bin',
      ANTHROPIC_AUTH_TOKEN: 'llm-token',
      ANTHROPIC_BASE_URL: 'https://llm.example.corp',
      ANTHROPIC_DEFAULT_OPUS_MODEL: 'corp-opus'
    }
  },
  // 로그인 프리 config API — 선언 origin 의 응답 본문이 runtimeEnv 한 값으로 실린다.
  loginFreeConfigApi: {
    target: { key: 'claude-corp', harnessId: 'claude', modelProviderId: 'corp' },
    config: {
      key: 'claude-corp',
      harnessId: 'claude',
      modelProviderId: 'corp',
      runtimeEnv: { CORP_LLM_CONFIG: 'result' }
    },
    env: { PATH: '/usr/bin', CORP_LLM_CONFIG: 'result' }
  }
}
