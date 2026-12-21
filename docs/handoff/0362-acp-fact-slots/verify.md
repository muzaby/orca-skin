# Verify — 0362-acp-fact-slots

> 절차 정본은 [`handoff-verify/SKILL.md`](../../../.agents/skills/handoff-verify/SKILL.md), 판정 표·확장 창은 [`docs/handoff/AGENTS.md`](../AGENTS.md). 판정 값은 게이트 결과 파일이 정본이다.

## 판정 — verify 1회째: **PASS**

게이트 PASS · head CI green · 고침 0(구현자 0 · 설계자 0). 사람 실기 없음(비UI · §7 사람 실기 항목 없음) — 다음 주체 없음, 보드 행은 archive 로 옮긴다. 0363 READY 설계가 이어진다.

| 항목 | 값 |
|---|---|
| 검증 세션 | 새 세션 · 에이전트 `claude` · 구현 턴(r1 `gemini`)과 다른 에이전트: 예 |
| 대상 | 구현 커밋 `5fd8f72c`(r1) · 사본 `3e90c68e` · 설계 `5e46363` · 검증한 head `5fd8f72c` |
| 확장 창 | verify 1회째 — 창 안 · 사용자 요구 변경 ΔV로 다시 열린 노드: 없음 |
| 기준선 | 구현 커밋이 바꾼 plan 규범 행: 없음(`git diff 5e46363 5fd8f72 -- plan.md` 의 바뀐 줄은 `[구현자 기입]` 다섯 행 + 목록 셋뿐) · 보호 시험·`gate.json` 변경 0(`git diff --stat 5e46363 HEAD -- tests gate.json` 빈 출력) · Hook-Override 0(`check-handoff.mjs --overrides`) |
| 게이트 | [`evidence/gate/verify1.md`](evidence/gate/verify1.md) — **PASS** · 126 s / 600 s · 보호 시험 8/8 동일 · pair 10/10 · 변이 89(red 87 · green 2 = 등록 동치) · 찾은 것 0 |
| CI | `ci.yml` run `50739598043` **통과**(PR 병합 커밋 `6df1fa0c` = `5fd8f72` + main) — lint 0 error(20 warning) · vitest 파일 1395 통과 / 5 skip · 케이스 14605 통과(1 expected fail · 9 skip) · `node --test` 1576/1576 · 호스트 기동·preload 스모크 OK. `handoff.yml` run `50739598118` 통과 |
| review 필요 | 불필요 |

- 게이트 M4 요약 줄이 `tests 0ms` 라 직접 재현했다 — 같은 변이에서 `acp-fact-slots` · `acp-content.recorded` 2 failed(AssertionError) | 27 passed. red 는 단언 실패다.

### 체크리스트

