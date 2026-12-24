# Plan — 0367-screen-regression-restore

> 절차 정본은 [`handoff-plan/SKILL.md`](../../../.agents/skills/handoff-plan/SKILL.md), 협업/상태 머신은 [`docs/handoff/AGENTS.md`](../AGENTS.md).

## 메타

| 항목 | 값 |
|---|---|
| slug | `0367-screen-regression-restore` |
| 작성자 | Claude Code |
| 일자 | 2026-12-24 |
| 매핑 | 0343 전후의 화면 회귀 셋 — 보낸 뒤의 진행 표시 · 대화 하단의 빈 자리 · 우측 패널의 상태 글. 버그수정이라 Claude 가 구현한다 |
| 상태 | READY — V1 |
| V mode | `Baseline V` — 앞 handoff 의 화면 계약을 바꾸는 곳은 CHANGED, 바뀌지 않은 것은 INHERITED(REGRESSION) |
| 기준 V | `none`(앞 계약 상속 — 0008 · 0326 · 0332 · 0360 · 0364, 모두 @`f47d0477`) |
| 이번 V revision | `V1` |
| 유효 V | `V1` |
| 기준 커밋 | `f47d0477`(0366 verify 2 PASS). 비교한 옛 화면은 `4c5f9ba2`(0342 PASS — 0343 직전) |
| gate | `gate.json` · 보호 시험 `tests/` 7 파일(시험 6 · 공용 시험 도구 1) + 앞 원본 S-12 1 · 예산 600초(사용자 PC) · 이 PC 시제품 268 s |

# Part I — Product & UX Contract

## 1. Context / 목표

- 해결하려는 문제 셋
  - 메시지를 보내면 버블 아래에 '보내는 중' 이라는 글이 서고, 응답이 시작될 때까지 스피너와 상태 표시가 없다.
  - 같은 대화의 두 번째 답변부터 스피너가 답변이 아니라 빈 자리(`data-reserve-spacer`) 아래에 선다. 900×720 창에서 답변과 스피너 사이가 238~302 px 다.
  - 플러그인 상세가 보조 줄에서 '연결 실패' 를 말하고, 본문 맨 위에서 같은 말을 '다시 시도' 와 함께 되풀이한다.
- 완료 후 달라지는 것: 보낸 순간 스피너와 상태 표시가 답변 바로 아래에 서고, 빈 자리는 그 아래에 남는다. 우측 패널은 연결 상태를 보조 줄의 점과 글로 한 번만 말한다.
- 성공 한 문장: 보내면 곧바로 답변 자리에 스피너가 돌고, 우측 패널 본문에는 내용만 있다.

## 2. 사용자 의도 / 요구 출처

| 구분 | 내용 | 출처 |
|---|---|---|
| 명시 요구 1 | "메시지 버블 아래에 '보내는 중' 안내되고 스피너 표시가 안 되고 있음. 사용자 경험을 원래 형태로 되돌릴 것. 보내는 중 제거, 스피너 및 상태 표시 복구" | 라이브 세션 2026-12-24 |
| 명시 요구 2 | "두 번째 답변부터 스피너 위치가 data-reserve-spacer 아래에서 출력되고 있는데 data reserve-spacer height가 엄청 크게 할당 되고 있다. 200 이상" | 〃 |
| 명시 요구 3 | "모든 우측 패널에서 이러한 상태를 설명하는 텍스트를 제거하라. 특별이 요구하지 않은 내용에 대해서도 텍스트를 출력하지 말 것" | 〃 |
| 기준 | "핸드오프 343 전후 기준, uiux 회귀 혹은 상실된 기능을 보완한다" | 〃 |
| 추론 의도 | "원래 형태" 는 0342 의 화면이다 — 보낸 순간 진행이 켜지고 상태 표시가 재시도 · 워크트리 준비 · 대기 단계를 말한다 | `4c5f9ba2` 의 `chatStore.ts` · `PendingAssistantStatus.tsx` |
| 추론 의도 | 여백의 크기가 아니라 여백이 스피너를 밀어내는 것이 문제다 — 크기는 0008 의 사용자 결정(앵커 50% · 다음 메시지까지 유지)이 정한다 | 0008 plan:19 |

## 3. Decision Ledger

| ID | 결정 | 이유/조건 | 출처 | 상태 | 대체 관계 |
|---|---|---|---|---|---|
| D-001 | 버블 아래 '보내는 중' 글을 없앤다. 전송 상태를 말하는 다른 글도 두지 않는다 | "보내는 중 제거" | 사용자 2026-12-24 | ACTIVE | 0360 D-004 의 "'보내는 중'(보류)" 표시 |
| D-002 | 보낸 순간부터 끝날 때까지 스피너와 상태 표시를 보인다. 상태 표시는 대기 단계 · 워크트리 준비 · 재시도를 포함한다 | "스피너 및 상태 표시 복구" · "원래 형태로" | 사용자 2026-12-24 | ACTIVE | 0360 D-004 의 "진행 표시는 running 에서 켠다" |
| D-003 | 진행은 이 창의 보내기, 또는 채널 세션의 running · requires_action 에서 시작하고 채널 세션 idle 에서 끝난다. running 을 못 본 보내기는 거절·오류·회수·실패 영수증으로도 끝난다. 대기열에 오르면 받은 것이다 — 받은 뒤 에이전트가 일을 모두 놓으면 끝난다. 앞 응답의 늦은 끝은 새 보내기의 진행을 끄지 않는다 | 보낸 순간 켜면 `running` 이 오지 않는 길에서 표시가 남는다 | 설계 턴 | ACTIVE | 0360 D-003 은 유지하고 `running` 전의 끝을 더한다 |
| D-004 | 스피너 · 대기 메시지 · 오류는 마지막 답변 바로 아래에 선다. 빈 자리는 그 아래에 남는다. 빈 자리의 크기와 유지 규칙(0008)은 그대로다 | "스피너 위치가 data-reserve-spacer 아래에서 출력" | 사용자 2026-12-24 · 해석 | ACTIVE | — (0326 D-037 의 "뷰포트의 꼬리 자리" 안에서 차례만 정한다) |
| D-005 | 플러그인 상세(하네스 MCP · 하네스 플러그인 · 사용자 MCP · 내장 서비스)의 본문은 상태를 설명하지 않는다. 연결 실패 · 제한 사유 · 저장 실패 · 다시 시도 · 실패 사유 · '연결되면 노출' 안내를 모두 뺀다. 보조 줄의 점과 글은 한 번 남는다 | "이러한 상태를 설명하는 텍스트를 제거하라" | 사용자 2026-12-24 | ACTIVE | 0332 D-021 · D-028 · D-033 의 "본문에는 제한 사유 · 재시도만 남는다" · 0291 D-005 의 "실패는 상세에 사유를 보인다" · 0333 D9 의 표시 |
| D-006 | "모든 우측 패널" 은 보조 줄이나 항목이 이미 말하는 연결 상태를 되풀이하는 글이다 — 백그라운드 작업 패널 맨 위의 연결 상태 줄도 없앤다. 내용 자체의 상태(불러오는 중 · 읽기 실패 · 작업의 상태)와 조작의 결과(중단 실패 · 로그인 단계)는 남긴다 | 남기는 글은 다른 자리에 없는 정보다(§8 표) | 해석 | ACTIVE | — |
| D-007 | 요구하지 않은 새 글을 넣지 않는다 — 툴팁과 접근 이름도 새로 만들지 않는다 | "특별이 요구하지 않은 내용에 대해서도 텍스트를 출력하지 말 것" | 사용자 2026-12-24 | ACTIVE | — |
| D-008 | Claude 화면의 하단 차례는 재시도 안내 → 상태 표시 → 대기 메시지 → 오류다. 재시도 안내를 되살린다. OpenCode 의 차례는 그대로 둔다 | 0326 이 하단을 꼬리 자리로 옮기며 차례가 뒤집히고 재시도 안내가 빠졌다 | 해석 — 0326 직전(`38f64c86`)의 형태 | ACTIVE | — |
| D-009 | 함께 찾은 셋(넘긴 대기 메시지의 '취소' · 중단 직후 보낸 입력 · 답변 중인 대화를 처음 열 때의 스피너)은 이번에 고치지 않는다 | 에이전트 쪽 변경이거나 0342 에도 있던 결함이다 | 해석 | ACTIVE | — |
| D-010 | 0360 의 보호 시험 하나를 정정한다 — 보낸 직후와 확인 직후에 진행이 꺼져 있다는 단언 둘을 뺀다. 새 동작의 단언은 이 handoff 의 보호 시험이 갖는다 | S-12 선례(0351 · 0355 · 0357) — 지금 코드와 새 코드 모두 통과하게 느슨하게만 한다 | 설계 턴 | ACTIVE | — |

### 갱신 메모

- 이번 턴에서 새로 추가된 결정: D-001~D-010.
- 앞 handoff 의 결정 가운데 바뀐 것: 0360 D-004 의 화면 부분, 0332 D-021 · D-028 · D-033 과 0291 D-005 의 상세 본문 부분, 0333 D9 와 AC4 · AC5 · AC7 의 표시 부분. 사용자가 이번에 명시적으로 바꿨다.
- 언급되지 않았지만 유지: 0360 D-004 의 나머지(버블이 바로 서고 `prompt.accepted` 가 같은 자리에서 정식으로 바꾼다) · 0332 D-024 · D-032 · D-035(보조 줄의 점과 글) · 0008(여백 크기) · 0337 D-003(다음 입력에서 연결을 다시 본다) · 0239 D-012(작업 카드의 상태).
- **`ACTIVE 결정 ↔ AC` 대조**: 충돌 0 — D-001 · D-002 ↔ AC1, D-003 ↔ AC2~AC5, D-004 · D-008 ↔ AC6(D-008 의 재시도 안내는 AC1), D-005 ↔ AC7, D-006 ↔ AC8, D-007 ↔ AC1 · AC7 · AC8, D-010 ↔ VP-12. D-009 는 범위 결정이라 AC 가 없다.

## 4. 요구 비판적 검토

