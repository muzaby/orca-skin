# Plan — 0339-opencode-selection-verify

> 0333에서 나눈 OpenCode 측 검증이다. 0333의 게이트가 10분을 넘어(0333 plan §19-D D14) 설계 단계에서 분할했다.
> 절차 정본은 [`handoff-plan/SKILL.md`](../../../.agents/skills/handoff-plan/SKILL.md), 협업/상태 머신은 [`docs/handoff/AGENTS.md`](../AGENTS.md).

## 메타

| 항목 | 값 |
|---|---|
| slug | `0339-opencode-selection-verify` |
| 작성자 | Claude Code |
| 일자 | 2026-12-04 |
| 상태 | plan / **READY** |
| V mode | `Delta V` |
| 기준 V | `0333-global-plugin-mcp-turns:ΔV4@(0333 ΔV4 설계 — 검증자 기입)` |
| 이번 V revision | `ΔV1`(0339) — 0333의 OpenCode 행 pair를 이관받는다 |
| gate | [`gate.json`](gate.json) · 보호 시험 [`tests/`](tests/) · 시간 예산 600초(사용자 PC) |

# Part I — Product & UX Contract

## 1. Context / 목표

- 해결하려는 문제: 0333이 구현한 OpenCode 하네스의 선택 투영(관리형 MCP의 `choices()`·`required()`, 네이티브 MCP의 `required`·`choices`·preview)이 단위 시험으로 충분히 잠기지 않았다 — 설계 시점 측정에서 좁은 oracle로 그 범위의 항 변이 다수가 살아남았다(0333 `evidence/dv3/e7-probe.tsv`).
- 완료 후 달라지는 것: O1~O4의 선택 판정이 시험으로 잠기고, OpenCode 실제 CLI로 같은 대화의 ON → OFF → ON을 다시 인수한다.
- 제품 동작은 0333 Part I과 같다 — 새 요구가 없다.

## 2. 사용자 의도 / 요구 출처

| 구분 | 내용 | 출처 |
|---|---|---|
| 명시 요구 | "크기상한은 10분이다 … 작업분할. 단 이것을 항상 실행가능한 열린 대안 취급하면 안된다. 설계 단계에서 테스트 범위또한 시간 분배 요소를 충분히 고려해야 한다" | 사용자 2026-12-04 |
| 상속 요구 | 0333 D1~D12(전역 선택 · 다음 입력 적용 · 인증 AND 선택 · SDK 제어 불가 항목은 회색) | [0333 plan](../0333-global-plugin-mcp-turns/plan.md) §3 |

## 3. Decision Ledger

| ID | 결정 | 이유/조건 | 출처 | 상태 | 대체 관계 |
|---|---|---|---|---|---|
| D-001 | OpenCode 측 검증의 소유를 0339로 옮긴다 — 0333 AC6과 AC1·AC2·AC9의 OpenCode 행, ΔV3 E7의 O1~O4 | 0333 한 게이트 ≈ 720초 > 600. 0333 ≈ 508초 · 0339 ≈ 218초 | 사용자 결정(10분 · 설계 단계 분할) 이행 | ACTIVE | 0333 D14 |
| D-002 | 0333의 D1~D12와 선언 경계(D9 실패 토스트 · D10 재매핑 필터 · B2 사유 문구·표시 이름)를 그대로 따른다 | 제품 계약은 0333이 정본 | 0333 plan | ACTIVE | — |
| D-003 | 확장 창은 0333에서 이어받아 닫혀 있고, verify 9회 상한은 0333의 verify 수(2)와 합산한다 | 분할로 창·상한을 새로 얻지 않는다 | 이 설계 | ACTIVE | — |

### 갱신 메모

- **`ACTIVE 결정 ↔ AC` 대조**: 충돌 0 — D-001 ↔ AC6·AC1·AC2·AC9(OpenCode 행) · D-002 ↔ 아래 §10 선언 경계.

## 4. 요구 비판적 검토

| 질문 | 판단 | 근거 |
|---|---|---|
| 새 요구인가 | 아니다 — 0333 계약의 OpenCode 측 검증만 옮긴다 | 0333 §19-D |
| 더 작은 해법(분할 없이)은 | 한 게이트에서 OpenCode 측을 빼면 그 행이 아무 게이트에도 없다 — 분할이 최소다 | 0333 §19-D 시간 분배 |

