# Plan — 0371-opencode-v2-channel

> 절차 정본은 [`handoff-plan/SKILL.md`](../../../.agents/skills/handoff-plan/SKILL.md), 협업/상태 머신은 [`docs/handoff/AGENTS.md`](../AGENTS.md).
> **문서 순서가 계약이다: Part I Product & UX Contract → Part II Technical Design.**

## 메타

| 항목 | 값 |
|---|---|
| slug | `0371-opencode-v2-channel` |
| 작성자 | Claude Code |
| 일자 | 2026-12-30 |
| 매핑 | [0369](../0369-opencode-v2-replacement/plan.md) §11의 순서 2 "채널과 권한". 앞은 [0370 서버](../0370-opencode-v2-server/plan.md), 다음은 '목록과 MCP' · '이력과 저장소' · '화면'이다 |
| 상태 | READY — **0370이 PASS한 뒤에 구현을 시작한다** |
| V mode | `Baseline V` |
| 기준 V | `none` — 0370의 V1은 아직 구현 전이라 상속하지 않는다. 그 보호 시험을 `REGRESSION` pair로 다시 돌린다 |
| 이번 V revision | `V1` |
| 유효 V | `V1` |
| gate | [`gate.json`](gate.json) · 보호 시험 [`tests/`](tests/) 9파일 + 0370의 5파일 + 0340의 1파일 · 시간 예산 600초(사용자 PC) |
| 구현 주체 | **Claude** — 의존성 교체(비기능). 사용자가 바꿀 수 있다 |

# Part I — Product & UX Contract

## 1. Context / 목표

- 해결하려는 문제: 앱이 OpenCode와 대화하는 코드(채널 · 승인 · 이벤트 변환)는 1.x 전용이다. 1.x에서는 앱이 대화에 "모두 묻기" 규칙을 넣어 **사용자가 금지한 명령까지 묻거나 자동으로 실행한다**(§8 표 A).
- 완료 후 달라지는 것: 2.x 서버와 대화하는 모듈 13개가 `app/src/agent/adapters/opencode/v2/`에 생긴다. **앱은 '전환' handoff까지 지금의 1.x로 돈다.** 지금 앱에서 바로 달라지는 것은 하나다 — Windows에서 로그아웃하거나 PC를 끌 때도 앱 종료를 시작한다.
- 성공을 사용자 관점에서 한 문장으로: 전환한 뒤에는 OpenCode 2.x와의 대화가 지금처럼 이어지고, 금지한 것은 묻지도 실행하지도 않으며, 대화나 앱을 끝내면 뒤에서 도는 작업이 남지 않는다.

## 2. 사용자 의도 / 요구 출처

| 구분 | 내용 | 출처 |
|---|---|---|
| 명시 요구 | "opencode: 2.x 대체" · "첨부 md의 1단계까지만 적용이 목표" | 사용자 턴 1(2026-12-29) |
| 명시 요구 | "opencode 결함은 2.x업데이트 하면서 고칠 것이다." — 금지한 명령이 실행되는 결함 | 사용자 턴 4 |
| 명시 요구 | "채널과 권한 plan 이어서 작성해줘" | 사용자 턴 6 |
| 명시 요구 | 새로 생긴 도구는 끈다 · 할 일 패널을 유지한다 · 설정을 바꾸면 답변 중에도 바로 적용한다 · 권한 규칙과 지시문이 터미널에 영향을 주지 않는다 | 첨부 설계의 요구 19 · 20 · 21 · 22 |
| 추론 의도 | 지금 되는 것은 전환 뒤에도 같게 한다. 달라지는 것은 §5에 모두 적는다 — 추론 | "2.x 대체"는 기능을 바꾸라는 말이 아니다 |

## 3. Decision Ledger

D-001 ~ D-013은 0369 §3, D-101 ~ D-105는 0370 §3의 번호 그대로다. 이 handoff에 닿는 것만 옮겼다. D-201부터가 여기서 정한 것이다.

| ID | 결정 | 이유/조건 | 출처 | 상태 | 대체 관계 |
|---|---|---|---|---|---|
| D-001 | 2.x만 지원한다. 클라이언트는 `@opencode/client`를 정확한 버전으로 고정한다 | 요구 1·2·3 | 0369 D-001 | ACTIVE | — |
| D-004 | 서버는 앱을 끝낼 때까지 켜 두고, 쉬는 폴더만 60초 뒤에 닫는다 | 요구 16·18. 대화를 끝내도 서버는 남으므로 하위 작업을 채널이 직접 멈춰야 한다 | 0369 D-004 | ACTIVE | — |
| D-008 | 권한 규칙이 터미널에 영향을 주지 않게 한다. OpenCode 플러그인을 두지 않는다 | 요구 22. 대화에 권한 규칙을 저장하지 않는다 | 0369 D-008 | ACTIVE | — |
| D-009 | OpenCode CLI와의 동시 운영은 고려하지 않는다 | 사용자 결정 | 0369 D-009 | ACTIVE | — |
| D-010 | 금지한 명령이 실행되는 결함은 2.x 교체에서 고친다 | 1.x 코드는 고치지 않는다. **이 handoff가 고치는 자리다** | 0369 D-010 | ACTIVE | — |
| D-011 | Windows 확인은 GitHub Actions의 Windows 러너로 한다 | 배포 타깃이 Windows다 | 0369 D-011 | ACTIVE | — |
| D-012 | 지원하는 가장 낮은 버전은 2.4.6이다 | 실제 CLI 시험을 2.4.6과 고정 버전에서 모두 돌린다 | 0369 D-012 | ACTIVE | — |
| D-013 | 모든 대화에 같은 지시문은 서버 설정의 `instructions`로 넘긴다 | 대화에 넣으면 터미널에 남는다. 파일은 앱 데이터 폴더에 둔다 | 0369 D-013 | ACTIVE | — |
| D-101 | 새 모듈을 앱에 연결하지 않는다. 배치 규칙에 `staged`로 등록하고 '전환'이 등록을 지운다 | 0370과 같은 이유 | 0370 D-101 | ACTIVE | — |
| D-102 | 기다리는 시간의 상한 — 서버 시작 15초 · 폴더 준비 30초 · 침묵 45초 · 되살리기 30초 | 끝낼 때의 값만 D-207이 바꾼다 | 0370 D-102 | ACTIVE(일부) | 끝낼 때 1초 → D-207 |
| D-201 | 한 번에 보내는 입력이 둘 이상이면 모두 `steer`로 넣고 마지막에만 실행을 시작한다. 하나면 `queue`로 넣는다 | 모두 `queue`면 입력마다 모델을 따로 부른다(셋이면 3번). `queue` 하나는 도는 답변에 섞이지 않는다 | 실측 | ACTIVE | 첨부 설계의 "항상 `queue`"를 바꿈 |
| D-202 | 넘긴 입력의 결말은 서버의 알림으로만 정한다. 멈출 때는 도는 것과 남은 것이 세 번 연달아 없을 때까지 되풀이하고 5초를 넘기면 채널을 닫는다 | 서버는 없는 입력을 빼라고 해도 성공이라고 답한다. 한 번만 멈추면 넘기던 입력이 남는다(60번에 12~14번) | 실측 | ACTIVE | — |
| D-203 | 답변 중에 정책이 풀리면 하위 작업까지 멈춘다. 앱의 정책 파일은 다음 질문 앞에서만 되돌리고 5초까지 기다린다 | 되돌리면서 답변을 이어 가면 서버가 다시 읽기 전의 명령이 묻지 않고 실행된다(24번에 6번) | 실측 | ACTIVE | — |
| D-204 | 승인에는 `once`와 `reject`로만 답한다. "이 세션 동안 허용"은 앱의 목록이 대신 답한다. 이유는 뺀 MCP를 거부할 때만 붙인다 | `always`는 서버의 DB에 프로젝트 단위로 남는다. 이유를 붙이면 모델이 이어서 답한다 | 첨부 설계 · 실측 | ACTIVE | — |
| D-205 | 이 대화의 하위 작업은 `subagent` 도구가 띄운 세션뿐이다 | 도구가 적은 세션 번호를 모두 믿으면, 다른 대화의 번호를 적은 플러그인 도구 하나로 그 대화의 승인에 답하고 그 대화를 멈춘다 | 설계 · 시험 | ACTIVE | — |
| D-206 | 앱의 지시문을 둘로 나눈다. 모든 대화에 같은 것은 서버 설정(D-013), 대화마다 다른 것은 답변이 도는 동안에만 그 대화에 둔다 | 요구 22. 2.x에서 대화마다 다른 지시문을 넣는 길은 대화에 저장하는 것뿐이다 | 첨부 설계 · 0369 D-013 | ACTIVE | — |
| D-207 | 앱을 끌 때 대화 1.0초 · 서버 0.8초 · 강제 종료 1.0초, 모두 2.8초 안에 끝낸다 | 셸은 에이전트 호스트를 3초까지만 기다린다(`host-supervisor.ts:12`) | 설계 · 실측 | ACTIVE | D-102의 "끝낼 때 1초 뒤 강제 종료" |
| D-208 | Windows에서 로그아웃하거나 PC를 끌 때(`session-end`) 앱 종료를 시작한다. OS의 종료를 막지는 않는다 | 그때는 `before-quit`이 오지 않는다(Electron 문서). 종료를 늦추는 방법(`query-session-end`)은 데이터를 잃을 때만 쓰라고 되어 있고, 정리하지 못한 대화는 다음 질문 때 정리한다(AC19) | 설계 | ACTIVE | — |
| D-209 | 켜는 내장 도구는 이름 13개로 고정하고 코드 실행(`execute`)은 금지한다 | 요구 19. 서버에 새로 생기는 도구는 저절로 꺼진다 | 첨부 설계 · 실측 | ACTIVE | — |
| D-210 | 끊겼다 이어지면 서버에 저장된 대화를 다시 읽어 잇는다 | 지난 이벤트를 다시 보내 주는 API가 없다(`experimental.session.log`도 지난 것은 보내지 않는다) | 실측 | ACTIVE | — |
| D-211 | 답변을 멈춰도 하위 작업은 계속 돈다. 대화를 끝낼 때 모두 멈춘다 | 첨부 설계가 정한 동작이다. 1.x는 함께 멈춘다. 하위 작업을 멈추는 방법을 더할지는 0369 O-7로 물었고, 더하면 여기에 ΔV를 더한다 | 첨부 설계 | ACTIVE | — |

### 갱신 메모

- 추가: D-201 ~ D-211.
- 변경: 0370 D-102의 값 하나를 D-207이 바꾼다. 서버 시작 · 폴더 · 침묵 · 되살리기의 값은 그대로다.
- 유지: D-001 · D-004 · D-008 ~ D-013 · D-101.
- `ACTIVE 결정 ↔ AC` 대조: D-001·D-012 ↔ 실제 CLI 시험 전부 · D-004 ↔ AC18 · D-008 ↔ AC16 · D-010 ↔ AC10 · D-011 ↔ §19 · D-013·D-206 ↔ AC16·AC25 · D-101 ↔ AC25 · D-102 ↔ AC25 · D-201 ↔ AC1 · D-202 ↔ AC17·AC22 · D-203 ↔ AC14 · D-204 ↔ AC11·AC13 · D-205 ↔ AC12 · D-207 ↔ AC18·AC24 · D-208 ↔ AC24 · D-209 ↔ AC15 · D-210 ↔ AC21 · D-211 ↔ AC18(끝내기) · VP-07(멈춤). D-009는 비범위(§6)다. **충돌 0**.

## 4. 요구 비판적 검토

| 질문 | 판단 | 근거 |
|---|---|---|
| 증상이 아니라 원인을 겨냥하는가 | 예 | 금지가 무시되는 원인은 앱이 대화마다 넣는 `*: ask` 규칙이다(`v1/channel.ts:406`). 2.x에서는 대화에 규칙을 넣지 않고 서버의 정책으로 묻게 한다 |
| 이미 되는 기능인가 | 일부 | "이 세션 동안 허용"의 목록은 앱에 이미 있다(`features/approvals/coordinator.ts`). 1.x가 다른 대화에도 적용된 것은 서버에 `always`로 답해서다(`v1/approval.ts:57`) |
| 더 작은 해법이 있는가 | 없다 | 1.x 채널은 메시지 상태로 시작과 끝을 추측한다(`v1/activity.ts` · `v1/acp-signals.ts`). 2.x는 이벤트로 알려 주고 부르는 API가 모두 달라, 고쳐 쓰면 두 방식이 한 파일에 섞인다 |
| 요구/첨부 자료가 코드와 맞는가 | 대체로 맞다. 다른 점은 §8 표 C | 실측 |
| 기존 결정·규칙과 충돌하는가 | §16의 결정을 바꾼다. 바뀌는 것은 '전환'이 ADR로 적는다 | §16 |

