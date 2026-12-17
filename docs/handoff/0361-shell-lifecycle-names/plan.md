# Plan — 0361-shell-lifecycle-names

> 절차 정본은 [`handoff-plan/SKILL.md`](../../../.agents/skills/handoff-plan/SKILL.md), 협업/상태 머신은 [`docs/handoff/AGENTS.md`](../AGENTS.md). H5 시리즈 결정과 단계 표는 [시리즈 design](../0359-session-events-storage/design.md)이 갖고, 이 plan 은 그 3단계 셸 이름이다. 앞 결정은 [ADR-015](../../decisions/015-acp-v2-session-protocol.md) · [재설계 문서](../0345-acp-session-contracts/acp-v2-redesign.md) §10 이 갖는다.

## 메타

| 항목 | 값 |
|---|---|
| slug | `0361-shell-lifecycle-names` |
| 작성자 | Claude Code |
| 일자 | 2026-12-17 |
| 매핑 | H5 3단계 셸 이름(시리즈 design §1) — 이름만 바꾸는 비기능 변경이라 Claude 가 구현한다 |
| 상태 | **READY** — 보호 시험 4 · 시제품([`prototype.patch`](prototype.patch)) · `gate.json` |
| V mode | `Baseline V` |
| 기준 커밋 | `57d39f896`(0360 verify 1 PASS) |
| gate | `gate.json` · 보호 시험 `tests/` · 시간 예산 600초(사용자 PC) |

# Part I — Product & UX Contract

## 1. Context / 목표

- 해결하려는 문제: 에이전트 호스트 → 셸 수명 이벤트가 옛 턴 어휘(`turn.started` · `turn.ended` · `session.ended`)다. 세션 이벤트로 옮긴 1·2단계 뒤에도 셸만 옛 이름이 남았다.
- 완료 후 달라지는 것: 셸 수명 이벤트가 `session.busy` · `session.idle` · `approval.pending` · `session.deleted` · `harness.exited` 다섯이다. 셸이 아는 상태(업데이트 재시작 게이트 · 트레이 종료 판정)와 lease 의미는 그대로다.
- 성공 한 문장: 같은 lease 변화·진입점 호출에서 셸 상태 전이가 기준 트리와 같고, 셸·호스트 스키마는 새 이름만 받는다.

## 2. 사용자 의도 / 요구 출처

| 구분 | 내용 | 출처 |
|---|---|---|
| 사용자 결정 | 셸 수명 이벤트 이름 — `session.busy` · `session.idle` · `session.deleted`, `approval.pending` · `harness.exited` 유지 | 시리즈 design §2(2026-12-15) · 재설계 문서 §10 |
| 앞 결정 | lease 의미 그대로 · 동작 보존 | 시리즈 design §1 3단계 행 |
| 요청 | "360 핸드오프 구현 및 pass처리했다 다음 작업을 진행하라" | 라이브 세션 2026-12-17 |

## 3. Decision Ledger

| ID | 결정 | 이유/조건 | 출처 | 상태 | 대체 관계 |
|---|---|---|---|---|---|
| D-001 | 셸 수명 이벤트 이름: `turn.started` → `session.busy` · `turn.ended` → `session.idle` · `session.ended` → `session.deleted`. `approval.pending` · `harness.exited` 는 그대로 | 세션 이벤트 어휘에 맞춘다 | 사용자 2026-12-15 | ACTIVE | — |
| D-002 | lease 의미 그대로 — busy = lease 집합에 세션(확정 전에는 논리 키)이 들어옴, idle = 빠짐, 승격은 새 식별자의 busy 가 옛 식별자의 idle 보다 먼저(0341 계약). 셸 상태 전이도 그대로 | 동작 보존(3단계) · 업데이트 재시작 게이트·트레이 종료 판정 불변 | 시리즈 design §1 | ACTIVE | — |
| D-003 | 옛 이름 호환을 두지 않는다 — 스키마는 새 이름만 받는다(fail-closed) | 두 호스트와 셸은 한 빌드로 나간다 · 수명 이벤트는 저장되지 않는다 | 설계 턴 | ACTIVE | — |
| D-004 | 에이전트 방출기의 진입점 이름도 맞춘다: `sessionEnded` → `sessionDeleted`(호출 1 · `bootstrap.ts` `discardSession`) | 이름과 이벤트가 같은 말을 쓴다 | 설계 턴 | ACTIVE | — |
| D-005 | 범위는 셸 수명 이벤트뿐 — 창 채팅의 `turn.ended`(옛 이벤트 · 4단계) · OpenCode SDK 의 `session.idle`(외부 이벤트)은 건드리지 않는다 | 이름이 같아도 다른 계약이다 | 시리즈 design §1 | ACTIVE | — |

