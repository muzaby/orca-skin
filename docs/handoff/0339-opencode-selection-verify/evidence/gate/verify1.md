# gate 0339 · verify1 — **PASS**

| 항목 | 값 |
|---|---|
| 종류 | verify |
| head · 이번 라운드 기준 | `85926179` · `99048270` |
| 경과 / 예산 | 240s / 600s |
| 보호 시험 | 1/1 동일 |
| pair | 2/2 통과 |
| 변이 | 37개 — red 37 · green 0 · SKIP 0 |
| 전체 CI | 이 게이트 밖 — GitHub Actions(ci.yml) 결과로 확인한다 |

## 찾은 것

없음

## pair

| pair | level | 결과 | 시간 | 요약 |
|---|---|---|---|---|
| MD1-UT1 | UT | pass | 6.5s | vitest 21 passed (21) |
| R1-AT1-opencode | AT | pass | 53.5s | vitest 1 passed (1) |

## 변이

| ID | 출처 | 자리 | 결과 | 시간 | 요약 |
|---|---|---|---|---|---|
| O1-swap-kind | registered | - | red | 3.7s | vitest 2 failed \| 6 passed (8) |
| TM-managed-connections.ts:66-nullish1 | term | O1 | red | 3.7s | vitest 2 failed \| 6 passed (8) |
| TM-managed-connections.ts:66-nullish2 | term | O1 | red | 3.7s | vitest 1 failed \| 7 passed (8) |
| TM-managed-connections.ts:68-spread1 | term | O1 | red | 3.7s | vitest 3 failed \| 5 passed (8) |
| TM-managed-connections.ts:71-ternary1 | term | O1 | red | 3.7s | vitest 2 failed \| 6 passed (8) |
| TM-managed-connections.ts:71-ternary2 | term | O1 | red | 3.7s | vitest 1 failed \| 7 passed (8) |
| TM-managed-connections.ts:72-and1 | term | O1 | red | 3.8s | vitest 1 failed \| 7 passed (8) |
| TM-managed-connections.ts:73-and1 | term | O1 | red | 3.6s | vitest 1 failed \| 7 passed (8) |
| TM-managed-connections.ts:74-and1 | term | O1 | red | 3.8s | vitest 1 failed \| 7 passed (8) |
| TM-managed-connections.ts:73-nullish2 | term | O1 | red | 3.7s | vitest 1 failed \| 7 passed (8) |
| TM-managed-connections.ts:73-nullish3 | term | O1 | red | 3.7s | vitest 2 failed \| 6 passed (8) |
| TM-managed-connections.ts:74-nullish2 | term | O1 | red | 3.7s | vitest 1 failed \| 7 passed (8) |
| TM-managed-connections.ts:74-nullish3 | term | O1 | red | 3.7s | vitest 1 failed \| 7 passed (8) |
| TM-managed-connections.ts:75-and1 | term | O1 | red | 3.7s | vitest 2 failed \| 6 passed (8) |
| TM-managed-connections.ts:76-and1 | term | O1 | red | 3.7s | vitest 1 failed \| 7 passed (8) |
| TM-managed-connections.ts:77-and1 | term | O1 | red | 3.7s | vitest 2 failed \| 6 passed (8) |
| TM-managed-connections.ts:77-spread2 | term | O1 | red | 3.7s | vitest 3 failed \| 5 passed (8) |
| TM-managed-connections.ts:78-and1 | term | O1 | red | 3.7s | vitest 2 failed \| 6 passed (8) |
| TM-managed-connections.ts:78-and2 | term | O1 | red | 3.7s | vitest 2 failed \| 6 passed (8) |
| TM-managed-connections.ts:80-and1 | term | O1 | red | 3.7s | vitest 3 failed \| 5 passed (8) |
| TM-managed-connections.ts:80-and2 | term | O1 | red | 3.6s | vitest 1 failed \| 7 passed (8) |
| TM-managed-connections.ts:88-and1 | term | O2 | red | 3.7s | vitest 1 failed \| 7 passed (8) |
| TM-managed-connections.ts:89-and1 | term | O2 | red | 3.7s | vitest 1 failed \| 7 passed (8) |
| TM-mcp-control.ts:309-or1 | term | O3a | red | 6.2s | vitest 3 failed \| 7 passed (10) |
| TM-mcp-control.ts:309-or2 | term | O3a | red | 6.3s | vitest 1 failed \| 9 passed (10) |
| TM-mcp-control.ts:324-spread1 | term | O3b | red | 3.7s | vitest 3 failed (3) |
| TM-mcp-control.ts:327-spread1 | term | O3b | red | 3.7s | vitest 1 failed \| 2 passed (3) |
| TM-mcp-control.ts:325-nullish1 | term | O3b | red | 3.7s | vitest 3 failed (3) |
| TM-mcp-control.ts:325-nullish2 | term | O3b | red | 3.7s | vitest 1 failed \| 2 passed (3) |
| TM-mcp-control.ts:355-if1 | term | O4 | red | 6.1s | vitest 1 failed \| 9 passed (10) |
| TM-mcp-control.ts:360-spread1 | term | O4 | red | 6.2s | vitest 1 failed \| 9 passed (10) |
| TM-mcp-control.ts:363-spread1 | term | O4 | red | 6.2s | vitest 1 failed \| 9 passed (10) |
| TM-mcp-control.ts:360-ternary2 | term | O4 | red | 6.3s | vitest 1 failed \| 9 passed (10) |
| TM-mcp-control.ts:360-ternary3 | term | O4 | red | 6.2s | vitest 1 failed \| 9 passed (10) |
| TM-mcp-control.ts:363-ternary2 | term | O4 | red | 6.2s | vitest 1 failed \| 9 passed (10) |
| TM-mcp-control.ts:363-ternary3 | term | O4 | red | 6.4s | vitest 1 failed \| 9 passed (10) |
| TM-mcp-control.ts:368-candidate1 | term | O4 | red | 6.1s | vitest 1 failed \| 9 passed (10) |