- 사용자에게 올릴 결정: 여기에는 없다. 하위 작업을 멈추는 방법(O-7)과 2.7.0에서 사라진 웹 가져오기(O-6)는 0369 §3에서 묻는다. O-7로 방법을 더하면 이 계약에 ΔV를 더하고(D-211), O-6은 이 계약을 바꾸지 않는다.
- 측정으로 닫은 사실: 넘긴 입력을 빼는 방법 · 하위 작업을 멈추는 방법 · 정책이 풀렸을 때의 순서 · 끊긴 뒤 이어 읽는 방법 · 지시문이 남는 조건(§8 표 B).

## 5. 동작 / 사용자 흐름

```text
질문을 보낸다
  │  첫 질문이면 서버와 폴더를 열고(0370) 대화를 만든다
  ▼
고른 모델 · 변형 · 에이전트 ── 목록에 없음 ─────▶ 보내지 않고 입력란으로 돌려준다
  ▼
정책 ── 앱의 정책 파일이 지워짐 ─▶ 되돌리고 서버가 다시 읽기를 기다린다(5초까지)
  │  └─ 그래도 풀려 있음 ───────────────────────▶ 보내지 않고 어느 파일인지 알린다
  ▼
넘긴다 ── 답변에 들어가지 못함 ──────────────────▶ 아래 "넘긴 입력의 결말"
  ▼
답변(본문 · 도구)
  ├─ 도구가 승인을 기다림 ─ 금지한 것은 서버가 묻지 않고 거절한다
  │                       ─ 나머지는 자동 수락이면 바로 허용하고, 아니면 사용자에게 묻는다
  ├─ 정책이 풀림 ─────────▶ 하위 작업까지 멈추고 어느 파일인지 알린다
  └─ 끝 ── 하위 작업 · 백그라운드 명령이 남음 ─▶ 결과가 오면 서버가 스스로 이어서 답한다
        └─ 모두 끝남 ─▶ 대화에서 앱의 지시문을 뺀다
```

### 상태와 전이

**지금(1.x)과 같게 보이는 것이 기준이다.** 달라지는 줄에는 "달라짐"을 적었다.

| 시작 상태 | 일어난 일 | 시스템 동작 | 보이는 결과 |
|---|---|---|---|
| 대화 없음 | 첫 질문 | 서버와 폴더를 열고 대화를 만든 뒤 넘긴다 | 기다리는 단계(서버 → 프로젝트 → 대화 → MCP → 보냄 → 모델)와 답 |
| 답변 중 | 질문을 더 보냄 | 앱이 보관했다가 답변이 끝나면 합쳐서 넘긴다(0250 D-001) | 답변 뒤에 이어서 답한다 |
| 답변 중 | 도구가 승인을 기다림 | 금지한 것은 서버가 거절한다. 나머지만 앱에 묻는다 | **달라짐(D-010)** — 금지한 것은 승인 창도 자동 실행도 없다 |
| 승인을 기다림 | 허용 · 이 세션 동안 허용 | 서버에는 이번 한 번만 허용한다. "이 세션 동안"은 앱이 기억한다 | **달라짐** — 다른 대화에서는 다시 묻는다 |
| 승인을 기다림 | 거부 | 명령을 실행하지 않고 그 답변을 끝낸다. 한 번에 부른 다른 도구의 요청도 함께 거절된다 | 답변이 멈춘다. 기다리던 질문은 이어서 답한다 |
| 답변 중 | 멈춤 | 이 대화의 답변과 넘긴 입력을 없앤다 | 받은 데까지 보인다. 답하지 않은 질문은 입력란으로 돌아온다 |
| 답변 중이고 하위 작업도 도는 중 | 멈춤 | 답변만 멈춘다. 하위 작업은 끝까지 돌고, 서버가 그 결과에 스스로 답한다 | **달라짐** — 1.x는 하위 작업도 함께 멈춘다(0369 O-7) |
| 답변은 끝나고 하위 작업만 도는 중 | 질문을 보냄 | 바로 답한다. 하위 작업은 계속 돈다 | **달라짐** — 1.x는 하위 작업이 끝나야 답변이 끝난다. 2.x에서는 이때 멈춤 버튼이 보이지 않아, 하위 작업을 멈추려면 그 대화를 지우거나 앱을 꺼야 한다(0369 O-7) |
| 답변 중 | 정책이 풀림(모델이 프로젝트 설정을 고치는 등) | 앱의 정책 파일이 있으면 아무 일도 없다 — 앱의 정책이 이긴다 | 다음 명령도 묻는다 |
| 답변 중 | 앱의 정책 파일까지 지워짐 | 하위 작업까지 멈춘다 | "OpenCode 설정이 명령을 묻지 않고 실행하도록 바뀌어 멈췄습니다"와 파일 이름. 다음 질문은 파일을 되돌린 뒤 답한다 |
| 답변 중 | 이벤트 연결이 끊김 | 대화를 다시 읽어 잇는다 | **달라짐** — 1.x는 그 대화가 실패한다. 2.x는 글 · 승인 요청 · 끝이 온 순서대로 한 번씩 이어진다 |
| 답변 중 | 서버가 끝남 | 답변을 실패로 끝내고 채널을 닫는다 | 실패 문구. 다음 질문은 새 서버에서 같은 대화로 답한다 |
| 답변 중 | 제공자가 거절(401 등) | 분류한 문구로 실패시킨다. 채널은 남긴다 | 정해진 문구. 제공자의 원문은 보이지 않는다 |
| 쉬는 중 | 하위 작업 · 백그라운드 명령의 결과가 옴 | 서버가 스스로 답변을 시작한다 | 결과와 이어지는 답 |
| 앱이 비정상 종료한 대화 | 다음 질문 | 남은 입력과 하위 작업을 없앤 뒤 넘긴다 | 새 질문에만 답한다. 끊긴 명령은 다시 실행하지 않는다 |
| 어느 상태든 | 대화를 지움 · 앱이 대화를 닫음 · 앱을 끔 | 하위 작업과 백그라운드 명령까지 모두 멈춘 뒤에 닫는다 | 남는 작업이 없다. 앱을 끄면 3초 안에 서버까지 없어진다 |

**넘긴 입력의 결말** — 아래 가운데 하나로 끝난다. 앞 입력과 함께 넘긴 묶음은 한 결말을 함께 갖는다.

| 넘긴 뒤 일어난 일 | 결말 | 보이는 결과 |
|---|---|---|
| 답변에 들어감 | 답한다 | 질문과 답 |
| 서버가 거절함(없는 이름 · 읽을 수 없는 파일) | `retry` — 묶음의 나머지를 서버에서 뺀 뒤 돌려준다 | 이유와 함께 입력란으로 돌아온다 |
| 들어가기 전에 멈춤 · 정책이 풀려 멈춤 · 답변이 시작하지 못하고 실패함 | `retry` — 서버가 뺐다고 알린 뒤에 돌려준다 | 〃 |
| 앞 답변이 거부로 끝남 | 뺐다가 같은 번호로 다시 넣는다 | 이어서 답한다 |
| 넘기기 전에 서버가 끝남 | `restart` — 새 서버에서 같은 대화로 한 번 보낸다 | 이어서 답한다 |
| 넘긴 뒤 서버가 끝나거나 보내던 요청이 끊김 | `failed` — 답했는지 알 수 없어 다시 보내지 않는다(0262 D-027) | 실패로 보인다. 다음 질문은 새 채널에서 답한다 |

### 파생 UX / 엣지케이스

- 슬래시 명령이 `agent`나 `model`을 정해 두었으면 서버가 대화의 에이전트와 모델을 바꾼다. 다음 질문 앞에서 사용자가 고른 것으로 되돌린다.
- 이미지를 받지 못하는 게이트웨이에 이미지를 보내면 400으로 실패하고, **그 이미지가 대화에 남아 다음 글 질문도 실패한다**(실측). 모델 설정에 `modalities.input: ['text']`가 있으면 서버가 이미지를 뺀다. 설정이 없는 모델에 넣는 일은 `limit`을 넣는 자리(0369 C-04)와 같아 '목록과 MCP'가 한다.
- 첫 질문을 대화를 만든 직후에 멈추면 빈 대화가 하나 남을 수 있다. 지금과 같다.
- 답변의 끝을 알린 뒤에도 하위 작업이 돌고 있으면 앱은 그 대화를 닫지 않고 기다린다(지금과 같다).

## 6. 범위 / 비범위

- **범위**: 2.x의 대화 만들기 · 이어 쓰기 · 복구, 질문 · 명령 · 스킬 · 첨부, 승인 · 질문 창, 멈춤 · 끝내기, 이벤트 → 앱의 내용, 하위 작업 · 백그라운드 명령, 끊긴 뒤 잇기, 정책 확인, 지시문, 한 번 쓰는 요청(제목), 앱 종료의 순서.
- **비범위**: 앱에 연결하기('전환') · 2.x CLI와의 동시 운영(D-009) · 대화 분기(지금 OpenCode에 없다) · 하위 작업을 멈추는 방법 더하기(0369 O-7) · 2.7.0의 `execute` 지원(0369 O-6).

| 미룬 항목 | 맡는 곳 | 이 handoff가 남긴 자리 |
|---|---|---|
| 모델 · 에이전트 · 명령 · 플러그인 목록, MCP의 연결 · 해제 · `@` 지정 | 목록과 MCP | `OpenCodeConnection.mcp`(없으면 MCP 없이 넘긴다) · `TurnRequest.modelOptions` |
| `limit` · `modalities`를 적지 않은 모델의 설정 넣기 | 목록과 MCP | `server-profile.ts`의 `serverConfig` |
| 대화 이력 읽기 · 앱의 사본과 맞추기 | 이력과 저장소 | 채널은 `recovery`를 받아 쓰기만 한다 |
| 편집 · 질문 · 할 일 결과의 카드 | 화면 | 도구의 이름과 내용을 1.x와 같은 이름으로 낸다(`tools.ts`) |
| 1.x 코드 삭제 · `index.ts` 교체 · Windows 실기 · 릴리스 노트 | 전환 | `staged` 등록 |

## 7. Requirements / Acceptance — `R ↔ AT`

실제 CLI 시험은 2.4.6과 고정 버전(2.6.7)에서 한 벌씩 돈다. 모델은 시험이 띄운 이 PC의 모의 서버다.

