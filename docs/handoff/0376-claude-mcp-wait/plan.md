# Plan — 0376-claude-mcp-wait

> 절차 정본은 [`handoff-plan/SKILL.md`](../../../.agents/skills/handoff-plan/SKILL.md), 협업/상태 머신은 [`docs/handoff/AGENTS.md`](../AGENTS.md).
> **문서 순서가 계약이다: Part I Product & UX Contract → Part II Technical Design.**

## 메타

| 항목 | 값 |
|---|---|
| slug | `0376-claude-mcp-wait` |
| 작성자 | Claude Code |
| 일자 | 2026-12-30 |
| 매핑 | [0369](../0369-opencode-v2-replacement/plan.md) §6 'Claude MCP 대기 줄이기'(D-005). OpenCode를 바꾸는 하위 handoff와 독립이다 |
| 상태 | READY — **다른 하위 handoff를 기다리지 않는다. 먼저 배포해도 된다** |
| V mode | `Baseline V` |
| 기준 V | `none` — 0333 · 0337과 새 구조가 달라 상속하지 않는다. 그 시험을 `REGRESSION` pair로 다시 돌린다 |
| 이번 V revision | `V1` |
| 유효 V | `V1` |
| gate | [`gate.json`](gate.json) · 보호 시험 [`tests/`](tests/) 7파일 + 앞 handoff의 5파일 · 시간 예산 600초(사용자 PC) |
| 구현 주체 | **Claude** — 버그수정(비기능). 사용자가 바꿀 수 있다 |

# Part I — Product & UX Contract

## 1. Context / 목표

- 해결하려는 문제: Claude 대화에서 켠 MCP가 대답하지 않으면 질문이 나가지 않는다. 켠 것 하나마다 30초까지, 차례로 기다린다. 실패한 것은 다음 질문이 또 처음부터 기다린다.
- 그대로 두면 생기는 일: 회사 밖에서 앱을 열거나 MCP 서버 하나가 먹통이면 모든 대화가 질문마다 수십 초씩 늦다. 까닭은 화면에 보이지 않는다.
- 완료 후 달라지는 것: 답하지 않는 MCP가 몇 개든 첫 질문은 합쳐 2초만 늦는다. 그다음 질문과 새 대화는 기다리지 않는다. 늦게 연결된 것은 도는 답변이 바로 쓴다. **구현하면 지금 앱의 동작이 바로 바뀐다.**
- 성공을 사용자 관점에서 한 문장으로: MCP 서버가 먹통이어도 대화는 바로 시작되고, 내가 `@`로 부른 MCP는 기다려 준다.

## 2. 사용자 의도 / 요구 출처

| 구분 | 내용 | 출처 |
|---|---|---|
| 명시 요구 | MCP 연결에 수백 초를 쓰지 않는다. Claude도 켠 MCP를 모두 합쳐 2초만 기다린다 | 첨부 설계의 결정 5(0369 D-005) |
| 명시 요구 | "369 draft를 ready 전환할 것" — 0369에서 비어 있던 하위 plan을 모두 만든다 | 사용자 턴(2026-12-30) |
| 명시 요구 | "mcp 연결 실패이 세션 실패로 이어지면 안된다 … 허용 도구에서 제외" | 0337 D-001 |
| 명시 요구 | "특별이 요구하지 않은 내용에 대해서도 텍스트를 출력하지 말 것" — MCP를 기다린다는 글을 새로 넣지 않는다 | 0367 D-007 |
| 추론 의도 | 목적은 질문이 늦지 않는 것이다. 늦는 MCP를 못 쓰게 하는 것이 아니다 — 추론 | D-005의 이유 |

## 3. Decision Ledger

D-001 ~ D-015는 0369 §3, 0333 · 0337 · 0367 · 0372의 결정은 그 plan의 번호 그대로다. 이 handoff에 닿는 것만 옮겼다. D-701부터가 여기서 정한 것이다.

| ID | 결정 | 이유/조건 | 출처 | 상태 | 대체 관계 |
|---|---|---|---|---|---|
| D-005 | MCP 연결에 수백 초를 쓰지 않는다. Claude는 켠 MCP를 모두 합쳐 2초만 기다린다 | 답하지 않는 MCP 하나가 대화 전체를 막는다 | 0369 D-005 | ACTIVE | 0337 D-002의 "대상당 30초" |
| D-011 | Windows 확인은 GitHub Actions의 Windows 러너로 한다 | 배포 타깃이 Windows다 | 0369 D-011 | ACTIVE | — |
| 0337 D-001 | MCP를 쓸 수 없어도 질문은 보낸다. 그 도구만 막는다 | "허용 도구에서 제외" | 0337 | ACTIVE | — |
| 0337 D-002 | 대기 상한은 Claude 대상당 30초다 | 그때는 결과만 바꾸고 상한은 그대로 두었다 | 0337 | SUPERSEDED | → D-701. 제외를 판정하는 단위는 유지한다 |
| 0333 D2 | 켜고 끈 것은 도는 응답과 작업이 끝난 뒤의 질문부터 적용한다 | — | 0333 | ACTIVE | — |
| 0333 D4 | 대화 ID와 이력을 지킨다 | — | 0333 | ACTIVE | — |
| 0367 D-007 | 요구하지 않은 새 글을 넣지 않는다 | "텍스트를 출력하지 말 것" | 0367 | ACTIVE | — |
| D-701 | 한 질문이 MCP를 기다리는 시간은 모두 합쳐 2초다. CLI를 다시 띄워도 이어서 센다. CLI가 뜨는 시간은 넣지 않는다 | 답하지 않는 것이 몇 개든 같아야 한다. 뜨는 시간(0.1 ~ 0.5초)은 MCP가 없어도 든다 | D-005 | ACTIVE | 0337 D-002의 상한 |
| D-702 | 앱에서 켠 MCP가 하나라도 있으면 CLI의 시작 대기를 0으로 두고 앱이 상태를 보며 센다. 없으면 CLI에 맡긴다. 아직 연결 중인 것은 막지 않는다 | CLI의 대기는 첫 질문에만 걸리고 앱의 대기와 겹친다. 늦게 연결된 도구를 같은 답변이 쓸 수 있다 | 실측 | ACTIVE | — |
| D-703 | stdio MCP는 한꺼번에 20개까지 띄운다. 시작 대기와 이 값 모두 사용자가 적은 것이 이긴다 | 기본값 3이면 답하지 않는 셋이 나머지의 시작을 막는다 | 실측 | ACTIVE | — |
| D-704 | 켰는데 끊긴 것은 질문 앞에서 다시 연결한다. 모두 합쳐 1초이고 2초에 든다. 넘기면 저장된 꺼짐을 지우고 같은 대화로 CLI를 다시 띄운다 | 켜는 동안 CLI는 다른 요청을 받지 않는다. 도는 CLI에서 그 일을 끊는 방법이 없다 | 실측 | ACTIVE | — |
| D-705 | 시간을 넘긴 MCP는 이름을 기억해 기다리지도 다시 연결하지도 않는다. 모든 대화가 함께 본다. 새 CLI에서 제때 연결되거나, `@`에 1초 안에 연결되거나, 앱의 확장 설정이 바뀌면 잊는다. 바로 실패한 것은 다음 질문이 다시 연결한다 | 기억하지 않으면 질문마다 2초가 든다(0369 C-13) | 실측 | ACTIVE | — |
| D-706 | `@`로 지정한 MCP는 연결되거나 실패할 때까지 기다린다. 끈 것은 켜지 않는다. 기다리다 멈추면 보내지 않고, 다음 질문은 CLI를 다시 띄워 바로 보낸다 | 그 질문에 쓰겠다고 한 것이다 | 0369 §7 | ACTIVE | — |
| D-707 | 끈 MCP는 연결 중이어도 바로 끊는다 | 연결이 끝나길 기다리면 끈 것 때문에 늦는다. 지금 CLI는 연결 중에 꺼도 도구가 다시 나타나지 않는다 | 실측 | ACTIVE | 0333 plan 426줄의 "초기 연결 종료 뒤 해제" |
| D-708 | 백그라운드 작업이 돌면 끊긴 것을 다시 연결하지 않고 이번 질문에서 뺀다. `@`로 지정한 것만 다시 연결한다. CLI가 스스로 하는 일은 작업으로 세지 않는다 | CLI를 다시 띄우면 그 작업이 죽는다 | 설계 | ACTIVE | — |
| D-709 | 제목과 폴더 이름을 짓는 단발 요청은 MCP를 띄우지 않는다 | 도구를 쓰지 않는데 프로젝트의 MCP를 2초 기다린다 | 실측 | ACTIVE | — |

### 갱신 메모

- 추가: D-701 ~ D-709. SUPERSEDED: 0337 D-002의 상한 하나. 0337 plan의 그 행에 대체 포인터를 남겼다.
- 0369 §6은 권한 값 `CLAUDE_CODE_MCP_STARTUP_WAIT_MS=2000`에 앱의 상한을 더하는 방향이었다. 재 보니 그 방법으로는 합쳐 셀 수 없어 앱이 모두 센다(D-702 · §8 표 C).
- OpenCode 쪽(0372 D-303)과 하나가 다르다. OpenCode는 앱에서 켠 MCP를 연결되거나 실패할 때까지 기다리고, Claude는 켠 것도 2초만 기다린다. Claude는 늦게 연결된 도구를 도는 답변이 바로 쓰므로 기다리지 않아도 잃는 것이 없다.
- `ACTIVE 결정 ↔ AC` 대조: D-005·D-701·D-702·D-703 ↔ AC1 · D-705 ↔ AC2·AC6 · D-706 ↔ AC3 · D-702 ↔ AC4 · D-704 ↔ AC5·AC6 · 0337 D-001 ↔ AC6 · 0333 D4 ↔ AC5 · D-707 ↔ AC7 · D-708·0333 D2 ↔ AC8 · D-709 ↔ AC9 · D-702·D-703 ↔ AC10 · D-011 ↔ §19 · 0367 D-007 ↔ §5. **충돌 0**.