- 사용자에게 올릴 결정: 없음.

## 5. 동작 / 사용자 흐름

0333 §4–6의 OpenCode 행과 같다 — 전역 선택 저장 → 같은 directory의 응답이 끝난 뒤 → 다음 입력 전에 `mcp.connect/disconnect` → status 확인 → 제출. 내장 MCP는 인증 valid AND 선택 ON에서만 연결한다.

## 6. 범위 / 비범위

- **범위**: O1~O4 자리의 선택 판정 잠금(UT) · OpenCode 실제 CLI 인수(AT, 보호 시험).
- **비범위**: Claude 측·공통 저장·카탈로그(0333) · SSE 방식 MCP(0338) · 0333 D9·D10 경계.

## 7. Requirements / Acceptance — `R ↔ AT`

| R | AT / AC | 동작 기준 (Given / When / Then) | 보호 시험 원본 → 사본 | 프로덕션 도달 경로 |
|---|---|---|---|---|
| R-01 | AT-01 / 0333 AC6 · AC1(OpenCode 행) | Given 인증된 내장·외장 MCP와 실제 OpenCode CLI · When 같은 대화에서 선택 ON → OFF → ON으로 세 입력을 보낸다 · Then 첫째·셋째 모델 요청에 도구와 호출 결과가 있고 둘째는 도구가 없으며, PID·session ID가 같고 dispose 0회다 | `tests/managed-mcp.cli.integration.test.ts` → `app/src/main/app/managed-mcp.cli.integration.test.ts` | nav 선택 → agent host → OpenCode 어댑터 → 실제 CLI → 로컬 모델 endpoint |
| R-02 | AT-02 / 0333 AC9 · AC2(OpenCode 행) | Given 명시 ON 서버 · When 연결이 늦거나 실패한다 · Then 그 선택을 요구하는 입력은 연결 확인 전 모델 요청 0회, 실패면 그 서버를 제외하고 전송(0337 D-001) | UT `mcp-connection.test.ts`(O3a·O4) | 어댑터 `submit` → `mcp-control` |

### AC 검증 주의사항

- 보호 시험은 0333 구현이 이미 통과하는 실제 CLI 시험이다 — 원본 = 현재 내용(진행 중 handoff 전환). 현재 코드에서의 실패 확인 대상이 아니다.
- 실측: 이 PC에서 1 passed · 42.1 s(2026-12-04).

## 7-A. V / Trace Matrix

- V mode: Delta V — 기준 0333 ΔV4. 0333의 R1↔AT1(OpenCode 행) · MD1↔UT1(O1~O4) · SD1↔ST1(OpenCode 경로)이 0333에서 SUPERSEDED로 이관됐다.

### Pair registry

| Pair | left ↔ right | requiredness | production path | 시험 | 핵심 자리 | 작업 |
|---|---|---|---|---|---|---|
| VP-01 | R1 ↔ AT1(OpenCode) | REQUIRED | nav → agent host → OpenCode 어댑터 `mcp-control` → CLI `mcp.connect/disconnect` → 모델 요청 | 보호 `tests/managed-mcp.cli.integration.test.ts` | — | T1 |
| VP-02 | MD1 ↔ UT1(O1~O4) | REQUIRED | 저장된 선택 → `managed-connections.choices()/required()` · `mcp-control.required()/choices()/preview()` → 제출 허가·표시 | 구현자 UT — 규칙 칸 분기마다 입력(§10) | O1 · O2 · O3a · O3b · O4 | T1 |
| VP-03 | SD1 ↔ ST1(OpenCode) | REGRESSION | 선택 저장 → 응답 종료 → 다음 입력 전 연결 → 제출 | VP-01 AT가 같은 대화 세 입력으로 덮는다 | — | T1 |

---

# Part II — Technical Design

## 8. Research — 현재 코드와 계약

| 대상 | 검색 | N | 의미 |
|---|---|---:|---|
| OpenCode 선택 읽기 | `rg -n 'managedChoiceKey\(\|global\(' app/src/main/adapters/opencode -g '!*.test*'` | 0333 E7 census의 O 행 | 0333 `evidence/dv3/e7-census.txt` |
| 제품 코드 변경 | `git diff b1bb4bd5..HEAD -- app/src` | 제품 0 | 0333 r1.7 뒤 시험만 바뀜 |