| 질문 | 판단 | 근거 |
|---|---|---|
| 요구가 증상이 아니라 원인을 겨냥하는가 | 타당 — 셋 모두 코드와 시험으로 재현했다 | 새 보호 시험 84 사례 가운데 76 이 지금 코드에서 red 다 |
| 회귀가 0343 뒤에 들어왔는가 | 전제 정정 — 첫째만 그렇다. 둘째는 0326(2026-11-19), 셋째는 0291 · 0332 · 0333(2026-10-22~11-27)에서 들어왔다. 고칠 대상은 같다 | §8 회귀 출처 |
| 이미 기존 코드가 충족하는가 | 아니다. 상태 표시의 단계 글(재시도 · 워크트리 · 대기)은 살아 있고 진행이 켜져야 보인다 | `PendingAssistantStatus.tsx` · `StatusLine.tsx:103` |
| 더 작은 해법이 있는가 | 없음 — 보낸 순간 켜기만 하면 `running` 이 오지 않는 길에서 스피너가 남는다. 실제 에이전트 코드로 다섯 길을 확인했다 | `send-progress.test.ts` "시작하지 못하는 길" |
| 제거라면 능력이 없어도 되는가 | 된다 — 다시 시도는 토글이, 저장 실패는 토스트가, 로그인 프리 서비스의 재연결은 머리의 버튼이 갖는다. 연결 실패는 다음 입력에서 자동으로 다시 본다 | `useNativeMcpCatalog.ts:151` · `ProviderAuthActions.tsx` · 0337 D-003 |
| ACTIVE 결정과 충돌하는가 | 앞 handoff 의 결정 다섯과 충돌하고, 사용자의 이번 요청이 그 부분을 대체한다 | §3 대체 관계 · §16 |

- 사용자에게 올릴 결정: 없음. 해석인 D-004(크기 유지) · D-006 · D-008 · D-009 는 설계 보고에서 알린다.
- 코드 조사로 닫은 사실: 없어진 '다시 시도' 버튼은 토글과 같은 저장 요청을 보냈다(`ExtensionChoice.tsx:56`). 내장 서비스의 실패 사유는 로그 `auth.login-free.connect-failed` 에 남는다(`login-free-connection.ts:158`).

## 5. 동작 / 사용자 흐름

```text
보낸다 → 버블 + 바로 아래 스피너 · 상태 표시 → 답변이 그 위로 쌓인다 → 끝나면 표시가 꺼진다
  ↘ 거절 · 회수 · 시작 실패 → 표시가 꺼지고, 오류가 있으면 오류가 보인다
  ↘ 멈춘다 → 표시가 바로 꺼진다
우측 패널 → 머리(이름 · 보조 줄의 점과 상태 글 한 번 · 토글) → 본문(설명 · 설정 · 도구)
```

### 상태와 전이

| 시작 상태/이벤트 | 시스템 동작 | 보이는 결과 |
|---|---|---|
| 메시지를 보낸다(저장된 대화 · 새 대화 · 화면을 옮기지 않는 분리 시작 · 이어가기) | 보낸 순간 진행을 켠다 | 버블 바로 아래에 스피너와 상태 표시. 버블에 붙는 글은 없다 |
| 보낸 뒤 답변 전 | 받음 · 대기열 · 정식 버블로 바뀜 · `running` 이 차례로 온다 | 표시가 끊기지 않는다. 걸린 시간은 보낸 순간부터 센다 |
| 워크트리 준비 · 다시 시도 | 단계나 횟수와 사유를 받는다 | 상태 표시의 단계 글, 그 위의 재시도 안내. 답변이 시작되면 안내가 사라진다 |
| 답변이 온다 | 답변 글이 쌓인다 | 표시는 늘 답변 바로 아래에 있다. 빈 자리는 그 아래다 |
| 답변이 끝난다 | 끝 갱신을 받는다 | 표시가 꺼진다 |
| 거절 · 회수된다 | 입력을 되돌린다 | 버블이 사라지고 글이 입력창으로 돌아온다. 표시가 꺼지고 오류가 보인다 |
| 에이전트가 답변 없이 조용히 놓는다 | 점유가 모두 풀린다 | 표시가 꺼진다. 기다리던 다음 새 대화가 나간다 |
| 멈춘다 | 바로 끈다 | 표시가 꺼진다. 늦은 `running` 이 잠깐 다시 켤 수 있고, 끝이나 점유 해제에 꺼진다 |
| 멈추고 곧바로 다시 보낸다 | 새 보내기가 진행을 켠다 | 앞 응답의 늦은 끝이 새 표시를 끄지 않는다 |
| 답변 중에 이어 보낸다 | 대기 줄에 선다 | 스피너 아래에 대기 메시지, 그 아래에 오류(Claude 화면) |
| 에이전트 호스트를 잃는다 | 거절처럼 푼다(0360 R7) | 표시가 꺼지고 글이 입력창으로 돌아오며 오류가 보인다 |
| 플러그인 상세를 연다 — 연결됨 · 실패 · 인증 필요 · 꺼짐 | 보조 줄만 상태를 말한다 | 본문은 네 상태에서 같다 |
| 토글 저장에 실패한다 | 토스트를 띄운다 | 토글은 저장된 값 그대로이고 본문은 바뀌지 않는다 |
| 백그라운드 작업 패널을 보는 동안 연결이 끊긴다 | 목록을 그대로 둔다 | 맨 위에 연결 상태 글이 없다. 작업 카드는 제 상태를 말한다 |

### 파생 UX / 엣지케이스

- loading / empty / error: 우측 패널의 '불러오는 중' · 읽기 실패 · 빈 목록 글은 그대로다(D-006).
- cancel / retry / close / restart: 위 표. 다시 열거나 재접속한 대화의 진행은 점유 스냅숏이 정한다(지금과 같다).
- concurrency / multi-session: 진행은 대화마다 따로다. 이 창에 없는 세션의 점유와 끝은 준비 중인 새 대화에 닿지 않는다.
- keyboard / a11y: 상태 표시의 `aria-live` 줄은 그대로다. 없어지는 '다시 시도' 버튼의 일은 머리의 토글이 하고, 토글은 키보드로 닿는다.
- theme · 폐쇄망: 해당 없음 — 색과 연결 경로를 바꾸지 않는다.

## 6. 범위 / 비범위

- **범위**: 진행 표시의 시작과 끝(화면 store · reducer) · '보내는 중' 글 삭제 · 대화 하단의 차례와 빈 자리 · Claude 화면의 재시도 안내 · 플러그인 상세와 백그라운드 작업 패널의 상태 글 삭제 · 쓰지 않게 된 문구와 코드 삭제 · ADR-031 과 문서 · 0360 보호 시험 S-12.
- **비범위**: 에이전트 · 데이터 · 셸 코드 · 창 이벤트 계약 · 저장 형식 · 여백의 크기 규칙(0008) · 보조 줄의 점과 글(0332) · 플러그인 카드.

| 미룬 항목 | 나중에 하면 더 비싼가 | 처리 |
|---|---|---|
| 답변 중에 넘긴 대기 메시지의 '취소' 가 확인 전까지 듣지 않는다. `message.submitted`(0151 AC12)를 0345 의 대응표에 따라 0360 이 없애 버튼을 숨길 신호가 없고, 화면의 `submitted` 갈래는 닿지 않는 코드다(`PendingSteerTurn.tsx:31`) | 아니오 — 에이전트가 알리는 사실 하나다 | INDEX 후보 행(0367) ① |
| 멈춘 턴이 끝나기 전에 보낸 입력이 앞 실행의 대기열에 남아 다음 보내기까지 나가지 않는다(`enqueue.ts:80` `reserveOnBusySession`). 0342 에도 있다 | 아니오 | INDEX 후보 행(0367) ② |
| 답변 중인 대화를 이 창에서 처음 열면 시작 시각이 없어 스피너가 보이지 않는다(`StatusLine.tsx:103`). 0342 에도 있다 | 아니오 — 점유 스냅숏에 시각을 더하면 된다 | INDEX 후보 행(0367) ③ |

## 7. Requirements / Acceptance — `R ↔ AT`

"빈 점유" 는 점유 스냅숏의 전경(`foreground`)과 채널(`transport`)이 모두 `idle` 인 것이다.

| R | AT / AC | 동작 기준 (Given / When / Then) | 보호 시험 원본 → 사본 | 프로덕션 도달 경로 |
|---|---|---|---|---|
| R-01 | AT-01 / AC1 | Given Claude Code · Claude Work · OpenCode 대화 When 보낸다 Then 보낸 순간 스피너와 상태 표시가 보인다. 끝날 때까지 이어진다. 버블 아래에 전송 상태 글이 없고, 확인 앞뒤의 버블이 같다.<br>다시 시도 중이면 몇 번째인지와 사유가 상태 표시 위에 보인다. 답변이 시작되면 사라진다. 보내지 못하면 표시가 사라지고 오류가 보인다 | `tests/ChatTile.sendProgress.test.ts` `AT-01` → `app/src/renderer/src/features/chat/components/` | `chatActions.send` → reducer → `ChatTile` → `TranscriptView` → 하네스 `Timeline` 하단 |
| SD-01 | ST-01 / AC2 | Given 이 창의 보내기 When `running` 이 온다 Then 시작 시각과 전송 앵커는 보낸 순간 한 번 선다. 이 창이 보내지 않은 응답은 running 에서 켜진다 | `tests/send-progress.states.test.ts` → `app/src/renderer/src/features/chat/store/` | 세션 이벤트 → `ingestChatEvent` → reducer |
| SD-01 · AR-01 | ST-01 · IT-01 / AC3 | Given `running` 을 못 본 보내기 When 그 길이 끝난다 Then 보낸 메시지가 거절되거나 회수되면 꺼진다. 답변을 시작하지 못하면 오류와 함께 꺼진다. 에이전트가 받은 뒤 일을 모두 놓으면 꺼진다.<br>새 대화는 점유가 풀리면 꺼지고 다음 새 대화가 나간다 — 어느 길로 끝나도 기다리던 다음 새 대화가 나간다. 분리 시작한 대화도 점유가 풀리면 꺼진다. 끝난 보내기의 남은 답변 글이 다음 답변에 붙지 않는다 | 〃 · `tests/send-progress.test.ts`(+ `send-progress.testfixture.ts`) → `app/scripts/e2e/` | 에이전트 처리기 · 대기열 · 채팅 턴 → 창 이벤트 → 화면 store |
| SD-01 · AR-01 | ST-01 · IT-01 / AC4 | Given 앞 응답의 끝이 늦다 When 다시 보낸다 Then 앞 응답의 늦은 끝이 새 진행을 끄지 않는다. 멈춘 뒤 늦은 running 이 켠 표시는 빈 점유에 꺼진다 | 〃 | 〃 |
| SD-01 | ST-01 / AC5 | Given 세션 id 를 받지 못한 새 대화 When 진행 중에 다시 보낸다 Then 진행 중에는 새 대화를 두 번 보내지 않는다. 첫 보내기가 거절되면 실패한 초안이 된다. 이 창에 없는 세션의 점유와 끝은 준비 중인 새 대화에 닿지 않는다 | 〃(첫 파일) | `newChatGate` → `sendNewChatPayload` |
| R-02 | AT-02 / AC6 | Given 두 번째 답변의 빈 자리가 있다 When 답변이 없거나 이어진다 Then 진행 표시는 답변 바로 아래에 선다. 빈 자리는 진행 표시 아래에 남는다. 다음 차례를 기다리는 메시지와 오류는 그 아래에 차례로 선다. 끝나면 빈 묶음이 남지 않는다 | `tests/ChatTile.sendProgress.test.ts` `AT-02` | `useScrollAnchor` → `TranscriptViewport` → 하단 묶음 |
| R-03 | AT-03 / AC7 | Given 하네스 MCP · 사용자 MCP · 내장 서비스 When 연결됨 · 실패 · 인증 필요 · 꺼짐으로 상세를 연다 Then 본문은 상태가 무엇이든 같다. 실패했다는 말은 패널에 한 번이다. 토글을 저장하지 못하면 본문은 그대로이고 토스트가 알린다 | `tests/ExtensionDetail.stateText.test.ts` → `app/src/renderer/src/features/skills/components/customize/` | `ExtensionsCatalogView` → 상세 셋 |
| R-03 | AT-03 / AC8 | Given 백그라운드 작업 패널 When 연결이 연결됨 · 재동기화 중 · 끊김 · 종료다 Then 연결을 설명하는 글이 없다. 작업의 상태와 빈 목록 글은 그대로다 | `tests/CanonicalBackgroundContent.stateText.test.ts` → `app/src/renderer/src/features/chat/harnesses/claude/rightpanel/` | `CanonicalBackgroundContent` |
| R-04 | AT-04 / AC9 | Given 문서 When 읽는다 Then ADR-031 이 단계와 끄는 것을 적고 ADR-028 이 그것을 가리킨다. ADR 목록 · 문서 지도가 ADR-031 을 잇고, 화면 상태 문서가 새 시작과 끝을 말한다 | `tests/send-progress-adr.test.ts` → `app/scripts/policy/` | `docs/**` |
| MD-01~MD-05 | VP-07~VP-11 | §10 의 규칙 칸마다 적은 결과다 | 구현자 UT — `gate.json` | 각 모듈 |

