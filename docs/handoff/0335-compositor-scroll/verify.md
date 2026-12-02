# Verify — 0335-compositor-scroll

> 검증 절차는 [`handoff-verify/SKILL.md`](../../../.agents/skills/handoff-verify/SKILL.md), 협업/상태 머신은 [`docs/handoff/AGENTS.md`](../AGENTS.md).

## verify 1 — RETURN_TO_PLAN

**판정: RETURN_TO_PLAN.** 창 안 확장 후보 4건(D-4~D-7)이 PLAN_GAP이다. 가장 무거운 것은 D-4 — AC6′ 판정(`check-indicator-look`)이 경고등 펄스를 scale 4로 키우거나 투명도 애니메이션을 빼도 통과해, D-035 "크기 그대로 · 투명도 0.70→0.55→0"을 지키는지 재지 못한다. 막는 이행 결함 3건(D-1~D-3)이 함께 남는다 — AC17′ ② 목록 판정 1회 red(51ms) · `before` 커서 입력이 형제 값과 같음 · AC17′ ④ 스피너를 아무도 보지 않음. Electron 판정 8종 중 7종 exit 0, 운영 gate는 green이다. ⑦은 ΔV7·ΔV8만 돌았고 V1~ΔV6.6 열거 항목은 전수 잔여로 verify 2에 넘어간다.

## 메타

| 항목 | 값 |
|---|---|
| slug | `0335-compositor-scroll` |
| 검증자 | Claude Code |
| 일자 | 2026-11-30 |
| 대상 커밋/range | `17377100..197f02da`의 0335 커밋 42개(설계 18 · 구현 24, `git log … \| grep 0335` 기준 — 주요 구현 r1 `9ab6b2dc`~`7dd375a5` · r1.2 `5114c338`·`25ddb75c` · r1.3 `71a426f6` · r1.4 `197f02da`). 같은 범위에 0332·0336·0337 커밋이 섞여 있다. 모두 PR 브랜치 해시, `origin/main` 조상 아님 |
| 구현 전 plan 기준 | V1 `7074a645` · ΔV1 `ed0dc39a` · ΔV2 `9d731c40` · ΔV3 `9efbbff3` · ΔV4 `a8b09499` · ΔV5 `005b5feb` · ΔV6 `4a6fc4dd`·`b5a59b35` · ΔV6.2~6.6 `23ffb612`·`a0b01c6c`·`6396cfe0`·`6a1c632a`·`d3516ee6` · ΔV7 `e5f6af9e` · ΔV8 `92ab54db`·`273e2c5e` |
| V mode / 유효 V | `Baseline V1 + ΔV1 … ΔV8`(메타는 `V1 + ΔV1`에 멈춰 있다 — D-8) |
| 라운드 | 1 → 2 |
| 상태 | RETURN_TO_PLAN |
| 확장 창 | verify 1회째 — 창 안(모든 노드) |
| 독립 축(⑥) | 2축 — (a) 배열 원천이 자랄 때 열린 첫 페이지 여유(`usePagedRows`, 3행 → 4행) red · (b) 경고등 판정 민감도(크기·투명도 변이 4) 전부 green. 발견 2(D-5 · D-4) |
| 열거 sweep(⑦) | 1회째 — **ΔV7·ΔV8 범위만**: 고유 변이 36(페이징 상태 기계·훅·목록 훅·끝 행 31 · 여유 1 · 경고등 4 — 단위 green 항목은 `check-list-attach`로 다시 돌림). 잡음 17 · 못 잡음 17(이행 2 · 확장 15) · 동치 1 · 경계 1. **전수 잔여: V1~ΔV6.6의 열거 항목 전부** — EP-1·EP-2·EP-3·EP-4·EP-5·EP-6·EP-7·EP-8·EP-9·EP-11(′)·EP-12(′)·EP-13(′)·EP-14·EP-15(76자리)·EP-16·EP-17의 자리·규칙 칸 분기, VP-01~VP-41의 등록 변이. verify 2의 ⑦ 범위로 넘어간다 |
| 발견 분류 | 이행 3 · 현재 0 · 확장 4(막음 4) · 경계 1 · 비귀속·기록 2 |
| 리뷰 필요 여부 | 불필요 — §14 |
| 구현 주체·문맥 | 설계자 = 구현자(r1~r1.4) = 검증자(Claude). plan validity는 자기 설계 감사다 |

## 0. 기준선 / plan 변경 확인

- 설계(`Status: designed`)와 구현 커밋이 갈려 있어 기준선이 성립한다. 구현 커밋의 plan 변경은 `[구현자 기입]`·메타 상태뿐인지 표본 확인(`1ecc6d93`·`5a9244af`·`197f02da` — 보고 절 추가).
- Decision 변경은 모두 사용자 결정(D-016 갱신·D-018~D-022·D-028·D-031~D-035) 또는 현재 결함 정정(D-029·D-030)이다.
- 채점 기준: 현재 plan 원문(AC1′·AC2′·AC6′·AC7′·AC8′·AC16′·AC17′ 등 CHANGED 반영).

### Plan validity

| 검사 | 판정 | 근거 |
|---|---|---|
| 유효 V 재구성 | 유효(기록 D-8) | §20~§25-G가 적용 순서대로 있어 재구성된다. 메타 `유효 V`는 `V1 + ΔV1`, Ledger D-006·D-007·D-014는 대체됐는데 `ACTIVE` 그대로 |
| NEW/CHANGED ↔ REQUIRED | 유효 | ΔV1 표 · ΔV7 `MD-33′`·`AR-33′` |
| §10 자리 | 유효 | ΔV7 검색 `rg -n "useProgressiveRows\|usePagedRows\|PageEdge" app/src/renderer/src -g '!*.test.*'` → 정의 3파일 + 사용 2파일, 목록 밖 0 |
| 선택 적대 증거의 민감도 | **확장(D-4)** | ΔV8 AC6′ 판정이 D-035 변이 4개를 하나도 잡지 못한다(§4) |
| 운영 gate | 유효 | §7-A |

## 1. Product & UX / ACTIVE Decision 요약 — 이번 관측

| Decision | 관측 |
|---|---|
| D-001·D-002·D-003·D-013 | `check-scroll-surfaces` 28표면 violation 0 · exit 0(196초) — 메인 스레드 필요 표면은 `EXPECTED_MAIN`(K1 패널 손잡이 · K3 행 마운트)로만 갈린다 |
| D-006·D-035 | `check-indicator-look` exit 0 — 광택 띠 중심 ±0.3px · 스피너 ≥98.69% · 경고등 반지름 7~9px(≤13) · 고리 0.3 → 40.9. 단 판정 민감도 부족(D-4) |
| D-011 | `check-settings-rail` items 34 · 끝까지 · Tab 마지막 보임 |
| AC4(컴포저) | `check-composer-align` 5시나리오 최대 0.31px(≤1) |
| D-013 AC16′ | `check-scroll-surface-colors` 82상자 · 차이 0 |
| D-020 AC2′ · AC15 일부 | `check-transcript-history` exit 0(374초) · `check-transcript-selection` exit 0 |
| D-031~D-034 AC17′ | `check-list-attach` 18표면 중 17 ok · `list-schedules-1200` 1회 FAIL(`noLongTask` 51ms@1010) — 같은 표면 재실행 3회 0·0·50ms(D-1) |

## 2. 구현 결과 비판적 검토 — ΔV7·ΔV8

| 질문 | 판정 | 근거 |
|---|---|---|
| A 대신 B | 1건 | 끝 표지 IO가 `root` 없이 문서 뷰포트를 잡아 `rootMargin` 1,500px가 중첩 스크롤 상자 안에서 효과가 없다 — 여유 0 변이(L06)가 2회 다시 돌려도 판정·페이지 수가 같다. 코드 주석("두 화면 앞에서 다음 페이지")과 어긋나지만 D-031("끝에 닿으면 스피너")은 여유를 요구하지 않는다 → D-6 |
| 상태 변화 후 남는 것 | 1건 | 배열이 자라면 열린 첫 페이지(≤500)를 채우지 않고 끝 표지 교차를 기다린다 — ⑥ 3행 → 4행에서 `rows` 3행 → D-5 |
| 판정 도구가 목표를 재는가 | 1건 | AC6′ 판정은 "보이는 반지름"(투명도 문턱 이상)과 고리 진하기 합만 본다. 투명도 곡선을 빼면 보이는 반지름이 12px로 커져도 ≤13이고, 기준 진하기가 0.3이라 1.2배 문턱은 거의 모든 변이를 통과시킨다 → D-4 |

## 3. 역방향 탐색

- `shared/ui/paging/` export 4종은 production 소비자 2(`VirtualCatalogList.tsx:35` · `SidebarRows.tsx:36`)가 있다. `PageSource.async`·`before` 방향은 소비자 0 — §25-F 선언 경계("비동기 원천의 실제 IPC 소비자는 없다 · `before`는 단위로만").
- 판정 도구가 남긴 git worktree `…/32593559-…/scratchpad/base`(`ed0dc39a`)는 이번 실행이 아니라 앞 세션 잔여다(도구는 `finally`에서 지운다 — `check-indicator-look.mjs:126-131`). 이번 검증은 건드리지 않았다.

## 4. 증거 재측정 — 고장 이력

- 하네스: `mutate.py` · spec·결과 [`verify-r1/`](verify-r1/) — `sweep-paging.jsonl`(oracle: `shared/ui/paging` · `shared/ui/virtual` · `features/sessions/components` vitest 75케이스) · `sweep-electron.jsonl`·`sweep-paging-electron.jsonl`(oracle: `check-list-attach --surfaces …` · `check-indicator-look`).
- 하한: ① ΔV7 구현자 선택 증거(M1 붙이는 중 요청 · M3 여유 0)와 같은 꼴(L02·L08 · L06) · ⑤ 형제 맞바꿈(P03 `before`/`after` 커서) · ⑥ 위 메타 · ⑦ ΔV7·ΔV8 범위.
- **Electron 판정의 장기 작업 잡음**: L03x·L06은 첫 실행 red였으나 같은 변이를 2회씩 다시 돌리면 모두 ok — 실패 이유가 변이가 아니라 컨테이너 장기 작업 흔들림이라 `잡음`으로 세지 않았다.

| ID | 자리 | 종류 | 결과 | 근거 | 분류 |
|---|---|---|---|---|---|
| P01·P02·P04~P08·P10~P12 | `pagedRows.ts` 중복·end 가드 · count · 세대 · after 완료 · 실패 세대 · 초기 before · reset 세대 | 제거·다른 값 | 잡음 10 | `pagedRows.test.ts` | — |
| **P03** | `pagedRows.ts:44` `before` 커서 → `state.end` | 맞바꿈 | **못 잡음** | 유일한 `before` 입력이 `initialPaged(700)`(start = end = 700)이라 두 커서 값이 같다 | 이행 → D-2 |
| **P09** | `:70` `before` 짧은 페이지 → 끝 아님 | 제거 | 못 잡음 | `before` 짧은 페이지 입력 없음 | 확장 → D-7 |
| R01·R02·R05·R07~R09 | `usePagedRows` 키 교체 비우기·세대 · 늦은 응답 · 실패 · 첫 비동기 로드 · 창 자르기 | 제거·다른 값 | 잡음 6 | `usePagedRows.test.ts` | — |
| **R03·R04·R11** | `:77` 배열 길이로 끝 다시 열기·닫기 · `:84` 요청 때 다시 열기 | 제거 | 못 잡음 | 배열이 자라거나 줄어드는 입력 없음 | 확장 → D-5 |
| R10 | 첫 배열 페이지 수령 수 → `pageSize` | 다른 값 | 동치(열거 입력) | 창 자르기(`Math.min`)가 같은 행을 보인다 — 다른 것은 배열이 자랄 때뿐(D-5) | 동치 |
| **R06** | `:113` 비동기 `before` 행을 뒤에 붙임 | 맞바꿈 | 못 잡음 | 비동기 × `before` 입력 없음 | 확장 → D-7 |
| L01 (= L09) | 붙이는 중 `loading` 표시 | 제거 | 잡음 1(두 oracle) | 단위 1 · `check-list-attach` `pages [824,1000,1200] (edge loads 0)` | — |
| **L02·L08** | `usePagedList.ts:51` 붙이는 중 요청 가드 | 제거 | 못 잡음(단위·Electron 2회) | 구현자 M1은 53ms red였다 — 이번 3회 모두 장기 작업 0 | 확장 → D-6 |
| **L03·L07** | `:60` 교차 유지 중 재요청 | 제거 | 못 잡음(Electron 3회) | 페이지가 붙으면 표지가 화면 밖으로 밀려 교차가 다시 바뀐다 | 확장 → D-6 |
| **L04** | `:7` 페이지 500 → 400 | 다른 값 | 못 잡음 | 판정은 페이지 수(`pages [...]`)만 보고 크기를 고정하지 않는다 — 1,200행은 400이어도 세 페이지 | 확장 → D-6 |
| **L05** | `:41` 점진 렌더 표지 연결 제거 | 제거 | 못 잡음 | — | 확장 → D-6 |
| **L06** | `:9` 여유 1,500px → 0 | 다른 값 | 못 잡음(2회 재실행) | §2 — 중첩 스크롤 상자에서 `rootMargin` 무효 | 확장 → D-6 |
| **E01** | `PageEdge.tsx:20` `end`에서 빈 행(32px) 남김 | 제거 | 못 잡음 | 판정은 `data-page-edge` 값만 본다 | 확장 → D-6 |
| **E02** | `:41` 스피너 제거 | 제거 | **못 잡음** | 판정이 `[data-page-edge]` 속성만 읽는다(`probe.tsx:876-889`) | 이행 → D-3 |
| E03 | 다시 시도 버튼 무동작 | 호출 대체 | 못 잡음 | 배열 원천은 실패하지 않는다 — §25-F "비동기 원천의 실제 IPC 소비자는 없다" | 경계 |
| **B8a** | `app.css:305-307` 투명도 애니메이션 제거(점 크기 3배 불투명 유지) | 제거 | **못 잡음** | `check-indicator-look` exit 0 | 확장 → D-4 |
| **B8b** | 투명도 0.70·0.55 → 0.10·0.08 | 다른 값 | 못 잡음 | 같음 — 고리 기준 0.3의 1.2배 문턱 | 확장 → D-4 |
| **B8c** | `scale(3)` → `scale(4)`(펄스 최대 16px) | 다른 값 | 못 잡음 | 같음 — 보이는 반지름 ≤13 | 확장 → D-4 |
| **B8d** | 70%·100% 투명도 0 → 0.55 | 다른 값 | 못 잡음 | 같음 | 확장 → D-4 |

- 검산: 고유 변이 36(L07=L03 · L08=L02 · L09=L01은 같은 변이를 Electron oracle로 다시 돈 것) = 잡음 17 · 못 잡음 17 · 동치 1(R10) · 경계 1(E03). 못 잡음 분류: 이행 2(P03·E02) · 확장 15(D-4 4 · D-5 3 · D-6 6 · D-7 2).
- Electron 재실행으로 green이 된 첫 red 2건(L03x · L06)은 잡음에서 뺐다.
- 동작 보존 추출 라운드: 아니오.

## 5. V-pair closeout

| Pair | 결과 | 근거 |
|---|---|---|
| UT-33′ (MD-33′) | **PAIR_FAIL** (root) | D-2 — `before` 커서 · 확장 D-5·D-7 |
| IT-33′ (AR-33′) | **PAIR_FAIL** | D-1(AC17′ ②) · D-3(AC17′ ④ 스피너) · 확장 D-6 |
| VP-06 (AC6′ 경고등) | PASS(관측 값) · 확장 D-4 | `check-indicator-look` exit 0 |
| VP-01′·VP-03·VP-05·VP-08′·VP-18 범위 표면 | 미판정 — Electron gate green · ⑦ 잔여 | `check-scroll-surfaces` 28 violation 0 |
| VP-04 (AC4) · VP-10 (AC10) · VP-32 (AC16′) · VP-02·VP-16 (AC2′) | 미판정 — Electron gate green · ⑦ 잔여 | 위 §1 |
| VP-07·VP-12·VP-22~VP-31·VP-36~VP-41 | 미판정 — 단위 gate green · ⑦ 잔여 | vitest 필터 없음 green |
| VP-13 (AC13) · VP-15 일부 | 미재측정 — 이번에 `--perf`·스트리밍·visible-views·right-panel을 돌리지 않았다 | ⑦ 잔여와 함께 verify 2 |
| VP-14 (AC14) | 사람 실기 대기 | Windows 설치본 |

### AC 세부와 합계

- 이번 관측: ✅ AC1′·AC2′·AC3·AC4·AC5·AC6′(관측 값)·AC7′·AC8′·AC10·AC12·AC16′·AC18·AC19·AC21 = 14 · ❌ AC17′(1회 red · 스피너 미관측) · ⚠️ AC11(단위만) · AC14(사람) · AC15(이번엔 이력·선택만 — 스트리밍·Git 기준선 실패는 INDEX 후보 행) · 미재측정 AC13.
- 합계 재측정: `✅ 14 · ⚠️ 3 · ❌ 1 · 미재측정 1 = 19` · 자기보고 `✅16 · ⚠️3` · 커밋 `197f02da` `Criteria-Met: 16/19` · INDEX 비고 `✅16·⚠️3` — **갈림**: AC17′(❌, D-1·D-3) · AC13(이번 미재측정).

### 현재 변경의 운영 gate

| Gate | 결과 | 관측 |
|---|---|---|
| 가드 6종 · lint · typecheck · vitest 필터 없음 · `node --test` · 빌드·스모크 | PASS(기준선 1파일 분리) | [0336 verify §5](../0336-auto-update-setting/verify.md) · [0337 verify §5](../0337-mcp-failure-nonblocking/verify.md)와 같은 HEAD 실행 — compositor-rules "발견 4 · 허용 4" · lint 0 error·19 warning · vitest 실패 1파일(root CLI) · `node --test` 1266/1266 · build·smoke-hosts·smoke-preload exit 0 |
| Electron 판정 | 7/8 exit 0 | scroll-surfaces 0 · list-attach **1** · indicator-look 0 · surface-colors 0 · composer-align 0 · settings-rail 0 · transcript-selection 0 · transcript-history 0 |
| message-bus | PASS | 0335 커밋 42개 `Agent: claude` 파싱 · 구현 커밋 `Verified-By: pending` |

## 11. Repository operation checks

- INDEX 대상 커밋: `ed0dc39`(7자) → `ed0dc39a`로 기입, r1~r1.4 자리표시자 → 위 해시(PR 브랜치, `main` 미병합).
- `[구현자 기입]`: r1·r1.2·r1.3은 7필드가 있다. r1.4(ΔV8)는 구현 보고 표 하나로 접혔다 — 사용자 결정 ΔV의 한 줄 CSS 턴이라 막지 않고 기록한다(D-9).

## 13. Finding disposition

| # | finding | 분류 · 근거 | disposition | 후속 |
|---|---|---|---|---|
| D-1 | `check-list-attach` `list-schedules-1200` 첫 페이지 붙이는 중 장기 작업 51ms(1/4회 · 다른 1회 50ms) | 이행 — AC17′ ② "첫 페이지 붙이기 동안 50ms 넘는 장기 작업 0" | BLOCKING | 구현: 예약 작업 행의 덩어리 비용 확인(경계값 표면) · 재실행 기록 |
| D-2 | `before` 커서 입력이 `after` 커서와 같은 값(start = end)이라 맞바꿈이 안 잡힌다(P03) | 이행 — MD-33′ "`before` 방향" · §공통 V "운반 값은 형제 값과 구별" | BLOCKING | 구현: start ≠ end인 창에서 `before` 요청 |
| D-3 | 끝 행 스피너를 아무 판정도 보지 않는다(E02) | 이행 — AC17′ ④ "끝 자리 상태가 `loading`(스피너)" | BLOCKING | 구현: 판정 또는 렌더 테스트가 `loading`에서 스피너(`role=status`)를 단언 |
| D-4 | AC6′ 판정이 D-035 변이 4개(투명도 애니메이션 제거 · 7배 약화 · scale 4 · 끝 투명도 유지)를 모두 통과시킨다 | 확장 — 판정이 Decision 주어(크기 그대로 · 투명도 곡선)보다 좁다 | PLAN_GAP(창 안) | 설계: 위상별 고리 투명도·펄스 최대 반지름(투명도 무관 기하)으로 AC6′ 판정식 채택 또는 경계 |
| D-5 | 배열 원천이 자랄 때 열린 페이지 여유를 채우지 않는다(⑥ 3 → 4행 red) · 길이 변화 분기 R03·R04·R11 미잠금 | 확장 — MD-33′ 목록에 길이 변화 없음 | PLAN_GAP(창 안) | 설계: "열린 페이지 안 성장은 즉시 보임" 채택 또는 경계 |
| D-6 | `usePagedList`·`PageEdge`의 가드·설정 6항(붙이는 중 요청 · 교차 유지 재요청 · 페이지 500 · 점진 표지 · 여유 1,500px(중첩 스크롤에서 무효) · `end` 빈 행)이 어떤 판정으로도 관측되지 않는다 | 확장 — AC17′ 판정이 재지 않는 항목 | PLAN_GAP(창 안) | 설계: 항목별 채택(단위 `usePagedList` 테스트 · 판정에 페이지 크기·빈 끝 행) 또는 경계. 여유는 `root`를 스크롤 상자로 두거나 값을 지운다 |
| D-7 | `before` 짧은 페이지 · 비동기 `before` 행 순서(P09 · R06) | 확장 — 사용처 0(§25-F 경계)의 세부 분기 | PLAN_GAP(창 안) | 설계: 채택 또는 경계 |
| D-8 | plan 메타 `유효 V`(`V1 + ΔV1`)와 Ledger 상태(D-006·D-007·D-014) 미갱신 | 기록 | NON_BLOCKING | 설계 턴에서 함께 정정 |
| D-9 | r1.4 `[구현자 기입]` 필드 접힘 | 기록 | NON_BLOCKING | 다음 구현 턴부터 7필드 |

