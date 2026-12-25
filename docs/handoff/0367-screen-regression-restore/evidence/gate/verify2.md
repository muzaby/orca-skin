# gate 0367 · verify2 — **PASS**

| 항목 | 값 |
|---|---|
| 종류 | verify |
| head · 이번 라운드 기준 | `4d2314c1` · `69a96e1b` |
| 경과 / 예산 | 390s / 600s |
| 보호 시험 | 14/14 동일 |
| pair | 15/15 통과 |
| 변이 | 138개 — red 124 · green 0 · SKIP 14 |
| 전체 CI | 이 게이트 밖 — GitHub Actions(ci.yml) 결과로 확인한다 |

## 찾은 것

없음

## pair

| pair | level | 결과 | 시간 | 요약 |
|---|---|---|---|---|
| VP-07 | UT | pass | 1.5s | vitest 31 passed (31) |
| VP-08 | UT | pass | 1.9s | vitest 77 passed (77) |
| VP-09 | UT | pass | 7.2s | vitest 213 passed (213) |
| VP-10 | UT | pass | 3.9s | vitest 19 passed (19) |
| VP-11 | UT | pass | 2.7s | vitest 41 passed (41) |
| VP-15 | UT | pass | 20.0s | vitest 440 passed (440) |
| VP-06 | IT | pass | 6.0s | vitest 14 passed (14) |
| VP-05 | ST | pass | 2.4s | vitest 48 passed (48) |
| VP-12 | ST | pass | 2.5s | vitest 9 passed (9) |
| VP-01 | AT | pass | 4.9s | vitest 12 passed | 4 skipped (16) |
| VP-02 | AT | pass | 4.3s | vitest 4 passed | 12 skipped (16) |
| VP-03 | AT | pass | 3.3s | vitest 15 passed (15) |
| VP-04 | AT | pass | 1.1s | vitest 5 passed (5) |
| VP-13 | AT | pass | 4.0s | vitest 15 passed (15) |
| VP-14 | AT | pass | 5.1s | vitest 49 passed (49) |

## 변이

