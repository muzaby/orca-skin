# gate 0333 · verify3 — **PASS**

| 항목 | 값 |
|---|---|
| 종류 | verify |
| head · 이번 라운드 기준 | `150011b5` · `99048270` |
| 경과 / 예산 | 583s / 600s |
| 보호 시험 | 1/1 동일 |
| pair | 4/4 통과 |
| 변이 | 97개 — red 96 · green 1 · SKIP 0 |
| 전체 CI | 이 게이트 밖 — GitHub Actions(ci.yml) 결과로 확인한다 |

## 찾은 것

없음

## pair

| pair | level | 결과 | 시간 | 요약 |
|---|---|---|---|---|
| MD1-UT1 | UT | pass | 10.5s | vitest 110 passed (110) |
| AR1-IT1 | IT | pass | 4.6s | vitest 6 passed (6) |
| SD1-ST1 | ST | pass | 6.3s | vitest 20 passed (20) |
| R1-AT1-claude | AT | pass | 55.9s | vitest 8 passed (8) |

## 변이

| ID | 출처 | 자리 | 결과 | 시간 | 요약 |
|---|---|---|---|---|---|
| V4 | registered | - | red | 3.8s | vitest 2 failed \| 10 passed (12) |
| A1-swap-kind | registered | - | red | 3.6s | vitest 2 failed \| 10 passed (12) |
| A2-swap-kind | registered | - | red | 3.5s | vitest 2 failed \| 10 passed (12) |
| TM-extension-control.ts:19-ternary1 | term | K1 | red | 3.8s | vitest 1 failed \| 1 passed (2) |
| TM-extension-control.ts:19-ternary2 | term | K1 | red | 4.2s | vitest 1 failed \| 1 passed (2) |
| TM-settings-store.ts:72-nullish1 | term | P1 | red | 4.4s | vitest 2 failed \| 23 passed (25) |
| TM-settings-store.ts:72-nullish2 | term | P1 | red | 4.2s | vitest 2 failed \| 23 passed (25) |
| TM-settings-store.ts:73-nullish1 | term | P1 | red | 3.8s | vitest 1 failed \| 24 passed (25) |
| TM-settings-store.ts:73-nullish2 | term | P1 | red | 3.8s | vitest 2 failed \| 23 passed (25) |
| TM-settings-store.ts:75-spread1 | term | P1 | red | 3.8s | vitest 1 failed \| 24 passed (25) |
| TM-settings-store.ts:76-candidate1 | term | P1 | red | 4.2s | vitest 2 failed \| 23 passed (25) |
| TM-settings-store.ts:77-candidate1 | term | P1 | red | 3.9s | vitest 1 failed \| 24 passed (25) |
| TM-settings-store.ts:76-spread2 | term | P1 | red | 4.1s | vitest 2 failed \| 23 passed (25) |
| TM-settings-store.ts:76-candidate3 | term | P1 | red | 4.1s | vitest 2 failed \| 23 passed (25) |
| TM-settings-store.ts:76-spread4 | term | P1 | red | 3.9s | vitest 2 failed \| 23 passed (25) |
| TM-settings-store.ts:76-candidate5 | term | P1 | red | 3.8s | vitest 2 failed \| 23 passed (25) |
| TM-settings-store.ts:80-spread1 | term | P1 | red | 3.8s | vitest 1 failed \| 24 passed (25) |
| TM-settings-store.ts:115-if1 | term | P2 | red | 3.8s | vitest 2 failed \| 23 passed (25) |
| TM-settings-store.ts:115-and2 | term | P2 | red | 3.8s | vitest 2 failed \| 23 passed (25) |
| TM-settings-store.ts:115-and3 | term | P2 | red | 3.8s | vitest 1 failed \| 24 passed (25) |
| TM-settings-store.ts:118-if1 | term | P2 | red | 4.0s | vitest 1 failed \| 24 passed (25) |
| TM-settings-store.ts:119-if1 | term | P2 | red | 3.9s | vitest 2 failed \| 23 passed (25) |
| TM-settings-store.ts:123-if1 | term | P2 | red | 3.8s | vitest 1 failed \| 24 passed (25) |
| TM-settings-store.ts:124-nullish1 | term | P2 | red | 3.8s | vitest 1 failed \| 24 passed (25) |
| TM-settings-store.ts:124-nullish2 | term | P2 | red | 3.8s | vitest 1 failed \| 24 passed (25) |
| TM-store.ts:241-ternary1 | term | P3a | red | 4.2s | vitest 1 failed \| 8 passed (9) |
| TM-store.ts:241-ternary2 | term | P3a | red | 3.9s | vitest 1 failed \| 8 passed (9) |
| TM-extension-catalog.ts:26-ternary1 | term | C1 | red | 4.1s | vitest 1 failed \| 4 passed (5) |
| TM-extension-catalog.ts:26-ternary2 | term | C1 | red | 3.9s | vitest 1 failed \| 4 passed (5) |
| TM-extension-catalog.ts:29-ternary1 | term | C1 | red | 4.1s | vitest 1 failed \| 4 passed (5) |
| TM-extension-catalog.ts:29-ternary2 | term | C1 | red | 3.9s | vitest 2 failed \| 3 passed (5) |
| TM-extension-catalog.ts:29-nullish3 | term | C1 | red | 3.9s | vitest 1 failed \| 4 passed (5) |
| TM-extension-catalog.ts:29-nullish4 | term | C1 | red | 3.9s | vitest 1 failed \| 4 passed (5) |
| TM-extension-catalog.ts:29-nullish5 | term | C1 | red | 4.9s | vitest 1 failed \| 4 passed (5) |
| TM-extension-catalog.ts:98-and1 | term | C2 | red | 4.7s | vitest 1 failed \| 4 passed (5) |
| TM-extension-catalog.ts:99-and1 | term | C2 | red | 4.6s | vitest 1 failed \| 4 passed (5) |
| TM-extension-catalog.ts:100-and1 | term | C2 | red | 3.9s | vitest 1 failed \| 4 passed (5) |
| TM-extension-catalog.ts:101-and1 | term | C2 | red | 3.9s | vitest 1 failed \| 4 passed (5) |
| TM-data-ops.ts:185-if1 | term | C4 | red | 4.2s | vitest 1 failed (1) |
| TM-data-ops.ts:185-and2 | term | C4 | red | 5.6s | vitest 1 failed (1) |
| TM-data-ops.ts:186-and1 | term | C4 | red | 5.6s | vitest 1 failed (1) |
| TM-data-ops.ts:187-and1 | term | C4 | red | 4.3s | vitest 1 failed (1) |
| TM-data-ops.ts:189-and1 | term | C4 | red | 5.1s | vitest 1 failed (1) |
| TM-data-ops.ts:189-and2 | term | C4 | red | 4.5s | vitest 1 failed (1) |
| TM-managed-mcp.ts:51-nullish1 | term | C5a | red | 5.8s | vitest 1 failed \| 1 passed (2) |
| TM-managed-mcp.ts:51-nullish2 | term | C5a | red | 5.5s | vitest 1 failed \| 1 passed (2) |
| TM-managed-mcp.ts:66-and1 | term | C5a | red | 6.6s | vitest 1 failed \| 1 passed (2) |
| TM-managed-mcp.ts:66-and2 | term | C5a | red | 6.3s | vitest 1 failed \| 1 passed (2) |
| TM-managed-mcp.ts:68-ternary1 | term | C5a | red | 6.0s | vitest 1 failed \| 1 passed (2) |
| TM-managed-mcp.ts:68-ternary2 | term | C5a | red | 5.6s | vitest 1 failed \| 1 passed (2) |
| TM-managed-mcp.ts:68-ternary3 | term | C5a | red | 5.6s | vitest 1 failed \| 1 passed (2) |
| TM-managed-mcp.ts:68-ternary4 | term | C5a | red | 5.6s | vitest 1 failed \| 1 passed (2) |
| TM-managed-mcp.ts:71-spread1 | term | C5a | red | 5.6s | vitest 1 failed \| 1 passed (2) |
| TM-managed-mcp.ts:82-spread1 | term | C5b | red | 5.9s | vitest 1 failed \| 1 passed (2) |
| TM-managed-mcp.ts:82-nullish2 | term | C5b | red | 6.1s | vitest 1 failed \| 1 passed (2) |
| TM-managed-mcp.ts:82-nullish3 | term | C5b | red | 6.3s | vitest 1 failed \| 1 passed (2) |
| TM-input-resources.ts:36-nullish1 | term | A1 | red | 3.5s | vitest 2 failed \| 10 passed (12) |
| TM-input-resources.ts:36-nullish2 | term | A1 | red | 3.7s | vitest 2 failed \| 10 passed (12) |
| TM-input-resources.ts:38-if1 | term | A1 | red | 3.6s | vitest 2 failed \| 10 passed (12) |
| TM-input-resources.ts:39-if1 | term | A1 | red | 3.5s | vitest 1 failed \| 11 passed (12) |
| TM-input-resources.ts:48-nullish1 | term | A2 | red | 3.8s | vitest 2 failed \| 10 passed (12) |
| TM-input-resources.ts:48-nullish2 | term | A2 | red | 3.5s | vitest 1 failed \| 11 passed (12) |
| TM-input-resources.ts:48-nullish3 | term | A2 | red | 3.5s | vitest 2 failed \| 10 passed (12) |
| TM-input-resources.ts:50-if1 | term | A2 | red | 3.6s | vitest 1 failed \| 11 passed (12) |
| TM-input-resources.ts:51-nullish1 | term | A2 | red | 3.9s | vitest 1 failed \| 11 passed (12) |
| TM-input-resources.ts:51-nullish2 | term | A2 | red | 3.5s | vitest 1 failed \| 11 passed (12) |
| TM-input-resources.ts:51-nullish3 | term | A2 | red | 3.5s | vitest 1 failed \| 11 passed (12) |
| TM-input-resources.ts:51-nullish4 | term | A2 | green (동치) | 3.5s | vitest 12 passed (12) |
| TM-input-resources.ts:53-if1 | term | A2 | red | 3.5s | vitest 2 failed \| 10 passed (12) |
| TM-input-resources.ts:53-and2 | term | A2 | red | 3.4s | vitest 1 failed \| 11 passed (12) |
| TM-input-resources.ts:53-and3 | term | A2 | red | 3.5s | vitest 1 failed \| 11 passed (12) |
| TM-input-resources.ts:57-ternary1 | term | A2 | red | 3.5s | vitest 1 failed \| 11 passed (12) |
| TM-input-resources.ts:57-ternary2 | term | A2 | red | 3.5s | vitest 1 failed \| 11 passed (12) |
| TM-input-resources.ts:64-if1 | term | A3 | red | 3.4s | vitest 1 failed \| 11 passed (12) |
| TM-input-resources.ts:64-or2 | term | A3 | red | 3.4s | vitest 1 failed \| 11 passed (12) |
| TM-input-resources.ts:64-or3 | term | A3 | red | 3.6s | vitest 1 failed \| 11 passed (12) |
| TM-input-resources.ts:65-nullish1 | term | A3 | red | 3.5s | vitest 1 failed \| 11 passed (12) |
| TM-input-resources.ts:65-nullish2 | term | A3 | red | 3.5s | vitest 1 failed \| 11 passed (12) |
| TM-input-resources.ts:72-if1 | term | A3 | red | 3.5s | vitest 1 failed \| 11 passed (12) |
| TM-input-resources.ts:72-and2 | term | A3 | red | 3.5s | vitest 2 failed \| 10 passed (12) |
| TM-input-resources.ts:72-and3 | term | A3 | red | 3.5s | vitest 1 failed \| 11 passed (12) |
| TM-input-resources.ts:73-if1 | term | A3 | red | 3.5s | vitest 1 failed \| 11 passed (12) |
| TM-input-resources.ts:77-ternary1 | term | A3 | red | 3.5s | vitest 1 failed \| 11 passed (12) |
| TM-input-resources.ts:77-ternary2 | term | A3 | red | 3.5s | vitest 1 failed \| 11 passed (12) |
| TM-input-resources.ts:79-ternary1 | term | A3 | red | 3.4s | vitest 1 failed \| 11 passed (12) |
| TM-input-resources.ts:79-ternary2 | term | A3 | red | 3.5s | vitest 1 failed \| 11 passed (12) |
| TM-input-resources.ts:82-or1 | term | A3 | red | 3.5s | vitest 1 failed \| 11 passed (12) |
| TM-input-resources.ts:82-or2 | term | A3 | red | 3.4s | vitest 1 failed \| 11 passed (12) |
| TM-input-resources.ts:88-and1 | term | A4 | red | 3.5s | vitest 1 failed \| 11 passed (12) |
| TM-input-resources.ts:88-and2 | term | A4 | red | 3.5s | vitest 1 failed \| 11 passed (12) |
| TM-input-resources.ts:88-spread3 | term | A4 | red | 3.5s | vitest 1 failed \| 11 passed (12) |
| TM-input-resources.ts:88-candidate4 | term | A4 | red | 3.4s | vitest 1 failed \| 11 passed (12) |
| TM-input-resources.ts:92-spread1 | term | A4 | red | 3.6s | vitest 1 failed \| 11 passed (12) |
| TM-configured-resources.ts:85-spread1 | term | A5b | red | 4.7s | vitest 2 failed \| 26 passed (28) |
| TM-configured-resources.ts:86-spread1 | term | A5b | red | 5.0s | vitest 1 failed \| 27 passed (28) |
| TM-adapter.ts:578-nullish1 | term | A7 | red | 50.5s | vitest 11 failed \| 9 passed (20) |
| TM-adapter.ts:578-nullish2 | term | A7 | red | 5.7s | vitest 2 failed \| 18 passed (20) |