## 4. 요구 비판적 검토

| 질문 | 판단 | 근거 |
|---|---|---|
| 증상이 아니라 원인을 겨냥하는가 | 예 | 원인은 넷이다 — 하나씩 30초를 세는 앱의 확인, 따로 30초를 잡는 CLI의 시작 대기, 답 없는 셋이 막는 시작 묶음, 켜는 동안 CLI가 멈추는 것(§8 표 A) |
| 이미 되는 기능인가 | 일부 | CLI에 첫 질문의 상한을 정하는 값이 있다. 첫 질문에만 듣고, 앱의 확인은 그대로 남는다 |
| 더 작은 해법이 있는가 | 고르지 않았다 | ① 앱의 상한만 2초로 — 답 없는 MCP가 있으면 질문마다 2초다(0369 §6에서 잼).<br>② CLI의 연결 제한(`MCP_TIMEOUT`)을 2초로 — 느리지만 정상인 MCP가 실패로 끝나고, 플러그인의 stdio MCP는 그 뒤 15분을 새 CLI가 건너뛴다 |
| 요구/첨부 자료가 코드와 맞는가 | 다섯 곳이 다르다(§8 표 C) | 실측 |
| 기존 결정·규칙과 충돌하는가 | 0337 D-002의 상한을 바꾼다 | 0369 D-005 · §16이 이미 정한 방향이다 |

- 사용자에게 올릴 결정: 없다. D-708(작업이 도는 동안 끊긴 MCP를 다시 연결하지 않음)은 작업을 지키는 쪽을 골랐다. `@`로 지정하면 다시 연결한다.
- 측정으로 닫은 사실: 켜는 동안 CLI가 막는 것 · 저장되는 때 · 연결 중에 끄기 · 늦게 연결된 도구 · 다시 띄운 뒤의 대화(§8 표 B).

## 5. 동작 / 사용자 흐름

```text
질문을 보냄 ──→ CLI가 처음 대답함 ──→ 여기서부터 합쳐 2초
                                         │
        끈 것 ── 연결 중이어도 바로 끊음    │
        켰는데 끊긴 것 ── 다시 연결(1초까지)─┤
              └ 넘김 → 같은 대화로 CLI를 다시 띄움. 남은 시간만 기다림
        아직 연결 중인 것 ── 2초까지 ───────┤
              └ 넘김 → 그대로 두고 이름을 기억함
        `@`로 지정한 것 ── 연결되거나 실패할 때까지
                                         ▼
                                    질문이 모델에 닿음
                                         │
        늦던 것이 연결됨 ──→ 같은 답변의 다음 요청부터 도구를 씀
```

### 상태와 전이

| 시작 상태 | 일어난 일 | 시스템 동작 | 보이는 결과 |
|---|---|---|---|
| 새 대화, 켠 MCP가 대답하지 않음 | 첫 질문 | 합쳐 2초 기다리고 보낸다 | 답변이 시작된다. 그 MCP는 목록에서 "연결 중"이다 |
| 〃 | 다음 질문 · 다른 새 대화 | 기다리지 않는다 | 바로 답한다 |
| 〃 | 답변 도중에 MCP가 대답함 | 그대로 연결된다 | 같은 답변이 그 도구를 쓴다 |
| 〃 | `@`로 지정한 질문 | 연결되거나 실패할 때까지 기다린다 | 진행 표시가 돈다. 멈출 수 있다 |
| 기다리는 중 | 멈춤을 누름 | 보내지 않는다 | "중단됨". 다음 질문은 바로 나간다 |
| 도는 대화 | 껐던 MCP를 켬 | 다음 질문 앞에서 연결한다. 1초를 넘기면 CLI를 다시 띄운다 | 같은 대화가 이어진다 |
| 〃 | 켠 MCP를 끔 | 다음 질문 앞에서 바로 끊는다. 연결 중이어도 같다 | 그 도구가 없어진다 |
| 연결이 바로 실패함 | 질문 | 그 도구만 빼고 보낸다. 질문마다 다시 연결해 본다 | "연결 실패". 서버가 되살아나면 다음 질문부터 쓴다 |
| 늦다가 실패함 | 질문 | 다시 연결하지 않는다 | "연결 실패". `@`로 지정하거나 껐다 켜면 다시 연결한다 |
| 백그라운드 작업이 돎 | 끊긴 MCP가 있는 채 질문 | 다시 연결하지 않고 그 도구만 뺀다 | 작업은 그대로 돈다. 끝난 뒤의 질문이 다시 연결한다 |

### 파생 UX / 엣지케이스

- 새 글이나 표시를 더하지 않는다(0367 D-007). 기다리는 동안 보이는 것은 지금의 진행 표시이고, 연결 상태는 MCP 목록에 지금처럼 보인다.
- 답하지 않는 MCP가 계속 "연결 중"이면 CLI가 제한 시간(기본 30초)에 실패로 바꾼다. 앱이 정한 시간이 아니다.
- 앱에서 고르지 않은 MCP(프로젝트의 `.mcp.json` 따위)도 앱에서 켠 것이 있는 대화에서는 같은 2초 안에서 기다린다.
- 같은 프로젝트의 두 대화가 함께 물어도 저마다 2초를 넘지 않는다.
- 손으로 친 `@이름`도 지정한 것으로 본다. 앱이 관리하는 MCP는 앱에 보이는 이름으로 지정한다.
- 켠 MCP가 여럿이고 그중 하나만 답하지 않으면, 나머지는 그 질문의 첫 요청부터 쓴다.

## 6. 범위 / 비범위

- **범위**: Claude 대화의 MCP 대기 · 대화 도중에 켜고 끈 MCP · 끊긴 MCP의 다시 연결 · 단발 요청.
- **비범위**: OpenCode(0372) · MCP의 연결 제한 시간 바꾸기 · 인증이 필요한 MCP의 로그인 · 새 화면이나 글 · 앱을 껐다 켜도 늦는 것을 기억하기.

| 미룬 항목 | 맡는 곳 | 이 handoff가 남긴 자리 |
|---|---|---|
| 도구를 쓰다 죽은 stdio MCP | CLI | CLI는 상태를 `connected`로 두고 도구도 보인다(실측). 앱이 알 방법이 없다. 껐다 켜면 되살아난다 |
| 질문을 기다리는 까닭을 보이기 | 사용자가 바라면 새 handoff | 앱은 어느 MCP를 기다리는지 안다(`mcp-input.ts`) |

**릴리스 노트에 적을 것** — 0369보다 먼저 배포하면 그 배포의 노트에, 함께 배포하면 0369 §6의 표에 더한다.

| 바뀌는 것 | 적을 말 |
|---|---|
| MCP 대기 | Claude 대화는 MCP가 연결되길 합쳐 2초까지만 기다린다. 늦게 연결된 MCP는 답변 도중에도 쓴다. 꼭 써야 하는 MCP는 `@`로 지정하면 연결되길 기다린다 |
| 늦는 MCP | 2초를 넘긴 MCP는 다음 질문이 다시 기다리지 않는다. 나중에 실패한 것을 다시 연결하려면 `@`로 지정하거나 껐다 켠다 |

## 7. Requirements / Acceptance — `R ↔ AT`

실제 CLI 시험은 SDK에 든 Claude CLI(2.1.358)에 시험이 띄운 모의 모델과 stdio MCP를 붙인다. MCP는 시험이 정한 때에 대답하거나 죽는다.

| R | AT / AC | 동작 기준 (Given / When / Then) | 보호 시험 원본 → 사본 | 프로덕션 도달 경로 |
|---|---|---|---|---|
| R-01 | AC1 | 답하지 않는 MCP 다섯(앱에서 켠 셋 · 사용자의 `~/.claude.json` 하나 · 프로젝트 하나)이 있어도 첫 질문이 MCP를 기다리는 시간은 모두 합쳐 2초를 넘지 않고, 정상 MCP의 도구는 첫 요청에 있다. CLI가 뜨는 시간은 세지 않는다 | AT-01 · ST-01 · IT-01 · UT | `admitInput` → `ClaudeMcpInput.apply` → 모델 |
| R-01 | AC2 | 다음 질문도, 새 대화의 첫 질문도 시간을 넘긴 MCP를 다시 기다리지 않는다. 껐다 켜거나 설정을 바꾸면 다시 기다린다 | AT-01 · AT-02 · ST-01 · IT-02 · UT | `LateClaudeMcp` ← 앱의 설정 개정 |
| R-02 | AC3 | `@`로 지정한 MCP는 연결되거나 실패한 뒤에 보낸다. 2초를 넘어도 같고, 지정하지 않은 것은 함께 기다리지 않는다. 기다리다 멈추면 보내지 않고, 다음 질문은 바로 나간다 | AT-01 · AT-02 · ST-01 · UT | `pluginMentionIds` → `reconnectMentioned` · `waitForConnections` |
| R-01 | AC4 | 늦게 연결된 MCP는 도는 답변이 바로 쓴다 — 같은 답변의 다음 요청에 도구가 보이고, 부르면 대답한다 | AT-01 · UT | `judge` → `makeMcpExclusionHook` |
| R-03 | AC5 | 꺼 둔 셋(답 없음 둘 · 정상 하나)을 대화 도중에 한꺼번에 켜면 CLI를 한 번만 다시 띄우고 보낸다. 대화 id와 앞의 내용이 이어진다. 정상인 것은 그 질문의 첫 요청에 있고, 기다린 시간은 다시 띄운 뒤까지 합쳐 센다 | AT-02 · ST-01 · IT-01 · UT | `reconnect` → `clearSavedMcpOff` → `restartBeforeAccept` → `SessionRuntime` |
| R-03 | AC6 | 바로 실패한 MCP는 그 도구만 빠지고, 되살아나면 다음 질문이 다시 연결해 쓴다. 늦다가 실패한 것은 `@`로 지정하거나 껐다 켤 때만 다시 연결한다 | AT-02 · IT-01 · UT | `reconnect` · `judge` |
| R-03 | AC7 | 끈 MCP는 연결 중이어도 바로 끊기고 도구가 다시 나타나지 않는다 | AT-02 · UT | `disconnect` |
| SD-01 | AC8 | 도는 작업이 있으면 CLI를 다시 띄우지 않는다. 끊긴 MCP는 기다리지 않고 이번 질문에서 뺀다. 작업이 끝난 뒤의 질문이 다시 연결한다 | AT-02 · ST-01 · UT | `background.snapshot` → `working()` |
| R-04 | AC9 | 제목과 폴더 이름을 짓는 단발 요청은 MCP를 띄우지 않는다 | AT-02 · IT-01 | `complete` → `strictMcpConfig` |
| R-04 | AC10 | 앱에서 켠 MCP가 없는 대화와 사용자가 적은 값은 그대로다. 사용자의 값은 `CLAUDE_CODE_MCP_STARTUP_WAIT_MS`와 `MCP_SERVER_CONNECTION_BATCH_SIZE`이고, 환경 변수와 앱의 엔진 설정 어디에 적어도 된다 | IT-01 · UT · 앞 handoff의 실제 CLI 시험 | `adaptMcpWait` |

