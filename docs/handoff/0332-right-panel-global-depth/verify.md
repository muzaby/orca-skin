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
| 대상 커밋/range | `18b5d5f..c4ad10ec`. r1 `d3d4fa10`~`854bcaa5`(Codex) · r1.3 `8e084a4f`(Codex) + `8bdf106d`(Claude) · ΔV5 `c4ad10ec`. 앱 트리는 0331 verify 1과 같은 HEAD(`3c6bc597`) — PR 브랜치 해시, `origin/main` 조상 아님 |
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
| 대상 커밋/range | `17377100..db2ac8cb`의 0332 커밋 — ΔV6 설계 `f0cc5c8f` · r1.4 `04204785` · ΔV6 정정 `ae75c84f` · r1.4.2 `df6a73b8` · ΔV7 `c923b672` · r1.5 `755fcf90` · ΔV8 `5e96588d` · r1.6 `0774237d` · `Handoff: none` `c75ac87d`(아이콘 40px) · ΔV9 `b80f394a` · r1.7 `43e7abc5`. PR 브랜치 해시, `origin/main` 조상 아님 |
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

- verify 1 뒤 설계 커밋(ΔV6~ΔV9)과 구현 커밋이 갈려 있다. 구현 커밋의 plan 변경은 `[구현자 기입]`과 메타 상태뿐인지 r1.7 `43e7abc5`로 표본 확인했다.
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

[0335 verify 2 §3](../0335-compositor-scroll/verify.md)와 같은 HEAD `db2ac8cb` 실행 — 가드 6종 · lint 0 error · typecheck 0 · vitest 기준선 1파일(root CLI) · `node --test` 1,269/1,269 · 빌드·스모크 PASS. `check-right-panel.mjs` 기준 실행 exit 1(장기 작업 관측 행) · ΔV5 판정 `ok:true`.

### 4. Repository operation checks

- INDEX 대상 커밋: 위 메타의 해시 기입. trailer: 구현 커밋 `755fcf90`·`0774237d`·`43e7abc5` → Agent·Handoff·Status·Criteria-Met·(Criteria-Pending)·Verified-By·Co-Authored-By·Claude-Session · 설계 `c923b672`·`5e96588d`·`b80f394a` → Agent·Handoff·Status·Co-Authored-By·Claude-Session · `c75ac87d` → `Handoff: none`(한 줄 크기 변경 — 0332 화면이지만 사용자 요청 한 줄이라 카브아웃 범위).
- r1.4 sweep spec·결과 파일이 저장되지 않았다(`impl-r1.4/` 없음 — r1.5~r1.7은 있다). 다음 verify가 ΔV6 등록 변이를 다시 돌릴 원문이 plan 표의 서술뿐이다(D-5 기록).
- `[구현자 기입]` r1.4.2(`df6a73b8`)는 짧은 표 하나로 접혔다 — 정정 턴이라 막지 않고 기록한다.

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
