# Plan — <slug>

> `docs/handoff/<NNNN-slug>/plan.md`로 복사해 작성한다.
> 절차 정본은 [`SKILL.md`](SKILL.md), 협업/상태 머신은 [`docs/handoff/AGENTS.md`](../../../docs/handoff/AGENTS.md).
> **문서 순서가 계약이다: Part I Product & UX Contract → Part II Technical Design.**
> **문장은 [`§산출물 문장 규칙`](../../../docs/handoff/AGENTS.md)을 따른다** — 판정 먼저, 주장 한 줄에 관측 하나,
> 표 한 칸 3줄, 문단 3문장. 빈 칸을 서술로 메우지 않는다. 해당 없으면 "해당 없음".

## 메타

| 항목 | 값 |
|---|---|
| slug | `<NNNN-slug>` |
| 작성자 | Claude Code |
| 일자 | YYYY-MM-DD |
| 매핑 | PHASES / PR (있으면) |
| 상태 | DRAFT → READY |
| V mode | `Baseline V` / `Delta V` |
| 기준 V | `none` / `<handoff>:<plan revision>@<commit>` |
| 이번 V revision | `V1` / `ΔV<N>` — 대체 관계 기록 |
| 유효 V | `V1` / `<기준 V> + ΔV1…ΔV<N>` |
| gate | `gate.json` · 보호 시험 `tests/` · 시간 예산 600초(사용자 PC) |

# Part I — Product & UX Contract

> **무엇을 만들 것인가.** 구현 파일/클래스보다 사용자·운영자·외부 소비자가 관측할 결과를 먼저 고정한다.

## 1. Context / 목표

- 해결하려는 문제: …
- 완료 후 달라지는 것: …
- 성공을 사용자 관점에서 한 문장으로: …

## 2. 사용자 의도 / 요구 출처

| 구분 | 내용 | 출처 |
|---|---|---|
| 명시 요구 | 사용자가 직접 말한 것 | `@chats/chatN.md` / 라이브 세션 결정 |
| 추론 의도 | 설계자가 해석한 것 — 추론임을 표시 | 근거 |

## 3. Decision Ledger

> 여러 턴의 합의를 누적한다. 최신 턴에 다시 언급되지 않았다는 이유로 ACTIVE 결정을 지우지 않는다.

| ID | 결정 | 이유/조건 | 출처 | 상태 | 대체 관계 |
|---|---|---|---|---|---|
| D-001 | … | … | 사용자 턴 / 문서 | ACTIVE / SUPERSEDED / OPEN | — / D-00N |

### 갱신 메모

- 이번 턴에서 새로 추가된 결정: …
- 변경된 결정: D-… → D-… (사용자 변경 근거)
- 기존 ACTIVE 중 이번 턴에 언급되지 않았지만 유지되는 결정: …
- **`ACTIVE 결정 ↔ AC` 대조**(본문 완성 후 채운다): 충돌 0 / `D-00N`("…") ↔ `ACn`("…") → 판정

## 4. 요구 비판적 검토

| 질문 | 판단 | 근거 |
|---|---|---|
| 요구가 증상이 아니라 원인을 겨냥하는가 | 타당 / 전제 정정 / 이견 | 코드·로그·권위 신호 |
| 이미 기존 코드가 충족하는가 | … | `파일:라인` |
| 더 작은 해법이 있는가 / 제거라면 능력 자체가 없어도 되는가 | … | … |
| 선행 자료의 주장을 코드와 대조했는가 | … | … |
| ACTIVE 결정·기존 채택 결정과 충돌하는가 | … | Decision ID / 코드 주석 / 계약 |

- 사용자에게 올릴 결정: … (없으면 `없음`)
- 코드 조사로 닫은 사실: …

## 5. 동작 / 사용자 흐름

> UI 작업이면 화면/입력/전환을, 비UI면 호출자/운영자/외부 구현자가 보는 동작을 쓴다.

```text
[시작 행동/이벤트]
  → [중간 상태]
  → [성공 결과]
  ↘ [실패/취소/재시도 결과]
```