| 이름 | 보호 시험 원본(`tests/`) | 사본(`app/`) |
|---|---|---|
| AT-01 | `claude-mcp-wait.cli.integration.test.ts` | `scripts/e2e/` |
| AT-02 | `claude-mcp-switch.cli.integration.test.ts` | `scripts/e2e/` |
| ST-01 | `claude-mcp-wait.contract.test.ts` | `src/agent/app/chat-turn/` |
| IT-01 | `mcp-options.contract.test.ts` | `src/agent/adapters/claude/` |
| IT-02 | `claude-mcp-wiring.contract.test.ts` | `src/agent/app/agent-host/` |
| fixture | `claude-mcp-wait.testfixture.ts` · `mcp-cli.testfixture.ts` | `scripts/e2e/` · `src/agent/adapters/claude/` |
| 회귀 | 0333 `claude-input` · 0342 `claude-live-channel` · 0347 `claude-acp-port` · 0356 `claude-acp-background` · 0357 `claude-acp-cancel`(`gate.json`에 있다) | 그대로 |

0369 §7의 조건 셋은 1 → AC1, 2 → AC2, 3 → AC3이다.

### AC 검증 주의사항

- AC1의 2초는 실제 CLI로 재면 PC의 빠르기에 따라 흔들린다. 정확한 값은 가짜 CLI와 가짜 시계로 보고(ST-01 — 2,000 ~ 2,050 ms), 실제 CLI에서는 그 MCP가 아직 "연결 중"일 때 질문이 나갔는지를 본다.
- AC1의 정상 MCP는 답하지 않는 셋 뒤에 적혀 있다. 묶음 값을 넘기지 않으면 첫 요청에 도구가 없어 실패한다.
- AC4는 모델이 첫 도구를 부르는 사이에 MCP를 연결시키고, 다음 요청의 도구 목록과 그 도구의 결과까지 본다.
- AC5의 대화 id와 앞의 질문은 다시 띄운 CLI가 모델에 보낸 요청에서 확인한다.
- AC8의 백그라운드 작업은 실제 프로세스다. 질문을 보낸 뒤에도 그 프로세스가 살아 있는지 본다.
- 지금 코드에서 새 시험 33건 가운데 24건이 실패한다. 통과한 9건은 지금도 지키는 것이다 — 사용자의 값 · 앱에서 켠 것이 없는 대화 · 바로 실패한 것의 다시 연결 · 상태를 읽지 못했을 때.

## 7-A. V / Trace Matrix

- 기준 V: 없음. 0333 · 0337은 지금의 V 구조 앞에 쓰여 상속하지 않는다. 그 시험은 `VP-06` · `VP-07`이 그대로 다시 돌린다.
- 모든 노드가 `NEW`이거나 앞의 것을 바꾸는 `CHANGED`다. `INHERITED`는 없다.
- `NOT_REQUIRED`는 없다. `gate.json`의 pair와 아래 표가 같다.

### Node registry

| Node | 레벨 | 계약 / 본문 절 | provenance | 기준선 출처 / 대체 node |
|---|---|---|---|---|
| R-01 | R | AC1 · AC2 · AC4 — 답하지 않는 MCP가 질문을 붙잡지 않는다 / §5 · §7 | CHANGED | 0337 D-002 |
| R-02 | R | AC3 — `@`로 지정한 것은 기다린다 / §5 · §7 | NEW | — |
| R-03 | R | AC5 ~ AC7 — 켜고 끈 것과 끊긴 것 / §5 · §7 | CHANGED | 0333 D4 · 0337 D-001 |
| R-04 | R | AC9 · AC10 — 단발 요청과 그대로인 것 / §7 | NEW | — |
| SD-01 | SD | AC1 · AC5 · AC8 — CLI를 다시 띄우는 때와 이어서 세는 시간 / §9 · §13 | NEW | — |
| AR-01 | AR | CLI에 넘기는 옵션 · 돕는 CLI · 도구 막기의 배선 / §9 | CHANGED | 0337의 도구 막기 |
| AR-02 | AR | 앱의 설정이 바뀐 것이 어댑터까지 가는 배선 / §9 | NEW | — |
| MD-01 | MD | 질문 앞에서 맞추고 기다리는 규칙 / §10 | CHANGED | 0333 · 0337의 `input-resources.ts` |
| MD-02 | MD | 저장된 꺼짐 지우기 · 옵션의 기본값 / §10 | NEW | — |

### Pair registry

| Pair | left ↔ right | requiredness | production path `start → edges → end` | 시험 (보호 원본 / UT) | 핵심 자리(§10) | 작업 |
|---|---|---|---|---|---|---|
| VP-01 | R-01 · R-02 ↔ AT-01 | REQUIRED | 실제 CLI → 상태 → 기다림 → 모델의 요청에 보인 도구 | 보호 AT-01 | C1 · C2 · C5 ~ C7 · C14 | T3 |
| VP-02 | R-03 · R-04 ↔ AT-02 | REQUIRED | 앱의 선택 → 켜기 · 끄기 · 다시 띄우기 → 모델의 요청 | 보호 AT-02 | C3 · C4 · C15 · C18 | T3 |
| VP-03 | SD-01 ↔ ST-01 | REQUIRED | `SessionRuntime.send` → 어댑터 → 다시 띄우기 → 이어서 센 시간 | 보호 ST-01 | C21 · C22 · C24 · C25 | T2 |
| VP-04 | AR-01 · AR-02 ↔ IT-01 · IT-02 | REQUIRED | 앱의 선택 → SDK의 옵션 · 돕는 CLI · 막는 도구 / 데이터의 설정 개정 → 늦는 것을 잊음 | 보호 IT 둘 | C16 ~ C20 · C23 | T2 |
| VP-05 | MD-01 · MD-02 ↔ UT | REQUIRED | 질문 하나 → 상태 읽기 → 끄기 · 켜기 · 기다리기 → 판정 | UT 넷 | C1 ~ C15 | T1 |
| VP-06 | 0333 · 0337의 규칙 · 배치 등록 ↔ UT · 규칙 검사 | REGRESSION | Claude 어댑터 전체 · 답변의 진행 · 세션의 수명 | `adapters/claude` · `chat-turn` · `features/sessions` · `check-ui-thread` | — | T2 |
| VP-07 | 0333 · 0342 · 0347 · 0356 · 0357의 R ↔ AT | REGRESSION | 실제 CLI → 입력 자원 · 이어 받기 · 멈춤 · 백그라운드 작업 | 앞의 보호 AT 다섯 | — | T3 |

# Part II — Technical Design

> 표 A의 "지금"은 지금 코드(`26bacca0`)의 줄이다. 나머지 좌표는 이 handoff의 참조 구현([`prototype.patch`](prototype.patch))을 붙인 트리의 줄이다. 경로를 적지 않은 파일은 `app/src/agent/adapters/claude/` 아래에 있다.

## 8. Research — 현재 코드와 계약

### 표 A — 지금 코드와 답하지 않는 MCP

| 주제 | 지금 | 답하지 않는 MCP가 있으면 | 할 일 |
|---|---|---|---|
| 켠 MCP를 확인하기 | 하나씩 차례로, 하나에 30초까지 상태를 본다(`input-resources.ts:142-207`, `:144`) | 둘이면 첫 질문이 58.6초, 두 대화가 함께 물으면 90초(가짜 CLI). 대화 도중에 켠 하나가 30.0초(실제 CLI) | 모두 합쳐 2초(D-701) |
| CLI의 시작 대기 | 앱은 정하지 않는다. 앱이 넘긴 MCP가 있으면 CLI가 첫 질문을 30초까지 잡는다(공식 문서) | 앱의 확인을 줄여도 첫 질문은 30.1초다(0369 §6에서 잼) | CLI의 대기를 0으로(D-702) |
| 시작 묶음 | 정하지 않는다. CLI의 기본값은 3이다 | 앞의 셋이 답하지 않으면 정상 MCP가 시작되지 않는다 | 20으로(D-703) |
| 끊긴 것을 다시 켜기 | 켜는 요청을 보내고 끝까지 기다린다(`input-resources.ts:183`) | 그동안 CLI가 질문 · 상태 조회 · 멈춤을 모두 막는다 | 1초까지. 넘기면 CLI를 다시 띄운다(D-704) |
| 다음 질문 | 실패한 것을 질문마다 다시 켠다 | 질문마다 30초 | 늦는 것을 기억한다(D-705) |
| `@` 지정 | 보지 않는다. `pluginMentionIds`는 OpenCode만 쓴다(`v1/channel.ts:364`) | 구분이 없다 | 지정한 것만 끝까지 기다린다(D-706) |
| 끄기 | 연결 중이면 끝나길 기다린 뒤 끈다(`input-resources.ts:172-179`) | 끈 것을 30초 기다린다 | 바로 끊는다(D-707) |
| 아직 연결 중인 것 | 30초 뒤에도 연결 중이면 도구를 막는다(`input-resources.ts:189-193`) | 늦게 연결돼도 그 답변은 쓰지 못한다 | 막지 않는다(D-702) |
| 단발 요청 | 프로젝트의 MCP를 그대로 띄운다(`adapter.ts:454`) | 제목이 2.1초 늦다 | 띄우지 않는다(D-709) |

