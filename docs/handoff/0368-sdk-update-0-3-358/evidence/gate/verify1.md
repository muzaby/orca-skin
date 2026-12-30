# gate 0368 · verify1 — **PASS**

| 항목 | 값 |
|---|---|
| 종류 | verify |
| head · 이번 라운드 기준 | `bfed380c` · `52085701` |
| 경과 / 예산 | 14s / 600s |
| 보호 시험 | 6/6 동일 |
| pair | 6/6 통과 |
| 변이 | 4개 — red 4 · green 0 · SKIP 0 |
| 전체 CI | 이 게이트 밖 — GitHub Actions(ci.yml) 결과로 확인한다 |

## 찾은 것

없음

## pair

| pair | level | 결과 | 시간 | 요약 |
|---|---|---|---|---|
| VP-02 | UT | pass | 0.9s | vitest 54 passed (54) |
| VP-05 | ST | pass | 1.4s | vitest 1 passed (1) |
| VP-01 | AT | pass | 1.6s | vitest 5 passed (5) |
| VP-03 | AT | pass | 3.2s | vitest 5 passed (5) |
| VP-04 | AT | pass | 1.7s | vitest 3 passed (3) |
| VP-06 | AT | pass | 2.2s | vitest 3 passed (3) |

## 변이

| ID | 출처 | 자리 | 결과 | 시간 | 요약 |
|---|---|---|---|---|---|
| M1 | registered | - | red | 0.5s | vitest 8 failed \| 46 passed (54) |
| M2 | registered | - | red | 0.5s | vitest 6 failed \| 48 passed (54) |
| M3 | registered | - | red | 0.5s | vitest 1 failed \| 53 passed (54) |
| M4 | registered | - | red | 0.5s | vitest 1 failed \| 53 passed (54) |
