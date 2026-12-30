# Plan — 0368-sdk-update-0-3-358

> 절차 정본은 [`handoff-plan/SKILL.md`](../../../.agents/skills/handoff-plan/SKILL.md), 협업/상태 머신은 [`docs/handoff/AGENTS.md`](../AGENTS.md).
> **문서 순서가 계약이다: Part I Product & UX Contract → Part II Technical Design.**

## 메타

| 항목 | 값 |
|---|---|
| slug | `0368-sdk-update-0-3-358` |
| 작성자 | Claude Code |
| 일자 | 2026-12-29 |
| 매핑 | 없음 — 작업 브랜치. OpenCode 2.x 교체([0369](../0369-opencode-v2-replacement/plan.md))와 독립이다 |
| 상태 | READY |
| V mode | `Delta V` |
| 기준 V | `0342-sdk-update-0-3-337:V1@25c08ae4`(`main`에서 확인) |
| 이번 V revision | `ΔV1` |
| 유효 V | `0342:V1 + ΔV1` |
| gate | [`gate.json`](gate.json) · 보호 시험 [`tests/`](tests/) 1파일 + 0342 4파일 + 0351 1파일 · 시간 예산 600초(사용자 PC) |
| 구현 주체 | **Claude** — 의존성 교체(비기능) |

# Part I — Product & UX Contract

## 1. Context / 목표

- 해결하려는 문제: Claude Agent SDK가 `0.3.337`(번들 CLI 2.1.337)에 고정돼 있어 Opus 5.6·Sonnet 5.6을 모르는 모델로 다룬다(`app/package.json:36`). 창이 200K로 줄고 기본 effort가 `high`로 나간다(§8 표 A).
- 완료 후 달라지는 것: SDK·번들 CLI가 0.3.358·2.1.358이 되고, `claude-opus-5-6`·`claude-sonnet-5-6`이 1M 창·기본 effort `medium`으로 돈다. 별칭 `opus`·`sonnet`은 5.6으로 간다.
- 성공을 사용자 관점에서 한 문장으로: 모델 목록에서 Opus 5.6·Sonnet 5.6이나 별칭을 고르면 Claude Code와 같은 창과 기본 effort로 답한다.

## 2. 사용자 의도 / 요구 출처

| 구분 | 내용 | 출처 |
|---|---|---|
| 명시 요구 | "claude: opus, sonnet 5.6 지원을 위한 sdk 업데이트" | 사용자 턴 1(2026-12-29, `/handoff-plan`) |
| 추론 의도 | 올릴 판 = npm `latest`(0.3.358). 5.6 지원이 들어온 0.3.354 이상이면 요구는 충족된다 — 추론 | 0342 D-001 선례(`latest` exact pin) |
| 추론 의도 | 첨부 설계의 Claude MCP 대기 2초(설계 표기 0376)는 이 handoff에 넣지 않는다 — 추론 | SDK 교체 없이도 독립으로 넣고 뺄 수 있다(0369 §6) |

## 3. Decision Ledger

| ID | 결정 | 이유/조건 | 출처 | 상태 | 대체 관계 |
|---|---|---|---|---|---|
| D-001 | `@anthropic-ai/claude-agent-sdk`를 `0.3.358`(`claudeCodeVersion` 2.1.358)로 exact pin 한다. 잠금 파일의 SDK와 플랫폼 바이너리 8종이 같은 판이다 | 5.6 지원은 0.3.354부터이고 `latest` = `next` = 0.3.358이다 | 사용자 턴 1 · `npm view … dist-tags` · 0342 D-001 | ACTIVE | 0342 D-001의 판 숫자 대체 |
| D-002 | 기본 effort 표에 Opus 5.6 = `medium` · Sonnet 5.6 = `medium` 행을 더한다. 다른 행은 그대로다 | 0246 D-002 "Claude Code 내장값" 승계 · CLI 2.1.354 "Changed effort to start at medium on Opus 5.6 and Sonnet 5.6" · 실측 일치 | 0246 D-002 · changelog · 실측 | ACTIVE | — |
| D-003 | 별칭 `opus` = Opus 5.6 · `sonnet` = Sonnet 5.6 | 0246 D-005 "번들 CLI의 Anthropic API 해석 버전" 승계 · 실측 `opus`→`claude-opus-5-6` | 0246 D-005 · 0342 D-003 · 실측 | ACTIVE | — |
| D-004 | 새 CLI가 더 묻거나 거절하는 셸 명령(§5 표)을 그대로 받아들인다. 앱에서 자동 허용으로 되돌리지 않는다 | CLI 2.1.347의 breaking 변경이고 되돌리는 설정이 없다. 5.6은 2.1.354 이상이 필요해 피할 수 없다 | changelog · 실측 | ACTIVE | — |
| D-005 | 0351 AT-01의 기다림(`until`)은 채널 세션의 `idle`만 끝으로 본다 | 하위 세션의 `idle`이 먼저 와서 시험이 일찍 끝난다. 두 SDK 판 모두에 있는 경쟁이고 새 판에서 더 자주 난다(§8 표 C) | 실측 | ACTIVE | — |
| D-006 | 범위 밖 — INDEX 후보로 넘긴다: ① 안전 검사가 없는 환경의 자동·계획 모드 거절을 승인 창으로 돌리기 ② SDK가 예고한 기본값 변경 두 가지 | ①은 지금 판에도 있는 문제이고 제품 정책이다. ②는 아직 기본값이 바뀌지 않았다 | 실측 · changelog | ACTIVE | — |