### 표 B — 실측

SDK 0.3.358에 든 CLI 2.1.358을 가짜 모델과 가짜 MCP에 붙여 Linux에서 쟀다.

| 재 본 것 | 결과 | 설계에 준 영향 |
|---|---|---|
| **시작 대기** — 답 없는 MCP 셋, 상한 2000 | 첫 질문만 2.2 ~ 2.3초, 다음 질문은 0.01초. 상한이 0이면 0.28 ~ 0.38초. 상한은 CLI가 뜬 때부터 센다 | D-702 |
| 〃 앱 안의 MCP(내장) | 상한이 0이어도 CLI가 연결되길 기다린다(공식 문서) | 내장만 켠 대화는 CLI에 맡긴다 |
| 〃 답 없는 stdio 넷이 앞에 있음 | 묶음이 3이면 정상 MCP는 시작도 못 한다. 늘리면 0.26초 안에 모두 시작한다 | D-703 |
| 〃 CLI의 첫 상태 | 네 출처(프로젝트 · 로컬 · 플러그인 · 앱이 넘긴 것)의 MCP가 63번 모두 빠짐없이 있다. 첫 대답은 87 ~ 533 ms에 온다 | 첫 대답부터 센다(D-701) |
| **늦게 연결됨** — 3.5초 뒤 대답하는 MCP | 같은 답변의 다음 요청부터 도구가 보이고 불린다 | D-702 |
| **켜기** — 답 없는 MCP를 켜는 동안 | 질문과 다른 요청 일곱(상태 조회 · 권한 모드 · 모델 · 설정 · 명령 목록 · 다른 MCP 끄기 · 멈춤)이 모두 끝날 때까지 막힌다 | D-704 |
| 〃 바로 실패하는 것 | stdio 51 ~ 55 ms · HTTP 거절 4 ms · 503 7 ms · 401 22 ms | 그 자리에서 다시 연결해도 된다 |
| 〃 도는 CLI를 막지 않고 켜는 방법 | 없다. `reloadPlugins`는 켜지 않고 `setMcpServers`는 1.5 ~ 6.8초 막는다 | CLI를 다시 띄운다 |
| **저장** — 켜고 끈 뒤 | 0 ~ 수십 ms에 CLI의 프로젝트 상태(`disabledMcpServers`)에 적힌다. 대답보다 늦을 수 있다 | 돕는 CLI가 끝나길 기다린다 |
| 〃 꺼짐이 저장된 답 없는 셋을 한꺼번에 켬 | 첫째만 저장된다. CLI를 다시 띄우면 나머지 둘은 꺼진 채다 | 저장된 꺼짐을 먼저 지운다 |
| 〃 같은 이름의 빈 MCP만 가진 CLI에서 켬 | 하나에 1 ~ 11 ms, 셋을 켜고 끝나는 데 173 ~ 210 ms. 대화 파일이 남지 않는다 | `clearSavedMcpOff` |
| **끄기** — 연결 중에 끔 | 0 ~ 3 ms에 꺼진다. 연결이 끝나는 순간의 앞뒤에 꺼도 도구가 다시 나타난 것이 16번 중 0번이다 | D-707 |
| **죽은 MCP** — 답변 사이에 죽은 stdio | 상태가 `connected`로 남고 도구도 보인다. 다시 켜면 75 ~ 96 ms | §6 미룬 항목 |
| **이름** — 같은 이름이 여러 곳에 있음 | 목록에 한 줄만 나온다. 앱이 넘긴 것 · 로컬 · 프로젝트의 차례로 이긴다 | 출처까지 같아야 그 MCP다 |
| **단발 요청** — 프로젝트에 답 없는 MCP | 2.1초 늦다. `strictMcpConfig`면 0.12초이고 MCP를 띄우지 않는다 | D-709 |
| **버린 방법** — `MCP_TIMEOUT`을 줄여 끊기 | 플러그인의 stdio MCP는 실패가 파일에 남아 새 CLI가 15분 동안 건너뛴다 | §4 |

참조 구현을 같은 CLI로 돌린 결과다. 질문을 보낸 때부터 모델에 닿은 때까지이고 CLI가 뜨는 시간이 들어 있다.

| 시나리오 | 결과 |
|---|---|
| 답 없는 MCP 넷과 정상 하나 | 첫 질문 2.21초 · 다음 질문 13 ms · 새 대화의 첫 질문 187 ms. 첫 요청에 정상 MCP의 도구가 있다 |
| 꺼 둔 셋(답 없음 둘 · 정상 하나)을 한꺼번에 켬 | 1.38초. CLI를 한 번 다시 띄웠고 대화 id가 같다. 그다음 질문 13 ms |
| 실패한 것이 되살아남 | 45 ms에 다시 연결해 첫 요청에 도구가 있다. 다시 띄우지 않는다 |
| `@`로 지정하고 3초 뒤 연결됨 | 3.07초 |
| 단발 요청, 프로젝트에 답 없는 MCP | 0.14초. MCP를 띄운 횟수 0 |

### 표 C — 0369 · 앞 handoff와 다른 점

번호는 0375 §8 표 C에 이어진다.

| # | 0369 · 앞 handoff | 실제 | 이 handoff가 한 일 |
|---|---|---|---|
| C-47 | 권한 값 2000과 앱의 상한을 함께 고친다(0369 §6) | CLI의 상한은 첫 질문에만 걸린다. 끊긴 것을 다시 연결하는 시간, 다시 띄운 뒤의 대기와 합쳐 세지 않는다 | CLI의 대기를 0으로 두고 앱이 모두 센다(D-702) |
| C-48 | 답하지 않는 MCP의 수만 문제로 봤다(0369 §6) | stdio 셋이 답하지 않으면 정상 MCP도 시작되지 않는다 | 묶음을 20으로(D-703) |
| C-49 | 끊긴 것은 켜는 요청으로 다시 연결하고 상한까지 기다린다(0337 D-002) | 그 요청이 끝날 때까지 CLI가 질문도 멈춤도 받지 않는다. 상한을 줄여도 풀리지 않는다 | 1초를 넘기면 CLI를 다시 띄운다(D-704) |
| C-50 | 켜고 끈 것은 CLI가 저장해 다음 CLI에 이어진다(0333) | 여럿을 한꺼번에 켜면 첫째만 저장된다 | 다시 띄우기 전에 저장된 꺼짐을 지운다(D-704) |
| C-51 | 단발 요청에는 MCP가 필요 없다(`adapter.ts:478`의 주석) | 넘기지 않을 뿐 프로젝트의 MCP는 뜬다 | 띄우지 않는다(D-709) |

### 전수 조사

| 대상 | 검색 / 방법 | N | 의미 |
|---|---|---:|---|
| CLI에 켜고 끄는 요청을 보내는 곳 | `rg "toggleMcpServer\("`(`app/src`, 시험 밖) | 4 | 끄기와 켜기 하나씩(`mcp-input.ts:114 · 214`) · 돕는 CLI(`mcp-saved-off.ts:33`) · 넘기기만 하는 껍데기(`sdk.ts:67`) |
| CLI의 상태를 읽는 곳 | `rg "mcpServerStatus\(\)"`(〃) | 3 | `mcp-input.ts:235` · 메뉴의 목록(`native-resources.ts:114`) · 껍데기. 메뉴는 3초 제한이 있어 CLI가 막혀 있어도 멈추지 않는다(`session-resources.ts:48`) |
| 단발 요청을 보내는 곳 | `rg "adapter\.complete\("`(〃) | 2 | 제목(`title-generation.ts:80`)과 폴더 이름(`prepare-worktree.ts:116`). 둘 다 도구를 쓰지 않는다 |
| 다시 띄우라는 답을 받는 곳 | `rg "=== 'restartBeforeAccept'"`(〃) | 2 | 어댑터(`adapter.ts:1041`)와 세션(`session-runtime.ts:644`). 세션이 같은 질문 번호로 다시 연다 |
| 앱의 확장 설정이 바뀔 때 오르는 번호 | `rg "nativeExtensionRevision"`(`app/src/data`) | 2곳 | 켜고 끌 때(`settings-store.ts:73`)와 설정을 합칠 때(`:124`). 껐다 켜도 두 번 오른다 |

### 수치 / 전칭 표현 검산

- "모두 막힌다": 켜는 요청을 보낸 채 질문과 요청 일곱을 보냈고 모두 그 요청이 8초 뒤에 끝난 다음에 끝났다. 멈춤도 그 하나다.
- "저장은 CLI만 한다": 앱의 코드에 `disabledMcpServers`를 쓰는 곳은 0건이다.
- "합쳐 2초": 상태를 50 ms마다 보므로 한 번 더 볼 만큼(50 ms)은 넘을 수 있다. ST-01이 2,050 ms를 상한으로 잠근다.

## 9. Architecture / Data & Control Flow — AS-IS → TO-BE

### AS-IS — 현재 구조와 문제 발생 경로

```text
질문 ─→ adapter.ts admitInput
          └→ input-resources.ts applyClaudeInputResources
                켠 것마다 차례로: 상태 확인 → 켜기 요청(끝까지 기다림) → connected가 될 때까지 30초
          └→ CLI에 질문 ─→ CLI의 시작 대기(30초) ─→ 모델
```

- 현재 책임 소유자: 기다림을 앱과 CLI가 따로 센다. 앱은 대상마다, CLI는 첫 질문에만 센다.
- 현재 오류/정리 경로: 상한을 넘기면 그 도구만 막고 보낸다(0337). 다음 질문은 아무것도 기억하지 않는다.
- 문제의 직접 원인: 상한이 대상마다 있고, 켜는 요청 하나가 CLI 전체를 막는다.

