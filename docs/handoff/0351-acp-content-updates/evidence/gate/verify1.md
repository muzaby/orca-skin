# gate 0351 · verify1 — **PASS**

| 항목 | 값 |
|---|---|
| 종류 | verify |
| head · 이번 라운드 기준 | `c68d38f1` · `60305a01` |
| 경과 / 예산 | 101s / 600s |
| 보호 시험 | 6/6 동일 |
| pair | 9/9 통과 |
| 변이 | 111개 — red 111 · green 0 · SKIP 0 |
| 전체 CI | 이 게이트 밖 — GitHub Actions(ci.yml) 결과로 확인한다 |

## 찾은 것

없음

## pair

| pair | level | 결과 | 시간 | 요약 |
|---|---|---|---|---|
| VP-06 | UT | pass | 0.6s | vitest 8 passed (8) |
| VP-07 | UT | pass | 0.6s | vitest 41 passed (41) |
| VP-08 | UT | pass | 0.8s | vitest 58 passed (58) |
| VP-05 | IT | pass | 0.8s | vitest 23 passed (23) |
| VP-09 | IT | pass | 0.8s | vitest 1 passed (1) |
| VP-04 | ST | pass | 0.8s | vitest 17 passed (17) |
| VP-01 | AT | pass | 5.1s | vitest 7 passed (7) |
| VP-02 | AT | pass | 1.3s | Duration  777ms (transform 943ms, setup 166ms, import 1.15s, tests 0ms, environment 0ms) |
| VP-03 | AT | pass | 0.7s | vitest 3 passed (3) |

## 변이

