# Verify — 0365-acp-only-adapter-output

> 절차 정본은 [`handoff-verify/SKILL.md`](../../../.agents/skills/handoff-verify/SKILL.md), 판정 표·확장 창은 [`docs/handoff/AGENTS.md`](../AGENTS.md). 판정 값은 게이트 결과 파일이 정본이다.

## 판정 — verify 1회째: **FAIL**

게이트 PASS · head CI green · 앱 생산 코드에서 찾은 결함 0 이지만, 막는 발견 셋(고침 구현자 3 · 설계자 0)이다. 실기 도구 이전이 §11 대로 되지 않았고(D1 · D2), 옮긴 시험 넷이 단언을 잃었는데 보고되지 않았다(D3). 다음 주체는 구현자(Claude)다.

| 항목 | 값 |
|---|---|
| 검증 세션 | 새 세션 · 에이전트 `claude` · 구현 trailer 도 `claude` · 다른 모델: **확인 불가** — 커밋 작성자는 Antigravity 이고 구현 모델이 저장소에 없다<br>PASS 를 주는 근거로는 쓸 수 없다. 막는 발견은 모두 아래 명령 · 줄로 다시 볼 수 있다 |
| 대상 | 구현 커밋 `c34295ef`(r1) · 설계 `f84d0a88` · 검증한 head `c34295ef` |
| 확장 창 | verify 1회째 — 창 안 · 사용자 요구 변경 ΔV로 다시 열린 노드: 없음 |
| 기준선 | 구현 커밋이 바꾼 plan 규범 행: 없음(`[구현자 기입]` 표제와 다섯 행만) · `tests/`·`gate.json` 변경 0 · Hook-Override 0 |
| 게이트 | [`evidence/gate/verify1.md`](evidence/gate/verify1.md) — **PASS** · 80 s / 600 s · 보호 시험 25/25 동일 · pair 11/11 · 변이 14(red 14 · green 0 · SKIP 0) · 찾은 것 0 |
| CI | `ci.yml` run `51268148125` **통과** — lint 0 error(20 warning) · vitest 파일 1415 통과 / 5 skip · 케이스 14882 통과(1 expected fail · 9 skip) · `node --test` 1577/1577<br>`handoff.yml` run `51268148134` 통과 |
| review 필요 | 불필요 — 게이트 회귀 없음 · 새어 나간 결함 보고 없음 |

### 체크리스트

| # | 확인 | 결과 · 근거 |
|---|---|---|
| 1 | pair ↔ 설계 | ⚠️ 보호 시험의 pair 는 해당 문장을 검사한다. VP-04(UT)는 옮긴 시험 넷에서 기대가 약해졌다 — D3 |
| 2 | production 경로 | ✅ AT · ST · IT 는 SDK · 서버만 흉내 내고 실물 어댑터를 지난다 |
| 3 | 핵심 자리 · 인용 · 동치 | ✅ 등록 동치 0 · §10 census 두 벌 재실행: 38줄 · 10줄, 미분류 0 · 목록만 0 |
| 4 | Decision · Product/UX end-to-end | ❌ D-076 의 "실기 도구까지"가 이름만 바뀌었다(D1 · D2). 앱 경로는 `prototype.patch` 의 모든 파일이 구현과 바이트 동일하다 |
| 5 | diff 실패 모드 | ❌ 도구의 오류 검사가 아무것도 잡지 못한다(D1) · 채널이 끝나면 기다림이 풀리지 않는다(D4)<br>앱 코드(읽기): 던짐 · 닫기 · 세션 전 실패 · OpenCode 신호 순서에서 문제 없음 |
| 6 | 역방향 탐색 | ✅ `scan-surface.sh HEAD~1..HEAD`: 형제 비대칭 0. 후보 목록은 끝부분만 봤고 거기서 새 미배선 export 는 없었다 |
| 7 | 사람 실기 경계 | ⚠️ 구현 보고는 실기 도구 다섯을 모두 실행 불가로 적었다. 둘은 로그인 없이 여기서 돈다 — D1 |
| 8 | 운영 산출물 | ⚠️ 다섯 필드 · trailer · `handoff.yml` 은 맞다. 구현 보고의 "모두 옮겼다"는 D1 과 다르고, D3 의 단언 삭제가 빠졌다 |

