# gate 0345 · verify1 — **PASS**

| 항목 | 값 |
|---|---|
| 종류 | verify |
| head · 이번 라운드 기준 | `f2c5a345` · `19af00f1` |
| 경과 / 예산 | 55s / 600s |
| 보호 시험 | 3/3 동일 |
| pair | 4/4 통과 |
| 변이 | 16개 — red 16 · green 0 · SKIP 0 |
| 전체 CI | 이 게이트 밖 — GitHub Actions(ci.yml) 결과로 확인한다 |

## 찾은 것

없음

## pair

| pair | level | 결과 | 시간 | 요약 |
|---|---|---|---|---|
| VP-02 | IT | pass | 2.1s | vitest 3 passed (3) |
| VP-03 | IT | pass | 1.8s | vitest 2 passed (2) |
| VP-04 | IT | pass | 17.4s | [product-naming] OK — 3099파일 · 허용 7항목 |
| VP-01 | AT | pass | 0.7s | vitest 7 passed (7) |

## 변이

| ID | 출처 | 자리 | 결과 | 시간 | 요약 |
|---|---|---|---|---|---|
| M1 | registered | - | red | 1.8s | vitest 1 failed \| 1 passed (2) |
| M2 | registered | - | red | 1.8s | vitest 1 failed \| 1 passed (2) |
| M3 | registered | - | red | 1.9s | vitest 1 failed \| 1 passed (2) |
| M4 | registered | - | red | 1.8s | vitest 1 failed \| 1 passed (2) |
| M5 | registered | - | red | 1.8s | vitest 1 failed \| 1 passed (2) |
| M6 | registered | - | red | 1.8s | vitest 1 failed \| 1 passed (2) |
| M7 | registered | - | red | 1.9s | vitest 1 failed \| 1 passed (2) |
| M8 | registered | - | red | 1.8s | vitest 1 failed \| 2 passed (3) |
| M9 | registered | - | red | 1.7s | vitest 1 failed \| 2 passed (3) |
| M10 | registered | - | red | 1.7s | vitest 1 failed \| 2 passed (3) |
| M11 | registered | - | red | 1.6s | vitest 1 failed \| 2 passed (3) |
| M12 | registered | - | red | 1.7s | vitest 1 failed \| 2 passed (3) |
| M13 | registered | - | red | 1.8s | vitest 1 failed \| 2 passed (3) |
| M14 | registered | - | red | 1.8s | vitest 1 failed \| 2 passed (3) |
| M15 | registered | - | red | 1.8s | vitest 1 failed \| 2 passed (3) |
| M16 | registered | - | red | 1.9s | vitest 1 failed \| 1 passed (2) |
