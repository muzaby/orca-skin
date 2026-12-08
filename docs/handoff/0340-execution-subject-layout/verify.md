# Verify — 0340-execution-subject-layout

> 절차 정본은 [`handoff-verify/SKILL.md`](../../../.agents/skills/handoff-verify/SKILL.md), 판정 표·확장 창은 [`docs/handoff/AGENTS.md`](../AGENTS.md). 판정 값은 게이트 결과 파일이 정본이다.

## 판정 — verify 1회째: **PASS**

PASS. 막는 발견 0(고침 구현자 0 · 설계자 0)이고 다음 주체는 없다(종료). 사람 실기 항목이 없어 INDEX 행을 archive history로 옮긴다.

| 항목 | 값 |
|---|---|
| 검증 세션 | 구현한 대화가 아닌 세션 · 에이전트 `claude` · 구현 에이전트는 `gemini`(다른 에이전트라 모델 조건 해당 없음) · 이 세션은 V1 설계를 한 대화다(rev 2·구현은 Gemini) |
| 대상 | 구현 커밋 `2da9756b`·`fddeb821`·`b533e222`·`1d790947`(r1, Gemini) · 설계 `dcbcb016`(V1)·`5436f8af`(V1 rev 2) · 검증한 head `1d790947` |
| 확장 창 | verify 1회째 — 창 안 · 사용자 요구 변경 ΔV로 다시 열린 노드: 없음 |
| 기준선 | 구현 커밋이 바꾼 plan 규범 행: 없음(`1d790947`은 `[구현자 기입]`만) · 보호 시험·`gate.json`·타 handoff 원본은 설계 커밋 밖 변경 없음(`check-handoff.mjs --range ebd45d5d7..HEAD` 6커밋 위반 0, 범위 내 Hook-Override 0) |
| 게이트 | [`evidence/gate/verify1.md`](evidence/gate/verify1.md) — **PASS** · 140 s / 600 s · 보호 시험 5/5 · pair 10/10 · 변이 126(red 126 · green 0 · SKIP 0) · 찾은 것 0 |
| CI | head `1d790947`의 GitHub Actions 통과 — `ci.yml` run 47751621463: vitest 1219파일 통과(3 skip)·13740케이스 통과(1 expected fail · 4 skip) · `node --test` 1388/1388 · lint error 0 · warning 20 · typecheck·마이그레이션·인벤토리·프로세스 경계·호스트·preload 스모크 success. `handoff.yml` run 47751621415 success |
| review 필요 | 불필요 — 회귀·새어 나간 결함·CLOSED 없음 |

### 체크리스트

| # | 확인 | 결과 · 근거 |
|---|---|---|
| 1 | pair 시험 ↔ 설계 | ✅ AT-01(배치·자리)·AT-02(이동 전용)·AT-03(새 자리 표기)·IT-01(구역 e·배치 m·마이그레이션)·IT-02(ESLint L1~L7) 모두 PASS. rev 2 정정(R12 앵커 고유화 · VP-09 30파일 · S1~S4 · AT-01 `vi.mock` 해석)은 기준을 넓히기만 하고 완화한 AC는 없다(`git diff dcbcb016 5436f8af`) |
| 2 | production 경로 | ✅ IT-01은 `scripts/ui-thread-rules.mjs` `judgeExecution`·`check-ui-thread.mjs` 실물을, IT-02는 `eslint.config.mjs`를 실제 ESLint로 돌린다. AT-01·AT-02는 실제 트리를 스캔한다 |
| 3 | 핵심 자리·인용 | ✅ C1 `ui-thread-rules.mjs:1-354`가 `zoneOf`(:110)·`judgeExecution`(:134-309) 전부를 덮는다(파일 811줄, 354 뒤는 `SYNC_REGISTRY`·`ALLOWED` 자료). C1b `check-ui-thread.mjs:76-142` = `collectImports`. C2·C3 범위 안에 변경 함수 포함. 좌표 정정 불요 · 동치 등록 0 |
| 4 | Decision · Product/UX | ✅ 빌드 산출 이름 불변(CI 스모크 success) · 마이그레이션은 `movedFrom`+R100+같은 basename만 허용(`check-migrations-appendonly.mjs:150-170`) · 하네스 경계는 `subjectFree`로 주체 무관(`harness-boundary.mjs:33`) · 주체 `AGENTS.md` 4 + `app/src/AGENTS.md`, `CLAUDE.md` stub 모두 `@AGENTS.md` |
| 5 | diff 실패 모드 | ✅ 마이그레이션 이동+수정은 `-M100%`로 rename이 안 잡혀 D가 위반으로 남는다(fail-closed) · 미도달 파일은 `ALLOWED.m.unreached` 미등록이면 (m) 위반 · 리터럴이 아닌 지정자는 node 쪽에서 (e) 위반(`ui-thread-rules.mjs:159`) |
| 6 | 역방향 탐색 | ✅ 순수 이동(R 1102 · A 14 · D 1 · M 97) — `scan-surface.sh`는 이동 1102파일 전부를 후보로 내 쓸모가 없어 돌리지 않았다. 새 export(`zoneOf`·`joinSubject`·`judgeExecution`·`NODE_SIDE`)는 `check-ui-thread.mjs`와 UT가 소비한다. A/D 1쌍은 `opencode-retention.testfixture.ts` main→node(Q 규칙) |
| 7 | 사람 실기 경계 | ✅ 없음 — plan §146 "사람 실기 항목: 없음" |
| 8 | 운영 산출물 | ✅ INDEX IMPL_DONE·다음 주체 검증자 · `[구현자 기입]` 다섯 필드 채움 · trailer 파싱(handoff.yml success) · 새 `AGENTS.md` 5개에 이메일·IP·토큰 패턴 0(`rg` 검사) |

### 발견

| ID | 발견 | 출처 | 처리 | 근거 |
|---|---|---|---|---|
| D1 | `app/scripts/smoke-native-plugin-skills.mjs:177`이 존재하지 않는 `/src/main/app/native-resource-sharing.ts`를 가리킨다 | `verify1.md` VP-03 정보 행 | 불필요(범위 밖) | 게이트가 "기준 트리에서도 풀리지 않는 표기"로 판정 — 0340 이전부터 있던 낡은 표기이고 plan §10 `census` 제외 사유("기준에도 없던 smoke") |
| D2 | AT-01 `isViMock`의 `callee.arguments === undefined`는 PropertyAccessExpression에서 항상 참이라 쓸모없는 항이다 | `tests/execution-layout.test.mjs` 직접 읽음 | 불필요 | 판정 결과를 바꾸지 않는다(항상 참 항). 보호 시험 원본이라 고치려면 설계 커밋이 필요하고 이득이 없다 |

### 사람 vs 에이전트

- 사람 실기로 남긴 것: 없음.

### 갱신한 곳

- plan `[검증자 기입] 파생 이슈`: D1·D2(불필요).
- INDEX: 0340 행을 [`INDEX-history.md`](../../archive/handoffs/INDEX-history.md)로 이동 · 대상 커밋은 `git cat-file -t` = commit, `origin/main` 미병합(PR 브랜치 해시) · 후보 표 단계 3 행 비고를 "착수 가능(0340 PASS)"로.
- 운영 메모: 첫 게이트 실행 중 작업 트리를 잠시 checkout해 그 실행을 폐기하고 깨끗한 트리에서 다시 돌렸다 — `verify1.*`는 재실행 결과다.
