# Backend Architecture — Runtime & IPC (동시성·IPC 핸들러·시스템 통합)

> 이 문서의 독자: AI agent (1순위), 팀 동료 (2순위)
> 관련 문서: [../../ARCHITECTURE.md](../../ARCHITECTURE.md) (인덱스), [overview.md](./overview.md) §3(프로세스 구조), [provider-runtime.md](./provider-runtime.md), [../../IPC_CONTRACT.md](../../IPC_CONTRACT.md), [`app/src/AGENTS.md`](../../../app/src/AGENTS.md) (레이어 DAG) · [`app/src/agent/AGENTS.md`](../../../app/src/agent/AGENTS.md) (버스 파이프라인)
> 진실의 기준: **코드와 어긋날 경우 코드 우선** — 발견 시 사용자에게 보고.
> Decision rationale: [ADR-005](../../decisions/005-runtime-conversation-separation.md) — 왜 대화와 실행 핸들을 갈랐는가.

## 1. 동시성 모델

작업의 source/canonical 이벤트는 `SessionRuntime`이 일반 턴 frame·draining보다 먼저 `onProviderEvent`로 전달한다. Main의 `BackgroundController`가 journal·tracker·전용 IPC를 연결한다. 실제 작업의 완료는 메인 result·취소와 독립이며 자세한 제어/출력 계약은 [백그라운드 작업](background-tasks.md)을 따른다.

> 구 "단일 inflight" 모델은 **폐기**됐다. 멀티세션(세션별 SessionRuntime) + 세션별 pending message queue + 장수명 세션 채널로 대체(handoff 0011·0013·0051·0066·0067·0068·0069). 정본 코드: `features/sessions/{session-runtime,supervisor,runtime-pool}.ts` · `features/chat/{pending-message-queue,turn-coordinator}.ts`.

### 1.1 계층 개관 (턴이 흐르는 축)

한 사용자 프롬프트는 **세로축**(세션 자원 거버넌스)과 **가로축**(턴 파이프라인)이 교차하는 지점에서 처리된다:

| 구동체 | 레이어 | 책임 |
|---|---|---|
| **RuntimeSupervisor** | `features/sessions` | SessionRuntime 집합 소유 — 등록/승격/조회 + 단일 멱등 teardown(`release`)·abort. **turn teardown(release) ≠ runtime close(releaseRuntime)** 분리. |
| **SessionRuntime** | `features/sessions` | 세션 1개의 런타임 핸들. `send()` 1회 = 턴 프레임 1개. close 정책 2종(§1.3). 상태: `cold·live·busy·interrupting·error·closed`. |
| **RuntimePool** | `features/sessions` | Persistent(장수명) idle 핸들을 세션 키로 보관. LRU 축출(기본 cap 5, bootstrap 주입). **IdleCloseTimer 폐기(0067)** — 세션 수명 = 프로그램 종료 or LRU 축출만. |
| **TurnCoordinator** | `features/chat` | 한 SessionRuntime 의 `SessionEvent` 스트림 소비 → 턴-로컬 reduce → **2 병렬 독립 sink(persist ∥ forward)** 팬아웃. retry·중단/실패 settle·terminal 합성 소유. |
| **PendingMessageQueue** | `features/chat` | **모든 사용자 프롬프트**가 커밋(DB 영속) 전 지나는 세션별 스테이징 통로(§1.4). |
| **ActiveTurnTracker** | `features/sessions` | `{ projectId; turns: ActiveTurnRef[] }` 신원 목록(IPC `concurrency`). 보고 있는 세션은 신원으로 제외하고 응답 중 표시로 산술하지 않는다. 격리(worktree) 세션의 응답은 목록에 넣지 않는다. RuntimeSupervisor의 runtime cap 회계와 별개. |

