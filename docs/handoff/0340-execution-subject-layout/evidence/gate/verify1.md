# gate 0340 · verify1 — **PASS**

| 항목 | 값 |
|---|---|
| 종류 | verify |
| head · 이번 라운드 기준 | `1d790947` · `ebd45d5d` |
| 경과 / 예산 | 140s / 600s |
| 보호 시험 | 5/5 동일 |
| pair | 10/10 통과 |
| 변이 | 126개 — red 126 · green 0 · SKIP 0 |
| 전체 CI | 이 게이트 밖 — GitHub Actions(ci.yml) 결과로 확인한다 |

## 찾은 것

없음

## pair

| pair | level | 결과 | 시간 | 요약 |
|---|---|---|---|---|
| VP-06 | UT | pass | 0.5s | node --test fail 0 |
| VP-04 | IT | pass | 3.0s | node --test fail 0 |
| VP-05 | IT | pass | 2.0s | node --test fail 0 |
| VP-07 | IT | pass | 12.7s | node --test fail 0 |
| VP-08 | IT | pass | 10.9s | [test-budgets] 18 real-git suites ok · all budget sites scaled |
| VP-01 | AT | pass | 2.7s | node --test fail 0 |
| VP-02 | AT | pass | 6.2s | move-only: 짝 1103 · main 이동 1075 · 소스 대조 1147 · 위반 0 |
| VP-09 | AT | pass | 12.0s | vitest 462 passed | 1 skipped (463) |
| VP-10 | AT | pass | 1.9s | vitest 15 passed | 1 skipped (16) |
| VP-03 | AT | pass | 0.1s | 정보 app/scripts/smoke-native-plugin-skills.mjs:177 기준 트리에서도 풀리지 않는 표기 — /src/main/app/native-resource-sharing.ts |

## 변이

