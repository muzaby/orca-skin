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

## verify 2 — RETURN_TO_PLAN

**판정: RETURN_TO_PLAN.** verify 1의 발견 6건(D-1·D-2a·D-2b·D-3·D-4·D-5)은 모두 닫혔다 — 인용 변이와 직전 `못 잡음` 7행이 전부 red다. 그러나 production 파서와의 차등 퍼징(⑥)이 같은 축의 새 결함 셋을 찾았다: 링크 정의 판정이 CR(`\r`)을 줄바꿈으로 보지 않아 규칙 칸 (a)·(f)를 어기고(D-6·D-7, 이행), 들여쓴 코드 블록 안의 공백 엔티티를 보이지 않는 글로 봐 렌더되는 글을 숨긴다(D-9, 현재 — D-034 ① 문장 정정 필요). 구현자가 선조치한 문단 이어짐 분기(F-1)는 규칙 칸에 없어 설계자 정정이 필요하다(D-8). ⑦ 전수 잔여는 EP-11 ②~⑤만 줄였다.

### 메타

| 항목 | 값 |
|---|---|
| 일자 | 2026-12-02 |
| 대상 커밋/range | `3c6bc597..adb46e6` — ΔV10 설계 `40c60ce` · r2 구현 `adb46e6`. PR 브랜치 해시 — `origin/main`(`d8684684`) 조상 아님 |
| 구현 전 plan 기준 | ΔV10 `40c60ce` |
| V mode / 유효 V | `Delta V` / V1 + ΔV1 … ΔV10 |
| 라운드 | 2 → 3 |
| 상태 | RETURN_TO_PLAN |
| 확장 창 | verify 2회째 — 창 안. ΔV10은 설계 정정이라 창을 새로 열지 않는다 |
| 독립 축(⑥) | 1축 — `hasVisibleText(x) === false ⇒ production 파서 출력에 보이는 글자 없음`을 여러 줄 무작위 입력(원자 32종 · 1~9개 · 시드 고정 3,000,000회 + 원자 38종 200,000회)으로 퍼징. 발견 3(D-6·D-7 이행 · D-9 현재) |
| 열거 sweep(⑦) | 범위: ΔV10 열거 28(구현자 spec 48변이 재실행) + 직전 실패(③ 9행) + diff가 닿은 `잡음`(④ 12행) + 전수 잔여 일부(EP-11 ②~⑤ 4). 못 잡음 0 · 동치 2(V7-1a · V6-45d 그대로). **남긴 전수 잔여: verify 1 §4 표에서 EP-11 ②~⑤를 뺀 전부**(아래 §1) |
| 발견 분류 | 이행 2(D-6·D-7) · 현재 1(D-9) · plan 내부 불일치 1(D-8) · 확장 0 · 경계 0 · 비귀속 1(N-1 계속) |
| 리뷰 필요 여부 | 필수 — `--judge` exit 3(§6) |
| 구현 주체·문맥 | 설계자(ΔV10) = 구현자(r2) = 검증자(Claude). plan validity는 자기 설계 감사다 |

### 0. 기준선 / plan validity

- 구현 커밋 `adb46e6`의 plan 변경은 메타 `상태` 줄과 `[구현자 기입]` r2뿐이다(`git show adb46e6 -- …/plan.md` hunk 전부 `[구현자 기입]` 절·`:11`). 규범 행 변경 0.
- 기준선이 diff로 성립한다 — 설계 `40c60ce` ↔ 구현 `adb46e6` 분리.
- §10 자리 목록: EP-1′ 검색을 r2 트리에서 다시 돌리면 31줄 · 운반 19 · 목록 14 · 제외 7 · 미분류 0(구현자 보고와 같음 — `:307` 항 삭제로 −1줄, `visibleText.ts` 판정 줄 2개). 술어·범위는 ΔV10 그대로 유효.
- **PLAN_GAP 2(D-8·D-9)**: EP-24 ①′ 규칙 칸은 “부분집합에 맞는 줄 = 정의(숨김)”만 적는다. 코드는 보이지 않는 문단 줄 뒤의 정의 줄을 보이는 글로 보고(F-1 선조치) 이것이 D-034 “보이는 글은 사라지지 않는다”에 맞다 — 규칙 칸이 Decision보다 좁다. D-034 ①은 “글 전체가 공백 엔티티 … 로만 되어 있어도 보이지 않는 글”이라 적는데 들여쓴 코드 블록의 엔티티는 글자로 렌더된다(D-9) — 계약 문장이 렌더러와 어긋난다.

### 1. 증거 재측정 — 고장 이력

- 하네스 `mutate.py` · spec·결과 [`verify-r2/`](verify-r2/)(`impl48.*` 구현자 spec 재실행 · `v2.*` 검증자 spec · `fuzz-probe.test.ts.txt` ⑥ 탐침 원문). 매회 `# 원복 확인: 모든 파일 원문 그대로` · 끝에 `git status` 앱 변경 0.
- oracle: chat = `vitest run src/renderer/src/features/chat`(3,551케이스) · 이력 = `vitest run src/main/features/history src/main/app/data-host src/main/infra/db`(309) · 판정 = `shared/markdown`+`features/chat/lib`+`WorkActivity.render`(2,794) · 계산 = `shared/compute`(198).

| ID | 자리 | 종류 | 바꾼 내용 | 직전 결과 | 이번 결과 | 잡은 테스트 수 | 하한 | 분류 |
|---|---|---|---|---|---|---|---|---|
| impl48 | ΔV10 열거 28 · F-1 · 이관 증거 | 구현자 spec | `impl-r2/sweep-r2-final.jsonl` 47 + `sweep-r2-oracle.jsonl` 1 | 신규 | 잡음 48 | 각 행 1~369 failed | ① ② ⑦ | — |
| V7-1f | `openCodeBlocks.ts:305` | 다른 값 | `hasSegmentText` → `length > 0` | 못 잡음 | **잡음** | chat 1 failed | ② D-2b · ③ | — |
| V7-1g | `blockKeys.ts:124` | 다른 값 | `if (text)` | 못 잡음 | **잡음** | chat 1 failed | ③ | — |
| V7-1h | `claudeBlocks.ts:209` | 다른 값 | `length > 0` | 못 잡음 | **잡음** | chat 1 failed | ③ | — |
| V7-1i | `claudeBlocks.ts:287` | 고정값 | text 건너뜀 항 `false` | 못 잡음 | **잡음** | chat 1 failed | ③ | — |
| V7-1k | `openCodeBlocks.ts:307` | — | — | 못 잡음 | 닫힘 | 항이 지워졌다(ΔV10 §27-C 동치 — 구현 삭제) | ③ | — |
| V7-1e | `projection.ts:38` | — | — | 못 잡음 | 닫힘 | 자리 제외(ΔV10 §27-C D-1) | ③ | — |
| V1-14 | `history-page.ts:110` | 제거 | `floor < lower ‖` 항 | 못 잡음 | **잡음** | 이력 1 failed | ② D-2a · ③ | — |
| I-1 | `laneRecovery.ts:104` | 제거 | 억제 키 `kind` 항 | 못 잡음 | **잡음** | 계산 1 failed | ② D-5 · ③ | — |
| V7-1a | `parts.ts:162` | 제거 | `∧ length > 0` | 동치 | 동치 | chat 3,551 green — 빈 text 이어붙임은 변화 없음(`parts.ts` `extendSegment`) | ③ | — |
| V6-45d | `deferredBody.ts:145` | 고정값 | `done` 대조 항 `false` | 동치 | 동치 | 3,184 green — 전송층이 같은 식으로 먼저 거부 | ③ | — |
| V1-17 · V7-1b · V7-1c · V7-1d · V7-1j | `parts.ts`·`segmentCache.ts`·`chatStore.ts`·`blockKeys.ts` | verify 1과 같음 | — | 잡음 | 잡음 5 | 2 · 25 · 3 · 1 · 1 failed | ④ | — |
| V7-61a · V7-61b | `visibleText.ts:9`·`:70` | 제거 | `Cf` 항 · 엔티티 치환 | 잡음 | 잡음 2 | 14 · 9 failed | ④ | — |
| V7-61c-re | `visibleText.ts:69` | 고정값 | 정의 줄 항(원문 `LINK_DEFINITION.test` → 지금 `(!inParagraph && isLinkDefinition(line))`) `false` | 잡음 | 잡음 | 16 failed | ④ 재앵커 | — |
| V6-47 · V6-55 · I-2 | `laneRecovery.ts:90`·`:4`·`:103` | verify 1과 같음 | — | 잡음 | 잡음 3 | 6 · 1 · 1 failed | ④(테스트 파일 변경) | — |
| V1-14w | `history-page.ts:110~111` | 제거 | 검사 블록 | 잡음 | 잡음 | 1 failed | ④ | — |
| R11-2 | `toolMeta.ts` Edit | 빈 값 | `before: ''` | 잔여 | 잡음 | 3 failed | ⑦ EP-11 ② | — |
| R11-3 | `toolMeta.ts` MultiEdit | 빈 값 | `before: ''` | 잔여 | 잡음 | 4 failed | ⑦ EP-11 ③ | — |
| R11-4 | `filePresentation.ts:23` | 빈 값 | `return null` | 잔여 | 잡음 | 5 failed | ⑦ EP-11 ④ | — |
| R11-5 | `useDiffStat.ts:23`(EP-11 ⑤ 표시 — `ToolCard.tsx:160`에서 훅으로 옮겨 감, 재앵커) | 빈 값 | `return null` | 잔여 | 잡음 | 1 failed | ⑦ EP-11 ⑤ | — |

