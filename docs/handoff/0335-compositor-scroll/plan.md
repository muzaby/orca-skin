# Plan — 0335-compositor-scroll

> 절차 정본은 [`handoff-plan/SKILL.md`](../../../.agents/skills/handoff-plan/SKILL.md), 협업/상태 머신은 [`docs/handoff/AGENTS.md`](../AGENTS.md).
> 문서 순서가 계약이다: Part I Product & UX Contract → Part II Technical Design.

## 메타

| 항목 | 값 |
|---|---|
| slug | `0335-compositor-scroll` |
| 작성자 | Claude Code |
| 일자 | 2026-11-29 |
| 매핑 | INDEX 후보 표 0331 행(AC14′ 50ms 이연) · 0332 행(AC13 50ms 이연) 승격 — 조건 "휠 처리·컴포지터 렌더링 전환 착수" |
| 상태 | READY (V1 + ΔV1 … ΔV12) |
| V mode | `Baseline V` + `Delta V` |
| 기준 V | `none` |
| 이번 V revision | `ΔV12` — verify 7 RETURN_TO_PLAN 정정(§25-K). 직전 ΔV11(§25-J) · ΔV10(§25-I) · ΔV9(§25-H) · ΔV8(§25-G) · ΔV7(§25-F) · ΔV6~ΔV6.6(§25~§25-E) · ΔV5(§24) · ΔV4(§23) · ΔV3(§22) · ΔV2(§21) · ΔV1(§20) · V1 |
| 유효 V | `V1 + ΔV1 + ΔV2 + ΔV3 + ΔV4 + ΔV5 + ΔV6(~6.6) + ΔV7 + ΔV8 + ΔV9 + ΔV10 + ΔV11 + ΔV12` — 각 절이 적용 순서다 |
| 기준 트리 | `17377100`(브랜치 `ccr-6a3609ac-ci2zkc` HEAD — `claude/user-test-results-331-333-283mzi` `24335edb`·조사 기준점 `5ff7332a` 포함, `main` 미병합) |
| 실측 런타임 | Electron 39.8.10 · Chromium 142.0.7444.265 · DPR 1 · Linux xvfb — [`evidence/probe/`](evidence/probe/) |

# Part I — Product & UX Contract

## 1. Context / 목표

- **문제**: 스크롤을 느리게 만드는 메인 스레드 작업은 다섯 가지다(§8-A). 휠 입력을 JavaScript가 취소할지 기다리는 곳이 1곳이다. 나머지는 스크롤이나 idle 중에 메인 스레드가 다시 그리기·좌표 측정·hover 갱신을 반복하는 경우다.
- **완료 후**: 모든 스크롤 상자가 휠 입력을 기다리지 않고 합성기에서 움직인다. 강제 레이어는 0개다. 스크롤·idle 중 Paint·Layout은 가상 행이 새로 들어오는 프레임과 hover 멈춤의 시작·복원 프레임에만 남는다.
- **사용자 관점 한 문장**: 어느 화면에서 휠·트랙패드를 굴려도 본문이 즉시 따라오고, 진행 중 표시가 스크롤을 느리게 만들지 않으며, 이전 대화 불러오기·입력란 칩·광택의 모양은 지금과 같다.

## 2. 사용자 의도 / 요구 출처

| 구분 | 내용 | 출처 |
|---|---|---|
| 명시 요구 | “스크롤이 메인 스레드를 거치게 하는 모든 원인을 제거해야한다. 모든 스크롤 상자가 compositor 에서 스크롤 되게 하고 main thread를 유발하는 will-change/translateZ 로 레이어 강제하지 앙ㅎ도롣 해야 한다. 다시 그리지 않고 합성 렌더링만 유발하도록, Compositor thread가 활성화 되도록 고쳐야 한다.” | 라이브 세션 1턴 (2026-11-29) |
| 명시 요구 | “Nav 영역 및 모든 하위 페이지, 우측 패넣 등 모든 ui 요소에서 다 찾은것인가?” → “모든 요소를 나열하라” | 라이브 세션 2·3턴 |
| 명시 요구 | “331 332에서 만족하지 못하는 부분은 추후 휠처리및 컴포지터 렌더링으로 전환 후 다시 시도하겠다.” | 0331 §26-A · 0332 §24-A (2026-11-28~29) |
| 명시 결정 | 착수 순서 “0335 먼저” · 광택 “같은 광택 유지” · hover “스크롤 중 hover 멈춤” · 50ms “재측정·분해만” | 설계 턴 질의 응답 (2026-11-29) |
| 추론 의도 | 이전 대화 불러오기(당김) UX는 유지한다 — 조사 턴이 “passive: true 한 줄만 바꾸면 기존 UX가 깨집니다”(+231.73px)를 보고했고 사용자가 이견을 내지 않았다 | 라이브 세션 1턴 조사 보고 |
| 추론 의도 | “모든 요소”는 스크롤 원인의 **형태**로 닫는다 — 형태마다 정적 게이트와 런타임 판정을 두고, 형태가 없는 일반 스크롤 상자는 대조군 실측으로 닫는다(§4) | D-004 |

## 3. Decision Ledger

| ID | 결정 | 이유/조건 | 출처 | 상태 | 대체 관계 |
|---|---|---|---|---|---|
| D-001 | 모든 스크롤 상자가 휠·터치 입력을 메인 스레드에서 기다리지 않는다. 취소 가능한(`passive: false`) 휠·터치 리스너와 그 안의 `preventDefault`를 없앤다 | “스크롤이 메인 스레드를 거치게 하는 모든 원인을 제거” | 사용자 1턴 | ACTIVE | — |
| D-002 | `will-change`·`translateZ`·`translate3d`·`transform-gpu`·3D 변환으로 레이어를 강제하지 않는다. 합성 레이어는 스크롤 상자·실행 중 애니메이션이 스스로 만드는 것만 둔다 | “will-change/translateZ 로 레이어 강제하지 않도록” | 사용자 1턴 | ACTIVE | — |
| D-003 | 스크롤과 idle은 다시 그리지 않고 합성만 일으킨다. 무한 애니메이션은 transform·opacity만 움직인다 | “다시 그리지 않고 합성 렌더링만 유발하도록” | 사용자 1턴 | ACTIVE | — |
| D-004 | 범위는 좌측 Nav·모든 하위 페이지·우측 패널·설정·전역 오버레이·컴포저를 포함한 renderer 전체다 | “모든 ui 요소에서 다 찾은것인가?” · “모든 요소를 나열하라” | 사용자 2·3턴 | ACTIVE | — |
| D-005 | 0335를 먼저 구현한다. 0331·0332는 0335 verify PASS까지 보류하고, 재개할 때 0331의 당김 계약(P2 “그 입력의 기본 스크롤 막음”·EP-16 ①)을 D-009로 정정한다 | 같은 `TranscriptViewport.tsx`를 고친다 | 사용자 결정(설계 턴) | ACTIVE | — |
| D-006 | 실행 중 광택(`epitaxy-shine`)은 지금과 같은 모양이다 — 같은 색·띠·속도·방향. 구현은 밝은 글자 사본을 transform으로 움직이는 창 안에 둔다 | “같은 광택 유지” | 사용자 결정(설계 턴) | ACTIVE(경고등 부분 SUPERSEDED → D-035, §25-G) | 경고등 “같은 모양” → D-035 |
| D-007 | (SUPERSEDED → D-022, §24) 스크롤 시작부터 `scrollend` 뒤 200ms까지 스크롤 중인 상자의 내용은 hover를 갱신하지 않는다. 끝나면 커서 아래 강조를 복원한다. 관성 스크롤 중 첫 클릭은 스크롤을 멈추는 데만 쓰인다. 포인터 버튼이 눌린 동안(드래그 선택·스크롤바 드래그)은 멈추지 않는다 | “스크롤 중 hover 멈춤”(옵션 설명 포함) · 버튼 예외는 0326 드래그 선택 계약 보존 | 사용자 결정 + 설계 | SUPERSEDED → D-022(§24) | D-022 |
| D-008 | 0331 AC14′(B1~B5)·0332 AC13(폭 저장→Work) 50ms 예산은 전환 뒤 다시 재고, 남은 장기 작업을 소유자별로 분해해 기록한다. 0건은 완료 조건이 아니다. 남은 원인은 새 handoff 후보 행으로 간다 | “재측정·분해만” | 사용자 결정(설계 턴) | ACTIVE | 0331 D-036 · 0332 D-017의 “다시 시도” 이행 |
| D-009 | (보관 부분 SUPERSEDED → D-020, §22) 당김 UX를 유지한다. 최상단 도달 시 조회는 즉시 시작한다. 이전 이력 성공 응답이 휠 제스처 중(마지막 휠 뒤 `HISTORY_GESTURE_GAP_MS` 미만)에 도착하면 보관했다가, 제스처가 끝나면 0331 P6(같은 페인트의 앞삽입·당김 제거·보정)을 한 번 한다. 실패는 보관하지 않는다 | passive로는 관성 휠을 막을 수 없다 — 즉시 삽입 +231.73px, 관성 뒤 삽입 −0.27px(조사 턴 실측) | 조사 권고 → 설계 채택 | ACTIVE | 0331 P2 “기본 스크롤 막음” 대체(0331 재개 때 반영) |
| D-010 | 제스처 끝 기준은 기존 `HISTORY_GESTURE_GAP_MS`(200ms, `historyGesture.ts:1`)를 그대로 쓴다. Windows 실제 터치패드에서 값을 확인해 바꿀 때도 이 상수 하나만 바꾼다 | “제품의 고정 지연값은 실제 터치패드에서 결정해야” — 결정은 AC14 사람 실기 | 조사 턴 + 설계 | ACTIVE | — |
| D-011 | 설정 모달의 왼쪽 목록(Rail)이 높이를 넘으면 휠·키보드로 끝까지 스크롤된다 | 공급자 32개에서 보이는 598px · 내용 1,018px · 휠 420px에도 위치 0(조사 턴 실측) | 조사 발견 + D-004 | ACTIVE | — |
| D-012 | 키보드 스크롤과 iframe 내부 문서의 스크롤은 범위 밖이다 | Chromium은 키 입력을 메인 스레드에서 받아 스크롤을 시작한다. 산출물 iframe 문서는 앱 코드가 아니다 | 설계 | ACTIVE | — |

### 갱신 메모

- 이번 턴에 새로 추가: D-001~D-012(신규 handoff).
- 변경: 없음. 다른 handoff 결정과의 관계 — 0331 D-036·0332 D-017의 이연 조건을 D-008이 이행하고, 0331 P2를 D-009가 대체한다(0331 재개 때 그 plan에서 SUPERSEDED 처리).
- `ACTIVE 결정 ↔ AC` 대조: 충돌 0. D-001↔AC1·AC2 · D-002↔AC3·AC4 · D-003↔AC5·AC7·AC8 · D-004↔AC1·AC3·AC8(표면 S1~S14)·AC12 · D-005↔INDEX 0331·0332 행 · D-006↔AC6 · D-007↔AC9 · D-008↔AC13 · D-009·D-010↔AC2 · D-011↔AC10 · D-012↔§10 선언 경계 B1·B2.

## 4. 요구 비판적 검토

| 질문 | 판단 | 근거 |
|---|---|---|
| 요구가 원인을 겨냥하는가 | **(ΔV1에서 정정 — §20-A: 투명 배경 상자는 매 프레임 재래스터한다)** **전제 정정 + 요구 유지** — 스크롤 상자는 이미 합성된다. 휠 입력 대기는 1곳뿐이고, 나머지 병목은 스크롤 중 메인 스레드가 하는 부가 작업이다. 요구 문장 “다시 그리지 않고 합성만”이 그 부가 작업까지 덮으므로 범위는 줄지 않는다 | 불투명 배경 없는 overflow 상자도 `OverflowScrolling`·휠 스크롤 Paint 0·Layout 0 (`evidence/probe/causes.out.jsonl` `transparent`) |
| 불투명 배경·명령줄 스위치가 필요한가 | **(ΔV1에서 정정 — §20-A·D-013: 불투명 배경이 필요하다)** 아니오 — DPR 1에서도 투명 스크롤 상자가 합성된다 | 같은 기록 `transparent` vs `opaque` 동일 |
| 이미 충족한 부분 | 휠·터치 리스너 7개 중 6개는 이미 `passive: true`이고 `RepaintsOnScroll` 영역은 없다 | §8-B EP-1 · `causes` 전 시나리오 `scrollRects` |
| 더 작은 해법 | `passive: true` 한 줄로는 당김이 +231.73px 튄다 → D-009 보관. `will-change`만 빼면 Paint 51건이다 → scroll-driven animation | 조사 턴 실측 · `composer-sync.out.jsonl` `composerT2` |
| 선행 조사 대조 | 63파일·76자리(overflow 클래스) 재계수 일치 · 비수동 리스너 1곳 일치 · 설정 Rail에 `overflow` 없음 확인(`Rail.tsx:16`) | `rg -o "overflow(-[xy])?-(auto\|scroll)"` → 63/76 |
| 선행 조사와 다른 점 | `translate3d` 행은 이 런타임에서 별도 compositing reason을 만들지 않는다 → 위치 모드 전환의 근거는 측정 이득이 아니라 D-002다. SVG 스피너 `SparkSpinner`가 매 프레임 Layout을 일으킨다(조사 목록에 없음) | `causes` `translate3dRows` · `spark` Layout 31/900ms |
| ACTIVE·기존 결정과 충돌 | 0331 P2(“기본 스크롤 막음”) · 0216 스피너 원본 대조(`statusLine.render.test.ts`) · 0328 컴포저 projection 주석(“transform으로 적용”) — §16에서 처리 | §16 |

- 사용자에게 올릴 결정: 없음(이번 턴 4건 결정 완료).
- 코드 조사로 닫은 사실: §8.

## 5. 동작 / 사용자 흐름

```text
휠·트랙패드 입력
  → 합성기가 즉시 스크롤 (메인 스레드 대기 0)
  → 메인 스레드: 상수 시간 기록만 (DOM 조회·좌표·hit test 0)
  → 스크롤 중인 상자: hover 멈춤
  → scrollend → 200ms → hover 복원 · 읽던 위치 기준점 한 번 캡처
  ↘ 최상단: 조회 즉시 시작 → 응답 보관(휠이 계속되면) → 제스처 끝에 앞삽입·보정 1회
```

### 상태와 전이 — 휠 제스처와 이력 응답 (D-009·D-010)

| # | 시작 상태/이벤트 | 시스템 동작 | 사용자에게 보이는 결과 |
|---|---|---|---|
| H1 | 머리 슬롯이 보임 · before = ready | 0331 F1 그대로 — 조회 1회 즉시 | 머리 스피너 |
| H2 | before = loading · 최상단 · 상향 휠 | 당김 열기(0331 P2). 기본 동작을 취소하지 않는다 — 최상단이라 이동할 거리가 없고, 조상 상자로의 연쇄는 `overscroll-behavior-y: contain`이 막는다 | 당김 공간·스피너 |
| H3 | 성공 응답 도착 · 마지막 휠 뒤 200ms 미만 | 응답을 store에 보관한다. 화면과 `beforeState: 'loading'`은 그대로다 | 당김 48±1·스피너 유지 · 본문 움직임 없음 |
| H4 | 보관 중 휠 계속 | 보관 연장 · 추가 요청 0 | 같음 |
| H5 | 보관 중 마지막 휠 뒤 200ms 경과 | 0331 P6을 1회 실행 — 같은 페인트에 당김 제거·앞삽입·글줄 보정 | 이전 대화가 스피너 자리를 채우고 읽던 글줄은 제자리(≤1px) |
| H6 | 휠 없이 도착(스크롤바·키보드·자동 F1·진입 단위 채움) | 보관 없이 즉시 반영 — 현행 | 현행 |
| H7 | 실패 응답 · 거절 · 세대 불일치 | 보관하지 않는다 — 0331 P7 즉시 | 토스트 1회 · 당김 닫힘 |
| H8 | 보관 중 세션 전환·보기 닫기 | 보관 응답 폐기(현행 세대 검사) | 새 세션은 당김 없이 시작 |
| H9 | 검색 보기 아래 끝(`after`) | 같은 보관 규칙으로 뒤에 붙인다 | 관성이 새 행으로 이어지지 않는다 |

### 상태와 전이 — 스크롤 중 hover 멈춤 (D-007)

| # | 시작 상태/이벤트 | 시스템 동작 | 보이는 결과 |
|---|---|---|---|
| V1 | 상자 A에서 첫 `scroll` · 포인터 버튼 없음 | A에 `data-scroll-active` 부착 → A의 자식은 포인터 반응 없음 | 커서 아래 강조가 한 번 꺼진다 |
| V2 | A 스크롤 계속 | 변경 없음 · 복원 타이머 취소 | 강조 변화 0 |
| V3 | A `scrollend` | 200ms 타이머 | 같음 |
| V4 | 타이머 만료 | 속성 제거 | 커서 아래 행에 강조 복원 |
| V5 | 포인터 버튼이 눌린 채 스크롤(드래그 선택 자동 스크롤·스크롤바 드래그) | 부착하지 않는다 | 현행 |
| V6 | 관성 중 클릭 | 상자 A가 클릭을 받아 스크롤만 멈춘다 | 행이 열리지 않는다(D-007 수용) |
| V7 | 중첩 상자 B(A 안)가 스크롤 | B에만 부착 | A의 다른 행 hover는 유지 |

### 파생 UX / 엣지케이스

- 광택(D-006): 진행 상태 텍스트 위를 밝은 띠가 1.6초 주기로 왼쪽에서 오른쪽으로 지나간다. 기본 글자 `ink3`, 띠 `ink`, 부드러운 가장자리다. 감속 모션에서는 정지한 `ink2` 글자다. 접근성 트리의 텍스트는 한 번만 있다.
- 상태 경고등(`ConversationStatusLine`)은 정적 halo + 퍼지며 사라지는 고리다 — 지금과 같은 모양을 transform·opacity로 그린다.
- 어시스턴트 스피너(`SparkSpinner`)는 원본 artwork·키프레임·크기 그대로다. 움직이는 단위만 마크별 상자로 바뀐다.
- 컴포저: 칩 배경이 스크롤·타이핑·IME 조합 중에도 글자 아래에 붙어 있다(≤1px).
- 설정 Rail: 길면 휠·Tab 이동으로 끝 항목까지 보인다.
- 감속 모션: 광택·경고등·스피너는 정지 상태를 보인다. 컴포저 투영은 모션이 아니므로 감속 모션에서도 정렬된다.
- 테마: white/dark 두 테마에서 광택·경고등 색은 현행 토큰이다.

## 6. 범위 / 비범위

- **범위**: §8-A의 원인 다섯 가지(입력 대기 · 강제 레이어 · 재도색 애니메이션 · 스크롤마다 하는 측정 · 스크롤 중 hover 재도색) 전 자리 · 설정 Rail 스크롤 · 원인 형태의 정적 회귀 게이트 · Electron 표면 판정 도구 · 0331·0332 예산 재측정·분해.
- **비범위**: 키보드 스크롤 시작 경로·iframe 내부 문서(D-012) · 상태 전환 transition(스크롤·idle 중에 돌지 않는다) · 커밋마다 하는 읽던 위치 재캡처(`TranscriptViewport.tsx:1174` — 스트리밍 경로, AC13 분해 대상) · 큰 본문 Markdown 렌더 최적화(D-008) · 창 리사이즈.

| 미룬 항목 | 나중에 하면 더 비싼가 | 처리 |
|---|---|---|
| 50ms 예산 0건 달성 | 아니오 | AC13 분해 결과로 새 handoff 후보 |
| Windows 터치패드 기준 제스처 간격 | 아니오 — 상수 1개(D-010) | AC14 사람 실기 |
| 0331·0332 당김 계약 정정 | 아니오 — 재개 때 ΔV | D-005 · INDEX 비고 |

## 7. Requirements / Acceptance — `R ↔ AT`

표면 S1~S14와 측정 M1~M5의 정의는 §10 EP-12다. “판정 도구”는 신규 `app/scripts/check-scroll-surfaces.mjs`(Electron)다.

| R | AT / AC | 동작 기준 | 검증 수단 — 무엇을 단언하는가 | 프로덕션 도달 경로 |
|---|---|---|---|---|
| R-01 | AT-01 / AC1 | 모든 표면·상태(transcript는 before ready·loading·검색 보기 포함)에서 스크롤 상자에 메인 스레드 스크롤 영역(`WheelEventHandler`·`TouchEventHandler`·`RepaintsOnScroll`)이 0이다. 휠·터치 리스너는 모두 수동이다 | 판정 도구 M1(CDP `LayerTree.scrollRects` 0) · `TranscriptViewport.history-pull.test.ts` 등록 옵션 `{ passive: true }`(이력 유무 2분기) · 정적 게이트 R1 | 실제 휠 → Chromium 합성기 → production 표면 |
| R-02 | AT-02 / AC2 | H1~H9가 성립한다. 관성 휠 30회 중 성공 응답이 오면 제스처가 끝난 뒤 앞삽입되고, 응답 반영 직전 프레임부터 정착까지 매 프레임 읽던 글줄 L의 top 변화 ≤1px·처음 좌표의 글이 같다(0331 AC6″ 기준). 보관 중 당김 48±1·요청 1 | 신규 순수 테스트 `historyWheelGate.test.ts` H3~H8 · store 테스트(보관·폐기·실패 즉시) · Electron `check-transcript-history.mjs` 신규 `pullMomentum`(3화면×5) + 기존 `pull*`·`framesWheel`·`inertia` | 휠 → `TranscriptViewport` → store `readPrevious`/`readSearchEdge` → 보관 관문 → 앞삽입 |
| R-03 | AT-03 / AC3 | 모든 표면의 compositing reason이 허용 집합(§10 EP-3 표) 안이다 — `WillChange*`·`3DTransform`·`Backface*`·`Perspective` 0. transcript 가상 행은 `top`으로 놓이고 계산된 transform이 `none`이다 | 판정 도구 M2(`LayerTree.compositingReasons`, 모르는 이유 red) · `TranscriptViewport` 행 스타일 단위 테스트 · 정적 게이트 R2·R4 | production 표면 렌더 |
| R-04 | AT-04 / AC4 | 컴포저 장식은 textarea 휠·PageDown·caret 이동·하단 타이핑·한국어 IME 조합 중 매 프레임 칩과 그 글자 범위의 rect 차이 ≤1px이다. textarea 스크롤에 JS가 돌지 않고 스크롤 프레임 Paint 0이다. 감속 모션도 같다. 공백 없는 긴 토큰에서 `scrollWidth = clientWidth` | 판정 도구 S9(프레임별 rect · CDP `Input.imeSetComposition`) · `Composer.native-menu.test.ts` 회귀 | 입력 → `ComposerInputSurface` textarea → scroll timeline → `ComposerDecorationLayer` |
| R-05 | AT-05 / AC5 | 진행 표시가 보이는 화면(S14 — 실행 중 도구 제목 129 · busy 버튼 · 경고등 · `SparkSpinner` · OpenCode·작업 스피너)이 idle 1초와 옆 상자 휠 스크롤 동안 Paint 0·Layout 0이다(스타일 tick은 허용) | 판정 도구 M5 | production 컴포넌트 렌더 |
| R-06 | AT-06 / AC6 | 광택은 지금과 같다 — 같은 위상(0.2·0.6·1.0·1.4초)에서 띠 중심 x가 기존 구현과 텍스트 폭의 ±8% 안. 경고등 고리 바깥 반지름 ±1px. 스피너 5위상 화소 차 ≤8(99% 화소). 감속 모션은 정지 `ink2`. 사본은 `aria-hidden`이고 접근성 이름은 1회 | 판정 도구 `look` 시나리오(Web Animations로 위상 고정 → `capturePage`) · `ShimmerText` 렌더 테스트 · `statusLine.render.test.ts`·`sparkCss.test.ts` 갱신 | 상태 → `ShimmerText`/경고등/스피너 렌더 |
| R-07 | AT-07 / AC7 | (→ R-07′, §23) 자유 스크롤(배치 변화·앞삽입·검색 없음) 중 스크롤·휠 핸들러가 DOM 조회·`getBoundingClientRect`·`caretPositionFromPoint`·`getComputedStyle`을 실행하지 않는다. 읽던 위치 기준점은 `scrollend`·배치 측정 직전·앞삽입·검색 진입에서만 잡는다 | §10 EP-5·EP-6 자리별 단위 테스트(호출 수 0 · `scrollend` 뒤 정해진 횟수) · 판정 도구 M4(휠 12회 HitTest ≤ 대조군 S13 + 2) | 휠 → 각 표면의 핸들러 |
| R-08 | AT-08 / AC8 | 표면 S1~S12에서 정지 포인터 휠 8회·24회 동안 Paint·Layout은 (a) 가상 행 마운트·언마운트 프레임 또는 (b) hover 멈춤 시작·복원 프레임에만 있다. (b) 프레임 수는 제스처당 ≤3이고 8회와 24회가 같다 | 판정 도구 M3(프레임 귀속 — §11 판정부) | 실제 휠 → production 표면 |
| R-09 | AT-09 / AC9 | V1~V7이 성립한다. 드래그 선택 자동 스크롤과 복사는 현행대로 동작한다 | 신규 순수 테스트 `scrollHoverPause.test.ts` V1~V7 · 판정 도구 S4·S13 hover 시나리오 · `check-transcript-selection.mjs` 회귀 | document 스크롤 이벤트 → 멈춤 제어기 → `data-scroll-active` → CSS |
| R-10 | AT-10 / AC10 | 공급자 32개 설정 모달의 Rail이 휠로 마지막 항목까지 가고, Tab으로 마지막 항목에 초점이 가면 보인다. Rail은 AC1·AC3·AC8을 만족한다 | 판정 도구 S11 · `SettingsModal.render.test.ts` | 설정 열기 → `SettingsModal` → `Rail` |
| R-11 | AT-11 / AC11 | 계획 댓글 20개가 보이는 동안 옆 transcript를 24회 휠해도 계획 측정·`setGeometry`가 0회다. 계획 상자를 스크롤하면 강조 rect가 글자와 함께 움직이고 측정은 IntersectionObserver 가시성 변화 때만 돈다. 댓글 팝오버 위치는 자기 스크롤 상자의 스크롤에만 다시 계산한다 | `usePlanCommentGeometry` 단위 테스트(가짜 IO·RO·window 스크롤) · `PlanCommentPopover` 단위 · 판정 도구 S10 | 계획 패널 → `usePlanCommentGeometry` → 오버레이 |
| R-12 | AT-12 / AC12 | 신규 CI 게이트 `check-compositor-rules.mjs`가 원인 형태(§10 EP-11 R1~R6)를 fail-closed로 막는다. 기준 트리 `17377100`에서는 §10 목록 자리에서만 red, 구현 트리에서는 green. `ci.yml`·`app/AGENTS.md`에 등록된다 | `check-compositor-rules.test.mjs` 규칙별 양·음 입력 · 기준 트리 실행 기록 · `ci.yml` 단계 | CI → 게이트 |
| R-13 | AT-13 / AC13 | 최종 트리에서 0331 `--perf`(B1~B5×2화면×3) 30창과 0332 `check-right-panel.mjs` 두 모드를 다시 잰다. 50ms 초과 장기 작업 전부를 LoAF·트레이스로 소유자(파일·함수)에 귀속하거나 “미분해 + 사유”로 적는다. 기준선(0331 §26-A · 0332 §24-A)과 나란히 기록하고 남은 원인을 INDEX 후보 행으로 올린다 | 두 판정 도구(`0331 evidence/dv9/judge-without-budget.mjs` · `0332 evidence/dv5/judge-without-budget.mjs`) `ok:true` · 분해 기록 `evidence/budget/`의 귀속률 100% | 0331·0332 경로 그대로 |
| R-14 | AT-14 / AC14 | Windows 설치본에서 마우스 휠·정밀 터치패드·스크롤바 드래그로 transcript 3화면·Git·사이드바·설정 Rail을 쓴다. 당김 관성에서 글줄이 튀지 않고 제스처 끝에 삽입된다. hover 멈춤·광택·칩·한국어 IME가 정상이다. 같은 기기에서 판정 도구 exit 0 | 사람 실기 — Windows 기기·터치패드 관성은 에이전트 환경에 없다 | `build:win` 설치본 |
| R-15 | AT-15 / AC15 | 기존 Electron 계약이 유지된다 — `check-transcript-history.mjs` 기본(390)+검색(6) · `check-transcript-selection.mjs` · `check-transcript-streaming.mjs` · `check-visible-views.mjs` · `check-right-panel.mjs`(판정 도구). 기대값을 바꿔도 되는 곳은 §10 EP-13에 열거한 것뿐이다 | 각 스크립트 exit 0 또는 판정 도구 `ok:true` | 각 스크립트의 production 경로 |

### AC 검증 주의사항

- 기존 테스트 재사용: `TranscriptViewport.history-pull.test.ts:92-94`가 `{ passive: !partial }`을, `:105-118`이 `defaultPrevented`를 단언한다 → EP-13에서 기대값을 바꾼다. `check-transcript-history.mjs` 시나리오 26종(`scenarios.mjs:1-28`)이 있다.
- 사람 실기 항목: AC14만이다. 순수 로직(H·V 상태 기계·게이트 규칙·프레임 귀속)은 단위 테스트로, 수치(≤1px·Paint 0·±8%)는 Electron 39에서 잰다.
- N회 기준: AC11 “측정 0회”의 sink는 `usePlanCommentGeometry`의 `measure` — 호출부는 `schedule` 하나(`:52-54`)이고, `schedule`을 부르는 곳은 IO·RO·window 스크롤(`:56-66`·`:136-138`)·`indexContent`다. 단언은 window 스크롤 항만 제거하는 것을 본다.
- 0건 기준: M1·M2는 허용 집합 밖 0(fail-closed), M5는 Paint·Layout 0(스타일 tick 허용 — 합성 애니메이션도 33Hz `UpdateLayoutTree`를 낸다: `causes` `pulse`·`spinDiv` style 31~34, Paint 0).

## 7-A. V / Trace Matrix

- V mode 판정: 상속할 V가 없다 — Baseline V. 0331·0332의 Electron 검사는 기존 gate 산출물로 AT-15 회귀 oracle에만 쓴다.
- 기준 V 상속 근거: 없음.
- `SUPERSEDED` 분해 pair: 해당 없음.
- 변경이 시작되는 수준: Baseline이라 해당 없음.

### Node registry

| Node | 레벨 | 계약 / 본문 절 | provenance | 기준선 출처 |
|---|---|---|---|---|
| R-01~R-15 · AT-01~AT-15 | R · AT | §7 AC1~AC15 | NEW | — |
| SD-01 · ST-01 | SD · ST | 이력 응답 보관 수명주기 H1~H9 | NEW | — |
| SD-02 · ST-02 | SD · ST | hover 멈춤 수명주기 V1~V7 | NEW | — |
| AR-01 · IT-01 | AR · IT | 휠 관측 → 보관 관문 → store 반영 경계(§9 TO-BE ①) | NEW | — |
| AR-02 · IT-02 | AR · IT | 셸이 설치하는 멈춤 제어기 ↔ 전역 CSS 규칙 ↔ 모든 스크롤 상자 | NEW | — |
| AR-03 · IT-03 | AR · IT | textarea scroll timeline ↔ 장식 투영 | NEW | — |
| AR-04 · IT-04 | AR · IT | 정적 게이트 ↔ `ci.yml` ↔ `app/AGENTS.md` | NEW | — |
| MD-01 · UT-01 | MD · UT | 휠 관문 순수 모듈 | NEW | — |
| MD-02 · UT-02 | MD · UT | 멈춤 상태 기계 | NEW | — |
| MD-03 · UT-03 | MD · UT | 게이트 규칙 R1~R6 | NEW | — |
| MD-04 · UT-04 | MD · UT | transcript 기준점 캡처 시점 · 중첩 조상 탐색 조건 | NEW | — |
| MD-05 · UT-05 | MD · UT | OpenCode 행 앵커 캡처 시점 | NEW | — |
| MD-06 · UT-06 | MD · UT | Git 좌표 보정기의 캡처 시점 | NEW | — |
| MD-07 · UT-07 | MD · UT | 계획 측정·팝오버 스크롤 범위 | NEW | — |
| MD-08 · UT-08 | MD · UT | `ShimmerText`·경고등·스피너 구조 | NEW | — |
| MD-09 · UT-09 | MD · UT | 판정 도구 판정부(scrollRects·reason 집합·프레임 귀속·위상 비교) | NEW | — |
| MD-10 · UT-10 | MD · UT | transcript 가상화 위치 쓰기 모드 | NEW | — |

### Pair registry

| Pair | left ↔ right | requiredness | production path `start → edges → end` | 직접 evidence oracle (자리별 좌표) | 선택적 적대 증거 | §10 |
|---|---|---|---|---|---|---|
| VP-01 | R-01 ↔ AT-01 | REQUIRED | 휠 → 표면 S1~S13 스크롤 상자 → 합성기 | 판정 도구 M1 전 표면 · `TranscriptViewport.history-pull.test.ts` 등록 옵션(이력 on/off) | required — EP-1 :1073을 `passive: !historyEnabled`로 되돌리면 M1 S1 red | EP-1 (7) · EP-2 (2) |
| VP-02 | R-02 ↔ AT-02 | REQUIRED | 휠 → `TranscriptViewport` → `readPrevious`/`readSearchEdge` → 관문 → P6 | `pullMomentum` 3화면 × 5 · 기존 `pull*`·`framesWheel`·`inertia` | required — 관문 제거(즉시 반영) 변이가 `pullMomentum` red(+수백 px) | EP-7 (3) |
| VP-03 | R-03 ↔ AT-03 | REQUIRED | 표면 렌더 → 레이어 트리 | M2 전 표면 · 행 스타일 단위 | required — `directDomUpdatesMode` 제거(기본 transform) 변이가 단위·정적 게이트 red | EP-3 (3) |
| VP-04 | R-04 ↔ AT-04 | REQUIRED | 입력 → textarea → timeline → 투영 | S9 프레임별 rect | required — 투영의 `animation-timeline` 제거 변이 red | EP-3 ③ · EP-5 ⑦ |
| VP-05 | R-05 ↔ AT-05 | REQUIRED | 상태 → 진행 표시 렌더 | M5 S14 | not selected — Paint·Layout 0이 직접 관측이다 | EP-4 (14 — 검색 11 + CSS 3) |
| VP-06 | R-06 ↔ AT-06 | REQUIRED | 상태 → `ShimmerText`·경고등·스피너 | `look` 위상 비교 · 렌더 테스트 | required — 띠 방향을 뒤집은 변이가 위상 비교 red | EP-4 |
| VP-07 | R-07 ↔ AT-07 | REQUIRED | 휠 → 핸들러 | EP-5·EP-6 자리별 단위 · M4 | not selected — 자리별 호출 수가 직접 관측이다 | EP-5 (7) · EP-6 (3) |
| VP-08 | R-08 ↔ AT-08 | REQUIRED | 휠 → 표면 → Paint·Layout | M3 S1~S12 | required — 귀속부 민감도: 마운트 표지가 없는 프레임의 Paint 1건 주입 → red | EP-12 |
| VP-09 | R-09 ↔ AT-09 | REQUIRED | 스크롤 → 제어기 → CSS | `scrollHoverPause.test.ts` · S4·S13 hover | required — 버튼 검사 제거 변이가 `check-transcript-selection.mjs` 드래그 자동 스크롤 red | EP-8 (3) |
| VP-10 | R-10 ↔ AT-10 | REQUIRED | 설정 → Rail | S11 · 렌더 테스트 | not selected | EP-9 (1) |
| VP-11 | R-11 ↔ AT-11 | REQUIRED | transcript 휠 → window 스크롤 → 계획 측정 | 단위 · S10 | not selected | EP-5 ⑤⑥ |
| VP-12 | R-12 ↔ AT-12 | REQUIRED | CI → 게이트 → 트리 | 게이트 단위 · 기준 트리 red 자리 = §10 자리 | required — 규칙별 음성 입력이 green이면 실패(EP-11 표) | EP-11 |
| VP-13 | R-13 ↔ AT-13 | REQUIRED | 0331·0332 경로 | 두 판정 도구 · 귀속 기록 | required — 귀속 기록에서 한 항목 삭제 → 귀속률 검사 red | EP-14 |
| VP-14 | R-14 ↔ AT-14 | REQUIRED | Windows 설치본 | 사람 실기 기록 §14 | not selected | — |
| VP-15 | R-15 ↔ AT-15 | REGRESSION | 각 스크립트 경로 | 스크립트 exit 0 / `ok:true` | not selected | EP-13 |
| VP-16 | SD-01 ↔ ST-01 | REQUIRED | 조회 → 보관 → 제스처 끝 → 반영/실패/폐기 | `pullMomentum` · `pullFailure` · 신규 `pullSwitch`(보관 중 세션 전환) | required — H8 폐기 검사 제거 → `pullSwitch` red | EP-7 |
| VP-17 | SD-02 ↔ ST-02 | REQUIRED | 스크롤 → 멈춤 → `scrollend` → 200ms → 복원 | S4·S13 hover 전·중·후 배경 | not selected | EP-8 |
| VP-18 | AR-01 ↔ IT-01 | REQUIRED | `useHistoryControls` 휠 기록 → 관문 → store | store 통합 테스트(가짜 시계 · `sessionApi.page` 지연) | required — 관문이 `keydown`도 세게 한 변이(H6 위반) red | EP-7 |
| VP-19 | AR-02 ↔ IT-02 | REQUIRED | 셸 설치 → document capture → 속성 → CSS | S13 hover 프레임 수 | not selected | EP-8 |
| VP-20 | AR-03 ↔ IT-03 | REQUIRED | textarea `scroll-timeline` → `timeline-scope` → 투영 | S9 | not selected | EP-3 ③ |
| VP-21 | AR-04 ↔ IT-04 | REQUIRED | `ci.yml` → 게이트 | `ci.yml` 단계 존재 + 기준 트리 red | not selected | EP-11 |
| VP-22 | MD-01 ↔ UT-01 | REQUIRED | 관문 | `historyWheelGate.test.ts` | not selected | EP-7 |
| VP-23 | MD-02 ↔ UT-02 | REQUIRED | 제어기 | `scrollHoverPause.test.ts` | not selected | EP-8 |
| VP-24 | MD-03 ↔ UT-03 | REQUIRED | 게이트 규칙 | `check-compositor-rules.test.mjs` | not selected | EP-11 |
| VP-25 | MD-04 ↔ UT-04 | REQUIRED | transcript 핸들러 | EP-5 ①② · EP-6 ①② 단위 | not selected | EP-5 · EP-6 |
| VP-26 | MD-05 ↔ UT-05 | REQUIRED | OpenCode 핸들러 | EP-5 ③ · EP-6 ③ 단위 | not selected | EP-5 · EP-6 |
| VP-27 | MD-06 ↔ UT-06 | REQUIRED | Git 보정기 | EP-5 ④ 단위 + 기존 펼침 보정 테스트 | not selected | EP-5 |
| VP-28 | MD-07 ↔ UT-07 | REQUIRED | 계획 측정·팝오버 | EP-5 ⑤⑥ 단위 | not selected | EP-5 |
| VP-29 | MD-08 ↔ UT-08 | REQUIRED | 진행 표시 구조 | 렌더 테스트 3종 | not selected | EP-4 |
| VP-30 | MD-09 ↔ UT-09 | REQUIRED | 판정부 | `check-scroll-surfaces.test.mjs` | required — 판정부가 fail-closed인지: 모르는 reason·누락 표면·빈 trace 각각 red | EP-12 |
| VP-31 | MD-10 ↔ UT-10 | REQUIRED | 가상화 옵션 | 행 `style.top` · `style.transform` 빈 값 단언 | not selected | EP-3 ① |

`§10` 열의 수는 그 EP의 자리 수다. 직접 oracle의 입력 칸은 §10 규칙 칸의 분기마다 그 분기로 가는 입력을 둔다(§10 각 표의 `분기 입력` 열).

### 현재 변경의 운영 gate

| Gate | 이번 변경 산출물에 적용되는 이유 | 증거 / 명령 (`app/`) | 실패 범위 |
|---|---|---|---|
| 가드 6종 | `app/**` 수정 · 신규 가드 추가 | `node scripts/check-migrations-appendonly.mjs` · `check-doc-inventory.mjs --check` · `check-product-naming.mjs` · `check-test-budgets.mjs` · `check-ui-thread.mjs` · **`check-compositor-rules.mjs`** | 현재 변경이 유발한 실패 |
| lint · typecheck | renderer·scripts 수정 | `npm run lint && npm run typecheck` | 같음 |
| 전체 단위 | 테스트 추가·수정 | 파일 필터 없는 `./node_modules/.bin/vitest run` · `node --test scripts/*.test.mjs` | 기준선과 차집합 ∅ + 환경 원인만 분리(`docs/handoff/AGENTS.md §판정 범위와 운영 gate`) |
| 빌드 스모크 | renderer 번들 변경 | `npx electron-vite build && node scripts/smoke-hosts.mjs && node scripts/smoke-preload.mjs out/preload` | 같음 |
| Electron 판정 | AC1~AC11·AC13·AC15 | `xvfb-run -a node scripts/check-scroll-surfaces.mjs` · `check-transcript-history.mjs`(기본·`--perf`) · `check-transcript-selection.mjs` · `check-transcript-streaming.mjs` · `check-visible-views.mjs` · `check-right-panel.mjs` | exit 1·판정 실패만 blocking · exit 3(바이너리 없음)은 환경 |
| repository | INDEX·plan·커밋 trailer | `git log -1 --format='%(trailers:only=true)'` | 형식 위반 |

Electron 39.8.10 바이너리는 이 환경에서 내려받을 수 있었다(설계 턴 `github.com/electron/electron/releases` 206 응답 · `evidence/probe/*.out.jsonl` 첫 줄 `chrome 142.0.7444.265`).

---

# Part II — Technical Design

## 8. Research — 현재 코드와 계약

### 8-A. 원인 다섯 가지 — 코드 자리와 실측

| 원인 | 현재 자리 | Electron 39 실측(`evidence/probe/`) |
|---|---|---|
| ① 휠 입력 대기 | `TranscriptViewport.tsx:1073` `{ passive: !historyEnabled }` · `preventDefault` `:1016`·`:1026` | 비수동 → `WheelEventHandler` 영역 · 메인 스레드 wheel 8건. 수동 → 영역 0(`causes` `wheelNonPassive`·`wheelPassive`) |
| ② 강제 레이어 | `TranscriptViewport.tsx:821` `directDomUpdates: true`(기본 `'transform'` → 행마다 `translate3d`) · `ComposerDecorationLayer.tsx:51` `will-change-transform` · `composerScrollProjection.ts:4` `translate3d` | `will-change` → `WillChangeTransform` · `translate3d` 행 → 별도 reason 없음(`translate3dRows`) |
| ③ 재도색 애니메이션 | `app.css:154-180` `epitaxy-shine`(background-position) 사용 5곳 · `app.css:228-252` `status-beacon`(box-shadow) 1곳 · `SparkSpinner.tsx:77-111` SVG `<g>` transform 애니메이션 | 광택 30개 idle 700ms Paint 84 · 경고등 Paint 84 · 스피너 Layout 31/900ms · OpenCode 스피너(SVG rect opacity) Paint 0·Layout 0(`svgchild`) |
| ④ 스크롤마다 측정 | transcript `onScroll` → `captureRestingAnchor` `:1061`(→ `anchor.ts:78` `querySelectorAll`·rect·`caretPositionFromPoint` ≤16회 `:118`) · 검색 위치 `:505-510` · OpenCode `ScrollController.tsx:95-100` → `capture` `:44-57` · Git `useDiffScrollCoordinator.ts:39-49`·`:97` · 계획 `usePlanCommentGeometry.ts:138` · 휠마다 조상 `getComputedStyle` `scrollGeometry.ts:27` | 스크롤마다 caret 측정 → HitTest 11 → 411(`scrollReads`) · Paint·Layout 0 |
| ⑤ hover 재도색 | 커서 아래 행의 `hover:`·`group-hover` 스타일 | 휠 8회 Paint 16 → 멈춤 6(3프레임 · `hover-pause.out.jsonl`) · 포인터 이동이 없으면 0(`hoverNoMove`) |

### 8-B. 전수 조사

| 대상 | 검색/방법 | N | 의미 |
|---|---|---:|---|
| overflow 스크롤 클래스 | `rg -o "overflow(-[xy])?-(auto\|scroll)" app/src/renderer -g '!*.test.*' -g '!*.testfixture.*'` | 63파일 · 76자리 | 조사 턴 수치 재현. 형태 ①~⑤가 없는 일반 상자는 S13 대조군으로 닫는다 |
| 휠·터치 리스너 | EP-1 검색 | 7 | 비수동 1(`:1073`) |
| 휠 기본 동작 취소 | EP-2 검색 | 3 | 휠 2 · keydown 1 |
| 강제 레이어 토큰 | EP-3 검색 | 3 | — |
| 재도색 애니메이션 사용 | EP-4 검색 | 11 | 광택 5 · 경고등 1 · 스피너 마크 5 |
| scroll 핸들러 | EP-5 검색 | 16 | 측정 7 · 상수 시간 9 |
| 조상 탐색 호출 | EP-6 검색 | 6 | 스크롤 경로 3 · 키·포인터 2 · 정의 1 |
| 이력 조회 호출 | EP-7 검색 | 4 | 가장자리 조회 2 · 검색 진입·최신 복귀 2 |
| 가상 목록 | `rg -n "useVirtualRows\(\|useVirtualizer<"` | 8(공용 훅 소비 7 + transcript 1) | 공용 훅은 `directDomUpdates` 미사용 — React가 `top`/2D `translateY`로 놓는다(`VirtualMarkdownView.tsx:43`) |
| JSX 휠·터치 prop | `rg -n "onWheel=\|onTouch(Start\|Move)="` | 0 | — |
| 연속 애니메이션 키프레임 | `rg -n "@keyframes" app/src/renderer/src/styles` | 16줄 · 실제 15(주석 1 — `app.css:260`) | transform·opacity 밖은 `epitaxy-shine`·`status-beacon` 2 |

### 8-C. 외부 계약

| 대상 | 사실 | 근거 |
|---|---|---|
| TanStack `directDomUpdatesMode` | `'transform'`(기본)은 `translate3d`를 쓰고 “Promotes items to their own compositor layer”, `'position'`은 `top`/`left`를 쓴다. 값이 바뀔 때만 쓴다 | 잠금 버전 `@tanstack/react-virtual@3.14.8` `dist/esm/index.d.ts:37-46` · `index.js:41-55` |
| CDP `LayerTree.Layer.scrollRects` | “Rectangle where scrolling happens on the main thread” — `RepaintsOnScroll`·`TouchEventHandler`·`WheelEventHandler` | `causes` 실측에서 비수동 휠만 `WheelEventHandler` |
| scroll-driven animation | `scroll-timeline`·`timeline-scope`·`animation-timeline`으로 textarea 스크롤에 투영 transform이 합성기에서 따라간다 | `composer-alternatives` `composerScrollDriven` — `scrollRects` 0 · Paint 0 · transform `-320` = textarea `scrollTop 320` |
| 합성 스크롤 상자 미러 | `overflow:auto`+`pointer-events:none` 상자에 `scrollTop`을 쓰면 `RepaintsOnScroll` 영역이 생긴다 | `composerAutoMirror` |
| `scrollend` | Chromium 114+ · Electron 39 사용 중 | `useScrollAnchor.ts:88` |

### 수치 / 전칭 표현 검산

- “비수동 휠 리스너는 하나”: EP-1 7줄 중 `passive: true` 리터럴 5 · 변수 `options`(`searchReveal.ts:43` `passive: true`) 1 · `!historyEnabled` 1.
- “키프레임 중 transform·opacity 밖은 둘”: `app.css` 12 + `tokens.css` 3 = 15 중 `epitaxy-shine`(`:156`·`:159`)·`status-beacon`(`:229-243`)만 다른 속성이다.
- 문서 앵커: 0331 `§26-A`(`plan.md:1239`) · 0332 `§24-A`(`plan.md:696`) · 0331 `21-B` P1~P9(`plan.md:680-698`) 존재 확인.
- 기존 테스트: `TranscriptViewport.history-pull.test.ts:92` 등록 옵션 단언 · `:103` `defaultPrevented` · `scenarios.mjs` 26종 확인.

## 9. Architecture / Data & Control Flow — AS-IS → TO-BE

### AS-IS — 현재 구조와 문제 발생 경로

- 관련 V node: SD-01, SD-02, AR-01~AR-03.
- 책임 소유자: `TranscriptViewport`가 휠 취소·당김·읽던 위치를 함께 갖는다. store는 응답 도착 즉시 반영한다. hover는 각 컴포넌트 CSS가 갖는다. 진행 표시는 페인트 속성을 움직인다.

```text
휠 → [비수동 리스너 TranscriptViewport:1073] → 합성기가 JS 응답 대기
   → onWheel: nestedScrollConsumes(조상 getComputedStyle) → preventDefault(:1016·:1026)
scroll(매 프레임) → captureRestingAnchor(querySelectorAll·rect·caret ≤16)
                 → OpenCode rAF capture · Git capture · window capture → 계획 측정 setGeometry
응답 → store patch 즉시 → P6 앞삽입 (관성은 preventDefault로 막음)
idle → epitaxy-shine·status-beacon Paint 매 프레임 · SparkSpinner Layout 매 프레임
textarea scroll → onScroll → projection.style.transform translate3d (will-change 레이어)
```

### TO-BE — 변경 후 목표 구조와 동작 경로

- 변경 후 책임: **휠 관문**(`lib/transcript/historyWheelGate.ts`)이 “마지막 휠 시각”의 단일 소유자다. `useHistoryControls`가 document 휠을 기록하고 store가 성공 응답 반영 전에 관문을 기다린다. **멈춤 제어기**(`shared/ui/scroll/scrollHoverPause.ts`)가 hover 멈춤을 소유하고 셸이 한 번 설치한다. 진행 표시는 합성 속성만 움직인다.

```text
휠 → [수동 리스너] → 합성기 즉시 스크롤
   → onWheel: 상수 시간 판정 → 가장자리일 때만 조상 탐색 · 당김 상태 갱신
   → useHistoryControls → historyWheelGate.note(now)
scroll → 기준점 무효화(상수 시간) · scrollend → 기준점 1회 캡처
document scroll(capture) → scrollHoverPause → data-scroll-active → CSS pointer-events:none
응답(성공) → store: await historyWheelGate.idle() → 세대 검사 → patch → P6
응답(실패) → 즉시 P7
idle → ShimmerText·경고등·스피너: transform/opacity 합성 애니메이션
textarea scroll → scroll-timeline → 투영 transform (합성기, JS 0)
```

### AS-IS → TO-BE Delta

| 비교 축 | AS-IS | TO-BE | 변경 이유 | V / 구현·검증 연결 |
|---|---|---|---|---|
| 책임/소유권 | 휠 취소가 관성 처리를 소유 | 휠 관문이 “제스처 중” 판단을 소유, store가 반영 시점을 기다림 | D-001·D-009 | AR-01 / VP-18 · `historyWheelGate.ts` |
| data/control flow | 스크롤마다 DOM 측정 | `scrollend`·측정 직전·앞삽입·검색에서만 측정 | D-003 | MD-04~MD-07 / VP-25~VP-28 |
| state/contract | 투영 = JS transform + `will-change` | 투영 = CSS scroll timeline | D-002·D-003 | AR-03 / VP-20 |
| error/lifecycle | 응답 즉시 반영 · 실패 즉시 | 성공만 보관 · 실패·세대 불일치 즉시 | D-009 H7·H8 | SD-01 / VP-16 |
| hover | 각 컴포넌트 CSS 그대로 | 스크롤 중 상자 단위로 멈춤 | D-007 | SD-02·AR-02 / VP-17·VP-19 |
| 진행 표시 | background-position·box-shadow·SVG 자식 transform | 사본 창 transform · 의사 요소 transform/opacity · 마크별 상자 | D-003·D-006 | MD-08 / VP-29·VP-06 |
| test seam/관측점 | 0331 Electron 검사(입력 결과만) | `check-scroll-surfaces.mjs`(레이어·영역·프레임 귀속) · `check-compositor-rules.mjs`(형태) | D-004 | MD-09 / VP-30 · AR-04 / VP-21 |
| 제거하는 책임 | `composerScrollProjection.ts`(파일 삭제) · `ComposerInputSurface` `onScroll` · `usePlanCommentGeometry` window 스크롤 · `preventDefault` 2자리 | **삭제** — 같은 일을 scroll timeline·IO·overscroll CSS가 한다 | — | EP-2·EP-3·EP-5 |

### 핵심 책임 분리

| 모듈/레이어 | 책임 | 입력/출력 | 누가 import/호출 |
|---|---|---|---|
| `features/chat/lib/transcript/historyWheelGate.ts` (신규) | 마지막 휠 시각 · `idle(): Promise<void>`(마지막 휠 + `HISTORY_GESTURE_GAP_MS` 뒤 resolve) · 시계·타이머 주입 | `note(now)` → `idle()` | `useHistoryControls`(기록) · `chatStore`(대기) — 같은 feature |
| `shared/ui/scroll/scrollHoverPause.ts` (신규) | V1~V7 상태 기계 + document capture 리스너 설치/해제 | DOM 이벤트 → 속성 | `app/` 셸(1회) |
| `shared/ui/ShimmerText.tsx` (신규) | 광택 표시(기본 글자 + `aria-hidden` 사본 창) | `active`·`children` | 광택 5자리 |
| `app.css` | `[data-scroll-active] > *` 규칙 · 광택 창·경고등 고리 키프레임 | — | 전역(선례 `[data-selection-suppressed]` `app.css:504`) |
| `scripts/check-compositor-rules.mjs` (신규) | 원인 형태 정적 판정(fail-closed) | 소스 → 위반 목록 | `ci.yml` |
| `scripts/check-scroll-surfaces.mjs` + `scripts/scroll-surfaces/` (신규) | 표면 S1~S14 Electron 판정 | 표면 → JSON 행 | verify 실행 도구(CI 아님 — 0326 선례) |

## 10. 계약 / 타입 / 강제 지점

모든 자리 검색은 저장소 루트에서 돈다. 각 목록은 그 검색 출력과 `site_census.mjs` 미분류 0으로 대조했다(설계 턴 실행 — EP-1·2·3·4·5·6·7 모두 `상태: 정상 — 미분류 0`). 줄 번호는 기준 트리 `17377100`이다.

### EP-1 — 휠·터치 리스너는 수동 (AR-01 / VP-01)

검색 `rg -n "addEventListener\(\s*['\"](wheel|mousewheel|touchstart|touchmove)['\"]" app/src/renderer -g '!*.test.*' -g '!*.testfixture.*'` → 7 · 목록 7 · 제외 0.

| # | 자리 | 규칙 | 분기 입력 | 직접 oracle |
|---|---|---|---|---|
| ① | `TranscriptViewport.tsx:1073` | 이력 유무와 무관하게 `{ passive: true }` | 이력 on · off | `TranscriptViewport.history-pull.test.ts` 등록 옵션(두 상태 모두 `{ passive: true }`) · M1 S1 |
| ② | `TranscriptViewport.tsx:1074` touchstart | 유지 `passive: true` | — | 정적 R1 |
| ③ | `SearchModal.tsx:78` | 유지 | — | 정적 R1 |
| ④ | `searchReveal.ts:44` (`:43` options) | 유지 — 같은 파일 상수 객체의 `passive: true` | — | 정적 R1(식별자 해석) |
| ⑤ | `useHistoryControls.ts:28` | 유지 + 휠 관문 기록 추가(EP-7 ③) | — | 정적 R1 · VP-18 |
| ⑥ | `useScrollAnchor.ts:89` | 유지 | — | 정적 R1 |
| ⑦ | `ScrollController.tsx:180` | 유지 | — | 정적 R1 |

### EP-2 — 휠 기본 동작을 취소하지 않는다 (AR-01 / VP-01)

검색 `rg -n -H 'preventDefault\(\)' app/src/renderer/src/features/chat/components/transcript/TranscriptViewport.tsx` → 3 · 목록 2 · 제외 1(`:1044` keydown — D-012).

| # | 자리 | 규칙 | 분기 입력 | 직접 oracle |
|---|---|---|---|---|
| ① | `:1016` 당김 열기 | 제거. 당김 상태 갱신(`consumePendingPull`·`setPulling`)은 유지 | before = loading · 최상단 · `deltaY < 0` | `history-pull.test.ts` — 당김 열림 + `defaultPrevented === false` |
| ② | `:1026` `started`·`consumedPull` | 제거. 관성이 앞삽입 행으로 이어지는 것은 EP-7 보관이 막는다 | `started` · `consumedPull` · `userInput` | 같은 파일 3입력 모두 `defaultPrevented === false` · VP-02 `pullMomentum` |
| — | 연쇄 대체 | Claude `Timeline.tsx:127`·OpenCode `Timeline.tsx:128` 스크롤 상자에 `overscroll-y-contain` | — | 렌더 테스트 클래스 · S1·S3 최상단 상향 휠 후 조상 `scrollTop` 불변 |

### EP-3 — 레이어 강제 토큰 (AR-03 · MD-10 / VP-03·VP-04·VP-20·VP-31)

검색 `rg -n 'will-change|willChange|translateZ|translate3d|transform-gpu|backface|preserve-3d|directDomUpdates' app/src/renderer -g '!*.test.*' -g '!*.testfixture.*'` → 3 · 목록 3.

| # | 자리 | 규칙 | 분기 입력 | 직접 oracle |
|---|---|---|---|---|
| ① | `TranscriptViewport.tsx:821` | `directDomUpdatesMode: 'position'` 추가. 행 JSX는 주축 `top`을 쓰지 않고 `position:absolute`만(TanStack 요구) | 초기 마운트 · 크기 변경 후 | 단위: 행 `style.top` = `start − scrollMargin` · `style.transform` 빈 값 · M2 S1~S3 |
| ② | `ComposerDecorationLayer.tsx:51` | `will-change-transform` 제거 | — | M2 S9 |
| ③ | `composerScrollProjection.ts:4` | 파일 삭제. 투영은 `animation-timeline`(textarea `scroll-timeline: --composer-y y`, 공통 조상 `timeline-scope`). 범위는 컨테이너 쿼리 단위(`translateY(calc(100cqh - 100%))`) 또는 입력·크기 변경 때 쓰는 변수 중 정렬을 통과하는 것 | 휠 · PageDown · caret 이동 · 하단 타이핑 · IME 조합 · 감속 모션 | S9 프레임별 rect ≤1px · `ComposerDecorationLayer.test.ts` 갱신 |

허용 compositing reason 집합(M2): `Root` · `RootScroller` · `OverflowScrolling` · `Scrollbar` · `Viewport` · `Overlap` · `Squashing*` · `ActiveTransformAnimation` · `ActiveOpacityAnimation`. 금지: `/^WillChange/` · `/3D/` · `/Backface/` · `/Perspective/`. 그 밖의 reason은 red이고, 강제가 아닌 근거(예: iframe)를 판정 도구의 허용 표에 `{reason, why}`로 등록해야 통과한다.

### EP-4 — 무한 애니메이션은 transform·opacity만 (MD-08 / VP-05·VP-06·VP-29)

검색 `rg -n 'epitaxy-text-shine|animate-status-beacon|SPARK_TRACK_CLASS\.' app/src/renderer -g '!*.test.*' -g '!*.testfixture.*' -g '!*.css'` → 11 · 목록 11. CSS 정의 자리 `app.css:154-180`(광택) · `:228-252`(경고등) · `:256-500`(스피너 트랙)은 이 표의 ⑫~⑭다.

| # | 자리 | 규칙 | 분기 입력 | 직접 oracle |
|---|---|---|---|---|
| ①~⑤ | `ToolCard.tsx:196` · `WorkToolTimeline.tsx:54` · `ToolGroup.tsx:54` · `AgentTaskRow.tsx:103` · `Button.tsx:128` | `<ShimmerText active>`로 바꾼다. `truncate` 자리는 사본도 같은 말줄임 | 실행 중 · 완료 · 오류(광택 없음) · 감속 모션 | 자리별 렌더 테스트(사본 `aria-hidden`·텍스트 1회) · M5 S14 |
| ⑥ | `ConversationStatusLine.tsx:37` | box-shadow 펄스 → 정적 `ring-4 ring-current/15` + `after:` 고리 transform·opacity | warn · danger · 감속 모션 | 렌더 테스트 · `look` 고리 반지름 · M5 |
| ⑦~⑪ | `SparkSpinner.tsx:77`·`:90`·`:104`·`:108`·`:111` | 마크마다 자기 `<svg viewBox="0 0 100 100">` 루트(겹쳐 놓음)에 트랙 클래스. 기하·키프레임 문자열 불변 | 마크 a~e · 감속 모션(b만) | `statusLine.render.test.ts`(마크별 기하 대조로 갱신) · `sparkCss.test.ts` · M5 Layout 0 |
| ⑫ | `app.css:154-180` | `epitaxy-shine` 키프레임 삭제 → 창·사본 transform 키프레임 | — | 정적 R3 |
| ⑬ | `app.css:228-252` | box-shadow 키프레임 삭제 → 고리 transform·opacity | — | 정적 R3 |
| ⑭ | `app.css:256-500` | `transform-box: view-box` 제거(루트 svg라 불필요) | — | M5 |

### EP-5 — 스크롤 핸들러는 상수 시간 (MD-04~MD-07 / VP-07·VP-11·VP-25~VP-28)

검색 `rg -n "addEventListener\(\s*['\"](scroll|scrollend)['\"]|onScroll(Capture)?=\{" app/src/renderer -g '!*.test.*' -g '!*.testfixture.*'` → 16 · 목록 7 · 제외 9.

| # | 자리 | 규칙 | 분기 입력 | 직접 oracle |
|---|---|---|---|---|
| ① | `TranscriptViewport.tsx:1077` `onScroll` | `captureRestingAnchor` 호출(`:1061`)을 지운다. 스크롤은 기준점을 무효화만 하고 `scrollend`에서 1회 캡처한다. 배치 측정은 기존 대체 경로(`:744` `restingAnchorRef ?? captureAnchor`)가 측정 직전에 잡는다 | 고정 · 비고정 · 보정 중(`selfWriting`) · 진입 이동 중 | 단위: scroll 20회 → `captureAnchor`·`caretPositionFromPoint` 0 · `scrollend` 1 → 1 · 기존 `TranscriptViewport.*.test.ts` |
| ② | `TranscriptViewport.tsx:510` 검색 위치 기록 | `scroll` → `scrollend`로 옮긴다 | 검색 방문 중 · 아님 | 단위: scroll 0회 저장 · `scrollend` 1회 저장 |
| ③ | OpenCode `Timeline.tsx:125`(→ `ScrollController.tsx:78` `onScroll`) | rAF `capture`(`:95-100`)를 지우고 `scrollend`·언마운트에서 캡처. pin·`showJump`는 상수 시간 그대로 | 위 · 아래 · 자동 쓰기 | 단위: scroll 20회 → `querySelectorAll` 0 · `scrollend` → 앵커 1 · 재진입 복원 회귀 |
| ④ | `useDiffScrollCoordinator.ts:97` | 스크롤 중(`scroll` ~ `scrollend`) `querySelectorAll`·rect 0. `scrollend`와 보정 직후에만 캡처. MutationObserver의 RO 등록은 스크롤 중에도 하되 측정은 미룬다 | 펼침 · 접힘 · 문맥 확장 · 자유 스크롤 | 단위 + 기존 `planUpwardExpansionCompensation` 경로 테스트 |
| ⑤ | `usePlanCommentGeometry.ts:138` | window capture 스크롤 리스너 제거(오버레이가 스크롤 내용 안 `relative`라 rect 불변 — `PlanTileContent.tsx:162`) | 다른 상자 스크롤 · 계획 상자 스크롤 · 가시성 변화 | AC11 단위 3입력 |
| ⑥ | `PlanCommentPopover.tsx:74` | window capture → 자기 스크롤 상자(`[data-plan-task-overview]`)의 `scroll`만 | 다른 상자 · 자기 상자 | 단위 2입력 |
| ⑦ | `ComposerInputSurface.tsx:114` | `onScroll` 제거(EP-3 ③) | — | S9 |
| 제외 | `InstallLog.tsx:26` · `ResizableSidePane.tsx:63` · `useRowScrollAnchor.ts:38` · `TaskPanelContent.tsx:74` · `ChatTile.tsx:168`(하네스 `onScroll` 전달 — OpenCode는 ③, Claude는 `useScrollAnchor` rAF의 scroll 속성 3개 읽기) · `TaskProgressList.tsx:72`(툴팁 열림 중 1회 닫기) · `HistoryPanelBoundary.tsx:54` · Claude `Timeline.tsx:122` · `useScrollAnchor.ts:88`(`scrollend` 플래그) | 상자 자신의 scroll 속성 읽기·Map 쓰기·상수 시간 상태만 한다 — 변경 없음 | — | 판정 도구 M4(그 표면의 HitTest·Layout) |

### EP-6 — 조상 스타일 탐색은 결과가 쓰일 때만 (MD-04·MD-05 / VP-07·VP-25·VP-26)

검색 `rg -n 'nestedScrollConsumes\(' app/src/renderer -g '!*.test.*' -g '!*.testfixture.*'` → 6 · 목록 3 · 제외 3(`ScrollController.tsx:139` keydown · `:150` pointerdown — 스크롤 입력이 아님 · `scrollGeometry.ts:15` 정의).

| # | 자리 | 규칙 | 분기 입력 | 직접 oracle |
|---|---|---|---|---|
| ① | `TranscriptViewport.tsx:1010` `onWheel` 첫 줄 | 상수 시간 판정(방향·`scrollTop`·가장자리·당김 상태)으로 결과가 동작을 바꿀 수 있을 때만 호출 | 본문 중간 휠 · 최상단 상향 · 중첩 상자 위 최상단 상향 | 단위: 중간 휠 30회 `getComputedStyle` 0 · 나머지 입력은 현행 결과 |
| ② | `TranscriptViewport.tsx:992` `request` | `canConsumeScroll`(상수) 실패 뒤에만 호출 | 가장자리 · 아님 | 같은 파일 |
| ③ | `ScrollController.tsx:132` 휠 | 고정 상태 + 상향일 때만 호출 | 고정·상향 · 비고정 · 하향 | 단위 3입력 |

### EP-7 — 이력 성공 응답은 휠 제스처 뒤에 반영 (SD-01 · AR-01 · MD-01 / VP-02·VP-16·VP-18·VP-22)

검색 `rg -n -H 'page\(\{' app/src/renderer/src/features/chat/store/chatStore.ts` → 4 · 목록 2 · 제외 2(`:2516` 검색 결과 열기 · `:2842` 최신 복귀 — 휠 가장자리 조회가 아님).

| # | 자리 | 규칙 | 분기 입력 | 직접 oracle |
|---|---|---|---|---|
| ① | `chatStore.ts:2938` `readSearchEdge` | `reply.status === 'ok'`면 `await historyWheelGate.idle()` 뒤 기존 `patch`. 실패는 즉시 `failed()` | 휠 중 성공 · 휠 없음 성공 · 휠 중 실패 · 보관 중 `seq` 변경 · `before`·`after` | store 테스트(가짜 시계) |
| ② | `chatStore.ts:2987` `readPrevious` | 같은 규칙. 보관 중 `entry.history !== loading`이면 폐기(현행 검사) | 휠 중 성공 · 휠 없음 · 실패 · 거절 · 세션 전환 | store 테스트 · `pullSwitch` |
| ③ | `useHistoryControls.ts:17` `note`(등록 `:28`) + 신규 `historyWheelGate.ts` | 휠만 기록한다 — `keydown`·`pointerdown`은 관문에 넣지 않는다(H6) | 휠 · 키 · 포인터 | `historyWheelGate.test.ts` · VP-18 변이 |

`HISTORY_GESTURE_GAP_MS` SSOT는 `historyGesture.ts:1` 하나다(D-010). 관문은 상수를 import하고 다시 적지 않는다.

### EP-8 — 스크롤 중 hover 멈춤 (SD-02 · AR-02 · MD-02 / VP-09·VP-17·VP-19·VP-23)

신규 자리라 구현 뒤 두 검색으로 센다 — `rg -n 'data-scroll-active' app/src/renderer -g '!*.test.*'` → 2(제어기 ① · CSS ②) · `rg -n 'installScrollHoverPause\(' app/src/renderer -g '!*.test.*'` → 2(정의 ① · 셸 설치 ③). 다른 줄이 나오면 목록 밖 자리다.

| # | 자리 | 규칙 | 분기 입력 | 직접 oracle |
|---|---|---|---|---|
| ① | `shared/ui/scroll/scrollHoverPause.ts` | V1~V7. document `scroll`·`scrollend`·`pointerdown`·`pointerup`·`pointercancel` capture·passive. 대상이 `Element`가 아니면 무시. 복원 200ms(상수 `SCROLL_HOVER_RESTORE_MS`) | V1~V7 각각 | `scrollHoverPause.test.ts` |
| ② | `app.css` `[data-scroll-active] > * { pointer-events: none }` | 스크롤 상자 자신은 포인터를 유지(휠·스크롤바) | — | S13 hover 프레임 수 |
| ③ | 셸 1회 설치(`app/` — 위치는 `docs/arch/frontend/layers.md`의 Provider 합성 정본을 따른다) | 마운트에 설치, 언마운트에 해제 | — | S13 · 단위(해제 후 이벤트 무시) |

### EP-9 — 설정 Rail 스크롤 (R-10 / VP-10)

검색 `rg -n -H '<nav className' app/src/renderer/src/shared/ui/Rail.tsx` → 1 · 목록 1.

| # | 자리 | 규칙 | 분기 입력 | 직접 oracle |
|---|---|---|---|---|
| ① | `Rail.tsx:16` | `min-h-0 overflow-y-auto` 추가. 제목·항목 배치 불변 | 항목 32 · 3 | S11 · `SettingsModal.render.test.ts` |

EP-10은 결번이다(가상화 위치 쓰기는 EP-3 ①에 합쳤다).

### EP-11 — 정적 게이트 규칙 (AR-04 · MD-03 / VP-12·VP-21·VP-24)

범위: `app/src/renderer/**/*.{ts,tsx,css}`(테스트·testfixture 제외) + `app/src/renderer/index.html`. 판정할 수 없는 형태는 red다(fail-closed). 예외는 스크립트의 `ALLOWED`에 `{file, rule, count, reason}`으로 등록하고 개수가 늘어도 줄어도 red다(선례 `check-product-naming.mjs`).

| 규칙 | 판정 노드 | 통과 | red |
|---|---|---|---|
| R1 휠·터치 리스너 | `CallExpression` `*.addEventListener(type, h, opts)` | `type`이 `wheel`·`mousewheel`·`touchstart`·`touchmove` 리터럴이고 `opts`가 `passive: true` 리터럴을 가진 객체 리터럴 또는 같은 함수의 `const` 객체 리터럴 식별자 | 그 밖의 `opts` · `type`이 리터럴이 아님 · JSX `onWheel*`·`onTouchStart*`·`onTouchMove*` |
| R2 강제 레이어 | 문자열·템플릿·JSX 텍스트·CSS 토큰 | — | `will-change` · `willChange` · `translateZ(` · `translate3d(` · `transform-gpu` · `backface-` · `preserve-3d` · `perspective` |
| R3 키프레임 속성 | CSS `@keyframes` 선언 | `transform` · `opacity` · `translate` · `scale` · `rotate` · `animation-timing-function` | 그 밖의 속성 |
| R4 가상화 위치 | `directDomUpdates: true`를 가진 객체 리터럴 | 같은 객체에 `directDomUpdatesMode: 'position'` | 없음 · 다른 값 · 스프레드로 판정 불가 |
| R5 메인 스레드 스크롤 속성 | CSS 선언 | — | `background-attachment: fixed` |
| R6 모르는 파일 | 범위 안 다른 확장자 | — | red |

- 단위 oracle(`check-compositor-rules.test.mjs`): 규칙마다 통과 입력 1 · red 입력 ≥1(R1은 비수동·변수 옵션·비리터럴 type·JSX prop 4) · `ALLOWED` 개수 증감 2.
- 기준 트리 실행: R1 `TranscriptViewport.tsx:1073` · R2 `ComposerDecorationLayer.tsx:51`·`composerScrollProjection.ts:4` · R3 `app.css:156`·`:159`·`:229-243` · R4 `TranscriptViewport.tsx:821`에서만 red여야 한다 — 그 밖의 red는 게이트 오탐이다.

### EP-12 — 표면 판정 도구 (MD-09 / VP-08·VP-30)

`check-scroll-surfaces.mjs`는 기존 probe 방식(`check-transcript-selection.mjs` `serveProbe` · `runElectron`)으로 production 컴포넌트를 띄운다. 표면은 아래 14개이고 하나라도 행을 내지 않으면 exit 1이다.

| S | 표면(production 컴포넌트) | 데이터 | 측정 |
|---|---|---|---|
| S1 | Claude Code transcript(`TranscriptView`) — 일반·before ready·loading·검색 보기 | 긴 세션 · 이력 있음 | M1~M4 |
| S2 | Claude Work transcript | 실행 중 도구 제목 129 | M1~M4 |
| S3 | OpenCode transcript | 긴 세션 | M1~M4 |
| S4 | 사이드바 세션 목록(`SidebarRows`) | 300행 · hover 행 | M1~M4 · hover |
| S5 | 카탈로그 목록(`VirtualCatalogList`) | 300행 | M1~M4 |
| S6 | 산출물 코드(`VirtualCodeView`) | 5,000줄 | M1~M4 |
| S7 | 산출물 Markdown(`VirtualMarkdownView`) | 긴 문서 | M1~M4 |
| S8 | Git inline·split(`DiffReview`·`FileDiffSection`·`DiffTable`) | 6파일 펼침 | M1~M4 |
| S9 | 컴포저(`ComposerInputSurface`+장식) | 60줄 · 칩 30 · IME | M1·M2 · 정렬 |
| S10 | 계획 패널(`PlanTileContent` 댓글 20) + 옆 transcript | — | M1~M4 · 측정 수 |
| S11 | 설정 모달(`SettingsModal` 일반 본문·Rail) | 공급자 32 | M1~M4 · Rail 끝 도달 |
| S12 | 설치 로그(`InstallLog`) | 2,000줄 | M1~M4 |
| S13 | 대조군 — 일반 overflow 상자 + hover 행 | 200행 | M1~M4 · HitTest 기준 · hover |
| S14 | 진행 표시 모음(S2 + busy `Button` + 경고등 + `ClaudeSpinner` + `OpenCodeSpinner` + `TaskStatusIcon`) | — | M5 · `look` |

| M | 측정 | 판정 |
|---|---|---|
| M1 | CDP `LayerTree.enable` 후 레이어 변경 1회 강제 → 모든 레이어의 `scrollRects` | 0 |
| M2 | `LayerTree.compositingReasons` 전 레이어 | EP-3 허용 집합 안 |
| M3 | 정지 포인터 `sendInputEvent` mouseWheel 8회·24회 동안 트레이스(`devtools.timeline`) Paint·Layout · 같은 구간 probe가 남긴 `performance.mark`(`oo:rows` = 스크롤 상자 하위 childList 변화 · `oo:hover` = `data-scroll-active` 부착·제거) | 각 Paint·Layout을 직전 `BeginMainFrame` 구간에 귀속 · 그 구간에 표지가 없으면 red · `oo:hover` 구간 ≤3이고 8회 = 24회 |
| M4 | 휠 12회 동안 `HitTest` 수 | ≤ S13 값 + 2 |
| M5 | 입력 없는 1초 + 옆 상자 휠 8회 | Paint 0 · Layout 0 |

판정부는 순수 함수(`scripts/scroll-surfaces/judge.mjs`)로 두고 `check-scroll-surfaces.test.mjs`가 돌린다: 모르는 reason · 표면 누락 · 빈 트레이스 · 표지 없는 Paint 1건 · `oo:hover` 8회≠24회 각각 red.

### EP-13 — 기대값을 바꿀 수 있는 기존 oracle (VP-15)

| 위치 | 바뀌는 기대 | 근거 |
|---|---|---|
| `TranscriptViewport.history-pull.test.ts:92-94` | 등록 옵션 `{ passive: !partial }` → `{ passive: true }` | EP-1 ① |
| 같은 파일 `:105-118` | `defaultPrevented` `partial`·`true` → `false`(요청 횟수 단언은 그대로) | EP-2 |
| `check-transcript-history.mjs` 중 휠 뒤 200ms 안에 응답을 내는 시나리오 | 반영 대기 시각만 `max(응답, 마지막 휠 + 200ms)`로 — 글줄·간격 판정은 그대로 | D-009 H3 |
| `ComposerDecorationLayer.test.ts`(`composerDecorationTransform` import) | 모듈 삭제에 따른 단언 교체 — 정렬은 S9가 대신 | EP-3 ③ |
| `statusLine.render.test.ts`·`sparkCss.test.ts` | 마크별 루트 구조 대조로 교체 — 기하·키프레임 문자열 동일 단언은 유지 | EP-4 ⑦~⑪ |

이 표 밖의 기존 기대값 변경은 PLAN_GAP이다.

### EP-14 — 예산 재측정·분해 (VP-13)

| 자리 | 규칙 |
|---|---|
| `app/scripts/transcript-body/perf.mjs` | 기존 LoAF 기록에 `scripts[]`의 `sourceURL`·`sourceFunctionName`·`invoker`를 남긴다 |
| `app/scripts/right-panel/probe.tsx` `long-task-observation` | `durations`에 더해 같은 LoAF 귀속 항목을 남긴다(0332 §24-A “LoAF·트레이스를 남기지 않는다” 보완) |
| `docs/handoff/0335-compositor-scroll/evidence/budget/` | 30창·두 모드의 장기 작업마다 `소유자 파일·함수 / 미분해+사유` 표 · 기준선(0331 §26-A · 0332 §24-A)과 나란히 |

### 선언 경계

- **B1** 키보드 스크롤과 그 `keydown` 처리(`TranscriptViewport.tsx:1044` `preventDefault` 포함)는 판정하지 않는다(D-012).
- **B2** 산출물 HTML iframe 내부 문서의 스크롤·hover는 판정하지 않는다 — 멈춤 제어기는 앱 document만 본다.
- **B3** 상태 전환 transition(`panel-*`·`depth-*`·`surface-in`·`error-toast`)은 transform·opacity이고 스크롤·idle 중에 돌지 않는다. M3·M5는 전환이 없는 구간만 잰다.
- **B4** 커밋마다 하는 기준점 재캡처(`TranscriptViewport.tsx:1174`)는 스크롤 경로가 아니다. M3는 스트리밍 없는 구간만 잰다. 비용은 AC13 분해 대상이다.
- **B5** 스크롤 제스처 중 같은 행 안에서 기준 글자 위쪽이 다시 흐르는 배치 변화(행 내부 이미지·지연 본문)는 측정 직전 캡처가 이미 흐른 위치를 잡는다. `scrollend` 뒤에는 현행과 같다.
- **B6** 정적 게이트는 SVG 자식 애니메이션(⑦~⑪ 형태)을 판정하지 않는다 — 클래스 경유 연결이라 소스 형태로 닫히지 않는다. M5가 대신한다.
- **B7** 측정은 Linux xvfb·DPR 1이다. Windows GPU·DPR>1·터치패드 관성은 AC14다.

- 같은 규칙이 여러 레이어에 있다면 SSOT: 제스처 간격 = `HISTORY_GESTURE_GAP_MS`(features/chat) · hover 복원 = `SCROLL_HOVER_RESTORE_MS`(shared — shared는 features를 import할 수 없어 별도 상수, 의미가 다르다).
- “다른 게이트가 막는다”: B6만 — M5가 S14의 스피너를 실측한다(설계 턴 `spark` Layout 31 재현).
- 선택적 필드: `directDomUpdatesMode` 미지정 = `'transform'`(TanStack 기본) → R4가 막는다.
- 외부 SDK 경계: TanStack `position` 모드는 행이 `position:absolute`이고 주축 위치를 JSX에 쓰지 않아야 한다(§8-C).

## 11. 구현 설계

| 변경/신규 파일 | 책임 | 변경 내용 | 테스트 seam |
|---|---|---|---|
| `features/chat/components/transcript/TranscriptViewport.tsx` | 휠·스크롤·가상화 | EP-1 ① · EP-2 · EP-3 ① · EP-5 ①② · EP-6 ①② | 기존 fake DOM(`viewportMount.testfixture.ts`) |
| `features/chat/lib/transcript/historyWheelGate.ts` (신규) | 휠 관문 | `note`·`idle` · 시계·타이머 주입 | 순수 |
| `features/chat/hooks/useHistoryControls.ts` | 휠 기록 | `note` 호출 추가 | 기존 훅 테스트 |
| `features/chat/store/chatStore.ts` | 반영 대기 | EP-7 ①② | store 테스트 · `sessionApi` 가짜 |
| `harnesses/claude/transcript/Timeline.tsx` · `harnesses/opencode/transcript/Timeline.tsx` | 연쇄 차단 | `overscroll-y-contain` | 렌더 |
| `harnesses/opencode/transcript/ScrollController.tsx` | 행 앵커 | EP-5 ③ · EP-6 ③ | 단위 |
| `hooks/useDiffScrollCoordinator.ts` | Git 보정 | EP-5 ④ | 단위 |
| `hooks/usePlanCommentGeometry.ts` · `rightpanel/PlanCommentPopover.tsx` | 계획 측정 | EP-5 ⑤⑥ | 가짜 IO·RO |
| `common/composer/ComposerDecorationLayer.tsx` · `ComposerInputSurface.tsx` · `composerScrollProjection.ts`(삭제) | 컴포저 투영 | EP-3 ②③ · EP-5 ⑦ | S9 |
| `shared/ui/ShimmerText.tsx` (신규) + 5 사용처 | 광택 | EP-4 ①~⑤ | 렌더 |
| `ConversationStatusLine.tsx` · `SparkSpinner.tsx` · `sparkTracks.ts` | 진행 표시 | EP-4 ⑥~⑪ | 렌더 · `sparkCss.test.ts` |
| `styles/app.css` | 키프레임·전역 규칙 | EP-4 ⑫~⑭ · EP-8 ② | 정적 R3 · S13 |
| `shared/ui/scroll/scrollHoverPause.ts` (신규) + 셸 설치 | hover 멈춤 | EP-8 ①③ | 순수 |
| `shared/ui/Rail.tsx` | Rail 스크롤 | EP-9 | 렌더 · S11 |
| `scripts/check-compositor-rules.mjs` + `.test.mjs` (신규) | 정적 게이트 | EP-11 | `node --test` |
| `scripts/check-scroll-surfaces.mjs` + `scripts/scroll-surfaces/{probe.tsx,electron-main.mjs,judge.mjs}` + `.test.mjs` (신규) | 표면 판정 | EP-12 | 판정부 순수 |
| `scripts/transcript-history/scenarios.mjs`·`probe.tsx` | `pullMomentum`·`pullSwitch` | AC2·ST-01 | Electron |
| `scripts/transcript-body/perf.mjs` · `scripts/right-panel/probe.tsx` | LoAF 귀속 | EP-14 | 기존 `.test.mjs` |
| `.github/workflows/ci.yml` · `app/AGENTS.md` | 게이트 배선 | 가드 단계·스크립트 목록 | `ci.yml` 대조 |
| `docs/arch/frontend/design-system.md` · `design-components.md` | 정본 문서 | 모션 규칙(합성 속성만·강제 레이어 금지·스크롤 hover 멈춤) · `ShimmerText` 행 · `Rail`·`SparkSpinner`·`ComposerDecorationLayer` 행 | `check-doc-inventory.mjs --check` |

### 광택 구조 (D-006)

```text
<span class="relative inline-block (사용처 클래스 유지 · truncate면 사본도)">
  {children}                                  ← 기본 글자 ink3 (접근성 트리 1회)
  <span aria-hidden class="창 absolute inset-0 overflow-hidden
        mask: 정적 수평 그라데이션(부드러운 가장자리) · animation: 창 이동(transform)">
    <span class="사본 absolute inset-0 같은 글꼴·말줄임 color: ink ·
          animation: 반대 이동(transform) — 창과 같은 시간·이징">{children}</span>
  </span>
</span>
```

- 두 애니메이션은 같은 스타일 갱신에서 시작해 같은 타임라인을 쓴다 — 사본은 기본 글자에 고정되어 보인다. 실측 원형: `causes` `shineWindow` Paint 0.
- 위상 정렬은 AC6이 기존 `epitaxy-shine`(background-size 200% · 200%→−200% · 1.6s linear)과 비교한다.
- `active=false`면 사본을 렌더하지 않는다. 감속 모션: 창 숨김 + 기본 글자 `ink2`.

### 판정부 프레임 귀속 (M3)

- 트레이스 이벤트 `BeginMainFrame`(또는 `BeginFrame`) 시작부터 다음 시작까지를 한 구간으로 본다. `performance.mark`는 `blink.user_timing` 이벤트로 같은 시계에 온다.
- probe는 측정 직전 표면의 스크롤 상자에 `MutationObserver(childList, subtree)`와 `data-scroll-active` 속성 관측을 걸어 표지를 남긴다.

### 테스트 가능성

- 별도 순수 파일: `historyWheelGate.ts`(DOM 없음) · `scrollHoverPause.ts`(상태 기계 + 얇은 설치부) · `scroll-surfaces/judge.mjs`.
- 기존 메커니즘 재사용: `useHistoryControls`의 document 휠 리스너(`:28`)가 이미 제스처 간격으로 입력을 기록한다(`input.current.until`) — 관문은 휠만 따로 센다(H6).
- 순서 관측: store 테스트는 가짜 시계로 `note(0)` → 응답(50) → 시계 249에서 미반영 · 250에서 반영을 단언한다.

## 12. End-to-end 영향

### producer → consumer

```text
document wheel → useHistoryControls → historyWheelGate ─┐
sessionApi.page 성공 → chatStore readPrevious/readSearchEdge → await idle ┘ → patch → TranscriptViewport P6
```

- producer 기준: 응답 내용·세대 검사·실패 처리는 그대로다. 바뀌는 것은 성공 반영의 시각뿐이다.
- consumer 파생: `beforeState: 'loading'`이 보관 동안 유지되므로 `HistoryEdge`·당김 표시는 코드 변경 없이 H3·H4를 보인다.

### 부팅/등록/초기화 변경 시 기존 소비처

| 기존 소비처 | 영향 | 회귀 AC |
|---|---|---|
| 셸 Provider 합성 순서(`docs/arch/frontend/layers.md`) | 멈춤 제어기 설치 1개 추가 — 값·전역 상태를 늘리지 않는다 | AC9 |
| `useHistoryControls` 활성 조건(`page`·`search` 존재) | 관문 기록은 같은 조건에서만 돈다 — 조회도 같은 조건에서만 생긴다 | AC2 |

## 13. Lifecycle / 오류 / 정리

- 생성/시작: 셸 마운트에 멈춤 제어기 설치. 관문은 모듈 상태(시계 주입).
- 취소/중단: 보관 중 세션 전환·보기 닫기 → 기존 세대 검사가 폐기(H8).
- 종료: 셸 언마운트에 리스너 해제 · 진행 중 복원 타이머 해제. 요소가 사라지면 `WeakMap` 타이머가 같이 사라진다.
- retry/timeout: 관문 대기에는 상한이 없다 — 휠이 계속되는 동안 보관한다. 휠이 멈추면 200ms 뒤 반영한다.
- 다중 저장소 쓰기: 해당 없음(store patch 1회). 문서 산출물 사본은 `plan.md`와 `INDEX.md`(0335 행·0331·0332 비고·후보 표 2행) — 이 턴에 함께 쓴다.

## 14. 성능 / 상한 / 최적화

- 새 출력·요청: 없음. 보관은 요청 수를 늘리지 않는다(H4 요청 0).
- 휠 이벤트당 메인 스레드 작업: 상수(관문 기록 + 상태 판정). 조상 탐색은 가장자리 제스처 시작에서만.
- hover 멈춤 비용: 부착·제거마다 상속 속성 변경 1회 + 강조 행 Paint — 제스처당 ≤3프레임(`hover-pause` 6건 = 3프레임).
- 잃는 부수 효과: 스크롤 중 기준점이 없어 B5가 생긴다 · 관성 중 첫 클릭이 행을 열지 않는다(D-007) · 응답 반영이 최대 200ms 늦다(H3).

## 15. 외부 구현 포트 / 문서 계약

해당 없음 — 외부 구현자가 구현할 port·schema·config를 바꾸지 않는다.

## 16. 기존 결정·규칙과의 관계

| 기존 결정/규칙 | 출처 | 본문에서 건드리는 문장 | 결과 |
|---|---|---|---|
| 0331 P2 “그 입력의 기본 스크롤 막음” · EP-16 ① 휠 자리 | `0331 plan.md:688` · `:750` | D-009 · EP-2 | 변경 — 0331 재개 때 그 plan에서 SUPERSEDED(D-005) |
| 0331 AC6″ 글줄 ≤1px · P6 같은 페인트 | `0331 plan.md:704` | AC2 | 유지 — 반영 시각만 늦춘다 |
| 0326 드래그 선택·행 마운트 시 선택 취소 | `check-transcript-selection.mjs` | D-007 버튼 예외 · AC15 | 유지 |
| 0216 스피너 원본 대조(기하·키프레임 문자열) | `SparkSpinner.tsx:1-16` · `statusLine.render.test.ts` | EP-4 ⑦~⑪ | 유지(문자열) · 변경(구조 — 마크별 루트) |
| 0328 컴포저 “scroll offset은 transform으로 적용” | `ComposerDecorationLayer.tsx:43-44` 주석 | EP-3 ③ | 변경 — offset 소유는 여전히 textarea 하나(scroll timeline) |
| renderer “새 CSS 규칙을 추가하지 않는다” | `app/src/renderer/AGENTS.md §스타일` | EP-8 ② · EP-4 ⑫⑬ | 예외 1 — 전역 속성 선택자는 유틸로 76자리에 퍼뜨릴 수 없다. 선례 `[data-selection-suppressed]`(`app.css:504`). 키프레임은 기존 규칙 교체 |
| 디자인 시스템 “앱이 제어하는 스크롤 … 사용자가 스크롤하면 즉시 제어권” | `design-system.md:203` | D-001 | 유지 |
| UI 스레드 경계 | `check-ui-thread.mjs` | 신규 모듈 2개 | 유지 — 동기 I/O·호스트 경로 없음 |

## 17. 리스크 / 트레이드오프

| 리스크 | 완화/결정 |
|---|---|
| Windows 터치패드 관성 이벤트 간격이 200ms를 넘으면 제스처 중간에 반영된다 | AC14에서 재고 상수 하나만 바꾼다(D-010) |
| scroll-driven animation 범위 계산 오차로 칩이 어긋난다 | AC4 프레임별 ≤1px · 두 범위 방식 중 통과하는 것을 쓴다(EP-3 ③) |
| 광택 사본이 말줄임·줄바꿈에서 기본 글자와 갈린다 | 사본이 같은 상자·클래스를 쓴다 · AC6 위상 비교 |
| hover 멈춤 전역 규칙이 `pointer-events-auto`를 가진 자식에는 걸리지 않는다 | renderer 전체 3곳(`rg -n "pointer-events-auto"` → 3) — 스크롤 내용 안이면 S# 측정에서 드러난다 |
| 0331·0332 보류 동안 같은 파일 충돌 | D-005 — 0335 PASS 뒤 재개 |

- 되돌리기 어려운 결정: 없음 — 저장 형식·IPC·공개 계약 변경 없음.
- 신규 의존성: 없음.

## 18. 영향 받는 파일 / 문서

- `app/src/renderer/**` — §11 표.
- `app/scripts/**` — 게이트 1 · 판정 도구 1 · 기존 probe 3.
- `.github/workflows/ci.yml` · `app/AGENTS.md` · `docs/arch/frontend/design-system.md` · `docs/arch/frontend/design-components.md` · `docs/generated/inventory.md`(재생성 필요 시).
- `docs/handoff/0335-compositor-scroll/{plan.md,evidence/}` · `docs/handoff/INDEX.md`.

## 19. 게이트

- 적용할 하위 가이드: `app/AGENTS.md §better-sqlite3 ABI · 제약 환경 게이트 가이드` · `app/src/renderer/AGENTS.md`.
- 환경 제약: Electron 바이너리는 내려받을 수 있다(§7-A). DB 로드 스위트의 ABI 실패는 기준선 분리.
- 기본 정적 게이트: `npm run lint && npm run typecheck` + 가드 6종.
- 관련 테스트: §7-A 운영 gate 표.
- 사람 실기: AC14.

## READY self-review

- 여러 턴의 결정: 사용자 1~3턴·0331/0332 이연·설계 턴 4결정을 D-001~D-012로 보존했다(§3).
- Part I만으로 완료 상태가 읽힌다: §1·§5 상태표 H1~H9·V1~V7·§7.
- 조건절 원문: “will-change/translateZ 로 레이어 강제하지 않도록”·“다시 그리지 않고 합성 렌더링만”·“전환 후 다시 시도”를 §2에 원문으로 두었다.
- 실측: 원인 다섯 가지 모두 Electron 39에서 재현하고 대체안의 Paint·Layout·영역을 쟀다(`evidence/probe/*.out.jsonl` 4파일 · 측정 28행).
- 전수: EP-1~EP-7·EP-9 검색을 `site_census.mjs`로 돌려 미분류 0(설계 턴). 신규 자리 EP-8·EP-11~EP-14는 구현 뒤 검색 명령을 적었다.
- 규칙 칸 ↔ 분기 입력: 각 EP 표에 `분기 입력` 열을 두었다.
- 열린 입력 집합 산출물: 정적 게이트(EP-11)와 판정부(EP-12 · M2 허용 집합)를 fail-closed로 설계했다.
- semantic 목표의 직접 관측: “메인 스레드를 거치지 않는다” = M1 scrollRects · “다시 그리지 않는다” = M3·M5 Paint 귀속 — 정적 게이트는 회귀 방지 보조다.
- X를 지우면 실패: 관문(VP-02) · 버튼 예외(VP-09) · `position` 모드(VP-03) · 타임라인(VP-04) 제거 변이를 등록했다.
- 운영 gate가 `app/AGENTS.md`와 일치한다(§7-A).
- 사람 실기는 AC14 하나이고 수치는 Electron에서 잰다.
- `ACTIVE 결정 ↔ AC` 대조를 §3 갱신 메모에 적었다.

## 20. ΔV1 — Nav·라우팅 페이지 스크롤 상자의 재래스터와 목록 행 마운트 (사용자 지적)

**판정: V1의 계약 누락을 바로잡는 사용자 요구 보완이다.** V1은 원인 두 가지를 빠뜨렸다. 하나는 투명 배경 스크롤 상자가 매 프레임 내용을 다시 래스터하는 것이고, 하나는 50개 기준 가상 목록이 스크롤 중 행을 마운트하는 것이다. ΔV1은 원인 ⑥·⑦을 더하고, 표면 판정을 실제 셸 컨테이너와 9개 라우트 안에서 하도록 고친다. 기준 V는 0335 V1(`11a49a9c`)이고 구현 전이라 새 구현 의무가 생긴다.

### 20-A. 요구 원문 ↔ 실측

| 사용자 원문 (2026-11-29) | 이 절의 처리 |
|---|---|
| “Nav 하단에 Main thread 처리가 돼있다. 컴포지터 헨더링 처리로 변경해야 한다. 반영됐는가? 또한 다름 라우팅 페이지에도 똑같이 적용됐는가?” | D-013 · AC1′ · AC16 · AC18 |
| “컴포지터로 렌더링 할 수 없나?” (목록 정책 질의에 대한 답) | D-014 · AC8′ · AC17 |
| “그렇다면 최근대화에 최대 50개만 (예시) 구성하도록 한다면 컴포지터로 해결할 수 있는지?” | 아래 `nav-recent50` 실측 |
| “50개 + 더보기 -> 목록 끝에 더 붙이는 게 아닌 라우팅 페이지로 넘어가서 중앙 컨텐츠 영역에 모든 목록을 보여주는 형태로 전개할 것이다” | D-016 · D-017 · AC19 · AC20 |

Electron 39.8.10 · DPR 1 실측이다(`evidence/dv1/`).

| 관측 | 값 | 근거 파일 |
|---|---|---|
| Nav 스크롤 상자 `app-frame-sidebar-scroll`(`Sidebar.tsx:156`) | `RepaintsOnScroll` — 가상·정적 목록 모두 | `nav-surfaces.out.jsonl` |
| Nav 원인 분리 | 카드 반경 제거·카드 `overflow` 해제·스크롤 상자 불투명 배경 → 영역 0. 그림자·전환·카드 배경 제거 → 남음 | `nav-bisect.out.jsonl` |
| Nav 비용 | 휠 24회 RasterTask 314~315 → 불투명 배경 6. 메인 스레드 Paint는 둘 다 4 | 같은 파일 |
| 반경 없는 일반 상자의 투명 배경 | 영역 0이지만 RasterTask 100 → 불투명 3 | `scroller-background.out.jsonl` `plainAncestor`·`roundedClipAncestorOpaque` |
| 둥근 잘림 조상 · `clip-path` · 자기 반경 · 반투명 배경 | 모두 `RepaintsOnScroll` · RasterTask 92~100. 불투명 배경이면 영역 0 · RasterTask 3 | 같은 파일 |
| 라우팅 페이지 목록(`ProjectsScreen` 300 · `ArtifactsView` 2,000) | 휠 24회 Layout 57·40 · Paint 134·169 · 행 마운트 표지 29·20 | `nav-surfaces.out.jsonl` |
| Nav 300행 7,200px 스크롤 | 가상: Layout 93 · 스타일 93 · 스크립트 690 · Paint 97 / 전부 그림: 0 · 0 · 170 · 24 | `nav-long-scroll.out.jsonl` |
| 전부 그린 목록을 끝까지 | 3,000px Paint 0 · 9,000px 16 · 30,000px 86 · Layout 0 | `full-render-length.out.jsonl` |
| Nav 최근 50(내용 1,472px) · 포인터 정지 | 투명: `RepaintsOnScroll` · RasterTask 258·261 / 불투명: 영역 0 · RasterTask 3·3 · Paint 2 · Layout 0 | `nav-recent50.out.jsonl` |
| Nav 최근 50 · 포인터가 행 위 · 불투명 | hover 멈춤 없음: Paint 101·105 · Layout 20·21 / 멈춤: Paint 12·26 · Layout 2·1 · RasterTask 8·13 | 같은 파일 |

- **V1 정정**: §4 1·2행(“스크롤 상자는 이미 합성된다”·“불투명 배경 불필요”)과 §8-A의 대조군 근거는 틀렸다. V1 실험은 Paint·Layout·영역만 세고 RasterTask를 세지 않았다. 이 두 행은 이 절이 대체한다.
- **합성기의 한계**: 합성기는 이미 그린 내용만 옮긴다. 아직 그린 적 없는 행은 메인 스레드가 한 번은 그려야 한다. 그래서 목록을 합성기로만 스크롤하려면 행을 미리 다 그려 두어야 한다(D-014). 그렇게 해도 3,000px보다 긴 내용은 Chromium이 미리 그려 둔 범위를 넘을 때 그리기 기록만 다시 한다(Layout·스크립트 없음).

### 20-B. 결정

| ID | 결정 | 이유/조건 | 출처 | 상태 | 대체 관계 |
|---|---|---|---|---|---|
| D-013 | 모든 스크롤 상자(76자리)는 자기가 보이는 표면과 같은 불투명 배경 토큰을 두 테마 모두에서 가진다. 대상은 Nav, 9개 라우트, 우측 패널 타일, 상세 패널, 산출물 뷰어, 모달, 메뉴, transcript, 도구 본문이다. 모양은 바뀌지 않는다(적용 전후 화면 캡처 동일). 배경을 둘 수 없는 상자는 예외 목록에 사유와 함께 둔다 — 현재 1곳(컴포저 textarea, 장식층이 아래에 있다) | “Nav 하단에 Main thread 처리 … 컴포지터 렌더링 처리로 변경” · “다른 라우팅 페이지에도 똑같이” · 투명 배경은 매 프레임 재래스터(20-A) | 사용자 지적 | ACTIVE | D-003 보완 |
| D-014 | 50개 기준 가상화 목록(Nav 고정·고정 프로젝트 · 프로젝트 · 예약 작업 · 아티팩트 · 스킬 카탈로그)과 신규 ‘모든 대화’ 페이지 목록은 행을 미리 다 그린다. Nav 최근 대화는 D-016을 따른다. 첫 화면은 보이는 행으로 그리고, 나머지는 유휴 시간에 덩어리로 붙인다. 다 붙은 뒤 스크롤은 행 마운트·Layout·스크립트가 0이다. 상한은 2,000행과 측정 한계(점진 렌더 덩어리·테마 전환이 50ms 장기 작업 없이 끝나는 최대 행 수) 중 작은 값이고, 구현이 재서 상수로 고정한다. 상한을 넘는 목록은 현행 가상화다 | “컴포지터로 렌더링 할 수 없나?” — 합성기는 그린 적 있는 내용만 옮긴다(20-A) | 사용자 질의 + 설계 | ACTIVE(상한 이하 “유휴 시간에 나머지 전부” SUPERSEDED → D-031, §25-F) | 0328 “50개 초과 가상화” 일부 대체(§20-H) |
| D-016 | Nav 최근 대화는 정렬 앞 50개만 보이고 가상화하지 않는다. 최근 대화가 1개 이상이면 개수와 무관하게 목록 끝에 ‘더 보기’ 1개를 항상 둔다(사용자 결정 갱신 — “\"더 보기\" 항상 표시하도록 바꿔라”: 50개 이하일 때 입구가 없었다). 누르면 Nav 목록에 더 붙이지 않고 라우팅 페이지 ‘모든 대화’로 이동해 중앙 콘텐츠 영역에 전체 목록을 보인다. 상수 50은 SSOT 1곳이다 | “50개 + 더보기 -> 목록 끝에 더 붙이는 게 아닌 라우팅 페이지로 넘어가서 중앙 컨텐츠 영역에 모든 목록을 보여주는 형태로 전개할 것이다” · 50개면 Nav가 합성기 전용(20-A `nav-recent50`) | 사용자 결정 | ACTIVE | D-014의 Nav 최근 분기 대체 |
| D-017 | (일부 SUPERSEDED → D-018·D-019, §21) ‘모든 대화’ 페이지는 경로 `/sessions`, 제목 ‘모든 대화’다. 항목은 Nav 최근 대화 칸(`navSections`의 `recent`)과 같은 집합·순서이고, 행 동작(열기·이름 변경·삭제·고정)이 Nav와 같다. 행은 `SessionRow variant="catalog"`를 쓴다(선례 `ProjectSessionsPanel.tsx:72`). 목록은 D-013·D-014를 따른다 | D-016의 “모든 목록”을 같은 칸의 50개 너머로 해석 — 다른 칸(고정·고정 프로젝트)은 Nav에 그대로 있다 | 설계 — 사용자 확인 대상 | ACTIVE | — |
| D-015 | transcript·코드·Markdown·Git diff·설치 로그의 가상 목록은 행 마운트를 유지한다(V1 AC8 (a) 그대로) | 내용 상한이 없다(20만 메시지 · 5,000줄). 0327 화면 계약이 마운트 행을 150 미만으로 묶는다(`check-visible-views.mjs:50`) | 설계 — 사용자 확인 대상 | ACTIVE | — |

`ACTIVE 결정 ↔ AC` 대조(ΔV1): 충돌 0. D-013↔AC1′·AC16 · D-014↔AC8′(a)·AC17 · D-015↔AC8′(b) · D-016↔AC19 · D-017↔AC20 · D-004↔AC18.

### 20-C. AC 변경

| AC | 동작 기준 | 검증 수단 | 프로덕션 도달 경로 |
|---|---|---|---|
| AC1′ (CHANGED — AC1 대체) | AC1을 실제 셸 컨테이너 안에서 성립시킨다. 컨테이너는 Nav 카드, 우측 패널 타일(Claude·OpenCode `tile` 클래스), 상세 패널, 산출물 뷰어 타일, 모달, 메뉴 팝오버다. 9개 라우트 전부와 그 위의 패널·모달에서 `WheelEventHandler`·`TouchEventHandler`·`RepaintsOnScroll`이 0이다 | 판정 도구 M1 · 표면 S1~S26(EP-12′) | 실제 휠 → 셸 컨테이너 안의 production 표면 |
| AC8′ (CHANGED — AC8 대체) | 정지 포인터 휠 8·24회 동안 — **(a)** D-014 목록과 가상화가 없는 표면: 행 마운트 0 · Layout 0 · 요소 스타일 재계산 0 · 앱 스크립트 실행 0. Paint는 스크롤 거리 300px당 1건 이하(내용 높이 ≤3,000px면 0)이고, hover 멈춤 시작·복원 프레임은 따로 ≤3. **(b)** D-015 목록: V1 AC8 그대로 | 판정 도구 M3′ | 실제 휠 → production 표면 |
| AC16 (NEW) | 마운트된 모든 스크롤 상자(계산된 overflow가 auto·scroll이고 넘치는 상자)의 계산된 배경 alpha가 1이다. 두 테마 모두이고 예외 목록 밖은 0이다. 휠 8회 동안 RasterTask ≤10이다(예외·D-015 표면 제외 — 대조군 불투명 3 · 투명 100). 적용 전후 화면 캡처가 표면·테마마다 같다(화소 차 ≤8 · 99.9%). 정적 게이트 R7이 소스에서 같은 규칙을 막는다 | 판정 도구 M6·M7·`look` 캡처 · `check-compositor-rules.mjs` R7 | production 표면 렌더 |
| AC17 (NEW) | D-014 목록 6곳(EP-16)에서 300행·상한 행·상한+1행으로 다음이 성립한다. ① 첫 프레임에 보이는 행이 있다 ② 유휴 시간에 전 행이 붙고 덩어리마다 장기 작업(>50ms) 0 ③ 다 붙은 뒤 AC8′(a) ④ 점진 중 선택·초점·메뉴·이름 변경·고정이 유지되고 선택 취소 0 ⑤ 저장된 스크롤 위치·행 앵커(`useRowScrollAnchor`) 복원 오차 ≤1px ⑥ 상한+1행은 현행 가상화 ⑦ 상한 행에서 테마 전환 장기 작업 0 | 신규 순수 테스트(점진 렌더 상태 기계) · 판정 도구 S4′·S16·S18·S19·S20 · 기존 목록 테스트 | 목록 데이터 → 5분기 → 점진 렌더러 |
| AC18 (NEW) | 표면 행렬이 9개 라우트와 셸 컨테이너를 모두 덮는다. 스크롤 상자 76자리가 EP-15 대응표의 표면에서 모두 마운트되고 넘치는 상태로 측정된다. 표면이 행을 내지 않거나, 표면별 스크롤 상자 수가 기대 하한보다 적으면 exit 1이다 | 판정 도구 표면 목록 · 대응표 자리별 마운트 표지 | 각 라우트 진입 → 표면 |

| AC19 (NEW) | Nav 최근 대화가 0·50·51·300개일 때 렌더 행은 0·50·50·50이고 ‘더 보기’는 51개 이상에서만 1개다. 버튼을 클릭하거나 Enter·Space를 누르면 `/sessions`로 이동한다. Nav 최근 목록은 가상화하지 않는다. 300개 입력의 S4′에서 AC1′·AC8′(a)·AC16이 성립한다 | `SessionList` 렌더 테스트 4입력 · 라우터 이동 테스트 · 판정 도구 S4′ | 세션 목록 → `navSections` `recent` → `SessionListView` → 버튼 → 라우터 |
| AC20 (NEW) | `/sessions`가 중앙 콘텐츠 영역(`RouteSurface`)에 `recent` 칸 전체를 Nav와 같은 순서로 보인다. 행 동작은 Nav와 같고 0개면 빈 상태 문구(`sessions.empty`)가 보인다. 제목·버튼 문구는 ko·en 리소스에 있다. 목록은 S27에서 AC1′·AC8′(a)·AC16·AC17이 성립한다 | 페이지 렌더 테스트(순서·빈 상태·행 동작 배선) · i18n 리소스 테스트 · 판정 도구 S27 | 라우터 `/sessions` → 페이지 → `features/sessions` 목록 → `SessionRow` |

AC 분모는 15 → 20이다(AC1·AC8 대체 + 신규 5).

### 20-D. V 변경 (ΔV1)

- 기준 V: 0335 V1 @ `11a49a9c`(`git cat-file -t` = commit, 브랜치 `ccr-6a3609ac-ci2zkc`, `main` 미병합). 변경 수준: R — 이후 verify 2회 동안 아래 NEW·CHANGED 노드 범위에서 확장 창이 열린다.
- `SUPERSEDED` 분해: 없음 — VP-01·VP-08·VP-30은 같은 ID로 CHANGED이고 V1의 oracle·등록 변이를 그대로 품는다.

| Node | 레벨 | 계약 | provenance | 기준선 출처 |
|---|---|---|---|---|
| R-01 · AT-01 | R · AT | AC1′ | CHANGED | V1 §7 |
| R-08 · AT-08 | R · AT | AC8′ | CHANGED | V1 §7 |
| R-16~R-18 · AT-16~AT-18 | R · AT | AC16~AC18 | NEW | — |
| AR-05 · IT-05 | AR · IT | 점진 렌더러 ↔ 5분기 소비자 ↔ 행 앵커·선택 가드 | NEW | — |
| MD-09 · UT-09 | MD · UT | 판정부 + M3′·M6·M7·표면 하한 | CHANGED | V1 §10 EP-12 |
| MD-11 · UT-11 | MD · UT | 불투명 배경 규칙 — R7 토큰 해석(두 테마 alpha) | NEW | — |
| MD-12 · UT-12 | MD · UT | 점진 렌더 상태 기계(첫 범위·덩어리·완료·상한·스크롤 위치 우선) | NEW | — |
| R-19 · AT-19 · R-20 · AT-20 | R · AT | AC19 · AC20 | NEW | — |
| AR-06 · IT-06 | AR · IT | `/sessions` 라우트 ↔ 페이지(조립) ↔ `features/sessions` 목록 ↔ 셸이 내려주는 행 동작 | NEW | — |
| MD-13 · UT-13 | MD · UT | Nav 최근 50 규칙(자르기·버튼 노출) | NEW | — |

| Pair | left ↔ right | requiredness | production path | 직접 evidence oracle | 선택적 적대 증거 | §10 |
|---|---|---|---|---|---|---|
| VP-01′ | R-01 ↔ AT-01 | REQUIRED (CHANGED) | 휠 → 셸 컨테이너 안 표면 → 합성기 | M1 S1~S26 | V1 변이 + `Sidebar.tsx:156` 배경 제거 변이 → S4′ M1 red | EP-1 · EP-2 · EP-15 |
| VP-08′ | R-08 ↔ AT-08 | REQUIRED (CHANGED) | 휠 → 표면 → 프레임 | M3′ | V1 변이 + D-014 분기 하나를 가상화로 되돌린 변이 → 그 표면 M3′ red | EP-12′ · EP-16 |
| VP-30′ | MD-09 ↔ UT-09 | REQUIRED (CHANGED) | 판정부 | `check-scroll-surfaces.test.mjs` | V1 변이 + 투명 배경 1개 · RasterTask 11 · 표면 하한 미달 각각 red | EP-12′ |
| VP-32 | R-16 ↔ AT-16 | REQUIRED | 표면 렌더 → 계산 배경·래스터·캡처 | M6·M7·`look` | required — 자리 하나의 배경 클래스 제거 → M6·R7 red | EP-15 (76) |
| VP-33 | R-17 ↔ AT-17 | REQUIRED | 목록 → 점진 렌더러 | 순수 테스트 + 판정 도구 | required — 유휴 덩어리 붙이기 제거(첫 범위만) → ③ red · 선택 가드 호출 추가 → ④ red | EP-16 (6) |
| VP-34 | R-18 ↔ AT-18 | REQUIRED | 라우트 → 표면 | 표면 목록 · 자리별 마운트 표지 | required — 표면 하나 제거 → exit 1 | EP-12′ · EP-15 |
| VP-35 | AR-05 ↔ IT-05 | REQUIRED | 5분기 → 렌더러 → 앵커·선택 | 소비자별 통합 테스트 | not selected | EP-16 |
| VP-36 | MD-11 ↔ UT-11 | REQUIRED | R7 | `check-compositor-rules.test.mjs` R7 · 토큰 alpha 두 테마 | required — 반투명 토큰(`bg-fill-*`) 입력이 green이면 실패 | EP-11′ |
| VP-37 | MD-12 ↔ UT-12 | REQUIRED | 상태 기계 | 순수 테스트(분기 입력 §20-E EP-16) | not selected | EP-16 |
| VP-38 | R-19 ↔ AT-19 | REQUIRED | 목록 → `SessionListView` → 버튼 → 라우터 | 렌더 4입력 · 이동 · S4′ | required — 자르기 제거(전 행) → 300입력 렌더 행 300 red · 버튼 조건을 `≥ 50`으로 바꾼 변이 → 50입력 red | EP-17 |
| VP-39 | R-20 ↔ AT-20 | REQUIRED | 라우터 → 페이지 → 목록 | 페이지 렌더 · S27 | required — 다른 칸(`pinned`) 입력으로 바꾼 변이 → 순서·집합 단언 red | EP-17 · EP-16 ⑦ |
| VP-40 | AR-06 ↔ IT-06 | REQUIRED | 셸 배선 → 페이지 | 셸 통합 테스트(행 클릭 → 세션 열기 · 삭제 · 고정 콜백) | not selected | EP-17 |
| VP-41 | MD-13 ↔ UT-13 | REQUIRED | 자르기 함수 | 순수 테스트 0·50·51·300 | not selected | EP-17 |
| VP-15′ | R-15 ↔ AT-15 | REGRESSION | V1 그대로 + `measure-stage-d.mjs --catalogs`·`--interactions` | 스크립트 판정 | not selected | EP-13′ |

### 20-E. §10 변경

#### EP-11′ — 정적 게이트에 R7 추가 (MD-11 / VP-36)

| 규칙 | 판정 노드 | 통과 | red |
|---|---|---|---|
| R7 스크롤 상자 배경 | `overflow(-x\|-y)?-(auto\|scroll)` 유틸(변형 접두사 포함 — `[&_pre]:overflow-auto`면 같은 접두사의 `bg-*`)을 가진 클래스 문자열·템플릿 | 같은 요소(같은 접두사)에 `bg-<토큰>`이 있고 그 토큰이 `tokens.css`의 두 테마 스코프에서 alpha 1 | 배경 없음 · 반투명·모르는 토큰 · 동적 식이라 판정 불가 · `ALLOWED`(`{file, rule:'R7', count, reason}`) 개수 불일치 |

- 기준 트리 기대 red: EP-15 표에서 “현재 배경 없음”인 자리 전부. 그 밖의 red는 오탐이다.

#### EP-12′ — 표면 목록 (CHANGED) · M3′·M6·M7 (MD-09 / VP-30′·VP-34)

V1 표면 S1~S14는 그대로 두되 아래가 바뀐다. S4·S8·S10은 실제 셸 컨테이너 안에서 측정한다. S15~S26을 더한다.

| S | 표면(셸 컨테이너 포함) | 데이터 |
|---|---|---|
| S4′ | 실제 `Sidebar` 카드(`TweakProvider`·라우터) — 최근 300 입력(보이는 50 + 더 보기) · 고정 · 고정 프로젝트 · 하단 메뉴 | D-016 · D-014 |
| S8′ · S10′ | Git · 계획을 `RightPanelTile` + 하네스 `tile` 클래스 안에서 | V1 데이터 |
| S15 | `/new` `NewChatLandingPage` + 프로젝트 선택기 메뉴 | 프로젝트 300 |
| S16 | `/projects` `ProjectsScreen` + `CreateProjectModal` | 300 · 상한+1 |
| S17 | `/projects/:id` `ProjectLandingPage` + 지침 카드·`EditInstructionsModal` | 소속 대화 300 |
| S18 | `/scheduled` `SchedulesScreen` + `DetailSidePane`(`ScheduleDetail`·`RunHistory`·`TriggerFields` 메뉴) | 300 · 출력 1,024줄 |
| S19 | `/artifacts` `ArtifactsView` + `ArtifactViewer` 타일 | 300 · 상한+1 |
| S20 | `/plugins` `ExtensionsCatalogView`·`SkillCatalogList` + `ExtensionDetailPane`(`SkillDetail`·`McpDetail`) + `ExtensionsCatalogModal`·스킬 작성·업로드 모달 | 300 |
| S21 | `/agent` `AgentEnvironmentView` + `EngineFormModal`·`ProviderForm` | 엔진·모델 다수 |
| S22 | `/captures` `CapturesPage` | 넘치는 높이 |
| S23 | 우측 패널 타일 — Claude 작업·하위 에이전트·백그라운드(`CanonicalBackgroundContent`·`LegacySubAgentTile`·`TaskTileSections`·`SubAgentTaskDetail`·`TaskProgressList`) · OpenCode `tiles.tsx` 4자리 | 긴 목록·출력 |
| S24 | 메뉴·팝오버 — `ModelMenu`·`BranchMenu`·`MentionAutocomplete`·`SkillAutocomplete`·`ProjectMenuPanel`·`CascadeMenu`(첨부) | 항목 100 |
| S25 | transcript 안 본문 — `ToolCard` 본문(`DiffBody`·`FileBody`·`KeyValueBody`·`AskBody`·`AgentTaskBody`·`WorkToolBody`) · OpenCode `ToolBody` · `CodeBlock` · Markdown 표 · `ApprovalCard` · OpenCode 입력 도크(`Controls`·`PermissionDock`·`QuestionDock`·`TodoDock`) | 긴 본문 |
| S26 | 전역 오버레이 — `SearchModal` 결과 · `UpdateDialog` · `InstallerDialog`의 `InstallLog` · `DebugPanel`(`FloatingPanel`) | 결과 30 · 로그 2,000 |
| S27 | `/sessions` ‘모든 대화’ 페이지(신규) | 300 · 상한 · 상한+1 |

| M | 측정 | 판정 |
|---|---|---|
| M3′ (CHANGED) | 트레이스에 `disabled-by-default-devtools.timeline.frame`을 더해 프레임 구간을 얻는다. 프레임마다 Layout · 요소 수가 1 이상인 `UpdateLayoutTree` · 앱 스크립트 `FunctionCall` · Paint를 센다 | AC8′ (a)/(b) |
| M6 (NEW) | 표면의 모든 요소 중 계산된 `overflow-x/y`가 auto·scroll이고 넘치는 상자의 계산된 배경 alpha와 상자 수 | alpha 1(예외 목록 제외) · 상자 수 ≥ 표면 하한 |
| M7 (NEW) | 휠 8회 동안 `RasterTask` 수 | ≤10(예외·D-015 표면 제외) |

#### EP-15 — 스크롤 상자 배경 76자리 (MD-11 · R-16 / VP-32·VP-34)

검색 `rg -n 'overflow(-[xy])?-(auto|scroll)' app/src/renderer -g '!*.test.*' -g '!*.testfixture.*'` → 76 · 목록 76 · 제외 0(`site_census.mjs` 미분류 0 — 설계 턴). 규칙은 모든 자리에 같다. 그 요소가 보이는 표면의 불투명 토큰을 `bg-*`로 갖고, 적용 전후 캡처가 같아야 한다. 같은 줄에 `bg-`가 있는 16자리도 토큰 alpha를 R7이 다시 본다.

| 표면 | 자리(기준 트리 `17377100`, `app/src/renderer/src/` 생략) | 수 |
|---|---|---:|
| S4′ Nav | `app/Sidebar.tsx:156` | 1 |
| S1~S3 transcript | `harnesses/claude/transcript/Timeline.tsx:125` · `harnesses/opencode/transcript/Timeline.tsx`(1) | 2 |
| S6·S7 산출물 본문 | `chat/components/code/VirtualCodeView.tsx:241` · `chat/components/markdown/VirtualMarkdownView.tsx:31` | 2 |
| S8′ Git | `rightpanel/ChangedNavigationSidebar.tsx`(2) · `DiffReview.tsx:132` · `FileDiffSection.tsx`(2) · `GitContextBar.tsx`(1) | 6 |
| S9 컴포저 | `common/composer/ComposerInputController.tsx:456` · `ComposerInputSurface.tsx`(1 — **예외**: textarea) | 2 |
| S10′ 계획 | `rightpanel/PlanTileContent.tsx:42` · `PlanCommentPopover.tsx`(1) | 2 |
| S11 설정 | `settings/components/SettingsModal.tsx:95` · `shared/ui/AutoGrowTextarea.tsx`(1) · `shared/ui/Modal.tsx`(1) | 3 |
| S16·S17 프로젝트 | `projects/components/ProjectsScreen.tsx:78` · `ProjectInstructionsCard.tsx:25` · `pages/ProjectLandingPage.tsx:102` | 3 |
| S18 예약 작업 | `schedules/components/SchedulesScreen.tsx:141` · `ScheduleDetail.tsx`(1) · `RunHistory.tsx`(1) · `TriggerFields.tsx:50` · `shared/ui/DetailSidePane.tsx:79` | 5 |
| S19 아티팩트 | `artifacts/components/ArtifactsView.tsx:104` · `rightpanel/ArtifactViewer.tsx:143` | 2 |
| S20 플러그인 | `skills/components/customize/ExtensionsCatalogView.tsx:125` · `SkillDetail.tsx`(1) · `McpDetail.tsx`(1) | 3 |
| S21 엔진 | `engine/common/components/AgentEnvironmentView.tsx:67` · `EngineFormModal.tsx:168` · `engine/harnesses/opencode/ProviderForm.tsx:232` | 3 |
| S23 우측 패널 | `claude/rightpanel/CanonicalBackgroundContent.tsx`(2) · `LegacySubAgentTile.tsx:207` · `rightpanel/SubAgentTaskDetail.tsx:56` · `TaskProgressList.tsx:183` · `TaskTileSections.tsx:51` · `opencode/rightpanel/tiles.tsx`(4) | 10 |
| S24 메뉴 | `chat/components/composer/ModelMenu.tsx:42` · `chat/components/ProjectMenuPanel.tsx:87` · `common/composer/BranchMenu.tsx:32` · `MentionAutocomplete.tsx:40` · `SkillAutocomplete.tsx:36` · `shared/ui/CascadeMenu.tsx`(1) | 6 |
| S25 본문 | `chat/components/ApprovalCard.tsx`(2) · `claude/transcript/WorkToolBody.tsx`(1) · `tool-bodies/AgentTaskBody.tsx`(1) · `AskBody.tsx:16` · `DiffBody.tsx`(3) · `FileBody.tsx:41` · `KeyValueBody.tsx`(2) · `common/transcript/DiffTable.tsx:263` · `opencode/transcript/ToolBody.tsx`(3) · `opencode/composer/Controls.tsx:117` · `PermissionDock.tsx:63` · `QuestionDock.tsx:218` · `TodoDock.tsx:147` · `shared/ui/markdown/CodeBlock.tsx`(2) · `markdownComponents.tsx:119` | 22 |
| S26 오버레이 | `sessions/components/SearchModal.tsx:212` · `update/components/UpdateDialog.tsx`(1) · `backend/harnesses/claude/components/InstallLog.tsx`(1) · `shared/ui/FloatingPanel.tsx:86` | 4 |
| **합계** | | **76** |

- 같은 파일 여러 자리는 검색 출력의 줄이 정본이다(구현자는 같은 명령으로 줄을 다시 얻는다).
- 분기 입력: 각 표면을 white·dark 두 테마로 잰다. 컴포저 textarea 예외는 M7에서 RasterTask를 기록만 한다.

#### EP-16 — 점진 렌더 5분기 (MD-12 · AR-05 · R-17 / VP-33·VP-35·VP-37)

검색 `rg -n 'CATALOG_VIRTUALIZE_AFTER' app/src/renderer -g '!*.test.*' -g '!*.testfixture.*'` → 11 · 목록 6 · 제외 5(import 줄 `ArtifactsView.tsx:19` · `ProjectsScreen.tsx:8` · `SidebarRows.tsx:2` · `SkillCatalogList.tsx:11` · `SchedulesScreen.tsx:15`).

| # | 자리 | 규칙 | 분기 입력 | 직접 oracle |
|---|---|---|---|---|
| ① | `sessions/components/SidebarRows.tsx:22`(소비 `PinnedSection.tsx:45` · `PinnedProjectsSection.tsx:49`·`:243` — `SessionList.tsx:74`는 EP-17로 옮긴다) | ≤상한이면 점진 렌더, 초과면 현행 창 | 50 · 51 · 300 · 상한 · 상한+1 | 순수 테스트 + S4′ |
| ② | `projects/components/ProjectsScreen.tsx:151` | 같음 | 같음 | S16 |
| ③ | `schedules/components/SchedulesScreen.tsx:213` | 같음 | 같음 | S18 |
| ④ | `artifacts/components/ArtifactsView.tsx:180` | 같음 | 같음 | S19 |
| ⑤ | `skills/components/customize/SkillCatalogList.tsx:95` | 같음 | 같음 | S20 |
| ⑥ | `shared/ui/virtual/limits.ts:6` | 점진 렌더 상한 상수를 옆에 둔다(SSOT 1곳) — 측정값으로 고정 | — | 순수 테스트(상한 경계) |
| ⑦ | 신규 ‘모든 대화’ 페이지 목록(EP-17 ④) | ①과 같은 규칙 | 같음 | S27 |

점진 렌더 상태 기계(MD-12) 분기 — 순수 테스트 입력이 이 칸을 1:1로 덮는다.

| 분기 | 입력 | 기대 |
|---|---|---|
| 첫 범위 | 저장 위치 없음 · 저장 위치 있음(행 앵커) | 보이는 행 + overscan을 첫 커밋에 둔다 · 앵커 행을 포함한 범위를 첫 커밋에 둔다 |
| 덩어리 | 유휴 deadline 충분 · 부족 | `timeRemaining()` 안에서 붙인다 · 다음 유휴로 미룬다 |
| 스크롤이 덜 그린 구간에 닿음 | 점진 중 아래로 휠 | 그 구간을 그 프레임에 붙인다(빈 화면 0 — §20-G B8) |
| 완료 | 전 행 붙음 | 범위 구독 해제 — 이후 스크롤에 렌더 0 |
| 선택 | 선택 중 덩어리 붙이기 | 선택 가드 통지 0 · 선택 유지 |
| 데이터 변경 | 행 추가·삭제·정렬 | 붙은 행은 유지하고 바뀐 키만 갱신 |
| 상한 | 상한 · 상한+1 | 점진 · 현행 가상화 |

#### EP-17 — Nav 최근 50 · 더 보기 · ‘모든 대화’ 페이지 (MD-13 · AR-06 · R-19·R-20 / VP-38~VP-41)

기존 자리 검색 `rg -n -H '<SidebarRows' app/src/renderer/src/features/sessions/components/SessionList.tsx` → 1(`:74`). 나머지는 신규 자리이고 구현 뒤 `rg -n 'RECENT_NAV_LIMIT' app/src/renderer -g '!*.test.*'`(정의 1 + 사용 ≥1) · `rg -n "'/sessions'" app/src/renderer -g '!*.test.*'`(라우트 1 + 이동 1)로 센다.

| # | 자리 | 규칙 | 분기 입력 | 직접 oracle |
|---|---|---|---|---|
| ① | `SessionList.tsx:74` `SidebarRows` | `recent.slice(0, RECENT_NAV_LIMIT)`를 그대로 그린다 — 가상화 없음 | 0 · 50 · 51 · 300 | 렌더 테스트 |
| ② | `SessionListView`의 목록 끝(신규) | `recent.length > RECENT_NAV_LIMIT`일 때만 ‘더 보기’ 버튼 1개(native `button`, 키보드 활성화) | 50 · 51 | 렌더 · 클릭 · Enter·Space |
| ③ | `app/router.tsx:33-45`(신규 `Route`) | `/sessions` → 페이지. 셸이 행 동작을 props로 내려준다(4-layer — `SessionList`와 같은 배선) | 직접 진입 · 버튼 이동 · 뒤로 | 라우터 테스트 |
| ④ | `pages/SessionsPage.tsx`(신규 · 조립) + `features/sessions` 목록 컴포넌트(신규) | `recent` 전체 · 같은 순서 · `SessionRow variant="catalog"` · 빈 상태 · D-014 목록(EP-16 ⑦) · D-013 배경 | 0 · 300 · 상한+1 | 렌더 · S27 |
| ⑤ | `shared/i18n/resources/ko.ts`·`en.ts` | 페이지 제목 ‘모든 대화’ · 버튼 ‘더 보기’ 키 2개 × 2언어 | — | 리소스 테스트 |
| ⑥ | `RECENT_NAV_LIMIT`(신규 상수 · `features/sessions/lib`) | 값 50 · SSOT 1곳 | — | 순수 테스트 |

#### EP-13′ — 기대값을 바꿀 수 있는 기존 oracle (추가 행)

| 위치 | 바뀌는 기대 | 근거 |
|---|---|---|
| `scripts/stage-d/catalogs.tsx`·`measure-stage-d.mjs --catalogs` | `mountedRows`가 목록 전체 수로 늘 수 있다(판정 `> 0`은 그대로) | D-014 |
| 목록 컴포넌트 테스트 중 “마운트 행 수 < N”을 단언하는 케이스 | ≤상한 입력에서는 전 행 수로 바꾼다 — 상한+1 입력의 가상화 단언은 유지 | D-014 |
| 스크롤 상자 클래스 문자열 스냅샷·렌더 단언 | `bg-*` 추가로 클래스 문자열이 바뀐다 | D-013 |

### 20-F. Technical Design 변경

- **AS-IS**: 스크롤 상자 60자리가 배경 클래스 없이 부모 표면을 비쳐 보인다(76 중 같은 줄 `bg-` 16). Nav·우측 패널·상세 패널·모달은 `rounded-r6 overflow-hidden` 카드다. 50개를 넘는 목록은 `useVirtualRows` 창이 스크롤마다 범위를 바꾼다.
- **TO-BE**: 각 스크롤 상자가 자기 표면 토큰을 배경으로 갖는다 — 카드 모양·반경은 그대로다. 50개 초과 ≤상한 목록은 `shared/ui/virtual/`의 점진 렌더러가 전 행을 붙인 뒤 범위 구독을 끊는다. 행 위치는 일반 흐름이고, 덜 그린 아래쪽은 남은 행 수 × 추정 높이의 여백이 채운다.
- Nav 최근 대화는 받은 `recent`의 앞 50개를 그대로 그리고, 넘치면 ‘더 보기’ 버튼이 `/sessions`로 이동한다. ‘모든 대화’ 페이지는 `pages/`가 조립하고 목록은 `features/sessions`가, 행 동작 배선은 셸이 맡는다(`SessionList`와 같은 경계).
- 점진 렌더러는 기존 `useVirtualRows`·`VirtualCatalogList`·`SidebarWindow`와 같은 props를 받는다. 소비자 5분기는 분기 조건만 바꾼다. 선택 가드(`usePanelSelection`)는 행이 빠지는 경우에만 통지한다.
- 대안 검토: 카드의 `overflow-hidden` 해제도 영역을 없앴지만(20-A) 반경 밖으로 자식이 그려진다. 불투명 배경은 모양을 바꾸지 않는다 — 채택.

| 신규/변경 파일 | 책임 | 테스트 seam |
|---|---|---|
| 스크롤 상자 76자리 | `bg-<표면 토큰>` 추가 | M6·R7·캡처 |
| `shared/ui/virtual/progressiveRows.ts` (신규 · 순수) + React 훅/컴포넌트 | 점진 렌더 상태 기계 | 순수 |
| `SidebarRows.tsx` · `ProjectsScreen.tsx` · `SchedulesScreen.tsx` · `ArtifactsView.tsx` · `SkillCatalogList.tsx` · `limits.ts` | 5분기 + 상한 상수 | 소비자 테스트 |
| `features/sessions/components/SessionList.tsx` · 신규 `features/sessions/lib` 상수 · 신규 목록 컴포넌트 | Nav 50 · 더 보기 · 페이지 목록 | 렌더 · 순수 |
| `app/router.tsx` · 신규 `pages/SessionsPage.tsx` · `shared/i18n/resources/{ko,en}.ts` | 라우트 · 조립 · 문구 | 라우터 · 리소스 |
| `scripts/check-compositor-rules.mjs` | R7 · 토큰 alpha 해석 | `.test.mjs` |
| `scripts/check-scroll-surfaces.mjs` + `scroll-surfaces/` | S4′·S8′·S10′·S15~S26 · M3′·M6·M7 | 판정부 순수 |
| `docs/arch/frontend/design-system.md` | “스크롤 상자는 보이는 표면의 불투명 토큰을 배경으로 갖는다” 규칙 | 문서 가드 |

### 20-G. 선언 경계 (추가)

- **B8** D-014 목록의 점진 단계(마운트 직후 유휴 완료 전)에 덜 그린 구간까지 스크롤하면 그 프레임에 행을 붙인다 — 완료 뒤에만 AC8′(a)를 판정한다.
- **B9** D-015 목록(transcript·코드·Markdown·Git diff·설치 로그)의 행 마운트는 AC8′(b)로 허용한다.
- **B10** 컴포저 textarea는 배경이 투명해야 장식층이 보인다(D-013 예외 1). 스크롤 높이 상한이 224px(`max-h-56`)이고 M7은 기록만 한다.
- **B11** 3,000px보다 긴 내용의 Chromium 미리 그림 범위 갱신 Paint는 남는다 — Layout·스크립트 0이고 거리 300px당 1건 이하일 때 통과다(20-A `full-render-length`).
- **B12** DPR 2 이상 화면에서는 Chromium이 투명 상자도 합성한다 — 측정은 DPR 1(Windows 100% 배율) 기준이다.
- **B13** 정렬 51번째 이후의 대화를 ‘모든 대화’에서 열면, 갱신되어 앞 50에 들기 전까지 Nav에 그 행과 활성 표시가 없다(D-016 그대로).
- **B14** ‘모든 대화’ 페이지의 검색·필터·정렬 변경은 범위 밖이다 — 요청에 없다. 기존 검색 모달은 그대로다.
- **B15** Nav 스크롤 상자는 고정·고정 프로젝트·최근을 한 상자에 담는다(`Sidebar.tsx:156-165`). 고정 칸이 길어 합계가 3,000px를 넘으면 B11의 기록 갱신 Paint가 생긴다 — Layout·스크립트 0 판정은 그대로다.

### 20-H. 기존 결정·규칙 관계 (추가)

| 기존 결정/규칙 | 출처 | 본문에서 건드리는 문장 | 결과 |
|---|---|---|---|
| 목록 50개 초과 가상화 | `limits.ts:6` · 0328 VP-06(“100개 목록의 DOM 26행”) | D-014 | 변경 — ≤상한은 전 행, 초과는 유지 |
| 0327 화면 마운트 행 < 150 | `check-visible-views.mjs:50` | D-015 | 유지 |
| V1 §4 1·2행 · §8-A 대조군 근거 | 이 plan | 20-A | 정정 |
| Nav 최근 대화 파티션은 props로만 들어온다(0203 ΔV1 EP-9) | `SessionList.tsx:23-25` | D-016 · D-017 | 유지 — 자르기는 받은 `recent`에 대해서만 한다 |
| 50개 이하 목록은 가상화하지 않는다 | `SidebarRows.tsx:22` | D-016 | 유지 — Nav 최근은 항상 50 이하가 된다 |

### 20-I. 인계

- ΔV1은 구현 전 정정이다. 다음 주체는 Claude(구현 r1)이고 INDEX 상태는 `plan/READY`(V1 + ΔV1)다. ‘모든 대화’ 페이지(D-016·D-017)는 기능 추가라 구현 에이전트를 사용자가 정할 수 있다 — 지정이 없으면 Claude가 함께 구현한다.
- 운영 gate는 §7-A 그대로다. 정적 게이트에 R7이 더해진다.

## READY self-review (ΔV1)

- 사용자 원문 2건을 §20-A에 원문으로 두었다. D-013·D-014·D-015 ↔ AC 충돌 0(§20-B 대조 줄).
- NEW·CHANGED 노드 모두에 같은 레벨 REQUIRED pair가 있다(§20-D). 영향받은 상위 회귀는 VP-15′다.
- 분모: EP-15 76(`site_census.mjs` 미분류 0) · EP-16 7(6 + 신규 1) + 제외 5 · EP-17 6 · 표면 S1~S27.
- 실측: 원인 ⑥·⑦과 대안, Nav 최근 50을 Electron 39에서 쟀다(`evidence/dv1/*.out.jsonl` 6파일).
- 규칙 칸 ↔ 분기 입력: EP-16 상태 기계 표 7분기 · EP-15 두 테마.
- 열린 입력 집합: R7은 판정 불가·모르는 토큰을 red로 둔다(fail-closed).
- X를 지우면 실패: 배경 클래스 제거(VP-32) · 덩어리 붙이기 제거(VP-33) · 표면 제거(VP-34) · 50 자르기 제거(VP-38) · 다른 칸 입력(VP-39).
- 사용자 원문 4건(20-A)과 D-016 조건절 “목록 끝에 더 붙이는 게 아닌 라우팅 페이지로”를 원문으로 두었다. ‘모든 대화’의 집합 해석(D-017)은 사용자 확인 대상으로 표시했다.

---

> **[구현자 기입]** 이하는 구현 턴에서 채운다. 절차 정본은
> [`handoff-impl/SKILL.md`](../../../.agents/skills/handoff-impl/SKILL.md).
> 모든 impl 턴이 같은 이름의 필드를 다시 채운다. 해당 없는 필드는 `해당 없음`으로 남긴다.

## 21. ΔV2 — ‘모든 대화’ 페이지 틀과 데이터 (사용자 지적)

| 요구 원문 | 반영 |
|---|---|
| “모든대화 라우팅 페이지에서 전체/고정됨 탭이 없고 검색 아이콘 배치도 없다. 프로젝트 라우팅 페이지를 레퍼런스로 템플릿으로 사용할 것” | D-018 |
| “모든 대화가 존재하지 않고 있다. Db에 저장된 모든 대화를 가져와야 한다” | D-019 |
| “각 항목(카드) 우측 정렬에 날짜 표시할 것. 아티팩트 라우팅 페이지를 레퍼런스로” · “검색 동작은 제목 검색만 하는 게 아니라 본문 검색도 되어야 함. 앱 헤더에서 재공하고 있능 검색을 레퍼런스로” | D-018 |

원인(조사): `oo:session:list` 는 `listSessions(limit = 50)` 로 최신 50개만 준다. 페이지는 그 50개 중 Nav ‘최근’ 칸(고정·고정 프로젝트 소속 제외)만 보여 Nav 보다도 적었다.

| ID | 결정 | 근거 | 출처 | 상태 | 대체 |
|---|---|---|---|---|---|
| D-018 | ‘모든 대화’ 화면은 `ProjectsScreen` 틀을 그대로 쓴다 — 제목·개수, `CatalogTabs` 전체/고정됨, `CatalogSearch` 검색 아이콘(제목 부분 일치 또는 본문 일치 — 앱 헤더 검색과 같은 FTS 채널 `oo:search:messages`·150ms debounce·지각 응답 폐기, 본문 일치 행의 둘째 줄은 그 발췌를 같은 `<mark>` 강조로), 행 우측 날짜(`ArtifactCatalogRow` 선례 — `formatRelativeDay(updatedAt)`, 좁은 폭에서 숨김), 빈 상태(검색·고정·전체 별 문구), 로딩, `CATALOG_VIRTUALIZE_AFTER` 분기. 고정됨 탭에서 고정을 풀면 초점을 탭으로 돌린다. 행 카드는 `ProjectCatalogRow` 와 같다 — `divide-y divide-border` 목록, 제목 옆 고정 표시, 둘째 줄 작업 폴더, 가상 창 위치 전달(`SessionRow` catalog `catalogDetail`·`position`). 화면(`AllSessionsScreen`)은 props 만 받고 스토어 어댑터(`AllSessionsView`)가 따로 있다 | 사용자 지시 · 선례 `ProjectsScreen.tsx` | 사용자 결정 | ACTIVE | D-017 의 화면 부분 |
| D-019 | 전체 탭은 DB 의 숨기지 않은 대화 **전부**(고정·프로젝트 소속 포함), `updated_at` 내림차순. 새 데이터 호스트 채널 `oo:session:listAll`(LIMIT 없음)로 받고, 엔티티는 `sessionsStore.byId` 한 곳에 합치며 순서만 `allIds` membership 으로 둔다(선례 `loadProject`). `allIds` 는 `initSessions` GC 루트이고, 삭제 시 함께 빠지며, 최근 목록이 바뀌면 페이지가 다시 받는다. Nav 용 `oo:session:list`(50)는 그대로다 | 사용자 지시 · Nav 는 D-016 대로 50 이하 | 사용자 결정 | ACTIVE | D-017 의 ‘Nav 최근 칸과 같은 집합’ |

AC21: `/sessions` 에 전체/고정됨 탭과 검색 버튼이 있고, 전체 탭은 DB 의 숨기지 않은 대화 수와 같은 행 수를 보인다(51개 이상 포함). 잠금 — `navSections.render.test.ts` ‘0335 ΔV2’ · `sessionsStore.test.ts` ‘loadAll’ · `queries.test.ts` ‘listAllSessions’.

## 22. ΔV3 — 이전 대화는 휠 도중에도 바로 붙인다 (사용자 결정)

| 요구 원문 | 반영 |
|---|---|
| “사용자 경험에 비추어보면 휠이 도는 동안에도 로딩이 완료되면 위 대화로 바로 붙이고 다시 휠이 계속해서 동작해서 대화 내용이 계속해서 스클롤링 되는 게 사용자 경험에 맞는것 아닌지?” · “지금 1개 턴에서 논의한 제안만 반영하고 구현하라” | D-020 · R-02′ |

관측(사용자): 휠을 계속 돌리면 응답이 와도 스피너만 돈다 — D-009 보관(H3·H4)의 직접 결과다.

| ID | 결정 | 근거 | 출처 | 상태 | 대체 |
|---|---|---|---|---|---|
| D-020 | 이전 이력(`readPrevious`)·검색 보기 가장자리(`readSearchEdge`) 성공 응답은 휠 제스처 여부와 무관하게 도착 즉시 0331 P6(같은 페인트의 앞삽입·당김 제거·보정)으로 붙인다. 남은 휠·관성은 붙은 이전 대화 쪽으로 이어서 스크롤한다. 보관 관문(`historyWheelGate`)은 없앤다. 최상단 즉시 조회·실패 즉시 보고(H7)·세대 검사 폐기는 유지한다 | 사용자 결정 — 휠을 놓아야 뜨는 규칙은 사용자가 알 수 없다. 조사 턴의 +231.73px 는 붙인 뒤 관성 이동까지 센 값이라 이 UX 에서는 의도된 이동이다 | 사용자 결정 | ACTIVE | D-009 의 보관(H3·H4·H5·H9 보관 규칙) |

H 표 변경: H3′ = 성공 응답 도착 → 휠 중이어도 즉시 P6, 스피너 즉시 사라짐 · H4·H5 삭제 · H8 은 보관이 없어 “응답 도착 전 세션 전환 → 세대 검사로 폐기”(현행)로 좁힘 · H9 는 같은 즉시 규칙.

| 노드/pair | 상태 | 내용 |
|---|---|---|
| R-02′ (AT-02 / AC2′) | CHANGED | 휠·관성 도중 성공 응답이 오면 추가 휠 없이 다음 페인트에 이전 대화가 스피너 자리에 붙고, 붙이는 프레임의 읽던 글줄 L 이동량은 그 프레임의 스크롤 이동량과 같다(보정 외 점프 0). 이후 남은 관성은 붙은 대화 쪽으로 이어진다 |
| VP-02′ | CHANGED · REQUIRED | 휠 → `TranscriptViewport` → `readPrevious`/`readSearchEdge` → P6. oracle: `history-search.test.ts` ‘0335 D-020’(휠 입력 직후 응답 → 타이머 진행 없이 반영 · 실패 즉시) · Electron `check-transcript-history.mjs` 기존 `pull*`·`framesWheel`·`inertia`(REGRESSION). `pullMomentum` 판정식은 R-02′ 로 바꿔 r1.2 에서 만든다 |
| VP-16 · VP-18 · VP-22 · SD-01 보관 수명주기 | SUPERSEDED → VP-02′ | 보관·관문이 없어져 대상이 없다. VP-16 의 세대 폐기 증거는 기존 0331 세대 검사 테스트가 갖는다 |

§10 자리(검색 `rg -n "historyWheelGate|whenIdle" app/src/renderer/src` — 구현 뒤 0): `chatStore.ts` `readPrevious`·`readSearchEdge` · `useHistoryControls.ts` 휠 기록 · `TranscriptViewport.tsx` 주석 · `historyWheelGate.ts`(+test) 삭제.

선언 경계: 붙이는 프레임에 메인 스레드의 위치 쓰기가 컴포지터가 그 프레임에 이미 옮긴 몇 px 을 덮어 생길 수 있는 덜컥임은 이 턴에서 재지 않았다 — r1.2 `pullMomentum`(R-02′ 판정식)이 잰다.

## 23. ΔV4 — EP-5 ① 은 (a): 스크롤 중엔 가벼운 기준점, 멈추면 정밀 기준점 (사용자 결정)

| 요구 원문 | 반영 |
|---|---|
| “a안으로 진행하고 구현하라” (선택지 (a) — “스크롤 중에는 글자 찾기 없이 ‘화면 맨 위 조각 + 그 안 위치’만 기록하고, 글자 단위 정밀 기록은 멈출 때(`scrollend`)와 높이가 바뀌기 직전에만”) | D-021 · R-07′ |

| ID | 결정 | 근거 | 출처 | 상태 | 대체 |
|---|---|---|---|---|---|
| D-021 | transcript 스크롤 핸들러의 기준점 기록은 hit test(`caretPositionFromPoint`) 없이 화면 맨 위 조각의 시작 글자로 잡는다(가벼운 기준점). 글자 단위 정밀 기준점은 `scrollend` 와 기존 정밀 기록 자리(검색 진입·당김 시작·배치 측정 직전)에서 잡는다. 가상화·행 마운트는 바꾸지 않는다 | 사용자 결정. 정밀 기록의 비용은 hit test 탐침(최대 16회)과 그 결과 글자의 Range 측정이다 | 사용자 결정 | ACTIVE | §20·[구현자 기입] #1 의 PLAN_GAP 선택지 (a) 채택 |

| 노드/pair | 상태 | 내용 |
|---|---|---|
| R-07′ (AT-07 / AC7′) | CHANGED | 자유 스크롤 중 transcript 스크롤 핸들러가 `caretPositionFromPoint` 를 부르지 않는다(위치 읽기는 허용). `scrollend` 에서 정밀 기준점을 1회 잡는다. 스크롤 중 위쪽 배치 변화의 보정은 0326·0331 계약(글줄 ≤1px)을 그대로 지킨다 |
| VP-07′ · VP-25′ | CHANGED · REQUIRED | 휠 → 스크롤 핸들러 → 가벼운 기준점 / `scrollend` → 정밀 기준점. oracle: `TranscriptViewport.harness.test.ts` ‘0335 D-021’(스크롤 N회 → hit test 0 · `scrollend` 1회 → hit test ≥1) · REGRESSION `TranscriptViewport.prepend.test.ts` 전체 · `TranscriptViewport.harness.test.ts` AC22 · Electron `check-transcript-history.mjs` 이동량 비교(직전 커밋 대비 1px 미만) |

§10 자리(검색 `rg -n "captureRestingAnchor\(" app/src/renderer/src/features/chat/components/transcript/TranscriptViewport.tsx`): 스크롤 핸들러 1자리 → 가벼운 기준점 · 신규 `scrollend` 핸들러 1자리 → 정밀 · 나머지(검색 진입 · 당김 시작 · 배치 측정 직전) 정밀 유지.

선언 경계: 가벼운 기준점은 조각 시작 글자라, 스크롤 도중 **기준 조각 자신**의 높이가 바뀌면(그 조각 안 줄바꿈 변화) 그 안의 글줄은 조각 시작 기준으로 보정된다. 이 형태는 이번 턴에 재지 않았다.

## 24. ΔV5 — 휠 중 hover 를 켜 둔다 (사용자 결정)

| 요구 원문 | 반영 |
|---|---|
| “휠 중 마우스 호버 기능을 끄는 것으로 했는데 켜두는 것으로 복원하라” | D-022 |

| ID | 결정 | 근거 | 출처 | 상태 | 대체 |
|---|---|---|---|---|---|
| D-022 | 스크롤·휠 중에도 hover 를 멈추지 않는다 — 스크롤 이전 동작으로 복원한다. `scrollHoverPause`(셸 설치·`[data-scroll-active]` CSS)를 없앤다 | 사용자 결정 | 사용자 결정 | ACTIVE | D-007 |

| 노드/pair | 상태 | 내용 |
|---|---|---|
| R-08′ (AT-08 / AC8′) | CHANGED | 정지 포인터 휠 중 Paint·Layout 의 허용 귀속에 “(b) hover 멈춤 시작·복원 프레임” 대신 “(b) 포인터 아래 요소가 바뀌어 hover 가 갱신된 프레임”을 둔다(조사 실측: 정지 포인터 휠 8회 Paint 16 — 멈춤 시 6) |
| R-09 · SD-02 · AR-02 · MD-02 / VP-09 · VP-17 · VP-19 · VP-23 · EP-8 | SUPERSEDED → 없음 | 기능 제거로 대상이 없다. 근거: D-022 |

§10 자리(검색 `rg -n "scrollHoverPause|data-scroll-active" app/src` — 구현 뒤 0): `AppLayout.tsx` 설치 1 · `app.css` 규칙 1 · `shared/ui/scroll/scrollHoverPause.ts`(+test) 삭제.

## 25. ΔV6 — r1.2 표면 판정 도구는 “컴포지터만으로 안 되는 영역”을 걸러 낸다 (사용자 결정)

| 요구 원문 | 반영 |
|---|---|
| “R1.2 구현하아. 단 컴포지터 만으로 안되는 영역이 있을텐데 그런것들을 필터링 할 수 있어야 함” | D-023 · R-12 · EP-12′ |

| ID | 결정 | 근거 | 출처 | 상태 | 대체 |
|---|---|---|---|---|---|
| D-023 | 표면 판정 도구의 모든 발견은 세 칸 중 하나로 나뉜다 — `compositor`(문제 없음) · `expected-main`(본질적으로 메인 스레드가 필요해 등록부에 사유와 함께 올린 것) · `violation`. 등록부에 없는 메인 스레드 발견은 `violation`(fail-closed), 등록부 항목이 이번 실행에서 한 번도 맞지 않으면 낡은 등록으로 `violation` 이다 | 사용자 결정 — 걸러 내되 새 원인이 조용히 숨지 않게 한다 | 사용자 결정 | ACTIVE | EP-12 의 “하나라도 0 아니면 red” 판정 |

**발견 종류(K)** — 판정 도구가 다루는 유한 집합이다. 이 밖의 측정값은 기록만 한다.

| K | 측정 | `compositor` 조건 | 자동 귀속(`expected-main`, 등록 불필요) |
|---|---|---|---|
| K1 | 스크롤 상자별 CDP `LayerTree` `scrollRects`(`RepaintsOnScroll`·`WheelEventHandler`·`TouchEventHandler`) | 0 | — |
| K2 | 전 레이어 `compositingReasons` 중 강제 사유(`WillChange*`·`3D*`·`Backface*`·`Perspective`) | 0 | — |
| K3 | 정지 포인터 휠 중 Paint·Layout 이 든 프레임 — **판정 패스는 hover 격리**(스크롤 상자 자식 `pointer-events: none`), hover 켠 패스는 정보로만 기록 | 귀속 안 된 프레임 수 ≤ 대조군(S13)의 귀속 안 된 프레임 수(브라우저 자체 몫 — 스크롤바 등) | 같은 프레임 또는 직전 프레임에 행 마운트(스크롤 상자 안 `childList` 변화 — D-014·가상화) 또는 hover 대상 변화(`mouseover` — D-022) 표지가 있다 |
| K4 | 휠 1회당 RasterTask 중 **행 마운트 프레임(같은·직전 2프레임) 밖** 의 것 | 대조군(S13) × 3 + 5 이하 | (행 마운트가 새 행을 래스터하는 몫은 K4 에서 뺀다) |
| K5 | 입력 없는 700ms 동안 Paint | 0 | — |

등록부 `app/scripts/scroll-surfaces/expected.mjs` `EXPECTED_MAIN`: `{surface, kind, match, reason}` — `match` 는 발견의 상자 선택자·사유 문자열에 대한 부분 일치다. 자동 귀속 칸은 등록이 아니라 표지로만 정한다.

| 노드/pair | 상태 | 내용 |
|---|---|---|
| R-12 (AT-12 / AC22) | NEW | `check-scroll-surfaces.mjs` 가 아래 표면마다 K1~K5 를 재고 세 칸으로 나눈 표를 낸다. `violation` 0 이면 exit 0, 아니면 1, Electron 없음 3. 표면이 행을 내지 않으면 1 |
| VP-12 | NEW · REQUIRED | Electron 39 → probe(production 컴포넌트) → CDP·trace → 순수 판정 `judgeSurfaces`. oracle: `check-scroll-surfaces.test.mjs`(K1~K5 분기마다 입력 — 자동 귀속 행 마운트·hover·등록 일치·등록 불일치·낡은 등록·대조군 배수) · Electron 실행 결과 JSON |

이번 라운드 표면: S1~S3 transcript 3종 · S4 Nav(최근 50 + 더 보기) · S5 목록(모든 대화 300 · 프로젝트 300 · 아티팩트 2,000) · S12 설치 로그 2,000줄 · S13 대조군 · S14 진행 표시 — 광택·스파크·원호 스피너·경고등을 표면 하나씩(발견이 원인을 가리키게) K5. 민감도 증거: 기본 목록 밖 `canary` 표면(둥근 클립 아래 투명 스크롤 상자 · 비수동 휠 리스너 · `will-change` · `background-position` 애니메이션)이 K1~K5 전부 `violation` 이어야 한다. 발견에는 그린 요소(Paint 이벤트 `nodeId`)를 이름으로 단다. 선언 경계: S6 코드·S7 Markdown·S8 Git diff·S9 컴포저·S10 계획·S11 설정은 워커·IPC 픽스처가 필요해 이번 라운드에 띄우지 않는다 — 결과 JSON 의 `notCovered` 에 사유와 함께 나온다.

이력 검사(`check-transcript-history.mjs`)의 `prevented` 술어는 D-001(passive) 이전 계약이다 — 모든 휠 `prevented === false` 로 바꾼다. `inertia`·`followup` 은 R-02′ 를 **읽는 글줄**로 판정한다 — 붙는 프레임 |이동| ≤1px · 연속 프레임 표본 간 이동 ≤ 휠 한 칸 + 1px · 총 이동 = 붙은 뒤 휠 입력 합 ± (휠 한 칸 + 1px: 붙는 프레임에 든 휠은 아직 위 끝이라 움직이지 못한다). 보정은 글줄을 움직이지 않고 `scrollTop` 만 바꾸므로 `scrollTop` 으로 판정하지 않는다. `expired`·`reverse` 의 휠 전 위치는 이벤트의 `scrollTop`(passive 는 이미 적용됐을 수 있다)이 아니라 휠 직전 프레임 표본이다. `pullMomentum`(3화면×5) 은 이 `inertia` 판정이 맡는다.

### 25-A. ΔV6.2 — 남은 표면 6개를 띄우고 찾은 결함을 막는다 (사용자 “계속”)

- **표면 추가**: S6 `artifactCode` · S7 `artifactMarkdown` · S8 `gitInline`·`gitSplit` · S9 `composer`(`ChatTile` + 네이티브 IPC 픽스처, 측정 상자 = 입력란) · S10 `plan` · S11 `settings`. `NOT_COVERED` 는 비게 된다. 측정 상자가 둘 이상인 표면은 선택자로 지정한다.
- **D-024 (현재 결함 · 0335 범위)**: `scrollbar-gutter: stable` 은 불투명 스크롤 상자도 휠 한 칸마다 보이는 영역 전체를 다시 래스터한다(실측: 같은 대조 상자 0.5 → 32.6/step, 양방향, 메인 스레드 Paint 없음). 계획 패널은 `overflow-y: scroll`(투명 트랙 — 같은 폭 예약, 보이는 차이 없음)로 바꾼다. 정적 게이트 **R9**: renderer 의 `scrollbar-gutter`(클래스·스타일 객체 키·CSS)는 red, 예외는 `ALLOWED` — 컴포저 입력란 2자리(실측 3.7/step, K4 한도 안).
- **선언 경계**: 5,001줄 워커 가상화 diff 본문은 프로브 페이지에서 그려지지 않는다 — `check-visible-views.mjs` 도 0335 전(`9798542`)과 후에 같은 자리(`git-inline first`)에서 시간 초과다. 0335 무관이라 후보 표로 보내고, S8 은 600줄 diff(가상화 문턱 400 초과)로 잰다.

### 25-B. ΔV6.3 — `look` 판정 도구와 그것이 찾은 모양 차이 (사용자 “계속”)

- **도구**: `scripts/check-indicator-look.mjs` — 0335 전(`9798542`, git worktree)과 현재 트리에서 같은 마크업의 진행 표시를 띄워, 모든 애니메이션을 같은 시각에 멈추고 화소로 비교한다. 판정은 `indicator-look/judge.mjs`(순수, `check-indicator-look.test.mjs`).
- **R-06′ (CHANGED — 판정식 정정, 실측 근거)**:
  - 광택: 띠 화소 = 정지 글자와 차이 > 40(글자 안티에일리어싱 차이 ≤32 실측). 띠 중심 ±8%(상자 폭), 두 쪽 모두 띠가 화면 밖이면 일치.
  - 스피너: 3×3 블러 뒤 휘도 차 ≤8 인 화소 ≥ 97.5% — 벡터 재그리기와 합성 래스터의 가장자리 안티에일리어싱만 다른 프레임 ≥98.69%, 같은 프레임 1px 이동 ≤96.25% 실측으로 둘을 가르는 선.
  - 감속 모션 광택: “정지 ink2”를 같은 트리의 평범한 ink2 글자와 블러 뒤 99% 비교(0335 전 `background-clip: text` 글자는 굵기가 달라 기준으로 쓰지 않는다).
  - 경고등: 바깥 반지름 ±1px(그대로).
- **D-025 (현재 결함 · 0335 범위 — D-006 “같은 광택” 위반)**: 0335 의 광택은 띠가 1.6초에 한 번·넓게 지나갔다. 0335 전은 2× 너비 그라데이션 타일(띠 35→50→65%)이 1.6초에 4× 이동해 **0.8초마다 좁은 띠**가 지난다. 창을 4×(left −200%)로 넓히고 같은 타일을 반복 마스크로, 0.8초에 2× 이동(이음매 없는 반복)으로 바꾼다 — 여전히 transform 만.
- **D-026 (현재 결함 · 0335 범위)**: `SparkSpinner` 감싸개가 `inline-block` 이라 줄 상자가 생겨 약 2px 위로 밀렸다. 0335 전 `<svg>` 는 Tailwind preflight 로 `display:block` — 감싸개를 `block` 으로.
- **관측(판정 밖)**: 0335 전 경고등 맥동은 정적 halo **아래** 그림자라 halo 밖으로 나온 뒤에만(거의 투명) 보였다. 0335 의 `::after` 맥동은 halo **위**에 그려져 halo 안이 맥동 초반에 더 진하다(최대 약 35/255). 반지름 판정은 통과 — 사용자 결정 전에는 바꾸지 않는다.

### 25-C. ΔV6.4 — AC16 배경 동일성 판정 (사용자 “계속”)

- **AC16′ (CHANGED — 판정식 고정, 실측 근거)**: 0335 가 배경을 깐 스크롤 상자(`scroll-surface`·`scroll-surface-tint`·`[&_pre]:scroll-surface` 의 `pre`)마다 light·dark 에서 그대로 · 배경 강제 투명(0335 전 모습) 두 장을 찍는다. 다른 화소(1단계 초과)가 상자의 0.1% 이하이고 어느 화소도 8단계를 넘지 않으면 같다. 근거: 둥근 클립이 불투명 상자를 자르는 가장자리 안티에일리어싱이 ≤55px·≤6단계, 표면 색이 틀리면 상자의 수십 % 가 바뀐다(감도 실측: 색을 2% 어둡게 하면 상자 74~99% 화소가 다르다).
- **도구**: `scripts/check-scroll-surface-colors.mjs` + `scroll-surfaces/colors-main.mjs`(판정 `judgeColors`, `check-scroll-surface-colors.test.mjs`). 표면은 `scroll-surfaces/probe.tsx` 공용 — 실제 채팅 타일과 오른쪽 패널 타일 6종(plan·subagent·task·diff·process·source)을 연 맥락을 더한다.
- **선언 경계**: 다크에서 1단계 미만 차이는 세지 않는다(도구의 하한, 보이지 않는다). 프로브가 띄우지 않는 맥락(모달 위 다른 반투명 덮개 등)은 재지 않는다.

### 25-D. ΔV6.5 — 실제 셸 컨테이너 안의 표면 (AC1′·AC18 — “IMPL_DONE 까지”)

- **표면 추가(기본 목록)**: 실제 `ChatTile` + 오른쪽 패널 타일 6종(`chatTile-{plan,subagent,task,diff,process,source}`)을 연 상태. K1·K2 는 페이지 전체 레이어를 보므로 타일·패널·컴포저·전사가 한 번에 판정된다.
- **D-027 (현재 결함 · 0335 가 만든 것 — D-024 정정)**: 계획 패널의 `overflow-y: scroll` 은 둥근 타일 클립(`app-frame-tile`, 반지름 10.9px · overflow hidden) 안에서 늘 있는 스크롤바 트랙을 `RepaintsOnScroll`·`TouchEventHandler` 영역으로 만든다(맨 표면에서는 안 보이고 실제 타일에서만 보였다). `overflow-y: auto` 는 영역 0. 계획 패널은 `auto` 로 — 대가: 처음 넘칠 때 내용 폭이 스크롤바만큼(약 10px) 한 번 좁아진다. 정적 게이트 **R10**: renderer 의 `overflow-*-scroll`(클래스·CSS)은 red.
- **K2 허용 집합 추가**: `StickyPosition`(합성 sticky — sticky 머리가 다시 그려지지 않게 하는 것) · `BackdropFilter`(모달 덮개 흐림). 둘 다 합성 측 사유이고 강제 토큰이 아니다. 그 밖의 사유는 red(fail-closed), 빈 trace 도 red.
- **K3 귀속 창**: 행 마운트·hover 표지를 같은·직전 2프레임까지 본다 — 마운트된 행의 측정(ResizeObserver)·다시 그리기가 1~2프레임 뒤에 온다(K4 와 같은 창).
- **등록부**: `chatTile-*` K1 — 오른쪽 패널 폭 조절 손잡이(7px, `touch-action:none`)의 `TouchEventHandler`. 포인터 끌기에 필요하고 스크롤 내용이 아니다.
- **선언 경계**: 라우트 페이지 컴포넌트(`pages/*`)를 단독으로 띄우면 번들 초기화 순환(TDZ)으로 프로브가 깨진다 — 페이지는 앱 Provider 합성 안에서만 돈다. 각 라우트의 스크롤 내용은 그 feature 컴포넌트 표면(전사 3종·목록 4종·`/sessions`·설정·Git·산출물·계획·채팅 타일)이 덮는다.

### 25-E. ΔV6.6 — AC17 목록 판정과 상한 (사용자 결정 · “IMPL_DONE 까지”)

| ID | 결정 | 근거 | 출처 | 상태 | 대체 |
|---|---|---|---|---|---|
| D-028 | 점진 렌더 상한은 2,000 행을 유지한다. 테마 전환(white↔dark) 1회의 스타일 재계산 장기 작업은 판정하지 않고 알려진 비용으로 기록한다 — 실측(컨테이너): 약 100행부터 >50ms · 300행 0.08~0.14초 · 2,000행 0.4~1초. 스크롤은 상시, 테마 전환은 드묾 | 사용자 결정 “2,000 유지 (권장)” | 사용자 결정 | ACTIVE | D-014 의 “측정 한계 중 작은 값” 중 테마 전환 축 · AC17 ⑦ |
| D-029 | (현재 결함 · 0335 가 만든 것) 점진 렌더 ① 유휴 조각이 마감 시간 동안 덩어리를 산술로만 더해 한 커밋에 전 행이 붙었고(장기 작업 최대 1초) ② 커밋마다 붙은 행 전부를 다시 렌더했다. 조각마다 덩어리 1개 · 덩어리 크기는 직전 덩어리 실측 비용(유휴 콜백 → 다음 프레임)으로 정하고(예산 8ms · 10~200행) · 붙은 행은 50행 memo 블록으로 나눠 커밋 비용을 덩어리로 묶는다. 첫 커밋 30행 | `check-list-attach.mjs` 실측 | 현재 결함 | ACTIVE | — |
| D-030 | (현재 결함 · 기존) `useVirtualRows` 는 조상 소유자 스크롤 상자의 ref 가 자기 layout effect 뒤에 붙고 그 뒤 다시 렌더가 없으면 스크롤 요소를 영영 못 찾아 행 0개를 그린다(스킬 2,001행에서 재현). 소유자가 있는데 아직 붙지 않았으면 한 번 다시 렌더한다 | `list-skills-2001` 첫 프레임 0 → 34 | 현재 결함 | ACTIVE | — |

- **AC17 (CHANGED)** ⑦ “상한 행에서 테마 전환 장기 작업 0” → “테마 전환 장기 작업을 정보로 출력”(D-028). ①②③⑥ 은 그대로 판정한다.
- **판정 도구 S-AC17**: `scripts/check-list-attach.mjs` — 6종(고정·프로젝트·예약 작업·산출물·스킬·모든 대화) × 300 · 상한 · 상한+1. 판정: 마운트 · 첫 커밋 행 > 0 · 장기 작업(>50ms) 0 · 상한 이하는 전 행 붙음 + 휠 24회 행 변화 0, 상한+1 은 가상 창. 순수 판정 `judgeList` + `check-list-attach.test.mjs`.
- **선언 경계**: ④ 점진 중 선택·초점·메뉴 유지와 ⑤ 저장 스크롤·행 앵커 복원은 행을 덧붙이기만 하는 구조(교체·삭제 0)로 덮고 Electron 판정 도구는 두지 않는다. 측정 수치는 컨테이너(소프트웨어 렌더) 값이다.

### 25-F. ΔV7 — 목록 500행 페이지와 공용 페이징 층 (사용자 결정 · 2026-11-30)

| 요구 원문 | 반영 |
|---|---|
| “가상 뷰포트를 운용, 행을 500개 불러오고 끝에 닿았을때 스피너로 사용자 경험을 해치지 않게 하고, 500개를 불러서 붙이는 형태로 가는 건 어떤지? 기준은 다시 검토하고.” · “1로 하되” | D-031 · AC17′ |
| “스크롤이 끝에 닿을 시 로딩 스피너 동작과 데이터 로딩 후 이어붙이기 동작을 구조화(api)화 하여 사용하게 할 수는 없는지?” · “이어붙이기 동작을 위 아래 전부 열어둬야지” | D-032 |
| “경로와 이름을 다시 한 번 검토하라 … 일반적으로 뭐라고 부르는지, 어느 시나리오까지 제공할 수 있는지” | D-032 경로·이름 · D-033 |
| “Tanstack 유지, 페이징을 직접만드는것으로 하겠다. Tanstack이 제공하는 기능을 가급적 사용하라. 단 기존의 계약대로 메인 스레드의 렌더링 개입이 최소화 혹은 없어야 한다” | D-034 |

| ID | 결정 | 근거 | 출처 | 상태 | 대체 |
|---|---|---|---|---|---|
| D-031 | 상한(2,000) 이하 목록은 첫 페이지 500행만 붙이고(유휴 덩어리 — D-029), 끝에 닿으면 끝 자리에 스피너를 보이며 다음 500행을 같은 방식으로 붙인다. 붙은 행은 해제하지 않는다. 상한 초과 목록은 현행 가상 창(TanStack)이다 | 처음 열 때·테마 전환 비용이 본 만큼만 든다(r1.2 실측: 300행 장기 작업 0 · 2,000행 산발 50~65ms) | 사용자 결정 | ACTIVE | D-014 의 “유휴 시간에 나머지 전부” |
| D-032 | 공용 페이징 층 `shared/ui/paging/` — 방향 `PageDirection = 'before' \| 'after'`, 끝 상태 `PageEdgeState = 'ready' \| 'loading' \| 'error' \| 'end'`(채팅 `HistoryEdgeState` 와 같은 값), 원천 `PageSource<T>.load({direction, cursor, count})`(동기 배열 또는 Promise), 순수 상태 기계 `pagedRows.ts`, 훅 `usePagedRows`, 끝 표시 `PageEdge`. 늦은 응답(원천 교체 세대)·실패 재시도를 층이 맡는다. 앞쪽 붙이기의 위치 유지는 끼워 넣는 `anchor` 자리이고 기본은 브라우저 `overflow-anchor`(JS 0) | 같은 개념이 채팅·우측 패널·목록 세 곳에 따로 있다. 일반 명칭은 무한 스크롤·페이징(Paging 3 `PagingSource`·TanStack `useInfiniteQuery`) | 사용자 결정 + 설계 | ACTIVE | — |
| D-033 | 이번 사용처는 목록 6종(Nav 고정·프로젝트·예약 작업·산출물·스킬·모든 대화)의 `after` 만. Git diff(워커 원천) · 채팅 이력 이전 · 우측 패널 이력 어휘 통일은 INDEX 후보 | 범위 고정 — 채팅은 0326·0331 1px 계약 재검증이 필요 | 설계 | ACTIVE | — |
| D-034 | TanStack Virtual 을 유지하고 그것이 주는 기능을 쓴다 — 상한 초과 가상 창·측정·`directDomUpdates`. 단 메인 스레드 개입을 늘리는 경로는 쓰지 않는다: 가상화하지 않는 페이지 목록의 끝 감지는 스크롤 리스너·가상 범위 대신 끝 표지의 `IntersectionObserver` 로 한다(TanStack 범위 판정은 스크롤 이벤트마다 JS 와 범위 변화 렌더를 부른다). 붙은 범위 안 스크롤은 행 마운트·React 렌더·스크립트 0 | 사용자 결정(“메인 스레드의 렌더링 개입이 최소화 혹은 없어야 한다”) · `react-virtual` `directDomUpdates` 는 범위·`isScrolling` 변화 때만 렌더(`index.tsx:163`) | 사용자 결정 | ACTIVE | — |

- **AC17′ (CHANGED — AC17 대체 · → AC17″, §25-H)**: 목록 6종 × 300행(한 페이지)·1,200행(세 페이지)·상한+1행에서 ① 첫 커밋에 보이는 행이 있다 ② 첫 페이지 붙이기 동안 50ms 넘는 장기 작업 0 ③ 붙은 범위 안 휠 24회 동안 행 변화 0 ④ 끝에 닿으면 끝 자리 상태가 `loading`(스피너)이 되고 다음 페이지가 붙은 뒤 `ready` 로 돌아오며, 그 동안 장기 작업 0 ⑤ 끝까지 가면 전 행이 붙고 상태 `end`(스피너 없음) ⑥ 상한+1 은 가상 창 ⑦ 테마 전환 장기 작업은 정보. 판정 도구 `check-list-attach.mjs` · 순수 테스트 `pagedRows.test.ts`.
- **V 변경**: `MD-33′ ↔ UT-33′`(NEW · REQUIRED) — `pagedRows.ts` 상태 기계: 페이지 요청·중복 요청 무시·`end`·동기/비동기 원천·실패→`error`→재시도·원천 교체 뒤 늦은 응답 무시·`before` 방향. `AR-33′ ↔ IT-33′`(CHANGED · REQUIRED) — 목록 → `usePagedRows` → 점진 붙이기 → 끝 표지 IO → `PageEdge`: `check-list-attach.mjs` ①~⑦. `VP-33·35·37` 은 AC17′ 로 옮긴다.
- **§10 자리**(검색 `rg -n "useProgressiveRows|usePagedRows|PageEdge" app/src/renderer/src -g '!*.test.*'`): `VirtualCatalogList.tsx` 진행 목록 1 · `SidebarRows.tsx` 진행 목록 1 · `shared/ui/paging/` 정의.
- **선언 경계**: `before` 방향은 단위 테스트로만 잠근다(이번 사용처 없음). 비동기 원천의 실제 IPC 소비자는 없다(단위 테스트의 가짜 원천). 끝 표지 IO 콜백은 메인 스레드에서 돌지만 스크롤마다가 아니라 교차가 바뀔 때만 1회다.

### 25-G. ΔV8 — 경고등 펄스를 더 눈에 띄게 (사용자 결정 · 2026-11-30)

| 요구 원문 | 반영 |
|---|---|
| “컴포지터로 해결할 수 있는 안을 선택하겠다. 전체 크기는 그대로하고 퍼지는 크기도 그대로. 다만 퍼지는게 눈에 더 띄도록” | D-035 · AC6′ |

| ID | 결정 | 근거 | 출처 | 상태 | 대체 |
|---|---|---|---|---|---|
| D-035 | 대화 상태 경고등(`ConversationStatusLine` 점 — 컨텍스트 60%↑ 노랑 · 85%↑ 빨강)의 펄스는 크기 애니메이션(1.6초 · `scale` 1→3 · 70% 지점 도달 · ease-out)을 그대로 두고, 투명도를 별도 애니메이션으로 떼어 시작 0.70 · 40% 지점 0.55 · 70% 지점 0 으로 한다. transform·opacity 만 — 합성기 처리 | 이전 펄스는 가장 진할 때 점·헤일로 안에 있고 헤일로(반지름 8px) 밖에서는 0.22 이하라 눈에 띄지 않았다. 같은 색 겹침이라 그리는 순서(헤일로 위·아래)는 화소가 같다 | 사용자 결정 | ACTIVE | D-006 의 경고등 부분(“같은 모양”) |

- **AC6′ (CHANGED · 정정 1 — → AC6″, §25-H)**: 광택·스피너는 AC6 그대로. 경고등은 위상마다 보이는 바깥 반지름이 펄스 최대 반지름(점 4px × 3 = 12px) + 1 이하(크기 불변)이고, 반지름 9~11px 고리의 평균 진하기 합이 기준 트리의 1.2배 이상이다(눈에 띔). 정정 근거: 기준 트리의 보이는 반지름은 모든 위상에서 7px(고리 진하기 0.3 — 헤일로 밖 펄스가 사실상 안 보였다)라 ‘기준 ±1px’ 은 눈에 띄게 하는 결정과 모순이다. 판정 도구 `check-indicator-look.mjs`.
- **§10 자리**: `app/src/renderer/src/styles/app.css` `@keyframes status-beacon`·`@utility animate-status-beacon` 1.

### 25-H. ΔV9 — verify 1 정정 (D-4~D-7 채택 · D-8 메타 정정)

**판정: 확장 후보 4건을 모두 채택하고 메타·Ledger를 정정한다.** [verify 1](verify.md)의 PLAN_GAP에 대한 답이다. 제품 동작 변경은 0이다 — 경고등·페이징의 결정(D-031·D-035)을 판정과 테스트가 실제로 재게 만들고, 효과 없는 설정 1개(끝 표지 여유)를 지운다. 이행 결함 D-1~D-3은 규범이 이미 덮으므로 구현자가 고친다. verify가 연 ΔV라 창은 verify 2까지 그대로이고, verify 1의 ⑦ 전수 잔여(V1~ΔV6.6)도 verify 2로 넘어간다.

| verify 발견 | 처리 | 근거 |
|---|---|---|
| D-1 AC17′ ② 51ms(1/4회) · D-2 `before` 커서 입력 · D-3 끝 행 스피너 미관측 | **규범 불변** — 구현(BLOCKING). D-2·D-3 입력은 아래 UT-33″·UT-34 칸에 적었다 | AC17′ ② · MD-33′ “`before` 방향” · AC17′ ④ “(스피너)” |
| D-4 AC6′ 판정이 경고등 변이 4개를 통과 | **채택** — AC6″ 판정식 | D-035 원문 “전체 크기는 그대로하고 퍼지는 크기도 그대로 … 퍼지는게 눈에 더 띄도록” · 투명도 0.70→0.55@40%→0@70% |
| D-5 배열 원천 성장 시 열린 페이지 여유 | **채택** — MD-33″ G1~G3 | D-031 “첫 페이지 500행” — 500 안의 성장은 페이지 경계가 아니다 |
| D-6 `usePagedList`·`PageEdge` 6항 · 판정이 페이지 크기를 소스에서 읽음 | **채택**(5항) · **삭제**(여유 1,500px) — MD-34 · AC17″ ⑧ | 여유는 중첩 스크롤 상자 안에서 효과가 없고(verify 1 L06 2회 재실행) D-031은 “끝에 닿았을때” 스피너다 |
| D-7 `before` 짧은 페이지 · 비동기 `before` 순서 | **채택** — MD-33″ B1·B2 | MD-33′ “`before` 방향 · 동기/비동기 원천” |
| D-8 메타 `유효 V` · Ledger 상태 | **정정** — 메타 · D-006·D-007·D-014 상태 칸 | 이 턴 |
| D-9 r1.4 필드 접힘 | 기록 | — |

#### AC 변경

| AC | 동작 기준 | 검증 수단 | 프로덕션 도달 경로 |
|---|---|---|---|
| AC6″ (CHANGED — AC6′ 대체) | 광택·스피너는 AC6 그대로. 경고등은 위상 0·300·600·900·1120·1400ms마다 점의 `::after` 계산 스타일이 D-035 곡선과 같다 — `transform` 배율 = 1 + 2·e(t/1120)(t ≤ 1120, e = CSS `ease-out` = cubic-bezier(0, 0, 0.58, 1)), 그 뒤 3, 허용 ±0.03 · `opacity` = 0.70→0.55(0~640ms 선형) → 0(640~1120ms 선형) → 0, 허용 ±0.02. 고리(반지름 9~11px) 진하기 합은 기준 트리의 1.2배 이상(눈에 띔) | `check-indicator-look`(위상마다 `getComputedStyle(점, '::after')`의 `transform` 행렬 a 성분·`opacity` 기록) · 판정 순수부 `check-indicator-look.test.mjs`에 곡선 함수·허용 경계 입력 | 상태 → `ConversationStatusLine` 점 → `animate-status-beacon` |
| AC17″ (CHANGED — AC17′ 대체) | AC17′ ①~⑦ 그대로 + ⑧ 상한 이하 목록은 첫 페이지가 `min(행 수, 500)`이고 끝에 닿을 때마다 500행씩 붙는다. 판정의 500·상한 2,000은 결정 값(D-031·D-028)이고 소스에서 읽지 않는다 | `check-list-attach`의 `judgeList` — `PAGE`·`LIMIT`을 상수 500·2,000으로 · `check-list-attach.test.mjs` 입력: 1,200행 첫 페이지 400 → red | 목록 → `usePagedList` → 끝 행 |

#### §10 변경 — 열거 원문

**MD-33″ (CHANGED — MD-33′ 대체) · `pagedRows.ts`·`usePagedRows.ts`.** 기존 MD-33′ 분기(페이지 요청 · 중복 요청 무시 · `end` · 동기/비동기 · 실패→`error`→재시도 · 원천 교체 뒤 늦은 응답 무시 · `before`)에 아래를 더한다.

| 분기 | 규칙 | UT 입력 |
|---|---|---|
| G1 | 배열 원천의 창 끝은 받은 행 수가 아니라 요청한 페이지 용량(`cursor + count`)이다 — 길이가 용량 안에서 늘면 요청 없이 그 행이 보이고 `after`는 `end` 그대로 | `usePagedRows.test.ts` 배열 3행 · 페이지 5 → 4행: `rows` 4 · `after` `end` · 요청 0 |
| G2 | 길이가 용량을 넘으면 `after`가 `ready`로 다시 열리고, 요청하면 다음 페이지를 붙인다 | 5행 → 6행: `rows` 5 · `ready` → `request('after')` → `rows` 6 · `end` |
| G3 | 길이가 줄면 보이는 행은 길이로 자르고 `after`는 `end` — 용량은 남아 다시 늘면 그 안에서 바로 보인다 | 7행(용량 10) → 3행: `rows` 3 · `end` → 9행: `rows` 9 · `end` |
| B1 | `before` 응답이 요청보다 짧으면 `before`는 `end` | `pagedRows.test.ts` `initialPaged(700)` → `before` 요청 500 · 받은 300 → `before` `end` |
| B2 | 비동기 원천의 `before` 행은 앞에 붙는다 | `usePagedRows.test.ts` 비동기 · `after` 2행 뒤 `before` 2행 → `rows` = 앞 2 + 뒤 2 |
| C1(D-2) | `before` 커서는 창의 시작이다 | `pagedRows.test.ts` 시작 ≠ 끝인 창(`initialPaged(700)` → `after` 100 받음 → `before` 요청 커서 700, 끝 800과 다름) |

- 자리: `usePagedRows.ts:35-38` 첫 배열 페이지 · `:71-78` 배열 길이로 끝 다시 계산 · `:83-89` 요청 때 다시 열기 · `:93-108` 배열 settle · `:113` 비동기 붙이기 방향 · `pagedRows.ts:44` 커서 · `:70` `before` 완료.
- 선택 적대 증거: `:71-78`의 다시 열기 항 제거(G2 red) · 닫기 항 제거(G1 red) · `:113` 방향 맞바꿈(B2 red) · `pagedRows.ts:44` 커서를 `state.end`로(C1 red) · `:70` 짧은 응답 항 제거(B1 red).

**MD-34 (NEW) · `usePagedList.ts`·`PageEdge.tsx`.** 신규 `usePagedList.test.ts`(가짜 `IntersectionObserver` · `useProgressiveRows`는 `rendered`를 테스트가 정하는 대체 — 점진 렌더 자체는 IT-33″가 실제로 잰다) · 신규 `PageEdge.render.test.ts`(`renderToStaticMarkup`).

| 분기 | 규칙 | UT 입력 |
|---|---|---|
| L1 | 끝 표지가 보이고 끝 상태가 `ready`면 다음 페이지를 1회 요청한다 | 1,200행 · `rendered` 500 · IO `isIntersecting` true → 요청 1 |
| L2 | 페이지가 붙는 중(`rendered < rows`)이면 표지가 보여도 요청 0 — 끝 상태는 `loading` | `rendered` 300 · 표지 보임 → 요청 0 · `edge` `loading` |
| L3 | 붙기가 끝나 `ready`가 됐을 때 표지가 여전히 보이면 그때 1회 요청한다 | L2 뒤 `rendered` 500 → 요청 1 |
| L4 | 표지가 보이지 않으면 요청 0 | IO `isIntersecting` false → 요청 0 |
| L5 | 표지 요소를 점진 렌더 표지(`sentinel`)에도 건넨다 | `marker(node)` → 대체 `sentinel`이 같은 node를 받음 |
| L6 | 끝 표지 IO는 `rootMargin`을 두지 않는다(여유 삭제 — 문서 뷰포트 여유는 중첩 스크롤 상자 안에서 효과가 없다) | 가짜 IO 생성 옵션에 `rootMargin` 없음 |
| E1 | `PageEdge` `end` → 아무것도 그리지 않는다 · `ready` → 표지만(스피너 없음) · `loading` → `role="status"` + 스피너(D-3) · `error` → 다시 시도 버튼, 누르면 `onRetry` | 네 상태 각각 렌더 · `error` 클릭 |

- 자리: `usePagedList.ts:30` 끝 상태 · `:41` 표지 연결 · `:48-55` IO(요청 조건 · 옵션) · `:60` 재요청 · `PageEdge.tsx:20` `end` · `:21-32` `error` · `:33-43` `ready`·`loading`.
- 선택 적대 증거: `:51` 붙는 중 가드 제거(L2 red) · `:60` 재요청 제거(L3 red) · `:41` 표지 연결 제거(L5 red) · `PageEdge.tsx:20` 제거(E1 red) · `:41` 스피너 제거(E1 red). verify 1에서 모두 green이었던 자리다.

**AR-33″ (CHANGED) · `check-list-attach`.** AC17″ ⑧ — 판정 상수 500·2,000을 소스 파싱(`check-list-attach.mjs:20-29`) 대신 결정 값으로. 선택 적대 증거: `LIST_PAGE_ROWS` 500 → 400 → `list-*-1200` red.

**MD-09 (CHANGED) · `indicator-look/judge.mjs`·`fixture.mjs`.** AC6″ — 경고등 곡선 판정. 자리: `fixture.mjs` 위상 고정 뒤 계산 스타일 기록 · `judge.mjs` 곡선 함수·허용 · `electron-main.mjs:12` 위상 목록. 선택 적대 증거(`app.css:272-309`): 투명도 애니메이션 제거 · 투명도 0.70·0.55 → 0.10·0.08 · `scale(3)` → `scale(4)` · 70%·100% 투명도 0 → 0.55 — 넷 다 `check-indicator-look` red.

#### V 변경 (ΔV9)

| Node / Pair | provenance | 증거 |
|---|---|---|
| R-06 · AT-06 / VP-06 | CHANGED(AC6″) | `check-indicator-look` · 등록 변이 4 |
| MD-09 · UT-09 / VP-30′ | CHANGED(경고등 곡선 판정) | `check-indicator-look.test.mjs` |
| MD-33″ · UT-33″ | CHANGED — REQUIRED | `pagedRows.test.ts` · `usePagedRows.test.ts` G1~G3·B1·B2·C1 |
| MD-34 · UT-34 | NEW — REQUIRED | `usePagedList.test.ts` L1~L6 · `PageEdge.render.test.ts` E1 |
| AR-33″ · IT-33″ / R-17 · AT-17 | CHANGED(AC17″ ⑧) | `check-list-attach` 18표면 |
| 그 밖 V1~ΔV8 pair | INHERITED · REGRESSION | verify 1 §5 — ⑦ 전수 잔여와 함께 verify 2가 닫는다 |

- AC 분모 19 그대로(AC6′ → AC6″ · AC17′ → AC17″).
- 운영 gate: §7-A 그대로 + Electron `check-indicator-look` · `check-list-attach`(이번 변경 산출물).
- 구현 의무: D-1~D-3 · `usePagedRows` 용량 끝(G1~G3) · 끝 표지 여유 삭제(L6) · 판정 2종 변경 · 테스트 신규 2파일 + 입력 추가.

#### ΔV9 self-review

- `ACTIVE 결정 ↔ AC` 대조: 충돌 0 — D-035↔AC6″(크기·투명도 곡선을 수치로) · D-031↔AC17″ ⑧(500) · G1은 D-031 “첫 페이지 500행”의 성장 경우다.
- 자리 검색: ΔV7 검색 `rg -n "useProgressiveRows\|usePagedRows\|PageEdge" app/src/renderer/src -g '!*.test.*'` → 정의 3파일 + 사용 2파일(verify 1 재측정) — 이번 자리는 그 정의 파일 안의 분기다.
- 등록 변이는 자리를 적었고 한 항만 바꾼다.

### 25-I. ΔV10 — verify 5 정정 (D-28·D-29 · AC18 ↔ ΔV6.5 정합 · 자리별 oracle 좌표)

**판정: PLAN_GAP 2건을 닫고, 같은 원인의 plan 내부 불일치 2건을 함께 고친다.** [verify 5](verify.md)에 대한 답이다. 창 밖(verify 5회째 뒤)이라 확장 후보는 채택하지 않는다. 새 열거 항목의 출처는 모두 **plan 내부 정합**이다. 제품 동작 변경은 0이다. 이행 결함 D-20~D-27은 규범이 이미 덮으므로 구현자가 닫는다(BLOCKING) — 아래 「자리별 oracle 좌표」는 그 결함을 잠글 테스트 파일을 한 곳으로 고정한다.

| verify 발견 | 처리 | 출처 |
|---|---|---|
| D-28 EP-13 표 밖 기존 기대값 변경 | **채택** — EP-13″ 5행(아래). 설계 턴 재감사에서 1행(`reportSites.registry`)을 더 찾았다 | EP-13 원문 “이 표 밖의 기존 기대값 변경은 PLAN_GAP” |
| D-29 VP-30′ 변이 “투명 배경 1개 · RasterTask 11”의 대상 소멸 | **이관** — 투명 배경 → VP-36(R7) + VP-12(K1) · RasterTask → VP-12(K4 경계). MD-09에서 M6 alpha·M7 ≤10을 지운다 | plan validity “대체 pair·폐기 근거 없음” |
| D-27 AC18 표면 하한 | **AC18′ 정정** — 하한을 ΔV6.5 표면 목록 기준 실측 표로 고정. 구현은 그대로 구현자(BLOCKING) | AC18 “76자리 모두 마운트” ↔ ΔV6.5 선언 경계 “각 라우트의 스크롤 내용은 그 feature 컴포넌트 표면이 덮는다” 모순 |
| (verify 5 잔여) EP-14 `probe.tsx` 기록 2자리 | **oracle 지정** — §10 EP-14 표에 oracle 칸이 없다 | §10 자리에 좌표가 없으면 닫힌 자리가 아니다(`docs/handoff/AGENTS.md §공통 V`) |
| D-20~D-26 | **규범 불변** — 자리별 oracle 좌표만 고정(아래 표) | 사용자 요청 2026-12-01 “테스트 방법을 효율적으로” — 디렉토리 단위 oracle이 변이 1행에 3,694케이스를 돌렸다(verify 5 Review Signals) |

#### EP-13″ — 기대값을 바꿀 수 있는 기존 oracle (추가 행 · D-28)

설계 턴 재감사: `git log --reverse --format=%h 97985425..HEAD --grep=0335`(얕은 클론 `--deepen=150` 뒤 20커밋) → 커밋마다 `M` 상태 테스트 파일 중 `97985425`에 있던 파일 → 지운 줄이 있는 hunk 전수(37 파일·커밋 쌍). EP-13·EP-13′ 행 · 0335가 만든 블록(`history-search` EP-7 · `navSections` D-016·D-017·ΔV2) · 픽스처 추가만(`viewportMount.testfixture` · `diffScrollCoordinator` `owner`) · lint·따옴표 변경(`098642f5` · `1410d67f`) · 리팩터(`useSidebarSlots` 렌더 헬퍼)를 뺀 나머지가 아래 5행이다.

| 위치 | 바뀌는 기대 | 근거 |
|---|---|---|
| `scripts/measure-spinner-perf.test.mjs` | 신 마크업 = 감싸개 `<span data-spark-spinner>` 1 + 루트 `<svg viewBox="0 0 100 100">` 5 · 신 페이지 `<svg>` 수 = 인스턴스 × 5 | EP-4 ⑦~⑪ 마크마다 루트 svg |
| `TranscriptView.harness.test.ts` | 실행 중 상태 줄의 스피너 1개를 `svg` 수가 아니라 스피너 감싸개(`data-spark-spinner` · OpenCode `data-component="opencode-spinner"`) 수로 센다 | EP-4 ⑦~⑪ |
| `TurnOutputCards.test.ts` | 스피너 표지 문자열 `viewBox="0 0 100 100"` → `data-spark-spinner`(인스턴스당 1) | EP-4 ⑦~⑪ |
| `ScrollController.interaction.test.ts` | 스크롤 프레임마다 측정 → 프레임 측정 0 · `scrollend` 1회 · 언마운트 1회 | EP-5 ③ |
| `shared/errors/reportSites.registry.test.ts` | `sessionsStore.ts` 오류 보고 자리 줄 번호(213 → 224)와 새 자리 1(254) | D-019 `loadAll` 추가 |

- 기대의 강도는 줄지 않았다: 마크 수는 `statusLine.render.test.ts`(EP-13 행)가 마크별로 잠그고, 스피너 개수는 인스턴스 단위로 세며, `ScrollController`는 측정 시점을 더 좁게 단언한다.
- 이 표 밖의 기존 기대값 변경은 계속 PLAN_GAP이다.

#### D-29 — VP-30′ 등록 변이 이관

ΔV6(K표 — “이 밖의 측정값은 기록만 한다”)와 ΔV6.4(AC16′ 화소 동일성)가 M6의 alpha 판정과 M7 ≤10을 대체했다. 두 변이가 재던 것은 지금 다음 좌표가 잰다.

| 원 변이 | 이관 pair | 좌표 | 근거 |
|---|---|---|---|
| 투명 배경 1개 — 소스 | VP-36 (R7) | `check-compositor-rules.test.mjs` ‘R7 scroll boxes need an opaque background…’ · `gate:node scripts/check-compositor-rules.mjs`(EP-15 76자리 배경 제거마다 red — verify 4 `sweep-renderer` EP15-* 76/76 · verify 5 재실행 76/76) | R7이 같은 규칙을 소스에서 막는다(AC16) |
| 투명 배경 1개 — 실행 | VP-12 (K1) | `check-scroll-surfaces.test.mjs` ‘K1 scroll rect and K2 forced layer are violations unless registered’(`RepaintsOnScroll` 입력) · `canary` 표면(둥근 클립 아래 투명 스크롤 상자 → K1 violation) | 투명 상자의 결과는 메인 스레드 스크롤 영역(K1)이다 |
| RasterTask 11 | VP-12 (K4) | `check-scroll-surfaces.test.mjs` ‘K4 raster outside row mounts above control × 3 + 5 is a violation’(한도 8에서 통과 · 9에서 위반) | ΔV6 K4가 M7 ≤10을 대체 |

- **MD-09 (CHANGED)**: “판정부 + M3′·M6·M7·표면 하한” → “판정부(K1~K5) + M3′ + 표면 하한(AC18′)”. M6은 상자 수 하한만 남고 alpha 판정·M7은 지운다(대체: AC16′·K1·K4).
- **VP-30′ 등록 변이 (CHANGED)**: “V1 변이 + 투명 배경 1개 · RasterTask 11 · 표면 하한 미달” → “V1 변이 + 표면 하한 미달(AC18′ — 표면 하나를 하한 − 1로)”. 앞의 둘은 위 표로 이관.

#### AC 변경

| AC | 동작 기준 | 검증 수단 | 프로덕션 도달 경로 |
|---|---|---|---|
| AC18′ (CHANGED — AC18 대체) | ① `check-scroll-surfaces` 표면 목록(`SURFACES`)의 모든 표면이 기록·측정 상자·휠 이동을 낸다(현행 `coverageErrors`). ② `check-scroll-surface-colors`가 표면마다 0335가 불투명 배경을 준 스크롤 상자(`scroll-surface`·`scroll-surface-tint`·`[&_pre]:scroll-surface`의 `pre`) 수를 세어, 테마마다 아래 하한 이상이 아니면 exit 1. ③ ΔV6.5 경계 밖 EP-15 자리(S17·S18·S20~S22·S24·S26의 대부분)는 R7(VP-36)만 판정한다 | `judgeColors` 하한 입력(`check-scroll-surface-colors.test.mjs` — 하한 그대로 통과 · 하한 − 1 실패 · 표면 기록 없음 실패) · Electron `check-scroll-surface-colors` | 표면 마운트 → `__surfaceBoxes` → 판정 |

하한 표(설계 턴 실측 2026-12-01 — `check-scroll-surface-colors` 전 표면 1회, light·dark 같은 수). 표면 하나의 실행 1회 기준이다. 지금 `COLOR_SURFACES`(`check-scroll-surface-colors.mjs:18-22`)는 `SURFACES`에 이미 있는 `chatTile`·`chatTile-*` 7개를 다시 붙여 30표면을 돈다 — 도구 출력 `상자 82개` = (고유 23표면 31 + 중복 7표면 10) × 2. ②는 표면마다 한 번 판정하므로 구현자는 목록의 중복을 없앤다.

| 표면 | 하한 | 표면 | 하한 | 표면 | 하한 |
|---|---:|---|---:|---|---:|
| `claude-code` | 3 | `gitSplit` | 2 | `chatTile` | 1 |
| `claude-work` | 2 | `artifactCode` | 1 | `chatTile-plan` | 2 |
| `opencode-code` | 2 | `artifactMarkdown` | 1 | `chatTile-subagent` | 1 |
| `nav` | 1 | `plan` | 1 | `chatTile-task` | 2 |
| `allSessions` | 1 | `composer` | 1 | `chatTile-diff` | 2 |
| `projects` | 1 | `settings` | 1 | `chatTile-process` | 1 |
| `artifacts` | 1 | `settingsRail` | 1 | `chatTile-source` | 1 |
| `gitInline` | 2 | `installLog` | 0 — 상자가 `bg-bg`(불투명 토큰)이라 셀 대상 아님. ①이 그 스크롤 상자를 본다 | — | — |

- 선언 경계(추가 — 실측): 같은 실행에서 `settings` dark가 397/380,376 px(0.104%)로 AC16′ 경계를 한 번 넘었다. `--surfaces settings` 단독 2회는 차이 0(가장자리만). 전 표면 연속 실행에서만 난 값이라 판정 결과로 쓰지 않고, 재현 여부는 구현자가 전 표면 실행으로 다시 본다 — 다시 나면 AC16′ 현재 결함이다.
- AC 분모 19 그대로(AC18 → AC18′).

#### §10 변경 — 자리별 oracle 좌표 (D-20~D-27 · EP-14)

verify가 변이 1행마다 이 파일만 돌리면 된다. 디렉토리 단위 oracle은 쓰지 않는다. Electron은 배선 확인 1회만 둔다.

| 이슈 / 자리 | 직접 oracle(파일 · 입력) | 실행 명령 |
|---|---|---|
| D-20·D-21 R7(`check-compositor-rules.mjs` `lacksOpaqueBackground`) | `check-compositor-rules.test.mjs` — `md:overflow-auto lg:bg-bg` red · 템플릿 `` `overflow-auto ${x}` `` red · `` `${x} overflow-auto bg-bg` `` 통과 · 배경 없는 `overflow-auto!`·`!overflow-auto` red(토큰을 못 읽은 overflow는 red — EP-11 fail-closed) | `node --test scripts/check-compositor-rules.test.mjs` |
| D-22 ΔV4 정밀 기준점 `TranscriptViewport.tsx:385`·`:392`(당김 시작) · `:750`·`:1144`(배치 측정 직전) | `TranscriptViewport.anchorCost.test.ts` — 자리마다 그 경로로 가는 입력 1개 뒤 `captureAnchor` 둘째 인자가 `undefined`(정밀). 가벼운 기준점(`null`)이면 실패 | `vitest run <그 파일>` |
| D-23 D-018 화면 항목 14 | `navSections.render.test.ts`(화면 — 발췌·`<mark>` · 작업 폴더 · 빈 상태 2 · 고정 표시 · `divide-y` · 위치 전달) · 신규 `AllSessionsView.focus.test.ts`(고정됨 탭에서 고정 해제 → 탭 초점, `installFakeDom`) · 신규 `useBodySearch.test.ts`(가짜 시계 — 149ms 요청 0 · 150ms 요청 1 · 질의 그대로 전달 · 늦은 응답 폐기 · 질의가 바뀐 뒤 옛 결과 null) | `vitest run <세 파일>` |
| D-24 VP-39 · D-019 재조회 | 신규 `useAllSessions.test.ts` — `allIds`와 `recentIds`를 다른 집합·순서로 채워 목록이 `allIds` 순서 · `recentIds` 변경 → `loadAll` 재호출 1 | `vitest run <그 파일>` |
| D-25 이력 판정식 | 판정식을 `scripts/transcript-history/judge.mjs`로 옮겨 export(`check-transcript-history.mjs`는 import — 같은 판정) · 신규 `scripts/check-transcript-history-judge.test.mjs` — `prevented: true` 휠 · 붙는 프레임 1.5px · 프레임 간 한 칸 + 2px · 총 이동 한 칸 + 2px 어긋남 · `expired`·`reverse` 휠 전 위치를 이벤트 `scrollTop`로 잡으면 어긋나는 기록 → 각각 false, 경계 값은 true | `node --test scripts/check-transcript-history-judge.test.mjs` · 배선은 Electron `check-transcript-history` 1회 |
| D-26 EP-2 연쇄 대체 2 | Claude `Timeline.viewport.test.ts` · OpenCode `Timeline.render.test.ts` — 스크롤 상자 클래스에 `overscroll-y-contain` | `vitest run <두 파일>` |
| D-26 EP-4 ①~⑥·사본 | 신규 `shared/ui/ShimmerText.render.test.ts`(사본 `aria-hidden="true"` · 텍스트 1회 · 사본에 `className` 전달 · `active={false}`면 창 없음) · 신규 `features/chat/components/shimmerSites.render.test.ts`(①~⑤ 자리마다 실행 중 → 창 1 · 완료·오류 → 0) · ⑥ `ConversationStatusLine` 렌더(warn·danger에 `ring-4 ring-current/15`) | `vitest run <그 파일들>` |
| D-27 AC18′ ② | `check-scroll-surface-colors.test.mjs` — `judgeColors(records, floor)`: 하한 그대로 통과 · 한 표면 하한 − 1 실패 · 하한 표에 있는 표면의 기록 없음 실패 | `node --test scripts/check-scroll-surface-colors.test.mjs` · Electron 1회 |
| EP-14 `right-panel/probe.tsx` LoAF 기록 2자리(관찰자 등록 · 항목 변환) | `check-right-panel.test.mjs` — `passesRightPanel`가 `long-task-observation` 행에 `longAnimationFrame` 배열과 항목마다 `scripts[]`(`sourceURL`·`sourceFunctionName`·`invoker`)가 없으면 false. 빈 배열은 통과(장기 작업이 없으면 항목도 없다) | `node --test scripts/check-right-panel.test.mjs` |

- 선택 적대 증거(자리마다 한 항): `lacksOpaqueBackground`의 `startsWith` 항 제거(D-20) · 토큰을 못 읽었을 때 `false` 반환 유지(D-21 — 지금 코드가 이 변이 상태다) · `:385` 둘째 인자 `null`(D-22, 나머지 세 자리 같음) · `useBodySearch` `cancelled` 검사 제거(D-23) · `useAllSessions` `allIds` → `recentIds`(D-24) · 판정식 `prevented` 항 제거(D-25) · `ShimmerText` 사본 `aria-hidden` 제거(D-26) · 하한 표 한 표면 +1(D-27 — 실측 위라 red) · `probe.tsx` `scripts: []`(EP-14).
- verify 5 메타의 Electron 잔여 7행은 위 좌표로 옮긴다: `H-prior-rm`·`H-follow` → D-25 단위 · EP-14 2자리 → `check-right-panel.test.mjs` · EP-5 ⑦ → `check-composer-align`(Electron 17s) · D-030 → `check-list-attach --surfaces list-skills-2001`(14s) · EP-4 ⑭ → `check-indicator-look`(10s).

#### V 변경 (ΔV10)

| Node / Pair | provenance | 증거 |
|---|---|---|
| R-18 · AT-18 (AC18′) | CHANGED | `judgeColors` 하한 입력 · Electron `check-scroll-surface-colors` |
| MD-09 · UT-09 / VP-30′ | CHANGED(M6 alpha·M7 삭제 · 등록 변이 정정) | `check-scroll-surfaces.test.mjs` · `check-scroll-surface-colors.test.mjs` |
| VP-12 · VP-36 | CHANGED(D-29 이관 증거 받음) | 위 이관 표 |
| VP-13 (EP-14) | CHANGED(기록 자리 oracle) | `check-right-panel.test.mjs` |
| VP-15 · VP-15′ | CHANGED(EP-13″) | EP-13″ 5행 |
| 그 밖 V1~ΔV9 pair | INHERITED · REGRESSION | verify 5 §2 |

- 운영 gate: §7-A 그대로 + 이번 변경 산출물의 Electron 1회씩 — `check-scroll-surface-colors` · `check-transcript-history` · `check-right-panel` · `check-composer-align` · `check-list-attach --surfaces list-skills-2001` · `check-indicator-look`.
- 구현 의무(r6): D-20~D-27 · EP-14 판정 · `judgeColors` 하한 · 이력 판정식 분리. 앱 동작 변경은 D-21(검사기)뿐이다.

#### ΔV10 self-review

- `ACTIVE 결정 ↔ AC` 대조: 충돌 0 — D-013(불투명 배경)↔AC16′·AC18′ ② · D-004(renderer 전체)↔AC18′ ③(경계 밖 자리는 R7이 소스 전체를 본다) · D-018·D-019↔D-23·D-24 좌표.
- AC18′ ↔ ΔV6.5 경계: 같은 표면 집합을 말한다(`SURFACES` 28 중 진행 표시 4·대조군 1을 뺀 23 = 하한 표 23행).
- 하한 합 검산: 표 23행 = 3+2+2+1+1+1+1+2 · 2+1+1+1+1+1+1+0 · 1+2+1+2+2+1+1 = 13 + 8 + 10 = 31 — 도구 로그의 표면별 `boxes` 줄(첫 실행분)과 같다.
- 새 열거 항목의 출처: EP-13″(EP-13 원문) · D-29 이관(plan validity) · AC18′(AC18 ↔ ΔV6.5) · EP-14 좌표(§10 좌표 규칙) — 모두 plan 내부 정합.

### 25-J. ΔV11 — verify 6 정정 (D-30 · EP-14 기록 자리의 결정적 oracle)

**판정: PLAN_GAP 1건(D-30)을 닫는다.** [verify 6](verify.md)에 대한 답이다. 창 밖(verify 6회째 뒤)이라 확장 후보 2행(V6-ep14-dur0 · `[overflow:auto]`)은 채택하지 않고 후보 표에 둔다. 새 열거 항목의 출처는 모두 **plan 내부 정합**이다 — ΔV10 §10 EP-14 행은 기록 2자리에 그 자리를 실행하지 않는 좌표를 줬고, 등록 변이 `scripts: []`에 red를 낼 oracle이 gate 실행 집합에 없었다. 제품 동작 변경 0(측정 스크립트만).

#### 설계 턴 실측 (2026-12-01 · Electron 39.8.10 · xvfb)

| 관측 | 명령 | 결과 |
|---|---|---|
| 변경 없는 트리 | `xvfb-run -a node scripts/check-right-panel.mjs` | exit 0 · 두 모드 `durations []`. verify 6 단독 실행은 exit 1(`[89,60,54]`·`[75,64,61]`) — 장기 작업 유무가 실행마다 다르다 |
| 자연 LoAF 항목 | 같은 실행 | 두 모드 각 1건 · invoker `FrameRequestCallback` · `sourceURL ""` · `sourceFunctionName ""` |
| 강제 장기 작업(임시 변경 후 원복 — 관찰자 등록 뒤 rAF 안 120ms 바쁜 루프 1 · `setTimeout(0)` 안 120ms 1) | 같은 명령 | 두 모드 모두 LoAF 2건 · invoker `FrameRequestCallback`·`TimerHandler:setTimeout` · `sourceURL http://127.0.0.1:<port>/probe.js` · 스크립트 duration 120 · `sourceFunctionName ""`(이름 붙은 함수여도) |

- 결론: 자연 장기 작업에 기대는 판정은 결정적이지 않다. 강제 작업은 `invoker`·`sourceURL`로 결정적으로 귀속된다. 함수 이름은 런타임이 비운다(B8).

#### EP-14′ — 기록 seam과 귀속 카나리아 (CHANGED — EP-14 `probe.tsx` 행 대체)

| 자리 | 규칙 |
|---|---|
| `scripts/right-panel/observations.mts` `observeLongFrames(Ctor = PerformanceObserver)` — 신규, `probe.tsx:342-345·460`의 등록·병합을 옮긴다 | `Ctor.supportedEntryTypes`에 `long-animation-frame`이 있으면 관찰자 하나를 만들어 `observe({ type: 'long-animation-frame', buffered: false })`. 없으면 만들지 않고 `take()`는 `[]`. `take()` = 콜백이 받은 항목 뒤에 `takeRecords()` 항목을 이어 `frameRecords`로 바꾼 배열 |
| 같은 파일 `frameRecords(entries)` — 신규, `probe.tsx:463-484` 변환을 옮긴다 | 항목마다 `{ start: startTime, duration, styleAndLayoutStart, scripts: scripts.map(x => ({ invoker, duration, forcedLayout: forcedStyleAndLayoutDuration, sourceURL, sourceFunctionName })) }` — 필드 8개 |
| `probe.tsx` 예산 행 `long-task-observation` | `longAnimationFrame` = 측정 시작에 `observeLongFrames()`로 만든 관찰자의 `take()` · 행에 `capturedAt: performance.now()`(행을 만든 시각) |
| `probe.tsx` 귀속 카나리아 — `measureRightPanel` 끝(artifacts·surfaces 뒤, 예산 행 뒤) | 새 `observeLongFrames()` 관찰자 → `startedAt = performance.now()` → rAF 콜백 안 120ms 바쁜 루프 1 · `setTimeout(0)` 콜백 안 120ms 바쁜 루프 1 → 4프레임 대기 → `{ name: 'frame-canary', startedAt, longAnimationFrame: take(), ok: canaryAttributed(…) }` |
| `observations.mts` `canaryAttributed(frames)` — 신규 | invoker `TimerHandler:setTimeout` 스크립트와 invoker `FrameRequestCallback` 스크립트가 각각 하나 이상이고, 그 스크립트의 `sourceURL`이 `/probe.js`로 끝나며 `duration ≥ 100`이면 true. 하나라도 빠지면 false |
| `check-right-panel.mjs` `requiredMeasurements` · `passesFrameCanary(result)` · `judgeFor(argv)` | `frame-canary`를 필수 측정에 더한다. `passesFrameCanary` = 두 모드 모두 `frame-canary` 행이 있고 node에서 `canaryAttributed`를 다시 계산해 true(probe의 `ok`를 쓰지 않는다) · 두 모드의 `long-task-observation` 행에 `longAnimationFrame` 배열 · `frame-canary.startedAt ≥ long-task-observation.capturedAt`(같은 모드). `judgeFor(argv)`: `--frame-canary`가 있으면 `passesFrameCanary`, 없으면 `passesRightPanel` — `main`의 exit는 그 결과만 따른다 |

- `--frame-canary`는 같은 probe를 같은 방식으로 띄우고 판정만 바꾼다 — AC13 예산 결과와 무관하게 exit가 결정된다. electron-main 인자는 바꾸지 않는다.

#### 선언 경계 (추가)

- **B8** `sourceFunctionName`의 내용은 판정하지 않는다 — 형식(문자열)만 ΔV10 판정이 본다. 설계 턴 실측에서 이름 붙은 강제 작업도 `""`였다.
- **B9** 강제하지 않은 장기 작업의 귀속 내용(빈 `sourceURL` · 스크립트 없는 프레임)은 gate가 판정하지 않는다 — AC13 분해 기록(`evidence/budget/`)의 몫이다.

#### §10 변경 — EP-14′ 자리 목록·oracle (ΔV10 EP-14 기록 행 SUPERSEDED)

- 자리 검색(현재 트리): `rg -n 'long-animation-frame|longAnimationFrame|frameObserver|forcedStyleAndLayoutDuration|sourceFunctionName' app/scripts/right-panel app/scripts/check-right-panel.mjs` → 14줄. `site_census.mjs` 목록 `app/scripts/right-panel/probe.tsx:342-345,460-484` · 제외 `app/scripts/check-right-panel.mjs:74-99`(판정부 `hasFrameAttribution` — ΔV10 EP-14 판정 단위 행이 덮는다) → 미분류 0.
- 구현 뒤 자리는 아래 P1~P6이다. 구현자는 같은 술어에 `observeLongFrames|frameRecords|canaryAttributed|frame-canary|passesFrameCanary|judgeFor|capturedAt|startedAt`를 더해 `site_census.mjs`로 다시 돌려 미분류 0을 적는다.

| 자리 | 규칙 칸 분기 | 직접 oracle(파일 · 입력) |
|---|---|---|
| P1 `observeLongFrames` | 지원 → 관찰자 1 · `observe` 인자 정확히 · 미지원 → 생성 0 · `take()` `[]` · `take()` 병합 순서(콜백 항목 → `takeRecords`) | `check-right-panel.test.mjs` — 가짜 생성자(생성·`observe` 인자 기록, `supportedEntryTypes` 두 값): 지원이면 `observe` 1회 `{ type: 'long-animation-frame', buffered: false }` · 콜백 항목 A와 `takeRecords` 항목 B가 `[A, B]` 순서 · 미지원이면 생성 0 · `[]`. 실행: `gate:xvfb-run -a node scripts/check-right-panel.mjs --frame-canary` |
| P2 `frameRecords` | 필드 8개 | `check-right-panel.test.mjs` — 문자열 3종(서로 다름)·수 5종(서로 다름)을 넣은 항목 2개(스크립트 2개 · 0개) → 출력 필드마다 원천 값과 같음 |
| P3 예산 행 배선 | `longAnimationFrame` = 예산 관찰자 `take()` · `capturedAt` | `gate:… --frame-canary`(두 모드 예산 행에 배열 · `capturedAt` 없으면 red) |
| P4 카나리아 강제 작업 | rAF 작업 · `setTimeout` 작업 · 예산 행 뒤 | `gate:… --frame-canary` — 작업 하나를 지우면 `canaryAttributed` false → red · 카나리아를 예산 행 앞으로 옮기면 `startedAt < capturedAt` → red |
| P5 `canaryAttributed` | `setTimeout` invoker · rAF invoker · `/probe.js` 접미사 · duration ≥ 100 | `check-right-panel.test.mjs` — 둘 다 만족 → true · `setTimeout` 없음 · rAF 없음 · `sourceURL ""` · `…/other.js` · duration 99 → 각각 false · duration 100 → true |
| P6 `passesFrameCanary` · `judgeFor` | 두 모드 · node 재계산 · 예산 행 배열 · 시각 순서 · 인자로 판정 선택 | `check-right-panel.test.mjs` — 두 모드 충족 → true · 한 모드 카나리아 행 없음 → false · probe `ok: true`인데 속성 불충족 → false · 예산 행 `longAnimationFrame` 없음 → false · `startedAt < capturedAt` → false · `judgeFor(['--frame-canary'])` = `passesFrameCanary` · `judgeFor([])` = `passesRightPanel` |

- 선택 적대 증거(자리마다 한 항): P1 `observe` 호출 제거(단위 red · 카나리아 red) · P2 `scripts: []`(ΔV10 등록 변이 이관 — 자리가 `probe.tsx`에서 `frameRecords`로 옮긴다, 단위 red · 카나리아 red) · P2 `sourceURL` ↔ `sourceFunctionName` 맞바꿈(단위 red · 카나리아 red) · P4 `setTimeout` 작업 제거(카나리아 red) · P5 `/probe.js` 접미사 검사 제거(단위 red) · P6 `judgeFor` 분기 뒤집기(단위 red).
- ΔV10 EP-14 행은 판정부(`hasFrameAttribution`, 제외 줄 74-99) 좌표로만 남는다.

#### V 변경 (ΔV11)

| Node / Pair | provenance | 증거 |
|---|---|---|
| MD-14 · UT-14 — LoAF 귀속 기록 seam(`observeLongFrames`·`frameRecords`)과 카나리아 판정(`canaryAttributed`·`passesFrameCanary`·`judgeFor`) | NEW | `check-right-panel.test.mjs` P1·P2·P5·P6 입력 |
| VP-42 MD-14 ↔ UT-14 | REQUIRED · 선택 적대 증거 위 6항 | 같음 |
| R-13 · AT-13 / VP-13 (EP-14′) | CHANGED(기록 자리 oracle) | `gate:xvfb-run -a node scripts/check-right-panel.mjs --frame-canary` exit 0 · P3·P4 |
| 그 밖 V1~ΔV10 pair | INHERITED · REGRESSION | verify 6 §2 좌표 |

- AC 변경 없음 — 분모 19. AC13은 ⚠️ 그대로(예산 재측정은 기본 실행이 본다).
- 운영 gate: §7-A 그대로 + Electron `check-right-panel.mjs --frame-canary` exit 0(결정적 — 필수) · `check-right-panel.mjs` 기본 1회(AC13 ⚠️ 기록, 비차단 — verify 5·6과 같다). 앱 코드 변경 0.
- 구현 의무(r7): P1~P6 · 테스트 · 실측 3회 이상 `--frame-canary` exit 0(결정성 확인).

#### ΔV11 self-review

- `ACTIVE 결정 ↔ AC` 대조: 충돌 0 — D-008(예산 재측정·소유자 분해)↔AC13 그대로. 카나리아는 AC13 행이 끝난 뒤에만 돌아(P4 시각 순서) 예산 값을 바꾸지 않는다.
- D-30 ↔ 정정: 기록 2자리(등록 · 변환)는 P1·P2로 옮겨 단위 실행 구간 안에 들고, 배선(P3)과 런타임 등록은 강제 작업이 있는 결정적 gate(`--frame-canary`)가 실행한다. 등록 변이 `scripts: []`는 두 oracle 모두에서 red다.
- 규칙 칸 ↔ 입력 칸: P1 분기 3 ↔ 입력 3 · P2 필드 8 ↔ 구별 값 8 · P5 조건 4 + 경계 ↔ 입력 7 · P6 분기 6 ↔ 입력 7.
- 새 열거 항목의 출처: EP-14′·P1~P6·B8·B9·MD-14/VP-42 — 모두 D-30(plan 내부 정합). 확장 채택 0.

### 25-K. ΔV12 — verify 7 정정 (D-31 · 카나리아 수집 조건)

**판정: PLAN_GAP 1건(D-31)을 닫는다.** [verify 7](verify.md)과 그 판정 정정(review round 57)에 대한 답이다. 출처는 **현재 결함**(D-31 — 운영 gate “결정적 — 필수”가 부하에서 깨짐)이다. D-32는 round 57 정정으로 확장(후보 표)이라 이 ΔV의 의무가 아니다. 제품 동작 변경 0(측정 스크립트만).

- round 57 ①(창 밖 정정은 좌표·입력·경계로) 적용: 기존 P1 `take()`와 기존 P4 대기 단계의 조건만 고친다. 새 함수·seam·실행 모드·측정 단계는 없어 사용자 확인 대상이 아니다. 구현은 `measureFrameCanary` 안의 반복문으로 하고 새 helper를 만들지 않는다.

#### 설계 턴 실측 (2026-12-02 · Electron 39.8.10 · xvfb · 4코어) — [`plan-dv12/`](plan-dv12/summary.txt)

| 관측 | 명령 | 결과 |
|---|---|---|
| setTimeout LoAF 항목 도착(임시 계측: 프레임마다 `take()`, 상한 5s) | `repeat_under_load.sh -n 4 -o plan-dv12/latency -- xvfb-run -a node scripts/check-right-panel.mjs --frame-canary` | 부하 없음 8행 모두 4프레임째(24~26ms) · 부하 8행 중 2행 5프레임째(40.7·40.8ms) — 고정 4프레임 대기가 경계에 걸려 있었다 |
| r7 코드(고정 4프레임 대기) | 같은 도구 `-n 5 -o plan-dv12/r7-baseline` | **부하 없음 5/5 · 부하 1/5**. 실패 4건 모두 한 모드 카나리아 행에 `TimerHandler:setTimeout` 없음 |
| 제안(모일 때까지 · 상한 2000ms, P1 보관 포함 — 임시 변경 후 원복) | 같은 도구 `-n 5 -o plan-dv12/proposal` | **부하 없음 5/5 · 부하 5/5** · 카나리아 20행 모두 항목 2 · 귀속 참 |

- 함께 찾은 사실: 지금 `take()`는 `takeRecords()`로 꺼낸 항목을 보관하지 않아, 두 번 부르면 앞에서 꺼낸 항목이 사라진다(`observations.mts:127`). 프레임마다 `take()`를 부르는 대기는 이 성질과 함께 쓸 수 없다.

#### EP-14″ — 변경 자리 (CHANGED — EP-14′ P1·P4 행 대체)

| 자리 | 규칙 |
|---|---|
| P1′ `observations.mts` `observeLongFrames(…).take()` | `takeRecords()` 항목을 보관 목록에 더한 뒤 보관 목록 전체(콜백으로 받은 항목 → 꺼낸 순서)를 `frameRecords`로 바꾼 배열을 돌려준다. 여러 번 불러도 앞에서 받거나 꺼낸 항목이 남는다. 지원 판정·`observe` 인자·미지원 `[]`는 EP-14′ 그대로 |
| P4′ `probe.tsx` `measureFrameCanary` 대기 단계 | 강제 작업 두 개(rAF 120ms · `setTimeout(0)` 120ms — EP-14′ 그대로)가 끝난 시각부터, 프레임마다 `take()` 결과에 `canaryAttributed`가 참이면 멈추고, 2000ms가 지나도 참이 아니면 멈춘다. 행의 `longAnimationFrame`은 멈춘 뒤의 `take()`다. `startedAt`·예산 행 뒤 실행·행 필드는 EP-14′ 그대로 |

#### 선언 경계 (추가)

- **B10** 상한 2000ms 뒤에 도착하는 항목은 기다리지 않는다 — 그때 카나리아는 귀속 거짓으로 red다(거짓 통과가 아니라 실패). 설계 턴 최대 관측 41ms.
- **B11** 결정성은 `repeat_under_load.sh` 기본 부하(코어 수만큼 바쁜 루프)로만 잰다 — 디스크·메모리 경합은 판정하지 않는다.

#### §10 변경 — EP-14″ 자리 목록·oracle

- 자리 검색: ΔV11 §10 명령(구현 뒤 술어 포함) 그대로 — 바뀌는 줄은 P1′ `take` 본문과 P4′ 대기 단계다. 구현자는 그 명령을 `site_census.mjs`로 다시 돌려 미분류 0을 적는다.

| 자리 | 규칙 칸 분기 | 직접 oracle(파일 · 입력) |
|---|---|---|
| P1′ | 보관(두 번째 `take()`에도 첫 번째가 꺼낸 항목) · 순서(콜백 → 꺼낸 순) · 이후 콜백 항목 추가 | `check-right-panel.test.mjs` — 콜백 항목 A, 대기 항목 B로 `take()` → `[A, B]` · 다시 `take()` → `[A, B]`(B가 남음) · 콜백 C 뒤 `take()` → `[A, B, C]`. 값은 서로 다른 `startTime` |
| P4′ | 귀속 참 → 멈춤 · 2000ms 경과 → 멈춤 · 기록 = 멈춘 뒤 `take()` | 결정성: `gate:bash .agents/skills/handoff-verify/scripts/repeat_under_load.sh -n 5 -- xvfb-run -a node scripts/check-right-panel.mjs --frame-canary`(app에서) → 부하 없음 5/5 · 부하 5/5. 상한 분기: `setTimeout` 작업 제거(EP-14′ R4) → 2000ms 뒤 멈추고 exit 1 |

- 선택 적대 증거(자리마다 한 항):
  - P4′ **D-31 재현(인용 변이)**: 대기 단계를 r7 코드 `await waitFrames(4)` 한 번으로 되돌림 → 위 도구에서 부하 < 5/5(설계 턴 1/5). 부하 의존 변이라 결과를 `k/5`로 적는다.
  - P4′ 상한 0(반복문을 한 번도 돌지 않음) → `--frame-canary` exit 1(r7 P4-wait · verify 7 V7-take-before-wait와 같은 형태).
  - P1′ 보관 제거(r7 `take()` 본문으로 되돌림) → 단위 red(두 번째 `take()`가 `[A]`).
- P2 · P3 · P5 · P6과 ΔV10 판정부(`hasFrameAttribution`)는 EP-14′ 좌표 그대로(REGRESSION).

#### V 변경 (ΔV12)

| Node / Pair | provenance | 증거 |
|---|---|---|
| MD-14 — `observeLongFrames` `take()` 보관 | CHANGED | VP-42 P1′ 단위 입력 |
| VP-42 MD-14 ↔ UT-14 | REQUIRED · 선택 적대 증거 P1′ 보관 제거 | `check-right-panel.test.mjs` |
| R-13 · AT-13 / VP-13 (EP-14″ P4′) | CHANGED · 선택 적대 증거 P4′ 2항 | `repeat_under_load.sh` 결정성 gate · R4 상한 분기 |
| 그 밖 V1~ΔV11 pair | INHERITED · REGRESSION | verify 6 §2 · verify 7 §2 좌표 |

- AC 변경 없음 — 분모 19. AC13은 ⚠️ 그대로.
- 운영 gate: §7-A 그대로 + **`repeat_under_load.sh -n 5 -- xvfb-run -a node scripts/check-right-panel.mjs --frame-canary` → 부하 없음 5/5 · 부하 5/5**(ΔV11의 단독 `--frame-canary` exit 0을 대체 — 필수) · `check-right-panel.mjs` 기본 1회(AC13 ⚠️ 기록, 비차단). 다른 무거운 gate와 겹쳐 돌리지 않는다. 앱 코드 변경 0.
- 구현 의무(r8): P1′ · P4′ · P1′ 단위 입력 · 위 결정성 gate · 선택 적대 증거 3.

#### ΔV12 self-review

- `ACTIVE 결정 ↔ AC` 대조: 충돌 0 — D-008↔AC13 그대로. 대기는 카나리아 안에서만 바뀌어 예산 행(그 앞에서 끝남)에 닿지 않는다.
- D-31 ↔ 정정: 원인(4프레임 뒤 도착)을 조건 대기로 없앴고, 결정성은 부하 실측으로 확인했다(round 57 ③). P1′은 프레임마다 `take()`를 부르는 대기가 항목을 잃지 않게 하는 전제다.
- 규칙 칸 ↔ 입력 칸: P1′ 분기 3 ↔ 입력 3 · P4′ 분기 3 ↔ 결정성 gate(귀속 참) + R4(상한) + 기록 = 멈춘 뒤 `take()`(gate 행의 프레임).
- 새 열거 항목의 출처: P1′ · P4′ · B10 · B11 — 모두 D-31(현재 결함). round 57 ②에 따라 이 ΔV가 처음 쓴 분기·항의 ⑦ 잠금 공백은 확장이고, 코드의 칸 위반 · 선택 적대 증거 3 · 결정성 gate는 이행이다.

## [구현자 기입] 설계 리뷰 (r1)

- 동의 / 그대로 진행: EP-1·EP-2·EP-3·EP-4·EP-6·EP-7·EP-8·EP-9·EP-11·EP-15·EP-16·EP-17을 plan대로 구현했다.
- 이견 / 현실성 문제: **EP-5 ①(transcript 기준점을 `scrollend`로 옮김)은 기존 0326·0331 계약과 충돌한다.** 옮기자 `TranscriptViewport.prepend.test.ts` 22케이스와 `TranscriptViewport.harness.test.ts` AC22 3케이스가 red가 됐다. 이 계약들은 스크롤 중 배치 변화를 직전 스크롤 프레임의 기준점으로 보정한다고 전제한다. 테스트에 `scrollend`를 더하자 red가 26으로 늘었다 → 되돌리고 `PLAN_GAP`(§20-B 결정 필요).
- ACTIVE Decision과 충돌하는 설계 발견: 위 EP-5 ① ↔ D-003(스크롤 중 측정 0) · 0331 AC6″(글줄 ≤1px).

## [구현자 기입] 강제 지점 전수 (§10 대조) (r1)

| Pair | 계약/필드 | §10이 적은 지점 | 닫은 지점 | 재현 명령 / 관측 · 자리별 oracle 좌표 | 운반 항 · 구별 값 · 관측 | 남긴 곳 |
|---|---|---|---|---|---|---|
| VP-01 | 휠·터치 리스너 passive | EP-1 7 | 7/7(코드) · 좌표 2 | `node scripts/check-compositor-rules.mjs` 기준 트리 red `TranscriptViewport.tsx:1073` → 현재 OK · `TranscriptViewport.history-pull.test.ts` 'never cancels the browser default…' 2분기 | 이력 on·off → 등록 옵션 `{passive:true}` | ②~⑦ 좌표는 정적 R1뿐 — Electron M1 미실행 |
| VP-01 | 휠 기본 동작 취소 제거 | EP-2 2 + overscroll 2 | 4/4(코드) | 같은 테스트 `defaultPrevented` 3입력 false · `rg -c overscroll-y-contain` Timeline 2파일 각 1 | `started`·`consumedPull`·pull | overscroll 좌표(조상 scrollTop 불변) 미실행 |
| VP-02·VP-16·VP-18·VP-22 | 성공 응답 보관 | EP-7 3 | 3/3 | `historyWheelGate.test.ts` H3·H4·H6 · `history-search.test.ts` '0335 EP-7 …' H3/H5·H7·H8 | 휠 중 성공·실패·세션 전환 | `readSearchEdge`(①) 전용 store 테스트 없음 · Electron `pullMomentum`·`pullSwitch` 미작성 |
| VP-03·VP-31 | 레이어 강제 | EP-3 3 | 3/3 | R2·R4 기준 트리 red 3 → 현재 0 · `ComposerDecorationLayer.test.ts` will-change 부재·timeline 존재 | — | 행 `style.top` 단위 단언 · M2 미실행 |
| VP-05·VP-06·VP-29 | 연속 애니메이션 | EP-4 14 | 14/14(코드) | R3 기준 트리 red 5 → 0 · `statusLine.render.test.ts` 26 · `sparkCss.test.ts` 15 · `measure-spinner-perf.test.mjs` 21 | 마크 5 루트 svg | ShimmerText 전용 렌더 테스트 · M5 · `look` 미실행 |
| VP-07·VP-25~28 | 스크롤 핸들러 | EP-5 7 | 6/7 | `ScrollController.interaction.test.ts` 'measures the row anchor only at scrollend…'(③) | scroll 20회 → 측정 0 · scrollend 1 | **①(PLAN_GAP)** · ②④⑤⑥ 전용 단위 테스트 없음 |
| VP-07 | 조상 탐색 조건 | EP-6 3 | 3/3(코드) | 기존 transcript·OpenCode 스위트 green | — | `getComputedStyle` 호출 수 단언 없음 |
| VP-09·VP-17·VP-19·VP-23 | hover 멈춤 | EP-8 3 | 3/3 | `scrollHoverPause.test.ts` V1·V2·V3·V4·V5·V7 · uninstall | 버튼 · 중첩 | V6(클릭) · Electron S4·S13 · 선택 회귀 미실행 |
| VP-10 | Rail | EP-9 1 | 1/1(코드) | — | — | 렌더 테스트·S11 없음 |
| VP-32 | 스크롤 상자 배경 | EP-15 76(+Rail 1) | 77/77 | R7 기준 트리 red 63 → 현재 0(예외 2 등록) · Electron 실측: 실제 `Sidebar` `RepaintsOnScroll` 0 · RasterTask 6(기준 314) | 표면별 `--scroll-surface` | M6·M7·캡처 동일성 미실행 |
| VP-33·VP-35·VP-37 | 점진 렌더 | EP-16 7 | 7/7(코드) | `progressiveRows.test.ts` 4 · 가상 테스트 4파일을 상한+1 입력으로 유지(green) | 50·51·상한·상한+1 | IO 즉시 붙이기·선택 보존 테스트 · Electron 미실행 |
| VP-38~41 | Nav 50·모든 대화 | EP-17 6 | 6/6(코드) | `navSections.render.test.ts` 0·50·51·300 · 빈 상태 | 행 수·버튼 | 라우터 이동·페이지 순서(SSR 한계) 테스트 없음 |
| VP-12·VP-21·VP-24·VP-36 | 정적 게이트 | EP-11 | 완료 | `check-compositor-rules.test.mjs` 7 · `ci.yml` 단계 · 기준 트리 red 집합 = §10 자리 + 목록 밖 1(아래) | 규칙별 양·음 | — |

- §10 자리 목록 밖에서 본 운반 자리: `shared/ui/tooltipController.ts:119` — `HIDE_EVENTS`(wheel 포함)를 반복문 변수로 document에 capture만 주고 등록(passive 미지정). EP-1 검색은 리터럴 이벤트만 잡아 빠졌다. **선조치**: `{ capture: true, passive: true }`로 바꿨다(처리기는 `preventDefault`를 부르지 않는다). → 분류: 목록 미고정(EP-1 술어가 리터럴로 좁음) — 설계자 확인 대상.
- 직전 verify 고장 이력의 `못 잡음` 행: 해당 없음(verify 전).

| Pair | requiredness | 자기 상태 | 직접 oracle 좌표 | 선택된 적대 증거 결과 |
|---|---|---|---|---|
| VP-12·VP-24 | REQUIRED | SELF_PASS | `check-compositor-rules.test.mjs` 7 | 규칙별 red 입력 · `ALLOWED` 개수 증감 2 → red |
| VP-22·VP-23 | REQUIRED | SELF_PASS | 위 단위 테스트 | not selected |
| 나머지 pair | REQUIRED/REGRESSION | SELF_BLOCKED | Electron 판정 도구(EP-12) 미작성 · sweep 미실행 | 미실행 |

## [구현자 기입] 이번 라운드 수정의 잠금 (r1)

| 심은 결함 | 출처 | 이전 라운드 결과 | 실패한 테스트 / 케이스 수 | 결과 |
|---|---|---|---|---|
| 기준 트리 `17377100` 전체(변경 전 코드) | 구조 oracle 민감도 — 정적 게이트 | 최초 | `check-compositor-rules` R1 2 · R2 2 · R3 5 · R4 1 · R7 63 | 잠김(§10 자리와 일치 + 목록 밖 1) |
| EP-5 ① `scrollend` 캡처 | 설계 시도 | 최초 | prepend 22 · harness 3 | **되돌림 — PLAN_GAP** |

- 분모 검산: `선택 증거 2 · 인용 변이 0 · 새 oracle 1 · sweep 0 = 표 행 2` — **sweep 0/N(미실행)**. EP별 기본 변이 sweep은 r1.2에서 돌린다.
- 덮개 회귀: 해당 없음(verify 전).

## [구현자 기입] Product/UX 파생 검토 (r1)

| 질문 | 판정 | 후속 |
|---|---|---|
| 새로 만든 사용자 대면 문구·상태에 소비자가 있는가 | 있음 — `sidebar.recentsMore`(Nav 버튼) · `nav.sessions`·`nav.sessionsBreadcrumb`(페이지 제목·헤더 경로 `routes.ts`) | — |
| seam을 만들려고 production을 재배치했다면 정리 코드가 보던 변수가 여전히 그 스코프에 있는가 | `readPrevious` 적용부를 함수로 뺐다 — 지연 적용의 예외는 같은 promise 사슬의 기존 `.catch`가 받는다(오류 보고 자리 개수 보존: `reportSites.registry.test.ts` green) | — |
| 이번에 만든 실패 경로가 Part I 상태 전이표의 어느 행인가 | 휠 중 실패 = H7(즉시) · 보관 중 세션 전환 = H8(폐기) | — |
| 실패가 화면에서 “아무 일도 안 일어남”으로 보이지 않는가 | 보관 중에는 `beforeState: 'loading'`이 유지되어 스피너가 남는다 | — |
| 늦게 도착한 응답이 화면을 되돌리지 않는가 | 보관 응답은 세대·`entry.history` 동일성 검사를 그대로 지난다 | — |

## [구현자 기입] 놓친 잠재 문제 + 대응 (r1)

| # | 문제 | 대응 | 근거 |
|---|---|---|---|
| 1 | EP-5 ① 기준점 지연 캡처가 0326·0331 보정 계약과 충돌 | 📝 plan 수정 제안 — 선택지: (a) 스크롤 중 캡처를 유지하되 hit test 없는 경량 캡처로 바꾼다 (b) B5 경계를 “스크롤 중 위쪽 배치 변화”까지 넓히고 기존 계약을 정정한다 | 위 설계 리뷰 |
| 2 | EP-1 목록이 반복문 변수로 등록한 리스너를 놓침 | ✅ 선조치(`tooltipController.ts`) + 📝 EP-1 술어 보강 제안 | 정적 게이트 R1이 잡았다 |
| 3 | Claude Work·OpenCode 화면의 `scroll-surface` 색이 하네스 표면과 같은지 화면 캡처로 확인하지 않았다 | ⚠️ 보고 — AC16 캡처 동일성은 r1.2 | — |
| 4 | 기존 oracle 기대값을 EP-13 표 밖에서 바꿨다: `ScrollController.interaction.test.ts`(행 앵커 측정 시점) · `TurnOutputCards.test.ts`·`TranscriptView.harness.test.ts`(스피너 표지) · 가상 키 테스트 4파일(입력 51 → 상한+1) · `measure-spinner-perf.test.mjs` | 📝 EP-13 추가 행 제안 — 각각 D-014·EP-4·EP-5 ③의 직접 결과 | 각 테스트 주석 `0335` |

| 5 | **사용자 실측(2026-11-30)**: 앱 전체 화면에 main-thread scroll repaint 표시. `body { overflow: hidden }`이 뷰포트로 전파돼 뷰포트가 스크롤 상자가 됐다 | ✅ 선조치(사용자 검증 변경 반영) — `body`의 `overflow` 제거 · `#root { overflow: clip }` 추가(`app.css`). 정적 게이트 R8(`html`·`body`의 `overflow` 금지) 추가 · 이전 `app.css:19` red 확인 | Electron 39 실측: 이전 문서 스크롤 높이 3000/창 573·프로그램 스크롤 100px 이동 → 변경 후 573/573·이동 0. body 직속 포털 3곳은 `fixed` |
| 6 | **ΔV3 D-020 구현(2026-11-30)** — 휠 도중 도착한 이전 대화를 바로 붙임 | ✅ `historyWheelGate`(+test) 삭제 · `chatStore.ts` `readPrevious`/`readSearchEdge`·`useHistoryControls.ts` 를 관문 이전(`9798542`) 코드로 복원 · `history-search.test.ts` ‘0335 D-020’ 3케이스(H3′ 즉시 반영 · H7 실패 즉시 · H8′ 지각 응답 폐기) | Electron `check-transcript-history.mjs` `inertia` 3화면×5: 붙는 프레임 글줄 −0.27~−0.39px, 이후 프레임마다 글줄 이동 = 스크롤 이동(불일치 0.00px), 남은 관성 224px 이어짐, 요청 1·스피너 0 → R-02′ 충족. 같은 스크립트를 직전 커밋(`7c5fddd`)에서 돌린 값과 전 시나리오 비교 — 변화는 1px 미만 잡음뿐. 실패 180 은 두 빌드 동일(스크립트의 `prevented` 술어가 D-001 passive 이전 계약 — r1.2 도구 갱신 몫). 이 하네스는 `useHistoryControls` 를 띄우지 않아 직전 빌드에서도 보관이 걸리지 않았다(`inertia` 동일 223.7) — 보관 제거 자체는 store 테스트가 잠근다 |
| 7 | **ΔV4 D-021 구현(2026-11-30)** — EP-5 ① (a) | ✅ `TranscriptViewport.tsx` 스크롤 핸들러 → `captureRestingAnchor(el, 'light')`(`captureAnchor(el, null)` — hit test 없음) · 신규 `scrollend` 핸들러 → 정밀 기준점 · 기존 정밀 자리(검색 진입·당김·배치 측정) 유지. 테스트: `TranscriptViewport.anchorCost.test.ts`(스크롤 = 가벼움, `scrollend` = 정밀, 다음 스크롤 = 가벼움) · `anchor.test.ts` ‘0335 D-021’(null → hit test 0 · 생략 → hit test) · `viewportMount.testfixture.ts` 에 `scrollEnd()` 추가 · `TranscriptViewport.prepend.test.ts` 공통 준비에 `scrollend` 1회 추가(쉬는 독자는 브라우저가 `scrollend` 를 보낸다 — 기대값 불변) | 지난번(r1 `scrollend` 전용 캡처) 25 red → 이번 1 red(`character` — 선언 경계: 조각 안 글자 이동) → 실제 순서(`scroll`→`scrollend`)로 입력을 맞춰 0. Electron `check-transcript-history.mjs` 직전 커밋 대비 변화 3항목 모두 ≤0.2px · `inertia` 프레임 불일치 0 · 실패 180 동일(구 술어). 스크롤 중 hit test 횟수 Electron 실측은 r1.2 M4 |
| 8 | **ΔV5 D-022 구현(2026-11-30)** — 휠 중 hover 복원 | ✅ `AppLayout.tsx` 를 설치 이전(`9798542`) 코드로 복원 · `app.css` `[data-scroll-active] > *` 규칙 삭제 · `shared/ui/scroll/scrollHoverPause.ts`(+test) 삭제 | `rg "scrollHoverPause|data-scroll-active" app/src app/scripts` 0 · typecheck·lint·renderer vitest 5,013·정적 게이트·빌드 통과. 휠 중 hover Paint 증가(조사 실측 8회 6 → 16)는 R-08′ 허용 귀속으로 이동 |
| 9 | **ΔV6 r1.2 구현(2026-11-30)** — 표면 판정 도구 · 이력 검사 갱신 | ✅ 신규 `scripts/check-scroll-surfaces.mjs` · `scroll-surfaces/{probe.tsx, electron-main.mjs, judge.mjs, expected.mjs}` · `check-scroll-surfaces.test.mjs`(K1~K5 분기·자동 귀속·대조군 바닥·등록 일치/불일치/낡은 등록·커버리지 9건). `check-transcript-history.mjs` 술어 갱신(§25) · `transcript-history/probe.tsx` 중첩 상자 생성 뒤 2프레임 대기(passive 휠은 컴포지터 레이어 트리로 hit test — 막 만든 상자는 한 커밋 늦을 수 있다; 15회 중 1~2회 바깥 상자로 가던 것) | 표면 13개 전부 `violation` 0 — transcript 3종은 행 마운트만 `expected-main`, 나머지 `compositor`, `EXPECTED_MAIN` 비어 있음 · canary K1~K5 전부 검출 · 이력 검사 180 → 0 실패(2회 연속) · 트리아지 중 찾은 측정 결함 2건(프레임 이벤트 이름 `BeginMainThreadFrame` 누락으로 Paint 가 한 칸에 몰림 · 이전 표면 커서 위치의 hover 전환이 trace 에 섞임)은 도구에서 고쳤다 · 미측정 S6~S11(워커·IPC 픽스처 필요) |
| 10 | **ΔV6.2 구현(2026-11-30)** — 남은 표면 6개 · D-024 | ✅ `scroll-surfaces/probe.tsx` 에 S6~S11(7표면) · 측정 상자 선택자 · 워커 내용 대기 · 페이지 오류 기록(`consoleErrors`) · 반복 패스 래스터 · 래스터한 레이어 이름(`paintedLayers`) · `OO_PROBE_EVAL` 반환값(`evalResult`). `PlanTileContent.tsx` `[scrollbar-gutter:stable]`·`overflow-y-auto` → `overflow-y-scroll`. `check-compositor-rules.mjs` R9 + 테스트 | 20표면 전부 violation 0(7 = 행 마운트만 `expected-main`) · canary 7 검출 · 계획 패널 32.8 → 정상(트리아지: 내용 교체·크기·배경·링크·패딩·래퍼 무관, 대조 상자에 `scrollbar-gutter` 만 더해 0.5 → 32.6 재현, `overflow-y: scroll` 0.5) · `check-visible-views.mjs` 의 Git 시간 초과는 `9798542` 에서도 같아 후보 표로 이관 |
| 11 | **ΔV6.3 구현(2026-11-30)** — `look` · D-025 · D-026 | ✅ 신규 `scripts/check-indicator-look.mjs` · `indicator-look/{fixture.mjs, electron-main.mjs, judge.mjs}` · `check-indicator-look.test.mjs`(4). `app.css` 광택 창 4×·반복 마스크·0.8초 · `ShimmerText.tsx` `inset-y-0` · `SparkSpinner.tsx` 감싸개 `block` | 판정 16행 전부 통과: 광택 띠 중심 249.3/249.6px(4위상) · 경고등 7/7px(6위상) · 스피너 98.69~100%(5위상) · 감속 모션 100%. 고치기 전: 광택 띠 중심 39.5~458px vs 246~249(주기 1.6s vs 0.8s) · 스피너 92~96%(약 2px 위). 트리아지 중 도구 결함 2건(첫 CDP 에뮬레이션이 빈 페이지에서 멈춤 · 남은 Xvfb 잠금)은 도구에서 고쳤다 |
| 12 | **ΔV6.4 구현(2026-11-30)** — AC16 | ✅ 신규 `scripts/check-scroll-surface-colors.mjs` · `scroll-surfaces/colors-main.mjs` · `check-scroll-surface-colors.test.mjs`(4). `scroll-surfaces/probe.tsx` 에 `chatTile`·`chatTile-{plan,subagent,task,diff,process,source}` 표면 · `__surfaceBoxes`·`__transparent` · 전사 화면 이름 판정 정정(`chatTile-plan` 을 전사로 읽던 결함) | 22표면 중 21표면 · 상자 60개 · light·dark: 동일 36 · 가장자리 안티에일리어싱만 24(≤55px·≤6단계) · 차이 0 · 감도: 표면 색 2% 어둡게 → 상자 4개 전부 red(74~99% 화소). `installLog` 는 원래 `bg-bg` 라 대상 상자 없음 |

### 설계 대비 명시적 차이

- 스크롤 상자 배경은 자리마다 토큰을 고르지 않고 `--scroll-surface` 변수(불투명 표면 클래스가 자신을 게시)와 `scroll-surface` 유틸로 칠한다. 우측 패널 공용 컴포넌트가 Claude(`bg-panel`)·OpenCode(`bg-oc-surface`) 타일 둘 다에 들어가기 때문이다.

| 축 | 대체물에만 있는 실패 모드 | 재확인한 AC·§10 행 / 관측 |
|---|---|---|
| 만료 | 해당 없음 — 정적 CSS 변수 | — |
| 공유 | 가장 가까운 등록 표면이 실제로 보이는 색과 다르면(반투명 덮개) 색이 갈린다 | AC16 캡처 동일성 — r1.2 |
| 재진입 | 해당 없음 | — |
| 다른 무효화 축 | 새 표면 토큰이 등록 목록에 없으면 바깥 표면 색으로 칠한다 | R7은 클래스만 본다 — 등록 목록 검사는 r1.2 |

## [구현자 기입] 구현 보고 (r1)

| 항목 | 내용 |
|---|---|
| 변경 파일 | renderer 89 · scripts 4 · `ci.yml` · `app/AGENTS.md` (신규 12 포함) |
| 실행 명령 | 가드 6종 · `npm run lint` · `npm run typecheck` · `./node_modules/.bin/vitest run` · `node --test scripts/*.test.mjs` · `npx electron-vite build` · `smoke-preload` · `smoke-hosts` · Electron Sidebar 실측 |
| 관측한 게이트 산출 | 가드 6종 exit 0(`compositor-rules` 발견 2·허용 2) · lint 0 error·15 warning · typecheck 0 · vitest 1,177파일 중 실패 1파일·8케이스(`claude-input.cli.integration` — 실제 Claude CLI 필요, 0331 기준선 8과 같은 서명) · `node --test` 1,237/1,237 · smoke-preload OK · smoke-hosts OK. SQLite 바인딩 없는 첫 실행의 436 실패는 변경 전 트리와 차집합 ∅(양방향)였고, `npm rebuild better-sqlite3` 뒤 8로 줄었다 |
| 추가·수정 테스트의 subtree 규칙 | 테스트 파일 14 · 시간 예산 가드 green(`check-test-budgets` 18 suites ok) · io 신호 없음(unit 풀) |
| V-pair 자기확인 | SELF_PASS 4 / SELF_BLOCKED 나머지 |
| 강제 지점 전수 | 코드 반영 EP 13/14(EP-5 ① 제외) · 자리별 직접 좌표는 일부(위 표 `남긴 곳`) |
| AC 자기보고 | AC12만 충족(✅). AC1~AC6·AC8~AC11·AC14·AC16·AC17·AC19·AC20은 코드 반영·일부 단위 증거(⚠️). AC7(EP-5 ① PLAN_GAP)·AC13(재측정 미실행)·AC15(Electron 회귀 미실행)·AC18(표면 판정 도구 미작성) ❌ |
| 합계 검산 | `✅ 1 · ⚠️ 15 · ❌ 4 = 총 20` |
| 블로커 / 역질문 | EP-5 ① 결정(위 #1) · EP-12 `check-scroll-surfaces.mjs`·`pullMomentum`·`look`·EP-14 재측정은 r1.2 |
| 대상 커밋 | `(r1 구현 — 좌표는 INDEX)` |

## [구현자 기입] Review Signals — 사실만 (r1)

- 이번에 닫은 불변식이 이전 라운드와 같은 축인가: 해당 없음(첫 구현).
- 그것을 막았어야 할 plan 지침·AC가 있었는가: EP-1 자리 검색의 술어가 이벤트 이름 리터럴이라 반복문 등록을 놓쳤다. EP-5 ①은 기존 0326·0331 계약과의 충돌을 plan이 조사하지 않았다.
- 반복해서 부딪히는 환경 한계: `npm ci --ignore-scripts`라 SQLite 바인딩이 없었다 — `npm rebuild better-sqlite3`로 해소.
- 현재 라운드·impl 턴: `r1`(부분).

## [구현자 기입] 설계 리뷰 (r1.2)

- 설계 판단: AC17 판정 도구가 D-014 점진 렌더의 두 결함을 찾았다(D-029) — 유휴 조각이 산술만 반복해 한 커밋에 전 행을 붙였고(장기 작업 최대 1,014ms), 커밋마다 붙은 행 전부를 다시 렌더했다. 기존 가상 목록은 소유자 ref 가 늦게 붙으면 행 0개(D-030).
- 상한 2,000 은 사용자 결정 D-028 로 유지 — 테마 전환 장기 작업(2,000행 0.4~1.2초)은 정보로만 출력한다.
- 사용자 제안(2026-11-30, **결정 대기**): 목록을 500행씩 붙이고 끝에서 스피너 후 다음 500행. D-014·AC17 변경이라 이 턴은 반영하지 않았다.

## [구현자 기입] 강제 지점 전수 (§10 대조) (r1.2)

| Pair | 계약/필드 | §10이 적은 지점 | 닫은 지점 | 재현 명령 / 관측 · 자리별 oracle 좌표 | 운반 항 · 구별 값 · 관측 | 남긴 곳 |
|---|---|---|---|---|---|---|
| VP-33·VP-35·VP-37 | 점진 렌더(D-014·D-029) | EP-16 7 + 블록 1 | 8/8 | `progressiveRows.test.ts` 4 · `check-list-attach.mjs` 18표면(6종×300·2,000·2,001) | 덩어리 크기 실측(`chunkRows`) · memo 블록 · 첫 커밋 30 | AC17 ② 2,000행 산발 50~65ms(아래) |
| VP-38~41 | Nav 더 보기 · `/sessions` | EP-17 6 | 6/6 | `useSidebarSlots.test.ts` ‘recents end with a native show-all button…’ · `routes.test.ts` ‘0335 AC19’ · `navSections.render.test.ts` ΔV2 | `onShowAll` → `/sessions` · `<button type=button>` | — |
| VP-13 | 예산 재측정·귀속 | EP-14 3 | 3/3 | `attribute.test.mjs` 3 · 0331·0332 판정 도구 `ok:true` · 귀속률 1(1,318건) | LoAF `sourceURL`·`sourceFunctionName` | 번들 축소로 함수 이름 `nE`·`lA` |
| VP-08 | 표면 판정 K1~K5 | EP-12 | 완료 | `check-scroll-surfaces.mjs` 28표면 exit 0(리베이스 뒤) · `check-scroll-surfaces.test.mjs` 12 | 등록부 1(`chatTile-*` 손잡이) | — |
| VP-30 | D-030 소유자 연결 | 1 | 1/1 | `check-list-attach.mjs --surfaces list-skills-2001` 첫 행 34 | 변이 시 0 | 단위 좌표 없음(Electron 전용) |

- §10 자리 목록 밖에서 본 운반 자리: `useVirtualRows.ts` 의 스크롤 요소 조회(D-030) — 선조치.

| Pair | requiredness | 자기 상태 | 직접 oracle 좌표 | 선택된 적대 증거 결과 |
|---|---|---|---|---|
| VP-08·VP-12·VP-13·VP-24·VP-30 | REQUIRED | SELF_PASS | 위 표 | 판정부 변이 13 red · R1·R4 변이 red |
| VP-33·VP-35·VP-37 | REQUIRED | SELF_BLOCKED | `check-list-attach.mjs` | AC17 ② 산발 장기 작업 |
| VP-38~41 | REQUIRED | SELF_PASS | 위 표 | not selected |

## [구현자 기입] 이번 라운드 수정의 잠금 (r1.2)

| 심은 결함 | 출처 | 이전 라운드 결과 | 실패한 테스트 / 케이스 수 | 결과 |
|---|---|---|---|---|
| 판정부 K1~K5·등록부·빈 trace·K2 허용 변이 7 | VP-08 | 최초 | `check-scroll-surfaces.test.mjs` 1~3 | 잠김 7/7 |
| AC17 판정 5항목 각각 `true` 고정 | 새 oracle | 최초 | `check-list-attach.test.mjs` 1 | 잠김 5/5 |
| 귀속률이 소유자·사유 없는 행을 셈 | VP-13 | 최초(첫 시도 못 잡음 → 테스트 추가) | `attribute.test.mjs` 1 | 잠김 |
| 휠 리스너 `passive:false` (`TranscriptViewport.tsx:1089`) | VP-01 | r1 | `check-compositor-rules` R1 | 잠김 |
| `directDomUpdatesMode` 제거 | VP-03 | r1 | R4 | 잠김 |
| 한 조각에 전 행 · 실측 무시(최대 덩어리 고정) | D-029 | 최초 | `progressiveRows.test.ts` 1 · 1 | 잠김 2/2 |
| memo 블록 제거 | D-029 | 최초 | `check-list-attach` 2,000행 장기 작업 175·526ms | 잠김(Electron) |
| 소유자 재연결 effect 제거 | D-030 | 최초 | `list-skills-2001` 첫 행 0 | 잠김(Electron) |

- 분모 검산: `선택 증거 2 · 인용 변이 0 · 새 oracle 3 · sweep 13 = 표 행 8`(판정부 변이 묶음 행 포함 18건). sweep 13/13 — 돌리지 못한 항목: VP-06(광택 방향 뒤집기 → `look`) Electron 변이는 r1.2 에서 재실행하지 않았다.
- 덮개 회귀: 해당 없음(verify 전).

## [구현자 기입] Product/UX 파생 검토 (r1.2)

| 질문 | 판정 | 후속 |
|---|---|---|
| 새 사용자 대면 문구 | 없음 | — |
| 점진 렌더 중 사용자가 끝까지 스크롤하면 | 자리(spacer)가 남은 행 높이를 잡고, 닿으면 그 프레임에 다음 덩어리를 붙인다(B8) | 500행 단위 제안은 결정 대기 |
| 테마 전환 | 2,000행 목록에서 1회 0.4~1.2초 멈춤(D-028 알려진 비용) | — |
| 실패가 “아무 일도 안 일어남”으로 보이는가 | 스킬 2,001개 목록이 빈 화면이던 결함(D-030)을 고쳤다 | — |

## [구현자 기입] 놓친 잠재 문제 + 대응 (r1.2)

| # | 문제 | 대응 | 근거 |
|---|---|---|---|
| 13 | 점진 렌더가 한 커밋에 전 행을 붙임 · 커밋마다 전 행 재렌더 | ✅ 선조치(D-029) — 조각마다 덩어리 1개, 크기는 직전 render+commit 실측(예산 12ms · 5~100행), 50행 memo 블록, 첫 커밋 30행 | `check-list-attach` 2,000행 장기 작업 최대 1,014ms → 0~65ms |
| 14 | 가상 목록이 소유자 ref 지연 시 행 0개 | ✅ 선조치(D-030) | `list-skills-2001` 첫 행 0 → 34 |
| 15 | AC17 ② — 2,000행 점진 중 산발 50~65ms(실행마다 0~10건, 300행 0) | ⚠️ 보고 — 덩어리 비용은 12ms 안이고 같은 행에서 재현되지 않는다. 원인(GC·래스터 추정) 미확인 | 위 측정 3회 |
| 16 | 스트리밍 50,001자 워커 결과 없음(42건) · Git 5,001줄 첫 행 없음 | 비귀속 — `9798542` 동일 실패. INDEX 후보 2행 | 기준 트리 실행 |
| 17 | 리베이스로 들어온 0332 ΔV6 r1.4 위 우측 패널: 1회 287ms(`reading-position`, 워커 `MessagePort.onmessage`) | 비귀속 — 재실행 2회 재현 안 됨(66·56ms / 54ms) | `check-right-panel` 3회 |

### 설계 대비 명시적 차이

- D-014 “덩어리로 붙인다”를 고정 100행 대신 실측 크기 덩어리 + memo 블록으로 구현했다(D-029).

| 축 | 대체물에만 있는 실패 모드 | 재확인한 AC·§10 행 / 관측 |
|---|---|---|
| 만료 | 해당 없음 | — |
| 공유 | memo 블록은 `renderRow` 참조가 바뀌면 전 블록을 다시 그린다(부모 리렌더) | AC17 ③ 휠 중 행 변화 0 — 부모 리렌더 없음 |
| 재진입 | 덩어리 실측이 다른 작업에 부풀면 덩어리가 작아져 붙이는 시간이 늘어난다 | 2,000행 붙임 0~1.7초 |
| 다른 무효화 축 | 해당 없음 | — |

## [구현자 기입] 구현 보고 (r1.2)

| 항목 | 내용 |
|---|---|
| 변경 파일 | renderer(virtual 5 · sessions 1 · 테스트 3) · scripts(판정 도구 6 + probe 3) · `app/AGENTS.md` · plan · INDEX · `evidence/budget/` |
| 실행 명령 | 가드 6종 · `npm run lint` · `npm run typecheck` · `./node_modules/.bin/vitest run` · `node --test scripts/*.test.mjs` · `npx electron-vite build` · `smoke-hosts` · `smoke-preload` · Electron 검사 11종 · 기준 트리 `--perf`·스트리밍 |
| 관측한 게이트 산출 | 가드 6 통과(`compositor-rules` 발견 4·허용 4) · lint 0 error·19 warning · typecheck 0 · vitest 1,198파일 중 실패 3파일·10케이스 → `claude-input.cli.integration` 8(실제 CLI 필요, 기준선) · `test-environment.hostile` 1(내부 `discovery-cache` 간헐 — 단독 8/8 통과) · `navSections` 1(이 턴 수정 → 32/32) · `node --test` 1,264/1,264 · 빌드·스모크 통과 |
| Electron | 리베이스 뒤: 스크롤 표면 28 exit 0 · 배경색 82상자 차이 0 · 이력 0 · 선택 0 · 오른쪽 패널(예산 행 제외 판정 `ok:true`) · 목록 18 중 16 통과(2,000행 2종 산발 장기 작업) · 그 전: 모양·컴포저·Rail 통과 |
| 추가·수정 테스트의 subtree 규칙 | 테스트 파일 6(`check-list-attach.test.mjs` · `attribute.test.mjs` · `progressiveRows.test.ts` · `useSidebarSlots.test.ts` · `routes.test.ts` · `navSections.render.test.ts`) · `check-test-budgets` 통과 · 시간 값 없음 · unit 풀 |
| V-pair 자기확인 | SELF_PASS 5 · SELF_BLOCKED 1(VP-33·35·37) |
| AC 자기보고 | ✅ AC1′·AC2′·AC3·AC4·AC5·AC6·AC7′·AC8′·AC10·AC12·AC13·AC16′·AC18·AC19·AC21 · ⚠️ AC11(단위만 — Electron 미측정) · AC14(Windows 사람 실기) · AC15(스트리밍·Git 기준선 동일 실패) · AC17(② 2,000행 산발) · 대체됨 AC9(D-022) · AC20(AC21) |
| 합계 검산 | `✅ 15 · ⚠️ 4 · ❌ 0 = 총 19`(분모 변경: r1 20 → 대체 2 제외·AC21 추가 = 19) |
| 블로커 / 역질문 | 목록 500행 단위 방식(사용자 제안) 결정 · 경고등 펄스 그리는 순서(헤일로 아래 → 위) 선택 |
| 대상 커밋 | `(r1.2 구현 — 좌표는 INDEX)` |

## [구현자 기입] Review Signals — 사실만 (r1.2)

- 이번에 닫은 불변식이 이전 라운드와 같은 축인가: 아니다 — 점진 렌더(D-029)는 r1 에서 단위 테스트만 있었고 Electron 판정이 처음 돌았다.
- 막았어야 할 plan 지침·AC: `nextRendered` 단위 테스트가 마감 시간 산술만 단언해 “한 커밋에 전 행” 결과를 통과시켰다.
- 반복 환경 한계: 컨테이너 소프트웨어 렌더라 장기 작업 수치가 실행마다 흔들리고 다른 환경 기준선과 직접 비교할 수 없다(같은 환경 기준 트리 재측정으로 대조).
- 현재 라운드·impl 턴: `r1.2`.

## [구현자 기입] 설계 리뷰 (r1.3 — ΔV7)

- ΔV7(D-031~D-034)을 계약대로 구현했다. 상한 이하 목록은 첫 500행만 붙이고, 끝 행(`PageEdge`)이 보이면(`IntersectionObserver`, 여유 1,500px) 다음 페이지를 붙인다 — 스크롤 리스너 0.
- 구현 중 찾은 것: 페이지를 늘릴 때 `rows` 조각이 새 배열이라 memo 블록 전부가 다시 렌더됐다(경계 @500·@1000 장기 작업 96~226ms) → 블록은 원본 배열을 받는다. 덩어리 비용에 다음 프레임 렌더링 단계를 더했다(`MessageChannel` — `setTimeout` 은 지연이 끼어 덩어리가 1행으로 줄었다).

## [구현자 기입] 강제 지점 전수 (§10 대조) (r1.3)

| Pair | 계약/필드 | §10이 적은 지점 | 닫은 지점 | 재현 명령 / 관측 · 자리별 oracle 좌표 | 운반 항 · 구별 값 · 관측 | 남긴 곳 |
|---|---|---|---|---|---|---|
| MD-33′↔UT-33′ | 페이징 상태 기계 | `pagedRows.ts` 1 | 1/1 | `pagedRows.test.ts` 6 · `usePagedRows.test.ts` 5(비동기 원천·재시도·늦은 응답·키 교체·배열 원천) | 500·1,200·짧은 페이지·`before` 700 | — |
| AR-33′↔IT-33′ | 목록 → 페이징 → 끝 행 | `VirtualCatalogList.tsx` 1 · `SidebarRows.tsx` 1 | 2/2 | `check-list-attach.mjs` 18/18 두 번(장기 작업 0 · 1,200행 `pages [1000,1200]` · edge loads 2 · `end`) | 6종 × 300·1,200·2,001 | — |

- 자리 검색 `rg -n "useProgressiveRows|usePagedRows|PageEdge" app/src/renderer/src -g '!*.test.*'` — 정의 3파일 + 사용 2파일, 목록 밖 0.

| Pair | requiredness | 자기 상태 | 직접 oracle 좌표 | 선택된 적대 증거 결과 |
|---|---|---|---|---|
| UT-33′ | REQUIRED | SELF_PASS | 위 표 | 상태 기계 변이 9/9 · 훅 변이 2/2 red |
| IT-33′ | REQUIRED | SELF_PASS | `check-list-attach.mjs` | 원본 배열 대신 조각(M2) red · 붙이는 중 요청(M1) red(53ms) · 여유 0(M3) 못 잡음 |

## [구현자 기입] 이번 라운드 수정의 잠금 (r1.3)

| 심은 결함 | 출처 | 이전 라운드 결과 | 실패한 테스트 / 케이스 수 | 결과 |
|---|---|---|---|---|
| 중복 요청 허용 · end 뒤 요청 · total 무시 · 짧은 페이지 무시 · 늦은 응답/실패 세대 검사 제거 · `before` 0 아래 · 0 도달 무시 · 0 에서 `before` 열림 | UT-33′ | 최초 | `pagedRows.test.ts` 각 1 | 잠김 9/9 |
| 훅 늦은 응답 세대 검사 제거 · 키 교체 때 행 비우기 제거 | UT-33′ | 최초(키 교체 첫 시도 못 잡음 → 테스트 추가) | `usePagedRows.test.ts` 1 · 1 | 잠김 2/2 |
| M1 붙이는 중 다음 페이지 요청 · M2 원본 배열 대신 조각 | IT-33′ | 최초 | `check-list-attach` 장기 작업 53ms · 55·76ms | 잠김 2/2 |
| M3 미리 불러오기 여유 0 | IT-33′ | 최초 | 없음 | 못 잡음 — 여유는 AC 가 정하지 않은 조정값(경계) |

- 분모 검산: `선택 증거 0 · 인용 변이 0 · 새 oracle 2 · sweep 14 = 표 행 4`(sweep 14 = 9 + 2 + 3, 못 잡음 1).

## [구현자 기입] Product/UX 파생 검토 (r1.3)

| 질문 | 판정 | 후속 |
|---|---|---|
| 새 사용자 대면 문구 | `common.retry`(ko ‘다시 시도’ · en ‘Try again’) — `PageEdge` 오류 행 버튼. `common.loading` 은 스피너 이름 | — |
| 끝에서 무엇이 보이는가 | 불러오는 동안 스피너 행, 끝이면 아무것도 없음. 여유 1,500px 라 휠로는 대개 스피너를 보기 전에 붙는다 | — |
| 실패가 “아무 일도 안 일어남”인가 | 배열 원천은 실패하지 않는다. 비동기 원천 실패는 다시 시도 버튼 | 비동기 소비자는 후보(D-033) |
| 스크롤바 | 전체 높이를 미리 잡던 자리(spacer)가 없어 스크롤바가 페이지마다 길어진다 | D-031 의 의도된 결과 |

## [구현자 기입] 놓친 잠재 문제 + 대응 (r1.3)

| # | 문제 | 대응 | 근거 |
|---|---|---|---|
| 18 | 페이지 추가 시 memo 블록 전부 재렌더 | ✅ 선조치 — 블록에 원본 배열 | 경계 장기 작업 96~226ms → 0 |
| 19 | 덩어리 비용이 그리기·레이아웃을 빼고 쟀다 | ✅ 선조치 — 다음 프레임 렌더링 단계 포함(`MessageChannel`), 첫 덩어리 10행 | 18/18 장기 작업 0 (2회) |
| 20 | 배경색 검사 dark 산출물 1회 차이(7,129px) | 비귀속(도구 타이밍) — 재실행 2회 차이 0. 테마 전환 스타일 재계산(500행) 중 캡처로 추정 | `check-scroll-surface-colors` 3회 |

### 설계 대비 명시적 차이

- 해당 없음 — ΔV7 대로. 끝 감지 여유(1,500px)는 plan 이 정하지 않은 값이다.

## [구현자 기입] 구현 보고 (r1.3)

| 항목 | 내용 |
|---|---|
| 변경 파일 | `shared/ui/paging/` 신규 4(+테스트 2) · `VirtualCatalogList.tsx` · `SidebarRows.tsx` · `useProgressiveRows.ts` · `limits.ts` · i18n 2 · `navSections.render.test.ts` · scripts 4 |
| 실행 명령 | 가드 6종 · `npm run lint` · `npm run typecheck` · `./node_modules/.bin/vitest run` · `node --test scripts/*.test.mjs` · `npx electron-vite build` · `smoke-hosts` · `smoke-preload` · `check-list-attach`(2회) · `check-scroll-surfaces` · `check-scroll-surface-colors` |
| 관측한 게이트 산출 | 가드 6 통과 · lint 0 error·19 warning(r1.2 와 같음) · typecheck 0 · vitest 1,200파일 중 실패 1파일·8케이스(`claude-input.cli.integration` 기준선) · `node --test` 1,265/1,265 · 빌드·스모크 통과 |
| Electron | 목록 18/18(장기 작업 0) 2회 · 표면 28 exit 0 · 배경색 82상자 차이 1(재실행 0) |
| 추가·수정 테스트의 subtree 규칙 | 테스트 파일 4(`pagedRows.test.ts` · `usePagedRows.test.ts` · `navSections.render.test.ts` · `check-list-attach.test.mjs`) · `check-test-budgets` 통과 · 시간 값 없음 · unit 풀 |
| V-pair 자기확인 | SELF_PASS 2(UT-33′ · IT-33′) |
| AC 자기보고 | ✅ AC1′·AC2′·AC3·AC4·AC5·AC6·AC7′·AC8′·AC10·AC12·AC13·AC16′·AC17′·AC18·AC19·AC21 · ⚠️ AC11(단위만) · AC14(Windows 사람 실기) · AC15(스트리밍·Git 기준선 동일 실패) |
| 합계 검산 | `✅ 16 · ⚠️ 3 · ❌ 0 = 총 19`(분모 r1.2 와 같음 — AC17 → AC17′) |
| 블로커 / 역질문 | 경고등 펄스 그리는 순서(헤일로 아래 → 위) 선택 |
| 대상 커밋 | `(r1.3 구현 — 좌표는 INDEX)` |

## [구현자 기입] Review Signals — 사실만 (r1.3)

- 이번에 닫은 불변식이 이전 라운드와 같은 축인가: 같다 — r1.2 D-029(덩어리가 장기 작업이 되지 않게)의 남은 두 원인(조각 identity · 그리기 비용 누락)을 닫았다.
- 막았어야 할 plan 지침·AC: 해당 없음 — AC17′ 판정 도구가 찾았다.
- 반복 환경 한계: 컨테이너 소프트웨어 렌더의 장기 작업 수치 흔들림.
- 현재 라운드·impl 턴: `r1.3`(사용자 요구 변경 턴 — ΔV7).

## [구현자 기입] 구현 보고 (r1.4 — ΔV8 경고등)

| 항목 | 내용 |
|---|---|
| 변경 | `app.css` 펄스를 크기(`status-beacon`, 그대로)와 투명도(`status-beacon-fade` 0.70→0.55@40%→0@70%) 두 애니메이션으로 · `indicator-look/judge.mjs` `ringStrength`·`BEACON_MAX_RADIUS`·`RING_GAIN` · 테스트 1 |
| 관측 | `check-indicator-look` exit 0 — 경고등 보이는 반지름 7·7·7·9·7·7px(최대 13 이하) · 고리 진하기 합 기준 0.3 → 현재 40.9(1.2배 이상). `check-scroll-surfaces --surfaces beacon` compositor(대기 Paint 0) · `check-compositor-rules` OK · `node --test check-indicator-look.test.mjs` 5/5 |
| 잠금 | 같은 강도(기준=현재) red · 반지름 15px red(판정 단위 테스트) |
| AC | AC6′ ✅ — 합계 `✅ 16 · ⚠️ 3 · ❌ 0 = 총 19` 그대로 |
| 대상 커밋 | `(r1.4 구현 — 좌표는 INDEX)` |

---

## [구현자 기입] r2 — ΔV9 (verify 1 정정)

### 설계 리뷰
- ΔV9 그대로. 코드 변경 2: `usePagedRows` 배열 원천의 창 끝 = 요청 용량(G1~G3) · `usePagedList` 끝 표지 IO의 `rootMargin` 삭제(L6). 판정 도구 2: `check-list-attach` 상수 500·2,000 고정 · `check-indicator-look` 위상별 `::after` 배율·투명도 기록과 곡선 판정.
- D-1(AC17′ ② 51ms): 원인 미확정. r2 트리에서 `list-schedules-1200`·`list-artifacts-1200` 원시 기록 4회 + `check-list-attach` 전체 2회(36표면)에서 50ms 넘는 장기 작업 0. verify 1 관측(1/4 · 51ms)은 컨테이너 렌더 흔들림과 구별되지 않는다.

### 강제 지점 전수 (§10 대조)
| Pair | §10이 적은 지점 | 닫은 지점 | 자리별 oracle 좌표 | 남긴 곳 |
|---|---|---|---|---|
| UT-33″ | G1~G3 · B1 · B2 · C1(+MD-33′ 기존) | 6/6 신규 | `usePagedRows.test.ts` 'G1 …' · 'G2 …' · 'G3 …' · 'B2 …' · `pagedRows.test.ts` 'B1 …' · 'C1 …'(start 700 ≠ end 800) | — |
| UT-34 | L1~L6 · E1(4상태) | 7/7 | `usePagedList.test.ts` L1 · L2·L3 · L4 · L5 · L6(옵션 없음 · 첫 창 500) · `PageEdge.render.test.ts` end · ready · loading(`role=status` + `data-icon="spinner"` — D-3) · error(클릭 → onRetry) | — |
| IT-33″ | AC17″ ⑧ | 1/1 | `check-list-attach.test.mjs` 'a list paged by another size fails…' · `check-list-attach` 36/36(2회) | — |
| VP-06 · UT-09 | AC6″ 6위상 × 배율·투명도 | 12/12 | `check-indicator-look` 행 `beacon-scale`·`beacon-opacity` 12 ok · `check-indicator-look.test.mjs` 'pulseCurve follows D-035…' · 'AC6″: a pulse off the D-035 curve fails…' | — |

### 이번 라운드 수정의 잠금
| 심은 결함 | 출처 | 결과 |
|---|---|---|
| `usePagedRows` 다시 열기 항 · 닫기 항 · 요청 때 열기 · 첫 페이지 수령 수 · 배열 settle 수령 수(G-a~G-e) | ΔV9 등록 변이 + sweep | red 5/5 |
| 비동기 `before` 순서(B2) · `before` 커서(C1) · `before` 짧은 응답(B1) | ΔV9 등록 변이 · D-2 인용 | red 3/3 |
| `usePagedList` 요청 제거(L1) · 붙는 중 가드(L2) · 재요청(L3) · 교차 판정(L4) · 표지 연결(L5) · `rootMargin` 복원(L6a) · 페이지 400(L6b) · 끝 상태 loading(L7) | ΔV9 등록 변이 + sweep | red 8/8 |
| `PageEdge` `end` · 스피너(D-3 인용) · `role` · 다시 시도 · `aria-label`(E1a~e) | 등록 변이 + sweep | red 5/5 |
| 판정 상수 PAGE 400(J1) · 배율 행·투명도 행 ok 고정(J2·J3) · 곡선 선형화(J4) · 기록 누락 시 배율 폴백(J5) | 새 oracle 민감도 | red 4 · J5 green = 동치(기록이 없으면 같은 입력의 투명도 행이 NaN으로 실패 — 판정 결과 같음) |
| `LIST_PAGE_ROWS` 400 → Electron `check-list-attach`(LA1) | AC17″ ⑧ 등록 | red — `list-pinned-1200 page 400 · pages [800,1200]` FAIL |
| 경고등 B8a~B8d(투명도 제거 · 약화 · scale 4 · 끝 투명도) → `check-indicator-look` | AC6″ 등록 변이(verify 1 green 4건) | red 4/4 — B8c는 `beacon-scale` 5위상 FAIL로 확인 |

- 검산: `선택 증거 16 · 인용 변이 2 · 새 oracle 5 · sweep 8 = 표 행 31`(spec 31). 원복 확인 · spec·결과 [`impl-r2/`](impl-r2/).
- 덮개 회귀: verify 1 고장 이력의 ΔV7·ΔV8 `잡음` 행은 이번 diff가 닿은 파일(`usePagedRows.ts`·`usePagedList.ts`·`PageEdge.tsx`·`app.css` 판정)과 겹친다 — 위 spec이 같은 자리를 다시 심어 모두 red.

### Product/UX 파생 검토
| 질문 | 판정 |
|---|---|
| 목록이 열린 페이지 안에서 자라면 | 새 행이 요청 없이 바로 보인다(G1) — 끝 행 스피너는 페이지 경계에서만 |
| 끝 표지 여유 삭제 | 보이는 변화 0 — 중첩 스크롤 상자 안에서 여유가 효과 없던 것을 지웠다(D-031 "끝에 닿았을때") |

### 놓친 잠재 문제 + 대응
| # | 문제 | 대응 |
|---|---|---|
| 21 | 판정 출력의 곡선 행은 `base` 칸에 기대값을 찍는다(형식 공유) | 기록 — 판정은 기대값 대비 |

### 구현 보고
| 항목 | 내용 |
|---|---|
| 변경 | renderer 2(`usePagedRows.ts` · `usePagedList.ts`) · 테스트 신규 2 + 수정 2 · scripts 6(`check-list-attach.mjs`·`.test.mjs` · `indicator-look/judge.mjs`·`fixture.mjs`·`electron-main.mjs` · `check-indicator-look.test.mjs`) |
| gate | 가드 6종 OK(compositor-rules 발견 4·허용 4 · test-budgets 18 suites) · `eslint ./src ./scripts` 0 error·19 warning(이번 변경 파일 0 — prettier 정리 뒤 재실행) · typecheck 0 · 필터 없는 vitest 1,202파일 중 실패 2 — `claude-input.cli.integration` 8(root CLI 기준선) · `test-environment.hostile` 1(내부 `discovery-cache` 간헐 — 단독 2회 8/8, 손대지 않은 파일, r1.2 보고와 같은 관측) + `discovery-cache.test.ts` 1(같은 간헐) · `node --test` 1,269/1,269 · build·smoke-hosts·smoke-preload exit 0 |
| Electron | `check-list-attach` 2회 36/36 · `check-scroll-surfaces` 28 violation 0 · `check-indicator-look` exit 0(곡선 12행 ok) · `check-scroll-surface-colors` exit 0 |
| AC | ✅ AC1′·AC2′·AC3·AC4·AC5·AC6″·AC7′·AC8′·AC10·AC12·AC16′·AC17″·AC18·AC19·AC21 · ⚠️ AC11(단위만) · AC13(이번 턴 재측정 안 함 — r1.2 기록) · AC14(Windows 사람 실기) · AC15(스트리밍·Git 기준선 동일 실패). AC2′·AC4·AC10은 이번 세션 verify 1 실행(r2가 닿지 않은 경로) |
| 합계 검산 | `✅ 15 · ⚠️ 4 · ❌ 0 = 총 19` — r1.4 자기보고 16에서 AC13을 ⚠️로(이번 턴 관측 없음) |
| 대상 커밋 | `(r2 구현 — 검증자 기입)` |

### Review Signals — 사실만
- AC6′ 판정은 "보이는 반지름"을 재서 투명도와 크기를 섞었다 — 계산 스타일을 직접 읽는 판정으로 바꿨다. 반복 환경 한계: 컨테이너 장기 작업 흔들림(D-1). 현재 라운드·impl 턴: `r2`.

## [구현자 기입] r3 — verify 2 FAIL(D-10 · D-11)

### 설계 리뷰
- 규범 불변 — AC6″ 원문 “위상 0·300·600·900·1120·1400ms마다” · 검증 수단 “판정 순수부에 … 허용 경계 입력”을 판정 도구와 그 순수부가 실제로 재게 했다. 앱 코드 변경 0, scripts 3파일.
- D-10: 위상 목록을 판정 쪽 결정 값 `BEACON_PHASES`(`judge.mjs`)로 두고, `check-indicator-look.mjs`가 그것을 `judgeLook(…, { beaconPhases })`로 넘겨 캡처된 위상 집합과 대조한다(`beacon-phases` 행) — AC17″ ⑧과 같은 방식(결정 값을 소스에서 읽지 않는다). 드라이버 `electron-main.mjs:12` 목록은 그대로이고, 거기서 위상이 빠지면 이 행이 red다.
- 순수 테스트의 부분 위상 입력(`judgeLook(shot(), shot())` 등)은 옵션이 없을 때 위상 행을 더하지 않아 그대로 돈다.

### 강제 지점 전수 (§10 대조)
| Pair | §10이 적은 지점 | 닫은 지점 | 자리별 oracle 좌표 | 남긴 곳 |
|---|---|---|---|---|
| UT-09 / VP-30′ (MD-09) | `fixture.mjs` 위상 고정 뒤 계산 스타일 기록 · `judge.mjs` 곡선 함수·허용 · `electron-main.mjs:12` 위상 목록 | 3/3 | 기록 — `gate:xvfb-run -a node scripts/check-indicator-look.mjs`(B8a~d · X9 · X10 red) · 곡선 — `check-indicator-look.test.mjs` 'pulseCurve follows D-035…' · 허용 — 'AC6″: scale ±0.03 and opacity ±0.02 are the pass boundary on both sides'(D-11) · 위상 — 'AC6″: the pulse is judged at every decided phase…' + 'AC6″: check-indicator-look judges the capture against BEACON_PHASES'(배선) + `gate:check-indicator-look`(X3f·X3g `beacon-phases 6 → 5` red — D-10) | — |
| VP-06 (AC6″) | 6위상 × 배율·투명도 + 위상 집합 | 13/13 | `check-indicator-look` exit 0 — 곡선 12행 + `beacon-phases` ok | — |
| UT-33″ · UT-34 · IT-33″ | verify 2 PASS 그대로 | — | verify 2 좌표 · 이번 r3 sweep에서 다시 red | — |

### 이번 라운드 수정의 잠금
| 심은 결함 | 출처 | 결과 |
|---|---|---|
| X3f · X3g `electron-main.mjs:12` 위상 600 · 1400 하나 제거 | D-10 인용 변이 | red — `FAIL beacon-phases all base 6.0 · current 5.0` |
| X4 · X5 `PULSE_SCALE_TOLERANCE` 0.03 → 0.06 · `PULSE_OPACITY_TOLERANCE` 0.02 → 0.05 | D-11 인용 변이 | red — 'AC6″: scale ±0.03 and opacity ±0.02…' |
| R3-ph-const `BEACON_PHASES`에서 600 제거 · R3-ph-row 위상 행 `ok: true` · R3-ph-len 길이 항 제거 · R3-ph-wire 드라이버가 `beaconPhases: undefined` | 새 oracle 민감도 | red 4/4 |
| verify 2 unit spec 33행 + Electron 10행 재실행 | ④ 덮개 회귀(판정 파일이 바뀜) | red 41 · green 2 = J5 동치(verify 2와 같음) · X3 `node --test`(Electron 전용 파일 — 판정은 X3e·X3f·X3g Electron 행) |

- 검산: `선택 증거 0 · 인용 변이 4 · 새 oracle 4 · sweep 39 = 표 행 47`(spec: unit 37 + Electron 10). sweep `S/N` = ΔV9 범위 39/39. 원복 확인 · spec·결과 [`impl-r3/`](impl-r3/).
- V1~ΔV6.6 열거 항목의 ⑦ 전수는 verify 3의 범위(verify 2 이월)다 — 이번 구현 턴은 돌지 않았다.

### Product/UX 파생 검토
- 해당 없음 — 화면 불변(판정 도구만).

### 놓친 잠재 문제 + 대응
| # | 문제 | 대응 |
|---|---|---|
| 22 | 판정 출력의 허용 칸이 `toFixed(1)`이라 ±0.03·±0.02가 `±0.0`으로 찍힌다 | 기록 — 판정 값에는 영향 없음 |

### 구현 보고
| 항목 | 내용 |
|---|---|
| 변경 | `scripts/indicator-look/judge.mjs`(`BEACON_PHASES` · 위상 행) · `scripts/check-indicator-look.mjs`(옵션 전달) · `scripts/check-indicator-look.test.mjs`(입력 3) |
| 테스트 소스 규칙 | `check-indicator-look.test.mjs` 1파일(`node --test` — vitest 예산·풀 규칙 대상 아님) |
| gate | 가드 6종 OK(append-only · doc-inventory · product-naming 2970파일·허용 7 · test-budgets 18 suites · ui-thread · compositor-rules 발견 4·허용 4) · `npm run lint` 0 error·19 warning(이번 변경 파일 0 — 첫 실행의 반환 타입 오류 2건을 고친 뒤 재실행, `--fix` 트리 변화 0) · typecheck 0 · 필터 없는 vitest 1,203파일 중 1 failed / 11,443케이스 중 8 failed — 전부 `claude-input.cli.integration`(root CLI 기준선, 손대지 않은 파일) · `node --test` 1,272/1,272 · build·smoke-hosts·smoke-preload exit 0 |
| Electron | `check-indicator-look` exit 0 — ok 30행 · FAIL 0(곡선 12행 + `beacon-phases all 6 · 6`) |
| AC | ✅ AC1′·AC2′·AC3·AC4·AC5·AC6″·AC7′·AC8′·AC10·AC12·AC16′·AC17″·AC18·AC19·AC21 · ⚠️ AC11(단위만) · AC13(재측정 안 함) · AC14(Windows 사람 실기) · AC15(스트리밍·Git 기준선 동일 실패) |
| 합계 검산 | `✅ 15 · ⚠️ 4 · ❌ 0 = 총 19` |
| 대상 커밋 | `(r3 구현 — 검증자 기입)` |

### Review Signals — 사실만
- D-10·D-11은 r2가 새로 만든 판정의 등록 변이(B8a~d)만 심고 판정 자체의 위상 목록·허용 경계 항에는 변이를 심지 않은 데서 나왔다. 현재 라운드·impl 턴: `r3`.

## [구현자 기입] r4 — verify 3 FAIL(D-12)

### 설계 리뷰
- 규범 불변 — D-12는 AC6″ “위상 0·300·600·900·1120·1400ms마다”를 구현한 `beacon-phases` 조건의 집합 항(`judge.mjs:179` `got.every(…)`) 입력 부재였다. 순수부 입력이 위상을 빼기만 해 길이 항이 모든 입력을 갈랐다. 앱·판정 코드 변경 0, 테스트 1파일.
- 리뷰: verify 3 리뷰 필요 여부는 사용자 결정(2026-12-01)으로 권고 — 재구현 전 `handoff-review` 없이 진행했다.

### 강제 지점 전수 (§10 대조)
| Pair | §10이 적은 지점 | 닫은 지점 | 자리별 oracle 좌표 | 남긴 곳 |
|---|---|---|---|---|
| UT-09 / VP-30′ (MD-09) | `fixture.mjs` 위상 고정 뒤 계산 스타일 기록 · `judge.mjs` 곡선 함수·허용 · `electron-main.mjs:12` 위상 목록 | 3/3 | r3 좌표 그대로 + 위상 집합 항 — `check-indicator-look.test.mjs` 'AC6″: the pulse is judged at every decided phase (0·300·600·900·1120·1400ms)'(위상마다 50ms 옮긴 같은 개수 입력 6개 → ok false — D-12) | — |
| VP-06 (AC6″) | 6위상 × 배율·투명도 + 위상 집합 | 13/13 | verify 3 Electron 관측 유지(판정·드라이버 코드 불변) | — |
| UT-33″ · UT-34 · IT-33″ | verify 3 PASS 그대로 | — | verify 3 좌표 · 이번 sweep에서 다시 red | — |

### 이번 라운드 수정의 잠금
| 심은 결함 | 출처 | 결과 |
|---|---|---|
| V3-ph-every `judge.mjs:179` 집합 항 제거(길이 항만) | D-12 인용 변이 | red — 'AC6″: the pulse is judged at every decided phase…' |
| verify 3 단위 spec 40행 재실행 | ④ oracle 파일(`check-indicator-look.test.mjs`)이 바뀜 | red 36 · green 4 = J5 · V3-ph-sort · V3-ph-base 동치(verify 3 근거) · X3 `node --test`(Electron 전용 드라이버 — 판정은 Electron 행) |

- 검산: `선택 증거 0 · 인용 변이 1 · 새 oracle 0 · sweep 39 = 표 행 40`(spec 40 = 인용 변이 행 포함). sweep `S/N` = 이번 diff 범위 39/39. 원복 확인 · spec·결과 [`impl-r4/`](impl-r4/).
- Electron 행(B8a~d · X3e~g · X9 · X10)은 돌리지 않았다 — 이번 diff가 Electron 판정 경로(`judge.mjs`·드라이버·`app.css`)에 닿지 않는다(테스트 파일만).
- V1~ΔV6.6 열거 항목의 ⑦ 전수는 verify 4의 범위(verify 1~3 이월)다 — 이번 구현 턴은 돌지 않았다.

### Product/UX 파생 검토
- 해당 없음 — 화면·판정 불변(테스트 입력만).

### 놓친 잠재 문제 + 대응
- 없음.

### 구현 보고
| 항목 | 내용 |
|---|---|
| 변경 | `scripts/check-indicator-look.test.mjs`(위상 집합 입력 6) |
| 테스트 소스 규칙 | 1파일(`node --test` — vitest 예산·풀 규칙 대상 아님) |
| gate | 가드 6종 OK(append-only · doc-inventory · product-naming 2971파일·허용 7 · test-budgets 18 suites · ui-thread · compositor-rules 발견 4·허용 4) · `eslint ./src ./scripts` 0 error·19 warning(`--fix` 없이, 트리 변화 0) · typecheck exit 0 · 필터 없는 vitest 1,203파일 중 1 failed / 11,443케이스 중 8 failed — 전부 `claude-input.cli.integration`(root CLI 기준선, 손대지 않은 파일) · `node --test` 1,272/1,272 · build·smoke-hosts·smoke-preload OK |
| AC | ✅ AC1′·AC2′·AC3·AC4·AC5·AC6″·AC7′·AC8′·AC10·AC12·AC16′·AC17″·AC18·AC19·AC21 · ⚠️ AC11(단위만) · AC13(재측정 안 함) · AC14(Windows 사람 실기) · AC15(스트리밍·Git 기준선 동일 실패) |
| 합계 검산 | `✅ 15 · ⚠️ 4 · ❌ 0 = 총 19`(분모 변화 없음) |
| 대상 커밋 | `(r4 구현 — 좌표는 INDEX)` |

### Review Signals — 사실만
- D-12는 r3가 새 조건의 길이 항에만 변이를 심은 데서 나왔다 — r2(D-10·D-11)와 같은 축(새로 쓴 판정 조건의 항 잠금). 현재 라운드·impl 턴: `r4`.

## [구현자 기입] r5 — verify 4 FAIL(D-13~D-19)

### 설계 리뷰
- 규범 불변 — D-13~D-19는 모두 규칙 칸·oracle 칸·판정식 수치보다 좁은 입력(이행)이고, D-14만 검사기가 규칙 칸(EP-11′ R7 “같은 접두사의 `bg-*`”)을 구현하지 않은 것이다. 앱 코드 변경 0 · 판정 코드 1파일(`check-compositor-rules.mjs`) · 테스트 7파일.
- 리뷰: verify 4 리뷰 필요 여부 불필요 — 재구현 전 `handoff-review` 없이 진행했다.

### 강제 지점 전수 (§10 대조)
| Pair | §10이 적은 지점 | 닫은 지점 | 자리별 oracle 좌표 | 남긴 곳 |
|---|---|---|---|---|
| VP-12·VP-24 (EP-11 R1·R2·R6) | R1 이벤트 4 · JSX 3 · `passive: true` 키 · R2 토큰 8 · R6 | 17/17 | `check-compositor-rules.test.mjs` 'R1 …'(이벤트마다 `passive: false` red·`true` 통과 · JSX 3 · `{ capture: true }` red) · 'R2 …'(토큰마다 소스·CSS red) · 'R6 an unknown file type inside the renderer is red'(`collect` 임시 루트) | — |
| VP-36 (EP-11′ R7) | 불투명 토큰 · 같은 접두사 · 반투명·모르는 토큰 | 3/3 | 같은 파일 'R7 …'(`[&_pre]:overflow-auto bg-panel` · `overflow-auto hover:bg-bg` red · `md:overflow-y-auto md:bg-bg` 통과 · `bg-fill-uncontained-hover` red) | — |
| VP-12·VP-30′ (ΔV6 K표) | K3 hover 자동 귀속 · K5 0 · 등록 `match` | 3/3 | `check-scroll-surfaces.test.mjs` 'K3 row mount and hover frames …'(hover 3프레임 > 대조 2 → 통과) · 'K5 …'(1 red · 0 통과) · 'registry …'(같은 표면·종류, 다른 글자 → 위반 + stale) | — |
| VP-30′·VP-06·VP-32 (R-06′ · AC6′ · AC16′) | 40 · ±8% · 97.5% · 3×3 · 99% · 반지름 +1 · 0.1% · 8단계 | 8/8 | `check-indicator-look.test.mjs` 'R-06′: band pixels …'(40 무시·41 띠) · '… ±8% …'(8px 일치·8.5px 실패) · '… 97.5% after a 3×3 blur …'(세로·가로 가장자리 모두 1.0) · '… 99% of plain ink2 …'(95.5% → 실패) · 'AC6′: … 13px …'(13 통과·14 실패) · `check-scroll-surface-colors.test.mjs` 'AC16′ boundaries …'(100/100000·8 통과 · 101 · 9 실패) | — |
| VP-01′ (EP-2 ①) | 당김 열림 · `defaultPrevented === false` — 분기 loading·최상단·`deltaY < 0` | 1/1 | `TranscriptViewport.history-pull.test.ts` 'pull opening on an upward wheel at the top …' 4입력(loading·top·up → `pull` · not top · down · ready → 그대로) | — |
| VP-07′·VP-25′ (ΔV4 §10) | 스크롤 가벼움 · `scrollend` 정밀 · 검색 진입 · 당김 시작 · 배치 측정 직전 정밀 | 3/5 | `TranscriptViewport.anchorCost.test.ts` 'scroll frames capture light …' · 'ΔV4: entering a search target takes the precise anchor' | 당김 시작 · 배치 측정 직전(verify 4 메타의 ⑦ 잔여 — 이번 턴 미착수) |
| VP-39·VP-40 (EP-17 ③) | 직접 진입 · 버튼 이동 · 뒤로 | 3/3 | `router.draft.test.ts` 'renders the all-conversations page at /sessions …'(직접 · 스택 뒤로) · 버튼 이동은 `useSidebarSlots.test.ts` 'recents end with a native show-all button wired to the /sessions route'(EP17-2wire red 재현) | — |
| UT-09 (MD-09) · VP-06 · UT-33″ · UT-34 · IT-33″ | verify 4 좌표 그대로 | — | 이번 sweep 재실행 red | — |

### 이번 라운드 수정의 잠금
| 심은 결함 | 출처 | 결과 |
|---|---|---|
| verify 4 이행 24행(R2-tok1·4·5·6·7 · R1-name·ev1·ev2·jsxTouch · R6-unknown · K3-unattr · K5 · REG-match · COL-share·levels · LK-band·band8·spark·blur·reduced·radius · EP2-1keep · DV4-search · EP17-3) | D-13·D-15~D-19 인용 변이 | red 24 — LK-blur는 첫 실행 green(세로 가장자리만) → 가로 가장자리 입력을 더해 red(sweep2) |
| D14-variants · D14-call · D14-prefix · D14-split | D-14 새 판정 코드의 항마다 | red 4 |
| LK-blur-dx(가로 반쪽 제거) | 블러 형제 슬롯(⑤) | red |
| verify 4 `잡음` 재실행 — 정적 게이트·K표·배경·`look`·등록 변이 전부 + renderer 중 transcript·목록 oracle 행 | ④ oracle 파일·판정 코드가 바뀜 | `red → green` 1(VP36 — R7 토큰 목록을 둘로 둔 중복이 원인) → 목록을 `OPAQUE_TOKEN` 하나로 합쳐 red. 그 밖 `red → green` 0 |
| R7-src 재앵커 | 원문 줄이 바뀜 | 새 조건 `lacksOpaqueBackground(raw)` 제거 → red |

- 검산: `선택 증거 0 · 인용 변이 24 · 새 oracle 4(D14) · sweep = sweep1 127행 + sweep2 86행`. 못 잡음(최종) 9 = verify 4가 확장·동치로 분류한 행(R8-visible · R4-false · R7-translucent · R7-variant · MOUNT · VP34-mount·idle · EP14-perf) + K2-backdrop(Electron이 잡음 — verify 4 관측, `judge.mjs` 불변). R7-prefix는 지운 정규식(`OPAQUE_BACKGROUNDS` 앞 경계)에 있던 변이라 재앵커 대상이 없다 — 토큰 분할에서는 같은 실수가 생기지 않는다.
- sweep `S/N`: 이번 diff 범위 = 인용 24 + 새 코드 4 + ④ 범위. verify 4 메타의 남은 ⑦ 잔여(EP-13 감사 · EP-14 기록 · EP-4 ⑭ · EP-5 ⑦ · ΔV4 당김 시작·배치 측정 직전 · ΔV2 화면 · ΔV6 이력 술어 · D-030 · VP-30′ 하한 · VP-39)는 돌지 않았다 — 그 pair는 `SELF_PASS`로 적지 않는다.
- 원복 확인 2회 모두 `모든 파일 원문 그대로` · spec·결과 [`impl-r5/`](impl-r5/). Electron 판정은 다시 돌리지 않았다 — 판정·드라이버·앱 코드 불변(`check-compositor-rules.mjs`는 Electron 경로 밖).

### Product/UX 파생 검토
- 해당 없음 — 화면·판정 결과 불변. 정적 게이트는 더 엄격해졌지만 현재 트리 발견 4·허용 4 그대로.

### 놓친 잠재 문제 + 대응
- D-14 구현 중 R7 토큰 목록이 둘(정규식 전체 검색 · 토큰 단위)로 나뉘어 VP36이 green이 됐다 — 목록을 하나로 합쳤다(SSOT). 앞 경계 lookbehind 전용 변이(R7-prefix)는 사라졌다.

### 구현 보고
| 항목 | 내용 |
|---|---|
| 변경 | `scripts/check-compositor-rules.mjs`(R7 같은 접두사 대조 · 단일 토큰 목록) · 테스트 7파일(`check-compositor-rules` · `check-scroll-surfaces` · `check-scroll-surface-colors` · `check-indicator-look` · `TranscriptViewport.history-pull` · `TranscriptViewport.anchorCost` · `router.draft`) |
| 테스트 소스 규칙 | vitest 3파일(`router.draft` · `anchorCost` · `history-pull`) — test-budgets 18 suites OK(가짜 시계 · 기존 rAF 스텁 형태) · 풀 가드 위반 0(필터 없는 실행 green). `node --test` 4파일은 vitest 규칙 대상 아님 |
| gate | 가드 6종 OK(append-only skip · doc-inventory · product-naming 2971파일·허용 7 · test-budgets 18 · ui-thread · compositor-rules 발견 4·허용 4) · `eslint ./src ./scripts` 0 error·19 warning(바뀐 파일 경고 0) · prettier 바뀐 파일 OK · typecheck exit 0 · 필터 없는 vitest 1,203파일 중 1 failed / 11,449케이스 중 8 failed — 전부 `claude-input.cli.integration`(root CLI 기준선, 손대지 않은 파일) · `node --test` 1,279/1,279 · build·smoke-hosts·smoke-preload OK |
| AC | ✅ AC1′·AC2′·AC3·AC4·AC5·AC6″·AC7′·AC8′·AC10·AC12·AC16′·AC17″·AC18·AC19·AC21 · ⚠️ AC11(단위만) · AC13(재측정 안 함) · AC14(Windows 사람 실기) · AC15(스트리밍·Git 기준선 동일 실패) |
| 합계 검산 | `✅ 15 · ⚠️ 4 · ❌ 0 = 총 19`(분모 변화 없음) |
| 대상 커밋 | `(r5 구현 — 좌표는 INDEX)` |

### Review Signals — 사실만
- D-13·D-15·D-16은 r2(D-10·D-11)·r3(D-12)와 같은 축 — 판정 조건·수치의 항마다 입력. 이번에는 V1~ΔV6.6 판정 도구에서 한꺼번에 나왔다. 현재 라운드·impl 턴: `r5`.
- 판정 수치를 export 상수로 단언하던 테스트는 상수를 바꾸면 같이 움직였다(COL-share·LK-spark) — 이번 입력은 결정 값을 리터럴로 적었다.

## [구현자 기입] r6 — verify 5 RETURN_TO_PLAN → ΔV10 (D-20~D-27 · EP-14 · AC18′)

### 설계 리뷰
- 규범 불변 — ΔV10(§25-I)이 정한 자리별 oracle 좌표대로 닫았다. 판정 코드 4파일(`check-compositor-rules.mjs` fail-closed · `check-scroll-surface-colors.mjs` 하한·중복 제거 · `check-right-panel.mjs` LoAF 귀속 · 이력 판정식 `transcript-history/judge.mjs` 분리) · 테스트 13파일(신규 8). 앱 코드 0.
- 리뷰: verify 5 리뷰 권고는 사용자 미결 — 재구현 전 `handoff-review` 없이 진행했다(verify 5회째는 의무 트리거 아님).

### 강제 지점 전수 (§10 대조)
| Pair | §10이 적은 지점 | 닫은 지점 | 자리별 oracle 좌표 | 남긴 곳 |
|---|---|---|---|---|
| VP-36 (EP-11·EP-11′ R7) | 같은 접두사 · 템플릿 · 판정 불가 형태 red | 3/3 | `check-compositor-rules.test.mjs` 'R7 …' — `md:overflow-auto lg:bg-bg` red · `` `overflow-auto ${x}` ``·`` `${x}overflow-auto` `` red · `` `${x} overflow-auto bg-bg` `` 통과 · `overflow-auto!`·`!overflow-auto`·`!overflow-y-auto bg-bg` red | — |
| VP-07′·VP-25′ (ΔV4 §10) | 스크롤 가벼움 · `scrollend` · 검색 진입 · 당김 시작 `:385`·`:392` · 배치 측정 직전 `:750`·`:1144` | 7/7 | 앞 3자리는 r5 좌표 · `TranscriptViewport.prepend.test.ts` 'coalesces … respects native-before-prepend'(`:385`) · '… active-anchor-across-prepends'(`:392`) · '… key'·'pointer'·'scroll'(`:750`) · '… header-after-pin'(신규 — `:1144`) — `expectPreciseCaptures`: 캡처 ≥1 · 둘째 인자 전부 `undefined` | — |
| AT-21·VP-39·VP-40 (D-018·D-019) | 화면 항목 14 · `allIds` 입력 · 재조회 | 16/16 | `AllSessionsView.interaction.test.ts` 6케이스(발췌·`<mark>` · 작업 폴더 · 빈 상태 2 · 고정 표시 · 고정 해제 초점 · `divide-y`) · `AllSessionsView.virtual.test.ts`(위치 전달) · `useBodySearch.test.ts` 3케이스(149/150ms · 질의 그대로 · 늦은 응답 두 순서) · `useAllSessions.test.ts` 2케이스(`allIds` 순서 · `recentIds` 변경 → 재조회) | — |
| VP-02′ (ΔV6 이력 술어) | `prevented` · 붙는 프레임 · 프레임 간 · 총 이동 · `expired`·`reverse` 휠 전 표본 · `inertia`·`followup` 판정 경로 | 6/6 | `check-transcript-history-judge.test.mjs` 8케이스(항마다 경계 안 true · 밖 false) · 배선 `gate:xvfb-run -a node scripts/check-transcript-history.mjs` exit 0 `"failures":[]`(380s) | — |
| VP-01′·VP-05·VP-06·VP-29 (EP-2 연쇄 대체 · EP-4 ①~⑥·⑭) | Claude·OpenCode `overscroll-y-contain` · ①~⑤ 광택 · 사본 `aria-hidden`·클래스 · ⑥ 고리 · ⑭ `transform-box` | 10/10 + ⑭ | `Timeline.viewport.test.ts`·`Timeline.render.test.ts`(클래스) · `shimmerSites.render.test.ts` ①~⑥ · `ShimmerText.render.test.ts` · ⑭ `sparkCss.test.ts`(블록 안 재추가 red) | — |
| UT-09·VP-30′·R-18 (AC18′) | 표면 23 하한 · 테마 2 · 기록 없음 | 3/3 | `check-scroll-surface-colors.test.mjs` 'AC18′ floor …'·'AC18′ floor table …' · `gate:xvfb-run -a node scripts/check-scroll-surface-colors.mjs` exit 0(`상자 62개 · 표면 22/23`, 차이 0) · 하한 +1 변이 red(D27-floor) | — |
| VP-13 (EP-14 기록 2자리) | 관찰자 등록 · 항목 변환(`sourceURL`·`sourceFunctionName`·`invoker`) | 2/2 | `check-right-panel.test.mjs` 'the long-task row names the scripts …' · 실측 `rpattr.sh`(`check-right-panel` 실행 뒤 `hasFrameAttribution`) — long-task 행 2 · frames [2,3] · scripts [2,3] OK | — |
| VP-15·VP-15′ (EP-13″) | 5행 | — | 이번 턴 기존 기대값 변경 0 — 아래 놓친 잠재 문제 2 | — |

### 이번 라운드 수정의 잠금
| 심은 결함 | 출처 | 결과 |
|---|---|---|
| verify 5 인용 변이 — D14-prefix·split-bt·split-br(D-20) · DV4-pull-a·b·batch-a·b(D-22) · DV2 14행(D-23) · VP39-recent·refetch(D-24) · H-prevented·join·step·total(D-25) · EP2-osC·osO·EP4-1~6·aria·copyCls(D-26) | D-20·D-22~D-26 | red 37/37 |
| D21-failopen(토큰 못 읽으면 `false`) | D-21 새 코드 | red |
| verify 5 Electron 잔여 7 — EP5-7 · D030-e · EP4-14(블록 안 재앵커) · EP14-scripts · EP14-observe · H-prior-rm · H-follow | ΔV10 좌표 이관 | red 7/7(Electron 4 · 단위 3) |
| 새 판정 코드 — D27-short·theme·pass·dup·floor(Electron) · EP14-judge·tasks·some·array·key·url(Electron) · H-prior · H-expired-gap · H-reverse-dir | 이번 턴 oracle | red 14/14 |
| ④ verify 4 정적 게이트·배경 동일성 spec 45 + verify 5 `sweep-d14` 11 + DV2 11 재실행 | 판정·oracle 파일이 바뀜 | `red → green` 0 · green 6 = verify 4·5와 같은 분류(DV2-empty-icon 확장 포함)(R8-visible·R4-false·R7-translucent 확장 · R7-variant·D14-gate 동치) · SKIP 5 = 재앵커(D14-nomatch → D21-failopen · R7-src → D14-call · R7-prefix → D14-tokanchor · EP14-judge·tasks → `sweep-scripts-reanchor`) |

- 검산: `선택 증거 0 · 인용 변이 37(D-20 3 · D-22 4 · D-23 14 · D-24 2 · D-25 4 · D-26 10) · Electron 잔여 7 · 새 oracle 15(D-21 1 · D-27 5 · EP-14 6 · 이력 3 — EP-14 judge·tasks는 재앵커 2행) · ④ 재실행 67(정적 게이트·배경 45 · `sweep-d14` 11 · DV2 11) · 대조 2(EP4-14e 부분 실행 무효 · EP4-14-look) · SKIP 2(EP-14 재앵커 전 원문) = 결과 파일 130행`. 결과: red 118 · green 7(④ 6 = R8-visible·R4-false·R7-translucent·DV2-empty-icon 확장 · R7-variant·D14-gate 동치 + EP4-14-look) · SKIP 5(④ 3은 재앵커 행이 같은 표에 red).
- 못 잡음(최종): DV2-empty-icon(확장 — verify 5 분류) · EP4-14-look(`check-indicator-look` green — 루트 `<svg>`에서 `view-box` 재추가는 화소 동일, ⑭ 규칙 “불필요”와 일치 · 같은 변이를 `sparkCss.test.ts`가 잡음).
- 원복 확인 7회 모두 `모든 파일 원문 그대로` · spec·결과 [`impl-r6/`](impl-r6/) · 변이 oracle은 모두 파일 단위(디렉토리 oracle 0).

### Product/UX 파생 검토
- 해당 없음 — 앱 코드 0. 정적 게이트는 더 엄격해졌지만(판정 불가 overflow 토큰 red) 현재 트리 발견 4·허용 4 그대로.

### 놓친 잠재 문제 + 대응
- **CI 실패(사용자 요청 “ci 실패 보완”)는 0335 변경과 무관한 시간 초과다.** run `46668461989`(커밋 `5db2998f`, Windows): `history-seed.db.test.ts` ‘S-E1 …’과 `turn-page.db.test.ts` ‘AC7 … 10000 …’이 60s 초과. 직전 green run `46617019460`(`08ee9343`)에서 각각 4.1s·6.4s였고, 그 사이 0335 diff는 scripts 테스트·renderer 테스트 3파일뿐(DB 경로 0). 로컬 Linux 두 파일 26/26 green. 비귀속 — 재실행 근거는 이 커밋의 push가 새 CI run을 만든다.
- `check-right-panel.test.mjs`의 공용 픽스처 `complete`에 `longAnimationFrame: []`을 더했다 — EP-14 판정이 그 필드를 요구하기 때문이고 기존 단언의 기대(`true`)는 그대로다. 0332가 만든 테스트의 입력 변경이라 적어 둔다(EP-13″ 밖이지만 기대값 변경 아님).
- `check-scroll-surfaces --surfaces <부분>`은 대상 밖 등록(`chatTile-*` K1)을 낡은 등록으로 세어 exit 1이다 — 부분 실행을 oracle로 쓰면 red가 잠금이 아니다(EP4-14e가 그 이유로 red였다). 확장 후보로 보고(창 밖).
- EP-14 판정에 “장기 작업이 있으면 LoAF 항목이 있고 그중 하나는 스크립트를 이름한다”를 넣었다 — `scripts: []` 변이(ΔV10 등록)를 모양 검사만으로는 구별할 수 없어서다. 장기 작업이 스타일·레이아웃만인 프레임에서는 거짓 red가 날 수 있다 — 이번 실측 2행 모두 스크립트 있음.

### 구현 보고
| 항목 | 내용 |
|---|---|
| 변경 | 판정 4파일 + `check-transcript-history.mjs`(판정식 import) · 테스트 수정 5(`check-compositor-rules` · `check-scroll-surface-colors` · `check-right-panel` · `TranscriptViewport.prepend` · Claude·OpenCode `Timeline`) · 신규 8(`check-transcript-history-judge` · `AllSessionsView.interaction`·`.virtual` · `useBodySearch` · `useAllSessions` · `ShimmerText.render` · `shimmerSites.render` · `transcript-history/judge.mjs`) |
| 테스트 소스 규칙 | vitest 신규·수정 9파일 — test-budgets(아래 gate) · 풀 가드(필터 없는 실행) · 가짜 시계·`vi.waitFor` 미사용 |
| gate | 가드 6종 OK(append-only skip · doc-inventory · product-naming 2971파일·허용 7 · test-budgets 18 · ui-thread · compositor-rules 발견 4·허용 4) · `eslint ./src ./scripts` 0 error·19 warning(r5와 같은 수) · typecheck exit 0 · `node --test` 1,290/1,290 · 필터 없는 vitest 1,209파일 중 1 failed / 11,471케이스 중 8 failed — 전부 `claude-input.cli.integration`(root CLI 기준선, 손대지 않은 파일) · build·smoke-hosts·smoke-preload OK · Electron 6종(위 강제 지점 표 좌표) exit 0. 첫 gate 실행에서 lint 3·type 4 오류(새 테스트 4파일)를 고친 뒤 lint·typecheck·해당 테스트·영향 변이 9행을 다시 돌렸다(`impl-r6/sweep-after-lint.result.tsv` red 9/9) |
| AC | ✅ AC1′·AC2′·AC3·AC4·AC5·AC6″·AC7′·AC8′·AC10·AC12·AC16′·AC17″·AC18′·AC19·AC21 · ⚠️ AC11(단위만) · AC13(재측정 안 함) · AC14(Windows 사람 실기) · AC15(스트리밍·Git 기준선 동일 실패) |
| 합계 검산 | `✅ 15 · ⚠️ 4 · ❌ 0 = 총 19`(AC18 → AC18′ — 분모 19 그대로. verify 5 ❌ AC18은 판정 도구 실측 `상자 62개 · 하한 위반 0`으로 ✅) |
| 대상 커밋 | `(r6 구현 — 좌표는 INDEX)` |

### Review Signals — 사실만
- D-20·D-23·D-25는 r2~r5와 같은 축(판정 조건·화면 계약 항마다 입력). D-26은 verify 4가 변이 무관 실패를 잡음으로 센 범위였다. 현재 라운드·impl 턴: `r6`.
- 이번 턴의 변이 oracle은 전부 파일 단위였다 — 단위 sweep 121행 2분 19초(verify 5는 디렉토리 oracle로 행당 약 40초).

## [구현자 기입] r7 — verify 6 RETURN_TO_PLAN → ΔV11 (D-30 · EP-14′)

### 설계 리뷰
- 규범 불변 — ΔV11(§25-J) P1~P6을 그대로 구현했다. 판정 2파일(`right-panel/observations.mts` · `check-right-panel.mjs`) · probe 1파일 · 테스트 1파일. 앱 코드 0.
- 선조치 3(seam 추가 — 규칙 칸을 따라 입력을 더함): ① P3 `budgetFrames(frames, now)` — 예산 행 필드를 순수 함수로 떼었다. 계획 oracle(배열 존재)은 `take()` → `[]` 변이를 구별하지 못했다. ② P6 `main(argv, run)` — 종료 코드를 돌려주고 실행부를 주입받는다. `judgeFor([])` 변이는 `--frame-canary` 실행에서 AC13이 우연히 통과하면 green이었다. ③ `passesRightPanel`도 `frame-canary` 행을 프레임으로 다시 판정한다 — 계획 문장 “probe의 `ok`를 쓰지 않는다”를 기본 판정까지 적용해 probe `ok` 항을 동치로 만들었다(P4-ok).
- 리뷰: verify 6 리뷰 필요 여부는 round 56 정정으로 불필요(`--judge 0335` → F 10 → 1).

### 강제 지점 전수 (§10 대조)
| Pair | §10이 적은 지점 | 닫은 지점 | 자리별 oracle 좌표 | 남긴 곳 |
|---|---|---|---|---|
| VP-42 · VP-13 P1 `observeLongFrames` | 지원·`observe` 인자 · 미지원 · 병합 순서 | 4/4 | `check-right-panel.test.mjs` ‘P1 … registers once …’ · ‘P1 … unsupported’ · `gate:xvfb-run -a node scripts/check-right-panel.mjs --frame-canary`(R1-C red) | — |
| P2 `frameRecords` | 필드 8 | 8/8 | ‘P2 frameRecords maps the eight fields …’(서로 다른 값 · 스크립트 2개·0개) | — |
| P3 예산 행 배선 | `take()` · `capturedAt` · 배선 | 3/3 | ‘P3 budgetFrames …’ · `gate:… --frame-canary`(P3-wire red) | — |
| P4 카나리아 | rAF 작업 · `setTimeout` 작업 · 예산 행 뒤(`startedAt`) · 행 push · 4프레임 대기 · `ok` | 5/6 + 동치 1 | `gate:… --frame-canary`(P4-raf · R4 · P4-start · P4-push · P4-wait red, 120 → 50ms 두 자리 red) · `ok`는 동치 — 두 판정 모두 프레임으로 다시 계산(‘P6 …’ `withCanary([])` + `ok: true` → false) | — |
| P5 `canaryAttributed` | `setTimeout` · rAF · invoker 일치 · `/probe.js` · duration ≥ 100 | 5/5 | ‘P5 canaryAttributed …’(입력 7) | — |
| P6 판정·선택 | 두 모드 · 재계산 · 예산 배열 · 시각 순서 · 필수 측정 · `judgeFor` · `main` · 기본 판정의 카나리아 재계산 | 8/8 | ‘P6 passesFrameCanary and judgeFor’ · ‘P6 main exits by the judge …’ | — |

- 자리 검색(마지막 수정 뒤): `rg -n 'long-animation-frame|longAnimationFrame|frameObserver|forcedStyleAndLayoutDuration|sourceFunctionName|observeLongFrames|frameRecords|budgetFrames|canaryAttributed|frame-canary|passesFrameCanary|judgeFor|capturedAt|startedAt' app/scripts/right-panel app/scripts/check-right-panel.mjs` → `site_census.mjs` 검색 47줄 · 목록 35 · 제외 9(`check-right-panel.mjs:76-99` 판정부 `hasFrameAttribution` · `probe.tsx:17-19` import) · **미분류 0**.

### 이번 라운드 수정의 잠금
| 심은 결함 | 출처 | 결과 |
|---|---|---|
| 선택 적대 증거 R1~R6 — `observe` 제거 · `scripts: []` · `sourceURL`↔`sourceFunctionName` 맞바꿈(단위·카나리아 각각) · `setTimeout` 작업 제거 · `/probe.js` 검사 제거 · `judgeFor` 뒤집기 | ΔV11 §10 | red 9/9 |
| 인용 변이(D-30) — verify 6 `EP14-scripts`·`EP14-observe`·`EP14-url`(옛 probe 코드가 사라져 재앵커) | D-30 | R2-C · R1-C · P2-f7에서 red |
| 새 oracle — P3-take · P3-time · P6-main · P6-full-canary · P6-full-array | 이번 턴 seam | red 4 · 동치 1(P6-full-array: `?? []`와 `undefined`·`null` 결과 같음) |
| sweep — P1 7 · P2 8 · P3-wire · P4 7 · P5 5 · P6 5 | ΔV11 규칙 칸 | red 32 · 동치 1(P4-ok) — P6-modes는 첫 실행 green, 감속 모드 실패 입력을 더한 뒤 red |
| ④ 재실행 — r6 `EP14-judge`·`tasks`·`some`·`array`·`key` · verify 6 `V6-ep14-dur0` | 판정·oracle 파일이 바뀜 | red 5 · green 1(V6-ep14-dur0 — 확장, 후보 표 행) · `red → green` 0 |

- 검산: `선택 증거 9 · 인용 변이 0(재앵커 3은 선택·sweep 행과 같음) · 새 oracle 5 · sweep 33 · ④ 6 = 53행` + 재실행 1(P6-modes). 결과: red 50(선택 9 · 새 oracle 4 · sweep 32 · ④ 5) · 동치 2(P4-ok · P6-full-array) · 확장 1(V6-ep14-dur0). 단위 41 + Electron 12.
- 결정성: `--frame-canary` 6회 exit 0(구현 확인 3 · 마지막 gate 3). 첫 실행은 예산 행 `ok: false`(장기 작업 64·39·49ms)였는데도 exit 0 — AC13과 무관.
- 원복 확인 4회 모두 `모든 파일 원문 그대로` · spec·결과 [`impl-r7/`](impl-r7/).

### Product/UX 파생 검토
- 해당 없음 — 측정 스크립트만. 기본 `check-right-panel` 출력에 `frame-canary` 행이 하나 늘고, 카나리아가 실패하면 기본 판정도 실패한다.

### 놓친 잠재 문제 + 대응
- 카나리아의 강제 작업은 `measureRightPanel` 끝에서 돈다. 그 뒤 electron-main이 끌기·폭 제한 측정을 이어 한다. 첫 장기 작업과 그 측정 사이에는 4프레임 대기가 있고, 이번 6회 실행에서 그 측정은 모두 ok였다.
- vitest 전체 1회차에서 기준선 밖 2파일(`test-environment.hostile` · `discovery-cache`)이 실패했다. 둘 다 이번 변경과 닿지 않고 단독 실행 8/8 통과다 — 부하 의존 불안정으로 보이며 2회차 결과를 구현 보고에 적는다.
- `V6-ep14-dur0`(확장)은 그대로다 — 창 밖이라 고칠 의무가 없다.

### 구현 보고
| 항목 | 내용 |
|---|---|
| 변경 | `scripts/right-panel/observations.mts`(`frameRecords`·`observeLongFrames`·`budgetFrames`·`canaryAttributed`) · `scripts/right-panel/probe.tsx`(seam 사용 · `measureFrameCanary`) · `scripts/check-right-panel.mjs`(`frame-canary` 필수 · `passesFrameCanary` · `judgeFor` · `main(argv, run)` · 기본 판정 카나리아 재계산) · `scripts/check-right-panel.test.mjs`(P1~P6 6케이스 추가) |
| 테스트 소스 규칙 | 수정 테스트 1파일(`node --test` 스크립트 — vitest 규칙 대상 아님). test-budgets gate ok |
| gate | 가드 6종 OK(append-only ok since v0.3.1 · doc-inventory · product-naming 2979파일·허용 7 · test-budgets 18 · ui-thread · compositor-rules 발견 4·허용 4) · `eslint ./src ./scripts` 0 error·19 warning(r6과 같은 수) · typecheck exit 0 · `node --test` 1,297/1,297 · vitest 필터 없음 2회차 1,209파일 중 1 failed / 11,471케이스 중 8 failed — 전부 `claude-input.cli.integration`(root CLI 기준선). 1회차는 `test-environment.hostile`·`discovery-cache` 1건씩 더 실패 — 단독 8/8 통과 · `electron-vite build` exit 0 · smoke-hosts OK · smoke-preload OK · Electron `--frame-canary` 3/3 exit 0 · 기본 `check-right-panel` exit 0(이번 실행 장기 작업 0) |
| AC | ✅ AC1′·AC2′·AC3·AC4·AC5·AC6″·AC7′·AC8′·AC10·AC12·AC16′·AC17″·AC18′·AC19·AC21 · ⚠️ AC11(단위만) · AC13(재측정 안 함 — 이번 기본 실행은 장기 작업 0이지만 30창 재측정이 아니다) · AC14(Windows 사람 실기) · AC15(스트리밍·Git 기준선 동일 실패) |
| 합계 검산 | `✅ 15 · ⚠️ 4 · ❌ 0 = 총 19` — 분모 변경 없음 |
| 대상 커밋 | `(r7 구현 — 좌표는 INDEX)` |

### Review Signals — 사실만
- D-30은 좌표가 기록 자리를 실행하지 않은 경우였다. 이번 턴에도 계획 oracle이 규칙 칸보다 좁은 자리가 둘 나왔다(P3 `take()` · P6 `main`) — 둘 다 seam을 떼어 단위 입력으로 닫았다.
- 현재 라운드·impl 턴: `r7`.

---

## [구현자 기입] r8 — verify 7 RETURN_TO_PLAN → ΔV12 (D-31 · EP-14″)

### 설계 리뷰
- 규범 불변 — ΔV12(§25-K) P1′·P4′를 설계 턴 실측과 같은 코드로 구현했다. 판정 1파일(`right-panel/observations.mts`) · probe 1 · 테스트 1. 앱 코드 0. 새 함수·seam 0(round 57 ① — 대기는 `measureFrameCanary` 안 반복문).
- 직전 verify 7 리뷰 필수는 review round 57로 수행됐다(정정 `00929d0c`).

### 강제 지점 전수 (§10 대조)
| Pair | §10이 적은 지점 | 닫은 지점 | 자리별 oracle 좌표 | 남긴 곳 |
|---|---|---|---|---|
| VP-42 P1′ `take()` 보관 (`observations.mts:128-131`) | 보관 · 순서(콜백 → 꺼낸 순) · 이후 콜백 추가 | 3/3 | `check-right-panel.test.mjs` ‘P1′ take keeps drained entries across calls’(`[10,20]` → `[10,20]` → `[10,20,30]`) · P1-queue′·P1-order′·R-P1′ red | — |
| VP-13 P4′ 대기 단계 (`probe.tsx:81-86`) | 귀속 참 → 멈춤 · 2000ms 경과 → 멈춤 · 기록 = 멈춘 뒤 `take()` | 2/3 + 동치 1 | 결정성 `gate:repeat_under_load.sh -n 5 -- xvfb-run -a node scripts/check-right-panel.mjs --frame-canary` → 부하 없음 5/5 · 부하 5/5 · 상한 분기 R4 red · 기록 P4′-record red · 귀속 멈춤은 동치(P4′-break — 지우면 2000ms까지 돌고 같은 마지막 `take()`) | — |
| VP-42 · VP-13 P2 · P3 · P5 · P6 | EP-14′ 그대로(REGRESSION) | 유지 | r7 좌표 · r7 단위 spec 재실행 37 red(아래) | — |

- 자리 검색(마지막 수정 뒤): ΔV11 §10 명령(구현 뒤 술어) → `site_census.mjs` 검색 48줄 · 운반 후보 29 · 목록 39 · 제외 9(`check-right-panel.mjs:76-99` 판정부 · `probe.tsx:17-19` import) · **미분류 0** · 목록만 0. r7 47줄 + `probe.tsx:84` 1줄.

### 이번 라운드 수정의 잠금
| 심은 결함 | 출처 | 결과 |
|---|---|---|
| R-P1′ 보관 제거(r7 `take()` 본문) | ΔV12 선택 적대 증거 | red — ‘P1′ …’만 잡음 |
| R-P4′-revert 대기를 `await waitFrames(4)`로(D-31 재현 · 인용) | ΔV12 선택 적대 증거 | `repeat_under_load.sh -n 5` → 부하 없음 5/5 · **부하 3/5** → exit 1 |
| R-P4′-zero 상한 0 | ΔV12 선택 적대 증거 | red |
| sweep P1′ 3 — P1-queue′(꺼낸 항목 보관 제거) · P1-order′(앞에 붙임) · 이후 콜백(r7 P1-seen 재실행) | ΔV12 규칙 칸 | red 3 |
| sweep P4′ 3 — P4′-break(귀속 멈춤 제거) · R4(상한 분기) · P4′-record(기록 = `[]`) | ΔV12 규칙 칸 | red 2 · 동치 1(P4′-break) |
| 재앵커 — r7 P1-order·P1-queue → P1-order′·P1-queue′ · verify 7 P4-wait·V7-take-before-wait → P4-wait′·V7-take-before-wait′ | ④ 원문이 바뀜 | red 4 |
| ④ 재실행 — r7 단위 spec 41(재앵커 2는 SKIP) · verify 7 Electron 12 | 판정·oracle 파일이 바뀜 | 단위 red 37 · green 2(P6-full-array 동치 · V6-ep14-dur0 확장 — 기존 분류) · Electron red 11 · green 1(P4-ok 동치 — verify 7 수동 2/2와 같음) · `red → green` 0 |

- 검산: `선택 증거 3 · 인용 변이 0(D-31 재현 = R-P4′-revert) · 새 oracle 1(P1′ 테스트 — 민감도는 R-P1′·P1-queue′·P1-order′) · sweep 6 · 재앵커 2(P4-wait′·V7-take-before-wait′ — P1 재앵커 2는 sweep 행과 같음) · ④ 53 = 62행`. 결과: red 56 · 동치 3(P4′-break · P6-full-array · P4-ok) · 확장 1(V6-ep14-dur0) · SKIP 2(재앵커됨). `S/N = 6/6`.
- 결정성 gate(구현 뒤): `repeat_under_load.sh -n 5` → **부하 없음 5/5 · 부하 5/5**. 원복 확인 4회 모두 `모든 파일 원문 그대로` · spec·결과 [`impl-r8/`](impl-r8/).

### Product/UX 파생 검토
- 해당 없음 — 측정 스크립트만. 카나리아가 귀속을 못 보면 2000ms 뒤 실패로 끝난다(이전에는 4프레임 뒤).

### 놓친 잠재 문제 + 대응
- 대기 중 `take()`를 프레임마다 부르므로 P1′ 보관이 없으면 앞에서 꺼낸 항목이 사라진다 — 두 자리를 한 커밋으로 넣었고 R-P1′이 단위에서 잡는다.
- vitest 전체 1회차에서 기준선 밖 2파일(`test-environment.hostile` · `discovery-cache`)이 1건씩 실패했다. 이번 변경과 닿지 않고 단독 8/8 통과다(r7 보고와 같은 쌍) — 비귀속. 2회차 결과는 구현 보고에 적는다.

### 구현 보고
| 항목 | 내용 |
|---|---|
| 변경 | `scripts/right-panel/observations.mts`(P1′ `take()` 보관) · `scripts/right-panel/probe.tsx`(P4′ 귀속될 때까지 대기 · 상한 2000ms) · `scripts/check-right-panel.test.mjs`(P1′ 1케이스) |
| 테스트 소스 규칙 | 수정 테스트 1파일(`node --test` 스크립트 — vitest 규칙 대상 아님). test-budgets gate ok |
| gate | 가드 6종 OK(append-only ok since v0.3.1 · doc-inventory · product-naming 2980파일·허용 7 · test-budgets 18 · ui-thread · compositor-rules 발견 4·허용 4) · `eslint ./src ./scripts` 0 error·19 warning · typecheck exit 0 · `node --test` 1,298/1,298 · vitest 필터 없음 2회차 1,209파일 중 1 failed / 11,471케이스 중 8 failed — 전부 `claude-input.cli.integration`(root CLI 기준선 · 1회차는 비귀속 2파일 더) · 결정성 gate 5/5 · 5/5 · 기본 `check-right-panel` exit 1(AC13 예산 행 장기 작업 51ms 1건 — 비차단, 카나리아 두 모드 귀속 참) · `electron-vite build`·smoke는 `app/src` 변경 0이라 돌리지 않음 |
| AC | ✅ AC1′·AC2′·AC3·AC4·AC5·AC6″·AC7′·AC8′·AC10·AC12·AC16′·AC17″·AC18′·AC19·AC21 · ⚠️ AC11(단위만) · AC13(재측정 안 함 — 이번 기본 실행 장기 작업 1건 51ms) · AC14(Windows 사람 실기) · AC15(스트리밍·Git 기준선 동일 실패) |
| 합계 검산 | `✅ 15 · ⚠️ 4 · ❌ 0 = 총 19` — 분모 변경 없음 |
| 대상 커밋 | `(r8 구현 — 좌표는 INDEX)` |

### Review Signals — 사실만
- D-31은 r7이 같은 조건(부하 없음) 반복으로 결정성을 확인한 경우였다. 이번 턴은 round 57 ③ 도구로 부하 아래까지 재고, D-31 재현 변이가 부하에서 red(3/5)임을 같은 도구로 보였다.
- 현재 라운드·impl 턴: `r8`.

## [검증자 기입] 파생 이슈

| # | 이슈 | 출처 pair / 계약·gate | 대응 방향 | 발견 분류 | disposition | 상태 |
|---|---|---|---|---|---|---|
| D-1 | `list-schedules-1200` 첫 페이지 붙이는 중 장기 작업 51ms(1/4회) | IT-33′ / AC17′ ② | 덩어리 비용 확인·재실행 기록 | 이행 | BLOCKING | 닫힘 — [verify 2](verify.md) |
| D-2 | `before` 커서 입력이 `after` 커서와 같은 값(P03) | UT-33′ / MD-33′ | start ≠ end 창에서 `before` 요청 | 이행 | BLOCKING | 닫힘 — [verify 2](verify.md) |
| D-3 | 끝 행 스피너를 아무 판정도 보지 않음(E02) | IT-33′ / AC17′ ④ | `loading`에서 스피너 단언 | 이행 | BLOCKING | 닫힘 — [verify 2](verify.md) |
| D-4 | AC6′ 판정이 D-035 변이 4개(투명도 제거·약화·scale 4·끝 투명도)를 통과시킴 | VP-06 / AC6′ | 판정식 채택 또는 경계 | 확장 | PLAN_GAP | 닫힘 — [verify 2](verify.md) |
| D-5 | 배열 원천 성장 시 열린 페이지 여유 미충전(⑥) · 길이 변화 분기 미잠금 | UT-33′ | 채택 또는 경계 | 확장 | PLAN_GAP | 닫힘 — [verify 2](verify.md) |
| D-6 | `usePagedList`·`PageEdge` 가드·설정 6항 미관측(여유 1,500px는 중첩 스크롤에서 무효) | IT-33′ | 항목별 채택 또는 경계 | 확장 | PLAN_GAP | 닫힘 — [verify 2](verify.md) |
| D-7 | `before` 짧은 페이지·비동기 `before` 순서 | UT-33′ | 채택 또는 경계 | 확장 | PLAN_GAP | 닫힘 — [verify 2](verify.md) |
| D-8 | 메타 `유효 V`·Ledger 상태 미갱신 | plan | 설계 턴에서 정정 | 기록 | NON_BLOCKING | 닫힘 — [verify 2](verify.md) |
| D-9 | r1.4 `[구현자 기입]` 필드 접힘 | impl | 다음 턴 7필드 | 기록 | NON_BLOCKING | 닫힘 — [verify 2](verify.md) |
| D-10 | AC6″ 판정의 위상 목록 미잠금 — 위상 600 또는 1400 하나를 지워도 `check-indicator-look` exit 0 | VP-30′ / AC6″ · MD-09 `electron-main.mjs:12` | 기록된 위상 집합을 결정 목록과 대조 | 이행 | BLOCKING | 닫힘 — [verify 3](verify.md) |
| D-11 | AC6″ 판정 순수부에 허용 경계 입력 없음 — 허용 0.03→0.06 · 0.02→0.05 green | VP-30′ / AC6″ 검증 수단 | 곡선 ± (허용 + ε) red · ± 허용 ok 입력 | 이행 | BLOCKING | 닫힘 — [verify 3](verify.md) |
| D-12 | AC6″ `beacon-phases` 행의 집합 항(`every`) 미잠금 — 지워도 `node --test` green(V3-ph-every). 순수부 입력은 위상을 빼기만 한다 | VP-30′ / AC6″ · D-10 후속 | 같은 개수의 다른 위상(1120 → 1000) 입력 → 행 ok false | 이행 | BLOCKING | 닫힘 — [verify 4](verify.md) |
| D-13 | 정적 게이트 규칙 칸 분기 입력 공백 — R1 `mousewheel`·`touchstart` · JSX `onTouchStart`·`onTouchMove` · `passive` 키 검사, R2 토큰 `willChange`·`transform-gpu`·`backface-`·`preserve-3d`·`perspective`, R6 — 각 항을 지워도 `check-compositor-rules.test.mjs` green | VP-12·VP-24 / EP-11 | 분기마다 red 입력 | 이행 | BLOCKING | 닫힘 — [verify 5](verify.md) |
| D-14 | R7 같은 접두사 대조 미구현 — `[&_pre]:overflow-auto bg-panel` · `overflow-auto hover:bg-bg`가 통과(⑥) | VP-36 / EP-11′ R7 | 검사기에 접두사 대조 + 두 입력 red | 이행 | BLOCKING | 닫힘 — [verify 5](verify.md) |
| D-15 | 표면 판정 K표 입력 공백 — K3 hover 귀속(`!f.hover`) · K5 경계(정확히 1) · 등록 `match` 불일치 | VP-12·VP-30′ / ΔV6 K표 | 세 입력 | 이행 | BLOCKING | 닫힘 — [verify 5](verify.md) |
| D-16 | 판정 수치 경계 입력 공백 — `look` 40 · ±8% · 97.5% · 3×3 블러 · 99% · 반지름 +1, 배경 동일성 0.1% · 8단계 | VP-30′·VP-06·VP-32 / R-06′ · AC6′ · AC16′ | 수치마다 경계 안·밖 입력 | 이행 | BLOCKING | 닫힘 — [verify 5](verify.md) |
| D-17 | EP-2 ① 당김 열림 미관측 — `setPulling('before')` 제거 green | VP-01′ / EP-2 ① | 당김 표시 단언 | 이행 | BLOCKING | 닫힘 — [verify 5](verify.md) |
| D-18 | 검색 진입 정밀 기준점 미잠금 — `'light'`로 바꿔도 green | VP-07′·VP-25′ / ΔV4 §10 | 검색 진입 뒤 hit test ≥1 | 이행 | BLOCKING | 닫힘 — [verify 5](verify.md) |
| D-19 | `/sessions` 라우트 테스트 없음 — `Route` 제거 green | VP-39·VP-40 / EP-17 ③ | 직접 진입 · 버튼 이동 · 뒤로 | 이행 | BLOCKING | 닫힘 — [verify 5](verify.md) |
| D-20 | R7 단위 입력 공백 — 길이 같은 다른 접두사(`md:overflow-auto lg:bg-bg`) · 템플릿 입력 0 (`startsWith` 항·분할 문자 `` ` ``·`{}` 제거 green) | VP-36 / EP-11′ R7 | 두 입력 red | 이행 | BLOCKING | 닫힘 — [verify 6](verify.md) |
| D-21 | r5가 만든 R7 fail-open — 배경 없는 `overflow-auto!`·`!overflow-auto`가 r5 전 red, 지금 통과 | VP-36 / EP-11 “판정할 수 없는 형태는 red” | 토큰을 못 읽은 overflow는 red + 입력 | 이행 | BLOCKING | 닫힘 — [verify 6](verify.md) |
| D-22 | ΔV4 정밀 기준점 미잠금 — 당김 시작 `TranscriptViewport.tsx:385`·`:392` · 배치 측정 직전 `:750`·`:1144` | VP-07′·VP-25′ / ΔV4 §10 | 자리마다 hit test ≥1 | 이행 | BLOCKING | 닫힘 — [verify 6](verify.md) |
| D-23 | D-018 화면 항목 14개 미잠금 — 발췌·`<mark>`·작업 폴더·빈 상태 2·고정 해제 초점·고정 표시·위치 전달·`divide-y`·debounce·지각 응답 폐기 2·채널 질의 | AT-21·VP-39 / D-018 | 항목마다 입력 | 이행 | BLOCKING | 닫힘 — [verify 6](verify.md) |
| D-24 | VP-39 등록 변이(`allIds` → `recentIds`) · D-019 재조회 미잠금 | VP-39 / D-019 | 다른 칸 입력 red · 최근 목록 변경 → 재조회 | 이행 | BLOCKING | 닫힘 — [verify 6](verify.md) |
| D-25 | 이력 검사 판정식 항 미잠금 — `prevented`·붙는 프레임·프레임 간·총 이동 | VP-02′ / ΔV6 판정식 | 판정식 export + 항마다 실패 입력 | 이행 | BLOCKING | 닫힘 — [verify 6](verify.md) |
| D-26 | EP-2 연쇄 대체 2 · EP-4 ①~⑥·사본 2 = 10자리 미잠금(verify 4 `잡음`은 변이 무관 실패) | VP-01′·VP-05·VP-06·VP-29 / EP-2·EP-4 | 자리별 렌더 단언 | 이행 | BLOCKING | 닫힘 — [verify 6](verify.md) |
| D-27 | AC18 표면 하한 판정 없음 — VP-30′ “표면 하한 미달 red” 심을 자리 0 | UT-09·VP-30′ / AC18 · MD-09 | 표면별 하한(EP-15 대응표) 대조 + 미달 입력 | 이행 | BLOCKING | 닫힘 — [verify 6](verify.md) |
| D-28 | EP-13 표 밖 기존 기대값 변경 4파일(`measure-spinner-perf`·`TranscriptView.harness`·`TurnOutputCards`·`ScrollController.interaction`) | VP-15 / EP-13 | 행 채택(출처 EP-4 ⑦~⑪·EP-5 ③) 또는 기각 | plan 내부 불일치 | PLAN_GAP | 닫힘 — [verify 6](verify.md) |
| D-29 | VP-30′ 변이 “투명 배경 1개·RasterTask 11”의 대상이 ΔV6·ΔV6.4 뒤 없음 | VP-30′ | 이관 pair 또는 폐기 근거 | plan 내부 불일치 | PLAN_GAP | 닫힘 — [verify 6](verify.md) |
| D-30 | EP-14 `probe.tsx` LoAF 기록 2자리(관찰자 등록 · 항목 변환)의 ΔV10 oracle(`check-right-panel.test.mjs`)이 probe를 실행하지 않고, Electron `check-right-panel`은 기준선 exit 1(AC13 ⚠️). 등록 변이 `scripts: []`가 장기 작업 없는 실행에서 green | VP-13 / ΔV10 §10 EP-14 | 결정적 oracle(장기 작업 주입 · 귀속 판정 분리 exit) 또는 경계 선언 | plan 내부 불일치 | PLAN_GAP | 닫힘 — [verify 7](verify.md) |
| D-31 | `--frame-canary`가 결정적이지 않다 — setTimeout 강제 작업의 LoAF 항목이 P4 “4프레임 대기” 뒤에 도착해 CPU 부하에서 4회 중 3회 exit 1(부하 없음 12회 중 1회) | VP-13 / ΔV11 P4 · 운영 gate “결정적 — 필수” | 수집 조건(두 항목이 모일 때까지 + 상한)과 결정성 확인 조건(부하 실행 포함)을 정한다 | 현재 결함 · 계약 정정 필요 | PLAN_GAP | 닫힘 — [verify 8](verify.md) |
| D-32 | P6 규칙 칸 “같은 모드”에 입력이 없다 — `budget`을 다른 모드 행에서 찾아도 `check-right-panel.test.mjs` green(V7-same-mode). 테스트 입력의 `capturedAt`이 두 모드에서 같다 | VP-42 / ΔV11 P6 | 모드마다 다른 `capturedAt`으로, 다른 모드 행으로만 통과하는 입력 → false | 확장(round 57 정정 — 동결 뒤 정정 ΔV11이 처음 쓴 항) | NEXT_HANDOFF(확장) | 후보 표 — [verify 7 정정](verify.md) |
| D-33 | P4′ 귀속 멈춤(`break` 제거 → 판정·기록 같고 대기 +3.7s)과 상한 2000 값(`< 600000` 정상 green · R4+상한 20000도 exit 1)이 잠기지 않는다 — oracle이 판정 exit만 보고 대기 길이를 보지 않는다 | VP-13 / ΔV12 P4′ | 대기 길이·멈춘 시각을 행에 남겨 판정하는 입력 | 확장(창 밖 — ΔV12가 처음 쓴 분기, round 57 ②) | NEXT_HANDOFF(확장) | 후보 표 — [verify 8](verify.md) |
