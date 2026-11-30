# Verify — 0336-auto-update-setting

> 검증 절차는 [`handoff-verify/SKILL.md`](../../../.agents/skills/handoff-verify/SKILL.md), 협업/상태 머신은 [`docs/handoff/AGENTS.md`](../AGENTS.md).

## verify 1 — RETURN_TO_PLAN

**판정: RETURN_TO_PLAN.** 막는 발견은 3건이고 모두 PLAN_GAP이다. D-1은 §10 자리 목록이 기록된 검색 출력과 다르다(EP-01·EP-09). D-2·D-3은 부팅 게이트의 창 안 확장 후보 — 열린 뒤 늦게 끝난 다운로드가 설치를 부르는 것, 설치 포트 예외가 게이트를 `installing`에 남기는 것 — 이고 지금 코드는 맞지만 잠그는 입력이 없다. 이행·현재 결함 0, 운영 gate는 모두 green(기준선 1파일 분리), AC는 ✅18 · ⚠️1(AC19 사람 실기)로 자기보고와 같다.

## 메타

| 항목 | 값 |
|---|---|
| slug | `0336-auto-update-setting` |
| 검증자 | Claude Code |
| 일자 | 2026-11-30 |
| 대상 커밋/range | `5d1c24ee..0161c300`(r1 구현 1커밋). gate는 브랜치 HEAD `197f02da`(0335·0337 포함)에서 실행 — 모두 PR 브랜치 해시, `origin/main` 조상 아님 |
| 구현 전 plan 기준 | V1 `7ae1726e` · V1 rev.2 `5d1c24ee` |
| V mode / 유효 V | `Baseline V` / `V1`(rev.2) |
| 라운드 | 1 → 2 |
| 상태 | RETURN_TO_PLAN |
| 확장 창 | verify 1회째 — 창 안 |
| 독립 축(⑥) | 1축 3시나리오 — 실제 `UpdateController`(electron mock) + `UpdateBootGateMachine`를 `index.ts`와 같은 포트로 조립: 켜짐 설치 `quitAndInstall(false, true)` 1회 · 다운로드 실패 → `available`+`lastError`+`open` · 데이터 미준비 → 재계산 뒤 설치. 3/3 green, 발견 0 |
| 열거 sweep(⑦) | 1회째 전수 — EP-01 5 · EP-02 5 · EP-03 3(등록 2 포함) · EP-04 B1~B12 diff 자리 38 · EP-06 5 · EP-08 11 · MD-04·06 화면 10 · EP-09 10(등록 2 포함) = 87. 못 잡음 8(동치 6 · 확장 2). 전수 잔여 0 |
| 발견 분류 | 이행 0 · 현재 0 · 확장 2(막음 2 / 후보 표 0) · plan 내부 불일치 1 · 경계 1(EP-05) · 비귀속 1(설계 커밋 안 파일 이동) |
| 리뷰 필요 여부 | 불필요 — §14 |
| 구현 주체·문맥 | 설계자(V1) = 구현자(r1) = 검증자(Claude). plan validity는 자기 설계 감사다 |

## 0. 기준선 / plan 변경 확인

- 구현 커밋 `0161c300`의 `plan.md` 변경은 `[구현자 기입]` 절뿐이다(`git diff -U0 5d1c24ee 0161c300` 헝크 10개 모두 487행 이후). 기준선 성립.
- Decision·Product/UX·AC·V·§10 변경: 없음. 채점은 rev.2 원문.
- 설계 커밋 `5d1c24ee`(`Status: designed`)가 `useUpdateCheckSetting.ts → useAutoUpdateSetting.ts` 파일 이동(내용 0줄)을 함께 담았다 — 설계 커밋에 구현 산출을 넣지 않는 규칙(root `AGENTS.md`)과 어긋난다. 이력이라 고칠 수 없다(D-4, 비귀속 기록).

### Plan validity

