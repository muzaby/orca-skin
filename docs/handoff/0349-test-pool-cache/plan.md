# Plan — 0349-test-pool-cache

> 절차 정본은 [`handoff-plan/SKILL.md`](../../../.agents/skills/handoff-plan/SKILL.md), 협업/상태 머신은 [`docs/handoff/AGENTS.md`](../AGENTS.md).

## 메타

| 항목 | 값 |
|---|---|
| slug | `0349-test-pool-cache` |
| 작성자 | Claude Code |
| 일자 | 2026-12-12 |
| 매핑 | [0348](../0348-opencode-acp-port/plan.md) D-013 의 선행 — 사용자 결정 2026-12-12 |
| 상태 | READY — V1 |
| V mode | `Baseline V` — 분류 캐시 노드는 NEW, 0298 의 풀 분류·프로젝트 배선은 INHERITED(REGRESSION pair) |
| 기준 V | `none` |
| 이번 V revision | `V1` |
| 유효 V | `V1` |
| gate | `gate.json` · 보호 시험 `tests/` 2파일 · 시간 예산 600초 — 이 PC 실측 23초(시제품 · §19) |

# Part I — Product & UX Contract

## 1. Context / 목표

- 해결하려는 문제: vitest 는 실행마다 `vitest.config.ts` 를 읽고, 설정은 시험 소스 전부(이 PC 1312개 · 8.7MB)를 읽어 풀(io·unit)을 가른다 — 이 PC 1.6~1.8초. handoff 게이트는 변이마다 vitest 를 새로 띄워 0348 은 약 100회 × 1.7초를 치르고 이 PC 예산을 넘는다(623초).
- 완료 후 달라지는 것: 크기·수정 시각이 그대로인 시험 파일은 지난 분류를 다시 쓴다. 분류 0.43초 · vitest 1회 4.2~4.4초 → 3.1~3.2초(시제품 실측). 분류 결과는 지금과 같다.
- 성공 한 문장: 같은 트리에서 두 번째 vitest 실행부터 풀 분류가 시험 소스를 다시 읽지 않고, 그 결과는 소스로 가른 것과 같다.

## 2. 사용자 의도 / 요구 출처

| 구분 | 내용 | 출처 |
|---|---|---|
| 명시 요구 | "분류 캐시 선행 handoff" — 새 비기능 handoff(Claude 설계·구현)로 풀 분류를 파일 크기·수정 시각으로 재사용하게 한 뒤 0348 r1.3 | 라이브 세션 2026-12-12(0348 ΔV2 질의 답) |
| 추론 의도 | 분류 의미(0298)는 바꾸지 않는다 — 속도만 바꾼다 — 추론 | 요구가 시간 예산 문제에서 나왔다 |

## 3. Decision Ledger

| ID | 결정 | 이유/조건 | 출처 | 상태 | 대체 관계 |
|---|---|---|---|---|---|
| D-001 | 0348 의 이 PC 예산 초과를 vitest 설정의 풀 분류 비용을 줄여 푼다 — 별도 선행 handoff, Claude 설계·구현(비기능). 0348 의 이 PC 전체 게이트·verify 는 이 구현 뒤 | 0348 ΔV2 시제품 게이트 623초 중 분류 비용 약 170초(1회 1.7초 × 약 100회) | 사용자 2026-12-12 | ACTIVE | — |
| D-002 | 캐시 열쇠: 파일마다(app 기준 posix 경로) 크기와 수정 시각(`mtimeMs`)이 둘 다 같을 때만 지난 사유(`reasons`)를 쓴다. 전체 열쇠는 판(`version: 1`)과 분류 규칙 지문(`scripts/test-pools.mjs` · `scripts/test-source.mjs` 소스의 sha256 — 소스 사이 구분자) — 다르면 전부 다시 가른다 | 분류 규칙이 사는 소스가 이 둘뿐이다(`classifyTestSource` 의 import 전수) | 설계 | ACTIVE | — |
| D-003 | 자리 `<appDir>/node_modules/.cache/orcinus-orca/test-pools.json` · 형식 `{ version, rules, files: { [경로]: { size, mtimeMs, reasons } } }` | ABI 표지(`ensure-sqlite-abi.mjs:12`)와 같은 폴더 — `.gitignore:162` 가 이미 뺀다 | 설계 | ACTIVE | — |
| D-004 | 캐시는 속도만 바꾼다 — 없음·JSON 아님·판이나 지문이 다름·`files` 가 객체 아님은 빈 캐시, 쓰기 실패는 삼킨다(분류는 그대로 돌려준다). 바뀐 것(소스로 가른 파일 · 항목 수 차이)이 있을 때만 같은 폴더 임시 파일을 rename 으로 바꿔 넣는다 | 동시에 도는 vitest 가 찢어진 파일을 읽지 않고, 바뀐 것이 없으면 쓰기 다툼도 없다 | 설계 | ACTIVE | — |
| D-005 | 파일 목록(readdir)은 매번 새로 읽는다 · 끄는 스위치는 두지 않는다 · 지문 계산(자기 소스 읽기) 실패를 삼키는 분기는 두지 않는다 | 목록 캐시는 0.25초를 더 줄이지만 폴더 수정 시각 추적이 든다. 일어나지 않는 실패의 분기는 관측 차이 없는 코드다(0347 D-019·D-021 원칙) | 설계 | ACTIVE | — |