- 서로 다른 세션은 **동시 턴**을 돌린다(멀티세션). `chat:cancel` 은 해당 세션의 턴만 중단(장수명 채널은 `interrupt` 로 채널을 살린 채 현재 턴만 멈춤 — 0067).
- 구독 순서·팬아웃 배선의 SSOT 는 에이전트 호스트 조립 `app/agent-host/bootstrap.ts` 한 곳(§2.4).
- 격리 세션(managed worktree)은 `app/chat-turn/prepare-worktree.ts` 가 send 전에 worktree 를 준비하고(`features/worktrees/service.ts`) 준비가 끝난 뒤 턴을 시작한다(0209~0211). 표시명·경로 정본은 `managed_worktrees` 행([persistence.md](./persistence.md)), Stop 훅의 git sync 와 git 호출 게이트웨이는 [security.md §1.10](./security.md).
- 각 IPC handler는 `RouterContext`에서 실제 쓰는 속성만 받는다. 연결 인증·gate는 연결 handler에 따로 주입하며 일반 context에 포함하지 않는다.
- 에이전트 호스트 조립은 `TitleGenerator`를 소유하고 종료 때 `dispose()`한다(데이터 호스트의 DB 닫기보다 앞). 진행 요청·타이머를 회수하며 취소를 무시하고 끝난 completion도 DB를 갱신하지 않는다.

### 게시 도구의 실행 문맥

`orcinus_orca_artifacts`는 기존 RuntimeToolRegistry와 ExtensionBuilder snapshot을 통해 모델에게 `publish_artifact`와 사용 지침을 제공한다. `SessionRuntime`은 query마다 고정 작업 경로·추가 경로, 확정 세션 대기, 취소 신호를 도구 문맥으로 전달한다. 세션은 TurnCoordinator의 history 저장과 registry 승격 뒤 확정된다. warm 채널은 문맥을 유지하며 interrupt는 진행 준비를 취소하고 다음 호출용 신호를 만든다. close/respawn은 이전 문맥을 종료한다.

게시 서비스는 파일과 세션 참조를 먼저 확정하고 작은 게시 ID 영수증을 반환한다. `artifact.published` 알림은 목록만 갱신한다. HistoryWriter가 실제 도구 결과의 toolCallId·영수증 소유권·원래 tool_call을 확인한 뒤 해당 메시지에 part를 붙이고 `session.tool` 의 `oo.artifact` 를 relay한다. 연결 전에 종료된 게시도 목록에는 남으며 최신 assistant 메시지로 추정 연결하지 않는다. 저장 수명은 [persistence.md](persistence.md), IPC 형상은 [IPC_CONTRACT](../../IPC_CONTRACT.md)를 따른다.

### 1.2 SessionRuntime 상태 (`contracts/session-state.ts`)

| 상태 | 의미 |
|---|---|
| `cold` | 생성 직후, 아직 spawn 전. |
| `busy` | 턴 진행 중(`beginSend`). |
| `live` | 턴 종료, 채널/핸들 유휴(재사용/축출 대상). |
| `interrupting` | 취소·retry 로 중단 신호 발신됨(잔여 드레인은 배경에서 terminal 까지 → `live` 복귀). |
| `error` | 프레임/스트림 에러(취소·timeout 이 아닌). |
| `closed` | 채널 해체(teardown/close). |

`AbortCause` = `user_cancelled · retry · null`(`SessionRuntime.markAborted`). 실행 시간 상한은 없으며 턴 controller 중단은 coordinator가 runtime에 전달한다. 중단 시 열린 도구를 정착하고 assistant를 마감한 뒤 renderer terminal을 보장한다.

### 1.3 장수명 세션 채널 (close 정책)

