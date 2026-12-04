# Verify — 0332-right-panel-global-depth

> 검증 절차는 [`handoff-verify/SKILL.md`](../../../.agents/skills/handoff-verify/SKILL.md), 협업/상태 머신은 [`docs/handoff/AGENTS.md`](../AGENTS.md).

## verify 1 — RETURN_TO_PLAN

**판정: RETURN_TO_PLAN.** 창 안 확장 후보 2건(D-2 닫기 초점 원점 · D-3 같은 세션 키의 하네스 변경)이 PLAN_GAP이라 설계자가 먼저다. 막는 이행 결함 1건(D-1 — 제목 메뉴 토글이 맨 위가 아닌 타일도 닫는다)이 함께 남는다. 운영 gate와 Electron 실기는 모두 green이고, `check-right-panel.mjs`는 이번 실행에서 50ms 예산까지 통과했다(장기 작업 0건). ⑦ 전수는 끝내지 못했고 잔여를 §4에 적었다.

## 메타

| 항목 | 값 |
|---|---|
| slug | `0332-right-panel-global-depth` |
| 검증자 | Claude Code |
| 일자 | 2026-11-29 |
| 대상 커밋/range | `e20fe57..c4ad10ec`. r1 `d3d4fa10`~`854bcaa5`(Codex) · r1.3 `8e084a4f`(Codex) + `8bdf106d`(Claude) · ΔV5 `c4ad10ec`. 앱 트리는 0331 verify 1과 같은 HEAD(`3c6bc597`) — PR 브랜치 해시, `origin/main` 조상 아님 |
| 구현 전 plan 기준 | V1 `1bbd89d0` · ΔV1 `34c92dc6` · ΔV2 `ae401495` · ΔV3 `d4acd234` · §22 `6e523da0` · ΔV4 `5ff7332a` · ΔV5 `c4ad10ec` |
| V mode / 유효 V | `Delta V` / V1 + ΔV1 … ΔV5 |
| 라운드 | 1 → 2 |
| 상태 | RETURN_TO_PLAN |
| 확장 창 | verify 1회째 — 창 안. ΔV4·ΔV5(사용자 요구 변경) 노드도 창 안 |
| 독립 축(⑥) | 4축 — X-2 닫기 초점 원점 순서 · X-3 뒤로의 대체 원점 · X-8 축소 모션 단계 · X-9 세션 교체 감지의 하네스 항. 발견 2(D-2 · D-3) |
| 열거 sweep(⑦) | 1회째 전수 대상. 이번 실행 15변이(①등록 + ⑦ 표본) — 못 잡음 1(D-1). **전수 잔여 남음**(§4) |
| 발견 분류 | 이행 1 · 확장 2(창 안 PLAN_GAP) · 비귀속 1 |
| 리뷰 필요 여부 | 불필요 — §14 |
| 구현 주체·문맥 | 설계자(V1·ΔV2~ΔV5) = 검증자(Claude). 구현 Codex(r1~r1.3) · Claude(r1.3 마무리) |

## 0. 기준선 / plan 변경 확인

- 구현 커밋의 `plan.md` 변경은 메타 `상태`와 `[구현자 기입]`뿐이다. 규범 행은 모두 `Status: designed` 커밋(위 기준 목록)이 바꿨다 — 기준선 성립.
- Decision 변경: D-003→D-011 · D-006→D-013(PR 리뷰) · D-017(사용자 결정 2026-11-29). 무단 변경 없음.
- AC 변경: AC13 → AC13′(ΔV5). 채점은 현재 plan 원문.

### Plan validity

| 검사 | 판정 | 근거 |
|---|---|---|
| Delta V mode·상속 | 유효 | 메타 `유효 V` |
| NEW/CHANGED ↔ REQUIRED · INHERITED ↔ REGRESSION | 유효 | §20-F · §21 · §23-C · §24-C |
| §10 자리 목록 | 유효 | EP-4·EP-5는 신규 파일이라 구현자가 분기표를 고정했다(§10 주석) — `[구현자 기입]` EP-4″ 9분기 표 |
| 인용 좌표 실재 | 1건 없음 — 보고됨 | VP-06 좌표 `RightPanelFrame.render.test.ts` `AC6 renders one screen …`은 트리에 없다(`rg -l 'AC6 renders one screen' app/src` → 0). 구현자가 VP-22 쪽에 개요·산출물 머리 입력을 더했고, 같은 단언은 `backgroundDetail.render.test.ts`가 닫는다 — 판정에 영향 없음 |
| `SUPERSEDED` 이관 | 유효 | VP-19 → VP-19′(§24-C) |
| 운영 gate | 유효 | §7-A |

## 1. Product & UX / ACTIVE Decision 요약

| Decision | 기대 결과 | production path · 이번 관측 |
|---|---|---|
| D-001·D-011 | 열림·폭 전역 · 기본 Work 360 · Code 520 | `protocol.ts:815~821` · `TweakProvider.tsx:41` · 변이 P1-04c·d red |
| D-002·D-012 | 세션·하네스 이동에 프레임 유지 | `ChatTile.tsx:195` `RightPanelFrame`(key 없음) · P1-02 red |
| D-004 | 스택: 열기·토글 닫기·pop-to·push | `rightPanelStack.ts:51~74` · **X-5: 토글 닫기가 "맨 위" 조건 없이도 green(D-1)** |
| D-013 | 기억 = 사용자 조작으로 바뀐 맨 위 타일 · 대체는 기억 불변 | `rightPanelStore.ts:37~49`·`:52~66` · P1-03 red |
| D-014·D-016 | 산출물·상세의 닫힌 패널 예외 | `rightPanelStack.ts:65~72` · P1-20p·P1-13p red |
| D-017 | 50ms는 관측만 | §9 — 이번 실행은 두 모드 `durations: []` |

## 2. 구현 결과 비판적 검토

| 질문 | 판정 | 근거 |
|---|---|---|
| A가 아닌 B | 어긋남 1 | 토글 진입(`panelActions.tile(id, true)`)의 대상이 스택 중간에 있으면 규칙은 pop-to인데, "맨 위" 항이 잠기지 않았다 — D-1 |
| 늦은 응답 | 정상 | `artifactViewerStore.ts:130·133` 요청 번호·활성 확인 · P1-20 red |
| 정리 경로 | 정상 | `close`는 스택을 비우고 설정 쓰기(`rightPanelStore.ts:48`) |

## 3. 역방향 탐색

- 그리드 음성 검색(§20-G EP-6′ 명령) — `app/`에서 `src scripts` 0줄. 테스트 파일 끝에 `// rightPanelTiles` 한 줄을 넣으면 1줄(VP-07′ 민감도 확인 — 넣고 `git checkout`으로 원복).
- 구현자 보고의 비귀속: `session.selectedSubagentTaskId`·`OPEN_SUBAGENT_TASK`·`selectSubagentTask`가 reducer에만 남음(0334 후보) — 확인만 했다(N-1).

## 4. 증거 재계수

- 이전 verify 없음 — ③④ 해당 없음. 하네스 `mutate.py` 3 spec(E 13 · F 재실행 3 · G 2), 매회 원복 확인 · 끝에 `git status` 깨끗.
- 좁은 oracle = 패널 10파일 108케이스(`rightPanelStore`·`rightPanelStack`·`rightPanelFrameState`·`artifactViewerStore`·`Panel.lifecycle`·`backgroundDetail.render`·`entrypoints.interaction`·`ChatTile.composerLifetime`·`settings-store`·`TweakProvider.store`). 넓은 oracle = `vitest run src/renderer/src/{features/chat,shared,app,pages}` 4,522케이스.

**고장 이력**

| ID | `파일:줄` | 종류 | 바꾼 내용 | 범위 | 결과 | 잡은 테스트 / 근거 | 하한 | 분류 |
|---|---|---|---|---|---|---|---|---|
| P1-04c | `src/shared/protocol.ts:819` | 다른 값 | Code 기본 520 → 360 | 108 | 잡음 | 2 failed | ① VP-01′ | — |
| P1-04d | `renderer/src/shared/theme/TweakProvider.tsx:41` | 다른 값 | `DEFAULTS` Code 360 | 108 | 잡음 | 1 failed | ⑦ EP-1′ ④ | — |
| P1-13 | `features/chat/lib/rightPanelStack.ts:61` | 호출 대체 | pop-to → push | 108 | 잡음 | 3 failed | ① VP-13 · ⑦ EP-4″ ③ | — |
| P1-20p | `rightPanelStack.ts:67` | 고정값 | 산출물 예외 항 `false` | 108 | 잡음 | 2 failed | ① VP-20′ · ⑦ ⑨ | — |
| P1-13p | `rightPanelStack.ts:68~70` | 고정값 | 상세 예외 항 `false` | 108 | 잡음 | 4 failed | ① VP-13′ · ⑦ ⑨′ | — |
| P1-20 | `features/chat/store/artifactViewerStore.ts:133` | 제거 | 결과 뒤 활성 확인 | 108 | 잡음 | 1 failed | ① VP-20 · ⑦ EP-10 ② | — |
| P1-04h | `features/chat/lib/rightPanelFrameState.ts:11` | 제거 | host 자르기 | 108 | 잡음 | 1 failed | ① VP-04′ · ⑦ EP-5 ③ | — |
| P1-03 | `features/chat/store/rightPanelStore.ts:61` | 다른 값 | 세션 교체 대체가 기억을 덮음 | 108 | 잡음 | 4 failed | ① VP-03′ · ⑦ EP-4″ ⑧ | — |
| X-2 | `rightPanelStore.ts:104` | 맞바꿈 | 닫기 초점 `stack[0].origin ?? top.origin` → 순서 뒤집기 | 4,522 | **못 잡음** | — | ⑥ | 확장(D-2) |
| X-3 | `rightPanelStore.ts:100` | 제거 | 뒤로의 `fallbackOrigin` 인자 | 108 | 잡음 | 1 failed | ⑥ | — |
| X-5 | `rightPanelStack.ts:59` | 제거 | 토글 닫기 조건의 `index === stack.length - 1 &&` 항 | 4,522 | **못 잡음** | — | ⑦ EP-4″ ② 항 | **이행(D-1)** |
| X-8 | `rightPanelFrameState.ts:17` | 제거 | 열기의 `‖ reduced` 항 | 108 | 잡음 | 1 failed | ⑥ · ⑦ EP-5 ① | — |
| X-9 | `rightPanelStore.ts:57` | 고정값 | 세션 교체 감지의 `backend` 항 `false` | 4,522 | **못 잡음** | — | ⑥ | 확장(D-3) |
| P1-02 | `features/chat/components/ChatTile.tsx:195` | 다른 값 | 프레임에 `key={backend}` | 패널·ChatTile 152 | 잡음 | 1 failed | ① VP-02′ | — |
| P1-22 | `harnesses/claude/rightpanel/SubAgentTileContent.tsx:59` | 다른 값 | 정본 선택 머리에 자체 뒤로 되살림 | 152 | 잡음 | 7 failed | ① VP-22(정본) | — |

- 검산: 시도 15 = 잡음 12 · 못 잡음 3 · 동치 0. 못 잡음 분류: 이행 1(X-5) · 확장 2(X-2 · X-9).
- 판정 도구 민감도(VP-19′ 등록 (a)(b), 이번 실행 기록을 복사해 고침): `surface-toast-open` `ok:false` → `ok:false` · 축소 `long-task-observation` 삭제 → `ok:false`(모드당 1건 위반) · `durations: "52"` → `ok:false` · 일반 모드 `durations: [52]`·`ok:false`(예산만 실패) → `ok:true`. 4/4 기대대로.

### ⑦ 전수 잔여 (verify 2로 넘어감)

| 열거 묶음 | 자리·분기 | 이번에 돌림 | 잔여 |
|---|---|---|---|
| EP-1′ | 6 | ①④ 기본값 | ②③⑤⑥ |
| EP-2 | 17 진입점 | 0 | 전부 |
| EP-3′ | 7 | ① 프레임 배치 | ②~⑦ |
| EP-4″ | 9분기 | ②항 · ③ · ⑧ · ⑨ | ①④⑤⑥⑦ |
| EP-5 | 4 | ①(축소 항) · ③ | ②④ |
| EP-6′ | 음성 검색 | 민감도 1 | — |
| EP-7 · EP-8 | Electron | gate green | 등록 변이(스냅·고정폭) |
| EP-9 | 소유자 20 · 표면 33 | 0 | 전부 |
| EP-10 | 7 | ② | ①③~⑦ |
| EP-11 A · B · ⑨′ | 8 · 13 · 1 | A 정본 머리 · ⑨′ | A 나머지 7 · B 13 |
| EP-12 | 5 | 판정 도구 (a)(b) | `probe.tsx` 행 · 필수 측정 이름 |
| 등록 변이 미실행 | VP-04(전환 클래스) · VP-05(즉시 unmount) · VP-17 · VP-18 · VP-22(구 모델·OpenCode) | 0 | 전부 |

## 5. V-pair closeout

"미판정"은 ⑦ 잔여로 이번에 독립 판정하지 못했다는 뜻이고 PASS로 세지 않는다.

| Pair | 결과 | 근거 |
|---|---|---|
| VP-13 · VP-13′ (MD-01 ↔ UT-01) | **PAIR_FAIL** (root) | D-1 — EP-4″ ② "맨 위" 항을 잠그는 입력 없음 |
| VP-06 (R-06 ↔ AT-06) | BLOCKED_BY:VP-13 | 같은 스택 규칙 |
| VP-01′ · VP-02′ · VP-03′ · VP-04′ · VP-20 · VP-20′ · VP-22 | 미판정 — 등록 변이 잡음 · ⑦ 잔여 | §4 |
| VP-07′ · VP-15 | 미판정 — 음성 0 · 민감도 확인 · 짝 양성(VP-06) BLOCKED | §3 |
| VP-19′ | 미판정 — 좌표 ② `ok:true` · 등록 (a)(b) 확인 · ⑦ EP-9 잔여 | §4 · §9 |
| VP-10 · VP-17 · VP-18 · VP-27 | 미판정 — Electron gate green · 등록 변이 미실행 | §9 |
| 나머지 | 미판정 — ⑦ 잔여 | §4 |

- AC 합계: ✅ 0 · ⚠️ 14 · ❌ 1(AC6 — D-1) = 15. 자기보고 14/15(`8bdf106d` trailer)와 다르다 — pair 잠금 없이 ✅를 주지 않는다.

## 9. 게이트

0331 verify 1과 같은 앱 트리(HEAD `3c6bc597`)라 그 실행을 공유한다 — 가드 5종 PASS · lint 0 error·15 warning · typecheck 0 · vitest 11,190 passed · 8 failed(전부 `claude-input.cli.integration.test.ts` root 서명, 범위 밖 파일) · `node --test` 1,230/1,230 · build + smoke 2종 PASS. 0332 전용:

| Gate | 결과 | 관측 |
|---|---|---|
| `xvfb-run -a node scripts/check-right-panel.mjs` | PASS | exit 0 · records 130 · 두 모드 `long-task-observation` `durations: []` |
| `judge-without-budget.mjs`(AC13′) | PASS | `ok:true` · errors 0 · records 130 |
| EP-6′ 음성 검색 | PASS | 0줄 · 민감도 0 → 1 |

## 11. Repository operation checks

- trailer 파싱: `8e084a4f`·`8bdf106d` 모두 키를 돌려준다(`Criteria-Met: 14/15`). `8e084a4f` 제목이 `<type>(<scope>):` 형식이 아니다 — 구현자가 보고했고 공유 이력이라 그대로 둔다(N-2).
- 좌표: 위 해시 `git cat-file -t` = commit, 모두 `origin/main` 조상 아님 — 병합 뒤 교정 필요.
- `[구현자 기입]` r1.3 7필드 7/7.

## 13. Finding disposition