### AC 검증 주의사항

- 새 보호 시험이 현재 코드에서 실패함을 확인했다: 기준 트리(@`f47d0477`) worktree 의 사본 위치에서 6 파일 84 사례 중 76 red 다. 설계 커밋에는 원본만 넣는다.
- 남은 green 8 은 지금도 지키는 규칙이다 — "보내지 못하면 스피너가 사라지고 오류가 보인다" 셋, ST-01 의 `running` 규칙 셋, IT-01 의 정상 끝 하나, 빈 백그라운드 패널 하나.
- ST-01 은 보낸 뒤의 단계 넷(보냄 · 받음 · 대기열에 오름 · 답변 중)과 끄는 이벤트 일곱(끝 갱신 · 빈 점유 · 턴 오류 · 실패 영수증 · 거절 · 호스트 잃음 · 중단)의 28 칸을 모두 본다.
- IT-01 은 실제 에이전트 코드(처리기 · 대기열 · 채팅 턴)를 흉내 채널로 돌려 창으로 나온 이벤트를 화면 store 에 넣는다. 끝나는 길 셋, 시작하지 못하는 길 다섯, 멈춘 뒤의 길 셋이다.
- 기존 시험 재사용: `TranscriptViewport.transition.test.ts` 의 p12(여백)와 0360 · 0364 의 보호 사본을 그대로 쓴다.
- 사람 실기: 없음. 스피너의 거리는 Chromium 으로 쟀다(§8 실측). 시각 품질은 사용자가 앱에서 본다.

## 7-A. V / Trace Matrix

- V mode 판정: Baseline V — 이 handoff 의 V 는 처음이다. 앞 handoff 의 노드를 바꾸는 곳은 CHANGED 로 적고 기준선을 단다.
- 기준 V 상속 근거: 0008 여백 · 0326 뷰포트 꼬리 · 0332 상세 · 0360 화면 상태 · 0364 처리기 골든. 모두 @`f47d0477`.
- `SUPERSEDED`로 분해한 pair: 해당 없음. 대체한 결정은 §3 의 끝 칸에 있다.

### Node registry

| Node | 레벨 | 계약 / 본문 절 | provenance | 기준선 출처 / 대체 node |
|---|---|---|---|---|
| R-01 | R | 진행 표시와 전송 글(AC1 · D-001 · D-002 · D-007 · D-008) | CHANGED | 0360 R5 · 0326 하단 |
| R-02 | R | 진행 표시와 빈 자리의 차례(AC6 · D-004 · D-008) | CHANGED | 0326 D-037 · 0008 |
| R-03 | R | 우측 패널의 상태 글(AC7 · AC8 · D-005 · D-006 · D-007) | CHANGED | 0332 D-028 · D-033 |
| R-04 | R | 결정 기록과 현재 상태 문서(AC9) | NEW | — |
| R-05 | R | 화면 이벤트의 결과 | INHERITED | 0360 AT-01 골든 |
| R-06 | R | 처리기의 창 이벤트 | INHERITED | 0364 골든 |
| SD-01 | SD | 보낸 입력의 단계와 진행의 수명(AC2~AC5 · D-003) | CHANGED | 0360 SD-01 |
| SD-02 | SD | 0360 의 나머지 상태 전이 | INHERITED | 0360 ST-01(S-12 · D-010) |
| AR-01 | AR | 에이전트가 내는 이벤트의 차례 ↔ 화면 store(AC3 · AC4) | NEW | — |
| MD-01 | MD | 단계 규칙(`sessionEventState.ts`) | NEW | — |
| MD-02 | MD | 진행을 켜고 끄는 reducer 갈래 | CHANGED | 0360 reducer UT |
| MD-03 | MD | 보내기의 마감과 새 대화의 차례(store) | CHANGED | 0360 store UT |
| MD-04 | MD | 하단 묶음 · 여백 · 재시도 안내 그리기 | CHANGED | 0326 뷰포트 UT |
| MD-05 | MD | 상세 본문과 토글 | CHANGED | 0332 상세 UT |
| MD-06 | MD | 뷰포트와 두 하네스 대화의 나머지 규칙 | INHERITED | 0326 UT |

### Pair registry

| Pair | left ↔ right | requiredness | production path `start → edges → end` | 시험 (보호 원본 / UT) | 핵심 자리(§10) | 작업 |
|---|---|---|---|---|---|---|
| VP-01 | R-01 ↔ AT-01 | REQUIRED | 보내기 → reducer → `Timeline` 하단 → 화면 글 | `tests/ChatTile.sendProgress.test.ts` `AT-01` | A3 · E3 · M12 · M13 · M15 | T1 |
| VP-02 | R-02 ↔ AT-02 | REQUIRED | 전송 앵커 → 여백 → 하단 묶음의 차례 | 〃 `AT-02` | E1 · E2 · M10 · M11 · M14 | T2 |
| VP-03 | R-03 ↔ AT-03 | REQUIRED | 카탈로그 상태 → 상세 본문 · 백그라운드 작업 패널 | `tests/ExtensionDetail.stateText.test.ts` · `tests/CanonicalBackgroundContent.stateText.test.ts` | M16~M20 | T3 |
| VP-04 | R-04 ↔ AT-04 | REQUIRED | 문서 훑기 | `tests/send-progress-adr.test.ts` | — | T4 |
| VP-05 | SD-01 ↔ ST-01 | REQUIRED | 세션 이벤트 → 단계 → 진행 | `tests/send-progress.states.test.ts` | A2~A12 · B1 · B4 · B5 · M1 · M2 | T1 |
| VP-06 | AR-01 ↔ IT-01 | REQUIRED | 에이전트 채팅 턴 → 창 이벤트 → 화면 store | `tests/send-progress.test.ts` | A2 · A4 · A8~A11 · B3 | T1 |
| VP-07 | MD-01 ↔ UT | REQUIRED | 단계 규칙 칸 | 구현자 — `sessionEventState.test.ts` | A1 · A2 | T1 |
| VP-08 | MD-02 ↔ UT | REQUIRED | reducer 갈래 | 구현자 — `chatReducer.sendStage.test.ts` · 기존 셋 | A3~A13 · M5~M9 | T1 |
| VP-09 | MD-03 ↔ UT | REQUIRED | 마감 · 새 대화의 차례 · 분리 시작 · 완료 표시 | 구현자 — `chatStore.sendEnd.test.ts` · 기존 일곱 | B1~B7 · M1~M4 | T1 |
| VP-10 | MD-04 ↔ UT | REQUIRED | 하단 묶음 그리기 | 구현자 — `RetryStatus.render.test.ts` · 기존 둘 | E1~E3 · M10~M15 | T2 |
| VP-11 | MD-05 ↔ UT | REQUIRED | 상세 본문 · 토글 | 구현자 — 기존 넷 | M16~M19 | T3 |
| VP-12 | SD-02 ↔ ST | REGRESSION | 0360 의 상태 전이 | 0360 `session-events-screen.states.test.ts`(S-12) | — | T4 |
| VP-13 | R-05 ↔ AT | REGRESSION | 0360 의 화면 골든 | 0360 원본 셋 | — | T4 |
| VP-14 | R-06 ↔ AT | REGRESSION | 0364 의 처리기 골든 | 0364 원본 셋 | — | T4 |
| VP-15 | MD-06 ↔ UT | REGRESSION | 뷰포트와 두 하네스의 대화 | 기존 시험 폴더 셋 | — | T4 |

`NOT_REQUIRED` 없음. pair 의 시험 · 핵심 자리 · 작업은 `gate.json` 과 같다(§19). E · M 의 작업은 자리의 것이고 pair 의 작업과 다를 수 있다.

---

# Part II — Technical Design

> 좌표에 `@f47d0477` 이 없으면 시제품의 줄이다 — 설계 커밋의 트리에 [`prototype.patch`](prototype.patch) 를 붙인 트리. `chat/` 은 `app/src/renderer/src/features/chat/`, `customize/` 는 `app/src/renderer/src/features/skills/components/customize/` 다.

## 8. Research — 현재 코드와 계약