- **effort 라이브 적용**: `SessionRuntime`이 후속 요청의 effort를 `pushTurn`에 전달하고 ClaudeAdapter가 마지막 적용값과 다를 때만 입력 전송 전에 `applyFlagSettings({ effortLevel })`를 호출한다. 성공 후에만 적용값을 기록하므로 실패한 턴은 입력을 보내지 않고 다음 전송에서 재시도한다.
- **`persistent`** + 어댑터 `acpPrompt` / `pushTurn` 구현(claude·opencode): 한 번의 spawn(SDK `query`/서브프로세스)이 세션 수명 동안 살아남는다. 처리기는 채널마다 ACP 연결을 하나 맺고([ADR-030](../../decisions/030-acp-sdk-connect.md)) `run()`을 한 번 부르며, 그 연결로 온 갱신을 받은 차례대로 세션 이벤트로 바꿔 **프레임(1 프레임 = 1 턴)** 에 넣는다. 프레임은 채널 세션의 `idle`이 닫고 채널은 유지한다 — 그 응답의 사용량과 마지막 내용은 `idle`보다 먼저 온다. 중단한 응답의 `idle`은 다음 프레임 맨 앞에 실려 창에만 가고, 끝 사유 없는 `idle`(남은 실패)은 프레임을 닫지 않는다. `acpPrompt` 어댑터는 채널을 `openOnly` 로 연 뒤 모든 입력을 ACP `session/prompt` 로 제출한다([ADR-021](../../decisions/021-acp-prompt-submission.md)).
- **`oneshot`** 또는 미지원(mock): 턴-스코프(매 턴 fresh spawn, terminal 에서 핸들 close) — 0067 이전 동작 보존.
- **프레임 밖 이벤트**(CLI 가 자기 큐 잔존분을 자동 픽업해 시작한 턴): `SessionRuntime` 의 `unframed` 버퍼 + `hasUnframedBacklog` 로 노출 → 자동 연속 프레임 오픈(배선은 `app/chat-turn/post-turn.ts`). 상태 · 설정 · 백그라운드 표시처럼 답이 아닌 갱신은 프레임을 열지 않고 다음 프레임 앞에 실린다.
- **채널 내리기**(축출·재시작·종료·채널 사망): 하네스를 바로 닫고 `session/close` 의 답까지 온 갱신을 흘린 뒤 프레임과 연결을 끝낸다. 다음 spawn 과 앱 종료는 이것이 끝난 뒤다.
- **채널 사망 시**(서브프로세스 종료·스트림 에러): 다음 `send` 는 spawn+resume 콜드 패스. 이월 잔여(미소비 flushed 재주입 + held)는 `takeForRespawn` 이 프렐류드 배치로 앞세운다.
- **provider 경계 respawn(0118)**: env/providerSettings 는 spawn-바운드(`pushTurn` 미전달)이므로, 유휴 세션 send 에서 providerKey 가 바뀌면(`crossesProviderBoundary`, `features/harnesses`) 호출자(`app/chat-turn/runtime-entry.ts`)가 `teardownChannel()` 로 채널을 내려 그 턴을 spawn+resume 콜드 패스로 보낸다 — 위 이월 경로가 그대로 동작.
- **settings 변경 respawn(0125)**: 같은 provider 라도 `settings.json` 이 제자리 수정(토큰 로테이션·base URL 교체)되면 spawn 시점 주입본(`SessionRuntime.spawnedProviderSettings` 기록)과 이번 턴 해석본의 내용 비교(`providerSettingsChangedSinceSpawn`, `features/harnesses`)로 동일하게 respawn 한다 — 미변경 상시 경로는 resolve 캐시 동일 참조 fast-path.
- **실행 구성 변경 respawn(0188)**: settings 가 같아도 `options.env` 의 토큰·URL·모델 환경변수가 바뀌면 위 두 판정에 걸리지 않는다. spawn 당시 **최종 env 만** 접은 비가역 digest(`harnessEnvFingerprint`)를 `SessionRuntime.spawnedRuntimeEnvFingerprint` 에 기록해 다섯 번째 입력으로 함께 본다. settings 축은 `providerSettingsChangedSinceSpawn` 이 소유하므로 두 입력이 겹치지 않는다.
- **연속 턴 settings 재판정(0126)**: 자동 연속 턴(0067 AC7) 루프도 반복마다 원 턴 providerKey 고정으로 settings 를 재해석해 0125 판정을 재실행한다(변경 시 teardown → 신선한 blob 으로 respawn). provider/model 은 원 턴 계승 불변("선택은 다음 사용자 send 부터", 0119). busy send 의 provider 경계는 main 백스톱(`reserveOnBusySession` 의 `crossesProviderBoundary` 거부)이 렌더러 0119 가드를 이중화한다.

### 1.4 세션별 pending message queue (`features/chat/pending-message-queue.ts`)

모든 사용자 프롬프트는 커밋 전 이 큐를 지난다. 전달 시점은 세션 상태와 사용자 동작으로 정한다.
Decision rationale: [ADR-007](../../decisions/007-queued-input-next-turn.md).

| 진입 / 동작 | 전달 경로 | 대기 항목 |
|---|---|---|
| 유휴 세션 전송 | `chat:send` → `reserveItem` → ACP `session/prompt` (또는 옛 길 `pushTurn`) | 즉시 예약 |
| 응답 중 전송 | `chat:send` → held → 응답 종료 → post-turn `reserveHeld(sessionId)` → 다음 턴 | 응답 종료까지 취소 가능 |
| 즉시 보내기 | `chat:steerSendNow` → `decideSendNow` → `interruptResponse` → 잔여 드레인 → post-turn flush | 대기 전부를 입력 순서대로 병합 |

