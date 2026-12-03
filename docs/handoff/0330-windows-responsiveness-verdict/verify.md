# verify 6 — ΔV8(W-054·055) · r6 · 기계 범위

**판정: PASS(ΔV5~ΔV8 기계 범위).** 막는 발견 0. REQUIRED VP-23 PASS, REGRESSION VP-24 PASS, VP-25는 verify 5 PASS를 좌표로 유지(ΔV8 NOT_REQUIRED). 확장 창: ΔV5 노드의 두 번째 verify라 창 안 — 확장 후보 0. WU-W(VP-01~07·AC1~AC6)는 1단계 실측 중지 상태라 판정 대상이 아니다(§26).

| 항목 | 관측 |
|---|---|
| 기준선 | 설계 `7b2b9258`(ΔV8)와 구현 `96eb8c05`(r6)가 분리됨. r6의 plan 변경은 `[구현자 기입]` r6 블록과 파생 이슈 상태 칸뿐 — Decision·AC·§10·V 행 무변경. 추출기 `windows-observe.mjs` diff 0 |
| VP-23 UT | `node --test scripts/windows-observe.test.mjs` 15/15. verify 5 spec 147 재실행(격리 worktree, 같은 시험 파일 — `diff -q` 일치) → red 124 · green 22 · SKIP 1. [`mutations.tsv`](evidence/verify6/mutations.tsv) |
| VP-24 IT | `observe output passes the verdict reader (AR-06)` — W2 확인 값 행 3개가 CLI → 판독기에서 `reading-offset` 셀 n 3·`missing` 아님 |
| VP-25 ST | verify 5 PASS([`vp25-prerun.txt`](evidence/verify5/vp25-prerun.txt)) — r6가 진단 diff·빌드를 바꾸지 않았다 |
| ② 닫는 이슈 인용 변이 | D6~D10 인용 18개(`277-if1`·`250-spread1`·`252-if1`·`E6-line`·`192-or3/4/5`·`E7-skip`·`E7-env`·`262-if2/and3/and4`·`29-and1`·`42-and1`·`47-and2`·`135-and2`·`59-or2`·`E4-pd`·`264-nullish1`) 전부 red |
| ③ 직전 못 잡음 | 53 재실행 → 31 red · 22 green. green 22 = W-055 경계 16 + 동치 6(verify 5 분류) — 이행 0 |
| ④ 직전 잡음 | oracle 파일이 바뀌어 93행 전부 재실행 — red → green 0(덮개 회귀 없음) |
| ⑦ sweep | ΔV8 새 항목 E9 ①~⑦과 선택 적대 증거 A-E9①(`196-ternary3`)·A-E9⑤(`256-ternary2`)·A-E9⑥(`259-if1`) — 13/13 red. 전수 잔여 0 |
| ⑥ 독립 축 | 실제 1단계 W2 실행표(`runs-w2.tsv` — 36 run · before/after · 확인 값 18)를 현재 추출기로 다시 뽑았다 → `observations-w2.jsonl` 180행·`manifest-w2.json`과 **바이트 동일**(`cmp`). E9 ①(pair side)·E6(확인 값 파일)을 실제 입력으로 지난다. [`axis6-reextract.txt`](evidence/verify6/axis6-reextract.txt). 발견 0 |

### §8 gate (app 소스 = `7d7a3991` · scripts = `96eb8c05`)

| gate | 결과 |
|---|---|
| 가드 6 | verify 5와 같음 — compositor-rules 1 = 추적 밖 `.ko.ts.swp`(환경) · 나머지 exit 0 · doc-inventory 재확인 exit 0 |
| lint · typecheck | eslint 오류 0·경고 19 · tsc 3분할 exit 0 · r6 시험 파일 eslint 0 |
| vitest | 1,213파일 — 통과 1,210 · 실패 1 · skip 2 · 오류 2. 실패 = `managed-mcp.cli.integration.test.ts`(OpenCode 실제 CLI — MCP 2개 `disabled` 대기, 단독 재실행 130s에도 재현). r6 변경과 차집합 ∅(r6는 vitest 집합 밖 파일만 바꿨다). PATH의 CLI는 1.19.0, 0333 실측은 1.18.27 — 0333 소유 시험이라 0333 verify가 판정한다 |
| `node --test` | 1,292 — 통과 1,286 · 실패 6 = 전부 `ERR_UNKNOWN_FILE_EXTENSION`(`.ts`·`.mts`, Node 22.15.1). verify 4 대비 추가 1(`check-right-panel.test.mjs` — 0332가 더한 `.mts`, 같은 서명) |
| build · smoke | `electron-vite build` exit 0 · `smoke-hosts` OK · `smoke-preload` OK(다리 키 7) |

### 발견 원장 — verify 6

| ID | disposition | 직전 상태 | 이번 결과 | 직전 기록 | 증거 |
|---|---|---|---|---|---|
| D6 | BLOCKING | closed 보고 | 닫힘 | — | 새 실행 |
| D7 | BLOCKING | closed 보고 | 닫힘 | — | 새 실행 |
| D8 | BLOCKING | closed 보고 | 닫힘 | — | 새 실행 |
| D9 | BLOCKING | closed 보고 | 닫힘 | — | 새 실행 |
| D10 | BLOCKING | closed 보고 | 닫힘 | — | 새 실행 |
| D11 | PLAN_GAP | 열림 | 닫힘 | — | 새 실행 |

### 14. Review Signals

- 사실: round 60 항 변이 규칙의 첫 impl 적용(r6)에서 이행·채택 31건이 모두 잠겼다. 독립 축은 실제 입력 재추출로 발견 0.
- 반복된 환경 한계: Windows에서 `mutate.py`·`review_metrics.py` 우회(후보 표 — review round 61) · Node 22.15의 `.ts` 미지원.
- 리뷰 필요 여부: **불필요** — `review_metrics.py --judge 0330` → `불필요 · F(verify 6) = 0`(exit 0, Windows 경로 정규화 래퍼로 실행).


# verify 5 — ΔV5(W-046~049) + ΔV6 rev 2(W-050~052) + ΔV7(W-053) · r5 · 기계 범위

**판정: RETURN_TO_PLAN.** 막는 발견 6(이행 D6~D10 · 확장 D11 창 안). VP-25 PASS(이번 턴 Windows 실측), VP-23·VP-24는 항 변이 53건이 살아남아 PAIR_FAIL. 확장 창: verify 5회째지만 ΔV5는 사용자 결정 ΔV라 그 NEW 노드(MD-07·AR-06·SD-03) 범위는 창 안이다 — 확장 후보는 PLAN_GAP. WU-W(VP-01~07·AC1~AC6)는 1단계 실측 중이라 이번 판정 대상이 아니다(§26).