| R | AT / AC | 동작 기준 (Given / When / Then) | 보호 시험 원본 → 사본 | 프로덕션 도달 경로 |
|---|---|---|---|---|
| R-01 | AC1 | 질문은 삽입 → 시작 → 내용 → 끝의 순서로 온다. **같은 질문을 두 번 보내도 한 번만 묻는다**(모델 호출 1회). 답변 중에 보낸 질문은 그 답변이 끝난 뒤에 이어서 답한다. **앞 입력과 본 질문은 한 번에 답한다** | AT-01 · ST-01 | `sendMessage` → `prompts.prompt` → `hand` → `session.prompt` → 이벤트 |
| R-01 | AC2 | 도구는 앱의 이름(`Bash` · `Write` …)으로 온다. 파일 쓰기는 한 번 묻는다 | AT-01 | `session.tool.*` → `events.ts` · `tools.ts` |
| R-01 | AC3 | 제공자가 401로 거절하면 정해진 문구로 실패하고 **제공자의 원문은 내보내지 않는다**. 다음 질문은 받는다. 없는 모델은 보내지 않고 돌려준다 | AT-01 | `execution.failed` → `classifyOpenCodeError` · `openCodeChanges` |
| R-01 | AC4 | `/이름`이 명령이면 명령, 스킬이면 스킬로 실행한다. 모르는 이름이면 글로 보낸다 | AT-01 | `openCodeInputs` |
| R-01 | AC5 | 첨부한 파일과 이미지를 모델에 넘긴다. 읽을 수 없는 파일이면 질문을 돌려준다 | AT-01 | `files` → `session.prompt` |
| R-01 | AC6 | 쓰던 대화를 열면 앞의 내용이 이어지고 **고른 모델 · 변형 · 에이전트로 답한다** | AT-01 · ST-01 | `prepare` → `switchAgent` · `switchModel` |
| R-01 | AC7 | 보관한 대화로 복구하면 앞의 내용을 함께 넘기고 화면에는 질문만 보인다 | AT-01 | `recovery` → `recoveredPrompt` |
| R-01 | AC8 | 모델이 묻는 질문에 답하면 이어서 하고, 답하지 않으면 멈춘다 | AT-01 | `form.created` → `OpenCodeApprovals.form` |
| R-01 | AC9 | 쓴 토큰과 문맥 한도를 알린다. 한 번 쓰는 요청은 대화를 남기지 않는다 | AT-01 | `answer.usage` · `adapter.complete` |
| R-02 | AC10 | **사용자가 금지한 것은 묻지 않고 거절한다** — 명령 · 도구 · 폴더 밖 · 엔진 설정의 금지 · `plan`의 파일 수정. 사용자가 적은 지시문 파일도 지킨다 | AT-02 | 서버의 규칙. 대화에는 규칙을 넣지 않는다 |
| R-02 | AC11 | **거부하면 명령을 실행하지 않고 답변이 끝난다. 기다리던 질문은 이어서 답한다.** 승인을 기다리는 중에 멈추면 실행하지 않고 다음 질문을 받는다. **멈춘 답변의 요청에는 허용으로 답하지 않는다** | AT-02 · ST-01 | `permission.asked` → `permission.reply` · `leftover` |
| R-02 | AC12 | 하위 작업의 승인은 그 작업의 세션으로 묻고, 거부하면 그 작업만 멈춘다. **다른 대화의 요청에는 답하지 않는다** | AT-02 · UT | `adopt` → `handle` |
| R-02 | AC13 | **"이 세션 동안 허용"은 서버에 남지 않아 다른 대화에서는 다시 묻는다.** 자동 수락이면 묻지 않고, 끄면 바로 다시 묻는다. **이번 질문에서 뺀 MCP의 도구는 자동 수락이어도 거절한다** | AT-02 · ST-01 · UT | `approval.ts` · `mcp-exclusion.ts` |
| R-02 | AC14 | 모델이 답변 중에 프로젝트 설정으로 정책을 풀어도 다음 명령을 묻는다. **정책이 실제로 풀렸으면 질문을 보내지 않고, 답변 중이면 멈춘다.** 앱의 정책 파일이 지워졌으면 다음 질문 앞에서 되돌리고, 사용자의 파일이면 어느 파일인지 알린다 | AT-02 · ST-01 | `config.updated` → `recheck` · `hand` → `policy.restore` |
| R-02 | AC15 | **모델에 보이는 내장 도구는 켠 목록과 같다**(2.4.6 · 고정 버전) | AT-02 | `serverConfig` → `plugins` |
| R-02 | AC16 | 앱의 지시문을 답변에 쓴다. **답변이 모두 끝나면 대화에 권한 규칙도 지시문도 남지 않는다** | AT-02 · ST-01 · IT-02 | `place` · `clear` · 서버 설정의 `instructions` |
| R-03 | AC17 | **언제 멈춰도 남는 답변이 없고, 답하지 않은 질문은 돌려준다.** 채널은 다음 질문을 받는다 | AT-03 · ST-01 | `stop` → `settle` |
| R-03 | AC18 | 하위 작업이 명령을 실행하는 중에 **대화를 끝내면 하위 작업과 백그라운드 명령까지 모두 없어진다.** 다음에 켠 OpenCode도 이어 하지 않는다. 앱을 끄면 셸이 기다리는 3초 안에 서버까지 없어진다 | AT-03 · ST-01 | `end` → `settle(true)` · `adapter.close` |
| R-03 | AC19 | 앱이나 서버가 비정상 종료한 대화에 질문하면 그 질문에만 답하고 끊긴 명령을 다시 실행하지 않는다 | AT-03 | `prepare` → `resume` |
| R-03 | AC20 | 하위 작업 · 백그라운드 명령의 결과가 오면 스스로 답한다. 실패한 작업의 원문은 내보내지 않는다 | AT-03 · IT-01 | `session.synthetic` → `enter` |
| R-03 | AC21 | 이벤트 연결이 끊겼다 이어지면 **끊긴 사이의 글 · 승인 요청 · 끝을 온 순서대로 한 번씩 잇는다** | AT-03 · ST-01 | `resync` → `recover` |
| SD-01 | AC22 | **넘긴 입력은 답하거나, 돌려주거나, 실패로 알리는 것 가운데 하나로 끝난다**(§5의 표). **앞 답변의 늦은 끝이 새 답변을 닫지 않는다**(0364 §10의 ①~③) | ST-01 | `hand` → `giveBack` · `resend` · `finish` |
| AR-01 | AC23 | 앱의 세션 처리기에 이어도 같다 — 첫 질문에서 대화를 만들고, 서버가 끝난 뒤의 질문은 새 서버에서 같은 대화로 한 번만 답한다 | IT-01 | `openAcpChannel` → 세션 처리기 |
| AR-02 | AC24 | 앱 종료는 도는 답변을 멈추고 서버를 닫은 뒤에 끝난다. Windows에서 로그아웃하거나 끌 때도 같은 종료를 시작한다 | IT-02 · UT | `prepareShutdown` → `registry.close` · `session-end` |
| AR-03 | AC25 | 지금 앱은 1.x로 돈다 — 새 모듈은 `staged`로만 등록한다. Claude와 1.x가 받는 지시문은 그대로이고 0370의 서버 계약도 그대로다 | IT-03 · ST-02 · UT | `check-ui-thread` · `systemPromptAppend` |

| 이름 | 보호 시험 원본(`tests/`) | 사본(`app/`) |
|---|---|---|
| AT-01 | `opencode-v2-port.cli.integration.test.ts` | `scripts/e2e/` |
| AT-02 | `opencode-v2-permission.cli.integration.test.ts` | `scripts/e2e/` |
| AT-03 | `opencode-v2-lifecycle.cli.integration.test.ts` | `scripts/e2e/` |
| ST-01 | `channel.contract.test.ts` | `src/agent/adapters/opencode/v2/` |
| IT-01 | `opencode-v2-runtime.contract.test.ts` | `src/agent/app/chat-turn/` |
| IT-02 | `opencode-v2-wiring.contract.test.ts` | `src/agent/app/agent-host/` |
| fixture | `opencode-v2-channel.testfixture.ts` | `scripts/e2e/` |
| fixture | `fake-server.testfixture.ts` · `conversation.testfixture.ts` | `src/agent/adapters/opencode/v2/` |
| ST-02 · IT-03 | 0370의 5파일 · 0340의 `execution-layout.test.mjs` | 0370 · 0340 그대로 |

0369 §7의 조건 열한 개는 1 → AC1~AC9, 2 → AC1, 3 → AC10, 4·5 → AC14, 6 → AC13, 7 → AC15, 8 → AC18·AC24, 9 → AC16, 10 → AC22, 11 → AC19로 옮겼다. 1.x에서 옮겨 온 대화의 금지와 그때의 최신 CLI가 보여 주는 도구 목록은 '전환'의 조건 5로 옮겼다.

### AC 검증 주의사항

- "실행하지 않는다"는 시험이 만든 파일이 생기지 않은 것과 모델이 거절을 받은 것으로 함께 본다. 알림이 없는 것만으로 통과시키지 않는다.
- AC17은 보낸 뒤 0~46 ms의 24시점에 멈춘다. 절반은 멈추기를 기다리지 않고 바로 다음 질문을 보낸다. 서버에 도는 답변과 남은 입력이 없는 것은 앱이 아니라 서버의 API로 읽는다.
- AC18의 "다음에 켠 OpenCode"는 같은 홈 폴더에서 새로 띄운 서버다. 그 폴더를 열고 0.5초 동안 도는 답변도 모델 호출도 없는지 본다.
- AC21은 서버와 앱 사이의 연결을 시험이 끊고, 끊긴 사이에 글 · 승인 요청 · 끝이 지나가게 한다.
- AC13의 뺀 MCP, AC10의 MCP 금지, 문맥 압축은 실제 CLI가 아니라 ST · UT로 본다. MCP를 붙이는 코드가 '목록과 MCP'에 있다. 금지한 MCP 도구가 모델에 보이지 않고 불러도 실행되지 않는 것은 설계 때 쟀다(§8 표 B).

## 7-A. V / Trace Matrix

- V mode 판정: Baseline V — 2.x 채널의 V는 처음이다. 앞 handoff의 규칙을 바꾸는 노드는 CHANGED로 적고 기준선을 단다.
- 기준 V 상속 근거: 0340의 배치 규칙 @`5872c835`. 0370은 구현 전이라 상속하지 않고 그 보호 시험을 다시 돌린다.
- `SUPERSEDED`로 분해한 pair: 해당 없음.

### Node registry

| Node | 레벨 | 계약 / 본문 절 | provenance | 기준선 출처 / 대체 node |
|---|---|---|---|---|
| R-01 | R | 대화 — 질문에서 답까지(AC1 ~ AC9) | NEW | — |
| R-02 | R | 권한 — 금지 · 승인 · 정책 · 도구 · 지시문(AC10 ~ AC16) | NEW | — |
| R-03 | R | 끝 — 멈춤 · 끝내기 · 비정상 종료 · 스스로 하는 답 · 끊김(AC17 ~ AC21) | NEW | — |
| SD-01 | SD | 넘긴 입력의 결말과 답변의 끝(AC22) | NEW | — |
| AR-01 | AR | 채널 ↔ 앱의 세션 처리기(AC23) | NEW | — |
| AR-02 | AR | 앱 종료 → 어댑터가 닫히기를 기다림(AC24) | CHANGED | `bootstrap.ts:855` · `registry.ts:108` @`5872c835` |
| AR-03 | AR | 배치 · import 규칙(AC25) | CHANGED | 0340 AR-01 · 0370 AR-03 |
| MD-01 | MD | 정책 · 승인 · 뺀 MCP · 도구 목록 | NEW | — |
| MD-02 | MD | 세션 — 넘긴 입력 · 멈추기 · 다시 읽기 · 지시문 | NEW | — |
| MD-03 | MD | 이벤트 → 앱의 내용 · 하위 작업 · 오류 | NEW | — |
| MD-04 | MD | 채널 · 어댑터 · 모델과 에이전트 고르기 · 기다리는 단계 | NEW | — |
| MD-05 | MD | 공통 코드 — 지시문 나누기 · 종료 | CHANGED | `builder.ts` · `acp-agent-app.ts` · `tray-residency.ts` @`5872c835` |

### Pair registry

| Pair | left ↔ right | requiredness | production path `start → edges → end` | 시험 (보호 원본 / UT) | 핵심 자리(§10) | 작업 |
|---|---|---|---|---|---|---|
| VP-01 | R-01 · R-02 · R-03 ↔ AT-01 · AT-02 · AT-03 | REQUIRED | 질문 → 서버 → 모델 · 승인 → 끝 → 대화 끝내기 → 앱 종료 | `tests/opencode-v2-{port,permission,lifecycle}.cli.integration.test.ts` — 한 명령으로 함께 돈다 | C1 ~ C15 | T6 |
| VP-02 | SD-01 ↔ ST-01 | REQUIRED | `hand` → 서버의 알림 → 결말 → 답변의 끝 | `tests/channel.contract.test.ts` | C7 ~ C11 · C15 · M5 ~ M7 | T4 |
| VP-03 | AR-01 ↔ IT-01 | REQUIRED | 세션 처리기 → 채널 → 새 채널로 다시 보냄 | `tests/opencode-v2-runtime.contract.test.ts` | M7 | T4 |
| VP-04 | AR-02 ↔ IT-02 | REQUIRED | `prepareShutdown` → `registry.close` → 대화 → 서버 | `tests/opencode-v2-wiring.contract.test.ts` | M8 ~ M11 | T5 |
| VP-05 | AR-03 ↔ IT-03 | REGRESSION | 소스 트리 → 규칙 검사 | 0370 `opencode-v2-boundary.test.mjs` · 0340 `execution-layout.test.mjs` · `check-ui-thread` | — | T6 |
| VP-06 | MD-01 ↔ UT | REQUIRED | 서버의 설정 · 요청 → 판정 → 답 | 구현자 — `policy` · `approval` · `mcp-exclusion` · `server-profile` | C1 ~ C5 · M1 ~ M3 | T1 |
| VP-07 | MD-02 ↔ UT | REQUIRED | 이벤트 · 입력 → 세션 → 서버 호출 · 앱의 신호 | 구현자 — `session` | C6 ~ C14 · M4 · M5 | T3 |
| VP-08 | MD-03 ↔ UT | REQUIRED | 서버 이벤트 → 앱의 내용 | 구현자 — `events` · `text-feed` · `tools` · `errors` · `background` | — | T2 |
| VP-09 | MD-04 ↔ UT | REQUIRED | 앱의 질문 → 서버의 입력 | 구현자 — `channel` · `choice` · `wait-phase` · `adapter` | C15 · M6 ~ M8 | T4 |
| VP-10 | MD-05 ↔ UT | REQUIRED | 지시문 조각 → 둘로 나눔 · 종료 → 기다림 | 구현자 — `builder` · `send.agent-profile` · `acp-agent-app` · `registry` · `bootstrap.shutdown` · `tray-residency` | M10 · M11 | T5 |
| VP-11 | 0370 SD-01 · SD-02 · AR-01 · MD-02 ↔ 0370 ST · IT · UT | REGRESSION | 0370의 production path 그대로 | 0370 `server.lifecycle` · `folders.lifecycle` · `event-stream.contract` · `cli.contract` · UT `server` | M9 | T6 |

`NOT_REQUIRED` 없음. pair의 시험 · 핵심 자리 · 작업은 `gate.json`과 같다(§19). M의 작업은 자리의 것이다.

---

# Part II — Technical Design

> `v2/`와 공통 코드의 좌표는 0370과 이 handoff의 참조 구현([`prototype.patch`](prototype.patch))을 차례로 붙인 트리의 줄이다. `v1/`의 좌표는 `5872c835`다. `v1/` · `v2/`는 `app/src/agent/adapters/opencode/` 아래다.