| 발견 / 제약 | 근거(@`f47d0477`) |
|---|---|
| 보내기 세 갈래(저장된 대화 · 새 대화 · 분리 시작)가 진행을 켜지 않고 보류 버블만 세운다 | `chat/store/chatStore.ts:1399 · 1458 · 1989`(`pending: true`) · `BEGIN_TURN` 을 부르는 생산 코드 0 |
| 그래서 "보내는 중인가" 를 메시지 전부를 훑어 다시 추측한다 | `chatStore.ts:3349` `sendingInFlight` — 쓰는 곳 넷(`1341 · 1431 · 1438 · 3508`) |
| 진행은 `running` · `requires_action` 에서 켜지고 끝 사유 있는 `idle` 에서 꺼진다. 다른 끝은 진행을 끄지 않는다 | `chat/reducer/chatReducer.ts:1767 · 1786` |
| `running` 이 오지 않는 길이 다섯이다 — 채널이 조용히 닫힘 셋(저장된 대화 · 새 대화 · id 를 받은 새 대화) · 채널 열기 실패 둘 | IT-01 — 실제 에이전트 코드 |
| 조용히 닫히면 창에 오는 마지막 이벤트는 빈 점유(전경 `idle` · 채널 `idle`)다. 열기 실패면 `session.state` 의 오류가 먼저 온다 | IT-01 이 낸 이벤트의 차례(§12) |
| 정상 답변에서도 빈 점유가 마지막 메시지와 끝보다 먼저 올 수 있다 — 저장의 답을 기다리는 턴이 있으면 그 세션의 이벤트를 줄에 붙들고, 점유는 그 줄을 지나지 않는다 | `app/src/agent/app/agent-host/persistence-sender.ts:235-240 · 279-291 · 369` · `bootstrap.ts:553` |
| 멈춘 뒤에도 늦은 `running` 과 `idle cancelled` 가 온다 | `app/src/agent/adapters/common/acp-lifecycle.ts:138-147 · 222-224` |
| 채널 점유 `ready` 는 듣기 구간에서만 서고 그 구간의 끝이 늘 `idle` 로 내린다 | `app/src/agent/app/chat-turn/post-turn.ts:66-90` |
| 여백은 하단 묶음 **앞에** 서는 별도 칸이다. 하단 묶음이 비지 않아도 높이가 그대로라 스피너를 민다 | `chat/components/transcript/TranscriptViewport.tsx:1356-1359` |
| 첫 답변에 여백이 없는 까닭은 화면에 설 때의 전송 횟수를 이미 본 것으로 치기 때문이다 | `chat/harnesses/claude/transcript/useScrollAnchor.ts:121 · 127` |
| 여백 묶음을 다른 칸으로 감싸면 안 된다 — 뷰포트의 마지막 자식을 크기 관찰 대상으로 고정한 시험이 있다 | `TranscriptViewport.prepend.test.ts:1093` |
| Claude 화면의 하단은 대기 메시지 → 상태 → 오류다. 재시도 안내는 대화에 블록이 하나도 없을 때만 그린다 — 보낸 메시지도 블록이라 실제로는 보이지 않는다 | `chat/harnesses/claude/transcript/Timeline.tsx:99-117` |
| 상태 글을 본문에 그리는 파일은 다섯이다 | `customize/ExtensionChoice.tsx:48-58` · `NativeResourceDetail.tsx:80` · `McpDetail.tsx:85` · `ProviderDetail.tsx:88-94 · 160` · `CanonicalBackgroundContent.tsx:107-111` |

### 회귀 출처 — `git log` 로 찾은 커밋

| 증상 | 들어온 커밋 | 그 앞의 형태 |
|---|---|---|
| '보내는 중' · 늦은 스피너 | `3518a394`(2026-12-16, 0360 r1.1) | 0342 는 보낸 순간 `BEGIN_TURN` 으로 진행을 켰다. `4c5f9ba2`~`f47d0477` 에서 `ko.ts` 에 더해진 글은 '보내는 중' 한 줄뿐이다 |
| 스피너 위의 빈 자리 · Claude 하단의 차례 · 재시도 안내 | `d404976d`(2026-11-19, 0326) | 그 직전(`38f64c86`)은 `Exchange.tsx:49` 의 마지막 묶음이 최소 높이를 갖고 그 **안에** 진행 표시 → 대기 메시지 → 오류를 두었다 |
| 상세 본문의 상태 글 | `574dddd0`(2026-10-30) · `c7651355`~`f4045e3b`(2026-10-22~11-27) | 0343 뒤로 이 화면들의 생산 코드는 바뀌지 않았다 |

### 전수 조사

| 대상 | 검색/방법 | N | 의미 |
|---|---|---:|---|
| 진행을 켜고 끄는 줄 | census A(§10) | 101 줄 → 운반 66 | 목록 53 · 읽기만 하는 줄 18. 모든 끝이 `TURN_END_RESET` 하나를 지난다 |
| 진행을 읽는 화면 | census B | 108 → 77 | 표시 10 · 그 밖 70 은 읽기만 한다. 보낸 순간 켜지는 뜻은 0342 와 같다 |
| 대화 하단 | census C | 31 → 16 | 여백 · 상태 · 대기 메시지 · 오류의 자리 14 |
| 우측 패널의 상태 글 | census D | 82 → 81 | 보조 줄 셋과 백그라운드 패널 8 · 남기는 글 73(아래 표) |
| 앞 보호 시험과 겹침 | 앞 handoff 의 보호 시험 가운데 실제 CLI 를 띄우지 않는 122 파일을 시제품에서 실행 | 1 파일 1 사례 | 0360 `session-events-screen.states.test.ts` 의 단언 둘 — S-12(§19-D) |
| 기대가 달라지는 비보호 시험 | 시제품에서 화면 · 공용 시험 전체 실행 | 18 파일 | 기대를 옮긴 17 · 지운 1(§11 이전 표) |
| INDEX `## 새 handoff 후보` 와 겹침 | 표 전체 | 0 | 가장 가까운 것은 "0364 plan §10" 의 OpenCode 입력 넘기기 넷 — 에이전트 쪽이라 범위 밖 |

### 우측 패널에 남기는 글(D-006)

| 남기는 글 | 이유 |
|---|---|
| 상세 보조 줄의 점과 상태 글(0332 D-024 · D-032 · D-035) | 상태를 말하는 하나뿐인 자리다 |
| 작업 카드와 하위 에이전트의 상태 글(0239 D-012) | 항목마다 다른 내용이다 |
| '불러오는 중' · 읽기 실패 · 빈 목록 · 잘린 이력 | 내용이 왜 비었는지 말하는 하나뿐인 글이다 |
| 중단 실패 · 로그인 단계의 안내와 오류 | 사용자가 방금 한 조작의 답이다. 다른 자리에 없다 |
| 실행 이력(예약 작업)의 성공 · 실패 | 목록의 내용이다 |

### 시제품 실측

- 스피너의 거리(Chromium, 900×720, 두 번째 답변): 답변 전 276 → 16 px, 짧은 답변 238 → 16 px, 대기 메시지가 있을 때 302 → 16 px. 빈 자리의 높이는 260 · 222 px 로 같다.
- 시험: 시제품의 화면 · 공용 · 문서 시험과 e2e 네 파일 718 파일 8,328 사례가 모두 통과한다.
- typecheck(web · node · test) 0 오류, 고친 파일 eslint · prettier 0 오류, 저장소 검사기 다섯(`check-ui-thread` · `check-test-budgets` · `check-product-naming` · `check-compositor-rules` · `check-migrations-appendonly`) 통과.
- 게이트: 이 PC 에서 PASS 268 s — 보호 14/14 · pair 15/15 · 변이 101 개 모두 red.

### 수치 / 전칭 표현 검산

- 보호 시험 84 = 16 + 38 + 11 + 9 + 6 + 4. 현재 코드의 red 76 = 13 + 35 + 10 + 9 + 5 + 4.
- 변이 101 = 항 변이 81 + 등록 변이 20. T1 은 72 + 9, T2 는 9 + 6, T3 은 0 + 5 다.
- 전칭 "모든 끝이 `TURN_END_RESET` 을 지난다" — census A 의 목록에서 `inflight: false` 를 따로 쓰는 줄은 초기값 하나다.
- 전칭 "상태를 말하는 하나뿐인 자리" — AT-03 이 패널 전체에서 '연결 실패' 가 한 번임을 센다.
- `none / 확인 불가`: Windows 앱에서 도는 화면은 이 환경에서 확인하지 못했다. 실제 하네스가 아니라 흉내 채널로 이벤트의 차례를 봤다.

## 9. Architecture / Data & Control Flow — AS-IS → TO-BE

### AS-IS — 현재 구조와 문제 발생 경로

- 관련 V node: SD-01 · AR-01 · R-01~R-03.
- 현재 책임 소유자: 진행은 reducer 의 `inflight` 하나이고 채널 상태 갱신만 켜고 끈다. 보내기는 보류 버블만 세운다. 새 대화의 차례는 store 가 메시지를 훑어 정한다.
- 현재 오류/취소/정리 경로: `running` 전의 실패는 오류만 적고 진행은 바꾸지 않는다 — 켜져 있지 않으니 끌 것도 없다.
- 직접 원인: 0360 이 "보낸 직후" 를 진행이 아니라 보류로 정의했다. 0326 이 여백과 하단을 형제 칸으로 나눴다. 0332 · 0333 이 상세 본문에 제한 사유와 재시도를 남겼다.

```text
chatActions.send → APPEND(보류) → 버블 + '보내는 중'
session.state running → inflight 켜짐 → 스피너 · 상태 표시
session.state idle(끝 사유) → inflight 꺼짐
TranscriptViewport: [블록들][여백 height=N][하단: 대기 → 상태 → 오류]
상세: 머리(점 · 상태 글 · 토글) + 본문(제한 사유 · 실패 · 다시 시도 + 내용)
```

### TO-BE — 변경 후 목표 구조와 동작 경로

- 관련 V node: 같다.
- 변경 후 책임 소유자: 진행은 그대로 `inflight` 하나다. 보낸 입력의 단계 `sendStage` 가 무엇이 진행을 끄는지 정하고, 단계의 규칙은 순수 함수 둘(`awaitsRunning` · `stageAfterActivity`)이 갖는다.
- 변경 후 오류/취소/정리 경로: 진행을 끄는 갈래는 모두 `TURN_END_RESET` 을 지나고 단계도 함께 비운다. store 의 `settleEndedSend` 가 남은 답변 글을 비우고 다음 새 대화를 보낸다.
- 유지하는 것: 보류 버블과 `prompt.accepted` 의 자리 바꿈(0360) · 여백의 크기 계산(0008) · 뷰포트 꼬리(0326) · 보조 줄(0332). 지우는 것: `sendingInFlight` · '보내는 중' 글 · 여백 칸 · 상세 본문의 상태 글과 그 배선.

```text
chatActions.send → BEGIN_TURN(inflight · sendStage='sent') → APPEND(보류) → 버블 + 스피너 · 상태 표시
session.activity preparing · prompt.queued → 'taken'
session.state running → 단계 없음(시작 시각 · 앵커 유지)
session.state idle(끝 사유) → 단계 없음 · 'stopped' 면 꺼짐 / 'sent' · 'taken' 이면 앞 응답의 끝이라 무시
오류 · 회수 · 실패 영수증 · (받은 뒤) 빈 점유 → 꺼짐 → settleEndedSend
TranscriptViewport: [블록들][하단 min-height=N: 재시도 → 상태 → 대기 → 오류 | 빈 자리]
상세: 머리(점 · 상태 글 · 토글) + 본문(내용)
```

### AS-IS → TO-BE Delta

