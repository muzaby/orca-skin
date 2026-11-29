# Verify — 0331-transcript-feedback-followup

> 검증 절차는 [`handoff-verify/SKILL.md`](../../../.agents/skills/handoff-verify/SKILL.md), 협업/상태 머신은 [`docs/handoff/AGENTS.md`](../AGENTS.md).

## verify 1 — RETURN_TO_PLAN

**판정: RETURN_TO_PLAN.** PLAN_GAP 3건(§10 자리 1건이 production 경로 밖 · 창 안 확장 후보 2건)이 있어 설계자가 먼저다. 막는 결함 3건도 함께 남는다 — 이행 결함 2(VP-14 하한 검사 항 · EP-1 ⑧ OpenCode text 행)와 현재 결함 1(D-034 보이는 글 판정이 렌더되는 글을 숨김). ⑦ 열거 전수는 끝내지 못했고 잔여를 §4에 적었다.

## 메타

| 항목 | 값 |
|---|---|
| slug | `0331-transcript-feedback-followup` |
| 검증자 | Claude Code |
| 일자 | 2026-11-29 |
| 대상 커밋/range | `18b5d5f..3c6bc597`(V1 기준 → ΔV9 설계 HEAD). r1.5 `99fb033c` · r1.6 Codex `a9b1f7cd`·`0e8f39d2`·`da382c79`·`fc876608`·`598a4552`·`24335edb` + Claude `bba95fe5`·`05ee196d`. 모두 PR 브랜치 해시 — `origin/main` 조상 아님(미병합) |
| 구현 전 plan 기준 | V1 `80068fe2` · ΔV3 `7283b7b3` · ΔV4 `4fbe492c` · ΔV5 `fb896c16` · ΔV6 `cbf3b820` · ΔV7 `6b395ba5`·`66dc7b41` · ΔV8 `6649040c` · §23-G `0377902e` · ΔV9 `3c6bc597` |
| V mode / 유효 V | `Delta V` / V1 + ΔV1 … ΔV9 |
| 라운드 | 1 → 2 |
| 상태 | RETURN_TO_PLAN |
| 확장 창 | verify 1회째 — 창 안. ΔV6·ΔV7·ΔV9(사용자 요구 변경)의 NEW·CHANGED 노드도 창 안 |
| 독립 축(⑥) | 3축 — I-1 레인 로그 억제 키의 `kind` 항 · I-2 같은 키의 `event` 항 · I-3 보이는 글 판정에 CommonMark상 정의가 아닌 `[…]:` 줄 입력. 발견 2건(I-1 확장 · I-3 현재) |
| 열거 sweep(⑦) | 1회째 전수 대상. 이번 실행 31변이(①등록 변이 + ⑦ 표본) — 못 잡음 8. **전수 잔여 남음**(§4 잔여 표) → 다음 verify ⑦ 범위로 넘어감 |
| 발견 분류 | 이행 2 · 현재 1 · plan 내부 불일치 1 · 확장 2(막음 — 창 안 PLAN_GAP) · 경계 1 · 비귀속 1 |
| 리뷰 필요 여부 | 권고 — §14 |
| 구현 주체·문맥 | 설계자(V1·ΔV3·ΔV4·ΔV6~ΔV9) = 검증자(Claude). plan validity는 자기 설계 감사다. 구현은 Codex(r1~r1.4·r1.6 일부)와 Claude(r1.5·r1.6 마무리) |

## 0. 기준선 / plan 변경 확인

- 구현 커밋이 `plan.md`를 바꿨다 — 메타 `상태` 행과 `[구현자 기입]`만 바꿨다(`f7992ec9`·`c052c301` 등의 `@@ -11` 행은 `상태` 한 줄). Decision·AC·V·§10 규범 행 변경은 모두 `Status: designed` 커밋이다(위 기준 목록 — 설계·구현 커밋 분리 성립).
- 기준선이 diff로 성립한다 — 설계 커밋과 구현 커밋이 따로 있다.
- Decision Ledger 변경: D-011 → D-033(사용자 실측 결정) · D-036(사용자 결정 2026-11-29)은 사용자 승인 SUPERSEDE다. 무단 변경 없음.
- AC 변경: AC10″ Work 수치 16 → 14.5(§23-G — D-033 쪽 정정, 설계 커밋 `0377902e`) · AC14′ → AC14″(ΔV9). 채점 기준은 현재 plan 원문이다.
- 창 밖 ΔV 새 열거 항목: 해당 없음(verify 1회째).

