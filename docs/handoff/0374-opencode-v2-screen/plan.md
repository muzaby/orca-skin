# Plan — 0374-opencode-v2-screen

> 절차 정본은 [`handoff-plan/SKILL.md`](../../../.agents/skills/handoff-plan/SKILL.md), 협업/상태 머신은 [`docs/handoff/AGENTS.md`](../AGENTS.md).
> **문서 순서가 계약이다: Part I Product & UX Contract → Part II Technical Design.**

## 메타

| 항목 | 값 |
|---|---|
| slug | `0374-opencode-v2-screen` |
| 작성자 | Claude Code |
| 일자 | 2026-12-30 |
| 매핑 | [0369](../0369-opencode-v2-replacement/plan.md) §11의 '화면'. 앞은 [0370 서버](../0370-opencode-v2-server/plan.md) · [0371 채널과 권한](../0371-opencode-v2-channel/plan.md) · [0372 목록과 MCP](../0372-opencode-v2-catalog/plan.md) · [0373 이력과 저장소](../0373-opencode-v2-history/plan.md), 이것을 기다리는 것은 '코드 실행'과 '전환'이다 |
| 상태 | READY — **0373이 PASS한 뒤에 구현을 시작한다** |
| V mode | `Baseline V` |
| 기준 V | `none` — 앞의 넷이 모두 PASS하기 전에 쓴 plan이라 상속하지 않는다. 그 보호 시험을 `REGRESSION` pair로 다시 돌린다 |
| 이번 V revision | `V1` |
| 유효 V | `V1` |
| gate | [`gate.json`](gate.json) · 보호 시험 [`tests/`](tests/) 12파일 + 앞 handoff의 28파일 · 시간 예산 600초(사용자 PC) |
| 구현 주체 | **Claude** — 의존성 교체(비기능). 사용자가 바꿀 수 있다 |

# Part I — Product & UX Contract

## 1. Context / 목표

- 해결하려는 문제: 2.x는 하위 작업을 시작하자마자 도구의 결과를 보낸다. 지금 화면은 결과가 오면 끝난 것으로 보므로, 파일을 고치고 있는 하위 작업이 "완료"로 보인다. 답변이 먼저 끝나 입력란의 멈춤 버튼도 사라진다.
- 그대로 두면 생기는 일: 사용자는 하위 작업이 도는지 모르고, 알아도 멈출 수 없다. 카드에는 모델에게 쓴 영어 안내가 보인다. 1.x 플러그인은 실행되지 않는데 까닭이 보이지 않는다.
- 완료 후 달라지는 것: 카드와 오른쪽 패널이 2.x의 하위 작업 · 백그라운드 명령 · 도구 결과를 1.x 때와 같은 모습으로 보인다. 하위 작업마다 멈춤 버튼이 생긴다. **앱은 '전환' handoff까지 1.x로 돈다.** 지금 앱에서 달라지는 것은 §5의 "1.x로 도는 동안"에 적었다.
- 성공을 사용자 관점에서 한 문장으로: 2.x로 바꾼 뒤에도 지난 대화와 새 대화가 보던 대로 보이고, 뒤에서 도는 일이 보이고, 하나씩 멈출 수 있다.

## 2. 사용자 의도 / 요구 출처

| 구분 | 내용 | 출처 |
|---|---|---|
| 명시 요구 | "opencode: 2.x 대체" · "첨부 md의 1단계까지만 적용이 목표" | 0369 사용자 턴 1(2026-12-29) |
| 명시 요구 | "369 draft를 ready 전환할 것" — 0369에서 비어 있던 하위 plan을 모두 만든다 | 사용자 턴(2026-12-30) |
| 명시 요구 | 하위 작업은 오른쪽 패널에서 하나씩 멈춘다 | 0369 D-015(사용자가 고른 안) |
| 명시 요구 | 할 일 패널을 유지한다 | 첨부 설계의 요구 19 · 20(0369 D-006) |
| 추론 의도 | 1.x에서 보던 대화와 카드의 모습이 바뀌지 않아야 한다 — 추론 | "대체"는 화면을 새로 만들라는 말이 아니다 |

## 3. Decision Ledger

D-001 ~ D-015는 0369 §3, D-101 ~ D-105는 0370 §3, D-201 ~ D-212는 0371 §3, D-301 ~ D-311은 0372 §3, D-401 ~ D-408은 0373 §3의 번호 그대로다. 이 handoff에 닿는 것만 옮겼다. D-501부터가 여기서 정한 것이다.

| ID | 결정 | 이유/조건 | 출처 | 상태 | 대체 관계 |
|---|---|---|---|---|---|
| D-006 | 2.x에 새로 생긴 도구는 끈다. 할 일 패널은 유지한다 | 요구 19 · 20 | 0369 D-006 | ACTIVE | — |
| D-011 | Windows 확인은 GitHub Actions의 Windows 러너로 한다 | 배포 타깃이 Windows다 | 0369 D-011 | ACTIVE | — |
| D-012 | 지원하는 가장 낮은 버전은 2.4.6이다 | 실제 CLI 시험을 2.4.6과 고정 버전에서 모두 돌린다 | 0369 D-012 | ACTIVE | — |
| D-015 | 하위 작업은 오른쪽 패널에서 하나씩 멈춘다. 입력란의 멈춤은 답변만 멈춘다. 백그라운드 명령은 지금처럼 읽기 전용이다 | 2.x에서는 답변이 하위 작업보다 먼저 끝난다 | 0369 D-015 | ACTIVE | — |
| D-101 | 2.x의 어댑터를 앱에 연결하지 않는다 | '전환'이 한 번에 바꾼다 | 0370 D-101 | ACTIVE | — |
| D-212 | 멈출 수 있는 작업은 채널이 알린다. 누른 뒤의 길은 Claude 대화와 같다 | 버튼은 여기서 둔다 | 0371 D-212 | ACTIVE | — |
| D-501 | 백그라운드 기록이 있는 도구 호출은 결과 대신 그 기록으로 상태와 출력을 보인다. 카드 · 목록 · 요약이 같은 규칙을 쓴다 | 2.x는 시작하자마자 결과를 보낸다. 긴 대화의 패널은 결과의 모양이 없는 요약 행을 쓰므로 결과를 보고는 가릴 수 없다 | 설계 | ACTIVE | — |
| D-502 | 시작했다는 결과 글은 보이지 않는다 | 모델에게 쓴 영어 안내다. 사용자에게 필요한 것은 상태와 출력이다 | 설계 | ACTIVE | — |
| D-503 | 끝난 백그라운드 명령의 마지막 출력은 서버가 대화에 넣은 글에서 가져온다 | 서버가 끝난 명령의 기록을 바로 지워 다시 읽을 수 없다 | 실측 | ACTIVE | 0371 참조 구현의 "끝난 뒤 한 번 더 읽기" |
| D-504 | 도구의 결과를 읽는 규칙은 파일 하나에 둔다. 1.x와 2.x로 나누지 않는다 | 저장된 대화에 두 모양이 섞인다. 대화가 어느 버전의 것인지 화면은 모른다 | 설계 | ACTIVE | 0262 D-016 · 0264 D04의 화면 부분(§16) |
| D-505 | 새로 쓴 파일의 카드는 서버가 바뀐 줄을 주어도 쓴 내용을 보인다 | 2.7.0만 바뀐 줄을 준다. 1.x에서 보던 것은 쓴 내용이다 | 실측 | ACTIVE | — |
| D-506 | 도구의 파일 경로는 전체 경로로 바꿔 앱에 넘긴다. 이미 전체 경로면 적힌 그대로 둔다. 원래 입력도 함께 남긴다 | 2.x의 모델은 작업 폴더 기준으로 적는다. 앱의 "소스"는 전체 경로만 파일로 센다 | 실측 | ACTIVE | — |
| D-507 | 1.x 플러그인은 상태 값 `needs-migration` 하나로 알린다. 근거는 서버가 적은 까닭(1.x 형식)과, 설정에 파일로 적은 경로 둘뿐이다 | 다른 까닭으로 실패한 것까지 이전하라고 하면 틀린 안내가 된다 | 실측 | ACTIVE | — |

### 갱신 메모

- 추가: D-501 ~ D-507. SUPERSEDED는 없다.
- 0369 §3이 미룬 물음 하나("백그라운드 명령에도 멈춤을 둘지")는 **지금 결정(읽기 전용)을 유지했다.** 바꾸려면 0263 D-03을 바꾸는 사용자 결정과 ΔV가 필요하고, 요약의 명령 줄에 버튼을 더해야 한다.
- 0377이 보호 시험의 fixture 하나를 고쳤다 — `opencode-v2-screen.testfixture.ts`가 시각을 지울 때 '12월 30일'도 지운다. 하루가 지나면 메시지의 시각이 날짜로 보여 실패했다(0377 C-58).
- `ACTIVE 결정 ↔ AC` 대조: D-006 ↔ AC3 · D-011 ↔ §19 · D-012 ↔ 실제 CLI 시험 전부 · D-015·D-212 ↔ AC8·AC9·AC11 · D-101 ↔ AC15 · D-501 ↔ AC7·AC10 · D-502 ↔ AC6 · D-503 ↔ AC11 · D-504 ↔ AC1·AC3 · D-505 ↔ AC4 · D-506 ↔ AC5 · D-507 ↔ AC13·AC14. **충돌 0**.

## 4. 요구 비판적 검토

| 질문 | 판단 | 근거 |
|---|---|---|
| 증상이 아니라 원인을 겨냥하는가 | 예 | "완료로 보인다"의 원인은 결과가 끝을 뜻하지 않게 된 것이다. 결과를 숨기지 않고, 끝을 아는 기록을 읽는다 |
| 이미 되는 기능인가 | 일부 | 백그라운드 기록 · 멈추는 요청 · 언제 멈출 수 있는지의 규칙은 Claude 대화가 쓰는 것이 있다. OpenCode의 카드와 패널이 그것을 읽지 않을 뿐이다 |
| 더 작은 해법이 있는가 | 없다 | 공통 규칙(`shared/history-panels/tool.ts:200`)을 고치면 Claude의 화면과 저장된 요약까지 바뀐다. OpenCode의 화면에서만 기록을 겹쳐 본다 |
| 요구/첨부 자료가 코드와 맞는가 | 세 곳이 다르다(§8 표 C) | 실측 |
| 기존 결정·규칙과 충돌하는가 | 없다. 화면에서 버전별로 나눠 둔 파일 하나를 합친다 | §16 |

