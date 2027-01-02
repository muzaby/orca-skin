# `src/data/` — 데이터 호스트 가이드 (코딩 에이전트용)

Electron **데이터 호스트(`data-host` utilityProcess)** 전용 코드가 사는 곳이다. SQLite DB·마이그레이션, 설정·비밀 저장소, 인증·게이트, 플러그인, 대화 이력 영속, 사용량 집계, 내부 스케줄러, 사용자 예약 작업을 소유한다.

> 공통 레이어 DAG · feature 수직 슬라이스 · Chromium 네트워크 규칙은 [`../AGENTS.md`](../AGENTS.md), 프로세스 경계와 배치 규칙 정본은 [`../../../docs/arch/execution-model.md`](../../../docs/arch/execution-model.md).

## 진입점과 구역 규칙

- **진입점**: `src/data/app/data-host/entry.ts` (조립 `src/data/app/data-host/bootstrap.ts`).
- **경계 강제**: `app/scripts/check-ui-thread.mjs` 가 구역 규칙 `(e)` 와 배치 규칙 `(m)` 을 강제한다.
- **Z6 (에이전트 호스트 조립 금지)**: `app/agent-host/` 아래 파일 값 import 금지.
- **Z7 (어댑터·서버 구현 금지)**: `adapters/claude/adapter.ts` · `adapters/claude/mock.ts` · `adapters/opencode/index.ts` · `adapters/opencode/v1/index.ts` · `adapters/opencode/v1/adapter.ts` · `adapters/opencode/v1/server.ts` 값 import 금지(`adapters/common/` 은 허용).
- **Z8 (셸 명령 실행기 금지)**: `infra/shell/shell-runner.ts` 값 import 금지(예약 작업 셸 실행은 에이전트 호스트 교차 요청으로 위임).
- **금지 패키지**: `child_process` · `node:child_process` · `@anthropic-ai/claude-agent-sdk` · `@opencode-ai/sdk` · `@opencode/client`.

## 미도달 등록 (`fork-extension`)

- 폐쇄망 포크가 `src/data/app/deployment/plugins.ts` 등에서 배선하는 확장 모듈은 기본 앱 진입점에서 닿지 않으므로 `app/scripts/ui-thread-rules.mjs` 의 `ALLOWED.m.unreached` 에 `kind: 'fork-extension'` 으로 등록돼 있다.
- 포크나 새 플러그인이 기본 진입점에서 닿지 않는 데이터 호스트 파일을 추가하면 같은 표에 등록해야 `(m)` 가드를 통과한다. 확장 절차 정본은 [`../../../docs/guides/closed-network-extensions.md`](../../../docs/guides/closed-network-extensions.md).

## 마이그레이션 (`append-only` · `movedFrom`)

- SQLite 마이그레이션 쌍은 `src/data/infra/db/migrations/`(`src/data/infra/db/migrate.ts`) 와 `src/data/features/plugins/mail/migrations/`(`src/data/features/plugins/mail/store/migrate.ts`) 두 곳이다.
- **머지된 마이그레이션 파일은 절대 수정·삭제하지 않는다** — `app/scripts/check-migrations-appendonly.mjs` 가 CI·릴리스 게이트에서 강제한다. `movedFrom` 은 옛 자리(`src/main/…`)에서 새 자리(`src/data/…`)로의 같은 이름 정확 이동(R100)만 허용한다.

## 스케줄러와 사용자 예약 작업

- **주기 실행 경로**: `src/data/features/scheduler/`(croner) 는 job action 을 직접 구현하지 않는다 — 데이터 호스트 조립(`src/data/app/data-host/bootstrap.ts`)이 action(현재 사용량 recompute→broadcast)을 주입해 교차 feature 를 회피한다. `shutdown()` 은 `closeDb` 앞에 `Scheduler.stopAll()`.
- **사용자 예약 작업**: `src/data/features/scheduled-tasks/` 는 `features/scheduler` 를 쓰지 않고 작업마다 `src/data/infra/cron.ts` 의 `startCron` 타이머를 갖는다(내부 잡의 `schedule_runs` · 겹침 가드와 섞이지 않게). 셸 명령 실행은 에이전트 호스트 교차 요청으로, renderer push 는 조립(`src/data/app/scheduled-tasks.ts`)이 넘기며, 프롬프트 실행은 호스트가 턴을 열지 않고 renderer 에 새 대화 전송을 맡긴다(`src/data/features/scheduled-tasks/prompt-relay.ts`). `shutdown()` 은 `Scheduler.stopAll()` 앞에 예약 작업 `dispose()`.