### 발견

| ID | 발견 | 출처 | 처리 | 근거 |
|---|---|---|---|---|
| D1 | 실기 도구 다섯이 종류 이름만 바꾸고 값의 자리(`acp` · `oo`)를 옮기지 않았다. 정상 실행이 실패하고, 오류 검사는 아무 일도 하지 않는다 | D-076 · §11 "실기 도구" 표 | **고침(구현자)** | 아래 "D1 재현" |
| D2 | `smoke-native-plugin-skills.mjs` 의 첫 채널(`:179`)이 `run()` 도 `close()` 도 없이 `:216` 에서 덮어써진다. 스킬 명령 입력과 꺼진 스킬 조건의 검사가 사라졌다 | §11 표 `eventBatches` → `run()` 과 기록 | **고침(구현자)** | 기준은 그 채널의 `eventBatches` 를 돌았다(`f84d0a88` 의 `:207`). 읽기로만 확인 — 도구가 D6 때문에 끝까지 돌지 않는다 |
| D3 | 옮긴 시험 넷의 기대가 약해지거나 사라졌고 구현 보고에 없다 | AC4 "바꾼 기대는 §11 의 두 이유뿐이다" · §11 "시험을 지울 때는 … 구현 보고에 적는다" | **고침(구현자)** | 아래 "D3 자리" |
| D4 | `smoke-opencode-retention.mjs` 의 `finishTurn()`(`:345`)이 `pushTurn` 뒤에야 기다림을 건다(`:411-412` · `:428-429`). 먼저 온 idle 은 잃고, 채널이 끝나도 풀리지 않는다 | §11 표 | 불필요(막지 않음) — 재현하지 못했다(`opencode` 없음). D1 과 함께 고치기를 권한다 | 기준은 채널이 끝나면 `channel ended` 를 던졌다. 지금은 `run()` 실패를 삼켜 240초 마감까지 기다린다 |
| D5 | 문서 · 주석 셋: `provider-runtime.md:47` 의 "17종"(코드에서 셀 수 있는 수) · `:43` 의 "제거됐으며"(이력) · `chatReducer.ts:407` 이 아직 "Stop hook 이 낸" 이라고 한다 | `docs/AGENTS.md` 작성 규칙 2 · 4 | 불필요(막지 않음) — 동작과 무관하다. 같은 턴에 고치기를 권한다 | 인벤토리 검사는 통과한다 |
| D6 | `smoke-native-plugin-skills.mjs` 가 없는 모듈 `/src/main/app/native-resource-sharing.ts` 를 부른다 | 범위 밖 | 불필요 — 기준에서도 같은 `ERR_LOAD_URL` 로 멈춘다. 후보 표 | `shareNativeResource` 는 `app/` 에서 이 스크립트에만 있다 |

#### D1 재현

세션 이벤트는 `{ type, sessionId, acp?, oo? }` 다(`shared/session-events.ts`). 상태 · 끝 사유는 `acp`, 본문 · 키 · 오류는 `oo` 에 있다.

| 도구(`app/scripts/`) | 남은 자리 | 관측 |
|---|---|---|
| `smoke-context-usage-sdk.mjs` | 옛 종류 `error` · `telemetry` 를 그대로 본다 | 실행: exit 1 — 네 묶음(A~D) 모두 `telemetry frame 0 !== 1`. 기준도 같다 — 회귀는 아니고 이전이 안 된 것이다 |
| `smoke-claude-extension-restart.mjs:156-163` | `event.state` · `event.text` · 종류 `error` | 실행: exit 1. `:159` 를 `event.acp?.state`, `:163` 을 `event.oo?.text` 로 바꾸면 **exit 0** |
| `smoke-extension-restart.mjs:204-211` | 위와 같은 세 자리 | 읽기 — 돌리지 않았다 |
| `transcript-layout/accepted-failures.mjs:202-226` | `ev.text` · `commit.messageKey` · 종류 `error` · `ev.state` · `ev.stopReason` · `boundary.boundary.id` | 읽기 — 실행은 했으나 root 권한 거부와 `opencode` 없음으로 앞에서 멈춰 근거로 쓰지 않는다 |
| `transcript-selection/probe.tsx:315-335` | `prompt.accepted` · `session.tool` 을 `oo` 없는 평평한 값으로 넣고 `as never` 로 가린다 | 읽기 — 창은 `prompt.accepted` 에 `oo` 가 없으면 버리고, `session.tool` 결과는 `oo.settled` 에서만 읽는다 |

