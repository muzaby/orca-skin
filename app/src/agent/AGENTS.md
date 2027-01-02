# `src/agent/` — 에이전트 호스트 가이드 (코딩 에이전트용)

Electron **에이전트 호스트(`agent-host` utilityProcess)** 전용 코드가 사는 곳이다. 하네스 어댑터 실행(Claude SDK · OpenCode v1 서버/SDK), 턴 오케스트레이션, 승인 중재, 세션 런타임 관리, Git worktree, 대화 연속성(fork/handoff) 순수 로직을 소유한다.

> 공통 레이어 DAG · feature 수직 슬라이스 · Chromium 네트워크 규칙은 [`../AGENTS.md`](../AGENTS.md), 프로세스 경계와 배치 규칙 정본은 [`../../../docs/arch/execution-model.md`](../../../docs/arch/execution-model.md).

## 진입점과 구역 규칙

- **진입점**: `src/agent/app/agent-host/entry.ts` (조립 `src/agent/app/agent-host/bootstrap.ts`).
- **경계 강제**: `app/scripts/check-ui-thread.mjs` 가 구역 규칙 `(e)` 와 배치 규칙 `(m)` 을 강제한다.
- **Z3 (DB 금지)**: `infra/db/` 아래 파일 값 import 금지 — 단, 범용 파일 DB 헬퍼 `src/node/infra/db/file-database.ts` 는 예외.
- **Z4 (데이터 호스트 조립 금지)**: `app/data-host/` 아래 파일 값 import 금지.
- **Z5 (설정·비밀 파일 모듈 금지)**: `infra/settings-store.ts` · `infra/config/secret-store.ts` · `infra/vault.ts` 값 import 금지.
- **금지 패키지**: `better-sqlite3`(`infra/db/file-database.ts` 외 금지) · `electron-store`.
- **데이터 접근**: 실행 쪽 코드는 DB·설정 파일·비밀 저장소를 직접 열지 않는다. 턴 저장 입력은 `TurnPersistence`(`src/agent/app/chat-turn/deps.ts`)로, 조회·쓰기는 `ctx.data`(`DataPort`)로, 설정은 사본(`ctx.settings`)으로 간다.
- **시험 경계**: 이 주체의 시험은 `src/agent` + `src/node` + `src/shared` 만 참조한다 — 데이터 호스트와의 계약은 `src/node/shared/contract-*.testfixture.ts` 표본으로 맞춘다(규칙 (n), [실행 모델](../../../docs/arch/execution-model.md)).

## 미도달 등록 (`staged`)

- 여러 handoff에 나누어 넣는 교체 어댑터는 전환 전까지 진입점에서 닿지 않는다. 그런 파일은 `app/scripts/ui-thread-rules.mjs` 의 `ALLOWED.m.unreached` 에 `kind: 'staged'` 로 등록하고, `reason` 에 등록을 지울 handoff를 적는다.
- 진입점에 이은 뒤에도 등록이 남아 있으면 `(m)` 가드가 실패한다.

## `app/chat-turn/` 분해

`chat:send` 한 요청이 지나는 길(검증·lease·continuity·turn 조립·respawn·큐 적재·승인 배선·요청 조립·턴-후 루프·정리 2단)은 `src/agent/app/chat-turn/` 아래 단계별 모듈로 나뉘어 있다:

