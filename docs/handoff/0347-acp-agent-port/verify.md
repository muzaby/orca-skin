# Verify — 0347-acp-agent-port

> `docs/handoff/0347-acp-agent-port/verify.md`에 회차마다 절을 더한다. 절차 정본은 [`handoff-verify/SKILL.md`](../../../.agents/skills/handoff-verify/SKILL.md),
> 판정 표·확장 창은 [`docs/handoff/AGENTS.md`](../AGENTS.md). 판정 값은 게이트 결과 파일이 정본이다.

## 판정 — verify 1회째: **PASS**

PASS — 막는 발견 0(고침 구현자 0 · 설계자 0). 다음 주체 없음(종료).

| 항목 | 값 |
|---|---|
| 검증 세션 | 새 세션 · 에이전트 `claude` · 구현 턴과 같은 에이전트, 다른 모델: 예(구현 r1.1~r1.3 커밋의 모델과 다름. r1 커밋은 모델 표기 없음 — 최종 코드는 r1.2·r1.3 이 덮는다) |
| 대상 | 구현 커밋 r1 `72022ae` · r1.1 `26271c2` · r1.2 `c94cd7c` · r1.3 `e388f83` · 설계 `ad03759` · ΔV1 `98c19a9` · ΔV2 `d913761` · 검증한 head `e388f83` |
| 확장 창 | verify 1회째 — 창 안 · 사용자 요구 변경 ΔV로 다시 열린 노드: 없음 |
| 기준선 | 구현 커밋이 바꾼 plan 행: `[구현자 기입]` 절만(r1.1·r1.2·r1.3 diff 확인) · 보호 시험·`gate.json` 설계 커밋 밖 변경: 없음(`git log b38a3b7f..HEAD -- tests gate.json` = 설계 3커밋) · `check-handoff.mjs --overrides` Hook-Override 0건 |
| 게이트 | [`evidence/gate/verify1.md`](evidence/gate/verify1.md) — **PASS** · 141 s / 600 s · 보호 시험 5/5 · pair 8/8 · 변이 106(red 103 · green 3 = 등록 동치) · 찾은 것 0 |
| CI | head `e388f83` GitHub Actions `CI`(run 48776072755) **통과** — lint 0 error·20 warning · typecheck · vitest 1303 파일 통과/3 skip · 14084 케이스 통과(AT-01 `claude-acp-port.cli.integration` 4/4 · AT-03 3/3 포함) · `node --test` 1548/1548 · 호스트·preload 스모크 통과. `Handoff protocol`(run 48776072745) 통과 |
| review 필요 | 불필요 — 회귀·새어 나간 결함·9회째 CLOSED 없음 |

- 직전 head `c94cd7c`(r1.2)의 CI 는 Lint 단계에서 실패했다 — 새 UT 2파일(`acp-signals.test.ts:5` · `acp-shadow.test.ts:4`)의 `explicit-function-return-type` 오류, 로컬 `eslint --no-fix` 로 재현. r1.3 이 반환 타입·prettier 정렬만 바꿔 닫았다(diff 확인 — 단언 변경 없음).

### 체크리스트