| ID | 출처 | 자리 | 결과 | 시간 | 요약 |
|---|---|---|---|---|---|
| R1 | registered | - | red | 0.4s | node --test fail 1 · 진입점 · 셸 사용 등록이 실제 파일을 가리킨다; IT-01 실제 트리 |
| R2 | registered | - | red | 0.4s | node --test fail 1 · 진입점 · 셸 사용 등록이 실제 파일을 가리킨다; IT-01 실제 트리 |
| R3 | registered | - | red | 0.8s | node --test fail 1 · 셸 파일이 `src/main/adapters/claude/x.ts` 를 값으로 import 하면 그 import 줄에서 (e); IT-01 셸 구역 (Z1 · 옛 e1) |
| R4 | registered | - | red | 0.7s | node --test fail 1 · 범용 SQLite 열기(`infra/db/file-database.ts`)는 두 호스트가 함께 써도 위반이 없다; IT-01 에이전트 구역 (Z3~Z5 · 옛 e2) |
| R4b | registered | - | red | 0.8s | node --test fail 1 · 범용 SQLite 열기(`infra/db/file-database.ts`)는 두 호스트가 함께 써도 위반이 없다; IT-01 에이전트 구역 (Z3~Z5 · 옛 e2) |
| R5 | registered | - | red | 0.8s | node --test fail 1 · 두 호스트가 함께 쓰는 `src/node/app/data-host/receiver.ts` 는 에이전트 호스트 쪽 import 에서만 (e); IT-01 에이전트 구역 (Z3~Z5 · 옛 e2) |
| R6 | registered | - | red | 0.7s | node --test fail 1 · 두 호스트가 함께 쓰는 `src/node/infra/config/secret-store.ts` 는 에이전트 호스트 쪽 import 에서만 (e); IT-01 에이전트 구역 (Z3~Z5 · 옛 e2) |
| R7 | registered | - | red | 0.8s | node --test fail 1 · 두 호스트가 함께 쓰는 `src/node/app/agent-host/agent-ops.ts` 는 데이터 호스트 쪽 import 에서만 (e); IT-01 데이터 구역 (Z6~Z8 · 옛 e3 — 진입 규율은 승계하지 않는다) |
| R8 | registered | - | red | 0.9s | node --test fail 2 · 두 호스트가 함께 쓰는 `src/node/adapters/claude/adapter.ts` 는 데이터 호스트 쪽 import 에서만 (e); 구성 읽기 파일을 지나 어댑터 구현에 닿으면 그 import 줄에서 (e); IT-01 데이터 구역 (Z6~Z8 · 옛 e3 — 진입 규율은 승계 |
| R9 | registered | - | red | 0.9s | node --test fail 1 · 셸과 에이전트 호스트가 쓰는 `infra/shell/shell-runner.ts` 를 데이터 호스트가 import 하면 (e); IT-01 데이터 구역 (Z6~Z8 · 옛 e3 — 진입 규율은 승계하지 않는다) |
| R10 | registered | - | red | 0.4s | node --test fail 1 · 진입점 · 셸 사용 등록이 실제 파일을 가리킨다; IT-01 실제 트리 |
| R11 | registered | - | red | 0.8s | node --test fail 2 · 에이전트 호스트 파일이 `better-sqlite3` 를 import 하면 (e); 같은 패키지를 다른 파일이 열면 (e); IT-01 에이전트 구역 (Z3~Z5 · 옛 e2) |
| R12 | registered | - | red | 0.8s | node --test fail 2 · 에이전트 호스트 파일이 `electron-store` 를 import 하면 (e); IT-01 에이전트 구역 (Z3~Z5 · 옛 e2); 셸 · 데이터 호스트가 쓰는 node 파일은 에이전트 금지 등록 밖이면 `electron-store` 를 열 수 없다 |
| R13 | registered | - | red | 1.1s | node --test fail 2 · 데이터 호스트 쪽 파일이 `@anthropic-ai/claude-agent-sdk` 를 import 하면 (e); 구성 읽기 파일을 지나 닿은 node 파일이 `@anthropic-ai/claude-agent-sdk` 를 import 하면 (e); IT-01 데이터 구역 (Z6~Z8 · |
| K1 | registered | - | red | 0.1s | node --test fail 1 · 미도달 등록 — fork-extension → data · tooling → node · 미등록·불일치·오등록 위반; UT-01 judgeExecution (m) 배치 규칙 |
| K2 | registered | - | red | 0.1s | node --test fail 2 · 미도달 등록 — fork-extension → data · tooling → node · 미등록·불일치·오등록 위반; P3 값 전파 · P5 타입 전파 · 순환 그래프 · 창 쪽(renderer·preload) 경계; UT-01 judgeExecution (m) 배치 규칙 |
| J1 | registered | - | red | 5.0s | node --test fail 0 · scripts/execution-rules.test.mjs |
| E1 | registered | - | red | 1.9s | node --test fail 2 · L1 다른 feature 는 주체가 달라도 import 할 수 없다; L2 infra 는 features · app 을 import 할 수 없다 (같은 주체 · 다른 주체 모두); IT-02 레이어 경계는 주체와 무관하게 걸린다 (L1~L4) |
| E2 | registered | - | red | 1.9s | node --test fail 2 · L2 infra 는 features · app 을 import 할 수 없다 (같은 주체 · 다른 주체 모두); L3 주체 아래 shared 는 shared 만 import 한다; IT-02 레이어 경계는 주체와 무관하게 걸린다 (L1~L4) |
| E3 | registered | - | red | 2.0s | node --test fail 1 · L4 하네스 구현은 주체가 달라도 다른 엔진을 import 할 수 없고, 같은 엔진은 건너 쓴다; IT-02 레이어 경계는 주체와 무관하게 걸린다 (L1~L4) |
| E4 | registered | - | red | 1.9s | node --test fail 1 · L6 등록 파일(Git runner · gateway · 셸 실행 · OpenCode 서버 · Plugin)은 `child_process` 를 쓴다; IT-02 프로세스 실행 · Git runner · 콘솔 (L6 · L7) |
| E5 | registered | - | red | 2.1s | node --test fail 1 · L7 콘솔 직접 호출은 로깅 인프라 안에서만 된다; IT-02 프로세스 실행 · Git runner · 콘솔 (L6 · L7) |
| H1 | registered | - | red | 2.1s | node --test fail 2 · L4 하네스 구현은 주체가 달라도 다른 엔진을 import 할 수 없고, 같은 엔진은 건너 쓴다; L4 하네스 공통 모듈은 다른 주체의 구현도 import 할 수 없다; IT-02 레이어 경계는 주체와 무관하게 걸린다 (L1~L4) |
| H2 | registered | - | red | 2.1s | node --test fail 2 · 버전 중립 입구는 다른 주체에 있는 같은 엔진의 버전 구현을 쓴다; 같은 버전 구현은 주체를 건너 서로 쓴다; IT-02 OpenCode 버전 경계 (L5) |
| G1 | registered | - | red | 0.6s | node --test fail 1 · 태그 뒤 옛 자리에서 새 자리로 옮긴 저장소는 통과하고, 옮기며 한 파일을 고치면 실패한다; IT-01 마이그레이션 이동 판정 |
| R14 | registered | - | red | 2.8s | node --test fail 1 · 프로덕션 파일은 판정된 실행 주체의 디렉토리에 있다; AT-01 실행 주체 배치 |
| S1 | registered | - | red | 0.8s | vitest 1 failed \| 2 passed (3) |
| S2 | registered | - | red | 0.9s | vitest 1 failed \| 3 passed (4) |
| S3 | registered | - | red | 1.8s | vitest 1 failed \| 14 passed (15) |
| S4 | registered | - | red | 1.1s | vitest 1 failed \| 3 skipped (4) |
| TM-ui-thread-rules.mjs:91-ternary1 | term | C1 | red | 0.1s | node --test fail 2 · 빈 값 · 동일 · node 둘 → node · 창 섞임 → shared; UT-01 joinSubject & NODE_SIDE; P3 값 전파 · P5 타입 전파 · 순환 그래프 · 창 쪽(renderer·preload) 경계 |
| TM-ui-thread-rules.mjs:91-ternary2 | term | C1 | red | 0.1s | node --test fail 3 · 빈 값 · 동일 · node 둘 → node · 창 섞임 → shared; UT-01 joinSubject & NODE_SIDE; 패키지 금지 — 호스트별 차단 · allow 예외 · 타입 전용 허용 · 하위 경로 매칭 |
| TM-ui-thread-rules.mjs:91-and3 | term | C1 | red | 0.1s | node --test fail 1 · 빈 값 · 동일 · node 둘 → node · 창 섞임 → shared; UT-01 joinSubject & NODE_SIDE |
| TM-ui-thread-rules.mjs:91-and4 | term | C1 | red | 5.0s | node --test fail 0 · scripts/execution-rules.test.mjs |
| TM-ui-thread-rules.mjs:92-ternary1 | term | C1 | red | 0.1s | node --test fail 3 · 빈 값 · 동일 · node 둘 → node · 창 섞임 → shared; UT-01 joinSubject & NODE_SIDE; 패키지 금지 — 호스트별 차단 · allow 예외 · 타입 전용 허용 · 하위 경로 매칭 |
| TM-ui-thread-rules.mjs:92-ternary2 | term | C1 | red | 0.1s | node --test fail 8 · 빈 값 · 동일 · node 둘 → node · 창 섞임 → shared; UT-01 joinSubject & NODE_SIDE; 정상 최소 트리는 위반이 없다 |
| TM-ui-thread-rules.mjs:92-ternary3 | term | C1 | red | 5.0s | node --test fail 0 · scripts/execution-rules.test.mjs |
| TM-ui-thread-rules.mjs:92-ternary4 | term | C1 | red | 0.1s | node --test fail 1 · 빈 값 · 동일 · node 둘 → node · 창 섞임 → shared; UT-01 joinSubject & NODE_SIDE |
| TM-ui-thread-rules.mjs:92-ternary5 | term | C1 | red | 5.0s | node --test fail 0 · scripts/execution-rules.test.mjs |
| TM-ui-thread-rules.mjs:92-ternary6 | term | C1 | red | 0.1s | node --test fail 4 · 빈 값 · 동일 · node 둘 → node · 창 섞임 → shared; UT-01 joinSubject & NODE_SIDE; 값 import 구역 불일치 · 타입 전용 허용 · 자산 무시 |
| TM-ui-thread-rules.mjs:95-or1 | term | C1 | red | 0.1s | node --test fail 1 · 패키지 금지 — 호스트별 차단 · allow 예외 · 타입 전용 허용 · 하위 경로 매칭; UT-01 judgeExecution (e) 구역 규칙 |
| TM-ui-thread-rules.mjs:95-or2 | term | C1 | red | 0.1s | node --test fail 1 · 패키지 금지 — 호스트별 차단 · allow 예외 · 타입 전용 허용 · 하위 경로 매칭; UT-01 judgeExecution (e) 구역 규칙 |
| TM-ui-thread-rules.mjs:99-if1 | term | C1 | red | 0.1s | node --test fail 9 · 위치별 기본 구역 — shared·node·main·agent·data·renderer·preload·알 수 없는 경로; 금지 칸 Z1·Z3~Z8 및 except 예외; T1 — shellUsable 밖 node app/ 파일은 main 제외, 안이면 유지, app/ 밖이면 유지 |
| TM-ui-thread-rules.mjs:100-if1 | term | C1 | red | 0.1s | node --test fail 2 · 위치별 기본 구역 — shared·node·main·agent·data·renderer·preload·알 수 없는 경로; UT-01 zoneOf; P3 값 전파 · P5 타입 전파 · 순환 그래프 · 창 쪽(renderer·preload) 경계 |
| TM-ui-thread-rules.mjs:101-if1 | term | C1 | red | 0.1s | node --test fail 2 · 위치별 기본 구역 — shared·node·main·agent·data·renderer·preload·알 수 없는 경로; UT-01 zoneOf; P3 값 전파 · P5 타입 전파 · 순환 그래프 · 창 쪽(renderer·preload) 경계 |
| TM-ui-thread-rules.mjs:107-ternary1 | term | C1 | red | 0.1s | node --test fail 9 · 위치별 기본 구역 — shared·node·main·agent·data·renderer·preload·알 수 없는 경로; UT-01 zoneOf; 정상 최소 트리는 위반이 없다 |
| TM-ui-thread-rules.mjs:107-ternary2 | term | C1 | red | 0.1s | node --test fail 4 · 금지 칸 Z1·Z3~Z8 및 except 예외; T1 — shellUsable 밖 node app/ 파일은 main 제외, 안이면 유지, app/ 밖이면 유지; UT-01 zoneOf |
| TM-ui-thread-rules.mjs:113-ternary1 | term | C1 | red | 0.1s | node --test fail 5 · 위치별 기본 구역 — shared·node·main·agent·data·renderer·preload·알 수 없는 경로; 금지 칸 Z1·Z3~Z8 및 except 예외; T1 — shellUsable 밖 node app/ 파일은 main 제외, 안이면 유지, app/ 밖이면 유지 |
| TM-ui-thread-rules.mjs:113-ternary2 | term | C1 | red | 0.1s | node --test fail 2 · 위치별 기본 구역 — shared·node·main·agent·data·renderer·preload·알 수 없는 경로; UT-01 zoneOf; P3 값 전파 · P5 타입 전파 · 순환 그래프 · 창 쪽(renderer·preload) 경계 |
| TM-ui-thread-rules.mjs:115-ternary1 | term | C1 | red | 0.1s | node --test fail 3 · 위치별 기본 구역 — shared·node·main·agent·data·renderer·preload·알 수 없는 경로; UT-01 zoneOf; web 파일의 비리터럴·미해석·패키지는 (e) 대상이 아니다 |
| TM-ui-thread-rules.mjs:115-ternary2 | term | C1 | red | 0.1s | node --test fail 6 · 위치별 기본 구역 — shared·node·main·agent·data·renderer·preload·알 수 없는 경로; 금지 칸 Z1·Z3~Z8 및 except 예외; T1 — shellUsable 밖 node app/ 파일은 main 제외, 안이면 유지, app/ 밖이면 유지 |
| TM-ui-thread-rules.mjs:117-ternary1 | term | C1 | red | 0.1s | node --test fail 1 · 위치별 기본 구역 — shared·node·main·agent·data·renderer·preload·알 수 없는 경로; UT-01 zoneOf |
| TM-ui-thread-rules.mjs:117-ternary2 | term | C1 | red | 0.1s | node --test fail 3 · 위치별 기본 구역 — shared·node·main·agent·data·renderer·preload·알 수 없는 경로; UT-01 zoneOf; 값 import 구역 불일치 · 타입 전용 허용 · 자산 무시 |
| TM-ui-thread-rules.mjs:122-if1 | term | C1 | red | 0.1s | node --test fail 9 · 위치별 기본 구역 — shared·node·main·agent·data·renderer·preload·알 수 없는 경로; UT-01 zoneOf; 정상 최소 트리는 위반이 없다 |
| TM-ui-thread-rules.mjs:124-and1 | term | C1 | red | 0.1s | node --test fail 5 · 위치별 기본 구역 — shared·node·main·agent·data·renderer·preload·알 수 없는 경로; 금지 칸 Z1·Z3~Z8 및 except 예외; T1 — shellUsable 밖 node app/ 파일은 main 제외, 안이면 유지, app/ 밖이면 유지 |
| TM-ui-thread-rules.mjs:124-and2 | term | C1 | red | 0.1s | node --test fail 2 · 금지 칸 Z1·Z3~Z8 및 except 예외; UT-01 zoneOf; 패키지 금지 — 호스트별 차단 · allow 예외 · 타입 전용 허용 · 하위 경로 매칭 |
| TM-ui-thread-rules.mjs:126-if1 | term | C1 | red | 0.1s | node --test fail 3 · 금지 칸 Z1·Z3~Z8 및 except 예외; UT-01 zoneOf; 값 import 구역 불일치 · 타입 전용 허용 · 자산 무시 |
| TM-ui-thread-rules.mjs:126-or2 | term | C1 | red | 0.1s | node --test fail 3 · 금지 칸 Z1·Z3~Z8 및 except 예외; UT-01 zoneOf; 값 import 구역 불일치 · 타입 전용 허용 · 자산 무시 |
| TM-ui-thread-rules.mjs:126-or3 | term | C1 | red | 0.1s | node --test fail 1 · 금지 칸 Z1·Z3~Z8 및 except 예외; UT-01 zoneOf |
| TM-ui-thread-rules.mjs:128-if1 | term | C1 | red | 0.1s | node --test fail 2 · 금지 칸 Z1·Z3~Z8 및 except 예외; T1 — shellUsable 밖 node app/ 파일은 main 제외, 안이면 유지, app/ 밖이면 유지; UT-01 zoneOf |
| TM-ui-thread-rules.mjs:128-and2 | term | C1 | red | 0.1s | node --test fail 1 · 위치별 기본 구역 — shared·node·main·agent·data·renderer·preload·알 수 없는 경로; UT-01 zoneOf |
| TM-ui-thread-rules.mjs:128-and3 | term | C1 | red | 0.1s | node --test fail 3 · 위치별 기본 구역 — shared·node·main·agent·data·renderer·preload·알 수 없는 경로; 금지 칸 Z1·Z3~Z8 및 except 예외; T1 — shellUsable 밖 node app/ 파일은 main 제외, 안이면 유지, app/ 밖이면 유지 |
| TM-ui-thread-rules.mjs:128-and4 | term | C1 | red | 0.1s | node --test fail 1 · T1 — shellUsable 밖 node app/ 파일은 main 제외, 안이면 유지, app/ 밖이면 유지; UT-01 zoneOf |
| TM-ui-thread-rules.mjs:145-if1 | term | C1 | red | 0.1s | node --test fail 1 · fail-closed — 비리터럴 · 미해석 상대 · 진입점 부재; UT-01 judgeExecution (e) 구역 규칙 |
| TM-ui-thread-rules.mjs:158-if1 | term | C1 | red | 0.1s | node --test fail 2 · fail-closed — 비리터럴 · 미해석 상대 · 진입점 부재; web 파일의 비리터럴·미해석·패키지는 (e) 대상이 아니다; UT-01 judgeExecution (e) 구역 규칙 |
| TM-ui-thread-rules.mjs:159-if1 | term | C1 | red | 0.1s | node --test fail 1 · fail-closed — 비리터럴 · 미해석 상대 · 진입점 부재; UT-01 judgeExecution (e) 구역 규칙 |
| TM-ui-thread-rules.mjs:163-if1 | term | C1 | red | 0.1s | node --test fail 1 · fail-closed — 비리터럴 · 미해석 상대 · 진입점 부재; UT-01 judgeExecution (e) 구역 규칙 |
| TM-ui-thread-rules.mjs:164-if1 | term | C1 | red | 0.1s | node --test fail 1 · fail-closed — 비리터럴 · 미해석 상대 · 진입점 부재; UT-01 judgeExecution (e) 구역 규칙 |
| TM-ui-thread-rules.mjs:167-if1 | term | C1 | red | 0.1s | node --test fail 1 · 패키지 금지 — 호스트별 차단 · allow 예외 · 타입 전용 허용 · 하위 경로 매칭; UT-01 judgeExecution (e) 구역 규칙 |
| TM-ui-thread-rules.mjs:168-if1 | term | C1 | red | 0.1s | node --test fail 1 · 패키지 금지 — 호스트별 차단 · allow 예외 · 타입 전용 허용 · 하위 경로 매칭; UT-01 judgeExecution (e) 구역 규칙 |
| TM-ui-thread-rules.mjs:170-if1 | term | C1 | red | 0.1s | node --test fail 1 · 패키지 금지 — 호스트별 차단 · allow 예외 · 타입 전용 허용 · 하위 경로 매칭; UT-01 judgeExecution (e) 구역 규칙 |
| TM-ui-thread-rules.mjs:172-if1 | term | C1 | red | 0.1s | node --test fail 2 · web 파일의 비리터럴·미해석·패키지는 (e) 대상이 아니다; 패키지 금지 — 호스트별 차단 · allow 예외 · 타입 전용 허용 · 하위 경로 매칭; UT-01 judgeExecution (e) 구역 규칙 |
| TM-ui-thread-rules.mjs:173-if1 | term | C1 | red | 0.1s | node --test fail 1 · 패키지 금지 — 호스트별 차단 · allow 예외 · 타입 전용 허용 · 하위 경로 매칭; UT-01 judgeExecution (e) 구역 규칙 |
| TM-ui-thread-rules.mjs:180-if1 | term | C1 | red | 0.1s | node --test fail 3 · 값 import 구역 불일치 · 타입 전용 허용 · 자산 무시; 패키지 금지 — 호스트별 차단 · allow 예외 · 타입 전용 허용 · 하위 경로 매칭; UT-01 judgeExecution (e) 구역 규칙 |
| TM-ui-thread-rules.mjs:182-if1 | term | C1 | red | 0.1s | node --test fail 1 · 값 import 구역 불일치 · 타입 전용 허용 · 자산 무시; UT-01 judgeExecution (e) 구역 규칙 |
| TM-ui-thread-rules.mjs:182-and2 | term | C1 | red | 0.1s | node --test fail 1 · P3 값 전파 · P5 타입 전파 · 순환 그래프 · 창 쪽(renderer·preload) 경계; UT-01 judgeExecution (m) 배치 규칙 |
| TM-ui-thread-rules.mjs:182-and3 | term | C1 | red | 0.1s | node --test fail 2 · 값 import 구역 불일치 · 타입 전용 허용 · 자산 무시; UT-01 judgeExecution (e) 구역 규칙; P3 값 전파 · P5 타입 전파 · 순환 그래프 · 창 쪽(renderer·preload) 경계 |
| TM-ui-thread-rules.mjs:184-spread1 | term | C1 | red | 0.1s | node --test fail 1 · 값 import 구역 불일치 · 타입 전용 허용 · 자산 무시; UT-01 judgeExecution (e) 구역 규칙 |
| TM-ui-thread-rules.mjs:185-if1 | term | C1 | red | 0.1s | node --test fail 1 · 값 import 구역 불일치 · 타입 전용 허용 · 자산 무시; UT-01 judgeExecution (e) 구역 규칙 |
| TM-ui-thread-rules.mjs:203-ternary1 | term | C1 | red | 0.1s | node --test fail 1 · fail-closed — 비리터럴 · 미해석 상대 · 진입점 부재; UT-01 judgeExecution (e) 구역 규칙 |
| TM-ui-thread-rules.mjs:203-ternary2 | term | C1 | red | 0.1s | node --test fail 7 · 정상 최소 트리는 위반이 없다; 값 import 구역 불일치 · 타입 전용 허용 · 자산 무시; web 파일의 비리터럴·미해석·패키지는 (e) 대상이 아니다 |
| TM-ui-thread-rules.mjs:206-if1 | term | C1 | red | 5.1s | node --test fail 0 · scripts/execution-rules.test.mjs |
| TM-ui-thread-rules.mjs:208-if1 | term | C1 | red | 0.1s | node --test fail 1 · P3 값 전파 · P5 타입 전파 · 순환 그래프 · 창 쪽(renderer·preload) 경계; UT-01 judgeExecution (m) 배치 규칙 |
| TM-ui-thread-rules.mjs:222-if1 | term | C1 | red | 0.1s | node --test fail 1 · P3 값 전파 · P5 타입 전파 · 순환 그래프 · 창 쪽(renderer·preload) 경계; UT-01 judgeExecution (m) 배치 규칙 |
| TM-ui-thread-rules.mjs:228-if1 | term | C1 | red | 0.1s | node --test fail 7 · 정상 최소 트리는 위반이 없다; 값 import 구역 불일치 · 타입 전용 허용 · 자산 무시; web 파일의 비리터럴·미해석·패키지는 (e) 대상이 아니다 |
| TM-ui-thread-rules.mjs:230-if1 | term | C1 | red | 0.1s | node --test fail 1 · P3 값 전파 · P5 타입 전파 · 순환 그래프 · 창 쪽(renderer·preload) 경계; UT-01 judgeExecution (m) 배치 규칙 |
| TM-ui-thread-rules.mjs:230-and2 | term | C1 | red | 0.1s | node --test fail 1 · P3 값 전파 · P5 타입 전파 · 순환 그래프 · 창 쪽(renderer·preload) 경계; UT-01 judgeExecution (m) 배치 규칙 |
| TM-ui-thread-rules.mjs:230-and3 | term | C1 | red | 0.1s | node --test fail 7 · 정상 최소 트리는 위반이 없다; 값 import 구역 불일치 · 타입 전용 허용 · 자산 무시; web 파일의 비리터럴·미해석·패키지는 (e) 대상이 아니다 |
| TM-ui-thread-rules.mjs:233-if1 | term | C1 | red | 0.1s | node --test fail 2 · 미도달 등록 — fork-extension → data · tooling → node · 미등록·불일치·오등록 위반; P3 값 전파 · P5 타입 전파 · 순환 그래프 · 창 쪽(renderer·preload) 경계; UT-01 judgeExecution (m) 배치 규칙 |
| TM-ui-thread-rules.mjs:234-if1 | term | C1 | red | 0.1s | node --test fail 7 · 정상 최소 트리는 위반이 없다; 값 import 구역 불일치 · 타입 전용 허용 · 자산 무시; web 파일의 비리터럴·미해석·패키지는 (e) 대상이 아니다 |
| TM-ui-thread-rules.mjs:242-if1 | term | C1 | red | 0.1s | node --test fail 1 · P3 값 전파 · P5 타입 전파 · 순환 그래프 · 창 쪽(renderer·preload) 경계; UT-01 judgeExecution (m) 배치 규칙 |
| TM-ui-thread-rules.mjs:242-or2 | term | C1 | red | 0.1s | node --test fail 1 · P3 값 전파 · P5 타입 전파 · 순환 그래프 · 창 쪽(renderer·preload) 경계; UT-01 judgeExecution (m) 배치 규칙 |
| TM-ui-thread-rules.mjs:242-or3 | term | C1 | red | 0.1s | node --test fail 1 · P3 값 전파 · P5 타입 전파 · 순환 그래프 · 창 쪽(renderer·preload) 경계; UT-01 judgeExecution (m) 배치 규칙 |
| TM-ui-thread-rules.mjs:245-if1 | term | C1 | red | 0.1s | node --test fail 1 · P3 값 전파 · P5 타입 전파 · 순환 그래프 · 창 쪽(renderer·preload) 경계; UT-01 judgeExecution (m) 배치 규칙 |
| TM-ui-thread-rules.mjs:257-if1 | term | C1 | red | 0.1s | node --test fail 1 · P3 값 전파 · P5 타입 전파 · 순환 그래프 · 창 쪽(renderer·preload) 경계; UT-01 judgeExecution (m) 배치 규칙 |
| TM-ui-thread-rules.mjs:260-nullish1 | term | C1 | red | 0.1s | node --test fail 2 · 값 import 구역 불일치 · 타입 전용 허용 · 자산 무시; UT-01 judgeExecution (e) 구역 규칙; P3 값 전파 · P5 타입 전파 · 순환 그래프 · 창 쪽(renderer·preload) 경계 |
| TM-ui-thread-rules.mjs:260-nullish2 | term | C1 | red | 0.1s | node --test fail 1 · P3 값 전파 · P5 타입 전파 · 순환 그래프 · 창 쪽(renderer·preload) 경계; UT-01 judgeExecution (m) 배치 규칙 |
| TM-ui-thread-rules.mjs:261-if1 | term | C1 | red | 0.1s | node --test fail 2 · 값 import 구역 불일치 · 타입 전용 허용 · 자산 무시; UT-01 judgeExecution (e) 구역 규칙; P3 값 전파 · P5 타입 전파 · 순환 그래프 · 창 쪽(renderer·preload) 경계 |
| TM-ui-thread-rules.mjs:263-if1 | term | C1 | red | 0.1s | node --test fail 2 · 값 import 구역 불일치 · 타입 전용 허용 · 자산 무시; UT-01 judgeExecution (e) 구역 규칙; P3 값 전파 · P5 타입 전파 · 순환 그래프 · 창 쪽(renderer·preload) 경계 |
| TM-ui-thread-rules.mjs:278-if1 | term | C1 | red | 0.1s | node --test fail 1 · 미도달 등록 — fork-extension → data · tooling → node · 미등록·불일치·오등록 위반; UT-01 judgeExecution (m) 배치 규칙 |
| TM-ui-thread-rules.mjs:283-if1 | term | C1 | red | 0.1s | node --test fail 1 · 미도달 등록 — fork-extension → data · tooling → node · 미등록·불일치·오등록 위반; UT-01 judgeExecution (m) 배치 규칙 |
| TM-ui-thread-rules.mjs:287-if1 | term | C1 | red | 0.1s | node --test fail 1 · 미도달 등록 — fork-extension → data · tooling → node · 미등록·불일치·오등록 위반; UT-01 judgeExecution (m) 배치 규칙 |
| TM-ui-thread-rules.mjs:287-or2 | term | C1 | red | 0.1s | node --test fail 1 · 미도달 등록 — fork-extension → data · tooling → node · 미등록·불일치·오등록 위반; UT-01 judgeExecution (m) 배치 규칙 |
| TM-ui-thread-rules.mjs:287-or3 | term | C1 | red | 0.1s | node --test fail 1 · 미도달 등록 — fork-extension → data · tooling → node · 미등록·불일치·오등록 위반; UT-01 judgeExecution (m) 배치 규칙 |
| TM-ui-thread-rules.mjs:294-if1 | term | C1 | red | 0.1s | node --test fail 1 · 미도달 등록 — fork-extension → data · tooling → node · 미등록·불일치·오등록 위반; UT-01 judgeExecution (m) 배치 규칙 |
| TM-ui-thread-rules.mjs:302-if1 | term | C1 | red | 0.1s | node --test fail 3 · 결합 자리 ≠ 위치 → (m); 미도달 등록 — fork-extension → data · tooling → node · 미등록·불일치·오등록 위반; P3 값 전파 · P5 타입 전파 · 순환 그래프 · 창 쪽(renderer·preload) 경계 |
| TM-ui-thread-rules.mjs:302-and2 | term | C1 | red | 0.1s | node --test fail 1 · 미도달 등록 — fork-extension → data · tooling → node · 미등록·불일치·오등록 위반; UT-01 judgeExecution (m) 배치 규칙 |
| TM-ui-thread-rules.mjs:302-and3 | term | C1 | red | 0.1s | node --test fail 7 · 정상 최소 트리는 위반이 없다; 값 import 구역 불일치 · 타입 전용 허용 · 자산 무시; web 파일의 비리터럴·미해석·패키지는 (e) 대상이 아니다 |
| TM-check-ui-thread.mjs:119-if1 | term | C1b | red | 0.5s | node --test fail 1 · 타입 위치 import('…') 는 typeOnly: true 로 수집하고 비리터럴 타입 인자는 무시한다; UT-02 collectImports |
| TM-check-ui-thread.mjs:119-if2 | term | C1b | red | 0.4s | node --test fail 4 · 정적 import — 기본 · 이름 · 네임스페이스 · 부작용 · 타입 전용 · 모두 type 이름; export-from · import-equals · require · 동적 import 및 비리터럴; 타입 위치 import('…') 는 typeOnly: true 로 수집하고 비리터 |
| TM-check-ui-thread.mjs:121-if1 | term | C1b | red | 0.5s | node --test fail 1 · 타입 위치 import('…') 는 typeOnly: true 로 수집하고 비리터럴 타입 인자는 무시한다; UT-02 collectImports |
| TM-check-ui-thread.mjs:123-if1 | term | C1b | red | 0.5s | node --test fail 1 · new URL('./…', import.meta.url) 만 값 참조로 수집하고 근접 음성은 모두 제외한다; UT-02 collectImports |
| TM-check-ui-thread.mjs:123-and2 | term | C1b | red | 0.4s | node --test fail 4 · 정적 import — 기본 · 이름 · 네임스페이스 · 부작용 · 타입 전용 · 모두 type 이름; export-from · import-equals · require · 동적 import 및 비리터럴; 타입 위치 import('…') 는 typeOnly: true 로 수집하고 비리터 |
| TM-check-ui-thread.mjs:124-and1 | term | C1b | red | 0.4s | node --test fail 1 · new URL('./…', import.meta.url) 만 값 참조로 수집하고 근접 음성은 모두 제외한다; UT-02 collectImports |
| TM-check-ui-thread.mjs:125-and1 | term | C1b | red | 0.4s | node --test fail 1 · new URL('./…', import.meta.url) 만 값 참조로 수집하고 근접 음성은 모두 제외한다; UT-02 collectImports |
| TM-check-ui-thread.mjs:126-and1 | term | C1b | red | 0.4s | node --test fail 1 · new URL('./…', import.meta.url) 만 값 참조로 수집하고 근접 음성은 모두 제외한다; UT-02 collectImports |
| TM-check-ui-thread.mjs:127-and1 | term | C1b | red | 0.5s | node --test fail 1 · new URL('./…', import.meta.url) 만 값 참조로 수집하고 근접 음성은 모두 제외한다; UT-02 collectImports |
| TM-check-ui-thread.mjs:128-and1 | term | C1b | red | 0.5s | node --test fail 1 · new URL('./…', import.meta.url) 만 값 참조로 수집하고 근접 음성은 모두 제외한다; UT-02 collectImports |
| TM-check-ui-thread.mjs:129-and1 | term | C1b | red | 0.4s | node --test fail 1 · new URL('./…', import.meta.url) 만 값 참조로 수집하고 근접 음성은 모두 제외한다; UT-02 collectImports |
| TM-check-migrations-appendonly.mjs:151-if1 | term | C2 | red | 0.1s | node --test fail 1 · checkAppendOnly rejects modify/delete/rename of existing migrations |
| TM-check-migrations-appendonly.mjs:156-and1 | term | C2 | red | 0.7s | node --test fail 1 · 다른 쌍으로의 이동 → 위반; IT-01 마이그레이션 이동 판정 |
| TM-check-migrations-appendonly.mjs:157-and1 | term | C2 | red | 0.6s | node --test fail 1 · 다른 쌍으로의 이동 → 위반; IT-01 마이그레이션 이동 판정 |
| TM-check-migrations-appendonly.mjs:158-and1 | term | C2 | red | 0.6s | node --test fail 1 · 이름이 바뀐 이동 → 위반; IT-01 마이그레이션 이동 판정 |
| TM-check-migrations-appendonly.mjs:168-if1 | term | C2 | red | 0.6s | node --test fail 3 · 같은 이름의 정확 이동(core) → 통과; 같은 이름의 정확 이동(mail) → 통과; 태그 뒤 옛 자리에서 새 자리로 옮긴 저장소는 통과하고, 옮기며 한 파일을 고치면 실패한다 |
| TM-check-migrations-appendonly.mjs:237-spread1 | term | C2 | red | 0.7s | node --test fail 1 · 태그 뒤 옛 자리에서 새 자리로 옮긴 저장소는 통과하고, 옮기며 한 파일을 고치면 실패한다; IT-01 마이그레이션 이동 판정 |
| TM-harness-boundary.mjs:113-if1 | term | C3 | red | 2.1s | node --test fail 3 · OpenCode SDK 는 어느 주체든 v1 안에서만 import 한다; IT-02 OpenCode 버전 경계 (L5); L6 node 쪽 네 자리 어디서든 `child_process` 는 등록 파일 밖에서 막힌다 |
