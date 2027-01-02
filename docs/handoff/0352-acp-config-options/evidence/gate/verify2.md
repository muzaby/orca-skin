# gate 0352 · verify2 — **PASS**

| 항목 | 값 |
|---|---|
| 종류 | verify |
| head · 이번 라운드 기준 | `5877105e` · `2e367f7b` |
| 경과 / 예산 | 102s / 600s |
| 보호 시험 | 8/8 동일 |
| pair | 9/9 통과 |
| 변이 | 89개 — red 84 · green 0 · SKIP 5 |
| 전체 CI | 이 게이트 밖 — GitHub Actions(ci.yml) 결과로 확인한다 |

## 찾은 것

없음

## pair

| pair | level | 결과 | 시간 | 요약 |
|---|---|---|---|---|
| VP-07 | UT | pass | 0.8s | vitest 18 passed (18) |
| VP-08 | UT | pass | 1.9s | vitest 15 passed (15) |
| VP-09 | UT | pass | 5.0s | vitest 43 passed (43) |
| VP-03 | IT | pass | 0.7s | vitest 7 passed (7) |
| VP-05 | IT | pass | 0.7s | vitest 2 passed (2) |
| VP-06 | IT | pass | 0.9s | vitest 3 passed (3) |
| VP-04 | ST | pass | 1.3s | vitest 132 passed (132) |
| VP-01 | AT | pass | 3.9s | vitest 5 passed (5) |
| VP-02 | AT | pass | 0.6s | vitest 3 passed (3) |

## 변이

