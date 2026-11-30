# IPC Contract

> 이 문서는 Main ↔ Renderer 간 IPC 채널의 **단일 진실 공급원 (SSOT)** 이다.
> 채널을 추가/변경할 때는 코드와 이 문서를 함께 갱신한다.
> 채널 **총계·도메인 분포·variant 개수**는 이 문서가 갖지 않는다 — 코드를 세어 만든
> [`generated/inventory.md`](./generated/inventory.md) 가 정본이다. 이 문서는 *각 채널이 무엇을
> 주고받는가*(계약)를 갖는다.
>
> 관련 문서: [ARCHITECTURE.md](./ARCHITECTURE.md), [GLOSSARY.md](./GLOSSARY.md), [TRD.md](./TRD.md) §5

## 1. 명명 규칙

- 형식: `oo:<domain>:<action>` — 소문자 + 콜론 구분
- 도메인: `harness`, `artifact` · `chat`, `composer`, `boot`, `backend`, `agent`, `engine`, `install`, `update`, `settings`, `extensions`, `skills`, `files`, `git`, `session`, `project`, `schedule`, `window`, `search`, `mcp`, `cost`, `concurrency`, `permission`, `notify`, `debug`(dev 전용), `log`, `error`, `provider`
- 방향:
  - Renderer → Main 요청: `ipcMain.handle` + `ipcRenderer.invoke` (Promise 반환)
  - Main → Renderer 이벤트: `webContents.send` + `ipcRenderer.on` (단방향 push)
  - Renderer → Main one-way send: `ipcMain.on` + `ipcRenderer.send` (응답 없음 — 현재 `log:emit` 유일, `infra/ipc/handle.ts` 의 `on()` 헬퍼로 zod 검증 경유)
- renderer 노출: `window.oo.<domain>.<action>(...)` 형태 — renderer 전송층(`app/src/renderer/src/shared/api/transport/oo.ts`)이 preload 다리(`window.ooBridge`, `app/src/preload/index.ts` — 셸 채널만 연다) 위에 만든다
- 채널 상수: `app/src/shared/ipc.ts` 의 `CHANNELS` 객체. 문자열 리터럴 직접 사용 금지.
- 입력 검증: 모든 invoke 핸들러는 `app/src/main/infra/ipc/handle.ts` 의 `handle(channel, schema, invalid, fn)` 헬퍼를 경유해 **zod 스키마 (`app/src/shared/protocol.ts`)** 로 safeParse 검증한다. 채널별 실패 정책은 등록부에 명시:
  - `'reject'` — zod 에러로 invoke reject (쓰기·생성류: project create/update/delete/listSessions · mcp delete · install start · chat cancel · debug setMock). 무효 페이로드 = 프로그래머 오류 표면화.
  - `{ fallback }` — 무해 폴백 반환 (조회·무시-안전류: session load(null)/delete/rename(undefined) · files list([]) · search([]) · permission respond/setMode(undefined)).
  - 특례: `chat:send` 는 실패를 `error` 이벤트로 회신(§2.1). 입력이 없거나 store 내부 zod 가 검증하는 채널(settings set · mcp add/update)은 `handlePlain`.
- 출력(main→renderer send) 무검증: `NormalizedEvent` 등의 형상 보증은 어댑터 정규화(`claude-map.ts`)가 담당 — 의도된 설계.

## 2. 채널 카탈로그

도메인별 분포(개수는 [생성물](./generated/inventory.md)): `chat`(`send`·`event`·`cancel`·`stopSubagent`·`steerCancel`·`steerSendNow`) · `composer`(§2.1-c) · `boot`(`report`·`whenReady`) · `backend` · `agent` · `engine` · `install` · `update` · `settings` · `extensions`(§2.5-a) · `skills` · `files` · `artifact`(§2.6-a) · `git`(§2.6-b) · `session` · `project` · `schedule`(예약 작업 — §2.7-b) · `window` · `search` · `mcp` · `cost` · `concurrency` · `permission`(`respond`·`setMode`) · `notify`(`show` — §2.12-c) · `debug`(dev 전용 — `getMock`·`setMock`) · `log`(`emit` — §2.13-b) · `provider`(§2.13-c — `list`·`state`·`login`·`continue`·`reauth`·`revoke`) · `error`(§2.13-d — `reportEvent`·`drain`·`revealLog`).

> **`provider` 도메인이 구 `auth`·`plugin` 채널을 대체한다.**
> 앱 로그인·서비스 연결·LLM 자격증명·로그인 프리 Plugin 이 **같은 채널 묶음**을 쓴다 — view 분류는
> `ProviderInfo.kind`(`gate`·`llm`·`service`), 인증 체계는 `ProviderInfo.authScheme` 이 가르고 별도 인증 인터페이스가 없다(§2.13-c).

**채널마다 처리하는 프로세스가 하나다.** 방향 칸의 `M` 은 그 채널을 맡은 프로세스 — 셸(Electron main) · 에이전트 호스트 · 데이터 호스트 — 를 뜻하고, 배정의 정본은 `app/src/shared/channel-owner.ts` 다. preload 가 이 표로 전송을 고른다: 셸 채널은 `ipcRenderer`, 호스트 채널은 그 호스트의 포트로 가며 main JS 를 지나지 않는다([실행 모델](./arch/execution-model.md)). `window.oo` 의 형상은 전송과 무관하다.

**`CHANNELS` 밖의 연결 채널** (`shared/host-channels.ts` — 셸 ↔ preload 다리 전용, `window.oo` 에 노출하지 않는다. 다리가 받은 포트는 같은 창의 `window.postMessage` 로 renderer 전송층에 넘긴다): `oo:host:connect`(창 문서가 호스트 포트를 요청) · `oo:host:port`(셸이 포트를 전달 — 호스트가 다시 뜨면 새 포트) · `oo:host:exited`(호스트 비정상 종료 통지). renderer 는 채널 대신 `window.oo.hosts.onLifecycle` 로 그 결과만 받는다 — 호스트가 죽었다(`exited`) · 죽었던 호스트의 새 포트가 왔다(`reconnected`). 첫 포트는 알리지 않는다. 에이전트 호스트가 죽으면 진행 중 세션은 오류로 끝나고(`chatStore.onHostLifecycle`), 다시 붙으면 세션 목록과 활성 세션을 다시 읽는다(0324 AC29′·AC33′).

**호스트 → 셸 서비스** (`shared/shell-services.ts` — 호스트만 부르고 요청마다 스키마 검증): `secrets.*`(봉인·해제) · `dialog.*` · `external.*`(외부 열기·휴지통) · `notify.show` · `session.*`(인증용 파티션 세션 — 등록·로그인 창·전송·비우기).

`app/src/shared/ipc.ts` 의 `CHANNELS` 상수와 1:1 일치. **단, `debug` 2채널은 `import.meta.env.DEV` 일 때만 `ipcMain.handle` 로 등록된다** (CHANNELS 상수 문자열은 상존하나 prod 핸들러 미등록 — §2.13 참조).

### 2.1 Chat

| 채널               | 방향         | 페이로드                                                                                                                                                                                                                            | 응답/스트림           | 설명                                                                                                                                                                                                                                                                                                                                 |
| ------------------ | ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `oo:chat:send`   | R→M (invoke) | `SendChatMessage` = `{ sessionId: string \| null; projectId: string \| null; text: string; backend?: 'claude' \| 'opencode'; harnessAgent?: string; modelVariant?: string; agentKind?: 'code' \| 'work'; permissionMode?; providerKey?: string \| null; modelFamily?: string \| null; effort?: 'low' \| 'medium' \| 'high' \| 'xhigh' \| 'max'; attachments?: ComposerAttachment[]; attachmentViews?: AttachmentView[]; requirements?: DiffRequirementAnchor[]; cwd?: string \| null; extraDirs?: string[]; worktreeIsolation?: boolean; worktreeBaseRef?: string; forkFrom?: string; handoffFrom?: string; continuityLang?: 'ko' \| 'en'; clientKey?: string; clientRequestId?: string }` | `Promise<void>` (ack) | **모든 사용자 프롬프트의 단일 입구(0067·0166)** — 메시지는 논리 세션 lease의 pending queue에 먼저 적재된다. 신규 일반 세션이 `worktreeIsolation:true`이면 Main이 Agent 실행 전에 managed worktree를 만들고 `executionCwd`만 기존 턴 경로에 넣는다. base 는 `worktreeBaseRef`(컴포저에서 유예된 로컬 브랜치)의 커밋이고, 없으면 현재 HEAD다 — **source 트리가 dirty여도 거부하지 않는다**(0210 D-105, `git worktree add`는 source를 건드리지 않는다). `worktreeBaseRef`는 `worktreeIsolation:true`와 함께만 통과하며 브랜치 이름 규칙은 `oo:git:checkout`과 같은 SSOT(`GitBranchNameSchema`)다. resume·fork·handoff에서는 격리 선택을 거부한다. resume 턴에서 실행 경로가 사라져 있으면 Main이 원본 작업 경로로 폴백하고 `session.updated`의 `patch.cwd`로 알린다(0210 D-107·D-109). `requirements`는 변경사항 패널의 diff 줄에 적은 요구사항이고 `DiffRequirementAnchor`만 실린다 — `{ sessionId, baselineCommit, filePath, oldLine, newLine, hunkHeader, contextBefore, contextAfter, comment, createdAt }`. `baselineCommit`은 댓글을 작성한 패치의 실제 `base.oid`다. UI wrapper의 재anchor 상태(`located`)와 선택 범위 표식(`commitSha`)은 **wire anchor에 포함하지 않는다**. Main 이 이 값을 sentinel 블록으로 직렬화해 턴 콘텐츠에 합류시키며 본문의 sentinel·닫는 태그는 중화한다 — 목록이 비면 콘텐츠 문자열은 **한 글자도 달라지지 않는다**. `attachments` 와 같은 홉(큐 적재·배치 병합·연속 턴)을 그대로 지난다. 나머지 큐·커밋·`extraDirs` 계약은 기존과 같다. |
| `oo:chat:steerCancel` | R→M (invoke) | `CancelSteer` = `{ sessionId: string; id: string }` | `Promise<void>` | held(주입 전) pending 메시지 1건을 취소한다 — 응답으로 `message.cancelled(ids:[id])` 가 나간다. 이미 예약(stdin 주입)된 항목은 거부되며, **0151 부터 무이벤트가 아니라 `message.submitted(submitted:true)`** 로 소유권 이전을 회신해 renderer 가 버블을 '전달됨'(취소 버튼 없음)으로 재동기화한다(구 구현은 침묵이라 눌러도 화면 변화가 없었다). renderer hover 취소는 낙관 제거+draft 복원. |
| `oo:chat:steerSendNow` | R→M (invoke) | `SteerSendNow` = `{ sessionId: string }` | `Promise<void>` | 응답 진행 중이면 현재 응답만 interrupt하고 대기 전부를 입력 순서대로 병합해 다음 턴으로 전송한다. 세션 체인·백그라운드 작업·대기 항목은 유지한다. 대기가 없거나 체인 준비/종료 중 또는 응답이 없으면 무동작이다. 입력은 `SteerSendNowSchema`로 검증하며 무효 페이로드는 reject한다. |
| `oo:chat:event`  | M→R (send)   | —                                                                                                                                                                                                                                   | `NormalizedEvent` (반복) | 어댑터 정규화 스트림. variant 정의는 §3 참조.                                                                                                                                                                                                                                                                                        |
| `oo:chat:cancel` | R→M (invoke) | `CancelChat` = `{ sessionId: string }` | `Promise<void>` | 현재 응답을 취소한다. 살아 있는 세션 예약이 있으면 세션 lease와 채널을 유지해 다음 예약 입력을 받는다. 세션 전체 종료는 `discardSession` 경로다. |
| `oo:chat:discardSession` | R→M (invoke) | `DiscardSessionSchema` = `{ sessionId: string }` | `Promise<void>` | **세션 전체 중단(0151 r2, 0167 갱신)** — 진행 턴 abort + active/idle 런타임(서브프로세스) 폐기로 CLI 입력 큐 잔여를 통째로 소멸시킨다. 공개 SDK 에 provider 큐 개별 취소 표면이 없어 Stop 잔여를 없애는 유일한 수단. **백그라운드 서브에이전트도 함께 종료**되므로 `chat.activity.residualCount>0` 일 때만 UI 가 제시한다. 폐기된 open 예약은 `message.cancelled` 로 회신돼 composer draft 로 복원된다. |
| `oo:chat:stopSubagent` | R→M (invoke) | `StopSubagentSchema` = `{ sessionId: string; toolUseId: string }`                                                                                                                                                            | `Promise<void>`       | 서브에이전트(Task) **단위** 중단(턴 전체 취소 아님). main 이 `toolUseId`→SDK `task_id`(subagent.task 이벤트에서 누적)를 찾아 `query.stopTask(taskId)` 호출(foreground 거부 시 `backgroundTasks(toolUseId)` 후 재시도). UI 전이는 SDK 의 `task_notification status:'stopped'` → `subagent.task(settled)` 로. |
| `oo:chat:backgroundSubagent` | R→M (invoke) | `BackgroundSubagentSchema` = `{ sessionId: string; toolUseId: string }` | `Promise<void>` | 서브에이전트(Task) **단위** foreground → background 전환(0212 R-07). 중단과 다른 축이다 — 작업은 계속 돌고 **턴이 기다리는 것만** 그만둔다. main 이 `query.backgroundTasks(toolUseId)` 를 부르고, `false`(대상 foreground 태스크 없음)도 **실패로 reject** 한다 — 조용히 성공으로 끝내면 화면이 "아무 일도 안 일어남" 이 된다. 인자 없는 전량 전환(Ctrl+B 시맨틱)은 Bash 까지 옮기므로 채널에 담지 않는다(D-020). 확정을 기다리지 않는다(정착·watchdog 없음) — 성공하면 blocking 도구가 `async_launched` 영수증으로 즉시 회신한다. |

Composer의 `dialog`·`drag_drop`·`clipboard` 첨부는 `chat:send` 정규화 단계에서 OS 사용자 임시 폴더(Windows 기본 `%LOCALAPPDATA%\Temp`)에 고유 이름으로 보관한다. `AttachmentView.path`·`sha256`은 Main이 실제 바이트에서 확정하며 renderer가 보낸 값을 그대로 사용하지 않는다. 원래 파일명·이미지 썸네일은 유지하고 저장 경로/hash는 user attachment 파트, 큐 병합과 재로드를 거쳐 보존한다. 경로가 없는 이전 이력도 읽을 수 있다. 입력 형식은 기존 텍스트/이미지 지원 범위를 유지하며 실제 바이트 기준 32 MiB를 검사한다.

### 2.1-a 백그라운드 작업

| 채널 | 방향 | 요청/응답 | 규칙 |
|---|---|---|---|
| `oo:chat:backgroundState` | renderer → main | `{sessionId}` → `BackgroundSessionState` | 원본 journal·내부 중복 인덱스 제외. 재로드된 이력은 현재 live로 보지 않는다. |
| `oo:chat:backgroundEvent` | main → renderer | `BackgroundEvent` | DB 커밋 뒤 전달하는 task/call/snapshot/connection/control/output 이벤트. `provider.message`는 전달하지 않는다. |
| `oo:chat:stopBackgroundTask` | renderer → main | `{sessionId,generation,taskId}` → void | 현재 세대의 기록된 대상만 제어. ACK는 실제 종료와 다르다. |
| `oo:chat:promoteBackgroundTask` | renderer → main | `{sessionId,generation,toolUseId}` → void | 현재 연결의 등록된 foreground Bash/PowerShell을 동일 실행 그대로 단건 전환한다. 빈 ID·이전 세대·중복·비대상은 거부한다. SDK false/예외·15초 응답 제한도 reject하며 늦은 응답은 다른 runtime에 반영하지 않는다. |

타입은 `app/src/shared/background-task.ts`, 동작 정본은 [백그라운드 작업 아키텍처](arch/backend/background-tasks.md)를 따른다. `PermissionAction.providerRequest`는 SDK requestId·toolUseId·agentId와 query generation을 승인 요청에 연결하며 일반 메시지 FIFO를 식별자로 사용하지 않는다.

### 2.1-b Boot

| 채널 | 방향 | 페이로드 | 응답 | 설명 |
| --- | --- | --- | --- | --- |
| `oo:boot:report` | R→M (invoke) | — | `BootReport` = `{ startedAt; finishedAt; durationMs; status:'ok'\|'warning'\|'failed'; steps: BootReportStep[]; warnings: string[] }` | 데이터 호스트가 두 호스트의 단계를 합친 부트 결과의 **완료 리포트 스냅샷**을 조회한다. 실시간 진행률/event 채널이 아니며, renderer boot 에서는 non-mandatory diagnostic 단계로만 조회한다(`whenReady` 게이트 뒤). 조회 실패나 `warning` status 는 앱 진입을 막지 않고 degrade/console warning 으로 남긴다. |
| `oo:boot:whenReady` | R→M (invoke) | — | `void` (resolve = main 준비 완료 / reject = `start()` 실패) | **main 부팅 완료 게이트** (0109). 창이 `start()` 완료 *이전* 에 뜨므로, renderer 부트 오케스트레이터의 **첫 mandatory 스텝**(`main-ready`)이 이 invoke 로 main 준비를 기다린 뒤에야 나머지 IPC 스텝(settings/session 조회 등)을 시작한다 — **부트 스텝이 부르는 invoke 만** 보호한다. 게이트 밖에서 마운트 즉시 부르는 채널은 `start()` 동기 구간에서 조기 등록한다(`oo:settings:get` 0244 · `oo:provider:state` 0181/0188). 핸들러는 `index.ts` 가 `start()` 착수 직후(다른 어떤 핸들러 등록보다 먼저) 등록하고 `start()` promise 를 그대로 반환한다. reject 는 renderer mandatory 규칙에 따라 BootScreen failed UX 로 표면화된다. |

`BootReportStep` = `{ id; label?; status:'ok'\|'warning'\|'failed'; critical; startedAt; finishedAt; durationMs; message? }`. `critical:false` 단계의 실패는 `warning` 으로 기록되며 main 부트를 막지 않는다. `critical:true` 단계의 실패는 main 부트 실패로 전파되며, renderer 는 `whenReady` reject 로 이를 관측한다(0109 이전에는 창 자체가 뜨지 않았다).

