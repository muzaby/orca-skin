// ACP SDK 프록시 — 타입(ADR-026). 모든 실행 주체가 ACP 타입을 이 파일에서 읽는다(`import type`).
//
// SDK 를 import 하는 자리는 프록시 층 두 파일뿐이다 — 이 파일(타입만 · 창·두 호스트 공용)과 에이전트 호스트의 값 프록시
// `src/agent/adapters/common/acp-sdk.ts`. 값(메서드 상수 · `RequestError`)은 에이전트 호스트만 쓰므로 실행 주체 배치 규칙 (m) 에
// 따라 그쪽에 둔다. 진입점 경로는 두 파일의 아래 한 줄에만 둔다 — stable 전환 절차는 ADR-026. 규칙은
// `app/scripts/policy/acp-sdk-proxy.test.ts` 가 강제한다.
export type * from '@agentclientprotocol/sdk/experimental/v2'
