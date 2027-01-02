# gate 0353 · verify1 — **PASS**

| 항목 | 값 |
|---|---|
| 종류 | verify |
| head · 이번 라운드 기준 | `88a07ed6` · `253178e5` |
| 경과 / 예산 | 124s / 600s |
| 보호 시험 | 5/5 동일 |
| pair | 8/8 통과 |
| 변이 | 103개 — red 103 · green 0 · SKIP 0 |
| 전체 CI | 이 게이트 밖 — GitHub Actions(ci.yml) 결과로 확인한다 |

## 찾은 것

없음

## pair

| pair | level | 결과 | 시간 | 요약 |
|---|---|---|---|---|
| VP-08 | UT | pass | 0.9s | vitest 30 passed (30) |
| VP-09 | UT | pass | 4.8s | vitest 103 passed (103) |
| VP-05 | IT | pass | 0.7s | vitest 11 passed (11) |
| VP-06 | IT | pass | 2.6s | vitest 23 passed (23) |
| VP-04 | ST | pass | 1.8s | vitest 155 passed (155) |
| VP-01 | AT | pass | 1.6s | vitest 5 passed (5) |
| VP-03 | AT | pass | 5.2s | vitest 9 passed | 5 skipped (14) |
| VP-02 | AT | pass | 0.7s | vitest 3 passed (3) |

## 변이