| 항목 | 관측 |
|---|---|
| 기준선 | 설계 `cb9d4632`(ΔV6)·`1c4e96dd`(ΔV6 rev 2)와 구현 `07f63472`(r5)가 분리됨. r5는 plan을 바꾸지 않았다. r5 뒤 `windows-observe.mjs`·시험·`cdp.mjs`·`diag-build.mjs` 변경 0(`git log 07f63472..HEAD`) |
| 열거 원천 | §24-D E1~E8(E1·E3는 §25 E1′·E3′로 대체) · W-046 fail-closed 문장 · §24-C/§25-B pair 3 · 선택 적대 증거 A-E1′·A-E2·A-E3′·A-E3″·A-E4·A-E7 |
| VP-23 UT | `node --test scripts/windows-observe.test.mjs` 9/9. 항 변이 112(`term_mutants.mjs` 16–292) + 수동 35 → red 93 · green 53 · SKIP 1. **PAIR_FAIL**(D6~D10) |
| VP-24 IT | 같은 파일 `observe output passes the verdict reader (AR-06)` green. 그러나 E6 확인 값·실행표 건너뛰기 항이 CLI 경로에서도 green(D6·D7) → **PAIR_FAIL**(공유 root D6·D7) |
| VP-25 ST | **PASS** — v3 진단 빌드 `515ff58d`(exe `8eee1b46…`, diag-log 기록과 일치)를 `OO_MEASURE_USER_DATA`로 기동 → 측정 폴더에 DB·설정 생성, 실제 `%APPDATA%\orcinus-orca\orcinus-orca.db` SHA-256 `4fa1986a…`·수정 시각 불변, DevTools 창 0(W-052). [`evidence/verify5/vp25-prerun.txt`](evidence/verify5/vp25-prerun.txt) |
| ⑥ 독립 축 | 실제 1단계 trace `w1-515ff58d-claude-code-h1-r1.json`(127MB)을 Python으로 따로 셈([`axis6-recount.py`](evidence/verify5/axis6-recount.py)) — 표식 pid 349732 · 최장 정지 325.158ms · 50ms 이상 1건 · 프레임 2,035 · 누락 52 · 최장 연속 17. 추출기 관측(`observations.jsonl`)과 6지표 모두 일치. 발견 0 |
| ⑦ sweep | 1회째 전수 — E1′~E8 구현 줄 16–292의 항 112 + 칸·적대 증거 35. 결과 표 [`mutations.tsv`](evidence/verify5/mutations.tsv)(spec [`mutations-spec.jsonl`](evidence/verify5/mutations-spec.jsonl)). 전수 잔여 0 — SKIP 1(`E6-file`, 앵커 중복)은 `277-if1`·`E6-line`이 같은 자리를 덮는다 |
| 하네스 | `mutate.py`가 Windows에서 cp949 디코딩·CRLF 쓰기로 멈춘다(r5 K8 재현) — 사본에 `newline=""`·`encoding="utf-8"`만 더해 돌렸다. 원복 확인 출력 “모든 파일 원문 그대로” · 격리 worktree에서 실행 |
| gate | 아래 §8 |

### 못 잡음 분류 (53 + SKIP 1)

| ID | 분류 | 살아남은 변이 | 어긴 원문 |
|---|---|---|---|
| D6 | 이행 | `277-if1`(확인 값 관측 0) · `250-spread1`·`252-if1`(`.checks.txt` 미작성) · `E6-line`(행 번호 1 고정) | E6 “실행표 `checks` 칸 … 원본은 추출기가 쓰는 `<runId>.checks.txt`(한 줄 한 지표), `rawRef.range = lines`” — `parseChecks` 단위만 시험, `observe()` 경로 0 |
| D7 | 이행 | `192-or3/4/5`·`E7-skip`(`startedAt`·`endedAt`·`traceFile` 빈 행을 run으로) · `E7-env`(`tools` 환경값) | E7 “실행표의 `runId`·`startedAt`·`endedAt`·`traceFile`이 비면 그 행은 건너뛴다” · “`tools.chrome-trace{version, environment: win32-electron}` … 필드 전수 단언” |
| D8 | 이행 | `262-if2`·`262-and3`·`262-and4`(모르는 지표·표식 없는 run에서 trace 유도 시도 → 예외) | W-046 “그 밖 지표는 관측을 만들지 않는다(fail-closed)” · E1′ “표식 없음 → 미생성”(run 단위) |
| D9 | 이행 | `29-and1`(표식 이름 항) · `42-and1`(주 스레드 pid 항) · `47-and2`(`RunTask` 이름 항) · `135-and2`(`Layout` 이름 항) · `59-or2`(프레임 이름 항) · `E4-pd`(`pointerdown`) | E1′ “`oo-measure-start`…표식이 찍힌 pid의 `CrRendererMain`” · E2 “`RunTask` `dur`” · E5 “주 스레드 `Layout` `dur` 합” · E3′ “`DrawFrame`·`DroppedFrame`” · E4 “`click`·`pointerup`·`pointerdown`” |
| D10 | 이행 | `264-nullish1`(구간을 쓴 이벤트 대신 주 스레드 작업 전체로) | E8 “`rawRef.range` = 쓴 이벤트 ts 최소·최대” |
| D11 | 확장(창 안) | 실제 셀 연결: `196-and1/ternary2/ternary3`(pair 셀 side 대응) · `209-if1`(맞는 셀 없는 행) · `221-ternary2`(trace 파일 없음) · `227/228-nullish3`(builds 누락) · `256-ternary2`·`E7-ratio`(ratio 셀 — 잠긴 plan 6셀) · `259-if1`(같은 지표·구간 중복) · `107-nullish1`·`E8-end`(EventTiming 끝 ts) / trace 형식 변형: `18-*`(배열·객체·빈) · `34/35-and1`·`47-and1`·`135-and1`(ph·이름 메타) · `48/138-nullish2`(dur 없음) · `61-if1`(seq 없음) · `66-ternary2`(같은 seq 첫 ts) · `89-nullish2/3`·`E4-pidkey`(id2·pid 키) · `94-and2`(ph 없는 끝) · `264-nullish2/3`(쓴 이벤트 0일 때 구간) | §24-D 입력 칸이 열거하지 않음 |
| — | 동치 | `29-nullish4`(`String(undefined)`는 `blink.user_timing`을 담지 않음) · `68-and1/and2/or3/or4`(`partial`은 어떤 지표도 읽지 않는다 — `TRACE_METRICS` 참조 0) · `168-nullish2`(`split` 결과 원소는 nullish가 아니다) | — |

### 발견 원장 — verify 5

| ID | disposition | 직전 상태 | 이번 결과 | 직전 기록 | 증거 |
|---|---|---|---|---|---|
| D6 | BLOCKING | — | 열림 | — | 새 실행 |
| D7 | BLOCKING | — | 열림 | — | 새 실행 |
| D8 | BLOCKING | — | 열림 | — | 새 실행 |
| D9 | BLOCKING | — | 열림 | — | 새 실행 |
| D10 | BLOCKING | — | 열림 | — | 새 실행 |
| D11 | PLAN_GAP | — | 열림 | — | 새 실행 |
| VP25 | BLOCKING | — | 닫힘 | — | 새 실행 |

### §8 gate (트리 `7d7a3991`)

| gate | 결과 |
|---|---|
| 가드 6 | migrations·doc-inventory·product-naming(2,986파일)·test-budgets·ui-thread exit 0 · compositor-rules 1 위반 = 추적 밖 vim 스왑 `src/renderer/src/shared/i18n/resources/.ko.ts.swp`(R6 모르는 형식 — `git status` `??`, 커밋 대상 아님 · 환경) |
| lint | `npx eslint ./src ./scripts`(`--fix` 없이) 오류 0 · 경고 19 |
| typecheck | node·web·test exit 0 |
| vitest · `node --test` · build · smoke | RETURN_TO_PLAN이라 마지막 수정 뒤 트리에서 verify 6이 돈다 |

### 14. Review Signals

- 사실: r5 구현자 sweep 20/20은 칸마다 자리 하나를 지우는 변이였다. 항 단위(`term_mutants.mjs`)로 다시 심자 53건이 살아남았다 — 그중 이행 18건은 `observe()` 조립을 지나는 입력이 없는 E6·E7·fail-closed 항에 몰렸다.
- `mutate.py` Windows 결함은 세 번째 관측이다(verify 4 권고 · r5 K8 · 이번).
- 설계자 = 검증자(Claude) — plan validity는 자기 설계 감사다.
- 리뷰 필요 여부: **필수** — `review_metrics.py --judge 0330` → `필수 · F 0 → 6 줄지 않음`(exit 3). 검토할 질문: impl sweep이 항 단위 변이를 돌리지 않아 E6·E7·fail-closed 항 잠금 공백이 verify에서 처음 드러났다 — impl ⑦ 절차가 `term_mutants.mjs`를 강제하는가. → review round 61(유지).


# verify 4 — ΔV3(r4) + ΔV4(r4.2)

**판정: PASS.** 막는 발견 0. REQUIRED VP-10·20·21·22 PASS, REGRESSION VP-08·09 PASS. 확장 창: verify 4회째(창 밖)지만 ΔV3·ΔV4는 사용자 결정 ΔV라 그 NEW·CHANGED 노드는 창 안 — 확장 후보 0.