### 상태와 전이

| 시작 상태/이벤트 | 시스템 동작 | 사용자/소비자에게 보이는 결과 |
|---|---|---|
| … | … | … |

### 파생 UX / 엣지케이스

- loading / empty / error: …
- cancel / retry / close / restart: …
- concurrency / multi-session: …
- keyboard / a11y / theme (관련 시): …
- 외부환경/오프라인/폐쇄망 (관련 시): …

## 6. 범위 / 비범위

- **범위**: …
- **비범위**: …

| 미룬 항목 | 나중에 하면 더 비싼가 | 처리 |
|---|---|---|
| … | 아니오 / **예 — 이름·식별자·스키마·공개 계약** | 후속 / 지금 사용자 결정 |

## 7. Requirements / Acceptance — `R ↔ AT`

> 구현 파일명이 아니라 **관측 가능한 동작**을 기준으로, 시험으로 옮길 수 있는 형태(Given/When/Then · 입력·기대값 표)로 쓴다.
> AT 시험은 설계 턴이 `tests/`에 먼저 쓰는 **보호 시험**이다 — 구현자는 사본을 그대로 복사해 통과시키고 바꾸지 못한다.

| R | AT / AC | 동작 기준 (Given / When / Then) | 보호 시험 원본 → 사본 | 프로덕션 도달 경로 |
|---|---|---|---|---|
| R-01 | AT-01 / AC1 | Given … When … Then … | `tests/a.test.ts` → `app/src/…/a.test.ts` / 사람 실기 — 이유 | 실제 entry → consumer |

### AC 검증 주의사항

- 기존 테스트 재사용: 실제 케이스/핵심 동작 존재 확인 결과 …
- 보호 시험이 현재 코드에서 실패함을 확인한 방법: 사본 위치에 잠시 복사 → 실행 → 실패 확인 → 사본 삭제(설계 커밋에 사본을 넣지 않는다)
- 사람 실기 항목: 순수 로직을 분리할 수 없는 이유(수치 항목이면 에이전트가 띄울 수 있는 목표 런타임에서 잴 수 없는 이유) + 실행 경로 …
- N회/총량 기준: sink 의 프로덕션 호출부 전수(검색 명령 + 개수) → 식의 항 매핑 / 순서 기준: 관측 지점 …
- 총량/0건 기준: 허용 대상과 제거 대상 분해 …

## 7-A. V / Trace Matrix

> 어휘·requiredness는 [`docs/handoff/AGENTS.md §V 추적`](../../../docs/handoff/AGENTS.md)을 따른다. 상속할 V가 없으면 Baseline V, 기준 V를 일부 바꿀 때만 Delta V(증분)를 쓴다.
> AT·ST·IT는 설계 턴이 먼저 쓰는 보호 시험, UT는 구현자가 쓰고 **핵심 자리 변이**가 충분성을 잰다. pair 판정은 게이트가 낸다.

- V mode 판정: …
- 기준 V 상속 근거: 없음 / `<handoff>:<plan revision>@<commit>` — commit은 공유 브랜치에서 확인한 해시, 아니면 `(검증자 기입)`
- `SUPERSEDED`로 분해한 pair의 AC·시험 이관: 해당 없음 / `VP-a(AC…) → VP-b` · 폐기면 근거

### Node registry

| Node | 레벨 | 계약 / 본문 절 | provenance | 기준선 출처 / 대체 node |
|---|---|---|---|---|
| R-01 | R | §7 … | NEW / CHANGED / INHERITED / SUPERSEDED | — / commit·기존 plan / R-0N |
| SD-01 | SD | §5·§9 … | … | … |
| AR-01 | AR | §9·§10 … | … | … |
| MD-01 | MD | §10·§11 … | … | … |

### Pair registry

| Pair | left ↔ right | requiredness | production path `start → edges → end` | 시험 (보호 원본 / UT) | 핵심 자리(§10) | 작업 |
|---|---|---|---|---|---|---|
| VP-01 | R-01 ↔ AT-01 | REQUIRED / REGRESSION / NOT_REQUIRED | … | `tests/a.test.ts` | — | T1 |
| VP-04 | MD-01 ↔ UT-01 | REQUIRED | … | 구현자 — 규칙 칸 분기마다 입력(§10) | A1·A2 | T1 |

