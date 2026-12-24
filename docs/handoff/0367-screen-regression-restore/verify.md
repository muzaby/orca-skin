# Verify — 0367-screen-regression-restore

> 절차 정본은 [`handoff-verify/SKILL.md`](../../../.agents/skills/handoff-verify/SKILL.md), 판정 표·확장 창은 [`docs/handoff/AGENTS.md`](../AGENTS.md). 판정 값은 게이트 결과 파일이 정본이다.

## 판정 — verify 1회째: **RETURN_TO_PLAN**

게이트 PASS · head CI green 이지만 막는 발견 하나(고침 구현자 0 · 설계자 1)다. 새 대화를 세션 id 가 오기 전에 멈추고 바로 다시 보내면, 둘째 메시지가 창에 보이지 않는 다른 대화로 가거나 스피너가 끝없이 돈다(D1). 다음 주체는 설계자(Claude)다.

| 항목 | 값 |
|---|---|
| 검증 세션 | 새 세션 · 에이전트 `claude` · 구현 턴(`gemini`)과 다른 에이전트<br>구현은 설계자(`claude`)의 `prototype.patch` 그대로다 — 코드를 쓴 쪽과 검증한 쪽이 같은 에이전트라는 점은 남는다 |
| 대상 | 구현 커밋 `69a96e1b`(r1) · 설계 `b254ab92` · 검증한 head `69a96e1b` |
| 확장 창 | verify 1회째 — 창 안 · 사용자 요구 변경 ΔV로 다시 열린 노드: 없음 |
| 기준선 | 구현 커밋이 바꾼 plan 규범 행: 없음(`[구현자 기입]` 다섯 행만) · `tests/`·`gate.json` 변경 0 · Hook-Override 0 |
| 게이트 | [`evidence/gate/verify1.md`](evidence/gate/verify1.md) — **PASS** · 264 s / 600 s · 보호 시험 14/14 동일 · pair 15/15 · 변이 101(red 101 · green 0 · SKIP 0) · 찾은 것 0 |
| CI | `ci.yml` run `51569837658` **통과**(PR #719) — lint 0 error(20 warning) · vitest 파일 1431 통과 / 5 skip · 케이스 15076 통과(1 expected fail · 9 skip) · `node --test` 1577 통과 / fail 0 · 호스트 기동·preload 스모크 OK<br>`handoff.yml` run `51569837378` 통과 |
| review 필요 | 불필요 — 게이트 회귀 없음 · 새어 나간 결함 보고 없음 |

### 체크리스트

| # | 확인 | 결과 · 근거 |
|---|---|---|
| 1 | pair ↔ 설계 | ⚠️ ST-01 · IT-01 의 "멈춘 뒤 다시 보냄" 은 모두 저장된 대화다. 새 대화에서 세션 id 전에 멈추고 다시 보내는 칸이 없다 — D1. 읽은 나머지 시험에서는 어긋남을 찾지 못했다 |
| 2 | production 경로 | ✅ IT-01 은 실제 `chat:send` 처리기 · 점유 · 발행기 → 실제 화면 store 다. AT-01 · AT-02 는 `ChatTile` → 하네스 `Timeline` → 뷰포트를 그린다. 앵커를 세우는 규칙(`HarnessScrollController`)만 흉내다 |
| 3 | 핵심 자리 · 인용 · 동치 | ✅ 핵심 자리 23 의 인용이 AC1~AC6 · D-003 과 맞고, AC7 · AC8 은 등록 변이 M16~M20 이 덮는다. AC9 는 문서라 자리가 없다. 동치 0<br>census 네 벌 재실행: 101 · 108 · 31 · 82줄, 미분류 0 · 목록만 0 |
| 4 | Decision · Product/UX end-to-end | ❌ AC3 "어느 길로 끝나도 기다리던 다음 새 대화가 나간다" 와 ADR-031 셋째 invariant 가 D1 에서 깨진다. 그 밖의 어긋남은 찾지 못했다 |
| 5 | diff 실패 모드 | ❌ 중단과 다시 보내기가 겹칠 때(D1)<br>문제없음(읽기): IPC 거부는 `CANCEL_CHAT` 이 끈다 · 재시도 알림은 첫 출력 전에만 와서(`turn-coordinator.ts` `eventsReceived === 0`) `running` 이 걷는다<br>문제없음(실행): 새 대화 정상 길에서 점유가 `preparing` → `streaming` → `idle` 로 화면에 닿는다 |
| 6 | 역방향 탐색 | ✅ `scan-surface.sh b254ab9..69a96e1`: 형제 비대칭 0 · 후보는 파일 안에서 쓰는 값·타입·시험 도구뿐. 지운 문구와 `sendingInFlight` · `catalogResourceKey` · `failedWrites` 의 남은 참조 0 |
| 7 | 사람 실기 경계 | ✅ 막는 실기 없음 — D1 은 시험으로 재현된다. 시각 품질은 plan §19 대로 사용자가 앱에서 본다 |
| 8 | 운영 산출물 | ✅ `[구현자 기입]` 다섯 필드 · `check-handoff.mjs --range b254ab9^..69a96e1` 위반 0 · trailer 파싱 확인 · 바뀐 `AGENTS.md` 없음<br>`app/`·`docs/arch` 등 구현 산출은 `prototype.patch` 를 붙인 트리와 같고, 더해진 것은 보호 사본 7 · 게이트 결과 · plan · INDEX 뿐이다 |

### 발견

| ID | 발견 | 출처 | 처리 | 근거 |
|---|---|---|---|---|
| D1 | 새 대화를 세션 id 전에 멈추고 다시 보내면, 둘째 메시지가 창에 없는 대화로 가거나 영영 나가지 않는다. 구현 전에는 이 보내기를 거부했다 | AC3 · ADR-031 invariant · 0360 R7(재전송 거부) · 기준 대비 회귀 | **고침(설계자)** — 설계 공백, verify 1회째 | 아래 "D1 재현" |

#### D1 재현

- 시험: [`evidence/verify1-d1-probe.txt`](evidence/verify1-d1-probe.txt) — IT-01 의 하네스로 실제 에이전트 코드와 화면 store 를 돌린다. 돌리는 법은 파일 머리에 있다.
- 입력: 새 대화에서 '하나' 를 보낸다 → `prompt.queued` 뒤, 세션 id 전에 중단 → '둘' 을 보낸다.

| 첫 채널 | head `69a96e1b` | 구현 전 `b254ab92` |
|---|---|---|
| 이어서 답한다(`n1`) | ❌ '둘' 은 `n1` 화면에 보류로 남고, 실제로는 새 대화 `n2` 로 간다. `n2` 는 창에 없어 그 답이 보이지 않는다 | '둘' 을 거부한다 |
| 말없이 닫힌다 | ❌ 스피너가 켜진 채 남고 '둘' 은 나가지 않는다. 새 대화의 차례도 풀리지 않아 이 창의 다음 새 대화가 모두 줄에 선다 | '둘' 을 거부한다 |

- 원인: 중단이 진행만 끄고 새 대화의 차례(`pendingNewChatKey`)는 그대로 둔다. 재전송 거부가 이제 진행 하나만 보므로(`chatStore.ts:1360`) 둘째 보내기가 같은 초안 키로 줄에 선다. 첫 대화가 id 를 받으면 그 초안은 `n1` 이 되어 `n2` 를 받을 자리가 없다.
- 둘째 길에서는 새 보내기가 단계를 `'sent'` 로 되돌려 첫 채널의 빈 점유를 무시한다. 그 뒤 올 이벤트가 없다.
- 계약: 0360 R7 은 "새 세션 첫 턴 중 재전송 거부" 가 보내는 중을 함께 보라고 정했다. 이번 plan §16 은 R7 을 바꾼다고 적지 않았다. §10 선언 경계도 멈춤만 말하고 다시 보내기는 말하지 않는다.
- 도달: 이제 보낸 순간 중단 버튼이 선다(`ComposerInputController.tsx:333`). 세션 id 가 오기 전에 누르고 다시 보내면 된다. 실제 앱에서 그 시간이 얼마인지는 재지 못했다.
- 0342(`4c5f9ba2`)도 store 에서는 같다 — 둘째 보내기를 받아 같은 초안 키로 줄에 세운다. 그 뒤의 화면은 돌리지 않았다.
- 같은 뿌리(읽기, 재현하지 않음): 다시 보낸 뒤 한 번 더 멈추면 `cancel()` 이 줄에 선 초안으로 보고 대화 엔트리를 지운다(`chatStore.ts:1723-1734`).

### 설계자가 할 일

1. 세션 id 전에 멈춘 새 대화에서 다시 보내기를 어떻게 할지 정한다. 권고: 그 초안이 새 대화의 차례를 쥐고 있는 동안은 구현 전처럼 거부한다.
   - 시험해 본 한 줄: `chatStore.ts:1360` 의 조건에 `getState().pendingNewChatKey === getState().activeKey` 를 더한다. D1 시험 2/2, store 폴더 · IT-01 · AT-01/02 가 55 파일 601 사례 통과다.
   - 다르게 정하면(예: 둘째를 첫 대화에 잇기) 제품 동작이 바뀌므로 사용자에게 묻는다.
2. ST-01(또는 IT-01)에 두 칸을 더한다 — 첫 채널이 이어서 답함 · 말없이 닫힘. 새 사례는 지금 head 에서 red 여야 한다.
3. 재전송 거부 줄(B5)의 규칙 칸에 "멈춤 · 차례를 쥔 초안" 을 넣고 변이로 잠근다. 0360 R7 의 나머지 소비처(실패 초안 · 대기 줄 · provider 경계)도 멈춘 뒤의 값을 다시 적는다.

### 사람 vs 에이전트

- 사람 실기로 남긴 것: 없음.
- 이 세션에서 못 본 것: 실제 Electron 화면과 실제 하네스 CLI. 스피너의 픽셀 거리(plan §8 실측)는 다시 재지 않았다.

### 갱신한 곳

- plan `[검증자 기입] 파생 이슈`: D1.
- INDEX: `verify` / RETURN_TO_PLAN / Claude / 라운드 2 · 좌표 `b254ab92` · `69a96e1b`(둘 다 commit, `origin/main` 조상 아님).
- 후보 표: 새 행 없음.