| # | 확인 | 결과 · 근거 |
|---|---|---|
| 1 | pair ↔ 설계 | ✅ IT-01 은 키 다섯 접두·읽기 규칙 분기(AC1) · IT-02 는 옛 종류 29 대조 + 18 사례(AC2) · ST-01 여섯 사례가 §5 상태표 여섯 행(`acp-lifecycle.failure.test.ts:41-120`, AC3)<br>IT-03 넷(`claude/acp-fact-carrier.test.ts:120-166`, AC4) · IT-04 여덟(`opencode/v1/acp-fact-carrier.test.ts:194-310`, AC5) — AR-03 Given 사례와 일대일 |
| 2 | production 경로 | ✅ IT-03 은 외부 SDK 만 `vi.mock` 하고 실물 `ClaudeAdapter` 를 돈다(`:13` · `:28`) · IT-04 는 실물 `openCodeChannel` + 서버 흉내(`:11`) · ST-01 은 실물 `createAcpLifecycle`. 동명 재구현 없음 |
| 3 | 핵심 자리 · 인용 · 동치 | ✅ C1~C8 좌표가 head 와 맞다(`adapter.ts:1276-1286` · `channel.ts:423-431` · `797-816` · `875-893` · `acp-oo-meta.ts` 86줄). M1~M10 red<br>동치 둘(`TM-channel.ts:879-ternary2` · `882-and3`)은 근거 원문 확인 — `failed` 신호는 `sessionId` 를 읽지 않고(`acp-content.ts:545-554`), 닫힌 뒤 `apply` 는 첫 줄에서 돌아간다(`acp-lifecycle.ts` `if (closed) return`) |
| 4 | Decision · Product/UX end-to-end | ✅ D-026 분류 → `failed`(`acp-content.ts:545`) → 줄 → 닫는 idle `withFailure`(`acp-lifecycle.ts` `end`) · D-027 `announceFailures` 끝 사유 없음 · D-028 미묶음은 `held` 경유 · D-031 `adapter.ts:1278-1284` · D-032 증명 → 대응 차례(`channel.ts:797-828`)<br>D-033 소비자 무변경: VP-10 `git diff --quiet` 통과 · VP-07 골든 39/39 · CI DB 소비자 포함 전체 green |
| 5 | diff 실패 모드 | ✅ 취소 실행은 `failure` 를 만들지 않는다(`channel.ts:875-877`) · 닫힌 채널은 실패 신호 없음(`:882`) · `close()` 는 실행 중이면 `end('cancelled')` 가 싣고, idle 이면 이미 다시 알렸다 · 묶지 못한 세션의 실패는 `close` 가 `held` 를 비워 버린다 = 선언 경계 (a)(D-028, 0364)<br>실패 하나당 갱신 ≤ 1(§14) — `withFailure` 가 `shift` 로 하나씩 |
| 6 | 역방향 탐색 | ✅ `scan-surface.sh 520ae9a..5fd8f72` 값 미사용 export 0. 테스트 전용 `*OfMeta`·`OO_*_META` 는 plan §12 "0364 가 `*OfMeta` 로만 읽는다"의 설계 · `buildTurnContent` · `acpTaskToolCall` · 표본 셋은 이 diff 가 만들지 않은 기존 export. 형제 비대칭 0 |
| 7 | 사람 실기 경계 | ✅ 없음 — 사용자 대면 변화 0. 화면 대화는 VP-07 화면 골든이 덮는다 |
| 8 | 운영 산출물 | ✅ `[구현자 기입]` 다섯 필드 · trailer 파싱(`git log -1 --format='%(trailers:only=true)'` 5키 · `handoff.yml` 통과) · INDEX 대상 커밋 자리표시자 · `AGENTS.md`·`CLAUDE.md` 변경 0 · `provider-runtime.md` §21 한 줄(D-035, 인벤토리 가드 CI 통과) |

### 발견

| ID | 발견 | 출처 | 처리 | 근거 |
|---|---|---|---|---|
| D1 | 비보호 생산자 시험 `persistence-sender.test.ts:186` 기대에 `undefined` 하나를 더했는데 `설계 대비 차이`는 "해당 없음"이다. plan §11 은 "시험 파일은 고치지 않는다"고 적었다 | 체크리스트 4 · plan §11 | 불필요 — 더한 프레임은 D-033 원문 "`session.info` 하나가 더 생기고"가 받아들인 과도기 중복이다. 계약 변경 없음 | 구현 전 판으로 돌리면 1 failed \| 49 passed(직접 실행) — 표본 정정만으로는 green 이 안 된다. §11 문장이 부정확했다 |
| D2 | D-011 "Claude 가 구현한다"인데 r1 구현자는 `gemini` | 체크리스트 8 · D-011 | 불필요 — 맡을 에이전트는 사용자가 정한다(`docs/handoff/AGENTS.md` §역할). 판정 독립성은 검증자 `claude` 로 충족 | 커밋 `3e90c68` · `5fd8f72` trailer `Agent: gemini` |
| D3 | 0351 S-12 CLI 통합 중 OpenCode 쪽은 실행하지 못했다 | CI 로그 | 불필요 — 환경(CI 러너에 `opencode` 실행 파일 없음). 사본 변경은 `session_info_update` 를 거르는 줄뿐(§19-S) | CI `opencode-acp-content.cli.integration.test.ts` 1 skipped · Claude 쪽 3 passed. 사용자 PC 실행은 이 검증에서 보지 못했다 |

### 사람 vs 에이전트

- 사람 실기로 남긴 것: 없음.

### 갱신한 곳

- plan `[검증자 기입] 파생 이슈`: D1~D3.
- INDEX: 0362 행을 archive history 로 옮김 · H5 후보 행의 0362 표기를 PASS 로. 대상 커밋은 `git cat-file -t` = commit · `git merge-base --is-ancestor 5fd8f72 origin/main` 거짓이라 브랜치 해시로 적었다.
- 후보 표: 없음.