| 비교 축 | AS-IS | TO-BE | 변경 이유 | V / 구현·검증 연결 |
|---|---|---|---|---|
| 책임/소유권 | "보내는 중" 을 store 가 메시지에서 추측한다 | 단계 값 하나가 reducer 안에 있다 | 추측이 둘이면 표시와 새 대화의 차례가 갈라진다 | MD-01 · MD-02 / VP-07 · VP-08 · `sessionEventState.ts` · `chatReducer.ts` |
| data/control flow | 진행은 `running` 에서 켜진다 | 보낸 순간 켜지고 `running` 은 단계만 비운다 | D-002 | SD-01 / VP-05 · `chatStore.ts` 의 보내기 세 갈래와 이어가기 초안 |
| state/contract | 창 이벤트 계약 그대로 | 그대로 — 화면이 이미 오던 이벤트를 더 읽는다 | 에이전트가 끝을 지어내지 않는다(ADR-031) | AR-01 / VP-06 |
| error/lifecycle | `running` 전의 끝은 진행과 무관하다 | 다섯 가지 끝이 진행을 끈다. 앞 응답의 늦은 끝은 무시한다 | D-003 | SD-01 · AR-01 / VP-05 · VP-06 |
| 화면 구조 | 여백 칸이 하단 위에 있다 | 여백은 하단 묶음의 최소 높이다 | D-004 | R-02 / VP-02 · `TranscriptViewport.tsx` |
| 화면 글 | 본문이 상태를 되풀이한다 | 본문은 상태를 읽지 않는다 | D-005 · D-006 | R-03 / VP-03 · 상세 네 파일 · `CanonicalBackgroundContent.tsx` |
| test seam/관측점 | 화면 시험이 이벤트를 손으로 만든다 | 실제 에이전트 코드가 낸 이벤트를 화면 store 에 넣는 도구가 있다 | 이벤트의 차례가 계약이다 | AR-01 / `send-progress.testfixture.ts` |

### 핵심 책임 분리

| 모듈/레이어 | 책임 | 입력/출력 | 누가 import/호출 |
|---|---|---|---|
| `chat/lib/sessionEventState.ts` | 단계의 뜻과 점유가 옮기는 규칙 | 단계 · 점유 → 단계 또는 `'released'` | reducer |
| `chat/reducer/chatReducer.ts` | 진행 · 단계 · 오류를 함께 옮긴다 | 이벤트 · 액션 → 상태 | store |
| `chat/store/chatStore.ts` | 보내기의 시작, 끝난 보내기의 마감, 새 대화의 차례 | 입력 · 이벤트 → 상태와 전송 | 화면 · 이벤트 수신 |
| `chat/components/transcript/TranscriptViewport.tsx` | 하단 묶음의 최소 높이 | 여백 px → 스타일 | 하네스 `Timeline` |
| `chat/harnesses/common/transcript/RetryStatus.tsx`(새) | 재시도 안내 한 벌 | `retry` → 글 | 두 하네스 `Timeline` |
| `customize/ExtensionChoice.tsx` | 토글 하나 | 항목 → 토글 | 카드 · 상세 머리 |

## 10. 계약 / 타입 / 강제 지점

좌표의 짧은 이름은 census 명령의 변수와 같은 파일이다 — `state` = `chat/lib/sessionEventState.ts`, `reducer` = `chat/reducer/chatReducer.ts`, `store` = `chat/store/chatStore.ts`.

| V node / pair | 계약/필드 | SSOT | 누가 | 언제 강제 — 자리 목록 | 자리 검색 · 제외 | 핵심 | 규칙 칸 → UT 입력 칸 | 실패 의미 |
|---|---|---|---|---|---|---|---|---|
| MD-01 / VP-07 | 단계 `'sent'` · `'taken'` · `'stopped'` · 없음 | `state` | reducer | `state:69-81` | census A | `A1` — D-003 "running 을 못 본 보내기는 거절·오류·회수·실패 영수증으로도 끝난다"<br>`A2` — AC3 "에이전트가 받은 뒤 일을 모두 놓으면 꺼진다" | 단계 넷 × 점유(준비 · 답변 · 전경만 `idle` · 채널만 `idle` · 둘 다 `idle`) | 표시가 남거나 답변 중에 꺼진다 |
| SD-01 · MD-02 / VP-05 · VP-08 | 시작 | `reducer` `BEGIN_TURN` · `running` 갈래 | store · 채널 | `reducer:1057-1075 · 1772-1792` | 〃 | `A3` · `A5` · `A6` · M7 — AC1 · AC2 | 보냄 / 보내지 않음 · `running` 이 한 번 / 두 번 | 스피너가 늦거나 걸린 시간이 다시 0 이 된다 |
| 〃 | 끝 갱신 | `reducer` `end` 갈래 | 채널 | `reducer:1793-1804` | 〃 | `A7` — AC4 | 단계 넷 × 끝 사유(끝남 · 중단) | 앞 응답의 끝이 새 표시를 끈다 |
| 〃 · AR-01 / VP-06 | `running` 전의 끝 | `reducer` 의 점유 · 영수증 · 오류 · 회수 갈래 | 에이전트 이벤트 | `reducer:1670-1689 · 1826-1838 · 1847-1859` | 〃 | `A4` · `A8` · `A9` · `A10` · `A11` · M8 — AC3 | 단계 넷 × 이벤트 · 남은 입력 있음 / 없음 · 사유 있음 / 없음 · 앞 오류 있음 | 스피너가 영영 돈다 |
| 〃 | 멈춤과 호스트 잃음 | `reducer` `CANCEL_CHAT` · `HOST_LOST` | 사용자 · 셸 | `reducer:1958-1970 · 1983` | 〃 | `A12` · M9 — AC4 | 멈춘 뒤 `running` · 끝 · 빈 점유 · 다시 보냄 | 멈춘 대화의 스피너가 남는다 |
| 〃 | 불러오기와 초기값 | `reducer` `LOAD_SESSION` · `TURN_END_RESET` | 이력 읽기 | `reducer:561-562 · 620-638 · 2223-2233` | 〃 | `A13` · M5 · M6 — AC3 | 스냅숏이 새것 / 낡음 · 준비 / 답변 / `idle` | 다시 불러온 대화의 표시가 남는다 |
| MD-03 / VP-09 | 보내기의 시작 | `store` 의 보내기 세 갈래 · 이어가기 | 사용자 | `store:1414 · 1472 · 2002 · 2086-2087` | 〃 | `B7` · M1~M3 — AC1 | 저장된 대화 · 새 대화 · 분리 시작 · 이어가기 | 한 갈래에서만 스피너가 없다 |
| 〃 | 보내기의 마감 | `store` `settleEndedSend` · 영수증 | store | `store:766 · 919-923 · 933 · 1052-1054 · 1162 · 1168-1172 · 1215 · 1515 · 1739` | 〃 | `B1`~`B4` · M4 — AC3 · AC4 | 방금 꺼짐 / 이미 꺼짐 / 켜짐 · 새 대화 / 저장된 대화 · 이 창에 없는 세션 | 다음 새 대화가 멈추거나 남은 글이 섞인다 |
| 〃 | 이중 보내기 · 실패한 초안 | `store` | 사용자 | `store:1360 · 2028 · 3509` | 〃 | `B5` · `B6` — AC5 · AC3 | 진행 중 / 끝남 / 거절 | 새 대화가 두 번 나간다 |
| R-02 · MD-04 / VP-02 · VP-10 | 하단 묶음과 여백 | `TranscriptViewport` · 하네스 `Timeline` | 화면 | `TranscriptViewport.tsx:1171 · 1224 · 1237 · 1358-1360` · Claude `Timeline.tsx:102-115` · OpenCode `Timeline.tsx:98-114` | census B · C | `E1` · `E2` · M10 · M11 · M14 — AC6 | 여백 0 / 있음 · 진행 켜짐 / 꺼짐 · 대기 있음 · 오류 있음 | 스피너가 빈 자리 아래로 간다 |
| R-01 · MD-04 / VP-01 · VP-10 | 재시도 안내 · 버블 | `RetryStatus` · `UserMessage` | 화면 | `RetryStatus.tsx:9-14` | census C | `E3` · M12 · M13 · M15 — AC1 | 재시도 없음 / 아는 분류 / 모르는 분류 | 다시 시도하는 동안 까닭이 보이지 않는다 |
| R-03 · MD-05 / VP-03 · VP-11 | 상세 본문은 상태를 읽지 않는다 | 상세 네 파일 · `CanonicalBackgroundContent` | 화면 | 보조 줄: `McpDetail.tsx:74-77` · `NativeResourceDetail.tsx:53` · `ProviderDetail.tsx:75-78` / 패널: `CanonicalBackgroundContent.tsx:107-109` | census D | M16~M20 — AC7 · AC8 | 연결됨 · 실패 · 인증 필요 · 꺼짐 · 읽기 전용 · 저장 실패 | 상태 글이 두 번 보인다 |
| R-04 / VP-04 | 문서 | ADR-031 | 문서 | 자리 없음 — 시험이 훑는다 | — | — | — | 옛 결정이 현재 규칙으로 읽힌다 |

핵심 자리의 원문 인용(`cite`)은 §7 과 D-003 의 문장이다. 전부 `gate.json` 에 있다.

**census 네 벌**(저장소 루트, 시제품 트리 — 모두 종료 0 · 미분류 0 · 목록만 0). A 는 검색 101 · 운반 후보 66 · 목록 53 · 제외 18, B 는 108 · 77 · 10 · 70, C 는 31 · 16 · 14 · 2, D 는 82 · 81 · 8 · 73 이다.

