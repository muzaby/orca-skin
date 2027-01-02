# gate 0348 · verify1 — **PASS**

| 항목 | 값 |
|---|---|
| 종류 | verify |
| head · 이번 라운드 기준 | `70b4e669` · `ad03759a` |
| 경과 / 예산 | 122s / 600s |
| 보호 시험 | 3/3 동일 |
| pair | 6/6 통과 |
| 변이 | 92개 — red 86 · green 6 · SKIP 0 |
| 전체 CI | 이 게이트 밖 — GitHub Actions(ci.yml) 결과로 확인한다 |

## 찾은 것

없음

## pair

| pair | level | 결과 | 시간 | 요약 |
|---|---|---|---|---|
| VP-05 | UT | pass | 0.6s | vitest 15 passed (15) |
| VP-07 | UT | pass | 1.1s | vitest 31 passed (31) |
| VP-02 | IT | pass | 0.6s | vitest 6 passed (6) |
| VP-06 | IT | pass | 1.6s | vitest 51 passed (51) |
| VP-01 | AT | pass | 9.6s | vitest 4 passed (4) |
| VP-03 | AT | pass | 0.5s | vitest 1 passed (1) |

## 변이

| ID | 출처 | 자리 | 결과 | 시간 | 요약 |
|---|---|---|---|---|---|
| M1 | registered | - | red | 0.6s | vitest 3 failed \| 18 passed (21) |
| M2 | registered | - | red | 2.7s | vitest 1 failed \| 6 passed (27) |
| M3 | registered | - | red | 2.8s | vitest 1 failed \| 6 passed (27) |
| M4 | registered | - | red | 0.8s | vitest 1 failed (4) |
| M5 | registered | - | red | 0.8s | vitest 1 failed \| 4 passed (5) |
| TM-acp-signals.ts:31-if1 | term | C1 | red | 0.6s | vitest 1 failed \| 20 passed (21) |
| TM-acp-signals.ts:32-nullish1 | term | C1 | red | 0.6s | vitest 6 failed \| 15 passed (21) |
| TM-acp-signals.ts:32-nullish2 | term | C1 | red | 0.6s | vitest 3 failed \| 18 passed (21) |
| TM-acp-signals.ts:33-if1 | term | C1 | red | 0.7s | vitest 7 failed \| 14 passed (21) |
| TM-acp-signals.ts:33-nullish2 | term | C1 | red | 0.8s | vitest 3 failed \| 18 passed (21) |
| TM-acp-signals.ts:33-nullish3 | term | C1 | red | 0.8s | vitest 5 failed \| 16 passed (21) |
| TM-acp-signals.ts:33-nullish4 | term | C1 | red | 0.7s | vitest 3 failed \| 18 passed (21) |
| TM-acp-signals.ts:33-nullish5 | term | C1 | green (동치) | 0.6s | vitest 21 passed (21) |
| TM-acp-signals.ts:34-nullish1 | term | C1 | red | 0.6s | vitest 4 failed \| 17 passed (21) |
| TM-acp-signals.ts:34-nullish2 | term | C1 | green (동치) | 0.6s | vitest 21 passed (21) |
| TM-acp-signals.ts:35-if1 | term | C1 | red | 0.6s | vitest 4 failed \| 17 passed (21) |
| TM-acp-signals.ts:38-ternary1 | term | C1 | red | 0.7s | vitest 2 failed \| 19 passed (21) |
| TM-acp-signals.ts:38-ternary2 | term | C1 | red | 0.6s | vitest 3 failed \| 18 passed (21) |
| TM-acp-signals.ts:38-nullish3 | term | C1 | red | 0.6s | vitest 2 failed \| 19 passed (21) |
| TM-acp-signals.ts:38-nullish4 | term | C1 | red | 0.6s | vitest 1 failed \| 20 passed (21) |
| TM-acp-signals.ts:64-if1 | term | C1 | red | 0.6s | vitest 2 failed \| 19 passed (21) |
| TM-acp-signals.ts:66-if1 | term | C1 | red | 0.6s | vitest 5 failed \| 16 passed (21) |
| TM-acp-signals.ts:68-if1 | term | C1 | red | 0.6s | vitest 1 failed \| 20 passed (21) |
| TM-acp-signals.ts:68-if2 | term | C1 | red | 0.6s | vitest 4 failed \| 17 passed (21) |
| TM-acp-signals.ts:69-if1 | term | C1 | red | 0.7s | vitest 4 failed \| 17 passed (21) |
| TM-acp-signals.ts:76-if1 | term | C1 | red | 0.6s | vitest 3 failed \| 18 passed (21) |
| TM-acp-signals.ts:77-ternary1 | term | C1 | red | 0.6s | vitest 10 failed \| 11 passed (21) |
| TM-acp-signals.ts:77-ternary2 | term | C1 | red | 0.6s | vitest 7 failed \| 14 passed (21) |
| TM-acp-signals.ts:78-if1 | term | C1 | red | 0.6s | vitest 6 failed \| 15 passed (21) |
| TM-acp-signals.ts:78-or2 | term | C1 | red | 0.6s | vitest 5 failed \| 16 passed (21) |
| TM-acp-signals.ts:78-or3 | term | C1 | red | 0.6s | vitest 1 failed \| 20 passed (21) |
| TM-acp-signals.ts:79-if1 | term | C1 | red | 0.6s | vitest 6 failed \| 15 passed (21) |
| TM-acp-signals.ts:79-or2 | term | C1 | red | 0.6s | vitest 1 failed \| 20 passed (21) |
| TM-acp-signals.ts:79-or3 | term | C1 | red | 0.7s | vitest 3 failed \| 18 passed (21) |
| TM-acp-signals.ts:80-candidate1 | term | C1 | red | 0.6s | vitest 6 failed \| 15 passed (21) |
| TM-acp-signals.ts:80-spread2 | term | C1 | red | 0.6s | vitest 6 failed \| 15 passed (21) |
| TM-channel.ts:332-nullish1 | term | C2 | red | 0.8s | vitest 1 failed \| 1 passed (27) |
| TM-channel.ts:332-nullish2 | term | C2 | red | 0.8s | vitest 1 failed (27) |
| TM-channel.ts:531-and1 | term | C2 | red | 0.8s | vitest 1 failed \| 19 passed (27) |
| TM-channel.ts:532-and1 | term | C2 | red | 2.8s | vitest 1 failed \| 8 passed (27) |
| TM-channel.ts:533-and1 | term | C2 | red | 2.8s | vitest 1 failed \| 6 passed (27) |
| TM-channel.ts:539-ternary1 | term | C2 | red | 0.8s | vitest 1 failed \| 6 passed (27) |
| TM-channel.ts:539-ternary2 | term | C2 | red | 2.8s | vitest 1 failed \| 9 passed (27) |
| TM-channel.ts:545-and1 | term | C2 | red | 0.8s | vitest 1 failed \| 7 passed (27) |
| TM-channel.ts:545-and2 | term | C2 | red | 0.9s | vitest 1 failed \| 19 passed (27) |
| TM-channel.ts:545-and3 | term | C2 | red | 0.7s | vitest 1 failed \| 9 passed (27) |
| TM-channel.ts:546-if1 | term | C2 | red | 2.7s | vitest 1 failed \| 6 passed (27) |
| TM-channel.ts:563-if1 | term | C2 | red | 2.7s | vitest 1 failed (27) |
| TM-channel.ts:565-ternary1 | term | C2 | red | 1.0s | vitest 1 failed \| 26 passed (27) |
| TM-channel.ts:565-ternary2 | term | C2 | red | 2.7s | vitest 1 failed \| 4 passed (27) |
| TM-channel.ts:565-and3 | term | C2 | green (동치) | 0.9s | vitest 27 passed (27) |
| TM-channel.ts:565-and4 | term | C2 | green (동치) | 1.0s | vitest 27 passed (27) |
| TM-channel.ts:634-or1 | term | C2 | red | 3.1s | vitest 1 failed \| 24 passed (27) |
| TM-channel.ts:634-or2 | term | C2 | red | 3.0s | vitest 1 failed \| 23 passed (27) |
| TM-channel.ts:634-or3 | term | C2 | red | 2.9s | vitest 1 failed \| 21 passed (27) |
| TM-channel.ts:635-if1 | term | C2 | red | 2.8s | vitest 1 failed \| 10 passed (27) |
| TM-channel.ts:641-ternary1 | term | C2 | red | 2.8s | vitest 1 failed \| 10 passed (27) |
| TM-channel.ts:641-ternary2 | term | C2 | red | 2.9s | vitest 1 failed \| 22 passed (27) |
| TM-channel.ts:646-ternary1 | term | C2 | red | 3.0s | vitest 1 failed \| 22 passed (27) |
| TM-channel.ts:646-ternary2 | term | C2 | red | 2.9s | vitest 1 failed \| 21 passed (27) |
| TM-channel.ts:778-nullish1 | term | C2 | red | 0.8s | vitest 1 failed \| 16 passed (27) |
| TM-channel.ts:778-nullish2 | term | C2 | red | 0.8s | vitest 1 failed \| 17 passed (27) |
| TM-channel.ts:779-ternary1 | term | C2 | green (동치) | 1.0s | vitest 27 passed (27) |
| TM-channel.ts:779-ternary2 | term | C2 | red | 1.0s | vitest 1 failed \| 16 passed (27) |
| TM-channel.ts:780-if1 | term | C2 | red | 0.9s | vitest 1 failed \| 16 passed (27) |
| TM-channel.ts:784-if1 | term | C2 | red | 0.9s | vitest 1 failed \| 11 passed (27) |
| TM-channel.ts:784-or2 | term | C2 | red | 3.0s | vitest 1 failed \| 25 passed (27) |
| TM-channel.ts:784-or3 | term | C2 | red | 0.9s | vitest 1 failed \| 11 passed (27) |
| TM-channel.ts:793-if1 | term | C2 | green (동치) | 1.0s | vitest 27 passed (27) |
| TM-channel.ts:797-if1 | term | C2 | red | 0.9s | vitest 1 failed \| 16 passed (27) |
| TM-channel.ts:800-if1 | term | C2 | red | 2.9s | vitest 1 failed \| 18 passed (27) |
| TM-adapter.ts:331-ternary1 | term | C3 | red | 0.8s | vitest 1 failed \| 1 passed (4) |
| TM-adapter.ts:331-ternary2 | term | C3 | red | 0.8s | vitest 1 failed (4) |
| TM-adapter.ts:331-and3 | term | C3 | red | 0.8s | vitest 1 failed \| 3 passed (4) |
| TM-adapter.ts:331-and4 | term | C3 | red | 0.7s | vitest 1 failed \| 1 passed (4) |
| TM-adapter.ts:331-and5 | term | C3 | red | 0.7s | vitest 1 failed \| 2 passed (4) |
| TM-adapter.ts:335-ternary1 | term | C3 | red | 0.8s | vitest 1 failed (4) |
| TM-adapter.ts:335-ternary2 | term | C3 | red | 0.8s | vitest 1 failed (4) |
| TM-adapter.ts:336-spread1 | term | C3 | red | 0.8s | vitest 1 failed (4) |
| TM-adapter.ts:336-candidate2 | term | C3 | red | 0.8s | vitest 1 failed (4) |
| TM-adapter.ts:342-spread1 | term | C3 | red | 0.8s | vitest 1 failed (4) |
| TM-adapter.ts:342-candidate2 | term | C3 | red | 0.8s | vitest 1 failed (4) |
| TM-adapter.ts:342-candidate3 | term | C3 | red | 0.8s | vitest 1 failed (4) |
| TM-acp-shadow.ts:19-if1 | term | C4 | red | 0.6s | vitest 1 failed \| 4 passed (5) |
| TM-acp-shadow.ts:21-if1 | term | C4 | red | 0.6s | vitest 1 failed \| 4 passed (5) |
| TM-acp-shadow.ts:21-and2 | term | C4 | red | 0.6s | vitest 1 failed \| 4 passed (5) |
| TM-acp-shadow.ts:21-and3 | term | C4 | red | 0.7s | vitest 1 failed \| 4 passed (5) |
| TM-acp-shadow.ts:23-if1 | term | C4 | red | 0.6s | vitest 1 failed \| 4 passed (5) |
| TM-acp-shadow.ts:26-if1 | term | C4 | red | 0.6s | vitest 1 failed \| 4 passed (5) |
| TM-acp-shadow.ts:26-and2 | term | C4 | red | 0.7s | vitest 1 failed \| 4 passed (5) |
| TM-acp-shadow.ts:26-and3 | term | C4 | red | 0.7s | vitest 1 failed \| 4 passed (5) |
| TM-acp-shadow.ts:26-and4 | term | C4 | red | 0.6s | vitest 1 failed \| 4 passed (5) |