### 2.1-c Composer 준비

| 채널 | 방향 | 페이로드 | 응답 / 동작 |
| --- | --- | --- | --- |
| `oo:composer:catalog` | R→M (invoke) | `ComposerCatalogRequestSchema`: `{ owner: UUID, scope: { backend:'opencode', sessionId, cwd, projectId, providerKey, agentKind }, part:'agents'\|'models'\|'mcp'\|'plugins', refresh? }` | 성공 `{ part, value, generation }`, 정상 소유 해제 `{ part, status:'cancelled' }`, 실패 `{ part, status:'error', failure:{stage,reason,httpStatus?} }`. 실제 턴의 settings/env/cwd 해석을 재사용한다. 종류별 독립 조회·캐시와 창·owner별 준비 lease를 공유한다. 명시 refresh는 설정도 다시 해석한다. |
| `oo:composer:catalog-release` | R→M (invoke) | `{ owner: UUID }` | `void`. 호출 창의 owner만 해제한다. pending acquisition도 완료 후 반납하며 창 navigation/crash/destroy 및 앱 종료에서 정리한다. |
| `oo:composer:catalog-invalidated` | M→R | `{ owner, generation }` | 세대 종료 시 해당 owner를 무효화한다. 늦은 이전 세대 응답은 폐기한다. |

타입 정본은 `app/src/shared/composer-catalog.ts`다. preload/renderer API는 `session.composerCatalog`, `releaseComposerCatalog`, `onComposerCatalogInvalidated`다. 안전 DTO는 visible primary/all agent·모델별 variant·MCP/plugin 상태를 포함하며 prompt·공급자 옵션·자격증명은 전달하지 않는다. `failure`는 고정 단계·분류와 HTTP 상태만 담고 원문 오류는 전달하지 않는다. 빈 성공은 목록 제거이며 실패·취소는 빈 성공으로 해석하지 않는다. 팝업은 에이전트 첫 성공 전과 모델 변형 확인 중에 그룹 제목 오른쪽 스피너를 표시한다. 에이전트 성공 목록은 앱 실행 동안 모든 scope가 재사용하며 OpenCode 전역 플러그인 변경에만 초기화한다. 모델 등은 작업폴더·실행 세대의 성공 목록을 재사용한다. 새 작업폴더의 모델 응답 전에는 같은 backend·providerKey의 직전 실제 목록을 확인 중으로 표시하고, 이 값으로 저장된 선택을 자동 변경하지 않는다. 오류 안내·새로고침 항목은 표시하지 않는다.


### 2.2 Backend

| 채널                | 방향         | 페이로드 | 응답                                                                                                                                               | 설명                                                                                                                                                                |
| ------------------- | ------------ | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `oo:backend:list` | R→M (invoke) | —        | `BackendListResult` = `{ backends: { id: Backend; installed: boolean; version?: string; usable: boolean; unavailableReason?: HarnessUnavailableReason; capabilities?: ProviderDescriptor }[]; active?: Backend }` | 등록된 어댑터의 설치 상태 + 활성 백엔드 + 능력 서술자(`capabilities`, computed-on-the-fly — provider-runtime.md §4/§15). 신규 채널 아님(기존 페이로드 비파괴 확장). |
| `oo:harness:availability` | M→R (push) | — | `HarnessAvailability` = `{ id; installed; version?; usable; unavailableReason? }` | registry 판정이 바뀔 때만 방송. 사유는 `missing`·`unsupported`·`failed`이며 사용 가능하면 사유를 생략한다. |
| `oo:harness:recheck` | R→M (invoke) | `{ backend: Backend }` | `HarnessAvailability` | 선택한 하네스를 재확인한다. 진행 중 확인은 합류하며 결과 변경은 availability push로 전달한다. |

> `oo:backend:select`는 노출하지 않는다. 하네스 선택은 모델 선택 후 `chat:send.backend`로 전달하며, 기존 세션은 DB backend가 정본이다.

### 2.2-b Agent (handoff 0010)

| 채널              | 방향         | 페이로드 | 응답                 | 설명                                                                                                                                                                                                                                                                                                                                                                                |
| ----------------- | ------------ | -------- | -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `oo:agent:list` | R→M (invoke) | —        | `AgentEnvironment[]` | settings provider와 인증된 runtime model catalog를 합쳐 반환한다. 사용 불가 하네스는 `supported:false`와 `unavailable?: HarnessUnavailableReason`을 가지며 native catalog 조회를 시작하지 않는다. `AgentEnvironment.source='settings'\|'runtime'`, runtime 항목은 `readOnly:true`다. `models`는 `{ alias, model, resolvedModel?, isCustom, oneMillionContext, isDefault }`이며 custom은 `alias='custom'`, `model`은 원문 self다. `resolvedModel?`은 bare alias의 env 해석 이름이며 권한 판정 증거다. 실행 식별자는 유지하고 secret 값은 노출하지 않는다. |

### 2.2-c Engine (handoff 0021)

| 채널                 | 방향         | 페이로드                                                                               | 응답                                                                     | 설명                                                                                                                                                                        |
| -------------------- | ------------ | -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `oo:engine:add`    | R→M (invoke) | `CreateEngineRequest` = `{ engine: 'claude'; provider: string; settingsJson: string }` | `EngineWriteResult` = `{ key; engine: 'claude'; provider }`              | `sources/settings/claude/<provider>/settings.json` 을 원자적으로 생성한다(파생 캐시 없음 — 모델은 열거 시 settings.json 파싱). provider 중복/빈 값/허용 문자 위반은 reject. |
| `oo:engine:update` | R→M (invoke) | `UpdateEngineRequest` = `{ key: string; settingsJson: string }`                        | `EngineWriteResult`                                                      | 기존 provider 의 raw settings.json 을 원자적으로 교체한다. provider rename 은 비범위(삭제+추가).                                                                            |
| `oo:engine:delete` | R→M (invoke) | `DeleteEngineRequest` = `{ key: string }`                                              | `Promise<void>`                                                          | provider 디렉토리를 제거한다.                                                                                                                                               |
| `oo:engine:read`   | R→M (invoke) | `ReadEngineRequest` = `{ key: string }`                                                | `EngineReadResult` = `{ key; engine: 'claude'; provider; settingsJson }` | 편집 모달 프리필용 raw settings.json 읽기.                                                                                                                                  |
| `oo:engine:importUserSettings` | R→M (invoke) | `ImportEngineUserSettingsSchema`: `{ engine: Backend }`, 무입력은 Claude로 정규화, 무효 하네스 reject | `EngineUserSettingsResult` = `{ exists: boolean; settingsJson: string }` | 선택 하네스의 전역 설정 원문으로 엔진 추가/편집 초안을 채운다. Claude: `${CLAUDE_CONFIG_DIR 또는 ~/.claude}/settings.json`, OpenCode: `${XDG_CONFIG_HOME 또는 ~/.config}/opencode/opencode.json`. 경로는 main에서 결정하며 부재/읽기 실패는 `exists:false`. JSON 검증·저장은 기존 모달 경로를 따른다. |

### 2.3 Install

| 채널                  | 방향         | 페이로드                                | 응답/스트림                                                                                           | 설명                                                                                                                                                            |
| --------------------- | ------------ | --------------------------------------- | ----------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `oo:install:start`  | R→M (invoke) | `StartInstall` = `{ backend: Backend }` | `Promise<void>` (ack)                                                                                 | 백엔드 설치 시작. 진행 상태는 `oo:install:status` 스트림. **현재 claude 는 SDK `optionalDependencies` 가 binary 를 자동 해소** 하므로 즉시 `done: true` 반환. |
| `oo:install:status` | M→R (send)   | —                                       | `InstallStatus` = `{ step: string; progress?: number; log?: string; error?: string; done?: boolean }` | 설치 라인별 진행 이벤트.                                                                                                                                        |


### 2.3-b Update

| 채널 | 방향 | 페이로드 | 응답/스트림 | 설명 |
| --- | --- | --- | --- | --- |
| `oo:update:state` | R→M (invoke) | — | `UpdateState` | main updater 상태 캐시 스냅샷. renderer Provider mount 시 event 유실을 복구하기 위해 조회한다. |
| `oo:update:check` | R→M (invoke) | — | `UpdateCheckResult` | 사용자 명시 재확인. 시작 자동 확인과 달리 실패 시 error state를 반환한다. |
| `oo:update:download` | R→M (invoke) | — | `UpdateCheckResult` | `available` 상태에서 사용자 버튼으로 다운로드를 시작한다. 앱 시작 때의 자동 다운로드는 이 채널이 아니라 셸 부팅 게이트가 직접 부른다(설정 `autoUpdate` 켜짐, 0336). |
| `oo:update:quitAndInstall` | R→M (invoke) | — | `UpdateInstallResult` | 다운로드 완료 후 사용자 명시 액션으로 호출한다(앱 시작 자동 설치는 셸 부팅 게이트가 같은 메서드를 직접 부른다). main은 restart gate를 재확인하고 install lock 설정 후 idle runtime을 close한 뒤 `quitAndInstall(false, true)`를 호출한다. |
| `oo:update:stateEvent` | M→R (send) | `UpdateState` | — | updater event와 restart gate 변화 상태를 모든 창에 push한다. |
| `oo:update:progressEvent` | M→R (send) | `UpdateProgress` | — | 다운로드 진행률 DTO를 push한다. |

`UpdateState.status` = `idle | checking | available | downloading | ready | installing | error`. `UpdateState.boot` = `pending | installing | open` — 셸 부팅 게이트 판정(0336). `pending`·`installing` 동안 renderer 는 메인 화면을 열지 않는다(`installing` 은 진행 문구가 있는 업데이트 화면). 일반 앱 종료/창 닫기/OS shutdown은 업데이트 자동 설치 경로가 아니다. 설치 경로는 update dialog의 사용자 명시 액션과, 설정 `autoUpdate` 가 켜져 있을 때 앱 시작 확인에서 찾은 새 버전의 자동 설치 둘뿐이다.

### 2.4 Settings

| 채널                | 방향         | 페이로드                              | 응답       | 설명                                     |
| ------------------- | ------------ | ------------------------------------- | ---------- | ---------------------------------------- |
| `oo:settings:get` | R→M (invoke) | —                                     | `Settings` | electron-store 설정 객체. **창 생성 전 조기 등록**(0244 — `start()` 첫 문장): 부팅 게이트 밖 `TweakProvider` 가 첫 화면 전에 테마를 읽는다. renderer 는 읽기 실패 시 `oo:boot:whenReady` 뒤 1회 재시도하고, 또 실패하면 `loadFailed` 로 보고한다. |
| `oo:settings:set` | R→M (invoke) | `SettingsPatch` = `Omit<Partial<Settings>, 'scheduler' \| 'nativeExtensionChoices' \| 'nativeExtensionRevision'> & { scheduler?: { usageRecompute?: Partial<…> } }` (scheduler 는 그룹별 중첩 partial — 한 그룹만 보내도 형제 그룹은 보존) | `Settings` | 부분 패치 후 병합·검증된 객체 반환. 전역 확장 선택은 전용 handler에서만 저장한다. **부수효과 2건**: 패치 키에 `authBypass` 가 있으면 `oo:provider:state` 를 push 하고(게이트 판정의 입력이라, 저장만 하고 끝내면 화면이 재시작 전까지 옛 판정에 머문다 — 0181), `spendingLimitUsd` 가 있으면 `oo:cost:usageEvent` 전역 delta 를 push 한다(한도는 사용량 뷰의 `budget`·`pct` 입력이라, 저장만 하고 끝내면 도넛이 다음 턴 종료까지 옛 한도의 퍼센트를 보여준다 — 0186). |

`Settings` 타입 (`app/src/shared/ipc.ts`):

```typescript
interface Settings {
  theme: "white" | "dark";
  transcriptTextSize: "small" | "medium" | "large"; // 대화 내용 텍스트 크기 — 트랜스크립트 글자 배율 13/14·1·15/14. 손상 ⇒ medium
  transcriptWidth: "narrow" | "medium" | "wide"; // 대화 기록 너비 — `--reading-column` 768/960/1200px. 손상 ⇒ medium
  sidebarCollapsed: boolean;
  sidebarWidth: number; // 180–480, default 248 (Phase 3+ 도입)
  lastBackend: Backend | null;
  lastCwd: string | null; // 마지막으로 선택한 작업 폴더. 없거나 더 이상 폴더가 아니면 바탕화면으로 폴백
  lastSessionId: string | null;
  lastAgentKind: AgentKind; // 컴포저 랜딩이 여는 종류 — 마지막 토글 선택. 저장값 없음/손상 ⇒ 'work'(첫 실행 고정값, 0228). 부팅 `landing-target` 스텝이 읽어 새-채팅 초안에 시드한다
  windowBounds: { x: number; y: number; width: number; height: number } | null;
  mcpEnabled: Record<string, boolean>; // MCP 서버 on/off (키=name). 부재 ⇒ true
  mcpMeta: Record<string, { description: string }>; // MCP Orcinus orca 전용 메타 (mcp.json 순정 유지)
  skillEnabled: Record<string, boolean>; // Skill on/off (키=sourceId/name). 부재 ⇒ true
  nativeExtensionRevision?: number; // data host가 확정한 전역 선택 revision
  nativeExtensionChoices?: Partial<Record<Backend, Record<string, boolean>>>; // 명시한 전역 선택. main 전용 setter로 저장·복원, 일반 renderer patch 제외
  authBypass: boolean; // 인증 게이트 우회 (디버그 패널 '로그인' 그룹 토글, DEV 전용). true ⇒ 게이트 통과(bypassed). 변경은 **즉시 반영** — settings:set 핸들러가 이 키를 보면 oo:provider:state 를 push 한다(재시작 불요, 0181). default false (0157 — 구 ssoBypass)
  language: string; // 선호 언어 (LLM 응답 언어). 시스템 프롬프트 '# User' 헤더로 매 턴 주입. uiLocale 과 별개. default '한국어'
  uiLocale: "ko" | "en"; // UI 표시 언어 (앱 크롬 로케일, 0096) — 렌더러 i18n(ko/en) + 날짜/시간 포맷 로케일. default 'ko'
  accountInstructions: string; // 설정 모달 '계정 지침' textarea. 시스템 프롬프트 '# User' 헤더로 매 턴 주입. default ''
  appFont: "sans" | "serif" | "mono"; // 앱 전체 폰트 (설정 모달). --font-app 에 매핑. default 'sans'
  notifyOnComplete: boolean; // 응답완료 알림 토글. on ⇒ 턴 완료 시(창 비활성 한정) OS 알림. default false
  spendingLimitUsd: number | null; // 월간 지출 한도(USD) — 사용량 한도 바의 기준. null=무제한. default 90 (0079)
  autoUpdate: boolean; // 자동 업데이트 (0336). 켜면 앱 시작 확인에서 찾은 새 버전을 앱을 열기 전에 설치, 끄면 헤더 '업데이트'로 직접 설치. 손상 ⇒ true. default true. 확인 일정(시작 1회 + 6시간)은 설정이 아니다
  scheduler: {
    usageRecompute: { enabled: boolean; cron: string }; // 사용량 recompute job (0091). default enabled=false
  };
}
```

> MCP 서버 정의의 진실은 `~/.config/orcinus-orca/sources/mcp/mcp.json`(순정 Claude `mcpServers` 스키마 + `${VAR}`). `enabled`/`description` 만 settings 가 보유한다 — `oo:mcp:*` 핸들러가 mcp.json + secret-store + settings 를 함께 조율([arch/backend/security.md](arch/backend/security.md) §1.4).

### 2.5 Skills

| 채널                       | 방향         | 페이로드                                                 | 응답                                                                                                                                                                           | 설명                                                                                 |
| -------------------------- | ------------ | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------ |
| `oo:skills:list`         | R→M (invoke) | —                                                        | `SkillInfo[]` = `{ name; description; argumentHint?; sourceId; sourceLabel; sourceKind; enabled; canToggle; canRemove; skillPath; skillDir; body?; createdAt?; updatedAt? }[]` | Orcinus orca sources + 어댑터/워크스페이스 SKILL.md 카탈로그.                                |
| `oo:skills:author`       | R→M (invoke) | `AuthorSkillRequest` = `{ name; description; body }`     | `SkillInfo[]`                                                                                                                                                                  | `~/.config/orcinus-orca/sources/skills/<name>/SKILL.md` 작성 후 refresh.                     |
| `oo:skills:upload`       | R→M (invoke) | `UploadSkillRequest` = `{ fileName; content }`           | `SkillInfo[]`                                                                                                                                                                  | `.md`/`.skill` 파일 내용을 Orcinus orca skill source 로 저장 후 refresh.                     |
| `oo:skills:setEnabled`   | R→M (invoke) | `SetSkillEnabledRequest` = `{ name; sourceId; enabled }` | `SkillInfo[]`                                                                                                                                                                  | 토글 가능한 스킬만 settings `skillEnabled[sourceId/name]` 을 갱신하고 캐시를 새로 고친다. 파일은 재배포하지 않는다 — 활성 여부는 런타임 `options.skills` 필터가 반영한다. |
| `oo:skills:open`         | R→M (invoke) | `SkillTargetRequest` = `{ name; sourceId }`              | `Promise<void>`                                                                                                                                                                | SKILL.md 를 OS 기본 앱으로 연다.                                                     |
| `oo:skills:showInFolder` | R→M (invoke) | `SkillTargetRequest`                                     | `Promise<void>`                                                                                                                                                                | SKILL.md 위치를 OS 파일 관리자에서 표시한다.                                         |
| `oo:skills:remove`       | R→M (invoke) | `SkillTargetRequest`                                     | `SkillInfo[]`                                                                                                                                                                  | Orcinus orca source 스킬 폴더를 제거하고 refresh/sync 한다.                                  |

> **이름 검증**: `author.name`은 trim 후 영숫자·`_`·`-`만 허용하는 1~64자 작성용 디렉터리 이름이다. `SkillTargetRequest.name`과 `setEnabled.name`은 비어 있지 않은 catalog 식별자로 `superpowers:using-superpowers` 같은 native 이름을 변환 없이 받는다. main은 `sourceId/name`이 정확히 일치하는 catalog 항목의 경로·권한만 사용하며, 요청 이름으로 파일 경로를 만들지 않는다.

