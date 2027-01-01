# gate 0378 · verify2 — **PASS**

| 항목 | 값 |
|---|---|
| 종류 | verify |
| head · 이번 라운드 기준 | `4835090a` · `a71c18d5` |
| 경과 / 예산 | 156s / 600s |
| 보호 시험 | 19/19 동일 |
| pair | 6/6 통과 |
| 변이 | 26개 — red 25 · green 0 · SKIP 1 |
| 전체 CI | 이 게이트 밖 — GitHub Actions(ci.yml) 결과로 확인한다 |

## 찾은 것

없음

## pair

| pair | level | 결과 | 시간 | 요약 |
|---|---|---|---|---|
| VP-04 | UT | pass | 6.7s | vitest 167 passed (167) |
| VP-03 | IT | pass | 1.4s | vitest 6 passed (6) |
| VP-06 | IT | pass | 5.0s | node --test fail 0 |
| VP-02 | ST | pass | 3.6s | vitest 11 passed (11) |
| VP-05 | ST | pass | 4.8s | vitest 177 passed | 1 skipped (178) |
| VP-01 | AT | pass | 54.7s | vitest 85 passed (85) |

## 변이

| ID | 출처 | 자리 | 결과 | 시간 | 요약 |
|---|---|---|---|---|---|
| M1 | registered | - | red | 2.7s | vitest 1 failed \| 53 passed (148) |
| M2 | registered | - | red | 2.6s | vitest 1 failed \| 61 passed (148) |
| M3 | registered | - | red | 2.0s | vitest 1 failed \| 14 passed (148) |
| M4 | registered | - | red | 2.1s | vitest 1 failed \| 14 passed (148) |
| M5 | registered | - | red | 1.6s | vitest 1 failed \| 51 passed (148) |
| M6 | registered | - | red | 1.6s | vitest 1 failed \| 51 passed (148) |
| M7 | registered | - | red | 2.2s | vitest 1 failed \| 59 passed (148) |
| M8 | registered | - | red | 2.4s | vitest 1 failed \| 58 passed (148) |
| M9 | registered | - | red | 7.3s | vitest 1 failed \| 144 passed (148) |
| M10 | registered | - | red | 6.4s | vitest 1 failed \| 145 passed (148) |
| M11 | registered | - | red | 6.5s | vitest 1 failed \| 146 passed (148) |
| M12 | registered | - | red | 4.8s | vitest 1 failed (6) |
| TM-session.ts:753-if1@verify1 | regression | - | red | 4.0s | vitest 1 failed \| 81 passed (148) |
| TM-session.ts:753-and2@verify1 | regression | - | red | 1.0s | vitest 1 failed \| 11 passed (148) |
| TM-session.ts:753-and3@verify1 | regression | - | red | 5.0s | vitest 1 failed \| 82 passed (148) |
| TM-session.ts:770-if1@verify1 | regression | - | SKIP | - | old 원문 없음 |
| TM-session.ts:790-and1@verify1 | regression | - | red | 2.2s | vitest 1 failed \| 54 passed (148) |
| TM-session.ts:790-and2@verify1 | regression | - | red | 1.5s | vitest 1 failed \| 49 passed (148) |
| TM-session.ts:790-and3@verify1 | regression | - | red | 1.6s | vitest 1 failed \| 50 passed (148) |
| TM-session.ts:790-and4@verify1 | regression | - | red | 2.6s | vitest 1 failed \| 60 passed (148) |
| TM-session.ts:790-and5@verify1 | regression | - | red | 1.4s | vitest 1 failed \| 45 passed (148) |
| TM-session.ts:794-if1@verify1 | regression | - | red | 2.1s | vitest 1 failed \| 14 passed (148) |
| TM-session.ts:794-if2@verify1 | regression | - | red | 1.7s | vitest 1 failed \| 51 passed (148) |
| TM-session.ts:794-and3@verify1 | regression | - | red | 1.6s | vitest 1 failed \| 51 passed (148) |
| TM-session.ts:794-and4@verify1 | regression | - | red | 2.2s | vitest 1 failed \| 54 passed (148) |
| TM-session.ts:806-if1@verify1 | regression | - | red | 1.7s | vitest 1 failed \| 51 passed (148) |