- 재현: `cd app && npm rebuild better-sqlite3 && npx electron-vite build && node scripts/smoke-claude-extension-restart.mjs`. 사용량 도구는 `node scripts/smoke-context-usage-sdk.mjs`. 둘 다 묶인 CLI 와 로컬 모델 흉내로 돌고 로그인이 필요 없다.
- 거짓 성공: 종류 `error` 는 이제 없으므로 `events.find((event) => event.type === 'error')` 는 늘 비어 있다. 실패는 `session.state` 의 `oo.error` · `oo.failure` 로 온다.
- 사용량은 `session.state` 의 `acp.sessionUpdate === 'usage_update'`, 값은 `_meta['com.orcinus-orca/usage']` 로 오는 것을 실행에서 확인했다.

#### D3 자리

| 시험(`app/src/agent/adapters/`) | 잃은 단언 | 확인 |
|---|---|---|
| `claude/adapter.acp-port.test.ts:521` | `errors.length > 0` — 남은 `every` 는 빈 목록이라 늘 참이다 | `length > 0` 을 되살리면 실패한다(목록이 0개) |
| `claude/adapter.eventbatches.test.ts:113` | 실패 1개 · `responseInputIds: ['accepted']` · `category: 'stream_error'` → 문자열 포함 하나 | `claude/adapter.ts:1263` 을 지우면 기준에서는 이 시험이 red, 지금은 green |
| `opencode/v1/adapter.test.ts:857` | 하위 응답의 부모 `parentToolRunId: 'task'` | `opencode/v1/activity.ts:35` 의 부모를 지우면 기준에서는 red, 지금은 green |
| `opencode/v1/adapter.test.ts:1193` 뒤 | 입력 되비침(`inspect` · uuid) 기대 전체 | 되살리면 관측이 비어 있다. `user_message` 는 `adapter.persistent.test.ts:848` 이 본다 |

- 덮개는 남아 있다: 두 변이 모두 다른 시험(`acp-fact-carrier` · `activity` · `activity.contract`)이 red 로 잡는다. 앱 회귀는 아니다.
- 하위 응답의 부모는 이제 알림의 `sessionId`(하위 세션)로 나온다. 옮긴 도우미 `acpToObserved` 가 이 값을 버리고 `'s1'` 을 적는다.

### 구현자가 할 일

1. D1 의 도구 다섯을 `acp` · `oo` 자리로 옮기고, 실패는 `oo.error` · `oo.failure` 로 검사한다. 앞의 둘은 여기서 돌려 exit 0 을 보인다.
2. D2 의 첫 채널을 되살리거나 지운다. 지우면 잃은 검사를 구현 보고에 적는다.
3. D3 의 단언 넷을 ACP 자리에서 되살리거나, 어느 시험이 대신 보는지 구현 보고에 적는다. 늘 참인 단언은 남기지 않는다.
4. D4 · D5 는 같은 턴에 함께 고치기를 권한다.

### 사람 vs 에이전트

- 사람 실기로 남긴 것: 없음.
- 이 세션에서 못 본 것: OpenCode 실제 CLI(CI 에서도 skip) · Electron 화면 도구 · `smoke-extension-restart.mjs` 실행 · D4 의 실제 발생.
- 로컬에서 `claude-input.cli.integration.test.ts` 8건이 실패했다. 이 컨테이너가 root 라 CLI 가 권한 생략 모드를 거부한 것이고(로그 문구), CI 에서는 통과했다.

### 갱신한 곳

- plan `[검증자 기입] 파생 이슈`: D1~D6.
- INDEX: 0365 행 → verify / FAIL / Claude · 라운드 2 · H5 후보 행의 0365 표기. 대상 커밋 둘은 `git cat-file -t` = commit 이고 `git merge-base --is-ancestor <hash> origin/main` 거짓이라 브랜치 해시로 적었다.
- 후보 표: D6 한 행.

---

## 판정 — verify 2회째: **FAIL**

