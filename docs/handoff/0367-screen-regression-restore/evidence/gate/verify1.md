# gate 0367 · verify1 — **PASS**

| 항목 | 값 |
|---|---|
| 종류 | verify |
| head · 이번 라운드 기준 | `69a96e1b` · `f47d0477` |
| 경과 / 예산 | 264s / 600s |
| 보호 시험 | 14/14 동일 |
| pair | 15/15 통과 |
| 변이 | 101개 — red 101 · green 0 · SKIP 0 |
| 전체 CI | 이 게이트 밖 — GitHub Actions(ci.yml) 결과로 확인한다 |

## 찾은 것

없음

## pair

| pair | level | 결과 | 시간 | 요약 |
|---|---|---|---|---|
| VP-07 | UT | pass | 1.1s | vitest 25 passed (25) |
| VP-08 | UT | pass | 1.6s | vitest 60 passed (60) |
| VP-09 | UT | pass | 6.4s | vitest 181 passed (181) |
| VP-10 | UT | pass | 3.2s | vitest 19 passed (19) |
| VP-11 | UT | pass | 2.7s | vitest 41 passed (41) |
| VP-15 | UT | pass | 15.8s | vitest 440 passed (440) |
| VP-06 | IT | pass | 4.9s | vitest 11 passed (11) |
| VP-05 | ST | pass | 1.8s | vitest 38 passed (38) |
| VP-12 | ST | pass | 1.8s | vitest 9 passed (9) |
| VP-01 | AT | pass | 3.8s | vitest 12 passed | 4 skipped (16) |
| VP-02 | AT | pass | 3.6s | vitest 4 passed | 12 skipped (16) |
| VP-03 | AT | pass | 2.6s | vitest 15 passed (15) |
| VP-04 | AT | pass | 0.8s | vitest 4 passed (4) |
| VP-13 | AT | pass | 3.0s | vitest 15 passed (15) |
| VP-14 | AT | pass | 4.3s | vitest 49 passed (49) |

## 변이

