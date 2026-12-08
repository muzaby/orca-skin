# gate 0341 · verify2 — **PASS**

| 항목 | 값 |
|---|---|
| 종류 | verify |
| head · 이번 라운드 기준 | `70540721` · `0a8f2322` |
| 경과 / 예산 | 423s / 600s |
| 보호 시험 | 4/4 동일 |
| pair | 12/12 통과 |
| 변이 | 109개 — red 105 · green 0 · SKIP 4 |
| 전체 CI | 이 게이트 밖 — GitHub Actions(ci.yml) 결과로 확인한다 |

## 찾은 것

없음

## pair

| pair | level | 결과 | 시간 | 요약 |
|---|---|---|---|---|
| VP-04 | UT | pass | 0.9s | node --test fail 0 |
| VP-05 | UT | pass | 2.0s | node --test fail 0 |
| VP-06 | UT | pass | 4.6s | vitest 113 passed (113) |
| VP-07 | UT | pass | 14.4s | vitest 484 passed (484) |
| VP-08 | UT | pass | 5.1s | vitest 137 passed (137) |
| VP-09 | UT | pass | 5.8s | vitest 199 passed (199) |
| VP-10 | UT | pass | 7.9s | vitest 191 passed (191) |
| VP-11 | IT | pass | 9.6s | node --test fail 0 |
| VP-03 | IT | pass | 4.3s | node --test fail 0 |
| VP-12 | IT | pass | 16.6s | [product-naming] OK — 3090파일 · 허용 7항목 |
| VP-02 | ST | pass | 1.4s | node --test fail 0 |
| VP-01 | AT | pass | 23.7s | node --test fail 0 |

## 변이