### 갱신 메모

- 새 결정: D-001~D-005(Baseline).
- **`ACTIVE 결정 ↔ AC` 대조**: 충돌 0 — D-002 ↔ AC1·AC2·AC3 · D-003 ↔ AC6 · D-004 ↔ AC4·AC5·AC6 · D-005 ↔ AC5 · D-001 ↔ §19.

## 4. 요구 비판적 검토

| 질문 | 판단 | 근거 |
|---|---|---|
| 원인을 겨냥하는가 | 타당 | vitest 1회 시작 약 3.5초 중 분류 1.6~1.8초(§8 실측) |
| 이미 되는가 | 아니오 | `scripts/test-pools.mjs:75-95`(HEAD) 가 실행마다 모든 소스를 읽는다 |
| 더 작은 해법 | 없음 | 명령의 파일만 가르기는 설정이 CLI 인자를 모른다 · 0348 측정 분할은 사용자가 고르지 않았다 |
| 선행 자료 대조 | 했음 | 소비처 전수(§8) · Vite 설정 묶음의 `import.meta.url` 주입 확인 |
| 기존 결정과 충돌 | 없음 | 0298 의 분류 규칙·unit 런타임 가드(fail-closed)는 그대로다 |

- 사용자에게 올릴 결정: 없음.
- 코드 조사로 닫은 사실: 소비처는 `vitest.config.ts:31` 하나와 시험뿐이다.

## 5. 동작 / 사용자 흐름

```text
vitest 실행 → vitest.config.ts → partitionTestFiles(appDir)
  → 시험 파일 목록(readdir) → 캐시 읽기(판·지문)
  → 파일마다 stat — 크기·수정 시각이 같으면 지난 사유 / 다르면 소스를 읽어 가름
  → 바뀐 것이 있으면 캐시를 바꿔 넣음 → io·unit 프로젝트
  ↘ 캐시를 못 읽음 → 전부 소스로 · 못 씀 → 분류만 돌려줌
```

### 상태와 전이

| 시작 상태/이벤트 | 시스템 동작 | 소비자(vitest·게이트)에게 보이는 결과 |
|---|---|---|
| 캐시 없음(새 checkout·CI) | 전부 소스로 가르고 캐시를 쓴다 | 지금과 같은 분류 · 이번 한 번 약 0.27초 더 |
| 바뀐 것 없음 | 읽지 않고 쓰지 않는다 | 같은 분류 · 분류 0.43초 |
| 파일 내용 바뀜(크기나 시각이 바뀜) | 그 파일만 다시 가른다 | 새 분류 |
| 분류 규칙 소스 바뀜 | 전부 다시 가른다 | 새 규칙의 분류 |
| 캐시 손상·판 다름 | 빈 캐시로 보고 다시 쓴다 | 같은 분류 |
| 캐시 자리에 쓸 수 없음 | 쓰기를 삼킨다 | 같은 분류 · 속도만 지금과 같다 |
| 시험 파일 더함·지움 | 목록을 새로 읽고 항목을 정리한다 | 새 목록의 분류 |

### 파생 UX / 엣지케이스

- concurrency: 여러 vitest 가 같은 트리에서 돌면 각자 같은 내용을 쓴다 — 임시 파일 rename 이라 읽는 쪽은 완전한 파일만 본다. Windows 에서 rename 이 막히면 쓰기 실패로 삼킨다.
- 선언 경계: 크기와 수정 시각을 그대로 두고 내용만 바꾼 파일은 다시 가르지 않는다(AT-01 이 이 동작을 고정한다). 그 파일이 unit 으로 남은 채 자식 프로세스·SQLite 를 쓰면 unit 런타임 가드(0298)가 red 로 막는다.

## 6. 범위 / 비범위

- **범위**: `scripts/test-pools.mjs` 의 `partitionTestFiles` 와 캐시 도우미 · `scripts/test-pools.d.mts` 선언 · 보호 시험 2 · 구현자 UT.
- **비범위**: `vitest.config.ts`(그대로) · 파일 목록 캐시 · Vite 서버 기동 등 다른 시작 비용 · unit 가드 문구.

| 미룬 항목 | 나중에 하면 더 비싼가 | 처리 |
|---|---|---|
| 목록(readdir) 캐시 — 1회 약 0.25초 | 아니오 | 필요해지면 새 handoff |

## 7. Requirements / Acceptance — `R ↔ AT`