| 항목 | 관측 |
|---|---|
| 기준선 | 설계 `7d4e6b60`(ΔV3)·`65239f79`(ΔV4)와 구현 `ebb69702`(r4)·`4e5f2453`(r4.2)가 분리됨. 새 열거 출처 = 사용자 결정 W-041~043·045, 정합 W-044 |
| VP-20 UT | `history-seed.test.mjs` 9/9 · S1~S7 변이 전부 red |
| VP-21 IT | `history-seed.db.test.ts` 2/2(실제 SQLite → `applyMigrations` → `loadSession`) |
| VP-22 ST | `vp22.sh` green(시드 → cells 836·Node 107 → 판독기 exit ≠ 2) |
| VP-10·08·09 | `windows-verdict.test.mjs` 28/28(U41 + U34·U37 + CLI 예제) |
| ⑦ 열거 sweep | 44 실행 · 기대 일치 44(대조 green 4, 중복 가드 동치 green 1, 나머지 red). lint 서식 변경으로 원문을 잃은 3건(S4-e1-msg·S4-e1-text·W-snapshot)은 같은 자리에 재앵커해 red |
| ⑥ 독립 축 | (A) 실제 Windows Node 출력 `node-head.txt`의 `K13 \| 5MiB codeView` 행을 CLI로: label → 충족 · 형제 값 308.12 → 원본 값 불일치 · label 없음 → 지표 없음. (B) 5개 빌드의 마이그레이션 ≤0035가 35파일·같은 blob → 시드 하나가 모든 빌드에 맞음 |
| gate | 마지막 수정 뒤 트리: 가드 5 · lint 0 오류 · typecheck · vitest 1,152파일 실패 0 · build · smoke 2 통과. `node --test` 5 실패 = `ERR_UNKNOWN_FILE_EXTENSION ".ts"`(Node 22.15 환경), r4 전과 이름 차집합 ∅ |
| H1 메모 | manifest `tools`가 비면 `도구 출처 불명`. 시드 세션 cwd(`<userData>/seed-work`)는 없는 폴더 — S-E 열기 경로는 cwd를 검사하지 않음(`rg` 0), 사전 실행에서 확인 |

### 발견 원장 — verify 4

| ID | disposition | 직전 상태 | 이번 결과 | 직전 기록 | 증거 |
|---|---|---|---|---|---|
| K1(Node 행 ID 중복) | PLAN_GAP | — | 닫힘 | — | 새 실행 |
| K4(제품 이름 가드) | BLOCKING | — | 닫힘 | — | 새 실행 |

F(4) = 0. **리뷰 필요 여부: 권고** — `mutate.py`가 Windows에서 oracle을 cmd.exe로 돌려 거짓 red를 내고 출력 디코딩에서 멈춘다(r4 Review Signals). 검증 하네스의 Windows 실행 규약을 지침에 둘지 검토.

# Verify — 0330-windows-responsiveness-verdict

## 판정 — verify 3회째: **PASS** (WU-M 기계 범위)

막는 발견이 0건이다. verify 2의 F4·F5는 닫혔고, ΔV2 pair 4개와 운영 gate가 모두 PASS다.

- 고장 162건이 모두 기대대로 나왔다. red 161건, 대조 green 1건(`V2.hold-order`)이다. verify 2의 `못 잡음` `V2.textValue-truthy`도 이제 red다(U39).
- 독립 축은 23건이다. verify 2 변형 11건 중 9건은 출력이 바이트 단위로 같다. F5 두 건은 `합격`·exit 0에서 exit 2와 대상 진단으로 바뀌었다. 새 변형 12건은 W-039·W-040대로 판정됐다.
- §21-C 자리 검색과 §10-A 판독기 검색은 미분류 0이다. gate 차집합은 ∅다.
- WU-W(VP-01~07·AC1~AC6)는 W-004 사전 합의 대기라 이번 판정 대상이 아니다(W-018).

## 메타 (verify 3)

| 항목 | 값 |
|---|---|
| 회차 · 확장 창 | verify **3회째** — 창 밖. 사용자 요구 변경 ΔV 없음. ΔV2는 verify 2 뒤 마지막 설계 턴이다. 새 열거 항목(P5 ⑧ c·⑨ a~c)의 출처는 사용자 결정(W-039 — D5 처리안 ①)과 verify 2 PLAN_GAP 채택(W-040)이다 |
| 대상 | `d77d3f3c..07377db7`. 설계 기준 = V1 rev 7 + ΔV1 + ΔV2(`d77d3f3c`). 구현 r3 = `515ff58d`(partial)·`07377db7`(implemented, `Agent: codex`). PR 브랜치 해시, `main` 미병합(`merge-base --is-ancestor` exit 1) |
| 범위 | ΔV2 REQUIRED VP-10·VP-14 · REGRESSION VP-08·VP-09. NOT_REQUIRED VP-11~13·15~19·R1은 r3 diff가 닿지 않는다 — app 변경은 `windows-verdict.mjs`·그 시험 2파일뿐이다 |
| 환경 | Linux x64 · Node 22.23.5 · better-sqlite3 바인딩 없음(verify 1·2와 같은 한계). 판독기는 DB와 무관해 모든 범위를 실측했다 |
| 독립 축(⑥) | 23건 축 변형([`evidence/verify3-axes.txt`](evidence/verify3-axes.txt)) + 구현자 원장 밖 변이 22건(`V3.*`) |
| ⑦ 전수 잔여 | **0** — 범위는 ΔV2가 새로 열거한 P5 ⑧ c·⑨ a·b·c·호출과 직전 `못 잡음` 1건이다. verify 2가 남긴 잔여는 없다 |

## 0. 기준선 / plan 변경 확인 (verify 3)

- 구현 커밋의 plan diff는 hunk 3개다. 메타 `상태` 1줄, `[구현자 기입]` r3 절 추가, `[검증자 기입]` D4·D5 `상태` 칸이다(`git diff -U0 d77d3f3c 07377db7 -- plan.md`). Decision·AC·§10·V는 바뀌지 않았다. 채점 기준은 V1 rev 7 + ΔV1 + ΔV2다.
- **plan validity — gap 0**: CHANGED 노드 R-07·MD-02에 같은 레벨 REQUIRED pair(VP-14·VP-10)가 있다. §21-C 자리 검색은 5줄이고 목록 4·제외 1과 차집합 ∅다(`site_census.mjs` 미분류 0). 규칙 칸 ⑧ c·⑨ a·b·c마다 U39·U40 입력이 있다.

## 1~3. diff 비판 · 역방향 탐색 · end-to-end (verify 3)

| 대상 | 판정 · 관측 |
|---|---|
| `ownersCheck` `windows-verdict.mjs:342-361` | ✅ task·owner 쌍은 `plan.tasks[].owners`로 대조한다. `key != null`이면 같은 task·owner 셀의 `key`와 대조한다. 값은 `!= null`일 때 `PASS`·`FAIL`·`미완`만 받는다. 셋 다 throw → `cli` catch → exit 2이고 stdout은 비어 있다 |
| 호출 순서 `:623-624` | ✅ `planCheck` 바로 뒤, 셀·원본 판독 앞이다. 판정 직전으로 옮긴 수동 변이 `call-late`는 U40의 `readRaw` 가드에서 red다 |
| 소유 열 판독 `:658-676` | ✅ 변경이 없다. plan 안의 행만 도달하므로 `(!row.key \|\| …)`의 `key: ''`는 `ownersCheck`가 먼저 막는다(축 `whitespaceKey` → exit 2) |
| 시험 `fixture()` `windows-verdict.test.mjs:21-24` | ✅ owners 행도 남은 task·owner로 줄인다. 이 줄을 지우면 판독기 시험 20건이 red다(`V3.fixture-noop`). production symbol만 import하며 로컬 재구현은 0건이다 |
| 역방향 | `ownersCheck`는 export가 아니고 호출자는 `evaluate` 1곳이다. `app/src`에서 판독기를 참조하는 곳은 0건이다 |

## 4. 증거 재계수 — 하한 ①~⑦ (verify 3)

