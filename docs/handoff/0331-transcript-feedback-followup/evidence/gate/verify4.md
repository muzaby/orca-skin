# gate 0331 · verify4 — **PASS**

| 항목 | 값 |
|---|---|
| 종류 | verify |
| head · 이번 라운드 기준 | `cc0231ee` · `16e66bb1` |
| 경과 / 예산 | 116s / 600s |
| 보호 시험 | 1/1 동일 |
| pair | 5/5 통과 |
| 변이 | 25개 — red 25 · green 0 · SKIP 0 |
| 전체 CI | 이 게이트 밖 — GitHub Actions(ci.yml) 결과로 확인한다 |

## 찾은 것

없음

## pair

| pair | level | 결과 | 시간 | 요약 |
|---|---|---|---|---|
| UT-transcript | UT | pass | 17.9s | vitest 2934 passed (2934) |
| UT-electron-judges | UT | pass | 0.6s | node --test fail 0 |
| IT-history-compute | IT | pass | 7.4s | vitest 405 passed (405) |
| IT-D035-alias | IT | pass | 0.5s | node --test fail 0 |
| AT-transcript | AT | pass | 10.6s | vitest 354 passed (354) |

## 변이

| ID | 출처 | 자리 | 결과 | 시간 | 요약 |
|---|---|---|---|---|---|
| G-D10-bom-all | registered | - | red | 2.0s | vitest 3 failed \| 2223 passed (2226) |
| G-D5-kind | registered | - | red | 2.6s | vitest 1 failed \| 52 passed (53) |
| G-D2-floor | registered | - | red | 2.9s | vitest 1 failed \| 2 passed (3) |
| G-D8-unit | registered | - | red | 2.5s | vitest 3 failed (3) |
| G-D32-cooldown | registered | - | red | 2.5s | vitest 1 failed \| 52 passed (53) |
| G-D35-alias | registered | - | red | 0.5s | node --test fail 2 · D-035 resolves the entity decoder without document (serve); D-035 resolves the entity decoder without document (build); renderer entity decoder (0331 D-035) |
| R7-E2-4 | registered | - | red | 1.6s | vitest 1 failed \| 40 passed (41) |
| R7-E3-cached | registered | - | red | 2.3s | vitest 1 failed \| 16 passed (17) |
| R7-E3-leave1 | registered | - | red | 2.2s | vitest 1 failed \| 50 passed (51) |
| R7-E3-failedskip | registered | - | red | 2.5s | vitest 1 failed \| 16 passed (17) |
| R7-E3-spinner | registered | - | red | 2.2s | vitest 1 failed \| 16 passed (17) |
| R7-E3-claude | registered | - | red | 2.0s | vitest 1 failed \| 4 passed (5) |
| R7-E3-oc | registered | - | red | 2.8s | vitest 1 failed \| 7 passed (8) |
| R7-E3-user | registered | - | red | 2.3s | vitest 1 failed \| 3 passed (4) |
| R7-E4-height | registered | - | red | 0.8s | vitest 1 failed \| 1 passed (2) |
| R7-E5-head2 | registered | - | red | 0.8s | vitest 1 failed \| 1 passed (2) |
| R7-E5-gate | registered | - | red | 1.1s | vitest 2 failed \| 6 passed (8) |
| R7-E5-settle1 | registered | - | red | 1.0s | vitest 1 failed \| 7 passed (8) |
| R7-E5-settle2 | registered | - | red | 1.1s | vitest 1 failed \| 7 passed (8) |
| R7-E5-settle3 | registered | - | red | 0.9s | vitest 1 failed \| 7 passed (8) |
| R7-E5-commit | registered | - | red | 1.0s | vitest 1 failed \| 7 passed (8) |
| R7-E5-store-unit | registered | - | red | 2.3s | vitest 1 failed \| 50 passed (51) |
| R7-E7-4a | registered | - | red | 2.8s | vitest 1 failed \| 2 passed (3) |
| R7-E7-4c | registered | - | red | 2.8s | vitest 1 failed \| 2 passed (3) |
| R7-E7-4d | registered | - | red | 3.1s | vitest 1 failed \| 2 passed (3) |
