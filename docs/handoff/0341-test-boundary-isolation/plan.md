# Plan — 0341-test-boundary-isolation

> 절차 정본은 [`handoff-plan/SKILL.md`](../../../.agents/skills/handoff-plan/SKILL.md), 협업·상태 머신은 [`docs/handoff/AGENTS.md`](../AGENTS.md).
> 문서 순서가 계약이다: Part I Product & UX Contract → Part II Technical Design.

## 메타

| 항목 | 값 |
|---|---|
| slug | `0341-test-boundary-isolation` |
| 작성자 | Claude Code |
| 일자 | 2026-12-07 |
| 매핑 | [0334 §1-B 분할표](../0334-post-migration-cleanup/plan.md) 단계 3 · INDEX 후보 "0334 ΔV3 · D11 단계 3" 승격(사용자 요청 2026-12-07) |
| 상태 | READY |
| V mode | `Baseline V` |
| 기준 V | `none` — 0334 V는 제거(단계 1), 0340 V는 이동 전용(단계 2)이라 상속할 노드가 없다. 0340 경계 가드는 INHERITED 회귀 pair로만 잇는다 |
| 이번 V revision | `V1` |
| 유효 V | `V1` |
| gate | [`gate.json`](gate.json) · 보호 시험 [`tests/`](tests/) 4개 · 시간 예산 600초(사용자 PC) — 설계 추정 약 380초(§19) |

**판정: READY** — 보호 시험 4개가 기준 커밋 `6c2c5da7`에서 모두 실패한다(AT-01 11/12 · ST-01 11/12 · IT-01 import 실패 · IT-02 3/3). 사본은 지웠다. `gate.mjs 0341 --dry-run`은 형식 오류 없이 pair 12 · 핵심 자리 4 · 등록 변이 10을 읽는다. §10 census 6건은 미분류 0이다.

# Part I — Product & UX Contract

## 1. Context / 목표

- 해결하려는 문제: `app/src` 시험 소스 1,269개 중 107개가 다른 실행 주체의 제품 코드를 import·mock 하거나 실행 중에 다른 주체 소스를 읽는다(처분 109 = 이 107 + src 밖만 참조해 유지할 2). 0340이 소스 자리를 실행 주체로 갈랐지만 시험에는 경계 규칙이 없다 — 경계 가드는 `TEST_FILE`을 빼고 production 파일만 본다(`app/scripts/check-ui-thread.mjs:189-192`).
- 완료 후 달라지는 것: 시험은 자기 주체와 그 아래 공용 영역(`node`·`shared`)만 참조하고 읽는다. 정적 규칙 (n)과 실행 중 읽기 가드가 이를 강제한다. 주체 사이 계약은 공용 영역의 계약 표본을 생산·소비 양쪽 시험이 함께 써서 확인하고, 교차가 본질인 저장소 규칙 스윕·실제 CLI 통합은 `scripts/policy/`·`scripts/e2e/`에 등록해서만 둔다.
- 성공을 한 문장으로: 어느 주체의 시험을 고쳐도 다른 프로세스의 코드를 부르지 않고, 경계를 넘는 시험을 새로 쓰면 CI 가드가 파일과 줄을 짚어 막는다.

## 2. 사용자 의도 / 요구 출처

| 구분 | 내용 | 출처 |
|---|---|---|
| 명시 요구 | "핸드오프 340 다음 작업(테스트)을 진행하라. Main, agent, data, renderer, shared 등 각각의 경계 안에서만 독립 테스트만 수행하고 타 모듈(프로세스) 호출 테스트는 하지 말았으면 한다. 이것을 유도하면서 진행하라" | 라이브 세션 2026-12-07 |
| 명시 요구 | 범위 질의 답 "경계 독립만 (권장)" · 계약 질의 답 "계약 표본 (권장)" · 스모크 질의 답 "빌드 검사로 유지 (권장)" | 라이브 세션 2026-12-07 (D-006~D-008) |
| 명시 요구 | 0334 D9~D12 — 역할별 시험 유효성 판정 · 처분표대로 대체한 뒤 제거 · 3단계 분할 · 배치 `app/src/{main,agent,data,node,preload,renderer,shared}` | [0334 §3](../0334-post-migration-cleanup/plan.md) · 사용자 2026-12-05 |
| 추론 의도 | "유도하면서" = 규칙을 문서가 아니라 가드로 강제한다(추론) | `docs/AGENTS.md` 작성 규칙 2 — "관례로 두면 지켜지지 않는다는 것이 관측됐다" |

## 3. Decision Ledger

| ID | 결정 | 이유/조건 | 출처 | 상태 | 대체 관계 |
|---|---|---|---|---|---|
| D-001 | 실행 주체별로 시험이 자기 주체의 제품 코드를 실행해 결과를 관측하는지 판정한다 | 0334 D9 상속 | 사용자(0334 D9) "각 역할안에서 test코드 유효성도 검토" | ACTIVE | — |
| D-002 | 의존선 시험은 처분표대로 대체한 뒤에만 지운다. 프로세스 안 레이어 규칙과 보안·하네스·채널 소유·마이그레이션 가드는 유지한다. 합성 시험은 지정 통합 영역에 소수만 남긴다 | 0334 D10 상속 — 처분 근거는 [0334 §1-B Q3 처분표](../0334-post-migration-cleanup/plan.md) | 사용자 2026-12-05 "D10 권고대로" | ACTIVE | — |
| D-003 | 단계 3(시험 재작성)은 새 handoff — 이 문서 | 0334 D11 상속 | 사용자 2026-12-05 "D11 3단계" | ACTIVE | — |
| D-004 | 실행 주체 배치 `app/src/{main,agent,data,node,preload,renderer,shared}` — `node`는 노드 호스트 둘 이상의 공용 | 0334 D12 상속 · 0340 PASS로 실현 | 사용자 2026-12-05 "D12 A안 node" | ACTIVE | — |
| D-005 | 시험은 각 실행 주체 경계 안에서 독립으로 돌고, 다른 모듈(프로세스)을 부르지 않는다. 이를 가드로 유도한다 | 이번 요청 원문 | 사용자 2026-12-07 | ACTIVE | — |
| D-006 | 범위 = 교차 주체 시험 109의 처분 + 강제 장치. 주체 안 소스 판독·회차 이름·`vi.mock` 사슬·N3·채널 실제 등록 대조는 후속 후보 | 질의 "범위" | 사용자 2026-12-07 "경계 독립만 (권장)" | ACTIVE | — |
| D-007 | 주체 사이 계약은 가장 낮은 공용 경계(노드끼리 `src/node/shared/`, 창이 끼면 `src/shared/`)의 import 없는 표본 하나를 생산·소비 시험이 함께 쓴다. 생산 측은 출력 = 표본, 소비 측은 표본을 입력으로 받는다 | 질의 "계약 확인" | 사용자 2026-12-07 "계약 표본 (권장)" | ACTIVE | — |
| D-008 | `smoke-hosts`·`smoke-preload`는 CI 빌드 검사로 유지한다. 교차 금지는 `app/src` 안의 시험에만 건다 | 질의 "빌드 스모크" | 사용자 2026-12-07 "빌드 검사로 유지 (권장)" | ACTIVE | — |
| D-009 | 강제 장치는 둘이다: 정적 규칙 (n)(`check-ui-thread.mjs`)과 실행 중 읽기 가드(vitest setup). 두 판정은 방향표 `TEST_ALLOWED` 하나(`ui-thread-rules.mjs`)를 쓴다 | 정적 규칙만으로는 실행 중 읽기 18파일(§8)을 못 잡는다 | 설계자 | ACTIVE | — |
| D-010 | src 밖 교차 시험은 `scripts/policy/`(저장소 규칙 스윕)·`scripts/e2e/`(실제 CLI·SDK 통합)에만 두고 `ALLOWED.n`에 파일·사유로 등록한다. 등록된 시험은 실행 중 읽기 가드에서 빠진다 | D-002 "지정 통합 영역"의 구현 · D-008의 src 한정 | 설계자 | ACTIVE | — |
| D-011 | 결함 검출 보존은 등록 변이 10(표면 5 × 생산·소비)과 처분 109 전부의 시험 제목 보존으로 잰다 | 0334 §1-B 분할표 완료 증거 "바꾼 시험마다 결함 심기"를 600초 원칙(`docs/handoff/AGENTS.md` 원칙 5) 안의 표본으로 좁힌다 | 설계자 | ACTIVE | — |
| D-012 | 시험·표본 자리는 0340 배치 Q 규칙(시험 이름 줄기 → 제품 모듈의 주체)을 따른다. 계약 표본은 `contract-<surface>.testfixture.ts` 평면 이름이다 | `app/scripts/execution-layout.test.mjs`가 강제(VP-11) | 설계자 | ACTIVE | — |
| D-013 | 실행 중 가드는 기존 unit 가드와 같은 3단이다 — 판정 `judgeSourceRead`(`ui-thread-rules.mjs`, 순수) · 설치기 `installSourceReadGuard`(`test-pools.mjs`, `installUnitGuard` 옆) · 배선(`vitest-setup.mjs`) | 판정을 import graph가 끊긴 순수 파일에 두면 UT로 잰다 | 설계자 | ACTIVE | — |

### 갱신 메모

- 이번 턴에서 새로 추가된 결정: D-005~D-013.
- 변경된 결정: 없음.
- 기존 ACTIVE 중 이번 턴에 언급되지 않았지만 유지되는 결정: D-001~D-004(0334 D9~D12).
- **`ACTIVE 결정 ↔ AC` 대조**: 충돌 0 — D-005 ↔ AC1·AC2 · D-006 ↔ §6 비범위 · D-007 ↔ AC5·AC6 · D-008 ↔ §6 비범위·AC3(src 한정) · D-010 ↔ AC3 · D-011 ↔ AC4·AC6 · D-012 ↔ AC10(VP-11).

## 4. 요구 비판적 검토

| 질문 | 판단 | 근거 |
|---|---|---|
| 요구가 증상이 아니라 원인을 겨냥하는가 | 타당 — 원인은 시험에 경계 규칙이 없는 것이다 | `check-ui-thread.mjs:189-192`가 `TEST_FILE`을 production 규칙에서 뺀다. 시험 109개만 고치면 같은 형태가 다시 들어온다 |
| 이미 기존 코드가 충족하는가 | 아니오 | 기준 커밋(0340 verify PASS)에 정적 값·mock 교차 95파일이 있는데 `check-ui-thread`가 rc=0이다(실측, §8) |
| 더 작은 해법이 있는가 | 정적 규칙만으로는 부족 | 실행 중 다른 주체 소스를 읽는 시험 18 중 12는 정적 판정에 걸리지 않는다 — 교차 참조 없음 11 · 형식 전용 1(§8 전수 실행 계측). ESLint 경계 규칙은 레이어만 본다 — "feature↔feature 교차 차단(주체 무관)"(`app/eslint.config.mjs:111`) |
| 선행 자료의 주장을 코드와 대조했는가 | 전제 정정 | 0334 §1-B "교차 import 60" → 재측정 109. 정의를 mock·동적 import·require·`new URL`·실행 중 읽기로 넓히고 0340 이동 뒤 경로로 셌다 |
| ACTIVE 결정·기존 채택 결정과 충돌하는가 | 충돌 0, 조정 1 | D-002 "합성은 지정 통합 영역에 소수" = `scripts/e2e/` 2(D-010). 0334 §1-B 완료 증거의 결함 심기는 D-011로 표본화한다 |

