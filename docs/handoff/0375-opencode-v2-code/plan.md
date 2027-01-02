# Plan — 0375-opencode-v2-code

> 절차 정본은 [`handoff-plan/SKILL.md`](../../../.agents/skills/handoff-plan/SKILL.md), 협업/상태 머신은 [`docs/handoff/AGENTS.md`](../AGENTS.md).
> **문서 순서가 계약이다: Part I Product & UX Contract → Part II Technical Design.**

## 메타

| 항목 | 값 |
|---|---|
| slug | `0375-opencode-v2-code` |
| 작성자 | Claude Code |
| 일자 | 2026-12-30 |
| 매핑 | [0369](../0369-opencode-v2-replacement/plan.md) §11의 '코드 실행'. 앞은 [0370 서버](../0370-opencode-v2-server/plan.md) · [0371 채널과 권한](../0371-opencode-v2-channel/plan.md) · [0372 목록과 MCP](../0372-opencode-v2-catalog/plan.md) · [0373 이력과 저장소](../0373-opencode-v2-history/plan.md) · [0374 화면](../0374-opencode-v2-screen/plan.md), 이것을 기다리는 것은 '전환'이다 |
| 상태 | READY — **0374가 PASS한 뒤에 구현을 시작한다** |
| V mode | `Baseline V` |
| 기준 V | `none` — 앞의 다섯이 모두 PASS하기 전에 쓴 plan이라 상속하지 않는다. 그 보호 시험을 `REGRESSION` pair로 다시 돌린다 |
| 이번 V revision | `V1` |
| 유효 V | `V1` |
| gate | [`gate.json`](gate.json) · 보호 시험 [`tests/`](tests/) 6파일 + 앞 handoff의 40파일 · 시간 예산 600초(사용자 PC) |
| 구현 주체 | **Claude** — 의존성 교체(비기능). 사용자가 바꿀 수 있다 |

# Part I — Product & UX Contract

## 1. Context / 목표

- 해결하려는 문제: npm이 지금 주는 OpenCode(2.7.0)에는 웹 페이지를 읽는 도구(`webfetch`)가 없다. 모델이 쓴 JavaScript를 서버 안에서 돌리는 `execute`가 대신하는데, 앱은 이것을 막아 두었다.
- 그대로 두면 생기는 일: OpenCode를 새로 설치한 사용자의 대화는 웹 페이지를 읽지 못한다. 막은 것만 풀어도 되지 않는다. 서버가 모델에 쓰지 말라고 적고, 켠 MCP의 도구가 모델의 목록에서 사라지고, 자동 수락 상태에서는 코드가 부른 셸 명령이 화면에 카드 없이 실행된다.
- 완료 후 달라지는 것: OpenCode 2.7.0에서도 모델이 웹 페이지를 읽는다. 코드가 부르는 웹 요청과 MCP는 지금처럼 하나씩 승인받고, 무엇을 불렀는지 카드에 보인다. 셸과 파일 편집은 지금처럼 모델이 바로 부른다. **앱은 '전환' handoff까지 1.x로 돈다.**
- 성공을 사용자 관점에서 한 문장으로: OpenCode를 최신 버전으로 올려도 웹 페이지 읽기가 되고, 코드가 내가 모르는 일을 하지 않는다.

## 2. 사용자 의도 / 요구 출처

| 구분 | 내용 | 출처 |
|---|---|---|
| 명시 요구 | "둘 다 권장대로 진행하고" — '전환' 앞에 이 handoff를 두어 `execute`를 지원한다 | 0369 사용자 턴 9(D-014) |
| 명시 요구 | "369 draft를 ready 전환할 것" — 0369에서 비어 있던 하위 plan을 모두 만든다 | 사용자 턴(2026-12-30) |
| 명시 요구 | 2.x에 새로 생긴 도구는 끈다 | 첨부 설계의 요구 19(0369 D-006) |
| 추론 의도 | 목적은 웹 페이지 읽기를 되살리는 것이다. 코드로 셸이나 파일을 다루는 새 기능을 여는 것이 아니다 — 추론 | D-014의 이유 |

## 3. Decision Ledger

D-001 ~ D-015는 0369 §3, D-101 ~ D-105는 0370 §3, D-201 ~ D-212는 0371 §3, D-301 ~ D-311은 0372 §3, D-401 ~ D-408은 0373 §3, D-501 ~ D-507은 0374 §3의 번호 그대로다. 이 handoff에 닿는 것만 옮겼다. D-601부터가 여기서 정한 것이다.

| ID | 결정 | 이유/조건 | 출처 | 상태 | 대체 관계 |
|---|---|---|---|---|---|
| D-006 | 2.x에 새로 생긴 도구는 끈다. 할 일 패널은 유지한다 | 요구 19 · 20 | 0369 D-006 | ACTIVE | `execute` 하나는 D-014가 바꾼다 |
| D-011 | Windows 확인은 GitHub Actions의 Windows 러너로 한다 | 배포 타깃이 Windows다 | 0369 D-011 | ACTIVE | — |
| D-012 | 지원하는 가장 낮은 버전은 2.4.6이다 | 실제 CLI 시험을 2.4.6과 고정 버전에서 모두 돌린다 | 0369 D-012 | ACTIVE | — |
| D-013 | 모든 대화에 공통인 지시문은 서버에 넘기는 설정(`instructions`)에 둔다 | 대화에 넣으면 앱이 비정상 종료했을 때 대화에 남는다 | 0369 D-013 | ACTIVE | — |
| D-014 | '전환' 앞에서 `execute`를 지원해 2.7.0에서 없어진 `webfetch`를 대신한다 | CLI를 새로 설치한 사람도 웹 페이지를 읽어야 한다 | 0369 D-014 | ACTIVE | — |
| D-101 | 2.x의 어댑터를 앱에 연결하지 않는다 | '전환'이 한 번에 바꾼다 | 0370 D-101 | ACTIVE | — |
| D-209 | 켜는 내장 도구는 이름 13개로 고정하고 코드 실행(`execute`)은 금지한다 | 요구 19. 서버에 새로 생기는 도구는 저절로 꺼진다 | 0371 D-209 | ACTIVE | 뒤의 절반은 D-601이 바꾼다 |
| 0293 D-013 | 권한 자동 수락은 기본으로 켜져 있다 | — | 0293 | ACTIVE | — |
| D-601 | `execute`는 `webfetch`가 없는 CLI(2.7.0 이상)에서만 켠다. 옛 버전은 지금처럼 막는다. 사용자가 적은 금지는 지킨다 | 옛 버전에는 웹 페이지를 읽는 도구가 따로 있다. 켤 까닭이 없으면 끈다(D-006) | 실측 | ACTIVE | D-209의 뒤 절반 |
| D-602 | 고정 버전을 2.6.7에서 2.7.0으로 올린다 | `webfetch`가 없는 버전으로 시험해야 한다. 2.6.7 다음에 나온 버전이 2.7.0이다 | npm 배포 기록 | ACTIVE | 0370 §11의 버전 숫자 |
| D-603 | 코드 안에서는 웹 요청과, 앱이 등록한 MCP의 도구만 허용한다. 나머지는 자동 수락이어도 까닭을 붙여 거절한다. 서버 자신의 API는 누가 불러도 거절한다 | 코드가 부른 셸과 편집은 화면에 카드로 나오지 않는다. 서버의 API를 열면 코드가 다른 대화에 글을 보내거나 그 대화를 지울 수 있다 | 설계 · 실측 | ACTIVE | — |
| D-604 | 코드가 낸 요청을 거부하면 답 대신 그 세션을 멈춘다 | 거부한다고 답하면 코드가 이어서 돈다. 지금은 거부하면 답변이 멈춘다 | 실측 | ACTIVE | — |
| D-605 | 코드가 낸 승인 요청의 카드에는 그 코드를 함께 보인다 | 서버는 주소와 메서드만 알려 준다. 보내는 내용과 `fetch`의 옵션은 코드에만 있다 | 실측 | ACTIVE | — |
| D-606 | 앱이 등록하는 MCP에는 `codemode: false`를 적는다. 사용자가 적은 값은 그대로 둔다 | 적지 않으면 켠 MCP의 도구가 모델의 목록에서 사라진다 | 실측 | ACTIVE | 0372 §9의 "적지 않고 등록한다" |
| D-607 | 셸과 편집을 코드 안으로 옮기는 실험 기능(`full_codemode`)은 앱의 서버에서 끈다 | 켜지면 셸 · 편집의 카드와 승인이 지금과 달라진다 | 실측 | ACTIVE | — |
| D-608 | 웹 페이지를 읽는 방법을 공통 지시문(D-013)에 영어로 적는다. `execute`를 켠 서버에만 넣는다 | 쓸 MCP가 없으면 서버가 모델에 `execute`를 부르지 말라고 적는다. 그것을 끄는 설정은 없고, 앱의 글은 그 뒤에 놓인다 | 실측 | ACTIVE | — |
| D-609 | 코드 실행의 카드는 부른 것 · 코드 · 결과를 보인다. 코드가 던진 오류는 실패로 보인다. 코드가 읽은 웹 페이지는 "소스"에 든다 | 서버는 코드 안의 호출을 따로 보내지 않고, 코드의 오류도 성공으로 보낸다 | 실측 | ACTIVE | — |
| D-610 | 코드 실행의 요청도 자동 수락을 따른다 | 웹 요청과 MCP는 지금도 자동 수락의 대상이다. 갱신 메모에 적었다 | 0293 D-013을 유지 | ACTIVE | — |