| 모듈 | 성격 | 책임 |
|---|---|---|
| `index.ts` | 배럴·배선 | `registerChatHandlers` — IPC 등록 + 턴-공통 헬퍼(버스 방출·태스크 정착). `'./chat-turn'` import 가 그대로 해석된다 |
| `send.ts` | 순서 | `handleChatSend` — 단계 시퀀스 + renderer 발신 + 정리 |
| `admission.ts` | **순수** | 진입 게이트·lease 키 파생·continuity 검증·busy 예약 판정 |
| `turn-context.ts` | **순수** | `TurnContext` 조립·cwd 해석·연속 턴 계승 |
| `continuation.ts` | **순수** | listen/flush 연속 턴 `TurnRequest` 조립 |
| `resolve-turn.ts` | I/O | continuity 검증 + Harness·ModelProvider·Model·env·세션 메타·텍스트 해석. 실행 구성은 한 번 resolve |
| `runtime-entry.ts` | I/O | 런타임 확보·체인 활성화·respawn 판정 |
| `respawn-inputs.ts` | 조립 | 최초 턴과 자동 연속 턴이 공유하는 respawn 입력 한 벌 |
| `enqueue.ts` | 상태 | 신규·busy·프렐류드 배치 적재 + queued/submitted 이벤트 구성 |
| `turn-request.ts` | 조립 | 게이트 콜백 + 중단 영수증 화해 |
| `approval.ts` | 배선 | `requestApproval` 클로저 |
| `post-turn.ts` | 실행 | `coordinator.run` + 자동 연속 턴 루프(listen/flush/break) |
| `deps.ts` | 타입 | 채팅 조립 루트와 단계별 실제 의존 계약 |

**작업 규칙 3가지**:

1. **판정과 발신을 섞지 마라.** `admission.ts` · `turn-context.ts` · `continuation.ts` 는 부작용이 없어야 IPC 없이 단위 테스트할 수 있다.
2. **`activeTurn` · `initialBatches` 는 게터로 넘긴다.** 자동 연속 턴과 finally 정리가 함께 보는 가변 상태다 — 값으로 캡처하면 연속 턴에서 콜백이 옛 턴을 본다.
3. **첨부 정규화는 busy 판정보다 앞** — 판정↔적재 사이에 `await` 를 넣지 마라.

## 세션 이벤트 출구 (세션 발행기)

에이전트 호스트가 세션 이벤트를 내는 출구는 **세션 발행기 하나**다(`publish({ route, … })`, 구현 `src/agent/features/sessions/session-publisher.ts`, 계약 `src/agent/contracts/session-publisher.ts`). 경로마다 단계가 정해져 있고, **단계 순서의 SSOT는 조립 `src/agent/app/agent-host/bootstrap.ts` 한 곳**이 소유한다. 결정 근거는 [ADR-016](../../../docs/decisions/016-session-publisher.md).

```text
에이전트 호스트:  저장 송신(critical) → title(제목) → relay(renderer 중계)
데이터 호스트:    usage(집계) → history(영속)        # 저장 스트림 수신기(src/data/app/data-host/persistence-receiver.ts)
```

- `turn` 경로의 저장 송신은 **critical**(throw = 턴 실패 전파), 제목 · 중계 · 직접 전송 · 방송은 **격리**(예외는 `session.publisher.stage-failed` 로 보고하고 계속). **화면 중계는 저장 응답을 기다리지 않는다** — 저장 실패는 데이터 호스트가 알리고 송신기가 그 턴을 오류로 끝낸다.
- 같은 세션의 산출물 확인 대기 줄이 뒤 중계를 지킨다(세션 키 `turn.dbSessionId`, 없으면 그 턴). `rebind` 는 옛 줄도 푼다.
- 순서 근거: 데이터 호스트에서 usage 가 history 의 `currentAssistantMessageId` reset *전* 에 그 id 를 읽고, 에이전트 호스트에서 title 이 relay 전에 트리거돼야 한다. 회귀 테스트는 `src/agent/features/chat/turn-coordinator.test.ts` · `scripts/policy/host-assemblies-order.test.ts` · `src/data/app/data-host/persistence-receiver.test.ts`.
- 재시도 알림(`session.notice`) · 사용자 메시지 확정(`prompt.accepted`) · 사용자 메시지가 없는 실패(`session.state`)는 coordinator 가 `route: 'relay'` 로 보낸다(세션 순서를 따르고 저장하지 않는 이벤트). `prompt.accepted` 는 산출물 확인 대기 중에도 앞뒤 메시지 순서를 지킨다. 사용자 행은 `commitUserMessage` 에서만 기록한다.