### Plan validity

| 검사 | 판정 | 근거 |
|---|---|---|
| Delta V mode·상속 기준 | 유효 | 메타 `유효 V` · 각 ΔV 절의 기준 V·트리 |
| NEW/CHANGED node ↔ 같은 레벨 REQUIRED pair | 유효 | §23-D · §24-C · §25-C · §26-C 표 |
| 영향받은 INHERITED ↔ REGRESSION pair | 유효 | VP-57·59·63·65 |
| §10 자리 목록 | **PLAN_GAP 1** | EP-1 ⑧ 2항 `projection.ts:38`은 테스트 전용 함수 `projectTimeline` 안이다 — `rg -n "projectTimeline\b" src/renderer/src`의 production 호출 0(18b5d5f에서도 0). production live 판정은 `chatStore.ts:3589` `useHasLiveText` → OpenCode `Timeline.tsx:76`이 운반한다(D-1) |
| `SUPERSEDED` pair 이관 | 유효 | VP-10→48 · VP-22→54 · VP-29′·43·58→66(§26-C 폐기 근거 포함) |
| 운영 gate | 유효 | §7-A + §23-F |

## 1. Product & UX / ACTIVE Decision 요약

| Decision | 기대 결과 | 실제 production path · 이번 관측 |
|---|---|---|
| D-002·D-003·D-034 | 보이지 않는 글은 묶음을 가르지 않고 메모·점·세그먼트를 만들지 않는다. 렌더되는 글은 사라지지 않는다 | `parts.ts:117` `hasSegmentText` → `visibleText.ts` · **I-3: 렌더되는 글 5형태가 사라진다(D-3)** |
| D-006·D-016·D-022 | 머리 도달 자동 조회 · 당김 | `historyPull.ts:6` `headInView` · Electron 이력 390/390 |
| D-007·D-017 | 앞삽입 중 글줄 ≤ 1px | Electron `maximumShift` 단위·앵커 시나리오 최대 0.47px |
| D-008 | 5턴 단위 · `withinUnit` 커서 하한 | `history-index-queries.ts:131` `unitFloor` · `history-page.ts:110` 하한 검사 · **V1-14: `floor < lower` 항 미잠금(D-2)** |
| D-029·D-033 | 빈 행 0 · 0324 이전 간격 | `--layout` `errorRunMixed` 다섯 간격 167.171875 동일 · `toolSpacing` 8·8·8 · `workDot` 14.5 |
| D-030·D-031·D-032 | 세대·워커 교체 재시작 · 레인 회복 | `deferredBody.ts:131` · `laneRecovery.ts` · `workerRecovery` `restored:true` |
| D-035 | dev 워커 DOM 없는 해석 | `electron.vite.config.ts:55` alias · `node --test` |
| D-036 | 50ms는 관측만 | §9 `--perf` + 판정 도구 |

## 2. 구현 결과 비판적 검토 — AC 전에

| 질문 | 판정 | 근거/후속 |
|---|---|---|
| Product/UX의 A가 아닌 B | **어긋남 1** | D-034는 "링크 참조 정의 줄"을 빼라 했으나 `LINK_DEFINITION`(`visibleText.ts:17`)은 정의가 아닌 줄도 받는다 — 빈 레이블 `[ ]:`·`[a[b]:`·이스케이프 `[a\]:`·탭 레이블·999자 초과 레이블(D-3) |
| false success | 없음(관측 범위) | 본문 실패는 사유별 오류 문구(`deferredBody.ts:88~93`) |
| partial failure 잔여 | 정상 | 조립 중단 시 `finally`가 워커 스트림을 해제(`deferredBody.ts:182~188`) |
| 출력/요청 상한 | 유지 | 재시작 상한 2(`:190`) · 레인 대기 60초 상한(`laneRecovery.ts:4`) |

## 3. 역방향 탐색

`bash .agents/skills/handoff-verify/scripts/scan-surface.sh c052c301..HEAD` — 테스트 전용 후보 17.