| # | finding | 분류 · 근거 | 귀속 | disposition |
|---|---|---|---|---|
| D-1 | 토글 닫기 조건에서 "맨 위" 항을 지워도 4,522케이스 green(X-5). 제목 메뉴로 스택 중간의 타일(예: [plan, diff]에서 plan)을 고르면 규칙은 그 층까지 pop인데, 변이 코드는 패널을 닫는다 | 이행 — §10 EP-4 규칙 칸 "맨 위 = X면 닫기(토글 진입만) · 스택에 X면 그 층까지 pop" | VP-13 · EP-4″ ② | BLOCKING — 토글 입력 + 스택 중간 대상 입력을 `rightPanelStack.test.ts`에 |
| D-2 | 닫기 초점 원점의 순서(뿌리 층 원점 → 맨 위 층 원점)를 맞바꿔도 green(X-2) | 확장 — §5 "닫기 뒤 초점은 진입 원점 또는 transcript"는 깊이 > 1에서 어느 층의 원점인지 정하지 않는다 | VP-06 · D-008 | PLAN_GAP — 채택(규칙·입력 고정) 또는 경계 |
| D-3 | 세션 교체 감지에서 `backend` 비교를 지워도 green(X-9) — 같은 세션 키에서 하네스만 바뀌는 입력이 없다 | 확장 — EP-4 ⑦ `switchSession(kind, backend)`는 같은 키의 하네스 변경이 생기는지 적지 않는다(생기지 않으면 동치) | VP-03′ · EP-4″ ⑦ | PLAN_GAP — 채택 또는 경계(동치 근거 기록) |
| N-1 | 상세 선택의 옛 reducer 상태 3종이 화면 소비처 0 | 비귀속 — 0334 정리 후보 | — | NON_BLOCKING |
| N-2 | `8e084a4f` 커밋 제목 형식 | 비귀속 — 커밋 프로토콜 | — | NON_BLOCKING |

### 발견 원장 — verify 1

| ID | disposition | 직전 상태 | 이번 결과 | 직전 기록 | 증거 |
|---|---|---|---|---|---|
| D-1 | BLOCKING | — | 열림 | — | 새 실행 |
| D-2 | PLAN_GAP | — | 열림 | — | 새 실행 |
| D-3 | PLAN_GAP | — | 열림 | — | 새 실행 |
| N-1 | NON_BLOCKING | — | 열림 | — | 기존 증거 재분류 |
| N-2 | NON_BLOCKING | — | 열림 | — | 기존 증거 재분류 |

## 14. Review Signals

| 리뷰 필요 여부 | 근거 | 검토할 질문 |
|---|---|---|
| 불필요 | verify 1회째 · 의무 트리거 없음. ⑦ 분모 규모의 질문은 0331 verify 1 §14 권고가 이미 올렸다 | — |

- 독립 축(⑥) 발견: 2(D-2 · D-3, 모두 확장).

## 15. 결론

- 상태: **RETURN_TO_PLAN** — verify 1회째(창 안).
- 리뷰 필요 여부: 리뷰 불필요 — 의무 트리거 없음, 같은 질문은 0331 verify 1에 있다.
- pair: root PAIR_FAIL 1(VP-13·13′) · BLOCKED_BY 1(VP-06) · 나머지 미판정(⑦ 잔여).
- PLAN_GAP: D-2 · D-3 → 설계자가 새 Delta V로 정정. BLOCKING: D-1 → 정정 뒤 구현.
- gate: 전부 green · `check-right-panel.mjs` 130/130 · exit 0(이번 실행은 50ms 예산도 통과 — 관측값).
- 다음 단계: 설계자(Claude) ΔV6 → `plan/READY` → 구현 → verify 2(⑦ 잔여 포함).

---

## verify 2 — RETURN_TO_PLAN

**판정: RETURN_TO_PLAN.** verify 1의 PLAN_GAP 두 건(D-2 닫기 초점 원점 · D-3 같은 키의 하네스 변경)에 답한 설계 턴이 없어 그대로 열려 있다 — 보드의 보류(§25-H, “0335 먼저”) 동안 ΔV6~ΔV9 사용자 요구만 구현됐다. 막는 이행 결함은 둘이다 — verify 1의 D-1(토글 닫기 “맨 위” 항)이 여전히 잠기지 않았고(X-5 재실행 green), ΔV6 EP-14 ②(`RightPanelFrame`이 공통 열림 전환 훅을 쓴다)를 구현자가 “남긴 곳”으로 둔 채 IMPL_DONE했는데 그 oracle `check-right-panel.mjs`도 그 자리를 재지 못한다(D-4). ΔV7~ΔV9 구현자 sweep 재실행은 덮개 회귀 0이다. 사용자가 이번에 0332 검증을 직접 요청해 보류 중에도 verify 2를 돌렸다.

### 메타

| 항목 | 값 |
|---|---|
| 일자 | 2026-12-01 |
| 대상 커밋/range | `17377100..d1b7e193`의 0332 커밋 — ΔV6 설계 `3fd7a873` · r1.4 `7fd8af34` · ΔV6 정정 `81920c5c` · r1.4.2 `61ce221b` · ΔV7 `b464b3e5` · r1.5 `6c166d8c` · ΔV8 `d405237a` · r1.6 `9cfbcf7f` · `Handoff: none` `25916e63`(아이콘 40px) · ΔV9 `4f5a2083` · r1.7 `3d947848`. PR 브랜치 해시, `origin/main` 조상 아님 |
| 구현 전 plan 기준 | verify 1 기준 목록 + 위 설계 커밋 |
| V mode / 유효 V | `Delta V` / `V1 + ΔV1 … ΔV9` |
| 라운드 | 2 → 3 |
| 상태 | RETURN_TO_PLAN |
| 확장 창 | verify 2회째 — 창 안. ΔV6~ΔV9(사용자 요구) 노드는 이번이 그 뒤 첫 verify라 verify 3까지 창 안 |
| 독립 축(⑥) | 1축 4입력 — ΔV9 내장 서비스 점·글: 자격증명 서비스의 `none`·`valid`·`expired`·`unknown` 네 상태에서 `providerTone`과 `providerRowMeta.statusKey`가 서로 맞는가(`none` → amber + ‘인증 필요’). 연결 정보(`connection`)는 로그인 프리 행에만 실린다(`connection-views.ts:83-88`)는 것도 확인 — green, 발견 0 |
| 열거 sweep(⑦) | ΔV7~ΔV9 범위: 구현자 spec 재실행 48행(r1.5 17 · r1.6 19 + 재앵커 1 · r1.7 12) + 재앵커 2 + verify 1 못 잡음 3. ΔV6 EP-14 ② 1(Electron). **전수 잔여: verify 1 §4 표의 잔여 전부 + ΔV6(EP-13~EP-18) 자리·분기 — r1.4 spec이 저장되지 않아(`impl-r1.4/` 없음) 다시 돌릴 원문이 없다** — verify 3의 ⑦ 범위 |
| 발견 분류 | 이행 2(D-1 계속 · D-4 새) · 확장 2(D-2·D-3 계속, 창 안 PLAN_GAP) · 비귀속 0 |
| 리뷰 필요 여부 | 불필요 — 아래 Review Signals |
| 구현 주체·문맥 | 설계자 = 구현자(r1.4~r1.7, Claude) = 검증자(Claude) |

### 0. 기준선 / plan validity

- verify 1 뒤 설계 커밋(ΔV6~ΔV9)과 구현 커밋이 갈려 있다. 구현 커밋의 plan 변경은 `[구현자 기입]`과 메타 상태뿐인지 r1.7 `3d947848`로 표본 확인했다.
- **열린 PLAN_GAP**: verify 1 D-2(VP-06 · D-008 — 깊이 > 1에서 닫기 초점 원점의 층)와 D-3(VP-03′ · EP-4″ ⑦ — 같은 세션 키의 하네스 변경)은 §25-H가 “보류 그대로”로 적었을 뿐 채택·경계 결정이 없다. 이번 재실행에서도 두 변이가 green이다(V1-D2 · V1-D3, 5,152케이스).
- ΔV6 EP-14 ②: §25-E 원문 “`RightPanelFrame.tsx:113~134` 인라인 상태기계를 ①로 바꾼다 | AC17 · VP-32”. 같은 절의 선언 경계 ①은 “`check-right-panel.mjs`·실제 Chromium 프레임 측정은 이 환경(Electron 바이너리 없음, exit 3)에서 돌리지 못한다”인데, 지금 컨테이너에는 Electron이 있어 이번에 돌렸다 — 경계의 전제가 이 환경에서는 성립하지 않는다.

### 1. 증거 재측정 — 고장 이력

- 하네스: `mutate.py` · spec·결과 [`verify-r2/`](verify-r2/)(`sweep.*` · `sweep-reanchor.*` · `right-panel-*.log`). oracle: ΔV7~ΔV9 행은 구현자 spec 그대로(`vitest run src/renderer/src/features/skills`, 162케이스), verify 1 행은 `vitest run src/renderer`(5,152케이스). 원복 `# 원복 확인: 모든 파일 원문 그대로` · `git status` 앱 변경 0.
- 하한: ① ΔV7~ΔV9 등록 변이(구현자 spec 안) · ③ verify 1 `못 잡음` 3(X-5 · X-2 · X-9) · ④ r1.5~r1.7 `잡음` 행 전부(같은 oracle 파일이 이후 턴에 바뀌었다) · ⑤ 구현자 spec의 색 맞바꿈(V9-27b 등) · ⑥ 메타 · ⑦ 메타.

| ID | 자리 | 종류 | 직전 결과 | 결과 | 근거 | 분류 |
|---|---|---|---|---|---|---|
| V1-D1 (= X-5) | `rightPanelStack.ts:59` 토글 닫기 조건의 `index === stack.length - 1 &&` 항 | 제거 | 못 잡음 | **못 잡음** | `vitest run src/renderer` 5,152 passed | **이행 → D-1(계속)** |
| V1-D2 (= X-2) | `rightPanelStore.ts:104` 닫기 초점 원점 순서 뒤집기 | 맞바꿈 | 못 잡음 | 못 잡음 | 같음 | 확장 → D-2(계속) |
| V1-D3 (= X-9) | `rightPanelStore.ts:57` 세션 교체 감지의 `backend` 항 제거 | 제거 | 못 잡음 | 못 잡음 | 같음 | 확장 → D-3(계속) |
| **S32-08′** | `RightPanelFrame.tsx:113` `useSidePaneOpenTransition(t.open, reduced)` → `(t.open, true)` — 일반 모션에서도 폭 전환 없이 즉시 | 고정값 | 못 잡음(구현자 단위) | **못 잡음** | `xvfb-run -a node scripts/check-right-panel.mjs` → ΔV5 판정 도구 `ok:true`(132행 · 기준 실행도 `ok:true`). 원본 `passesRightPanel` 차이는 축소 모드 `long-task-observation` 하나뿐(장기 작업 관측) | **이행 → D-4** |
| r15:* 13 · r16:* 18 · r16a:V7-20a-re · r17:* 12 | ΔV7~ΔV9 구현자 spec | 구현자와 같음 | 잡음 | 잡음 44 | 같은 oracle에서 red — `red → green` 0 | — |
| r15:V7-21k · V7-21n | 하네스 로고 경로 | — | 잡음 | SKIP(원문 없음) | D-034가 그 동작을 없앴다(r1.6 보고 · `rg showHarness` 0) | 닫힘 |
| r15:V7-21m | 관측 줄 조기 반환 | — | 잡음 | SKIP | ΔV8 “본문 세션 줄 제거” — V8-25b로 옮겨 감(r1.6 보고) · V8-25b red | 닫힘 |
| r15:V7-20a | 카드 점 | — | 잡음 | SKIP | 재앵커 V7-20a-re red | — |
| r16:V8-24h → V8-24h-re · re2 | `ExtensionsCatalogView.tsx:176-179` 사용자 MCP 상세 `connection` 전달 제거 · 자원 목록 비움 | 제거·빈 값 | 잡음 | 잡음 2 | ΔV9가 같은 호출에 `{ needsAuth }`를 더해 원문이 바뀌었다 — 같은 실수를 지금 자리에 심음 | — |

- 검산: `sweep` 52행 = 잡음 44 · 못 잡음 3 · SKIP 5 · 재앵커 2행 = 잡음 2 · Electron 1행 = 못 잡음 1 → 잡음 46 · 못 잡음 4(이행 2 · 확장 2) · SKIP 5(닫힘 3 · 재앵커로 대체 2).
- verify 1 고장 이력의 나머지 `잡음` 12행(P1-*·X-3·X-8)은 이번 diff가 그 파일(`rightPanelStack.ts`·`rightPanelStore.ts`·`rightPanelFrameState.ts`·`artifactViewerStore.ts`·`ChatTile.tsx`)을 바꾸지 않아 ④ 범위 밖이다(`git diff --stat 17377100..HEAD` 해당 5파일 중 r1.4가 `rightPanelFrameState.ts`만 재수출로 바꿈 — P1-04h·X-8은 ⑦ 잔여로 함께 다시 본다).

### 2. V-pair closeout

| Pair | 결과 | 근거 |
|---|---|---|
| VP-40 (R-27 · MD-08, AC33) | PASS | r17:* 12 red · ⑥ 4입력 |
| ΔV7·ΔV8 pair(EP-19~EP-26) | PASS(구현자 spec 재실행) — ⑦ 항목 단위 독립 판정은 잔여 | r15·r16 red · SKIP 3 닫힘 |
| VP-32 (ΔV6 공통 열림 전환) | **PAIR_FAIL** (root) | D-4 — EP-14 ② |
| VP-13 (EP-4″) | **PAIR_FAIL** (root) | D-1 |
| VP-06 · VP-03′ | PLAN_GAP 대기 | D-2 · D-3 |
| VP-19′ (AC13′) | PASS(관측) | `check-right-panel` + ΔV5 판정 `ok:true` · 132행(두 모드 × 66) · 장기 작업 관측 일반 57ms · 축소 51ms |
| 그 밖 | 미판정 — ⑦ 잔여 | verify 1 §5 그대로 |

- AC: 이번에 독립 판정한 것은 AC13′ ✅ · AC33 ✅. 나머지는 verify 1 판정 유지 또는 ⑦ 잔여(PASS로 세지 않는다). 구현 보고 합계(r1.7 “전체 AC 분모 30 → 31”)는 이번에 다시 세지 않았다.

### 3. 현재 변경의 운영 gate

[0335 verify 2 §3](../0335-compositor-scroll/verify.md)와 같은 HEAD `d1b7e193` 실행 — 가드 6종 · lint 0 error · typecheck 0 · vitest 기준선 1파일(root CLI) · `node --test` 1,269/1,269 · 빌드·스모크 PASS. `check-right-panel.mjs` 기준 실행 exit 1(장기 작업 관측 행) · ΔV5 판정 `ok:true`.

### 4. Repository operation checks

- INDEX 대상 커밋: 위 메타의 해시 기입. trailer: 구현 커밋 `6c166d8c`·`9cfbcf7f`·`3d947848` → Agent·Handoff·Status·Criteria-Met·(Criteria-Pending)·Verified-By·Co-Authored-By·Claude-Session · 설계 `b464b3e5`·`d405237a`·`4f5a2083` → Agent·Handoff·Status·Co-Authored-By·Claude-Session · `25916e63` → `Handoff: none`(한 줄 크기 변경 — 0332 화면이지만 사용자 요청 한 줄이라 카브아웃 범위).
- r1.4 sweep spec·결과 파일이 저장되지 않았다(`impl-r1.4/` 없음 — r1.5~r1.7은 있다). 다음 verify가 ΔV6 등록 변이를 다시 돌릴 원문이 plan 표의 서술뿐이다(D-5 기록).
- `[구현자 기입]` r1.4.2(`61ce221b`)는 짧은 표 하나로 접혔다 — 정정 턴이라 막지 않고 기록한다.