### 발견 원장 — verify 1

| ID | disposition | 직전 상태 | 이번 결과 | 직전 기록 | 증거 |
|---|---|---|---|---|---|
| D-1 | BLOCKING | — | 열림 | — | 새 실행 |
| D-2 | BLOCKING | — | 열림 | — | 새 실행 |
| D-3 | BLOCKING | — | 열림 | — | 새 실행 |
| D-4 | PLAN_GAP | — | 열림 | — | 새 실행 |
| D-5 | PLAN_GAP | — | 열림 | — | 새 실행 |
| D-6 | PLAN_GAP | — | 열림 | — | 새 실행 |
| D-7 | PLAN_GAP | — | 열림 | — | 새 실행 |
| D-8 | NON_BLOCKING | — | 열림 | — | 새 실행 |
| D-9 | NON_BLOCKING | — | 열림 | — | 새 실행 |

## 14. Review Signals

| 리뷰 필요 여부 | 근거 | 검토할 질문 |
|---|---|---|
| 불필요 | verify 1회째 — 의무 트리거 없음 | — |

- 반복된 환경 한계: 컨테이너 소프트웨어 렌더의 장기 작업 흔들림 — 같은 변이가 1회 red · 2회 green(L03x·L06). Electron 판정 변이는 재실행으로 실패 이유를 확인해야 `잡음`으로 셀 수 있다.
- 독립 축(⑥) 발견 2(D-4·D-5, 확장).

## 15. 결론

- 상태: RETURN_TO_PLAN · verify 1회째(창 안). ⑦ 전수 잔여(V1~ΔV6.6)는 verify 2로 넘어간다.
- 리뷰 불필요 — verify 1회째, 의무 트리거 없음.
- pair: root PAIR_FAIL 2(UT-33′ · IT-33′) · 미판정(⑦ 잔여) 다수 · 사람 실기 1(VP-14).
- PLAN_GAP: D-4 → VP-06 · D-5·D-7 → UT-33′ · D-6 → IT-33′.
- AC: ✅14 · ⚠️3 · ❌1 · 미재측정 1 = 19.
- 다음 단계: 설계자가 D-4~D-7을 ΔV9로 고정(D-8 메타 정정 포함, 별도 설계 커밋) → 구현자 D-1~D-3 + 채택 항목. 0331·0332 보류(D-005)는 0335 PASS까지 그대로.

---

## verify 2 — FAIL

**판정: FAIL.** verify 1의 PLAN_GAP 4건(D-4~D-7)은 ΔV9가 채택했고, 등록 변이 31행이 모두 red라 그 분기가 잠겼다 — 경고등 변이 B8a~B8d도 이제 `beacon-scale`·`beacon-opacity` 행에서 red다. D-2·D-3도 닫혔다. 막는 것은 ΔV9가 새로 열거한 AC6″ 판정의 두 항이다 — 위상 목록(`electron-main.mjs:12`)에서 위상 하나를 지워도 판정이 통과하고(D-10), 판정 순수부 테스트에 허용 경계 입력이 없어 허용값을 두 배로 늘려도 통과한다(D-11). D-1(AC17′ ② 51ms)은 이번 `check-list-attach` 2회 36표면에서 장기 작업이 모두 0ms라 재현되지 않아 닫는다(원인 미확정 — 다시 나오면 재개). V1~ΔV6.6 열거 항목의 ⑦ 전수 잔여는 이번에도 돌지 못해 verify 3으로 넘어간다(막는 발견이 있어 넘길 수 있다).

### 메타

| 항목 | 값 |
|---|---|
| 일자 | 2026-12-01 |
| 대상 커밋/range | ΔV9 설계 `cf9324f9` · r2 구현 `6133479f`. gate는 브랜치 HEAD `db2ac8cb`에서 실행 — PR 브랜치 해시, `origin/main` 조상 아님 |
| 구현 전 plan 기준 | verify 1 기준 목록 + ΔV9 `cf9324f9` |
| V mode / 유효 V | `Baseline V` + `Delta V` / `V1 + ΔV1 … ΔV9`(메타 정정 확인 — D-8 닫힘) |
| 라운드 | 2 → 3 |
| 상태 | FAIL |
| 확장 창 | verify 2회째 — 창 안. ΔV9는 verify가 연 ΔV라 이번이 그 노드의 마지막 창 안 회차다 |
| 독립 축(⑥) | 1축 2입력 — 경고등 CSS 쪽의 형제 항: `status-beacon` 시간 함수 `ease-out` → `linear`(X9) · 투명도 40% 키프레임 위치 → 50%(X10). 둘 다 `check-indicator-look` red(X9 `beacon-scale` 300·600·900 · X10 `beacon-opacity` 600·900) — 발견 0 |
| 열거 sweep(⑦) | ΔV9 범위 — MD-33″ G1~G3·B1·B2·C1 · MD-34 L1~L6·E1(네 상태 + 형제 맞바꿈 X1·X2) · AR-33″ ⑧(PAGE J1 · LIMIT X6 · Electron LA1) · MD-09(곡선 J4 · 허용 X4·X5 · 고리 X8 · 위상 X3·X3e·X3f·X3g · 기록 J5) · AC6″ 등록 B8a~B8d. 41 + 2행. **전수 잔여: V1~ΔV6.6 열거 항목 전부(verify 1 메타의 목록 그대로)** — verify 3의 ⑦ 범위 |
| 발견 분류 | 이행 2(D-10·D-11) · 현재 0 · 확장 0 · 경계 0 · 비귀속 0 |
| 리뷰 필요 여부 | 불필요 — 아래 Review Signals |
| 구현 주체·문맥 | 설계자 = 구현자(r2) = 검증자(Claude) |

### 0. 기준선 / plan validity

- r2 커밋 `6133479f`의 `plan.md` 변경은 `[구현자 기입] r2` 절 추가뿐이다(헝크 1개, 1503행부터 54줄). 규범 행은 `cf9324f9`만 바꿨다 — 기준선 성립.
- D-8 정정 확인: 메타 `유효 V` = `V1 + ΔV1 … ΔV9`, Ledger D-007은 `SUPERSEDED → D-022`. 메타 `상태` 칸은 `READY`로 남아 있다(구현 턴이 `IMPL_DONE`으로 바꾸지 않음 — 보드는 맞다, 기록).
- ΔV9 자리: MD-33″·MD-34 자리는 ΔV7 검색의 정의 파일 안 분기다(ΔV9 self-review) — 이번 diff의 해당 줄을 읽어 대조했다(`usePagedRows.ts:35-41·72-81·83-101·107` · `pagedRows.ts` 커서·`before` 완료 · `usePagedList.ts:28·36-42·44-59` · `PageEdge.tsx:20-43`).

### 1. 증거 재측정 — 고장 이력

- 하네스: `mutate.py`(단위·`node --test`) + Electron 행은 FAIL 줄을 남기는 같은 고침·원복 반복 — spec·결과 [`verify-r2/`](verify-r2/)(`sweep-unit.*` · `sweep-electron.*` · `sweep-electron2.*`). 원복 `# 원복 확인: 모든 파일 원문 그대로` · `git status` 앱 변경 0.
- 하한: ① ΔV9 등록 변이(G-a~c · B1 · B2 · C1 · L2 · L3 · L5 · E1a · E1b · LA1 · B8a~d) · ② D-2(C1) · D-3(E1b) 인용 · ③ verify 1 `못 잡음` 17 + `동치` 1 — P03→C1 · P09→B1 · R03·R04·R11→G-a·G-b·G-c · R06→B2 · R10→G-d · L02·L08→L2 · L03·L07→L3 · L04→L6b · L05→L5 · L06→L6a(여유를 지웠으니 되살리는 변이) · E01→E1a · E02→E1b · B8a~d 그대로(재앵커는 코드가 ΔV9로 바뀐 자리) · ④ 이번 diff가 닿은 파일의 verify 1 `잡음` 행은 r2 spec이 같은 자리를 다시 심었다 · ⑤ X1(`ready`에 스피너) · X2(`role` 맞바꿈) · ⑥ 메타 · ⑦ 메타.

| ID | 자리 | 종류 | 직전 결과 | 결과 | 근거 | 분류 |
|---|---|---|---|---|---|---|
| G-a~G-e · B1 · B2 · C1 | `usePagedRows.ts` 다시 열기·닫기·요청 때 열기·첫 페이지·settle 용량 · `before` 방향 · `pagedRows.ts` 커서 · 짧은 응답 | 제거·맞바꿈·다른 값 | 못 잡음(P03·P09·R03·R04·R06·R11) · 동치(R10) | 잡음 8 | `usePagedRows.test.ts` G1~G3·B2 · `pagedRows.test.ts` B1·C1(start 700 ≠ end 800) | — (D-2·D-5·D-7 닫힘) |
| L1~L5 · L6a · L6b · L7 | `usePagedList.ts` 요청 · 붙는 중 가드 · 재요청 · 교차 판정 · 표지 연결 · `rootMargin` 되살림 · 페이지 400 · `loading` 끝 상태 | 제거·다른 값 | 못 잡음(L02~L08) | 잡음 8 | `usePagedList.test.ts` L1~L6 | — (D-6 닫힘) |
| E1a~E1e · X1 · X2 | `PageEdge.tsx` `end` · 스피너 · `role` · 다시 시도 · `aria-label` · `ready`에 스피너 · `role`을 `ready`로 | 제거·맞바꿈 | 못 잡음(E01·E02) | 잡음 7 | `PageEdge.render.test.ts` 네 상태 | — (D-3 닫힘) |
| J1 · X6 · LA1 | 판정 `PAGE` 400 · `LIMIT` 2,400 · 앱 `LIST_PAGE_ROWS` 400 | 다른 값 | — | 잡음 3 | `check-list-attach.test.mjs` · Electron `list-pinned-1200 page 400 · ✗ firstPage` | — |
| J2 · J3 · J4 · X8 | 배율·투명도 행 `ok: true` · 곡선 선형화 · `RING_GAIN` 1.0 | 고정값·다른 값 | — | 잡음 4 | `check-indicator-look.test.mjs` 'AC6″: a pulse off the D-035 curve fails…' · 'beacon (D-035)…' | — |
| J5 | 기록 없을 때 배율 폴백 | 다른 값 | — | 동치 | 기록이 없으면 같은 위상의 투명도가 `NaN`이라 그 행이 실패한다(`judge.mjs:211`·`:226`) — 판정 결과 같음 | 동치 |
| B8a~B8d | `app.css` 투명도 애니메이션 제거 · 0.10·0.08 · `scale(4)` · 70%·100% 투명도 0.55 | 제거·다른 값 | 못 잡음 4 | **잡음 4** | `check-indicator-look` — B8a `beacon-opacity` 6위상 1.0 · B8b 4위상 · B8c `beacon-scale` 5위상(2.2·3.2·3.8·4.0·3.2) · B8d 900·1120·1400 0.6 | — (D-4 닫힘) |
| X9 · X10 | `app.css` `ease-out` → `linear` · 투명도 40% → 50% | 다른 값 | — | 잡음 2 | `check-indicator-look` `beacon-scale` 1.5·2.1·2.6 · `beacon-opacity` 600·900 | — (⑥) |
| **X4** | `judge.mjs` `PULSE_SCALE_TOLERANCE` 0.03 → 0.06 | 다른 값 | — | **못 잡음** | `node --test` fail 0 — 허용 경계 입력 없음 | **이행 → D-11** |
| **X5** | `PULSE_OPACITY_TOLERANCE` 0.02 → 0.05 | 다른 값 | — | **못 잡음** | 같음 | **이행 → D-11** |
| X3 · X3e | `electron-main.mjs:12` 위상 `[0, 1400]`만 | 제거 | — | `node --test` 못 잡음 · Electron 잡음 | Electron은 `beacon-ring all base 0.1 · current 0.1` FAIL — 위상이 줄어 고리 합이 작아진 것이다(위상 판정 자체가 아니다) | (X3f·X3g로 판정) |
| **X3f · X3g** | 위상 600 하나 · 1400 하나 제거 | 제거 | — | **못 잡음** | `check-indicator-look` exit 0 두 번 | **이행 → D-10** |

- 검산: 43행 = 잡음 37 · 못 잡음 5(이행 4 · X3 `node --test`는 위상 판정 밖의 oracle이라 분류 없음) · 동치 1. X3e는 잡음으로 셌지만 위상 목록을 잠그는 증거로 쓰지 않는다.

### 2. V-pair closeout

| Pair | 결과 | 근거 |
|---|---|---|
| UT-33″ (MD-33″) | PASS | G1~G3 · B1 · B2 · C1 — 등록 변이 red |
| UT-34 (MD-34) | PASS | L1~L6 · E1 — 등록 변이 + 형제 X1·X2 red |
| IT-33″ (AR-33″) · AT-17 | PASS | `check-list-attach` 2회(아래 gate) · J1·X6·LA1 red |
| UT-09 / VP-30′ (MD-09) | **PAIR_FAIL** (root) | D-10 · D-11 |
| VP-06 (R-06 ↔ AT-06, AC6″) | BLOCKED_BY:VP-30′ | 관측 값은 green(곡선 12행 ok) — 판정 도구의 두 항이 잠기지 않아 독립 판정하지 않는다 |
| 그 밖 V1~ΔV8 pair(INHERITED · REGRESSION) | 미판정 — ⑦ 잔여 | Electron gate green(아래) · vitest 필터 없음 green. 독립 판정은 ⑦ 전수 뒤 |
| VP-14 (AC14) | 사람 실기 대기 | Windows 설치본 |

- AC: ✅ AC1′·AC2′·AC3·AC4·AC5·AC7′·AC8′·AC10·AC12·AC16′·AC17″·AC18·AC19·AC21 = 14 · ⚠️ AC11(단위만) · AC13(이번 미재측정) · AC14(사람) · AC15(스트리밍·Git 기준선 동일 실패) = 4 · 판정 보류 AC6″ = 1(관측 값 green, 판정 도구 D-10·D-11) — 합 19. 자기보고 `✅15 · ⚠️4`(커밋 `Criteria-Met: 15/19` · INDEX 같음)와 AC6″ 하나가 갈린다. AC2′·AC4·AC10은 verify 1 실측 유지(r2 diff가 닿지 않은 경로)

### 3. 현재 변경의 운영 gate

브랜치 HEAD `db2ac8cb`. 네 handoff 공용으로 한 번 돌렸다 — 앞선 첫 실행은 다른 handoff 변이 실행과 시간이 겹쳐 버리고 변이 없는 트리에서 다시 돌렸다.

| Gate | 결과 | 관측 |
|---|---|---|
| 가드 6종 | PASS | append-only “no-copies ok · 2552 files” · doc-inventory “prose ok · links ok” · product-naming “2970파일 · 허용 7” · test-budgets “18 real-git suites ok” · ui-thread OK · compositor-rules “발견 4 · 허용 4” |
| `eslint ./src ./scripts`(`--fix` 없이) | PASS | 0 error · 19 warning — 경고 파일 중 이번 handoff가 바꾼 파일 0 |
| `npm run typecheck` | PASS | 3분할 오류 0 · exit 0 |
| `vitest run`(필터 없음) | PASS(기준선 분리) | 1,202파일 중 1 failed · 1,197 passed · 4 skipped / 11,439케이스 중 8 failed — 전부 `claude-input.cli.integration.test.ts`: `--dangerously-skip-permissions cannot be used with root/sudo privileges`(uid 0). 그 파일은 `17377100..HEAD`에서 바뀌지 않았다(`git log` 0) — 환경 원인. 구현 보고의 `discovery-cache` 간헐 실패는 이번 실행에서 나지 않았다 |
| `node --test scripts/*.test.mjs` | PASS | `# tests 1269 · # pass 1269 · # fail 0` |
| `electron-vite build` · `smoke-hosts` · `smoke-preload` | PASS | exit 0 · “데이터 → 에이전트 기동 · 피어 · 창 포트 요청 · 에이전트 → 데이터 종료” · “require 는 electron 뿐 · 다리 `ooBridge` 노출(키 7)” |
| 작업 트리 | 변화 없음 | 실행 뒤 `git status` — 이번 verify 문서·`verify-r2/` 외 0 |

| Electron 판정 | 결과 | 관측 |
|---|---|---|
| `check-indicator-look` | PASS | exit 0 · ok 29행 · FAIL 0 — 곡선 12행(`beacon-scale`·`beacon-opacity` 6위상) 모두 기대값 그대로 |
| `check-list-attach` ×2 | PASS | 두 번 모두 exit 0 · 18/18 ok · 36표면 `max long task 0ms` — `list-schedules-1200` 0ms·0ms |
| `check-scroll-surfaces` | PASS | 28표면(compositor 14 · expected-main 14) violation 0 · exit 0 |
| `check-scroll-surface-colors` | PASS | 상자 82 · 차이 0 · exit 0 |

- 실행 순서: 단위 gate → 빌드·스모크 → Electron 판정 4종을 차례로(겹치지 않게) 돌렸다. 앞선 첫 실행(가드·lint·vitest·Electron)은 0337·0332 변이 실행과 시간이 겹쳐 판정에 쓰지 않았다.

### 4. Repository operation checks

- INDEX 대상 커밋: ΔV9 `cf9324f9` · r2 `6133479f` 기입. `[구현자 기입] r2` 7필드 모두 있다(D-9 닫힘).
- trailer: `6133479f` → Agent·Handoff·Status·Criteria-Met(15/19)·Criteria-Pending·Verified-By·Co-Authored-By·Claude-Session · `cf9324f9` → Agent·Handoff·Status(designed)·Co-Authored-By·Claude-Session.
- 판정 도구 잔여물: `check-indicator-look`의 기준 worktree는 실행마다 정리됐다(`git worktree list` 1행).

### 5. Finding disposition

| # | finding | 분류 · 근거 | disposition | 후속 |
|---|---|---|---|---|
| D-10 | 경고등 판정의 위상 목록이 잠기지 않았다 — 위상 600 또는 1400 하나를 지워도 `check-indicator-look` exit 0(X3f·X3g) | 이행 — AC6″ “위상 0·300·600·900·1120·1400ms마다” · MD-09 자리 “`electron-main.mjs:12` 위상 목록” | BLOCKING | 구현: 판정이 기록된 위상 집합을 결정 목록과 대조(빠지면 red) + 순수부 입력 |
| D-11 | 판정 순수부에 허용 경계 입력이 없다 — 배율 허용 0.03 → 0.06 · 투명도 0.02 → 0.05로 늘려도 `node --test` green(X4·X5) | 이행 — AC6″ 검증 수단 “판정 순수부 `check-indicator-look.test.mjs`에 곡선 함수·허용 경계 입력” | BLOCKING | 구현: 곡선값 ± (허용 + ε)는 red, ± 허용은 ok인 입력을 배율·투명도 각각 |
| D-1 | `list-schedules-1200` 51ms(verify 1, 1/4회) | 이행 — AC17′ ② | 닫힘 | 재현 0 — 이번 2회 36/36 · 0ms, 구현 r2 원시 4회 + 전체 2회 0건. 다시 나오면 재개 |

### 발견 원장 — verify 2

| ID | disposition | 직전 상태 | 이번 결과 | 직전 기록 | 증거 |
|---|---|---|---|---|---|
| D-1 | BLOCKING | 열림 | 닫힘 | — | 새 실행(`check-list-attach` 2회) |
| D-2 | BLOCKING | closed 보고 | 닫힘 | — | 새 실행(C1) |
| D-3 | BLOCKING | closed 보고 | 닫힘 | — | 새 실행(E1b) |
| D-4 | PLAN_GAP | 열림 | 닫힘 | — | 새 실행(B8a~d) |
| D-5 | PLAN_GAP | 열림 | 닫힘 | — | 새 실행(G-a~e) |
| D-6 | PLAN_GAP | 열림 | 닫힘 | — | 새 실행(L1~L7 · E1a·E1e) |
| D-7 | PLAN_GAP | 열림 | 닫힘 | — | 새 실행(B1·B2) |
| D-8 | NON_BLOCKING | 열림 | 닫힘 | — | 기존 증거 재분류(메타) |
| D-9 | NON_BLOCKING | 열림 | 닫힘 | — | 기존 증거 재분류(r2 7필드) |
| D-10 | BLOCKING | — | 열림 | — | 새 실행 |
| D-11 | BLOCKING | — | 열림 | — | 새 실행 |

- F(2) = 2(D-10·D-11).

### Review Signals

| 리뷰 필요 여부 | 근거 | 검토할 질문 |
|---|---|---|
| 불필요 | verify 2회째 — 의무 트리거 없음. D-10·D-11은 ΔV9가 처음 열거한 항목이다 | — |

