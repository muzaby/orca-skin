# gate 0358 · verify1 — **FAIL**

| 항목 | 값 |
|---|---|
| 종류 | verify |
| head · 이번 라운드 기준 | `553f8b53` · `cfc865a4` |
| 경과 / 예산 | 639s / 600s — **초과** |
| 보호 시험 | 4/4 동일 |
| pair | 7/8 통과 |
| 변이 | 11개 — red 11 · green 0 · SKIP 0 |
| 전체 CI | 이 게이트 밖 — GitHub Actions(ci.yml) 결과로 확인한다 |

## 찾은 것

| 종류 | ID | 내용 |
|---|---|---|
| pair 실패 | VP-03 | AT · × API 재시도는 running 을 끊지 않는 notice 이고 그 응답의 본문보다 먼저 온다 180009ms |
| 예산 초과 | gate | 639s > 600s — 시험 범위·시간 분배는 설계 결함(RETURN_TO_PLAN) |

## pair

| pair | level | 결과 | 시간 | 요약 |
|---|---|---|---|---|
| VP-08 | UT | pass | 2.6s | vitest 161 passed (161) |
| VP-05 | IT | pass | 3.0s | vitest 9 passed (9) |
| VP-06 | IT | pass | 3.2s | vitest 80 passed (80) |
| VP-04 | ST | pass | 4.5s | vitest 98 passed (98) |
| VP-01 | AT | pass | 4.2s | vitest 4 passed (4) |
| VP-02 | AT | pass | 0.6s | vitest 4 passed (4) |
| VP-03 | AT | fail | 600.0s | × API 재시도는 running 을 끊지 않는 notice 이고 그 응답의 본문보다 먼저 온다 180009ms |
| VP-07 | AT | pass | 2.5s | vitest 91 passed (91) |

## 변이

| ID | 출처 | 자리 | 결과 | 시간 | 요약 |
|---|---|---|---|---|---|
| M1 | registered | - | red | 1.0s | vitest 1 failed \| 1 passed (4) |
| M2 | registered | - | red | 1.2s | vitest 1 failed \| 1 passed \| 3 skipped (20) |
| M3 | registered | - | red | 1.1s | vitest 1 failed \| 1 passed (8) |
| TM-acp-port.ts:118-if1 | term | C1 | red | 1.1s | vitest 1 failed (15) |
| TM-acp-port.ts:118-and2 | term | C1 | red | 1.0s | vitest 1 failed \| 2 passed (15) |
| TM-acp-port.ts:118-and3 | term | C1 | red | 1.0s | vitest 1 failed \| 11 passed (15) |
| TM-acp-requests.ts:190-if1 | term | C3 | red | 1.0s | vitest 1 failed \| 8 passed (16) |
| TM-acp-requests.ts:254-if1 | term | C3 | red | 1.0s | vitest 1 failed (16) |
| TM-acp-requests.ts:303-if1 | term | C3 | red | 1.1s | vitest 1 failed \| 8 passed (16) |
| TM-acp-requests.ts:378-ternary1 | term | C3 | red | 0.9s | vitest 1 failed \| 13 passed (16) |
| TM-acp-requests.ts:378-ternary2 | term | C3 | red | 1.0s | vitest 1 failed \| 14 passed (16) |