### 갱신 메모

- 이번 턴에서 새로 추가된 결정: D-001 ~ D-006.
- 변경된 결정: 0342 D-001의 판 숫자만 바뀐다(exact pin 규칙은 같다).
- 언급되지 않았지만 유지되는 결정: 0342 D-004(미인식 모델 200K) · D-005(권한 모드 전환 `Promise<void>`) · 0246 D-002·D-005 · 0245 D-013. **0342 D-008(1M 모델의 자동 요약 창)은 OPEN 그대로다** — 이 handoff는 그 동작을 바꾸지 않는다.
- **`ACTIVE 결정 ↔ AC` 대조**: D-001 ↔ AC1 · D-002 ↔ AC2 · D-003 ↔ AC3 · D-004 ↔ AC 없음(CLI 동작 수용, §5 표) · D-005 ↔ VP-06 · D-006 ↔ 범위 밖 — **충돌 0**.

## 4. 요구 비판적 검토

| 질문 | 판단 | 근거 |
|---|---|---|
| 요구가 증상이 아니라 원인을 겨냥하는가 | 타당 — 5.6의 창·effort·출력 한도는 번들 CLI가 갖는다 | §8 표 A |
| 이미 기존 코드가 충족하는가 | 아니오 — 모델 이름은 지금도 넘어가지만 창 200K·effort `high`로 돈다 | §8 표 A |
| 더 작은 해법이 있는가 | 없음 — 판만 올리면 0342 AT-02 별칭 시험이 실패한다(`opus → claude-opus-5-6: expected 5.6 to equal 5.5`) | 임시 사본에서 0342 보호 시험 8/9 통과 |
| 선행 자료의 주장을 코드와 대조했는가 | 첨부 설계에는 SDK 판을 올리는 작업이 없다. Claude 쪽 작업은 MCP 대기 하나다 | 첨부 설계 §순서(l.419–448) |
| ACTIVE 결정·기존 채택 결정과 충돌하는가 | 없음 — 0245·0246·0258·0342 규칙을 새 판에 다시 적용한다 | §16 |

- 사용자에게 올릴 결정: 이 handoff를 막는 것은 없다. D-006 ①은 후보로 올리고 최종 보고에 적는다.
- 코드 조사로 닫은 사실: engines·peerDependencies 동일 · 잠금 파일 변경 9항목 · typecheck 3분할 오류 0 · 기존 시험 실패 집합 변화 0(§8).

## 5. 동작 / 사용자 흐름

```text
[사용자] 모델에서 Opus 5.6 · Sonnet 5.6 또는 별칭 선택
  → [창] defaultEffortForModel → 칩 medium
  → [번들 CLI 2.1.358] 모델 해석 · 1M 창 · effort medium
  → [성공] 답변 · 사용량 도넛 분모 1,000,000
  ↘ [실패] 연결한 서버에 5.6이 없음 → 서버 오류가 지금처럼 대화에 보인다
```

### 상태와 전이

| 시작 상태/이벤트 | 시스템 동작 | 사용자/소비자에게 보이는 결과 |
|---|---|---|
| `claude-opus-5-6` · `claude-sonnet-5-6` 선택 | 표 `medium` · CLI가 1M 모델로 인식 | 칩 `medium` · 도넛 분모 1,000,000 |
| 별칭 `opus` · `sonnet` 선택(기존 대화 포함) | CLI가 5.6으로 해석 | 요청 모델이 5.5에서 5.6으로 바뀐다 |
| 게이트웨이에 5.6이 없는데 별칭 사용 | `claude-opus-5-6`을 요청 | 서버 오류. `ANTHROPIC_DEFAULT_OPUS_MODEL`·`…_SONNET_MODEL`로 고정한다(기존 안내 `closed-network-extensions.md:751`) |
| 5.5 모델 ID를 직접 선택 | 지금과 같음 | 변화 없음 |

### 승인 동작의 변화 — 새 CLI가 정한다(D-004)

Orcinus orca 어댑터로 두 판에 같은 명령을 보내 잰 결과다. 측정 서버는 자동 모드의 안전 검사를 제공하지 않는 루프백 API다.

| 셸 명령 | 수동 | 편집 허용 | 자동 · 계획 |
|---|---|---|---|
| `cat 문서/메모.txt` · `echo $HOME` · 두 줄 명령 · `# 주석` | 자동 → **승인 창** | 자동 → **승인 창** | 자동 → **거절** |
| `mkdir 새폴더` · `mv a.txt b.txt` | 승인 창(같음) | 자동 → **승인 창** | 자동 모드의 `mkdir 새폴더`만 자동 → **거절**. 나머지는 거절(같음) |
| `ls` · `git status` · `node -v` · `sed -i` · `find . -name "메모*"` | 같음 | 같음 | 같음 |

- 별칭과 게이트웨이 고유 이름(`gw-opus-4.7` 등)은 자동 모드를 쓸 수 없어 코드 에이전트는 편집 허용, 업무 에이전트는 수동으로 간다(`model-policy.ts:52-67` · `permission-mode.ts:46-61,95-104`). 그래서 기본 설정에서도 승인 창이 늘어난다.
- 안전 검사가 없는 환경의 자동 모드는 지금 판에서도 `npm test`·`git commit`·스크립트 실행을 거절한다. 새 판은 그 거절에 위 읽기 명령을 더한다(D-006 ①).
- Anthropic API에 직접 연결한 자동 모드에서 이 명령들이 어떻게 판정되는지는 재지 않았다 — 안전 검사가 서버 쪽 기능이라 루프백으로 볼 수 없다.