```bash
T=.agents/skills/handoff-verify/scripts/site_census.mjs; G="-g '!*.test.*' -g '!*.testfixture.*' -g '!*testHarness*'"
S=app/src/renderer/src; C=$S/features/chat; H=$C/harnesses; K=$S/features/skills/components; Z=$K/customize
E=$C/reducer/chatReducer.ts; O=$C/store/chatStore.ts; V=$C/components/transcript/TranscriptViewport.tsx; L=$H/claude/transcript/Timeline.tsx; P=$H/opencode/transcript/Timeline.tsx; J=$H/claude/rightpanel; M=$H/common/rightpanel
# A — 진행을 켜고 끄는 자리
node $T --search "rg -n '\binflight\b|sendStage|awaitsRunning|stageAfterActivity|TURN_END_RESET|settleEndedSend|BEGIN_TURN|CANCEL_CHAT|sessionBusy|sessionResponding' $C/reducer $C/store $C/lib $G" \
  --sites $C/lib/sessionEventState.ts:69-81,$E:561-562,$E:620-638,$E:1057-1075,$E:1670-1689,$E:1772-1804,$E:1826-1829,$E:1835-1838,$E:1847,$E:1849-1859,$E:1958-1970,$E:1983,$E:2223-2224,$E:2232-2233,$O:766,$O:919-923,$O:933,$O:1162,$O:1172,$O:1215,$O:1360,$O:1414,$O:1472,$O:1515,$O:1739,$O:2002,$O:2028,$O:2086-2087,$O:3509 \
  --excluded $E:1975,$C/lib/sendAdmission.ts:23,$C/lib/sendAdmission.ts:36,$C/lib/responseProgress.ts:10,$O:280,$O:1446,$O:1450,$O:1457,$O:1532,$O:1582,$O:2054,$O:2174,$O:2198,$O:2240,$O:3345,$O:3356,$O:3361,$O:3365
# B — 진행을 읽는 화면
node $T --search "rg -n '\binflight\b|useChatBusy|useChatResponding' $S/app $S/pages $S/features -g '!**/features/chat/reducer/**' -g '!**/features/chat/store/**' -g '!**/features/chat/lib/**' $G" \
  --sites $C/components/ChatTile.tsx:64,$C/components/ChatTile.tsx:143,$C/components/transcript/TranscriptView.tsx:27,$L:44,$L:97,$L:102,$P:43,$P:79,$P:98,$P:106 \
  --excluded $S/pages/NewChatLandingPage.tsx:20,$S/pages/ProjectLandingPage.tsx:33,$S/pages/ProjectLandingPage.tsx:126,$S/app/hooks/useChatSessionsSync.ts:13-23,$S/app/hooks/useCompletionNotifier.ts:18-28,$C/hooks/useDirectoryPicker.ts:23,$C/hooks/useTaskContext.ts:26,$C/components/ChatTile.tsx:74,$C/components/ChatTile.tsx:161,$C/components/Composer.tsx:126-127,$C/components/Composer.tsx:240,$C/components/Composer.tsx:270,$C/components/Composer.tsx:313,$C/components/Composer.tsx:320,$C/components/Composer.tsx:428,$C/components/CwdPanel.tsx:27-103,$C/components/CwdButton.tsx:31-70,$C/components/LandingProjectPicker.tsx:22-86,$H/claude/composer/ConversationStatus.tsx:18,$H/opencode/composer/AboveInput.tsx:7,$H/opencode/composer/AboveInput.tsx:22,$H/common/composer/ComposerInputController.tsx:94,$H/common/composer/ComposerInputController.tsx:332-333,$H/common/composer/ComposerInputController.tsx:417,$L:74-86,$P:76-77,$P:88,$H/claude/transcript/claudeBlocks.ts:815-1627,$H/claude/transcript/useScrollAnchor.ts:29-169
# C — 대화 하단
node $T --search "rg -n 'data-reserve-spacer|reserveSpacerPx|footerRef|RetryStatus|PendingAssistantStatus|PendingSteerTurn|TurnErrorBanner|messagePending|data-message-pending' $S/ $G" \
  --sites $V:1171,$V:1224,$V:1237,$V:1358-1360,$L:104-105,$L:110,$L:115,$P:103,$P:108-109,$P:114 \
  --excluded $V:281,$H/common/transcript/PendingSteerTurn.tsx:17
# D — 우측 패널의 상태 글
node $T --search "rg -nP 'role=\"(status|alert)\"|(?<=\.)status\b|\bconnection\b|statusKey|STATUS_KEY' $K $J $M $H/opencode/rightpanel $C/components/rightpanel $S/features/schedules/components/RunHistory.tsx $G" \
  --sites $Z/McpDetail.tsx:74-77,$Z/NativeResourceDetail.tsx:53,$Z/ProviderDetail.tsx:75-78,$J/CanonicalBackgroundContent.tsx:107-109 \
  --excluded $Z/McpDetail.tsx:19,$Z/ExtensionsCatalogView.tsx:162,$Z/ExtensionsCatalogView.tsx:255,$Z/ConnectionDot.tsx:6,$Z/CustomizeList.tsx:84,$Z/ProviderAuthActions.tsx:53,$Z/providerAuthActionModel.ts:12-19,$J/CanonicalBackgroundContent.tsx:203,$J/CanonicalBackgroundContent.tsx:233-256,$J/CanonicalBackgroundContent.tsx:290,$J/CanonicalBackgroundContent.tsx:323-334,$J/LegacySubAgentTile.tsx:59-66,$J/LegacySubAgentTile.tsx:202-247,$M/ArtifactPreviewContent.tsx:22-44,$M/ArtifactViewer.tsx:147-157,$M/FileDiffSection.tsx:523,$M/HistoryPanelBoundary.tsx:34-43,$M/SubAgentTaskDetail.tsx:77,$M/TaskContextContent.tsx:19,$M/TaskOutputContent.tsx:36-41,$M/TaskProgressList.tsx:15-25,$M/TaskProgressList.tsx:33,$M/TaskProgressList.tsx:101-127,$H/opencode/rightpanel/AgentViews.tsx:23,$H/opencode/rightpanel/AgentViews.tsx:48,$H/opencode/rightpanel/Sources.tsx:44,$H/opencode/rightpanel/model.ts:6,$H/opencode/rightpanel/tiles.tsx:44,$H/opencode/rightpanel/tiles.tsx:163,$S/features/schedules/components/RunHistory.tsx:8,$S/features/schedules/components/RunHistory.tsx:52-80
```

제외 사유: A — 진행을 읽어 보내기 · 대기 줄 · 목록을 정하는 줄(값을 바꾸지 않는다). B — 버튼 · 입력창 · 목록이 진행을 읽는 줄. 보낸 순간부터 켜지는 뜻은 0342 와 같다. C — 관찰 대상 선언과 컴포넌트 정의. D — §8 "남기는 글" 과 타입 · 넘기기만 하는 줄.

- **선언 경계**
  - 멈춘 직후 늦게 온 `running` 이 표시를 잠깐 다시 켤 수 있다. 끝이나 빈 점유가 끈다. 0342 도 같다.
  - 점유 스냅숏으로 불러온 답변 중인 대화는 단계가 없다. 그 대화가 끝 갱신 없이 조용히 닫히면 다음 이벤트까지 켜져 있다. 0360 도 같다.
  - 답변 중에 자동 응답이 끝나고 기다리던 입력이 시작하기까지 표시가 잠깐 꺼질 수 있다. 끝과 시작은 따로 온다.
  - 에이전트가 입력을 받기 전에 멈추면 표시는 꺼지고 입력은 에이전트의 대기열에 남는다(§6 둘째 항목).
  - 세션 id 를 받기 전의 새 대화를 멈추는 것은 이 창에서만 듣는다. 이 handoff 가 바꾸지 않는다.
  - 완료 알림은 지금처럼 진행이 꺼질 때 난다.
  - 여백의 크기는 재지 않는다 — 0008 의 규칙 그대로다. 답변이 짧으면 스피너 아래에 빈 자리가 남는다.
- 열린 입력 집합을 판정하는 산출물: 해당 없음.
- 선택적 필드의 뜻: `sendStage` 의 `null` 은 "그 응답의 `running` 을 보았거나 보낸 것이 없다" 다. `prompt.cancelled` 의 `error` 가 없으면 앞서 온 오류를 지우지 않는다.
- 시간·부하에 기대는 시험: 해당 없음 — 시계와 연결을 흉내 채널이 정한다.

## 11. 구현 설계

규범은 §3 · §5 · §7 · §10 이다. [`prototype.patch`](prototype.patch) 는 그것을 지키는 한 벌이다 — 생산 21 파일 · 시험 22 파일 · 실행 규칙 등록 1 · 문서 10. 보호 사본은 들어 있지 않다.

```bash
git apply docs/handoff/0367-screen-regression-restore/prototype.patch   # 설계 커밋의 트리에 그대로 붙는다
```

| 변경/신규 파일 | 책임 | 변경 내용 | 테스트 seam |
|---|---|---|---|
| `chat/lib/sessionEventState.ts` | 단계 규칙 | `SendStage` · `awaitsRunning` · `stageAfterActivity` 를 더한다 | 순수 단위 |
| `chat/reducer/chatReducer.ts` | 진행과 단계 | `BEGIN_TURN` 이 `'sent'` 를 세운다. `running` 이 단계를 비우고, 끝 · 점유 · 영수증 · 오류 · 대기열 · 회수 · 멈춤 · 불러오기가 단계를 본다 | 순수 단위 |
| `chat/store/chatStore.ts` | 보내기의 시작과 마감 | 세 갈래가 `BEGIN_TURN` 을 먼저 부른다. `settleEndedSend` 를 더하고 `sendingInFlight` 를 지운다 | store 단위 · IT-01 |
| `chat/components/transcript/TranscriptViewport.tsx` | 하단 묶음 | 여백 칸을 지우고 하단 묶음에 `data-reserve-spacer` 와 `minHeight` 를 준다. 감싸는 칸을 더하지 않는다 | 렌더 |
| `chat/harnesses/common/transcript/RetryStatus.tsx`(새) | 재시도 안내 | 두 하네스의 같은 코드를 한 벌로 모은다 | 렌더 |
| Claude `Timeline.tsx` · `PendingAssistant.tsx` · OpenCode `Timeline.tsx` · `chat/lib/errorLabels.ts` | 하단의 차례 | Claude 는 재시도 · 상태 → 대기 → 오류. `PendingAssistant` 는 답변 글과 생각만 그린다. OpenCode 는 공유 안내를 쓰고 차례는 그대로다. `errorLabels.ts` 는 주석의 이름만 바뀐다 | 렌더 |
| `chat/harnesses/common/transcript/UserMessage.tsx` | 버블 | '보내는 중' 글을 지운다. 메시지의 `pending` 값은 남는다 | 렌더 |
| `customize/` 여섯 파일 · `skills/hooks/useNativeMcpCatalog.ts` | 상세 본문 · 토글 | 제한 사유 · 실패 · 다시 시도 · 실패 사유 · 노출 안내와 그 배선(`details` · `failedTarget` · `choices` · `failedWrites`)을 지운다. 토스트는 남는다 | 렌더 |
| `chat/harnesses/claude/rightpanel/CanonicalBackgroundContent.tsx` | 백그라운드 작업 패널 | 맨 위의 연결 상태 줄을 지운다 | 렌더 |
| `shared/i18n/resources/{ko,en}.ts` · `app/src/shared/native-resources.ts` | 문구 · 도우미 | 쓰지 않는 문구 여덟과 `catalogResourceKey` 를 지운다 | typecheck |
| `app/scripts/ui-thread-rules.mjs` | 시험 자리 | 새 시험 세 파일을 등록한다 | `check-ui-thread` |
| `docs/` 열 파일 | 결정과 현재 상태 | `docs/decisions/031-send-progress.md` 를 더한다. ADR-028 은 상태 줄만, 목록 · 문서 지도 · 화면 상태 · 렌더링 · 컴포넌트 · 폐쇄망 · 인증 · IPC 문서의 해당 문장을 고친다 | AT-04 · `check-doc-inventory` |

### 비보호 시험의 이전