| R | AT / AC | 동작 기준 | 보호 시험 원본 → 사본 | 프로덕션 도달 경로 |
|---|---|---|---|---|
| R-01 | AT-01 / AC1 | Given 한 번 가른 트리 When 한 파일의 내용만 바꾸고 크기·수정 시각을 그대로 두면 Then 다음 분류는 지난 분류와 같다(소스를 다시 읽지 않는다) | `tests/test-pools-cache.test.mjs` → `app/scripts/test-pools-cache.test.mjs` | `vitest.config.ts:31` → `partitionTestFiles` |
| R-01 | AT-01 / AC2 | 수정 시각만 다른 파일 · 크기만 다른 파일은 다시 가른다 | 같은 파일 | 같다 |
| R-01 | AT-01 / AC3 | 캐시의 규칙 지문이 다르면 모든 파일을 다시 가른다 | 같은 파일 | 같다 |
| R-01 | AT-01 / AC4 | JSON 이 아닌 캐시는 없는 것으로 보고 다시 쓴다 · 캐시 자리가 폴더라 쓸 수 없어도 분류를 그대로 돌려준다(두 번 불러도) | 같은 파일 | 같다 |
| R-01 | AT-01 / AC5 | 지운 시험 파일은 결과와 캐시 항목에서 빠지고, 더한 파일은 들어간다 | 같은 파일 | 같다 |
| R-01 | IT-01 / AC6 | vitest 설정 로드(실제 vitest 실행)가 `app/node_modules/.cache/orcinus-orca/test-pools.json` 을 쓰고, 항목은 시험 파일 전부이며 사유는 소스로 가른 것과 같다. 이어 plain node 의 분류는 캐시를 다시 쓰지 않는다(묶인 설정과 같은 지문) | `tests/test-pools-cache.integration.test.mjs` → `app/scripts/test-pools-cache.integration.test.mjs` | `vitest` → 설정 묶음 → `partitionTestFiles` |

### AC 검증 주의사항

- 보호 시험 실패 확인: 사본 위치에 복사 → HEAD(`5d5948619`) 의 `test-pools.mjs` 로 실행 → AT-01 6건 중 4건 red(AC1·AC3·AC4 첫 칸·AC5 — AC2·쓰기 실패 칸은 캐시 없이도 맞는 동작) · IT-01 red(캐시 파일 없음) → 사본 삭제.
- "다시 읽지 않는다"는 구조 대리가 아니라 관측으로 본다 — 내용만 바꾼 파일이 지난 분류로 남는다.
- 시간은 시험으로 단언하지 않는다(환경마다 다르다). 이 PC 실측은 §8·§14 에 두고, 0348 게이트가 결과를 쓴다.

## 7-A. V / Trace Matrix

- V mode 판정: Baseline V — 캐시는 새 노드이고, 0298 의 분류 규칙·프로젝트 배선은 바꾸지 않아 REGRESSION 으로 잰다.

### Node registry

| Node | 레벨 | 계약 / 본문 절 | provenance | 기준선 출처 / 대체 node |
|---|---|---|---|---|
| R-01 | R | §7 AC1~AC5 — 바뀌지 않은 파일은 다시 읽지 않고 결과는 같다 | NEW | — |
| AR-01 | AR | §7 AC6 · §9 — vitest 설정 묶음 → 캐시 자리·내용·지문 | NEW | — |
| MD-01 | MD | §10 — 지문 · 캐시 읽기 · 항목 재사용 · 쓰기 조건 | NEW | — |
| MD-0298 | MD | 소스 신호 분류 · 세 루트 목록 | INHERITED | `scripts/test-pools.test.mjs`(0298·0341) |
| AR-0298 | AR | 분류 → vitest 프로젝트 → unit 풀 가드 | INHERITED | `src/node/infra/test-pools.test.ts` |

### Pair registry

| Pair | left ↔ right | requiredness | production path | 시험 | 핵심 자리 | 작업 |
|---|---|---|---|---|---|---|
| VP-01 | R-01 ↔ AT-01 | REQUIRED | `partitionTestFiles` → 캐시 → 결과 | `tests/test-pools-cache.test.mjs` | C1 | T1 |
| VP-02 | AR-01 ↔ IT-01 | REQUIRED | vitest → 설정 묶음 → `partitionTestFiles` → 캐시 파일 | `tests/test-pools-cache.integration.test.mjs` | — | T1 |
| VP-03 | MD-01 ↔ UT-01 | REQUIRED | 도우미 함수 | 구현자 `scripts/test-pools-cache.unit.test.mjs` — §10 칸 | C1 | T1 |
| VP-04 | MD-0298 ↔ UT | REGRESSION | `classifyTestSource` · `partitionTestFiles` | `scripts/test-pools.test.mjs` 중 분류·목록 묶음(이름 거르기) | — | T1 |
| VP-05 | AR-0298 ↔ IT | REGRESSION | vitest 설정 → unit 프로젝트 → 가드 | `src/node/infra/test-pools.test.ts` | — | T1 |

---

# Part II — Technical Design

## 8. Research — 현재 코드와 계약