막는 발견은 하나다(고침 구현자 1 · 설계자 0). 게이트 PASS · head CI green · 앱 생산 코드 결함 0 이지만, 실기 도구 `transcript-layout` 의 두 파일이 아직 옛 자리를 읽어 실행이 실패한다(D7 — D1 의 남은 자리). 다음 주체는 구현자(Claude — D-011)다.

| 항목 | 값 |
|---|---|
| 검증 세션 | 새 세션 · 에이전트 `claude` · r2 구현 trailer 는 `gemini` — 다른 에이전트라 독립 충족 |
| 대상 | 구현 커밋 `1b8aeddf`(r2) · 설계 `f84d0a88` · 검증한 head `1b8aeddf` |
| 확장 창 | verify 2회째 — 창 안 · 사용자 요구 변경 ΔV로 다시 열린 노드: 없음 |
| 기준선 | r2 가 바꾼 plan 규범 행: 없음(`[구현자 기입]` 다섯 행과 파생 이슈 상태 칸만) · `tests/`·`gate.json` 변경 0 · Hook-Override 0 |
| 게이트 | [`evidence/gate/verify2.md`](evidence/gate/verify2.md) — **PASS** · 88 s / 600 s · 보호 시험 25/25 동일 · pair 11/11 · 변이 14(red 14 · green 0 · SKIP 0) · 찾은 것 0 |
| CI | `ci.yml` run `51279093253` **통과** — lint 0 error(20 warning) · vitest 파일 1415 통과 / 5 skip · 케이스 14882 통과(1 expected fail · 9 skip)<br>`handoff.yml` run `51279093204` 통과 |
| review 필요 | 불필요 — 게이트 회귀 없음 · 새어 나간 결함 보고 없음 |

### 체크리스트

| # | 확인 | 결과 · 근거 |
|---|---|---|
| 1 | pair ↔ 설계 | ✅ 보호 시험 · 계약 불변. VP-04 의 약해진 단언은 되살았다 — 아래 "D3 재확인" |
| 2 | production 경로 | ✅ r2 는 생산 코드를 바꾸지 않았다(`app/src` 변경은 시험 셋과 주석 하나) |
| 3 | 핵심 자리 · 인용 · 동치 | ✅ 등록 동치 0 · `gate.json` 불변(verify 1 의 census 결과가 그대로다) |
| 4 | Decision · Product/UX end-to-end | ❌ D-076 의 "실기 도구까지"가 `transcript-layout` 에서 끝나지 않았다 — D7. 앱 경로 변경은 없다 |
| 5 | diff 실패 모드 | ⚠️ `smoke-native-plugin-skills.mjs` 의 기다림이 채널 끝에 풀리지 않는다 — D8 |
| 6 | 역방향 탐색 | ✅ `scan-surface.sh ae271c5..HEAD`: 값 export 0 · 시험 전용 0 · 비대칭 0. 도구의 `ingestChatEvent` 호출은 D7 밖에서 모두 `acp` · `oo` 자리다 |
| 7 | 사람 실기 경계 | ⚠️ 구현 보고가 실행 불가로 적은 다섯 중 셋은 여기서 돌았다 — 아래 "실기 도구 실행" |
| 8 | 운영 산출물 | ⚠️ 다섯 필드 · trailer · `handoff.yml` 은 맞다. 구현 보고의 "`accepted-failures.mjs` 를 이전했다"는 D7 과 다르다 |

### 발견

| ID | 발견 | 출처 | 처리 | 근거 |
|---|---|---|---|---|
| D7 | `accepted-failures.mjs` 가 실패를 만들 때는 `fault.oo` 를 보지만 두 자리(`:155` · `:282`)는 옛 자리를 읽는다. 그 결과를 받는 `failure-cards.ts`(`:17` 타입 · `:90-102` · `:109` · `:147`)는 옮기지 않았다 | D-076 · §11 "실기 도구" 표(두 파일을 모두 적었다) · D1 의 남은 자리 | **고침(구현자)** | 아래 "D7 재현" |
| D8 | `smoke-native-plugin-skills.mjs` 는 첫 idle 이 오지 않으면 끝나지 않는다. 90초 마감이 채널을 닫아도 `firstIdle` · `secondIdle` · `peerIdle` · `restartIdle` 을 푸는 곳이 없다 | §11 표 | 불필요(막지 않음) — 읽기로만 봤다. 도구가 D6 때문에 그 앞에서 멈춘다 | 기준은 채널이 끝나면 반복이 끝나 단언이 실패했다. D4 와 같은 꼴이라 D6 을 고칠 때 함께 본다 |
| D9 | `smoke-opencode-retention.mjs:42-48` 이 없는 경로 `/src/main/adapters/opencode/v1/server.ts` 등을 부른다 | 범위 밖 | 불필요 — `ERR_LOAD_URL`. `f84d0a88` 에도 그 파일이 없고 도구의 같은 줄이 있다. D6 후보 행에 합친다 | D4 의 고침도 실행으로는 보지 못했다 |

