# Verify — 0378-opencode-v2-instructions

> 절차 정본은 [`handoff-verify/SKILL.md`](../../../.agents/skills/handoff-verify/SKILL.md), 판정 표·확장 창은 [`docs/handoff/AGENTS.md`](../AGENTS.md). 판정 값은 게이트 결과 파일이 정본이다.

## 판정 — verify 1회째: **FAIL**

게이트 PASS · head CI green이지만 막는 발견 2(고침 구현자 2 · 설계자 0) — 둘 다 이번 diff가 더한 요청의 답이 늦을 때 생긴다. 지시문이 빠지던 결함(0371 D19)은 닫혔다. 다음 주체는 구현자(Gemini)다.

| 항목 | 값 |
|---|---|
| 검증 세션 | 새 세션 · 에이전트 `claude` · 구현 턴(`gemini`)과 다른 에이전트 |
| 대상 | 구현 커밋 `91610f4b` · `a71c18d5`(r1) · 설계 `851c9207` · `c08137c8` · 검증한 head `a71c18d5` |
| 확장 창 | verify 1회째 — 창 안 · 사용자 요구 변경 ΔV로 다시 열린 노드: 없음 |
| 기준선 | 구현 커밋이 바꾼 plan 규범 행: 없음(`[구현자 기입]`만) · 보호 시험·`gate.json` 설계 커밋 밖 변경: 없음 · `Hook-Override` 0.<br>`prototype.patch`를 거꾸로 붙일 수 있다(`git apply --check -R` 통과) — "수정 없이 적용"이라는 보고와 맞는다 |
| 게이트 | [`evidence/gate/verify1.md`](evidence/gate/verify1.md) — **PASS** · 195 s / 600 s · 보호 시험 19/19 · pair 6/6 · 변이 26(red 26 · green 0 · SKIP 0) · 찾은 것 없음 |
| CI | head의 GitHub Actions(PR #719): `ci.yml`(run 53065071380) · `handoff.yml`(53065071377) · `OpenCode 2.x on Windows`(53065071411) 모두 success.<br>로그 관측(Windows): vitest 1,459파일 passed · 11 skipped(15,672 시험 passed) · eslint 0 errors · 20 warnings.<br>실제 CLI 시험 6파일 98 passed · 2.x 어댑터 24파일 518 passed · 커밋 검사 239개 위반 0 |
| review 필요 | 불필요 — 회귀 0 · 새어 나간 결함 보고 없음 · 1회째 |

### 체크리스트

| # | 확인 | 결과 · 근거(파일:줄 · 시험 이름 · 명령) |
|---|---|---|
| 1 | 각 pair의 시험이 그 레벨의 설계 문장을 검사한다 | ⚠️ AC1 ~ AC8과 §5의 상태 전이는 맞는다. `recheck`의 UT는 쉼 · 작업이 남음 · 묻지 못함만 보고, **묻는 사이에 새 질문이 넘어가는 입력**이 없다 → D1. `tidy`에는 같은 입력의 시험이 있다('묻는 사이에 새 답변이 시작했으면 빼지 않는다') |
| 2 | 시험이 production 경로에 들어간다 | ✅ ST-01 · IT-01은 실제 `OpenCodeAdapter` → `channel` → `session`에 가짜 서버만 끼운다. `server.ts:206 · 252`의 `started`는 AT-01의 비정상 종료 8건(넷 × 두 버전)이 실제 CLI로 지난다 |
| 3 | AC마다 핵심 자리가 있고 인용이 맞다 · 동치 근거 | ✅ C1 ~ C7의 인용이 §7 원문에 있다 — AC1(C2 · C6) · AC2(C7) · AC3(C6 · C7) · AC4(C6) · AC5(C3 · C4) · AC6(C3) · AC7(C1 · C5) · AC8(C6). `equivalents` 0.<br>§10 census 셋을 다시 돌려 모두 미분류 0 |
| 4 | ACTIVE Decision · Product/UX end-to-end | ⚠️ D-901 ~ D-907의 경로는 성립한다. plan의 측정 도구를 다시 돌렸다(네 갈래 × 두 버전 × 10초) — 모델 요청 1,017번 중 지시문 없음 0 · 쉰 뒤 남음 0.<br>정책이 되돌아온 뒤의 질문(0371 §5)은 D1에서 어긋난다 |
| 5 | diff 실패 모드 | ❌ 요청의 지연에서 D1 · D2. 그 밖은 결함을 찾지 못했다 — 빼기 실패(§10 선언 경계) · 서버 종료 중 · 겹친 `tidy` · 다시 읽기 중의 결과 · 앞 서버의 기록 · 요청 수 |
| 6 | 역방향 탐색(`scan-surface.sh c08137c..a71c18d`) | ✅ 값 export 중 참조 0은 없다. 테스트에만 나오는 넷(`OpenCodeMcp` 등)은 이번에 더한 것이 아니고 2.x 모듈은 앱에 잇지 않는다. 형제 비대칭 0 · 작업을 가르는 자리는 `jobs` 하나 |
| 7 | 사람 실기 경계 | ✅ 없음 — 앱에 연결하지 않아 볼 화면이 없다. 비정상 종료와 Windows는 AT-01과 러너가 본다 |
| 8 | 운영 산출물 | ✅ INDEX IMPL_DONE · 다음 주체 하나 · `[구현자 기입]` 다섯 필드 · trailer 파싱 · `check-handoff.mjs --range c3a5f1e..a71c18d` 위반 0. 바뀐 `AGENTS.md` 없음 |

### 발견

| ID | 발견 | 출처 | 처리 | 근거 |
|---|---|---|---|---|
| D1 | 쉬는 대화의 정책이 풀려 남은 일을 묻는 사이에, 정책을 되돌리고 넘긴 새 질문을 "설정이 바뀌어 멈췄습니다"로 멈춘다. 0371에서는 멈추지 않았다 | AC5 · 0371 §5 상태표 · 0371 AC14 / VP-04 | 고침(구현자) | AC5 "쉬는 대화는 정책이 풀려도 멈추지 않는다", 0371 §5 "다음 질문은 파일을 되돌린 뒤 답한다".<br>`session.ts:753`이 `quiet`을 본 뒤 `pending()`을 기다리고, 그 사이에 시작한 질문의 답변을 남은 일로 센다.<br>실제 CLI에서 `job.list` · `session.active`가 150 ms씩 늦을 때 질문 79번에 9번. 늦추지 않으면 96번에 0번 |
| D2 | 다시 연 대화에 지시문 없는 질문을 보낼 때 빼는 요청에 답이 없으면, 멈춰도 질문이 돌아오지 않는다 | AC7의 경로 · 0371 AC17 / VP-04 | 고침(구현자) | 0371 AC17 "언제 멈춰도 … 답하지 않은 질문은 돌려준다".<br>`place`가 받은 `signal`을 `clear()`에 넘기지 않는다(`session.ts:770 · 811`). 같은 자리의 넣는 요청은 멈추면 바로 돌려준다.<br>가짜 서버에서만 재현했다. 실제로는 답이 올 때까지만 늦는다 |
| N1 | 빼는 요청이 한 번 실패한 뒤 다시 보낸 지시문 없는 질문이 옛 지시문을 따른다 | 리뷰 | 불필요 | §10 선언 경계 "서버가 살아 있는데 지시문을 빼는 요청이 실패하면 대화에 남는다(0371과 같다)". 0371 코드에서도 옛 지시문이 남는다 |
| N2 | plan 메타의 구현 주체는 Claude인데 `gemini`가 구현했다 | plan 메타 ↔ trailer | 불필요 | plan이 "사용자가 바꿀 수 있다"고 적었고, 검증이 다른 에이전트라 독립성을 충족한다 |

**재현** — 임시 worktree의 시험이고 저장소에는 넣지 않았다. 시험의 틀은 `session.test.ts`의 머리말(가짜 서버)이다.

1. D1 가짜: `restore`를 붙들고 `hand([prompt('질문')], 'SESSION')` → `check`를 한 번 실패시키고 `config.updated` → `session.active`를 20 ms 늦추고 3 ms 뒤 `restore`를 푼다. 결과는 `ended error`와 `session.interrupt`이고, 같은 시험을 0371의 `session.ts`(`5a8481d8`)로 돌리면 `ended end_turn`이다.
2. D1 실제 CLI(2.4.6 · 2.6.7): 프로젝트의 `opencode.json`이 정책을 푼 폴더에서, 쉴 때 앱의 정책 파일을 지우고 0 ~ 350 ms 뒤 질문한다. `recheck`에서 "쉬었는데 남은 일이 있다"로 판정된 때를 셌다. 답변 도중에 정말로 풀려 멈춘 것은 세지 않았다 — 옛 코드에도 있고 맞는 동작이다.
3. D2 가짜: `session.resume()` 뒤 `instructions.remove`가 신호가 끊길 때만 끝나게 하고 지시문 없이 `hand` → `session.stop()`. 0.8초 뒤에도 대기 중이다. `instructions.put`을 같은 식으로 막으면 바로 거부된다.

- D1의 조건: 정책이 풀리는 때와 질문을 보내는 때가 겹치고, 두 요청의 답이 정책을 되돌리는 시간(0371 실측 0.15 ~ 0.6초)보다 늦어야 한다. 드물지만 이번 diff가 만든 결과이고, 고치는 데 계약을 바꾸지 않는다.

**구현자가 고칠 수 있는 근거**: 두 곳을 고쳐 봤다 — `recheck`가 `pending()`을 기다리는 사이에 `policy.restore`가 성공했으면 멈추지 않고, `place`가 `clear`에 `signal`을 넘긴다.

| 확인 | 결과 |
|---|---|
| 위 재현 1 · 3 | `ended end_turn` · 바로 거부 |
| 실제 CLI에 150 ms를 더한 D1 | 해당하는 때 5번이 모두 멈추지 않음 |
| `session.test.ts` | 145 passed |
| ST-01 · IT-01 · 0371의 계약 시험 셋 · `channel` | 6파일 89 passed |
| 0372의 `prototype.patch` | 그대로 붙음 |

- 다음 턴에 할 일
  - D1 · D2를 고치고 재현 1 · 3을 `session.test.ts`의 UT로 더한다. 보호 사본에는 더하지 않는다.
  - D2를 고치면 멈춤으로 끊긴 빼기 뒤에도 옛 지시문이 남을 수 있다. 지금은 `clear`가 요청 전에 `placed`를 내리므로 다음 질문이 빼지 않는다. **끊긴 빼기 뒤의 지시문 없는 질문이 다시 빼는지**(AC7)도 UT로 본다. 위의 시험 수정은 이것까지 다루지 않았다.
  - 등록 변이 M1 ~ M12가 찾는 글(§10)은 그대로 둔다. `gate.json`의 C4 ~ C7은 줄 번호라 앞에 줄이 늘면 어긋난다. 옮겨 간 줄을 구현 보고에 적으면 verify 2가 좌표를 고친다.

### 사람 vs 에이전트

- 사람 실기로 남긴 것과 그 이유: 없음.
- 못 본 것: 사용자 PC의 게이트 시간. Windows 러너에서는 설계 턴이 319초로 쟀고 이번에는 Linux만 쟀다. plan §8의 CLI 2.7.0 측정은 다시 하지 않았다.

### 갱신한 곳

- plan `[검증자 기입] 파생 이슈`: D1 · D2
- INDEX: `verify/FAIL` · 다음 주체 Gemini · 라운드 2 · 대상 커밋 좌표(`git cat-file -t`로 확인한 브랜치 해시. `origin/main`의 조상은 아니다)
- 후보 표: 없음

---

## 판정 — verify 2회째: **FAIL**

게이트 PASS · head CI green이지만 막는 발견 2(고침 구현자 2 · 설계자 0). D1 · D2의 동작은 고쳐졌다. D1의 새 시험이 그 수정을 잡지 못하고(D3), r1이 더한 물음에 답이 없으면 그 뒤의 질문이 모두 묶인다(D4). 다음 주체는 구현자(Gemini)다.

| 항목 | 값 |
|---|---|
| 검증 세션 | 새 세션 · 에이전트 `claude` · 구현 턴(`gemini`)과 다른 에이전트 |
| 대상 | 구현 커밋 `4835090a`(r2) · 설계 `851c9207` · `c08137c8` · 검증한 head `4835090a` |
| 확장 창 | verify 2회째 — 창 안 · 사용자 요구 변경 ΔV로 다시 열린 노드: 없음 |
| 기준선 | 구현 커밋이 바꾼 plan 규범 행: 없음(`[구현자 기입]`만) · 보호 시험·`gate.json` 설계 커밋 밖 변경: 없음 · `Hook-Override` 0 |
| 게이트 | [`evidence/gate/verify2.md`](evidence/gate/verify2.md) — **PASS** · 156 s / 600 s · 보호 시험 19/19 · pair 6/6 · 변이 26(red 25 · green 0 · SKIP 1) · 찾은 것 없음.<br>SKIP은 `TM-session.ts:770-if1@verify1`이다. `gate.json`의 줄이 밀려 새 줄(774)도 심지 않았기에 같은 oracle로 따로 심었다 — red |
| CI | head의 GitHub Actions(PR #719): `ci.yml`(run 53079738357) · `handoff.yml`(53079738437) · `OpenCode 2.x on Windows`(53079738401) 모두 success.<br>로그 관측(Windows): vitest 1,459파일 passed · 11 skipped(15,675 시험 passed) · `node --test` 1,580건 fail 0.<br>실제 CLI 시험 6파일 98 passed · 2.x 어댑터 24파일 521 passed · 커밋 검사 241개 위반 0 |
| review 필요 | 불필요 — 회귀 0 · 새어 나간 결함 보고 없음 · 2회째 |

### 체크리스트

| # | 확인 | 결과 · 근거(파일:줄 · 시험 이름 · 명령) |
|---|---|---|
| 1 | 각 pair의 시험이 그 레벨의 설계 문장을 검사한다 | ❌ D1의 UT('남은 일을 묻는 사이에 정책을 되돌리고 넘긴 질문은 멈추지 않는다')는 수정 전 코드에서도 통과한다 → D3. D2의 UT 둘은 수정을 지우면 실패한다 |
| 2 | 시험이 production 경로에 들어간다 | ✅ r2가 더한 셋은 실제 `OpenCodeSession`에 가짜 서버만 끼운다. 다른 pair는 verify 1과 같다 |
| 3 | AC마다 핵심 자리가 있고 인용이 맞다 · 동치 근거 | ✅ 인용은 그대로이고 `equivalents` 0. 밀린 C1 ~ C7의 줄을 이번 커밋에서 고쳤다.<br>보고의 C5 ~ C7은 한 줄씩 어긋나 있어 코드의 줄(774 · 792-801 · 810-812)로 적었다 |
| 4 | ACTIVE Decision · Product/UX end-to-end | ❌ 0371 AC17 "채널은 다음 질문을 받는다"가 D4에서 어긋난다. D1 · D2의 경로는 성립한다 |
| 5 | diff 실패 모드 | ❌ 무응답에서 D4. 늦은 답 · 겹친 질문 · 뒤바뀐 답은 N3 · N4 · N5 |
| 6 | 역방향 탐색(`scan-surface.sh c08137c..4835090a`) | ✅ 값 export 중 참조 0 없음 · 형제 비대칭 0. 테스트에만 나오는 넷은 verify 1과 같은 이유다(2.x는 앱에 잇지 않음) |
| 7 | 사람 실기 경계 | ✅ 없음 — 앱에 연결하지 않아 볼 화면이 없다 |
| 8 | 운영 산출물 | ✅ INDEX IMPL_DONE · 다음 주체 하나 · `[구현자 기입]` 다섯 필드 · trailer 파싱 · `check-handoff.mjs --range c3a5f1e..4835090a` 위반 0. 바뀐 `AGENTS.md` 없음 |

### 발견

| ID | 발견 | 출처 | 처리 | 근거 |
|---|---|---|---|---|
| D3 | D1의 UT가 D1을 재현하지 않는다. `recheck`의 수정을 지워도 `session.test.ts` 148건이 모두 통과한다 | verify 1의 D1 처리("UT 추가") · VP-04 | 고침(구현자) | 그 UT를 r1의 `session.ts`로 돌려도 통과한다.<br>변이 셋이 모두 green — `if (this.restored !== restored) return` 지움 · `this.restored += 1` 지움 · 물은 뒤에 `restored`를 읽음.<br>답변이 20 ms 안에 끝나, 늦춘 `session.active`가 답할 때는 도는 답변이 없다 |
| D4 | 쉬는 대화의 정책이 풀려 남은 일을 물을 때 서버가 답하지 않으면, 그 뒤의 질문이 오류도 없이 끝나지 않는다. 멈춰도 다음 질문이 또 묶인다. 0371에서는 답했다 | 0371 AC17 · plan §5 상태표 · VP-04 | 고침(구현자) | 0371 AC17 "언제 멈춰도 … 채널은 다음 질문을 받는다", §5 "서버가 물음에 대답하지 않음 → 남은 일이 있다고 보고".<br>`session.ts:756`의 `pending()`에는 시간 상한이 없고 `hand`는 `this.checking`을 기다린다. 같은 자리의 `policy.check` · `settle`은 5초가 상한이다.<br>실제 `OpenCodeAdapter` + 가짜 서버에서 재현했다. r1부터 있었고 verify 1이 놓쳤다 |
| N3 | 쉴 때 빼는 요청(`tidy`)에 답이 없으면 다음 질문이 `await this.clearing`에서 묶인다 | 리뷰 | 불필요 — 범위 밖 | 0371의 `session.ts`(`5a8481d8`)에서도 같게 묶인다. 후보 표에 올린다. D4와 같은 기다림이라 함께 고쳐도 된다 |
| N4 | 지시문 없는 질문의 빼기가 늦을 때 겹쳐 넘긴 다음 질문의 지시문이 빠진다 | 리뷰 | 불필요 | 세션을 직접 부를 때만 나온다. 앱의 경로는 `createAcpPromptQueue`의 `drain`이 한 묶음씩 넘겨 겹치지 않는다 |
| N5 | 정책이 풀리기 전에 읽은 `restore`의 답이 묻는 사이에 늦게 오면, 풀린 채 답한다 | 리뷰 | 불필요 | 먼저 보낸 읽기의 답이 나중 것보다 늦어야 한다. 0371도 이때 멈추지 않는다(같은 시험에서 중단 요청 0) |
| N6 | D2 수정의 변이 셋이 살아남는다 — `caller`만 쓰는 신호 · `throwIfAborted` 지움 · `deps.signal` 조건 지움 | 리뷰 | 불필요 | 핵심 자리 밖이다. 앞의 것은 호출자가 이미 합친 신호를 넘기고, 뒤의 둘은 서버나 채널이 끝나는 때다 |

**재현** — 임시 worktree의 시험이고 저장소에는 넣지 않았다.

| 코드 | D1(답변 80 ms) | D4 — 둘째 질문(12초) | D4 — 둘째를 멈춘 뒤의 셋째(12초) |
|---|---|---|---|
| 0371 `5a8481d8` | `ended end_turn` | 답변 | 답변 |
| r1 `a71c18d5` | `ended error` | 끝나지 않음 | 끝나지 않음 |
| r2 `4835090a` | `ended end_turn` | 끝나지 않음 | 끝나지 않음 |

1. D3: 지금의 UT에 `server.reply = async (run) => { await pause(80); run.text('a') }`를 더하면 r1에서 `ended error`, r2에서 `ended end_turn`이다.
2. D4: `instructions.contract.test.ts`의 머리말로 대화를 열고 `첫째`를 끝낸 뒤 `server.before`가 `job.list`에만 끝나지 않는 약속을 돌려주게 한다. `server.release('/work/opencode.json')` → 50 ms 뒤 `server.documents = server.deny()` → `c.send('둘째')`. 멈춤은 `c.live.acp.cancel`이다.

- D4의 조건: 대화가 쉴 때 정책이 풀리고, 그때 `job.list`나 `session.active`에 답이 없어야 한다. 실제 CLI에서는 재현하지 않았다. 답이 늦기만 하면 그만큼 질문이 늦어진다.

**구현자가 고칠 수 있는 근거**: `recheck`의 `pending()`을 `settleStep`으로 감싸 `SETTLE_MS`에 끊고 못 물은 것으로 봤다. 둘째 질문은 12초 안에 "OpenCode가 답변을 멈추지 않았습니다."로 돌아오고, `session.test.ts` 148건과 ST-01 11건이 통과했다. 계약은 바뀌지 않는다.

- 다음 턴에 할 일
  - D3: UT를 고치고, `if (this.restored !== restored) return`을 지우면 실패하는 것을 확인해 보고에 적는다.
  - D4: 묻는 시간에 상한을 두고 UT를 더한다 — 답이 없어도 질문이 끝나고, 멈추면 바로 풀린다. 위의 시험 수정은 상한만 두어서 멈춘 질문도 상한까지 기다린다. `hand`가 `checking`을 기다리는 동안에도 멈춤의 신호를 보게 하면 이것과 N3이 함께 풀린다.
  - 등록 변이 M1 ~ M12의 글은 그대로 둔다. 특히 `pending`의 세 줄은 M1이 찾는 글이므로, 신호를 인자로 받게 바꾸면 게이트가 SKIP을 찾은 것으로 센다. 부르는 쪽에서 시간을 재면 글이 남는다.

### 사람 vs 에이전트

- 사람 실기로 남긴 것과 그 이유: 없음.
- 못 본 것: 사용자 PC의 게이트 시간(이번에도 Linux만 쟀다) · 실제 CLI에서 D1의 지연 재현과 D4(가짜 서버로만 봤다) · plan §8 표 C의 측정은 r2에서 다시 하지 않았다(AT-01은 게이트와 Windows CI가 통과).

### 갱신한 곳

- plan `[검증자 기입] 파생 이슈`: D1 · D2 닫힘 · D3 · D4 추가
- `gate.json`: C1 ~ C7의 줄만
- INDEX: `verify/FAIL` · 다음 주체 Gemini · 라운드 3 · 대상 커밋 좌표(`git cat-file -t`로 확인한 브랜치 해시. `origin/main`의 조상은 아니다)
- 후보 표: N3