- 사용자에게 올릴 결정: 없다. 백그라운드 명령의 멈춤은 위 갱신 메모대로 지금 결정을 유지했다.
- 측정으로 닫은 사실: 도구마다 결과의 모양(세 버전) · 이벤트가 오는 차례 · 끝난 명령의 출력이 남는 자리 · 1.x 플러그인을 읽었을 때 서버의 답(§8 표 B).

## 5. 동작 / 사용자 흐름

```text
답변 ── 하위 작업을 맡김 ── 답변이 끝남
              │                 └ 입력란은 바로 다음 질문을 받는다
              ▼
   대화의 카드: 실행 중        오른쪽 패널: 활성 1 · 완료 0
              │                 └ 목록의 줄: 이름 · "에이전트 실행 중" · [멈춤]
              ├─ 스스로 끝남 ──────→ 완료 / 실패
              ├─ [멈춤] ─→ "중단 요청 중" → 중단됨        다른 하위 작업은 그대로 돈다
              │        └→ 멈추지 못함 ─→ 그 줄에 "중단 요청 실패". 다시 누를 수 있다
              └─ 앱을 끔 · 서버가 끝남 ──→ 다시 열면 중단됨. 버튼이 없다
```

### 상태와 전이

**지금(1.x)과 같게 보이는 것이 기준이다.** 달라지는 줄에는 "달라짐"을 적었다.

| 시작 상태 | 일어난 일 | 시스템 동작 | 보이는 결과 |
|---|---|---|---|
| 저장된 1.x 대화 | 엶 | 같은 규칙으로 읽는다 | 1.x에서 보던 그대로 |
| 2.x의 답변 | 읽기 · 찾기 · 편집 · 작성 · 셸 · 질문 · 할 일 · 스킬 · 웹 · MCP | 결과의 모양을 1.x와 같은 카드로 읽는다 | 같은 카드. 결과 글 자체는 2.x의 것이다 |
| 〃 | 하위 작업을 맡김 | 기록으로 상태를 정한다 | 카드 · 목록 · 요약이 "실행 중" |
| 답변이 끝났고 하위 작업이 도는 중 | 다음 질문을 보냄 | 그대로 돈다 | 상태가 이어진다 |
| 〃 | 멈춤을 누름 | 그 작업만 멈추라고 요청한다 | "중단 요청 중" → "에이전트 중단됨" |
| 〃 | 멈추지 못함(거절 · 5초 초과 · 연결 없음) | 작업은 그대로 돈다 | 그 줄에 "중단 요청 실패". 버튼이 남는다 |
| 〃 | 멈추라고 했는데 15초 안에 끝나지 않음 | 〃 | "종료 확인 불가". 버튼이 남는다. Claude 대화와 같다 |
| 〃 | 앱을 끔 · 서버가 갑자기 끝남 | 하위 작업도 함께 끝난다 | 다시 열면 "에이전트 중단됨". 버튼이 없다 |
| 하위 작업이 끝남 | 완료 · 실패 · 취소 | 기록이 알린다 | "완료" · "실패" · "중단됨". 완료 묶음으로 옮긴다 |
| 백그라운드 명령이 도는 중 | 출력이 늘어남 | 0.5초마다 읽는다 | 요약의 "실행 중인 명령"에 보인다. **멈춤 버튼은 없다(D-015)** |
| 〃 | 끝남 | 서버가 대화에 넣은 글에서 출력을 가져온다 | 요약에서 빠지고, 카드에 그 명령의 출력이 보인다 |
| 1.x 플러그인을 적어 둠 | 확장 화면에서 엶 | 설정과 서버의 답을 본다 | "이전 필요 · OpenCode 2.x에서 실행되지 않음"(노랑). **새 문구** |
| 다른 까닭으로 실패한 플러그인 | 〃 | 그대로 둔다 | "비활성화". 지금과 같다 |

### 1.x로 도는 동안(전환 전)

- 보이는 것은 지금과 같다. 1.x는 앞에서 도는 하위 작업의 백그라운드 기록을 만들지 않는다.
- 예외 하나: 1.x의 실험 기능으로 하위 작업을 백그라운드에서 돌리면(`metadata.background`) 이제 도는 것으로 보이고 멈춤 버튼이 생긴다. 1.x의 채널은 멈출 수 있다고 알리지 않으므로 누르면 실패를 알린다(§10 선언 경계).

### 파생 UX / 엣지케이스

- 멈춤은 줄의 오른쪽에 있는 아이콘 버튼이다. 줄을 누르면 지금처럼 상세가 열리고, 버튼을 누르면 상세를 열지 않는다. 읽어 주는 이름은 "중단"이다.
- 상세에는 하위 작업이 쓰는 글이 보인다. 아직 글이 없으면 "대기 중"이고, 끝났는데 글이 없으면 "기록을 찾을 수 없습니다"다.
- 하위 작업의 모델 이름이 상세의 머리글에 보인다. 1.x와 같다.
- 결과 글이 1.x와 다른 도구: 읽기(`Read file a.txt, lines 1-3`으로 시작) · 셸(끝에 `Exit code: 3`) · 할 일(`Todos updated: 1/2 completed`). 카드의 종류 · 제목 · 접힘은 같다.
- 터미널에서 나눈 대화를 앱에서 열면 하위 작업의 글은 보이지 않는다. OpenCode의 이력에는 부모의 대화만 있다(0373).

## 6. 범위 / 비범위

- **범위**: OpenCode 대화의 도구 카드 · 오른쪽 패널의 하위 작업과 명령 · 하위 작업의 멈춤 버튼 · 확장 화면의 1.x 플러그인 상태, 그것에 필요한 2.x 어댑터의 값 넷(전체 경로 · 모델 이름 · 마지막 출력 · 플러그인의 상태).
- **비범위**: 앱에 연결하기('전환') · Claude 대화의 화면 · 저장 형식(바꾸지 않는다) · 백그라운드 명령의 멈춤(D-015) · 새 카드나 새 타일 · 1.x 플러그인을 2.x로 고쳐 주기.

| 미룬 항목 | 맡는 곳 | 이 handoff가 남긴 자리 |
|---|---|---|
| 코드 안에서 부른 도구를 카드에 보이기 | 코드 실행 | `describeTool`이 `execute`를 일반 카드로 보인다 |
| 쓸 수 없는 CLI의 까닭과 할 일 | 전환 | 0369 §7 전환 ④ |
| 엔진 설정 폼의 폴더 이름(`features/engine/harnesses/opencode/v1/`) | 전환 | 바꾸지 않았다 |
| 명령이 **도는 동안**의 출력이 보이지 않는 0371의 결함 — 앱이 `shell.output`에 폴더를 넘기지 않는다 | 정하지 않았다. 구현 전에 이 handoff에 더할지 정한다(INDEX 후보 0378 ⑤) | §8의 "끝난 순간 기록이 지워진다"도 폴더를 넘겨 다시 재야 한다. 넘기지 않아도 같은 오류가 난다 |

**릴리스 노트에 적을 것**('전환'이 0369 §6의 표에 더한다)

| 바뀌는 것 | 적을 말 |
|---|---|
| 하위 작업의 멈춤 | 하위 작업은 오른쪽 패널에서 하나씩 멈춘다. 입력란의 멈춤은 답변만 멈춘다 |
| 1.x 플러그인 | OpenCode 2.x는 1.x 플러그인을 실행하지 않는다. 확장 화면에서 이전이 필요한 것을 볼 수 있다. 설정에 적은 플러그인의 경로는 파일이 아니라 폴더여야 한다 |
| 터미널에서 나눈 대화 | 하위 작업이 쓴 글은 앱의 패널에 보이지 않는다 |

## 7. Requirements / Acceptance — `R ↔ AT`

실제 CLI 시험은 2.4.6과 고정 버전(2.6.7)에서 한 벌씩 돈다. 모델은 시험이 띄운 이 PC의 모의 서버다. 화면은 앱의 저장소와 컴포넌트를 그대로 그린다.

| R | AT / AC | 동작 기준 (Given / When / Then) | 보호 시험 원본 → 사본 | 프로덕션 도달 경로 |
|---|---|---|---|---|
| R-01 | AC1 | 1.x 앱이 보관한 대화를 열면 대화 · 할 일 · 오른쪽 패널의 글이 1.x 때와 한 글자도 다르지 않다. 원본을 다시 읽은 뒤에도 같다 | AT-01 | 앱의 DB → `fromLoadedMessage` → `describeTool` · `TranscriptView` |
| R-01 | AC2 | 보관하지 않은 1.x 대화도 같은 카드 · 할 일로 보인다. 다른 것은 0373 §5의 "옮기며 없어지는 것"뿐이다 | AT-01 | 2.x의 이력 → `projectOpenCodeMessages` → 〃 |
| R-02 | AC3 | 같은 일을 2.x에서 시키면 1.x와 같은 카드로 보인다 — 읽기 · 찾기 · 편집 · 작성 · 셸 · 질문 · 할 일 · 스킬 · 웹 · 실패한 도구. **답변 중 · 저장한 뒤 · 다시 연 뒤의 모습이 같다** | AT-02 · IT-01 | 이벤트 → `OpenCodeAnswer` → ACP → 저장소 → `describeTool` |
| R-02 | AC4 | 편집은 바뀐 줄을, 새로 쓴 파일은 쓴 내용을 보인다. 서버가 새 파일의 바뀐 줄을 주어도 같다 | AT-02 · IT-01 · UT | `metadata.files` · 입력의 `content` → `describeTool` |
| R-02 | AC5 | 모델이 작업 폴더 기준이나 `~`로 적은 경로가 전체 경로로 보인다. 이미 전체 경로면 적힌 그대로다 | IT-01 · UT | `normalizeOpenCodeTool` → `file_path` |
| R-04 | AC6 | 하위 작업과 백그라운드 명령의 카드에 모델에게 쓴 시작 안내가 보이지 않는다 | IT-02 · ST-01 · UT | `isOpenCodeStartNotice` → `describeTool` |
| R-04 | AC7 | 답변이 먼저 끝나도 도는 하위 작업은 카드 · 목록 · 요약에서 도는 것으로 보인다. 끝나면 완료 · 실패 · 중단으로 바뀐다 | AT-04 · ST-01 · IT-02 | 백그라운드 기록 → `openCodeActivity` → `withOpenCodeActivity` · `describeTool` |
| R-04 | AC8 | 도는 하위 작업마다 멈춤 버튼이 있고, 누르면 그 작업만 멈춘다. 끝난 것에는 버튼이 없다 | AT-04 · UT | `AgentRow` → `chat:stopBackgroundTask` → `stopTask` → 하위 세션의 취소 |
| R-04 | AC9 | 멈추지 못하면 그 줄에서 실패를 알리고, 다시 눌러 멈출 수 있다 | AT-04 · UT | 요청의 거절 · 기록의 `stop` → `AgentRow` |
| SD-01 | AC10 | 도는 중에 앱을 끄고 다시 켜거나 서버가 갑자기 끝나면 중단된 것으로 보이고 버튼이 없다. 이벤트가 끊긴 사이에 끝난 것도 다시 이으면 끝난 것으로 보인다 | ST-01 · IT-02 | 저장된 기록 → `replay` → `openCodeActivity` |
| SD-01 | AC11 | 백그라운드 명령은 끝날 때까지 도는 것으로 보이고, 끝나면 카드에 그 명령의 마지막 출력까지 보인다 | ST-01 · IT-02 · UT | 서버가 대화에 넣은 글 → `result` → `openCodeActivity` |
| SD-01 | AC12 | 하위 작업이 답하는 모델의 이름이 패널에 보인다 | IT-02 · UT | `session.step.started` → `model` → 백그라운드 호출 |
| R-03 | AC13 | 1.x 플러그인은 "이전 필요 · OpenCode 2.x에서 실행되지 않음"으로, 2.x 플러그인은 "활성화"로 보인다 | AT-03 · IT-03 | `plugin.list` · 설정 파일 → `projectCatalog` → `toggleConnection` |
| R-03 | AC14 | 대화가 없어도 설정에 파일로 적은 플러그인은 이전이 필요하다고 안다. 다른 까닭으로 실패한 것은 이전하라고 하지 않는다 | AT-03 · IT-03 · UT | `declaredPlugin` · `OLD_PLUGIN` |
| AR-01 | AC15 | 2.x의 어댑터는 여전히 앱에 닿지 않는다. 새 시험은 배치 규칙에 등록되고, 화면의 코드는 하네스 경계를 지킨다 | 0370의 IT · 규칙 검사 | `ui-thread-rules.mjs` · `harness-boundary.mjs` |