- 검산: 시도 72 = 구현자 spec 48(잡음 48) + 검증자 spec 24(잡음 22 · 동치 2) · 닫힘(변이 대상 소멸) 2. 못 잡음 0.
- `잡음`의 실패 이유: 각 행 첫 실패 케이스가 그 항의 단언(예: V7-1f → `EP-1′ ⑨ invisible text owns no text or copy action`)임을 출력에서 확인. 단위 스위트라 상태 공유 없음.
- 형제 맞바꿈(⑤): 구현자 spec의 S1-05a/b(⑤ 두 항) · S23-event/kind/reason(억제 키 형제 항) 재실행 red.

**⑥ 퍼징 발견 (행동 탐침 — 변이 아님).** 단언: `!hasVisibleText(x) ⇒ !hasVisibleChar(renderedText(x))`, `renderedText` = `parseMarkdown(x).hast`의 text 노드(`visibleText.test.ts`의 대조 oracle과 같은 함수). 재현 입력:

| 입력 | `hasVisibleText` | 렌더 출력 | 발견 |
|---|---|---|---|
| `"[\r]: x"` · `"[ \r ]: x"` | false | `[\r]: x` | D-6 — 레이블이 CR뿐 |
| `"[a]: <x\ry>"` | false | `[a]: <x\ry>` | D-7 — 꺾쇠 목적지 안 CR |
| `"\t&nbsp;"` · `"    &nbsp;"` · `"\t​&#x200B;"` · `"​\n\n\t&zwj;"` | false | `&nbsp;` 등 글자 그대로(들여쓴 코드 블록) | D-9 |
| `'[a]: x "t\rt"'` · `"[a\rb]: x"` | false | 빈 글 | 정상(정의 — 렌더 없음) |
| `"​\r[a]: x"` | true | 글 | 정상(보수 쪽) |

### ⑦ 전수 잔여 (verify 3으로 넘어감)

verify 1 §4 잔여 표에서 이번에 닫은 것: EP-1 ①②③⑤(→ EP-1′ ①~⑭ — 구현자 spec 재실행 15 red) · EP-11 ②~⑤(R11-2~5) · EP-23 회복 키 3항(S23-*). 나머지는 그대로 남는다 — EP-2·3·4·6·8·9·10·12·13′·14′·15·16·17 전부 · EP-5 4자리 · EP-7 나머지 10 · EP-18·19 적용 줄 · EP-20·EP-10′ · EP-21·22 나머지 · EP-23 나머지 레인 + 소비처 14 · EP-24 ②~⑥ · EP-25·26 · 등록 변이 VP-03·06·06″·09′·18·20·28′·30·34·44·47·52·66.

### 2. V-pair closeout

| Pair | 결과 | 근거 |
|---|---|---|
| VP-17′ (EP-1′ 14) | PASS | 자리 14/14 좌표 실재 · S1-01~14 red · V7-1f·g·h·i red. 운반 값 `​` vs 보이는 글이 한 입력에 함께 있다 |
| VP-61′ (EP-24 ①′) | **PAIR_FAIL** (root) | D-6·D-7 — 분기 (a)·(f)의 “줄바꿈”을 CR에서 어긴다 |
| VP-60′ (AC2‴) | BLOCKED_BY:VP-61′ | 같은 판정 함수 |
| VP-55′ (EP-23 대체 행) | 대체 행 5/5 PASS · pair는 미판정(⑦ 잔여 — 나머지 레인·소비처) | S23-* red · I-1·I-2·V6-55 red |
| VP-14 | 하한 항 PASS(V1-14 red) · pair는 미판정(EP-7 나머지 10 잔여) | — |
| VP-63 (REGRESSION) | PASS | chat 3,551 green(변이 없는 기준 실행) |
| 그 밖 | 미판정 — ⑦ 잔여 | verify 1 §5 그대로 |

- AC: AC2‴ ❌(D-6·D-7·D-9 — 렌더되는 글이 사라진다) · AC20 ✅(D-038 입력 — S23-kind red) · 나머지는 verify 1 판정 유지(⚠️ — pair 잠금 미판정). 합계 ✅ 1 · ⚠️ 19 · ❌ 1 = 21. 자기보고 `Criteria-Met: 20/21`과 다르다(pair 잠금 없이 ✅를 주지 않는다).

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

- INDEX 0331: `impl/IMPL_DONE` · 다음 주체 Claude 하나 · 대상 커밋 자리표시자 2개 → 이번에 `40c60ce`(ΔV10) · `adb46e6`(r2) 기입(`git cat-file -t` = commit · `origin/main` 조상 아님 — PR 브랜치).
- trailer: `40c60ce` Agent·Handoff·Status(designed)·Co-Authored-By·Claude-Session · `adb46e6` Agent·Handoff·Status(implemented)·Criteria-Met·Criteria-Pending·Verified-By(pending)·Co-Authored-By·Claude-Session — `%(trailers:only=true)` 그대로 반환, 허용값 준수.
- `[구현자 기입]` r2 7필드: 설계 리뷰 · 강제 지점 전수(28행 + 남긴 곳 0) · 잠금(sweep 28/28 · 남긴 항목 목록) · Product/UX · 놓친 문제(F-1~F-4) · 구현 보고 · Review Signals — 7/7.
- 역방향 탐색(`scan-surface.sh 40c60ce..adb46e6`): 테스트 전용 후보 1(`OpenCodeBlockModel` 타입 — 타입 전용, 정상) · 형제 비대칭 0. `isLinkDefinition`은 비공개 — 정의 1 · 호출 2(`visibleText.ts`).

### 5. Finding disposition