도구 경계에서는 held를 회수하지 않는다. '즉시 보내기'는 진행 중 응답이 있을 때만 interrupt하며, 대기·세션 체인·백그라운드 작업은 유지한다. 수신 대기 중 CLI 자동 응답도 같은 판정을 사용하고, 유휴 수신·턴 사이·준비 중이면 아무것도 끊지 않는다.

| 상태 | 의미 | 취소 |
|---|---|---|
| **held** | enqueue 직후, 아직 CLI 입력으로 전달하지 않음 | `chat:steerCancel` 가능. '중단'은 전량 취소·draft 복원 |
| **flushed** | 턴 프롬프트 또는 프렐류드로 예약·전달한 배치 | 취소 거부 후 `prompt.queued` / 전달 상태 갱신으로 재동기화 |
| **consumed** | 소비 확정(`confirm` → `drainConfirmed`) | 확정됨 |

포트 prompt 어댑터(`confirmsByInsertion`)에서 대기 배치의 소비 확정은 하네스 삽입(`user_message`)과 `session/prompt` 응답 `messageId` 대조로 처리기가 내는 표지 `processor.inserted`다 — 첫 모델 출력으로 확정하지 않는다([ADR-022](../../decisions/022-acp-insertion-confirm.md)). `confirmsByInsertion` 을 알리지 않는 지금 길 런타임(개발 모드 mock 등)만 첫 모델 출력 확정과 어댑터 echo 를 유지한다. 커밋은 `prompt.accepted`를 통해 DB 영속·preview·renderer 승격으로 이어지며, `chat:send` 시점 선영속은 없다.

중단 후 재개 정책은 `features/chat/post-turn.ts`의 `abortResumePolicy`가 소유한다. `TurnContext.abortContinuation`의 `'reception'`은 태스크 중지 후 수신 재개, `'send-now'`는 태스크를 유지한 채 재개이며, 새 연속 턴에는 이 표식을 상속하지 않는다. renderer는 `prompt.queued`·`prompt.accepted`·`prompt.cancelled`로 큐를 관찰하고 `sendNowRequested`는 버튼 숨김에만 사용한다.

### 1.5 자원 상한 (cap / LRU)

- cap count 대상 = **SessionRuntime population**(active registry + idle pool). eviction victim = **idle runtime only**(active 턴 핸들을 닫아 cap 을 맞추지 않는다).
- 기본 정책은 `BoundedRuntimeCapPolicy`(cap 초과 시 idle 축출) — 에이전트 호스트 조립(`app/agent-host/bootstrap.ts`)이 용량과 함께 주입한다(`UnlimitedRuntimeCapPolicy` 는 같은 포트의 대안 구현, `features/sessions/runtime-cap-policy.ts`). reject/queue admission UX 는 별도 소관(handoff 0056).

### 1.6 Rate Limit / 재시도

- SDK Rate Limit 은 내부 처리. **턴 재시도는 TurnCoordinator 소유**(`MAX_RETRIES = 2`, backoff `[1s, 2s]`) — 프레임 에러 시 `send()` 재호출(respawn+resume 콜드 패스). 입력을 보내는 턴은 같은 초기 예약을 다시 보낼 수 있을 때만 재시도한다: backoff 전에 상태를 바꾸지 않고 확인하고(`canReopenInitialSubmission`), backoff 뒤 커밋된 같은 claim을 재개방해(`reopenInitialSubmission` → `PendingMessageQueue.reopenMany`) 다시 spawn한다. 예약이 held로 되돌아갔거나 다른 경로로 넘어가 재개방할 수 없으면 재시도 표시 없이 원래 오류로 끝나며, 그 입력은 같은 체인에서 자동 재전송하지 않는다(`post-turn.ts`). 체인이 끝날 때 마지막 턴 입력 중 held에 남은 것은 대기열에서 빼고 `prompt.cancelled`로 회신해 입력창으로 돌려준다(`send.ts` finally, 세션 ID가 있을 때만). 새 전송의 admission fence(`canCommitMany`)는 `submitting`만 통과한다. spawn admission 거부는 `engine.spawn.started` 기록 전에 판정하고, 재시도마다 `session.notice` (`oo.retry`) 와 warn 로그를 남긴다(0301). 실행 시간 자체로 턴을 중단하지 않는다.
- 사용자에게 보여줄 에러: `error / sdk.crashed` 또는 `error / internal` (recoverable 표기, [provider-runtime.md](./provider-runtime.md) ErrorClassifier).