- 사용자에게 올릴 결정: 없음 — 범위·계약·스모크 3건은 이번 턴 질의로 확정했다(D-006~D-008).
- 코드 조사로 닫은 사실: 교차 109의 구성 · 계약 표면 20 · 등록 변이 10의 현재 검출 시험(§8).

## 5. 동작 / 사용자 흐름

```text
개발자·에이전트가 src/<주체>/ 아래 시험을 쓰거나 고친다
  → node scripts/check-ui-thread.mjs — 규칙 (n): 참조마다 TEST_ALLOWED[시험 주체] 판정
  → vitest run — 실행 중 읽기 가드: fs 읽기·목록마다 judgeSourceRead
  → 성공: 자기 주체·공용(node·shared)·src 밖만 참조하고 읽는다
  ↘ 실패: `[(n) <RULES.n.title>] src/agent/x.test.ts:12 — <대상 경로>` 로 CI 실패 · 그 시험(또는 파일)이 red — 실패 문구에 읽은 경로(app 기준 posix)
```

### 상태와 전이

| 시작 상태/이벤트 | 시스템 동작 | 사용자/소비자에게 보이는 결과 |
|---|---|---|
| 시험이 다른 주체 제품 파일을 값으로 import·`export … from`·`import =`·`import()`·`require()` | 규칙 (n)이 대상 주체를 `TEST_ALLOWED`와 대조 | `check-ui-thread` 실패 — 파일:줄 · 대상 경로 |
| 형식 전용 import(`import type`·`export type … from`) | 면제 | 통과 |
| `vi.mock`·`doMock`·`unmock`·`doUnmock`·`importActual`·`importMock`·`new URL(…, import.meta.url)` 리터럴이 다른 주체 | (n) 판정(`?query` 떼고, 디렉터리도 주체로) | 위반 — 파일:줄 |
| 지정자가 리터럴이 아니거나 경로가 풀리지 않음 | 판정 불가 = 위반(fail-closed) | 위반 — 파일:줄 |
| 시험 파일이 주체 밖 src 자리(`src/x.test.ts`)에 있음 | 파일 위반 | 위반 — 파일:0 |
| `scripts/policy/`·`scripts/e2e/` 시험 | 등록 표 `ALLOWED.n` 대조(없는 등록·빠진 등록·빈 사유 = 위반) | 등록되면 통과, 실행 중 읽기도 허용 |
| 시험이 실행 중 다른 주체 소스를 읽음(본문·훅·수집·afterAll, 오류를 삼켜도) | 가드가 읽기를 막고 기록, afterEach·afterAll이 배출 | 그 시험(본문 밖이면 파일)이 red — 문구에 app 기준 경로 |
| 생산 측 제품이 계약 출력을 바꿈 | 생산 측 계약 시험이 출력 ≠ 표본 | 생산 측 계약 시험 red(AC6) |
| 계약 표본을 고침 | 양쪽 시험이 같은 표본을 import | 생산·소비 시험이 함께 새 표본을 따른다 |

### 파생 UX / 엣지케이스

- loading / empty / error: 해당 없음(UI 없음). 위반 문구는 기존 `formatViolation` 형식(규칙 제목 · 요청하는 곳 · 경로 · 문서)을 따른다.
- cancel / retry / close / restart: 해당 없음.
- concurrency / multi-session: vitest 병렬(threads·forks) — 가드는 워커·프로세스마다 한 번 설치되고, 위반은 호출 시점의 시험에 귀속한다.
- 외부환경/오프라인/폐쇄망: 해당 없음. Windows 경로는 판정 전에 app 기준 posix로 맞춘다.

## 6. 범위 / 비범위

- **범위**: 규칙 (n) · 실행 중 읽기 가드 · 처분 109행(이동·분할·가짜·유지·삭제·정책·정책 분할·통합) · 계약 표본 20 · 정책·통합 시험의 수집·풀·타입 검사·시간 예산 포함 · 문서와 낡은 경로 정리 · 다른 handoff 게이트의 옛 경로(0331·0333·0334·0339·0340 — 이 설계 커밋에서 고친다).
- **비범위**: 주체 안 소스 판독 시험(0334 §1-B 측정 54 중 이번 처분 밖의 것) · 회차 이름 14 · `vi.mock` 3회 이상 165파일(둘 다 0334 측정, 0340 이동 전) · N3 · 채널 소유 표 ↔ 실제 등록 대조(D-006 → 후속 후보 행) · `smoke-hosts`·`smoke-preload`(D-008) · 제품 동작 변경(0).

| 미룬 항목 | 나중에 하면 더 비싼가 | 처리 |
|---|---|---|
| 주체 안 소스 판독·회차 이름·mock 사슬·N3 | 아니오 — 규칙 (n)과 독립 | 후속 후보 행(INDEX) |
| 채널 소유 표 ↔ 실제 등록 대조(0334 §1-B 유지 장치 행) | 아니오 — `scripts/policy/channel-registration.test.ts`가 지금의 소스 판독을 유지 | 후속 후보 행 |
| 계약 표면 15개의 결함 심기 | 아니오 — 표본·계약 시험은 이번에 생긴다 | D-011 선언 경계 |

## 7. Requirements / Acceptance — `R ↔ AT`

| R | AT / AC | 동작 기준 (Given / When / Then) | 보호 시험 원본 → 사본 | 프로덕션 도달 경로 |
|---|---|---|---|---|
| R-01 | IT-01·IT-02·AT-01 / AC1 | Given `app/src`의 `TEST_FILE` 소스. When `node scripts/check-ui-thread.mjs`. Then 참조(§5 형태표)가 `TEST_ALLOWED[시험 주체]` 안이면 통과하고, 밖·비리터럴·미해석·주체 밖 시험 자리는 (n) 위반 `{rule:'n', file, line, detail}`이다. 실제 트리는 위반 0이다 | `tests/test-boundary.test.mjs` → `app/scripts/test-boundary.test.mjs` · `tests/test-boundary-wiring.test.mjs` → `app/scripts/test-boundary-wiring.test.mjs` · AT-01 | CI `ci.yml` 경계 가드 단계 → `check()` → `checkTestBoundary` |
| R-01 | ST-01 / AC2 | Given 실제 vitest 설정. When 시험이 fs 읽기·목록 API로 다른 주체 소스를 읽는다(본문 동기·비동기·수집·beforeAll·afterAll, 삼켜도). Then 그 시험(본문 밖이면 파일)이 red이고 문구에 app 기준 posix 경로가 있다. 허용 주체·src 밖·`src` 목록은 통과하고, unit·io 두 풀 모두 같다 | `tests/test-boundary-runtime.test.mjs` → `app/scripts/test-boundary-runtime.test.mjs` | `vitest.config.ts` setupFiles → `vitest-setup.mjs` → `installSourceReadGuard` |
| R-01 | IT-01·IT-02·ST-01·AT-01 / AC3 | Given src 밖 교차 시험. Then `scripts/policy/`·`scripts/e2e/`에만 있고 `ALLOWED.n` 등록(파일·비어 있지 않은 사유) = 실제 파일 집합 = 처분표의 정책·통합 대상이다. 없는 등록·빠진 등록·빈 사유는 (n) 위반이고, 등록 시험은 실행 중 읽기가 허용된다 | IT-01 · IT-02 · ST-01 · AT-01 | `check()` → `allowed.n` · 가드의 `judgeSourceRead` |
| R-01 | AT-01 / AC4 | Given 처분표 109행([`evidence/disposition.tsv`](evidence/disposition.tsv)). Then 대상이 모두 있고 옮긴·지운 원본은 없고, `git show <base>:app/<원본>`의 시험 제목(`it`·`test` 첫 인자)이 대상 파일들에 모두 남는다 | `tests/test-isolation.acceptance.test.mjs`(사본 = 원본) | 처분 대상 시험 → vitest 수집 |
| R-01 | AT-01 / AC5 | Given 계약 표면 20([`evidence/contracts.tsv`](evidence/contracts.tsv)). Then 표면마다 `src/node/shared/`(노드끼리) 또는 `src/shared/`(창 포함)에 `contract-<surface>.testfixture.ts` 하나가 import 없이 있고, 계약 양쪽 주체마다 그 표본을 import 하는 시험이 하나 이상 있다 | AT-01 | 계약 시험 → 표본 |
| R-01 | gate 등록 변이 / AC6 | Given 등록 변이 M1~M10(표면 5 × 생산·소비, §10). When 하나씩 심는다. Then 그 쪽의 지정 계약 시험이 red다 | `gate.json mutants` — oracle은 지정 계약 시험 10 | 제품 생산·소비 자리 → 계약 시험 |
| R-01 | AT-01·ST-01 / AC7 | Then 처분 대상의 `.test.ts`가 vitest에 수집되고 `scripts/e2e/` 시험은 io 풀이다. `tsconfig.test.json`이 `scripts/` 대상을 포함하고, 시간 예산 가드가 `scripts/policy/` 시험을 검사한다 | AT-01 · ST-01(정책 탐침 수집) | `test-pools.mjs` · `tsconfig.test.json` · `check-test-budgets.mjs` |
| R-01 | AT-01 / AC8 | Then 옮긴·지운 경로(src 기준·주체 기준 두 표기)가 app 텍스트·`.github`·현재 문서(`docs/` 중 handoff·archive·decisions·etc·spec 제외)·`AGENTS.md`에 없고, 모든 handoff `gate.json`의 보호 시험 대상·pair 시험이 옛 경로가 아니며, 옮긴 사본은 원본과 같다 | AT-01 | 문서·등록 표·다른 handoff 게이트 |
| R-01 | IT-02·AT-01 / AC9 | Then 실행 모델 경로 표(`docs/arch/execution-model.md`)가 규칙 (n) 행을 적고, `check()`의 문서 대조가 통과한다 | IT-02 · AT-01(`check-ui-thread` 통과) | `documentedRuleIds` |
| R-01 | VP-05·VP-11·VP-12 / AC10 | Then 0324·0340 경계 가드 시험, 0298 풀 시험, 경계·시간 예산·문서 인벤토리·제품 이름 가드가 통과한다 | 회귀 pair(기존 시험) | `ci.yml` 가드 단계 |

### AC 검증 주의사항

