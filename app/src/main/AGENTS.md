# `src/main/` — Electron 셸 가이드 (코딩 에이전트용)

Electron **셸(main) 프로세스** 전용 코드가 사는 곳이다. 창 생성·수명 관리, 두 utilityProcess 호스트(`agent-host` · `data-host`) 감독, 셸 서비스(`safeStorage` · Electron `net` · OS 대화상자 · 로그인 창), 자동 업데이트, 중앙 로그 수신을 소유한다.

> 공통 레이어 DAG · feature 수직 슬라이스 · Chromium 네트워크 규칙은 [`../AGENTS.md`](../AGENTS.md), 프로세스 경계와 배치 규칙 정본은 [`../../../docs/arch/execution-model.md`](../../../docs/arch/execution-model.md).

## 진입점과 구역 규칙

- **진입점**: `src/main/index.ts` (조립 `src/main/app/shell/` · 자동 업데이트 `src/main/app/updater.ts`).
- **경계 강제**: `app/scripts/check-ui-thread.mjs`(규칙 표 `app/scripts/ui-thread-rules.mjs`)가 `(e)` 구역 규칙과 `(m)` 배치 규칙, 그리고 UI 스레드 동기 I/O 금지 규칙을 강제한다.
- **Z1 (셸 금지 디렉토리)**: `src/main/` 파일은 어느 주체 자리에 있든 `features/` · `adapters/` · `infra/db/` 아래 파일을 **값으로 import 할 수 없다**(동적 `import()` 포함). 타입 전용(`import type`)은 허용한다.
- **Z2 (셸 금지 패키지)**: `better-sqlite3` 를 import 할 수 없다.
- **시험 경계**: 셸 시험은 `src/main` + `src/node` + `src/shared` 만 참조한다 — 두 호스트와 맞는 계약은 `src/node/shared/contract-*.testfixture.ts` 표본으로 둔다(규칙 (n), [실행 모델](../../../docs/arch/execution-model.md)).
- **UI 스레드 원칙**: 무거운 작업·DB·어댑터 실행은 두 호스트로 넘기고, 셸은 호스트 감독(`src/main/app/shell/host-supervisor.ts`)과 창 포트 연결(`src/main/app/shell/electron-hosts.ts`)에 집중한다.

## `shellUsable` 와 T1 (공용 `app/` 규칙)

- `src/node/app/` 의 공용 파일은 기본적으로 셸 구역에 들어가지 않는다.
- 셸이 실제로 부르는 `src/node/app/` 파일은 `app/scripts/ui-thread-rules.mjs` 의 `ALLOWED.e.shellUsable` 에 등록해야 하며, 등록된 파일만 셸 구역(`main`)을 함께 갖는다(T1). 등록하지 않은 `src/node/app/` 파일을 셸에서 값으로 import 하면 `(e)` 위반이 난다.
- `BrowserWindow` 생성 시 보안 베이스라인(`contextIsolation: true` · `nodeIntegration: false` · `sandbox: true` · `devTools: import.meta.env.DEV`)을 명시한다 — `scripts/policy/browser-window-devtools.test.ts` 가 네 주체 루트 전체를 검사한다.