---


## 2. IPC 핸들러 구조

### 2.1 등록 패턴

핸들러는 컴포지션 루트(`app/handlers/*` · `app/chat-turn/index.ts`)가 등록하고, 모든 invoke 는 `infra/ipc/handle.ts` 의 `handle(channel, schema, policy, fn)` 헬퍼를 경유한다 — **safeParse(zod `app/src/node/shared/protocol.ts`) + 채널별 실패 정책**(`'reject'` | `{ fallback }`, [IPC_CONTRACT.md](../../IPC_CONTRACT.md) §1)을 단일 경로로 강제한다. 턴 이벤트는 어댑터가 직접 `webContents.send` 하지 않고 **버스 팬아웃**(§2.4)을 통과한 뒤 `infra/ipc/send.ts` 의 push 헬퍼로 나간다:

```typescript
// app/chat-turn/send.ts (개념) — chat:send 는 모든 프롬프트의 단일 입구
handle(CHANNELS.chatSend, SendChatMessageSchema, /* 실패=error 이벤트 */, async (req, wc) => {
  queue.enqueue(sessionId, payload)        // 세션별 pending message queue (§1.4)
  // idle → flushItem 으로 턴 스폰/pushTurn, busy → held(예약)만
  // TurnCoordinator 가 SessionRuntime 스트림을 소비 → publisher.publish({ route: 'turn' })
  //   → 저장 송신 → title → relay(세션 순서 → sendChatEvent → wc.send)  (§2.4 순서)
})
```

- **채널 총계·도메인 분포는 [IPC_CONTRACT.md](../../IPC_CONTRACT.md) §2 가 SSOT — 본 문서는 수치를 두지 않는다.**
- 채널 상수는 `app/src/shared/ipc.ts` 의 `CHANNELS`(문자열 리터럴 직접 사용 금지). `debug` 2채널은 `import.meta.env.DEV` 에서만 `ipcMain.handle` 등록.

### 2.2 명명 규칙

[IPC_CONTRACT.md](../../IPC_CONTRACT.md) §1 참조. `oo:<domain>:<action>`.

### 2.3 에러 처리

- 핸들러 실패 정책은 등록부에 명시(`'reject'` = zod 에러로 reject, `{ fallback }` = 무해 폴백). `chat:send` 는 특례 — 실패를 `error` 이벤트로 회신.
- 에러는 직렬화 가능한 `ClassifiedError`(`shared/ipc.ts` — `category: ErrorCategory`·`message`·`retryable`)로 변환한다([IPC_CONTRACT.md](../../IPC_CONTRACT.md) §4). 정규화는 `infra/errors` + [provider-runtime.md](./provider-runtime.md) ErrorClassifier.
- 민감 정보 (자격증명 / 파일 전체 경로 등) 는 마스킹 의무.

### 2.4 세션 이벤트 출구 (세션 발행기)

에이전트 호스트가 세션 이벤트를 내는 출구는 **세션 발행기 하나**다(`publish({ route, … })` — `turn` · `relay` · `direct` · `background`). 구현은 `app/src/agent/features/sessions/session-publisher.ts`, 계약은 `app/src/agent/contracts/session-publisher.ts`이고, 조립 `app/src/agent/app/agent-host/bootstrap.ts` 가 단계 함수를 주입한다. 결정 근거는 [ADR-016](../../decisions/016-session-publisher.md).

```
turn      : 저장 송신(critical) → title(제목) → relay(세션 순서 중계)
relay     : 세션 순서 중계 (저장하지 않는 턴 이벤트 · 승인 · 사용자 행 · 사용자 중단)
direct    : 창으로 바로 (세션 범위 갱신 · 저장 실패 종료)
background: 방송 (턴 뒤 백그라운드 갱신, 저장 확인 뒤 공개)
데이터 호스트:  usage(집계) → history(영속)        # 저장 스트림 수신기, 도착 순서대로
```