| 후보 | 판정 | 근거 |
|---|---|---|
| `createHistoryBodyDecoder` · `ComputeCancelled` | 정상 | 같은 파일 production 사용(`historyBody.ts:12` · `client.ts:452`·`:506`) |
| 타입 export(`ClaudeActivityBlock` 등 13) | 정상 | 타입 전용 |
| `projectTimeline`(OpenCode) | 테스트 전용 — 기존 | 18b5d5f부터 production 호출 0. §10 EP-1 ⑧ 2항이 이 안을 가리킨다 → D-1 |
| `hasSegmentText`의 새 소비처 5줄 | 목록 밖 운반 | 18b5d5f 이후 추가: `blockKeys.ts:124`·`:132` · `claudeBlocks.ts:209`·`:287`·`:288` · `openCodeBlocks.ts:307` · `parts.ts:51`. EP-1 목록(8자리)은 18b5d5f 검색으로 고정됐다 → D-4 |

## 4. 증거 재계수

- 이전 verify 없음 — ③(직전 못 잡음·동치) · ④(직전 잡음) 해당 없음.
- 자기보고 대조: r1.3 보고가 "EP 1~17 자리 135 중 전수 대조 0/135"라고 적었고(§[구현자 기입] 잠금 r1.4 이전 표 아래), r1.4·r1.6은 그 EP를 다시 sweep하지 않았다. r1.6 sweep 111은 ΔV6 항목, r1.5 20은 ΔV7·ΔV8 항목이다. 따라서 V1~ΔV5 열거 항목의 ⑦은 이번 verify가 처음 돈다.
- 하네스: `python3 .agents/skills/handoff-verify/scripts/mutate.py <spec> --cwd app` 4 spec(A 12 · B 18 · D 재실행 11 · C 행동 탐침 2). 매회 "원복 확인: 모든 파일 원문 그대로" · 끝에 `git status` 깨끗.
- `못 잡음`은 좁은 스위트에서 나온 뒤 넓은 스위트로 다시 돌렸다(`F` 접미 — `vitest run src/renderer/src/features/chat` 3,488케이스 · 이력 806케이스).

**고장 이력**