### 5. Finding disposition

| # | finding | 분류 · 근거 | disposition | 후속 |
|---|---|---|---|---|
| D-1 | 토글 닫기 “맨 위” 항이 잠기지 않음(X-5 재실행 green) | 이행 — EP-4″ ② · VP-13 | BLOCKING(계속) | 구현: 토글 + 스택 중간 대상 → pop-to |
| D-2 | 닫기 초점 원점 순서(깊이 > 1) | 확장 — verify 1 그대로 | PLAN_GAP(계속) | 설계: 채택 또는 경계 |
| D-3 | 같은 세션 키의 하네스 변경 감지 | 확장 — verify 1 그대로 | PLAN_GAP(계속) | 설계: 채택 또는 경계(동치 근거) |
| D-4 | ΔV6 EP-14 ② `RightPanelFrame`의 공통 열림 전환 배선이 잠기지 않음 — 구현자가 “남긴 곳”으로 둔 채 IMPL_DONE, oracle `check-right-panel.mjs`도 즉시 전환 변이에 `ok:true` | 이행 — §25-E EP-14 ② 자리 원문 · 남긴 곳이 있는 pair는 SELF_PASS가 아니다 | BLOCKING | 구현: 프레임 렌더 테스트(일반 모션 열기 첫 프레임 폭 0 → 정착)로 좌표를 두거나 판정에 전환 프레임 측정을 더함. 설계: §25-E 선언 경계 ①(Electron 없음) 문장 정정 |
| D-5 | r1.4 sweep spec·결과 미보존 | 기록 | NON_BLOCKING | 다음 구현 턴이 ΔV6 spec을 `impl-r*/`에 남긴다 |

### 발견 원장 — verify 2

| ID | disposition | 직전 상태 | 이번 결과 | 직전 기록 | 증거 |
|---|---|---|---|---|---|
| D-1 | BLOCKING | 열림 | 열림 | — | 새 실행(X-5) |
| D-2 | PLAN_GAP | 열림 | 열림 | — | 새 실행(X-2) |
| D-3 | PLAN_GAP | 열림 | 열림 | — | 새 실행(X-9) |
| D-4 | BLOCKING | — | 열림 | — | 새 실행(Electron) |
| D-5 | NON_BLOCKING | — | 열림 | — | 기존 증거 재분류 |

- F(2) = 4(D-1~D-4).

### Review Signals

| 리뷰 필요 여부 | 근거 | 검토할 질문 |
|---|---|---|
| 권고 | verify 1의 PLAN_GAP 2건이 4개 설계 턴(ΔV6~ΔV9) 동안 답 없이 남았다 — 보류 중에도 사용자 요구 ΔV는 계속 쌓였고, 보류 표(§25-H)가 열린 gap을 “겹침 없음”으로만 적었다 | 보류 중인 handoff에 새 ΔV를 더하는 설계 턴이 열린 `PLAN_GAP`을 먼저 닫거나 명시적으로 이월하도록 `handoff-plan`이 요구해야 하는가 |

- 사실: ⑦ 전수 잔여가 두 회차 연속 이월됐다. 구현자가 “남긴 곳”을 적은 채 IMPL_DONE으로 넘겼다(EP-14 ② · r1.4). 독립 축(⑥) 발견 0.

### 결론

- 상태: RETURN_TO_PLAN · verify 2회째. 라운드 2 → 3, 다음 주체 설계자 — 보드의 보류(0335 PASS 뒤)는 그대로 둔다.
- 다음 단계: 설계자가 D-2·D-3을 채택 또는 경계로 정하고 D-4의 선언 경계 문장을 고친다(별도 설계 커밋) → 구현자는 D-1·D-4 입력 + 채택 항목 + ΔV6 spec 보존.

## verify 3 — FAIL

**판정: FAIL.** verify 1·2 막는 발견 4건(D-1 토글 “맨 위” 항 · D-2 닫기 초점 순서 · D-3 같은 키 하네스 변경 · D-4 프레임 전환 배선)은 모두 닫혔다 — 인용 변이 X-5·X-2·X-9·S32-08이 넓은 oracle(`src/renderer` 7,144케이스)에서 red다. 남은 막는 결함은 둘이다. ΔV6 EP-15 ①·⑤(Claude·OpenCode `ToolGroup`의 `<Collapsible open>`)에는 §10이 적은 직접 oracle `ToolGroup.collapse.test.ts`가 없다. 그래서 그 자리의 열림 값을 `true`로 고정해도 4,841케이스가 green이다(D-6, 이행 — ⑦ 잔여에서). 같은 키의 종류 변경이 프레임 effect를 다시 돌리는 edge도 잠기지 않았다 — `kind` 의존·`current` 항을 지워도 chat 3,551 green(D-7, 이행 — ⑥에서). PLAN_GAP은 없다.

### 메타

| 항목 | 값 |
|---|---|
| 일자 | 2026-12-02 |
| 대상 커밋/range | `7bbde56..4a6091e`의 0332 커밋 — ΔV10 설계 `3b8b879` · r3 구현 `4a6091e`. PR 브랜치 해시 — `origin/main`(`d8684684`) 조상 아님 |
| 구현 전 plan 기준 | ΔV10 `3b8b879` |
| V mode / 유효 V | `Delta V` / V1 + ΔV1 … ΔV10 |
| 라운드 | 3 → 4 |
| 상태 | FAIL |
| 확장 창 | verify 3회째 — 창 밖. ΔV6~ΔV9(사용자 요구) 노드는 이번까지 창 안. ΔV10은 설계 정정이라 새 창 없음 |
| 독립 축(⑥) | 1축 2변이 — 같은 키의 **종류** 변경(E11)이 프레임을 지나는 edge: effect 의존 배열의 `kind` 항 제거(I6-kdep) · 교체 전 렌더 판정 `current`의 `kind` 항 제거(I6-kcur). 구현자 spec은 같은 두 자리의 `backend` 항만 심었다(R4-03 · R4-04). 결과 chat 3,551 green 2/2 → D-7 |
| 열거 sweep(⑦) | 범위: ΔV10 열거 28(구현자 spec 30변이 재실행) + 직전 실패(③ 4행) + diff가 닿은 `잡음`(④ verify 1 8행 — oracle 파일 `rightPanelStore.test.ts`·`entrypoints.interaction.test.ts`가 바뀌었다) + 전수 잔여 중 ΔV6 EP-13·EP-14 ①·EP-15 18변이. 못 잡음 2(E15-1 · E15-5) · 동치 1(E14-1c). **남긴 전수 잔여: verify 1 §4 표 전부(EP-1′ ②③⑤⑥ · EP-2 17 · EP-3′ ②~⑦ · EP-4″ ①④⑤⑥ · EP-5 ②④ · EP-9 · EP-10 ①③~⑦ · EP-11 A 7 · B 13 · EP-12 · 등록 변이 VP-04·05·17·18·22) + ΔV6 EP-14 ③(`SidePaneSlot`) · ΔV7·ΔV8 EP-16~EP-18 항목 단위** |
| 발견 분류 | 이행 2(D-6 · D-7) · 현재 0 · 확장 0 · 경계 0 · 비귀속 0 |
| 리뷰 필요 여부 | 불필요 — `--judge` exit 0(§6) |
| 구현 주체·문맥 | 설계자(ΔV10) = 구현자(r3) = 검증자(Claude) |

### 0. 기준선 / plan validity

- 구현 커밋 `4a6091e`의 plan 변경은 메타 `상태` 줄과 `[구현자 기입] r3` 절뿐이다. 규범 행 변경 0 — 기준선 성립.
- 창 밖 ΔV(ΔV10)의 새 열거 항목 출처: EP-4‴ ⑦′·EP-28은 verify 1·2의 창 안 확장 후보(D-2·D-3) 채택 · EP-14 ②′는 이행 결함 D-4의 좌표 — 모두 출처 있음(ΔV10은 verify 2회째 뒤 마지막 설계 턴이다).
- 구현자의 입력 확장 3건(⑦′ ⑥·⑦·(iv))은 입력 칸이 규칙 칸보다 좁았던 경우의 선조치다. 규칙 칸과 기대가 같아 PLAN_GAP 아님.
- §10 목록: EP-4‴ ⑦′·EP-28 검색을 r3 트리에서 다시 돌리면 각각 13줄 · 미분류 0(구현자 보고와 같음 — `closeFocus`로 7줄 밀림).

### 1. 증거 재측정 — 고장 이력

- 하네스 `mutate.py` · spec·결과 [`verify-r3/`](verify-r3/)(`v3.*` = 구현자 spec 30 + ③④ 12 · `x3.*` · `dv6.*`). 매회 `# 원복 확인: 모든 파일 원문 그대로` · 끝에 `git status` 앱 변경 0.
- oracle: 구현자 행은 구현자 oracle 그대로 · ③ = `vitest run src/renderer`(7,144) · ④ = chat `store`·`lib`·`components`·`harnesses/common` + `shared`(5,354) · ΔV6 = `shared` + `features/chat/{harnesses,components}` + `artifacts`·`skills`·`schedules`·`pages`(4,841).

| ID | 자리 | 종류 | 바꾼 내용 | 직전 결과 | 이번 결과 | 잡은 테스트 수 | 하한 | 분류 |
|---|---|---|---|---|---|---|---|---|
| r3:* 30 | ΔV10 열거 28 · 등록 변이 · 인용 변이 | 구현자 spec | `impl-r3/sweep-r3.jsonl` | 신규 | 잡음 30 | 각 1~7 failed | ① ② ⑤ ⑦ | — |
| X-5 | `rightPanelStack.ts:59` | 제거 | `index === stack.length - 1 &&` | 못 잡음 | **잡음** | 1 failed / 7,144 | ② D-1 · ③ | — |
| X-2-re | `rightPanelStore.ts:55` `closeFocus`(원문 `:104`에서 옮겨 감 — 재앵커) | 맞바꿈 | `[root ?? top, top]` → `[top ?? root, top]` | 못 잡음 | **잡음** | 4 failed | ② D-2 · ③ | — |
| X-9 | `rightPanelStore.ts:64` | 제거 | `backend` 항 | 못 잡음 | **잡음** | 3 failed | ② D-3 · ③ | — |
| S32-08 | `RightPanelFrame.tsx:113` | 고정값 | `reduced` → `true` | 못 잡음 | **잡음** | 3 failed(`RightPanelFrame.transition.test.ts`) | ② D-4 · ③ | — |
| P1-04c · P1-04d | `protocol.ts:805` · `TweakProvider.tsx:41` | 다른 값 | Code 기본 520 → 360 | 잡음 | 잡음 2 | 2 · 1 failed | ④ | — |
| P1-13 · P1-20p · P1-13p | `rightPanelStack.ts:61`·`:66`·`:67~69` | 호출 대체 · 고정값 | verify 1과 같음 | 잡음 | 잡음 3 | 2 · 5 · 6 failed | ④ | — |
| P1-20 | `artifactViewerStore.ts:133` | 제거 | 활성 확인 | 잡음 | 잡음 | 1 failed | ④ | — |
| X-3 | `rightPanelStore.ts:107` | 제거 | 뒤로의 `fallbackOrigin` 인자 | 잡음 | 좁은 oracle green → `src/renderer` 1 failed(`Panel.lifecycle.test.ts` — ④ oracle 밖) = **잡음** | ④ | — |
| X-8-re | `sidePaneTransition.ts:7`(원문 `rightPanelFrameState.ts:17`에서 옮겨 감) | 제거 | 열기의 `‖ reduced` 항 | 잡음 | 잡음 | 1 failed | ④ 재앵커 | — |
| E15-1 | Claude `ToolGroup.tsx:89` | 고정값 | `<Collapsible open={open}>` → `open={true}` | 잔여 | **못 잡음** | 4,841 green | ⑦ EP-15 ① · ① VP-31 | **이행 → D-6** |
| E15-2 · E15-3 · E15-4 | `WorkActivity.tsx:108` · `WorkToolTimeline.tsx:69` · OpenCode `ToolCard.tsx:124` | 고정값 | 같음 | 잔여 | 잡음 3 | 4 · 3 · 3 failed | ⑦ EP-15 ②③④ | — |
| E15-3id | `WorkToolTimeline.tsx:69` | 제거 | `id={bodyId}` | 잔여 | 잡음 | 1 failed | ⑦ EP-15 ③ 항 | — |
| E15-5 | OpenCode `ToolGroup.tsx:93` | 고정값 | `open={true}` | 잔여 | **못 잡음** | 4,841 green | ⑦ EP-15 ⑤ · ① VP-31 | **이행 → D-6** |
| E15-6a~f | `Collapsible.tsx` | 제거 · 고정값 · 빈 값 | 자식 `transitionend` 거름 · 속성 이름 거름 · 일반 모션 닫기 유지 · `inert` · 해제 · 시한 | 잔여 | 잡음 6 | 1 · 1 · 4 · 1 · 14 · 2 failed | ⑦ EP-15 ⑥ · ① VP-31 거름 변이 | — |
| E14-1a · E14-1b · E14-1d | `useSidePaneOpenTransition.ts:16~18` | 고정값 · 제거 | 준비 프레임 `true`(VP-29 등록) · 역전 항 · `settled: true` | 잔여 | 잡음 3 | 2 · 1 · 6 failed | ⑦ EP-14 ① · ① VP-29 | — |
| E14-1c | `useSidePaneOpenTransition.ts:34` | 제거 | `displayed`의 `reduced ‖` 항 | 잔여 | 동치 | 4,841 green — 렌더 중 `setState`(`:13`)가 커밋 전에 다시 렌더해 `state.ready = true`(축소)로 같은 값을 낸다 | ⑦ EP-14 ① | — |
| E13-slot | `SidePaneHost.tsx:31` | 호출 대체 | 슬롯 없이 `{pane}`(옛 조건부 마운트) | 잔여 | 잡음 | 9 failed | ⑦ EP-13 ①~③ · ① VP-28 | — |
| E13-4 | `ArtifactsView.tsx:96` | 다른 값 | `data-side-pane-host` 하나 더 | 잔여 | 잡음 | 1 failed(`sidePaneHost.guard.test.ts`) | ⑦ EP-13 ④ · ① VP-30 | — |
| I6-kdep | `RightPanelFrame.tsx:48` | 제거 | 의존 배열 `[sessionKey, kind, backend, t.open]`의 `kind` | 신규 | **못 잡음** | chat 3,551 green | ⑥ | **이행 → D-7** |
| I6-kcur | `RightPanelFrame.tsx:73` | 제거 | `current`의 `session.kind === kind &&` | 신규 | **못 잡음** | chat 3,551 green | ⑥ | **이행 → D-7** |

- 검산: 시도 63 = 구현자 spec 30(잡음 30) + ③④ 12(잡음 12 — X-3은 넓은 oracle 재실행 포함) + ΔV6 잔여 18(잡음 15 · 못 잡음 2 · 동치 1) + ⑥ 2(못 잡음 2) + X-3 재실행 1(잡음). 못 잡음 4의 분류: 이행 4(E15-1·E15-5 → D-6 · I6-kdep·I6-kcur → D-7).
- verify 2의 ΔV7~ΔV9 구현자 spec `잡음` 44행은 이번 diff가 그 파일(skills)을 바꾸지 않아 ④ 범위 밖이다.

### 2. V-pair closeout