| 검사 | 판정 | 근거 |
|---|---|---|
| Baseline V mode | 유효 | 상속할 V 없음(0156·0084~0086은 V 이전) |
| NEW node ↔ REQUIRED pair | 유효 | VP-01~VP-11 |
| pair별 §10 자리 목록 | **PLAN_GAP(D-1)** | EP-01 목록 3자리(get·set·rollback)인데 기록된 검색 `rg -n "autoUpdate" app/src/renderer/src/features/settings -g '!*.test.*'`을 `site_census.mjs`로 돌리면 미분류 6(`GeneralTab.tsx:80·270·271·276·277·278`). 그중 `:276`(`on`)·`:277`(`onClick`)은 운반 줄이고 rollback(`previous`)은 술어 밖이다. EP-09 검색 `available.*downloading\|text-selected`은 보임 집합 상수(여러 줄 `Set`)를 찾지 못한다(`rg` 출력 2줄 — 주석·className) |
| 선택 적대 증거 | 유효 | VP-03 2 · VP-04 분기별 · VP-09 2 |
| 운영 gate | 유효 | §7-A 표 = `app/AGENTS.md §로컬 확인` |

- root PLAN_GAP: D-1(목록 미고정) · D-2·D-3(창 안 확장 — §13). 영향 pair: VP-01·VP-09(D-1) · VP-04(D-2·D-3).

## 1. Product & UX / ACTIVE Decision 요약

| Decision | 기대 결과 | production path · 이번 관측 |
|---|---|---|
| D-001 | 업데이트 그룹 = '자동 업데이트' 행 1 | `GeneralTab.tsx:268-280` · V04·V05 red |
| D-003 | 시작 1회 + 6시간 고정 | `scheduler.ts:70` · `index.ts:351` `bootGate.start()` · V11~V13·B01a red |
| D-004·D-010·D-013 | 켜짐 + 5초 안 available → 앱 열기 전 내려받아 `quitAndInstall(false, true)` | `update-boot-gate.ts:118-157` · ⑥ 조립 시나리오 1 green |
| D-005·D-009 | 열린 뒤 발견은 헤더 글자만 | `UpdateHeaderEntry.tsx:12-17` · H01~H04 red |
| D-006 | 기본 켜짐 · 옛 키 제거 | `protocol.ts:852` · V06·V08·V10 red · V07 동치 |
| D-011 | 다운로드 실패 → `available`+`lastError`, 앱 열림 | `update-boot-gate.ts:128-137` · `updater.ts:124-131` · ⑥ 시나리오 2 green |
| D-012 | 업데이트 화면 진행 문구 | `BootScreen.tsx` `updatingText` · F04~F09 red |

```text
셸 whenReady → UpdateController(boot:'pending') → bootGate.start() → check(true)
  → 데이터 호스트 ready{autoUpdate} → host-link → bootGate.mode
  → publish → setBootGate → broadcastUpdateState / update.state → updateStore.boot → rootFrame → BootScreen(updating) | 앱
```

## 2. 구현 결과 비판적 검토 — AC 전에

| 질문 | 판정 | 근거/후속 |
|---|---|---|
| 실환경 실패 방식 | 열림 쪽으로 실패 | 피드 무응답 → 5초 상한(B6) · 호스트 실패 → `open`(B12) · 다운로드 실패 → `open`(B8) |
| false success | 없음 | 설치 성공만 `installing` 유지(B9) — 그 뒤는 앱 종료 경로 |
| partial failure | 2건 미잠금 | 다운로드 중 호스트 실패 뒤 다운로드가 끝나면 설치하지 않는 가드(`:127`)와 설치 예외를 `internal-error`로 바꾸는 catch(`:145-147`)가 어떤 입력으로도 관측되지 않는다 → D-2·D-3 |
| A 대신 B | 없음 | 6개 Decision 모두 위 표 경로로 관측 |
| 증상만 제거 | 없음 | — |
| 최적화가 잃은 관측 | 없음 | 부팅 확인 호출 수는 1(B01a red) |
| worst-case 상한 | 부팅 지연 ≤ max(호스트 준비, 5초) | B06d(5000 → 6000) red |

## 3. 역방향 탐색

