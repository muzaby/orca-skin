# gate 0334 · verify1 — **PASS**

| 항목 | 값 |
|---|---|
| 종류 | verify |
| head · 이번 라운드 기준 | `810c3f3b` · `57f9693b` |
| 경과 / 예산 | 62s / 600s |
| 보호 시험 | 5/5 동일 |
| pair | 6/6 통과 |
| 변이 | 8개 — red 8 · green 0 · SKIP 0 |
| 전체 CI | 이 게이트 밖 — GitHub Actions(ci.yml) 결과로 확인한다 |

## 찾은 것

없음

## pair

| pair | level | 결과 | 시간 | 요약 |
|---|---|---|---|---|
| MD1-UT1-main | UT | pass | 12.1s | vitest 135 passed (135) |
| MD1-UT1-scripts | UT | pass | 14.3s | node --test fail 0 |
| AR1-IT1-session | IT | pass | 0.9s | vitest 16 passed (16) |
| AR1-IT1-compute | IT | pass | 2.2s | vitest 70 passed (70) |
| SD1-ST1 | ST | pass | 1.5s | vitest 33 passed (33) |
| R1-AT1 | AT | pass | 13.3s | vitest 224 passed (224) |

## 변이

| ID | 출처 | 자리 | 결과 | 시간 | 요약 |
|---|---|---|---|---|---|
| M1 | registered | - | red | 0.7s | vitest 2 failed \| 2 passed (4) |
| M2 | registered | - | red | 0.9s | vitest 2 failed \| 3 passed (5) |
| M3 | registered | - | red | 1.0s | vitest 1 failed \| 10 passed (11) |
| M4 | registered | - | red | 0.9s | vitest 1 failed \| 10 passed (11) |
| M5 | registered | - | red | 2.1s | vitest 1 failed \| 2 passed (3) |
| M6 | registered | - | red | 2.5s | vitest 1 failed \| 2 passed (3) |
| M7 | registered | - | red | 2.6s | vitest 1 failed \| 2 passed (3) |
| M8 | registered | - | red | 2.4s | vitest 1 failed \| 2 passed (3) |
