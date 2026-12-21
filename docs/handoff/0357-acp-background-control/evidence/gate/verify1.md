# gate 0357 · verify1 — **PASS**

| 항목 | 값 |
|---|---|
| 종류 | verify |
| head · 이번 라운드 기준 | `c6729be0` · `38b53145` |
| 경과 / 예산 | 81s / 600s |
| 보호 시험 | 6/6 동일 |
| pair | 8/8 통과 |
| 변이 | 71개 — red 71 · green 0 · SKIP 0 |
| 전체 CI | 이 게이트 밖 — GitHub Actions(ci.yml) 결과로 확인한다 |

## 찾은 것

없음

## pair

| pair | level | 결과 | 시간 | 요약 |
|---|---|---|---|---|
| VP-08 | UT | pass | 0.8s | vitest 15 passed (15) |
| VP-05 | IT | pass | 1.8s | vitest 5 passed (5) |
| VP-06 | IT | pass | 1.6s | vitest 20 passed (20) |
| VP-04 | ST | pass | 1.0s | vitest 41 passed (41) |
| VP-01 | AT | pass | 1.8s | vitest 1 passed (1) |
| VP-02 | AT | pass | 0.7s | vitest 3 passed (3) |
| VP-03 | AT | pass | 5.0s | vitest 8 passed | 4 skipped (12) |
| VP-07 | AT | pass | 1.3s | vitest 84 passed (84) |

## 변이