| 이름 | 보호 시험 원본(`tests/`) | 사본(`app/`) |
|---|---|---|
| AT-01 · AT-02 | `opencode-v2-screen.cli.integration.test.ts`(시험 둘) | `scripts/e2e/` |
| AT-03 | `opencode-v2-plugins.cli.integration.test.ts` | `scripts/e2e/` |
| AT-04 | `opencode-v2-panel.cli.integration.test.ts` | `scripts/e2e/` |
| ST-01 | `opencode-v2-panel-lifecycle.cli.integration.test.ts` | `scripts/e2e/` |
| IT-01 | `opencode-v2-cards.integration.test.ts` | `scripts/e2e/` |
| IT-02 | `opencode-v2-activity.integration.test.ts` | `scripts/e2e/` |
| IT-03 | `opencode-v2-plugins.integration.test.ts` | `scripts/e2e/` |
| fixture | `opencode-v2-{window,panel,screen,fake-app}.testfixture.ts` · `opencode-1x-screen.golden.json` | `scripts/e2e/` |
| 회귀 | 0373의 6파일 · 0372의 7파일(ΔV1의 셋 포함) · 0371의 6파일 · 0370의 5파일 · 0359의 `session-events-storage.testfixture.ts` · 0340의 `execution-layout.test.mjs`(`gate.json`에 있다) | 그대로 |

0369 §7의 조건 다섯은 1 → AC1 · AC2, 2 → AC3 · AC4 · AC5, 3 → AC13 · AC14, 4 → AC8 · AC9, 5 → AC6 · AC7 · AC10이다.

### AC 검증 주의사항

- AC1의 기준은 `opencode-1x-screen.golden.json`이다. 바꾸기 전의 화면 코드(`26bacca0`과 같다)가 같은 대화를 그린 글이다. 바뀐 뒤의 코드로 다시 만들지 않는다.
- AC1 · AC3은 HTML로 그린 글을 견준다. 색과 자리는 보지 않는다. 시각("N분 전")은 지우고 견준다.
- AC3은 카드의 종류 · 상태 · 제목을 모두 견주고, 본문은 1.x와 같은 다섯 종류(편집 · 작성 · 검색 · 질문 · 실패한 편집)만 견준다. 나머지는 결과 글이 2.x의 것이다(§5).
- AC7 ~ AC9는 가짜 DOM에 그린 실제 패널의 버튼을 누른다. 요청은 앱의 처리기(`BackgroundController`)를 거쳐 실제 서버까지 간다.
- AC9의 "멈추지 못함"은 멈추라는 요청만 닫힌 포트로 보내 만든다. 그 뒤에 길을 돌려놓고 다시 누른다.
- AC10의 서버 종료와 끊김은 실제 CLI로 순서를 맞추기 어려워 0371의 가짜 서버로 본다.
- AC1만 앞 handoff를 붙인 트리에서 이미 통과한다. 바뀌면 안 되는 것을 지키는 시험이기 때문이다.

## 7-A. V / Trace Matrix

- 기준 V: 없음. 0370 ~ 0373과 같은 트리에 놓이지만 모두 PASS하기 전에 쓴 plan이라 상속하지 않는다. 그 보호 시험은 `VP-04`와 `VP-07`이 그대로 다시 돌린다.
- 모든 노드가 `NEW`이거나 앞의 것을 바꾸는 `CHANGED`다. `INHERITED`는 없다.
- `NOT_REQUIRED`는 없다. `gate.json`의 pair와 아래 표가 같다.

### Node registry

| Node | 레벨 | 계약 / 본문 절 | provenance | 기준선 출처 / 대체 node |
|---|---|---|---|---|
| R-01 | R | AC1 · AC2 — 1.x에서 나눈 대화의 모습 / §5 · §7 | NEW | — |
| R-02 | R | AC3 ~ AC5 — 2.x의 도구 카드 / §5 · §7 | NEW | — |
| R-03 | R | AC13 · AC14 — 1.x 플러그인 / §5 · §7 | NEW | — |
| R-04 | R | AC6 ~ AC9 — 도는 하위 작업을 보고 멈추기 / §5 · §7 | NEW | — |
| SD-01 | SD | AC10 ~ AC12 — 맡긴 일의 시작부터 끝까지 / §9 · §13 | NEW | — |
| AR-01 | AR | AC15 — 배치 등록과 하네스 경계 / §11 | CHANGED | 0373 AR-01 |
| AR-02 | AR | 도구의 결과 → 저장 → 카드, 기록 → 저장 → 패널, 목록 → 상태의 배선 / §9 | NEW | — |
| MD-01 | MD | 맡긴 일의 상태와 출력 · 패널의 목록 · 멈춤 줄 / §10 | NEW | — |
| MD-02 | MD | 도구의 결과를 카드로 읽기 / §10 | CHANGED | 0262의 1.x 해석 |
| MD-03 | MD | 상태의 색과 글 / §10 | CHANGED | 0332의 규칙 |
| MD-04 | MD | 어댑터의 값 넷 — 마지막 출력 · 모델 이름 · 전체 경로 · 플러그인의 상태 / §10 | CHANGED | 0371 · 0372 · 0373의 모듈 |

### Pair registry

| Pair | left ↔ right | requiredness | production path `start → edges → end` | 시험 (보호 원본 / UT) | 핵심 자리(§10) | 작업 |
|---|---|---|---|---|---|---|
| VP-01 | R-01 ~ R-04 ↔ AT-01 ~ AT-04 | REQUIRED | 실제 CLI → 어댑터 → ACP → 앱의 저장소 → 카드 · 패널 → 멈춤 → 하위 세션의 취소 | 보호 AT 셋(시험 다섯) | C1 ~ C26 | T3 |
| VP-02 | SD-01 ↔ ST-01 | REQUIRED | 맡김 → 답변 끝 → 끝남 · 실패 · 앱을 끔 → 다시 열기 | 보호 ST-01 | C1 · C8 · C13 ~ C20 | T3 |
| VP-03 | AR-02 ↔ IT-01 · IT-02 · IT-03 | REQUIRED | 가짜 서버의 이벤트 → 앱의 저장소 → 화면의 값 · 설정 파일과 목록 → 상태 | 보호 IT 셋 | C1 ~ C8 · C12 ~ C26 | T2 |
| VP-04 | AR-01 ↔ IT | REQUIRED | `v2/index.ts` → import 그래프 · `ui-thread-rules.mjs` → 배치 검사 | 0370 · 0373의 경계 시험 · 0340의 `execution-layout` · `harness-boundary` | — | T3 |
| VP-05 | MD-01 ~ MD-03 ↔ UT | REQUIRED | `openCodeActivity` → `describeTool` · `withOpenCodeActivity` → `AgentRow` · `toggleConnection` | UT — OpenCode 화면 폴더 전체와 확장 화면의 `lib` | C1 ~ C12 | T1 |
| VP-06 | MD-04 ↔ UT | REQUIRED | 이벤트 · 설정 파일 → `v2/{background,session,tools,events,history,catalog,configured-resources}.ts` | UT 여덟 | C13 ~ C26 | T2 |
| VP-07 | 0370 ~ 0373 · 0378의 SD · AR ↔ ST · IT | REGRESSION | 앞 plan들의 §9의 경로 | 0370의 보호 넷 · 0371의 셋 · 0372의 다섯(ΔV1의 ST 셋 포함) · 0373의 하나 · 0378의 넷 | — | T3 |

# Part II — Technical Design

> 좌표는 0370 · 0371 · 0378과 0372의 r1을 구현한 트리에 0372의 정정(ΔV1) · 0373과 이 handoff의 참조 구현([`prototype.patch`](prototype.patch))을 차례로 붙인 트리의 줄이다. "지금 코드"의 좌표는 `26bacca0`의 것이다. `v2/`는 `app/src/agent/adapters/opencode/` 아래, `opencode/`는 `app/src/renderer/src/features/chat/harnesses/opencode/`다.

## 8. Research — 현재 코드와 계약

### 표 A — 지금 화면과 2.x 서버