#### D7 재현

`xvfb-run -a node scripts/check-transcript-history.mjs --layout` 이 두 파일을 함께 돌린다. root 컨테이너라 `IS_SANDBOX=1` 을, OpenCode 는 npm `opencode-ai@1.18.27` 실행 파일의 절대 경로를 `ORCINUS_ORCA_TEST_OPENCODE_EXE` 로 줬다.

| 트리 | 관측 |
|---|---|
| head 그대로 | exit 1 — `:283` 의 대조에서 기대값 여섯이 모두 `{ messageKey: undefined, error: undefined, failure: undefined }` |
| `accepted-failures.mjs` 두 자리만 `fault.oo` 로 임시 수정 | exit 1 — 기록 30 중 24 ok. 세 화면의 `acceptedFailures` · `reopenedFailures` 가 `Cannot read properties of undefined (reading 'failureId')` |
| `failure-cards.ts` 의 `fault.error` · `fault.failure` 도 `fault.oo` 로 임시 수정 | **exit 0** — 30/30 ok |

- 임시 수정은 모두 원복했다. 셋째 줄이 통과하므로 남은 자리는 이 두 파일이 전부다.
- typecheck 가 못 잡은 이유: `failure-cards.ts:33` 가 표본을 `as unknown as Record<string, Capture>` 로 받는다. 타입 `Fault` 도 `SessionEvent<'session.state'>` 에서 얻도록 고친다.

#### 실기 도구 실행

| 도구 | 결과 |
|---|---|
| `smoke-context-usage-sdk.mjs` · `smoke-claude-extension-restart.mjs` | exit 0 · exit 0 |
| `smoke-extension-restart.mjs`(OpenCode 1.18.27) | exit 0 — verify 1 에서 읽기로만 본 것 |
| `check-transcript-selection.mjs`(`transcript-selection/probe.tsx`) | exit 0 · `verdict: true` · 실패 0 |
| `check-transcript-history.mjs --layout` | exit 1 — D7 |
| `smoke-opencode-retention.mjs` · `smoke-native-plugin-skills.mjs` | 앞은 실행해 `ERR_LOAD_URL`(D9), 뒤는 돌리지 않았다(D6) |

#### D3 재확인 — 별도 worktree 에서 변이 하나씩

| 변이 | 시험 | 결과 |
|---|---|---|
| `claude/adapter.ts:1263` 삭제 | `adapter.eventbatches.test.ts` | red 2 / 5(verify 1 에서는 green) |
| `opencode/v1/activity.ts:35` 의 `parentToolRunId` 삭제 | `opencode/v1/adapter.test.ts` | red 1 / 32(verify 1 에서는 green) |

- `adapter.acp-port.test.ts:521` 은 `toHaveLength(0)` 이라 빈 목록을 실제로 검사한다. 입력 되비침은 `adapter.persistent.test.ts:848-856` 이 id 와 본문을 본다.

### 앞 발견의 처분

| ID | 처분 |
|---|---|
| D1 | 도구 넷은 닫힘(실행 확인). `accepted-failures.mjs` 는 일부만 — D7 로 잇는다 |
| D2 · D4 | 닫힘 — 읽기로만 확인(D6 · D9 때문에 실행 불가) |
| D3 · D5 | 닫힘 |

### 구현자가 할 일

1. D7 의 두 파일을 `fault.oo` 자리로 옮기고 `Fault` · `Step.events` 타입을 세션 이벤트로 바꾼다.
2. 위 명령으로 `--layout` 을 돌려 exit 0(30/30)을 구현 보고에 적는다.

