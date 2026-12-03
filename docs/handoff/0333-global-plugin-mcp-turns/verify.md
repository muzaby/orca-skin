# Verify — 0333-global-plugin-mcp-turns

## 판정 — verify 1회째: **RETURN_TO_PLAN** (기계 범위)

**막는 발견 3** — 이행 1(V1 `BLOCKING`) · 확장 2(V2·V3 `PLAN_GAP`, 창 안). 설계자가 V2·V3를 채택하거나 경계로 선언한 뒤 구현자가 V1을 닫는다. AC8의 NSIS 설치본 GUI 인수는 사람 실기 경계로 남긴다(§10).

| 항목 | 값 |
|---|---|
| 대상 | 구현 `f4045e3b`…`f9993dfd`(r1) · `0bd922c2`(r1.5) · `0e233e1f`(r1.6) · `b1bb4bd5`(r1.7) · 설계 V1 `534ef35f` · ΔV1 `4d16638a` · D8 `63c8f6a6` |
| 확장 창 | verify 1회째 — 창 안. 사용자 요구 변경 ΔV 없음(D7 → 0337 대체 · D8은 범위 축소) |
| 범위 | 사용자 지시(2026-12-03 “검증 시간은 짧게 … 실제 필요한 부분만”)로 ⑦을 §10 운반 줄에 한정 — §10 E1~E6 + ΔV1 추가식 8개를 `site_census.mjs`로 돌린 `value` 줄 277개([r1.6 목록](evidence/r1.6/site-value-lines.txt)) |
| 기준선 | `63c8f6a6..HEAD`에서 plan 삭제 줄 0 — 구현 커밋은 `[구현자 기입]`만 덧붙였다. Decision·AC·§10 무변경 |
| ⑥ 독립 축 | Windows에서 처음 돈 Claude 실제 CLI 시험 `claude-input.cli.integration.test.ts` **8/8 통과**(51s — 명령·훅·번들·복합·native·external·builtin 7종 + A/A/B). 발견 0. [출력](evidence/verify1/axis6-claude-cli.txt) |
| ⑦ sweep | 운반 줄 위 0333 변이 69 전부 최종 트리(`b1bb4bd5`)에서 재실행 — 좁은 oracle red 56 · green 13 → green 13을 `vitest related`(CLI 통합 제외)로 재실행 → red 1 · **green 12**. 전수 잔여 0. [좁은](evidence/verify1/sweep-narrow.tsv) · [넓은](evidence/verify1/sweep-related.tsv) |
| gate | 판정이 PASS가 아니라 verify 2에서 마지막 트리로 돈다. 참고: r1.7 최종 gate(vitest 1,213파일 실패 0 · typecheck 수정 후 0)는 구현자 보고라 증거로 쓰지 않았다 |

### 못 잡음 12 — 분류

| ID | 분류 | 변이 | 근거 |
|---|---|---|---|
| V1 | **이행** | `input-resources.ts:88-and2`·`-candidate4` — `runtimeTools`에 선택 OFF로 지운 `servers` 대신 원래 목록을 넘김 | AC1 “둘째(OFF)는 스키마 부재·강제 호출 시 핸들러 0회” · §10 E5 “인증×선택 네 칸”. `claudeInputResources`가 `enabled === false`인 내장의 런타임 서버를 지우는(`servers.delete(id)`) 결과가 SDK로 가는 edge다 |
| V2 | 확장(창 안) | opencode `adapter.ts:184-if1`·`-and2`·`-and3`·`-or4`·`-or5` — 관리형 MCP의 `failed`·`needs-auth`를 `reportMcpFailure`로 보고하는 조건 | plan에 보고(알림) 문장이 없다. 0333 `f4045e3b`가 쓴 줄 |
| V3 | 확장(창 안) | `managed-connections.ts:160-or1`·`-or2` — 다시 매핑할 때 이전 `unregistered:` 행을 거르는 필터 | plan에 재매핑 문장이 없다. 입력에 managedSource·`unregistered:` id가 함께 오는 경로를 찾지 못했다 |
| — | 동치 3 | `native-resources.ts:35-nullish2`(`JSON.stringify([1,undefined])` = `[1,null]`) · opencode `configured-resources.ts:184-and2`(플러그인 id = `plugin:<sha256>`, `plugin-installation.ts:14`) · `ExtensionsCatalogView.tsx:69-and1`(카탈로그 Orca 행 id = `managedChoiceKey`, `managed-mcp.ts:59`) | 코드 확인 |

**구현자 보고와 어긋난 것**: r1.6 넓은 oracle에서 red로 센 `input-resources.ts:88-and2`·`-candidate4`와 `adapter.ts:184-and2`·`-and3`·`-or5`가 이번 재실행에서 green이다. 당시 요약이 모두 `1 failed | N passed`였다 — related 집합 안의 간헐 실패 시험 하나가 변이와 무관하게 실패해 가짜 `잡음`이 됐다. 어느 시험인지는 출력이 남지 않아 특정하지 못했다.

### 발견 원장 — verify 1

| ID | disposition | 직전 상태 | 이번 결과 | 직전 기록 | 증거 |
|---|---|---|---|---|---|
| V1 | BLOCKING | — | 열림 | — | 새 실행 |
| V2 | PLAN_GAP | — | 열림 | — | 새 실행 |
| V3 | PLAN_GAP | — | 열림 | — | 새 실행 |

### 사람 vs 에이전트

AC8의 NSIS 설치본 GUI 인수(§19-A 실행표 1~6 — 실제 설치·두 탭 클릭·파일 이벤트·시험 Jira)는 사용자 PC에 앱을 설치하는 실제 외부 환경 작업이라 사람 실기로 둔다. 기계 범위의 AC8 증거는 Windows Claude 재시작 smoke(r1.4) · 배포·정리 단위 시험이다.

### Review Signals

- 사실: ⑦ 1회째에서 이행 1 · 확장 2. 구현 sweep의 가짜 잡음 5건이 간헐 실패 시험에서 나왔다 — 변이 결과를 `1 failed`만 보고 `잡음`으로 셌다.
- 반복된 환경 한계: Windows에서 `mutate.py`(트리 종료·cp949)·`site_census.mjs`(`/bin/bash`·`rg`) 우회.
- 설계자 = 검증자(Claude) — plan validity는 자기 설계 감사다.
- 리뷰 필요 여부: **불필요** — `review_metrics.py --judge 0333` → `불필요 · verify 1이 원장의 첫 회차 — 비교할 직전 점수 없음(F 3)`(exit 0).
