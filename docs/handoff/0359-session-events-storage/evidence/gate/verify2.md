# gate 0359 · verify2 — **PASS**

| 항목 | 값 |
|---|---|
| 종류 | verify |
| head · 이번 라운드 기준 | `6f984093` · `20c6d5c6` |
| 경과 / 예산 | 142s / 600s |
| 보호 시험 | 6/6 동일 |
| pair | 8/8 통과 |
| 변이 | 99개 — red 99 · green 0 · SKIP 0 |
| 전체 CI | 이 게이트 밖 — GitHub Actions(ci.yml) 결과로 확인한다 |

## 찾은 것

없음

## pair

| pair | level | 결과 | 시간 | 요약 |
|---|---|---|---|---|
| VP-06 | UT | pass | 7.5s | vitest 15 passed (15) |
| VP-07 | UT | pass | 1.8s | vitest 70 passed (70) |
| VP-08 | UT | pass | 0.8s | vitest 11 passed (11) |
| VP-04 | IT | pass | 2.4s | vitest 3 passed (3) |
| VP-03 | IT | pass | 2.4s | vitest 7 passed (7) |
| VP-05 | ST | pass | 3.5s | vitest 71 passed (71) |
| VP-01 | AT | pass | 1.9s | vitest 8 passed (8) |
| VP-02 | AT | pass | 0.9s | vitest 19 passed (19) |

## 변이

