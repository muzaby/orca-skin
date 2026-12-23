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