| ID | 출처 | 자리 | 결과 | 시간 | 요약 |
|---|---|---|---|---|---|
| M1 | registered | - | red | 0.8s | vitest 1 failed (4) |
| M2 | registered | - | red | 0.8s | vitest 1 failed \| 1 passed (4) |
| M3 | registered | - | red | 0.7s | vitest 1 failed \| 1 passed (7) |
| M4 | registered | - | red | 0.7s | vitest 1 failed (3) |
| M1@verify1 | regression | - | SKIP | - | old 원문 없음 |
| M2@verify1 | regression | - | SKIP | - | old 원문 없음 |
| TM-acp-config.ts:62-ternary1@verify1 | regression | - | red | 0.7s | vitest 1 failed \| 11 passed (12) |
| TM-acp-config.ts:62-ternary2@verify1 | regression | - | red | 0.7s | vitest 2 failed \| 10 passed (12) |
| TM-acp-config.ts:64-spread1@verify1 | regression | - | red | 0.7s | vitest 1 failed \| 11 passed (12) |
| TM-acp-config.ts:80-if1@verify1 | regression | - | red | 0.7s | vitest 1 failed \| 11 passed (12) |
| TM-acp-config.ts:81-if1@verify1 | regression | - | red | 0.7s | vitest 1 failed \| 11 passed (12) |
| TM-acp-config.ts:83-if1@verify1 | regression | - | red | 0.7s | vitest 2 failed \| 10 passed (12) |
| TM-acp-config.ts:90-ternary1@verify1 | regression | - | red | 0.7s | vitest 1 failed \| 11 passed (12) |
| TM-acp-config.ts:90-ternary2@verify1 | regression | - | red | 0.7s | vitest 1 failed \| 11 passed (12) |
| TM-acp-config.ts:93-if1@verify1 | regression | - | red | 0.7s | vitest 1 failed \| 11 passed (12) |
| TM-acp-config.ts:99-ternary1@verify1 | regression | - | red | 0.7s | vitest 1 failed \| 11 passed (12) |
| TM-acp-config.ts:99-ternary2@verify1 | regression | - | red | 0.7s | vitest 1 failed \| 11 passed (12) |
| TM-acp-config.ts:116-if1@verify1 | regression | - | red | 0.7s | vitest 1 failed \| 11 passed (12) |
| TM-acp-config.ts:116-or2@verify1 | regression | - | red | 0.7s | vitest 1 failed \| 11 passed (12) |
| TM-acp-config.ts:116-or3@verify1 | regression | - | red | 0.7s | vitest 1 failed \| 11 passed (12) |
| TM-session-runtime.ts:1072-if1@verify1 | regression | - | red | 0.8s | vitest 1 failed \| 9 passed \| 6 skipped (16) |
| TM-session-runtime.ts:1082-if1@verify1 | regression | - | red | 0.8s | Duration  412ms (transform 395ms, setup 198ms, import 342ms, tests 0ms, environment 0ms) |
| TM-session-runtime.ts:1082-or2@verify1 | regression | - | red | 0.8s | vitest 1 failed \| 2 passed \| 2 skipped (16) |
| TM-session-runtime.ts:1082-or3@verify1 | regression | - | red | 0.8s | vitest 1 failed (16) |
| TM-session-runtime.ts:1083-if1@verify1 | regression | - | red | 0.7s | vitest 1 failed \| 2 passed \| 10 skipped (16) |
| TM-session-runtime.ts:1085-nullish1@verify1 | regression | - | red | 0.8s | vitest 1 failed \| 5 passed (16) |
| TM-session-runtime.ts:1085-nullish2@verify1 | regression | - | red | 0.8s | vitest 1 failed \| 5 passed (16) |
| TM-session-runtime.ts:1107-if1@verify1 | regression | - | red | 0.8s | vitest 1 failed \| 6 passed (16) |
| TM-session-runtime.ts:1109-if1@verify1 | regression | - | red | 0.8s | Duration  409ms (transform 348ms, setup 157ms, import 350ms, tests 0ms, environment 0ms) |
| TM-session-runtime.ts:1111-if1@verify1 | regression | - | SKIP | - | old 원문 없음 |
| TM-session-runtime.ts:1111-and2@verify1 | regression | - | SKIP | - | old 원문 없음 |
| TM-session-runtime.ts:1111-and3@verify1 | regression | - | SKIP | - | old 원문 없음 |
| TM-session-runtime.ts:1114-if1@verify1 | regression | - | red | 0.8s | vitest 1 failed \| 1 passed \| 11 skipped (16) |
| TM-session-runtime.ts:1116-nullish1@verify1 | regression | - | red | 0.8s | vitest 1 failed \| 2 passed \| 10 skipped (16) |
| TM-session-runtime.ts:1116-nullish2@verify1 | regression | - | red | 0.8s | vitest 1 failed \| 8 passed (16) |
| TM-session-runtime.ts:1127-if1@verify1 | regression | - | red | 0.9s | vitest 1 failed \| 9 passed (16) |
| TM-session-runtime.ts:1128-if1@verify1 | regression | - | red | 0.8s | vitest 1 failed \| 10 passed (16) |
| TM-session-runtime.ts:1128-nullish2@verify1 | regression | - | red | 0.9s | vitest 1 failed \| 12 passed (16) |
| TM-session-runtime.ts:1128-nullish3@verify1 | regression | - | red | 0.8s | vitest 1 failed \| 11 passed (16) |
| TM-acp-session-state.ts:67-if1@verify1 | regression | - | red | 0.7s | vitest 2 failed \| 11 passed (13) |
| TM-acp-session-state.ts:67-and2@verify1 | regression | - | red | 0.7s | vitest 10 failed \| 3 passed (13) |
| TM-acp-session-state.ts:68-and1@verify1 | regression | - | red | 0.6s | vitest 1 failed \| 12 passed (13) |
| TM-adapter.ts:638-nullish1@verify1 | regression | - | red | 1.2s | vitest 1 failed \| 4 passed (5) |
| TM-adapter.ts:638-nullish2@verify1 | regression | - | red | 1.2s | vitest 5 failed (5) |
| TM-adapter.ts:645-nullish1@verify1 | regression | - | red | 1.1s | vitest 2 failed \| 3 passed (5) |
| TM-adapter.ts:645-nullish2@verify1 | regression | - | red | 1.2s | vitest 1 failed \| 4 passed (5) |
| TM-adapter.ts:648-or1@verify1 | regression | - | red | 1.2s | vitest 1 failed \| 4 passed (5) |
| TM-adapter.ts:648-or2@verify1 | regression | - | red | 1.2s | vitest 1 failed \| 4 passed (5) |
| TM-adapter.ts:652-ternary1@verify1 | regression | - | red | 1.2s | vitest 1 failed \| 4 passed (5) |
| TM-adapter.ts:652-ternary2@verify1 | regression | - | red | 1.2s | vitest 1 failed \| 4 passed (5) |
| TM-adapter.ts:662-nullish1@verify1 | regression | - | red | 1.3s | vitest 1 failed \| 4 passed (5) |
| TM-adapter.ts:662-nullish2@verify1 | regression | - | red | 1.1s | vitest 1 failed \| 4 passed (5) |
| TM-adapter.ts:675-nullish1@verify1 | regression | - | red | 1.1s | vitest 1 failed \| 4 passed (5) |
| TM-adapter.ts:675-nullish2@verify1 | regression | - | red | 1.2s | vitest 1 failed \| 4 passed (5) |
| TM-channel.ts:128-nullish1@verify1 | regression | - | red | 1.0s | vitest 1 failed \| 5 skipped (6) |
| TM-channel.ts:128-nullish2@verify1 | regression | - | red | 1.0s | vitest 1 failed \| 1 passed (6) |
| TM-channel.ts:138-nullish1@verify1 | regression | - | red | 1.0s | vitest 1 failed \| 1 passed \| 4 skipped (6) |
| TM-channel.ts:138-nullish2@verify1 | regression | - | red | 1.0s | vitest 1 failed \| 4 passed (6) |
| TM-channel.ts:141-or1@verify1 | regression | - | red | 1.0s | vitest 1 failed \| 3 passed (6) |
| TM-channel.ts:141-or2@verify1 | regression | - | red | 1.0s | vitest 1 failed \| 5 skipped (6) |
| TM-channel.ts:148-nullish1@verify1 | regression | - | red | 1.0s | vitest 1 failed \| 4 passed (6) |
| TM-channel.ts:148-nullish2@verify1 | regression | - | red | 0.9s | vitest 1 failed \| 1 passed \| 4 skipped (6) |
| TM-channel.ts:149-spread1@verify1 | regression | - | red | 1.0s | vitest 1 failed \| 4 passed (6) |
| TM-channel.ts:151-if1@verify1 | regression | - | red | 0.9s | vitest 1 failed \| 2 passed (6) |
| TM-channel.ts:152-if1@verify1 | regression | - | red | 0.9s | vitest 1 failed \| 1 passed (6) |
| TM-channel.ts:163-nullish1@verify1 | regression | - | red | 1.0s | vitest 1 failed \| 4 passed (6) |
| TM-channel.ts:163-nullish2@verify1 | regression | - | red | 0.9s | vitest 1 failed \| 5 skipped (6) |
| TM-channel.ts:164-spread1@verify1 | regression | - | red | 0.9s | vitest 1 failed \| 3 passed (6) |
| TM-channel.ts:166-if1@verify1 | regression | - | red | 0.9s | vitest 1 failed \| 2 passed (6) |
| TM-channel.ts:167-if1@verify1 | regression | - | red | 0.9s | vitest 1 failed \| 1 passed (6) |
| TM-channel.ts:170-nullish1@verify1 | regression | - | red | 0.9s | vitest 1 failed \| 5 skipped (6) |
| TM-channel.ts:171-nullish1@verify1 | regression | - | red | 0.9s | vitest 1 failed \| 4 passed (6) |
| TM-channel.ts:188-ternary1@verify1 | regression | - | red | 1.0s | vitest 1 failed \| 4 passed (6) |
| TM-channel.ts:188-ternary2@verify1 | regression | - | red | 0.9s | vitest 1 failed \| 5 skipped (6) |
| TM-channel.ts:188-and3@verify1 | regression | - | red | 0.9s | vitest 1 failed \| 4 passed (6) |
| TM-channel.ts:188-and4@verify1 | regression | - | red | 1.0s | vitest 1 failed \| 4 passed (6) |
| TM-session-runtime.ts:1108-nullish1 | term | C2 | red | 0.9s | Duration  440ms (transform 567ms, setup 319ms, import 498ms, tests 0ms, environment 0ms) |
| TM-session-runtime.ts:1108-nullish2 | term | C2 | red | 0.9s | vitest 1 failed \| 5 passed \| 11 skipped (19) |
| TM-session-runtime.ts:1108-ternary3 | term | C2 | red | 0.8s | vitest 4 passed (19) |
| TM-session-runtime.ts:1108-ternary4 | term | C2 | red | 0.9s | vitest 1 failed \| 7 passed \| 9 skipped (19) |
| TM-session-runtime.ts:1113-if1 | term | C2 | red | 0.9s | vitest 1 failed \| 5 passed (19) |
| TM-session-runtime.ts:1113-and2 | term | C2 | red | 0.9s | vitest 1 failed \| 10 passed (19) |
| TM-session-runtime.ts:1113-and3 | term | C2 | red | 1.0s | vitest 1 failed \| 12 passed \| 5 skipped (19) |
| TM-session-runtime.ts:1115-if1 | term | C2 | red | 0.9s | vitest 1 failed \| 9 passed \| 8 skipped (19) |
| TM-session-runtime.ts:1115-and2 | term | C2 | red | 0.9s | vitest 1 failed \| 8 passed \| 8 skipped (19) |
| TM-session-runtime.ts:1115-and3 | term | C2 | red | 0.9s | vitest 1 failed \| 16 passed (19) |
| TM-session-runtime.ts:1117-if1 | term | C2 | red | 0.9s | vitest 1 failed \| 18 passed (19) |
| TM-session-runtime.ts:1117-and2 | term | C2 | red | 0.9s | vitest 1 failed \| 18 passed (19) |
| TM-session-runtime.ts:1117-and3 | term | C2 | red | 0.9s | vitest 1 failed \| 18 passed (19) |