- `turn` 의 저장 송신 = **critical**(throw = 턴 실패 전파). 제목·중계·직접 전송·방송은 **격리**(예외는 `session.publisher.stage-failed` 로 보고하고 계속). 화면 중계는 저장 응답을 기다리지 않는다 — 저장이 실패하면 데이터 호스트가 알리고 그 턴이 오류로 끝난다. 프로세스 사이 경로는 [실행 모델](../execution-model.md).
- 저장 스트림 페이로드: `turn.event` · `turn.artifactEvent` · `turn.failureEvent` 는 `app/src/shared/session-events.ts` 의 `SessionEvent`(`event` 키)를 싣고, ACP 값은 처리기가 받은 갱신 그대로다. 데이터 호스트 수신기·기록기는 세션 이벤트를 직접 소비한다([ADR-027](../../decisions/027-session-events-storage.md)).
- 세션 순서: 같은 세션의 산출물 확인 대기 줄이 뒤 중계를 지킨다(세션 키 `turn.dbSessionId`, 없으면 그 턴). 세션을 옮기는 `rebind` 는 옛 줄도 푼다.
- 순서 근거·회귀 테스트는 [`app/src/agent/AGENTS.md`](../../../app/src/agent/AGENTS.md)("세션 이벤트 출구") + `features/chat/turn-coordinator.test.ts` · `app/scripts/policy/host-assemblies-order.test.ts` · `app/data-host/persistence-receiver.test.ts`. 출구 전수 스윕은 `app/scripts/policy/session-event-exits.test.ts`.

---

## 3. 시스템 통합

### 3.1 자동 업데이트 (✅ 구현 완료 — 0084~0086)

- **electron-updater 채택** (`app/updater.ts` 의 `UpdateController`). 피드 = GitHub Releases(`latest.yml`/blockmap, 릴리스 파이프라인은 `docs/guides/release-operations.md`).
- 확인 일정: 앱 시작 1회(셸이 호스트 기동과 병렬로 시작) + 데이터 호스트 스케줄러의 `update-check` 6시간 고정 주기(`UPDATE_CHECK_INTERVAL_HOURS`, `shared/ipc.ts`). 사용자 설정이 아니다.
- 정책: 설정 `autoUpdate`(기본 켜짐)로 나뉜다. 켜짐이면 셸 부팅 게이트(`app/update-boot-gate.ts`)가 시작 확인에서 찾은 새 버전을 **앱을 열기 전에** 내려받아 설치한다(`quitAndInstall(false, true)`). 결정은 확인 시작 후 5초(`BOOT_UPDATE_DECISION_TIMEOUT_MS`) 안에 나야 하고, 그 밖(없음·실패·시간 초과·다운로드 실패·호스트 실패)이면 앱을 연다. 사용 중 발견과 꺼짐 모드는 헤더 '업데이트' → 대화상자의 사용자 명시 다운로드·설치다. electron-updater `autoDownload` 속성은 언제나 `false`다.
- 부팅 게이트는 `UpdateState.boot`(`pending | installing | open`)로 렌더러에 간다 — 렌더러 최상위 화면(`app/rootFrame.ts`)은 `installing` 이면 업데이트 화면, `pending` 이면 대기 화면을 그린다. 모드는 데이터 호스트 준비 메시지(`ready.autoUpdate`)가 알린다(첫 값만). 상태/진행은 `update` 도메인 6채널로 브로드캐스트(`UpdateState.status = idle|checking|available|downloading|ready|installing|error`, IPC_CONTRACT §2 참조).
- **재시작 게이트**: `shared/update-restart.ts` 가 진행 중 턴/세션 상태로 설치 가능 여부를 재계산(0086 에서 브로드캐스트 중복·게이트 재계산 정리). 설치 진입 시 `prepareForUpdateInstall` 이 idle 런타임을 close.
- dev 검증용 더미 업데이트 토글이 디버그 패널에 있다(0086 — 헤더 '업데이트' 진입점 포함, prod 미노출).
- 빌드 채널(stable/beta) 분리·코드 서명은 미정(현재 unsigned NSIS — security.md §1.7).

### 3.1-b 스케줄러 (주기 실행 — 0091)