### 갱신 메모

- 첫 판(READY): D-001~D-005.

## 4. 요구 비판적 검토

| 질문 | 판단 | 근거 |
|---|---|---|
| 원인을 겨냥하는가 | 타당 — 이름만 옛 어휘다 | `host-protocol.ts:13-24` |
| 더 작은 해법 | 이름 바꿈이 전부다 — 상태 기계 · 방출 차례는 그대로 둔다 | `lifecycle-state.ts` · `lifecycle-emitter.ts` |
| 이름 충돌 | 창 채팅 `turn.ended`(옛 이벤트 · `ipc.ts:815`)와 OpenCode `session.idle`(`opencode/v1/*.ts`)은 다른 계약 — D-005 | §8 전수 조사 |

## 5. 동작 / 사용자 흐름

사용자에게 보이는 차이는 없다. 셸이 수명 이벤트로 만드는 상태(활성 · 승인 대기 · 실패)와 그 소비처(업데이트 재시작 게이트 · 트레이 종료 판정)가 기준 트리와 같다.

### 상태와 전이(셸 `LifecycleState`)

| 이벤트 | 셸 상태 |
|---|---|
| `session.busy` | 활성 · 그 세션의 실패 표시 지움 |
| `session.idle` | 활성 · 승인 대기 지움(모르는 세션이면 변화 없음) |
| `approval.pending` | 승인 대기 더함 |
| `session.deleted` | 활성 · 승인 대기 · 실패 표시 모두 지움(모르는 세션이면 변화 없음) |
| `harness.exited` | 활성 · 승인 대기 지우고 실패로 둠 |

## 6. 범위 / 비범위

- 범위: `app/src/shared/host-protocol.ts`(스키마) · `app/src/agent/app/agent-host/lifecycle-emitter.ts`(방출) · `app/src/agent/app/agent-host/bootstrap.ts`(진입점 이름 1) · `app/src/main/app/shell/lifecycle-state.ts`(셸 상태) · 그 시험·표본 · ADR-029 · 실행 모델 행 · ADR-015 · 목록 · 라우팅.
- 비범위: 창 채팅 옛 이벤트(4단계) · 백그라운드 채널 · OpenCode SDK 이벤트 · 셸 상태 기계의 전이 규칙.

## 7. Requirements / Acceptance — `R ↔ AT`