### 갱신 메모

- 추가: D-601 ~ D-610. SUPERSEDED는 없다. 0371 D-209는 뒤의 절반만 D-601이 바꾼다.
- 0369 §3이 미룬 물음 하나("코드 실행의 요청을 자동 수락에서 뺄지")는 **지금 결정(자동 수락 유지)을 지켰다.** 첨부 설계는 빼자고 했다. 셸과 파일 편집을 코드에서 아예 쓰지 못하게 했으므로(D-603), 저절로 허용되는 것은 지금도 저절로 허용되는 웹 요청과 MCP뿐이다.
- 빼려면 0293 D-013을 바꾸는 사용자 결정과 ΔV가 필요하다. 고칠 곳은 `v2/approval.ts`의 자동 수락 한 줄이다.
- `ACTIVE 결정 ↔ AC` 대조: D-006·D-014·D-601 ↔ AC1 · D-011 ↔ §19 · D-012·D-602 ↔ 실제 CLI 시험 전부 · D-013·D-608 ↔ AC1 · D-101 ↔ AC10 · D-209 ↔ AC9 · 0293 D-013·D-610 ↔ AC5 · D-603 ↔ AC3·AC4·AC5 · D-604 ↔ AC6 · D-605 ↔ AC2 · D-606 ↔ AC8 · D-607 ↔ AC5 · D-609 ↔ AC7. **충돌 0**.

## 4. 요구 비판적 검토

| 질문 | 판단 | 근거 |
|---|---|---|
| 증상이 아니라 원인을 겨냥하는가 | 예 | 원인은 서버가 도구를 없앤 것이다. 서버가 그 자리에 둔 길을 쓴다 |
| 이미 되는 기능인가 | 일부 | 코드 안의 호출도 하나씩 승인 요청이 온다. 켜기만 하면 안 되는 것이 일곱이다(§8 표 A) |
| 더 작은 해법이 있는가 | 고르지 않았다 | ① 2.6.7을 쓰라고 안내하기 — npm이 기본으로 주는 것은 2.7.0이고, 0369 D-014가 이미 고르지 않은 안이다.<br>② 웹 페이지를 읽는 도구를 앱이 MCP로 넣기 — 승인 · 금지할 주소 · 카드 · "소스"를 따로 만들어야 한다 |
| 요구/첨부 자료가 코드와 맞는가 | 세 곳이 다르다(§8 표 C) | 실측 |
| 기존 결정·규칙과 충돌하는가 | 0371 D-209의 절반을 바꾼다 | 0369 D-014가 이미 정한 방향이다 |

- 사용자에게 올릴 결정: 없다. 자동 수락에서 뺄지는 위 갱신 메모대로 지금 결정을 유지했다.
- 측정으로 닫은 사실: 코드 안에서 되는 것과 묻는 것 · 묻지 않고 막히는 것 · 거부와 멈춤 뒤의 접속 · 모델이 받는 도구와 지시문(§8 표 B).

## 5. 동작 / 사용자 흐름

```text
"이 페이지를 읽어 줘"
      ▼
모델 ── execute(코드) ── 코드가 fetch(주소)를 부름
                              ▼
                    승인 카드 "WebFetch"
                    주소 · 메서드 · 코드 전체
          ┌───────────────┼────────────────┐
        허용             거부          금지한 주소
          ▼                ▼                ▼
      페이지를 읽음    답변이 끝남     묻지 않고 거절
          ▼           접속 0번         코드는 이어서 돈다
   카드 "코드 실행"
   ✓ fetch GET 주소 · 코드 · 결과          오른쪽 패널의 "소스"에 그 페이지
```

### 상태와 전이

**웹 페이지 읽기와 승인은 지금(1.x)과 같게 느껴지는 것이 기준이다.**

| 시작 상태 | 일어난 일 | 시스템 동작 | 보이는 결과 |
|---|---|---|---|
| OpenCode 2.7.0 | 웹 페이지를 읽어 달라고 함 | 모델이 코드로 읽는다 | 승인 카드 "WebFetch" → 카드 "코드 실행" |
| OpenCode 2.4.6 ~ 2.6.7 | 〃 | 지금처럼 `webfetch`로 읽는다 | 승인 카드 "WebFetch" → 카드 "웹" |
| 코드가 도는 중 | 웹 요청이나 MCP를 부름 | 하나씩 묻는다. 여럿을 함께 부르면 여럿을 묻는다 | 승인 카드에 보낼 곳과 코드가 보인다 |
| 〃 | 금지한 주소나 MCP를 부름 | 묻지 않고 거절한다 | 카드의 그 줄에 ✗. 코드는 이어서 돈다 |
| 〃 | 셸 · 파일 · 하위 작업 · 서버의 API를 부름 | 자동 수락이어도 거절하고, 모델에 바로 부르라고 알린다 | 〃 |
| 〃 | 승인을 거부함 | 그 답변을 멈춘다. 하위 작업의 것이면 그 작업만 멈춘다 | 바로 부른 도구를 거부했을 때와 같다. 기다리던 질문은 이어서 답한다 |
| 〃 | 멈춤을 누름 | 코드도 멈춘다. 끝없이 도는 코드도 같다 | "중단됨". 떠 있던 승인 카드는 닫힌다 |
| 〃 | 코드가 오류를 던짐 | 모델에 오류의 글이 간다 | 카드가 "실패"로 보인다 |
| 코드가 끝남 | 결과가 옴 | — | 카드를 펼치면 부른 것 · 코드 · 결과가 보인다 |
| 저장된 대화 | 다시 엶 | 서버의 이력에도 부른 것이 남아 있다 | 같은 카드 |

### 파생 UX / 엣지케이스

- 접힌 카드의 제목은 "코드 실행"이고 옆에 부른 것이 셋까지 보인다. 부른 것이 많으면 목록이 스크롤된다.
- 도는 동안에는 코드만 보인다. 무엇을 불렀는지는 끝나야 보인다. 묻는 카드가 그사이의 것을 알려 준다.
- 승인 카드의 도구 이름은 "WebFetch"나 MCP 도구의 이름이다. "이 세션 동안 허용"도 그 이름으로 기억한다.
- 코드 안에서 모델이 질문을 하면 지금처럼 질문 카드가 뜬다.
- 사용자가 `codemode: true`를 적은 MCP는 코드에서만 불린다. 승인과 금지는 같다.

## 6. 범위 / 비범위

- **범위**: OpenCode 2.7.0 이상에서 웹 페이지 읽기 · 코드가 낸 승인 요청 · 코드 실행의 카드와 "소스" · 고정 버전 올리기.
- **비범위**: 앱에 연결하기('전환') · 코드로 셸이나 파일을 다루기 · 실험 기능 `full_codemode` · 2.7.0의 다른 새 도구 · 자동 수락의 규칙 바꾸기.

| 미룬 항목 | 맡는 곳 | 이 handoff가 남긴 자리 |
|---|---|---|
| 실제 모델이 지시문대로 웹 페이지를 읽는지 | 전환의 Windows 실기 | 모의 모델은 지시문의 보기를 그대로 부른다. 실제 모델이 따르는지는 재지 않았다 |
| 다음 고정 버전 | 고정 버전을 올리는 사람 | `opencode-code-runtime.golden.json`에 그 버전의 줄이 없으면 AT-02가 실패한다 |

**릴리스 노트에 적을 것**('전환'이 0369 §6의 표에 더한다)

| 바뀌는 것 | 적을 말 |
|---|---|
| 웹 페이지 읽기 | OpenCode 2.7.0부터는 모델이 짧은 코드로 웹 페이지를 읽는다. 주소마다 승인을 묻는 것은 같다 |
| 웹 요청의 금지 | `webfetch`에 적은 금지는 코드에도 적용된다. 1.x 형식으로 적은 것도 같다. 주소를 골라 막는 것은 카드에 보이는 주소만 본다 — 모두 막으려면 `webfetch`를 통째로 금지한다 |

## 7. Requirements / Acceptance — `R ↔ AT`

실제 CLI 시험은 2.4.6과 고정 버전(2.7.0)에서 한 벌씩 돈다. 모델은 시험이 띄운 이 PC의 모의 서버이고, 웹 사이트도 시험이 띄운다. 2.4.6에서는 프로젝트 설정으로 코드 실행을 켜서 같은 것을 본다.