| ID | `파일:줄` | 종류 | 바꾼 내용 | 범위 | 결과 | 잡은 테스트 / 근거 | 하한 | 분류 |
|---|---|---|---|---|---|---|---|---|
| V1-17 | `features/chat/lib/parts.ts:162` | 제거 | 이어붙임 분기 `‖ (previous text ∧ length>0)` 삭제 | EP-1 11파일 221 | 잡음 | 2 failed(`parts.test.ts` 이어붙임) | ① VP-17 | — |
| V7-1a | `parts.ts:162` | 제거 | `∧ part.text.length > 0` 삭제 | 같음 | 동치 | 빈 text는 `extendSegment`의 `tail.text += ''`로 변화 없음(`parts.ts:147`) · 221 green | ⑦ EP-1 ④ | — |
| V7-1b | `lib/segmentCache.ts:190` | 고정값 | 증분 병합 조건 `false` | 같음 | 잡음 | 29 failed | ⑦ EP-1 ⑥ | — |
| V7-1c | `parts.ts:51` `hasPartsText` | 다른 값 | `hasSegmentText` → `length > 0` | chat 3,488 | 잡음 | 3 failed(좁은 스위트에선 green) | 재량(목록 밖) | — |
| V7-1d | `store/chatStore.ts:3589` | 다른 값 | live 판정 → `length > 0` | EP-1 221 | 잡음 | 1 failed(`chatStore.liveSelectors.test.ts`) | ⑦ EP-1 ⑦ | — |
| V7-1e | `opencode/transcript/projection.ts:38` | 다른 값 | `liveText` → `length > 0` | chat 3,488 | **못 잡음** | 함수가 테스트 전용 — production 무관 | ⑦ EP-1 ⑧ 2항 | plan 내부 불일치(D-1) |
| V7-1f | `opencode/transcript/openCodeBlocks.ts:305` | 다른 값 | text 행 판정 `hasSegmentText` → `length > 0` | chat 3,488 | **못 잡음** | 공백·보이지 않는 text가 `firstText`(`:386` `lastTextOwner`)와 `firstCopyable`(`:387` `copyable`)을 세운다 | ⑦ EP-1 ⑧ 1항(18b5d5f `:296`) | **이행(D-2)** |
| V7-1g | `lib/transcript/blockKeys.ts:124` | 다른 값 | 조건을 `if (text)`로 | chat 3,488 | **못 잡음** | — | 재량(목록 밖 운반) | 확장(D-4) |
| V7-1h | `claude/transcript/claudeBlocks.ts:209` | 다른 값 | `firstText` 판정 → `length > 0` | chat 3,488 | **못 잡음** | — | 재량(목록 밖) | 확장(D-4) |
| V7-1i | `claudeBlocks.ts:287` | 고정값 | 보이지 않는 text 건너뜀 항 `false` | chat 3,488 | **못 잡음** | — | 재량(목록 밖) | 확장(D-4) |
| V7-1j | `blockKeys.ts:132` | 고정값 | reasoning 제외 항 `true` | EP-1 221 | 잡음 | 1 failed | 재량(목록 밖) | — |
| V7-1k | `openCodeBlocks.ts:307` | 제거 | `firstCopyable`의 `hasSegmentText` 항 삭제 | chat 3,488 | **못 잡음** | — | 재량(목록 밖 — 18b5d5f는 `p.text.trim()`) | 확장(D-4) |
| V1-05 | `lib/transcript/historyPull.ts:6` | 뒤집기 | `top <= head` → `<` | `historyPull`·`TranscriptViewport.history` | 잡음 | 1 failed | ① VP-05 | — |
| V1-07 | `main/infra/db/history-index-queries.ts:136` | 고정값 | 단위 반복 `i < 1`(1턴 회귀) | 이력 72 | 잡음 | 10 failed(`turn-page.db.test.ts`) | ① VP-07 | — |
| V1-14 | `main/features/history/history-page.ts:110` | 제거 | `floor < lower ‖` 항 삭제 | 이력 806 | **못 잡음** | 위조 커서 테스트(`history-port.integration.test.ts:220`)는 `ordinal + 1`(위쪽)만 위조한다 — 아래쪽 하한 위조 입력 0 | ① VP-14 · ⑦ EP-7 ④ 하한 검사 | **이행(D-2)** |
| V1-14w | 같은 자리 | 제거 | 검사 블록 전체 삭제 | 이력 806 | 잡음 | 1 failed | ① VP-14(넓은 변이) | — |
| V1-11 | `features/chat/lib/toolMeta.ts:195` | 빈 값 | Write `after: ''` | `toolMeta`·`ToolCard.interaction` | 잡음 | 4 failed | ① VP-11 | — |
| V6-45 | `lib/transcript/deferredBody.ts:131` | 고정값 | 세대 변경 재시작 `false` | `deferredBody`·`TranscriptViewport.body` 34 | 잡음 | 4 failed | ① VP-45 | — |
| V6-45b | `deferredBody.ts:160` | 제거 | `worker-replaced → break` 삭제 | 같음 | 잡음 | 4 failed | ⑦ EP-22 ④ | — |
| V6-45c | `deferredBody.ts:190` | 다른 값 | 상한 `attempt === 3` | 같음 | 잡음 | 3 failed | ⑦ EP-21 창 조립 | — |
| V6-45d | `deferredBody.ts:145` | 고정값 | `done` 대조 항 `false` | renderer transcript·shared 1,196 | 동치 | 전송층이 먼저 거부한다 — `session-load.ts:169` 같은 식 | ⑦ EP-21 | — |
| V6-46 | `store/chatStore.ts:2997` | 호출 대체 | 응답 세대 ≠ 창 세대면 실패(옛 비교 복원) | 이력 72 | 잡음 | 2 failed | ① VP-46 | — |
| V6-47 | `shared/compute/laneRecovery.ts:90` | 제거 | `recoveryEpoch++` | `client`·`client.documents`·`CodeBlock.compute` 80 | 잡음 | 6 failed | ① VP-47(단위) | — |
| V6-55 | `laneRecovery.ts:4` | 다른 값 | 대기 `[2s, 2s, 60s]` | 같음 | 잡음 | 1 failed | ① VP-55 | — |
| I-1 | `laneRecovery.ts:104` | 제거 | 억제 키의 `kind` 항 | renderer shared 832 | **못 잡음** | — | ⑥ | 확장(D-5) |
| I-2 | `laneRecovery.ts:103` | 제거 | 억제 키의 `event` 항 | 같음 80 | 잡음 | 25 failed | ⑥ | — |
| V7-61a | `shared/markdown/visibleText.ts:8` | 제거 | `\p{Cf}` 항 | `visibleText`·`workActivity`·`parts`·`WorkActivity.render` 105 | 잡음 | 10 failed | ① VP-61 | — |
| V7-61b | `visibleText.ts:27` | 제거 | 엔티티 치환 | 같음 | 잡음 | 9 failed | ① VP-61 | — |
| V7-61c | `visibleText.ts:28` | 제거 | 정의 줄 항 | 같음 | 잡음 | 5 failed | ① VP-61 | — |
| V7-62 | `components/markdown/MarkdownDocument.tsx:307` | 고정값 | 레이아웃 대기 원문 `false` | `WorkActivity.interaction` 14 | 잡음 | 1 failed | ① VP-62 | — |
| V8-64 | `electron.vite.config.ts:55` | 다른 값 | alias 키 이름 바꿈 | `node --test scripts/markdown-worker-build.test.mjs` | 잡음 | 2 failed(serve·build) | ① VP-64 | — |