| ID | 출처 | 자리 | 결과 | 시간 | 요약 |
|---|---|---|---|---|---|
| M1 | registered | - | red | 1.0s | vitest 1 failed (1) |
| M2 | registered | - | red | 1.6s | vitest 1 failed (1) |
| M3 | registered | - | red | 1.9s | vitest 1 failed \| 2 passed (3) |
| M4 | registered | - | red | 1.3s | vitest 1 failed \| 1 passed (2) |
| M5 | registered | - | red | 1.0s | vitest 1 failed (1) |
| M6 | registered | - | red | 1.5s | vitest 1 failed (1) |
| M7 | registered | - | red | 1.2s | vitest 7 failed \| 4 passed (11) |
| M8 | registered | - | red | 1.1s | vitest 4 failed (4) |
| M9 | registered | - | red | 1.1s | vitest 8 failed \| 1 passed (9) |
| M10 | registered | - | red | 1.1s | vitest 9 failed \| 1 passed (10) |
| M11 | registered | - | red | 1.5s | node --test fail 5 · 시험 본문의 교차 읽기(swallowed readFileSync)는 red 이고 실패 문구에 src/agent/app/agent-host/entry.ts 가 있다; 시험 본문의 교차 읽기(default fs.readFileSync)는 red 이고 실패 문구에 src/agent/app/a |
| M12 | registered | - | red | 1.5s | node --test fail 1 · after-all.test.ts — 시험 본문 밖의 교차 읽기도 그 파일을 red 로 만든다; 실행 중 소스 읽기 가드 — 실제 vitest 설정 |
| M13 | registered | - | red | 1.6s | node --test fail 8 · 시험 본문의 교차 읽기(swallowed readFileSync)는 red 이고 실패 문구에 src/agent/app/agent-host/entry.ts 가 있다; 시험 본문의 교차 읽기(default fs.readFileSync)는 red 이고 실패 문구에 src/agent/app/a |
| M14 | registered | - | red | 1.4s | node --test fail 9 · 시험 본문의 교차 읽기(named readFileSync)는 red 이고 실패 문구에 src/agent/app/agent-host/entry.ts 가 있다; 시험 본문의 교차 읽기(swallowed readFileSync)는 red 이고 실패 문구에 src/agent/app/agent- |
| M15 | registered | - | red | 1.4s | node --test fail 9 · 시험 본문의 교차 읽기(named readFileSync)는 red 이고 실패 문구에 src/agent/app/agent-host/entry.ts 가 있다; 시험 본문의 교차 읽기(swallowed readFileSync)는 red 이고 실패 문구에 src/agent/app/agent- |
| TM-ui-thread-rules.mjs:335-if1@verify1 | regression | - | red | 1.1s | node --test fail 1 · Windows 구분자와 ./ ../ 를 정리한다; judgeSourceRead · testSubjectOf · normalizeTestPath — 순수부 |
| TM-ui-thread-rules.mjs:335-or2@verify1 | regression | - | red | 1.1s | node --test fail 1 · Windows 구분자와 ./ ../ 를 정리한다; judgeSourceRead · testSubjectOf · normalizeTestPath — 순수부 |
| TM-ui-thread-rules.mjs:335-or3@verify1 | regression | - | red | 0.9s | node --test fail 1 · Windows 구분자와 ./ ../ 를 정리한다; judgeSourceRead · testSubjectOf · normalizeTestPath — 순수부 |
| TM-ui-thread-rules.mjs:336-if1@verify1 | regression | - | red | 0.8s | node --test fail 2 · Windows 구분자와 ./ ../ 를 정리한다; 읽은 경로는 Windows 구분자·../ 로 와도 같은 판정이다; judgeSourceRead · testSubjectOf · normalizeTestPath — 순수부 |
| TM-ui-thread-rules.mjs:336-if2@verify1 | regression | - | red | 0.9s | node --test fail 87 · main 시험이 main 를 import → 허용; main 시험이 agent 를 import → 위반; main 시험이 data 를 import → 위반 |
| TM-ui-thread-rules.mjs:336-and3@verify1 | regression | - | red | 0.9s | node --test fail 87 · main 시험이 main 를 import → 허용; main 시험이 agent 를 import → 위반; main 시험이 data 를 import → 위반 |
| TM-ui-thread-rules.mjs:336-and4@verify1 | regression | - | red | 0.9s | node --test fail 1 · Windows 구분자와 ./ ../ 를 정리한다; judgeSourceRead · testSubjectOf · normalizeTestPath — 순수부 |
| TM-ui-thread-rules.mjs:336-and5@verify1 | regression | - | red | 0.9s | node --test fail 1 · Windows 구분자와 ./ ../ 를 정리한다; judgeSourceRead · testSubjectOf · normalizeTestPath — 순수부 |
| TM-ui-thread-rules.mjs:345-ternary1@verify1 | regression | - | red | 0.8s | node --test fail 9 · 실행 주체 자리 밖의 시험 파일은 파일 위반(줄 0)이다; 규칙 칸 — 시험 파일 자리; 시험 파일의 주체는 src/<주체>/ 일 때만 있다 |
| TM-ui-thread-rules.mjs:345-ternary2@verify1 | regression | - | red | 0.9s | node --test fail 86 · main 시험이 main 를 import → 허용; main 시험이 agent 를 import → 위반; main 시험이 data 를 import → 위반 |
| TM-ui-thread-rules.mjs:345-and3@verify1 | regression | - | red | 0.9s | node --test fail 9 · 실행 주체 자리 밖의 시험 파일은 파일 위반(줄 0)이다; 규칙 칸 — 시험 파일 자리; 시험 파일의 주체는 src/<주체>/ 일 때만 있다 |
| TM-ui-thread-rules.mjs:345-and4@verify1 | regression | - | red | 0.9s | node --test fail 2 · 실행 주체 자리 밖의 시험 파일은 파일 위반(줄 0)이다; 규칙 칸 — 시험 파일 자리; 시험 파일의 주체는 src/<주체>/ 일 때만 있다 |
| TM-ui-thread-rules.mjs:356-if1@verify1 | regression | - | red | 0.9s | node --test fail 3 · 주체가 없는 시험 파일(정책·통합·scripts)은 무엇을 읽어도 판정하지 않는다; judgeSourceRead · testSubjectOf · normalizeTestPath — 순수부; scripts/policy/p.test.ts 가 src/agent/app/context.ts 를  |
| TM-ui-thread-rules.mjs:358-if1@verify1 | regression | - | red | 0.9s | node --test fail 27 · main 시험이 node 를 import → 허용; main 시험이 shared 를 import → 허용; agent 시험이 node 를 import → 허용 |
| TM-ui-thread-rules.mjs:358-or2@verify1 | regression | - | red | 1.0s | node --test fail 7 · src 자체와 앱 루트를 가리키는 new URL 은 판정하지 않는다; src 밖(scripts · 앱 루트 파일 · 패키지 · node:)은 허용이다; 규칙 칸 — src 자체·그 조상·src 밖은 허용 |
| TM-ui-thread-rules.mjs:358-or3@verify1 | regression | - | red | 1.0s | node --test fail 21 · main 시험이 node 를 import → 허용; main 시험이 shared 를 import → 허용; agent 시험이 node 를 import → 허용 |
| TM-ui-thread-rules.mjs:359-ternary1@verify1 | regression | - | red | 0.9s | node --test fail 1 · 대상이 주체면 `실행 주체`, 주체가 아닌 src 영역이면 `주체가 아닌` 으로 말한다; judgeSourceRead · testSubjectOf · normalizeTestPath — 순수부 |
| TM-ui-thread-rules.mjs:359-ternary2@verify1 | regression | - | red | 0.9s | node --test fail 1 · 대상이 주체면 `실행 주체`, 주체가 아닌 src 영역이면 `주체가 아닌` 으로 말한다; judgeSourceRead · testSubjectOf · normalizeTestPath — 순수부 |
| TM-check-ui-thread.mjs:179-if1@verify1 | regression | - | SKIP | - | old 원문 없음 |
| TM-check-ui-thread.mjs:181-if1@verify1 | regression | - | red | 4.6s | node --test fail 1 · node_modules 아래는 훑지 않는다; 규칙 칸 — 시험 파일 자리 |
| TM-check-ui-thread.mjs:183-if1@verify1 | regression | - | SKIP | - | old 원문 없음 |
| TM-check-ui-thread.mjs:183-if2@verify1 | regression | - | SKIP | - | old 원문 없음 |
| TM-check-ui-thread.mjs:184-if1@verify1 | regression | - | SKIP | - | old 원문 없음 |
| TM-check-ui-thread.mjs:193-if1@verify1 | regression | - | red | 1.0s | node --test fail 75 · main 시험이 main 를 import → 허용; main 시험이 agent 를 import → 위반; main 시험이 data 를 import → 위반 |
| TM-check-ui-thread.mjs:193-or2@verify1 | regression | - | red | 1.0s | node --test fail 75 · main 시험이 main 를 import → 허용; main 시험이 agent 를 import → 위반; main 시험이 data 를 import → 위반 |
| TM-check-ui-thread.mjs:193-or3@verify1 | regression | - | red | 1.0s | node --test fail 8 · 동적 import·require 는 값 참조다; vi.mock(import(…)) 는 동적 import 하나로 센다; 규칙 칸 — 참조 형태 |
| TM-check-ui-thread.mjs:195-if1@verify1 | regression | - | red | 1.0s | node --test fail 3 · vi 가 아닌 호출·다른 vi 메서드는 참조로 세지 않는다; 받는 쪽이 식별자 vi 가 아니면 글자가 vi 여도 참조로 세지 않는다; 규칙 칸 — 참조 형태 |
| TM-check-ui-thread.mjs:195-or2@verify1 | regression | - | red | 4.3s | node --test fail 1 · 받는 쪽이 식별자 vi 가 아니면 글자가 vi 여도 참조로 세지 않는다; 규칙 칸 — 참조 형태 |
| TM-check-ui-thread.mjs:195-or3@verify1 | regression | - | red | 4.6s | node --test fail 1 · vi 가 아닌 호출·다른 vi 메서드는 참조로 세지 않는다; 규칙 칸 — 참조 형태 |
| TM-check-ui-thread.mjs:195-or4@verify1 | regression | - | red | 4.6s | node --test fail 1 · vi 가 아닌 호출·다른 vi 메서드는 참조로 세지 않는다; 규칙 칸 — 참조 형태 |
| TM-check-ui-thread.mjs:198-if1@verify1 | regression | - | red | 4.8s | node --test fail 1 · vi.mock(import(…)) 는 동적 import 하나로 센다; 규칙 칸 — 참조 형태 |
| TM-check-ui-thread.mjs:198-and2@verify1 | regression | - | red | 5.1s | node --test fail 1 · 리터럴이 아닌 지정자는 import()·require()·vi.* 마다 위반이다; 규칙 칸 — 판정 못 하는 참조는 위반(fail-closed) |
| TM-check-ui-thread.mjs:198-and3@verify1 | regression | - | red | 1.1s | node --test fail 10 · vi.mock 류 여섯 호출의 리터럴 지정자를 모두 판정한다; vi.mock 의 자기 주체·공용·패키지 대상은 허용이다; .ts 의 타입 단언(<T>x)과 .tsx 의 JSX 를 각자 문법으로 읽어 뒤의 참조를 놓치지 않는다 |
| TM-check-ui-thread.mjs:198-and4@verify1 | regression | - | red | 5.2s | node --test fail 1 · 리터럴이 아닌 지정자는 import()·require()·vi.* 마다 위반이다; 규칙 칸 — 판정 못 하는 참조는 위반(fail-closed) |
| TM-check-ui-thread.mjs:200-ternary1@verify1 | regression | - | red | 5.1s | node --test fail 2 · 리터럴이 아닌 지정자는 import()·require()·vi.* 마다 위반이다; 규칙 칸 — 판정 못 하는 참조는 위반(fail-closed); 위반 집합이 정확히 기대와 같다 — 빠짐도 남음도 없다 |
| TM-check-ui-thread.mjs:200-ternary2@verify1 | regression | - | red | 4.8s | node --test fail 2 · vi.mock 의 자기 주체·공용·패키지 대상은 허용이다; 규칙 칸 — 참조 형태; 위반 집합이 정확히 기대와 같다 — 빠짐도 남음도 없다 |
| TM-check-ui-thread.mjs:200-and3@verify1 | regression | - | red | 4.6s | node --test fail 1 · 리터럴이 아닌 지정자는 import()·require()·vi.* 마다 위반이다; 규칙 칸 — 판정 못 하는 참조는 위반(fail-closed) |
| TM-check-ui-thread.mjs:200-and4@verify1 | regression | - | red | 4.4s | node --test fail 2 · 리터럴이 아닌 지정자는 import()·require()·vi.* 마다 위반이다; 규칙 칸 — 판정 못 하는 참조는 위반(fail-closed); 위반 집합이 정확히 기대와 같다 — 빠짐도 남음도 없다 |
| TM-check-ui-thread.mjs:212-if1@verify1 | regression | - | red | 4.6s | node --test fail 3 · src 밖(scripts · 앱 루트 파일 · 패키지 · node:)은 허용이다; 규칙 칸 — src 자체·그 조상·src 밖은 허용; vi.mock 의 자기 주체·공용·패키지 대상은 허용이다 |
| TM-check-ui-thread.mjs:217-if1@verify1 | regression | - | red | 4.8s | node --test fail 51 · main 시험이 agent 를 import → 위반; main 시험이 data 를 import → 위반; main 시험이 node 를 import → 허용 |
| TM-check-ui-thread.mjs:236-if1@verify1 | regression | - | red | 4.4s | node --test fail 2 · 실행 주체 자리 밖의 시험 파일은 파일 위반(줄 0)이다; 규칙 칸 — 시험 파일 자리; 위반 집합이 정확히 기대와 같다 — 빠짐도 남음도 없다 |
| TM-check-ui-thread.mjs:241-ternary1@verify1 | regression | - | red | 4.6s | node --test fail 1 · .ts 의 타입 단언(<T>x)과 .tsx 의 JSX 를 각자 문법으로 읽어 뒤의 참조를 놓치지 않는다; 규칙 칸 — 참조 형태 |
| TM-check-ui-thread.mjs:241-ternary2@verify1 | regression | - | red | 4.5s | node --test fail 1 · .ts 의 타입 단언(<T>x)과 .tsx 의 JSX 를 각자 문법으로 읽어 뒤의 참조를 놓치지 않는다; 규칙 칸 — 참조 형태 |
| TM-check-ui-thread.mjs:244-if1@verify1 | regression | - | red | 4.8s | node --test fail 5 · 리터럴이 아닌 지정자는 import()·require()·vi.* 마다 위반이다; 규칙 칸 — 판정 못 하는 참조는 위반(fail-closed); 위반 집합이 정확히 기대와 같다 — 빠짐도 남음도 없다 |
| TM-check-ui-thread.mjs:249-if1@verify1 | regression | - | red | 1.0s | node --test fail 14 · main 시험이 main 를 import → 허용; agent 시험이 agent 를 import → 허용; data 시험이 data 를 import → 허용 |
| TM-check-ui-thread.mjs:250-if1@verify1 | regression | - | red | 4.3s | node --test fail 5 · 풀리지 않는 경로는 import·vi.mock 모두 위반이고 사유에 지정자가 있다; 규칙 칸 — 판정 못 하는 참조는 위반(fail-closed); 위반 집합이 정확히 기대와 같다 — 빠짐도 남음도 없다 |
| TM-check-ui-thread.mjs:255-if1@verify1 | regression | - | red | 4.3s | node --test fail 16 · main 시험이 node 를 import → 허용; main 시험이 shared 를 import → 허용; agent 시험이 node 를 import → 허용 |
| TM-check-ui-thread.mjs:256-if1@verify1 | regression | - | red | 4.3s | node --test fail 2 · 형식 전용 import·export-from 은 면제이고 값이 섞이면 위반이다; 규칙 칸 — 참조 형태; 위반 집합이 정확히 기대와 같다 — 빠짐도 남음도 없다 |
| TM-check-ui-thread.mjs:256-if2@verify1 | regression | - | red | 4.6s | node --test fail 47 · main 시험이 agent 를 import → 위반; main 시험이 data 를 import → 위반; main 시험이 preload 를 import → 위반 |
| TM-check-ui-thread.mjs:263-nullish1@verify1 | regression | - | red | 4.4s | node --test fail 6 · 등록된 시험은 주체를 가로질러 참조해도 통과한다; 없는 파일의 등록은 위반(줄 0)이다; 같은 파일의 이중 등록·엉뚱한 칸의 등록은 위반이다 |
| TM-check-ui-thread.mjs:263-nullish2@verify1 | regression | - | red | 4.4s | node --test fail 1 · 등록 표가 없으면(undefined) 두 자리의 모든 시험이 위반이다; 규칙 칸 — scripts/policy · scripts/e2e 등록 표 |
| TM-check-ui-thread.mjs:268-if1@verify1 | regression | - | red | 4.4s | node --test fail 1 · 같은 파일의 이중 등록·엉뚱한 칸의 등록은 위반이다; 규칙 칸 — scripts/policy · scripts/e2e 등록 표 |
| TM-check-ui-thread.mjs:268-if2@verify1 | regression | - | red | 4.5s | node --test fail 6 · 등록된 시험은 주체를 가로질러 참조해도 통과한다; 없는 파일의 등록은 위반(줄 0)이다; 사유가 비었거나 공백뿐인 등록은 위반이다 |
| TM-check-ui-thread.mjs:269-if1@verify1 | regression | - | red | 4.8s | node --test fail 2 · 같은 파일의 이중 등록·엉뚱한 칸의 등록은 위반이다; 시험 파일 이름이 아닌 등록은 위반이다; 규칙 칸 — scripts/policy · scripts/e2e 등록 표 |
| TM-check-ui-thread.mjs:269-if2@verify1 | regression | - | red | 4.2s | node --test fail 6 · 등록된 시험은 주체를 가로질러 참조해도 통과한다; 없는 파일의 등록은 위반(줄 0)이다; 사유가 비었거나 공백뿐인 등록은 위반이다 |
| TM-check-ui-thread.mjs:269-or3@verify1 | regression | - | red | 4.4s | node --test fail 1 · 같은 파일의 이중 등록·엉뚱한 칸의 등록은 위반이다; 규칙 칸 — scripts/policy · scripts/e2e 등록 표 |
| TM-check-ui-thread.mjs:269-or4@verify1 | regression | - | red | 4.7s | node --test fail 1 · 시험 파일 이름이 아닌 등록은 위반이다; 규칙 칸 — scripts/policy · scripts/e2e 등록 표 |
| TM-check-ui-thread.mjs:271-if1@verify1 | regression | - | red | 4.5s | node --test fail 3 · 없는 파일의 등록은 위반(줄 0)이다; 규칙 칸 — scripts/policy · scripts/e2e 등록 표; check() 가 등록 표를 실제 트리와 대조한다 — 없는 파일 등록과 빠진 등록이 (n) 위반이다 |
| TM-check-ui-thread.mjs:271-if2@verify1 | regression | - | red | 4.4s | node --test fail 6 · 등록된 시험은 주체를 가로질러 참조해도 통과한다; 없는 파일의 등록은 위반(줄 0)이다; 사유가 비었거나 공백뿐인 등록은 위반이다 |
| TM-check-ui-thread.mjs:273-if1@verify1 | regression | - | red | 4.7s | node --test fail 3 · 사유가 비었거나 공백뿐인 등록은 위반이다; reason 이 문자열이 아니거나 없으면 오류 없이 위반이다; 규칙 칸 — scripts/policy · scripts/e2e 등록 표 |
| TM-check-ui-thread.mjs:273-or2@verify1 | regression | - | red | 4.6s | node --test fail 1 · reason 이 문자열이 아니거나 없으면 오류 없이 위반이다; 규칙 칸 — scripts/policy · scripts/e2e 등록 표 |
| TM-check-ui-thread.mjs:273-or3@verify1 | regression | - | red | 4.5s | node --test fail 2 · 사유가 비었거나 공백뿐인 등록은 위반이다; 규칙 칸 — scripts/policy · scripts/e2e 등록 표; 위반 집합이 정확히 기대와 같다 — 빠짐도 남음도 없다 |
| TM-check-ui-thread.mjs:277-if1@verify1 | regression | - | red | 4.5s | node --test fail 7 · 등록되지 않은 시험은 파일 위반(줄 0)이다 — policy·e2e 각각; 같은 파일의 이중 등록·엉뚱한 칸의 등록은 위반이다; 등록 표가 없으면(undefined) 두 자리의 모든 시험이 위반이다 |
| TM-test-pools.mjs:128-candidate1@verify1 | regression | - | red | 2.2s | node --test fail 2 · unit 은 전체에서 io 를 빼고, io 는 io 목록만; buildProjects — 환경별 필드; buildProjects 의 unit 은 세 루트를 모두 모으고 io 목록만 뺀다 |
| TM-test-pools.mjs:227-if1@verify1 | regression | - | red | 2.3s | node --test fail 1 · 두 번 설치해도 한 번만 감싸고 같은 상태를 돌려준다; installSourceReadGuard — 실행 중 소스 읽기 (0341 AC2) |
| TM-test-pools.mjs:232-if1@verify1 | regression | - | red | 2.3s | node --test fail 16 · 시험 본문의 교차 읽기(named readFileSync)는 red 이고 실패 문구에 src/agent/app/agent-host/entry.ts 가 있다; 시험 본문의 교차 읽기(swallowed readFileSync)는 red 이고 실패 문구에 src/agent/app/agent- |
| TM-test-pools.mjs:233-if1@verify1 | regression | - | red | 2.3s | node --test fail 1 · 경로 형태: string · Buffer · file URL 은 판정하고 파일 기술자(number)는 판정하지 않는다; installSourceReadGuard — 실행 중 소스 읽기 (0341 AC2) |
| TM-test-pools.mjs:233-ternary2@verify1 | regression | - | red | 2.5s | node --test fail 1 · 경로 형태: string · Buffer · file URL 은 판정하고 파일 기술자(number)는 판정하지 않는다; installSourceReadGuard — 실행 중 소스 읽기 (0341 AC2) |
| TM-test-pools.mjs:233-ternary3@verify1 | regression | - | red | 2.2s | node --test fail 1 · 경로 형태: string · Buffer · file URL 은 판정하고 파일 기술자(number)는 판정하지 않는다; installSourceReadGuard — 실행 중 소스 읽기 (0341 AC2) |
| TM-test-pools.mjs:234-if1@verify1 | regression | - | red | 2.5s | node --test fail 1 · 경로 형태: string · Buffer · file URL 은 판정하고 파일 기술자(number)는 판정하지 않는다; installSourceReadGuard — 실행 중 소스 읽기 (0341 AC2) |
| TM-test-pools.mjs:240-if1@verify1 | regression | - | red | 2.2s | node --test fail 2 · 경로 형태: string · Buffer · file URL 은 판정하고 파일 기술자(number)는 판정하지 않는다; 귀속할 시험이 없으면(testFile() 이 undefined) 판정하지 않는다; installSourceReadGuard — 실행 중 소스 읽기 (0341 AC2) |
| TM-test-pools.mjs:240-or2@verify1 | regression | - | red | 2.2s | node --test fail 1 · 경로 형태: string · Buffer · file URL 은 판정하고 파일 기술자(number)는 판정하지 않는다; installSourceReadGuard — 실행 중 소스 읽기 (0341 AC2) |
| TM-test-pools.mjs:240-or3@verify1 | regression | - | red | 2.4s | node --test fail 1 · 귀속할 시험이 없으면(testFile() 이 undefined) 판정하지 않는다; installSourceReadGuard — 실행 중 소스 읽기 (0341 AC2) |
| TM-test-pools.mjs:247-if1@verify1 | regression | - | red | 2.2s | node --test fail 8 · 허용 주체·src 밖·src 목록 읽기는 통과한다; 정책 스윕 자리(scripts/policy/)의 시험은 모든 주체의 소스를 읽어도 통과한다; 실행 중 소스 읽기 가드 — 실제 vitest 설정 |
| TM-test-pools.mjs:251-if1@verify1 | regression | - | red | 2.2s | node --test fail 1 · 감싼 여섯 API 는 교차 경로를 막고 기록한다 — 원 함수는 불리지 않는다; installSourceReadGuard — 실행 중 소스 읽기 (0341 AC2) |
| TM-check-ui-thread.mjs:54-if1 | term | C2 | red | 4.3s | node --test fail 88 · main 시험이 main 를 import → 허용; main 시험이 agent 를 import → 위반; main 시험이 data 를 import → 위반 |
| TM-check-ui-thread.mjs:54-or2 | term | C2 | red | 4.5s | node --test fail 86 · main 시험이 main 를 import → 허용; main 시험이 agent 를 import → 위반; main 시험이 data 를 import → 위반 |
| TM-check-ui-thread.mjs:54-or3 | term | C2 | red | 4.5s | node --test fail 2 · ENOTDIR 은 null 이다 — 경로의 한 마디가 그 사이 파일로 바뀐 경우; ifPresent — 사라진 항목만 없는 것으로 본다; walk — 읽는 순간 사라진 디렉터리는 통째로 빠진다 |
| TM-check-ui-thread.mjs:60-nullish1 | term | C2 | red | 3.6s | node --test fail 3 · walk — 사라진 소스는 빠지고 .d.ts·소스가 아닌 파일은 여전히 빠진다; walk — 읽는 순간 사라진 디렉터리는 통째로 빠진다; walk — 없는 디렉터리는 빈 목록이고 권한 오류는 삼키지 않는다 |
| TM-check-ui-thread.mjs:60-nullish2 | term | C2 | red | 4.8s | node --test fail 2 · walk — 읽는 순간 사라진 디렉터리는 통째로 빠진다; walk — 없는 디렉터리는 빈 목록이고 권한 오류는 삼키지 않는다; walkTests · walk — 나열한 뒤 사라진 항목 |
| TM-check-ui-thread.mjs:63-if1 | term | C2 | red | 3.8s | node --test fail 1 · walk — 사라진 소스는 빠지고 .d.ts·소스가 아닌 파일은 여전히 빠진다; walkTests · walk — 나열한 뒤 사라진 항목 |
| TM-check-ui-thread.mjs:63-if2 | term | C2 | red | 3.5s | node --test fail 2 · walk — 사라진 소스는 빠지고 .d.ts·소스가 아닌 파일은 여전히 빠진다; walk — 읽는 순간 사라진 디렉터리는 통째로 빠진다; walkTests · walk — 나열한 뒤 사라진 항목 |
| TM-check-ui-thread.mjs:64-if1 | term | C2 | red | 3.5s | node --test fail 2 · walk — 사라진 소스는 빠지고 .d.ts·소스가 아닌 파일은 여전히 빠진다; walk — 읽는 순간 사라진 디렉터리는 통째로 빠진다; walkTests · walk — 나열한 뒤 사라진 항목 |
| TM-check-ui-thread.mjs:64-and2 | term | C2 | red | 4.6s | node --test fail 1 · walk — 사라진 소스는 빠지고 .d.ts·소스가 아닌 파일은 여전히 빠진다; walkTests · walk — 나열한 뒤 사라진 항목 |
| TM-check-ui-thread.mjs:64-and3 | term | C2 | red | 4.7s | node --test fail 2 · walk — 사라진 소스는 빠지고 .d.ts·소스가 아닌 파일은 여전히 빠진다; walk — 읽는 순간 사라진 디렉터리는 통째로 빠진다; walkTests · walk — 나열한 뒤 사라진 항목 |
| TM-check-ui-thread.mjs:64-and4 | term | C2 | red | 4.4s | node --test fail 2 · walk — 사라진 소스는 빠지고 .d.ts·소스가 아닌 파일은 여전히 빠진다; walk — 읽는 순간 사라진 디렉터리는 통째로 빠진다; walkTests · walk — 나열한 뒤 사라진 항목 |
| TM-check-ui-thread.mjs:193-nullish1 | term | C2 | red | 2.5s | node --test fail 60 · main 시험이 agent 를 import → 위반; main 시험이 data 를 import → 위반; main 시험이 preload 를 import → 위반 |
| TM-check-ui-thread.mjs:193-nullish2 | term | C2 | red | 4.3s | node --test fail 82 · main 시험이 main 를 import → 허용; main 시험이 agent 를 import → 위반; main 시험이 data 를 import → 위반 |
| TM-check-ui-thread.mjs:197-if1 | term | C2 | red | 2.6s | node --test fail 53 · main 시험이 agent 를 import → 위반; main 시험이 data 를 import → 위반; main 시험이 preload 를 import → 위반 |
| TM-check-ui-thread.mjs:197-if2 | term | C2 | red | 2.6s | node --test fail 59 · main 시험이 agent 를 import → 위반; main 시험이 data 를 import → 위반; main 시험이 preload 를 import → 위반 |
| TM-check-ui-thread.mjs:198-if1 | term | C2 | red | 2.3s | node --test fail 59 · main 시험이 agent 를 import → 위반; main 시험이 data 를 import → 위반; main 시험이 preload 를 import → 위반 |
| TM-check-ui-thread.mjs:198-and2 | term | C2 | red | 4.1s | node --test fail 2 · stat 하는 순간 사라진 시험 파일은 목록에서 빠지고 형제는 남는다; walkTests · walk — 나열한 뒤 사라진 항목; 등록 칸(scripts/policy) 순회에도 같은 파일 시스템이 쓰인다 — 그 칸에서 사라진 시험은 등록 누락이 아니다 |
| TM-check-ui-thread.mjs:198-and3 | term | C2 | red | 5.4s | node --test fail 42 · main 시험이 agent 를 import → 위반; main 시험이 data 를 import → 위반; main 시험이 preload 를 import → 위반 |
| TM-check-ui-thread.mjs:255-if1 | term | C2 | red | 4.2s | node --test fail 1 · 사라진 파일은 위반도 참조도 없고 나머지는 그대로 판정된다; checkTestBoundary — 읽는 순간 사라진 시험 파일 |
