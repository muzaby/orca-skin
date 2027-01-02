# ADR-020 — 하네스 설정을 ACP v2 설정 옵션으로 전환하고 같은 공급자 모델 변경은 재시작하지 않는다

- 상태: 수락 (에이전트 포트·세션 처리기·재시작 판정 전환 완료, 창 표시·영속은 후속 H5)
- 관련 문서: [통합 설계](../handoff/0351-acp-content-updates/design.md) · [구현 계획](../handoff/0352-acp-config-options/plan.md) · [0128 계획](../handoff/0128-same-provider-model-respawn/plan.md)
- 관련 ADR: [ADR-015](015-acp-v2-session-protocol.md) · [ADR-017](017-acp-agent-port.md) · [ADR-019](019-acp-content-updates.md)

## 결정

1. **공통 설정 모듈(`app/src/agent/adapters/common/acp-config.ts`)과 포트 메서드(`setConfigOption`)**: 두 채널은 `createAcpConfig` 로 하네스 설정을 선택형 옵션으로 알리고(`config_option_update`), 처리기는 `AcpAgentPort.setConfigOption` 으로 바뀐 값만 적용한다. 목록은 늘 전체이며, 적용 → `config_option_update` → 응답 차례로 나간다. 지금 값과 같으면 하네스를 부르지 않고, 모르는 id·선택형이 아닌 값·받지 않는 값은 `-32602`, 적용·목록 읽기 실패는 `-32603` 이며 설정은 그대로다. 요청은 직렬 큐로 하나씩 처리한다.
2. **하네스별 실제 개념 id (A안)**: 공통 추상 id 로 묶지 않고 각 하네스의 실제 개념을 쓴다 — Claude 는 `model`(model)·`permission_mode`(mode)·`effort`(thought_level), OpenCode 는 `model`(model)·`agent`(mode)·`variant`(thought_level). 처리기는 채널이 알린 id 중 바뀐 것만 `pushTurn` 전에 보낸다(`app/src/agent/features/sessions/session-runtime.ts`). `-32602` 는 건너뛰고(그 설정 없이 보냄), `-32603` 등 다른 실패는 그 턴의 오류다. 대화 중 `setPermissionMode`·`setModel` 은 채널이 그 설정을 알렸으면 포트로, 아니면 직접 제어로 간다.
3. **같은 공급자 안의 모델 변경은 채널을 다시 띄우지 않는다**: 번들 Claude CLI 2.1.337 은 라이브 `setModel` 로 다음 요청의 실제 생성 모델을 바꾸므로, `app/src/agent/features/sessions/respawn-policy.ts` 에서 `modelChanged` 축을 지워 0128 의 같은 공급자 모델 재시작을 대체한다. 공급자 경계·설정·env·도구 등 실행 환경 축만 채널을 다시 띄운다.
4. **공급자별 모델 선택지(B안)**: `resolve-turn.ts` 가 고른 공급자의 모델 목록을 `TurnRequest.modelOptions` 로 넘기고, 어댑터는 그 채널 공급자의 모델만 `model` 선택지로 알린다. 목록이 없으면(해석 실패) 어댑터는 모델 값을 가리지 않는다.

## 포기한 것

- 하네스 설정을 공통 id(`mode` 등)로 통합해 어댑터마다 의미를 번역하는 안은 같은 요청이 하네스마다 다른 일(예: OpenCode 에이전트 전환)을 일으키므로 포기했다.
- 모델 선택지를 전체 카탈로그로 넓혀 다른 공급자 모델까지 노출하는 안은 공급자 경계 시 채널 재시작 규칙과 어긋나 공급자별 목록(B안)으로 고정했다.
- `effort` 를 하네스 기본값(`default`)으로 되돌리는 요청과 설정의 창 표시·영속(H5)은 이 결정 범위에 두지 않는다.

## invariant

- `acp-config.ts` 는 하네스 SDK 를 알지 못하며, `options`·`accepts`·`apply` 명세만으로 전체 목록 유지·직렬 적용·오류 코드(`-32602`/`-32603`)를 보장한다.
- `TurnContinuation` 은 모델·권한 모드·effort·에이전트·변형 필드를 갖지 않으며, 살아 있는 채널의 턴별 설정은 `session-runtime.ts` 의 `applySettings` 가 `pushTurn` 전에 포트로 적용한다.
- `respawn-policy.ts` 는 같은 공급자 안의 모델 변경만으로 채널을 다시 띄우지 않으며, 모델을 바꾸면 처리기가 `spawnedModel`·`spawnedPermissionModel` 을 함께 갱신한다.
- `acp-session-state.ts` 는 채널 세션의 `config_option_update` 만 설정 지금 값과 `configSession` 으로 추적하고, 하위 세션의 갱신은 무시하며 `reset()` 에서 비운다.
