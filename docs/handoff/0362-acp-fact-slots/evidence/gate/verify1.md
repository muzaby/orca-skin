# gate 0362 · verify1 — **PASS**

| 항목 | 값 |
|---|---|
| 종류 | verify |
| head · 이번 라운드 기준 | `5fd8f72c` · `520ae9a3` |
| 경과 / 예산 | 126s / 600s |
| 보호 시험 | 8/8 동일 |
| pair | 10/10 통과 |
| 변이 | 89개 — red 87 · green 2 · SKIP 0 |
| 전체 CI | 이 게이트 밖 — GitHub Actions(ci.yml) 결과로 확인한다 |

## 찾은 것

없음

## pair

| pair | level | 결과 | 시간 | 요약 |
|---|---|---|---|---|
| VP-08 | UT | pass | 1.0s | vitest 9 passed (9) |
| VP-09 | UT | pass | 1.5s | vitest 53 passed (53) |
| VP-01 | IT | pass | 0.8s | vitest 7 passed (7) |
| VP-02 | IT | pass | 1.0s | vitest 18 passed (18) |
| VP-05 | IT | pass | 1.2s | vitest 12 passed (12) |
| VP-10 | IT | pass | 3.1s | vitest 81 passed (81) |
| VP-04 | IT | pass | 1.5s | vitest 12 passed (12) |
| VP-06 | IT | pass | 7.1s | vitest 154 passed (154) |
| VP-03 | ST | pass | 0.9s | vitest 6 passed (6) |
| VP-07 | AT | pass | 3.3s | vitest 39 passed (39) |

## 변이

