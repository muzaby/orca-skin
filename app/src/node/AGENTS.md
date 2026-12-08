# `src/node/` — Node 쪽 공용 가이드 (코딩 에이전트용)

Electron 셸(`src/main/`) · 에이전트 호스트(`src/agent/`) · 데이터 호스트(`src/data/`) 중 **둘 이상의 실행 주체가 함께 쓰는 Node 쪽 코드**가 사는 곳이다. 창(renderer)과도 나누는 순수 타입·상수·zod 스키마는 `src/shared/` 에 둔다.

> 공통 레이어 DAG · feature 수직 슬라이스 · Chromium 네트워크 규칙은 [`../AGENTS.md`](../AGENTS.md), 프로세스 경계와 배치 규칙 정본은 [`../../../docs/arch/execution-model.md`](../../../docs/arch/execution-model.md).

## 배치와 위치 구역 · T1

- **둘 이상 공유 원칙**: 진입점 도달 기준(P1~P5)으로 **두 개 이상의 node 실행 주체**가 참조하는 파일만 `src/node/` 에 둔다. 한 주체만 참조하면 그 주체 디렉토리(`main` · `agent` · `data`)로 옮겨야 한다 — `app/scripts/check-ui-thread.mjs` 의 `(m)` 규칙이 강제한다.
- **위치 구역**: `src/node/` 에 있는 파일은 자기를 값으로 import 하는 모든 호스트의 구역 제약을 함께 만족해야 한다. 예를 들어 데이터 호스트도 쓰는 `src/node/` 파일이 `child_process` 를 import 하면 `(e)` 위반이 난다.
- **T1 (`shellUsable`)**: `src/node/app/` 아래 파일은 기본적으로 셸 구역(`main`)에 들지 않는다. 셸이 값으로 import 하는 공용 `app/` 파일만 `app/scripts/ui-thread-rules.mjs` 의 `ALLOWED.e.shellUsable` 에 등록한다.

## 공용 호스트 인프라와 `tooling` 등록

- **호스트 공용 런타임**: 두 호스트 공통 부팅·포트·프로토콜(`src/node/app/host-process.ts` · `src/node/app/boot-report.ts` · `src/node/app/host-port-server.ts`), 중앙 로깅(`src/node/infra/log/`), IPC 프리미티브(`src/node/infra/ipc/`), Chromium 원격 전송(`src/node/infra/net/`), 범용 파일 DB(`src/node/infra/db/file-database.ts`), 공용 계약(`src/node/contracts/`), Node 전용 스키마(`src/node/shared/protocol.ts`).
- **미도달 등록 (`tooling`)**: 앱 진입점에서는 부르지 않지만 개발·시드·테스트 도구가 쓰는 Node 파일(예: `src/node/infra/source-scan.ts` 등)은 `app/scripts/ui-thread-rules.mjs` 의 `ALLOWED.m.unreached` 에 `kind: 'tooling'` 으로 등록한다. 등록 없이 미도달 파일을 두면 `(m)` 가드가 실패한다.