| R | AT / AC | 동작 기준 (Given / When / Then) | 보호 시험 원본 → 사본 | 프로덕션 도달 경로 |
|---|---|---|---|---|
| R-01 | AC1 | OpenCode 2.7.0에서는 쓸 MCP가 없어도 모델이 웹 페이지를 읽는다. 승인은 "WebFetch"로 한 번 묻는다. 2.4.6은 지금처럼 `webfetch`로 읽고 `execute`는 모델에 보이지 않는다 | AT-01 · UT | `hasOpenCodeWebfetch` → `openCodeServerProfile` → 서버의 도구 목록과 지시문 |
| R-01 | AC2 | 코드가 부른 웹 요청과 MCP는 하나씩 묻는다. 승인 카드에 보낼 곳과 코드가 함께 보인다 | AT-02 · UT | `permission.asked` → `codeOf` → `ask` → `ToolApproval` |
| R-01 | AC3 | 금지한 주소와, 금지하거나 끄거나 이번 질문에서 뺀 MCP는 묻지 않고 거절한다. 코드는 이어서 돈다 | AT-02 · UT | 서버의 규칙 · `excluded` → `permission.reply` |
| R-02 | AC4 | 웹 요청을 금지하면 코드에서 밖으로 나가는 길이 없다 — 주소 아홉 가지(HTTP의 GET · POST · 프록시, `data:` · `blob:` · `s3:`, 파일 둘, 서버의 API)와 가둔 곳을 벗어나는 방법 여덟 가지. 코드가 쓸 수 있는 이름과 서버의 설명이 확인해 둔 것과 같다 | AT-02 | 서버의 규칙 · `opencode-code-runtime.golden.json` |
| R-02 | AC5 | 자동 수락이어도, 프로젝트가 `execute`를 허용했어도 코드로는 셸 · 파일 · 하위 작업 · 서버의 API를 쓰지 못한다. 실험 기능을 켜 두어도 셸과 편집은 모델이 바로 부른다. 이벤트가 끊긴 사이에 온 요청도 같다 | AT-02 · IT-01 · UT | `codeOf` · `mcpTool` → `NOT_IN_CODE` · `OPENCODE_FLAGS` |
| SD-01 | AC6 | 하나를 거부하면 답변이 끝나고, 답변을 멈추면 코드도 멈춘다. 그 뒤의 접속은 0건이다. 하위 작업의 것을 거부하면 그 작업만 멈춘다. 끝없이 도는 코드도 멈추고 그동안 다른 대화는 답한다 | ST-01 · IT-01 · UT | `session.interrupt` → 실행의 끝 → 기다리던 질문 |
| R-03 | AC7 | 코드가 부른 것 · 코드 · 결과가 도구 카드에 보이고, 읽은 페이지가 "소스"에 보인다. 코드가 던진 오류는 실패로 보인다. 거부하거나 멈춘 코드도 부른 것과 함께 남는다. **답변 중 · 저장한 뒤 · 다시 연 뒤가 같다** | AT-03 · UT | `metadata.toolCalls` → `codeToolCalls` → `describeTool` · `projection.ts` |
| R-04 | AC8 | 켠 MCP는 모델의 도구 목록에 그대로 보인다. 표시 · 제외 · `@` 지정은 '목록과 MCP'의 조건대로다 | 0372의 AT · UT | `v2/mcp.ts` → `mcp.add` |
| R-04 | AC9 | 고정 버전을 2.7.0으로 올려도 앞 handoff의 조건이 그대로다. 모델에 보이는 내장 도구는 켠 목록과 같다 — 2.7.0이면 `webfetch` 자리에 `execute` | 0371 · 0374의 AT · 앞 handoff의 계약 시험 | `package.json` → `opencode-cli.mjs` → 시험의 CLI |
| AR-01 | AC10 | 2.x의 어댑터는 여전히 앱에 닿지 않는다. 새 시험은 배치 규칙에 등록된다 | 0370의 IT · 규칙 검사 | `ui-thread-rules.mjs` |

| 이름 | 보호 시험 원본(`tests/`) | 사본(`app/`) |
|---|---|---|
| AT-01 · AT-02 | `opencode-v2-code.cli.integration.test.ts`(첫 시험 / 나머지) | `scripts/e2e/` |
| AT-03 | `opencode-v2-code-screen.cli.integration.test.ts` | `scripts/e2e/` |
| ST-01 | `opencode-v2-code-stop.cli.integration.test.ts` | `scripts/e2e/` |
| IT-01 | `code.contract.test.ts` | `src/agent/adapters/opencode/v2/` |
| fixture | `opencode-v2-code.testfixture.ts` · `opencode-code-runtime.golden.json` | `scripts/e2e/` |
| 회귀 | 0374의 9파일 · 0373의 6파일 · 0372의 9파일(ΔV1의 셋 포함) · 0371의 7파일 · 0370의 5파일 · 0359의 `session-events-storage.testfixture.ts` · 0340의 `execution-layout.test.mjs`(`gate.json`에 있다) | 그대로 |

0369 §7의 조건 여섯은 1 → AC1, 2 → AC2 · AC3, 3 → AC4 · AC5, 4 → AC8, 5 → AC6, 6 → AC7이다.

### AC 검증 주의사항

- AC1의 모의 모델은 자기가 받은 지시문에서 보기를 꺼내 주소만 바꿔 부른다. 지시문이 빠지거나 서버의 "부르지 말라"보다 앞에 있으면 실패한다.
- AC4의 열일곱은 `webfetch`를 통째로 금지하고 부른다. 접속 0번 · 물음 0번 · 결과 0건을 함께 본다.
- AC4의 확인해 둔 목록은 두 CLI에서 잰 것이다. 이름 88개를 코드 안에서 하나씩 불러 있는 것만 적었고, `tools`에 달린 이름공간도 함께 적었다. 구현자가 다시 만들지 않는다.
- AC5의 끊긴 사이는 실제 CLI로 순서를 맞출 수 없어 0371의 가짜 서버로 본다.
- AC7의 거부 · 멈춤은 세 자리의 카드가 같은지까지 본다.
- 0375 없이 앞 handoff만 붙인 트리에서 새 시험 34건 가운데 21건이 실패한다. 통과한 13건은 CLI가 이미 지키는 것이다 — 금지 · 멈춤 · 바로 부른 도구의 거부.

## 7-A. V / Trace Matrix

- 기준 V: 없음. 0370 ~ 0374와 같은 트리에 놓이지만 모두 PASS하기 전에 쓴 plan이라 상속하지 않는다. 그 보호 시험은 `VP-04` · `VP-07` · `VP-08`이 그대로 다시 돌린다.
- 모든 노드가 `NEW`이거나 앞의 것을 바꾸는 `CHANGED`다. `INHERITED`는 없다.
- `NOT_REQUIRED`는 없다. `gate.json`의 pair와 아래 표가 같다.

### Node registry

| Node | 레벨 | 계약 / 본문 절 | provenance | 기준선 출처 / 대체 node |
|---|---|---|---|---|
| R-01 | R | AC1 ~ AC3 — 웹 페이지를 읽고, 하나씩 묻고, 금지를 지킨다 / §5 · §7 | NEW | — |
| R-02 | R | AC4 · AC5 — 묻지 않고 되는 일이 없다 / §5 · §7 | NEW | — |
| R-03 | R | AC7 — 무엇을 불렀는지 보인다 / §5 · §7 | NEW | — |
| R-04 | R | AC8 · AC9 — 켠 MCP와 켜는 도구 / §7 | CHANGED | 0371 · 0372의 같은 조건 |
| SD-01 | SD | AC6 — 거부와 멈춤 뒤 / §9 · §13 | NEW | — |
| AR-01 | AR | AC10 — 배치 등록 / §11 | CHANGED | 0374 AR-01 |
| AR-02 | AR | 승인 요청 → 도구 호출 → 답이나 멈춤의 배선. 이벤트가 끊긴 사이도 같다 / §9 | NEW | — |
| MD-01 | MD | 언제 켜고 무엇을 알리는가 / §10 | CHANGED | 0371의 서버 프로필 · 0372의 MCP 등록 |
| MD-02 | MD | 코드가 낸 요청 가르기 / §10 | CHANGED | 0371의 승인 |
| MD-03 | MD | 승인 카드 · 도구 카드 · 소스 / §10 | CHANGED | 0374의 카드 |

### Pair registry

| Pair | left ↔ right | requiredness | production path `start → edges → end` | 시험 (보호 원본 / UT) | 핵심 자리(§10) | 작업 |
|---|---|---|---|---|---|---|
| VP-01 | R-01 ~ R-03 ↔ AT-01 ~ AT-03 | REQUIRED | 실제 CLI → 도구 목록 · 지시문 → 코드의 웹 요청 → 승인 → 앱의 저장소 → 카드 · 소스 | 보호 AT 둘 | C1 ~ C20 | T3 |
| VP-02 | SD-01 ↔ ST-01 | REQUIRED | 코드의 웹 요청 → 거부 · 멈춤 → 실행의 끝 → 다음 질문 | 보호 ST-01 | C6 · C9 | T3 |
| VP-03 | AR-02 ↔ IT-01 | REQUIRED | 가짜 서버의 요청 → 도구 호출 찾기 → 답 · `session.interrupt` | 보호 IT-01 | C4 · C7 ~ C10 | T1 |
| VP-04 | AR-01 ↔ IT | REQUIRED | `ui-thread-rules.mjs` → 배치 검사 | 0370 · 0373의 경계 시험 · 0340의 `execution-layout` · `harness-boundary` | — | T3 |
| VP-05 | MD-01 · MD-02 ↔ UT | REQUIRED | CLI의 버전 → 서버 프로필 · MCP 등록 / 요청 → 승인 | UT 여섯 | C1 ~ C10 | T1 |
| VP-06 | MD-03 ↔ UT | REQUIRED | 도구의 결과 → `describeTool` · 소스 / 요청 → 승인 카드 | UT — OpenCode 화면 폴더 · `shared/history-panels` · 승인 카드 | C11 ~ C20 | T2 |
| VP-07 | R-04 ↔ 0371 · 0372 · 0374의 AT | REGRESSION | 실제 CLI → 도구 목록 · MCP · 승인 · 화면 | 앞의 보호 AT 넷 | C3 | T3 |
| VP-08 | 0370 ~ 0374 · 0378의 SD · AR ↔ ST · IT | REGRESSION | 앞 plan들의 §9의 경로 | 앞의 보호 21(0372 ΔV1의 ST 셋 포함) | — | T2 |

