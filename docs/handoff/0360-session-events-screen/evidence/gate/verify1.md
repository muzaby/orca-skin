# gate 0360 · verify1 — **PASS**

| 항목 | 값 |
|---|---|
| 종류 | verify |
| head · 이번 라운드 기준 | `d7879c59` · `b8e535f3` |
| 경과 / 예산 | 82s / 600s |
| 보호 시험 | 7/7 동일 |
| pair | 10/10 통과 |
| 변이 | 37개 — red 36 · green 1 · SKIP 0 |
| 전체 CI | 이 게이트 밖 — GitHub Actions(ci.yml) 결과로 확인한다 |

## 찾은 것

없음

## pair

| pair | level | 결과 | 시간 | 요약 |
|---|---|---|---|---|
| VP-07 | UT | pass | 1.1s | vitest 7 passed (7) |
| VP-09 | UT | pass | 1.0s | vitest 32 passed (32) |
| VP-04 | IT | pass | 2.5s | vitest 4 passed (4) |
| VP-03 | IT | pass | 1.7s | vitest 7 passed (7) |
| VP-08 | IT | pass | 1.7s | vitest 15 passed (15) |
| VP-06 | ST | pass | 1.6s | vitest 39 passed (39) |
| VP-05 | ST | pass | 1.2s | vitest 9 passed (9) |
| VP-10 | ST | pass | 3.1s | vitest 60 passed (60) |
| VP-01 | AT | pass | 2.8s | vitest 8 passed (8) |
| VP-02 | AT | pass | 1.1s | vitest 23 passed (23) |

## 변이

| ID | 출처 | 자리 | 결과 | 시간 | 요약 |
|---|---|---|---|---|---|
| M1 | registered | - | red | 0.9s | vitest 1 failed \| 1 passed (3) |
| M2 | registered | - | red | 0.7s | vitest 1 failed (7) |
| M3 | registered | - | red | 0.6s | vitest 1 failed \| 2 passed (7) |
| M4 | registered | - | red | 0.7s | vitest 1 failed \| 5 passed (7) |
| TM-acp-lifecycle.ts:99-if1 | term | C1 | red | 0.9s | vitest 1 failed (3) |
| TM-writer.ts:360-if1 | term | C2 | red | 2.2s | vitest 1 failed (15) |
| TM-writer.ts:360-or2 | term | C2 | red | 2.4s | vitest 1 failed (15) |
| TM-writer.ts:360-or3 | term | C2 | red | 2.1s | vitest 1 failed (15) |
| TM-writer.ts:363-if1 | term | C2 | red | 2.0s | vitest 1 failed \| 5 passed (15) |
| TM-writer.ts:363-and2 | term | C2 | red | 1.9s | vitest 1 failed \| 5 passed (15) |
| TM-writer.ts:363-and3 | term | C2 | red | 1.8s | vitest 1 failed \| 5 passed (15) |
| TM-writer.ts:363-and4 | term | C2 | red | 1.8s | vitest 1 failed \| 5 passed (15) |
| TM-writer.ts:363-and5 | term | C2 | red | 1.6s | vitest 1 failed \| 5 passed (15) |
| TM-writer.ts:365-if1 | term | C2 | red | 1.5s | vitest 1 failed (15) |
| TM-writer.ts:365-and2 | term | C2 | red | 1.8s | vitest 1 failed (15) |
| TM-writer.ts:365-and3 | term | C2 | red | 1.8s | vitest 1 failed (15) |
| TM-writer.ts:368-if1 | term | C2 | red | 1.8s | vitest 1 failed \| 5 passed (15) |
| TM-writer.ts:368-and2 | term | C2 | red | 1.8s | vitest 1 failed \| 5 passed (15) |
| TM-writer.ts:368-and3 | term | C2 | red | 2.3s | vitest 1 failed \| 5 passed (15) |
| TM-writer.ts:368-and4 | term | C2 | red | 1.7s | vitest 1 failed \| 5 passed (15) |
| TM-writer.ts:593-if1 | term | C3 | red | 2.4s | vitest 1 failed \| 2 passed (15) |
| TM-sessionEventState.ts:38-if1 | term | C4 | red | 1.4s | vitest 1 failed \| 3 passed (16) |
| TM-sessionEventState.ts:39-if1 | term | C4 | red | 1.6s | vitest 1 failed \| 2 passed (16) |
| TM-sessionEventState.ts:39-or2 | term | C4 | red | 1.3s | vitest 1 failed \| 2 passed (16) |
| TM-sessionEventState.ts:39-or3 | term | C4 | red | 1.3s | vitest 1 failed \| 2 passed (16) |
| TM-sessionEventState.ts:40-if1 | term | C4 | red | 1.2s | vitest 1 failed \| 2 passed (16) |
| TM-sessionEventState.ts:40-and2 | term | C4 | red | 1.2s | vitest 1 failed \| 3 passed (16) |
| TM-sessionEventState.ts:40-and3 | term | C4 | red | 1.2s | vitest 1 failed \| 3 passed (16) |
| TM-sessionEventState.ts:51-if1 | term | C4 | red | 1.4s | vitest 1 failed \| 5 passed (16) |
| TM-sessionEventState.ts:51-or2 | term | C4 | green (동치) | 1.4s | vitest 16 passed (16) |
| TM-sessionEventState.ts:51-or3 | term | C4 | red | 1.3s | vitest 1 failed \| 5 passed (16) |
| TM-sessionEventState.ts:52-if1 | term | C4 | red | 1.5s | vitest 1 failed \| 4 passed (16) |
| TM-sessionEventState.ts:53-if1 | term | C4 | red | 1.3s | vitest 1 failed \| 4 passed (16) |
| TM-sessionEventState.ts:53-and2 | term | C4 | red | 1.5s | vitest 1 failed \| 5 passed (16) |
| TM-sessionEventState.ts:53-and3 | term | C4 | red | 1.5s | vitest 1 failed \| 5 passed (16) |
| TM-session-segment.ts:11-if1 | term | C5 | red | 1.6s | vitest 1 failed (16) |
| TM-session-segment.ts:12-if1 | term | C5 | red | 1.4s | vitest 1 failed (16) |
