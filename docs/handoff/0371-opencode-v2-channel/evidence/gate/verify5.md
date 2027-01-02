# gate 0371 · verify5 — **PASS**

| 항목 | 값 |
|---|---|
| 종류 | verify |
| head · 이번 라운드 기준 | `c8183b3f` · `ecab3a4d` |
| 경과 / 예산 | 234s / 600s |
| 보호 시험 | 16/16 동일 |
| pair | 11/11 통과 |
| 변이 | 150개 — red 150 · green 0 · SKIP 0 |
| 전체 CI | 이 게이트 밖 — GitHub Actions(ci.yml) 결과로 확인한다 |

## 찾은 것

없음

## pair

| pair | level | 결과 | 시간 | 요약 |
|---|---|---|---|---|
| VP-06 | UT | pass | 1.7s | vitest 70 passed (70) |
| VP-07 | UT | pass | 3.8s | vitest 106 passed (106) |
| VP-08 | UT | pass | 0.7s | vitest 71 passed (71) |
| VP-09 | UT | pass | 2.2s | vitest 80 passed (80) |
| VP-10 | UT | pass | 2.7s | vitest 64 passed (64) |
| VP-03 | IT | pass | 1.5s | vitest 8 passed (8) |
| VP-04 | IT | pass | 2.0s | vitest 1 passed (1) |
| VP-05 | IT | pass | 4.9s | node --test fail 0 |
| VP-02 | ST | pass | 4.5s | vitest 27 passed (27) |
| VP-11 | ST | pass | 1.0s | vitest 92 passed | 1 skipped (93) |
| VP-01 | AT | pass | 40.4s | vitest 71 passed (71) |

## 변이

