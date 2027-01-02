# gate 0354 · verify1 — **PASS**

| 항목 | 값 |
|---|---|
| 종류 | verify |
| head · 이번 라운드 기준 | `fcb6acb4` · `855d326b` |
| 경과 / 예산 | 49s / 600s |
| 보호 시험 | 5/5 동일 |
| pair | 7/7 통과 |
| 변이 | 39개 — red 39 · green 0 · SKIP 0 |
| 전체 CI | 이 게이트 밖 — GitHub Actions(ci.yml) 결과로 확인한다 |

## 찾은 것

없음

## pair

| pair | level | 결과 | 시간 | 요약 |
|---|---|---|---|---|
| VP-08 | UT | pass | 1.0s | vitest 31 passed (31) |
| VP-06 | IT | pass | 2.6s | vitest 20 passed (20) |
| VP-04 | ST | pass | 1.4s | vitest 138 passed (138) |
| VP-05 | ST | pass | 1.4s | vitest 183 passed (183) |
| VP-01 | AT | pass | 1.7s | vitest 4 passed (4) |
| VP-03 | AT | pass | 5.4s | vitest 14 passed | 5 skipped (19) |
| VP-02 | AT | pass | 0.6s | vitest 3 passed (3) |

## 변이

| ID | 출처 | 자리 | 결과 | 시간 | 요약 |
|---|---|---|---|---|---|
| M1 | registered | - | red | 0.8s | Duration  398ms (transform 365ms, setup 171ms, import 352ms, tests 0ms, environment 1ms) |
| M2 | registered | - | red | 0.7s | Duration  323ms (transform 297ms, setup 148ms, import 270ms, tests 0ms, environment 0ms) |
| M3 | registered | - | red | 0.7s | Duration  318ms (transform 281ms, setup 140ms, import 260ms, tests 0ms, environment 0ms) |
| M4 | registered | - | red | 0.7s | vitest 1 failed \| 10 passed \| 3 skipped (15) |
| M5 | registered | - | red | 0.7s | Duration  338ms (transform 295ms, setup 113ms, import 304ms, tests 0ms, environment 0ms) |
| M6 | registered | - | red | 0.7s | Duration  330ms (transform 284ms, setup 137ms, import 278ms, tests 0ms, environment 0ms) |
| TM-session-runtime.ts:175-if1 | term | C1 | red | 0.7s | vitest 1 failed \| 9 passed \| 1 skipped (15) |
| TM-session-runtime.ts:185-if1 | term | C1 | red | 3.7s | vitest 1 failed \| 4 passed \| 4 skipped (15) |
| TM-session-runtime.ts:191-if1 | term | C1 | red | 0.7s | vitest 1 failed \| 10 passed (15) |
| TM-session-runtime.ts:195-if1 | term | C1 | red | 0.7s | vitest 1 failed \| 7 passed \| 5 skipped (15) |
| TM-session-runtime.ts:219-candidate1 | term | C1 | red | 0.7s | Duration  352ms (transform 346ms, setup 177ms, import 298ms, tests 0ms, environment 0ms) |
| TM-session-runtime.ts:220-candidate1 | term | C1 | red | 0.7s | vitest 1 failed (15) |
| TM-session-runtime.ts:221-candidate1 | term | C1 | red | 0.6s | vitest 1 failed (15) |
| TM-session-runtime.ts:222-candidate1 | term | C1 | red | 0.9s | Duration  547ms (transform 336ms, setup 148ms, import 306ms, tests 0ms, environment 0ms) |
| TM-session-runtime.ts:223-spread1 | term | C1 | red | 0.7s | vitest 1 failed (15) |
| TM-session-runtime.ts:223-ternary2 | term | C1 | red | 0.6s | vitest 1 failed \| 3 passed \| 6 skipped (15) |
| TM-session-runtime.ts:223-ternary3 | term | C1 | red | 0.7s | Duration  324ms (transform 298ms, setup 146ms, import 271ms, tests 0ms, environment 0ms) |
| TM-session-runtime.ts:298-if1 | term | C2 | red | 0.7s | Duration  314ms (transform 287ms, setup 141ms, import 263ms, tests 0ms, environment 0ms) |
| TM-session-runtime.ts:300-if1 | term | C2 | red | 0.7s | Duration  329ms (transform 304ms, setup 142ms, import 285ms, tests 0ms, environment 0ms) |
| TM-session-runtime.ts:870-if1 | term | C4 | red | 0.7s | vitest 1 failed \| 6 passed \| 5 skipped (15) |
| TM-session-runtime.ts:870-or2 | term | C4 | red | 0.8s | vitest 1 failed \| 7 passed \| 5 skipped (15) |
| TM-session-runtime.ts:870-or3 | term | C4 | red | 0.7s | vitest 1 failed \| 5 passed \| 6 skipped (15) |
| TM-session-runtime.ts:871-if1 | term | C4 | red | 0.7s | Duration  347ms (transform 298ms, setup 142ms, import 301ms, tests 0ms, environment 0ms) |
| TM-session-runtime.ts:871-if2 | term | C4 | red | 0.8s | vitest 1 failed \| 14 passed (15) |
| TM-session-runtime.ts:978-nullish1 | term | C5 | red | 0.8s | vitest 1 failed \| 14 passed (15) |
| TM-session-runtime.ts:978-nullish2 | term | C5 | red | 0.7s | vitest 1 failed \| 14 passed (15) |
| TM-session-runtime.ts:1026-ternary1 | term | C6 | red | 0.7s | vitest 1 failed \| 12 passed (15) |
| TM-session-runtime.ts:1026-ternary2 | term | C6 | red | 0.7s | vitest 1 failed \| 9 passed \| 4 skipped (15) |
| TM-session-runtime.ts:1027-spread1 | term | C6 | red | 0.7s | vitest 1 failed \| 8 passed \| 5 skipped (15) |
| TM-session-runtime.ts:1027-candidate2 | term | C6 | red | 0.6s | vitest 1 failed \| 10 passed \| 3 skipped (15) |
| TM-acp-session-state.ts:74-if1 | term | C7 | red | 0.7s | vitest 1 failed \| 13 passed (25) |
| TM-acp-session-state.ts:74-and2 | term | C7 | red | 0.7s | vitest 1 failed \| 15 passed (25) |
| TM-acp-session-state.ts:75-and1 | term | C7 | red | 0.8s | vitest 1 failed \| 15 passed (25) |
| TM-acp-session-state.ts:76-and1 | term | C7 | red | 0.7s | vitest 1 failed \| 14 passed (25) |
| TM-turn-coordinator.ts:469-if1 | term | C8 | red | 0.8s | Duration  374ms (transform 360ms, setup 159ms, import 338ms, tests 0ms, environment 0ms) |
| TM-turn-coordinator.ts:469-if2 | term | C8 | red | 0.7s | Duration  310ms (transform 273ms, setup 126ms, import 272ms, tests 0ms, environment 0ms) |
| TM-turn-coordinator.ts:469-and3 | term | C8 | red | 0.7s | vitest 1 failed \| 7 passed (9) |
| TM-turn-coordinator.ts:469-and4 | term | C8 | red | 0.7s | Duration  334ms (transform 314ms, setup 138ms, import 306ms, tests 0ms, environment 0ms) |
| TM-turn-coordinator.ts:528-if1 | term | C9 | red | 0.7s | vitest 1 failed \| 8 passed (9) |
