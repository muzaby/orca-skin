# gate 0378 · verify3 — **PASS**

| 항목 | 값 |
|---|---|
| 종류 | verify |
| head · 이번 라운드 기준 | `12c504fb` · `4835090a` |
| 경과 / 예산 | 285s / 600s |
| 보호 시험 | 23/23 동일 |
| pair | 11/11 통과 |
| 변이 | 122개 — red 106 · green 0 · SKIP 16 |
| 전체 CI | 이 게이트 밖 — GitHub Actions(ci.yml) 결과로 확인한다 |

## 찾은 것

없음

## pair

| pair | level | 결과 | 시간 | 요약 |
|---|---|---|---|---|
| VP-04 | UT | pass | 9.0s | vitest 209 passed (209) |
| VP-10 | UT | pass | 4.2s | vitest 68 passed (68) |
| VP-11 | UT | pass | 1.5s | vitest 51 passed (51) |
| VP-03 | IT | pass | 1.6s | vitest 6 passed (6) |
| VP-06 | IT | pass | 6.8s | node --test fail 0 |
| VP-09 | IT | pass | 1.5s | vitest 11 passed (11) |
| VP-02 | ST | pass | 3.9s | vitest 11 passed (11) |
| VP-05 | ST | pass | 6.4s | vitest 187 passed | 1 skipped (188) |
| VP-08 | ST | pass | 10.9s | vitest 18 passed (18) |
| VP-01 | AT | pass | 35.3s | vitest 43 passed | 42 skipped (85) |
| VP-07 | AT | pass | 14.2s | vitest 12 passed (12) |

## 변이