- `features/scheduler/`(croner, `infra/cron.ts` 래퍼) — job 등록(`register`)·겹침 방지(`protect`)·다음 실행(`nextRun`)·실행 이력(`schedule_runs`, persistence.md §1.3).
- 첫 소비처: **주기 사용량 recompute** — 컴포지션 루트가 action(`cost.recordAndBroadcast`)을 주입, `SettingsSchema.scheduler.usageRecompute{enabled,cron}` 로 제어(신규 IPC 0 — 기존 `settings:set` 경로).
- `shutdown()` 은 `closeDb` 앞에 `Scheduler.stopAll()` (`disposed` 가드).

### 3.2 로깅

중앙 LogManager(`infra/log/` — JSONL·로테이션·redaction·suppress)가 정본이다: [observability.md](./observability.md). 외부 로깅 라이브러리는 도입하지 않았다. 크래시 리포팅·원격 텔레메트리는 PRD OQ4 미결(observability.md §6).

### 3.3 플랫폼 차이

| 항목 | macOS | Windows | Linux |
|---|---|---|---|
| safeStorage 가용성 | Keychain | DPAPI | libsecret (추가 의존성) |
| 단축키 modifier | Cmd | Ctrl | Ctrl |
| 메뉴 위치 | 시스템 상단바 | 윈도우 내부 | 윈도우 내부 |
| userData 경로 (`app.getPath('userData')`, dev 는 `orcinus-orca-dev`) | `~/Library/Application Support/orcinus-orca/` | `%APPDATA%/orcinus-orca/` | `~/.config/orcinus-orca/` |

---


### Native 리소스의 프로젝트 공유

케밥의 native plugin/MCP 제어는 main이 세션의 backend와 실제 cwd를 확인하고 같은 작업경로의 살아 있는 active/idle runtime에 전달한다. project_id가 달라도 정규화한 작업경로가 같으면 공유하며 같은 Git root의 서로 다른 cwd는 구분한다. Supervisor의 runtimeEntries는 두 수명의 실행을 함께 열거한다. 프로젝트별 mutation queue가 수동 제어와 외부 설정 재적용을 직렬화한다.

각 peer의 현재 generation과 제어 가능한 공통 항목을 다시 확인하고 실제 SDK에 적용한다. 종료·교체·다른 프로젝트는 건너뛰고, 부분 실패는 실제 조회를 통지하고 오류로 반환한다. 플러그인은 프로젝트 local 파일의 enabledPlugins만 병합하고 MCP는 SDK의 native 프로젝트 상태 저장을 사용한다. 통지 형식은 [IPC 정본](../../IPC_CONTRACT.md)의 session 채널을 따른다.

`ProjectResourceSync`는 실행 중 runtime과 화면 관측 owner가 있는 경로의 프로젝트 확장 설정만 감시한다. 외부 편집의 선택 값은 실제 연결 status와 분리해 즉시 발행하며, 같은 backend/cwd의 응답·준비·입력 큐·잔여 전달·백그라운드 작업·pending wakeup이 모두 유휴일 때 재적용한다. SDK 호출 직전에도 revision과 수명을 검사하고 다음 제출은 진행 중 구성 작업 뒤에서 시작한다. 전역 기본값과 다른 프로젝트·권한 키의 변경은 재적용을 유발하지 않는다.

Claude의 서버 정의·MCP 승인 변경·MCP를 가진 플러그인처럼 라이브 재적용을 보장할 수 없는 변경은 기존 LRU/앱 종료까지 보류한다. OpenCode 정의 변경은 idle 준비 세대를 retire하고 active owner는 반납까지 유지한다. OpenCode의 관리 MCP와 native 전역 연결 선택은 별도 directory 직렬 큐에서 재조정하며 제출 직전에는 queued/delivery/wakeup을 자기 대기 조건에서 제외한다. 해제 실패는 pending으로 남고 다음 제출에서 재확인한다. 활성화의 초기 MCP 연결은 독립적으로 진행하며 전송은 명시한 MCP의 정착 이후 나머지 연결을 최대 2초 기다린다. 대기 취소는 해당 전송만 중단하며 공유 연결 시도는 유지한다. 수동 리소스 관측은 MCP를 활성화하지 않는다. 관측기가 runtime을 시작하거나 강제로 폐기하지 않는다. 파일 생성·삭제·원자 교체를 감지하며 owner 해제·창 탐색/종료·앱 종료 때 감시를 정리한다. SDK가 별도 native 설정 루트를 사용하면 해당 runtime의 파일·revision을 따르되 유휴 판정은 작업경로 전체를 공유한다.
