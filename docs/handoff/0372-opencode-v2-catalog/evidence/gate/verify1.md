# gate 0372 · verify1 — **PASS**

| 항목 | 값 |
|---|---|
| 종류 | verify |
| head · 이번 라운드 기준 | `47b334e4` · `26bacca0` |
| 경과 / 예산 | 246s / 600s |
| 보호 시험 | 24/24 동일 |
| pair | 10/10 통과 |
| 변이 | 149개 — red 149 · green 0 · SKIP 0 |
| 전체 CI | 이 게이트 밖 — GitHub Actions(ci.yml) 결과로 확인한다 |

## 찾은 것

없음

## pair

| pair | level | 결과 | 시간 | 요약 |
|---|---|---|---|---|
| VP-06 | UT | pass | 1.8s | vitest 49 passed (49) |
| VP-07 | UT | pass | 0.8s | vitest 32 passed (32) |
| VP-08 | UT | pass | 0.8s | vitest 62 passed (62) |
| VP-09 | UT | pass | 4.8s | vitest 97 passed (97) |
| VP-03 | IT | pass | 2.8s | vitest 2 passed (2) |
| VP-05 | IT | pass | 6.4s | node --test fail 0 |
| VP-04 | IT | pass | 19.7s | vitest 8 passed (8) |
| VP-02 | ST | pass | 1.0s | vitest 15 passed (15) |
| VP-10 | ST | pass | 10.7s | vitest 171 passed | 1 skipped (172) |
| VP-01 | AT | pass | 37.8s | vitest 32 passed (32) |

## 변이

