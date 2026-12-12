# Verify — 0350-acp-session-processor

> `docs/handoff/0350-acp-session-processor/verify.md`에 회차마다 절을 더한다. 절차 정본은 [`handoff-verify/SKILL.md`](../../../.agents/skills/handoff-verify/SKILL.md),
> 판정 표·확장 창은 [`docs/handoff/AGENTS.md`](../AGENTS.md). 판정 값은 게이트 결과 파일이 정본이다.

## 판정 — verify 1회째: **PASS**

PASS — 막는 발견 0(고침 구현자 0 · 설계자 0). 다음 주체 없음(종료).

| 항목 | 값 |
|---|---|
| 검증 세션 | 새 세션 · 에이전트 `claude` · 구현 턴과 같은 에이전트, 다른 모델: 예(구현 커밋 `e70a246`·`5afe82f` 의 Co-Authored-By 모델과 이 세션 모델이 다르다) |
| 대상 | 구현 커밋 `e70a246`(보호 시험 사본) · `5afe82f`(r1) · 설계 `5e9cf03` · 검증한 head `5afe82f` |
| 확장 창 | verify 1회째 — 창 안 · 사용자 요구 변경 ΔV로 다시 열린 노드: 없음 |
| 기준선 | 구현 커밋이 바꾼 plan 행: `[구현자 기입]` 절만(`git diff 5e9cf03 5afe82f -- plan.md`) · 보호 시험·`gate.json` 설계 커밋 밖 변경: 없음(사본 4파일 원본과 `cmp` 동일) · `check-handoff.mjs --overrides` Hook-Override 0건 |
| 게이트 | [`evidence/gate/verify1.md`](evidence/gate/verify1.md) — **PASS** · 66 s / 600 s · 보호 시험 4/4 · pair 8/8 · 변이 39(red 39 · green 0) · 찾은 것 0. 실행 전 `ELECTRON_SKIP_BINARY_DOWNLOAD=1 npm ci` · `npm rebuild better-sqlite3`(첫 실행은 node_modules 없음으로 전 pair 실패 — 결과 파일 지우고 재실행) |
| CI | head `5afe82f` GitHub Actions `CI`(run 48981844367, windows) **통과** — lint 0 error·20 warning(바뀐 파일 밖) · vitest 1313 파일 통과/4 skip · 14171 케이스 통과(1 expected fail · 8 skip) · `node --test` 1575/1575 · 호스트·preload 스모크 통과. `Handoff protocol`(run 48981844314) 통과 |
| review 필요 | 불필요 — 회귀·새어 나간 결함·9회째 CLOSED 없음 |

### 체크리스트

