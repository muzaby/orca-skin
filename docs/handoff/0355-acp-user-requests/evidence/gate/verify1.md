# gate 0355 · verify1 — **PASS**

| 항목 | 값 |
|---|---|
| 종류 | verify |
| head · 이번 라운드 기준 | `48601c9f` · `2092413c` |
| 경과 / 예산 | 146s / 600s |
| 보호 시험 | 6/6 동일 |
| pair | 9/9 통과 |
| 변이 | 100개 — red 100 · green 0 · SKIP 0 |
| 전체 CI | 이 게이트 밖 — GitHub Actions(ci.yml) 결과로 확인한다 |

## 찾은 것

없음

## pair

| pair | level | 결과 | 시간 | 요약 |
|---|---|---|---|---|
| VP-08 | UT | pass | 0.8s | vitest 38 passed (38) |
| VP-09 | UT | pass | 4.7s | vitest 229 passed (229) |
| VP-05 | IT | pass | 2.3s | vitest 6 passed (6) |
| VP-06 | IT | pass | 1.3s | vitest 9 passed (9) |
| VP-04 | ST | pass | 1.9s | vitest 158 passed (158) |
| VP-01 | AT | pass | 1.7s | vitest 4 passed (4) |
| VP-02 | AT | pass | 0.7s | vitest 3 passed (3) |
| VP-03 | AT | pass | 5.4s | vitest 7 passed | 5 skipped (12) |
| VP-07 | AT | pass | 1.4s | vitest 78 passed (78) |

## 변이