| # | finding | 분류 · 근거 | 귀속 | disposition | 후속 |
|---|---|---|---|---|---|
| D-1 · D-2a · D-2b · D-3 · D-4 · D-5 | verify 1 발견 | 닫힘 — V7-1e·V7-1k 자리 소멸 · V1-14·V7-1f·V7-1g·h·i·I-1 red · D-3 다섯 입력은 `workActivity.test.ts`·`parts.test.ts` AC2‴ 케이스 green | — | 닫힘 | — |
| D-6 | 레이블이 CR(`\r`)뿐인 `[\r]: x`를 정의로 숨긴다 — 렌더러는 글자를 그린다 | 이행 — EP-24 ①′ (a) “공백·탭·**줄바꿈**이 아닌 글자가 1개 이상”. CommonMark 줄 끝 = LF·CR·CRLF. `visibleText.ts` `/[^ \t\n]/u`가 CR을 글자로 센다 | VP-61′ · AC2‴ | BLOCKING | 구현: 레이블·목적지·제목 검사의 줄바꿈 집합에 `\r`을 넣고 (a)·(f) 입력에 CR을 더한다 |
| D-7 | 꺾쇠 목적지 안의 CR(`[a]: <x\ry>`)을 정의로 숨긴다 | 이행 — (f) “`<…>`(안에 `<`·`>`·`\`·**줄바꿈** 없음)”. `ANGLE_DESTINATION` `[^<>\\\n]`이 CR을 받는다 | VP-61′ | BLOCKING | D-6과 같음 |
| D-8 | 보이지 않는 문단 줄 뒤에 빈 줄 없이 온 정의 줄은 문단의 글로 렌더되는데 EP-24 ①′ 규칙 칸에 그 분기가 없다(구현은 F-1로 선조치) | plan 내부 불일치 — 규칙 칸(부분집합 = 숨김) ↔ D-034 “보이는 글은 사라지지 않는다”. 구현자 되먹임(`[구현자 기입]` r2 놓친 문제 F-1) | VP-61′ · EP-24 ①′ | PLAN_GAP | 설계: 문단 이어짐 분기와 입력(`​\n[a]: x` 보임 · `​\n\n[a]: x` 숨김 · 연속 정의 숨김)을 규칙 칸에 옮기고, 정의 판정은 엔티티를 풀기 전 원문으로 한다(F-2)는 순서도 적는다 |
| D-9 | 들여쓴 코드 블록(탭 또는 공백 4)의 공백 엔티티 `\t&nbsp;`는 `&nbsp;` 글자로 렌더되는데 보이지 않는 글로 본다 — Code·Work 세그먼트·메모가 생기지 않는다 | 현재 — D-034 “보이는 글은 사라지지 않는다”(§24-B) 위반을 production 파서로 재현(§1 표). r1.5부터 같은 동작. D-034 ① 문장 “글 전체가 공백 엔티티 … 로만 되어 있어도 보이지 않는 글”이 이 형태를 덮어 계약 정정이 필요 | VP-61′ · D-034 ① · EP-24 ① 엔티티 분기 | PLAN_GAP | 설계: 엔티티 분기에 “들여쓴 코드 블록 줄(문단 밖에서 탭 또는 공백 4 이상으로 시작)의 엔티티는 글자” 조건과 입력을 더하거나 경계 선언. 렌더러 대조 oracle에 여러 줄·들여쓰기 입력을 더한다 |
| N-1 | `hasPartsText` 복사 노출 | 비귀속(0325 D-013) | — | NON_BLOCKING(계속) | V7-1c red |

### 발견 원장 — verify 2

| ID | disposition | 직전 상태 | 이번 결과 | 직전 기록 | 증거 |
|---|---|---|---|---|---|
| D-1 | PLAN_GAP | 열림 | 닫힘 | — | 새 실행 |
| D-2a | BLOCKING | closed 보고 | 닫힘 | — | 새 실행 |
| D-2b | BLOCKING | closed 보고 | 닫힘 | — | 새 실행 |
| D-3 | BLOCKING | closed 보고 | 닫힘 | — | 새 실행 |
| D-4 | PLAN_GAP | 열림 | 닫힘 | — | 새 실행 |
| D-5 | PLAN_GAP | 열림 | 닫힘 | — | 새 실행 |
| D-6 | BLOCKING | — | 열림 | 검사 완료 | 새 실행 |
| D-7 | BLOCKING | — | 열림 | 검사 완료 | 새 실행 |
| D-8 | PLAN_GAP | — | 열림 | — | 기존 증거 재분류 |
| D-9 | PLAN_GAP | — | 열림 | 검사 완료 | 새 실행 |
| N-1 | NON_BLOCKING | 열림 | 열림 | — | 새 실행 |

- 직전 기록: D-6·D-7·D-9는 verify 1이 같은 판정 함수(VP-61 · EP-24 ①)를 탐침(I-3)으로 검사한 범위다 — `검사 완료`. D-8은 ΔV10이 처음 쓴 규칙 칸에서 구현자가 찾은 분기라 `—`.

### 6. Review Signals

| 리뷰 필요 여부 | 근거 | 검토할 질문 |
|---|---|---|
| 필수 | `--judge 0331` exit 3 — `F 6 → 4 · 검사 완료 범위의 늦은 발견 D-6, D-7, D-9` | verify 1이 같은 판정 함수(VP-61)를 한 줄 탐침으로 검사하고 ΔV10이 한 줄 곱 입력 oracle로 닫았는데, 줄 끝 문자·들여쓰기·여러 줄 문맥 같은 입력 축을 두 단계 모두 만들지 않은 이유는 무엇이며, 열린 입력 집합을 렌더러와 대조하는 oracle에 그 축을 요구해야 하는가 |

- 이전 라운드와 같은 축: D-6·D-7·D-9는 verify 1 D-3과 같은 “숨긴다고 본 줄이 렌더된다” 축이다. ΔV10 렌더러 대조 oracle은 한 줄 곱 입력이라 줄바꿈 문자·들여쓰기·여러 줄 문맥을 만들지 않았다.
- 반복된 환경 한계: root 컨테이너 Claude CLI 8건(같은 서명) · OpenCode CLI 미설치(`--layout` 미실행).
- 독립 축(⑥) 발견: 3(이행 2 · 현재 1).
- ⑦ 전수 잔여가 두 회차 연속 이월됐다 — 구현 r2도 잔여를 돌리지 않았다.

### 결론

- 상태: **RETURN_TO_PLAN** · verify 2회째(창 안). 라운드 2 → 3, 다음 주체 설계자.
- 리뷰 필요 여부: 리뷰 필수 — F 6 → 4이지만 검사 완료 범위의 늦은 발견 D-6·D-7·D-9. 다음 설계·구현 전에 `handoff-review`를 한다.
- pair 결과: PASS 2(VP-17′ · VP-63) · root PAIR_FAIL 1(VP-61′) · BLOCKED_BY 1(VP-60′) · 나머지 미판정(⑦ 잔여).
- PLAN_GAP: D-8 · D-9 → 설계자가 EP-24 ①′ 규칙 칸·D-034 ① 문장을 정정(ΔV11). verify 2회째 뒤의 설계 턴이라 열거 원문을 늘릴 수 있는 마지막 턴이다.
- BLOCKING: D-6 · D-7 → 구현.
- ⑦ 전수 잔여: §1 잔여 목록 — verify 3의 ⑦ 범위.

## verify 3 — FAIL

**판정: FAIL.** verify 2의 발견 넷(D-6 · D-7 · D-8 · D-9)은 닫혔다 — 인용 입력과 분기 변이 R3-L1·L4·L6이 red이고, 렌더러와 다른 조각으로 돌린 차등 퍼징 20만 입력에서 숨김 판정 23,045개 중 글이 그려진 것이 0이다. 남은 막는 결함은 하나다. EP-24 ①″ L2 “글 맨 앞 U+FEFF **하나**”의 “하나”를 가르는 입력이 없어, 맨 앞 BOM을 전부 떼는 변이가 5,785케이스 green이다(D-10, 이행). PLAN_GAP은 없다. ⑦ 전수 잔여는 이번에 돌리지 않았다 — FAIL로 이월한다.

### 메타

| 항목 | 값 |
|---|---|
| 일자 | 2026-12-02 |
| 대상 커밋/range | `97b19d0d..ea1e3509`의 0331 커밋 — ΔV11 설계 `c46d9255` · review round 58 `4faf92d7` · r3 구현 `ea1e3509`. PR 브랜치 해시 — `origin/main` 조상 아님 |
| 구현 전 plan 기준 | ΔV11 `c46d9255` — r3 구현 커밋의 plan 변경은 메타 `상태` 줄과 `[구현자 기입] r3` 절뿐(규범 행 0) |
| V mode / 유효 V | `Delta V` / V1 + ΔV1 … ΔV11 |
| 라운드 | 3 → 4 |
| 상태 | FAIL |
| 확장 창 | verify 3회째 — 창 밖. ΔV11은 verify 2 뒤의 설계 턴 — 열거 원문을 늘릴 수 있는 마지막 턴(verify 2 결론)이라 그 항목은 열거 원문이다 |
| 독립 축(⑥) | 3축 — ① 차등 퍼징 두 번째 조각(인용·목록 표지 · 리터럴 NBSP · `&#32;`·`&NonBreakingSpace;` 등 다른 공백 엔티티 · 펜스 · HTML · NUL · U+2028, 시드 `0x7a11` · 200,000입력) → 0 ② 호출 사이 공유 상태 — 줄 끝 정규식 복제를 모듈 상수로(X3-lastIndex) → red ③ L2 항 — 맨 앞 BOM 전부 떼기(X3-bom-all) → **못 잡음** · 첫 BOM을 어디서든 떼기(X3-bom-any) → red |
| 열거 sweep(⑦) | 범위: ΔV11 열거(L1~L9 · AC2⁗ — 구현자 spec 20 재실행) · 직전 실패(③ 2행) · diff가 닿은 `잡음`(④ — `parts.test.ts`·`workActivity.test.ts`·`visibleText.test.ts` 변경). **verify 2 §1 전수 잔여는 이번에 돌리지 않았다** — 아래 잔여 목록 그대로 |
| 발견 분류 | 이행 1(D-10) · 현재 0 · 확장 0 · 경계 0 · 비귀속 0(N-1 계속) |
| 리뷰 필요 여부 | §6 |
| 구현 주체·문맥 | 설계자(ΔV11) = 구현자(r3) = 검증자(Claude) |

### 0. 기준선 / plan validity

- 기준선 성립 — 위 메타. ΔV11 새 열거 항목(L1~L9 · AC2⁗)의 출처: verify 2 D-6·D-7(이행) · D-8(plan 내부 불일치) · D-9(현재) · BOM(설계 실측 — 현재 결함) — 모두 출처 있음.
- §28-D L2 규칙 칸 “글 맨 앞 U+FEFF 하나는 없는 것으로 본다”는 항이 둘(맨 앞 · 하나)인데 입력 칸 3개(`﻿\t&nbsp;` · `﻿\n\t&nbsp;` · `﻿[a]: x`)는 모두 BOM 하나다 — 입력 칸이 규칙 칸보다 좁다. 규칙 칸이 기대를 정하므로 PLAN_GAP이 아니라 이행 결함이다(AGENTS §판정 범위).

### 1. 증거 재측정 — 고장 이력

- 하네스 `mutate.py` · spec·결과 [`verify-r3/`](verify-r3/)(`v3.*` 35 · `v3b.*` 1 · `fuzz-probe2.test.ts.txt` ⑥ 탐침 원문). 매 spec `# 원복 확인: 모든 파일 원문 그대로` · 끝에 `git status` 앱 변경 0.
- oracle: 구현자 행은 구현자 oracle 그대로 · verify 2 행은 verify 2 oracle 그대로 · ⑥ 변이 = `shared/markdown`+`features/chat`(5,785).

| ID | 자리 | 종류 | 바꾼 내용 | 직전 결과 | 이번 결과 | 잡은 테스트 수 | 하한 | 분류 |
|---|---|---|---|---|---|---|---|---|
| V3-R3-* 20 | ΔV11 L1~L9 분기·항 15 · 퍼징 단독 4 · 정의 줄 재앵커 1 | 구현자 spec | `impl-r3/sweep-r3.jsonl` | 신규 | 잡음 20 | 각 행 red | ② D-6·7(L1) · D-8(L4) · D-9(L6) · ⑦ | — |
| V3-V7-1a | `parts.ts:162` | 제거 | `∧ length > 0` | 동치 | 동치 | chat 3,565 green — 빈 text 이어붙임 무변화 | ③ | — |
| V3-V6-45d | `deferredBody.ts:145` | 고정값 | `done` 대조 항 | 동치 | 동치 | 3,446 green — 전송층이 먼저 거부 | ③ | — |
| V3-V7-1f·g·h·i · V1-17 · V7-1b·c·d·j | `openCodeBlocks`·`blockKeys`·`claudeBlocks`·`parts`·`segmentCache`·`chatStore` | verify 2와 같음 | — | 잡음 | 잡음 9 | 각 1~25 failed | ④(oracle 파일 변경) | — |
| V3-V7-61a · V7-61b | `visibleText.ts` `Cf` 항 · 엔티티 치환 | 제거 | — | 잡음 | 잡음 2 | red | ④ | — |
| X3-lastIndex | `visibleText.ts` `hasVisibleText` | 맞바꿈 | `new RegExp(LINE_END)` → 모듈 상수(호출 사이 `lastIndex` 공유) | 신규 | 잡음 | red | ⑥ | — |
| X3-bom-any | 같은 함수 입구 | 다른 값 | `startsWith` 검사 없이 첫 BOM을 어디서든 뗌 | 신규 | 잡음 | 1 failed | ⑥ · L2 “맨 앞” 항 | — |
| **X3-bom-all** | 같은 함수 입구 | 다른 값 | 맨 앞 BOM을 **전부** 뗌(`/^﻿+/u`) | 신규 | **못 잡음** | 5,785 green | ⑥ · L2 “하나” 항 | **이행 → D-10** |

- 검산: 시도 36 = 구현자 spec 20(잡음 20) + verify 2 행 13(잡음 11 · 동치 2) + ⑥ 변이 3(잡음 2 · 못 잡음 1).
- D-10 재현(production 파서 `parseMarkdown` hast text): `"﻿﻿\t&nbsp;"` 판정 숨김 · 렌더 `"﻿\t "`(보이는 글자 0) — 지금 판정이 맞다. 변이는 이 입력을 보임으로 바꾼다(코드 블록 `&nbsp;`). 보수 쪽 오판이라 렌더러 대조 퍼징(숨김 ⇒ 렌더 없음)이 구조상 잡지 못한다.
- ⑥ ① 퍼징 탐침: 200,000입력 · 숨김 23,045 · 불일치 0 — 판정 함수 동작 결함 없음.

### ⑦ 전수 잔여 (verify 4로 넘어감)

verify 2 §1 목록 그대로 — EP-2·3·4·6·8·9·10·12·13′·14′·15·16·17 전부 · EP-5 4자리 · EP-7 나머지 10 · EP-18·19 적용 줄 · EP-20·EP-10′ · EP-21·22 나머지 · EP-23 나머지 레인 + 소비처 14 · EP-24 ②~⑥ · EP-25·26 · 등록 변이 VP-03·06·06″·09′·18·20·28′·30·34·44·47·52·66. 이번 verify는 막는 발견(D-10)이 있어 잔여를 넘긴다.

### 2. V-pair closeout

| Pair | 결과 | 근거 |
|---|---|---|
| VP-61″ (MD-01′ ↔ UT-01′) | **PAIR_FAIL** (root) | L1·L3~L9 분기 PASS(R3-* red) · 선택 증거 8 red · 퍼징 단독 4 red. L2 “하나” 항 입력 없음 — D-10 |
| VP-60″ (R-02 ↔ AT-02⁗) | PASS | 28-C 10입력이 `workActivity.test.ts`·`parts.test.ts`에 실재 · R3-* 변이가 같은 oracle에서 red. L2 두-BOM 입력은 AC2⁗ 표 밖(규칙 칸 귀속) |
| VP-17′ · VP-63 (REGRESSION) | PASS | EP-1′ 소비처 재실행 red(④) · 필터 없는 vitest green |
| 그 밖 | verify 2 판정 유지 / 미판정 — ⑦ 잔여 | — |

- AC: AC2⁗ ⚠️(D-10 — L2 항 하나 미잠금, 동작은 정상) · AC14′ ⚠️(이연). 전체 합계는 ⑦ 잔여로 다시 세지 않았다.

### 3. 현재 변경의 운영 gate

0332 verify 4 §3과 같은 HEAD `840efbc6`의 실행을 공유한다 — 가드 6종 PASS · lint 0 error · 19 warning · 트리 변화 0 · typecheck exit 0 · vitest 13,707케이스 중 8 failed(전부 `claude-input.cli.integration.test.ts` root 서명 · verify 2와 같은 집합) · `node --test` 1,298/1,298 · build + smoke 2종 PASS · Electron `check-transcript-history.mjs` exit 0 · `check-transcript-selection.mjs` exit 0(verdict true) · `check-right-panel.mjs` exit 0. `--layout`·`--perf` 미실행(OpenCode CLI 없음 · AC14′ 이연).

- 추가·수정 테스트 3파일 — `check-test-budgets` OK · 퍼징은 결정적 시드(시간 값 없음).

### 4. Repository operation checks

- INDEX 0331 자리표시자 `r3 (구현 — 검증자 기입)` → `ea1e3509`(`git cat-file -t` = commit · `origin/main` 조상 아님). ΔV11 `c46d9255` · review `4faf92d7`도 같은 상태.
- trailer: `c46d9255` Agent·Handoff·Status(designed) · `ea1e3509` Agent·Handoff·Status(implemented)·Criteria-Met(20/21)·Criteria-Pending(AC14′)·Verified-By(pending) — 파싱 그대로.
- `[구현자 기입] r3` 7필드 7/7(설계 리뷰 · 강제 지점 전수 · 잠금(sweep 10/10 · 남긴 항목) · Product/UX · 놓친 문제 · 설계 대비 차이 · 구현 보고 · Review Signals).

### 5. Finding disposition

| # | finding | 분류 · 근거 | disposition | 후속 |
|---|---|---|---|---|
| D-6 · D-7 · D-8 · D-9 | verify 2 발견 | 닫힘 — R3-L1 · R3-L4·L4b · R3-L6 red · ①″ L1·L4·L6 입력 실재 | 닫힘 | — |
| D-10 | L2 “하나” 항에 입력이 없다 — 맨 앞 BOM을 전부 떼는 변이가 green | 이행 — §28-D EP-24 ①″ L2 규칙 칸 “글 맨 앞 U+FEFF 하나는 없는 것으로 본다” ↔ 입력 칸 BOM 하나뿐 | BLOCKING | 구현: L2 입력에 `﻿﻿\t&nbsp;` 숨김 · `﻿﻿[a]: x` 보임을 더한다 — X3-bom-all red |
| N-1 | `hasPartsText` 복사 노출 | 비귀속(0325 D-013) | NON_BLOCKING(계속) | V7-1c red |

### 발견 원장 — verify 3

| ID | disposition | 직전 상태 | 이번 결과 | 직전 기록 | 증거 |
|---|---|---|---|---|---|
| D-6 | BLOCKING | closed 보고 | 닫힘 | — | 새 실행 |
| D-7 | BLOCKING | closed 보고 | 닫힘 | — | 새 실행 |
| D-8 | PLAN_GAP | 열림 | 닫힘 | — | 새 실행 |
| D-9 | PLAN_GAP | 열림 | 닫힘 | — | 새 실행 |
| D-10 | BLOCKING | — | 열림 | — | 새 실행 |
| N-1 | NON_BLOCKING | 열림 | 열림 | — | 새 실행 |

- 직전 기록: D-10은 ΔV11이 처음 쓴 L2 규칙 칸이라 `—`.

### 6. Review Signals

| 리뷰 필요 여부 | 근거 | 검토할 질문 |
|---|---|---|
| 불필요 | `--judge 0331` exit 0 — `F 4 → 1` | — |

- 이전 라운드와 같은 축: D-10은 D-6·D-9와 같은 판정 전처리 축이지만 방향이 반대다(보이는 쪽 오판). 렌더러 대조 퍼징은 숨김 ⇒ 렌더 없음 한 방향이라 이 방향의 항을 구조상 잡지 못한다 — 규칙 칸 항마다 양쪽 입력이 필요하다.
- ⑦ 전수 잔여가 세 회차(verify 1·2·3)와 세 impl 턴(r2·r3 포함)에 걸쳐 그대로다. 잔여 분모(EP-18·19 적용 줄 등)는 한 verify 턴에 돌 수 없는 크기다 — 사용자 결정(2026-12-02): 막는 발견이 없으면 판정 없이 부분 검증으로 기록하고 잔여를 이어 돌린다.
- 반복된 환경 한계: root 컨테이너 Claude CLI 8건(같은 서명) · OpenCode CLI 미설치.
- 독립 축(⑥) 발견: 1(이행 D-10).

### 결론

- 리뷰 필요 여부: 리뷰 불필요 — F 4 → 1.
- 상태: **FAIL** · verify 3회째(창 밖). 라운드 3 → 4, 다음 주체 Claude(구현 — L2 입력 2개).
- pair 결과: root PAIR_FAIL 1(VP-61″) · PASS 3(VP-60″ · VP-17′ · VP-63) · 나머지 미판정(⑦ 잔여).
- BLOCKING: D-10. PLAN_GAP 없음.
- ⑦ 전수 잔여: §1 목록 — verify 4의 ⑦ 범위.

## verify 4 — RETURN_TO_PLAN

> 판정은 아래 [§판정 — verify 4](#판정--verify-4)에 있다. 이 절 앞부분은 진행 턴 기록이다.

**판정 없음 — ⑦ 전수 잔여가 남았다.** round 59 규칙과 사용자 결정(2026-12-02)에 따라, verify 3이 이월한 ⑦ 잔여를 0으로 만들기 전에는 판정하지 않는다. 이번 턴에 돈 범위와 남은 범위를 적고 다음 턴에 같은 verify 4를 잇는다. INDEX는 `impl/IMPL_DONE`, 다음 주체는 검증자로 그대로 둔다.

### 메타(진행분)

| 항목 | 값 |
|---|---|
| 일자 | 2026-12-02 |
| 대상 커밋/range | `16e66bb1..3e163a48`의 0331 커밋 — r4 `3f2c5666`(0332 r5와 공유 · 진행 중) · `3e163a48`. 앱 diff는 테스트(`visibleText.test.ts`)뿐 — 제품 코드 0. PR 브랜치 해시 — `origin/main` 조상 아님 |
| 구현 전 plan 기준 | ΔV11 `c46d9255` — r4의 plan 변경은 `[구현자 기입] r4`와 상태 줄뿐 |
| 확장 창 | verify 4회째 — 창 밖 |
| 독립 축(⑥) | X4-crlf · X4-tab3 · X4-blank-ws(L1·L6·L3 칸 경계 형태 — 구현자 spec 밖) — red 3 |

### 1. 증거 재측정 — 이번 턴 진행분

- 하네스 `mutate.py` · spec·결과 [`verify-r4/`](verify-r4/). 0331 변이는 별도 worktree(같은 HEAD · `node_modules` 공유)에서 돌렸다 — 0332 verify 5 변이와 같은 트리를 쓰지 않는다. 매 spec `# 원복 확인: 모든 파일 원문 그대로`.

| 묶음 | 범위 | 행 | 결과 |
|---|---|---|---|
| `a` ②③④ | 인용 변이(D-10 — X3-bom-all · bom-any · R4-L2 3) · ③ 직전 `동치` 2 · ④ diff가 닿은 `visibleText.test.ts`·`parts.test.ts`·`workActivity.test.ts` oracle의 verify 3 `잡음`(V7-1b~1j · V7-61a·b · V1-17 · R3-L1~L9 · fuzz 4 · def · X3-lastIndex) · ⑥ X4 3 | 42 | 잡음 40 · 동치 2(V7-1a — 빈 text 이어붙임 무변화 `parts.ts` `extendSegment` · V6-45d — 전송층 `session-load.ts`가 같은 식으로 먼저 거부, verify 2·3 근거 그대로) |
| `r7-e2` ⑦ EP-2 | `claudeBlocks.ts` 도구 블록 병합·키·gap | 9 | 잡음 7 · **못 잡음 2(R7-E2-4 — 병합한 첫 도구 블록에 뒤 블록의 `gap`을 씀 · R7-E2-keys — 병합 키 목록 변이, 둘 다 chat 3,568 green — 분류 대기)** |

- 인용 변이 D-10: X3-bom-all · X3-bom-any · R4-L2-bom-all · bom-any · none 모두 red → **D-10 닫힘(진행 중 관측 — 판정은 잔여 0 뒤)**.
- R7-E2-4 · R7-E2-keys: 앞은 문서 맨 앞 도구 묶음(앞 블록 gap 0)에 다음 도구 블록이 합쳐지면 gap이 바뀌는 형태다. EP-2 규칙 칸 원문으로 이행·확장을 가르는 것은 다음 턴에 한다.

### ⑦ 전수 잔여 — 다음 턴

| 상태 | 묶음 |
|---|---|
| 실행 중 · 대기열 | `r7-e3`(EP-3 14) · `r7-e45`(EP-4·5 20) · `r7-e6`(EP-6 8) · `r7-e7`(EP-7 나머지 16) · `r7-e8`(EP-8 3 — 나머지 자리는 소멸: 옛 이름 검색 0줄) · `r7-e20`(EP-20 9) · `r7-e23`(EP-23 소비처 14자리 + 두 번째 회복 경로 3 + `useWorkerRetry` 4 = 21) · `r7-e2122`(EP-21 deferredBody·history-page 11 · EP-22 4자리 5 = 16) |
| spec 미작성 | EP-9 · EP-12 · EP-13′ · EP-14′ · EP-15 · EP-16 · EP-17 · EP-18 · EP-19(153자리 — `evidence/site-inventory.json`) · EP-21 나머지(`session-load.ts` · `chatStore.ts` 3자리) · EP-24 ②~⑥ · EP-25 · EP-26 · EP-10′ 5자리 · 등록 변이 VP-03·06·06″·09′·18·20·28′·30·34·44·47·66 |

- 남은 수: 대기열 8묶음(108변이) + spec 미작성 17범위.

### 3. 운영 gate(공유)

0332 verify 5 §3과 같은 실행(HEAD `18d4c460` — 0331 r4 `3e163a48` 포함): 가드 6종 PASS · lint 0 error · typecheck PASS · vitest 기준선 실패만(`claude-input.cli.integration.test.ts` 8) · `node --test` 1,298/1,298 · build·smoke 2종 PASS. 0331 전용 Electron 도구(`check-transcript-history` · `check-transcript-selection`)는 판정 턴에 돌린다.

### 4. Repository operation checks(진행분)

- INDEX 0331 자리표시자 `(r4 구현 — 검증자 기입)` → `3f2c5666` · `3e163a48`(`git cat-file -t` = commit · `origin/main` 조상 아님).
- trailer: `3e163a48` Agent·Handoff·Status(implemented)·Criteria-Met(20/21)·Criteria-Pending(AC14′)·Verified-By(pending)·Co-Authored-By·Claude-Session — 파싱 그대로.

### 1′. 증거 재측정 — 이어서(2026-12-03)

**판정 없음 그대로 — ⑦ 잔여 중 spec 미작성 17범위가 남았다.** 대기열 8묶음은 모두 돌았다. vitest 못 잡음 29행(EP-6 5행은 Electron 정본 oracle로 다시 재는 중 · 나머지 24행 아래 분류)이 나왔지만 판정은 잔여 0 뒤에 쓴다. 하네스·원복은 1절과 같다(별도 worktree, HEAD `c8c8d66` — 0331 제품 코드는 `3e163a48`과 같다: `git diff 18d4c460..c8c8d66 -- app`은 우측 패널 15파일뿐). 결과 [`verify-r4/`](verify-r4/).

| 묶음 | 범위 | 행 | 결과 |
|---|---|---|---|
| `r7-e3` | EP-3′ 10자리 | 14 | 잡음 7 · 못 잡음 7 |
| `r7-e45` | EP-4 3자리 · EP-5′ 6자리 | 20 | 잡음 12 · 못 잡음 8 |
| `r7-e6` + `r7-e6el` | EP-6 7자리 — vitest 뒤 green 5행을 VP-06′ 정본 oracle(`check-transcript-history.mjs`)로 다시 | 8 + 5 | vitest 잡음 3 · Electron 진행 중(아래) |
| `r7-e7` + `r7-e7b` | EP-7 12자리 | 16 | 잡음 13 · 못 잡음 3 |
| `r7-e8` | EP-8 남은 3자리 | 3 | 잡음 2 · 못 잡음 1 |
| `r7-e20` | EP-20 | 9 | 잡음 9 |
| `r7-e2122` | EP-21 deferredBody·history-page 11 · EP-22 5 | 16 | 잡음 14 · 못 잡음 2 |
| `r7-e23` | EP-23 소비처 14 · 두 번째 회복 경로 3 · `useWorkerRetry` 4 | 21 | 잡음 20 · 못 잡음 1 |

못 잡음 분류(판정 전 — 근거는 자리 문장 인용 여부):

| ID | 자리 · 바꾼 것 | 분류 | 근거 |
|---|---|---|---|
| R7-E2-4 | `claudeBlocks.ts` 병합 블록에 뒤 블록 `gap` | 이행 | EP-2 ④ “병합 블록 gap = 첫 블록 gap” |
| R7-E2-keys | 병합 `partKeys` 누적 제거 | 확장 | `partKeys`는 재사용 판정 키 — ⑤의 소유 키(`registerToolOwners`)와 다르다 |
| R7-E3-spinner | `DeferredBody.tsx` 스피너 → `null` | 이행 | EP-3 ③ “표시(스피너·오류·재시도)” |
| R7-E3-claude · oc · user | `Timeline.tsx`(Claude·OpenCode) · `UserMessage.tsx`의 `<DeferredBody>` → `null` | 이행 3 | EP-3 ④⑤⑥ 자리. VP-03 좌표(`TranscriptViewport.body.test.ts`)는 `createElement(DeferredBody)`를 직접 그려 세 자리가 실행 구간 밖이다 |
| R7-E3-cached · leave1 | `loadSession` 캐시 경로 · `leaveSearch` IPC 없는 복귀의 자동 시작 제거 | 확장 2 | EP-3′ 자리는 “페이지·로드 응답을 반영하는 지점”(`sessionApi.load·page` 5줄) — 둘은 응답 반영이 아니다 |
| R7-E3-failedskip | 실패한 본문도 다음 커밋에 자동 재요청 | 확장 | “실패만 재시도 버튼”이 자동 재요청 금지를 뜻하는지 해석이 필요하다 |
| R7-E4-height | `HISTORY_HEAD_HEIGHT = ''` | 이행 | EP-4 “고정 높이” — 좌표 `AC4 keeps one height class`는 상태마다 같은 값인지만 본다 |
| R7-E5-head2 | `height <= viewport` 항 제거 | 이행 | EP-5 “또는 `scrollHeight ≤ clientHeight`” |
| R7-E5-gate · settle1~3 · commit | 요청 관문 `headInView` 항 · 정착 뒤 `requestHead` 3곳 · commit 뒤 rAF 판정 | 이행 5 | EP-5 ① 관문 · ⑤ “commit 뒤 정착” · 판정 시점 “commit 뒤 앵커 정착” |
| R7-E5-store-unit | `automatic !== true ‖ withinHistoryUnit` → `true` | 이행 | EP-5′ ⑥ store 관문의 자동/수동 판정 · EP-7 “창은 `withinTurn`·`withinUnit`만 유휴 채움” |
| R7-E7-4a · 4c · 4d | `history-page.ts` 커서 값 개수 · 하한 검사 · 하한 아래 `edge` | 이행 3 | EP-7 ④ “`readCursor`(8번째 값·하한 검사)” · ③ “`edge`(하한 → `withinUnit`)”. oracle에 `turn-page.db.test.ts`(24/24 실행 확인)가 들었다 |
| R7-E8-7 | `WorkerMarkdownTail.tsx:147` `painted === covered` 항 | 확장 | `complete`는 `data-markdown-tail` 표지만 바꾼다 — EP-8 “원문 폴백 0”의 운반 줄이 아니다 |
| R7-E2122-S21-4b · 4f | `deferredBody.ts` 중간 조각 `bytes` 변화 · `done`↔`nextOffset` 검사 | 확장 2 | VP-51이 열거한 검사는 `bytes ≤ 0`·`nextOffset > bytes`(S21-4g red)다 |
| R7-E23-U3 | `useWorkerRetry.ts` `starting === serial` 가드 | 확장 | 옛 시작의 지각 응답 가드 — EP-23 규칙 칸이 적지 않은 경쟁 순서 |

- 분류 합계(EP-6 제외 24행): 이행 16 · 확장 8 · 동치 0. verify 4회째라 확장 8은 판정 때 `NEXT_HANDOFF(확장)`이고, 이행 16은 판정 때 `BLOCKING`이다.
- EP-6 `r7-e6el`(Electron): `virtualizer` red · `viewport-RO` green — 나머지 3행은 실행 중이다. red는 실패 행 이름을 다시 읽어 `잡음`으로 셀 수 있는지 다음 턴에 확인한다(이번 실행은 출력을 버렸다).

### ⑦ 전수 잔여 — 다음 턴(갱신)

| 상태 | 범위 |
|---|---|
| 실행 중 | `r7-e6el2` — red 2행(`virtualizer` · `layout-microtask`)을 출력 보존 oracle(`history-oracle.sh`)로 다시 재서 실패 이유를 읽는다 |
| spec 미작성 | EP-9 · EP-12 · EP-13′ · EP-14′ · EP-15 · EP-16 · EP-17 · EP-18 · EP-19(153자리) · EP-21 나머지(`session-load.ts` · `chatStore.ts` 3자리) · EP-24 ②~⑥ · EP-25 · EP-26 · EP-10′ 5자리 · 등록 변이 VP-03·06·06″·09′·18·20·28′·30·34·44·47·66 |

- `r7-e6el` 결과(Electron, 2026-12-03): `virtualizer` red · `layout-microtask` red · `viewport-RO` · `anchor-change` · `rendered-anchor` green. red 둘은 출력을 버린 실행이라 아직 `잡음`으로 세지 않는다. green 셋은 판정 때 자리 문장 인용 여부로 분류한다. 기준 실행(변이 없음)은 exit 0이다.
- 남은 수: spec 미작성 17범위 + Electron 재측정 2행 + EP-6 green 3행 분류.

### 1″. 증거 재측정 — 이어서(2026-12-03, 둘째 턴)

**판정 없음 그대로 — ⑦ 잔여 중 spec 미작성 범위가 남았다.** 이번 턴에 EP-25 · EP-26 · EP-15 · EP-6 Electron 재측정을 닫았다. 하네스·원복은 1절과 같다(HEAD `5a7a9a76` — 0331 제품 코드는 `3e163a48`과 같다). 결과 [`verify-r4/`](verify-r4/).

| 묶음 | 범위 | 행 | 결과 |
|---|---|---|---|
| `r7-e25` | EP-25 Markdown 워커 번들의 DOM 없는 디코더 — alias · 해석 대상 · 플러그인 | 3 | 잡음 2 · 동치 1(`R7-E25-plugins` — 플러그인을 빼면 alias가 남아 같은 디코더를 고른다. plan V8-3이 이 자리를 alias 행으로 잠근다) |
| `r7-e26` | EP-26 성능 판정의 장기 작업 기록 — `perf.mjs:83` · `:82` · `judge-without-budget.mjs:43` · `:52` | 6 | 잡음 3 · 동치 3(`:82` — `:83`이 같은 기록을 먼저 거부 · `:43err` · `:52err` — `row.error`가 있는 행은 앞 검사에서 이미 실패). oracle [`ep26-oracle.mjs`](verify-r4/ep26-oracle.mjs) — `r2-body-abb3b364.ndjson` 기록에서 원래 오류 26 · 도구 오류 1, `start:-1` 기록을 잡는다 |
| `r7-e15` + `r7-el-batch` | EP-15 단일 `scrollTop` 쓰기 지점 — 모드 선택 · 소유자 | 6 + 2 | 잡음 4 · **동치 2**(아래) |
| `r7-e6el2` + `r7-el-batch` | EP-6 Electron 재측정 — `virtualizer` · `layout-microtask` | 2 + 2 | `virtualizer` 잡음(두 실행 모두 red) · `layout-microtask` **못 잡음 — 4회 중 red 1**(첫 실행만 red, el2 · el3a · el3b green — 첫 red는 실패 이유를 버린 실행이라 `잡음`으로 세지 않는다) |

- EP-15 동치 2. `R7-E15-virt-owner`(`'virtualizer'` → `'viewport'`) · `R7-E15-pinned`(`'instant'` 제거)는 vitest와 Electron(`check-transcript-history`) 둘 다 green이다. 근거:
  - renderer 전체에 `scroll-behavior` · `scroll-smooth` · `scrollBehavior`가 0건이다(`rg` · 테스트 제외). 그래서 `scrollTo({ behavior: 'instant' })`와 `scrollTop =`이 같다.
  - 가상화기 `scrollToFn`은 측정 보정에서 `behavior`를 비워 부른다. 이 transcript는 `scrollToIndex` · `scrollToOffset`을 부르지 않는다(`rg` 0건). 그래서 `'viewport'` 소유자도 `mode`가 비어 `scrollTop =` 경로를 탄다.
  - `applyScrollWrite`(`scrollCorrection.ts:80-86`)는 보정 중 `anchor`가 아닌 소유자를 모두 막고, `historyReading` 중에는 `claude` · `opencode`만 막는다. 그래서 `virtualizer`와 `viewport`의 차단 결과가 같다.
- EP-6 green 3행(`viewport-RO` `:1168` · `anchor-change` `:1190` · `rendered-anchor` `:1264`)과 `layout-microtask`(`flushAnchorRestore()` 제거)는 Electron에서도 green이다. 보정 중 `:1255` microtask effect가 매 커밋 앵커 복원을 다시 부르므로 앞 셋이 빠져도 같은 프레임에 복원될 수 있다. 다만 이것은 코드 근거로 증명하지 못했다. 그래서 판정 때 EP-6 자리 문장을 인용해 넷을 이행으로 센다.

### ⑦ 전수 잔여 — 다음 턴(갱신 2)

| 상태 | 범위 |
|---|---|
| spec 미작성 | EP-9 · EP-12 · EP-13′ · EP-14′ · EP-16 · EP-17 · EP-18 · EP-19(153자리 — `evidence/site-inventory.json`) · EP-21 나머지(`session-load.ts` · `chatStore.ts` 3자리) · EP-24 ②~⑥ · EP-10′ 5자리 · 등록 변이 VP-03·06·06″·09′·18·20·28′·30·34·44·47·66 |

- 남은 수: spec 미작성 12범위(EP 11 + 등록 변이 12 pair). 이번 턴에 닫은 범위: EP-25 · EP-26 · EP-15 · EP-6 Electron 재측정. 동치 8 = 앞 진행분 2(V7-1a · V6-45d) · EP-25 1 · EP-26 3 · EP-15 2.
- 지금까지 못 잡음 분류(판정 전): 이행 16 + EP-6 Electron green 4(이행 예정) · 확장 8 · 동치 8(①~⑦ 진행분).

### 1‴. 증거 재측정 — 이어서(2026-12-03, 셋째 턴)

| 묶음 | 범위 | 행 | 결과 |
|---|---|---|---|
| `r7-b1` | EP-24 ②~⑦ · EP-10′ 5자리 · EP-21 `session-load.ts`·`chatStore.ts` | 21 | 잡음 19 · **못 잡음 2 — 이행**(`R7-E21-sl-a` 세대 항 · `sl-b` `query.offset >= result.bytes` 항. EP-21 자리 문장 "범위·`done`은 응답 `bytes` 기준" · "세대가 다르면 offset 0부터 다시"를 운반) |
| `r7-e9` | EP-9 21자리 | 21 | 잡음 11 · 못 잡음 10 — **분류 미완**. 정본 oracle `--layout` 재실행(`r7-e9el`)은 돌리지 않았다 |
| `r7-e14` | EP-14′ 10자리 | 12 | 잡음 6 · 못 잡음 6 — **분류 미완**. `vitest related` 재실행(`r7-e14b`)은 돌리지 않았다 |
| `r7-e13` | EP-13′ 16행 중 5행 | 5 | 잡음 3 · 못 잡음 2(`R7-E13-3` `deferredBody.ts` `nextOffset` 대조 · `R7-E13-4a` `protocol.ts` 요청 키 offset) — 분류 미완 · 11행 미실행 |
| `r7-e16` | EP-16 18행 중 2행 | 2 | 잡음 2 · 16행 미실행 |
| `r7-e17` | EP-17 6행 중 2행 | 2 | 못 잡음 2(`R7-E17-1` 전환 중 `pauseEntryMotion` · `R7-E17-2a` 고정 판정의 `!transitioning` 항) — 분류 미완 · 4행 미실행 |
| `r7-reg-el` | 등록 변이 Electron 행 | 2 | `VP06-raf-el` 잡음 · `VP06pp-pull-el` **무효**(실행을 중단해 exit 143 — 재실행 필요) |

- `--layout` 전제인 OpenCode CLI 1.18.27을 scratchpad에 다시 설치했다([`layout-oracle.sh`](verify-r4/layout-oracle.sh)). 변이 없는 기준 실행 exit 0([`r7-layout-base.log`](verify-r4/r7-layout-base.log)).
- EP-18·19 자리 목록은 현재 HEAD와 어긋난다. `node docs/handoff/0331-transcript-feedback-followup/evidence/check-sites.mjs` → `errors / G1 블록 간격` 첫 검색에서 `미분류 9 · 목록만 20`으로 멈춘다. 기록된 검색 20개를 현재 HEAD에서 다시 돌려 운반 줄마다 기본 변이 1개를 뽑으면 중복을 빼고 1,112행이다(`app/src` 683 · `app/scripts` 429 — [`r7-census/`](verify-r4/r7-census/)).
- 변이 한 행의 실측 비용: oracle이 `features/chat`+`shared` 전체(6,669케이스)라 4묶음 병렬에서 한 행 3.7~5분이다(`r7-e13` 5행 18분 · `r7-e16` 2행 10분). 1,112행이면 직렬 70시간 이상이다.
- **사용자 결정(2026-12-03)**: "설계를 어떻게 했길래 테스트를 10시간 넘게 하도록 두나? 이런식의 테스트는 허용할 수 없다" · "1시간 안팎도 과하다 왜 그렇게 오래걸리나". 남은 묶음을 모두 멈추고(원복 확인 — worktree 4개 변경 0 뒤 제거) ⑦ 잔여를 남긴 채 판정한다. 잔여를 0으로 만들지 않고 판정하는 근거는 이 결정이다.

## 판정 — verify 4

**판정: RETURN_TO_PLAN.** root PLAN_GAP은 D-11이다. EP-18·19의 §10 자리 목록이 열려 있고(구현이 자리를 더하게 한 문장), 현재 코드와 어긋나며(G1 미분류 9 · 목록만 20), 한 verify에 돌 수 없는 크기다(1,112행 · 직렬 70시간 이상). 이행 결함 7건(D-12~D-18 · 못 잡음 22행)도 BLOCKING이지만, 설계자가 먼저다. D-10은 닫혔다. ⑦ 잔여는 사용자 결정(2026-12-03)에 따라 남긴다 — 아래 목록이 다음 verify의 ③·⑦ 범위다.

### 메타(판정)

| 항목 | 값 |
|---|---|
| 일자 | 2026-12-03 |
| 대상 커밋/range | `16e66bb1..3e163a48`의 0331 커밋(위 메타(진행분)) — 제품 코드는 진행 턴마다 `3e163a48`과 같았다 |
| 구현 전 plan 기준 | ΔV11 `c46d9255` |
| V mode / 유효 V | `Delta V` / V1 + ΔV1 … ΔV11 |
| 라운드 | 4 → 5 |
| 상태 | RETURN_TO_PLAN |
| 확장 창 | verify 4회째 — 창 밖. 확장 8은 `NEXT_HANDOFF(확장)` |
| 독립 축(⑥) | X4-crlf · X4-tab3 · X4-blank-ws — red 3(§1) |
| 열거 sweep(⑦) | 진행분: §1·1′·1″·1‴의 묶음. **잔여 있음** — 아래 표. 사용자 결정으로 남긴다 |
| 발견 분류 | 이행 7건(22행) · PLAN_GAP 1 · 현재 0 · 확장 8 · 동치 8 · 분류 미완 20행 · 비귀속 1(N-1 계속) |
| 구현 주체·문맥 | 설계자(ΔV11) = 구현자(r4) = 검증자(Claude) |

### 0. plan validity — PLAN_GAP D-11

| 근거 | 관측 |
|---|---|
| 목록이 열려 있다 | §22-A EP-18 "구현에서 새로 생긴 receipt·키의 쓰기/읽기·전달은 그 **실제 식별자**로 main/shared/renderer 전역 검색 후 위치를 추가하고" · §22-B EP-19 "제품 코드를 재배치하면 검색 결과와 목록의 차이를 확인해 새 자리와 제외 사유를 기록한다" — 분모를 구현자가 늘린다 |
| 목록이 낡았다 | `check-sites.mjs` → `errors / G1` `미분류 9 · 목록만 20`(`claudeBlocks.ts` 줄 이동 · `deferredBody.ts:33`) |
| 목록이 너무 크다 | 검색 20개 → 운반 줄 1,112(`app/scripts` 계측기 429 포함). 계측기 줄은 EP-26·VP-66(b)이 따로 잠근다 |

- AGENTS §공통 V "목록을 고정하지 않은 pair에서 … `PLAN_GAP`으로 돌려 설계자가 그 pair의 목록을 한 번에 고정한다"에 해당한다.

### 1. 못 잡음 분류 — 판정 반영

| ID | 분류 | 묶은 행 | 어긴 원문 |
|---|---|---|---|
| D-12 | 이행 | `R7-E2-4` | EP-2 ④ "병합 블록 gap = 첫 블록 gap" |
| D-13 | 이행 | `R7-E3-spinner` · `R7-E3-claude` · `oc` · `user` | EP-3 ③ "표시(스피너·오류·재시도)" · ④⑤⑥ 자리. VP-03 좌표가 `DeferredBody`를 직접 그려 세 배치 자리가 실행 구간 밖이다 |
| D-14 | 이행 | `R7-E4-height` | EP-4 "고정 높이" |
| D-15 | 이행 | `R7-E5-head2` · `gate` · `settle1~3` · `commit` · `store-unit` | EP-5 "또는 `scrollHeight ≤ clientHeight`" · ① 관문 · ⑤ "commit 뒤 정착" · EP-5′ ⑥ store 관문 |
| D-16 | 이행 | EP-6 `viewport-RO` · `anchor-change` · `rendered-anchor` · `layout-microtask`(Electron green — 4회 중 red 1) | EP-6 자리 문장(`:1168` · `:1190` · `:1264` · `flushAnchorRestore`). `:1255` microtask가 같은 복원을 다시 부른다는 동치는 증명하지 못했다 |
| D-17 | 이행 | `R7-E7-4a` · `4c` · `4d` | EP-7 ④ "`readCursor`(8번째 값·하한 검사)" · ③ "`edge`(하한 → `withinUnit`)" |
| D-18 | 이행 | `R7-E21-sl-a` · `sl-b` | EP-21 "범위·`done`은 응답 `bytes` 기준" · "세대가 다르면 offset 0부터 다시" |
| 확장 8 | 확장 | `R7-E2-keys` · `R7-E3-cached` · `leave1` · `failedskip` · `R7-E8-7` · `R7-E2122-S21-4b` · `4f` · `R7-E23-U3` | §1′ 표 근거 그대로 — `NEXT_HANDOFF(확장)` |
| 분류 미완 20 | — | EP-9 10 · EP-14′ 6 · EP-13′ 2 · EP-17 2 | 정본 oracle 재실행 전이다. 다음 verify ③에서 같은 행을 다시 돌려 분류한다 |

- 검산: 못 잡음 50행 = 이행 22 + 확장 8 + 분류 미완 20. EP-6 `layout-microtask`의 첫 red(출력을 버린 실행)와 무효 행 `VP06pp`는 못 잡음으로 세지 않았다.

### ⑦ 전수 잔여 — 다음 verify로 넘김(사용자 결정)

| 범위 | 남은 것 |
|---|---|
| EP-18 · EP-19 | ΔV12가 고정할 새 목록으로 대체한다 — 옛 1,112행은 돌리지 않는다 |
| EP-9 | Electron `--layout` 재실행 10행(`r7-e9el.jsonl`) |
| EP-12 · EP-13′ · EP-16 · EP-17 | 9행(`r7-e12.jsonl`) · 11행 · 16행 · 4행 |
| EP-14′ | `vitest related` 재실행 6행(`r7-e14b.jsonl`) |
| 등록 변이 | vitest 행(`r7-reg.jsonl`) · Electron `VP06pp`(무효 재실행) · VP-30 · VP-34 ×2 · VP-44 · VP-47 |

- 잔여의 oracle은 변이 자리를 지나는 단일 테스트 파일로 좁혀야 몇 분 안에 돈다. 그 좌표는 ΔV12가 적는다. Electron 행은 시나리오 선택이 없어 한 행 약 6.5분이다 — 시나리오 선택을 더하는 것은 새 실행 모드라 사용자 승인이 필요하다.

### 2. V-pair closeout

| Pair | 결과 | 근거 |
|---|---|---|
| VP-61″ | PASS | D-10 인용 변이 5개 red(§1 `a`) |
| EP-2·3·4·5·6·7·21의 자리를 쓰는 pair(VP-01 · VP-03 · VP-04 · VP-05 · VP-06 · VP-07 · VP-45 · VP-51 등) | PAIR_FAIL (root) | D-12~D-18 |
| VP-36~39(EP-18) · VP-40~42(EP-19) | BLOCKED_BY: D-11 | 분모가 고정되지 않아 판정할 수 없다 |
| 그 밖 | 미판정 | ⑦ 잔여 |

### 3. 운영 gate

§3 운영 gate(공유) 그대로 — 0332 verify 5 §3 실행. 0331 Electron 도구는 변이 없는 기준 실행만 돌렸다(`check-transcript-history.mjs` exit 0 · `--layout` exit 0). `check-transcript-selection.mjs`는 돌리지 않았다. PASS 판정이 아니라 판정을 바꾸지 않는다.

### 4. Repository operation checks

- §4(진행분) 그대로. 진행 턴 커밋 `5044777b` · `7d51f7cc` · `b7da1d0c`는 `Agent`·`Handoff`만 달았다(회차·라운드로 세지 않음).
- INDEX: 이 커밋에서 `verify/RETURN_TO_PLAN` · 라운드 5 · 다음 주체 Claude(설계)로 고친다.

### 5. Finding disposition

| # | finding | 분류 | disposition | 후속 |
|---|---|---|---|---|
| D-10 | L2 "하나" 항 입력 | 닫힘 | 닫힘 | — |
| D-11 | EP-18·19 §10 자리 목록 — 열림 · 낡음 · 과대 | 이행(plan 내부 — 목록 미고정) | PLAN_GAP | ΔV12: 운반 자리를 production 계약 edge로 다시 고정하고 자리마다 단일 테스트 파일 oracle을 적는다. 목록을 늘리는 문장을 지운다 |
| D-12~D-18 | §1 표 | 이행 | BLOCKING | 다음 구현이 자리마다 입력·단언을 더해 해당 변이를 red로 만든다 |
| 확장 8 | §1 표 | 확장(창 밖) | NEXT_HANDOFF(확장) | INDEX 후보 표 1행 |
| N-1 | `hasPartsText` 복사 노출 | 비귀속 | NON_BLOCKING(계속) | — |

### 발견 원장 — verify 4

| ID | disposition | 직전 상태 | 이번 결과 | 직전 기록 | 증거 |
|---|---|---|---|---|---|
| D-10 | BLOCKING | closed 보고 | 닫힘 | — | 새 실행 |
| D-11 | PLAN_GAP | — | 열림 | 명시 이월 | 새 실행 |
| D-12 | BLOCKING | — | 열림 | 명시 이월 | 새 실행 |
| D-13 | BLOCKING | — | 열림 | 명시 이월 | 새 실행 |
| D-14 | BLOCKING | — | 열림 | 명시 이월 | 새 실행 |
| D-15 | BLOCKING | — | 열림 | 명시 이월 | 새 실행 |
| D-16 | BLOCKING | — | 열림 | 명시 이월 | 새 실행 |
| D-17 | BLOCKING | — | 열림 | 명시 이월 | 새 실행 |
| D-18 | BLOCKING | — | 열림 | 명시 이월 | 새 실행 |
| N-1 | NON_BLOCKING | 열림 | 열림 | — | 새 실행 |

- 직전 기록: D-11~D-18의 범위는 verify 1·2·3이 ⑦ 잔여로 명시 이월했다(verify 3 §⑦).

### 6. Review Signals

| 리뷰 필요 여부 | 근거 | 검토할 질문 |
|---|---|---|
| 필수 | `review_metrics.py --judge 0331` exit 3 — `F 1 → 8 줄지 않음` | 이행 결함 22행이 verify 1~3 동안 ⑦ 잔여로 이월된 채 남은 까닭은, plan이 §10 자리 목록을 열어 두고(구현이 더함) 변이마다 스위트 전체를 oracle로 두어 ⑦ 한 회가 수십 시간이 된 데 있다. plan·verify 지침에 §10 자리 수와 ⑦ 실행 시간의 상한, 그리고 자리별 단일 파일 oracle을 요구해야 하는가 |

- 이전 라운드와 같은 축: ⑦ 잔여가 verify 1·2·3·4 네 회차에 걸쳐 남았다. 이번 회차에 잔여 일부를 돌리자 이행 22행이 한꺼번에 나왔다.
- 반복된 환경 한계: 4 CPU에 부하 13~17. 변이 한 행 3.7~5분(스위트 6,669케이스). Electron oracle은 시나리오 선택이 없어 한 행 약 6.5분이다.
- 사용자 결정(2026-12-03): 10시간은 물론 1시간 안팎의 테스트도 받아들이지 않는다.
- 독립 축(⑥) 발견: 0(X4 3행 모두 red).

### 결론

- 리뷰 필요 여부: **필수** — F 1 → 8. 다음 재구현 전에 `handoff-review`를 한다.
- 상태: **RETURN_TO_PLAN** · verify 4회째(창 밖). 라운드 4 → 5, 다음 주체 Claude(설계 — ΔV12).
- PLAN_GAP: D-11(EP-18·19 자리 목록). BLOCKING: D-12~D-18(이행 22행 — ΔV12 뒤 구현이 닫는다).
- pair 결과: PASS 1(VP-61″) · root PAIR_FAIL(EP-2·3·4·5·6·7·21의 자리를 쓰는 pair) · BLOCKED_BY D-11(VP-36~42) · 나머지 미판정.
- ⑦ 잔여: 위 표 — 사용자 결정으로 남겼다. PASS가 아니다.