# Part II — Technical Design

> 좌표는 0370 · 0371 · 0378과 0372의 r1을 구현한 트리에 0372의 정정(ΔV1) · 0373 · 0374와 이 handoff의 참조 구현([`prototype.patch`](prototype.patch))을 차례로 붙인 트리의 줄이다. `v2/`는 `app/src/agent/adapters/opencode/` 아래, `opencode/`는 `app/src/renderer/src/features/chat/harnesses/opencode/`다.

## 8. Research — 현재 코드와 계약

### 표 A — 앞 handoff의 어댑터와, `execute`를 켜기만 했을 때

| 주제 | 앞 handoff의 어댑터 | 켜기만 하면 2.7.0에서 | 할 일 |
|---|---|---|---|
| 웹 페이지 읽기 | `webfetch`를 켜고 `execute`는 금지한다(0371 D-209) | `execute`의 `fetch`로 읽을 수 있다 | 켠다(D-601) |
| 모델이 받는 안내 | 없다 | 쓸 MCP가 없으면 서버가 `execute`를 부르지 말라고 적는다 | 읽는 방법을 앱이 적는다(D-608) |
| 켠 MCP의 도구 | 모델이 바로 부른다 | 도구 목록에서 없어지고 코드로만 불린다 | `codemode: false`(D-606) |
| 코드가 부르는 도구 | 코드가 없다 | 셸 · 편집 · 하위 작업까지 부른다. 자동 수락이면 화면에 카드 없이 실행된다 | 웹 요청과 MCP만 허용한다(D-603) |
| 거부 | 답변이 멈춘다 | 그 호출만 실패하고 코드는 이어서 돈다 | 세션을 멈춘다(D-604) |
| 승인 카드 | 요청에 든 값을 보인다 | 주소와 메서드뿐이다 | 코드를 함께 보인다(D-605) |
| 도구 카드 · "소스" | 이름표에 없는 도구라 일반 카드 | 부른 것이 부가 정보에만 있고, 코드의 오류도 성공으로 온다 | 카드와 소스에 더한다(D-609) |
| 실험 기능(`full_codemode`) | 영향이 없다 | 사용자가 켜 두었으면 셸과 편집이 코드 안으로 옮겨진다 | 앱의 서버에서 끈다(D-607) |

### 표 B — 실측

앱의 도구 목록과 정책을 그대로 넣고 `execute`의 금지만 풀어 쟀다. 2.4.6 · 2.6.7 · 2.7.0의 결과가 같으면 하나만 적었다.

| 재 본 것 | 결과 | 설계에 준 영향 |
|---|---|---|
| **모델이 받는 것** — 웹을 읽는 도구 | 2.7.0은 `execute`뿐이다. 앞의 둘은 `webfetch`와 `execute`가 다 있다 | 2.7.0부터 켠다(D-601) |
| 〃 안내문이 놓이는 자리 | 서버의 "Do not call `execute` unless …" → 프로젝트의 `AGENTS.md` → 앱의 공통 지시문 차례다. 하위 작업도 같은 글을 받는다 | D-608 |
| 〃 `codemode`에 따른 MCP | 적지 않으면 도구 목록에 없다. `false`면 있다. 2.6.7부터는 `false`여도 코드에서 부를 수 있다 | D-606 |
| **금지** — 앱이 서버에 넘긴 `execute`의 금지 | 프로젝트나 사용자 설정의 에이전트별 허용(`agent.build.permission`)이 이긴다 | 승인을 처리하는 자리에서도 막는다(D-603) |
| 〃 `execute: ask` | 묻지 않고 실행한다 | 묻기로 대신할 수 없다 |
| 〃 `OPENCODE_FLAGS=all` · 프로젝트의 `full_codemode: true` | 셸 · 읽기 · 편집이 모델의 목록에서 없어지고 코드 안으로 간다. 목록 끝의 `-full_codemode`가 둘 다 이긴다 | D-607 |
| 〃 1.x 형식의 `webfetch` 금지 · `tools.webfetch: false` · 에이전트별 금지 | 코드에도 듣는다. 묻지 않고 거절하고 접속이 0번이다 | 지금 적어 둔 금지를 옮길 것이 없다 |
| **코드가 부를 수 있는 도구** | 2.6.7부터 셸 · 읽기 · 편집 · 검색 · 하위 작업. 바로 부를 때와 같은 이름으로 묻는다. 스킬과 할 일은 묻지 않고, 질문은 질문 카드가 뜬다 | D-603 |
| 〃 앱이 꺼 둔 도구 53가지(`tools.opencode.*` · 자동화 · 다른 PC 따위) | 모두 "Unknown tool" | 켜는 도구의 목록(D-209)이 코드에도 듣는다 |
| **웹 요청** — 승인 요청에 오는 것 | `webfetch`라는 이름, 주소, 메서드. 보내는 내용과 `fetch`의 `unix` · `proxy` 옵션은 오지 않는다 | D-605 |
| 〃 `opencode:///api/…` | 2.7.0은 `opencode_api`로, 앞의 둘은 `shell`로 묻는다. 허용하면 다른 대화에 글을 보내고 그 대화를 지울 수 있었다 | D-603 |
| 〃 다른 프로토콜 | `s3:`는 그 주소로 묻고 실제로 접속한다. `file:`은 묻지 않고 막힌다. 나머지는 물은 뒤 실패한다 | 묻지 않고 나가는 길이 없다 |
| 〃 다른 호스트로 넘기는 응답 | 처음 주소만 묻고 따라간다. 바로 부르는 `webfetch`도 같다 | §10 선언 경계 |
| **거부한다고 답함** | 그 호출만 실패하고 코드와 답변이 이어진다 | D-604 |
| 승인이 걸린 채 세션을 멈춤 | 기다리던 요청이 모두 버려진다. 접속이 0번이다 | 〃 |
| **멈춤** — 접속 중인 코드 · 끝없는 반복 | 접속이 끊긴다. 반복은 26 ~ 50 ms 안에 멈추고, 도는 동안 다른 대화가 답한다 | AC6 |
| **결과** — 코드가 던진 오류 | 도구의 성공으로 온다. 부가 정보에 `error: true`가 있다 | D-609 |
| 〃 부른 것 | 부가 정보의 `toolCalls`에 이름 · 상태 · 입력이 있고 이력에도 남는다. 멈춘 호출을 2.7.0은 `interrupted`, 2.4.6은 `error`로 적는다 | D-609 |

### 표 C — 0369 · 앞 handoff와 다른 점

번호는 0374 §8 표 C에 이어진다.

| # | 0369 · 앞 handoff | 실제 | 이 handoff가 한 일 |
|---|---|---|---|
| C-44 | 금지하면 `execute`가 꺼진다(0371 D-209) | 에이전트별 허용이 이긴다. 그때는 자동 수락 상태에서 코드가 부른 셸이 화면에 카드 없이 실행된다 | 옛 버전에서도 코드가 낸 요청을 가려 거절한다(D-603) |
| C-45 | 코드가 부른 것도 승인은 지금과 같다(0369 §6) | 묻는 것은 같지만 거부한 뒤가 다르다. 코드가 이어서 돈다 | 거부하면 멈춘다(D-604) |
| C-46 | 코드가 부르는 것은 웹 요청과 MCP다(0369 §6) | 셸 · 파일 · 하위 작업도 부르고, `fetch`로 서버 자신의 API도 부른다 | 웹 요청과 앱의 MCP 말고는 거절한다(D-603) |

### 전수 조사

| 대상 | 검색 / 방법 | N | 의미 |
|---|---|---:|---|
| 승인 요청이 들어오는 길 | `rg "\.permission\(\|approvals\.sync\("`(`v2/`, 시험 밖) | 4 | 이벤트 하나 · 끊긴 뒤의 목록 하나 · 끝날 때 비우는 자리 하나 · 목록을 푸는 줄 하나. 모두 `OpenCodeApprovals.permission`을 지난다 |
| 자동 수락을 읽는 곳 | `rg "autoApprove\(\)\) return"`(`v2/`) | 1 | `approval.ts:73`. 거절하는 규칙이 이 줄보다 앞에 있다 |
| MCP를 등록하는 곳 | `rg "mcp\.add\("`(`v2/`) | 1 | `mcp.ts:429`. 넉 줄 앞의 `off()`가 `codemode`를 붙인다 |
| 서버의 프로필을 만드는 곳 | `rg "openCodeServerProfile\("`(`v2/`, 정의 밖) | 1 | `server.ts:182`. 여기서 CLI의 버전으로 켤지 정한다 |
| `WebFetch`를 이름으로 다루는 화면 코드 | `rg "'WebFetch'"`(`renderer/` · `shared/`, 시험 밖) | 4 | "소스" 둘은 고쳤다. 나머지 둘(`toolMeta.ts:168` · `workToolPresentation.ts:102`)은 그 도구의 카드 제목이라 코드 실행과 상관없다 |

### 수치 / 전칭 표현 검산

- "묻지 않고 나가는 길이 없다": 열일곱 길을 `webfetch`의 금지 아래서 불러 접속 · 물음 · 결과가 모두 0건임을 봤다. 코드 안에 있는 이름은 88개를 하나씩 불러 확인했다.
- "하나씩 묻는다": 웹 요청과 MCP를 한꺼번에 부르는 코드로 물음의 수를 셌다(AT-02).
- 앱이 꺼 둔 도구의 이름은 CLI가 등록하는 도구의 글에서 뽑았다. 아무것도 끄지 않은 서버가 코드에 주는 목록과 견줬다.