> **현재 표시 catalog**: Orcinus orca `sources/skills`, Claude native 사용자 루트와 비활성 항목을 포함한 설치 native plugin의 skill/command 파일, OpenCode 사용자 루트와 설정에 등록된 설치 plugin의 skill 루트, lock에 등록된 `~/.agents/skills`의 실제 파일을 합친다. 출처는 `orcinus-orca`, `adapter:claude`, `plugin:claude`, `adapter:opencode`, `plugin:opencode`, `agents`다. `~/.agents/.skill-lock.json` 또는 XDG state lock의 등록 이름과 실제 파일의 교집합만 표시하고 symlink 중복은 canonical 경로로 제거한다. 세션 cwd의 스킬은 실행 SDK 명령에서 보완한다. catalog 조회는 native 파일을 배포하거나 수정하지 않는다. 비활성 native 스킬도 파일 열기·폴더 표시를 허용하며 native 토글·제거 권한은 부여하지 않는다. `author`·`upload`·`remove`는 Orcinus orca source 저장 뒤 확장을 재배포한다(`deployExtensions`).

### 2.5-a Native extension catalog

| 채널 | 방향 | 페이로드 | 응답·동작 |
|---|---|---|---|
| `oo:extensions:catalog` | R→M | `{ backend }` | `NativeResources`. 하네스 전역 파일, Orcinus orca 내장·외장 선언, 이미 열린 세션의 관측을 결합한다. `selected`는 선택값, `observations`는 세션별 상태, `pendingSessions`는 적용 대기 수다. |
| `oo:extensions:setEnabled` | R→M | `{ backend, kind, id, enabled, managedSource?: {kind, sourceId} }` | `{ status: 'applied', resources: NativeResources }`. 제어 가능 여부와 출처를 확인한 뒤 데이터 호스트가 해당 선택 하나를 저장하고 사본을 통지한다. 실패는 호출자에게 전달된다. |
| `oo:extensions:changed` | M→R | `ExtensionsChanged` = `{ backend: Backend }` | 전역 설정·확장 변경을 모든 창에 알린다. 플러그인 탭은 해당 하네스 목록을 갱신하고, 조회·토글 중 변경은 완료 뒤 한 번 더 조회한다. 창 focus에서도 갱신하며 구독은 unmount에서 해제한다. 목록 조회 실패는 탭 영역에 표시하지 않고, 하네스가 실패 상태에 들어설 때 토스트(`skills.native.load-failed`)를 한 번 낸다 — 실패가 이어지는 동안 반복하지 않고 회복 뒤 다시 실패하면 한 번 더 낸다. |
| `oo:extensions:opencode-plugins-changed` | M→R | `OpenCodePluginsChanged` = `{ revision: number }` | 외부 plugin 변경 시 서버 pool retire 뒤 모든 창에 보낸다. preload/renderer API의 `onOpenCodePluginsChanged`를 store 생성 시 구독한다. 더 큰 revision만 agents를 비우며 구독 중인 부분은 다시 준비하고 모델 값은 보존한다. Composer·owner가 없어도 유효하다. |
| `oo:extensions:managed-mcp-changed` | M→R | `{ revision: number }` | MCP source 변경 시 MCP 상태를 재조회한다. main은 정의 변경에만 준비 세대를 무효화하며 순수 연결 토글은 모델·agent 목록을 유지한다. payload에 주소·설정·credential을 넣지 않는다. preload/renderer의 `onManagedMcpChanged`를 구독하고 이전 조회의 늦은 성공을 폐기한다. |
| `oo:extensions:open` | R→M | `GlobalNativeResourceTarget` = `{ backend, kind, id }` | `void`. 확인된 실제 설정/설치 위치만 열기. 파일 경로는 main에서 결정 |

미지정 선택은 native 전역 값을 따른다. Claude plugin은 새 Query마다 SDK 옵션과 초안 reader에 적용하며 토글 시 실행 중인 Claude 프로세스를 닫아 다음 메시지부터 새 선택으로 같은 대화를 잇고, OpenCode MCP는 directory SDK 연결·해제를 사용한다. 기본 경로 스킬은 항상 활성으로 취급하며 토글하지 않는다. OpenCode plugin은 전역 파일을 읽기 전용으로 표시한다. Claude plugin·OpenCode MCP의 명시 전역 선택은 앱 재시작 뒤에도 유지하며 native 설정 파일은 쓰지 않는다. 미지원 항목은 실제 enabled 값을 유지한 고정 토글·회색 폰트다. nav 조회 실패는 기존 확인 항목과 재시도 수단을 유지한다. 프로젝트 선택은 우측 패널의 실제 작업경로에 귀속한다. OpenCode 프로젝트 MCP 선택의 실행 적용은 전체 프로젝트 유휴 때 하며 `configurationPending`으로 대기를 구별한다.

MCP의 session-native 목록은 선택적인 `managedSource: { kind: 'builtin' | 'user'; sourceId: string }`와 `mentionId`를 담는다. runtime alias와 표시 이름을 구별하며 주소·원문 설정·인증값은 담지 않는다. 초안 요청은 선택적인 `providerKey`·`agentKind`를 준비 scope에 포함하고 저장 세션은 DB의 backend·agent·cwd를 따른다. OpenCode의 수동 observation은 준비 lease를 유지하되 MCP HTTP 없이 설정 목록을 표시한다. 첫 입력·붙여넣기·첨부·첨부 메뉴·전송의 의도 신호, catalog 역할 MCP part 조회 및 랜딩 웜업이 연결을 활성화한다. MCP별 연결 중 상태는 pending이며 enabled 선택값과 canToggle은 유지한다. 초기 연결 중이라는 이유만으로 configurationPending을 설정하지 않는다. 관측 해제·창 종료·navigation·정의 변경은 논리 준비 owner를 반납한다. 진행 조회의 owner 해제는 generation 없는 disconnected/partial 설정 view로 정착하며 실제 오류나 빈 성공과 구분한다. superseded 조회는 최신 owner로 한 번 재시도하고 다시 바뀌면 pending으로 반환한다. 물리 자원 보유와 MCP freshness는 [어댑터 수명](arch/backend/adapters.md)을 따른다.

### 2.6 Files

| 채널                         | 방향         | 페이로드                                               | 응답                                                       | 설명                                                                         |
| ---------------------------- | ------------ | ------------------------------------------------------ | ---------------------------------------------------------- | ---------------------------------------------------------------------------- |
| `oo:files:list` | R→data (invoke) | `{ cwd: string; relDir: string; observation?: { owner: string; active: boolean } }` | `FileEntry[]` | `@` 파일 자동완성의 직속 항목 목록. 창의 owner가 열려 있는 폴더를 감시하며 `active: false` 또는 포트 종료 때 해제한다. |
| `oo:files:folder-changed` | data→R (통지) | `{ cwd: string; relDir: string; revision: number }` | — | 해당 폴더를 감시하는 창에 목록 무효화를 알린다. 창은 활성 질의를 다시 읽는다. |
| `oo:files:pickAttachments` | R→M (invoke) | —                                                      | `PickedAttachment[]`                                      | 컴포저 첨부 다이얼로그. main 이 OS 파일 선택창을 열고 txt/md/image 경로 메타데이터를 반환한다. |
| `oo:files:pickDirectory` | R→M (invoke) | —                                                      | `string \| null`                                      | 컴포저 cwd 버튼용 디렉토리 선택 다이얼로그. 기본 시작 위치는 OS Desktop이며, 취소/빈 선택은 `null`. |
| `oo:files:openPath` | R→M (invoke) | `OpenPathRequest` = `{ path: string; mode: 'directory' \| 'reveal'; sessionId?: string }` | `Promise<void>` | `directory`는 탐색기로 폴더를 열고, `reveal`은 파일을 선택해 보여준다. sessionId가 있는 요청은 해당 Claude Work 또는 OpenCode Code 세션의 cwd·저장 extraDirs를 허용 범위로 사용한다. directory는 기록된 폴더와 정확히 일치해야 하며 파일시스템 루트는 허용하지 않는다. reveal은 절대 경로와 실제 파일 경로가 모두 허용 폴더 안에 있는 파일 또는 해당 세션의 user attachment에 등록된 정확한 파일만 허용한다. 첨부 경로의 리디렉션과 허용 폴더 밖으로 벗어나는 연결 경로를 거부한다. 비동기 검사 후 세션의 허용 범위를 재확인하고 일반 cwd 규칙으로 폴백하지 않는다. sessionId 없는 directory는 projects/ 하위 또는 실재 세션 cwd만 허용하며, reveal은 파일 부모부터 조상까지 같은 cwd 허용 술어를 사용한다. mode는 필수이고 실체가 모드와 다르면 reject한다. OS 열기 실패도 reject하여 UI가 재시도를 제공한다. |
| `oo:files:openContextFile` | R→M (invoke) | `OpenContextFileRequest` = `{ path: string; sessionId: string }` | `OpenContextFileResult` = `{ outcome: 'opened' } \| { outcome: 'revealed'; reason: 'unsupported-type' \| 'open-failed' } \| { outcome: 'missing' }` | 해당 Claude Work 또는 OpenCode Code 세션의 파일만 연다. 범위 해석기는 sessionId가 있는 reveal과 공유한다. 문자열 범위 안에서 없는 파일만 missing을 반환하며 범위 밖·디렉터리·IO 오류·무효 요청은 reject한다. 실제 경로의 확장자가 `main/app/handlers/context-file.ts`의 안전 목록과 제품 artifact 지원 형식에 모두 해당하면 기본 앱으로 연다. 미지원 형식 또는 OS 오류 문자열은 탐색기로 파일을 선택해 보여준다. renderer는 missing을 fileUnavailable toast로, reject를 openFailed toast로 알리며 opened·revealed에는 toast가 없다. |
| `oo:files:readAttachment`  | R→M (invoke) | `ReadAttachmentRequest` = `{ path: string }`           | `ReadAttachmentResult` = `{ data: string; mimeType: string }` | 이미지 첨부 썸네일용 base64 읽기. main path allowlist 검증 후 image 파일만 반환한다. |

### 2.6-a 산출물 게시 파일

명시적 `publish_artifact`는 `category: artifact`, Work의 완성본 파일 수집은 `category: file`로 저장한다. 아래 IPC는 저장된 게시 ID의 파일 관리용이며 임의 경로를 받거나 내부 보관 경로를 renderer에 반환하지 않는다. 타입 정본은 `app/src/shared/artifacts.ts`, 입력 검증은 `shared/protocol.ts`, 실행은 `main/app/handlers/artifacts.ts`다. 입력 스키마 실패는 모두 **reject**이며 알 수 없는 키·상한 초과 목록을 조용히 버리지 않는다.

| 채널 | 방향 | 요청 | 응답 | 의미 |
|---|---|---|---|---|
| `oo:artifact:list` | R→M (invoke) | `ArtifactListRequest` | `ArtifactRef[]` | 해당 세션의 입력 실체·category별 최신 항목. 일반 출력 파일과 아티팩트, 미연결 게시·파일 없음도 포함. 조회 실패 reject. |
| `oo:artifact:catalog` | R→M (invoke) | `{}` | `ArtifactCatalogItem[]` | 세션별 최신 아티팩트만 모아 같은 보관 파일의 fork 중복을 제거한다. 일반 출력·휴지통 처리 항목 제외. 세션 ID·제목·고정 여부 포함. |
| `oo:artifact:setPinned` | R→M (invoke) | `ArtifactTargetRequest & { pinned: boolean }` | `ArtifactActionResult` | 세션 소유 아티팩트의 파일 단위 고정 상태 저장. 일반 출력에는 적용하지 않는다. |
| `oo:artifact:status` | R→M (invoke) | `ArtifactStatusRequest` | `ArtifactStatusItem[]` | 알려진 게시 ID의 현재 파일 상태. missing과 unavailable 구분. 최대 100개, stat 병렬 4. |
| `oo:artifact:preview` | R→M (invoke) | `ArtifactTargetRequest` | `ArtifactPreviewResult` | 세션 소유 게시의 현재 본문. Markdown/HTML/텍스트는 UTF-8 원문, 이미지는 검증한 data URL. 원본 5 MiB 상한, 읽기 전후 소유권·파일 실체 검사. |
| `oo:artifact:save` | R→M (invoke) | `ArtifactSaveRequest` | `ArtifactSaveResult` | 시작 시 고정한 최대 50개 ID. 하나면 저장 창, 여러 개면 폴더 선택. 동명 묶음은 suffix를 붙여 기존 파일 보존. 취소·항목별 저장/건너뜀/실패 구분. 원본 보관 루트 덮어쓰기 금지. |
| `oo:artifact:reveal` | R→M (invoke) | `ArtifactTargetRequest` | `ArtifactActionResult` | 원래 게시 ID의 현 파일 실체를 확인하고 탐색기에 표시. |
| `oo:artifact:trash` | R→M (invoke) | `ArtifactTargetRequest` | `ArtifactTrashResult` | 확인 UI 이후 현재 파일을 OS 휴지통으로 이동. 성공과 DB 이력 기록 성공을 분리. 영구 삭제 폴백 없음. |

