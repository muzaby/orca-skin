// 사용량 계약 표본(0341) — 어댑터가 턴 끝에 내는 `telemetry.usage` 의 모양. 아무것도 import 하지 않는다.
// 에이전트 쪽은 어댑터가 받은 wire(`wire`)에서 이 모양(`turnUsage`)을 만드는지, 데이터 쪽은 이 모양을 받아
// 원장에 쓰고 같은 컨텍스트로 복원하는지(`restored`) 본다.

export const USAGE_SAMPLE = {
  // 프록시(usage 를 0 으로 주는 모델)의 한 턴 — 메인 체인 assistant 는 usage 0, 컨텍스트는 마지막 message_delta 가 안다.
  claude: {
    wire: [
      {
        type: 'assistant',
        message: {
          content: [],
          usage: {
            input_tokens: 0,
            output_tokens: 0,
            cache_read_input_tokens: 0,
            cache_creation_input_tokens: 0
          }
        }
      },
      { type: 'stream_event', event: { type: 'message_delta', usage: { input_tokens: 15432 } } },
      {
        type: 'assistant',
        message: {
          content: [],
          usage: {
            input_tokens: 0,
            output_tokens: 0,
            cache_read_input_tokens: 0,
            cache_creation_input_tokens: 0
          }
        }
      },
      { type: 'stream_event', event: { type: 'message_delta', usage: { input_tokens: 17023 } } },
      {
        type: 'result',
        subtype: 'success',
        usage: { input_tokens: 32455, output_tokens: 16 },
        total_cost_usd: 0.12,
        modelUsage: {
          'qwen3.8-27b': {
            inputTokens: 32455,
            outputTokens: 16,
            costUSD: 0.12,
            contextWindow: 200000
          }
        }
      }
    ],
    // 어댑터가 내는 `telemetry.usage` — 마지막 양수 delta 의 입력(17,023)이 컨텍스트이고 비용·모델·창은 result 값이다.
    turnUsage: {
      inputTokens: 17023,
      outputTokens: 16,
      costUsd: 0.12,
      modelUsage: {
        'qwen3.8-27b': {
          costUsd: 0.12,
          inputTokens: 32455,
          outputTokens: 16,
          contextWindow: 200000
        }
      },
      model: 'qwen3.8-27b',
      contextWindow: 200000
    },
    // 원장에 쓰고 읽어 낸 뒤의 모양 — 세션을 다시 열면 같은 컨텍스트가 도넛에 그려진다.
    restored: {
      inputTokens: 17023,
      costUsd: 0.12,
      model: 'qwen3.8-27b',
      contextWindow: 200000,
      modelUsage: { 'qwen3.8-27b': { inputTokens: 32455, contextWindow: 200000 } }
    }
  },
  // OpenCode — 마지막 단계(a2)만 컨텍스트(100)이고 청구 합계(입력 80·출력 120)는 두 단계의 합이다.
  opencode: {
    turnUsage: {
      inputTokens: 80,
      outputTokens: 120,
      cacheReadTokens: 24,
      cacheCreationTokens: 15,
      costUsd: 0.5,
      model: 'provider-1/model-1',
      contextTokens: 100,
      contextWindow: 123456
    },
    restored: { contextTokens: 100, contextWindow: 123456, inputTokens: 80, outputTokens: 120 },
    // 마지막 단계가 명시적으로 0 이면 이전의 양수 컨텍스트로 되살아나지 않는다.
    previousTurnUsage: { inputTokens: 500, contextTokens: 500 },
    emptyLatestTurnUsage: {
      inputTokens: 0,
      outputTokens: 0,
      cacheReadTokens: 0,
      cacheCreationTokens: 0,
      costUsd: 0.25,
      model: 'provider-1/model-1',
      contextTokens: 0,
      contextWindow: 200000
    }
  }
} as const