- 사실: ⑦ 전수 잔여(V1~ΔV6.6)는 두 회차 연속 이월됐다 — 열거 항목 수(EP-15만 76자리)와 Electron 판정 시간 때문이다. 다음 verify가 막는 발견 없이 끝나려면 잔여를 끝까지 돌아야 한다.
- 독립 축(⑥) 발견 0.

### 결론

- 상태: FAIL · verify 2회째. 라운드 2 → 3, 다음 주체 구현자.
- 다음 단계: 구현자가 D-10·D-11(판정 도구와 그 순수부 입력). verify 3은 창 밖이고, ⑦ 범위는 이번 diff + V1~ΔV6.6 전수 잔여다.
- 0331·0332 보류(D-005 “0335 먼저”)는 0335 PASS까지 그대로다.

## verify 3 — FAIL

**판정: FAIL.** verify 2의 D-10·D-11은 닫혔다 — 위상 600·1400 제거(X3f·X3g)가 Electron `beacon-phases 6 → 5`로, 허용 0.06·0.05(X4·X5)가 순수부 허용 경계 케이스로 red다. 막는 것은 r3가 새로 쓴 위상 대조 조건의 한 항이다. `judge.mjs:179`의 `got.every((t, i) => t === beaconPhases[i])` 항을 지워도 순수부 테스트가 green이다(V3-ph-every, D-12). 순수부 입력은 위상을 빼기만 하고 같은 개수의 다른 위상으로 바꾸지 않아, 길이 항만으로 모든 입력이 갈린다. 운영 gate와 Electron `check-indicator-look`은 green이다. V1~ΔV6.6 ⑦ 전수 잔여는 세 번째로 이월된다(막는 발견이 있어 넘길 수 있다).

### 메타

| 항목 | 값 |
|---|---|
| 일자 | 2026-12-01 |
| 대상 커밋/range | r3 구현 `dea56074`(scripts 3파일 · 앱 코드 변경 0). gate는 브랜치 HEAD `dea56074`에서 실행 — PR 브랜치 해시, `origin/main` 조상 아님 |
| 구현 전 plan 기준 | verify 2 기준 그대로 — 이번 라운드 규범 변경 없음 |
| V mode / 유효 V | `Baseline V` + `Delta V` / `V1 + ΔV1 … ΔV9` |
| 라운드 | 3 → 4 |
| 상태 | FAIL |
| 확장 창 | verify 3회째 — 창 밖(ΔV9는 verify가 연 ΔV라 사용자 결정 창 연장 없음) |
| 독립 축(⑥) | 1축 1입력 — 위상을 빼지 않고 같은 개수의 다른 값으로 바꾼 캡처: 드라이버 `electron-main.mjs:12` 1120 → 1000(X11, Electron). `FAIL beacon-phases all 6.0 · 6.0` exit 1 — production 판정은 잡는다. 이 축이 D-12의 순수부 입력 공백을 드러냈다([`verify-r3/axis-x11-electron.txt`](verify-r3/axis-x11-electron.txt)) |
| 열거 sweep(⑦) | 이번 diff가 닿은 항목 — `judge.mjs` 위상 행 조건의 항(길이 R3-ph-len · 집합 V3-ph-every) · 정렬(V3-ph-sort) · 대상 캡처(V3-ph-base) · 결정 값(R3-ph-const) · 행 고정(R3-ph-row) · 배선(R3-ph-wire) + 직전 실패 4행 + ④ 재실행. **전수 잔여: V1~ΔV6.6 열거 항목 전부(verify 1 메타 목록 그대로)** — EP-1~EP-9 · EP-11(′) · EP-12(′) · EP-13(′) · EP-14 · EP-15(76자리) · EP-16 · EP-17의 자리·규칙 칸 분기, VP-01~VP-41 등록 변이. 이번에도 돌지 않았다 |
| 발견 분류 | 이행 1(D-12) · 현재 0 · 확장 0 · 경계 0 · 비귀속 0 |
| 리뷰 필요 여부 | 권고 — ⑦ 전수 잔여가 세 회차 연속 이월됨(아래 Review Signals · 사용자 결정 2026-12-01로 필수에서 정정) |
| 구현 주체·문맥 | 설계자 = 구현자(r3) = 검증자(Claude) |

### 0. 기준선 / plan validity

- r3 커밋 `dea56074`의 `plan.md` 변경은 `[구현자 기입] r3` 절 추가뿐이다. 같은 커밋이 INDEX의 0337 행도 고쳤다(커밋 본문에 적힘) — 0337 r3 보드 갱신이라 0335 기준선과 무관하다.
- r3 diff: `judge.mjs`(`BEACON_PHASES` · `beacon-phases` 행) · `check-indicator-look.mjs`(옵션 전달) · 순수부 테스트 3건. MD-09 자리 “`electron-main.mjs:12` 위상 목록”은 이제 판정 쪽 결정 값과 대조된다 — 자리 목록 변경 없음.

### 1. 증거 재측정 — 고장 이력

- 하네스: 단위는 `mutate.py`(`node --test` · vitest), Electron은 `verify-r3/run-electron.py`(고침 → `check-indicator-look` → 원복, FAIL 줄 기록). spec·결과 [`verify-r3/`](verify-r3/). 원복 `# 원복 확인: 모든 파일 원문 그대로` · Electron `git status` 0.
- 하한: ① ΔV9 등록 변이(G-a~e · B1 · B2 · C1 · L1~L7 · E1a~e · B8a~d) · ② D-10(X3f·X3g) · D-11(X4·X5) 인용 · ③ verify 2 `못 잡음` 5 + `동치` 1 · ④ 판정 파일이 바뀌어 `check-indicator-look` 행 전부(B8a~d · X3e · X9 · X10)와 단위 spec 전부 · ⑤ X1·X2 · ⑥ 메타 · ⑦ 메타. LA1(`check-list-attach`)은 oracle·자리 모두 이번 diff 밖이라 재실행하지 않았다.

| ID | 자리 | 종류 | 직전 결과 | 결과 | 근거 | 분류 |
|---|---|---|---|---|---|---|
| X3f · X3g | `electron-main.mjs:12` 위상 600 · 1400 제거 | 제거 | 못 잡음 | **잡음 2** | Electron `FAIL beacon-phases all base 6.0 · current 5.0` | — (D-10 닫힘) |
| X4 · X5 | `judge.mjs` 허용 0.03 → 0.06 · 0.02 → 0.05 | 다른 값 | 못 잡음 | **잡음 2** | 'AC6″: scale ±0.03 and opacity ±0.02 are the pass boundary on both sides' | — (D-11 닫힘) |
| X3 | 위상 `[0, 1400]` — `node --test` oracle | 제거 | 못 잡음 | 못 잡음 | 드라이버는 Electron 전용 — 판정은 X3e·X3f·X3g Electron 행 | 분류 없음(verify 2와 같음) |
| R3-ph-const · R3-ph-row · R3-ph-len · R3-ph-wire | 결정 값에서 600 제거 · 행 `ok: true` · 길이 항 제거 · 드라이버 옵션 `undefined` | 제거·고정값 | — | 잡음 4 | 'AC6″: the pulse is judged at every decided phase…' · '…judges the capture against BEACON_PHASES' | — |
| **V3-ph-every** | `judge.mjs:179` `got.every((t, i) => t === beaconPhases[i])` 항 제거(길이 항만 남김) | 제거 | — | **못 잡음** | `node --test` fail 0 — 순수부 입력은 위상을 빼기만 해 길이 항이 모두 가른다. 같은 개수의 다른 위상(⑥ X11 형태)이 이 변이 아래에선 통과한다 | **이행 → D-12** |
| V3-ph-sort | `.sort((a, b) => a - b)` 제거 | 제거 | — | 못 잡음 | 위상 키는 정수 문자열이라 `Object.keys`가 오름차순으로 낸다(ECMAScript 정수 인덱스 순서) — 정렬 결과 같음 | 동치 |
| V3-ph-base | 대상 `current.beacon` → `base.beacon` | 맞바꿈 | — | 못 잡음 | 드라이버가 두 트리를 같은 `PHASES` 반복으로 찍는다(`electron-main.mjs:47-56`) — 두 키 집합이 늘 같다 | 동치 |
| J5 | 기록 없을 때 배율 폴백 | 다른 값 | 동치 | 동치(green) | verify 2 근거 그대로 | 동치 |
| B8a~B8d · X3e · X9 · X10 | `app.css` 경고등 변이 4 · 위상 `[0, 1400]` · `linear` · 40% → 50% | — | 잡음 | 잡음 7 | Electron FAIL 줄 — B8a `beacon-opacity` 6위상 1.0 · X3e `beacon-phases 6 → 2` 등 | — |
| 나머지 단위 29행 | G-a~e · B1 · B2 · C1 · L1~L7 · E1a~e · X1 · X2 · J1~J4 · X6 · X8 | — | 잡음 | 잡음 | `red → green` 0 | — |
| X11 | 드라이버 위상 1120 → 1000(⑥) | 다른 값 | — | 잡음 | Electron `FAIL beacon-phases all 6.0 · 6.0` | — (⑥) |

- 검산: 50행 = 단위 40(잡음 35 · 못 잡음 5 = 이행 1 · 동치 3 · 분류 없음 1) + Electron 10(잡음 10, X11 포함).
- 구현자 sweep 47행과의 차이: V3-ph-every · V3-ph-sort · V3-ph-base는 구현자 spec에 없다 — r3가 만든 조건의 항 중 길이 항만 심었다.

### 2. V-pair closeout

| Pair | 결과 | 근거 |
|---|---|---|
| UT-33″ (MD-33″) | PASS | G1~G3 · B1 · B2 · C1 red(재실행) |
| UT-34 (MD-34) | PASS | L1~L7 · E1a~e · X1·X2 red |
| IT-33″ (AR-33″) · AT-17 | PASS | verify 2 좌표 — r3 diff 밖(oracle `check-list-attach` 불변) |
| UT-09 / VP-30′ (MD-09) | **PAIR_FAIL** (root) | D-12 — 위상 대조의 집합 항이 순수부에서 잠기지 않음 |
| VP-06 (R-06 ↔ AT-06, AC6″) | PASS | `check-indicator-look` exit 0 · ok 30행(곡선 12 + `beacon-phases all 6 · 6`) · B8a~d · X9 · X10 · X3e~g · X11 Electron red — production 판정은 위상 대체까지 잡는다 |
| 그 밖 V1~ΔV8 pair(INHERITED · REGRESSION) | 미판정 — ⑦ 잔여 | vitest 필터 없음 · `node --test` green. 독립 판정은 ⑦ 전수 뒤 |
| VP-14 (AC14) | 사람 실기 대기 | Windows 설치본 |

- AC: ✅ AC1′·AC2′·AC3·AC4·AC5·AC6″·AC7′·AC8′·AC10·AC12·AC16′·AC17″·AC18·AC19·AC21 = 15 · ⚠️ AC11 · AC13 · AC14 · AC15 = 4 — 합 19. 커밋 `dea56074` `Criteria-Met: 15/19` · INDEX와 같다. D-12는 판정 도구 순수부의 항 잠금이라 AC6″ 관측 판정을 바꾸지 않는다.

### 3. 현재 변경의 운영 gate

브랜치 HEAD `dea56074` — 0337 verify 3과 공용 1회(변이 실행과 겹치지 않게). 관측은 [0337 verify 3 §3](../0337-mcp-failure-nonblocking/verify.md)과 같다.

| Gate | 결과 | 관측 |
|---|---|---|
| 가드 6종 | PASS | append-only 2553 files · doc-inventory ok · product-naming 2971파일·허용 7 · test-budgets 18 suites · ui-thread OK · compositor-rules 발견 4·허용 4 |
| `eslint ./src ./scripts`(`--fix` 없이) | PASS | 0 error · 19 warning — r3가 바꾼 scripts 3파일 경고 0 |
| `npm run typecheck` | PASS | exit 0 |
| `vitest run`(필터 없음) | PASS(기준선 분리) | 1,203파일 중 1 failed / 11,443케이스 중 8 failed — 전부 `claude-input.cli.integration.test.ts`(uid 0 root CLI) |
| `node --test scripts/*.test.mjs` | PASS | `# tests 1272 · # pass 1272 · # fail 0` — r3 순수부 3건 포함 |
| `electron-vite build` · `smoke-hosts` · `smoke-preload` | PASS | exit 0 |
| Electron `check-indicator-look` | PASS | exit 0 · ok 30행 · FAIL 0([`verify-r3/gate-indicator-look.txt`](verify-r3/gate-indicator-look.txt)) |
| 작업 트리 | 변화 없음 | `git status` — `verify-r3/` 외 0 · 기준 worktree 정리됨 |

- Electron 판정 나머지 3종(`check-list-attach` · `check-scroll-surfaces` · `check-scroll-surface-colors`)은 r3 diff가 닿지 않아 다시 돌리지 않았다 — verify 2 관측 유지.

### 4. Repository operation checks

- INDEX 대상 커밋: verify 2 `97d7122e` 확인 · r3 `dea56074` 기입(`git cat-file -t` commit · `origin/main` 조상 아님).
- `[구현자 기입] r3` 7필드 모두 있다. 강제 지점 표 UT-09 3/3은 MD-09 자리 전부를 담는다.
- trailer: `dea56074` → Agent·Handoff·Status(implemented)·Criteria-Met(15/19)·Criteria-Pending·Verified-By(pending)·Co-Authored-By·Claude-Session.

### 5. Finding disposition

| # | finding | 분류 · 근거 | disposition | 후속 |
|---|---|---|---|---|
| D-10 | 위상 목록 미잠금 | 이행 | 닫힘 | X3f · X3g Electron red |
| D-11 | 허용 경계 입력 없음 | 이행 | 닫힘 | X4 · X5 red |
| D-12 | `beacon-phases` 행의 집합 항(`every`)이 순수부에서 잠기지 않음 — 지워도 `node --test` green(V3-ph-every) | 이행 — AC6″ “위상 0·300·600·900·1120·1400ms마다” · D-10 후속 “기록된 위상 집합을 결정 목록과 대조” | BLOCKING | 구현: 같은 개수의 다른 위상(예: 1120 → 1000) 입력 → `beacon-phases` ok false |

### 발견 원장 — verify 3

| ID | disposition | 직전 상태 | 이번 결과 | 직전 기록 | 증거 |
|---|---|---|---|---|---|
| D-10 | BLOCKING | closed 보고 | 닫힘 | — | 새 실행(X3f · X3g) |
| D-11 | BLOCKING | closed 보고 | 닫힘 | — | 새 실행(X4 · X5) |
| D-12 | BLOCKING | — | 열림 | — | 새 실행(V3-ph-every · X11) |

- F(3) = 1(D-12). D-12의 자리는 r3가 새로 쓴 줄이라 `직전 기록`은 `—`다.

### Review Signals

| 리뷰 필요 여부 | 근거 | 검토할 질문 |
|---|---|---|
| 권고 | ⑦ 전수 잔여(V1~ΔV6.6)가 verify 1·2·3 모두 이월됐다 — 막는 발견이 있으면 넘길 수 있다는 규칙 때문이다 | 작은 막는 발견이 회차마다 나오는 동안 잔여가 굶지 않게 할 장치가 필요한가 |

- **사용자 결정(2026-12-01)**: 이 회차의 리뷰 필요 여부를 횟수 트리거(3회째 비PASS → 필수)가 아니라 내용으로 판정한다. D-12는 기존 규칙(새 조건의 항마다 제거 변이)의 이행 누락이라 지침 변경 근거가 약하고, r2·r3 누락이 같은 규칙 위반인지도 경계선이다 — 내용상 신호는 ⑦ 잔여 이월 하나다. `docs/handoff/AGENTS.md §handoff-review 트리거` 원문은 바뀌지 않았다(이 회차 한정).
- 사실: 독립 축(⑥) 1입력이 D-12를 드러냈다(production 판정은 잡고 순수부만 못 잡음). 같은 종류 — 새 판정 조건의 항 잠금 공백 — 가 r2(D-10·D-11)와 r3(D-12)에서 이어졌다.
- 사실: ⑦ 전수 잔여는 verify 1·2·3 모두 이월됐다. 열거 항목 수(EP-15만 76자리)와 Electron 판정 시간(1회 수 분) 때문이다.

### 결론

- 상태: FAIL · verify 3회째. 라운드 3 → 4, 다음 주체 구현자(Claude). 리뷰는 권고 — 열지는 사용자가 정한다.
- 다음 단계: 구현자가 D-12 입력을 더한다(코드 변경 예상 0). verify 4의 ⑦ 범위는 이번 diff + V1~ΔV6.6 전수 잔여다.
- 0331·0332 보류(D-005 “0335 먼저”)는 0335 PASS까지 그대로다.

## verify 4 — FAIL

**판정: FAIL.** r4가 닫으려던 D-12는 닫혔다 — V3-ph-every(`judge.mjs:179` 집합 항 제거)가 이제 red다. 막는 것은 이번에 처음 돈 V1~ΔV6.6 ⑦ 전수 잔여에서 나온 이행 결함 7건(D-13~D-19)이다. 고장 내기 235개를 새로 돌려 50개가 통과(못 잡음)했다: 이행 24 · 확장 21 · 동치 5. 이행 24행과 ⑥ 입력 1이 7건으로 묶였다. 가장 큰 덩어리는 판정 도구의 규칙 칸·판정식 수치 경계 입력 공백이다 — 정적 게이트 R1·R2·R6 분기(D-13), 표면 판정 K3·K5·등록 일치(D-15), `look`·배경 동일성 수치(D-16). 독립 축(⑥)은 R7 “같은 접두사의 `bg-*`” 대조가 검사기에 없다는 것을 찾았다(D-14). 운영 gate와 Electron 판정 4종(기준선)은 green이다. ⑦ 잔여는 Electron 전용·감사 항목 일부가 남아 이월된다(아래 메타).

### 메타

| 항목 | 값 |
|---|---|
| 일자 | 2026-12-01 |
| 대상 커밋/range | r4 구현 `1c116357`(테스트 1파일 · 앱·판정 코드 변경 0). gate·변이는 브랜치 HEAD `1c116357`에서 실행 — PR 브랜치 해시, `origin/main` 조상 아님 |
| 구현 전 plan 기준 | verify 3 기준 그대로 — r4 `plan.md` 변경은 `[구현자 기입] r4` 절 추가뿐 |
| V mode / 유효 V | `Baseline V` + `Delta V` / `V1 + ΔV1 … ΔV9` |
| 라운드 | 4 → 5 |
| 상태 | FAIL |
| 확장 창 | verify 4회째 — 창 밖(사용자 요구 변경 ΔV 없음) |
| 독립 축(⑥) | 1축 — 정적 게이트 R7의 변형 접두사 입력. `checkSource('a.tsx', '"[&_pre]:overflow-auto bg-panel"')` → 발견 없음(규칙 칸은 같은 접두사의 `bg-*`를 요구 — red여야 한다). `hover:bg-bg`도 통과. 발견 1(D-14) |
| 열거 sweep(⑦) | 이번 diff(테스트 1파일) + **V1~ΔV6.6 전수 잔여 첫 실행**: 정적 게이트 R1~R10 분기 · 표면 판정 K1~K5·등록부·커버리지 · AC16′·R-06′ 판정 수치 · EP-1~EP-6·EP-9·EP-15(현재 트리 76자리 + ALLOWED 2)·EP-16·EP-17·ΔV2·ΔV4 자리 · 등록 변이 VP-01·03·04·06·08′·12·13·30·34·36·38 — 235행([`verify-r4/`](verify-r4/) `sweep-{scripts,renderer,vp,electron}`). **남은 잔여(다음 verify ⑦ 범위)**: EP-13 기대값 변경 감사(r1~r4 테스트 diff 전수) · EP-14 LoAF 기록 자리(`probe.tsx` 2곳 — Electron perf, AC13 ⚠️) · EP-4 ⑭ `transform-box` · EP-5 ⑦ 컴포저 `onScroll` · ΔV4 정밀 기준점의 당김 시작·배치 측정 직전 자리 · ΔV2 D-018 화면 항목(탭·FTS 검색·날짜·빈 상태·초점 복귀) · ΔV6 이력 검사 술어(`prevented`·`inertia`·`followup`·`expired`·`reverse`) · ΔV6.6 D-030 · VP-30′ 표면 하한 · VP-39 |
| 발견 분류 | 이행 7건(변이 24행 + ⑥ 입력 1 — D-13~D-19) · 현재 0 · 확장 21행 · 경계 0 · 비귀속 0 |
| 리뷰 필요 여부 | 불필요 — 아래 Review Signals |
| 구현 주체·문맥 | 설계자 = 구현자(r4) = 검증자(Claude) |

### 0. 기준선 / plan validity

- r4 커밋 `1c116357`은 `check-indicator-look.test.mjs`(위상마다 50ms 옮긴 입력 6) · `impl-r4/` · `plan.md`(`[구현자 기입] r4`) · INDEX만 바꿨다. 규범 행 변경 없음.
- plan validity: 이번에 처음 실행한 잔여 항목에서 규칙 칸·oracle 칸 사이 기대 모순은 찾지 못했다. 발견은 모두 입력·관측이 규칙 칸보다 좁은 것(이행)이거나 열거 밖(확장)이다. PLAN_GAP 0.
- EP-16 분기 입력 칸(50·51·상한·상한+1)은 ΔV7이 VP-33·35·37을 AC17′(300·1,200·상한+1)로 옮긴 뒤에도 표에 남아 있다. 그 칸이 여전히 열거인지는 해석이 필요해 경계 변이 9행을 확장으로 둔다(규칙: 해석이 필요하면 확장).