- 기존 시험 재사용: 회귀 pair의 명령은 이 PC에서 실제 실행했다(§19 측정).
- 보호 시험 실패 확인: 사본 위치에 복사 → 실행 → 실패 → 사본 삭제. AT-01 11/12 실패(통과 1 = 처분표 형식), ST-01 11/12 실패(통과 1 = 허용 읽기), IT-01 `TEST_ALLOWED` export 없음, IT-02 3/3 실패. ST-01 정리 뒤 탐침 디렉터리·`scripts/policy/`가 남지 않았다(`git status` 무변경).
- 사람 실기 항목: 없음.
- 총량 기준: 처분 109 = move 12 + split 28 + fake 49 + keep 2 + delete 3 + policy 11 + policy-split 2 + e2e 2. 음성 기준(실제 트리 위반 0)은 IT-01의 양성 판정표(정확한 위반 집합)와 짝이다.

## 7-A. V / Trace Matrix

- V mode 판정: Baseline V — 새 강제 장치와 새 계약 시험이 생기고, 상속할 노드가 없다.
- 기준 V 상속 근거: 없음.
- `SUPERSEDED`로 분해한 pair의 AC·시험 이관: 해당 없음.

### Node registry

| Node | 레벨 | 계약 / 본문 절 | provenance | 기준선 출처 / 대체 node |
|---|---|---|---|---|
| R-01 | R | §7 AC1~AC10 — 시험의 실행 주체 독립 | NEW | — |
| SD-01 | SD | §5 상태표 · §13 — 실행 중 읽기 가드 수명주기(설치·귀속·차단·배출) | NEW | — |
| AR-01 | AR | §9·§10 — 규칙 (n) 배선(경계 가드 실행 · 경로 표 문서 · 등록 표 ↔ 트리) | NEW | — |
| MD-01 | MD | §10 C1·C2 — 방향표·참조 수집·판정 | NEW | — |
| MD-02 | MD | §10 C3·C4 — 가드 설치기·수집 루트 | NEW | — |
| MD-03 | MD | §10 M1~M10 — 표면별 생산·소비 계약 시험 | NEW | — |
| AR-02 | AR | 0324·0340 프로세스 경계 가드(규칙 (a)~(m) · 배치 Q 규칙) | INHERITED | `6c2c5da7` |
| AR-03 | AR | 저장소 위생 가드(경계 실행 · 시간 예산 · 문서 인벤토리 · 제품 이름) | INHERITED | `6c2c5da7` |
| MD-04 | MD | 옮긴·분할·가짜로 바꾼 시험이 덮는 제품 모듈 동작 | INHERITED | `6c2c5da7` |

### Pair registry

| Pair | left ↔ right | requiredness | production path `start → edges → end` | 시험 (보호 원본 / UT) | 핵심 자리(§10) | 작업 |
|---|---|---|---|---|---|---|
| VP-01 | R-01 ↔ AT-01 | REQUIRED | 처분 대상 → 계약 표본 → `check-ui-thread` · vitest 수집 · tsc · 시간 예산 → 문서·게이트 | `tests/test-isolation.acceptance.test.mjs` | — | T6 |
| VP-02 | SD-01 ↔ ST-01 | REQUIRED | `vitest.config.ts` → `vitest-setup.mjs` → `installSourceReadGuard` → fs 호출 → 배출 훅 | `tests/test-boundary-runtime.test.mjs` | C3·C4 | T2 |
| VP-03 | AR-01 ↔ IT-01·IT-02 | REQUIRED | `check()` → `checkTestBoundary` → `TEST_ALLOWED` → violations·findings.n · 경로 표 | `tests/test-boundary.test.mjs` · `tests/test-boundary-wiring.test.mjs` | C1·C2 | T1 |
| VP-04 | MD-01 ↔ UT-01 | REQUIRED | 참조 수집 → 지정자 해석 → 주체 판정 | 구현자 `scripts/test-boundary-rules.test.mjs` — §10 규칙 칸 분기마다 입력 | C1·C2 | T1 |
| VP-05 | MD-02 ↔ UT-02 | REQUIRED + REGRESSION(0298) | 설치기 → 감싼 fs → 기록·차단 → 배출 · 수집 루트 | 구현자 `scripts/test-pools.test.mjs` 추가 케이스 | C3·C4 | T2 |
| VP-06 | MD-03 ↔ UT-03 | REQUIRED | 제품 생산 자리 → 출력 = 표본 / 표본 → 제품 소비 자리 | 구현자 `*.contract.test.ts` 전부 | M1~M10 | T3 |
| VP-07 | MD-04 ↔ 기존 시험 | REGRESSION | 계약 표면 행의 대상 시험(T3) | 처분 대상 68 + 지정 계약 시험 6 = 74파일 | — | T3 |
| VP-08 | MD-04 ↔ 기존 시험 | REGRESSION | 계약 표면 없는 노드 쪽 행(T4) | 처분 대상 25파일 | — | T4 |
| VP-09 | MD-04 ↔ 기존 시험 | REGRESSION | 창 계약·renderer·shared 행(T5) | 처분 대상 23 + 지정 계약 시험 4 = 27파일 | — | T5 |
| VP-10 | MD-04 ↔ 기존 시험 | REGRESSION | 정책·통합·유지 행(T6) | 처분 대상 17파일 | — | T6 |
| VP-11 | AR-02 ↔ 기존 시험 | REGRESSION | `check-ui-thread`·배치 Q 규칙·0340 판정 | `check-ui-thread.test.mjs` · `execution-*.test.mjs` 5 | — | T1 |
| VP-12 | AR-03 ↔ 가드 실행 | REGRESSION | CI 가드 단계 | `check-ui-thread` · `check-test-budgets` · `check-doc-inventory --check` · `check-product-naming` | — | T6 |

VP-07~VP-10은 처분 대상 시험 136 중 claude-input CLI 통합(0333 보호 시험, 0333 게이트 몫)과 `scripts/e2e/` 2(실제 CLI·SDK 필요)를 뺀 133과 지정 계약 시험 10(처분표 밖 신규 파일)을 나눠 든다 — 겹침 0. pair의 시험·핵심 자리·작업은 [`gate.json`](gate.json)과 같다(§19).

---

# Part II — Technical Design

## 8. Research — 현재 코드와 계약

| 발견 / 제약 | 근거 |
|---|---|
| 경계 가드의 production 파일 목록이 시험을 뺀다 — 시험의 교차 주체 참조는 어떤 규칙에도 걸리지 않는다 | `app/scripts/check-ui-thread.mjs:189-192` |
| 시험 소스 이름 정본은 `TEST_FILE`(`.test`·`.testfixture`·`.testlib`·`.testHarness`) | `app/scripts/ui-thread-rules.mjs:311` |
| `check()`는 규칙 id ↔ 경로 표 문서 id를 양방향 대조한다 — `RULES.n`을 더하면 문서 행도 있어야 한다 | `check-ui-thread.mjs:445-457` · `documentedRuleIds` `:511` |
| 규칙 항목은 `title`·`ask`·`route`를 갖고 `formatViolation`이 쓴다 | `ui-thread-rules.mjs:12-84` · `check-ui-thread.mjs:531` |
| vitest 수집은 `src/**/*.test.ts` 하나, 풀 분류는 `src`만 걷는다 | `app/scripts/test-pools.mjs:22,70,116` |
| 모든 프로젝트의 setup은 `base.setupFiles`를 펼친다 — 여기 설치하면 unit·io 둘 다 걸린다 | `app/vitest.config.ts:27` · `test-pools.mjs:119,130` |
| unit 가드 = 설치기·배출 함수(`test-pools.mjs`) + 얇은 setup(`vitest-unit-guard.mjs`) | `test-pools.mjs:153-198` · `scripts/vitest-unit-guard.mjs` |
| 시간 예산 가드 루트 `src`, 시험 이름 `.test.ts` | `app/scripts/check-test-budgets.mjs:65,766,800` |
| 타입 검사 시험 범위 `src/{main,agent,data,node,preload,shared}/**` | `app/tsconfig.test.json:6-11` |
| `FORCED_IO`가 옛 경로 `src/node/app/claude-input.cli.integration.test.ts`를 적는다 | `test-pools.mjs:29` · `scripts/test-pools.test.mjs:433` |
| `DataPort` 계약 형은 에이전트 쪽 | `app/src/agent/app/context.ts:25` |
| 등록 변이 10은 지금 교차 합성 시험이 잡는다(아래 표) — 재작성 뒤에는 지정 계약 시험이 잡아야 한다 | 기준 트리에서 `gate.json mutants`를 하나씩 심고 처분 대상 시험을 돌린 red 목록(변이마다 0.9~3.0초) |

### 전수 조사

| 대상 | 검색/방법 | N | 의미 |
|---|---|---:|---|
| `app/src` 시험 소스 | (app에서) `git ls-files src \| grep -E "\.(test\|testfixture\|testlib\|testHarness)\.[cm]?[jt]sx?$"` | 1,269 | 시험 파일 1,222 + 지원 47 |
| 정적 교차 참조 파일 | TS AST로 import·export-from·`import=`·`import()`·`require`·`vi.mock` 류 수집 → 대상 주체 ∉ `TEST_ALLOWED` | 95 | 값·mock 참조 — 형식 전용은 면제 |
| 실행 중 교차 읽기 파일 | 전 시험 1,222파일 실행(195초) · fs 호출 계측 setup — 다른 주체 src 경로 읽기·목록 | 18 | 18 모두 처분표 행 · 귀속 못 한 호출 0 |
| 처분 대상 | 정적 값·mock 95 + 실행 중 읽기만 11 + 형식 import·실행 중 읽기 1 + src 밖(`scripts/`)만 참조 2 | 109 | 실행 중 18 중 6은 정적과 겹친다. src 밖만 참조하는 2는 유지(`keep`) |
| 처분 종류 | `evidence/disposition.tsv` 2열 | 8 | move 12 · split 28 · fake 49 · keep 2 · delete 3 · policy 11 · policy-split 2 · e2e 2 |
| 옮기거나 지우는 원본 | 대상에 원본이 없는 행 | 43 | move 12 · split 11 · fake 4 · delete 3 · policy 11 · e2e 2. 제자리 66 = fake 45 · split 17 · policy-split 2 · keep 2 |
| 계약 표면 | `evidence/contracts.tsv` | 20 | 노드끼리 12(`src/node/shared/`) · 창 포함 8(`src/shared/`) |
| 옛 경로를 적는 파일 | 옮기는 원본 43의 src 기준 표기 `git grep -l -F`(`docs/handoff`·`docs/archive`·`chats`·`project` 제외) | 10 | `app/AGENTS.md` · `app/src/AGENTS.md` · `app/src/agent/AGENTS.md` · `app/src/main/AGENTS.md` · `test-pools.mjs` · `test-pools.test.mjs` · `io-git-guard.test.ts` · `test-environment.hostile.test.ts` · `docs/guides/closed-network-extensions.md` · `io-git-guard.probe.testfixture.ts`(옮기는 파일 자신의 경로 문자열 `:15,60`) |
| 다른 handoff 게이트의 옛 경로 | 모든 `gate.json` 본문 ∩ 옮기는 원본 43(기준 트리) | 26 | 보호 시험 대상 2 · pair 시험 21 · 등록 변이 oracle 3 — 이 설계 커밋에서 대상으로 고쳤다(분할은 대상 전부, 남은 참조 0, 선례 0340 `dcbcb01`). 다른 handoff 보호 사본의 내용을 바꾸는 처분 행 0 |