| ID | 출처 | 자리 | 결과 | 시간 | 요약 |
|---|---|---|---|---|---|
| M1 | registered | - | red | 1.9s | vitest 1 failed \| 3 passed (8) |
| M2 | registered | - | red | 2.0s | vitest 1 failed \| 3 passed (7) |
| M3 | registered | - | red | 0.7s | vitest 1 failed \| 4 passed (7) |
| M4 | registered | - | red | 0.7s | vitest 1 failed \| 2 passed (7) |
| M5 | registered | - | red | 1.0s | vitest 1 failed \| 47 passed (50) |
| M6 | registered | - | red | 1.7s | vitest 1 failed (7) |
| TM-acp-received.ts:52-nullish1@verify1 | regression | - | red | 0.7s | vitest 1 failed \| 4 passed (7) |
| TM-acp-received.ts:52-nullish2@verify1 | regression | - | red | 0.7s | vitest 1 failed \| 4 passed (7) |
| TM-acp-received.ts:56-if1@verify1 | regression | - | red | 0.7s | vitest 1 failed (7) |
| TM-acp-received.ts:61-if1@verify1 | regression | - | red | 0.7s | vitest 1 failed \| 3 passed (7) |
| TM-acp-received.ts:61-or2@verify1 | regression | - | red | 0.6s | vitest 1 failed \| 3 passed (7) |
| TM-acp-received.ts:61-or3@verify1 | regression | - | red | 0.6s | vitest 1 failed \| 3 passed (7) |
| TM-acp-received.ts:63-if1@verify1 | regression | - | red | 0.6s | vitest 1 failed \| 1 passed (7) |
| TM-acp-content.ts:167-if1@verify1 | regression | - | red | 1.9s | vitest 1 failed (7) |
| TM-persistence-sender.ts:379-if1@verify1 | regression | - | red | 1.0s | vitest 1 failed \| 2 passed (50) |
| TM-persistence-sender.ts:379-and2@verify1 | regression | - | red | 1.0s | vitest 1 failed \| 47 passed (50) |
| TM-persistence-sender.ts:379-and3@verify1 | regression | - | red | 1.0s | vitest 1 failed \| 47 passed (50) |
| TM-persistence-sender.ts:381-if1@verify1 | regression | - | red | 1.0s | vitest 1 failed \| 2 passed (50) |
| TM-persistence-sender.ts:381-and3@verify1 | regression | - | red | 1.0s | vitest 1 failed \| 47 passed (50) |
| TM-persistence-sender.ts:384-if1@verify1 | regression | - | red | 1.0s | vitest 1 failed \| 5 passed (50) |
| TM-persistence-sender.ts:384-and3@verify1 | regression | - | red | 1.0s | vitest 1 failed \| 47 passed (50) |
| TM-persistence-sender.ts:385-if1@verify1 | regression | - | red | 0.9s | vitest 1 failed \| 47 passed (50) |
| TM-persistence-sender.ts:387-if1@verify1 | regression | - | red | 1.0s | vitest 1 failed \| 5 passed (50) |
| TM-persistence-sender.ts:389-candidate1@verify1 | regression | - | red | 0.9s | vitest 1 failed \| 5 passed (50) |
| TM-persistence-sender.ts:390-spread1@verify1 | regression | - | red | 1.0s | vitest 1 failed \| 47 passed (50) |
| TM-persistence-sender.ts:390-ternary2@verify1 | regression | - | red | 1.0s | vitest 1 failed \| 47 passed (50) |
| TM-persistence-sender.ts:390-ternary3@verify1 | regression | - | red | 1.0s | vitest 1 failed \| 47 passed (50) |
| TM-persistence-sender.ts:394-candidate1@verify1 | regression | - | red | 1.0s | vitest 1 failed \| 2 passed (50) |
| TM-persistence-sender.ts:395-candidate1@verify1 | regression | - | red | 0.9s | vitest 1 failed \| 2 passed (50) |
| TM-persistence-sender.ts:396-candidate1@verify1 | regression | - | red | 1.0s | vitest 1 failed \| 2 passed (50) |
| TM-persistence-sender.ts:397-spread1@verify1 | regression | - | red | 1.0s | vitest 1 failed \| 2 passed (50) |
| TM-persistence-sender.ts:397-ternary2@verify1 | regression | - | red | 1.0s | vitest 1 failed \| 47 passed (50) |
| TM-persistence-sender.ts:397-ternary3@verify1 | regression | - | red | 1.0s | vitest 1 failed \| 2 passed (50) |
| TM-persistence-sender.ts:428-nullish1@verify1 | regression | - | red | 0.9s | vitest 1 failed (50) |
| TM-persistence-sender.ts:428-nullish2@verify1 | regression | - | red | 1.0s | vitest 1 failed \| 48 passed (50) |
| TM-persistence-sender.ts:429-ternary1@verify1 | regression | - | red | 1.0s | vitest 1 failed \| 48 passed (50) |
| TM-persistence-sender.ts:429-ternary2@verify1 | regression | - | red | 1.0s | vitest 1 failed \| 5 passed (50) |
| TM-persistence-sender.ts:433-if1@verify1 | regression | - | red | 1.0s | vitest 1 failed \| 1 passed (50) |
| TM-persistence-sender.ts:433-and2@verify1 | regression | - | red | 1.0s | vitest 1 failed \| 1 passed (50) |
| TM-persistence-sender.ts:435-and1@verify1 | regression | - | red | 1.0s | vitest 1 failed \| 5 passed (50) |
| TM-persistence-sender.ts:435-and2@verify1 | regression | - | red | 1.0s | vitest 1 failed \| 48 passed (50) |
| TM-persistence-sender.ts:437-if1@verify1 | regression | - | red | 0.9s | vitest 1 failed (50) |
| TM-persistence-sender.ts:440-spread1@verify1 | regression | - | red | 1.0s | vitest 1 failed (50) |
| TM-persistence-sender.ts:440-candidate2@verify1 | regression | - | red | 1.0s | vitest 1 failed \| 2 passed (50) |
| TM-persistence-sender.ts:445-spread1@verify1 | regression | - | red | 1.0s | vitest 1 failed \| 48 passed (50) |
| TM-persistence-sender.ts:445-candidate2@verify1 | regression | - | red | 1.0s | vitest 1 failed \| 48 passed (50) |
| TM-persistence-sender.ts:450-spread1@verify1 | regression | - | red | 1.0s | vitest 1 failed \| 48 passed (50) |
| TM-persistence-sender.ts:451-candidate1@verify1 | regression | - | red | 1.0s | vitest 1 failed \| 48 passed (50) |
| TM-persistence-sender.ts:454-spread1@verify1 | regression | - | red | 1.0s | vitest 1 failed \| 48 passed (50) |
| TM-persistence-sender.ts:454-candidate2@verify1 | regression | - | red | 1.0s | vitest 1 failed \| 48 passed (50) |
| TM-writer.ts:358-if1@verify1 | regression | - | red | 1.9s | vitest 1 failed \| 5 passed (15) |
| TM-writer.ts:365-if1@verify1 | regression | - | red | 1.9s | vitest 1 failed (15) |
| TM-writer.ts:365-and2@verify1 | regression | - | red | 1.9s | vitest 1 failed (15) |
| TM-writer.ts:366-and1@verify1 | regression | - | red | 1.9s | vitest 1 failed (15) |
| TM-writer.ts:367-and1@verify1 | regression | - | red | 2.0s | vitest 1 failed (15) |
| TM-writer.ts:368-and1@verify1 | regression | - | red | 1.9s | vitest 1 failed (15) |
| TM-writer.ts:374-if1@verify1 | regression | - | red | 1.9s | vitest 1 failed \| 1 passed (15) |
| TM-writer.ts:378-if1@verify1 | regression | - | red | 2.0s | vitest 1 failed \| 2 passed (15) |
| TM-writer.ts:378-or2@verify1 | regression | - | red | 1.8s | vitest 1 failed \| 2 passed (15) |
| TM-writer.ts:378-or3@verify1 | regression | - | red | 1.8s | vitest 1 failed \| 2 passed (15) |
| TM-writer.ts:379-if1@verify1 | regression | - | red | 2.0s | vitest 1 failed \| 8 passed (15) |
| TM-writer.ts:379-and2@verify1 | regression | - | red | 1.9s | vitest 1 failed (15) |
| TM-writer.ts:379-and3@verify1 | regression | - | red | 1.9s | vitest 1 failed \| 2 passed (15) |
| TM-writer.ts:385-if1@verify1 | regression | - | red | 1.8s | vitest 1 failed \| 2 passed (15) |
| TM-writer.ts:392-candidate1@verify1 | regression | - | red | 1.9s | vitest 1 failed \| 2 passed (15) |
| TM-writer.ts:393-spread1@verify1 | regression | - | red | 2.0s | vitest 1 failed \| 2 passed (15) |
| TM-writer.ts:394-spread1@verify1 | regression | - | red | 1.9s | vitest 1 failed \| 2 passed (15) |
| TM-writer.ts:393-ternary3@verify1 | regression | - | red | 1.9s | vitest 1 failed \| 2 passed (15) |
| TM-writer.ts:394-ternary3@verify1 | regression | - | red | 1.8s | vitest 1 failed \| 2 passed (15) |
| TM-writer.ts:450-if1@verify1 | regression | - | red | 0.8s | vitest 1 failed \| 4 passed (7) |
| TM-writer.ts:450-and2@verify1 | regression | - | red | 0.7s | vitest 1 failed \| 4 passed (7) |
| TM-writer.ts:450-and3@verify1 | regression | - | red | 0.7s | vitest 1 failed \| 4 passed (7) |
| TM-writer.ts:450-and4@verify1 | regression | - | red | 0.7s | vitest 1 failed \| 4 passed (7) |
| TM-writer.ts:453-nullish1@verify1 | regression | - | red | 0.7s | vitest 1 failed \| 4 passed (7) |
| TM-writer.ts:453-nullish2@verify1 | regression | - | red | 0.7s | vitest 1 failed \| 4 passed (7) |
| TM-writer.ts:457-candidate1@verify1 | regression | - | red | 0.8s | vitest 1 failed \| 4 passed (7) |
| TM-writer.ts:458-candidate1@verify1 | regression | - | red | 0.8s | vitest 1 failed \| 4 passed (7) |
| TM-writer.ts:459-candidate1@verify1 | regression | - | red | 0.7s | vitest 1 failed \| 4 passed (7) |
| TM-writer.ts:461-spread1@verify1 | regression | - | red | 0.8s | vitest 1 failed \| 4 passed (7) |
| TM-writer.ts:464-spread1@verify1 | regression | - | red | 0.7s | vitest 1 failed \| 4 passed (7) |
| TM-writer.ts:465-spread1@verify1 | regression | - | red | 0.7s | vitest 1 failed \| 4 passed (7) |
| TM-writer.ts:468-spread1@verify1 | regression | - | red | 0.7s | vitest 1 failed \| 4 passed (7) |
| TM-writer.ts:471-spread1@verify1 | regression | - | red | 0.7s | vitest 1 failed \| 4 passed (7) |
| TM-writer.ts:474-candidate1@verify1 | regression | - | red | 0.8s | vitest 1 failed \| 4 passed (7) |
| TM-writer.ts:458-nullish2@verify1 | regression | - | red | 0.8s | vitest 1 failed \| 4 passed (7) |
| TM-writer.ts:458-nullish3@verify1 | regression | - | red | 0.8s | vitest 1 failed \| 4 passed (7) |
| TM-writer.ts:460-or1@verify1 | regression | - | red | 0.7s | vitest 1 failed \| 4 passed (7) |
| TM-writer.ts:460-or2@verify1 | regression | - | red | 0.8s | vitest 1 failed \| 4 passed (7) |
| TM-writer.ts:460-and3@verify1 | regression | - | red | 0.7s | vitest 1 failed \| 4 passed (7) |
| TM-writer.ts:460-and4@verify1 | regression | - | red | 0.8s | vitest 1 failed \| 4 passed (7) |
| TM-writer.ts:461-ternary3@verify1 | regression | - | red | 0.7s | vitest 1 failed \| 4 passed (7) |
| TM-writer.ts:464-ternary3@verify1 | regression | - | red | 0.7s | vitest 1 failed \| 4 passed (7) |
| TM-writer.ts:465-ternary3@verify1 | regression | - | red | 0.8s | vitest 1 failed \| 4 passed (7) |
| TM-writer.ts:468-ternary3@verify1 | regression | - | red | 0.8s | vitest 1 failed \| 4 passed (7) |
| TM-writer.ts:471-ternary3@verify1 | regression | - | red | 0.8s | vitest 1 failed \| 4 passed (7) |
| TM-writer.ts:474-or2@verify1 | regression | - | red | 0.8s | vitest 1 failed \| 4 passed (7) |
| TM-writer.ts:474-or3@verify1 | regression | - | red | 0.8s | vitest 1 failed \| 4 passed (7) |
| TM-persistence-receiver.ts:104-if1@verify1 | regression | - | red | 1.8s | vitest 1 failed \| 1 passed (8) |
| TM-persistence-receiver.ts:104-and3@verify1 | regression | - | red | 1.8s | vitest 1 failed \| 1 passed (8) |