| 발견 / 제약 | 근거 |
|---|---|
| 분류는 실행마다 모든 시험 소스를 읽는다 | `app/scripts/test-pools.mjs:75-95`(HEAD) |
| 설정 로드가 부른다 | `app/vitest.config.ts:31` |
| Vite 는 설정과 그 로컬 import 를 묶으면서 파일마다 원래 `import.meta.url` 을 넣는다 — 묶인 `test-pools.mjs` 도 자기 소스·`test-source.mjs` 를 읽을 수 있다 | `app/node_modules/vite/dist/node/chunks/config.js:35947-35968`(vite 7.3.6) |
| 캐시 폴더 선례 | `app/scripts/ensure-sqlite-abi.mjs:12` · `app/.gitignore:162` |
| 모든 export 를 선언하는 타입 파일이 있다 | `app/scripts/test-pools.d.mts` |
| 이 PC 의 Node 22.15.1 은 `.ts` 설정을 plain node 로 못 읽어 `scripts/test-pools.test.mjs` 의 `vitest.config.ts 배선` 2건이 HEAD 에서도 red(`ERR_UNKNOWN_FILE_EXTENSION`) — 환경 기준선 | 이번 실행 · CI(Node 22 최신)는 타입을 벗긴다 |

### 전수 조사

| 대상 | 검색/방법 | N | 의미 |
|---|---|---:|---|
| `partitionTestFiles` 소비처(시험 밖) | `rg -n partitionTestFiles app/scripts app/vitest.config.ts app/src -g '!*.test.*'` | 4 | 설정 import·호출 2 + 정의 1 + `.d.mts` 선언 1 |
| 시험 안 호출 | `rg -c partitionTestFiles app/scripts/test-pools.test.mjs` | 8 | 임시 트리 3 · 실제 트리 2 · import 등 — 캐시를 써도 결과가 같다 |
| 분류 규칙의 import | `test-pools.mjs:16` | 1 | `test-source.mjs` 하나 — 지문의 두 소스 |

### 수치 / 전칭 표현 검산

- 이 PC 재측정: 분류 1646·1643·1628ms(캐시 없음) · 시제품 첫 실행 1911ms(쓰기 포함) · 다음 424·436ms · 시험 파일 1312개 8,661,082바이트.
- vitest 1회(`acp-shadow.test.ts`): 4217·4356ms → 시제품 캐시 3129·3217·3056ms.
- "유일한 소비처": 위 전수 4줄 — 정의·선언 밖은 `vitest.config.ts` 뿐이다.

## 9. Architecture / Data & Control Flow — AS-IS → TO-BE

### AS-IS — 현재 구조와 문제 발생 경로

- 관련 V node: `MD-0298`, `AR-0298`
- 현재 책임 소유자: `scripts/test-pools.mjs` `partitionTestFiles`
- 현재 흐름: vitest → 설정 → 목록(readdir) → 파일마다 `readFileSync` + `classifyTestSource` → 프로젝트.
- 문제의 직접 원인: 바뀌지 않은 파일도 실행마다 읽고 가른다(1312개).

```text
vitest → vitest.config.ts → partitionTestFiles → readdir → readFileSync × 1312 → classify → projects
```

### TO-BE — 변경 후 목표 구조와 동작 경로

- 관련 V node: `R-01`, `AR-01`, `MD-01`
- 변경 후 책임 소유자: 같은 함수 — 캐시 도우미(`poolRulesFingerprint` · `readPoolCache` · `reusablePoolEntry` · 쓰기)를 같은 파일에 둔다.
- 변경 후 흐름: 목록 → 캐시 읽기 → 파일마다 `statSync` → 재사용 또는 읽어 가름 → 바뀌었으면 캐시 쓰기 → 프로젝트.
- 유지: 분류 규칙 · 목록 · 반환 형식 · unit 가드.

```text
vitest → vitest.config.ts → partitionTestFiles → readdir → cache(read) → stat × 1312 → (reuse | read+classify) → cache(write if changed) → projects
```

### AS-IS → TO-BE Delta

| 비교 축 | AS-IS | TO-BE | 변경 이유 | V 연결 |
|---|---|---|---|---|
| data flow | 파일마다 읽음 | 크기·시각이 같으면 사유 재사용 | 시작 비용 | R-01 / VP-01 |
| state | 없음 | 캐시 파일(D-003) | 실행 사이 보존 | AR-01 / VP-02 |
| error | 읽기 실패는 throw(그대로) | 캐시 읽기·쓰기 실패는 삼킴 | 속도만 바꾼다 | R-01 / VP-01 AC4 |
| test seam | — | 도우미 export · 선언 | UT 칸 | MD-01 / VP-03 |

### 핵심 책임 분리

| 모듈 | 책임 | 입력/출력 | 누가 부르나 |
|---|---|---|---|
| `partitionTestFiles` | 목록 · 캐시 조립 · 분류 | appDir → `{ io, unit, ioSqlite }` | `vitest.config.ts` · 시험 |
| `poolRulesFingerprint` | 지문 | 소스 문자열들 → hex | `partitionTestFiles` · UT |
| `readPoolCache` | 캐시 표 읽기 | (경로, 지문) → 파일 표 | 같다 |
| `reusablePoolEntry` | 항목 재사용 판정 | (항목, stat) → boolean | 같다 |