### TO-BE — 변경 후 목표 구조와 동작 경로

```text
앱의 선택 ─→ CLI를 띄움: 시작 대기 0 · 묶음 20 (adapt.ts adaptMcpWait)
질문 ─→ adapter.ts admitInput(질문 번호 · 글의 `@` · 앞에서 기다린 시간)
          └→ mcp-input.ts ClaudeMcpInput.apply
               첫 상태 → 여기서부터 셈
               disconnect ── 끈 것
               reconnect ── 켰는데 끊긴 것, 합쳐 1초
                   └ 넘김 → mcp-saved-off.ts(저장된 꺼짐을 지움) → restart
               reconnectMentioned ── `@`로 지정한 것
               waitForConnections ── 합쳐 2초 → 넘긴 이름을 LateClaudeMcp에
               judge ── 막을 도구
          ├ restart → restartBeforeAccept → session-runtime.ts가 같은 질문으로 CLI를 다시 띄움
          └ 보냄 → 모델. 그사이 연결된 것은 다음 요청부터

데이터의 설정 개정 ─→ bootstrap.ts choiceRevision ─→ extensionControl ─→ LateClaudeMcp가 잊음
```

- 변경 후 책임 소유자: 기다림은 `ClaudeMcpInput` 하나가 센다. 늦는 것의 이름은 어댑터에 하나 있는 `LateClaudeMcp`가 갖는다.
- 변경 후 오류/정리 경로: 상태를 읽지 못하면 앱에서 고른 것을 모두 막고 보낸다(0337 그대로). 돕는 CLI가 실패하면 까닭을 로그에 남기고 이어 간다.
- 유지되는 불변식 / 의도적으로 바뀌는 불변식: 실패가 질문을 막지 않는 것, 막을 도구를 질문마다 다시 정하는 것은 그대로다. "연결되지 않았으면 막는다"가 "실패했으면 막는다"로 바뀐다.

### AS-IS → TO-BE Delta

| 비교 축 | AS-IS | TO-BE | 변경 이유 / 요구 연결 |
|---|---|---|---|
| 책임/소유권 | 앱과 CLI가 따로 센다 | 앱이 센다 | D-702 · AC1 |
| data/control flow | 대상마다 차례로 30초 | 끄기 → 다시 연결 → `@` → 기다리기, 합쳐 2초 | D-701 · AC1 |
| 〃 | `@`를 보지 않는다 | 질문의 글에서 이름을 읽는다 | D-706 · AC3 |
| state/contract | 기억하는 것이 없다 | 늦는 이름과, 다시 띄울 질문이 기다린 시간 | D-705 · AC2 · AC5 |
| 〃 | 확장 설정의 값만 어댑터에 온다 | 바뀐 횟수도 온다 | 껐다 켜면 값은 그대로다 · AC2 |
| error/lifecycle | 켜는 요청이 끝나야 다음으로 간다 | 1초를 넘기면 CLI를 다시 띄운다 | D-704 · AC5 |
| 〃 | 연결 중인 도구를 막는다 | 막지 않는다 | D-702 · AC4 |
| test seam/관측점 | SDK의 함수를 하나씩 바꿔 끼운다 | 차례 · 막힘 · 저장까지 흉내 내는 가짜 CLI 하나 | VP-03 ~ VP-05 |

### 핵심 책임 분리

| 책임 | 지금 | 이후 | 근거 |
|---|---|---|---|
| 앱의 선택을 이름과 출처로 바꾸기 | `input-resources.ts` | 그대로 | 0333 |
| 질문 앞에서 맞추고 기다리기 | `input-resources.ts` | `mcp-input.ts` | D-701 |
| 저장된 꺼짐 지우기 | 없다 | `mcp-saved-off.ts` | D-704 |
| 사용자가 적은 값이 이기게 하기 | 모델의 창 하나만(`adapt.ts`) | 같은 규칙(`withEnvDefaults`)을 둘이 쓴다 | D-703 |

**다른 handoff와의 계약**

- '전환'(0369)은 이 handoff를 기다리지 않는다. 두 패치가 함께 고치는 파일은 둘(`ui-thread-rules.mjs` · `bootstrap.ts`)이고 고치는 줄은 겹치지 않는다. 참조 구현은 지금 트리와 0375까지의 참조 구현을 붙인 트리에 모두 붙는다.
- 0370 ~ 0375는 `ExtensionControl`에 새로 생긴 `choiceRevision`을 쓰지 않는다. 적지 않아도 되는 칸이다.

## 10. 계약 / 타입 / 강제 지점

앞이 비면 바로 앞의 파일과 같다.

| V node / pair | 계약/필드 | SSOT | 누가 | 언제 강제 — 자리 목록 | 자리 검색 · 제외 | 핵심 | 규칙 칸 → UT 입력 칸 | 실패 의미 |
|---|---|---|---|---|---|---|---|---|
| MD-01 / VP-05 | 합쳐 2초 · 그중 1초 | `WAIT_MS` · `RECONNECT_MS` | 질문 앞 | `mcp-input.ts:87-104 · 212-217 · 269` | census B | `C2` · `C8` · M1 · M4 · M5 — AC1 | 답 없음 / 늦음 / 모두 연결 · 앞에서 기다린 시간 0 / 1.2초 · 같은 프로젝트의 두 대화 | MCP의 수만큼 늦다 |
| 〃 | 기다릴 것인가 | `waitForConnections` | 〃 | `mcp-input.ts:165-182` | census B · C | `C6` · `C11` — AC1 · AC2 · AC3 | 앱에서 켬 / 끔 / 고르지 않음 / 내장 × 연결 중 / 목록에 없음 × 늦던 것 / 아닌 것 × `@` 있음 / 없음 · 선택이 바뀜 | 먹통인 MCP를 계속 기다리거나, 정상 MCP가 빠진다 |
| 〃 | 늦는 이름 | `LateClaudeMcp` | 어댑터 하나 | `mcp-input.ts:28-35 · 125-132 · 153-156 · 237-240` | census B | `C1` · `C10` — AC2 | 설정이 그대로 / 바뀜 · 새 CLI에서 제때 / 뒤늦게 연결 | 질문마다 2초가 든다 |
| 〃 | 끄기 | `disconnect` | 질문 앞 | `mcp-input.ts:109-118` | census A | `C3` — AC7 | 연결됨 / 연결 중 / 실패 / 꺼짐 / 없음 × 끄기 성공 / 실패 | 끈 MCP의 도구가 불린다 |
| 〃 | 다시 연결 | `reconnect` | 〃 | `mcp-input.ts:123-141 · 212-219` | census A · E | `C4` · `C8` · M2 — AC5 · AC6 · AC8 | 꺼짐 / 실패 / 로그인 필요 × 바로 끝남 / 1초를 넘김 × 나머지에 꺼짐 있음 / 없음 × 작업이 돎 / 안 돎 | 막힌 CLI에 질문을 넣는다 |
| 〃 | `@`로 지정 | `isMentioned` | 〃 | `mcp-input.ts:145-158 · 252-256` | census B | `C5` · `C12` · M3 — AC3 | 앱에서 켬 / 끔 / 고르지 않음 × 끊김 / 연결 중 × 1초 안 / 밖 · 앱이 관리하는 이름 / 전체 이름 · 기다리다 멈춤 | 지정한 도구 없이 답한다 |
| 〃 | 막을 도구 | `judge` | 〃 | `mcp-input.ts:191-201` · `adapter.ts:890 · 1002` | census E | `C7` · `C9` — AC4 · AC6 | 켬 / 끔 × 다섯 상태 / 없음 × 다른 출처의 같은 이름 | 실패한 도구를 모델이 부르거나, 늦게 온 도구가 막힌다 |
| MD-02 / VP-05 | 시작 대기와 묶음 | `adaptMcpWait` | CLI를 띄울 때 | `adapt.ts:155 · 180-185` · `adapter.ts:838` | census C | `C13` · `C14` · `C19` — AC1 · AC10 | 없음 / 환경 변수에 있음 / 엔진 설정에 있음 / 대소문자가 다름 · 하나만 적음 | CLI가 따로 30초를 잡거나, 사용자의 값을 덮는다 |
| 〃 | 저장된 꺼짐 | `clearSavedMcpOff` | 다시 띄우기 앞 | `mcp-saved-off.ts:25-34` · `adapter.ts:927-933` | census A · C · E | `C15` · `C20` · M6 — AC5 | 하나 / 여럿 · 끝남 / 실패 / 5초를 넘김 | 켠 MCP가 다시 띄운 CLI에서 꺼져 있다 |
| AR-01 / VP-04 | 다시 띄우기 | `restartBeforeAccept` | 어댑터 | `adapter.ts:984-997` | census E | `C23` · `C24` · M9 — AC1 · AC5 · AC6 | 끝나지 않은 연결 / 이 CLI에 없는 것 / 읽지 못한 상태 × 켜고 끈 것이 바뀜 / 그대로 | 다시 띄우기를 되풀이하거나, 막힌 채 보낸다 |
| 〃 | 단발 요청 | `complete` | 〃 | `adapter.ts:492` | census C | `C18` — AC9 | — | 제목이 MCP 때문에 늦다 |
| SD-01 / VP-03 | 이어서 세기 | `mcpWaited` | 〃 | `adapter.ts:936-937 · 951 · 976-995` | census B | `C21` · `C22` · `C24` — AC1 | 다시 띄운 질문 / 그다음 질문 | 다시 띄울 때마다 2초를 새로 센다 |
| 〃 | 도는 작업 | `backgroundWork` | 〃 | `adapter.ts:1161-1163` · `mcp-input.ts:90 · 128` | census E | `C25` · `C4` — AC8 | 있음 / 없음 / CLI가 스스로 하는 일 | 사용자의 작업이 죽는다 |
| AR-02 / VP-04 | 설정이 바뀐 횟수 | `nativeExtensionRevision` | 데이터 → 어댑터 | `bootstrap.ts:258-259` · `agent/app/extension-control.ts:17-18` · `adapter.ts:415` | census D | `C16` · `C17` · M7 · M8 — AC2 | 껐다 켬 / 다시 배포 / 그대로 | 고친 MCP를 계속 건너뛴다 |