| 주제 | 지금 코드 | 2.x 서버 | 할 일 |
|---|---|---|---|
| 끝났는지 | 도구의 결과가 있으면 끝난 것이다(`shared/history-panels/tool.ts:200`) | 하위 작업과 백그라운드 명령은 시작하자마자 결과를 보낸다 | 백그라운드 기록이 있으면 그것으로 정한다(D-501) |
| 카드에 보이는 글 | 결과의 글 | 시작했다고 모델에게 알리는 영어 글 | 보이지 않는다(D-502) |
| 끝난 명령의 출력 | 결과에 들어 있다 | 끝나면 기록을 바로 지운다. 대화에 넣는 글에만 있다 | 그 글에서 꺼낸다(D-503) |
| 하나만 멈추기 | OpenCode의 패널에는 버튼이 없다 | 하위 세션을 취소할 수 있다(0371 D-212) | 줄마다 버튼을 둔다 |
| 바뀐 줄 | `metadata.filediff`(앞 · 뒤 전체)나 `metadata.files[]`의 `diff` · `patch`(`v1/toolPresentation.ts:33-43`) | `metadata.files[]`의 `file` · `patch` | 두 모양을 함께 읽는다(D-504) |
| 새로 쓴 파일 | 바뀐 줄이 없어 쓴 내용을 보인다 | 2.7.0만 바뀐 줄을 준다 | 쓴 내용을 보인다(D-505) |
| 파일의 경로 | 전체 경로 | 모델이 작업 폴더 기준이나 `~`로도 적는다 | 어댑터가 전체 경로로 바꾼다(D-506) |
| 스킬의 이름 | 입력의 `name` | 입력의 `id` | 둘 다 읽는다 |
| 하위 작업의 모델 | 도구의 부가 정보(`v1/activity.ts:226`) | 하위 세션의 `session.step.started` | 백그라운드 기록에 넣는다 |
| 1.x 플러그인 | 실행한다 | 실행하지 않는다. 목록에 실패로 적거나 아예 넣지 않는다 | 새 상태 값(D-507) |

### 표 B — 실측

2.4.6 · 2.6.7 · 2.7.0의 결과가 같으면 하나만 적었다.

| 재 본 것 | 결과 | 설계에 준 영향 |
|---|---|---|
| **하위 작업** — 이벤트가 오는 차례 | `session.tool.progress` → 작업 목록에 `running` → `session.tool.success`(`status: 'running'`) → 하위 세션의 답변 → 작업 목록에 `completed` | 작업의 기록이 늘 도구의 결과보다 먼저 온다. "완료"로 깜빡이지 않는다 |
| 하위 작업의 모델 | 하위 세션의 `session.step.started`에 `{id, providerID}` | AC12 |
| **백그라운드 명령** — 끝난 뒤 `client.shell.output` | `ShellNotFoundError`. 끝난 순간 기록이 지워진다 | 0.5초마다 읽던 것의 마지막 조각을 잃는다(D-503) |
| 끝난 뒤 대화에 들어오는 글 | `<background-result kind="shell" … command="명령">` 다음 줄부터 출력, 닫는 태그. 명령의 `>`와 줄바꿈을 바꿔 적지 않는다 | 태그의 끝을 명령의 글로 찾는다 |
| 〃 실패 · 출력 없음 · 긴 출력 | 끝에 `Exit code: 3` · `(no output, exit code 0)` · 가운데를 줄이고 `[lines 643-5376 of 6000 cut …]` | 그대로 보인다. 잘렸다는 표시를 따로 만들지 않는다 |
| 멈춘 명령 | 이 글을 보내지 않는다 | 그때까지 읽은 출력을 보인다 |
| **도구 카드** — 앱이 켜는 도구를 모두 실제로 부름 | 1.x와 다르게 보인 것은 다섯이다 — 하위 작업 · 백그라운드 명령 · 스킬의 제목 · 상대 경로의 "소스" · 2.7.0의 작성 | AC3 ~ AC6 |
| 0이 아닌 종료 코드 | 도구는 실패가 아니다. 글의 끝에 `Exit code: 3` | 1.x와 같다 |
| 웹 페이지 읽기 | 2.7.0에는 도구가 없어 실패한다 | '코드 실행'이 맡는다 |
| 모델 이름이 `gpt-5`일 때 | `edit` · `write` 대신 `patch`가 온다. 결과의 모양은 `edit`와 같다 | IT-01이 함께 본다 |
| **플러그인** — 1.x 형식을 폴더나 npm으로 적음 | 목록에 `failed`. 까닭은 "Plugin must export a default definition …" | 이 글이면 이전 대상이다(D-507) |
| 〃 다른 까닭의 실패 | "Plugin failed to load" · "Duplicate plugin ID: …" | 이전하라고 하지 않는다 |
| 〃 설정에 파일의 경로로 적음 | 목록에 없다. 서버는 폴더만 읽는다 | 설정 파일을 읽어 안다 |
| 〃 `plugin` · `plugins` 폴더에 넣음 | 파일(`.ts` · `.js`)과 폴더를 읽는다 | 설정에 적지 않은 것도 목록에 보인다 |
| 경로를 푸는 규칙 | `file://`은 경로로, `./` · `../`은 설정 파일의 폴더 기준, 나머지는 그대로 | 같은 규칙으로 풀어야 설정의 것과 서버의 것이 한 줄이 된다 |
| **1.x의 대화** — 같은 대화를 바꾸기 전 화면으로 그린 글 | 기준 파일로 남겼다(`opencode-1x-screen.golden.json`) | AC1 · AC2 |

### 표 C — 첨부 설계 · 앞 handoff와 다른 점

번호는 0373 §8 표 C에 이어진다.

| # | 첨부 설계 · 앞 handoff | 실제 | 이 handoff가 한 일 |
|---|---|---|---|
| C-41 | 0371의 참조 구현은 명령이 끝난 뒤 한 번 더 읽어 마지막 출력을 보인다 | 끝난 순간 서버가 기록을 지워 읽을 수 없다. 마지막 0.5초의 출력이 빠진다 | 서버가 대화에 넣은 글에서 꺼낸다(D-503) |
| C-42 | 편집 · 질문 · 할 일의 결과가 같은 카드로 보이면 된다(0369 §7 화면 2) | 그 셋은 이미 같다. 어긋나는 것은 표 B의 다섯이다 | 다섯을 고치고, 켜는 도구를 모두 견주는 시험을 둔다 |
| C-43 | 1.x 플러그인은 서버의 목록과 설정을 견줘 안다(0372 §9) | 목록의 `failed`에는 다른 까닭의 실패도 섞여 있다. 설정에만 있는 것에도 까닭이 여럿이다 | 확실한 두 경우만 이전 대상으로 본다(D-507) |

### 전수 조사

| 대상 | 검색 / 방법 | N | 의미 |
|---|---|---:|---|
| 도구의 결과를 카드로 읽는 곳 | `rg "describeTool\("`(시험 · 정의 밖) | 1 | `transcript/ToolCard.tsx:24`. 여기에 기록을 넘기면 된다 |
| 패널의 목록을 만드는 곳 | `rg "'sessionPanelModel'"`(시험 밖, `opencode/`) | 1 | `rightpanel/tiles.tsx:23`. 요약 · 목록 · 상세가 모두 이 값을 쓴다 |
| 결과가 끝을 뜻한다고 보는 곳(`opencode/`) | census A의 `toolRunOutcome` | 4 | 카드 1은 고쳤다. 질문 · 할 일 · 읽기 묶음의 셋은 백그라운드로 넘어가지 않아 그대로다 |
| 멈출 수 있는지 정하는 곳 | `rg "canStopBackgroundTask\("`(시험 · 정의 밖) | 2 | Claude의 패널과 `activity.ts`. 규칙은 하나다(`lib/backgroundPresentation.ts:11`) |
| 상태 값을 글로 바꾸는 곳 | `rg 'nativeResources\.\$\{'`(시험 밖) | 3 | 플러그인의 상세 · MCP의 상세 · 입력란의 첨부 메뉴. 플러그인은 첫째에만 보인다 |

### 수치 / 전칭 표현 검산

- "작업의 기록이 늘 먼저 온다": 하위 작업과 명령을 세 버전에서 맡겨 이벤트의 차례를 적었다. 순서가 바뀌어도 "완료"가 잠깐 보일 뿐 끝의 상태는 같다.
- "켜는 도구를 모두": 앱이 켜는 도구 열둘 가운데 열은 IT-01이, 질문은 AT-02가, 하위 작업은 IT-02가 부른다. IT-01은 홈 폴더의 파일 · 2.7.0의 작성 · MCP 도구도 함께 본다.

## 9. Architecture / Data & Control Flow — AS-IS → TO-BE

### AS-IS — 현재 구조와 문제 발생 경로

```text
서버의 이벤트 → v2/events.ts · v2/background.ts → ACP → 앱의 저장소
   ├ 대화의 도구 결과 ─→ opencode/v1/toolPresentation.ts ─────→ 카드
   │                 └→ shared/history-panels(결과 = 끝) ─→ 패널의 요약 · 목록 · 상세
   └ 백그라운드 기록 ──→ 결과가 오면 더 보지 않는다
플러그인 → v2/catalog.ts(failed) → 확장 화면의 "비활성화"
```

- 현재 책임 소유자: 끝났는지는 대화의 도구 결과가 정한다. OpenCode의 화면은 백그라운드 기록을 결과가 오기 전까지만 읽는다.
- 현재 오류/정리 경로: 하위 작업을 멈출 자리가 없다. 요청이 실패할 일도 없다.
- 문제의 직접 원인: 2.x의 결과는 "시작했다"는 뜻이다. 끝을 아는 기록이 이미 저장소에 있는데 화면이 읽지 않는다.

### TO-BE — 변경 후 목표 구조와 동작 경로

```text
서버의 이벤트 → v2/events.ts(전체 경로) · v2/background.ts(마지막 출력 · 모델) → ACP → 앱의 저장소
   ├ 대화의 도구 결과 ─→ opencode/toolPresentation.ts(1.x · 2.x) ┐
   └ 백그라운드 기록 ──→ opencode/activity.ts ──────────────────┤
                                                              ├→ transcript/ToolCard.tsx      카드
                                                              └→ rightpanel/model.ts          요약 · 목록 · 상세
                                                                    └ rightpanel/AgentRow.tsx [멈춤]
                                                                        ▼ chat:stopBackgroundTask   ← 그대로
                                                                 BackgroundController → 하위 세션의 취소(0371)
설정 파일 → v2/configured-resources.ts ┐
plugin.list → v2/catalog.ts ──────────┴→ projectCatalog(그대로) → connectionTone.ts → "이전 필요"
```

- 변경 후 책임 소유자: 맡긴 일의 상태와 출력은 `activity.ts` 하나가 정한다. 멈출 수 있는지는 지금처럼 `canStopBackgroundTask`다.
- 변경 후 오류/정리 경로: 요청이 연결에 닿지 못하면 줄이 스스로 실패를 기억하고, 닿았으면 기록의 `stop` 상태가 알린다. 작업이 끝나면 둘 다 보이지 않는다.
- 유지되는 불변식 / 의도적으로 바뀌는 불변식: 저장 형식 · 공통 규칙(`shared/history-panels`) · Claude의 화면은 그대로다. "결과가 오면 끝"이라는 규칙만 OpenCode의 화면에서 바뀐다.