| Pair | 결과 | 근거 |
|---|---|---|
| VP-03″ (EP-4‴ ⑦′ 7 · 분기 5) | **PAIR_FAIL** (root) | 자리 7/7 좌표 실재 · R4-* 12 red · X-9 red. 그러나 path edge “종류 선택 → `RightPanelFrame` effect”(분기 (ii)의 프레임 경로)를 덮는 좌표가 없다 — D-7 |
| VP-41 (EP-28 6 · 분기 5) | PASS | R28-* 13 red · X-2-re red · 프레임 좌표 `AC34 closing returns focus to the root origin` red(R28-04·05) |
| VP-29 (EP-14 ②′ · REGRESSION) | PASS | R14-a·b·c·ph red · S32-08 red. 공통 훅 ①은 E14-1a·b·d red · E14-1c 동치 |
| VP-13″ | D-1 항 PASS(X-5 red) · pair는 미판정 — EP-4″ ①④⑤⑥ ⑦ 잔여 | — |
| VP-31 (EP-15 ΔV6) | **PAIR_FAIL** (root) | D-6 — ①·⑤ 자리 직접 oracle 없음 |
| VP-28 · VP-30 (EP-13) | PASS | E13-slot · E13-4 red · AC16 좌표 green |
| VP-06 (REGRESSION) | 미판정 — ⑦ 잔여 | 기존 `AC6` green |
| 그 밖 | verify 1·2 판정 유지 / ⑦ 잔여 | — |

- AC(ΔV10 범위): AC3″ ⚠️(E11 프레임 경로 미잠금 — 동작은 정상, 기존 store 좌표 green) · AC34 ✅. AC19(도구 카드·그룹 펼침) ❌ — D-6. 전체 합계는 ⑦ 잔여로 다시 세지 않았다(구현자도 “전체 합계는 다시 세지 않았다”).

### 3. 현재 변경의 운영 gate

| Gate | 결과 | 관측 |
|---|---|---|
| 가드 6종 | PASS | migrations 2,560파일 ok · doc-inventory 산문·링크 ok · product-naming 2,981파일 · test-budgets 18 real-git ok · ui-thread OK · compositor 발견 4 = 허용 4 |
| lint | PASS | 0 error · 19 warning · 작업 트리 변화 0 · 이번 범위 변경 파일 `eslint --no-fix` 0건 |
| typecheck | PASS | `error TS` 0 |
| vitest(필터 없음) | 기준선 실패만 | 1,210파일(1 failed · 1,205 passed · 4 skipped) · 13,431케이스(8 failed · 13,411 passed · 1 expected fail · 11 skipped). 실패 8 = 전부 `src/main/app/claude-input.cli.integration.test.ts`(root 컨테이너의 실제 CLI — verify 1과 같은 집합, 이번 범위가 그 파일을 바꾸지 않음) |
| `node --test scripts/*.test.mjs` | PASS | 1,298/1,298 |
| build + smoke-hosts + smoke-preload | PASS | build exit 0 · smoke-hosts OK · smoke-preload OK(키 7) |
| Electron `check-transcript-history.mjs` | PASS | exit 0 · records 390 · searches 6 · failures 0 |
| Electron `check-right-panel.mjs` | PASS | exit 0 · records 134 · `ok` 134 |
| Electron `--layout` · `--perf` | 미실행 | OpenCode CLI 미설치(`--layout` 전제) · AC14′ 재측정은 §26 이연 범위 |

- 실행 집합은 `ci.yml` 단계의 로컬 대응 전부다. 같은 HEAD `4a6091e`에서 0331·0332가 같은 실행을 쓴다.

### 4. Repository operation checks

- INDEX 0332: `impl/IMPL_DONE` · 다음 주체 Claude 하나 · 자리표시자 2개 → `3b8b879`(ΔV10) · `4a6091e`(r3) 기입(`git cat-file -t` = commit · `origin/main` 조상 아님 — PR 브랜치). verify 2 검증 커밋 `7bbde56`도 같은 상태다.
- trailer: `3b8b879` Agent·Handoff·Status(designed)·Co-Authored-By·Claude-Session · `4a6091e` Agent·Handoff·Status(implemented)·Criteria-Met(2/2)·Verified-By(pending)·Co-Authored-By·Claude-Session — 파싱 그대로, 허용값 준수.
- `[구현자 기입] r3` 7필드: 설계 리뷰 · 강제 지점 전수(4행 · 남긴 곳 칸) · 잠금(sweep 28/28 · 남긴 항목) · Product/UX · 놓친 문제 · 설계 대비 차이(“없음”) · 구현 보고 · Review Signals — 7/7. D-5(spec 보존) 닫힘 — `impl-r3/` 있음.

### 5. Finding disposition

| # | finding | 분류 · 근거 | disposition | 후속 |
|---|---|---|---|---|
| D-1 · D-2 · D-3 · D-4 · D-5 | verify 1·2 발견 | 닫힘 — X-5·X-2-re·X-9·S32-08 red · `impl-r3/` 보존 | 닫힘 | — |
| D-7 | 같은 세션 키에서 종류만 바뀔 때(E11) 프레임이 `switchSession`을 다시 부르는 edge가 잠기지 않았다 — `RightPanelFrame.tsx:48` 의존 배열의 `kind`, `:73` `current`의 `kind` 항을 지워도 chat 3,551 green. 프레임 좌표는 하네스 변경(E9)만 지난다 | 이행 — VP-03″ production path “초안 하네스·**종류** 선택 → `chatReducer` → `RightPanelFrame` effect → `switchSession`” · 분기 (ii) | BLOCKING | 구현: `entrypoints.interaction.test.ts`에 E11 프레임 좌표(같은 활성 키의 Work 초안 [task, 작업 상세] → `SET_AGENT_KIND` code → 스택 [plan] · 교체 전 렌더에 work 층 없음) — I6-kdep·I6-kcur red |
| D-6 | ΔV6 EP-15 ① Claude `ToolGroup.tsx:89`·⑤ OpenCode `ToolGroup.tsx:93`의 `<Collapsible open>` 배선에 직접 oracle이 없다 — §10이 적은 `ToolGroup.collapse.test.ts`(두 하네스, 신규)가 트리에 없고(`find … -name 'ToolGroup*.test*'` 0), 열림 값을 `true`로 고정해도 4,841케이스 green | 이행 — §25-E EP-15 ①·⑤ 직접 oracle 칸 · VP-31 등록 변이 “컴포넌트 하나를 옛 `{open && …}`로 되돌리면 그 컴포넌트 테스트 red(자리마다)” | BLOCKING | 구현: 두 `ToolGroup.collapse.test.ts` — 열기·닫기 클릭에서 `data-collapsible`·`inert`·닫힌 뒤 본문 해제를 단언하고 E15-1·E15-5와 등록 변이(옛 조건부 마운트)를 red로 |

### 발견 원장 — verify 3

| ID | disposition | 직전 상태 | 이번 결과 | 직전 기록 | 증거 |
|---|---|---|---|---|---|
| D-1 | BLOCKING | closed 보고 | 닫힘 | — | 새 실행 |
| D-2 | PLAN_GAP | 열림 | 닫힘 | — | 새 실행 |
| D-3 | PLAN_GAP | 열림 | 닫힘 | — | 새 실행 |
| D-4 | BLOCKING | closed 보고 | 닫힘 | — | 새 실행 |
| D-5 | NON_BLOCKING | 열림 | 닫힘 | — | 기존 증거 재분류 |
| D-6 | BLOCKING | — | 열림 | 명시 이월 | 새 실행 |
| D-7 | BLOCKING | — | 열림 | — | 새 실행 |

- 직전 기록: D-7은 ΔV10이 새로 쓴 분기 (ii)의 path edge라 `—`. EP-15는 verify 2 메타가 ⑦ 전수 잔여(ΔV6 EP-13~18)로 명시 이월한 범위다.

### 6. Review Signals

| 리뷰 필요 여부 | 근거 | 검토할 질문 |
|---|---|---|
| 불필요 | `--judge 0332` exit 0 — `F 4 → 2` | — |

- 이전 라운드와 같은 축: D-6은 verify 2 D-4와 같은 “구현자가 ⑦ 잔여로 남긴 ΔV6 자리에 좌표가 없다”는 축이다. ⑦ 전수 잔여가 네 번째 회차(verify 1·2 · r3 · verify 3)까지 이월됐고, 이번 verify가 돌린 잔여 18변이 중 2건이 이행 결함이다.
- 사실: verify 2의 `--judge`를 지금 돌리면 `필수`(F 3 → 4)다. verify 2는 round 56 전 기준으로 “권고”를 적었고, r3 전에 0332 review가 돌지 않았다.
- 반복된 환경 한계: root 컨테이너 Claude CLI 8건(같은 서명).

### 결론

- 리뷰 필요 여부: 리뷰 불필요 — F 4 → 2.
- 상태: **FAIL** · verify 3회째(창 밖 — ΔV6~ΔV9 노드는 이번까지 창 안). 라운드 3 → 4, 다음 주체 구현자(Claude — 비기능 정정).
- pair 결과: PASS 4(VP-41 · VP-29 · VP-28 · VP-30) · root PAIR_FAIL 2(VP-03″ · VP-31) · 나머지 미판정(⑦ 잔여).
- BLOCKING: D-6 · D-7. PLAN_GAP 없음.
- ⑦ 전수 잔여: 메타 목록 — verify 4의 ⑦ 범위.

## verify 4 — FAIL

**판정: FAIL.** verify 3의 막는 발견 둘(D-6 · D-7)은 닫혔다 — 인용 변이 E15-1·E15-5·I6-kdep·I6-kcur가 `src/renderer` 넓은 oracle에서 red다. ⑦ 전수 잔여를 이번에 돌려(114변이) 이행 결함 둘을 찾았다. VP-05 등록 변이 “닫는 중 상태 없이 즉시 unmount”를 vitest·Electron 모두 잡지 못하고(D-8), EP-10 ⑤ 검색 시 확대 뷰어 닫기를 지워도 판정 행이 실패하지 않는다(D-9). PLAN_GAP은 없다.

### 메타

| 항목 | 값 |
|---|---|
| 일자 | 2026-12-02 |
| 대상 커밋/range | `40bfce69..840efbc6`의 0332 커밋 — r4 구현 `840efbc6`(테스트만). PR 브랜치 해시 — `origin/main` 조상 아님 |
| 구현 전 plan 기준 | ΔV10 `3b8b879` — r4 구현 커밋의 plan 변경은 메타 `상태` 줄과 `[구현자 기입] r4` 절뿐(규범 행 0) |
| V mode / 유효 V | `Delta V` / V1 + ΔV1 … ΔV10 |
| 라운드 | 4 → 5 |
| 상태 | FAIL |
| 확장 창 | verify 4회째 — 창 밖. 사용자 요구 ΔV6~ΔV9 노드도 verify 3까지였다 |
| 독립 축(⑥) | 2축 — ① 닫는 중 내용 유지를 운반하는 자리(나가는 층 보존)를 직접 끊는 변이 VP-05b(등록 변이 문장을 자리로 옮김 — 구현자 보고·spec에 없음) → D-8 ② Electron 실패 행 귀속: 변이 red의 실패 기록 이름을 읽어 판정 밖 `long-task-observation`만 실패한 행을 가름 → D-9 |
| 열거 sweep(⑦) | 범위: 직전 실패(③) · diff가 닿은 `잡음`(④ — `entrypoints.interaction.test.ts` 변경) · **verify 3 메타의 전수 잔여**. 이번에 돌린 잔여: EP-1′ ②③⑤⑥ · EP-2 17 · EP-3′ ③④⑥ · EP-4″ ①④⑤⑥⑦ · EP-5 ②④ · EP-9 소유자 20 · EP-10 ①③~⑦ · EP-11 A 8 · B 7 · EP-12 필수 이름 · 등록 변이 VP-04·05·17·18·22. **남긴 잔여: ΔV6 EP-14 ③(`SidePaneSlot`) · ΔV7·ΔV8 EP-16~EP-18 항목 단위** |
| 발견 분류 | 이행 2(D-8 · D-9) · 현재 0 · 확장 0 · 경계 2(E10-6 · EP-12 probe 행) · 비귀속 0 |
| 리뷰 필요 여부 | §6 |
| 구현 주체·문맥 | 설계자 = 구현자(r4) = 검증자(Claude) |

### 0. 기준선 / plan validity

- 기준선 성립 — 위 메타. 창 밖 ΔV 없음(r4는 구현만).
- §10 EP-3′ ②⑤⑦(세션 key · Claude `Panel` · `TilePanel`)은 파일·줄이 삭제돼 자리가 소멸했다 — EP-6′ 음성 검색 0줄(gate)과 P1-02(`key={backend}`) red가 그 계약을 잡는다. EP-3′ ③ 계약 형은 typecheck 대상이라 행동 변이를 심지 않았다.

### 1. 증거 재측정 — 고장 이력

- 하네스 `mutate.py` · spec·결과 [`verify-r4/`](verify-r4/)(`rerun` ②③④ · `e2` · `e11` · `misc` · `e9` · `electron-reg` · `electron-2` · `x3b`). 매 spec `# 원복 확인: 모든 파일 원문 그대로` · 끝에 `git status` 앱 변경 0.
- oracle: vitest 행 = `features/chat`+`pages`+`app`(+`shared`) 4,9xx~6,868케이스 · ④ 넓은 행 = `src/renderer` 7,420 · Electron 행 = `xvfb-run -a node scripts/check-right-panel.mjs`(기준 실행 exit 0 · 49s). Electron red는 실패 기록 이름을 읽어 변이가 겨눈 행이 실패했을 때만 `잡음`으로 셌다. vitest 행은 failed 수만 관측했다.

