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
| 상태 | READY |
| V mode | `Baseline V` |
| 기준 V | `none` |
| 이번 V revision | `V1` |
| 유효 V | `V1` |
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
| D-006 | 실행 중 광택(`epitaxy-shine`)은 지금과 같은 모양이다 — 같은 색·띠·속도·방향. 구현은 밝은 글자 사본을 transform으로 움직이는 창 안에 둔다 | “같은 광택 유지” | 사용자 결정(설계 턴) | ACTIVE | — |
| D-007 | 스크롤 시작부터 `scrollend` 뒤 200ms까지 스크롤 중인 상자의 내용은 hover를 갱신하지 않는다. 끝나면 커서 아래 강조를 복원한다. 관성 스크롤 중 첫 클릭은 스크롤을 멈추는 데만 쓰인다. 포인터 버튼이 눌린 동안(드래그 선택·스크롤바 드래그)은 멈추지 않는다 | “스크롤 중 hover 멈춤”(옵션 설명 포함) · 버튼 예외는 0326 드래그 선택 계약 보존 | 사용자 결정 + 설계 | ACTIVE | — |
| D-008 | 0331 AC14′(B1~B5)·0332 AC13(폭 저장→Work) 50ms 예산은 전환 뒤 다시 재고, 남은 장기 작업을 소유자별로 분해해 기록한다. 0건은 완료 조건이 아니다. 남은 원인은 새 handoff 후보 행으로 간다 | “재측정·분해만” | 사용자 결정(설계 턴) | ACTIVE | 0331 D-036 · 0332 D-017의 “다시 시도” 이행 |
| D-009 | 당김 UX를 유지한다. 최상단 도달 시 조회는 즉시 시작한다. 이전 이력 성공 응답이 휠 제스처 중(마지막 휠 뒤 `HISTORY_GESTURE_GAP_MS` 미만)에 도착하면 보관했다가, 제스처가 끝나면 0331 P6(같은 페인트의 앞삽입·당김 제거·보정)을 한 번 한다. 실패는 보관하지 않는다 | passive로는 관성 휠을 막을 수 없다 — 즉시 삽입 +231.73px, 관성 뒤 삽입 −0.27px(조사 턴 실측) | 조사 권고 → 설계 채택 | ACTIVE | 0331 P2 “기본 스크롤 막음” 대체(0331 재개 때 반영) |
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
| 요구가 원인을 겨냥하는가 | **전제 정정 + 요구 유지** — 스크롤 상자는 이미 합성된다. 휠 입력 대기는 1곳뿐이고, 나머지 병목은 스크롤 중 메인 스레드가 하는 부가 작업이다. 요구 문장 “다시 그리지 않고 합성만”이 그 부가 작업까지 덮으므로 범위는 줄지 않는다 | 불투명 배경 없는 overflow 상자도 `OverflowScrolling`·휠 스크롤 Paint 0·Layout 0 (`evidence/probe/causes.out.jsonl` `transparent`) |
| 불투명 배경·명령줄 스위치가 필요한가 | 아니오 — DPR 1에서도 투명 스크롤 상자가 합성된다 | 같은 기록 `transparent` vs `opaque` 동일 |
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
| R-07 | AT-07 / AC7 | 자유 스크롤(배치 변화·앞삽입·검색 없음) 중 스크롤·휠 핸들러가 DOM 조회·`getBoundingClientRect`·`caretPositionFromPoint`·`getComputedStyle`을 실행하지 않는다. 읽던 위치 기준점은 `scrollend`·배치 측정 직전·앞삽입·검색 진입에서만 잡는다 | §10 EP-5·EP-6 자리별 단위 테스트(호출 수 0 · `scrollend` 뒤 정해진 횟수) · 판정 도구 M4(휠 12회 HitTest ≤ 대조군 S13 + 2) | 휠 → 각 표면의 핸들러 |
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

---

> **[구현자 기입]** 이하는 구현 턴에서 채운다. 절차 정본은
> [`handoff-impl/SKILL.md`](../../../.agents/skills/handoff-impl/SKILL.md).
> 모든 impl 턴이 같은 이름의 필드를 다시 채운다. 해당 없는 필드는 `해당 없음`으로 남긴다.

## [구현자 기입] 설계 리뷰

- 동의 / 그대로 진행: …
- 이견 / 현실성 문제: …
- ACTIVE Decision과 충돌하는 설계 발견: …

## [구현자 기입] 강제 지점 전수 (§10 대조)

| Pair | 계약/필드 | §10이 적은 지점 | 닫은 지점 | 재현 명령 / 관측 · 자리별 oracle 좌표 | 운반 항 · 구별 값 · 관측 | 남긴 곳 |
|---|---|---|---|---|---|---|
| VP-… | … | … | … | … | … | … |

- §10 자리 목록 밖에서 본 운반 자리: …
- 직전 verify 고장 이력의 `못 잡음` 행: 해당 없음(verify 전)

| Pair | requiredness | 자기 상태 | 직접 oracle 좌표 | 선택된 적대 증거 결과 |
|---|---|---|---|---|
| VP-… | … | … | … | … |

## [구현자 기입] 이번 라운드 수정의 잠금

| 심은 결함 | 출처 | 이전 라운드 결과 | 실패한 테스트 / 케이스 수 | 결과 |
|---|---|---|---|---|
| … | … | 최초 | … | … |

- 분모 검산: …
- 덮개 회귀: …

## [구현자 기입] Product/UX 파생 검토

| 질문 | 판정 | 후속 |
|---|---|---|
| 새로 만든 사용자 대면 문구·상태에 소비자가 있는가 | … | … |
| seam을 만들려고 production을 재배치했다면 정리 코드가 보던 변수가 여전히 그 스코프에 있는가 | … | … |
| 이번에 만든 실패 경로가 Part I 상태 전이표의 어느 행인가 | … | … |
| 실패가 화면에서 “아무 일도 안 일어남”으로 보이지 않는가 | … | … |
| 늦게 도착한 응답이 화면을 되돌리지 않는가 | … | … |

## [구현자 기입] 놓친 잠재 문제 + 대응

| # | 문제 | 대응 | 근거 |
|---|---|---|---|
| 1 | … | … | … |

### 설계 대비 명시적 차이

- …

| 축 | 대체물에만 있는 실패 모드 | 재확인한 AC·§10 행 / 관측 |
|---|---|---|
| 만료 | … | … |
| 공유 | … | … |
| 재진입 | … | … |
| 다른 무효화 축 | … | … |

## [구현자 기입] 구현 보고

| 항목 | 내용 |
|---|---|
| 변경 파일 | … |
| 실행 명령 | … |
| 관측한 게이트 산출 | … |
| 추가·수정 테스트의 subtree 규칙 | … |
| V-pair 자기확인 | … |
| 강제 지점 전수 | … |
| AC 자기보고 | … |
| 합계 검산 | … |
| 블로커 / 역질문 | … |
| 대상 커밋 | `(r1 구현 — 좌표는 INDEX)` |

## [구현자 기입] Review Signals — 사실만

- …

---

## [검증자 기입] 파생 이슈

| # | 이슈 | 출처 pair / 계약·gate | 대응 방향 | 발견 분류 | disposition | 상태 |
|---|---|---|---|---|---|---|
| — | — | — | — | — | — | — |