- 핵심 자리의 기준: **틀리면 질문이 늦거나, 켠 MCP를 까닭 없이 못 쓰거나, 끈 MCP가 불리는 자리**다. 원문 인용(`cite`)은 §7의 문장이고 전부 `gate.json`에 있다.
- 차례 · 형제 자리 · 한 줄이 계약인 것(M1 ~ M9)은 항 변이로 잴 수 없어 그 글을 바꾸는 변이를 등록했다.

**등록 변이가 찾는 글 — 구현자가 이 글자 그대로 적는다.** 다르면 게이트가 SKIP을 찾은 것으로 센다.

| 파일 | 글 |
|---|---|
| `mcp-input.ts` | `await this.read(signal)` 바로 다음 줄에 `const began = Date.now() - waited`(둘 다 네 칸 들여쓰기) |
| 〃 | `delay(ms, false, {` · `signal: AbortSignal.any([signal, timer.signal])` · `finishes(this.connecting, signal, Date.now() + SAVE_MS)` |
| `mcp-saved-off.ts` | `for await (const message of cli) void message`(네 칸 들여쓰기) |
| `adapter.ts` | `extensionControl?.deploymentRevision?.()].join()` · `mcp = { excluded, unregistered: [], restart: false, waited }` |
| `app/src/agent/app/agent-host/bootstrap.ts` | `choiceRevision: () => this.mirror.getAll().nativeExtensionRevision` |

**census 다섯 벌**(저장소 루트, 참조 구현을 붙인 트리 — 모두 종료 0 · 미분류 0 · 목록만 0). 검색 · 운반 후보 · 목록 · 제외는 A 12 · 7 · 4 · 5, B 34 · 32 · 28 · 4, C 13 · 8 · 9 · 4, D 13 · 8 · 5 · 8, E 34 · 26 · 23 · 3이다.

```bash
T=.agents/skills/handoff-verify/scripts/site_census.mjs
C=app/src/agent/adapters/claude; A=app/src/agent/app; N=app/src/node/adapters/common
# A — CLI의 MCP를 보고, 켜고, 끄는 자리
node $T --search "rg -nH -g !*.test.ts -g !*.testfixture.ts 'mcpServerStatus|toggleMcpServer|reconnectMcpServer|setMcpServers' app/src" \
  --sites $C/mcp-input.ts:114,$C/mcp-input.ts:212-217,$C/mcp-input.ts:235,$C/mcp-saved-off.ts:33 \
  --excluded $C/native-resources.ts:114,$C/sdk.ts:31-32,$C/sdk.ts:66-67
# B — 기다린 시간을 세고 늦는 것을 기억하는 자리
node $T --search "rg -nH 'WAIT_MS|RECONNECT_MS|SAVE_MS|Date\.now\(\)|late\.(has|add|forget)|\bwaited\b|waitedBefore|mcpWaited|this\.born' $C/mcp-input.ts $C/adapter.ts" \
  --sites $C/mcp-input.ts:87-104,$C/mcp-input.ts:125-132,$C/mcp-input.ts:149-157,$C/mcp-input.ts:175-180,$C/mcp-input.ts:212-217,$C/mcp-input.ts:237-240,$C/mcp-input.ts:269,$C/adapter.ts:936-937,$C/adapter.ts:951,$C/adapter.ts:976-995 \
  --excluded $C/mcp-input.ts:8-12,$C/adapter.ts:420
# C — CLI에 넘기는 시작 옵션
node $T --search "rg -nH -g !*.test.ts -g !*.testfixture.ts 'adaptMcpWait|withEnvDefaults|CLAUDE_CODE_MCP|MCP_SERVER_CONNECTION|strictMcpConfig|waitsForMcp' app/src" \
  --sites $C/adapt.ts:155,$C/adapt.ts:180-185,$C/adapter.ts:492,$C/adapter.ts:838,$C/mcp-saved-off.ts:28,$C/mcp-input.ts:165 \
  --excluded $C/adapter.ts:7,$C/adapter.ts:80,$C/adapt.ts:162,$C/mcp-input.ts:248
# D — 앱의 설정이 바뀐 것이 어댑터까지 가는 자리
node $T --search "rg -nH -g !*.test.ts -g !*.testfixture.ts 'choiceRevision|deploymentRevision' app/src" \
  --sites $C/adapter.ts:415,$A/agent-host/bootstrap.ts:258-259,$A/extension-control.ts:17-18 \
  --excluded $C/adapter.ts:395,$C/adapter.ts:523,$C/adapter.ts:553,$C/adapter.ts:623,$A/extension-control.ts:10-11,$N/extension-control.ts:6-8
# E — 도는 작업, 빼는 것, 다시 띄우기
node $T --search "rg -nH 'backgroundWork|excludedMcp|unregistered|\bexcluded\b|\brestart\b|working\(\)|working:|clearSaved' $C/adapter.ts $C/mcp-input.ts" \
  --sites $C/adapter.ts:890,$C/adapter.ts:927-935,$C/adapter.ts:984-1002,$C/adapter.ts:1163,$C/mcp-input.ts:90-104,$C/mcp-input.ts:123-137,$C/mcp-input.ts:191-201 \
  --excluded $C/adapter.ts:796,$C/adapter.ts:923,$C/adapter.ts:1042
```

- 제외한 줄: 상수와 형의 선언 · import · 껍데기(`sdk.ts:66-67`) · 메뉴의 상태 조회(`native-resources.ts:114`) · 배포 개정을 읽는 다른 자리(`adapter.ts:523 · 553 · 623`, 0333).

- **선언 경계**
  - 앱에서 켠 MCP가 없는 대화는 CLI의 대기를 그대로 쓴다. 프로젝트의 MCP만 있는 대화는 지금처럼 최대 2초까지 늦는다.
  - 사용자가 `CLAUDE_CODE_MCP_STARTUP_WAIT_MS`를 직접 적으면 CLI가 그만큼 더 잡는다. 앱이 세는 2초와 따로다.
  - CLI가 뜨는 시간은 2초에 넣지 않는다. 느린 PC에서는 첫 질문이 그만큼 더 늦다.
  - 늦는 이름은 앱을 끝내면 잊는다. 다시 연 앱의 첫 질문은 한 번 2초를 기다린다.
  - 같은 이름의 MCP를 여러 프로젝트가 쓰면 하나로 본다. 한 프로젝트에서 늦었으면 다른 프로젝트도 기다리지 않는다. 연결되면 도는 답변이 쓰는 것은 같다.
  - 앱에서 고르지 않은 MCP가 끊기면 다시 연결하지 않는다. `@`로 지정한 것만 한다. 지금도 앱이 고른 것만 다룬다.
  - CLI를 다시 띄우면 다른 MCP의 프로세스도 새로 뜬다. CLI의 예약(`CronCreate`)은 CLI가 되살리고, 스스로 정한 다음 깨우기는 없어질 수 있다. 플러그인이나 엔진 설정을 바꿀 때 다시 띄우는 것과 같다.
  - 다시 띄우기는 한 질문에 한 번이다. 멈춘 질문이 남긴 연결 때문에 다시 띄운 직후에 다른 것이 또 끊겨 있으면 한 번 더 띄울 수 있다. 그 뒤에는 1초를 이미 썼으므로 더 띄우지 않는다.
- 열린 입력 집합을 판정하는 산출물은 없다. CLI의 상태 다섯 가지는 `judge`가 "켰으면 연결됨 · 연결 중, 껐으면 꺼짐"만 통과시키므로 모르는 상태는 막는다.
- 같은 규칙이 두 자리에 있는 것은 둘이다. 사용자의 값이 이기는 규칙은 `withEnvDefaults` 하나를 쓰고, `@`를 읽는 규칙은 OpenCode와 같은 `pluginMentionIds`를 쓴다.
- 선택적 필드의 뜻: `choiceRevision`이 없으면 바뀌지 않는 것으로 본다(설정이 없는 시험 조립). `expectRegistration`이 없으면 목록에 나타나길 기다리지 않는다. `absentWhenOff`면 꺼진 것이 목록에 없어도 된다.
- 시간·부하에 기대는 시험: 순서와 시간은 가짜 시계로 본다. 실제 CLI 시험의 시간 값은 상한을 넉넉히 두고(`scaleMs(5_000)`), 판정은 그때 MCP가 "연결 중"이었는지로 한다.

## 11. 구현 설계

규범은 §3 · §5 · §7 · §10이다. [`prototype.patch`](prototype.patch)는 그것을 지키는 한 벌이다 — 생산 8 파일 · UT 7 · 배치 규칙 1 · 문서 3. 보호 사본은 들어 있지 않다.

```bash
git apply docs/handoff/0376-claude-mcp-wait/prototype.patch   # 지금 트리에 그대로 붙는다
```

| 변경/신규 파일 | 책임 | 변경 내용 | 테스트 seam |
|---|---|---|---|
| `mcp-input.ts`(새) | 질문 앞에서 맞추고 기다리기 | `ClaudeMcpInput` · `LateClaudeMcp` · `waitsForMcp` | 가짜 CLI · 가짜 시계 |
| `mcp-saved-off.ts`(새) | 저장된 꺼짐 지우기 | `clearSavedMcpOff` — 이름이 같은 빈 MCP만 가진 CLI를 잠깐 띄운다 | 가짜 `query` |
| `adapt.ts` | CLI에 넘길 환경 변수 | `adaptMcpWait`. 사용자의 값이 이기는 규칙을 `withEnvDefaults`로 뺀다 | 순수 |
| `input-resources.ts` | 앱의 선택을 이름과 출처로 | 적용하는 부분을 지우고 형(`ClaudeMcpTarget`)만 내보낸다 | 순수 |
| `adapter.ts` | 배선 | 옵션 · 돕는 CLI · 다시 띄우기 · 이어서 세기 · 단발 요청 | 가짜 `query` |
| `app/src/node/adapters/common/extension-control.ts` · `app/src/agent/app/extension-control.ts` · `…/agent-host/bootstrap.ts` | 설정이 바뀐 횟수 | `choiceRevision` | 0333의 가짜 조립 |
| `app/scripts/ui-thread-rules.mjs` | 배치 | 실제 CLI 시험 둘과 바탕 하나를 허용 목록에 | 0340 |

