# gate 0347 · verify1 — **PASS**

| 항목 | 값 |
|---|---|
| 종류 | verify |
| head · 이번 라운드 기준 | `e388f834` · `b38a3b7f` |
| 경과 / 예산 | 141s / 600s |
| 보호 시험 | 5/5 동일 |
| pair | 8/8 통과 |
| 변이 | 106개 — red 103 · green 3 · SKIP 0 |
| 전체 CI | 이 게이트 밖 — GitHub Actions(ci.yml) 결과로 확인한다 |

## 찾은 것

없음

## pair

| pair | level | 결과 | 시간 | 요약 |
|---|---|---|---|---|
| VP-08 | UT | pass | 9.5s | vitest 49 passed (49) |
| VP-09 | UT | pass | 3.1s | vitest 26 passed (26) |
| VP-05 | IT | pass | 0.8s | vitest 8 passed (8) |
| VP-06 | IT | pass | 0.8s | vitest 2 passed (2) |
| VP-10 | IT | pass | 2.0s | vitest 190 passed (190) |
| VP-04 | ST | pass | 0.7s | vitest 12 passed (12) |
| VP-01 | AT | pass | 16.9s | vitest 4 passed (4) |
| VP-03 | AT | pass | 0.7s | vitest 3 passed (3) |

## 변이