| ID | 자리 | 종류 | 바꾼 내용 | 직전 결과 | 이번 결과 | 잡은 테스트 / 실패 행 | 하한 | 분류 |
|---|---|---|---|---|---|---|---|---|
| R4-I6-kdep · R4-I6-kcur | `RightPanelFrame.tsx:48`·`:73` | 제거 | `kind` 항 | 못 잡음 | **잡음** 2 | `src/renderer` red | ② D-7 · ③ | — |
| R4-E15-1 · R4-E15-5 | Claude·OpenCode `ToolGroup.tsx` | 고정값 | `open={true}` | 못 잡음 | **잡음** 2 | `src/renderer` red | ② D-6 · ③ | — |
| R4-E14-1c | `useSidePaneOpenTransition.ts` | 제거 | `reduced ‖` 항 | 동치 | 동치 | 5,106 green — verify 3 근거 그대로 | ③ | — |
| R4-r3:* 9 · X-5 · X-2-re · X-9 · S32-08 · P1-* 6 · X-8-re | verify 3 행 | 같음 | 같음 | 잡음 | 잡음 19 | 각 행 red | ④ | — |
| R4-X-3 → R4-X-3b | `rightPanelStore.ts:107` | 제거 | 뒤로의 `fallbackOrigin` | 잡음(`src/renderer`) | 좁은 oracle green → `src/renderer` 1 failed = **잡음** | ④ | — |
| E1-2 · E1-3 · E1-5 · E1-5o · E1-6w · E1-6o | 부분 쓰기 스키마 · `Settings` 형 · load 투영 2 · 프레임 쓰기 2 | 제거 · 다른 값 | 키·투영·쓰기 | 잔여 | 잡음 6 | main+shared · typecheck · renderer red | ⑦ EP-1′ ②③⑤⑥ | — |
| E2-01~E2-17 | §10 EP-2 진입 17(제목 메뉴 · GitRow · 상태 · 셸 승격 · OpenCode 2 · ToolCard · AgentTaskBody · AgentTaskRow · 알림 · 진척 · 작업 2 · 타일 닫기 · 프레임 `close` · 산출물 카드 · 드래그 저장) | 호출 제거 | 진입 동작 비움 | 잔여 | 잡음 17 | 각 1~n failed | ⑦ EP-2 | — |
| E3-4 · E3-6 · E3-6b | registry OpenCode `screen` · OpenCode 화면 Context 2항 | 맞바꿈 · 빈 값 | | 잔여 | 잡음 3 | red | ⑦ EP-3′ ④⑥ ⑤ | — |
| E3-4b | registry Claude `screen` | 맞바꿈 | `OpenCodePanelScreen` | 잔여 | 동치 | 6,868 green — 더하는 것은 OpenCode Context뿐이고 소비자는 `opencode/rightpanel/tiles.tsx`·`navigation.ts`뿐 | ⑤ | — |
| E4-1 · E4-4 · E4-5 · E4-6 · E4-7 | `rightPanelStack.ts` 열기 · push · `back` 깊이 · `close` 비움 · 지원 검사 | 다른 값 · 제거 | | 잔여 | 잡음 5 | red | ⑦ EP-4″ ①④⑤⑥⑦ | — |
| E4-7b | `rightPanelStack.ts:47` | 제거 | `initialTile ??` 항 | 잔여 | 동치 | 6,868 green — 모든 정책에서 `initialTile`은 `taskTarget`과 같거나 `null`(`claude/rightPanel.ts:10·12·17·19` · `opencode/rightPanel.ts:9·11`) | ⑦ EP-4″ ⑦ 항 | — |
| E5-4 → E5-4e | `RightPanelFrame.tsx:196` | 고정값 | 드래그 중에도 전환 | 잔여 | vitest green → Electron `native-drag-no-transition`(두 모드) · `native-drag-mode-persistence` 실패 = **잡음** | ⑦ EP-5 ④ | — |
| VP-05 → **VP-05b** · VP-05b-u | `RightPanelFrame.tsx:116` | 호출 대체 | 닫을 때(`stack` 빔) 나가는 층을 붙이지 않음 — 닫는 즉시 내용 unmount | 잔여 | **못 잡음** | `components/rightpanel` 48 green · Electron 134행 green(`pairedWidth-close`는 폭만 잰다) | ① VP-05 · ⑦ EP-5 ② · ⑥ | **이행 → D-8** |
| VP-04 · VP-17 · VP-18 | 프레임 전환 클래스 · 최소 폭 고정 · 깊이 모션 | 제거 · 고정값 | | 잔여 | 잡음 3 | `pairedWidth-*`·`mode-width-*` · `pairedWidth-*` · `depth-forward/back/interrupt` | ① | — |
| E10-1 · E10-3 | 카드 클릭 세션 확인 · 대기 취소 | 제거 | | 잔여 | 잡음 2 | red | ⑦ EP-10 ①③ | — |
| E10-4 → E10-4e | `RightPanelFrame.tsx:49` | 제거 | 세션 변경 취소 | 잔여 | vitest green → Electron `artifact-A6-session-change`(두 모드) = **잡음** | ⑦ EP-10 ④ | — |
| E10-5 → E10-5e | `RightPanelFrame.tsx:167` | 제거 | 검색 시 확대 뷰어 pop | 잔여 | **못 잡음** | vitest 6,868 green · Electron 실패 행은 `long-task-observation`뿐(AC13′ 판정 밖 — 기준 실행 0건) | ⑦ EP-10 ⑤ | **이행 → D-9** |
| E10-6 | `ArtifactViewer.tsx:53` | 제거 | `nav` 없을 때 Escape 닫기 | 잔여 | green | 경계 — §20-G “산출물 카탈로그 화면의 뷰어 열기·닫기” | ⑦ EP-10 ⑥ | 경계 |
| E10-7 → E10-7e | `ArtifactViewer.tsx:132` | 맞바꿈 | `nav.close` 대신 저장소 닫기 | 잔여 | vitest green → Electron `artifact-A9-close`(두 모드) = **잡음** | ⑦ EP-10 ⑦ | — |
| E11A-* 8 · E11B-* 7 | `PanelBackButton` 2항 · 머리 뒤로 3 · 독립 상세 뒤로 · 옛 모델·OpenCode 머리 뒤로 되살림(VP-22) · `openSubagentTask` 2 · 목록 push 3 · 사라짐 pop 2 | 다른 값 · 제거 · 맞바꿈 | | 잔여 | 잡음 15 | red | ⑦ EP-11 A·B · ① VP-22 | — |
| E9-* 19 · E9-search → E9-search-b | §10-A EP-9 소유자 20(진입 속성 `undefined` · 표면 존재 고정 · 알림 클래스 · 전환 0ms) | 빈 값 · 고정값 | | 잔여 | 잡음 20 | 각 `surface-*` 행(경로는 10행) — `search`는 `'open'` 고정이 열림 측정에 무해해 `'closing'`으로 다시 돌림 | ⑦ EP-9 | — |
| E12-name | `check-right-panel.mjs:28` | 제거 | 필수 측정 `long-task-observation` | 잔여 | 잡음 | `node --test` 2 failed | ⑦ EP-12 | — |

- 검산: 시도 114 = rerun 26 + e2 17 + e11 15 + misc 23 + electron-reg 9 + e9 20 + electron-2 3 + x3b 1. 결과: 잡음 103(재실행·대체로 판정한 E5-4·E10-4·E10-7·X-3·search 포함) · 동치 3(E14-1c · E3-4b · E4-7b) · 경계 1(E10-6) · 못 잡음 2(VP-05b · E10-5) · 판정에 안 쓴 첫 시도 5(VP-05 — 폭 식만 바꿔 CSS 전환이 같음 · E9-search · VP-05b-u는 VP-05b와 같은 판정). 못 잡음 분류: 이행 2.
- EP-12 probe 행 `ok: longTasks.length === 0`의 고정은 변이하지 않았다 — §24-D 선언 경계 ① “장기 작업 수·길이는 판정하지 않는다”.
- Electron 실행 중 판정 밖 `long-task-observation` 실패가 변이 13회에서 함께 났다(기준 실행 0) — 각 변이의 겨눈 행 실패와 분리해 읽었다.

### ⑦ 전수 잔여 (verify 5로 넘어감)

ΔV6 EP-14 ③(`SidePaneSlot`) · ΔV7·ΔV8 EP-16~EP-18 항목 단위. verify 1 §4 표의 나머지는 이번에 모두 돌렸다.

### 2. V-pair closeout

| Pair | 결과 | 근거 |
|---|---|---|
| VP-31 (EP-15) | PASS | ①⑤ `ToolGroup.collapse.test.ts` 두 좌표 — E15-1·E15-5 red · ②③④⑥ verify 3 red |
| VP-03″ | PASS | E11 프레임 좌표 `AC3″ E11 a same-key kind change rebuilds the open frame` — I6-kdep·kcur red · R4-r3:R4-01~04 red |
| VP-05 (R-05 ↔ AT-05) | **PAIR_FAIL** (root) | D-8 — 등록 변이 미검출 |
| VP-14 (MD-02 ↔ UT-02) · VP-10 (ST-01) | BLOCKED_BY:VP-05 | 같은 닫는 중 상태 |
| VP-20 (R-14 ↔ AT-14) | **PAIR_FAIL** (root) | D-9 — EP-10 ⑤ |
| VP-01′ · VP-11 (EP-1′) | PASS | E1-* 6 red · P1-04c·d red |
| VP-08 · VP-12 (EP-2) | PASS | E2-01~17 red |
| VP-02′ · VP-21 (EP-3′) | PASS | E3-4·6·6b red · E3-4b 동치 · P1-02 red · 소멸 자리는 EP-6′ 0줄 |
| VP-13″ · VP-06 (EP-4″) | PASS | E4-* 5 red · E4-7b 동치 · X-5·P1-13 red |
| VP-04′ · VP-04 · VP-17 · VP-18 | PASS | E5-4e · VP-04 · VP-17 · VP-18 Electron red |
| VP-22~24 (EP-11) | PASS | E11A·B 15 red |
| VP-19′ (EP-9 · EP-12) | PASS | E9-* 20 · E12-name red |
| VP-28 · VP-29 · VP-30 · VP-41 | PASS (verify 3 좌표 유지) | ④ 재실행 red |
| VP-32~VP-40 (ΔV6~ΔV9) | 미판정 — ⑦ 잔여(EP-14 ③ · EP-16~18) | — |

- AC: AC19 ✅ · AC3″ ✅. AC5(닫는 중 내용 유지) ❌ D-8 · AC14 ❌ D-9(EP-10 ⑤). 전체 합계는 ⑦ 잔여로 다시 세지 않았다.

### 3. 현재 변경의 운영 gate

같은 HEAD `840efbc6`에서 0331 verify 3과 공유한다.

| Gate | 결과 | 관측 |
|---|---|---|
| 가드 6종 | PASS | migrations 2,562파일 ok · doc-inventory ok · product-naming 2,983파일 · test-budgets 18 real-git ok · ui-thread OK · compositor 발견 4 = 허용 4 |
| lint | PASS | 0 error · 19 warning · 작업 트리 변화 0 |
| typecheck | PASS | exit 0 |
| vitest(필터 없음) | 기준선 실패만 | 1,212파일(1 failed · 1,207 passed · 4 skipped) · 13,707케이스(8 failed · 13,687 passed · 1 expected fail · 11 skipped) · unhandled 1 — 전부 `claude-input.cli.integration.test.ts`(root 권한 `--dangerously-skip-permissions` 거부 서명 · verify 3과 같은 집합 · 이번 diff 밖) |
| `node --test scripts/*.test.mjs` | PASS | 1,298/1,298 |
| build + smoke-hosts + smoke-preload | PASS | build exit 0 · smoke-hosts OK · smoke-preload OK(키 7) |
| Electron `check-right-panel.mjs` | PASS | exit 0 · 49s |
| Electron `check-transcript-history.mjs` · `check-transcript-selection.mjs` | PASS | exit 0 · exit 0(verdict true · failures []) |

- 추가 테스트 3파일 — `check-test-budgets` OK · unit 풀 가드 위반 0(vitest 전체 실행 green). `dom.advance(300)`은 가짜 시계.

### 4. Repository operation checks

- INDEX 0332 자리표시자 `r4 (구현 — 검증자 기입)` → `840efbc6`(`git cat-file -t` = commit · `origin/main` 조상 아님 — PR 브랜치).
- trailer: `840efbc6` Agent·Handoff·Status(implemented)·Criteria-Met(2/2)·Verified-By(pending)·Co-Authored-By·Claude-Session — 파싱 그대로.
- `[구현자 기입] r4` 7필드: 설계 리뷰 · 강제 지점 전수(남긴 곳 칸) · 잠금(sweep 3/3 · 남긴 항목) · Product/UX(해당 없음) · 놓친 문제 · 설계 대비 차이(없음) · 구현 보고 · Review Signals — 7/7.

### 5. Finding disposition

| # | finding | 분류 · 근거 | disposition | 후속 |
|---|---|---|---|---|
| D-6 · D-7 | verify 3 발견 | 닫힘 — R4-E15-1·5 · R4-I6-kdep·kcur red | 닫힘 | — |
| D-8 | 닫을 때 나가는 층을 버려 내용을 즉시 내려도(VP-05b) vitest·Electron 모두 green — `check-right-panel`의 닫기 행(`pairedWidth-close`)은 폭만 잰다 | 이행 — VP-05 선택 적대 증거 “required — 닫는 중 상태 없이 즉시 unmount 변이” · EP-5 ② “`closing` 동안 내용 유지” | BLOCKING | 구현: 닫는 중 마지막 층이 마운트돼 있고 전환 끝에 빠지는 단언(단위 또는 Electron 행) — VP-05b red |
| D-9 | 확대 뷰어를 연 채 transcript 검색을 열면 뷰어 층을 pop하는 자리(E10-5)를 지워도 판정 행이 실패하지 않는다 | 이행 — §20-G EP-10 ⑤ “`TilePanel.tsx:65` 검색 시 확대 뷰어 닫기(→ 프레임)” | BLOCKING | 구현: 확대 뷰어 + 검색 열기 → 스택이 뷰어 층 아래로 pop하는 단언 — E10-5 red |

### 발견 원장 — verify 4

| ID | disposition | 직전 상태 | 이번 결과 | 직전 기록 | 증거 |
|---|---|---|---|---|---|
| D-6 | BLOCKING | closed 보고 | 닫힘 | — | 새 실행 |
| D-7 | BLOCKING | closed 보고 | 닫힘 | — | 새 실행 |
| D-8 | BLOCKING | — | 열림 | 명시 이월 | 새 실행 |
| D-9 | BLOCKING | — | 열림 | 명시 이월 | 새 실행 |

- 직전 기록: VP-05 등록 변이와 EP-10 ⑤는 verify 1 §4 잔여 표에 “미실행”·“잔여”로 적혀 verify 2·3 메타가 이월한 범위다.

### 6. Review Signals

| 리뷰 필요 여부 | 근거 | 검토할 질문 |
|---|---|---|
| 필수 | `--judge 0332` exit 3 — `F 2 → 2 줄지 않음` | verify 1이 잔여로 적은 등록 변이(VP-05)와 §10 자리(EP-10 ⑤)가 네 impl 턴과 세 verify를 지나는 동안 한 번도 돌지 않았다. 잔여를 가진 handoff에서 구현 턴이 ⑦ 잔여를 매번 “남긴 항목”으로 넘길 수 있는 구조가 늦은 이행 결함을 만드는가 |

- 이전 라운드와 같은 축: D-8·D-9는 verify 3 D-6과 같은 “잔여로 남긴 열거 자리에 좌표가 없다” 축이다.
- Electron 판정 도구: `check-right-panel.mjs`는 닫기를 폭으로만 잰다 — 닫는 중 내용 유지(AC5)를 관측하는 행이 없다(D-8 근거).
- 반복된 환경 한계: root 컨테이너 Claude CLI 8건(같은 서명).
- 독립 축(⑥) 발견: 2(이행 2).

### 결론

- 리뷰 필요 여부: 리뷰 필수 — F 2 → 2. 다음 재구현 전에 `handoff-review`를 한다.
- 상태: **FAIL** · verify 4회째(창 밖). 라운드 4 → 5, 다음 주체 Claude(구현 — 테스트·판정 행 보강).
- pair 결과: root PAIR_FAIL 2(VP-05 · VP-20) · BLOCKED_BY 2(VP-14 · VP-10) · 그 밖 PASS(§2) · ΔV6~ΔV8 일부 미판정(⑦ 잔여).
- BLOCKING: D-8 · D-9. PLAN_GAP 없음.
- ⑦ 전수 잔여: EP-14 ③ · EP-16~EP-18 — verify 5의 ⑦ 범위.

### 7. ⑦ 잔여 마무리 — round 59 규칙(같은 verify 4)

**판정: FAIL 유지 — 막는 발견 5(D-8 · D-9 · D-10 · D-11 · D-12) · ⑦ 전수 잔여 0.** review round 59(`docs/handoff/AGENTS.md §라운드` · verify §4)는 판정 전에 ⑦ 잔여를 0으로 만들게 했다. verify 4는 위 판정을 잔여(EP-14 ③ · EP-16~18)를 남긴 채 썼으므로, 같은 회차를 이어 잔여 22변이를 돌렸다. 판정과 다음 주체는 같고 발견이 셋 늘었다. 새 verify가 아니다 — verify 횟수·라운드 칸은 그대로다.