| R | AT / AC | 동작 기준 | 보호 시험 원본 → 사본 | 프로덕션 도달 경로 |
|---|---|---|---|---|
| R-01 | AT-01 / AC1 | ADR-029 가 결정 · 포기한 것 · invariant · 세 경로 · 다섯 이름 · ADR-015 · 이 plan · 시리즈 design 링크를 갖고, 실행 모델의 `\| 수명 이벤트 \|` 행이 다섯 이름을 말하며 옛 이름(`turn.started` · `session.ended`)을 쓰지 않고, ADR-015 · 목록 · docs 라우팅이 ADR-029 를 가리킨다 | `tests/shell-lifecycle-adr.test.ts` → `app/scripts/policy/shell-lifecycle-adr.test.ts` | 문서 |
| AR-01 | IT-01 / AC2 | `LifecycleEventSchema` 는 정확히 다섯 이름을 비지 않은 세션 id 와 함께 받고, 옛 이름 셋과 빈 세션 id 를 받지 않는다. `HostToShellSchema` 의 `lifecycle` 메시지도 같다 | `tests/host-protocol.lifecycle.contract.test.ts` → `app/src/shared/host-protocol.lifecycle.contract.test.ts` | 에이전트 호스트 `emit` → 셸 `host-link` 검증 → `LifecycleState.apply` |
| SD-01 | ST-01 / AC3 | lease 가 생기면 `session.busy`, 사라지면 `session.idle` — 같은 lease 의 승격은 `busy:새` → `idle:옛` 차례. `approvalPending(id)` → `approval.pending`(null·undefined 면 없음), `sessionDeleted(id)` → `session.deleted`, `harnessExited(id)` → `harness.exited`(null 이면 없음) | `tests/lifecycle-emitter.names.test.ts` → `app/src/agent/app/agent-host/lifecycle-emitter.names.test.ts` | `bootstrap.ts` lease 구독 · 승인 조정자 · 세션 폐기 · 채널 종료 → 방출기 |
| SD-01 | ST-02 / AC4 | §5 상태표 그대로 — busy → 승인 대기 → idle 의 변화 3 · 모르는 세션의 idle·deleted 는 변화 0 · 승격 차례에서 활성 수 `[1, 2, 1]` · harness.exited 는 실패, 다음 busy 가 지움 | `tests/lifecycle-state.names.test.ts` → `app/src/main/app/shell/lifecycle-state.names.test.ts` | 셸 `host-link` → `LifecycleState` → 재시작 게이트 · 트레이 |

## 7-A. V / Trace Matrix

### Node registry

| Node | 레벨 | 계약 / 본문 절 | provenance |
|---|---|---|---|
| R-01 | R | §7 AC1 · ADR-029 | NEW |
| SD-01 | SD | §5 상태표 · D-002 | CHANGED(이름) |
| AR-01 | AR | §10 이름 표 · D-001 · D-003 | CHANGED(이름) |
| MD-01 | MD | 방출기 · 셸 상태 기계(이름만) | CHANGED(이름) |

### Pair registry

| Pair | left ↔ right | requiredness | production path | 시험 | 핵심 자리 | 작업 |
|---|---|---|---|---|---|---|
| VP-01 | R-01 ↔ AT-01 | REQUIRED | 문서 | `tests/shell-lifecycle-adr.test.ts` | — | T2 |
| VP-02 | AR-01 ↔ IT-01 | REQUIRED | 방출 → 스키마 → 셸 | `tests/host-protocol.lifecycle.contract.test.ts` · `host-link.test.ts`(회귀) | M4 | T1 |
| VP-03 | SD-01 ↔ ST-01·ST-02 | REQUIRED | lease·진입점 → 방출 → 셸 상태 | `tests/lifecycle-emitter.names.test.ts` · `tests/lifecycle-state.names.test.ts` · `lifecycle-state.contract.test.ts` · `host-assemblies-order.test.ts`(회귀) | C1 · C2 · M1~M3 | T1 |
| VP-04 | MD-01 ↔ UT | REQUIRED | 방출기 · 셸 상태 기계 | `lifecycle-emitter.test.ts` · `lifecycle-state.test.ts`(구현자가 이름을 고침) | C1 · C2 | T1 |

# Part II — Technical Design

## 8. Research — 지금 셸 수명 이벤트