| # | 결과 |
|---|---|
| ① | ΔV2 등록 변이 A-⑨a·A-⑨b·A-⑨c·A-call·A-⑧c 모두 red. oracle은 이름 필터 없이 시험 파일 전체다 |
| ② | 닫는 D4의 인용 변이 `V2.textValue-truthy`(= A-⑧c) red(U39). 닫는 D5의 인용 입력 `keyedUnknownCellFailNoRef`·`unknownTaskFailNoRef` → exit 2 · `소유 행 대상 없음: T17/0326/nope`·`T99/0326` |
| ③ | verify 2 `못 잡음` 1건(`V2.textValue-truthy`) → red. `동치` 행은 없다 |
| ④ | diff가 판독기와 공용 `fixture()`를 바꿨으므로 verify 2의 판독기 행 113건 전부를 다시 돌렸다. 구현자 원장으로 109건, 원장에 없던 형제 맞바꿈 X5.1~4는 재구성해 4건이다. `red → green` 0 |
| ⑤ | 형제 맞바꿈 — X5.1(`median`↔`max`)·X5.2(소유 두 열)·X5.3·X5.4(W 이후↔이전 SHA)·A-⑨b(형제 소유자 셀 키)·`V3.c-machine-only`/`windows-only`(검사 열) 모두 red |
| ⑥ | 축 변형 23건과 원장 밖 변이 22건 모두 계약대로다. 축 12건: 꼬리 공백 값·빈 문자열 값·배열 값·숫자 키·공백 키·`task` 누락·다른 task의 소유자·다른 task 셀 키 → exit 2 / `미완` 값·`key: null` FAIL·같은 셀 PASS+FAIL 중복 → 판정 계속 / `rows` 비배열 → exit 2(§21-C 경계) |
| ⑦ | ⑧ c(`hasRef` 4형태 — truthy·문자열만·`!= null`·trim 없음), ⑨ a(task·owner 항 각각), ⑨ b(`null`·`undefined` 분기, task·owner·key 항 각각, 진단 접미사), ⑨ c(허용 값 셋 각각, `null` 분기, 검사 열 둘 각각, 대소문자 무시, 진단 값), 호출(뒤로 이동)에 그 항만 바꾼 변이를 심었다 — `V3.*` 21건(`V3.fixture-noop` 제외) + `call-late` = 22/22 red. 잔여 0 |

고장 이력 전체는 [`evidence/verify3-mutations.tsv`](evidence/verify3-mutations.tsv)에 있다(162행, 원복 확인 출력 포함). 판정에 영향을 준 행만 적는다.

| ID | `파일:줄` | 종류 | 바꾼 내용 | 직전 결과 | 결과 | 잡은 테스트 | 분류 |
|---|---|---|---|---|---|---|---|
| V2.textValue-truthy (A-⑧c) | `windows-verdict.mjs:664` | 호출 대체 | `textValue(…)` → truthy | 못 잡음(v2) | 잡음 | U39 | — |
| V3.b-nullkey | `:348` | 뒤집기 | `key != null` → `!== undefined` | — | 잡음 | U40 대조 `key: null` | — |
| V3.c-null | `:357` | 뒤집기 | `value != null` → `!== undefined` | — | 잡음 | U40 대조 `windows: null` | — |
| V3.c-ci | `:357` | 다른 값 | 값을 대문자로 바꿔 대조 | — | 잡음 | U40 `machine: 'fail'`·CLI (3) | — |
| V3.c8-trimless | `:664` | 다른 값 | 공백만 있는 문자열을 근거로 인정 | — | 잡음 | U39 `'   '` | — |
| call-late | `:624` → `:698` | 순서 | 호출을 판정 직전으로 이동(수동) | — | 잡음 | U40 `readRaw` 가드 | — |
| V2.hold-order | `:694-695` | 뒤집기 | 두 hold push 순서 교환 | green(대조) | green(대조) | — | 경계 — hold 순서는 계약 아님 |

## 5. V-pair closeout (verify 3)

| Pair | 결과 | 직접 좌표 · 공유 증거 |
|---|---|---|
| VP-10 (UT, REQUIRED) | PASS | `windows-verdict.test.mjs:'U39 keeps owner failures…'`(두 열 × 10입력 — ⑧ c 4입력 포함) · `'U40 checks every owner row…'`(대상 7 · 값 3 · 대조 3 · 순서 2). A-⑧c·A-⑨a/b/c·A-call·V3.* 22 red |
| VP-14 (AT, REQUIRED) | PASS | `windows-verdict.test.mjs:'cli rejects owner rows outside the plan'` — 실제 자식 프로세스. 세 입력이 exit 2 · stdout 빈 값 · stderr 진단 전문이고, 대조(`scroll`)는 exit 1 · `불합격` · `ownerFailures` `['T17/0326']`다. A-⑨a/c·A-call red |
| VP-08 (IT, REGRESSION) | PASS | `'cli rejects missing arguments…'` + VP-14 시험. throw → `cli` catch `:753` → exit 2 |
| VP-09 (UT, REGRESSION) | PASS | 판독기 시험 파일 27건 green. verify 2 판독기 행 113/113 red(X5 포함), `V3.fixture-noop` red |
| VP-11·12·13·15~19·R1 | NOT_REQUIRED | r3가 닿지 않는다(위 메타). verify 1·2 §5 좌표가 그대로다. 이번 `node --test scripts/*.test.mjs` 1155/1155와 vitest의 실패 목록에 해당 시험이 없다 |
| VP-01~07 | 미착수(WU-W) | W-004 대기(W-018) |

AC 합계: AC7·AC8·AC9·AC10·AC11 ✅ · AC1~AC6 미착수 = 11. 구현자 합계 `✅ 5 · ⚠️ 6`, trailer `5/11`, INDEX 비고가 같다.

## 8. 게이트 재실행 (마지막 수정 뒤 트리 `07377db7`)

| 단계 | 관측 |
|---|---|
| 가드 5종 | migrations·doc-inventory·product-naming·test-budgets·ui-thread 모두 exit 0 |
| lint · typecheck | error 0 · warning 12 · `error TS` 0. lint 뒤 `git status`의 추적 파일 변화 0 |
| `node --test scripts/*.test.mjs` | 1155/1155. 판독기 파일은 27건이다(verify 2보다 2건 많다 — U40·CLI 신규) |
| 전체 `vitest run` | 61파일 실패 / 1,088 통과 · 테스트 421 실패. verify 2와 수치가 같다(SQLite 바인딩 부재 서명). r3 diff의 `app/src` 0줄, vitest에서 판독기를 참조하는 곳 0개 → 차집합 ∅ |
| `electron-vite build` · `smoke-preload` | exit 0 · OK(키 7). 일반 빌드 `__ooDev` 0파일 |

## 9. Repository operation checks (verify 3)

- 구현 커밋 trailer 두 건이 파싱된다(`Agent: codex` · `Status: partial`/`implemented` · `Criteria-Met: 4/11`/`5/11` · `Verified-By: pending`). `git cat-file -t` → commit ×3(`d77d3f3c`·`515ff58d`·`07377db7`).
- `[구현자 기입]` r3 일곱 필드가 모두 있다. 강제 지점 표는 ΔV2 pair의 §10 자리 전부(P5 ⑧ c·⑨ a·b·c·호출)를 담는다.
- INDEX 대상 커밋의 `(ΔV2 설계 — 검증자 기입)`·`(r3 구현 — 검증자 기입)` 자리표시자를 이 커밋에서 채운다.

## 13. Finding disposition (verify 3)

| # | 이슈 | 분류 | disposition |
|---|---|---|---|
| F4(D4) | 공백·비문자열 근거 = 없음 — U39 두 열에서 잠겼다(A-⑧c·`V3.c8-*` 5/5 red) | 확장 → 채택(W-040) | 닫힘 |
| F5(D5) | plan 밖 owners 행·모르는 값 → exit 2 — U40·CLI 시험에서 잠겼다(⑨ 변이 22/22 red — A-⑨a·b·c·A-call·`V3.a-*`·`b-*`·`c-*` 17·`call-late`, 축 2건 exit 2) | 확장 → 채택(W-039) | 닫힘 |

새 발견은 0건이다.

### 발견 원장 — verify 3

| ID | disposition | 직전 상태 | 이번 결과 | 직전 기록 | 증거 |
|---|---|---|---|---|---|
| F4 | PLAN_GAP | closed 보고 | 닫힘 | — | 새 실행 |
| F5 | PLAN_GAP | closed 보고 | 닫힘 | — | 새 실행 |