## 9. Architecture / Data & Control Flow — AS-IS → TO-BE

### AS-IS — 현재 구조와 문제 발생 경로

```text
CLI 2.7.0 ── webfetch 없음 · execute 있음
v2/server-profile.ts ── execute 금지 ──→ 모델에 웹을 읽는 도구가 없다
        (에이전트별 허용이 있으면)
             코드 → 셸 · 편집 ─→ permission.asked ─→ v2/approval.ts ─→ 자동 수락이면 허용
                                                                    화면에는 카드가 없다
```

- 현재 책임 소유자: 무엇을 켤지는 서버 프로필이, 허용할지는 승인 처리가 정한다. 승인 처리는 요청이 코드에서 왔는지 모른다.
- 현재 오류/정리 경로: 거부는 답 하나다. 서버가 그 뒤에 답변을 멈춘다고 여긴다.
- 문제의 직접 원인: 요청에는 그것을 낸 도구 호출의 번호가 있는데 아무도 읽지 않는다.

### TO-BE — 변경 후 목표 구조와 동작 경로

```text
v2/cli.ts(webfetch가 있는 버전인가) → v2/server.ts → v2/server-profile.ts
        ├ 있다: execute 금지
        └ 없다: execute 켬 + 읽는 방법을 공통 지시문에
v2/mcp.ts ── codemode: false ──→ 켠 MCP는 도구 목록에 그대로

코드 → fetch · MCP · 그 밖 ─→ permission.asked(source: 도구 호출의 번호)
        v2/session.ts codeOf → v2/events.ts toolOf ─→ 그 호출이 execute면 코드의 글
        v2/approval.ts
           ├ 뺀 MCP · 서버의 API · 코드가 부른 그 밖의 것 → 거절(코드는 이어서 돈다)
           ├ 자동 수락 → 허용
           └ 묻기(주소 + 코드) → 허용 / 거부 → session.interrupt
execute의 결과(metadata.toolCalls) ─→ 저장 ─→ shared/history-panels/tool.ts codeToolCalls
           ├→ opencode/toolPresentation.ts ─→ 카드
           └→ projection.ts ─→ "소스"
```

- 변경 후 책임 소유자: 요청이 코드에서 왔는지는 `codeOf` 하나가 정한다. 무엇을 허용하는지는 `approval.ts`의 두 줄이 정한다.
- 변경 후 오류/정리 경로: 거부하면 그 세션의 실행이 끝난다. 끝나는 길은 멈춤 버튼과 같아 기다리던 질문이 이어진다.
- 유지되는 불변식 / 의도적으로 바뀌는 불변식: 자동 수락 · "이번 한 번만" 답하기 · 뺀 MCP의 거절은 그대로다. 코드가 낸 요청에서만 거부가 멈춤이 된다.

### AS-IS → TO-BE Delta

| 비교 축 | AS-IS | TO-BE | 변경 이유 / 요구 연결 |
|---|---|---|---|
| 책임/소유권 | 승인 처리가 요청의 이름만 본다 | 그 요청을 낸 도구 호출까지 본다 | D-603 · AC5 |
| data/control flow | `execute`를 늘 막는다 | CLI의 버전으로 켠다 | D-601 · AC1 |
| 〃 | 공통 지시문에 앱의 글만 넣는다 | 웹 페이지를 읽는 방법을 뒤에 붙인다 | D-608 · AC1 |
| state/contract | 승인 카드의 입력이 요청의 값뿐이다 | `code`가 함께 간다 | D-605 · AC2 |
| 〃 | MCP를 적힌 그대로 등록한다 | `codemode`를 적지 않았으면 `false`를 붙인다 | D-606 · AC8 |
| error/lifecycle | 거부 = 서버에 거절로 답함 | 코드가 낸 것이면 세션을 멈춘다 | D-604 · AC6 |
| 화면 | `execute`가 일반 카드다 | 부른 것 · 코드 · 결과의 카드. 읽은 페이지가 "소스"에 든다 | D-609 · AC7 |
| test seam/관측점 | 시험이 도구 이름으로 요청을 낸다 | 가짜 서버가 도구 호출의 번호를 붙여 낸다 | VP-03 |

### 핵심 책임 분리

| 책임 | 지금 | 이후 | 근거 |
|---|---|---|---|
| 웹을 읽는 도구가 있는 버전인가 | 정하지 않는다 | `cli.ts`의 `hasOpenCodeWebfetch` 하나 | D-601 |
| 이 요청이 코드에서 왔는가 | 모른다 | `session.ts`의 `codeOf` 하나 | D-603 |
| 코드에서 불러도 되는가 | 묻지 않는다 | `approval.ts` | D-603 |
| 앱이 등록한 MCP의 도구인가 | 뺀 것인지만 안다 | 같은 이름 규칙(`openCodeMcpServerOf`)에 묻는다 | 0372 |

**다음 handoff와의 계약**

- '전환'은 실제 모델로 2.7.0에서 웹 페이지를 읽어 본다. 모의 모델은 지시문을 이해하는지 알려 주지 않는다.
- '전환'이 문서를 고칠 때 코드 실행의 규칙(D-601 · D-603 · D-604)을 `docs/arch/backend/security.md`와 ADR에 적는다. 지금 적으면 앱에 없는 동작을 적게 된다.
- 고정 버전을 올리면 AT-02가 골든에 없는 버전이라고 실패한다. 코드가 밖으로 나가는 길이 늘었는지 보고 `opencode-code-runtime.golden.json`에 그 버전을 더한다.

## 10. 계약 / 타입 / 강제 지점

자리는 `v2/`(어댑터) · `opencode/`(화면) · `shared/history-panels/` 아래의 파일이다. 앞이 비면 바로 앞의 파일과 같다.

| V node / pair | 계약/필드 | SSOT | 누가 | 언제 강제 — 자리 목록 | 자리 검색 · 제외 | 핵심 | 규칙 칸 → UT 입력 칸 | 실패 의미 |
|---|---|---|---|---|---|---|---|---|
| MD-01 / VP-05 | 웹을 읽는 도구가 있는 버전 | `hasOpenCodeWebfetch` | 서버 | `cli.ts:10` · `server.ts:191` | census B | M1 · M2 — AC1 · D-601 | 2.4.6 · 2.6.7 / 2.7.0 · 2.10.1 | 2.7.0에서 웹을 읽지 못하거나, 옛 버전에서 켜진다 |
| 〃 | 켜고 끄기 | `serverConfig` | 서버 프로필 | `server-profile.ts:40 · 106` | 〃 | `C1` — AC1 | 켬 / 끔 / 적지 않음 × 사용자의 권한 목록 있음 / 없음 | 〃 |
| 〃 | 읽는 방법 | `READ_WEB` | 〃 | `server-profile.ts:44-52 · 155-156` | 〃 | `C2` · M4 — AC1 · D-013 | 켬 / 끔 × 앱의 지시문 있음 / 없음 | 모델이 서버의 안내대로 `execute`를 부르지 않는다 |
| 〃 | 실험 기능 | `FLAGS` | 〃 | `server-profile.ts:42 · 154` | 〃 | M3 — AC5 · D-607 | 사용자의 값 있음 / 없음 | 셸과 편집이 모델의 목록에서 없어진다 |
| 〃 | MCP의 `codemode` | `off` | MCP 등록 | `mcp.ts:124-128` | 〃 | `C3` · M6 — AC8 · D-606 | 적지 않음 / `true` | 켠 MCP의 도구가 모델의 목록에서 없어진다 |
| MD-02 / VP-05 | 코드가 낸 요청인가 | `codeOf` | 채널 | `events.ts:102-103` · `session.ts:203-206 · 391-393` | census A | `C7` · `C8` · `C9` — AC5 · AC6 | `execute` / 다른 도구 / 번호 없음 × 질문한 대화 / 하위 작업 | 코드가 부른 셸이 카드 없이 실행된다 |
| 〃 | 코드에서 불러도 되는가 | `OpenCodeApprovals` | 승인 | `approval.ts:64-73` · `channel.ts:260` · `session.ts:202` | 〃 | `C4` · `C10` — AC2 · AC5 | 웹 요청 / MCP / 셸 · 편집 · 하위 작업 · 플러그인의 도구 / 서버의 API × 자동 수락 / 묻기<br>앱이 등록한 MCP / 아닌 것 / MCP를 쓰지 않는 대화 | 〃 |
| 〃 | 거부 | 〃 | 〃 | `approval.ts:85-88` | 〃 | `C6` — AC6 | 허용 / 거부 × 코드가 냄 / 바로 부름 | 거부한 뒤에도 코드가 다른 곳에 접속한다 |
| 〃 | 보낼 곳과 코드 | 〃 | 〃 | `approval.ts:79` | census D | `C5` — AC2 | 부가 정보 있음 / 없음 × 코드 있음 / 없음 | 무엇을 보내는지 모르고 허용한다 |
| MD-03 / VP-06 | 승인 카드의 글 | `summarize` | 카드 | `composer/ToolApproval.tsx:8-11 · 22` | 〃 | `C18` · M5 — AC2 | 코드 있음 / 없음 · 입력이 객체가 아님 | 〃 |
| 〃 | 부른 것 | `codeToolCalls` | 카드 · 소스 | `tool.ts:176-186` · `toolPresentation.ts:114-128` · `transcript/ToolBody.tsx:242-260` | census C | `C11` · `C14` · `C19` — AC7 | 완료 / 오류(모르는 상태도 같다) / 멈춤 · 주소가 링크임 / 아님 / 없음 · 입력 없음 · 목록이 아님 · 부가 정보 없음 | 무엇을 불렀는지 보이지 않는다 |
| 〃 | 코드와 오류 | `describeTool` | 카드 | `toolPresentation.ts:152-154 · 184 · 190` · `ToolBody.tsx:262` | 〃 | `C15` · `C16` · `C17` · `C20` — AC7 | 코드 실행 / 다른 도구 × `error` 있음 / 없음 · 도는 중 | 실패한 코드가 완료로 보인다 |
| 〃 | 읽은 페이지 | `computeTaskContextSources` | 소스 | `projection.ts:57-64 · 158 · 682-687 · 708 · 721-724` | 〃 | `C12` · `C13` · M7 — AC7 | 완료 / 오류 · `fetch` / 다른 도구 · 멈춘 코드 · 도는 중 · 주소 없음 · 같은 주소를 두 번 · 검색에서 온 제목 | 읽은 페이지가 "소스"에 없다 |

