# Verify — 0361-shell-lifecycle-names

> 절차 정본은 [`handoff-verify/SKILL.md`](../../../.agents/skills/handoff-verify/SKILL.md), 판정 표·확장 창은 [`docs/handoff/AGENTS.md`](../AGENTS.md). 판정 값은 게이트 결과 파일이 정본이다.

## 판정 — verify 1회째: **PASS**

게이트 PASS · head CI green · 고침 0(구현자 0 · 설계자 0). 사람 실기 없음(사용자 대면 변화 0 · B2) — 다음 주체 없음, 보드 행은 archive 로 옮긴다.

| 항목 | 값 |
|---|---|
| 검증 세션 | 새 세션 · 에이전트 `claude` · 구현 턴(r1 `claude`)과 다른 모델: 예 |
| 대상 | 구현 커밋 `ef1eb437`(r1) · 사본 `3644f6cf` · 설계 `f803c094` · 검증한 head `ef1eb437` |
| 확장 창 | verify 1회째 — 창 안 · 사용자 요구 변경 ΔV로 다시 열린 노드: 없음 |
| 기준선 | 구현 커밋이 바꾼 plan 규범 행: 없음(`git diff 3644f6c ef1eb43 -- plan.md` 의 바뀐 줄은 `[구현자 기입]` 다섯 행뿐) · 보호 시험·`gate.json` 변경은 설계 커밋 `f803c094` 뿐 · 사본 4/4 `cmp` 동일 · Hook-Override 0(`check-handoff.mjs --overrides`) |
| 게이트 | [`evidence/gate/verify1.md`](evidence/gate/verify1.md) — **PASS** · 12 s / 600 s · 보호 시험 4/4 동일 · pair 4/4 · 변이 6(red 6 · green 0) · 찾은 것 0 |
| CI | `ci.yml` run `49980246375` **통과** — 가드 6 · lint 0 error(20 warning) · typecheck `error TS` 0 · vitest 파일 1390 통과 / 5 skip · 케이스 14560 통과(1 expected fail · 9 skip) · `node --test` 1576/1576 · 호스트 기동·preload 스모크 OK. `handoff.yml` run `49980246309` 통과 |
| review 필요 | 불필요 |

- 첫 게이트 실행은 `app/node_modules` 가 없어 pair 0/4(`Node.js v22.23.5` 만 출력)로 끝났다 — 환경 원인. 결과 파일을 지우고 `ELECTRON_SKIP_BINARY_DOWNLOAD=1 npm ci` 뒤 깨끗한 트리에서 다시 돌린 결과가 위 정본이다.

### 체크리스트

| # | 확인 | 결과 · 근거 |
|---|---|---|
| 1 | pair ↔ 설계 | ✅ AT-01 은 ADR-029 · 실행 모델 행 · ADR-015 · 목록 · 라우팅을 대조(AC1) · IT-01 은 다섯 이름 수락 · 옛 셋과 빈 id 거부(AC2) · ST-01 은 승격 차례 `busy:새 → idle:옛` 과 진입점 셋(AC3) · ST-02 는 §5 상태표 다섯 행 · 변화 수 · `[1, 2, 1]`(AC4) |
| 2 | production 경로 | ✅ ST-01 은 실물 `createLifecycleEmitter` 출력을 `HostToShellSchema.parse` 로 통과시킨다(`lifecycle-emitter.names.test.ts:16-19`) · ST-02 는 실물 `LifecycleState`. 배선 `discardSession → sessionDeleted` 는 `host-assemblies-order.test.ts:110-112` 가 잠근다 · 셸 소비 `host-link.ts:34` 는 변경 없음 |
| 3 | 핵심 자리 · 인용 · 동치 | ✅ C1 `lifecycle-emitter.ts:41-55`(busy·idle `:45-46` · 진입점 `:49-53`) · C2 `lifecycle-state.ts:12-46`(갈래 `:15·19·27·32·40`) 좌표가 head 와 맞다. M1~M4 · 항 변이 2 모두 red. 동치 등록 0 |
| 4 | Decision · Product/UX end-to-end | ✅ D-001 스키마(`host-protocol.ts:15·17·19·21·23`) → 방출(`lifecycle-emitter.ts:36` 타입이 `LifecycleEvent['type']`) → 셸 갈래. D-003 옛 이름은 컴파일·스키마 양쪽에서 막힌다 · D-004 `bootstrap.ts:390` · D-005 창 채팅 `turn.ended`(`ipc.ts:815` · `claude/adapter.ts:1063` · `opencode/v1/map.ts:276`) 그대로 |
| 5 | diff 실패 모드 | ✅ 이름만 바뀌고 전이·차례·조건(`if (sessionId)`)은 기준 트리와 같다(diff 의 바뀐 코드 줄은 리터럴·타입·진입점 이름뿐). 다른 빌드 혼용은 B1 경계 · 이벤트는 저장되지 않아 남는 옛 데이터 없음 |
| 6 | 역방향 탐색 | ✅ `scan-surface.sh 57d39f896..ef1eb43` 후보 5(`ShellMirrorSchema` · `ShellMirror` · `LifecycleEmitterDeps` · `LeaseIdentity` · `LIFECYCLE_SAMPLE`)는 이 diff 가 만들거나 바꾸지 않은 기존 export. 옛 이름 잔여: `rg 'turn\.started\|session\.ended\|sessionEnded' app/src app/scripts` = 퇴역 목록(보호 시험 2) · 로그 이벤트 `chat.turn.started`(별개 계약)뿐 |
| 7 | 사람 실기 경계 | ✅ 없음 — 사용자 대면 문자열·상태 변화 0(B2). 셸 상태는 ST-02 · `lifecycle-state.contract.test.ts` 가 덮는다 |
| 8 | 운영 산출물 | ✅ `[구현자 기입]` 다섯 필드 · trailer 파싱(`handoff.yml` 통과 · 훅) · INDEX 대상 커밋은 자리표시자(검증자 기입) · `AGENTS.md`·`CLAUDE.md` 변경 0 · `ui-thread-rules.mjs` 에 새 정책 시험 등록(CI 프로세스 경계 가드 통과) |

### 발견

| ID | 발견 | 출처 | 처리 | 근거 |
|---|---|---|---|---|
| D1 | `docs/decisions/README.md` 목록에서 029 행이 015 와 016 사이에 들어갔다(번호 순서 밖) | 체크리스트 8 · AC1 | 불필요 — AC1 은 행의 존재만 요구 · 링크 동작 | `README.md:44` · 기존에도 026 이 025 앞(`:54-55`). 다음 ADR 추가 때 순서를 맞추면 된다 |
| D2 | 첫 게이트 실행 pair 0/4 | 게이트 | 불필요 — 환경(`node_modules` 미설치) | 설치 뒤 같은 head 에서 pair 4/4 · 변이 6/6 red |

### 사람 vs 에이전트

- 사람 실기로 남긴 것: 없음.

### 갱신한 곳

- plan `[검증자 기입] 파생 이슈`: D1.
- INDEX: 0361 행을 archive history 로 옮김(PASS · 사람 실기 없음). 대상 커밋 `ef1eb437` — `git cat-file -t` = commit · `git merge-base --is-ancestor ef1eb437 origin/main` = 1(브랜치 해시, `main` 미병합).
- 후보 표: 없음.