- 검산: 시도 31 = 잡음 21 · 못 잡음 8 · 동치 2. 못 잡음 8의 분류: 이행 2(V7-1f · V1-14) · plan 내부 불일치 1(V7-1e) · 확장 5(V7-1g·h·i·k · I-1).
- 행동 탐침(변이 아님, spec C): I-3a `workActivity.test.ts`에 `[ ]: x`·`[a[b]: x`·`[a\]: x` 메모가 `noteCount 1`이라는 단언을 붙이면 3 failed · I-3b `parts.test.ts`에 같은 세 text가 세그먼트 1개라는 단언을 붙이면 3 failed. production 렌더러(`remark-parse`+`remark-gfm`+`remark-rehype`)는 다섯 입력 모두 글자를 출력한다(`[ ]: x` → "[ ]: x" 등) — D-3.
- `잡음`의 실패 이유: 각 red의 첫 실패 테스트가 그 변이의 실수를 단언하는 케이스임을 출력에서 확인했다. 상태를 공유하는 좌표는 없다(단위 스위트).
- 형제 슬롯 맞바꿈(⑤): 이번 실행 0 — 잔여.

### ⑦ 전수 잔여 (다음 verify로 넘어감)

| 열거 묶음 | 항목 | 이번에 돌림 | 잔여 |
|---|---|---|---|
| EP-1 (§10) | 8자리 | ④⑥⑦⑧(2항) | ①②③⑤ |
| EP-2·EP-3·EP-4·EP-6·EP-8·EP-9·EP-10·EP-12·EP-13′·EP-14′·EP-15·EP-16·EP-17 | §10·§10-A·§20-G·§21-F 자리 전부 | 0 | 전부 |
| EP-5 | 5자리 | 판정 함수 1 | 휠·키·`onScroll`·정착 4 |
| EP-7 | 12자리 | ②(`unitFloor`) · ④(하한) | 나머지 10 |
| EP-11 | 5자리 | ① Write | ②~⑤ |
| EP-18 · EP-19 | `evidence/site-inventory.json` 오류 9검색·본문 11검색의 적용 줄 | 0 | 전부 |
| EP-20 · EP-10′ | 10 · 5자리 | 0 | 전부 |
| EP-21 · EP-22 | 15 · 4자리 + 규칙 칸 분기 | 창 조립 3 · `worker-replaced` 1 · `done` 1 | 나머지 |
| EP-23 | 레인 9 + 8분기 · 소비처 14 | 회복 회차 · 대기 상수 | 나머지 레인 · 소비처 14(VP-52 등록 변이 포함) |
| EP-24 · EP-25 · EP-26 | 7 · 3 · 4자리 | ① 3항 · ⑦ · alias | ②~⑥ · 해석 대상·`worker.plugins` · EP-26 전부 |
| 등록 변이(①) 미실행 | VP-03 · VP-06·06″(rAF) · VP-09′ · VP-18 · VP-20 · VP-28′ · VP-30 · VP-34 · VP-44(Electron) · VP-47(Electron) · VP-52(14) · VP-66 (a)(b) | 0 | 전부 |

## 5. V-pair closeout

결과 어휘 밖의 "미판정"을 쓴 행은 이번 verify가 ⑦ 잔여로 그 pair를 독립 판정하지 못했다는 뜻이다 — PASS로 세지 않는다.