### AS-IS → TO-BE Delta

| 비교 축 | AS-IS | TO-BE | 변경 이유 / 요구 연결 |
|---|---|---|---|
| 책임/소유권 | 끝났는지를 도구의 결과가 정한다 | 백그라운드 기록이 있으면 기록이 정한다 | D-501 · AC7 · AC10 |
| data/control flow | 카드와 패널이 결과만 읽는다 | 같은 함수가 기록을 겹쳐 준다 | AC6 · AC11 |
| state/contract | 네이티브 자원의 상태 여덟 | 아홉 — `needs-migration` | D-507 · AC13 |
| 〃 | 도구의 경로가 모델이 적은 대로 | 전체 경로. 원래 입력은 따로 남긴다 | D-506 · AC5 |
| error/lifecycle | 끝난 뒤 한 번 더 읽는다 | 끝나면 그만 읽고, 대화에 들어온 글을 쓴다 | D-503 · AC11 |
| 파일의 자리 | 해석이 `v1/`에 있다 | 버전으로 나누지 않는다 | D-504 · AC1 |
| test seam/관측점 | 순수 함수에 도구 호출만 넣는다 | 기록을 인자로 함께 넣는다 | VP-05 |

### 핵심 책임 분리

| 책임 | 지금 | 이후 | 근거 |
|---|---|---|---|
| 맡긴 일이 끝났는가 | 도구의 결과 | 백그라운드 기록 | D-501 |
| 결과의 글이 무엇인가 | 결과의 글 | 시작 알림이면 기록의 출력 | D-502 |
| 하나를 멈출 수 있는가 | Claude의 패널만 묻는다 | OpenCode도 같은 규칙에 묻는다 | D-212 |
| 플러그인을 이전해야 하는가 | 정하지 않는다 | 어댑터가 정한다. 화면은 상태 값만 본다 | D-507 |

**다음 handoff와의 계약**

- '코드 실행'은 `execute`의 카드를 `describeTool`에 더한다. 지금은 이름표에 없는 도구라 일반 카드로 보인다.
- '전환'은 `app/scripts/harness-boundary.mjs:128`의 `toolPresentation.ts` 허용을 정리한다. 이제 화면의 그 파일은 버전 폴더를 부르지 않는다. 규칙의 시험이 그 경로를 본보기로 쓰므로 함께 고친다.
- 이력을 화면의 메시지로 바꾸는 규칙(전체 경로)이 바뀌었지만 커서의 `KIND`는 올리지 않았다. 2.x로 보관한 대화가 아직 없다. 전환 뒤에 그 규칙을 고치면 올려야 한다(0373 §9).
- 같은 까닭으로 앞 handoff의 보호 시험 원본 셋을 고쳤다(§18).

## 10. 계약 / 타입 / 강제 지점

자리는 `opencode/`(화면)나 `v2/`(어댑터) 아래의 파일이다. 앞이 비면 바로 앞의 파일과 같다.

| V node / pair | 계약/필드 | SSOT | 누가 | 언제 강제 — 자리 목록 | 자리 검색 · 제외 | 핵심 | 규칙 칸 → UT 입력 칸 | 실패 의미 |
|---|---|---|---|---|---|---|---|---|
| MD-01 / VP-05 | 맡긴 일의 상태 · 출력 · 멈출 수 있음 | `openCodeActivity` | 화면 | `activity.ts:24-41` · `useActivity.ts:7-12` | census A | `C1` — AC7 · AC10 · AC11 | 기록 없음 · 앞에서 도는 명령 · 도는 중 · 완료 / 실패 / 멈춤 / 강제 종료 · 끝났다는 기록 없이 연결이 끝남<br>출력 있음 / 없음 · 잘림 / 안 잘림<br>이어진 연결 · 끊긴 연결 · 다른 연결의 기록 · 요청 중 · 요청 실패 | 도는 것이 완료로 보이거나, 끝난 것이 계속 도는 것으로 보인다 |
| 〃 | 요약 · 목록 · 상세의 상태 | `withOpenCodeActivity` | 패널 | `rightpanel/model.ts:15-31` · `tiles.tsx:18-25` · `AgentViews.tsx:56-61` | 〃 | `C8` — AC7 · AC11 | 하위 작업 / 명령 × 기록 있음 / 없음 | 카드와 패널이 다른 말을 한다 |
| 〃 | 멈춤 | `AgentRow` | 줄 | `rightpanel/AgentRow.tsx:24-42 · 50-74` | 〃 | `C9` · `C10` · `C11` · M2 — AC8 · AC9 | 버튼 있음 / 없음 · 요청 중 · 확인 중 · 확인 불가 · 요청 실패(기록 / 거절) · 다시 누름 · 실패한 뒤 끝남 | 멈출 수 없거나, 실패를 모른다 |
| MD-02 / VP-05 | 시작 알림인가 | `isOpenCodeStartNotice` | 카드 · 상세 | `toolPresentation.ts:103-104 · 128` · `AgentViews.tsx:57` | 〃 | `C5` · M1 — AC6 | 시작 알림 / 보통 결과 × 기록 있음 / 없음 | 모델에게 쓴 영어 글이 보이거나, 보통 결과가 사라진다 |
| 〃 | 카드의 상태 | `describeTool` | 카드 | `toolPresentation.ts:153` · `transcript/ToolCard.tsx:23-31 · 51 · 102-103` · `ToolBody.tsx:197 · 245` | 〃 | `C7` — AC7 | 기록 있음 / 없음 | 도는 하위 작업의 카드가 멈춰 보인다 |
| 〃 | 바뀐 줄과 쓴 내용 | `file` · `describeTool` | 〃 | `toolPresentation.ts:36-46 · 111-125` | 〃 | `C2` · `C3` · `C4` — AC3 · AC4 | 1.x의 세 모양 · 2.x의 모양 · 깨진 값<br>결과 전의 입력(1.x의 이름 / 앱의 이름) · 여러 곳 고침 · 작성 × 바뀐 줄 있음 / 없음 · 경로 없음 · 고치지 않는 도구 | 편집의 카드가 비거나, 작성의 카드에 `+`가 붙은 원문이 보인다 |
| 〃 | 스킬의 제목 | 〃 | 〃 | `toolPresentation.ts:144` | — | `C6` — AC3 | `name` · `id` · 스킬이 아닌 도구 | 어느 스킬인지 알 수 없다 |
| 〃 | 질문 · 할 일 | `questionAnswers` · `readSuccessfulTodos` | 〃 | `toolPresentation.ts:57-100` | census A | — (바꾸지 않았다. AT-01 · AT-02가 본다) | 지금 있는 시험 | 답이나 목록이 비어 보인다 |
| MD-03 / VP-05 | 이전 필요의 색과 글 | `toggleConnection` | 확장 화면 | `connectionTone.ts:7-16 · 38-45` · `NativeResourceDetail.tsx:30` · `ko.ts:727` · `en.ts:723` | census D | `C12` · M3 — AC13 | 목록의 것 / 대화의 관측 × 관측 없음 · 켬 / 끔 | 실행되지 않는 플러그인이 꺼 둔 것으로 보인다 |
| MD-04 / VP-06 | 끝난 명령의 출력 | `OpenCodeBackground.result` | 어댑터 | `background.ts:89-95 · 124-145 · 157-182 · 199-204` | census B | `C13` · `C15` · `C16` · `C18` — AC11 · AC6 | 명령 / 하위 작업 / 모르는 번호 · 도는 중 · 끝남 · 닫힘<br>태그 안 · 여는 태그 없음 · 닫는 태그 없음 · 명령에 `>`와 줄바꿈 · 서버가 고쳐 적은 명령 | 마지막 출력이 빠지거나 태그가 보인다 |
| 〃 | 그 글이 온 자리 | `receive` | 〃 | `session.ts:412-414 · 553 · 567-573 · 595` | 〃 | `C19` · M4 — AC11 | 도는 중에 옴 · 끊긴 사이에 옴 · 같은 글이 다시 옴 | 끊긴 사이에 끝난 명령의 출력이 없다 |
| 〃 | 하위 작업의 모델 | `OpenCodeBackground.model` | 〃 | `background.ts:105-111 · 175` · `session.ts:515-516` | 〃 | `C14` · `C17` · `C20` — AC12 | 처음 · 같은 모델 · 다른 모델 · 모르는 세션 · 부모의 답변 | 상세의 머리글이 빈다 |
| 〃 | 파일의 전체 경로 | `normalizeOpenCodeTool` | 〃 | `tools.ts:22-51` · `events.ts:247` · `history.ts:272` | census C | `C21` · M5 · M6 · M7 — AC5 | 상대 · 위 폴더 · 전체(정리되지 않은 것 포함) · `~/` · `~` · `~a` · 글이 아님 · 경로 없는 도구 | "소스"에서 빠지거나, 앱을 띄운 폴더의 파일로 보인다 |
| 〃 | 플러그인의 경로 | `locate` · `declaredPlugin` | 〃 | `configured-resources.ts:94-109 · 173-190` | census D | `C22` · `C23` — AC14 | `file://` · `./` · `../` · 전체 경로 · 이름 · 깨진 주소 × 파일 / 폴더 / 없음 | 설정의 것과 서버의 것이 두 줄이 되거나, 이전이 필요한 것을 모른다 |
| 〃 | 폴더에서 찾는 플러그인 | `folderPlugins` | 〃 | `configured-resources.ts:111-125` | 〃 | `C24` — AC13 | `.ts` · `.js` · 폴더 · 다른 파일 · 끊긴 링크 · 폴더 없음 | 켜진 플러그인이 목록에 없다 |
| 〃 | 상태 값 | `openCodePlugin` · `OLD_PLUGIN` | 〃 | `configured-resources.ts:127-141` · `catalog.ts:20-21 · 66-67` | 〃 | `C25` · `C26` — AC13 · AC14 | 켜짐 · 1.x 형식 · 다른 까닭의 실패 · 설정에만 있음 | 고장 난 2.x 플러그인을 이전하라고 한다 |

- 핵심 자리의 기준: **틀리면 도는 일이 끝난 것으로 보이거나, 멈출 수 없거나, 카드의 내용이 1.x 때와 달라지는 자리**다. 원문 인용(`cite`)은 §7의 문장이고 전부 `gate.json`에 있다.
- 줄 하나가 계약인 것(M1 ~ M7)은 항 변이 대신 그 줄을 바꾸는 변이를 등록했다.

**등록 변이가 찾는 글 — 구현자가 이 글자 그대로 적는다.** 다르면 게이트가 SKIP을 찾은 것으로 센다.