바꿀 수 있는 이유는 둘뿐이다 — 보낸 순간 켜지는 진행(D-002 · D-003), 없어진 글과 배선(D-005 · D-006). 다른 이유로 기대가 달라지면 회귀다.

| 파일 | 바뀌는 기대 |
|---|---|
| `useSessionCompletion` · `chatStore.{test,detached,listen,panelTiles,planOwner,concurrency.order}` · `src/shared/concurrency-order.testfixture.ts` | 보낸 직후 진행이 켜져 있다. 답변을 시작시키는 이벤트를 `running` 으로 준다 |
| `chatReducer.{model,parts,runtime-resilience}` | `BEGIN_TURN` 의 뜻과 `running` 뒤의 시작 시각 |
| `TranscriptViewport.transition`(p12) · OpenCode `AssistantSegment.render` | 여백이 하단 묶음의 최소 높이다 · 재시도 안내의 import |
| `ExtensionChoice.render` · `ExtensionsCatalogView.interaction` · `ProviderDetail.render` · `mcpDetail.render` | 본문에 상태 글이 없다 |
| `src/shared/native-resources.test.ts` | 삭제 — 시험하던 함수가 없어진다 |
| 새 UT 넷 | `sessionEventState.test.ts`(칸 추가) · `chatReducer.sendStage.test.ts` · `chatStore.sendEnd.test.ts` · `RetryStatus.render.test.ts` |

### 테스트 가능성

- 순수 seam: 단계 규칙은 `sessionEventState.ts` 에 있고 store · React 를 부르지 않는다.
- 순서를 관측할 지점: `send-progress.testfixture.ts` 가 에이전트의 창 이벤트를 받은 차례로 화면 store 에 넣고, 이벤트마다 진행 값을 적는다.
- 구현자 주의: `src/shared/native-resources.test.ts` 를 지운 뒤 스테이지에 올리고 `check-product-naming` 을 돌린다. 추적 중인 파일이 없으면 검사기가 ENOENT 로 멈춘다.

## 12. End-to-end 영향

### producer → consumer

```text
채팅 턴 · 처리기 → 세션 이벤트(oo:chat:event) → ingestChatEvent → reducer(진행 · 단계) → 스피너 · 버튼 · 목록 · 완료 알림
```

- producer 기준: 바꾸지 않는다. 실제 에이전트 코드가 내는 차례는 아래와 같다.

| 길 | 창에 오는 차례(진행) |
|---|---|
| 정상 | 보냄(켜짐) → 점유 준비 → 점유 답변 → `prompt.queued` → `running` → `prompt.accepted` → 답변 → `idle end_turn`(꺼짐) → 빈 점유 |
| 조용히 닫힘 | 보냄(켜짐) → 점유 준비 → … → 빈 점유(꺼짐) |
| 채널 열기 실패 | 보냄(켜짐) → 점유 준비 → `session.state` 오류(꺼짐) → `prompt.cancelled` → 빈 점유 |
| 멈춘 답변의 끝이 늦게 옴 | 보냄(켜짐) → 앞 응답의 `idle cancelled`(그대로) → `running` → `idle end_turn`(꺼짐) |
| 답변 중에 멈추고 바로 다시 보냄 | 멈춤(꺼짐) → 보냄(켜짐) → `prompt.queued` → 빈 점유(꺼짐) — 그 입력은 앞 실행의 대기열에 남는다(§6 둘째 항목) |
| 답변 중에 이어 보냄 | `idle end_turn`(꺼짐) → 점유 답변 · 듣기 → `running`(켜짐) → `idle end_turn`(꺼짐) |

- consumer 파생 규칙: §10 표. 화면은 이벤트의 값으로만 정하고 시간으로 추측하지 않는다.
- 파생 가능한 합성값: `sendStage` 는 이 창의 기억이고 저장하지 않는다. 대화를 다시 불러오면 점유 스냅숏이 진행을 정한다.

### 진행 값의 기존 소비처

| 기존 소비처 | 보낸 순간 켜지는 영향 | 회귀 AC |
|---|---|---|
| 중단 버튼 · 입력창(`Composer.tsx` · `ComposerInputController.tsx`) | 보낸 순간 중단 버튼이 선다 — 0342 와 같다 | AC1 · VP-09 |
| 대화 목록의 진행 점(`useChatSessionsSync.ts`) | 보낸 순간 점이 선다 — 〃 | VP-09 |
| 완료 알림(`useCompletionNotifier.ts` · `useSessionCompletion.ts`) | 진행이 꺼질 때 난다. 완료 표시는 끝 갱신에서만 선다(0360 ΔV3 R8) | VP-09 |
| 폴더 · 프로젝트 바꾸기 잠금(`CwdPanel.tsx` · `CwdButton.tsx` · `LandingProjectPicker.tsx`) | 보낸 순간 잠긴다 — 〃 | VP-01 |
| 여백과 스크롤(`useScrollAnchor.ts`) | 앵커는 전송 횟수를 본다. 보낸 순간 한 번 오른다 | AC2 · AC6 |

## 13. Lifecycle / 오류 / 정리

- 생성/시작: 보내기 세 갈래와 이어가기 초안이 진행과 단계를 함께 세운다.
- 취소/중단: 바로 끄고 단계를 `'stopped'` 로 둔다. 다음 보내기가 `'sent'` 로 바꾼다.
- 종료/quit/crash/renderer-gone: 호스트를 잃으면 진행을 끄고 보류 입력을 되돌린다(0360 R7 그대로). 창이 다시 뜨면 이력과 점유 스냅숏으로 시작한다.
- retry/timeout/partial failure: 재시도 알림(`session.notice`)은 진행을 바꾸지 않는다. `running` 이 안내를 비운다.
- cleanup/rollback: 진행을 끄는 갈래가 `TURN_END_RESET` 하나를 지나 단계 · 시작 시각 · 재시도 · 워크트리 단계를 함께 비운다.
- **다중 저장소 쓰기**: 해당 없음 — 저장 경로를 바꾸지 않는다. 판정 문서는 이 plan · `verify.md` 와 `INDEX.md` 다.

## 14. 성능 / 상한 / 최적화

- 새 출력 · 새 요청: 없음. 새 이벤트도 없다.
- 줄어드는 일: 새 대화의 차례를 정하며 메시지 전부를 훑던 `sendingInFlight` 가 없어진다.
- 하단 묶음의 내용이 여백보다 작으면 스피너가 켜지고 꺼져도 묶음의 높이는 여백 그대로다. 지금은 여백에 내용의 높이가 더해진다.
- 캐시/snapshot/호출 축소: 해당 없음.

## 15. 외부 구현 포트 / 문서 계약 (해당 시)

해당 없음. 폐쇄망 확장 문서에서 로그인 프리 연결 실패의 표시를 말하던 문장 둘만 고친다 — 확장이 구현할 계약은 그대로다.

## 16. 기존 결정·규칙과의 관계

| 기존 결정/규칙 | 출처 | 본문에서 건드리는 문장 | 결과 |
|---|---|---|---|
| 진행 = 채널 running · requires_action, 끝 = idle 하나 | 0360 D-003 | D-003 · AC2 | 유지 — 이 창이 보낸 입력의 `running` 전에만 다른 끝을 더한다 |
| 보낸 직후 = 안 B — '보내는 중' · 진행은 running 에서 | 0360 D-004 · ADR-028 | D-001 · D-002 | 부분 변경(사용자) — 버블이 바로 서고 확인에 정식이 되는 것은 유지. ADR-031 이 적고 ADR-028 은 상태 줄만 고친다 |
| 낙관 커밋 · 미확정 강등(0068) | 0360 이 지움 | §9 유지하는 것 | 되살리지 않는다 — 버블은 보류로 서고 `prompt.accepted` 가 정식으로 바꾼다 |
| 앵커 50% · 여백은 다음 메시지까지 유지 | 0008(사용자) | D-004 | 유지 — 크기와 유지 시점은 그대로, 자리만 하단 묶음 안이다 |
| 예약 공간 · 대기 · steer · 오류는 뷰포트의 꼬리에 | 0326 D-037 | D-004 · D-008 | 유지 — 꼬리 안의 차례를 정한다 |
| 상세 본문에는 제한 사유 · 재시도만 남는다 | 0332 D-021 · D-028 · D-033 | D-005 | 변경(사용자) — 본문에 아무 상태도 남기지 않는다 |
| 보조 줄의 점과 상태 글 | 0332 D-024 · D-032 · D-035 | D-005 | 유지 |
| 실패는 상세에 사유를 보인다 | 0291 D-005 | D-005 | 부분 변경(사용자) — 점 · 글은 유지, 사유는 로그에만 남는다 |
| 읽기 전용 사유 · 실패 행의 재시도 | 0333 AC4 · AC5 · AC7 · D9 | D-005 | 표시 부분 변경(사용자) — 잠긴 토글과 다시 켜기는 그대로다 |
| 작업 카드의 '종료 확인 불가' · '프로세스 종료' | 0239 D-012 | D-006 | 유지 |
| 기존 ADR 의 본문은 고치지 않는다 | `docs/AGENTS.md` · 0366 D-091 | §11 문서 행 | 유지 |

## 17. 리스크 / 트레이드오프

| 리스크 | 완화/결정 |
|---|---|
| 에이전트가 `running` 도 빈 점유도 내지 않고 멈추면 스피너가 남는다 | 중단과 호스트 잃음이 끈다. IT-01 의 열한 길은 모두 꺼진 채 끝난다 |
| 여백의 크기를 그대로 두어 답변이 짧으면 스피너 아래가 비어 있다 | 0008 의 사용자 결정이다. 크기를 줄이려면 앵커 규칙을 바꾸는 결정이 필요하다 |
| 연결 실패의 사유가 화면에서 없어진다 | 사용자 결정(D-005). 로그에 남는다 |
| 시제품 좌표와 구현 좌표가 다르다 | 핵심 자리 범위는 시제품 기준이다. `prototype.patch` 를 그대로 붙이면 같다. 다르면 구현 보고에 적고 검증자가 고친다 |
| 설계 커밋부터 구현까지의 CI | 영향 없음 — 새 사본은 커밋에 없고, S-12 사본은 지금 코드에서도 통과한다(§19-D) |

- 되돌리기 어려운 결정: 없음 — 창 계약과 저장 형식을 바꾸지 않는다.
- 신규 의존성: 없음.

## 18. 영향 받는 파일 / 문서

- 생산 21 파일(+184 / −260) — 화면 20, `app/src/shared/native-resources.ts` 1. 새 파일은 `RetryStatus.tsx` 하나다.
- 비보호 시험 22 파일(+636 / −94) — 기대를 옮긴 17 · 칸을 더한 1 · 새 파일 3 · 삭제 1.
- 보호 사본 7(새) — 구현 턴이 복사한다. `app/scripts/ui-thread-rules.mjs` 1.
- 문서 10 — ADR 새 1 · 상태 줄 1 · 목록과 지도 2 · 현재 상태 문서 5 · 절차 문서 1.