### 파생 UX / 엣지케이스

- loading / empty / error: 새 상태 없음.
- cancel / retry / close / restart: 새 상태 없음 — ACP 채널 시험 5파일이 새 판에서 통과한다(§8 표 B).
- concurrency / multi-session: 공유 상태를 늘리지 않는다.
- keyboard / a11y / theme: 해당 없음.
- 외부환경/폐쇄망: 위 별칭 행. Enterprise는 관리자가 5.6을 켜기 전까지 기본이 Opus 5.5이고, EU·일본·호주 Bedrock은 5.6 프로필이 생길 때까지 이전 판을 쓴다(changelog 2.1.354).

## 6. 범위 / 비범위

- **범위**: SDK pin + 잠금 파일 · effort 표 두 행 · 별칭 두 개 · 보호 시험 사본과 `ALLOWED.n` 등록 · 0351 시험의 기다림 정정(설계 커밋에서 끝냄).
- **비범위**: Claude MCP 대기 2초(0369 §6) · D-006 ①② · 0342 D-007·D-008 · 실제 Anthropic API 호출.

| 미룬 항목 | 나중에 하면 더 비싼가 | 처리 |
|---|---|---|
| D-006 ① 안전 검사가 없을 때 승인 창으로 묻기 | 아니오 — SDK 옵션 `askWhenAutoModeCannotCheck`와 `makeCanUseTool` 한 분기 | 사용자 결정(후보 표) |
| D-006 ② MCP SDK v2 peer · `settingsDelivery` 기본값 | 아니오 — 그 판으로 올릴 때 함께 한다 | 다음 SDK 교체 때 |

## 7. Requirements / Acceptance — `R ↔ AT`

AC 총수 = 3(AC1 ~ AC3).

| R | AT / AC | 동작 기준 (Given / When / Then) | 보호 시험 원본 → 사본 | 프로덕션 도달 경로 |
|---|---|---|---|---|
| R-01 | AT-01 / AC1 | Given `app/package.json`과 설치본. Then SDK 선언 = 설치된 판 ≥0.3.358, `claudeCodeVersion` ≥2.1.358 | `tests/claude-opus-sonnet-5-6.cli.integration.test.ts` → `app/scripts/e2e/claude-opus-sonnet-5-6.cli.integration.test.ts` | `npm ci` → SDK → 번들 CLI |
| R-02 | AT-01 / AC2 | Given 루프백 API, When `claude-opus-5-6`·`claude-sonnet-5-6`으로 새 대화 한 턴(effort 미지정). Then 요청 모델 = 그 ID · 요청 effort = `medium` = `defaultEffortForModel` · 사용량 갱신의 창 = 1,000,000 | 같음 | 모델 선택 → 칩 → `SessionRuntime.send` → `ClaudeAdapter` → CLI → `usage_update` → 도넛 |
| R-02 | AT-01 / AC3 | When 별칭 `opus`·`sonnet`으로 한 턴. Then 요청 모델 = `claude-<별칭>-5-6` · `CLAUDE_ALIAS_VERSION[별칭]` = 5.6 · 요청 effort = `defaultEffortForModel(별칭)` | 같음 | 같음 |

### AC 검증 주의사항

- 기존 테스트 재사용: 0342 보호 시험 4파일을 REGRESSION으로 그대로 돌린다. 표 전 행 = CLI 기본값 대조는 `claude-model-defaults`(0342 AT-02)가 맡는다.
- 보호 시험이 현재 코드에서 실패함을 확인한 방법: 사본 위치에 복사 → `node node_modules/vitest/vitest.mjs run scripts/e2e/claude-opus-sonnet-5-6.cli.integration.test.ts` → **5 failed (5)** → 사본 삭제.
  - AC1 `SDK 0.3.337` · AC2 ×2 `expected 'high' to be 'medium'` · AC3 ×2 `expected 'claude-opus-5-5' to be 'claude-opus-5-6'`(sonnet도 같음).
- 하한 단언(≥)은 의도다 — 다음 SDK 교체가 이 시험을 지우지 않고 통과하게 한다. 정확히 0.3.358인지는 verify가 `app/package.json` diff로 본다.
- 사람 실기 항목: 없음. 모델 요청은 루프백 흉내 API로만 보낸다.
- 실행 조건: VP-06의 하위 에이전트 장면은 root에서 CLI가 시작을 거부한다(0351 verify D1). root 컨테이너에서는 `unshare -U --map-user=1000 --map-group=1000 node .agents/skills/handoff-verify/scripts/gate.mjs 0368 …`로 돌린다(이 턴에서 PASS 확인).

## 7-A. V / Trace Matrix

- V mode 판정: Delta V — 0342 V1의 판·표·별칭 값이 바뀌고 창·권한 모드 전환 계약은 그대로다.
- 기준 V 상속 근거: `0342-sdk-update-0-3-337:V1@25c08ae4` — GitHub `main` 커밋 목록에서 확인.
- `SUPERSEDED`로 분해한 pair의 AC·시험 이관: 해당 없음.
- AR 노드 없음 — 경계·배선·저장소 변화가 없다.

### Node registry

