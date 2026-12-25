# gate 0349 · verify1 — **PASS**

| 항목 | 값 |
|---|---|
| 종류 | verify |
| head · 이번 라운드 기준 | `70b4e669` · `5d594861` |
| 경과 / 예산 | 3s / 600s |
| 보호 시험 | 2/2 동일 |
| pair | 5/5 통과 |
| 변이 | 16개 — red 16 · green 0 · SKIP 0 |
| 전체 CI | 이 게이트 밖 — GitHub Actions(ci.yml) 결과로 확인한다 |

## 찾은 것

없음

## pair

| pair | level | 결과 | 시간 | 요약 |
|---|---|---|---|---|
| VP-03 | UT | pass | 0.1s | node --test fail 0 |
| VP-04 | UT | pass | 0.2s | node --test fail 0 |
| VP-02 | IT | pass | 0.6s | node --test fail 0 |
| VP-05 | IT | pass | 0.5s | vitest 3 passed | 1 expected fail (4) |
| VP-01 | AT | pass | 0.1s | node --test fail 0 |

## 변이

| ID | 출처 | 자리 | 결과 | 시간 | 요약 |
|---|---|---|---|---|---|
| TM-test-pools.mjs:104-if1 | term | C1 | red | 0.1s | node --test fail 3 · 크기·수정 시각이 같은 파일은 다시 읽지 않는다 — 지난 분류를 그대로 쓴다; 시험 풀 분류 캐시 (0349 AT-01); 맞으면 그 표를 돌려준다 |
| TM-test-pools.mjs:104-and2 | term | C1 | red | 0.1s | node --test fail 1 · version 2 → {}; 0349 칸 2 — 빈 캐시 조건 |
| TM-test-pools.mjs:104-and3 | term | C1 | red | 0.1s | node --test fail 2 · 분류 규칙의 지문이 다르면 모든 파일을 다시 가른다; 시험 풀 분류 캐시 (0349 AT-01); rules 다름 → {} |
| TM-test-pools.mjs:104-and4 | term | C1 | red | 0.1s | node --test fail 3 · files 가 null → {}; files 가 배열 → {}; files 가 문자열 → {} |
| TM-test-pools.mjs:112-and1 | term | C1 | red | 0.1s | node --test fail 9 · 크기·수정 시각이 같은 파일은 다시 읽지 않는다 — 지난 분류를 그대로 쓴다; 수정 시각만 또는 크기만 바뀐 파일은 다시 가른다; 분류 규칙의 지문이 다르면 모든 파일을 다시 가른다 |
| TM-test-pools.mjs:112-and2 | term | C1 | red | 0.1s | node --test fail 2 · files 가 null → {}; 0349 칸 2 — 빈 캐시 조건; 항목 null → false |
| TM-test-pools.mjs:112-and3 | term | C1 | red | 0.1s | node --test fail 1 · files 가 배열 → {}; 0349 칸 2 — 빈 캐시 조건 |
| TM-test-pools.mjs:117-and1 | term | C1 | red | 0.1s | node --test fail 9 · 크기·수정 시각이 같은 파일은 다시 읽지 않는다 — 지난 분류를 그대로 쓴다; 수정 시각만 또는 크기만 바뀐 파일은 다시 가른다; 분류 규칙의 지문이 다르면 모든 파일을 다시 가른다 |
| TM-test-pools.mjs:118-and1 | term | C1 | red | 0.1s | node --test fail 2 · 수정 시각만 또는 크기만 바뀐 파일은 다시 가른다; 시험 풀 분류 캐시 (0349 AT-01); 크기만 다름 → false |
| TM-test-pools.mjs:119-and1 | term | C1 | red | 0.1s | node --test fail 2 · 수정 시각만 또는 크기만 바뀐 파일은 다시 가른다; 시험 풀 분류 캐시 (0349 AT-01); 시각만 다름 → false |
| TM-test-pools.mjs:120-and1 | term | C1 | red | 0.1s | node --test fail 1 · 사유가 배열이 아님 → false; 0349 칸 3 — 항목 재사용 |
| TM-test-pools.mjs:166-if1 | term | C1 | red | 0.1s | node --test fail 2 · 크기·수정 시각이 같은 파일은 다시 읽지 않는다 — 지난 분류를 그대로 쓴다; 시험 풀 분류 캐시 (0349 AT-01); 바뀐 것 없는 두 번째 실행은 캐시 파일을 다시 쓰지 않는다 |
| TM-test-pools.mjs:166-if2 | term | C1 | red | 0.1s | node --test fail 7 · 크기·수정 시각이 같은 파일은 다시 읽지 않는다 — 지난 분류를 그대로 쓴다; 수정 시각만 또는 크기만 바뀐 파일은 다시 가른다; 분류 규칙의 지문이 다르면 모든 파일을 다시 가른다 |
| TM-test-pools.mjs:172-ternary1 | term | C1 | red | 0.1s | node --test fail 4 · 크기·수정 시각이 같은 파일은 다시 읽지 않는다 — 지난 분류를 그대로 쓴다; 수정 시각만 또는 크기만 바뀐 파일은 다시 가른다; 캐시를 쓸 수 없어도 분류는 그대로 돌려준다 |
| TM-test-pools.mjs:172-ternary2 | term | C1 | red | 0.1s | node --test fail 6 · 크기·수정 시각이 같은 파일은 다시 읽지 않는다 — 지난 분류를 그대로 쓴다; 수정 시각만 또는 크기만 바뀐 파일은 다시 가른다; 분류 규칙의 지문이 다르면 모든 파일을 다시 가른다 |
| TM-test-pools.mjs:175-if1 | term | C1 | red | 0.1s | node --test fail 5 · 크기·수정 시각이 같은 파일은 다시 읽지 않는다 — 지난 분류를 그대로 쓴다; 분류 규칙의 지문이 다르면 모든 파일을 다시 가른다; 읽을 수 없는 캐시는 없는 것으로 본다 — 소스로 가르고 캐시를 다시 쓴다 |
