# gate 0364 · verify4 — **PASS**

| 항목 | 값 |
|---|---|
| 종류 | verify |
| head · 이번 라운드 기준 | `5f1b89f6` · `7fdc53cb` |
| 경과 / 예산 | 492s / 600s |
| 보호 시험 | 33/33 동일 |
| pair | 16/16 통과 |
| 변이 | 194개 — red 194 · green 0 · SKIP 0 |
| 전체 CI | 이 게이트 밖 — GitHub Actions(ci.yml) 결과로 확인한다 |

## 찾은 것

없음

## pair

| pair | level | 결과 | 시간 | 요약 |
|---|---|---|---|---|
| VP-04 | UT | pass | 2.3s | vitest 50 passed (50) |
| VP-05 | UT | pass | 7.3s | vitest 225 passed (225) |
| VP-09 | UT | pass | 4.6s | vitest 179 passed (179) |
| VP-10 | UT | pass | 3.7s | vitest 159 passed (159) |
| VP-01 | IT | pass | 2.5s | vitest 12 passed (12) |
| VP-02 | IT | pass | 2.1s | vitest 13 passed (13) |
| VP-03 | IT | pass | 1.8s | vitest 19 passed (19) |
| VP-08 | IT | pass | 1.9s | vitest 35 passed (35) |
| VP-11 | IT | pass | 12.4s | vitest 272 passed (272) |
| VP-15 | IT | pass | 33.6s | vitest 374 passed (374) |
| VP-16 | IT | pass | 7.6s | check-ui-thread: OK |
| VP-06 | ST | pass | 1.6s | vitest 19 passed (19) |
| VP-07 | ST | pass | 1.5s | vitest 30 passed (30) |
| VP-12 | AT | pass | 4.6s | vitest 49 passed (49) |
| VP-13 | AT | pass | 2.2s | vitest 6 passed (6) |
| VP-14 | AT | pass | 1.1s | vitest 6 passed (6) |

## 변이

