# Plan — 0332-right-panel-global-depth

> 0330 기준 사용자 피드백 중 **우측 패널** 추가 요구 5건을 받는 후속 handoff다. transcript 항목은 [0331](../0331-transcript-feedback-followup/plan.md)이 받는다(0331 D-001).
> 절차 정본은 [`handoff-plan/SKILL.md`](../../../.agents/skills/handoff-plan/SKILL.md), 협업/상태 머신은 [`docs/handoff/AGENTS.md`](../AGENTS.md).

## 메타

| 항목 | 값 |
|---|---|
| slug | `0332-right-panel-global-depth` |
| 작성자 | Claude Code (V1·ΔV2·ΔV3·ΔV4·ΔV5·ΔV6~ΔV12) · Codex (ΔV1 추가 요구·§22 기술 보완) |
| 일자 | 2026-11-26 · §22 재계획·ΔV4 2026-11-27 · ΔV5 2026-11-29 · ΔV6 2026-11-30 · ΔV10 2026-12-02 · ΔV11·ΔV12 2026-12-03 |
| 매핑 | 0330 사용자 피드백(2026-11-26) · 형제 handoff 0331 · PR #656 소유자 리뷰(2026-11-26 — 1차 기준 `3f3646fb`, 2차 기준 `09d8b2ae`) · 0331~0333 사용자 실측(2026-11-27 — 기준 `c052c301`, §23) · 50ms 예산 이연 사용자 결정(2026-11-29, §24) · 트랜지션 해석·열기 스피너 사용자 결정(2026-12-03, §30) · 폭 하나·재시작 = 일반 열기·DOM 다시 그림 사용자 결정(2026-12-03, §31) |
| 상태 | plan/READY (ΔV12 — §31 · verify 6 정정 RETURN_TO_PLAN(D-15 PLAN_GAP) + 사용자 결정: 폭 하나 · 재시작 = 일반 열기 · DOM 다시 그림) · 직전 verify/RETURN_TO_PLAN (verify 6 — round 61 정정) · 직전 impl/IMPL_DONE (r6 — ΔV11 구현 + verify 5 D-14 + round 60 항 변이) · 직전 plan/READY (ΔV11 — §30 · 사용자 결정: 트랜지션 = 상자의 움직임 · 열 때 내용 준비 스피너) · 직전 verify/FAIL (verify 5 — D-14 · review round 60 정정: D-13 확장 → ΔV11 경계 · ⑦ 잔여 6) · 직전 impl/IMPL_DONE (r5 — verify 4 FAIL 정정) · 직전 verify/FAIL (verify 4) · 직전 impl/IMPL_DONE (r4 — verify 3 FAIL 정정) · 직전 verify/FAIL (verify 3) · 직전 impl/IMPL_DONE (r3 — ΔV10 구현) · 직전 plan/READY (ΔV10 — §29 · verify 2 PLAN_GAP 정정) · 직전 impl/IMPL_DONE (ΔV9 — §28 · r1.7) · ΔV8(§27)는 r1.6 · ΔV7(§26)는 r1.5로 구현됐다 · ΔV6(§25)는 r1.4로 구현됐다 · ΔV4는 r1.3으로 구현됐다 · ΔV5(§24)는 규범 변경만 · verify 1 = RETURN_TO_PLAN(보류 — §25-H) · ΔV6는 구현 r1.4(Claude) 대상 |
| V mode | `Delta V` |
| 기준 V | 0332 V1 + ΔV1 + ΔV2 (`09d8b2ae`) |
| 이번 V revision | `ΔV12` — 사용자 결정: 폭은 Work/Code 구분 없는 값 하나(첫 실행 360) · 앱 재시작 = 일반 열기 · 열린 채 다시 그려질 때 스피너 없음 · DOM은 다시 그림 · 깊이 이동은 원칙 밖(§31). 직전 `ΔV11` — 사용자 결정: 열기·닫기 전환 = 상자(레이아웃)의 움직임, 내용 수명은 별도 · 열 때 내용이 준비되는 동안 내용 영역 가운데 스피너(§30). 직전 `ΔV10` — verify 2 PLAN_GAP 정정: 닫기 초점 순서 · 같은 키의 하네스 변경 · 프레임 전환 좌표(§29). 직전 `ΔV9` — 노란 점 = 켜졌지만 인증 안 됨(§28). 직전 `ΔV8` — 상세 머리 2행 3열 · 점 = 토글 상태 · 본문 세션 줄 제거 · 관리 MCP 토글 1개(§27). 직전 `ΔV7` — 플러그인 카드 점 제거 · 상세 머리 [토글][케밥] · 카드 선택 표시(§26). 직전 `ΔV6` — 모든 우측 패널·도구 카드 그룹의 공통 전환 + 플러그인 라우팅 상세 템플릿·카드(사용자 요구 보완, §25). 직전 `ΔV5`(§24) · `ΔV4`(§23) |
| 유효 V | `V1 + ΔV1 + ΔV2 + ΔV3 + ΔV4 + ΔV5 + ΔV6 + ΔV7 + ΔV8 + ΔV9 + ΔV10 + ΔV11 + ΔV12` |
| 기준 트리 | `18b5d5f`(0330 verify 3의 앱 코드) · ΔV4 기준 `c052c301` · ΔV5 기준 r1.3 구현(좌표 — 검증자 기입) · ΔV10 기준 `021653a` · ΔV11 기준 `18d4c460`(r5 구현 — `18d4c460..a7f0384` 앱 diff 0) · ΔV12 기준 `c8c8d662`(r6 구현 — `c8c8d662..41d6cc6f` 앱 diff 0) |

# Part I — Product & UX Contract

## 1. Context / 목표

- 해결하려는 문제: 우측 패널이 세션마다 따로 열리고 닫히며, 세션을 옮길 때마다 다시 열리는 애니메이션이 재생된다. Work/Code 사이 폭이 튀고, 열기·닫기는 순간 전환이다. 타일을 여러 열·행으로 동시에 놓는 그리드는 쓰지 않는 복잡도다.
- 완료 후 달라지는 것: 패널은 좌측 nav처럼 앱 전역에서 열림·폭을 가진 하나의 프레임이다. 세션을 옮겨도 프레임은 그대로이고 내용만 바뀐다. 폭 차이와 열기·닫기는 부드럽게 전환된다. 패널은 한 화면씩 깊이(스택)로 이동한다.
- 성공을 사용자 관점에서 한 문장으로: 패널을 한 번 열어 두면 어느 세션에서도 같은 자리·같은 종류의 화면으로 남고, 들어가고 나오는 이동이 뒤로 가기 하나로 일관된다.

## 2. 사용자 의도 / 요구 출처

| 구분 | 내용 | 출처 |
|---|---|---|
| 명시 요구 | “우측 패널을 좌측 nav처럼 전역 관리로 전환. 열림/닫힘 상태를 전역으로 관리하며 프레임을 세션에 귀속하지 말 것.” | 사용자 피드백 2026-11-26 |
| 명시 요구 | “유측 패널이 열린 상태로 세션 이동 시, 우측 패널이 다시 열리는 효과 제거.” | 같음 |
| 명시 요구 | “work/code 간 세션 이동 시, 기본 우측 패널의 사이즈가 다름. 트랜지션 효과로 사이즈 조정. 또한 우측 패널이 열기/닫기로 상태가 변할때 트랜지션 효과로 나타났다 사라지도록 변경할 것.” | 같음 → 폭 부분(“기본 우측 패널의 사이즈가 다름 … 사이즈 조정”)은 ΔV12 D-039가 대체 — 폭 하나 |
| 추가 명시 요구 | “모든 gui 상태 변화는 트랜지션( smooth) 으로 렌더링 … 우측패널 on/off 시 우측패널이 나타나고 사라짐, 동시에 transcript 영역 재조정. 우측패널 depth 이동.” | 사용자 추가 피드백 2026-11-26. 스크롤바 이동은 0331 AC12 |
| 명시 요구 | “이제 우측 패널은 depth 이동이 기본으로 할 것. 기존의 4x4 지원은 폐기. 관련 코드도 모두 제거할 것” | 같음 |
| 명시 요구 | 질의 답 — depth: “스택 이동”(설명 “패널은 한 화면만 보인다. 다른 타일·상세·산출물을 열면 그 위로 한 단계 들어가고(push), 뒤로 가기로 직전 화면에 돌아온다. 닫기는 패널 전체를 닫는다.”) | 이번 턴 AskUserQuestion |
| 명시 요구 | 질의 답 — 세션 이동: “화면 종류 유지”(설명 “Work/Code별로 마지막에 본 화면 종류를 전역으로 기억해 새 세션의 같은 화면을 보인다. 지원하지 않는 종류면 그 모드의 기본 화면.”) · 질문 전제 “상세·산출물처럼 그 세션에만 있는 깊은 화면은 이동 시 닫힙니다” | 같음 |
| 리뷰 요구 | “계획 작성자(Claude)가 아래 동작을 결정하고, 각 결정에 구현 소유자와 통과 기준을 연결하면 같은 설계 커밋에서 해당 핸드오프를 READY로 전환해 주세요.” — 0332 3묶음(설정·폭 전환 · 전역 프레임·화면 복원 · 깊이 이동·그리드 폐기) | [PR #656 소유자 댓글](https://github.com/muzaby/orca-skin/pull/656#issuecomment-7189285486) · 반영 대조는 §20-A |
| 리뷰 요구(2차) | “기존 필수 검증 `VP-01`의 누락 기본값을 Work 360px·Code 520px로 맞춰 주세요. 일반 `navigate(X)`가 닫힌 패널을 `[X]`로 여는 규칙에는 산출물 성공(A2)의 예외를 명시해 주세요.” | [PR #656 소유자 댓글(2차, `09d8b2ae` 기준)](https://github.com/muzaby/orca-skin/pull/656#issuecomment-7189285486) · §21 |
| 추론 의도 | ‘4x4’ = 현재 여러 열 × 열당 2행 타일 그리드(`ROWS_PER_COL = 2`) — 질문 문구로 확인받음 | 질의 1 전제 |
| 추론 의도 | “좌측 nav처럼” = 좌측 nav의 `sidebarCollapsed`·`sidebarWidth`처럼 설정에 저장되어 앱 재시작 뒤에도 유지 — 추론 | `TweakProvider.tsx:20-21` · `protocol.ts:810-816` |
| 추론 의도 | 자동 이벤트(턴 시작·세션 열기의 기본 타일)는 전역 열림을 바꾸지 않는다 — 좌측 nav는 스스로 열리지 않는다 — 추론 | 질의 2 전제 |

## 3. Decision Ledger

| ID | 결정 | 이유/조건 | 출처 | 상태 | 대체 관계 |
|---|---|---|---|---|---|
| D-001 | 패널 프레임(열림·폭)은 세션이 아니라 앱 전역 상태다. 좌측 nav처럼 설정에 저장한다 — `rightPanelOpen`·`rightPanelWidths { work, code }` | “좌측 nav처럼 전역 관리 … 프레임을 세션에 귀속하지 말 것” | 사용자 피드백 | ACTIVE | 세션별 `rightPanelTiles`·`rightPanelColWidths` 대체 · 저장 키의 폭 부분은 D-039(ΔV12)가 `rightPanelWidth` 하나로 잇는다 |
| D-002 | 열린 채 세션을 옮기면 프레임 DOM은 그대로이고 진입 애니메이션이 재생되지 않는다. 내용만 새 세션으로 바뀐다 | “다시 열리는 효과 제거” | 사용자 피드백 | ACTIVE | — |
| D-003 | 폭은 Work/Code별 전역 값(기본 360px, 범위는 `sidePaneBounds`)이고, 폭이 다른 종류의 세션으로 옮기면 200ms 동안 폭이 전환된다. 열기는 0→폭, 닫기는 폭→0 전환이며 닫는 동안 내용은 남는다. 드래그 중·`prefers-reduced-motion`은 전환 없음 | “트랜지션 효과로 사이즈 조정 … 나타났다 사라지도록” · 수치 200ms는 기존 `transition-[flex-basis] duration-200`을 따른 설계자 기본값 | 사용자 피드백 | SUPERSEDED | D-011 — 모드별 기본 폭을 정함(리뷰). 200ms·닫는 중 내용 유지·드래그/축소 모션 규칙은 D-011이 그대로 잇는다 |
| D-004 | 정착한 패널은 한 화면만 보인다(스택). 다른 타일·상세·산출물·작업 상세를 열면 push, 뒤로(헤더 버튼·Escape)로 pop, 닫기는 패널 전체를 닫고 스택을 비운다. 이미 스택에 있는 타일을 열면 그 층까지 pop한다. 메뉴·토글에서 지금 맨 위 화면을 다시 고르면 닫는다 | 답 “스택 이동” | 질의 | ACTIVE | 0205~0215 타일 그리드 · OpenCode 상세 덮기 규칙(`rendering.md` “상세에는 추가 제목·뒤로 행 없이”) 대체 |
| D-005 | 여러 열·행 타일 그리드와 그 코드(열 구조 상태·열/행 폭·분할·리플로우 슬라이드·가로 스크롤·`columnMode`)를 모두 제거한다 | “기존의 4x4 지원은 폐기. 관련 코드도 모두 제거할 것” | 사용자 피드백 | ACTIVE | — |
| D-006 | Work/Code별 마지막 루트 화면 종류(타일 id)를 앱 실행 동안 전역 기억한다. 세션을 옮기면 새 세션 종류의 기억 화면으로 스택을 다시 세우고, 그 하네스·종류가 지원하지 않으면 기본 화면(`initialTile ?? taskTarget`)이다. 상세·산출물·작업 상세 층은 닫힌다 | 답 “화면 종류 유지” · 질문 전제 “깊은 화면은 이동 시 닫힙니다” | 질의 | SUPERSEDED | D-013 — ‘루트’를 ‘맨 위 타일 층’으로 고치고 갱신 시점·예시를 고정(리뷰) |
| D-007 | 자동 진입: 턴 시작·세션 열기의 기본 타일 활성화는 열림을 바꾸지 않는다. 계획 검토 요청은 활성 세션이고 패널이 열려 있을 때만 `plan`을 push한다. 사용자 조작 진입(메뉴·카드·버튼)은 닫혀 있으면 연다 | “좌측 nav처럼” — 설계자 기본값 | 설계자 | ACTIVE | `chatReducer` `BEGIN_TURN`·`LOAD_SESSION`·`RECV_EVENT`의 `activateTile` 대체 |
| D-008 | 확대(expand)·초점 복귀·산출물 뷰어 기능은 유지한다 — 스택의 맨 위 화면에 적용된다 | 피드백 대상 아님 | 설계자 | ACTIVE | — |
| D-009 | 패널을 열고 닫거나 폭을 바꿀 때 transcript가 같은 프레임·같은 진행률로 남은 폭을 차지한다. 깊이 진입과 뒤로 가기는 패널 안에서 반대 방향으로 전환한다 | 사용자 추가 모션 요구 | 사용자 | ACTIVE | D-002~004 보완 |
| D-010 | 앱 전체의 가시 상태 전환에는 [디자인 시스템 §7](../../arch/frontend/design-system.md#앱-전체-gui-전환-원칙)을 적용한다. 조립 화면은 영역 간 타이밍, 공통 컴포넌트와 기능 컴포넌트는 각자 소유하는 상태의 전환을 담당한다 | 모든 GUI 상태 변화에 적용 | 사용자 | ACTIVE | 0331 AC12는 transcript 스크롤 담당 |
| D-011 | 폭은 Work/Code별 전역 값이고 저장값이 없는 첫 실행의 기본은 **Work 360px · Code 520px**다(범위 `sidePaneBounds` — 최소 320 · 최대 min(960, host−240), 좁은 창은 자른다). 폭이 다른 종류의 세션으로 옮기면 200ms 동안 폭이 전환된다. 열기 0→폭, 닫기 폭→0 전환, 닫는 동안 내용 유지, 드래그 중·축소 모션은 전환 없음 | 리뷰 “저장값이 없는 첫 실행에서 사용할 모드별 기본 폭을 확정”. 사용자 원문 “기본 우측 패널의 사이즈가 다름”을 첫 실행에도 유지 | PR #656 리뷰 + 사용자 피드백 | SUPERSEDED | D-003 대체 → D-037 — 열기·닫기 전환의 뜻을 사용자 결정으로 정함. 폭·기본값·200ms·드래그/축소 모션 규칙은 D-037이 그대로 잇는다 |
| D-012 | 프레임 소유자는 공통 부모 `ChatTile`이다 — `RightPanel` 자리(`ChatTile.tsx:188`)에 `RightPanelFrame`을 세션·하네스 key 없이 둔다. 하네스 registry는 화면 내용(타일 본문·머리·OpenCode 탐색 Context)만 제공하고 프레임 컴포넌트(`Panel`)·`resetBySession`을 갖지 않는다. Claude↔OpenCode 이동은 프레임 안 내용 층만 바꾼다 | 리뷰 “공통 부모가 프레임을 소유하고 하네스별 내용만 교체되는 위치를 지정” | PR #656 리뷰 | ACTIVE | D-002 보완 |
| D-013 | 화면 기억은 Work/Code별 ‘사용자 조작으로 맨 위 타일 층이 바뀐 마지막 타일 id’다(상세·산출물·작업 상세 층은 기억하지 않는다). 세션을 옮기면 새 스택 = [기억 타일] — 새 세션이 지원하지 않으면 [기본(`initialTile ?? taskTarget`)]이고 이 대체는 기억을 바꾸지 않는다. 예시는 §20-D | 답 “화면 종류 유지” + 리뷰 “A에서 B로 이동한 뒤 … 어떤 타일을 기억하는지, B의 상세에서 바꿀 때 어디까지 복원하는지 예시로 고정” | 질의 + PR #656 리뷰 | ACTIVE | D-006 대체 |
| D-014 | 산출물 열기: 클릭한 카드의 세션 key가 대상이다. 결과가 열 수 있음이고 그 요청이 최신이며 대상 세션이 여전히 활성일 때만 패널을 열고(닫혀 있으면 열기 전환) 산출물 층을 push한다. 미지원 형식은 탐색기 열기, 그 밖 실패는 기존 실패 안내이고 패널은 그대로다. 결과 전 세션이 바뀌면 열기를 취소하고 늦은 결과는 버린다 | 리뷰 “성공·실패, 파일을 여는 도중 세션이 바뀌거나 응답이 늦게 도착하는 경우의 패널 상태와 대상 세션을 명시” · 0242 D-014(결과 뒤 공간 할당) 유지 | PR #656 리뷰 | ACTIVE | D-004 보완 |
| D-015 | 그리드 제거 범위 = production 상태·컴포넌트·공유 props(`RightPanelHostProps.layout`)·하네스 registry 계약(`RightPanelModule.Panel`·`resetBySession`)·기본 폭 상수 + 테스트·`chatStore.testHarness`·UI 시나리오 mock(`scripts/fixtures/opencode-ui/scenarios.ts`). 완료 조건은 `app/src`·`app/scripts` 전체(테스트 포함) 음성 검색 0 | 리뷰 “4×4 제거 범위에는 기존 상태·컴포넌트 외에 공유 props, 어댑터, 테스트용 데이터와 mock도 포함” | PR #656 리뷰 | ACTIVE | D-005 보완 |
| D-016 | 패널 안 상세 선택(Claude 백그라운드 작업·호출, 구 모델 서브에이전트, OpenCode 서브에이전트)은 패널 스택의 한 층이다 — 들어온 순서대로 뒤로 간다. transcript 카드로 들어오면 뒤로 = 직전 화면(예: 계획), 목록에서 고른 상세면 뒤로 = 목록. 닫힌 패널에서 카드로 들어오면 [기억 타일 ∨ 기본 타일, 상세](D-014 산출물과 같은 예외). 타일 안 자체 뒤로 버튼은 없고 패널 머리의 뒤로 버튼 하나만 있다. 선택한 항목이 사라지면 상세 층을 닫는다 | “우측 패널에서 '계획'이 열린 상태에서 … 백그라운드 작업 카드를 눌렀을 때, 우측패널 헤더에서 뒤로 가기 버튼이 2개가 렌더링 되는 버그” · 질의 답 “들어온 순서대로” | 사용자 실측 2026-11-27 + 질의 | ACTIVE | D-004 보완 |
| D-017 | AC13의 렌더러 50ms 예산(일반·축소 두 모드 `long-task-observation`의 장기 작업 0건 — §10-A·§22-D 4)을 이 handoff의 완료 조건에서 뺀다. 휠 처리·컴포지터 렌더링 전환 뒤 새 handoff에서 다시 시도한다. 가시 전환의 소유자별 열거·순간 교체 제거(§10-A)와 나머지 128개 관측은 그대로이고, 장기 작업은 관측값으로 남긴다 | “331 332에서 만족하지 못하는 부분은 추후 휠처리및 컴포지터 렌더링으로 전환 후 다시 시도하겠다.” | 사용자 결정 (2026-11-29) | ACTIVE | AC13 → AC13′(§24) |
| D-018 | 모든 우측 패널 — 세션(`RightPanelFrame`)과 라우팅 페이지(플러그인·산출물·예약 작업)의 상세 패널 — 의 열기·닫기는 공통 열림 전환 하나(`useSidePaneOpenTransition`)를 쓴다. 라우팅 페이지는 공통 호스트(`SidePaneHost`)에 본문과 패널 내용만 넘기고, 호스트가 폭 0↔W 전환·닫는 동안 내용 유지·내용 교체 등장을 소유한다. 새 라우팅 페이지가 호스트를 쓰지 않으면 가드 테스트가 막는다 | “모든 우측패널은 트랜지션(스무스 렌더링) 되어야 함. 플러그인/아티팩트 등 라우팅 페이지의 우측패널도 모두 적용되어야 함. 공통 항목으로 지정하면 모든 파생 라우팅 페이지(+세션)에서 이런 수고를 할 필요가 없다.” | 사용자 (2026-11-30) | ACTIVE | D-010 보완 |
| D-019 | transcript의 접고 펴는 도구 카드·그룹(Claude Code 그룹 · Claude Work 활동·도구 행 · OpenCode 도구 카드·탐색 그룹)은 공통 펼침 영역(`Collapsible`) 하나가 높이·투명도 전환과 닫힌 뒤 본문 해제를 소유한다. Claude Code 도구 카드는 0326 EP-16 구현을 그대로 둔다(같은 규칙) | “트랜지션: 331/332 중 적절한 곳을 선택하여 handoff-plan/impl.” · 첫 턴 질문 “도구카드(그룹)에 대해 트랜지션(스무스 렌더링) 적용이 모두 되었는지?” | 사용자 (2026-11-30) | ACTIVE | D-010 보완 |
| D-020 | 위 두 요구는 0332에 둔다 — 앱 전체 가시 전환의 소유자는 D-010(0332)이고 0331은 transcript 스크롤(0331 AC12)만 가진다 | 원문 “331/332 중 적절한 곳을 선택” | 설계자 | ACTIVE | — |
| D-021 | 플러그인·MCP 탭 카드의 토글 스위치 좌·우에는 글자를 두지 않는다 — 카드 오른쪽 조작부는 [연결 상태 점][토글]뿐이다. 같은 항목이 두 하네스에 걸치면(사용자 MCP·내장 제공자) 하네스 구분은 글자 대신 하네스 로고. 내장 제공자 행의 상태 글, 다음 입력 적용·제한 사유·재시도 문구는 카드에서 빼고 상세 패널에만 둔다 | “플러그인, MCP 탭에서 각 카드 항목의 토글 스위치 좌/우측에 모든 텍스트를 제거할 것” | 사용자 (2026-11-30) | ACTIVE | 0333 `ExtensionChoice` 카드 표시 대체 |
| D-022 | 네이티브 플러그인 아이콘은 카드·상세 모두 Material `electrical_services`(`Icon` `electricalServices`)다 — Orcinus orca 기본 플러그인 아이콘(`DEFAULT_PROVIDER_CATALOG_ICON`)과 같다 | “모든 (네이티브) 플러그인 아이콘은 구글 메테리얼 'electrical services' 을 사용한다. Orcinus orca 기본 플러그인의 아이콘을 참고하라.” | 사용자 (2026-11-30) | ACTIVE | `doc` 아이콘 대체 |
| D-023 | 플러그인 라우팅의 모든 상세 패널(스킬·사용자 MCP·내장 제공자·네이티브 MCP·네이티브 플러그인)의 상단은 공통 템플릿 `PluginDetailHeader` 하나를 쓴다. 제목 줄은 아이콘 + 제목뿐이다. 오른쪽에는 선택적으로 [스위치 또는 일반 버튼] · [케밥]. 제목 아래 선택적 보조 줄 = 연결 상태 · 날짜 · 기타 설명. 기준은 스킬 탭 상세(제목 + 오른쪽 토글·케밥)에 제목 왼쪽 아이콘을 더한 형태다. 본문(내용)은 바꾸지 않는다 | “플러그인 페이지의 모든 우측 패널은 상단 영역은(컨텐츠×) 스킬 탭의 우측 패널을 레퍼런스로 하라. 단 스킬 탭의 우측 패널에서 타이틀 좌측에 아이콘를 배치할 것이 완성형이다. 이것을 텝플릿화하여 모두 이것을 사용하도록. …” | 사용자 (2026-11-30) | ACTIVE | — |
| D-024 | 연결 상태 점 색: 초록 = `connected`·`enabled` · 노랑 = `pending`·`needs-auth` · 빨강 = `failed`(어느 세션 관측이든) · 회색 = `disabled`·`configured`·`installed`. 우선순위 빨강 > 노랑 > 초록 > 회색. 카드(D-021)와 상세 보조 줄(D-023)이 같은 규칙(`connectionTone`)을 쓴다 | “각 카드항목 및 우측 패널 본문 보조타이틀에서 빨간색 노란색 초록색으로 연결 상태를 표시해야함. 이전에 구현됐었는데, 우측 패널 핸드오프에서 제거됨.” 회색·`needs-auth`=노랑은 설계자 기본값. 실측상 제거 커밋은 0333 `f4045e3b` | 사용자 + 설계자 | ACTIVE | 0337 D-004에서 이관 |
| D-025 | 구조는 탑다운이다 — 공통(`shared/ui`): 우측 패널 호스트·슬롯·열림 전환(D-018)과 펼침 영역(D-019). 플러그인 라우팅 전용(`features/skills`): 상세 헤더 템플릿(D-023)·연결 상태 점(D-024). transcript는 플러그인 템플릿을 쓰지 않는다 | “해당 템플릿은 플러그인 라우팅 내에서만 유효한 것이다. Transcript에서 사용되는 것과 구분할 것. 구조화를 탑다운으로 해야한다. E.g., 기본 레이아웃 및 스무스 렌더링을 탑으로, 하위 라우팅 페이지에서는 각 페이지 성격에 맞게 공통화 등” | 사용자 (2026-11-30) | ACTIVE | — |
| D-026 | 0284의 하네스 단위 토글 잠금(D-007~D-011)을 폐기한다 — 토글 하나를 누르면 그 토글만 진행 중(비활성)으로 보이고, 같은 하네스의 다른 토글은 그대로 조작할 수 있다. 쓰기 중 목록 새로고침을 미루는 내부 순서는 데이터 정합성을 위해 유지한다(화면 표시 없음) | “해당 구현과 관련된 것들은 이미 폐기되었다. Mcp 개별 관리, rw 동기화를 위한 장치였는게 앞의 요구사항이 폐기되었으니 후속의 요구사항들도 당연히 폐기되어야 하는것” | 사용자 (2026-11-30) | ACTIVE | 0284 D-007·D-008·D-009·D-010·D-011 · §25-I 판정(잠금 유지) 대체 |
| D-027 | 플러그인 라우팅 카드(MCP·내장·네이티브 플러그인 행)의 토글 왼쪽 연결 상태 점을 없앤다 — 카드 조작부는 [하네스 로고(같은 항목이 두 하네스일 때)][토글]뿐이다. 상세 보조 줄의 점은 그대로 | “플러그인 페이지에서 각 카드항목의 토글 스위치 좌측 배치된 연결상태 공 표시를 제거할 것” | 사용자 2026-11-30 | ACTIVE | D-021·D-024의 카드 점 부분 |
| D-028 | 플러그인·MCP 항목 상세(네이티브 플러그인·네이티브 MCP·사용자 MCP·내장)의 보조 줄에 하네스 이름(claude·opencode) 글을 두지 않는다. 본문 하단의 [하네스 · 점 · 상태 · 토글] 줄도 없앤다(보조 줄과 중복) — 본문에는 다음 입력 적용·제한 사유·재시도·세션 관측만 남는다 | “우측 패널에서 claude, opencode 메타 설명 제거” · “‘claude <공> 실행 미확인’ … 서브타이틀(메타) 및 본문 하단에 두 번 … 본문 하단것은 제거하라” | 사용자 2026-11-30 | ACTIVE | D-023 상세 보조 줄의 하네스 글 |
| D-029 | 토글할 수 있는 상세는 머리 오른쪽에 [토글][케밥] 순으로 둔다(스킬 상세와 같은 배치). 같은 항목이 두 하네스면 토글마다 하네스 로고를 붙인다(카드와 같은 형태). 네이티브 상세의 ‘설정 위치 열기’ 버튼은 케밥 메뉴 항목 ‘폴더에서 보기’(스킬 탭 `skills.detail.showInFolder` · 폴더 아이콘)로 옮기고, 열 수 없는 항목(`canOpen=false`)이면 그 항목은 비활성이다. 사용자 MCP 케밥은 기존(편집·제거). 내장은 메뉴 항목이 없어 케밥 없이 [토글][인증 조작] | “토글 스위치는 케밥 버튼 추가하고, 케밥 버튼의 좌측에 배치. 토글 스위치는 토글 가능한 모든 플러그인 라우팅 페이지 하위 항목들이다” · “설정위치파일열기 버튼은 케밥 버튼 하위로 이동하라. 메뉴 이름은 스킬탭에서 참조할 것” | 사용자 2026-11-30 + 설계(내장 케밥 생략 — 메뉴 항목 0) | ACTIVE | — |
| D-030 | 카드를 눌러 우측 패널이 열리면 그 카드가 선택 표시(`aria-pressed=true` · 선택 배경 `bg-fill-uncontained-active`)를 갖는다 — 스킬·MCP·내장·네이티브 행 모두. 지금은 네이티브 행(Claude·OpenCode 플러그인·MCP)에 선택 표시가 없다 | “카드 항목은 클릭시 우측 패널이 전개될때, 클릭된 표시가 나야 함. 현재 스킬 탭만 준수하고 있음” | 사용자 2026-11-30 | ACTIVE | — |
| D-031 | 플러그인 라우팅 상세 머리는 2행 3열이다 — 1열 아이콘·3열 [토글][케밥]은 두 행을 합친 칸에서 세로 가운데 · 2열 1행 제목 · 2열 2행 보조 줄(설명·메타·연결 상태) | “아이콘 배치 우측에 타이틀 … 아이콘은 타이틀, 서브타이틀 2개 라인을 합친 형태의 공간으로 할당하고 가운데 정렬. 우측에 정렬된 토글 스위치 및 케밥버튼도 … 2행 3열인데 1열과 3열은 1행으로 병합된 형태” | 사용자 2026-12-01 | ACTIVE | D-023 제목 줄(아이콘+제목) |
| D-032 | 상세 보조 줄의 연결 상태 점·글은 토글과 같은 상태를 말한다 — 토글이 꺼지면 회색 점 + ‘비활성화’, 켜지면 연결 실패·인증 필요·연결 중이면 그 색·글, 그 밖이면 초록 점 + 연결 상태 글(연결됨·활성화 — 실행 미확인·설치됨은 ‘활성화’) | “토글스위치에 따라 공이 활성화 비활성화로 표시되어야 하는데 … 동기화 되지 않는다” | 사용자 2026-12-01 | ACTIVE | D-024의 상세 점 색(상태 원천) |
| D-033 | 상세 본문에 ‘다음 입력에 적용 (N개 세션)’과 세션별 관측 줄(`<세션 ID> 비활성화` 등)을 두지 않는다 — 본문에는 제한 사유·재시도만 남는다 | “‘다음 입력에 적용 (1개 세션)’ 및 아래에 ‘<세션 아이디> 비활성화’ … 필요없다. 모두 제거하라” | 사용자 2026-12-01 | ACTIVE | D-028 본문 남는 항목 |
| D-034 | Orcinus orca가 관리하는 MCP(사용자 MCP·내장 서비스)는 하네스별 토글 대신 토글 1개로 전역 관리한다 — 켜짐 = 모든 하네스 항목이 켜짐, 누르면 반대 값을 각 하네스 항목에 쓴다(이미 그 값인 항목·바꿀 수 없는 항목은 건너뜀). 카드와 상세 머리 모두 로고 없는 토글 1개 | “mcp 탭의 카드항목에 클로드, 오픈코드 각각 토글 위치를 할당하고 있는데 구분 없애라 1개로 전역 관리다” | 사용자 2026-12-01 + 설계(내장 서비스도 같은 관리 경로라 함께) | ACTIVE | D-021·D-029의 “두 하네스면 로고로 구분” |
| D-035 | 노란 점 = 켜져 있지만 인증이 안 된 상태(‘인증 필요’). ① 사용자 MCP — 켜짐 + 인증 변수 이름(`authEnvKey`)은 있는데 저장된 값이 없음(`hasAuth=false`) ② 네이티브·관리 MCP — 켜짐 + 하네스가 `needs-auth`를 알림(세션 관측 포함, 기존 D-032) ③ 내장 서비스 — 인증이 필요한데(로그인 프리 아님) 인증 이력이 없음(`none`). 로그인 프리 서비스는 연결 상태를 따르고, 호스트 연결 정보가 없으면 초록 ‘연결됨’(글과 맞춤) | “Mcp의 경우 활성화 하더라도 인증이 안되면 공을 노란색으로 … 노란색 상태에 대해 다른 카드항목들도 적용” | 사용자 2026-12-01 + 설계(③ 내장의 기준 · 로그인 프리 글·색 일치) | ACTIVE | D-024 내장 `none` 회색 · D-032 켜짐 분기 |
| D-036 | 패널을 닫으면 초점은 ① 뿌리 층(스택 맨 아래)의 진입 원점 ② 그것이 없거나 끊겼거나 `inert`·`hidden` 안이면 맨 위 층의 원점 ③ 둘 다 쓸 수 없으면 옮기지 않는다. 닫기 버튼(`close`)과 토글 닫기(제목 메뉴)가 같은 순서를 쓴다. transcript로 초점을 옮기는 장치는 두지 않는다 | 닫기는 패널 전체를 치우므로 패널을 연 컨트롤로 돌아간다(대화 상자를 닫으면 연 컨트롤로 돌아가는 관례). 맨 위 층 원점은 뿌리를 자동으로 세운 경우(세션 교체·닫힌 패널에서 산출물·상세 열기)의 대체다. §5 “또는 transcript”는 V1 설계자 기본값이었고 구현된 적 없다(§29-B) | 설계자 (verify 1·2 D-2 채택, §29) | ACTIVE | §5 keyboard 줄의 “닫기 뒤 초점은 진입 원점 또는 transcript” |
| D-037 | 폭은 Work/Code별 전역 값이고 첫 실행 기본은 **Work 360px · Code 520px**(범위 `sidePaneBounds`)이다. 종류가 다른 세션으로 옮기면 200ms 폭 전환, 드래그 중·축소 모션은 전환 없음(D-011 그대로). **열기·닫기 전환은 상자(레이아웃)의 폭·불투명도 움직임이다.** 내용의 마운트·해제·렌더 순서는 별도이고 움직임을 늦추지 않는다. 닫기는 누르는 즉시 W→0·1→0이 시작되고, 마지막 층은 전환 끝까지 DOM에 남은 뒤 해제된다 — 해제 비용을 움직임 밖에 두는 순서다. 닫는 동안 그 층이 보이는지는 계약 밖이다 | “트랜지션 효과로 나타났다가 사라지는 건 레이아웃의 움직임을 가리키는 말이다. 내용의 초기화/종료/렌더링과는 다룬 수순이라거 생각된다. 내용이 반드시 완벽하게 보여야 한다면 움직임 발생이 늦을 수 있기때문이다.” · 선택 “닫을때: c” | 사용자 결정 (2026-12-03) | SUPERSEDED | D-011 대체 · verify 5 D-13(닫는 중 층의 보임) → 경계(§30-C) · → D-039(ΔV12) — 폭은 하나로 바뀌고, 열기·닫기 = 상자 움직임 문장은 D-039가 그대로 잇는다 |
| D-038 | 열기의 상자 움직임은 내용 준비를 기다리지 않는다. 닫힌 패널이 열리면 내용 층은 폭이 움직이기 시작한 커밋(`displayed`가 처음 참)에서 애니메이션 프레임 두 번 뒤에 마운트되고, 그동안 내용 영역 정중앙에 공통 로딩 스피너 `ArcSpinner`가 있다. 내용이 스피너를 대신할 때 `motion-safe:animate-surface-in`으로 등장한다. 닫는 중 다시 열어 내용이 남아 있으면 스피너 없이 이어가고, 처음부터 열린 채 마운트되면(앱 시작 복원·페이지 진입 선택) 내용을 바로 보인다. 축소 모션도 같은 순서다(폭은 즉시 W). 세션 프레임과 라우팅 페이지 패널 모두 적용한다(D-018 공통 계층). ‘로딩’은 열기 때 내용 층 마운트만이다 — 타일 안 데이터 불러오기 표시는 바꾸지 않는다. 첫 움직임까지의 시간은 기록만 한다 | “열때: c, 내용을 로딩하는 동안에는 컨텐츠 영역 정중앙에 스피너를 표시한다. 스피너는 orcinus orca가 사용하는 스피너 디자인을 준수한다.” · 스피너 = `ArcSpinner`(카탈로그의 공통 회색 원호), 적용 범위·‘로딩’ 범위·지연 기록은 설계자 기본값(§30-A) | 사용자 결정 (2026-12-03) + 설계 | SUPERSEDED | D-018 보완 · 직전 대화의 “첫 움직임까지의 지연을 계약에 넣을지” 질의를 기록만으로 닫음 · → D-040(ΔV12) — “처음부터 열린 채 마운트되면(앱 시작 복원·…)” 예외의 잘못된 전제를 정정(verify 6 D-15 · round 61) |
| D-039 | 폭은 세션 종류(Work/Code)와 무관한 전역 값 하나다. 저장값이 없는 첫 실행의 기본은 **360px**(범위 `sidePaneBounds` — 최소 320 · 최대 min(960, host−240), 좁은 창은 자른다). 종류가 다른 세션으로 옮겨도 폭은 그대로이고 폭 전환이 없다. 드래그·키보드로 바꾼 폭은 모든 세션에 적용된다. 드래그 중·축소 모션은 전환 없음. 열기·닫기 전환은 상자(레이아웃)의 폭·불투명도 움직임이다. 내용의 마운트·해제·렌더 순서는 별도이고 움직임을 늦추지 않는다. 닫기는 누르는 즉시 W→0·1→0이 시작되고, 마지막 층은 전환 끝까지 DOM에 남은 뒤 해제된다. 닫는 동안 그 층이 보이는지는 계약 밖이다 | 폭: “6. 단 종류가 다른 세션에서는 우측 패널 폭 똑같이 유지. 사용자 경험에서는 똑같은 패널이지만 내용만 다른것으로 인식하도록” · “6-1 360”. 열기·닫기 문장: D-037 원문 그대로. 저장 키 이름 `rightPanelWidth`는 설계자 기본값(§31-A) | 사용자 결정 (2026-12-03) | ACTIVE | D-037 대체 · §2 출발 요구의 폭 부분 대체 · D-001 저장 키의 폭 부분 |
| D-040 | 열기의 상자 움직임은 내용 준비를 기다리지 않는다. 닫힌 패널이 열리면 내용 층은 폭이 움직이기 시작한 커밋(`displayed`가 처음 참)에서 애니메이션 프레임 두 번 뒤에 마운트되고, 그동안 내용 영역 정중앙에 공통 로딩 스피너 `ArcSpinner`가 있다. 내용이 스피너를 대신할 때 `motion-safe:animate-surface-in`으로 등장한다. **앱 재시작은 일반 열기다** — 열린 채 저장된 패널도 닫힘에서 열려 폭 움직임과 스피너를 보인다. **이미 열린 채 다시 그려질 때**(채팅 화면 재진입 · 페이지 진입 때 남은 산출물 선택)는 열기가 아니다 — 스피너 없이 내용을 바로 보인다. 닫는 중 다시 열어 내용이 남아 있으면 스피너 없이 이어간다. 축소 모션도 같은 순서다(폭은 즉시 W). 세션 프레임과 라우팅 페이지 패널 모두 적용한다(D-018 공통 계층). ‘로딩’은 열기 때 내용 층 마운트만이다 — 타일 안 데이터 불러오기 표시는 바꾸지 않는다. 첫 움직임까지의 시간은 기록만 한다 | D-038 원문 “열때: c, 내용을 로딩하는 동안에는 컨텐츠 영역 정중앙에 스피너를 표시한다. 스피너는 orcinus orca가 사용하는 스피너 디자인을 준수한다.” · “재시작이라면 다시 그려야 하는게 맞고” · “전부 a” — 재시작 = 일반 열기 · 다시 그려질 때 무스피너 · 축소 모션 순서 · 닫는 중 재열기 · 등장 전환 · §30-A 설계자 기본값 네 칸(스피너 종류 · 적용 범위 · ‘로딩’ 범위 · 지연 기록)을 사용자가 확인. 다시 그려질 때의 폭(처음부터 W)은 설계자 기본값(§31-A) | 사용자 결정 (2026-12-03) | ACTIVE | D-038 대체 — verify 6 D-15 PLAN_GAP을 닫는다 |
| D-041 | 세션을 옮기거나 채팅 화면에 다시 들어오면 패널 내용 DOM은 다시 그린다 — 화면 DOM을 세션별로 숨겨 보관하지 않는다. 데이터는 세션별 store에 남아 다시 불러오지 않는다(지금 코드) | “캐시된 데이터는 유지하도 돔 재구성으로 하도록하자” | 사용자 결정 (2026-12-03) | ACTIVE | DOM 보관 안을 기각 |
| D-042 | 층 push/pop의 슬라이드(D-009 깊이 전환)는 D-039의 “상자 움직임 · 내용 수명 별도” 원칙의 대상이 아니다 — 새 층은 지금처럼 슬라이드와 함께 마운트되고 스피너가 없다 | “7은 a” | 사용자 결정 (2026-12-03) | ACTIVE | — |

### 갱신 메모

- 이번 턴에서 새로 추가된 결정: D-001~D-008.
- 변경된 결정(앞선 handoff): 타일 그리드(0205~0215) · OpenCode 상세 덮기 규칙 · 세션별 패널 상태 — 대체 근거는 각 행.
- **`ACTIVE 결정 ↔ AC` 대조**: 충돌 0 — D-001↔AC1 · D-002↔AC2 · D-003↔AC4·AC5 · D-004↔AC6·AC8 · D-005↔AC7 · D-006↔AC3 · D-007↔AC9 · D-008↔AC10. ΔV1은 D-009↔AC11·AC12, D-010↔AC13 및 0331 AC12다.
- ΔV2 추가 결정: D-011~D-015 · 대체: D-003 → D-011, D-006 → D-013.
- ΔV3: 새 결정 없음 — D-011(기본 폭)·D-014(산출물 A2)를 검증·규칙 칸에 맞춘 정정. **`ACTIVE 결정 ↔ AC` 대조**: 충돌 0 — D-011↔VP-01′ · D-014↔EP-4″ ⑨·VP-20′.
- **ΔV2 `ACTIVE 결정 ↔ AC` 대조**: 충돌 0 — D-011↔AC4′·AC5 · D-012↔AC2′ · D-013↔AC3′ · D-014↔AC14 · D-015↔AC7′ · D-004↔AC6·AC8. D-003·D-006은 SUPERSEDED라 대조 대상 아님.
- ΔV4 추가 결정: D-016. **ΔV4 `ACTIVE 결정 ↔ AC` 대조**: 충돌 0 — D-016↔AC15 · D-004↔AC6(뒤로 버튼은 깊이 > 1에서만 — 회귀) · D-014↔AC15 닫힌 패널 분기(같은 예외 규칙). AC 분모 14 → 15.
- ΔV5 추가 결정: D-017(사용자 결정 변경 — 50ms 예산 이연). **ΔV5 `ACTIVE 결정 ↔ AC` 대조**: 충돌 0 — D-017↔AC13′ · D-009·D-010↔AC13′(동시 재배치·가시 전환 규칙 유지 — 판정에서 빠지는 것은 장기 작업 수뿐). AC 분모 15 그대로.
- ΔV12 추가 결정: D-039~D-042(사용자 결정 2026-12-03, §31) · 대체: D-037 → D-039 · D-038 → D-040 · D-001 저장 키의 폭 부분 → D-039. **ΔV12 `ACTIVE 결정 ↔ AC` 대조**: 충돌 0 — D-039↔AC4″(폭 하나 · 종류 이동에 폭 그대로)·AC5(열기·닫기 = 상자 움직임 · 닫는 중 DOM 유지) · D-040↔AC35·AC35′(재시작 = 일반 열기 · 다시 그려질 때 무스피너) · D-041↔AC35′ ⓡ3(프레임 노드 새로) · D-042↔(경계 ③ — AC 없음) · D-001↔AC1(키만 D-039). 옛 AC4′ (i)~(iii)은 D-039와 반대라 SUPERSEDED다.
- ΔV11 추가 결정: D-037·D-038(사용자 결정 2026-12-03, §30) · 대체: D-011 → D-037. **ΔV11 `ACTIVE 결정 ↔ AC` 대조**: 충돌 0 — D-037↔AC5(닫는 중 DOM 유지 = 해제 순서, 문장 그대로)·AC4′(폭·200ms·드래그/축소 규칙 그대로) · D-038↔AC35 · D-018↔AC35·AC16(AC16 열기 문장은 폭만 말한다) · D-036↔AC34(닫기 초점 순서 그대로 — 열기 초점만 내용 마운트 뒤) · D-010↔AC35(스피너 → 내용 교체도 전환) · D-002↔§30-E 경계 ③(열린 채 세션 이동은 열기가 아니라 스피너 없음). AC 분모 34 → 35.
- ΔV10 추가 결정: D-036(설계자 — verify 1·2 D-2 채택, §29). **ΔV10 `ACTIVE 결정 ↔ AC` 대조**: 충돌 0 — D-036↔AC34 · D-013↔AC3″(E10 대체는 기억 불변 · E9·E11 기억 유지) · D-004↔AC34(닫기 = 스택 비움 그대로 — 바뀌는 것은 초점뿐) · D-012↔AC3″(같은 키 하네스 변경에도 프레임 유지, 내용 층만 교체). AC 분모 33 → 34.
- ΔV9 추가 결정: D-035(사용자 요구 2026-12-01, §28). **ΔV9 `ACTIVE 결정 ↔ AC` 대조**: 충돌 0 — D-035↔AC33.
- ΔV8 추가 결정: D-031~D-034(사용자 정정 2026-12-01, §27) · 대체: D-023 제목 줄 → D-031 · D-024 상세 점의 원천 → D-032 · D-028 본문 항목 → D-033 · D-021·D-029 하네스별 토글 → D-034. **ΔV8 `ACTIVE 결정 ↔ AC` 대조**: 충돌 0 — D-031↔AC29 · D-032↔AC30 · D-033↔AC31 · D-034↔AC32.
- ΔV7 추가 결정: D-027~D-030(사용자 요구 변경, §26) · 대체: D-021·D-024의 카드 점 → D-027 · D-023의 상세 보조 줄 하네스 글 → D-028. **ΔV7 `ACTIVE 결정 ↔ AC` 대조**: 충돌 0 — D-027↔AC25 · D-028↔AC26 · D-029↔AC26·AC27 · D-030↔AC28 · D-024(상세 점)↔AC23 유지.
- ΔV6 추가 결정: D-018~D-025(사용자 요구 보완, §25 · §25-I). **ΔV6 `ACTIVE 결정 ↔ AC` 대조**: 충돌 0 — D-018↔AC16·AC17·AC18 · D-019↔AC19 · D-020↔(배치 — AC 없음) · D-021↔AC20 · D-022↔AC21 · D-023↔AC22 · D-024↔AC23 · D-025↔AC22(템플릿 위치)·AC18 · D-011↔AC17(세션 폭·200ms 유지) · D-002↔AC17(세션 이동 시 재열림 없음 유지) · 0284 D-007·D-010↔(토글 잠금 표시 유지 — §25-I 판정). AC 분모 15 → 24(D-026↔AC24 포함).

## 4. 요구 비판적 검토

| 질문 | 판단 | 근거 |
|---|---|---|
| 재열림 효과의 원인 | 원인 3개 — 열이 세션별 무작위 id로 key되어 세션마다 remount(`animate-tile-in` 재생) · OpenCode 패널은 세션 key로 통째 remount · 열 상태 자체가 세션 상태 | `rightPanelLayout.ts:70`(`crypto.randomUUID`) · `TilePanel.tsx:186` `key={column.id}` · `RightPanel.tsx:29` · `RightPanelColumn.tsx:82` |
| Work/Code 폭이 왜 다른가 | 열 폭 기본은 둘 다 360px — Code는 여러 열(열마다 360+8px)이 동시에 열려 넓어지고 Work는 `task` 한 열이다. OpenCode 상세는 부모 열 폭 +8px | `chatReducer.ts:609` · `TilePanel.tsx:206` · `opencode/rightpanel/Panel.tsx:25,55` |
| 이미 스택이 있는가 | 일부 — 산출물 뷰어 → 상세 → 타일 층이 이미 덮기 순서다(`rendering.md`). 타일끼리는 그리드 | `TilePanel.tsx:213-258` |
| 전역 저장소 선례 | 좌측 nav = `Tweaks.sidebarCollapsed`·`sidebarWidth` → `settingsApi.set` → `SettingsSchema` | `TweakProvider.tsx:61-74` · `protocol.ts:810-816,877-878` |
| 더 작은 해법 | 세션별 상태를 지우지 않고 키만 고정하면 재열림은 사라지지만 D-001(전역)·D-005(코드 제거)를 못 지킨다 | — |
| 기존 결정 충돌 | 그리드·상세 덮기 규칙을 사용자 결정으로 대체(§16) | `rendering.md` 우측 패널 절 |

- 사용자에게 올릴 결정: 없음(이번 턴 질의로 닫음 — D-004·D-006).
- 코드 조사로 닫은 사실: §8.

## 5. 동작 / 사용자 흐름

```text
[닫힘] ─메뉴·카드·토글→ [열림: 루트 화면] ─다른 타일·상세·산출물→ [push]
   ↑                          │ 뒤로/Escape → [pop]
   └──── 닫기(헤더) ──────────┘
세션 이동(열림): 프레임 유지 · 폭 전환(종류가 다르면) → ΔV12: 폭 그대로(D-039) · 스택 = [새 종류의 기억 화면]
```

### 상태와 전이

| 시작 상태/이벤트 | 시스템 동작 | 사용자에게 보이는 결과 |
|---|---|---|
| 닫힘 + 사용자 진입(타일 X) | open=true · 스택 [X] · 폭 0→W 전환 | 패널이 나타나는 동안 transcript 가용 폭이 함께 줄어든다 → **ΔV11 D-038**: 폭이 움직이는 동안 내용 자리 가운데 스피너, 두 프레임 뒤 내용 등장(§30) |
| 열림 + 다른 타일 Y 진입 | 스택 push Y | Y 화면으로 전진 전환 · 헤더에 뒤로 |
| 열림 + 스택에 있는 타일 진입 | 그 층까지 pop | 직전 방향의 역방향 전환으로 목적 화면에 복귀 |
| 열림 + 맨 위 화면을 메뉴·토글에서 다시 선택 | 닫기 | 폭 W→0 전환 후 사라짐 |
| 뒤로·Escape(깊이 > 1) | pop | 직전 화면(초점은 진입 원점 복귀) |
| 닫기 | open=false · 스택 비움 | 패널이 사라지는 동안 transcript가 함께 넓어진다 → **ΔV11 D-037**: 움직임은 누르는 즉시 시작, 마지막 층은 끝까지 DOM에 남고 그 보임은 계약 밖 |
| 세션 이동(열림, 같은 종류) | 스택 = [기억 화면 또는 기본] · 프레임 유지 | 프레임은 제자리. 새 세션 내용만 부드럽게 등장 |
| 세션 이동(열림, 다른 종류) | 위 + 폭 W1→W2 전환 → **ΔV12 D-039**: 폭 그대로 | 폭이 부드럽게 바뀜 → ΔV12: 폭은 같고 내용만 바뀐다 |
| 세션 이동(닫힘) | 변화 없음 | 닫힌 채 |
| 폭 드래그 | 그 종류의 전역 폭 저장 · 전환 없음 → ΔV12: 전역 폭 하나를 저장(모든 세션) | 손을 따라 폭 변경 |
| 앱 재시작 | 설정에서 open·폭 복원 · 스택 = 기본 화면 | 직전 열림 상태 → ΔV11: 처음부터 열린 채 마운트되므로 스피너 없이 내용 → **ΔV12 D-040**(위 문장 대체): 설정이 비동기로 오므로 닫힘에서 일반 열기 — 폭 0→W · 스피너 뒤 내용 |
| 채팅 화면 재진입 · 산출물 선택이 남은 페이지 진입(열림) | 프레임·슬롯을 열린 채 새로 마운트(ΔV12) | **D-040**: 스피너 없이 내용 · 폭은 처음부터 W · DOM은 새로(D-041) |
| 턴 시작·세션 열기 기본 타일 | 열림 불변 | 변화 없음 |
| 계획 검토 요청(활성·열림) | push `plan` | 계획 화면 |

### 파생 UX / 엣지케이스

- empty: 열린 패널의 루트 타일에 내용이 없으면 그 타일의 기존 빈 상태를 보인다.
- cancel / close: 닫는 전환 중 다시 열면 현재 폭에서 열림 방향으로 이어간다. → ΔV11: 내용이 남아 있으면 스피너 없이 이어가고, 내용이 아직 없던 열기를 닫았다 다시 열면 기다림을 처음부터 다시 한다(§30).
- concurrency / multi-session: 비활성 세션의 이벤트는 프레임·스택을 바꾸지 않는다.
- keyboard / a11y: 뒤로 버튼 접근성 이름 ‘뒤로’ · Escape는 깊이 > 1에서 pop · 닫기 뒤 초점은 진입 원점 또는 transcript → **ΔV10 D-036**: 뿌리 층 원점 → 맨 위 층 원점 → 둘 다 쓸 수 없으면 옮기지 않음(§29).
- theme / motion: `motion-reduce`에서 전환 0. → ΔV11: 축소 모션도 열기 순서는 같다 — 폭 즉시 W · 스피너 · 두 프레임 뒤 내용(§30).
- 좁은 창: 폭은 `sidePaneBounds(host)`로 자른다(최소 320 · 최대 min(960, host−240)).

## 6. 범위 / 비범위

- **범위**: §2 명시 요구 5건 · 패널 진입점 전수 이주 · 관련 문서(`rendering.md`·`state.md`·`design-components.md`).
- **비범위**: 산출물 카탈로그 화면의 뷰어(`useArtifactCatalogViewer` — transcript 우측 패널이 아님) · 좌측 nav 자체 · 패널 내용 컴포넌트의 기능·데이터 변경. 이 범위 구분은 프레임 개편에 적용한다. AC13의 앱 전체 모션 점검에는 좌측 nav·카탈로그·패널 내부도 포함한다.

| 미룬 항목 | 나중에 하면 더 비싼가 | 처리 |
|---|---|---|
| 루트 화면 종류의 재시작 뒤 유지 | 아니오 | 실행 동안만(D-006) |
| 설정 키 이름 | **예 — 저장 형식** | `rightPanelOpen`·`rightPanelWidths` 확정(§10 EP-1) → ΔV12: `rightPanelWidth` 하나(설계자 기본값 · main 이력 0 — §31-A) |

## 7. Requirements / Acceptance — `R ↔ AT`

| R | AT / AC | 동작 기준 | 검증 수단 — 무엇을 단언하는가 | 프로덕션 도달 경로 |
|---|---|---|---|---|
| R-01 | AT-01 / AC1 | 세션 A에서 열고 B로 옮기면 열린 채, B에서 닫고 A로 가면 닫힌 채다. 설정 저장 → 재시작 뒤 같은 열림·폭 | 세션 전환 전후 열림 · `settingsApi.set` 호출 값 · 설정 스키마 기본·범위 | 진입 → 전역 store → `settingsApi` → `SettingsSchema` → 다음 부팅 load |
| R-02 | AT-02 / AC2 → **AC2′(ΔV2 §20-B)** | 열린 채 같은 종류·다른 종류 세션으로 옮겨도 프레임 루트 DOM 노드가 같고, 프레임 자체의 재열림 0회(자식 내용의 전환은 허용) | DOM 노드 동일성 · 프레임 자신의 이벤트와 실제 폭·불투명도 | `ChatTile` → `RightPanelFrame` |
| R-03 | AT-03 / AC3 → **AC3′(ΔV2 §20-B)** | Code에서 변경사항을 보다 다른 Code 세션으로 가면 변경사항, Work 세션으로 가면 Work 기억 화면(없으면 `task`), OpenCode에서 Claude 전용 화면이면 기본 화면. 상세·산출물·작업 상세 층은 닫힌다 | 세션 전환 뒤 스택 | 전역 store `switchSession` |
| R-04 → **R-04′(ΔV12 §31-D)** | AT-04 / AC4 → AC4′(ΔV2 §20-B) → **AC4″(ΔV12 §31-C)** | Work 폭 360·Code 폭 520인 상태에서 종류가 다른 세션으로 옮기면 200ms 동안 폭이 전환된다 — 중간 프레임 폭이 두 값 사이. 같은 폭이면 전환 0. 드래그 중 전환 0. reduced motion 즉시 | Electron 실기 프레임별 계산 폭 | 실제 Chromium |
| R-05 | AT-05 / AC5 | 열기: 폭 0→W 전환(중간 프레임 존재), 닫기: W→0 전환 동안 내용 DOM 유지 후 제거. reduced motion 즉시 | Electron 실기 프레임별 폭·내용 존재 | 실제 Chromium |
| R-06 | AT-06 / AC6 | 안정 상태에 보이는 타일 1개 이하. 깊이 전환 중 입력·접근성 대상은 도착 층 하나(나가는 층은 퇴장 동안만 보일 수 있다). push·pop·이미 있는 타일 pop·맨 위 재선택 닫기·닫기(스택 비움)·Escape pop · 뒤로 버튼은 깊이 > 1에서만 · 산출물 열기는 닫힌 패널을 열고 맨 위에 뷰어 | 스택 상태 · 안정 상태의 가시 화면 수·전환 중 조작 대상 수·헤더 버튼 | 진입점 → 전역 store → `RightPanelFrame` |
| R-07 | AT-07 / AC7 → **AC7′(ΔV2 §20-B)** | 그리드 코드 0 — 열/행 상태·핸들·슬라이드·가로 스크롤·`columnMode` 식별자가 production에 없다. 열/행 분할 핸들 DOM 0 | 음성 검색 0 + AC6 양성 | 저장소 소스 |
| R-08 | AT-08 / AC8 | 진입점 전수(타이틀 메뉴·Git 행 diff 토글·작업 상태·셸 백그라운드·서브에이전트 카드 4·OpenCode 요약 2·작업 목록 선택·산출물 카드·타일 닫기·OpenCode 상세 닫기)가 스택 규칙으로 동작 | 진입점마다 스택·열림 | 각 컴포넌트 → store |
| R-09 | AT-09 / AC9 | 턴 시작·세션 열기는 열림을 바꾸지 않는다. 계획 검토 요청은 활성·열림일 때만 `plan` push, 닫힘·비활성이면 변화 0 | 이벤트 전후 열림·스택 | `chatReducer` 이벤트 → store |
| R-R1 | AT-R1 / AC10 | 확대·복원·확대 중 닫기·초점 복귀·산출물 뷰어 복사/저장은 회귀 없다 | 기존 테스트 green(스택 맨 위 화면에 대해) | `ResizableSidePane` · `ArtifactViewer` |
| R-11 | AT-11 / AC11 | 열기·닫기·모드 폭 변경·도중 반전에서 패널과 transcript의 공통 경계가 매 프레임 함께 움직인다. 빈 띠·겹침·한 프레임 늦은 재배치 0회 | Electron `pairedWidth`. 같은 프레임에 두 DOMRect를 측정(§10-A) | ChatTile → 공통 프레임·transcript |
| R-12 | AT-12 / AC12 | 타일·상세·아티팩트의 push와 pop/pop-to가 서로 반대 방향으로 부드럽게 진행된다. 프레임은 유지되고 도착 화면만 조작할 수 있다 | Electron `depthMotion`. 중간 위치, 포커스·Escape, 빠른 뒤로, 세션 교체, 축소 모션 | 사용자 진입점 → 패널 스택 → 콘텐츠 층 |
| R-13 | AT-13 / AC13 → **AC13′(ΔV5 §24 — 50ms 예산 이연)** | 앱 전체의 가시 상태 전환을 소유자별로 열거하고 공통·개별 구현에서 순간 교체되는 경로를 수정한다 | §10-A 적용표에서 경로별 동작과 실제 표시 증거를 대조. 열린 항목을 둔 채 앱 전체 적용 완료로 판정하지 않는다 | 페이지·셸 → 공통 UI 또는 기능 컴포넌트 |
| R-14 | AT-14 / AC14 (ΔV2) | 산출물 카드 열기의 성공·미지원·실패·결과 전 세션 전환·늦은 응답·연속 클릭에서 패널 상태와 대상 세션이 §20-E 표대로다 | §20-B AC14 | 카드 → `openArtifactViewer`(세션 key 고정) → 결과 → `rightPanelStore.navigate(artifact)` |
| R-15 | AT-15 / AC15 (ΔV4) | 패널 머리에 보이는 뒤로 버튼은 깊이 > 1일 때 정확히 1개다. 백그라운드·서브에이전트 상세는 들어온 순서대로 뒤로 간다(카드 → 직전 화면, 목록 → 목록) | §23-B AC15 | transcript 카드·목록 항목 → `chatActions`/선택 → `rightPanelStore.navigate`(상세 층) → `RightPanelFrame` → 타일 머리 |

### AC 검증 주의사항

- 기존 테스트 재사용: 그리드를 단언하는 테스트 17파일(§8 전수)은 삭제하거나 스택 기대로 고친다. `TilePanel.detail.test.ts`·`Panel.lifecycle.test.ts`·`Panel.interaction.test.ts`의 초점·지각 응답 단언은 유지 대상이다.
- 사람 실기 항목: 없음. AC4·AC5·AC11·AC12는 전환이라 jsdom이 아니라 Electron 실기 스크립트로 잰다(바이너리 없으면 exit 3).
- 0건 기준: AC7 음성 검색은 AC6의 양성 스택 동작과 짝짓는다 — 식별자만 지우고 기능이 죽은 경우를 AC6이 잡는다.

## 7-A. V / Trace Matrix

- V1은 Baseline V다. ΔV1은 R-11~13·AT-11~13과 VP-17~19를 추가하고 기존 프레임·스택 검증(VP-02·05·06·10)을 확장한다.

### Node registry

| Node | 레벨 | 계약 / 본문 절 | provenance | 기준선 출처 / 대체 node |
|---|---|---|---|---|
| R-01~R-09 · AT-01~AT-09 | R/AT | §7 | NEW | — |
| R-R1 · AT-R1 | R/AT | 확대·초점·뷰어 | INHERITED | `rendering.md` 우측 패널 절 · `TilePanel.detail.test.ts`·`ArtifactViewer.actions.test.ts` |
| R-11~R-13 · AT-11~AT-13 | R/AT | 동시 재배치 · 깊이 전환 · 앱 공통 전환 적용 | NEW (ΔV1) | §7 · §10-A |
| SD-01 | SD | 프레임 수명: 닫힘 → 열림(전환) → push/pop → 세션 이동(유지·폭 전환) → 닫힘(전환) → 재시작 복원 | NEW | §5 |
| AR-01 | AR | 설정 저장 경계: `SettingsSchema` ↔ data host 설정 저장 ↔ 창 전역 store | NEW | §10 EP-1 |
| AR-02 | AR | 진입점 ↔ 전역 store ↔ 프레임 | NEW | §10 EP-2·EP-3 |
| MD-01 | MD | 스택 리듀서(push·pop·pop-to·toggle·reset·switch) | NEW | §10 EP-4 |
| MD-02 | MD | 프레임 전환 상태(닫힘·여는 중·열림·닫는 중 · 폭 목표) | NEW | §10 EP-5 |
| MD-03 | MD | 그리드 제거 | NEW | §10 EP-6 |

### Pair registry

| Pair | left ↔ right | requiredness | production path | 직접 evidence oracle (자리별 좌표) | 선택적 적대 증거 | §10 |
|---|---|---|---|---|---|---|
| VP-01 → **VP-01′(ΔV3 §21)** | R-01 ↔ AT-01 | REQUIRED | 진입 → store → settings | 신규 `rightPanelStore.test.ts` `AC1 open state survives session switches`(A 열기→B 열림 · B 닫기→A 닫힘) · `shared/theme/TweakProvider.store.test.ts` 신규 케이스 `AC1 persists rightPanelOpen and widths` · `main/infra/settings-store.test.ts` 신규 케이스 `AC1 settings defaults and bounds`(누락 → false·360 · 범위 밖 → 기본) | required — store가 세션 키별로 값을 다시 갖게 한 변이(A/B 교차 입력 red) | EP-1(6) |
| VP-02 | R-02 ↔ AT-02 | REQUIRED | `ChatTile` → 프레임 | 신규 `RightPanelFrame.render.test.ts` `AC2 keeps the frame node across session switches`(같은 종류·다른 종류 · Claude↔OpenCode) · `gate:xvfb-run -a node scripts/check-right-panel.mjs` `switch`(프레임 재열림 0, 자식 이벤트 제외) | required — 프레임에 `key={sessionKey}`를 다시 단 변이 | EP-3(4) |
| VP-03 | R-03 ↔ AT-03 | REQUIRED | `switchSession` | `rightPanelStore.test.ts` `AC3 restores the remembered screen per kind` — 입력: Code diff→Code · Code diff→Work(기억 있음/없음) · OpenCode에서 미지원 화면 · 상세·뷰어·작업 상세 층 닫힘 | not selected — 분기마다 입력 | EP-4(7) |
| VP-04 → VP-04′(§20) → **VP-04″(ΔV12 §31-D)** | R-04 ↔ AT-04 | REQUIRED | Chromium | `gate:… check-right-panel.mjs` `kindWidth`(360↔520 중간 폭 존재 · 같은 폭 전환 0 · 드래그 중 0 · reduced motion 0) | required — 전환 클래스 제거 변이 | EP-5(4) · EP-7 |
| VP-05 | R-05 ↔ AT-05 | REQUIRED | Chromium | 같은 스크립트 `openClose`(열기 중간 폭 · 닫기 중 내용 유지 → 끝나면 제거) | required — 닫는 중 상태 없이 즉시 unmount 변이 | EP-5(4) · EP-7 |
| VP-06 | R-06 ↔ AT-06 | REQUIRED | 진입 → store → 프레임 | `rightPanelStore.test.ts` `AC6 stack rules` — push · pop · pop-to · 맨 위 재선택 닫기 · 닫기 비움 · 깊이 1 Escape 무동작 · 산출물 열기 · 신규 `RightPanelFrame.render.test.ts` `AC6 renders one screen and a back button only when deeper` | not selected | EP-4(7) · EP-8 |
| VP-07 | R-07 ↔ AT-07 | REQUIRED | 소스 | `gate:rg` 음성(§10 EP-6 명령 → 0) + VP-06 양성 | required — 음성 장치 민감도: 식별자 1개를 남긴 상태에서 명령이 1을 내는지 | EP-6(16파일) |
| VP-08 | R-08 ↔ AT-08 | REQUIRED | 진입점 → store | 진입점마다 신규/고친 렌더 테스트 1개(§10 EP-2 자리별 좌표 열) | not selected | EP-2(17) |
| VP-09 | R-09 ↔ AT-09 | REQUIRED | reducer → store | `chatStore.panelTiles.test.ts` 고침 `AC9 automatic events do not open the panel`(`BEGIN_TURN`·`LOAD_SESSION` · 계획 검토: 활성·열림 → push / 닫힘 → 0 / 비활성 → 0) | not selected | EP-3(4) |
| VP-10 → **VP-10′(ΔV12 §31-D)** | SD-01 ↔ ST-01 | REQUIRED | 프레임 수명 전체 | `gate:… check-right-panel.mjs` `lifecycle`(열기 → push 2 → 뒤로 → 다른 종류 세션 → 닫기 → 재시작 흉내 복원) · VP-17·18의 전환 도중 입력 | not selected | EP-1·EP-4·EP-5·EP-7·EP-8 |
| VP-11 → **VP-11′(ΔV12 §31-D)** | AR-01 ↔ IT-01 | REQUIRED | 창 → settings 채널 → data 설정 저장 | `main/infra/settings-store.test.ts` 신규 케이스 `AC1 round-trips right panel settings`(쓰기 → 읽기 → zod) | not selected | EP-1 |
| VP-12 | AR-02 ↔ IT-02 | REQUIRED | 진입점 → store → 프레임 | VP-08 좌표 + `RightPanelFrame.render.test.ts` `AC8 store push renders the screen` | not selected | EP-2 |
| VP-13 | MD-01 ↔ UT-01 | REQUIRED | 스택 리듀서 | VP-03·VP-06 좌표(순수 리듀서 `rightPanelStack.ts`) | required — pop-to 분기 제거 변이(중복 push 입력 red) | EP-4 |
| VP-14 → **VP-14′(ΔV12 §31-D)** | MD-02 ↔ UT-02 | REQUIRED | 전환 상태 | 신규 `rightPanelFrameState.test.ts` — 닫힘→여는 중→열림→닫는 중→닫힘 · 닫는 중 재열림 · reduced motion 즉시 · 드래그 중 전환 끔 | not selected | EP-5 |
| VP-15 | MD-03 ↔ UT-03 | REQUIRED | 소스 | VP-07 | — | EP-6 |
| VP-16 | R-R1 ↔ AT-R1 | REGRESSION | 확대·뷰어 | `TilePanel.detail.test.ts`(초점 복귀 단언 유지 · 파일명 바뀌면 이관) · `ArtifactViewer.actions.test.ts` · `ResizableSidePane` 테스트 green | not selected | 0 — 내용 컴포넌트 비변경 |
| VP-17 | R-11 ↔ AT-11 | REQUIRED | ChatTile → 패널 경계와 transcript | `pairedWidth`의 실제 경계 좌표와 읽던 글줄·하단 고정 | transcript 폭만 마지막에 바꾸면 중간 프레임 실패 | EP-7 |
| VP-18 | R-12 ↔ AT-12 | REQUIRED | 스택 → 패널 콘텐츠 전환 | `depthMotion`에서 정방향·역방향·빠른 역전·축소 모션 | 즉시 교체로 되돌리면 중간 위치 표본 누락으로 실패 | EP-8 |
| VP-19 | R-13 ↔ AT-13 | REQUIRED → **SUPERSEDED**(ΔV5 VP-19′, §24-C) | 각 화면 진입 → 공통 또는 기능 소유 뷰 | 앱 경로·전환별 소유자 및 관측 결과(§10-A). 공용 구현은 실기와 소비 화면 연결 증거를 재사용 | 공통 구현을 우회하는 화면은 해당 경로의 독립 증거 필요 | EP-9 |

### 현재 변경의 운영 gate

| Gate | 이번 변경 산출물에 적용되는 이유 | 증거 / 명령 | 실패 범위 |
|---|---|---|---|
| app subtree | `app/**` 변경 | `app/AGENTS.md` 로컬 확인 목록 전부 | 이번 변경 유발 실패 |
| Electron 실기 | AC2·AC4·AC5·AC11·AC12·ST-01 | `xvfb-run -a node scripts/check-right-panel.mjs`(신규 — 0 통과·1 실패·3 바이너리 없음) | exit 1만 blocking |
| 문서 인벤토리 | 설정 키 2개 추가 | `node scripts/check-doc-inventory.mjs --check`(재생성) | 재생성 누락 |
| repository | handoff 산출물 | INDEX 행·trailer 파싱 | 현재 변경만 |

---

# Part II — Technical Design

## 8. Research — 현재 코드와 계약

| 발견 / 제약 | 근거 |
|---|---|
| 패널 상태는 세션 상태(`ChatState`)다 — 열 구조·이름표·열 폭·행 분할 | `app/src/renderer/src/features/chat/reducer/chatReducer.ts:392-399,565-568` |
| 열은 세션마다 `crypto.randomUUID()` id로 만들고 그 id로 key된다 | `lib/rightPanelLayout.ts:70` · `TilePanel.tsx:186` |
| 타일 래퍼는 mount마다 `animate-tile-in`을 재생한다 | `RightPanelColumn.tsx:82` · `styles/app.css:195-199` |
| OpenCode 패널은 세션 key로 통째 remount(`resetBySession: true`) | `components/rightpanel/RightPanel.tsx:29` · `harnesses/registries/rightpanel.ts:25` |
| 열 폭 기본 360 · 상세 폭 = 부모 열 + 8 · 측면 창 범위 320~min(960, host−240) | `chatReducer.ts:609` · `opencode/rightpanel/Panel.tsx:25,55` · `shared/hooks/sidePaneResize.ts:6-13` |
| 층 순서: 산출물 뷰어 → 상세 → 타일(가려진 층 mounted·hidden·inert) | `TilePanel.tsx:213-258` · `docs/arch/frontend/rendering.md` 우측 패널 절 |
| Work 작업 상세는 세션 상태 `selectedTask` + 내부 뒤로(`selectTask(null)`) | `TaskPanelContent.tsx:34,99` · `TaskProgressList.tsx:118` |
| 좌측 nav 전역 저장: `Tweaks` → `settingsApi.set` → `SettingsSchema` | `shared/theme/TweakProvider.tsx:14-74` · `shared/protocol.ts:810-816,877-878` |
| 자동 타일 활성화 9곳 | `chatReducer.ts` `BEGIN_TURN:1040` · `RECV_EVENT:1427` · `LOAD_SESSION:1825` · `TOGGLE:2056` · `SET_ACTIVE:2061` · `SELECT_DIFF_REQUIREMENT:2151` · `OPEN_TASK:2312` · `OPEN_SUBAGENT_TASK:2323` · `OPEN_PROCESS_TOOL:2339` |

### 전수 조사

| 대상 | 검색/방법 | N | 의미 |
|---|---|---:|---|
| 그리드 식별자(production) | §10 EP-6 명령 | 101줄 · 16파일 | 제거 대상 |
| 그리드 식별자(테스트) | 같은 패턴 `--glob '*.test.*' -l` | 17파일 | 삭제 또는 스택 기대로 수정 |
| 패널 진입 호출 | `rg -n "chatActions\.(toggleRightPanelTile\|setRightPanelTileActive\|removeRightPanelTile\|openSubagentTask\|openProcessTool\|openTask\|selectTask\|closePanelDetail\|setRightPanelColWidth\|setRightPanelRowSplit)\(" app/src/renderer/src --glob '!*.test.*'` | 18 | 진입 15 · 폭 3(EP-2) |
| 산출물 뷰어 열기 | `rg -n "openArtifactViewer\(" app/src/renderer/src --glob '!*.test.*'` | 3 | 선언 1 · transcript 카드 1 · 카탈로그 1(비범위) |
| 재열림 원인 | `rg -n "animate-tile-in\|resetBySession\|key=\{column.id\}" app/src/renderer/src --glob '!*.test.*'` | 9 | EP-3 ①② (주석 1줄 포함) |
| `activateTile` | `rg -n "activateTile\(" …/chatReducer.ts` | 10 | 호출 9 · 선언 1 |

### 수치 / 전칭 표현 검산

- 진입 18 = 진입 15(`ChatTitleBar:224`·`GitRow:151`·`PendingAssistantStatus:21`·`ForegroundShellActions:80`·`opencode/tiles.tsx:129,211`·`opencode/ToolCard:69`·`AgentTaskBody:48`·`AgentTaskRow:91`·`SubagentNoticeRow:57`·`TaskProgressList:118`·`TaskPanelContent:34,99`·`RightPanelTile:52`·`opencode/Panel:49`) + 폭 3(`opencode/Panel:57`·`PanelResizeSeparators:66,92`).
- 문서 앵커: `rendering.md` “공통 호스트의 표시 우선순위는 artifact 뷰어 → 상세 → 기존 타일” 문장 확인.

## 9. Architecture / Data & Control Flow — AS-IS → TO-BE

### AS-IS — 현재 구조와 문제 발생 경로

- 관련 V node: SD-01 · AR-01 · AR-02.
- 진입 → `chatReducer`(세션 `rightPanelTiles` 열 구조) → `RightPanel`(OpenCode는 세션 key remount) → `TilePanel`(열마다 `RightPanelColumn` · 열/행 핸들 · 가로 스크롤) + 상세·뷰어 덮기.
- 세션 이동 = 다른 세션 상태 → 다른 열 id → remount → `animate-tile-in`.

```text
chatActions.* → chatReducer(session.rightPanelTiles) → RightPanel[key?] → TilePanel → RightPanelColumn × N(행 ≤ 2)
```

### TO-BE — 변경 후 목표 구조와 동작 경로

- 변경 후 책임: 전역 프레임 상태(열림·종류별 폭)는 `Tweaks`(설정 저장), 스택·기억 화면은 chat feature의 전역 store `rightPanelStore`(세션 상태 밖), 화면 렌더는 `RightPanelFrame`(세션 key 없음) → 정착하면 맨 위 층만 보이고 아래 층은 mounted·hidden·inert(기존 덮기 규칙 일반화).

```text
진입점 → rightPanelStore.navigate/back/close(활성 세션만) ─┐
Tweaks.rightPanelOpen·rightPanelWidths ←──── 열기/닫기/폭 ─┤
ChatTile → RightPanelFrame(key 없음 · 폭 전환) → 스택 맨 위 화면(타일 / OpenCode 상세 / 작업 상세 / 산출물 뷰어)
세션 활성 키 변경 → rightPanelStore.switchSession(kind, backend) → 스택 = [기억 화면 ∨ 기본]
```

### AS-IS → TO-BE Delta

| 비교 축 | AS-IS | TO-BE | 변경 이유 | V / 구현·검증 연결 |
|---|---|---|---|---|
| 상태 소유 | 세션 `ChatState` | 전역 `Tweaks`(열림·폭) + `rightPanelStore`(스택·기억) | D-001·D-006 | AR-01·MD-01 / VP-01·VP-03 |
| 배치 | 열 × 행 그리드 | 한 화면 스택 | D-004·D-005 | MD-01·MD-03 / VP-06·VP-07 |
| 세션 이동 | remount + 진입 애니메이션 | 프레임 유지 · 스택 재설정 | D-002·D-006 | SD-01 / VP-02·VP-03 |
| 폭 | 열마다 세션 값 | 종류별 전역 값 · 전환 → ΔV12: 전역 값 하나 · 종류 이동 전환 없음(D-039) | D-003 | MD-02 / VP-04 |
| 열기·닫기 | 즉시 | 폭 전환 · 닫는 중 내용 유지 | D-003 | MD-02 / VP-05 |
| 상세 닫기 | 타일 닫기 override | 뒤로 = pop · 닫기 = 패널 | D-004 | MD-01 / VP-06 |
| 자동 활성화 | 9곳 `activateTile` | 사용자 진입만 열기 · 계획 검토 조건부 push | D-007 | AR-02 / VP-09 |

### 핵심 책임 분리

| 모듈/레이어 | 책임 | 입력/출력 | 누가 import/호출 |
|---|---|---|---|
| `shared/protocol.ts`·`shared/ipc.ts` | 설정 키 스키마 | zod | main 설정 저장·renderer |
| `renderer/src/shared/theme/TweakProvider.tsx` | `rightPanelOpen`·`rightPanelWidths` 로드·저장 | `settingsApi` | ChatTile·프레임 |
| `features/chat/lib/rightPanelStack.ts`(신규, 순수) | 스택 리듀서 | (스택, 동작) → 스택 | store |
| `features/chat/store/rightPanelStore.ts`(신규) | 스택·기억 화면·활성 세션 적용 | 동작 → 상태 | 진입점·프레임 |
| `features/chat/lib/rightPanelFrameState.ts`(신규, 순수) | 전환 상태 | (상태, 이벤트) → 상태 | 프레임 |
| `features/chat/harnesses/common/rightpanel/RightPanelFrame.tsx`(신규 — `TilePanel` 대체) | 폭 전환·층 렌더·헤더 뒤로/닫기 | store·Tweaks | `RightPanel` |
| `features/chat/reducer/chatReducer.ts` | 패널 상태 제거 · 자동 활성화 → 효과 반환 없음(진입은 store로) | — | — |

## 10. 계약 / 타입 / 강제 지점

자리 줄 번호는 기준 트리 `18b5d5f`, 검색은 `app/`에서 실행한다.

| V node / pair | 계약/필드 | SSOT | 누가 | 언제 강제 (자리 목록 = 분모) | 자리 검색 명령 · 제외 줄(사유) | 실패 의미 |
|---|---|---|---|---|---|---|
| AR-01 / VP-01·VP-11 · **EP-1** → ΔV12 EP-30(§31-E) | `rightPanelOpen: boolean`(기본 false) · `rightPanelWidths: { work: int, code: int }`(320~960, 기본 360) | `shared/protocol.ts` `SettingsSchema` | data·창 | 6자리 — ① `protocol.ts` `SettingsSchema`(`:810` 곁) ② `protocol.ts` 부분 쓰기 스키마(`:877` 곁) ③ `shared/ipc.ts` `Settings` 형(`:1163` 곁) ④ `TweakProvider.tsx` `Tweaks`·`DEFAULTS`(`:14-44`) ⑤ `TweakProvider.tsx` load 투영(`:96-108`) ⑥ 프레임의 쓰기(`setTweak` — 열기/닫기·드래그 끝) | `rg -n "sidebarCollapsed\|sidebarWidth" src/shared src/renderer/src/shared/theme src/main --glob '!*.test.*'` → 12줄(키 2개 × 위치 ①~⑤의 형제 자리 — 새 키가 같은 위치에 생긴다) · ⑥은 신규 호출 · 제외: `app/Header.tsx`·`app/Sidebar.tsx`(좌측 nav 소비처) | 세션마다 열림이 다르거나 재시작 뒤 잃는다 |
| AR-02 / VP-08·VP-12 · **EP-2** | 사용자 진입은 store `navigate(screen, origin)`·`back()`·`close()`로만 패널을 바꾼다 | `rightPanelStore.ts` | 창 | 17자리 — 진입 15(§8 검산 목록, 자리별 좌표: `ChatTitleBar.render.test.ts` · `GitRow` 렌더 · `PendingAssistantStatus` · `ForegroundShellActions` · `opencode/tiles` 2 · `opencode/ToolCard` · `AgentTaskBody` · `AgentTaskRow` · `SubagentNoticeRow` · `TaskProgressList` · `TaskPanelContent` 2 · `RightPanelTile` 닫기 · `opencode/Panel` 상세 닫기) + 산출물 `ArtifactCards.tsx:115` + 폭 쓰기 1(프레임 드래그 — `opencode/Panel:57`·`PanelResizeSeparators:66,92`를 대체) | §8 진입 검색 → 18 + `openArtifactViewer\(` → 3 · 제외: `artifactViewerStore.ts:109`(선언) · `useArtifactCatalogViewer.tsx:43`(카탈로그 — 비범위) · `PanelResizeSeparators:92`(행 분할 — 삭제, EP-6) | 진입점이 열지 못하거나 그리드식으로 덧붙인다 |
| SD-01·R-09 / VP-02·VP-09 · **EP-3** | 프레임은 세션 key로 remount되지 않고 진입 애니메이션이 없다 · 자동 이벤트는 열림 불변 | `RightPanelFrame.tsx` · `chatReducer.ts` | 창 | 4자리 — ① `RightPanel.tsx:29` 세션 key 제거(`resetBySession` 계약 삭제 `contracts.ts:170`·`registries/rightpanel.ts:15,25`) ② `animate-tile-in` 사용처 제거(`RightPanelColumn.tsx:82` 삭제 · `app.css:195-199` 사용처 0이면 삭제) ③ 자동 활성화 3(`BEGIN_TURN:1040`·`LOAD_SESSION:1825` 제거 · `RECV_EVENT:1427` 조건부 push) ④ 사용자 활성화 6(`TOGGLE`·`SET_ACTIVE`·`SELECT_DIFF_REQUIREMENT`·`OPEN_TASK`·`OPEN_SUBAGENT_TASK`·`OPEN_PROCESS_TOOL`)의 `activateTile`을 store `navigate`로 | `rg -n "animate-tile-in\|resetBySession\|key=\{column.id\}\|activateTile\(" src/renderer/src --glob '!*.test.*'` → 19 · 운반 17 · 제외 2: `activateTile` 선언(`:2481` — 삭제) · `RightPanelColumn.tsx:70`(주석) | 세션 이동마다 다시 열리거나 자동 이벤트가 패널을 연다 |
| MD-01 / VP-03·VP-06·VP-13 · **EP-4**(→ EP-4′ → EP-4″ ΔV3 §21 → **EP-4‴ ⑦′ ΔV10 §29-D**) | 스택: `navigate(X)` = 닫힘이면 [X]로 열기 · 맨 위 = X면 닫기(토글 진입만) · 스택에 X면 그 층까지 pop · 아니면 push / `back` = 깊이 > 1이면 pop / `close` = 비움 / `switchSession(kind, backend)` = [기억(kind) 지원 ∨ 기본] · 루트가 바뀔 때 기억(kind) 갱신 | `rightPanelStack.ts` | 창 | 7자리 — ① `navigate` 열기 분기 ② 토글 닫기 분기 ③ pop-to 분기 ④ push 분기 ⑤ `back` ⑥ `close` ⑦ `switchSession`(기억 화면 · 지원 검사 `isRightPanelTileVisible` · 기본 `initialTile ?? taskTarget`) | 신규 파일 — `rg -n "case '\|function " src/renderer/src/features/chat/lib/rightPanelStack.ts`로 구현자가 자리-분기 대응표를 `[구현자 기입]`에 고정 | push·pop 규칙이 갈려 뒤로가 엉뚱한 화면으로 간다 |
| MD-02 / VP-04·VP-05·VP-14 · **EP-5** | 전환: 상태 `closed`·`opening`·`open`·`closing` · 폭 목표(종류별) · `transition-[width,opacity] duration-200 motion-reduce:transition-none` · 드래그 중 전환 끔 · `closing` 동안 내용 유지 → `transitionend`(또는 200ms 타이머 안전망)에서 `closed` | `rightPanelFrameState.ts` | 창 | 4자리 — ① 열기 이벤트 ② 닫기 이벤트(내용 유지) ③ 종류·폭 목표 변경 ④ 드래그 시작/끝 | 신규 파일 — 같은 방식으로 `[구현자 기입]`에 고정 | 순간 전환이거나 닫는 동안 내용이 사라진다 |
| MD-03 / VP-07·VP-15 · **EP-6** | 그리드 코드 0 | — | 창 | 16파일 101줄(§8) — `rightPanelLayout.ts`(파일 삭제) · `useColumnSlideOnReflow.ts`(삭제) · `rightPanelViewport.ts`(삭제) · `RightPanelColumn.tsx`(삭제) · `PanelResizeSeparators.tsx`(삭제) · `chatReducer.ts`(상태·동작·`PANEL_DEFAULT_ROW_SPLIT`) · `chatStore.ts`·`RightPanel.tsx`·`ApprovalCard.tsx`·`opencode/rightpanel/Panel.tsx`·`ChatTitleBar.tsx`·`GitRow.tsx`·`opencode/rightPanel.ts`·`claude/rightPanel.ts`·`rightPanelTiles.ts`(`columnMode`)·`TilePanel.tsx`(→ `RightPanelFrame`) | `rg -n "ROWS_PER_COL\|rightPanelColWidths\|rightPanelRowSplits\|addTileColumnMajor\|removeTileFromColumns\|deriveRightPanelLayout\|RightPanelColumns\b\|RightPanelColumnState\|columnMode\|ColumnResizeSeparator\|RowSeparator\|useColumnSlideOnReflow\|adjustPanelViewport\|SET_RIGHT_PANEL_COL_WIDTH\|SET_RIGHT_PANEL_ROW_SPLIT\|PANEL_DEFAULT_ROW_SPLIT\|setRightPanelColWidth\|setRightPanelRowSplit\|flattenColumns\|columnsContain\|rightPanelColumnsForAgent\|RightPanelHandle\|standard-grid\|task-focus" src --glob '!*.test.*' --glob '!*.testfixture.*'` → 완료 조건 0 | 쓰지 않는 그리드가 남아 다음 변경이 그 위에 쌓인다 |

- 자리 목록은 위 검색 출력과 차집합 0이어야 한다(`site_census.mjs`). EP-4·EP-5는 신규 파일이라 구현자가 구현 직후 분기 대응표를 고정하고 검증자는 그 표로 센다 — 규칙 칸의 분기 수(EP-4 7 · EP-5 4)와 같아야 한다.
- **선언 경계**: 프레임 개편에서 제외한 산출물 카탈로그 뷰어·패널 내부 기능(앱 공통 모션은 EP-9) · 기억 화면의 재시작 뒤 유지(D-006 실행 동안만) · Electron 바이너리 없는 환경의 AC2(실기 부분)·AC4·AC5·AC11·AC12(exit 3, 미판정).
- 열린 입력 집합: 해당 없음. EP-6 음성 검색은 제거 식별자의 닫힌 목록이다.
- 같은 규칙 여러 레이어: 지원 화면 판정은 기존 `isRightPanelTileVisible` 하나(store·메뉴 공용).
- 선택적 필드: 설정 키 누락 → 기본값(false·360) · 범위 밖 → 기본값(`catch`) — 좌측 nav와 같은 손상 복구.

## 10-A. 패널과 앱 전체의 가시 전환 (ΔV1)

**EP-7 · 함께 움직이는 경계.** `ChatTile`의 두 형제 영역은 한 레이아웃을 공유한다. `RightPanelFrame`의 외부 폭만 보간하고 transcript는 매 프레임 남은 폭으로 배치한다. 창 가장자리, 고정 간격, 분리자 폭을 제외한 가용 폭이 두 영역의 합이다. 패널 표면만 transform으로 밀어 두고 본문 폭을 나중에 바꾸면 실패다. 200ms 전환 중 반대 입력이 오면 현재 폭에서 역전한다. 세션 이동 때 계속 열린 프레임에는 열기 모션을 반복하지 않는다.

`pairedWidth`는 고정 창에서 시작·중간·끝에 두 영역의 실제 경계를 같은 프레임에서 기록한다. 고정 간격을 뺀 경계 차이는 1 CSS px 이내이며, 한쪽이 움직이면 다른 쪽도 같은 프레임에 자리를 내주거나 채워야 한다. 펼친 긴 본문에서 줄바꿈을 포함해 하단을 보던 사용자는 하단, 위를 읽던 사용자는 같은 본문 글줄을 유지한다. 정상·빠른 반전·축소 모션을 각각 검사한다.

**EP-8 · 깊이와 세션 이동.** `rightPanelStore`는 push·pop·pop-to·세션 교체의 의미를 결정하고, 공통 프레임 안의 콘텐츠 층이 이동을 그린다. 앞으로 가면 새 층이 오른쪽에서 들어오고 뒤로 가면 반대로 돌아간다. 같은 타일 재요청은 해당 스택 규칙을 따른다. 전환 중 이전 층은 `inert`와 접근성 숨김을 적용하고 도착 층이 입력을 받는다. 이전·도착 층의 빠른 교대, 포커스 복귀, 중단된 전환의 늦은 종료 이벤트를 검사한다. 세션 교체는 이전 세션 내용을 폐기하고 새 내용만 등장시키며 닫혀 있던 패널을 열지 않는다.

**EP-9 · 앱 전체 적용 책임.** 셸·페이지 전환과 두 영역 사이 레이아웃은 해당 조립 화면이, 토글·메뉴·모달·탭·알림 등은 `shared/ui`가, 채팅·설정 등 고유한 뷰는 해당 feature가 소유한다. 구현 첫 단계에 `app/src/renderer/src/{app,pages,features,shared/ui}`와 앱의 각 renderer 진입점을 따라 기존·신규 화면의 보이는 상태 전이를 목록화한다. 각 행에 사용자 조작/비동기 사건, 전후 화면, 공통 위임 위치 또는 자체 구현, 일반·축소 모션 결과를 기록한다. 공통 컴포넌트로 수렴하는 행은 실기 결과를 공유하며 개별 구현은 해당 화면에서 확인한다. 지연 없이 이어져야 하는 입력·스트리밍은 전환 재시작이나 입력 유실이 없는지도 확인한다.

구현·실측 증거는 0331의 세션 열기·스크롤(AC12), 0332의 프레임·깊이(AC11·12), 다른 화면의 담당 컴포넌트(AC13)로 연결한다. 기존 0324의 renderer 한 작업 50ms 예산을 적용하고, 긴 transcript로 패널 조작과 스크롤 도중 장기 작업을 기록한다. 전체 적용 판정에는 화면별 근거가 필요하다.

## 11. 구현 설계

| 변경/신규 파일 | 책임 | 변경 내용 | 테스트 seam |
|---|---|---|---|
| `app/src/shared/protocol.ts`·`app/src/shared/ipc.ts` | 설정 키 | EP-1 ①②③ | zod 단위 |
| `app/src/renderer/src/shared/theme/TweakProvider.tsx` | 전역 열림·폭 | EP-1 ④⑤ | Provider 단위 |
| `…/features/chat/lib/rightPanelStack.ts`(신규) | 스택 리듀서 | EP-4 | 순수 단위 |
| `…/features/chat/store/rightPanelStore.ts`(신규) | 스택·기억·활성 세션 | zustand · `ChatTile`이 활성 키 변경 때 `switchSession` | store 단위 |
| `…/features/chat/lib/rightPanelFrameState.ts`(신규) | 전환 상태 | EP-5 | 순수 단위 |
| `…/harnesses/common/rightpanel/RightPanelFrame.tsx`(신규) | 프레임 | `TilePanel` 층 렌더 규칙 승계(정착 시 맨 위만 표시, 퇴장 중에는 §10-A EP-8 적용) · 헤더 뒤로/닫기 · `ResizableSidePane` 폭 | 렌더 단위 + Electron |
| `…/harnesses/common/rightpanel/{TilePanel,RightPanelColumn,PanelResizeSeparators}.tsx` · `lib/{rightPanelLayout,rightPanelViewport}.ts` · `hooks/useColumnSlideOnReflow.ts` | 그리드 | 삭제(+테스트) | EP-6 |
| `…/harnesses/opencode/rightpanel/Panel.tsx`·`navigation.ts` | OpenCode 상세 | 지역 reducer → store 층(`detail`) | 기존 lifecycle·interaction 테스트 이관 |
| `…/harnesses/common/rightpanel/{RightPanelTile,TaskPanelContent,TaskProgressList}.tsx` | 닫기·작업 상세 | 닫기 = `close` · 작업 상세 = 층(`taskDetail`) push/pop | 렌더 단위 |
| `…/reducer/chatReducer.ts`·`store/chatStore.ts` | 패널 상태 제거 | EP-3 ③④ · EP-6 | reducer 단위 |
| `…/components/{ChatTitleBar,ApprovalCard,composer/GitRow,rightpanel/RightPanel,ChatTile}.tsx` | 진입·표시 | EP-2 · 메뉴 = 화면 선택(맨 위 표시) | 렌더 단위 |
| `app/scripts/check-right-panel.mjs`(+`.test.mjs` 순수 판정부) | 실기 | `switch`·`kindWidth`·`openClose`·`lifecycle`·`pairedWidth`·`depthMotion` · 기존 `check-transcript-selection.mjs`의 `resolveElectron`·`runElectron` 재사용 | Electron |
| `docs/arch/frontend/{rendering,state,design-components}.md` | 문서 | 그리드 서술 삭제 · 스택·전역 프레임 서술 · 카탈로그 행 갱신 | 인벤토리 가드 |

### 테스트 가능성

- 순수 seam: `rightPanelStack.ts`·`rightPanelFrameState.ts`(React·DOM 없음).
- 기존 메커니즘 재사용: 층 표시 규칙은 `TilePanel.tsx:213-258`의 hidden·inert 패턴을 그대로 일반화한다 — 대상(작업 상세)도 같은 형상.
- 순서 관측: Electron 스크립트가 rAF마다 프레임 계산 폭·애니메이션 이벤트를 기록한다.

## 12. End-to-end 영향

```text
진입점 → rightPanelStore(스택) ┐
Tweaks(열림·폭) ──────────────┼→ RightPanelFrame → 맨 위 화면 컴포넌트(기존 타일 registry)
활성 세션 변경 → switchSession ┘
```

- producer 기준: 열림·폭은 `Tweaks`, 스택은 store가 정한다. 프레임은 둘을 읽기만 한다.
- consumer 파생 규칙: ‘계획 열림’(`ApprovalCard`)·‘diff 열림’(`GitRow`) = 열림 ∧ 맨 위 화면 = 그 타일.
- 합성값 우회: 없음.

### 부팅/등록/초기화 변경 시 기존 소비처

| 기존 소비처 | 값 증가/변경 시 영향 | 회귀 AC |
|---|---|---|
| `TweakProvider` load 투영 | 키 2개 증가 — 로드 실패 시 기본값(닫힘) | AC1 |
| 설정 쓰기 핸들러(data host) | 부분 쓰기 스키마에 키 추가 | AC1·VP-11 |
| `docs/generated/inventory.md` 설정 키 수 | 재생성 | gate |

## 13. Lifecycle / 오류 / 정리

- 생성/시작: 부팅 load 전 기본 닫힘 → load 뒤 저장값.
- 취소/중단: 닫는 전환 중 열기 → `opening`으로 전환(현재 폭에서).
- 종료: 창 unmount → 전환 타이머·드래그 정리(`ResizableSidePane` 기존 정리 유지).
- retry/partial: 설정 저장 실패 → `setTweak` 기존 롤백 + 보고(좌측 nav와 같다).
- **다중 저장소 쓰기**: 열림·폭은 설정 파일 하나 · 스택은 메모리 — 원자성 문제 없음. 문서 사본: `plan.md` + `INDEX.md`.

## 14. 성능 / 상한 / 최적화

- 새 요청: 열기/닫기·드래그 끝마다 설정 쓰기 1(드래그 중 0).
- 렌더: 동시에 그리는 타일이 최대 N열×2행 → 정착 시 1화면. 깊이 전환 동안은 나가는 층과 도착 층만 그린다.
- 잃는 부수 효과: 여러 타일 동시 보기 — 사용자 결정(D-005).

## 15. 외부 구현 포트 / 문서 계약

- 해당 없음(배포 포트 비변경). 하네스 registry 계약 `resetBySession` 필드 삭제는 내부 계약(`contracts.ts`).

## 16. 기존 결정·규칙과의 관계

| 기존 결정/규칙 | 출처 | 본문에서 건드리는 문장 | 결과 |
|---|---|---|---|
| 열 구조 SSOT·column-major 채우기 | `rightPanelLayout.ts` 헤더 주석 · 0205~0215 | D-005 · EP-6 | 변경(삭제) |
| 상세는 추가 제목·뒤로 없이 기존 헤더 · 닫기 override가 상세만 닫음 | `rendering.md` 우측 패널 절 | D-004 · AC6 | 변경 — 뒤로 = pop, 닫기 = 패널 |
| 층 순서 뷰어 → 상세 → 타일 · 가려진 층 mounted·hidden·inert | `rendering.md` | §9 TO-BE | 유지(일반화) |
| 정지·메뉴 비노출 축(`SUSPENDED_RIGHT_PANEL_TILES`) | `rightPanelTiles.ts:52-80` | 메뉴 화면 선택 | 유지 |
| 확대는 가장 가까운 pane 전체를 덮음 | `rendering.md` · `ResizableSidePane` | D-008 · VP-16 | 유지 |
| 좌측 nav 저장 방식 | `TweakProvider` | D-001 | 유지(선례 적용) |

## 17. 리스크 / 트레이드오프

| 리스크 | 완화/결정 |
|---|---|
| 그리드 삭제로 테스트 17파일이 바뀌어 회귀를 놓친다 | 초점·지각 응답·확대 단언은 이관 대상으로 표시(VP-16) — 삭제는 그리드 단언만 |
| 자동 열기 제거로 Work 첫 진입에서 작업 패널이 보이지 않는다 | D-007 사용자 기본값 · 사용자가 한 번 열면 전역 유지 |
| `transitionend`가 오지 않는 경우(reduced motion·숨김) | 일반 모션은 200ms 타이머를 안전망으로 사용한다. 축소 모션에서는 같은 commit에서 종료한다(EP-5 ②) |

- 되돌리기 어려운 결정: 설정 키 `rightPanelOpen`·`rightPanelWidths`(저장 형식 — §6) → ΔV12: `rightPanelWidth`(§31-A).
- 신규 의존성: 없음.

## 18. 영향 받는 파일 / 문서

- `app/src/renderer/src/features/chat/**`(§11) · `app/src/renderer/src/shared/theme/TweakProvider.tsx` · `app/src/shared/{protocol,ipc}.ts` · `app/scripts/check-right-panel.mjs`(신규) · `app/src/renderer/src/styles/app.css`
- `docs/arch/frontend/{rendering,state,design-components}.md` · `docs/generated/inventory.md`

## 19. 게이트

- 적용할 하위 가이드: `app/AGENTS.md` · `app/src/renderer/AGENTS.md`(디자인 시스템·카탈로그 갱신 의무).
- 기본 정적 게이트: `npm run lint && npm run typecheck`.
- 관련 테스트: VP 좌표 + 필터 없는 vitest.
- IMPL_DONE 전: `app/AGENTS.md` 로컬 확인 목록 전부 + `xvfb-run -a node scripts/check-right-panel.mjs`.
- 사람 실기: 없음.

## 20. ΔV2 — PR #656 리뷰 보완

**판정: 리뷰 3묶음(설정·폭 · 전역 프레임·화면 복원 · 깊이·그리드 폐기)을 모두 채택해 열거 원문으로 고정했다 — 기각 0.** 리뷰 기준은 `3f3646fb`. 줄 번호는 기준 트리 `18b5d5f`, 검색은 `app/`에서 실행한다.

### 20-A. 리뷰 지적 ↔ 반영 대조

| 리뷰 지적(원문 요지) | 판정 | 반영 |
|---|---|---|
| 저장값 없는 첫 실행의 모드별 기본 폭 확정 · 첫 Work↔Code 이동과 사용자가 폭을 바꾼 뒤 이동을 각각 검증 | 채택 — Work 360 · Code 520 | D-011 · AC4′ · EP-1′ |
| 공통 부모가 프레임을 소유하고 하네스별 내용만 교체되는 위치 | 채택 — `ChatTile`(`ChatTile.tsx:188`) | D-012 · §20-C · AC2′ · EP-3′ |
| A→B 뒤 다른 세션에서 무엇을 기억하는지 · B의 상세에서 바꿀 때 복원 범위를 예시로 | 채택 | D-013 · §20-D · AC3′ |
| 열린 채 Claude↔OpenCode 이동에도 같은 프레임 DOM | 채택 — AC2에 있던 조건을 D-012 위치로 고정 | AC2′ |
| 아티팩트 카드 성공·실패·도중 세션 전환·늦은 응답의 패널 상태와 대상 세션 | 채택 | D-014 · §20-E · AC14 · EP-10 |
| 4×4 제거 범위에 공유 props·어댑터·테스트 데이터·mock 포함 | 채택 — 하네스 registry 계약과 UI 시나리오 mock 포함 | D-015 · AC7′ · EP-6′ |
| 모션 구분(0331 AC12·0332 AC11~13) 유지 | 유지 | §20-H(0331 §20-E M4·M5와 대조) |

### 20-B. AC 변경·추가

| AC | 동작 기준 | 검증 수단 | 프로덕션 도달 경로 |
|---|---|---|---|
| AC2′ (CHANGED) | 열린 채 Claude Code↔Claude Code · Claude Code↔Claude Work · Claude↔OpenCode · OpenCode↔OpenCode 세션으로 옮겨도 프레임 루트(`[data-right-panel-frame]`)가 같은 DOM 노드이고 프레임 재열림 0. 바뀌는 것은 내용 층(`[data-right-panel-layer]`)뿐이다 | `RightPanelFrame.render.test.ts` 네 쌍(노드 동일성 · 내용 층 key 변경) + Electron `switch` 네 쌍 | `ChatTile` → `RightPanelFrame` → 내용 층 |
| AC3′ (CHANGED → **AC3″ ΔV10 §29-C**) | §20-D 예시 E1~E8마다 세션 이동 뒤 스택과 기억이 표의 값과 같다 | `rightPanelStore.test.ts` 예시마다 1케이스 | 진입점 → `rightPanelStore` → `switchSession` |
| AC4′ (CHANGED → **SUPERSEDED** — ΔV12 AC4″ §31-C) | (i) 저장값 없음: Work→Code 360→520, Code→Work 520→360 — 중간 프레임 폭이 두 값 사이 · (ii) 사용자가 Code를 600으로 드래그해 저장한 뒤 Work→Code 360→600 · (iii) Work도 600이면 전환 0 · (iv) host 700px(최대 460)에서 Code 목표는 460으로 잘린다 · (v) 드래그 중 전환 0 · 축소 모션 즉시 | 순수 `targetWidth(kind, widths, host)` 단위(입력 5) + Electron `kindWidth` (i)~(v) | `Tweaks.rightPanelWidths` → 프레임 전환 상태 → 실제 폭 |
| AC7′ (CHANGED) | §20-G EP-6′ 음성 검색이 `app/src`·`app/scripts` 전체(테스트·testHarness·UI 시나리오 mock 포함)에서 0이다. 하네스 registry 계약은 화면 내용만 제공한다(`Panel`·`resetBySession`·`layout` 없음) | `gate:rg`(0) + AC2′·AC6 양성 동작 | 저장소 소스 |
| AC14 (NEW) | §20-E 산출물 열기 표 A1~A9의 사건마다 패널 상태·스택·대상 세션이 표의 값과 같다 | `artifactViewerStore.test.ts`·`rightPanelStore.test.ts` 사건마다 1케이스 · Electron `artifactOpen`(A2·A6) | 카드 → `openArtifactViewer` → `rightPanelStore.navigate({ kind: 'artifact' })` |

### 20-C. 프레임 소유 위치 (D-012)

```text
ChatTile (features/chat/components/ChatTile.tsx — data-side-pane-host 행)
 ├─ 대화 열: ChatTitleBar · transcript · Composer
 └─ RightPanelFrame  [key 없음 · data-right-panel-frame]  ← 열림·폭·전환(M4)·뒤로/닫기 탐색 Context
      └─ 내용 층  [key = `${sessionKey}:${layer.id}` · data-right-panel-layer]  ← 깊이 전환(M5)
           └─ harnessRightPanel(backend).screen(layer)  ← 타일 본문·머리 · OpenCode 탐색 Context
```

- `RightPanel.tsx`의 세션 key(`:29`)와 하네스별 `Panel` 컴포넌트(`ClaudeRightPanel`·`OpenCodeRightPanel`)는 삭제한다. OpenCode의 상세 탐색 Context는 OpenCode `task` 화면 안으로 옮긴다.
- 뒤로·닫기 버튼은 각 층의 기존 머리(타일 머리·뷰어 머리·상세 머리)에 프레임 Context(`useRightPanelNav()` → `{ canGoBack, back, close }`)로 들어간다. 뷰어의 닫기도 패널 닫기다(D-004).

### 20-D. 화면 기억 예시 (D-013)

| # | 시작(세션 · 스택) | 조작 | 기억(work · code) | 다른 세션으로 옮긴 뒤 스택 |
|---|---|---|---|---|
| E1 | Code S1 [plan] | diff 진입 → [plan, diff] | code = diff | Code S2 → [diff] |
| E2 | Code S1 [plan, diff] | 뒤로 → [plan] | code = plan | Code S2 → [plan] |
| E3 | Code S1 [plan, diff, 산출물] | 그 상태로 S2 이동 | code = diff(산출물 층은 기억 안 함) | Code S2 → [diff] · 뷰어 닫힘 |
| E4 | OpenCode S3 [task, 상세(subagent)] | Claude Code S4로 이동 | code = task | S4는 task 미지원 → [plan](기본) · 기억은 task 유지 |
| E5 | E4 뒤 S4 [plan] | 조작 없이 OpenCode S5로 | code = task | S5 → [task] |
| E6 | E4 뒤 S4에서 diff 진입 → [plan, diff] | OpenCode S5로 | code = diff | S5 → [diff](OpenCode가 `diff` 지원 — `opencode/rightPanel.ts:7`) |
| E7 | Work S6 [task, 작업 상세] | Work S7로 | work = task | S7 → [task] · 작업 상세 닫힘 |
| E8 | 앱 재시작 | — | 기억 없음(실행 동안만) | 열림이면 [기본] |

### 20-E. 산출물 열기 상태 (D-014)

| # | 사건 | 패널 상태 · 스택 | 대상 세션 |
|---|---|---|---|
| A1 | 카드 클릭(대상 세션 활성) | 변화 없음 · 카드에 열기 중 표시(기존 `openingId`) | 클릭 때의 세션 key |
| A2 | 결과 열 수 있음 · 최신 요청 · 대상 세션 활성 · 패널 닫힘 | 열기 전환(0→폭) · 스택 [기억 ∨ 기본, 산출물] | 대상 세션 |
| A3 | 같은 조건 · 패널 열림 | 산출물 층 push — 같은 산출물이 이미 맨 위면 변화 없음, 스택 안에 있으면 그 층까지 pop | 대상 세션 |
| A4 | 미지원 형식 | 변화 없음 · 탐색기에서 파일 선택(기존 `revealUnsupported`) | — |
| A5 | 그 밖 실패(`missing` 등) | 변화 없음 · 실패 안내(기존 `blocked` — 0331 AC13 (b)(c)) | — |
| A6 | 결과 전 세션 전환 | 열기 취소(`switchSession`이 `closeArtifactViewer(이전 세션)` 호출) · 새 세션 패널 변화 없음 · 늦은 결과 버림 | 버림 |
| A7 | 결과 전 다른 산출물 클릭 | 앞 요청 무효(요청 번호) · 뒤 결과만 A2·A3 | 마지막 클릭의 세션 |
| A8 | 산출물 층에서 뒤로·Escape | pop → 아래 화면 · 초점은 카드 원점(남아 있으면) | — |
| A9 | 산출물 층에서 닫기 | 패널 닫기 전환 · 스택 비움 | — |

### 20-F. V 변경 (ΔV2)

| Node | provenance | 대체/출처 |
|---|---|---|
| R-02·R-03·R-04·R-07 / 같은 번호 AT | CHANGED (ΔV2) | §20-B |
| R-14 · AT-14 | NEW (ΔV2) | §20-B · §20-E |
| AR-03 | NEW — 하네스 registry 계약: 화면 내용만(`screen`), 프레임 없음 | D-012 · EP-3′ |
| MD-01 | CHANGED — 기억 규칙(맨 위 타일 층 · 대체는 기억 불변) · 산출물 층 | D-013·D-014 · EP-4′ |
| MD-02 | CHANGED — 목표 폭 = 모드별 기본·저장값·host 자르기 → ΔV12 MD-02′(§31-D) | D-011 · EP-5 |
| MD-03 | CHANGED — 제거 범위 확장 | D-015 · EP-6′ |

| Pair | left ↔ right | requiredness | 직접 evidence oracle (자리별 좌표) | 선택적 적대 증거 | §10 |
|---|---|---|---|---|---|
| VP-02′ | R-02 ↔ AT-02 | REQUIRED | `RightPanelFrame.render.test.ts` `AC2′ four switch pairs keep the frame node` · `gate:… check-right-panel.mjs` `switch` 네 쌍 | required — 프레임에 `key={backend}`를 단 변이(Claude↔OpenCode 쌍 red) | EP-3′(17) |
| VP-03′ → **SUPERSEDED VP-03″(ΔV10 §29-F)** | R-03 ↔ AT-03 | REQUIRED | `rightPanelStore.test.ts` `AC3′ E1-E8` | required — 미지원 대체가 기억을 덮어쓰는 변이(E5 red) | EP-4′(8) |
| VP-04′ → **SUPERSEDED**(ΔV12 VP-04″ §31-D) | R-04 ↔ AT-04 | REQUIRED | `rightPanelFrameState.test.ts` `AC4′ targetWidth (i)-(v)` · `gate:… check-right-panel.mjs` `kindWidth` (i)~(v) | required — Code 기본을 360으로 되돌린 변이((i) red) · host 자르기 제거 변이((iv) red) | EP-1′(6) · EP-5 |
| VP-07′ | R-07 ↔ AT-07 | REQUIRED | `gate:rg` EP-6′ → 0 + VP-02′·VP-06 양성 | required — 음성 장치 민감도: 테스트 파일 하나에 `rightPanelTiles`를 남긴 상태에서 명령이 1을 낸다(테스트 범위 포함 확인) | EP-6′ |
| VP-20 | R-14 ↔ AT-14 | REQUIRED | `artifactViewerStore.test.ts` `AC14 A1-A7` · `rightPanelStore.test.ts` `AC14 A8-A9` · `gate:… check-right-panel.mjs` `artifactOpen` | required — 대상 세션 활성 검사 제거 변이(A6 red) | EP-10(7) |
| VP-21 | AR-03 ↔ IT-03 | REQUIRED | `registry.test.ts`(신규 케이스) `AC7′ harness modules provide screens only` — Claude·OpenCode 모듈로 프레임 안 화면을 렌더하고 프레임 노드는 하나 | not selected | EP-3′ |

### 20-G. §10 추가·대체 행

| V node / pair | 계약 | 언제 강제 (자리 목록 = 분모) | 자리 검색 명령 · 제외 줄 | 실패 의미 |
|---|---|---|---|---|
| AR-01 / VP-04′ · **EP-1′**(EP-1 대체) → ΔV12 EP-30(§31-E) | `rightPanelWidths` 기본 `{ work: 360, code: 520 }` · 범위 320~960 · 누락·범위 밖 필드는 그 필드 기본값 | EP-1 6자리 그대로 — 기본값 운반은 ①(`SettingsSchema` 기본)·④(`DEFAULTS`) | EP-1 명령 | 첫 실행에 두 모드 폭이 같아 전환이 일어나지 않는다 |
| AR-03·SD-01 / VP-02′·VP-21 · **EP-3′**(EP-3 ①② 확장) | 프레임 소유 = `ChatTile` · registry = 화면 내용만 | 17줄 7자리 — ① `ChatTile.tsx:188` 프레임 배치 ② `RightPanel.tsx:29` 세션 key 삭제 ③ `contracts.ts:156,166,167,170` 계약(`layout`·`Panel`·`resetBySession` 삭제, `screen` 추가) ④ `registries/rightpanel.ts:12,15,18,25,27,29` 항목·접근자 ⑤ `claude/rightpanel/Panel.tsx:2,4`(삭제) ⑥ `opencode/rightpanel/Panel.tsx:15`(→ OpenCode 화면 Context) ⑦ `TilePanel.tsx:6,40`(→ `RightPanelFrame`) | `rg -n "resetBySession\|<RightPanel\b\|RightPanelHostProps\|RightPanelModule\|ClaudeRightPanel\|OpenCodeRightPanel" src/renderer/src --glob '!*.test.*'` → 20 · 제외 3: `registries/rightpanel.ts:2,3,6`(import) | 세션·하네스를 옮길 때 프레임이 다시 마운트된다 |
| MD-01 / VP-03′ · **EP-4′**(EP-4 대체 → **EP-4″ ΔV3 §21**) | EP-4 7분기 + ⑧ 기억 갱신 = 사용자 조작으로 맨 위 타일 층이 바뀔 때만(대체·상세·산출물 층 제외) | 8자리 — EP-4 ①~⑦ + ⑧ 기억 갱신 분기 | 신규 파일 — 구현자가 분기 대응표 고정(EP-4와 같은 방식) | 대체 화면이 기억을 덮어 다음 세션이 엉뚱한 화면을 연다 |
| MD-03 / VP-07′ · **EP-6′**(EP-6 대체) | 그리드·세션별 패널 상태·하네스 프레임 계약 0 | 60파일 421줄(production 28파일 186줄 · 테스트 32파일 235줄 · mock `scripts/fixtures/opencode-ui/scenarios.ts:124` 포함) — 전부 삭제 또는 스택·전역 기대로 수정 | `rg -n "ROWS_PER_COL\|rightPanelColWidths\|rightPanelRowSplits\|rightPanelTiles\b\|addTileColumnMajor\|removeTileFromColumns\|deriveRightPanelLayout\|RightPanelLayout\b\|RightPanelColumns?\b\|RightPanelColumnState\|columnMode\|ColumnResizeSeparator\|RowSeparator\|useColumnSlideOnReflow\|adjustPanelViewport\|SET_RIGHT_PANEL_COL_WIDTH\|SET_RIGHT_PANEL_ROW_SPLIT\|PANEL_DEFAULT_ROW_SPLIT\|PANEL_DEFAULT_WIDTH\|setRightPanelColWidth\|setRightPanelRowSplit\|flattenColumns\|columnsContain\|rightPanelColumnsForAgent\|RightPanelHandle\|standard-grid\|task-focus\|resetBySession\|panelReveal\|revealRightPanelTile\|TilePanel(Detail)?\b\|ROW_GROW_MS\|animate-tile-in" src scripts` → 완료 조건 0 · 제외 0(`docs/handoff/**` 이력은 `app/` 밖) | 쓰지 않는 그리드·세션 상태가 테스트·mock에 남아 다음 변경이 그 위에 쌓인다 |
| R-14 / VP-20 · **EP-10** | A1~A9 | 7자리 — ① `ArtifactCards.tsx:115` 클릭(세션 key 고정) ② `artifactViewerStore.ts:109` 결과 → 대상 세션 활성 검사 → `navigate(artifact)` ③ `artifactViewerStore.ts:142` 취소 ④ `TilePanel.tsx:146` 세션 변경 취소(→ `switchSession`으로 이동) ⑤ `TilePanel.tsx:65` 검색 시 확대 뷰어 닫기(→ 프레임) ⑥ `ArtifactViewer.tsx:50` 닫기(→ `close`) ⑦ `ArtifactViewer.tsx:128` 닫기 버튼(→ `close`) | `rg -n "openArtifactViewer\(\|closeArtifactViewer\(" src/renderer/src --glob '!*.test.*'` → 10 · 제외 3: `useArtifactCatalogViewer.tsx:39,43,51`(카탈로그 화면 — 비범위) | 늦은 결과가 다른 세션 패널을 열거나 실패가 빈 패널을 만든다 |

- **선언 경계(ΔV2 추가)**: 산출물 카탈로그 화면의 뷰어 열기·닫기(EP-10 제외 3) · 기억 화면의 재시작 뒤 유지(E8).
- 규칙 칸 ↔ 입력: AC4′ (i)~(v) → VP-04′ 입력 5 · D-013 E1~E8 → VP-03′ 입력 8 · D-014 A1~A9 → VP-20 입력 9 · AC2′ 네 쌍 → VP-02′ 입력 4.

### 20-H. 0331과 공통 동작 대조

| 대상 | 0332 문장 | 0331 문장 | 판정 |
|---|---|---|---|
| 패널 폭 변화 중 transcript | EP-7 — 같은 프레임 재배치 · 하단·읽던 글줄 유지 | §20-E M4 — 유지는 M3 즉시 보정 | 일치 |
| 깊이 전환 | EP-8 — 패널 안 전환 | M5 — transcript 영향 0 | 일치 |
| 산출물 실패 | A5 — 패널 변화 없음 | AC13 — 실패 안내 · 공간 0(0242 D-014) | 일치 |
| 렌더러 예산 | §10-A — 0324 50ms | AC14 — `longtask` 0 | 일치 |

## 21. ΔV3 — PR #656 2차 리뷰 보완

**판정: 2차 리뷰의 0332 규칙 2건을 채택했다 — 새 결정 없이 D-011·D-014를 검증 행과 규칙 칸에 맞춘 정정이다.** 기준은 `09d8b2ae`.

| 리뷰 지적 | 판정 | 반영 |
|---|---|---|
| `VP-01`의 누락 기본값 “false·360”이 D-011(Work 360·Code 520)과 다르다 | 채택 — plan 내부 불일치 | VP-01′ |
| 일반 `navigate(X)`가 닫힌 패널을 `[X]`로 여는 규칙(EP-4 ①)에 산출물 성공(A2) 예외가 없다 | 채택 — 규칙 칸이 §20-E A2보다 좁았다 | EP-4″ ⑨ · VP-20′ |

| Pair | left ↔ right | requiredness | 직접 evidence oracle (자리별 좌표) | 선택적 적대 증거 | §10 |
|---|---|---|---|---|---|
| VP-01′ (CHANGED — VP-01 대체) → ΔV12 VP-01″(§31-D) | R-01 ↔ AT-01 | REQUIRED | `rightPanelStore.test.ts` `AC1 open state survives session switches`(A 열기→B 열림 · B 닫기→A 닫힘) · `TweakProvider.store.test.ts` `AC1 persists rightPanelOpen and widths` · `main/infra/settings-store.test.ts` `AC1 settings defaults and bounds` — 입력: 키 누락 → `rightPanelOpen = false`·`rightPanelWidths = { work: 360, code: 520 }` · `work`만 있음 → `code = 520` · 범위 밖(100·2000) → 그 필드 기본값 | required — store가 세션 키별로 값을 다시 갖게 한 변이(A/B 교차 입력 red) · `code` 기본을 360으로 바꾼 변이(누락 입력 red) | EP-1′(6) |
| VP-20′ (CHANGED — VP-20 확장) | R-14 ↔ AT-14 | REQUIRED | VP-20 좌표 + `rightPanelStack.test.ts` `AC14 A2 opens a closed panel with the tile beneath the artifact` — 닫힘에서 산출물 성공 → 스택 = [기억 타일(있음) ∨ 기본 타일(없음), 산출물] · 뒤로 → 아래 타일 표시(패널 열린 채) · 일반 타일 `navigate(X)`는 닫힘에서 [X] 그대로 | required — 산출물 예외 분기 제거 변이(스택 [산출물] → 뒤로 시 빈 패널, red) | EP-4″ |

| V node / pair | 계약 | 언제 강제 (자리 목록 = 분모) | 자리 검색 명령 · 제외 줄 | 실패 의미 |
|---|---|---|---|---|
| MD-01 / VP-03′·VP-06·VP-20′ · **EP-4″**(EP-4′ 대체) | EP-4′ 8분기 + ⑨ **산출물 성공 예외**: 패널이 닫혀 있고 대상이 산출물 층이면 `navigate(artifact)` = [기억 타일 ∨ 기본 타일, 산출물]로 연다(①의 [X] 규칙 대신). 패널이 열려 있으면 ③·④(pop-to·push) 그대로. 기억 갱신(⑧)은 하지 않는다 — 산출물 층은 기억 대상이 아니다 | 9자리 — EP-4′ ①~⑧ + ⑨ 산출물 예외 분기 | 신규 파일 — 구현자가 분기 대응표 고정(EP-4와 같은 방식, 분기 수 9) | 닫힌 패널에서 산출물을 열고 뒤로 가면 빈 패널이 되거나 산출물이 기억을 덮는다 |

- 규칙 칸 ↔ 입력: EP-4″ ⑨(닫힘·열림 2갈래) → VP-20′ 입력 3(닫힘+기억 · 닫힘+기억 없음 · 일반 타일 대조) · VP-01′ 기본값 3갈래 → 입력 3.

## 22. AC13 재구현 계획 — 긴 대화에서 패널 조작의 50ms 예산

**기존 계약의 이행 결함이다.** D-009·010 및 §10-A가 요구하는 일반·축소 모션의 동시 재배치와 렌더러 장기 작업 0건을 그대로 적용한다. 새 제품 결정·AC·V pair는 0개이며 유효 V는 V1 + ΔV1~ΔV3, AC 분모는 14다. 아래 행 높이 처리와 검증 순서는 남은 §10-A를 닫기 위한 기술 보완이다. 직전 구현 보고와 검증 횟수를 보존한다.

### 22-A. 최신 실패와 원인 범위

| 근거 | 관측 | 이번 구현에서 판별할 것 |
|---|---|---|
| `98381394` 기준 r1 통합 실기 | 일반·축소 각 64/65. 130건 중 128건, 표면 66/66. 일반 폭 저장 113ms, Work 전환 86ms, 세션 교체 93·172·67·127ms. 축소 읽기 위치 변경 74ms, Code→Work 82ms | 두 `long-task-observation`만 실패. `operations`에는 시작 조작, `phases`에는 한 작업과 겹친 조작 전부가 들어간다 |
| `769f74be` 일반 모션 CDP 1회 | 장기 작업 6건 총 384ms. React ref → TanStack `measureElement` → `TranscriptViewport.measureElement` → 행 DOMRect의 자기 시간 표본 합 97.8ms. 79ms 교체 중 이 경로 32ms, 같은 작업의 Chromium Layout 26ms가 겹쳤다 | 여섯 작업 안에서 계측기 자체 DOMRect의 V8 표본은 0. 이 프로파일의 읽기 구간에서는 장기 작업이 없었다. 74ms 읽기 작업 및 나머지 렌더 비용은 별도 귀속 대상이다 |
| 현재 제품 경로 | `ChatTile` → Claude/OpenCode `Timeline` → `TranscriptViewport` → 행 ref. TanStack은 observer 등록 뒤 최초 ref에서 entry 없이 동기 측정을 호출할 수 있다. RO 통지는 같은 콜백에 entry를 준다 | 이미 등록된 같은 DOM의 warm 높이를 재사용하고, 한 계산 안에서 읽은 행 rect도 재사용한다. 남은 cold 읽기·보정 중 읽기·cache/observer 불일치를 나눠 센다 |

0332는 긴 대화가 열린 상태의 패널·세션·읽기 조작을 판정한다. 0331 AC14′는 본문 열기부터 워커·최종 서식·선택 복사까지 B1~B5 × 두 하네스 × 3회, 총 30회의 별도 게이트다. 공유 뷰포트 변경은 0331의 글줄·이력·선택 회귀로 확인하고 각 게이트 결과는 해당 handoff에 기록한다.

### 22-B. 변경할 제품 경로와 자리 검산

| 단계 | 동기 레이아웃을 줄이는 방법 | 보존·복구 경로 |
|---|---|---|
| 1. 실제 ref의 비용 분류 | 계측용 실행에서 동기 ref와 RO entry, cold/warm, 같은 노드 등록 여부, 보정 여부, 가시 범위 안/밖별 호출 수를 기록한다. 행 높이 읽기·행/스크롤러 top 읽기·앵커 restore를 구별한다. 동일한 세션 교체에서 레이아웃 읽기와 TanStack `resizeItem` 쓰기가 교차하는지 trace로 대조한다 | 계측 전용 카운터를 끈 제품 번들로 최종 판정한다. 현재 프로파일은 콜백을 식별하며 그 안의 cold 분기 비율까지 확정하지 않는다 |
| 2. 등록된 행부터 처리 | 기존 warm 경로를 유지한다. cold 행 중 observer 등록과 현재 key/DOM·가시 범위가 확인된 **화면 아래 overscan 행**부터 최초 실측을 RO의 `borderBoxSize`로 모을 수 있는지 검증한다. 이 경우에만 기존 `estimateSize`를 잠시 반환하고 첫 실제 높이가 오면 해당 key와 virtualizer에 반영한다 | 잠정 크기를 실제 높이 캐시에 쓰지 않는다. 가시 행·범위 미확정·읽기 앵커·검색 이동·하단 고정·복원 보정 중인 행과 관찰 불가/노드 교체는 정확한 현행 측정 경로를 사용한다. 등록 확인에는 public `range`·기존 observer 소유 관계를 사용한다 |
| 3. 필요한 실제 측정 모으기 | 2단계 뒤에도 가시 cold/보정 ref의 강제 Layout이 지배하면, 같은 레이아웃에서 읽을 수 있는 **현재 마운트된** 행의 실제 border-box를 먼저 모으고 좌표·스크롤 쓰기를 그 뒤에 적용하는 방안을 비교한다. 같은 패스에서는 이미 읽은 행 rect와 공유 스크롤러 rect를 재사용한다 | 폭·DOM/key·세션·스크롤 위치나 행 내용이 변한 뒤 오래된 rect를 재사용하지 않는다. 형제 행 측정 전후에 앵커 이동·재렌더가 발생하면 무효화한다. 읽던 글줄이나 하단이 한 프레임이라도 밀리면 해당 최적화를 폐기한다 |
| 4. 남은 비용 | 조작별 longtask가 남으면 다음 캡처에서 같은 작업의 스택을 귀속시킨 뒤 해당 제품 소유자를 수정한다. 행 측정이 줄어든 비율과 실제 50ms 초과 개수는 따로 기록한다 | 긴 작업을 측정 창 밖으로 보내거나 읽기/폭/세션 시나리오를 줄여 종료하지 않는다. 전체 대화·과거 세션을 미리 마운트하거나 측정치를 영구 저장하지 않는다 |

제품 경계는 공통 행 높이 콜백·가상 목록 반영·앵커 보정과 두 Timeline의 기존 소비처다. Claude는 뷰포트 내부 크기 캐시, OpenCode는 세션별 `state.sizes`를 공급한다. 패널 스택·설정/IPC·서피스 CSS·TanStack 패키지 수정과 INDEX의 0326 네이티브 선택 후보는 이번 기술 변경의 대상 밖이다.

**자리 검색.** 아래 명령은 저장소 루트에서 실행한다. `98381394` 기준 검색 16줄, 운반 후보 15, 목록 14, 제외 2, 미분류 0, 목록에만 있는 범위 0이다. 153은 prop 타입, 914는 별도 헤더 observer라 제외한다. 이를 §10-A의 행 높이 경로에 대한 기술 census로 사용한다.

```sh
vp=app/src/renderer/src/features/chat/components/transcript/TranscriptViewport.tsx
oc=app/src/renderer/src/features/chat/harnesses/opencode/transcript/Timeline.tsx
pattern='sizeCache|elementsCache|borderBoxSize|rect = element\.getBoundingClientRect|rect \?\? element\.getBoundingClientRect|scrollRef\.current\.getBoundingClientRect|ref=\{virtualizer\.measureElement\}'
node .agents/skills/handoff-verify/scripts/site_census.mjs \
  --search "rg -n -H '$pattern' $vp $oc" \
  --sites "$vp:210-232,$vp:397-399,$vp:578-588,$vp:592-598,$vp:615-616,$vp:642,$vp:1106,$oc:144" \
  --excluded "$vp:153,$vp:914"
```

설치된 `@tanstack/virtual-core/src/index.ts`에서 ref 등록→동기 호출은 1512~1523, RO entry 전달은 495다. 제품 구현의 새 분기가 생기면 위 검색과 개별 변이 목록을 구현 보고에서 실제 자리로 다시 맞춘다.

### 22-C. 기존 pair의 증거와 회귀 입력

| 기존 pair | 직접 oracle와 입력 | 소거·치환 시 기대하는 실패 |
|---|---|---|
| VP-19 / AC13·EP-9·§10-A (ΔV5에서 VP-19′로 대체 — 예산 단언은 §24) | `check-right-panel.mjs`의 두 `long-task-observation` 모두 durations 빈 배열. `check-right-panel.test.mjs`는 예산 실패, 브라우저 오류, 한 모드에서 빠진 측정을 거부한다. 20개 소유자·33개 표면의 기존 단독 변이 기록 유지 | 한 모드의 관측 창에 장기 작업을 한 번 발생시키면 해당 행 `ok:false`와 전체 exit 1이 나온다. 기존 probe의 각 조작·윈도·프레임 표본 삭제를 허용하지 않는다 |
| VP-17 / AC11·EP-7, VP-18 / AC12·EP-8 | `pairedWidth-*`, `depth-*`: 같은 프레임의 공통 경계/host 오차 ≤1px, 같은 글·블록의 읽기 이동 및 하단 ≤2px. 일반 중간값·실측 중 반전, 축소 즉시 도달, 도착 층 단독 조작, native drag와 세션 교체 | 기존 host 폭 고정·스냅 변이에서 경계 또는 중간 프레임 검사 red. Chrome 실기에서 읽는 위치, 하단, 역전 중 출발·도착 상태를 따로 확인 |
| VP-17·19의 제품 하위 경로 | `TranscriptViewport.prepend.test.ts`의 실제 TanStack ref→observer에서 warm 52→RO 69, DOMRect 0회. 가시 cold(pin) 실측 71, 호출 1회를 유지한다. 새 경로는 cold overscan에서 추정값과 다른 RO 실측값, 가변 폭, 동일 key 재마운트 및 늦은 이전 노드 통지를 입력한다 | cold 잠정값을 캐시에 실제값처럼 쓰기, 첫 RO 갱신 누락, 등록/노드 검사 제거를 각각 검출한다. observer 부재·누락 border-box, active anchor/복원, pin과 읽는 위치에서 강제 추정값을 쓰는 변이가 정확한 치수·초점·글줄 검사에서 실패해야 한다 |

### 22-D. 측정 창·순서·READY

1. **기준선과 수정 전후**에 동일 fixture·viewport·배율·일반/축소 설정의 Electron을 사용한다. `long-history-selection`의 Claude 대화는 60쌍(120개 메시지)이다. 매 모드는 새 페이지를 로드해 폰트 준비와 12 rAF 후 관측을 시작한다. cold는 해당 key의 실측 높이가 없는 첫 부착, warm은 같은 key 높이가 남아 있는 재부착으로 재현한다.
2. **제품 경로를 먼저 검증**한다. cold/warm·fallback·RO 갱신 단위 테스트, 기존 `TranscriptViewport.prepend/reopen/harness`의 선택·앵커·가상 범위, Code/Work 및 Claude/OpenCode 실제 화면을 대조한다. 폭 전환 중 줄바꿈, 읽는 도중 세션 교체, 다시 열기, 뒤로·Escape·원점 초점과 키보드/포인터 폭 조절을 확인한다.
3. **50ms 관측 창**은 `scripts/right-panel/probe.tsx`의 `position-bottom`부터 시작한다. 열기/깊이/닫기/폭 반전, 키보드 폭 저장, Work↔Code, 읽기 위치·대상 선택·닫기·검산·diff 재열기, 다섯 방향의 실제 세션 교체와 setup 이후에 `takeRecords()`하고 종료한다. 원래 포함된 setup 또는 조작과 겹치는 장기 작업도 계수한다. A1~A9·표면 측정, CDP 실제 drag·폭 clamp/동일 폭·창 재기동은 이어지는 고유 동작 검증이다.
4. **최종 판정**은 `app/`에서 `xvfb-run -a node scripts/check-right-panel.mjs`를 실행한다. 모드당 65 = 패널 기능 22 + 산출물 9 + 표면 33 + 예산 1, 총 130개를 모두 확인한다. 33개 표면 × 두 모드 = 66/66은 그 130건에 포함된다. 일반·축소 각각 50ms 이상 renderer 작업 0건, 130/130, exit 0이 완료 조건이다. 한 모드나 한 표면 실패도 기록하고 exit 3이면 실기 미판정으로 남긴다.
5. **운영 게이트**는 §19와 `app/AGENTS.md`를 따른다. 테스트·lint·typecheck·가드 5종·빌드·호스트/preload smoke를 통과시킨 뒤 통합 Chromium 실행의 SHA, 머신/동시 부하, 모드별 counts·최대·구간을 함께 기록한다. CDP 프로파일·부분 재실행·Node micro 측정은 원인 분석 자료다.

재검토 결과 D-001~015와 기존 AC·pair·검증자 기록의 변경은 0건이다. 기준선의 128개 기능 관측을 보존하고 예산 2건을 닫을 다음 주체는 Codex다.

## 23. ΔV4 — 0331~0333 사용자 실측: 백그라운드 상세의 뒤로 가기

**판정: 현재 결함이다 — 깊이 > 1에서 백그라운드 상세를 열면 패널 뒤로 버튼과 타일 안 목록 복귀 버튼이 함께 렌더된다(D-004 "뒤로 = pop" · AC6 "뒤로 버튼은 깊이 > 1에서만" 미충족).** 사용자 답 “들어온 순서대로”에 따라 상세 선택을 스택 층으로 통일한다(D-016). 기준 트리 `c052c301`. transcript 4건은 [0331 §23](../0331-transcript-feedback-followup/plan.md)이 받는다.

### 23-A. 요구 원문 ↔ 원인

| 사용자 원문 (2026-11-27) | 관측 | 원인 |
|---|---|---|
| “우측 패널에서 '계획'이 열린 상태에서 어시스턴트 메시지에 렌더링 된 백그라운드 작업 카드를 눌렀을 때, 우측패널 헤더에서 뒤로 가기 버튼이 2개가 렌더링 되는 버그 발견.” | 카드 클릭 → `chatStore.ts:3150` `openSubagentTask` → `panelActions.tile('subagent')`로 스택 [plan, subagent] + 선택 설정(`:3171`). 머리는 `RightPanelTile.tsx:72` `<PanelBackButton />`(깊이 2라 표시) 뒤에 `headerContent` = `SubAgentTileContent.tsx:45-50` 정본 머리의 자체 뒤로(선택이 있으면 표시) | 0332가 Work 작업 상세는 층으로 옮기고 자체 뒤로를 `!nav`로 숨겼지만(`TaskPanelContent.tsx:104`) 백그라운드·서브에이전트 상세는 세션 선택 상태로 남겼다. 같은 꼴: `LegacySubAgentTile.tsx:95` · `opencode/rightpanel/tiles.tsx:147` |

### 23-B. 제품 계약과 AC15

| 시작 스택 | 사용자 행동 | 결과 스택 | 머리의 뒤로 버튼 |
|---|---|---|---|
| [plan] | transcript 백그라운드 카드 클릭 | [plan, 상세] | 1개 → 뒤로 = [plan] |
| 닫힘 | transcript 카드 클릭 | [기억 타일 ∨ 기본 타일, 상세] | 1개 → 뒤로 = 아래 타일 |
| [subagent] (메뉴로 연 목록) | 목록 항목 클릭 | [subagent, 상세] | 1개 → 뒤로 = 목록 |
| [plan, subagent] | 항목 클릭 → 뒤로 → 뒤로 | [plan, subagent, 상세] → [plan, subagent] → [plan] | 1 → 1 → 0 |
| [.., 상세(A)] | 같은 화면에서 다른 항목 B 진입 | [.., 상세(B)] (같은 층 교체 — `navigateStack` 기존 규칙) | 1개 |
| [.., 상세(A)] | A가 목록에서 사라짐(완료 정리 등) | 상세 층 pop | 깊이에 따름 |

**AC15** (NEW): 위 표의 모든 행에서 결과 스택이 표와 같고, 활성 층 머리의 뒤로 버튼 수 = (깊이 > 1 ? 1 : 0)이다. Claude 정본(`CanonicalSubAgentHeader`)·구 모델(`LegacySubAgentHeader`)·OpenCode(`OpenCodeAgentHeader`) 세 머리 모두에서 타일 안 목록 복귀 버튼 렌더 0. 뒤로·Escape는 기존 pop(AC6)이며 초점은 진입 원점으로 돌아간다(D-008). 검증: 렌더 단위로 실제 `RightPanelFrame`·타일·store를 쓴다. **AC 분모 14 → 15.**

### 23-C. V 변경 (ΔV4)

- 기준 V: 0332 V1 + ΔV1~ΔV3(§21) · 기준 트리 `c052c301`. 변경이 시작되는 수준: R — 이후 verify 2회 동안 아래 NEW·CHANGED 범위에서 확장 창이 다시 열린다.
- `SUPERSEDED` 이관: 없음. `entrypoints.interaction.test.ts` `opens the exact Claude subagent from the %s`의 구 기대(스택 `[{ kind: 'tile', id: 'subagent' }]`)는 새 기대로 고친다 — 구 기대 유지는 이행 결함이다.

| Node | 레벨 | 계약 | provenance | 기준선 출처 |
|---|---|---|---|---|
| R-15 · AT-15 | R · AT | §23-B AC15 | NEW | — |
| AR-02 | AR | 진입점 ↔ 전역 store ↔ 프레임 — 백그라운드·서브에이전트 진입이 상세 층을 push | CHANGED | V1 AR-02 |
| MD-01 | MD | 스택 리듀서 — 닫힌 패널 예외(EP-4″ ⑨)를 상세 층에도 적용 | CHANGED | ΔV3 EP-4″ |
| MD-04 | MD | 상세 선택 = 층 — 선택 항목은 활성 층에서 얻고, pop = 선택 해제, 항목 사라짐 = pop | NEW | — |
| R-06 · AT-06 | R · AT | 한 화면·뒤로는 깊이 > 1에서만 | INHERITED | V1 |
| R-08 · AT-08 | R · AT | 진입점 전수 스택 규칙 | INHERITED | V1 |
| R-12 · AT-12 | R · AT | 깊이 전환 모션 | INHERITED | ΔV1 |

| Pair | left ↔ right | requiredness | production path | 직접 evidence oracle (자리별 좌표) | 선택적 적대 증거 | §10 |
|---|---|---|---|---|---|---|
| VP-22 | R-15 ↔ AT-15 | REQUIRED | 카드·목록 → store → `RightPanelFrame` → 타일 머리 | 새 `backgroundDetail.render.test.ts`(실제 프레임·타일·store) `AC15 shows one back button at depth two for each background header`(정본·구 모델·OpenCode × 깊이 1·2 → 뒤로 수 0·1, 목록 복귀 버튼 0) · `AC15 walks back in entry order`(표의 4행 순서) | required — 세 머리 중 하나에 자체 뒤로를 되살린 변이(그 머리 깊이 2에서 2개, red) — 머리마다 1개 | EP-11 A |
| VP-23 | AR-02 ↔ IT-02 | REQUIRED (CHANGED — VP-12 연장) | 진입점 → store → 프레임 | `entrypoints.interaction.test.ts` 고침 `opens the exact Claude subagent from the %s`(시작 [plan] → [plan, 상세(키)]) · 새 `AC15 opens the OpenCode subagent card as a detail layer` · 새 `AC15 pushes a detail from each list` | not selected | EP-11 B |
| VP-24 | MD-04 ↔ UT-04 | REQUIRED | 층 → 선택 항목 | 새 `backgroundDetail.render.test.ts` `AC15 reads the selection from the detail layer`(정본 호출·작업, 구 모델 `toolUseId`, OpenCode id) · `AC15 pops a disappeared background detail`(구 모델 완료 정리 · 정본 항목 제거) | not selected | EP-11 B |
| VP-13′ | MD-01 ↔ UT-01 | REQUIRED (CHANGED) | `navigateStack` | `rightPanelStack.test.ts` 새 `AC15 a closed panel opens a background detail above its root tile`(닫힘+기억 → [기억, 상세] · 닫힘+기억 없음 → [기본, 상세] · 열림 → push · 같은 상세 층 → 교체) | required — 상세 예외 분기 제거 변이(닫힘 입력에서 [상세]만, red) | EP-4″ ⑨′ |
| VP-25 | R-06 ↔ AT-06 | REGRESSION | 스택·머리 | 기존 AC6 좌표 재실행 | not selected | 0 — 규칙 비변경 |
| VP-26 | R-08 ↔ AT-08 | REGRESSION | 진입점 | 기존 EP-2 17자리 좌표 재실행(백그라운드 외 진입) | not selected | EP-2(비변경) |
| VP-27 | R-12 ↔ AT-12 | REGRESSION | 프레임 깊이 전환 | `check-right-panel.mjs` 기존 `depthMotion` 재실행 — 상세 push도 같은 프레임 전환을 지난다 | not selected | EP-8(비변경) |

### 23-D. §10 추가 행

검색은 저장소 루트에서 실행하고 `site_census.mjs`로 미분류 0을 확인했다(2026-11-27, `c052c301`).

**EP-11 A · 머리의 뒤로 버튼 (D-016 · VP-22).** 검색 `rg -nH 'leadingIcon="arrowL"|<PanelBackButton' app/src/renderer/src/features/chat/harnesses -g '!*.test.*'` → 9줄 · 자리 8 · 제외 1(`claude/composer/QuestionCard.tsx:223` 컴포저 질문 단계 뒤로 — 패널 밖).

| 자리 (`harnesses/` 기준) | 규칙 | 입력 → 좌표 |
|---|---|---|
| `claude/rightpanel/SubAgentTileContent.tsx:49` · `claude/rightpanel/LegacySubAgentTile.tsx:95` · `opencode/rightpanel/tiles.tsx:147` | 타일 안 목록 복귀 버튼을 없앤다 — 제목만 남는다 | 선택 있음 × 깊이 1·2 → VP-22 머리별 |
| `common/rightpanel/PanelBackButton.tsx:13` | 유일한 뒤로 — `canGoBack`(깊이 > 1·활성 층)일 때만 | 깊이 1·2 → VP-22 |
| `common/rightpanel/RightPanelTile.tsx:62`·`:72` · `common/rightpanel/ArtifactViewer.tsx:58` | 각 머리에 패널 뒤로 1개(기존) | 개요 머리 · 일반 머리 · 산출물 머리 → VP-22 · 기존 AC6 |
| `common/rightpanel/TaskPanelContent.tsx:104` | 프레임 밖(`nav` 없음)에서만 — 프레임 안 렌더 0(기존) | `nav` 있음·없음 → 기존 `returns to the overview from the standalone task detail back button` |

**EP-11 B · 상세 선택 진입·해제 (D-016 · VP-23·24).** 검색 `rg -nH 'selectBackgroundItem\(|selectSubagentTask\(|openSubagentTask\(' app/src/renderer/src -g '!*.test.*' -g '!*.testfixture.*'` → 14줄 · 자리 13 · 제외 1(`store/backgroundStore.ts:130` 정의).

| 자리 (`features/chat/` 기준) | 규칙 | 입력 → 좌표 |
|---|---|---|
| `harnesses/claude/transcript/tool-bodies/AgentTaskBody.tsx:48` · `harnesses/common/transcript/SubagentNoticeRow.tsx:57` · `harnesses/common/transcript/AgentTaskRow.tsx:91` · `harnesses/opencode/transcript/ToolCard.tsx:72` | transcript 진입 → `openSubagentTask` | 진입점 4 × 시작 [plan] → VP-23 |
| `store/chatStore.ts:3171` | `openSubagentTask` — 상세 층 push(닫힘이면 ⑨′)와 선택을 같은 시점에 | 열림 · 닫힘+기억 · 닫힘+기억 없음 → VP-23 · VP-13′ |
| `harnesses/claude/rightpanel/CanonicalBackgroundContent.tsx:135`·`:150` · `harnesses/claude/rightpanel/LegacySubAgentTile.tsx:223` · `harnesses/opencode/rightpanel/tiles.tsx:129` | 목록 항목 → 상세 층 push | 목록 3종 → VP-23 `pushes a detail from each list` |
| `harnesses/claude/rightpanel/LegacySubAgentTile.tsx:96` · `harnesses/claude/rightpanel/SubAgentTileContent.tsx:50` · `harnesses/opencode/rightpanel/tiles.tsx:151` | 타일 안 해제 동작 제거 — 해제는 층 pop | 뒤로 1회 → 선택 없음 → VP-24 |
| `harnesses/claude/rightpanel/LegacySubAgentTile.tsx:191` | 선택 항목이 사라지면 상세 층 pop | 완료 정리 → VP-24 `pops a disappeared background detail` |

**EP-4″ ⑨′ (MD-01 · VP-13′, EP-4″ ⑨ 확장).** `lib/rightPanelStack.ts:61` `if (!stack.length && entry.kind === 'artifact') return [root, entry]` — 닫힌 패널 예외를 백그라운드·서브에이전트 상세 층(`kind: 'detail'`, `selection.id === 'subagent'`)에도 적용한다. 자리 1.

- 규칙 칸 ↔ 입력 1:1: EP-11 A 4행 → 입력 2·2·3·2 · EP-11 B 5행 → 입력 4·3·3·1·1 · ⑨′ → 입력 4.
- **선언 경계** — `process` 상세(셸 프로세스 타일)는 검색에 자체 뒤로가 없어 이번 계약 밖이다. 상세 층 전환 모션은 기존 프레임 전환을 그대로 쓰며 VP-27 회귀로만 본다.

### 23-E. 구현 인계

- 순서: VP-13′(리듀서) → MD-04 선택 원천 → 진입·해제 13자리 → 머리 3곳의 자체 뒤로 제거 → VP-22~27.
- 운영 gate: §7-A의 app subtree gate 전부 + `xvfb-run -a node scripts/check-right-panel.mjs`(VP-27 · 기존 lifecycle). §22 AC13 재구현과 같은 통합 SHA에서 측정한다.
- 다음 주체는 Codex(r1.3)다. 이 설계 턴은 독립 검증 횟수(0)와 라운드(1)를 바꾸지 않는다.

## 24. ΔV5 — 50ms 예산 이연 (사용자 결정)

**판정: 사용자 결정 변경이다 — AC13의 렌더러 50ms 예산은 이 handoff에서 판정하지 않고, 휠 처리·컴포지터 렌더링 전환 뒤 새 handoff에서 다시 시도한다.** 가시 전환의 소유자별 열거·순간 교체 제거(§10-A)와 패널 기능·산출물·표면 관측은 그대로다. 새 구현 의무는 0이다 — 규범 변경만이고 구현 턴 없이 verify로 간다. 기준 트리는 r1.3 구현(좌표 — 검증자 기입)이다.

### 24-A. 요구 원문 ↔ 이관 기준선

| 사용자 원문 (2026-11-28~29) | 이 절의 처리 |
|---|---|
| “추후 렌더러가 repaint를 수행하는 케이스를 없앨것이다. Main thread에 의한 repaint 요소를 제거하고 마우스휠에 의한 이벤트 렌더링 요소를 제거할 것이다. 컴포지터 렌더링 스레드에 의해서만 다시 그리기가 수행되도록 css 요소도 변경할 것이다.” | 새 handoff의 방향 — 이 handoff 비범위 |
| “331 332에서 만족하지 못하는 부분은 추후 휠처리및 컴포지터 렌더링으로 전환 후 다시 시도하겠다. Plan및 index에 업데이트하라” | D-017 · AC13′ · INDEX `## 새 handoff 후보` 0332 행 |

이관 기준선은 r1.3 `check-right-panel.mjs` 기록이다 — 130건 중 129 · 일반 모션 장기 작업 1건 52ms · 축소 0건. 그 1건은 `resize-persistence`(키보드 폭 저장)에서 시작해 `mode-width-work`(Code→Work, 폭 360)까지 걸친다. 이 검사는 작업 길이만 남기고 LoAF·트레이스를 남기지 않아 원인(폭 전환의 프레임별 레이아웃인지, 모드 전환의 렌더·레이아웃인지)은 미분해다 — 새 handoff가 먼저 잰다.

### 24-B. 결정과 AC

D-017은 §3 Decision Ledger에 있다.

**AC13′** (CHANGED — AC13 대체): 앱 전체의 가시 상태 전환을 소유자별로 열거하고 공통·개별 구현에서 순간 교체되는 경로가 없다 — §10-A 적용표의 경로별 동작과 실제 표시 증거가 맞는다(열린 항목을 둔 채 완료로 판정하지 않는다, R-13 그대로). `check-right-panel.mjs`는 두 모드 × 65 측정을 모두 내고, `long-task-observation` 2건을 뺀 128건이 `ok`다. `long-task-observation`은 모드마다 1건씩 `durations`를 기록하고 판정하지 않는다.

| 항목 | 값 |
|---|---|
| 검증 수단 | `cd app && xvfb-run -a node scripts/check-right-panel.mjs > panel.log` → 저장소 루트에서 `node docs/handoff/0332-right-panel-global-depth/evidence/dv5/judge-without-budget.mjs app/panel.log` → `ok:true`·exit 0. §10-A 소유자·표면 좌표는 VP-19 그대로 |
| 판정 도구 | 바뀌지 않은 `passesRightPanel`(`check-right-panel.mjs`)에 `long-task-observation` 두 행만 `ok`로 받아들인 사본을 넣는다. 그 행이 모드마다 정확히 1건이고 `durations`가 양의 유한 수 배열인지는 도구가 따로 본다 |
| `check-right-panel.mjs` 종료 코드 | 판정이 아니다 — 장기 작업이 남으면 1이다. exit 3(Electron 없음)은 미판정이다 |
| 프로덕션 도달 경로 | AC13과 같다 — 페이지·셸 → 공통 UI 또는 기능 컴포넌트 |

- §22-D 4의 완료 조건 "일반·축소 각각 50ms 이상 renderer 작업 0건, 130/130, exit 0"은 위 판정으로 대체된다. §22-B의 행 높이 경로 변경(구현됨)은 그대로다.
- AC 분모는 15 그대로다(AC13 → AC13′).

### 24-C. V 변경 (ΔV5)

- 기준 V: 0332 V1 + ΔV1~ΔV4. 변경 수준: R — 이후 verify 2회 동안 R-13·AT-13 범위에서 확장 창이 다시 열린다.
- `SUPERSEDED` 이관: VP-19 → VP-19′. §10-A 소유자·표면 좌표와 20개 소유자·33개 표면 단독 변이 기록은 그대로 옮긴다. 빠진 단언(두 `long-task-observation`의 `durations` 빈 배열)은 INDEX `## 새 handoff 후보` 0332 행으로 간다.

| Node | 레벨 | 계약 | provenance | 기준선 출처 |
|---|---|---|---|---|
| R-13 · AT-13 | R · AT | AC13′ — 가시 전환 소유자별 적용, 장기 작업은 관측 | CHANGED | ΔV1 §7·§10-A · §22 |

| Pair | left ↔ right | requiredness | production path | 직접 evidence oracle | 선택적 적대 증거 | §10 |
|---|---|---|---|---|---|---|
| VP-19′ | R-13 ↔ AT-13 | REQUIRED (CHANGED — VP-19 대체) | 각 화면 진입 → 공통 또는 기능 소유 뷰 → `check-right-panel.mjs` 기록 → 판정 도구 | ① VP-19의 §10-A 소유자·표면 좌표 ② `check-right-panel.mjs` + `evidence/dv5/judge-without-budget.mjs` `ok:true` ③ `check-right-panel.test.mjs` `requires every measurement in both motion modes` | required — (a) 도구 민감도: `surface-toast-open` `ok:false` · 축소 모드 `long-task-observation` 누락 · `durations` 문자열 → 각각 `ok:false` (b) 원본과의 차: r1.3 기록에서 원본 `passesRightPanel` false · 도구 true(남은 것은 일반 모드 `durations:[52]`뿐) | EP-9(비변경) · EP-12 |

### 24-D. §10 EP-12 — 판정에서 빠지는 행과 대신하는 검사

검색 `rg -n -H 'long-task-observation' app/scripts/check-right-panel.mjs app/scripts/right-panel/probe.tsx docs/handoff/0332-right-panel-global-depth/evidence/dv5/judge-without-budget.mjs` → 7줄 · `site_census.mjs` 자리 5 · 제외 2(도구 `:7` 주석 · `:41` 오류 문구) · 미분류 0.

| 자리 | 규칙 | 직접 oracle |
|---|---|---|
| `probe.tsx:455~456` 행 `ok: longTasks.length === 0` | 판정에서 빠지는 유일한 조건(`durations`는 관측) | 24-C (b) — 원본 false · 도구 true |
| `check-right-panel.mjs:28` 필수 측정 이름 | 모드마다 그 행이 있어야 한다 — 유지 | 24-C (a) 축소 모드 누락 → red |
| 도구 `:32` 행 선택 · `:36` 모드당 1건 · `:48` 그 행만 `ok`로 받음 | 다른 행의 `ok:false`는 그대로 실패시킨다 | 24-C (a) 표면 실패 → red · `durations` 형식 오류 → red |

- **선언 경계** — ① 장기 작업 수·길이는 판정하지 않는다. 늘어도 이 handoff는 막지 않으며, 24-A 기준선이 새 handoff의 출발점이다. ② `check-right-panel.test.mjs` `propagates budget, measurement and browser failures`의 예산 부분은 스크립트 단위 시험으로 그대로 돈다(코드 불변) — AC13′ 판정에는 쓰지 않는다. ③ 장기 작업 원인 분해(LoAF·트레이스)는 이 검사가 남기지 않는다.

### 24-E. 인계

- 규범 변경만 — 구현 없음. 다음 주체는 Claude(verify)이고 INDEX 상태는 `impl/IMPL_DONE`이다. 이 설계 턴은 독립 검증 횟수(0)와 라운드(1)를 바꾸지 않는다.
- 운영 gate는 §7-A 그대로다 — ΔV5는 `app/` 코드를 바꾸지 않는다.
- 설계 턴 관측: r1.3 `check-right-panel.mjs` 기록 130건에 도구를 적용하면 `ok:true`다(원본 false). verify는 대상 커밋에서 다시 실행한다.

## 25. ΔV6 — 모든 우측 패널과 도구 카드·그룹의 공통 전환 (사용자 요구 보완)

**판정: 사용자 요구 보완이다 — 라우팅 페이지 우측 패널 3개와 transcript 도구 카드·그룹 5개가 순간 교체로 남아 있어 D-010·§10-A EP-9의 앱 전체 적용이 닫히지 않았다.** 사용자는 이것을 공통 항목으로 지정하라고 했다(D-018·D-019). 보류(2026-11-29 “0335 먼저”) 중인 handoff에 사용자 지시(2026-11-30)로 범위를 한정해 더한다 — verify 1의 PLAN_GAP D-2·D-3·BLOCKING D-1은 기존 보류대로 재개 때 닫는다(25-H 겹침 표). 기준 트리 `f886fb82`.

### 25-A. 요구 원문

| 사용자 원문 (2026-11-30) | 처리 |
|---|---|
| “오픈코드/클로드워크모드 transcript의 도구카그(그룹)에 대해 트랜지션(스무스 렌더링) 적용이 모두 되었는지?” (첫 턴) | 25-B 실측 → D-019 · AC19 |
| “트랜지션: 331/332 중 적절한 곳을 선택하여 handoff-plan/impl.” | D-020 |
| “또한 모든 우측패널은 트랜지션(스무스 렌더링) 되어야 함. 플러그인/아티팩트 등 라우팅 페이지의 우측패널도 모두 적용되어야 함. 공통 항목으로 지정하면 모든 파생 라우팅 페이지(+세션)에서 이런 수고를 할 필요가 없다.” | D-018 · AC16~AC18 |

### 25-B. 실측

| 대상 | 검색 | N | 의미 |
|---|---|---|---|
| 우측 패널 호스트 | `rg -n 'data-side-pane-host=' app/src/renderer/src -g '!*.test.*' -g '!*.testfixture.*'` | 4 | 라우팅 페이지 3(`ArtifactsView.tsx:97` · `ExtensionsCatalogView.tsx:117` · `SchedulesScreen.tsx:134`) + 세션 1(`ChatTile.tsx:118`) |
| 라우팅 페이지 패널 마운트 | 같은 세 파일의 `{viewer && (` · `{detail && selection.selectedId && (` · `{selected && (` | 3 | 조건부 마운트 — 열기·닫기·항목 교체가 순간이다. 세션 프레임만 `transition-[width,opacity]`(`RightPanelFrame.tsx:220`) |
| transcript 도구 펼침 | `rg -n 'aria-expanded=\{' app/src/renderer/src/features/chat/harnesses/claude/transcript app/src/renderer/src/features/chat/harnesses/opencode/transcript -g '!*.test.*'` | 7 | 전환 있음 2(Claude `ToolCard.tsx:177`·`ToolGroup.tsx:51`) · 순간 4(`WorkActivity.tsx:89`·`WorkToolTimeline.tsx:48`·OpenCode `ToolCard.tsx:69`·`ToolGroup.tsx:63`) · 도구 아님 1(OpenCode `AskExchange.tsx:19`) |
| Claude Code 그룹 | `ToolGroup.tsx:88~92` | 1 | 전환은 있으나 닫힌 뒤에도 본문이 마운트·포커스 가능(`inert` 없음) |

### 25-C. 결정과 AC

D-018~D-020은 §3 Decision Ledger에 있다. AC 분모 15 → 19.

| AC | 동작 기준 | 검증 수단 | 프로덕션 도달 경로 |
|---|---|---|---|
| AC16 | 라우팅 페이지 3곳에서 항목을 열면 패널 슬롯 폭이 0에서 패널 폭으로 200ms 전환되고(첫 프레임 0 → 다음 프레임 W), 닫으면 W→0으로 전환되는 동안 내용이 남아 있다가(`inert`) 전환 뒤 사라진다. 열린 채 다른 항목을 고르면 새 내용이 `animate-surface-in`으로 등장한다. 축소 모션은 즉시 최종 상태 | `SidePaneSlot.interaction.test.ts`(신규) · 페이지 3곳 렌더 테스트(신규 — 패널이 `[data-side-pane-slot]` 안에 있다) | 페이지 → `SidePaneHost` → `SidePaneSlot` |
| AC17 | 세션 `RightPanelFrame`의 열기·닫기·준비 프레임·축소 모션 동작이 공통 `useSidePaneOpenTransition`으로 옮겨진 뒤에도 같다 | `useSidePaneOpenTransition.test.ts`(신규 — 열기 2프레임·닫기·도중 반전·축소) · `rightPanelFrameState.test.ts` 회귀 · `check-right-panel.mjs`(Electron — CI·사람) | ChatTile → RightPanelFrame → 공통 훅 |
| AC18 | `data-side-pane-host`를 공통 호스트(`shared/ui/SidePaneHost.tsx`)와 세션(`ChatTile.tsx`) 밖에서 쓰면 테스트가 실패한다(fail-closed) — 새 라우팅 페이지는 호스트를 써야 통과 | `sidePaneHost.guard.test.ts`(신규 — 트리 스캔 + 일부러 만든 위반 문자열 red) | 소스 트리 |
| AC19 | 도구 카드·그룹 5곳(Claude Code 그룹 · Work 활동 · Work 도구 행 · OpenCode 도구 카드 · OpenCode 탐색 그룹)을 펴면 `[data-collapsible="open"]` 안에 본문이 있고, 접으면 `closing`(본문 유지·`inert`) → 전환 끝(`transitionend` 자기 요소 `grid-template-rows` · `transitioncancel` · 300ms 시한 중 먼저) 뒤 본문 해제·`closed`. 축소 모션은 즉시 해제 | `Collapsible.interaction.test.ts`(신규) + 컴포넌트 5곳 렌더 테스트 | 각 transcript 블록 → `Collapsible` |

### 25-D. V 변경 (ΔV6)

- 기준 V: 0332 V1 + ΔV1~ΔV5. 변경 수준: R — 이후 verify 2회 동안 R-16~R-19 범위에서 확장 창이 열린다.

| Node | 레벨 | 계약 | provenance | 기준선 출처 |
|---|---|---|---|---|
| R-16 · AT-16 | R · AT | AC16 라우팅 페이지 패널 전환 | NEW | D-018 |
| R-17 · AT-17 | R · AT | AC17 세션 프레임 공통 훅 | NEW | D-018 |
| R-18 · AT-18 | R · AT | AC18 호스트 가드 | NEW | D-018 |
| R-19 · AT-19 | R · AT | AC19 도구 카드·그룹 펼침 전환 | NEW | D-019 |
| MD-05 · UT-05 | MD · UT | `useSidePaneOpenTransition` 위상(닫힘·준비·열림·닫는 중) | NEW | `RightPanelFrame.tsx:113~134`에서 추출 |
| MD-06 · UT-06 | MD · UT | `Collapsible` 마운트·해제 규칙 | NEW | 0326 EP-16 규칙의 공통화 |
| R-11 · AT-11 | R · AT | 세션 프레임과 transcript 동시 재배치 | INHERITED | ΔV1 |

| Pair | left ↔ right | requiredness | production path | 직접 evidence oracle | 선택적 적대 증거 | §10 |
|---|---|---|---|---|---|---|
| VP-28 | R-16 ↔ AT-16 | REQUIRED | 페이지 → SidePaneHost → SidePaneSlot → 패널 | AC16 좌표 | required — 페이지 하나를 옛 조건부 마운트로 되돌리면 그 페이지 렌더 테스트 red(자리마다) | EP-13 |
| VP-29 | R-17 ↔ AT-17 · MD-05 ↔ UT-05 | REQUIRED | RightPanelFrame → 공통 훅 | AC17 좌표 | required — 훅의 준비 프레임(`ready`) 제거 → 열기 첫 프레임 폭 W로 red | EP-14 |
| VP-30 | R-18 ↔ AT-18 | REQUIRED | 소스 트리 → 가드 | `sidePaneHost.guard.test.ts` | required — 허용 목록에 없는 파일 문자열을 넣은 입력이 red | EP-13 ④ |
| VP-31 | R-19 ↔ AT-19 · MD-06 ↔ UT-06 | REQUIRED | transcript 블록 → Collapsible | AC19 좌표 | required — 컴포넌트 하나를 옛 `{open && …}`로 되돌리면 그 컴포넌트 테스트 red(자리마다) · `transitionend` 대상 거름 제거 → 자식 이벤트로 해제되는 입력 red | EP-15 |
| VP-32 | R-11 ↔ AT-11 | REGRESSION | ChatTile → 공통 프레임·transcript | `check-right-panel.mjs` `pairedWidth`(Electron — 이 환경은 exit 3, CI·사람 → ΔV10 §29-E: 바이너리 있는 환경에서 실행) | — | EP-14 |

### 25-E. §10 EP-13~EP-15

**EP-13 · 라우팅 페이지 우측 패널 (D-018).** 검색 25-B 1행 → 4줄 · 자리 3(라우팅 페이지) · 제외 1(`ChatTile.tsx:118` — 세션 프레임, EP-14).

| 자리 | 규칙 | 직접 oracle |
|---|---|---|
| ① `ArtifactsView.tsx:97·196` | `<SidePaneHost pane={viewer ? <ResizableSidePane…/> : null} paneKey={viewerKey}>` | `ArtifactsView.render.test.ts`(신규) — 뷰어가 `[data-side-pane-slot] [data-artifact-catalog-viewer]` |
| ② `ExtensionsCatalogView.tsx:117·210` | 같음(`ExtensionDetailPane`) | `ExtensionsCatalogView.interaction.test.ts`(갱신) — 상세가 슬롯 안 |
| ③ `SchedulesScreen.tsx:134·229` | 같음(`DetailSidePane`) | `SchedulesPage.render.test.ts`(갱신) — 상세가 슬롯 안 |
| ④ 가드 | `data-side-pane-host=` 문자열은 `shared/ui/SidePaneHost.tsx` 1 · `features/chat/components/ChatTile.tsx` 1만 허용, 그 밖·개수 변화는 red | AC18 |

**EP-14 · 공통 열림 전환 (D-018 · MD-05).**

| 자리 | 규칙 | 직접 oracle |
|---|---|---|
| ① `shared/hooks/useSidePaneOpenTransition.ts`(신규) | 열기: 첫 렌더 `displayed=false`(폭 0) → rAF 뒤 `true` → 200ms 뒤 `open` · 닫기: 즉시 `displayed=false` → 200ms 뒤 `closed` · 닫는 중 다시 열기: 준비 프레임 없이 역전 · 축소: 즉시 | `useSidePaneOpenTransition.test.ts` 4입력 |
| ② `RightPanelFrame.tsx:113~134` | 인라인 상태기계를 ①로 바꾼다. `framePhase`·`PANEL_TRANSITION_MS`는 `shared/hooks`로 옮기고 `rightPanelFrameState.ts`가 다시 내보낸다 | AC17 · VP-32 → **ΔV10 EP-14 ②′(§29-D)가 좌표를 대체** |
| ③ `shared/ui/SidePaneSlot.tsx`(신규) | ①을 쓰고 폭은 안쪽 내용의 실측 폭, 열고 닫는 동안만 `transition-[width,opacity]`(드래그·창 크기 변화는 즉시) · 닫는 중 마지막 내용 유지 · 열린 채 `paneKey`가 바뀌면 새 내용에 `motion-safe:animate-surface-in` | AC16 |

**EP-15 · 도구 카드·그룹 펼침 (D-019 · MD-06).** 검색 25-B 3행 → 7줄 · 자리 5 · 제외 2(Claude `ToolCard.tsx:177` — 0326 EP-16이 같은 규칙으로 소유 · `AskExchange.tsx:19` — 질문 교환, 도구 카드 아님).

| 자리 | 규칙 | 직접 oracle |
|---|---|---|
| ① Claude `ToolGroup.tsx:88` | 인라인 grid를 `<Collapsible open>`으로 — 닫힌 뒤 본문 해제·`inert` | `ToolGroup.collapse.test.ts`(신규) |
| ② `WorkActivity.tsx:107` | `{open && …}` → `<Collapsible open>` | `WorkActivity.interaction.test.ts`(갱신) |
| ③ `WorkToolTimeline.tsx:68` | 같음 · `id={bodyId}`를 Collapsible에(항상 존재 — `aria-controls` 대상) | `WorkToolBody.render.test.ts` 또는 신규 렌더 |
| ④ OpenCode `ToolCard.tsx:122` | 같음 | `opencode/transcript/ToolCard.interaction.test.ts`(갱신) |
| ⑤ OpenCode `ToolGroup.tsx:92` | 같음 | `opencode/transcript/ToolGroup.collapse.test.ts`(신규) |
| ⑥ `shared/ui/Collapsible.tsx`(신규) | `data-collapsible` = `open`·`closing`·`closed` · `grid-rows-[1fr]↔[0fr]`·opacity 200ms · 안쪽 `min-h-0 overflow-clip`(sticky 자손이 바깥 스크롤러 기준을 유지) · 해제 조건은 AC19 | `Collapsible.interaction.test.ts` — 입력 5(열기 · 닫기+자기 `transitionend` · 자식 `transitionend` 무시 · 시한 · 축소) |

- **선언 경계** — ① `check-right-panel.mjs`·실제 Chromium 프레임 측정은 이 환경(Electron 바이너리 없음, exit 3)에서 돌리지 못한다 — AC16·AC19는 가짜 DOM의 클래스·스타일·타이머로 판정하고 Chromium 실기는 CI·사람 몫이다. → **ΔV10 경계 ①′(§29-E)가 대체** — 전제(바이너리 없음)가 틀렸다. ② 패널 안 깊이 이동은 세션 프레임 전용이다(라우팅 페이지 패널은 한 층). ③ transcript의 도구 아닌 펼침(사용자 말풍선 펼침·질문 교환·`TranscriptActionRow`)은 이번 범위가 아니다.

### 25-F. Technical Design

```text
AS-IS  page: {selected && <DetailSidePane/>}   → 순간 마운트/언마운트
TO-BE  page: <SidePaneHost pane={selected ? <DetailSidePane/> : null} paneKey=…>
              └ SidePaneSlot ── useSidePaneOpenTransition(open) ── 폭 0↔실측 W · 닫는 중 내용 유지
       RightPanelFrame ── useSidePaneOpenTransition(t.open)   (같은 훅)
       transcript 블록: {open && body} → <Collapsible open>{body}</Collapsible>
```

| 파일 | 책임 | 레이어 |
|---|---|---|
| `shared/hooks/sidePaneTransition.ts`(신규) | `PANEL_TRANSITION_MS` · `FramePhase` · `framePhase` | shared |
| `shared/hooks/useSidePaneOpenTransition.ts`(신규) | EP-14 ① | shared |
| `shared/ui/SidePaneSlot.tsx`·`SidePaneHost.tsx`(신규) | EP-14 ③ · EP-13 | shared |
| `shared/ui/Collapsible.tsx`(신규) | EP-15 ⑥ | shared |
| `features/chat/lib/rightPanelFrameState.ts` | 위 셋을 다시 내보냄 + `targetWidth` 유지 | feature |
| 페이지 3·transcript 5·`RightPanelFrame` | EP-13 ①~③ · EP-15 ①~⑤ · EP-14 ② | feature |
| `docs/arch/frontend/design-components.md` | `SidePaneHost`·`SidePaneSlot`·`Collapsible` 행 | 문서 |

- `shared`는 feature를 import하지 않는다(boundaries). 전환 상수의 정본을 shared로 옮기고 feature가 다시 내보낸다.
- 새 CSS 규칙·`@keyframes` 없음 — Tailwind 유틸과 기존 `animate-surface-in`만 쓴다(`check-compositor-rules.mjs` R2·R3 무영향).

### 25-G. 운영 gate

§7-A 그대로 + 이번 변경이 닿는 `check-compositor-rules.mjs` · `check-ui-thread.mjs`. Electron 실기(`check-right-panel.mjs`·`check-transcript-history.mjs --layout`)는 바이너리가 있는 환경에서 — 이 환경은 exit 3(미판정)으로 적는다. → ΔV10 §29-E: 바이너리가 있으면 실행해 결과를 적고 exit 3만 미판정.

### 25-H. 인계와 겹침

| verify 1 미결 | 파일 | ΔV6와 겹침 |
|---|---|---|
| D-1 토글 닫기 “맨 위” 항 | `rightPanelStack.ts`·`rightPanelStore.ts` | 없음 |
| D-2 닫기 초점 원점 | `RightPanelFrame.tsx` 초점 effect(`:189~204`) | 같은 파일 다른 블록 — ΔV6는 폭 상태기계(`:113~134`)만 바꾼다 |
| D-3 같은 키 하네스 변경 | `rightPanelStore.ts` `switchSession` | 없음 |

- 다음 주체: Claude(구현 r1.4 — 사용자 지시 “handoff-plan/impl”). 구현 뒤 보드는 `impl/IMPL_DONE`이고, verify 2는 보류 해제(0335 PASS) 뒤 ΔV6 노드를 함께 본다.

### 25-I. 같은 턴 추가 요구 — 플러그인 라우팅 상세 템플릿·카드 (D-021~D-025)

**판정: 사용자 요구 보완 4건 + 질문 1건이다.** (질문의 판정은 D-026이 대체 — 0284 잠금은 폐기된 요구의 후속 장치라 함께 폐기한다.) 질문 “토글 스위치 동작 시 다른 토글 스위치도 repaint 되고 있음. 왜 그런지?”는 결함이 아니다 — 0284 D-007(“처리 중엔 그 행뿐 아니라 해당 하네스의 네이티브 플러그인을 모두 잠금”, 사용자 2026-10-29)·D-010(잠긴 동안 모든 스위치가 비활성으로 보인다)의 구현이다. `useNativeMcpCatalog.ts:120~124` `setLock`이 하네스 단위 집합을 바꾸고 `CatalogToggle`의 `disabled:opacity-50`이 같은 하네스 토글 전부를 흐렸다 되돌린다. 바꾸려면 0284 결정 변경이 필요하므로 이번 범위에 넣지 않고 사용자에게 올린다.

| 대상 | 검색 | N | 의미 |
|---|---|---|---|
| 카드 토글 주변 글자·네이티브 아이콘 | `rg -n "harnessSourceTitle\(backend\)\|chat\.nativeResources\.\\\$\{resource\.status\}\|tr\(meta\.statusKey\)\|resource\.kind === 'mcp' \? 'mcp' : 'doc'" app/src/renderer/src/features/skills -g '!*.test.*'` | 7 | 카드 자리 4(`ExtensionChoice.tsx:33·34` · `CustomizeList.tsx:138·210`) · 제외 3(`CustomizeList.tsx:128` 출처 머리 · `ExtensionChoice.tsx:36` 접근성 이름 · `ProviderDetail.tsx:63` 상세 — EP-17) |
| 상세 상단 | `rg -n '<h2' app/src/renderer/src/features/skills/components/customize -g '!*.test.*'` | 4 | 스킬 `SkillDetail.tsx:87`(아이콘 없음) · 사용자 MCP `McpDetail.tsx:50` · 내장 `ProviderDetail.tsx:58` · 네이티브 `ExtensionsCatalogView.tsx:274`(스타일 없는 `<h2>`) |

| AC | 동작 기준 | 검증 수단 | 프로덕션 도달 경로 |
|---|---|---|---|
| AC20 | 플러그인·MCP 탭 카드 조작부의 글자 내용이 빈 문자열이고 `[data-connection-tone]` 점과 `role=switch`만 있다. 두 하네스 항목은 하네스 로고 두 개로 구별된다. 상세 패널에는 다음 입력 적용·제한 사유·재시도가 남는다 | `CustomizeList.cards.render.test.ts`(신규) — 네이티브 MCP·네이티브 플러그인·사용자 MCP(두 하네스)·내장 제공자 4입력 + 상세 `details` 1입력 | ExtensionsCatalogView → CustomizeList → ExtensionChoice |
| AC21 | 네이티브 플러그인 카드·상세 헤더 아이콘이 `electricalServices`(`svg[data-icon="electricalServices"]`), 네이티브 MCP는 `mcp` | 같은 파일 + `PluginDetailHeader` 렌더 | 같음 |
| AC22 | 상세 5종이 모두 `[data-plugin-detail-header]`를 렌더한다. 제목 줄(`[data-plugin-detail-title]`)의 자식은 아이콘·제목 둘뿐이다. 오른쪽 `[data-plugin-detail-actions]`는 넘긴 조작(스킬 토글+케밥 · MCP 케밥 · 내장 인증 버튼)만, 보조 줄 `[data-plugin-detail-meta]`는 넘긴 항목(스킬 날짜 · MCP 전송 방식+상태 · 내장 종류+상태+연결 방식 · 네이티브 하네스+상태)만 있다. 넘기지 않은 칸은 렌더하지 않는다 | `PluginDetailHeader.render.test.ts`(신규 — 칸 조합 4입력) + 상세 5종 렌더 | ExtensionsCatalogView → 각 Detail → PluginDetailHeader |
| AC23 | 상태 → 색 규칙(D-024) — 8상태 + 관측 `failed` 우선 · `pending`/`needs-auth` 우선 2입력. 카드 점과 상세 보조 줄 점이 같은 함수 결과다 | `connectionTone.test.ts`(신규) · AC20·AC22 렌더의 `data-connection-tone` 값 | 카탈로그 IPC → `connectionTone` → `ConnectionDot` |

| Node | 레벨 | 계약 | provenance | 기준선 출처 |
|---|---|---|---|---|
| R-20~R-23 · AT-20~AT-23 | R · AT | AC20~AC23 | NEW | D-021~D-024 |
| MD-07 · UT-07 | MD · UT | `PluginDetailHeader` 칸 규칙(제목 줄 2자식 · 선택 칸 미렌더) | NEW | D-023 |
| MD-08 · UT-08 | MD · UT | `connectionTone`·`strongestConnection` | NEW | D-024 (0337 MD-03 이관) |

| Pair | left ↔ right | requiredness | production path | 직접 evidence oracle | 선택적 적대 증거 | §10 |
|---|---|---|---|---|---|---|
| VP-33 | R-20 ↔ AT-20 | REQUIRED | CustomizeList → ExtensionChoice(카드) | AC20 좌표 | required — `ExtensionChoice.tsx:33·34` 각 글자 복원 변이 → red(자리마다) | EP-16 |
| VP-34 | R-21 ↔ AT-21 | REQUIRED | 카드·상세 아이콘 | AC21 좌표 | required — `electricalServices`↔`doc` 맞바꿈 → red | EP-16 ③ |
| VP-35 | R-22 ↔ AT-22 · MD-07 ↔ UT-07 | REQUIRED | 상세 5종 → 템플릿 | AC22 좌표 | required — 상세 하나를 옛 머리로 되돌리면 그 상세 단언 red · 템플릿이 빈 칸을 렌더하는 변이 → red | EP-17 |
| VP-36 | R-23 ↔ AT-23 · MD-08 ↔ UT-08 | REQUIRED | IPC → 색 → 점 | AC23 좌표 | required — `failed`↔`connected` 색 맞바꿈 · 관측 우선 제거 → red (0337 VP-07에서 이관) | EP-18 |

**EP-16 · 카드 조작부 (D-021·D-022).** 25-I 1행 검색 → 7줄 · 자리 4 · 제외 3.

| 자리 | 규칙 | 직접 oracle |
|---|---|---|
| ① `ExtensionChoice.tsx:33` 하네스 글 | 카드에서 제거, 두 하네스 항목이면 `HarnessLogo`(aria 숨김 — 이름은 토글 `aria-label`이 갖는다) | AC20 사용자 MCP 두 하네스 입력 |
| ② `ExtensionChoice.tsx:34` 상태 글 | 카드에서 `<ConnectionDot>`로 대체. 상세(`details`)에서는 점 + 글 | AC20 · AC23 |
| ③ `CustomizeList.tsx:138` 네이티브 아이콘 | 플러그인 `doc` → `electricalServices`(MCP는 `mcp` 유지) | AC21 |
| ④ `CustomizeList.tsx:210` 내장 제공자 상태 글 | 제거 — 점은 `providerTone` | AC20 내장 입력 |

**EP-17 · 상세 상단 템플릿 (D-023·D-025 · MD-07).** 25-I 2행 검색 → 4줄 · 자리 4 + 템플릿 1.

| 자리 | 규칙 | 직접 oracle |
|---|---|---|
| ① `SkillDetail.tsx:87` | `PluginDetailHeader icon=skill 행 아이콘 title control=CatalogToggle menu=케밥 meta=[마지막 수정일]` — 날짜 `Meta` 블록을 보조 줄로 옮긴다 | `SkillDetail.render.test.ts`(갱신) |
| ② `McpDetail.tsx:50` | `icon=mcp menu=케밥 meta=[전송 방식, 상태 점+글]` | `mcpDetail.render.test.ts`(갱신) |
| ③ `ProviderDetail.tsx:58` | `icon=카탈로그 아이콘 control=ProviderAuthActions meta=[종류, 상태 점+글, 연결 방식?]` | `ProviderDetail.render.test.ts`(갱신) |
| ④ `ExtensionsCatalogView.tsx:274` 네이티브 | `icon=mcp\|electricalServices meta=[하네스, 상태 점+글]` · 설명·선택·열기 버튼은 본문 | `ExtensionsCatalogView.interaction.test.ts`(갱신) |
| ⑤ `features/skills/components/customize/PluginDetailHeader.tsx`(신규) | 제목 줄 = `Icon` + `h2`만 · `control`·`menu`가 둘 다 없으면 오른쪽 칸 없음 · `meta`가 비면 보조 줄 없음 · 항목 사이 `·` | `PluginDetailHeader.render.test.ts` 4입력(전부 · 제목만 · 케밥만 · 보조 줄만) |

**EP-18 · 연결 상태 점 (D-024 · MD-08).**

| 자리 | 규칙 | 직접 oracle |
|---|---|---|
| ① `features/skills/lib/connectionTone.ts`(신규) | D-024 표 · `strongestConnection(entries)`는 최우선 색과 그 상태 | `connectionTone.test.ts` |
| ② `ConnectionDot`(같은 feature) | `<Dot tone>` + `data-connection-tone` | AC20·AC22 렌더 |
| ③ EP-16 ② · EP-17 ②③④ | 점 소비처 | 각 좌표 |

- **EP-19 · 토글 잠금 폐기 (D-026).** 검색 `rg -n 'locked|setLock|nativeLocked' app/src/renderer/src/features/skills -g '!*.test.*'` → 자리: `useNativeMcpCatalog.ts`(하네스 잠금 집합·조기 반환) · `ExtensionChoice.tsx`·`CustomizeList.tsx`·`ExtensionsCatalogView.tsx`(전달) · `CatalogToggle.tsx`(`locked` 비활성). 규칙: 하네스 잠금 집합과 `locked` 전달을 없애고, 쓰기 중 새로고침 지연은 진행 중 쓰기 수로 유지. 직접 oracle `useNativeMcpCatalog` 상호작용 — 같은 하네스 A 쓰기 대기 중 B 토글이 활성이고 B 쓰기가 나간다(AC24).
- **AC24** (D-026): 같은 하네스 항목 A의 쓰기가 끝나기 전에 B 토글은 활성(`disabled` 아님)이고 누르면 B의 쓰기가 즉시 나간다. A 토글만 진행 중이다. AC 분모 23 → 24.
- **선언 경계(25-I)** — ① (D-026으로 폐기) ② 플러그인 라우팅 밖(transcript·composer 메뉴)의 상태 점·헤더는 이 템플릿 대상이 아니다(D-025). ③ 상세 본문 레이아웃은 바꾸지 않는다(원문 “컨텐츠×”).

| 추가 파일 | 책임 | 레이어 |
|---|---|---|
| `features/skills/components/customize/PluginDetailHeader.tsx`·`ConnectionDot.tsx`(신규) | EP-17 ⑤ · EP-18 ② | feature(플러그인 라우팅 전용) |
| `features/skills/lib/connectionTone.ts`(신규) | EP-18 ① | feature |
| `shared/ui/Icon.tsx` | `svg`에 `data-icon={name}`(테스트 표식) | shared |

## 26. ΔV7 — 플러그인 카드 점 제거 · 상세 머리 [토글][케밥] · 카드 선택 표시 (사용자 요구 변경)

**판정: 사용자 요구 변경 4건이다(2026-11-30, 0335~0337 구현 턴 중).** 같은 화면을 다룬 ΔV6 D-021·D-023·D-024의 일부를 바꾼다(D-027·D-028). 보류 중인 handoff(verify 2는 0335 PASS 뒤)에 사용자 지시로 범위를 더한다. 이 ΔV의 NEW·CHANGED 노드는 다음 verify 2회 동안 창이 다시 열린다.

### 26-A. 요구 원문 ↔ 실측

| 사용자 원문 | 실측(코드) | 처리 |
|---|---|---|
| “각 카드항목의 토글 스위치 좌측 배치된 연결상태 공 표시를 제거할 것” | 카드 점 2자리 — `ExtensionChoice.tsx:52`(네이티브·관리 카드) · `CustomizeList.tsx:216`(내장 카드 `providerTone`) | D-027 · AC25 |
| “플러그인, mcp 카드 항목에 대한 우측 패널에서 claude, opencode 메타 설명 제거” | 네이티브 상세 보조 줄 `harnessSourceTitle(selectedNative.backend)`(`ExtensionsCatalogView.tsx:197`) · 관리 상세 본문의 `ExtensionChoice details` 첫 줄(`ExtensionChoice.tsx:58-66`) | D-028 · AC26 |
| “토글 스위치는 케밥 버튼 추가하고, 케밥 버튼의 좌측에 배치” | 네이티브 상세: 토글이 본문 하단(`renderChoice`), 케밥 없음 · 사용자 MCP: 케밥만, 토글은 본문 · 내장: 인증 조작만, 토글은 패널 맨 위(`managedChoices` — `ProviderDetail` 밖) | D-029 · AC27 |
| “‘claude <공> 실행 미확인’ … 두 번 표시 … 본문 하단것은 제거 · 설정위치파일열기 버튼은 케밥 버튼 하위로 … 메뉴 이름은 스킬탭에서 참조” | 같은 상태가 보조 줄(`ExtensionsCatalogView.tsx:197-201`)과 본문 `renderChoice`(`:205` → `ExtensionChoice.tsx:58-66`)에 둘 · ‘설정 위치 열기’ 버튼 `ExtensionsCatalogView.tsx:206-213` · 열기는 MCP = 폴더에서 파일 보이기, 플러그인 = 폴더 열기(`extension-catalog.ts:123-125`) → 스킬 탭 ‘폴더에서 보기’ | D-028 · D-029 · AC26·AC27 |
| “카드 항목은 클릭시 … 클릭된 표시가 나야 함. 현재 스킬 탭만 준수” | `CatalogListRow selected` 전달 — 스킬(`SkillCatalogList.tsx:67`) · 사용자 MCP(`CustomizeList.tsx:171`) · 내장(`:201`)은 있고 네이티브 행(`:124-160`)만 없다 | D-030 · AC28 |

### 26-B. AC

| AC | 동작 기준 | 검증 수단 | 프로덕션 도달 경로 |
|---|---|---|---|
| AC25 | MCP·내장 탭 카드(네이티브 MCP·네이티브 플러그인·사용자 MCP 관리 항목·내장 카드) 어디에도 `[data-connection-tone]`이 없다. 조작부는 토글(`role=switch`)과, 두 하네스일 때 하네스 로고뿐이다 | `CustomizeList.render.test.ts` 카드 단언 갱신(점 0 · 토글 수) | CustomizeList → ExtensionChoice(카드) |
| AC26 | 네이티브 상세 보조 줄 = [점 + 상태 글]뿐이고 하네스 이름 글이 없다. 네이티브·사용자 MCP·내장 상세 본문에 하네스 이름·상태 줄이 없다 — 다음 입력 적용·제한 사유·재시도·세션 관측은 남는다 | `ExtensionsCatalogView.interaction.test.ts`(네이티브 상세) · `mcpDetail.render.test.ts` · `ProviderDetail.render.test.ts` | 카탈로그 → 상세 |
| AC27 | 토글할 수 있는 상세의 `[data-plugin-detail-actions]` 자식 순서가 [토글…][케밥]이다(내장은 [토글…][인증 조작]). 두 하네스 항목은 토글마다 하네스 로고. 네이티브 케밥 메뉴의 ‘폴더에서 보기’를 누르면 `openGlobalExtension` 1회, `canOpen=false`면 그 항목 비활성. 본문에 ‘설정 위치 열기’ 버튼이 없다 | 같은 세 파일 | 같음 |
| AC28 | 네이티브 행을 누르면 그 행 버튼이 `aria-pressed=true`이고 다른 행은 `false`다 — 스킬·사용자 MCP·내장 행도 같다 | `CustomizeList.render.test.ts` 또는 `ExtensionsCatalogView.interaction.test.ts` — 네이티브·MCP·내장 각 1입력 | ExtensionsCatalogView → CustomizeList → CatalogListRow |

### 26-C. V 변경 (ΔV7)

| Node | 레벨 | provenance | 대체 |
|---|---|---|---|
| R-20 · AT-20 → AC25 | R · AT | CHANGED | AC20의 “`[data-connection-tone]` 점과 `role=switch`” → 점 없음 |
| R-22 · AT-22 → AC26·AC27 | R · AT | CHANGED | AC22 상세 머리 칸(보조 줄 하네스 글 · 조작 칸 순서) |
| R-24 · AT-24 | R · AT | NEW | AC28 선택 표시 |
| MD-07 · UT-07 | MD · UT | INHERITED · REGRESSION | `PluginDetailHeader` 칸 규칙 불변 — 소비처만 바뀐다 |
| MD-08 · UT-08 | MD · UT | INHERITED · REGRESSION | `connectionTone` 불변 — 상세 점에서만 쓰인다 |

| Pair | left ↔ right | requiredness | production path | 직접 oracle | 선택적 적대 증거 | §10 |
|---|---|---|---|---|---|---|
| VP-33′ | R-20 ↔ AT-20(AC25) | REQUIRED(CHANGED) | CustomizeList → ExtensionChoice 카드 | AC25 좌표 | required — EP-20 ①② 각 자리에 점 복원 → red | EP-20 |
| VP-35′ | R-22 ↔ AT-22(AC26·AC27) | REQUIRED(CHANGED) | 상세 3종 → `PluginDetailHeader` · `ExtensionChoice details` | AC26·AC27 좌표 | required — EP-21 각 자리 되돌림(하네스 글 복원 · 본문 상태 줄 복원 · 토글을 본문으로 · 케밥 항목 제거 · 순서 맞바꿈) → red | EP-21 |
| VP-37 | R-24 ↔ AT-24(AC28) | REQUIRED | 행 클릭 → `selectedId` → `CatalogListRow selected` | AC28 좌표 | required — 네이티브 행 `selected` 제거 → red | EP-22 |
| VP-35 · VP-36 | MD-07 · MD-08 | REGRESSION | 기존 | `PluginDetailHeader.render.test.ts` · `connectionTone.test.ts` | — | — |

### 26-D. §10

**EP-20 · 카드 점 제거 (D-027).** 자리 검색 `rg -n -H 'ConnectionDot' app/src/renderer/src/features/skills/components/customize -g '!*.test.*'`.

| 자리 | 규칙 | 직접 oracle |
|---|---|---|
| ① `ExtensionChoice.tsx` 카드 분기 | 점 없음 — [로고?][토글] | AC25 — 네이티브 MCP·네이티브 플러그인·관리 항목(두 하네스) 카드 |
| ② `CustomizeList.tsx` 내장 카드 조작부 | `providerTone` 점 없음 — 관리 토글만 | AC25 — 내장 카드 |

- 남는 `ConnectionDot` 소비처(상세 보조 줄 — `ExtensionsCatalogView` 네이티브 · `McpDetail`)는 제외 줄이다. 구현 뒤 위 검색을 census로 미분류 0까지 고정한다(이번 ΔV는 카드 자리 2를 분모로 둔다).

**EP-21 · 상세 머리·본문 (D-028·D-029).**

| 자리 | 규칙 | 직접 oracle |
|---|---|---|
| ① 네이티브 상세 보조 줄(`ExtensionsCatalogView`) | [점 + 상태 글]만 — 하네스 이름 글 없음 | AC26 — `[data-plugin-detail-meta]` 글에 ‘Claude’ 없음 · 점 1 |
| ② 네이티브 상세 머리 조작(같은 파일) | `control` = 토글(카드 형태 — 로고 없음, 한 하네스) · `menu` = 케밥 | AC27 — `[data-plugin-detail-actions]` 자식 순서 [switch, 케밥] |
| ③ 네이티브 케밥 메뉴 | ‘폴더에서 보기’(`skills.detail.showInFolder` · `folder`) → `nativeMcp.open` · `canOpen=false` 비활성 · 본문 ‘설정 위치 열기’ 버튼 없음 | AC27 — 클릭 → `openGlobalExtension` 1 · `canOpen:false` 입력 → `disabled` |
| ④ `ExtensionChoice details` | 첫 줄 [하네스 · 점 · 상태 · 토글] 없음 — 다음 입력 적용·제한 사유·재시도·관측만, 넷 다 없으면 렌더 0 | AC26 — 네이티브·사용자 MCP·내장 본문에 하네스 이름 글 0 · 재시도 입력(`failed`)이면 `role=alert` 남음 |
| ⑤ 사용자 MCP 머리(`McpDetail` · 관리 항목 전달) | `control` = 하네스별 [로고 토글] · `menu` = 기존 케밥 | AC27 — 자식 순서 [switch×n, 케밥] · 로고 n |
| ⑥ 내장 머리(`ProviderDetail` · 관리 항목 전달) | `control` = [하네스별 로고 토글][인증 조작] · 케밥 없음 · 패널 맨 위 관리 줄 없음 | AC27 — 토글이 `[data-plugin-detail-actions]` 안 |

**EP-22 · 카드 선택 표시 (D-030).** 검색 `rg -n -H '<CatalogListRow' app/src/renderer/src/features/skills -g '!*.test.*'`.

| 자리 | 규칙 | 직접 oracle |
|---|---|---|
| ① 네이티브 행(`CustomizeList` nativeList) | `selected={selectedId === 'native:<backend>:<kind>:<id>'}` | AC28 — 네이티브 행 2개 중 고른 행만 `aria-pressed=true` |
| ② 사용자 MCP 행 · ③ 내장 행 · ④ 스킬 행 | 기존 `selected`(회귀) | AC28 — 각 1입력 |

- **선언 경계(26)** — ① 내장 상세는 메뉴 항목이 없어 케밥을 두지 않는다(D-029 — 빈 메뉴 버튼은 누를 이유가 없다). ② 선택 배경의 시각 대비는 디자인 시스템 토큰(`bg-fill-uncontained-active`) 그대로 — 화면 실기는 사람 몫.

### 26-E. Technical Design

| 파일 | 변경 |
|---|---|
| `ExtensionChoice.tsx` | 카드: 점 제거. `details`: 첫 줄 제거 · 남는 줄이 없으면 `null` |
| `CustomizeList.tsx` | 내장 카드 점 제거 · 네이티브 행 `selected` |
| `ExtensionsCatalogView.tsx` | 네이티브 상세: 보조 줄 하네스 글 제거 · `control`(카드 형태 `ExtensionChoice`) · `menu`(케밥 + `Popover` + `MenuItem` ‘폴더에서 보기’) · 열기 버튼 제거. 관리 항목을 머리 토글(카드 형태 · 로고)과 본문 상세로 나눠 `McpDetail`·`ProviderDetail`에 넘긴다 |
| `McpDetail.tsx` | `controls?: ReactNode` → `PluginDetailHeader control` |
| `ProviderDetail.tsx` | `toggles?`·`choices?: ReactNode` — `control` = [toggles][인증 조작], 본문 상단에 `choices` |
| 테스트 | 26-B 검증 수단 열 |

- 새 문구 없음 — 메뉴는 `skills.detail.showInFolder`·`common.more`를 재사용한다. `chat.nativeResources.openLocation`은 소비처가 0이 되면 i18n에서 지운다(`resources.test.ts` 패리티).
- 운영 gate: §7-A 그대로(가드 6종 · lint · typecheck · 필터 없는 vitest · `node --test`).

### ΔV7 self-review

- 사용자 원문 4건을 26-A 원문 칸과 D-027~D-030에 두었다. “클로드 네이티브 플러그인 항목” 문장의 두 요구(본문 하단 중복 제거 · 열기 버튼 메뉴 이동)는 D-028·D-029로 나눴다.
- `ACTIVE 결정 ↔ AC` 대조: 충돌 0(갱신 메모). D-024의 상세 점(AC23)은 유지되고 카드 점만 D-027이 대체한다.
- CHANGED R-20·R-22 · NEW R-24 ↔ VP-33′·VP-35′·VP-37 REQUIRED · 영향받은 MD-07·MD-08 REGRESSION.
- 해석 1건(내장 케밥 생략)은 결정 칸에 근거와 함께 적었다.

## 31. ΔV12 — 폭 하나 · 재시작 = 일반 열기 · DOM은 다시 그림 (사용자 결정 · verify 6 D-15 PLAN_GAP)

**판정: 사용자 결정 네 건을 D-039~D-042로 적고 D-037·D-038을 대체한다. 이것으로 D-15 PLAN_GAP을 닫고 단일 폭을 연다.** 재시작은 지금 코드가 이미 일반 열기다. 바뀌는 것은 계약 문장과 재시작·재진입 좌표뿐이다. 폭은 Work/Code를 가르지 않는 값 하나(첫 실행 360px)가 되고, 저장 키는 `rightPanelWidths { work, code }` → `rightPanelWidth`로 바뀐다. plan 동결 뒤이지만 출처가 사용자 결정이라 열거 원문을 늘린다. 이번 NEW·CHANGED 노드(R-04′ · MD-02′ · AR-01′ · R-29′ · SD-01′)는 다음 verify 2회(verify 7·8) 동안 그 범위에서만 확장 창이 열린다. 기준 트리는 `c8c8d662`(r6 구현 — `git diff c8c8d662..41d6cc6f -- app` 0줄)이고 줄 번호는 그 트리다.

### 31-A. 원문 ↔ 처리

| 사용자 원문 | 처리 | 열거 원문 |
|---|---|---|
| “복원의 의미가 뭔가? 재시작이라면 다시 그려야 하는게 맞고, 한 번 그려진 후에는 세션 이동 후 다시 돌아왔을때 dom을 기억하거 있다면 다시 랜더링 할 필요가 없을거 같은데?” | 재시작은 새 renderer라 처음부터 다시 그린다 — 열린 채 저장된 패널도 일반 열기 | D-040 |
| “캐시된 데이터는 유지하도 돔 재구성으로 하도록하자” | DOM은 보관하지 않고 다시 그린다. 데이터는 세션별 store에 남는다 | D-041 · 31-E 경계 ④ |
| “전부 a” — 직전 답변의 다섯 항목과 ⑧ | ① 재시작 = 일반 열기(폭 움직임 + 스피너) ② 이미 열린 채 다시 그려질 때(채팅 화면 재진입 · 산출물 선택 진입)는 스피너 없이 내용 ③ 축소 모션 순서 유지 ④ 닫는 중 다시 열기 무스피너 유지 ⑤ 내용 등장 전환 유지 ⑧ §30-A 설계자 기본값 네 칸 유지 | D-040 · AC35′ |
| “6. 단 종류가 다른 세션에서는 우측 패널 폭 똑같이 유지. 사용자 경험에서는 똑같은 패널이지만 내용만 다른것으로 인식하도록” | 폭은 종류와 무관한 값 하나. 종류가 다른 세션으로 옮겨도 폭이 움직이지 않고, 드래그 값은 모든 세션에 적용된다 | D-039 · AC4″ |
| “맞다. 6-1 360, 6-20332 안에서, 7은 a” | 6-1 첫 실행 360px · 6-2 이 handoff 안에서(ΔV12 · r7) · 7a 층 push/pop 슬라이드는 D-039 원칙 밖 | D-039 · D-042 |

설계자 기본값 — 사용자 원문이 정하지 않은 칸이다. 결과가 달라지는 선택이라 최종 답변에서 사용자에게 알린다(round 61 교훈: 결정 칸에 섞지 않는다).

| 칸 | 기본값 | 근거 |
|---|---|---|
| 저장 키 | `rightPanelWidth: number`(정수 320~960 · 누락·손상 → 360) | 값이 하나라 단수형. 되돌리기 비싼 저장 형식이지만 `rightPanelWidths`가 main에 없다(31-B) |
| 옛 키 `rightPanelWidths` | 읽지 않는다 — 설정 객체가 모르는 키를 버린다. 개발 빌드에서 저장한 폭은 360으로 돌아간다 | 배포 이력이 없어 이전할 값이 없다 |
| 라우팅 페이지 패널 폭 | 바꾸지 않는다 — 산출물 640 · 예약 작업 560 · 플러그인 640, 페이지마다 따로 | 원문의 주어는 “종류가 다른 세션” |
| 다시 그려질 때의 폭 | 처음부터 W — 폭 움직임 없음 | 열기가 아니다(지금 코드 ⓐ (a)) |
| Electron 픽스처 저장 폭 | 520(기본 360과 다른 저장값) | 저장값을 버리고 기본으로 떨어지는 결함을 실기가 가른다 |

### 31-B. 실측

| 대상 | 검색 · 명령(`app/`에서) | N | 의미 |
|---|---|---|---|
| 폭 자리 | 검색 W(31-E) + `site_census.mjs` | 30줄 · 운반 후보 25 · 목록 18 · 제외 12 · 미분류 0 | 31-E 자리 ①~⑬ |
| main의 옛 키 | `git show origin/main:app/src/shared/protocol.ts \| rg -c rightPanelWidth` | 0 | 이전(migration) 대상 없음 |
| 폭을 넘기는 테스트 | `rg -l 'rightPanelWidths\|targetWidth\|widths: \{ code: 520' src -g '*.test.*'` | 11 | 값·mock 형을 바꾼다(31-F) |
| 재시작 경로 | `TweakProvider.tsx:40` `rightPanelOpen: false` · `:106` 비동기 투영 | — | 열린 채 저장돼도 첫 커밋은 닫힘이고 다음 커밋이 열기다. verify 6 X6 관측: 스피너 일반 3프레임 · 축소 2프레임 |
| 채팅 화면 재진입 | `router.tsx:38` `ChatPage`(key 없음) → `ChatTile` → `RightPanelFrame` | — | 재진입은 프레임을 새로 마운트한다. 설정은 이미 참이라 훅 `content` 초기값이 참이다 |
| 산출물 선택 | `AppLayout.tsx:38` `useArtifactCatalogViewer` | — | 선택이 페이지 밖에 남아 진입 때 열린 채 마운트된다. 예약 작업(`SchedulesScreen.tsx:71`)·플러그인(`ExtensionsCatalogView.tsx:39`)은 진입 때 선택이 비어 닫힌 채 시작한다 |
| DOM 보관 | `rg -n '<Activity[\s>]' src/renderer/src -g '!*.test.*'` | 0 | 화면 DOM을 숨겨 남기는 곳이 없다 — D-041은 지금 코드다 |
| 종류별 폭 실기 행 | `probe.tsx:297-308`(`kindWidth-equal`) · `:330-357`(`native-drag-mode-persistence`) · `:540-541`(`mode-width-work`·`-code`) | 4행 | 종류별 폭을 전제한다 — 31-E ⑭에서 바꾼다 |
| 기준 트리 | `git diff c8c8d662..41d6cc6f -- app \| wc -l` | 0 | r6 구현 그대로 |

### 31-C. Decision · AC

Decision Ledger에 D-039~D-042를 더하고 D-037 → D-039, D-038 → D-040으로 대체한다. D-001의 저장 키 부분은 D-039가 잇는다(§3).

AC 분모는 35 그대로다. AC4′ → AC4″, AC35의 분기 행 → AC35′.

| AC | 동작 기준 | 검증 수단 — 무엇을 단언하는가 | 프로덕션 도달 경로 |
|---|---|---|---|
| AC4″ (CHANGED — AC4′ 대체) | (i) 저장값이 없으면 Work·Code 모두 360px. (ii) 종류가 다른 세션으로 옮겨도 폭이 그대로다 — 모든 프레임 폭이 같고 위상은 `open` 그대로. (iii) 드래그·키보드로 바꾼 폭은 값 하나로 저장되고 다른 종류 세션에서도 그 폭이다. (iv) 저장 폭이 host 최대보다 크면 host에 맞춰 자른다(host 700 → 460). (v) 드래그 중 전환 0 | 31-E 자리 ①~⑪ 좌표 · Electron `kind-switch-keeps-width-work`·`-code` · `native-drag-mode-persistence` · `kindWidth-host-clamp` · `native-drag-no-transition`(두 모드) | `Tweaks.rightPanelWidth` → `RightPanelFrame` `targetWidth` → 프레임 폭 |
| AC35′ (CHANGED — AC35 분기 행 대체) | 앱 재시작은 일반 열기다 — 열린 채 저장된 패널도 폭 0에서 움직이고(축소 모션은 즉시 W) 스피너 뒤 내용이 나온다. 이미 열린 채 다시 그려지면(채팅 화면 재진입 · 페이지 진입 때 남은 산출물 선택) 스피너 없이 내용을 보이고 폭은 처음부터 W이며 프레임 DOM은 새로 그린다. 닫는 중 다시 열어 내용이 남아 있으면 스피너 없음. 축소 모션은 폭 즉시 W + 같은 순서. 열기 초점은 내용 마운트 뒤(AC35 그대로) | 31-E 자리 ⓡ1~ⓡ4 · ΔV11 ⓐ (a)·(c)·(d)·(g) · 자리 ④ 초점 | 재시작: 부팅 → `TweakProvider` 비동기 투영 → 프레임 훅 · 재진입: 라우트 → `ChatTile` 마운트 → 프레임 훅 · 산출물: `AppLayout` 선택 → `ArtifactsView` → 슬롯 훅 |

### 31-D. V 변경 (ΔV12)

- 기준 V: `V1 + ΔV1 … ΔV11`. 변경 수준: R(AC4″ · AC35′) · SD(재시작 단계) · AR(설정 키) · MD(목표 폭) — 사용자 결정이라 이 노드들에 확장 창이 다시 열린다.

| Node | 레벨 | 계약 | provenance | 기준선 출처 / 대체 |
|---|---|---|---|---|
| R-04′ · AT-04′ | R · AT | AC4″ 폭 하나 — 종류 이동에 폭 그대로 · 드래그 값 공유 · 첫 실행 360 · host 자르기 | CHANGED (ΔV12) | R-04(AC4′) — D-039 |
| MD-02′ · UT-02′ | MD · UT | 목표 폭 = 저장 폭 하나를 host 범위로 자른 값. 종류 입력이 없다 | CHANGED (ΔV12) | MD-02(ΔV2) — D-039 |
| AR-01′ · IT-01′ | AR · IT | 설정 경계 — `rightPanelWidth` 하나 · 기본·손상 360 · 옛 키 무시 · 부분 쓰기 | CHANGED (ΔV12) | AR-01 — D-039 · 설계자 키 이름 |
| R-29′ · AT-29′ | R · AT | AC35′ 분기 — 재시작 = 일반 열기 · 열린 채 다시 그려짐 = 스피너 없이 내용 · 폭 W · DOM 새로 | CHANGED (ΔV12) | R-29 — D-040 · D-041 |
| SD-01′ · ST-01′ | SD · ST | 프레임 수명의 재시작 단계 = 닫힘에서 일반 열기(폭 움직임 · 스피너 · 내용) | CHANGED (ΔV12) | SD-01 — D-040 |
| R-01 · AT-01 | R · AT | AC1 열림·폭 전역 저장 | INHERITED (V1) | 좌표 입력만 단일 폭으로 |
| R-02 · R-11 | R · AT | 프레임 노드 유지 · 동시 재배치 | INHERITED | 종류 이동·폭 값 경로를 지난다 |
| MD-05′ · MD-10 · AR-04 | MD · AR | 훅 `content` · 본문 게이트 · 호스트 배선 | INHERITED (ΔV11) | 코드 불변 |

| Pair | left ↔ right | requiredness | production path | 직접 evidence oracle | 선택적 적대 증거 | §10 |
|---|---|---|---|---|---|---|
| VP-04″ (CHANGED — VP-04′ 대체) | R-04′ ↔ AT-04′ | REQUIRED | 설정 → `Tweaks` → 프레임 목표 폭 → 실제 폭 · 드래그 → `setTweak` | 31-E 자리 ⑧~⑩ 좌표 + Electron 5행(AC4″ 칸) | required — WD4 · WD5 | EP-30 ⑧~⑩ |
| VP-14′ (CHANGED) | MD-02′ ↔ UT-02′ | REQUIRED | `targetWidth(width, hostWidth)` | 31-E 자리 ⑪ 입력 4 | required — WD1 | EP-30 ⑪ |
| VP-11′ (CHANGED) | AR-01′ ↔ IT-01′ | REQUIRED | 창 `setTweak` → settings 채널 → data 설정 저장 → 다음 부팅 load | 31-E 자리 ①~⑦ 좌표 | not selected — 기본·범위·옛 키·왕복을 입력마다 단언 | EP-30 ①~⑦ |
| VP-01″ (CHANGED 입력 — VP-01′) | R-01 ↔ AT-01 | REGRESSION | 진입 → store → settings | `rightPanelStore.test.ts` `AC1 open state survives session switches`(그대로) + 자리 ②⑥⑦ 좌표 | — | EP-30 |
| VP-42′ (CHANGED) | R-29′ ↔ AT-29′ | REQUIRED | 재진입·산출물 진입 → 호스트 마운트(열림) → 훅 → 본문 | 31-E 자리 ⓡ1~ⓡ3 | required — M9′ · M1′ | EP-31 ⓡ1~ⓡ3 |
| VP-10′ (CHANGED) | SD-01′ ↔ ST-01′ | REQUIRED | 부팅 → 설정 투영 → 프레임 수명 | 31-E 자리 ⓡ4 `lifecycle-restart` 재시작 필드 | required — M1′ | EP-31 ⓡ4 |
| VP-02 (INHERITED) | R-02 ↔ AT-02 | REGRESSION | 종류가 다른 세션 이동 | `switch-claude-code-to-claude-work` 등 5행 · `Panel.lifecycle.test.ts` `AC2 four session switch pairs retain the frame and replace its content layer` | — | — |
| VP-17 · VP-32 (INHERITED) | R-11 ↔ AT-11 | REGRESSION | 패널 폭 → transcript 동시 재배치 | `pairedWidth-*`(픽스처 520 — 목표값 그대로) | — | EP-7 |
| VP-43 · VP-44 · VP-45 (INHERITED) | MD-05′ · MD-10 · AR-04 | NOT_REQUIRED | 코드 불변 — ΔV12는 훅·본문·호스트를 바꾸지 않는다 | verify 6 PASS 좌표(EP-29 ⓐ ⓑ · 자리 ①~⑦) — 운영 gate의 전체 실행에 포함 | — | — |

- SUPERSEDED 이관: VP-04′ → VP-04″. 옛 입력 (i) 360↔520 · (ii) 360→600 · (iii) 같은 폭 전환 0은 사라진다 — D-039가 종류별 폭을 없앴다. (iv) host 자르기 → 자리 ⑪ 입력 (3) · Electron `kindWidth-host-clamp`, (v) 드래그 중 전환 0 → `native-drag-no-transition`. 등록 변이 “Code 기본을 360으로”는 폐기(대상 항이 없다), “host 자르기 제거”는 WD1로 잇는다.
- 규칙 칸 ↔ 입력: 자리 ② 5분기 ↔ 입력 5 · ⑩ 3분기 ↔ 입력 3 · ⑪ 4분기 ↔ 입력 4 · ⓡ 4자리 ↔ 좌표 4.

### 31-E. §10 EP-30 · 폭 하나 (D-039) · EP-31 · 재시작과 다시 그리기 (D-040 · D-041)

**검색 W**(패널 폭 값이 지나는 줄 — 저장·기본·소비, `app/`의 상위에서): `rg -n 'rightPanelWidth|PanelWidths?\b|targetWidth|\bwidths\b' app/src app/scripts -g '!*.test.*' -g '!*.testfixture.*'` → 30줄 · 운반 후보 25 · 목록 18 · 제외 12 · 미분류 0(`site_census.mjs`). 제외: `protocol.ts:792`(범위 정의 `PanelWidth` — 그대로 재사용) · `RightPanelFrame.tsx:13`(import) · `probe.tsx:304·308`(지울 `checkEqualWidths`의 지역 변수 — ⑭) · 라우팅 페이지 폭 6줄(`ExtensionsCatalogView.tsx:40·138` · `SchedulesScreen.tsx:72·139` · `useArtifactCatalogViewer.tsx:19` · `artifactViewerStore.ts:27-32` — 경계 ①). 구현 뒤 같은 검색을 다시 돌려 줄 번호를 `[구현자 기입]`에 고정한다.

**EP-30 자리.**

| 자리 | 규칙 | 직접 oracle — 구별 입력 |
|---|---|---|
| ① `protocol.ts:793` `PanelWidths` | 지운다 — 종류별 폭 형이 남지 않는다 | 검색 W 재실행에 `PanelWidths` 0줄 + typecheck(보조) |
| ② `protocol.ts:802-807` `SettingsSchema` | `rightPanelWidth: PanelWidth.catch(360)` — (a) 누락 → 360 (b) 범위 안 410 → 410 (c) 100 → 360 (d) 2000 → 360 (e) 옛 키만 `{ rightPanelWidths: { work: 410, code: 600 } }` → 360 | `settings-store.test.ts` `AC1 settings defaults and bounds %j` 입력 5 — `rightPanelOpen: false` · `rightPanelWidth` 기대값 |
| ③ `protocol.ts:880` 부분 쓰기 스키마 | `rightPanelWidth: PanelWidth` | `settings-store.test.ts` `AC1 round-trips right panel settings` — `patch({ rightPanelOpen: true, rightPanelWidth: 600 })` → 새 store에서 600 |
| ④ `ipc.ts:1172` `Settings` 형 | `rightPanelWidth: number` | ⑦ 좌표가 이 형으로 600을 넘긴다 |
| ⑤ `TweakProvider.tsx:21` `Tweaks` 형 | `rightPanelWidth: number` | ⑥·⑦ 좌표 |
| ⑥ `TweakProvider.tsx:41` `DEFAULTS` | 360 | `TweakProvider.store.test.ts` `starts with the existing defaults …` — `rightPanelWidth: 360` |
| ⑦ `TweakProvider.tsx:107` load 투영 | 설정값을 그대로 옮긴다 | `TweakProvider.store.test.ts` `AC1 persists rightPanelOpen and width`(이름 변경) — `setTweak('rightPanelWidth', 600)` → `settingsApi.set({ rightPanelWidth: 600 })` · 다시 만든 store가 600 |
| ⑧ `RightPanelFrame.tsx:40` 선택자 | `width: t.rightPanelWidth` | ⑨ 좌표 |
| ⑨ `RightPanelFrame.tsx:67` 목표 폭 | `drag ?? targetWidth(t.width, hostWidth)` — 종류를 읽지 않는다 | 신규 `RightPanelFrame.transition.test.ts` `AC4″ (ii) a kind switch keeps the width` — mock 폭 600(기본 360·픽스처 520과 다름) · Code 세션 열림 정착 → `agentKind: 'work'`로 바꿈 → 모든 렌더 폭 600 · `data-phase="open"` · 다시 Code → 600 |
| ⑩ `RightPanelFrame.tsx:70-71` `saveWidth` | (a) 놓은 폭이 저장값과 다르고 320 이상이면 `setTweak('rightPanelWidth', value)` (b) 같으면 쓰지 않는다 (c) 320 미만(host 560 미만)이면 쓰지 않는다. 포인터 놓기·키보드 둘 다 이 함수다 | `entrypoints.interaction.test.ts` `persists the final frame width from the pointer release`(이름에서 “in the active mode” 제거) — (a) Work 세션에서 600으로 놓기 → `setTweak('rightPanelWidth', 600)` · 신규 `AC4″ (iii) an unchanged or too narrow width is not written` — (b) 저장값과 같은 폭으로 놓기 → 쓰기 0 · (c) host 500에서 Home → 쓰기 0 |
| ⑪ `rightPanelFrameState.ts:11-16` `targetWidth` | `targetWidth(width, hostWidth) = clampSidePaneWidth(width, sidePaneBounds(hostWidth))` — `AgentKind` import 제거 | `rightPanelFrameState.test.ts` `AC4″ targetWidth clamps the one width`(옛 `AC4 targets each saved mode width …` 대체) — (1) 360·1200 → 360 (2) 600·1200 → 600 (3) 600·700 → 460 (4) 360·500 → 260 |
| ⑫ `probe.tsx:340` 저장값 읽기 | `rightPanelWidth?: number` | Electron `native-drag-mode-persistence` |
| ⑬ `fixtures/opencode-ui/native.ts:15` | `rightPanelWidth: 520` | Electron 전 행이 이 저장값으로 시작한다 |
| ⑭ 실기 행(검증 스크립트) | `mode-width-work`·`-code`·`kindWidth-equal` 지움(`checkEqualWidths`와 `electron-main.mjs:69-70` 호출 포함) → `kind-switch-keeps-width-work`·`-code` 추가(`requiredMeasurements` 갱신). `resize-persistence` 뒤 `setKind('work')`·`setKind('code')`마다 표본 전부 폭 = `codeWidth`(±0.5) ∧ 층 ≥ 1. `native-drag-mode-persistence` ok = 신뢰 포인터 ∧ 놓은 폭 오차 ≤ 2 ∧ 저장 `rightPanelWidth` = 놓은 폭 ∧ Work 폭 = 놓은 폭 ∧ 다시 Code 폭 = 놓은 폭 | 두 모드 실행 |

**EP-31 자리.**

| 자리 | 운반 | 직접 oracle |
|---|---|---|
| ⓡ1 채팅 화면 재진입 — 프레임이 열린 채 마운트 | 훅 `content` 초기값 참 → 층이 첫 커밋에 있다 | 신규 `RightPanelFrame.transition.test.ts` `EP-31 the frame mounts open with its layer` — `view.open = true`로 처음 렌더 → 층 1 · 스피너 0 · 폭 520 · `data-phase="open"` → frame ×2 → 같은 층 노드 |
| ⓡ2 산출물 선택 진입 — 슬롯이 열린 채 마운트 | 같음(슬롯 훅) | 신규 `ArtifactsView.render.test.ts` `EP-31 a kept selection shows the viewer on page entry` — 뷰어를 넘겨 처음 렌더 → `[data-viewer]` 1 · `[data-side-pane-loading]` 0 |
| ⓡ3 Electron 재진입 | 실제 Chromium에서 다시 그리기 | 새 행 `reenter-open`(두 모드) — 패널이 층과 함께 열린 상태에서 `TweakProvider`는 둔 채 `ChatTile`만 내렸다가 다시 마운트(같은 트리 위치에 자식 `null` → `ChatTile`). 다시 마운트한 커밋부터 표본마다 {폭 · 스피너 · 층 수}. ok = 모든 표본 스피너 0 ∧ 첫 표본 층 ≥ 1 ∧ 모든 표본 폭 = 마운트 전 폭(±0.5) ∧ 프레임 노드가 마운트 전과 다름(D-041). `requiredMeasurements`에 추가 |
| ⓡ4 Electron 재시작 | 부팅 → 비동기 투영 → 일반 열기 | `lifecycle-restart`에 재시작 필드를 더한다(verify 6 X6 diff 방식) — 닫힌 재시작: 표본 전부 스피너 0 ∧ 폭 0. 열린 재시작: (스피너 ∧ 층 0) 표본 ≥ 1 ∧ 마지막 표본 층 ≥ 1 · 스피너 0 ∧ 일반 모드 중간 폭(1 < 폭 < W−1) 표본 ≥ 1 · 축소 모드 중간 폭 0. 기존 단언(스택·폭 복원)은 그대로 |

**선택 적대 증거.** 종류 이동의 “폭 그대로”는 이동이 일어나지 않아도 참이 되는 단언이고, 재시작·재진입은 스피너의 있음과 없음을 반대로 단언한다. 방향을 자리마다 하나씩 입증한다.

| ID | 변이 | 심을 자리 | red가 나야 할 좌표 |
|---|---|---|---|
| WD1 | `targetWidth`가 자르지 않는다(`return width`) | ⑪ | ⑪ 입력 (3)(4) · `kindWidth-host-clamp` |
| WD4 | 목표 폭이 종류를 탄다(`t.width + (kind === 'code' ? 160 : 0)`) | ⑨ | ⑨ 좌표 · `kind-switch-keeps-width-work`·`-code` |
| WD5 | `saveWidth`가 쓰지 않는다 | ⑩ | ⑩ (a) · `native-drag-mode-persistence` · `lifecycle-restart` 폭 복원 |
| M1′ (ΔV11 M1 확장) | 본문이 문맥을 무시하고 자식을 그린다 | ⓑ | 기존 좌표 + ⓡ4 열린 재시작(스피너 0) |
| M9′ (ΔV11 M9 확장) | 처음 열린 마운트에서 `content = false` | ⓐ | 기존 (a) + ⓡ1 · ⓡ2 · ⓡ3 |

**선언 경계.** 이 계약이 일부러 다루지 않는 형태다.

- ① 라우팅 페이지 패널 폭(산출물 · 예약 작업 · 플러그인)은 D-039 밖이다 — 페이지마다 따로다.
- ② 옛 키 `rightPanelWidths`의 값을 옮기지 않는다(main 이력 0).
- ③ 층 push/pop은 D-039의 “상자 움직임 · 내용 수명 별도” 원칙 밖이다(D-042) — 새 층은 지금처럼 슬라이드와 함께 마운트되고 스피너가 없다.
- ④ 세션 이동·재진입의 다시 그리기 비용은 판정하지 않는다(D-041 · D-017과 같은 축). 데이터를 다시 불러오지 않는 것은 지금 코드(`useChatSession` 세션별 상태 · `shouldFetchGitPatch`의 `patch === null`)이고 이번 좌표가 잠그지 않는다.
- ⑤ 재시작에서 설정이 오기 전 닫힌 프레임의 길이는 기록하지 않는다.
- ⑥ 창 크기가 바뀌어 host 자르기 값이 달라질 때의 폭 전환은 계약 밖이다.

### 31-F. Technical Design

```text
AS-IS  Tweaks.rightPanelWidths { work, code } ─ targetWidth(kind, widths, host) ─ 프레임 폭
       saveWidth → setTweak('rightPanelWidths', { ...widths, [kind]: value })
TO-BE  Tweaks.rightPanelWidth ─ targetWidth(width, host) ─ 프레임 폭        (종류 입력 없음)
       saveWidth → setTweak('rightPanelWidth', value)
       재시작: 부팅(rightPanelOpen 기본 false) → 비동기 투영 → 거짓→참 = 일반 열기   (코드 불변)
       재진입: ChatTile 새 마운트 · 열림 참 → content 초기값 참                    (코드 불변)
```

| 파일 | 책임 | 레이어 |
|---|---|---|
| `shared/protocol.ts` | `PanelWidths` 삭제 · `rightPanelWidth: PanelWidth.catch(360)` · 부분 쓰기 `rightPanelWidth: PanelWidth` | shared |
| `shared/ipc.ts` | `Settings.rightPanelWidth: number` | shared |
| `renderer/src/shared/theme/TweakProvider.tsx` | `Tweaks` 형 · `DEFAULTS` 360 · load 투영 | renderer shared |
| `features/chat/lib/rightPanelFrameState.ts` | `targetWidth(width, hostWidth)` — `AgentKind` import 제거 | feature |
| `features/chat/components/rightpanel/RightPanelFrame.tsx` | 선택자 `width` · 목표 폭 · `saveWidth` | feature |
| 테스트 11파일(31-B) | 값·mock 형(`t: { open, width }`) · 31-E 좌표 신규·이름 변경. `GitContextBar.actions.test.ts`의 `rightPanelWidths` mock은 소비처가 없다 — 지운다 | test |
| `scripts/right-panel/probe.tsx` · `electron-main.mjs` · `check-right-panel.mjs` · `fixtures/opencode-ui/native.ts` | ⑫~⑭ · ⓡ3 `reenter-open` · ⓡ4 재시작 필드 | scripts |
| `docs/arch/frontend/state.md:31` | “폭은 `Tweaks.rightPanelWidth` 하나가 저장한다 — 세션 종류와 무관. 드래그는 놓을 때 그 값을 저장한다” | 문서 |
| `docs/generated/inventory.md` | 설정 키 재생성 | 문서 |

- 드래그 취소 effect(`RightPanelFrame.tsx:66` 의존 `[kind, sessionKey, t.open]`)는 그대로다 — 폭이 하나여도 다른 세션 프레임에 진행 중 드래그를 놓지 않는다.
- 새 CSS·의존성 없음. renderer 경계·boundaries 영향 없음.

### 31-G. 운영 gate

| Gate | 이유 | 증거 / 명령 | 실패 범위 |
|---|---|---|---|
| app subtree | `app/**` 변경 | `app/AGENTS.md` 로컬 확인 목록 전부 | 이번 변경 유발 실패 |
| Electron | ⑭ · ⓡ3 · ⓡ4 · 기존 행 회귀 | `xvfb-run -a node scripts/check-right-panel.mjs` — 새 행 포함 전 행 | exit 1만 blocking. `long-task-observation`은 판정 밖(D-017) · exit 3은 미판정 |
| 문서 인벤토리 | 설정 키 이름 변경 | `node scripts/check-doc-inventory.mjs`(재생성 뒤 `--check`) | 재생성 누락 |
| repository | handoff 산출물 | INDEX 행 · trailer 파싱 | 현재 변경만 |

### 31-H. 인계 (구현 r7)

- EP-30 자리 ①~⑭ · EP-31 ⓡ1~ⓡ4 · 등록 변이 WD1 · WD4 · WD5 · M1′ · M9′. 구현 뒤 검색 W로 줄 번호를 고정한다.
- verify 6 D-15: 코드 변경 없이 ⓡ4가 닫는다(X6 관측 일반 `[0,3]` · 축소 `[0,2]`가 새 계약의 기대값).
- `state.md:31` · inventory 재생성.

## 30. ΔV11 — 트랜지션 = 상자의 움직임 · 열 때 내용 준비 스피너 (사용자 결정)

**판정: 사용자 결정 두 건을 D-037·D-038로 적고, verify 5 D-13(닫는 중 나가는 층의 보임)을 경계로 닫고, 열기 순서를 AC35로 새로 연다.** plan 동결 뒤이지만 출처가 “사용자 결정”이라 열거 원문을 늘린다. 이번 NEW·CHANGED 노드(R-29 · MD-05′ · MD-10 · AR-04)는 다음 verify 2회(verify 6·7) 동안 그 범위에서만 확장 창이 열린다. 기준 트리는 `18d4c460`(r5 구현 — `18d4c460..a7f0384` 앱 diff 0)이고 줄 번호는 그 트리다.

### 30-A. 원문 ↔ 처리

| 사용자 원문 | 처리 | 열거 원문 |
|---|---|---|
| “트랜지션 효과로 나타났다가 사라지는 건 레이아웃의 움직임을 가리키는 말이다. 내용의 초기화/종료/렌더링과는 다룬 수순이라거 생각된다. 내용이 반드시 완벽하게 보여야 한다면 움직임 발생이 늦을 수 있기때문이다.” | 전환 = 상자의 폭·불투명도 움직임. 내용 수명은 별도이고 움직임을 늦추지 않는다 | D-037 |
| “닫을때: c” | 닫기는 지금 코드 그대로다 — 누르는 즉시 움직임, 마지막 층은 DOM에 남았다가 해제. 보임은 계약 밖이라 D-13은 경계 | D-037 · 30-C |
| “열때: c, 내용을 로딩하는 동안에는 컨텐츠 영역 정중앙에 스피너를 표시한다.” | 상자는 내용을 기다리지 않고 움직인다. 내용 층은 움직임 시작 두 프레임 뒤 마운트되고, 그동안 내용 영역 가운데 스피너 | D-038 · AC35 · EP-29 |
| “스피너는 orcinus orca가 사용하는 스피너 디자인을 준수한다.” | 공통 `ArcSpinner`를 그대로 쓴다 — 크기·색·회전·축소 모션을 화면별로 복제하지 않는다 | D-038 · EP-29 ⓑ |

설계자 기본값 — 사용자 원문이 정하지 않은 칸이다. 결과가 달라지는 선택이라 최종 답변에서 사용자에게 알린다.

| 칸 | 기본값 | 근거 |
|---|---|---|
| 스피너 | `ArcSpinner`(`Icon spinner` 12px · `text-ink3` · `animate-spin` · `motion-reduce:animate-none`) | 카탈로그의 공통 로딩 원호(`design-components.md` `ArcSpinner` 행 — 세션 행·OpenCode 팝업 등 8곳). `SparkSpinner`·`ClaudeSpinner`는 하네스 턴 진행 artwork다 |
| 적용 범위 | 세션 프레임 + 라우팅 페이지 패널 3곳(산출물·플러그인·예약 작업) | D-018 “공통 항목으로 지정하면 모든 파생 라우팅 페이지(+세션)에서 이런 수고를 할 필요가 없다” |
| ‘로딩’의 범위 | 열기 때 내용 층 마운트만 | 타일 안 데이터 불러오기 표시(‘불러오는 중…’ 글·빈 상태)는 타일이 소유한다 — 바꾸지 않는다 |
| 첫 움직임 지연 | 기록만(`firstMotionMs`) | 순서 계약(“폭 > 0 프레임이 내용 없이 그려진다”)이 “움직임이 내용을 기다리지 않음”을 직접 잠근다. 수치 예산은 D-017(장기 작업 이연)과 같은 축이다 |

### 30-B. 실측

| 대상 | 검색 · 명령(`app/`에서) | N | 의미 |
|---|---|---|---|
| 열림 전환 훅 | `rg -n 'useSidePaneOpenTransition\(' src/renderer/src -g '!*.test.*'` | 3 — 정의 1 · 호출 2 | `SidePaneSlot.tsx:26` · `RightPanelFrame.tsx:113` — 모든 우측 패널이 이 훅 하나를 지난다 |
| 패널 본문 셸 | `rg -n '<ResizableSidePane' src/renderer/src -g '!*.test.*'` | 3 | `RightPanelFrame.tsx:255` · `DetailSidePane.tsx:42`(예약 작업·플러그인) · `ArtifactsView.tsx:101`. 본문 자리는 `ResizableSidePane.tsx:123` 하나다 |
| 라우팅 패널 폭 | 위 3자리 중 라우팅 2자리의 `width` | 명시 2/2 | `DetailSidePane` `width: number` 필수 · `ArtifactsView` `width={viewerWidth}`. 슬롯 실측(`SidePaneSlot.tsx:48`)은 본문이 스피너여도 같은 폭을 읽는다 |
| 지금 열기 순서 | `useSidePaneOpenTransition.ts` | — | 첫 커밋(폭 0)에서 내용까지 마운트한 뒤 rAF로 폭 W. 내용 마운트 비용이 첫 움직임 앞에 있다 |
| CSS 전환의 첫 그리기 | — | — | 폭 0→W 커밋 다음 그리기는 시작값(≈0)이다. rAF 한 번 뒤 마운트는 첫 보이는 움직임(폭 > 0) 앞에서 렌더된다 — 두 번 뒤라야 그 프레임이 내용 없이 그려진다(이중 rAF 선례 `chatStore.ts:2156`) |
| 열 때 초점 | `site_census.mjs` 검색 B(30-E) | 4줄 · 자리 2 · 제외 2 · 미분류 0 | `RightPanelFrame.tsx:180`(층의 뒤로·닫기로) · `DetailSidePane.tsx:39`(셸 마운트에 닫기 버튼). 내용이 늦게 마운트되면 둘 다 초점 대상이 없다 |
| 닫기 버튼 초점 테스트 | `rg -n 'activeElement' -g '*.test.*' src/renderer/src/features/schedules src/renderer/src/shared/ui \| rg -i 'side\|schedul'` | 0 | `DetailSidePane`의 열기 초점은 지금 어떤 테스트도 잠그지 않는다 |
| 공통 스피너 쓰임 | `rg -n '<ArcSpinner' src/renderer/src -g '!*.test.*'` | 8 | 회색 원호 하나를 크기 변경 없이 공유한다 |
| 패널을 그리는 테스트 | `rg -l 'RightPanelFrame\|ChatTile\|SidePaneHost\|SidePaneSlot\|DetailSidePane\|ResizableSidePane\|ArtifactsView\|SchedulesScreen\|ExtensionsCatalogView\|ExtensionDetailPane' src/renderer/src -g '*.test.*'` | 27 | 열고 바로 내용을 찾는 케이스는 프레임을 흘려야 한다 |
| Electron 열기 판정 | `scripts/right-panel/probe.tsx:425` `pairedWidth-open` | 1 | 폭·경계만 본다 — 내용 층·스피너·첫 움직임 시간은 보지 않는다 |
| 기준 트리 | `git diff --stat 18d4c460..HEAD -- app` | 0 | r5 구현 그대로 |

### 30-C. AC와 D-13 처분

AC 분모 34 → 35(AC35 신규). AC5는 문장 그대로이고 뜻만 D-037(닫는 중 DOM 유지 = 해제 순서)이다.

| AC | 동작 기준 | 검증 수단 — 무엇을 단언하는가 | 프로덕션 도달 경로 |
|---|---|---|---|
| AC35 (NEW) | 닫힌 패널을 열면(세션·산출물·플러그인·예약 작업) 폭은 내용 마운트를 기다리지 않고 움직이고, 폭 > 0 프레임이 내용 층 없이 적어도 하나 그려진다. 그동안 내용 영역 정중앙에 `ArcSpinner`(`role="status"` · 이름 `common.loading`)가 있다. 내용이 마운트되면 스피너가 사라지고 내용이 등장 전환을 받는다 | 훅 규칙 표(EP-29 ⓐ (a)~(g)) · 본문 게이트 표(ⓑ (i)~(iv)) · 진입 4곳 렌더 좌표(자리 ①~⑦) · Electron `open-content-order` 두 모드(자리 ⑧) | 진입(메뉴·카드·행) → store·페이지 상태 → `RightPanelFrame`·`SidePaneSlot` → `useSidePaneOpenTransition` → `SidePaneContentContext` → `ResizableSidePane` 본문 `SidePaneBody` |
| ″ (분기) → **SUPERSEDED**(ΔV12 AC35′ §31-C) | 닫는 중 다시 열어 내용이 남아 있으면 스피너 없음. 처음부터 열린 채 마운트되면 스피너 없이 내용. 축소 모션은 폭 즉시 W + 같은 순서. 열기 초점은 내용 마운트 뒤 — 세션은 층의 뒤로·닫기, 예약 작업·플러그인은 상세 닫기 버튼 | ⓐ (a)·(c)·(d)·(g) · 자리 ④ 초점 | 같음 |

| 대상 | 처분 | 근거 |
|---|---|---|
| verify 5 D-13 · X5-exit-hidden(`RightPanelFrame.tsx:262` — 스택이 빈 닫는 중 나가는 층에 `hidden`) | 경계(D-037) — 30-E 경계 ① | 닫는 동안 층의 보임은 계약 밖이다. 남는 계약은 DOM 유지(VP-05 · EP-5 ②)다 |
| round 60 RV-exit-term(`:262` `!exit` 항 제거) | 닫는 중 효과만 경계 ① | 같은 변이가 깊이 이동 중 나가는 층도 숨긴다. 그 효과는 D-009 범위라 이 결정의 대상이 아니며 verify 6 ⑦ 분류에 남는다 |
| INDEX 후보 행 “0332 verify 5 (확장)”의 `:262` 부분 | 닫음 | 승격 조건(“보임으로 정함”)과 반대로 정해졌다. `:165` X5-search-cond 부분은 그대로 남는다 |

### 30-D. V 변경 (ΔV11)

- 기준 V: `V1 + ΔV1 … ΔV10`. 변경 수준: R(AC35) — 사용자 결정이라 이번 NEW·CHANGED 노드에 확장 창이 다시 열린다.

| Node | 레벨 | 계약 | provenance | 기준선 출처 / 대체 |
|---|---|---|---|---|
| R-29 · AT-29 | R · AT | AC35 열기 순서 — 움직임 먼저 · 가운데 스피너 · 두 프레임 뒤 내용 | NEW (ΔV11) | D-038 |
| MD-05′ · UT-05′ | MD · UT | 공통 열림 전환 훅 — 위상 + `content`(내용 마운트 시점) | CHANGED (ΔV11) | MD-05 확장 — 위상 규칙은 그대로 |
| MD-10 · UT-10 | MD · UT | 본문 게이트 `SidePaneBody` — 문맥 없음·거짓·거짓→참·처음부터 참 | NEW (ΔV11) | D-038 |
| AR-04 · IT-04 | AR · IT | 호스트(프레임·슬롯)가 `content`를 문맥으로 내고 본문 셸이 받는다 — 진입 4곳 | NEW (ΔV11) | D-018 공통 계층 |
| R-05 · AT-05 | R · AT | AC5 열기·닫기 폭 전환 · 닫는 중 DOM 유지 | INHERITED (V1) | 뜻만 D-037 |
| R-16 · R-17 · R-28 · R-11 · SD-01 | R · SD | 라우팅 패널 전환 · 프레임 공통 훅 · 닫기 초점 · 동시 재배치 · 프레임 수명 | INHERITED | 열기 경로가 이들을 지난다 |

| Pair | left ↔ right | requiredness | production path | 직접 evidence oracle | 선택적 적대 증거 | §10 |
|---|---|---|---|---|---|---|
| VP-42 (NEW) | R-29 ↔ AT-29 | REQUIRED | 진입 → 호스트 → 훅 → 문맥 → 본문 | EP-29 자리 ①~⑦ 렌더 좌표 + 자리 ⑧ Electron `open-content-order`(두 모드) | required — M1 게이트 우회 → 자리 ②~⑤ 좌표·Electron red | EP-29(8) |
| VP-43 (CHANGED) | MD-05′ ↔ UT-05′ | REQUIRED | `useSidePaneOpenTransition` | EP-29 ⓐ (a)~(g) 입력 | required — M2 · M7 · M9 · M10 | EP-29 ⓐ |
| VP-44 (NEW) | MD-10 ↔ UT-10 | REQUIRED | `SidePaneBody` | EP-29 ⓑ (i)~(iv) 입력 | required — M6 · M11 | EP-29 ⓑ |
| VP-45 (NEW) | AR-04 ↔ IT-04 | REQUIRED | `RightPanelFrame`·`SidePaneSlot` → Provider → `ResizableSidePane.tsx:123` | EP-29 자리 ①~⑦ 좌표 | required — M3(호스트마다) · M4 · M5 · M8 | EP-29(7) |
| VP-05 (INHERITED) | R-05 ↔ AT-05 | REGRESSION | 프레임 닫기 | 기존 `EP-5 keeps the last layer mounted while closing …` + `pairedWidth-close` | — (D-13은 경계) | EP-5 ② |
| VP-28 (INHERITED) | R-16 ↔ AT-16 | REGRESSION | 라우팅 페이지 → 슬롯 | `SidePaneSlot.interaction.test.ts` 기존 6케이스 + 페이지 3곳 기존 좌표 | — | EP-13 · EP-14 ③ |
| VP-29 (INHERITED) | R-17 ↔ AT-17 | REGRESSION | 프레임 → 공통 훅 → 폭·`data-phase` | EP-14 ②′ 3입력 | — | EP-14 ②′ |
| VP-41 (INHERITED) | R-28 ↔ AT-28 | REGRESSION | 닫기 → 초점 | EP-28 좌표 | — | EP-28 |
| VP-10 (INHERITED) → ΔV12 VP-10′(§31-D — 재시작 = 일반 열기) | SD-01 ↔ ST-01 | REGRESSION | 프레임 수명 | `lifecycle-restart`(처음부터 열린 마운트 — 스피너 없음) | — | — |
| VP-17 · VP-32 (INHERITED) | R-11 ↔ AT-11 | REGRESSION | 프레임과 transcript 동시 재배치 | `pairedWidth-*` | — | EP-7 · EP-14 |

- SUPERSEDED 이관: 없음. MD-05 → MD-05′는 출력 추가(CHANGED)라 VP-29의 MD 쪽 입력은 그대로 유효하고, `content` 입력은 VP-43이 잇는다. 폐기 증거 없음.
- 규칙 칸 ↔ 입력: ⓐ 7분기 ↔ 입력 7 · ⓑ 4분기 ↔ 입력 4 · 자리 8 ↔ 좌표 8.

### 30-E. §10 EP-29 · 열기 순서 (D-038 · VP-42~VP-45)

자리 검색은 둘이다(`app/`에서). 출력의 운반 줄은 `site_census.mjs`로 분류했다.

- **검색 A**(내용을 마운트하는 훅·본문 셸): `rg -n 'useSidePaneOpenTransition|ResizableSidePane' src/renderer/src -g '!*.test.*' -g '!*.testfixture.*'` → 17줄 · 운반 후보 8 · 자리 5 · 제외 3(닫는 태그 `ArtifactsView.tsx:112` · `DetailSidePane.tsx:81` · `RightPanelFrame.tsx:328`) · 미분류 0.
- **검색 B**(열 때 초점): `rg -n '\.focus\(' src/renderer/src/features/chat/components/rightpanel/RightPanelFrame.tsx src/renderer/src/shared/ui/{DetailSidePane,SidePaneSlot,SidePaneHost,ResizableSidePane}.tsx src/renderer/src/features/artifacts/components/ArtifactsView.tsx src/renderer/src/features/skills/components/customize/ExtensionDetailPane.tsx src/renderer/src/features/schedules/components/SchedulesScreen.tsx` → 4줄 · 자리 2 · 제외 2(`SchedulesScreen.tsx:105·111` — 닫기·생성 뒤 패널 밖으로 초점 반환, 열기 순서 무관) · 미분류 0. 도구는 두 자리를 `comment`로 분류했지만 코드 줄이다(눈 확인).
- **새 코드 자리** ⓐ ⓑ는 구현 뒤 검색 C `rg -n 'SidePaneContentContext|SidePaneBody' src/renderer/src -g '!*.test.*'`로 줄 번호를 고정해 `[구현자 기입]`에 적는다.

**ⓐ 훅의 `content` 규칙 (MD-05′).** `useSidePaneOpenTransition(open, reduced)` → `{ displayed, phase, content }`. 기다림 = `open && displayed && !content` 상태가 시작된 커밋의 layout effect에서 rAF → rAF → `content = true`이고, 정리 함수가 두 rAF를 모두 취소한다.

| 분기 | 규칙 | UT 입력 (좌표) |
|---|---|---|
| (a) 처음부터 열린 채 마운트 | `content = true` · 스피너 없음 | 신규 `SidePaneSlot.interaction.test.ts` `EP-29 (a) mounts open with content` — 열린 슬롯을 처음 렌더 → 본문 있음 · `[data-side-pane-loading]` 0 |
| (b) 닫힘 → 열기(일반 모션) | 커밋 1 폭 0 · 스피너 → rAF: 폭 W(`displayed` 처음 참) · 스피너 → rAF 1번: 아직 스피너 → rAF 2번: `content = true` | 신규 `RightPanelFrame.transition.test.ts` `EP-29 (b) opens the box before the layer` — render(true) → 층 0 · 스피너 → frame → 폭 520 · 층 0 · 스피너 → frame → 층 0 → frame → 층 1 · 스피너 0 |
| (c) 축소 모션 열기 | 커밋 1 폭 W · 스피너 → rAF 두 번 뒤 `content = true` | 같은 파일 `EP-29 (c) reduced motion keeps the order` — render(true) → 폭 520 · 층 0 · 스피너 → frame → 층 0 → frame → 층 1 |
| (d) 내용이 남은 닫는 중 다시 열기 | `content` 그대로 참 — 스피너 없음 | 같은 파일 `EP-29 (d) reopening while closing keeps the layer` — 열림 정착 → render(false) → advance(100) → render(true) → 층 1 · 스피너 0 |
| (e) 닫기 | 닫는 동안 `content` 그대로, 위상 `closed`에서 거짓 | 기존 `EP-5 keeps the last layer mounted while closing …`(200ms 동안 층 1 → 0) + (f) |
| (f) 내용이 아직 없던 열기를 닫고 다시 열기 | 열림이 거짓이 되면 기다림을 버린다. 다시 열면 그 커밋부터 rAF 두 번 | 같은 파일 `EP-29 (f) a pending open restarts the wait` — render(true) → frame(폭 W · 스피너) → frame(rAF 1번 지남) → render(false) → render(true) → frame → 층 0 → frame → 층 1. 옛 rAF 2번이 살아 있으면 첫 frame에 층 1이 된다(M10) |
| (g) 열기 초점 (세션) | 프레임 초점 effect가 `content` 거짓→참 커밋에서 한 번 더 돈다 — 층의 뒤로·닫기 ∨ 층. 참→거짓 커밋은 초점을 옮기지 않는다 | 신규(EP-28 ④ 하네스 `entrypoints.interaction.test.ts` — 프레임 밖 원점 버튼이 필요하다) `EP-29 (g) focuses the layer after it mounts` — 버튼 A를 원점으로 열기 → (b) 순서 뒤 활성 요소가 활성 층 안 · 닫기 → 활성 A → 버튼 B로 옮김 → advance(200) → 활성 B 그대로 |

**ⓑ 본문 게이트 `SidePaneBody` (MD-10).** `ResizableSidePane.tsx:123`의 본문 `<div className="flex min-h-0 min-w-0 flex-1 flex-col">`를 대신한다.

| 분기 | 규칙 | UT 입력 (좌표) |
|---|---|---|
| (i) 문맥 없음 | 자식을 바로 그린다 · 스피너 0 · 등장 클래스 0 | 신규 `SidePaneBody.render.test.ts` `(i) renders children without a provider` — Provider 없이 `<ResizableSidePane>` |
| (ii) 문맥 거짓 | 자식 대신 `[data-side-pane-loading]` `role="status"` `aria-label=tr('common.loading')` · 클래스 `flex min-h-0 min-w-0 flex-1 items-center justify-center overflow-hidden` · 안에 `ArcSpinner` 하나 | `(ii) shows the centered spinner` — 자식 0 · 스피너 1 · 클래스 |
| (iii) 거짓 → 참 | 자식 · 본문 요소에 `motion-safe:animate-surface-in` · 스피너 0 | `(iii) enters the content after the spinner` |
| (iv) 처음부터 참 | 자식 · 등장 클래스 0 | `(iv) shows content at once` |

**자리.**

| 자리 | 운반 | 직접 oracle |
|---|---|---|
| ① `SidePaneSlot.tsx:26` | 슬롯 훅 호출 — `content`를 `SidePaneContentContext`로 `{node}`에 낸다 | 신규 `SidePaneSlot.interaction.test.ts` `EP-29 slot gates a resizable pane` — 자식이 실제 `ResizableSidePane`(width 432)인 슬롯을 닫힘 → 열림 → frame: 슬롯 폭 432 · 스피너 · 자식 본문 0 → frame ×2 → 자식 본문 · 스피너 0 · 등장 클래스. 그리고 ⓐ (a) |
| ② `RightPanelFrame.tsx:113` | 프레임 훅 호출 — `content`를 문맥으로 낸다 · 초점 effect에 넘긴다 | ⓐ (b)~(g) |
| ③ `RightPanelFrame.tsx:255` | 프레임의 본문 셸 — 층 묶음이 게이트 안에 있다 | ⓐ (b)·(c) — 층 수와 스피너 |
| ④ `DetailSidePane.tsx:42` | 예약 작업·플러그인 상세의 본문 셸 — 섹션이 게이트 안 | 신규 `schedulesScreen.detail.test.ts` `EP-29 행을 누르면 스피너 뒤 상세가 열리고 닫기 버튼에 초점` — 행 클릭 → 스피너 · 섹션 0 → frame ×3 → 섹션 · 활성 요소 = 닫기 버튼 · 신규 `ExtensionsCatalogView.interaction.test.ts` `EP-29 opens the detail after the spinner` — 스킬 행 클릭 → 스피너 → frame ×3 → 상세 · 닫기 버튼 초점 |
| ⑤ `ArtifactsView.tsx:101` | 산출물 뷰어의 본문 셸 | 신규(가짜 DOM — 지금 `ArtifactsView.render.test.ts`는 정적 렌더라 (a)만 지난다) `EP-29 shows the spinner before the viewer` — 뷰어 없이 그린 뒤 `viewer`를 넘김 → 스피너 · `[data-viewer]` 0 → frame ×3 → 뷰어 |
| ⑥ `RightPanelFrame.tsx:180` | 층 초점 — 층이 마운트된 뒤 | ⓐ (g) |
| ⑦ `DetailSidePane.tsx:39` | 닫기 버튼 초점 — 셸 마운트가 아니라 본문(섹션) 마운트에 1회 | ④의 초점 단언 |
| ⑧ Electron 세션 프레임 | 실제 Chromium 프레임 순서 | 새 행 `open-content-order`(두 모드) — `probe.tsx` 측정 + `check-right-panel.mjs` `requiredMeasurements`에 이름 추가. 닫힌 패널에서 `toggleRightPanelTile('plan')` → 표본마다 {프레임 폭 · `[data-side-pane-loading]` 유무 · `[data-right-panel-layer]` 수 · 스피너·본문 중심}. ok = (폭 > 1 ∧ 스피너 ∧ 층 0) 표본 ≥ 1 ∧ 마지막 표본 층 ≥ 1 · 스피너 0 ∧ 본문 폭 ≥ 12px 표본의 스피너 중심 오차 ≤ 1px. `firstMotionMs`(조작 → 첫 폭 > 1 표본)는 기록만 |
| ⓐ 신규 — 훅 `content` 규칙 | 내용 마운트 시점 | ⓐ 표 7입력 |
| ⓑ 신규 — `SidePaneBody` | 문맥 → 스피너 ∨ 자식 | ⓑ 표 4입력 |

**선택 적대 증거.** oracle이 순서·배선 존재를 단언하므로 방향을 따로 입증한다. 자리마다 하나씩이다.

| ID | 변이 | 심을 자리 | red가 나야 할 좌표 |
|---|---|---|---|
| M1 | 본문이 문맥을 무시하고 자식을 그린다 | ⓑ | ⓐ (b)(c) · 자리 ①④⑤ · ⑧ |
| M2 | rAF 둘 → 하나 | ⓐ | ⓐ (b)(c)(f) |
| M3 | Provider 제거 | ① · ② 각각 | 그 호스트의 좌표(① 또는 ⓐ (b)) |
| M4 | 프레임 초점 effect에서 `content` 제거 | ⑥ | ⓐ (g) 첫 단언 |
| M5 | `DetailSidePane` 초점을 셸 마운트에 둔다(지금 코드) | ⑦ | ④ 초점 단언 |
| M6 | 등장 클래스 제거 · 항상 붙임 | ⓑ | (iii) · (iv) |
| M7 | 닫는 중 재열기에서 `content` 초기화 | ⓐ | (d) |
| M8 | 초점 effect가 `content` 참→거짓에도 돈다 | ⑥ | ⓐ (g) 둘째 단언 |
| M9 | 처음 열린 마운트에서 `content = false` | ⓐ | (a) |
| M10 | 닫을 때 기다림을 취소하지 않는다 | ⓐ | (f) |
| M11 | 문맥 없음에서 스피너 | ⓑ | (i) |

**선언 경계.** 이 계약이 일부러 다루지 않는 형태다.

- ① 닫는 동안 나가는 층의 보임(D-037) — X5-exit-hidden과 RV-exit-term의 닫는 중 효과.
- ② 타일 안 데이터 불러오기(타일이 그리는 ‘불러오는 중…’ 글·빈 상태)는 이 스피너가 아니다.
- ③ 열린 채 세션 이동·층 push/pop·라우팅 패널의 항목 교체는 열기가 아니다 — 스피너 없이 기존 전환(D-002 · EP-14 ③ 등장).
- ④ 가짜 DOM은 그리기를 모른다 — “폭 > 0 프레임이 내용 없이 그려짐”은 자리 ⑧만 직접 본다. M2(rAF 하나)를 ⑧이 가르는지는 측정하지 않았고, 그 변이는 ⓐ 입력이 잠근다.
- ⑤ 첫 움직임까지의 시간은 판정하지 않는다(`firstMotionMs` 기록). 폭 전환은 메인 스레드 레이아웃이라 내용 렌더가 움직임 도중에 끼면 그 사이 프레임이 늦을 수 있다(D-017과 같은 축).
- ⑥ 스피너의 최소 표시 시간·깜빡임 억제는 없다 — 내용이 두 프레임 만에 준비되면 스피너는 두 프레임만, 그것도 불투명도가 오르는 중에 보인다.

### 30-F. Technical Design

```text
AS-IS  열기 → 커밋1(폭 0 · 내용 마운트) → rAF → 폭 W 전환 시작
TO-BE  열기 → 커밋1(폭 0 · 스피너) → rAF → 폭 W 전환 시작(스피너) → rAF → rAF → content=true → 내용 등장
       useSidePaneOpenTransition(open, reduced) → { displayed, phase, content }
       RightPanelFrame ─┐
       SidePaneSlot  ───┴ <SidePaneContentContext value={content}> … <ResizableSidePane> … <SidePaneBody>{children}
```

| 파일 | 책임 | 레이어 |
|---|---|---|
| `shared/hooks/useSidePaneOpenTransition.ts` | `content` 출력 — ⓐ 규칙. 이중 rAF와 그 취소는 훅 안에만 둔다 | shared |
| `shared/ui/SidePaneBody.tsx`(신규) | `SidePaneContentContext` · `SidePaneBody` — ⓑ 규칙, `ArcSpinner` · `common.loading` 재사용 | shared |
| `shared/ui/ResizableSidePane.tsx` | `:123` 본문을 `SidePaneBody`로 바꾼다 | shared |
| `shared/ui/SidePaneSlot.tsx` | Provider로 `{node}`를 감싼다 | shared |
| `shared/ui/DetailSidePane.tsx` | 닫기 버튼 초점을 본문 마운트로 옮긴다(섹션 안 자식의 effect 또는 콜백 ref — 다시 그리기마다 초점을 옮기지 않는다) | shared |
| `features/chat/components/rightpanel/RightPanelFrame.tsx` | Provider · 초점 effect가 `content` 거짓→참에서 한 번 더 돈다 | feature |
| 위 27파일 중 열고 바로 내용을 찾는 케이스 | 프레임 흘림을 더한다 — 게이트를 끄는 테스트 전용 경로를 두지 않는다 | test |
| `scripts/right-panel/probe.tsx` · `scripts/check-right-panel.mjs` | `open-content-order` 행 · 열기 뒤 층을 바로 찾는 기존 행에 프레임 대기(판정 기준은 그대로) | scripts |
| `docs/arch/frontend/design-components.md` | `ArcSpinner`(우측 패널 열기 쓰임) · `ResizableSidePane` · `SidePaneSlot` · `SidePaneHost` · `DetailSidePane`(열기 순서·초점) 행 + 새 `SidePaneBody` 행 | 문서 |

- shared 안 import만 늘어난다 — boundaries 영향 없음. 새 CSS·`@keyframes` 없음(Tailwind 유틸과 기존 `animate-surface-in`·`animate-spin`).
- 층의 기존 클래스(`panel-enter-forward` · 세션 교체 `animate-surface-in`)는 그대로다. 본문 등장 클래스는 `SidePaneBody`의 본문 요소에 붙는다.
- 슬롯의 내용 교체 등장(`SidePaneSlot.tsx:78`)과 겹치지 않는다 — 열린 채 바뀐 새 내용은 문맥이 처음부터 참이라 (iv)다.

### 30-G. 운영 gate

| Gate | 이유 | 증거 / 명령 | 실패 범위 |
|---|---|---|---|
| app subtree | `app/**` 변경 | `app/AGENTS.md` 로컬 확인 목록 전부 | 이번 변경 유발 실패 |
| Electron | 자리 ⑧ · 기존 열기 행 회귀 | `xvfb-run -a node scripts/check-right-panel.mjs` — 새 행 포함 전 행 | exit 1만 blocking. `long-task-observation`은 판정 밖(D-017) · exit 3은 미판정 |
| 합성·경계 | 새 CSS 없음 · renderer 경계 | `node scripts/check-compositor-rules.mjs` · `node scripts/check-ui-thread.mjs` | 이번 변경 유발 실패 |
| repository | handoff 산출물 | INDEX 행 · trailer 파싱 | 현재 변경만 |

### 30-H. 인계 (구현 r6)

- verify 5 D-14: 일반 타일을 확대한 채 검색을 열면 스택은 그대로이고 확대만 풀린다는 대조 입력(X5-viewer red).
- round 60: EP-10 ⑤ · EP-5 ② 줄 범위를 `term_mutants.mjs`로 돌리고 `항 변이 K/K`를 적는다. ΔV11이 `RightPanelFrame.tsx`를 바꾸므로 줄 범위는 r6 트리에서 다시 잡는다. `:262` 항 변이 중 닫는 중 보임에만 닿는 것은 경계 ①로 분류한다.
- ΔV11: ⓐ ⓑ 구현 · 자리 ①~⑧ 좌표 · 등록 변이 M1~M11 · 검색 C로 새 자리 줄 번호 고정 · 카탈로그 행 갱신.

## 29. ΔV10 — verify 2 PLAN_GAP 정정: 닫기 초점 순서 · 같은 키의 하네스 변경 · 프레임 전환 좌표 (설계 정정)

**판정: verify 2의 PLAN_GAP 두 건을 모두 채택하고(D-2 → D-036·EP-28 · D-3 → EP-4‴ ⑦′), D-4의 선언 경계 문장과 EP-14 ② 좌표를 고친다.** verify 2회째 뒤의 설계 턴이라 열거 원문을 늘릴 수 있는 마지막 턴이다. 사용자 요구 변경이 아니므로 이번 노드에 확장 창이 다시 열리지 않고, ΔV6~ΔV9 노드만 verify 3까지 창 안이다. 기준 트리는 이 설계 커밋의 부모 `021653a`(앱 코드 = r1.7 구현 + 0335)이고 줄 번호는 그 트리다.

### 29-A. 발견 ↔ 처리

| verify 2 발견 | 분류 | 처리 | 열거 원문 |
|---|---|---|---|
| D-1 토글 닫기 “맨 위” 항 | 이행 | 규범 변경 없음 — 구현이 EP-4″ ② 입력(토글 + 스택 중간 대상 → 그 층까지 pop)을 더한다 | EP-4″ ② 그대로 |
| D-2 닫기 초점 원점(깊이 > 1) | 확장(창 안) | 채택 | D-036 · AC34 · EP-28 · VP-41 |
| D-3 같은 키의 하네스 변경 | 확장(창 안) | 채택 — 동치 아님(29-B 1~3행) | AC3″ · EP-4‴ ⑦′ · VP-03″ |
| D-4 EP-14 ② 프레임 배선 미잠금 | 이행 | 구현이 좌표를 만든다. 설계는 좌표를 프레임 렌더 테스트로 고정하고 경계 문장을 정정한다 | EP-14 ②′ · §25-E 경계 ①′ |
| D-5 r1.4 spec 미보존 | 기록 | 인계(29-G) | — |

### 29-B. 실측

| 대상 | 검색 · 명령 | N | 의미 |
|---|---|---|---|
| 같은 키의 하네스 변경 producer | `chatReducer.ts:2007~2030` `SET_MODEL` | 1 | `sessionId`가 없고 `agentKindLocked`가 아닌 초안은 `action.adapter`로 `backend`를 바꾼다. 세션 키(`activeKey`)는 그대로이고 Claude Code ↔ OpenCode는 종류도 `code` 그대로다 |
| 같은 키의 종류 변경 producer | `chatReducer.ts:1002~1004` `SET_AGENT_KIND` | 1 | 미전송·미잠금 초안에서 종류만 바뀐다 — 키·하네스 그대로 |
| 기존 증거 | `chatStore.harness.test.ts` `preserves an explicit harness through model hydration …` | 1 | 미전송 초안에서 `setModel(…, 'opencode', { explicitHarness: true })`가 같은 키의 `backend`를 `opencode`로 바꾼다 |
| 패널 테스트의 하네스 변경 입력 | `rightPanelStore.test.ts` `switchSession` 호출 | 14 · 같은 키의 하네스·종류 변경 0 | 하네스가 바뀌는 입력은 모두 키도 바뀐다(`a`↔`oc`) — `backend` 항을 지워도 관측이 같다(X-9) |
| 세션 교체 감지 자리 | `site_census.mjs` · EP-4‴ ⑦′ 검색 | 13줄 · 운반 12 · 목록 7 · 제외 5 · 미분류 0 | 29-D EP-4‴ ⑦′ |
| 닫기 초점 자리 | `site_census.mjs` · EP-28 검색 | 13줄 · 운반 11 · 목록 6 · 제외 5 · 미분류 0 | 29-D EP-28 |
| 닫기 경로 두 개의 초점 | `rightPanelStore.ts:87` · `:104` | 2 | 토글 닫기는 맨 위 층 원점만(`stack.at(-1)?.origin`), `close`는 뿌리 → 맨 위(`stack[0].origin ?? …`)다 — 같은 “닫기”가 두 규칙이다 |
| §5 “또는 transcript” | `RightPanelFrame.tsx:171~181` 초점 effect | 0 | 원점이 없으면 `top`이 없어 아무것도 하지 않는다 — transcript로 초점을 옮기는 장치는 없다 |
| Electron 판정의 공통 전환 장면 | `rg -n "SidePaneSlot\|SidePaneHost\|data-side-pane-slot\|data-collapsible\|useSidePaneOpenTransition" scripts/right-panel scripts/check-right-panel.mjs`(`app/`) | 0 | 라우팅 페이지 패널·도구 카드 펼침 장면이 Electron 판정에 없다 |
| 준비 프레임 유무 | verify 2 S32-08′ | `ok:true` | 상시 마운트된 프레임은 폭이 0에서 W로 한 번에 바뀌어도 CSS 전환이 폭을 움직인다 — Electron 판정은 준비 프레임(첫 커밋 폭 0)을 가르지 않는다 |
| Electron 바이너리 | verify 2 §1 · §3 | 있음 | `check-right-panel.mjs`가 exit 0·1로 돌았다 — §25-E 경계 ①의 전제(“Electron 바이너리 없음, exit 3”)가 이 컨테이너에서 틀렸다 |
| 훅 단위 좌표 | `rg -ln "useSidePaneOpenTransition" app/src -g '*.test.*'` | 0 | AC17이 적은 `useSidePaneOpenTransition.test.ts`는 없다 — 훅 분기는 `SidePaneSlot.interaction.test.ts`가 슬롯을 통해 지난다(r1.4 보고). 프레임 쪽 실행 구간은 아무 좌표도 지나지 않는다(D-4) |

### 29-C. 결정과 AC

D-036은 §3 Decision Ledger에 있다. AC 분모 33 → 34(AC34 신규 · AC3′ → AC3″).

| AC | 동작 기준 | 검증 수단 — 무엇을 단언하는가 | 프로덕션 도달 경로 |
|---|---|---|---|
| AC3″ (CHANGED — AC3′ 대체) | §20-D E1~E8 + 아래 E9~E11마다 세션 교체 뒤 스택·기억·`session`이 표의 값과 같다. 키·종류·하네스·열림이 모두 같으면 스택은 그대로다 | `rightPanelStore.test.ts` 예시마다 1케이스 · 프레임 좌표 1(EP-4‴ ⑦′ 표) | 초안 하네스·종류 선택 → `chatReducer` → `RightPanelFrame` effect → `switchSession` |
| AC34 (NEW) | 패널을 닫으면 초점이 D-036 순서로 간다 — 닫기 버튼(`close`)과 토글 닫기(제목 메뉴 `navigate(tile, toggle)`) 모두 같다 | `rightPanelStore.test.ts`의 `returnFocus`·`fallbackFocus` 쌍 · 프레임 렌더 테스트의 실제 초점(EP-28 표) | 닫기 버튼·토글 → `panelActions` → `commit` → `RightPanelFrame` 초점 effect → `focusPanelOrigin` |

| # | 시작(세션 · 스택) | 조작(같은 세션 키) | 결과 스택 · `session` | 기억 |
|---|---|---|---|---|
| E9 | Claude Code 초안 K [plan, 상세(subagent)] | 컴포저에서 하네스를 OpenCode로 | [plan] · `backend: 'opencode'` · 상세 층 닫힘 | code = plan 그대로 |
| E10 | OpenCode 초안 K [task] | 하네스를 Claude로 | [plan](Claude Code는 `task` 미지원 → 기본) · `backend: 'claude'` | code = task 그대로(대체는 기억 불변, D-013) |
| E11 | Claude Work 초안 K [task, 작업 상세] | 종류를 Code로 | [plan](기억 code 없음 → 기본) · `kind: 'code'` · 작업 상세 닫힘 | work = task 그대로 |

### 29-D. §10 EP-4‴ ⑦′ · EP-28 · EP-14 ②′

**EP-4‴ ⑦′ · 세션 교체 판정 (MD-01 · VP-03″ — EP-4″ ⑦ 대체).** EP-4″의 나머지 분기 ①~⑥·⑧·⑨는 그대로다. 자리 검색(`app/`에서): `rg -n 'backend' src/renderer/src/features/chat/store/rightPanelStore.ts src/renderer/src/features/chat/components/rightpanel/RightPanelFrame.tsx src/renderer/src/features/chat/lib/rightPanelStack.ts` → 13줄 · 자리 7 · 제외 5(`rightPanelStore.ts:22` 초기값 · `:94` 타일 대상 해석 — EP-2 · `RightPanelFrame.tsx:184·257·317` 하네스별 화면·런타임·정책 선택 — EP-3′ AR-03) · 타입 1(`rightPanelStack.ts:20`).

| 분기 | 규칙 | UT 입력 (좌표) |
|---|---|---|
| (i) 키가 바뀜 | 스택 = [기억(kind) 지원 ∨ 기본] · 상세·산출물·작업 상세 층 닫힘 · `direction = 'session'` · `returnFocus`·`fallbackFocus` 비움 | 기존 `rightPanelStore.test.ts` `AC3 E1~E8` |
| (ii) 같은 키 · 종류가 바뀜 | (i)과 같음 | 신규 `rightPanelStore.test.ts` `AC3″ E11` |
| (iii) 같은 키 · 하네스가 바뀜 | (i)과 같음 | 신규 `rightPanelStore.test.ts` `AC3″ E9`·`E10` |
| (iv) 키·종류·하네스 같음 · 열림이 바뀜 | 열림 → [기억 ∨ 기본] · 닫힘 → [] | 기존 `AC1 open state survives session switches` |
| (v) 키·종류·하네스·열림 모두 같음 | 아무것도 바꾸지 않는다 — 스택·방향·초점 그대로 | 신규 `rightPanelStore.test.ts` `AC3″ same session keeps the stack` — [plan, diff]에서 같은 인자로 다시 부르면 [plan, diff] |

| 자리 | 운반 | 직접 oracle |
|---|---|---|
| ① `RightPanelFrame.tsx:35` | 활성 세션의 하네스를 읽는다 | 신규 `entrypoints.interaction.test.ts` `AC3″ E9 a same-key harness change rebuilds the open frame` — 같은 활성 키의 초안(`sessionId: null`·`backend: 'claude'`·`agentKind: 'code'`)에서 [plan, 상세] → `chatActions.setModel(null, null, null, 'opencode', { explicitHarness: true })` → store `session.backend === 'opencode'` · 스택 [plan] · 프레임 `aria-hidden` 아님 |
| ② `RightPanelFrame.tsx:47` | 하네스를 `switchSession`에 넘긴다 | ①과 같음 |
| ③ `RightPanelFrame.tsx:48` | 하네스만 바뀌어도 effect가 다시 돈다 | ①과 같음 |
| ④ `RightPanelFrame.tsx:73` | 하네스가 다른 스택을 그리지 않는다(`current`) | ①과 같음 — 하네스 항을 지우면 교체 전 렌더가 Claude 스택을 OpenCode 화면으로 그린다. 이 표지가 정착 뒤 관측에 남지 않으면 구현자가 `동치`를 코드 근거와 확인 실행으로 보인다 |
| ⑤ `rightPanelStore.ts:57` | 세션 교체 판정의 하네스 항 | `AC3″ E9`·`E10` |
| ⑥ `rightPanelStack.ts:41` | 새 하네스의 기본 화면 | `AC3″ E10`(기본 `plan`) |
| ⑦ `rightPanelStack.ts:45` | 새 하네스의 기억 지원 검사 | `AC3″ E9`(지원 → plan) · `E10`(미지원 → 기본) |

- 종류 항(`rightPanelStore.ts:56`)은 검색 술어(`backend`) 밖이지만 분기 (ii)가 같은 판정식의 항으로 적는다 — ⑦이 분기 입력 E11로 잠근다.

**EP-28 · 닫기 초점 순서 (D-036 · MD-01 · VP-41).** 자리 검색(`app/`에서): `rg -n 'commit\(\[\]|returnFocus|fallbackFocus|isConnected' src/renderer/src/features/chat/store/rightPanelStore.ts src/renderer/src/features/chat/components/rightpanel/RightPanelFrame.tsx src/renderer/src/features/chat/harnesses/common/rightpanel/panelFocus.ts` → 13줄 · 자리 6 · 제외 5(`rightPanelStore.ts:40·41` `commit` 매개변수 선언 — 값은 ③이 운반 · `:63·64` 세션 교체가 비움 — EP-4‴ ⑦′ (i) · `RightPanelFrame.tsx:182` effect 의존 배열 — 닫기마다 `key`가 없어져 effect가 다시 돈다) · 타입 2(`rightPanelStore.ts:17·18`).

| 분기 | 규칙 | UT 입력 (좌표) |
|---|---|---|
| (a) 뿌리 층 원점이 있고 쓸 수 있음 | 뿌리 층(스택 맨 아래) 원점으로 | 신규 `rightPanelStore.test.ts` `AC34 (a)` — [plan(원점 A), diff(원점 B)]에서 `close()` → `returnFocus = A` |
| (b) 뿌리 층 원점 없음 | 맨 위 층 원점으로 | `AC34 (b)` — 닫힌 패널에서 산출물 열기 [기억(원점 없음), 산출물(원점 B)] → `close()` → `returnFocus = B` |
| (c) 뿌리 층 원점이 끊겼거나 `inert`·`hidden` 안 | 맨 위 층 원점으로 | `AC34 (c)` — (a)의 스택에서 `close()` → `fallbackFocus = B` · 기존 `panelFocus.test.ts` `restores fallback focus only after a removed or %s detail origin` |
| (d) 둘 다 없음 | 초점을 옮기지 않는다 | `AC34 (d)` — 세션 교체로 세운 [기억]에서 `close()` → `returnFocus`·`fallbackFocus` 모두 `undefined` · 기존 `panelFocus.test.ts` `preserves the existing no-fallback behavior` |
| (e) 토글 닫기 | (a)~(d)와 같은 순서 | `AC34 (e)` — (a)의 스택에서 `tile('diff', true)` → `returnFocus = A`·`fallbackFocus = B` |

| 자리 | 운반 | 직접 oracle |
|---|---|---|
| ① `rightPanelStore.ts:87` | 토글 닫기의 초점 쌍 — 지금은 맨 위 층 원점만 넘긴다(구현이 고친다) | `AC34 (e)` |
| ② `rightPanelStore.ts:104` | `close`의 초점 쌍 — 지금은 `fallbackFocus`를 넘기지 않는다(구현이 고친다) | `AC34 (a)~(d)` |
| ③ `rightPanelStore.ts:47` | 초점 쌍을 상태에 싣는다 | `AC34 (a)~(e)` |
| ④ `RightPanelFrame.tsx:41` | 프레임이 초점 쌍을 읽는다 | 신규 `entrypoints.interaction.test.ts` `AC34 closing returns focus to the root origin` — 프레임을 렌더하고 프레임 밖 버튼 A·B를 원점으로 [plan, diff]를 쌓은 뒤 닫기 → 활성 요소 A · A를 떼어 낸 뒤 닫기 → 활성 요소 B |
| ⑤ `RightPanelFrame.tsx:172` | 프레임이 `focusPanelOrigin(returnFocus, fallbackFocus)`를 부른다 | ④와 같음 |
| ⑥ `panelFocus.ts:5` | 끊긴·`inert`·`hidden` 원점을 건너뛴다 | 기존 `panelFocus.test.ts` 4케이스 |

- 두 닫기 경로가 같은 규칙을 쓰도록 `rightPanelStore.ts` 안 함수 하나(예: `closeFocus(stack)` → `[stack[0].origin ?? top.origin, top.origin]`)가 초점 쌍을 만든다 — 복붙 식 두 벌을 두지 않는다.
- 형제 슬롯 맞바꿈: 공용 함수 안에서 뿌리 ↔ 맨 위 순서를 뒤집으면(X-2) (a)·(e)가 red다.

**EP-14 ②′ · `RightPanelFrame`의 공통 열림 전환 배선 (MD-05 · VP-29 — EP-14 ② 좌표 대체).** 규칙은 EP-14 ② 그대로다(인라인 상태기계 대신 공통 훅). 자리 1 — `RightPanelFrame.tsx:113` `useSidePaneOpenTransition(t.open, reduced)`과 그 결과를 쓰는 `:190`(`data-phase`)·`:193`(폭·불투명도).

| 분기 | 규칙 | UT 입력 (좌표) |
|---|---|---|
| 일반 모션 열기 | 첫 커밋 폭 0 · `data-phase="opening"` → rAF 뒤 폭 W → 200ms 뒤 `open` | 신규 `RightPanelFrame.transition.test.ts`(entrypoints 하네스와 같은 가짜 DOM · `useReducedMotion`을 케이스별로 바꾼다) `EP-14 opens from zero width on the next frame` — Code 폭 520 |
| 일반 모션 닫기 | 즉시 폭 0 · `closing` → 200ms 뒤 `closed` | 같은 파일 `EP-14 closes to zero width before settling` |
| 축소 모션 | 첫 커밋부터 폭 W · `open`(닫기는 `closed`) | 같은 파일 `EP-14 reduced motion settles at once` |

- 선택 적대 증거: S32-08′(`reduced` 자리에 `true`) → 일반 모션 열기 red · `reduced` 자리에 `false` 고정 → 축소 모션 red · 훅 대신 `displayed = t.open` → 일반 모션 열기 red. 자리는 위 1자리다.

### 29-E. 선언 경계 정정

| 원문(유지 — 대체됨) | 정정 |
|---|---|
| §25-E 경계 ① “`check-right-panel.mjs`·실제 Chromium 프레임 측정은 이 환경(Electron 바이너리 없음, exit 3)에서 돌리지 못한다 — AC16·AC19는 가짜 DOM의 클래스·스타일·타이머로 판정하고 Chromium 실기는 CI·사람 몫이다.” | **경계 ①′** — AC16·AC19는 가짜 DOM의 클래스·스타일·타이머로 판정한다(Electron 판정에 라우팅 페이지 패널·도구 카드 장면이 없다 — 29-B). `check-right-panel.mjs`는 Electron 바이너리가 있는 환경에서 돌리고 exit 3만 미판정이다. 준비 프레임(첫 커밋 폭 0)은 Electron 판정이 가르지 못한다(S32-08′ `ok:true`) — 그 자리는 EP-14 ②′ 가짜 DOM 좌표가 잠근다 |
| §25-G “이 환경은 exit 3(미판정)으로 적는다” | 바이너리가 있으면 실행하고 결과를 적는다. exit 3일 때만 미판정 |
| VP-32 oracle “(Electron — 이 환경은 exit 3, CI·사람)” | `gate:xvfb-run -a node scripts/check-right-panel.mjs` `pairedWidth-*` — 바이너리 있는 환경에서 실행 |

### 29-F. V 변경 (ΔV10)

- 기준 V: `V1 + ΔV1 … ΔV9`. 변경 수준: R(AC3″·AC34) — 설계 정정이라 확장 창을 새로 열지 않는다.

| Node | 레벨 | 계약 | provenance | 기준선 출처 / 대체 |
|---|---|---|---|---|
| R-03 · AT-03 | R · AT | AC3″ — 같은 키의 종류·하네스 변경도 세션 교체 | CHANGED (ΔV10) | AC3′ 대체 |
| R-28 · AT-28 | R · AT | AC34 닫기 초점 순서 | NEW (ΔV10) | D-036 |
| MD-01 | MD | 스택 store — EP-4‴ ⑦′ 다섯 분기 · EP-28 닫기 초점 쌍 | CHANGED (ΔV10) | EP-4″ ⑦ 대체 |
| MD-05 | MD | 공통 열림 전환 — 프레임 배선 좌표 | INHERITED (ΔV6) | 좌표만 EP-14 ②′로 고정 |
| R-06 · AT-06 | R · AT | 스택 규칙(닫기·토글 닫기 경로가 바뀐다) | INHERITED (V1) | — |

| Pair | left ↔ right | requiredness | production path | 직접 evidence oracle | 선택적 적대 증거 | §10 |
|---|---|---|---|---|---|---|
| VP-03″ (CHANGED — VP-03′ 대체) | R-03 ↔ AT-03 | REQUIRED | 초안 하네스·종류 선택 → `chatReducer` → `RightPanelFrame` effect → `switchSession` → 스택 | EP-4‴ ⑦′ 표 — 분기 (i)~(v) 입력 · 자리 ①~⑦ 좌표 | required — `rightPanelStore.ts:57` `backend` 항 제거(X-9) → E9·E10 red · `:56` `kind` 항 제거 → E11 red · `RightPanelFrame.tsx:48` 의존 배열의 `backend` 제거 → 프레임 좌표 red · VP-03′의 “미지원 대체가 기억을 덮는 변이(E5 red)” 이관 | EP-4‴ ⑦′(7) |
| VP-13″ (CHANGED — VP-13′ 확장) | MD-01 ↔ UT-01 | REQUIRED | `navigateStack` · `panelActions` | VP-13′ 좌표 + EP-4‴ ⑦′ · EP-28의 `rightPanelStore.test.ts` 입력 + D-1 입력(토글 + 스택 중간 대상 → pop-to) | required — VP-13 pop-to 분기 제거 · X-5 “맨 위” 항 제거 → D-1 입력 red · VP-13′ 닫힌 패널 예외 변이 이관 | EP-4‴(9) · EP-28(6) |
| VP-41 (NEW) | R-28 ↔ AT-28 | REQUIRED | 닫기 버튼·토글 → `panelActions` → `commit` → `RightPanelFrame` 초점 effect → `focusPanelOrigin` | EP-28 표 — 분기 (a)~(e) 입력 · 자리 ①~⑥ 좌표 | required — 뿌리 ↔ 맨 위 순서 뒤집기(X-2) → (a)·(e) red · `close`의 `fallbackFocus` 제거 → (c) red · 토글 닫기를 맨 위 원점만으로 되돌림 → (e) red | EP-28(6) |
| VP-29 (INHERITED — 좌표 보완) | R-17 ↔ AT-17 · MD-05 ↔ UT-05 | REGRESSION | `RightPanelFrame` → 공통 훅 → 폭·`data-phase` | EP-14 ②′ 표 3입력 + `SidePaneSlot.interaction.test.ts` 기존 케이스 | required — EP-14 ②′의 세 변이 | EP-14 ②′(1) |
| VP-06 (INHERITED) | R-06 ↔ AT-06 | REGRESSION | 진입 → store → 프레임 | 기존 `AC6` 좌표 + VP-41 · VP-13″ | — | EP-4‴ |

- `SUPERSEDED` 이관: VP-03′ → VP-03″(선택 증거 E5 변이 포함) · AC3′ → AC3″ · EP-4″ ⑦ → EP-4‴ ⑦′ · EP-14 ② 좌표(“AC17 · VP-32”) → EP-14 ②′. 폐기되는 증거 없음.
- 규칙 칸 ↔ 입력: EP-4‴ ⑦′ 5분기 → 입력 (i) E1~E8 · (ii) E11 · (iii) E9·E10 · (iv) AC1 · (v) 같은 세션 1 · EP-28 5분기 → 입력 5 · EP-14 ②′ 3분기 → 입력 3.

### 29-G. 인계

- 구현(r3): D-1 입력 · EP-4‴ ⑦′ 새 입력 4(E9·E10·E11·같은 세션) + 프레임 좌표 1 · EP-28 코드 정정 2자리(①②)와 입력 5 + 프레임 좌표 1 · EP-14 ②′ 새 파일 3입력. 제품 코드 변경은 EP-28 ①②뿐이다.
- ⑦ 전수 잔여(verify 1 §4 · verify 2 메타)는 구현자 sweep의 분모다 — `S/N`과 남긴 항목을 적는다. ΔV6 등록 변이를 포함한 sweep spec·결과를 `impl-r3/`에 남긴다(D-5).
- 운영 gate: §7-A + §25-G 정정(29-E) — `check-right-panel.mjs`는 이 컨테이너에서 실행해 결과를 적는다.

## 28. ΔV9 — 노란 점 = 켜졌지만 인증 안 됨 (사용자 요구)

**판정: 사용자 요구 1건(2026-12-01)이다.** 같은 날 상세 머리 아이콘 40px 요청은 한 줄 변경이라 handoff 밖 커밋(`Handoff: none`)으로 처리했다(D-031 배치는 그대로).

### 28-A. 실측

| 대상 | 지금 | D-035 뒤 |
|---|---|---|
| 사용자 MCP 상세 보조 줄 | `managedConnection(하네스 항목)` — Claude 전역 목록의 상태는 `configured`라 켜지면 초록 ‘활성화’. 인증 값이 없어도 같다 | 켜짐 + `authEnvKey && !hasAuth` → 노랑 ‘인증 필요’ |
| 네이티브·관리 MCP | 켜짐 + 상태/관측 `needs-auth` → 노랑(D-032) | 그대로 |
| 내장 서비스 상세 보조 줄 | `providerTone` — 인증 필요한 서비스의 `none` → 회색 ‘연결 안 됨’ · 로그인 프리의 연결 정보 없음 → 회색인데 글은 ‘연결됨’ | 인증 필요 + `none` → 노랑 ‘인증 필요’ · 로그인 프리 + 연결 정보 없음 → 초록 ‘연결됨’ |

### 28-B. AC · V · §10

| AC | 동작 기준 | 검증 수단 |
|---|---|---|
| AC33 | ① 사용자 MCP 상세: 토글 켜짐 + `authEnvKey` 있음 + `hasAuth=false` → 보조 줄 점 `amber` + ‘인증 필요’, `hasAuth=true`면 초록, 토글 꺼짐이면 회색 ② 관리·네이티브 MCP `needs-auth`(상태·관측) → `amber`(기존 입력 유지) ③ 내장 상세: 인증 필요 + `none` → `amber` + ‘인증 필요’ · `valid` → 초록 · 로그인 프리 연결 정보 없음 → 초록 ‘연결됨’ · 로그인 프리 연결 상태는 기존 표(idle 회색·checking 노랑·connected 초록·failed 빨강) | `connectionTone.test.ts`(`managedConnection` 인증 입력 3) · `providerRows.test.ts`(`providerTone` 4입력) · `ExtensionsCatalogView.interaction.test.ts`(사용자 MCP `hasAuth` false/true) · `ProviderDetail.render.test.ts`(점·글) |

| Pair | left ↔ right | requiredness | 선택적 적대 증거 | §10 |
|---|---|---|---|---|
| VP-40 | R-27 ↔ AT-27 · MD-08 ↔ UT-08 (AC33) | REQUIRED(NEW · MD-08 CHANGED) | `managedConnection`의 인증 분기 제거 · 꺼짐 우선 순서 뒤집기 · `providerTone` 인증 필요 분기 제거 · 로그인 프리 초록 분기 제거 · 배선(`ExtensionsCatalogView`가 `needsAuth`를 넘기지 않음) → red | EP-27 |

**EP-27** — ① `connectionTone.ts` `managedConnection(resources, { needsAuth })`: 꺼짐 → 회색이 먼저, 켜짐 + `needsAuth` → 노랑 ‘인증 필요’(빨강 실패가 있으면 빨강이 이긴다) ② `ExtensionsCatalogView` 사용자 MCP 상세 → `needsAuth = !!server.authEnvKey && !server.hasAuth` ③ `providerRows.ts` `providerTone`·`providerRowMeta`: 로그인 프리 + 연결 정보 없음 → 초록 · 인증 필요 + `none` → 노랑 · 글 키 `skills.provider.status.needsAuth`(신규 ko ‘인증 필요’·en ‘Sign-in needed’).

- 선언 경계 — 네이티브 MCP가 인증 필요인지는 하네스가 알려야 안다(세션 관측). 세션을 연 적 없는 HTTP MCP의 OAuth 필요 여부는 이 화면에서 알 수 없다.

## 27. ΔV8 — 상세 머리 2행 3열 · 점 = 토글 상태 · 본문 세션 줄 제거 · 관리 MCP 토글 1개 (사용자 정정)

**판정: 사용자 정정 4건(2026-12-01)이다.** ΔV7 화면을 본 사용자가 머리 배치·점 동기화·본문 줄·관리 MCP 토글을 고쳤다. 다음 verify 2회 동안 이 노드 범위에서 창이 다시 열린다.

### 27-A. 요구 원문 ↔ 실측

| 원문 | 실측 | 처리 |
|---|---|---|
| “아이콘 … 2개 라인을 합친 형태의 공간 … 가운데 정렬 … 토글 스위치 및 케밥버튼도 … 2행 3열” | `PluginDetailHeader.tsx` — 1행 flex[아이콘+제목 \| 조작] · 2행 보조 줄이 전체 폭. 아이콘·조작은 1행에만 있다 | D-031 · AC29 |
| “토글스위치에 따라 공이 활성화 비활성화로 … 동기화 되지 않는다” | 점 색은 `connectionTone(resource.status)` — 토글 값(`selected`)을 보지 않는다. 쓰기 뒤 `status`가 `configured`·`installed`면 켜도 꺼도 회색 | D-032 · AC30 |
| “‘다음 입력에 적용 (1개 세션)’ 및 ‘<세션 아이디> 비활성화’ … 모두 제거” | `ExtensionChoice details` — `pendingSessions` 줄 · `observations` 줄 | D-033 · AC31 |
| “mcp 탭의 카드항목에 클로드, 오픈코드 각각 토글 … 1개로 전역 관리” | `CustomizeList` `managed()`·`ExtensionsCatalogView` `managedToggles()` — 하네스 항목마다 토글 + 로고 | D-034 · AC32 |

### 27-B. AC

| AC | 동작 기준 | 검증 수단 | 프로덕션 도달 경로 |
|---|---|---|---|
| AC29 | 상세 머리는 `[data-plugin-detail-header]` 그리드 3열이고 `[data-plugin-detail-icon]`(1열 · 2행 병합 · 세로 가운데) · `[data-plugin-detail-title]`(2열 1행 — 제목만) · `[data-plugin-detail-meta]`(2열 2행) · `[data-plugin-detail-actions]`(3열 · 2행 병합 · 세로 가운데). 보조 줄이 없어도 아이콘·조작 칸은 같다 | `PluginDetailHeader.render.test.ts` — 칸 4개의 열·행 클래스 · 보조 줄 있음/없음 2입력 | 상세 5종 → 템플릿 |
| AC30 | 상세 보조 줄 점·글이 토글 값과 같다: 꺼짐 → `slate` + ‘비활성화’ · 켜짐 + `failed` → `red` + ‘연결 실패’ · 켜짐 + `pending`·`needs-auth` → `amber` · 켜짐 + 그 밖 → `green` + 연결됨/활성화. 토글을 눌러 쓰기가 끝나면 점이 바뀐다 | `connectionTone.test.ts`(`toggleConnection` 입력 7) · `ExtensionsCatalogView.interaction.test.ts`(네이티브 상세에서 토글 → 점 `green`→`slate`) | 카탈로그 → 상세 보조 줄 |
| AC31 | 상세 본문에 ‘다음 입력에 적용’과 세션 관측 줄이 없다 — `pendingSessions`·`observations`가 있어도. 제한 사유·재시도는 남는다 | `mcpDetail.render.test.ts` · `ExtensionsCatalogView.interaction.test.ts` | 같음 |
| AC32 | 사용자 MCP·내장 서비스 카드와 상세 머리에 토글이 1개(로고 없음)다. 하네스 항목이 모두 켜졌을 때만 켜짐이고, 누르면 반대 값을 바뀌어야 할 각 하네스 항목에 1회씩 쓴다 | `CustomizeList.render.test.ts`(두 하네스 → switch 1 · 로고 0 · 켜짐 조건 2입력) · `ExtensionsCatalogView.interaction.test.ts`(누르면 `setGlobalExtension` 두 하네스 각 1회) | CustomizeList/상세 → `ManagedChoice` → `nativeMcp.toggle` |

### 27-C. V 변경 (ΔV8)

| Pair | left ↔ right | requiredness | production path | 직접 oracle | 선택적 적대 증거 | §10 |
|---|---|---|---|---|---|---|
| VP-35″ | R-22 ↔ AT-22 · MD-07 ↔ UT-07 (AC29) | REQUIRED(CHANGED) | 상세 → `PluginDetailHeader` | AC29 좌표 | required — 아이콘·조작 칸의 행 병합 제거 · 제목 칸에 아이콘 복귀 → red | EP-23 |
| VP-36″ | R-23 ↔ AT-23 · MD-08 ↔ UT-08 (AC30) | REQUIRED(CHANGED) | 토글 값·상태 → `toggleConnection` → 점 | AC30 좌표 | required — 꺼짐 분기 제거 · 켜짐 기본색 맞바꿈 → red | EP-24 |
| VP-38 | R-25 ↔ AT-25 (AC31) | REQUIRED | `ExtensionChoice details` | AC31 좌표 | required — 두 줄 각각 복원 → red | EP-25 |
| VP-39 | R-26 ↔ AT-26 · MD-09 ↔ UT-09 (AC32) | REQUIRED | 관리 항목 → `ManagedChoice` → 쓰기 | AC32 좌표 | required — 켜짐 조건 `every`→`some` · 건너뜀 조건 제거 · 카드에 하네스별 토글 복원 → red | EP-26 |

### 27-D. §10

| EP | 자리 | 규칙 |
|---|---|---|
| EP-23 | `PluginDetailHeader.tsx` 머리 그리드 | AC29 칸 배치 — 아이콘 칸·조작 칸 `row-span-2 self-center` · 제목 칸은 제목만 |
| EP-24 | ① `connectionTone.ts` `toggleConnection(resource)` 신규 · ② `NativeResourceDetail` 보조 줄 · ③ `McpDetail` 보조 줄(관리 항목 대표 — 토글 1개와 같은 켜짐 조건) | AC30 규칙 |
| EP-25 | `ExtensionChoice.tsx` `details` 분기 — `pendingSessions` 줄 · `observations` 줄 삭제 | AC31 |
| EP-26 | ① `ExtensionChoice.tsx` `ManagedChoice` 신규(켜짐 = 모두 켜짐 · 쓰기 = 바뀌어야 할 항목마다) · ② `CustomizeList` `managed()` · ③ `ExtensionsCatalogView` `managedToggles()` | AC32 |

- 선언 경계 — 두 하네스의 쓰기 중 하나만 실패하면 토글은 다시 계산된 값(모두 켜짐이 아니면 꺼짐)을 보이고, 실패한 항목의 재시도는 본문(D-033 뒤에도 남는 재시도)이 맡는다.
- `strongestConnection`은 소비처가 0이 되면 지운다.

### ΔV8 self-review

- 원문 4건 → D-031~D-034, 대체 관계를 결정 칸에 적었다. 해석 1건(내장 서비스도 토글 1개)은 같은 관리 경로라 함께 적용한다.
- `ACTIVE 결정 ↔ AC` 대조: 충돌 0(갱신 메모).
- CHANGED VP-35″·VP-36″ · NEW VP-38·VP-39 REQUIRED, 자리별 등록 변이를 적었다.

## READY self-review (ΔV12)

- Decision: D-039~D-042 신규(사용자 결정 2026-12-03) · D-037 → SUPERSEDED(D-039) · D-038 → SUPERSEDED(D-040) · D-001 저장 키의 폭 부분 → D-039. `ACTIVE 결정 ↔ AC` 대조는 갱신 메모 ΔV12 줄 — 충돌 0.
- 조건절 재해석: 원문 다섯 문장을 31-A와 결정 칸에 그대로 인용했다. 원문이 정하지 않은 칸 다섯(저장 키 이름 · 옛 키 처리 · 라우팅 폭 · 다시 그려질 때의 폭 · 픽스처 저장 폭)은 31-A 설계자 기본값 표에만 두고 결정 칸의 이유에 “설계자 기본값”으로 표시했다(round 61 교훈).
- 실측: 검색 W 30줄 · 운반 후보 25 · 목록 18 · 제외 12 · 미분류 0(`site_census.mjs`) · main의 `rightPanelWidth` 0 · 폭을 넘기는 테스트 11 · `<Activity` 0 · 종류별 폭 실기 4행 · 앱 diff `c8c8d662..41d6cc6f` 0줄.
- V: 유효 V `V1 + ΔV1 … ΔV12`. CHANGED R-04′·MD-02′·AR-01′·R-29′·SD-01′ → VP-04″·VP-14′·VP-11′·VP-42′·VP-10′ REQUIRED · 영향받은 INHERITED R-01·R-02·R-11 → VP-01″·VP-02·VP-17/VP-32 REGRESSION · 코드 불변 MD-05′·MD-10·AR-04 → VP-43~45 NOT_REQUIRED(verify 6 PASS 좌표).
- 규칙 칸 ↔ 입력: 자리 ② 5분기 ↔ 입력 5 · ⑩ 3분기 ↔ 입력 3 · ⑪ 4분기 ↔ 입력 4 · ⓡ 4자리 ↔ 좌표 4. 자리 ①~⑭ 모두 좌표가 있다(형 자리 ④⑤는 값을 넘기는 ⑥⑦ 좌표).
- “X가 쓰인다” 방향: 종류 이동의 “폭 그대로”는 WD4(폭이 종류를 탐)가, 저장은 WD5가, 자르기는 WD1이 지우면 red다. 재시작의 스피너 있음은 M1′, 다시 그려질 때의 스피너 없음은 M9′가 반대 방향을 입증한다.
- 선언 경계: 라우팅 폭 · 옛 키 이전 · 깊이 이동(D-042) · 다시 그리기 비용(D-041) · 재시작의 첫 닫힘 길이 · 창 크기 변경 전환 — 결정 또는 설계자 범위로 정한 것만이고 측정한 보호를 주장하지 않는다.
- SUPERSEDED 이관: VP-04′ → VP-04″ — (iv) 자르기 · (v) 드래그 중 전환 0은 잇고, 종류별 폭 입력 (i)~(iii)과 변이 “Code 기본 360”은 D-039로 폐기. AC35 분기 행 → AC35′.
- 창: 출처가 사용자 결정이라 동결 뒤 새 열거가 허용된다. 새 장치(행 `reenter-open` · 재시작 필드)는 사용자가 정한 동작(재시작 = 일반 열기 · 다시 그려질 때 무스피너)을 재는 좌표다.
- 운영 gate: 31-G. 관련 없는 기존 실패를 새 blocking 범위로 만들지 않는다.

## READY self-review (ΔV11)

- Decision: D-037·D-038 신규(사용자 결정 2026-12-03) · D-011 → SUPERSEDED(D-037). `ACTIVE 결정 ↔ AC` 대조는 갱신 메모 ΔV11 줄 — 충돌 0.
- 조건절 재해석: 원문 세 문장을 D-037·D-038·30-A에 그대로 인용했다. 원문이 정하지 않은 칸 넷(스피너 종류 · 적용 범위 · ‘로딩’ 범위 · 지연 기록)은 30-A에 설계자 기본값으로 따로 적었다.
- 실측: 훅 3(정의 1 · 호출 2) · `<ResizableSidePane` 3 · 라우팅 폭 명시 2/2 · 초점 자리 2 · `<ArcSpinner` 8 · 패널 테스트 27 · `DetailSidePane` 초점 테스트 0 · 앱 diff `18d4c460..HEAD` 0. `site_census.mjs` 검색 A(17줄 · 자리 5 · 제외 3) · 검색 B(4줄 · 자리 2 · 제외 2) 미분류 0.
- V: 유효 V `V1 + ΔV1 … ΔV11`. NEW R-29·MD-10·AR-04 → VP-42·VP-44·VP-45 REQUIRED · CHANGED MD-05′ → VP-43 REQUIRED · 영향받은 INHERITED R-05·R-16·R-17·R-28·SD-01·R-11 → VP-05·VP-28·VP-29·VP-41·VP-10·VP-17/VP-32 REGRESSION.
- 규칙 칸 ↔ 입력: ⓐ 7분기 ↔ 입력 7 · ⓑ 4분기 ↔ 입력 4 · 자리 8 ↔ 좌표 8. 라우팅 진입 3곳(예약 작업·플러그인·산출물)과 세션 프레임 모두 좌표가 있다.
- “X가 쓰인다” 방향: 게이트(M1)·호스트별 Provider(M3)·초점 배선(M4·M5)은 지우면 red인 좌표다. 이중 rAF(M2)는 프레임 단위 입력이 가른다 — Electron이 가르는지는 측정하지 않아 경계 ④로 적었다.
- 선언 경계: 측정·결정한 것만 — 닫는 중 보임(D-037) · 타일 안 로딩 · 열기 아닌 전환 · 가짜 DOM의 그리기 · 지연 수치 · 스피너 최소 시간.
- SUPERSEDED 이관: D-011 → D-037(규칙 전부 승계). pair 이관 없음 — MD-05′는 출력 추가라 VP-29의 기존 입력이 유효하다.
- 운영 gate: 30-G. 관련 없는 기존 실패를 새 blocking 범위로 만들지 않는다.

## READY self-review (ΔV10)

- Decision: D-036 신규(설계자 — D-2 채택). 사용자 결정 변경 없음 · `ACTIVE 결정 ↔ AC` 대조는 갱신 메모 ΔV10 줄 — 충돌 0.
- 조건절 재해석: §5 “또는 transcript”(V1 설계자 기본값, 사용자 문장 아님)만 D-036이 대체했다 — 사용자 원문 행 변경 0.
- 실측: 같은 키 하네스·종류 변경 producer 2(`chatReducer.ts:1002~1004`·`:2007~2030`) · 패널 테스트의 같은 키 변경 입력 0/14 · `site_census.mjs` 두 검색 미분류 0(EP-4‴ ⑦′ 13줄 · EP-28 13줄) · Electron 판정의 공통 전환 장면 0 · 훅 직접 테스트 0.
- V: 유효 V `V1 + ΔV1 … ΔV10`. CHANGED R-03·MD-01 → VP-03″·VP-13″ REQUIRED · NEW R-28 → VP-41 REQUIRED · 영향받은 INHERITED R-06·R-17/MD-05 → VP-06·VP-29 REGRESSION.
- 규칙 칸 ↔ 입력: EP-4‴ ⑦′ 5분기 ↔ 입력 5묶음 · EP-28 5분기 ↔ 입력 5 · EP-14 ②′ 3분기 ↔ 입력 3. 자리마다 좌표 — 프레임 자리(EP-4‴ ⑦′ ①~④ · EP-28 ④⑤ · EP-14 ②′)는 프레임을 실제로 렌더하는 좌표다.
- “X가 쓰인다” 방향: 프레임 배선(EP-14 ②′)은 훅 인자를 바꾸면 red가 나는 좌표 · 하네스 항(⑤)은 지우면 E9·E10 red · 닫기 초점 순서는 뿌리 ↔ 맨 위 맞바꿈이 red.
- 선언 경계: 측정한 것만 — Electron 판정이 준비 프레임을 가르지 못함(S32-08′ `ok:true`) · 라우팅 페이지·도구 카드 장면 0(29-B).
- SUPERSEDED 이관: VP-03′ → VP-03″(E5 변이 포함) · AC3′ → AC3″ · EP-4″ ⑦ → EP-4‴ ⑦′ · EP-14 ② 좌표 → ②′.
- 운영 gate: §7-A + 29-E 정정. 관련 없는 기존 실패를 새 blocking 범위로 만들지 않는다.

## READY self-review (ΔV6)

- 사용자 원문(25-A 3건 + 25-I 5건)을 결정 원문 칸에 두고 D-018~D-025로 보존했다. 질문 1건은 0284 결정 인용으로 판정하고 변경하지 않았다. `ACTIVE 결정 ↔ AC` 충돌 0(§3 갱신 메모). AC 23개.
- NEW R-20~R-23·MD-07·MD-08 ↔ VP-33~36 REQUIRED. 0337에서 이관한 상태 점 증거는 VP-36이 받는다.
- EP-16 자리 4 · 제외 3, EP-17 자리 4 + 템플릿 — 25-I 검색 명령으로 센 값이다.
- NEW R-16~R-19·MD-05·MD-06 ↔ VP-28~31 REQUIRED, 영향받은 INHERITED R-11 ↔ VP-32 REGRESSION.
- EP-13 자리 3 · 제외 1, EP-15 자리 5 · 제외 2 — 25-B 검색 명령으로 센 값이다. 규칙 칸 분기(열기·닫기·반전·축소 · 자기/자식 이벤트·시한)마다 UT 입력을 적었다.
- 열린 입력 집합(새 라우팅 페이지)은 가드의 fail-closed 허용 목록으로 닫는다(AC18).
- 선언 경계 3 — 측정할 수 없는 Chromium 실기를 경계로 두고 사람·CI에 넘긴다.

## READY self-review (ΔV5)

- 사용자 원문 2건을 §24-A에 원문으로 두었다. D-017 ↔ AC13′ 충돌 0 · D-009·D-010 유지(§3 갱신 메모).
- CHANGED R-13·AT-13 ↔ VP-19′ REQUIRED. `SUPERSEDED` VP-19의 증거 이관과 빠진 단언의 행선지를 24-C에 적었다.
- EP-12 자리 5 · 제외 2 · 미분류 0. 적대 증거 (a)(b)를 이 턴에 실행했다 — (a) 세 입력 모두 `ok:false`, (b) 원본 false · 도구 true. 인용 테스트 2건의 실재를 grep으로 확인했다.
- 선언 경계 3(측정한 것만). AC 15개.

## READY self-review (ΔV4)

- 사용자 원문 1건과 질의 답 “들어온 순서대로”를 D-016으로 보존했다. 닫힌 패널 분기는 원문·답에 없어 기존 D-014 예외를 그대로 적용했다(새 제품 규칙 아님).
- `ACTIVE 결정 ↔ AC` 대조 충돌 0(§3 갱신 메모). AC 15개.
- NEW·CHANGED 노드 R-15·AR-02·MD-01·MD-04 ↔ VP-22·23·13′·24 REQUIRED, 영향받은 INHERITED 3개 REGRESSION(VP-25~27).
- EP-11 A 8/9 · B 13/14 · ⑨′ 1 — `site_census.mjs` 미분류 0. 규칙 칸 분기마다 입력이 있다.
- 구 기대를 단언하는 기존 테스트 1건을 고칠 대상으로 명시했다.

## READY self-review (V1 + ΔV1 + ΔV2 + ΔV3)

- [x] ΔV3: 2차 리뷰 2건 모두 판정·반영 — 기각 0. 새 결정 없음(D-011·D-014 정합 정정).
- [x] ΔV3: VP-01 → VP-01′, EP-4′ → EP-4″ 대체 포인터를 구 행에 남겼다.
- [x] ΔV3: 규칙 칸(EP-4″ 9분기) ↔ 입력(VP-03′·VP-06·VP-20′) 대응 · AC 수 불변(14).

## READY self-review (V1 + ΔV1 + ΔV2)

- [x] ΔV2: 리뷰 지적 7건 모두 §20-A에 판정·반영 위치가 있다 — 기각 0.
- [x] ΔV2: D-003 → D-011, D-006 → D-013 SUPERSEDED · 새 결정 D-011~D-015 ↔ AC 대조 충돌 0(§3 갱신 메모).
- [x] ΔV2: CHANGED AC는 §7 구 행에 포인터, §20-B가 대체 — AC 총 14(AC1~AC14, AC10은 R-R1 회귀).
- [x] ΔV2: 규칙 칸 ↔ 입력 칸 1:1(§20-G 마지막 줄) · 새 pair마다 좌표·§10.
- [x] ΔV2: EP-6′ 분모를 이번 턴에 실측(60파일 421줄) — 완료 조건 0.
- [x] ΔV2: 0331과 공통 동작 4항목 일치(§20-H).

## V1 READY self-review (ΔV1 종합 판정 대기 — ΔV2에서 종합)

- [x] Decision Ledger가 질의 답 2건·피드백 4건·설계자 기본값(D-007·D-008)을 보존한다.
- [x] Part I만으로 완료 상태가 보인다.
- [x] 조건절을 재해석하지 않았다 — “관련 코드도 모두 제거” → EP-6 완료 조건 0, “닫기는 패널 전체” → EP-4 ⑥.
- [x] 사용자 결정(질의)과 조사 사실을 갈랐다.
- [x] 수치·앵커 실측 — §8 검산(진입 18 = 15 + 3).
- [x] 후보 표 겹침: 0327 행 `usePanelSelection.ts:60`(다른 패널 선택 범위 해제)은 패널 선택이라 스택 층 닫힘(EP-4 ⑦)과 겹친다 — 그 형태가 실제 결함으로 보이면 승격, 이번엔 경계.
- [x] 각 AC 행동 단언·검증·경로.
- [x] Baseline V · NEW node마다 REQUIRED · 회귀 1 REGRESSION.
- [x] pair 좌표·§10 · 적대 증거는 방향 확인 필요 pair만.
- [x] 규칙 칸 분기 ↔ 입력: EP-4 7분기 → VP-03·VP-06 입력 · EP-5 4분기 → VP-14 입력.
- [x] 선언 경계 · 열린 입력 해당 없음.
- [x] 운영 gate 열거.
- [x] 사람 실기 0 · 전환은 Electron.
- [x] structural proxy 단독 AC 없음 — AC7 음성은 AC6 양성과 짝.
- [x] 배타 상태: 전환 상태 union 4값 · 스택 층 union(`tile`·`detail`·`taskDetail`·`artifact`).
- [x] 신규 계약 SSOT·강제·seam.
- [x] 부팅/등록 소비처 — §12.
- [x] one-way door — 설정 키(§6·§17).
- [x] 게이트 명령 충돌 없음.
- [x] ACTIVE ↔ AC 대조 — §3.
- [x] 산출물 문장 규칙.

---

> **[구현자 기입]** 이하는 구현 턴에서 채운다. 절차 정본은 [`handoff-impl/SKILL.md`](../../../.agents/skills/handoff-impl/SKILL.md).
> EP-4·EP-5는 신규 파일이라 구현 직후 **분기 ↔ 자리 대응표**를 `강제 지점 전수`에 고정한다(규칙 칸 분기 수와 같아야 한다).

## [구현자 기입] 설계 리뷰

### r1.3 · ΔV4 (Claude — 사용자 지시 “331~332 코덱스의 작업을 이어서 하라”)

- 판정: Codex 구현(D-016·AC15 — 상세 선택을 층으로, 타일 안 뒤로 제거)은 §23 계약을 따른다. 이번 턴은 그 구현이 깨뜨린 gate를 고치고 sweep으로 자리를 닫았다. 설계 대비 차이·PLAN_GAP 0.
- **현재 결함 1건 — 선조치.** `TranscriptActionRow.tsx:31` 키보드 Enter·Space가 `e` 대신 전역 `event`의 `currentTarget`을 넘겼다 — typecheck error 2(`TS18048`·`TS2345`)이고, Enter로 연 상세의 진입 원점이 틀려 뒤로 뒤 초점이 돌아오지 않는다(D-008). `e.currentTarget`으로 고치고 키보드 입력 좌표를 더했다.
- 구 기대를 단언하던 기존 테스트: plan이 지목한 `entrypoints.interaction.test.ts` 1건은 Codex가 `AC15 pushes a detail over plan from the %s`(:145)로 바꿨다. 같은 꼴이 `CanonicalBackgroundContent.render.test.ts`에 12건 더 있었다 — 선택을 옛 store(`selection`)로 주고 타일 안 "목록으로"를 기대했다. 선택은 상세 층(`PanelNavigationContext`)으로 넣고, "목록으로" 3자리는 AC15대로 "머리 버튼 0 · 선택 제목"을 단언한다.
- Codex 구현의 세부(설계에 없던 것): 상세 층 선택이 정본 작업·호출 종류를 운반한다(`rightPanelStack.ts:9` `backgroundKind`). OpenCode 개요 → 에이전트 목록 → 상세 3층을 `layerKey` `detail:subagent-list`/`detail:subagent`로 가른다.

### §22 재구현

- Chromium에서 cold 동기 높이 읽기는 115회였다. 고정 중 가시 63·아래 36·위 2회, 읽기 중 가시 8·아래 6회였다. 읽는 화면 아래에 새로 등록한 6회만 첫 RO에 맡길 수 있었다. 가시·고정 행은 같은 React 커밋 안에서 실제 높이를 먼저 읽은 뒤 TanStack에 등록한다.
- 두 OpenCode 진입은 0~20행에 이어 403~419행을, Claude 복귀는 0~13행에 이어 289~299행을 마운트했다. 하단 고정 진입은 가상 목록의 첫 범위를 마지막 화면에서 시작한다. 부모 스크롤러가 실제 행·헤더·푸터로 최종 하단을 맞춘다. 검색과 저장된 읽기 위치는 기존 오프셋을 사용한다.
- 가상 목록은 키 집합이 같은 커밋에서도 브라우저 선택을 조회했다. 새 행 존재를 먼저 확인하고 새 행과 선택이 겹칠 때 기존 취소 규칙을 적용한다.


- D-011~015를 적용했다. 열림과 두 모드 폭은 기존 settings 채널에 저장하고, 세션·화면 기억은 창 안에 둔다. 기존 설정 파일을 읽을 때 누락한 필드만 해당 모드 기본값으로 채운다.
- 하네스 registry가 화면 내용을 고른다. `ChatTile`의 영속 프레임이 폭·초점·깊이를 소유한다. 프레임이 콘텐츠와 별도로 살아 있어야 출발 층이 사라진 후에도 폭이 줄어든다.
- 유효 V와 충돌하는 ACTIVE Decision을 발견하지 않았다. 일반·축소 모션 및 부하 예산은 단위 테스트와 별도로 실측했다.

## [구현자 기입] 강제 지점 전수 (§10 대조)

### r1.3 · ΔV4 EP-11 A·B · ⑨′ (§23-D)

검색(§23-D) 재실행 — EP-11 A 6줄(설계 9): 타일 안 복귀 버튼 3자리가 사라졌고 제외 1(`QuestionCard.tsx:223`)은 그대로다. EP-11 B 7줄(설계 14): `selectBackgroundItem(` 정의 1(제외) + `openSubagentTask(` 6. 세션 선택을 쓰던 자리 6곳은 상세 층 push(`panelActions.navigate`)·층 pop(`useDismissMissingSubagent`)으로 옮겨 검색 술어 밖이다 — 아래 표의 "→" 뒤가 지금 자리이고 변이도 그 자리에 심었다(재앵커).

**EP-11 A · 머리의 뒤로 버튼 — 8/8.**

| 자리 (설계 줄 → 지금) | 규칙 → 입력 | 직접 oracle 좌표 | 고장 |
|---|---|---|---|
| `claude/rightpanel/SubAgentTileContent.tsx:49`(제거) | 제목만 — 정본 × 깊이 1·2 | `backgroundDetail.render.test.ts` `AC15 shows one back button at depth two for each background header: canonical` · `CanonicalBackgroundContent.render.test.ts` 선택 머리 3건 | Q01 red(등록 변이 VP-22 정본) |
| `claude/rightpanel/LegacySubAgentTile.tsx:95`(제거) | 구 모델 × 깊이 1·2 | 같은 테스트 `: legacy` | Q02 red(VP-22 구 모델) |
| `opencode/rightpanel/tiles.tsx:147`(제거) | OpenCode × 깊이 1·2 | 같은 테스트 `: opencode` | Q03 red(VP-22 OpenCode) |
| `common/rightpanel/PanelBackButton.tsx:13` → `:8` | `canGoBack`일 때만 | 같은 테스트(깊이 1 → 0개 · 2 → 1개) | Q04 red |
| `common/rightpanel/RightPanelTile.tsx:62`·`:72` · `ArtifactViewer.tsx:58` | 머리마다 패널 뒤로 1개(기존) | 개요·일반·산출물 머리 → `backgroundDetail.render.test.ts` · `entrypoints.interaction.test.ts` · `Panel.lifecycle.test.ts` · `ArtifactViewer.actions.test.ts` | Q04b·c·d red |
| `common/rightpanel/TaskPanelContent.tsx:104` | `nav` 없음에서만 | `entrypoints.interaction.test.ts` `AC15 renders no own back button for a task detail inside the panel frame` · `returns to the overview from the standalone task detail back button` | Q05 red |

**EP-11 B · 상세 선택 진입·해제 — 13/13.**

| 자리 (설계 줄 → 지금) | 규칙 → 입력 | 직접 oracle 좌표 | 고장 |
|---|---|---|---|
| `AgentTaskBody.tsx:48`→`:50` · `SubagentNoticeRow.tsx:57` · `AgentTaskRow.tsx:91` · opencode `ToolCard.tsx:72` · (공통 `TranscriptActionRow.tsx:27`·`:31`) | transcript 진입 4 × [plan] · 클릭·Enter | `entrypoints.interaction.test.ts` `AC15 pushes a detail over plan from the %s` · `AC15 keeps the keyboard origin of the %s on the detail layer` | Q07a·b·c·d·e red |
| `store/chatStore.ts:3171` → `:3176~3192` | 층 push(닫힘이면 ⑨′)와 선택을 같은 시점에 · 정본 호출이 있으면 호출 키+`call` · OpenCode는 도구 ID | 열림 · 닫힘+기억 · 닫힘+기억 없음 → `backgroundDetail.render.test.ts` `AC15 walks back in entry order from a transcript card: %s` · `AC15 opens the canonical call of a transcript card as a call detail` · `AC15 keeps the OpenCode tool id when the session also has background records` | Q06·06b·06c red |
| `CanonicalBackgroundContent.tsx:135`·`:150` → `:143~152`·`:163~172` | 목록 → 상세 층(작업·호출 종류) | `AC15 pushes a detail from each list: canonical` · `… canonical standalone call` | Q08a·b red · Q08e green(동치 — `rightPanelStore.ts:71~77`가 원점 없는 진입에 포커스된 컨트롤을 원점으로 쓴다) |
| `LegacySubAgentTile.tsx:223` → `:219` | 목록 → 상세 층 | `AC15 pushes a detail from each list: legacy` | Q08c red |
| `opencode/rightpanel/tiles.tsx:129` → `:119` | 목록 → 상세 층 | `AC15 pushes a detail from each list: opencode` · `AC15 walks back in entry order from the OpenCode overview through its agent list` | Q08d green(동치 — 위와 같은 원점 대체) |
| `LegacySubAgentTile.tsx:96` · `SubAgentTileContent.tsx:50` · `tiles.tsx:151`(제거) | 타일 안 해제 없음 — 해제는 층 pop · 선택은 층에서 읽는다 | `AC15 reads the selection from the detail layer: %s`(정본 호출·작업, 구 모델, OpenCode) · 뒤로 1회 → 목록 | Q10a·b·c red · 검색 `rg -n 'selectBackgroundItem\(' app/src/renderer/src -g '!*.test.*'` → 정의 1줄(쓰기 0) |
| `LegacySubAgentTile.tsx:191` → `:137` `useDismissMissingSubagent` · 정본 `CanonicalBackgroundContent.tsx:81` · OpenCode `tiles.tsx:109` · 판정 `panelNavigation.ts:27~36` | 보이던 항목이 사라지면 pop · 첫 페이지 밖에서 연 키는 닫지 않음 | 완료 정리 · 정본 항목 제거 · 정본 피드 비움 · OpenCode 항목 제거 → `AC15 pops a disappeared background detail: %s` · `… : opencode` · `… when the canonical feed becomes empty` | Q09a·b·c·d·e red |

**EP-4″ ⑨′ · 닫힌 패널 예외 — 1/1.**

| 자리 | 규칙 → 입력 | 직접 oracle 좌표 | 고장 |
|---|---|---|---|
| `lib/rightPanelStack.ts:61` → `:65~71` (+ 목록/상세 키 `:30~32`) | 닫힘+기억 → [기억, 상세] · 닫힘+기억 없음 → [기본, 상세] · 열림 → push · 같은 상세 층 → 교체 | `rightPanelStack.test.ts` `AC15 opens a closed detail above the remembered tile` · `… above the default tile without memory` · `AC15 preserves open layers and replaces another selected detail in place` · `keeps process entry and the OpenCode overview list distinct from a selected agent` | Q11 red(등록 변이 VP-13′) · Q12 red · Q11b green(동치 — 목록 층 `selectedId: null`은 `tiles.tsx:68` 개요 안에서만 열린다) · Q11c (2차 — 기존 ⑨ 산출물 항) |

- 닫은 수: EP-11 A 8/8 · EP-11 B 13/13 · ⑨′ 1/1 = 22/22. 남긴 곳 없음. 동치 3건(Q08d·Q08e·Q11b)은 코드 근거와 함께 표에 적었다.
- 인용 테스트 부재(보고): VP-06(V1)이 좌표로 적은 `RightPanelFrame.render.test.ts` `AC6 renders one screen and a back button only when deeper`는 트리에 없다(`rg -l 'AC6 renders one screen' app/src` → 0). ΔV4 EP-11 A의 개요·산출물 머리 입력은 VP-22 쪽에 직접 더했다(`AC15 shows one back button on the overview header at depth two` · `ArtifactViewer.actions.test.ts` `AC15 puts exactly one panel back button on the artifact header`).
- pair 자기 상태: VP-22·23·24·13′ `SELF_PASS` · VP-25(REGRESSION) `SELF_PASS` — `rightPanelStore.test.ts` `AC6 pop-to, toggle close, idempotent back at root …` 통과 · VP-26(REGRESSION) `SELF_PASS` — 기존 EP-2 진입점 좌표가 필터 없는 vitest에서 통과 · VP-27(REGRESSION)은 아래 구현 보고의 `check-right-panel.mjs` 결과를 따른다.

### §22 재구현 자리

| 경로 | 직접 관측 | 남긴 곳 |
|---|---|---|
| VP-17·19 행 ref → 실측 → TanStack/RO | `TranscriptViewport.prepend.test.ts`에서 가시·고정 아래 99, 읽기 아래 초기 캐시 미기입 → RO 137 → 빈 borderBox 실제 148. 첫 observer 등록 전에 두 번째 가시 행도 이미 읽었다 | 예산은 실기 별도 |
| warm·불일치·보정 | 같은 행 캐시 52 → RO 69는 rect 0회. 가시 cold 71은 1회. 이전 노드 69 통지 후 새 노드 캐시와 virtualizer는 93. observer 없는 저장값 46은 실제 81로 바뀜 | — |
| 하단/읽기 진입·선택 | 50행 중 첫 커밋에 고정 [48,49], 저장된 읽기 [6,7]만 마운트. 키 순서만 바뀐 커밋과 새 키 커밋에서 선택 조회 0회·1회 | — |
| VP-17·18·19 실기 | 두 모드의 공통 경계·호스트·읽기/하단·깊이·포인터·세션 교체·산출물·표면. 표면 33×2는 130건에 포함 | AC13 50ms는 구현 보고에 기록 |

§22-B의 `vp`, `oc`에 `cc=app/src/renderer/src/features/chat/harnesses/claude/transcript/Timeline.tsx`를 더했다.

```sh
pattern='sizeCache|elementsCache|borderBoxSize|rect = element\.getBoundingClientRect|rect \?\? element\.getBoundingClientRect|scrollRef\.current\.getBoundingClientRect|ref=\{attachRow\}|attachingRows|attachedHeights|awaitingFirstObservation|startAtEnd|initialOffset|row\.getBoundingClientRect|viewportInstance|rangeCount === 0|selection: selectionPlace|options.getItemKey\(index\)|itemSizeCache.get\(currentKey\)|virtualizer.measureElement\(row\)'
node .agents/skills/handoff-verify/scripts/site_census.mjs --search "rg -n -H '$pattern' $vp $oc $cc" --sites "$vp:210-212,$vp:234,$vp:399-401,$vp:575-577,$vp:585-596,$vp:603-619,$vp:636-637,$vp:663,$vp:670-672,$vp:687-709,$vp:716,$vp:734-741,$vp:751,$vp:762-765,$vp:781,$vp:861,$vp:1207,$oc:141-145,$cc:142" --excluded "$vp:152-154,$vp:1015"
```

검색 50줄, 운반 후보 47, 목록 46, 제외 4, 미분류 0, 목록만 0. 제외는 prop 타입 3줄과 별도 헤더 observer 1줄이다.

| Pair | 계약/필드 | §10이 적은 지점 | 닫은 지점 | 재현 명령 / 관측 · 자리별 oracle 좌표 | 운반 항 · 구별 값 · 관측 | 남긴 곳 |
|---|---|---|---|---|---|---|
| 01′·04′·11 | EP-1′ 설정 | protocol 기본/부분 쓰기, IPC 타입, Tweaks 기본/로드, 프레임 쓰기 | 6자리 | `settings-store.test.ts` 기본/손상/부분/왕복, `TweakProvider.store.test.ts` 로드/쓰기, `rightPanelStore.test.ts` A→B | false·Work 360·Code 520, 100·2000 복구, 독립 저장 | — |
| 08·12 | EP-2 사용자 진입 | §8의 15개 UI 동작, 카드, 폭 | 17자리 | 아래 EP-2 표의 17개 단일 소거. 원복 후 8파일 57/57 통과 | 선택한 작업·process·subagent ID, 실제 스택과 설정 폭 | — |
| 02′·09·21 | EP-3′ 수명·자동 사건 | 프레임 배치, 구 wrapper, 계약, registry, 두 어댑터, 구 프레임. BEGIN/LOAD/RECV 및 사용자 액션 6종 | `ChatTile > RightPanelFrame`, registry `screen`, 수명 테스트 4쌍. 기존 자동 타일 배치 제거 | `Panel.lifecycle.test.ts` AC2, `Panel.render.test.ts` AC7, `chatStore.panelTiles.test.ts` AC9 | 세션 교체 전후 프레임 동일, 도착 층 교체, 비활성·닫힘 plan_review 무동작 | ChatTile 소유권 테스트에서 backend key 변이 1 red |
| 03′·06·13·20′ | EP-4″ 스택 | §21 ①~⑨ | ① 닫힘→X, ② 토글 닫기, ③ 기존 층 pop-to, ④ push=`navigateStack`; ⑤ back·⑥ close·⑦ switchSession·⑧ commit(memory)=store; ⑨ 닫힌 산출물→[root,viewer]=`navigateStack` | `rightPanelStore.test.ts`의 E1~E8, AC6, A2/A8/A9 및 `Panel.lifecycle.test.ts` | 지원하지 않는 task→plan 뒤 OpenCode 복귀 시 task, 산출물 뒤로 시 기존 화면과 스크롤 | EP-4″ 사용자 연산 9/9 분기 대표 변이 검출 |
| 04′·05·14 | EP-5 전환 | ① 열기 ② 닫기 ③ 모드·host ④ 드래그 | ①② `framePhase`·프레임의 outgoing/타이머, ③ `targetWidth`, ④ 프레임의 drag/finish | `rightPanelFrameState.test.ts`, Electron `pairedWidth`·`mode-width`·`resize-persistence` | 기본 360/520, host 690 시 450, 64px 드래그와 저장, 축소 모션 즉시 | — |
| 07′·15 | EP-6′ 폐기 | 기준 60파일 421줄. src/scripts 전체 | 구 grid 로직·계약·액션·수명 테스트 대체 | §20-G 명령 0줄. 테스트 fixture에 sentinel을 심어 같은 명령 정확히 1줄 | production·테스트·시나리오 3경로 포함 | — |
| 10·17·18 | EP-7·8 경계·깊이 | transcript/패널 공통 flex, 양방향 navigation, 중단/세션 이동 | 프레임만 폭 보간, 콘텐츠 층별 transform, 구 층 inert·aria-hidden | `check-right-panel.mjs`, `Panel.lifecycle.test.ts` | 읽기 위치·하단·폭·도착층 x·inactive·원점 버튼 | 일반 열기 2·닫기 9·종류별 폭 10/9 중간 표본. 136.78px에서 폭 반전. 읽던 글줄/하단 오차 0px. 두 모드 모두 외곽 경계와 폭 합 오차 0px |
| 19 | EP-9 앱 전환 | 앱 셸·라우트, 페이지, 공통 UI, 기능별 소유자 | 아래 소유자 표 | `scripts/right-panel/surfaces.tsx`가 실제 컴포넌트를 그리고 계산값을 수집 | 일반/축소별 opacity, sidebar/disclosure 폭·높이, 스위치 thumb 위치 | 33개 표면 × 2모드 66/66. 일반 설정 창은 중간값 3회. §10-A 장기 작업은 일반 6건·축소 2건 |
| 20′ | EP-10 산출물 | 카드 클릭, 활성 검사, 취소, 세션 정리, 검색, 뷰어/닫기 버튼 | 7자리, 카탈로그의 기존 독립 호스트 유지 | `artifactViewerStore.test.ts` A1~A7, `rightPanelStore.test.ts` A2/A8/A9, `Panel.lifecycle.test.ts` | 늦은 완료·실패 시 스택 불변, 정상 완료 시 원 세션에만 push. 재시도 실패 시 뒷면 복귀 | 실제 카드 A1~A9 모두 양 모드 통과 |

- §10 밖 운반 자리. `scripts/fixtures/harness-entry/main.tsx`, OpenCode 시나리오·settings mock도 신규 경계로 이관했다.
- 직전 verify의 고장 이력은 없다. 첫 구현 라운드다.

| Pair | requiredness | 자기 상태 | 직접 oracle 좌표 | 선택된 적대 증거 결과 |
|---|---|---|---|---|
| VP-01′ | REQUIRED | SELF_PASS | settings-store·TweakProvider·rightPanelStore AC1 | 기본 폭 360 고정 2 red, 세션/열림 적용 뒤집기 9 red |
| VP-02′ | REQUIRED | SELF_PASS | Panel.lifecycle AC2, Electron switch-* | 다섯 방향 모두 기존 프레임을 유지했다. ChatTile에 backend key 재도입 1 red |
| VP-03′ | REQUIRED | SELF_PASS | rightPanelStore E1~E8 | fallback 기억 덮어쓰기 4 red |
| VP-04′ | REQUIRED | SELF_PASS | rightPanelFrameState AC4, Electron mode-width/clamp/equal/native-drag | 기본 폭 2 red, host clamp 제거 1 red. 드래그 4표본의 transition=0s, 동일 폭 21표본=320px |
| VP-05 | REQUIRED | SELF_PASS | Electron pairedWidth-open/close, Panel.lifecycle | 일반 중간 표본 2/9, 축소 0/0. 199ms까지 구 층 유지, 200ms 후 제거. 즉시 unmount 변이 1 red |
| VP-06 | REQUIRED | SELF_PASS | rightPanelStore AC6, Panel.lifecycle back·초점 | pop-to 제거 3 red |
| VP-07′ | REQUIRED | SELF_PASS | §20-G rg와 registry·수명 양성 | 테스트 sentinel 0→1줄 |
| VP-08 | REQUIRED | SELF_PASS | 아래 EP-2 표, 8개 렌더 스위트 | 17개 단일 소거를 모두 검출했다. 17개 지점을 두 복사본에서 각각 원복 후 57/57 통과 |
| VP-09 | REQUIRED | SELF_PASS | chatStore.panelTiles AC9, chatReducer 세션/턴 | 닫힌 활성 세션, 열린 비활성 세션, 열린 활성 세션을 비교 |
| VP-10 | REQUIRED | SELF_PASS | Electron lifecycle-restart, 실제 ChatTile/TweakProvider/settings | 두 모드에서 [plan,diff,subagent]→뒤로 [plan,diff]→다른 Work [task]→닫기. 같은 settings host에서 창의 provider와 store를 두 번 재생성해 닫힘, 열림, Code 540px 및 메모리 초기화를 모두 검증 |
| VP-11 | REQUIRED | SELF_PASS | settings-store AC1 round-trips | 손상 복구 bounds 소거 1 red |
| VP-12 | REQUIRED | SELF_PASS | Panel.interaction·lifecycle, Panel.nativeEntries | VP-08의 17개 소거 및 실제 Electron 세 동작. 원래 스택에서 클릭한 대상 ID·상세 본문·닫힌 뒤의 빈 프레임을 확인했다 |
| VP-13 | REQUIRED | SELF_PASS | rightPanelStore AC6 | 기존 스택 pop-to 소거 3 red |
| VP-14 | REQUIRED | SELF_PASS | rightPanelFrameState phase·targetWidth | host clamp 소거 1 red |
| VP-15 | REQUIRED | SELF_PASS | §20-G rg | 테스트에 실제 잔여를 심어 1줄 |
| VP-16 | REGRESSION | SELF_PASS | Panel.lifecycle, ArtifactViewer.actions, ResizableSidePane | 초점·스크롤·가려진 상세·확대 복귀 |
| VP-17 | REQUIRED | SELF_PASS | Electron pairedWidth·읽던 글줄·하단 | 일반/축소 각 63 프레임에서 seam·외곽·폭 합 오차 모두 0px. transcript 고정폭 변이에서는 seam=0이지만 외곽/폭 합 오차 520px로 검출. §10-A 운영 예산은 별도 실패 |
| VP-18 | REQUIRED | SELF_PASS | Electron depth-forward/back/interrupt | 일반에서 진입 x=+505.5px, 복귀 −505.5px부터 수렴했다. 스냅 변이에서는 양쪽 x 표본 모두 0, 두 케이스 red |
| VP-19 | REQUIRED | SELF_BLOCKED | Electron surface-* 및 long-task-observation | 경로 9종 포함 표면 66/66 통과. 긴 대화를 연 상태에서 50ms 이상 작업이 일반 6건·축소 2건이었다 |
| VP-20′ | REQUIRED | SELF_PASS | 실제 카드·뷰어 A1~A9 × 2모드, artifactViewerStore 및 rightPanelStore | 활성 세션 검사 제거 1 red, 닫힌 산출물 예외 제거 2 red. A8에서 뒤로/Escape 후 두 번째 카드 초점 복귀 |
| VP-21 | REQUIRED | SELF_PASS | Panel.render AC7의 두 registry 계약, Panel.lifecycle AC2의 한 프레임 | 선택 증거 없음 |

### EP-2 진입점별 렌더와 단일 소거

분리한 두 앱 복사본에서 한 번에 한 줄의 동작만 비우고 해당 렌더 테스트를 실행했다. 표의 17개 변이가 모두 동작 단언에서 실패했다. 메뉴의 네 조합과 상태의 두 모드를 포함해 실패한 테스트는 21건이다. 각 실행 후 파일을 원복했고, 두 복사본의 17개 지점이 있는 파일을 작업 트리와 바이트 단위로 비교했다. 원복본에서 아래 일곱 스위트와 기존 `RightPanelTile.actions.test.ts`를 `vitest run --maxWorkers=1`로 함께 실행해 57/57 통과했다.

| # | 제거한 제품 코드 지점 | 렌더 테스트 파일 | 제거했을 때 관측한 결과 |
|---|---|---|---|
| 1 | `ChatTitleBar.tsx:219` 메뉴 토글 | `ChatTitleBar.render.test.ts` | 현재 메뉴 항목을 눌러도 스택이 비워지지 않았다. Claude·OpenCode × Code·Work 네 조합 실패 |
| 2 | `GitRow.tsx:151` 변경량 토글 | `entrypoints.interaction.test.ts` | 변경량 버튼을 눌러도 diff 스택이 비었다 |
| 3 | `PendingAssistantStatus.tsx:21` 백그라운드 열기 | `statusLine.background.test.ts` | 현재 상태를 눌러도 Code의 subagent와 Work의 task가 모두 비었다 |
| 4 | `ForegroundShellActions.tsx:80` 승격 후 열기 | `ForegroundShellActions.interaction.test.ts` | 셸 승격 요청은 성공했지만 subagent가 열리지 않았다 |
| 5 | OpenCode `tiles.tsx:129` 에이전트 선택 | `Panel.nativeEntries.test.ts` | 두 번째 에이전트 클릭 후 선택 ID가 `agent-b` 대신 null이었다 |
| 6 | OpenCode `tiles.tsx:211` 명령 선택 | `Panel.nativeEntries.test.ts` | 두 번째 명령 클릭 후 선택 ID가 `shell-b` 대신 null이었다 |
| 7 | OpenCode `ToolCard.tsx:69` 작업 상세 | `Panel.interaction.test.ts` | 작업 요약 위에 상세가 생기지 않아 깊이가 1에 머물렀다 |
| 8 | `AgentTaskBody.tsx:48` 상세 본문 버튼 | `entrypoints.interaction.test.ts` | `inspect-1`을 눌렀지만 선택 ID가 null이었다 |
| 9 | `AgentTaskRow.tsx:91` 에이전트 행 | `entrypoints.interaction.test.ts` | 같은 작업 행을 눌렀지만 선택 ID가 null이었다 |
| 10 | `SubagentNoticeRow.tsx:57` 완료 알림 | `entrypoints.interaction.test.ts` | 같은 작업의 완료 알림을 눌렀지만 선택 ID가 null이었다 |
| 11 | `TaskProgressList.tsx:118` 진척 항목 선택 | `entrypoints.interaction.test.ts` | 클릭한 행을 원점으로 하는 [plan, taskDetail] 스택이 비었다 |
| 12 | `TaskPanelContent.tsx:42` 사라진 작업 닫기 | `entrypoints.interaction.test.ts` | 로딩 중에는 선택을 유지했다. 로딩 종료 뒤에도 사라진 `agent:one`이 남았다 |
| 13 | `TaskPanelContent.tsx:108` 작업 상세 뒤로 | `entrypoints.interaction.test.ts` | 독립 상세의 뒤로 버튼을 눌러도 `agent:one`이 선택된 상태였다 |
| 14 | `RightPanelTile.tsx:52` 타일 닫기 | `entrypoints.interaction.test.ts` | diff 헤더의 닫기를 눌러도 [diff]가 남았다 |
| 15 | `RightPanelFrame.tsx:322` OpenCode 상세 닫기 | `Panel.nativeEntries.test.ts` | 실제 프레임 속 닫기를 눌러도 요약과 상세 두 층이 남았다 |
| 16 | `ArtifactCards.tsx:118` 준비된 카드 열기 | `ArtifactCards.lifecycle.test.ts` | 파일 미리보기는 준비됐지만 [plan, artifact] 스택이 비었다 |
| 17 | `RightPanelFrame.tsx:271` 포인터 해제 시 폭 저장 | `entrypoints.interaction.test.ts` | 80px 드래그 후 포인터를 놓아도 Code 600·Work 360 설정 쓰기가 없었다 |

별도 Electron/Chromium 창에서 실제 DOM 버튼 세 개를 눌렀다. 두 번째 에이전트와 두 번째 명령의 고유 ID·상세 본문을 각각 확인했고 상세의 닫기로 두 층이 모두 사라졌다. 프레임 드래그의 실제 포인터 입력과 모드별 폭 저장 결과는 EP-5에 있다.

### EP-9 사용자 조작과 화면 소유자

| 조작/사건 | 전후 | 화면 소유자 | 관측 |
|---|---|---|---|
| 경로 선택 | /new, /chat/:id, /projects, /projects/:id, /scheduled, /artifacts, /plugins, /agent, /captures | AppLayout의 route pattern이 바뀔 때 main 진입. 같은 chat route 안에서는 키 유지 | 실제 RouteSurface를 ROUTES 각 항목으로 전환하는 surface-route-* 실기. 누락됐던 /scheduled도 등록 |
| 시작·로그인·복원 | 부팅 대기→provider 로그인/다음 단계→앱 | BootScreen, FullFrameShell, GateLogin | surface-boot/gate/login-open |
| nav 접기, 섹션 클릭 | nav 248px→3.5rem, disclosure 본문→0 | Sidebar, SidebarSection. 드래그 동안 transition 비활성 | surface-sidebar-collapse/disclosure-close |
| 프로젝트·예약·산출물·확장 탭 선택 | 이전 목록→선택 탭 목록 | ProjectsScreen, SchedulesScreen, ArtifactsView, ExtensionsCatalogView의 keyed tabpanel | 네 화면 모두 surface-*-tab 실기 |
| 상세·설정 | 목록→상세, 일반→사용량·provider | DetailSidePane, SettingsModal | surface-detail-open과 surface-settings-open/tab 실기 |
| 사용자 토글·메뉴·모달 | 켜짐↔꺼짐, portal 열기↔닫기 | Toggle, Popover, Modal. 상태 정리·입력 즉시 해제 | surface-toggle, surface-popover-*, surface-modal-* |
| 검색·인증 만료·설치 | 검색 레이어·auth/installer 진입·dismiss | OverlayLayer, SearchModal, AuthExpiredModal, InstallerDialog | surface-search/auth/installer |
| 알림·개발 패널 | 오류 도착 및 만료, 디버그 접기 | ErrorToastHost 기존 4.6초 키프레임, FloatingPanel의 두 표면 | surface-toast-open/floating-close |
| 대화 전환·스트리밍 | 열기·신규 토큰·스크롤·깊이 이동 | 0331 history/streaming 및 0332 RightPanelFrame | transcript 스트리밍은 메시지 갱신마다 재생하지 않는다. 읽던 글줄과 긴 작업은 통합 실측에 연결 |

### EP-9 소유자별 단일 소거

통합 게이트와 별도로 `93843155`에서 UI 표면만 검사했다. 격리 복사본의 제품 소스 20곳에 조건부 결함을 넣어 번들 하나를 만들었다. Electron에서 매번 새 페이지를 열고 한 소유자만 바꿨다. 기존 `scripts/right-panel/surfaces.tsx`의 `measureSurfaces()`가 조작 전후의 실제 opacity, 너비, 높이, 스위치 thumb 위치를 읽었다. 일반 모션의 대상 33건 모두 끝값은 도달했지만 중간 표본이 0개여서 실패했다. 아홉 경로가 공유하는 RouteSurface는 한 자리로 셌다.

| 제품 소유자와 바꾼 자리 | 대상 관측 | 원복한 일반 모션 중간 표본 수 | 해당 소거의 중간 표본 수 |
|---|---|---:|---:|
| `RouteSurface.tsx:16` 진입 속성 제거 | route 9종 | 모두 3 | 모두 0 |
| `ProjectsScreen.tsx:121` 탭 진입 제거 | projects-tab | 2~8 | 0 |
| `SchedulesScreen.tsx:186` 탭 진입 제거 | schedules-tab | 2~8 | 0 |
| `ArtifactsView.tsx:158` 탭 진입 제거 | artifacts-tab | 2~8 | 0 |
| `ExtensionsCatalogView.tsx:142` 탭 진입 제거 | extensions-tab | 2~8 | 0 |
| `SettingsModal.tsx:94` 설정 본문의 진입 제거 | settings-open / settings-tab | 1~2 | 0 / 0 |
| `BootScreen.tsx:51` 부팅 화면 진입 제거 | boot-open | 3 | 0 |
| `FullFrameShell.tsx:67` 게이트 셸 진입 제거 | gate-open | 3 | 0 |
| `GateLogin.tsx:57` 로그인 본문 진입 제거 | login-open | 3 | 0 |
| `DetailSidePane.tsx:52` 상세 진입 제거 | detail-open | 3 | 0 |
| `FloatingPanel.tsx:56` 접힌 버튼의 진입 제거 | floating-close | 2~8 | 0 |
| `AuthExpiredModal.tsx:26` 열림·닫힘 속성값 고정 | auth-open / auth-close | 1~3 | 0 / 0 |
| `InstallerDialog.tsx:107` 열림·닫힘 속성값 고정 | installer-open / installer-close | 1~3 | 0 / 0 |
| `Modal.tsx:61` 열림·닫힘 속성값 고정 | modal-open / modal-close | 1~3 | 0 / 0 |
| `Popover.tsx:127` 열림·닫힘 속성값 고정 | popover-open / popover-close | 1~3 | 0 / 0 |
| `SearchModal.tsx:122` 검색 레이어의 열림 속성값 고정 | search-open | 3 | 0 |
| `ErrorToastHost.tsx:21` 알림 애니메이션 클래스 제거 | toast-open | 3 | 0 |
| `Toggle.tsx:64` thumb 전환 시간 0ms | toggle | 3 | 0 |
| `Sidebar.tsx:79` 접힌 너비 전환 시간 0ms | sidebar-collapse | 5~10 | 0 |
| `SidebarSection.tsx:43` 섹션 높이 전환 시간 0ms | disclosure-close | 8 | 0 |

- 진입 속성은 해당 JSX의 `data-surface-entry` 값만 `undefined`로 바꿨다. 열림·닫힘 속성은 `data-surface-presence`를 고정값으로 바꿔 원래 DOM 질의가 같은 노드를 계속 찾게 했다. 표본을 읽는 CSS나 측정 함수는 바꾸지 않았다.
- 변이 번들의 일반 대조는 시작 시 28/33, 종료 시 33/33이었다. 처음에는 네 레이어의 닫기와 설정 탭에서 중간 표본을 놓쳤다. 축소 대조는 33/33이었다. 변이 20회 중 13회에서는 대상 밖 표본도 일부 누락됐다(627건 중 47건). 그 결과는 단일 소거 검출 수에서 제외했다. 매 실행에서 대상 밖 양성 대조 23건 이상이 통과했다.
- 복사본의 제품 파일 20개를 전부 원복해 작업 트리와 바이트가 일치하는지 확인한 뒤 새로 빌드했다. 같은 표면-only 페이지에서 정해 둔 일반 모션 세 번은 각각 33/33, 축소 모션 한 번도 33/33 통과했다. 위 일반 표본의 범위는 이 세 실행의 최솟값과 최댓값이다. 이 검사는 긴 transcript 부하를 제외했으므로 통합 130개 게이트와 50ms 예산 판정은 아래에 따로 기록한다.

## [구현자 기입] 이번 라운드 수정의 잠금

### r1.3 · sweep 49/49 · 변이 33

열거 항목 49(§10 자리 22 · 규칙 칸 분기 25 · 등록 변이 pair 2 — VP-22 머리 3 · VP-13′) 모두 그 항목만 바꾼 변이를 1개 이상 심었다 — `mutate.py`로 3회(1차 30 · 2차 9 · 3차 2), 매회 원복 확인("모든 파일 원문 그대로"). 돌리지 못한 항목 0.

| 묶음 | 변이 | 결과 | 비고 |
|---|---|---|---|
| EP-11 A 머리 (Q01~Q05·Q04b~d) | 8 | red 8 | Q01~Q03 = 등록 변이 VP-22(머리마다 자체 뒤로를 되살림, 깊이 2에서 2개) |
| EP-11 B 진입 (Q06·06b·06c·Q07a~e) | 8 | red 8 | Q06b(정본 `call`↔`task` 맞바꿈)·Q06c(OpenCode 배제 제거)는 1차 `못 잡음` → 입력 2개를 더해 red |
| EP-11 B 목록 (Q08a~e) | 5 | red 3 · 동치 2 | Q08a·b = 형제 슬롯 맞바꿈(작업↔호출). Q08d·e 동치 — `rightPanelStore.ts:71~77` 원점 대체 |
| EP-11 B 해제·선택 원천 (Q09a~e·Q10a~c) | 8 | red 8 | Q09d(OpenCode)는 1차 `못 잡음` → 입력 추가. Q09e는 1차 변이가 `else`만 남긴 구문 오류라 잠금이 아니었다 → 조건만 `false`로 바꿔 다시 돌려 red |
| ⑨′ (Q11·11b·11c·Q12) | 4 | red 3 · 동치 1 | Q11 = 등록 변이 VP-13′. Q11c는 기존 ⑨(산출물) 항 — 산출물 좌표를 oracle에 넣어 red. Q11b 동치 — 목록 층은 패널 안에서만 열린다(`tiles.tsx:68`) |

- 검산: 선택 증거 4(VP-22 ×3 · VP-13′) · 인용 변이 0(이전 verify 없음) · 새 oracle 1(`backgroundDetail.render.test.ts`의 머리 뒤로 계수 `expectBackCount` — Q01~Q04 red가 민감도) · sweep 33 = 표 행 33(선택 증거·새 oracle 민감도 행은 sweep 변이와 같은 행).
- 1차 `못 잡음` 8 → 입력 추가 6(Q04b·Q04d는 2차에서도 green이라 3차에 개요·산출물 머리 입력을 더함) · 동치 3. 최종 `못 잡음` 0.
- 덮개 회귀: 이번 턴이 바꾼 기존 테스트 장치는 `CanonicalBackgroundContent.render.test.ts`의 선택 입력 경로(옛 store → 상세 층)뿐이다 — 그 파일 42건이 선택 상세(`data-background-detail`·`data-background-call-detail`)를 다시 관측한다. 층에서 선택을 읽지 않게 하는 Q10a·Q10b는 Q oracle 77건 중 21·18건 red.

### §22 재구현 소거

| 개별 변이 | 행동 단언에서 관측한 실패 |
|---|---|
| 아래 행 검사 완화 · 고정 중 추정 허용 · 실제 높이를 추정값으로 치환 · 행마다 먼저 등록 | 각각 `measures cold mounted rows before positioning` red. 가시 행 읽기/observer 순서 또는 고정 행 99의 첫 실측이 달라졌다 |
| 잠정값을 실제 캐시에 저장 · 첫 RO 크기를 버림 | 실제값 전 캐시에 100이 기록됐다. 별도 변이에서 warm 이후 기대값 69가 71이 됐다 |
| 옛 노드의 통지를 반영 · observer 없이 warm 반환 | 새 행 93이 69가 됐다. 별도 변이에서 현재 높이 81 대신 저장된 46을 반환했다 |
| 하단 오프셋 0 고정 · 저장된 오프셋 0 고정 | 첫 마운트 [48,49] 및 [6,7]이 각각 [0,1]이 됐다 |
| 새 키 검사 삭제 | 같은 키를 다시 커밋해도 선택 취소가 일어났다 |

단일 변이 11/11에서 해당 행동 단언의 red를 확인했다. 격리본 원복 뒤 제품 두 파일이 동결본과 바이트 단위로 일치했다. 기존 EP-2 17진입점과 EP-9 20개 소유자의 기록은 아래에 보존했다.

| 심은 결함 | 출처 | 이전 라운드 결과 | 실패한 테스트 / 케이스 수 | 결과 |
|---|---|---|---|---|
| Code 기본 폭 360 | VP-01′·04′ | 첫 구현 | settings-store / 2 | 검출 |
| 세션 open 조건 반전 | VP-01′ | 첫 구현 | rightPanelStore / 9 | 검출 |
| 범위 검사 제거 | EP-1′ | 첫 구현 | settings-store / 1 | 검출 |
| host clamp 제거 | VP-04′ | 첫 구현 | rightPanelFrameState / 1 | 검출 |
| fallback을 기억에 기록 | VP-03′ | 첫 구현 | rightPanelStore / 4 | 검출 |
| 닫힌 산출물 뿌리 제거 | VP-20′ | 첫 구현 | rightPanelStore / 2 | 검출 |
| 대상 세션 활성 확인 제거 | VP-20′ | 첫 구현 | artifactViewerStore / 1 | 검출 |
| 기존 층 pop-to 제거 | VP-13 | 첫 구현 | rightPanelStore / 3 | 검출 |
| ChatTile 내부 프레임을 backend key로 재생성 | VP-02′ | 첫 구현 | ChatTile.composerLifetime / 1 | 검출 |
| 닫을 때 outgoing 즉시 제거 | VP-05 | 첫 구현 | Panel.lifecycle AC5 / 1 | 검출 |
| 닫힌 일반 타일의 X를 기본 화면으로 대체 | EP-4″ ① | 첫 구현 | rightPanelStore / 2 | 검출 |
| 최상단 토글에서 닫기 제거 | EP-4″ ② | 첫 구현 | rightPanelStore / 1 | 검출 |
| 새 층 push에서 기존 스택 제거 | EP-4″ ④ | 첫 구현 | rightPanelStore / 1 | 검출 |
| back에서 마지막 층 유지 | EP-4″ ⑤ | 첫 구현 | rightPanelStore / 3 | 검출 |
| close에서 기존 스택 유지 | EP-4″ ⑥ | 첫 구현 | rightPanelStore / 4 | 검출 |
| 화면 기억의 하네스 지원 검사 제거 | EP-4″ ⑦ | 첫 구현 | rightPanelStore / 3 | 검출 |
| 명시적 선택 기억을 plan으로 고정 | EP-4″ ⑧ | 첫 구현 | rightPanelStore / 6 | 검출 |
| 테스트에 rightPanelTiles 한 줄 삽입 | VP-07′·15 | 첫 구현 | §20-G 검색 0→1줄 | 검출 |
| 프레임 폭 전환을 제거 | VP-04′·05 | 첫 구현 | Chromium 열기/닫기·모드 두 방향 4 red, 정/역방향 깊이 2 green | 검출 |
| 층 진입 애니메이션을 제거 | VP-18 | 첫 구현 | 정/역방향 깊이 2 red(모든 x=0), 열기/닫기·모드 두 방향 4 green | 검출 |
| transcript의 flex-basis를 100%로 고정 | VP-17 | 첫 구현 | 경계만 재면 0px, host 폭 보존 오차는 양 모드 520px | 검출 |
| 숨은 점프 컨트롤에도 매번 새 상태 객체 게시 | §10-A 긴 세션 전환 | 첫 구현 | ChatTile.composerLifetime의 새 세션 transcript 렌더 수 1→2로 1 red | 검출 |
| 메시지 본문 시각과 툴팁에서 시간대를 각각 조회 | §10-A 긴 세션 전환 | 첫 구현 | MessageMeta.time의 렌더당 OS 조회 횟수 1→2로 1 red | 검출 |

- **분모 검산**. 선택 증거 12개, 인용 이슈 0개, 음성 oracle 1개, 범위 검사 1개와 추가 스택 분기 7개로 21실행이다. EP-4″ 분기 대표는 9/9이며 site별 전체 소거와 구별한다. 하나의 실행을 여러 pair가 공유할 때 한 번만 셌다. EP-2의 17개 단일 소거를 추가해 38개이며, 숨은 점프 버튼의 중복 상태 변이 1건을 더해 고유 실행은 39개다. EP-9에서는 회귀 대상 33개 표면을 연결하는 제품 소유자 20곳을 각각 검출했다. 시간대 중복 조회 재도입 1건을 더해 소거 실행 합계는 60개다.
- **덮개 회귀**. 구 열/행 전용 단언을 폐기하고, 기존 상세 생애·subagent/process 선택·원점 초점·스크롤 위치를 실제 공통 프레임 테스트로 옮겼다. 직전 verify에서 재실행할 고장 이력은 없다.

## [구현자 기입] Product/UX 파생 검토

### r1.3

새 사용자 문구 0. 보이는 변화: 백그라운드·서브에이전트 상세의 머리에 뒤로 버튼이 하나만 있고(프레임의 `PanelBackButton`), 뒤로·Escape가 들어온 순서대로 목록·원점 타일로 돌아간다.

| 질문 | 판정 | 관측 |
|---|---|---|
| 키보드로 연 상세에서 뒤로 뒤 초점이 원점으로 오는가 | 고침 — Codex 트리에서는 Enter가 전역 `event`를 넘겨 원점이 틀렸다 | `entrypoints.interaction.test.ts` `AC15 keeps the keyboard origin of the %s on the detail layer` 2건(되돌린 변이에서 둘 다 red) |
| 닫힌 패널에서 카드를 누르면 무엇이 보이는가 | 기억 타일(없으면 기본 타일) 위에 상세 — 뒤로 한 번이면 그 타일 | `backgroundDetail.render.test.ts` `AC15 walks back in entry order from a transcript card: closed`·`remembered` |
| 보던 항목이 사라지면 | 상세 층이 pop되고 목록이 보인다 — "아무 일도 안 일어남" 아님 | `AC15 pops a disappeared background detail: legacy`·`canonical` · `… when the canonical feed becomes empty` |
| 늦은 첫 페이지 | 항목이 한 번 보인 뒤 사라졌을 때만 pop — 키로 연 상세가 첫 페이지 밖이어도 닫히지 않는다(`panelNavigation.ts` `useDismissMissingSubagent`) | Q09e 변이 red(sweep) |

### §22 재구현 관측

핀·가시 행에는 첫 페인트 전 실제 border-box가 쓰인다. 보정 중에는 매번 현재 top을 읽으며, 아래 행도 핀이 켜지면 실제 높이를 사용한다. 두 OpenCode 진입과 Claude 복귀에서 대화 앞·뒤 화면을 연속 마운트하던 비용을 줄였다.

| 질문 | 판정 | 후속 |
|---|---|---|
| 새로 만든 사용자 대면 문구·상태에 소비자가 있는가 | 기존 번역의 뒤로·닫기·확대·폭 조절을 각 층과 separator가 사용한다 | 새 번역 없음 |
| seam을 만들려고 production을 재배치했다면 정리 코드가 보던 변수가 여전히 그 스코프에 있는가 | drag 취소, observer 해제, 세션별 pending preview 해제는 frame cleanup에 있다 | session-swap 및 가려진 상세 재사용 테스트 |
| 이번에 만든 실패 경로가 Part I 상태 전이표의 어느 행인가 | 열 수 없는 산출물 A4/A5는 탐색기 또는 기존 실패 안내로 종료한다 | 스택 변경 없음 |
| 실패가 화면에서 “아무 일도 안 일어남”으로 보이지 않는가 | 카드 A1이 opening을 표시하고, 실패 시 기존 toast/reveal로 알린다 | retry 도중 사라진 파일도 위층을 해제한다 |
| 늦게 도착한 응답이 화면을 되돌리지 않는가 | 요청 번호와 최초 세션 활성 확인 뒤에만 상세를 연다 | A6/A7, 세션 교체 lifecycle |

## [구현자 기입] 놓친 잠재 문제 + 대응

### r1.3

| 발견 | 분류 | 처리 |
|---|---|---|
| `TranscriptActionRow.tsx:31` 키보드 경로가 전역 `event`를 넘김 — typecheck error 2 · 원점 오류 | 현재 결함(D-008) | 선조치 + 좌표 2 |
| `CanonicalBackgroundContent.render.test.ts` 12건이 옛 선택 경로·타일 안 뒤로를 기대 | 이행 결함(구 기대 유지 — §23-C) | 선택을 상세 층으로 넣고 3자리는 AC15 단언으로 교체 |
| `panelConsumers.test.ts` 소비처 고정값 | 이번 변경의 gate | `subagentTasks(false,selectedId)` 2자리로 갱신 |
| `session.selectedSubagentTaskId`·`OPEN_SUBAGENT_TASK`·`selectSubagentTask`가 reducer에만 남고 화면 소비처 0 | 비귀속(0334 정리 후보) | 보고만 |
| Codex 커밋 `백그라운드 상세를 패널 진입 순서에 따라 열고 되돌린다`의 제목이 `<type>(<scope>):` 형식이 아니다 | 비귀속(커밋 프로토콜) | 공유 브랜치 이력이라 고치지 않는다 — trailer 파싱은 정상 |
| AC13(50ms 예산)은 이번 ΔV4 범위 밖이고 r1.2 상태 그대로다 | 기존 미충족 | 아래 구현 보고에 이번 측정을 적는다 |

### §22 재구현 경계

교체한 노드의 옛 통지가 도착할 때 TanStack의 지연 계산 목록에 옛 크기가 남을 수 있다. 현재 index/key 및 등록 노드를 대조한 후 현재 `itemSizeCache` 크기를 반환한다. 관찰이 없거나 entry에 높이가 없으면 실제 rect를 읽는다. 이번 커밋에서 모은 높이는 같은 layout effect의 `finally`에서 비워 다음 폭·세션으로 넘어가지 않는다.

| # | 문제 | 대응 | 근거 |
|---|---|---|---|
| 1 | active viewer의 미리보기 모드·확대가 다른 산출물에 가려지면 소실될 수 있다 | 각 층이 viewer snapshot을 보관하고 돌아오면 그 선택을 복원한다 | Panel.lifecycle의 가려진 산출물·retry 해제 |
| 2 | 세션이 교체될 때 퇴장 층이 이전 내용을 잠깐 노출할 수 있다 | 세션 소유자가 바뀌면 즉시 폐기하고 같은 세션에서만 outgoing 보존 | Panel.lifecycle의 네 교체 쌍 |
| 3 | 실제 화면 fixture가 구 패널이나 settings를 계속 주입하면 앱 대신 fixture가 실패한다 | harness-entry와 OpenCode scenario/native settings를 같이 이관 | 실제 ChatTile Electron 기동 |
| 4 | 복합 메뉴를 빠르게 닫았다 열 때 가려진 하위 선택과 포커스가 남을 수 있다 | 재진입 때 내부 트리의 key를 갱신하고 실제 애니메이션이 가능한 호스트에서만 퇴장 표면을 유지한다 | 프로젝트 선택·계단 메뉴·컴포저·셸 42/42 |
| 5 | 일반 Composer 버튼의 dismissible 속성까지 검사하면 산출물 Escape가 막혔다 | 열려 있는 floating·modal만 판정한다 | A8 실제 카드에서 재현 |
| 6 | 워크스페이스 전체 테스트와 Chromium의 시간 경쟁으로 150~200ms 사이 표본을 놓쳤다 | 표본 수와 실제 경과를 같이 보고 일반·축소 결과를 분리 기록 | EP-9 표와 실측 로그 |
| 7 | 일반 세션 교체에도 미확대 상태를 부모에 다시 쓰면 ChatTile 전체가 한 차례 더 렌더됐다 | 실제 확대/해제에만 부모를 알린다. 키보드 진입은 현재 포커스를 원점으로 저장한다 | 네 세션 교체 쌍의 확대 콜백 0회, 수명/Work 회귀 17/17. 이 변경을 포함한 통합 측정에서 일반 6건·축소 3건 |

### 설계 대비 명시적 차이

- 저장소의 harness/ownership 경계를 따라 registry를 고르는 프레임은 feature의 components/rightpanel에 배치했다. 별도 Frame 렌더 파일 대신 기존 OpenCode `Panel.lifecycle.test.ts`의 실제 reducer/store/화면 트리에 프레임을 올렸다. pure stack과 store 입력은 `rightPanelStore.test.ts`에서 함께 재현한다.

| 축 | 대체물에만 있는 실패 모드 | 재확인한 AC·§10 행 / 관측 |
|---|---|---|
| 만료 | 200ms 정리 타이머가 새 entry를 제거할 수 있다 | AC5/12. Effect cleanup·같은 motion 객체 확인 |
| 공유 | 같은 viewer store를 catalogue와 여러 층이 구독한다 | AC14. 현재 층과 selection identity가 일치할 때만 반영 |
| 재진입 | closing 중 다시 열면 이전 outgoing 상태가 남을 수 있다 | AC5/11. reduced 및 재진입 Electron 관측 |
| 다른 무효화 축 | 같은 모드에 하네스만 바뀌면 잘못된 기억을 선택할 수 있다 | AC2/3. E4~E6와 Claude↔OpenCode 수명 테스트 |

## [구현자 기입] 구현 보고

### r1.3 · ΔV4

| 항목 | 내용 |
|---|---|
| 변경 파일 | Codex 커밋(24파일 — 상세 층 선택·세 머리의 타일 안 뒤로 제거·목록 진입) 위에 이번 턴: `TranscriptActionRow.tsx`(키보드 원점) · 테스트 6파일(`backgroundDetail.render.test.ts` 입력 5 · `entrypoints.interaction.test.ts` 키보드 원점 2·프레임 안 작업 상세 1 · `ArtifactViewer.actions.test.ts` 1 · `CanonicalBackgroundContent.render.test.ts` 선택 경로 · `panelConsumers.test.ts` 고정값) |
| 실행 명령 | `app/`: 가드 5종 · `npm run lint` · `npm run typecheck` · 필터 없는 `./node_modules/.bin/vitest run` · `node --test scripts/*.test.mjs` · `npx electron-vite build && node scripts/smoke-hosts.mjs && node scripts/smoke-preload.mjs out/preload` · `xvfb-run -a node scripts/check-right-panel.mjs` · `mutate.py` 3 spec |
| 관측한 게이트 산출 | 0331 구현 보고와 같은 실행(가드 5종 · lint · typecheck · vitest · `node --test` · build · smoke 2종) · `check-right-panel.mjs` 130건 중 129 · exit 1 — 일반 64/65 · 축소 65/65. 실패 1 = 일반 모션 `long-task-observation` 52ms(폭 저장 → Work 폭 전환). 깊이 전환 `depth-forward`·`depth-back`·`depth-interrupt` 두 모드 통과 |
| 기준선 분리 | 0331 구현 보고와 같은 실행 — vitest 실패 8 + unhandled 1 = 전부 `src/main/app/claude-input.cli.integration.test.ts` — 서명 `--dangerously-skip-permissions cannot be used with root/sudo privileges`(root 컨테이너의 실제 Claude CLI). 변경 전(Codex HEAD `24335edb`) 같은 명령의 실패 24건(4파일) 중 이 파일 8건과 같다 — 지금 실패 − 변경 전 실패 = 0줄 · 환경 원인. 나머지 16건(보고 지점 레지스트리 3 · 패널 소비처 고정 1 · 정본 백그라운드 렌더 12)은 이번 변경의 gate 실패라 고쳤다. 전체 실행 1회는 도중에 `git stash`로 트리가 잠깐 바뀌어 옛 테스트 이름 8건이 실패했다 — 버리고 다시 돌린 결과만 적는다 |
| 추가·수정 테스트의 subtree 규칙 | 0331과 같은 실행에서 판정(0331 구현 보고) — 이번 턴 0332 테스트 6파일 모두 unit 풀(자식 프로세스·SQLite·실제 시간 값 0, 가짜 시계·fake DOM) |
| V-pair 자기확인 | VP-22·23·24·13′ `SELF_PASS` · VP-25·26 `SELF_PASS`(REGRESSION) · VP-27 `SELF_PASS`(REGRESSION — 위 깊이 전환 3관측 × 두 모드) |
| AC 자기보고와 합계 | AC15 ✅(위 강제 지점 22/22 · sweep 49/49) · AC1~12·14 ✅(기존 좌표가 필터 없는 vitest에서 통과 — r1.2 판정 유지) · AC13 ❌ — 일반 모션 장기 작업 1건(52ms) · 축소 0건. r1.2(일반 3 · 축소 4)보다 줄었지만 0건 기준 미충족 |
| 블로커 / 설계 질문 | 없음 — AC13은 r1.2부터의 §10-A 50ms 예산 미충족이다 |
| 대상 커밋 | `(r1.3 구현 — 좌표는 INDEX)` |

- 검산: ✅ 14 · ⚠️ 0 · ❌ 1(AC13) = 총 15. 분모 변경: r1.2의 14 → ΔV4 AC15(+1) = 15 — r1.2의 13/14와 직접 비교하지 않는다

### §22 재구현 실측

공통 transcript 21파일 151건과 선택 관련 3파일 32건을 통과했다. 두 집합에는 겹치는 테스트가 있다. 독립 패널 판정기 자체 검사는 4/4다. 첫 제품 변경 후 일반 6건 최대 76ms, 축소 2건 최대 55ms였다. 하단 진입 보완 후 CPU 0~4 창에서는 일반 4건(61·54·144·53ms), 축소 2건(54·57ms)이었다. 두 실행 모두 예산 외 128개 관측 및 66개 표면을 통과했다. 두 번째 창에서는 별도 TypeScript 컴파일이 실행 중이었다.

앞선 통합 정본 `7a86f7db`(동일 체크아웃 번들·Electron main·판정 함수)을 일반/축소 각 65건씩 실행했다. B5 Electron이 렌더러 생성 전에 정지한 0~4 CPU 창을 썼다. 총 128/130, 기능 128/128, 표면 66/66, exit 1. 일반 장기 작업 2건은 깊이 반전→닫기 140ms와 폭 저장→Work 52ms였다. 축소 2건은 폭 저장→Work 184ms와 Claude Code→Work 422ms였다. 기능 AC 13개 충족, AC13 1개 미충족, 분모 14. VP-19는 SELF_BLOCKED다.

공통 번역 훅은 장착된 창에서 같은 언어의 번역기와 변경 구독을 공유한다. 한국어↔영어 전환, 서로 다른 두 React root, 일부/마지막 구독 해제를 확인했다. 관련 UI 12파일 85개가 통과했다. 실제 300행 자료의 Code→Work 전환을 동일 번들에서 6쌍 교대 측정했다. 개선 뒤 6쌍 모두 짧아졌고 React 및 동기 레이아웃 중앙값은 197.2ms에서 64.15ms로 줄었다. 두 버전 모두 Work 폭 360px, 높이 681px, 마운트 15행이었다. [전환 비교 원문](evidence/work-mount-comparison.json)

이 변경까지 포함한 `c3625265`에서 Electron에 CPU 0·1을 할당하고 130개 정본 관측을 다시 실행했다. 일반·축소 각 64/65, 기능 128/128, 표면 66/66, 읽기 위치·호스트 경계 오차 0px, exit 1이다. 일반 모션의 장기 작업은 깊이 복귀 145ms, 폭 저장 87ms, Work 전환 50ms, 세션 교체 98·51ms였다. 축소 모션은 폭 저장 53ms, 세션 교체 152ms였다. AC13의 장기 작업 0건 기준은 두 모드에서 미충족이다. [130개 측정 원문](evidence/panel-c3625265.json)

통합 제품 트리 `2034f86d`에서 본문 행렬이 끝난 뒤 CPU 0·1로 130건을 실행했다. 양 모드 각각 64/65, 기능 128/128, 표면 66/66, 종료 코드 1이다. 호스트와 공통 경계 및 읽기 위치 오차는 양 모드에서 0px였다. 두 실패는 `long-task-observation`이다. [130개 측정 원본](evidence/panel-2034f86d.json)

| 모션 | 장기 작업 | 걸린 시간 | 주요 발생 구간 |
|---|---:|---|---|
| 일반 | 7 | 261·69·73·55·298·52·71ms | 초기 위치→열기, 폭 저장→Work, 읽는 중 닫기, 세션 교체 |
| 축소 | 4 | 81·56·196·69ms | 닫기·반전, 읽기 위치 조작, OpenCode 전환 |


별도 CDP 1회에서 일반 모션의 닫기 구간은 최대 5.4ms였고 정본의 298ms 작업은 재현되지 않았다. 읽기 설정부터 다시 열기까지의 최대 작업은 31.7ms였다. 69ms 세션 전환 작업에서는 미측정 행의 첫 실제 높이 조회가 25.9ms, Chromium Layout이 23.7ms로 겹쳤다. 읽기 구간의 앵커·문자 오프셋 탐색은 CPU 표본에서 관측되지 않았다. [CDP 관측과 재현 절차](evidence/cdp-reading-2034f86d.md)

네이티브 찾기와 읽기 위치의 경합을 고친 통합 트리 `abb3b364`에서 130건을 다시 실행했다. 일반·축소 각각 64/65, 기능 128/128, 표면 66/66, 종료 코드 1이었다. 호스트와 공통 경계, 읽기 위치와 하단의 오차는 모두 0px였다. 장기 작업은 일반 모션 3건(69·62·50ms), 축소 모션 4건(115·56·56·76ms)이었다. AC13은 미충족이다. [최종 130개 측정 원본](evidence/panel-abb3b364.json)


| 항목 | 내용 |
|---|---|
| 변경 파일 | settings/IPC, TweakProvider, chat store와 reducer, 새 stack/frame, 두 하네스 화면, 진입점과 테스트, UI 모션 소유자, Electron gate, 아키텍처 문서와 인벤토리 |
| 실행 명령 | `vitest run --maxWorkers=1` 대상 스위트, §20-G rg, `node scripts/check-doc-inventory.mjs --check`, `node scripts/check-test-budgets.mjs`, Electron right-panel gate |
| **관측한 게이트 산출** | 주요 13파일 106개, 메뉴/셸 42개, 뷰어/CSS/composer 42개, store/초점·수명 22개, 세션/턴 정책 34개, 마지막 프레임 알림 수정의 수명/Work 17개, 점프 버튼 숨김 시 세션 전환 렌더/표시 동작을 포함한 ChatTile 9개 통과. 전체 실행에서 실패했던 네 스위트 중 세 개는 통합 브랜치에서 재실행 시 통과했다. DOM이 없는 작업 알림 검사에서 모션 구독이 window를 참조하던 문제를 수정한 뒤, ChatTile·store·작업 알림·Panel 수명·모션 구독 5파일이 시간 배율 6으로 29/29 통과했다. 전체 문서 가드 9항목·127채널·링크 통과, test-budgets 18 real-git suites 위반 0. 최종 통합 트리에서 Vitest 10,965개 통과·예상 실패 1개·건너뜀 11개, Node 스크립트 1,178/1,178, 가드 5종, 타입 검사, 앱 빌드와 호스트·preload 기동 통과. lint 오류 0·경고 15 |
| **Electron 실측** | `xvfb-run -a node scripts/check-right-panel.mjs`에서 일반·축소 각각 64/65, 총 128/130, 종료 코드 1. Chromium CPU 3–4, 동시 타입 검사 CPU 0. A1~A9·다섯 방향 세션 교체·폭·깊이·읽기·실제 포인터 드래그·창 재기동이 두 모드에서 통과했다. 일반 모션에서 폭 137.42px, 깊이 437.56px에서 역전되었고 양 모드 모두 읽던 문단의 이동과 하단 오차는 0px였다 |
| **UI 표면** | 경로 9종을 포함한 33개 표면이 일반·축소 모두 통과했다(66/66). 일반 설정 창이 열리는 동안 시작 0, 중간값 3회, 끝 1을 18개 프레임에서 확인했다. 이전 127/130 실행에서 누락된 표본이었다 |
| **§10-A 운영 예산** | 일반 모션에서 50ms 이상 작업이 6건이었다. 폭 저장 113ms, Work 폭 전환 86ms, 네 세션 교체에서 93·172·67·127ms였다. 축소 모션에서는 읽기 위치 변경 74ms와 Claude Code→Work 세션 교체 82ms였다. 각 조작에서 판정이 사용하는 실제 경계만 읽고 같은 글·블록 키와 2px 기준을 보존했다. 이전 계측의 일반 12건(최대 296ms)·축소 4건(최대 83ms)도 같은 예산을 초과했다 |
| **§10-A 렌더러 프로파일** | `769f74be` 제품 번들의 일반 모션을 CDP로 1회 기록했다. 384ms에 걸친 장기 작업 6건(폭 저장 71ms, Work 51ms, 세션 교체 55·79·61·67ms)마다 React 행 ref → 가상 목록 → `TranscriptViewport.measureElement` → `getBoundingClientRect`가 표본에 나왔다. 이 제품 호출의 합은 97.8ms, 가장 긴 작업에서 32.0ms였다. 이 작업의 Chromium Layout 26.0ms와 CPU 표본은 겹친다. 대조한 읽기 구간에서는 장기 작업이 재현되지 않았다 |
| **시간대 조회** | `MessageMeta`는 렌더마다 OS 시간대를 한 번 읽어 표시 시각과 툴팁에 전달한다. 뉴욕→서울 모의 전환 후 두 값이 갱신됐다. 관련 5파일 25/25. Node에서 실제 포맷 함수로 200행을 7회 교대 측정한 중앙값은 기존 112.13ms, 변경 뒤 56.19ms였다. 이는 패널 조작의 실측값과 별도다 |
| **추가·수정 테스트의 subtree 규칙** | 구현 전 기준 `99048270`과 대조해 현재 존재하는 추가·수정 테스트 51개. 직접 exe/native SQLite 사용 검색 0건. 실시간 기한 추가 0, 경계는 fake timer·메모리 fixture와 기존 store 규칙 사용 |
| V-pair 자기확인 | 위 21행. REQUIRED 20, REGRESSION 1 |
| 강제 지점 전수 | EP-1′~10 및 EP-4″ 9분기·EP-5 4지점을 위 표에 고정 |
| **AC 자기보고**(`Criteria-Met`) | 13/14. AC1~12·14 통과. AC8은 17개 진입점에서 개별 소거를 검출하고 원복 후 8개 스위트 57개가 통과했다. AC11·12의 경계·깊이·스크롤은 통과했으나 §10-A의 장기 작업 운영 예산이 실패해 AC13 전체 적용을 닫지 않았다. AC14 산출물은 A1~A9가 양 모드 통과 |
| **합계 검산** | ✅ 13 · ❌ 1(AC13/§10-A 예산) = 14 |
| 블로커 / 역질문 | §10-A의 50ms 예산을 초과했다. 네 세션 전환에서 일반 93·172·67·127ms를 기록했다 |
| 대상 커밋 | `(r1 구현 — 좌표는 INDEX)` |

## [구현자 기입] Review Signals — 사실만

### r1.3

- 라운드 1 · impl 턴 `r1.3`(Claude가 Codex의 r1.3 커밋 `백그라운드 상세를 패널 진입 순서에 따라 열고 되돌린다`를 이어 마무리 — 사용자 요구 변경 ΔV4 턴). verify 0회.
- 이어받은 커밋은 typecheck error 2와 기존 테스트 13건(정본 렌더 12 · 소비처 고정 1)을 깨뜨린 채였다. plan §23-C가 "구 기대를 단언하는 테스트 1건"만 적었고 같은 꼴 12건은 열거되지 않았다.
- 같은 축: 0332 r1에서 Work 작업 상세를 층으로 옮길 때도 타일 안 뒤로를 숨기는 방식이었다(`TaskPanelContent.tsx:104` `!nav`) — 이번에는 제거로 통일됐다.
- AC13(50ms 예산)은 r1.2부터 미충족이 이어진다 — 환경 부하에 민감한 실기다.

### §22 재구현

같은 §10-A 50ms 계약을 재측정했다. r1의 EP-2·EP-9 기록과 독립 검증 횟수를 유지한다. 하단 시작 변경 뒤 CPU 0~4 창에서는 OpenCode 두 진입 및 Claude 복귀의 장기 작업이 0건이었고 Code→Code·Code→Work에는 장기 작업이 남았다. 행 position/CSS 비교용 번들은 제품 커밋에서 제외했다.

- 첫 구현으로 이전 verify의 수정 축은 없다.
- D-011~015, EP-1′·3′·4″·6′·10에 누락 설정·기억 지원 여부·실패 경로·테스트 fixture를 명시했다.
- CPU를 분리한 통합 Electron 실측에서 일반 모션의 중간 폭·깊이, 축소 모션의 즉시 도달, 실제 포인터 드래그와 저장을 관찰했다. 50ms 이상의 렌더러 작업은 양 모드에서 남았다.
- 현재 라운드·impl 턴은 `r1`이다.

---

## [구현자 기입] r1.4 — ΔV6 (모든 우측 패널·도구 카드 공통 전환 + 플러그인 상세 템플릿)

### 설계 리뷰

- 설계대로 구현했다. 선조치 3건: ① `SidePaneSlot`은 닫는 동안의 내용을 내용 정체성(`contentKey`) 변경 때만 보관한다 — 매 렌더 `children`을 비교하면 가짜 렌더러에서 끝없이 갱신된다. ② `Collapsible`·`SidePaneHost`의 `children`을 선택형으로 둬 `createElement` 세 번째 인자 관례를 지킨다. ③ `Icon`에 `data-icon` 표식을 더했다(AC21 좌표).
- PLAN_GAP 0. 0284 하네스 단위 잠금(다른 토글 흐림)은 §25-I 판정대로 유지했다.

### 강제 지점 전수 (§10 대조)

| EP | §10 자리 | 닫음 | 직접 oracle |
|---|---|---|---|
| EP-13 | ①~④ | 4/4 | `ArtifactsView.render.test.ts` · `ExtensionsCatalogView.interaction.test.ts`(닫는 중 `inert` → 해제) · `schedulesScreen.detail.test.ts`(`settle`) · `sidePaneHost.guard.test.ts` 2케이스 |
| EP-14 | ①~③ | 2/3 | ①③ `SidePaneSlot.interaction.test.ts` 5케이스(첫 프레임 0 · 측정 폭 · 정착 뒤 전환 클래스 없음 · 닫는 중 유지 · 새 항목 등장 · 중단 역전 · 축소). **② `RightPanelFrame` 배선은 남긴 곳** — 단위 좌표 없음(S32-08 green), VP-32 `check-right-panel.mjs`(Electron, CI·사람) |
| EP-15 | ①~⑥ | 6/6 | `WorkActivity.render.test.ts` `0332 AC19 shared disclosure` 3케이스 · OpenCode `ToolCard.interaction.test.ts`(카드 닫힘 전환 · 탐색 그룹 closed→open) · `Collapsible.interaction.test.ts` 5케이스 |
| EP-16 | ①~④ | 4/4 | `CustomizeList.render.test.ts` `0332 card controls` 4케이스 + 기존 provider 카드 4입력(색) |
| EP-17 | ①~⑤ | 5/5 | `SkillDetail.render.test.ts`·`mcpDetail.render.test.ts`·`ProviderDetail.render.test.ts`·`ExtensionsCatalogView.interaction.test.ts`(네이티브) · `PluginDetailHeader.render.test.ts` 4입력 |
| EP-18 | ①~③ | 3/3 | `connectionTone.test.ts` 3케이스 · 카드·상세 렌더의 `data-connection-tone` |

- 남긴 곳: EP-14 ② `RightPanelFrame` 배선(Electron 실측) · EP-17 ②의 카탈로그 쪽 `connection` 전달(S32-35 green — `McpDetail` 단위는 잠금, `ExtensionsCatalogView`가 넘기는 배선은 미잠금).

### 이번 라운드 수정의 잠금

| 항목 | 결과 |
|---|---|
| sweep(`mutate.py`, S32-01~35) | 35/35 실행 — 잡음 33 · 못 잡음 2(S32-08 `RightPanelFrame`이 공통 훅 대신 상수 · S32-35 카탈로그의 `connection` 전달 제거) |
| 기존 테스트 갱신 | “닫으면 즉시 사라진다”·“카드에 상태 글”을 잠근 9파일을 새 계약(닫힘 전환 동안 유지·카드는 점만·상세 헤더 템플릿)으로 고쳤다 |

- 검산: 선택 증거 9 · 인용 변이 0 · 새 oracle 1(가드 — 위반 문자열 입력 red 확인) · sweep 35 = 표 행 35(+재실행 2).

### Product/UX 파생 검토

- 카드에서 대기·사유·재시도 문구를 뺐으므로 그 정보는 상세 패널에서만 보인다(D-021). 카드의 빨간 점이 상세를 열 계기다.
- 두 하네스 항목의 하네스 구분은 로고(aria 숨김)이고 접근성 이름은 토글 `aria-label`(`Claude · 이름`)이 갖는다.
- 닫는 200ms 동안 패널은 `inert`라 입력을 받지 않는다.

### 놓친 잠재 문제 + 대응

- `DetailSidePane`의 `data-surface-entry` 등장과 슬롯의 등장 전환이 겹친다(둘 다 투명도 150ms) — 시각 차이는 실기에서 확인.
- 실제 Chromium 프레임(폭 보간·grid 0fr↔1fr)은 이 환경에서 Electron 바이너리가 없어 재지 못했다(선언 경계 ①).

### 구현 보고

| AC | 판정 | 관측 |
|---|---|---|
| AC16 | ✅ | `SidePaneSlot.interaction.test.ts` · 페이지 3곳 좌표 |
| AC17 | ⚠️ | 공통 훅은 슬롯 테스트로 잠김 · `RightPanelFrame` 배선은 Electron 실측 대기 |
| AC18 | ✅ | `sidePaneHost.guard.test.ts` — 트리 0 위반 · 새 페이지 입력 red |
| AC19 | ✅ | 5곳 + `Collapsible` 5입력 |
| AC20 | ✅ | `0332 card controls` — 조작부 글자 `''` · 점 · 스위치 · 로고 |
| AC21 | ✅ | `data-icon="electricalServices"`(플러그인) · `mcp`(MCP) |
| AC22 | ✅ | 상세 5종 + 템플릿 4입력 |
| AC23 | ✅ | `connectionTone.test.ts` · 카드·상세 색 |

- 검산(ΔV6 분모): ✅ 7 · ⚠️ 1 · ❌ 0 = 8 (AC16~AC23). 전체 AC 23 중 앞선 15개는 r1.3 보고 그대로다.
- gate: 0337 r1.2 보고와 같은 최종 트리 실행 — lint 0 error · typecheck 0 · vitest unit 1096파일 전부 통과 · io 1파일(root 권한 CLI, 기준선) · `node --test scripts` 1252/0 · build·smoke 2종 OK · `check-test-budgets`·`check-ui-thread`·`check-compositor-rules`·`check-doc-inventory`·`check-product-naming` OK.

### Review Signals — 사실만

- 라운드 2의 impl 턴 r1.4(사용자 요구 변경 ΔV6). verify 1의 PLAN_GAP D-2·D-3·BLOCKING D-1은 보류 그대로다.

## [구현자 기입] r1.4.2 — D-026 0284 토글 잠금 폐기

| 항목 | 내용 |
|---|---|
| 강제 지점 EP-19 | 하네스 잠금 집합·`locked` 전달 5파일 제거(`useNativeMcpCatalog`·`ExtensionChoice`·`CustomizeList`·`ExtensionsCatalogView`·`CatalogToggle`) · 쓰기 중 목록 새로고침 지연은 진행 중 쓰기 수(`writes`)로 유지 |
| 잠금 | `useNativeMcpCatalog.test.ts` `sends a toggle for another row of the same harness while a write is in flight` · `disables only the pressed switch…` · `ExtensionsCatalogView.interaction.test.ts` `keeps the other native plugin switches…usable` — 변이 S32-36(같은 하네스 쓰기 중 조기 반환 복원) red · S32-37(쓰기 중 새로고침 지연 제거) red |
| 구현 보고 | AC24 ✅. ΔV6 검산 ✅ 8 · ⚠️ 1(AC17) · ❌ 0 = 9 |
| gate | lint 0 error · typecheck 0 · vitest unit 1파일 실패(`navSections.render.test.ts` — 리베이스 대상 `0161c300`에서도 실패, 이번 변경 무관) |

## [구현자 기입] r1.5 — ΔV7 (플러그인 카드 점 제거 · 상세 머리 [토글][케밥] · 카드 선택 표시)

### 설계 리뷰
- ΔV7 그대로. 네이티브 상세는 케밥 메뉴 상태가 필요해 `ExtensionsCatalogView` 안 인라인 블록을 `NativeResourceDetail.tsx`(같은 feature)로 뺐다.
- 테스트 표식 1 추가: 카드 형태 하네스 로고 감싸개에 `data-harness-logo`(토글 손잡이도 `aria-hidden`이라 로고를 가를 표식이 없었다).
- 소비처가 0이 된 `chat.nativeResources.openLocation` 문구를 ko·en에서 지웠다(`resources.test.ts` 패리티 green).

### 강제 지점 전수 (§10 대조)
| EP | §10이 적은 지점 | 닫은 지점 | 자리별 oracle 좌표 | 남긴 곳 |
|---|---|---|---|---|
| EP-20 | ① 카드 분기 · ② 내장 카드 조작부 | 2/2 | `CustomizeList.render.test.ts` '%s tab native row: switch only, no dot or text'(mcp·providers) · 'a user MCP spanning two harnesses…'(점 0 · switch 2) · 내장 행 단언 4곳(점 없음) | — |
| EP-21 | ①~⑥ | 6/6 | ①②③④ `ExtensionsCatalogView.interaction.test.ts` 'native detail: state once, [switch][kebab], location in the kebab menu (canOpen=%s)'(false·true) · ④⑤ `mcpDetail.render.test.ts` '토글은 머리 오른쪽 케밥 왼쪽에 서고 본문에는 하네스 이름이 없다' · ⑤⑥ 배선 `ExtensionsCatalogView.interaction.test.ts` '%s detail: harness toggles sit in the header actions'(user MCP 두 하네스 · 내장 한 하네스) · ⑥ `ProviderDetail.render.test.ts` 'puts the managed MCP toggles first…' | — |
| EP-22 | ①~④ | 4/4 | ① `CustomizeList.render.test.ts` '%s tab: the opened native row is pressed and its sibling is not'(mcp·providers) · 위 네이티브 상세 테스트의 행 `aria-pressed` · ②③④ 기존 '…selectedId: ids[1]' | — |

- EP-20 검색 census(구현 뒤): `rg -n -H 'ConnectionDot' app/src/renderer/src/features/skills/components/customize -g '!*.test.*'` → 정의 1 · 소비 2(`NativeResourceDetail` 보조 줄 · `McpDetail` 보조 줄) = 제외 줄(상세 점) — 카드 자리 0.

### 이번 라운드 수정의 잠금
| 심은 결함 | 출처 | 결과 |
|---|---|---|
| 카드 점 복원(V7-20a·b) | EP-20 등록 | red 2/2 |
| 네이티브 보조 줄 하네스 글 · 머리 토글 제거 · 메뉴 비활성 고정 · 열기 호출 제거 · 메뉴 이름 바꿈(V7-21a~e) | EP-21 등록 | red 5/5 |
| 본문 하네스 줄 복원 · 사용자 MCP 머리 토글 · 내장 머리 토글 · 내장 배선 · 사용자 MCP 배선 · 로고 조건 · 내장 본문 상세 · 빈 본문 미렌더 · 로고 렌더(V7-21f~n) | EP-21 등록 + sweep | red 9/9 — 처음 green 4(i·j·k·m) → 배선 테스트·빈 본문 단언 추가 뒤 red |
| 네이티브 행 `selected` 제거(V7-22a) | EP-22 등록 | red |

- 검산: `선택 증거 16 · 인용 변이 0 · 새 oracle 0 · sweep 1 = 표 행 17`(spec 17 · 기준선 142/142 green 확인 뒤 실행). 원복 확인 · spec·결과 [`impl-r1.5/`](impl-r1.5/).

### Product/UX 파생 검토
| 질문 | 판정 |
|---|---|
| 카드에서 연결 상태가 사라지면 어디서 보나 | 상세 보조 줄(점 + 글)에서 — 카드는 토글만(D-027) |
| 내장 서비스의 연결 상태(0249 AC1 “trailing 연결됨”) | 카드에서 빠지고 상세 보조 줄에 남는다 — 기존 테스트 4건을 D-027에 맞춰 바꿨다(“점 없음”) |
| 열 수 없는 네이티브 항목 | 케밥은 있고 ‘폴더에서 보기’가 비활성 |
| 내장 상세 케밥 | 메뉴 항목이 없어 두지 않는다(D-029 선언 경계 ①) |

### 놓친 잠재 문제 + 대응
- 없음.

### 구현 보고
| 항목 | 내용 |
|---|---|
| 변경 | `ExtensionChoice.tsx` · `CustomizeList.tsx` · `ExtensionsCatalogView.tsx` · `McpDetail.tsx` · `ProviderDetail.tsx` · 신규 `NativeResourceDetail.tsx` · i18n ko·en(`openLocation` 삭제) · 테스트 4파일 · `docs/arch/frontend/design-components.md`(PluginDetailHeader 행) |
| gate | 가드 6종 OK · `eslint ./src ./scripts` 0 error·19 warning(변경 파일 0) · typecheck 0 · 필터 없는 vitest 1,202파일 중 실패 1(`claude-input.cli.integration` 8 — root CLI 기준선) · `node --test` 1,269/1,269 · `electron-vite build`·`smoke-preload` OK |
| AC | ΔV7 AC25·AC26·AC27·AC28 ✅. 시각(선택 배경 대비·두 테마)은 사람 실기 |
| 합계 검산 | ΔV7 범위 `✅ 4 · ⚠️ 0 · ❌ 0 = 4`. 전체 AC 분모 24 → 26 — AC20 → AC25(1:1) · AC22 → AC26·AC27(+1) · AC28 신규(+1) |
| 대상 커밋 | `(r1.5 구현 — 검증자 기입)` |

### Review Signals — 사실만
- 사용자 요구 변경 턴(ΔV7). ΔV6가 만든 카드 점·상세 본문 상태 줄을 사용자가 되돌렸다. 현재 라운드·impl 턴: `r1.5`.

---

## [구현자 기입] r1.6 — ΔV8 (상세 머리 2행 3열 · 점 = 토글 · 본문 세션 줄 제거 · 관리 MCP 토글 1개)

### 설계 리뷰
- ΔV8 그대로. `strongestConnection`은 소비처 0이라 지우고 `toggleConnection`·`managedConnection`으로 바꿨다. 관리 항목 토글은 `ManagedChoice`(ExtensionChoice.tsx)로 모았다.
- D-034로 카드·상세의 하네스 로고 경로(`showHarness`·`data-harness-logo`)가 쓰이지 않아 지웠다 — ΔV7 변이 V7-21k·V7-21n의 대상 동작을 plan(D-034)이 없앴다.

### 강제 지점 전수 (§10 대조)
| EP | §10이 적은 지점 | 닫은 지점 | 자리별 oracle 좌표 | 남긴 곳 |
|---|---|---|---|---|
| EP-23 | 머리 그리드 1 | 1/1 | `PluginDetailHeader.render.test.ts` 'places icon and controls across both rows…'(보조 줄 있음·없음) · 상세 5종 테스트의 `[data-plugin-detail-icon] svg`·제목 칸 자식 1 | — |
| EP-24 | ①②③ | 3/3 | ① `connectionTone.test.ts` 'toggleConnection(…)' 8입력 · 'managedConnection …' 5입력 · ② `ExtensionsCatalogView.interaction.test.ts` 네이티브 상세(켜짐 green·활성화 → 머리 토글 끔 → slate·비활성화) · 'keeps the current response…'(끈 뒤 상세 slate) · ③ '%s detail: one global switch…'(사용자 MCP 보조 줄 green) | — |
| EP-25 | `details` 두 줄 | 2/2 | `mcpDetail.render.test.ts`(사유 + 대기 세션 + 관측 입력 → 본문 = 사유뿐) · 네이티브 상세(대기 세션만 → 본문 없음) | — |
| EP-26 | ①②③ | 3/3 | `CustomizeList.render.test.ts` 'a user MCP spanning two harnesses has one switch'(모두 켜짐 true · 하나 꺼짐 false · 로고 0) · `ExtensionsCatalogView.interaction.test.ts` '%s detail: one global switch…'(누르면 두 하네스 각 1회 false) · 'the global switch writes only to the harness entries that differ'(opencode에만 true) | — |

### 이번 라운드 수정의 잠금
| 심은 결함 | 출처 | 결과 |
|---|---|---|
| V8-23a~d 머리 칸 병합·자리·제목 칸 아이콘 | EP-23 등록 | red 4/4 |
| V8-24a~h 점 규칙(꺼짐 분기 · 켜짐 색 · 켜짐 글 · 노랑 분기 · every→some · connected 우선 · 상세가 토글 무시 · 사용자 MCP 점 배선) | EP-24 등록 + sweep | red 8/8 — 처음 green 1(h) → 사용자 MCP 보조 줄 단언 추가 뒤 red |
| V8-25a·b 본문 대기 세션 줄 복원 · 빈 본문 조건 | EP-25 등록 | red 2/2 — 처음 green 2 → 사유가 있는 입력·대기 세션만 있는 입력 추가 뒤 red |
| V8-26a~e 전역 토글(켜짐 조건 · 건너뜀 · 바꿀 수 있음 · 카드/상세 항목 수) | EP-26 등록 | red 5/5 — 처음 green 1(b) → 섞인 상태 입력 추가 뒤 red |
| ΔV7 spec 17행 재실행(④) | 덮개 회귀 | red 13 · SKIP 4 — V7-21k·V7-21n 대상 동작은 D-034가 없앰 · V7-21m → V8-25b로 옮겨 감 · V7-20a → 재앵커 V7-20a-re red |

- 검산: `선택 증거 19 · 인용 변이 0 · 새 oracle 0 · sweep 13 + 재앵커 1 = 표 행 33`. 원복 확인 · spec·결과 [`impl-r1.6/`](impl-r1.6/).

### Product/UX 파생 검토
| 질문 | 판정 |
|---|---|
| 토글을 끄면 | 보조 줄 점이 회색 · ‘비활성화’ — 쓰기가 끝나는 대로(응답의 `selected`) |
| 사용자 MCP가 한 하네스에서만 켜져 있으면 | 토글은 꺼짐으로 보이고, 누르면 꺼진 하네스만 켠다 |
| 두 하네스 중 하나의 쓰기만 실패하면 | 토글은 꺼짐(모두 켜짐 아님)으로 돌아오고 본문에 재시도가 남는다(§27 선언 경계) |

### 놓친 잠재 문제 + 대응
- 없음.

### 구현 보고
| 항목 | 내용 |
|---|---|
| 변경 | `PluginDetailHeader.tsx` · `connectionTone.ts` · `ExtensionChoice.tsx`(`ManagedChoice` · 로고 경로 삭제) · `NativeResourceDetail.tsx` · `CustomizeList.tsx` · `ExtensionsCatalogView.tsx` · 테스트 7파일 · `design-components.md` |
| gate | 가드 6종 OK · `eslint ./src ./scripts` 0 error·19 warning(변경 파일 0) · typecheck 0 · 필터 없는 vitest 1,202파일 중 실패 1(`claude-input.cli.integration` 8 — root CLI 기준선) · `node --test` 1,269/1,269 · `electron-vite build` OK |
| AC | ΔV8 AC29·AC30·AC31·AC32 ✅ · 시각(두 테마·그리드 정렬)은 사람 실기 |
| 합계 검산 | ΔV8 범위 `✅ 4 · ⚠️ 0 · ❌ 0 = 4`. 전체 AC 분모 26 → 30(AC29~AC32 신규 — AC22·AC23 일부 대체) |
| 대상 커밋 | `(r1.6 구현 — 검증자 기입)` |

### Review Signals — 사실만
- 사용자 정정 턴(ΔV8). ΔV7이 둔 하네스별 토글·본문 세션 줄을 사용자가 다시 바꿨다. 현재 라운드·impl 턴: `r1.6`.

## [구현자 기입] r1.7 — ΔV9 (노란 점 = 켜졌지만 인증 안 됨)

### 설계 리뷰
- ΔV9 그대로. `managedConnection`에 `{ needsAuth }` 옵션을 두고 순서는 꺼짐 → 실패(빨강) → 인증 필요(노랑) → 나머지. 내장 서비스는 `providerTone`·`STATUS_KEYS`만 바꿨다.

### 강제 지점 전수 (§10 대조)
| EP | §10이 적은 지점 | 닫은 지점 | 자리별 oracle 좌표 | 남긴 곳 |
|---|---|---|---|---|
| EP-27 | ①②③ | 3/3 | ① `connectionTone.test.ts` 'managedConnection marks an on user MCP without its credential as needs-auth'(켜짐+needsAuth amber · needsAuth 없음 green · 꺼짐 slate · 실패 red) ② `ExtensionsCatalogView.interaction.test.ts` 'user MCP detail with hasAuth=%s shows a %s dot'(false amber ‘인증 필요’ · true green ‘활성화’) ③ `providerRows.test.ts` 'providerTone (0332 D-035)' 4입력 · statusKey needsAuth · `ProviderDetail.render.test.ts` 머리 meta amber + ‘인증 필요’ | — |

### 이번 라운드 수정의 잠금
| 심은 결함 | 출처 | 결과 |
|---|---|---|
| V9-27a~d `managedConnection` 인증 분기 제거 · 색 맞바꿈 · 꺼짐 우선 뒤집기 · 실패 우선 뒤집기 | VP-40 등록 + sweep | red 4/4 |
| V9-27e~g 배선 — `needsAuth` 미전달 · `authEnvKey` 항 제거 · `hasAuth` 항 제거 | VP-40 등록 + sweep(항마다) | red 3/3 |
| V9-27h~l `providerTone` 로그인 프리 분기 제거 · 회색 맞바꿈 · `none` 색 · `none` 글 키 · 연결 우선 분기 제거 | VP-40 등록 + sweep | red 5/5 |

- 검산: `선택 증거 5 · 인용 변이 0 · 새 oracle 0 · sweep 7 = 표 행 12`(spec 12 · 기준선 162/162 green). 원복 확인 · spec·결과 [`impl-r1.7/`](impl-r1.7/).

### Product/UX 파생 검토
| 질문 | 판정 |
|---|---|
| 인증 변수 없는 사용자 MCP | 인증을 요구하지 않으므로 켜지면 초록 — `authEnvKey`가 있을 때만 노랑 |
| 내장 서비스 인증 이력 없음 | 노랑 ‘인증 필요’(이전 회색 ‘연결 안 됨’) |
| 로그인 프리 서비스 | 연결 정보 없으면 초록 ‘연결됨’ — 글과 색이 맞는다 |
| 세션을 연 적 없는 HTTP MCP의 OAuth 필요 | 알 수 없음 — §28 선언 경계 |

### 놓친 잠재 문제 + 대응
- 없음.

### 구현 보고
| 항목 | 내용 |
|---|---|
| 변경 | `connectionTone.ts` · `providerRows.ts` · `ExtensionsCatalogView.tsx` · i18n ko/en(`skills.provider.status.needsAuth`) · 테스트 4파일 |
| gate | 가드 6종 OK · `npm run lint` 0 error·19 warning(변경 파일 0) · typecheck 0 · 필터 없는 vitest 1,202파일 중 실패 1(`claude-input.cli.integration` 8 — root CLI 기준선, 손대지 않은 파일) · `node --test` 1,269/1,269 |
| AC | ΔV9 AC33 ✅ · 시각은 사람 실기 |
| 합계 검산 | ΔV9 범위 `✅ 1 · ⚠️ 0 · ❌ 0 = 1`. 전체 AC 분모 30 → 31 |
| 대상 커밋 | `(r1.7 구현 — 검증자 기입)` |

### Review Signals — 사실만
- 사용자 요구 변경 턴(ΔV9). 같은 날 상세 머리 아이콘 40px은 `Handoff: none` 커밋. 현재 라운드·impl 턴: `r1.7`.

---

## [구현자 기입] r3 — ΔV10 (닫기 초점 순서 · 같은 키의 하네스 변경 · 프레임 전환 좌표) (Claude — 사용자 지시 `/handoff-impl 331 332`)

### 설계 리뷰
- 판정: §29-G 인계 전부를 구현했다 — D-1 입력 · EP-4‴ ⑦′ 새 입력 4(E9·E10·E11·같은 세션) + 프레임 좌표 1 · EP-28 코드 정정 2자리 + 입력 5 + 프레임 좌표 1 · EP-14 ②′ 새 파일 3입력. 제품 코드 변경은 `rightPanelStore.ts`의 `closeFocus(stack)` 하나다 — 토글 닫기(`:94`)와 `close`(`:111`)가 같은 함수로 초점 쌍 `[뿌리 원점 ?? 맨 위 원점, 맨 위 원점]`을 만든다.
- **입력 칸이 규칙 칸보다 좁음 3건 — 선조치(규칙 칸을 따라 입력을 더함).** ① EP-4‴ ⑦′ ⑥(`rightPanelStack.ts:41` 새 하네스의 기본 화면): plan 좌표 `AC3″ E10`의 기본 `plan`은 Claude Code 기본과 같아 하네스 항을 `'claude'`로 고정해도 관측이 같다 → E10 시작에 OpenCode 기본 `task` 단언을 더했다. ② ⑦(`:45` 기억 지원 검사): E9·E10은 하네스 항을 `'claude'`로 고정해도 결과가 같다(Claude 미지원 → 기본, OpenCode 기본도 `task`) → OpenCode 전용 타일(`source`) 기억이 OpenCode 세션 교체에서 살아나는 입력을 더했다. ③ 분기 (iv)(같은 세션 · 열림만 바뀜): 좌표 `AC1 open state survives session switches`는 매번 키도 바꿔 `if (!changed) return`으로 줄여도 green이다 → 같은 세션에서 닫힘 → 열림 입력을 더했다.
- **⑦′ ④ `current`의 하네스 항 — 동치 아님.** plan은 “정착 뒤 관측에 남지 않으면 동치”를 허용했다. 프레임 화면 mock이 그린 `하네스:층`을 기록하면, 하네스 항을 지운 변이에서 교체 전 렌더가 `opencode:detail:subagent`를 그린다 → 좌표로 잠갔다(`entrypoints.interaction.test.ts` E9).
- 인용 테스트 확인: `AC1 open state survives session switches` · `AC3 E1~E8` · `panelFocus.test.ts` 4케이스가 실재한다. AC17의 `useSidePaneOpenTransition.test.ts`는 없다(§29-B 그대로) — 프레임 쪽은 새 `RightPanelFrame.transition.test.ts`가 지난다.

### 강제 지점 전수 (§10 대조)

| EP | §10이 적은 지점 | 닫은 지점 | 자리별 oracle 좌표 | 남긴 곳 |
|---|---|---|---|---|
| EP-4‴ ⑦′ | ①~⑦ + 분기 (i)~(v) · 종류 항 | 7/7 · 분기 5/5 | ①②③④ `entrypoints.interaction.test.ts` `AC3″ E9 a same-key harness change rebuilds the open frame`(store `backend` · 스택 [plan] · `aria-hidden` false · 교체 전 렌더에 `opencode:detail:subagent` 없음) ⑤ `rightPanelStore.test.ts` `AC3″ E9`·`E10` ⑥ `AC3″ E10`(OpenCode 기본 `task` · Claude 기본 `plan`) ⑦ `AC3″ a remembered OpenCode-only tile survives an OpenCode session switch` · `E10` / 분기 (i) `AC3 E1~E8` (ii) `AC3″ E11` (iii) `E9`·`E10` (iv) `AC3″ (iv) an open change on the same session opens or clears the stack` (v) `AC3″ same session keeps the stack` · 종류 항 `E11` | — |
| EP-28 | ①~⑥ + 분기 (a)~(e) | 6/6 · 분기 5/5 | ① `rightPanelStore.test.ts` `AC34 (e)` ② `AC34 (a)`·`(b)`·`(c)`·`(d)` ③ 같은 다섯 케이스 ④⑤ `entrypoints.interaction.test.ts` `AC34 closing returns focus to the root origin`(활성 요소 A · A를 뗀 뒤 B) ⑥ `panelFocus.test.ts` 기존 4케이스 | — |
| EP-14 ②′ | 1자리(`RightPanelFrame.tsx:113`·`:190`·`:193`) · 3분기 | 1/1 · 3/3 | `RightPanelFrame.transition.test.ts` `EP-14 opens from zero width on the next frame` · `EP-14 closes to zero width before settling` · `EP-14 reduced motion settles at once` | — |
| EP-4″ ② (D-1) | 토글 + 스택 중간 대상 | 1/1 | `rightPanelStore.test.ts` `AC6 a toggle on a covered tile pops to it instead of closing` | — |

- 자리 검색 재실행(`site_census.mjs`, §29-D 술어·범위 그대로, 이번 트리 줄 번호): EP-4‴ ⑦′ 검색 13줄 · 운반 후보 12 · 목록 7 · 제외 5 · **미분류 0** · EP-28 검색 13줄 · 운반 후보 11 · 목록 6 · 제외 5 · **미분류 0**. `closeFocus`를 넣어 `rightPanelStore.ts` 줄이 7줄 밀렸다 — ⑦′ ⑤ `:57` → `:64` · EP-28 ① `:87` → `:94` · ② `:104` → `:111` · 제외 `:63·64` → `:70·71` · `:94` → `:101`.

### 이번 라운드 수정의 잠금

판정: ΔV10 열거 항목 28/28 잠금 — 최종 트리에서 `impl-r3/sweep-r3.jsonl` 30변이를 `mutate.py`로 돌려 30 red, 원복 확인 “모든 파일 원문 그대로”. 1차 실행은 25 red · 4 `못 잡음`(R4-04 · R4-06 · R4-07 · R4-iv) → 입력 추가(설계 리뷰) 뒤 R4 묶음 12/12 red, 최종 전수 재실행 29/29 red, 이어 분기 (d) 변이 R28-d 1 red. **verify 1 §4 · verify 2 메타의 ⑦ 전수 잔여(ΔV6 EP-13~18 포함)는 돌리지 않았다** — 아래 “남긴 항목”.

| 묶음 | 변이 | 결과 | 비고 |
|---|---|---|---|
| EP-4‴ ⑦′ 자리(R4-01~07) | 7 | red 7 | R4-05 = 등록 X-9 · R4-03 = 등록 “의존 배열 `backend` 제거” |
| ⑦′ 분기·항(R4-05k·05key·v·iv) | 4 | red 4 | R4-05k = 등록 “`:56` `kind` 항 제거” |
| VP-03′ 이관 증거(R4-E5) | 1 | red 1 | 미지원 대체가 기억을 덮음 → E5 red |
| EP-28 자리(R28-01~06 · 06c · 06h · 03b) | 9 | red 9 | R28-01 = 등록 “토글 닫기를 맨 위 원점만으로” · R28-02·03 = 등록 “`close`의 `fallbackFocus` 제거” |
| EP-28 공용 함수 형제·분기(R28-X2 · b · fb · d) | 4 | red 4 | R28-X2 = 등록 X-2 뿌리 ↔ 맨 위 맞바꿈(⑤) · R28-d = 분기 (d) 원점이 없어도 초점 대상을 만든다 |
| EP-14 ②′(R14-a · b · c · ph) | 4 | red 4 | R14-a = 등록 S32-08′ · R14-b = `reduced` `false` 고정 · R14-c = `displayed = t.open` |
| D-1(R6-D1) | 1 | red 1 | 인용 변이 X-5(verify 2 V1-D1) |

- 검산: 선택 증거 10(VP-03″ 3 · VP-13″ 1(X-5) · VP-41 3 · VP-29 3) · 인용 변이 2(V1-D1 X-5 · X-9) · 새 oracle 1(프레임 화면 기록 — 민감도 R4-04 red) · sweep 30 = 표 행 30(선택·인용·새 oracle 행은 sweep 행과 겹친다).
- S/N: ΔV10 열거 항목 N = 28(EP-4‴ ⑦′ 자리 7 + 분기 5 · EP-28 자리 6 + 분기 5 · EP-14 ②′ 자리 1 + 분기 3 · D-1 1) → 돌림 28/28 — 항목마다 그 항목만 바꾼 변이가 표에 있다(분기 (i) R4-05key · (ii) R4-05k · (iii) R4-05 · (iv) R4-iv · (v) R4-v · EP-28 (a) R28-X2 · (b) R28-b · (c) R28-fb · (d) R28-d · (e) R28-01 · EP-14 열기 R14-b · 닫기 R14-ph · 축소 R14-a).
- **남긴 항목(⑦ 전수 잔여):** verify 1 §4 잔여 표 전부 · ΔV6 EP-13~EP-18 자리·분기(r1.4 spec 미보존 — 이번 턴도 재구성하지 않았다). 이 항목이 걸린 pair는 `SELF_PASS`로 적지 않는다.
- 덮개 회귀: 이번 턴이 바꾼 기존 장치 — `entrypoints.interaction.test.ts`의 화면 mock이 `null`을 그리던 것에서 `하네스:층`을 기록하고 `null`을 그리는 것으로 바뀌었다. 같은 파일의 기존 13케이스 green · verify 2 `잡음` 행 중 이 파일·`rightPanelStore.ts`·`rightPanelStack.ts`가 닿는 행은 R4-*·R28-*·R6-D1 묶음으로 다시 red다.
- spec·결과: [`impl-r3/`](impl-r3/) (D-5 — ΔV6 등록 변이 spec은 r1.4 원문이 없어 포함하지 못했다).

### Product/UX 파생 검토
- 닫기 버튼과 제목 메뉴 토글 닫기가 같은 초점으로 간다(D-036) — 깊이 > 1에서 토글로 닫으면 예전에는 맨 위 층 원점으로 갔고 이제 뿌리 층(패널을 연 컨트롤)으로 간다. 뿌리 원점이 사라졌거나 숨겨졌으면 맨 위 원점, 둘 다 없으면 초점을 옮기지 않는다(transcript로 옮기는 장치 없음 — §29-B).
- 같은 대화 초안에서 하네스·종류를 바꾸면 패널이 새 하네스의 [기억 ∨ 기본]으로 다시 선다(AC3″) — 교체 전 렌더에서도 이전 하네스 스택을 새 화면으로 그리지 않는다.
- 새 사용자 대면 문자열 없음 · 새 실패 경로 없음.

### 놓친 잠재 문제 + 대응
| 발견 | 분류 | 처리 |
|---|---|---|
| ⑦′ ⑥·⑦·(iv) plan 좌표가 그 항을 관측하지 못함 | 입력 칸이 규칙 칸보다 좁음 | 선조치(설계 리뷰) |
| `closeFocus`의 단일 층 스택은 `[원점, 원점]` — `focusPanelOrigin`이 같은 원점을 두 번 시도한다 | 구현 세부 — 관측 차이 없음(첫 시도가 실패하면 둘째도 같은 이유로 실패) | 기록 |
| E9 프레임 좌표는 `settingsApi.set`을 mock한다 — `setModel`이 랜딩 하네스를 저장하려 창 다리를 부른다 | 구현 세부(테스트 환경) | 기록 — 저장은 이 pair의 path 구성요소가 아니다 |

### 설계 대비 명시적 차이
- 없음 — `closeFocus(stack)`은 §29-D가 예시한 함수 그대로다(이름·반환 모양 같음).

### 구현 보고
| 항목 | 내용 |
|---|---|
| 변경 파일 | 제품: `features/chat/store/rightPanelStore.ts`(`closeFocus`). 테스트: `rightPanelStore.test.ts` · `entrypoints.interaction.test.ts`(화면 기록 mock · E9 · AC34) · 신규 `RightPanelFrame.transition.test.ts`. spec·결과 `impl-r3/` |
| 실행 명령 | 0331 r2와 같은 트리·같은 실행(0331 plan `[구현자 기입] 구현 보고` r2 행) + `xvfb-run -a node scripts/check-right-panel.mjs` |
| 관측한 게이트 산출 | 가드 6종 exit 0 · lint 0 error · typecheck `error TS` 0 · vitest 13,431케이스(8 failed = 기준선 · 13,411 passed) · `node --test` 1,298/1,298 · build · smoke-hosts · smoke-preload OK · **`check-right-panel.mjs` exit 0 · 레코드 134/134 `ok`**(일반·축소 모션 각 67 · `long-task-observation` 장기 작업 0건 두 모드 · `frame-canary` 귀속 ok) |
| 기준선 분리 | vitest 실패 8 = 전부 `claude-input.cli.integration.test.ts`(root 컨테이너 CLI 서명) — 0331 r2 보고와 같은 집합 |
| 추가·수정 테스트의 subtree 규칙 | 테스트 3파일(신규 1) — `check-test-budgets` OK · unit 풀 가드 위반 0 · 가짜 시계·fake DOM만 쓴다 |
| V-pair 자기확인 | `SELF_PASS`: VP-03″(⑦′ 7/7 · 분기 5/5 · 등록 3 + 이관 1 red) · VP-41(EP-28 6/6 · 분기 5/5 · 등록 3 red) · VP-29 REGRESSION(EP-14 ②′ 3입력 · 등록 3 red). `SELF_BLOCKED`(⑦ 잔여): VP-13″(EP-4‴ ⑦′·EP-28·D-1 입력 red · EP-4‴ 나머지 분기 ①~⑥·⑧·⑨는 ⑦ 잔여) · VP-06 REGRESSION(기존 `AC6` green · ⑦ 잔여) |
| AC 자기보고와 합계 | ΔV10 범위: AC3″ ✅ · AC34 ✅ |
| 블로커 / 설계 질문 | 없음 — ⑦ 전수 잔여 미완(Review Signals) |
| 대상 커밋 | `(r3 구현 — 좌표는 INDEX)` |

- 검산: ΔV10 범위 `✅ 2 · ⚠️ 0 · ❌ 0 = 2`. 전체 AC 분모 33 → 34(AC34 신규 · AC3′ → AC3″) — 전체 합계는 다시 세지 않았다(r1.7 보고 “30 → 31”과 ΔV10 “33 → 34”의 분모가 서로 다르다 — planner가 대조할 사실).

### Review Signals — 사실만
- 라운드 3 · impl 턴 `r3`(Claude — 비기능 정정, ΔV10). verify 2회 뒤 — plan 동결 뒤 첫 구현.
- 같은 축 반복: verify 1 D-1·D-3과 이번 1차 `못 잡음` 4건은 모두 “입력이 그 항을 지우거나 고정해도 같은 값을 낸다”는 축이다(기본·형제 값과 구별되지 않는 운반 값 — Claude 기본 `plan` ↔ 고정 `'claude'`, 매번 키도 바뀌는 열림 입력).
- ⑦ 전수 잔여가 세 회차째 이월됐다(verify 1 · verify 2 · 이번 구현). ΔV6 r1.4 spec은 여전히 원문이 없다.
- 환경: Electron 바이너리 있음 — `check-right-panel.mjs`를 이 컨테이너에서 실행했다(§29-E 경계 ①′). root 컨테이너 CLI 8건 기준선.

## [구현자 기입] r4 — verify 3 FAIL 정정 (ToolGroup 펼침 좌표 · 같은 키 종류 변경의 프레임 edge) (Claude — 사용자 지시 `/handoff-impl 331 332`)

### 설계 리뷰
- 판정: verify 3 BLOCKING 둘(V3-D6 · V3-D7)을 좌표로 닫았다 — 제품 코드 변경 0, 테스트 3파일(신규 2 · 수정 1). plan 규범 행 변경 없음.
- 불변식: "§10이 적은 자리마다 그 자리의 운반 값을 바꾸면 red가 되는 직접 좌표가 있다". D-6은 EP-15 ①⑤(직접 oracle 칸의 `ToolGroup.collapse.test.ts`가 없었다), D-7은 VP-03″ path edge "종류 선택 → `RightPanelFrame` effect"(프레임 좌표가 하네스 변경 E9만 지났다).
- 같은 불변식의 형제: EP-15 ②③④(WorkActivity · WorkToolTimeline · OpenCode ToolCard)는 verify 3 E15-2~4 red로 이미 좌표가 있다. EP-4‴ ⑦′ 프레임 자리 ③④(의존 배열 · `current`)의 `backend` 항은 E9가, `kind` 항은 이번 E11이 잡는다 — 키 항은 기존 E1~E8 세션 교체 좌표.
- OpenCode 탐색 그룹의 기존 단언(`ToolCard.interaction.test.ts` `groups contiguous searches …`)은 그룹 안 카드의 닫힌 영역을 찾아 그룹 자신의 영역을 재지 못했다(verify 3 E15-5 green의 원인) — 새 파일은 그룹 자신의 첫 `[data-collapsible]`(문서 순서상 안쪽 카드보다 앞)을 본다.

### 강제 지점 전수 (§10 대조)

| EP | §10이 적은 지점 | 닫은 지점 | 자리별 oracle 좌표 | 남긴 곳 |
|---|---|---|---|---|
| EP-15 (ΔV6) | ①~⑥ | ① ⑤ 이번 · ②③④⑥ verify 3 확인 | ① `claude/transcript/ToolGroup.collapse.test.ts` `EP-15 ① the group button opens and closes the shared region and releases the cards` ⑤ `opencode/transcript/ToolGroup.collapse.test.ts` `EP-15 ⑤ the exploration group button …` · ②③④⑥ verify 3 E15-2~4·6a~f red 좌표 | — |
| EP-4‴ ⑦′ (ΔV10) 프레임 자리 ③④의 종류 항 | ③ `RightPanelFrame.tsx:48` · ④ `:73` | 2/2 | `entrypoints.interaction.test.ts` `AC3″ E11 a same-key kind change rebuilds the open frame`(교체 전 렌더에 `claude:task:id` 없음 · 마지막 `claude:plan` · store `kind: 'code'` · 스택 [plan] · 기억 work = task) | — |

### 이번 라운드 수정의 잠금
- 판정: `impl-r4/sweep-r4.jsonl` 9변이 9 red · 원복 확인 "모든 파일 원문 그대로".

| 묶음 | 변이 | 결과 |
|---|---|---|
| 인용 변이 I6-kdep · I6-kcur (verify 3 D-7) | 2 | red 2 |
| 인용 변이 E15-1 · E15-5 (verify 3 D-6) + 반대 고정(`open={false}`) E15-1b · E15-5b + 버튼 배선 제거 E15-1c | 5 | red 5 |
| 새 좌표의 `Collapsible` 민감도 E15-6d(`inert`) · E15-6e(해제) | 2 | red 2 |

- 검산: 선택 증거 VP-31 2(등록 "옛 조건부 마운트" 대응 — E15-6e 해제 제거 · E15-1b·5b 닫힘 고정) · 인용 변이 4(E15-1 · E15-5 · I6-kdep · I6-kcur) · 새 oracle 3(두 ToolGroup 파일 · E11 좌표) · sweep 3(EP-15 ①⑤ · ⑦′ 종류 항 — S/N 3/3) = 표 행 9(겹침 포함).
- **남긴 항목(⑦ 전수 잔여, verify 3 메타 그대로):** verify 1 §4 표 전부(EP-1′ ②③⑤⑥ · EP-2 17 · EP-3′ ②~⑦ · EP-4″ ①④⑤⑥ · EP-5 ②④ · EP-9 · EP-10 ①③~⑦ · EP-11 A 7 · B 13 · EP-12 · 등록 변이 VP-04·05·17·18·22) + ΔV6 EP-14 ③(`SidePaneSlot`) · ΔV7·ΔV8 EP-16~EP-18 항목 단위. 이 항목이 걸린 pair는 `SELF_PASS`로 적지 않는다.
- 덮개 회귀: 기존 장치 변경 없음(테스트 추가만) — verify 3 `잡음` 행이 쓰던 oracle 파일은 `entrypoints.interaction.test.ts` 한 케이스 추가뿐이고 그 파일 기존 15케이스 green.

### Product/UX 파생 검토
- 해당 없음 — 제품 코드 변경 0. 도구 그룹 펼침·닫힘과 같은 대화의 종류 변경 동작은 그대로이고 이제 좌표로 잠긴다.

### 놓친 잠재 문제 + 대응
| 발견 | 분류 | 처리 |
|---|---|---|
| OpenCode 기존 그룹 단언이 안쪽 카드의 영역을 그룹의 것으로 읽었다 | 구현 세부(좌표 약함) | 새 파일이 그룹 자신의 영역을 본다 · 기존 단언은 그대로 둠 |
| E11 좌표가 `settingsApi.set`을 mock한다(E9와 같음) | 구현 세부 | 저장은 VP-03″ path 구성요소가 아니다 |

### 설계 대비 명시적 차이
- 없음.

### 구현 보고
| 항목 | 내용 |
|---|---|
| 변경 파일 | 테스트만: 신규 `harnesses/claude/transcript/ToolGroup.collapse.test.ts` · `harnesses/opencode/transcript/ToolGroup.collapse.test.ts` · 수정 `components/rightpanel/entrypoints.interaction.test.ts`(E11). spec·결과 `impl-r4/` |
| 실행 명령 | 0331 r3와 같은 트리·같은 실행(0331 plan `[구현자 기입] 구현 보고` r3 행) |
| 관측한 게이트 산출 | 가드 6종 exit 0(product-naming 2,981파일 · test-budgets 18 real-git · compositor 발견 4 = 허용 4) · lint 0 error · 19 warning(변경 파일 `eslint --no-fix` 0) · typecheck `error TS` 0 · vitest 1,212파일(1 failed · 1,207 passed · 4 skipped) · 13,707케이스(8 failed · 13,687 passed · 1 expected fail · 11 skipped) · `node --test` 1,298/1,298 · build exit 0 · smoke-hosts OK · smoke-preload OK(키 7). 첫 전체 실행에서 `discovery-cache.test.ts` 2 · `test-environment.hostile.test.ts` 1이 더 실패했으나 단독 8/8 green · 다시 돈 전체 실행에서 0 — 이번 diff가 닿지 않은 main 파일의 부하 의존 실패로 기록 |
| 추가·수정 테스트의 subtree 규칙 | 3파일 — `check-test-budgets` OK · unit 풀 가드 위반 0 · `dom.advance(300)`은 가짜 시계 |
| V-pair 자기확인 | `SELF_PASS`: VP-31 EP-15 ①⑤ 좌표(E15-1·5 red) · VP-03″ ⑦′ 종류 edge(I6-* red). `SELF_BLOCKED`(⑦ 잔여): VP-13″ · VP-06 · 그 밖 ⑦ 잔여 pair |
| AC 자기보고와 합계 | AC19 ✅(EP-15 ①~⑥ 좌표) · AC3″ ✅(E11 프레임 좌표). 전체 합계는 ⑦ 잔여로 다시 세지 않았다 |
| 대상 커밋 | `(r4 구현 — 좌표는 INDEX)` |

### Review Signals — 사실만
- 라운드 4 · impl 턴 `r4`(Claude — 비기능 정정). verify 3(FAIL) 뒤.
- 같은 축: D-6은 verify 2 D-4와 같은 "ΔV6 자리에 직접 좌표 없음" 축이다 — 구현자 ⑦ 잔여로 남긴 범위에서 나왔다.
- ⑦ 전수 잔여가 네 번째 impl 턴에도 남았다.

## [구현자 기입] r5 — verify 4 FAIL 정정 (닫는 중 층 유지 · 검색 시 확대 뷰어 pop · 패널 실측 폭 · 상세 머리 항 · 색 우선순위) (Claude — 사용자 지시 `/handoff-impl 331 332`)

### 설계 리뷰
- 판정: verify 4 BLOCKING 다섯(V4-D8~D12)을 좌표로 닫았다 — 제품 코드 변경 0, 테스트 6파일(신규 1 · 수정 5). plan 규범 행 변경 없음. 리뷰는 verify 4 §7 결론대로 round 59가 그 리뷰라 새로 하지 않았다.
- 불변식: “§10 자리 문장의 항마다 그 항의 운반 값을 바꾸면 red가 되는 직접 좌표가 있고, 그 좌표의 입력은 변이 값과 구별된다”. D-10은 좌표가 있었는데 fixture 폭이 변이 상수와 같은 360이었다(운반 값이 고정값과 구별되지 않음) — 같은 축으로 D-12(섞인 색 입력 없음)·D-11(아이콘·보조 줄 항 단언 없음)을 함께 닫았다.
- 형제: D-12는 빨강↔노랑만이 아니라 순서의 인접 쌍 셋(빨강>노랑 · 노랑>초록 · 초록>회색)을 양방향 입력으로 닫았다. D-11 ③은 `연결 방식` 항이 있을 때·없을 때 둘. D-11 ④는 맞바꿈과 한쪽 고정 둘. D-8은 닫는 중 유지와 전환 끝 해제 둘. D-9는 확대 조건(`expanded`) 대조 입력(확대 안 한 뷰어는 남음)을 더했다.
- C17-1m(`meta={[] && [...]}`)은 `동치`다 — `[]`는 truthy라 `[] && x`가 `x`다. 원 변이가 흉내 내던 실수(보조 줄 날짜를 비움)를 `meta={[]}`(R5-C17-1m2)·날짜 라벨 제거(R5-C17-1m3)로 재앵커했다.

### 강제 지점 전수 (§10 대조)

| EP | §10이 적은 지점 | 닫은 지점 | 자리별 oracle 좌표 | 남긴 곳 |
|---|---|---|---|---|
| EP-5 ② (VP-05) | 닫는 중 마지막 층 유지 · 전환 끝 해제 | 2/2 | `RightPanelFrame.transition.test.ts` `EP-5 keeps the last layer mounted while closing and drops it after the transition`(닫기 직후 `closing` · 층 1개 `inert` · 200ms 뒤 0개) | — |
| EP-10 ⑤ (VP-20) | `RightPanelFrame.tsx` 검색 시 확대 뷰어 pop | 1/1(조건 2분기) | 같은 파일 `EP-10 search pops an expanded artifact viewer`([tile, artifact] → [tile]) · `EP-10 search keeps an unexpanded artifact viewer`(대조) | — |
| EP-14 ③ (VP-28) | `SidePaneSlot` 폭 = 안쪽 내용 실측 폭(첫 측정 · 크기 변화 추적) | 2/2 | `SidePaneSlot.interaction.test.ts` 기존 4케이스(폭 432) · `follows the measured content width`(288 → `ResizeObserver` 뒤 512) | — |
| EP-17 ① (VP-35) | 스킬 `icon=doc` · `meta=[마지막 수정일]` | 2/2 | `SkillDetail.render.test.ts` `renders the shared plugin detail header …`(`data-icon` `doc` · 보조 줄 1항 · `마지막 업데이트 … 2026`) | — |
| EP-17 ③ (VP-35) | 내장 `meta=[종류, 점+글, 연결 방식?]`의 `연결 방식?` 항 | 1/1(있음·없음) | `ProviderDetail.render.test.ts` `adds the active auth method as the last meta item`(3항 · `PAT(으)로 연결됨` / 이력 없음 2항) | — |
| EP-17 ④ (VP-35 · D-022) | 네이티브 `icon=mcp\|electricalServices` | 1/1(두 종류) | 신규 `NativeResourceDetail.render.test.ts` `native %s detail header icon is %s`(mcp → `mcp` · plugin → `electricalServices` · 보조 줄 1항) | — |
| EP-18 ① (VP-36 · D-024) | 우선순위 빨강 > 노랑 > 초록 > 회색 | 3/3(인접 쌍) | `connectionTone.test.ts` `connectionTone(status %s, observed %s) → %s` 6행(쌍마다 양방향) | — |

- 검산: 자리·항 12 · 닫음 12 · 남긴 곳 0(verify 4 D-8~D-12 범위). 그 밖 EP는 verify 4 §2·§7 좌표 유지.

### 이번 라운드 수정의 잠금
- 판정: `impl-r5/sweep-r5.jsonl` 19변이 — red 18 · `동치` 1(R5-C17-1m, 기대 green 일치) · 원복 확인 “모든 파일 원문 그대로”. `impl-r5/rerun-r5.jsonl`(verify 4 고장 이력 중 이번 diff가 닿은 oracle 파일의 자리 33행, verify 4 oracle 그대로) 33행 — red 29 · green 4, 행마다 verify 4 결과와 같다(green 4 = C17-1m `동치` · R4-E14-1c `동치` · E5-4 · E10-4 — 둘은 verify 4에서도 vitest green이고 Electron 행이 잡는다). red → green 0.

| 묶음 | 변이 | 결과 |
|---|---|---|
| 인용 변이(verify 4) — VP-05b-u · E10-5 · C14-d · C17-1i · C17-3m · C17-4i · C18-1r | 7 | red 7(좁은 oracle) |
| 인용 변이 C17-1m | 1 | `동치`(171 green — 설계 리뷰) → 재앵커 R5-C17-1m2 · 1m3 red 2 |
| 새 좌표 민감도 — 고정 폭 432(C14-d432) · 크기 변화 관측 제거(C14-obs) · 첫 측정 제거(C14-init) · 전환 끝 해제 제거(D8-release) · 확대 조건 제거(E10-5c) · `연결 방식` 항 제거(C17-3n) · 아이콘 한쪽 고정(C17-4f) · 노랑↔초록(C18-ag) · 초록↔회색(C18-gs) | 9 | red 9 |
| verify 4 `잡음` 재실행(④) | 33 | red 29 · green 4(verify 4와 같음) — red → green 0 |

- 검산: 선택 증거 VP-05 1(등록 “즉시 unmount” = VP-05b-u) · 인용 변이 8(VP-05b-u는 겹침 — E10-5 · C14-d · C17-1i · 1m · 3m · 4i · C18-1r) · 새 oracle 9(위 민감도) · sweep 12(§10 자리·항 — S/N 12/12, 인용·민감도 행과 겹침) + 재앵커 2 + 재실행 33 = 표 행 52(겹침 제외 spec 19 + 33).
- 덮개 회귀: 장치 교체 없음. `SidePaneSlot.interaction.test.ts` fixture 폭을 360 → 432로 바꿨다 — 그 파일을 oracle로 쓰던 verify 4 C14-a·b·c·e는 재실행에서 red 4(C14-a·b·c·e) · C14-d red(4 failed).
- 남긴 항목: 없음(verify 4 §7 ⑦ 전수 잔여 0 · 이번 범위 S/N 12/12).

### Product/UX 파생 검토
- 해당 없음 — 제품 코드 변경 0. 닫는 중 내용 유지 · 검색 시 확대 뷰어 닫기 · 실측 폭 · 상세 머리 · 색 우선순위의 현재 동작은 그대로이고 이제 좌표로 잠긴다.

### 놓친 잠재 문제 + 대응
| 발견 | 분류 | 처리 |
|---|---|---|
| `SidePaneSlot` 좌표의 fixture 폭(360)이 변이 상수와 같았다 — 좌표가 있어도 운반 값을 구별하지 못했다 | 구현 세부(입력 값 선택) | 432로 바꾸고 다른 폭 케이스를 더함 |
| verify 4 C17-1m은 동작이 같은 변이였다 | 기록(`동치`) | 설계 리뷰 · 재앵커 2 red |
| `RightPanelFrame.transition.test.ts`가 `ArtifactViewer`를 mock한다 | 구현 세부 | 뷰어 내용은 EP-10 ⑤ path 구성요소가 아니다(판정 = 스택 pop) |

### 설계 대비 명시적 차이
- 없음.

### 구현 보고
| 항목 | 내용 |
|---|---|
| 변경 파일 | 테스트만: 수정 `rightpanel/RightPanelFrame.transition.test.ts`(D-8 · D-9 3케이스) · `shared/ui/SidePaneSlot.interaction.test.ts`(D-10) · `skills/components/customize/SkillDetail.render.test.ts` · `ProviderDetail.render.test.ts`(D-11) · `skills/lib/connectionTone.test.ts`(D-12) · 신규 `skills/components/customize/NativeResourceDetail.render.test.ts`(D-11 ④). spec·결과 `impl-r5/` |
| 실행 명령 | 0331 r4와 같은 트리·같은 실행 |
| 관측한 게이트 산출 | 가드 6종 exit 0(product-naming 2,984파일 · test-budgets 18 real-git · compositor 발견 4 = 허용 4) · lint 0 error · 19 warning(작업 트리 변화 0) · typecheck exit 0(`error TS` 0) · vitest 1,213파일(1 failed · 1,208 passed · 4 skipped) · 13,726케이스(8 failed · 13,706 passed · 1 expected fail · 11 skipped) · unhandled 1 — 전부 `claude-input.cli.integration.test.ts`(root 권한 거부 서명 · verify 4와 같은 집합 · 이번 diff 밖) · `node --test` 1,298/1,298 · build exit 0 · smoke-hosts OK · smoke-preload OK(키 7). 첫 전체 실행에서 `discovery-cache.test.ts` 1 · `test-environment.hostile.test.ts` 1이 더 실패했으나 두 파일 단독 8/8 green · 다시 돈 전체 실행에서 0(r4와 같은 부하 의존 · diff 밖 main 파일). Electron `check-right-panel.mjs`는 제품 코드 변경 0이라 돌리지 않았다(verify 4 기준 실행 exit 0) |
| 추가·수정 테스트의 subtree 규칙 | 6파일 — `check-test-budgets` OK · unit 풀 가드 위반 0 · `dom.advance(200)`은 가짜 시계 · `ResizeObserver`는 `vi.stubGlobal`(파일 `afterEach`의 `vi.unstubAllGlobals`) |
| V-pair 자기확인 | `SELF_PASS`: VP-05(D-8) · VP-20(D-9) · VP-28(D-10) · VP-35(D-11) · VP-36(D-12) — 위 좌표. VP-14 · VP-10(BLOCKED_BY VP-05)은 root가 닫혀 verify 판정을 따른다 |
| AC 자기보고와 합계 | AC5 ✅(D-8) · AC14 ✅(D-9) · AC16 ✅(D-10) · AC22 ✅(D-11) · AC23 ✅(D-12). 이번 범위 ✅ 5 · ⚠️ 0 · ❌ 0 = 총 5. 전체 합계는 verify 판정을 따른다 |
| 대상 커밋 | `(r5 구현 — 좌표는 INDEX)` |

### Review Signals — 사실만
- 라운드 5 · impl 턴 `r5`(Claude — 비기능 정정). verify 4(FAIL, round 59 정정 포함) 뒤.
- 같은 축: D-8~D-12는 verify 3 D-6과 같은 “잔여로 남긴 열거 자리에 좌표가 없다” 축이다. D-10은 좌표는 있었으나 입력 값이 변이 상수와 같았다(§2 “운반 값을 구별되게 준다”).
- 환경: root 컨테이너 Claude CLI 실패(같은 서명) · OpenCode CLI 없음.

## [구현자 기입] r6 — ΔV11 구현(열 때 내용 준비 스피너 · 본문 마운트 초점) + verify 5 D-14 + round 60 항 변이 (Claude — 사용자 지시 `/handoff-impl 331 332`)

### 설계 리뷰
- 판정: ΔV11 ⓐ ⓑ를 §30-F대로 구현했고 자리 ①~⑧ · 분기 ⓐ 7 · ⓑ 4 · 등록 변이 M1~M11 · D-14 · round 60을 좌표로 닫았다. plan 규범 행 변경 없음.
- 불변식: “열기는 상자를 먼저 움직이고, 내용과 그 내용에 기대는 초점은 내용이 붙은 커밋에서만 일어난다”. 형제 자리 — 세션 프레임 초점(⑥, 두 번째 layout effect) · 카탈로그 상세 초점(⑦, `FocusOnMount`) · 산출물 뷰어(⑤)를 같은 문맥 하나로 닫았다.
- 형제 입력: 열기 경로 넷(닫힘→열기 · 축소 · 닫는 중 재열기 · 완전히 닫힌 뒤 재열기) · 기다림 취소 둘(닫고 다시 열기 · 닫기만) · 초점 대상 넷(층 · 닫기 · 뷰어 닫기 · 세션 교체는 옮기지 않음).
- 확인한 사실: 실제 React는 렌더 중 같은 값 setState를 무한 재렌더로 끊는다(`renderToString` — “Too many re-renders”). 가짜 DOM은 같은 값을 버려 이 형태를 못 본다 — `SidePaneBody.tsx:15` 가드 항은 Electron ⑧이 잡는다(아래 잠금 표).

### 강제 지점 전수 (§10 대조)

자리 검색은 r6 트리에서 다시 돌렸다(`app/`). 검색 A: 18줄(새 주석 `SidePaneBody.tsx:9` 1줄 늘어남) · 운반 후보 8 · 목록 5 · 제외 3(`ArtifactsView.tsx:112` · `DetailSidePane.tsx:80` · `RightPanelFrame.tsx:342` 닫는 태그) · 미분류 0. 검색 B: 4줄 · 목록 2 · 제외 2(`SchedulesScreen.tsx:105·111`) · 미분류 0(`site_census.mjs`가 두 자리를 `comment`로 보지만 코드 줄 — 눈 확인 그대로). 검색 C(새 코드 자리): `rg -n 'SidePaneContentContext|SidePaneBody' src/renderer/src -g '!*.test.*'` → 11줄 — `SidePaneBody.tsx:7·11·12` · `ResizableSidePane.tsx:8·124` · `SidePaneSlot.tsx:4·82·84` · `RightPanelFrame.tsx:15·266·343`.

| EP | §10이 적은 지점 | 닫은 지점 | 자리별 oracle 좌표 | 남긴 곳 |
|---|---|---|---|---|
| EP-29 ① (VP-45) | `SidePaneSlot.tsx:27` 훅 → `:82` Provider | 1/1 | `SidePaneSlot.interaction.test.ts` `EP-29 slot gates a resizable pane` · `EP-29 (a) mounts open with content` | — |
| EP-29 ② (VP-45) | `RightPanelFrame.tsx:114` 훅 → `:266` Provider · 초점 effect | 1/1 | `RightPanelFrame.transition.test.ts` `EP-29 (b)`~`(g)` | — |
| EP-29 ③ (VP-45) | `RightPanelFrame.tsx:267` 본문 셸 | 1/1 | 같은 파일 `EP-29 (b) opens the box before the layer` · `(c)` · `(e)` — 층 수 · 스피너 | — |
| EP-29 ④ (VP-42) | `DetailSidePane.tsx:40` 본문 셸 | 1/1 | `schedulesScreen.detail.test.ts` `EP-29 행을 누르면 스피너 뒤 상세가 열리고 닫기 버튼에 초점` · `ExtensionsCatalogView.interaction.test.ts` `EP-29 opens the detail after the spinner` | — |
| EP-29 ⑤ (VP-42) | `ArtifactsView.tsx:101` 본문 셸 | 1/1 | 신규 `ArtifactsView.open.test.ts` `EP-29 shows the spinner before the viewer` | — |
| EP-29 ⑥ (VP-45) | `RightPanelFrame.tsx:180` 층 초점(`focusLayer`) — 두 번째 effect `:188-193`가 `content` 거짓→참에 부른다 | 1/1 | `EP-29 (g) focuses the layer after it mounts` · `(g) focuses the close control of a single layer` · `(g) focuses the viewer close control of an artifact layer` · `(g) opening by a session switch keeps focus` | — |
| EP-29 ⑦ (VP-45) | `DetailSidePane.tsx:86` 닫기 버튼 초점 — `:77` `FocusOnMount`가 본문 안에서 마운트될 때 1회 | 1/1 | ④의 두 좌표 초점 단언 | — |
| EP-29 ⑧ (VP-42) | Electron 세션 프레임 순서 | 1/1(두 모드) | `scripts/check-right-panel.mjs` 행 `open-content-order`(`probe.tsx`) — 일반 `pending 1 · centreError 0 · firstMotionMs 49.7` · 축소 `pending 3 · centreError 0 · firstMotionMs 2.4` · exit 0([원문](impl-r6/panel-r6.log)) | — |
| EP-29 ⓐ (VP-43) | `useSidePaneOpenTransition.ts:42-55` `content` 규칙 | 7/7 분기 | (a) `SidePaneSlot` `EP-29 (a)` · (b) `EP-29 (b)` · (c) `EP-29 (c)` · (d) `EP-29 (d)` · (e) 기존 EP-5 + 신규 `EP-29 (e) a fully closed panel waits again on reopen` · (f) `EP-29 (f) a pending open restarts the wait` + 신규 `(f) closing a pending open never mounts the layer` · (g) 위 ⑥ | — |
| EP-29 ⓑ (VP-44) | `SidePaneBody.tsx:11-37` 게이트 | 4/4 분기 | 신규 `SidePaneBody.render.test.ts` `(i)`~`(iv)` — (ii)에 스피너 동안 본문 등장 클래스 없음 단언 | — |
| EP-10 ⑤ (VP-20) | `RightPanelFrame.tsx:164-171` 검색 시 확대 뷰어 pop | 1/1(조건 2항 + 해제) | 기존 두 좌표 + 신규 `EP-10 search keeps an expanded ordinary layer and clears the expansion`(D-14) | — |
| EP-5 ② (VP-05) | `RightPanelFrame.tsx:116-117` 나가는 층 유지 · `:273-274` 나가는 층·아래 층 | 2/2 | 기존 `EP-5 keeps the last layer mounted while closing …` + 신규 `EP-5 the outgoing layer exits visibly once while lower layers hide` | — |

- 검산: 자리 8 + 새 자리 2 + EP-10 ⑤ 1 + EP-5 ② 2 = 13 · 닫음 13 · 남긴 곳 0. 그 밖 EP는 verify 5 좌표 유지.

### 이번 라운드 수정의 잠금
- 판정: 이번 범위의 열거 항목 sweep 79/79 · 남긴 항목 0. `못 잡음`으로 남은 행 0 — 남은 green은 전부 `동치`(코드 근거) 또는 ΔV11 diff 밖 항(아래). 모든 실행 뒤 원복 확인 “모든 파일 원문 그대로”, `git status`의 `app/src` 변경은 이번 구현분뿐이다.

| 묶음 | 변이 | 결과 |
|---|---|---|
| 등록 변이 M1~M11(`impl-r6/registered-r6.jsonl`) — M3·M6은 두 자리 | 13 | red 12 · M8 green → `동치`(아래) · M5는 두 군데 편집이라 손으로 심음(`schedules`·`extensions` 초점 단언 red 2) |
| M8 실현 · 동치 확인(`m8-r6.jsonl`) | 2 | M8-deps(첫 초점 effect 의존에 `content`) red · M8 원문 green(기대 green 일치) |
| M1 자리별(`m1-sites-r6.jsonl`) | 5 | ① · ③ · ④ 두 파일 · ⑤ 각 파일 단독 oracle에서 red 5 |
| M1 Electron(⑧) | 1 | exit 1 — `open-content-order` 두 모드만 `ok:false`(`pending 0`) |
| D-14 인용 변이 X5-viewer(`activeViewer &&` 제거) | 1 | red(신규 좌표) |
| round 60 항 변이 — EP-10 ⑤ `:164-171` · EP-5 ② `:116-117`·`:273-274`(`term_mutants.mjs` 16 + 손 1 `:167` 해제 제거) | 17 | red 15 · `동치` 2 — 첫 실행 green 8 중 6은 입력을 더해 red(`round60-rerun-r6`) |
| ΔV11 항 변이 — 훅 `:42-55` · 본문 `:14-23` · 프레임 `:172-193`(`dv11-terms-r6.jsonl` 중 이 범위 41) | 41 | red 35(가짜 DOM) · Electron red 1(`SidePaneBody.tsx:15-and3`) · `동치` 5 |
| verify 5 `잡음` 재실행(④ — 이번 diff가 닿은 `RightPanelFrame.tsx`·`SidePaneSlot.tsx` 행, verify 5 oracle 그대로) | 28 | red 28 · `red → green` 0(덮개 회귀 없음) · 원복 확인 “모든 파일 원문 그대로”([결과](impl-r6/rerun-v5-r6.result.tsv)) |

- `동치` 근거(코드 · 확인 실행):
  - M8 · `RightPanelFrame.tsx:190-and1`: `content`가 참→거짓이 되는 커밋은 위상 `closed`이고 그때 `switchSession`(`:48`)이 스택을 비워 `top`이 없다 — `focusLayer`가 `:173`에서 돌아간다. M8-deps(같은 실수를 첫 effect에 심음)는 red.
  - `:190-and2`(`mounted = content`): 차이는 처음부터 열린 마운트뿐인데, 그 커밋은 첫 effect도 `focusLayer`를 부른다(열기 커밋은 `returnFocus`를 비운다 — `rightPanelStore.ts:47`).
  - `useSidePaneOpenTransition.ts:44-and2`(`waiting = displayed`): 내용이 이미 참일 때 rAF가 `setContent(true)`를 다시 부를 뿐이다(같은 값).
  - `SidePaneBody.tsx:15-if1`: 두 호스트가 닫힘에서 본문을 내린다(`RightPanelFrame.tsx` `entries.length > 0` · `SidePaneSlot.tsx:45` `mounted`) — 다시 열면 새 본문이 `content === false`로 시작해 `waited`가 초기값으로 참이다.
  - `RightPanelFrame.tsx:173-or2`(`!top` 항): `top`이 없으면 활성 층 ref가 비어 초점 대상이 없다.
  - round 60 `:273-and1`(`!active` 항): `outgoing`은 키가 바뀐 커밋에서만 이전 항목으로 정해져 그 키는 현재 `key`와 다르다 — `outgoing === id`이면 이미 `!active`다.
  - round 60 `:117-and2`(`current` 항): `current`가 거짓인 커밋은 세션·종류·하네스가 바뀐 커밋이고, 같은 layout 단계의 `switchSession`이 그리기 전에 다시 렌더한다 — 그려지는 프레임은 같다.
- round 60 경계 ① 분류: `:274` 항 중 닫는 중 보임에만 닿는 효과는 경계 ①(D-037)이다. 같은 항(`:274-and2` = RV-exit-term)의 깊이 이동 효과는 신규 `EP-5 the outgoing layer exits visibly once …`가 red로 잡는다.
- round 60 `:166` 두 항(검색이 열린 동안 확대 · 검색 닫기)은 INDEX 후보 행 “0332 verify 5 (확장)”의 `:165` 부분이다. 신규 두 좌표(`EP-10 expanding while search stays open keeps the expansion` · `EP-10 closing search keeps the expansion`)는 지금 동작(새 검색을 여는 순간에만 반응)을 잠근 것이고 “검색 시” 해석을 정하지 않는다 — 후보 행은 그대로 둔다.
- ΔV11 diff 밖 항: 같은 실행의 훅 `:17-40`(EP-14 ②′ 기존 코드 — ΔV11이 열거하거나 바꾸지 않음) 9항도 돌렸다. `동치` 6(`:23-or2` · `:26-or3` · `:29-ternary1` · `:34-ternary1` · `:39-or3` · `:39-and5` — 축소 모션 경로가 같거나 정리 함수가 옛 rAF·타이머를 취소한다). green 3(`:26-if1` · `:26-or2` · `:29-spread3`)은 정착 뒤 200ms 타이머가 같은 값 상태를 계속 다시 쓰는 형태라 관측 출력이 같다 — 확장(창 밖) 보고만.
- 검산: 선택 증거 13(M1~M11, M3·M6 두 자리) · 인용 변이 1(X5-viewer) · 새 oracle 1(Electron `open-content-order` — M1 red) · sweep 79(§10 자리 10 + 규칙 칸 분기 11 + 항 변이 58 = round 60 17 · ΔV11 41) = 표 행 94(겹침 — 자리·분기의 기본 변이는 등록 변이·항 변이 행이 겸한다: ① M3-slot · ② M3-frame · ③④⑤ M1 자리별 · ⑥ M4 · ⑦ M5 · ⑧ M1 Electron · ⓐ (a) M9 (b)(c) M2 (d) M7 (e) `:43-if1` (f) M10 · `:46-if1` (g) M8-deps · ⓑ (i) M11 (ii) `:20-and3` (iii)(iv) M6). 재실행 28은 표 행 밖(④ 하한).
- 덮개 회귀: 장치 교체 없음. `RightPanelFrame.transition.test.ts`의 화면 mock이 null 대신 props를 기록하고 선택적으로 닫기 버튼을 그린다 — 기본값(버튼 없음)에서 기존 케이스 입력은 그대로다.
- 남긴 항목: 없음.

### Product/UX 파생 검토
- 열기: 상자가 바로 움직이고(첫 움직임 일반 49.7ms · 축소 2.4ms — 기록만, 경계 ⑤) 그동안 내용 영역 정중앙에 `ArcSpinner`(`role="status"` · `common.loading`)가 보인다. 실측 중심 오차 0px.
- 초점: 열기 초점은 층·닫기 버튼이 실제로 생긴 커밋에서 간다 — 스피너가 초점을 가져가지 않는다. 세션 교체로 열린 패널은 초점을 옮기지 않는다(기존 동작, 이번에 좌표).
- 닫는 중 다시 열기는 스피너 없이 내용을 그대로 쓴다(D-038). 완전히 닫힌 뒤 다시 열면 다시 스피너 뒤 등장이다.
- 스크린 리더: 스피너는 `role="status"`라 열 때마다 “불러오는 중”이 한 번 읽힐 수 있다 — 두 프레임 만에 사라지는 상태라 읽기 전에 빠질 수도 있다. 최소 표시 시간 없음은 경계 ⑥ 그대로다.

### 놓친 잠재 문제 + 대응
| 발견 | 분류 | 처리 |
|---|---|---|
| 내용 상태를 전환 상태 객체 안에 두면 내용 갱신이 정착 타이머를 다시 건다(정착이 200ms 넘게 밀림) | 구현 세부 | `content`를 별도 상태로 두고 위상 `closed`에서 렌더 중 내린다 |
| 프레임 초점 effect는 층이 늦게 붙으면 빈 층에서 돈다 | 구현 세부(§30-F가 전제) | 두 번째 layout effect가 `content` 거짓→참 커밋에서 `focusLayer`를 부른다 |
| `DetailSidePane`의 셸 마운트 초점은 스피너 동안 닫기 버튼이 없어 실패한다 | 구현 세부(M5가 흉내 내던 지금 코드) | 본문 안 `FocusOnMount` |
| 렌더 중 같은 값 setState는 실제 React에서 무한 재렌더지만 가짜 DOM은 버린다 | 하네스 한계 | 해당 가드 항(`SidePaneBody.tsx:15` · 훅 `:43`)은 Electron ⑧ · 가짜 DOM 좌표가 잡는다(훅 `:43-and3`는 넓은 oracle에서 red 11) |
| 열기 뒤 바로 내용을 찾던 기존 테스트 | 구현 세부(§30-F test 행) | 프레임 흘림을 더함 — `backgroundDetail.render` · `schedulesScreen.detail` · `ExtensionsCatalogView.interaction`. 게이트를 끄는 테스트 전용 경로 없음 |
| `SidePaneBody.tsx`가 문맥과 컴포넌트를 함께 내보내 lint 경고 1(`react-refresh/only-export-components`) | 구현 세부(§30-F가 한 파일로 정함) | 경고로 둔다 — error 0 |

### 설계 대비 명시적 차이
- ⓐ (g) 좌표를 `entrypoints.interaction.test.ts`가 아니라 `RightPanelFrame.transition.test.ts`에 두었다 — entrypoints 하네스는 열림·축소 모션을 항상 참으로 mock해 닫힘→열기 순서를 만들 수 없다. 프레임 밖 원점 버튼은 같은 파일에서 트리로 만들었다. 만료·공유·재진입·무효화 축: 해당 없음(같은 프레임 · 같은 store · 같은 effect를 실행한다).
- M8을 원문대로 심으면 `동치`다(위). 같은 실수를 첫 초점 effect에 심은 M8-deps가 (g) 둘째 단언을 red로 만든다.
- 스피너는 본문 요소를 바꾸지 않고 안정된 본문 `div` 안에 들어간다 — 같은 요소에 등장 클래스가 나중에 붙어야 (iii) 전환이 재생된다. 만료·공유·재진입·무효화 축: 해당 없음(요소 수명 = 본문 수명).
- M5는 두 군데 편집이라 `mutate.py` 대신 손으로 심고 원복했다(diff 동일 확인).

### 구현 보고
| 항목 | 내용 |
|---|---|
| 변경 파일 | 제품: `shared/hooks/useSidePaneOpenTransition.ts` · 신규 `shared/ui/SidePaneBody.tsx` · `shared/ui/{ResizableSidePane,SidePaneSlot,DetailSidePane}.tsx` · `features/chat/components/rightpanel/RightPanelFrame.tsx`. 테스트: 수정 `RightPanelFrame.transition.test.ts` · `SidePaneSlot.interaction.test.ts` · `backgroundDetail.render.test.ts` · `schedulesScreen.detail.test.ts` · `ExtensionsCatalogView.interaction.test.ts`, 신규 `SidePaneBody.render.test.ts` · `ArtifactsView.open.test.ts`. scripts: `scripts/right-panel/probe.tsx` · `scripts/check-right-panel.mjs`. 문서: `docs/arch/frontend/design-components.md`(`ArcSpinner` · `DetailSidePane` · `SidePaneHost` · `SidePaneSlot` · `ResizableSidePane` 행 + 새 `SidePaneBody` 행). spec·결과 `impl-r6/` |
| 실행 명령 | `app/AGENTS.md` 로컬 확인 목록 전부 + `xvfb-run -a node scripts/check-right-panel.mjs` · `npm rebuild better-sqlite3`(Node ABI) 뒤 파일 필터 없는 vitest |
| 관측한 게이트 산출 | 가드 6종 exit 0(product-naming 2,986파일 · test-budgets 18 real-git · compositor 발견 4 = 허용 4 · ui-thread OK · doc-inventory OK · migrations OK) · lint 0 error · 20 warning(r5 19 + `SidePaneBody.tsx:7` 1) · typecheck `error TS` 0 · vitest 1,215파일(1 failed · 1,210 passed · 4 skipped) · 13,749케이스(8 failed · 13,729 passed · 1 expected fail · 11 skipped) · unhandled 1 — 전부 `claude-input.cli.integration.test.ts`(root 권한 거부 서명 · r5와 같은 집합 · 이번 diff 밖) · `node --test` 1,298/1,298 · build exit 0 · smoke-hosts OK · smoke-preload OK(키 7) · Electron `check-right-panel.mjs` exit 0(새 행 포함 전 행 두 모드 `ok:true`) |
| 추가·수정 테스트의 subtree 규칙 | 7파일 — `check-test-budgets` OK · unit 풀 가드 위반 0(전체 실행) · 시간은 가짜 시계(`dom.frame`·`dom.advance`) · `ResizeObserver`는 `vi.stubGlobal`(파일 `afterEach`의 `vi.unstubAllGlobals`) · 자식 프로세스·git·SQLite 없음 |
| V-pair 자기확인 | `SELF_PASS`: VP-42(①④⑤⑧) · VP-43(ⓐ 7) · VP-44(ⓑ 4) · VP-45(①②③⑥⑦) · VP-20(D-14) · VP-05(round 60 EP-5 ②) — 위 좌표. REGRESSION VP-29 · VP-41 · VP-10 · VP-17·VP-32는 기존 좌표·Electron 행이 전 행 통과 |
| AC 자기보고와 합계 | AC35 ✅(⑧ · ⓐ ⓑ · ①~⑦) · AC14 ✅(D-14) · AC5 ✅(round 60 EP-5 ② · 뜻 D-037). 이번 범위 ✅ 3 · ⚠️ 0 · ❌ 0 = 총 3. 분모 변경: AC 34 → 35(ΔV11 AC35). 전체 합계는 verify 판정을 따른다 |
| 대상 커밋 | `(r6 구현 — 좌표는 INDEX)` |

### Review Signals — 사실만
- 라운드 6 · impl 턴 `r6`(Claude — 사용자 요구 변경 ΔV11 구현 + verify 5 FAIL 정정).
- 같은 축: round 60 항 변이 green 8 중 6은 “운반 값·분기 입력이 없다” 축(verify 3~5와 같음)이었고 입력을 더해 닫았다. 2는 `동치`.
- 하네스 한계: 가짜 DOM의 `useState`는 같은 값을 버려 렌더 중 무한 재렌더를 재현하지 않는다 — 실제 React와 다른 지점이라 그 형태는 Electron만 본다.
- 환경: root 컨테이너 Claude CLI 실패(같은 서명) · Electron 바이너리 있음.

## [구현자 기입] r7 — ΔV12 구현(폭 하나 · 재시작 = 일반 열기 좌표 · 다시 그릴 때 스피너 없음) (Claude — 사용자 지시 `/handoff-impl 332`)

### 설계 리뷰
- 판정: §31대로 구현했다. EP-30 ①~⑭ · EP-31 ⓡ1~ⓡ4 · 등록 변이 WD1·WD4·WD5·M1′·M9′을 좌표로 닫았다. plan 규범 행 변경 없음.
- 불변식: “패널 폭은 세션 종류와 무관한 값 하나이고, 열린 채 다시 그려지는 패널은 기다림 없이 내용을 보인다”. 형제 자리는 저장(스키마·부분 쓰기·투영) · 소비(선택자·목표 폭·저장 함수) · 실기 행 · 재시작/재진입 두 경로다.
- 재시작 경로는 코드 변경이 없다. `TweakProvider` 기본 `rightPanelOpen: false` 뒤 비동기 투영이 거짓→참 열기를 만든다 — D-040의 “일반 열기”가 지금 동작이고, 이번 턴은 그것을 Electron `lifecycle-restart` 재시작 필드로 잠갔다.

### 강제 지점 전수 (§10 대조)

검색 W를 r7 트리에서 다시 돌렸다(저장소 루트): 24줄 · 운반 후보 19 · 목록 14 · 제외 10 · 미분류 0 · 목록만 0(`site_census.mjs` exit 0). plan의 30줄과의 차이는 지운 줄(`PanelWidths` · 종류별 폭 · `checkEqualWidths` 지역 변수)이다. 새 줄 `probe.tsx:347`(재진입 폭 표본)·`:610`(종류 이동 폭 표본)은 목록(ⓡ3 · ⑭)에 넣었다. 제외는 plan과 같다(`protocol.ts:792` · `RightPanelFrame.tsx:13` · 라우팅 페이지 폭 8줄 — 경계 ①).

| EP | §10이 적은 지점 | 닫은 지점 | 자리별 oracle 좌표 | 남긴 곳 |
|---|---|---|---|---|
| EP-30 ① | `PanelWidths` 삭제 | 1/1 | 검색 W에 `PanelWidths` 0줄(위 실행) | — |
| EP-30 ② | `protocol.ts:802` `PanelWidth.catch(360)` — 분기 (a)~(e) | 5/5 | `settings-store.test.ts` `AC1 settings defaults and bounds %j` 입력 5 | — |
| EP-30 ③ | `protocol.ts:875` 부분 쓰기 | 1/1 | `settings-store.test.ts` `AC1 round-trips right panel settings`(600) | — |
| EP-30 ④⑤ | `ipc.ts:1172` · `TweakProvider.tsx:21` 형 | 2/2 | ⑦ 좌표가 이 형으로 600을 넘긴다 | — |
| EP-30 ⑥ | `TweakProvider.tsx:41` 기본 360 | 1/1 | `TweakProvider.store.test.ts` `starts with the existing defaults …` | — |
| EP-30 ⑦ | `TweakProvider.tsx:107` 투영 | 1/1 | `TweakProvider.store.test.ts` `AC1 persists rightPanelOpen and width` | — |
| EP-30 ⑧ | `RightPanelFrame.tsx:40` 선택자 | 1/1 | Electron `pairedWidth-open`·`-reopen`(520 = ⑬ 저장값) · `kind-switch-keeps-width-*` — 단위 좌표는 이 선택자를 mock한다(아래 차이) | — |
| EP-30 ⑨ | `RightPanelFrame.tsx:67` 목표 폭 | 1/1 | `RightPanelFrame.transition.test.ts` `AC4″ (ii) a kind switch keeps the width`(600) · `entrypoints.interaction.test.ts` `persists the final frame width …`(드래그 중 600) | — |
| EP-30 ⑩ | `RightPanelFrame.tsx:69-71` `saveWidth` — (a)(b)(c) | 3/3 | (a) `persists the final frame width from the pointer release` · (b)(c) `AC4″ (iii) an unchanged or too narrow width is not written` | — |
| EP-30 ⑪ | `rightPanelFrameState.ts:11-13` — 입력 (1)~(4) | 4/4 | `rightPanelFrameState.test.ts` `AC4″ targetWidth clamps the one width` | — |
| EP-30 ⑫ | `probe.tsx:393` 저장값 읽기 | 1/1 | Electron `native-drag-mode-persistence`(stored 604) | — |
| EP-30 ⑬ | `fixtures/opencode-ui/native.ts:15` 520 | 1/1 | Electron `pairedWidth-open`·`-reopen` | — |
| EP-30 ⑭ | 실기 행 교체 | 1/1 | `check-right-panel.mjs:19-21` `requiredMeasurements` · `kind-switch-keeps-width-work`·`-code`(두 모드 `widths [540]`) | — |
| EP-31 ⓡ1 | 채팅 재진입 — 열린 채 마운트 | 1/1 | `RightPanelFrame.transition.test.ts` `EP-31 the frame mounts open with its layer` | — |
| EP-31 ⓡ2 | 산출물 선택 진입 | 1/1 | `ArtifactsView.render.test.ts` `EP-31 a kept selection shows the viewer on page entry` | — |
| EP-31 ⓡ3 | Electron 재진입 | 1/1 | `reenter-open`(두 모드 `rebuilt true · firstLayers 1 · spinner 0 · widths [624]`) | — |
| EP-31 ⓡ4 | Electron 재시작 | 1/1 | `lifecycle-restart` `closedRestart {spinner 0, maxWidth 0}` · `openRestart` 일반 `pending 3 · intermediates 11` · 축소 `pending 2 · intermediates 0` · 둘 다 `settledLayers 1 · settledSpinner false` | — |

- 검산: 자리 18(①~⑭ + ⓡ1~ⓡ4) · 닫음 18 · 남긴 곳 0. 분기: ② 5 · ⑩ 3 · ⑪ 4 = 12, 모두 입력이 있다.

### 이번 라운드 수정의 잠금
- 판정: 열거 항목 sweep 40/40 · 남긴 항목 0 · `못 잡음` 0. 모든 실행 뒤 `# 원복 확인: 모든 파일 원문 그대로`, `git status` 앱 변경은 이번 구현분 23파일뿐이다. spec·결과는 [`impl-r7/`](impl-r7/).

| 묶음 | 변이 | 결과 |
|---|---|---|
| 항 변이 — `term_mutants.mjs` 범위 8(`RightPanelFrame.tsx:40·67·70` · `rightPanelFrameState.ts:10-13` · `TweakProvider.tsx:41·107` · `protocol.ts:801-802·875`) | 5(항 없는 범위 6 — 속성·형 줄) | 첫 실행 red 4 · `:67-nullish1`(`drag ??` 항) green → 드래그 중 폭 단언을 더해 red([`terms.tsv`](impl-r7/terms.tsv) · [`registered-r7.tsv`](impl-r7/registered-r7.tsv)) · 항 변이 5/5 |
| 등록 변이 WD1·WD4·WD5·M1′·M9′(vitest) | 5 | red 5 — WD1 ⑪ · WD4 ⑨ 외 8 · WD5 ⑩ (a)(b) · M1′ EP-29 7 · M9′ ⓡ1·ⓡ2 포함 38([이름](impl-r7/registered-r7.names.txt)) |
| 등록 변이 Electron(`panel-oracle.sh` — JSON 판정) | 5 | WD1 `kindWidth-host-clamp` · WD4 `kind-switch-keeps-width-*` 외 · WD5 `native-drag-mode-persistence`·`lifecycle-restart`·`resize-persistence` · M1′ `lifecycle-restart`·`open-content-order` · M9′ `reenter-open` — 모두 두 모드 `ok:false` |
| 자리 기본 변이 vitest(`sites-r7`) | 7 | ② (a)(c)(d)(e) `catch(361)` red 4 · (b) 범위 500~ red · (c)(d) 범위 없음 red 2 · ③ red · ⑥ red · ⑦ red · ⑪ (1)(2) `return 360` red 11 |
| 자리 기본 변이 Electron(`electron-r7`) | 3 | ⑧ `width: 360` · ⑫ `?.rightPanelWidths` · ⑬ 600 — 모두 red(행 목록은 결과 TSV) |
| verify 6 `잡음` 재실행(④ — 같은 spec·oracle) | 101 | red 101 · `red → green` 0. `V6r-V5r-re:E1-6w`(종류별 폭 쓰기 원문 소멸)는 WD5로 재앵커 — red |

- `동치`: ④⑤ 형 줄 — 형은 지워지면 typecheck만 깨고 실행은 같다. 값이 그 형으로 지나는 것은 ⑦ 좌표(600)가 본다.
- ① 삭제 자리는 변이를 심을 코드가 없다 — 검색 W 0줄이 관측값이다.
- ⑭ 실기 행의 민감도는 Electron WD1·WD4·WD5가 각 행을 red로 만든 것으로 본다(장치 교체: 옛 `mode-width-*`·`kindWidth-equal`이 잡던 “종류별 폭 다름”은 D-039로 계약이 반대가 됐다 — 새 행이 WD4로 같은 축을 반대 방향에서 잡는다).
- 판정기 차이: verify-r6 `panel-oracle.sh`는 `"name"` 바로 뒤 `"ok":false`만 세어 `kindWidth-host-clamp`처럼 `ok`가 뒤에 오는 행을 놓친다. r7 판정기는 JSON을 읽는다.
- 검산: 선택 증거 5(WD1·WD4·WD5·M1′·M9′ — vitest와 Electron은 같은 변이의 두 oracle) · 인용 변이 0 · 새 oracle 3(`reenter-open` · `lifecycle-restart` 재시작 필드 · `kind-switch-keeps-width-*`) · sweep 40(자리 18 + 분기 12 + 항 변이 5 + 등록 5) = 표 행 40(겹침 — 새 oracle과 등록 변이는 sweep 행이 겸한다: ⓡ3 M9′ · ⓡ4 M1′ · ⑭ WD4. 분기는 자리 기본 변이·항 변이 행이 겸한다: ② sites 3 · ⑩ `:70` 항 3 · ⑪ S11·WD1). 재실행 101은 표 행 밖(④ 하한).
- 남긴 항목: 없음.

### Product/UX 파생 검토
- 폭: 첫 실행 360. Work·Code를 오가도 폭이 그대로이고 위상은 `open`이다 — 상자 움직임 0. 드래그·키보드로 바꾼 폭은 값 하나로 저장되고 다음 실행에서도 그 폭이다.
- 재시작: 닫힌 채 저장된 패널은 시작 중 폭 0·스피너 0. 열린 채 저장된 패널은 일반 열기다 — 폭이 움직이고(축소 모션은 즉시) 스피너 뒤 내용.
- 재진입: 채팅 화면으로 돌아오거나 산출물 페이지에 선택이 남아 있으면 스피너 없이 내용이 첫 프레임에 있다. 프레임 DOM은 새로 그린다(D-041).
- 옛 설정 파일의 `rightPanelWidths`는 읽지 않고 360으로 시작한다(경계 ②) — 사용자가 맞춰 둔 Code 폭이 한 번 360으로 돌아갈 수 있다.

### 놓친 잠재 문제 + 대응
| 발견 | 분류 | 처리 |
|---|---|---|
| 드래그 중 미리보기 폭(`drag ??` 항)을 아무 좌표도 보지 않았다 | 구현 세부(⑨ 규칙 칸의 항) | `persists the final frame width …`에 이동 중 프레임 폭 600 단언 추가 — 항 red |
| 이전 판정기가 `ok`가 뒤에 오는 행을 못 센다 | 하네스 한계 | r7 판정기는 JSON 파싱([`panel-oracle.sh`](impl-r7/panel-oracle.sh)). `check-right-panel.mjs` 자체 판정은 영향 없음 |
| `long-task-observation` 일반 모드 52~54ms가 실행마다 들쭉날쭉 | 비귀속(D-017 · 후보 행 → 0335) | 판정 밖 행 그대로. 3회 중 2회 이 행만 `ok:false` |
| 단위 좌표는 `useTweakContext`를 mock해 선택자 ⑧을 지나지 않는다 | 구현 세부 | ⑧은 Electron 좌표로 닫았다(E8 red) |

### 설계 대비 명시적 차이
- `GitContextBar.actions.test.ts`: plan은 tweak mock을 지운다고 했으나 키만 `rightPanelWidth`로 바꿔 남겼다 — 그 파일이 `setTweak` 호출 없음을 단언한다. 만료·공유·재진입·무효화 축: 해당 없음(테스트 mock 키 이름).
- ⓡ1 좌표는 같은 노드 대신 같은 층 id(`data-layer`)가 두 프레임 뒤에도 있는지 본다 — 가짜 DOM은 노드 동일성을 노출하지 않는다. 다시 그리기 자체(새 노드)는 ⓡ3 `rebuilt true`가 본다. 축: 해당 없음(관측 표식만 다름).
- ⑧ 좌표가 plan의 “⑨ 좌표” 대신 Electron 행이다(위 표).

### 구현 보고
| 항목 | 내용 |
|---|---|
| 변경 파일 | 제품: `shared/protocol.ts` · `shared/ipc.ts` · `renderer/.../TweakProvider.tsx` · `features/chat/lib/rightPanelFrameState.ts` · `features/chat/components/rightpanel/RightPanelFrame.tsx`. 테스트 12: `settings-store` · `TweakProvider.store` · `rightPanelFrameState` · `RightPanelFrame.transition` · `entrypoints.interaction` · `ArtifactsView.render` · `tweakConsumers.render` · `generalTab.render` · `GitContextBar.actions` · `Panel.lifecycle` · `Panel.nativeEntries` · `backgroundDetail.render`. scripts: `right-panel/probe.tsx` · `right-panel/electron-main.mjs` · `check-right-panel.mjs` · `fixtures/opencode-ui/native.ts`. 문서: `docs/arch/frontend/state.md` · `docs/generated/inventory.md`(재생성) |
| 실행 명령 | `app/AGENTS.md` 로컬 확인 목록 전부 + `xvfb-run -a node scripts/check-right-panel.mjs`(r7 판정기) |
| 관측한 게이트 산출 | 가드 6종 exit 0(migrations 2,566파일 · doc-inventory OK · product-naming 2,989파일 · test-budgets 18 real-git · ui-thread OK · compositor 발견 4 = 허용 4) · lint 0 error · 20 warning(r6과 같은 수 · 쓴 파일 0) · typecheck `error TS` 0 · vitest 1,215파일(1 failed · 1,210 passed · 4 skipped) · 13,755케이스(8 failed · 13,735 passed · 1 expected fail · 11 skipped) · unhandled 1 — 전부 `claude-input.cli.integration.test.ts`(r6과 같은 8케이스 · 이번 diff 밖) · `node --test` 1,298/1,298 · build exit 0 · smoke-hosts OK · smoke-preload OK(키 7) · Electron `check-right-panel.mjs` 최종 트리 exit 1 — `long-task-observation`(판정 밖 · D-017) 외 `ok:false` 0(r7 판정기 `bad=[]`), 구현 중 3회도 같은 서명 |
| 추가·수정 테스트의 subtree 규칙 | 12파일 — `check-test-budgets` OK · unit 풀 위반 0(전체 실행) · 시간은 가짜 시계 · `ResizeObserver`는 파일 안 stub 클래스(`vi.fn()` 필드) · 자식 프로세스·git·SQLite 없음 |
| V-pair 자기확인 | `SELF_PASS`: VP-04″(⑧~⑩ · WD4 · WD5) · VP-14′(⑪ · WD1) · VP-11′(①~⑦) · VP-01″(종류 이동 ⑨ · ⑭) · VP-42′(ⓡ1~ⓡ3 · M9′ · M1′) · VP-10′(ⓡ4 · M1′). REGRESSION은 Electron 전 행과 ④ 재실행 101이 통과 |
| AC 자기보고와 합계 | AC4″ ✅(①~⑭) · AC35′ ✅(ⓡ1~ⓡ4). 이번 범위 ✅ 2 · ⚠️ 0 · ❌ 0 = 총 2. 분모 35 그대로(AC4′ → AC4″ · AC35 분기 행 → AC35′). 전체 합계는 verify 판정을 따른다 |
| 대상 커밋 | `(r7 구현 — 좌표는 INDEX)` |

### Review Signals — 사실만
- 라운드 7 · impl 턴 `r7`(Claude — 사용자 요구 변경 ΔV12 구현).
- 같은 축: 항 변이 green 1(`drag ??`)은 “운반 값이 관측되지 않는다” 축(verify 3~6과 같음) — 입력을 더해 닫았다.
- 하네스: verify-r6 Electron 판정기의 정규식이 `ok`가 `name` 바로 뒤에 있는 행만 센다 — r7 판정기로 바꿨다.
- 환경: root 컨테이너 Claude CLI 실패(같은 서명) · Electron 바이너리 있음 · `long-task-observation` 판정 밖 흔들림.

## [검증자 기입] 파생 이슈

| # | 이슈 | 출처 pair / 계약·gate | 대응 방향 | 발견 분류 | disposition | 상태 |
|---|---|---|---|---|---|---|
| V1-D1 | 토글 닫기 조건의 "맨 위" 항(`rightPanelStack.ts:59` `index === stack.length - 1`)을 지워도 4,522케이스 green — 스택 중간 타일을 토글로 고르면 pop-to 대신 닫힌다 | VP-13 · EP-4″ ② | 토글 + 스택 중간 대상 입력 | 이행 | BLOCKING | 닫힘 — [verify 3](verify.md) |
| V1-D2 | 닫기 초점 원점 순서(`rightPanelStore.ts:104`) 맞바꿈이 green — 깊이 > 1에서 어느 층의 원점인지 규칙 없음 | VP-06 · D-008 · §5 | 채택 또는 경계 | 확장(창 안) | PLAN_GAP | 닫힘 — [verify 3](verify.md)(ΔV10 D-036 채택) |
| V1-D3 | 세션 교체 감지의 `backend` 항(`rightPanelStore.ts:57`) 제거가 green — 같은 키의 하네스 변경 입력 없음 | VP-03′ · EP-4″ ⑦ | 채택 또는 경계(동치 근거) | 확장(창 안) | PLAN_GAP | 닫힘 — [verify 3](verify.md)(ΔV10 EP-4‴ ⑦′ 채택) |
| V2-D4 | ΔV6 EP-14 ② `RightPanelFrame` 공통 열림 전환 배선 미잠금 — 구현자 “남긴 곳”, `check-right-panel` + ΔV5 판정도 즉시 전환 변이에 `ok:true` | VP-32 / EP-14 ② | 프레임 렌더 좌표 또는 판정에 전환 프레임 측정 · §25-E 선언 경계 ① 정정 | 이행 | BLOCKING | 닫힘 — [verify 3](verify.md) |
| V2-D5 | r1.4 sweep spec·결과 미보존(`impl-r1.4/` 없음) | impl | 다음 구현 턴이 ΔV6 spec 보존 | 기록 | NON_BLOCKING | 닫힘 — [verify 3](verify.md)(`impl-r3/`) |
| V3-D6 | ΔV6 EP-15 ① Claude `ToolGroup.tsx:89` · ⑤ OpenCode `ToolGroup.tsx:93`의 `<Collapsible open>` 배선에 직접 oracle 없음 — `ToolGroup.collapse.test.ts` 두 파일이 트리에 없고 `open={true}` 고정이 4,841케이스 green | VP-31 · §25-E EP-15 ①⑤ | 두 하네스 `ToolGroup.collapse.test.ts` — 열기·닫기·`inert`·닫힌 뒤 해제 단언, E15-1·E15-5와 등록 변이(옛 조건부 마운트) red | 이행 | BLOCKING | 닫힘 — [verify 4](verify.md)(E15-1·E15-5 red) |
| V3-D7 | 같은 키의 종류 변경(E11)이 프레임 effect를 다시 돌리는 edge 미잠금 — `RightPanelFrame.tsx:48` 의존 배열 `kind`·`:73` `current`의 `kind` 항 제거가 chat 3,551 green | VP-03″ path “초안 하네스·종류 선택 → `RightPanelFrame` effect” · 분기 (ii) | `entrypoints.interaction.test.ts`에 E11 프레임 좌표 — I6-kdep·I6-kcur red | 이행 | BLOCKING | 닫힘 — [verify 4](verify.md)(I6-kdep·I6-kcur red) |
| V4-D8 | VP-05 등록 변이 "닫는 중 상태 없이 즉시 unmount"가 잡히지 않는다 — 닫을 때 나가는 층을 버리는 변이(`RightPanelFrame.tsx:116` 조건에 `stack.length > 0`)가 `components/rightpanel` 48케이스 · `check-right-panel.mjs` 134행 모두 green. Electron에 닫는 중 내용 유지 행이 없다 | VP-05 등록 변이 · EP-5 ② | 닫는 중(200ms 안)에도 마지막 층이 마운트돼 있고 끝나면 빠지는 단언 — 단위 좌표 또는 `check-right-panel` 행 | 이행 | BLOCKING | 닫힘 — [verify 5](verify.md)(인용 변이 red) |
| V4-D9 | EP-10 ⑤ 검색 시 확대 뷰어 닫기(`RightPanelFrame.tsx:167` `if (activeViewer && expanded) panelActions.back()`)를 지워도 vitest 6,868 green · Electron은 `long-task-observation`만 실패(판정 밖 행) | VP-20 · EP-10 ⑤ | 확대 뷰어 + 검색 열기 → 뷰어 층 pop 단언 | 이행 | BLOCKING | 닫힘 — [verify 5](verify.md)(인용 변이 red) |
| V4-D10 | 라우팅 페이지 패널 폭(`SidePaneSlot.tsx:64` `measured`)을 360으로 고정해도 `src/renderer` 7,420 green | VP-28 · EP-14 ③ “폭은 안쪽 내용의 실측 폭” | 내용 폭 주입 단언 — C14-d red | 이행 | BLOCKING | 닫힘 — [verify 5](verify.md)(인용 변이 red) |
| V4-D11 | 상세 머리 항 넷 미잠금 — 스킬 아이콘·날짜 보조 줄 · 내장 `연결 방식` 보조 줄 · 네이티브 아이콘 MCP↔플러그인 맞바꿈 | VP-35 · EP-17 ①③④ · D-022 | render 테스트에 아이콘·보조 줄 항 단언 — C17-1i·1m·3m·4i red | 이행 | BLOCKING | 닫힘 — [verify 5](verify.md)(인용 변이 red) |
| V4-D12 | `connectionTone` `RANK` 빨강↔노랑 맞바꿈 green — 섞인 색 입력 없음 | VP-36 · EP-18 ① · D-024 우선순위 | `failed`+`needs-auth` 관측 입력(양방향) — C18-1r red | 이행 | BLOCKING | 닫힘 — [verify 5](verify.md)(인용 변이 red) |
| V5-D13 | 닫는 중 나가는 층을 `hidden`으로 숨겨도(`RightPanelFrame.tsx:262` `hidden = !active && (!exit ‖ stack.length === 0)`) `src/renderer` 7,439 · `check-right-panel.mjs` 134행 green — r5 좌표는 층 수·`inert`만 본다 | VP-05 · EP-5 ② “`closing` 동안 내용 유지” | 닫는 중 나가는 층이 보이는지(`hidden` 아님) 단언 — X5-exit-hidden red | 확장(round 60 정정 — AC5 “내용 DOM 유지”) | NEXT_HANDOFF(확장) | 후보 표 — [verify 5 정정](verify.md) |
| V5-D14 | 검색을 열 때 확대된 일반 타일까지 pop해도(`RightPanelFrame.tsx:167` `activeViewer &&` 제거) green — 대조 입력이 `expanded` 항만 가른다 | VP-20 · EP-10 ⑤ “검색 시 확대 **뷰어** 닫기” | 일반 타일 확대 + 검색 열기 → 스택 유지 · 확대만 해제 — X5-viewer red | 이행 | BLOCKING | 닫힘 — [verify 6](verify.md)(X5-viewer red) |
| V6-D15 | 열린 채 재시작(앱 시작 복원)하면 스피너가 보인다 — 프로브 `measureLifecycle` 재시작 흉내에서 `[data-side-pane-loading]`이 일반 3프레임 · 축소 2프레임. 설정이 비동기로 와서 `open`이 거짓→참으로 바뀌므로(`TweakProvider` 기본 `rightPanelOpen: false`) 열기 순서를 탄다 | D-038 “처음부터 열린 채 마운트되면(앱 시작 복원·페이지 진입 선택) 내용을 바로 보인다” · §30 lifecycle 표 “앱 재시작 … 스피너 없이 내용” · VP-10 · AC35 | 복원 열림은 스피너 없이 내용 — `check-right-panel` `lifecycle` 재시작 행이 스피너 0을 단언(X6-restart-spinner 역방향) · 페이지 진입 선택도 같은 입력 | 이행 — plan 내부 불일치(round 61 정정: D-038 예외는 설계자 추론이고 “앱 시작 복원”은 실제로 닫힘 → 열기다) | PLAN_GAP | 닫힘 — [verify 7](verify.md)(ΔV12 D-040 · ⓡ4 `lifecycle-restart` 재시작 필드 · M1′ Electron red) |
| V7-D16 | 자리 ⑩ `saveWidth`의 경계 320이 잠기지 않았다 — `value >= 320` → `value > 320`(X7-b320)이 `a` 묶음 green. (a) 입력은 320보다 크고 (c) 입력은 320 미만이다 | VP-04″ · §31-E EP-30 ⑩ (a) “320 이상이면 `setTweak`” | 경계 입력 — host 560에서 Home(표시 320) → `setTweak('rightPanelWidth', 320)`. X7-b320 red | 이행 | BLOCKING | 열림 — [verify 7](verify.md) |
| V7-D17 | 자리 ⑩ `saveWidth`의 비교 대상(저장값)이 잠기지 않았다 — `t.width !== value` → `width !== value`(X7-save-target)가 green. (b) 입력은 저장값 = 표시 폭이다 | VP-04″ · §31-E EP-30 ⑩ (a) “놓은 폭이 저장값과 다르고” | 저장값 ≠ 표시 폭 입력 — 저장 600 · host 700(표시 460)에서 End → 460을 쓴다. X7-save-target red | 이행 | BLOCKING | 열림 — [verify 7](verify.md) |