| ID | 출처 | 자리 | 결과 | 시간 | 요약 |
|---|---|---|---|---|---|
| M1 | registered | - | red | 0.7s | vitest 1 failed \| 8 passed (18) |
| M2 | registered | - | red | 0.7s | Duration  321ms (transform 284ms, setup 141ms, import 265ms, tests 0ms, environment 0ms) |
| M3 | registered | - | red | 1.1s | vitest 1 failed \| 1 passed \| 1 skipped (10) |
| M4 | registered | - | red | 1.3s | vitest 1 failed \| 2 passed (17) |
| M5 | registered | - | red | 0.6s | vitest 1 failed \| 5 passed (24) |
| TM-acp-prompt.ts:51-nullish1 | term | C1 | red | 0.6s | Duration  236ms (transform 189ms, setup 135ms, import 98ms, tests 0ms, environment 0ms) |
| TM-acp-prompt.ts:51-nullish2 | term | C1 | red | 0.6s | vitest 1 failed \| 14 passed (24) |
| TM-acp-prompt.ts:53-candidate1 | term | C1 | red | 0.7s | vitest 1 failed \| 13 passed (24) |
| TM-acp-prompt.ts:54-candidate1 | term | C1 | red | 0.7s | vitest 1 failed \| 13 passed (24) |
| TM-acp-prompt.ts:55-candidate1 | term | C1 | red | 0.7s | vitest 1 failed \| 13 passed (24) |
| TM-acp-prompt.ts:56-spread1 | term | C1 | red | 0.7s | vitest 1 failed \| 13 passed (24) |
| TM-acp-prompt.ts:57-spread1 | term | C1 | red | 0.7s | vitest 1 failed \| 13 passed (24) |
| TM-acp-prompt.ts:56-ternary2 | term | C1 | red | 0.6s | Duration  267ms (transform 200ms, setup 148ms, import 115ms, tests 0ms, environment 0ms) |
| TM-acp-prompt.ts:56-ternary3 | term | C1 | red | 0.7s | vitest 1 failed \| 13 passed (24) |
| TM-acp-prompt.ts:59-nullish1 | term | C1 | red | 0.7s | Duration  273ms (transform 230ms, setup 159ms, import 121ms, tests 0ms, environment 0ms) |
| TM-acp-prompt.ts:59-nullish2 | term | C1 | red | 0.6s | vitest 1 failed \| 14 passed (24) |
| TM-acp-prompt.ts:61-candidate1 | term | C1 | red | 0.7s | vitest 1 failed \| 13 passed (24) |
| TM-acp-prompt.ts:62-candidate1 | term | C1 | red | 0.6s | vitest 1 failed \| 13 passed (24) |
| TM-acp-prompt.ts:63-candidate1 | term | C1 | red | 0.7s | vitest 1 failed \| 13 passed (24) |
| TM-acp-prompt.ts:64-candidate1 | term | C1 | red | 0.6s | vitest 1 failed \| 13 passed (24) |
| TM-acp-prompt.ts:65-spread1 | term | C1 | red | 0.8s | vitest 1 failed \| 13 passed (24) |
| TM-acp-prompt.ts:66-spread1 | term | C1 | red | 0.7s | vitest 1 failed \| 7 passed \| 6 skipped (24) |
| TM-acp-prompt.ts:65-ternary2 | term | C1 | red | 0.7s | vitest 1 failed \| 6 passed \| 5 skipped (24) |
| TM-acp-prompt.ts:65-ternary3 | term | C1 | red | 0.7s | vitest 1 failed \| 13 passed (24) |
| TM-acp-prompt.ts:69-candidate1 | term | C1 | red | 0.6s | vitest 1 failed \| 13 passed (24) |
| TM-acp-prompt.ts:70-candidate1 | term | C1 | red | 0.6s | Duration  263ms (transform 231ms, setup 155ms, import 122ms, tests 0ms, environment 0ms) |
| TM-acp-prompt.ts:71-spread1 | term | C1 | red | 0.7s | vitest 1 failed \| 13 passed (24) |
| TM-acp-prompt.ts:72-spread1 | term | C1 | red | 0.7s | vitest 1 failed \| 13 passed (24) |
| TM-acp-prompt.ts:71-ternary2 | term | C1 | red | 0.7s | vitest 1 failed \| 4 passed \| 7 skipped (24) |
| TM-acp-prompt.ts:71-ternary3 | term | C1 | red | 0.7s | vitest 1 failed \| 7 passed \| 6 skipped (24) |
| TM-acp-prompt.ts:72-ternary2 | term | C1 | red | 0.7s | Duration  293ms (transform 255ms, setup 178ms, import 132ms, tests 0ms, environment 0ms) |
| TM-acp-prompt.ts:72-ternary3 | term | C1 | red | 0.7s | vitest 1 failed \| 13 passed (24) |
| TM-acp-prompt.ts:196-if1 | term | C2 | red | 0.6s | vitest 1 failed \| 20 passed (24) |
| TM-acp-prompt.ts:205-if1 | term | C2 | red | 0.8s | vitest 1 failed \| 12 passed \| 3 skipped (24) |
| TM-acp-prompt.ts:205-if2 | term | C2 | red | 0.7s | vitest 1 failed \| 8 passed \| 7 skipped (24) |
| TM-acp-prompt.ts:223-nullish1 | term | C2 | red | 0.7s | vitest 1 failed \| 8 passed (24) |
| TM-acp-prompt.ts:223-nullish2 | term | C2 | red | 0.7s | vitest 1 failed \| 13 passed \| 6 skipped (24) |
| TM-acp-prompt.ts:225-if1 | term | C2 | red | 0.6s | Duration  260ms (transform 186ms, setup 139ms, import 114ms, tests 0ms, environment 0ms) |
| TM-acp-prompt.ts:233-if1 | term | C2 | red | 0.7s | vitest 1 failed \| 8 passed \| 9 skipped (24) |
| TM-acp-prompt.ts:244-if1 | term | C2 | red | 0.8s | Duration  287ms (transform 219ms, setup 166ms, import 126ms, tests 0ms, environment 0ms) |
| TM-acp-prompt.ts:248-if1 | term | C2 | red | 0.7s | Duration  290ms (transform 233ms, setup 143ms, import 125ms, tests 0ms, environment 0ms) |
| TM-acp-prompt.ts:256-if1 | term | C2 | red | 0.7s | vitest 1 failed \| 20 passed (24) |
| TM-acp-prompt.ts:256-and2 | term | C2 | red | 0.8s | vitest 1 failed \| 17 passed (24) |
| TM-acp-prompt.ts:256-and3 | term | C2 | red | 0.7s | Duration  331ms (transform 273ms, setup 198ms, import 134ms, tests 0ms, environment 0ms) |
| TM-acp-port.ts:92-ternary1 | term | C3 | red | 0.7s | Duration  264ms (transform 213ms, setup 168ms, import 103ms, tests 0ms, environment 0ms) |
| TM-acp-port.ts:92-ternary2 | term | C3 | red | 0.6s | vitest 1 failed \| 5 passed (22) |
| TM-acp-port.ts:98-if1 | term | C3 | red | 0.7s | vitest 1 failed \| 5 passed \| 10 skipped (22) |
| TM-acp-port.ts:102-ternary1 | term | C3 | red | 0.7s | vitest 1 failed \| 7 passed \| 7 skipped (22) |
| TM-acp-port.ts:102-ternary2 | term | C3 | red | 0.7s | Duration  262ms (transform 177ms, setup 122ms, import 99ms, tests 0ms, environment 0ms) |
| TM-acp-port.ts:102-or3 | term | C3 | red | 0.8s | vitest 1 failed \| 14 passed (22) |
| TM-acp-port.ts:102-or4 | term | C3 | red | 0.8s | vitest 1 failed \| 5 passed (22) |
| TM-acp-port.ts:102-or5 | term | C3 | red | 0.7s | Duration  295ms (transform 211ms, setup 188ms, import 92ms, tests 0ms, environment 0ms) |
| TM-session-runtime.ts:702-if1 | term | C4 | red | 0.8s | vitest 1 failed \| 4 passed \| 10 skipped (18) |
| TM-session-runtime.ts:702-and2 | term | C4 | red | 0.8s | vitest 1 failed \| 2 passed \| 10 skipped (18) |
| TM-session-runtime.ts:702-and3 | term | C4 | red | 0.8s | Duration  383ms (transform 344ms, setup 166ms, import 318ms, tests 0ms, environment 0ms) |
| TM-session-runtime.ts:703-ternary1 | term | C4 | red | 0.8s | vitest 1 failed \| 5 passed \| 9 skipped (18) |
| TM-session-runtime.ts:703-ternary2 | term | C4 | red | 0.8s | vitest 1 failed \| 7 passed \| 8 skipped (18) |
| TM-session-runtime.ts:706-nullish1 | term | C4 | red | 0.7s | vitest 1 failed \| 3 passed \| 10 skipped (18) |
| TM-session-runtime.ts:706-nullish2 | term | C4 | red | 0.8s | vitest 1 failed \| 8 passed \| 5 skipped (18) |
| TM-session-runtime.ts:708-if1 | term | C4 | red | 0.8s | vitest 1 failed \| 6 passed (18) |
| TM-session-runtime.ts:708-and2 | term | C4 | red | 0.7s | vitest 1 failed \| 2 passed \| 10 skipped (18) |
| TM-session-runtime.ts:708-and3 | term | C4 | red | 0.7s | vitest 1 failed \| 6 passed (18) |
| TM-session-runtime.ts:722-if1 | term | C4 | red | 0.7s | vitest 1 failed \| 13 passed (18) |
| TM-session-runtime.ts:723-if1 | term | C4 | red | 0.8s | vitest 1 failed \| 10 passed (18) |
| TM-session-runtime.ts:728-if1 | term | C4 | red | 0.8s | Duration  398ms (transform 329ms, setup 151ms, import 337ms, tests 0ms, environment 0ms) |
| TM-session-runtime.ts:730-nullish1 | term | C4 | red | 0.8s | vitest 1 failed \| 8 passed (18) |
| TM-session-runtime.ts:730-nullish2 | term | C4 | red | 0.8s | vitest 1 failed \| 11 passed \| 5 skipped (18) |
| TM-session-runtime.ts:745-if1 | term | C4 | red | 0.7s | vitest 1 failed \| 12 passed (18) |
| TM-session-runtime.ts:745-or2 | term | C4 | red | 0.7s | vitest 1 failed \| 12 passed (18) |
| TM-session-runtime.ts:745-or3 | term | C4 | red | 0.8s | vitest 1 failed \| 15 passed (18) |
| TM-session-runtime.ts:747-if1 | term | C4 | red | 0.7s | vitest 1 failed \| 14 passed (18) |
| TM-session-runtime.ts:750-if1 | term | C4 | red | 0.7s | vitest 1 failed \| 8 passed (18) |
| TM-session-runtime.ts:751-if1 | term | C4 | red | 0.7s | vitest 1 failed \| 8 passed (18) |
| TM-adapter.ts:987-nullish1 | term | C5 | red | 1.1s | vitest 1 failed \| 1 skipped (10) |
| TM-adapter.ts:987-nullish2 | term | C5 | red | 1.1s | vitest 1 failed \| 1 skipped (10) |
| TM-adapter.ts:988-if1 | term | C5 | red | 1.1s | vitest 1 failed \| 1 skipped (10) |
| TM-adapter.ts:993-and1 | term | C5 | red | 1.1s | vitest 1 failed \| 2 passed \| 1 skipped (10) |
| TM-adapter.ts:993-and2 | term | C5 | red | 1.1s | vitest 1 failed \| 2 passed \| 1 skipped (10) |
| TM-adapter.ts:995-nullish1 | term | C5 | red | 1.1s | vitest 1 failed \| 1 passed \| 1 skipped (10) |
| TM-adapter.ts:995-nullish2 | term | C5 | red | 1.1s | vitest 1 failed \| 1 passed \| 1 skipped (10) |
| TM-adapter.ts:999-ternary1 | term | C5 | red | 1.2s | vitest 1 failed \| 2 passed \| 1 skipped (10) |
| TM-adapter.ts:999-ternary2 | term | C5 | red | 1.1s | vitest 1 failed \| 2 passed \| 1 skipped (10) |
| TM-adapter.ts:999-spread3 | term | C5 | red | 1.1s | Duration  731ms (transform 827ms, setup 148ms, import 1.03s, tests 0ms, environment 0ms) |
| TM-adapter.ts:999-candidate4 | term | C5 | red | 1.0s | vitest 1 failed \| 2 passed \| 1 skipped (10) |
| TM-adapter.ts:1004-if1 | term | C5 | red | 1.0s | vitest 1 failed \| 6 passed (10) |
| TM-adapter.ts:1007-if1 | term | C5 | red | 1.1s | vitest 1 failed \| 1 passed \| 1 skipped (10) |
| TM-adapter.ts:1012-if1 | term | C5 | red | 1.2s | vitest 1 failed \| 7 passed (10) |
| TM-adapter.ts:1014-if1 | term | C5 | red | 1.1s | vitest 1 failed \| 7 passed (10) |
| TM-adapter.ts:1021-if1 | term | C5 | red | 1.1s | vitest 1 failed \| 2 passed \| 1 skipped (10) |
| TM-channel.ts:603-if1 | term | C6 | red | 1.2s | vitest 1 failed \| 3 passed (17) |
| TM-channel.ts:606-if1 | term | C6 | red | 1.4s | vitest 1 failed \| 5 passed \| 3 skipped (17) |
| TM-channel.ts:613-and1 | term | C6 | red | 4.9s | vitest 1 failed \| 5 passed (17) |
| TM-channel.ts:613-and2 | term | C6 | red | 1.4s | vitest 1 failed \| 9 passed \| 1 skipped (17) |
| TM-channel.ts:614-if1 | term | C6 | red | 1.5s | vitest 1 failed \| 7 passed \| 6 skipped (17) |
| TM-channel.ts:487-spread1 | term | C7 | red | 1.3s | vitest 1 failed \| 7 passed \| 7 skipped (17) |
| TM-channel.ts:646-if1 | term | C8 | red | 5.5s | vitest 1 failed \| 14 passed (17) |
| TM-channel.ts:646-and2 | term | C8 | red | 1.2s | vitest 1 failed \| 9 passed (17) |
| TM-channel.ts:646-and3 | term | C8 | red | 1.8s | vitest 1 failed \| 15 passed (17) |
| TM-channel.ts:649-if1 | term | C8 | red | 1.9s | vitest 1 failed \| 16 passed (17) |
| TM-channel.ts:652-if1 | term | C8 | red | 1.4s | vitest 1 failed \| 5 passed (17) |
| TM-channel.ts:654-if1 | term | C8 | red | 1.4s | vitest 1 failed \| 6 passed (17) |
| TM-channel.ts:668-ternary1 | term | C8 | red | 1.4s | vitest 1 failed \| 10 passed (17) |
| TM-channel.ts:668-ternary2 | term | C8 | red | 1.7s | vitest 1 failed \| 13 passed (17) |