| Pair | 레벨 | 결과 | 근거 |
|---|---|---|---|
| VP-61 (MD-01′ ↔ UT-01′) | UT | **PAIR_FAIL** (root) | D-3 — 정의가 아닌 `[…]:` 줄을 정의로 판정 |
| VP-17 (MD-01 ↔ UT-01) | UT | **PAIR_FAIL** (root) | V7-1f — EP-1 ⑧ 1항을 잠그는 좌표 없음 |
| VP-14 (AR-01 ↔ IT-01) | IT | **PAIR_FAIL** (root) | V1-14 — 등록 변이 "하한 검사 제거"의 하한 항이 green |
| VP-60 · VP-63 | AT | BLOCKED_BY:VP-61 | 같은 판정 함수 |
| VP-01 · VP-02 | AT | BLOCKED_BY:VP-17 | EP-1 공유 |
| VP-05 · VP-07 · VP-11 · VP-45 · VP-46 · VP-55 · VP-62 · VP-64 | 각 | 미판정 — 등록 변이 잡음 · ⑦ 잔여 | 고장 이력 |
| VP-06·06′·06″ · VP-09′ · VP-12 · VP-27 · VP-33 · VP-34 · VP-36 · VP-44 · VP-47 · VP-48 · VP-57 | ST·AT | 미판정 — gate green · ⑦ 잔여 | §9 Electron |
| VP-66 | AT | 미판정 — 좌표 ① `ok:true`(§9) · 좌표 ②③ 필터 없는 vitest green · 등록 (a)(b) 미실행 | §9 |
| 나머지 REQUIRED·REGRESSION pair | — | 미판정 — ⑦ 잔여 | §4 잔여 표 |

### AT / AC 합계

| 범위 | 판정 |
|---|---|
| AC2″ | ❌ — D-3(현재 결함). AC2″ 입력 목록 자체는 통과하지만 같은 결정 D-034의 판정이 렌더되는 글을 숨긴다 |
| AC1·AC4″·AC5″·AC6″·AC7·AC9″·AC10″·AC12·AC15′·AC16·AC17·AC18·AC19·AC20·AC21 | ⚠️ — 동작 gate green(vitest·Electron), pair 잠금 미판정 |
| AC3″·AC8·AC11′·AC13′·AC14″ | ⚠️ — 같음 |

- 합계: ✅ 0 · ⚠️ 20 · ❌ 1 = 21. 자기보고 20/21(`bba95fe5`·`05ee196d` trailer `Criteria-Met: 20/21`)과 다르다 — 이번 verify는 pair 잠금 없이 ✅를 주지 않는다.

## 9. 게이트 재실행

| Gate | 결과 | 관측 |
|---|---|---|
| 가드 5종 | PASS | migrations append-only ok · doc-inventory links ok · product-naming 2,892파일 · test-budgets 18 real-git ok · ui-thread OK |
| lint | PASS | 0 error · 15 warning · 작업 트리 변화 0 |
| typecheck | PASS | `error TS` 0 |
| vitest(필터 없음, Node ABI) | 기준선 실패만 | 1,174파일(1 failed · 1,169 passed · 4 skipped) · 11,210케이스(8 failed · 11,190 passed · 1 expected fail · 11 skipped). 실패 8 = 전부 `src/main/app/claude-input.cli.integration.test.ts`, 서명 `--dangerously-skip-permissions cannot be used with root/sudo privileges`(root 컨테이너의 실제 CLI). 이 파일은 `18b5d5f..HEAD`에서 바뀌지 않았다(`git log` 0) |
| `node --test scripts/*.test.mjs` | PASS | 1,230/1,230 |
| build + smoke-hosts + smoke-preload | PASS | smoke-hosts OK(남의 채널 거부 포함) · smoke-preload OK(키 7) |
| Electron 이력 기본 | PASS | exit 0 · records 390 · searches 6 · failures 0 · 앵커·단위 시나리오 최대 이동 0.47px |
| Electron `--layout` | PASS | exit 0 · records 30 · `errorRunMixed` 다섯 간격 167.171875 · `toolSpacing` 8·8·8 · `workDot` 14.5 · `workerRecovery` `restored:true`. OpenCode CLI 1.18.27을 scratchpad에 설치해 `ORCINUS_ORCA_TEST_OPENCODE_EXE`로 지정 |
| Electron 선택·복사 | PASS | exit 0 · records 90 · failures 0 · verdict true |
| Electron `--perf` + 판정 도구(AC14″) | PASS(VP-66 ①) | `--perf` exit 1(§26-D 경계 ③ — 장기 작업만으로 남) · `judge-without-budget.mjs` `ok:true` · errors 0 · records 30. 관측(판정 아님): 장기 작업 0건 창 19/30(B1 6/6 · B2 0/6 · B3 6/6 · B4 1/6 · B5 6/6) · 합계 1,289 · 최장 312ms |
| repository | §11 | |