| ID | 자리 | 종류 | 바꾼 내용 | 직전 결과 | 이번 결과 | 잡은 테스트 수 | 하한 | 분류 |
|---|---|---|---|---|---|---|---|---|
| C14-a · C14-b · C14-c · C14-e | `SidePaneSlot.tsx` 열고 닫는 동안만 전환 · 닫는 중 마지막 내용 유지 · 정체성 변경 등장 전환 · 닫힘 뒤 해제 | 고정값 · 빈 값 · 제거 | | 잔여 | 잡음 4 | `src/renderer` 각 1 failed | ⑦ EP-14 ③ | — |
| **C14-d** | `SidePaneSlot.tsx:64` | 고정값 | 폭 `measured` → 360 | 잔여 | **못 잡음** | 7,420 green | ⑦ EP-14 ③ 항 | **이행 → D-10** |
| C16-3 | `CustomizeList.tsx:140` | 다른 값 | 네이티브 플러그인 아이콘 `doc` | 잔여 | 잡음 | 1 failed | ⑦ EP-16 ③ | — |
| EP-16 ①②④ | 카드 하네스 글·로고 · 카드 상태 점 · 내장 상태 글 | — | — | 잔여 | 대체됨 | D-027(카드 점 — EP-20)·D-034(관리 토글 1개 — EP-26)가 대체 — r1.5·r1.6 spec이 그 자리를 sweep했고 verify 2가 재실행 red | ⑦ EP-16 | — |
| C17-1c · C17-2i · C17-2c · C17-3c · C17-4c | 스킬 토글 · MCP 아이콘·조작 · 내장 조작 · 네이티브 조작 | 다른 값 · 제거 | | 잔여 | 잡음 5 | 2~7 failed | ⑦ EP-17 ①~④ | — |
| **C17-1i · C17-1m** | `SkillDetail.tsx:79` · `:102` | 다른 값 · 빈 값 | 머리 아이콘 `doc` → `mcp` · 보조 줄 마지막 수정일 비움 | 잔여 | **못 잡음** | 3,465 green | ⑦ EP-17 ① 항 | **이행 → D-11** |
| **C17-3m** | `ProviderDetail.tsx` 보조 줄 | 고정값 | `연결 방식?` 항 `false` | 잔여 | **못 잡음** | 3,465 green | ⑦ EP-17 ③ 항 | **이행 → D-11** |
| **C17-4i** | `NativeResourceDetail.tsx:36` | 맞바꿈 | `mcp` ↔ `electricalServices` | 잔여 | **못 잡음** | 3,465 green | ⑦ EP-17 ④ 항 · ⑤ | **이행 → D-11** |
| C17-5m · C17-5a · C17-5s | `PluginDetailHeader.tsx` 빈 보조 줄 · 빈 조작 칸 · 구분자 | 고정값 · 제거 | | 잔여 | 잡음 3 | 1~2 failed | ⑦ EP-17 ⑤ | — |
| C18-1f · C18-1c · C18-2 | `connectionTone.ts` `failed`·`connected` 색 · `ConnectionDot` `data-connection-tone` | 다른 값 · 제거 | | 잔여 | 잡음 3 | 6 · 2 · 7 failed | ⑦ EP-18 ①② | — |
| **C18-1r** | `connectionTone.ts:17` | 맞바꿈 | `RANK` 빨강 3 ↔ 노랑 2 | 잔여 | **못 잡음** | 3,465 green | ⑦ EP-18 ① | **이행 → D-12** |

- 검산: 시도 22 = 잡음 16 · 못 잡음 6(이행 6 → D-10 1 · D-11 4 · D-12 1). EP-16 ①②④는 대체 자리라 변이를 새로 심지 않았다. oracle: EP-14 = `src/renderer`(7,420) · 나머지 = `features/skills`+`shared`+`pages`+`app`(3,465). spec·결과 [`verify-r4/cont.*`](verify-r4/) · `# 원복 확인: 모든 파일 원문 그대로`.
- **⑦ 전수 잔여: 0.** verify 1 §4 표와 verify 3 메타의 잔여를 모두 돌렸다.

| # | finding | 분류 · 근거 | disposition | 후속 |
|---|---|---|---|---|
| D-10 | 라우팅 페이지 패널 폭을 안쪽 내용 실측과 무관한 360으로 고정해도 green — 폭을 관측하는 좌표가 없다 | 이행 — §25-E EP-14 ③ “폭은 안쪽 내용의 실측 폭” | BLOCKING | 구현: 내용 폭을 주입한 `SidePaneSlot` 단언(가짜 `getBoundingClientRect`·`ResizeObserver`) — C14-d red |
| D-11 | 상세 머리의 항 넷이 잠기지 않았다 — 스킬 아이콘 · 스킬 보조 줄 날짜 · 내장 보조 줄 `연결 방식` · 네이티브 아이콘 MCP↔플러그인 | 이행 — §25-I EP-17 ① “icon=skill 행 아이콘 … meta=[마지막 수정일]” · ③ “meta=[종류, 상태 점+글, 연결 방식?]” · ④ “icon=mcp\|electricalServices” · D-022 “카드·상세 모두 `electricalServices`” | BLOCKING | 구현: 각 render 테스트에 아이콘 이름·보조 줄 항 단언 — C17-1i·1m·3m·4i red |
| D-12 | 상태와 관측의 색이 섞일 때 빨강이 노랑을 이기는 순서가 잠기지 않았다 | 이행 — D-024 “우선순위 빨강 > 노랑 > 초록 > 회색” · EP-18 ① “D-024 표” | BLOCKING | 구현: `connectionTone.test.ts`에 `failed` + `needs-auth` 관측(그 역도) 입력 — C18-1r red |

### 발견 원장 — verify 4 정정(round 59)

| ID | disposition | 직전 상태 | 이번 결과 | 직전 기록 | 증거 |
|---|---|---|---|---|---|
| D-6 | BLOCKING | closed 보고 | 닫힘 | — | 새 실행 |
| D-7 | BLOCKING | closed 보고 | 닫힘 | — | 새 실행 |
| D-8 | BLOCKING | — | 열림 | 명시 이월 | 새 실행 |
| D-9 | BLOCKING | — | 열림 | 명시 이월 | 새 실행 |
| D-10 | BLOCKING | — | 열림 | 명시 이월 | 새 실행 |
| D-11 | BLOCKING | — | 열림 | 명시 이월 | 새 실행 |
| D-12 | BLOCKING | — | 열림 | 명시 이월 | 새 실행 |

- 직전 기록: D-10~D-12의 자리(EP-14 ③ · EP-16~18)는 verify 3 메타가 ⑦ 잔여로 이월한 범위다.

### 결론 (정정)

- 리뷰 필요 여부: 리뷰 필수(`--judge 0332` — `F 2 → 5`) — 같은 verify 4의 원장이라 round 59가 그 리뷰다. 다음 재구현 전에 새 review는 없다.
- 상태: **FAIL** · verify 4회째. 라운드 4 → 5, 다음 주체 Claude(구현).
- pair 결과: root PAIR_FAIL 5(VP-05 · VP-20 · VP-28(EP-14 ③ — AC16, §2의 PASS를 대체) · VP-35(EP-17) · VP-36(EP-18)) · BLOCKED_BY 2(VP-14 · VP-10) · 그 밖 PASS(§2).
- BLOCKING: D-8 · D-9 · D-10 · D-11 · D-12. PLAN_GAP 없음. ⑦ 전수 잔여 0.

## verify 5 — FAIL

**판정: FAIL.** verify 4의 막는 발견 다섯(D-8~D-12)은 닫혔다 — 인용 변이 VP-05b-u · E10-5 · C14-d · C17-1i · C17-3m · C17-4i · C18-1r과 재앵커 C17-1m2·1m3이 각자의 좁은 oracle과 넓은 oracle 둘 다에서 red다. 독립 축(⑥) 변이 셋을 vitest(`src/renderer` 7,439)와 Electron(`check-right-panel.mjs` 134행) 모두 잡지 못했다. 그중 둘은 §10 자리 문장의 항을 인용할 수 있어 이행 결함이다. 닫는 중 나가는 층을 `hidden`으로 숨겨도 green이고(D-13 — EP-5 ②), 검색 시 확대된 일반 타일까지 pop해도 green이다(D-14 — EP-10 ⑤ “뷰어” 항). 나머지 하나(검색 “시”의 전이 조건)는 확장 후보다. PLAN_GAP은 없다. ⑦ 전수 잔여는 0이다.

### 메타

| 항목 | 값 |
|---|---|
| 일자 | 2026-12-02 |
| 대상 커밋/range | `930efb20..18d4c460`의 0332 커밋 — r5 구현 `3f2c5666`(진행 중 — 0331 r4와 공유) · `18d4c460`. PR 브랜치 해시 — `origin/main` 조상 아님 |
| 구현 전 plan 기준 | ΔV10 `3b8b879` — r5 구현 커밋의 plan 변경은 메타 `상태` 줄과 `[구현자 기입] r5` 절뿐(규범 행 0). 앱 diff는 테스트 7파일뿐(그중 `visibleText.test.ts`는 0331) — 제품 코드 0 |
| V mode / 유효 V | `Delta V` / V1 + ΔV1 … ΔV10 |
| 라운드 | 5 → 6 |
| 상태 | FAIL |
| 확장 창 | verify 5회째 — 창 밖 |
| 독립 축(⑥) | 3변이 — X5-viewer(`activeViewer &&` 항 제거) · X5-exit-hidden(닫는 중 나가는 층 `hidden`) · X5-search-cond(검색 전이 조건 제거). 구현자 spec·등록 변이에 없다 → D-13 · D-14 · 확장 1 |
| 열거 sweep(⑦) | 범위: 인용 변이(② — D-8~D-12) · 직전 `동치` 재확인(③ C17-1m) · diff가 닿은 oracle 파일의 verify 4 `잡음`(④ — 23행) · 구현자 sweep spec 19 재실행. verify 4 §7이 남긴 전수 잔여는 0이었다 |
| 발견 분류 | 이행 2(D-13 · D-14) · 현재 0 · 확장 1(X5-search-cond — 창 밖) · 경계 0 · 비귀속 0 |
| 리뷰 필요 여부 | §6 |
| 구현 주체·문맥 | 설계자 = 구현자(r5) = 검증자(Claude) |

### 0. 기준선 / plan validity

- 기준선 성립 — 위 메타. 창 밖 ΔV 없음(r5는 테스트만).
- plan validity: EP-5 ② 규칙 칸 “`closing` 동안 내용 유지”와 실패 의미 “닫는 동안 내용이 사라진다” · EP-10 ⑤ “검색 시 확대 뷰어 닫기(→ 프레임)”는 D-13 · D-14를 판정하기에 충분하다. 계약을 새로 정할 필요가 없어 gap이 아니다.

### 1. 증거 재측정 — 고장 이력

- 하네스 `mutate.py` · spec·결과 [`verify-r5/`](verify-r5/)(`c` · `a` · `a2` · `b2` · `x5e`). 매 spec `# 원복 확인: 모든 파일 원문 그대로` · 끝에 `git status` 앱 변경 0. `b.jsonl`은 2행에서 끊겨(exit -15 — 검증자가 중단) 판정에 쓰지 않고 `b2`로 다시 돌렸다.
- oracle: `c` = 구현자 spec 그대로(좁은 oracle 6~171케이스) · `a`·`a2` = 좁은 oracle `&&` 넓은 oracle(`components/rightpanel` 51 · `shared/ui` 199 · `features/skills`+`shared`+`pages`+`app` 3,481 · `src/renderer` 7,439) · `b2` = verify 4 oracle 그대로 · `x5e` = Electron `check-right-panel.mjs`. Electron red는 실패 기록 이름을 읽었다 — 부하 중 `long-task-observation`만 실패한 행은 겨눈 행이 통과한 것이다(유휴 기준 실행 134/134 · exit 0).

| ID | 자리 | 종류 | 바꾼 내용 | 직전 결과 | 이번 결과 | 잡은 테스트 / 실패 행 | 하한 | 분류 |
|---|---|---|---|---|---|---|---|---|
| V5-VP-05b-u · V5s-VP-05b-u | `RightPanelFrame.tsx:116` | 호출 대체 | 닫을 때 나가는 층을 붙이지 않음 | 못 잡음 | **잡음** | `src/renderer` 2 failed · 좁은 1 | ② D-8 · ① VP-05 | — |
| V5-E10-5 · V5s-E10-5 · E10-5c | `RightPanelFrame.tsx:167` | 제거 | 검색 시 확대 뷰어 pop · `expanded` 항 | 못 잡음 | **잡음** 3 | `components/rightpanel` 1 failed | ② D-9 | — |
| V5-C14-d · V5s-C14-d · d432 · obs · init | `SidePaneSlot.tsx:64` 등 | 고정값 · 제거 | 폭 360 · 432 · 크기 변화 관측 · 첫 측정 | 못 잡음 | **잡음** 5 | `shared/ui` 4 failed · 좁은 1~4 | ② D-10 | — |
| V5-C17-1i · 3m · 4i (+ `V5s-` 쌍 · 3n · 4f) | `SkillDetail` · `ProviderDetail` · `NativeResourceDetail` 머리 | 다른 값 · 고정값 · 맞바꿈 | | 못 잡음 | **잡음** 8 | 1~2 failed | ② D-11 | — |
| V5-C17-1m · V5s-C17-1m | `SkillDetail.tsx:102` | 빈 값 | `meta={[] && [...]}` | 못 잡음 | **동치** 2 | 3,481 green — `[]`는 truthy라 `[] && x`는 `x`다(코드 근거) | ③ | — |
| V5-C17-1m2 · 1m3 (+ `V5s-` 쌍) | `SkillDetail.tsx:102` | 빈 값 · 제거 | `meta={[]}` · 날짜 라벨 제거(재앵커) | — | **잡음** 4 | 1 failed | ② D-11 재앵커 | — |
| V5-C18-1r · V5s-C18-1r · ag · gs | `connectionTone.ts:17` | 맞바꿈 | 빨강↔노랑 · 노랑↔초록 · 초록↔회색 | 못 잡음 | **잡음** 4 | 2~3 failed | ② D-12 | — |
| V5s-C17-1m3 · 3n · D8-release · E10-5c 외 구현자 spec 나머지 | 구현자 `sweep-r5.jsonl` 19행 | — | — | 구현 보고 | red 18 · green 1(C17-1m 기대 일치) | 행마다 같은 결과 | ⑦ | — |
| V5r-re:* 22 | verify 4 `잡음` — C14-a·b·c·e · C17-1c·3c·4c · C18-1f·1c · E2-15·17 · E1-6w·6o · R4-r3 6 · S32-08 · I6-kdep·kcur | 같음 | 같음 | 잡음 | 잡음 22 | 1~8 failed | ④ | — |
| V5r-re:R4-E14-1c | `useSidePaneOpenTransition.ts` | 제거 | `reduced ‖` 항 | 동치 | 동치 | 5,125 green — verify 3 근거 그대로 | ③ | — |
| **X5-exit-hidden** · X5-exit-hiddene | `RightPanelFrame.tsx:262` | 다른 값 | `hidden = !active && (!exit ‖ stack.length === 0)` — 닫는 중 나가는 층을 숨김(마운트는 유지) | — | **못 잡음** | vitest 7,439 green · Electron 겨눈 행 전부 통과(`pairedWidth-close`는 폭, r5 좌표는 층 수·`inert`만 본다) | ⑥ · ⑦ EP-5 ② | **이행 → D-13** |
| **X5-viewer** · X5-viewere | `RightPanelFrame.tsx:167` | 제거 | `activeViewer &&` 항 — 확대된 일반 타일도 검색 시 pop | — | **못 잡음** | vitest 7,439 green · Electron 겨눈 행 통과 | ⑥ · ⑦ EP-10 ⑤ 항 | **이행 → D-14** |
| X5-search-cond · X5-search-conde | `RightPanelFrame.tsx:165` | 제거 | `previousSearch.current !== search` 항 — 검색이 열려 있는 동안 확대가 바뀔 때마다 해제·pop | — | 못 잡음 | vitest 7,439 green · Electron 겨눈 행 통과 | ⑥ | 확장(창 밖) |

