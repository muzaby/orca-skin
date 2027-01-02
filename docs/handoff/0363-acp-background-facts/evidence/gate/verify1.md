# gate 0363 · verify1 — **PASS**

| 항목 | 값 |
|---|---|
| 종류 | verify |
| head · 이번 라운드 기준 | `d0f4e7b7` · `e2667414` |
| 경과 / 예산 | 193s / 600s |
| 보호 시험 | 12/12 동일 |
| pair | 14/14 통과 |
| 변이 | 70개 — red 70 · green 0 · SKIP 0 |
| 전체 CI | 이 게이트 밖 — GitHub Actions(ci.yml) 결과로 확인한다 |

## 찾은 것

없음

## pair

| pair | level | 결과 | 시간 | 요약 |
|---|---|---|---|---|
| VP-05 | UT | pass | 3.7s | vitest 103 passed (103) |
| VP-07 | UT | pass | 1.3s | vitest 106 passed (106) |
| VP-08 | UT | pass | 0.9s | vitest 30 passed (30) |
| VP-10 | UT | pass | 2.2s | vitest 53 passed (53) |
| VP-01 | IT | pass | 2.3s | vitest 2 passed (2) |
| VP-02 | IT | pass | 1.4s | vitest 2 passed (2) |
| VP-03 | IT | pass | 1.2s | vitest 2 passed (2) |
| VP-04 | IT | pass | 1.1s | vitest 1 passed (1) |
| VP-09 | IT | pass | 4.6s | vitest 221 passed (221) |
| VP-13 | IT | pass | 25.8s | vitest 408 passed (408) |
| VP-14 | IT | pass | 16.5s | node --test fail 0 |
| VP-06 | ST | pass | 1.1s | vitest 3 passed (3) |
| VP-11 | AT | pass | 2.2s | vitest 3 passed (3) |
| VP-12 | AT | pass | 0.8s | vitest 3 passed (3) |

## 변이