- 실행 집합은 `ci.yml` 단계의 로컬 대응 전부다(필터 없는 vitest 포함).
- 잔여물: `app/node_modules`(설치) · `app/out`(빌드 산출, git 무시) · scratchpad의 OpenCode CLI. 작업 트리 변화 0.

## 11. Repository operation checks

- INDEX 0331 행: `impl/IMPL_DONE` · 다음 주체 Claude 하나 · 대상 커밋 자리표시자 — 이번 verify가 좌표를 기입한다. 좌표는 모두 PR 브랜치 해시이고 `git merge-base --is-ancestor <h> origin/main`이 실패한다(미병합) — 병합 뒤 `main` 해시로 교정해야 한다.
- trailer 파싱: `bba95fe5`·`05ee196d`·`99fb033c`·`24335edb`·`3c6bc597` 모두 `git log -1 --format='%(trailers:only=true)'`가 적힌 키를 돌려준다. 허용값 준수.
- 인용 커밋 실재: 대상 범위 12해시 `git cat-file -t` = commit.
- `[구현자 기입]` r1.6 7필드: 설계 리뷰 · 강제 지점 전수 · 잠금(sweep 111) · Product/UX · 놓친 문제 · 구현 보고 · Review Signals — 7/7.

## 13. Finding disposition

| # | finding | 분류 · 근거 | 귀속 | disposition |
|---|---|---|---|---|
| D-1 | §10 EP-1 ⑧ 2항 `projection.ts:38`은 테스트 전용 `projectTimeline` 안이라 production 경로가 아니다. 그 자리의 변이(V7-1e)는 어떤 좌표로도 잡히지 않는다 | plan 내부 불일치 — §10 자리 ↔ pair path. production live 판정의 운반 자리는 `chatStore.ts:3589`(EP-1 ⑦)다 | VP-17 · EP-1 | PLAN_GAP — 자리를 빼거나 그 함수를 경계로 선언 |
| D-2a | VP-14 등록 변이 "`readCursor`의 하한 검사 제거(위조 하한 입력 red)"에서 하한 항 `floor < lower`만 지우면 806케이스 green(V1-14) | 이행 — §10 EP-7 ④ "`readCursor`(8번째 값·하한 검사)" · VP-14 선택 증거. 위조 테스트는 위쪽(`ordinal + 1`)만 위조한다 | VP-14 · EP-7 | BLOCKING — 하한보다 아래의 `floor`를 위조한 입력을 더한다 |
| D-2b | EP-1 ⑧ 1항(18b5d5f `openCodeBlocks.ts:296`, 지금 `:305`)의 판정을 `length > 0`로 바꿔도 chat 3,488케이스 green(V7-1f) | 이행 — §10 EP-1 ⑧ "OpenCode text 행". 보이지 않는 text가 `lastTextOwner`·`copyable`(`:386`·`:387`)을 세운다 | VP-17 · EP-1 | BLOCKING — 그 자리의 직접 oracle을 더한다 |
| D-3 | 보이는 글 판정이 CommonMark상 정의가 아닌 줄을 링크 참조 정의로 본다 — `[ ]: x` · `[a[b]: x` · `[a\]: x` · `[\t]: https://x` · 레이블 1,000자. production 렌더러는 모두 글자를 그리지만 `hasVisibleText` false → Code·Work 세그먼트·메모가 생기지 않아 글이 사라진다 | 현재 — D-034 ①("링크 참조 정의 줄로만 되어 있어도 보이지 않는 글") · §24-B "놓치면 … 보이는 글이 사라지지는 않는다". 재현: §4 I-3a·I-3b 3 failed씩 · 렌더러 탐침 5/5 | VP-61 · EP-24 ① | BLOCKING — `LINK_DEFINITION`의 레이블 규칙(공백 아닌 글자 1개 이상 · 이스케이프되지 않은 `[`·`]` 없음 · 999자 이하)을 CommonMark에 맞춘다 |
| D-4 | 18b5d5f 뒤 추가된 `hasSegmentText` 소비처 4자리의 변이가 green — `blockKeys.ts:124`(V7-1g) · `claudeBlocks.ts:209`(V7-1h) · `:287`(V7-1i) · `openCodeBlocks.ts:307`(V7-1k) | 확장 — EP-1 목록(18b5d5f 검색으로 고정) 밖 운반 자리. 구현자도 `blockKeys.ts:textPartGroups`를 목록 밖 운반으로 보고했다 | VP-17 · VP-61(D-034가 같은 정본을 바꿈) | PLAN_GAP — 창 안. 설계자가 자리마다 채택(EP-1 목록에 넣음) 또는 경계 선언 |
| D-5 | 레인 로그 억제 키에서 `kind` 항을 지워도 green(I-1) — 같은 사유가 다른 요청 종류에서 연속되면 둘째 종류의 로그가 사라진다 | 확장 — D-032 ③ "레인·종류·사유로 기록 · 같은 사유 연속은 1분에 1줄"은 억제 키에 종류가 드는지 적지 않는다 | VP-55 · EP-23 | PLAN_GAP — 창 안. 채택 또는 경계 |
| N-1 | `hasPartsText`(`parts.ts:51`, 복사 버튼 노출 0325 D-013)도 같은 판정을 쓴다 — 변이 V7-1c는 넓은 스위트에서 잡혔다 | 비귀속 — 0325 계약 | — | NON_BLOCKING · 기록 |
| N-2 | `--perf` 종료 코드·장기 작업 | 경계 — §26-D 선언 경계 ①③ | VP-66 | 판정 영향 없음 |