| Node | 레벨 | 계약 / 본문 절 | provenance | 기준선 출처 / 대체 node |
|---|---|---|---|---|
| R-01 | R | §7 AC1 · D-001 | CHANGED | 0342 R-01 |
| R-02 | R | §7 AC2·AC3 · D-002·D-003 | CHANGED | 0342 R-02 |
| R-03 | R | 미인식 모델 200K · 1M 모델 유지 | INHERITED | 0342 R-03 |
| R-04 | R | Claude 포트의 내용 갱신 | INHERITED | 0351 R-01 |
| SD-01 | SD | 턴 사이 권한 모드 전환 | INHERITED | 0342 SD-01 |
| MD-01 | MD | §10 effort 표·별칭(`model-effort.ts`) | CHANGED | 0342 MD-01 |

### Pair registry

| Pair | left ↔ right | requiredness | production path `start → edges → end` | 시험 (보호 원본 / UT) | 핵심 자리(§10) | 작업 |
|---|---|---|---|---|---|---|
| VP-01 | R-01·R-02 ↔ AT-01 | REQUIRED | 모델 선택 → `defaultEffortForModel` · `SessionRuntime.send` → CLI 요청 → `usage_update` | `tests/claude-opus-sonnet-5-6.cli.integration.test.ts` | C1 | T1 |
| VP-02 | MD-01 ↔ UT-01 | REQUIRED | `defaultEffortForModel` 규칙 칸 | 구현자 — `model-effort.test.ts`(§10 입력) | C1 · M1~M4 | T1 |
| VP-03 | R-01·R-02 ↔ 0342 AT-01·AT-02 | REGRESSION | 잠금 → 설치본 → CLI `--version` · 표 전 행 → CLI 요청 effort | 0342 `claude-sdk-version` · `claude-model-defaults` | C1 | T1 |
| VP-04 | R-03 ↔ 0342 AT-03 | REGRESSION | `adaptExecutionConfig` → CLI → `contextWindow` | 0342 `claude-context-window` | — | T1 |
| VP-05 | SD-01 ↔ 0342 ST-01 | REGRESSION | `setPermissionMode` → SDK → CLI status | 0342 `claude-live-channel` | — | T1 |
| VP-06 | R-04 ↔ 0351 AT-01 | REGRESSION | 번들 CLI 스트림 → 어댑터 → ACP 갱신 | 0351 `claude-acp-content`(D-005로 정정) | — | T1 |

0342 MD-02·MD-03과 그 UT(VP-06·VP-07)는 `NOT_REQUIRED`다 — `adapt.ts`·`context-policy.ts`·`adapter.ts`를 바꾸지 않는다. 같은 계약의 실 CLI 시험은 VP-04·VP-05가 다시 돈다.

---

# Part II — Technical Design

## 8. Research — 현재 코드와 계약

| 발견 / 제약 | 근거 |
|---|---|
| SDK 고정 `0.3.337` | `app/package.json:36` |
| npm dist-tags `latest` = `next` = `0.3.358`(2026-12-24 게시). `claudeCodeVersion` 2.1.358, engines·peerDependencies는 0.3.337과 같다 | `npm view @anthropic-ai/claude-agent-sdk` · 두 판 `package.json` |
| Opus 5.6·Sonnet 5.6 추가, 기본 effort `medium` | CLI CHANGELOG 2.1.354 |
| `$`·대괄호·주석·대입·줄바꿈·비ASCII가 든 읽기 전용 Bash는 `canUseTool`로 간다(breaking). `dontAsk`는 거절한다 | SDK CHANGELOG 0.3.347 |
| `acceptEdits`가 `mv`를 더는 덮지 않는다 | SDK CHANGELOG 0.3.340 |
| 새 옵션 `askWhenAutoModeCannotCheck`(0.3.339) — 안전 검사가 없으면 거절 대신 `canUseTool`(`autoModeUnchecked: true`)을 부른다. "Set it only if a person answers" | 0.3.358 `sdk.d.ts:2140-2147` |
| `makeCanUseTool`은 위험 도구 목록 밖의 도구를 묻지 않고 허용한다 — 위 옵션만 켜면 검사 없이 실행된다 | `app/src/agent/adapters/claude/adapter.ts:249-254,345-370` |
| 예고된 기본값 변경: `settingsDelivery` 미지정 → `initialize` · peer `@modelcontextprotocol/sdk` v1 → v2 | SDK CHANGELOG 0.3.345 · 0.3.340 |

### 표 A — 5.6 모델의 판별 동작(루프백 API · Orcinus orca 실행 경로)

| 항목 | 0.3.337 | 0.3.358 |
|---|---|---|
| `claude-opus-5-6` · `claude-sonnet-5-6` 창 | 200,000 | 1,000,000 |
| 요청 effort(미지정) | `high` | `medium` |
| 요청 `max_tokens` | 32,000 | 128,000 |
| 별칭 `opus` · `sonnet` | 5.5 | 5.6 |

0.3.337의 200,000은 0342 D-004가 모르는 모델에 넣는 기본값이다. 새 판은 5.6을 알아서 그 값을 쓰지 않는다.

### 표 B — 임시 사본에서 끝까지 구현한 결과

| 확인 | 결과 |
|---|---|
| handoff 게이트(비-root) | **PASS** · 19 s / 600 s · 보호 시험 6/6 · pair 6/6 · 변이 4/4 red |
| ACP 채널 시험 — port · config · background · cancel | 7/7 통과 |
| typecheck node · web · test | 오류 0 |
| `check-ui-thread` · `check-test-budgets` · `check-doc-inventory` · `check-product-naming` | 위반 0 |
| `src/agent`·`src/shared`·`src/node`·`scripts/policy` 652파일, 두 판 비교 | 실패 집합 같음(각 15건 — SQLite 바인딩 ABI 7 · root 실행 거부 8) |
| 위 root 8건(`claude-input` 플러그인·MCP 켜고 끄기)을 비-root로 재실행 | 두 판 모두 8/8 통과 |