`bash .agents/skills/handoff-verify/scripts/scan-surface.sh 5d1c24ee..0161c300`의 후보를 읽었다. 2) 테스트 전용 후보 중 0336 것 `BOOT_UPDATE_DECISION_TIMEOUT_MS`·`UpdateBootGatePort`는 같은 파일 안 production 사용(스캐너는 다른 파일만 센다)이라 오탐이다.

| 후보 | 판정 | 근거 |
|---|---|---|
| 신규 export 미배선 | 없음 | `UpdateBootGateMachine` → `index.ts:337` · `shellReadyMessage` → `bootstrap.ts:578` · `UpdateHeaderEntry` → `Header.tsx` · `restoreAvailable`·`setBootGate` → 게이트 포트 |
| 테스트 전용 심볼 | 없음 | — |
| 신규 상태값의 기존 소비처 | 무영향 | `UpdateState.boot`는 `rootFrame`만 읽는다(`rg -n "\.boot\b" app/src/renderer/src` → `RootGate.tsx` 1) · `UpdateDialog`는 읽지 않음 |
| 같은 규칙 중복 | SSOT 유지 | 6시간 = `UPDATE_CHECK_INTERVAL_HOURS` 1곳 · 기본 켜짐 = `DEFAULT_AUTO_UPDATE` 4소비 |

## 4. 증거 재측정 — 고장 이력

- 하네스: `python3 .agents/skills/handoff-verify/scripts/mutate.py docs/handoff/0336-auto-update-setting/verify-r1/sweep.jsonl --cwd app` — spec·결과는 [`verify-r1/`](verify-r1/). oracle은 0336 관련 15파일(필터 vitest).
- 하한: ① VP-03·04·09 등록 변이 · ⑤ 형제 슬롯 맞바꿈(V08 기본값 · E05 운반값 고정 · F04·F05 · H06·H07) · ⑥ 위 메타 · ⑦ 1회째 전수. ②③④ 해당 없음(verify 1).
- 원복: `# 원복 확인: 모든 파일 원문 그대로` · `git status` 앱 변경 0.

