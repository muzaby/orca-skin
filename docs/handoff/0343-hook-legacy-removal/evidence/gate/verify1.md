# gate 0343 · verify1 — **PASS**

| 항목 | 값 |
|---|---|
| 종류 | verify |
| head · 이번 라운드 기준 | `cb4bf320` · `4c5f9ba2` |
| 경과 / 예산 | 11s / 600s |
| 보호 시험 | 3/3 동일 |
| pair | 5/5 통과 |
| 변이 | 4개 — red 4 · green 0 · SKIP 0 |
| 전체 CI | 이 게이트 밖 — GitHub Actions(ci.yml) 결과로 확인한다 |

## 찾은 것

없음

## pair

| pair | level | 결과 | 시간 | 요약 |
|---|---|---|---|---|
| VP-04 | UT | pass | 1.0s | vitest 46 passed (46) |
| VP-02 | IT | pass | 1.0s | vitest 8 passed (8) |
| VP-05 | IT | pass | 1.0s | vitest 38 passed (38) |
| VP-03 | IT | pass | 0.8s | vitest 17 passed (17) |
| VP-01 | AT | pass | 0.7s | vitest 8 passed (8) |

## 변이

| ID | 출처 | 자리 | 결과 | 시간 | 요약 |
|---|---|---|---|---|---|
| M1 | registered | - | red | 1.0s | vitest 7 failed \| 1 passed (8) |
| M2 | registered | - | red | 1.0s | vitest 6 failed \| 2 passed (8) |
| M3 | registered | - | red | 0.6s | vitest 2 failed \| 44 passed (46) |
| M4 | registered | - | red | 0.7s | vitest 2 failed (2) |