등록 변이의 현재 검출 시험(기준 트리, 모두 red):

| 변이 | 지금 잡는 시험 | 재작성 뒤 지정 oracle |
|---|---|---|
| M1 | `persistence-receiver.test` · `turn-failure.integration` | `src/agent/app/agent-host/persistence-sender.contract.test.ts` |
| M2 | `persistence-receiver.test` · `message-identity.integration` | `src/data/app/data-host/persistence-receiver.contract.test.ts` |
| M3 · M4 | `native-session.test`(에이전트가 데이터 피어 연산 복제를 import) | `src/data/app/data-host/data-ops.contract.test.ts` · `src/agent/app/chat-turn/native-session.contract.test.ts` |
| M5 | `tracker.test`(데이터 시험이 에이전트 `map`을 import) | `src/agent/adapters/claude/map.usage.contract.test.ts` |
| M6 | `context-usage.test` · `tracker.test` | `src/data/features/usage/tracker.contract.test.ts` |
| M7 · M8 | `generalTab.autoUpdate.test`(renderer 시험이 `node/shared/protocol` import) | `src/node/shared/protocol.settings.contract.test.ts` · `src/renderer/src/features/settings/components/generalTab.contract.test.ts` |
| M9 | `background.integration` · `CanonicalBackgroundContent.spark` · `backgroundStore.panel` | `src/agent/adapters/claude/background.contract.test.ts` |
| M10 | `backgroundStore.panel` | `src/renderer/src/features/chat/store/backgroundStore.contract.test.ts` |

### 수치 / 전칭 표현 검산

- 재측정 수치: 시험 소스 1,269 · 교차 109 · 원본 이동·삭제 43 · 표면 20 · 등록 변이 10(앵커마다 파일 안 1회).
- 내역 합 = 총계: 12+28+49+2+3+11+2+2 = 109 · 작업 배정 T3 54 + T4 19 + T5 19 + T6 17 = 109 · 표면 12+8 = 20.
- "모두 처분표" 반례 검색: 전수 실행 계측의 교차 읽기 시험 18 − 처분표 원본 = ∅.
- 문서 앵커 확인: 위 표의 `파일:줄`은 기준 트리 `6c2c5da7`에서 열어 확인했다. 처분 대상 · 지정 oracle 10 · 계약 표본 20 · `context.testfixture.ts`를 배치 Q 규칙(`execution-layout.test.mjs`와 같은 줄기 해석)으로 시뮬레이션해 어긋남 0이다.

## 9. Architecture / Data & Control Flow — AS-IS → TO-BE

### AS-IS — 현재 구조와 문제 발생 경로

- 관련 V node: `SD-01`, `AR-01`.
- 현재 책임 소유자: 경계 가드(`check-ui-thread.mjs` + `ui-thread-rules.mjs`)는 production 파일만, vitest 가드(`vitest-unit-guard`·`vitest-io-guard`)는 자식 프로세스·SQLite·git만 본다. 시험의 교차 주체 참조·읽기를 보는 주체가 없다.
- 현재 흐름: 시험 → 다른 주체 제품 import/mock 또는 fs로 다른 주체 소스 판독 → 통과. 에이전트↔데이터 합성(`message-identity`·`response-boundary`·`turn-failure`·`background` 통합 시험), 데이터 피어 연산 복제(`src/data/app/data-host/data-port.testfixture.ts`)를 쓰는 에이전트 시험, renderer 시험의 `node/shared/protocol` import가 대표다.
- 수집·풀·예산·타입 루트는 `src` 하나다(§8).
- 문제의 직접 원인: 경계 규칙이 시험을 판정 대상에서 뺀다(`check-ui-thread.mjs:189-192`).

```text
src/<주체>/x.test.ts
  → import '../<다른 주체>/…' · vi.mock('../<다른 주체>/…') · readFileSync('src/<다른 주체>/…')
  → (판정 없음)
  → vitest green · check-ui-thread green
```

### TO-BE — 변경 후 목표 구조와 동작 경로

- 관련 V node: `SD-01`, `AR-01`, `MD-01`~`MD-03`.
- 변경 후 책임 소유자: 방향표 `TEST_ALLOWED`·`judgeSourceRead`·`RULES.n`·`ALLOWED.n`은 `ui-thread-rules.mjs`, 정적 수집·판정 `checkTestBoundary`는 `check-ui-thread.mjs`, 실행 중 설치기 `installSourceReadGuard`는 `test-pools.mjs`, 배선은 `vitest-setup.mjs`.
- 변경 후 흐름: `check()` 첫머리 → `checkTestBoundary({ root, registry: allowed.n })` → violations·findings.n. vitest 워커마다 setup → 가드 설치 → fs 호출마다 판정 → 위반 시 throw + 기록 → afterEach·afterAll 배출.
- 계약: 주체 쌍마다 표본 → 생산 측 계약 시험(제품 출력 = 표본) · 소비 측 계약 시험(표본 → 제품 결과). 에이전트 쪽 가짜 `DataPort`(`src/agent/app/context.testfixture.ts`)가 데이터 피어 연산 복제를 대신한다.
- 유지: 규칙 (a)~(m) · ESLint 레이어 · unit·io 가드 · 스모크(D-008). 제거: 데이터 피어 연산 복제 등 교차 지원 파일 3(처분 delete).

```text
src/<주체>/x.test.ts
  → 자기 주체 · src/node · src/shared(계약 표본) · src 밖만 참조·읽기
  → check-ui-thread (n) · vitest 읽기 가드
  → 교차는 scripts/policy · scripts/e2e 등록 시험에서만
```

### AS-IS → TO-BE Delta

| 비교 축 | AS-IS | TO-BE | 변경 이유 | V / 구현·검증 연결 |
|---|---|---|---|---|
| 책임/소유권 | 시험 경계 판정 주체 없음 | 정적 (n) + 실행 중 가드, 방향표 하나 | D-005·D-009 | AR-01·SD-01 / VP-03·VP-02 |
| data/control flow | 시험이 다른 주체 코드를 직접 실행·판독 | 계약 표본을 양쪽 시험이 공유 | D-007 | MD-03 / VP-06 · M1~M10 |
| state/contract | 수집·풀·예산·타입 루트 `src` | `src` + `scripts/policy` + `scripts/e2e`(e2e = io) | D-010 · AC7 | MD-02 / VP-05 · AT-01 |
| error/lifecycle | 교차 읽기 성공 | 읽기 차단 + 기록 + 훅 배출(삼켜도 red) | AC2 | SD-01 / ST-01 |
| test seam/관측점 | 합성 시험이 결함을 잡음 | 지정 계약 시험이 결함을 잡음(등록 변이) | D-011 | MD-03 / `gate.json mutants` |

### 핵심 책임 분리

| 모듈/레이어 | 책임 | 입력/출력 | 누가 import/호출 |
|---|---|---|---|
| `ui-thread-rules.mjs` | `TEST_ALLOWED` · `subjectOf` · `judgeSourceRead(testFile, target)` · `RULES.n` · `ALLOWED.n` (import 없음) | app 기준 posix 경로 → 위반 문구 \| `null` | `check-ui-thread.mjs` · `test-pools.mjs` · `vitest-setup.mjs` · 시험 |
| `check-ui-thread.mjs` | `checkTestBoundary({ root, registry })` — 시험 파일 열거 · 참조 수집 · 해석 · 판정 · 등록 표 대조. `check()` 배선 | 트리 → `{ violations, findings }` | CLI · `check()` · IT-01·IT-02 |
| `test-pools.mjs` | `installSourceReadGuard({ fs, sync, testFile, judge, appDir })` · 배출 · 수집 루트 `TEST_INCLUDE` · 풀 분류 | fs 모듈 → 상태(`violations`) | `vitest-setup.mjs` · `vitest.config.ts` · UT |
| `vitest-setup.mjs` | 설치 · 귀속 함수(`expect.getState().testPath ?? globalThis.__vitest_worker__?.filepath`) · afterEach·afterAll 배출 | — | vitest(모든 프로젝트) |
| `contract-<surface>.testfixture.ts` | 계약 표본(순수 데이터) | — | 양쪽 주체의 계약 시험 |

## 10. 계약 / 타입 / 강제 지점