- 핵심 자리의 기준: **틀리면 웹을 읽지 못하거나, 코드가 묻지 않고 무엇을 하거나, 한 일이 보이지 않는 자리**다. 원문 인용(`cite`)은 §7의 문장이고 전부 `gate.json`에 있다.
- 줄 하나가 계약인 것(M1 ~ M7)은 항 변이 대신 그 줄을 바꾸는 변이를 등록했다.

**등록 변이가 찾는 글 — 구현자가 이 글자 그대로 적는다.** 다르면 게이트가 SKIP을 찾은 것으로 센다.

| 파일 | 글 |
|---|---|
| `v2/cli.ts` | `Number(version.split('.')[1]) < 7` |
| `v2/server.ts` | `code: !hasOpenCodeWebfetch(cli.version)` |
| `v2/server-profile.ts` | `[environment.OPENCODE_FLAGS, FLAGS]` · `[options.instructions, options.code && READ_WEB]` |
| `v2/mcp.ts` | `codemode: false,` 다음 줄에 `...config,` |
| `opencode/composer/ToolApproval.tsx` | `summary={summarize(input)}` |
| `shared/history-panels/projection.ts` | `'read_file',` 다음 줄에 `'execute'` |

**census 네 벌**(저장소 루트, 참조 구현을 붙인 트리 — 모두 종료 0 · 미분류 0 · 목록만 0). 검색 · 운반 후보 · 목록 · 제외는 A 27 · 18 · 17 · 10, B 12 · 10 · 9 · 3, C 24 · 21 · 22 · 2, D 7 · 5 · 6 · 1이다.

```bash
T=.agents/skills/handoff-verify/scripts/site_census.mjs
V=app/src/agent/adapters/opencode/v2; O=app/src/renderer/src/features/chat/harnesses/opencode; P=app/src/shared/history-panels
# A — 코드가 낸 요청을 가르고, 거절하고, 멈추는 자리
node $T --search "rg -nH -g !*.test.ts -g !*.testfixture.ts 'codeOf|mcpTool|trackOf|toolOf\b|SERVER_API|NOT_IN_CODE|excluded\(|permission\.reply|session\.interrupt|\.permission\(' $V" \
  --sites $V/approval.ts:64-88,$V/approval.ts:144,$V/events.ts:102-103,$V/session.ts:201-206,$V/session.ts:391-393,$V/session.ts:488-494,$V/channel.ts:260 \
  --excluded $V/approval.ts:20-23,$V/approval.ts:52-56,$V/session.ts:98-99,$V/session.ts:343,$V/session.ts:789,$V/session.ts:828
# B — 코드 실행을 켜고, 읽는 방법을 알리고, MCP를 바로 부르게 두는 자리
node $T --search "rg -nH -g !*.test.ts -g !*.testfixture.ts 'hasOpenCodeWebfetch|NO_CODE|READ_WEB|FLAGS|codemode|\bcode\b' $V/cli.ts $V/server.ts $V/server-profile.ts $V/mcp.ts $V/managed-mcp.ts $V/engine.ts $V/catalog.ts" \
  --sites $V/cli.ts:10,$V/server.ts:191,$V/server-profile.ts:40-52,$V/server-profile.ts:106,$V/server-profile.ts:154-155,$V/mcp.ts:125 \
  --excluded $V/server.ts:10,$V/server-profile.ts:90,$V/server-profile.ts:130
# C — 부른 것과 오류가 서버의 결과에서 카드와 "소스"까지 가는 자리
node $T --search "rg -nH -g !*.test.ts -g !*.testfixture.ts 'codeToolCalls|codeCalls|codeOutcomes|structuredOutput\.toolCalls|view\.calls|view\.code|execute.,?$|.execute.\)|addPage|kind === .code.|\bthrew\b|CONTEXT_TOOL_NAMES' $P $O" \
  --sites $P/projection.ts:57-64,$P/projection.ts:158,$P/projection.ts:682-687,$P/projection.ts:708,$P/projection.ts:721-724,$P/tool.ts:176-186,$O/toolPresentation.ts:114-128,$O/toolPresentation.ts:152-154,$O/toolPresentation.ts:184,$O/toolPresentation.ts:190,$O/transcript/ToolBody.tsx:242-262 \
  --excluded $P/projection.ts:19,$O/toolPresentation.ts:3
# D — 코드가 승인 요청에서 카드까지 가는 자리
node $T --search "rg -nH -g !*.test.ts -g !*.testfixture.ts 'patterns: resources|input\.code|summarize\(|summarizeToolInput' $V $O/composer" \
  --sites $V/approval.ts:79,$V/session.ts:205,$O/composer/ToolApproval.tsx:8-11,$O/composer/ToolApproval.tsx:22 \
  --excluded $O/composer/ToolApproval.tsx:3
```

- 제외한 줄: import와 형 선언 · 거절하는 글과 이름의 상수(`approval.ts:20-23`) · 멈춤 버튼과 닫기가 세션을 멈추는 자리(`session.ts:343 · 789 · 828`, 0371).

- **선언 경계**
  - 주소를 골라 금지한 것은 카드에 보이는 주소만 본다. `fetch`의 `unix` · `proxy` 옵션으로 다른 곳에 보내는 것은 코드를 읽어야 안다. `webfetch`를 통째로 금지하면 그 길도 막힌다(AC4).
  - 다른 호스트로 넘기는 응답은 처음 주소만 묻고 따라간다. 바로 부르는 `webfetch`도 같다.
  - "이 세션 동안 허용"은 도구의 이름만 기억한다. `WebFetch`를 허용하면 코드가 보내는 POST도 묻지 않는다. 자동 수락도 같다.
  - 코드 안의 스킬과 할 일은 묻지 않는다. 바로 부를 때도 같다. 코드가 적은 할 일은 할 일 패널에 나오지 않는다.
  - 이름이 `opencode`인 MCP의 `api`라는 도구는 쓸 수 없다. 서버의 API와 이름이 같다.
  - 플러그인이 스스로 등록한 MCP의 도구는 코드에서 부르면 거절한다. 모델이 바로 부르는 것은 지금과 같다.
  - 멈춘 코드가 읽은 페이지는 "소스"에 들지 않는다. 멈춘 `webfetch`도 같다.
  - 골든은 확인한 이름 88개와 `tools`의 이름공간만 본다. 목록에 없는 새 이름은 알리지 못한다. 서버의 설명이 바뀌면 그것이 먼저 알린다.
  - 사용자가 고정 버전보다 새 CLI를 쓰면 코드가 쓸 수 있는 것을 다시 보지 않은 것이다. 허용하는 이름이 둘(웹 요청 · 앱의 MCP)뿐이라, 새로 묻는 것은 저절로 거절된다.
- 열린 입력 집합을 판정하는 산출물은 승인의 규칙 하나다. 모르는 이름은 거절한다. 카드는 모르는 상태를 실패로, 모르는 모양의 `toolCalls`를 없는 것으로 본다.
- 같은 규칙이 두 자리에 있는 것은 하나다. 부른 것을 읽는 방법은 카드와 "소스"가 `codeToolCalls` 하나를 쓴다.
- 선택적 필드의 뜻: `code`(서버 프로필)가 없으면 끈다. `codeOf`가 값을 주지 않으면 모델이 바로 부른 것이다. `codemode`가 없으면 `false`를 붙인다.
- 시간·부하에 기대는 시험: 없다. 무한 반복을 멈추는 시험은 다른 대화의 답이 올 때까지 기다렸다가 멈춘다.

## 11. 구현 설계

규범은 §3 · §5 · §7 · §10이다. [`prototype.patch`](prototype.patch)는 그것을 지키는 한 벌이다 — 의존성 2 · 생산 16 파일 · UT 10 · 배치 규칙 1 · 문서 1. 보호 사본은 들어 있지 않다.

```bash
git apply docs/handoff/0375-opencode-v2-code/prototype.patch   # 0372의 정정(ΔV1)과 0373 · 0374의 참조 구현까지 붙인 트리에 그대로 붙는다
```

앞의 구현이 참조 구현과 다르면 어긋날 수 있다. 그 부분은 앞의 구현을 기준으로 손으로 맞추고 구현 보고에 적는다.