| ID | 출처 | 자리 | 결과 | 시간 | 요약 |
|---|---|---|---|---|---|
| M1 | registered | - | red | 0.9s | vitest 1 failed \| 4 passed (23) |
| M2 | registered | - | red | 1.2s | vitest 1 failed \| 4 passed (24) |
| M3 | registered | - | red | 1.3s | vitest 1 failed \| 8 passed (24) |
| M4 | registered | - | red | 1.4s | vitest 1 failed \| 19 passed (32) |
| M5 | registered | - | red | 1.0s | vitest 1 failed (8) |
| M6 | registered | - | red | 1.8s | vitest 1 failed \| 3 passed (5) |
| M7 | registered | - | red | 0.9s | vitest 1 failed \| 2 passed (4) |
| M8 | registered | - | red | 1.0s | vitest 1 failed (23) |
| M9 | registered | - | red | 0.9s | vitest 1 failed \| 2 passed (4) |
| TM-acp-requests.ts:88-if1 | term | C1 | red | 1.2s | vitest 1 failed \| 2 passed (24) |
| TM-acp-requests.ts:109-candidate1 | term | C2 | red | 1.2s | vitest 1 failed \| 1 passed (24) |
| TM-acp-requests.ts:110-candidate1 | term | C2 | red | 1.2s | vitest 1 failed \| 1 passed (24) |
| TM-acp-requests.ts:110-ternary2 | term | C2 | red | 1.1s | vitest 1 failed \| 1 passed (24) |
| TM-acp-requests.ts:110-ternary3 | term | C2 | red | 1.3s | vitest 1 failed \| 1 passed (24) |
| TM-acp-requests.ts:115-candidate1 | term | C3 | red | 1.2s | vitest 1 failed \| 1 passed (24) |
| TM-acp-requests.ts:116-candidate1 | term | C3 | red | 1.2s | vitest 1 failed \| 1 passed (24) |
| TM-acp-requests.ts:117-candidate1 | term | C3 | red | 1.1s | vitest 1 failed (24) |
| TM-acp-requests.ts:191-if1 | term | C5 | red | 1.2s | vitest 1 failed \| 8 passed (24) |
| TM-acp-requests.ts:197-ternary1 | term | C6 | red | 1.2s | vitest 1 failed \| 8 passed (24) |
| TM-acp-requests.ts:197-ternary2 | term | C6 | red | 1.2s | vitest 1 failed \| 8 passed (24) |
| TM-acp-requests.ts:197-and3 | term | C6 | red | 1.4s | vitest 1 failed \| 8 passed (24) |
| TM-acp-requests.ts:197-and4 | term | C6 | red | 1.3s | vitest 1 failed \| 8 passed (24) |
| TM-acp-requests.ts:198-if1 | term | C6 | red | 1.2s | vitest 1 failed \| 8 passed (24) |
| TM-acp-requests.ts:198-if2 | term | C6 | red | 1.3s | vitest 1 failed \| 8 passed (24) |
| TM-acp-requests.ts:200-spread1 | term | C6 | red | 1.4s | vitest 1 failed \| 8 passed (24) |
| TM-acp-requests.ts:201-spread1 | term | C6 | red | 1.4s | vitest 1 failed \| 8 passed (24) |
| TM-acp-requests.ts:200-ternary2 | term | C6 | red | 1.3s | vitest 1 failed \| 8 passed (24) |
| TM-acp-requests.ts:200-ternary3 | term | C6 | red | 1.1s | vitest 1 failed \| 8 passed (24) |
| TM-acp-requests.ts:201-ternary2 | term | C6 | red | 1.2s | vitest 1 failed \| 8 passed (24) |
| TM-acp-requests.ts:201-ternary3 | term | C6 | red | 1.3s | vitest 1 failed \| 8 passed (24) |
| TM-acp-requests.ts:203-if1 | term | C6 | red | 1.4s | vitest 1 failed \| 8 passed (24) |
| TM-acp-requests.ts:204-if1 | term | C6 | red | 1.4s | vitest 1 failed \| 8 passed (24) |
| TM-acp-requests.ts:204-if2 | term | C6 | red | 1.4s | vitest 1 failed \| 8 passed (24) |
| TM-acp-requests.ts:205-if1 | term | C6 | red | 1.4s | vitest 1 failed \| 8 passed (24) |
| TM-acp-requests.ts:215-ternary1 | term | C7 | red | 1.2s | vitest 1 failed \| 5 passed (24) |
| TM-acp-requests.ts:215-ternary2 | term | C7 | red | 1.2s | vitest 1 failed \| 4 passed (24) |
| TM-acp-requests.ts:218-if1 | term | C7 | red | 1.5s | vitest 1 failed \| 4 passed (24) |
| TM-acp-requests.ts:218-and2 | term | C7 | red | 1.2s | vitest 1 failed \| 4 passed (24) |
| TM-acp-requests.ts:218-and3 | term | C7 | red | 1.1s | vitest 1 failed \| 4 passed (24) |
| TM-acp-requests.ts:225-candidate1 | term | C8 | red | 1.1s | vitest 1 failed \| 4 passed (24) |
| TM-acp-requests.ts:226-spread1 | term | C8 | red | 1.4s | vitest 1 failed \| 4 passed (24) |
| TM-acp-requests.ts:227-spread1 | term | C8 | red | 1.5s | vitest 1 failed \| 4 passed (24) |
| TM-acp-requests.ts:226-ternary2 | term | C8 | red | 1.3s | vitest 1 failed \| 4 passed (24) |
| TM-acp-requests.ts:226-ternary3 | term | C8 | red | 1.3s | vitest 1 failed \| 4 passed (24) |
| TM-acp-requests.ts:227-ternary2 | term | C8 | red | 1.4s | vitest 1 failed \| 4 passed (24) |
| TM-acp-requests.ts:227-ternary3 | term | C8 | red | 1.4s | vitest 1 failed \| 4 passed (24) |
| TM-acp-requests.ts:264-if1 | term | C9 | red | 0.9s | vitest 1 failed (23) |
| TM-acp-requests.ts:264-and2 | term | C9 | red | 0.9s | vitest 1 failed \| 9 passed (23) |
| TM-acp-requests.ts:264-and3 | term | C9 | red | 1.0s | vitest 1 failed \| 9 passed (23) |
| TM-acp-requests.ts:266-candidate1 | term | C9 | red | 0.9s | vitest 1 failed (23) |
| TM-acp-requests.ts:267-candidate1 | term | C9 | red | 0.9s | vitest 1 failed (23) |
| TM-acp-requests.ts:268-spread1 | term | C9 | red | 0.8s | vitest 1 failed (23) |
| TM-acp-requests.ts:268-ternary2 | term | C9 | red | 1.0s | vitest 1 failed \| 10 passed (23) |
| TM-acp-requests.ts:268-ternary3 | term | C9 | red | 0.8s | vitest 1 failed (23) |
| TM-acp-requests.ts:303-if1 | term | C10 | red | 0.8s | vitest 1 failed \| 8 passed (23) |
| TM-acp-requests.ts:303-or2 | term | C10 | red | 0.9s | vitest 1 failed \| 8 passed (23) |
| TM-acp-requests.ts:303-or3 | term | C10 | red | 0.9s | vitest 1 failed \| 8 passed (23) |
| TM-acp-requests.ts:304-if1 | term | C10 | red | 1.0s | vitest 1 failed \| 8 passed (23) |
| TM-acp-requests.ts:318-if1 | term | C11 | red | 1.0s | vitest 1 failed \| 8 passed (23) |
| TM-acp-requests.ts:319-if1 | term | C11 | red | 0.9s | vitest 1 failed \| 8 passed (23) |
| TM-acp-requests.ts:322-if1 | term | C11 | red | 1.0s | vitest 1 failed \| 8 passed (23) |
| TM-acp-requests.ts:322-if2 | term | C11 | red | 0.9s | vitest 1 failed \| 8 passed (23) |
| TM-acp-requests.ts:323-if1 | term | C11 | red | 0.9s | vitest 1 failed \| 8 passed (23) |
| TM-acp-requests.ts:324-if1 | term | C11 | red | 0.8s | vitest 1 failed \| 8 passed (23) |
| TM-acp-requests.ts:325-if1 | term | C11 | red | 0.8s | vitest 1 failed \| 8 passed (23) |
| TM-acp-requests.ts:330-if1 | term | C12 | red | 0.7s | vitest 1 failed \| 5 passed (23) |
| TM-acp-requests.ts:330-or2 | term | C12 | red | 0.7s | vitest 1 failed \| 5 passed (23) |
| TM-acp-requests.ts:330-or3 | term | C12 | red | 0.9s | vitest 1 failed \| 5 passed (23) |
| TM-acp-requests.ts:332-ternary1 | term | C12 | red | 0.8s | vitest 1 failed \| 4 passed (23) |
| TM-acp-requests.ts:332-ternary2 | term | C12 | red | 0.8s | vitest 1 failed \| 4 passed (23) |
| TM-acp-requests.ts:334-ternary1 | term | C12 | red | 0.8s | vitest 1 failed \| 4 passed (23) |
| TM-acp-requests.ts:334-ternary2 | term | C12 | red | 0.8s | vitest 1 failed \| 4 passed (23) |
| TM-acp-requests.ts:338-nullish1 | term | C12 | red | 0.8s | vitest 1 failed \| 4 passed (23) |
| TM-acp-requests.ts:339-nullish1 | term | C12 | red | 0.7s | vitest 1 failed \| 7 passed (23) |
| TM-acp-requests.ts:339-ternary2 | term | C12 | red | 0.8s | vitest 1 failed \| 7 passed (23) |
| TM-acp-requests.ts:339-ternary3 | term | C12 | red | 0.8s | vitest 1 failed \| 7 passed (23) |
| TM-acp-requests.ts:342-if1 | term | C12 | red | 0.8s | vitest 1 failed \| 7 passed (23) |
| TM-acp-requests.ts:371-if1 | term | C13 | red | 1.2s | vitest 1 failed \| 13 passed (24) |
| TM-acp-requests.ts:371-or2 | term | C13 | red | 1.3s | vitest 1 failed \| 13 passed (24) |
| TM-acp-requests.ts:371-or3 | term | C13 | red | 1.3s | vitest 1 failed \| 13 passed (24) |
| TM-acp-requests.ts:371-and4 | term | C13 | red | 1.4s | vitest 1 failed \| 13 passed (24) |
| TM-acp-requests.ts:371-and5 | term | C13 | red | 1.3s | vitest 1 failed \| 17 passed \| 3 skipped (24) |
| TM-acp-lifecycle.ts:151-or1 | term | C14 | red | 1.4s | vitest 1 failed \| 21 passed \| 6 skipped (32) |
| TM-acp-lifecycle.ts:151-or2 | term | C14 | red | 1.5s | vitest 1 failed \| 19 passed (32) |
| TM-acp-lifecycle.ts:152-nullish1 | term | C14 | red | 1.4s | vitest 1 failed \| 21 passed (32) |
| TM-acp-lifecycle.ts:152-nullish2 | term | C14 | red | 1.5s | vitest 1 failed \| 19 passed (32) |
| TM-acp-lifecycle.ts:153-if1 | term | C14 | red | 1.5s | vitest 1 failed \| 21 passed (32) |
| TM-session-runtime.ts:1290-if1 | term | C15 | red | 0.9s | vitest 1 failed (8) |
| TM-session-runtime.ts:1295-if1 | term | C15 | red | 0.9s | vitest 1 failed \| 5 passed (8) |
| TM-session-runtime.ts:1295-or2 | term | C15 | red | 1.0s | vitest 1 failed \| 7 passed (8) |
| TM-session-runtime.ts:1295-or3 | term | C15 | red | 0.9s | vitest 1 failed \| 5 passed (8) |
| TM-session-runtime.ts:1302-or1 | term | C15 | red | 0.9s | vitest 1 failed \| 6 passed (8) |
| TM-session-runtime.ts:1302-or2 | term | C15 | red | 1.0s | vitest 1 failed \| 4 passed (8) |
| TM-adapter.ts:636-if1 | term | C16 | red | 1.2s | vitest 1 failed (5) |
| TM-adapter.ts:638-ternary1 | term | C16 | red | 4.4s | vitest 1 failed \| 3 passed (5) |
| TM-adapter.ts:638-ternary2 | term | C16 | red | 1.3s | vitest 1 failed \| 3 passed (5) |
| TM-channel.ts:780-nullish1 | term | C18 | red | 1.0s | vitest 1 failed (4) |
| TM-channel.ts:781-nullish1 | term | C18 | red | 0.9s | vitest 1 failed (4) |
| TM-channel.ts:781-ternary2 | term | C18 | red | 0.9s | vitest 1 failed \| 1 passed (4) |
| TM-channel.ts:781-ternary3 | term | C18 | red | 0.8s | vitest 1 failed (4) |
