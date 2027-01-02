# Verify — 0372-opencode-v2-catalog

> 절차 정본은 [`handoff-verify/SKILL.md`](../../../.agents/skills/handoff-verify/SKILL.md), 판정 표·확장 창은 [`docs/handoff/AGENTS.md`](../AGENTS.md). 판정 값은 게이트 결과 파일이 정본이다.

## 판정 — verify 1회째: **RETURN_TO_PLAN**

게이트 PASS · head CI green이지만 막는 발견 3(고침 구현자 0 · 설계자 3)이다. 구현은 plan과 참조 구현 그대로이고, 고칠 것은 설계에 있다. 다음 주체는 설계자(Claude)다.

| 항목 | 값 |
|---|---|
| 검증 세션 | 새 세션 · 에이전트 `claude` · 구현 턴(`gemini`)과 다른 에이전트 |
| 대상 | 구현 커밋 `85fb92d7`(보호 사본) · `47b334e4`(r1) · 설계 `a7137efd` · 검증한 head `47b334e4` |
| 확장 창 | verify 1회째 — 창 안 · 사용자 요구 변경 ΔV로 다시 열린 노드: 없음 |
| 기준선 | 구현 커밋이 바꾼 plan 규범 행: 없음(`[구현자 기입]`만) · 보호 시험·`gate.json` 설계 커밋 밖 변경: 없음 · `Hook-Override` 0.<br>`85fb92d7`에 `prototype.patch`를 붙인 `app/`과 `47b334e4`의 `app/`은 차이가 0이다 |
| 게이트 | [`evidence/gate/verify1.md`](evidence/gate/verify1.md) — **PASS** · 246 s / 600 s · 보호 시험 24/24 · pair 10/10 · 변이 149(red 149 · green 0 · SKIP 0) · 찾은 것 없음 |
| CI | head의 GitHub Actions(PR #719): `ci.yml`(run 53252729440) · `handoff.yml`(53252729496) · `OpenCode 2.x on Windows`(53252729499) 모두 success.<br>로그 관측(Windows): vitest 1,470파일 passed · 16 skipped(15,904 시험 passed). 2.x workflow는 11파일 150 passed · 33파일 735 passed |
| review 필요 | 불필요 — 회귀 0 · 새어 나간 결함 보고 없음 · 1회째 |

### 체크리스트

| # | 확인 | 결과 · 근거(파일:줄 · 시험 이름 · 명령) |
|---|---|---|
| 1 | 각 pair의 시험이 그 레벨의 설계 문장을 검사한다 | ⚠️ 적힌 문장은 검사한다. ST-01의 '기다리기를 그만둔다'는 멈춘 질문이 돌아오는 것까지만 보고 **그다음 질문**을 보지 않는다 → D1.<br>`server.engine.test.ts`의 '확인하지 못하면 …'은 실패 뒤의 다음 대화를 보지 않는다 → D2 |
| 2 | 시험이 production 경로에 들어간다 | ✅ AT-01 · AT-02는 `implementation.createAdapter`로 만든 어댑터와 실제 CLI(2.4.6 · 2.6.7)다. IT-01은 실제 `AgentBootstrap`에 가짜 서버만 끼운다 |
| 3 | AC마다 핵심 자리가 있고 인용이 맞다 · 동치 근거 | ⚠️ C1 ~ C22의 인용은 §7에 있다. AC11 · AC19 · AC20은 등록 변이(M3 · M14 ~ M20)가, AC7은 서버의 규칙이, AC21은 배치 검사가 맡는다.<br>AC12에는 둘 다 없다 → D3. `equivalents` 0 · §10 census 다섯을 다시 돌려 모두 미분류 0 |
| 4 | ACTIVE Decision · Product/UX end-to-end | ❌ 0378 D-919 "다음 질문은 … 앞의 답 없는 요청은 기다리지 않는다"와 어긋난다 → D1. 켬/끔 · 설정 파일 · 지시문 · 서버 이벤트의 경로는 시작부터 화면까지 이어진다 |
| 5 | diff 실패 모드 | ❌ 요청의 지연에서 D1, 한 번의 실패가 남는 것에서 D2.<br>결함이 아닌 것으로 확인: 연결 뒤 끊긴 MCP(N1) · 내장 MCP의 통로 실패(N2) · 멈춘 뒤 늦게 온 상태(넘기기 전 `handing()`이 막는다) |
| 6 | 역방향 탐색(`scan-surface.sh fbacfca0..47b334e4`) | ✅ 값 export 중 참조 0은 없고 형제 비대칭 0. `openCodeMcpDefinitions`는 같은 파일과 IT-02가 쓴다. 2.x 모듈이 앱에서 쓰이지 않는 것은 D-101이다 |
| 7 | 사람 실기 경계 | ✅ 없음 — 앱에 연결하지 않아 볼 화면이 없다. Windows는 러너가 본다 |
| 8 | 운영 산출물 | ✅ INDEX IMPL_DONE · 다음 주체 하나 · `[구현자 기입]` 다섯 필드 · trailer 파싱 · `handoff.yml` 통과. 바뀐 `AGENTS.md` 없음.<br>구현 보고의 "생산 26파일"은 실제 23이다(`git diff --name-only`, plan §18과 같다) |

### 발견

| ID | 발견 | 출처 | 처리 | 근거 |
|---|---|---|---|---|
| D1 | 답이 없는 요청 하나가 다음 질문을 묶는다. 일부는 멈춰도 돌아오지 않는다 | 0378 D-919 · AC3 · AC13 / VP-02 · VP-06 | 고침(설계자) | plan 메타가 "구현 전에 정정할 것"으로 적고 정정하지 않은 채 READY였다(plan 내부 모순).<br>`mcp.ts:164 · 239-240`(폴더마다 한 줄) · `mcp.ts:167`(멈춤을 듣지 않음) · `server.ts:194-195`(확인 하나를 함께 기다림).<br>같은 원인의 새 자리: `mcp.ts:198 · 227` — 화면의 목록 읽기가 제 10초 제한으로도 끝나지 않는다 |
| D2 | 모델 확인이 한 번 실패하면 그 서버를 쓰는 모든 폴더가 같은 오류로 계속 실패한다 | 리뷰(설계 공백) / MD-01 · VP-06 | 고침(설계자) | `server.ts:195`의 `entry.mistaken ??= …`가 실패한 약속을 버리지 않는다. 서버는 그 엔진의 마지막 서버라 닫히지도 않는다.<br>실제 CLI 2.4.6 · 2.6.7에서 재현 — 지워진 폴더를 한 번 열면 정상 폴더도 `Location not found: …/gone`으로 실패한다.<br>빈 값을 채운 모델이 있는 엔진만 해당한다 |
| D3 | AC12에 핵심 자리도 등록 변이도 없다 | AC12 / VP-01 | 고침(설계자) | 자리는 `adapter.ts:121-122`(제공자로 거르기 · 없으면 실패).<br>시험은 이미 잠근다 — 두 줄을 각각 무력화하면 AT-02 '엔진 없이 …'가 두 버전 모두 red다. `gate.json`에 등록만 하면 된다 |
| N1 | 2초를 넘겨 연결된 MCP가 나중에 끊기면 앱은 다시 연결하지 않는다(`slow`가 성공에도 붙는다) | 리뷰 · D-304 | 불필요 | 서버가 그 도구를 부를 때 스스로 다시 연결한다. 실제 CLI 두 버전에서 끊은 뒤 질문 3번이 모두 도구의 답을 받았다. 질문 전까지 목록에는 실패로 보인다 |
| N2 | 내장 MCP의 통로를 얻지 못하면 사용자의 MCP도 등록하지 않는다 | 리뷰 | 불필요 | 통로는 앱 안의 두 호스트 사이 요청이라 정상 입력으로 실패를 만들지 못했다. 1.x는 그때 질문째 실패한다(`v1/adapter.ts:139`) |
| N3 | plan 메타의 구현 주체는 Claude인데 `gemini`가 구현했다 | plan 메타 ↔ trailer | 불필요 | plan이 "사용자가 바꿀 수 있다"고 적었다 |

**재현** — 임시 worktree의 시험이고 저장소에는 넣지 않았다. "묶임"은 1.5초 안에 끝나지 않은 것이다.

1. D1 폴더(`FakeMcpServer`): `before`로 첫 `config` · `list` · `add docs` 가운데 하나를 끝나지 않게 한다 → `submit` → 멈춤(바로 돌아온다) → 다시 `submit`. 셋 모두 둘째 질문이 묶임.
2. D1 멈춤: 둘째 `list`(`mcp.ts:167`)를 끝나지 않게 하고 멈춘다 → 첫 질문도 묶임. 연결된 뒤 `list`를 막고 `read(AbortSignal.timeout(100))` → 묶임.
3. D1 서버(`server.engine.test.ts`의 틀): 첫 `model.list`만 끝나지 않게 하고 같은 설정으로 `acquire` 두 번 → 둘째가 묶임.
4. D2 가짜: 첫 `model.list`만 던지고 `acquire` 두 번 → 둘째도 같은 오류.
5. D2 실제 CLI: `catalogWorlds`에서 `models: { m1: {} }`인 엔진으로 `compose(없는 폴더)` → `compose(정상 폴더)` 두 번. 셋 모두 같은 오류.

D1은 가짜 서버에서만 재현했다. 실제 서버가 이 요청들에 답하지 않는 상황은 보지 못했다.

**설계 턴에 넘기는 것**

- D1과 D2는 `server.ts:194-195`를 함께 고친다. 실패한 확인을 남기지 않는 것과, 한 질문의 답 없는 확인을 다른 질문이 기다리지 않는 것을 둘 다 정해야 한다.
- `reconcileConnections`도 모든 폴더의 줄을 기다린다(`server.ts` `reconcile` → `folders.reconcile`). 한 폴더가 묶이면 앱의 켬/끔 맞추기(`mcp-reconcile.ts:47`)가 전부 선다. D1을 고칠 때 함께 본다.
- 보호 시험에 더할 입력: 답 없는 요청 넷(`config` · `list` 두 자리 · `add`) × 멈춤 / 다음 질문, 확인의 실패 / 무응답 × 다른 폴더.

### 사람 vs 에이전트

- 사람 실기로 남긴 것과 그 이유: 없음.

### 갱신한 곳

- plan `[검증자 기입] 파생 이슈`: D1 ~ D3.
- INDEX: `verify/RETURN_TO_PLAN` · 다음 주체 Claude · 라운드 2 · 대상 커밋. 해시는 `git cat-file -t`로 확인했고 `main`에는 아직 없다(PR #719).
- 후보 표: 없음.