| ID | 출처 | 자리 | 결과 | 시간 | 요약 |
|---|---|---|---|---|---|
| M1 | registered | - | red | 1.7s | vitest 1 failed \| 12 passed (50) |
| M2 | registered | - | red | 2.0s | vitest 1 failed (19) |
| M3 | registered | - | red | 2.2s | vitest 1 failed \| 8 passed (13) |
| M4 | registered | - | red | 2.0s | vitest 1 failed \| 23 passed (30) |
| M5 | registered | - | red | 1.9s | vitest 1 failed \| 3 passed (30) |
| M6 | registered | - | red | 1.7s | vitest 1 failed (30) |
| M7 | registered | - | red | 1.5s | vitest 1 failed \| 12 passed (35) |
| M8 | registered | - | red | 1.2s | vitest 1 failed (6) |
| M9 | registered | - | red | 1.7s | vitest 1 failed \| 5 passed (19) |
| M10 | registered | - | red | 2.3s | vitest 1 failed \| 10 passed (13) |
| TM-session-facts.ts:75-ternary1@verify3 | regression | - | red | 1.8s | vitest 1 failed (50) |
| TM-session-facts.ts:75-ternary2@verify3 | regression | - | red | 1.6s | vitest 1 failed \| 15 passed (50) |
| TM-session-facts.ts:75-and3@verify3 | regression | - | red | 2.1s | Duration  1.08s (transform 220ms, setup 178ms, import 0ms, tests 0ms, environment 0ms) |
| TM-session-facts.ts:75-and4@verify3 | regression | - | red | 1.7s | vitest 1 failed \| 15 passed (50) |
| TM-session-facts.ts:84-ternary1@verify3 | regression | - | red | 1.8s | vitest 1 failed \| 16 passed (50) |
| TM-session-facts.ts:84-ternary2@verify3 | regression | - | red | 1.9s | vitest 1 failed \| 16 passed (50) |
| TM-session-facts.ts:85-if1@verify3 | regression | - | red | 1.7s | vitest 1 failed \| 16 passed (50) |
| TM-session-facts.ts:85-spread2@verify3 | regression | - | red | 1.8s | vitest 1 failed \| 16 passed (50) |
| TM-session-facts.ts:85-candidate3@verify3 | regression | - | red | 1.4s | vitest 1 failed \| 16 passed (50) |
| TM-session-facts.ts:87-ternary1@verify3 | regression | - | red | 1.7s | vitest 1 failed \| 16 passed (50) |
| TM-session-facts.ts:87-ternary2@verify3 | regression | - | red | 1.5s | vitest 1 failed \| 16 passed (50) |
| TM-session-facts.ts:87-and3@verify3 | regression | - | red | 1.6s | vitest 1 failed \| 16 passed (50) |
| TM-session-facts.ts:87-and4@verify3 | regression | - | red | 1.5s | vitest 1 failed \| 16 passed (50) |
| TM-session-facts.ts:90-ternary1@verify3 | regression | - | red | 1.9s | vitest 1 failed \| 16 passed (50) |
| TM-session-facts.ts:90-ternary2@verify3 | regression | - | red | 1.5s | vitest 1 failed \| 16 passed (50) |
| TM-session-facts.ts:90-spread3@verify3 | regression | - | red | 1.7s | vitest 1 failed \| 16 passed (50) |
| TM-session-facts.ts:90-candidate4@verify3 | regression | - | red | 1.5s | vitest 1 failed \| 16 passed (50) |
| TM-session-facts.ts:146-if1@verify3 | regression | - | red | 1.8s | vitest 1 failed \| 22 passed (50) |
| TM-session-facts.ts:146-or2@verify3 | regression | - | red | 1.8s | vitest 1 failed \| 22 passed (50) |
| TM-session-facts.ts:146-or3@verify3 | regression | - | red | 1.6s | vitest 1 failed \| 22 passed (50) |
| TM-session-facts.ts:148-if1@verify3 | regression | - | red | 1.8s | vitest 1 failed \| 23 passed (50) |
| TM-session-facts.ts:148-ternary2@verify3 | regression | - | red | 1.7s | vitest 1 failed \| 23 passed (50) |
| TM-session-facts.ts:148-ternary3@verify3 | regression | - | red | 1.5s | vitest 1 failed \| 23 passed (50) |
| TM-session-facts.ts:149-if1@verify3 | regression | - | red | 1.7s | vitest 1 failed \| 22 passed (50) |
| TM-session-facts.ts:149-or2@verify3 | regression | - | red | 1.4s | vitest 1 failed \| 22 passed (50) |
| TM-session-facts.ts:149-or3@verify3 | regression | - | red | 1.3s | vitest 1 failed \| 22 passed (50) |
| TM-session-facts.ts:151-nullish1@verify3 | regression | - | red | 1.3s | vitest 1 failed \| 20 passed (50) |
| TM-session-facts.ts:152-nullish1@verify3 | regression | - | red | 1.7s | vitest 1 failed \| 21 passed (50) |
| TM-session-facts.ts:152-ternary2@verify3 | regression | - | red | 1.8s | vitest 1 failed \| 21 passed (50) |
| TM-session-facts.ts:152-ternary3@verify3 | regression | - | red | 1.7s | vitest 1 failed \| 21 passed (50) |
| TM-session-facts.ts:155-nullish1@verify3 | regression | - | red | 1.5s | vitest 1 failed \| 21 passed (50) |
| TM-session-facts.ts:155-nullish2@verify3 | regression | - | red | 1.8s | vitest 1 failed \| 21 passed (50) |
| TM-session-facts.ts:159-if1@verify3 | regression | - | red | 1.7s | vitest 1 failed \| 21 passed (50) |
| TM-session-facts.ts:162-candidate1@verify3 | regression | - | red | 2.0s | vitest 1 failed \| 20 passed (50) |
| TM-session-facts.ts:163-spread1@verify3 | regression | - | red | 1.7s | vitest 1 failed \| 20 passed (50) |
| TM-session-facts.ts:164-spread1@verify3 | regression | - | red | 1.5s | vitest 1 failed \| 20 passed (50) |
| TM-session-facts.ts:164-ternary2@verify3 | regression | - | red | 1.6s | vitest 1 failed \| 20 passed (50) |
| TM-session-facts.ts:164-ternary3@verify3 | regression | - | red | 1.8s | vitest 1 failed \| 20 passed (50) |
| TM-session-facts.ts:205-ternary1@verify3 | regression | - | red | 1.7s | vitest 1 failed \| 26 passed (50) |
| TM-session-facts.ts:205-ternary2@verify3 | regression | - | red | 1.6s | vitest 1 failed \| 26 passed (50) |
| TM-session-facts.ts:205-and3@verify3 | regression | - | red | 1.6s | vitest 1 failed \| 29 passed (50) |
| TM-session-facts.ts:205-and4@verify3 | regression | - | red | 1.7s | vitest 1 failed \| 29 passed (50) |
| TM-session-facts.ts:205-and5@verify3 | regression | - | red | 1.7s | vitest 1 failed \| 26 passed (50) |
| TM-session-facts.ts:211-ternary1@verify3 | regression | - | red | 1.7s | vitest 1 failed \| 26 passed (50) |
| TM-session-facts.ts:211-ternary2@verify3 | regression | - | red | 1.6s | vitest 1 failed \| 26 passed (50) |
| TM-session-facts.ts:211-and3@verify3 | regression | - | red | 1.7s | vitest 1 failed \| 29 passed (50) |
| TM-session-facts.ts:211-and4@verify3 | regression | - | red | 1.6s | vitest 1 failed \| 26 passed (50) |
| TM-session-facts.ts:268-and1@verify3 | regression | - | red | 1.6s | vitest 1 failed \| 32 passed (50) |
| TM-session-facts.ts:269-and1@verify3 | regression | - | red | 1.8s | vitest 1 failed \| 32 passed (50) |
| TM-session-facts.ts:269-or2@verify3 | regression | - | red | 1.8s | vitest 1 failed \| 32 passed (50) |
| TM-session-facts.ts:269-or3@verify3 | regression | - | red | 1.6s | vitest 1 failed \| 32 passed (50) |
| TM-session-facts.ts:281-if1@verify3 | regression | - | red | 1.9s | vitest 1 failed \| 42 passed (50) |
| TM-session-facts.ts:281-or2@verify3 | regression | - | red | 1.8s | vitest 1 failed \| 46 passed (50) |
| TM-session-facts.ts:281-or3@verify3 | regression | - | red | 1.9s | vitest 1 failed \| 42 passed (50) |
| TM-session-facts.ts:282-if1@verify3 | regression | - | red | 1.8s | vitest 1 failed \| 36 passed (50) |
| TM-session-facts.ts:283-if1@verify3 | regression | - | red | 1.7s | vitest 1 failed \| 37 passed (50) |
| TM-session-facts.ts:285-or1@verify3 | regression | - | red | 1.8s | vitest 1 failed \| 33 passed (50) |
| TM-session-facts.ts:286-or1@verify3 | regression | - | red | 2.0s | vitest 1 failed \| 38 passed (50) |
| TM-session-facts.ts:286-and2@verify3 | regression | - | red | 1.9s | vitest 1 failed \| 44 passed (50) |
| TM-session-facts.ts:286-and3@verify3 | regression | - | red | 2.0s | vitest 1 failed \| 43 passed (50) |
| TM-session-facts.ts:293-or1@verify3 | regression | - | red | 2.0s | vitest 1 failed \| 48 passed (50) |
| TM-session-facts.ts:294-or1@verify3 | regression | - | red | 1.8s | vitest 1 failed \| 48 passed (50) |
| TM-session-facts.ts:295-or1@verify3 | regression | - | red | 1.8s | vitest 1 failed \| 48 passed (50) |
| TM-acp-lifecycle.ts:67-if1@verify3 | regression | - | red | 2.5s | vitest 1 failed \| 1 passed (12) |
| TM-acp-lifecycle.ts:67-and2@verify3 | regression | - | red | 2.5s | vitest 1 failed (12) |
| TM-acp-lifecycle.ts:67-and3@verify3 | regression | - | red | 3.1s | vitest 1 failed \| 3 passed (12) |
| TM-acp-lifecycle.ts:250-if1@verify3 | regression | - | red | 2.6s | vitest 1 failed \| 5 passed (12) |
| TM-channel.ts:271-if1@verify3 | regression | - | red | 2.3s | vitest 1 failed \| 8 passed (13) |
| TM-channel.ts:271-if2@verify3 | regression | - | red | 3.3s | vitest 1 failed (13) |
| TM-channel.ts:834-and1@verify3 | regression | - | red | 1.9s | vitest 1 failed (13) |
| TM-channel.ts:835-and1@verify3 | regression | - | red | 3.2s | vitest 1 failed (13) |
| TM-channel.ts:836-and1@verify3 | regression | - | red | 3.3s | vitest 1 failed (13) |
| TM-channel.ts:836-or2@verify3 | regression | - | red | 3.4s | vitest 1 failed (13) |
| TM-channel.ts:836-or3@verify3 | regression | - | red | 3.5s | vitest 1 failed \| 6 passed (13) |
| TM-channel.ts:838-ternary1@verify3 | regression | - | red | 3.3s | vitest 1 failed (13) |
| TM-channel.ts:838-ternary2@verify3 | regression | - | red | 3.1s | vitest 1 failed (13) |
| TM-channel.ts:839-ternary1@verify3 | regression | - | red | 2.3s | vitest 1 failed (13) |
| TM-channel.ts:839-ternary2@verify3 | regression | - | red | 2.6s | vitest 1 failed \| 6 passed (13) |
| TM-channel.ts:859-ternary1@verify3 | regression | - | red | 3.3s | vitest 1 failed (13) |
| TM-channel.ts:859-ternary2@verify3 | regression | - | red | 3.1s | vitest 1 failed \| 6 passed (13) |
| TM-channel.ts:861-ternary1@verify3 | regression | - | red | 1.4s | Duration  563ms (transform 262ms, setup 163ms, import 0ms, tests 0ms, environment 0ms) |
| TM-channel.ts:861-ternary2@verify3 | regression | - | red | 3.2s | vitest 1 failed \| 6 passed (13) |
| TM-channel.ts:870-if1@verify3 | regression | - | red | 3.3s | vitest 1 failed (13) |
| TM-channel.ts:870-if2@verify3 | regression | - | red | 3.4s | vitest 1 failed (13) |
| TM-channel.ts:888-if1@verify3 | regression | - | red | 2.1s | vitest 1 failed \| 1 passed (13) |
| TM-session-runtime.ts:176-if1@verify3 | regression | - | red | 2.4s | vitest 1 failed \| 10 passed (19) |
| TM-session-runtime.ts:177-and1@verify3 | regression | - | red | 2.2s | vitest 1 failed \| 8 passed (19) |
| TM-session-runtime.ts:177-and2@verify3 | regression | - | red | 2.2s | vitest 1 failed \| 8 passed (19) |
| TM-session-runtime.ts:943-ternary1@verify3 | regression | - | red | 1.9s | vitest 1 failed \| 3 passed (19) |
| TM-session-runtime.ts:943-ternary2@verify3 | regression | - | red | 1.8s | vitest 1 failed (19) |
| TM-session-runtime.ts:945-if1@verify3 | regression | - | red | 2.8s | vitest 1 failed \| 3 passed (19) |
| TM-session-runtime.ts:965-if1@verify3 | regression | - | red | 1.9s | vitest 1 failed \| 10 passed (19) |
| TM-session-runtime.ts:970-if1@verify3 | regression | - | red | 1.9s | vitest 1 failed \| 6 passed (19) |
| TM-session-runtime.ts:978-if1@verify3 | regression | - | red | 1.8s | vitest 1 failed \| 8 passed (19) |
| TM-session-runtime.ts:978-if2@verify3 | regression | - | red | 1.9s | vitest 1 failed (19) |
| TM-session-runtime.ts:979-if1@verify3 | regression | - | red | 2.9s | vitest 1 failed (19) |
| TM-session-runtime.ts:979-if2@verify3 | regression | - | red | 2.1s | vitest 1 failed (19) |
| TM-session-runtime.ts:981-if1@verify3 | regression | - | red | 2.9s | vitest 1 failed (19) |
| TM-session-runtime.ts:984-and1@verify3 | regression | - | red | 2.0s | vitest 1 failed \| 4 passed (19) |
| TM-session-runtime.ts:984-and2@verify3 | regression | - | red | 1.8s | vitest 1 failed \| 1 passed (19) |
| TM-session-runtime.ts:993-if1@verify3 | regression | - | red | 1.8s | vitest 1 failed (19) |
| TM-session-runtime.ts:998-if1@verify3 | regression | - | red | 2.2s | vitest 1 failed \| 8 passed (19) |
| TM-session-runtime.ts:998-or2@verify3 | regression | - | red | 2.1s | vitest 1 failed \| 8 passed (19) |
| TM-session-runtime.ts:998-or3@verify3 | regression | - | red | 1.8s | vitest 1 failed \| 8 passed (19) |
| TM-session-runtime.ts:999-if1@verify3 | regression | - | red | 1.9s | vitest 1 failed \| 9 passed (19) |
| TM-session-runtime.ts:999-if2@verify3 | regression | - | red | 2.2s | vitest 1 failed \| 8 passed (19) |
| TM-session-runtime.ts:1004-if1@verify3 | regression | - | red | 2.2s | vitest 1 failed \| 8 passed (19) |
| TM-session-runtime.ts:1241-if1@verify3 | regression | - | red | 2.3s | vitest 1 failed \| 14 passed (19) |
| TM-session-runtime.ts:1251-or1@verify3 | regression | - | red | 3.3s | vitest 1 failed (19) |
| TM-session-runtime.ts:1251-or2@verify3 | regression | - | red | 2.1s | vitest 1 failed \| 4 passed (19) |
| TM-turn-coordinator.ts:442-if1@verify3 | regression | - | red | 2.1s | vitest 1 failed (30) |
| TM-turn-coordinator.ts:443-and1@verify3 | regression | - | red | 2.9s | vitest 1 failed (30) |
| TM-turn-coordinator.ts:443-and2@verify3 | regression | - | red | 2.1s | vitest 1 failed (30) |
| TM-turn-coordinator.ts:446-ternary1@verify3 | regression | - | red | 2.0s | vitest 1 failed (30) |
| TM-turn-coordinator.ts:446-ternary2@verify3 | regression | - | red | 1.6s | vitest 1 failed \| 19 passed (30) |
| TM-turn-coordinator.ts:446-and3@verify3 | regression | - | red | 1.6s | vitest 1 failed (30) |
| TM-turn-coordinator.ts:447-and1@verify3 | regression | - | red | 1.8s | vitest 1 failed \| 2 passed (30) |
| TM-turn-coordinator.ts:448-and1@verify3 | regression | - | red | 1.6s | vitest 1 failed \| 22 passed (30) |
| TM-turn-coordinator.ts:446-or4@verify3 | regression | - | red | 1.5s | vitest 1 failed \| 22 passed (30) |
| TM-turn-coordinator.ts:446-or5@verify3 | regression | - | red | 1.9s | vitest 1 failed \| 19 passed (30) |
| TM-turn-coordinator.ts:448-and2@verify3 | regression | - | red | 2.2s | vitest 1 failed \| 24 passed (30) |
| TM-turn-coordinator.ts:448-and3@verify3 | regression | - | red | 2.2s | vitest 1 failed \| 19 passed (30) |
| TM-turn-coordinator.ts:448-and4@verify3 | regression | - | red | 2.2s | vitest 1 failed \| 21 passed (30) |
| TM-turn-coordinator.ts:452-or1@verify3 | regression | - | red | 2.1s | vitest 1 failed \| 23 passed (30) |
| TM-turn-coordinator.ts:452-or2@verify3 | regression | - | red | 1.7s | vitest 1 failed (30) |
| TM-turn-coordinator.ts:452-and3@verify3 | regression | - | red | 1.7s | vitest 1 failed (30) |
| TM-turn-coordinator.ts:452-and4@verify3 | regression | - | red | 1.8s | vitest 1 failed \| 1 passed (30) |
| TM-turn-coordinator.ts:454-if1@verify3 | regression | - | red | 3.2s | vitest 1 failed \| 5 passed (30) |
| TM-turn-coordinator.ts:457-if1@verify3 | regression | - | red | 1.9s | vitest 1 failed \| 3 passed (30) |
| TM-turn-coordinator.ts:512-if1@verify3 | regression | - | red | 1.8s | vitest 1 failed (30) |
| TM-turn-coordinator.ts:519-if1@verify3 | regression | - | red | 1.9s | vitest 1 failed (30) |
| TM-turn-coordinator.ts:519-and2@verify3 | regression | - | red | 2.0s | vitest 1 failed \| 29 passed (30) |
| TM-turn-coordinator.ts:519-and3@verify3 | regression | - | red | 2.0s | vitest 1 failed \| 29 passed (30) |
| TM-turn-coordinator.ts:519-and4@verify3 | regression | - | red | 2.0s | vitest 1 failed \| 29 passed (30) |
| TM-turn-coordinator.ts:519-or5@verify3 | regression | - | red | 2.0s | vitest 1 failed (30) |
| TM-turn-coordinator.ts:519-or6@verify3 | regression | - | red | 2.0s | vitest 1 failed \| 29 passed (30) |
| TM-turn-coordinator.ts:550-if1@verify3 | regression | - | red | 1.8s | vitest 1 failed (30) |
| TM-turn-coordinator.ts:550-or2@verify3 | regression | - | red | 1.9s | vitest 1 failed \| 20 passed (30) |
| TM-turn-coordinator.ts:550-or3@verify3 | regression | - | red | 1.9s | vitest 1 failed \| 19 passed (30) |
| TM-turn-coordinator.ts:551-if1@verify3 | regression | - | red | 1.6s | vitest 1 failed \| 23 passed (30) |
| TM-turn-coordinator.ts:557-if1@verify3 | regression | - | red | 1.9s | vitest 1 failed \| 19 passed (30) |
| TM-turn-coordinator.ts:558-if1@verify3 | regression | - | red | 2.0s | vitest 1 failed \| 17 passed (30) |
| TM-settle.ts:153-if1@verify3 | regression | - | red | 1.9s | vitest 1 failed \| 3 passed (30) |
| TM-settle.ts:155-spread1@verify3 | regression | - | red | 2.1s | vitest 1 failed \| 3 passed (30) |
| TM-settle.ts:155-candidate2@verify3 | regression | - | red | 1.7s | vitest 1 failed \| 3 passed (30) |
| TM-persistence-sender.ts:144-if1@verify3 | regression | - | red | 1.7s | vitest 1 failed \| 1 passed (35) |
| TM-persistence-sender.ts:145-if1@verify3 | regression | - | red | 1.9s | vitest 1 failed \| 9 passed (35) |
| TM-persistence-sender.ts:157-if1@verify3 | regression | - | red | 1.8s | vitest 1 failed \| 10 passed (35) |
| TM-persistence-sender.ts:159-ternary1@verify3 | regression | - | red | 1.6s | vitest 1 failed \| 1 passed (35) |
| TM-persistence-sender.ts:159-ternary2@verify3 | regression | - | red | 2.0s | vitest 1 failed \| 1 passed (35) |
| TM-persistence-sender.ts:304-if1@verify3 | regression | - | red | 1.6s | vitest 1 failed \| 1 passed (35) |
| TM-persistence-sender.ts:307-nullish1@verify3 | regression | - | red | 1.7s | vitest 1 failed \| 1 passed (35) |
| TM-persistence-sender.ts:307-nullish2@verify3 | regression | - | red | 1.6s | vitest 1 failed (35) |
| TM-persistence-sender.ts:308-if1@verify3 | regression | - | red | 1.7s | vitest 1 failed \| 1 passed (35) |
| TM-persistence-sender.ts:308-and2@verify3 | regression | - | red | 1.7s | vitest 1 failed (35) |
| TM-persistence-sender.ts:308-and3@verify3 | regression | - | red | 1.9s | vitest 1 failed \| 1 passed (35) |
| TM-persistence-sender.ts:310-if1@verify3 | regression | - | red | 1.7s | vitest 1 failed \| 12 passed (35) |
| TM-persistence-sender.ts:310-and2@verify3 | regression | - | red | 1.6s | vitest 1 failed \| 16 passed (35) |
| TM-persistence-sender.ts:311-and1@verify3 | regression | - | red | 1.8s | vitest 1 failed \| 18 passed (35) |
| TM-persistence-sender.ts:312-and1@verify3 | regression | - | red | 1.8s | vitest 1 failed \| 20 passed (35) |
| TM-persistence-sender.ts:313-and1@verify3 | regression | - | red | 1.5s | vitest 1 failed \| 19 passed (35) |
| TM-persistence-sender.ts:314-and1@verify3 | regression | - | red | 1.6s | vitest 1 failed \| 12 passed (35) |
| TM-persistence-sender.ts:360-if1@verify3 | regression | - | red | 1.7s | vitest 1 failed \| 1 passed (35) |
| TM-persistence-sender.ts:360-or2@verify3 | regression | - | red | 1.4s | vitest 1 failed \| 1 passed (35) |
| TM-persistence-sender.ts:360-or3@verify3 | regression | - | red | 1.7s | vitest 1 failed \| 3 passed (35) |
| TM-persistence-sender.ts:360-and4@verify3 | regression | - | red | 1.7s | vitest 1 failed (35) |
| TM-persistence-sender.ts:360-and5@verify3 | regression | - | red | 1.8s | vitest 1 failed \| 11 passed (35) |
| TM-persistence-sender.ts:456-spread1@verify3 | regression | - | red | 1.7s | vitest 1 failed \| 11 passed (35) |
| TM-persistence-sender.ts:457-candidate1@verify3 | regression | - | red | 1.7s | vitest 1 failed \| 11 passed (35) |
| TM-persistence-sender.ts:458-spread1@verify3 | regression | - | red | 1.6s | vitest 1 failed \| 12 passed (35) |
| TM-persistence-sender.ts:458-ternary2@verify3 | regression | - | red | 1.5s | vitest 1 failed \| 16 passed (35) |
| TM-persistence-sender.ts:458-ternary3@verify3 | regression | - | red | 1.8s | vitest 1 failed \| 12 passed (35) |
| TM-wire-log.ts:40-if1@verify3 | regression | - | red | 1.3s | vitest 1 failed (6) |
| TM-wire-log.ts:55-if1@verify3 | regression | - | red | 1.2s | vitest 1 failed \| 1 passed (6) |
| TM-wire-log.ts:55-if2@verify3 | regression | - | red | 1.5s | vitest 1 failed \| 1 passed (6) |
| TM-wire-log.ts:56-if1@verify3 | regression | - | red | 1.1s | vitest 1 failed \| 1 passed (6) |
| TM-wire-log.ts:57-if1@verify3 | regression | - | red | 1.1s | vitest 1 failed \| 1 passed (6) |
| TM-channel.ts:876-if1@verify3 | regression | - | red | 2.1s | vitest 1 failed (13) |
| TM-channel.ts:876-or2@verify3 | regression | - | red | 2.3s | vitest 1 failed (13) |
| TM-channel.ts:876-or3@verify3 | regression | - | red | 2.3s | vitest 1 failed \| 5 passed (13) |
| TM-persistence-sender.ts:344-if1@verify3 | regression | - | red | 2.0s | vitest 1 failed \| 12 passed (35) |
| TM-persistence-sender.ts:344-nullish2@verify3 | regression | - | red | 1.7s | vitest 1 failed \| 12 passed (35) |
| TM-persistence-sender.ts:344-nullish3@verify3 | regression | - | red | 1.8s | vitest 1 failed \| 13 passed (35) |
| TM-acp-signals.ts:86-if1 | term | C24 | red | 2.2s | vitest 1 failed \| 3 passed (13) |
