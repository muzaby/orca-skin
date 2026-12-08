# ADR-013 — 실행 주체별로 `app/src/{main,agent,data,node}/` 를 나눈다

> [ADR-002](002-feature-slice-boundaries.md) 의 **최상위 디렉토리 불변식**(`src/main` 단일 루트)만 대체한다. 레이어 하향 DAG · feature 수직 슬라이스 교차 금지 · 구체 엔진명 격리 규칙은 그대로 유지한다.
> [ADR-012](012-execution-contexts.md) 가 정한 실행 주체 셋(셸 · 에이전트 호스트 · 데이터 호스트)을 디렉토리 구조로 드러내는 결정이다.

## 문제

[ADR-012](012-execution-contexts.md) 이후 앱의 Node 쪽 코드는 Electron 셸(`main`), 에이전트 호스트(`agent-host`), 데이터 호스트(`data-host`) 세 프로세스로 나뉘어 실행된다. 그런데 코드 배치는 여전히 `app/src/main/` 한 디렉토리에 섞여 있었다.

그 결과:

- 파일 경로만 보고는 그 코드가 어느 프로세스에서 도는지 알 수 없어, 파일을 열어 보거나 `check-ui-thread` import 그래프를 따라가야 했다.
- 세 주체가 뒤섞인 한 디렉토리에서 에이전트나 사람이 잘못된 주체의 모듈을 import 하거나, 진입점에서 닿지 않는 파일이 경계 검사 밖에 방치되기 쉬웠다.
- `app/src/shared/` 에도 창(renderer)과 나누지 않는 단일 주체 전용 파일이 섞여 있었다.

## 검토한 선택지

| 안 | 내용 | 판단 |
|---|---|---|
| A. 실행 주체 최상위 디렉토리 분리 + `node/` 공용 | `app/src/{main,agent,data,node}/` 로 나누고 각 루트 안에 ADR-002 레이어(`app`·`features`·`contracts`·`adapters`·`infra`·`shared`)를 둔다 | **채택** — 경로 자체가 실행 주체를 말하고, 단일 주체 격리와 레이어 DAG 를 함께 강제할 수 있다 |
| B. `app/src/main/` 단일 루트 유지 + 주석/규칙 보강 | 디렉토리는 그대로 두고 import 그래프 가드만 유지한다 | 기각 — 경로가 여전히 실행 주체를 숨기며, 미도달 파일 배치와 파일 단위 구역 판정이 불명확하다 |

## 선택

`app/src/` 아래 Node 쪽 코드를 네 실행 주체 루트로 나눈다:

- `app/src/main/` — Electron 셸 전용(진입점 `src/main/index.ts`).
- `app/src/agent/` — 에이전트 호스트 전용(진입점 `src/agent/app/agent-host/entry.ts`).
- `app/src/data/` — 데이터 호스트 전용(진입점 `src/data/app/data-host/entry.ts`).
- `app/src/node/` — 위 셋 중 둘 이상이 함께 쓰는 Node 공용 코드(및 `tooling` 등록 파일).
- `app/src/shared/` — 창(renderer/preload)과 Node 쪽이 함께 쓰는 순수 타입·상수·zod 만 남긴다.

각 주체 루트 내부에는 [ADR-002](002-feature-slice-boundaries.md) 의 레이어(`app` · `features/<slice>` · `contracts` · `adapters` · `infra` · `shared`)를 그대로 둔다. 경계 가드(`app/scripts/check-ui-thread.mjs`)는 진입점 값 도달 그래프 기반 `(e2)/(e3)` 를 **import 한 줄의 구역 규칙 `(e)`** 와 **도달 결합 기반 배치 일치 규칙 `(m)`** 으로 일반화한다.

## 포기한 것

- **단일 `src/main/` 기준의 짧은 상대 경로.** 두 주체가 공유하는 모듈은 `src/node/` 로 올라가고, 주체 간 타입 참조나 테스트는 `../../<주체>/` 상대 경로를 쓴다.
- **미도달 파일의 암묵적 허용.** 기본 진입점에서 닿지 않는 파일(폐쇄망 포크 확장 · 개발 도구)은 `ui-thread-rules.mjs` 의 `ALLOWED.m.unreached` 에 종류(`fork-extension` · `tooling`)와 사유를 명시 등록해야 한다.

## 생긴 invariant

- **최상위 디렉토리 불변식(ADR-002 대체)**: Node 쪽 최상위 루트는 `app/src/{main,agent,data,node}/` 넷뿐이며, 각 루트 최상위는 `{app, contracts, adapters, features, infra, shared}`(+ `src/main/index.ts` · `src/node/env.d.ts`)만 둔다(`app/eslint.config.mjs`).
- **배치 일치 `(m)`**: 프로덕션 파일은 다섯 진입점 도달 결합이 판정한 실행 주체 디렉토리에 있어야 한다. 미도달 파일은 `ALLOWED.m.unreached` 에 등록된 것만 허용한다(`app/scripts/check-ui-thread.mjs`).
- **구역 경계 `(e)`**: 값 import 한 줄마다 import 하는 파일의 구역이 대상 파일의 허용 구역(위치 구역 − 금지 칸 Z1~Z8) 안에 들어야 하며, 판정 불가 지정자는 fail-closed 로 막는다.
- **레이어·하네스 경계 불변**: ADR-002 의 하향 DAG · 교차 feature 금지 · 순환 금지 · 하네스 소유 경계(`app/scripts/harness-boundary.mjs`)는 네 주체 루트를 가로질러 동일하게 적용한다.

## 관련

- 대체 대상: [ADR-002](002-feature-slice-boundaries.md) (최상위 불변식만)
- 실행 주체 정의: [ADR-012](012-execution-contexts.md) · [`../arch/execution-model.md`](../arch/execution-model.md)
- 작업 규칙 정본: [`../../app/src/AGENTS.md`](../../app/src/AGENTS.md) · `app/src/{main,agent,data,node}/AGENTS.md`
