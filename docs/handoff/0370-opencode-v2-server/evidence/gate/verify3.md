# gate 0370 · verify3 — **PASS**

| 항목 | 값 |
|---|---|
| 종류 | verify |
| head · 이번 라운드 기준 | `7bc4e6c5` · `1f1e2e77` |
| 경과 / 예산 | 313s / 600s |
| 보호 시험 | 8/8 동일 |
| pair | 9/9 통과 |
| 변이 | 161개 — red 160 · green 0 · SKIP 1 |
| 전체 CI | 이 게이트 밖 — GitHub Actions(ci.yml) 결과로 확인한다 |

## 찾은 것

없음

## pair

| pair | level | 결과 | 시간 | 요약 |
|---|---|---|---|---|
| VP-07 | UT | pass | 2.1s | vitest 19 passed (19) |
| VP-08 | UT | pass | 1.2s | vitest 3 passed (3) |
| VP-09 | UT | pass | 1.0s | vitest 2 passed (2) |
| VP-04 | IT | pass | 2.5s | vitest 21 passed (21) |
| VP-05 | IT | pass | 1.4s | vitest 27 passed (27) |
| VP-06 | IT | pass | 11.7s | node --test fail 0 |
| VP-02 | ST | pass | 1.5s | vitest 25 passed (25) |
| VP-03 | ST | pass | 1.1s | vitest 18 passed | 1 skipped (19) |
| VP-01 | AT | pass | 57.3s | vitest 13 passed (13) |

## 변이