F(3) = 0.

## 14. Review Signals (verify 3)

| 리뷰 필요 여부 | 근거 | 검토할 질문 |
|---|---|---|
| 불필요 | verify 3회째 PASS — 의무 트리거(3회째 비PASS)에 해당하지 않는다. 새 발견 0 | — |

사실: 확장 후보는 verify 1·2에서 각 2건이었고 둘 다 채택했다. 독립 축의 새 발견은 0건이다. 반복된 환경 한계는 SQLite 바인딩 403이고, 판독기 범위의 판정에는 영향이 없다.

## 15. 결론 (verify 3)

`PASS`(WU-M 기계 범위). 다음 주체는 사용자다 — W-004 사전 합의(목표 프로필·IME·터치패드·시나리오별 지표·허용값)와 H1 필수 셀 목록 고정이다. 그 뒤 WU-W(VP-01~07·AC1~AC6) 판정용 Windows 실측을 시작한다.

---

## 판정 — verify 2회째: **RETURN_TO_PLAN** (WU-M 기계 범위)

창 안 확장 후보 2건이 `PLAN_GAP`이라 설계자가 먼저다. 이행·현재 결함(`BLOCKING`)은 0건이고, verify 1의 D1·D2는 닫혔다.

- **F4**(확장): 공백·비문자열 근거 좌표에 대한 잠금이 없다. `hasRef`를 `textValue` 대신 truthy 검사로 바꾼 변이 `V2.textValue-truthy`가 `windows-verdict.test.mjs`에서 green이었다. U39는 근거가 “없음(undefined)”인 경우만 준다.
- **F5**(확장): owners 행의 `task`·`owner`·`key`가 plan 셀과 맞지 않으면 그 행은 조용히 버려진다. 그래서 그 행의 `FAIL`이 사라지고 전체가 `합격`·exit 0이다(`verify2-axes.txt` `keyedUnknownCellFailNoRef`·`unknownTaskFailNoRef`). 트리에 없는 입력 형태라 현재 결함이 아니다.
- 그 밖은 PASS다.
  - 고장 153건 중 151건이 red다. 대조 1건(`V2.hold-order`)은 기대대로 green이고, 못 잡음은 F4 1건이다.
  - 독립 축 11건 중 9건이 W-038대로 판정됐다. 나머지 2건이 F5다.
  - 실제 Electron `--shell` 실행의 최종 기록이 `environment: linux-electron`이다. 자식은 이 값을 내지 않는다.
  - gate 차집합은 ∅다.

## 메타 (verify 2)

| 항목 | 값 |
|---|---|
| 회차 · 확장 창 | verify **2회째** — 창 안. 사용자 요구 변경 ΔV 없음. 다음 설계 턴(ΔV2)이 열거 원문을 늘릴 수 있는 마지막 턴이다 |
| 대상 | `99d4def2..8e3384e7`. 설계 기준 = V1 rev 7 + ΔV1(`99d4def2`). 구현 r2는 `40a545e4`(partial)·`8e3384e7`(implemented, `Agent: codex`). PR 브랜치 해시이며 `main` 미병합(`merge-base --is-ancestor` 실패) |
| 범위 | ΔV1 REQUIRED VP-10·VP-11·VP-14 · REGRESSION VP-08·09·13·15 · AC7·AC8. NOT_REQUIRED VP-12·16·17·18·19·R1은 r2 diff가 닿지 않음을 확인했다(app 변경 5파일: 판독기·그 시험·stage-d 시험·자식 2) |
| 환경 | Linux x64 · Node 22.23.5 · Electron 39.8.10 바이너리 · Xvfb. better-sqlite3 바인딩 없음(verify 1과 같은 403 한계) — host 시나리오 실측 불가, shell 시나리오는 실측함 |
| 독립 축(⑥) | 16건 — 예제 변형 11([`evidence/verify2-axes.txt`](evidence/verify2-axes.txt)) + 구현자 원장 밖 변이 5(`V2.ref-swap`·`V2.some-every`·`V2.ref-guard`·`V2.textValue-truthy`·`V2.hold-order`) |
| ⑦ 전수 잔여 | **0** — verify 1 잔여 S4는 W-037이 자리 자체를 없앴다(plan §20-C “고장 이력 처리”). 재앵커 S6 red |

## 0. 기준선 / plan 변경 확인 (verify 2)

- 구현 커밋의 plan diff는 메타 `상태` 1줄, `[구현자 기입]` r2 절 추가, `[검증자 기입]` D1·D2 `상태` 칸뿐이다(`git diff 99d4def2 8e3384e7 -- plan.md` hunk 3개). Decision·AC·§10·V는 그대로다. 채점 기준은 V1 rev 7 + ΔV1이다.
- **plan validity — gap 0**: P6′ 자리 검색을 다시 돌리면 28줄이다. 기대 목록(운반 24 + import 4)과 `diff`가 0줄이고, 자식 두 파일은 `environment|measurementEnvironment` 0줄이다. §10-C 환경 한계 문장은 W-037과 맞는다.

## 1~3. diff 비판 · 역방향 탐색 · end-to-end (verify 2)

| 대상 | 판정 · 관측 |
|---|---|
| 소유 열 판독 `windows-verdict.mjs:640-655` | ✅ `FAIL`이 근거와 무관하게 먼저 `ownerFailures`(참고 셀 제외)에 들어가고, 근거 없는 FAIL 행이 하나라도 있으면 hold 플래그를 세운다. `PASS`·`미완`은 근거 있는 행만 읽는다. 근거 판정은 `textValue`(공백·비문자열 = 없음)로 r1의 truthy 판정보다 좁아졌다 → 동작은 W-038과 맞지만 잠금 없음(F4) |
| hold 집계 `:672` · 전체 판정 `:676-677` | ✅ `소유 판정 근거 없음`이 `소유 판정 없음` 앞에 한 번 들어가고, `ownerFailures`가 있으면 `불합격`이 hold보다 우선한다(`failNoRefUnconfirmed` → `불합격`, holds 2개) |
| owners 행 대응 `:636-638` | ⚠️ `task`·`owner`·`key`가 plan 셀과 맞는 행만 읽는다. 맞지 않는 행은 `unexpected` 같은 보고 없이 버려진다 → F5(r1부터 있던 동작, 이번 diff 밖이지만 W-038 “FAIL 보존”의 주어에 닿는다) |
| 자식 기록 `electron-main.mjs`·`probe.ts` | ✅ `environment` 필드와 import만 지웠다. 러너는 자식 결과를 그대로 넘기고 `main`이 스탬프한다(`measure-stage-d.mjs:37`). `xvfb-run -a node scripts/measure-stage-d.mjs --shell` → exit 0 · `environment: linux-electron` · `tool`=`sha`=`8e3384e7` · `provenanceConflict` 없음 · `verdict: true` |
| 새 시험 | ✅ `child records carry no provenance of their own`은 production 원문을 직접 읽는다. `report CLI: owner FAIL without evidence still fails`는 실제 CLI 자식 프로세스를 띄운다. 로컬 재구현 0 |

## 4. 증거 재계수 — 하한 ①~⑦ (verify 2)

| # | 결과 |
|---|---|
| ① | ΔV1 등록 변이 — P5.8a·P5.8b·P6-child-host·P6-child-shell red. oracle은 이름 필터 없이 시험 파일 전체다 |
| ② | 닫는 D1의 인용 변이(S4·S5)는 W-037이 자리를 없앴다. 재앵커 S6(`measure-stage-d.mjs:37` 스탬프 호출 제거) red. 닫는 D2의 인용 입력 `ownerFailNoRef`는 `판정 보류` → `불합격`·`ownerFailures` 1·hold `소유 판정 근거 없음`. verify 1 축 나머지 18건은 출력이 바이트 단위로 같다 |
| ③ | verify 1 `못 잡음` S4·S5 → plan §20-C 근거로 닫음. 같은 실수는 S6·P6-child·P6-property·P6-import 6건이 red로 잡는다 |
| ④ | diff가 닿은 판독기·stage-d 파일과 oracle 파일(`windows-verdict.test.mjs`·`measure-stage-d.test.mjs`)의 verify 1 `잡음` 행을 다시 돌렸다. 구현자 r2 원장 136행(이전 100행 포함)은 136/136 red. oracle이 `measure-stage-d.test.mjs`인 E6·V5, 형제 맞바꿈 X5.1~4도 red. `red → green` 0 |
| ⑤ | 형제 맞바꿈 — `V2.ref-swap`(machine↔windows 근거 칸) red · X5.2(소유 두 열) red |
| ⑥ | 예제 변형 11건 + 원장 밖 변이 5건. 계약과 다른 결과는 F4(`V2.textValue-truthy` green)와 F5(`keyedUnknownCellFailNoRef`·`unknownTaskFailNoRef` 합격) |
| ⑦ | diff·ΔV1 항목 — P5 ⑧을 구현한 diff 자리마다 제거 변이를 심었다(`V2.a8-rm`·`V2.flag-rm`·`V2.hold-rm`·`V2.b8-rm`·`V2.fail-early-rm`) 5/5 red. P6′ 24자리는 원장 S·measurement 행으로 red. 잔여 0 |