| 변경/신규 파일 | 책임 | 변경 내용 | 테스트 seam |
|---|---|---|---|
| `app/package.json` · `package-lock.json` | 고정 버전 | `@opencode/client` 2.7.0. 잠금 파일은 클라이언트 · 프로토콜 · 스키마 세 항목만 바뀐다 | 실제 CLI 시험이 이 버전의 CLI를 받는다 |
| `v2/cli.ts` · `v2/server.ts` | 켤지 정하기 | 버전으로 가른다 | 가짜 CLI의 버전 |
| `v2/server-profile.ts` | 서버에 넘길 것 | 금지 · 읽는 방법 · 실험 기능 | 순수(임시 폴더) |
| `v2/mcp.ts` | MCP 등록 | `codemode: false` | 0372의 가짜 MCP 서버 |
| `v2/events.ts` · `v2/session.ts` | 요청을 낸 도구 호출 | 번호로 찾아 코드의 글을 준다 | 가짜 서버 |
| `v2/approval.ts` · `v2/channel.ts` | 승인 | 코드가 낸 요청의 규칙 · 거부 | 함수를 바꿔 끼운다 |
| `opencode/composer/ToolApproval.tsx` | 승인 카드 | 코드를 줄을 살려 보인다 | 글로 그린다 |
| `opencode/toolPresentation.ts` · `.types.ts` · `transcript/ToolBody.tsx` | 도구 카드 | 부른 것 · 코드 · 오류 | 순수 · 가짜 DOM |
| `shared/history-panels/tool.ts` · `projection.ts` | 부른 것 읽기 · "소스" | `codeToolCalls`. 코드가 읽은 페이지 | 순수 |
| `ko.ts` · `en.ts` | 글 | "코드 실행" | — |
| `app/scripts/ui-thread-rules.mjs` | 배치 | 실제 CLI 시험 셋과 바탕 하나를 허용 목록에 | 0340 |

### 테스트 가능성

- 바꿔 끼우는 자리: CLI의 버전 · 승인을 묻는 함수 · 서버 클라이언트. 모두 기존 자리다.
- 순서를 관측할 지점: 0371의 가짜 서버가 도구 호출과 승인 요청을 시험이 정한 차례로 보내고, 그 사이에 연결을 끊는다. 실제 CLI 시험은 접속 수를 시험이 띄운 웹 서버가 센다.
- 구현자 주의: 핵심 자리의 oracle이 시험 이름으로 고르는 것이 있으므로 아래 이름은 그대로 둔다.
  - `server-profile.test.ts` — "코드" · "실험 기능" · "켠 내장 도구만" · `server.engine.test.ts` — "웹 페이지를 읽는 도구가 없는"
  - `mcp.test.ts` — "바로 부르는 도구로" · `session.test.ts` — "코드 실행이 낸 요청" · `channel.test.ts` — "코드에서는"

## 12. End-to-end 영향

### producer → consumer

```text
permission.asked{action, resources, metadata, source} → approval.ts → 승인 요청(input: patterns + metadata + code)
        ─→ 앱의 승인 처리 ─→ 승인 카드
tool.success{metadata.toolCalls, metadata.error} → 도구의 결과(structuredOutput) ─→ 저장 ─→ 카드 · "소스"
```

- producer 기준: `source.id`는 서버가 붙인 도구 호출의 번호다. `toolCalls`는 도구가 끝난 뒤 결과와 함께 온다.
- consumer 파생 규칙: 카드와 소스는 저장된 결과에서 그릴 때마다 읽는다. 따로 저장하지 않는다.
- 파생 가능한 합성값이 정본을 우회하지 않는가: 승인 카드의 `code`는 이미 화면에 온 도구 호출의 입력과 같은 글이다. 승인이 끝나면 버려진다.

### 부팅/등록/초기화 변경 시 기존 소비처

| 기존 소비처 | 값 증가/변경 시 영향 | 회귀 AC |
|---|---|---|
| 승인 요청의 `input`을 읽는 곳 — 카드 · "세션 동안 허용"(`coordinator.ts:42 · 77`) | 카드만 `code`를 읽는다. 기억하는 것은 도구의 이름이라 그대로다 | AC2 |
| "소스"를 만드는 도구의 이름(`projection.ts:57`) | `execute`가 하나 는다. Claude와 OpenCode 1.x에는 이 이름의 도구가 없다 | AC7 · VP-06 |
| 서버를 가르는 값(`openCodeServerProfile`의 `key`) | 환경 변수와 지시문이 바뀌어 값이 달라진다. 앱을 새로 띄우면 서버도 새로 뜨므로 이어 쓰는 것이 없다 | VP-08 |
| `@opencode/client`의 형을 쓰는 `v2/` | 2.7.0에서 형 오류가 없다 | 형 검사 |

## 13. Lifecycle / 오류 / 정리

- 생성/시작: 도구 호출의 시작 이벤트가 승인 요청보다 먼저 온다. 끊긴 사이에 온 것은 이력에서 도구 호출을 먼저 읽고 요청을 묻는다(IT-01).
- 다음 전이: 코드가 부른 것 하나가 끝나면 다음 것을 묻는다. 함께 부른 것은 함께 묻는다.
- 취소/중단: 멈추면 서버가 기다리던 요청을 모두 버린다. 앱은 떠 있던 카드를 닫고 답하지 않는다(0371).
- 종료/quit/crash: 새로 띄우는 것이 없다. 코드는 서버 안에서 돌고 서버와 함께 끝난다.
- retry/timeout/partial failure: 거부한 뒤 세션을 멈추라는 요청이 실패하면 지금의 승인 실패와 같다 — 답변을 오류로 끝내고 대화를 닫는다(0371).
- cleanup/rollback: 답변이 끝나면 도구 호출의 기록도 함께 버려진다.
- **다중 저장소 쓰기**: 없다.

## 14. 성능 / 상한 / 최적화

| 대상 | 상한 |
|---|---|
| 요청마다 하는 일 | 도구 호출을 번호로 한 번 찾는다 |
| 코드의 글 | 서버가 결과의 글을 약 5만 자에서 자른다. 코드의 길이는 모델의 출력 한도 안이다 |
| 부른 것의 목록 | 카드는 240px에서 스크롤한다. 접힌 제목은 앞의 셋만 보인다 |
| 공통 지시문 | 422자가 는다. 앱의 지시문과 같은 자리에 늘 같은 글로 놓여 캐시를 깨지 않는다 |

## 15. 외부 구현 포트 / 문서 계약 (해당 시)

해당 없음. 창과 주고받는 형식은 그대로다. 승인 요청의 `input`은 형이 정해지지 않은 값이고, `code`가 하나 더 들어간다.

## 16. 기존 결정·규칙과의 관계

| 기존 결정/규칙 | 출처 | 본문에서 건드리는 문장 | 결과 |
|---|---|---|---|
| 켜는 내장 도구는 이름 13개, 코드 실행은 금지 | 0371 D-209 | D-601 | 이름 13개는 유지, 금지는 옛 버전에서만 |
| MCP는 적힌 그대로 등록한다 | 0372 §9 | D-606 | 적지 않은 값 하나를 붙인다 |
| 뺀 MCP의 요청은 자동 수락이어도 거절한다 | 0372 | AC3 | 유지 — 가장 먼저 본다 |
| 권한은 늘 이번 한 번만 허용한다 | 0371 | §9 | 유지 |
| 권한 자동 수락은 기본으로 켜져 있다 | 0293 D-013 | D-610 | 유지 |
| 정확한 버전으로 고정한다 | 0369 D-001 · `docs/TRD.md` §2 | D-602 | 유지 — 숫자만 오른다. 이미 승인된 의존성이다 |
| 버전 폴더는 어댑터에서만 부른다 | `app/scripts/harness-boundary.mjs` | §11 | 유지 |

## 17. 리스크 / 트레이드오프

| 리스크 | 완화/결정 |
|---|---|
| 실제 모델이 지시문을 따르지 않아 웹 페이지를 읽지 못한다 | 서버의 안내와 어긋나는 글이라 확인이 필요하다. '전환'의 실기가 본다. 따르지 않으면 지시문의 글을 고친다 |
| 서버가 코드에 새 길을 더한다 | 허용하는 이름이 둘뿐이라 묻는 것은 거절된다. 묻지 않는 길은 고정 버전을 올릴 때 AT-02가 이름과 설명으로 알린다 |
| 거부하면 답변이 통째로 끝난다 | 지금도 그렇다. 금지한 것은 묻지 않고 그 호출만 실패하므로 코드가 이어진다 |
| 앱에 연결되지 않은 채 고정 버전이 오른다 | 의존성은 개발용이고 `v2/`만 쓴다. 앱의 설치본은 바뀌지 않는다 |

- 되돌리기 어려운 결정: 없음.
- 신규 의존성: 없음. 있는 것의 버전만 올린다.

## 18. 영향 받는 파일 / 문서

- 의존성 2 — `app/package.json` · `app/package-lock.json`.
- 생산 16 — 어댑터 8(`v2/{approval,channel,cli,events,mcp,server-profile,server,session}.ts`) · 화면 4 · 글 2 · 공통 2(`shared/history-panels/{projection,tool}.ts`). 새 파일은 없다.
- UT 10 — 새 파일 1(`projection.code.test.ts`), 고친 파일 9. 구현자가 다시 쓸 수 있다.
- 보호 사본 6(새) — 구현 턴이 원본에서 복사한다.
- 배치 규칙 1 — `app/scripts/ui-thread-rules.mjs`.
- 문서 1(패치에 들어 있다) — `docs/TRD.md` §2의 버전. 동작의 설명은 '전환'이 적는다(§9).

