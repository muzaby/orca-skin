# Plan — 0343-hook-legacy-removal

## 메타

| 항목 | 값 |
|---|---|
| slug | `0343-hook-legacy-removal` |
| 작성자 | Claude Code |
| 일자 | 2026-12-09 |
| 매핑 | hook 시스템 구축·이주 시리즈 1단계(0343 → 0344~0347, §6) — 비기능(삭제·정리)이라 Claude 구현 |
| 상태 | READY — V1 + ΔV1([§19-A](#19-a-δv1--구현-r1-plan_gap-정정), 구현 r1 PLAN_GAP ×2 정정 · 2026-12-09) |
| V mode | `Baseline V`(V1) + `Delta V`(ΔV1) |
| 기준 V | `none` |
| 이번 V revision | `ΔV1` — C2 좌표 TO-BE 정정 · 앞선 handoff 보호 시험의 지운 필드 9줄 삭제(D-018) · AT-01에 옛 모델 서술·지운 하위 절 참조 검사 추가(AC5 추가) · §11 단언 예외·정책 시험 등록 정정 |
| 유효 V | `V1 + ΔV1` |
| gate | `gate.json` · 보호 시험 `tests/` 3파일 · 시간 예산 600초(사용자 PC) — ΔV1 정정 모사 실측 17초(§19-A) |

# Part I — Product & UX Contract

## 1. Context / 목표

- 해결하려는 문제: hook이 두 갈래다. 실제로 도는 것은 Claude 어댑터 안의 SDK hook 7개(`agent/adapters/claude/adapter.ts:734-775`)이고, 하네스 중립 **결정형 hook 계약**(`agent/adapters/common/hooks.ts` 9종 이벤트 · 결정 병합 · Claude 변환기 `adapt.ts:189-226·307-406`)은 늘 비어 있다(`extensions/common/builder.ts:90-91`).
- 쓰이지 않는 변환기에는 결정 `allow`를 `permissionDecision: 'allow'`로 내보내 승인 콜백(`canUseTool`)을 건너뛰게 하는 잠재 결함이 있고(`adapt.ts:350-351`), 현재 상태 문서는 이 계약이 "유지된다"고 적는다(`arch/backend/adapters.md` §3.2.5).
- 완료 후: 결정형 계약·픽스처·빈 Claude 플러그인 `hooks/` 스캐폴드·낡은 문서가 사라지고, SDK hook은 어댑터 내부 정책으로만 남는다(동작 동일). 새 hook 시스템(에이전트 hook·UI hook)은 이 바닥 위에 0344~0347로 쌓는다(§6).
- 성공 한 문장: Claude 턴의 차단·승인·계획 파일·출력 수집·압축 요약은 지금과 똑같고, 코드·현재 문서 어디에도 "핸들러가 허가를 돌려주는 hook"이 남지 않는다.

## 2. 사용자 의도 / 요구 출처

| 구분 | 내용 | 출처 |
|---|---|---|
| 명시 요구 | "orcinus orca의 훅 시스템을 구축하고 마이그레이션 하라. 그리고 옛 잔재는 모두 제거하라" · "Oricnus orca 구조에 맞춰 충분히 검토하라" | 라이브 세션 2026-12-09 (`/handoff-plan`) |
| 명시 요구(확정) | A-3 hook은 관찰만 — 차단은 어댑터 엔진별 정책·`requestApproval` · `NormalizedHookSet`·`adaptHooks` 삭제(`toClaudeHookOutput` allow 결함 포함) · 이름 `agentHooks`/SDK hook 구분 | 첨부 설계 문서 `orca-hook-system-design_4.md` §확정된 요구사항(2026-12-09) |
| 명시 요구(확정) | SDK hook 7개는 어댑터 내부 배선으로 유지(A3-7) · `mergeHooks` 타입화(A4-3) · `adapters.md` §3.2·§3.2.5·`standardization.md:36`·`GLOSSARY.md` 갱신(A4-1) | 같은 문서 A3-7 · A4-1 · A4-3 |
| 추론 의도 | "옛 잔재"에 Claude 플러그인 패키지의 빈 `hooks/` 스캐폴드와 보류 중인 0323(교차 하네스 세션 hook 패널) 초안이 든다 — 둘 다 확정 설계가 대체한 계획의 흔적이다 | D-005 · D-007 근거 |
| 추론 의도 | 시리즈를 잔재 제거부터 연다 — 지울 계약은 소비처 0이라 다른 단계에 기대지 않고, 후속 단계가 만질 표면(`TurnExtensions`·SDK hook 조립)을 먼저 줄인다 | §8 전수 조사 |

## 3. Decision Ledger

| ID | 결정 | 이유/조건 | 출처 | 상태 | 대체 관계 |
|---|---|---|---|---|---|
| D-001 | 결정형 hook 계약을 지운다 — `NormalizedHook*` 타입 5종 · `resolveHookDecisions` · `adaptHooks` · `NORMALIZED_TO_CLAUDE_EVENT` · `toContext` · `toClaudeHookOutput` · `makeClaudeHookCallback` · `TurnExtensions.hooks` | 늘 비어 있고 OpenCode는 읽지 않으며 차단 요구도 없다. 변환기에 allow 우회 잠재 결함이 있다 | 사용자 확정 2026-12-09 (A-3 · A3-7) | ACTIVE | — |
| D-002 | hook은 관찰만 한다. 차단은 어댑터의 엔진별 정책(Claude PreToolUse 작업 폴더 가드·MCP 제외, OpenCode `permission.asked`)과 승인 콜백 `requestApproval`이 맡고, 새 "도구 정책 포트"는 만들지 않는다 | A-3 확정 원문 | 사용자 확정 2026-12-09 | ACTIVE | — |
| D-003 | Claude SDK hook 7개(계획 파일·출력 파일·입력 수신·턴 종료·작업 폴더 가드·MCP 제외·압축 요약)는 어댑터 내부 정책으로 남기고 동작·조립 모양을 바꾸지 않는다. `mergeHooks`·hook 조각 팩토리의 반환 타입을 SDK 타입으로 좁힌다 | SDK 콜백은 `query()`를 부른 에이전트 호스트에서만 돈다. NormalizedEvent를 만드는 데 필요하다 | 사용자 확정 (A3-7 · A4-3) | ACTIVE | — |
| D-004 | 이름 — Claude Agent SDK가 주는 hook은 **SDK hook**, Orcinus orca 자체 hook API는 **에이전트 hook(`agentHooks`)**. 0343은 에이전트 hook 코드를 만들지 않는다 | 두 hook을 섞어 부르면 결정형 계약이 되살아난 것처럼 읽힌다 | 사용자 확정 2026-12-09 | ACTIVE | — |
| D-005 | Claude 플러그인 패키지의 빈 `hooks/` 스캐폴드와 확장 표준 문서의 엔진 hook 자산 계획("hook full-plugin 설계 대기"·`sources/hooks/<engine>`)을 지운다. `agents/` 스캐폴드는 hook과 무관해 둔다 | D-002로 엔진 네이티브 hook 자산을 배포할 계획이 없어졌고 스캐폴드를 읽는 코드 0(§8). 빈 디렉토리라 CLI 동작 영향 0 | 사용자 요청 "옛 잔재 모두 제거" 해석(추론) | ACTIVE | — |
| D-006 | 근거는 새 ADR-014(관찰 전용 · 결정형 계약 폐기 · 엔진 hook 자산 미배포)에 두고 현재 상태 문서는 링크만 한다. 에이전트 hook API·세션 단일 스트림(ADR-012 결정 5 개정)·UI hook은 각 후속 handoff가 새 ADR로 쓴다 | `docs/decisions/README.md` — ADR은 고쳐 쓰지 않고 그때의 결정만 적는다. C-1(ADR 분리)의 분리 원칙을 따른다 | 설계자 판단 · 사용자 C-1 권장안 | ACTIVE | — |
| D-007 | 0323(교차 하네스 세션 hook 패널, DRAFT 보류)을 대체 종료한다. 0323 D-012("세션 패널 전부 새 계약")는 B-1(UI hook 시나리오 하나, 채팅 타일 6종 유지)이, D-013("Claude 어댑터 내부 hook 전부 정규 계약")은 A-3·A3-7이 대체한다 | 사용자의 나중 명시 결정이 앞 결정을 바꿨다(`docs/handoff/AGENTS.md` §여러 턴의 사용자 결정) | 사용자 확정 2026-12-09 | ACTIVE | 0323 D-012·D-013 → SUPERSEDED |
| D-008 | 시리즈 분할: 0343 잔재 제거 → 0344 세션 단일 스트림·발행기(동작 보존) → 0345 에이전트 hook API → 0346 우측 패널 플러그인(UI hook) → 0347 우측 패널 카탈로그 store 통일(B5). 각 handoff는 600초 게이트 안 | 한 handoff에 담으면 AC 25·시간 예산을 넘는다. 순서는 C-2 권장안(Part B는 Part A `turn.end` 뒤)을 따른다 | 설계자 판단 · 설계 문서 A4-11 · C-2 권장 | ACTIVE | — |
| D-009 | 델타 집계 단위 — 텍스트 / 토큰 (A-1, 권장 없음) | 0345 READY 전 사용자 결정. 0343 비차단 | 설계 문서 A-1 | OPEN | — |
| D-010 | `stream.delta`에 추론 델타 포함 여부 (A-2, 권장: 포함·채널 구분). 실제 이벤트 이름은 `message.reasoning.delta`(`shared/ipc.ts:676`) | 0345 READY 전 | A-2 | OPEN | — |
| D-011 | `session.start`·`session.end` 정의 (A-4). 구조 검토 권장: `session.end`는 세션 삭제 경로(`data/app/handlers/session.ts:76` → 에이전트 `discardSession` `bootstrap.ts:370-378`)에 묶는다 | `oo:chat:discardSession`(`chat-turn/index.ts:138`)은 세션이 이어지는 런타임 폐기라 1회·짝 보장을 깨뜨린다 | A-4 · 구조 검토 | OPEN | — |
| D-012 | 승인 어휘 범위·`ctx.actions` 범위·reduce 상태 재기동 유지·persisted 단계 시점 (A-5 질문 제외 · A-6 notify부터 · A-7 메모리만 · A-8 나중) | 0345 READY 전. 권장안은 설계 문서 §미결 | A-5~A-8 | OPEN | — |
| D-013 | ADR-012 결정 5 개정 범위 (A-9, 권장: 순번은 에이전트 호스트 내부만). 구조 검토 권장: `BackgroundEvent`를 창 `NormalizedEvent` union(`shared/ipc.ts:547`)에 넣지 않고 에이전트 호스트 내부 스트림 union으로 둔다 | A4-2 안대로면 창 계약·renderer `switch` 완전성이 바뀐다 | A-9 · 구조 검토 | OPEN | — |
| D-014 | `LifecycleEmitter` 재구성 여부 (A3-7은 투영 구독자로 재구성). 구조 검토 권장: lease 기반 유지 | `lifecycle-emitter.ts:3-5` — 턴 시작·종료는 재시작 게이트의 정본인 lease 집합 변화에서 만든다 | A3-7 · 구조 검토 | OPEN | — |
| D-015 | OpenCode 포그라운드 하위 에이전트에도 `background.task`를 낼지 (A4-3) | 지금은 `isBackgrounded: true`일 때만 낸다(`opencode/v1/activity.ts:118,181`) — 포그라운드에 내면 백그라운드 패널 표시가 바뀔 수 있다 | A4-3 · 구조 검토 | OPEN | — |
| D-016 | UI hook 미결 (B-2 frame 상한 · B-6 renderer 구독 API · B-9 persist 위치) + 저장 형식: persist는 데이터 호스트 SQLite 새 표(append-only 마이그레이션 — 되돌리기 어려움)인가 | 0346 READY 전 | B-2·B-6·B-9 · 구조 검토 | OPEN | — |
| D-017 | 우측 패널 데이터 계층 (B-7 권장: 카탈로그 store 규칙 5개 · B-8 권장: 페이지별 앱 실행 동안 기억 — 0332 보호 시험 변경 필요) | 0347 READY 전 | B-7·B-8 | OPEN | — |
| D-018 | 앞선 handoff 보호 시험 4쌍(0333 `claude-input` · 0339 `managed-mcp` · 0342 `claude-context-window`·`claude-live-channel`, 모두 `.cli.integration.test.ts`)의 `hooks: { normalized: {} }` 9줄을 0343 설계 커밋이 원본·사본 함께 지운다. 다른 줄·단언은 그대로 | D-001로 `TurnExtensions.hooks`가 없어지면 이 줄들은 `typecheck` 오류 9건이다(r1 head 실측). AT-01 범위만 좁히면 CI가 red로 남고, 필드를 살리면 D-001과 충돌한다. 늘 빈 값이라 그 시험들의 의미는 같다 | 설계자 판단 — D-001 귀결 · 구현 r1 PLAN_GAP 2 · 선례: 0340 `20ade8a`·0341 `84a466e` 설계 커밋이 다른 handoff 보호 원본을 고쳤다 | ACTIVE | — |

### 갱신 메모

- 이번 턴에서 새로 추가된 결정: D-001~D-017(Baseline). D-009~D-017은 후속 handoff의 사용자 결정 자리이고 0343 범위를 막지 않는다.
- 변경된 결정: 0323 D-012·D-013 → SUPERSEDED(D-007, 사용자 설계 확정 2026-12-09).
- 기존 ACTIVE 중 유지: 0332 D-001·D-007·D-013(패널 프레임 전역 · 자동 진입은 열림 상태를 바꾸지 않음 · 마지막 타일 기억은 Work/Code별)은 0346이 따른다 — 0343은 건드리지 않는다.
- **`ACTIVE 결정 ↔ AC` 대조**: 충돌 0 — D-001↔AC1, D-002↔AC3, D-003↔AC2·AC3, D-004↔AC5(ADR 이름), D-005↔AC4, D-006↔AC5, D-007·D-008은 보드·문서 산출(§13 다중 저장소 쓰기).
- ΔV1(2026-12-09, 구현 r1 PLAN_GAP 정정): D-018 추가. 기존 ACTIVE 변경 0. `ACTIVE 결정 ↔ AC` 대조: 충돌 0 — D-018↔AC1(스윕 0건)·AC2(타입 오류 없는 조립), D-001·D-006↔AC5 추가(ΔV1).

## 4. 요구 비판적 검토

| 질문 | 판단 | 근거 |
|---|---|---|
| 원인을 겨냥하는가 | 타당 | 결정형 계약은 입력이 늘 비어 있고(`builder.ts:91`) 문서가 그것을 살아 있는 계약으로 서술한다(`adapters.md:348-364`) |
| 이미 충족하는가 | 아니오 | 정규 hook 식별자가 66파일에 남아 있다(§8 — AT-01 기준선) |
| 더 작은 해법 | 이것이 최소 | 삭제와 문서 정리뿐 — 새 메커니즘 0. 에이전트 hook·UI hook은 후속 |
| 선행 자료와 코드 대조 | 대체로 일치, 정정 5건 | 아래 구조 대조 표 |
| ACTIVE 결정 충돌 | 0323 D-012·D-013과 충돌 → D-007로 대체 | `0323-cross-harness-session-hooks-panel/plan.md` §3 |

### Orcinus orca 구조 대조 — 설계 문서 주장 검산 (2026-12-09, `4c5f9ba`)

| 설계 문서 주장 | 판정 | 근거 / 처리 |
|---|---|---|
| SDK hook 7개가 어댑터에 인라인, `NormalizedHookSet`은 비어 있다 | ✅ | `adapter.ts:734-775` · `builder.ts:90-91` · SDK 조립 실측(§8) |
| 직접 출구 35곳 · 버스 순서 저장→제목→중계 | ✅ | `send.ts` 20 · `bootstrap.ts` 5 · `chat-turn/index.ts` 4 · `enqueue.ts` 3 · `approval.ts` 2 · `permission-mode-observer.ts` 1 = 35 · `bootstrap.ts:497-507` |
| `BackgroundEvent`를 `NormalizedEvent` union에 편입(A4-2) | ⚠️ 창 계약 변경 | `shared/ipc.ts:547`는 창이 받는 계약이다 — 내부 스트림 union 권장(D-013) |
| `LifecycleEmitter`를 투영 구독자로 재구성(A3-7) | ⚠️ 셸 의미 변경 | lease 기반 재시작 게이트의 정본(`lifecycle-emitter.ts:3-5`) — 유지 권장(D-014) |
| `session.end` = 런타임 폐기 `discardSession` | ⚠️ 이름이 둘 | 세션 삭제 경로와 "세션 전체 중단" 채널이 다르다(D-011) |
| `reasoning.delta` | 이름 정정 | 실제 `message.reasoning.delta`(`shared/ipc.ts:676`) — D-010에 반영 |
| 채널 `panel:watch` 등 | 이름 정정 | 채널 규약 `oo:<domain>:<action>`(`shared/ipc.ts` CHANNELS) — 0346은 `oo:panel:*`로 둔다 |
| 0323 D-012·D-013 | 대체 | D-007 |

- 사용자에게 올릴 결정: D-009~D-017 — 각 후속 handoff READY 전에 묻는다. 0343 안에는 없음.
- 코드 조사로 닫은 사실: 정규 hook을 채우는 배포 확장 seam 0(`guides/closed-network-extensions.md`에 `extensions.hooks` 0건) · `routeSessionId`는 권한 모드 관측(`adapter.ts:1030`)이 계속 쓴다.

## 5. 동작 / 사용자 흐름

```text
Claude 턴 시작(chat:send)
  → ExtensionBuilder가 TurnExtensions 조립 — hooks 필드 없음
  → ClaudeAdapter가 SDK hook 조각 7개를 mergeHooks + withPostCompactHook로 조립 → query(options)
  → SDK가 PreToolUse(가드·MCP 제외: deny 또는 통과) → canUseTool(승인) → PostToolUse·Stop·PostCompact 수집
  ↘ 작업 폴더 밖 쓰기·확인 못 한 MCP → deny (지금과 같음)
Claude 확장 배포(부팅·스킬/MCP CRUD) → dist/claude/plugins/orcinus-orca = .claude-plugin · skills · agents · .mcp.json
```

### 상태와 전이

| 시작 상태/이벤트 | 시스템 동작 | 사용자/소비자에게 보이는 결과 |
|---|---|---|
| Claude 턴, 출력 파일 꺼짐 | SDK hook 다섯 이벤트·일곱 매처 | 지금과 같은 턴 동작 |
| Claude 턴, 출력 파일 켜짐 | PostToolUse·Stop 매처 하나씩 더 | 산출물 수집 동작 같음 |
| 밖 경로 쓰기 도구 | 작업 폴더 가드 deny | 도구 거부 메시지 — 지금과 같음 |
| 안 경로·Read·Bash·MCP 도구 | SDK hook 결정 없음 → `canUseTool` | 승인 카드·자동 허용 규칙 그대로 |
| Claude 확장 배포 | 빈 `hooks/` 디렉토리를 만들지 않는다 | 사용자 체감 변화 없음(빈 디렉토리) |

### 파생 UX / 엣지케이스

- loading / empty / error: 해당 없음 — 화면 변화 없음.
- cancel / retry / close / restart: 해당 없음 — SDK hook 수명은 턴과 같고 바뀌지 않는다.
- concurrency / multi-session: 해당 없음.
- 기존 설치본: 예전 배포가 남긴 빈 `hooks/`는 다음 배포의 dist 교체(staging → rename, `deployer.ts`)로 사라진다 — 남아도 CLI 동작 영향 0.
- 폐쇄망: 배포 확장이 결정형 hook을 채우는 seam 0(§4) — 포크 영향 없음.

## 6. 범위 / 비범위

- **범위**: D-001 삭제 · D-003 타입화 · D-005 스캐폴드 제거 · 시험·스크립트 픽스처 정리 · 현재 상태 문서와 ADR-014 · 0323 대체 종료와 보드 정리.
- **비범위**: 에이전트 hook API·세션 단일 스트림·UI hook·카탈로그 store(0344~0347) · SDK hook 7개의 동작 변경 · `agents/` 스캐폴드 · 승인 흐름(`makeCanUseTool`) 변경.

| 미룬 항목 | 나중에 하면 더 비싼가 | 처리 |
|---|---|---|
| 0344 세션 단일 스트림·발행기(동작 보존, ADR-012 결정 5 개정) | **예 — 내부 계약** | 0343 PASS 뒤 설계. D-013·D-014 사용자 결정 필요 |
| 0345 에이전트 hook API(`classifyTool`·투영기·`on`/`reduce`·OpenCode 동등성) | **예 — 공개 API 이름·어휘** | 이름은 D-004로 고정. D-009~D-012·D-015 결정 필요 |
| 0346 우측 패널 플러그인 UI hook(`RIGHT_PANEL_PLUGINS`·`oo:panel:*`·persist) | **예 — 채널·저장 형식** | D-016 결정 필요. 0345 `turn.end` 뒤 |
| 0347 카탈로그 store 통일 + 결함 2건(`RunHistory.tsx:149-151` · `useCustomizeSkills.ts:35-42`) | 아니오 | D-017 결정 뒤. 결함 2건만 먼저 떼어 낼 수 있다 |

## 7. Requirements / Acceptance — `R ↔ AT`

| R / AR | AT·IT / AC | 동작 기준 (Given / When / Then) | 보호 시험 원본 → 사본 | 프로덕션 도달 경로 |
|---|---|---|---|---|
| R-01 | AT-01 / AC1 | Given `app/src`·`app/scripts`의 모든 `.ts·.tsx·.mjs·.js·.md` When 지운 계약 이름 8형(`NormalizedHook*`·`resolveHookDecisions`·`adaptHooks`·`NORMALIZED_TO_CLAUDE_EVENT`·`toClaudeHookOutput`·`makeClaudeHookCallback`·`hooks: { normalized`·`adapters/common/hooks`)을 찾으면 Then 0건이고 `adapters/common/hooks.ts`·`hooks.test.ts`가 없다. 가드는 표본 문자열로 자기 측정력을 보인다 | `tests/legacy-hook-contract.test.ts` → `app/scripts/policy/legacy-hook-contract.test.ts` | 저장소 스윕(소스 문자열) |
| AR-01 | IT-01 / AC2 | Given `extensions`에 `hooks`가 없는 Claude 턴 When 턴을 끝까지 돌리면 Then 던지지 않고 SDK `options.hooks`가 출력 파일 꺼짐: PostCompact 1 · PostToolUse 1(`Write\|Edit`) · PreToolUse 2 · Stop 2 · UserPromptSubmit 1 — 그 밖의 키 없음; 켜짐(+`runtimeToolContext`): PostToolUse 2(`Write\|Edit`×2) · Stop 3 | `tests/adapter.sdk-hooks.test.ts` → `app/src/agent/adapters/claude/adapter.sdk-hooks.test.ts` | `ClaudeAdapter.prepareTurn`·`sendMessage` → `query(options)` |
| AR-01 | IT-01 / AC3 | Given 조립된 PreToolUse 매처 When 작업 폴더 밖 `Write`면 Then 결정 중 `deny`가 있다; When 안 `Write`·`Read`·`Bash`·`mcp__demo__ping`이면 Then 두 매처 모두 결정이 없다(`allow` 포함). 승인 콜백이 있으면 `canUseTool`이 함수, 없으면 옵션이 없다 | 같은 파일 | 같은 경로 → SDK hook 콜백 |
| AR-02 | IT-02 / AC4 | Given 소스(skills·mcp, 그리고 `sources/hooks/claude/hooks.json`) When `deploy('claude', …)` Then 플러그인 패키지에 `.claude-plugin/plugin.json`·`skills/demo/SKILL.md`·`agents/`·`.mcp.json`이 있고 `hooks/`는 없으며 `dist/claude` 아래 어디에도 `hooks` 디렉토리가 없다 | `tests/deployer.plugin-layout.test.ts` → `app/src/agent/features/extensions/claude/deployer.plugin-layout.test.ts` | 부팅 배포·스킬/MCP CRUD → `deploy` → `renderClaudeHarnessPlugin` |
| R-02 | AT-01 / AC5 | Given 현재 상태 문서(최상위 `docs/*.md` · `docs/arch/**` · `docs/guides/**`) When 같은 8형을 찾으면 Then 0건. `docs/decisions/014-*.md`가 하나 있고 `# ADR-014 — `·`- 상태: 채택`을 갖고, ADR 목록(`README.md`)과 `arch/backend/adapters.md`가 그 파일을 링크한다 | `tests/legacy-hook-contract.test.ts` | 문서 스윕 |
| R-02 (ΔV1) | AT-01 / AC5 추가(ΔV1) | Given 같은 현재 상태 문서 When 옛 모델 이름 `hook 정규화`와 지운 어댑터 문서 하위 절 참조(`adapters.md … §3.2.N` · `[§3.2.N](…adapters.md)` · `adapters.md` 안의 `§3.2.N`)를 찾으면 Then 0건이고, `adapters.md`의 hook 절은 `### 3.2 Hook` 하나다(`3.2.N` 제목 없음). 가드는 표본 10행으로 측정력을 보인다 | `tests/legacy-hook-contract.test.ts`(원본 변경) | 문서 스윕 |

### AC 검증 주의사항

- 기존 테스트 재사용: 회귀 잠금으로 `adapter.turnEnd.test.ts`(Stop 매처 2개 · 계획 파일 셀 정리 공존)·`adapter.plan-file.test.ts`·`turn-end-hook.test.ts`를 VP-05에 넣는다 — 픽스처의 `hooks: { normalized: {} }`만 지우고 단언은 바꾸지 않는다.
- 보호 시험이 현재 코드에서 실패함을 확인: 세 원본을 사본 위치에 복사 → `node node_modules/vitest/vitest.mjs run <3파일>` → **Test Files 3 failed · Tests 14 failed | 1 passed (15)** → 사본 삭제.
  - red 14: AT-01 4(코드 잔재 66파일 · hooks.ts 존재 · 문서 잔재 · ADR-014 없음) · IT-01 8(전부 `TypeError: Cannot read properties of undefined (reading 'normalized')`) · IT-02 2(`hooks/` 존재). green 1: AT-01 가드 측정력.
  - TO-BE 시운전: IT-01에 옛 필드를 넣어 돌리면 8/8 green · `plugin.ts`의 `hooks` mkdir 한 줄을 지우면 IT-02 2/2 green — 기대값이 지금 조립 모양과 같다.
- 사람 실기 항목: 없음.
- N회/총량 기준: SDK hook 매처 수 = 조각 팩토리 7개의 이벤트별 합(§8 실측 표) — 조립 자리 전수는 §10 census 8줄.
- 총량/0건 기준: AT-01 음성 단언(잔재 0)은 IT-01 양성 단언(SDK hook 조립 유지)과 짝이다. 허용 예외 = 이 가드 파일 자신 · `docs/decisions`·`handoff`·`archive`·`etc`·`spec`(그때의 기록).

## 7-A. V / Trace Matrix

- V mode 판정: Baseline V — 상속할 V 없음(0323은 V1 미작성 DRAFT).
- 기준 V 상속 근거: 없음.
- `SUPERSEDED`로 분해한 pair: 해당 없음. SD 노드 없음 — 수명주기(턴·배포)가 바뀌지 않는다.

### Node registry

| Node | 레벨 | 계약 / 본문 절 | provenance | 기준선 출처 / 대체 node |
|---|---|---|---|---|
| R-01 | R | §7 AC1 결정형 계약 잔재 0 | NEW | — |
| R-02 | R | §7 AC5 현재 문서·ADR-014 | NEW | — |
| AR-01 | AR | §7 AC2·AC3 · §10 SDK hook 조립 경계(어댑터 → SDK) | NEW | — |
| AR-02 | AR | §7 AC4 Claude 플러그인 패키지 레이아웃 | NEW | — |
| AR-03 | AR | 개별 SDK hook 정책(턴 종료·계획 파일 셀) | INHERITED | 0211 ΔV6 D-115 · `adapter.turnEnd.test.ts` |
| MD-01 | MD | §10 `mergeHooks` 이벤트별 이어 붙이기 | NEW | — |
| R-02 (ΔV1) | R | §7 AC5 추가 — 옛 모델 서술·지운 하위 절 참조 0 · 어댑터 문서 hook 절 하나 | CHANGED | V1 R-02 |

### Pair registry

| Pair | left ↔ right | requiredness | production path `start → edges → end` | 시험 (보호 원본 / UT) | 핵심 자리(§10) | 작업 |
|---|---|---|---|---|---|---|
| VP-01 | R-01·R-02 ↔ AT-01 | REQUIRED | 저장소 소스·문서 → 문자열 스윕 | `tests/legacy-hook-contract.test.ts` | — | T3 |
| VP-02 | AR-01 ↔ IT-01 | REQUIRED | `sendPrepared` → `ClaudeAdapter` 조립 → `query(options.hooks)` → PreToolUse 콜백 | `tests/adapter.sdk-hooks.test.ts` | C1 · M1 · M2 | T1 |
| VP-03 | AR-02 ↔ IT-02 | REQUIRED | `deploy('claude')` → `renderClaudeHarnessPlugin` → dist | `tests/deployer.plugin-layout.test.ts` + 기존 `deployer.test.ts` | C3 · M4 | T2 |
| VP-04 | MD-01 ↔ UT-01 | REQUIRED | `mergeHooks(…fragments)` | 구현자 — `adapt.test.ts` `describe('mergeHooks')` 규칙 칸 3분기(§10) | C2 · M3 | T1 |
| VP-05 | AR-03 ↔ IT-03 | REGRESSION | 어댑터 → Stop·PostToolUse 콜백 → 턴 종료·계획 파일 | 기존 `adapter.turnEnd.test.ts` · `adapter.plan-file.test.ts` · `turn-end-hook.test.ts` | — | T1 |
| VP-01 (ΔV1) | R-01·R-02 ↔ AT-01 | REQUIRED | 저장소 소스·현재 문서 → 문자열 스윕(이름 8형 + 문서 서술 3형) · `adapters.md` 제목 구조 | `tests/legacy-hook-contract.test.ts`(원본 변경) | — | T3 |

---

# Part II — Technical Design

## 8. Research — 현재 코드와 계약

| 발견 / 제약 | 근거 |
|---|---|
| 결정형 계약 정본 95줄 — 이벤트 9종·맥락·결정·핸들러·집합·`resolveHookDecisions`(deny>ask>allow) | `app/src/agent/adapters/common/hooks.ts` |
| Claude 변환기와 그 보조 — 이벤트 표 · `adaptHooks` · `ClaudeHookInputLike` · `toContext` · `toClaudeHookOutput` · `makeClaudeHookCallback` | `adapt.ts:189-226` · `:306-406` |
| `adaptHooks(undefined)`는 `set.normalized`를 읽다 던진다 — `hooks` 없는 요청은 지금 조립 중 실패 | `adapt.ts:209-211` · IT-01 red 8 |
| 결정 `allow` → `permissionDecision: 'allow'` 로 승인 콜백 우회 가능(쓰이지 않는 경로) | `adapt.ts:350-351` |
| 입력은 늘 빈 집합 | `extensions/common/builder.ts:90-91` |
| `TurnExtensions.hooks` 필수 필드 · import | `adapters/common/turn.ts:23` · `:114-115` |
| SDK hook 조립 자리(조각 7개 + PostCompact) | `adapter.ts:732-775` |
| `routeSessionId`는 조립 외에 권한 모드 관측에서도 쓴다 — 지우지 않는다 | `adapter.ts:534` · `:1030` |
| 플러그인 `hooks/` 스캐폴드 — 읽는 코드 0 | `extensions/claude/plugin.ts:62` · `:68` · `deployer.ts:12` 주석 · `node/infra/config/paths.ts:9,12` 주석 |
| SDK 타입 — 조각은 `Options['hooks']` = `Partial<Record<HookEvent, HookCallbackMatcher[]>>` | `@anthropic-ai/claude-agent-sdk` `Options` · `plan-file.ts:123`이 이미 `Pick<Options,'hooks'>`를 쓴다 |

### SDK hook 조립 실측 (base `4c5f9ba`, 옛 필드 `{normalized:{}}`로 턴 1회)

| 이벤트 | 매처(조각 순서) | 매처 문자열 |
|---|---|---|
| PostToolUse | 계획 파일 기록 (+ 출력 파일 쓰기 수집) | `Write\|Edit` |
| Stop | 계획 파일 셀 정리 (+ 출력 파일 종료 수집) · 턴 종료 | 없음 |
| UserPromptSubmit | 입력 수신 | 없음 |
| PreToolUse | 작업 폴더 가드 · MCP 제외 | 없음 |
| PostCompact | 압축 요약 | 없음 |

### 전수 조사

| 대상 | 검색/방법 | N | 의미 |
|---|---|---:|---|
| 잔재 이름이 있는 파일(코드·시험·스크립트) | AT-01 사본을 base에서 실행 → 오프렌더 목록 | 66 | 프로덕션 5(`common/hooks.ts`·`common/turn.ts`·`claude/adapt.ts`·`claude/adapter.ts`·`extensions/common/builder.ts`) + 스모크 3(`scripts/smoke-{context-usage-sdk,native-plugin-skills,opencode-retention}.mjs`) + 시험·픽스처 58 |
| 그중 `hooks: { normalized` 픽스처 | 같은 목록 | 61 | 줄 삭제만 — 단언 불변 |
| 잔재 이름이 있는 현재 상태 문서 | AT-01 문서 스윕 | 4 | `arch/backend/{adapters,overview,provider-runtime,terms}.md` |
| 이름은 없지만 옛 모델을 서술하는 문서 줄 | `rg -n -i 'hook' docs/arch docs/*.md` 판독 | 4파일 | `standardization.md:7,36,42,108,113,144,180-183,219` · `GLOSSARY.md:84` · `ARCHITECTURE.md:18` · `overview.md:110,205` — ΔV1 정정·추가는 [§19-A](#19-a-δv1--구현-r1-plan_gap-정정) |
| 지울 `describe` 블록 | `rg -n "describe\(" adapt.test.ts` | 4 | `adaptHooks`(387) · `toContext`(401) · `toClaudeHookOutput`(425) · `makeClaudeHookCallback`(454) — `mergeHooks`(496)·`withPostCompactHook`(521)은 남긴다 |
| SDK hook 조각 운반 줄 | census A(§10) | 8 | 전부 `adapter.ts:734-773` |
| 플러그인 스캐폴드·hooks 필드 운반 줄 | census B(§10) | 4 | `adapter.ts:736` · `plugin.ts:62,68` · `builder.ts:91` |

### 수치 / 전칭 표현 검산

- 66 = 5 + 3 + 58 · 오프렌더 항목 77(파일×이름).
- "늘 비어 있다" 반례: `hooks:` 를 채우는 프로덕션 자리 `rg -n "hooks:\s*\{" app/src -g '!*.test.*' -g '!*.testfixture.*'` → 10줄 = `builder.ts:91`(빈 정규 집합) 1 + SDK hook 조각 팩토리 9(`adapt.ts` 3 · `workspace-guard.ts` 2 · `mcp-exclusion.ts`·`plan-file.ts`·`output-files.ts` 각 1) — 정규 hook을 채우는 자리 0.
- 문서 앵커 확인: `adapters.md:348`(§3.2.5) · `standardization.md:36` · `GLOSSARY.md:84` 실재.

## 9. Architecture / Data & Control Flow — AS-IS → TO-BE

### AS-IS — 현재 구조와 문제 발생 경로

- 관련 V node: `AR-01`, `AR-02`, `MD-01`
- 현재 책임 소유자: 어댑터 공통(`adapters/common/hooks.ts`)이 결정형 계약을, Claude 어댑터(`adapt.ts`)가 그 변환기와 SDK hook 조각 병합을 소유한다.
- 현재 흐름: `ExtensionBuilder.build` → `TurnExtensions{hooks:{normalized:{}}}` → `adaptHooks`(빈 결과 `{}`) + 내부 조각 7 → `mergeHooks(...object[])`(타입 없음) → `withPostCompactHook` → `query(options.hooks)`.
- 문제: 비어 있는 입력과 결정 반환 계약이 "hook이 허가를 바꿀 수 있다"는 모델을 코드·문서에 남긴다. `object` 타입 조각은 잘못된 이벤트 키를 컴파일러가 잡지 못한다.

```text
builder.ts {hooks:{normalized:{}}} → adaptHooks → {} ┐
plan-file · output-files · input-receipt · turn-end · workspace-guard · mcp-exclusion ┘→ mergeHooks(object[]) → withPostCompactHook → query
```

### TO-BE — 변경 후 목표 구조와 동작 경로

- 변경 후 책임 소유자: Claude 어댑터만 SDK hook을 갖는다(어댑터 내부 정책). 하네스 중립 hook은 0345의 에이전트 hook(관찰 전용)이 맡는다.
- 변경 후 흐름: `TurnExtensions`(hooks 없음) → 내부 조각 7 → `mergeHooks(...ClaudeHookFragment[])` → `withPostCompactHook` → `query(options.hooks)`.
- 유지: 조각 팩토리 7개 · 병합 순서 · PostCompact 합성 · `canUseTool` 배선. 제거: 결정형 계약 전부 · `hooks/` 스캐폴드.

```text
plan-file · output-files · input-receipt · turn-end · workspace-guard · mcp-exclusion → mergeHooks(ClaudeHookFragment[]) → withPostCompactHook → query
```

### AS-IS → TO-BE Delta

| 비교 축 | AS-IS | TO-BE | 변경 이유 | V / 구현·검증 연결 |
|---|---|---|---|---|
| 책임/소유권 | 공통 결정형 계약 + Claude 변환기 | Claude 어댑터 내부 정책만 | D-001·D-003 | AR-01 / VP-02 · `common/hooks.ts` 삭제 |
| data/control flow | `adaptHooks` 빈 조각이 병합에 낀다 | 내부 조각 7개만 | D-001 | AR-01 / VP-02 · `adapter.ts:736` 삭제 |
| state/contract | `TurnExtensions.hooks` 필수 · 조각 `object` | 필드 없음 · 조각 `ClaudeHookFragment` | D-001·D-003 | MD-01 / VP-04 · `turn.ts` · `adapt.ts` |
| error/lifecycle | `hooks` 없으면 조립 중 TypeError | 필드 자체가 없다 | D-001 | AR-01 / VP-02 |
| 배포 레이아웃 | 빈 `hooks/` 생성 | 만들지 않음 | D-005 | AR-02 / VP-03 · `plugin.ts` |
| test seam | 시험 픽스처 61곳이 옛 필드를 채운다 | 픽스처에서 줄 삭제 | D-001 | VP-01 스윕 |

### 핵심 책임 분리

| 모듈/레이어 | 책임 | 입력/출력 | 누가 import/호출 |
|---|---|---|---|
| `adapters/claude/adapt.ts` | SDK hook 조각 병합·턴 종료·입력 수신·PostCompact 합성 | `ClaudeHookFragment[]` → `ClaudeHookFragment` | `adapter.ts` |
| `adapters/claude/{plan-file,output-files,workspace-guard,mcp-exclusion}.ts` | 개별 SDK hook 정책 | 정책 입력 → `ClaudeHookFragment` | `adapter.ts` |
| `features/extensions/claude/plugin.ts` | Claude 플러그인 패키지 렌더 | 스킬 루트·MCP → dist | `deployer.ts` |

## 10. 계약 / 타입 / 강제 지점

| V node / pair | 계약/필드 | SSOT | 누가 | 언제 강제 — 자리 목록 | 자리 검색 명령 · 제외 줄(사유) | 핵심 | 규칙 칸 → UT 입력 칸 | 실패 의미 |
|---|---|---|---|---|---|---|---|---|
| AR-01 / VP-02 | SDK hook 조각 조립(D-003) | `adapter.ts` 조립 자리 | `ClaudeAdapter` | `adapter.ts:734-773` 8줄 | A: `rg -n 'mergeHooks\|withPostCompactHook\|make\w+Hook\(' app/src/agent -g '!*.test.*' -g '!*.testfixture.*'` → 19줄 · 운반 8 · 미분류 0(선언 8·주석 1·import 2는 운반 아님) | `C1` — cite AC2·AC3 · oracle `adapter.sdk-hooks.test.ts` · M1·M2 | 해당 없음(IT) | 정책 하나가 조용히 빠진다 |
| MD-01 / VP-04 | `mergeHooks` 이어 붙이기 | `adapt.ts` `mergeHooks` | 어댑터 | `adapt.ts` `mergeHooks` 본문 | 같은 census의 선언 줄 | `C2` — cite MD-01 · oracle `adapt.test.ts` · M3 | ① 조각 0·전부 hooks 없음 → `{}` ② 한 조각 → 그대로 ③ 같은 이벤트 두 조각 → 앞 조각 매처가 먼저, 둘 다 남음 | 앞 정책 매처 유실 |
| AR-02 / VP-03 | 플러그인 레이아웃(D-005) | `plugin.ts` `renderClaudeHarnessPlugin` | 배포기 | `plugin.ts:62,68`(지울 줄) | B: `rg -n 'hooksDir\|extensions\.hooks\|hooks: \{ normalized' app/src/agent -g '!*.test.*' -g '!*.testfixture.*'` → 4줄 · 운반 4 · 미분류 0 | `C3` — cite AC4 · oracle `deployer.plugin-layout.test.ts` · M4 | 해당 없음(IT) | hook 자산 자리가 되살아난다 |
| R-01 / VP-01 | 지운 이름 8형 | AT-01 가드의 `REMOVED` 표 | 시험 | 코드·스크립트·현재 문서 전부 | 가드 자신이 스윕 | 비핵심(가드) | 측정력 표본 6행 | 잔재가 다시 들어온다 |

- 자리 목록은 census A·B 모두 미분류 0(설계 턴 실행). census B의 4줄은 지우는 줄이라 TO-BE에서 0줄이 된다 — 검증자는 같은 명령으로 0줄을 확인한다.
- **선언 경계**: SDK hook 콜백의 개별 판정(가드 경로 해석·MCP 서버 매칭·계획 파일 경로)은 범위 밖 — 기존 단위 시험(`workspace-guard.test.ts`·`mcp-exclusion` 시험·`plan-file` 시험)이 잠그고 0343은 바꾸지 않는다. 승인 콜백(`makeCanUseTool`) 판정도 같다.
- 열린 입력 집합: AT-01은 지운 이름의 닫힌 목록 8형만 판정한다 — 측정력 표본 6행(양·음)으로 자기 오탐·미탐을 고정한다.
- 같은 규칙의 여러 레이어: 해당 없음.
- 선택적 필드: `TurnExtensions.outputFiles` 미지정·`runtimeToolContext` 미지정이면 출력 파일 조각은 `{}`(`output-files.ts:188`) — IT-01이 꺼짐·켜짐 둘 다 잰다.
- 시간·부하 시험: 해당 없음.
- 창 밖 정정: 해당 없음.

## 11. 구현 설계

| 변경/신규 파일 | 책임 | 변경 내용 | 테스트 seam |
|---|---|---|---|
| `app/src/agent/adapters/common/hooks.ts` · `hooks.test.ts` | 결정형 계약 | **삭제** | AT-01 |
| `app/src/agent/adapters/common/turn.ts` | 턴 계약 | `import type { NormalizedHookSet }`(23) · `hooks` 필드와 주석(114-115) 삭제 | 타입 |
| `app/src/agent/adapters/claude/adapt.ts` | SDK hook 조각 | `../common/hooks` import · `NORMALIZED_TO_CLAUDE_EVENT`·`adaptHooks`·`ClaudeHookInputLike`·`toContext`·`toClaudeHookOutput`·`makeClaudeHookCallback` 삭제, 쓰이지 않게 된 SDK 타입 import(`HookJSONOutput`·`SyncHookJSONOutput`·`*HookSpecificOutput`) 정리. `export type ClaudeHookFragment = Pick<Options, 'hooks'>`를 두고 `makeTurnEndHook`·`makeInputReceiptHook`·`mergeHooks`·`withPostCompactHook`의 조각 타입을 그것으로 좁힌다. **`mergeHooks` 본문 줄 `merged[event] = [...(merged[event] ?? []), ...matchers]`은 그대로 둔다**(M3 좌표). `withPostCompactHook` 주석의 "adaptHooks 결과" 표현을 고친다 | UT(VP-04) |
| `app/src/agent/adapters/claude/{workspace-guard,mcp-exclusion,output-files}.ts` | 개별 정책 | 조각 반환 타입을 `ClaudeHookFragment`로(본문 불변) | 기존 UT |
| `app/src/agent/adapters/claude/adapter.ts` | 조립 | `adaptHooks` import·호출(736) 삭제, 조립 주석을 "어댑터 내부 정책 조각 병합"으로. 나머지 조각 순서·인자 불변(M1·M2 좌표 유지) | IT-01 |
| `app/src/agent/features/extensions/common/builder.ts` | 확장 조립 | `hooks: { normalized: {} }`와 주석(90-91) 삭제 | 기존 시험 |
| `app/src/agent/features/extensions/claude/plugin.ts` · `deployer.ts` · `app/src/node/infra/config/paths.ts` | 플러그인 레이아웃 | `hooksDir` 선언·mkdir 삭제("디렉토리 4곳" 주석 → 3곳), 헤더·레이아웃 주석에서 hooks 제거 | IT-02 |
| `app/src/agent/adapters/claude/adapt.test.ts` | UT | `adaptHooks`·`toContext`·`toClaudeHookOutput`·`makeClaudeHookCallback` describe 삭제, `mergeHooks` 규칙 칸 3분기(§10) 보강 | VP-04 |
| 시험·픽스처 58파일 · 스모크 3파일 | 픽스처 | `hooks: { normalized: {} }`(와 같은 꼴) 줄 삭제 — 단언 불변. `deployer.test.ts`의 `sources/hooks` 시드는 둬도 된다(IT-02가 같은 형태를 잰다). 단언 예외·추가 파일은 ΔV1 [§19-A](#19-a-δv1--구현-r1-plan_gap-정정) | VP-01 |
| `docs/decisions/014-hooks-observe-only.md` (신규) · `docs/decisions/README.md` | ADR | 맥락 · 결정(D-001·D-002·D-003·D-004·D-005) · 근거 · 포기한 것(결정형 hook · 엔진 hook 자산 · 도구 정책 포트) · invariant("SDK hook은 어댑터 정책만 · 어떤 hook도 allow를 내지 않는다") · 후속(0344~0346 새 ADR) | AT-01 |
| `docs/arch/backend/adapters.md` | 현재 구조 | §3.2를 "SDK hook = 어댑터 내부 정책" 표(7개·이벤트·역할·차단 여부)로 다시 쓰고 §3.2.1~3.2.5의 중립 모델 서술·코드 블록 삭제, 104·149·252행 표 정정, `Decision rationale: ADR-014` | AT-01 |
| `docs/arch/backend/{standardization,overview,terms,provider-runtime}.md` · `docs/GLOSSARY.md` · `docs/ARCHITECTURE.md` | 현재 구조·용어 | §8 표의 줄 정정 — hook 축은 "배포하지 않는다(ADR-014)", 용어에 SDK hook 추가·`NormalizedHookSet` 행 삭제, `TurnExtensions` 구성에서 hooks 삭제 | AT-01 · `check-doc-inventory.mjs --check` |

### 테스트 가능성

- 별도 순수 파일: 해당 없음 — 조립은 SDK `query` mock으로 관측한다(`adapter.turnEnd.test.ts`와 같은 seam).
- 기존 메커니즘 재사용: `prepared.testfixture.ts` `sendPrepared`가 cold spawn 순서(준비 → 전송)를 그대로 밟는다.
- 순서 관측: 이벤트별 매처 배열 순서 = 조각 순서. IT-01은 이벤트별 개수·매처 문자열을, `adapter.turnEnd.test.ts`는 Stop 공존을 잰다.

## 12. End-to-end 영향

```text
adapter 내부 조각 7 → mergeHooks → withPostCompactHook → SDK query(options.hooks) → CLI hook 실행 → NormalizedEvent(turn.ended·output.captured·session.compacted …)
```

- producer 기준: 조각 팩토리 7개의 반환이 정본이다. consumer(SDK)는 이벤트별 매처 배열을 그대로 쓴다.
- 파생 합성값 우회: 없음.

| 기존 소비처 | 값 증가/변경 시 영향 | 회귀 AC |
|---|---|---|
| `query(options.hooks)` | 키·매처 수 불변 | AC2 |
| `canUseTool` 배선(`adapter.ts:780-`) | 불변 | AC3 |
| `deploy` 백업·롤백(`deployer.test.ts`) | 디렉토리 하나 적어짐 | AC4 · VP-03 |

## 13. Lifecycle / 오류 / 정리

- 생성/시작·취소·종료: SDK hook 수명은 턴과 같다 — 변화 없음.
- retry/timeout: 해당 없음.
- cleanup: 예전 배포의 빈 `hooks/`는 다음 배포의 dist 교체로 사라진다.
- **다중 저장소 쓰기**(산출 문서): 설계 커밋이 쓰는 곳은 `0343/plan.md`·`gate.json`·`tests/` · `INDEX.md`(0343 행 추가 · 0323 행 제거 · 후보 표 분할 후속 4행) · `archive/handoffs/INDEX-history.md`(0323 종료 행) · `0323/plan.md` 머리 주석. 한 커밋이라 부분 실패 조합이 없다 — 0323이 보드와 이력 양쪽에 있거나 양쪽에 없는 상태는 훅(`check-handoff.mjs`)이 보드 형식으로 막는다.

## 14. 성능 / 상한 / 최적화

- 새 출력·요청: 없음. 구조적 목표: 프로덕션 파일 1개 삭제, 정규 hook 줄 0.
- 잃는 부수 효과: 없음 — 빈 입력의 변환 결과는 늘 `{}`였다.

## 15. 외부 구현 포트 / 문서 계약

- 외부/배포가 구현할 port: 없음 — 폐쇄망 포크 확장 표면(`guides/closed-network-extensions.md`)에 정규 hook seam 0건.

## 16. 기존 결정·규칙과의 관계

| 기존 결정/규칙 | 출처 | 본문에서 건드리는 문장 | 결과 |
|---|---|---|---|
| "claude-side in-process `NormalizedHookSet`은 유지된다" | `adapters.md` §3.2.5 | §11 adapters.md 행 | 변경(ADR-014) |
| hook/lifecycle "정규화하지 않고 엔진별 분리" · hook full-plugin 설계 대기 | `standardization.md:7,36` | §11 문서 행 · D-005 | 변경 — 엔진 hook 자산 배포 안 함, 관찰은 에이전트 hook(0345) |
| 0323 D-012·D-013 | `0323/plan.md` §3 | D-007 | SUPERSEDED |
| 작업 폴더 가드는 모든 모드보다 먼저 PreToolUse에서 deny | `guides/workspace-isolation-permissions.md:28` | AC3 | 유지 |
| 버스 구독 순서 불변식 | `agent/AGENTS.md` §단일 턴 이벤트 파이프라인 | 없음 | 유지(0344 범위) |
| ADR-012 결정 5(턴 이벤트 순번 없음) | `decisions/012-execution-contexts.md:20` | 없음 | 유지(D-013, 0344 범위) |

## 17. 리스크 / 트레이드오프

| 리스크 | 완화/결정 |
|---|---|
| 픽스처 61곳 일괄 삭제 중 단언까지 건드림 | 줄 삭제만 허용(§11). VP-05 회귀 · 전체 vitest는 CI |
| 조각 타입을 좁히다 조립 모양이 바뀜 | IT-01이 이벤트·매처 수·매처 문자열을 잠근다. 핵심 자리 C1·C2 변이 |
| 문서에서 현재 사실까지 지움 | AT-01은 이름만 막는다 — adapters.md §3.2에 SDK hook 7개 표를 남기는 것은 검증자 체크리스트 |

- 되돌리기 어려운 결정: 없음(삭제한 코드는 git에 남고 저장 형식 변경 0).
- 신규 의존성: 없음.

## 18. 영향 받는 파일 / 문서

- `app/src/agent/adapters/common/{hooks.ts,hooks.test.ts,turn.ts}` · `app/src/agent/adapters/claude/{adapt.ts,adapt.test.ts,adapter.ts,workspace-guard.ts,mcp-exclusion.ts,output-files.ts}` · `app/src/agent/features/extensions/{common/builder.ts,claude/plugin.ts,claude/deployer.ts}` · `app/src/node/infra/config/paths.ts`
- 시험·픽스처 58파일 · `app/scripts/smoke-{context-usage-sdk,native-plugin-skills,opencode-retention}.mjs` · 보호 시험 사본 3파일
- `docs/decisions/{014-hooks-observe-only.md,README.md}` · `docs/arch/backend/{adapters,standardization,overview,terms,provider-runtime}.md` · `docs/GLOSSARY.md` · `docs/ARCHITECTURE.md`

## 19. 게이트와 시간 분배

### 시간 분배 (이 PC에서 측정)

| 작업 | pair 시험(실행 시간) | 핵심 자리 × 항 변이 수 × oracle 시간 | 합 | 예산 |
|---|---|---|---|---|
| T1 — 결정형 계약 삭제 · 타입화 · 픽스처 | VP-04 `adapt.test.ts` 0.7s · VP-02 1.1s · VP-05 3파일 ~3.0s | C1 ≤44 × 1.1s · C2 ≤38 × 0.7s · M1~M3 3 × 1.1s | ≤ 88 s | 330 s |
| T2 — 플러그인 스캐폴드 | VP-03 2파일 ~1.8s | C3 0항 · M4 1 × 0.8s | ≤ 3 s | 90 s |
| T3 — 문서·ADR·스윕 | VP-01 0.8s | — | ≤ 1 s | 60 s |
| 전체 | | | **≤ 92 s** | **600 s** |

- 측정 방법: 각 시험 파일을 `node node_modules/vitest/vitest.mjs run <파일>`로 실행(보호 시험은 base에서 red 실행 시간) · `gate.mjs 0343 --dry-run`의 항 수(C1 44 · C2 38 · C3 0). 변이는 이번 라운드 변경 줄만 돌아 실제는 상한보다 작다.
- 예산을 넘던 안: 없음. C3은 항 0이라 등록 변이 M4가 자리를 잰다.

### gate.json

[`gate.json`](gate.json) — `base` `4c5f9ba22fd035fb202c5bf62e918b1085de34d5` · 보호 시험 3 · pair 5 · 핵심 자리 3 · 등록 변이 4 · 작업 3. ΔV1은 C2 `lines`만 고쳤다(§19-A).

### 그 밖의 gate

- 적용할 하위 가이드: `app/AGENTS.md §better-sqlite3 ABI · 제약 환경 게이트 가이드` — 전부 비-DB 시험이다.
- 구현 마지막: 전체 게이트 PASS + `npm run lint && npm run typecheck` + `node scripts/check-doc-inventory.mjs --check`(문서 링크) · CI는 GitHub Actions.
- 사람 실기: 없음.

### 19-A. ΔV1 — 구현 r1 PLAN_GAP 정정

**판정: READY.** 구현 r1의 PLAN_GAP 2건은 둘 다 설계가 받는다 — C2 좌표를 TO-BE로 옮기고(①), 앞선 handoff 보호 시험의 지운 필드 9줄을 이 설계 커밋이 원본·사본 함께 지운다(②, D-018). r1 산출을 다시 읽다 찾은 문서 잔재 5줄과 시험 제목 1건은 열거에 넣고 AT-01로 잠근다(③ — verify 전이라 확장 창 안).

**① PLAN_GAP 1 — C2 좌표.** `lines` `150-320`(base 406줄 좌표) → `176-259`(r1 `adapt.ts` 259줄: `ClaudeHookFragment` 178 · `mergeHooks` 207-219 · `withPostCompactHook` 240-259). C1 `adapter.ts:700-800`(조립 731-780)과 C3 `plugin.ts:55-80`(파일 86줄)은 r1에서도 맞다. `gate.mjs 0343 --dry-run` → 항 C1 43 · C2 19 · C3 0, 이번 라운드 항 변이 0(r1 변경 줄은 삭제·타입·주석뿐)이라 등록 변이 M1~M4가 세 자리를 잰다.

**② PLAN_GAP 2 — 앞선 handoff 보호 시험(D-018).**

| handoff | 원본 → 사본 | 바꾼 줄(원본 기준) | r1 head `typecheck` |
|---|---|---|---|
| 0333 | `tests/claude-input.cli.integration.test.ts` → `app/src/agent/app/claude-input.cli.integration.test.ts` | `:107` 줄 삭제 · `:245` `{ skills: [] }` | TS2353 1 · TS2322 1 |
| 0339 | `tests/managed-mcp.cli.integration.test.ts` → `app/scripts/e2e/managed-mcp.cli.integration.test.ts` | `:377·:491·:546` 줄 삭제 · `:444·:602` 같은 줄의 필드만 | TS2353 5 |
| 0342 | `tests/claude-context-window.cli.integration.test.ts` → `app/scripts/e2e/` 같은 이름 | `:23` 줄 삭제(앞 줄 쉼표 정리) | TS2353 1 |
| 0342 | `tests/claude-live-channel.cli.integration.test.ts` → `app/scripts/e2e/` 같은 이름 | `:23` `{ skills: [] }` | TS2353 1 |

- 기각한 안: (a) AT-01 범위를 좁히고 사본 4개를 예외로 등록 — `typecheck` 9건이 남아 `ci.yml`이 red다(r1 head 실측 exit 2). (c) `TurnExtensions.hooks?`를 남김 — D-001 위반.
- 원본과 사본을 한 커밋에 둔다 — 훅은 원본이 바뀐 커밋에서 사본이 원본과 같기를 요구한다(`check-handoff.mjs` `checkProtected`). 사본 변경은 보호 시험 동기화라 구현 산출이 아니다.
- 의미 불변: diff는 그 필드 줄뿐이다(원본 4파일 +5 −10). 0333의 `hook` 고정물(설치된 사용자 플러그인의 `hooks/hooks.json`)은 네이티브 플러그인 hook이라 D-005와 무관해 그대로다.
- 결과(이번 턴): `npm run typecheck` exit 0 · 모든 handoff 보호 사본 28개 원본과 동일 · 0343 보호 시험 3파일 15/15(문서 검사 추가 전).

**③ 설계 턴이 찾은 잔재(열거 추가 · AC5 추가 · AT-01 원본 변경).** r1 뒤 현재 문서 5줄이 지운 모델을 가리킨다 — `adapters.md`에는 이제 §3.2 하위 번호 절이 없다.

| 자리 | 지금 | r1.1 처리(예) |
|---|---|---|
| `docs/arch/backend/adapters.md:1` | 제목 `…·Hook 정규화)` | `…·Hook 경계)` — `ARCHITECTURE.md:18`과 같은 이름 |
| `docs/arch/backend/adapters.md:213` | `(§3.2.5)` | `(§3.2)` |
| `docs/arch/backend/standardization.md:38` | "adapters.md §3.2 의 hook 정규화 분석을 근거로 채택됐다" — 지운 분석 | `Decision rationale: ADR-014` 링크 |
| `docs/arch/backend/standardization.md:143` | "`agents/`·`hooks/` 는 빈 스캐폴드" · `(adapters.md §3.2.5)` | `hooks/`는 두지 않는다(D-005, ADR-014) · `(adapters.md §3.2)` — V1 §8이 열거한 base `:144` |
| `docs/claude-code-spec.md:421` | `[adapters.md §3.2.5](…)` | `§3.2` |
| `app/src/agent/adapters/claude/adapter.fork.test.ts:107` | 제목 `… permissions and hooks to the display session …` — 그 단언은 r1이 지웠다 | `… and permissions …`(AT-01 밖 — 검증자 확인) |

- AT-01 원본 변경: `STALE_DOC` 3형(`hook 정규화` · `adapters.md … §3.2.N`과 `[§3.2.N](…adapters.md)` · `adapters.md` 안 `§3.2.N`)과 양성 짝(`### 3.2 Hook` 하나 · `3.2.N` 제목 0), 측정력 표본 10행.
- 0343 보호 시험 3파일을 prettier 형식으로 맞췄다(IT-01은 형식만) — `npm run lint`의 `--fix`가 사본을 바꾸던 r1 함정이 없어진다.
- 실패 확인(이번 턴): 현재 트리 → `1 failed | 7 passed (8)`, 발견은 정확히 위 문서 5줄. 문서 5줄을 고친 모사 트리 → 8/8 · `check-doc-inventory --check` 링크 OK(모사 뒤 되돌림).

**§11 정정(r1 보고 수용).**

| 항목 | V1 | ΔV1 | 근거 |
|---|---|---|---|
| `adapter.fork.test.ts` 단언 | "단언 불변" | 정규 `on-prompt` 핸들러의 세션 ID 라우팅 단언(`for rawId`)은 대상 `adaptHooks(…, routeSessionId)`와 함께 지운다. `routeSessionId`의 남은 소비처(권한 모드 관측 `adapter.ts:1028`)는 같은 시험의 `permission` 단언(`:146`)이 잠근다 | D-001 |
| `builder.test.ts` | 같음 | `hooks` 단언 2 → `not.toHaveProperty('hooks')` 1 | D-001 · AC1 |
| `adapters.md` §3.2.6 | §3.2.1~3.2.5 삭제 | §3.2.6(정규 hook 소스 신뢰 모델)도 대상이 없어 삭제 — 관찰 hook 노출·신뢰는 0345 | D-001 · D-006 |
| `standardization.md:176-183` | §8 "옛 모델 서술 줄" | `StandardConformance.hook`(표준 없음 · 엔진 실행 모델)은 엔진 적합성 서술이고 ADR-014와 맞는다 — 유지. `:218`(표준이 생기면 승격)도 유지 | ADR-014 |
| `app/scripts/ui-thread-rules.mjs` | 누락 | 보호 시험 위치 `scripts/policy/`는 규칙 (n) 등록이 필요하다 — `ALLOWED.n.policy` 1행(r1 선조치를 설계가 받는다) | `check-ui-thread` (n) |
| 앞선 handoff 보호 사본 4개 | 열거 밖 | D-018 — 이 설계 커밋이 처리, 구현자는 만지지 않는다 | ② |

**Delta V.** Node R-02 CHANGED(AC5 추가), 나머지 INHERITED. Pair VP-01 REQUIRED(AT-01 원본 변경) — VP-02~VP-05·핵심 자리 C1·C3·등록 변이 M1~M4는 그대로이고 C2는 좌표만 바뀐다. `ACTIVE 결정 ↔ AC` 대조는 §3 갱신 메모(충돌 0).

**시간 분배(ΔV1, 이 PC).** 정정 모사 트리(문서 5줄 · 시험 제목 고침)에서 전체 게이트를 라벨 `design-sim`으로 돌렸다(결과 파일은 지움) → **PASS 17 s / 600 s** · 보호 3/3 · pair 5/5 · 변이 4 red.

| 작업 | 실측 항목 | 예산 |
|---|---|---|
| T1 | VP-04 1.0 s · VP-02 1.5 s · VP-05 1.5 s · M1 1.7 s · M2 1.6 s · M3 1.2 s | 330 s |
| T2 | VP-03 1.2 s · M4 1.1 s | 90 s |
| T3 | VP-01 1.1 s | 60 s |
| 전체 | 위 합 + oracle 기준 실행 3회 · 시작 비용 = 17 s | 600 s |

**r1.1 의무(구현자).**

1. 0343 보호 사본 3파일은 이 설계 커밋이 원본과 같게 맞췄다 — 복사할 것이 없다. 앞선 handoff 보호 사본 4개(D-018)도 만지지 않는다.
2. ③ 표의 문서 5줄을 고친다(표현은 자유 · AT-01과 `check-doc-inventory --check` 통과). `adapter.fork.test.ts:107` 제목에서 hook 라우팅 서술을 지운다 — 단언 불변.
3. `gate.mjs 0343 --label r1.1` 전체 PASS → `npm run lint`(자기 변경 밖 autofix는 되돌린다) · `npm run typecheck` exit 0 → `[구현자 기입] (r1.1)` · `Criteria-Met: N/5`.

## READY self-review

- [x] Decision Ledger의 ACTIVE/SUPERSEDED/OPEN이 여러 턴의 결정을 보존하고, 조건절·이유절을 재해석하지 않았다.
- [x] Part I만 읽어도 완료 상태가 이해되고, 각 핵심 동작이 AC와 Technical Design에 연결된다.
- [x] Technical Design에 AS-IS·TO-BE가 같은 축으로 있고, Delta의 각 변경이 파일·AC에 추적된다.
- [x] 수치·전칭 표현·외부 규약·문서 앵커·기존 테스트 인용을 실측했다.
- [x] 각 AC가 실행 가능한 동작 기준·보호 시험·프로덕션 도달 경로를 가진다. semantic 목표를 structural proxy로 검증하지 않는다.
- [x] V mode·기준이 맞고, 모든 NEW/CHANGED node에 같은 레벨 REQUIRED pair, 영향받은 INHERITED node에 REGRESSION pair가 있다.
- [x] **보호 시험 원본이 `tests/`에 있고 현재 코드에서 실패함을 확인했다**(설계 커밋에 사본 없음).
- [x] §10 자리 목록이 census 미분류 0이고, 핵심 자리마다 원문 인용과 좁은 oracle이 있고, 규칙 칸의 분기마다 UT 입력이 있다.
- [x] **시간 분배 합 ≤ 600초**(이 PC 측정)이고 `gate.mjs <NNNN> --dry-run`이 형식 오류 없이 읽는다.
- [x] 선언 경계는 측정한 것만 적었다. 열린 입력 집합 판정이면 fail-closed 또는 노드 종류 표가 있다.
- [x] 부팅·등록 변경의 기존 소비처, producer/consumer 양쪽 의미, 상한·one-way door를 확인했다.
- [x] INDEX `## 새 handoff 후보`에서 겹치는 행을 확인했다(겹침 0). 사람 실기로 미룬 순수 로직이 없다.
- [x] 게이트 명령이 대상 subtree의 현재 `AGENTS.md`와 충돌하지 않는다.
- [x] `ACTIVE 결정 ↔ AC` 대조 결과를 §3 갱신 메모에 적었고, 산출물 문장 규칙을 지켰다.

---

> **[구현자 기입]** 이하는 구현 턴에서 채운다. 절차 정본은 [`handoff-impl/SKILL.md`](../../../.agents/skills/handoff-impl/SKILL.md).

## [구현자 기입] 구현 보고 (r1)

| 필드 | 내용 |
|---|---|
| 구현 보고 | **PLAN_GAP 2건 — IMPL_DONE 아님.** 구현(어댑터 · 배포기 · 문서 · ADR-014)은 끝났다. 0343 자기 보호 사본 3개는 원본과 `cmp` 동일. 이전 handoff 보호 사본 4개는 원본(HEAD)으로 되돌렸고, 그 결과 발견 2가 남았다. |
| 게이트 결과 | T1 exit 2(발견 1 — 좌표). T2 exit 0 PASS(VP-03 17/17 · M4 red). T3 exit 1(VP-01 — R-01 스윕 1건, 발견 2). `evidence/gate/r1.md`는 마지막 실행 T3만 남는다. |
| 설계 대비 차이 | 단언 예외 2건 · §3.2.6 삭제 · 축별 실패 모드 아래. |
| Product/UX 파생 검토 | 해당 없음 — 사용자 대면 문자열·상태·실패 경로 0, 화면 변화 0(§5). |
| 발견 | PLAN_GAP 2 · 선조치 1 · 구현자 실수 1 · 범위 밖 1 · 환경 1. 아래. |

- 바뀐 파일: `adapt.ts`(결정형 계약·변환기·`adaptHooks` 삭제, `ClaudeHookFragment` 도입, `mergeHooks`·`withPostCompactHook` 타입화) · `adapter.ts`(`adaptHooks` 호출 삭제) · `common/hooks.ts`·`hooks.test.ts` 삭제 · `turn.ts`·`builder.ts`(`hooks` 필드 삭제) · `mcp-exclusion.ts`·`workspace-guard.ts`·`output-files.ts`(반환 타입) · `plugin.ts`(hooks 스캐폴드 삭제) · `deployer.ts`·`paths.ts`(주석) · 시험·픽스처·스모크 파일(`hooks: { normalized: {} }` 줄 삭제, 보호 사본 4개 제외) · `adapt.test.ts`(묶음 삭제 + 같은 이벤트 PreToolUse·Stop 순서 UT 1건) · `scripts/ui-thread-rules.mjs`(발견 3 선조치) · 문서 8파일 + `decisions/014-hooks-observe-only.md`(신규).
- 게이트 원문: T1 — `gate.mjs 0343 --label r1 --task T1` → `coreSite C2: term_mutants 오류 — 범위가 파일 끝(260줄)을 넘는다: app/src/agent/adapters/claude/adapt.ts:150-320` (exit 2). T2 — 경과 3s/90s · 보호 3/3 · pair 1/1(VP-03) · 변이 1 red(M4) (exit 0). T3 — 경과 0.9s/60s · pair 0/1(VP-01: `vitest 1 failed | 4 passed (5)`) (exit 1).
- 타입 검사: `npm run typecheck` exit 2 — 보호 사본 복원 뒤 TS2353 9건(`scripts/e2e/{claude-context-window,claude-live-channel,managed-mcp}.cli.integration.test.ts` 5파일 중 9행 · `src/agent/app/claude-input.cli.integration.test.ts` 2행 — `TurnExtensions`에 `hooks` 없음). 복원 전에는 exit 0이었다.
- 게이트 밖 확인: 복원 뒤 `src/agent`·`scripts/policy` 전체 vitest는 다시 돌리지 않았다. 보호 시험 3파일 중 `adapter.sdk-hooks`·`deployer.plugin-layout`은 pass, `legacy-hook-contract`는 R-02(AC5) 3건과 측정력 1건 pass · R-01 1건 fail.
- Criteria: 게이트 기준 2/5 — AC4(VP-03 pass) · AC5(R-02 시험 pass, pair는 R-01 red로 실패). AC1 미충족(VP-01 R-01). AC2·AC3(VP-02)은 T1 차단으로 게이트 미실행 — 직접 실행 `adapter.sdk-hooks` pass.
- 설계 대비 차이:
  1. `adapter.fork.test.ts`: 정규 `on-prompt` 핸들러의 세션 ID 라우팅 단언(`for rawId` 블록)을 계약과 함께 지웠다. plan §11의 "단언 불변"과 다르다. resume·sessionId·session.updated·권한 모드 라우팅 단언은 그대로.
  2. `builder.test.ts`: `hooks` 단언 2건을 지우고 `not.toHaveProperty('hooks')` 1건으로 바꿨다.
  3. `adapters.md` §3.2.6(정규 hook 소스의 신뢰 모델)은 대상이 없어져 삭제. 관찰 hook 노출·신뢰 축은 후속 에이전트 hook 설계가 다룬다.
  4. `standardization.md:176-183`(`hook` 적합성 축 예시)은 계약을 서술하지 않아 두었다.
  5. 축별 실패 모드: 대체 메커니즘 없음(삭제·타입 좁힘뿐) — 만료·공유·재진입 해당 없음. 조각 순서는 M3·IT-01이 잠근다.
- 발견 (분류):
  - **PLAN_GAP 1 (차단)** — `gate.json` `coreSites` C2 `lines: "150-320"`은 base(406줄) 좌표다. TO-BE `adapt.ts`는 259줄이라 `term_mutants.mjs:135`가 실패한다. 구현자는 `gate.json`을 바꿀 수 없다. 설계자는 설계 커밋에서 C2 `lines`를 TO-BE 좌표로 정정한다(`mergeHooks` 207행 · `withPostCompactHook` 240행, 예: `150-259`).
  - **PLAN_GAP 2 (차단)** — AC1(R-01)의 스윕 `app/src·app/scripts`에 이전 handoff 보호 사본 4개가 걸린다: 0333 `claude-input.cli.integration.test.ts`(2행) · 0339 `managed-mcp.cli.integration.test.ts`(5행) · 0342 `claude-context-window.cli.integration.test.ts`·`claude-live-channel.cli.integration.test.ts`(각 1행). 보호 사본이라 구현자가 고칠 수 없고, 지우면 `protected_check`가 막는다. 설계자가 택할 길: (a) AT-01 스윕 범위를 이 handoff가 바꾼 파일로 좁히고 이전 사본을 개수 고정 예외로 등록(AC1 정정, 권고) · (b) 이전 handoff 원본을 설계 커밋으로 고친다 — 다른 handoff의 보호 시험 변경이라 사용자 확인이 필요하다.
  - **구현자 실수 (기록)** — 픽스처 정리 중 보호 사본 4개를 수정해 커밋 훅이 막았다. 그 상태에서 얻은 이전 T3 PASS와 typecheck exit 0은 무효다. 사본은 HEAD(원본과 동일)로 되돌렸다. `protected_check`: 28개 중 불일치 0.
  - 선조치 — `scripts/ui-thread-rules.mjs`: 보호 시험 `scripts/policy/legacy-hook-contract.test.ts`가 `ALLOWED.n.policy`에 없어 `check-ui-thread`가 실패했다(HEAD에서 재현). 항목 1건 추가로 닫았다.
  - 범위 밖 — `npm run lint`(`eslint --fix`)가 HEAD에도 남은 prettier 경고 파일 121개의 포맷을 바꾼다. 되돌리고 `--fix` 없이 검사했다. 기존 상태라 후보 표 승격 대상이 아니다.
  - 환경 — `claude-input.cli.integration.test.ts`의 Claude CLI root 거부 · `opencode/v1/native-cursor.test.ts`의 better-sqlite3 바인딩 없음. 변경과 무관한 환경 서명으로 판정(HEAD 재실행은 안 했다).
- 테스트 파일 규칙: 변경 시험은 줄 삭제와 순수 단언 1건뿐 — 시간 예산·호스트 격리 대상 신규 호출 없음. `check-test-budgets.mjs` 0.
- CI: 전체 `ci.yml`은 push 뒤 GitHub Actions 확인 대상이라 이 환경에서 돌리지 않았다. 로컬 대응: `check-migrations-appendonly` · `check-test-budgets` · `check-product-naming` · `check-doc-inventory --check` · `check-ui-thread` 전부 0. `typecheck`는 발견 2로 exit 2.
- 대상 커밋: `(r1 구현 — 검증자 기입)`

---

## [구현자 기입] 구현 보고 (r1.1)

| 필드 | 내용 |
|---|---|
| 구현 보고 | **IMPLEMENTED — IMPL_DONE.** r1.1 의무 3건 완료: ③ 문서 5줄 + `adapter.fork.test.ts:107` 제목 정정(단언 불변). 보호 사본 3파일·이전 handoff 보호 사본 4개는 건드리지 않았다. |
| 게이트 결과 | [`evidence/gate/r1.1.md`](evidence/gate/r1.1.md) · **PASS** · 경과 10s / 600s · 보호 3/3 동일 · pair 5/5 · 변이 4 red(M1 1.0s · M2 1.0s · M3 0.7s · M4 0.7s) · 찾은 것 없음. |
| 설계 대비 차이 | 해당 없음 — r1.1은 문서 문장·테스트 제목만 바꿨다. 메커니즘 변경 0. |
| Product/UX 파생 검토 | 해당 없음 — 사용자 대면 문자열·상태 변화 0(§5). |
| 발견 | 환경 1 · 선조치 0. 아래. |

- 바뀐 파일(HEAD `0661b7a`·`a2b43bb` 대비): `docs/arch/backend/adapters.md`(제목 `Hook 경계` · §3.2.5→§3.2) · `docs/arch/backend/standardization.md`(근거 줄 → ADR-014 링크 · 143행 hooks 서술 정정) · `docs/claude-code-spec.md`(421행 링크 §3.2) · `app/src/agent/adapters/claude/adapter.fork.test.ts`(제목 hook 라우팅 서술 삭제, 단언 불변).
- 관측: `node .agents/skills/handoff-verify/scripts/gate.mjs 0343 --label r1.1` → PASS(`evidence/gate/r1.1.md`). `npm run typecheck` exit 0(r1의 exit 2 해소 — 보호 사본 복원 뒤 TS2353 9건은 설계 커밋 ΔV1 ②가 원본·사본을 함께 지워 닫혔다). `node scripts/check-doc-inventory.mjs --check` exit 0(generated ok · prose ok · links ok).
- `npm run lint` exit 0(error 0 · warning 20, 전부 기존 경고). `--fix`가 자기 변경 밖 파일 약 60개의 포맷을 바꿨다 — `git checkout --`으로 되돌렸고 트리에는 이번 라운드 4파일만 남는다.
- 환경: `app/node_modules`가 없어 `npm ci`로 설치했다(postinstall 성공, exit 0). 설치 전 게이트 실행은 `vitest` 모듈 부재로 실패한 무효 결과다(r1.1 판정 아님).
- Criteria: AC1(VP-01 R-01 pass) · AC2(VP-02 IT-01 pass) · AC3(VP-02 IT-01 pass) · AC4(VP-03 pass) · AC5(VP-01 R-02·ΔV1 pass) → **5/5**.
- 발견 (분류): 범위 밖 0 · 설계 공백 0 · PLAN_GAP 0.
- 테스트 파일 규칙: 변경 시험은 제목 문자열 1건뿐 — 시간 예산·호스트 격리 대상 신규 호출 없음.
- CI: 전체 `ci.yml`은 push 뒤 GitHub Actions 확인 대상이다. 이 환경에서는 gate·lint·typecheck·inventory만 돌렸다.
- 대상 커밋: `(r1.1 구현 — 검증자 기입)`

---

## [검증자 기입] 파생 이슈

| # | 이슈 | 출처 | 처리 | 상태 |
|---|---|---|---|---|
| N1 | r1.1 보고의 커밋 `bfecb746`·PR #678은 rebase 전 기록 — 공유 브랜치의 r1.1은 `cb4bf320`(PR #676) | verify 1 | 불필요 — INDEX·verify에 실제 해시 기입 | 닫힘 |
