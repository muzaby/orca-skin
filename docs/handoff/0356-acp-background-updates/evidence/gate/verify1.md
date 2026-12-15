# gate 0356 · verify1 — **PASS**

| 항목 | 값 |
|---|---|
| 종류 | verify |
| head · 이번 라운드 기준 | `43356306` · `986558cd` |
| 경과 / 예산 | 85s / 600s |
| 보호 시험 | 6/6 동일 |
| pair | 8/8 통과 |
| 변이 | 60개 — red 60 · green 0 · SKIP 0 |
| 전체 CI | 이 게이트 밖 — GitHub Actions(ci.yml) 결과로 확인한다 |

## 찾은 것

없음

## pair

| pair | level | 결과 | 시간 | 요약 |
|---|---|---|---|---|
| VP-08 | UT | pass | 0.7s | vitest 41 passed (41) |
| VP-09 | UT | pass | 1.3s | vitest 80 passed (80) |
| VP-06 | IT | pass | 1.2s | vitest 20 passed (20) |
| VP-04 | ST | pass | 0.9s | vitest 30 passed (30) |
| VP-01 | AT | pass | 3.3s | vitest 1 passed (1) |
| VP-02 | AT | pass | 0.6s | vitest 3 passed (3) |
| VP-03 | AT | pass | 5.3s | vitest 7 passed | 5 skipped (12) |
| VP-07 | AT | pass | 1.4s | vitest 81 passed (81) |

## 변이

