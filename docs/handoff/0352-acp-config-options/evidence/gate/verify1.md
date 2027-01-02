# gate 0352 · verify1 — **PASS**

| 항목 | 값 |
|---|---|
| 종류 | verify |
| head · 이번 라운드 기준 | `2e367f7b` · `7179d781` |
| 경과 / 예산 | 93s / 600s |
| 보호 시험 | 6/6 동일 |
| pair | 9/9 통과 |
| 변이 | 73개 — red 73 · green 0 · SKIP 0 |
| 전체 CI | 이 게이트 밖 — GitHub Actions(ci.yml) 결과로 확인한다 |

## 찾은 것

없음

## pair

| pair | level | 결과 | 시간 | 요약 |
|---|---|---|---|---|
| VP-07 | UT | pass | 0.7s | vitest 18 passed (18) |
| VP-08 | UT | pass | 1.8s | vitest 15 passed (15) |
| VP-09 | UT | pass | 4.6s | vitest 43 passed (43) |
| VP-03 | IT | pass | 0.8s | vitest 7 passed (7) |
| VP-05 | IT | pass | 0.8s | vitest 2 passed (2) |
| VP-06 | IT | pass | 1.1s | vitest 2 passed (2) |
| VP-04 | ST | pass | 1.5s | vitest 126 passed (126) |
| VP-01 | AT | pass | 4.2s | vitest 5 passed (5) |
| VP-02 | AT | pass | 0.7s | vitest 3 passed (3) |

## 변이