고장 이력 전체는 [`evidence/verify2-mutations.tsv`](evidence/verify2-mutations.tsv)에 있다(153행, 원복 확인 출력 포함). 판정에 영향을 준 행만 적는다.

| ID | `파일:줄` | 종류 | 바꾼 내용 | 직전 결과 | 결과 | 잡은 테스트 | 분류 |
|---|---|---|---|---|---|---|---|
| V2.textValue-truthy | `windows-verdict.mjs:642` | 호출 대체 | `textValue(row[kind+'Ref'])` → `row[kind+'Ref']` | — | 못 잡음 | — | 확장(F4) |
| V2.hold-order | `windows-verdict.mjs:672-673` | 뒤집기 | 두 hold push 순서 교환 | — | green(대조) | — | 경계 — hold 순서는 계약 아님 |
| V2.ref-guard | `windows-verdict.mjs:644-647` | 뒤집기 | 근거 플래그를 참고 셀 가드 밖으로 | — | 잡음 | U39(참고 셀) | — |
| V2.some-every | `windows-verdict.mjs:646` | 다른 값 | `some` → `every` | — | 잡음 | U39(형제 행) | — |
| S6 | `measure-stage-d.mjs:37` | 제거 | 스탬프 호출 제거 | 잡음(v1) | 잡음 | `non-comparison CLI…`·`provenance stamps…` | — |
| S4·S5 | (자리 없음) | — | — | 못 잡음(v1) | 닫힘 — §20-C | — | W-037 |

## 5. V-pair closeout (verify 2)

| Pair | 결과 | 직접 좌표 · 공유 증거 |
|---|---|---|
| VP-10 (UT, REQUIRED) | PASS | `windows-verdict.test.mjs:'U39 keeps owner failures…'` — 두 열 × 6입력 + 형제 행 + 참고 셀. P5.8a/b·V2.a8/flag/hold/b8/fail-early/ref-swap/some-every/ref-guard red. 공백 근거는 열거 밖 → F4 |
| VP-11 (UT, REQUIRED) | PASS | `measure-stage-d.test.mjs:'child records carry no provenance of their own'`(음성) · `'provenance stamps every scenario result'`(양성). P6-child·property·import ×2 red, S6 red, P6′ 28줄 일치 |
| VP-14 (AT, REQUIRED) | PASS | `windows-verdict.test.mjs:'report CLI: owner FAIL without evidence still fails'` — exit 1·`불합격`·`ownerFailures` `['T17/0326']`·hold 1·`typing.ownerMachine` `FAIL`. P5.8a red |
| VP-08·VP-09 (REGRESSION) | PASS | 판독기 시험 파일 25건 green, 원장 판독기 행 99/99 red |
| VP-13·VP-15 (REGRESSION) | PASS | `compare CLI…` green, S8a~e red. 0328 보관 쌍 `--compare` exit 0은 `compare CLI` 시험 안에서 재현 |
| VP-12·16·17·18·19·R1 | NOT_REQUIRED | r2가 닿지 않는다(위 메타). verify 1 §5 좌표가 그대로이고, 이번 `node --test scripts/*.test.mjs` 1153/1153과 vitest(아래)에서 해당 시험이 실패 목록에 없다 |
| VP-01~07 | 미착수(WU-W) | W-004 대기(W-018) |

AC 합계: AC7·AC8·AC9·AC10·AC11 ✅ · AC1~AC6 미착수 = 11. 구현자 합계 `✅ 5 · ⚠️ 6`과 같다.

## 8. 게이트 재실행 (마지막 수정 뒤 트리 `8e3384e7`)

| 단계 | 관측 |
|---|---|
| 가드 5종 | migrations·doc-inventory·product-naming·test-budgets·ui-thread 모두 exit 0 |
| lint · typecheck | error 0 · warning 12 · `error TS` 0. lint 뒤 `git status` 변화 0 |
| `node --test scripts/*.test.mjs` | 1153/1153. 대상 4파일은 25·18·4·9건 |
| 전체 `vitest run` | 61파일 실패 / 1,088 통과 · 테스트 421 실패. io 586줄·unit 20건(8파일 — claude/opencode adapter·composer)이며 바인딩 부재 서명 2,828줄. verify 1의 61파일·unit 20건과 같다. r2 diff는 `src`·테스트 설정 0줄이고, vitest 시험 중 변경 5파일을 import하는 것은 0개(`rg -l` 0)라 차집합 ∅ |
| `electron-vite build` · `smoke-preload` | exit 0 · OK(키 7). 일반 빌드 `__ooDev` 0파일 |
| `smoke-hosts` | 14줄 FAIL — verify 1과 같은 SQLite 바인딩 부재 서명. `src/main` 변경 0 → 기준선 |

## 9. Repository operation checks (verify 2)

- 구현 커밋 trailer 두 건이 파싱된다(`Agent: codex` · `Status: partial`/`implemented` · `Criteria-*` · `Verified-By: pending`). `git cat-file -t` → commit ×3(`99d4def2`·`40a545e4`·`8e3384e7`).
- `[구현자 기입]` r2 일곱 필드가 모두 있다. 강제 지점 표는 ΔV1 pair의 §10 자리 전부(P5 ⑧·P6′ 24)를 담는다.
- INDEX 대상 커밋의 `(ΔV1 설계 — 검증자 기입)`·`(r2 구현 — 검증자 기입)` 자리표시자를 이 커밋에서 채운다(PR 브랜치 해시, `main` 미병합).

## 13. Finding disposition (verify 2)

| # | 이슈 | 분류 | disposition |
|---|---|---|---|
| F4(D4) | 근거 좌표가 공백 문자열·비문자열이면 “없음”으로 읽는다(`textValue`). 이 동작을 잠그는 입력이 없어 truthy 판정으로 되돌려도 green이다. `wsRefFail`은 현재 `불합격`+hold, `numRefPass`는 `미기록`으로 계약대로 나온다 | 확장 — W-038 “근거 좌표가 없으면”이 공백을 덮는지 해석이 필요하다 | PLAN_GAP(창 안) — 채택(U39 입력 추가) 또는 경계 |
| F5(D5) | owners 행의 `task`·`owner`·`key`가 plan 셀과 하나도 맞지 않으면 무시된다. 그 행의 `FAIL`이 버려져 `합격`·exit 0이 된다 | 확장 — 트리에 없는 입력 형태. P5에 owners 행 대응 규칙이 없다 | PLAN_GAP(창 안) — fail-closed(exit 2 또는 `unexpected`+보류) 채택 또는 경계 |
| — | 구현자가 `[검증자 기입]` D1·D2 `상태` 칸에 `r2 해결`을 적었다 | 비귀속(운영) — 상태 확인은 이번 verify가 했다 | NON_BLOCKING |

### 발견 원장 — verify 2

| ID | disposition | 직전 상태 | 이번 결과 | 직전 기록 | 증거 |
|---|---|---|---|---|---|
| F1 | PLAN_GAP | closed 보고 | 닫힘 | — | 새 실행 |
| F2 | PLAN_GAP | closed 보고 | 닫힘 | — | 새 실행 |
| F4 | PLAN_GAP | — | 열림 | — | 새 실행 |
| F5 | PLAN_GAP | — | 열림 | — | 새 실행 |