### 발견 원장 — verify 1

| ID | disposition | 직전 상태 | 이번 결과 | 직전 기록 | 증거 |
|---|---|---|---|---|---|
| D-1 | PLAN_GAP | — | 열림 | — | 새 실행 |
| D-2a | BLOCKING | — | 열림 | — | 새 실행 |
| D-2b | BLOCKING | — | 열림 | — | 새 실행 |
| D-3 | BLOCKING | — | 열림 | — | 새 실행 |
| D-4 | PLAN_GAP | — | 열림 | — | 새 실행 |
| D-5 | PLAN_GAP | — | 열림 | — | 새 실행 |
| N-1 | NON_BLOCKING | — | 열림 | — | 새 실행 |

## 14. Review Signals

| 리뷰 필요 여부 | 근거 | 검토할 질문 |
|---|---|---|
| 권고 | §4 — 구현자가 r1.3에서 EP 1~17 전수 대조 0/135를 보고했는데 이후 impl 턴(r1.4~r1.6)과 IMPL_DONE 전환이 그 잔여를 남긴 채 진행됐다. ⑦ 분모가 EP-18·EP-19 적용 줄 989를 포함해 한 verify 턴에 다 돌 수 없는 크기다 | ΔV가 9번 쌓인 handoff에서 구현 턴의 ⑦ 전수 미완을 IMPL_DONE 전에 막는 장치가 왜 작동하지 않았고, ⑦ 분모가 한 verify로 다 돌 수 없을 때 무엇으로 끝을 보장하는가 |

- 이전 라운드와 같은 증상: 해당 없음(verify 1회째).
- 반복된 환경 한계: root 컨테이너의 Claude CLI 8건(r1.5·r1.6 보고와 같은 서명) · OpenCode CLI 미설치(설치로 해결).
- 독립 축(⑥) 발견: 2(I-1 확장 · I-3 현재).

## 15. 결론

- 상태: **RETURN_TO_PLAN** — verify 1회째(창 안).
- 리뷰 필요 여부: 리뷰 권고 — 구현 턴의 ⑦ 전수 미완(0/135)이 IMPL_DONE까지 남았고, ⑦ 분모가 한 verify로 다 돌 수 없는 크기다. 둘을 막는 장치가 무엇이어야 하는지 검토.
- pair 결과: root PAIR_FAIL 3(VP-14 · VP-17 · VP-61) · BLOCKED_BY 4 · 나머지 미판정(⑦ 잔여).
- PLAN_GAP: D-1 · D-4 · D-5 → 설계자가 새 Delta V로 정정한다.
- BLOCKING: D-2a · D-2b · D-3 → 정정 뒤 구현자가 고친다.
- ⑦ 전수 잔여: §4 잔여 표 전부가 verify 2의 ⑦ 범위다.
- 다음 단계: 설계자(Claude) ΔV10 — D-1·D-4·D-5 규범 정정, D-3 규칙 칸 보강 → `plan/READY` → 구현 → verify 2.
