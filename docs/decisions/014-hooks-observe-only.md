# ADR-014 — hook 은 관찰만 한다. 결정형 hook 계약을 두지 않는다

- 상태: 채택
- 날짜: 2026-12-09
- 근거 handoff: [0343](../handoff/0343-hook-legacy-removal/plan.md)

## 문제

- 허가·거부·입력 변경을 핸들러가 돌려주는 정규화 hook 계약(`NormalizedHookSet`)이 `adapters/common/hooks.ts` 와 Claude 변환기(`adaptHooks`)로 코드에 있었다.
- 입력(`TurnExtensions.hooks`)은 빌더가 늘 빈 집합으로 채웠다(`hooks: { normalized: {} }`). 정규 hook 을 채우는 배포 확장 seam 도 없었고, OpenCode 는 이 계약을 읽지 않았다.
- 변환기 `toClaudeHookOutput` 는 결정 `allow` 를 `permissionDecision: 'allow'` 로 내보낼 수 있었다. 쓰이지 않는 경로라도 승인 콜백(`canUseTool`)을 건너뛸 잠재 결함이다.
- 현재 상태 문서가 이 계약이 살아 있다고 서술했다.
- Claude 플러그인 패키지에 빈 `hooks/` 스캐폴드가 남아 있었다. 엔진 hook 자산을 배포하는 계획도 문서에 있었으나 구현되지 않았다.

## 결정

1. 결정형 hook 계약을 지운다. `NormalizedHook*` 타입 · `resolveHookDecisions` · `adaptHooks` · Claude 변환기 · `TurnExtensions.hooks` 가 대상이다.
2. hook 은 관찰만 한다. 차단은 어댑터의 엔진별 정책과 승인 콜백 `requestApproval` 이 맡는다. Claude 는 PreToolUse 작업 폴더 가드와 MCP 제외, OpenCode 는 `permission.asked` 를 쓴다. 새 "도구 정책 포트"는 만들지 않는다.
3. Claude SDK hook 은 어댑터 내부 정책으로만 남긴다. 조각 팩토리와 `mergeHooks` 의 타입은 SDK 의 `Options['hooks']` 로 좁힌다(`ClaudeHookFragment`).
4. 이름을 나눈다. Claude Agent SDK 가 주는 hook 은 **SDK hook**, Orcinus orca 자체 hook API 는 **에이전트 hook**(`agentHooks`)이다. 이 결정은 에이전트 hook 코드를 만들지 않는다.
5. 엔진 hook 자산을 배포하지 않는다. Claude 플러그인 패키지에 `hooks/` 디렉토리를 만들지 않는다. `agents/` 스캐폴드는 hook 과 무관하므로 둔다.

## 근거

- 정규 계약은 입력이 비어 있었고, 채울 배포 확장 seam 도 없었다. 소비처가 0이었다.
- 차단은 엔진 정책과 승인 콜백으로 이미 되고 있었다. 정규 계약을 더하면 허가를 두 경로가 다투게 된다.
- 엔진 hook 은 엔진마다 실행 모델이 다르다(셸 종료 코드 · 인프로세스 throw · 설정 매처). 교차 정규화는 표현력 손실과 브릿지 비용이 크다([standardization.md](../arch/backend/standardization.md) §2).

## 포기한 것

- 교차 하네스 결정형 hook(허가·거부·입력 변경을 정규 핸들러로 주는 계약).
- 엔진 hook 자산의 Orcinus orca 배포(`sources/hooks/<engine>` → `dist`).
- 도구 정책 포트.

## invariant

- SDK hook 은 어댑터 정책만 갖는다. **어떤 SDK hook 도 도구 실행을 허가(`allow`)하지 않는다.** 허가는 승인 콜백이 정한다. SDK hook 은 차단(`deny`)하거나 결정을 내지 않는다.
- 정규 hook 타입을 다시 공개 계약으로 두지 않는다. 관찰은 후속 에이전트 hook 이 맡는다.

## 후속

- 에이전트 hook API(관찰 전용, `agentHooks`)·세션 단일 스트림(ADR-012 결정 5 개정)·UI hook 은 각 후속 handoff 가 새 ADR 로 쓴다. 이 ADR 은 고쳐 쓰지 않는다.

## 검증

- 지운 이름 0건과 현재 상태 문서 링크: `app/scripts/policy/legacy-hook-contract.test.ts`.
- SDK hook 조립 모양과 `allow` 부재: `app/src/agent/adapters/claude/adapter.sdk-hooks.test.ts`.
- 플러그인 패키지에 `hooks/` 없음: `app/src/agent/features/extensions/claude/deployer.plugin-layout.test.ts`.