### 표 C — 0351 하위 에이전트 장면의 기다림

| 조건 | 고치기 전 | 고친 뒤 |
|---|---|---|
| 0.3.358, 50 ms 간격(실제 시험 설정) | 2/22 실패 | 0/21 실패 |
| 0.3.337, 50 ms 간격 | 0/15 실패 | — |
| 0.3.358, 간격 0(경쟁을 강제) | 10/10 실패 | 0/10 실패 |
| 0.3.337, 간격 0 | 3/3 실패 | — |

- 원인: `until()`이 마지막 갱신의 세션을 보지 않아 하위 세션의 `idle`을 채널의 끝으로 읽는다. 갱신 순서는 두 판이 같다 — SDK 회귀가 아니라 시험의 경쟁이다.
- 정정: 첫 갱신의 세션(채널 세션)의 `idle`만 기다린다. 원본과 사본을 이 설계 커밋에서 함께 고친다.

### 전수 조사

| 대상 | 검색/방법 | N | 의미 |
|---|---|---:|---|
| effort 표·별칭 운반 줄(MD-01) | §10 census | 34 | 운반 30 · 목록 27 · 목록 안 선언 1 · 제외 4 · 미분류 0 |
| 잠금 파일 변경 항목 | `npm install --package-lock-only --ignore-scripts --save-exact …@0.3.358` diff | 9 | SDK + 플랫폼 8 |
| 현재 문서가 적은 SDK 판 | `rg -n "0\.3\.337\|2\.1\.337" docs -g '!docs/handoff/**' -g '!docs/archive/**'` | 2 | ADR-017·ADR-020의 실측 출처 — 바꾸지 않는다 |
| 현재 코드가 적은 CLI 판 | 같은 검색, `app/src` | 5 | 표 주석 1줄만 바꾼다. 나머지 4줄은 실측 출처다 |
| Opus·Sonnet 5.5를 이름으로 가르는 production 코드 | `rg -n -i "(opus\|sonnet)[ _-]?5[.-]5" app/src -g '!*.test.*' -g '!*.testfixture.*'` | 0 | 5.5를 이름으로 가르는 production 코드가 없다 — 판별 값은 `model-effort.ts` 표뿐이다 |

### 수치 / 전칭 표현 검산

- census: 목록 27 = 표 13(선언 1 + 행 12) + 별칭 5(선언 1 + 행 4) + 폴백 상수 2 + 조회 함수 안 7. 제외 4 = 소비 자리.
- 보호 시험 5건 = AC1 1 + AC2 2 + AC3 2. 현재 코드 red 5.
- 문서 앵커 / 기존 테스트 케이스 존재 확인: 0342 보호 시험 4파일·0351 1파일의 원본과 사본이 있다.

## 9. Architecture / Data & Control Flow — AS-IS → TO-BE

### AS-IS — 현재 구조와 문제 발생 경로

- 관련 V node: `R-01`·`R-02`·`MD-01`
- 현재 책임 소유자: 판 = `package.json` · 표·별칭 = 창 `model-effort.ts` · 창 크기·effort 적용 = 번들 CLI.
- 현재 entry → flow → consumer: `claude-opus-5-6` 선택 → 표에 없음 → `high` 칩 → CLI 2.1.337이 모르는 모델로 처리 → 창 200,000.
- 문제의 직접 원인: 번들 CLI와 표가 5.6을 모른다.

```text
[모델 선택] → [defaultEffortForModel: 표에 없음 → high] → [CLI 2.1.337: 모르는 모델]
  → [창 200,000 · max_tokens 32,000]
```

### TO-BE — 변경 후 목표 구조와 동작 경로

- 책임 소유자는 같다. 표에 두 행이 늘고 별칭 두 개가 5.6을 가리킨다.
- 변경 후 오류/취소/정리 경로: 같다.
- 유지하는 메커니즘: 0342 D-004 주입 · 라이브 권한 모드 위임 · 표 조회 함수. 제거하는 것 없음.

```text
[모델 선택] → [defaultEffortForModel: 5.6 행 → medium] → [CLI 2.1.358: 아는 모델]
  → [창 1,000,000 · max_tokens 128,000]
```

### AS-IS → TO-BE Delta

| 비교 축 | AS-IS | TO-BE | 변경 이유 | V / 구현·검증 연결 |
|---|---|---|---|---|
| 책임/소유권 | 판·표·별칭 | 같음 | — | — |
| data/control flow | 5.6 → `high`·200K | 5.6 → `medium`·1M | D-001·D-002 | R-02 / VP-01 |
| state/contract | 별칭 `opus`·`sonnet` = 5.5 | = 5.6 | D-003 | MD-01 / VP-02 |
| error/lifecycle | 같음 | 같음 | — | SD-01 / VP-05 |
| test seam/관측점 | 하위 세션 `idle`에도 끝나는 기다림 | 채널 세션 `idle`만 | D-005 | R-04 / VP-06 |

### 핵심 책임 분리

| 모듈/레이어 | 책임 | 입력/출력 | 누가 import/호출 |
|---|---|---|---|
| `model-effort.ts` | 모델 이름 → 기본 effort | 모델 문자열 → `EffortLevel` | `chatReducer.ts` · `ExecutionSettingsPicker.tsx` · `Controls.tsx` |