| ID | 출처 | 자리 | 결과 | 시간 | 요약 |
|---|---|---|---|---|---|
| M1 | registered | - | red | 2.5s | vitest 1 failed (48) |
| M2 | registered | - | red | 2.4s | vitest 1 failed \| 35 passed (48) |
| M3 | registered | - | red | 2.5s | vitest 1 failed (10) |
| M4 | registered | - | red | 2.6s | vitest 1 failed \| 5 passed (12) |
| M5 | registered | - | red | 1.6s | vitest 1 failed \| 3 passed (38) |
| M6 | registered | - | red | 1.6s | vitest 1 failed \| 37 passed (38) |
| M7 | registered | - | red | 1.8s | vitest 1 failed (38) |
| M8 | registered | - | red | 1.6s | vitest 1 failed \| 2 passed (38) |
| M9 | registered | - | red | 1.6s | vitest 1 failed \| 16 passed (38) |
| M10 | registered | - | red | 4.6s | vitest 1 failed \| 2 passed \| 12 skipped (16) |
| M11 | registered | - | red | 4.3s | vitest 1 failed \| 2 passed \| 12 skipped (16) |
| M12 | registered | - | red | 4.2s | vitest 1 failed \| 2 passed \| 4 skipped (16) |
| M13 | registered | - | red | 4.4s | vitest 1 failed \| 10 passed \| 4 skipped (16) |
| M14 | registered | - | red | 4.1s | vitest 1 failed \| 12 skipped (16) |
| M15 | registered | - | red | 4.5s | vitest 1 failed \| 1 passed \| 4 skipped (16) |
| M16 | registered | - | red | 3.1s | vitest 1 failed \| 1 passed (9) |
| M17 | registered | - | red | 2.9s | vitest 1 failed (9) |
| M18 | registered | - | red | 3.2s | vitest 1 failed \| 3 passed (9) |
| M19 | registered | - | red | 3.3s | vitest 1 failed \| 6 passed (9) |
| M20 | registered | - | red | 3.8s | vitest 1 failed \| 1 passed (6) |
| M21 | registered | - | red | 3.3s | vitest 1 failed \| 8 passed (12) |
| M22 | registered | - | red | 3.2s | vitest 1 failed \| 4 passed (5) |
| M23 | registered | - | red | 3.5s | vitest 1 failed \| 5 passed (10) |
| M24 | registered | - | red | 2.3s | vitest 1 failed \| 19 passed (38) |
| M25 | registered | - | red | 3.4s | Duration  2.46s (transform 3.05s, setup 364ms, import 3.87s, tests 0ms, environment 0ms) |
| TM-sessionEventState.ts:70-or1@verify1 | regression | - | red | 1.4s | vitest 1 failed \| 7 passed (31) |
| TM-sessionEventState.ts:70-or2@verify1 | regression | - | red | 1.3s | vitest 1 failed \| 8 passed (31) |
| TM-sessionEventState.ts:78-if1@verify1 | regression | - | red | 1.1s | vitest 1 failed \| 17 passed (31) |
| TM-sessionEventState.ts:78-ternary2@verify1 | regression | - | red | 1.1s | vitest 1 failed \| 18 passed (31) |
| TM-sessionEventState.ts:78-ternary3@verify1 | regression | - | red | 1.0s | vitest 1 failed \| 17 passed (31) |
| TM-sessionEventState.ts:79-if1@verify1 | regression | - | red | 1.0s | vitest 1 failed \| 29 passed (31) |
| TM-sessionEventState.ts:80-ternary1@verify1 | regression | - | red | 1.1s | vitest 1 failed \| 22 passed (31) |
| TM-sessionEventState.ts:80-ternary2@verify1 | regression | - | red | 1.1s | vitest 1 failed \| 21 passed (31) |
| TM-sessionEventState.ts:80-and3@verify1 | regression | - | red | 1.1s | vitest 1 failed \| 22 passed (31) |
| TM-sessionEventState.ts:80-and4@verify1 | regression | - | red | 1.0s | vitest 1 failed \| 24 passed (31) |
| TM-chatReducer.ts:1065-candidate1@verify1 | regression | - | red | 1.5s | vitest 1 failed (38) |
| TM-chatReducer.ts:1676-spread1@verify1 | regression | - | red | 1.6s | vitest 1 failed \| 2 passed (38) |
| TM-chatReducer.ts:1676-ternary2@verify1 | regression | - | red | 1.6s | vitest 1 failed \| 2 passed (38) |
| TM-chatReducer.ts:1676-ternary3@verify1 | regression | - | red | 2.0s | vitest 1 failed \| 3 passed (38) |
| TM-chatReducer.ts:1677-spread1@verify1 | regression | - | red | 2.5s | vitest 1 failed \| 3 passed (38) |
| TM-chatReducer.ts:1677-spread2@verify1 | regression | - | red | 1.9s | vitest 1 failed \| 3 passed (38) |
| TM-chatReducer.ts:1780-candidate1@verify1 | regression | - | red | 2.0s | vitest 1 failed \| 7 passed (38) |
| TM-chatReducer.ts:1789-if1@verify1 | regression | - | red | 1.8s | vitest 1 failed \| 5 passed (38) |
| TM-chatReducer.ts:1791-spread1@verify1 | regression | - | SKIP | - | old 원문 없음 |
| TM-chatReducer.ts:1791-candidate2@verify1 | regression | - | SKIP | - | old 원문 없음 |
| TM-chatReducer.ts:1791-candidate3@verify1 | regression | - | SKIP | - | old 원문 없음 |
| TM-chatReducer.ts:1791-candidate4@verify1 | regression | - | SKIP | - | old 원문 없음 |
| TM-chatReducer.ts:1799-spread1@verify1 | regression | - | red | 1.8s | vitest 1 failed \| 11 passed (38) |
| TM-chatReducer.ts:1799-ternary2@verify1 | regression | - | red | 1.8s | vitest 1 failed \| 11 passed (38) |
| TM-chatReducer.ts:1799-ternary3@verify1 | regression | - | red | 1.7s | vitest 1 failed \| 9 passed (38) |
| TM-chatReducer.ts:1801-spread1@verify1 | regression | - | red | 1.7s | vitest 1 failed \| 11 passed (38) |
| TM-chatReducer.ts:1801-spread2@verify1 | regression | - | red | 1.5s | vitest 1 failed \| 11 passed (38) |
| TM-chatReducer.ts:1827-spread1@verify1 | regression | - | red | 1.8s | vitest 1 failed \| 14 passed (38) |
| TM-chatReducer.ts:1827-ternary2@verify1 | regression | - | red | 1.8s | vitest 1 failed \| 14 passed (38) |
| TM-chatReducer.ts:1827-ternary3@verify1 | regression | - | red | 1.7s | vitest 1 failed \| 14 passed (38) |
| TM-chatReducer.ts:1827-and4@verify1 | regression | - | red | 1.7s | vitest 1 failed \| 14 passed (38) |
| TM-chatReducer.ts:1827-and5@verify1 | regression | - | red | 1.8s | vitest 1 failed \| 14 passed (38) |
| TM-chatReducer.ts:1828-spread1@verify1 | regression | - | red | 1.9s | vitest 1 failed \| 14 passed (38) |
| TM-chatReducer.ts:1828-spread2@verify1 | regression | - | red | 1.8s | vitest 1 failed \| 14 passed (38) |
| TM-chatReducer.ts:1836-spread1@verify1 | regression | - | red | 1.8s | vitest 1 failed \| 13 passed (38) |
| TM-chatReducer.ts:1836-ternary2@verify1 | regression | - | red | 1.7s | vitest 1 failed \| 13 passed (38) |
| TM-chatReducer.ts:1836-ternary3@verify1 | regression | - | red | 1.8s | vitest 1 failed \| 13 passed (38) |
| TM-chatReducer.ts:1837-spread1@verify1 | regression | - | red | 1.9s | vitest 1 failed \| 13 passed (38) |
| TM-chatReducer.ts:1837-spread2@verify1 | regression | - | red | 1.6s | vitest 1 failed \| 13 passed (38) |
| TM-chatReducer.ts:1847-ternary1@verify1 | regression | - | SKIP | - | old 원문 없음 |
| TM-chatReducer.ts:1847-ternary2@verify1 | regression | - | SKIP | - | old 원문 없음 |
| TM-chatReducer.ts:1847-spread3@verify1 | regression | - | SKIP | - | old 원문 없음 |
| TM-chatReducer.ts:1847-candidate4@verify1 | regression | - | SKIP | - | old 원문 없음 |
| TM-chatReducer.ts:1851-and1@verify1 | regression | - | red | 1.6s | vitest 1 failed \| 15 passed (38) |
| TM-chatReducer.ts:1851-and2@verify1 | regression | - | red | 1.8s | vitest 1 failed \| 15 passed (38) |
| TM-chatReducer.ts:1853-if1@verify1 | regression | - | red | 1.7s | vitest 1 failed \| 15 passed (38) |
| TM-chatReducer.ts:1853-and2@verify1 | regression | - | red | 1.7s | vitest 1 failed \| 15 passed (38) |
| TM-chatReducer.ts:1853-and3@verify1 | regression | - | red | 1.6s | vitest 1 failed \| 15 passed (38) |
| TM-chatReducer.ts:1855-spread1@verify1 | regression | - | red | 1.8s | vitest 1 failed \| 15 passed (38) |
| TM-chatReducer.ts:1856-spread1@verify1 | regression | - | red | 1.8s | vitest 1 failed \| 15 passed (38) |
| TM-chatReducer.ts:1857-spread1@verify1 | regression | - | red | 1.8s | vitest 1 failed \| 15 passed (38) |
| TM-chatReducer.ts:1856-ternary2@verify1 | regression | - | red | 1.7s | vitest 1 failed \| 15 passed (38) |
| TM-chatReducer.ts:1856-ternary3@verify1 | regression | - | red | 1.7s | vitest 1 failed \| 15 passed (38) |
| TM-chatReducer.ts:1856-spread4@verify1 | regression | - | red | 1.8s | vitest 1 failed \| 15 passed (38) |
| TM-chatReducer.ts:1856-spread5@verify1 | regression | - | red | 1.9s | vitest 1 failed \| 15 passed (38) |
| TM-chatReducer.ts:1857-ternary2@verify1 | regression | - | red | 1.8s | vitest 1 failed \| 15 passed (38) |
| TM-chatReducer.ts:1857-ternary3@verify1 | regression | - | red | 1.8s | vitest 1 failed \| 15 passed (38) |
| TM-chatReducer.ts:1965-candidate1@verify1 | regression | - | red | 1.7s | vitest 1 failed \| 16 passed (38) |
| TM-chatReducer.ts:2233-ternary1@verify1 | regression | - | red | 1.9s | vitest 1 failed \| 35 passed (38) |
| TM-chatReducer.ts:2233-ternary2@verify1 | regression | - | red | 1.9s | vitest 1 failed \| 34 passed (38) |
| TM-chatStore.ts:920-if1@verify1 | regression | - | SKIP | - | old 원문 없음 |
| TM-chatStore.ts:921-if1@verify1 | regression | - | red | 2.7s | vitest 1 failed (12) |
| TM-chatStore.ts:933-ternary1@verify1 | regression | - | red | 2.6s | vitest 1 failed \| 3 passed (12) |
| TM-chatStore.ts:933-ternary2@verify1 | regression | - | red | 2.8s | vitest 1 failed \| 4 passed (12) |
| TM-chatStore.ts:1052-if1@verify1 | regression | - | red | 2.8s | vitest 1 failed \| 6 passed (48) |
| TM-chatStore.ts:1168-if1@verify1 | regression | - | red | 2.4s | vitest 1 failed \| 49 passed (60) |
| TM-chatStore.ts:1171-if1@verify1 | regression | - | SKIP | - | old 원문 없음 |
| TM-chatStore.ts:1171-and2@verify1 | regression | - | SKIP | - | old 원문 없음 |
| TM-chatStore.ts:1171-and3@verify1 | regression | - | SKIP | - | old 원문 없음 |
| TM-chatStore.ts:1360-if1@verify1 | regression | - | SKIP | - | old 원문 없음 |
| TM-chatStore.ts:2028-if1@verify1 | regression | - | SKIP | - | old 원문 없음 |
| TM-chatStore.ts:2087-candidate1@verify1 | regression | - | red | 2.6s | vitest 1 failed \| 5 passed (12) |
| TM-TranscriptViewport.tsx:1359-ternary1@verify1 | regression | - | red | 3.2s | vitest 1 failed (2) |
| TM-TranscriptViewport.tsx:1359-ternary2@verify1 | regression | - | red | 3.2s | vitest 1 failed (2) |
| TM-TranscriptViewport.tsx:1360-ternary1@verify1 | regression | - | red | 3.1s | vitest 1 failed (2) |
| TM-TranscriptViewport.tsx:1360-ternary2@verify1 | regression | - | red | 2.9s | vitest 1 failed (2) |
| TM-Timeline.tsx:102-and1@verify1 | regression | - | red | 4.2s | vitest 1 failed \| 12 passed (16) |
| TM-Timeline.tsx:102-and2@verify1 | regression | - | red | 4.2s | vitest 1 failed (16) |
| TM-RetryStatus.tsx:9-if1@verify1 | regression | - | red | 2.5s | vitest 1 failed (3) |
| TM-RetryStatus.tsx:14-ternary1@verify1 | regression | - | red | 2.4s | vitest 1 failed \| 2 passed (3) |
| TM-RetryStatus.tsx:14-ternary2@verify1 | regression | - | red | 2.4s | vitest 1 failed \| 1 passed (3) |
| TM-chatReducer.ts:1796-spread1 | term | A6 | red | 1.5s | vitest 1 failed \| 5 passed (38) |
| TM-chatReducer.ts:1797-candidate1 | term | A6 | red | 1.5s | vitest 1 failed \| 24 passed (38) |
| TM-chatReducer.ts:1798-candidate1 | term | A6 | red | 1.4s | vitest 1 failed \| 5 passed (38) |
| TM-chatReducer.ts:1799-candidate1 | term | A6 | red | 1.5s | vitest 1 failed \| 5 passed (38) |
| TM-chatReducer.ts:1800-candidate1 | term | A6 | red | 1.4s | vitest 1 failed \| 5 passed (38) |
| TM-chatReducer.ts:1857-ternary1 | term | A10 | red | 1.5s | vitest 1 failed \| 2 passed (38) |
| TM-chatReducer.ts:1857-ternary2 | term | A10 | red | 1.5s | vitest 1 failed \| 2 passed (38) |
| TM-chatReducer.ts:1857-spread3 | term | A10 | red | 1.5s | vitest 1 failed \| 2 passed (38) |
| TM-chatReducer.ts:1857-candidate4 | term | A10 | red | 1.3s | vitest 1 failed \| 2 passed (38) |
| TM-sessionEventState.ts:76-or1 | term | A14 | red | 0.8s | vitest 1 failed \| 11 passed (31) |
| TM-sessionEventState.ts:76-or2 | term | A14 | red | 0.9s | vitest 1 failed \| 13 passed (31) |
| TM-chatReducer.ts:1283-candidate1 | term | A15 | red | 1.4s | vitest 1 failed \| 23 passed (38) |
| TM-chatReducer.ts:1777-if1 | term | A16 | red | 1.4s | vitest 1 failed \| 7 passed (38) |
| TM-chatReducer.ts:1777-if2 | term | A16 | red | 1.5s | vitest 1 failed \| 5 passed (38) |
| TM-chatReducer.ts:1985-spread1 | term | A17 | red | 1.4s | vitest 1 failed \| 17 passed (38) |
| TM-chatReducer.ts:1986-candidate1 | term | A17 | red | 1.4s | vitest 1 failed \| 17 passed (38) |
| TM-chatReducer.ts:1987-candidate1 | term | A17 | red | 1.5s | vitest 1 failed \| 19 passed (38) |
| TM-chatReducer.ts:1987-ternary2 | term | A17 | red | 1.6s | vitest 1 failed \| 17 passed (38) |
| TM-chatReducer.ts:1987-ternary3 | term | A17 | red | 1.5s | vitest 1 failed \| 19 passed (38) |
| TM-chatReducer.ts:1987-and4 | term | A17 | red | 1.6s | vitest 1 failed \| 21 passed (38) |
| TM-chatReducer.ts:1987-and5 | term | A17 | red | 1.5s | vitest 1 failed \| 17 passed (38) |
| TM-chatStore.ts:926-if1 | term | B1 | red | 2.5s | vitest 1 failed \| 4 passed (12) |
| TM-chatStore.ts:926-or2 | term | B1 | red | 2.4s | vitest 1 failed \| 4 passed (12) |
| TM-chatStore.ts:926-or3 | term | B1 | red | 2.2s | vitest 1 failed \| 9 passed (12) |
| TM-chatStore.ts:1364-if1 | term | B5 | red | 2.3s | vitest 1 failed \| 7 passed (12) |
| TM-chatStore.ts:2032-if1 | term | B6 | red | 2.3s | vitest 1 failed \| 5 passed (10) |
| TM-chatStore.ts:1743-ternary1 | term | B8 | red | 2.4s | vitest 1 failed \| 8 passed (12) |
| TM-chatStore.ts:1743-ternary2 | term | B8 | red | 2.5s | vitest 1 failed \| 6 passed (12) |
| TM-chatStore.ts:3513-if1 | term | B9 | red | 2.4s | vitest 1 failed \| 2 passed (5) |
| TM-chatStore.ts:3513-or2 | term | B9 | red | 2.3s | vitest 1 failed \| 2 passed (5) |
| TM-chatStore.ts:3513-or3 | term | B9 | red | 2.4s | vitest 1 failed \| 4 passed (5) |
| TM-chatStore.ts:3513-or4 | term | B9 | red | 2.4s | vitest 1 failed \| 3 passed (5) |