F(2) = 2.

## 14. Review Signals (verify 2)

| 리뷰 필요 여부 | 근거 | 검토할 질문 |
|---|---|---|
| 불필요 | verify 2회째, 의무 트리거 없음. F4·F5는 확장이라 `직전 기록` `—` | — |

사실: F5의 동작은 r1부터 있었고 verify 1 독립 축은 owners 행 삭제·근거 삭제만 시도했다. 반복된 환경 한계는 SQLite 바인딩 403(host 시나리오 실측 불가)이다. 독립 축에서 나온 발견은 2건이고 둘 다 확장이다.

## 15. 결론 (verify 2)

`RETURN_TO_PLAN` — 다음 주체는 설계자다. 라운드는 3이 된다.

- **F4**: 공백·비문자열 근거를 “없음”으로 잠글지(U39 입력 추가), 경계로 둘지 정한다.
- **F5**: plan 셀과 맞지 않는 owners 행을 어떻게 다룰지 정한다. 특히 그 행이 `FAIL`일 때다.
- 이번 ΔV2가 열거 원문을 늘릴 수 있는 마지막 설계 턴이다. 경계만 선언하고 새 의무가 0이면 구현 턴 없이 verify 3으로 갈 수 있다.

---

## 판정 — verify 1회째: **RETURN_TO_PLAN** (WU-M 기계 범위)

`PLAN_GAP` 2건 때문에 설계자가 먼저다. 구현 결함(`BLOCKING`)은 0건이다.

- **F1**: plan §10-C는 “VP-08~17 좌표는 전부 Electron 없이 도는 `node --test`”라고 적는다. 하지만 P6 S4·S5(Electron 생산자의 `environment`)는 `node --test`로 잠기지 않는다. 변이 S4·S5가 두 시험 파일에서 green이었다. 이 자리는 커밋되지 않은 Electron 하네스로만 잠긴다.
- **F2**(확장 후보, 창 안): 근거 좌표(`machineRef`·`windowsRef`)가 없는 소유자 `FAIL` 행은 보고서에서 `미기록`이 되고 `ownerFailures`가 0이다. 그래서 전체 판정이 `불합격`이 아니라 `판정 보류`로 나온다.
- 그 밖에는 모두 PASS다.
  - 고장 145건 중 열거 원문 대상 144건에서 143건이 red다(oracle을 정정한 E6·V5와 Electron 하네스로 돌린 S5 포함). S4 1건은 이 환경에서 실행하지 못했고, R3.0은 열거 밖이다.
  - 형제 맞바꿈 4/4가 red다.
  - 독립 축 19건이 모두 계약대로 판정됐다.
  - gate 차집합은 ∅다.

## 메타

| 항목 | 값 |
|---|---|
| 회차 · 확장 창 | verify **1회째** — 창 안. 사용자 요구 변경 ΔV 없음 |
| 대상 | `a8bbe99a..f5ce4ca9`. 설계 기준 = V1 rev 7(`a8bbe99a`). 구현은 `ae27c4f7`(Status partial)과 `f5ce4ca9`(implemented, `Agent: codex`)다. 둘 다 PR #655 브랜치 해시이며 `main` 미병합 |
| 범위 | WU-M 기계 pair VP-08~19·VP-R1, AC7~AC11. WU-W(VP-01~07·AC1~AC6)는 W-018대로 `미착수(WU-W)`이고 pair 결과를 주지 않는다 |
| 환경 | Linux x64 · Node 22.22.1. node_modules는 `ELECTRON_SKIP_BINARY_DOWNLOAD=1 npm ci --ignore-scripts`로 설치했다. Electron 39.8.10 바이너리는 `install.js`로 설치됐다. better-sqlite3 바인딩은 없다 — Electron 헤더가 `electronjs.org:443` 403으로 막혔다 |
| 독립 축(⑥) | 23건 — 예제 변형 19([`evidence/verify1-axes.txt`](evidence/verify1-axes.txt)) + 형제 맞바꿈 4 |
| ⑦ 전수 잔여 | **1건 — S4**(`stage-d-host/electron-main.mjs:87`). 호스트 생산자가 Electron ABI SQLite를 요구하는데 이 환경에서 빌드할 수 없다(위 403). 다음 verify의 ⑦ 범위로 넘긴다 |

## 0. 기준선 / plan 변경 확인

- 구현 커밋의 plan 규범 절 diff는 메타 `상태` 1줄뿐이다(`[구현자 기입]` 표지 위 597줄을 대조). Decision·AC·§10·V는 바뀌지 않았다. 채점 기준은 V1 rev 7이다.
- **plan validity — gap 1건(F1)**: §10-C “환경 한계”가 VP-08~17 좌표를 전부 `node --test`라고 단정한다. 그런데 P6 S4·S5 자리의 `실패 의미`(생산자 기록의 환경 누락)는 상위 CLI가 출처를 덧붙이므로 `node --test`에서 관측되지 않는다(아래 고장 이력 S4·S5). 이 자리를 닫는 좌표 종류가 plan 안에서 정해지지 않았다.

## 1~3. diff 비판 · 역방향 탐색 · end-to-end

| 대상 | 판정 · 관측 |
|---|---|
| 판독기 `windows-verdict.mjs` 전체 판정(`:594-672`) | ✅ 위반·소유 FAIL → `불합격`, 그 밖의 보류 → `판정 보류`, 확정이 `불합격`을 바꾸지 않음. 단 근거 없는 `FAIL` 행은 `column()`(`:640`)이 `undefined`로 읽어 `미기록`이 된다 → **F2** |
| 원본 대조(`:87-210`) | ✅ 같은 run의 `runRef` 대조(`:186-191`, W-036), `profileRef`만 있으면 수집 실패, 선택 표시가 구간 안·대상 표시가 그 뒤(`markerSample`), 다른 행 강조 → `failed`. 관측 값 ↔ 표시 시각 차이는 대조하지 않는다 → 경계(F3) |
| 측정 도구 출처(`stage-d/measurement.mjs:16-72`) | ✅ 고정 SHA 대조(diff 0·미추적 0), 전체 40자 SHA만 허용, 기준선과 `--app-source`의 오류 문구 구분, `stampProvenance` 충돌 표식. `linux-electron` 리터럴은 도구 안에서 `measurement.mjs:9` 한 곳 |
| 렌더러(`ChatTile.tsx:150` → `TranscriptView` `{...props}` → 두 `Timeline` 루트) | ✅ `sessionId`·`messages`가 같은 슬롯에서 나온다(`chatStore.ts:3119-3121`). 검색 보기 `view.messages`도 같은 세션 슬롯이다(`TranscriptView.tsx:14-27`). 화면 동작 변화 0 |
| 진단 스크립트 `visibility-marks.js` | ✅ 소유 세션·`expectText`·높이·뷰포트·강조, 입력 = `click`·`Enter`, 600프레임 사유 두 종, `opId` 중복 거부 |
| 일반 빌드 진단 비노출 | ✅ `npx electron-vite build` 뒤 `rg -c "__ooDev" out/renderer` → 0건(W-006) |

## 4. 증거 재계수 — 하한 ①~⑦

| # | 결과 |
|---|---|
| ①⑦ | 구현자 원장 144행을 `mutate.py` 명세로 옮겼다. oracle은 이름 필터 대신 **변이 파일에 대응하는 시험 파일 전체**로 바꿔 독립 실행했다 → 140 red + 오검(E6·V5 — oracle이 `measure-stage-d.test.mjs`에 있어 정정 재실행 red) + S4·S5 green(`node --test`) → S5는 Electron 셸 하네스로 red·대조 green, **S4는 환경 제약으로 미실행(잔여)**. R3.0(`ChatTile.tsx:133`, 기존 HarnessScrollController 자리)은 열거 밖 추가 실험이라 판정에 쓰지 않는다 |
| ② | 닫는 파생 이슈 없음(1회째) |
| ③④ | 직전 verify 없음 |
| ⑤ | 형제 맞바꿈 4/4 red — Node 표 `median`↔`max`, 소유 `machine`↔`windows` 열, W 이후↔이전 SHA 대조 둘 |
| ⑥ | 예제 변형 19건. 합의 불일치·모르는 `sample`(exit 2)·모르는 연산자·`target` 누락(exit 2)·원본 삭제·manifest 런타임 거짓·이른 확정·중복 줄·통합 SHA 오류·선택 셀 위반·소유 행 삭제·단위·다른 실행 `opId`·예상 밖 행·빈 값·문자열 값이 계약대로 나왔다. 계약과 다른 결과는 1건(근거 없는 `FAIL` → F2)이다. 관측 값을 표시 시각과 다르게 적은 입력은 `합격` → 경계(F3) |