| ID | 출처 | 자리 | 결과 | 시간 | 요약 |
|---|---|---|---|---|---|
| M1 | registered | - | red | 0.5s | vitest 1 failed (17) |
| M2 | registered | - | red | 1.7s | vitest 1 failed \| 20 passed (28) |
| M3 | registered | - | red | 0.5s | vitest 1 failed \| 6 passed (23) |
| M4 | registered | - | red | 0.8s | vitest 1 failed \| 1 passed \| 101 skipped (106) |
| M5 | registered | - | red | 1.0s | vitest 1 failed \| 3 passed \| 96 skipped (106) |
| M6 | registered | - | red | 0.9s | vitest 1 failed \| 26 skipped (33) |
| M7 | registered | - | red | 0.9s | vitest 1 failed \| 4 passed \| 23 skipped (33) |
| M8 | registered | - | red | 2.1s | vitest 1 failed \| 14 passed (16) |
| M9 | registered | - | red | 0.6s | vitest 1 failed \| 20 passed (25) |
| M10 | registered | - | red | 0.5s | vitest 1 failed \| 3 passed (7) |
| M11 | registered | - | red | 0.5s | vitest 1 failed \| 4 passed (16) |
| M12 | registered | - | red | 0.8s | vitest 1 failed \| 101 skipped (106) |
| M13 | registered | - | red | 0.9s | vitest 1 failed \| 101 skipped (106) |
| M14 | registered | - | red | 0.9s | vitest 1 failed \| 31 skipped (33) |
| TM-policy.ts:31-and1@verify4 | regression | - | red | 0.5s | vitest 1 failed \| 1 passed (28) |
| TM-policy.ts:31-and2@verify4 | regression | - | red | 0.5s | vitest 1 failed \| 6 passed (28) |
| TM-policy.ts:33-ternary1@verify4 | regression | - | red | 0.5s | vitest 1 failed (28) |
| TM-policy.ts:33-ternary2@verify4 | regression | - | red | 0.5s | vitest 1 failed \| 8 passed (28) |
| TM-policy.ts:35-spread1@verify4 | regression | - | red | 0.5s | vitest 1 failed (28) |
| TM-policy.ts:35-nullish2@verify4 | regression | - | red | 0.5s | vitest 1 failed (28) |
| TM-policy.ts:35-nullish3@verify4 | regression | - | red | 0.5s | vitest 1 failed \| 5 passed (28) |
| TM-policy.ts:36-if1@verify4 | regression | - | red | 0.5s | vitest 1 failed \| 15 passed (28) |
| TM-policy.ts:37-if1@verify4 | regression | - | red | 0.5s | vitest 1 failed (28) |
| TM-policy.ts:37-and2@verify4 | regression | - | red | 0.5s | vitest 1 failed \| 1 passed (28) |
| TM-policy.ts:37-and3@verify4 | regression | - | red | 0.5s | vitest 1 failed \| 14 passed (28) |
| TM-policy.ts:38-if1@verify4 | regression | - | red | 0.5s | vitest 1 failed \| 1 passed (28) |
| TM-policy.ts:38-and2@verify4 | regression | - | red | 0.5s | vitest 1 failed \| 14 passed (28) |
| TM-policy.ts:38-and3@verify4 | regression | - | red | 0.5s | vitest 1 failed \| 13 passed (28) |
| TM-policy.ts:63-if1@verify4 | regression | - | red | 0.5s | vitest 1 failed \| 18 passed (28) |
| TM-policy.ts:73-if1@verify4 | regression | - | red | 0.5s | vitest 1 failed \| 19 passed (28) |
| TM-policy.ts:73-and2@verify4 | regression | - | red | 0.5s | vitest 1 failed \| 17 passed (28) |
| TM-policy.ts:73-and3@verify4 | regression | - | red | 1.8s | vitest 1 failed \| 21 passed (28) |
| TM-policy.ts:76-and1@verify4 | regression | - | red | 1.5s | vitest 1 failed \| 19 passed (28) |
| TM-policy.ts:76-and2@verify4 | regression | - | red | 1.7s | vitest 1 failed \| 20 passed (28) |
| TM-approval.ts:56-if1@verify4 | regression | - | red | 0.5s | vitest 1 failed \| 3 passed (17) |
| TM-approval.ts:57-if1@verify4 | regression | - | red | 0.5s | vitest 1 failed \| 2 passed (17) |
| TM-approval.ts:62-candidate1@verify4 | regression | - | red | 0.5s | vitest 1 failed (17) |
| TM-approval.ts:62-spread2@verify4 | regression | - | red | 0.5s | vitest 1 failed (17) |
| TM-approval.ts:64-nullish1@verify4 | regression | - | red | 0.5s | vitest 1 failed (17) |
| TM-approval.ts:64-nullish2@verify4 | regression | - | red | 0.5s | vitest 1 failed \| 4 passed (17) |
| TM-approval.ts:69-ternary1@verify4 | regression | - | red | 0.5s | vitest 1 failed \| 1 passed (17) |
| TM-approval.ts:69-ternary2@verify4 | regression | - | red | 0.5s | vitest 1 failed (17) |
| TM-approval.ts:118-spread1@verify4 | regression | - | red | 0.5s | vitest 1 failed \| 16 passed (17) |
| TM-approval.ts:118-spread2@verify4 | regression | - | red | 0.5s | vitest 1 failed \| 16 passed (17) |
| TM-approval.ts:120-if1@verify4 | regression | - | red | 0.5s | vitest 1 failed \| 16 passed (17) |
| TM-approval.ts:120-and2@verify4 | regression | - | red | 0.6s | vitest 1 failed \| 16 passed (17) |
| TM-approval.ts:120-and3@verify4 | regression | - | red | 0.8s | vitest 1 failed \| 16 passed (17) |
| TM-approval.ts:130-if1@verify4 | regression | - | red | 0.5s | vitest 1 failed \| 4 passed (17) |
| TM-approval.ts:134-spread1@verify4 | regression | - | red | 0.5s | vitest 1 failed \| 5 passed (17) |
| TM-approval.ts:139-if1@verify4 | regression | - | red | 0.5s | vitest 1 failed \| 10 passed (17) |
| TM-approval.ts:139-and2@verify4 | regression | - | red | 0.5s | vitest 1 failed \| 5 passed (17) |
| TM-approval.ts:139-and3@verify4 | regression | - | red | 0.5s | vitest 1 failed \| 8 passed (17) |
| TM-mcp-exclusion.ts:17-if1@verify4 | regression | - | red | 0.5s | vitest 1 failed (2) |
| TM-mcp-exclusion.ts:17-and2@verify4 | regression | - | red | 0.5s | vitest 1 failed (2) |
| TM-mcp-exclusion.ts:17-and3@verify4 | regression | - | red | 0.5s | vitest 1 failed (2) |
| TM-mcp-exclusion.ts:31-spread1@verify4 | regression | - | red | 0.5s | vitest 1 failed \| 1 passed (2) |
| TM-mcp-exclusion.ts:31-spread2@verify4 | regression | - | red | 0.5s | vitest 1 failed \| 1 passed (2) |
| TM-server-profile.ts:92-candidate1@verify4 | regression | - | red | 0.5s | vitest 1 failed \| 5 passed (23) |
| TM-server-profile.ts:93-candidate1@verify4 | regression | - | red | 0.5s | vitest 1 failed \| 5 passed (23) |
| TM-server-profile.ts:92-spread2@verify4 | regression | - | red | 0.5s | vitest 1 failed \| 6 passed (23) |
| TM-server-profile.ts:93-spread2@verify4 | regression | - | red | 0.5s | vitest 1 failed \| 6 passed (23) |
| TM-server-profile.ts:93-spread3@verify4 | regression | - | red | 0.5s | vitest 1 failed \| 5 passed (23) |
| TM-session.ts:401-if1@verify4 | regression | - | red | 1.8s | vitest 1 failed \| 88 skipped (106) |
| TM-session.ts:403-ternary1@verify4 | regression | - | red | 0.8s | vitest 1 failed \| 88 skipped (106) |
| TM-session.ts:403-ternary2@verify4 | regression | - | red | 0.8s | vitest 1 failed \| 88 skipped (106) |
| TM-session.ts:405-if1@verify4 | regression | - | red | 0.8s | vitest 1 failed \| 88 skipped (106) |
| TM-session.ts:218-if1@verify4 | regression | - | red | 0.8s | vitest 1 failed \| 87 skipped (106) |
| TM-session.ts:218-or2@verify4 | regression | - | red | 0.8s | vitest 1 failed \| 87 skipped (106) |
| TM-session.ts:218-or3@verify4 | regression | - | red | 0.9s | vitest 1 failed \| 1 passed \| 87 skipped (106) |
| TM-session.ts:218-or4@verify4 | regression | - | red | 0.9s | vitest 1 failed \| 3 passed \| 87 skipped (106) |
| TM-session.ts:227-if1@verify4 | regression | - | red | 1.0s | vitest 1 failed \| 7 passed \| 87 skipped (106) |
| TM-session.ts:227-if2@verify4 | regression | - | red | 1.0s | vitest 1 failed \| 7 passed \| 87 skipped (106) |
| TM-session.ts:482-if1@verify4 | regression | - | red | 0.9s | vitest 1 failed \| 8 passed \| 89 skipped (106) |
| TM-session.ts:482-or2@verify4 | regression | - | red | 0.9s | vitest 1 failed \| 8 passed \| 89 skipped (106) |
| TM-session.ts:482-or3@verify4 | regression | - | red | 0.9s | vitest 1 failed \| 8 passed \| 89 skipped (106) |
| TM-session.ts:483-spread1@verify4 | regression | - | red | 0.9s | vitest 1 failed \| 8 passed \| 89 skipped (106) |
| TM-session.ts:484-if1@verify4 | regression | - | red | 0.9s | vitest 1 failed \| 8 passed \| 89 skipped (106) |
| TM-session.ts:489-if1@verify4 | regression | - | red | 1.0s | vitest 1 failed \| 10 passed \| 89 skipped (106) |
| TM-session.ts:493-if1@verify4 | regression | - | red | 1.8s | vitest 1 failed \| 89 skipped (106) |
| TM-session.ts:493-if2@verify4 | regression | - | red | 1.9s | vitest 1 failed \| 9 passed \| 89 skipped (106) |
| TM-session.ts:547-if1@verify4 | regression | - | red | 0.9s | vitest 1 failed \| 2 passed \| 88 skipped (106) |
| TM-session.ts:555-if1@verify4 | regression | - | red | 1.8s | vitest 1 failed \| 2 passed \| 88 skipped (106) |
| TM-session.ts:557-if1@verify4 | regression | - | red | 1.9s | vitest 1 failed \| 2 passed \| 88 skipped (106) |
| TM-session.ts:569-if1@verify4 | regression | - | red | 0.9s | vitest 1 failed \| 7 passed \| 76 skipped (106) |
| TM-session.ts:569-or2@verify4 | regression | - | red | 0.9s | vitest 1 failed \| 7 passed \| 76 skipped (106) |
| TM-session.ts:569-or3@verify4 | regression | - | red | 1.0s | vitest 1 failed \| 8 passed \| 76 skipped (106) |
| TM-session.ts:571-if1@verify4 | regression | - | red | 2.1s | vitest 1 failed \| 4 passed \| 76 skipped (106) |
| TM-session.ts:571-if2@verify4 | regression | - | red | 1.0s | vitest 1 failed \| 1 passed \| 76 skipped (106) |
| TM-session.ts:571-and3@verify4 | regression | - | red | 1.0s | vitest 1 failed \| 3 passed \| 76 skipped (106) |
| TM-session.ts:571-and4@verify4 | regression | - | red | 1.0s | vitest 1 failed \| 2 passed \| 76 skipped (106) |
| TM-session.ts:572-if1@verify4 | regression | - | red | 2.0s | vitest 1 failed \| 1 passed \| 76 skipped (106) |
| TM-session.ts:573-if1@verify4 | regression | - | red | 2.0s | vitest 1 failed \| 1 passed \| 76 skipped (106) |
| TM-session.ts:669-ternary1@verify4 | regression | - | red | 1.2s | vitest 1 failed \| 9 passed \| 89 skipped (106) |
| TM-session.ts:669-ternary2@verify4 | regression | - | red | 1.3s | vitest 1 failed \| 10 passed \| 89 skipped (106) |
| TM-session.ts:672-ternary1@verify4 | regression | - | red | 1.2s | vitest 1 failed \| 9 passed \| 89 skipped (106) |
| TM-session.ts:672-ternary2@verify4 | regression | - | red | 1.5s | vitest 1 failed \| 9 passed \| 89 skipped (106) |
| TM-session.ts:674-spread1@verify4 | regression | - | red | 2.0s | vitest 1 failed \| 2 passed \| 89 skipped (106) |
| TM-session.ts:674-spread2@verify4 | regression | - | red | 1.1s | vitest 1 failed \| 6 passed \| 89 skipped (106) |
| TM-session.ts:674-spread3@verify4 | regression | - | red | 1.3s | vitest 1 failed \| 10 passed \| 89 skipped (106) |
| TM-session.ts:677-spread1@verify4 | regression | - | red | 2.2s | vitest 1 failed \| 9 passed \| 89 skipped (106) |
| TM-session.ts:678-spread1@verify4 | regression | - | red | 2.1s | vitest 1 failed \| 8 passed \| 89 skipped (106) |
| TM-session.ts:681-or1@verify4 | regression | - | red | 1.1s | vitest 1 failed \| 6 passed \| 89 skipped (106) |
| TM-session.ts:681-or2@verify4 | regression | - | red | 0.9s | vitest 1 failed \| 5 passed \| 89 skipped (106) |
| TM-session.ts:681-and3@verify4 | regression | - | red | 1.8s | vitest 1 failed \| 5 passed \| 89 skipped (106) |
| TM-session.ts:681-and4@verify4 | regression | - | red | 2.3s | vitest 1 failed \| 11 passed \| 89 skipped (106) |
| TM-session.ts:688-and1@verify4 | regression | - | red | 1.9s | vitest 1 failed \| 5 passed \| 89 skipped (106) |
| TM-session.ts:688-and2@verify4 | regression | - | red | 0.8s | vitest 1 failed \| 89 skipped (106) |
| TM-session.ts:699-if1@verify4 | regression | - | red | 1.3s | vitest 1 failed \| 9 passed \| 89 skipped (106) |
| TM-session.ts:706-nullish1@verify4 | regression | - | red | 1.5s | vitest 1 failed \| 15 passed \| 89 skipped (106) |
| TM-session.ts:706-nullish2@verify4 | regression | - | red | 0.8s | vitest 1 failed \| 2 passed \| 89 skipped (106) |
| TM-session.ts:710-if1@verify4 | regression | - | red | 1.5s | vitest 1 failed \| 14 passed \| 89 skipped (106) |
| TM-session.ts:737-or1@verify4 | regression | - | red | 0.9s | vitest 1 failed \| 4 passed \| 91 skipped (106) |
| TM-session.ts:737-or2@verify4 | regression | - | red | 0.9s | vitest 1 failed \| 3 passed \| 91 skipped (106) |
| TM-session.ts:737-or3@verify4 | regression | - | red | 0.9s | vitest 1 failed \| 2 passed \| 91 skipped (106) |
| TM-session.ts:738-and1@verify4 | regression | - | red | 0.8s | vitest 1 failed \| 2 passed \| 91 skipped (106) |
| TM-session.ts:738-and2@verify4 | regression | - | red | 0.8s | vitest 1 failed \| 1 passed \| 91 skipped (106) |
| TM-session.ts:742-if1@verify4 | regression | - | red | 1.8s | vitest 1 failed \| 91 skipped (106) |
| TM-session.ts:799-if1@verify4 | regression | - | red | 1.9s | vitest 1 failed \| 5 passed \| 99 skipped (106) |
| TM-session.ts:815-or1@verify4 | regression | - | red | 0.8s | vitest 1 failed \| 99 skipped (106) |
| TM-session.ts:815-or2@verify4 | regression | - | red | 0.9s | vitest 1 failed \| 4 passed \| 99 skipped (106) |
| TM-session.ts:815-and3@verify4 | regression | - | red | 0.8s | vitest 1 failed \| 2 passed \| 99 skipped (106) |
| TM-session.ts:815-and4@verify4 | regression | - | red | 0.9s | vitest 1 failed \| 4 passed \| 99 skipped (106) |
| TM-session.ts:816-if1@verify4 | regression | - | red | 0.8s | vitest 1 failed \| 2 passed \| 99 skipped (106) |
| TM-channel.ts:474-and1@verify4 | regression | - | red | 1.0s | vitest 1 failed \| 1 passed \| 26 skipped (33) |
| TM-channel.ts:474-and2@verify4 | regression | - | red | 0.9s | vitest 1 failed \| 26 skipped (33) |
| TM-channel.ts:475-ternary1@verify4 | regression | - | red | 0.9s | vitest 1 failed \| 26 skipped (33) |
| TM-channel.ts:475-ternary2@verify4 | regression | - | red | 1.0s | vitest 1 failed \| 1 passed \| 26 skipped (33) |
| TM-channel.ts:475-or3@verify4 | regression | - | red | 1.0s | vitest 1 failed \| 2 passed \| 26 skipped (33) |
| TM-channel.ts:475-or4@verify4 | regression | - | red | 1.0s | vitest 1 failed \| 1 passed \| 26 skipped (33) |
| TM-session.ts:257-spread1@verify4 | regression | - | red | 0.8s | vitest 1 failed \| 101 skipped (106) |
| TM-session.ts:258-if1@verify4 | regression | - | red | 1.2s | vitest 1 failed \| 4 passed \| 101 skipped (106) |
| TM-session.ts:270-if1@verify4 | regression | - | red | 1.8s | vitest 1 failed \| 101 skipped (106) |
| TM-session.ts:271-or1@verify4 | regression | - | red | 0.9s | vitest 1 failed \| 1 passed \| 101 skipped (106) |
| TM-session.ts:271-or2@verify4 | regression | - | red | 1.1s | vitest 1 failed \| 2 passed \| 101 skipped (106) |
| TM-channel.ts:369-if1@verify4 | regression | - | red | 0.9s | vitest 1 failed \| 31 skipped (33) |
| TM-channel.ts:424-if1@verify4 | regression | - | red | 0.9s | vitest 1 failed \| 31 skipped (33) |
| TM-channel.ts:424-or2@verify4 | regression | - | red | 0.9s | vitest 1 failed \| 31 skipped (33) |
| TM-channel.ts:424-or3@verify4 | regression | - | red | 0.9s | vitest 1 failed \| 31 skipped (33) |
| TM-channel.ts:427-candidate1@verify4 | regression | - | red | 0.9s | vitest 1 failed \| 31 skipped (33) |
| TM-channel.ts:428-candidate1@verify4 | regression | - | red | 0.9s | vitest 1 failed \| 31 skipped (33) |
| TM-channel.ts:429-spread1@verify4 | regression | - | red | 0.9s | vitest 1 failed \| 31 skipped (33) |
| TM-channel.ts:429-ternary2@verify4 | regression | - | red | 0.9s | vitest 1 failed \| 31 skipped (33) |
| TM-channel.ts:429-ternary3@verify4 | regression | - | red | 0.9s | vitest 1 failed \| 31 skipped (33) |
| TM-policy.ts:67-if1@verify4 | regression | - | red | 0.7s | vitest 1 failed \| 18 passed (28) |
| TM-session.ts:217-candidate1@verify4 | regression | - | red | 0.9s | vitest 1 failed \| 87 skipped (106) |
| TM-session.ts:678-ternary1@verify4 | regression | - | red | 1.2s | vitest 1 failed \| 9 passed \| 89 skipped (106) |
| TM-session.ts:678-ternary2@verify4 | regression | - | red | 1.2s | vitest 1 failed \| 9 passed \| 89 skipped (106) |
| TM-session.ts:686-spread1@verify4 | regression | - | red | 1.8s | vitest 1 failed \| 2 passed \| 89 skipped (106) |
| TM-session.ts:700-ternary1@verify4 | regression | - | red | 1.8s | vitest 1 failed \| 5 passed \| 89 skipped (106) |
| TM-session.ts:700-ternary2@verify4 | regression | - | red | 0.9s | vitest 1 failed \| 5 passed \| 89 skipped (106) |
