# gate 0366 · verify1 — **PASS**

| 항목 | 값 |
|---|---|
| 종류 | verify |
| head · 이번 라운드 기준 | `9364b7c7` · `46219831` |
| 경과 / 예산 | 163s / 600s |
| 보호 시험 | 49/49 동일 |
| pair | 19/19 통과 |
| 변이 | 44개 — red 44 · green 0 · SKIP 0 |
| 전체 CI | 이 게이트 밖 — GitHub Actions(ci.yml) 결과로 확인한다 |

## 찾은 것

없음

## pair

| pair | level | 결과 | 시간 | 요약 |
|---|---|---|---|---|
| VP-15 | UT | pass | 1.6s | vitest 14 passed (14) |
| VP-16 | UT | pass | 1.0s | vitest 5 passed (5) |
| VP-17 | UT | pass | 11.3s | vitest 443 passed (443) |
| VP-18 | UT | pass | 8.6s | vitest 440 passed (440) |
| VP-19 | UT | pass | 0.8s | node --test fail 0 |
| VP-08 | IT | pass | 1.5s | vitest 16 passed (16) |
| VP-09 | IT | pass | 1.4s | vitest 7 passed (7) |
| VP-10 | IT | pass | 1.6s | vitest 4 passed (4) |
| VP-11 | IT | pass | 5.4s | vitest 137 passed (137) |
| VP-12 | IT | pass | 4.4s | vitest 88 passed (88) |
| VP-13 | IT | pass | 10.8s | vitest 253 passed (253) |
| VP-14 | IT | pass | 3.5s | check-ui-thread: OK |
| VP-03 | ST | pass | 1.1s | vitest 4 passed | 16 skipped (20) |
| VP-04 | ST | pass | 1.1s | vitest 4 passed | 16 skipped (20) |
| VP-05 | ST | pass | 1.2s | vitest 5 passed | 15 skipped (20) |
| VP-06 | ST | pass | 2.3s | vitest 2 passed (2) |
| VP-07 | ST | pass | 3.1s | vitest 2 passed (2) |
| VP-01 | AT | pass | 3.5s | vitest 82 passed (82) |
| VP-02 | AT | pass | 1.4s | vitest 6 passed (6) |

## 변이

| ID | 출처 | 자리 | 결과 | 시간 | 요약 |
|---|---|---|---|---|---|
| M1 | registered | - | red | 2.4s | vitest 1 failed \| 1 passed (4) |
| M2 | registered | - | red | 1.5s | vitest 1 failed \| 2 passed (4) |
| M3 | registered | - | red | 1.4s | vitest 1 failed \| 5 passed (7) |
| M4 | registered | - | red | 1.6s | vitest 1 failed \| 3 passed (7) |
| M5 | registered | - | red | 1.6s | vitest 1 failed (7) |
| M6 | registered | - | red | 1.3s | vitest 1 failed \| 2 passed (7) |
| M7 | registered | - | red | 1.0s | vitest 1 failed \| 16 skipped (20) |
| M8 | registered | - | red | 1.0s | vitest 1 failed \| 16 skipped (20) |
| M9 | registered | - | red | 1.1s | vitest 1 failed \| 1 passed \| 15 skipped (20) |
| M10 | registered | - | red | 1.2s | vitest 1 failed \| 15 skipped (20) |
| M11 | registered | - | red | 1.2s | vitest 1 failed (4) |
| M12 | registered | - | red | 1.1s | vitest 1 failed \| 16 skipped (20) |
| M13 | registered | - | red | 1.0s | vitest 1 failed \| 16 skipped (20) |
| M14 | registered | - | red | 2.0s | vitest 1 failed \| 13 skipped (20) |
| M15 | registered | - | red | 3.2s | vitest 1 failed (2) |
| M16 | registered | - | red | 3.0s | vitest 1 failed (2) |
| M17 | registered | - | red | 3.4s | vitest 1 failed \| 1 passed (2) |
| M18 | registered | - | red | 3.0s | vitest 1 failed (2) |
| M19 | registered | - | red | 1.1s | vitest 1 failed \| 1 passed \| 16 skipped (20) |
| M20 | registered | - | red | 0.8s | vitest 1 failed \| 4 passed (11) |
| M21 | registered | - | red | 2.5s | vitest 1 failed (4) |
| TM-session-runtime.ts:609-if1 | term | C1 | red | 1.3s | vitest 1 failed \| 4 passed \| 15 skipped (20) |
| TM-session-runtime.ts:885-if1 | term | C2 | red | 1.7s | vitest 1 failed \| 25 passed (32) |
| TM-session-runtime.ts:885-or2 | term | C2 | red | 1.5s | vitest 1 failed \| 25 passed (32) |
| TM-session-runtime.ts:885-or3 | term | C2 | red | 1.4s | vitest 1 failed \| 27 passed (32) |
| TM-session-runtime.ts:918-if1 | term | C3 | red | 1.0s | vitest 1 failed \| 16 skipped (20) |
| TM-session-runtime.ts:1021-if1 | term | C4 | red | 1.0s | vitest 1 failed \| 5 passed \| 13 skipped (20) |
| TM-session-runtime.ts:1085-if1 | term | C5 | red | 2.0s | vitest 1 failed (20) |
| TM-session-runtime.ts:1085-if2 | term | C5 | red | 1.4s | vitest 1 failed \| 17 passed (20) |
| TM-session-runtime.ts:1339-if1 | term | C6 | red | 1.3s | vitest 1 failed \| 7 passed (8) |
| TM-session-runtime.ts:1346-or1 | term | C6 | red | 1.2s | vitest 1 failed \| 6 passed (8) |
| TM-session-runtime.ts:1346-or2 | term | C6 | red | 1.1s | vitest 1 failed \| 4 passed (8) |
| TM-session-runtime.ts:1396-if1 | term | C7 | red | 1.3s | vitest 1 failed \| 12 passed (24) |
| TM-session-runtime.ts:1409-if1 | term | C8 | red | 2.3s | vitest 1 failed \| 22 passed (31) |
| TM-session-runtime.ts:1412-or1 | term | C8 | red | 1.2s | vitest 1 failed \| 13 passed \| 15 skipped (31) |
| TM-session-runtime.ts:1412-or2 | term | C8 | red | 1.2s | vitest 1 failed \| 17 passed \| 12 skipped (31) |
| TM-turn-coordinator.ts:635-nullish1 | term | C9 | red | 2.2s | vitest 1 failed \| 7 passed (9) |
| TM-turn-coordinator.ts:635-nullish2 | term | C9 | red | 1.5s | vitest 1 failed \| 3 passed (9) |
| TM-adapter.ts:331-ternary1 | term | C10 | red | 1.3s | vitest 1 failed \| 1 skipped (3) |
| TM-adapter.ts:331-ternary2 | term | C10 | red | 1.1s | vitest 1 failed (3) |
| TM-adapter.ts:331-and3 | term | C10 | red | 1.1s | vitest 1 failed \| 1 passed (3) |
| TM-adapter.ts:331-and4 | term | C10 | red | 1.2s | vitest 1 failed (3) |
| TM-acp-requests.ts:378-ternary1 | term | C11 | red | 1.5s | vitest 1 failed \| 3 passed \| 4 skipped (12) |
| TM-acp-requests.ts:378-ternary2 | term | C11 | red | 1.6s | vitest 1 failed \| 11 passed (12) |