| ID | 출처 | 자리 | 결과 | 시간 | 요약 |
|---|---|---|---|---|---|
| M1 | registered | - | red | 1.2s | vitest 1 failed \| 12 passed (25) |
| M2 | registered | - | red | 1.1s | vitest 1 failed (19) |
| M3 | registered | - | red | 1.3s | vitest 1 failed \| 3 passed (28) |
| M4 | registered | - | red | 1.6s | vitest 1 failed \| 23 passed (28) |
| M5 | registered | - | red | 4.4s | vitest 1 failed \| 12 passed (28) |
| M6 | registered | - | red | 2.8s | vitest 1 failed \| 19 passed (23) |
| M7 | registered | - | red | 4.7s | vitest 1 failed \| 18 passed (23) |
| M8 | registered | - | red | 1.0s | vitest 1 failed \| 10 passed \| 1 skipped (19) |
| M9 | registered | - | red | 1.2s | vitest 1 failed \| 12 passed \| 1 skipped (19) |
| M10 | registered | - | red | 1.1s | vitest 1 failed \| 5 passed \| 1 skipped (19) |
| M11 | registered | - | red | 2.2s | vitest 1 failed \| 8 passed (23) |
| M12 | registered | - | red | 1.2s | vitest 1 failed \| 6 passed (19) |
| M13 | registered | - | red | 1.7s | vitest 1 failed \| 2 passed (23) |
| TM-cli.ts:34-if1@verify2 | regression | - | red | 1.1s | vitest 1 failed \| 3 passed (25) |
| TM-cli.ts:35-or1@verify2 | regression | - | red | 1.1s | vitest 1 failed \| 3 passed (25) |
| TM-cli.ts:35-or2@verify2 | regression | - | red | 1.0s | vitest 1 failed \| 6 passed (25) |
| TM-cli.ts:36-ternary1@verify2 | regression | - | red | 1.1s | vitest 1 failed \| 3 passed (25) |
| TM-cli.ts:36-ternary2@verify2 | regression | - | red | 1.0s | vitest 1 failed \| 3 passed (25) |
| TM-cli.ts:36-and3@verify2 | regression | - | red | 1.1s | vitest 1 failed \| 3 passed (25) |
| TM-cli.ts:36-and4@verify2 | regression | - | red | 1.0s | vitest 1 failed \| 4 passed (25) |
| TM-cli.ts:36-and5@verify2 | regression | - | red | 1.0s | vitest 1 failed \| 3 passed (25) |
| TM-cli.ts:38-ternary1@verify2 | regression | - | red | 1.1s | vitest 1 failed \| 1 passed (25) |
| TM-cli.ts:38-ternary2@verify2 | regression | - | red | 1.1s | vitest 1 failed (25) |
| TM-cli.ts:39-nullish1@verify2 | regression | - | red | 1.0s | vitest 1 failed (25) |
| TM-cli.ts:39-nullish2@verify2 | regression | - | red | 1.1s | vitest 1 failed \| 5 passed (25) |
| TM-cli.ts:41-if1@verify2 | regression | - | red | 1.2s | vitest 1 failed \| 4 passed (25) |
| TM-cli.ts:48-if1@verify2 | regression | - | red | 0.9s | vitest 1 failed (25) |
| TM-cli.ts:68-if1@verify2 | regression | - | red | 1.0s | vitest 1 failed \| 6 passed (25) |
| TM-cli.ts:69-or1@verify2 | regression | - | red | 1.1s | vitest 1 failed \| 21 passed (25) |
| TM-cli.ts:69-or2@verify2 | regression | - | red | 1.2s | vitest 1 failed \| 6 passed (25) |
| TM-cli.ts:90-if1@verify2 | regression | - | red | 1.3s | vitest 1 failed \| 11 passed (25) |
| TM-cli.ts:91-if1@verify2 | regression | - | red | 1.3s | vitest 1 failed \| 14 passed (25) |
| TM-cli.ts:95-or1@verify2 | regression | - | red | 1.0s | vitest 1 failed \| 8 passed (25) |
| TM-cli.ts:95-or2@verify2 | regression | - | red | 1.1s | vitest 1 failed \| 12 passed (25) |
| TM-cli.ts:95-or3@verify2 | regression | - | red | 1.1s | vitest 1 failed \| 13 passed (25) |
| TM-cli.ts:95-ternary4@verify2 | regression | - | red | 1.1s | vitest 1 failed \| 6 passed (25) |
| TM-cli.ts:95-ternary5@verify2 | regression | - | red | 1.1s | vitest 1 failed \| 13 passed (25) |
| TM-cli.ts:96-if1@verify2 | regression | - | red | 1.1s | vitest 1 failed \| 12 passed (25) |
| TM-cli.ts:111-if1@verify2 | regression | - | red | 1.2s | vitest 1 failed \| 23 passed (25) |
| TM-cli.ts:112-ternary1@verify2 | regression | - | red | 1.4s | vitest 1 failed \| 23 passed (25) |
| TM-cli.ts:112-ternary2@verify2 | regression | - | red | 1.7s | vitest 1 failed \| 23 passed (25) |
| TM-cli.ts:113-if1@verify2 | regression | - | red | 1.8s | vitest 1 failed \| 20 passed (25) |
| TM-cli.ts:121-if1@verify2 | regression | - | red | 1.3s | vitest 1 failed \| 17 passed (25) |
| TM-server-profile.ts:44-ternary1@verify2 | regression | - | red | 1.1s | vitest 1 failed \| 16 passed (19) |
| TM-server-profile.ts:44-ternary2@verify2 | regression | - | red | 1.0s | vitest 1 failed \| 16 passed (19) |
| TM-server-profile.ts:49-spread1@verify2 | regression | - | red | 1.2s | vitest 1 failed \| 4 passed (19) |
| TM-server-profile.ts:51-candidate1@verify2 | regression | - | red | 1.1s | vitest 1 failed \| 4 passed (19) |
| TM-server-profile.ts:52-candidate1@verify2 | regression | - | red | 1.2s | vitest 1 failed \| 4 passed (19) |
| TM-server-profile.ts:53-candidate1@verify2 | regression | - | red | 1.1s | vitest 1 failed \| 4 passed (19) |
| TM-server-profile.ts:54-candidate1@verify2 | regression | - | red | 1.1s | vitest 1 failed \| 4 passed (19) |
| TM-server-profile.ts:55-candidate1@verify2 | regression | - | red | 1.1s | vitest 1 failed \| 4 passed (19) |
| TM-server-profile.ts:56-candidate1@verify2 | regression | - | red | 1.1s | vitest 1 failed (19) |
| TM-server-profile.ts:74-spread1@verify2 | regression | - | red | 1.0s | vitest 1 failed \| 7 passed (19) |
| TM-server-profile.ts:74-spread2@verify2 | regression | - | red | 1.0s | vitest 1 failed \| 1 passed (19) |
| TM-server-profile.ts:75-or1@verify2 | regression | - | red | 1.1s | vitest 1 failed \| 2 passed (19) |
| TM-server-profile.ts:75-or2@verify2 | regression | - | red | 1.0s | vitest 1 failed (19) |
| TM-server-profile.ts:80-if1@verify2 | regression | - | red | 1.4s | vitest 1 failed \| 5 passed (19) |
| TM-server-profile.ts:81-if1@verify2 | regression | - | red | 1.0s | vitest 1 failed \| 3 passed (19) |
| TM-server-profile.ts:82-if1@verify2 | regression | - | red | 1.1s | vitest 1 failed \| 1 passed (19) |
| TM-server-profile.ts:83-if1@verify2 | regression | - | red | 1.2s | vitest 1 failed \| 6 passed (19) |
| TM-server-profile.ts:83-or2@verify2 | regression | - | red | 1.3s | vitest 1 failed \| 6 passed (19) |
| TM-server-profile.ts:83-or3@verify2 | regression | - | red | 1.0s | vitest 1 failed \| 9 passed (19) |
| TM-server-profile.ts:85-if1@verify2 | regression | - | red | 1.0s | vitest 1 failed \| 6 passed (19) |
| TM-server-profile.ts:86-if1@verify2 | regression | - | red | 1.0s | vitest 1 failed \| 10 passed (19) |
| TM-server-profile.ts:86-if2@verify2 | regression | - | red | 1.0s | vitest 1 failed \| 2 passed (19) |
| TM-server-profile.ts:87-if1@verify2 | regression | - | red | 1.1s | vitest 1 failed \| 2 passed (19) |
| TM-server-profile.ts:90-ternary1@verify2 | regression | - | red | 1.0s | vitest 1 failed (19) |
| TM-server-profile.ts:90-ternary2@verify2 | regression | - | red | 1.0s | vitest 1 failed \| 1 passed (19) |
| TM-server-profile.ts:91-if1@verify2 | regression | - | red | 1.0s | vitest 1 failed (19) |
| TM-server-profile.ts:93-ternary1@verify2 | regression | - | red | 1.1s | vitest 1 failed \| 6 passed (19) |
| TM-server-profile.ts:93-ternary2@verify2 | regression | - | red | 1.0s | vitest 1 failed \| 10 passed (19) |
| TM-server-profile.ts:110-if1@verify2 | regression | - | red | 1.0s | vitest 1 failed \| 17 passed (19) |
| TM-server.ts:97-and1@verify2 | regression | - | red | 1.1s | vitest 1 failed \| 2 passed \| 25 skipped (28) |
| TM-server.ts:97-and2@verify2 | regression | - | red | 1.2s | vitest 1 failed (28) |
| TM-server.ts:102-nullish1@verify2 | regression | - | red | 1.2s | vitest 1 failed \| 1 passed \| 24 skipped (28) |
| TM-server.ts:102-nullish2@verify2 | regression | - | red | 1.1s | vitest 1 failed \| 2 passed (28) |
| TM-server.ts:103-if1@verify2 | regression | - | red | 1.1s | vitest 1 failed (28) |
| TM-server.ts:110-if1@verify2 | regression | - | red | 1.2s | vitest 1 failed \| 1 passed (28) |
| TM-server.ts:116-if1@verify2 | regression | - | red | 1.5s | vitest 1 failed \| 22 passed (28) |
| TM-server.ts:117-if1@verify2 | regression | - | red | 1.1s | vitest 1 failed \| 6 passed (28) |
| TM-server.ts:125-nullish1@verify2 | regression | - | red | 1.3s | vitest 1 failed \| 5 passed (28) |
| TM-server.ts:125-nullish2@verify2 | regression | - | red | 1.5s | vitest 1 failed \| 3 passed (28) |
| TM-server.ts:129-if1@verify2 | regression | - | red | 1.7s | vitest 1 failed \| 16 passed (28) |
| TM-server.ts:130-if1@verify2 | regression | - | red | 1.1s | vitest 1 failed \| 5 passed (28) |
| TM-server.ts:134-spread1@verify2 | regression | - | red | 1.1s | vitest 1 failed \| 3 passed (28) |
| TM-server.ts:135-candidate1@verify2 | regression | - | red | 1.3s | vitest 1 failed \| 14 passed (28) |
| TM-server.ts:136-if1@verify2 | regression | - | red | 1.5s | vitest 1 failed \| 15 passed (28) |
| TM-server.ts:146-spread1@verify2 | regression | - | red | 2.0s | vitest 1 failed \| 19 passed (28) |
| TM-server.ts:153-spread1@verify2 | regression | - | red | 1.7s | vitest 1 failed \| 22 passed (28) |
| TM-server.ts:161-if1@verify2 | regression | - | red | 1.3s | vitest 1 failed \| 15 passed (28) |
| TM-server.ts:161-and2@verify2 | regression | - | red | 1.3s | vitest 1 failed \| 15 passed (28) |
| TM-server.ts:161-and3@verify2 | regression | - | red | 1.3s | vitest 1 failed \| 14 passed (28) |
| TM-server.ts:161-spread4@verify2 | regression | - | red | 1.2s | vitest 1 failed \| 14 passed (28) |
| TM-server.ts:177-if1@verify2 | regression | - | red | 1.2s | vitest 1 failed \| 8 passed (28) |
| TM-server.ts:206-if1@verify2 | regression | - | red | 1.1s | vitest 1 failed \| 3 passed (28) |
| TM-server.ts:211-spread1@verify2 | regression | - | red | 1.1s | vitest 1 failed \| 3 passed (28) |
| TM-server.ts:211-candidate2@verify2 | regression | - | red | 1.1s | vitest 1 failed \| 3 passed (28) |
| TM-server.ts:255-if1@verify2 | regression | - | red | 1.2s | vitest 1 failed \| 4 passed (28) |
| TM-server.ts:255-or2@verify2 | regression | - | red | 1.1s | vitest 1 failed \| 4 passed (28) |
| TM-server.ts:255-or3@verify2 | regression | - | red | 1.4s | vitest 1 failed \| 20 passed (28) |
| TM-server.ts:272-if1@verify2 | regression | - | red | 1.2s | vitest 1 failed \| 3 passed (28) |
| TM-event-hub.ts:58-if1@verify2 | regression | - | red | 1.9s | vitest 1 failed \| 19 passed (23) |
| TM-event-hub.ts:78-if1@verify2 | regression | - | red | 2.0s | vitest 1 failed \| 15 passed (23) |
| TM-event-hub.ts:78-if2@verify2 | regression | - | red | 4.0s | vitest 1 failed \| 2 passed (23) |
| TM-event-hub.ts:95-spread1@verify2 | regression | - | red | 1.3s | vitest 1 failed \| 2 passed (23) |
| TM-event-hub.ts:97-if1@verify2 | regression | - | red | 1.3s | vitest 1 failed \| 2 passed (23) |
| TM-event-hub.ts:97-or2@verify2 | regression | - | red | 2.1s | vitest 1 failed \| 16 passed (23) |
| TM-event-hub.ts:97-or3@verify2 | regression | - | red | 1.2s | vitest 1 failed \| 2 passed (23) |
| TM-text-feed.ts:45-if1@verify2 | regression | - | red | 2.2s | vitest 1 failed \| 10 passed (23) |
| TM-text-feed.ts:46-if1@verify2 | regression | - | red | 1.4s | vitest 1 failed \| 3 passed (23) |
| TM-text-feed.ts:46-if2@verify2 | regression | - | red | 1.1s | vitest 1 failed \| 21 skipped (23) |
| TM-text-feed.ts:71-if1@verify2 | regression | - | red | 2.9s | vitest 1 failed \| 7 passed (23) |
| TM-text-feed.ts:87-if1@verify2 | regression | - | red | 2.5s | vitest 1 failed \| 7 passed (23) |
| TM-text-feed.ts:91-if1@verify2 | regression | - | red | 5.2s | vitest 1 failed \| 11 passed (23) |
| TM-text-feed.ts:101-if1@verify2 | regression | - | red | 4.0s | vitest 1 failed \| 2 passed (23) |
| TM-text-feed.ts:101-and2@verify2 | regression | - | red | 1.3s | vitest 1 failed \| 2 passed (23) |
| TM-text-feed.ts:101-and3@verify2 | regression | - | red | 1.3s | vitest 1 failed \| 2 passed (23) |
| TM-text-feed.ts:104-if1@verify2 | regression | - | red | 1.3s | vitest 1 failed \| 2 passed (23) |
| TM-text-feed.ts:118-if1@verify2 | regression | - | red | 1.0s | vitest 1 failed \| 21 skipped (23) |
| TM-text-feed.ts:118-if2@verify2 | regression | - | red | 1.1s | vitest 1 failed \| 21 skipped (23) |
| TM-text-feed.ts:119-if1@verify2 | regression | - | red | 1.0s | vitest 1 failed \| 21 skipped (23) |
| TM-text-feed.ts:120-if1@verify2 | regression | - | red | 1.5s | vitest 1 failed \| 3 passed (23) |
| TM-text-feed.ts:120-if2@verify2 | regression | - | red | 1.0s | vitest 1 failed \| 21 skipped (23) |
| TM-text-feed.ts:128-if1@verify2 | regression | - | red | 1.1s | vitest 1 failed \| 21 skipped (23) |
| TM-text-feed.ts:128-spread2@verify2 | regression | - | red | 1.3s | vitest 1 failed \| 2 passed (23) |
| TM-text-feed.ts:128-candidate3@verify2 | regression | - | red | 1.0s | Duration  420ms (transform 356ms, setup 275ms, import 176ms, tests 0ms, environment 0ms) |
| TM-text-feed.ts:128-candidate4@verify2 | regression | - | red | 1.3s | vitest 1 failed \| 2 passed (23) |
| TM-text-feed.ts:133-if1@verify2 | regression | - | red | 1.4s | vitest 1 failed \| 2 passed (23) |
| TM-text-feed.ts:133-if2@verify2 | regression | - | red | 1.1s | vitest 1 failed \| 21 skipped (23) |
| TM-text-feed.ts:134-if1@verify2 | regression | - | red | 1.1s | vitest 1 failed \| 21 skipped (23) |
| TM-text-feed.ts:139-if1@verify2 | regression | - | red | 2.4s | vitest 1 failed \| 9 passed (23) |
| TM-text-feed.ts:139-or2@verify2 | regression | - | red | 2.0s | vitest 1 failed \| 9 passed (23) |
| TM-text-feed.ts:139-or3@verify2 | regression | - | red | 1.8s | vitest 1 failed \| 12 passed (23) |
| TM-folders.ts:22-if1@verify2 | regression | - | red | 0.9s | vitest 1 failed \| 12 passed \| 1 skipped (19) |
| TM-folders.ts:38-and1@verify2 | regression | - | red | 0.9s | vitest 1 failed \| 1 skipped (19) |
| TM-folders.ts:38-and2@verify2 | regression | - | red | 0.9s | vitest 1 failed \| 1 skipped (19) |
| TM-folders.ts:66-or1@verify2 | regression | - | red | 3.9s | vitest 1 failed \| 1 skipped (19) |
| TM-folders.ts:66-or2@verify2 | regression | - | red | 1.0s | vitest 1 failed \| 8 passed \| 1 skipped (19) |
| TM-folders.ts:69-if1@verify2 | regression | - | red | 1.0s | vitest 1 failed \| 1 skipped (19) |
| TM-folders.ts:69-and2@verify2 | regression | - | red | 0.9s | vitest 1 failed \| 9 passed \| 1 skipped (19) |
| TM-folders.ts:69-and3@verify2 | regression | - | red | 4.1s | vitest 1 failed \| 1 skipped (19) |
| TM-folders.ts:71-if1@verify2 | regression | - | red | 1.1s | vitest 1 failed \| 8 passed \| 1 skipped (19) |
| TM-folders.ts:71-or2@verify2 | regression | - | red | 1.0s | vitest 1 failed \| 9 passed \| 1 skipped (19) |
| TM-folders.ts:71-or3@verify2 | regression | - | red | 1.0s | vitest 1 failed \| 8 passed \| 1 skipped (19) |
| TM-folders.ts:90-if1@verify2 | regression | - | SKIP | - | old 원문 없음 |
| TM-folders.ts:99-if1@verify2 | regression | - | red | 1.0s | vitest 1 failed \| 10 passed \| 1 skipped (19) |
| TM-folders.ts:101-if1@verify2 | regression | - | red | 1.0s | vitest 1 failed \| 10 passed \| 1 skipped (19) |
| TM-folders.ts:130-ternary1@verify2 | regression | - | red | 1.0s | vitest 1 failed \| 4 passed \| 1 skipped (19) |
| TM-folders.ts:130-ternary2@verify2 | regression | - | red | 1.0s | vitest 1 failed \| 5 passed \| 1 skipped (19) |
| TM-folders.ts:137-if1@verify2 | regression | - | red | 1.0s | vitest 1 failed \| 17 passed \| 1 skipped (19) |
| TM-folders.ts:153-if1@verify2 | regression | - | red | 1.0s | vitest 1 failed \| 10 passed \| 1 skipped (19) |
| TM-folders.ts:166-if1@verify2 | regression | - | red | 1.0s | vitest 1 failed \| 1 skipped (19) |
| TM-folders.ts:168-if1@verify2 | regression | - | red | 1.0s | vitest 1 failed \| 6 passed \| 1 skipped (19) |
| TM-registry.ts:82-if1@verify2 | regression | - | red | 1.1s | vitest 1 failed \| 13 passed \| 19 skipped (35) |
| TM-registry.ts:82-and2@verify2 | regression | - | red | 1.0s | vitest 1 failed \| 13 passed \| 19 skipped (35) |
| TM-registry.ts:82-and3@verify2 | regression | - | red | 1.0s | vitest 1 failed \| 34 passed (35) |
| TM-registry.ts:82-and4@verify2 | regression | - | red | 1.0s | vitest 1 failed \| 15 passed \| 19 skipped (35) |
| TM-event-hub.ts:54-if1@verify2 | regression | - | red | 4.0s | vitest 1 failed \| 2 passed (23) |
| TM-folders.ts:104-if1 | term | C6 | red | 1.0s | vitest 1 failed \| 1 skipped (19) |
| TM-folders.ts:114-if1 | term | C6 | red | 1.0s | vitest 1 failed \| 10 passed \| 1 skipped (19) |
| TM-folders.ts:116-if1 | term | C6 | red | 1.0s | vitest 1 failed \| 10 passed \| 1 skipped (19) |