`NOT_REQUIRED`는 Delta V에서 비영향을 판정한 inherited pair에만 쓰고 근거와 기존 시험을 적는다. pair의 시험·핵심 자리·작업은 `gate.json`과 같아야 한다(§19).

---

# Part II — Technical Design

> **어떻게 구현할 것인가.** 이 절부터 코드/아키텍처 세부를 다룬다.
> **Technical Design에는 AS-IS와 TO-BE가 반드시 모두 있어야 한다.** 구조 변경이 없는 작업도 생략하지 말고,
> AS-IS에 현재 경로를, TO-BE에 유지되는 구조와 달라지는 동작을 적는다. 두 절은 같은 축과 같은
> 구체성으로 써서 무엇이 바뀌고 무엇이 유지되는지 바로 비교할 수 있어야 한다.

## 8. Research — 현재 코드와 계약

| 발견 / 제약 | 근거 |
|---|---|
| … | `app/src/...:line` |
| … | `docs/... §...` |
| 외부 SDK/API | 벤더 1차 문서 / 패키지 타입 |

### 전수 조사

| 대상 | 검색/방법 | N | 의미 |
|---|---|---:|---|
| 소비처/등록 지점/상태 전이 등 | `rg ...` | … | … |

### 수치 / 전칭 표현 검산

- 재측정 수치: …
- 내역 합 = 총계: …
- “유일한/항상/절대” 반례 검색: …
- 문서 앵커 / 기존 테스트 케이스 존재 확인: …

## 9. Architecture / Data & Control Flow — AS-IS → TO-BE

> **두 절 모두 필수다.** 실제 모듈/상태/계약 이름을 사용한다. TO-BE를 별개의 이상적인 그림으로
> 새로 그리지 말고 AS-IS에서 어떤 책임·경로·계약이 유지/이동/삭제/신설되는지 추적 가능하게 쓴다.

### AS-IS — 현재 구조와 문제 발생 경로

- 관련 V node: `SD-…`, `AR-…`
- 현재 책임 소유자: …
- 현재 entry → data/control flow → state/store → consumer: …
- 현재 오류/취소/정리 경로: …
- 문제의 직접 원인 또는 구조적 제약: …

```text
[current entry]
  → [current module/contract]
  → [current state/store]
  → [current consumer]
```

### TO-BE — 변경 후 목표 구조와 동작 경로

- 관련 V node: `SD-…`, `AR-…`
- 변경 후 책임 소유자: …
- 변경 후 entry → data/control flow → state/store → consumer: …
- 변경 후 오류/취소/정리 경로: …
- 유지하는 기존 메커니즘과 제거/대체하는 메커니즘: …

```text
[target entry]
  → [target module/contract]
  → [target state/store]
  → [target consumer]
```

### AS-IS → TO-BE Delta

| 비교 축 | AS-IS | TO-BE | 변경 이유 | V / 구현·검증 연결 |
|---|---|---|---|---|
| 책임/소유권 | … | … | … | AR-… / VP-… · 파일/모듈 |
| data/control flow | … | … | … | SD-… / VP-… · 테스트 |
| state/contract | … | … | … | AR-… / VP-… · 타입/스키마 |
| error/lifecycle | … | … | … | SD-… / VP-… · cleanup/retry 테스트 |
| test seam/관측점 | … | … | … | MD-… / VP-… · 테스트/하네스 |

> Delta의 각 행은 아래 `구현 설계` 또는 AC로 이어져야 한다. TO-BE에만 존재하는 중요한 변경이
> Delta와 구현 파일 목록 어디에도 없으면 설계 누락이다. 반대로 AS-IS에 있던 책임이 TO-BE에서
> 사라졌다면 삭제인지 이동인지 명시한다.

### 핵심 책임 분리

| 모듈/레이어 | 책임 | 입력/출력 | 누가 import/호출 |
|---|---|---|---|
| … | … | … | … |