| ID | 출처 | 자리 | 결과 | 시간 | 요약 |
|---|---|---|---|---|---|
| M1 | registered | - | red | 0.6s | vitest 1 failed \| 3 passed (7) |
| M2 | registered | - | red | 0.6s | vitest 1 failed \| 5 passed (7) |
| M3 | registered | - | red | 0.9s | vitest 1 failed \| 3 passed (29) |
| M4 | registered | - | red | 0.9s | Duration  533ms (transform 280ms, setup 154ms, import 586ms, tests 0ms, environment 0ms) |
| M5 | registered | - | red | 0.7s | vitest 1 failed \| 1 passed (6) |
| M6 | registered | - | red | 1.3s | vitest 1 failed \| 1 passed (10) |
| M7 | registered | - | red | 0.8s | vitest 1 failed (6) |
| M8 | registered | - | red | 1.6s | vitest 1 failed \| 2 passed (4) |
| M9 | registered | - | red | 1.2s | vitest 1 failed \| 3 passed (8) |
| M10 | registered | - | red | 1.3s | vitest 1 failed (8) |
| TM-acp-oo-meta.ts:22-spread1 | term | C1 | red | 0.9s | vitest 1 failed \| 4 passed (7) |
| TM-acp-oo-meta.ts:22-candidate2 | term | C1 | red | 0.8s | vitest 1 failed \| 1 passed (7) |
| TM-acp-oo-meta.ts:22-spread3 | term | C1 | red | 0.7s | vitest 1 failed \| 1 passed (7) |
| TM-acp-oo-meta.ts:22-candidate4 | term | C1 | red | 0.7s | vitest 1 failed \| 1 passed (7) |
| TM-acp-oo-meta.ts:25-ternary1 | term | C1 | red | 0.7s | vitest 1 failed \| 4 passed (7) |
| TM-acp-oo-meta.ts:25-ternary2 | term | C1 | red | 0.7s | vitest 1 failed \| 1 passed (7) |
| TM-acp-oo-meta.ts:25-and3 | term | C1 | red | 0.7s | vitest 1 failed \| 4 passed (7) |
| TM-acp-oo-meta.ts:25-and4 | term | C1 | red | 0.7s | vitest 1 failed \| 4 passed (7) |
| TM-acp-oo-meta.ts:25-and5 | term | C1 | red | 0.6s | vitest 1 failed \| 4 passed (7) |
| TM-acp-oo-meta.ts:32-candidate1 | term | C1 | red | 0.6s | vitest 1 failed \| 1 passed (7) |
| TM-acp-oo-meta.ts:33-candidate1 | term | C1 | red | 0.6s | vitest 1 failed \| 1 passed (7) |
| TM-acp-oo-meta.ts:34-candidate1 | term | C1 | red | 0.6s | vitest 1 failed \| 1 passed (7) |
| TM-acp-oo-meta.ts:35-spread1 | term | C1 | red | 0.6s | vitest 1 failed \| 1 passed (7) |
| TM-acp-oo-meta.ts:35-ternary2 | term | C1 | red | 0.6s | vitest 1 failed \| 1 passed (7) |
| TM-acp-oo-meta.ts:35-ternary3 | term | C1 | red | 0.6s | vitest 1 failed \| 1 passed (7) |
| TM-acp-oo-meta.ts:40-if1 | term | C1 | red | 0.5s | vitest 1 failed \| 2 passed (7) |
| TM-acp-oo-meta.ts:42-if1 | term | C1 | red | 0.5s | vitest 1 failed \| 2 passed (7) |
| TM-acp-oo-meta.ts:42-or2 | term | C1 | red | 0.6s | vitest 1 failed \| 2 passed (7) |
| TM-acp-oo-meta.ts:42-or3 | term | C1 | red | 0.7s | vitest 1 failed \| 2 passed (7) |
| TM-acp-oo-meta.ts:43-if1 | term | C1 | red | 0.6s | vitest 1 failed \| 2 passed (7) |
| TM-acp-oo-meta.ts:43-or2 | term | C1 | red | 0.6s | vitest 1 failed \| 2 passed (7) |
| TM-acp-oo-meta.ts:43-or3 | term | C1 | red | 0.6s | vitest 1 failed \| 2 passed (7) |
| TM-acp-oo-meta.ts:45-candidate1 | term | C1 | red | 0.6s | vitest 1 failed \| 1 passed (7) |
| TM-acp-oo-meta.ts:46-candidate1 | term | C1 | red | 0.5s | vitest 1 failed \| 1 passed (7) |
| TM-acp-oo-meta.ts:47-candidate1 | term | C1 | red | 0.6s | vitest 1 failed \| 1 passed (7) |
| TM-acp-oo-meta.ts:48-spread1 | term | C1 | red | 0.6s | vitest 1 failed \| 1 passed (7) |
| TM-acp-oo-meta.ts:48-ternary2 | term | C1 | red | 0.6s | vitest 1 failed \| 1 passed (7) |
| TM-acp-oo-meta.ts:48-ternary3 | term | C1 | red | 0.6s | vitest 1 failed \| 1 passed (7) |
| TM-acp-oo-meta.ts:56-if1 | term | C1 | red | 0.6s | vitest 1 failed \| 3 passed (7) |
| TM-acp-oo-meta.ts:57-ternary1 | term | C1 | red | 0.6s | vitest 1 failed \| 3 passed (7) |
| TM-acp-oo-meta.ts:57-ternary2 | term | C1 | red | 0.6s | vitest 1 failed \| 3 passed (7) |
| TM-acp-oo-meta.ts:61-spread1 | term | C1 | red | 0.6s | vitest 1 failed \| 3 passed (7) |
| TM-acp-oo-meta.ts:62-spread1 | term | C1 | red | 0.6s | vitest 1 failed \| 3 passed (7) |
| TM-acp-oo-meta.ts:61-ternary2 | term | C1 | red | 0.6s | vitest 1 failed \| 3 passed (7) |
| TM-acp-oo-meta.ts:61-ternary3 | term | C1 | red | 0.6s | vitest 1 failed \| 3 passed (7) |
| TM-acp-oo-meta.ts:61-and4 | term | C1 | red | 0.6s | vitest 1 failed \| 3 passed (7) |
| TM-acp-oo-meta.ts:61-and5 | term | C1 | red | 0.6s | vitest 1 failed \| 3 passed (7) |
| TM-acp-oo-meta.ts:62-ternary2 | term | C1 | red | 0.6s | vitest 1 failed \| 3 passed (7) |
| TM-acp-oo-meta.ts:62-ternary3 | term | C1 | red | 0.6s | vitest 1 failed \| 3 passed (7) |
| TM-acp-oo-meta.ts:62-and4 | term | C1 | red | 0.6s | vitest 1 failed \| 3 passed (7) |
| TM-acp-oo-meta.ts:62-and5 | term | C1 | red | 0.6s | vitest 1 failed \| 3 passed (7) |
| TM-acp-oo-meta.ts:66-ternary1 | term | C1 | red | 0.6s | vitest 1 failed \| 3 passed (7) |
| TM-acp-oo-meta.ts:66-ternary2 | term | C1 | red | 0.6s | vitest 1 failed \| 3 passed (7) |
| TM-acp-oo-meta.ts:85-ternary1 | term | C1 | red | 0.6s | vitest 1 failed \| 6 passed (7) |
| TM-acp-oo-meta.ts:85-ternary2 | term | C1 | red | 0.6s | vitest 1 failed \| 6 passed (7) |
| TM-acp-content.ts:461-ternary1 | term | C2 | red | 1.0s | Duration  625ms (transform 393ms, setup 214ms, import 1.08s, tests 0ms, environment 0ms) |
| TM-acp-content.ts:461-ternary2 | term | C2 | red | 0.9s | vitest 1 failed \| 3 passed (38) |
| TM-acp-content.ts:548-candidate1 | term | C3 | red | 0.9s | vitest 1 failed \| 25 passed (27) |
| TM-acp-content.ts:549-candidate1 | term | C3 | red | 0.9s | vitest 1 failed \| 25 passed (27) |
| TM-acp-content.ts:550-spread1 | term | C3 | red | 0.9s | vitest 1 failed \| 26 passed (27) |
| TM-acp-content.ts:553-spread1 | term | C3 | red | 0.9s | vitest 1 failed \| 26 passed (27) |
| TM-acp-content.ts:550-ternary2 | term | C3 | red | 0.9s | vitest 1 failed \| 25 passed (27) |
| TM-acp-content.ts:550-ternary3 | term | C3 | red | 0.8s | vitest 1 failed \| 26 passed (27) |
| TM-acp-content.ts:553-ternary2 | term | C3 | red | 0.8s | vitest 1 failed \| 25 passed (27) |
| TM-acp-content.ts:553-ternary3 | term | C3 | red | 0.8s | vitest 1 failed \| 26 passed (27) |
| TM-acp-lifecycle.ts:85-if1 | term | C4 | red | 0.9s | vitest 1 failed \| 5 passed (32) |
| TM-acp-lifecycle.ts:88-spread1 | term | C4 | red | 0.9s | vitest 1 failed (32) |
| TM-acp-lifecycle.ts:89-spread1 | term | C4 | red | 0.8s | vitest 1 failed (32) |
| TM-acp-lifecycle.ts:88-ternary2 | term | C4 | red | 0.8s | vitest 1 failed \| 20 passed \| 7 skipped (32) |
| TM-acp-lifecycle.ts:88-ternary3 | term | C4 | red | 0.8s | vitest 1 failed \| 19 passed \| 7 skipped (32) |
| TM-acp-lifecycle.ts:89-ternary2 | term | C4 | red | 0.9s | vitest 1 failed \| 25 passed (32) |
| TM-acp-lifecycle.ts:89-ternary3 | term | C4 | red | 0.8s | vitest 1 failed (32) |
| TM-acp-lifecycle.ts:92-ternary1 | term | C4 | red | 0.8s | vitest 1 failed \| 1 passed (32) |
| TM-acp-lifecycle.ts:92-ternary2 | term | C4 | red | 0.8s | vitest 1 failed (32) |
| TM-acp-lifecycle.ts:183-if1 | term | C4 | red | 0.8s | vitest 1 failed \| 21 passed \| 7 skipped (32) |
| TM-adapter.ts:1276-if1 | term | C5 | red | 1.3s | vitest 1 failed \| 2 passed (4) |
| TM-channel.ts:875-ternary1 | term | C8 | red | 4.1s | vitest 1 failed \| 16 passed \| 17 skipped (35) |
| TM-channel.ts:875-ternary2 | term | C8 | red | 1.1s | vitest 1 failed \| 13 passed \| 21 skipped (35) |
| TM-channel.ts:878-candidate1 | term | C8 | red | 4.0s | vitest 1 failed \| 16 passed \| 17 skipped (35) |
| TM-channel.ts:879-spread1 | term | C8 | red | 1.0s | vitest 1 failed \| 11 passed \| 22 skipped (35) |
| TM-channel.ts:880-candidate1 | term | C8 | red | 4.1s | vitest 1 failed \| 16 passed \| 17 skipped (35) |
| TM-channel.ts:879-ternary2 | term | C8 | green (동치) | 1.2s | vitest 35 passed (35) |
| TM-channel.ts:879-ternary3 | term | C8 | red | 1.1s | vitest 1 failed \| 11 passed \| 22 skipped (35) |
| TM-channel.ts:882-if1 | term | C8 | red | 1.0s | vitest 1 failed \| 10 passed \| 23 skipped (35) |
| TM-channel.ts:882-and2 | term | C8 | red | 4.1s | vitest 1 failed \| 28 passed \| 6 skipped (35) |
| TM-channel.ts:882-and3 | term | C8 | green (동치) | 1.4s | vitest 35 passed (35) |
| TM-channel.ts:893-if1 | term | C8 | red | 4.2s | vitest 1 failed \| 27 passed \| 6 skipped (35) |
| TM-channel.ts:893-ternary2 | term | C8 | red | 4.2s | vitest 1 failed \| 28 passed \| 5 skipped (35) |
| TM-channel.ts:893-ternary3 | term | C8 | red | 4.1s | vitest 1 failed \| 28 passed \| 6 skipped (35) |