- 검산: 시도 58 = c 19 + a 1 + a2 12 + b2 23 + x5e 3. 결과: 잡음 49 · 동치 3(C17-1m 2 · R4-E14-1c) · 못 잡음 6(X5 3변이 × vitest·Electron 2 oracle). 못 잡음 분류: 이행 2(D-13 · D-14) · 확장 1.
- ④ 밖: verify 4에서 Electron으로 잡은 E5-4 · E10-4 · E10-7은 다시 돌리지 않았다 — 잡은 oracle(`check-right-panel.mjs`)과 제품 코드가 이번 diff 밖이다.
- D-13 근거: 변이는 닫는 동안 패널 폭이 줄어드는 사이 내용을 `display: none`으로 감춘다. r5 좌표 `EP-5 keeps the last layer mounted while closing …`은 층 수와 `inert`만 단언하고, 그 층이 보이는지는 단언하지 않는다.
- D-14 근거: `expanded`는 일반 타일에서도 참이 된다(`expandedKey === displayKey` — `onToggleExpand` `:319`). 변이는 그 타일 층을 `back()`으로 꺼낸다. 원본은 확대만 해제한다(`setExpandedKey(null)`). r5 대조 입력(`EP-10 search keeps an unexpanded artifact viewer`)은 `expanded` 항만 가른다.

### ⑦ 전수 잔여

0 — verify 4 §7에서 0이었고, 이번 범위(②③④ · 구현자 spec)를 모두 돌렸다.

### 2. V-pair closeout

| Pair | 결과 | 근거 |
|---|---|---|
| VP-05 (R-05 ↔ AT-05) | **PAIR_FAIL** (root) | D-13 — 등록 변이(즉시 unmount)는 이제 잡히나(VP-05b-u red), 같은 EP-5 ② 칸의 “내용 유지”를 숨김으로 어겨도 green |
| VP-14 (MD-02 ↔ UT-02) · VP-10 (ST-01) | BLOCKED_BY:VP-05 | 같은 닫는 중 상태 |
| VP-20 (R-14 ↔ AT-14) | **PAIR_FAIL** (root) | D-14 — EP-10 ⑤ “뷰어” 항 |
| VP-28 (EP-14 ③ — AC16) | PASS | C14-d · d432 · obs · init red · C14-a·b·c·e 재실행 red |
| VP-35 (EP-17) | PASS | C17-1i · 1m2 · 1m3 · 3m · 3n · 4i · 4f red · 1m 동치 · C17-1c·3c·4c red |
| VP-36 (EP-18) | PASS | C18-1r · ag · gs · 1f · 1c red |
| VP-31 · VP-03″ · VP-01′ · VP-11 · VP-08 · VP-12 · VP-02′ · VP-21 · VP-13″ · VP-06 · VP-04′ · VP-04 · VP-17 · VP-18 · VP-22~24 · VP-19′ · VP-29 · VP-30 · VP-41 · VP-32~34 · VP-37~40 | PASS (verify 4 좌표 유지) | 이번 diff 밖이고 ④ 재실행 행은 red — verify 4 §2·§7 좌표 |

- AC: AC16 ✅ · AC22 ✅ · AC23 ✅. AC5 ❌(D-13) · AC14 ❌(D-14).

### 3. 현재 변경의 운영 gate

HEAD `18d4c460`, 별도 worktree(`node_modules` 공유)에서 돌렸다 — 0331 verify 4와 공유한다.

| Gate | 결과 | 관측 |
|---|---|---|
| 가드 6종 | PASS | migrations 2,563파일 ok · doc-inventory ok(128 channels) · product-naming 2,984파일 · test-budgets 18 real-git ok · ui-thread OK · compositor 발견 4 = 허용 4 |
| lint | PASS | 0 error · 19 warning · 작업 트리 변화 0 |
| typecheck | PASS | node · web · test exit 0 |
| vitest(필터 없음) | 기준선 실패만 | 1,213파일(1 failed · 1,208 passed · 4 skipped) · 13,726케이스(8 failed · 13,706 passed · 1 expected fail · 11 skipped) · unhandled 1 — 출처 `claude-input.cli.integration.test.ts`(root 권한 거부 서명 · verify 4와 같은 수 · 이번 diff 밖) |
| `node --test scripts/*.test.mjs` | PASS | 1,298/1,298 |
| build + smoke-hosts + smoke-preload | PASS | build exit 0 · smoke-hosts OK · smoke-preload OK(키 7) |
| Electron `check-right-panel.mjs` | PASS | 유휴(변이 실행 정지) exit 0 · 134/134. 부하 중 두 번은 `long-task-observation`만 실패(55~63ms · exit 1) — 유휴에서 0건이라 부하 원인 |

### 4. Repository operation checks

- INDEX 0332 자리표시자 `§7 (검증자 기입)` → `930efb20` · `(r5 구현 — 검증자 기입)` → `3f2c5666` · `18d4c460`(셋 다 `git cat-file -t` = commit · `origin/main` 조상 아님 — PR 브랜치).
- trailer: `18d4c460` Agent·Handoff·Status(implemented)·Criteria-Met(5/5)·Verified-By(pending)·Co-Authored-By·Claude-Session — 파싱 그대로. `3f2c5666`은 Status(partial)·Criteria-Pending까지 그대로 파싱된다. 제목이 0331 r4를 함께 적지만 `Handoff`는 0332 하나다(진행 중 커밋).
- `[구현자 기입] r5` 7필드: 설계 리뷰 · 강제 지점 전수(남긴 곳 칸) · 잠금(sweep 12/12 · 남긴 항목 없음) · Product/UX(해당 없음) · 놓친 문제 · 설계 대비 차이(없음) · 구현 보고 · Review Signals — 7/7.
- 구현 보고 대조: spec 19 · 재실행 33 결과가 이번 재실행과 같다. “EP-5 ② 닫은 지점 2/2”는 층 마운트·해제 둘만 세고 보임은 세지 않았다(D-13).

### 5. Finding disposition

| # | finding | 분류 · 근거 | disposition | 후속 |
|---|---|---|---|---|
| D-8~D-12 | verify 4 발견 | 닫힘 — §1 인용 변이 red | 닫힘 | — |
| D-13 | 닫는 중 나가는 층을 `hidden`으로 숨겨도(X5-exit-hidden) vitest·Electron 모두 green | 이행 — §10 EP-5 ② “`closing` 동안 내용 유지” · 실패 의미 “닫는 동안 내용이 사라진다” | BLOCKING | 구현: 닫는 중 나가는 층이 `hidden`이 아님(또는 표시됨)을 단언 — X5-exit-hidden red |
| D-14 | 검색을 열 때 확대된 일반 타일까지 pop해도(X5-viewer) green | 이행 — §20-G EP-10 ⑤ “검색 시 확대 **뷰어** 닫기” | BLOCKING | 구현: 일반 타일을 확대한 채 검색 열기 → 스택 유지 · 확대만 해제 대조 입력 — X5-viewer red |
| X5-search-cond | 검색이 열린 동안 확대할 때마다 해제·pop해도 green | 확장 — “검색 시”가 열리는 순간인지 열려 있는 동안인지 원문이 가르지 않는다(해석 필요) | NEXT_HANDOFF(확장) | 후보 표 |

### 발견 원장 — verify 5

| ID | disposition | 직전 상태 | 이번 결과 | 직전 기록 | 증거 |
|---|---|---|---|---|---|
| D-8 | BLOCKING | closed 보고 | 닫힘 | — | 새 실행 |
| D-9 | BLOCKING | closed 보고 | 닫힘 | — | 새 실행 |
| D-10 | BLOCKING | closed 보고 | 닫힘 | — | 새 실행 |
| D-11 | BLOCKING | closed 보고 | 닫힘 | — | 새 실행 |
| D-12 | BLOCKING | closed 보고 | 닫힘 | — | 새 실행 |
| D-13 | BLOCKING | — | 열림 | 검사 완료 | 새 실행 |
| D-14 | BLOCKING | — | 열림 | 검사 완료 | 새 실행 |

- 직전 기록: EP-5 ②(VP-05b)와 EP-10 ⑤(E10-5)는 verify 4가 변이를 돌려 판정한 범위다. 그때는 자리를 통째로 지우는 변이만 돌렸고, 항 단위 변이는 돌리지 않았다.

### 6. Review Signals

| 리뷰 필요 여부 | 근거 | 검토할 질문 |
|---|---|---|
| 필수 | `--judge 0332` exit 3 — `F 5 → 2 · 검사 완료 범위의 늦은 발견 D-13, D-14` | 검증자가 자리 단위 변이(자리를 지움)로 “검사 완료”를 적고 구현자가 그 변이만 잡는 좌표를 더하는 흐름이, 같은 자리 문장의 다른 항(보임 · “뷰어”)을 두 라운드 연속 열어 두었다. ⑦의 “자리 문장의 항마다” 요구가 verify·impl 양쪽에서 자리 단위로 접히는 이유는 무엇인가 |

- 이전 라운드와 같은 축: D-13은 verify 4 D-8과 같은 자리(EP-5 ②)이고, D-14는 D-9와 같은 자리(EP-10 ⑤)다. 고친 좌표가 자리를 지우는 변이만 가르고 자리 문장의 다른 항(보임 · “뷰어”)은 가르지 않는다 — r5 설계 리뷰가 적은 불변식 “항마다 직접 좌표”가 이 두 자리에 적용되지 않았다.
- 반복된 환경 한계: root 컨테이너 Claude CLI 8건(같은 서명) · Electron `long-task-observation`의 부하 민감도(유휴 0건).
- 독립 축(⑥) 발견: 3(이행 2 · 확장 1).

### 결론

- 리뷰 필요 여부: 리뷰 필수 — 검사 완료 범위의 늦은 발견 D-13 · D-14. 다음 재구현 전에 `handoff-review`를 한다.
- 상태: **FAIL** · verify 5회째(창 밖). 라운드 5 → 6, 다음 주체 Claude(구현 — 테스트 보강).
- pair 결과: root PAIR_FAIL 2(VP-05 · VP-20) · BLOCKED_BY 2(VP-14 · VP-10) · 그 밖 PASS(§2).
- BLOCKING: D-13 · D-14. PLAN_GAP 없음. ⑦ 전수 잔여 0. NEXT_HANDOFF(확장) 1 — X5-search-cond.

# r5 판정 정정 — review round 60 (2026-12-03)

**판정: FAIL 그대로 · D-13 BLOCKING → NEXT_HANDOFF(확장) · ⑦ 전수 잔여 0 → 6.** round 60의 분류 대조에서 D-13은 해석이 필요한 승격(FAIL inflation)이었다. AC5 · R-05는 닫는 중 계약을 “내용 **DOM** 유지”로 정했고, 변이는 층을 마운트한 채 숨기기만 한다. D-14는 이행 그대로라 판정과 다음 주체(Claude — 구현 r6)가 그대로다. 같은 대조에서 verify 5가 EP-5 ② 자리의 항 변이를 돌리지 않고 잔여 0으로 적은 것도 드러났다. 그 6개는 verify 6이 잇는다.

| 묶음 | 원 판정 | 새 분류 | 근거 | disposition |
|---|---|---|---|---|
| D-13 닫는 중 나가는 층 숨김(X5-exit-hidden) | 이행 · BLOCKING | 확장(창 밖) | 규칙 칸 “`closing` 동안 내용 유지”와 실패 의미 “내용이 사라진다”는 DOM 유지로도, 보임으로도 읽힌다. AC5 · R-05는 “W→0 전환 동안 내용 DOM 유지 후 제거 … 프레임별 폭·내용 존재”로 DOM을 골랐다. X5-exit-hidden은 층을 마운트한 채 `hidden`만 붙여 그 문장을 어기지 않는다. 현재 코드는 닫는 중 층을 보인다(`RightPanelFrame.tsx:262` `hidden = !active && !exit`). 재현할 현재 결함은 없다 | NEXT_HANDOFF(확장) — 보임 잠금 · 사용자가 “나타났다 사라지도록”(D-003)을 보임으로 정하면 승격 |
| D-14 검색 시 확대된 일반 타일 pop(X5-viewer) | 이행 · BLOCKING | 같음 | §20-G EP-10 ⑤ 자리 문장 “확대 **뷰어** 닫기”의 항이다. 일반 타일을 확대한 채 검색이 바뀌는 경로가 실제로 있다 — 전역 검색 `app/OverlayLayer.tsx:75` → `chatActions.openSearchHit`가 세션 `search`를 바꾸고 `RightPanelFrame.tsx:36`이 그것을 읽는다 | BLOCKING |
| X5-search-cond · `:165` 다른 항 | 확장 | 같음 | “검색 시”의 전이 조건은 원문이 가르지 않는다. round 60 도구가 낸 `:165` `search !== undefined` 항 제거도 같은 축이다 | NEXT_HANDOFF(확장) |
| ⑦ 전수 잔여 | 0 | 6 | 아래 | verify 6이 판정 전에 0으로 만든다 |
| D-8~D-12 닫힘 · 동치 3 | — | 같음 | 판정 의미 변경 없음 | — |

- 발동 당시 사실: F 5 → 2(D-13 · D-14 신규). `--judge 0332` exit 3.
- 기존 증거 재분류: D-13 1건. VP-05의 root `PAIR_FAIL`이 풀린다. 다만 EP-5 ② 잔여가 남아 PASS로 세지 않고 verify 6이 판정한다. VP-14 · VP-10의 `BLOCKED_BY:VP-05`도 같이 verify 6으로 넘긴다. AC5는 ❌에서 판정 보류로 바뀐다.
- 리뷰 중 새로 실행한 것:
  1. `RV-exit-term` — `:262` `!exit` 항 제거(`hidden = !active`). `components/rightpanel` + `shared/ui` vitest 235/235 green. Electron `check-right-panel.mjs`는 `long-task-observation`(두 모드, 판정 밖 부하 행)만 실패하고 나머지 행은 통과했다. 보임 축이라 D-13과 같이 확장이다.
  2. `term_mutants.mjs` replay — r5 트리 `:163-170` · `:261-262` · `:116`에서 변이 14개가 나왔다. `components/rightpanel` 51케이스 oracle로 돌려 red 6 · green 8이었다.
  3. replay green 중 `:167-and2`는 X5-viewer와 같은 변이다(D-14 재현). `:262-and2`는 RV-exit-term, `:165-and2`는 X5-search-cond다.
  4. `review_metrics.py --judge 0332`(정정 원장) → `필수 · F 5 → 1 · 검사 완료 범위의 늦은 발견 D-14`(exit 3). 그 리뷰 의무는 이 round 60이 수행했다. 다음 판정은 verify 6의 `--judge`다.
- **⑦ 잔여 정정**: verify 5는 EP-5 ②(직전 실패 D-8)를 호출 대체(VP-05b-u, `:116`)와 다른 값(X5-exit-hidden, `:262`)으로만 돌렸다. 그 자리의 항 변이 6개를 돌리지 않은 채 잔여 0으로 적었다:
  - `:116` 사슬의 `current` · `motion.outgoing` · `!entries.some(…)` 항(`TM-…:116-and2·and3·and4`)
  - `:261` `!active` · `outgoing === id` 항(`TM-…:261-and1·and2`)
  - `:262` `!active` 항(`TM-…:262-and1`)

  위 replay는 좁은 oracle 하나뿐이라 판정에 쓰지 않는다. `src/renderer` 전체와 Electron으로 다시 재서 분류하는 일은 verify 6의 ⑦이 한다(§8 — 하한 sweep은 새 verify의 몫).
- 다음 구현(r6, Claude)의 의무:
  - D-14 — 일반 타일을 확대한 채 검색을 열면 스택은 그대로이고 확대만 풀린다는 대조 입력을 더한다(X5-viewer red).
  - round 60 규칙대로 EP-10 ⑤(`:163-170`) · EP-5 ②(`:116` · `:261-262`) 줄 범위를 `term_mutants.mjs`로 돌리고 `항 변이 K/K`를 적는다. `못 잡음`은 자리 문장에서 인용할 수 있을 때만 테스트를 더하고, 인용할 수 없으면 확장으로 보고한다.
  - D-13은 후보 표로 가므로 의무가 없다.

### 발견 원장 — verify 5 정정(round 60)