## 10. 계약 / 타입 / 강제 지점

| V node / pair | 계약/필드 | SSOT | 누가 | 언제 강제 — 자리 목록 | 자리 검색 명령 · 제외 줄(사유) | 핵심 | 규칙 칸 → UT 입력 칸 | 실패 의미 |
|---|---|---|---|---|---|---|---|---|
| MD-… / VP-… | … | … | … | `파일:줄` 자리 N개 | `rg …` → N건 · 술어 = 불변식의 주어 · 범위 = path 소스 전체 | `A1` — cite "AC…" · oracle `…test.ts` / 비핵심 | 분기마다 입력(true·false·미지정 …) | … |

- 자리 목록은 검색 출력과 차집합 0이다(`site_census.mjs` 미분류 0). 핵심 자리는 값이 바뀌면 AC·ACTIVE Decision의 관측 결과가 바뀌는 자리이고, 원문 인용과 몇 초 안에 끝나는 좁은 oracle을 `gate.json coreSites`에 적는다.
- **선언 경계**(일부러 다루지 않는 형태·입력): 없음 / … — 측정한 근거와 함께. 측정하지 않은 보호는 적지 않는다.
- 열린 입력 집합을 판정하는 산출물이면: 모르는 형태 red(fail-closed) / 식 노드 종류 표 · 실제 구현을 흉내 내면 시드 고정 생성 입력 대조 — 해당 없음
- 같은 규칙이 여러 레이어에 있으면 SSOT와 공유 방법: …
- 선택적 필드의 `true/false/undefined` 의미: … · 외부 SDK 경계의 실제 요구 타입/의미: …
- 시간·부하에 기대는 시험을 결정적이라 적었다면 `repeat_under_load.sh` 결과: 해당 없음 / …
- 창 밖 정정이면 닫는 방식(좌표·입력 · 경계 · 새 메커니즘 — 사용자 확인 D-…): 해당 없음 / …

## 11. 구현 설계

| 변경/신규 파일 | 책임 | 변경 내용 | 테스트 seam |
|---|---|---|---|
| `app/...` | … | … | 순수 단위 / 통합 |

### 테스트 가능성

- electron/DB/native 의존부와 분리할 **별도 순수 파일**: …
- 기존 메커니즘 재사용 시 형상/시점 적합성: …
- 순서를 관측할 훅/로그/주입 경계: …

## 12. End-to-end 영향

### producer → consumer

```text
producer → contract/normalize → state/store → consumer/UI/tool
```

- producer 기준: …
- consumer 파생 규칙: …
- 파생 가능한 합성값이 정본을 우회하지 않는가: …

### 부팅/등록/초기화 변경 시 기존 소비처

| 기존 소비처 | 값 증가/변경 시 영향 | 회귀 AC |
|---|---|---|
| … | … | AC… |

## 13. Lifecycle / 오류 / 정리

- 생성/시작: …
- 취소/중단: …
- 종료/quit/crash/renderer-gone: …
- retry/timeout/partial failure: …
- cleanup/rollback: …
- **다중 저장소 쓰기**(원자적으로 함께 쓸 수 없는 두 곳 이상에 쓰는 동작): 쓰기 지점 나열 → 각 지점 실패/크래시 시 관측 상태 → 허용 불가 조합과 그것을 없애는 설계. **산출물이 문서인 작업은 판정·상태의 사본이 사는 곳을 전부 센다**(예: 산출 문서 + `INDEX.md` 보드). 해당 없으면 "해당 없음".

## 14. 성능 / 상한 / 최적화

- 새 출력의 `원천 상한 × 배치 상한`: …
- 새 요청 수의 `원천 상한 × 배치 상한`: …
- 구조적 목표(줄/파일/모듈 수)가 있다면 대상 단계 지도와 달성 가능성: …
- 캐시/snapshot/호출 축소로 잃는 부수 효과와 회귀 테스트: …

## 15. 외부 구현 포트 / 문서 계약 (해당 시)