| ID | 출처 | 자리 | 결과 | 시간 | 요약 |
|---|---|---|---|---|---|
| M1 | registered | - | red | 0.7s | vitest 1 failed \| 8 passed (25) |
| M2 | registered | - | red | 0.7s | vitest 1 failed \| 5 passed (17) |
| M3 | registered | - | red | 0.9s | vitest 1 failed \| 5 skipped (7) |
| M4 | registered | - | red | 0.8s | vitest 1 failed \| 1 passed \| 3 skipped (7) |
| M5 | registered | - | red | 0.7s | vitest 1 failed \| 7 skipped (11) |
| M6 | registered | - | red | 0.8s | vitest 1 failed \| 1 passed \| 11 skipped (15) |
| M7 | registered | - | red | 0.9s | vitest 1 failed \| 8 passed (15) |
| M8 | registered | - | red | 0.8s | vitest 1 failed \| 11 skipped (15) |
| M9 | registered | - | red | 0.8s | vitest 1 failed \| 1 passed \| 11 skipped (15) |
| M10 | registered | - | red | 1.7s | vitest 1 failed \| 8 passed (9) |
| M11 | registered | - | red | 0.8s | vitest 1 failed \| 13 skipped (19) |
| M12 | registered | - | red | 0.8s | vitest 1 failed \| 13 skipped (19) |
| M13 | registered | - | red | 0.8s | vitest 1 failed \| 4 passed \| 22 skipped (37) |
| M14 | registered | - | red | 1.3s | vitest 1 failed \| 3 passed \| 16 skipped (21) |
| M15 | registered | - | red | 1.2s | vitest 1 failed \| 16 skipped (21) |
| M16 | registered | - | red | 1.3s | vitest 1 failed \| 51 skipped (52) |
| M17 | registered | - | red | 4.1s | vitest 1 failed \| 1 skipped (2) |
| M18 | registered | - | red | 2.8s | vitest 1 failed \| 1 skipped (2) |
| M19 | registered | - | red | 2.8s | vitest 1 failed \| 1 skipped (2) |
| M20 | registered | - | red | 3.6s | vitest 1 failed \| 1 skipped (2) |
| TM-engine.ts:33-candidate1 | term | C1 | red | 0.7s | vitest 1 failed (17) |
| TM-engine.ts:34-candidate1 | term | C1 | red | 0.7s | vitest 1 failed (17) |
| TM-engine.ts:35-spread1 | term | C1 | red | 0.7s | vitest 1 failed (17) |
| TM-engine.ts:36-spread1 | term | C1 | red | 0.7s | vitest 1 failed (17) |
| TM-engine.ts:35-ternary2 | term | C1 | red | 0.6s | vitest 1 failed (17) |
| TM-engine.ts:35-ternary3 | term | C1 | red | 0.7s | vitest 1 failed \| 6 passed (17) |
| TM-engine.ts:38-if1 | term | C1 | red | 0.7s | vitest 1 failed \| 9 passed (17) |
| TM-engine.ts:38-or2 | term | C1 | red | 0.7s | vitest 1 failed \| 9 passed (17) |
| TM-engine.ts:38-or3 | term | C1 | red | 0.7s | vitest 1 failed \| 9 passed (17) |
| TM-engine.ts:62-ternary1 | term | C2 | red | 0.7s | vitest 1 failed \| 12 passed (17) |
| TM-engine.ts:62-ternary2 | term | C2 | red | 0.7s | vitest 1 failed \| 12 passed (17) |
| TM-server.ts:195-and1 | term | C3 | red | 0.9s | vitest 1 failed \| 2 passed \| 3 skipped (7) |
| TM-server.ts:195-and2 | term | C3 | red | 0.9s | vitest 1 failed \| 1 passed \| 3 skipped (7) |
| TM-server.ts:360-if1 | term | C4 | red | 0.9s | vitest 1 failed \| 2 passed \| 3 skipped (7) |
| TM-server-profile.ts:136-spread1 | term | C5 | red | 0.7s | vitest 1 failed \| 7 passed (25) |
| TM-server-profile.ts:136-candidate2 | term | C5 | red | 0.7s | vitest 1 failed (25) |
| TM-server-profile.ts:137-ternary1 | term | C5 | red | 0.7s | vitest 1 failed (25) |
| TM-server-profile.ts:137-ternary2 | term | C5 | red | 0.7s | vitest 1 failed \| 1 passed (25) |
| TM-server-profile.ts:145-ternary1 | term | C6 | red | 0.7s | vitest 1 failed \| 7 passed (25) |
| TM-server-profile.ts:145-ternary2 | term | C6 | red | 0.7s | vitest 1 failed \| 7 passed (25) |
| TM-server-profile.ts:145-spread3 | term | C6 | red | 0.7s | vitest 1 failed \| 7 passed (25) |
| TM-server-profile.ts:145-spread4 | term | C6 | red | 0.7s | vitest 1 failed \| 7 passed (25) |
| TM-mcp.ts:62-and1 | term | C7 | red | 0.7s | vitest 1 failed \| 2 passed \| 7 skipped (11) |
| TM-mcp.ts:62-and2 | term | C7 | red | 0.8s | vitest 1 failed \| 1 passed \| 7 skipped (11) |
| TM-mcp.ts:63-and1 | term | C7 | red | 0.7s | vitest 1 failed \| 2 passed \| 7 skipped (11) |
| TM-mcp.ts:63-and2 | term | C7 | red | 0.7s | vitest 1 failed \| 1 passed \| 7 skipped (11) |
| TM-mcp.ts:64-ternary1 | term | C7 | red | 0.7s | vitest 1 failed \| 1 passed \| 7 skipped (11) |
| TM-mcp.ts:64-ternary2 | term | C7 | red | 0.7s | vitest 1 failed \| 3 passed \| 7 skipped (11) |
| TM-mcp.ts:64-ternary3 | term | C7 | red | 0.7s | vitest 1 failed \| 1 passed \| 7 skipped (11) |
| TM-mcp.ts:64-ternary4 | term | C7 | red | 0.8s | vitest 1 failed \| 3 passed \| 7 skipped (11) |
| TM-mcp.ts:71-spread1 | term | C8 | red | 0.7s | vitest 1 failed \| 7 skipped (11) |
| TM-mcp.ts:71-candidate2 | term | C8 | red | 0.7s | vitest 1 failed \| 7 skipped (11) |
| TM-mcp.ts:71-spread3 | term | C8 | red | 0.7s | vitest 1 failed \| 7 skipped (11) |
| TM-mcp.ts:71-spread4 | term | C8 | red | 0.7s | vitest 1 failed \| 7 skipped (11) |
| TM-mcp.ts:157-nullish1 | term | C9 | red | 0.9s | vitest 1 failed \| 3 passed (15) |
| TM-mcp.ts:157-nullish2 | term | C9 | red | 0.8s | vitest 1 failed \| 2 passed (15) |
| TM-mcp.ts:158-or1 | term | C9 | red | 0.8s | vitest 1 failed \| 2 passed (15) |
| TM-mcp.ts:158-or2 | term | C9 | red | 0.8s | vitest 1 failed \| 2 passed (15) |
| TM-mcp.ts:163-or1 | term | C9 | red | 0.9s | vitest 1 failed \| 8 passed (15) |
| TM-mcp.ts:163-or2 | term | C9 | red | 1.9s | vitest 1 failed \| 9 passed (15) |
| TM-mcp.ts:165-spread1 | term | C9 | red | 0.8s | vitest 1 failed \| 2 passed (15) |
| TM-mcp.ts:170-ternary1 | term | C9 | red | 0.9s | vitest 1 failed \| 4 passed (15) |
| TM-mcp.ts:170-ternary2 | term | C9 | red | 0.8s | vitest 1 failed \| 2 passed (15) |
| TM-mcp.ts:171-and1 | term | C9 | red | 0.8s | vitest 1 failed \| 2 passed (15) |
| TM-mcp.ts:171-and2 | term | C9 | red | 0.9s | vitest 1 failed \| 2 passed (15) |
| TM-mcp.ts:245-spread1 | term | C10 | red | 0.8s | vitest 1 failed \| 12 passed \| 13 skipped (26) |
| TM-mcp.ts:246-if1 | term | C10 | red | 0.9s | vitest 1 failed \| 12 passed \| 2 skipped (26) |
| TM-mcp.ts:253-if1 | term | C11 | red | 1.9s | vitest 1 failed \| 6 passed (15) |
| TM-mcp.ts:253-if2 | term | C11 | red | 0.7s | vitest 1 failed \| 1 passed (15) |
| TM-mcp.ts:268-and1 | term | C12 | red | 0.7s | vitest 1 failed \| 4 passed (11) |
| TM-mcp.ts:268-and2 | term | C12 | red | 0.8s | vitest 1 failed \| 4 passed (11) |
| TM-mcp.ts:269-ternary1 | term | C12 | red | 0.7s | vitest 1 failed \| 4 passed (11) |
| TM-mcp.ts:269-ternary2 | term | C12 | red | 0.8s | vitest 1 failed \| 4 passed (11) |
| TM-mcp.ts:272-nullish1 | term | C12 | red | 0.7s | vitest 1 failed \| 4 passed (11) |
| TM-mcp.ts:272-nullish2 | term | C12 | red | 0.7s | vitest 1 failed \| 4 passed (11) |
| TM-mcp.ts:292-if1 | term | C13 | red | 0.9s | vitest 1 failed \| 5 passed (15) |
| TM-mcp.ts:293-if1 | term | C13 | red | 0.9s | vitest 1 failed \| 5 passed (15) |
| TM-mcp.ts:300-if1 | term | C13 | red | 0.8s | vitest 1 failed \| 1 passed (15) |
| TM-mcp.ts:300-or2 | term | C13 | red | 0.9s | vitest 1 failed \| 7 passed (15) |
| TM-mcp.ts:300-or3 | term | C13 | red | 0.9s | vitest 1 failed \| 5 passed (15) |
| TM-mcp.ts:301-spread1 | term | C13 | red | 0.8s | vitest 1 failed \| 1 passed (15) |
| TM-mcp.ts:301-candidate2 | term | C13 | red | 0.8s | vitest 1 failed \| 1 passed (15) |
| TM-mcp.ts:306-if1 | term | C13 | red | 0.8s | vitest 1 failed \| 1 passed (15) |
| TM-mcp.ts:306-if2 | term | C13 | red | 0.8s | vitest 1 failed \| 1 passed (15) |
| TM-mcp.ts:308-if1 | term | C13 | red | 0.8s | vitest 1 failed \| 1 passed (15) |
| TM-mcp.ts:308-and2 | term | C13 | red | 0.8s | vitest 1 failed \| 1 passed (15) |
| TM-mcp.ts:308-and3 | term | C13 | red | 0.9s | vitest 1 failed \| 8 passed (15) |
| TM-mcp.ts:308-or4 | term | C13 | red | 0.8s | vitest 1 failed \| 1 passed (15) |
| TM-mcp.ts:308-or5 | term | C13 | red | 0.8s | vitest 1 failed \| 2 passed (15) |
| TM-mcp.ts:309-if1 | term | C13 | red | 0.9s | vitest 1 failed \| 4 passed (15) |
| TM-mcp.ts:309-and2 | term | C13 | red | 0.8s | vitest 1 failed \| 1 passed (15) |
| TM-mcp.ts:309-and3 | term | C13 | red | 0.9s | vitest 1 failed \| 4 passed (15) |
| TM-mcp.ts:333-if1 | term | C14 | red | 1.9s | vitest 1 failed \| 6 passed (15) |
| TM-managed-mcp.ts:59-ternary1 | term | C15 | red | 0.7s | vitest 1 failed (12) |
| TM-managed-mcp.ts:59-ternary2 | term | C15 | red | 0.7s | vitest 1 failed \| 10 passed (12) |
| TM-managed-mcp.ts:59-and3 | term | C15 | red | 0.7s | vitest 1 failed (12) |
| TM-managed-mcp.ts:59-and4 | term | C15 | red | 0.7s | vitest 1 failed \| 10 passed (12) |
| TM-managed-mcp.ts:60-spread1 | term | C15 | red | 0.6s | vitest 1 failed (12) |
| TM-managed-mcp.ts:60-candidate2 | term | C15 | red | 0.7s | vitest 1 failed (12) |
| TM-managed-mcp.ts:99-if1 | term | C16 | red | 0.7s | vitest 1 failed \| 11 passed (12) |
| TM-managed-mcp.ts:100-nullish1 | term | C16 | red | 0.7s | vitest 1 failed \| 7 passed (12) |
| TM-managed-mcp.ts:100-nullish2 | term | C16 | red | 0.7s | vitest 1 failed (12) |
| TM-managed-mcp.ts:101-spread1 | term | C16 | red | 0.7s | vitest 1 failed (12) |
| TM-managed-mcp.ts:104-ternary1 | term | C16 | red | 0.7s | vitest 1 failed (12) |
| TM-managed-mcp.ts:104-ternary2 | term | C16 | red | 0.7s | vitest 1 failed (12) |
| TM-managed-mcp.ts:105-and1 | term | C16 | red | 0.7s | vitest 1 failed \| 8 passed (12) |
| TM-managed-mcp.ts:105-and2 | term | C16 | red | 0.7s | vitest 1 failed \| 5 passed (12) |
| TM-managed-mcp.ts:105-nullish3 | term | C16 | red | 0.7s | vitest 1 failed \| 5 passed (12) |
| TM-managed-mcp.ts:105-nullish4 | term | C16 | red | 0.7s | vitest 1 failed (12) |
| TM-managed-mcp.ts:106-and1 | term | C16 | red | 0.7s | vitest 1 failed \| 5 passed (12) |
| TM-managed-mcp.ts:107-and1 | term | C16 | red | 0.7s | vitest 1 failed \| 8 passed (12) |
| TM-configured-resources.ts:73-if1 | term | C17 | red | 0.8s | vitest 1 failed \| 2 passed (19) |
| TM-configured-resources.ts:76-if1 | term | C17 | red | 0.8s | vitest 1 failed (19) |
| TM-configured-resources.ts:76-and2 | term | C17 | red | 0.8s | vitest 1 failed (19) |
| TM-configured-resources.ts:76-and3 | term | C17 | red | 0.9s | vitest 1 failed \| 6 passed (19) |
| TM-configured-resources.ts:124-ternary1 | term | C18 | red | 0.7s | vitest 1 failed \| 13 skipped (19) |
| TM-configured-resources.ts:124-ternary2 | term | C18 | red | 0.7s | vitest 1 failed \| 13 skipped (19) |
| TM-configured-resources.ts:127-spread1 | term | C18 | red | 0.8s | vitest 1 failed \| 13 skipped (19) |
| TM-configured-resources.ts:128-spread1 | term | C18 | red | 0.8s | vitest 1 failed \| 13 skipped (19) |
| TM-configured-resources.ts:132-spread1 | term | C18 | red | 0.8s | vitest 1 failed \| 13 skipped (19) |
| TM-configured-resources.ts:133-spread1 | term | C18 | red | 0.7s | vitest 1 failed \| 13 skipped (19) |
| TM-configured-resources.ts:134-spread1 | term | C18 | red | 0.8s | vitest 1 failed \| 13 skipped (19) |
| TM-configured-resources.ts:135-spread1 | term | C18 | red | 0.8s | vitest 1 failed \| 13 skipped (19) |
| TM-configured-resources.ts:133-ternary2 | term | C18 | red | 0.8s | vitest 1 failed \| 1 passed \| 13 skipped (19) |
| TM-configured-resources.ts:133-ternary3 | term | C18 | red | 0.7s | vitest 1 failed \| 13 skipped (19) |
| TM-choice.ts:80-if1 | term | C19 | red | 0.8s | vitest 1 failed \| 2 passed \| 22 skipped (37) |
| TM-choice.ts:81-nullish1 | term | C19 | red | 0.8s | vitest 1 failed \| 5 passed \| 22 skipped (37) |
| TM-choice.ts:81-nullish2 | term | C19 | red | 0.8s | vitest 1 failed \| 22 skipped (37) |
| TM-choice.ts:82-and1 | term | C19 | red | 0.8s | vitest 1 failed \| 1 passed \| 22 skipped (37) |
| TM-choice.ts:82-and2 | term | C19 | red | 0.8s | vitest 1 failed \| 22 skipped (37) |
| TM-choice.ts:84-if1 | term | C19 | red | 0.8s | vitest 1 failed \| 22 skipped (37) |
| TM-choice.ts:85-if1 | term | C19 | red | 0.8s | vitest 1 failed \| 3 passed \| 22 skipped (37) |
| TM-choice.ts:89-if1 | term | C19 | red | 0.7s | vitest 1 failed \| 8 passed \| 22 skipped (37) |
| TM-choice.ts:89-or2 | term | C19 | red | 0.8s | vitest 1 failed \| 8 passed \| 22 skipped (37) |
| TM-choice.ts:89-or3 | term | C19 | red | 0.7s | vitest 1 failed \| 9 passed \| 22 skipped (37) |
| TM-choice.ts:89-and4 | term | C19 | red | 0.8s | vitest 1 failed \| 10 passed \| 22 skipped (37) |
| TM-choice.ts:89-and5 | term | C19 | red | 0.7s | vitest 1 failed \| 5 passed \| 22 skipped (37) |
| TM-choice.ts:99-if1 | term | C20 | red | 0.8s | vitest 1 failed \| 10 passed \| 22 skipped (37) |
| TM-choice.ts:99-if2 | term | C20 | red | 0.8s | vitest 1 failed \| 5 passed \| 22 skipped (37) |
| TM-choice.ts:100-if1 | term | C20 | red | 0.8s | vitest 1 failed \| 11 passed \| 22 skipped (37) |
| TM-catalog.ts:37-and1 | term | C21 | red | 0.7s | vitest 1 failed (6) |
| TM-catalog.ts:37-and2 | term | C21 | red | 0.8s | vitest 1 failed (6) |
| TM-catalog.ts:40-candidate1 | term | C21 | red | 0.7s | vitest 1 failed (6) |
| TM-catalog.ts:41-candidate1 | term | C21 | red | 0.8s | vitest 1 failed (6) |
| TM-channel.ts:389-ternary1 | term | C22 | red | 1.4s | vitest 1 failed \| 1 passed \| 47 skipped (52) |
| TM-channel.ts:389-ternary2 | term | C22 | red | 1.3s | vitest 1 failed \| 47 skipped (52) |
| TM-channel.ts:391-if1 | term | C22 | red | 1.3s | vitest 1 failed \| 47 skipped (52) |
| TM-channel.ts:398-nullish1 | term | C22 | red | 1.4s | vitest 1 failed \| 1 passed \| 47 skipped (52) |
| TM-channel.ts:398-nullish2 | term | C22 | red | 1.4s | vitest 1 failed \| 1 passed \| 47 skipped (52) |