## 10. 계약 / 타입 / 강제 지점

| V node / pair | 계약/필드 | SSOT | 누가 | 언제 강제 — 자리 목록 | 자리 검색 명령 · 제외 줄(사유) | 핵심 | 규칙 칸 → UT 입력 칸 | 실패 의미 |
|---|---|---|---|---|---|---|---|---|
| MD-01 / VP-02·VP-01·VP-03 | `CLAUDE_MODEL_DEFAULT_EFFORT` · `CLAUDE_ALIAS_VERSION` · `defaultEffortForModel` | `model-effort.ts` | 창 | 모델 선택·칩 렌더 — 자리 27 | 아래 census → 34줄 · 운반 30 · 제외 4(값을 넘기기만 하는 소비 자리) | C1 · M1~M4 | 아래 표 | 칩·요청 effort가 CLI 기본값과 갈라짐 |

```bash
M=app/src/renderer/src/shared/harnesses/claude/model-effort.ts; C=app/src/renderer/src/features/chat
node .agents/skills/handoff-verify/scripts/site_census.mjs \
  --search "rg -n \"CLAUDE_MODEL_DEFAULT_EFFORT|CLAUDE_ALIAS_VERSION|CLAUDE_UNLISTED_EFFORT|CUSTOM_MODEL_EFFORT|defaultEffortForModel|family: '(fable|opus|sonnet|haiku)'|(fable|opus|sonnet|haiku): \\{ major\" app/src -g '!*.test.*' -g '!*.testfixture.*'" \
  --sites $M:17-29,$M:33-39,$M:42-43,$M:45-60 \
  --excluded $C/reducer/chatReducer.ts:2351,$C/components/ExecutionSettingsPicker.tsx:65,$C/components/ExecutionSettingsPicker.tsx:139,$C/harnesses/claude/composer/Controls.tsx:81
# AS-IS: 검색 34줄 · 운반 30 · 목록 27 · 제외 4 · 미분류 0 (exit 0)
# TO-BE(임시 사본): --sites $M:17-31,$M:35-41,$M:44-45,$M:47-62 → 검색 36줄 · 운반 32 · 목록 29 · 제외 4 · 미분류 0
```

- 등록 변이: M1(Opus 5.6 행 `medium`→`high`) · M2(Sonnet 5.6 행) · M3(별칭 `opus` 5.6→5.5) · M4(별칭 `sonnet` 5.6→5.5).

| 규칙 칸 | UT 입력 | 기대 |
|---|---|---|
| Opus 5.6 행 = `medium` | `claude-opus-5-6` · `claude-opus-5-6[1m]` · `opus-5.6` · `Opus 5.6` · `us.anthropic.claude-opus-5-6-v1:0` | `medium` |
| Sonnet 5.6 행 = `medium` | `claude-sonnet-5-6` · `claude-sonnet-5-6[1m]` · `sonnet-5.6` · `us.anthropic.claude-sonnet-5-6-v1:0` | `medium` |
| 별칭이 가리키는 버전 | `CLAUDE_ALIAS_VERSION` 전체 | `opus` 5.6 · `sonnet` 5.6 · `fable` 5.2 · `haiku` 5.5 |
| 5.5 행 유지 · 표 밖 폴백 | 기존 입력 | 기존 기대 그대로 |

- **별칭 UT는 effort가 아니라 버전을 직접 본다.** 5.5와 5.6이 둘 다 `medium`이라 effort 단언만으로는 M3·M4가 살아남는다.
- **선언 경계**: ① Enterprise·Foundry·Bedrock에서 별칭이 다른 판으로 가는 규칙은 CLI가 갖고 표는 Anthropic API 해석만 따른다(0246 D-005). ② `max_tokens`는 CLI가 정하며 잠그지 않는다.
- 열린 입력 집합 판정: 해당 없음.

## 11. 구현 설계

| 변경/신규 파일 | 책임 | 변경 내용 | 테스트 seam |
|---|---|---|---|
| `app/package.json` · `app/package-lock.json` | 판 고정 | SDK `0.3.358`. 잠금 파일은 SDK 1 + 플랫폼 8 항목과 루트 선언만 바꾼다 | VP-01·VP-03 |
| `app/src/renderer/src/shared/harnesses/claude/model-effort.ts` | 표·별칭 | 5.6 두 행 추가(5.5 행 앞) · 별칭 두 개 · 주석의 CLI 판 | VP-01·VP-02 |
| `app/src/renderer/src/shared/harnesses/claude/model-effort.test.ts` | UT | §10 입력 표 | VP-02 |
| `app/scripts/e2e/claude-opus-sonnet-5-6.cli.integration.test.ts` | 보호 시험 사본 | 원본 그대로 복사 | VP-01 |
| `app/scripts/ui-thread-rules.mjs` | 시험 경계 등록 | `ALLOWED.n.e2e`에 위 파일 `{ file, reason }` | `check-ui-thread` |

```ts
// Claude Code 2.1.358 defaults. scripts/e2e/claude-model-defaults.cli.integration.test.ts checks these against the bundled CLI.
  { family: 'opus', major: 5, minor: 6, effort: 'medium' },
  { family: 'sonnet', major: 5, minor: 6, effort: 'medium' },
// CLAUDE_ALIAS_VERSION
  opus: { major: 5, minor: 6 },
  sonnet: { major: 5, minor: 6 },
```