| 파일 | 글 |
|---|---|
| `opencode/toolPresentation.ts` | `record(call.result?.structuredOutput).status === 'running'` |
| `opencode/rightpanel/AgentRow.tsx` | `setRefused(true)`(그 줄에 이것만) |
| `features/skills/lib/connectionTone.ts` | `'needs-migration': 'amber',` |
| `v2/session.ts` | `this.deps.send({ facts: this.background.result(String(metadata?.shellID), text) })` |
| `v2/tools.ts` | `.replace(/^~(?=$\|[\\/])/, homedir())` |
| `v2/events.ts` · `v2/history.ts` | `normalizeOpenCodeTool(tool.name, tool.input, directory)` · `normalizeOpenCodeTool(tool, given, cwd)` |

**census 네 벌**(저장소 루트, 참조 구현을 붙인 트리 — 모두 종료 0 · 미분류 0 · 목록만 0). 검색 · 운반 후보 · 목록 · 제외는 A 55 · 36 · 40 · 15, B 17 · 15 · 16 · 1, C 15 · 11 · 11 · 4, D 22 · 17 · 20 · 2다.

```bash
T=.agents/skills/handoff-verify/scripts/site_census.mjs
V=app/src/agent/adapters/opencode/v2; O=app/src/renderer/src/features/chat/harnesses/opencode
K=app/src/renderer/src/features/skills; I=app/src/renderer/src/shared/i18n/resources
# A — 도구가 맡긴 일의 상태가 화면까지 가는 자리
node $T --search "rg -nH -g !*.test.ts -g !*.testfixture.ts 'penCodeActivity|isOpenCodeStartNotice|toolRunOutcome|\bactivity\b|\boutcome\b|requestBackgroundTaskStop|canStopBackgroundTask' $O" \
  --sites $O/activity.ts:24-41,$O/useActivity.ts:7-12,$O/toolPresentation.ts:63,$O/toolPresentation.ts:89,$O/toolPresentation.ts:103-106,$O/toolPresentation.ts:128,$O/toolPresentation.ts:153,$O/rightpanel/model.ts:15-31,$O/rightpanel/AgentRow.tsx:24-42,$O/rightpanel/AgentRow.tsx:50-74,$O/rightpanel/AgentViews.tsx:56-61,$O/rightpanel/tiles.tsx:18-25,$O/transcript/ToolCard.tsx:23-31,$O/transcript/ToolCard.tsx:51,$O/transcript/ToolCard.tsx:102-103,$O/transcript/ToolBody.tsx:197,$O/transcript/ToolBody.tsx:245,$O/transcript/ToolGroup.tsx:55-59 \
  --excluded $O/activity.ts:6-12,$O/useActivity.ts:4,$O/toolPresentation.ts:3-6,$O/toolPresentation.types.ts:17,$O/rightpanel/model.ts:4-8,$O/rightpanel/AgentRow.tsx:5,$O/rightpanel/AgentViews.tsx:6,$O/rightpanel/tiles.tsx:14,$O/transcript/ToolCard.tsx:7,$O/transcript/ToolGroup.tsx:8,$O/composer/composerCatalogState.ts:156
# B — 어댑터가 작업의 기록을 만드는 자리
node $T --search "rg -nH 'background\.(result|model|end|job|tool|sync|close)\(|resultText|run\.(result|output|model)\b|\breceive\(' $V/background.ts $V/session.ts $V/channel.ts" \
  --sites $V/background.ts:89-111,$V/background.ts:135-145,$V/background.ts:157-204,$V/session.ts:401-405,$V/session.ts:412-414,$V/session.ts:494,$V/session.ts:515-516,$V/session.ts:553,$V/session.ts:567-573,$V/session.ts:595,$V/session.ts:906 \
  --excluded $V/session.ts:371
# C — 도구의 이름과 경로를 앱의 것으로 바꾸는 자리
node $T --search "rg -nH -g !*.test.ts -g !*.testfixture.ts 'normalizeOpenCodeTool|file_path|openCodeToolName' $V" \
  --sites $V/tools.ts:22-51,$V/events.ts:247,$V/history.ts:272 \
  --excluded $V/events.ts:13,$V/history.ts:14,$V/approval.ts:6,$V/approval.ts:64
# D — 플러그인의 상태가 목록에서 화면까지 가는 자리
node $T --search "rg -nH -g !*.test.ts -g !*.testfixture.ts 'needs-migration|OLD_PLUGIN|declaredPlugin|folderPlugins|openCodePlugin\(|toggleConnection|\bisFile\(' $V $K app/src/shared app/src/agent/app $I" \
  --sites $V/configured-resources.ts:94-141,$V/configured-resources.ts:173-190,$V/catalog.ts:20-21,$V/catalog.ts:66-67,$K/lib/connectionTone.ts:7-16,$K/lib/connectionTone.ts:38-45,$K/components/customize/NativeResourceDetail.tsx:30,app/src/shared/native-resources.ts:18,$I/ko.ts:727,$I/en.ts:723 \
  --excluded $K/components/customize/NativeResourceDetail.tsx:8,$K/lib/connectionTone.ts:67
```

- 제외한 줄: import와 형 선언 · 주석 · 대화를 닫는 자리(`session.ts:371`) · 이름만 바꾸는 승인(`approval.ts:64`) · 앱이 관리하는 MCP의 대표 상태(`connectionTone.ts:67`, 플러그인이 아니다).

- **선언 경계**
  - 도는 하위 작업에 이어서 지시한 호출은 앞 호출의 줄에만 도는 것으로 보인다. 뒤의 호출은 시작 알림만 받아 "완료"로 보인다. 작업의 기록이 앞 호출에만 붙기 때문이다(0371).
  - 하위 작업이 한 번 끝난 뒤 스스로 다시 도는 것은 완료로 보인다. 0371이 첫 끝에서 기록을 닫는다.
  - 서버가 살아 있는 대화가 하나도 없으면 폴더나 npm의 1.x 플러그인은 "비활성화"로 보인다. 그 플러그인을 읽어 봐야 1.x 형식인지 알 수 있다. 대화를 열면 바뀐다.
  - 1.x의 실험 기능으로 백그라운드에서 돌린 하위 작업은 멈춤 버튼이 보이지만 누르면 실패를 알린다. 1.x의 채널은 멈출 수 있다고 알리지 않는다. '전환' 뒤에는 없어진다.
  - 프로젝트(`.opencode`)의 플러그인은 확장 화면의 목록에 없다. 지금과 같다 — 그 목록은 사용자의 전역 설정만 보인다.
  - 서버가 적는 까닭의 글("must export a default definition")이 바뀌면 "비활성화"로 보인다. AT-03이 고정 버전을 올릴 때 드러낸다.
- 열린 입력 집합을 판정하는 산출물은 `describeTool` 하나다. 모르는 도구는 이름과 입력을 그대로 보이는 일반 카드가 된다. 모르는 모양의 `files`는 건너뛴다.
- 같은 규칙이 두 자리에 있는 것은 둘이다. 도구의 경로는 답변 중(`events.ts`)과 다시 연 뒤(`history.ts`)가 같은 함수를 쓰고, IT-01이 둘의 카드를 견준다. 플러그인의 경로를 푸는 규칙은 서버의 것을 옮겨 적었고, AT-03이 실제 서버의 목록과 견준다.
- 선택적 필드의 뜻: `activity`가 없으면 도구의 결과가 끝이다. `task.stop`이 없으면 멈추라고 한 적이 없다. `observations`가 없으면 목록의 상태만 본다.
- 시간·부하에 기대는 시험: 없다. 실제 CLI 시험은 하위 작업의 모델 응답을 시험이 붙잡아 두고, 상태가 보일 때까지 기다린다.

## 11. 구현 설계

규범은 §3 · §5 · §7 · §10이다. [`prototype.patch`](prototype.patch)는 그것을 지키는 한 벌이다 — 생산 21 파일 · UT 19 · 배치 규칙 1 · 문서 4. 보호 사본은 들어 있지 않다.

```bash
git apply docs/handoff/0374-opencode-v2-screen/prototype.patch   # 0372의 정정(ΔV1)과 0373의 참조 구현까지 붙인 트리에 그대로 붙는다
```

앞의 구현이 참조 구현과 다르면 `v2/` 아래와 `ui-thread-rules.mjs`의 부분이 어긋날 수 있다. 그 부분은 앞의 구현을 기준으로 손으로 맞추고 구현 보고에 적는다. 화면의 파일 가운데 앞 handoff가 함께 고치는 것은 글 파일(`ko.ts` · `en.ts`, 0370)뿐이다.

| 변경/신규 파일 | 책임 | 변경 내용 | 테스트 seam |
|---|---|---|---|
| `opencode/activity.ts` | 맡긴 일의 상태와 출력 | 새 파일. 백그라운드 기록에서 도구 호출 하나의 것을 읽는다 | 순수. 기록을 인자로 받는다 |
| `opencode/useActivity.ts` | 카드가 기록을 구독 | 새 파일. 자기 호출의 것이 바뀔 때만 다시 그린다 | 컴포넌트의 시험이 바꿔 끼운다 |
| `opencode/toolPresentation.ts` | 도구의 결과를 읽기 | `v1/`에서 옮기고 2.x의 모양을 더한다. 시작 알림 · 기록의 상태 · 작성의 규칙 | 순수 |
| `opencode/transcript/ToolCard.tsx` | 카드 | 기록을 함께 넘긴다 | 가짜 DOM |
| `opencode/rightpanel/model.ts` · `tiles.tsx` | 패널의 값 | 목록에 기록을 겹친다. 요약 · 목록 · 상세가 같은 값을 쓴다 | 순수 |
| `opencode/rightpanel/AgentRow.tsx` | 하위 작업 한 줄 | 새 파일. 상태 · 멈춤 버튼 · 실패 알림 | 요청 함수를 바꿔 끼운다 |
| `opencode/rightpanel/AgentViews.tsx` | 목록과 상세 | 줄을 떼어 내고, 상세에서 시작 알림을 결과로 그리지 않는다 | 가짜 DOM |
| `features/skills/lib/connectionTone.ts` · `ko.ts` · `en.ts` | 상태의 색과 글 | 새 상태 하나 | 순수 |
| `shared/native-resources.ts` | 상태 값 | `needs-migration` | 형 검사가 색과 글의 빠짐을 잡는다 |
| `v2/background.ts` · `v2/session.ts` | 작업의 기록 | 마지막 출력 · 모델 이름. 끝난 뒤의 읽기를 없앤다 | 0371의 가짜 서버 |
| `v2/tools.ts` · `events.ts` · `history.ts` · `approval.ts` | 도구의 이름과 경로 | 전체 경로. 작업 폴더를 인자로 받는다 | 순수 |
| `v2/configured-resources.ts` · `v2/catalog.ts` | 플러그인의 상태 | 경로 풀기 · 파일이면 이전 대상 · 폴더에서 찾기 · 1.x 형식의 까닭 | 임시 폴더 · 가짜 서버 |
| `app/scripts/ui-thread-rules.mjs` | 배치 | 실제 CLI 시험 · 배선 시험 · 바탕 열하나를 허용 목록에 | 0340 |

