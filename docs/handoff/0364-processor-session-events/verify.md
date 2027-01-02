# Verify — 0364-processor-session-events

> 절차 정본은 [`handoff-verify/SKILL.md`](../../../.agents/skills/handoff-verify/SKILL.md), 판정 표·확장 창은 [`docs/handoff/AGENTS.md`](../AGENTS.md). 판정 값은 게이트 결과 파일이 정본이다.

## 판정 — verify 1회째: **RETURN_TO_PLAN**

게이트 PASS · head CI green 이지만 막는 발견 셋(고침 구현자 1 · 설계자 2)이다. Work 실패가 엉뚱한 메시지에 저장되는 회귀(D1)를 보호 시험이 보지 못했고(D2), D-051 의 OpenCode 문장이 코드와 다르다(D3). 다음 주체는 설계자(Claude)다.

| 항목 | 값 |
|---|---|
| 검증 세션 | 새 세션 · 에이전트 `claude` · 구현 턴(`gemini`)과 다른 에이전트 |
| 대상 | 구현 커밋 `ef923777`(r1) · 설계 `4393e566` · 검증한 head `ef923777` |
| 확장 창 | verify 1회째 — 창 안 · 사용자 요구 변경 ΔV로 다시 열린 노드: 없음 |
| 기준선 | 구현 커밋이 바꾼 plan 규범 행: 없음(`[구현자 기입]` 다섯 행만) · `tests/`·`gate.json` 변경 0 · Hook-Override 0 |
| 게이트 | [`evidence/gate/verify1.md`](evidence/gate/verify1.md) — **PASS** · 327 s / 600 s · 보호 시험 32/32 동일 · pair 16/16 · 변이 186(red 186 · green 0 · SKIP 0) · 찾은 것 0 |
| CI | `ci.yml` run `51071709996` **통과**(PR #719 병합 커밋 = `ef923777` + main) — lint 0 error(20 warning) · vitest 파일 1414 통과 / 5 skip · 케이스 14856 통과(1 expected fail · 9 skip) · `node --test` 1576/1576 · 호스트 기동·preload 스모크 OK<br>`handoff.yml` run `51071709982` 통과 |
| review 필요 | 불필요 — 게이트 회귀 없음 · 새어 나간 결함 보고 없음 |

### 체크리스트

| # | 확인 | 결과 · 근거 |
|---|---|---|
| 1 | pair ↔ 설계 | ⚠️ IT-01 의 K5 사례(`:323-367`)가 `running` 을 구간 id 가 있는 것만 넣는다 — D2. IT-03 은 답 없이 온 idle 을 넣지 않는다 — D3. 나머지 AT · ST · IT · UT 는 해당 문장을 검사한다 |
| 2 | production 경로 | ✅ AT-01 은 SDK 만 흉내 내고 실물 어댑터 → 처리기 → 조정자 → 송신기 → 수신기 → 창 store. ST-01 · ST-02 · IT-01 은 옆 구성요소만 흉내 낸다. 그래서 어댑터가 실제로 내는 "구간 id 없는 running" 이 IT-01 에 빠졌다 |
| 3 | 핵심 자리 · 인용 · 동치 | ✅ AC3~AC8 이 C1~C22 를 갖는다. AC1 · AC2 · AC10~AC12 는 §10 대로 시험 전체, AC9 는 M2 · 등록 동치 0<br>§10 census 네 벌 재실행: 113 · 51 · 59 · 6줄, 미분류 0 · 목록만 0 |
| 4 | Decision · Product/UX end-to-end | ❌ D-053 K5 가 Work 실패에서 깨진다(D1) · D-051 의 OpenCode 문장이 코드와 다르다(D3). 나머지 ACTIVE 결정은 코드와 맞다 |
| 5 | diff 실패 모드 | ❌ 응답 도중 백그라운드 목록이 바뀐 뒤의 실패(D1)<br>문제없음(읽기): 흐름 끊김 · 세션 전 실패 · 중단한 턴 · 버리는 응답 · 저장 실패 뒤 종료 · 로그 본문 제거 |
| 6 | 역방향 탐색 | ✅ `scan-surface.sh HEAD~1..HEAD`: 미사용 export 후보 4 중 둘은 시험 표본, 둘(`CHAT_WAIT_PHASE_KINDS` · `WORKTREE_PREPARE_STEPS`)은 전부터 있던 이름 · 형제 비대칭 0 |
| 7 | 사람 실기 경계 | ✅ 없음 — D1 · D3 모두 흉내 하네스로 재현된다 |
| 8 | 운영 산출물 | ✅ `[구현자 기입]` 다섯 필드 · trailer 파싱 · `handoff.yml` 통과 · `app/src/agent/AGENTS.md` 는 현재 이름으로 바꾼 한 줄뿐 |

### 발견

| ID | 발견 | 출처 | 처리 | 근거 |
|---|---|---|---|---|
| D1 | Work 응답 도중, 첫 저장 내용 앞에서 백그라운드 목록이 바뀌고 그 응답이 실패하면 오류가 본문 메시지가 아닌 새 메시지에 저장되고 영수증에 구간 id 가 없다 | AC6 · D-053 K5 · 회귀 | **고침(구현자)** | 아래 "D1 재현" |
| D2 | IT-01 이 구간 id 없는 `running` 재알림을 넣지 않아 D1 이 보호 32 · 변이 186 을 모두 지나갔다. `prototype.patch` 도 같은 줄을 갖는다 | AC6 · VP-08 · C19 | **고침(설계자)** — 설계 공백, verify 1회째 | 시험의 `running()` 은 구간 id 가 필수다(`tests/persistence-sender.message-key.test.ts:79`). 재알림은 idle 만 있다(`:82`) |
| D3 | OpenCode 가 답 없이 busy → idle 이면 코드는 턴을 정상 끝(`end_turn`)으로 닫는다. D-051 은 이 idle 을 끝이 아니라고 하고, §8-B 에도 없다 | AC8 · D-051 · C8 | **고침(설계자)** — 결정과 코드 중 어느 쪽이 맞는지 정해야 한다 | 아래 "D3 재현" |
| D4 | D-011 "Claude 구현"인데 구현자는 `gemini` | D-011 | 불필요 — 맡을 에이전트는 사용자가 정한다. 0363 D2 와 같다 | 커밋 `ef923777` trailer |

#### D1 재현

- 원인: 백그라운드 목록이 바뀌면 수명 기계가 지금 상태를 구간 id 없이 다시 알린다(`acp-lifecycle.ts:214-218`). 송신기가 그 `running` 으로 열린 구간 id 를 지운다(`persistence-sender.ts:343`). 기준은 구간 id 없는 `running` 을 건너뛰었다(`5871cdf` 의 `persistence-sender.ts:604-605`).
- 계약: K5 "구간에 처음 저장되는 내용의 키가 그 구간의 메시지다. 구간의 실패는 그 메시지에 붙고" · §8-B "이 표에 없는 차이는 회귀다".
- 조립: `scripts/e2e/session-events-harness.testfixture.ts` 의 `runClaudeTurns`(실물 Claude 어댑터 → 데이터 수신기, SDK 와 DB 만 흉내), Work 두 턴.
- 입력: 1턴 — `run_in_background` Bash 를 띄우고 끝남. 2턴 — init → `stream_event`(message_start · text_delta) → `background_tasks_changed`(빈 목록) → assistant 글 → `error_during_execution` result.

| 2턴 결과 | 본문 메시지 키 | 실패가 붙은 키 | `responseBoundaryId` |
|---|---|---|---|
| 기준(`4393e566` 의 앱 코드) | `a:<id4>` | `a:<id4>` | 있음 |
| head | `a:<id8>` | `a:<id4>` — 본문 없는 새 메시지 | **없음** |
| head, 목록 변화만 뺀 입력 | `a:<id4>` | `a:<id4>` | 있음 |
| head, `:343` 을 구간 id 가 있을 때만 적게 고침 | `a:<id4>` | `a:<id4>` | 있음 |

- 고쳐 본 트리에서 송신기 시험과 AT-01 은 7파일 144케이스 모두 통과했다(시험 뒤 지웠고, 이 커밋에는 없다).
- 영향: 답을 쓰는 사이 백그라운드 작업이 끝나거나 시작되면 생긴다. Code 세션은 기준과 head 가 같다(구간을 저장하지 않는다).

#### D3 재현

- 조립: `opencode-runtime.test.ts` 의 서버 흉내 + 실물 어댑터 + `SessionRuntime`. 입력: 사용자 메시지 저장 → `session.status` busy → `session.idle`(assistant 메시지 없음).
- head: `running` → `idle(end_turn)` 으로 턴이 끝나고, 같은 채널의 다음 턴도 정상으로 끝난다.
- 기준: 1.5초 안에 턴이 끝나지 않았다(그 뒤는 재지 않았다).
- 코드: `ending` 이 거짓이어도 `ended` 신호를 수명 기계에 넘긴다(`opencode/v1/channel.ts` 의 `deliver` 안 `else` 가지).
- 문장대로 코드를 고치면 턴이 끝나지 않는 쪽으로 돌아갈 수 있어 구현자에게 넘기지 않는다. 권고: 지금 동작을 D-051 · §8-B 에 적고 IT-03 사례로 잠근다. 실제 OpenCode 가 이 순서를 내는지는 확인하지 못했다.

### 설계자가 할 일

1. IT-01 에 "구간 시작 → 구간 id 없는 `running`(백그라운드 목록) → 저장 내용 → 사용량 → 실패" 사례를 더한다. 현재 head 에서 red 여야 한다.
2. D-051 의 OpenCode 문장을 정하고 §8-B · IT-03 을 맞춘다.
3. 그 뒤 구현자가 D1 을 고친다. 조정자도 구간 id 없는 `running` 을 본 구간으로 적는데(`segments.add(undefined)`), 읽은 범위에서 해는 없었다.

### 사람 vs 에이전트

- 사람 실기로 남긴 것: 없음.
- 이 세션에서 못 본 것: OpenCode 실제 CLI 통합(CI 에서도 skip) · DB 시험의 로컬 실행(better-sqlite3 미빌드 — CI 가 통과로 덮는다) · D1 의 실제 화면(저장 행과 영수증까지만 봤다).

### 갱신한 곳

- plan `[검증자 기입] 파생 이슈`: D1~D4.
- INDEX: 0364 행 → verify / RETURN_TO_PLAN / Claude · 라운드 2 · H5 후보 행의 0364 표기. 대상 커밋 둘은 `git cat-file -t` = commit 이고 `git merge-base --is-ancestor <hash> origin/main` 거짓이라 브랜치 해시로 적었다.
- 후보 표: 새 행 없음.

## 판정 — verify 2회째: **RETURN_TO_PLAN**

막는 발견 하나(고침 구현자 0 · 설계자 1)다. verify 1 의 D1~D3 과 ΔV1 의 N1 은 모두 닫혔고 생산 코드에서 찾은 결함은 없다. 다만 D-064 의 "받은 순간의 값" 규칙을 어떤 시험도 지키지 않는다(D5) — 생산 코드는 그대로 두고 IT-03 에 사례 하나를 더하면 된다. 다음 주체는 설계자(Claude)다.

| 항목 | 값 |
|---|---|
| 검증 세션 | 새 세션 · 에이전트 `claude` · 구현 턴(`gemini`)과 다른 에이전트 |
| 대상 | 구현 커밋 `1481d7ce`(r2) · 설계 `a0b8befe`(ΔV1) · 검증한 head `1481d7ce` |
| 확장 창 | verify 2회째 — 창 안(마지막) · 사용자 요구 변경 ΔV로 다시 열린 노드: 없음 |
| 기준선 | 구현 커밋이 바꾼 plan 규범 행: 없음(`[구현자 기입]` r2 만) · `tests/`·`gate.json` 변경 0 · Hook-Override 0 |
| 게이트 | [`evidence/gate/verify2.md`](evidence/gate/verify2.md) — **PASS** · 382 s / 600 s · 보호 시험 33/33 동일 · pair 16/16 · 변이 192(red 192 · green 0 · SKIP 0) · 찾은 것 0 |
| CI | `ci.yml` run `51184178737` **통과**(PR #719) — lint 0 error(20 warning) · vitest 파일 1414 통과 / 5 skip · 케이스 14870 통과(1 expected fail · 9 skip) · `node --test` 1576/1576 · 호스트 기동·preload 스모크 OK<br>`handoff.yml` run `51184178719` 통과 |
| review 필요 | 불필요 — 게이트 회귀 없음 · 새어 나간 결함 보고 없음 |

### 체크리스트

| # | 확인 | 결과 · 근거 |
|---|---|---|
| 1 | pair ↔ 설계 | ⚠️ ΔV1 의 새 사례는 D-063 · D-064 · D-065 문장을 검사한다. IT-03 은 "답 없는 idle" 과 "넘기는 동안 온 일" 을 따로만 넣고 겹친 입력이 없다 — D5 |
| 2 | production 경로 | ✅ IT-02 · IT-03 은 SDK · 서버만 흉내 내고 실물 어댑터 · 수명 기계를 지난다. AT-01 의 새 시나리오 여섯은 저장 수신기 · 창 store 까지 간다 |
| 3 | 핵심 자리 · 인용 · 동치 | ✅ C10 · C23 의 인용이 D-064 · D-063 과 맞다 · 등록 동치 0<br>§10 census 네 벌 재실행: 113 · 51 · 65 · 6줄, 미분류 0 · 목록만 0 |
| 4 | Decision · Product/UX end-to-end | ✅ 아래 "기준 트리와 견준 대본" — verify 1 의 D1 입력이 기준과 같다. 남은 차이는 창의 중간 진행 표시 하나를 빼면 §8-B 에 있다 |
| 5 | diff 실패 모드 | ✅ 읽기 + 대본: 흐름 닫힘 · 끊김 · 중단 뒤 닫힘 · 열린 도구 · 하네스 입력 둘 · 응답 밖의 하네스 입력 · 구간 둘. 답 없는 idle 뒤에 아무것도 오지 않는 경우는 plan §17 의 선언 경계(기준과 같다) |
| 6 | 역방향 탐색 | ✅ `scan-surface.sh a0b8bef..HEAD`: 미사용 export 0 · 형제 비대칭 0 · 시험에만 쓰는 이름 둘(`buildTurnContent` · `PERSIST_PEER_LOST`)은 r2 diff 밖이고 같은 파일 안에서 쓴다 |
| 7 | 사람 실기 경계 | ✅ 없음 — D5 도 서버 흉내로 재현된다 |
| 8 | 운영 산출물 | ✅ `[구현자 기입]` r2 다섯 필드 · trailer 파싱 · `handoff.yml` 통과. 생산 diff 는 `prototype-dv1.patch` 와 같다 |

### 발견

| ID | 발견 | 출처 | 처리 | 근거 |
|---|---|---|---|---|
| D5 | 답 없는 idle 을 버릴지 정하는 값을 "받은 순간" 이 아니라 "내보내는 순간" 에 읽게 바꿔도 IT-03 11/11 이 통과한다. 바뀐 코드는 앞 실행의 늦은 idle 로 응답을 먼저 닫는다 | AC8 · D-064 · D-052 · C10(`channel.ts:872`) | **고침(설계자)** — 설계 공백, verify 2회째 | 아래 "D5 재현". head 코드는 옳다. 게이트의 항 변이는 `!open` 을 다른 변수로 바꾸지 않아 이 고장을 만들지 않는다 |

- D1 · D2 · D3 · N1: 닫힘. 각 수정을 하나씩 되돌리면 red 다 — D-063 되돌림 IT-01 2 failed · D-064 되돌림 IT-03 2 failed · D-065 의 닫힘 줄 삭제 · 끊김 줄 삭제 · 실패 뒤로 옮김은 IT-02 각 1 failed.

#### D5 재현

- 심은 고장: `channel.ts` 의 `value.kind !== 'ended' || !open` → `|| !responseOpen`.
- 입력: 첫 응답을 끝낸다 → 이 채널이 넘기지 않은 `busy` → 둘째 입력을 넘기고 서버의 답을 붙잡는다 → 늦은 `idle` · `session.idle` → 둘째 입력의 `user` · `busy` · 답 · `idle` → 서버가 둘째 입력을 받아들인다.

| 트리 | 둘째 입력을 넘긴 뒤의 갱신 열 |
|---|---|
| head | `user_message` → `agent_message_chunk` → `agent_message` → `usage_update` → `idle(end_turn)` |
| 고장 | **`idle(end_turn)`** → `user_message` → `running` → `agent_message_chunk` → `agent_message` → `usage_update` → `idle(end_turn)` |

- 빈도: 답 전체가 입력 접수 응답보다 먼저 와야 하므로 실제로는 드물다. 같은 "이른 답" 입력을 IT-03 이 이미 계약으로 다룬다(D-052).

```ts
it('넘기는 동안 온 앞 실행의 늦은 idle 은 새 입력의 응답을 닫지 않는다', async () => {
  const reply = Promise.withResolvers<void>()
  const h = open({ submit: async (index) => (index === 1 ? reply.promise : undefined) })
  const first = await h.prompt()
  h.events.push(user(first), status('busy'), answer(first), part('답'), status('idle'), sessionIdle())
  await until(() => expect(h.labels().at(-1)).toBe('idle(end_turn)'))
  h.events.push(status('busy'))
  await until(() => expect(h.labels().at(-1)).toBe('running'))
  const seen = h.labels().length
  const pushed = Promise.allSettled([h.live.pushTurn!({ text: '둘째' } as never)])
  const second = await h.prompt(1)
  h.events.push(status('idle'), sessionIdle(), user(second), status('busy'))
  h.events.push(answer(second, 'a2'), part('이른 답', 'a2'), status('idle'))
  await until(() => expect(h.events.drained()).toBe(true))
  reply.resolve()
  await pushed
  h.live.close()
  await h.finished
  expect(h.labels().slice(seen)).toEqual([
    'user_message', expect.stringMatching(/^agent_message/), 'agent_message', 'usage_update', 'idle(end_turn)'
  ])
})
```

#### 기준 트리와 견준 대본

AT-01 의 조립에 대본 19 를 넣어 `5871cdf` 와 head 의 DB 행 · 창 결과를 견줬다(임시 worktree, 커밋하지 않음). 기준 트리에는 AT-01 하네스를 옛 송신기에 맞춰 옮겼다.

| 결과 | 대본 |
|---|---|
| 같음 11 | verify 1 의 D1 입력 · 내용 뒤 목록 변화 · 쉬는 중 목록 변화 뒤 다음 입력 · Work 의 하네스 입력 뒤 닫힘 · 중단 뒤 닫힘 · 열린 도구 뒤 닫힘 · 응답 밖의 하네스 입력 다섯 |
| §8-B 의 차이 6 | `cause` 가 빠짐(D-058) · 영수증의 구간 id 와 실패가 붙는 메시지(D-053 K5) · Work 자동 답의 구간(D-050) |
| 진행 표시만 다름 2 | 응답이 끝난 뒤 하네스 입력을 알리고 곧바로 흐름이 닫히거나 끊김 — 기준은 진행 표시가 한 번 더 켜졌다 꺼진다. 행 · 메시지 · 오류는 같다. 불필요: 끝 결과가 같다 |

- 응답 밖에서 하네스 입력이 온 뒤 곧바로 채널이 닫히면 두 트리 모두 그 입력을 저장하지 않는다. 듣기 턴이 열리기 전에 채널이 사라져서이고, 기준과 같아 D-065 의 회귀가 아니다.

### 설계자가 할 일

1. IT-03 에 위 사례를 더하고(원본과 사본을 같게) 심은 고장에서 red 임을 확인한다. 경계로 선언하려면 §10 에 이유를 적는다.
2. 이번이 확장 창의 마지막 회차다. verify 3회째부터 설계 공백은 막지 않는다.
3. 생산 코드 변경은 필요 없다.

### 사람 vs 에이전트

- 사람 실기로 남긴 것: 없음.
- 이 세션에서 못 본 것: OpenCode 실제 CLI 통합 · 실제 SQLite 를 쓰는 DB 시험의 로컬 실행(better-sqlite3 미빌드 — CI 가 덮는다).

### 갱신한 곳

- plan `[검증자 기입] 파생 이슈`: D1~D3 닫음 · D5 추가.
- INDEX: 0364 행 → verify / RETURN_TO_PLAN / Claude · 라운드 3 · H5 후보 행의 0364 표기. `a0b8befe` · `1481d7ce` 는 `git cat-file -t` = commit 이고 `origin/main` 의 조상이 아니라 브랜치 해시로 적었다.
- 후보 표: 새 행 없음.

## 판정 — verify 3회째: **RETURN_TO_PLAN**

막는 발견 하나(고침 구현자 0 · 설계자 1)다. 게이트 PASS · head CI green 이고 D5 는 닫혔지만, plan §5 · §8-B 가 약속한 결과 하나가 실제 입력에서 깨진다(D6). 결함 자체는 기준 트리에도 똑같이 있어 0364 의 회귀는 아니다. 다음 주체는 설계자(Claude)다.

| 항목 | 값 |
|---|---|
| 검증 세션 | 새 세션 · 에이전트 `claude` · 구현 턴(`gemini`)과 다른 에이전트 |
| 대상 | 구현 커밋 `7fdc53cb`(r3 — 생산 변경 0) · 설계 `8d85b034`(ΔV2) · 검증한 head `7fdc53cb` |
| 확장 창 | verify 3회째 — 닫힘 · 사용자 요구 변경 ΔV로 다시 열린 노드: 없음. D6 은 설계 공백이 아니라 적힌 문장의 위반이라 창과 무관하다 |
| 기준선 | 구현 커밋이 바꾼 plan 규범 행: 없음(`[구현자 기입]` r3 만) · `tests/`·`gate.json` 변경 0 · Hook-Override 0 |
| 게이트 | [`evidence/gate/verify3.md`](evidence/gate/verify3.md) — **PASS** · 307 s / 600 s · 보호 시험 33/33 동일 · pair 16/16 · 변이 193(red 193 · green 0 · SKIP 0) · 찾은 것 0 |
| CI | `ci.yml` run `51199582997` **통과** — vitest 파일 1414 통과 / 5 skip · 케이스 14871 통과(1 expected fail · 9 skip) · `node --test` 1576/1576 · lint 0 error(20 warning) · typecheck 통과 · 호스트 기동·preload 스모크 OK<br>`handoff.yml` run `51199583033` 통과 |
| review 필요 | 불필요 — 게이트 회귀 없음 · 새어 나간 결함 보고 없음 |

### 체크리스트

생산 코드는 verify 2 의 head 와 같다(`git diff 1481d7c..7fdc53c -- app` 은 IT-03 사본 하나). 아래는 ΔV2 와 그 이웃 입력을 본 결과이고, 나머지 생산 diff 는 다시 읽지 않았다.

| # | 확인 | 결과 · 근거 |
|---|---|---|
| 1 | pair ↔ 설계 | ⚠️ IT-03 의 새 사례는 D-066 을 검사하고 `M10` 에서 red 다. 앞 실행이 **답을 낸** 경우는 없다 — D6 |
| 2 | production 경로 | ✅ IT-03 은 서버만 흉내 낸다. 새 사례는 채널이 도는 중에 `pushTurn` 을 부르는데, 처리기는 쉬는 채널에만 넘긴다(`features/chat/post-turn.ts` 의 `holdsInitialInput` · `decidePostTurnStep`) — 넘길 준비를 하는 사이 실행이 시작돼야 닿는다 |
| 3 | 핵심 자리 · 인용 · 동치 | ✅ C10 의 인용이 D-066 과 맞다 · 등록 동치 0 · <br>§10 census 네 벌 재실행: 113 · 51 · 65 · 6줄, 미분류 0 · 목록만 0 |
| 4 | Decision · Product/UX end-to-end | ❌ §5 의 (ΔV2) 행과 §8-B 의 OpenCode "앞 실행" 행이 D6 입력에서 깨진다 |
| 5 | diff 실패 모드 | ❌ 넘기는 동안 답을 낸 자동 실행이 끝남(D6) · 답 없는 자동 실행이 끝남은 정상 |
| 6 | 역방향 탐색 | ✅ `scan-surface.sh 1481d7c..HEAD`: 변경된 소스 0 |
| 7 | 사람 실기 경계 | ✅ 없음 — D6 도 서버 흉내로 재현된다 |
| 8 | 운영 산출물 | ✅ `[구현자 기입]` r3 다섯 필드 · trailer 파싱 · `handoff.yml` 통과 |

### 발견

| ID | 발견 | 출처 | 처리 | 근거 |
|---|---|---|---|---|
| D6 | OpenCode 에 입력을 넘기는 동안 하네스가 스스로 돈 실행이 답을 내고 끝나면, 새 입력의 턴이 그 자동 답으로 정상 종료하고 새 입력의 답은 사라진다 | §5 (ΔV2) 행 · §8-B OpenCode "앞 실행" 행 | **고침(설계자)** — 두 문장이 D-051("답을 낸 열린 응답의 idle 은 끝")과 맞지 않는다. 약속을 좁힐지 코드를 고칠지는 계약의 일이다 | 아래 "D6 재현" |

- D5: 닫힘 — `M10` 이 이번 게이트에서 red(IT-03 1 failed)이고 새 사례는 head 에서 green 이다.

#### D6 재현

- 조립: `app/chat-turn/opencode-runtime.test.ts` 의 서버 흉내 + 실물 어댑터 + `SessionRuntime`(시험은 지웠고 커밋에 없다).
- 입력: 첫 턴을 끝낸다 → 둘째 턴을 보낸다 → 서버가 둘째 입력을 받아들이기 전에 자동 입력(합성 `user`) · `busy` · 자동 답 · `idle` → 둘째 입력의 `user` · 답 · `idle` → 수락.

| 앞 실행 | 둘째 턴이 받은 것 — head | 기준(`5871cdf`) |
|---|---|---|
| 없음 | 둘째 입력 · 그 답 · 사용량 · `idle(end_turn)` | 같은 답 |
| 답 없이 끝남 | 자동 입력 · 둘째 입력 · 그 답 · 사용량 · `idle(end_turn)` | 같은 답 |
| **답을 내고 끝남** | 자동 입력 · **자동 답** · 사용량 · `idle(end_turn)` — 둘째 입력의 답 없음 | **같은 결함** |

- 원인: 채널의 "열린 응답" 이 하나뿐이다. 자동 답의 idle 이 새 입력까지 닫아 `responseOpen` 을 지우고(`channel.ts:898-904`), `finish()` 가 매퍼를 `terminal` 로 만들어 뒤의 답을 버린다(`map.ts:90` · `:247-249`).
- 채널만 띄운 시험에서도 같다. 자동 실행이 `pushTurn` 앞에 시작하든 넘기는 동안 시작하든, 새 답이 수락 앞이든 뒤든 채널은 `user_message` → `running` → `idle(end_turn)` 만 낸다.
- 어긋나는 문장: §5 "앞 실행의 끝은 새 입력의 응답을 닫지 않는다 · 새 입력의 답이 그 입력의 턴에 보인다". §8-B "앞 실행(하네스가 스스로 돈 것 …)의 늦은 idle 이 새 입력의 턴을 닫지 않는다 — 기준은 …".
- 빈도: 드물다. 쉬는 채널에 입력을 보낸 직후 자동 실행이 시작하고, 그 끝이 넘기는 순간과 겹쳐야 한다. 실물 OpenCode 가 이 순서를 내는지는 확인하지 못했다.

### 설계자가 할 일

1. 둘 중 하나를 고른다. 확장 창이 닫혀 새 메커니즘은 사용자 확인이 필요하다.
   - **권고 — 약속을 좁힌다**: §5 · §8-B 의 두 행을 "답을 내지 않은 앞 실행" 으로 한정하고, D6 을 §10 선언 경계와 INDEX 후보에 넣는다. 기준과 같은 결함이고, 이미 후보로 보낸 "멈춘 직후 보내기" 와 원인(열린 응답이 하나뿐)이 같아 함께 고치는 편이 낫다.
   - 코드를 고친다: 넘기는 동안 앞 응답이 끝나면 새 입력의 응답을 다시 연다. IT-03 사례와 §8-B 행이 필요하다.
2. 첫째를 고르면 생산 코드와 보호 시험은 바뀌지 않는다.

### 사람 vs 에이전트

- 사람 실기로 남긴 것: 없음.
- 이 세션에서 못 본 것: OpenCode 실제 CLI 통합 · DB 시험의 로컬 실행(better-sqlite3 미빌드 — CI 가 덮는다) · D6 의 실제 화면과 저장 행(처리기가 턴에 넘긴 이벤트까지만 봤다) · plan §21 의 잡지 못한 자리 13 의 재실행.

### 갱신한 곳

- plan `[검증자 기입] 파생 이슈`: D5 닫음 · D6 추가.
- INDEX: 0364 행 → verify / RETURN_TO_PLAN / Claude · 라운드 4 · H5 후보 행의 0364 표기. `8d85b034` · `7fdc53cb` 는 `git cat-file -t` = commit 이고 `origin/main` 의 조상이 아니라 브랜치 해시로 적었다.
- 후보 표: 새 행 없음 — D6 의 처리는 설계자가 정한다.

## 판정 — verify 4회째: **PASS**

막는 발견 0(고침 구현자 0 · 설계자 0)이다. 게이트 PASS · head CI green 이고, D6 은 약속을 좁혀 닫혔고 D-068 의 두 줄은 앞 실행의 오류만 지운다. 다음 주체는 없다 — D-069 는 사용자 결정 대기로 남지만 plan 이 막지 않는다고 정했다.

| 항목 | 값 |
|---|---|
| 검증 세션 | 새 세션 · 에이전트 `claude` · 구현 턴(`gemini`)과 다른 에이전트 |
| 대상 | 구현 커밋 `5f1b89f6`(r4) · 설계 `9e87aca5` · `d9f9d1bb`(ΔV3) · 검증한 head `5f1b89f6` |
| 확장 창 | verify 4회째 — 닫힘 · 사용자 요구 변경 ΔV로 다시 열린 노드: 없음 |
| 기준선 | 구현 커밋이 바꾼 plan 규범 행: 없음(`[구현자 기입]` r4 만) · `tests/`·`gate.json` 의 설계 커밋 밖 변경 0 · Hook-Override 0(`check-handoff.mjs --range 4393e566^..HEAD` 12 커밋 위반 0) |
| 게이트 | [`evidence/gate/verify4.md`](evidence/gate/verify4.md) — **PASS** · 492 s / 600 s · 보호 시험 33/33 동일 · pair 16/16 · 변이 194(red 194 · green 0 · SKIP 0) · 찾은 것 0 |
| CI | `ci.yml` run `51241830095` **통과** — vitest 파일 1414 통과 / 5 skip · 케이스 14872 통과(1 expected fail · 9 skip) · `node --test` 1576/1576 · lint 0 error(20 warning) · typecheck 통과 · 호스트 기동·preload 스모크 OK<br>`handoff.yml` run `51241830115` 통과 |
| review 필요 | 불필요 — 게이트 회귀 없음 · 새어 나간 결함 보고 없음 |

### 체크리스트

생산 diff 는 `opencode/v1/acp-signals.ts` 두 줄이다(`git diff 7fdc53c..5f1b89f -- app` — 나머지는 IT-03 사본). 아래는 ΔV3 과 그 이웃 입력을 본 결과이고, 나머지 생산 코드는 다시 읽지 않았다.

| # | 확인 | 결과 · 근거 |
|---|---|---|
| 1 | pair ↔ 설계 | ✅ IT-03 의 새 사례는 D-068 문장 그대로다(답 → idle → 세션 오류 → 다음 답의 끝이 `end_turn`). 실행 안의 오류가 남는 쪽은 같은 파일의 기존 사례 둘이 본다 |
| 2 | production 경로 | ✅ IT-03 은 서버만 흉내 내고 실물 채널 · 신호 대응기 · 수명 기계를 지난다. 실물 OpenCode 1.19.0 통합 시험 2파일 5/5 통과(`opencode-acp-port` · `opencode-acp-content`) |
| 3 | 핵심 자리 · 인용 · 동치 | ✅ C24(`acp-signals.ts:83-87`)의 인용이 AC8 · D-068 과 맞고 항 변이 `86-if1` 이 red · 등록 동치 0<br>§10 census C 재실행: 68줄, 미분류 0 · 목록만 0(D 도 0) |
| 4 | Decision · Product/UX end-to-end | ✅ §5 · §8-B · AC8 · §10 이 D-067 의 두 예외를 같은 범위로 적어 D6 의 모순이 없다. `busy` → 오류 지움 → 끝 사유 → 창 실패 판독(`session-facts.ts`)이 이어진다 |
| 5 | diff 실패 모드 | ✅ 아래 "이웃 입력" 일곱 |
| 6 | 역방향 탐색 | ✅ `scan-surface.sh 7fdc53c..HEAD`: 미사용 export 0 · 형제 비대칭 0 · 시험에만 쓰는 이름 둘(`openCodeEnded` · `OpenCodeReceivedInput`)은 같은 파일 안에서 쓰고 r4 diff 밖이다 |
| 7 | 사람 실기 경계 | ✅ 없음 |
| 8 | 운영 산출물 | ✅ `[구현자 기입]` r4 다섯 필드 · trailer 파싱 · `handoff.yml` 통과 · 바뀐 `AGENTS.md` 없음 |

#### 이웃 입력 — r3(두 줄을 뺀 트리) ↔ r4

IT-03 의 서버 흉내로 첫 답을 끝낸 뒤 이어서 넣었다(임시 worktree, 커밋하지 않음).

| 이어서 넣은 것 | r3 의 끝 | r4 의 끝 |
|---|---|---|
| 늦은 오류 → 둘째 입력이 `busy` 뒤 자기 오류로 실패 | `idle(error)` · 새 오류 | 같음 — 새 오류가 남는다 |
| 늦은 오류 → 둘째 입력이 `busy` → `idle` → 자기 오류 | `idle(error)` · 새 오류 | 같음 — 새 오류가 남는다 |
| 늦은 오류 → `idle` 재알림 둘 | 갱신 없음 | 같음 |
| 늦은 오류 → 하네스가 스스로 돈 실행 | `idle(error)` | `idle(end_turn)` |
| 늦은 오류 둘 → 둘째 답(중간에 `busy` 한 번 더) → 늦은 오류 → 셋째 답 | 두 답 모두 `idle(error)` | 두 답 모두 `idle(end_turn)` |
| 늦은 답 메시지 갱신(중단 오류) → 둘째 답 | `idle(end_turn)` | 같음 |
| 둘째 입력을 넘기는 동안 늦은 오류(수락 전) | 갱신 없이 채널이 닫힌다 | 같음 — §10 (ΔV2) 선언 경계 · 후보 ② |

### 발견

| ID | 발견 | 출처 | 처리 | 근거 |
|---|---|---|---|---|
| — | 새 발견 없음 | — | — | — |

- D6: 닫힘 — §5 세 행 · §8-B · AC8 이 D-067 로 좁혀져 코드와 맞고, 결함은 §10 선언 경계와 INDEX 후보 ③ 에 있다.
- D-069(사용자 결정 대기): 불필요 — plan 이 §8-B "나빠짐" 셋을 계약으로 적고 verify 4 를 막지 않는다고 정했다. INDEX 후보 ④ 로 남는다.

### 사람 vs 에이전트

- 사람 실기로 남긴 것: 없음. 사용자 결정으로 남은 것: D-069.
- 이 세션에서 못 본 것: 실물 서버에서 답 뒤에 예외를 일으킨 N2 차례 자체(통합 시험에 그 사례가 없다) · plan §22 의 앱 조립 비교 1,776 대본의 재실행 · DB 시험의 로컬 실행(better-sqlite3 미빌드 — CI 가 덮는다).

### 갱신한 곳

- plan `[검증자 기입] 파생 이슈`: D6 닫음.
- INDEX: 0364 행을 archive history 로 옮김 · H5 후보 행의 0364 표기 PASS. `9e87aca5` · `d9f9d1bb` · `5f1b89f6` 은 `git cat-file -t` = commit 이고 `origin/main` 의 조상이 아니라 브랜치 해시로 적었다.
- 후보 표: 새 행 없음 — 0364 행(①~④)이 그대로 남는다.