## 9. Architecture — AS-IS → TO-BE

- AS-IS: 0333 r1이 구현한 OpenCode 선택 투영. 단위 시험이 분기마다 입력을 갖지 않는다(설계 측정: O1 20항 중 green 12 · O4 등).
- TO-BE: 제품 코드는 바꾸지 않고, 규칙 칸의 분기마다 UT 입력을 더해 핵심 자리 항 변이를 모두 잡는다. 결함이 드러나면 코드도 고친다(0333 계약 기준).

## 10. 계약 / 타입 / 강제 지점

자리와 규칙 칸은 0333 §19-C E7 표의 O1~O4 행이 정본이다(아래 요약). 범위는 0333 커밋 줄만 변이 대상이 되도록 `gate.json base` = 0333 첫 구현 직전 `99048270`.

| 핵심 자리 | 범위 | 규칙 칸 | UT 입력 칸 |
|---|---|---|---|
| O1 | `managed-connections.ts:64-83` | 사용자: 정의 있음 ∧ (선택 ?? users 소속). 내장: 선택 ≠ false ∧ 같은 sourceId의 인증된 플러그인. 사용 불가 alias는 false | 사용자 미지정(소속·비소속) · 사용자 false · 정의 없음 · 내장 미지정 · 내장 false · 다른 sourceId 인증 · unavailable · runtime 없음 |
| O2 | `managed-connections.ts:85-91` | 등록된 alias이고 선택 === true일 때만 required | true · false · 미지정 · 모르는 alias |
| O3a | `mcp-control.ts:307-311` | required = `mcp:<id>` === true ∨ 관리형 required | 네이티브 명시 ON · 미지정 · 관리형 required alias |
| O3b | `mcp-control.ts:321-329` | choices = 기본값 위에 저장값(`??`), 그 위에 관리형 choices | 기본 true+미지정 · 기본 true+저장 false · 기본 false+미지정 · 관리형 alias |
| O4 | `mcp-control.ts:343-374`(0333 줄만 변이) | 선택이 있는 MCP 행의 selected·enabled = 선택값 · ON+대기는 pending · ON+실패는 실패 행 · 제한·미등록 alias는 사유 · 모든 행 canToggle false | ON+대기 · ON+실패 · OFF · 선택 없음 · 제한 alias · 미등록 id |

- 등록 변이: `O1-swap-kind`(`identity.kind === 'user'` 두 번째 출현 → `'builtin'`) — 사용자·내장 판정 갈래의 맞바꿈.
- **선언 경계**: 0333 D9(관리형 MCP 실패 경고 토스트) · D10(`managed-connections.ts:160` 재매핑 필터) · B2(사유 문구·표시 이름) — verify는 그 안의 반례를 경계로 둔다.

## 11. 구현 설계

| 변경 파일 | 책임 | 변경 내용 | 테스트 seam |
|---|---|---|---|
| `app/src/main/adapters/opencode/v1/managed-connections.test.ts` | O1·O2 | §10 입력 칸 | 순수 단위 |
| `app/src/main/adapters/opencode/v1/mcp-control.test.ts` · `mcp-connection.test.ts` | O3·O4 | §10 입력 칸 · preview 시나리오 | 가짜 클라이언트 |
| `app/src/main/app/managed-mcp.cli.integration.test.ts` | AT | **바꾸지 않는다**(보호 시험 사본) | 실제 CLI |

## 12–18.

해당 없음 — 제품 코드 변경 없음. 결함이 드러나 코드를 고치면 [구현자 기입] 설계 대비 차이에 적는다.

## 19. 게이트와 시간 분배

### 시간 분배 (이 PC 측정, 2026-12-04)

| 묶음 | 측정 | 합 |
|---|---|---|
| pair — UT 3파일 한 번에 · AT OpenCode CLI | ≈7 · 42.1 s | 49 s |
| 핵심 자리 항 변이 36 + 등록 1 = 37 × oracle | managed-connections 3.5 · mcp-connection 5.8 · mcp-control 3.7 s | 153 s |
| oracle 기준 실행 3개 | 위 합 | 13 s |
| 항 변이 생성 5자리 | ≈0.5 s × 5 | 3 s |
| **0339 게이트** | | **≈ 218 s / 600** |