| ID | 출처 | 자리 | 결과 | 시간 | 요약 |
|---|---|---|---|---|---|
| M1 | registered | - | red | 0.7s | vitest 2 failed \| 26 passed (28) |
| M2 | registered | - | red | 0.9s | vitest 8 failed \| 20 passed (28) |
| M3 | registered | - | red | 0.9s | vitest 2 failed \| 26 passed (28) |
| M4 | registered | - | red | 0.8s | vitest 2 failed \| 31 passed (33) |
| M5 | registered | - | red | 0.9s | vitest 2 failed \| 18 passed (20) |
| M6 | registered | - | red | 1.5s | vitest 1 failed \| 22 passed (23) |
| M7 | registered | - | red | 1.1s | vitest 2 failed \| 21 passed (23) |
| TM-acp-lifecycle.ts:57-if1 | term | C1 | red | 0.6s | vitest 4 failed \| 24 passed (28) |
| TM-acp-lifecycle.ts:68-if1 | term | C1 | red | 1.0s | vitest 2 failed \| 26 passed (28) |
| TM-acp-lifecycle.ts:73-if1 | term | C1 | red | 0.7s | vitest 4 failed \| 24 passed (28) |
| TM-acp-lifecycle.ts:76-ternary1 | term | C1 | red | 0.6s | vitest 7 failed \| 21 passed (28) |
| TM-acp-lifecycle.ts:76-ternary2 | term | C1 | red | 0.6s | vitest 2 failed \| 26 passed (28) |
| TM-acp-lifecycle.ts:78-ternary1 | term | C1 | red | 0.7s | vitest 1 failed \| 27 passed (28) |
| TM-acp-lifecycle.ts:78-ternary2 | term | C1 | red | 0.7s | vitest 2 failed \| 26 passed (28) |
| TM-acp-lifecycle.ts:90-if1 | term | C1 | red | 0.7s | vitest 1 failed \| 27 passed (28) |
| TM-acp-lifecycle.ts:95-if1 | term | C1 | red | 0.6s | vitest 2 failed \| 26 passed (28) |
| TM-acp-lifecycle.ts:98-if1 | term | C1 | red | 0.6s | vitest 2 failed \| 26 passed (28) |
| TM-acp-lifecycle.ts:101-if1 | term | C1 | red | 0.6s | vitest 2 failed \| 26 passed (28) |
| TM-acp-lifecycle.ts:102-if1 | term | C1 | red | 0.6s | vitest 1 failed \| 27 passed (28) |
| TM-acp-lifecycle.ts:104-nullish1 | term | C1 | red | 0.6s | vitest 3 failed \| 25 passed (28) |
| TM-acp-lifecycle.ts:104-nullish2 | term | C1 | red | 0.7s | vitest 6 failed \| 22 passed (28) |
| TM-acp-lifecycle.ts:110-if1 | term | C1 | red | 0.7s | vitest 15 failed \| 13 passed (28) |
| TM-acp-lifecycle.ts:113-if1 | term | C1 | red | 0.7s | vitest 3 failed \| 25 passed (28) |
| TM-acp-lifecycle.ts:118-if1 | term | C1 | red | 0.7s | vitest 2 failed \| 26 passed (28) |
| TM-acp-lifecycle.ts:118-and2 | term | C1 | red | 0.6s | vitest 2 failed \| 26 passed (28) |
| TM-acp-lifecycle.ts:118-and3 | term | C1 | red | 0.7s | vitest 2 failed \| 26 passed (28) |
| TM-acp-lifecycle.ts:125-if1 | term | C1 | red | 0.7s | vitest 2 failed \| 26 passed (28) |
| TM-acp-lifecycle.ts:126-if1 | term | C1 | red | 0.9s | vitest 2 failed \| 26 passed (28) |
| TM-acp-lifecycle.ts:128-spread1 | term | C1 | red | 0.7s | vitest 1 failed \| 27 passed (28) |
| TM-acp-lifecycle.ts:128-nullish2 | term | C1 | red | 1.0s | vitest 1 failed \| 27 passed (28) |
| TM-acp-lifecycle.ts:128-nullish3 | term | C1 | red | 0.9s | vitest 5 failed \| 23 passed (28) |
| TM-acp-lifecycle.ts:138-spread1 | term | C1 | red | 0.7s | vitest 2 failed \| 26 passed (28) |
| TM-acp-signals.ts:12-and1 | term | C2 | red | 0.7s | vitest 12 failed \| 21 passed (33) |
| TM-acp-signals.ts:12-and2 | term | C2 | red | 0.8s | vitest 1 failed \| 32 passed (33) |
| TM-acp-signals.ts:16-ternary1 | term | C2 | red | 0.7s | vitest 5 failed \| 28 passed (33) |
| TM-acp-signals.ts:16-ternary2 | term | C2 | red | 0.7s | vitest 25 failed \| 8 passed (33) |
| TM-acp-signals.ts:16-and3 | term | C2 | red | 0.8s | vitest 1 failed \| 32 passed (33) |
| TM-acp-signals.ts:16-and4 | term | C2 | red | 0.8s | vitest 5 failed \| 28 passed (33) |
| TM-acp-signals.ts:21-nullish1 | term | C2 | red | 0.9s | vitest 12 failed \| 21 passed (33) |
| TM-acp-signals.ts:21-nullish2 | term | C2 | red | 0.9s | vitest 3 failed \| 30 passed (33) |
| TM-acp-signals.ts:22-ternary1 | term | C2 | red | 1.0s | vitest 10 failed \| 23 passed (33) |
| TM-acp-signals.ts:22-ternary2 | term | C2 | red | 0.9s | vitest 6 failed \| 27 passed (33) |
| TM-acp-signals.ts:25-ternary1 | term | C2 | red | 0.7s | vitest 1 failed \| 32 passed (33) |
| TM-acp-signals.ts:25-ternary2 | term | C2 | red | 0.7s | vitest 1 failed \| 32 passed (33) |
| TM-acp-signals.ts:26-spread1 | term | C2 | red | 0.7s | vitest 12 failed \| 21 passed (33) |
| TM-acp-signals.ts:26-spread2 | term | C2 | red | 0.7s | vitest 1 failed \| 32 passed (33) |
| TM-acp-signals.ts:26-spread3 | term | C2 | red | 0.7s | vitest 8 failed \| 25 passed (33) |
| TM-acp-signals.ts:32-if1 | term | C2 | red | 0.7s | vitest 4 failed \| 29 passed (33) |
| TM-acp-signals.ts:32-or2 | term | C2 | red | 0.8s | vitest 2 failed \| 31 passed (33) |
| TM-acp-signals.ts:32-or3 | term | C2 | red | 0.8s | vitest 2 failed \| 31 passed (33) |
| TM-acp-signals.ts:33-and1 | term | C2 | red | 0.7s | vitest 3 failed \| 30 passed (33) |
| TM-acp-signals.ts:33-and2 | term | C2 | red | 1.0s | vitest 1 failed \| 32 passed (33) |
| TM-acp-signals.ts:41-if1 | term | C2 | red | 0.7s | vitest 11 failed \| 22 passed (33) |
| TM-acp-signals.ts:42-if1 | term | C2 | red | 0.7s | vitest 3 failed \| 30 passed (33) |
| TM-acp-signals.ts:43-if1 | term | C2 | red | 1.1s | vitest 2 failed \| 31 passed (33) |
| TM-acp-signals.ts:44-if1 | term | C2 | red | 1.1s | vitest 4 failed \| 29 passed (33) |
| TM-acp-signals.ts:44-or2 | term | C2 | red | 0.9s | vitest 1 failed \| 32 passed (33) |
| TM-acp-signals.ts:44-or3 | term | C2 | red | 0.9s | vitest 1 failed \| 32 passed (33) |
| TM-acp-signals.ts:45-ternary1 | term | C2 | red | 0.8s | vitest 4 failed \| 29 passed (33) |
| TM-acp-signals.ts:45-ternary2 | term | C2 | red | 0.8s | vitest 2 failed \| 31 passed (33) |
| TM-acp-signals.ts:46-ternary1 | term | C2 | red | 0.8s | vitest 2 failed \| 31 passed (33) |
| TM-acp-signals.ts:46-ternary2 | term | C2 | red | 0.7s | vitest 2 failed \| 31 passed (33) |
| TM-acp-signals.ts:48-or1 | term | C2 | red | 0.7s | vitest 2 failed \| 31 passed (33) |
| TM-acp-signals.ts:48-or2 | term | C2 | red | 0.8s | vitest 2 failed \| 31 passed (33) |
| TM-acp-signals.ts:51-if1 | term | C2 | red | 0.8s | vitest 2 failed \| 31 passed (33) |
| TM-acp-signals.ts:52-if1 | term | C2 | red | 0.8s | vitest 2 failed \| 31 passed (33) |
| TM-acp-signals.ts:79-ternary1 | term | C2 | red | 0.8s | vitest 2 failed \| 31 passed (33) |
| TM-acp-signals.ts:79-ternary2 | term | C2 | red | 0.9s | vitest 2 failed \| 31 passed (33) |
| TM-acp-signals.ts:87-if1 | term | C2 | red | 0.8s | vitest 7 failed \| 26 passed (33) |
| TM-acp-signals.ts:87-candidate2 | term | C2 | red | 0.8s | vitest 7 failed \| 26 passed (33) |
| TM-acp-signals.ts:87-spread3 | term | C2 | red | 0.8s | vitest 6 failed \| 27 passed (33) |
| TM-acp-port.ts:60-if1 | term | C4 | red | 0.8s | vitest 5 failed \| 15 passed (20) |
| TM-adapter.ts:239-nullish1 | term | C5 | red | 1.3s | vitest 2 failed \| 21 passed (23) |
| TM-adapter.ts:239-nullish2 | term | C5 | red | 1.3s | vitest 1 failed \| 22 passed (23) |
| TM-adapter.ts:239-nullish3 | term | C5 | red | 1.2s | vitest 1 failed \| 22 passed (23) |
| TM-adapter.ts:244-if1 | term | C5 | red | 1.3s | vitest 2 failed \| 21 passed (23) |
| TM-adapter.ts:244-or2 | term | C5 | red | 1.3s | vitest 1 failed \| 22 passed (23) |
| TM-adapter.ts:244-or3 | term | C5 | red | 1.3s | vitest 1 failed \| 22 passed (23) |
| TM-adapter.ts:624-nullish1 | term | C6 | red | 1.3s | vitest 1 failed \| 22 passed (23) |
| TM-adapter.ts:624-nullish2 | term | C6 | green (동치) | 1.1s | vitest 23 passed (23) |
| TM-adapter.ts:626-nullish1 | term | C6 | red | 1.3s | vitest 1 failed \| 22 passed (23) |
| TM-adapter.ts:626-nullish2 | term | C6 | red | 1.6s | vitest 20 failed \| 3 passed (23) |
| TM-adapter.ts:627-if1 | term | C6 | red | 1.3s | vitest 1 failed \| 22 passed (23) |
| TM-adapter.ts:824-candidate1 | term | C6 | red | 1.3s | vitest 2 failed \| 21 passed (23) |
| TM-adapter.ts:826-ternary1 | term | C6 | red | 1.2s | vitest 2 failed \| 21 passed (23) |
| TM-adapter.ts:826-ternary2 | term | C6 | red | 1.2s | vitest 2 failed \| 21 passed (23) |
| TM-adapter.ts:1010-or1 | term | C6 | green (동치) | 1.1s | vitest 23 passed (23) |
| TM-adapter.ts:1010-or2 | term | C6 | red | 1.3s | vitest 1 failed \| 22 passed (23) |
| TM-adapter.ts:1011-if1 | term | C6 | red | 1.3s | vitest 1 failed \| 22 passed (23) |
| TM-adapter.ts:1011-and2 | term | C6 | red | 1.4s | vitest 2 failed \| 21 passed (23) |
| TM-adapter.ts:1011-and3 | term | C6 | red | 1.3s | vitest 1 failed \| 22 passed (23) |
| TM-adapter.ts:1121-ternary1 | term | C6 | red | 1.4s | vitest 4 failed \| 19 passed (23) |
| TM-adapter.ts:1121-ternary2 | term | C6 | red | 1.4s | vitest 3 failed \| 20 passed (23) |
| TM-adapter.ts:1122-nullish1 | term | C6 | red | 1.3s | vitest 1 failed \| 22 passed (23) |
| TM-adapter.ts:1122-nullish2 | term | C6 | red | 1.3s | vitest 1 failed \| 22 passed (23) |
| TM-adapter.ts:1262-candidate1 | term | C6 | red | 1.2s | vitest 7 failed \| 16 passed (23) |
| TM-adapter.ts:1234-if1 | term | C6 | red | 1.2s | vitest 1 failed \| 22 passed (23) |
| TM-adapter.ts:1264-nullish1 | term | C6 | red | 1.4s | vitest 1 failed \| 22 passed (23) |
| TM-adapter.ts:1264-nullish2 | term | C6 | red | 1.5s | vitest 1 failed \| 22 passed (23) |
| TM-adapter.ts:1265-ternary1 | term | C6 | green (동치) | 1.2s | vitest 23 passed (23) |
| TM-adapter.ts:1265-ternary2 | term | C6 | red | 1.4s | vitest 1 failed \| 22 passed (23) |
| TM-adapter.ts:1266-if1 | term | C6 | red | 1.3s | vitest 1 failed \| 22 passed (23) |
| TM-adapter.ts:1273-if1 | term | C6 | red | 1.1s | vitest 1 failed \| 22 passed (23) |
| TM-adapter.ts:1276-if1 | term | C6 | red | 1.3s | vitest 1 failed \| 22 passed (23) |
| TM-adapter.ts:1283-if1 | term | C6 | red | 1.3s | vitest 1 failed \| 22 passed (23) |
| TM-adapter.ts:1286-if1 | term | C6 | red | 1.3s | vitest 1 failed \| 22 passed (23) |