| ID | 출처 | 자리 | 결과 | 시간 | 요약 |
|---|---|---|---|---|---|
| M1 | registered | - | red | 2.2s | vitest 1 failed (38) |
| M2 | registered | - | red | 2.3s | vitest 1 failed \| 35 passed (38) |
| M3 | registered | - | red | 2.0s | vitest 1 failed (9) |
| M4 | registered | - | red | 1.9s | vitest 1 failed \| 5 passed (8) |
| M5 | registered | - | red | 1.4s | vitest 1 failed \| 3 passed (21) |
| M6 | registered | - | red | 1.5s | vitest 1 failed \| 20 passed (21) |
| M7 | registered | - | red | 1.3s | vitest 1 failed (21) |
| M8 | registered | - | red | 1.3s | vitest 1 failed \| 2 passed (21) |
| M9 | registered | - | red | 1.2s | vitest 1 failed \| 16 passed (21) |
| M10 | registered | - | red | 3.5s | vitest 1 failed \| 2 passed \| 12 skipped (16) |
| M11 | registered | - | red | 3.8s | vitest 1 failed \| 2 passed \| 12 skipped (16) |
| M12 | registered | - | red | 4.7s | vitest 1 failed \| 2 passed \| 4 skipped (16) |
| M13 | registered | - | red | 3.9s | vitest 1 failed \| 10 passed \| 4 skipped (16) |
| M14 | registered | - | red | 3.6s | vitest 1 failed \| 12 skipped (16) |
| M15 | registered | - | red | 3.6s | vitest 1 failed \| 1 passed \| 4 skipped (16) |
| M16 | registered | - | red | 2.1s | vitest 1 failed \| 1 passed (9) |
| M17 | registered | - | red | 2.0s | vitest 1 failed (9) |
| M18 | registered | - | red | 2.1s | vitest 1 failed \| 3 passed (9) |
| M19 | registered | - | red | 2.3s | vitest 1 failed \| 6 passed (9) |
| M20 | registered | - | red | 2.6s | vitest 1 failed \| 1 passed (6) |
| TM-sessionEventState.ts:70-or1 | term | A1 | red | 0.8s | vitest 1 failed \| 7 passed (25) |
| TM-sessionEventState.ts:70-or2 | term | A1 | red | 0.8s | vitest 1 failed \| 8 passed (25) |
| TM-sessionEventState.ts:78-if1 | term | A2 | red | 0.8s | vitest 1 failed \| 11 passed (25) |
| TM-sessionEventState.ts:78-ternary2 | term | A2 | red | 0.8s | vitest 1 failed \| 12 passed (25) |
| TM-sessionEventState.ts:78-ternary3 | term | A2 | red | 0.8s | vitest 1 failed \| 11 passed (25) |
| TM-sessionEventState.ts:79-if1 | term | A2 | red | 0.8s | vitest 1 failed \| 23 passed (25) |
| TM-sessionEventState.ts:80-ternary1 | term | A2 | red | 0.8s | vitest 1 failed \| 16 passed (25) |
| TM-sessionEventState.ts:80-ternary2 | term | A2 | red | 0.8s | vitest 1 failed \| 15 passed (25) |
| TM-sessionEventState.ts:80-and3 | term | A2 | red | 0.8s | vitest 1 failed \| 16 passed (25) |
| TM-sessionEventState.ts:80-and4 | term | A2 | red | 0.8s | vitest 1 failed \| 18 passed (25) |
| TM-chatReducer.ts:1065-candidate1 | term | A3 | red | 1.3s | vitest 1 failed (21) |
| TM-chatReducer.ts:1676-spread1 | term | A4 | red | 1.4s | vitest 1 failed \| 2 passed (21) |
| TM-chatReducer.ts:1676-ternary2 | term | A4 | red | 1.3s | vitest 1 failed \| 2 passed (21) |
| TM-chatReducer.ts:1676-ternary3 | term | A4 | red | 1.3s | vitest 1 failed \| 3 passed (21) |
| TM-chatReducer.ts:1677-spread1 | term | A4 | red | 1.3s | vitest 1 failed \| 3 passed (21) |
| TM-chatReducer.ts:1677-spread2 | term | A4 | red | 1.3s | vitest 1 failed \| 3 passed (21) |
| TM-chatReducer.ts:1780-candidate1 | term | A5 | red | 1.2s | vitest 1 failed \| 7 passed (21) |
| TM-chatReducer.ts:1789-if1 | term | A6 | red | 1.2s | vitest 1 failed \| 5 passed (21) |
| TM-chatReducer.ts:1791-spread1 | term | A6 | red | 1.2s | vitest 1 failed \| 5 passed (21) |
| TM-chatReducer.ts:1791-candidate2 | term | A6 | red | 1.1s | vitest 1 failed \| 5 passed (21) |
| TM-chatReducer.ts:1791-candidate3 | term | A6 | red | 1.2s | vitest 1 failed \| 5 passed (21) |
| TM-chatReducer.ts:1791-candidate4 | term | A6 | red | 1.2s | vitest 1 failed \| 5 passed (21) |
| TM-chatReducer.ts:1799-spread1 | term | A7 | red | 1.2s | vitest 1 failed \| 11 passed (21) |
| TM-chatReducer.ts:1799-ternary2 | term | A7 | red | 1.2s | vitest 1 failed \| 11 passed (21) |
| TM-chatReducer.ts:1799-ternary3 | term | A7 | red | 1.2s | vitest 1 failed \| 9 passed (21) |
| TM-chatReducer.ts:1801-spread1 | term | A7 | red | 1.3s | vitest 1 failed \| 11 passed (21) |
| TM-chatReducer.ts:1801-spread2 | term | A7 | red | 1.3s | vitest 1 failed \| 11 passed (21) |
| TM-chatReducer.ts:1827-spread1 | term | A8 | red | 1.3s | vitest 1 failed \| 14 passed (21) |
| TM-chatReducer.ts:1827-ternary2 | term | A8 | red | 1.3s | vitest 1 failed \| 14 passed (21) |
| TM-chatReducer.ts:1827-ternary3 | term | A8 | red | 1.3s | vitest 1 failed \| 14 passed (21) |
| TM-chatReducer.ts:1827-and4 | term | A8 | red | 1.2s | vitest 1 failed \| 14 passed (21) |
| TM-chatReducer.ts:1827-and5 | term | A8 | red | 1.2s | vitest 1 failed \| 14 passed (21) |
| TM-chatReducer.ts:1828-spread1 | term | A8 | red | 1.2s | vitest 1 failed \| 14 passed (21) |
| TM-chatReducer.ts:1828-spread2 | term | A8 | red | 1.2s | vitest 1 failed \| 14 passed (21) |
| TM-chatReducer.ts:1836-spread1 | term | A9 | red | 1.2s | vitest 1 failed \| 13 passed (21) |
| TM-chatReducer.ts:1836-ternary2 | term | A9 | red | 1.2s | vitest 1 failed \| 13 passed (21) |
| TM-chatReducer.ts:1836-ternary3 | term | A9 | red | 1.2s | vitest 1 failed \| 13 passed (21) |
| TM-chatReducer.ts:1837-spread1 | term | A9 | red | 1.2s | vitest 1 failed \| 13 passed (21) |
| TM-chatReducer.ts:1837-spread2 | term | A9 | red | 1.6s | vitest 1 failed \| 13 passed (21) |
| TM-chatReducer.ts:1847-ternary1 | term | A10 | red | 1.6s | vitest 1 failed \| 2 passed (21) |
| TM-chatReducer.ts:1847-ternary2 | term | A10 | red | 1.4s | vitest 1 failed \| 2 passed (21) |
| TM-chatReducer.ts:1847-spread3 | term | A10 | red | 1.4s | vitest 1 failed \| 2 passed (21) |
| TM-chatReducer.ts:1847-candidate4 | term | A10 | red | 1.3s | vitest 1 failed \| 2 passed (21) |
| TM-chatReducer.ts:1851-and1 | term | A11 | red | 1.2s | vitest 1 failed \| 15 passed (21) |
| TM-chatReducer.ts:1851-and2 | term | A11 | red | 1.1s | vitest 1 failed \| 15 passed (21) |
| TM-chatReducer.ts:1853-if1 | term | A11 | red | 1.2s | vitest 1 failed \| 15 passed (21) |
| TM-chatReducer.ts:1853-and2 | term | A11 | red | 1.2s | vitest 1 failed \| 15 passed (21) |
| TM-chatReducer.ts:1853-and3 | term | A11 | red | 1.1s | vitest 1 failed \| 15 passed (21) |
| TM-chatReducer.ts:1855-spread1 | term | A11 | red | 1.2s | vitest 1 failed \| 15 passed (21) |
| TM-chatReducer.ts:1856-spread1 | term | A11 | red | 1.1s | vitest 1 failed \| 15 passed (21) |
| TM-chatReducer.ts:1857-spread1 | term | A11 | red | 1.2s | vitest 1 failed \| 15 passed (21) |
| TM-chatReducer.ts:1856-ternary2 | term | A11 | red | 1.1s | vitest 1 failed \| 15 passed (21) |
| TM-chatReducer.ts:1856-ternary3 | term | A11 | red | 1.2s | vitest 1 failed \| 15 passed (21) |
| TM-chatReducer.ts:1856-spread4 | term | A11 | red | 1.7s | vitest 1 failed \| 15 passed (21) |
| TM-chatReducer.ts:1856-spread5 | term | A11 | red | 1.3s | vitest 1 failed \| 15 passed (21) |
| TM-chatReducer.ts:1857-ternary2 | term | A11 | red | 1.4s | vitest 1 failed \| 15 passed (21) |
| TM-chatReducer.ts:1857-ternary3 | term | A11 | red | 1.4s | vitest 1 failed \| 15 passed (21) |
| TM-chatReducer.ts:1965-candidate1 | term | A12 | red | 1.5s | vitest 1 failed \| 16 passed (21) |
| TM-chatReducer.ts:2233-ternary1 | term | A13 | red | 1.6s | vitest 1 failed \| 18 passed (21) |
| TM-chatReducer.ts:2233-ternary2 | term | A13 | red | 1.5s | vitest 1 failed \| 17 passed (21) |
| TM-chatStore.ts:920-if1 | term | B1 | red | 2.4s | vitest 1 failed \| 4 passed (8) |
| TM-chatStore.ts:921-if1 | term | B1 | red | 2.4s | vitest 1 failed (8) |
| TM-chatStore.ts:933-ternary1 | term | B2 | red | 1.8s | vitest 1 failed \| 3 passed (8) |
| TM-chatStore.ts:933-ternary2 | term | B2 | red | 1.9s | vitest 1 failed \| 4 passed (8) |
| TM-chatStore.ts:1052-if1 | term | B3 | red | 1.9s | vitest 1 failed \| 6 passed (38) |
| TM-chatStore.ts:1168-if1 | term | B4 | red | 1.7s | vitest 1 failed \| 45 passed (46) |
| TM-chatStore.ts:1171-if1 | term | B4 | red | 1.8s | vitest 1 failed \| 2 passed (46) |
| TM-chatStore.ts:1171-and2 | term | B4 | red | 1.7s | vitest 1 failed \| 45 passed (46) |
| TM-chatStore.ts:1171-and3 | term | B4 | red | 2.0s | vitest 1 failed \| 45 passed (46) |
| TM-chatStore.ts:1360-if1 | term | B5 | red | 1.9s | vitest 1 failed \| 6 passed (8) |
| TM-chatStore.ts:2028-if1 | term | B6 | red | 1.9s | vitest 1 failed \| 7 passed (9) |
| TM-chatStore.ts:2087-candidate1 | term | B7 | red | 1.9s | vitest 1 failed \| 5 passed (8) |
| TM-TranscriptViewport.tsx:1359-ternary1 | term | E1 | red | 2.2s | vitest 1 failed (2) |
| TM-TranscriptViewport.tsx:1359-ternary2 | term | E1 | red | 2.2s | vitest 1 failed (2) |
| TM-TranscriptViewport.tsx:1360-ternary1 | term | E1 | red | 2.3s | vitest 1 failed (2) |
| TM-TranscriptViewport.tsx:1360-ternary2 | term | E1 | red | 2.1s | vitest 1 failed (2) |
| TM-Timeline.tsx:102-and1 | term | E2 | red | 3.7s | vitest 1 failed \| 12 passed (16) |
| TM-Timeline.tsx:102-and2 | term | E2 | red | 3.5s | vitest 1 failed (16) |
| TM-RetryStatus.tsx:9-if1 | term | E3 | red | 2.0s | vitest 1 failed (3) |
| TM-RetryStatus.tsx:14-ternary1 | term | E3 | red | 2.1s | vitest 1 failed \| 2 passed (3) |
| TM-RetryStatus.tsx:14-ternary2 | term | E3 | red | 2.0s | vitest 1 failed \| 1 passed (3) |