## 10. 계약 / 타입 / 강제 지점

| V node / pair | 계약 | SSOT | 언제 강제 — 자리 | 자리 검색 · 제외 | 핵심 | 규칙 칸 → UT 입력 칸 | 실패 의미 |
|---|---|---|---|---|---|---|---|
| MD-01 / VP-01·VP-03 | 재사용 조건 · 빈 캐시 조건 · 쓰기 조건 | `test-pools.mjs` 캐시 블록 | `partitionTestFiles` 실행마다 — `test-pools.mjs:80-177` | 아래 census · 제외 `vitest.config.ts:4,31`(값을 바꾸지 않는 import·호출) | C1 — cite D-002~D-004 · oracle AT-01 + UT | 아래 표 | 낡은 분류 · 캐시 다툼 · 분류 실패 |

| 칸 | 규칙 | UT 입력 |
|---|---|---|
| 1 | 지문 | 같은 소스 → 같은 값 · 첫 소스만 · 둘째 소스만 바뀌면 다른 값 · `['ab','c']` ≠ `['a','bc']` |
| 2 | 빈 캐시 | 파일 없음 · JSON 아님 · `version` 2 · `rules` 다름 · `files` 가 null · 배열 · 문자열 → `{}` / 맞으면 그 표 |
| 3 | 항목 재사용 | 크기·시각 같고 사유 배열 → true / 크기만 · 시각만 다름 · 사유가 배열 아님 · 항목 undefined · null · 문자열 → false |
| 4 | 쓰기 조건 | 바뀐 것 없는 두 번째 실행은 캐시 파일을 다시 쓰지 않는다(수정 시각 그대로) |

- census(시제품): `site_census.mjs --search "rg -n 'POOL_CACHE|poolRulesFingerprint|ruleSources|readPoolCache|reusablePoolEntry|writePoolCache|partitionTestFiles|mtimeMs' app/scripts app/vitest.config.ts -g '!*.test.*'" --sites app/scripts/test-pools.mjs:80-177 --excluded app/vitest.config.ts:4,app/vitest.config.ts:31` → 검색 19줄 · 운반 후보 12 · 목록 16 · 제외 2 · **미분류 0**.
- 선언 경계: §5 — 크기·시각을 보존한 내용 변경(AT-01 AC1 이 고정).
- `files` 항목의 `reasons` 는 `classifyTestSource` 의 사유 배열 그대로다 — io 판정은 `reasons.length > 0`(같은 함수의 `pool` 정의와 같다).

## 11. 구현 설계

목록 A 를 그대로 옮긴다(시제품 · prettier·eslint 0 · 보호 시험 7/7 · UT 17/17 · 시제품 게이트 PASS).

| 변경 파일 | 책임 | 변경 내용 | 테스트 seam |
|---|---|---|---|
| `app/scripts/test-pools.mjs` | 분류 캐시 | 목록 A | 도우미 export |
| `app/scripts/test-pools.d.mts` | 선언 | 새 export 4개 | 타입 |
| `app/scripts/test-pools-cache.unit.test.mjs` | UT(구현자) | §10 칸 1~4 | node:test |

### 목록 A