### 1. 증거 재측정 — 고장 이력

- 하네스 `mutate.py`(단위·Electron 공용 — oracle exit code). 원복 4회 모두 `# 원복 확인: 모든 파일 원문 그대로` · 끝 `git status` = `verify-r4/` 외 0. Electron 변이 전 기준선 4종 exit 0([`verify-r4/electron-baseline.txt`](verify-r4/electron-baseline.txt) — `check-scroll-surfaces` 3m21s 포함).
- 하한: ② D-12 인용(V3-ph-every) · ③ verify 3 `동치` 3 + 분류 없음 1(X3) · ④ oracle 파일 `check-indicator-look.test.mjs`가 바뀌어 verify 3 단위 spec 40행 전부 · ⑤ 아래 형제 맞바꿈(K2 허용 집합 원소별 · R1 이벤트별) · ⑥ 메타 · ⑦ 메타. ① r4 diff는 테스트뿐이라 새 등록 변이 없음.

| 묶음 | 행 | 잡음 | 못 잡음 | 결과 파일 |
|---|---:|---:|---:|---|
| ②③④ verify 3 단위 spec 재실행 | 40 | 36 | 4 = 동치 3(J5 · V3-ph-sort · V3-ph-base) · X3(Electron 전용) | `sweep-r3-rerun` |
| ⑦ 판정 도구(정적 게이트 · K표 · 배경 동일성 · `look`) | 74 | 47 | 27 | `sweep-scripts` |
| ⑦ renderer 자리(EP-1~6 · 9 · 15 · 16 · 17 · ΔV2 · ΔV4) | 146 | 128 | 18 | `sweep-renderer` |
| ⑦ 등록 변이(VP-13 · 30 · 34 · 36 · EP-14) | 12 | 7 | 5 | `sweep-vp` |
| ⑦ Electron oracle(단위 green 재판정 + VP-04 · VP-06 · VP-08′) | 7 | 6 | 1 | `sweep-electron` |

- 검산: ⑦ 고유 변이 235 = 74 + 146 + 12 + Electron 새 행 3(VP-04 ×2 · VP-06). Electron 나머지 4행은 단위 green 행의 재판정이다(K2-backdrop · EP9-ovf · EP16-1c red → 잡음 · EP9-minh green → 동치). **못 잡음 50 = 27 + 18 + 5 = 이행 24 · 확장 21 · 동치 5.**
- V3-ph-every **잡음**(④ 재실행 · r4 sweep와 같음) — D-12 닫힘.

못 잡음 50행(잡음 행은 결과 파일):

| ID | 자리 | 바꾼 내용 | 분류 | 근거 |
|---|---|---|---|---|
| R2-tok1·4·5·6·7 | `check-compositor-rules.mjs` `LAYER_TOKENS` | `willChange`·`transform-gpu`·`backface-`·`preserve-3d`·`perspective` 각각 제거 | 이행 → D-13 | EP-11 R2 red “`will-change` · `willChange` · … · `perspective`” — 토큰마다 분기, 단위 입력은 일부만 |
| R1-ev1·ev2 | `WHEEL_EVENTS` | `mousewheel` · `touchstart` 제거 | 이행 → D-13 | R1 통과 “`type`이 `wheel`·`mousewheel`·`touchstart`·`touchmove` 리터럴” |
| R1-jsxTouch | JSX 이름 정규식 | `on(Wheel\|TouchStart\|TouchMove)` → `on(Wheel)` | 이행 → D-13 | R1 red “JSX `onWheel*`·`onTouchStart*`·`onTouchMove*`” |
| R1-name | `isPassiveObject` | `passive` 키 검사 제거(`{ capture: true }` 통과) | 이행 → D-13 | R1 통과 “`passive: true` 리터럴을 가진 객체” |
| R6-unknown | `collect` | R6 발견 push 제거 | 이행 → D-13 | R6 “범위 안 다른 확장자 red” — 입력 없음 |
| K3-unattr | `judge.mjs:27` | 미귀속 필터에서 `!f.hover` 제거 | 이행 → D-15 | ΔV6 K3 자동 귀속 “hover 대상 변화” · VP-12 oracle “자동 귀속 행 마운트·hover” |
| K5 | `judge.mjs:82` | `idlePaint > 0` → `> 1` | 이행 → D-15 | K5 `compositor` 조건 “0”(D-11과 같은 경계 형태) |
| REG-match | `judge.mjs:24` | 등록 `match` 부분 일치 항 → `true` | 이행 → D-15 | ΔV6 등록부 “`match`는 … 부분 일치” · VP-12 “등록 불일치” |
| COL-share · COL-levels | `check-scroll-surface-colors.mjs` | 0.001 → 0.002 · 8 → 9 | 이행 → D-16 | AC16′ “0.1% 이하 · 8단계를 넘지 않으면” |
| LK-band · LK-band8 · LK-spark · LK-blur · LK-reduced | `indicator-look/judge.mjs` | 40 → 32 · ±8% → ±9% · 97.5% → 96% · 3×3 → 1×3 · 99% → 90% | 이행 → D-16 | R-06′(ΔV6.3) “차이 > 40 · 띠 중심 ±8% · 3×3 블러 뒤 … ≥ 97.5% · 99%” |
| LK-radius | 같은 파일 | `≤ 12 + 1` → `≤ 12 + 2` | 이행 → D-16 | AC6′ “펄스 최대 반지름(12px) + 1 이하” |
| EP2-1keep | `TranscriptViewport.tsx:1030` | 당김 열기 `setPulling('before')` 제거 | 이행 → D-17 | EP-2 ① “당김 상태 갱신은 유지” · oracle “당김 열림 + `defaultPrevented === false`” — 테스트는 `defaultPrevented`·요청만 본다 |
| DV4-search | `TranscriptViewport.tsx:530` | 검색 진입 정밀 기준점 → `'light'` | 이행 → D-18 | ΔV4 §10 “나머지(검색 진입 · …) 정밀 유지” |
| EP17-3 | `app/router.tsx:49` | `/sessions` `Route` 제거 | 이행 → D-19 | EP-17 ③ oracle “라우터 테스트”(직접 진입 · 버튼 이동 · 뒤로) — 없음 |
| R8-visible | R8 정규식 | `visible` 외 `hidden`도 제외 | 확장 | R8은 §10 밖(r1 `[구현자 기입]` 선조치) |
| R4-false | R4 조건 | 리터럴 `true`일 때만 검사(변수 값 통과) | 확장 | R4 판정 노드 “`directDomUpdates: true`” — 비리터럴 열거 없음 |
| R7-translucent | 불투명 토큰 정규식 | `fill-1`·`fill-2` 추가 | 확장 | VP-36 등록 입력(`bg-fill-uncontained-hover`)은 잡음(VP36 red) — 다른 반투명 토큰은 같은 분기의 다른 값 |
| R7-prefix | 불투명 토큰 앞 경계 | lookbehind 제거 | 확장 | 앞 경계 형태는 열거 밖 |
| MOUNT | `judge.mjs:36` | `wheel` 없는 기록 필터 제거 | 확장 | 마운트 실패는 커버리지 칸(VP34-*)이 판정 |
| EP1-1b | `TranscriptViewport.tsx:1088` | 이력 off에도 `onWheel` | 확장 | EP-1 ① 규칙은 등록 옵션(이력 on·off 모두 `passive: true` — EP1-1 red) |
| EP16-1a·1b·2·3·4·5·6·6c·7 | EP-16 자리 9 | `≤`↔`<` · 상한 2,000 → 1,999 | 확장 | 0. 기준선 — 분기 입력 칸 50·51·상한이 ΔV7 뒤에도 열거인지 해석 필요 |
| VP34-mount · VP34-idle | `coverageErrors` | 마운트 실패 줄 제거 · `nav`를 idle 전용에 추가 | 확장 | 마운트 실패는 다음 줄(`no scroller`)이 같이 잡음 · idle 집합은 열거 밖 |
| VP13-empty · VP13-top | `evidence/budget/attribute.mjs` | 빈 입력 비율 0 · 10ms 문턱 제거 | 확장 | EP-14·VP-13 열거는 “한 항목 삭제 → 귀속률 red”(VP13-cond·start red) |
| EP14-perf | `transcript-body/perf.mjs:92` | LoAF `invoker` 형식 검사 제거 | 확장 | EP-14 규칙은 기록(`probe.tsx`)이지 이 검사가 아님 — 기록 자리는 잔여 |
| R7-variant | `OVERFLOW` 정규식 | 접두사 묶음 제거 | 동치 | 앞 경계 `(?<![\w-])`가 `:`를 허용해 `[&_pre]:overflow-auto`가 같은 줄로 걸린다(확인: 변이 아래 단위·gate green, CodeBlock 줄 여전히 판정) |
| EP2-1 · EP2-2s · EP2-2c | `TranscriptViewport.tsx` 휠 처리 | `preventDefault()` 재삽입(당김 · `started` · `consumedPull`) | 동치 | 리스너가 `{ passive: true }`(EP1-1 red로 잠금)라 `preventDefault`는 무시된다 — 확인: 세 입력 모두 `defaultPrevented === false` 단언 green |
| EP9-minh | `Rail.tsx:16` | `min-h-0` 제거 | 동치 | Rail은 가로 flex 항목(`w-[210px] flex-none`)이라 세로 최소 높이가 쓰이지 않는다 — 확인: Electron `check-settings-rail` overflows·wheelReachesEnd·tabShowsLast ok |
| DV4-608 | `TranscriptViewport.tsx:608` | 중단된 배치 정착 뒤 정밀 → `'light'` | 확장 | ΔV4 열거 자리(검색 진입 · 당김 시작 · 배치 측정 직전)가 아님 |

- 분류 합: 이행 24(D-13 10 · D-15 3 · D-16 8 · D-17 1 · D-18 1 · D-19 1) · 확장 21(정적 게이트 5 · EP1-1b · DV4-608 · EP-16 9 · VP-34 2 · VP-13 2 · EP14-perf) · 동치 5 = 50. D-14는 ⑥ 입력(변이 행 아님).

### 2. V-pair closeout

| Pair | 결과 | 근거 |
|---|---|---|
| UT-09 / VP-30′ (MD-09) | **PAIR_FAIL** (root) | D-12 닫힘(V3-ph-every red). 그러나 D-15(K3 hover · K5 · 등록 `match`) · D-16(`look`·배경 동일성 수치) |
| VP-12 / VP-24 / VP-36 (AR-04 · MD-03 · MD-11) | **PAIR_FAIL** (root) | D-13 · D-14 |
| VP-01′ (R-01) | **PAIR_FAIL** (root) | D-17 — EP-2 ① 당김 열림 미관측 |
| VP-07′ · VP-25′ (R-07′ · MD-04) | **PAIR_FAIL** (root) | D-18 |
| VP-38~VP-41 (R-19·R-20 · AR-06) | **PAIR_FAIL** (root) | D-19 |
| VP-06 (AC6″) | BLOCKED_BY: VP-30′ | Electron `check-indicator-look` exit 0 · VP-06 등록 변이(띠 방향 뒤집기) red. 판정 수치 경계 입력은 D-16 |
| VP-32 (AC16′) | BLOCKED_BY: VP-30′ | EP-15 76자리 배경 제거 전부 R7 red. 판정 수치는 D-16 |
| VP-03 · VP-04 · VP-31 · VP-02′ · VP-10 · VP-11 · VP-26~28 · VP-29 · VP-13 · VP-34 · UT-33″ · UT-34 · IT-33″ · AT-17 | PASS | ⑦ 자리별 red(결과 파일) · VP-04 Electron `check-composer-align` red(ime 7.69px · 1,048px) · VP-13 cond·start red · VP-34 record·scroller·scrolled red · ΔV7~9 pair는 ④ 재실행 red |
| VP-14 (AC14) | 사람 실기 대기 | Windows 설치본 |
| VP-15 · VP-15′ (REGRESSION) | 미판정 — ⑦ 잔여(EP-13 감사) | 필터 없는 vitest · `node --test` green |

- AC: ✅ 15 · ⚠️ 4(AC11 · AC13 · AC14 · AC15) — 합 19, 커밋 `1c116357` `Criteria-Met: 15/19`와 같다. D-13~D-19는 판정 도구·테스트 잠금 공백이라 AC 관측 판정을 바꾸지 않는다.

### 3. 현재 변경의 운영 gate

| Gate | 결과 | 관측 |
|---|---|---|
| 가드 6종 | PASS | append-only skip(첫 릴리스) · doc-inventory ok(링크·산문·생성물) · product-naming 2971파일·허용 7 · test-budgets 18 suites · ui-thread OK · compositor-rules 발견 4·허용 4 |
| `eslint ./src ./scripts`(`--fix` 없이) | PASS | 0 error · 19 warning |
| `npm run typecheck` | PASS | exit 0 |
| `vitest run`(필터 없음 · `npm rebuild better-sqlite3` Node ABI) | PASS(기준선 분리) | 1,203파일 중 1 failed / 11,443케이스 중 8 failed — 전부 `claude-input.cli.integration.test.ts`(uid 0 root CLI, 손대지 않은 파일, verify 3와 같은 집합) |
| `node --test scripts/*.test.mjs` | PASS | `# tests 1272 · # pass 1272 · # fail 0` |
| `electron-vite build` · `smoke-hosts` · `smoke-preload` | PASS | exit 0 · OK · OK(키 7) |
| Electron 판정(기준선) | PASS | `check-scroll-surfaces` · `check-list-attach`(pinned 300·1200) · `check-composer-align` · `check-indicator-look` exit 0 · `check-settings-rail` ok 3 |
| 작업 트리 | 변화 없음 | `git status` — `verify-r4/` 외 0 |

### 4. Repository operation checks

- INDEX 대상 커밋: verify 3 `f048cf44`·`a92b6e52` 확인 · r4 `1c116357` 기입(`git cat-file -t` commit · `origin/main` 조상 아님).
- `[구현자 기입] r4` 7필드 모두 있다. 강제 지점 표 UT-09 3/3 · VP-06 13/13은 MD-09·AC6″ 자리 전부를 담는다.
- trailer: `1c116357` → Agent·Handoff·Status(implemented)·Criteria-Met(15/19)·Criteria-Pending·Verified-By(pending)·Co-Authored-By·Claude-Session 파싱 확인.

### 5. Finding disposition

| # | finding | 분류 · 근거 | disposition | 후속 |
|---|---|---|---|---|
| D-12 | `beacon-phases` 집합 항 미잠금 | 이행 | 닫힘 | V3-ph-every red |
| D-13 | 정적 게이트 규칙 칸 분기 입력 공백 — R1(`mousewheel`·`touchstart` · JSX `onTouchStart`·`onTouchMove` · `passive` 키) · R2 토큰 5 · R6 | 이행 — EP-11 규칙 표 · 단위 oracle “규칙마다 통과 1 · red ≥1” | BLOCKING | 분기마다 red 입력 |
| D-14 | R7 같은 접두사 대조 미구현 — `[&_pre]:overflow-auto bg-panel` · `overflow-auto hover:bg-bg` 통과(⑥) | 이행 — EP-11′ R7 “변형 접두사 포함 — `[&_pre]:overflow-auto`면 같은 접두사의 `bg-*`” | BLOCKING | 검사기에 접두사 대조 + 두 입력 red. 현재 트리에는 이 형태 없음(CodeBlock은 `[&_pre]:scroll-surface`) |
| D-15 | 표면 판정 K표 입력 공백 — K3 hover 귀속 · K5 경계(정확히 1) · 등록 `match` 불일치 | 이행 — ΔV6 K표 · VP-12 oracle 칸 | BLOCKING | 세 입력 |
| D-16 | 판정 수치 경계 입력 공백 — `look` 40 · ±8% · 97.5% · 3×3 · 99% · 반지름 +1 · 배경 동일성 0.1% · 8단계 | 이행 — R-06′(ΔV6.3) · AC6′ · AC16′ 수치 | BLOCKING | 수치마다 경계 안·밖 입력(D-11 형태) |
| D-17 | EP-2 ① 당김 열림 미관측 — `setPulling('before')` 제거 green | 이행 — EP-2 ① oracle “당김 열림” | BLOCKING | 당김 표시(`HistoryEdge pulling`) 단언 |
| D-18 | 검색 진입 정밀 기준점 미잠금 | 이행 — ΔV4 §10 “검색 진입 … 정밀 유지” | BLOCKING | 검색 진입 뒤 hit test ≥1 단언 |
| D-19 | `/sessions` 라우트 테스트 없음 | 이행 — EP-17 ③ oracle “라우터 테스트” | BLOCKING | 직접 진입 · 버튼 이동 · 뒤로 |
| — | 확장 21행(위 표) | 확장 · 창 밖 | NEXT_HANDOFF(확장) | INDEX 후보 표 1행 |

### 발견 원장 — verify 4

| ID | disposition | 직전 상태 | 이번 결과 | 직전 기록 | 증거 |
|---|---|---|---|---|---|
| D-12 | BLOCKING | closed 보고 | 닫힘 | — | 새 실행(V3-ph-every) |
| D-13 | BLOCKING | — | 열림 | 명시 이월 | 새 실행 |
| D-14 | BLOCKING | — | 열림 | 명시 이월 | 새 실행(⑥ 입력) |
| D-15 | BLOCKING | — | 열림 | 명시 이월 | 새 실행 |
| D-16 | BLOCKING | — | 열림 | 명시 이월 | 새 실행 |
| D-17 | BLOCKING | — | 열림 | 명시 이월 | 새 실행 |
| D-18 | BLOCKING | — | 열림 | 명시 이월 | 새 실행 |
| D-19 | BLOCKING | — | 열림 | 명시 이월 | 새 실행 |

- F(4) = 7(D-13~D-19). 모두 verify 1~3이 ⑦ 전수 잔여로 명시 이월한 범위에서 나왔다.

### Review Signals

| 리뷰 필요 여부 | 근거 | 검토할 질문 |
|---|---|---|
| 불필요 | 의무 트리거 아님(4회째). 발견은 전부 `명시 이월` 범위 — 규칙상 권고 근거가 아니다 | — |

- 사실: verify 3 권고 질문(“잔여가 굶지 않게 할 장치가 필요한가”)에 대한 자료 — 세 번 이월된 잔여의 첫 실행에서 이행 결함 7건(변이 24행 + ⑥ 1)이 나왔다. 이 handoff의 r1~r1.4 구현 턴은 V1~ΔV6.6 열거 항목의 ⑦을 전수로 돌렸다고 보고하지 않았다.
- 사실: 같은 종류(새 판정 조건·수치의 항마다 입력)가 r2(D-10·D-11)·r3(D-12)에 이어 D-13·D-15·D-16에서 다시 나왔다.
- 사실: 독립 축(⑥) 1축에서 발견 1(이행, D-14).

### 결론

- 상태: FAIL · verify 4회째. 라운드 4 → 5, 다음 주체 구현자(Claude). 리뷰 불필요.
- 다음 단계: 구현자가 D-13~D-19를 닫는다 — D-14만 검사기 코드 변경, 나머지는 테스트 입력. verify 5의 ⑦ 범위는 이번 diff + 메타의 남은 잔여다.
- 0331·0332 보류(D-005 “0335 먼저”)는 0335 PASS까지 그대로다.

---

## verify 5 — RETURN_TO_PLAN

**판정: RETURN_TO_PLAN.** r5가 닫으려던 D-13~D-19는 닫혔다 — 인용 변이 24행이 모두 red로 바뀌었다(② · `rerun-sweep-scripts`·`rerun-sweep-renderer`). 막는 것은 PLAN_GAP 2(D-28 EP-13 표 밖 기대값 변경 4파일 · D-29 VP-30′ 등록 변이의 대상 소멸)와 이행 결함 8(D-20~D-27)이다. 이행 결함 중 둘이 무겁다. 하나는 r5가 R7에 새로 만든 fail-open(D-21)이다. 다른 하나는 verify 4가 `잡음`으로 셌던 EP-2·EP-4 자리 10행이 사실은 아무 테스트도 잡지 못한다는 것이다(D-26 — verify 4 실행에서 같은 `5 failed`가 변이와 무관하게 났다). 사용자 결정으로 Electron 잔여 7행은 중단했다(메타).

### 메타

