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