- 측정: 시험 파일마다 `node node_modules/vitest/vitest.mjs run` 한 번 · `gate.mjs 0339 --dry-run` 항 변이 수 37.

### 그 밖의 gate

- `app/AGENTS.md` §better-sqlite3 ABI — 게이트는 ABI 중립. 구현 마지막: 전체 게이트 PASS + `npm run lint && npm run typecheck` · CI는 GitHub Actions.
- 사람 실기: 없음.

## READY self-review

- [x] Ledger(D-001~003) · 0333 결정 상속 · 조건절 원문 인용.
- [x] AC가 실행 가능한 동작 기준·보호 시험·도달 경로를 가진다(R-01 보호 CLI 시험 · R-02 UT).
- [x] Delta V 기준(0333 ΔV4)과 이관 pair가 맞고, VP-01·02 REQUIRED · VP-03 REGRESSION.
- [x] 보호 시험 원본이 `tests/`에 있고 사본과 같다(전환 — 이미 통과하는 시험).
- [x] 핵심 자리 5개에 인용·좁은 oracle이 있고 규칙 칸의 분기마다 UT 입력 칸이 있다.
- [x] 시간 분배 ≈ 218초 ≤ 600 · `gate.mjs 0339 --dry-run` 형식 오류 없음.
- [x] 선언 경계는 0333에서 측정된 것만(D9·D10·B2).
- [x] 게이트 명령이 `app/AGENTS.md`와 충돌하지 않는다.

---

> **[구현자 기입]** 이하는 구현 턴에서 채운다. 절차 정본은 [`handoff-impl/SKILL.md`](../../../.agents/skills/handoff-impl/SKILL.md).

## [구현자 기입] 구현 보고 (r1)

**판정: IMPL_DONE.** 전체 게이트 PASS(163s/600s) — 보호 시험 1/1 동일 · pair 2/2 통과(실제 OpenCode 1.18.27 CLI 포함) · 핵심 자리 항 변이 36 + 등록 변이 1 = 37/37 전부 red.

| 필드 | 내용 |
|---|---|
| 구현 보고 | 시험 3파일(`opencode/v1/managed-connections.test.ts` · `mcp-control.test.ts` · `mcp-connection.test.ts`), 제품 코드 0줄. 보호 시험 `managed-mcp.cli.integration.test.ts` 원본과 바이트 동일(1/1). |
| 게이트 결과 | [`evidence/gate/r1.md`](evidence/gate/r1.md) · **PASS** · 163s/600s · pair 2/2(UT 21 · AT OpenCode 1.18.27 CLI 1/1 62.9s) · 변이 37/37 red(`O1-swap-kind` + O1 20 · O2 2 · O3a 2 · O3b 4 · O4 8). `Criteria-Met`: `2/2`(R-01 · R-02). |
| 설계 대비 차이 | 없음 — 제품 코드 무변경. |
| Product/UX 파생 검토 | 해당 없음 — 시험만 추가했다. |
| 발견 | 없음(PLAN_GAP 0). 참고: `R1-AT1-opencode`의 `mailTools` 캐시는 `better-sqlite3` Node ABI 바인딩이 필요하다(`app/AGENTS.md` §ABI). |

- 테스트 파일 규칙: `git diff --name-only HEAD`의 테스트 3파일 전부 `unit` 풀(실-git·실제 타이머·자식 프로세스·SQLite 없음 · 호스트 격리 setup 유지) · `check-test-budgets` OK.
- CI: `npm run typecheck`(node·web·test 0) · `npm run lint`(오류 0 · 기존 경고 19) · 가드 6종(`test-budgets`·`product-naming`·`ui-thread`·`migrations`·`doc-inventory`·`compositor-rules`) 전부 OK. 전체 `ci.yml`은 push 뒤 GitHub Actions 확인.
- 대상 커밋: `(r1 구현 — 검증자 기입)`

---

## [검증자 기입] 파생 이슈

| # | 이슈 | 출처 | 처리 | 상태 |
|---|---|---|---|---|
