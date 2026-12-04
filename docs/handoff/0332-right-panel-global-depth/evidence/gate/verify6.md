# gate 0332 · verify6 — **PASS**

| 항목 | 값 |
|---|---|
| 종류 | verify |
| head · 이번 라운드 기준 | `139defa8` · `18d4c460` |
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
| UT-rightpanel | UT | pass | 4.1s | vitest 314 passed (314) |
| UT-right-panel-judge | UT | pass | 0.1s | node --test fail 0 |
| IT-rightpanel | IT | pass | 2.2s | vitest 75 passed (75) |
| ST-panel-lifecycle | ST | pass | 2.9s | vitest 10 passed (10) |
| AT-rightpanel | AT | pass | 13.7s | vitest 581 passed (581) |

## 변이

| ID | 출처 | 자리 | 결과 | 시간 | 요약 |
|---|---|---|---|---|---|
| D14-viewer | registered | - | red | 2.5s | vitest 1 failed \| 7 passed (8) |
| G-EP5-retain | registered | - | red | 2.5s | vitest 8 failed (8) |
| G-EP5-active | registered | - | red | 2.7s | vitest 1 failed \| 6 passed (7) |
| D004-covered | registered | - | red | 2.6s | vitest 1 failed \| 7 passed (8) |
| TM-useSidePaneOpenTransition.ts:17-or1 | term | K1 | red | 0.8s | vitest 1 failed \| 6 passed (7) |
| TM-useSidePaneOpenTransition.ts:17-or2 | term | K1 | red | 0.9s | vitest 1 failed \| 6 passed (7) |
| TM-useSidePaneOpenTransition.ts:17-or3 | term | K1 | red | 0.9s | vitest 1 failed \| 6 passed (7) |
| TM-useSidePaneOpenTransition.ts:18-ternary1 | term | K1 | red | 0.8s | vitest 4 failed \| 3 passed (7) |
| TM-useSidePaneOpenTransition.ts:18-ternary2 | term | K1 | red | 0.8s | vitest 1 failed \| 6 passed (7) |
| TM-useSidePaneOpenTransition.ts:29-spread1 | term | K1 | red | 0.7s | vitest 5 failed \| 2 passed (7) |
| TM-useSidePaneOpenTransition.ts:29-candidate2 | term | K1 | red | 0.8s | vitest 5 failed \| 2 passed (7) |
| TM-useSidePaneOpenTransition.ts:29-candidate3 | term | K1 | red | 0.8s | vitest 2 failed \| 5 passed (7) |
| TM-useSidePaneOpenTransition.ts:35-ternary1 | term | K1 | red | 0.8s | vitest 4 failed \| 3 passed (7) |
| TM-useSidePaneOpenTransition.ts:35-ternary2 | term | K1 | red | 0.8s | vitest 1 failed \| 6 passed (7) |
| TM-RightPanelFrame.tsx:213-and1 | term | K2d | red | 2.9s | vitest 3 failed \| 12 passed (15) |
| TM-RightPanelFrame.tsx:213-and2 | term | K2d | red | 2.6s | vitest 10 failed \| 5 passed (15) |
| TM-RightPanelFrame.tsx:259-and1 | term | K2e | red | 2.9s | vitest 6 failed \| 9 passed (15) |
| TM-RightPanelFrame.tsx:259-and2 | term | K2e | red | 3.1s | vitest 3 failed \| 12 passed (15) |
| TM-RightPanelFrame.tsx:261-ternary1 | term | K2e | red | 3.0s | vitest 3 failed \| 12 passed (15) |
| TM-RightPanelFrame.tsx:261-ternary2 | term | K2e | red | 2.9s | vitest 9 failed \| 6 passed (15) |
| TM-SidePaneSlot.tsx:53-if1 | term | K3b | red | 1.1s | vitest 9 failed \| 6 passed (15) |
| TM-SidePaneSlot.tsx:64-ternary1 | term | K3c | red | 1.0s | vitest 4 failed \| 11 passed (15) |
| TM-SidePaneSlot.tsx:64-ternary2 | term | K3c | red | 1.0s | vitest 7 failed \| 8 passed (15) |
| TM-SidePaneSlot.tsx:71-ternary1 | term | K3c | red | 1.0s | vitest 5 failed \| 10 passed (15) |
| TM-SidePaneSlot.tsx:71-ternary2 | term | K3c | red | 1.0s | vitest 9 failed \| 6 passed (15) |
| TM-SidePaneSlot.tsx:71-ternary3 | term | K3c | red | 0.9s | vitest 2 failed \| 13 passed (15) |
| TM-SidePaneSlot.tsx:71-ternary4 | term | K3c | red | 1.0s | vitest 2 failed \| 13 passed (15) |
| TM-SidePaneSlot.tsx:79-ternary1 | term | K3c | red | 1.0s | vitest 9 failed \| 6 passed (15) |
| TM-SidePaneSlot.tsx:79-ternary2 | term | K3c | red | 1.0s | vitest 12 failed \| 3 passed (15) |
| TM-SidePaneSlot.tsx:85-ternary1 | term | K3c | red | 1.0s | vitest 2 failed \| 13 passed (15) |
| TM-SidePaneSlot.tsx:85-ternary2 | term | K3c | red | 1.0s | vitest 4 failed \| 11 passed (15) |
| TM-SidePaneSlot.tsx:85-and3 | term | K3c | red | 0.9s | vitest 1 failed \| 14 passed (15) |
| TM-SidePaneSlot.tsx:85-and4 | term | K3c | red | 1.0s | vitest 1 failed \| 14 passed (15) |
| TM-SidePaneSlot.tsx:91-ternary1 | term | K3c | red | 1.1s | vitest 7 failed \| 8 passed (15) |
| TM-SidePaneSlot.tsx:91-ternary2 | term | K3c | red | 0.8s | vitest 5 failed \| 10 passed (15) |