| ID | 자리 | 종류 | 결과 | 근거 | 분류 |
|---|---|---|---|---|---|
| V01~V05 | EP-01 get·set·rollback·`on`·`onClick` | 제거·다른 값 | 잡음 5 | `generalTab.autoUpdate.test.ts` | — |
| V06·V08·V09·V10 | EP-02 스키마·기본·패치·옛 키(passthrough) | 제거·다른 값 | 잡음 4 | `settings-store.test.ts` 'autoUpdate (0336)' | — |
| V07 | `protocol.ts:852` `.catch(DEFAULT_AUTO_UPDATE)` 제거 | 제거 | **동치** | 스키마 실패 시 `recoverKnownSettings`가 키마다 기본값으로 되돌린다(`settings-migration.ts:17-25`) — `'yes'` 입력이 그대로 `true` | 동치 |
| V11~V13 | EP-03 enabled·간격·상수 | 고정값·다른 값 | 잡음 3 | `scheduler.test.ts` '…fixed 6-hour interval' | — |
| B01a~B05 | B1~B5 diff 자리 13 | 제거·뒤집기 | 잡음 13 | `update-boot-gate.test.ts` | — |
| B06a~d | B6 타이머 콜백·늦은 결과·모드 뒤 열기·5000 | 제거·다른 값 | 잡음 4 | 같음 | — |
| B06e·B06f | `open()`·`runInstall()`의 `clearTimer()` 제거 | 제거 | **동치** | 남은 타이머 콜백은 `auto===true && !settled`일 때만 `open()`을 부르고, 결정 뒤엔 settled이거나 이미 `open`(멱등 `:161`)이라 publish 0 | 동치 |
| B07·B08a~e·B08g | B7·B8 | 제거·다른 값 | 잡음 7 | 같음 | — |
| B08f | `instanceof Error \|\| !ok` → `!ok` | 다른 값 | **동치** | `Error.ok`는 `undefined`라 같은 분기 — 변이가 잘못 고른 형태 | 동치 |
| **B08h** | `:127` 다운로드 뒤 `if (gate !== 'installing') return` 제거 | 제거 | **못 잡음** | 'B12 호스트 실패는 설치 중 게이트도 연다'가 다운로드를 끝내지 않는다 — 열린 뒤 다운로드가 끝나면 설치(앱 종료)를 부른다 | 확장 → D-2 |
| B09·B10a~c·B10e·B11a | B9~B11 | 제거 | 잡음 6 | 같음 | — |
| B10d | `gateRefreshed` 가드의 `gate` 항 제거 | 제거 | **동치** | `installWaiting`은 `installing`에서만 오르고 `open()`이 내린다(`:160`) | 동치 |
| **B11b** | `:142-147` 설치 예외 catch 제거 | 제거 | **못 잡음** | 설치 포트가 throw하는 입력이 없다 — 예외면 게이트가 `installing`에 남아 업데이트 화면에서 멈춘다 | 확장 → D-3 |
| B11c | `:148` 설치 뒤 `if (gate !== 'installing') return` 제거 | 제거 | **동치** | 열린 뒤 결과: `not-idle`은 `installWaiting`만 올리고 `gateRefreshed`가 `gate` 가드로 막는다 · `internal-error`는 `open()` 멱등 | 동치 |
| B12a~d | B12 | 다른 값·제거 | 잡음 4 | 같음 | — |
| E01~E05 | EP-06 생산·소비·스키마·운반값 고정 | 제거·고정값 | 잡음 5 | `shell-locale.test.ts` · `host-link.test.ts` | — |
| P01~P11 | EP-08 컨트롤러 초기·patch·비교·restore 3항 · store 초기·조회 실패·더미 | 다른 값·제거 | 잡음 11 | `updater.boot.test.ts` · `updateStore.bootGate.test.ts` | — |
| F01~F10 | `rootFrame` 3 · `BootScreen` 6 · `RootGate` 운반 1 | 제거·맞바꿈 | 잡음 10 | `rootFrame.test.ts` · `BootScreen.render.test.ts` · `RootGate.update.render.test.ts` | — |
| H01~H10 | EP-09 보임 집합 4 · 색 · busy 2 · 클릭 · hover · en 문구 | 제거·다른 값 | 잡음 10 | `UpdateHeaderEntry.render.test.ts` · `Header.update.render.test.ts` | — |

- 검산: 시도 87 = 잡음 79 · 못 잡음 2 · 동치 6 · 경계 0. 못 잡음 2건 분류: 확장 2(D-2·D-3).
- `잡음`의 실패 이유: 요약 열이 전부 "N failed | M passed"(파일 로드 실패 0) — 변이가 흉내 낸 실수로 단언이 깨졌다.
- 동작 보존 추출 라운드: 아니오.

## 5. V-pair closeout — `UT → IT → ST → AT`

| Pair | 결과 | 직접 증거 | §10 |
|---|---|---|---|
| VP-04 (MD-01 ↔ UT-01) | PASS — 확장 2(D-2·D-3) 별도 | `update-boot-gate.test.ts` 30케이스 · 분기 diff 자리 38 중 잡음 32 · 동치 4 | 12/12 분기 |
| VP-03 (MD-02) | PASS | V11~V13 | 1/1 |
| VP-02·VP-08 (MD-03·AR-03) | PASS | V06~V10 · `SettingsPatchSchema` 단언 | 3/3 |
| VP-06 (AR-01) | PASS | E01~E05 | 2/2 |
| VP-07 (AR-02) | PASS | P01~P11 · F01~F03 · F10 | 4/4 |
| VP-01 (R-01) | PASS — 목록 미고정(D-1) | V01~V05 | 목록 3 + 목록 밖 운반 2 |
| VP-09 (R-17) | PASS — 검색 미고정(D-1) | H01~H10 | 2/2 |
| VP-05 (SD-01) | PASS(합성 edge) · `index.ts` 배선 4자리 = 선언 경계 | edge별: start→VP-04 B1 · ready→VP-06 · 게이트→`setBootGate` P02 · store→프레임 F10 · ⑥ 조립 3시나리오 | 4 — 경계(AC19) |
| VP-10 (R-18) | PASS | `gate:` EP-07 음성 0줄 · 양성 TRD 3 · IPC_CONTRACT 3 · persistence 1 · runtime-ipc 2 · `check-doc-inventory --check` OK | 1/1 |
| VP-11 (R-19) | 사람 실기 대기 | AC19 | — |