```diff
diff --git a/app/scripts/test-pools.d.mts b/app/scripts/test-pools.d.mts
index 31bd44115..8316bc381 100644
--- a/app/scripts/test-pools.d.mts
+++ b/app/scripts/test-pools.d.mts
@@ -11,6 +11,13 @@ export declare function classifyTestSource(
   source: string,
   relPath?: string
 ): { pool: 'io' | 'unit'; reasons: string[] }
+export declare const POOL_CACHE_FILE: string
+export declare function poolRulesFingerprint(sources: readonly string[]): string
+export declare function readPoolCache(cachePath: string, rules: string): Record<string, unknown>
+export declare function reusablePoolEntry(
+  entry: unknown,
+  stat: { size: number; mtimeMs: number }
+): boolean
 export declare function partitionTestFiles(appDir: string): {
   io: string[]
   unit: string[]
diff --git a/app/scripts/test-pools.mjs b/app/scripts/test-pools.mjs
index 169434d62..7ead521a5 100644
--- a/app/scripts/test-pools.mjs
+++ b/app/scripts/test-pools.mjs
@@ -10,8 +10,18 @@
 // 자식 프로세스·네이티브 SQLite 를 쓰는 순간 red 로 막는다 — 놓친 형태가 조용한 통과가 아니라
 // 보이는 실패가 된다(fail-closed). 순수 Node — vitest 설정 로드에서 읽힌다.
 
-import { existsSync, readdirSync, readFileSync } from 'node:fs'
-import { join, relative, resolve, sep } from 'node:path'
+import { createHash, randomUUID } from 'node:crypto'
+import {
+  existsSync,
+  mkdirSync,
+  readdirSync,
+  readFileSync,
+  renameSync,
+  rmSync,
+  statSync,
+  writeFileSync
+} from 'node:fs'
+import { dirname, join, relative, resolve, sep } from 'node:path'
 import { fileURLToPath } from 'node:url'
 import { FIXTURE, INJECTS_RUNNER, RUN_GIT, stripComments } from './test-source.mjs'
 
@@ -67,9 +77,69 @@ export function classifyTestSource(source, relPath = '') {
   return { pool: reasons.length > 0 ? 'io' : 'unit', reasons }
 }
 
+/**
+ * 분류 캐시 (0349) — vitest 는 실행마다 설정을 읽어 이 분류를 다시 한다. 시험 소스를 전부 읽는 값이 커서
+ * (0349 측정: 1312개 · 8.7MB · 1.6s) 크기와 수정 시각이 그대로인 파일은 지난 사유를 다시 쓴다. 자리는 ABI 표지
+ * (`ensure-sqlite-abi.mjs`)와 같은 폴더다. 캐시는 속도만 바꾼다 — 못 읽거나 못 쓰면 소스로 가른다.
+ */
+export const POOL_CACHE_FILE = join('node_modules', '.cache', 'orcinus-orca', 'test-pools.json')
+const POOL_CACHE_VERSION = 1
+
+/** 분류 규칙의 지문 — 규칙을 담은 소스(이 파일 · `test-source.mjs`)가 하나라도 바뀌면 캐시 전체를 버린다. */
+export function poolRulesFingerprint(sources) {
+  const hash = createHash('sha256')
+  for (const source of sources) hash.update(source).update('\0')
+  return hash.digest('hex')
+}
+
+const ruleSources = () =>
+  [import.meta.url, new URL('./test-source.mjs', import.meta.url)].map((url) =>
+    readFileSync(fileURLToPath(url), 'utf8')
+  )
+
+/** 캐시의 파일 표. 없거나 · JSON 이 아니거나 · 판이나 규칙 지문이 다르면 빈 표다. */
+export function readPoolCache(cachePath, rules) {
+  try {
+    const cache = JSON.parse(readFileSync(cachePath, 'utf8'))
+    if (cache?.version === POOL_CACHE_VERSION && cache.rules === rules && isRecord(cache.files))
+      return cache.files
+  } catch {
+    // 없음·손상 — 소스로 가른다.
+  }
+  return {}
+}
+
+const isRecord = (value) => typeof value === 'object' && value !== null && !Array.isArray(value)
+
+/** 지난 사유를 다시 쓸 수 있는가 — 크기와 수정 시각이 둘 다 같고 사유가 배열일 때만. */
+export function reusablePoolEntry(entry, stat) {
+  return (
+    isRecord(entry) &&
+    entry.size === stat.size &&
+    entry.mtimeMs === stat.mtimeMs &&
+    Array.isArray(entry.reasons)
+  )
+}
+
+function writePoolCache(cachePath, cache) {
+  const temp = `${cachePath}.${randomUUID()}.tmp`
+  try {
+    mkdirSync(dirname(cachePath), { recursive: true })
+    writeFileSync(temp, JSON.stringify(cache))
+    // 같은 폴더 안에서 바꿔 넣는다 — 동시에 읽는 vitest 는 찢어진 파일을 보지 않는다.
+    renameSync(temp, cachePath)
+  } catch {
+    try {
+      rmSync(temp, { force: true })
+    } catch {
+      // 남은 임시 파일은 다음 분류와 무관하다.
+    }
+  }
+}
+
 /**
  * `appDir` 의 세 시험 루트(`TEST_ROOTS`) 아래 `*.test.ts` 를 풀별로 가른다. 경로는 app 기준 posix(`src/…`·
- * `scripts/policy/…`), 정렬. 없는 루트는 건너뛴다.
+ * `scripts/policy/…`), 정렬. 없는 루트는 건너뛴다. 크기·수정 시각이 캐시와 같은 파일은 읽지 않는다(0349).
  * `ioSqlite` 는 io 중 `sqlite` 신호가 있는 파일 — `sqlite-serial` 모드가 따로 직렬로 둔다.
  */
 export function partitionTestFiles(appDir) {
@@ -83,14 +153,26 @@ export function partitionTestFiles(appDir) {
         .map((entry) => `${root}/${entry.split(sep).join('/')}`)
     )
     .sort()
+  const cachePath = join(appDir, POOL_CACHE_FILE)
+  const rules = poolRulesFingerprint(ruleSources())
+  const cached = readPoolCache(cachePath, rules)
+  const next = {}
+  let changed = Object.keys(cached).length !== files.length
   for (const relPath of files) {
-    const { pool, reasons } = classifyTestSource(
-      readFileSync(join(appDir, relPath), 'utf8'),
-      relPath
-    )
-    ;(pool === 'io' ? io : unit).push(relPath)
+    const path = join(appDir, relPath)
+    const stat = statSync(path)
+    const entry = cached[relPath]
+    let reasons
+    if (reusablePoolEntry(entry, stat)) reasons = entry.reasons
+    else {
+      reasons = classifyTestSource(readFileSync(path, 'utf8'), relPath).reasons
+      changed = true
+    }
+    next[relPath] = { size: stat.size, mtimeMs: stat.mtimeMs, reasons }
+    ;(reasons.length > 0 ? io : unit).push(relPath)
     if (reasons.includes('sqlite')) ioSqlite.push(relPath)
   }
+  if (changed) writePoolCache(cachePath, { version: POOL_CACHE_VERSION, rules, files: next })
   return { io, unit, ioSqlite }
 }
 
```