| V node / pair | 계약/필드 | SSOT | 누가 | 언제 강제 — 자리 목록 | 자리 검색 명령 · 제외 줄(사유) | 핵심 | 규칙 칸 → UT 입력 칸 | 실패 의미 |
|---|---|---|---|---|---|---|---|---|
| MD-01 / VP-03·VP-04 | 시험 주체 → 참조 가능 주체 | `TEST_ALLOWED`(`ui-thread-rules.mjs`, 신규) | 정적 (n) · 실행 중 가드 | 신규 줄 — C1 범위(`TEST_FILE` `:311` 뒤) · C2 범위(`check()` `:171` 앞 + 첫머리 배선) | B: `rg -n 'TEST_ALLOWED\|judgeSourceRead\|checkTestBoundary\|installSourceReadGuard' app/scripts app/vitest.config.ts -g '!*.test.*'` → 0줄(신규) | `C1` · `C2` — cite·oracle은 `gate.json` | 아래 규칙 칸 표 | 교차 시험이 통과하거나 정상 시험이 막힌다 |
| MD-02 / VP-02·VP-05 · AR-01 | 시험이 사는 자리 · 설치 범위 | `TEST_FILE` · `TEST_INCLUDE` · base `setupFiles` | vitest · 시간 예산 · tsc · 경계 가드 | 18줄: `check-ui-thread.mjs:192` · `ui-thread-rules.mjs:311` · `tsconfig.test.json:6-11` · `vitest.config.ts:27` · `test-pools.mjs:22,70,116,119,130` · `check-test-budgets.mjs:65,766,771,800` | A: `rg -n "TEST_INCLUDE\|TEST_ROOT\|TEST_FILE\|'src'\|setupFiles\|\"src/" app/scripts/test-pools.mjs app/scripts/check-test-budgets.mjs app/scripts/check-ui-thread.mjs app/scripts/ui-thread-rules.mjs app/tsconfig.test.json app/vitest.config.ts` → 검색 26줄 · 운반 후보 25 · 목록 18 · 제외 7: `tsconfig.test.json:4`(형식 선언 파일 목록) · `check-test-budgets.mjs:813,817,824,829,846,849`(오류 문구의 경로 접두사) | `C3`(`vitest-setup.mjs`) · `C4`(`test-pools.mjs`) / 나머지 비핵심(AT-01이 행동으로 잰다) | 설치·귀속·배출 분기 · 루트 3종 | 정책·통합 시험이 수집·예산·타입 검사에서 빠지거나 io 풀에 가드가 없다 |
| MD-03 / VP-06 · persistence | 턴 시작 필드 · 영속 이벤트 | `contract-persistence` | 송신 · 수신 계약 시험 | `persistence-sender.ts:137` · `persistence-receiver.ts:96,147,176` | C-1: `rg -n 'TURN_BEGIN_FIELDS\|persistEvent' app/src/agent/app/agent-host/persistence-sender.ts app/src/data/app/data-host/persistence-receiver.ts` → 검색 5줄 · 운반 후보 4 · 목록 4 · 제외 0(`persistence-sender.ts:30`은 import) | `M1`(`:137`) · `M2`(`:176`) | 표본 프레임 전 종류 | 저장 스트림 계약 drift |
| MD-03 / VP-06 · data-port | 피어 연산 응답 `cursor` | `contract-data-port` | 데이터 생산 · 에이전트 소비 | `data-ops.ts:112` · `native-session.ts:50` | C-2: `rg -n 'cursor' app/src/data/app/data-host/data-ops.ts app/src/agent/app/chat-turn/native-session.ts` → 검색 3줄 · 운반 후보 2 · 목록 2 · 제외 0(`data-ops.ts:90`은 형식) | `M3`(`data-ops.ts:112`) · `M4`(`native-session.ts:50`) | cursor 있음·없음 | 이어 읽기 위치 유실 |
| MD-03 / VP-06 · usage | 턴 사용량 스냅샷 | `contract-usage` | 어댑터 생산 · 추적기 소비 | 15줄: `map.ts:243,465,495,557,754,755,898,914,963` · `tracker.ts:57,61,73,75,85,87` | C-3: `rg -n 'turnUsage\|inputTokens' app/src/agent/adapters/claude/map.ts app/src/data/features/usage/tracker.ts` → 검색 27줄 · 운반 후보 24 · 목록 15 · 제외 9: `map.ts:786,787,794,850`(컨텍스트 원격표시 — 다른 이벤트) · `tracker.ts:308,319,330,340`(조회 응답) · `tracker.ts:356`(컨텍스트 적재 판정) | `M5`(`map.ts:495`) · `M6`(`tracker.ts:61`) | 점수 > 0 · 0 · 모델별 있음·없음 | 사용량 기록 누락 |
| MD-03 / VP-06 · settings | `autoUpdate` 기본값·표시 | `contract-settings` | 노드 스키마 생산 · 창 소비 | `protocol.ts:852,898` · `GeneralTab.tsx:80,276,277` | C-4: `rg -n 'autoUpdate\|AUTO_UPDATE' app/src/node/shared/protocol.ts app/src/renderer/src/features/settings/components/GeneralTab.tsx` → 검색 10줄 · 운반 후보 8 · 목록 5 · 제외 3: `GeneralTab.tsx:270,271,278`(문구 키) | `M7`(`protocol.ts:852`) · `M8`(`GeneralTab.tsx:276`) | 미지정·true·false·잘못된 값 | 자동 업데이트 기본값 뒤집힘 |
| MD-03 / VP-06 · background-events | 백그라운드 작업 상태 | `contract-background-events` | 어댑터 생산 · 창 저장소 소비 | 14줄: `background.ts:191,212,343,350,352,354,356,359,372,397,401,403` · `backgroundStore.ts:125,163` | C-5: `rg -n 'status\|applyBackgroundEvent' app/src/agent/adapters/claude/background.ts app/src/renderer/src/features/chat/store/backgroundStore.ts` → 검색 16줄 · 운반 후보 15 · 목록 14 · 제외 1: `backgroundStore.ts:97`(옛 형식 작업 닫힘 표시 — 패널 상태) | `M9`(`background.ts:191`) · `M10`(`backgroundStore.ts:125`) | started·progress·completed·task | 진행 표시 상실 |

- 자리 목록은 검색 출력과 차집합 0이다 — 6건 모두 `site_census.mjs` "정상 — 미분류 0"(B는 "검색 0줄(예상 자리 없음)"). 등록 변이의 앵커·oracle·사유는 `gate.json mutants`가 정본이다.
- C1~C4 범위는 설계 시점 파일 길이다(`term_mutants.mjs`가 파일 끝을 넘는 범위를 거부한다). **새 판정·설치 줄은 범위 안에 둔다**: `ui-thread-rules.mjs`는 `TEST_FILE`(`:311`) 바로 뒤, `check-ui-thread.mjs`는 `resolveSpecifier` 뒤·`check()`(`:171`) 앞 + `check()` 첫머리 배선, `test-pools.mjs`는 `drainGuardViolations`(`:193`) 바로 뒤, `vitest-setup.mjs`는 기존 `afterAll`(`:38`) 앞뒤(`beforeEach` `:51` 앞). 데이터 행(`ALLOWED.n`)은 범위 밖이어도 항이 없다.

**규칙 칸 → UT 입력 칸 (MD-01 · VP-04)** — 분기마다 입력을 둔다. IT-01의 판정표가 같은 칸의 보호 시험이다.

| 규칙 칸 | 결과 | UT 입력(최소) |
|---|---|---|
| 대상이 `src/<주체>/…`이고 주체 ∈ `TEST_ALLOWED[시험 주체]` | 허용 | 주체 7 × 허용 대상 1씩 |
| 주체 ∉ 허용 | 위반(대상 경로를 문구에) | 주체 7 × 금지 대상 1씩 |
| 대상이 `src/` 아래 주체가 아닌 영역(`src/agentic/…`) | 위반 | 1 |
| 대상이 `src` 자체·그 조상 | 정적: 판정 안 함 · 실행 중: 허용 | `src` · `..` |
| 대상이 src 밖(`scripts/`·`../docs`·패키지·`node:`) | 허용 | 각 1 |
| 형식 전용 import·export-from | 면제 | 각 1 |
| `?raw` 등 query | query 떼고 판정 | 1 |
| 디렉터리 대상(`new URL('../data/dir', …)`) | 디렉터리의 주체로 판정 | 1 |
| 리터럴 아닌 지정자 | 위반 | `import(name)` · `vi.mock(name)` |
| 풀리지 않는 경로 | 위반 | 1 |
| 시험 파일 주체 없음(`src/x.test.ts`) | 파일 위반(줄 0) | 1 |
| `scripts/policy`·`scripts/e2e` 시험 — 등록됨·미등록·없는 파일 등록·빈 사유 | 통과 · 위반(줄 0) × 3 | 4 |
| `scripts/` 그 밖의 시험 | 판정 안 함 | 1 |

**규칙 칸 → UT 입력 칸 (MD-02 · VP-05)**

| 규칙 칸 | 결과 | UT 입력(최소) |
|---|---|---|
| 감싼 API(`readFileSync`·`readFile`·`promises.readFile`·`readdirSync`·`readdir`·`promises.readdir`)에 교차 경로 | throw + 기록 | API 6 × 1 |
| 경로 형태 string·Buffer·URL · 파일 기술자(number) | 앞 셋 판정 · 기술자 판정 안 함 | 4 |
| 귀속 시험 없음(`testFile()`이 `undefined`) | 판정 안 함 | 1 |
| 정책·통합 시험의 읽기 | 허용 | 1 |
| 두 번 설치 | 한 번만 감싼다(심볼 표지) | 1 |
| 배출 — 위반 있음·없음 | 오류(경로 포함) · `null` | 2 |
| 수집 루트 · 풀 — `scripts/e2e/` 시험 | 수집 · io | 1 |

- **선언 경계**: 실행 중 가드는 감싼 읽기·목록 API의 경로 인자만 본다 — 파일 기술자·`fs.open`/`read`·스트림·자식 프로세스 읽기와 `existsSync`·`statSync` 같은 메타데이터 호출은 판정하지 않는다(구현자가 `opendir`·`createReadStream`을 더할 수 있다). 정적 (n)은 `vi`를 다른 이름으로 받은 호출(`import { vi as v }`)을 보지 않는다. 계약 결함 심기는 표면 5(D-011)에만 있다.
- **열린 입력 집합**: 정적 (n)은 fail-closed다 — 식 노드 종류는 `import` 선언 · `export … from` · `import =` · `import()` · `require()` · `new URL(<리터럴>, import.meta.url)` · `vi.{mock,doMock,unmock,doUnmock,importActual,importMock}(<리터럴>)`이고, 이 호출의 비리터럴 지정자와 미해석 경로는 위반이다.
- 같은 규칙의 SSOT: 방향표는 `TEST_ALLOWED` 하나이고 production 방향과 같다(IT-01 첫 시험). 정적 판정과 `judgeSourceRead`가 같은 표를 읽는다.
- 선택적 필드: `ALLOWED.n.{policy,e2e}[].reason`은 필수(빈 문자열 = 위반).
- 시간·부하 시험: 해당 없음 — ST-01은 실제 vitest 결과 JSON을 읽고 시간에 기대지 않는다.

## 11. 구현 설계

| 변경/신규 파일 | 책임 | 변경 내용 | 테스트 seam |
|---|---|---|---|
| `app/scripts/ui-thread-rules.mjs` | 방향표·판정·등록 | `RULES.n`(`title` · `ask` · `route`) · `TEST_ALLOWED` · `judgeSourceRead` · `ALLOWED.n = { policy: [{file, reason}], e2e: [...] }`(처분표 정책·통합 대상과 같은 집합) | 순수 — IT-01 · UT-01 |
| `app/scripts/check-ui-thread.mjs` | 정적 (n) | `checkTestBoundary({ root, registry })` — `src` 아래 `TEST_FILE` 전부 + `scripts/policy`·`scripts/e2e` 시험 · `collectImports` 재사용 + `vi.*` 리터럴 수집 · 해석(`?query` 제거·확장자·디렉터리 index) · 등록 대조. `check()` 첫머리에서 호출해 `violations`·`findings.n`에 합친다 | 임시 트리 — IT-01 · 실제 트리 — IT-02 |
| `app/scripts/test-boundary-rules.test.mjs`(신규) | UT-01 | §10 MD-01 규칙 칸 분기마다 입력 | `node --test` |
| `app/scripts/test-pools.mjs` · `test-pools.d.mts` | 설치기·루트 | `installSourceReadGuard` + 배출(`drainGuardViolations` 재사용 가능 형상) · `TEST_INCLUDE` = `src`·`scripts/policy`·`scripts/e2e`의 `*.test.ts` · `partitionTestFiles` 세 루트 · `scripts/e2e/` = io 규칙 · `FORCED_IO` 경로 갱신 | 가짜 fs — UT-02 · ST-01 |
| `app/scripts/test-pools.test.mjs` | UT-02 | 설치기 케이스(§10 MD-02) · `:433` 경로 갱신 · 세 루트 실제 트리 케이스 | `node --test` |
| `app/scripts/vitest-setup.mjs` | 배선 | 설치(`judge: judgeSourceRead`, 귀속 함수) · afterEach·afterAll 배출 | ST-01 |
| `app/scripts/check-test-budgets.mjs` | 예산 범위 | 루트에 `scripts/policy`·`scripts/e2e` — 등록 키는 src 밖이면 app 기준(`scripts/policy/…`) | AT-01 탐침 |
| `app/tsconfig.test.json` | 타입 범위 | include에 `scripts/policy/**/*`·`scripts/e2e/**/*` | AT-01 |
| `app/src/node/shared/contract-<surface>.testfixture.ts` 12 · `app/src/shared/contract-<surface>.testfixture.ts` 8 | 계약 표본 | 순수 데이터(import 0). 표면·주체·흐름은 `evidence/contracts.tsv` | AT-01 |
| `app/src/agent/app/context.testfixture.ts`(신규) | 가짜 `DataPort` | `contract-data-port` 표본으로 답한다 — 데이터 피어 연산 복제 대체 | 에이전트 시험 |
| `*.contract.test.ts`(지정 10 + 나머지 표면) | 계약 시험 | 생산 측: 제품 출력 = 표본(깊은 같음) · 소비 측: 표본 입력 → 제품 결과 | VP-06 · M1~M10 |
| 처분 대상 109행 | 재작성 | 행의 종류·대상·표면대로(아래 종류표) | VP-07~VP-10 · AT-01 |
| `docs/arch/execution-model.md` | 경로 표 | (n) 행: "시험이 다른 주체의 동작을 확인한다 → 계약 표본·자기 주체 시험 / 교차는 `scripts/policy`·`scripts/e2e` 등록" + 규칙 문단 | IT-02 · `check()` 문서 대조 |
| `app/AGENTS.md` · `app/src/AGENTS.md` · `app/src/{agent,main}/AGENTS.md` · `docs/guides/closed-network-extensions.md` | 문서 | 옮긴 시험 경로 · 시험 경계 규칙 한 줄(정본 링크) | AT-01 낡은 경로 |
| `app/src/agent/infra/io-git-guard.test.ts` · `app/src/node/infra/test-environment.hostile.test.ts` · 옮긴 탐침 `app/src/agent/infra/git/io-git-guard.probe.testfixture.ts` | 경로 문자열 | 옮긴 탐침·시험 경로(탐침 자신의 `file:` 문자열 포함) | AT-01 |
| `docs/generated/inventory.md` | 생성물 | 규칙·파일 수가 바뀌면 `check-doc-inventory.mjs`로 재생성 | VP-12 |