### AC 세부와 합계

- AC1~AC18 ✅ — 각 AC의 좌표 실행(필터 15파일 449케이스 green) + 위 변이 잡음. AC19 ⚠️ Windows 설치본 실기.
- 합계 재측정: `✅ 18 · ⚠️ 1 · ❌ 0 = 총 19` · 자기보고 `18/19` · 커밋 trailer `Criteria-Met: 18/19` · INDEX 비고 `✅18·⚠️1` — 일치.

### 현재 변경의 운영 gate

브랜치 HEAD `197f02da`에서 실행(0335·0337 변경 포함 — 세 handoff 공용).

| Gate | 결과 | 관측 |
|---|---|---|
| 가드 6종 | PASS | append-only "2 migrations" · doc-inventory "9 items, 128 channels" · product-naming "2967파일 · 허용 7" · test-budgets "18 real-git suites ok" · ui-thread OK · compositor-rules "발견 4 · 허용 4" |
| `eslint ./src ./scripts`(`--fix` 없이) | PASS | 0 error · 19 warning — 0336 파일 0 |
| `npm run typecheck` | PASS | 3분할 출력 오류 0 |
| `vitest run`(필터 없음) | PASS(기준선 분리) | 1,200파일 중 1 failed · 1,195 passed · 4 skipped / 11,386케이스 중 8 failed — 전부 `claude-input.cli.integration.test.ts`: `--dangerously-skip-permissions cannot be used with root/sudo privileges`(실행 uid 0). 그 파일은 `17377100..HEAD`에서 바뀌지 않았다(`git log` 0) — 환경 원인 |
| `node --test scripts/*.test.mjs` · 빌드·스모크 | §9 | 0335 verify와 공용 실행 |
| message-bus | PASS | `git log -1 --format='%(trailers:only=true)' 0161c300` → Agent·Handoff·Status·Criteria-Met·Criteria-Pending·Verified-By·Co-Authored-By·Claude-Session |

## 7. 숫자 재측정

- 부팅 확인 호출부: `rg -n "updates\.check\(" app/src/main -g '!*.test.*'` → 3(`handlers/update.ts` 사용자 · `index.ts` 주기 · `index.ts` 게이트 포트) — plan §7 "TO-BE 2 + 핸들러 1"과 같다.
- 문서 음성 0줄(EP-07 rev.2 명령).

## 8. 사람 실기

| 항목 | 기계 검증한 범위 | 남은 사람 실기 |
|---|---|---|
| AC19 | 결정 규칙 전부 · 컨트롤러 조립 3시나리오(⑥) · 렌더 문구·색 클래스 | Windows 설치본 + 게시된 릴리스: 켜짐 부팅 자동 설치 → 새 버전 실행 · 사용 중 발견 → 헤더 글자 · 꺼짐 → 대화상자 · 두 테마 글자 색 |

## 9. 게이트 재실행

- 실행 명령: §5 표 + `node --test scripts/*.test.mjs` · `npx electron-vite build && node scripts/smoke-hosts.mjs && node scripts/smoke-preload.mjs out/preload`(결과는 [0335 verify §9](../0335-compositor-scroll/verify.md)와 공용).
- 게이트가 작업 트리를 바꿨는가: 없음 — lint는 `--fix` 없이 돌렸다.
- 잔여물: 없음 — 독립 축 테스트 파일은 실행 뒤 지웠다(`git status` 앱 변경 0).

## 11. Repository operation checks

