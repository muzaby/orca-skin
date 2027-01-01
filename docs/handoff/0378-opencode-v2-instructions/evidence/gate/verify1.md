# gate 0378 · verify1 — **PASS**

| 항목 | 값 |
|---|---|
| 종류 | verify |
| head · 이번 라운드 기준 | `a71c18d5` · `5a8481d8` |
| 경과 / 예산 | 195s / 600s |
| 보호 시험 | 19/19 동일 |
| pair | 6/6 통과 |
| 변이 | 26개 — red 26 · green 0 · SKIP 0 |
| 전체 CI | 이 게이트 밖 — GitHub Actions(ci.yml) 결과로 확인한다 |

## 찾은 것

없음

## pair

| pair | level | 결과 | 시간 | 요약 |
|---|---|---|---|---|
| VP-04 | UT | pass | 7.8s | vitest 164 passed (164) |
| VP-03 | IT | pass | 1.7s | vitest 6 passed (6) |
| VP-06 | IT | pass | 8.0s | node --test fail 0 |
| VP-02 | ST | pass | 4.1s | vitest 11 passed (11) |
| VP-05 | ST | pass | 6.3s | vitest 177 passed | 1 skipped (178) |
| VP-01 | AT | pass | 71.6s | vitest 85 passed (85) |

## 변이

| ID | 출처 | 자리 | 결과 | 시간 | 요약 |
|---|---|---|---|---|---|
| M1 | registered | - | red | 3.2s | vitest 1 failed \| 53 passed (145) |
| M2 | registered | - | red | 2.8s | vitest 1 failed \| 61 passed (145) |
| M3 | registered | - | red | 2.5s | vitest 1 failed \| 14 passed (145) |
| M4 | registered | - | red | 2.6s | vitest 1 failed \| 14 passed (145) |
| M5 | registered | - | red | 2.1s | vitest 1 failed \| 51 passed (145) |
| M6 | registered | - | red | 2.2s | vitest 1 failed \| 51 passed (145) |
| M7 | registered | - | red | 2.7s | vitest 1 failed \| 59 passed (145) |
| M8 | registered | - | red | 2.7s | vitest 1 failed \| 58 passed (145) |
| M9 | registered | - | red | 8.0s | vitest 1 failed \| 141 passed (145) |
| M10 | registered | - | red | 7.2s | vitest 1 failed \| 142 passed (145) |
| M11 | registered | - | red | 7.3s | vitest 1 failed \| 143 passed (145) |
| M12 | registered | - | red | 5.3s | vitest 1 failed (6) |
| TM-session.ts:753-if1 | term | C4 | red | 4.3s | vitest 1 failed \| 79 passed (145) |
| TM-session.ts:753-and2 | term | C4 | red | 1.4s | vitest 1 failed \| 11 passed (145) |
| TM-session.ts:753-and3 | term | C4 | red | 5.5s | vitest 1 failed \| 80 passed (145) |
| TM-session.ts:770-if1 | term | C5 | red | 1.6s | vitest 1 failed \| 13 passed (145) |
| TM-session.ts:790-and1 | term | C6 | red | 2.4s | vitest 1 failed \| 54 passed (145) |
| TM-session.ts:790-and2 | term | C6 | red | 2.0s | vitest 1 failed \| 49 passed (145) |
| TM-session.ts:790-and3 | term | C6 | red | 2.2s | vitest 1 failed \| 50 passed (145) |
| TM-session.ts:790-and4 | term | C6 | red | 3.1s | vitest 1 failed \| 60 passed (145) |
| TM-session.ts:790-and5 | term | C6 | red | 1.8s | vitest 1 failed \| 45 passed (145) |
| TM-session.ts:794-if1 | term | C6 | red | 2.5s | vitest 1 failed \| 14 passed (145) |
| TM-session.ts:794-if2 | term | C6 | red | 2.2s | vitest 1 failed \| 51 passed (145) |
| TM-session.ts:794-and3 | term | C6 | red | 2.2s | vitest 1 failed \| 51 passed (145) |
| TM-session.ts:794-and4 | term | C6 | red | 2.6s | vitest 1 failed \| 54 passed (145) |
| TM-session.ts:806-if1 | term | C7 | red | 2.1s | vitest 1 failed \| 51 passed (145) |