## 19. 게이트와 시간 분배

### 시간 분배 (이 PC에서 측정)

| 작업 | pair 시험(실행 시간) | 핵심 자리 × 항 변이 수 × oracle 시간 | 합 | 예산 |
|---|---|---|---|---|
| T1 — 진행 표시 | VP-01 3.8 s · VP-05 1.9 s · VP-06 4.4 s · VP-07 1.1 s · VP-08 1.5 s · VP-09 6.0 s = 18.7 s | 단계 규칙과 reducer(A1~A13) 60 × 약 1.0 s · store(B1~B7) 12 × 약 1.9 s · M1~M9 9 × 1.4~2.0 s = 113 s · 깨끗한 oracle 10 s | 141 s | 300 s |
| T2 — 대화 하단 | VP-02 3.6 s · VP-10 3.1 s = 6.7 s | E1 4 × 2.2 s · E2 2 × 3.6 s · E3 3 × 2.0 s · M10~M15 6 × 약 4.0 s = 46 s · 깨끗한 oracle 16 s | 69 s | 150 s |
| T3 — 우측 패널 | VP-03 2.8 s · VP-11 2.5 s = 5.3 s | M16~M20 5 × 약 2.6 s = 13 s · 깨끗한 oracle 5 s | 23 s | 60 s |
| T4 — 문서와 회귀 | VP-04 0.9 s · VP-12 1.9 s · VP-13 3.1 s · VP-14 4.1 s · VP-15 16.1 s = 26.1 s | — | 26 s | 80 s |
| 전체 | 〃 | 변이 101 | **268 s**(대조 · 준비 포함) | **590 s**(상한 600 s) |

- 측정 방법: 시제품에서 전체 게이트를 한 번 돌렸다 — PASS, 보호 14/14 · pair 15/15 · 변이 101/101 red · 찾은 것 0.
- 사용자 PC: 0366 의 게이트가 사용자 PC 에서 296 s, 이 PC 에서 163 s 였다 — 1.8배다. 같은 비율이면 약 480 s 다.
- 줄인 방법: reducer 와 단계 규칙의 oracle 을 UT 한 파일로 좁혔다. 첫 게이트에서 산 변이 열둘은 코드를 단순하게 하고 입력을 더해 닫았다.
- 넘칠 때 줄일 순서: VP-15 를 `components/transcript` 와 하네스 둘로 나눈다 → M10~M15 의 oracle 을 렌더 UT 로 옮긴다. 시험을 빼지 않는다.
- 결과 파일은 설계 커밋에 넣지 않는다 — 구현 게이트가 정본이다.

### 19-D. 앞 handoff 보호 원본 S-12(D-010)

원본과 사본을 같은 내용으로 함께 고쳤다. 고친 시험은 지금 코드와 시제품에서 모두 통과한다.

| 원본 → 사본 | 바뀐 것 | 지금 코드 / 시제품 |
|---|---|---|
| 0360 `session-events-screen.states.test.ts` → `app/src/renderer/src/features/chat/store/` | 첫 사례에서 보낸 직후와 확인 직후의 `inflight() === false` 두 줄을 뺐다. 머리 주석 두 곳이 0367 을 가리킨다 | 9/9 · 9/9 |

- 나머지 앞 보호 사본은 바꾸지 않았다. 실제 CLI 를 띄우지 않는 122 파일이 시제품에서 모두 통과한다(vitest 113 · `node --test` 9).
- 실제 CLI 를 띄우는 통합 사본 13 파일은 돌리지 않았다. 이번 변경은 에이전트 코드를 고치지 않는다.
- 새 동작의 반대 단언(보낸 직후 켜져 있다)은 AT-01 과 ST-01 이 갖는다.

### gate.json

[`gate.json`](gate.json) 이 정본이다 — `base` `f47d04773589df3fd386f6390cd2480e6dd75172` · 보호 14(새 7 + 0360 4 + 0364 3) · pair 15 · 핵심 자리 23 · 등록 변이 20 · 동치 0 · 작업 4.

- VP-01 과 VP-02 는 한 파일을 `-t "0367 AT-0N"` 으로 나눠 돈다.
- dry-run 과 census 는 시제품 트리에서 돌렸다 — 핵심 자리의 줄이 거기에 있다.

### 그 밖의 gate

- 적용할 하위 가이드: `app/AGENTS.md §better-sqlite3 ABI · 제약 환경 게이트 가이드`. 게이트는 `node node_modules/vitest/vitest.mjs run` 만 쓴다.
- 구현 마지막: 전체 게이트 PASS + `npm run lint && npm run typecheck` + `node scripts/check-ui-thread.mjs` · `node scripts/check-doc-inventory.mjs --check` · CI 는 GitHub Actions.
- 사람 실기: 없음. 시각 품질은 사용자가 앱에서 본다 — 보낸 직후의 스피너, 두 번째 답변의 스피너 자리, 연결에 실패한 MCP 항목의 상세.

## READY self-review

- [x] Decision Ledger의 ACTIVE/SUPERSEDED/OPEN이 여러 턴의 결정을 보존하고, 조건절·이유절을 재해석하지 않았다 — 해석은 출처 칸에 "해석" 으로 적었다.
- [x] Part I만 읽어도 완료 상태가 이해되고, 각 핵심 동작이 AC와 Technical Design에 연결된다.
- [x] Technical Design에 AS-IS·TO-BE가 같은 축으로 있고, Delta의 각 변경이 파일·AC에 추적된다.
- [x] 수치·전칭 표현·외부 규약·문서 앵커·기존 테스트 인용을 실측했다.
- [x] 각 AC가 실행 가능한 동작 기준·보호 시험·프로덕션 도달 경로를 가진다. semantic 목표를 structural proxy로 검증하지 않는다.
- [x] V mode·기준이 맞고, 모든 NEW/CHANGED node에 같은 레벨 REQUIRED pair, 영향받은 INHERITED node에 REGRESSION pair가 있다.
- [x] **보호 시험 원본이 `tests/`에 있고 현재 코드에서 실패함을 확인했다**(76/84 red · 설계 커밋에 새 사본 없음).
- [x] §10 자리 목록이 census 미분류 0이고, 핵심 자리마다 원문 인용과 좁은 oracle이 있고, 규칙 칸의 분기마다 UT 입력이 있다.
- [x] **시간 분배 합 ≤ 600초**(이 PC 268 s · 예산 합 590 s)이고 `gate.mjs 0367 --dry-run`이 형식 오류 없이 읽는다.
- [x] 선언 경계는 시제품과 기준 트리에서 본 것만 적었다. 열린 입력 집합 판정은 해당 없음.
- [x] 부팅·등록 변경의 기존 소비처, producer/consumer 양쪽 의미, 상한·one-way door를 확인했다.
- [x] INDEX `## 새 handoff 후보`에서 겹치는 행을 확인했다(0). 사람 실기로 미룬 순수 로직이 없다.
- [x] 게이트 명령이 대상 subtree의 현재 `AGENTS.md`와 충돌하지 않는다.
- [x] `ACTIVE 결정 ↔ AC` 대조 결과를 §3 갱신 메모에 적었고, 산출물 문장 규칙을 지켰다.

---

> **[구현자 기입]** 이하는 구현 턴에서 채운다. 절차 정본은 [`handoff-impl/SKILL.md`](../../../.agents/skills/handoff-impl/SKILL.md).
> **모든 impl 턴이 같은 다섯 필드를 다시 채운다** — 표제(`… (r2)`, `… (r2.2)`)만 바꾸고, 해당 없는 필드는 `해당 없음`으로 남긴다.

## [구현자 기입] 구현 보고 (r1)

| 필드 | 내용 |
|---|---|
| 구현 보고 | 설계 커밋의 `prototype.patch`(생산 21 · 비보호 시험 22 · `ui-thread-rules.mjs` 1 · 문서 10)를 적용하고, 보호 시험 원본 7개(새 7 파일)를 `gate.json` 대상 경로에 바이트 그대로 복사했다(기존 0360·0364 사본 7개는 바이트 일치 확인). `app/src/shared/native-resources.test.ts` 삭제를 스테이지에 올려 `check-product-naming` ENOENT를 피했다. `eslint --fix`가 건드린 무관한 기존 파일 11개는 복원했다. |
| 게이트 결과 | [`evidence/gate/r1.md`](evidence/gate/r1.md) — **PASS** · 427s / 600s · 보호 시험 14/14 동일 · pair 15/15 통과(VP-01~VP-15) · 변이 101개(red 101 · green 0 · SKIP 0) · 찾은 것 없음. 추가 검증: `npm run lint`(0 errors, 기존 20 warnings) · `npm run typecheck`(node·web·test 0 errors) · `check-ui-thread` OK · `check-doc-inventory --check` OK(9 items, 126 channels) · `check-product-naming` OK(3272파일 · 허용 7항목) · `check-test-budgets` OK · `check-compositor-rules` OK · `check-migrations-appendonly` OK. 전체 `ci.yml`은 push 뒤 GitHub Actions에서 확인한다. |
| 설계 대비 차이 | 해당 없음 — `prototype.patch`를 그대로 적용해 §3·§5·§7·§10 설계와 동일하다. |
| Product/UX 파생 검토 | 보낸 순간 스피너와 상태 표시가 답변 바로 아래에 서고 '보내는 중' 글이 사라진다. 두 번째 답변부터 빈 자리(`data-reserve-spacer`)는 하단 묶음의 `minHeight`로 들어가 진행 표시·대기 메시지·오류 아래에 남는다. Claude 하단에 재시도 안내가 복구되었다. 플러그인 상세(하네스 MCP·사용자 MCP·내장 서비스)와 백그라운드 작업 패널 본문에서 연결 상태·사유·재시도 글이 제거되고 보조 줄의 점과 상태 글 한 번만 남는다. |
| 발견 | `npm run lint`가 `--fix`로 무관한 기존 파일 11개를 수정해 `git checkout --`로 복원했다(이번 범위 밖). `app/src/shared/native-resources.test.ts` 삭제 뒤 `git rm`으로 스테이지에 올려 `check-product-naming`을 통과시켰다. |

---

## [검증자 기입] 파생 이슈

| # | 이슈 | 출처 | 처리 | 상태 |
|---|---|---|---|---|
| D1 | 새 대화를 세션 id 전에 멈추고 다시 보내면 둘째 메시지가 창에 없는 대화로 가거나, 스피너와 새 대화의 차례가 풀리지 않는다 | [verify 1](verify.md) · [재현 시험](evidence/verify1-d1-probe.txt) | 고침(설계자) — 0360 R7 의 재전송 거부가 멈춘 뒤에 빠졌다 | 열림 |