| 항목 | 값 |
|---|---|
| 일자 | 2026-12-01 |
| 대상 커밋/range | r5 구현 `3ecd2c91`(판정 1파일 `check-compositor-rules.mjs` · 테스트 7파일 · 앱 코드 0). gate·변이는 브랜치 HEAD `3ecd2c91`에서 실행 — PR 브랜치 해시, `origin/main` 조상 아님 |
| 구현 전 plan 기준 | verify 4 기준 그대로 — r5 `plan.md` 변경은 `[구현자 기입] r5` 절 추가뿐 |
| V mode / 유효 V | `Baseline V` + `Delta V` / `V1 + ΔV1 … ΔV9` |
| 라운드 | 5 → 6 |
| 상태 | RETURN_TO_PLAN |
| 확장 창 | verify 5회째 — 창 밖(사용자 요구 변경 ΔV 없음) |
| 독립 축(⑥) | 1축 — R7 동적 식 입력. `` `overflow-auto ${a ? "bg-bg" : "bg-fill-1"}` `` → 발견 0(배경이 삼항 한쪽에만 있다). 트리에 같은 형태 0건(템플릿 속 overflow 6자리 모두 정적 불투명 배경) — 확장 1. 같은 축에서 이어 본 important 수식 입력이 D-21이다 |
| 열거 sweep(⑦) | 이번 diff(D-14 새 코드 — `sweep-d14` 14행) + verify 4 잔여: EP-13 감사(r1~r5 테스트 diff 전수) · ΔV4 당김·배치 측정 직전 · ΔV2 D-018 화면 항목 · VP-39 · D-030 단위 · EP-4 ⑭ 단위(`sweep-resid` 35행) · VP-30′ 표면 하한(코드 읽기 — 심을 자리 없음, D-27) · ΔV6 이력 술어 5행(`sweep-electron`). **남은 잔여(verify 6 범위 — 사용자 중단 2026-12-01)**: Electron 7행 — `H-prior-rm` · `H-follow`(이력 술어) · EP-5 ⑦ 컴포저 `onScroll` · EP-14 `probe.tsx` 기록 2자리 · D-030 Electron(`list-skills-2001`) · EP-4 ⑭ Electron(`check-indicator-look`·S14). spec은 [`verify-r5/sweep-electron.jsonl`](verify-r5/sweep-electron.jsonl) 6~12행 |
| 발견 분류 | 이행 8(D-20~D-27) · PLAN_GAP 2(D-28·D-29) · 현재 0 · 확장 5(변이 4 + ⑥ 1) · 경계 1 · 동치 1 · 미판정 2(Electron 잔여) · 비귀속 0 |
| 리뷰 필요 여부 | 권고 — 아래 Review Signals(D-26: verify 4가 `검사 완료`로 적은 범위에서 누락) |
| 구현 주체·문맥 | 설계자 = 구현자(r5) = 검증자(Claude) |

### 0. 기준선 / plan validity

- r5 커밋 `3ecd2c91`의 `plan.md` 변경은 `[구현자 기입] r5`뿐이다. 규범 행 변경 없음.
- **PLAN_GAP D-28** — EP-13 원문 “이 표 밖의 기존 기대값 변경은 PLAN_GAP이다”. 0335 구현 커밋(`git log ed0dc39a..HEAD --grep=0335`, 얕은 클론을 `--deepen=150`으로 넓혀 확인)이 0335 전부터 있던 테스트의 기대값을 표 밖에서 4파일 바꿨다. r1 `[구현자 기입]` #4가 “EP-13 추가 행 제안”으로 보고했지만 ΔV9까지 채택·기각되지 않았다.

| 파일 | 커밋 | 바뀐 기대 | 낳은 결정 |
|---|---|---|---|
| `scripts/measure-spinner-perf.test.mjs` | `9ab6b2dc` | `<svg>` 1 → 감싸개 1 + 루트 `<svg>` 5 | EP-4 ⑦~⑪ |
| `TranscriptView.harness.test.ts` | `9ab6b2dc` | `[aria-live] svg` 1 → 스피너 감싸개 또는 OpenCode 스피너 1 | EP-4 ⑦~⑪ |
| `TurnOutputCards.test.ts` | `9ab6b2dc` | 스피너 표지 `viewBox` → `data-spark-spinner` | EP-4 ⑦~⑪ |
| `ScrollController.interaction.test.ts` | `9ab6b2dc` | 스크롤 프레임마다 측정 → `scrollend`·언마운트에서만 | EP-5 ③ |

- 나머지 기존 테스트 변경은 EP-13·EP-13′ 행 안이다(`history-pull` 등록 옵션·`defaultPrevented` · `statusLine`·`sparkCss` · `ComposerDecorationLayer` · 가상 키 4파일 입력 51 → 상한+1). 0335가 만든 테스트(`history-search` EP-7 블록 · `navSections` ΔV2 블록 · paging)의 변경은 EP-13 대상이 아니다.
- **PLAN_GAP D-29** — VP-30′ 등록 변이 “투명 배경 1개 · RasterTask 11”은 M6 alpha 1 · M7 ≤10 판정을 전제한다. ΔV6(K표 — “이 밖의 측정값은 기록만 한다”, K4 = 대조군 × 3 + 5)와 ΔV6.4(AC16′ 화소 동일성)가 그 판정을 바꿨는데, 두 변이가 어느 pair로 옮겨 가는지도, 폐기 근거도 없다. `check-scroll-surfaces`에 alpha·≤10 판정 자리는 0이다(`rg -n -i alpha scripts/scroll-surfaces scripts/check-scroll-surfaces.mjs` → 0).

### 1. 증거 재측정 — 고장 이력