## 8. Research — 현재 코드와 계약

### 표 A — 1.x 코드와 2.x 서버

| 주제 | 1.x 코드 | 2.x 서버 | 채널이 할 일 |
|---|---|---|---|
| 대화의 권한 | 대화를 만들 때 `*: ask`를 넣는다(`v1/channel.ts:406`). 그 규칙이 사용자의 `deny`를 덮는다 | 규칙을 넣지 않아도 서버 설정의 정책(0370)이 묻게 한다. `deny`는 그대로 듣는다 | 대화에 규칙을 넣지 않는다 |
| 승인의 답 | "이 세션 동안"에 `always`로 답한다(`v1/approval.ts:57`). 그 서버의 모든 대화에 남는다 | `always`는 DB에 프로젝트 단위로 남는다 | `once`와 `reject`만 쓴다 |
| 질문 넣기 | 앞 입력은 `noReply`로 하나씩, 본 질문은 `promptAsync`로(`v1/channel.ts:473-527`) | 대기 목록에 넣고 `delivery`와 `resume`로 언제 답할지 정한다 | 묶음은 `steer`, 하나는 `queue`(D-201) |
| 답변 중의 입력 | 도는 답변에 섞인다 | `queue`면 그 답변이 끝난 뒤에 따로 답한다 | 〃 |
| 시작과 끝 | 메시지와 세션 상태로 추측한다(`v1/activity.ts:148` · `v1/acp-signals.ts`) | `session.execution.*`로 알려 준다 | 이벤트의 때로 앞 답변과 새 답변을 가른다 |
| 멈춤 | 이 대화에 `session.abort` 한 번(`v1/channel.ts:915`). 하위 작업까지 멈춘다 | `session.interrupt`는 그 세션의 답변만 멈춘다. 대기 중인 입력 · 하위 작업 · 백그라운드 명령은 따로 없애야 한다 | 남은 것이 없을 때까지 되풀이한다(D-202) |
| 하위 작업 | 부모의 도구 호출이 결과를 기다린다 | 늘 백그라운드로 돈다. 결과가 오면 서버가 새 답변을 시작한다 | 서버가 넣은 입력과 스스로 한 답변을 앱에 알린다 |
| 지시문 | 질문마다 `system`으로 넘긴다(`v1/channel.ts:458-535`). 남지 않는다 | 서버 설정의 파일이거나, 대화에 저장하는 항목이다 | 둘로 나누고 대화의 것은 뺀다(D-206) |
| 이벤트가 끊김 | 서버를 버리고, 듣던 대화가 모두 실패한다(`v1/session-context.ts:401-416 · 438-442`) | 0370이 다시 잇고 `resync`를 알린다 | 대화를 다시 읽는다(D-210) |
| 한 번 쓰는 요청 | 모두 금지한 임시 대화에 질문을 보낸다(`v1/adapter.ts:267-273`) | `session.generate`가 도구 없이 답한다 | 임시 대화를 만들고 지운다 |
| 앱 종료 | 닫으라고만 하고 기다리지 않는다(`registry.ts:108` · `v1/adapter.ts:125`) | 하위 작업이 도는 채로 닫으면 다음에 켠 서버가 이어서 실행한다(0369 §8) | 대화를 먼저 끝내고 서버를 닫는다 |

### 표 B — 실측

2.4.6과 2.6.7의 결과가 같으면 하나만 적었다. 모델은 이 PC의 모의 서버다.

| 재 본 것 | 결과 | 설계에 준 영향 |
|---|---|---|
| **입력** — 같은 번호로 두 번 보냄 | 모델 호출 1번 | 번호를 앱이 만든다 |
| 입력 셋을 한 번에 보냄 | 모두 `queue`면 모델 호출 3번, 모두 `steer`면 1번 | D-201 |
| 없는 입력 · 이미 답한 입력을 빼라고 함 | 성공이라고 답한다. 실제로 뺐을 때만 `session.inbox.cancelled`가 온다 | D-202 |
| 넘긴 직후에 멈춤(중단하고 빼기를 한 번씩) | 60번 가운데 12~14번 입력이 남아 답변이 다시 시작된다. 없어질 때까지 되풀이하면 60번에 0번 | D-202 |
| 없는 모델 · 변형 · 에이전트 | 받았다가 실행할 때 실패한다. 에이전트는 입력이 들어갔다는 알림도 없다 | 보내기 전에 목록과 대조한다. 시작하지 못한 답변의 입력은 돌려준다 |
| 앞 답변이 401로 실패 · 사용자의 거부로 끝남 | 실패면 서버가 기다리던 입력에 이어서 답한다. **거부면 그대로 남고 아무도 답하지 않는다** | 거부 뒤에는 뺐다가 다시 넣는다 |
| **승인** — 이유 없는 거부 · 이유를 붙인 거부 | 이유가 없으면 답변이 끝나고, 있으면 모델이 읽고 이어서 답한다 | D-204 |
| 한 번에 부른 도구 둘 가운데 하나를 거부 | 다른 요청도 거절된다. 1.18.27도 같다 | §5에 적는다 |
| 금지를 적은 곳 — `permission`(1.x 형식) · `permissions`(2.x 형식) | 둘 다 묻지 않고 거절한다. `rm *` 금지는 `echo ok && rm …`에도 듣는다 | 대화에 규칙을 넣지 않는다 |
| `webfetch`와 MCP 도구에 적은 `deny` | 모델에 보이지 않는다. 모델이 불러도 네트워크 요청 0번 | 0369 §5의 "재지 않은 것"을 닫는다 |
| **정책** — 정책의 문장이 여럿일 때 | 한 문서 안에서는 뒤의 것, 문서 사이에서는 앞의 문서가 이긴다 | `releasedOpenCodePolicy`의 순서 |
| 앱의 정책 파일을 되돌린 뒤 서버가 다시 읽기까지 | 0.15~0.25초, 바쁜 PC에서 0.6초 | 5초까지 기다린다 |
| 정책 파일이 지워지고 프로젝트가 풀었을 때 모델이 부른 명령 | 되돌리며 이어 가면 24번에 6번 묻지 않고 실행된다. 먼저 멈추면 질문 앞에서 지워졌을 때 53번에 0번, 답변 중에 지워졌을 때 111번에 1번 | D-203 · §10 선언 경계 |
| **하위 작업** — 부모가 세션 번호를 아는 때 | `subagent` 호출의 `session.tool.progress`가 그 세션의 첫 이벤트와 승인 요청보다 먼저 온다(2.7.0도 같다) | D-205 |
| `experimental.job.cancel` | 0.03초. 취소됐다는 결과가 대화에 들어가 답변이 다시 시작된다. `quiet`는 2.6.7의 백그라운드 명령에만 듣는다 | 멈춘 뒤에도 다시 확인한다 |
| 답변이 끝나고 하위 작업만 도는 중에 질문을 보냄 | 바로 답하고 하위 작업은 계속 돈다. 이때 그 작업만 `job.cancel`로 멈추면 명령이 0.02초 안에 없어진다 | D-211 · 0369 O-7 |
| 하위 작업이 띄운 백그라운드 명령이 끝남 | 작업 목록에 없는 채로 그 하위 작업이 다시 돈다 | 작업 목록과 도는 세션을 함께 본다 |
| 실패한 하위 작업의 결과 | 제공자의 원문이 그대로 들어 있다 | 정해진 문구로 바꾼다 |
| **지시문** — 대화에 넣기 · 빼기 | 0.012초 · 0.005초. 하위 작업에는 적용되지 않는다 | 답변마다 넣고 뺀다 |
| 서버 설정의 `instructions` | 하위 작업에도 적용된다. 사용자의 전역 · 프로젝트 지시문과 합쳐진다 | D-206 |
| **도구** — 모델에 보이는 내장 도구 | 목록이 없으면 27개(2.4.6은 25개), 목록을 넣으면 11개다. `gpt-5` 계열 모델은 `patch`가 `edit`과 `write`를 대신해 10개다. 2.7.0에는 `webfetch`가 없어 하나씩 적다 | D-209 · 0369 O-6 |
| **끊김** — 지난 이벤트를 다시 받기 | `experimental.session.log`는 연결한 뒤의 것만 보낸다 | D-210 |
| 답변의 경계 | 대화에 남는 `idle` 메시지의 때가 끝 이벤트의 때와 같다 | 앞 답변과 새 답변을 같은 기준으로 가른다 |
| **비정상 종료** — 서버를 강제로 끝낸 대화에 다음 질문 | 끊긴 명령은 `aborted`로 적히고 다시 실행하지 않는다. 남은 입력에 먼저 답한다 | 대화를 열 때 남은 입력을 없앤다 |
| **종료** — 하위 작업이 명령을 실행하는 중 | 대화 끝내기 0.16~0.20초, 앱 종료 0.24~0.32초 | D-207 |
| **첨부** — 이미지를 받지 못하는 게이트웨이 | 400으로 실패하고 다음 글 질문도 실패한다. `modalities.input: ['text']`를 적으면 서버가 이미지를 뺀다 | '목록과 MCP'가 넣는다 |

### 표 C — 첨부 설계와 다른 점

번호는 0369 §8 표 B에 이어진다.

| # | 첨부 설계 | 실제 | 이 handoff가 한 일 |
|---|---|---|---|
| C-19 | 항상 `queue`로 넣는다 | 앞 입력까지 `queue`면 입력마다 모델을 따로 부른다 | 묶음은 `steer`, 하나는 `queue`(D-201) |
| C-20 | 중단하고 `inbox.cancel`로 돌려준다 | 이 API는 언제나 성공이라고 답해, 답한 질문까지 입력란에 돌아온다 | 서버의 취소 알림이 온 것만 돌려준다(D-202) |
| C-21 | 거부하면 "실행이 멈춤" | 기다리던 입력은 서버에 남고 아무도 답하지 않는다 | 뺐다가 같은 번호로 다시 넣는다 |
| C-22 | 답변을 중단해도 하위 작업은 계속 돈다. 지금과 다르다는 말은 없다 | 1.x는 하위 작업이 끝나야 답변이 끝나고, 멈추면 0.16초 안에 하위 작업의 명령까지 없어진다. 2.x는 답변이 먼저 끝나 멈춤 버튼이 사라진다 | 첨부 설계대로 두고 달라짐을 §5에 적었다. 멈추는 방법을 더할지는 0369 O-7로 묻는다 |
| C-23 | 앱의 시스템 지시를 대화에 넣는다. 공통인 것을 옮길지는 정할 것으로 남겼다 | 대화에 넣은 것은 하위 작업에 적용되지 않는다 | 모든 대화에 같은 것은 서버 설정으로 넘긴다(D-013 · D-206) |
| C-24 | 정책 세 줄이 남았는지만 본다 | 프로젝트의 문서가 앞이면 줄이 남아 있어도 풀린다. 앱의 파일을 지울 수도 있다 | 문서의 순서대로 따지고, 답변 중에 풀리면 멈춘다(D-203) |
| C-25 | 하위 작업의 승인 요청이 어느 대화의 것인지 아는 방법을 적지 않았다 | 요청에는 하위 작업의 세션 번호만 있다. 그 번호를 알려 주는 도구 이벤트에는 플러그인 도구도 번호를 적을 수 있다 | `subagent`가 띄운 것만 따라간다(D-205) |
| C-26 | 앱을 끝낼 때 대화마다 5초까지 기다린 뒤 서버를 닫는다 | 셸은 3초만 기다리고, 어댑터가 닫히기를 기다리는 코드가 없다 | 2.8초 안에 끝내고 기다리게 한다(D-207) |
| C-27 | Windows의 로그아웃 · 종료를 다루지 않는다 | `before-quit`이 오지 않아 대화를 끝내지 않은 채 꺼진다 | `session-end`에서 종료를 시작한다(D-208). 끝까지 마치는 것은 보장하지 못한다 |
| C-28 | 이미지를 받지 못하는 모델을 다루지 않는다 | 이름만 적은 모델은 이미지를 받는다고 본다. 게이트웨이가 400으로 거절하고, 이미지가 대화에 남아 다음 글 질문도 실패한다 | 하지 않는다. `limit`을 넣는 자리와 같아 '목록과 MCP'가 넣는다(0369 §7) |
| C-29 | 분기를 지금 있는 기능으로 적고 2.x로 옮긴다고 했다 | OpenCode 대화에는 지금도 없다. 버튼을 보이지 않고(`registries/assistant.tsx:22`) 채널이 거절한다(`v1/channel.ts:646`) | 만들지 않는다. 지금과 같다 |

### 전수 조사