| 발견 | 근거 |
|---|---|
| 스키마: 다섯 `z.literal` | `app/src/shared/host-protocol.ts:13-24` |
| 방출: lease 집합 변화에서 시작·끝(시작 먼저), 진입점 셋이 승인·폐기·하네스 종료 | `app/src/agent/app/agent-host/lifecycle-emitter.ts:33-56` |
| 진입점 호출 | `bootstrap.ts:390`(`discardSession` → `sessionEnded`) · `:504`(lease 구독) · `:538`(승인) · `:595`(채널 종료) |
| 셸 상태 기계 | `app/src/main/app/shell/lifecycle-state.ts:12-46` |
| 계약 표본(에이전트 · 셸 공용) | `app/src/node/shared/contract-lifecycle.testfixture.ts` |

### 전수 조사

| 대상 | 검색 | N | 의미 |
|---|---|---|---|
| 이름을 운반하는 생산 줄 | `rg -n 'turn\.started\|turn\.ended\|session\.ended\|approval\.pending\|harness\.exited\|lifecycle\(' app/src/shared/host-protocol.ts app/src/agent/app/agent-host app/src/main/app/shell -g '!*.test.*' -g '!*.testfixture.*'` | 17줄 · 운반 15 | §10 목록 · 미분류 0(`site_census.mjs`) |
| 이름을 쓰는 시험·표본 | 같은 이름 · 수명 관련 파일 | `lifecycle-state.test.ts` 35 · `lifecycle-emitter.test.ts` 11 · `contract-lifecycle.testfixture.ts` 3 · `host-link.test.ts` 2 | 구현자가 새 이름으로 고친다 |
| 진입점 이름을 고정한 시험 | `rg -n 'sessionEnded' app/scripts app/src -g '*.test.*'` | `host-assemblies-order.test.ts:111` 1 | 구현자가 `sessionDeleted` 로 고친다 |
| 같은 문자열의 다른 계약 | `rg -n "'turn\.ended'\|'session\.idle'" app/src -g '!*.test.*'` | 창 채팅 `turn.ended`(`ipc.ts` · `claude/adapter.ts` · `opencode/v1/map.ts`) · OpenCode `session.idle`(`opencode/v1/` 3) | D-005 — 그대로 |
| 보호 사본 | 모든 handoff `gate.json` `protectedTests` 의 수명 관련 사본 | 0 | 앞 handoff S-12 없음 |
| 현재 상태 문서 | `rg -n '수명 이벤트' docs -g '!docs/handoff/**' -g '!docs/archive/**'` | `execution-model.md:43`(행) · `:78` | 43 행의 내용 칸을 다섯 이름으로 |

## 9. Architecture — AS-IS → TO-BE

| 비교 축 | AS-IS | TO-BE |
|---|---|---|
| 스키마 | `turn.started` · `turn.ended` · `approval.pending` · `session.ended` · `harness.exited` | `session.busy` · `session.idle` · `approval.pending` · `session.deleted` · `harness.exited` |
| 방출 | 같은 자리 · 같은 차례 | 이름만 · 진입점 `sessionDeleted` |
| 셸 상태 | 같은 전이 | 갈래 이름만 |

## 10. 계약 / 강제 지점

| 자리 | 줄 | 핵심 |
|---|---|---|
| 스키마 리터럴 | `host-protocol.ts:15·17·19·21·23` · 주석 `:18` | M4 |
| 방출 이름 | `lifecycle-emitter.ts:35(타입)·45·46·49·51·53` · 진입점 선언 `:27` | C1 · M1 · M2 |
| 셸 갈래 | `lifecycle-state.ts:15·19·27·32·40` | C2 · M3 |

- §10 census: 위 검색 17줄 · 목록 17 · 제외 0 · 미분류 0(`node .agents/skills/handoff-verify/scripts/site_census.mjs --search "<위 검색>" --sites app/src/agent/app/agent-host/lifecycle-emitter.ts:33-55,app/src/main/app/shell/lifecycle-state.ts:12-46,app/src/shared/host-protocol.ts:12-24`).

## 11. 구현 설계(작업)