### 사람 vs 에이전트

- 사람 실기로 남긴 것: 없음.
- 이 세션에서 못 본 것: `smoke-native-plugin-skills.mjs` 와 `smoke-opencode-retention.mjs` 의 본 흐름(D6 · D9).

### 갱신한 곳

- plan `[검증자 기입] 파생 이슈`: D1 상태 · D7~D9.
- INDEX: 0365 행 → verify / FAIL / Claude · 라운드 3 · H5 후보 행의 0365 표기. `1b8aeddf` 는 `git cat-file -t` = commit 이고 `origin/main` 의 조상이 아니라 브랜치 해시로 적었다.
- 후보 표: D6 행에 D8 · D9 를 합쳤다.

---

## 판정 — verify 3회째: **PASS**

막는 발견 0(고침 구현자 0 · 설계자 0)이다. 게이트 PASS · head CI green 이고, 남아 있던 D7 은 `--layout` 을 다시 돌려 30/30 으로 닫혔다. 다음 주체는 없다 — 시리즈의 다음은 0366 READY 설계다.

| 항목 | 값 |
|---|---|
| 검증 세션 | 새 세션 · 에이전트 `claude` · r3 구현 trailer 는 `gemini` — 다른 에이전트라 독립 충족<br>r1 은 구현 모델이 확인 불가였다(verify 1). 그래서 r1 의 핵심 생산 diff 를 이번에 직접 다시 읽었다 — 아래 "직접 읽은 것" |
| 대상 | 구현 커밋 `52e7b736`(r3) · 설계 `f84d0a88` · 검증한 head `52e7b736` |
| 확장 창 | verify 3회째 — 창 밖 · 사용자 요구 변경 ΔV로 다시 열린 노드: 없음 |
| 기준선 | r3 이 바꾼 plan 규범 행: 없음(`[구현자 기입]` 다섯 행과 D7 상태 칸만) · 설계 커밋 뒤 `tests/`·`gate.json` 변경 0 · `check-handoff.mjs --range f84d0a8^..HEAD` 6 커밋 위반 0 · Hook-Override 0 |
| 게이트 | [`evidence/gate/verify3.md`](evidence/gate/verify3.md) — **PASS** · 91 s / 600 s · 보호 시험 25/25 동일 · pair 11/11 · 변이 14(red 14 · green 0 · SKIP 0) · 찾은 것 0 |
| CI | `ci.yml` run `51301196492` **통과** — lint 0 error(20 warning) · vitest 파일 1415 통과 / 5 skip · 케이스 14882 통과(1 expected fail · 9 skip) · `node --test` 1577/1577<br>`handoff.yml` run `51301196418` 통과 |
| review 필요 | 불필요 — 게이트 회귀 없음 · 새어 나간 결함 보고 없음 |

### 체크리스트

| # | 확인 | 결과 · 근거 |
|---|---|---|
| 1 | pair ↔ 설계 | ✅ 직접 읽은 AT-02 는 §3-1 의 칸을, IT-01(OpenCode)은 D-073 의 차례 · 미룸 · 거절 · 닫힘을 검사한다. 나머지 pair 는 게이트 통과로 봤다 |
| 2 | production 경로 | ✅ IT-01 은 서버 접속만 흉내 내고 실물 `openCodeChannel` 의 `run()` · `pushTurn` 을 지난다. r3 의 `app/src` 변경 0 |
| 3 | 핵심 자리 · 인용 · 동치 | ✅ C1~C6 인용이 AC2 · AC3 · AC4 · AC8 과 D-071 · D-073~D-075 · D-077 에 맞다 · 등록 동치 0<br>§10 census 두 벌 재실행: 38줄 · 10줄, 미분류 0 · 목록만 0 |
| 4 | Decision · Product/UX end-to-end | ✅ D-076 의 실기 도구 이전이 끝났다(D7). 골든 VP-08 82/82 로 저장 행 · 창 결과가 기준과 같다 |
| 5 | diff 실패 모드 | ✅ 아래 "직접 읽은 것" — 기준과 다른 결과는 §8-B 뿐이다 |
| 6 | 역방향 탐색 | ✅ `scan-surface.sh f84d0a8..HEAD`: 형제 비대칭 0. 참조 0 · 시험 전용으로 나온 값 이름을 기준과 대조했고 이번에 새로 고아가 된 것은 없다<br>`app/scripts` 에 옛 종류 문자열 0 · 값의 옛 자리 읽기 0 |
| 7 | 사람 실기 경계 | ✅ 없음 |
| 8 | 운영 산출물 | ✅ 다섯 필드 · trailer · `handoff.yml` 이 맞다. 바뀐 `app/src/AGENTS.md` 두 줄은 이름 정정이고 비밀 · 일회성 정보가 없다 |