| 대상 | 검색 / 방법 | N | 의미 |
|---|---|---:|---|
| 1.x의 실제 CLI 시험이 보던 동작 | `scripts/e2e/opencode-acp-{port,content}.cli.integration.test.ts`의 `it` | 5 | AT-01이 모두 옮겼다. 다른 것은 하나 — 답변 중에 넘긴 질문이 1.x에서는 섞이고 2.x에서는 뒤에 답한다 |
| 채널이 다루는 서버의 이벤트 | `rg -o "case '[a-z.]+'"`(`session.ts` · `events.ts` · `text-feed.ts`) 26 + `config.updated` 1 + 본문 · 생각의 시작 · 조각 · 끝 6 | 33 | 나머지 이벤트는 지나간다 |
| 새 모듈이 부르는 서버 API | `client.` 뒤의 이름 — 세션 12 · 채널 9 · 고르기 3 · 승인 3 · 어댑터 2 · 정책 1 | 30 | 가짜 서버가 흉내 내는 목록과 같다 |
| 앱의 지시문 조각 | `system-header.ts`의 `sections.push` 5 + 엔진 설정의 지시문 · 출력 폴더 안내(`send.ts:219-241`) 2 | 7 | 대화마다 다른 것은 셋이다 — 에이전트 · 프로젝트 · 출력 폴더 |
| 0364 §10의 결함 | ① 멈춘 직후의 입력 ② 넘기는 동안의 오류 ③ 늦은 끝 | 3 | ST-01의 "넘긴 입력의 결말" · "답변의 끝"이 하나씩 본다. ④는 세션 처리기의 것이라 범위 밖이다 |

### 수치 / 전칭 표현 검산

- "이 대화의 하위 작업은 `subagent`가 띄운 세션뿐이다": 켜는 내장 도구 13개 가운데 세션을 만드는 것은 `subagent` 하나다. `own`에 넣는 자리는 둘이고(`session.ts:295 · 670`), 이 대화 자신이거나 그 도구 · 서버의 작업 목록에서 온 것이다.
- "모두 2.8초": `END_MS` 1.0 + `CLOSE_MS` 0.8 + `KILL_MS` 1.0. 셸의 3초보다 0.2초 짧다.

## 9. Architecture / Data & Control Flow — AS-IS → TO-BE

### AS-IS — 현재 구조와 문제 발생 경로

```text
세션 처리기 → adapters/opencode/index.ts → v1/adapter.ts → v1/channel.ts
  → session.create({ permission: *:ask })          ← 사용자의 deny를 덮는다
  → session.promptAsync({ system, model, agent })  ← 지시문을 질문마다 넘긴다
  → 이벤트(메시지 · 상태) → v1/activity.ts · acp-signals.ts · map.ts → 시작과 끝을 추측
  → 승인 요청 → v1/approval.ts → 'always' | 'once' | 'reject'
앱 종료 → registry.close() → v1/adapter.ts close()  ← 기다리지 않는다
```

- 현재 책임 소유자: 대화의 상태는 `v1/channel.ts`의 지역 변수, 끝의 판단은 `v1/activity.ts`, 이벤트 연결은 `v1/session-context.ts`.
- 현재 오류/정리 경로: 멈추면 이 대화에 `session.abort` 한 번을 보내고 5초까지 기다린다(`v1/channel.ts:267-275 · 915`). 이벤트가 끊기면 서버를 버리고 대화를 실패로 끝낸다.
- 문제의 직접 원인: 금지가 무시되는 것은 대화에 넣는 규칙, 허용이 새는 것은 `always` 답이다. 나머지는 2.x 서버에 그 방법이 없다.

### TO-BE — 변경 후 목표 구조와 동작 경로

```text
adapters/opencode/index.ts → v1/                          ← 그대로(전환 전)
(전환이 잇는다)
세션 처리기 → v2/adapter.ts   서버 · 폴더를 빌리고(0370) 채널을 연다
  → v2/channel.ts             질문 하나를 서버의 입력으로 바꾼다
      → v2/choice.ts          고른 모델 · 변형 · 에이전트를 목록과 대조
      → v2/session.ts         대화 하나의 소유자 — 넘긴 입력 · 도는 답변 · 하위 작업 · 지시문
          ├ v2/policy.ts      정책이 풀렸는지 · 되돌리기
          ├ v2/approval.ts    승인 · 질문 창 → once | reject
          │   └ v2/mcp-exclusion.ts
          ├ v2/events.ts      답변 하나 — 이벤트 → 앱의 내용
          │   ├ v2/text-feed.ts(0370)  본문
          │   └ v2/tools.ts   도구의 이름과 입력
          └ v2/background.ts  하위 작업 · 백그라운드 명령의 목록과 출력
  → v2/errors.ts              서버 · 제공자의 오류 → 앱의 분류와 문구
앱 종료 → registry.close()(기다림) → v2/adapter.ts close() → 대화마다 end() → 서버 close()
```

- 변경 후 책임 소유자: 대화 하나의 상태는 `OpenCodeSession` 하나가 갖는다. 서버의 이벤트를 온 순서대로 한 줄로 다루고, 다시 읽는 동안에는 뒤의 이벤트를 세워 둔다.
- 변경 후 오류/정리 경로: 넘긴 입력마다 약속 하나가 있고 §5의 결말 가운데 하나로 풀린다. 채널을 더 쓸 수 없으면 `fail` 하나를 지나 남은 약속을 모두 거부한다.
- 유지되는 불변식 / 의도적으로 바뀌는 불변식: 세션 처리기와의 계약(ACP · `restart` · `retry` · `failed`)은 그대로다. 바뀌는 것은 둘 — 어댑터의 `close`가 약속을 돌려줄 수 있고, 지시문이 둘로도 나뉘어 온다.

### AS-IS → TO-BE Delta

| 비교 축 | AS-IS | TO-BE | 변경 이유 / 요구 연결 |
|---|---|---|---|
| 책임/소유권 | 승인은 대화의 규칙과 앱이 함께, 끝의 판단은 어댑터가 추측 | 금지와 묻기는 서버의 설정, 답은 앱. 끝은 서버의 이벤트 | D-008 · D-010 · AC10 |
| data/control flow | 질문 → 메시지 · 상태를 보고 판단 | 질문 → 대기 목록 → 들어감 → 시작 → 끝 | AC1 · AC22 |
| state/contract | `*: ask` · `always`가 서버에 남음 | 대화에 남는 것이 없음. 지시문은 답변이 도는 동안만 | AC13 · AC16 |
| error/lifecycle | 끊기면 실패 · 종료를 기다리지 않음 | 다시 읽어 잇기 · 하위 작업까지 끝낸 뒤 서버를 닫음 | AC18 · AC21 · AC24 |
| test seam/관측점 | HTTP `fetch`를 바꿔 끼움 | 가짜 서버 하나(`FakeOpenCode`)가 API 30개와 이벤트를 흉내 낸다. 실제 CLI는 모의 모델과 함께 | AT · ST · UT |

### 핵심 책임 분리

| 책임 | 지금 | 이후 | 근거 |
|---|---|---|---|
| 무엇을 금지하는가 | 앱이 덮어씀 | 사용자의 OpenCode 설정 | D-010 |
| 무엇을 묻는가 | 대화에 넣은 규칙 | 서버 설정의 정책(0370). 채널은 풀렸는지만 본다 | D-008 · D-203 |
| 무엇을 허용했는가 | 앱의 목록과 서버의 `always` | 앱의 목록 하나 | D-204 |
| 어느 세션이 이 대화의 것인가 | 부모 · 자식 관계 전부 | `subagent`가 띄운 세션 | D-205 |
| 답변 중에 온 질문을 언제 보내는가 | 세션 처리기(0250 D-001) | 같다. `queue`는 두 번째 방어선이다 | 0250 |

**다음 handoff와의 계약**

- '목록과 MCP'는 `OpenCodeConnection.mcp`에 `knownServers` · `references` · `submit`을 채운다. `submit`은 제외한 서버의 이름을 `dispatch`에 넘긴다. 없으면 채널은 MCP 없이 넘긴다.
- '이력과 저장소'는 서버의 `idle` 메시지를 답변의 경계로 쓴다. 채널은 이력을 읽지 않는다.
- '전환'은 `index.ts`가 `OpenCodeAdapter`(`v2/adapter.ts`)를 만들게 하고, `staged` 등록과 `v1/`을 지운다.

## 10. 계약 / 타입 / 강제 지점

자리는 `v2/` 아래의 파일이고, 앞이 비면 바로 앞의 파일과 같다.

| V node / pair | 계약/필드 | SSOT | 누가 | 언제 강제 — 자리 목록 | 자리 검색 · 제외 | 핵심 | 규칙 칸 → UT 입력 칸 | 실패 의미 |
|---|---|---|---|---|---|---|---|---|
| MD-01 / VP-06 | 정책이 풀렸는지 | `releasedOpenCodePolicy` | 채널 | `policy.ts:25-41` | census B | `C1` — AC14 | 문서: 앱의 것이 앞 · 뒤 · 없음 · 빔 · 정책 없음 · 문서가 아님<br>문장: 뒤의 것이 이김 · 한 도구만 풂 · 일부만 막음 · 다른 종류<br>사용자의 `OPENCODE_CONFIG` 있음 / 없음 | 묻지 않고 실행되는 줄 모른다 |
| 〃 | 앱의 파일을 되돌리는 때 | `openCodePolicyGuard` | 세션 | `policy.ts:54-84` · `channel.ts:240` · `session.ts:175-178 · 202-219 · 675-690` | 〃 | `C1` · `C11` · M2 — AC14 · D-203 | 답변 앞: 막힘 · 풀림 → 되돌림 · 되돌려도 풀림(5초) · 사용자의 파일<br>답변 중: 알리기만 함. 쉬는 중: 둠 | 되돌리는 사이의 명령이 묻지 않고 실행된다 |
| 〃 | 승인의 답 | `OpenCodeApprovals.permission` | 승인 | `approval.ts:52-104 · 125-143` · `session.ts:166-171 · 238-248` · `adapter.ts:74` | census A | `C2` · `C3` · M1 — AC11 · AC13 · D-204 | 허용 · 거부 · 자동 수락 켬 / 끔 · 뺀 MCP · 같은 요청 두 번<br>멈춤 뒤의 요청 · 기다리는 중에 멈춤 · 서버가 먼저 끝냄 · 답을 넘기지 못함(없는 요청 / 그 밖) | 금지한 것이 실행되거나, 다른 대화에서 묻지 않는다 |
| 〃 | 놓친 승인 요청 | `OpenCodeApprovals.sync` | 〃 | `approval.ts:107-123` | 자리 하나 | `C3` — AC21 | 끊긴 사이에 끝남 · 생김 · 다른 세션의 것 | 답변이 승인을 기다린 채 멈춘다 |
| 〃 | 뺀 MCP의 도구 | `openCodeMcpServerOf` | 〃 | `mcp-exclusion.ts:9-32` · `channel.ts:237-239 · 299-301` | census A | `C4` — AC13 | 이름이 겹치는 서버 둘(긴 것이 이김) · 바뀐 글자 · 모르는 서버 · 뺀 것이 없음 | 연결을 확인하지 못한 MCP를 실행하거나 다른 도구를 거절한다 |
| 〃 | 켜는 내장 도구 | `TOOLS` · `PLUGINS` | 서버 프로필 | `server-profile.ts:16-36 · 91-94` | 자리 하나 | `C5` · M3 — AC15 · D-209 | 엔진 설정에 목록이 있음 / 없음 / 목록이 아님 | 새 도구가 저절로 켜지거나 코드 실행이 열린다 |
| MD-02 / VP-07 | 이 대화의 하위 작업 | `own` · `children` | 세션 | `session.ts:290-299 · 312 · 330-339 · 380-385 · 666-672` · `background.ts:55-61 · 73-83` | census E | `C6` · M4 — AC12 · D-205 | 자기 세션 · 하위 작업 · 다른 대화 · 플러그인 도구가 적은 번호 · 이어서 지시한 호출(도는 중 / 끝남) | 다른 대화의 승인에 답하거나 그 대화를 멈춘다 |
| 〃 | 넘기는 차례와 거절 | `hand` | 〃 | `session.ts:196-235 · 278-288` · `channel.ts:268-331` | census C | `C7` · M7 — AC22 | 넘기는 사이에 멈춤 · 정책이 풀림 · 끝냄<br>서버가 거절함 · 연결을 잃음 · 서버가 끝남 · 이미 취소됨 | 질문이 사라지거나 두 번 나간다 |
| 〃 | 입력이 답변에 들어감 | `claim` | 〃 | `session.ts:301-327 · 421-474` | 〃 | `C8` — AC1 · AC22 | 앱의 입력 · 서버가 만든 번호의 명령 · 이미 들어간 것 · 서버가 스스로 넣은 것<br>이벤트로 앎 · 다시 읽어서 앎 | 질문이 두 번 보이거나 남의 답을 받는다 |
| 〃 | 답변의 끝 | `finish` | 〃 | `session.ts:398-419 · 526-543 · 554-602` | census D | `C9` — AC22 | 앞 답변의 늦은 끝 · 같은 때 · 지금 답변 · 하위 작업의 끝 | 앞 답변의 끝이 새 답변을 닫는다 |
| 〃 | 기다리던 입력 | `leftover` | 〃 | `session.ts:508-522 · 546-552 · 606-633` | census C · D | `C10` — AC11 · AC17 | 거부로 끝남 · 실패 · 성공 · 시작하지 못함 · 멈춤 · 정책이 풀림 | 거부한 뒤의 질문에 아무도 답하지 않는다 |
| 〃 | 멈추기와 끝내기 | `settle` | 〃 | `session.ts:186-188 · 238-264 · 641-672` · `channel.ts:361-374` | census D | `C11` · M5 — AC17 · AC18 · D-202 | 도는 답변 · 넘기는 중인 입력 · 하위 작업 · 손자 작업 · 백그라운드 명령 · 남은 입력 · 없음<br>멈추지 않음(5초) · 멈추는 중에 온 질문 | 멈춘 뒤에 답변이 다시 시작되거나 명령이 계속 돈다 |
| 〃 | 대화에 두는 지시문 | `place` · `clear` | 〃 | `session.ts:695-724` · `channel.ts:303-306` | census F | `C12` — AC16 · D-206 | 도는 답변 · 넘긴 입력 · 하위 작업이 남음 / 모두 끝남 · 넣을 것이 없음 · 넣다가 실패 | 앱의 지시문이 터미널에 남거나, 하위 작업의 결과에 답할 때 빠진다 |
| 〃 | 끊긴 뒤 다시 읽기 | `recover` · `read` | 〃 | `session.ts:729-798` | census D | `C13` · `C14` — AC21 · D-210 | 끊긴 사이에 들어감 · 끝남 · 여러 답변이 끝남 · 요약함 · 하위 작업이 시작함<br>앞 답변의 끝과 같은 때 · 여러 쪽 · 비정상 종료한 답변 | 글이 빠지거나 겹치고, 끝난 답변을 계속 기다린다 |
| MD-04 / VP-09 | 언제 답하게 하는가 | `openCodeInputs` | 채널 | `channel.ts:432-478` | 자리 하나 | `C15` · M6 — AC1 · D-201 | 입력 하나 · 앞 입력이 있음 · 명령 · 스킬 · 복구한 대화 | 입력마다 모델을 부르거나 도는 답변에 섞인다 |
| 〃 | 고른 모델 · 변형 · 에이전트 | `openCodeChanges` | 〃 | `choice.ts:21-74` · `channel.ts:165-171 · 192-262` | 자리 하나 | — | 그대로 · 바뀜 · 없는 이름 · 목록을 받지 못함 · 명령이 바꿔 놓음 | 다른 모델이 답한다 |
| MD-03 / VP-08 | 이벤트 → 앱의 내용 | `OpenCodeAnswer` | 〃 | `events.ts:88-302` · `tools.ts` · `background.ts` · `errors.ts` | 자리 하나 | — | 도구마다의 이름과 입력 · 실패 · 하위 작업 · 다시 읽기 · 오류 분류마다 하나 | 카드의 이름이 다르거나 제공자의 원문이 보인다 |
| AR-02 / VP-04 · VP-10 | 앱 종료의 차례 | `registry.close` | 호스트 · 어댑터 | `registry.ts:108-112` · `bootstrap.ts:855-879` · `tray-residency.ts:99-102` · `adapter.ts:111-115` · `server.ts:265 · 307` | census G | M8 ~ M11 — AC18 · AC24 · D-207 · D-208 | 닫히는 대화 · 닫히지 않는 대화(1초) · 끝나지 않는 서버(0.8초) · 로그아웃 | 셸이 에이전트 호스트를 먼저 끝내 하위 작업이 남는다 |
| MD-05 / VP-10 | 지시문을 둘로 나눔 | `systemHeaderSections` | 확장 | `system-header.ts:60-102` · `builder.ts:71-93` · `send.ts:218-243` · `server-profile.ts:94 · 132-148` | census F | M10 — AC16 · AC25 · D-013 | 조각 일곱 × 모든 대화 / 이 대화 · 합친 글은 그대로 | 한 대화의 지시문이 모든 대화에 들어간다 |