### 테스트 가능성

- 바꿔 끼우는 자리: 백그라운드 기록 · 요청 함수 · 서버 클라이언트 · 홈 폴더. 모두 인자나 기존 등록 자리다.
- 순서를 관측할 지점: 가짜 서버가 이벤트를 시험이 정한 차례로 보낸다. 실제 CLI 시험은 하위 작업의 모델 응답을 시험이 풀어 줄 때까지 붙잡는다.
- 구현자 주의: 핵심 자리의 oracle이 시험 이름으로 고르는 것이 있으므로 `session.test.ts`의 이름에 든 "마지막 출력" · "고른 모델만" · "끊긴 사이에"는 그대로 둔다. 카드를 가짜 DOM으로 그리는 시험은 `useActivity`를 바꿔 끼워야 한다 — 지금 있는 시험 넷이 그렇다(하나는 `components/rightpanel/`에 있다).

## 12. End-to-end 영향

### producer → consumer

```text
v2/background.ts → 백그라운드 기록 → (ACP · 저장) → backgroundStore ─→ activity.ts → 카드 · 패널
v2/events.ts · history.ts → 도구 호출(전체 경로 + 원래 입력) ─→ toolPresentation.ts · "소스" · 파일 열기
v2/catalog.ts · configured-resources.ts → NativeResource.status ─→ projectCatalog → 확장 화면 · 대화의 자원 목록
```

- producer 기준: 기록의 `toolUseId`는 하위 작업을 띄운 도구 호출의 번호다. 도구의 원래 입력은 `providerTool`에 남는다.
- consumer 파생 규칙: 도구 호출의 번호로 기록을 찾는다. 하위 작업 안에서 띄운 명령은 부모의 번호가 붙은 번호로 찾는다(0371).
- 파생 가능한 합성값이 정본을 우회하지 않는가: 카드와 패널은 상태를 저장하지 않고 그릴 때마다 기록에서 읽는다. 긴 대화의 저장된 요약에는 여전히 "완료"로 적히지만, 읽을 때 기록이 덮는다.

### 부팅/등록/초기화 변경 시 기존 소비처

| 기존 소비처 | 값 증가/변경 시 영향 | 회귀 AC |
|---|---|---|
| `NativeResource.status`를 견주는 곳 셋(`extension-catalog.ts:39 · 50` · `session-resources.ts:97` · `nativeResourceState.ts:37`) | `connected` · `enabled` · `configured`만 따로 다룬다. 새 값은 "그 밖"으로 지나간다 | AC13 · IT-03 |
| 상태를 글로 바꾸는 곳 셋(§8) | 색과 글이 형으로 묶여 있어 빠지면 형 검사가 실패한다 | 형 검사 |
| 도구의 `file_path`를 읽는 곳 — "소스"(`shared/history-panels/projection.ts:716 · 853`) · 승인 창(`toolApproval.ts:7`) · 카드 | 전체 경로를 받는다. 1.x와 같다 | AC5 · AT-02 |
| 1.x로 도는 지금의 앱 | 화면의 코드는 바로 쓰인다. 1.x는 앞에서 도는 하위 작업의 기록을 만들지 않으므로 보이는 것이 같다 | AT-01 · VP-05 |
| Claude의 화면 | 공통 코드는 상태 값 하나와 색 하나만 바뀐다 | VP-05 · 전체 시험 |

## 13. Lifecycle / 오류 / 정리

- 생성/시작: 하위 작업을 맡기면 작업의 기록이 도구의 결과보다 먼저 온다. 그때부터 카드와 목록이 "실행 중"이다.
- 다음 전이: 답변이 끝나고 다음 질문을 보내도 기록이 그대로라 상태가 이어진다. 끝나면 한 번에 바뀐다.
- 취소/중단: 누르면 답이 올 때까지 다시 누를 수 없다. 거절되면 줄에 실패를 알리고 버튼을 되돌린다. 멈춘 하위 작업은 자기가 시작한 명령까지 멈춘다(0371 D-212).
- 종료/quit/crash: 연결이 끝나면 기록이 "끝났다는 증거 없음"으로 닫힌다. 앱이 끝날 때 서버가 하위 작업을 멈추므로 화면은 중단으로 보인다. 저장된 기록은 다시 열 때 되살린 뒤 같은 규칙으로 읽는다.
- retry/timeout/partial failure: 멈추라는 요청이 5초 안에 확인되지 않으면 실패다(0371 §13). 앱은 스스로 다시 시도하지 않는다.
- cleanup/rollback: 카드가 사라지면 구독도 끝난다. 명령의 출력 읽기는 명령이 끝나거나 대화가 닫히면 멈춘다.
- **다중 저장소 쓰기**: 없다. 이 handoff의 화면 코드는 읽기만 한다. 멈추는 요청의 기록은 지금의 `BackgroundController`가 쓴다.

## 14. 성능 / 상한 / 최적화

| 대상 | 상한 |
|---|---|
| 백그라운드 기록이 바뀔 때 카드가 하는 일 | 화면에 떠 있는 카드마다 기록을 한 번 찾는다. 카드 200개 × 작업 50개(출력 64 KB씩)에 0.28 ms |
| 다시 그리기 | 자기 호출의 상태 · 출력 · 멈출 수 있음이 바뀔 때만 |
| 명령의 출력 | 0.5초마다 64 KB(0371). 끝난 뒤의 읽기 한 번이 없어진다. 대화에 들어온 글도 64 KB에서 자른다 |
| 확장 화면의 플러그인 | 설정에 적은 경로마다 파일 확인 한 번, `plugin` · `plugins` 폴더의 항목마다 한 번. 목록을 읽을 때만 한다 |

- 호출 축소로 잃는 것: 끝난 뒤의 출력 읽기를 없앴다. 지금도 늘 실패하던 요청이다(§8 C-41).

## 15. 외부 구현 포트 / 문서 계약 (해당 시)

창과 주고받는 `NativeResource.status`에 값 하나가 는다. `docs/IPC_CONTRACT.md`의 같은 표에 적었다. 저장하는 값이 아니라 이전할 것이 없다.

## 16. 기존 결정·규칙과의 관계

| 기존 결정/규칙 | 출처 | 본문에서 건드리는 문장 | 결과 |
|---|---|---|---|
| 백그라운드 명령은 읽기 전용으로 보인다 | 0263 D-03 | D-015 · AC11 | 유지 |
| 작업 하나를 멈추는 길과, 멈출 수 있다고 알리는 규칙 | ADR-025 | AC8 · AC9 | 유지 — OpenCode가 알리게 된 것은 0371이 바꿨다 |
| OpenCode의 1.x 해석을 `v1` 아래에 둔다 | 0262 D-016 · 0264 D04 | D-504 | 화면의 파일 하나만 바뀐다. API를 부르는 어댑터의 경계는 그대로다 |
| 점의 색 — 노랑은 연결 중 · 인증 필요 | 0332 D-024 | D-507 | 새 상태 하나를 노랑에 더한다 |
| 상세의 점과 글은 토글과 같은 상태를 말한다 | 0332 D-032 | 〃 | 새 상태만 "비활성화"보다 먼저 보인다. 네이티브 플러그인에는 토글이 없다 |
| 목록의 카드에는 상태를 적지 않는다 · 상세의 본문은 상태를 설명하지 않는다 | 0332 D-021 · D-027 · 0367 D-005 | §5 | 유지 — 보조 줄의 점과 글만 쓴다 |
| 답하지 않은 질문은 행을 만들지 않는다 | 0331 D-029 | AC3 | 유지 |
| `features → features` 의존 금지 · 하네스 폴더 격리 | `app/src/renderer/AGENTS.md` | §11 | 유지 |

## 17. 리스크 / 트레이드오프

| 리스크 | 완화/결정 |
|---|---|
| 화면의 코드가 '전환' 전에 앱에 들어간다 | 1.x의 대화를 바꾸기 전과 후로 그려 글이 같은지 본다(AT-01). 화면의 기존 시험을 모두 돌린다(VP-05) |
| 끝난 명령의 출력을 서버가 쓴 글에서 꺼낸다. 모양이 바뀔 수 있다 | 태그를 찾지 못하면 글을 통째로 보인다. ST-01 ③이 두 버전의 실제 글로 본다 |
| 1.x 형식인지를 서버의 영어 글로 가린다 | 다른 단서가 없다. 틀려도 "비활성화"로 보일 뿐이다 |
| 기록이 없는 하위 작업은 시작 알림만으로 "완료"로 보인다 | 터미널에서 나눈 대화가 그렇다. 그때는 이미 끝났거나 끝을 알 수 없다. 도는 것으로 보이면 영원히 돈다 |

- 되돌리기 어려운 결정: 없음. 저장 형식은 그대로다.
- 신규 의존성: 없음.

## 18. 영향 받는 파일 / 문서

- 생산 21 — 새 파일 3(`opencode/{activity,useActivity}.ts` · `rightpanel/AgentRow.tsx`), 고친 파일 17, 지운 파일 1(`opencode/v1/toolPresentation.ts`).
- UT 19 — 새 파일 5(바탕 1 포함), 고친 파일 13, 옮긴 파일 1. 구현자가 다시 쓸 수 있다.
- 보호 사본 12(새) — 구현 턴이 원본에서 복사한다.
- 배치 규칙 1 — `app/scripts/ui-thread-rules.mjs`.
- 문서 4(패치에 들어 있다) — `docs/arch/frontend/rendering.md`(도구의 해석 · 백그라운드 기록 · 멈춤) · `docs/arch/frontend/design-components.md`(`AgentRow`) · `docs/arch/backend/background-tasks.md`(OpenCode 패널의 제어) · `docs/IPC_CONTRACT.md`(상태 값).

**앞 handoff의 보호 시험 원본을 고친 것** — 앞의 셋은 아직 구현 전이라 원본만 고쳤다. 계약은 그대로다.