| # | 확인 | 결과 · 근거 |
|---|---|---|
| 1 | pair 시험이 설계 문장을 검사 | ✅ AT-01 4건이 AC1(삽입 → 본문 → 응답 · 같은 키 같은 id · 모델 요청 1회 · sessionId 하나)·AC2(접힘 · 승인 대기)·AC3(cancel · -32602)를 단언(`claude-acp-port.cli.integration.test.ts:224-394`). ST-01 12건 = §5 상태표 행 · IT-01 8건 = 표 M S1·S2·S3·S5·S6 · IT-03 2건 = client 배선·그림자 무예외 |
| 2 | production 경로 | ✅ AT-01 은 번들 CLI + 실제 `ClaudeAdapter`, IT-03 은 실제 `SessionRuntime`. 기본 client 는 `runtime-entry.ts:57` 의 `new SessionRuntime(adapter)` 가 생성자 기본값으로 싣는다 · `routeNativeSession` 은 `...live` 로 `acp` 를 넘긴다(`recovery.ts:6-7`) |
| 3 | 핵심 자리 · 인용 · 동치 | ✅ C1~C6 범위가 현재 파일과 맞다(C1 1-142 · C5 239-251 = `waitKey`·`ask`). 동치 3건을 코드로 읽었다 — `624-nullish2`(null 도 `!bound` 로 모아 두기) · `1010-or1`(속성 없음 = `undefined == null`) · `1265-ternary1`(키 없을 때 `get(undefined)` 늘 `undefined`). 근거 충분 |
| 4 | Decision · Product/UX | ✅ D-004 창 출력 불변(배치 `yield` 그대로 · VP-10 190 통과) · D-008 배선 규칙 1~5(`adapter.ts:1012·1120-1126·1149-1153·1234·1257·1292`) · D-010 키·거부 시 키 비움(`:1264-1266·1283-1288`) · D-012 하위 에이전트 승인 제외(`:244`) · D-020 uuid 없는 하네스 입력 새 id(`:1122`) |
| 5 | diff 실패 모드 | ✅ 아래 D1~D3(불필요). 스트림 실패는 `ended(error)` 이고 cancel 요청 뒤면 수명 기계가 cancelled 로 바꾼다 · 중단 실패는 오류를 내지 않고 `close()` 가 idle(cancelled) · 닫힘 뒤 prompt 는 -32603, 대기 prompt 는 -32800 · client 예외는 `send` 가 삼킨다 |
| 6 | 역방향 탐색 | ✅ `scan-surface.sh b38a3b7f..HEAD`: 값 미사용 0. 테스트 전용 후보 `claudeEnded`·`claudeInsertedIds`·`claudeRunning` 은 같은 파일의 `ClaudeAcpSignals.map` 이 쓰고 `ACP_INVALID_PARAMS` 는 `acpPromptText` 가 쓴다 · `buildTurnContent`·`ClosePolicy` 는 이번 diff 밖 · 형제 비대칭 0 |
| 7 | 사람 실기 | 없음 — 실제 CLI 동작은 AT-01 이 CI(windows-latest)에서도 돈다 |
| 8 | 운영 산출물 | ✅ `[구현자 기입]` 5필드(r1~r1.3) · trailer 파싱(`git log -1 --format='%(trailers:only=true)' e388f83` · `Handoff protocol` 통과) · 바뀐 `AGENTS.md` 없음 · 문서 ADR-017·용어집·`provider-runtime.md` 는 AT-03 이 잠금 |

### 발견

| ID | 발견 | 출처 | 처리 | 근거 |
|---|---|---|---|---|
| — | 게이트 찾은 것 | `verify1.json` | — | 0건 |
| D1 | 복구 전송에서 초기 입력의 `user_message.content` 는 `req.text` 이고, 하네스에 넣는 글은 `recoveredPrompt(history, text)` 다 | 체크 5 · `adapter.ts:615-618·627-628` | 불필요(근거) | 사용자 입력 글을 보고하는 쪽이 ACP `user_message` 뜻에 맞고, AC·Decision 은 content 를 정하지 않는다. 그림자는 본문을 기록하지 않는다(D-004) |
| D2 | `acp.prompt` 가 입장 거부되면 `acpSignals.deliver` 한 uuid 가 `delivered` 에 남는다 | 체크 5 · `adapter.ts:1270-1280` | 불필요(근거) | 그 uuid 는 하네스에 넘어가지 않아 삽입될 수 없다 — 관측 차이 없음, 채널 수명 동안 거부 수만큼의 메모리 |
| D3 | `promptKeys` 가 채널 수명 동안 키를 지우지 않는다 | 체크 5 · `adapter.ts:1283-1288` | 불필요(선언 경계 안) | D-010 "같은 키는 같은 응답" · §14 의 `seen` 과 같은 수명. H4 가 prompt 를 처음 부른다 |

못 본 것: 로컬 전체 vitest 의 DB 재실행은 사용자 요청으로 중단했다 — 판정은 head CI(windows-latest, 전 단계 통과)로 한다. 로컬 첫 실행(Electron ABI)의 실패 414건은 bindings 부재 406 · root 실행 Claude CLI 8(`claude-input.cli.integration`)로 이번 변경 파일 밖이다.

환경: `ELECTRON_SKIP_BINARY_DOWNLOAD=1 npm ci`(SDK 0.3.337) 뒤 게이트를 돌렸다. 검증 중 원격 브랜치에 r1.3 이 올라와 그 head 로 리베이스하고 게이트를 다시 돌렸다(r1.2 head 의 첫 게이트 결과는 버렸다).

### 사람 vs 에이전트

- 사람 실기로 남긴 것: 없음.

### 갱신한 곳

- plan `[검증자 기입] 파생 이슈`: D1~D3(불필요).
- INDEX: 0347 행을 archive history 로 옮김 — 대상 커밋은 `git cat-file -t` commit · `origin/main` 조상 아님(`claude/awesome-hamilton-eu9lnm` 해시).
- 후보 표: 없음.