고장 이력 전체는 [`evidence/verify1-mutations.tsv`](evidence/verify1-mutations.tsv)에 있다. 판정에 영향을 준 행만 아래에 적는다.

| ID | `파일:줄` | 종류 | 바꾼 내용 | 결과 | 잡은 테스트 | 분류 |
|---|---|---|---|---|---|---|
| S4 | `stage-d-host/electron-main.mjs:87` | 빈 값 | `environment: undefined` | 못 잡음(`node --test`) · 하네스 미실행 | — | 이행(F1 — 좌표 미정) · ⑦ 잔여 |
| S5 | `stage-d-shell/probe.ts:282` | 빈 값 | `environment: undefined` | 못 잡음(`node --test`) · 잡음(Xvfb 하네스 exit 0 → 1, 대조 green) | 하네스(`evidence/H1-0-linux.md:121-134`) | 이행(F1 — 하네스가 gate 집합 밖) |
| E6·V5 | `measure-stage-e.mjs:30`·`:83` | 제거·고정값 | 출처 스탬프 제거 · `exitCode = 0` | 잡음 | `measure-stage-d.test.mjs:'non-comparison CLI stamps…'` | — |
| X5.1~4 | `windows-verdict.mjs:121`·`:652-653`·`:401-402` | 맞바꿈 | 형제 열·SHA | 잡음 ×4 | `windows-verdict.test.mjs` 2·2·20·4건 | — |

## 5. V-pair closeout

| Pair | 결과 | 직접 좌표 · 공유 증거 |
|---|---|---|
| VP-09·VP-10 (UT) | PASS | `windows-verdict.test.mjs` 53건 중 판독기 시험. P1~P5 원장 행 red |
| VP-11 (UT) | **BLOCKED_BY:F1** | S1~S3·S6~S11 red. S5는 하네스로만 red, S4는 미확인. 좌표 종류가 plan 정정 대상이라 독립 판정하지 않는다 |
| VP-12·VP-17·VP-18 (UT) | PASS | E0~E7 · V1~V5(E6·V5 정정 재실행 포함) · M1~M7 red |
| VP-08·VP-13 (IT) | PASS | `cli rejects…` · `compare CLI…`. 기존 0328 Linux 증거 `--compare` exit 0 |
| VP-19 (IT) | PASS | `ChatTile.transcriptSession.test.ts` 3/3. R1·R2·R3(`ChatTile.tsx:150` `sessionId={activeKey}`) red |
| VP-14·VP-16 (AT) | PASS | `report CLI: failing/passing example …` · 두 `CLI refuses …` |
| VP-15 (AT) | BLOCKED_BY:F1 | VP-13 좌표를 공유한다. 출처 스탬프 자리(VP-11)가 열려 있다 |
| VP-R1 (REGRESSION) | PASS | `measure-stage-d.test.mjs` 기존 7케이스 green(`node --test scripts/*.test.mjs` 1150/1150) |
| VP-01~07 | 미착수(WU-W) | W-004 대기(W-018) |

AC 합계: AC7·AC9·AC10·AC11 ✅ · AC8 ⚠️(F1) · AC1~AC6 미착수 = 11. 구현자 합계 `✅ 5`와 AC8 하나가 다르다.

## 9. 게이트 재실행(마지막 수정 뒤 트리 `f5ce4ca9`)

| 단계 | 관측 |
|---|---|
| 가드 5종 | migrations·doc-inventory·product-naming(2,801파일)·test-budgets(18 suites)·ui-thread 모두 exit 0 |
| lint · typecheck | error 0 · warning 12(변경 파일 0건) · `error TS` 0. lint 뒤 트리 변화 0 |
| `node --test scripts/*.test.mjs` | 1150/1150 |
| 전체 `vitest run` | 61파일 실패 / 1,088 통과. io 53파일은 better-sqlite3 바인딩 부재 서명(2,828줄). unit 8파일 20건은 변경 전 트리 `a8bbe99a`에서도 같은 20건이다(이름 차집합 ∅). 원인은 Linux의 `win32` 분기(`native-resources.ts:39` 등). 이번 변경은 `src/main`·테스트 설정을 0줄 건드렸다 |
| `electron-vite build` · `smoke-preload` | 통과 · OK(키 7) |
| `smoke-hosts` | 14줄 FAIL — 데이터 호스트가 `begin` 뒤 exit 1(SQLite 바인딩 없음). 변경 전 트리 빌드에서 같은 14줄이다(차집합 ∅) → 기준선 |

## 11. Repository operation checks

- 구현 커밋 trailer 두 건이 파싱된다(`Agent: codex` · `Status` · `Criteria-*` · `Verified-By: pending`). `git cat-file -t` → commit.
- `[구현자 기입]` 일곱 필드가 모두 있다. 강제 지점 표는 pair별 §10 자리 전체를 담는다.
- `app/AGENTS.md` 변경(스크립트 3줄)에 비밀·변동 정보가 없다.
- INDEX 대상 커밋 좌표는 이 커밋에서 기입한다(PR 브랜치 해시, `main` 미병합).

## 13. Finding disposition

| # | 이슈 | 분류 | disposition |
|---|---|---|---|
| F1 | §10-C “VP-08~17 좌표 = `node --test`”와 P6 S4·S5의 실제 잠금 수단(Electron 생산자 하네스, 커밋 안 된 문서 속 코드)이 어긋난다. S4는 이 환경에서 재현할 수 없다 | 이행 — plan 내부 불일치(oracle 없는 자리) | PLAN_GAP |
| F2 | 근거 좌표 없는 소유자 `FAIL` 행이 `미기록`으로 읽혀 `ownerFailures`·`불합격`에서 빠진다(`verify1-axes.txt` `ownerFailNoRef`: `판정 보류`) | 확장 — 스키마 밖 입력이라 P4 ⑤가 덮는지 해석이 필요하다 | PLAN_GAP(창 안) — 채택 또는 경계 |
| F3 | 관측 `values`를 `trace-marker` 표시 시각 차와 다르게 적어도 통과(`valueMismatchMarker`) | 경계 — §10-C “구간 안의 수치를 다시 계산하는 것은 H5 사람 검증” | 영향 없음 |

### 발견 원장 — verify 1

| ID | disposition | 직전 상태 | 이번 결과 | 직전 기록 | 증거 |
|---|---|---|---|---|---|
| F1 | PLAN_GAP | — | 열림 | — | 새 실행 |
| F2 | PLAN_GAP | — | 열림 | — | 새 실행 |

F(1) = 2.

## 14. Review Signals

| 리뷰 필요 여부 | 근거 | 검토할 질문 |
|---|---|---|
| 불필요 | verify 1회째, 의무 트리거 없음. 앞 회차 기록 없음 | — |

사실: F1은 설계자(=검증자)가 rev 2~7 동안 §10-C 문장을 고치지 않은 채 S4·S5를 Electron 생산자 자리로 열거해 생겼다. 반복된 환경 한계는 Electron 헤더·SQLite 바인딩 403이다.

## 15. 결론

`RETURN_TO_PLAN` — 다음 주체는 설계자다. 라운드는 2가 된다.

- **F1**: S4·S5의 좌표를 정해야 한다. 생산자 하네스를 커밋된 gate 명령으로 등록하거나, `node --test`로 잡히는 seam을 둔다. 그리고 §10-C 문장을 고친다.
- **F2**: 근거 없는 `FAIL`을 `불합격`으로 셀지, 경계로 선언할지 정한다.

S4 ⑦ 잔여는 다음 verify로 넘긴다.
