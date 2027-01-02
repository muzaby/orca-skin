# gate 0354 · verify2 — **PASS**

| 항목 | 값 |
|---|---|
| 종류 | verify |
| head · 이번 라운드 기준 | `79eb2b74` · `fcb6acb4` |
| 경과 / 예산 | 63s / 600s |
| 보호 시험 | 5/5 동일 |
| pair | 8/8 통과 |
| 변이 | 39개 — red 39 · green 0 · SKIP 0 |
| 전체 CI | 이 게이트 밖 — GitHub Actions(ci.yml) 결과로 확인한다 |

## 찾은 것

없음

## pair

| pair | level | 결과 | 시간 | 요약 |
|---|---|---|---|---|
| VP-08 | UT | pass | 1.1s | vitest 31 passed (31) |
| VP-06 | IT | pass | 2.6s | vitest 20 passed (20) |
| VP-04 | ST | pass | 1.5s | vitest 138 passed (138) |
| VP-05 | ST | pass | 1.6s | vitest 183 passed (183) |
| VP-01 | AT | pass | 1.9s | vitest 4 passed (4) |
| VP-03 | AT | pass | 5.6s | vitest 14 passed | 5 skipped (19) |
| VP-02 | AT | pass | 0.7s | vitest 3 passed (3) |
| VP-07 | AT | pass | 2.4s | vitest 77 passed (77) |

## 변이

