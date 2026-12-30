# Verify — 0371-opencode-v2-channel

> 절차 정본은 [`handoff-verify/SKILL.md`](../../../.agents/skills/handoff-verify/SKILL.md), 판정 표·확장 창은 [`docs/handoff/AGENTS.md`](../AGENTS.md). 판정 값은 게이트 결과 파일이 정본이다.

## 판정 — verify 1회째: **FAIL**

게이트 PASS · head CI green이지만 막는 발견 3(고침 구현자 3 · 설계자 0) — 거부 뒤 기다리던 슬래시 명령의 질문이 끝나지 않고(D1), 서버가 답하지 않으면 5초 상한 둘이 듣지 않는다(D2 · D3). 다음 주체는 구현자(Gemini)다.

| 항목 | 값 |
|---|---|
| 검증 세션 | 새 세션 · 에이전트 `claude` · 구현 턴(`gemini`)과 다른 에이전트 |
| 대상 | 구현 커밋 `f45bc718`(r1) · 설계 `08ecc0f4` · `a9cebb3d` · `39e84aa1` · `3746cf42` · 검증한 head `f45bc718` |
| 확장 창 | verify 1회째 — 창 안 · 사용자 요구 변경 ΔV로 다시 열린 노드: ΔV1(R-03 · SD-01 · AR-01 · MD-02 · MD-04) — 구현 전에 더해 창이 같다 |
| 기준선 | 구현 커밋이 바꾼 plan 규범 행: 없음(`[구현자 기입]`만) · 보호 시험·`gate.json` 설계 커밋 밖 변경: 없음 · `Hook-Override` 0.<br>직전 커밋에 `prototype.patch`를 붙인 트리와 구현 커밋을 비교했다 — 차이는 보호 사본 10 · 게이트 결과 2 · plan · INDEX뿐이다. 아래 결함은 참조 구현에도 있다 |
| 게이트 | [`evidence/gate/verify1.md`](evidence/gate/verify1.md) — **PASS** · 346 s / 600 s · 보호 시험 16/16 · pair 11/11 · 변이 151(red 151 · green 0 · SKIP 0) · 찾은 것 없음 |
| CI | head의 GitHub Actions(PR #719): `ci.yml`(run 52729209305) · `handoff.yml`(52729209353) · `opencode-2x-windows.yml`(52729209399) 모두 success.<br>로그 관측(Windows): vitest 1,457파일 passed · 10 skipped(15,569 시험 passed) · `node --test` 1,580 pass · 0 fail · eslint 0 errors · 20 warnings.<br>실제 CLI 시험 5파일 84 passed · 2.x 어댑터 시험 22파일 415 passed · 커밋 190개 위반 0 |
| review 필요 | 불필요 — 회귀 0 · 새어 나간 결함 보고 없음 · 1회째 |

### 체크리스트

| # | 확인 | 결과 · 근거(파일:줄 · 시험 이름 · 명령) |
|---|---|---|
| 1 | 각 pair의 시험이 그 레벨의 설계 문장을 검사한다 | ⚠️ 두 입력을 보지 않는다. '거부 뒤 다시 넣기' 셋(AT-02 · ST-01 · UT)은 글 질문만 넣는다 → D1. '5초 안에 멈추지 않으면'(`session.test.ts:823`)과 ST-01 `:505`는 서버가 답은 하는 경우만 본다 → D2 · D3 |
| 2 | 시험이 production 경로에 들어간다 | ✅ AT-01 ~ AT-03은 실제 CLI 2.4.6 · 2.6.7과 실제 `OpenCodeAdapter` · `OpenCodeServers`를 쓴다. ST-01은 서버만 가짜다 |
| 3 | AC마다 핵심 자리가 있고 인용이 맞다 · 동치 근거 | ✅ C1 ~ C18의 인용이 §7 원문에 있다. 핵심 자리가 없는 AC2 ~ AC10 · AC19 · AC20은 AT-01 ~ AT-03, AC23은 IT-01, AC24는 M8 ~ M11, AC25는 IT-03이 본다. `equivalents` 0 |
| 4 | ACTIVE Decision · Product/UX end-to-end | ❌ §5 '넘긴 입력의 결말'이 D1에서, D-202의 5초가 D2에서, D-203의 5초가 D3에서 어긋난다.<br>D-204(`once` · `reject`만, `approval.ts:56-70`) · D-205(`session.ts:352`) · D-207(1.0 + 0.8 + 1.0초) · D-209는 맞다 |
| 5 | diff 실패 모드 | ❌ 답 없음에서 D2 · D3, 재전송에서 D1. 그 밖은 결함을 찾지 못했다 — 늦은 끝(`:547`) · 멈추는 중의 새 질문 · 넘기다 끊김 · 연결 중 닫기(`channel.ts:181`) · 묶음의 다시 넣기 순서(앞 입력의 빼기를 50 ms 늦춰도 둘 다 답한다) · 제공자 원문 노출 |
| 6 | 역방향 탐색(`scan-surface.sh 1f15afe..f45bc71`) | ✅ 미사용 값 export 0 · 형제 비대칭 0. 테스트에만 있는 것은 타입과 같은 파일에서 쓰는 함수(`openCodeModelRef` · `releasedOpenCodePolicy`)다. 앱에 잇지 않는 것이 D-101이고 `staged`로 등록돼 있다 |
| 7 | 사람 실기 경계 | ✅ 없음 — Windows 로그아웃은 plan이 '전환'의 실기로 넘겼다. `session-end` → `quit`은 `tray-residency.test.ts`가 본다 |
| 8 | 운영 산출물 | ✅ INDEX IMPL_DONE · 다음 주체 하나 · 다섯 필드 · trailer 5키 파싱 · `check-handoff.mjs --range 1f15afe..f45bc71` 위반 0. 바뀐 `AGENTS.md` 없음.<br>`check-ui-thread` · `check-doc-inventory` · `check-product-naming` · `check-test-budgets` 통과. 지운 workflow의 소비처 없음 |

### 발견

| ID | 발견 | 출처 | 처리 | 근거 |
|---|---|---|---|---|
| D1 | 기다리던 질문이 슬래시 명령이면, 앞 답변을 거부한 뒤 서버는 답하는데 앱의 질문은 끝나지 않는다. 화면에 질문이 나오지 않고 앱의 지시문이 대화에 남는다 | AC22 · AC11 · AC16 · §5 '넘긴 입력의 결말' / VP-02 · VP-07 | 고침(구현자) | AC22 "넘긴 입력은 답하거나, 돌려주거나, 실패로 알리는 것 가운데 하나로 끝난다".<br>명령의 번호는 서버가 만든다. 다시 넣으면 새 번호가 오는데 `input.id`에 앞 번호가 남아 `claim`(`session.ts:481-485`)이 잇지 못한다.<br>실제 CLI 두 버전: 답이 끝난 뒤에도 8초 넘게 대기. 이어서 멈추면 5.0초 뒤 채널이 닫힌다 |
| D2 | 멈출 때 서버가 답하지 않으면 5초가 지나도 끝나지 않는다. 답변의 멈춤 · 하위 작업 하나의 멈춤이 같다 | D-202 · §13 · AC17 · AC26 / VP-02 · VP-07 | 고침(구현자) | D-202 "5초를 넘기면 채널을 닫는다". `repeat`(`session.ts:686-693`)는 `stop()`이 돌아온 뒤에만 시각을 본다.<br>실제 CLI: 75.0초(두 버전). 가짜 서버: `active` · `interrupt` · `inbox.cancel` · `job.list` 각각 15~20초 뒤에도 대기 |
| D3 | 질문 앞에서 정책을 되돌린 뒤 서버가 답하지 않으면 5초가 지나도 돌려주지 않는다. 정책을 확인하는 중에 멈추면 다음 질문도 그 답을 기다린다 | D-203 · §13 · AC17 / VP-06 · VP-07 | 고침(구현자) | D-203 "5초까지 기다린다". `policy.ts:77-80`이 `read()`를 상한 없이 기다리고, `hand`가 부르는 `restore()`(`session.ts:205`)에는 취소 신호가 없다.<br>가짜 서버: 되돌린 뒤 15초에도 대기. 확인 중에 멈추고 보낸 다음 질문은 12초에도 대기 |
| N1 | plan 메타의 구현 주체는 Claude인데 `gemini`가 구현했다 | plan 메타 ↔ trailer | 불필요 | plan이 "사용자가 바꿀 수 있다"고 적었고, 검증이 다른 에이전트라 독립성을 충족한다 |
| N2 | `gate.json`의 `base` `5872c835`가 이 브랜치의 조상이 아니다(리베이스 전 해시, 같은 제목의 커밋은 `fa8c0430`). 새로 받은 clone에서는 게이트가 "기준 커밋이 없다"로 멈춘다 | `gate.mjs` exit 2 | 불필요 | `git fetch origin 5872c8353c138dccdb107dcdfd806db2b843573c` 뒤에 돌았다. 다음 라운드는 verify 1의 head를 기준으로 쓴다 |
| N3 | 구현자 PC의 게이트가 573 s / 600 s다 | `r1.json` | 불필요 | 예산 안이다. 새 UT는 가짜 시계로 써서 핵심 자리의 oracle(변이마다 다시 돈다)을 늘리지 않는다 |

**재현** — 임시 clone의 시험이고 저장소에는 넣지 않았다.

1. D1(실제 CLI): AT-02 '거부하면 … 기다리던 질문은 이어서 답한다'에서 폴더에 `.opencode/command/hey.md`를 두고 `다음`을 `/hey 다음`으로 바꾼다. 모델은 `next`라고 답하고 `idle end_turn`까지 오지만 `c.send`가 풀리지 않는다. 글 질문 `다음`은 풀린다.
2. D1(가짜 서버): ST-01 '사용자의 거부로 …'의 `둘째`를 `/hey 인자`로 바꾼다 — 7초 뒤에도 대기하고, 답이 끝나고 1초 뒤에도 지시문이 1개 남는다.
3. D2(실제 CLI): 답변 중에 서버 pid에 `SIGSTOP`을 보내고 `c.live.interrupt()`까지 잰다 — 74,992 / 74,999 ms(2.4.6 / 2.6.7).
4. D2(가짜 서버): `server.before`가 위 네 요청 가운데 하나에 끝나지 않는 약속을 돌려준다. `job.list`는 하위 작업의 `session/cancel`로 본다.
5. D3(가짜 서버): 임시 폴더의 정책 파일로 `server.release()`를 부르고, 두 번째 `config.get`부터 답하지 않게 한 뒤 질문을 보낸다. 다음 질문은 첫 `config.get`만 답하지 않게 하고 멈춘 뒤 보낸다.

**구현자가 고칠 수 있는 근거**: D1은 서버가 만든 번호를 표시해 두고 다시 넣을 때 지우고, D2는 `repeat`의 `stop()`을 남은 시간과 겨루게 해 봤다. 재현 1은 두 버전 모두 풀리고, 재현 3은 5,004 ms, 재현 4는 5.0초가 된다. `v2/` 시험과 IT-01 · IT-02는 26파일 433 passed · 1 skipped다. D3은 고쳐 보지 않았지만 같은 방법이 닿는 자리다. 보호 시험 · AC · `gate.json`은 바꾸지 않아도 된다.

- 다음 턴에 할 일: D1 ~ D3을 고치고 UT를 더한다 — 거부 뒤의 명령(지시문이 빠지는 것까지) · 답하지 않는 멈추기 요청(답변 · 하위 작업 하나) · 되돌린 뒤 답하지 않는 `config.get` · 정책 확인 중에 멈춘 뒤의 다음 질문. 보호 사본에는 더하지 않는다.
- D3은 두 대기를 합쳐 5초인지도 본다. 0370은 상한을 자리마다 따로 걸어 라운드가 하나 늘었다(0370 verify 2 D3).

### 못 본 것

- D2의 실제 CLI 재현은 Linux에서만 했다(Windows에는 `SIGSTOP`이 없다). D1의 실제 CLI 재현도 Linux다 — 코드는 OS로 갈라지지 않는다.
- D3은 실제 CLI로 재현하지 않았다. 고쳐 본 코드로 전체 게이트와 실제 CLI 시험 전부는 돌리지 않았다.
- plan §10이 선언 경계로 둔 것(뺀 MCP의 실제 거절 · 문맥 압축 표시 · 2.7.0)은 보지 않았다.

### 사람 vs 에이전트

- 사람 실기로 남긴 것: 없음.

### 갱신한 곳

- plan `[검증자 기입] 파생 이슈`: D1 ~ D3(고침) · N1 ~ N3(불필요).
- INDEX: `verify/FAIL` · 다음 주체 Gemini · 라운드 2 · 대상 커밋 `f45bc718` — `git cat-file -t` = commit, `origin/main`의 조상이 아니다(PR #719 브랜치 해시, `main` 미병합).
- 후보 표: 없음.

## 판정 — verify 2회째: **FAIL**

verify 1의 D1 ~ D3은 닫혔다. 게이트 PASS · head CI green이지만 막는 발견 3(고침 구현자 3 · 설계자 0) — 쓰던 대화의 정리가 5초를 넘기면 다음 질문 때 지난 질문에 답한다(D4). 다음 주체는 구현자(Gemini)다.

| 항목 | 값 |
|---|---|
| 검증 세션 | 새 세션 · 에이전트 `claude` · 구현 턴(`gemini`)과 다른 에이전트 |
| 대상 | 구현 커밋 `2c2f0230`(r2) · 설계 `08ecc0f4` · `a9cebb3d` · `39e84aa1` · `3746cf42` · 검증한 head `2c2f0230` |
| 확장 창 | verify 2회째 — 창 안(마지막) · 사용자 요구 변경 ΔV로 다시 열린 노드: 없음 |
| 기준선 | 구현 커밋이 바꾼 plan 규범 행: 없음(지운 줄 0, `[구현자 기입]`만 더함) · 보호 시험·`gate.json` 변경: 없음 · `Hook-Override` 0 |
| 게이트 | [`evidence/gate/verify2.md`](evidence/gate/verify2.md) — **PASS** · 300 s / 600 s · 보호 시험 16/16 · pair 11/11 · 변이 158(red 150 · green 0 · SKIP 8) · 찾은 것 없음 |
| CI | head의 GitHub Actions(PR #719): `ci.yml`(run 52752957052) · `handoff.yml`(52752957133) · `opencode-2x-windows.yml`(52752957187) 모두 success.<br>로그 관측(Windows): vitest 1,457파일 passed · 10 skipped(15,591 시험 passed) · `node --test` 1,580 pass · 0 fail · eslint 0 errors · 20 warnings.<br>실제 CLI 시험 5파일 84 passed · 2.x 어댑터 시험 22파일 437 passed |
| review 필요 | 불필요 — 게이트 회귀 0 · 새어 나간 결함 보고 없음 · 2회째 |

### verify 1의 발견

| ID | 결과 | 근거 |
|---|---|---|
| D1 | 닫힘 | 실제 CLI 2.4.6 · 2.6.7: 거부 뒤의 `/hey 다음`이 96 / 57 ms에 풀리고 `message next` → `idle end_turn`, 남은 지시문 0. 새로 만든 재전송 길에 D5가 있다 |
| D2 | 닫힘 | 실제 CLI: 답변 중 `SIGSTOP` 뒤 `interrupt()`가 5,010 / 5,003 ms(전에는 75초). 넘기는 중의 멈춤은 D6이다 |
| D3 | 닫힘 | UT가 첫 확인 2초 + 재확인을 합쳐 5초로 본다(`policy.test.ts`). 확인 중에 멈추면 질문은 바로 돌아오고 다음 질문은 8 ms에 답한다(가짜 서버) |

### 체크리스트

| # | 확인 | 결과 · 근거(파일:줄 · 시험 이름 · 명령) |
|---|---|---|
| 1 | 각 pair의 시험이 그 레벨의 설계 문장을 검사한다 | ⚠️ 이어 쓰기의 정리가 실패하는 입력이 없다 → D4. UT 'D1: 명령 재전송 중 앞 번호 취소가 늦게 와도 …'(`session.test.ts:1341`)는 알림 전에 다시 넣는 것을 기대값으로 둔다 → D5 |
| 2 | 시험이 production 경로에 들어간다 | ✅ 실제 CLI · 실제 어댑터. 새 UT의 D3 둘은 실제 `openCodePolicyGuard`를 쓴다 |
| 3 | AC마다 핵심 자리 · 동치 근거 | ✅ `equivalents` 0. SKIP 8은 고친 줄이라 원문이 없다. 자리를 옮긴 `path ?? source.path` 둘은 손으로 다시 심어 red를 봤다 |
| 4 | ACTIVE Decision · Product/UX end-to-end | ❌ D-202의 "5초를 넘기면 채널을 닫는다"가 이어 쓰기에서(D4), "결말은 서버의 알림으로만 정한다"가 다시 넣기에서(D5) 어긋난다. 세션 처리기로도 D4 · D6을 봤다 |
| 5 | diff 실패 모드 | ❌ 지연 → D4 · D5, 부분 실패 → D6. 서버 전체가 멈춘 경우는 0370 D-102의 상한 안이다(N4) |
| 6 | 역방향 탐색(`scan-surface.sh ca4a7905..2c2f0230`) | ✅ 미사용 값 export 0 · 형제 비대칭 0. 테스트에만 있는 `releasedOpenCodePolicy`는 같은 파일이 쓴다 |
| 7 | 사람 실기 경계 | ✅ 없음 |
| 8 | 운영 산출물 | ✅ INDEX IMPL_DONE · 다음 주체 하나 · 다섯 필드 · `check-handoff.mjs --range ca4a7905..2c2f0230` 위반 0. 바뀐 `AGENTS.md` 없음.<br>`check-ui-thread` · `check-doc-inventory` · `check-product-naming` · `check-test-budgets` 통과 |

### 발견

| ID | 발견 | 출처 | 처리 | 근거 |
|---|---|---|---|---|
| D4 | 비정상 종료한 대화를 열 때 정리가 5초를 넘기면 첫 질문만 돌려주고 채널을 닫지 않는다. 다음 질문은 정리 없이 넘어가 **지난 질문에 먼저 답한다** | D-202 · AC19 · §5 '앱이 비정상 종료한 대화' / VP-01 · VP-07 | 고침(구현자) | AC19 "그 질문에만 답하고". `resume`(`session.ts:187`)은 실패해도 `fail`을 부르지 않고, `channel.ts:211`가 이미 연 세션을 돌려준다.<br>실제 CLI 두 버전: 모델이 받은 것이 `남은 질문` · `새 질문 둘`이다. r1은 끝없이 기다렸고, 상한이 생기면서 드러났다 |
| D5 | 거부 뒤 다시 넣기가 취소 알림이 아니라 요청의 응답으로 정해진다. 그 사이 서버가 스스로 답변을 시작하면 **슬래시 명령이 두 번 실행되고**, 멈추면 답한 질문이 입력란으로 돌아온다 | D-202 · AC22 · §8 C-20 / VP-02 · VP-07 | 고침(구현자) | D-202 "넘긴 입력의 결말은 서버의 알림으로만 정한다". 자리는 `resend` · `requeue`(`session.ts:656-660 · 859-865`).<br>실제 CLI 두 버전: `다음 다음`이 모델에 두 번 간다. 이벤트가 응답보다 늦어야 해서 드물다(재현에서 400 ms 늦췄고 40 ms 쪽은 보지 못했다).<br>두 번 실행은 r1에도 있었고, 답한 질문을 돌려주는 것은 r2가 만들었다(r1은 '답변') |
| D6 | 넘기는 요청(`session.prompt`)에 서버가 답하지 않을 때 멈추면, 5초 뒤 채널은 닫히는데 그 질문은 끝나지 않는다. 앱에서는 답도 실패도 없이 보낸 상태로 남는다 | AC22 · D-202 / VP-02 · VP-03 | 고침(구현자) | AC22 "하나로 끝난다". `hand`가 `await handed.sent`(`session.ts:229`)에서 채널이 닫힌 것을 보지 않는다.<br>가짜 서버: 채널이 끝난 뒤 6초에도 대기. 세션 처리기: 빈 답으로 끝나고 `hasSubmitted`가 다음 답 뒤에도 참이다. r1도 같다 |
| N4 | 서버 전체가 멈춘 채 질문을 멈추면, 다음 질문은 5초보다 오래 기다린다(`session.get`). 지시문 빼기 하나만 답하지 않아도 다음 질문이 기다린다(`session.ts:735`) | §13 | 불필요 | 멈춘 질문은 바로 돌아온다. 실제 CLI 2.6.7에서 다음 질문은 74.7초에 `restart`로 끝났다 — 0370 D-102의 침묵 45초 + 되살리기 30초다. 지시문 빼기만 멈추는 것은 가짜 서버로만 만들었다 |
| N5 | 새 줄의 손 변이 11 가운데 5가 살아남는다 — `requeue`의 `!handed.has · closed`, `unmarkMoving`의 `waiting`, `prepare`의 `ending`, `settleStep`의 `onAbort`, 되돌리기 앞의 `caller` 확인 | `gate.json` 핵심 자리 밖 | 불필요 | 등록 자리가 아니다. 앞의 둘은 D5를 고치면 바뀌는 줄이라 그 UT가 함께 잠근다 |
| N6 | 구현자 PC의 게이트가 569 s / 600 s다 | `r2.json` | 불필요 | 예산 안이다. 새 UT는 지금처럼 핵심 자리 oracle이 고르지 않는 묶음('verify 1 회귀')에 둔다 |

**재현** — 임시 clone의 시험이고 저장소에는 넣지 않았다.

1. D4(실제 CLI): AT-03 '비정상 종료한 대화에 …'에서 새로 연 대화의 첫 `/session/active` 요청만 `redirect`로 5.5초 늦춘다. 첫 질문은 5.8초에 `retry`, 다음 질문을 보내면 `message fresh`가 질문보다 먼저 나온다.
2. D4(가짜 서버): 대기 목록에 `남은 입력`을 두고 `session.active` · `job.list` · `session.inbox.list` 가운데 하나를 처음 한 번 답하지 않게 한다. 두 번째 질문에서 모델이 `남은 입력` · `B`를 받는다.
3. D5(실제 CLI): D1의 재현에 두 가지를 더한다. `/event`의 본문을 400 ms 늦추고, 대기 목록에서 빼는 요청을 붙잡은 채 `session.synthetic`(`steer`)을 넣어 명령이 모델에 간 뒤에 보낸다.
4. D5(가짜 서버): `emit`을 20 ms 늦추고 첫 `session.inbox.cancel` 앞에서 `server.synthetic`을 부른 뒤 대기 목록이 빌 때까지 기다린다. 명령이 두 번 간다. 글 질문으로 바꾸고 그 자리에서 `interrupt()`를 부르면 답한 질문이 `retry`로 돌아온다.
5. D6(가짜 서버): 두 번째 질문의 `session.prompt`를 답하지 않게 하고 멈춘다. IT-01의 `question` · `ask`로도 같다.

**구현자가 고칠 수 있는 근거**: 세 곳을 고쳐 봤다 — `resume`이 실패하면 `fail`을 부른다, 다시 넣기를 취소 알림(`unmarkMoving`)에서 한다, `hand`가 넘긴 요청과 `ending`을 겨루게 한다. 재현 1은 `restart`, 재현 3은 한 번 실행(2.4.6만 확인), 재현 4는 '답변', 재현 5는 `OpenCode가 답변을 멈추지 않았습니다.`로 끝난다. `v2/` 시험과 IT-01은 `session.test.ts:1341` 하나만 실패한다(재현 시험 포함 459 passed · 1 skipped). 보호 시험 · AC · `gate.json`은 바꾸지 않아도 된다.

- 다음 턴에 할 일: D4 ~ D6을 고치고 UT를 더한다 — 정리가 5초를 넘긴 이어 쓰기와 그다음 질문 · 빼기 전에 서버가 답한 명령과 글 질문(멈춤 있음 / 없음) · 넘기는 요청이 답하지 않을 때의 멈춤. `session.test.ts:1341`의 기대는 '취소 알림이 온 뒤에 다시 넣는다'로 고친다.

### 못 본 것

- D4 · D5의 실제 CLI 재현은 Linux에서만 했고, 늦추는 것은 시험의 중계가 했다. 자연히 일어나는 빈도는 재지 않았다.
- D6은 실제 CLI로 재현하지 않았다. 고쳐 본 코드로 전체 게이트와 AT 전부는 돌리지 않았다.
- plan §10의 선언 경계(뺀 MCP의 실제 거절 · 문맥 압축 표시 · 2.7.0)는 보지 않았다.

### 사람 vs 에이전트

- 사람 실기로 남긴 것: 없음.

### 갱신한 곳

- plan `[검증자 기입] 파생 이슈`: D1 ~ D3 닫힘 · D4 ~ D6(고침) · N4 ~ N6(불필요).
- INDEX: `verify/FAIL` · 다음 주체 Gemini · 라운드 3 · 대상 커밋 `2c2f0230` — `git cat-file -t` = commit, `origin/main`의 조상이 아니다(PR #719 브랜치 해시, `main` 미병합).
- 후보 표: 없음.
