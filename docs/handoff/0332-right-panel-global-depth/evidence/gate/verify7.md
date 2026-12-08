# gate 0332 · verify7 — **PASS**

| 항목 | 값 |
|---|---|
| 종류 | verify |
| head · 이번 라운드 기준 | `2109c76e` · `9c78a50d` |
| 경과 / 예산 | 85s / 600s |
| 보호 시험 | 4/4 동일 |
| pair | 5/5 통과 |
| 변이 | 35개 — red 35 · green 0 · SKIP 0 |
| 전체 CI | 이 게이트 밖 — GitHub Actions(ci.yml) 결과로 확인한다 |

## 찾은 것

없음

## pair

| pair | level | 결과 | 시간 | 요약 |
|---|---|---|---|---|
| UT-rightpanel | UT | pass | 4.7s | vitest 314 passed (314) |
| UT-right-panel-judge | UT | pass | 0.2s | node --test fail 0 |
| IT-rightpanel | IT | pass | 2.5s | vitest 75 passed (75) |
| ST-panel-lifecycle | ST | pass | 3.2s | vitest 10 passed (10) |
| AT-rightpanel | AT | pass | 14.1s | vitest 583 passed (583) |

## 변이

| ID | 출처 | 자리 | 결과 | 시간 | 요약 |
|---|---|---|---|---|---|
| D14-viewer | registered | - | red | 2.6s | vitest 1 failed \| 9 passed (10) |
| G-EP5-retain | registered | - | red | 2.5s | vitest 10 failed (10) |
| G-EP5-active | registered | - | red | 2.9s | vitest 1 failed \| 6 passed (7) |
| D004-covered | registered | - | red | 2.7s | vitest 1 failed \| 9 passed (10) |
| TM-useSidePaneOpenTransition.ts:17-or1@verify6 | regression | - | red | 0.8s | vitest 1 failed \| 6 passed (7) |
| TM-useSidePaneOpenTransition.ts:17-or2@verify6 | regression | - | red | 0.7s | vitest 1 failed \| 6 passed (7) |
| TM-useSidePaneOpenTransition.ts:17-or3@verify6 | regression | - | red | 0.7s | vitest 1 failed \| 6 passed (7) |
| TM-useSidePaneOpenTransition.ts:18-ternary1@verify6 | regression | - | red | 0.8s | vitest 4 failed \| 3 passed (7) |
| TM-useSidePaneOpenTransition.ts:18-ternary2@verify6 | regression | - | red | 0.7s | vitest 1 failed \| 6 passed (7) |
| TM-useSidePaneOpenTransition.ts:29-spread1@verify6 | regression | - | red | 0.7s | vitest 5 failed \| 2 passed (7) |
| TM-useSidePaneOpenTransition.ts:29-candidate2@verify6 | regression | - | red | 0.8s | vitest 5 failed \| 2 passed (7) |
| TM-useSidePaneOpenTransition.ts:29-candidate3@verify6 | regression | - | red | 0.8s | vitest 2 failed \| 5 passed (7) |
| TM-useSidePaneOpenTransition.ts:35-ternary1@verify6 | regression | - | red | 0.8s | vitest 4 failed \| 3 passed (7) |
| TM-useSidePaneOpenTransition.ts:35-ternary2@verify6 | regression | - | red | 0.7s | vitest 1 failed \| 6 passed (7) |
| TM-RightPanelFrame.tsx:213-and1@verify6 | regression | - | red | 2.6s | vitest 3 failed \| 14 passed (17) |
| TM-RightPanelFrame.tsx:213-and2@verify6 | regression | - | red | 2.6s | vitest 12 failed \| 5 passed (17) |
| TM-RightPanelFrame.tsx:259-and1@verify6 | regression | - | red | 2.6s | vitest 6 failed \| 11 passed (17) |
| TM-RightPanelFrame.tsx:259-and2@verify6 | regression | - | red | 2.7s | vitest 3 failed \| 14 passed (17) |
| TM-RightPanelFrame.tsx:261-ternary1@verify6 | regression | - | red | 2.8s | vitest 3 failed \| 14 passed (17) |
| TM-RightPanelFrame.tsx:261-ternary2@verify6 | regression | - | red | 2.8s | vitest 11 failed \| 6 passed (17) |
| TM-SidePaneSlot.tsx:53-if1@verify6 | regression | - | red | 1.0s | vitest 9 failed \| 6 passed (15) |
| TM-SidePaneSlot.tsx:64-ternary1@verify6 | regression | - | red | 1.1s | vitest 4 failed \| 11 passed (15) |
| TM-SidePaneSlot.tsx:64-ternary2@verify6 | regression | - | red | 1.0s | vitest 7 failed \| 8 passed (15) |
| TM-SidePaneSlot.tsx:71-ternary1@verify6 | regression | - | red | 1.1s | vitest 5 failed \| 10 passed (15) |
| TM-SidePaneSlot.tsx:71-ternary2@verify6 | regression | - | red | 1.0s | vitest 9 failed \| 6 passed (15) |
| TM-SidePaneSlot.tsx:71-ternary3@verify6 | regression | - | red | 1.0s | vitest 2 failed \| 13 passed (15) |
| TM-SidePaneSlot.tsx:71-ternary4@verify6 | regression | - | red | 1.0s | vitest 2 failed \| 13 passed (15) |
| TM-SidePaneSlot.tsx:79-ternary1@verify6 | regression | - | red | 0.9s | vitest 9 failed \| 6 passed (15) |
| TM-SidePaneSlot.tsx:79-ternary2@verify6 | regression | - | red | 1.0s | vitest 12 failed \| 3 passed (15) |
| TM-SidePaneSlot.tsx:85-ternary1@verify6 | regression | - | red | 0.9s | vitest 2 failed \| 13 passed (15) |
| TM-SidePaneSlot.tsx:85-ternary2@verify6 | regression | - | red | 0.9s | vitest 4 failed \| 11 passed (15) |
| TM-SidePaneSlot.tsx:85-and3@verify6 | regression | - | red | 0.9s | vitest 1 failed \| 14 passed (15) |
| TM-SidePaneSlot.tsx:85-and4@verify6 | regression | - | red | 0.9s | vitest 1 failed \| 14 passed (15) |
| TM-SidePaneSlot.tsx:91-ternary1@verify6 | regression | - | red | 1.1s | vitest 7 failed \| 8 passed (15) |
| TM-SidePaneSlot.tsx:91-ternary2@verify6 | regression | - | red | 0.9s | vitest 5 failed \| 10 passed (15) |