| ID | 출처 | 자리 | 결과 | 시간 | 요약 |
|---|---|---|---|---|---|
| M1 | registered | - | red | 1.1s | vitest 1 failed (11) |
| M2 | registered | - | red | 1.0s | vitest 1 failed (12) |
| M3 | registered | - | red | 1.5s | vitest 1 failed \| 7 passed (11) |
| M4 | registered | - | red | 0.8s | vitest 1 failed (9) |
| TM-acp-content.ts:104-if1 | term | C1 | red | 1.0s | vitest 1 failed (11) |
| TM-acp-content.ts:105-if1 | term | C1 | red | 1.0s | vitest 1 failed (11) |
| TM-acp-content.ts:106-if1 | term | C1 | red | 1.2s | vitest 1 failed (11) |
| TM-acp-content.ts:107-ternary1 | term | C1 | red | 1.1s | vitest 1 failed (11) |
| TM-acp-content.ts:107-ternary2 | term | C1 | red | 1.0s | vitest 1 failed (11) |
| TM-acp-content.ts:110-or1 | term | C2 | red | 1.0s | vitest 1 failed \| 1 passed (11) |
| TM-acp-content.ts:111-or1 | term | C2 | red | 1.0s | vitest 1 failed \| 1 passed (11) |
| TM-acp-content.ts:112-or1 | term | C2 | red | 1.0s | vitest 1 failed \| 1 passed (11) |
| TM-acp-content.ts:113-or1 | term | C2 | red | 1.2s | vitest 1 failed \| 1 passed (11) |
| TM-acp-content.ts:114-or1 | term | C2 | red | 1.0s | vitest 1 failed \| 1 passed (11) |
| TM-acp-content.ts:227-if1 | term | C3 | red | 1.1s | vitest 1 failed (11) |
| TM-acp-content.ts:228-if1 | term | C3 | red | 1.1s | vitest 1 failed (11) |
| TM-acp-content.ts:238-if1 | term | C4 | red | 0.8s | vitest 1 failed (9) |
| TM-acp-content.ts:240-if1 | term | C4 | red | 0.9s | vitest 1 failed \| 3 passed (9) |
| TM-acp-content.ts:240-if2 | term | C4 | red | 0.9s | vitest 1 failed (9) |
| TM-acp-content.ts:241-if1 | term | C4 | red | 0.8s | vitest 1 failed (9) |
| TM-acp-content.ts:241-and2 | term | C4 | red | 0.8s | vitest 1 failed \| 3 passed (9) |
| TM-acp-content.ts:241-and3 | term | C4 | red | 0.8s | vitest 1 failed \| 3 passed (9) |
| TM-acp-content.ts:242-nullish1 | term | C4 | red | 0.9s | vitest 1 failed \| 3 passed (9) |
| TM-acp-content.ts:242-nullish2 | term | C4 | red | 0.9s | vitest 1 failed \| 3 passed (9) |
| TM-acp-content.ts:245-if1 | term | C5 | red | 1.2s | vitest 1 failed \| 1 passed (11) |
| TM-acp-content.ts:245-and2 | term | C5 | red | 1.2s | vitest 1 failed (11) |
| TM-acp-content.ts:245-and3 | term | C5 | red | 1.1s | vitest 1 failed \| 4 passed (11) |
| TM-acp-content.ts:245-or4 | term | C5 | red | 1.1s | vitest 1 failed \| 4 passed (11) |
| TM-acp-content.ts:245-or5 | term | C5 | red | 1.2s | vitest 1 failed \| 4 passed (11) |
| TM-acp-content.ts:247-if1 | term | C5 | red | 1.3s | vitest 1 failed \| 1 passed (11) |
| TM-acp-content.ts:249-if1 | term | C5 | red | 1.3s | vitest 1 failed \| 1 passed (11) |
| TM-acp-content.ts:249-and2 | term | C5 | red | 1.3s | vitest 1 failed \| 5 passed (11) |
| TM-acp-content.ts:249-and3 | term | C5 | red | 1.4s | vitest 1 failed \| 1 passed (11) |
| TM-acp-content.ts:254-if1 | term | C6 | red | 1.4s | vitest 1 failed (12) |
| TM-acp-content.ts:254-if2 | term | C6 | red | 1.4s | vitest 1 failed (12) |
| TM-acp-content.ts:257-if1 | term | C6 | red | 1.2s | vitest 1 failed (12) |
| TM-acp-content.ts:258-if1 | term | C6 | red | 1.2s | vitest 1 failed (12) |
| TM-acp-content.ts:258-if2 | term | C6 | red | 1.6s | vitest 1 failed (12) |
| TM-acp-content.ts:261-if1 | term | C6 | red | 1.4s | vitest 1 failed (12) |
| TM-acp-content.ts:269-if1 | term | C7 | red | 1.1s | vitest 1 failed \| 1 passed (11) |
| TM-acp-content.ts:269-if2 | term | C7 | red | 1.1s | vitest 1 failed \| 1 passed (11) |
| TM-acp-content.ts:270-if1 | term | C7 | red | 1.0s | vitest 1 failed \| 1 passed (11) |
| TM-acp-content.ts:272-nullish1 | term | C7 | red | 1.1s | vitest 1 failed \| 5 passed (11) |
| TM-acp-content.ts:272-nullish2 | term | C7 | red | 1.1s | vitest 1 failed (11) |
| TM-acp-content.ts:273-if1 | term | C7 | red | 1.3s | vitest 1 failed \| 6 passed (11) |
| TM-acp-content.ts:273-if2 | term | C7 | red | 1.0s | vitest 1 failed \| 5 passed (11) |
| TM-acp-content.ts:274-if1 | term | C7 | red | 1.0s | vitest 1 failed \| 6 passed (11) |
| TM-acp-content.ts:275-if1 | term | C7 | red | 1.0s | vitest 1 failed \| 5 passed (11) |
| TM-acp-content.ts:276-if1 | term | C7 | red | 1.1s | vitest 1 failed \| 5 passed (11) |
| TM-acp-content.ts:279-if1 | term | C8 | red | 1.2s | vitest 1 failed (12) |
| TM-acp-content.ts:279-ternary2 | term | C8 | red | 1.3s | vitest 1 failed (12) |
| TM-acp-content.ts:279-ternary3 | term | C8 | red | 1.2s | vitest 1 failed \| 2 passed (12) |
| TM-acp-content.ts:420-if1 | term | C9 | red | 1.2s | vitest 1 failed \| 7 passed (11) |
| TM-acp-content.ts:420-and2 | term | C9 | red | 1.2s | vitest 1 failed \| 7 passed (11) |
| TM-acp-content.ts:420-and3 | term | C9 | red | 1.1s | vitest 1 failed \| 7 passed (11) |
| TM-acp-lifecycle.ts:67-ternary1 | term | C10 | red | 0.8s | Duration  262ms (transform 172ms, setup 169ms, import 0ms, tests 0ms, environment 0ms) |
| TM-acp-lifecycle.ts:67-ternary2 | term | C10 | red | 0.6s | vitest 1 failed \| 1 passed (29) |
| TM-acp-lifecycle.ts:67-spread3 | term | C10 | red | 0.8s | vitest 1 failed \| 1 passed (29) |
| TM-acp-lifecycle.ts:67-candidate4 | term | C10 | red | 0.6s | vitest 1 failed \| 1 passed (29) |
| TM-acp-lifecycle.ts:144-if1 | term | C11 | red | 0.8s | vitest 1 failed \| 21 passed \| 6 skipped (29) |