- 외부/배포가 구현할 port/schema/config: …
- 구현 문서: …
- **shape 검증** — 문서 예제를 실제 타입에 대입/typecheck: …
- **semantics 검증** — 성공/실패/null/retry 의미를 contract test와 대조: …

## 16. 기존 결정·규칙과의 관계

> **본문을 다 쓴 뒤 마지막에 채운다.** 의도가 아니라 실제 본문 문장을 기준으로 판정한다.

| 기존 결정/규칙 | 출처 | 본문에서 건드리는 문장 | 결과 |
|---|---|---|---|
| … | git log / AGENTS / arch / 코드 주석 / 계약 / 테스트 | §… | 유지 / 변경(근거) |

## 17. 리스크 / 트레이드오프

| 리스크 | 완화/결정 |
|---|---|
| … | … |

- 되돌리기 어려운 결정: …
- 신규 의존성: … → 사용자 승인 필요 여부 …

## 18. 영향 받는 파일 / 문서

- `app/...`
- `docs/...`

## 19. 게이트와 시간 분배

> 판정 값은 `gate.mjs`가 낸다. 게이트(보호 시험 대조 · pair 시험 · 핵심 자리 변이)는 사용자 PC에서 **600초 안에** 끝나야 하고,
> 시험 범위와 작업 분할은 여기서 정한다 — verify에서 넘치면 설계 결함(RETURN_TO_PLAN)이다. 전체 CI(`ci.yml`)는 이 예산 밖이다.

### 시간 분배 (이 PC에서 측정)

| 작업 | pair 시험(실행 시간) | 핵심 자리 × 항 변이 수 × oracle 시간 | 합 | 예산 |
|---|---|---|---|---|
| T1 — … | VP-01 `a.test.ts` 4s · … | A1: 6 × 3.5s · … | … s | … s |
| 전체 | | | **… s** | **600 s** |

- 측정 방법: 기존 시험 실제 실행 · 새 시험은 같은 종류 기존 시험으로 추정 · `gate.mjs <NNNN> --dry-run`의 항 변이 수
- 예산을 넘던 안과 줄인 방법(oracle 좁힘 · 핵심 자리 재선정 · 작업·handoff 분할): …

### gate.json

```json
{
  "version": 1,
  "budgetSeconds": 600,
  "base": "<설계 커밋 직전 HEAD>",
  "cwd": "app",
  "protectedTests": [{ "source": "docs/handoff/<NNNN-slug>/tests/a.test.ts", "target": "app/src/…/a.test.ts" }],
  "pairs": [{ "id": "VP-01", "level": "AT", "tests": ["src/…/a.test.ts"], "task": "T1" }],
  "coreSites": [{ "id": "A1", "file": "src/…/b.ts", "lines": "36-47", "cite": "AC4 \"…\"", "oracle": ["src/…/b.test.ts"], "task": "T1" }],
  "mutants": [],
  "equivalents": [],
  "tasks": [{ "id": "T1", "title": "…", "budgetSeconds": 600 }]
}
```

### 그 밖의 gate

- 적용할 하위 가이드: `…/AGENTS.md §…` — `app/**`면 `app/AGENTS.md §better-sqlite3 ABI · 제약 환경 게이트 가이드`(비-DB 시험은 `node node_modules/vitest/vitest.mjs run <suite>`, `npm test`는 DB 동작이 필요할 때만)
- 구현 마지막: 전체 게이트 PASS + `npm run lint && npm run typecheck` · CI는 GitHub Actions
- 사람 실기: …

## READY self-review