**앞 handoff의 보호 시험을 고친 것** — 0371의 원본과 사본을 이 설계 커밋에서 함께 고쳤다. 계약은 그대로다.

| 원본 | 고친 것 | 까닭 |
|---|---|---|
| 0371 `opencode-v2-permission.cli.integration.test.ts` | "모델에 보이는 내장 도구는 켠 목록과 같다"의 기대값을 CLI의 버전으로 가른다. 2.7.0부터 `webfetch` 자리에 `execute`가 온다 | 고정 버전이 2.7.0이 된다. 2.6.7일 때의 기대값은 그대로라 0371의 지금 구현에서도 통과한다 |

## 19. 게이트와 시간 분배

### 시간 분배 (이 PC에서 측정)

| 작업 | pair 시험(실행 시간) | 핵심 자리 × 항 변이 수 × oracle 시간 · 등록 변이 | 합 | 예산 |
|---|---|---|---|---|
| T1 — 코드 실행을 켜는 규칙 · 코드가 낸 요청의 승인 | VP-05 3.8 s · VP-03 2.0 s | C1: 5 = 4.5 s · C2: 4 = 3.6 s · C3: 3 = 2.9 s · C4: 6 = 5.8 s · C5: 3 = 2.8 s · C6: 3 = 2.8 s · C7: 2 = 3.4 s · C8: 2 = 4.5 s · C9: 2 = 2.7 s · C10: 2 = 3.3 s · M1 · M2 · M3 · M4 · M6 4.8 s | 57 s | 160 s |
| T2 — 승인 카드 · 도구 카드 · 소스 · 앞 handoff의 계약 시험 | VP-06 9.0 s · VP-08 7.9 s | C11: 5 = 4.7 s · C12: 5 = 4.6 s · C13: 5 = 4.7 s · C14: 6 = 5.8 s · C15: 4 = 3.9 s · C16: 5 = 4.6 s · C17: 3 = 2.8 s · C18: 3 = 3.7 s · C19: 2 = 4.1 s · C20: 2 = 4.2 s · M5 · M7 2.1 s | 67 s | 180 s |
| T3 — 실제 CLI 시험 · 규칙 · 앞 handoff의 실제 CLI 회귀 | VP-04 17.7 s · VP-02 16.1 s · VP-01 27.9 s · VP-07 48.9 s | — | 111 s | 260 s |
| 전체 | 〃 | 변이 79 = 75 s · 변이 없는 oracle 11 = 15 s | **234 s** | **600 s** |

- 측정 방법: 참조 구현을 붙인 트리에서 전체 게이트를 돌렸다 — PASS, 보호 41/41 · pair 8/8 · red 79 · green 0 · SKIP 0. 경과 239초다.
- GitHub Windows 러너: 같은 게이트를 돌렸다 — PASS, 372초. 보호 41/41 · pair 8/8 · red 79 · green 0 · SKIP 0([실행 52795311488](https://github.com/muzaby/orca-skin/actions/runs/52795311488)). 같은 실행에서 실제 CLI 시험 193건과 어댑터 · 화면의 단위 시험 10,685건도 통과했다.
- 0378의 참조 구현 위로 옮긴 뒤 다시 돌렸다(2026-12-31) — PASS, 205초. 보호 43/43 · pair 8/8 · red 79 · green 0 · SKIP 0. GitHub Windows 러너도 PASS, 395초([실행 52993601805](https://github.com/muzaby/orca-skin/actions/runs/52993601805)).
- 0378의 정정(ΔV2) 위로 옮긴 뒤 다시 돌렸다(2027-01-01) — PASS, 171초. 보호 46/46 · pair 8/8 · red 79 · green 0 · SKIP 0. GitHub Windows 러너도 PASS, 359초([실행 53123043586](https://github.com/muzaby/orca-skin/actions/runs/53123043586)).
- 0378의 정정(ΔV3) 위로 옮긴 뒤 다시 돌렸다(2027-01-01, Linux) — PASS, 294초. 보호 46/46 · pair 8/8 · red 78 · green 0 · SKIP 0. 다른 게이트와 함께 돌린 시간이라 혼자 돌릴 때보다 길고, 이 PC는 앞줄의 값을 잰 PC보다 느리다(0378 plan §19). GitHub Windows 러너에서는 돌리지 않았다.
- 0372의 정정(ΔV1) 위로 옮긴 뒤 다시 돌렸다(2027-01-02, Linux) — PASS, 245초. 보호 49/49 · pair 8/8 · red 78 · green 0 · SKIP 0. 게이트 둘을 함께 돌린 시간이다. GitHub Windows 러너에서는 돌리지 않았다.
- 사용자 PC: 앞 handoff들의 게이트는 이 PC의 1.04~2.1배였다(0371 §19). 2.1배여도 약 500초로 예산 안이다.
- 작업별 예산: 작업 하나만 따로 돌린 시간(T1 67초 · T2 81초 · T3 116초)의 2.1배로 정했다.
- 예산 밖의 준비: 첫 실행은 CLI 두 버전을 받는다. 게이트 전에 `node scripts/opencode-cli.mjs`로 받아 둔다.
- 줄인 방법: 앞 handoff의 실제 CLI 시험은 코드 실행과 버전에 닿는 넷(`mcp` · `mcp-late` · `permission` · `screen`)만 게이트에 두었다. 나머지는 라운드마다 한 번 돌린다(아래).
- 넘치면: `mcp-late`를 CI의 Windows workflow로 옮긴다. 시험이나 핵심 자리를 없애지 않는다.
- 결과 파일은 설계 커밋에 넣지 않는다 — 구현 게이트가 정본이다.

### gate.json

[`gate.json`](gate.json)이 정본이다 — `base` `26bacca0` · 보호 49(새 6 + 0374 9 + 0373 6 + 0372 9 + 0378 5 + 0371 7 + 0370 5 + 0359 1 + 0340 1) · pair 8 · 핵심 자리 20 · 등록 변이 7 · 동치 0 · 작업 3.

- 현재 코드에는 앞 handoff가 만들 파일(`mcp.ts` 등)이 없어 `--dry-run`이 핵심 자리를 다 찾지 못한다. 참조 구현을 붙인 트리에서 읽었다 — pair 8 · 핵심 자리 20 · 변이 79.
- 작업마다 `--task T1`처럼 따로 돌릴 수 있다. T1 → T3의 순서면 앞의 작업이 뒤의 작업을 기다리지 않는다.

### 그 밖의 gate

- 적용할 하위 가이드: `app/AGENTS.md §better-sqlite3 ABI · 제약 환경 게이트 가이드`. 게이트는 `node node_modules/vitest/vitest.mjs run` · `node --test` · `node scripts/opencode-cli.mjs`만 쓴다.
- 구현 마지막에 한 번: `node scripts/opencode-cli.mjs scripts/e2e/opencode-v2-`로 0370 ~ 0374 · 0378의 실제 CLI 시험까지 돌린다(약 3분). CI의 Windows workflow도 돌린다.
- 화면의 시험 전체도 한 번 — `node node_modules/vitest/vitest.mjs run src/renderer src/shared`. "소스"를 만드는 코드는 Claude의 화면도 쓴다.
- 전체 게이트 PASS + `npm run lint && npm run typecheck` + `node scripts/check-ui-thread.mjs` · `node scripts/check-test-budgets.mjs` · `node scripts/check-doc-inventory.mjs --check`.
- 사람 실기: 없음. 실제 모델이 웹 페이지를 읽는지는 '전환'의 Windows 실기에서 본다(0369 §7).

## READY self-review

- [x] Decision Ledger가 0369 ~ 0374의 결정(번호 그대로)과 이번 결정 D-601 ~ D-610을 담았고, 조건절을 다르게 풀지 않았다.
- [x] Part I만 읽어도 완료 상태가 이해되고, 각 핵심 동작이 AC와 Technical Design에 연결된다.
- [x] AS-IS와 TO-BE가 같은 축으로 있고, Delta의 각 변경이 파일과 V에 추적된다.
- [x] 수치 · 전칭 표현 · 외부 규약 · 문서 앵커 · 기존 시험 인용을 실측했다. 재지 않은 것은 §6과 §10 선언 경계에 적었다.
- [x] AC 10건이 실행 가능한 동작 기준 · 시험 · 도달 경로를 가진다.
- [x] Baseline V의 노드 10개에 같은 레벨 pair가 있고, 앞 handoff의 노드는 `REGRESSION` pair 둘이 맡는다. INHERITED 노드는 없다.
- [x] **보호 시험 원본 6개가 `tests/`에 있고 현재 코드에서 실패한다**(설계 커밋에 사본 없음). 0370 ~ 0374의 참조 구현만 붙인 트리에서 새 시험 34건 가운데 21건이 실패한다. 통과한 13건은 CLI가 이미 지키는 것이다(§7).
- [x] §10 census 넷이 미분류 0이고, 핵심 자리 20곳에 원문 인용과 좁은 oracle이 있고, 규칙 칸의 분기마다 UT 입력이 있다.
- [x] **시간 분배 합 234초 ≤ 600초**이고 `gate.mjs 0375 --dry-run`이 참조 구현을 붙인 트리에서 형식 오류 없이 읽는다.
- [x] 선언 경계는 잰 것과 재지 않은 것을 갈라 적었다. 열린 입력을 판정하는 것은 하나이고, 모르는 것은 거절한다.
- [x] 공통 계약의 변경은 없다. 되돌리기 어려운 결정도 없다.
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
