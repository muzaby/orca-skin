# gate 0365 · verify3 — **PASS**

| 항목 | 값 |
|---|---|
| 종류 | verify |
| head · 이번 라운드 기준 | `52e7b736` · `1b8aeddf` |
| 경과 / 예산 | 91s / 600s |
| 보호 시험 | 25/25 동일 |
| pair | 11/11 통과 |
| 변이 | 14개 — red 14 · green 0 · SKIP 0 |
| 전체 CI | 이 게이트 밖 — GitHub Actions(ci.yml) 결과로 확인한다 |

## 찾은 것

없음

## pair

| pair | level | 결과 | 시간 | 요약 |
|---|---|---|---|---|
| VP-04 | UT | pass | 14.5s | vitest 592 passed (592) |
| VP-06 | UT | pass | 1.1s | node --test fail 0 |
| VP-10 | UT | pass | 9.2s | vitest 387 passed (387) |
| VP-01 | IT | pass | 2.3s | vitest 7 passed (7) |
| VP-02 | IT | pass | 3.0s | vitest 41 passed (41) |
| VP-07 | IT | pass | 4.1s | vitest 16 passed (16) |
| VP-09 | IT | pass | 17.0s | vitest 376 passed (376) |
| VP-11 | IT | pass | 4.0s | check-ui-thread: OK |
| VP-03 | ST | pass | 1.8s | vitest 44 passed (44) |
| VP-05 | AT | pass | 1.8s | vitest 7 passed (7) |
| VP-08 | AT | pass | 3.9s | vitest 82 passed (82) |

## 변이

| ID | 출처 | 자리 | 결과 | 시간 | 요약 |
|---|---|---|---|---|---|
| M1 | registered | - | red | 1.4s | vitest 1 failed \| 1 passed (4) |
| M2 | registered | - | red | 1.3s | vitest 1 failed (4) |
| M3 | registered | - | red | 1.6s | vitest 1 failed (2) |
| M4 | registered | - | red | 1.6s | vitest 1 failed (2) |
| M5 | registered | - | red | 1.6s | vitest 1 failed \| 1 passed (2) |
| M6 | registered | - | red | 1.1s | vitest 1 failed (1) |
| M7 | registered | - | red | 1.5s | vitest 1 failed (12) |
| M8 | registered | - | red | 2.3s | vitest 1 failed (13) |
| M9 | registered | - | red | 0.8s | vitest 1 failed \| 17 passed (22) |
| M10 | registered | - | red | 0.8s | vitest 1 failed (22) |
| TM-channel.ts:260-if1@verify2 | regression | - | red | 2.3s | vitest 1 failed (4) |
| TM-adapter.ts:1313-candidate1@verify2 | regression | - | red | 1.6s | vitest 1 failed (12) |
| TM-check-doc-inventory.mjs:126-if1@verify2 | regression | - | red | 0.1s | node --test fail 1 · union 은 문자열 멤버를 세고 다음 선언에서 멈춘다; 파서 |
| TM-check-doc-inventory.mjs:126-if2@verify2 | regression | - | red | 0.1s | node --test fail 2 · union 은 인라인 멤버와 참조 멤버를 모두 센다; union 파싱이 다음 export 에서 멈춘다; 파서 |