#### D7 재확인

`IS_SANDBOX=1 ORCINUS_ORCA_TEST_OPENCODE_EXE=<opencode-ai 1.18.27 의 실행 파일> xvfb-run -a node scripts/check-transcript-history.mjs --layout` 을 head 의 별도 worktree 에서 돌렸다.

| 본 것 | 결과 |
|---|---|
| 종료 코드 · 기록 | exit 0 · 30 중 ok 30 · 서로 다른 화면/시나리오 30(`acceptedFailures` · `reopenedFailures` 포함) |
| 타입 | `npm run typecheck:{node,web,test}` 오류 0. web 설정이 `failure-cards.ts` 를 포함한다 · 두 파일 eslint 0 |
| 남은 `legacyToSessionEvent` | `transcript-layout/probe.tsx:358` 하나 — 세션 이벤트를 그대로 돌려주는 가지(`legacySessionEvent.testfixture.ts:324-340`)만 지난다. 결함이 아니다 |

#### 직접 읽은 것 — r1 생산 diff

| 자리 | 확인 |
|---|---|
| `opencode/v1/channel.ts` | 묶음 큐 · 깨우기 · 되비침 묶음만 사라졌다. 거절 · 닫힘이면 미룬 줄을 버리고, `run()` 은 `pump` 를 기다린 뒤 닫고 `unbound` 를 돌려준다 |
| `claude/adapter.ts` · `mock.ts` | 갱신 → 사실의 차례가 두 자리에 그대로 있다. 던짐 · 중단 · 답 없이 닫힌 흐름에서 남은 입력을 먼저 알린다 |
| `claude/input-receipts.ts` | 표시만 한다. 넘긴 uuid 가 아니면 `own` 에 짝이 없어 아무 일도 하지 않는다 |
| 세션 id 바꿈 | Claude `routeSessionId` 와 OpenCode `acpClient` 감싸개가 갱신 · 사실을 모두 바꾼다 |
| `wait-phase.ts` · `recovery.ts` · `types.ts` · `shared/` · `data/` | 표 이동 · 삭제 · 타입 이름 교체뿐이다 |

### 발견

| ID | 발견 | 출처 | 처리 | 근거 |
|---|---|---|---|---|
| — | 새 발견 없음 | — | — | — |

- D7: 닫힘 — 위 실행.
- D6 · D8 · D9: 그대로 INDEX 후보 표에 있다(범위 밖 · 막지 않음).

### 사람 vs 에이전트

- 사람 실기로 남긴 것: 없음.
- 이 세션에서 다시 돌리지 않은 것: 나머지 실기 도구. verify 2 가 넷을 exit 0 으로 봤고, 그 뒤 바뀐 앱 파일은 `transcript-layout` 의 둘뿐이다(`git diff --name-only 1b8aedd HEAD -- app`).
- 못 본 것: `smoke-native-plugin-skills.mjs` · `smoke-opencode-retention.mjs` 의 본 흐름(D6 · D9) · 옮긴 비보호 시험 95 파일의 기대를 하나씩 대조하는 일(게이트 · CI 통과와 verify 1 · 2 의 D3 확인으로 갈음).

### 갱신한 곳

- plan `[검증자 기입] 파생 이슈`: D7 상태에 실행 확인을 더했다.
- INDEX: 0365 행을 archive history 로 옮김 · H5 후보 행의 0365 표기 PASS · 0366 행의 선행 표기. 대상 커밋은 `git cat-file -t` = commit 이고 `origin/main` 의 조상이 아니라 브랜치 해시로 적었다.
- 후보 표: 새 행 없음.
