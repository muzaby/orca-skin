// ACP SDK 프록시 — 값(ADR-026). 에이전트 호스트가 SDK 의 런타임 값(메서드 상수 · `RequestError` · H5 의 앱·연결 API)을 이
// 파일에서 import 한다. 타입은 `src/shared/acp/sdk.ts` 가 모든 실행 주체에 낸다. 진입점 경로는 두 프록시의 아래 한 줄에만
// 둔다 — stable 전환 절차는 ADR-026. 규칙은 `app/scripts/policy/acp-sdk-proxy.test.ts` 가 강제한다.
export * from '@agentclientprotocol/sdk/experimental/v2'