| 원본 | 고친 것 | 까닭 |
|---|---|---|
| 0373 `opencode-v2-app.testfixture.ts` | 화면의 창을 붙이는 자리 · 작업 하나를 멈추는 자리 · 작업의 목록 | 이 handoff의 시험이 같은 바탕을 쓴다 |
| 0373 `opencode-v2-history.cli.integration.test.ts` | 주석 한 줄 | 요약의 경계선이 붙는 자리를 틀리게 적었다 |
| 0372 `opencode-v2-catalog.cli.integration.test.ts` | 1.x 플러그인의 상태 이름 대신 켜짐 / 꺼짐만 본다 | 상태의 이름은 이 handoff가 정한다 |

고친 원본으로 0372 · 0373의 게이트를 다시 돌렸다 — 실제 CLI 시험을 맡은 작업이 모두 PASS다.

## 19. 게이트와 시간 분배

### 시간 분배 (이 PC에서 측정)

| 작업 | pair 시험(실행 시간) | 핵심 자리 × 항 변이 수 × oracle 시간 · 등록 변이 | 합 | 예산 |
|---|---|---|---|---|
| T1 — 화면의 규칙 — 도는 일 · 도구 카드 · 패널 · 멈춤 버튼 · 상태 색 | VP-05 9.9 s | C1: 15 = 14.6 s · C2: 3 = 2.7 s · C3: 3 = 2.7 s · C4: 18 = 15.9 s · C5: 2 = 1.8 s · C6: 5 = 4.5 s · C7: 2 = 1.8 s · C8: 10 = 9.9 s · C9: 6 = 6.3 s · C10: 4 = 4.2 s · C11: 2 = 2.1 s · C12: 4 = 3.1 s · M1 · M2 · M3 3.1 s | 88 s | 200 s |
| T2 — 어댑터의 값 — 마지막 출력 · 모델 이름 · 전체 경로 · 플러그인 | VP-06 3.6 s · VP-03 3.8 s | C13: 1 = 0.8 s · C14: 1 = 0.8 s · C15: 4 = 3.3 s · C16: 6 = 4.8 s · C17: 3 = 2.4 s · C18: 4 = 3.2 s · C19: 2 = 3.5 s · C20: 1 = 1.2 s · C21: 6 = 4.7 s · C22: 3 = 2.8 s · C23: 4 = 3.8 s · C24: 6 = 6.2 s · C25: 2 = 2.1 s · C26: 3 = 2.7 s · M4 · M5 · M6 · M7 4.1 s | 64 s | 220 s |
| T3 — 실제 CLI 시험 · 규칙 · 앞 handoff 회귀 | VP-04 18.9 s · VP-07 6.3 s · VP-02 17.2 s · VP-01 15.5 s | — | 58 s | 180 s |
| 전체 | 〃 | 변이 127 = 119 s · 변이 없는 oracle 14 = 15 s | **209 s** | **600 s** |

- 측정 방법: 참조 구현을 붙인 트리에서 전체 게이트를 돌렸다 — PASS, 보호 35/35 · pair 7/7 · red 127 · green 0 · SKIP 0. 경과 216초다.
- GitHub Windows 러너: 같은 게이트를 돌렸다 — PASS, 254초. 보호 35/35 · pair 7/7 · red 127 · green 0 · SKIP 0([실행 52784607854](https://github.com/muzaby/orca-skin/actions/runs/52784607854)). 같은 실행에서 실제 CLI 시험 165건과 어댑터 · 화면의 단위 시험 10,644건도 통과했다.
- 0378의 참조 구현 위로 옮긴 뒤 다시 돌렸다(2026-12-31) — PASS, 163초. 보호 37/37 · pair 7/7 · red 123 · green 0 · SKIP 0. GitHub Windows 러너도 PASS, 295초([실행 52993601805](https://github.com/muzaby/orca-skin/actions/runs/52993601805)).
- 0378의 정정(ΔV2) 위로 옮긴 뒤 다시 돌렸다(2027-01-01) — PASS, 144초. 보호 40/40 · pair 7/7 · red 123 · green 0 · SKIP 0. GitHub Windows 러너도 PASS, 218초([실행 53123043586](https://github.com/muzaby/orca-skin/actions/runs/53123043586)).
- 0378의 정정(ΔV3) 위로 옮긴 뒤 다시 돌렸다(2027-01-01, Linux) — PASS, 240초. 보호 40/40 · pair 7/7 · red 123 · green 0 · SKIP 0. 다른 게이트와 함께 돌린 시간이라 혼자 돌릴 때보다 길고, 이 PC는 앞줄의 값을 잰 PC보다 느리다(0378 plan §19). GitHub Windows 러너에서는 돌리지 않았다.
- 0372의 정정(ΔV1) 위로 옮긴 뒤 다시 돌렸다(2027-01-02, Linux) — PASS, 233초. 보호 43/43 · pair 7/7 · red 123 · green 0 · SKIP 0. 게이트 둘을 함께 돌린 시간이다. GitHub Windows 러너에서는 돌리지 않았다.
  - 같은 실행의 실제 CLI 시험 187건 가운데 1건이 실패했다 — 0373의 `opencode-v2-outside`에서 앱을 껐다 켜자 OpenCode 서버가 바로 끝났다(2.4.6).
  - 그 시험을 부하를 걸어 300번 되풀이해도 다시 나오지 않아 까닭을 확정하지 못했다. INDEX의 후보에 올렸다.
- 앞선 두 실행은 실패했고 셋을 고쳤다: 참조 구현이 이미 전체 경로인 값의 구분자를 바꾸던 것 · 상대 경로에서 드라이브가 빠지던 것 · 시험이 파일 찾기 결과의 차례를 보던 것.
- 사용자 PC: 앞 handoff들의 게이트는 이 PC의 1.04~2.1배였다(0371 §19). 2.1배여도 약 460초로 예산 안이다.
- 작업별 예산: 그 작업만 돌린 시간(변이 없는 oracle 포함)이 늘어나도 넘지 않게 나눴다.
- 예산 밖의 준비: 첫 실행은 CLI 두 버전을 받는다. 게이트 전에 `node scripts/opencode-cli.mjs`로 받아 둔다.
- 줄인 방법: 화면 컴포넌트를 통째로 부르는 시험(2~3초)은 pair에서만 돌리고, 핵심 자리의 oracle은 순수 함수의 시험(약 1초)으로 정했다. 0370 ~ 0373의 실제 CLI 시험은 게이트에서 빼고 라운드마다 한 번 돌린다(아래).
- 넘치면: 실제 CLI 시험의 2.4.6을 CI의 Windows workflow로 옮긴다. 시험이나 핵심 자리를 없애지 않는다.
- 결과 파일은 설계 커밋에 넣지 않는다 — 구현 게이트가 정본이다.

### gate.json

[`gate.json`](gate.json)이 정본이다 — `base` `26bacca0` · 보호 43(새 12 + 0373 6 + 0372 7 + 0378 5 + 0371 6 + 0370 5 + 0359 1 + 0340 1) · pair 7 · 핵심 자리 26 · 등록 변이 7 · 동치 0 · 작업 3.

- 현재 코드에는 `activity.ts`처럼 이번에 만드는 파일이 없어 `--dry-run`이 핵심 자리를 다 찾지 못한다. 참조 구현을 붙인 트리에서 읽었다 — pair 7 · 핵심 자리 26 · 변이 123.
- 작업마다 `--task T1`처럼 따로 돌릴 수 있다. T1 → T3의 순서면 앞의 작업이 뒤의 작업을 기다리지 않는다.

### 그 밖의 gate

- 적용할 하위 가이드: `app/AGENTS.md §better-sqlite3 ABI · 제약 환경 게이트 가이드`. 게이트는 `node node_modules/vitest/vitest.mjs run` · `node --test` · `node scripts/opencode-cli.mjs`만 쓴다.
- 구현 마지막에 한 번: `node scripts/opencode-cli.mjs scripts/e2e/opencode-v2-`로 0370 ~ 0373 · 0378의 실제 CLI 시험까지 돌린다. CI의 Windows workflow도 돌린다.
- 화면의 시험 전체도 한 번 — `node node_modules/vitest/vitest.mjs run src/renderer src/shared`(8,064건, 약 2분). 카드를 쓰는 시험이 `opencode/` 밖에도 있다.
- 전체 게이트 PASS + `npm run lint && npm run typecheck` + `node scripts/check-ui-thread.mjs` · `node scripts/check-test-budgets.mjs` · `node scripts/check-doc-inventory.mjs --check`.
- 사람 실기: 없음. 2.x로 도는 앱의 화면은 '전환'의 Windows 실기에서 본다(0369 §7).

## READY self-review

- [x] Decision Ledger가 0369 ~ 0373의 결정(번호 그대로)과 이번 결정 D-501 ~ D-507을 담았고, 조건절을 다르게 풀지 않았다.
- [x] Part I만 읽어도 완료 상태가 이해되고, 각 핵심 동작이 AC와 Technical Design에 연결된다.
- [x] AS-IS와 TO-BE가 같은 축으로 있고, Delta의 각 변경이 파일과 V에 추적된다.
- [x] 수치 · 전칭 표현 · 외부 규약 · 문서 앵커 · 기존 시험 인용을 실측했다. 재지 않은 것은 §10 선언 경계에 적었다.
- [x] AC 15건이 실행 가능한 동작 기준 · 시험 · 도달 경로를 가진다.
- [x] Baseline V의 노드 11개에 같은 레벨 `REQUIRED` pair가 있고, 앞 handoff의 노드는 `REGRESSION` pair 하나가 맡는다. INHERITED 노드는 없다.
- [x] **보호 시험 원본 12개가 `tests/`에 있고 현재 코드에서 실패한다**(설계 커밋에 사본 없음). 0370 ~ 0373의 참조 구현만 붙인 트리에서 배선 시험 셋과 실제 CLI 시험 16건 가운데 14건이 실패한다. 통과한 2건은 바뀌면 안 되는 1.x 대화의 모습이다(AC1).
- [x] §10 census 넷이 미분류 0이고, 핵심 자리 26곳에 원문 인용과 좁은 oracle이 있고, 규칙 칸의 분기마다 UT 입력이 있다.
- [x] **시간 분배 합 209초 ≤ 600초**이고 `gate.mjs 0374 --dry-run`이 참조 구현을 붙인 트리에서 형식 오류 없이 읽는다.
- [x] 선언 경계는 잰 것과 재지 않은 것을 갈라 적었다. 열린 입력을 판정하는 것은 하나이고, 모르는 도구는 일반 카드로 보인다.
- [x] 공통 계약의 변경은 상태 값 하나이고 소비처를 모두 셌다. 되돌리기 어려운 결정은 없다.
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