| ID | disposition | 직전 상태 | 이번 결과 | 직전 기록 | 증거 |
|---|---|---|---|---|---|
| D-8 | BLOCKING | closed 보고 | 닫힘 | — | 새 실행 |
| D-9 | BLOCKING | closed 보고 | 닫힘 | — | 새 실행 |
| D-10 | BLOCKING | closed 보고 | 닫힘 | — | 새 실행 |
| D-11 | BLOCKING | closed 보고 | 닫힘 | — | 새 실행 |
| D-12 | BLOCKING | closed 보고 | 닫힘 | — | 새 실행 |
| D-13 | NEXT_HANDOFF(확장) | — | 열림 | 검사 완료 | 기존 증거 재분류(round 60) |
| D-14 | BLOCKING | — | 열림 | 검사 완료 | 새 실행 |

- F(5) 정정 = 1(D-14).

## 판정 — verify 6회째: **FAIL**

막는 발견 1(고침 구현자 1 · 설계자 0) — 처음 연 층으로 뒤로 가면 슬라이드가 끝난 뒤 그 층이 불투명도 0에서 다시 나타난다(D-15). 게이트 PASS · head CI green이다. 다음 주체는 구현자(Gemini)다.

| 항목 | 값 |
|---|---|
| 검증 세션 | 새 세션 · 에이전트 `claude` · 구현 턴(`gemini`)과 다른 에이전트 — 다른 모델: 예 |
| 대상 | 구현 커밋 `cc0231ee`(r6) · 설계 `17c55401`(ΔV12) · 좌표 정정 `9c78a50d`(§31-D ④) · 검증한 head `9c78a50d` |
| 확장 창 | verify 6회째 — R-05·R-16·R-29·MD-05는 ΔV11(사용자 요구 변경)로 창 안(§31 Delta V “verify 6·7 동안 창 안”), 그 밖은 창 밖 |
| 기준선 | 구현 커밋이 바꾼 plan 규범 행: 없음(`[구현자 기입]` r6 +36줄만) · 보호 시험·`gate.json` 설계 커밋 밖 변경: 없음 · `Hook-Override` 0건 |
| 게이트 | [`evidence/gate/verify6.md`](evidence/gate/verify6.md) — **PASS** · 85 s / 600 s · 보호 시험 4/4 · pair 5/5(UT 314 · judge fail 0 · IT 75 · ST 10 · AT 581) · 변이 35(red 35 · green 0 · SKIP 0) · 찾은 것 0 |
| CI | head 앱 트리 = `cc0231ee` — GitHub Actions `CI`(run 47319576931) 17단계 success · vitest 13,794 passed·1 expected fail·4 skipped · `node --test` 1,304·fail 0 · lint 0 error·19 warning · `Handoff protocol` success. `9c78a50d`은 `gate.json`만 바꾼다 |
| review 필요 | 불필요 — 게이트 회귀 0 · 새어 나간 결함 보고 0 · 9회째 아님 |

### 0. 좌표 정정 — 게이트 전에

§31-D ④가 정한 “r6 구현 커밋 뒤 첫 게이트 전 재앵커 설계 커밋”이 없었다(r6 구현자 = Gemini는 `gate.json`을 바꿀 수 없어 K2d 한 자리만 보고). r6이 줄을 옮겨 9자리 중 K2d(`:209-212` → 항 0)와 K3c(로딩 분기 `SidePaneSlot.tsx:91` 밖) 등이 다른 줄을 가리켰다. 같은 자리(함수·문장)를 새 줄로 옮기는 좌표만 `9c78a50d`로 정정했다 — 인용·oracle·범위 의미 불변, 이번 라운드 항 변이 31 → 35.

| 자리 | r5 줄 → r6 줄 | 자리 | r5 줄 → r6 줄 |
|---|---|---|---|
| K1 | `11-37` → `11-38` | K2e | `254-283` → `256-286` |
| K2a | `113-117` → `114-118` | K3a | `23-32` → `24-37` |
| K2b | `170-182` → `172-184` | K3b | `42-57` → `47-63` |
| K2c | `186-196` → `188-198` | K3c | `58-87` → `64-96` |
| K2d | `209-212` → `211-214` | 동치 2 | `:116-and2` → `:117-and2` · `:261-and1` → `:264-and1`(근거 줄 `:46-48`→`:47-49` · `:85-99`→`:86-100`) |

### 체크리스트

| # | 확인 | 결과 · 근거 |
|---|---|---|
| 1 | pair 시험이 설계 문장을 검사한다 | ✅ 보호 시험 4파일이 AC5′ (a)~(e) 7케이스 · AC16′ (a)~(e)+자르기+교체 8케이스 · AC35 · 배선 ⑩~⑬을 단언 · UT `useSidePaneOpenTransition.test.ts`가 EP-29 (a)~(f) |
| 2 | production 경로 | ✅ `RightPanelFrame`·`SidePaneHost` 실제 컴포넌트를 가짜 DOM에 렌더 — 화면 모듈·뷰어만 대체(`RightPanelFrame.attach.test.ts:56-68`) |
| 3 | AC마다 핵심 자리·인용 · 동치 | ✅ 9자리 인용 = AC5′·AC16′·AC35·D-038 원문. 동치 2는 줄 이동 뒤에도 같은 문장(`:117`·`:264`)이고 근거 줄 `:47-49`·`:86-100` 내용 불변 |
| 4 | ACTIVE Decision · Product/UX end-to-end | ❌ D-15 — 열림·닫힘 다섯 경우는 성립하나, AC5′ (a) 등장 전환이 붙는 커밋 밖(처음 연 층으로 뒤로 가기)에도 남아 AC12 깊이 전환을 깨뜨린다 |
| 5 | diff 실패 모드 | ❌ D-15(전환 중 클래스 교체가 애니메이션을 다시 시작) · 그 밖: 여는 중 닫기(d) 로딩만 · 닫는 중 재열기(c) 붙은 채 · `!current` 렌더는 `switchSession` layout effect가 즉시 다시 그린다(`:47-49`) — 문제 없음 |
| 6 | 역방향 탐색 | ✅ `scan-surface.sh 17c5540..cc0231e` — 미사용 값 export 0 · 테스트 전용 1(`SchedulesScreenProps` — 기존 타입 export, r6은 `paneWidth` 한 줄만) · 형제 비대칭 0 |
| 7 | 사람 실기 경계 | ⚠️ Electron `check-right-panel.mjs` 행(D-042)은 바이너리 없음으로 못 돌렸다 · D-15는 가짜 DOM 클래스 순서 + Chromium CSS 재현으로 사람 없이 확정했다 |
| 8 | 운영 산출물 | ✅ `[구현자 기입]` r6 다섯 필드 · trailer 7키 · 바뀐 `AGENTS.md` 0 · `design-components.md` `PaneLoading` 행 추가 |

### 발견

| ID | 발견 | 출처 | 처리 | 근거 |
|---|---|---|---|---|
| D-15 | 처음 연 층으로 뒤로 가면 슬라이드가 끝난 뒤 그 층이 불투명도 0에서 다시 나타난다(150 ms). `useAttachEntry`(`RightPanelFrame.tsx:338-342`)의 키가 열림 뒤에도 남아 `attachIn`(`:290`)이 그 층에서 계속 참이다 | AC12 “push와 pop이 서로 반대 방향으로 부드럽게 진행된다” · AC5′ (a) 등장 전환은 “`open`이 된 커밋에 붙는다” | 고침(구현자) | 재현 ①(가짜 DOM, 보호 시험 하네스): 열기 → 산출물 push → 뒤로 → 맨 아래 층 클래스 `panel-enter-back,motion-safe:animate-surface-in` → 정착 뒤 `motion-safe:animate-surface-in`(r5는 `panel-enter-back` → 없음) ② Chromium: 같은 클래스 교체에서 `animation-name` `panel-from-left` → `surface-in`, 불투명도 0.00·0.18·0.49·0.74·0.92(r5 1.00 유지) |
| D-15a | 위 자리는 핵심 자리 밖이라 게이트가 심지 않는다 — 손 변이 `attachIn` 항을 참으로·`useAttachEntry` 키 비교 제거·`!attached` 가드 제거 3건 green(`RightPanelFrame.attach`+`.transition` 15케이스) | 손 변이(`mutate.mjs`, 원복 확인) | 불필요 — 비핵심 자리(D-15와 같은 결함의 모양) | 고칠 때 D-15 입력이 이 3건을 red로 만들어야 한다 |

- D-15 입력(구현자): `RightPanelFrame.transition.test.ts`(UT 소유)에 “열림 → push → 뒤로 정착” 뒤 처음 연 층에 `motion-safe:animate-surface-in`이 없음을 단언한다. `attached`가 참이 된 커밋 한 번만 등장 전환을 주도록 고친다.

### 사람 vs 에이전트

- Electron `open-content-after-motion`·`close-content-after-motion` 행(D-042 운영 gate)과 §30-E ⑥ 시각 실기는 남는다 — 이 컨테이너에 Electron 바이너리가 없다.

### 갱신한 곳

- plan `[검증자 기입] 파생 이슈`: `V5-D14` → 닫힘(`D14-viewer` red) · `V6-D15` 추가.
- INDEX: 상태 `FAIL` · 다음 주체 **Gemini** · 라운드 7 · 대상 커밋 좌표(`cc0231ee`·`17c55401`·`9c78a50d` — `git cat-file -t` = commit · `origin/main` 미포함).
- 후보 표: 변경 없음.

## 판정 — verify 7회째: **PASS** (기계 범위)

막는 발견 0(고침 구현자 0 · 설계자 0) — D-15가 닫혔다(처음 연 층으로 뒤로 가도 `motion-safe:animate-surface-in`이 다시 붙지 않는다). 다음 주체는 사람(D-042 Electron 운영 gate · §30-E ⑥ 시각 실기)이고, archive 이동은 그 뒤다.

| 항목 | 값 |
|---|---|
| 검증 세션 | 새 세션 · 에이전트 `claude` · 구현 턴(`gemini`)과 다른 에이전트 — 다른 모델: 예 |
| 대상 | 구현 커밋 `2109c76e`(r7) · 설계 `17c55401`(ΔV12) · 좌표 `9c78a50d` · 검증한 head `2109c76e` |
| 확장 창 | verify 7회째 — R-05·R-16·R-29·MD-05는 ΔV11 창의 마지막 회(§31 Delta V “verify 6·7”), 그 밖은 창 밖 |
| 기준선 | 구현 커밋이 바꾼 plan 규범 행: 없음(`[구현자 기입]` r7 +19줄만) · 보호 시험·`gate.json` `9c78a50d..2109c76e` 변경 0 · `Hook-Override` 3건(`94423fdb`·`a6b51e8b`·`b38585a6` — 리베이스 해시 정정, 앱·보호 시험 무관) |
| 게이트 | [`evidence/gate/verify7.md`](evidence/gate/verify7.md) — **PASS** · 85 s / 600 s · 보호 시험 4/4 · pair 5/5(UT 314 · judge fail 0 · IT 75 · ST 10 · AT 583) · 변이 35(red 35 · green 0 · SKIP 0) · 찾은 것 0 |
| CI | head `2109c76e` — GitHub Actions `CI`(run 47335999453) 18단계 success · vitest 1,218파일 13,796 passed·1 expected fail·4 skipped · `node --test` 1,304·fail 0 · lint 0 error·19 warning · `Handoff protocol`(run 47335998196) success |
| review 필요 | 불필요 — 게이트 회귀 0 · 새어 나간 결함 보고 0 · 9회째 아님 |

### 체크리스트

| # | 확인 | 결과 · 근거 |
|---|---|---|
| 1 | pair 시험이 설계 문장을 검사한다 | ✅ 보호 시험 4파일 그대로(4/4 동일) · r7 UT 2케이스가 AC12 “열림 → push → 뒤로” 슬라이드 중·정착 뒤 모두 surface-in 없음, AC5′ (c) 닫는 중 재열기 미재생 · (a) 완전 닫힘 뒤 재생을 단언(`RightPanelFrame.transition.test.ts:291-342`) |
| 2 | production 경로 | ✅ 실제 `RightPanelFrame`을 가짜 DOM에 렌더하고 `panelActions` 실제 스토어로 push·back·close |
| 3 | AC마다 핵심 자리·인용 · 동치 | ✅ 9자리·동치 2 변경 없음 · r7 줄(`RightPanelFrame.tsx:341`)은 핵심 자리 밖(D-15a와 같은 비핵심 자리)이라 게이트가 새로 심지 않는다 → 손 변이로 대신 확인(#5) |
| 4 | ACTIVE Decision · Product/UX end-to-end | ✅ D-15 재현 입력이 닫힘: 뒤로 → 맨 아래 층 클래스 `panel-enter-back` → 정착 뒤 surface-in 없음(H1 원복 변이로 r6 동작이 red임을 확인). 세션 교체는 `direction === 'session'`이 따로 준다(`:290`) |
| 5 | diff 실패 모드 | ✅ 빠른 뒤로·pop-to: `attached` 중 `displayKey`가 바뀌면 즉시 `null`이라 같다 · 닫기: `close()`가 스택을 비워(`rightPanelStore.ts:111`) 남는 층은 비활성 exit 층 — r6과 같다 · 손 변이 6건 중 5 red, `H2`(`key !== null` 제거)는 같은 값 `setKey(null)`만 더해 동치 |
| 6 | 역방향 탐색 | ✅ `scan-surface.sh 9c78a50..2109c76` — 미사용 export 0 · 테스트 전용 0 · 형제 비대칭 0 |
| 7 | 사람 실기 경계 | ⚠️ Electron `check-right-panel.mjs` 행(D-042)·§30-E ⑥ 시각 실기는 남는다 — 이 컨테이너에 Electron 바이너리 없음. D-15는 가짜 DOM 클래스 순서로 사람 없이 닫았다 |
| 8 | 운영 산출물 | ✅ `[구현자 기입]` r7 다섯 필드 · trailer 6키 파싱(`git log -1 --format='%(trailers:only=true)' 2109c76`) · 바뀐 `AGENTS.md` 0 |

### 발견

| ID | 발견 | 출처 | 처리 | 근거 |
|---|---|---|---|---|
| D-15 | 처음 연 층으로 뒤로 가면 surface-in이 다시 붙던 결함 — 닫힘 | verify 6 D-15 · AC12 · AC5′ (a) | 닫힘 | `RightPanelFrame.tsx:341` · UT 2케이스 green · H1(`:341` 제거) 2 failed |
| D-16 | 손 변이 `H2` — `attached && key !== null && key !== displayKey` → `attached && key !== displayKey` green(17/17) | 손 변이(`mutate.mjs`, 원복 확인) | 불필요 — 동치 | `key`가 이미 `null`이면 `setKey(null)`은 같은 값이라 React가 상태를 바꾸지 않는다 — 관측 결과 불변 |

손 변이 재현(저장소 루트): `node .agents/skills/handoff-verify/scripts/mutate.mjs <spec> --cwd app` — oracle `RightPanelFrame.transition` + `RightPanelFrame.attach`(17케이스). H1 `:341` 제거 red · H2 동치 green · H3 `attachIn` 참 고정 red · H4 `!attached` 가드 제거 red · H5 반환 키 비교 제거 red · H6 키 비교 없이 초기화 red.

### 사람 vs 에이전트

- Electron `open-content-after-motion`·`close-content-after-motion` 행(D-042 운영 gate)과 §30-E ⑥ 시각 실기 — Electron 바이너리가 있는 사용자 PC에서.

### 갱신한 곳

- plan `[검증자 기입] 파생 이슈`: `V6-D15` → 닫힘.
- INDEX: 상태 `PASS`(기계 범위) · 다음 주체 **사람** · 라운드 7 · 대상 커밋 좌표 r7 `2109c76e`(`git cat-file -t` = commit · `origin/main` 미포함).
- 후보 표: 변경 없음.
