# gate 0342 · verify1 — **PASS**

| 항목 | 값 |
|---|---|
| 종류 | verify |
| head · 이번 라운드 기준 | `c9d43f6d` · `2d2da0a4` |
| 경과 / 예산 | 43s / 600s |
| 보호 시험 | 4/4 동일 |
| pair | 7/7 통과 |
| 변이 | 22개 — red 22 · green 0 · SKIP 0 |
| 전체 CI | 이 게이트 밖 — GitHub Actions(ci.yml) 결과로 확인한다 |

## 찾은 것

없음

## pair

| pair | level | 결과 | 시간 | 요약 |
|---|---|---|---|---|
| VP-05 | UT | pass | 1.0s | vitest 44 passed (44) |
| VP-06 | UT | pass | 1.9s | vitest 143 passed (143) |
| VP-07 | UT | pass | 1.3s | vitest 6 passed (6) |
| VP-04 | ST | pass | 2.1s | vitest 1 passed (1) |
| VP-01 | AT | pass | 0.7s | vitest 2 passed (2) |
| VP-02 | AT | pass | 10.3s | vitest 3 passed (3) |
| VP-03 | AT | pass | 3.7s | vitest 3 passed (3) |

## 변이

| ID | 출처 | 자리 | 결과 | 시간 | 요약 |
|---|---|---|---|---|---|
| M1 | registered | - | red | 0.7s | vitest 6 failed \| 38 passed (44) |
| M2 | registered | - | red | 0.7s | vitest 3 failed \| 41 passed (44) |
| M5 | registered | - | red | 0.8s | vitest 8 failed \| 46 passed (54) |
| M6 | registered | - | red | 0.8s | vitest 9 failed \| 45 passed (54) |
| M7 | registered | - | red | 0.9s | vitest 1 failed \| 53 passed (54) |
| M3 | registered | - | red | 1.4s | vitest 1 failed \| 5 passed (6) |
| M4 | registered | - | red | 1.1s | vitest 1 failed \| 5 passed (6) |
| TM-adapt.ts:137-spread1 | term | C2 | red | 0.8s | vitest 2 failed \| 52 passed (54) |
| TM-adapt.ts:137-spread2 | term | C2 | red | 0.7s | vitest 8 failed \| 46 passed (54) |
| TM-adapt.ts:137-ternary3 | term | C2 | red | 0.7s | vitest 2 failed \| 52 passed (54) |
| TM-adapt.ts:137-ternary4 | term | C2 | red | 0.8s | vitest 1 failed \| 53 passed (54) |
| TM-adapt.ts:149-candidate1 | term | C2 | red | 0.8s | vitest 7 failed \| 47 passed (54) |
| TM-adapt.ts:150-nullish1 | term | C2 | red | 0.8s | vitest 4 failed \| 50 passed (54) |
| TM-adapt.ts:150-nullish2 | term | C2 | red | 0.7s | vitest 4 failed \| 50 passed (54) |
| TM-adapt.ts:171-if1 | term | C2 | red | 0.8s | vitest 3 failed \| 51 passed (54) |
| TM-adapt.ts:171-or2 | term | C2 | red | 0.8s | vitest 1 failed \| 53 passed (54) |
| TM-adapt.ts:171-or3 | term | C2 | red | 0.7s | vitest 2 failed \| 52 passed (54) |
| TM-adapt.ts:171-and4 | term | C2 | red | 0.7s | vitest 5 failed \| 49 passed (54) |
| TM-adapt.ts:171-and5 | term | C2 | red | 0.7s | vitest 3 failed \| 51 passed (54) |
| TM-adapt.ts:172-candidate1 | term | C2 | red | 0.8s | vitest 8 failed \| 46 passed (54) |
| TM-adapt.ts:172-spread2 | term | C2 | red | 0.8s | vitest 8 failed \| 46 passed (54) |
| TM-adapter.ts:1193-candidate1 | term | C3 | red | 1.3s | vitest 3 failed \| 3 passed (6) |