## 12. End-to-end 영향

- producer: `partitionTestFiles` · consumer: `vitest.config.ts` 의 `buildProjects`. 반환 형식·순서(정렬)는 같다.

| 기존 소비처 | 영향 | 회귀 |
|---|---|---|
| `vitest.config.ts` | 같은 분류 | VP-05 · IT-01 |
| `scripts/test-pools.test.mjs` 임시 트리 시험 | 임시 폴더 안에 캐시가 생기고 함께 지워진다 | VP-04 |
| `npm test` · CI | 첫 실행이 캐시를 쓴다(약 0.27초 한 번) | VP-04 |

## 13. Lifecycle / 오류 / 정리

- 생성: 첫 분류가 폴더(`mkdirSync recursive`)와 파일을 만든다. 정리: `node_modules` 를 지우면 같이 사라진다(`npm ci`).
- 오류: 캐시 읽기·쓰기 실패는 삼킨다(D-004). 시험 파일 읽기·stat 실패는 지금처럼 던진다.
- 다중 저장소 쓰기: 캐시 파일 하나 — 임시 파일을 남기고 죽으면 다음 실행과 무관한 `.tmp` 가 남는다(같은 폴더 · gitignore).

## 14. 성능 / 상한 / 최적화

- 캐시 크기: 항목 1312개 — JSON 약 150KB, 읽기·파싱 수 ms.
- 잃는 부수 효과: 크기·시각을 보존한 내용 변경을 놓친다(§5 선언 경계 · unit 가드가 막는다).
- 0348 게이트(이 PC): 목록 B ΔV2 · 채널 UT 대기 2ms 시제품에 이 캐시 시제품을 더한 트리의 전체 게이트 **477s**(변이 92 · pair 65.6s · oracle 기준 22.5s · 변이 378.9s — 핵심 생존 변이는 0348 §19-D 칸 1~8 의 대상 10개뿐). 캐시 없는 같은 측정은 623s(변이 93) 였다.

## 15. 외부 구현 포트 / 문서 계약

해당 없음.

## 16. 기존 결정·규칙과의 관계

| 기존 결정/규칙 | 출처 | 본문에서 건드리는 문장 | 결과 |
|---|---|---|---|
| 분류는 소스 신호 + unit 런타임 가드(fail-closed) | `test-pools.mjs` 머리 주석 · 0298 | §5 선언 경계 | 유지 |
| 시험 수집 루트 세 개 | 0341 AC7 · `TEST_ROOTS` | §9 목록 | 유지 |
| 생성물·캐시는 `node_modules/.cache/orcinus-orca/` | `ensure-sqlite-abi.mjs` | D-003 | 유지(같은 폴더) |

## 17. 리스크 / 트레이드오프

| 리스크 | 완화/결정 |
|---|---|
| 크기·시각을 보존한 내용 변경을 놓침 | 선언 경계 · unit 가드 · 캐시 파일을 지우면 다시 가른다 |
| 동시 쓰기 | rename · 바뀐 것이 있을 때만 쓴다 · 실패는 삼킨다 |
| 묶인 설정과 plain node 의 지문이 갈려 서로 캐시를 버림 | IT-01 마지막 단언 |

- 되돌리기 어려운 결정: 없음(캐시 파일은 지워도 된다). 신규 의존성: 없음(`node:crypto`).

## 18. 영향 받는 파일 / 문서

- `app/scripts/test-pools.mjs` · `app/scripts/test-pools.d.mts` · `app/scripts/test-pools-cache.test.mjs`(보호) · `app/scripts/test-pools-cache.integration.test.mjs`(보호) · `app/scripts/test-pools-cache.unit.test.mjs`(구현자)

## 19. 게이트와 시간 분배

### 시간 분배 (이 PC에서 측정 — 시제품 트리 전체 게이트)

| 작업 | pair 시험 | 핵심 자리 × 변이 × oracle | 합 | 예산 |
|---|---|---|---|---|
| T1 — 분류 캐시 | VP-01 0.5s · VP-02 6.0s · VP-03 0.5s · VP-04 1.2s · VP-05 3.0s | C1 16 × 0.65s = 10.4s · oracle 기준 0.7s | **23s**(실측) | 600s |