| ID | 출처 | 자리 | 결과 | 시간 | 요약 |
|---|---|---|---|---|---|
| M1 | registered | - | red | 1.0s | Duration  446ms (transform 410ms, setup 186ms, import 396ms, tests 0ms, environment 0ms) |
| M2 | registered | - | red | 0.9s | Duration  432ms (transform 397ms, setup 204ms, import 357ms, tests 0ms, environment 0ms) |
| M3 | registered | - | red | 0.9s | Duration  428ms (transform 404ms, setup 192ms, import 366ms, tests 0ms, environment 0ms) |
| M4 | registered | - | red | 1.0s | vitest 1 failed \| 10 passed \| 3 skipped (15) |
| M5 | registered | - | red | 0.9s | Duration  478ms (transform 437ms, setup 194ms, import 421ms, tests 0ms, environment 0ms) |
| M6 | registered | - | red | 0.9s | Duration  418ms (transform 394ms, setup 198ms, import 342ms, tests 0ms, environment 0ms) |
| TM-session-runtime.ts:175-if1@verify1 | regression | - | red | 0.9s | vitest 1 failed \| 10 passed (15) |
| TM-session-runtime.ts:185-if1@verify1 | regression | - | red | 3.9s | vitest 1 failed \| 4 passed \| 4 skipped (15) |
| TM-session-runtime.ts:191-if1@verify1 | regression | - | red | 0.9s | vitest 1 failed \| 10 passed (15) |
| TM-session-runtime.ts:195-if1@verify1 | regression | - | red | 0.9s | vitest 1 failed \| 8 passed \| 4 skipped (15) |
| TM-session-runtime.ts:219-candidate1@verify1 | regression | - | red | 0.9s | Duration  426ms (transform 368ms, setup 183ms, import 342ms, tests 0ms, environment 0ms) |
| TM-session-runtime.ts:220-candidate1@verify1 | regression | - | red | 0.9s | Duration  448ms (transform 414ms, setup 221ms, import 355ms, tests 0ms, environment 0ms) |
| TM-session-runtime.ts:221-candidate1@verify1 | regression | - | red | 1.0s | vitest 1 failed (15) |
| TM-session-runtime.ts:222-candidate1@verify1 | regression | - | red | 0.9s | vitest 1 failed (15) |
| TM-session-runtime.ts:223-spread1@verify1 | regression | - | red | 0.9s | Duration  428ms (transform 385ms, setup 177ms, import 363ms, tests 0ms, environment 0ms) |
| TM-session-runtime.ts:223-ternary2@verify1 | regression | - | red | 0.9s | vitest 1 failed \| 3 passed \| 6 skipped (15) |
| TM-session-runtime.ts:223-ternary3@verify1 | regression | - | red | 0.9s | Duration  436ms (transform 398ms, setup 186ms, import 373ms, tests 0ms, environment 0ms) |
| TM-session-runtime.ts:298-if1@verify1 | regression | - | red | 1.0s | Duration  456ms (transform 389ms, setup 169ms, import 415ms, tests 0ms, environment 0ms) |
| TM-session-runtime.ts:300-if1@verify1 | regression | - | red | 1.0s | Duration  546ms (transform 487ms, setup 243ms, import 443ms, tests 0ms, environment 0ms) |
| TM-session-runtime.ts:870-if1@verify1 | regression | - | red | 1.0s | vitest 1 failed \| 5 passed \| 6 skipped (15) |
| TM-session-runtime.ts:870-or2@verify1 | regression | - | red | 0.9s | vitest 1 failed \| 9 passed \| 3 skipped (15) |
| TM-session-runtime.ts:870-or3@verify1 | regression | - | red | 0.9s | vitest 1 failed \| 5 passed \| 6 skipped (15) |
| TM-session-runtime.ts:871-if1@verify1 | regression | - | red | 0.9s | Duration  445ms (transform 391ms, setup 188ms, import 378ms, tests 0ms, environment 0ms) |
| TM-session-runtime.ts:871-if2@verify1 | regression | - | red | 1.1s | vitest 1 failed \| 14 passed (15) |
| TM-session-runtime.ts:978-nullish1@verify1 | regression | - | red | 1.0s | vitest 1 failed \| 14 passed (15) |
| TM-session-runtime.ts:978-nullish2@verify1 | regression | - | red | 1.0s | vitest 1 failed \| 14 passed (15) |
| TM-session-runtime.ts:1026-ternary1@verify1 | regression | - | red | 0.9s | vitest 1 failed \| 12 passed (15) |
| TM-session-runtime.ts:1026-ternary2@verify1 | regression | - | red | 1.0s | Duration  524ms (transform 447ms, setup 203ms, import 432ms, tests 0ms, environment 0ms) |
| TM-session-runtime.ts:1027-spread1@verify1 | regression | - | red | 1.0s | vitest 1 failed \| 9 passed \| 4 skipped (15) |
| TM-session-runtime.ts:1027-candidate2@verify1 | regression | - | red | 1.0s | vitest 1 failed \| 6 passed (15) |
| TM-acp-session-state.ts:74-if1@verify1 | regression | - | red | 0.9s | vitest 1 failed \| 13 passed (25) |
| TM-acp-session-state.ts:74-and2@verify1 | regression | - | red | 0.9s | vitest 1 failed \| 15 passed (25) |
| TM-acp-session-state.ts:75-and1@verify1 | regression | - | red | 0.9s | vitest 1 failed \| 15 passed (25) |
| TM-acp-session-state.ts:76-and1@verify1 | regression | - | red | 0.9s | vitest 1 failed \| 14 passed (25) |
| TM-turn-coordinator.ts:469-if1@verify1 | regression | - | red | 0.9s | Duration  455ms (transform 416ms, setup 171ms, import 401ms, tests 0ms, environment 0ms) |
| TM-turn-coordinator.ts:469-if2@verify1 | regression | - | red | 1.0s | Duration  464ms (transform 446ms, setup 195ms, import 441ms, tests 0ms, environment 0ms) |
| TM-turn-coordinator.ts:469-and3@verify1 | regression | - | red | 1.0s | vitest 1 failed \| 7 passed (9) |
| TM-turn-coordinator.ts:469-and4@verify1 | regression | - | red | 0.9s | Duration  443ms (transform 413ms, setup 185ms, import 409ms, tests 0ms, environment 0ms) |
| TM-turn-coordinator.ts:528-if1@verify1 | regression | - | red | 0.9s | vitest 1 failed \| 8 passed (9) |
