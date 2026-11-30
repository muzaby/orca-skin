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