- 핵심 자리의 기준: **틀리면 묻지 않고 실행되거나, 질문이 사라지거나 두 번 나가거나, 멈춘 뒤에도 남는 자리**다. 원문 인용(`cite`)은 §7의 문장이고 전부 `gate.json`에 있다.
- 나머지 모듈(`events` · `background` · `choice` · `errors` · `tools` · `wait-phase` · `channel`의 나머지)은 설계할 때 항 변이를 한 번씩 모두 돌려 시험을 고쳤다. 시간 때문에 게이트에는 넣지 않는다.

**등록 변이가 찾는 글 — 구현자가 이 글자 그대로 적는다.** 다르면 게이트가 SKIP을 찾은 것으로 센다.

| 파일 | 글 |
|---|---|
| `v2/approval.ts` | `return reply(behavior === 'allow' ? 'once' : 'reject')` |
| `v2/policy.ts` · `v2/session.ts` | `RELOAD_MS = 5_000` · `SETTLE_MS = 5_000` |
| `v2/server-profile.ts` | `[...own('plugins'), ...PLUGINS]` |
| `v2/session.ts` | `if (name !== 'subagent' \|\| typeof sessionID !== 'string') return` |
| `v2/channel.ts` | `? 'steer' : 'queue'` · `acpPromptUnsentError(retired ? 'restart' : 'retry',` |
| `v2/adapter.ts` · `v2/server.ts` | `END_MS = 1_000` · `CLOSE_MS = 800` |
| `extensions/common/builder.ts` | `shared: joinSections(sections.filter(({ shared }) => shared))` |
| `src/main/app/tray-residency.ts` | 마지막 `deps.app.quit()` |

**census 일곱 벌**(저장소 루트, 참조 구현을 붙인 트리 — 모두 종료 0 · 미분류 0 · 목록만 0). 검색 · 운반 후보 · 목록 · 제외는 A 36 · 24 · 21 · 5, B 27 · 19 · 19 · 3, C 70 · 59 · 62 · 3, D 68 · 56 · 59 · 4, E 33 · 31 · 24 · 9, F 79 · 65 · 59 · 11, G 32 · 23 · 16 · 7이다.

```bash
T=.agents/skills/handoff-verify/scripts/site_census.mjs; G="-g '!*.test.*' -g '!*.testfixture.*'"
V=app/src/agent/adapters/opencode/v2; A=app/src/agent
# A — 승인의 답 · 뺀 MCP
node $T --search "rg -n \"'once'|'reject'|EXCLUDED|UNSUPPORTED|SETTLED|autoApprove|\bexcluded\b|approvalSignal|approving|McpServerOf|isExcluded\" $V $G" \
  --sites $V/approval.ts:52-71,$V/approval.ts:73-104,$V/approval.ts:125-143,$V/mcp-exclusion.ts:26-32,$V/adapter.ts:74,$V/channel.ts:237-239,$V/channel.ts:299-301,$V/session.ts:166-171,$V/session.ts:238-248 \
  --excluded $V/approval.ts:12,$V/approval.ts:18,$V/approval.ts:20,$V/channel.ts:100,$V/session.ts:140
# B — 정책
node $T --search "rg -n 'releasedOpenCodePolicy|olicyGuard|policy\.(check|restore)|RELOAD_MS|halted|checking|config\.updated|recheck' $V $G" \
  --sites $V/policy.ts:54-84,$V/channel.ts:240,$V/session.ts:175-178,$V/session.ts:202-219,$V/session.ts:380-385,$V/session.ts:546-558,$V/session.ts:609-613,$V/session.ts:675-690 \
  --excluded $V/policy.ts:19,$V/session.ts:138-139
# C — 넘긴 입력
node $T --search "rg -n '\bhanded\b|\bunsent\b|giveBack|withdraw|\bresend\b|\bmoving\b|\bwaiting\b|\bclaim\(|\bdelivered\b|\bretired\b|acpPromptUnsent' $V/session.ts $V/channel.ts" \
  --sites $V/session.ts:196-235,$V/session.ts:238-248,$V/session.ts:278-288,$V/session.ts:301-327,$V/session.ts:370-378,$V/session.ts:421-458,$V/session.ts:461-474,$V/session.ts:508-522,$V/session.ts:526-552,$V/session.ts:606-633,$V/session.ts:641-664,$V/session.ts:707-710,$V/session.ts:729-745,$V/session.ts:807-808,$V/channel.ts:175-189,$V/channel.ts:245,$V/channel.ts:268-331,$V/channel.ts:370-374 \
  --excluded $V/session.ts:125,$V/session.ts:129,$V/channel.ts:99
# D — 답변의 끝 · 멈추기 · 다시 읽기
node $T --search "rg -nH 'stopping|settle\(|SETTLE_MS|finish\(|conclude|leftover|\bsince\b|\brunning\b|answering|\bended\b|\bended\(|\brecover\(|reread|\bidle\b' $V/session.ts" \
  --sites $V/session.ts:186-188,$V/session.ts:196-219,$V/session.ts:238-253,$V/session.ts:256-272,$V/session.ts:294-299,$V/session.ts:330-339,$V/session.ts:343-353,$V/session.ts:398-419,$V/session.ts:499-506,$V/session.ts:526-602,$V/session.ts:641-690,$V/session.ts:707-710,$V/session.ts:729-798 \
  --excluded $V/session.ts:103,$V/session.ts:134,$V/session.ts:136,$V/session.ts:437
# E — 이 대화의 하위 작업
node $T --search "rg -n '\bown\b[^(]|children|adopt|sessionOf|tracks\(|childSessionID|subagent' $V $G" \
  --sites $V/session.ts:157-161,$V/session.ts:281,$V/session.ts:290-299,$V/session.ts:312,$V/session.ts:330-339,$V/session.ts:346,$V/session.ts:380-385,$V/session.ts:641-664,$V/session.ts:666-672,$V/session.ts:684,$V/session.ts:709,$V/session.ts:741,$V/session.ts:755,$V/session.ts:760-763,$V/session.ts:802-806,$V/background.ts:55-61,$V/background.ts:73-83 \
  --excluded $V/session.ts:118,$V/session.ts:120,$V/server-profile.ts:25,$V/server-profile.ts:78,$V/server-profile.ts:89,$V/descriptor.ts:12,$V/tools.ts:11,$V/tools.ts:27,$V/channel.ts:133
# F — 지시문
node $T --search "rg -n 'systemPromptParts|systemHeaderSections|joinSections|\bshared:|INSTRUCTIONS|\binstructions\b|\bplaced\b|clearing|tidy|\bclear\(' $V $A/app/chat-turn/send.ts $A/features/extensions/common $G" \
  --sites $A/features/extensions/common/system-header.ts:60-61,$A/features/extensions/common/system-header.ts:65-102,$A/features/extensions/common/builder.ts:71-93,$A/app/chat-turn/send.ts:218-243,$V/adapter.ts:61-81,$V/adapter.ts:117-128,$V/server-profile.ts:94,$V/server-profile.ts:132-148,$V/server.ts:128,$V/server.ts:211,$V/channel.ts:303-306,$V/session.ts:196-211,$V/session.ts:260,$V/session.ts:398,$V/session.ts:542,$V/session.ts:695-724,$V/session.ts:756 \
  --excluded $V/session.ts:101,$V/session.ts:141-142,$V/session.ts:536,$V/server.ts:152-153,$V/server-profile.ts:75,$A/app/chat-turn/send.ts:300,$A/features/extensions/common/builder.ts:52-63
# G — 종료
node $T --search "rg -n 'END_MS|CLOSE_MS|KILL_MS|HOST_SHUTDOWN_TIMEOUT_MS|session-end|registry\.close|handlers\.close|handlers\.delivered|adapter\.close|servers\.close|channel\.close|\bquitting\b|\bharnesses\b' app/src/main/app/tray-residency.ts app/src/main/app/shell/host-supervisor.ts $A/app/agent-host/bootstrap.ts $A/adapters/common/acp-agent-app.ts $A/adapters/common/registry.ts $V $G" \
  --sites app/src/main/app/tray-residency.ts:90-104,$A/app/agent-host/bootstrap.ts:855-879,$A/adapters/common/registry.ts:108-112,$A/adapters/common/acp-agent-app.ts:236-248,$V/adapter.ts:79,$V/adapter.ts:111-115,$V/server.ts:265,$V/server.ts:307,app/src/main/app/shell/host-supervisor.ts:225 \
  --excluded app/src/main/app/shell/host-supervisor.ts:12,app/src/main/app/tray-residency.ts:68,$V/adapter.ts:17,$V/server.ts:27-28,$A/app/agent-host/bootstrap.ts:271,$A/app/agent-host/bootstrap.ts:448
```

제외 사유: A · B · C · D — 상수와 필드의 선언, 그리고 이름만 같은 요약의 끝 이벤트(`session.ts:437`). E — 필드 선언과 이름만 같은 것(`own`은 엔진 설정을 읽는 함수, `subagent`는 도구의 이름표). F — 상수 · 필드 선언과 이름만 같은 `clear()`, 제목을 만들 때의 엔진 지시문(`send.ts:300`), 나누기 전의 프로젝트 지시문. G — 상수 · 필드 선언과 엔진 설정을 읽는 두 줄.