### 테스트 가능성

- 바꿔 끼우는 자리: SDK의 `query` 하나다. 가짜 CLI(`mcp-cli.testfixture.ts`)가 켜는 동안의 막힘 · 하나씩 하는 차례 · 저장되는 때 · 시작 시간을 실제 CLI에서 잰 대로 흉내 낸다.
- 시간을 관측할 지점: 어댑터의 기다림은 `node:timers/promises`를 쓴다. 가짜 시계가 이 모듈에 닿지 않으므로 바탕이 내보내는 `timersPromises()`로 바꾼다.
- 실제 CLI 시험은 앱의 어댑터와 세션(`ClaudeAdapter` · `SessionRuntime`)을 그대로 쓰고, 바탕(`claude-mcp-wait.testfixture.ts`)이 모델과 MCP를 대신한다. MCP는 시험이 파일을 쓰는 때에 대답한다.
- 구현자 주의
  - 핵심 자리의 oracle 하나가 시험 이름으로 고른다 — `adapt.test.ts`의 `describe('adaptMcpWait')`은 그대로 둔다.
  - `mcp-input.ts`에서 `node:child_process`를 부르지 않는다. 돕는 CLI도 SDK의 `query`로 띄운다.
  - 지운 시험 둘을 구현 보고에 적는다. `input-resources.test.ts`의 0337 시험 일곱은 같은 규칙을 `mcp-input.test.ts`로 옮긴 것이고, `adapter.native-plugins.test.ts`의 "waits for the startup connection to finish before disconnecting…"은 D-707이 뒤집은 규칙이다.

## 12. End-to-end 영향

### producer → consumer

```text
앱의 선택 ─→ claudeInputResources ─→ ClaudeMcpTarget{name, enabled, sources} ─→ ClaudeMcpInput
질문의 글 ─→ pluginMentionIds ─→ 이름(앱이 관리하는 MCP는 managedMcpToolServerName으로)
CLI ─→ mcpServerStatus {name, status, source} ─→ judge ─→ excludedMcp ─→ PreToolUse 훅이 그 도구를 막음
```

- producer 기준: 상태는 CLI가 준 그대로다. 앱은 `connected` · `failed` · `needs-auth` · `pending` · `disabled`를 새로 만들지 않는다.
- consumer 파생 규칙: 막는 도구는 질문마다 다시 정한다. 켠 것은 `connected`나 `pending`이면 통과하고, 끈 것은 꺼졌을 때만 통과한다.
- 파생 가능한 합성값이 정본을 우회하지 않는가: 늦는 이름은 기다릴지만 정한다. 막을지는 CLI의 상태로만 정한다.

### 부팅/등록/초기화 변경 시 기존 소비처

| 기존 소비처 | 값 증가/변경 시 영향 | 회귀 AC |
|---|---|---|
| CLI가 띄우는 셸 | 묶음 값 하나를 물려받는다. 시작 대기는 CLI가 빼고 넘긴다(실측). 셸에서 띄운 `claude`도 stdio MCP를 20개까지 함께 띄울 뿐이다 | — |
| `applyClaudeInputResources`를 부르던 곳 | `adapter.ts` 한 곳이고 `ClaudeMcpInput`으로 바뀐다 | VP-06 |
| `ExtensionControl`을 만드는 곳(`createExtensionControl` 하나와 시험의 가짜들) | 새 칸은 적지 않아도 된다 | 형 검사 |
| MCP 목록과 메뉴 | CLI의 상태를 그대로 읽는다. 새 대화 직후에 "연결 중"이 더 자주 보인다 | AC4 |

## 13. Lifecycle / 오류 / 정리

- 생성/시작: `ClaudeMcpInput`은 CLI 하나에 하나이고 그 CLI의 첫 상태를 받을 때 나이를 재기 시작한다. `LateClaudeMcp`는 어댑터에 하나다.
- 다음 전이: 질문은 세션마다 하나씩 온다. 같은 프로젝트에서 켜고 끄는 요청은 CLI가 같은 파일에 저장하므로 대화가 달라도 차례로 보내고, 그 차례를 기다린 시간도 2초에 넣는다.
- 취소/중단: 기다리는 자리마다 멈춤 신호를 본다. 멈추면 질문을 보내지 않는다. CLI에 남은 켜는 요청은 다음 질문이 보고 CLI를 다시 띄운다.
- 종료/quit/crash: 돕는 CLI는 5초 뒤 스스로 닫는다. 앱이 끝나면 다른 CLI와 함께 끝난다(같은 SDK의 프로세스 관리).
- retry/timeout/partial failure
  - 상태를 읽지 못하면 앱에서 고른 것을 모두 막고 보낸다. 로그는 `engine.mcp.prepare.failed` 그대로다.
  - 돕는 CLI가 실패하면 `engine.mcp.saved-off.failed`를 남기고 이어 간다. 꺼짐이 남은 MCP는 다음 질문이 다시 켠다.
- cleanup/rollback: 앱이 새로 저장하는 것이 없다. 배포를 되돌려도 남는 것이 없다.
- **다중 저장소 쓰기**: 켜고 끈 것은 앱의 설정(정본)과 CLI의 프로젝트 상태 두 곳에 있다. 쓰는 차례는 앱의 설정 → CLI다.

| 실패한 때 | 남는 상태 | 다음 |
|---|---|---|
| 앱에 저장한 뒤 CLI에 켜기 전에 앱이 끝남 | 앱은 켬, CLI는 끔 | 다음 질문이 다시 켠다 |
| CLI를 다시 띄우기 전에 돕는 CLI가 실패함 | 〃 | 새 CLI에서 다시 켠다. 1초를 이미 썼으면 그다음 질문이 한다 |

## 14. 성능 / 상한 / 최적화

| 대상 | 상한 |
|---|---|
| 한 질문의 기다림 | 2초(그중 다시 연결 1초). `@`로 지정한 것은 CLI의 연결 제한(기본 30초)까지 |
| 기다릴 것이 없는 질문 | 상태를 한 번 읽는다. 13 ms(실제 CLI) |
| 상태를 보는 간격 | 50 ms. 기다리는 동안에만 본다 |
| 한꺼번에 뜨는 stdio MCP | 20. CLI가 뜰 때 한 번이다. 켠 것이 20개를 넘으면 앞의 것이 끝난 뒤 뜬다 |
| 돕는 CLI | 한 질문에 하나. 셋을 켜고 끝나는 데 0.2초, 길어도 5초에 닫는다 |
| 늦는 이름 | CLI가 본 MCP의 이름만큼. 설정이 바뀌면 비운다 |

## 15. 외부 구현 포트 / 문서 계약 (해당 시)

해당 없음. IPC와 화면은 바뀌지 않는다.

## 16. 기존 결정·규칙과의 관계

| 기존 결정/규칙 | 출처 | 본문에서 건드리는 문장 | 결과 |
|---|---|---|---|
| 대기 상한은 Claude 대상당 30초 | 0337 D-002 | D-701 | 바꾼다 — 합쳐 2초 |
| 연결되지 않았으면 그 도구를 막는다 | 0337 D-002 | D-702 | 아직 연결 중인 것은 막지 않는다. 실패한 것은 그대로 막는다 |
| MCP를 쓸 수 없어도 질문은 보낸다 | 0337 D-001 | AC1 · AC6 | 유지 |
| 연결 중이면 끝난 뒤 끈다 | 0333 plan 426줄 | D-707 | 바꾼다 — 그때 본 되살아남이 지금 CLI에는 없다. AT-02가 잠근다 |
| 켜고 끈 것은 도는 작업이 끝난 뒤의 질문부터 | 0333 D2 | AC8 | 유지. 세션이 질문을 잡아 두므로 어댑터는 도는 작업이 없는 때에 켜고 끈다 |
| 대화 ID와 이력을 지킨다 | 0333 D4 | AC5 | 유지 |
| 플러그인이나 엔진 설정이 바뀌면 CLI를 다시 띄운다 | 0333 · `adapter.ts:966` | D-704 | 유지 — 같은 길을 쓴다 |
| 요구하지 않은 새 글을 넣지 않는다 | 0367 D-007 · ADR-031 | §5 | 유지 |
| OpenCode의 MCP | 0372 D-303 · D-304 | §3 갱신 메모 | 다른 하네스라 그대로다. 바로 실패한 것은 다음 질문이 다시 연결한다는 규칙은 같다 |

## 17. 리스크 / 트레이드오프

| 리스크 | 완화/결정 |
|---|---|
| 새 CLI가 켜는 동안의 동작이나 시작 대기의 뜻을 바꾼다 | 앱에 든 CLI는 SDK와 함께 고정돼 있다. 올릴 때 AT-01 · AT-02가 알린다 |
| 2 ~ 30초 걸려 연결되는 정상 MCP는 첫 요청에 도구가 없다 | 같은 답변의 다음 요청부터 쓴다. 꼭 필요하면 `@`로 지정한다. 릴리스 노트에 적는다 |
| 도구를 한 번도 쓰지 않는 짧은 답변에서는 늦게 온 MCP를 쓰지 못한다 | 다음 질문은 쓴다. 기다리게 하는 것보다 낫다(D-005) |
| CLI를 다시 띄우면 다른 MCP의 상태가 새로 시작한다 | 도는 작업이 있으면 다시 띄우지 않는다. 플러그인이나 엔진 설정을 바꿀 때도 같다 |
| 돕는 CLI가 CLI의 상태 파일을 쓴다 | 앱이 파일을 직접 고치지 않으려고 고른 길이다. 파일의 형식을 몰라도 되고, 이름이 같은 꺼짐만 지운다 |