| ID | 출처 | 자리 | 결과 | 시간 | 요약 |
|---|---|---|---|---|---|
| M1 | registered | - | red | 0.9s | vitest 1 failed (4) |
| M2 | registered | - | red | 0.9s | vitest 1 failed \| 1 passed (4) |
| M3 | registered | - | red | 0.7s | vitest 1 failed \| 1 passed (7) |
| TM-acp-config.ts:62-ternary1 | term | C1 | red | 0.8s | vitest 1 failed \| 11 passed (12) |
| TM-acp-config.ts:62-ternary2 | term | C1 | red | 0.7s | vitest 2 failed \| 10 passed (12) |
| TM-acp-config.ts:64-spread1 | term | C1 | red | 0.8s | vitest 1 failed \| 11 passed (12) |
| TM-acp-config.ts:80-if1 | term | C1 | red | 0.8s | vitest 1 failed \| 11 passed (12) |
| TM-acp-config.ts:81-if1 | term | C1 | red | 0.7s | vitest 1 failed \| 11 passed (12) |
| TM-acp-config.ts:83-if1 | term | C1 | red | 0.8s | vitest 2 failed \| 10 passed (12) |
| TM-acp-config.ts:90-ternary1 | term | C1 | red | 0.8s | vitest 1 failed \| 11 passed (12) |
| TM-acp-config.ts:90-ternary2 | term | C1 | red | 0.8s | vitest 1 failed \| 11 passed (12) |
| TM-acp-config.ts:93-if1 | term | C1 | red | 0.8s | vitest 1 failed \| 11 passed (12) |
| TM-acp-config.ts:99-ternary1 | term | C1 | red | 0.7s | vitest 1 failed \| 11 passed (12) |
| TM-acp-config.ts:99-ternary2 | term | C1 | red | 0.7s | vitest 1 failed \| 11 passed (12) |
| TM-acp-config.ts:116-if1 | term | C1 | red | 0.7s | vitest 1 failed \| 11 passed (12) |
| TM-acp-config.ts:116-or2 | term | C1 | red | 0.7s | vitest 1 failed \| 11 passed (12) |
| TM-acp-config.ts:116-or3 | term | C1 | red | 0.7s | vitest 1 failed \| 11 passed (12) |
| TM-session-runtime.ts:1072-if1 | term | C2 | red | 0.9s | vitest 1 failed \| 9 passed \| 3 skipped (13) |
| TM-session-runtime.ts:1082-if1 | term | C2 | red | 0.9s | Duration  382ms (transform 313ms, setup 165ms, import 289ms, tests 0ms, environment 0ms) |
| TM-session-runtime.ts:1082-or2 | term | C2 | red | 0.8s | vitest 1 failed \| 3 passed \| 1 skipped (13) |
| TM-session-runtime.ts:1082-or3 | term | C2 | red | 1.0s | vitest 1 failed \| 2 passed \| 7 skipped (13) |
| TM-session-runtime.ts:1083-if1 | term | C2 | red | 0.9s | vitest 1 failed \| 2 passed \| 7 skipped (13) |
| TM-session-runtime.ts:1085-nullish1 | term | C2 | red | 0.9s | vitest 1 failed \| 5 passed (13) |
| TM-session-runtime.ts:1085-nullish2 | term | C2 | red | 0.9s | vitest 1 failed \| 4 passed \| 1 skipped (13) |
| TM-session-runtime.ts:1107-if1 | term | C2 | red | 0.8s | vitest 1 failed \| 6 passed (13) |
| TM-session-runtime.ts:1109-if1 | term | C2 | red | 0.8s | vitest 1 failed (13) |
| TM-session-runtime.ts:1111-if1 | term | C2 | red | 0.9s | vitest 1 failed \| 5 passed \| 5 skipped (13) |
| TM-session-runtime.ts:1111-and2 | term | C2 | red | 0.8s | vitest 1 failed \| 7 passed (13) |
| TM-session-runtime.ts:1111-and3 | term | C2 | red | 0.9s | vitest 1 failed \| 6 passed \| 5 skipped (13) |
| TM-session-runtime.ts:1114-if1 | term | C2 | red | 1.0s | vitest 1 failed \| 1 passed \| 8 skipped (13) |
| TM-session-runtime.ts:1116-nullish1 | term | C2 | red | 1.0s | vitest 1 failed \| 2 passed \| 7 skipped (13) |
| TM-session-runtime.ts:1116-nullish2 | term | C2 | red | 0.9s | vitest 1 failed \| 8 passed (13) |
| TM-session-runtime.ts:1127-if1 | term | C2 | red | 0.9s | vitest 1 failed \| 9 passed (13) |
| TM-session-runtime.ts:1128-if1 | term | C2 | red | 0.8s | vitest 1 failed \| 10 passed (13) |
| TM-session-runtime.ts:1128-nullish2 | term | C2 | red | 0.8s | vitest 1 failed \| 12 passed (13) |
| TM-session-runtime.ts:1128-nullish3 | term | C2 | red | 0.9s | vitest 1 failed \| 11 passed (13) |
| TM-acp-session-state.ts:67-if1 | term | C4 | red | 0.7s | vitest 2 failed \| 11 passed (13) |
| TM-acp-session-state.ts:67-and2 | term | C4 | red | 0.7s | vitest 10 failed \| 3 passed (13) |
| TM-acp-session-state.ts:68-and1 | term | C4 | red | 0.7s | vitest 1 failed \| 12 passed (13) |
| TM-adapter.ts:638-nullish1 | term | C5 | red | 1.3s | vitest 1 failed \| 4 passed (5) |
| TM-adapter.ts:638-nullish2 | term | C5 | red | 1.3s | vitest 5 failed (5) |
| TM-adapter.ts:645-nullish1 | term | C5 | red | 1.3s | vitest 2 failed \| 3 passed (5) |
| TM-adapter.ts:645-nullish2 | term | C5 | red | 1.3s | vitest 1 failed \| 4 passed (5) |
| TM-adapter.ts:648-or1 | term | C5 | red | 1.2s | vitest 1 failed \| 4 passed (5) |
| TM-adapter.ts:648-or2 | term | C5 | red | 1.3s | vitest 1 failed \| 4 passed (5) |
| TM-adapter.ts:652-ternary1 | term | C5 | red | 1.2s | vitest 1 failed \| 4 passed (5) |
| TM-adapter.ts:652-ternary2 | term | C5 | red | 1.2s | vitest 1 failed \| 4 passed (5) |
| TM-adapter.ts:662-nullish1 | term | C5 | red | 1.2s | vitest 1 failed \| 4 passed (5) |
| TM-adapter.ts:662-nullish2 | term | C5 | red | 1.3s | vitest 1 failed \| 4 passed (5) |
| TM-adapter.ts:675-nullish1 | term | C5 | red | 1.2s | vitest 1 failed \| 4 passed (5) |
| TM-adapter.ts:675-nullish2 | term | C5 | red | 1.3s | vitest 1 failed \| 4 passed (5) |
| TM-channel.ts:128-nullish1 | term | C6 | red | 1.1s | vitest 1 failed \| 1 passed \| 4 skipped (6) |
| TM-channel.ts:128-nullish2 | term | C6 | red | 1.1s | vitest 1 failed \| 1 passed (6) |
| TM-channel.ts:138-nullish1 | term | C6 | red | 0.9s | vitest 1 failed \| 5 skipped (6) |
| TM-channel.ts:138-nullish2 | term | C6 | red | 1.0s | vitest 1 failed \| 4 passed (6) |
| TM-channel.ts:141-or1 | term | C6 | red | 1.1s | vitest 1 failed \| 3 passed (6) |
| TM-channel.ts:141-or2 | term | C6 | red | 0.9s | vitest 1 failed \| 5 skipped (6) |
| TM-channel.ts:148-nullish1 | term | C6 | red | 1.2s | vitest 1 failed \| 4 passed (6) |
| TM-channel.ts:148-nullish2 | term | C6 | red | 1.0s | vitest 1 failed \| 5 skipped (6) |
| TM-channel.ts:149-spread1 | term | C6 | red | 1.1s | vitest 1 failed \| 4 passed (6) |
| TM-channel.ts:151-if1 | term | C6 | red | 0.8s | vitest 1 failed \| 2 passed (6) |
| TM-channel.ts:152-if1 | term | C6 | red | 0.9s | vitest 1 failed \| 1 passed (6) |
| TM-channel.ts:163-nullish1 | term | C6 | red | 0.9s | vitest 1 failed \| 4 passed (6) |
| TM-channel.ts:163-nullish2 | term | C6 | red | 0.9s | vitest 1 failed \| 5 skipped (6) |
| TM-channel.ts:164-spread1 | term | C6 | red | 0.9s | vitest 1 failed \| 3 passed (6) |
| TM-channel.ts:166-if1 | term | C6 | red | 0.9s | vitest 1 failed \| 2 passed (6) |
| TM-channel.ts:167-if1 | term | C6 | red | 0.9s | vitest 1 failed \| 1 passed (6) |
| TM-channel.ts:170-nullish1 | term | C6 | red | 0.9s | vitest 1 failed \| 5 skipped (6) |
| TM-channel.ts:171-nullish1 | term | C6 | red | 0.9s | vitest 1 failed \| 4 passed (6) |
| TM-channel.ts:188-ternary1 | term | C6 | red | 0.9s | vitest 1 failed \| 4 passed (6) |
| TM-channel.ts:188-ternary2 | term | C6 | red | 0.9s | vitest 1 failed \| 5 skipped (6) |
| TM-channel.ts:188-and3 | term | C6 | red | 1.0s | vitest 1 failed \| 4 passed (6) |
| TM-channel.ts:188-and4 | term | C6 | red | 1.1s | vitest 1 failed \| 4 passed (6) |
