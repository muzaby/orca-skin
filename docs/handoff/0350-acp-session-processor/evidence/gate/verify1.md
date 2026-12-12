# gate 0350 · verify1 — **PASS**

| 항목 | 값 |
|---|---|
| 종류 | verify |
| head · 이번 라운드 기준 | `5afe82f6` · `70ed8358` |
| 경과 / 예산 | 66s / 600s |
| 보호 시험 | 4/4 동일 |
| pair | 8/8 통과 |
| 변이 | 39개 — red 39 · green 0 · SKIP 0 |
| 전체 CI | 이 게이트 밖 — GitHub Actions(ci.yml) 결과로 확인한다 |

## 찾은 것

없음

## pair

| pair | level | 결과 | 시간 | 요약 |
|---|---|---|---|---|
| VP-05 | UT | pass | 0.8s | vitest 8 passed (8) |
| VP-06 | UT | pass | 0.9s | vitest 26 passed (26) |
| VP-04 | IT | pass | 1.0s | vitest 2 passed (2) |
| VP-07 | IT | pass | 1.0s | vitest 98 passed (98) |
| VP-08 | IT | pass | 2.8s | vitest 59 passed (59) |
| VP-03 | ST | pass | 0.9s | vitest 11 passed (11) |
| VP-01 | AT | pass | 1.4s | vitest 3 passed (3) |
| VP-02 | AT | pass | 0.7s | vitest 3 passed (3) |

## 변이

| ID | 출처 | 자리 | 결과 | 시간 | 요약 |
|---|---|---|---|---|---|
| M1 | registered | - | red | 0.9s | vitest 1 failed \| 2 passed (13) |
| M2 | registered | - | red | 0.9s | vitest 1 failed (13) |
| TM-acp-session-state.ts:35-if1 | term | C1 | red | 0.7s | vitest 5 failed \| 3 passed (8) |
| TM-acp-session-state.ts:36-if1 | term | C1 | red | 0.7s | vitest 4 failed \| 4 passed (8) |
| TM-acp-session-state.ts:36-and2 | term | C1 | red | 0.8s | vitest 1 failed \| 7 passed (8) |
| TM-acp-session-state.ts:36-and3 | term | C1 | red | 1.3s | vitest 1 failed \| 7 passed (8) |
| TM-session-runtime.ts:315-or1 | term | C2 | red | 0.9s | Duration  422ms (transform 340ms, setup 184ms, import 337ms, tests 0ms, environment 0ms) |
| TM-session-runtime.ts:315-or2 | term | C2 | red | 0.9s | vitest 1 failed \| 10 passed (13) |
| TM-session-runtime.ts:411-or1 | term | C2 | red | 0.9s | vitest 1 failed \| 3 passed (13) |
| TM-session-runtime.ts:412-or1 | term | C2 | red | 0.9s | vitest 1 failed \| 2 passed (13) |
| TM-session-runtime.ts:411-and2 | term | C2 | red | 0.9s | vitest 1 failed \| 4 passed (13) |
| TM-session-runtime.ts:411-and3 | term | C2 | red | 1.0s | vitest 1 failed \| 4 passed (13) |
| TM-session-runtime.ts:664-if1 | term | C2 | red | 4.0s | vitest 1 failed \| 4 passed (13) |
| TM-session-runtime.ts:704-or1 | term | C2 | red | 4.0s | vitest 1 failed \| 3 passed (13) |
| TM-session-runtime.ts:704-or2 | term | C2 | red | 4.0s | vitest 1 failed \| 7 passed (13) |
| TM-session-runtime.ts:704-and3 | term | C2 | red | 0.9s | vitest 1 failed \| 6 passed (13) |
| TM-session-runtime.ts:704-and4 | term | C2 | red | 0.9s | vitest 1 failed \| 7 passed (13) |
| TM-session-runtime.ts:711-if1 | term | C2 | red | 0.9s | vitest 1 failed \| 2 passed (13) |
| TM-session-runtime.ts:711-and2 | term | C2 | red | 1.0s | vitest 1 failed \| 3 passed (13) |
| TM-session-runtime.ts:711-and3 | term | C2 | red | 3.9s | vitest 1 failed \| 3 passed (13) |
| TM-session-runtime.ts:742-if1 | term | C2 | red | 1.0s | vitest 1 failed \| 9 passed (13) |
| TM-session-runtime.ts:759-if1 | term | C2 | red | 3.9s | vitest 1 failed \| 2 passed (13) |
| TM-session-runtime.ts:824-if1 | term | C2 | red | 0.9s | vitest 1 failed \| 10 passed (13) |
| TM-session-runtime.ts:824-or2 | term | C2 | red | 0.9s | vitest 1 failed \| 12 passed (13) |
| TM-session-runtime.ts:824-or3 | term | C2 | red | 1.0s | vitest 1 failed \| 10 passed (13) |
| TM-session-runtime.ts:969-candidate1 | term | C2 | red | 0.9s | vitest 1 failed \| 11 skipped (13) |
| TM-session-runtime.ts:971-if1 | term | C2 | red | 0.8s | vitest 1 failed (13) |
| TM-session-runtime.ts:971-if2 | term | C2 | red | 0.9s | vitest 1 failed \| 1 passed \| 11 skipped (13) |
| TM-session-runtime.ts:1013-or1 | term | C2 | red | 1.0s | vitest 1 failed \| 10 passed (13) |
| TM-session-runtime.ts:1014-or1 | term | C2 | red | 1.0s | vitest 1 failed \| 11 passed (13) |
| TM-session-runtime.ts:1015-or1 | term | C2 | red | 0.9s | vitest 1 failed \| 10 passed (13) |
| TM-post-turn.ts:58-and1 | term | C3 | red | 0.9s | vitest 1 failed \| 25 passed (26) |
| TM-post-turn.ts:58-and2 | term | C3 | red | 0.7s | vitest 1 failed \| 25 passed (26) |
| TM-post-turn.ts:58-and3 | term | C3 | red | 0.7s | vitest 1 failed \| 25 passed (26) |
| TM-post-turn.ts:58-or4 | term | C3 | red | 0.8s | vitest 1 failed \| 25 passed (26) |
| TM-post-turn.ts:58-or5 | term | C3 | red | 0.8s | vitest 1 failed \| 25 passed (26) |
| TM-post-turn.ts:102-if1 | term | C4 | red | 1.4s | vitest 1 failed \| 1 passed (3) |
| TM-post-turn.ts:102-if2 | term | C4 | red | 1.2s | vitest 1 failed (3) |
| TM-post-turn.ts:134-and1 | term | C4 | red | 1.3s | vitest 1 failed \| 1 passed (3) |
