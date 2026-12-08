# Verify — 0333-global-plugin-mcp-turns

## 판정 — verify 3회째: **PASS** (기계 범위)

막는 발견 0 · 다음 주체 사람(AC8 NSIS 설치본 GUI 실기). 게이트 PASS(583 s/600 s)·head CI green이고 체크리스트 8항에서 고침이 나오지 않았다. verify 2의 V4는 등록 변이 `V4` red로 닫혔다.

| 항목 | 값 |
|---|---|
| 검증 세션 | 구현 대화(r3·r3.1 — `gemini`)가 아닌 세션 · 에이전트 `claude` — 구현과 다른 에이전트라 다른 모델: 예. 이 세션은 ΔV5(`a857b798`, 동치 1건 등록)를 쓴 설계 세션이라 동치 근거는 자기 산출물이다 — 생산 지점 census를 이번 턴에 다시 돌렸다(체크리스트 3) |
| 대상 | 구현 r3 `a5bc2e0c`(시험 8파일) · r3.1 `150011b5`(게이트 재실행만) · 설계 ΔV4 `02f101b9` · ΔV5 `a857b798` · 검증한 head `150011b5` |
| 확장 창 | verify 3회째 — 창 밖. 사용자 요구 변경 ΔV로 다시 열린 노드 없음(ΔV3 설계 공백 채택 · ΔV4 판정 형식·범위 분할 · ΔV5 동치 분류 — 모두 node 불변) |
| 기준선 | 구현 커밋의 plan diff는 `[구현자 기입]` 추가만(삭제 줄 0). `gate.json`·보호 시험 원본은 설계 커밋 `02f101b9`·`a857b798`(`Status: designed`)만 바꿈 · Hook-Override 0(`99048270..HEAD`) · `check-handoff.mjs --range 4c8b6505..HEAD` 10커밋 위반 0. 0333 제품 코드 diff `b1bb4bd5..HEAD` 0(시험·`AGENTS.md`만) |
| 게이트 | [`evidence/gate/verify3.md`](evidence/gate/verify3.md) — **PASS** · 583 s / 600 s · 보호 시험 1/1 동일 · pair 4/4(UT 110 · IT 6 · ST 20 · AT Claude CLI 8) · 변이 97(red 96 · green 1 = 동치 `TM-input-resources.ts:51-nullish4` · SKIP 0) · oracle 기준 9/9 통과 · 찾은 것 0 |
| CI | head `150011b5`(PR #665) GitHub Actions: `CI` [47280015778](https://github.com/muzaby/orca-skin/actions/runs/47280015778) success — 가드 6 · Lint 183 s · Typecheck 73 s · Test 467 s · smoke 2, 15스텝 전부 success. `Handoff protocol` [47280015906](https://github.com/muzaby/orca-skin/actions/runs/47280015906) success. 주석 11 = warning만(Node 20 폐기 1 · eslint 10). 테스트 파일·케이스 수는 로그가 인증 필요(HTTP 403)라 못 봤다 |
| review 필요 | 불필요 — 회귀·새어 나간 결함·9회째 CLOSED 사건 없음 |

### 체크리스트

| # | 확인 | 결과 · 근거 |
|---|---|---|
| 1 | 시험이 설계 문장을 검사한다 | ✅ AT: 7종(명령·훅·번들·복합·native·external·builtin) 같은 대화 ON→OFF→ON의 요청 스키마·호출 결과·명령 본문·훅 1/0/1(AC1·AC5) + A/A/B 동시 응답(AC2). ST `adapter.native-plugins.test.ts`(A5a·A7) · IT 두 파일 · UT는 §19-C 입력 칸과 1:1 — 예: A1 OFF·ON·미지정 + 반대값 user 키, A2 번들±·번들 밖±·users 소속·미지정·definitions 없는 snapshot |
| 2 | production 경로 진입 | ✅ AT는 실제 `SessionRuntime`+`ClaudeAdapter`·고정 CLI·로컬 endpoint. IT `extension-catalog.test.ts`는 실제 handler를 test transport·실제 `SettingsStore`로, `app/extension-control.test.ts`는 실제 data-host write ops·agent link·settings mirror를 peer loopback으로 잇는다. UT는 실제 함수를 부른다 |
| 3 | 핵심 자리·인용 · 동치 근거 | ✅ coreSites 19의 인용 24조각이 plan 원문과 일치(스크립트 대조) — A3·A7 인용은 Part I §4–6 문장이고 AC5·AC9 입력이 그 문장을 시험한다. AC2·AC3·AC8 운반 줄(E1~E6)은 ΔV4 D16 경계(제품 코드 diff 0 확인). 동치: `:48` 루프는 `managed`가 있을 때만 돌고 `users`는 필수(`common/managed-mcp.ts:23`), 생산 `managed-source.ts:24·37·70·80`·`remote-tools.ts:116·289·327`, 주입 `builder.ts:86` 1곳 — 반례 0 |
| 4 | Decision·Product/UX end-to-end | ✅ D1(A5b 순서·AT) · D2(AT A/A/B) · D3(AT 7종 1/0/1) · D4(AT가 `session.updated`의 native ID 동일을 단언) · D5·D11(C5a·A1) · D12·D13(게이트) · D14(0339 verify 1 PASS `b24be7fb`) · D15·D16 경계 |
| 5 | diff 실패 모드 | 해당 없음(제품 코드 0) — r3·r3.1 diff는 시험 8파일·evidence·plan. AT는 턴마다 `scaleMs(30_000)` 상한이고 이번 부하 실행 55.9 s(8건 · r3.1 29.7 s)에서도 통과 |
| 6 | 역방향 탐색 | ✅ 0333 커밋이 바꾼 제품 60파일 · export 462. §3 정책 비대칭 없음. §1·§2는 N3 때문에 같은 판정을 Node로 다시 셌다 — 0333 줄(blame) 후보 2: `UnregisteredClaudeMcpError`(`input-resources.ts:160` throw → `:204` catch, export만 불필요) · `sharedMcpResponses`(`.testfixture.ts` — 시험 전용이 의도). 나머지 28은 0333 밖 커밋의 줄 |
| 7 | 사람 실기 경계 | AC8 NSIS 설치본 GUI(§19-A 실행표)만 남긴다. 기계 범위 증거는 배포·정리 단위 시험과 r1.4 Windows Claude 재시작 smoke(verify 1) |
| 8 | 운영 산출물 | ✅ INDEX `impl/IMPL_DONE` · 다음 주체 하나(검증자) · `[구현자 기입] 구현 보고 (r3.1)` 다섯 필드 · trailer 파싱(위 기준선) · 0333 커밋이 바꾼 `AGENTS.md` 0 |

### 발견

| ID | 발견 | 출처 | 처리 | 근거 |
|---|---|---|---|---|
| N1 | 예산 여유 17 s(583/600) | `verify3.json` `elapsedSeconds` | 불필요 — 예산 안 | CPU 부하 67%에서 변이당 시간이 r3.1의 약 2배(AT 55.9 s · `TM-adapter.ts:578-nullish1` 50.5 s). 조용한 실행 281 s(r3)·302 s(r3.1) |
| N2 | 동치 등록이 변이 ID로만 맞춰진다 | `gate.mjs` `classifyMutants`(`eq.has(baseId(r.id))`) | 불필요 — 0333 범위 밖(게이트 도구) | 같은 줄이 다른 식으로 바뀌어도 종류·순번이 같으면 동치로 남는다. 이번 head의 spec `new`는 ΔV5 근거와 같다 |
| N3 | Windows에서 `scan-surface.sh` §1·§2가 항상 공집합이다 | `rg -c -w`가 `app/src\main\…`을 내 `count_refs`의 정의 파일 제외(`[ "$f" = "$def" ]`)가 맞지 않음 — 정의 줄이 프로덕션 참조 1로 세진다 | 불필요 — 0333 범위 밖(검증 도구) | 원 스크립트 60파일 실행: 후보 0. 경로를 맞춘 Node 재계산: 후보 30(체크리스트 6) |

### 사람 vs 에이전트

- AC8 NSIS 설치본 GUI 인수(§19-A 실행표 1~6)만 사람 실기로 남긴다 — 사용자 PC에 설치본을 깔고 두 탭을 실제로 클릭하는 외부 환경 작업이다.

### 갱신한 곳

- plan `[검증자 기입] 파생 이슈`: V4 → 닫힘(verify 3).
- INDEX: 0333 `verify/PASS`(기계 범위) · 다음 주체 사람(AC8 실기) · 라운드 3 · 대상 커밋 좌표 6개 기입(PR 브랜치 해시 — `git cat-file -t` commit, `origin/main` 미병합). archive 이동은 AC8 실기 뒤.
- 후보 표: 없음.

## 판정 — verify 2회째: **RETURN_TO_PLAN** (기계 범위)

**V1 닫힘. 막는 발견 2** — 이행 1(V4 `BLOCKING`) · 확장 1(V5 `PLAN_GAP`, 창 안). 둘 다 ⑥ 독립 축에서 나왔다. 설계자가 V5를 채택하거나 경계로 선언한 뒤 구현자가 V4를 닫는다. AC8 NSIS 설치본 GUI는 사람 실기로 남는다.

| 항목 | 값 |
|---|---|
| 대상 | r2 `ef53bfa8`(시험만 — `input-resources.test.ts` +1) · ΔV2 `3cac258e` |
| 확장 창 | verify 2회째 — 창 안(마지막). 사용자 요구 변경 ΔV 없음 |
| 기준선 | `17c6e445..ef53bfa8`의 plan 변경 = ΔV2(설계자 커밋 `3cac258e`, V2·V3 경계 선언)와 `[구현자 기입] r2`·파생 이슈 V1 상태. 구현 커밋이 AC·Decision·§10을 바꾸지 않았다. 제품 코드 diff `b1bb4bd5..ef53bfa8 -- app/` = 시험 1파일 |
| ② 인용 변이 | V1의 `input-resources.ts:88-and2`·`-candidate4` **red** — 예전 8개 시험은 그대로고 늘어난 1개만 실패(`1 failed \| 8 passed (9)`). **V1 닫힘** |
| ③ 직전 못 잡음·동치 | V2·V3는 ΔV2로 `경계` — 뺀다. 동치 3은 그 파일들의 제품 코드가 verify 1 이후 바뀌지 않아(diff 0) 근거 그대로 |
| ④ 덮개 회귀 | oracle 파일 `input-resources.test.ts`가 바뀜 → 그 파일의 이전 `잡음` `:88-and1`·`-spread3` 다시 돌림 — **red 유지**. `red → green` 0 |
| ⑦ sweep | 이번 diff가 닿은 열거 항목 0(시험만 · ΔV2는 경계만) + 직전 실패 항목 = `:88` 항 4개 전부 red. 앞 verify 전수 잔여 0. **잔여 0** |
| ⑥ 독립 축 | `input-resources.ts:34-39`(§10 value 줄 밖 — 34는 value 줄) 항 변이 4 + 손 변이 5(열쇠 맞바꿈 · 다른 id 삭제 · 미지정을 OFF로 · ON에도 삭제 · 34 사본 대신 별칭). red 7 · **green 2 → V4·V5**. green 2는 넓은 oracle(`vitest related` 70파일 648)과 실제 Claude CLI 시험(`claude-input.cli.integration.test.ts` 8/8)에서도 green |
| gate | `npm run typecheck` exit 0 · 바뀐 두 파일 eslint 0. 파일 필터 없는 vitest·`node --test`·build·smoke는 판정이 PASS가 아니라 다음 verify의 마지막 트리에서 돈다 |

변이 spec과 결과: [항·손 변이](evidence/verify2/v2.jsonl) → [좁은](evidence/verify2/v2-narrow.tsv) · [related](evidence/verify2/v2-related.tsv) · [CLI](evidence/verify2/v2-cli.tsv).

### 고장 이력 — verify 2

| ID | 자리 | 종류 | 바꾼 내용 | 직전 | 결과 | 잡은 시험 | 분류 |
|---|---|---|---|---|---|---|---|
| TM-:88-and2 | `input-resources.ts:88` | and | `runtimeTools`를 원래 스냅숏으로 | 못 잡음 | 잡음 | `drops an OFF built-in runtime server …` | ② V1 |
| TM-:88-candidate4 | `:88` | candidate | `servers` 속성 제거 | 못 잡음 | 잡음 | 같음 | ② V1 |
| TM-:88-and1 · -spread3 | `:88` | and · spread | 가드 제거 · 스프레드 제거 | 잡음 | 잡음 | 기존 시험 | ④ |
| TM-:36-nullish1·2 · :38-if1 | `:36`·`:38` | nullish · if | 플러그인 목록 비움 · OFF 삭제 끔 | — | 잡음 | 새 시험 | ⑥ |
| AX6-key-swap | `:37` | 맞바꿈 | 선택 키를 `sourceId` 대신 서버 id로 | — | 잡음 | 새 시험 | ⑥ |
| AX6-delete-wrong | `:38` | 다른 값 | `servers.delete(sourceId)` | — | 잡음 | 새 시험 | ⑥ |
| AX6-delete-on-true | `:38` | 뒤집기 | ON 선택에도 삭제 | — | 잡음 | 새 시험 | ⑥ |
| AX6-alias-34 | `:34` | 호출 대체 | 사본 대신 호출자 Map 별칭 | — | 잡음 | 새 시험(스냅숏 보존 단언) | ⑥ |
| **AX6-undefined-as-off** | `:38` | 다른 값 | `enabled === false` → `!enabled` (미지정 내장도 삭제) | — | **못 잡음** | — | **이행 V4** |
| **TM-:39-if1** | `:39` | if | 선택한 내장 서버를 targets에 넣지 않음 | — | **못 잡음** | — | **확장 V5** |

### 막는 발견

| ID | 분류 | 근거 |
|---|---|---|
| V4 | **이행** | AC4 “미지정 항목은 기존 기본값을 따른다” · MD1↔UT1 “프로젝트 기본값 → 유효 선택”. 선택을 저장한 적 없는 내장 MCP(설치 직후 `extensionControl.global('claude')`에 키 없음 — `adapter.ts:577`)의 런타임 서버를 지워도 시험 전부 통과. 대응: r2 시험에 미지정 내장(`plugins`에 있고 선택 키 없음)을 더해 그 서버가 남는지 단언 |
| V5 | 확장(창 안) | 선택한 내장 서버의 등록·연결 확인(`targets` → `applyClaudeInputResources` 대기·제외)을 빼도 실제 CLI 시험까지 green. plan에 내장 서버의 등록 확인 문장이 없다 — AC1 첫 요청 스키마는 CLI 시험이 이 변이 아래서도 통과해 재현되지 않았다. 설계자: 채택(내장 ON 미등록 시 제외를 AC·§10에) 또는 경계 선언(in-process SDK 서버는 시작과 함께 등록) |

### 발견 원장 — verify 2

| ID | disposition | 직전 상태 | 이번 결과 | 직전 기록 | 증거 |
|---|---|---|---|---|---|
| V1 | BLOCKING | closed 보고 | 닫힘 | — | 새 실행 |
| V2 | PLAN_GAP | 열림 | 닫힘 | — | 기존 증거 재분류 |
| V3 | PLAN_GAP | 열림 | 닫힘 | — | 기존 증거 재분류 |
| V4 | BLOCKING | — | 열림 | 검사 완료 | 새 실행 |
| V5 | PLAN_GAP | — | 열림 | — | 새 실행 |

V4의 `직전 기록`: AC4·MD1↔UT1 범위는 verify 1이 ⑦을 §10 value 줄로 한정해 `:38`을 돌리지 않았지만 판정은 그 범위를 덮었다고 기록했다(검사 완료).

### Review Signals

- 사실: V1 닫힘. ⑥에서 발견 2(이행 1 · 확장 1) — 둘 다 §10 value 줄 바로 옆 줄(`:38`·`:39`)이다. ⑦을 value 줄로 좁힌 결정(사용자 지시)이 AC 동작 기준을 운반하는 이웃 줄을 빼는 사각을 만들었다.
- 반복된 환경 한계: `mutate.py` cp949·`newline` 우회. oracle 경로 오기로 가짜 red 1회 — 출력 요약(`exclude: …`)을 읽어 버리고 다시 돌렸다.
- 설계자 = 검증자(Claude).
- 리뷰 필요 여부: **필수** — `review_metrics.py --judge 0333` → `필수 · F 3 → 2 · 검사 완료 범위의 늦은 발견 V4`(exit 3). 검토할 질문: ⑦을 §10 value 줄로 좁힐 때 AC 동작 기준(AC4 미지정)을 운반하는 이웃 줄(`:38`)이 분모에서 빠졌는데, 범위 축소 규칙이 열거 원문 중 AC 동작 기준을 어떻게 보존해야 하는가.

## 판정 — verify 1회째: **RETURN_TO_PLAN** (기계 범위)

**막는 발견 3** — 이행 1(V1 `BLOCKING`) · 확장 2(V2·V3 `PLAN_GAP`, 창 안). 설계자가 V2·V3를 채택하거나 경계로 선언한 뒤 구현자가 V1을 닫는다. AC8의 NSIS 설치본 GUI 인수는 사람 실기 경계로 남긴다(§10).

| 항목 | 값 |
|---|---|
| 대상 | 구현 `f4045e3b`…`f9993dfd`(r1) · `0bd922c2`(r1.5) · `0e233e1f`(r1.6) · `b1bb4bd5`(r1.7) · 설계 V1 `534ef35f` · ΔV1 `4d16638a` · D8 `63c8f6a6` |
| 확장 창 | verify 1회째 — 창 안. 사용자 요구 변경 ΔV 없음(D7 → 0337 대체 · D8은 범위 축소) |
| 범위 | 사용자 지시(2026-12-03 “검증 시간은 짧게 … 실제 필요한 부분만”)로 ⑦을 §10 운반 줄에 한정 — §10 E1~E6 + ΔV1 추가식 8개를 `site_census.mjs`로 돌린 `value` 줄 277개([r1.6 목록](evidence/r1.6/site-value-lines.txt)) |
| 기준선 | `63c8f6a6..HEAD`에서 plan 삭제 줄 0 — 구현 커밋은 `[구현자 기입]`만 덧붙였다. Decision·AC·§10 무변경 |
| ⑥ 독립 축 | Windows에서 처음 돈 Claude 실제 CLI 시험 `claude-input.cli.integration.test.ts` **8/8 통과**(51s — 명령·훅·번들·복합·native·external·builtin 7종 + A/A/B). 발견 0. [출력](evidence/verify1/axis6-claude-cli.txt) |
| ⑦ sweep | 운반 줄 위 0333 변이 69 전부 최종 트리(`b1bb4bd5`)에서 재실행 — 좁은 oracle red 56 · green 13 → green 13을 `vitest related`(CLI 통합 제외)로 재실행 → red 1 · **green 12**. 전수 잔여 0. [좁은](evidence/verify1/sweep-narrow.tsv) · [넓은](evidence/verify1/sweep-related.tsv) |
| gate | 판정이 PASS가 아니라 verify 2에서 마지막 트리로 돈다. 참고: r1.7 최종 gate(vitest 1,213파일 실패 0 · typecheck 수정 후 0)는 구현자 보고라 증거로 쓰지 않았다 |

### 못 잡음 12 — 분류

| ID | 분류 | 변이 | 근거 |
|---|---|---|---|
| V1 | **이행** | `input-resources.ts:88-and2`·`-candidate4` — `runtimeTools`에 선택 OFF로 지운 `servers` 대신 원래 목록을 넘김 | AC1 “둘째(OFF)는 스키마 부재·강제 호출 시 핸들러 0회” · §10 E5 “인증×선택 네 칸”. `claudeInputResources`가 `enabled === false`인 내장의 런타임 서버를 지우는(`servers.delete(id)`) 결과가 SDK로 가는 edge다 |
| V2 | 확장(창 안) | opencode `adapter.ts:184-if1`·`-and2`·`-and3`·`-or4`·`-or5` — 관리형 MCP의 `failed`·`needs-auth`를 `reportMcpFailure`로 보고하는 조건 | plan에 보고(알림) 문장이 없다. 0333 `f4045e3b`가 쓴 줄 |
| V3 | 확장(창 안) | `managed-connections.ts:160-or1`·`-or2` — 다시 매핑할 때 이전 `unregistered:` 행을 거르는 필터 | plan에 재매핑 문장이 없다. 입력에 managedSource·`unregistered:` id가 함께 오는 경로를 찾지 못했다 |
| — | 동치 3 | `native-resources.ts:35-nullish2`(`JSON.stringify([1,undefined])` = `[1,null]`) · opencode `configured-resources.ts:184-and2`(플러그인 id = `plugin:<sha256>`, `plugin-installation.ts:14`) · `ExtensionsCatalogView.tsx:69-and1`(카탈로그 Orca 행 id = `managedChoiceKey`, `managed-mcp.ts:59`) | 코드 확인 |

**구현자 보고와 어긋난 것**: r1.6 넓은 oracle에서 red로 센 `input-resources.ts:88-and2`·`-candidate4`와 `adapter.ts:184-and2`·`-and3`·`-or5`가 이번 재실행에서 green이다. 당시 요약이 모두 `1 failed | N passed`였다 — related 집합 안의 간헐 실패 시험 하나가 변이와 무관하게 실패해 가짜 `잡음`이 됐다. 어느 시험인지는 출력이 남지 않아 특정하지 못했다.

### 발견 원장 — verify 1

| ID | disposition | 직전 상태 | 이번 결과 | 직전 기록 | 증거 |
|---|---|---|---|---|---|
| V1 | BLOCKING | — | 열림 | — | 새 실행 |
| V2 | PLAN_GAP | — | 열림 | — | 새 실행 |
| V3 | PLAN_GAP | — | 열림 | — | 새 실행 |

### 사람 vs 에이전트

AC8의 NSIS 설치본 GUI 인수(§19-A 실행표 1~6 — 실제 설치·두 탭 클릭·파일 이벤트·시험 Jira)는 사용자 PC에 앱을 설치하는 실제 외부 환경 작업이라 사람 실기로 둔다. 기계 범위의 AC8 증거는 Windows Claude 재시작 smoke(r1.4) · 배포·정리 단위 시험이다.

### Review Signals

- 사실: ⑦ 1회째에서 이행 1 · 확장 2. 구현 sweep의 가짜 잡음 5건이 간헐 실패 시험에서 나왔다 — 변이 결과를 `1 failed`만 보고 `잡음`으로 셌다.
- 반복된 환경 한계: Windows에서 `mutate.py`(트리 종료·cp949)·`site_census.mjs`(`/bin/bash`·`rg`) 우회.
- 설계자 = 검증자(Claude) — plan validity는 자기 설계 감사다.
- 리뷰 필요 여부: **불필요** — `review_metrics.py --judge 0333` → `불필요 · verify 1이 원장의 첫 회차 — 비교할 직전 점수 없음(F 3)`(exit 0).