처분 종류: `move` = 대상 주체로 옮긴다(내용 유지, 경로만) · `split` = 주체별로 나누고 각 쪽은 자기 주체 제품만, 교차 협력자는 표본·가짜 포트 · `fake` = 교차 협력자를 가짜 포트·표본으로 바꾼 한 파일(자리는 Q 규칙) · `keep` = 그대로(참조가 src 밖뿐) · `delete` = 교차 지원 파일 제거(사용처는 다른 행) · `policy` = `scripts/policy/`로 · `policy-split` = 주체 안 부분은 제자리, 스윕은 `scripts/policy/` · `e2e` = `scripts/e2e/`로. 4열(표면)은 대상 시험이 쓸 계약 표본이다.

### 테스트 가능성

- 순수 파일: `ui-thread-rules.mjs`(import 0)가 판정을 갖는다. 설치기는 fs·`syncBuiltinESMExports`·귀속 함수를 주입받아 가짜로 UT 한다(`installUnitGuard`와 같은 형).
- 기존 메커니즘 재사용: `collectImports`(`check-ui-thread.mjs:78` — 정적 import·export-from·`import()`·`require()`·`import =`, 비리터럴은 `specifier: null`. 규칙 (b)·(c)가 쓰는 수집기) · `drainGuardViolations` 배출 형상 · `base.setupFiles` 전파.
- 순서 관측: 위반 귀속은 vitest JSON 보고의 시험별 결과로 본다(ST-01).

## 12. End-to-end 영향

### producer → consumer

```text
제품 생산 자리 → 생산 측 계약 시험(출력 = 표본) → contract-<surface>.testfixture.ts → 소비 측 계약 시험(표본 → 제품 결과)
```

- producer 기준: 표본은 생산 측 제품이 실제로 내는 값이다 — 생산 측 시험이 깊은 같음으로 묶는다.
- consumer 파생 규칙: 소비 측 시험은 표본을 그대로 입력으로 쓰고 자체 사본을 만들지 않는다.
- 합성값 우회: 표본은 import가 없어 어느 쪽 제품 코드도 끌어오지 않는다(AT-01).

### 부팅/등록/초기화 변경 시 기존 소비처

| 기존 소비처 | 값 증가/변경 시 영향 | 회귀 AC |
|---|---|---|
| 모든 vitest 시험 파일(setup에 가드 추가) | 허용 읽기는 그대로 · 교차 읽기 18파일은 처분으로 사라진다 | AC2 · AC10 · VP-07~VP-10 |
| `check()` 소비자(CLI · `check-ui-thread.test.mjs` · 0340 시험) | `findings`에 `n` 칸 추가 · violations에 (n) | AC10 · VP-11 |
| 수집 루트를 읽는 소비자(풀 분류 · 시간 예산 · tsc) | 루트 셋 | AC7 |

## 13. Lifecycle / 오류 / 정리

- 생성/시작: 워커(threads)·프로세스(forks)마다 setup이 가드를 한 번 설치한다(`Symbol.for` 표지로 재설치 방지).
- 취소/중단: 해당 없음.
- 종료: afterAll 배출이 마지막 시험 뒤 읽기까지 잡는다.
- retry/timeout/partial failure: 위반 throw는 원 호출을 막는다 — 시험 코드가 삼켜도 기록이 남아 배출에서 red.
- cleanup/rollback: 메모리 상태뿐이다.
- **다중 저장소 쓰기**: 설계 산출 `plan.md`·`gate.json`·`tests/`·`evidence/`와 `INDEX.md` 행, 그리고 0331·0333·0334·0339·0340 `gate.json`·0339 보호 시험 원본을 한 설계 커밋에 담는다 — 보드와 산출이 갈라진 상태가 공유 브랜치에 남지 않는다.

## 14. 성능 / 상한 / 최적화

- 경계 가드 시간: 시험 1,269 파싱이 더해진다. 현재 `check-ui-thread` 1.8~2.0초(이 PC).
- 가드 오버헤드: 감싼 fs 호출마다 경로 정규화 1회 — 문자열 연산.
- 구조적 목표: src 안 교차 시험 0(정적·실행 중) · src 밖 교차 시험 = 등록 15(정책 13 · 통합 2).
- 캐시·호출 축소: 해당 없음.

## 15. 외부 구현 포트 / 문서 계약 (해당 시)

해당 없음.

## 16. 기존 결정·규칙과의 관계

| 기존 결정/규칙 | 출처 | 본문에서 건드리는 문장 | 결과 |
|---|---|---|---|
| 교차 import 시험 → 쪽별 계약 적합 시험, "합성 시험은 지정 통합 영역에 소수만" | 0334 §1-B 처분표 교차 import 시험 행 · D10 | §11 계약 표본·`scripts/e2e/` 2 | 유지(구현) |
| "보안 정책(`no-node-fetch`·`no-cookie-token`·`browser-window-devtools`·외부 내비게이션)은 규칙으로 유지" | 0334 §1-B 처분표 배선 소스 텍스트 시험 행 | 처분 policy — 교차 스윕인 것만 `scripts/policy/`로 이동 | 유지(자리만 — 제목 보존 AC4) |
| 단계 3 완료 증거 "계약 적합 시험이 채널 소유 표 전수를 덮는다 · 바꾼 시험마다 결함 심기" | 0334 §1-B 분할표 | §6 비범위 · D-011 | 변경 — 채널 대조는 사용자 범위 결정 D-006으로 후속, 결함 심기는 600초 원칙으로 표본 |
| 위반은 `infra/net/no-node-fetch.test.ts`·`src/main/infra/browser-window-devtools.test.ts`가 잡는다 | `app/AGENTS.md` · `app/src/AGENTS.md` | §11 문서 행 | 유지 — 경로만 `scripts/policy/` |
| 회귀 시험 `src/node/app/host-assemblies.order.test.ts` | `app/src/agent/AGENTS.md` 단일 턴 파이프라인 | §11 문서 행 | 유지 — 경로만 `scripts/policy/host-assemblies-order.test.ts` |
| 배치 Q 규칙(시험 줄기 → 제품 모듈 주체) | 0340 · `execution-layout.test.mjs` | D-012 · VP-11 | 유지 |
| 풀 분류·unit 가드 | 0298 · `app/AGENTS.md` | §11 `test-pools.mjs` | 유지 + 확장 |
| 시험 시간 예산 규칙 | 0294 · `app/AGENTS.md` | §11 `check-test-budgets.mjs` | 유지 — 범위만 확장 |
| 규칙 표 정본 = 경로 표 문서 | 0324 · `check()` 문서 대조 | §11 문서 행 | 유지 — (n) 행 추가 |
| 스모크는 빌드 검사 | D-008 | §6 비범위 | 유지 |

## 17. 리스크 / 트레이드오프

| 리스크 | 완화/결정 |
|---|---|
| 가드가 정당한 읽기를 막는다 | 허용 주체·src 밖·`src` 목록은 통과(ST-01 양성). 전수 실행 계측에서 교차 읽기는 처분표 18파일뿐이었다 |
| 계약 표본이 제품과 갈라진다 | 생산 측이 출력 = 표본으로 묶는다 — 갈라지면 생산 측 red(M1·M3·M5·M7·M9) |
| 합성 시험이 잡던 결함을 쪽별 시험이 놓친다 | 등록 변이 10이 지정 계약 시험의 검출을 잰다. 나머지 표면은 선언 경계(D-011) |
| 핵심 자리 범위 밖에 새 줄을 둔다 | §10 배치 지시 — 어기면 항 변이가 새 줄을 재지 않는다. 검증자가 `inRound`로 본다 |

- 되돌리기 어려운 결정: 없음 — 시험·가드·문서만 바뀐다.
- 신규 의존성: 없음.

## 18. 영향 받는 파일 / 문서

- `app/scripts/{ui-thread-rules.mjs, check-ui-thread.mjs, test-pools.mjs, test-pools.d.mts, test-pools.test.mjs, vitest-setup.mjs, check-test-budgets.mjs}` · 신규 `app/scripts/{test-boundary.test.mjs, test-boundary-wiring.test.mjs, test-boundary-runtime.test.mjs, test-boundary-rules.test.mjs}`
- `app/tsconfig.test.json` · `app/scripts/policy/**` · `app/scripts/e2e/**`(신규 디렉터리)
- 처분 대상(`evidence/disposition.tsv`) · 계약 표본 20 · `app/src/agent/app/context.testfixture.ts` · 계약 시험
- `docs/arch/execution-model.md` · `app/AGENTS.md` · `app/src/AGENTS.md` · `app/src/agent/AGENTS.md` · `app/src/main/AGENTS.md` · `docs/guides/closed-network-extensions.md` · `docs/generated/inventory.md`(필요 시)
- 이 설계 커밋: `docs/handoff/{0331-transcript-feedback-followup,0333-global-plugin-mcp-turns,0334-post-migration-cleanup,0340-execution-subject-layout}/gate.json`(pair 시험 0331 3 · 0333 1 · 0334 2 · 0340 14 · 0340 변이 oracle S1~S3 · 0333 보호 시험 대상 claude-input) · `docs/handoff/0339-opencode-selection-verify/{gate.json, tests/managed-mcp.cli.integration.test.ts}`(대상 `app/scripts/e2e/` 기준 상대 import로 정정 — 14개 지정자 모두 해석 확인). 0333 보호 시험 원본은 바꾸지 않는다 — `src/node/app/`과 `src/agent/app/`의 깊이가 같아 상대 import가 그대로 풀린다