- [ ] Decision Ledger의 ACTIVE/SUPERSEDED/OPEN이 여러 턴의 결정을 보존하고, 조건절·이유절을 재해석하지 않았다.
- [ ] Part I만 읽어도 완료 상태가 이해되고, 각 핵심 동작이 AC와 Technical Design에 연결된다.
- [ ] Technical Design에 AS-IS·TO-BE가 같은 축으로 있고, Delta의 각 변경이 파일·AC에 추적된다.
- [ ] 수치·전칭 표현·외부 규약·문서 앵커·기존 테스트 인용을 실측했다.
- [ ] 각 AC가 실행 가능한 동작 기준·보호 시험·프로덕션 도달 경로를 가진다. semantic 목표를 structural proxy로 검증하지 않는다.
- [ ] V mode·기준이 맞고, 모든 NEW/CHANGED node에 같은 레벨 REQUIRED pair, 영향받은 INHERITED node에 REGRESSION pair가 있다.
- [ ] **보호 시험 원본이 `tests/`에 있고 현재 코드에서 실패함을 확인했다**(설계 커밋에 사본 없음).
- [ ] §10 자리 목록이 census 미분류 0이고, 핵심 자리마다 원문 인용과 좁은 oracle이 있고, 규칙 칸의 분기마다 UT 입력이 있다.
- [ ] **시간 분배 합 ≤ 600초**(이 PC 측정)이고 `gate.mjs <NNNN> --dry-run`이 형식 오류 없이 읽는다.
- [ ] 선언 경계는 측정한 것만 적었다. 열린 입력 집합 판정이면 fail-closed 또는 노드 종류 표가 있다.
- [ ] 부팅·등록 변경의 기존 소비처, producer/consumer 양쪽 의미, 상한·one-way door를 확인했다.
- [ ] INDEX `## 새 handoff 후보`에서 겹치는 행을 확인했다. 사람 실기로 미룬 순수 로직이 없다.
- [ ] 게이트 명령이 대상 subtree의 현재 `AGENTS.md`와 충돌하지 않는다.
- [ ] `ACTIVE 결정 ↔ AC` 대조 결과를 §3 갱신 메모에 적었고, 산출물 문장 규칙을 지켰다.

---

> **[구현자 기입]** 이하는 구현 턴에서 채운다. 절차 정본은 [`handoff-impl/SKILL.md`](../handoff-impl/SKILL.md).
> **모든 impl 턴이 같은 다섯 필드를 다시 채운다** — 표제(`… (r2)`, `… (r2.2)`)만 바꾸고, 해당 없는 필드는 `해당 없음`으로 남긴다.

## [구현자 기입] 구현 보고 (rN)

| 필드 | 내용 |
|---|---|
| 구현 보고 | 바꾼 파일과 역할 · 보호 시험 복사(원본과 동일 — 게이트 결과) |
| 게이트 결과 | `evidence/gate/rN.md` · 판정 · 경과/예산 · 작업별 결과 · `Criteria-Met` = 통과한 AC 시험 / AC 총수 |
| 설계 대비 차이 | 없음 / 바꾼 메커니즘 — 축별(만료 · 공유 · 재진입 · 다른 무효화) 실패 모드와 재확인한 AC |
| Product/UX 파생 검토 | 새 문구·상태의 소비자 · 실패 경로가 Part I 상태표의 어느 행인가 · "아무 일도 안 일어남" · 늦은 응답 |
| 발견 | 선조치 / PLAN_GAP(보호 시험·gate.json·AC·예산) / 범위 밖 기록 / 보고만 — 무엇을 봤고 어느 절을 바꿔야 하는가 |

- 테스트 파일 규칙: `git diff --name-only <base>`의 테스트 N파일 · `app/AGENTS.md` 규칙별 위반 0 / 해당 없음
- CI: GitHub Actions 결과 / 로컬 `ci.yml` 대응 결과(볼 수 없을 때)
- 대상 커밋: `(rN 구현 — 좌표는 INDEX)`

---

## [검증자 기입] 파생 이슈

> `출처`에는 게이트 결과의 찾은 것·AC·Decision·pair를 적는다. `처리`는 고침(구현자) · 고침(설계자) · 불필요(근거)다 — 고침(설계자)가 하나라도 있으면 다음 주체는 설계자다.

| # | 이슈 | 출처 | 처리 | 상태 |
|---|---|---|---|---|
| D1 | … | verify N · `evidence/gate/verifyN.json` 찾은 것 / AC<N> / VP-… | 고침(구현자) / 고침(설계자) / 불필요 — 근거 | 열림 / 해결 / 후보 표 |
