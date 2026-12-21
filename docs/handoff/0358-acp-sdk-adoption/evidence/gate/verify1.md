# gate 0358 · verify1 — **FAIL**

| 항목 | 값 |
|---|---|
| 종류 | verify |
| head · 이번 라운드 기준 | `553f8b53` · `cfc865a4` |
| 경과 / 예산 | 224s / 600s |
| 보호 시험 | 4/4 동일 |
| pair | 7/8 통과 |
| 변이 | 11개 — red 11 · green 0 · SKIP 0 |
| 전체 CI | 이 게이트 밖 — GitHub Actions(ci.yml) 결과로 확인한다 |

## 찾은 것

| 종류 | ID | 내용 |
|---|---|---|
| pair 실패 | VP-03 | AT · vitest 3 failed \| 7 passed \| 5 skipped (15) |

## pair

| pair | level | 결과 | 시간 | 요약 |
|---|---|---|---|---|
| VP-08 | UT | pass | 2.8s | vitest 161 passed (161) |
| VP-05 | IT | pass | 3.4s | vitest 9 passed (9) |
| VP-06 | IT | pass | 3.7s | vitest 80 passed (80) |
| VP-04 | ST | pass | 5.2s | vitest 98 passed (98) |
| VP-01 | AT | pass | 3.8s | vitest 4 passed (4) |
| VP-02 | AT | pass | 0.6s | vitest 4 passed (4) |
| VP-03 | AT | fail | 187.7s | vitest 3 failed | 7 passed | 5 skipped (15) |
| VP-07 | AT | pass | 2.0s | vitest 91 passed (91) |

## 변이

| ID | 출처 | 자리 | 결과 | 시간 | 요약 |
|---|---|---|---|---|---|
| M1 | registered | - | red | 0.8s | vitest 1 failed \| 1 passed (4) |
| M2 | registered | - | red | 0.9s | Duration  564ms (transform 315ms, setup 162ms, import 666ms, tests 0ms, environment 0ms) |
| M3 | registered | - | red | 0.9s | vitest 1 failed \| 1 passed (8) |
| TM-acp-port.ts:118-if1 | term | C1 | red | 0.9s | vitest 1 failed (15) |
| TM-acp-port.ts:118-and2 | term | C1 | red | 0.9s | vitest 1 failed (15) |
| TM-acp-port.ts:118-and3 | term | C1 | red | 0.9s | vitest 1 failed \| 11 passed (15) |
| TM-acp-requests.ts:190-if1 | term | C3 | red | 0.8s | vitest 1 failed \| 8 passed (16) |
| TM-acp-requests.ts:254-if1 | term | C3 | red | 0.8s | vitest 1 failed (16) |
| TM-acp-requests.ts:303-if1 | term | C3 | red | 0.9s | vitest 1 failed \| 8 passed (16) |
| TM-acp-requests.ts:378-ternary1 | term | C3 | red | 0.8s | vitest 1 failed \| 13 passed (16) |
| TM-acp-requests.ts:378-ternary2 | term | C3 | red | 0.8s | vitest 1 failed \| 14 passed (16) |