| 작업 | 범위 |
|---|---|
| T1 코드 | `host-protocol.ts` 리터럴·주석 · `lifecycle-emitter.ts` 이름·진입점 `sessionDeleted` · `bootstrap.ts:390` 호출 · `lifecycle-state.ts` 갈래 · 시험·표본 이름(`lifecycle-emitter.test.ts` · `lifecycle-state.test.ts` · `lifecycle-state.contract.test.ts` · `contract-lifecycle.testfixture.ts` · `host-link.test.ts` · `host-assemblies-order.test.ts`) · 보호 사본 3 · 줄 수를 바꾸지 않는다(핵심 자리 좌표 유지) |
| T2 문서 | ADR-029 새로 · ADR-015 링크 · `decisions/README.md` 행 · `docs/INDEX.md` 라우팅 · `execution-model.md:43` 행 · `ui-thread-rules.mjs` `ALLOWED.n.policy` 에 새 정책 시험 등록 · 보호 사본 1 |

## 13. 선언 경계

| ID | 경계 | 근거 |
|---|---|---|
| B1 | 옛 이름은 받지 않는다 — 다른 빌드의 호스트와 셸이 섞이는 경우를 다루지 않는다 | D-003 · 셸이 두 호스트를 같은 설치본에서 띄운다 |
| B2 | 로그·진단에 이벤트 이름을 내는 자리는 없다 | §8 전수 조사 — 이름은 스키마 · 방출 · 셸 갈래에만 있다 |

## 19. 게이트와 시간 분배

### 보호 시험

| 시험 | 원본 → 사본 | 기준 트리 실패 확인 |
|---|---|---|
| AT-01 문서 | `tests/shell-lifecycle-adr.test.ts` → `app/scripts/policy/` | 3/3 red |
| IT-01 스키마 이름 | `tests/host-protocol.lifecycle.contract.test.ts` → `app/src/shared/` | 3/3 red · 시제품에서 통과 |
| ST-01 방출 | `tests/lifecycle-emitter.names.test.ts` → `app/src/agent/app/agent-host/` | 2/2 red · 시제품에서 통과 |
| ST-02 셸 상태 | `tests/lifecycle-state.names.test.ts` → `app/src/main/app/shell/` | 3/3 red · 시제품에서 통과 |

- 시제품([`prototype.patch`](prototype.patch) — 스키마 · 방출 · 진입점 · 셸 갈래): 코드 보호 시험 8/8 · `tsc`(node · test) 오류는 이름을 고치지 않은 비보호 시험 셋(25)뿐.

### 시간 분배

| 작업 | pair(실측) | 핵심 자리 · 변이 | 추정 / 예산 |
|---|---|---|---|
| T1 | VP-04 · VP-02 · VP-03 — 수명 시험 5 파일 1.7 s | C1 항 6 · C2 항 6 · M1~M4 | ≈ 60 s / 450 s |
| T2 | VP-01 ≈ 2 s | — | ≈ 3 s / 150 s |

- `gate.json`: `base` = `57d39f896` · 보호 시험 4 · pair 4 · 핵심 자리 2 · 등록 변이 4. `gate.mjs 0361 --dry-run` 형식 오류 없음.

### 19-G. 그 밖의 gate

- 구현 마지막: 전체 게이트 PASS + `npm run lint && npm run typecheck` + `check-ui-thread` · `check-test-budgets` · `check-doc-inventory --check` · `check-product-naming` · 전체 vitest(비-DB) 에서 새 실패 0.

## READY self-review

- Decision Ledger ↔ AC 충돌 0 — D-001 ↔ AC2·AC3·AC4 · D-002 ↔ AC3·AC4 · D-003 ↔ AC2 · D-004 ↔ AC3 · D-005 ↔ §6.
- 보호 시험 4 · 기준 트리에서 11/11 red · 시제품에서 코드 보호 시험 8/8 · eslint · prettier 0.
- `gate.json` dry-run 형식 오류 0 · 시간 분배 합 600 s · census 미분류 0.
- 설계 커밋은 구현 산출을 담지 않는다 — 시제품은 패치 파일로만 둔다.