| ID | 출처 | 자리 | 결과 | 시간 | 요약 |
|---|---|---|---|---|---|
| M1 | registered | - | red | 2.5s | vitest 1 failed \| 9 passed \| 153 skipped (190) |
| M2 | registered | - | red | 1.1s | vitest 1 failed \| 1 passed \| 185 skipped (190) |
| M3 | registered | - | red | 2.3s | vitest 1 failed \| 6 passed \| 153 skipped (190) |
| M4 | registered | - | red | 2.1s | vitest 1 failed \| 153 skipped (190) |
| M5 | registered | - | red | 1.4s | vitest 1 failed \| 7 passed \| 153 skipped (190) |
| M6 | registered | - | red | 1.4s | vitest 1 failed \| 7 passed \| 153 skipped (190) |
| M7 | registered | - | red | 2.2s | vitest 1 failed \| 17 passed \| 153 skipped (190) |
| M9 | registered | - | red | 2.2s | vitest 1 failed \| 3 passed \| 183 skipped (190) |
| M10 | registered | - | red | 1.3s | vitest 1 failed \| 4 passed \| 183 skipped (190) |
| M11 | registered | - | red | 1.4s | vitest 1 failed \| 5 passed \| 183 skipped (190) |
| M12 | registered | - | red | 3.6s | vitest 1 failed (6) |
| M19 | registered | - | red | 3.6s | vitest 1 failed \| 8 passed \| 37 skipped (46) |
| M24 | registered | - | red | 1.4s | vitest 1 failed \| 3 passed \| 168 skipped (190) |
| M25 | registered | - | red | 1.6s | vitest 1 failed \| 6 passed \| 168 skipped (190) |
| M26 | registered | - | red | 2.5s | vitest 1 failed \| 6 passed \| 168 skipped (190) |
| M27 | registered | - | red | 2.1s | vitest 1 failed \| 12 passed \| 168 skipped (190) |
| M28 | registered | - | red | 2.1s | vitest 1 failed \| 15 passed \| 168 skipped (190) |
| M30 | registered | - | red | 1.9s | vitest 1 failed \| 9 passed \| 168 skipped (190) |
| M31 | registered | - | red | 1.4s | vitest 1 failed \| 3 passed \| 168 skipped (190) |
| M32 | registered | - | red | 2.5s | vitest 1 failed \| 4 passed \| 168 skipped (190) |
| M33 | registered | - | red | 0.7s | vitest 1 failed \| 7 passed (22) |
| M34 | registered | - | red | 0.7s | vitest 1 failed \| 7 passed (22) |
| M35 | registered | - | red | 1.2s | vitest 1 failed \| 8 passed \| 178 skipped (190) |
| M36 | registered | - | red | 1.5s | vitest 1 failed \| 3 passed \| 42 skipped (46) |
| M37 | registered | - | red | 0.7s | vitest 1 failed (22) |
| M39 | registered | - | red | 0.7s | vitest 1 failed \| 13 passed (18) |
| M41 | registered | - | red | 0.7s | vitest 1 failed \| 12 passed (18) |
| M43 | registered | - | red | 0.7s | vitest 1 failed \| 8 passed (18) |
| M44 | registered | - | red | 3.4s | vitest 1 failed \| 20 passed \| 153 skipped (190) |
| M45 | registered | - | red | 2.5s | vitest 1 failed \| 6 passed \| 176 skipped (190) |
| M46 | registered | - | red | 2.1s | vitest 1 failed \| 176 skipped (190) |
| M47 | registered | - | red | 1.3s | vitest 1 failed \| 8 passed \| 17 skipped (33) |
| M48 | registered | - | red | 1.3s | vitest 1 failed \| 7 passed \| 17 skipped (33) |
| M49 | registered | - | red | 1.3s | vitest 1 failed \| 2 passed \| 187 skipped (190) |
| M51 | registered | - | red | 2.3s | vitest 1 failed \| 16 passed \| 153 skipped (190) |
| M53 | registered | - | red | 2.2s | vitest 1 failed \| 14 passed \| 153 skipped (190) |
| M55 | registered | - | red | 1.3s | vitest 1 failed \| 42 skipped (46) |
| M56 | registered | - | red | 2.0s | vitest 1 failed \| 5 passed \| 37 skipped (46) |
| M58 | registered | - | red | 1.9s | vitest 1 failed \| 9 passed \| 168 skipped (190) |
| M61 | registered | - | red | 2.4s | vitest 1 failed \| 5 passed \| 182 skipped (190) |
| M1@verify2 | regression | - | SKIP | - | old 원문 없음 |
| M2@verify2 | regression | - | SKIP | - | old 원문 없음 |
| M8@verify2 | regression | - | SKIP | - | old 원문 없음 |
| TM-session.ts:753-if1@verify2 | regression | - | SKIP | - | old 원문 없음 |
| TM-session.ts:753-and2@verify2 | regression | - | SKIP | - | old 원문 없음 |
| TM-session.ts:753-and3@verify2 | regression | - | SKIP | - | old 원문 없음 |
| TM-session.ts:790-and1@verify2 | regression | - | SKIP | - | old 원문 없음 |
| TM-session.ts:790-and2@verify2 | regression | - | SKIP | - | old 원문 없음 |
| TM-session.ts:790-and3@verify2 | regression | - | SKIP | - | old 원문 없음 |
| TM-session.ts:790-and4@verify2 | regression | - | SKIP | - | old 원문 없음 |
| TM-session.ts:790-and5@verify2 | regression | - | SKIP | - | old 원문 없음 |
| TM-session.ts:794-if1@verify2 | regression | - | SKIP | - | old 원문 없음 |
| TM-session.ts:794-if2@verify2 | regression | - | SKIP | - | old 원문 없음 |
| TM-session.ts:794-and3@verify2 | regression | - | SKIP | - | old 원문 없음 |
| TM-session.ts:794-and4@verify2 | regression | - | SKIP | - | old 원문 없음 |
| TM-session.ts:806-if1@verify2 | regression | - | SKIP | - | old 원문 없음 |
| TM-session.ts:215-if1 | term | C1 | red | 1.2s | vitest 1 failed \| 185 skipped (190) |
| TM-session.ts:795-if1 | term | C4 | red | 1.2s | vitest 1 failed \| 1 passed \| 182 skipped (190) |
| TM-session.ts:795-or2 | term | C4 | red | 1.2s | vitest 1 failed \| 1 passed \| 182 skipped (190) |
| TM-session.ts:795-or3 | term | C4 | red | 2.2s | vitest 1 failed \| 3 passed \| 182 skipped (190) |
| TM-session.ts:795-or4 | term | C4 | red | 1.3s | vitest 1 failed \| 4 passed \| 182 skipped (190) |
| TM-session.ts:795-or5 | term | C4 | red | 1.2s | vitest 1 failed \| 1 passed \| 182 skipped (190) |
| TM-instructions.ts:57-ternary1 | term | C5 | red | 0.7s | vitest 1 failed (18) |
| TM-instructions.ts:57-ternary2 | term | C5 | red | 0.7s | vitest 1 failed (18) |
| TM-instructions.ts:60-and1 | term | C5 | red | 0.7s | vitest 1 failed (18) |
| TM-instructions.ts:60-and2 | term | C5 | red | 0.7s | vitest 1 failed (18) |
| TM-instructions.ts:60-and3 | term | C5 | red | 0.7s | vitest 1 failed \| 7 passed (18) |
| TM-instructions.ts:66-if1 | term | C5 | red | 0.7s | vitest 1 failed (18) |
| TM-instructions.ts:68-and1 | term | C5 | red | 0.7s | vitest 1 failed (18) |
| TM-instructions.ts:68-and2 | term | C5 | red | 0.7s | vitest 1 failed (18) |
| TM-session.ts:841-and1 | term | C6 | red | 1.8s | vitest 1 failed \| 10 passed \| 153 skipped (190) |
| TM-session.ts:841-and2 | term | C6 | red | 1.3s | vitest 1 failed \| 5 passed \| 153 skipped (190) |
| TM-session.ts:841-and3 | term | C6 | red | 1.4s | vitest 1 failed \| 6 passed \| 153 skipped (190) |
| TM-session.ts:841-and4 | term | C6 | red | 2.6s | vitest 1 failed \| 18 passed \| 153 skipped (190) |
| TM-session.ts:841-and5 | term | C6 | red | 1.1s | vitest 1 failed \| 1 passed \| 153 skipped (190) |
| TM-session.ts:848-if1 | term | C6 | red | 2.1s | vitest 1 failed \| 153 skipped (190) |
| TM-session.ts:860-if1 | term | C7 | red | 1.4s | vitest 1 failed \| 7 passed \| 153 skipped (190) |
| TM-channel.ts:342-ternary1 | term | C10 | red | 3.6s | vitest 1 failed \| 8 passed \| 37 skipped (46) |
| TM-channel.ts:342-ternary2 | term | C10 | red | 1.5s | vitest 1 failed \| 2 passed \| 37 skipped (46) |
| TM-session.ts:1178-ternary1 | term | C12 | red | 2.1s | vitest 1 failed \| 168 skipped (190) |
| TM-session.ts:1178-ternary2 | term | C12 | red | 1.2s | vitest 1 failed \| 1 passed \| 168 skipped (190) |
| TM-session.ts:1179-if1 | term | C12 | red | 2.1s | vitest 1 failed \| 168 skipped (190) |
| TM-session.ts:822-if1 | term | C13 | red | 1.2s | vitest 1 failed \| 2 passed \| 185 skipped (190) |
| TM-session.ts:1005-ternary1 | term | C14 | red | 2.5s | vitest 1 failed \| 5 passed \| 168 skipped (190) |
| TM-session.ts:1005-ternary2 | term | C14 | red | 1.4s | vitest 1 failed \| 3 passed \| 168 skipped (190) |
| TM-session.ts:1009-if1 | term | C14 | red | 2.2s | vitest 1 failed \| 2 passed \| 168 skipped (190) |
| TM-approval.ts:123-if1 | term | C15 | red | 0.7s | vitest 1 failed \| 7 passed (22) |
| TM-approval.ts:123-and2 | term | C15 | red | 0.7s | vitest 1 failed \| 21 passed (22) |
| TM-approval.ts:123-and3 | term | C15 | red | 0.7s | vitest 1 failed \| 21 passed (22) |
| TM-approval.ts:148-if1 | term | C16 | red | 0.7s | vitest 1 failed \| 8 passed (22) |
| TM-instructions.ts:33-nullish1 | term | C18 | red | 0.7s | vitest 1 failed \| 8 passed (18) |
| TM-instructions.ts:33-nullish2 | term | C18 | red | 0.7s | vitest 1 failed (18) |
| TM-instructions.ts:35-nullish1 | term | C18 | red | 0.7s | vitest 1 failed \| 8 passed (18) |
| TM-instructions.ts:35-nullish2 | term | C18 | red | 0.7s | vitest 1 failed (18) |
| TM-instructions.ts:92-and1 | term | C19 | red | 0.7s | vitest 1 failed \| 7 passed (18) |
| TM-instructions.ts:92-and2 | term | C19 | red | 0.7s | vitest 1 failed \| 5 passed (18) |
| TM-instructions.ts:92-or3 | term | C19 | red | 0.7s | vitest 1 failed (18) |
| TM-instructions.ts:92-or4 | term | C19 | red | 0.7s | vitest 1 failed \| 6 passed (18) |
| TM-instructions.ts:94-nullish1 | term | C19 | red | 0.7s | vitest 1 failed \| 2 passed (18) |
| TM-instructions.ts:94-nullish2 | term | C19 | red | 0.7s | vitest 1 failed (18) |
| TM-instructions.ts:95-if1 | term | C19 | red | 0.7s | vitest 1 failed (18) |
| TM-instructions.ts:107-spread1 | term | C20 | red | 0.7s | vitest 1 failed \| 12 passed (18) |
| TM-instructions.ts:118-if1 | term | C20 | red | 0.7s | vitest 1 failed \| 5 passed (18) |
| TM-instructions.ts:134-if1 | term | C21 | red | 0.7s | vitest 1 failed (18) |
| TM-instructions.ts:155-if1 | term | C21 | red | 0.7s | vitest 1 failed (18) |
| TM-policy.ts:72-if1 | term | C22 | red | 1.2s | vitest 1 failed \| 9 passed \| 17 skipped (33) |
| TM-policy.ts:80-and1 | term | C22 | red | 0.9s | vitest 1 failed \| 17 skipped (33) |
| TM-policy.ts:80-and2 | term | C22 | red | 0.9s | vitest 1 failed \| 1 passed \| 17 skipped (33) |
| TM-policy.ts:98-nullish1 | term | C23 | red | 1.2s | vitest 1 failed \| 8 passed \| 17 skipped (33) |
| TM-policy.ts:98-nullish2 | term | C23 | red | 1.2s | vitest 1 failed \| 5 passed \| 17 skipped (33) |
| TM-policy.ts:105-if1 | term | C23 | red | 1.2s | vitest 1 failed \| 8 passed \| 17 skipped (33) |
| TM-policy.ts:116-and1 | term | C24 | red | 1.9s | vitest 1 failed \| 2 passed \| 17 skipped (33) |
| TM-policy.ts:116-and2 | term | C24 | red | 2.1s | vitest 1 failed \| 3 passed \| 17 skipped (33) |
| TM-policy.ts:122-if1 | term | C24 | red | 1.2s | vitest 1 failed \| 3 passed \| 17 skipped (33) |
| TM-session.ts:223-if1 | term | C25 | red | 1.2s | vitest 1 failed \| 4 passed \| 185 skipped (190) |
| TM-session.ts:223-and2 | term | C25 | red | 1.2s | vitest 1 failed \| 3 passed \| 185 skipped (190) |
| TM-session.ts:223-and3 | term | C25 | red | 1.1s | vitest 1 failed \| 185 skipped (190) |
| TM-session.ts:903-if1 | term | C26 | red | 2.5s | vitest 1 failed \| 12 passed \| 176 skipped (190) |
| TM-channel.ts:211-if1 | term | C27 | red | 1.2s | vitest 1 failed \| 37 skipped (46) |
| TM-session.ts:1197-if1 | term | C28 | red | 2.1s | vitest 1 failed \| 153 skipped (190) |
| TM-session.ts:1215-if1 | term | C29 | red | 2.1s | vitest 1 failed \| 15 passed \| 168 skipped (190) |
| TM-session.ts:1218-if1 | term | C29 | red | 1.1s | vitest 1 failed \| 168 skipped (190) |