`ArtifactRef`는 게시/파일 ID·제목·파일명·형식·category·게시 당시 크기/시각을 포함한다. 구형 DTO의 category 생략은 artifact로 해석한다. 일반 출력의 `kind: file`은 Office·PDF 등 다운로드 전용 형식이며 ready 미리보기 형식에 포함되지 않는다. 일반 파일 수집·저장은 64 MiB, 미리보기와 명시적 아티팩트 게시에는 5 MiB 상한을 적용한다. 현재 파일은 외부에서 수정·삭제할 수 있으며 저장과 미리보기는 동작 시점의 바이트를 사용한다. 상태는 진입·사용자 재확인·액션 시 조회하고 watcher/polling은 없다. `window.oo.artifacts.preview`는 `ready`일 때 format·content·mimeType·선택적 language를, `unavailable`일 때 reason을 반환한다. HTML에는 원문 content와 별도로 Main이 정제한 previewContent가 포함된다. 신뢰한 renderer sender만 호출할 수 있으며 파일·소유권 오류는 본문 없이 반환한다. HTML 미리보기는 정제된 문서만 스크립트·네트워크 없는 격리 iframe에서 표시한다. 보관과 세션 수명은 [영속성 문서](arch/backend/persistence.md#14-계층-2--게시-원본-파일) 참조.

### 2.6-b Git (컴포저 브랜치 칩)

| 채널 | 방향 | 페이로드 | 응답 | 설명 |
| --- | --- | --- | --- | --- |
| `oo:git:branches` | R→M (invoke) | `GitPathRequest` | `GitBranchList` = `{ current: string \| null; branches: string[] }` | 로컬 브랜치 목록(`for-each-ref refs/heads/`). 현재 브랜치를 맨 앞에 고정하고 나머지는 이름순 — **정렬은 main 이 소유**한다. 원격 전용 브랜치·worktree 는 다루지 않는다. 폴백 = 빈 목록. |
| `oo:git:checkout` | R→M (invoke) | `GitCheckoutRequest` = `{ cwd: string; branch: string; resolution?: 'stash' \| 'commit-wip' \| 'discard' }` | `GitCheckoutResult` | 브랜치 전환. 성공은 `{ok:true, branch, status}`이며 status는 전환 후 probe 결과다. renderer는 추가 조회 없이 이 상태로 갱신한다. **`resolution` 없이 더티 트리를 만나면 아무것도 하지 않고** `{ ok:false, reason:'dirty', from, stat }` 을 돌려준다 — renderer 가 처리 방식을 묻는 모달을 띄우고 고른 값으로 재호출한다. 해소 3종은 전부 추적 변경만 건드린다(`stash push` / `commit -a -m WIP` / `reset --hard HEAD`). 실패는 예외가 아니라 `{ ok:false, reason:'error', message }` 값이다(zod 실패만 reject). **해소는 성공했는데 checkout 이 실패하면 그 값에 `applied: 'stash' \| 'commit-wip' \| 'discard'` 가 실린다** — 작업 트리는 이미 바뀌고 브랜치만 그대로인 부분 실패라, renderer 가 "변경은 스태시됐고 브랜치는 그대로" 를 말할 수 있어야 한다(`discard` 는 되돌릴 수 없어 이것이 없으면 데이터 유실과 구분되지 않는다). `branch` 는 스키마가 문자셋으로 잘라 옵션 주입을 막고, **main 의 실행부가 execFile 앞에서 같은 스키마로 한 번 더 검사한다**. |

| `oo:git:snapshot` | R→M (invoke) | `GitSnapshotRequest` = `{ cwd: string; sessionId?: string; includeSummary: boolean }` | `GitSnapshotResult` = `{ status: GitStatus; summary: GitDiffSummary \| null }` | 저장소 좌표·HEAD를 한 번 읽어 상태와 요약이 공유한다. `includeSummary:false`이면 summary는 null이다. 초기/cwd 변경은 상태만, 턴 종료·수동 새로 고침은 둘 다 조회한다. zod 실패 시 `{status: NOT_REPO, summary:null}` 폴백. |
| `oo:git:diffPatch` | R→M (invoke) | `GitDiffPatchRequest` = `{ cwd: string; sessionId?: string; commitSha?: string }` | `GitDiffPatch` = `{ isRepo, base, files, filesTruncated, contextLimited, unavailable }` | `commitSha`를 생략하면 세션 baseline→HEAD, 지정하면 **첫 부모→선택 커밋**의 파일별 diff를 일괄 조회한다. root 커밋은 empty tree 대비이며 선택 커밋 본문에는 세션 누적 변경·후속 HEAD·미커밋 변경이 섞이지 않는다. `commitSha`는 `GitCommitOidSchema`가 완전한 40자리 hex OID만 허용하며 브랜치 이름·축약 SHA·옵션 문자열은 거부한다. 누적 범위는 probe OID H를 사용하고, 선택 범위는 첫 부모 P와 선택 OID C를 사용한다. 전문맥 조회와 문맥 축소 폴백은 같은 OID 쌍을 유지한다. 파일의 `kind`는 `text`·`binary`·`too-large`이고 상한 초과 파일도 변경량을 유지한다. 문맥 축소 성공은 `contextLimited:true`, 조회 불가는 `unavailable:true`로 알린다. zod 실패 시 `isRepo:false` 빈 패치 폴백. |

`GitStatus`는 `{isRepo, branch, detached, root, githubUrl}`이다. 경로 부재·비저장소·Git 미설치는 `isRepo:false`다. unborn도 브랜치 이름을 보존하고 detached만 `detached:true`다. `remote get-url origin`은 매 요청 실행하여 전역 include·insteadOf 변경도 반영하며 네트워크를 조회하지 않는다. GitHub 주소는 자격증명을 제거하고 사내 GitHub 호스트를 보존한 HTTPS 웹 주소로 정규화하며 미지원 원격은 null이다.

`GitDiffSummary`는 `{isRepo, base, files, totals, filesTruncated, commits, commitsTruncated, commitFilesUnavailable}`이다. 저장된 baseline이 우선이며 없으면 출생 시각 이전 커밋, 그것도 없으면 empty tree를 쓴다. baseline과 출생 시각이 없으면 probe HEAD가 기준이다. 커밋이 없으면 `base.kind:none`과 빈 목록이다. 범위는 baseline B부터 probe에서 고정한 H까지이며 미커밋·미추적 변경은 제외한다. B=H이면 diff/log를 실행하지 않는다. totals/fileCount는 절단 전 집계다. history 파일 수집 실패 시 metadata 폴백과 `commitFilesUnavailable:true`, 각 commit의 `fileCount`·`totals:null`로 알린다.

커밋 선택 패치의 `base`는 `{ kind: 'commit-parent'; oid: string; commitOid: string }`이다. `oid`는 첫 부모 OID(root이면 empty-tree OID), `commitOid`는 선택 커밋의 완전한 OID다. 객체나 부모를 읽을 수 없으면 `unavailable:true`를 반환하며 세션 전체 범위로 폴백하지 않는다. 전체 모드의 `base`는 세션 baseline 해석에 따른 `worktree-base`·`head`·`none`을 사용한다.

패치 실행은 [`git-diff.ts`](../app/src/main/infra/git/git-diff.ts)의 읽기 전용 Git 관문을 사용한다. 전문맥 조회가 실패하면 같은 범위에서 문맥을 줄여 재시도하고, 파일·줄 상한은 [`git-diff-parse.ts`](../app/src/main/infra/git/git-diff-parse.ts)가 적용한다. Renderer의 타일 수명·범위별 요청·응답 폐기와 캐시 재사용은 [상태 관리 문서](arch/frontend/state.md#121-git-패치와-댓글-범위)를 따른다.

`GitDirtyStat` = `{ files: number; insertions: number; deletions: number }`.

> **worktree 격리는 이 도메인의 채널로 다루지 않는다.** 요청은 `oo:chat:send` 의 `worktreeIsolation`·`worktreeBaseRef`(§2.1, 신규 일반 세션 전용), 진행·결과는 `worktree.preparing`·`session.updated.patch.worktree` 이벤트(§3)로 흐른다(0209~0211). git 도메인은 worktree 를 만들거나 나열하지 않는다 — 생성·명명·안전 삭제는 main `features/worktrees/` 가 소유한다.

### 2.7 Session

| 채널                      | 방향         | 페이로드                                                        | 응답                    | 설명                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ------------------------- | ------------ | --------------------------------------------------------------- | ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `oo:session:cwd`        | R→M (invoke) | —                                                               | `Promise<string>`       | 새 대화의 기본 작업 디렉토리(OS Desktop). 프로젝트 landing은 Project.cwd를 우선한다.                                                                                                                                                                                                                                                                                                                                                                                          |
| `oo:session:list` | R→M (invoke) | — | `SessionListItem[]` | Orcinus orca에서 숨기지 않은 대화 메타 목록(`cwd` 포함), `updatedAt` 내림차순, 최근 창(기본 상한 50). |
| `oo:session:listAll` | R→M (invoke) | — | `SessionListItem[]` | 숨기지 않은 대화 **전체**(최근 창 상한 없음), `updatedAt` 내림차순. ‘모든 대화’ 페이지가 쓴다. |
| `oo:session:load` | R→M (invoke) | `LoadSessionRequest` = `{ sessionId: string; requestId: number }`(번호는 renderer 전송층이 붙인다) | `Promise<LoadedSession \| null>` | Orcinus orca DB의 본문·저장 backend·cwd·사용량·activity를 먼저 반환한다. 유효한 빈 세션도 정체성을 반환하고 없는/숨긴 세션만 null이다. native 조회나 모델 호출을 기다리지 않는다. |
| `oo:session:refresh` | R→M (invoke) | `LoadSessionRequest` | `Promise<RefreshSessionResult>` | 첫 DB 표시 후 lazy native 조회. `updated + session` / `unchanged` / `busy` / `missing\|unavailable\|migration-required + message`. snapshot·검색·커서를 함께 확정한 결과만 반환하며 raw/sourceKey/cursor는 main에 보관한다. live/삭제/새 조회보다 늦은 응답은 화면에 적용하지 않는다. |
| `oo:session:history-page` | R→data (invoke) | `HistoryPageRequest`는 세션, 창별 요청 번호, 열기 세대와 조회 종류를 받는다. | `HistoryPageReply` | `latest`와 `earlierTurn`은 출판 세대에서 최대 5턴을 반환한다. 응답 한도에서 잘리면 `withinUnit` 커서가 단위 첫 턴까지 이어진다. `laterTurn`과 방향별 `withinTurn`은 한 턴 범위다. `target`은 FTS 출처와 캐시 후보를 검증한다. `visit`은 일반 대화의 저장된 읽기 위치를 같은 세션·출판 세대에서 다시 찾는다. `body`는 메시지 키로 현재 출판 세대에서 최대 64 KiB를 읽고, 실제 `generation`·총 `bytes`·`offset`·`nextOffset`·`done`을 돌려준다. 이전 세대의 offset이 축소된 본문의 끝을 넘으면 현재 첫 조각을 반환한다. 조립 중 세대가 바뀌면 창은 첫 조각부터 다시 읽는다. 이전·이후 커서는 같은 메시지 키로 현재 세대의 이웃을 찾고 키가 사라지면 `stale`을 반환한다. 요청 번호·열기 세대를 응답에 돌려준다. 일반 열기는 `latest`로 시작한다. `panelSummary`는 종류별 목록과 출판 기준점, 다음 커서를 반환하고 `panelDetail`과 `metadata`는 요청한 상세 또는 축약한 세션 메타 원문을 64 KiB씩 반환한다. 세대가 바뀌면 `stale`로 응답한다. |
| `oo:session:load-chunk` | M→R (send) | — | `SessionLoadChunk` = `{ requestId: number; seq: number; messages: AppMessage[] }` (`shared/data-host.ts`) | `load`·`refresh` 응답보다 먼저 오는 본문 조각. renderer 전송층(`renderer/src/shared/api/transport/session-load.ts`)이 요청 번호로 모아 응답과 합친다 — `window.oo.session.load`·`refresh` 의 반환 형상은 그대로이고 화면 코드는 조각을 보지 않는다. 조각 상한(메시지·part·직렬화 근사 문자)과 단독 조각 규칙의 정본은 `shared/data-host.ts` 다(0325). |
| `oo:session:load-cancel` | R→M (send) | `{ requestId: number }` | — | 진행 중인 첫 본문 로드를 취소한다(`window.oo.session.cancelLoad(sessionId)`). 데이터 호스트는 남은 조각을 보내지 않고 그 호출은 거부로 끝난다. 갱신은 취소하지 않는다. |
| `oo:session:delete` | R→M (invoke) | `DeleteSessionRequest` = `{ sessionId: string }` | `Promise<DeleteSessionResult>` | 실행·승인·대기 입력을 정리하고 Orcinus orca 목록에서만 숨긴다. native 세션·작업 폴더·보관 DB 행·게시 참조는 보존한다. 선택 중인 세션이면 lastSessionId를 해제한다. |
| `oo:session:rename`     | R→M (invoke) | `RenameSessionRequest` = `{ sessionId: string; title: string }` | `Promise<void>`         | title 덮어쓰기 + `updatedAt` 갱신. title 길이 1–120 자. 사용자 rename 으로 간주해 DB `title_source='user'` 로 표기한다.                                                                                                                                                                                                                                                                                                                                  |
| `oo:session:setPinned`  | R→M (invoke) | `SetSessionPinnedSchema` = `{ sessionId: string; pinned: boolean }` | `Promise<void>`    | 0129 — 세션 고정 토글. `pinned=true` 면 `pinned_at=Date.now()`(정렬 키 겸용), false 면 `null`. 좌측 nav "고정됨" 섹션이 `SessionListItem.pinnedAt` 로 파생.                                                                                                                                                                                                                                                                                            |
| `oo:session:native-resources` | R→M (invoke) | `{ sessionId: string }` 또는 `{ backend; cwd: string\|null; projectId: string\|null }` | `NativeResources` | 저장 세션은 DB의 backend/cwd로, 초안은 main이 해석한 backend/cwd/projectId로 구성 목록과 명령을 조회한다. Claude는 scoped installed_plugins.json의 모든 설치와 현재 실행 상태를 합친다. user는 항상, project는 projectPath 자신/하위, local은 cwd와 projectPath가 일치할 때 표시한다. 성공한 설치 조회는 pluginsAuthoritative=true이며 삭제된 설치를 live/이전 관측에서 복원하지 않는다. 현재 실행 상태가 있는 설치의 상태는 live가 우선한다. 채널 없으면 disconnected이지만 구성 항목은 표시한다(`configured`: 설정 활성, `installed`: 설치만 확인). 구성 항목은 읽기 전용. live·구성 읽기는 각각 3초로 제한하며 부분 성공은 `partial: true`와 성공한 목록, 사용 가능한 원천이 없거나 세대가 바뀌면 reject한다. 구성 목록 실패로 reject하는 메시지는 고정 문구와 원래 원인을 함께 담는다(`하네스 목록을 불러오지 못했습니다(<원인>). …`). 선택적 `commands`는 하네스 관측 또는 활성 설치 스킬에서 얻은 name·description·argumentHint·source(mcp/plugin/harness)와 선택적 skill 판정을 담는다. OpenCode는 SDK skill location이 자체 루트/설치 plugin에 속하는지 판정하며 일반 command·다른 도구의 발견 스킬은 skill=false다. Orcinus orca 주입 MCP의 실제 관측은 origin=Orcinus orca이며 SDK 내부 서버는 제외한다. 성공한 명령 조회는 빈 배열도 반환하고, live 명령 조회 실패는 설치 스킬로 보완하며 partial로 구분한다. main은 metadata 조회 실패 시 같은 살아 있는 provider generation의 마지막 관측을 partial로 유지한다. OpenCode 파일 설정은 초안/nav discovery에만 사용하여 재개 후 SDK 관측을 제한하지 않는다. renderer는 연결 이벤트에서 재조회하고 창 수명의 session/backend별 상태와 진행 작업을 nav 이동·같은 generation의 부분 실패에도 보존한다. 갱신 안내·부분 실패 토스트는 없으며 terminated 이벤트에서 해당 generation의 연결 상태를 폐기한다. 쓰기 권한은 main이 매 요청 검증한다. 원문 설정·인증값·플러그인 경로·명령 template은 노출하지 않는다. |
| `oo:session:native-resources-changed` | M→R (send) | `NativeResourcesChanged` = `{ sessionId?; scope?; resources: NativeResources }` | — | 프로젝트 공유 제어·외부 설정 변경의 조회 결과를 통지한다. sessionId 또는 요청 창의 초안 scope를 식별자로 사용하며 설정 파일 경로·원문은 포함하지 않는다. renderer는 해당 세션의 열린/닫힌 popup 캐시를 갱신하고 이 통지 이전의 조회/쓰기 응답 및 종료된 generation을 폐기한다. |
| `oo:session:addDirectory` | R→M (invoke) | `AddSessionDirectoryRequest` = `{ sessionId: string; directory: string }` | `AddSessionDirectoryResult` | Claude Work 또는 OpenCode Code 세션의 허용 폴더 추가. 실제 디렉터리·canonical 경로·루트 금지·중복·상한을 검사한다. 준비/실행/listening 중이면 `busy`. 비동기 검사 후 세션과 busy 상태를 다시 읽고 DB에 추가만 저장한다. 성공 `{ ok:true, extraDirs }`, 실패 `{ ok:false, reason }`(`busy`·`not-found`·`invalid-directory`·`not-work`·`limit`·`failed`). 성공한 canonical 목록은 재로드로 복원하고 다음 요청부터 적용한다. Claude는 SDK additionalDirectories와 호스트 도구 범위에, OpenCode는 system 컨텍스트 목록에 전달하며 native 승인을 유지한다. cwd 변경·허용 폴더 제거는 제공하지 않는다. |
| `oo:session:titleEvent` | M→R (send)   | `SessionTitleEvent` = `{ sessionId: string; title: string }`    | —                       | 새 세션 첫 턴 종료 후 main 이 자동 요약 제목을 영속화하면 모든 창에 push 한다. renderer 는 사이드바 목록과 활성 세션 헤더를 새로고침 없이 갱신한다.                                                                                                                                                                                                                                                                                                      |

새 대화 초안 조회는 main이 절대 cwd 또는 프로젝트 기본 cwd로 하네스를 조회하고 `disconnected`, 읽기 전용 설치 `items`, `commands`를 반환한다. 설치 폴더는 같은 strict 초안 scope와 id로 열며 세션 생성이나 토글 권한을 만들지 않는다.

`session:native-resources` 요청에 `observation?: { owner: string; active: boolean }`를 넣으면 창별 관측 owner를 등록/해제한다. 이 호출의 빈 disconnected 응답은 등록 영수증이며 목록을 대체하지 않는다. 일반 조회와 관측 등록을 분리하여 remount 시 불필요한 SDK 조회를 늘리지 않는다. 외부 변경 통지는 `{ sessionId; resources }` 또는 요청 창의 `{ scope: { backend; cwd; projectId }; resources }`이며 해당 세션/초안에만 반영한다. scope는 요청의 작업경로를 되돌려주고 설정 파일 경로·원문·인증값은 보내지 않는다.

Claude 외부 프로젝트 변경의 `items[].enabled`는 설정 선택, `status`는 실제 SDK 관측이다. 실행 반영 대기는 `configurationPending: true`와 읽기 전용 토글로 표시하며 팝업 안내·스피너는 추가하지 않는다. 오류 시 기존 관측을 `partial`로 보존하고 수동 조회로 재시도할 수 있다. 공유 제어 범위는 backend와 정규화한 실제 cwd이며 project_id/Git root로 대체하지 않는다. MCP 제어는 SDK가 native 프로젝트 상태를 저장할 수 있고 Orcinus orca는 별도 상태 파일이나 DB 사본을 만들지 않는다.

Claude의 `commands`는 실행 채널의 실제 목록을 우선하며, 채널 부재/명령 조회 실패 시 활성 설치 플러그인의 skill·command 메타데이터를 제공한다. 목록 조회는 실행/설치를 유발하지 않으며, 선택된 슬래시 입력을 전송할 때 활성 플러그인을 로드한다. 사용자 호출 금지 스킬은 메뉴 후보에서 제외한다.

### 2.7-b Project (Phase 3)

| 채널                        | 방향         | 페이로드                                                                        | 응답                | 설명                                                             |
| --------------------------- | ------------ | ------------------------------------------------------------------------------- | ------------------- | ---------------------------------------------------------------- |
| `oo:project:list`         | R→M (invoke) | —                                                                               | `Project[]`         | 모든 프로젝트, `updatedAt` 내림차순.                             |
| `oo:project:create`       | R→M (invoke) | `CreateProjectRequest` = `{ name: string; instructions: string; cwd?: string }` | `Project` | cwd가 없으면 수동 프로젝트 생성. cwd가 있으면 절대 경로를 정규화해 같은 경로를 재사용하고 새 이름은 basename으로 정한다. 기존 지침·이름은 덮어쓰지 않는다. name 1–120자, instructions 최대 8000자. |
| `oo:project:update`       | R→M (invoke) | `UpdateProjectRequest` = `{ id: string; name?: string; instructions?: string }` | `Promise<void>`     | 부분 업데이트. null 인자는 기존 값 유지.                         |
| `oo:project:delete`       | R→M (invoke) | `{ id: string }`                                                                | `Promise<void>`     | ON DELETE SET NULL — sessions.project_id 정리. 세션 자체는 보존. |
| `oo:project:setPinned`    | R→M (invoke) | `SetProjectPinnedSchema` = `{ id: string; pinned: boolean }` | `Promise<void>` | 고정 시각을 기록하거나 해제한다. 프로젝트 구획은 모든 프로젝트를 표시하고 고정 프로젝트를 먼저 정렬한다. |
| `oo:project:listSessions` | R→M (invoke) | `ListProjectSessionsRequest` = `{ projectId: string }`                          | `SessionListItem[]` | 프로젝트 소속 세션만.                                            |

`Project.cwd`는 프로젝트의 시작 경로이며 경로 없는 프로젝트는 `null`이다. 새 대화 기본값은 Electron `app.getPath('desktop')`이고 프로젝트 landing은 저장된 cwd를 우선한다. 신규 전송은 격리 준비가 끝난 뒤 격리 전 선택 경로로 프로젝트를 생성·연결하고 `session.updated.patch.projectId`로 실제 연결을 알린다. patch에서 projectId가 생략되면 기존 값을 유지한다. 같은 경로의 Windows 대소문자·끝 구분자 차이는 같은 프로젝트이며 이름은 유일키가 아니다. 명시한 기존 경로 없는 프로젝트를 기본 폴더에서 시작하면 기존 ID와 지침을 유지하고, 다른 폴더를 선택하면 해당 경로 프로젝트를 쓴다. 재개는 기록된 세션 cwd·projectId를 유지한다.

실제 프로젝트를 새로 만든 최초 세션 확정 이벤트에만 선택 필드 `projectCreated: true`를 추가한다. 이 필드는 nav 자동 펼침을 위한 일회성 비영속 신호이며 기존 프로젝트 재사용·재개·초기 목록 로딩에는 보내지 않는다.

### 2.7-b 예약 작업

사용자가 만든 주기 실행 단위다. 타입 정본은 `app/src/shared/scheduled-tasks.ts`, 요청 스키마는 `app/src/shared/protocol.ts`.

| 채널 | 방향 | 요청 | 응답 | 설명 |
|---|---|---|---|---|
| `oo:schedule:list` | R→M (invoke) | — | `ScheduledTask[]` | 예약 작업 전체. `nextRunAt`·`running`·`lastRun`(출력 제외)은 조회 시점에 main이 합성한다. |
| `oo:schedule:create` | R→M (invoke) | `ScheduledTaskInput` = `{ title; projectId; trigger: TriggerSpec; action: ScheduledTaskAction }` | `ScheduledTask` | 저장하고 사용 상태로 타이머를 건다. 프로젝트는 필수이고 shell 명령은 폴더가 있는 프로젝트만 받는다. |
| `oo:schedule:update` | R→M (invoke) | `ScheduledTaskInput & { id }` | `ScheduledTask` | 전체 교체. 타이머를 새 트리거로 다시 건다. |
| `oo:schedule:delete` | R→M (invoke) | `{ id }` | `Promise<void>` | 타이머 정지 → 진행 중 실행 중단 → 작업·이력 삭제. |
| `oo:schedule:setEnabled` | R→M (invoke) | `{ id; enabled }` | `Promise<void>` | 끄면 발화하지 않는다. |
| `oo:schedule:runNow` | R→M (invoke) | `{ id }` | `RunNowResult` | 즉시 1회 실행. 예약 시각은 바뀌지 않는다. 같은 작업이 실행 중이면 `{ started: false, reason: 'running' }`. |
| `oo:schedule:listRuns` | R→M (invoke) | `{ id }` | `ScheduledRun[]` | 최근 실행(최신순, 출력 포함). 무효 요청은 빈 목록. |
| `oo:schedule:promptReport` | R→M (invoke) | `ScheduledPromptReport` | `Promise<void>` | `promptStart`에 대한 결과 — 발급된 세션 id 또는 실패 사유. 대기 중이 아닌 `runId`는 무시한다. |
| `oo:schedule:changed` | M→R (push) | `null` | — | 작업·실행 상태가 바뀌었다. renderer는 목록을 다시 읽는다. |
| `oo:schedule:promptStart` | M→R (push, 한 창) | `ScheduledPromptStart` = `{ runId; projectId; text; execution }` | — | 예약 프롬프트의 새 대화 시작 요청. 받은 창이 `oo:chat:send`로 전송하고 `promptReport`로 답한다. |

- 프롬프트 실행은 main이 턴을 직접 열지 않는다. 받은 창이 평소의 새 대화 경로로 전송하고, 보고 있는 대화는 바뀌지 않는다.
- 실행 이력의 `error`는 알려진 사유 코드(`SCHEDULE_RUN_ERROR`)이거나 프로세스·하네스가 낸 메시지 원문이다.

### 2.8 Window (Phase 3+)

`frame: false` 커스텀 타이틀바의 `WinControls` 가 호출. macOS 는 OS traffic light 가 윈도우 조작을 담당하므로 `WinControls` 가 null 을 반환 → 이 채널 호출자가 없다 (채널 자체는 플랫폼 공통 노출).

| 채널                   | 방향         | 페이로드 | 응답            | 설명                                                       |
| ---------------------- | ------------ | -------- | --------------- | ---------------------------------------------------------- |
| `oo:window:minimize` | R→M (invoke) | —        | `Promise<void>` | 현재 BrowserWindow 최소화 (`mainWindow.minimize()`).       |
| `oo:window:maximize` | R→M (invoke) | —        | `Promise<void>` | 최대화 토글 (`isMaximized() ? unmaximize() : maximize()`). |
| `oo:window:close`    | R→M (invoke) | —        | `Promise<void>` | 윈도우 닫기 요청 (`mainWindow.close()`). Windows 에서는 창을 숨기고 트레이에 상주한다 — 종료는 트레이 메뉴(`app/tray-residency.ts`). |

추가:

- **preload 노출**: `window.oo.window.{minimize,maximize,close}()`.
- **핸들러 위치**: `app/src/main/index.ts` 의 `createWindow` 내부 (router 가 아닌 직접 부착 — 윈도우 인스턴스 직접 참조 필요).
- **`window.oo.platform`** (sync 노출): `'darwin' | 'win32' | 'linux'`. `<html data-platform>` 부착 + WinControls 플랫폼 분기에 사용.

### 2.9 Search (Phase 3++)

대화 이력 전체 검색. Header 의 검색 버튼이 여는 `SearchModal` 이 단일 호출자. 백엔드는 SQLite FTS5 가상 테이블 (`messages_fts`) — `0003_messages_fts.sql` 마이그레이션이 INSERT/UPDATE/DELETE 트리거로 `messages` 와 동기 유지.

| 채널                   | 방향         | 페이로드                                                                                         | 응답          | 설명                                          |
| ---------------------- | ------------ | ------------------------------------------------------------------------------------------------ | ------------- | --------------------------------------------- |
| `oo:search:messages` | R→M (invoke) | `SearchMessagesRequest` = `{ q: string; limit?: number }` (q: 1–200자, limit: 1–100, default 30) | `SearchHit[]` | FTS5 검색. 결과는 rank 정렬, 최대 `limit` 개. |

`SearchHit` 타입 (`app/src/shared/ipc.ts`):

```typescript
interface SearchHit {
  messageId: number;
  sessionId: string;
  sessionTitle: string | null;
  role: "user" | "assistant";
  createdAt: number;
  // SQLite snippet() 가 생성한 `<mark>…</mark>` 포함 발췌. 렌더러는 split-parse 후
  // React 노드로 재구성 (innerHTML 우회로 XSS 방어).
  snippet: string;
}
```

추가:

- **입력어 prefix 매칭**: `toFtsMatch` (`app/src/main/infra/db/queries.ts`) 가 공백 토큰 분리 후 _모든 토큰_ 에 `*` wildcard 부착 (예: `진행 중` → `"진행"* "중"*`). 어느 토큰이든 미완성으로 타이핑 중일 수 있다는 가정. 짧은 토큰의 매치 폭증은 LIMIT + FTS5 rank 정렬로 흡수.
- **실행 위치**: main thread 직접 (better-sqlite3 sync). FTS5 latency 가 단위 ms 라 worker thread 도입 보류 — 향후 perf 회귀 시 `utilityProcess` 로 위임 검토.
- **렌더러 debounce**: 150ms + request id supersede 로 stale 응답 폐기.

### 2.10 MCP (Phase 3++)

전역 MCP 서버 설정 CRUD. 플러그인 카탈로그(`/plugins` → `ExtensionsCatalogView` 의 MCP 탭, `useMcpServers` 훅)가 단일 호출자. **영속화는 파일-백드 모델** — 정의의 진실은 `~/.config/orcinus-orca/sources/mcp/mcp.json`(순정 Claude `mcpServers` 스키마 + `${VAR}`), **인증 비밀은 secret-store(`orcinus-orca-secrets` + `safeStorage`)에 env-var 이름으로 암호화 저장**(mcp.json 엔 `${VAR}` 만, renderer 엔 `hasAuth` boolean 만), enabled/description 은 settings(`mcpEnabled`/`mcpMeta`). add·update·delete 는 저장 뒤 확장을 재배포한다(`deployExtensions`) — 배포기가 활성 서버를 resolver 로 해석·`toClaudeConfig` 로 변환해 `dist/claude/plugins/orcinus-orca/.mcp.json` 에 렌더하고, 대화 query 는 그 plugin 을 `options.plugins` 로 로드한다. 상세 = [arch/backend/security.md](arch/backend/security.md) §1.4 · [standardization.md §5.1](arch/backend/standardization.md).

> IPC DTO 표면(`McpServer` + 4채널)은 파일-백드 재설계 전후로 **불변**이다(preload/renderer 무영향). `id` = 서버 `name`(고유 키), `authEnvKey` 는 stdio·http 양쪽에서 비밀을 주입할 env-var 이름.

| 채널              | 방향         | 페이로드                                           | 응답                | 설명                                                                                                                                        |
| ----------------- | ------------ | -------------------------------------------------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `oo:mcp:list`   | R→M (invoke) | —                                                  | `McpServer[]`       | 전역 MCP 서버 목록 (DTO — 비밀 제외, `hasAuth` 포함).                                                                                       |
| `oo:mcp:add`    | R→M (invoke) | `CreateMcpServerRequest`                           | `McpServer`         | 서버 추가. `name` 유일 + `^[A-Za-z0-9_-]+$`. transport 별 필수 필드 검증.                                                                   |
| `oo:mcp:update` | R→M (invoke) | `UpdateMcpServerRequest` = `{ id } & Partial<...>` | `McpServer \| null` | 부분 수정 (토글 enabled 포함). `auth` 미지정=유지, `''`=제거, 그 외=secret-store 재저장. `authEnvKey` 변경 시 기존 비밀을 새 이름으로 이전. |
| `oo:mcp:delete` | R→M (invoke) | `DeleteMcpServerRequest` = `{ id }`                | `Promise<void>`     | 서버 삭제.                                                                                                                                  |

`McpServer` DTO (`app/src/shared/ipc.ts`):

```typescript
interface McpServer {
  id: string;
  name: string;
  description: string;
  transport: "stdio" | "http";
  enabled: boolean;
  command: string | null; // stdio
  args: string[]; // stdio
  authEnvKey: string | null; // stdio — 인증값을 주입할 env 이름 (비밀 아님)
  url: string | null; // http
  hasAuth: boolean; // 인증 비밀 보유 여부 (raw 값은 main safeStorage 만 접근)
}
```

소스(mcp.json)→SDK 매핑(`toClaudeConfig`, 구조 항등): stdio → `{ command, args, env: { [authEnvKey]: '${authEnvKey}' } }`, http → `{ type:'http', url, headers: { Authorization: 'Bearer ${authEnvKey}' } }`, sse → 그대로 보존(SDK 가 sse 트랜스포트 지원). `${VAR}` 는 배포 시 resolver(`${BINDING:<id>}` → secret-store → `secrets.envAllowlist` 에 적힌 process.env 만)로 확장되며, 미해결 시 해당 서버는 드롭된다(security.md §1.4).

### 2.11 Runtime — **제거됨 (handoff 0012)**

구 `oo:runtime:{status,prepare,statusEvent}` 3채널은 renderer 소비처(과거 `features/runtime` RuntimeStatus 위젯)가 제거된 뒤 preload 에만 노출된 고아 채널이라 **2026-06-11 제거**됐다. 0050 PR-B 에서 main 내부 `PythonRuntime`/uv 격리 인터프리터도 제거됐다. 현재 `query().options.env` 구성은 [security.md](arch/backend/security.md) "Agent provider auth token" 절이 정본이다. 런타임 UI/채널 재도입 시 §6 변경 절차로 새로 추가한다.

### 2.12 Cost (Phase 3++)

**사용량 정본은 Main 이 만든다 (0186).** `UsageTracker` 가 `turn_usage.created_at` 기준 SQL `SUM` 으로 집계하고 `shared/usage/limits.ts` 로 주/월 한도까지 파생해 **완성된 `UsageLimitsView`** 를 돌려준다. Renderer 는 `shared/stores/usageStore` 로 그 값을 mirror 만 하고 재계산하지 않는다. provider별(0080) 은 `turn_usage ⨝ sessions.provider_key` 로 귀속·집계하고, 사용자가 설정한 월 한도는 `provider_limits` 에 영속한다.

원격 사용량은 **선택 기능**이다. 배포가 `UsageFetcher`를 주입하면 cron `usage-fetch` 또는 수동 갱신이 스냅샷과 선택 내역(`daily`·`monthly`)을 받는다. 내역 검증 후 `provider_usage_report_cache`·`provider_usage_periods`·`provider_usage_period_models`를 같은 트랜잭션으로 커밋하고, 표시 값은 커밋된 DB 행으로 만든다. 현재 배포의 `supports()`가 true인 provider의 저장 행만 원격 권위를 갖는다.

| 표시 범위 | 원격 우선 합성 규칙 |
|---|---|
| provider 월 바 3단 | ① 이번 달 `monthly` 항목 또는 이번 달 `usedUsd`가 있으면 `monthly` 비용 → `usedUsd` → 0 순으로 원격 값만 사용(`'remote'`, SDK 증분 없음). ② 아니고 이번 달 원격 날짜 칸이 있으면 그 칸 비용(NULL→0)과 칸 없는 날 SDK 비용의 합(`'remote-daily'`). ③ 나머지는 SDK 월 합(`'local'`). `usedUsd`의 월 판정은 `asOf`, 없으면 받은 시각 `fetchedAt`으로 한다. |
| provider 주 바 | [max(주 시작, 월 시작), 오늘] 창에 원격 날짜 칸이 있으면 그 칸 비용(NULL→0)과 칸 없는 날 SDK 비용을 합한다(`'remote-daily'`). 없으면 SDK 주 합(`'local'`). 미래·창 밖 날짜와 `monthly`·`usedUsd`는 쓰지 않는다. |
| 사용량 탭 일별·모델별 | (provider, 날짜)의 원격 합계 칸은 수치 전부 원격(NULL→0), 원격 모델 집합이 있으면 그 집합만 사용(NULL→0)한다. 같은 칸의 SDK 수치는 무시하고 원격 칸 없는 날만 SDK 값을 쓴다. provider 없는 로컬 행도 포함한다. 월별 모델 내역은 저장만 한다. |
| 전역 지출 한도 | 로컬 원장만 사용한다. SDK 턴 사용량은 계속 원장에 기록하여 세션 비용·컨텍스트 도넛에도 쓴다. |

빈 내역·수치 전무는 미제공으로 기존 행을 유지하며, 제공한 행의 개별 미제공 수치는 SQL NULL로 보존한다. 같은 기간의 제공한 합계는 통째 갱신하고 모델 집합을 제공하면 그 기간 모델 행을 통째 교체한다. 한도는 원격 값 ?? 사용자 설정값이며 `baselineUsable`은 월 계산에 쓰이지 않는 호환 필드다. 배포 입력 형식·검증 실패·상한은 [확장 가이드 §5-b](guides/closed-network-extensions.md#5-b-레시피-e--sp-api-를-주기적으로-부르기-cron), 저장 구조는 [영속성](arch/backend/persistence.md#현재-스키마)을 따른다.

| 채널                            | 방향         | 페이로드                                | 응답                   | 설명                                                                                                                       |
| ------------------------------- | ------------ | --------------------------------------- | ---------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `oo:cost:usage`               | R→M (invoke) | `{ providerKey?: string }`              | `UsageLimitsView \| null` | 사용량 정본 조회. `providerKey`를 주면 그 provider의 저장된 원격 값 우선 합성, 생략하면 전역(항상 로컬)이다. 구 `cost:summary` + `cost:providerSummaries`를 흡수했다. 실패 정책 = fallback(`null`) — renderer는 null이면 한도 섹션을 숨긴다. |
| `oo:cost:refreshUsage`        | R→M (invoke) | `{ providerKey: string }`               | `UsageLimitsView`      | 원격을 **즉시** 조회해 스냅샷·기간 내역을 검증 후 같은 DB 트랜잭션으로 갱신하고 합성된 뷰를 반환한다(설정 provider 탭의 동기화 버튼). 실패는 쓰기(`reject`)이며 검증·저장 실패 시 push 없이 마지막 값을 유지한다. `UsageFetcher` 미주입 배포에서는 원격 호출 없이 로컬 재조회가 된다. |
| `oo:cost:usageEvent`          | M→R (send)   | `UsageDelta`                            | —                      | **변경된 scope 만** push 하는 delta (0186). `{scope:'global',value}` · `{scope:'provider',providerKey,value}` · `{scope:'boundary',value}` 셋 중 하나. 턴 종료 시 전역 1건 + 그 턴이 쓴 provider 1건이 나가고, 전체 provider map 은 보내지 않는다. `boundary` 는 자정 cron 전용으로, 전역 값을 실어 보내면서 **renderer 가 캐시한 provider 뷰를 전부 무효화하라는 신호**를 겸한다 — 기간이 넘어가면 캐시된 주/월/`resetAt` 이 전부 어제 기준이기 때문이다. 무효화된 provider 는 화면이 실제로 필요로 할 때 다시 조회한다(자정에 전 provider 를 재집계하지 않는다). |
| `oo:cost:setProviderLimit`    | R→M (invoke) | `{ providerKey: string; limitUsd: number \| null }` | `UsageLimitsView`      | provider별 월 한도를 upsert 하고 갱신된 뷰를 반환한다(즉시 반영). 원격 한도가 있으면 표시 적용값은 그쪽이 이기고(`budgetSource: 'remote'`), 저장된 사용자 값은 `configuredLimitUsd` 로 함께 실린다. |
| `oo:cost:usageStats`          | R→M (invoke) | `{ range: '7d' \| '30d' \| 'all' }`     | `UsageStats`           | 사용량 요약 — range 하한(since, 로컬 자정)부터 오늘까지의 일별 토큰/비용(희소, 오름차순)과 모델별 합계(총 토큰 내림차순·동률은 이름 오름차순)를 반환한다. 지원 provider의 저장된 원격 합계·모델 집합이 있는 날짜는 그 값만 쓰고 미제공 수치는 0이다. 지원 원격 행이 없거나 fetcher 미주입이면 기존 로컬 SQL 경로를 쓴다. 제로필은 renderer(`shared/usage/stats.ts`) 몫이며 **설정 화면을 열 때만 lazy 조회**한다(push 없음). 실패 정책 = fallback(빈 요약). |

> `oo:cost:summary` · `oo:cost:summaryEvent` · `oo:cost:providerSummaries` 3채널과 중간 DTO
> `ProviderUsageEntry` · `ProviderSummariesRequest` 는 0186 에서 제거됐다 — Main 이 뷰를 완성하므로
> renderer 가 다시 파생할 중간 형식이 필요 없고, 턴마다 renderer→main 재조회 왕복도 사라졌다.

`CostSummary` 타입 (`app/src/shared/ipc.ts`):

```typescript
interface CostPeriodSummary {
  totalCostUsd: number;
  inputTokens: number;
  outputTokens: number;
  cacheCreationInputTokens: number;
  cacheReadInputTokens: number;
}
interface CostSummary {
  day: CostPeriodSummary;
  week: CostPeriodSummary;
  month: CostPeriodSummary;
  updatedAt: number;
}
// CostSummary 는 **main 내부 집계 타입**이다 (0186) — IPC 로 나가지 않는다.
// renderer 가 받는 것은 아래 UsageLimitsView 뿐이다 (`app/src/shared/usage/limits.ts`).
type UsageSource = 'local' | 'remote' | 'remote-daily'; // SDK 로컬 / 원격 월 값만 / 원격 날짜 칸 우선 합
type BudgetSource = 'configured' | 'remote'; // 적용 중인 예산이 어디서 왔는가
interface UsageLimitBar {
  used: number; // USD. source 가 의미를 규정한다
  budget: number | null; // 기간 예산 envelope. 무제한이면 null
  pct: number; // 0..1 클램프
  period: 'week' | 'month';
  resetAt: number; // epoch ms. 문장화는 renderer i18n(formatResetLabel)
  unlimited: boolean;
  source: UsageSource;
}
interface UsageLimitsView {
  week: UsageLimitBar; // 원격 날짜 칸이 있으면 source:'remote-daily', 없으면 'local'
  month: UsageLimitBar;
  budgetSource: BudgetSource; // 주간 예산은 월 한도에서 일할 파생 → 출처가 같다
  configuredLimitUsd: number | null; // 사용자가 저장한 값(원격이 이겨도 편집기가 보여준다)
}
type UsageDelta =
  | { scope: 'global'; value: UsageLimitsView }
  | { scope: 'provider'; providerKey: string; value: UsageLimitsView }
  | { scope: 'boundary'; value: UsageLimitsView }; // 위 채널 표 참조 — provider mirror 무효화를 겸한다
type UsageStatsRange = '7d' | '30d' | 'all';
interface UsageStatsDay {
  day: string; // 'YYYY-MM-DD' (OS 로컬 타임존, SQL date(...,'localtime') 버킷)
  inputTokens: number;
  outputTokens: number;
  cacheCreationInputTokens: number;
  cacheReadInputTokens: number;
  totalCostUsd: number;
}
interface UsageStatsModel {
  model: string;
  inputTokens: number;
  outputTokens: number;
  cacheCreationInputTokens: number;
  cacheReadInputTokens: number;
  costUsd: number;
}
interface UsageStats {
  range: UsageStatsRange;
  since: number | null; // range 하한(epoch ms, 로컬 자정) — 'all' 은 null
  days: UsageStatsDay[]; // 로컬 또는 원격 칸이 있는 날(희소), 오름차순. 원격 칸은 NULL→0, SDK 무시
  models: UsageStatsModel[]; // 총 토큰 내림차순·동률 이름 오름차순. 원격 모델 집합은 SDK 집합을 대체
  updatedAt: number;
}
```


### 2.12-b Concurrency

| 채널                       | 방향       | 페이로드                                      | 응답 | 설명                                                                 |
| -------------------------- | ---------- | --------------------------------------------- | ---- | -------------------------------------------------------------------- |
| `oo:concurrency:event`   | M→R (send) | `ConcurrencyEvent` = `{ projectId; turns: ActiveTurnRef[] }`   | —    | 같은 작업경로에서 응답 중인 비격리 세션 신원 목록을 통째로 보낸다. `ActiveTurnRef` = `{ sessionId: string \| null; clientKey: string \| null }`. 보고 있는 세션은 신원으로 제외하며 응답 중 표시로 산술하지 않는다. 격리(worktree) 세션의 응답은 목록에 넣지 않고, 보고 있는 세션이 격리면 경고를 표시하지 않는다. |

### 2.12-c Notify

| 채널               | 방향         | 페이로드                              | 응답            | 설명                                                                                                                                                              |
| ------------------ | ------------ | ------------------------------------- | --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `oo:notify:show` | R→M (invoke) | `NotifyShow` = `{ title; body }`      | `Promise<void>` | OS 네이티브 알림(응답완료 등). main 이 요청 창의 포커스 여부로 표시를 게이트한다(**창 비활성일 때만**). 렌더러는 설정 토글 `notifyOnComplete` 만 확인해 요청한다. |

### 2.13 Debug (dev 전용 — MockAdapter 하네스)

LLM API 없이 renderer 의 스트리밍·사고 블록·도구 카드·권한 승인 카드·에러·컨텍스트 도넛을 라이브 디버깅하기 위한 **dev 전용** 채널. main 의 `MockAdapter`(`adapters/mock.ts`, `id='claude'` 위장)가 라우터의 권한 합성·DB 영속화·IPC 송신 경로를 실트래픽과 동형으로 타며, renderer 의 `features/debug` 패널(`FloatingPanel`)이 단일 호출자다.

> **prod 안전성**: `debug` 도메인은 `import.meta.env.DEV` 게이트 안에서만 `ipcMain.handle` 로 등록되고 MockAdapter 도 그때만 인스턴스화된다(빌드타임 상수라 prod 번들에서 dead-code 제거 — `out/main` 에 핸들러 등록 코드 부재, `out/renderer` 에 DebugPanel 미포함). preload 는 `window.oo.debug` 를 상시 노출하나, prod 에선 main 핸들러가 없어 invoke 가 무효다. mock 모드 상태(`debugMock`)는 **비영속** — 재시작 시 OFF.

| 채널                 | 방향         | 페이로드                                                                                       | 응답                                                                                             | 설명                                                                                                                           |
| -------------------- | ------------ | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| `oo:debug:getMock` | R→M (invoke) | —                                                                                              | `DebugMockState` = `{ enabled: boolean; scenarioId: MockScenarioId; contextUsageRatio: number; log: boolean }` | 현재 mock 상태 1회 조회 (패널 마운트 시 동기화). `log`(구 `wireLog`, 0025→0124 개편) = **"로그" 스위치 통합 게이트** — ON 이면 outbound `NormalizedEvent`(델타 2종 제외)를 로거 debug `ipc.wire.event` 로 기록하고 모든 로그 레코드를 main 콘솔에 미러한다. |
| `oo:debug:setMock` | R→M (invoke) | `Partial<DebugMockState>` (`DebugMockPatchSchema` — 네 필드 optional, `contextUsageRatio` 0~1) | `DebugMockState`                                                                                 | mock 상태 부분 패치 후 병합된 전체 반환. `enabled` 토글 시 `handleChatSend` 의 어댑터 선택이 MockAdapter ↔ 활성 어댑터로 분기. |

`MockScenarioId` 의 전체 목록과 개수는 **`app/src/shared/ipc.ts` 의 `MOCK_SCENARIO_IDS` 가 갖는다** — 여기에 사본을 두지 않는다(root `AGENTS.md` 원칙 4). `full` 은 text/reasoning/tool_calls/tool_approval/ask_question/plan_review 를 순차 재생한 뒤 도구호출→error 점프로 종료한다(권한 2종은 approval 스텝이 라우터를 경유해 합성). 시나리오 telemetry 는 `costUsd: 0`·`model: 'mock-sonnet'`, 컨텍스트 토큰 합 = `round(contextUsageRatio × 200_000)` 로 도넛/`nearCompaction` 경고를 구동.

### 2.13-b Log (0123 — 로그 인제스트)

renderer/preload 발 구조화 로그를 main 의 중앙 LogManager 로 전달하는 **유일한 R→M one-way send** 채널. 로깅 정본(스키마·레벨 정책·redaction·파일 위치)은 [arch/backend/observability.md](arch/backend/observability.md).

| 채널            | 방향       | 페이로드                                                                       | 응답 | 설명                                                                                                                                                                                                             |
| --------------- | ---------- | ------------------------------------------------------------------------------ | ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `oo:log:emit` | R→M (send) | `LogInput` = `{ level; event; scope; message?; correlationId?; data?; error? }` | —    | fire-and-forget 로그 전송. main 이 `LogInputSchema` + payload 32KB 상한으로 검증, 실패는 **폐기 + `ipc.payload.rejected` warn 집계**(reject 응답 없음). 공통 필드(`timestamp`·`process`·`appVersion`·`sessionId`·`windowId`)는 **main 이 강제 부여** — renderer 가 보내면 strict 스키마가 거부한다(위조 방지). |

### 2.13-c Provider (0181 — 구 `auth` 7 + `plugin` 4 채널 대체)

앱 로그인(게이트)·LLM 자격증명·사내 서비스 연결·로그인 프리 Plugin을 같은 상태 DTO로 표시하는 채널. 자격증명 대상은 같은 인증 lifecycle을 사용하고, 로그인 프리 대상은 인증 lifecycle에 들어가지 않는다. view 분류는 `ProviderInfo.kind`(`gate`·`llm`·`service`), 인증 체계는 필수 `ProviderInfo.authScheme`(`login-required`·`login-free`)이 구분한다. **prod 에서는** 등록된 `kind:'gate'` provider 가 0개(기본 배포)면 게이트가 **자동 통과**되고, **DEV 빌드는 선언이 0개여도 게이트를 세운다**(컴포지션 루트가 `import.meta.env.DEV` 를 `evaluateGate.alwaysRequired` 로 주입 — 로그인 화면 도달성. 탈출구는 `Settings.authBypass` 우회 토글 하나). **핸들러는 데이터 호스트의 `DataBootstrap.start()` 안, DB 초기화보다 앞에서 등록**된다 — 창이 start() 완료 전에 열리므로(0109) renderer 게이트의 첫 invoke 가 부팅 완료를 기다리지 않는다. 게이트 판정에는 DB 가 필요 없다(grant 는 파일+vault).

wire 체계의 정본은 `app/src/shared/ipc.ts`의 `ProviderAuthScheme`이고 main은 `AuthScheme`으로 별칭한다. 인증 계약 정본은 `app/src/main/contracts/auth.ts`(`AuthDefinition`·`LoginFreeDefinition`·`AuthMethod`·`Grant`·`BoundAuth`·`LoginFreePluginAuth`), 배포 선언·배선은 `app/src/main/app/deployment/`(빌드타임 — 런타임 동적 등록 없음), 배포 가이드는 [guides/closed-network-extensions.md](guides/closed-network-extensions.md).

> **채널·DTO 이름은 compatibility 계약이다** (0188). 내부 소유자는 `AuthRuntime`·`Gate`·`app/connection-views.ts` 로 바뀌었지만 `oo:provider:*` 채널과 `ProviderInfo`·`ProviderPlatformState`·`ProviderKind` 는 별도 UI migration 전까지 그대로다. `ProviderInfo.kind` 는 view category 를 접은 값이다 — `gate→gate`·`harness→llm`·`plugin→service`·`usage→service`.

> **응답 DTO 에 raw secret 이 없다.** `ProviderInfo` 는 상태·만료·표시용 `principal` 만 싣고, 값은 main 의 vault(safeStorage)에만 있다. 앱 로그인은 **UX 게이트이지 보안 경계가 아니다** — 인증 전에도 main IPC 는 열려 있다.

로그인 프리 Plugin의 `ProviderInfo`는 `kind:'service'`·`authScheme:'login-free'`·`auth:[]`·
`status:'valid'`이며 `activeAuthKind`·`principal`·`expiresAt`는 `null`이다. `origin`은 선언값을
싣고 미선언이면 `''`이다. renderer는 `authScheme`으로 `기본 제공`·`연결됨`와 인증 액션
부재를 판단하며, origin이 비면 주소 행을 숨긴다. `tools`·`catalog`는 같은 Plugin 경로로
투영한다. 자격증명 gate·harness·plugin·usage 행은 `authScheme:'login-required'`다.
로그인 프리 id에 인증 IPC를 직접 호출하면 login·reauth는 `unknown_provider` 실패 step을
돌려주고 revoke는 상태를 바꾸지 않는다. 로그인 프리 id는 게이트와 MCP credential 참조에서
해석되지 않는다. 로컬 키는 플러그인이 직접 사용하고 DTO에 싣지 않는다.

> **`oo:provider:state` 는 유일한 양방향 채널이다.** invoke 는 게이트 판정용 초기 스냅샷, send 는 이후 변화 push 이며 **같은 객체**(`ProviderPlatformState`)를 나른다. 구 `auth` 가 `status`(invoke)와 `stateEvent`(push)로 나눠 두 벌을 동기화하던 것을 한 채널로 접었다.

| 채널 | 방향 | 페이로드 | 응답/스트림 | 설명 |
| --- | --- | --- | --- | --- |
| `oo:provider:state` | R→M (invoke) **+** M→R (send) | — | `ProviderPlatformState` = `{ gate: { required; passed; bypassed; dailyRelogin: string[] }; providers: ProviderInfo[]; step: ProviderStepInfo \| null; resuming: boolean }` | `gate.required` = `kind:'gate'` provider 선언 여부 **또는 DEV 빌드**(선언 0개여도 true). **`passed`는 게이트 멤버가 전부 `valid`이고 이번 실행에서 확인(`verified`)됐으며 일일 재로그인 요구가 없을 때만 true** — 로그인이 체인이라 멤버 하나만 풀려도 인증이 아니고, 멤버가 0인 DEV 게이트는 우회 없이는 열리지 않는다(빈 배열 `every` 함정을 멤버 수 병행 검사로 막는다). **복원된 grant 는 통과 근거가 아니다** — 기록(`status`)만 보던 동안 한 번 로그인에 성공한 providerId 가 영구히 통과했다(세션 grant 는 vault 도 만료도 없어 기록만으로 계속 `valid`). `verified` 는 메모리에만 살고 영속하지 않으며, 재시작 뒤에는 로그인 또는 부팅 자동 로그인(`Provider.probe`)이 다시 세운다. `bypassed` 는 dev 우회(`Settings.authBypass`, DEV 빌드 한정)로 통과했음을 표시한다. **`dailyRelogin`은 날짜 경계 이후 다시 로그인해야 하는 게이트 멤버 id의 필수 배열**이며 멤버 선언 순서다. 게이트 미요구·우회에서는 빈 배열이고, 경계에서 이미 확인된 멤버는 자동 refresh만으로 목록에서 제거되지 않는다. 일일 날짜 정책은 Auth 상태·자격증명·Plugin/Harness 연결을 직접 변경하지 않는다. snapshot에서 관측한 기존 자연 만료 정착과 Auth 방송·Plugin/Harness 무효화는 유지하며, 일일 정책의 직접 방송과 구분한다. 현재 일일 규칙은 [Auth §5.3](arch/backend/auth.md#53-실행-중-날짜-경계와-일일-재로그인)이 갖는다. **`resuming` 은 게이트 통과 후 나머지 Auth 의 부팅 복원이 아직 진행 중인가다** (0194) — renderer 는 참인 동안 메인 셸 대신 대기 화면을 유지한다(복원이 여는 재로그인 창이 메인 UI 뒤에서 뜨지 않도록). **invoke 와 push 가 같은 값을 실어야 한다** — invoke 는 창을 열자마자 부르는 첫 스냅샷이라, 여기서만 `false` 를 주면 복원 중에 열린 창이 곧바로 메인 셸을 띄운다. renderer 가 파생할 수 없는 값이라(main 의 배치 진행 상태다) wire 로만 온다. |
| `oo:provider:login` | R→M (invoke) | `{ providerId; authKind?; input? }` (`ProviderLoginRequestSchema` — 키 64자·값 4096자·32쌍 상한) | `ProviderStepInfo` | 인증 시작 → 다음 step(`input-required`·`code-required`·`done`·`failed`). `authKind` 미지정이면 선언 배열의 **첫 방식**. (사용자가 시작하지 않는 step 이 하나 더 있다 — 부팅 자동 로그인이 도는 동안 `oo:provider:state` 의 `step` 에 `resuming` 이 실린다. invoke 응답으로는 나오지 않는다.) 입력 수집형 1회차는 필드 선언을 되돌려주고, 사용자가 채워 다시 부르면 vault 에 봉인한다(**신뢰된 prompt** — 방식이 만든 임의 UI 가 아니라 Orcinus orca 가 이 선언을 렌더링한다). **`done` 은 `Provider.probe` 가 통과한 뒤에만 나온다** — 방식과 무관하게 grant 커밋 직후 확인이 한 번 돈다. 확인이 끝나기 전에는 `oo:provider:state` push 가 나가지 않는다(떨어질 자격증명에 게이트가 잠깐 열리는 것을 막는다). 확인 실패는 입력형이면 같은 폼(`input-required` + 사유), 브라우저 흐름이면 `failed(reason:'probe_failed')` 다. |
| `oo:provider:continue` | R→M (invoke) | `{ providerId; input }` (`ProviderContinueRequestSchema`) | `ProviderStepInfo` | 대화형 step 을 잇는다. 직전에 고른 방식을 이어받으므로 `authKind` 를 다시 싣지 않는다. OAuth `redirect:'manual'` 은 `input.code` 로 code 를 넘긴다. 진행 중 인증이 없으면 `failed(reason:'cancelled')`. |
| `oo:provider:reauth` | R→M (invoke) | `{ providerId; authKind? }` (`ProviderReauthRequestSchema`) | `ProviderStepInfo` | 재인증. **기존 grant 를 먼저 지우지 않는다** — 새 인증이 성공해야 교체된다. ⚠️ **다만 실패해도 이전 자격증명이 남는다는 보장은 0184 이후 성립하지 않는다**: 값형은 새 값을 **같은 vault 키**에 쓴 뒤 `Provider.probe` 로 확인하므로, 확인에 실패하면 되돌림(`revoke`)이 새 값과 함께 이전 값도 지운다(grant 가 `none` 으로 떨어진다). 실패 후에도 이전 자격증명으로 계속 쓰게 할지는 **미결(OQ)** — `docs/handoff/0184-provider-auth-verification-fixes/verify.md` D2. |
| `oo:provider:revoke` | R→M (invoke) | `{ providerId }` (`ProviderRevokeRequestSchema`) | `void` | 연결 해제 — grant 와 vault 잔여물(값·metadata·index)을 함께 지운다. 구 `cascade` 는 없다(참조가 없으므로 종속 binding 개념이 사라졌다). |
| `oo:provider:connect` | R→M (invoke) | `{ providerId }` (`ProviderConnectRequestSchema`) | `ProviderConnectionInfo` | 로그인 프리 호스트 연결(0291) — 배포 `connect.run`을 실행하고 최종 `{state, message}`를 돌려준다. 진행 중이면 같은 실행을 기다린다. 상태 변화는 `oo:provider:state` push로도 나간다. 연결 선언이 없는 id는 reject. Plugin fetch·Harness resolve를 부르지 않는다 — 카탈로그는 Auth change로 갱신된다. |

### 2.14 예약 / 미노출 채널

코드에 채널 상수는 없지만 향후 도입이 예약된 도메인:

| 도메인                                   | 도입 시점                 | 채택 결정                                                                        |
| ---------------------------------------- | ------------------------- | -------------------------------------------------------------------------------- |
| `backend:select`                         | opencode 어댑터 활성화 시 | 단일 백엔드라 현재 미노출                                                        |
| `message:*` (개별 append / delete 등)    | **Future**                | 현재는 chat 턴 단위로 main 이 일괄 persist — 개별 메시지 조작 API 필요 시 도입   |
| ~~`credentials:set` / `credentials:hasKey`~~ | **폐기**              | 자격증명은 `provider` 도메인(§2.13-c)과 Auth vault 가 소유한다 ([arch/backend/security.md](arch/backend/security.md) §1.4) |
| `skills:reload`                          | **Future**                | 핫리로드 도입 시                                                                 |
| `routines:*`                             | **Future**                | Sidebar nav 의 `/routines` placeholder 가 활성 페이지로 승격될 때                |

### 2.13-d Error — 소비되지 않은 오류 보고

| 채널 | 방향 | 페이로드 | 응답 | 의미 |
|---|---|---|---|---|
| `oo:error:reportEvent` | M→R (send) | `AppErrorReport` | — | 준비된 창에 오류 토스트를 게시한다. Main에서 이미 로그한 보고이므로 renderer는 다시 로그하지 않는다. |
| `oo:error:drain` | R→M (invoke) | 없음 | `AppErrorReport[]` | 발신 창을 준비 상태로 등록하고 부팅 중 대기한 보고를 반환·비운다. Renderer는 이벤트 구독을 먼저 설치한다. |
| `oo:error:revealLog` | R→M (invoke) | 없음 | `void` | 로그 버퍼를 비운 뒤 현재 로그 파일을 탐색기에서 선택한다. 파일이 없으면 로그 폴더를 열고, 폴더 열기 실패는 reject한다. 경로는 main이 결정한다. |

계약은 `app/src/shared/app-error.ts`가 소유한다. `id`는 보고마다 유일하며 `title`은 번역 카탈로그 키, `detail`은 길이가 제한된 설명, `origin`은 발생 프로세스다.
선택적 `target`은 ``{ kind: 'page', path: `/${string}` }`` 또는 `{ kind: 'settings', tab: AppSettingsTab }`이다. 설정 탭은 `general`·`usage`·`provider:<key>`이며, 본문 클릭 시 app 레이어가 이동을 실행하고 해당 카드를 닫는다. 대상이 없거나 런타임 형태가 무효(상대 경로·`//` 시작 경로·잘못된 설정 탭)이면 로그 위치로 이동한다. 같은 제목·설명 병합은 cooldown 이후 새 보고의 target(생략 포함)으로 교체한다.
준비된 창이 없으면 main은 유한 FIFO 대기열을 유지한다. 창 파괴 시 준비 집합에서 제거하며 같은 제목·설명의 폭주를 억제한다. 로그 동반·수명 정책은 [로깅 정본](arch/backend/observability.md#7-오류-보고toast)을 따른다.

## 3. NormalizedEvent variant 정의

### 제품 에이전트 종류와 표시 경계

`SendChatMessage.agentKind?: 'code' | 'work'`는 backend·provider·권한과 독립적이다. 생략하면 신규 출생만 Code를 기본값으로 쓰며, 기존 세션·preparing lease·fork/handoff는 소유자의 종류를 계승한다. 다른 종류를 명시하면 큐·DB를 변경하기 전에 오류로 거부한다. 시스템 지침과 프로필 key는 클라이언트가 지정하지 못한다.

에이전트 호스트는 본문·도구·응답 경계 이벤트에 세션 안의 메시지 번호 `messageKey`를 붙여 저장 포트와 창에 전달한다. 라이브 델타도 같은 번호를 사용한다. 호출이나 응답 경계의 원 소유를 찾은 이벤트는 `messageKeySource: 'owner'`를 싣는다. 사용자 커밋 통지 `message.committed`와 로드된 각 `LoadedMessage.id`도 메시지 번호를 전달한다.

현재 `SessionListItem`·`LoadedSession`의 `agentKind`는 필수이며 Main은 DB 값을 엄격히 검증해 출력한다. Renderer의 `LOAD_SESSION` 읽기 경계에서만 구형 `coding` 또는 필드 누락을 `code`로 변환하며 그 외 값은 오류로 처리한다. `session.updated.patch.agentKind`의 생략은 기존 값 유지이고 Main은 확정 세션의 종류를 붙인다.

`LoadedSession.modelFamily`는 nullable 세션 모델 기록이다. cold load에서 마지막 사용 모델을 복원하고 새 기록이 없으면 마지막 telemetry 모델을 사용하며 그것도 없으면 기존 provider 기본값으로 해석한다.

Work에는 Main이 `{ type: 'response.boundary', sessionId, boundary }`를 발행한다. `boundary`는 `{ phase: 'begin', id }` 또는 `{ phase: 'end', id, outcome: 'ended'|'aborted'|'failed'|'unknown' }`이다. 표시 내용이 있는 수신 구간만 생성하며 중간 사용자 입력 커밋 직전에 기존 구간을 `unknown`으로 닫는다. 실제 종료 신호 없이 정리용 telemetry만 받은 경우 완료로 가장하지 않는다. 라이브 이벤트와 DB의 `response_boundary` part는 같은 payload를 사용한다. 이 경계는 표시 전용이며 권한·과금·작업 성공의 정본이 아니다.

> **표준화 스테이지 B (provider-runtime.md §2)**: `oo:chat:event` 의 와이어 타입은 provider 중립 **`NormalizedEvent`** 다. 이벤트는 `sessionId` 로 키잉되고, tool 은 `toolRunId` 로 start/complete 를 매칭한다. **코어 중립(handoff 0016): 이벤트는 `provider` 필드를 싣지 않는다** — 어떤 소비자도 읽지 않는 write-only 메타였고 `session.backend`(0010 세션-어댑터 잠금)와 중복된 이중 진실원이라 제거했다. "어느 백엔드인지" 는 `sessionId` → `session.backend` 로 파생한다. claude 어댑터는 SDK 메시지를 `claudeToNormalized`(`adapters/claude/map.ts`)로 이 타입에 **직접** 정규화한다(구 `ChatEvent` 중간표현은 제거됨). `app/src/shared/ipc.ts` 의 `NormalizedEvent` union 이 정본. 중단은 에러가 아니므로 `turn.aborted`로 분리한다. 사용자 중단은 `user_cancelled`, 비사용자 중단은 `interrupted`로 알리고 이미 terminal을 보낸 턴에는 중복 발행하지 않는다.

| `type`                    | 필드(공통: `sessionId`)                                                                                   | 발생 시점                                                                                      | Renderer 처리 (`chatReducer.ts`)                                                                                                                                       |
| ------------------------- | --------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `artifact.published` | `artifact: ArtifactRef` | 파일과 세션 게시 기록 commit 이후 host가 발신 | 해당 세션 목록을 갱신. 이 이벤트만으로 transcript part를 만들지 않음. |
| `output.captured` | `artifact?: ArtifactRef`, `toolRunId?`, `responseId?` | 일반 파일 hook 결과를 SDK result 경계에서 telemetry 전에 드레인 | Main이 소유 파일과 원래 호출 메시지 또는 응답 경계를 확인하고 artifact part를 영속한 뒤 전달. 참조가 없거나 연결 근거가 없으면 transcript를 변경하지 않음. |
| `session.updated`         | `patch: { model?; cwd?; permissionMode?: NormalizedPermissionMode; worktree?: WorktreeDisplay \| null; agentTools?: string[]; cliVersion?: string }`                                                                                 | 어댑터의 첫 메시지 (SDK `SDKSystemMessage.init`)                                               | `state.sessionId` 저장, `state.cwd` 갱신. **patch 는 전부 누락 = 무변경**이다. `worktree`(0211 AR-02)만 **세 상태**를 구분한다 — 키 부재 = 이 갱신은 표시 정본에 관해 말하지 않는다 · `null` = 표시 정본 소실(0210 D-107 폴백) · 객체 = 덮어쓰기. 그래서 소비자는 `undefined` 비교가 아니라 **키 유무**(`Object.hasOwn`)로 판정하고, 발신부는 키를 넣거나 빼거나 둘 중 하나만 한다(0211 D-022). `agentTools`·`cliVersion`(0212 R-01)은 **누락 = 무변경**으로 병합한다 — TaskXXX 기능 가용성을 `tools` 에 `TaskCreate` 가 있는지로 판정하고(버전 비교 아님, D-003), **부재(`undefined`)와 미포함은 다른 사실**이라 부재에는 안내하지 않는다(D-005)                                                                                                                               |
| `message.queued`          | `id; text; attachmentViews?; requirements?: DiffRequirementAnchor[]; createdAt` (`sessionId` optional — 새 세션 send 는 미확정) | 사용자 프롬프트가 pending message queue 에 접수됨(0067 — 일반 send·busy 예약·handoff 자동 메시지 공통) | pending user 버블(연회색/기울임) 표시 — renderer 낙관 항목과 `id` 로 합류(idempotent upsert). `requirements`는 읽기 전용 인용 첨부로 표시한다. sessionId 없으면 `clientKey`/`pendingNewChatKey` draft 라우팅 |
| `input.echo`              | `nativeMessageId?; text; uuid?` | CLI 가 stdin 주입 입력을 흡수해 user 메시지로 echo(`SDKUserMessageReplay`)한 순간 — pending 소비 확정의 정밀 신호(0060 D1) | **main 내부 전용 — renderer 로 forward 되지 않는다.** TurnCoordinator 가 uuid(1차)/text(폴백) 매칭으로 pending 을 소비 표시하고 스트림에서 흡수 |
| `input.received` | `nativeMessageId?; text; uuid?; origin:{kind,label?,format?}` | 공급자가 소유한 외부 입력 또는 앱 송신과 구분된 UserPromptSubmit 프롬프트. kind는 scheduled/channel/task/peer/automatic, optional format은 system-reminder/tagged/plain이다. 출처를 태그로 추측하지 않으며 format은 확인된 자동 입력만 분류한다. | main 내부 전용. 응답 앞에 user 메시지를 영속하고 origin을 담은 message.committed로 전달한다. 공급자가 모델 전달을 소유하므로 이 영수증을 다시 prompt하지 않는다. |
| `session.schedules` | `schedules:{id,schedule,recurring,prompt}[]; pendingWakeup?:boolean` | Stop 훅의 검증된 session_crons 또는 확인된 생성·삭제 영수증. ScheduleWakeup의 양수 실행 시각 성공 응답은 ID를 만들지 않고 pendingWakeup으로 표시하며 전체 Stop snapshot이 이를 대체한다. | main 내부 전용. 채널 pump가 수신·폐기 순서대로 activity snapshot을 갱신한다. 원시 이벤트를 renderer에 재전달하지 않는다. |
| `message.committed`       | `ids; text; attachmentViews?; requirements?: DiffRequirementAnchor[]; origin?: ReceivedMessageOrigin; messageId; createdAt` | 소비 확정된 pending 배치 또는 `input.received`를 user 메시지로 영속한 직후. 턴 프롬프트·이월 프렐류드 배치는 기존 병합 단위를 유지한다. 외부 수신은 `ids:[]`와 `origin`을 갖는다. | pending 제거 + 정식 user 버블 승격(`APPEND_COMMITTED_USER_MESSAGE`, 파일 첨부와 별도 `diff_requirements` 파트 포함). 수신 출처와 format은 text 파트의 origin에 보존한다. 라이브·로드 모두 자동 text만 기본 숨기고 같은 메시지의 사용자 본문·첨부는 보존한다. DEV의 자동 피드 표시 토글을 켜면 system-reminder를 포함한 모든 자동 입력을 사용자 버블로 표시하며 production은 계속 숨긴다. 버블 복사는 표시 본문, 전체 대화 복사는 원본 이력을 사용한다. 코멘트 스냅샷의 인용 첨부도 유지한다. |
| `message.submitted`       | `ids; submitted: boolean` | pending 버블의 **소유권 전이**(0151) — `true`=stdin 주입 완료(취소 불가), `false`=예약 롤백(닫힌 입력 스트림 등 → 다시 취소 가능). **transient·relay-only**(버스 미경유 = history/usage 미소비·미영속, `message.queued` 동렬) | `pendingSteer[].submitted` 토글 — `true` 면 취소 버튼을 감추고 `data-state="submitted-steer"` + '전달됨' 표기, `false` 면 취소 버튼 복귀 |
| `message.cancelled`       | `ids` | held pending 취소 확정 — 단건(hover) 또는 전량(중단 버튼, held 만). 턴을 연 입력이 시작 단계에서 보내지지 못하고 체인이 끝난 경우·준비 중 Stop·준비 실패·세션 폐기의 미확정 턴 시작 입력도 같은 id(`clientRequestId`)로 회신된다(0301). 확정된 id 로는 내지 않는다 | pending 제거 + 같은 id(`clientId`)의 미확정 사용자 말풍선 제거. 잔존해 있던 항목의 텍스트(말풍선 → pending 순, `\n\n` 결합)와 경로·인라인 첨부는 편집 가능한 composer draft로 복원 — hover 취소는 이미 낙관 제거돼 no-op |
| `session.compacted`       | `nativeMessageId?; trigger?: 'manual' \| 'auto'; preTokens?; postTokens?` | SDK `system/compact_boundary`(네이티브 압축 완료) 정규화(0064). `postTokens`(compact_metadata.post_tokens, SDK optional) = 압축 후 컨텍스트 실측 — 구분선 "pre → post 토큰" 표기 + compact 턴 telemetry 컨텍스트 근사의 1순위 참조(0065 r2, 부재 시 요약 크기=modelUsage 출력 합 폴백) | `compact_boundary` 파트로 커밋 → transcript 압축 경계 구분선(`CompactBoundaryMarker`). main persist 도 같은 파트를 영속해 재로드 복원 |
| `message.delta`           | `delta: { text }`                                                                                         | LLM 스트리밍 (SDK `text_delta`)                                                                | chat store `live.text += text` (0008 — reducer 미경유 transient)                                                                                                       |
| `message.completed`       | `nativeMessageId?; message: { text }; parentToolRunId?`                                                                     | LLM 턴 종료 (SDK `SDKAssistantMessage` text block)                                             | 현재 assistant 메시지에 `text` 파트 append, `live.text` 비움. `parentToolRunId` 가 있으면 서브에이전트 child 답변 — 메인 transcript/preview 제외, child transcript 에만 표시 |
| `message.reasoning`       | `nativeMessageId?; text; signature?; parentToolRunId?`                                                                                        | 확장사고 블록 (SDK `SDKAssistantMessage` thinking block)                                       | 부모 식별자를 보존하며 현재 assistant 메시지에 `reasoning` 파트 append (signature 는 opaque 보관) + `live.reasoning` 비움                                                                     |
| `message.reasoning.delta` | `delta: { text }`                                                                                         | 확장사고 라이브 (SDK `thinking_delta`)                                                         | chat store `live.reasoning += text` (transient, 미저장). `message.delta` 와 동형 — 런타임 미수신 시 발생 안 함                                                         |
| `tool.call.started`       | `nativeMessageId?; toolRunId; toolName; args; parentToolRunId?; editPreview?`                                                                               | LLM 도구 호출 (SDK `tool_use` block)                                                           | 현재 assistant 메시지에 `tool_call` 파트 append. `parentToolRunId` 가 있으면 부모 Task 의 child transcript 로 분기. **`editPreview`(0229)** 는 `Edit` 실행 **전** 미리보기 패치 `{ structuredPatch }` 로, 어댑터가 편집 전 파일을 workspace 가드(`guardToolAccess`) 안에서 1 MiB 이하일 때만 읽어 `diff.structuredPatch` 로 만든다 — SDK 는 실행 전 diff 를 주지 않으므로 진행 중(`수정 중`) 카드가 실제 줄번호를 그리는 유일한 입력이다. **라이브 전용이라 writer 가 영속하지 않는다**(`toolCallPartPayload`) — 완료 결과의 `structuredOutput` 이 정본이고 이미 영속된다 |
| `tool.call.retracted` | `toolRunIds:string[]` | SDK 공개 철회 신호 | main 내부 전용. coordinator가 열린 ID만 host retracted 결과로 정착하며 원 신호는 영속·중계하지 않는다. |
| `tool.call.completed`     | `nativeMessageId?; toolRunId; result; isError; durationMs?; parentToolRunId?; subagentMeta?; structuredOutput?; nonExecution?`                                                                 | 도구 실행 완료 (SDK `tool_result` block)                                                       | `tool_result` 파트 append (`toolRunId` 로 `tool_call` 과 페어링). `parentToolRunId` 가 있으면 child transcript 에만 표시. 부모 Task tool_result 면 `subagentMeta`(`{model?,durationMs?,toolUses?}`, claude-map 이 task_*/child model 누산)를 실어 영속 — 세션 재로드 후 카드/행 모델·소요시간 복원. **`structuredOutput`(0204·0228)** 은 SDK `tool_use_result` 기반으로 **TaskXXX·Agent·Bash·PowerShell·Skill·MCP 도구 결과**와 **`Edit` 결과**(`{ structuredPatch }` 투영 — `originalFile` 은 파일 전체라 싣지 않는다)에 실린다 — `result` 는 모델용 wire content 라 `TaskCreate` 의 `task.id` 같은 필드를 담지 않는다. writer 가 같은 규칙으로 `payload_json` 에 영속해 재로드 후에도 작업 목록을 접을 수 있다                                                                                                       |
| `subagent.task` | `toolUseId; phase; taskId?; status?; summary?; background?`와 선택 메타 | 기존 Agent transcript 카드용 투영. 실행 상태의 정본은 background journal과 taskId 기반 상태다. | terminal 신호가 있을 때에만 종료한다. 중단 요청이나 live snapshot 제외를 실패/중단으로 확정하지 않는다. |
| `worktree.preparing`      | `step: WorktreePrepareStep` (`sessionId` **없음**) | 격리 **신규 세션**의 준비 경계 5곳 — `repo`·`base`·`branch`·`worktree`(`WorktreeService.prepare` 내부 4) + `session`(`prepare-worktree.ts` 격리 분기 1) (0211 AR-01) | 세션 id 발급 **전**이라 `sessionId` 가 없다 — renderer 는 `message.queued` 와 같은 규칙으로 `pendingNewChatKey` 에 라우팅한다. 미영속 UI 신호다(버스 미경유 — history·usage 미소비). 준비가 끝나거나 거부되면 상태를 비운다(`BEGIN_TURN`·`session.updated`·`TURN_END_RESET` 세 지점, 0211 §10 EP-04). 비격리·resume 경로는 이 이벤트를 한 번도 내지 않는다(D-005) |
| `chat.activity`           | `sessionId; revision; foreground:'idle'\|'preparing'\|'streaming'; transport:'idle'\|'ready'\|'listening'; queuedCount; deliveryPendingCount; residualCount; backgroundTaskCount; sessionSchedules?: SessionSchedule[]; pendingSessionWakeup?:boolean; waitPhase?: ChatWaitPhase` | lease·pending queue·background tracker·채널 활동·세션 예약·하니스 대기 단계(`waitPhase`: `preparing\|history\|server\|project\|session\|mcp\|send\|model` 또는 `{kind:'retry', attempt}`)의 단일 활동 스냅샷. 의미가 달라질 때만 세션별 단조 `revision`으로 모든 살아 있는 renderer에 broadcast한다. `waitPhase`는 `foreground !== 'idle'` 구간에서만 유효하며 첫 모델 출력 또는 턴 종료 시 해제된다. `ready`는 채널이 유휴이고 미소비 backlog 없이 입력을 받을 수 있는 수신 상태다. 실제 자동 응답·배출·held 입력 전송 중은 `listening`이며, count는 고유 사용자 메시지 수다. | 낮거나 같은 revision은 무시한다. Renderer의 `listening`은 ready/listening 모두에 세션 점유를 유지하고 `activityTransport`로 답변 표면을 구별한다. ready에서는 스피너·대기 문구·중단 버튼 없이 일반 전송을 표시하되 main의 held→flush·commit 순서를 유지한다. 라이브 `inflight`는 renderer가 소유하고 세션 로드 시에는 snapshot으로 복원한다. `waitPhase`의 `preparing`·`history`는 `worktreePrepareStep`보다 뒤이며, 채널 단계는 `worktreePrepareStep`보다 먼저 상태 줄 문구를 정한다. `sessionSchedules` 부재는 미조회, 빈 배열은 예약 없음이다. pendingSessionWakeup은 목록 도착 전 확인된 깨우기 대기이며 임의 ID·개수를 만들지 않는다. `residualCount>0`이면 상태 Notice와 '세션 전체 중단' 탈출구를 제공한다. |
| `telemetry` | `usage?: ProviderReportedTelemetry` (model·input/output·캐시 토큰·costUsd·durationMs·numTurns·modelUsage·contextTokens·contextWindow) | 어댑터 턴 종료 또는 terminal 누락 폴백 | `inflight=false`, `lastTelemetry`와 누적 비용 갱신. 명시적 `contextTokens`(0 포함)는 도넛 분자의 우선값이고 없으면 input+cache 합산이다. OpenCode 분모는 선택 모델 `limit.context`, 없으면 200k다. Claude는 SDK 한도/모델 정책을 유지한다. 컨텍스트 필드가 없는 빈 telemetry는 도넛을 유지하고, 저장된 분자·분모는 재열기에도 복원한다. |
| `turn.retrying`           | `attempt; maxRetries; error: ClassifiedError` (`sessionId?`)                                              | 어댑터 catch 후 retryable error 를 재시도하기 직전                                              | `inflight` 유지, PendingAssistant 에 `재시도 N/M` 표시. 다음 이벤트/터미널 이벤트에서 표시 해제                                                                        |
| `error` | `error: ClassifiedError`, `sessionId?`, `messageKey?`, `failure?: TurnFailureReceipt` | 어댑터·호스트가 보고한 오류. 커밋된 입력의 응답 실패는 SQLite 저장 확인 뒤 영수증과 함께 전달한다. | 영수증이 있으면 해당 입력의 assistant 행에 표시한다. 같은 발생을 다시 받아도 뒤의 실행을 유지한다. 입력에 귀속되지 않은 오류는 일시 배너에 표시한다. |
| `turn.aborted`            | `reason: 'user_cancelled' \| 'interrupted'` (`sessionId?`)                                             | 사용자 중단의 main 권위 ack 또는 비사용자 중단의 coordinator 종료 신호             | 에러 없이 `inflight = false`, 보류 승인 카드 정리, 해당 `sessionId` 세션만 종료                                                                                         |
| `turn.ended`              | 없음 (`sessionId?`)                                        | 백엔드 **Stop hook** 이 턴 정상 종료를 알린 직후. terminal 이 아니다 — 턴을 닫는 것은 여전히 `telemetry` 다 (0211 ΔV6 D-115) | `turnEndTick` 을 1 올린다. 그 값이 git 변경 목록 조회의 **유일한 계기**이고 컴포저 git 행의 닫힘도 함께 푼다. 정상 라우팅한 세션은 app을 통해 비열람 완료 아이콘에도 전달한다. 페이로드가 없다 — hook 이 결과를 기다리면 그만큼 턴 종료가 늦어진다 |
| `permission.requested`    | `approvalId; origin; action: PermissionAction`                                                            | AskUserQuestion·ExitPlanMode·**위험 도구 게이트**(canUseTool)                                  | `action.kind` 로 분기 → `pendingAsks` / `pendingPlanReview` / `pendingToolApprovals`. 응답은 단일 `permissionRespond`(`{approvalId, resolution}`, approvalId=requestId) |
| `permission.resolved`     | `approvalId; resolution: ApprovalResolution`                                                              | 라우터 `requestApproval` 클로저가 broker 해소 직후 발행(mock/실경로 공통 — audit/telemetry 용) | no-op(카드는 respond 시 로컬 RESOLVE\_\* 로 닫힘)                                                                                                                      |

`PermissionAction` = `{kind:'ask_question', request} | {kind:'plan_review', request} | {kind:'tool_approval', toolName, input}`. `ApprovalResolution` = `{behavior:'allow', updatedInput?, updatedPermissions?} | {behavior:'deny', message?, interrupt?, planFeedback?}` (claude `PermissionResult` 와 동형 + 앱 레벨 세션 권한 `updatedPermissions:[{toolName, scope:'session'}]`). `deny.planFeedback` = `{comments:[{id,quote,start,end,body}], note?}` — 계획(plan_review) 패널 인라인 코멘트를 담아 보내면 어댑터가 구조화 태그(`ORCINUS_ORCA_PLAN_FEEDBACK`, `adapters/plan-feedback.ts`)로 직렬화해 ExitPlanMode deny message 로 전달한다(handoff 0047, 채널 수 불변·페이로드 확장).

**권한 응답 채널 단일화.** ask/plan/tool 세 종류의 승인 응답은 모두 단일 `permissionRespond`(`oo:permission:respond`, renderer→main invoke) 채널로 흐른다(구 `askRespond`/`planRespond` 2채널 통합). 페이로드 = `{approvalId, resolution: ApprovalResolution}`. main(`ApprovalBroker<ApprovalResolution>`, `features/approvals/broker.ts`)이 `approvalId` 로 보류 중인 `canUseTool` Promise 를 해소한다. 부수효과: ① `allow.updatedPermissions{scope:'session'}` → 해당 세션의 자동 허용 도구 집합 갱신(같은 세션 이후 턴 카드 미surface), ② `deny.interrupt` → 해당 턴 abort(plan reject). **위험 도구 게이트**: 어댑터의 `canUseTool` 이 화이트리스트(`adapters/common/risky-tools.ts` 의 `RISKY_TOOLS`·`isRiskyTool`)에 든 도구만 `tool_approval` 로 surface 하고, 안전 도구는 자동 통과한다.

**권한 모드 라이브 전환.** `permissionSetMode`(`oo:permission:setMode`, renderer→main invoke)는 `{sessionId, mode: NormalizedPermissionMode}`를 받고 종류 정책을 적용한 선택값을 반환·저장한다. 잘못된 요청·없는 세션·SDK 적용 실패는 `undefined`다. 같은 세션의 변경은 직렬화한다. live가 있으면 `spawnedPermissionModel ?? spawnedModel`로 정착해도 선택값이 같을 때만 `Query.setPermissionMode`에 그대로 적용한 뒤 저장한다. 다르면 live를 변경하지 않는다. 선택은 다음 턴 설정이며 다음 send에서 해소 모델의 권한 증거로 다시 검사한다. renderer는 대상·모델·요청 세대가 유효한 응답만 반영한다. 위험 모드의 기존 확인은 유지한다.

정규화 어휘는 SDK 호환을 유지한다. Composer의 Work 선택은 default·auto_classified·bypass이며 Code는 기존 메뉴를 사용한다. 자동 승인은 명시된 Claude 버전 >4.5에만 허용하고 지원하지 않으면 Work=default, Code=accept_edits로 정착한다. 계획 승인 목표는 Work=default, Code=accept_edits이며 Main이 계산한 목표를 TurnRequest와 후속 실행에 전달한다. 실제 send에서 보정한 권한은 `session.updated.patch.permissionMode`로 전달한다. 이 필드도 누락이면 무변경이다.

`nativeMessageId?: string`은 공급자가 실제로 제공한 원본 메시지 ID다. Main이 Orcinus orca 보관 행과 native snapshot의 부가 기록을 정확히 연결하는 데 사용한다. ID가 없는 과거 기록에 본문·시각으로 추정한 ID를 붙이지 않으며 Renderer의 표시·순서 키를 대체하지 않는다.

`tool.call.completed.nonExecution?: NonExecution`은 SDK 비실행 사유(`source:sdk`, kind, 선택적 userFeedback) 또는 host 정착 사유(`source:host`, no_result/retracted)를 운반한다. writer는 tool_result payload에 보존하고 renderer는 라이브·재로드에서 같은 분류를 사용한다. 메타데이터 부재는 기존 결과 해석으로, 미지 SDK 사유는 미실행으로 처리한다. 타입과 분류 정본은 `app/src/shared/tool-outcome.ts`다.

`tool.call.completed.artifact?: ArtifactRef`는 HistoryWriter가 실제 publisher 원래 호출과 영수증 소유권을 검증한 뒤 보강한다. renderer는 해당 toolRunId를 가진 메시지에만 artifact part를 합류하고 마지막 assistant 메시지로 추정하지 않는다. DB에는 같은 artifact part가 저장되므로 세션 재조회도 동일하다.

## 4. 에러 분류 (ErrorCategory)

`oo:chat:event` 의 `error` 이벤트는 `ClassifiedError` = `{ category; message; retryable; provider?; cause? }` 를 싣는다 (`app/src/shared/ipc.ts` `ErrorCategory` — provider-runtime.md §6 정본). 구 `ErrorCode`(`sdk.*`/`cli.*`) 모델은 표준화 리팩토링(PR #47)에서 폐기됐다. **코어 중립(0016): `provider` 는 optional(표시용)** — 어댑터 컨텍스트가 있을 때만 분류기가 채우고, 세션-이전 오케스트레이션 에러(스키마 검증 실패·활성 백엔드 없음)는 provider 부재로 발행한다.

| category                    | 의미                                                                      | 발생 위치               | retryable 기본 |
| --------------------------- | ------------------------------------------------------------------------- | ----------------------- | -------------- |
| `provider_connection_error` | 백엔드 바이너리 부재 · 서버 다운 · 활성 백엔드 없음 · 같은 세션 중복 send | 어댑터 부팅 · chat send | true           |
| `auth_error`                | API key 무효/만료 (재로그인 모달 분기 — AuthExpiredModal)                 | claude 어댑터           | false          |
| `permission_denied`         | 사용자 deny / policy deny                                                 | 권한 게이트             | false          |
| `tool_execution_error`      | shell exit≠0 · 파일 read 실패                                             | 도구 실행               | false          |
| `stream_error`              | SSE 끊김 · iterator 오류                                                  | 어댑터 스트림           | true           |
| `capability_unsupported`    | 백엔드 미지원 기능 호출                                                   | capability 가드         | false          |
| `schema_validation_error`   | structured output / IPC payload 검증 실패                                 | chat send 서두 등       | false          |
| `user_cancelled`            | abort/interrupt — 정상 종료 (emit 안 함, 분류만)                          | —                       | false          |

## 5. 타입 정의 위치

| 파일                         | 역할                                               | import 가능한 곳                                  |
| ---------------------------- | -------------------------------------------------- | ------------------------------------------------- |
| `app/src/shared/ipc.ts`      | 순수 TS 타입 + `CHANNELS` 상수. **zod 의존 없음.** | main / preload / renderer 모두                    |
| `app/src/shared/protocol.ts` | zod 런타임 스키마 (`SendChatMessageSchema` 등)     | **main 전용** (renderer/preload 에서 import 금지) |

**충돌 시 코드 우선** — 이 문서는 사람과 AI agent 를 위한 요약이며, 타입과 어긋날 경우 코드가 진실의 기준.

## 6. 변경 절차

채널을 추가·변경할 때 다음 순서를 따른다:

1. `app/src/shared/ipc.ts` — 채널 상수 + 타입 정의 추가/변경. **`app/src/shared/channel-owner.ts` 에 처리 프로세스(`shell`·`agent`·`data`)를 함께 적는다** — 빠지면 typecheck 가 실패하고, 표와 실제 등록이 어긋나면 `app/channel-registration.test.ts` 가 실패한다. `NormalizedEvent`/`AppMessagePart` 필드 변경도 이 단계에 포함
2. `app/src/shared/protocol.ts` — zod 스키마 추가 (요청 검증 필요 시)
3. `app/src/main/app/handlers/<domain>.ts`(또는 chat 계열이면 `app/chat-turn/`) — `handle(channel, schema, invalid, fn)` 또는 `handlePlain` 으로 등록(실패 정책 명시). 새 도메인이면 파일 신설 후 그 채널을 맡는 호스트 조립(`app/{data-host,agent-host}/bootstrap.ts`)의 `register()` 에서 호출
4. `app/src/renderer/src/shared/api/transport/oo.ts` — `window.oo.<domain>.<action>` 노출 추가(전송은 채널 소유 표가 고른다 — preload 다리는 바꾸지 않는다, 0324 D-058)
5. Renderer 사용처 (`app/src/renderer/src/shared/api/ipc.ts`, feature provider/hook 또는 컴포넌트)
6. **이 문서 §2 의 표 갱신** (도메인 추가 시 §2.x 신설 + §2 머리 도메인 목록 갱신). 채널 수는 산문에 쓰지 않는다 — `node app/scripts/check-doc-inventory.mjs` 로 [생성물](./generated/inventory.md)을 재생성한다
7. 영향 받는 `arch/frontend`·`arch/backend` 문서 갱신
8. PR 설명에 IPC 변경 사항 명시

## 7. 보안 / 제약

- preload 다리(`window.ooBridge`)는 셸 채널만 연다 — 호스트 채널과 표에 없는 이름은 던진다. `ipcRenderer` 직접 노출 금지. `window.oo` 는 renderer 전송층이 명시된 채널만으로 만든다.
- Renderer 에서 채널 이름 문자열 하드코딩 금지 — `window.oo.*` 만 사용.
- 모든 invoke 핸들러는 `infra/ipc/handle.ts` 의 검증·실패 정책(`'reject'` | `{ fallback }`, §1)을 거친다. 턴 오류는 `ClassifiedError`(§4)로 `error` 이벤트에 싣는다.
- 민감 정보 (자격증명·파일 전체 경로 등) 는 로그에 마스킹.

### 하네스별 구성과 기록

- `Backend`는 `claude | opencode`다. `chat:send`의 optional backend는 기존 세션에서 생략하면 저장값을 쓰며, 저장값·provider key·lease와 불일치하면 실행 전에 오류를 반환한다. OpenCode의 Work 요청은 거부한다.
- `agent:list`는 하네스별 `AgentEnvironment`를 반환한다. OpenCode 모델에는 엔진 문서에 명시된 native `provider/model`, `variants`, provider ID와 기본 build/plan 및 문서의 visible primary `agents` 목록이 포함된다. 목록 조회는 OpenCode 서버를 시작하거나 전역 카탈로그를 가져오지 않는다. 설정 해석 실패는 해당 entry의 `catalogError`로 보고한다.
- 실행 중 OpenCode의 `session:native-resources` 응답은 선택적 `composer: NativeComposerCatalog`를 포함한다. SDK에서 해석한 visible primary/all 에이전트 이름·설명·기본 모델/variant와 모델별 variant 이름만 전달한다. Composer는 같은 generation의 성공 목록을 사용하며 빈 목록은 제거, 조회 실패는 기존 관측 보존으로 구분한다. prompt·공급자 옵션·인증값은 이 DTO에 포함하지 않는다.
- 엔진 add/read/update/delete의 engine과 canonical key는 하네스 범위를 갖는다. native JSON은 다른 하네스 설정으로 변환하지 않는다.
- `settings.harnesses[backend]`는 `instructions`와 optional `executablePath`를 저장한다. Claude는 `outputStyle`(기본 `Concise`), OpenCode는 `autoApprovePermissions`(기본 true, 저장된 명시 값 유지)를 추가로 저장한다. patch는 같은 하네스의 형제 필드와 다른 하네스의 설정을 보존하고, 생략한 필드에 기본값을 주입하지 않는다. 실행 파일 경로는 OpenCode 서버 설정에만 사용한다. `lastBackend`는 새 대화의 기본값이며 기존 대화의 실행 선택을 바꾸지 않는다.
- `tool.call.started`와 저장 `tool_call`의 optional `providerTool: {name, input}`은 원본 이름·입력이다. 공통 `toolName`·`args`와 함께 보존하고 구형 이력에 합성하지 않는다. `session.updated.patch.backend`는 최초 세션 확정에 사용한다.

- OpenCode의 소유 child 텍스트·도구는 기존 normalized part의 parentToolRunId로 기록한다. 셸·task 진행 관측은 기존 background.call의 progress/returned와 result·status·model·meta.truncated를 사용하며 실행 제어 능력을 뜻하지 않는다. 소유 채널에서 부모 응답 idle 뒤에도 실행 중 child와 서버 자동 후속 응답을 수신한다. background launch와 소유 완료 입력은 기존 canonical task 이벤트로 전달하며 수신하지 않은 과거 child 기록은 합성하지 않는다.