## [구현자 기입] 구현 보고

| 필드 | 내용 |
|---|---|
| 구현 보고 | 구현 완료(r1, IMPL_DONE 후보) — 셸 수명 이벤트 이름을 `session.busy`·`session.idle`·`session.deleted` 로 바꿨다. 보호 시험 4개는 `cmp` 로 원본과 바이트 동일(게이트 ①). 바꾼 파일: `host-protocol.ts` 스키마 · `lifecycle-emitter.ts` 방출·`sessionDeleted` · `bootstrap.ts` 진입점 호출 · `lifecycle-state.ts` 갈래 · 기존 시험·표본 5 파일 이름 · ADR-029 · ADR-015 링크 · 목록 · 실행 모델 행 · 라우팅 · `ui-thread-rules.mjs` 등록. |
| 게이트 결과 | PASS — [`evidence/gate/r1.md`](evidence/gate/r1.md) · 전체 10 s / 600 s(T1 9 s / 450 s). 보호 4/4 동일 · pair 4/4 통과(VP-04·02·03·01) · 변이 6 red · 찾은 것 0. 가드: lint 오류 0(경고 20, 변경 파일 밖) · typecheck 3종 · `check-ui-thread` · `check-test-budgets` · `check-doc-inventory --check` · `check-product-naming` · `check-migrations-appendonly` 모두 OK. 전체 vitest(비-DB)는 완주하지 못했다 — 두 차례 `src/data/features/history/writer.*` 시험 뒤 출력이 멈춰 중단했다(데이터 호스트 기록 경로, 변경 무관). 변경 영역 범위(`src/main` · `src/agent/app` · `src/node/app` · `src/shared` · transport · `scripts/policy` 등 308 파일)는 306 통과 · 1 실패: `claude-input.cli.integration.test.ts` 8건은 root 실행으로 Claude CLI 가 거부해 변경 전 트리에서도 같은 8건이다(`--dangerously-skip-permissions` 오류). |
| 설계 대비 차이 | (1) 시제품의 `lifecycle()` 인자 타입 유니온을 `LifecycleEvent['type']`(스키마에서 도출)로 바꿨다. 유니온을 Prettier 가 두 줄로 펴 C1 좌표가 한 줄 밀렸기 때문이고, 주석 두 줄로 줄 수를 맞췄다(56 → 56). 메커니즘은 같다: `deps.emit` 이 여전히 `HostToShell` 로 받으므로 옛 이름은 컴파일과 스키마 양쪽에서 막힌다. 축별(§5): 만료 해당 없음 · 공유 해당 없음(상수 없음) · 재진입 해당 없음(동기 호출) · 다른 무효화 — 스키마 이름이 바뀌면 방출기 타입이 같이 깨진다(이득). AC1~AC4 는 게이트 pair 에서 다시 확인했다. |
| Product/UX 파생 검토 | 새 사용자 대면 문자열·상태 없음(이름은 셸 내부 계약, B2). 실패 경로 `harness.exited` 는 상태표 5행 그대로 실패 표시를 남긴다. 늦은 응답이 화면을 되돌리는 경로 없음. 로딩·빈 상태·취소·재시도에서 보이는 것은 기준 트리와 같다. 범위 밖 결함 없음. |
| 발견 | 구현 세부(선조치): (1) 설계 대비 차이 (1) 참조. 범위 밖 관측(멈추지 않음): lint 경고 20건은 렌더러 4개 파일의 기존 경고로 이 변경과 무관하다. 창 채팅 `turn.ended` 와 OpenCode `session.idle` 은 D-005 대로 그대로다. PLAN_GAP 0. |

## [검증자 기입] 파생 이슈

- verify 1(PASS): D1 `docs/decisions/README.md:44` 029 행이 015·016 사이 — 불필요(순서 밖, AC1 은 존재만 요구). 상세 [verify.md](verify.md).