- 되돌리기 어려운 결정: 없음. 앱이 저장하는 것이 바뀌지 않는다.
- 신규 의존성: 없음.

## 18. 영향 받는 파일 / 문서

- 생산 8 — 새 파일 2(`mcp-input.ts` · `mcp-saved-off.ts`), 고친 파일 6(§11).
- UT 7 — 새 파일 2(`mcp-input.test.ts` · `mcp-saved-off.test.ts`), 고친 파일 5(`adapt` · `input-resources` · `adapter.native-plugins` · `adapter.acp-prompt` · `app/src/agent/app/extension-control`). 구현자가 다시 쓸 수 있다.
- 보호 사본 7(새) — 구현 턴이 원본에서 복사한다. 앞 handoff의 보호 사본 5개는 고치지 않는다.
- 배치 규칙 1 — `app/scripts/ui-thread-rules.mjs`.
- 문서 3(패치에 들어 있다) — `docs/arch/backend/adapters.md` · 새 ADR-033 · `docs/decisions/README.md`.
- workflow — `.github/workflows/claude-mcp-wait-reference.yml`은 참조 구현을 Windows에서 돌리는 것이다. 구현 턴이 지운다.
- 0337 plan의 D-002 행에 대체 포인터를 남겼다. 0337의 본문과 시험 원본은 고치지 않았다.

## 19. 게이트와 시간 분배

### 시간 분배 (이 PC에서 측정)

| 작업 | pair 시험(실행 시간) | 핵심 자리 × 항 변이 수 × oracle 시간 · 등록 변이 | 합 | 예산 |
|---|---|---|---|---|
| T1 — MCP를 맞추고 기다리는 규칙 | VP-05 1.0 s | C1: 2 = 1.3 s · C2: 9 = 5.9 s · C3: 5 = 3.3 s · C4: 6 = 3.9 s · C5: 8 = 5.3 s · C6: 16 = 12.1 s · C7: 8 = 5.3 s · C8: 7 = 4.4 s · C9: 2 = 1.3 s · C10: 2 = 1.2 s · C11: 2 = 1.1 s · C12: 6 = 3.8 s · M1 · M2 · M3 · M4 3.7 s | 54 s | 150 s |
| T2 — CLI에 넘기는 옵션 · 다시 띄우기 · 배선 · 어댑터 회귀 | VP-06 29.5 s · VP-04 2.3 s · VP-03 1.3 s | C13: 3 = 1.7 s · C14: 2 = 1.1 s · C15: 6 = 3.4 s · C18: 1 = 1.1 s · C19: 3 = 3.1 s · C20: 4 = 4.4 s · C21: 2 = 2.4 s · C22: 2 = 3.0 s · C24: 5 = 5.7 s · C25: 1 = 1.2 s · M5 · M6 · M7 · M8 · M9 7.6 s | 75 s | 200 s |
| T3 — 실제 CLI 시험과 회귀 | VP-01 12.4 s · VP-02 14.4 s · VP-07 7.3 s | — | 34 s | 150 s |
| 전체 | 〃 | 변이 111 = 87 s · 변이 없는 oracle 7 = 8 s | **164 s** | **600 s** |

- 측정 방법: 참조 구현을 붙인 트리에서 전체 게이트를 돌렸다 — PASS, 보호 12/12 · pair 7/7 · red 111 · green 0 · SKIP 0. 경과 169초다.
- GitHub Windows 러너: 같은 게이트를 돌렸다 — PASS, 288초. 보호 12/12 · pair 7/7 · red 111 · green 0 · SKIP 0([실행 52862507287](https://github.com/muzaby/orca-skin/actions/runs/52862507287)). 같은 실행에서 실제 CLI 시험 44건과 에이전트 쪽 시험 3,961건도 통과했다.
- `26bacca0` 위에서 다시 돌렸다(2026-12-31) — PASS, 166초. 보호 12/12 · pair 7/7 · red 111 · green 0 · SKIP 0. GitHub Windows 러너도 PASS, 273초([실행 52956563217](https://github.com/muzaby/orca-skin/actions/runs/52956563217)).
- 사용자 PC: 앞 handoff들의 게이트는 이 PC의 1.04~2.1배였다(0371 §19). 2.1배여도 약 355초로 예산 안이다.
- 작업별 예산: 작업 하나만 따로 돌린 시간(T1 68초 · T2 80초 · T3 39초)의 2.1배보다 넉넉히 잡았다.
- 실행 조건: root로 도는 컨테이너에서는 `unshare -U node …gate.mjs 0376 …`으로 돌린다. `claude-input.cli.integration.test.ts`(0333)가 권한 모드를 정해 CLI를 띄우고, 그때 앱이 함께 넘기는 값을 CLI가 root에서 거절한다. Windows와 보통 계정에서는 그대로 돈다.
- 줄인 방법: 핵심 자리의 oracle은 가짜 CLI와 가짜 시계로 돌아 하나에 0.6 ~ 1.2초다. 실제 CLI 시험은 pair 셋에만 있다.
- 넘치면: VP-07에서 `claude-acp-port`(0347)를 CI로 옮긴다. 시험이나 핵심 자리를 없애지 않는다.
- 결과 파일은 설계 커밋에 넣지 않는다 — 구현 게이트가 정본이다.

### gate.json

[`gate.json`](gate.json)이 정본이다 — `base` `26bacca0` · 보호 12(새 7 + 0333 1 + 0342 1 + 0347 1 + 0356 1 + 0357 1) · pair 7 · 핵심 자리 25 · 등록 변이 9 · 동치 0 · 작업 3.

- 현재 코드에는 `mcp-input.ts`가 없어 `--dry-run`이 핵심 자리의 파일을 찾지 못한다. 참조 구현을 붙인 트리에서 읽었다 — pair 7 · 핵심 자리 25 · 변이 111.
- 작업마다 `--task T1`처럼 따로 돌릴 수 있다. T1 → T3의 순서면 앞의 작업이 뒤의 작업을 기다리지 않는다.

### 그 밖의 gate

- 적용할 하위 가이드: `app/AGENTS.md §better-sqlite3 ABI · 제약 환경 게이트 가이드`. 게이트는 `node node_modules/vitest/vitest.mjs run`과 `node scripts/check-ui-thread.mjs`만 쓴다.
- 구현 마지막에 한 번: `node node_modules/vitest/vitest.mjs run src/agent src/node/adapters scripts/e2e/claude-`(약 2분).
- 전체 게이트 PASS + `npm run lint && npm run typecheck` + `node scripts/check-test-budgets.mjs` · `node scripts/check-doc-inventory.mjs --check`.
- 사람 실기: 없음. 답하지 않는 MCP는 시험이 실제 CLI로 만든다.

## READY self-review

- [x] Decision Ledger가 닿는 앞 결정(번호 그대로)과 이번 결정 D-701 ~ D-709를 담았고, 조건절을 다르게 풀지 않았다.
- [x] Part I만 읽어도 완료 상태가 이해되고, 각 핵심 동작이 AC와 Technical Design에 연결된다.
- [x] AS-IS와 TO-BE가 같은 축으로 있고, Delta의 각 변경이 파일과 V에 추적된다.
- [x] 수치 · 전칭 표현 · 외부 규약 · 문서 앵커 · 기존 시험 인용을 실측했다. 재지 않은 것은 §6과 §10 선언 경계에 적었다.
- [x] AC 10건이 실행 가능한 동작 기준 · 시험 · 도달 경로를 가진다.
- [x] Baseline V의 노드 9개에 같은 레벨 pair가 있고, 앞 handoff의 규칙은 `REGRESSION` pair 둘이 맡는다. INHERITED 노드는 없다.
- [x] **보호 시험 원본 7개가 `tests/`에 있고 현재 코드에서 실패한다**(설계 커밋에 사본 없음). 새 시험 33건 가운데 24건이 실패한다. 통과한 9건은 지금도 지키는 것이다(§7).
- [x] §10 census 다섯이 미분류 0이고, 핵심 자리 25곳에 원문 인용과 좁은 oracle이 있고, 규칙 칸의 분기마다 UT 입력이 있다.
- [x] **시간 분배 합 164초 ≤ 600초**이고 `gate.mjs 0376 --dry-run`이 참조 구현을 붙인 트리에서 형식 오류 없이 읽는다.
- [x] 선언 경계는 잰 것과 재지 않은 것을 갈라 적었다. 모르는 상태는 막는다.
- [x] 공통 계약의 변경은 적지 않아도 되는 칸 하나(`choiceRevision`)다. 되돌리기 어려운 결정은 없다.
- [x] INDEX `## 새 handoff 후보`에 겹치는 행이 없다. 사람 실기로 미룬 순수 로직이 없다.
- [x] 게이트 명령이 `app/AGENTS.md`의 제약 환경 가이드와 충돌하지 않는다.
- [x] `ACTIVE 결정 ↔ AC` 대조 결과를 §3 갱신 메모에 적었고, 산출물 문장 규칙을 지켰다.

---

> **[구현자 기입]** 이하는 구현 턴에서 채운다. 절차 정본은 [`handoff-impl/SKILL.md`](../../../.agents/skills/handoff-impl/SKILL.md).

## [구현자 기입] 구현 보고 (r1)

| 필드 | 내용 |
|---|---|
| 구현 보고 | |
| 게이트 결과 | |
| 설계 대비 차이 | |
| Product/UX 파생 검토 | |
| 발견 | |

- 테스트 파일 규칙:
- CI:
- 대상 커밋: `(r1 구현 — 좌표는 INDEX)`

---

## [검증자 기입] 파생 이슈

| # | 이슈 | 출처 | 처리 | 상태 |
|---|---|---|---|---|