| ID | 출처 | 자리 | 결과 | 시간 | 요약 |
|---|---|---|---|---|---|
| M1 | registered | - | red | 1.5s | vitest 1 failed (2) |
| M2 | registered | - | red | 1.4s | vitest 1 failed (2) |
| M3 | registered | - | red | 1.6s | vitest 1 failed (2) |
| M4 | registered | - | red | 4.3s | vitest 1 failed (2) |
| M5 | registered | - | red | 4.3s | vitest 1 failed \| 1 passed (2) |
| M6 | registered | - | red | 1.1s | vitest 1 failed (1) |
| M7 | registered | - | red | 2.4s | vitest 1 failed \| 2 passed (3) |
| M8 | registered | - | red | 2.1s | vitest 1 failed \| 2 passed (3) |
| M9 | registered | - | red | 1.1s | vitest 1 failed (3) |
| M10 | registered | - | red | 1.3s | vitest 1 failed \| 89 passed (98) |
| M11 | registered | - | red | 2.1s | vitest 1 failed (2) |
| TM-acp-background-facts.ts:26-ternary1 | term | C2 | red | 1.5s | vitest 1 failed \| 1 passed (8) |
| TM-acp-background-facts.ts:26-ternary2 | term | C2 | red | 1.5s | vitest 1 failed \| 1 passed (8) |
| TM-acp-background-facts.ts:26-spread3 | term | C2 | red | 1.5s | vitest 1 failed \| 1 passed (8) |
| TM-acp-background-facts.ts:26-candidate4 | term | C2 | red | 1.5s | vitest 1 failed \| 1 passed (8) |
| TM-acp-background-facts.ts:31-ternary1 | term | C2 | red | 1.5s | vitest 1 failed (8) |
| TM-acp-background-facts.ts:31-ternary2 | term | C2 | red | 1.5s | vitest 1 failed (8) |
| TM-acp-background-facts.ts:51-if1 | term | C3 | red | 1.1s | vitest 1 failed \| 3 passed (7) |
| TM-acp-background-facts.ts:51-and2 | term | C3 | red | 1.1s | vitest 1 failed \| 3 passed (7) |
| TM-acp-background-facts.ts:51-and3 | term | C3 | red | 1.1s | vitest 1 failed \| 4 passed (7) |
| TM-acp-background-facts.ts:53-spread1 | term | C3 | red | 1.0s | vitest 1 failed \| 3 passed (7) |
| TM-acp-background-facts.ts:54-candidate1 | term | C3 | red | 1.0s | vitest 1 failed \| 3 passed (7) |
| TM-acp-background-facts.ts:55-candidate1 | term | C3 | red | 1.1s | vitest 1 failed \| 3 passed (7) |
| TM-acp-background-facts.ts:55-spread2 | term | C3 | red | 1.1s | vitest 1 failed \| 3 passed (7) |
| TM-acp-background-facts.ts:55-candidate3 | term | C3 | red | 1.1s | vitest 1 failed \| 3 passed (7) |
| TM-acp-background-facts.ts:55-spread4 | term | C3 | red | 1.1s | vitest 1 failed \| 3 passed (7) |
| TM-acp-background-facts.ts:55-candidate5 | term | C3 | red | 1.1s | vitest 1 failed \| 3 passed (7) |
| TM-acp-background-facts.ts:57-if1 | term | C3 | red | 1.1s | vitest 1 failed \| 3 passed (7) |
| TM-acp-background-facts.ts:57-and2 | term | C3 | red | 1.0s | vitest 1 failed \| 4 passed (7) |
| TM-acp-background-facts.ts:57-and3 | term | C3 | red | 1.0s | vitest 1 failed \| 4 passed (7) |
| TM-acp-background-facts.ts:59-spread1 | term | C3 | red | 1.0s | vitest 1 failed \| 3 passed (7) |
| TM-acp-background-facts.ts:60-candidate1 | term | C3 | red | 1.1s | vitest 1 failed \| 3 passed (7) |
| TM-acp-background-facts.ts:61-candidate1 | term | C3 | red | 1.1s | vitest 1 failed \| 3 passed (7) |
| TM-acp-background-facts.ts:61-spread2 | term | C3 | red | 1.1s | vitest 1 failed \| 3 passed (7) |
| TM-acp-background-facts.ts:61-candidate3 | term | C3 | red | 1.1s | vitest 1 failed \| 3 passed (7) |
| TM-acp-background-facts.ts:61-spread4 | term | C3 | red | 1.2s | vitest 1 failed \| 3 passed (7) |
| TM-acp-background-facts.ts:61-candidate5 | term | C3 | red | 1.3s | vitest 1 failed \| 3 passed (7) |
| TM-acp-background-facts.ts:63-spread1 | term | C3 | red | 1.2s | vitest 1 failed \| 4 passed (7) |
| TM-acp-background-facts.ts:63-candidate2 | term | C3 | red | 1.3s | vitest 1 failed \| 4 passed (7) |
| TM-adapter.ts:346-ternary1 | term | C6 | red | 1.3s | vitest 1 failed (1) |
| TM-adapter.ts:346-ternary2 | term | C6 | red | 1.1s | vitest 1 failed (1) |
| TM-channel.ts:843-if1 | term | C9 | red | 2.0s | vitest 1 failed \| 9 passed \| 2 skipped (34) |
| TM-channel.ts:843-or2 | term | C9 | red | 1.9s | vitest 1 failed \| 11 passed (34) |
| TM-channel.ts:843-or3 | term | C9 | red | 4.4s | vitest 1 failed \| 32 passed (34) |
| TM-session-runtime.ts:1363-if1 | term | C11 | red | 1.2s | vitest 1 failed (3) |
| TM-session-runtime.ts:1368-if1 | term | C11 | red | 1.1s | vitest 1 failed (3) |
| TM-session-runtime.ts:1368-if2 | term | C11 | red | 1.1s | vitest 1 failed (3) |
| TM-session-runtime.ts:1370-if1 | term | C11 | red | 1.1s | vitest 1 failed (3) |
| TM-session-runtime.ts:1136-if1 | term | C12 | red | 1.2s | vitest 1 failed \| 15 passed \| 83 skipped (101) |
| TM-session-runtime.ts:1138-if1 | term | C12 | red | 1.4s | vitest 1 failed \| 90 passed (101) |
| TM-session-runtime.ts:1146-if1 | term | C12 | red | 1.3s | vitest 1 failed \| 27 passed \| 73 skipped (101) |
| TM-session-runtime.ts:1146-if2 | term | C12 | red | 1.4s | vitest 1 failed \| 92 passed (101) |
| TM-background-fact-event.ts:34-ternary1 | term | C13 | red | 2.1s | vitest 1 failed \| 6 passed (11) |
| TM-background-fact-event.ts:34-ternary2 | term | C13 | red | 2.1s | vitest 1 failed \| 6 passed (11) |
| TM-background-fact-event.ts:41-ternary1 | term | C13 | red | 2.1s | vitest 1 failed \| 6 passed (11) |
| TM-background-fact-event.ts:41-ternary2 | term | C13 | red | 2.2s | vitest 1 failed \| 6 passed (11) |
| TM-persistence-receiver.ts:167-if1 | term | C16 | red | 2.4s | vitest 1 failed \| 1 passed (5) |
| TM-backgroundStore.ts:121-if1 | term | C17 | red | 0.9s | vitest 1 failed \| 13 passed (17) |
| TM-backgroundStore.ts:121-or2 | term | C17 | red | 0.9s | vitest 1 failed \| 13 passed (17) |
| TM-backgroundStore.ts:121-or3 | term | C17 | red | 0.9s | vitest 1 failed \| 14 passed (17) |
| TM-backgroundStore.ts:124-nullish1 | term | C17 | red | 0.9s | vitest 1 failed (17) |
| TM-backgroundStore.ts:124-nullish2 | term | C17 | red | 0.9s | vitest 1 failed \| 5 passed (17) |
| TM-backgroundStore.ts:131-candidate1 | term | C17 | red | 0.9s | vitest 1 failed (17) |
| TM-backgroundStore.ts:131-spread2 | term | C17 | red | 0.9s | vitest 1 failed \| 14 passed (17) |
| TM-backgroundStore.ts:131-candidate3 | term | C17 | red | 0.9s | Duration  402ms (transform 401ms, setup 185ms, import 310ms, tests 0ms, environment 0ms) |
| TM-nativeResourceState.ts:237-if1 | term | C18 | red | 0.9s | vitest 1 failed \| 5 passed (14) |
| TM-nativeResourceState.ts:239-if1 | term | C18 | red | 0.9s | vitest 1 failed \| 7 passed (14) |
| TM-nativeResourceState.ts:240-if1 | term | C18 | red | 0.9s | vitest 1 failed \| 5 passed (14) |
| TM-nativeResourceState.ts:240-if2 | term | C18 | red | 0.9s | vitest 1 failed \| 5 passed (14) |
| TM-nativeResourceState.ts:241-if1 | term | C18 | red | 0.9s | vitest 1 failed \| 5 passed (14) |