| ID | 출처 | 자리 | 결과 | 시간 | 요약 |
|---|---|---|---|---|---|
| M1 | registered | - | red | 0.6s | vitest 1 failed (11) |
| M2 | registered | - | red | 0.7s | vitest 1 failed (4) |
| M3 | registered | - | red | 0.6s | vitest 1 failed \| 4 passed (11) |
| M4 | registered | - | red | 0.7s | vitest 1 failed \| 3 passed (11) |
| M5 | registered | - | red | 0.7s | vitest 1 failed \| 6 passed (11) |
| M6 | registered | - | red | 1.8s | vitest 1 failed (3) |
| M7 | registered | - | red | 0.9s | vitest 1 failed (1) |
| TM-acp-content.ts:57-nullish1 | term | C1 | red | 0.7s | vitest 4 failed \| 15 passed (19) |
| TM-acp-content.ts:57-nullish2 | term | C1 | red | 0.7s | vitest 4 failed \| 15 passed (19) |
| TM-acp-content.ts:66-ternary1 | term | C1 | red | 0.6s | vitest 10 failed \| 9 passed (19) |
| TM-acp-content.ts:66-ternary2 | term | C1 | red | 0.6s | vitest 7 failed \| 12 passed (19) |
| TM-acp-content.ts:70-ternary1 | term | C1 | red | 0.7s | vitest 5 failed \| 14 passed (19) |
| TM-acp-content.ts:70-ternary2 | term | C1 | red | 0.8s | vitest 7 failed \| 12 passed (19) |
| TM-acp-content.ts:70-spread3 | term | C1 | red | 0.8s | vitest 7 failed \| 12 passed (19) |
| TM-acp-content.ts:70-candidate4 | term | C1 | red | 0.8s | vitest 7 failed \| 12 passed (19) |
| TM-acp-content.ts:77-if1 | term | C1 | red | 0.8s | vitest 1 failed \| 18 passed (19) |
| TM-acp-content.ts:78-if1 | term | C1 | red | 0.7s | vitest 3 failed \| 16 passed (19) |
| TM-acp-content.ts:78-or2 | term | C1 | red | 0.7s | vitest 1 failed \| 18 passed (19) |
| TM-acp-content.ts:78-or3 | term | C1 | red | 0.8s | vitest 1 failed \| 18 passed (19) |
| TM-acp-content.ts:79-if1 | term | C1 | red | 0.7s | vitest 2 failed \| 17 passed (19) |
| TM-acp-content.ts:80-if1 | term | C1 | red | 0.6s | vitest 2 failed \| 17 passed (19) |
| TM-acp-content.ts:84-nullish1 | term | C1 | red | 0.7s | vitest 1 failed \| 18 passed (19) |
| TM-acp-content.ts:84-nullish2 | term | C1 | red | 0.6s | vitest 1 failed \| 18 passed (19) |
| TM-acp-content.ts:103-ternary1 | term | C1 | red | 0.6s | vitest 5 failed \| 14 passed (19) |
| TM-acp-content.ts:103-ternary2 | term | C1 | red | 0.7s | vitest 7 failed \| 12 passed (19) |
| TM-acp-content.ts:108-if1 | term | C1 | red | 0.6s | vitest 3 failed \| 16 passed (19) |
| TM-acp-content.ts:111-nullish1 | term | C1 | red | 0.7s | vitest 1 failed \| 18 passed (19) |
| TM-acp-content.ts:111-nullish2 | term | C1 | red | 0.6s | vitest 2 failed \| 17 passed (19) |
| TM-acp-content.ts:111-nullish3 | term | C1 | red | 0.7s | vitest 1 failed \| 18 passed (19) |
| TM-acp-content.ts:113-candidate1 | term | C1 | red | 0.6s | vitest 5 failed \| 14 passed (19) |
| TM-acp-content.ts:113-candidate2 | term | C1 | red | 0.6s | vitest 4 failed \| 15 passed (19) |
| TM-acp-content.ts:113-spread3 | term | C1 | red | 0.6s | vitest 4 failed \| 15 passed (19) |
| TM-acp-content.ts:113-ternary4 | term | C1 | red | 0.6s | vitest 1 failed \| 18 passed (19) |
| TM-acp-content.ts:113-ternary5 | term | C1 | red | 0.6s | vitest 4 failed \| 15 passed (19) |
| TM-acp-content.ts:127-ternary1 | term | C1 | red | 0.7s | vitest 12 failed \| 7 passed (19) |
| TM-acp-content.ts:127-ternary2 | term | C1 | red | 0.7s | vitest 6 failed \| 13 passed (19) |
| TM-acp-content.ts:129-nullish1 | term | C1 | red | 0.6s | vitest 3 failed \| 16 passed (19) |
| TM-acp-content.ts:129-nullish2 | term | C1 | red | 0.6s | vitest 2 failed \| 17 passed (19) |
| TM-acp-content.ts:131-if1 | term | C1 | red | 0.7s | vitest 9 failed \| 10 passed (19) |
| TM-acp-content.ts:138-nullish1 | term | C1 | red | 0.7s | vitest 1 failed \| 18 passed (19) |
| TM-acp-content.ts:138-nullish2 | term | C1 | red | 0.7s | vitest 2 failed \| 17 passed (19) |
| TM-acp-content.ts:146-ternary1 | term | C1 | red | 0.6s | vitest 2 failed \| 17 passed (19) |
| TM-acp-content.ts:146-ternary2 | term | C1 | red | 0.8s | vitest 9 failed \| 10 passed (19) |
| TM-acp-content.ts:149-ternary1 | term | C1 | red | 0.7s | vitest 2 failed \| 17 passed (19) |
| TM-acp-content.ts:149-ternary2 | term | C1 | red | 0.6s | vitest 9 failed \| 10 passed (19) |
| TM-acp-content.ts:195-if1 | term | C1 | red | 0.6s | vitest 2 failed \| 17 passed (19) |
| TM-acp-content.ts:195-and2 | term | C1 | red | 0.6s | vitest 6 failed \| 13 passed (19) |
| TM-acp-content.ts:195-and3 | term | C1 | red | 0.6s | vitest 1 failed \| 18 passed (19) |
| TM-acp-content.ts:219-ternary1 | term | C1 | red | 0.6s | vitest 1 failed \| 18 passed (19) |
| TM-acp-content.ts:219-ternary2 | term | C1 | red | 0.7s | vitest 1 failed \| 18 passed (19) |
| TM-acp-content.ts:222-ternary1 | term | C1 | red | 0.7s | vitest 5 failed \| 14 passed (19) |
| TM-acp-content.ts:222-ternary2 | term | C1 | red | 0.6s | vitest 2 failed \| 17 passed (19) |
| TM-acp-content.ts:224-ternary1 | term | C1 | red | 0.7s | vitest 5 failed \| 14 passed (19) |
| TM-acp-content.ts:224-ternary2 | term | C1 | red | 0.7s | vitest 2 failed \| 17 passed (19) |
| TM-acp-content.ts:275-if1 | term | C1 | red | 0.7s | vitest 3 failed \| 16 passed (19) |
| TM-acp-content.ts:275-candidate2 | term | C1 | red | 0.7s | vitest 3 failed \| 16 passed (19) |
| TM-acp-content.ts:275-spread3 | term | C1 | red | 0.8s | vitest 3 failed \| 16 passed (19) |
| TM-acp-content.ts:278-candidate1 | term | C1 | red | 0.8s | vitest 2 failed \| 17 passed (19) |
| TM-acp-content.ts:279-candidate1 | term | C1 | red | 0.7s | vitest 2 failed \| 17 passed (19) |
| TM-acp-content.ts:280-spread1 | term | C1 | red | 0.7s | vitest 1 failed \| 18 passed (19) |
| TM-acp-content.ts:281-candidate1 | term | C1 | red | 0.7s | vitest 2 failed \| 17 passed (19) |
| TM-acp-content.ts:280-ternary2 | term | C1 | red | 0.7s | vitest 2 failed \| 17 passed (19) |
| TM-acp-content.ts:280-ternary3 | term | C1 | red | 0.8s | vitest 1 failed \| 18 passed (19) |
| TM-acp-content.ts:289-if1 | term | C1 | red | 0.7s | vitest 2 failed \| 17 passed (19) |
| TM-acp-content.ts:293-candidate1 | term | C1 | red | 0.7s | vitest 2 failed \| 17 passed (19) |
| TM-acp-content.ts:294-spread1 | term | C1 | red | 0.8s | vitest 2 failed \| 17 passed (19) |
| TM-acp-content.ts:297-spread1 | term | C1 | red | 0.7s | vitest 2 failed \| 17 passed (19) |
| TM-acp-content.ts:300-spread1 | term | C1 | red | 0.7s | vitest 2 failed \| 17 passed (19) |
| TM-acp-content.ts:294-ternary2 | term | C1 | red | 0.8s | vitest 1 failed \| 18 passed (19) |
| TM-acp-content.ts:294-ternary3 | term | C1 | red | 0.8s | vitest 2 failed \| 17 passed (19) |
| TM-acp-content.ts:297-ternary2 | term | C1 | red | 0.7s | vitest 1 failed \| 18 passed (19) |
| TM-acp-content.ts:297-ternary3 | term | C1 | red | 0.8s | vitest 2 failed \| 17 passed (19) |
| TM-acp-content.ts:300-ternary2 | term | C1 | red | 0.7s | vitest 1 failed \| 18 passed (19) |
| TM-acp-content.ts:300-ternary3 | term | C1 | red | 0.8s | vitest 2 failed \| 17 passed (19) |
| TM-acp-content.ts:331-candidate1 | term | C1 | red | 0.7s | vitest 2 failed \| 17 passed (19) |
| TM-acp-content.ts:332-candidate1 | term | C1 | red | 0.8s | vitest 2 failed \| 17 passed (19) |
| TM-acp-content.ts:333-spread1 | term | C1 | red | 0.7s | vitest 2 failed \| 17 passed (19) |
| TM-acp-content.ts:333-ternary2 | term | C1 | red | 0.7s | vitest 1 failed \| 18 passed (19) |
| TM-acp-content.ts:333-ternary3 | term | C1 | red | 0.7s | vitest 2 failed \| 17 passed (19) |
| TM-acp-content.ts:338-candidate1 | term | C1 | red | 0.8s | vitest 2 failed \| 17 passed (19) |
| TM-acp-content.ts:339-spread1 | term | C1 | red | 0.7s | vitest 2 failed \| 17 passed (19) |
| TM-acp-content.ts:340-spread1 | term | C1 | red | 0.7s | vitest 2 failed \| 17 passed (19) |
| TM-acp-content.ts:339-ternary2 | term | C1 | red | 0.7s | vitest 1 failed \| 18 passed (19) |
| TM-acp-content.ts:339-ternary3 | term | C1 | red | 0.8s | vitest 2 failed \| 17 passed (19) |
| TM-acp-content.ts:340-ternary2 | term | C1 | red | 0.7s | vitest 1 failed \| 18 passed (19) |
| TM-acp-content.ts:340-ternary3 | term | C1 | red | 0.8s | vitest 2 failed \| 17 passed (19) |
| TM-acp-session-state.ts:47-if1 | term | C2 | red | 0.7s | vitest 1 failed \| 9 passed (10) |
| TM-acp-session-state.ts:48-if1 | term | C2 | red | 0.8s | vitest 7 failed \| 3 passed (10) |
| TM-acp-session-state.ts:48-and2 | term | C2 | red | 0.7s | vitest 2 failed \| 8 passed (10) |
| TM-acp-session-state.ts:48-and3 | term | C2 | red | 0.7s | vitest 1 failed \| 9 passed (10) |
| TM-acp-lifecycle.ts:63-nullish1 | term | C3 | red | 0.8s | vitest 6 failed \| 24 passed (30) |
| TM-acp-lifecycle.ts:63-nullish2 | term | C3 | red | 0.8s | vitest 12 failed \| 18 passed (30) |
| TM-acp-lifecycle.ts:64-if1 | term | C3 | red | 0.7s | vitest 1 failed \| 29 passed (30) |
| TM-acp-lifecycle.ts:64-if2 | term | C3 | red | 0.8s | vitest 11 failed \| 19 passed (30) |
| TM-acp-port.ts:94-spread1 | term | C4 | red | 0.6s | vitest 3 failed \| 9 passed (12) |
| TM-acp-port.ts:94-spread2 | term | C4 | red | 0.7s | vitest 3 failed \| 9 passed (12) |
| TM-acp-port.ts:94-spread3 | term | C4 | red | 0.7s | vitest 3 failed \| 9 passed (12) |
| TM-acp-signals.ts:59-if1 | term | C5 | red | 0.8s | vitest 3 failed \| 26 passed (29) |
| TM-acp-signals.ts:59-or2 | term | C5 | red | 0.7s | vitest 1 failed \| 28 passed (29) |
| TM-acp-signals.ts:59-or3 | term | C5 | red | 0.8s | vitest 1 failed \| 28 passed (29) |
| TM-acp-signals.ts:60-ternary1 | term | C5 | red | 0.7s | vitest 1 failed \| 28 passed (29) |
| TM-acp-signals.ts:60-ternary2 | term | C5 | red | 0.6s | vitest 1 failed \| 28 passed (29) |
| TM-acp-signals.ts:77-ternary1 | term | C6 | red | 0.8s | vitest 1 failed \| 14 passed (15) |
| TM-acp-signals.ts:77-ternary2 | term | C6 | red | 0.7s | vitest 4 failed \| 11 passed (15) |
| TM-acp-signals.ts:78-if1 | term | C6 | red | 0.6s | vitest 3 failed \| 12 passed (15) |
| TM-acp-signals.ts:78-or2 | term | C6 | red | 0.6s | vitest 3 failed \| 12 passed (15) |
| TM-acp-signals.ts:78-or3 | term | C6 | red | 0.6s | vitest 1 failed \| 14 passed (15) |
| TM-acp-signals.ts:79-if1 | term | C6 | red | 0.6s | vitest 1 failed \| 14 passed (15) |
| TM-acp-signals.ts:89-if1 | term | C6 | red | 0.7s | vitest 4 failed \| 11 passed (15) |
| TM-acp-signals.ts:89-or2 | term | C6 | red | 0.7s | vitest 1 failed \| 14 passed (15) |
| TM-acp-signals.ts:89-or3 | term | C6 | red | 0.7s | vitest 4 failed \| 11 passed (15) |