- 하네스 `mutate.py`. 원복 확인 7회 모두 `모든 파일 원문 그대로`. Electron 실행은 사용자 요청으로 중단(`pkill`) — 고친 채 남은 `check-transcript-history.mjs`를 `git checkout -- app`으로 원복, 끝 `git status` = `verify-r5/` 외 0.
- 하한: ② D-13·D-15~D-19 인용 24행 + D-14 입력 · ③ verify 4 `동치` 5행 · ④ 이번 diff가 바꾼 판정 파일·oracle 파일(정적 게이트 · K표 · `look` · 배경 동일성 · transcript · 라우터)이 verify 4 spec 대부분에 걸려 **verify 4 단위 spec 272행 전부** 재실행 · ⑤ R7 분할 문자 형제(`'`·`"`·`` ` ``·`{}`) 맞바꿈 · ⑥ 메타 · ⑦ 메타. ① r5 diff에 새 등록 변이 없음.

| 묶음 | 행 | 잡음 | 못 잡음 | 결과 파일 |
|---|---:|---:|---:|---|
| ②③④ verify 4 단위 spec 재실행 | 272(SKIP 2 — `R7-src`는 `D14-call`로 재앵커, `R7-prefix`는 지운 정규식이라 `D14-tokanchor`로 재앵커) | 228 | 42 | `rerun-sweep-{scripts,renderer,vp,r3-rerun}` |
| ⑦ D-14 새 코드 | 14 | 9 | 5 | `sweep-d14` |
| ⑦ 잔여 — 단위 | 35 | 9 | 26 | `sweep-resid` |
| ⑦ 잔여 — Electron | 5(중단 7) | 1(`H-prior`) | 4 | `sweep-electron` · 기준선 `electron-baseline.txt` |

- 검산: 새 고유 변이 54 = 14 + 35 + 5. 못 잡음 35 = 5 + 26 + 4. 재실행 못 잡음 42 = verify 4와 같은 결과 32 + **red → green 10**.
- ④ red → green 10행(`EP2-osC`·`EP2-osO`·`EP4-1`~`EP4-6`·`EP4-aria`·`EP4-copyCls`)은 덮개 회귀가 아니다. verify 4 실행에서 이 10행만 같은 `5 failed | 3684 passed`(osC는 6)로 실패했는데, 이번에는 10행 모두 `3694 passed`이고 4행을 하나씩 다시 돌려도 green이다. verify 4의 red는 변이와 무관한 실패였다 — `잡음`이 아니다(D-26).
- ② 24행 green → red · D-12 `V3-ph-every` red 유지 — D-13·D-15~D-19 닫힘. D-14는 `[&_pre]:overflow-auto bg-panel`·`overflow-auto hover:bg-bg` 입력이 테스트에 있고 `D14-call`·`D14-slice`·`D14-capture` red.
- Electron 기준선: `check-transcript-history` exit 0(387s) · `check-composer-align` 0 · `check-list-attach list-skills-2001` 0 · `check-indicator-look` 0. `check-scroll-surfaces --surfaces composer,spark` exit 1 = 부분 실행이라 `chatTile-*` 등록이 낡은 등록으로 잡힌 것(두 표면 위반 0) · `check-right-panel` exit 1 = AC13 ⚠️ 장기 작업 행. 둘 다 변경 무관.

못 잡음 — 이번에 분류가 새로 정해진 행(verify 4와 같은 32행은 그 표의 분류 그대로):

| ID | 자리 | 바꾼 내용 | 분류 | 근거 |
|---|---|---|---|---|
| D14-prefix | `check-compositor-rules.mjs` `lacksOpaqueBackground` | `other.startsWith(variants) &&` 제거 | 이행 → D-20 | EP-11′ R7 “같은 접두사의 `bg-*`” — `md:overflow-auto lg:bg-bg`(길이 같은 다른 접두사)가 통과한다. 지금 코드는 red(정답) |
| D14-split-bt · D14-split-br | 같은 함수 분할 문자 | `` ` `` · `{}` 제거 | 이행 → D-20 | R7 판정 노드 “클래스 문자열·템플릿” — 템플릿 입력이 테스트에 0 |
| D14-anchor | `OVERFLOW_TOKEN` | `^…$` 제거 | 확장 | 차이는 열거 밖 형태(수식 접두·접미)에서만 난다 — 그 형태의 fail-open은 D-21 |
| D14-gate | `checkSource` R7 조건 | `OVERFLOW.test(raw) &&` 제거 | 동치 | `OVERFLOW_TOKEN`에 맞는 토큰이 있으면 `OVERFLOW`도 맞는다(구분자 `\s'"`{}`·`:`는 lookbehind `(?<![\w-])`를 통과) — 확인: 변이 아래 단위·gate green |
| DV4-pull-a · DV4-pull-b | `TranscriptViewport.tsx:385`·`:392` | 정밀 → 가벼운 기준점(`captureAnchor(el, null)`) | 이행 → D-22 | ΔV4 §10 “나머지(검색 진입 · **당김 시작** · 배치 측정 직전) 정밀 유지” |
| DV4-batch-a · DV4-batch-b | `:750`·`:1144` `restingAnchorRef ?? captureAnchor` | 같음 | 이행 → D-22 | 같은 문장의 “배치 측정 직전” |
| DV4-1192 | `:1192` 커밋마다 재캡처 | `'light'` | 경계 | B4 “커밋마다 하는 기준점 재캡처(`:1174`)는 스크롤 경로가 아니다” |
| DV4-origin | `:500` 검색 출발 위치 등록 | 가벼운 기준점 | 확장 | ΔV4 열거 자리가 아님 |
| DV2-snippet · DV2-mark | `AllSessionsView.tsx` `detailOf` | 발췌 제거 · `<mark>` 제거 | 이행 → D-23 | D-018 “본문 일치 행의 둘째 줄은 그 발췌를 같은 `<mark>` 강조로” |
| DV2-cwd | 같은 함수 | 작업 폴더 줄 제거 | 이행 → D-23 | D-018 “둘째 줄 작업 폴더” |
| DV2-empty-search · DV2-empty-pinned | 빈 상태 문구 | `sessions.empty`로 | 이행 → D-23 | D-018 “빈 상태(검색·고정·전체 별 문구)” |
| DV2-focus · DV2-unpinmark | 고정 해제 초점 | `focus` 제거 · 표지 제거 | 이행 → D-23 | D-018 “고정됨 탭에서 고정을 풀면 초점을 탭으로 돌린다” |
| DV2-pinmark | `catalogPinMark` | 제거 | 이행 → D-23 | D-018 “제목 옆 고정 표시” |
| DV2-position | `position={position}` | 제거 | 이행 → D-23 | D-018 “가상 창 위치 전달(`SessionRow` catalog `catalogDetail`·`position`)” |
| DV2-divide | 목록 `ul` | `divide-y divide-border` 제거 | 이행 → D-23 | D-018 “`divide-y divide-border` 목록” |
| DV2-debounce · DV2-late · DV2-stale | `useBodySearch.ts` | 150 → 0 · `cancelled` 검사 제거 · 질의 일치 검사 제거 | 이행 → D-23 | D-018 “150ms debounce·지각 응답 폐기”. `useBodySearch` 테스트 파일 0 |
| DV2-channel | 같은 파일 | 질의 첫 글자만 보냄 | 이행 → D-23 | D-018 “본문 일치 — 앱 헤더 검색과 같은 FTS 채널” |
| DV2-empty-icon · DV2-first | 빈 상태 아이콘 · 세션당 첫 발췌 | `chat` 고정 · 마지막 발췌 | 확장 | D-018은 문구·발췌를 적고 아이콘·발췌 선택은 적지 않음 |
| VP39-recent | `useAllSessions.ts` | `allIds` → `recentIds` | 이행 → D-24 | VP-39 등록 변이 “다른 칸 입력으로 바꾼 변이 → 순서·집합 단언 red” |
| VP39-refetch | 같은 파일 | 재조회 의존성 `[recentIds]` → `[]` | 이행 → D-24 | D-019 “최근 목록이 바뀌면 페이지가 다시 받는다” |
| D030 · EP4-14 | `useVirtualRows.ts` · `app.css` | 재렌더 제거 · `transform-box` 재추가 | 미판정 | 단위 oracle green — Electron 행이 중단돼 잔여 |
| H-prevented · H-join · H-step · H-total | `check-transcript-history.mjs` 판정식 | `prevented` · 붙는 프레임 ≤1px · 프레임 간 ≤ 한 칸+1 · 총 이동 항 각각 제거 | 이행 → D-25 | ΔV6 “`prevented` 술어는 … `prevented === false`로 · `inertia`·`followup`은 … 붙는 프레임 ≤1px · 연속 프레임 … · 총 이동 …” — 판정식에 실패 입력을 주는 테스트가 0(판정이 스크립트 안에 있고 export도 없다) |
| EP2-osC · EP2-osO | Claude·OpenCode `Timeline.tsx` | `overscroll-y-contain` 제거 | 이행 → D-26 | EP-2 연쇄 대체 행 oracle “렌더 테스트 클래스” |
| EP4-1~5 | `ToolCard`·`WorkToolTimeline`·`ToolGroup`·`AgentTaskRow`·`Button` | `ShimmerText active={false}` | 이행 → D-26 | EP-4 ①~⑤ oracle “자리별 렌더 테스트” |
| EP4-aria · EP4-copyCls | `ShimmerText.tsx` | 사본 `aria-hidden` 제거 · 사본 클래스 전달 제거 | 이행 → D-26 | EP-4 ①~⑤ “사본 `aria-hidden`·텍스트 1회” · “`truncate` 자리는 사본도 같은 말줄임” |
| EP4-6 | `ConversationStatusLine.tsx` | `ring-4 ring-current/15` 제거 | 이행 → D-26 | EP-4 ⑥ “정적 `ring-4 ring-current/15`” · oracle “렌더 테스트” |

- 분류 합(새로 정한 행 45 + `H-prior` 잡음 제외): 이행 36(D-20 3 · D-22 4 · D-23 14 · D-24 2 · D-25 4 · D-26 10 — 아래 표의 D-21·D-27은 변이 행 아님) · 확장 5(D14-anchor · DV4-origin · DV2-empty-icon · DV2-first + ⑥ 입력) · 동치 1 · 경계 1 · 미판정 2.

### 2. V-pair closeout

| Pair | 결과 | 근거 |
|---|---|---|
| VP-12 / VP-24 / VP-36 (AR-04 · MD-03 · MD-11) | **PAIR_FAIL** (root) | D-13·D-14 닫힘. D-20(R7 입력) · D-21(R7 fail-open) |
| VP-07′ · VP-25′ (R-07′ · MD-04) | **PAIR_FAIL** (root) | D-18 닫힘. D-22 |
| AT-21 · VP-39 · VP-40 (R-19·R-20 · AR-06 · D-018·D-019) | **PAIR_FAIL** (root) | D-19 닫힘. D-23 · D-24 |
| VP-02′ (R-02′) | **PAIR_FAIL** (root) | D-25 — 판정식 항 미잠금. `H-prior`(옛 계약으로 되돌림)는 Electron red |
| VP-01′ (R-01) · VP-05·VP-06·VP-29 (MD-08 · EP-4) | **PAIR_FAIL** (root) | D-17 닫힘. D-26 |
| UT-09 / VP-30′ (MD-09) | **PAIR_FAIL** (root) + PLAN_GAP | D-15·D-16 닫힘. D-27(표면 하한 판정 없음) · D-29(투명 배경·RasterTask 변이 대상 소멸) |
| VP-15 · VP-15′ (REGRESSION) | **PLAN_GAP** | D-28 |
| VP-32 (AC16′) | BLOCKED_BY: VP-30′ | D-16 닫힘(경계 입력 red) · 판정 도구 불변 |
| VP-03 · VP-04 · VP-31 · VP-10 · VP-11 · VP-26~28 · VP-13 · VP-34 · UT-33″ · UT-34 · IT-33″ · AT-17 | PASS | ④ 재실행 자리별 red(결과 파일) · Electron 판정 행은 verify 4 좌표 — 이번 diff가 닿지 않음 |
| VP-14 (AC14) | 사람 실기 대기 | Windows 설치본 |

- AC: ✅ 14 · ⚠️ 4(AC11 · AC13 · AC14 · AC15) · ❌ 1(AC18) — 합 19. 커밋 `3ecd2c91` `Criteria-Met: 15/19`와 AC18 하나가 갈린다. AC18 “표면별 스크롤 상자 수가 기대 하한보다 적으면 exit 1”을 판정하는 코드가 없다(`coverageErrors`는 기록·측정 상자·스크롤 여부만 본다 — `check-scroll-surfaces.mjs:50-61`) — D-27.

### 3. 현재 변경의 운영 gate

| Gate | 결과 | 관측 |
|---|---|---|
| 가드 6종 | PASS | append-only skip · doc-inventory ok · product-naming ok · test-budgets ok · ui-thread OK · compositor-rules `발견 4 · 허용 4항목` |
| `eslint ./src ./scripts`(`--fix` 없이) | PASS | 0 error · 19 warning |
| `npm run typecheck` | PASS | exit 0 |
| `node --test scripts/*.test.mjs` | PASS | `# tests 1279 · # pass 1279 · # fail 0` |
| `vitest run`(필터 없음 · Node ABI) | PASS(기준선 분리) | 1,203파일 중 1 failed / 11,449케이스 중 8 failed — 전부 `claude-input.cli.integration.test.ts`(uid 0 root CLI, 손대지 않은 파일, verify 4와 같은 집합) |
| 작업 트리 | 변화 없음 | `git status` — `verify-r5/` 외 0 |

- `electron-vite build`·`smoke-*`는 이번에 돌리지 않았다 — r5 diff에 main·preload·renderer 코드 변경 0(verify 4 PASS 좌표 유지).

### 4. Repository operation checks

- INDEX 대상 커밋: verify 4 `f7a491df` 확인 · r5 `3ecd2c91` 기입(`git cat-file -t` commit · `origin/main` 조상 아님 — 이전 좌표와 같은 PR 브랜치 상태).
- `[구현자 기입] r5` 7필드 모두 있다. 강제 지점 표 VP-07′·VP-25′ `3/5`가 남긴 곳(당김 시작·배치 측정 직전)을 적었다 — D-22가 그 두 자리다.
- trailer: `3ecd2c91` → Agent·Handoff·Status(implemented)·Criteria-Met(15/19)·Criteria-Pending·Verified-By(pending)·Co-Authored-By·Claude-Session 파싱 확인.
- r5 구현 보고의 `D14-prefix` red는 다른 변이다(`OVERFLOW_TOKEN` 접두사 캡처 제거 — 이번 `D14-capture`). 이번 `D14-prefix`(`startsWith` 항 제거)는 green — D-20.

### 5. Finding disposition

| # | finding | 분류 · 근거 | disposition | 후속 |
|---|---|---|---|---|
| D-13~D-19 | verify 4 이행 7건 | 이행 | 닫힘 | ② 24행 red · D-14 입력 red |
| D-20 | R7 단위 입력 공백 — 길이 같은 다른 접두사(`md:overflow-auto lg:bg-bg`) · 템플릿 | 이행 — EP-11′ R7 “같은 접두사” · 판정 노드 “클래스 문자열·템플릿” | BLOCKING | 두 입력 red |
| D-21 | r5가 만든 R7 fail-open — 배경 없는 `overflow-auto!`·`!overflow-auto`·`overflow-y-auto!`가 r5 전 red, 지금 통과(`OVERFLOW`는 맞고 `OVERFLOW_TOKEN`은 못 읽으면 `false`) | 이행 — EP-11 “판정할 수 없는 형태는 red다(fail-closed)”. 트리에 그 형태 0건(현재 결함 아님) | BLOCKING | 토큰을 못 읽은 overflow는 red + 입력 |
| D-22 | ΔV4 정밀 기준점 — 당김 시작(`:385`·`:392`) · 배치 측정 직전(`:750`·`:1144`) 미잠금 | 이행 — ΔV4 §10 | BLOCKING | 자리마다 hit test ≥1 단언 |
| D-23 | ΔV2 D-018 화면 항목 14개 미잠금 — 발췌·`<mark>` · 작업 폴더 · 빈 상태 2 · 고정 해제 초점 · 고정 표시 · 위치 전달 · `divide-y` · debounce · 지각 응답 폐기 2 · 채널 질의 | 이행 — D-018 | BLOCKING | 항목마다 입력(`useBodySearch`는 테스트 파일부터) |
| D-24 | VP-39 등록 변이(`allIds` → `recentIds`) · D-019 재조회 미잠금 | 이행 — VP-39 · D-019 | BLOCKING | 다른 칸 입력 red · 최근 목록 변경 → 재조회 |
| D-25 | 이력 검사 판정식 항 미잠금 — `prevented` · 붙는 프레임 · 프레임 간 · 총 이동 | 이행 — ΔV6 판정식 문장 | BLOCKING | 판정식을 순수 함수로 내보내고 항마다 실패 입력 |
| D-26 | EP-2 연쇄 대체 2 · EP-4 ①~⑥·사본 2 = 10자리 미잠금 — verify 4 `잡음`은 변이 무관 실패 | 이행 — EP-2·EP-4 oracle 칸 | BLOCKING | 자리별 렌더 단언 |
| D-27 | AC18 표면 하한 판정 없음 — VP-30′ “표면 하한 미달 red” 변이를 심을 자리 0 | 이행 — AC18 · MD-09 · VP-30′ 등록 변이(하한 = EP-15 대응표 표면별 수) | BLOCKING | 표면별 하한 대조 + 미달 입력 red |
| D-28 | EP-13 표 밖 기존 기대값 변경 4파일 | PLAN_GAP — EP-13 원문 | PLAN_GAP | 설계자가 행 채택(출처: EP-4 ⑦~⑪ · EP-5 ③) 또는 기각 |
| D-29 | VP-30′ 변이 “투명 배경 1개 · RasterTask 11”의 대상이 ΔV6·ΔV6.4 뒤 없음 | PLAN_GAP — plan validity “대체 pair·폐기 근거 없음” | PLAN_GAP | 이관 pair 지정 또는 폐기 근거 |
| — | 확장 5행(위 표 + ⑥ R7 삼항) | 확장 · 창 밖 | NEXT_HANDOFF(확장) | INDEX 후보 표 1행 |

### 발견 원장 — verify 5

| ID | disposition | 직전 상태 | 이번 결과 | 직전 기록 | 증거 |
|---|---|---|---|---|---|
| D-13 | BLOCKING | closed 보고 | 닫힘 | — | 새 실행(② 24행) |
| D-14 | BLOCKING | closed 보고 | 닫힘 | — | 새 실행(② 24행) |
| D-15 | BLOCKING | closed 보고 | 닫힘 | — | 새 실행(② 24행) |
| D-16 | BLOCKING | closed 보고 | 닫힘 | — | 새 실행(② 24행) |
| D-17 | BLOCKING | closed 보고 | 닫힘 | — | 새 실행(② 24행) |
| D-18 | BLOCKING | closed 보고 | 닫힘 | — | 새 실행(② 24행) |
| D-19 | BLOCKING | closed 보고 | 닫힘 | — | 새 실행(② 24행) |
| D-20 | BLOCKING | — | 열림 | — | 새 실행(r5 새 코드) |
| D-21 | BLOCKING | — | 열림 | — | 새 실행(r5 새 코드 · 입력 대조) |
| D-22 | BLOCKING | — | 열림 | 명시 이월 | 새 실행 |
| D-23 | BLOCKING | — | 열림 | 명시 이월 | 새 실행 |
| D-24 | BLOCKING | — | 열림 | 명시 이월 | 새 실행 |
| D-25 | BLOCKING | — | 열림 | 명시 이월 | 새 실행(Electron) |
| D-26 | BLOCKING | — | 열림 | 검사 완료 | 새 실행(④ 재실행 · 단독 재실행 4) |
| D-27 | BLOCKING | — | 열림 | 명시 이월 | 기존 증거 재분류(코드 읽기) |
| D-28 | PLAN_GAP | — | 열림 | 명시 이월 | 새 실행(EP-13 감사) |
| D-29 | PLAN_GAP | — | 열림 | 명시 이월 | 기존 증거 재분류 |

- F(5) = 10(D-20~D-29). D-26만 앞 회차가 `검사 완료`로 적은 범위에서 나왔다.

### Review Signals

| 리뷰 필요 여부 | 근거 | 검토할 질문 |
|---|---|---|
| 권고 | D-26 — verify 4가 ⑦ renderer 자리를 `잡음`으로 셌는데, 그 10행은 변이와 무관한 같은 `5 failed`였다 | `잡음`은 실패 이유를 읽고 센다는 규칙이 있는데 왜 지켜지지 않았나 — `mutate.py`가 실패 테스트 이름을 남기지 않고 개수만 요약해서인가? |

- 사실: 같은 축(판정 조건·화면 계약 항마다 입력)이 D-10~D-16에 이어 D-20·D-23·D-25에서 다시 나왔다.
- 사실: r5가 새로 쓴 판정 코드가 fail-closed 원칙을 깨뜨렸다(D-21) — r5 자기 sweep은 기존 입력을 red로 만드는 변이만 심었다.
- 사실(비용): 이번 verify는 변이마다 디렉토리 단위 스위트(최대 3,694케이스·약 40초)를 oracle로 걸었고, ④를 verify 4 spec 전부로 넓혔고, 판정식을 지우는 변이(단조적으로 못 잡는다)에 Electron 실행(1회 387s)을 붙였다. 사용자가 소요 시간을 지적했고 Electron 잔여 7행은 중단했다.
- 사실: 독립 축(⑥) 1축에서 확장 1, 이어 본 입력에서 이행 1(D-21).

### 결론

- 상태: RETURN_TO_PLAN · verify 5회째. 라운드 5 → 6, 다음 주체 설계자(Claude). 리뷰 권고(사용자 결정).
- 다음 단계: 설계자가 D-28·D-29를 새 ΔV revision으로 정정해 `plan/READY`로 돌린다(별도 설계 커밋). 출처는 현재 결함이 아니라 plan 내부 정합이다. 그 뒤 구현자가 D-20~D-27을 닫는다. verify 6의 ⑦ 범위는 그 diff + 메타의 Electron 잔여 7행이다.
- 0331·0332 보류(D-005 “0335 먼저”)는 0335 PASS까지 그대로다.

## verify 6 — RETURN_TO_PLAN

**판정: RETURN_TO_PLAN.** r6이 닫으려던 D-20~D-27은 닫혔다. 인용 변이 37행과 D-21·D-27 새 코드 행이 모두 red다(파일 단위 oracle, 기준선 green). D-28·D-29는 ΔV10이 닫았다. 막는 것은 PLAN_GAP 1(D-30)이다. ΔV10은 EP-14 `probe.tsx` 기록 2자리의 oracle을 판정 단위 테스트로 정했는데, 그 테스트는 probe를 실행하지 않는다. Electron 실행에서도 등록 변이 `scripts: []`가 green이었다 — 귀속 판정은 장기 작업이 난 실행에서만 걸리고, 장기 작업 유무는 실행마다 달랐다.

### 메타

| 항목 | 값 |
|---|---|
| 일자 | 2026-12-01 |
| 대상 커밋/range | ΔV10 `f4457083` · r6 구현 `379b58fd`(판정 4파일 · 테스트 13 · 앱 코드 0). gate·변이는 브랜치 HEAD `379b58fd`에서 실행 — PR 브랜치 해시, `origin/main` 조상 아님 |
| 구현 전 plan 기준 | ΔV10 `f4457083`. r6 `plan.md` 변경은 `[구현자 기입] r6` 절 추가(54줄)뿐 — `git diff f4457083..379b58fd -- plan.md` 삭제 줄 0 |
| V mode / 유효 V | `Baseline V` + `Delta V` / `V1 + ΔV1 … ΔV10` |
| 라운드 | 6 → 7 |
| 상태 | RETURN_TO_PLAN |
| 확장 창 | verify 6회째 — 창 밖(사용자 요구 변경 ΔV 없음). ΔV10 새 열거 항목은 출처(plan 내부 정합)가 적혀 있다 |
| 독립 축(⑥) | 2축. ① R7 입력 형태 — 임의 속성 `[overflow:auto]` → 발견 0(검출 안 됨) · 산문 `"Set overflow-auto."` → R7(D-21 fail-closed 뒤 새로 red). 트리에 두 형태 0건(`rg "\[overflow(-[xy])?:(auto|scroll)"` 0 · 인라인 `overflow: 'auto'` 0). ② EP-14 판정의 장기 작업 표현 — production 행은 장기 작업이 없을 때 `durations: []`인데, 테스트 입력은 `durations` 필드가 없는 형태뿐이다. `length > 0` → `>= 0` 변이가 green(V6-ep14-dur0) |
| 열거 sweep(⑦) | r6 diff + ΔV10 새 열거(EP-13″ 5행 · D-29 이관 좌표 3 · AC18′ ①~③ · §10 자리별 좌표 9행 · 선택 적대 증거 9) + verify 5 잔여 Electron 7행. **잔여 2**: EP-14 `probe.tsx` 기록 2자리(관찰자 등록 · 항목 변환) — D-30이 oracle을 정할 때까지 닫을 수 없다 |
| 발견 분류 | PLAN_GAP 1(D-30) · 이행 0 · 현재 0 · 확장 2(⑥ ①의 임의 속성 · ⑥ ②) · 경계 1(⑥ ①의 산문 red — EP-11 fail-closed) · 동치 2(D14-gate · v4-R7-variant — verify 4·5 분류 그대로) · 비귀속 0 |
| 리뷰 필요 여부 | **필수** — verify 6회째 비PASS(아래 Review Signals) |
| 구현 주체·문맥 | 설계자(ΔV10) = 구현자(r6) = 검증자(Claude) |

### 0. 기준선 / plan validity

- r6 커밋의 plan 변경은 `[구현자 기입] r6`뿐이다. 규범 행 변경 0이라 ΔV10 원문으로 채점한다.
- D-28 닫힘 — EP-13″ 5행이 verify 5의 4파일과 `reportSites.registry`를 덮는다. r6이 기존 테스트에서 지운 줄은 5줄이다. 내역: `check-right-panel.test.mjs` 픽스처 입력 1(`longAnimationFrame: []` 추가) · `check-scroll-surface-colors.test.mjs` import 1 · `TranscriptViewport.prepend.test.ts` 3(`render()` → `expectPreciseCaptures(render)` · `pinned` 초기값에 새 cause). 기존 기대값 변경은 0이다.
- D-29 닫힘 — 이관 좌표가 실재한다. `check-scroll-surfaces.test.mjs:36` ‘K1 scroll rect …’ · `:85` ‘K4 raster …’ · `scroll-surfaces/probe.tsx:606` `canary` · `check-compositor-rules.test.mjs` ‘R7 …’.
- **PLAN_GAP D-30** — ΔV10 §10 EP-14 행은 `probe.tsx` 기록 2자리의 직접 oracle을 `check-right-panel.test.mjs`(`passesRightPanel` 단위 입력)로 정했다. 이 테스트는 고정 입력만 판정하고 `probe.tsx`를 실행하지 않는다. 그래서 두 자리는 실행 구간 밖이다(`docs/handoff/AGENTS.md §공통 V` “좌표가 닫는 자리는 그 테스트의 실행 구간 안의 자리뿐”). 같은 행이 등록한 선택 적대 증거 `probe.tsx` `scripts: []`를 red로 만들 좌표도 gate 실행 집합에 없다. 아래 셋이 그 근거다.
  - Electron `check-right-panel`은 변경 없는 트리에서 exit 1이다. AC13 ⚠️ 장기 작업 행이 원인이라([`verify-r6/right-panel-baseline.txt`](verify-r6/right-panel-baseline.txt)) gate가 변이를 구별하지 못한다.
  - r6이 red 근거로 쓴 `rpattr.sh`는 다른 세션의 scratchpad에 있고 커밋되지 않았다.
  - 같은 판정을 `verify-r6/rp-attr.sh`로 재현했더니 `scripts: []` · 관찰자 제거 변이가 ATTR OK(green)였다. `hasFrameAttribution`은 `durations`가 비지 않을 때만 스크립트 귀속을 요구하는데, 이번 실행들은 장기 작업이 없었다. 첫 단독 실행은 `durations [89,60,54]`·`[75,64,61]`이었다.
  - 구현자가 닫으려면 결정적 oracle을 고안해야 한다(장기 작업 강제 주입 · 귀속 판정의 별도 exit · 경계 선언 중 택일). 그래서 PLAN_GAP이다.

### 1. 증거 재측정 — 고장 이력

- 하네스 `mutate.py`. 원복 확인 2회 모두 `모든 파일 원문 그대로` · 끝 `git status` = `verify-r6/` 외 0. spec·결과 [`verify-r6/`](verify-r6/).
- oracle은 ΔV10 자리별 좌표의 파일 단위다(8종). 변이 전 8종 모두 green이다(`shimmerSites`+`ShimmerText` 19/19 · `TranscriptViewport.prepend` 42/42 · `AllSessionsView`·`useBodySearch`·`useAllSessions` 49/49 · `ShimmerText.render` 2/2 · `node --test` 각 파일 fail 0). 그래서 아래 red는 변이 때문이다. D-26 같은 무관 실패가 아니다. 표본 4행은 실패 테스트 이름도 대조했다(EP4-3 → ‘③ tool group header while a call is pending’ · DV2-debounce → ‘asks the FTS channel once the query has rested 150ms…’).
- 하한: ② D-20~D-27 인용 37 + D-21·D-27 새 코드 · ③ verify 5 `동치`(D14-gate) · 미판정 2(D030 · EP4-14) · Electron 잔여 7 · ④ 이번 diff가 바꾼 판정·oracle 파일에 걸린 verify 4 정적 게이트·배경 동일성 spec 45 + verify 5 `sweep-d14` 14 · ⑤ R7 fail-closed 반환 맞바꿈(V6-R7-swap) · ⑥ 메타 · ⑦ 메타. r6 구현 spec을 같은 명세로 다시 돌리고(기계 절차) 검증자 행 5개를 더했다.

| 묶음 | 행 | red | green | SKIP | 결과 파일 |
|---|---:|---:|---:|---:|---|
| 단위(②③④⑦ + 검증자 5) | 126 | 114 | 7 | 5 | `unit.result.tsv` |
| Electron(③ 잔여 · D-27 배선 · EP-14) | 7 | 5 | 2 | 0 | `electron.result.tsv` |

- 검산: 133행 = red 119 + green 9 + SKIP 5. SKIP 5는 재앵커한 원문 행이고, 같은 표에 재앵커 행이 red로 있다(D14-nomatch → D21-failopen · v4-R7-src → D14-call · v4-R7-prefix → D14-tokanchor · EP14-judge·EP14-tasks → `sweep-scripts-reanchor`).
- ② 인용 변이 37/37 red: D-20 3 · D-22 4 · D-23 14 · D-24 2 · D-25 4 · D-26 10. D21-failopen red · D27-short·theme·pass·dup red · D27-floor(Electron `--surfaces claude-code`, 하한 3 → 4) red. 그래서 **D-20~D-27은 닫혔다.**
- ③ 잔여: EP5-7(`check-composer-align` ime 1047.69px) · D030-e(`list-skills-2001` first 0) · EP4-14-in(`sparkCss.test.ts` 1 failed) · H-prior-rm · H-follow(판정 단위 fail 2 · 5) red. EP14-url red(`frames [1,0] ATTR FAIL`). **EP14-scripts · EP14-observe green** → D-30.
- ④ `red → green` 0. green 7 = verify 4·5와 같은 분류 — v4-R8-visible · v4-R4-false · v4-R7-translucent · DV2-empty-icon(확장 · 후보 표 기존 행) · D14-gate · v4-R7-variant(동치) + V6-ep14-dur0(이번 ⑥ ②).

검증자가 더한 행:

| ID | 자리 | 바꾼 내용 | 결과 | 분류 |
|---|---|---|---|---|
| V6-floor-surf | `check-scroll-surface-colors.mjs` `judgeColors` | 표면 일치 항 제거 | 잡음(‘AC18′ floor …’) | ⑦ |
| V6-floor-theme | 같은 식 | 테마 일치 항 제거 | 잡음(같음) | ⑦ |
| V6-shim-inactive | `ShimmerText.tsx` | `!active` 조기 반환 제거 | 잡음(‘inactive: plain text …’) | ⑦ |
| V6-R7-swap | `lacksOpaqueBackground` | `OVERFLOW.test` → `OPAQUE_TOKEN.test` | 잡음(R7·R9·R10 fail 3) | ⑤ |
| V6-ep14-dur0 | `hasFrameAttribution` | `durations.length > 0` → `>= 0` | 못 잡음 | 확장 — ΔV10 문장 “빈 배열은 통과”의 입력은 있다(`durations` 없음). production 형태 `durations: []` 구별은 열거 밖이다 |
| ⑥ ① `[overflow:auto]` | R7 `OVERFLOW` | 입력 | 발견 0 | 확장 — 트리 0건 |
| ⑥ ① 산문 | R7 | `"Set overflow-auto."` | R7 | 경계 — EP-11 “판정할 수 없는 형태는 red” · 트리 0건 |

### 2. V-pair closeout

| Pair | 결과 | 근거 |
|---|---|---|
| VP-12 / VP-24 / VP-36 (AR-04 · MD-03 · MD-11) | PASS | D-20·D-21 닫힘 — `check-compositor-rules.test.mjs` ‘R7 …’ 새 입력 7 · gate `발견 4 · 허용 4항목` |
| VP-07′ · VP-25′ (R-07′ · MD-04) | PASS | D-22 닫힘 — `TranscriptViewport.prepend.test.ts` `expectPreciseCaptures` 4자리(DV4-* 4/4 red) |
| AT-21 · VP-39 · VP-40 | PASS | D-23·D-24 닫힘 — `AllSessionsView.interaction`·`.virtual` · `useBodySearch` · `useAllSessions`(DV2 14 · VP39 2 red) |
| VP-02′ (R-02′) | PASS | D-25 닫힘 — `check-transcript-history-judge.test.mjs`(H 9행 red) · 배선 `gate:xvfb-run -a node scripts/check-transcript-history.mjs` exit 0 `"failures":[]`(370s) · 판정식 이동은 순수 이동(옛 본문과 diff = 머리 주석 2줄 · `export`) |
| VP-01′ · VP-05 · VP-06 · VP-29 | PASS | D-26 닫힘 — `shimmerSites.render.test.ts`·`ShimmerText.render.test.ts`·두 `Timeline` 테스트(10/10 red, 기준선 19/19 green) · ⑭ `sparkCss.test.ts`(EP4-14-in red) |
| UT-09 / VP-30′ / R-18·AT-18 (AC18′) | PASS | D-27·D-29 닫힘 — `judgeColors` 하한 입력(D27-* 4 + V6 2 red) · `gate:check-scroll-surface-colors` 하한 +1 red · 전 표면 실행 exit 0 `상자 62개 · 표면 22/23 · 차이 0`(87s) |
| VP-32 (AC16′) | PASS | 같은 전 표면 실행 차이 0 — ΔV10이 적은 `settings` dark 0.104%는 재현되지 않았다 |
| VP-15 · VP-15′ | PASS | D-28 닫힘(§0) |
| VP-13 (EP-14 · AC13) | **PLAN_GAP** | D-30 |
| VP-03 · VP-04 · VP-31 · VP-10 · VP-11 · VP-26~28 · VP-34 · UT-33″ · UT-34 · IT-33″ · AT-17 | PASS | r6 diff가 닿지 않았다. verify 5 §2 좌표 그대로 · EP5-7 · D030-e Electron red(이번) |
| VP-14 (AC14) | 사람 실기 대기 | Windows 설치본 |

- AC: ✅ 15 · ⚠️ 4(AC11 · AC13 · AC14 · AC15) · ❌ 0 = 19. 커밋 `379b58fd` `Criteria-Met: 15/19`와 같다.

### 3. 현재 변경의 운영 gate

| Gate | 결과 | 관측 |
|---|---|---|
| 가드 6종 | PASS | append-only skip(첫 릴리스) · doc-inventory ok · product-naming 2979파일·허용 7 · test-budgets 18 ok · ui-thread OK · compositor-rules `발견 4 · 허용 4항목` |
| `eslint ./src ./scripts`(`--fix` 없이) | PASS | 0 error · 19 warning |
| `npm run typecheck` | PASS | exit 0 |
| `node --test scripts/*.test.mjs` | PASS | `# tests 1290 · # pass 1290 · # fail 0` |
| `vitest run`(필터 없음 · Node ABI) | PASS(기준선 분리) | 1,209파일 중 1 failed / 11,471케이스 중 8 failed — 전부 `claude-input.cli.integration.test.ts`(root CLI · 손대지 않은 파일 · verify 4·5와 같은 집합) |
| Electron(ΔV10 목록) | PASS 5 · 기준선 1 | `check-scroll-surface-colors` 0 · `check-transcript-history` 0 · `check-composer-align` 0(13s) · `check-list-attach list-skills-2001` 0(12s) · `check-indicator-look` 0(10s) · `check-right-panel` 1(AC13 ⚠️ — verify 5와 같다) |
| 작업 트리 | 변화 없음 | `git status` — `verify-r6/` 외 0 |

- `electron-vite build`·`smoke-*`는 돌리지 않았다. r6 diff에 main·preload·renderer production 코드 변경이 0이다(`git diff --name-only f4457083..379b58fd -- app/src` 중 비테스트 0).

### 4. Repository operation checks

- INDEX 대상 커밋: ΔV10 `f4457083` · r6 `379b58fd` 기입(`git cat-file -t` commit · `origin/main` 조상 아님 — 이전 좌표와 같은 PR 브랜치 상태).
- `[구현자 기입] r6` 7필드 모두 있다. 강제 지점 표 8행에 `남긴 곳`이 모두 `—`다. EP-14 행 좌표는 커밋되지 않은 `rpattr.sh`다 — D-30.
- trailer: `379b58fd` → Agent·Handoff·Status(implemented)·Criteria-Met(15/19)·Criteria-Pending·Verified-By(pending)·Co-Authored-By·Claude-Session 파싱 확인.
- 구현 보고 사실 불일치 2(NON_BLOCKING). 테스트 소스 규칙 칸의 “가짜 시계 미사용”은 사실과 다르다 — `useBodySearch.test.ts:31`·`AllSessionsView.interaction.test.ts:69`가 `vi.useFakeTimers()`를 쓴다(test-budgets gate는 ok). gate 칸의 “Electron 6종 … exit 0”도 다르다 — 그중 하나는 `check-right-panel`이 아니라 `rpattr.sh`이고, `check-right-panel` 자체는 exit 1이다.

### 5. Finding disposition

| # | finding | 분류 · 근거 | disposition | 후속 |
|---|---|---|---|---|
| D-20~D-27 | verify 5 이행 8건 | 이행 | 닫힘 | ② 37 + 새 코드 행 red(§1) |
| D-28 · D-29 | verify 5 PLAN_GAP 2건 | plan 내부 불일치 | 닫힘 | ΔV10 EP-13″ · 이관 표(§0) |
| D-30 | EP-14 `probe.tsx` 기록 2자리의 oracle이 그 자리를 실행하지 않고, gate(`check-right-panel`)는 기준선 red다. 등록 변이 `scripts: []`가 Electron에서도 green이다(장기 작업이 없는 실행) | plan 내부 불일치 — §10 자리에 실행 구간 안 좌표가 없다 · 등록 적대 증거에 red를 낼 oracle이 없다 | PLAN_GAP | 설계자가 결정적 oracle(장기 작업 주입 · 귀속 판정 분리 exit) 또는 경계를 정한다 |
| — | 확장 2(V6-ep14-dur0 · `[overflow:auto]`) | 확장 · 창 밖 | NEXT_HANDOFF(확장) | INDEX 후보 표 1행 |
| — | 구현 보고 사실 불일치 2 | 기록 | NON_BLOCKING | §4 |

### 발견 원장 — verify 6

| ID | disposition | 직전 상태 | 이번 결과 | 직전 기록 | 증거 |
|---|---|---|---|---|---|
| D-20 | BLOCKING | closed 보고 | 닫힘 | — | 새 실행(② 37 · 새 코드 행) |
| D-21 | BLOCKING | closed 보고 | 닫힘 | — | 새 실행(② 37 · 새 코드 행) |
| D-22 | BLOCKING | closed 보고 | 닫힘 | — | 새 실행(② 37 · 새 코드 행) |
| D-23 | BLOCKING | closed 보고 | 닫힘 | — | 새 실행(② 37 · 새 코드 행) |
| D-24 | BLOCKING | closed 보고 | 닫힘 | — | 새 실행(② 37 · 새 코드 행) |
| D-25 | BLOCKING | closed 보고 | 닫힘 | — | 새 실행(② 37 · 새 코드 행) |
| D-26 | BLOCKING | closed 보고 | 닫힘 | — | 새 실행(② 37 · 새 코드 행) |
| D-27 | BLOCKING | closed 보고 | 닫힘 | — | 새 실행(② 37 · 새 코드 행) |
| D-28 | PLAN_GAP | 열림 | 닫힘 | — | 기존 증거 재분류(ΔV10 행 · 좌표 실재 확인) |
| D-29 | PLAN_GAP | 열림 | 닫힘 | — | 기존 증거 재분류(ΔV10 행 · 좌표 실재 확인) |
| D-30 | PLAN_GAP | — | 열림 | 명시 이월 | 새 실행(Electron 변이 3 · 단독 실행 1) |

- F(6) = 1(D-30). D-30의 `직전 기록`은 verify 5 메타가 EP-14 2자리를 Electron 잔여로 넘긴 `명시 이월`이다.

### Review Signals

| 리뷰 필요 여부 | 근거 | 검토할 질문 |
|---|---|---|
| 필수 | verify 6회째 비PASS(`docs/handoff/AGENTS.md §handoff-review 트리거`) | ΔV10은 Electron 잔여 행을 판정 단위 테스트 좌표로 옮겼다. 그때 좌표가 기록 자리를 실행하는지(실행 구간 규칙)는 확인하지 않았다. 구현자도 그 좌표가 등록 변이를 못 잡자 커밋되지 않은 스크립트로 red를 냈다. 비결정 관측(장기 작업 유무)에 기대는 좌표를 plan self-review·impl §10 대조가 왜 걸러내지 못했나? |

- 사실: verify 5 이행 8건이 한 라운드에 모두 닫혔고, 파일 단위 oracle로 단위 126행을 돌렸다. 같은 축(판정 조건 항마다 입력)의 새 이행은 0이다.
- 사실: D-30은 ΔV10이 새로 쓴 좌표에서 나왔다. verify 5는 같은 2자리를 “Electron 잔여”로 남겼다(`명시 이월`).
- 사실: 독립 축(⑥) 2축 — 확장 2 · 경계 1.
- 사실(원장): `review_metrics.py --handoff 0335` F = 7 · 2 · 1 · 7 · 10 · 1. verify 6은 종결 10 · 신규 1(`명시 이월`) · 권고 신호 0이다. `필수`는 3·6회 규칙에서만 나온다.

### 결론

- 상태: RETURN_TO_PLAN · verify 6회째. 라운드 6 → 7, 다음 주체 설계자(Claude). 리뷰 필수 — 다음 재구현 전에 `handoff-review`를 1회 수행한다.
- 다음 단계: 설계자가 D-30을 새 ΔV revision으로 정정해 `plan/READY`로 돌린다(출처: plan 내부 정합). verify 7의 ⑦ 범위는 그 diff와 EP-14 2자리다.
- 0331·0332 보류(D-005 “0335 먼저”)는 0335 PASS까지 그대로다.

# r6 판정 정정 — review round 56 (2026-12-01)

**판정: RETURN_TO_PLAN 그대로 · 리뷰 필요 여부 필수 → 불필요.** round 56이 3·6회째 의무 트리거를 지우고 리뷰 필요 여부를 원장 점수 판정(`review_metrics.py --judge`)으로 바꿨다. 발견·disposition·다음 주체(설계자)는 바뀌지 않는다.

| 묶음 | 원 판정 | 새 판정 | 근거 |
|---|---|---|---|
| 리뷰 필요 여부 | 필수 — verify 6회째 비PASS | 불필요 | `review_metrics.py --judge 0335` → `불필요 · F 10 → 1`(exit 0). 재개 0 · `검사 완료` 범위의 늦은 발견 0. D-30의 `직전 기록`은 `명시 이월`(기존 증거 재분류 — `c42c1756`에서 원장을 ID별 행으로 정정한 결과) |
| 판정 · D-30 | RETURN_TO_PLAN · PLAN_GAP | 같음 | 판정 의미 변경 없음 |

- 발동 당시 사실: 원장 F 10 → 1, 신규 1(D-30). 새로 실행한 것: `--judge` 1회. 발견 원장은 바뀌지 않아 정정 원장을 두지 않는다.
- 다음 의무: 설계자가 D-30을 새 ΔV로 정정한다. 재구현 전 review 의무는 없다.
- 검토할 질문(D-30 좌표가 자리를 실행하지 않음)은 round 56 분류 4에 B로 기록했고, 도구화는 보류했다.

## verify 7 — RETURN_TO_PLAN

**판정: RETURN_TO_PLAN.** r7은 D-30을 닫았다. 기록 2자리는 단위 실행 구간 안으로 옮겨졌고(P1·P2), 등록 변이 `scripts: []`는 단위와 `--frame-canary` 모두에서 red다. 막는 것은 둘이다. ① PLAN_GAP D-31: ΔV11 P4의 “4프레임 대기”로는 `--frame-canary`가 결정적이지 않다. CPU 부하에서 4회 중 3회 exit 1이었다. setTimeout 작업의 LoAF 항목이 4프레임 뒤에 도착하기 때문이다. ② BLOCKING D-32: P6 규칙 칸 “같은 모드”에 입력이 없다.

### 메타

| 항목 | 값 |
|---|---|
| 일자 | 2026-12-02 |
| 대상 커밋/range | ΔV11 `84f86f45` · r7 구현 `bd22cc0b`(판정 2파일 · probe 1 · 테스트 1 · 앱 코드 0). 변이·gate는 브랜치 HEAD `bd22cc0b`에서 실행 — PR 브랜치 해시, `origin/main` 조상 아님 |
| 구현 전 plan 기준 | ΔV11 `84f86f45`. r7 `plan.md` 변경은 `[구현자 기입] r7` 절 추가뿐 — `git diff 84f86f45..bd22cc0b -- plan.md` 삭제 줄 0 |
| V mode / 유효 V | `Baseline V` + `Delta V` / `V1 + ΔV1 … ΔV11` |
| 라운드 | 7 → 8 |
| 상태 | RETURN_TO_PLAN |
| 확장 창 | verify 7회째 — 창 밖(사용자 요구 변경 ΔV 없음). ΔV11 새 열거 항목(EP-14′ P1~P6 · B8·B9 · MD-14/VP-42)은 출처가 적혀 있다(plan 내부 정합 — D-30) |
| 독립 축(⑥) | 3축. ① 실행 부하 — CPU 4코어 바쁜 루프 아래 `--frame-canary` 4회(D-31) · 지연 수집 계측 3회(원인). ② P6 모드 교차 — `budget`을 다른 모드 행에서 찾기(D-32). ③ 판정 경계·종료 코드 — `≥` → `>` · `main` 오류 경로 2 · 첫 프레임만 보기 · `?? []` 대체 |
| 열거 sweep(⑦) | r7 diff + ΔV11 새 열거(P1~P6 규칙 칸 · 선택 적대 증거 6 · P4 “예산 행 뒤”). 구현자 spec 단위 41 + Electron 12를 같은 명세로 다시 돌렸다(기계 절차). 검증자 행 단위 7 + Electron 2를 더했다. **잔여 0** |
| 발견 분류 | PLAN_GAP 1(D-31 현재 결함 · 계약 정정 필요) · 이행 1(D-32) · 확장 3(창 밖) · 동치 5 · 비귀속 0 |
| 구현 주체·문맥 | 설계자(ΔV11) = 구현자(r7) = 검증자(Claude) |

### 0. 기준선 / plan validity

- r7 커밋의 plan 변경은 `[구현자 기입] r7`뿐이다. 규범 행 변경 0이라 ΔV11 원문으로 채점한다.
- §10 자리 재계수: ΔV11 검색 명령에 구현 뒤 술어를 더해 `site_census.mjs`로 돌렸다. 검색 47줄 · 운반 후보 28 · 미분류 0. 제외는 `check-right-panel.mjs:76-99`(판정부) · `probe.tsx:17-19`(import). 구현자 보고(47줄 · 미분류 0)와 같다.
- **PLAN_GAP D-31** — P4 규칙 칸은 카나리아 수집을 “4프레임 대기 → `take()`”로 고정한다. 운영 gate는 `--frame-canary` exit 0을 “결정적 — 필수”로 요구한다. 두 원문은 함께 성립하지 않는다(§1 D-31 표). 고치려면 대기 방식(두 항목이 모일 때까지 · 상한 시간)을 바꿔야 하는데, 그것은 규칙 칸 변경이다. 구현자가 고를 수 없으므로 PLAN_GAP이다.

### 1. 증거 재측정 — 고장 이력

- 하네스 `mutate.py`. 원복 확인 3회 모두 `모든 파일 원문 그대로`. 임시 계측 2회(지연 수집 · P4-ok 수동)는 `git checkout`으로 원복했다. 끝 `git status` = `verify-r7/` 외 0. spec·결과 [`verify-r7/`](verify-r7/).
- oracle: 단위 `node --test scripts/check-right-panel.test.mjs`(변이 전 12/12) · Electron `gate:xvfb-run -a node scripts/check-right-panel.mjs --frame-canary`(부하 없이 9/9 exit 0).

| 묶음 | 행 | red | green | 결과 파일 |
|---|---:|---:|---:|---|
| 구현자 단위 spec 재실행(⑦ · ② 재앵커 · ④ r6 EP14 5) | 41 | 39 | 2 | `sweep-unit2.rerun.tsv` |
| 검증자 단위(⑥ ② ③) | 7 | 2 | 5 | `unit.result.tsv` |
| ③ verify 6 `동치` 행 | 2 | 0 | 2 | `prior.result.tsv` |
| Electron(구현자 12 + 검증자 2) | 14 | 14 | 0 | `electron.result.tsv` |

- 검산: 64행 = red 55 + green 9.
- ② D-30 인용 변이: 원래 자리 코드가 `observations.mts`로 옮겨 가서 재앵커해 돌렸다. R1-C(`observe` 제거) · R2-C(`scripts: []`) · R3-C(`sourceURL`↔`sourceFunctionName`) Electron red, R1-U · R2-U · R3-U 단위 red. 그래서 **D-30은 닫혔다.**
- ④ r6 `잡음` 5행(EP14-judge·tasks·some·array·key) red · `red → green` 0.
- Electron P4-ok는 하네스 실행에서 red였지만 변이 때문이 아니다. 같은 변이를 손으로 2회 돌리니 exit 0이었다(`p4ok-*.out`). 하네스 실행의 red는 D-31 비결정성이다. 다른 Electron 13행은 변이가 카나리아 속성을 결정적으로 깨뜨려 red다(작업 제거·시각 0·행 제거 등).

green 9:

| ID | 자리 | 바꾼 내용 | 결과 | 분류 |
|---|---|---|---|---|
| V7-same-mode | `passesFrameCanary` `budget` | 같은 모드 행 → `result.records.find`(다른 모드 행) | 못 잡음 | **이행 D-32** — 규칙 칸 “`startedAt ≥ capturedAt`(같은 모드)” · “두 모드의 `long-task-observation` 행”. 테스트 입력은 두 모드의 `capturedAt`이 같다 |
| V7-ge-boundary | `passesFrameCanary` | `>=` → `>` | 못 잡음 | 확장 — 경계 입력은 P6 oracle 칸에 없다(EP-16 `≤`/`<` 경계와 같은 분류) |
| V7-main-3 | `main` | 바이너리 없음 `return 3` → `1` | 못 잡음 | 확장 — 오류 경로 종료 코드는 열거 밖(규칙은 판정 선택만) |
| V7-main-err | `main` | 실행 실패 `return 1` → `0` | 못 잡음 | 확장 — 같음 |
| V7-full-isarray | `passesRightPanel` 카나리아 항 | `Array.isArray && …` → `canaryAttributed(x ?? [])` | 동치 | 배열·`undefined`·`null` 결과가 같다 |
| P6-full-array | 같은 항(구현자 행) | `?? []` | 동치 | 구현자 분류 그대로 |
| V6-ep14-dur0 | `hasFrameAttribution` | `> 0` → `>= 0` | 못 잡음 | 확장 — 후보 표 기존 행(verify 6) |
| D14-gate · v4-R7-variant | `check-compositor-rules.mjs` | ③ | 동치 | verify 4·5 분류 그대로 — r7이 닿지 않은 파일 |

- red로 잡은 검증자 행: V7-flat-first(첫 프레임 스크립트만 → P5 외 fail 5) · V7-full-canary-rm(기본 판정의 카나리아 귀속 제거 → ‘P6 …’) · V7-move(카나리아를 예산 행 앞에도 실행 → `startedAt < capturedAt`) · V7-take-before-wait(대기 전에 `take()`).

**D-31 — `--frame-canary` 비결정**

| 조건 | 실행 | exit 1 | 빠진 항목 | 파일 |
|---|---:|---:|---|---|
| 부하 없음(순차) | 12(단독 9 · 하네스 기대 green 1 · 수동 2) | 1 | 하네스 P4-ok 실행 | `canary-1~9.out` · `p4ok-*.out` · `electron.result.tsv` |
| eslint·typecheck와 동시 | 1(기본 판정) | 1 | 일반 모드 setTimeout | `default.out` |
| CPU 4코어 바쁜 루프 | 4 | 3 | 8행 중 4행 setTimeout | `load-1~4.out` |
| 같은 부하 + 계측(4프레임 뒤 60프레임 + 1초 뒤 다시 `take()`) | 3 | 2 | 빠진 3행 모두 늦은 `take()`에서 setTimeout 항목 있음(시작 +135~138ms) | `diag-1~3.out` |

- 결론: 강제 작업은 실행된다. 항목은 귀속까지 맞다(늦은 `take()`에서 `TimerHandler:setTimeout` · `/probe.js`). 4프레임 대기가 항목 전달보다 짧을 뿐이다. ΔV11 설계 실측과 r7 6/6은 부하 없는 실행만 보았다.

### 2. V-pair closeout

| Pair | 결과 | 근거 |
|---|---|---|
| VP-42 MD-14 ↔ UT-14 | **PAIR_FAIL**(D-32) | P1 · P2 · P3 · P5 좌표 PASS(‘P1 …’ 2 · ‘P2 …’ · ‘P3 budgetFrames …’ · ‘P5 …’ — 각 sweep 행 red). P6는 “같은 모드” 입력이 없다 |
| R-13 · AT-13 / VP-13 (EP-14′) | **PLAN_GAP**(D-31) | P3·P4 배선·강제 작업 변이는 red다. gate 자체는 부하에서 비결정이다 |
| 그 밖 V1~ΔV10 pair | PASS | r7 diff가 닿지 않았다(`git diff --name-only 84f86f45..bd22cc0b -- app/src` 0). verify 6 §2 좌표 그대로 |
| VP-14 (AC14) | 사람 실기 대기 | Windows 설치본 |

- AC: ✅ 15 · ⚠️ 4(AC11 · AC13 · AC14 · AC15) · ❌ 0 = 19. 커밋 `bd22cc0b` `Criteria-Met: 15/19`와 같다. D-31은 AC가 아니라 VP-13 운영 gate다.

### 3. 현재 변경의 운영 gate

| Gate | 결과 | 관측 |
|---|---|---|
| 가드 6종 | PASS | append-only ok since v0.3.1 · doc-inventory ok · product-naming 2979파일·허용 7 · test-budgets 18 ok · ui-thread OK · compositor-rules `발견 4 · 허용 4항목` |
| `eslint ./src ./scripts`(`--fix` 없이) | PASS | 0 error · 19 warning |
| `npm run typecheck` | PASS | exit 0 |
| `node --test scripts/*.test.mjs` | PASS | `# tests 1297 · # pass 1297 · # fail 0` |
| `vitest run`(필터 없음) | PASS(기준선 분리) | 1,209파일 중 1 failed / 11,471케이스 중 8 failed — 전부 `claude-input.cli.integration.test.ts`(root CLI · 손대지 않은 파일 · verify 4~6과 같은 집합) |
| Electron `check-right-panel --frame-canary`(필수 · 결정적) | **비결정**(D-31) | 부하 없음 9/9 exit 0 · CPU 부하 1/4 exit 0 |
| Electron `check-right-panel` 기본(AC13 기록 · 비차단) | exit 1 | 원인은 AC13이 아니라 카나리아다 — 일반 모드 `frame-canary` 행 setTimeout 항목 없음(D-31). 예산 행 `durations []` 두 모드 |
| 작업 트리 | 변화 없음 | `git status` — `verify-r7/` 외 0 |

- `electron-vite build`·`smoke-*`는 돌리지 않았다. r7 diff에 `app/src` 변경이 0이다.

### 4. Repository operation checks

- INDEX 대상 커밋: ΔV11 `84f86f45` · r7 `bd22cc0b` 기입(`git cat-file -t` commit · `origin/main` 조상 아님 — 이전 좌표와 같은 PR 브랜치 상태).
- `[구현자 기입] r7` 7필드 모두 있다. 강제 지점 표 6행(P1~P6)은 §10 자리 전부를 담고 `남긴 곳`은 모두 `—`다.
- trailer: `bd22cc0b` → Agent·Handoff·Status(implemented)·Criteria-Met(15/19)·Criteria-Pending·Verified-By(pending)·Co-Authored-By·Claude-Session 파싱 확인.
- 구현 보고 사실 불일치 1(NON_BLOCKING). 보고는 Electron P4-ok를 green(동치)으로 적었고, 이번 하네스 실행은 red였다. 수동 2회는 green이었다. 결론(동치)은 같고, 차이는 D-31 비결정성 때문이다.

### 5. Finding disposition

| # | finding | 분류 · 근거 | disposition | 후속 |
|---|---|---|---|---|
| D-30 | verify 6 PLAN_GAP | plan 내부 불일치 | 닫힘 | ΔV11 P1~P6 · 인용 변이 재앵커 red(§1) |
| D-31 | `--frame-canary`가 결정적이지 않다. setTimeout LoAF 항목이 P4의 4프레임 대기 뒤에 도착한다 | 현재 결함(트리에서 재현) — 운영 gate “결정적 — 필수”와 P4 규칙 칸 “4프레임 대기”가 충돌. 계약 정정 필요 | PLAN_GAP | 설계자가 수집 조건(두 항목이 모일 때까지 + 상한)과 결정성 확인 방법(부하 실행 포함)을 정한다 |
| D-32 | P6 “같은 모드” 입력 없음 — V7-same-mode green | 이행 — 규칙 칸 분기 입력 공백 | BLOCKING | 모드마다 `capturedAt`이 다른 입력(다른 모드 행으로만 통과하는 경우) |
| — | 확장 3(V7-ge-boundary · V7-main-3 · V7-main-err) | 확장 · 창 밖 | NEXT_HANDOFF(확장) | INDEX 후보 표 1행 |
| — | 구현 보고 사실 불일치 1 | 기록 | NON_BLOCKING | §4 |

### 발견 원장 — verify 7

| ID | disposition | 직전 상태 | 이번 결과 | 직전 기록 | 증거 |
|---|---|---|---|---|---|
| D-30 | PLAN_GAP | 열림 | 닫힘 | — | 새 실행(인용 변이 재앵커 6 · sweep) |
| D-31 | PLAN_GAP | — | 열림 | — | 새 실행(부하 실행 4 · 계측 3 · 부하 없음 12) |
| D-32 | BLOCKING | — | 열림 | — | 새 실행(V7-same-mode) |

- F(7) = 2(D-31 · D-32). 둘 다 ΔV11이 새로 열거한 항목(P4 · P6)에서 나왔다 — 직전 기록 `—`.

### Review Signals

| 리뷰 필요 여부 | 근거 | 검토할 질문 |
|---|---|---|
| 필수 | `review_metrics.py --judge 0335` → `필수 · F 1 → 2 줄지 않음`(exit 3) | ΔV11은 “결정적” gate를 부하 없는 설계 턴 실측 1회로 정했고, r7은 같은 조건에서 6회를 돌려 결정성을 확인했다고 적었다. 시간 의존 oracle의 결정성을 plan self-review와 impl 자기검증이 어떤 조건(부하·반복 수)으로 확인해야 하는가? |

- 사실: D-30(좌표가 자리를 실행하지 않음)은 닫혔다. 새 발견 2건은 ΔV11이 새로 쓴 규칙 칸 P4·P6에서 나왔다.
- 사실: D-31은 독립 축 ①(실행 부하)에서, D-32는 ②(모드 교차)에서 나왔다. 독립 축 발견은 PLAN_GAP 1 · 이행 1 · 확장 3이다.
- 사실: 설계자 = 구현자 = 검증자(Claude)다. 부하 조건은 세 단계 모두 처음에 보지 않았고, 검증자도 eslint와 겹친 기본 실행이 우연히 실패하고서야 보았다.

### 결론

- 상태: RETURN_TO_PLAN · verify 7회째. 라운드 7 → 8, 다음 주체 설계자(Claude). 리뷰 필수 — 다음 재구현 전에 `handoff-review`를 1회 수행한다.
- 다음 단계: 설계자가 D-31을 새 ΔV revision으로 정정한다(출처: 현재 결함). 이어서 구현자가 D-31과 D-32를 닫는다. verify 8의 ⑦ 범위는 그 diff와 P4·P6다.
- 0331·0332 보류(D-005 “0335 먼저”)는 0335 PASS까지 그대로다.

# r7 판정 정정 — review round 57 (2026-12-02)

**판정: RETURN_TO_PLAN 그대로 · D-32 BLOCKING → NEXT_HANDOFF(확장).** round 57이 동결 뒤 정정 ΔV가 처음 쓴 분기·항에서 ⑦이 찾은 잠금 공백을 확장으로 바꿨다(`docs/handoff/AGENTS.md §판정 범위와 운영 gate`). D-31은 운영 gate 위반이라 그대로 막고, 다음 주체(설계자)도 그대로다.

| 묶음 | 원 판정 | 새 분류 | 근거 | disposition |
|---|---|---|---|---|
| D-32 P6 “같은 모드” 입력 없음 | 이행 · BLOCKING | 확장 | ΔV11은 verify 6 뒤(동결 뒤) PLAN_GAP 정정이고 P6 “(같은 모드)”는 ΔV11이 처음 쓴 항이다. 코드는 칸을 지킨다 — `check-right-panel.mjs:132-134`가 모드별 `rows`에서 `budget`을 찾는다. V7-same-mode `못 잡음`은 입력 공백이다. ΔV11 선택 적대 증거 6항에 이 항은 없다 | NEXT_HANDOFF(확장) |
| D-31 `--frame-canary` 비결정 | PLAN_GAP | 같음 | 운영 gate “결정적 — 필수” 위반 · 현재 결함(부하 3/4 실패 재현) — round 57 예외(운영 gate) | PLAN_GAP |
| 확장 3 · 동치 5 · D-30 닫힘 | — | 같음 | 판정 의미 변경 없음 | — |

- 발동 당시 사실: F 1 → 2(D-31 · D-32 신규). 기존 증거 재분류: D-32 1건. 새로 실행한 것: `review_metrics.py --judge 0335`(정정 원장) → `필수 · F 1 → 1 줄지 않음`(exit 3). 그 리뷰 의무는 이 round 57이 수행했다 — 다음 판정은 verify 8의 `--judge`다.
- 다음 의무(설계자, ΔV12): D-31을 round 57대로 닫는다 — 기존 P4 수집 조건을 고치거나 경계를 선언하고, 새 장치가 필요하면 사용자에게 묻는다. “결정적”으로 남기면 `repeat_under_load.sh` 부하 실측을 적는다. D-32는 후보 표로 가 의무가 없다.

### 발견 원장 — verify 7 정정(round 57)

| ID | disposition | 직전 상태 | 이번 결과 | 직전 기록 | 증거 |
|---|---|---|---|---|---|
| D-30 | PLAN_GAP | 열림 | 닫힘 | — | 새 실행(인용 변이 재앵커 6 · sweep) |
| D-31 | PLAN_GAP | — | 열림 | — | 새 실행(부하 실행 4 · 계측 3 · 부하 없음 12) |
| D-32 | NEXT_HANDOFF(확장) | — | 열림 | — | 기존 증거 재분류(round 57) |

- F(7) 정정 = 1(D-31).

## verify 8 — PASS (기계 범위)

**판정: PASS (기계 범위).** r8은 D-31을 닫았다. `--frame-canary` 결정성 gate는 부하 없이 5/5, 부하 아래 5/5다. 인용 변이(대기를 `waitFrames(4)`로 되돌림)는 부하 아래 1/5로 red다. 막는 발견은 0이다. 독립 축에서 나온 잠금 공백 2건은 ΔV12가 처음 쓴 분기라 확장(창 밖)으로 후보 표에 넘긴다. AC14(Windows 설치본 사람 실기)는 사람 몫으로 남는다.

### 메타

| 항목 | 값 |
|---|---|
| 일자 | 2026-12-02 |
| 대상 커밋/range | ΔV12 `17c2fa5b` · r8 구현 `46c86e81`(판정 1파일 · probe 1 · 테스트 1 · 앱 코드 0). 변이·gate는 브랜치 HEAD `46c86e81`에서 실행했다. PR 브랜치 해시이고 `origin/main` 조상은 아니다 |
| 구현 전 plan 기준 | ΔV12 `17c2fa5b`. r8 `plan.md` 변경은 `[구현자 기입] r8` 절 추가뿐이다 — `git diff 17c2fa5b..46c86e81 -- plan.md` 삭제 줄 0 |
| V mode / 유효 V | `Baseline V` + `Delta V` / `V1 + ΔV1 … ΔV12` |
| 라운드 | 8(PASS — 종료) |
| 상태 | PASS (기계 범위) — AC14 사람 실기 대기 |
| 확장 창 | verify 8회째 — 창 밖(사용자 요구 변경 ΔV 없음). ΔV12 새 열거 항목(P1′ · P4′ · B10 · B11)의 출처는 D-31(현재 결함)로 적혀 있다. round 57 ②에 따라 ΔV12가 처음 쓴 분기의 ⑦ 공백은 확장이다 |
| 독립 축(⑥) | 대기 길이·상한 관측 — 실행 시간을 재는 oracle로 변이 6행을 돌렸다(`V8-*`). 구현자 spec은 판정 exit만 보고 대기 시간은 보지 않는다 |
| 열거 sweep(⑦) | r8 diff + ΔV12 새 열거(P1′ 분기 3 · P4′ 분기 3 · 선택 적대 증거 3 · diff 자리 6). 구현자 spec 단위 49 + Electron 17을 같은 명세로 다시 돌렸다. 검증자 행은 단위 1 + Electron 6이다. **잔여 0** |
| 발견 분류 | 막는 발견 0 · 확장 2(창 밖) · 동치 5 · 기록 불일치 1(NON_BLOCKING) |
| 구현 주체·문맥 | 설계자(ΔV12) = 구현자(r8) = 검증자(Claude) |

### 0. 기준선 / plan validity

- r8 커밋의 plan 변경은 `[구현자 기입] r8` 절뿐이다. 규범 행 변경이 0이라 ΔV12 원문으로 채점한다.
- §10 자리 재계수: ΔV11 검색 명령(구현 뒤 술어)을 `site_census.mjs`로 돌렸다. 목록은 `check-right-panel.mjs:72,105-175` · `observations.mts:85-152` · `probe.tsx:63-95,383,500`, 제외는 `check-right-panel.mjs:76-99` · `probe.tsx:17-19`다. 결과는 **검색 48줄 · 운반 후보 29 · 미분류 0 · 목록만 0**이다. 구현자 보고(48 · 29 · 미분류 0)와 같다. 목록 줄 수 35↔39는 범위를 묶은 방식 차이다.
- plan validity: P1′·P4′의 규칙 칸 분기(3·3)마다 oracle 칸이 있다. 운영 gate는 `repeat_under_load.sh`로 바뀌었다. PLAN_GAP 0.

### 1. 증거 재측정 — 고장 이력

- 하네스 `mutate.py --cwd app`(저장소 루트에서 실행). 원복 확인 5회 모두 `모든 파일 원문 그대로`. 끝 `git status` = `verify-r8/` 외 0. spec·결과 [`verify-r8/`](verify-r8/).
- oracle: 단위 `node --test scripts/check-right-panel.test.mjs` · Electron `gate:xvfb-run -a node scripts/check-right-panel.mjs --frame-canary` · 결정성 `gate:repeat_under_load.sh -n 5`.

| 묶음 | 행 | red | green | SKIP | 결과 파일 |
|---|---:|---:|---:|---:|---|
| 단위 — 구현자 r8 3 · r7 spec 41(④) · verify 7 잡음 2(④) · ③ 4 | 50 | 43 | 5 | 2 | `unit.result.tsv` · `unit2.result.tsv` |
| Electron — 구현자 17(① · ⑦ · ④ 재앵커) · 검증자 V8-bound-inf | 18 | 15 | 3 | 0 | `electron.result.tsv` |
| Electron 검증자(⑥ · ⑦ diff 자리) | 5 | 4 | 1 | 0 | `electron2.result.tsv` · `t-*.ms` |
| 인용 변이 R-P4′-revert(D-31 · `repeat_under_load.sh -n 5`) | 1 | 1 | 0 | 0 | `revert.result.tsv` · `revert/` |

- 검산: 74행 = red 63 + green 9 + SKIP 2(r7 P1-order·P1-queue — 원문이 없어 재앵커 P1-order′·P1-queue′로 돌렸다). 단위 50 = 49(`unit.jsonl`) + 1(`unit2.jsonl`, V8-ret-empty).
- ①② 등록·인용 변이: R-P1′ 단위 red · R-P4′-zero Electron red · R-P4′-revert는 **부하 없음 4/5 · 부하 1/5**로 red다(빠진 실행은 모두 한 모드 카나리아에 `TimerHandler:setTimeout` 없음 — `revert/*.out`). 그래서 **D-31은 닫혔다.**
- ④ r7 단위 잡음 37행과 verify 7 Electron 잡음 11행 모두 red다. `red → green`은 0이다.
- ⑦ P1′: 보관(P1-queue′) · 순서(P1-order′ — 형제 맞바꿈 ⑤) · 이후 콜백(P1-seen) · diff 자리 `return frameRecords(seen)`(V8-ret-empty) 모두 red다.
- ⑦ P4′: 기록 = 멈춘 뒤 `take()`(P4′-record) · diff 자리 `tasksDone`(V8-tasksDone-0) · `await frame()`(V8-no-frame — 두 모드 항목 0) 모두 red다. 귀속 멈춤과 상한 값은 아래 확장 2행이다.

green 9:

| ID | 자리 | 바꾼 내용 | 결과 | 분류 |
|---|---|---|---|---|
| P4′-break · V8-break-timed | `probe.tsx:84` | `if (canaryAttributed(take())) break` → `take()` | 못 잡음 | **확장 D-33a** — 규칙 칸 “참이면 멈추고”. 판정과 기록(두 모드 항목 2)은 같다. 실행은 49.6s → 53.3s로 늘었다(모드마다 2000ms 대기). 구현자는 `동치`로 적었지만 대기 길이가 달라 동치가 아니다. ΔV12가 처음 쓴 분기라 round 57 ②의 확장이다 |
| V8-bound-inf | `probe.tsx:82` | `< 2000` → `< 600000` | 못 잡음 | **확장 D-33b** — 규칙 칸 “2000ms가 지나도 참이 아니면 멈춘다”. 정상 실행에서는 귀속이 먼저 참이 된다. 상한 분기 oracle R4는 exit 1만 본다 — R4+상한 20000(V8-R4-bound20s)도 exit 1이고 실행이 52.8s → 89.2s로 늘 뿐이다 |
| P4-ok | `probe.tsx` `ok` | probe `ok` 고정 | 동치 | verify 7 분류 그대로 — node 판정이 `canaryAttributed`를 다시 계산한다 |
| P6-full-array · V7-full-isarray | `passesRightPanel` 카나리아 항 | `Array.isArray` 제거 · `?? []` | 동치 | verify 7 분류 그대로(③) |
| D14-gate · v4-R7-variant | `check-compositor-rules.mjs` | ③ | 동치 | verify 4·5 분류 그대로 — r8이 닿지 않은 파일 |
| V6-ep14-dur0 | `hasFrameAttribution` | `> 0` → `>= 0` | 못 잡음 | 확장 — 후보 표 기존 행(verify 6). 구현자 spec에 들어 있어 같이 돌렸다 |

### 2. V-pair closeout

| Pair | 결과 | 근거 |
|---|---|---|
| VP-42 MD-14 ↔ UT-14 (P1′ · P2 · P3 · P5 · P6) | PASS | ‘P1′ take keeps drained entries across calls’(입력 `[10,20]` → `[10,20]` → `[10,20,30]`) · R-P1′·P1-queue′·P1-order′·V8-ret-empty red · P2·P3·P5·P6 좌표는 r7 sweep 행 red |
| R-13 · AT-13 / VP-13 (EP-14″ P4′) | PASS | 결정성 gate 부하 없음 5/5 · 부하 5/5 · 상한 분기 R4 red(exit 1 · 52.8s) · 기록 P4′-record red · 선택 적대 증거 3 red. 귀속 멈춤·상한 값 잠금 공백은 확장(D-33) |
| 그 밖 V1~ΔV11 pair | PASS | r8 diff가 `app/src`에 닿지 않았다(`git diff --name-only 17c2fa5b..46c86e81 -- app/src` 0). verify 6·7 §2 좌표 그대로 |
| VP-14 (AC14) | 사람 실기 대기 | Windows 설치본 — plan §7의 유일한 사람 실기 항목 |

- AC: ✅ 15 · ⚠️ 4(AC11 · AC13 · AC14 · AC15) · ❌ 0 = 19. 커밋 `46c86e81` `Criteria-Met: 15/19`와 같다. 이번 기본 `check-right-panel`은 exit 0이고 예산 행은 두 모드 모두 `durations []`다. AC13은 D-008에 따라 ⚠️(0건은 완료 조건 아님)로 그대로 둔다.

### 3. 현재 변경의 운영 gate

| Gate | 결과 | 관측 |
|---|---|---|
| 가드 6종 | PASS | append-only ok since v0.3.1 · doc-inventory ok · product-naming 2980파일·허용 7 · test-budgets 18 ok · ui-thread OK · compositor-rules `발견 4 · 허용 4항목` |
| `eslint ./src ./scripts`(`--fix` 없이) | PASS | 0 error · 19 warning |
| `npm run typecheck` | PASS | exit 0 |
| `node --test scripts/*.test.mjs` | PASS | `# tests 1298 · # pass 1298 · # fail 0` |
| `vitest run`(필터 없음) | PASS(기준선 분리) | 1,209파일 중 1 failed / 11,471케이스 중 8 failed — 전부 `claude-input.cli.integration.test.ts`(root CLI · 손대지 않은 파일 · verify 4~7과 같은 집합) |
| **`repeat_under_load.sh -n 5 -- xvfb-run -a node scripts/check-right-panel.mjs --frame-canary`**(필수 · 결정적) | **PASS** | `결과 idle 5/5 · load 5/5 (바쁜 루프 4개)` · 실행 49~59s |
| Electron `check-right-panel` 기본(AC13 기록 · 비차단) | exit 0 | 카나리아 두 모드 귀속 참 · 예산 행 `durations []` |
| 작업 트리 | 변화 없음 | `git status` — `verify-r8/` 외 0 |

- 무거운 gate는 순차로 돌렸다. `electron-vite build`·`smoke-*`는 돌리지 않았다. r8 diff에 `app/src` 변경이 0이다.

### 4. Repository operation checks

- INDEX 대상 커밋: ΔV12 `17c2fa5b` · r8 `46c86e81`을 기입했다(`git cat-file -t` commit · `origin/main` 조상 아님 — 이전 좌표와 같은 PR 브랜치 상태).
- `[구현자 기입] r8` 7필드가 모두 있다. 강제 지점 표는 P1′ · P4′ · P2/P3/P5/P6 행으로 §10 자리 전부를 담고, `남긴 곳`은 모두 `—`다.
- trailer: `46c86e81` → Agent·Handoff·Status(implemented)·Criteria-Met(15/19)·Criteria-Pending·Verified-By(pending)·Co-Authored-By·Claude-Session 파싱 확인. `17c2fa5b` → Status(designed) 파싱 확인.
- 기록 불일치 1(NON_BLOCKING): 구현자는 P4′-break를 `동치`로 적었고, 이번 관측은 대기 길이가 달라 확장(D-33a)이다. 판정에는 영향이 없다.

### 5. Finding disposition

| # | finding | 분류 · 근거 | disposition | 후속 |
|---|---|---|---|---|
| D-31 | verify 7 PLAN_GAP — `--frame-canary` 비결정 | 현재 결함 | 닫힘 | 결정성 gate 5/5 · 5/5 · 인용 변이 부하 1/5 red(§1) |
| D-32 | P6 “같은 모드” 입력 없음 | 확장(round 57 정정) | NEXT_HANDOFF(확장) | 후보 표 기존 행 그대로 |
| D-33 | P4′ 귀속 멈춤(a) · 상한 2000 값(b)의 잠금 공백 — 판정 exit만 보는 oracle이 대기 길이를 보지 않는다 | 확장 — ΔV12가 처음 쓴 분기(round 57 ②). 코드는 칸을 지킨다(t-r4 52.8s = 모드마다 약 2s에서 멈춤) | NEXT_HANDOFF(확장) | INDEX 후보 표 1행 |
| — | 기록 불일치 1 | 기록 | NON_BLOCKING | §4 |

### 발견 원장 — verify 8

| ID | disposition | 직전 상태 | 이번 결과 | 직전 기록 | 증거 |
|---|---|---|---|---|---|
| D-31 | PLAN_GAP | 열림 | 닫힘 | — | 새 실행(결정성 gate 10 · 인용 변이 10) |
| D-32 | NEXT_HANDOFF(확장) | 열림 | 열림 | — | 기존 증거 재분류(round 57 — 후보 표) |
| D-33 | NEXT_HANDOFF(확장) | — | 열림 | — | 새 실행(V8-break-timed · V8-bound-inf · V8-R4-bound20s) |

- F(8) = 0.

### Review Signals

| 리뷰 필요 여부 | 근거 | 검토할 질문 |
|---|---|---|
| 불필요 | `review_metrics.py --judge 0335` → `불필요 · F(verify 8) = 0`(exit 0) | — |

- 사실: D-31은 round 57 ③(부하 반복 실측)을 설계·구현·검증 세 단계가 같은 도구로 따른 첫 라운드에 닫혔다. 인용 변이는 이번에 부하 없음에서도 4/5로 실패했다.
- 사실: 독립 축(대기 길이 관측)에서 확장 2건이 나왔다. 둘 다 판정 exit만 보는 oracle이 시간 분기를 보지 못하는 같은 형태다.
- 사실: 설계자 = 구현자 = 검증자(Claude)다. 첫 실행에서 하네스 작업 디렉토리를 잘못 줘 변이가 돌지 않았고, 저장소 루트에서 다시 돌렸다.

### 결론

- 상태: PASS (기계 범위) · verify 8회째. 다음 주체는 사람이다(AC14 Windows 설치본 실기). 보드 행은 다른 기계 범위 PASS 행처럼 실기 뒤 archive로 옮긴다.
- 0331·0332 보류(D-005 “0335 먼저”)의 조건은 0335 PASS로 충족됐다. 두 handoff는 설계자(Claude) 차례로 돌아간다.
