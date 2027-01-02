# gate 0361 · verify1 — **PASS**

| 항목 | 값 |
|---|---|
| 종류 | verify |
| head · 이번 라운드 기준 | `ef1eb437` · `57d39f89` |
| 경과 / 예산 | 12s / 600s |
| 보호 시험 | 4/4 동일 |
| pair | 4/4 통과 |
| 변이 | 6개 — red 6 · green 0 · SKIP 0 |
| 전체 CI | 이 게이트 밖 — GitHub Actions(ci.yml) 결과로 확인한다 |

## 찾은 것

없음

## pair

| pair | level | 결과 | 시간 | 요약 |
|---|---|---|---|---|
| VP-04 | UT | pass | 1.6s | vitest 23 passed (23) |
| VP-02 | IT | pass | 0.8s | vitest 19 passed (19) |
| VP-03 | ST | pass | 1.0s | vitest 30 passed (30) |
| VP-01 | AT | pass | 0.7s | vitest 3 passed (3) |

## 변이

| ID | 출처 | 자리 | 결과 | 시간 | 요약 |
|---|---|---|---|---|---|
| M1 | registered | - | red | 0.7s | vitest 1 failed (2) |
| M2 | registered | - | red | 0.8s | vitest 1 failed \| 1 passed (2) |
| M3 | registered | - | red | 0.8s | vitest 1 failed (3) |
| M4 | registered | - | red | 0.8s | vitest 1 failed (3) |
| TM-lifecycle-emitter.ts:45-if1 | term | C1 | red | 0.8s | Duration  329ms (transform 225ms, setup 189ms, import 194ms, tests 0ms, environment 0ms) |
| TM-lifecycle-emitter.ts:46-if1 | term | C1 | red | 0.8s | Duration  330ms (transform 210ms, setup 171ms, import 193ms, tests 0ms, environment 0ms) |