- 측정: `gate.mjs 0349 --label design-probe`(시제품 트리 · 결과 파일은 지움) — PASS · 찾은 것 0 · 변이 16 모두 red.
- VP-04 는 이 PC 의 Node 22.15.1 기준선(§8)을 피해 분류·목록 묶음만 이름으로 거른다.

### gate.json 요지

| 핵심 자리 | 파일:줄 | oracle |
|---|---|---|
| C1 | `scripts/test-pools.mjs:80-177`(목록 A 적용 뒤) | `node --test` AT-01 사본 + UT |

### 그 밖의 gate

- `app/AGENTS.md` — `node --test scripts/*.test.mjs` 는 `npm test` 와 CI 가 돈다. 구현 마지막: 전체 게이트 + `npm run lint` · `npm run typecheck`.
- 사람 실기: 없음.

## READY self-review

- [x] 사용자 결정(D-001)과 조건(속도만 · 0348 선행)을 잡았다.
- [x] AC 마다 동작 기준·보호 시험·경로가 있고, 시간은 시험이 아니라 실측으로 둔다.
- [x] AS-IS·TO-BE 가 같은 축이고 Delta 가 파일·AC 로 이어진다.
- [x] 보호 시험 원본 2파일이 `tests/` 에 있고 HEAD 에서 실패한다(AT-01 4/6 red · IT-01 red). prettier(앱 설정)·eslint 0.
- [x] census 미분류 0 · C1 원문 인용과 좁은 oracle · 규칙 칸마다 UT 입력.
- [x] 시간 분배 23초(실측) ≤ 600초 · `gate.mjs 0349 --dry-run` 정상.
- [x] 보드 후보 표에 겹치는 행 없음.

---

> **[구현자 기입]** 이하는 구현 턴에서 채운다. 절차 정본은 [`handoff-impl/SKILL.md`](../../../.agents/skills/handoff-impl/SKILL.md).

## [구현자 기입] 구현 보고 (rN)

| 필드 | 내용 |
|---|---|
| 구현 보고 | r1 · 목록 A 를 `scripts/test-pools.mjs`(캐시 블록 · `partitionTestFiles`)와 `test-pools.d.mts`(선언 4개)에 적용. 구현자 UT `scripts/test-pools-cache.unit.test.mjs`(§10 칸 1~4). 보호 시험 2파일은 첫 커밋에서 원본과 `cmp` 바이트 동일 확인 |
| 게이트 결과 | `evidence/gate/r1.md` · PASS · 4s/600s · pair 5/5 통과 · 변이 16 — red 16 · green 0. 중간 r1 실행에서 `TM-…:104-and2`(판 검사 누락) 생존 → UT 칸 2 `version 2` 입력을 파일 있는 표로 바꿔 닫음 |
| 설계 대비 차이 | 없음 — 목록 A 그대로. 대체물 없음. 축별 실패 모드(§5): 만료 — 크기·시각 보존 내용 변경은 선언 경계(AT-01이 고정). 공유 — 여러 vitest 가 같은 캐시를 쓰며 rename 으로 교체, 마지막 쓰기가 이기고 내용은 같다. 재진입 — 읽는 쪽은 완전한 파일만 본다. 무효화 — 규칙 지문 불일치는 전체 무효화(AC3). AC 확인: AC1~AC5=VP-01, AC6=VP-02 |
| Product/UX 파생 검토 | 해당 없음 — 사용자 대면 문자열·상태 없음. 캐시 실패는 삼키고 분류만 바뀌지 않는다 |
| 발견 | (1) 환경: `app/node_modules` 미설치면 VP-02·VP-05 가 red(vitest 미설치) → `ELECTRON_SKIP_BINARY_DOWNLOAD=1 npm ci --ignore-scripts` 뒤 green. 환경 서명, 코드 무관. (2) §8 의 "HEAD 에서도 red 2건" 기준선은 이번 환경(Node 22.23.5)에서 재현되지 않음 — `scripts/test-pools.test.mjs` 67/67 pass. (3) 범위 밖 발견 없음 |

- 테스트 파일 규칙: 신규 UT 는 `node:test`(시험 파일 시간 예산·호스트 격리 대상 아님 — 임시 폴더만 쓰고 지움). 보호 시험은 수정하지 않음.
- CI: 이 PC 에서 `npm run typecheck`·`npx eslint`(변경 파일)·`prettier --check`(UT 포함) 통과. `scripts/test-pools.test.mjs` 67/67. push 뒤 ci.yml 결과는 검증자가 확인.
- 대상 커밋: `2d20042`(r1) — PR 브랜치 해시, `main` 미병합 (verify 1 기입)

---

## [검증자 기입] 파생 이슈

| # | 이슈 | 출처 | 처리 | 상태 |
|---|---|---|---|---|
| 1 | UT 칸 2 임시 폴더를 지우지 않음(시험 위생) | [verify 1](verify.md) D1 | 불필요(근거) — 판정·AC 무관 | 기록 |