- 잠금 파일 주의: 이 컨테이너의 npm은 `@tailwindcss/oxide-wasm32-wasi` 하위 항목을 함께 늘린다. SDK와 무관하므로 커밋하지 않는다.

### 테스트 가능성

- 순수 파일 분리: 해당 없음 — `model-effort.ts`는 이미 순수 모듈이다.
- 순서를 관측할 지점: 해당 없음.

## 12. End-to-end 영향

```text
model-effort 표 → 칩·ChatSend.effort → 어댑터 → CLI 요청 effort
CLI 모델 정보 → usage_update.size → 도넛 분모
```

- producer 기준: 창 크기와 기본 effort의 정본은 번들 CLI다. 표는 창이 칩을 그리려고 갖는 사본이고 0342 AT-02가 둘을 대조한다.
- 부팅/등록/초기화 변경: 해당 없음.

## 13. Lifecycle / 오류 / 정리

- 생성/시작·취소·종료·retry: 변화 없음(VP-05·VP-06과 표 B의 ACP 시험).
- 되돌리기: SDK 판과 표를 함께 되돌린다. 저장 형식은 바뀌지 않는다.
- 다중 저장소 쓰기: 해당 없음.

## 14. 성능 / 상한 / 최적화

- 새 출력·요청: 없음. 5.6의 출력 한도가 32,000 → 128,000이 되지만 CLI가 정한다.

## 15. 외부 구현 포트 / 문서 계약

- 해당 없음.

## 16. 기존 결정·규칙과의 관계

| 기존 결정/규칙 | 출처 | 본문에서 건드리는 문장 | 결과 |
|---|---|---|---|
| SDK는 npm `latest`를 exact pin | 0246 D-001 · 0258 D-001 · 0342 D-001 | §3 D-001 | 유지 — 판만 바뀜 |
| 기본 effort = Claude Code 내장값 · 별칭 = CLI 해석 버전 | 0246 D-002·D-005 · 0342 D-002·D-003 | §3 D-002·D-003 | 유지 |
| 모르는 모델 창 200K | 0342 D-004 | §8 표 A | 유지 — VP-04 |
| 자동 모드는 버전이 적힌 Claude 이름에만 쓴다 | `model-policy.ts:57-58` 주석 · 0304 AC5 | §5 승인 표 | 유지 |
| 1M 모델 자동 요약 창 | 0342 D-008 | §3 갱신 메모 | OPEN 그대로 |
| 보호 시험 원본은 설계 커밋만 바꾼다 | `docs/handoff/AGENTS.md` | §3 D-005 | 준수 — 0351 원본·사본을 설계 커밋에서 고침 |

## 17. 리스크 / 트레이드오프

| 리스크 | 완화/결정 |
|---|---|
| 승인 창이 늘어 불편하다(특히 한글 경로·여러 줄 명령) | D-004 수용. '이 세션 동안 허용'으로 줄일 수 있다. 릴리스 안내에 적는다 |
| 5.6이 없는 게이트웨이에서 별칭이 실패한다 | 기존 안내의 `ANTHROPIC_DEFAULT_*_MODEL` 고정. 릴리스 안내에 적는다 |
| 5.6은 데이터 보존 조건이 붙은 모델이다 | 조직 설정의 문제이고 5.5 ID를 직접 고르면 지금과 같다(changelog 2.1.354) |

- 되돌리기 어려운 결정: 없음.
- 신규 의존성: 없음 — 기존 의존성의 판만 바꾼다.

## 18. 영향 받는 파일 / 문서

- `app/package.json` · `app/package-lock.json`
- `app/src/renderer/src/shared/harnesses/claude/model-effort.ts` · `model-effort.test.ts`
- `app/scripts/e2e/claude-opus-sonnet-5-6.cli.integration.test.ts` · `app/scripts/ui-thread-rules.mjs`
- 설계 커밋: `docs/handoff/0351-acp-content-updates/tests/claude-acp-content.cli.integration.test.ts`와 사본 `app/scripts/e2e/…`

## 19. 게이트와 시간 분배

### 시간 분배 (이 컨테이너에서 측정)

| 작업 | pair 시험(실행 시간) | 핵심 자리 × 항 변이 수 × oracle 시간 | 합 | 예산 |
|---|---|---|---|---|
| T1 | VP-01 2.4 s · VP-02 0.8 s · VP-03 4.2 s · VP-04 2.6 s · VP-05 2.0 s · VP-06 3.2 s | 등록 변이 4 × 0.8 s · 변경 줄 항 변이 0(값만 바뀜) | **19 s** | 600 s |
| 전체 | | | **19 s** | **600 s** |

- 측정 방법: 임시 사본에 §11을 그대로 적용하고 `gate.mjs 0368 --label trial`을 실제로 돌렸다(보호 6/6 · pair 6/6 · 변이 4 red).
- 예산을 넘던 안과 줄인 방법: 해당 없음.

### 그 밖의 gate

- 적용할 하위 가이드: `app/AGENTS.md §better-sqlite3 ABI · 제약 환경 게이트 가이드`.
- 구현 마지막: 전체 게이트 PASS + `npm run lint && npm run typecheck` · CI는 GitHub Actions.
- 사람 실기: 없음.

## READY self-review

