# Verify — 0339-opencode-selection-verify

## 판정 — verify 1회째: **PASS** (기계 범위)

막는 발견 0 · 다음 주체 없음(PASS). 게이트 PASS(240초/600초)이고, 체크리스트 8항에서 고침이 나오지 않았다. GitHub Actions 결과는 이 환경에서 볼 수 없어 로컬 `ci.yml` 대응으로 대신했다(아래 CI 행).

| 항목 | 값 |
|---|---|
| 검증 세션 | 구현 세션과 다른 세션(0339 설계를 한 세션) · 에이전트 `claude` — 구현 `gemini`과 다른 에이전트라 다른 모델 조건은 해당 없음 |
| 대상 | 구현 커밋 `a4171f7a`(r1) · 설계 `10fe495c` · 검증한 head `85926179` |
| 확장 창 | 0339 verify 1회째 — D-003에 따라 0333에서 이어받아 **창 밖**(9회 상한 계산은 0333의 2회와 합산해 3회째) |
| 기준선 | 구현 커밋이 바꾼 plan은 `[구현자 기입]`만(규범 행 변경 0) · `gate.json`·보호 시험 원본 변경 0(`git show --stat a4171f7a`) · `Hook-Override` 0 |
| 게이트 | `evidence/gate/verify1.md` — **PASS** · 경과 240 s / 600 s · 보호 시험 1/1 동일 · pair 2/2(UT 21 · 실제 OpenCode CLI 1/1 53.5 s) · 변이 37(red 37 · green 0 · SKIP 0) · 찾은 것 0 |
| CI | GitHub Actions 결과는 볼 수 없음(`gh` 인증 없음) → 로컬 대응: `npm run typecheck` exit 0 · 바뀐 시험 3파일 eslint 0 · `check-test-budgets` OK · 파일 필터 없는 vitest **1,214파일 통과 · 2 skip · 13,754 통과 · 실패 0**(787 s, 트리 변경 0) |
| review 필요 | 불필요 — 회귀·새어 나간 결함·9회째 CLOSED 사건 없음 |

### 체크리스트

| # | 확인 | 결과 · 근거 |
|---|---|---|
| 1 | 시험이 설계 문장을 검사한다 | ✅ O1 시험이 §10 입력 칸(사용자 미지정 소속·비소속 · 정의 없음 · 내장 미지정·false · 다른 sourceId · unavailable · runtime 없음)을 한 시험에서 갈래마다 단언 · O2 true·false·미지정·모르는 alias · O3a 관리형 required · O3b 기본값·저장값·관리형 병합 · O4 대기·실패·OFF·선택 없음·제한·미등록 — 시험 이름 `(0339 O1)`~`(0339 O4)` |
| 2 | production 경로 진입 | ✅ 실제 `ManagedConnections`·`OpenCodeMcpControl` 클래스를 부른다. 변경은 `mcp-connection.test.ts` fixture의 `managed` 주입 형태 확장뿐 — 로컬 재구현 없음 |
| 3 | 핵심 자리·인용 | ✅ O1~O4 `cite`가 0333 AC6·AC4·AC9·AC7·D1 원문과 맞다 |
| 4 | Decision·Product/UX end-to-end | ✅ AT(실제 OpenCode 1.18.27 CLI)가 같은 대화 ON→OFF→ON을 판정, 보호 원본과 바이트 동일 |
| 5 | diff 실패 모드 | 해당 없음 — 제품 코드 변경 0(`git show --stat a4171f7a`: 시험 3파일 · evidence · plan · INDEX) |
| 6 | 역방향 탐색 | 해당 없음 — 새 export·제품 파일 없음 |
| 7 | 사람 실기 경계 | 없음 |
| 8 | 운영 산출물 | ✅ INDEX 0339 `impl/IMPL_DONE` · 다음 주체 하나 · `[구현자 기입]` 다섯 필드 · trailer 파싱(`check-handoff.mjs --range` 위반 0) |

### 발견

없음.

### 갱신한 곳

- INDEX: 0339 행을 PASS로 archive history에 옮겼다. 대상 커밋은 PR 브랜치 해시(`main` 미병합)라 좌표 칸에 그대로 적는다.