| # | 확인 | 결과 · 근거 |
|---|---|---|
| 1 | pair 시험이 설계 문장을 검사 | ✅ AT-01 3건이 AC1(예약 구간 중 첫 입력 보류 → listen 배달 → idle 뒤 같은 채널 · spawn 1회)·AC2(취소 잔여 중 보류)를 관측으로 단언. ST-01 11건이 AC3~AC6(포트 상태 → `channelBusy`·`responding` · 구간 끝 뒤 `turn.ended` · running 중 끝 이벤트 · 적체 구간 분할 · 밸브), IT-01 2건이 AC7. UT 표 U1 8칸·U2 4칸(+칸 5)이 `acp-session-state.test.ts`·`post-turn.test.ts` 에 있다 |
| 2 | production 경로 | ✅ ST·IT 는 실제 `SessionRuntime` 에 흉내 어댑터만 꽂는다(`session-runtime.port-state.test.ts:61-103` — client 는 `req.acpClient` 로 받음). AT 는 `runTurnWithContinuations` 실물을 탄다. 흉내 채널의 "상태 → 배치" 순서는 Claude `adapter.ts:1125-1126`, OpenCode `channel.ts:569`(신호)→`:612`(finish 배치)와 같다 |
| 3 | 핵심 자리 · 인용 · 동치 | ✅ C1~C4 가 AC1~AC10 을 덮고 cite 가 D-002·D-007~D-010 원문과 맞다. 등록 변이 M1·M2 red. 동치 등록 0 |
| 4 | Decision · Product/UX | ✅ `session-runtime.ts`·`acp-session-state.ts` diff 가 목록 A·B 와 줄 단위 같다. 목록 C 와의 차이는 `sessionId` 가드 하나(D1). D-006(지금 보내기 = interrupt)은 `admission.ts:37` 이 `responding` 을 읽어 원천만 포트로 바뀜 · VP-08 59/59. D-004: 창·저장 와이어 변경 없음(diff 에 `shared/session-events`·IPC 없음) |
| 5 | diff 실패 모드 | ✅ 늦은 갱신: 내려간 채널은 `channelSignal.aborted` 로 그림자만(M2 red) · 채널 내림: `retireChannel` 이 `acpState.reset()` · 보류 중 Stop: 루프가 `controller.signal.aborted` 로 break 하고 대기는 기존 경로 · 판정↔rollback 사이 `await` 없음(`post-turn.ts:93-103`). idle 미도착은 plan §17 선언 리스크(D3) |
| 6 | 역방향 탐색 | ✅ `scan-surface.sh 70ed835..5afe82f`: 1a 없음 · 1b `AcpForeground`(같은 파일 인터페이스 시그니처용) · 2 `ClosePolicy`(이번 diff 밖 기존) · 3 없음. 범위 밖 `ui-thread-rules.mjs` 등록 1행은 `acp-session-processor-adr.test.ts` 가 소비 |
| 7 | 사람 실기 | 없음 — 런타임·턴-후 루프 모두 흉내 어댑터로 잠김(plan §19) |
| 8 | 운영 산출물 | ✅ `[구현자 기입]` 5필드 · trailer 파싱(`git log -1 --format='%(trailers:only=true)' 5afe82f` 8줄) · 바뀐 `AGENTS.md` 없음 |

### 발견

| ID | 발견 | 출처 | 처리 | 근거 |
|---|---|---|---|---|
| — | 게이트 찾은 것 | `verify1.json` | — | 0건 |
| D1 | `holdsInitialInput` 에 `sessionId` 입력을 더해 세션 없는 턴은 보류하지 않는다(목록 C 와 다름) | `[구현자 기입]` 차이 (1) · `features/chat/post-turn.ts:52-59` | 불필요(근거) | 턴-후 루프가 `dbSessionId` 를 전제(`post-turn.ts:110`)해 보류하면 입력이 정체한다. 표 U2 4칸은 세션 있음에서 그대로 성립하고 칸 5 와 C3 변이(`58-and1`) red 로 잠김 |
| D2 | 표 R 8행(`chat-turn.runtime-tools.test.ts`)을 고치지 않았다 | `[구현자 기입]` 차이 (3) | 불필요(근거) | 단언 그대로 통과(VP-08 59/59 · CI). D-011 은 "응답 중을 이벤트에 기대던" 시험을 고치라는 것이고 이 시험은 고치지 않아도 뜻이 같다 |
| D3 | 포트 idle 이 배치 없이 오면 그 전이는 다음 배치에서야 보인다(`segmentEnded` 의 `routedSegments`) — OpenCode 에서 idle 이 오고 finish 조건(`responseOpen && (sawAssistant \|\| interrupted)`, `channel.ts:607-611`)이 거짓인 경로가 있는지는 끝까지 보지 못했다 | 체크 5 | 불필요(근거) | 재현 없음. D-009 근거("끝 이벤트와 idle 은 같은 배치")와 plan §17 리스크 행이 선언한 경계 안이다. 정상 경로는 신호(`:569`)→finish 배치(`:612`)로 같은 배치 |

### 사람 vs 에이전트

- 사람 실기로 남긴 것: 없음.

### 갱신한 곳

- plan `[검증자 기입] 파생 이슈`: D1~D3 기록.
- INDEX: 0350 행을 archive history 로 옮김(PASS) — 대상 커밋 `5afe82f`(`git cat-file -t` = commit · `origin/main` 조상 아님 → PR 브랜치 해시로 표기).
- 후보 표: 없음(H4b 행은 설계 턴이 이미 둠).