- **선언 경계**
  - 답변 중에 앱의 정책 파일이 지워지고 프로젝트가 정책을 풀었을 때, 멈추기까지 수십 ms 사이에 부른 명령은 묻지 않고 실행될 수 있다(111번에 1번 · §8 표 B).
  - 사용자가 자기 `OPENCODE_CONFIG`를 쓰면 되돌릴 앱의 파일이 없다. 풀리면 알리고 멈추기만 한다.
  - 사용자의 전역 설정이 앱의 파일보다 앞에서 풀었으면 사용자의 뜻으로 보고 따른다.
  - 멈춘 뒤에도 서버가 스스로 넣은 결과(하위 작업 · 백그라운드 명령)는 대기 목록에 남는다. 다음 질문과 함께 답한다.
  - 도는 답변에 앞 입력이 먼저 들어간 뒤 본 질문이 거절되면, 앞 입력은 답을 받고도 묶음과 함께 돌아온다.
  - Windows의 로그아웃 · 종료에서 끝까지 정리하는 것은 보장하지 못한다. OS가 앱을 먼저 끝낼 수 있다. 다음 질문 때 정리한다(AC19).
  - 실제 CLI로 보지 않은 것: 뺀 MCP의 거절 · 오류 분류의 표 · 문맥 압축의 표시 · 2.7.0. MCP의 `deny`는 설계 때 쟀고 시험은 '목록과 MCP'가 쓴다.
- 열린 입력 집합을 판정하는 산출물: `releasedOpenCodePolicy`. 모르는 형태는 막은 것으로 치지 않는다 — `experimental.tool.auto`를 `*`에 `deny`한 문장이 있는 문서만 막은 문서로 세고, 하나도 없으면 풀린 것으로 본다.
- 같은 규칙이 여러 자리에 있는 것: 끝내는 시간 셋(`adapter.ts` · `server.ts` 둘)의 합이 셸의 3초보다 짧아야 한다. AT-03이 실제 CLI로 2.8초 안을 보고, M8 · M9가 값마다 본다.
- 선택적 필드의 뜻: `OpenCodeConnection.mcp`가 없으면 MCP 없이 넘긴다. `OpenCodePolicySource.content`가 없으면 사용자의 `OPENCODE_CONFIG`다. `systemPromptParts`가 없으면 지시문 전부를 대화에 둔다. 어댑터의 `close`가 아무것도 돌려주지 않으면 이미 닫힌 것으로 본다.
- 시간·부하에 기대는 시험: 실제 CLI 시험 셋을 네 번 돌려 모두 통과했다 — 그대로 46초 · 46초, 네 코어를 모두 바쁘게 하고 83초 · 75초다. 가짜 서버가 0~25 ms 늦게 답하게 한 시험 묶음 셋도 다섯 번 모두 통과했다.

## 11. 구현 설계

규범은 §3 · §5 · §7 · §10이다. [`prototype.patch`](prototype.patch)는 그것을 지키는 한 벌이다 — 생산 25 파일 · UT 18 · 배치 규칙 1 · workflow 2 · 문서 3. 보호 사본은 들어 있지 않다.

```bash
git apply docs/handoff/0371-opencode-v2-channel/prototype.patch   # 0370의 참조 구현 위에 그대로 붙는다
```

0370의 구현이 참조 구현과 다르면 `server.ts` · `server-profile.ts` · `text-feed.ts` · `ui-thread-rules.mjs` · workflow의 부분이 어긋날 수 있다. 그 부분은 0370의 구현을 기준으로 손으로 맞추고 구현 보고에 적는다.

| 변경/신규 파일 | 책임 | 변경 내용 | 테스트 seam |
|---|---|---|---|
| `v2/adapter.ts` | 어댑터 | 새 파일. 서버 · 폴더를 빌려 채널을 열고, 앱이 끝날 때 대화를 먼저 끝낸다. 한 번 쓰는 요청 | 가짜 서버 관리자 |
| `v2/channel.ts` | 질문 → 서버의 입력 | 새 파일. 대화 만들기 · 이어 쓰기 · 묶음 · 명령 · 스킬 · 첨부 · 설정 옵션 | 가짜 서버 |
| `v2/session.ts` | 대화 하나의 소유자 | 새 파일. 넘긴 입력 · 도는 답변 · 하위 작업 · 멈추기 · 다시 읽기 · 지시문 · 정책 확인 | 가짜 서버 · 시각을 정한 이벤트 |
| `v2/events.ts` · `v2/tools.ts` | 이벤트 → 앱의 내용 | 새 파일. 도구의 이름과 입력을 1.x와 같게 맞춘다 | 순수 |
| `v2/background.ts` | 하위 작업 · 백그라운드 명령 | 새 파일. 목록과 출력. 출력은 0.5초마다 64 KB씩 읽는다 | 출력 읽기를 인자로 받는다 |
| `v2/approval.ts` · `v2/mcp-exclusion.ts` | 승인과 질문 창 | 새 파일. 답은 `once`와 `reject`뿐이다 | 묻는 함수를 인자로 받는다 |
| `v2/policy.ts` | 정책이 풀렸는지 | 새 파일. 서버가 읽은 문서를 순서대로 따진다. 되돌리는 것은 앱의 파일뿐이다 | 순수 · 임시 폴더 |
| `v2/choice.ts` · `v2/errors.ts` · `v2/wait-phase.ts` · `v2/descriptor.ts` | 모델과 에이전트 고르기 · 오류 분류 · 기다리는 단계 · 하네스 설명 | 새 파일. 1.x와 같은 문구와 단계를 낸다 | 순수 |
| `v2/server-profile.ts` | 서버에 넘길 것 | 켜는 도구 13개 · `execute` 금지 · 공통 지시문 파일을 더한다 | 순수(임시 폴더) |
| `v2/server.ts` | 서버의 수명 | 지시문 파일을 정책 파일과 함께 먼저 쓴다. 끝내는 시간 0.8초 · 1.0초. 채널에 정책의 자리를 알려 준다 | 0370의 가짜 프로세스 |
| `v2/text-feed.ts` | 본문 잇기 | 읽은 메시지를 듣는 쪽에도 넘기고(도구 · 끝을 채널이 쓴다), 읽는 중임을 알린다 | 순수 |
| `adapters/common/{acp-agent-app,registry,turn}.ts` · `src/node/adapters/common/types.ts` | 어댑터의 계약 | `close`가 약속을 돌려줄 수 있다. `delivered`를 어댑터가 늦출 수 있다. 지시문을 둘로도 넘긴다 | 기존 시험에 더한다 |
| `app/agent-host/bootstrap.ts` | 앱 종료 | 어댑터가 닫히기를 기다린다 | `bootstrap.shutdown.test.ts` · IT-02 |
| `features/extensions/common/{builder,system-header}.ts` · `app/chat-turn/send.ts` | 지시문 | 조각마다 모든 대화의 것인지 적고 둘로 나눈다. 합친 글은 그대로다 | `builder.test.ts` · `send.agent-profile.test.ts` |
| `src/main/app/tray-residency.ts` | Windows의 종료 | `session-end`에서 앱 종료를 시작한다 | `tray-residency.test.ts` |
| `app/scripts/ui-thread-rules.mjs` | 배치 규칙 | 새 모듈을 `staged`로, 실제 CLI 시험의 import를 허용 목록에 | IT-03 |
| `.github/workflows/opencode-2x-windows.yml` · `opencode-2x-channel-reference.yml` | Windows 확인 | 앞의 것은 새 실제 CLI 시험까지 돌린다. 뒤의 것은 설계할 때만 쓴 것이라 지운다 | — |
| `docs/arch/backend/{overview,provider-runtime,system-prompt}.md` | 문서 | 종료를 기다리는 것 · 둘로 나눈 지시문 | `check-doc-inventory` |

### 테스트 가능성

- 바꿔 끼우는 자리: 서버 클라이언트 · 이벤트 · 정책의 자리 · 묻는 함수 · 서버가 끝났다는 신호. 모두 생성자의 인자다. electron이나 DB를 부르지 않는다.
- 순서를 관측할 지점: 가짜 서버는 받은 호출을 차례로 적고(`calls`), 호출 앞에 끼어들 수 있다(`before`). "멈추라고 하는 사이에 들어간 입력"처럼 실제 CLI로 맞추기 어려운 순서를 이것으로 만든다.
- 구현자 주의: UT는 참조 구현에 들어 있다. 그대로 써도 되고 새로 써도 된다. 다만 핵심 자리의 oracle이 `describe` 이름으로 시험을 고르므로 **`session.test.ts`와 `channel.test.ts`의 묶음 이름은 그대로 둔다**(§19).

## 12. End-to-end 영향

### producer → consumer

```text
서버의 이벤트 → OpenCodeEventHub(0370) → OpenCodeSession(온 순서대로) → 채널 → ACP 갱신 → 세션 처리기 → 화면 · DB
질문 → 세션 처리기 → 채널 → OpenCodeSession.hand → 서버의 대기 목록
```

- producer 기준: 끝 이벤트의 때(`created`)와 `idle` 메시지의 때가 같다. 마지막으로 다룬 끝보다 늦지 않은 끝은 앞 답변의 것이다.
- consumer 파생 규칙: 세션 처리기는 `running`과 `ended`로 턴을 가른다. 채널은 입력이 답변에 들어가거나 모델 호출이 시작될 때만 `running`을 낸다 — 그 전에 끝난 실행은 화면에 보이지 않는다.
- 파생 가능한 합성값이 정본을 우회하지 않는가: 하위 작업의 목록은 도구 호출이 만들고 서버의 작업 목록이 고친다. 끊긴 뒤에는 서버의 목록이 정본이다.

### 부팅/등록/초기화 변경 시 기존 소비처

| 기존 소비처 | 값 증가/변경 시 영향 | 회귀 AC |
|---|---|---|
| `registry.close()`를 부르는 곳(`bootstrap.ts:855`) 하나 | 약속을 기다린다. Claude와 1.x 어댑터의 `close`는 그대로라 바로 풀린다 | AC24 |
| `acpAgentApp`을 쓰는 곳 셋(Claude · Claude 모의 어댑터 · 1.x) | `delivered`를 넘기지 않으면 지금처럼 바로 답한다 | AC25 |
| `systemPromptAppend`를 읽는 어댑터 둘(Claude · 1.x) | 글자가 같다(`builder.test.ts` · `send.agent-profile.test.ts`) | AC25 |
| `session-end`를 받는 창 하나(`index.ts:464`) | 숨기지 않는 것에 더해 앱 종료를 시작한다. 이미 끝내는 중이면 `registerNativeSettingsQuit`이 다시 시작하지 않는다 | AC24 |
| 배치 검사의 `staged` | 13개가 는다. '전환'이 모두 지운다 | AC25 |

## 13. Lifecycle / 오류 / 정리

- 생성/시작: 서버 → 폴더 → 대화 → `OpenCodeSession` → 이벤트 듣기의 순서다. 듣기 시작한 뒤에 입력을 넘기므로 첫 이벤트를 놓치지 않는다. 쓰던 대화는 남은 입력을 먼저 없앤다.
- 취소/중단: 서버나 폴더를 기다리는 중에 멈추면 채널을 닫는다. 넘긴 뒤에 멈추면 답변만 멈추고 채널은 남는다. 멈추는 동안 온 질문은 다 멈춘 뒤에 넘긴다.
- 종료/quit/crash: 대화를 끝내면 답변 · 하위 작업 · 남은 입력을 함께 멈추고, 남은 것이 없을 때까지 되풀이한 뒤 지시문을 뺀다. 앱을 끌 때는 모든 대화에 동시에 하고 1초를 넘기면 서버를 닫는다. 비정상 종료는 다음 질문 때 `resume`이 치운다.
- retry/timeout/partial failure: 멈추기 5초 · 정책을 되돌린 뒤 5초 · 설정 옵션의 목록 조회 10초까지만 기다린다. 멈추기의 시간을 넘기면 실패로 알리고 채널을 닫는다.
- cleanup/rollback: 넘긴 묶음의 하나가 거절되면 나머지를 서버에서 뺀 뒤에 알린다. 지시문을 넣다가 실패하면 넘기지 않고 뺀다.
- **다중 저장소 쓰기**: 채널은 저장하지 않는다. 앱의 파일은 정책 파일과 지시문 파일 둘이고, 하나라도 쓰지 못하면 서버를 띄우지 않는다.

## 14. 성능 / 상한 / 최적화