| ID | 출처 | 자리 | 결과 | 시간 | 요약 |
|---|---|---|---|---|---|
| M1 | registered | - | red | 0.7s | vitest 1 failed (4) |
| M2 | registered | - | red | 1.1s | vitest 1 failed \| 2 passed (7) |
| M3 | registered | - | red | 0.7s | vitest 1 failed \| 2 passed (8) |
| TM-acp-session-state.ts:70-if1 | term | C1 | red | 0.8s | vitest 1 failed (8) |
| TM-acp-session-state.ts:71-if1 | term | C1 | red | 0.8s | vitest 1 failed (8) |
| TM-acp-session-state.ts:79-if1 | term | C2 | red | 0.8s | vitest 1 failed \| 1 passed (8) |
| TM-acp-session-state.ts:81-if1 | term | C2 | red | 0.8s | vitest 1 failed \| 1 passed (8) |
| TM-acp-session-state.ts:81-or2 | term | C2 | red | 0.7s | vitest 1 failed \| 1 passed (8) |
| TM-acp-session-state.ts:82-or1 | term | C2 | red | 0.7s | vitest 1 failed \| 1 passed (8) |
| TM-acp-session-state.ts:83-or1 | term | C2 | red | 0.7s | vitest 1 failed \| 1 passed (8) |
| TM-acp-session-state.ts:89-if1 | term | C3 | red | 0.7s | vitest 1 failed \| 2 passed (8) |
| TM-acp-session-state.ts:93-if1 | term | C3 | red | 0.7s | vitest 1 failed \| 2 passed (8) |
| TM-acp-session-state.ts:94-if1 | term | C3 | red | 0.7s | vitest 1 failed \| 2 passed (8) |
| TM-acp-session-state.ts:101-if1 | term | C4 | red | 0.7s | vitest 1 failed (8) |
| TM-acp-session-state.ts:101-and2 | term | C4 | red | 0.8s | vitest 1 failed (8) |
| TM-acp-session-state.ts:101-and3 | term | C4 | red | 0.7s | vitest 1 failed (8) |
| TM-acp-session-state.ts:105-if1 | term | C4 | red | 0.8s | vitest 1 failed \| 1 passed (8) |
| TM-acp-session-state.ts:105-and2 | term | C4 | red | 0.7s | vitest 1 failed (8) |
| TM-acp-session-state.ts:105-and3 | term | C4 | red | 0.7s | vitest 1 failed \| 1 passed (8) |
| TM-acp-session-state.ts:108-if1 | term | C4 | red | 0.8s | vitest 1 failed \| 2 passed (8) |
| TM-acp-session-state.ts:108-and2 | term | C4 | red | 0.7s | vitest 1 failed \| 2 passed (8) |
| TM-acp-session-state.ts:108-and3 | term | C4 | red | 0.7s | vitest 1 failed \| 2 passed (8) |
| TM-acp-session-state.ts:108-and4 | term | C4 | red | 0.7s | vitest 1 failed \| 2 passed (8) |
| TM-session-runtime.ts:1499-ternary1 | term | C5 | red | 0.7s | vitest 1 failed \| 3 passed (4) |
| TM-session-runtime.ts:1499-ternary2 | term | C5 | red | 0.7s | vitest 1 failed (4) |
| TM-session-runtime.ts:1500-if1 | term | C5 | red | 0.7s | vitest 1 failed (4) |
| TM-session-runtime.ts:1500-if2 | term | C5 | red | 0.7s | vitest 1 failed \| 3 passed (4) |
| TM-session-runtime.ts:1504-ternary1 | term | C5 | red | 0.7s | vitest 1 failed (4) |
| TM-session-runtime.ts:1504-ternary2 | term | C5 | red | 0.7s | vitest 1 failed (4) |
| TM-session-runtime.ts:1506-ternary1 | term | C5 | red | 0.7s | vitest 1 failed (4) |
| TM-session-runtime.ts:1506-ternary2 | term | C5 | red | 0.7s | vitest 1 failed (4) |
| TM-session-runtime.ts:1508-and1 | term | C5 | red | 0.7s | vitest 1 failed \| 1 passed (4) |
| TM-session-runtime.ts:1508-and2 | term | C5 | red | 0.7s | vitest 1 failed (4) |
| TM-session-runtime.ts:1509-if1 | term | C5 | red | 0.7s | vitest 1 failed \| 1 passed (4) |
| TM-session-runtime.ts:1519-if1 | term | C6 | red | 0.7s | vitest 1 failed \| 2 passed (4) |
| TM-session-runtime.ts:1520-ternary1 | term | C6 | red | 0.7s | vitest 1 failed \| 3 passed (4) |
| TM-session-runtime.ts:1520-ternary2 | term | C6 | red | 0.7s | vitest 1 failed \| 2 passed (4) |
| TM-session-runtime.ts:1521-if1 | term | C6 | red | 0.7s | vitest 1 failed \| 3 passed (4) |
| TM-session-runtime.ts:1523-if1 | term | C6 | red | 0.7s | vitest 1 failed \| 2 passed (4) |
| TM-acp-content.ts:247-if1 | term | C7 | red | 1.0s | vitest 1 failed (7) |
| TM-acp-content.ts:248-if1 | term | C7 | red | 1.1s | vitest 1 failed \| 2 passed (7) |
| TM-acp-content.ts:250-ternary1 | term | C7 | red | 1.0s | vitest 1 failed \| 2 passed (7) |
| TM-acp-content.ts:250-ternary2 | term | C7 | red | 1.0s | vitest 1 failed \| 2 passed (7) |
| TM-acp-content.ts:250-and3 | term | C7 | red | 1.0s | vitest 1 failed \| 2 passed (7) |
| TM-acp-content.ts:250-and4 | term | C7 | red | 1.0s | vitest 1 failed \| 2 passed (7) |
| TM-acp-content.ts:252-if1 | term | C7 | red | 0.9s | vitest 1 failed \| 2 passed (7) |
| TM-acp-content.ts:254-if1 | term | C7 | red | 1.0s | vitest 1 failed \| 2 passed (7) |
| TM-acp-content.ts:255-ternary1 | term | C7 | red | 1.0s | vitest 1 failed \| 2 passed (7) |
| TM-acp-content.ts:255-ternary2 | term | C7 | red | 1.0s | vitest 1 failed \| 2 passed (7) |
| TM-acp-content.ts:259-if1 | term | C7 | red | 1.0s | vitest 1 failed \| 2 passed (7) |
| TM-acp-content.ts:259-or2 | term | C7 | red | 0.9s | vitest 1 failed \| 2 passed (7) |
| TM-acp-content.ts:259-or3 | term | C7 | red | 0.9s | vitest 1 failed \| 2 passed (7) |
| TM-acp-content.ts:262-ternary1 | term | C7 | red | 1.0s | vitest 1 failed \| 2 passed (7) |
| TM-acp-content.ts:262-ternary2 | term | C7 | red | 1.0s | vitest 1 failed \| 2 passed (7) |
| TM-acp-content.ts:262-or3 | term | C7 | red | 1.0s | vitest 1 failed \| 2 passed (7) |
| TM-acp-content.ts:262-or4 | term | C7 | red | 1.0s | vitest 1 failed \| 2 passed (7) |
| TM-acp-content.ts:136-ternary1 | term | C8 | red | 1.1s | vitest 1 failed (8) |
| TM-acp-content.ts:136-ternary2 | term | C8 | red | 1.1s | vitest 1 failed \| 1 passed (8) |
| TM-acp-content.ts:137-ternary1 | term | C8 | red | 1.1s | vitest 1 failed (8) |
| TM-acp-content.ts:137-ternary2 | term | C8 | red | 1.0s | vitest 1 failed \| 1 passed (8) |
| TM-acp-content.ts:488-if1 | term | C9 | red | 1.0s | vitest 1 failed \| 2 passed (7) |
| TM-acp-content.ts:491-if1 | term | C9 | red | 1.1s | vitest 1 failed \| 2 passed (7) |
| TM-acp-content.ts:498-spread1 | term | C9 | red | 1.1s | vitest 1 failed \| 1 passed (7) |
| TM-acp-content.ts:498-ternary2 | term | C9 | red | 1.0s | vitest 1 failed \| 1 passed (7) |
| TM-acp-content.ts:498-ternary3 | term | C9 | red | 0.9s | vitest 1 failed \| 1 passed (7) |
| TM-adapter.ts:1386-if1 | term | C10 | red | 0.9s | vitest 1 failed \| 2 passed (4) |
| TM-adapter.ts:1388-if1 | term | C10 | red | 0.9s | vitest 1 failed \| 2 passed (4) |
| TM-adapter.ts:1389-if1 | term | C10 | red | 0.9s | vitest 1 failed \| 2 passed (4) |
| TM-adapter.ts:1401-if1 | term | C11 | red | 0.9s | vitest 1 failed (4) |
| TM-adapter.ts:1407-if1 | term | C11 | red | 0.9s | vitest 1 failed \| 1 passed (4) |
| TM-adapter.ts:1413-if1 | term | C11 | red | 1.0s | vitest 1 failed \| 3 passed (4) |