- [x] Decision Ledger의 ACTIVE/SUPERSEDED/OPEN이 여러 턴의 결정을 보존하고, 조건절·이유절을 재해석하지 않았다.
- [x] Part I만 읽어도 완료 상태가 이해되고, 각 핵심 동작이 AC와 Technical Design에 연결된다.
- [x] Technical Design에 AS-IS·TO-BE가 같은 축으로 있고, Delta의 각 변경이 파일·AC에 추적된다.
- [x] 수치·전칭 표현·외부 규약·문서 앵커·기존 테스트 인용을 실측했다.
- [x] 각 AC가 실행 가능한 동작 기준·보호 시험·프로덕션 도달 경로를 가진다. semantic 목표를 structural proxy로 검증하지 않는다.
- [x] V mode·기준이 맞고, 모든 NEW/CHANGED node에 같은 레벨 REQUIRED pair, 영향받은 INHERITED node에 REGRESSION pair가 있다.
- [x] **보호 시험 원본이 `tests/`에 있고 현재 코드에서 실패함을 확인했다**(5/5 red, 설계 커밋에 사본 없음).
- [x] §10 자리 목록이 census 미분류 0이고, 핵심 자리마다 원문 인용과 좁은 oracle이 있고, 규칙 칸의 분기마다 UT 입력이 있다.
- [x] **시간 분배 합 ≤ 600초**(19 s 측정)이고 `gate.mjs 0368 --dry-run`이 형식 오류 없이 읽는다.
- [x] 선언 경계는 측정했거나 CLI가 정하는 것만 적었다. 열린 입력 집합 판정은 없다.
- [x] 부팅·등록 변경의 기존 소비처, producer/consumer 양쪽 의미, 상한·one-way door를 확인했다.
- [x] INDEX `## 새 handoff 후보`에서 겹치는 행(0342 D-007·D-008)을 확인했다. 사람 실기로 미룬 순수 로직이 없다.
- [x] 게이트 명령이 대상 subtree의 현재 `AGENTS.md`와 충돌하지 않는다.
- [x] `ACTIVE 결정 ↔ AC` 대조 결과를 §3 갱신 메모에 적었고, 산출물 문장 규칙을 지켰다.

---

> **[구현자 기입]** 이하는 구현 턴에서 채운다. 절차 정본은 [`handoff-impl/SKILL.md`](../../../.agents/skills/handoff-impl/SKILL.md).

## [구현자 기입] 구현 보고 (r1)

| 필드 | 내용 |
|---|---|
| 구현 보고 | `app/package.json` · `app/package-lock.json` (`@anthropic-ai/claude-agent-sdk` `0.3.337` → `0.3.358`, 잠금 파일 SDK 1 + 플랫폼 8항목과 루트 선언만 변경 — `@tailwindcss/oxide-wasm32-wasi` 변동 없음) · `app/src/renderer/src/shared/harnesses/claude/model-effort.ts` (주석 CLI 판 `2.1.358`, Opus 5.6·Sonnet 5.6 행 `medium` 추가, 별칭 `opus`·`sonnet` → `5.6`) · `model-effort.test.ts` (§10 입력 표 9건 + `CLAUDE_ALIAS_VERSION` 직접 단언) · `app/scripts/ui-thread-rules.mjs` (`ALLOWED.n.e2e`에 `claude-opus-sonnet-5-6.cli.integration.test.ts` 등록). 보호 시험 6/6 원본 바이트 동일(`claude-opus-sonnet-5-6.cli.integration.test.ts` 신규 복사, 기존 5파일 동일 확인). 테스트 소스 규칙: `model-effort.test.ts`(순수 UT, 호스트 격리·풀 무관), 보호 사본 `claude-opus-sonnet-5-6.cli.integration.test.ts`(원본 그대로, `scaledBudget`·루프백 흉내 API). |
| 게이트 결과 | [`evidence/gate/r1.md`](evidence/gate/r1.md) · **PASS** · 31s / 600s · 보호 시험 6/6 동일 · pair 6/6 통과(VP-01 5/5 · VP-02 54/54 · VP-03 5/5 · VP-04 3/3 · VP-05 1/1 · VP-06 3/3) · 변이 4/4 red(M1 8 failed · M2 6 failed · M3 1 failed · M4 1 failed) · 찾은 것 0. 로컬 대응: `npm run lint` 0 errors / 20 warnings(기존 파일), `npm run typecheck`(node·web·test) 0 errors, 가드 4종(`check-ui-thread` · `check-test-budgets` · `check-doc-inventory` · `check-product-naming`) 통과, `site_census.mjs` 검색 36줄 · 운반 32 · 목록 29 · 제외 4 · 미분류 0. `eslint --fix`가 건드린 무관 파일 11개는 되돌렸다. |
| 설계 대비 차이 | 해당 없음 — plan §11 그대로 구현했다. |
| Product/UX 파생 검토 | 새 사용자 대면 문자열·상태 없음. 5.6 모델 선택 시 `defaultEffortForModel` → `medium`, 별칭 `opus`·`sonnet` → `5.6`, 창 `1,000,000`. 승인 창 확대(D-004)와 게이트웨이에 5.6이 없을 때의 서버 오류(§5 표)는 설계 범위대로 수용했다. |
| 발견 | 해당 없음 — PLAN_GAP 0, 범위 밖 발견 0. |

---

## [검증자 기입] 파생 이슈

| # | 이슈 | 출처 | 처리 | 상태 |
|---|---|---|---|---|
| N1 | 구현 주체가 plan 메타(Claude)와 다르다(`gemini`) | [verify 1](verify.md) | 불필요 — 제품 계약이 아니다 | 닫힘 |
| N2 | 잠금 파일 linux 네 항목의 `libc` 필드 추가 | [verify 1](verify.md) | 불필요 — 레지스트리 메타데이터 | 닫힘 |