| 대상 | 상한 |
|---|---|
| 멈출 때 묻는 요청 | 0.01초 간격으로 도는 답변을 묻는다. 대화를 끝낼 때는 작업 목록과 대기 목록도 함께 묻는다(0.16~0.20초 · §8 표 B). 최대 5초 |
| 넘길 때 더하는 요청 | 대화 읽기 1 · 정책 확인 1 · 지시문 넣기 1. 고른 것이 대화와 다르거나 `/`로 시작할 때만 목록을 읽는다. 모두 이 PC의 서버에 묻는다 |
| 끊긴 뒤 다시 읽기 | 마지막으로 끝난 답변 뒤의 메시지만, 200개씩 |
| 백그라운드 명령의 출력 | 0.5초마다 64 KB(서버의 상한은 한 번에 65,536바이트) |
| 대화에 넣는 지시문 | 서버의 상한 262,144바이트. 넘으면 서버가 거절하고 질문을 돌려준다 |
| 공통 지시문 파일 | 내용마다 1개. 계정 지시문 · 언어 · 엔진의 지시문을 바꾸면 새 서버가 뜬다(0370 D-103) |

- 호출 축소로 잃는 것: 없음. 정책 확인을 질문마다 한 번 하고, 그 사이는 `config.updated`로 안다.

## 15. 외부 구현 포트 / 문서 계약 (해당 시)

해당 없음. 창과 주고받는 값은 바뀌지 않는다.

## 16. 기존 결정·규칙과의 관계

| 기존 결정/규칙 | 출처 | 본문에서 건드리는 문장 | 결과 |
|---|---|---|---|
| 넘긴 입력은 거두지 않는다 | ADR-017 결정 5 · ADR-021 결정 4 | §5 넘긴 입력의 결말 | 변경 — 답변에 들어가기 전이면 서버에서 빼 돌려준다 |
| 1.x의 신호로 시작 · 끝 · 넘김을 다룬다 | ADR-017 결정 10 · ADR-021 결정 4 · ADR-024 결정 3 | §9 | 변경 — 2.x의 이벤트 |
| 이벤트가 끊기면 실패로 끝낸다 | 0274 D11 | D-210 | 변경 — 이어 붙이고, 안 될 때만 실패 |
| 앱에서 정한 것이 터미널에 영향을 주지 않는다 | 0282 D-024 | D-206 | 일부 변경 — 대화마다 다른 지시문은 답변이 도는 동안 대화에 있다 |
| 답변 중에 보낸 질문은 앱이 보관했다가 합쳐 보낸다 | 0250 D-001 | §5 | 유지 |
| 답했는지 모르는 입력은 다시 보내지 않는다 | 0262 D-027 | §5 넘긴 입력의 결말 | 유지 |
| 권한 자동 수락은 기본으로 켠다 | 0293 D-013 | D-204 | 유지 — 금지한 것은 서버가 먼저 거절한다 |
| 연결을 확인하지 못한 MCP의 도구는 자동 수락이어도 허용하지 않는다 | 0337 D-003 | AC13 | 유지 |
| 사용자의 OpenCode 설정 파일을 고치지 않는다 | 0282 D-030 | D-203 | 유지 — 되돌리는 것은 앱 데이터 폴더의 파일뿐이다 |
| 미도달 파일의 종류 `staged` | 0370 D-101 | D-101 | 유지 |

바뀌는 네 줄은 '전환'이 ADR-032에 적는다.

## 17. 리스크 / 트레이드오프

| 리스크 | 완화/결정 |
|---|---|
| 하위 작업만 멈출 방법이 없다(1.x와 다름) | 패널의 목록에 보이고, 그 대화를 지우거나 앱을 끄면 멈춘다. 방법을 더할지는 0369 O-7에서 정한다 |
| 앱의 정책 파일을 지우고 프로젝트가 푼 뒤 멈추기까지 수십 ms가 있다 | §10 선언 경계. 두 가지를 함께 해야 생기고, 앱의 파일은 프로젝트 폴더 밖에 있다 |
| `experimental` API를 쓴다 — 하위 작업 · 지시문 · 정책 | 버전을 고정하고, 실제 CLI 시험이 가장 낮은 버전과 고정 버전에서 이것을 쓴다. 버전을 올릴 때 이 시험이 먼저 알려 준다 |
| 끊긴 뒤 다시 읽기가 메시지의 때에 기댄다 | 끝 이벤트의 때와 같은 값임을 두 버전에서 쟀다. AT-03이 계속 본다 |
| 전환까지 쓰이지 않는 코드가 늘어난다 | `staged` 등록이 남아 있으면 전환이 끝나지 않는다(0369 §7) |
| 참조 구현의 좌표와 구현의 좌표가 다르다 | 0370 §17과 같다 — 그대로 붙이면 같고, 다르면 구현 보고에 적고 검증자가 고친다 |

- 되돌리기 어려운 결정: 없음 — 앱에 연결하지 않고 저장 형식도 바꾸지 않는다.
- 신규 의존성: 없음.

## 18. 영향 받는 파일 / 문서

- 생산 25 — 새 파일 13(`v2/{adapter,approval,background,channel,choice,descriptor,errors,events,mcp-exclusion,policy,session,tools,wait-phase}.ts` · 2,467줄) · 0370의 파일 셋(`server` · `server-profile` · `text-feed`) · 공통 코드 아홉(§11).
- UT 18 — 새 파일 12(`v2/*.test.ts`), 고친 파일 6(`server-profile` · `acp-agent-app` · `registry` · `builder` · `send.agent-profile` · `tray-residency`). 구현자가 다시 쓸 수 있다.
- 보호 사본 9(새) — 구현 턴이 원본에서 복사한다.
- 배치 규칙 1 — `app/scripts/ui-thread-rules.mjs`. workflow 2 · 문서 3(§11).

## 19. 게이트와 시간 분배

### 시간 분배 (이 PC에서 측정)

| 작업 | pair 시험(실행 시간) | 핵심 자리 × 항 변이 수 × oracle 시간 · 등록 변이 | 합 | 예산 |
|---|---|---|---|---|
| T1 — 정책 · 승인 · 뺀 MCP · 도구 목록 | VP-06 1.1 s | C1: 22 = 21.2 s · C2: 8 = 6.0 s · C3: 10 = 7.6 s · C4: 5 = 3.5 s · C5: 5 = 3.7 s · M1 ~ M3 3.6 s | 47 s | 110 s |
| T2 — 이벤트 → 앱의 내용 · 백그라운드 · 오류 | VP-08 1.0 s | — | 1 s | 10 s |
| T3 — 세션: 넘긴 입력 · 답변의 끝 · 멈추기 · 다시 읽기 | VP-07 2.6 s | C6: 4 = 5.3 s · C7: 6 = 10.6 s · C8: 8 = 11.9 s · C9: 3 = 5.5 s · C10: 9 = 13.4 s<br>C11: 25 = 43.8 s · C12: 6 = 8.3 s · C13: 1 = 2.3 s · C14: 5 = 5.9 s · M4 · M5 2.6 s | 112 s | 260 s |
| T4 — 채널 · 어댑터 · 세션 처리기 | VP-09 2.5 s · VP-03 2.0 s · VP-02 5.0 s | C15: 6 = 8.4 s · M6 ~ M8 5.2 s | 23 s | 65 s |
| T5 — 공통 코드: 지시문 나누기 · 종료 | VP-10 3.6 s · VP-04 3.2 s | M10 · M11 1.6 s | 8 s | 25 s |
| T6 — 실제 CLI 시험 · 배치 등록 · 0370 회귀 · 문서 | VP-05 7.3 s · VP-11 1.5 s · VP-01 43.9 s | M9 1.0 s | 54 s | 130 s |
| 전체 | 〃 | 변이 없는 oracle 20 = 24.9 s 포함 | **274 s** | **600 s** |

- 측정 방법: 참조 구현을 붙인 트리에서 전체 게이트를 돌렸다 — PASS, 보호 15/15 · pair 11/11 · red 134 · green 0 · SKIP 0.
- GitHub의 Windows 러너에서도 같은 게이트를 돌렸다 — PASS, 471초. 보호 15/15 · pair 11/11 · red 134 · green 0 · SKIP 0([실행 52643180581](https://github.com/muzaby/orca-skin/actions/runs/52643180581)). 작업별로도 예산 안이고, 가장 빠듯한 T3과 T6이 예산의 약 80%를 썼다. 러너마다 속도가 달라 제한 시간을 줄이기 전의 실행은 324초였다.
- 사용자 PC: 앞 handoff들의 게이트는 이 PC의 1.04~2.1배였다(0367은 1.6배). 시험 제한 시간을 다 쓰는 변이 27개(27초)는 PC가 느려도 그대로다. 나머지가 2.1배면 약 546초, 1.6배면 약 422초다.
- 예산 밖의 준비: 첫 실행은 CLI 두 버전을 받는다. 게이트 전에 `node scripts/opencode-cli.mjs`로 받아 둔다.
- 줄인 방법: 핵심 자리의 oracle을 `describe` 이름으로 좁히고, 시험 하나의 제한 시간을 1초로 줄였다(가장 긴 시험이 0.2초다). 0370의 실제 CLI 시험(54초)은 게이트에서 빼고 라운드마다 한 번 돌린다(아래).
- 넘칠 때 줄일 순서: C11(43.8초)을 멈추기와 정책의 두 자리로 나눠 각자의 시험만 돌린다 → 실제 CLI 시험의 2.4.6을 CI의 Windows workflow로 옮긴다(약 20초). 시험이나 핵심 자리를 없애지 않는다.
- 결과 파일은 설계 커밋에 넣지 않는다 — 구현 게이트가 정본이다.

### gate.json

[`gate.json`](gate.json)이 정본이다 — `base` `5872c8353c138dccdb107dcdfd806db2b843573c` · 보호 15(새 9 + 0370 5 + 0340 1) · pair 11 · 핵심 자리 15 · 등록 변이 11 · 동치 0 · 작업 6.

- 현재 코드에는 `v2/`가 없어 `--dry-run`이 핵심 자리의 파일을 찾지 못한다. 참조 구현을 붙인 트리에서 읽었다 — pair 11 · 핵심 자리 15 · 변이 134.
- 항 변이는 `base` 뒤에 바뀐 줄에만 생긴다. 0370이 먼저 합쳐져도 `v2/`는 모두 새 파일이라 수가 같다.
- 작업마다 `--task T1`처럼 따로 돌릴 수 있다. T1 → T6의 순서면 앞의 작업이 뒤의 작업을 기다리지 않는다.

### 그 밖의 gate

- 적용할 하위 가이드: `app/AGENTS.md §better-sqlite3 ABI · 제약 환경 게이트 가이드`. 게이트는 `node node_modules/vitest/vitest.mjs run`과 `node scripts/opencode-cli.mjs`만 쓴다.
- 구현 마지막에 한 번: `node scripts/opencode-cli.mjs scripts/e2e/opencode-v2-server.cli.integration.test.ts` — 0370의 실제 CLI 시험이다. 서버 프로필과 끝내는 시간을 바꾸므로 함께 본다. CI의 Windows workflow도 돌린다.
- 전체 게이트 PASS + `npm run lint && npm run typecheck` + `node scripts/check-ui-thread.mjs` · `node scripts/check-doc-inventory.mjs --check`.
- 사람 실기: 없음. Windows에서 로그아웃하는 것은 '전환'의 Windows 실기에 넣는다(0369 §6).

## READY self-review

- [x] Decision Ledger가 0369 · 0370의 결정(번호 그대로)과 이번 결정 D-201 ~ D-211을 담았고, 조건절을 다르게 풀지 않았다.
- [x] Part I만 읽어도 완료 상태가 이해되고, 각 핵심 동작이 AC와 Technical Design에 연결된다.
- [x] AS-IS와 TO-BE가 같은 축으로 있고, Delta의 각 변경이 파일과 V에 추적된다.
- [x] 수치 · 전칭 표현 · 외부 규약 · 문서 앵커 · 기존 시험 인용을 실측했다. 재지 않은 것은 §10 선언 경계에 적었다.
- [x] AC 25건이 실행 가능한 동작 기준 · 시험 · 도달 경로를 가진다.
- [x] Baseline V의 노드 12개에 같은 레벨 pair가 있다. INHERITED 노드는 없다.
- [x] **보호 시험 원본 9개가 `tests/`에 있고 현재 코드에서 실패한다**(설계 커밋에 사본 없음). 0370의 참조 구현만 붙인 트리에서도 실패한다.
- [x] §10 census 일곱이 미분류 0이고, 핵심 자리 15곳에 원문 인용과 좁은 oracle이 있고, 규칙 칸의 분기마다 UT 입력이 있다.
- [x] **시간 분배 합 274초 ≤ 600초**이고 `gate.mjs 0371 --dry-run`이 참조 구현을 붙인 트리에서 형식 오류 없이 읽는다.
- [x] 선언 경계는 잰 것과 재지 않은 것을 갈라 적었다. 열린 입력을 판정하는 것은 하나이고 모르는 형태를 막지 않은 것으로 센다.
- [x] 어댑터 계약을 바꾸는 기존 소비처(`close` 1 · `delivered` 3 · 지시문 2 · `session-end` 1)를 확인했다. 되돌리기 어려운 결정은 없다.
- [x] INDEX `## 새 handoff 후보`에서 겹치는 행은 하나다 — 0364 plan §10의 ①~③은 AC22가 맡고 ④는 세션 처리기의 것이라 후보에 남긴다. 사람 실기로 미룬 순수 로직이 없다.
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