- INDEX: 상태 `IMPL_DONE` · 다음 주체 `Claude (verify 1)` 하나 · 대상 커밋 자리표시자 → 이번에 `7ae1726e`·`5d1c24ee`(설계) · `0161c300`(r1) 기입(모두 PR 브랜치 해시, `main` 미병합).
- `[구현자 기입]` 7필드: 설계 리뷰 · 강제 지점 전수 · 잠금(sweep 65행) · Product/UX · 놓친 잠재 문제 · 구현 보고 · Review Signals — 전부 있음.
- trailer 파싱: 위 표. 인용 해시 `cat-file -t` = commit.

## 13. Finding disposition

| # | finding | 분류 · 근거 | disposition | 후속 |
|---|---|---|---|---|
| D-1 | §10 자리 목록이 검색 출력과 다르다 — EP-01(미분류 6, 운반 `GeneralTab.tsx:276·277` · rollback 술어 밖) · EP-09(검색이 보임 집합 상수를 못 찾음) | plan 내부 불일치(검색 출력↔§10 목록) | PLAN_GAP | 설계자가 EP-01·EP-09 검색·목록 고정(oracle은 V04·V05·H01~H04가 이미 잡는다) |
| D-2 | 다운로드 중 `hostsFailed()`로 열린 뒤 다운로드가 끝나면 설치를 부르지 않는 가드(`update-boot-gate.ts:127`)가 잠기지 않았다(B08h) | 확장 — B12 칸은 결과 `open`만 적고 "열린 뒤 설치 0"을 적지 않는다 | PLAN_GAP(창 안) | 설계자: B12 칸에 "설치 중 호스트 실패 뒤 다운로드 완료 → 설치 0" 채택 또는 경계 |
| D-3 | 설치 포트 예외를 `internal-error`로 바꾸는 catch(`:142-147`)가 잠기지 않았다(B11b) — 예외면 게이트가 `installing`에 남는다 | 확장 — 가정 입력(컨트롤러 `quitAndInstall`은 catch 안에서 결과를 돌려준다) | PLAN_GAP(창 안) | 설계자: B11 칸에 "설치 예외" 입력 채택 또는 경계 |
| D-4 | 설계 커밋 `5d1c24ee`에 파일 이동 1건 | 비귀속(이력) | NON_BLOCKING | 기록 |

### 발견 원장 — verify 1

| ID | disposition | 직전 상태 | 이번 결과 | 직전 기록 | 증거 |
|---|---|---|---|---|---|
| D-1 | PLAN_GAP | — | 열림 | — | 새 실행 |
| D-2 | PLAN_GAP | — | 열림 | — | 새 실행 |
| D-3 | PLAN_GAP | — | 열림 | — | 새 실행 |
| D-4 | NON_BLOCKING | — | 열림 | — | 새 실행 |

## 14. Review Signals

| 리뷰 필요 여부 | 근거 | 검토할 질문 |
|---|---|---|
| 불필요 | verify 1회째 — 의무 트리거 없음. 앞 회차 기록 없음 | — |

- 이전 라운드와 같은 증상: 해당 없음(verify 1).
- 관련 plan 지침: EP-01 목록 차이는 구현자가 설계 리뷰에서 먼저 보고했다(📝).
- 독립 축(⑥) 발견: 0.

## 15. 결론

- 상태: RETURN_TO_PLAN · verify 1회째(창 안).
- 리뷰 불필요 — verify 1회째, 의무 트리거 없음.
- pair 결과: REQUIRED PASS 9 · 경계 포함 PASS 1(VP-05) · 사람 실기 1(VP-11) · PAIR_FAIL 0.
- PLAN_GAP: D-1 → VP-01·VP-09 · D-2·D-3 → VP-04.
- AC: ✅18 · ⚠️1 · ❌0 = 19.
- 다음 단계: 설계자가 D-1~D-3을 ΔV(또는 rev.3)로 고정하고 별도 설계 커밋으로 `plan/READY` → 구현자는 D-2·D-3 입력 테스트만 더하면 된다(코드 변경 불필요 예상).