## 19. 게이트와 시간 분배

### 시간 분배 (이 PC에서 측정)

| 작업 | pair 시험(실행 시간) | 핵심 자리 × 항 변이 수 × oracle 시간 | 합 | 예산 |
|---|---|---|---|---|
| T1 — 정적 규칙 (n) | VP-04 ~0.5s · VP-03 ~3s · VP-11 ~5s | C1 ~25 × 0.6s · C2 ~60 × 2.5s · 기준 실행 ~4s | ~178 s | 260 s |
| T2 — 실행 중 가드·루트 | VP-05 ~2s · VP-02 ~1.5s | C3 ~4 × 1.5s · C4 ~25 × 2s · 기준 실행 ~4s | ~64 s | 90 s |
| T3 — 노드끼리 계약·표면 행 | VP-06 ~5s · VP-07(74파일) ~20s | M1~M6: 6 × (기준 2.1s + 변이 2.1s) | ~50 s | 80 s |
| T4 — 표면 없는 노드 쪽 행 | VP-08(25파일) ~10s | — | ~10 s | 30 s |
| T5 — 창 계약·renderer·shared | VP-09(27파일) ~10s | M7~M10: 4 × 4.2s | ~27 s | 50 s |
| T6 — 정책·통합·문서·인수 | VP-10(17파일) ~8s · VP-12 ~15s · VP-01 ~30s | — | ~53 s | 90 s |
| 전체 | | | **~382 s** | **600 s** |

- 측정 방법: `check-ui-thread` 1.8~2.0s · `check-ui-thread.test.mjs` 3.2s · `execution-*.test.mjs` 5파일 4.0s · `test-pools.test.mjs` 1.7~1.8s · `check-test-budgets` 11.4s · `check-product-naming` 0.9s · `check-doc-inventory --check` 0.1s · `vitest list` 0.5s · `tsc --listFilesOnly` 2.3s · vitest 한 파일 2.0s · ABI 확인 0.1s · ST-01 1.0s · 원본 105파일 vitest 25.8s(실패는 root 실행이 막는 claude-input CLI 통합 8뿐 — VP-07~VP-10에서 뺐다) · 등록 변이 red 0.9~3.0s(현재 검출 시험 기준).
- 항 변이 수 추정: `gate.mjs 0341 --dry-run`의 이번 라운드 항은 설계 시점 0이다(변경 줄 없음). 기존 코드의 항 밀도(`term_mutants.mjs` 실측) — `ui-thread-rules.mjs:134-309` 45항/176줄 · `check-ui-thread.mjs:76-170` 59항/95줄 · `:171-460` 114항/290줄 · `vitest-setup.mjs` 5항/57줄 · `test-pools.mjs` 97항/370줄 — 에 새 줄 추정을 곱해 올렸다: C1 ~70줄 → 18 → 25 · C2 ~110줄 → 43~68 → 60 · C3 ~15줄 → 1 → 4 · C4 ~60줄 → 16 → 25. C2가 68항이어도 T1은 ~198초다.
- oracle 시간: `node --test`는 파일을 병렬로 돌린다 — C2 oracle(IT-01·IT-02·UT-01)은 가장 긴 IT-02(실제 트리 `check()` ~2초)에 맞춰 2.5초, C4 oracle은 `test-pools.test.mjs`(1.8초)에 맞춰 2초로 잡았다.
- 예산을 넘던 안과 줄인 방법: C2 oracle에 `check-ui-thread.test.mjs`(3.2s)를 넣으면 ~60 × 3.5s로 T1이 260s를 넘어 뺐다 — 기존 규칙 회귀는 VP-11이 한 번 돈다. 실행 중 가드 설치기를 `vitest-setup.mjs`가 아니라 `test-pools.mjs`에 두어 C4 oracle을 `node --test`(~2s)로 좁혔다(D-013).

### gate.json

정본은 [`gate.json`](gate.json) — `base` `6c2c5da7bd97087c70e465db2cec04925134535f` · `cwd` `app` · 보호 시험 4(AT-01은 사본 = 원본) · pair 12 · 핵심 자리 C1~C4 · 등록 변이 M1~M10 · 작업 T1~T6(합 600초).

### 그 밖의 gate

- 적용할 하위 가이드: `app/AGENTS.md §better-sqlite3 ABI · 제약 환경 게이트 가이드` — pair·변이 명령은 `node scripts/ensure-sqlite-abi.mjs node && node node_modules/vitest/vitest.mjs run …`(DB 시험 포함), `npm test`는 쓰지 않는다. 시험을 더하거나 고치면 `app/AGENTS.md`의 시험 소스 규칙(시간 예산·hermetic·풀)을 파일마다 지킨다.
- 구현 마지막: 전체 게이트 PASS + `npm run lint && npm run typecheck` · CI는 GitHub Actions.
- 사람 실기: 없음.

## READY self-review

- [x] Decision Ledger의 ACTIVE/SUPERSEDED/OPEN이 여러 턴의 결정을 보존하고, 조건절·이유절을 재해석하지 않았다.
- [x] Part I만 읽어도 완료 상태가 이해되고, 각 핵심 동작이 AC와 Technical Design에 연결된다.
- [x] Technical Design에 AS-IS·TO-BE가 같은 축으로 있고, Delta의 각 변경이 파일·AC에 추적된다.
- [x] 수치·전칭 표현·외부 규약·문서 앵커·기존 테스트 인용을 실측했다.
- [x] 각 AC가 실행 가능한 동작 기준·보호 시험·프로덕션 도달 경로를 가진다. semantic 목표를 structural proxy로 검증하지 않는다.
- [x] V mode·기준이 맞고, 모든 NEW/CHANGED node에 같은 레벨 REQUIRED pair, 영향받은 INHERITED node에 REGRESSION pair가 있다.
- [x] **보호 시험 원본이 `tests/`에 있고 현재 코드에서 실패함을 확인했다**(설계 커밋에 사본 없음).
- [x] §10 자리 목록이 census 미분류 0이고, 핵심 자리마다 원문 인용과 좁은 oracle이 있고, 규칙 칸의 분기마다 UT 입력이 있다.
- [x] **시간 분배 합 ≤ 600초**(이 PC 측정)이고 `gate.mjs 0341 --dry-run`이 형식 오류 없이 읽는다.
- [x] 선언 경계는 측정한 것만 적었다. 열린 입력 집합 판정이면 fail-closed 또는 노드 종류 표가 있다.
- [x] 부팅·등록 변경의 기존 소비처, producer/consumer 양쪽 의미, 상한·one-way door를 확인했다.
- [x] INDEX `## 새 handoff 후보`에서 겹치는 행을 확인했다. 사람 실기로 미룬 순수 로직이 없다.
- [x] 게이트 명령이 대상 subtree의 현재 `AGENTS.md`와 충돌하지 않는다.
- [x] `ACTIVE 결정 ↔ AC` 대조 결과를 §3 갱신 메모에 적었고, 산출물 문장 규칙을 지켰다.

---

> **[구현자 기입]** 이하는 구현 턴에서 채운다. 절차 정본은 [`handoff-impl/SKILL.md`](../../../.agents/skills/handoff-impl/SKILL.md).
> **모든 impl 턴이 같은 다섯 필드를 다시 채운다** — 표제(`… (r2)`, `… (r2.2)`)만 바꾸고, 해당 없는 필드는 `해당 없음`으로 남긴다.

## [구현자 기입] 구현 보고 (r1)

> **r1은 미완료(Status partial)다 — 토큰 예산으로 중단했다.** IMPL_DONE이 아니고 INDEX는 `impl/IN_PROGRESS`다. 이어받는 구현자는 아래 「인수 메모」를 먼저 읽는다.

| 필드 | 내용 |
|---|---|
| 구현 보고 | **부분 완료.** T1·T2 인프라와 노드끼리 계약 표면 12개·창 계약 표면 5개(settings·background-events·model-catalog·opencode-activity·approval-events)·shared 분할 2건을 끝냈다. 보호 시험 사본 4개는 원본과 `cmp` 일치(첫 커밋 `dd7b43b` 시점·마지막 `lint --fix` 전 확인 필요 — 인수 메모 §4). |
| 게이트 결과 | **미실행** — `gate.mjs`(작업별·전체)를 한 번도 돌리지 않아 `evidence/gate/`에 r1 결과가 없다. 변이 M1~M10은 임시 스크립트로 개별 확인해 모두 killed(clean 통과·mutant red). `Criteria-Met`은 게이트 출력이 없어 0/10으로 적었다. |
| 설계 대비 차이 | 아래 「설계 대비 차이」 표 참조(Part II 메커니즘 변경 — 실패 모드 축별 기록은 T6에서 마무리). |
| Product/UX 파생 검토 | 해당 없음 — 시험 소스·정적 규칙만 바꾸고 사용자 대면 문자열·상태를 만들지 않았다(renderer 시험은 표본 입력으로 바꿨을 뿐 제품 소스는 그대로). |
| 발견 | 아래 「발견」 참조. PLAN_GAP 없음. |

### 인수 메모 (r1 미완료 — 다음 구현자용)

**0. 지금 상태 한눈에**

| 항목 | 상태 |
|---|---|
| 브랜치 | `ccr-e291c3b5-2yik1s`(전부 push됨, 모든 커밋 `Status: partial` · `Criteria-Met: 0/10`) |
| 노드끼리 표면 12(`src/node/shared/contract-*.testfixture.ts`) | ✅ 완료 — lifecycle·persistence·data-port·usage·managed-mcp·runtime-catalog·custom-provider·session-ops·received-input·continuity·deployment·native-history |
| 창 표면 8(`src/shared/contract-*.testfixture.ts`) | 5 완료(settings·background-events·model-catalog·opencode-activity·approval-events) · **3 남음(turn-events·history-parts·error-report)** |
| 등록 변이 M1~M10 | ✅ 전부 killed(M1~M6 노드, M7~M10 창) |
| 규칙 (n) 남은 위반(`node scripts/check-ui-thread.mjs --list 2>&1 \| grep '^\[(n)'`) | 4파일 — `data/app/data-host/history-port.integration.test.ts`(7) · `data/app/error-report.integration.test.ts`(2) · `renderer/.../planMode.render.test.ts`(5) · `renderer/.../settlement.integration.test.ts`(10) |
| `typecheck:web` | `settlement.integration.test.ts`의 삭제된 픽스처 import 1건만 red(아래 §1-c에서 해소) |
| lint · `typecheck:test`/`:node` · 노드 쪽 vitest | green. 노드 쪽 전체 vitest는 5805 통과이고 `src/agent/app/claude-input.cli.integration.test.ts` 8건만 red — "--dangerously-skip-permissions cannot be used with root/sudo" 환경 서명(베이스라인, 이번 변경과 무관) |

