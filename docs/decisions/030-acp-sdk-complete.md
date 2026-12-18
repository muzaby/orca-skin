# ADR-030 — ACP SDK 로 어댑터와 처리기를 잇고, 옛 이벤트 이름을 퇴역시키며, 백그라운드 사실도 세션 이벤트로 옮긴다

- 상태: 수락 (0362 구현 중 — 완료 판정은 0362 게이트의 IT-01 · AT-01 이 한다)
- 날짜: 2026-12-17
- 관련 문서: [구현 계획](../handoff/0362-acp-sdk-complete/plan.md) · [H5 시리즈 설계](../handoff/0359-session-events-storage/design.md)
- 관련 ADR: [ADR-015](015-acp-v2-session-protocol.md)(퇴역 표의 후속을 닫는다) · [ADR-026](026-acp-sdk-adoption.md)(SDK 채택 위에 앱·연결을 얹는다) · [ADR-027](027-session-events-storage.md)(짝 장치 퇴역을 완료한다)

## 문제

- 어댑터는 옛 이벤트 묶음(`NormalizedEvent`)과 ACP 갱신을 함께 냈고, 처리기·송신기는 둘을 객체 동일성(`takeAcp` · `acpSourceOf`)으로 짝지었다.
- SDK 는 메시지를 복제(`structuredClone`)하므로 객체 동일성 짝은 SDK 연결 뒤에 깨진다.
- 백그라운드 사실은 `BackgroundEvent` 로 창 채널 `oo:chat:backgroundEvent` 와 기록 `provider.event` 에 따로 흘렀고, 원본 하네스 메시지(`ProviderMessageEvent`)도 같은 묶음에 실렸다.

## 결정

1. **어댑터는 SDK `agent()` 앱, 처리기는 SDK `client()` 앱이다.** 채널마다 같은 프로세스 안에서 `connect` 한다. 어댑터는 `app/src/agent/adapters/common/acp-sdk.ts` 에서, 처리기는 `app/src/agent/features/sessions/session-runtime.ts` 에서 SDK 를 쓴다. 포트를 직접 부르는 인터페이스는 지운다.
2. **어댑터 출력은 ACP 하나다.** 하네스 해석의 중간 표현은 어댑터 사설 `HarnessEvent` 로 남고 포트 밖으로 나가지 않는다.
3. **세션 이벤트는 처리기가 받은 ACP 와 처리기 사실로 만든다.** 처리기·조정자·발행기·송신기는 `app/src/shared/session-events.ts` 의 세션 이벤트로 일하고, 메시지 묶음 키는 ACP id 와 상태 전이로 정한다(D-012). 짝 장치는 세션 이벤트 위에서 필요 없어진다.
4. **ACP 에 자리가 없던 처리기 입력은 `_meta` 에 싣는다**(ADR-019 확장 규칙). 끝 사유 오류의 분류는 `com.orcinus-orca/error`, 세션 확정 패치는 `com.orcinus-orca/session` 이다. Orcinus orca 키의 이름과 읽기 규칙은 `app/src/agent/adapters/common/acp-oo-meta.ts` 한 곳이 정한다.
5. **백그라운드 사실은 세션 이벤트다.** 창 채널 `oo:chat:backgroundEvent` 와 기록 `provider.event` 의 페이로드는 세션 이벤트다. task · call · control 은 `session.task`, snapshot · connection 은 `session.state` 로 싣는다(ADR-015 표). 기록은 지금과 같은 DB 행을 쓴다.
6. **하네스 원본 메시지는 창으로 가지 않는다.** 원본은 ACP 확장 알림 `_com.orcinus-orca/provider_message` 로 처리기가 받아 기록에만 보낸다.
7. **옛 이름은 퇴역한다.** `NormalizedEvent` · `BackgroundEvent` · `ProviderMessageEvent` · `RetiredEventSuccessors` 와 그 타입만 쓰던 계약·표본을 지운다. 옛 종류의 후속은 ADR-015 표와 결정 3·5 가 정하고, 이 ADR 이 퇴역 대응을 닫는다.

경로는 네 곳이다: 어댑터 SDK 앱 `app/src/agent/adapters/common/acp-sdk.ts` · 처리기 SDK 앱 `app/src/agent/features/sessions/session-runtime.ts` · `_meta` 키 표 `app/src/agent/adapters/common/acp-oo-meta.ts` · 세션 이벤트 이름 `app/src/shared/session-events.ts`.

## 포기한 것

- **객체 동일성 짝(`takeAcp` · `acpSourceOf` · `acp-received.ts`) 유지**: SDK 가 메시지를 복제하므로 짝이 깨진다. 같은 키를 ACP 값에서 직접 정한다.
- **어댑터가 옛 묶음과 ACP 를 함께 내는 과도기 포트를 끝까지 두기**: 골든 동작 보존을 위해 중간 턴에만 허용하고, ACP 만 남는 턴에 지운다.
- **백그라운드 전용 창 어휘**: 세션 이벤트 한 어휘로 합친다. 창은 기록과 같은 세션 이벤트 열을 받는다.
- **원본 하네스 메시지의 창 중계**: 창은 원본을 보지 않는다. 원본은 기록 규약 행으로만 남는다.

## invariant

- 어댑터 포트 출력은 ACP 값이며, 옛 이벤트 묶음(`eventBatches`)을 포트로 내지 않는다.
- 처리기가 받은 ACP 갱신 열과 저장 · 창으로 나간 ACP 열은 값과 차례가 같다(0359 · 0360 단일 원천, 골든).
- 기록 행 형식은 세션 이벤트 전환 뒤에도 같다. 백그라운드 행은 `backgroundEventKey` 로 중복 제거하며, 형식 변경은 기존 행 읽기를 깨뜨리므로 금지한다.
- 원본 하네스 메시지는 창 채널 `oo:chat:backgroundEvent` 로 나가지 않는다.
- `NormalizedEvent` · `BackgroundEvent` · `ProviderMessageEvent` · `RetiredEventSuccessors` 는 production `app/src` 에 없다(IT-01 이 기계로 잠근다).
- `_meta` 의 Orcinus orca 키는 `app/src/agent/adapters/common/acp-oo-meta.ts` 에서만 정의하고, 다른 자리는 그 상수를 가져다 쓴다.
