# gate 0346 · verify1 — **PASS**

| 항목 | 값 |
|---|---|
| 종류 | verify |
| head · 이번 라운드 기준 | `a720c66b` · `b4a8fafe` |
| 경과 / 예산 | 44s / 600s |
| 보호 시험 | 4/4 동일 |
| pair | 7/7 통과 |
| 변이 | 35개 — red 29 · green 6 · SKIP 0 |
| 전체 CI | 이 게이트 밖 — GitHub Actions(ci.yml) 결과로 확인한다 |

## 찾은 것

없음

## pair

| pair | level | 결과 | 시간 | 요약 |
|---|---|---|---|---|
| VP-07 | UT | pass | 0.8s | vitest 7 passed (7) |
| VP-04 | IT | pass | 1.2s | vitest 4 passed (4) |
| VP-06 | IT | pass | 6.1s | [product-naming] OK — 3105파일 · 허용 7항목 |
| VP-02 | ST | pass | 0.6s | vitest 7 passed (7) |
| VP-01 | AT | pass | 0.7s | vitest 7 passed (7) |
| VP-05 | AT | pass | 7.7s | vitest 684 passed (684) |
| VP-03 | AT | pass | 0.6s | vitest 4 passed (4) |

## 변이

| ID | 출처 | 자리 | 결과 | 시간 | 요약 |
|---|---|---|---|---|---|
| M1 | registered | - | red | 0.6s | vitest 3 failed \| 4 passed (7) |
| M2 | registered | - | red | 0.6s | vitest 1 failed \| 6 passed (7) |
| M3 | registered | - | red | 0.6s | vitest 1 failed \| 6 passed (7) |
| M4 | registered | - | red | 0.7s | vitest 5 failed \| 2 passed (7) |
| M5 | registered | - | red | 0.6s | vitest 1 failed \| 6 passed (7) |
| M6 | registered | - | red | 0.6s | vitest 2 failed \| 5 passed (7) |
| M7 | registered | - | red | 0.6s | vitest 1 failed \| 6 passed (7) |
| TM-persistence-sender.ts:161-ternary1 | term | C2 | red | 0.7s | vitest 4 failed \| 57 passed (61) |
| TM-persistence-sender.ts:161-ternary2 | term | C2 | red | 0.7s | vitest 15 failed \| 46 passed (61) |
| TM-persistence-sender.ts:162-if1 | term | C2 | red | 0.7s | vitest 41 failed \| 20 passed (61) |
| TM-persistence-sender.ts:164-if1 | term | C2 | red | 0.7s | vitest 15 failed \| 46 passed (61) |
| TM-persistence-sender.ts:164-if2 | term | C2 | red | 0.7s | vitest 4 failed \| 57 passed (61) |
| TM-persistence-sender.ts:172-and1 | term | C2 | red | 0.6s | vitest 4 failed \| 57 passed (61) |
| TM-persistence-sender.ts:172-and2 | term | C2 | red | 0.7s | vitest 14 failed \| 47 passed (61) |
| TM-persistence-sender.ts:182-if1 | term | C2 | green (동치) | 0.6s | vitest 61 passed (61) |
| TM-persistence-sender.ts:182-and2 | term | C2 | green (동치) | 0.6s | vitest 61 passed (61) |
| TM-persistence-sender.ts:182-and3 | term | C2 | green (동치) | 0.6s | vitest 61 passed (61) |
| TM-persistence-sender.ts:182-and4 | term | C2 | green (동치) | 0.6s | vitest 61 passed (61) |
| TM-persistence-sender.ts:192-if1 | term | C2 | red | 0.7s | vitest 3 failed \| 58 passed (61) |
| TM-persistence-sender.ts:192-and2 | term | C2 | green (동치) | 0.6s | vitest 61 passed (61) |
| TM-persistence-sender.ts:192-and3 | term | C2 | red | 0.7s | vitest 2 failed \| 59 passed (61) |
| TM-persistence-sender.ts:212-if1 | term | C2 | red | 0.7s | vitest 3 failed \| 58 passed (61) |
| TM-persistence-sender.ts:214-if1 | term | C2 | red | 0.7s | vitest 3 failed \| 58 passed (61) |
| TM-persistence-sender.ts:214-and2 | term | C2 | red | 0.7s | vitest 1 failed \| 60 passed (61) |
| TM-persistence-sender.ts:214-and3 | term | C2 | red | 0.7s | vitest 2 failed \| 59 passed (61) |
| TM-persistence-sender.ts:214-and4 | term | C2 | green (동치) | 0.7s | vitest 61 passed (61) |
| TM-persistence-sender.ts:214-and5 | term | C2 | red | 0.7s | vitest 1 failed \| 60 passed (61) |
| TM-persistence-sender.ts:218-if1 | term | C2 | red | 0.7s | vitest 19 failed \| 42 passed (61) |
| TM-persistence-sender.ts:218-if2 | term | C2 | red | 0.7s | vitest 18 failed \| 43 passed (61) |
| TM-persistence-sender.ts:218-and3 | term | C2 | red | 0.7s | vitest 18 failed \| 43 passed (61) |
| TM-persistence-sender.ts:218-and4 | term | C2 | red | 0.7s | vitest 1 failed \| 60 passed (61) |
| TM-persistence-sender.ts:229-if1 | term | C3 | red | 0.7s | vitest 4 failed \| 57 passed (61) |
| TM-persistence-sender.ts:229-and2 | term | C3 | red | 0.7s | vitest 5 failed \| 56 passed (61) |
| TM-persistence-sender.ts:229-and3 | term | C3 | red | 0.7s | vitest 2 failed \| 59 passed (61) |
| TM-persistence-sender.ts:285-if1 | term | C3 | red | 0.7s | vitest 17 failed \| 44 passed (61) |