**1. 남은 구현 — T5 (disposition.tsv·contracts.tsv 기준, 건드리지 않는다)**

각 행의 처분 칸은 `evidence/disposition.tsv`가 정본이다. 공통 패턴은 §3.

- **a. `history-port.integration.test.ts` → split** (표면 `history-parts`, 대상 `src/data/.../history-port.integration.test.ts` + `src/renderer/src/features/chat/store/chatStore.historyPort.test.ts`)
  - 데이터 쪽(원 파일에 남김): `createSessionLoadClient`·`readDeferredParts`·chatStore를 떼고 `page = (q) => invokeChannel(CHANNELS.sessionHistoryPage, q, sender)`로 직접 부른다. 원 `it` 제목 3개는 이 파일에 그대로 둔다(인수 시험이 제목으로 대응을 본다).
  - 창 쪽(신규): 데이터 핸들러 응답 표본(`HistoryPageReply` — `ok`/`body`/`useCached`)을 `contract-history-parts.testfixture.ts`에 두고 `sessionApi.page`를 그 표본으로 대체해 `chatActions.openSearchHit`·`loadSession`·`readPrevious`·`readDeferredParts` 흐름을 본다.
  - 어려운 점: 본문 응답이 64KB(`HISTORY_BODY_BYTES`) 조각 base64라 리터럴로 두면 MB급이다 — 표본은 조각 생성 순수 함수(텍스트·조각 크기 → 응답 열)로 두고 **데이터 쪽 시험이 실제 핸들러 출력 = 생성 함수 출력**을 묶는다.
- **b. `error-report.integration.test.ts` → split** (표면 `error-report`, 대상 data 원 파일 + `src/renderer/src/shared/errors/errorToastStore.report.test.ts`): 데이터 쪽은 오류 보고 payload를 표본과 같게 내는지, 창 쪽은 표본 payload를 `mainErrorBridge`→`errorToastStore`에 넣어 토스트가 맞는지 본다. `contract-error-report.testfixture.ts` 신설.
- **c. `settlement.integration.test.ts` → fake 재작성** (표면 turn-events·history-parts). 삭제된 `persistence-stream.testfixture`는 `git show b780c43^:app/src/data/app/data-host/persistence-stream.testfixture.ts`로 볼 수 있다(참고용 — 복원하지 않는다).
  - 캡처 결과: 5 시나리오(`no_result`·`retracted`·`user-rejected`·`cancelled`·`late-result`) 모두 **에이전트가 화면에 내보낸 이벤트 열 = 저장 쪽이 받은 이벤트 열**이다(같은 배열). 그래서 `contract-turn-events`의 `SETTLEMENT_FLOWS[시나리오] = { sdk 원문 열, events }` 하나로 생산·저장 입력을 겸한다.
  - 생산(에이전트): `claudeToNormalized` + `TurnCoordinator` + `createPersistenceSender`(가짜 링크는 `src/agent/app/agent-host/persistence-link.testfixture.ts`의 `replayLink`) → `delivered`가 `events`와 같음. 새 시험은 `src/agent/app/agent-host/`(app 계층 — features는 app을 import하지 못한다).
  - 생산(데이터): `contract-history-parts`에 `SETTLEMENT_LOADED[시나리오] = loadSession 결과`를 두고, 데이터 쪽 시험이 `events`를 `HistoryWriter.persist` → `loadSession`해 같은지 본다(시계 `Date.now`=1000 고정).
  - 소비(창): `events`를 `RECV_EVENT`로, `loaded`를 `LOAD_SESSION`으로 넣어 원 시험의 단언(결과 분류·렌더 라벨·`delivered` 순서)을 그대로 유지한다.
- **d. `planMode.render.test.ts` 첫 `it`(VP-35, `started-first`/`approval-first`) → fake 재작성** (표면 turn-events·history-parts). 나머지 두 `it`은 순수 renderer라 그대로 둔다.
  - 캡처 결과: 순서별 `steps`(이벤트 + `persisted` 여부 — `session.updated`는 화면 전용), `actions[0]`, `canUseTool` 결과, 저장 행 → `partFromRow` 결과(`parts` 2개: neighbor Read, ExitPlanMode `args`가 승인 시점 입력)를 얻었다. 임시 경로는 `ROOT/plans/review.md`로, `providerRequest.generation`(랜덤 UUID)은 `GEN` 같은 상수로 치환해 표본에 둔다.
  - 생산(에이전트)은 `src/agent/app/chat-turn/`에 새 시험(어댑터+`agentPermissionRequest`는 app 계층에서만 함께 import 가능 — features→app·adapters→features 금지), 데이터 쪽은 `HistoryWriter`+`partFromRow`로 표본 이벤트 → `parts`, 창은 `expectCards`를 표본 `steps`·`parts`로 돌린다.

**2. 남은 구현 — T6 마무리**

1. 낡은 경로 문서 정정: `app/AGENTS.md` · `app/src/AGENTS.md` · `app/src/agent/AGENTS.md` · `app/src/main/AGENTS.md` · `docs/guides/closed-network-extensions.md`(`src/node/app/deployment` 언급 ~476·705·740·779·844·921·998줄, `src/node/app/chat-turn.continuity.test.ts` ~1567줄) · `scripts/test-pools.mjs` · `scripts/test-pools.test.mjs` · `src/agent/infra/git/io-git-guard.test.ts`의 옛 경로. (`test-environment.hostile.test.ts`는 이미 고침.)
2. `node scripts/check-doc-inventory.mjs`(필요하면 인벤토리 재생성 뒤 `--check`) · `check-product-naming` · `check-test-budgets` · `check-ui-thread` · VP-10/VP-12 정적 확인.
3. 작업별 게이트 `node .agents/skills/handoff-verify/scripts/gate.mjs 0341 --label r1 --task T1`…`T6` → 전체 게이트(예산 600초) → `npm run lint` · `npm run typecheck`. 게이트 결과 파일이 `Criteria-Met`의 근거다.
4. **보호 시험 사본 재확인**(`lint --fix` 함정): `npm run lint`가 prettier로 사본을 고쳐 쓴다 — 실행 뒤 `app/scripts/test-boundary*.test.mjs`와 승인 시험 사본 4개를 `docs/handoff/0341-test-boundary-isolation/tests/` 원본과 `cmp`해 다르면 원본으로 덮어쓴다.
5. 이 표의 5필드·「테스트 파일 규칙」·「CI」를 마무리하고 INDEX를 `impl/IMPL_DONE`·다음 주체 **검증자**로(PLAN_GAP이 남지 않을 때만). 구현 커밋 trailer는 게이트 출력 기준 `Criteria-Met`.

**3. 작업 패턴(재사용)**

- 계약 표본 = 아무것도 import 하지 않는 `*.testfixture.ts`. **생산 쪽 시험이 실제 코드를 돌려 출력 = 표본**을 묶고, **소비 쪽 시험이 표본을 실제 코드에 넣어** 결과를 본다. 두 시험은 서로 다른 실행 주체 디렉터리에 두며 각각 표본을 상대 경로로 import 한다(인수 시험이 이를 확인한다).
- 표본 만들기 = 임시 `scripts/policy/zz-capture.test.ts`(정책 시험은 주체를 넘어 import 가능)에서 실제 코드를 돌려 JSON을 뽑고 곧바로 지운다 — 정책·e2e 파일은 `disposition.tsv` 목록과 정확히 같아야 하므로(인수 시험) 남기면 red다. 시계(`Date.now`)·UUID(`node:crypto`의 `randomUUID`)는 고정해 결정적으로 만든다.
- 계층: 어댑터 계층 시험이 features를 import 하면 lint가 막는다(`boundaries/dependencies`) → 해당 시험은 `agent/app/…` 또는 `agent/features/…`로 둔다. features끼리·features→app도 금지다.
- 임시 도우미(`move.mjs`·`cm.sh`·`mutate.mjs`)는 세션 스크래치패드에 있어 **저장소에 없다** — 변이 확인은 `gate.mjs … --task T5` 가 대신한다.

**4. 이번 턴에 지켜진 것 · 주의**

- ACTIVE Decision·AC·보호 시험·`gate.json`·`evidence/disposition.tsv`·`evidence/contracts.tsv`는 건드리지 않았다.
- `lint --fix`가 마지막에 사본을 고쳐 썼을 수 있다 — 위 §2-4를 반드시 다시 한다.
- 노드 쪽 시험은 `better-sqlite3` Node ABI가 필요하다(`node scripts/ensure-sqlite-abi.mjs node`). `npm test`는 ABI를 뒤집으니 `node node_modules/vitest/vitest.mjs run <파일>`를 쓴다.

**설계 대비 차이 (T6에서 축별로 마무리)**

| 차이 | 만료·공유·재진입·다른 무효화 |
|---|---|
| 계약 표본을 일부 표면에서 "단계 열(`steps`)"로 확장(background-events 흐름) — 생산은 매퍼 직접 실행, 추적기(`BackgroundTaskTracker`) 수 검증은 features 시험으로 분리 | 표본은 상태 없는 상수라 만료·공유·재진입 해당 없음. 다른 무효화: 매퍼가 `randomUUID`·`Date.now`로 세대·시각을 만들어 시험이 두 값을 고정해야 표본과 같다 — 생산 시험이 고정 방식을 갖는다 |
| `settings` 표본에 "기본 스냅샷 + 사례별 변경 키" 구조 | 스키마 기본값이 바뀌면 노드 생산 시험이 먼저 red(M7) — 창 시험은 그 표본을 그대로 쓴다 |

**발견**

| 분류 | 내용 | 처리 |
|---|---|---|
| 구현 세부 | 죽은 `vi.mock` 제거 · T1 게이트 순서 · 런타임 읽기 가드의 선언 경계 6 fs API · 데이터 쪽 보존 시험 | 선조치 |
| 구현 세부 | 보호 시험 사본 + `lint --fix` 함정(§2-4) | 선조치(절차화) |
| 구현 세부 | features→app 경계 lint가 송신기 수준 시험을 `agent/app`로 밀고, infra↛features가 질의 수준 worktree 재오픈 시험을 낳음 · `fakeManagedMcp` trace 흉내 | 선조치 |
| 구현 세부 | 처분 때문에 제목과 내용이 어긋난 자리(Bootstrap wiring A/B, 데이터 파일의 continuity 제목) — 제목은 인수 시험이 보므로 유지 | 선조치·보고 |
| 범위 밖 | `claude-input.cli.integration.test.ts` 8건 red = root 권한 환경 서명(`--dangerously-skip-permissions`) | 별도 기록, 멈추지 않음 |

- 테스트 파일 규칙:
- CI:
- 대상 커밋: `(r1 구현 — 좌표는 INDEX)`

---

## [검증자 기입] 파생 이슈

| # | 이슈 | 출처 | 처리 | 상태 |
|---|---|---|---|---|
