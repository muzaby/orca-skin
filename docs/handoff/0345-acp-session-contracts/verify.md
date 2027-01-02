# Verify — 0345-acp-session-contracts

## 판정 — verify 1회째: **PASS**

PASS — 막는 발견 0(고침 구현자 0 · 설계자 0). 다음 주체 없음(종료).

| 항목 | 값 |
|---|---|
| 검증 세션 | 새 세션 · 에이전트 `claude` · 구현 턴(r1 Opus 계열 · r1.1 Haiku 계열)과 같은 에이전트이고 다른 모델(Sonnet 계열): 예 |
| 대상 | 구현 커밋 `57004de`(r1) · `f2c5a34`(r1.1) · 설계 `741fd56`·`78ca467`(ΔV1) · 검증한 head `f2c5a34` |
| 확장 창 | verify 1회째 — 창 안 · ΔV로 다시 열린 노드: 없음(ΔV1은 PLAN_GAP 정정, 노드 불변) |
| 기준선 | `78ca467..HEAD`의 plan 변경은 `[구현자 기입] (r1.1)` 추가뿐 — 규범 행 완화 없음. 보호 시험 3·`gate.json` `78ca467..HEAD` diff 0 · `Hook-Override` 0건(`check-handoff.mjs --overrides`) |
| 게이트 | [`evidence/gate/verify1.md`](evidence/gate/verify1.md) — **PASS** · 55 s / 600 s · 보호 시험 3/3 · pair 4/4 · 변이 16(red 16 · green 0 · SKIP 0) · 찾은 것 0 |
| CI | head `f2c5a34`: `Handoff protocol` 2회 success · `CI` 1회 completed success · 같은 head의 `CI` 1회는 이 기록 시점 in_progress(`gh api …/actions/runs?head_sha`). 로컬 대응: eslint `--max-warnings 0` 6파일 0 · typecheck 3종 rc 0 · `check-doc-inventory --check`·`check-product-naming`·`check-ui-thread`·`check-test-budgets` rc 0 |
| review 필요 | 불필요 |

### 체크리스트

| # | 확인 | 결과 · 근거 |
|---|---|---|
| 1 | pair 시험이 설계 문장을 검사 | ✅ VP-02 3/3 · VP-03 2/2 · VP-01 7/7 · VP-04 통과(`verify1.md`). 닫힌 목록 12 · 표 A/B/D · AC1 문서 문장을 시험이 직접 대조 |
| 2 | production 경로 | ✅ 대상이 타입 선언이라 시험은 실제 `acp/v2.ts`·`session-events.ts`·`ipc.ts`를 가상 프로그램에서 컴파일. mock·재구현 없음 |
| 3 | 핵심 자리 A1~A3 · 인용 | ✅ 등록 변이 16 전부 red(M1~M16 각 1.6~1.9 s). `gate.json` 변경 0 |
| 4 | Decision·Product/UX | ✅ D-003 ACP 값은 필드로만(`SessionEventAcpValues`) · D-007/D-012 대응표 35키 · 런타임 변화 없음: `ipc.ts` 증분은 type-only import 2 + 타입 선언(`git diff 19af00f1 HEAD -- app/src/shared/ipc.ts`) |
| 5 | diff 실패 모드 | ✅ 런타임 경로·저장·채널 변화 0이라 지연·동시·종료 등 해당 없음. r1.1 두 줄은 조건식 결과 `T`가 불변(형식 인자 제한이 검사 담당)이고 변이 red로 검사 유지 확인 |
| 6 | 역방향 탐색 | ✅ `scan-surface.sh 19af00f1..HEAD`: 참조 0 export는 `acp/v2.ts` 타입(후속 H2~H5가 소비하도록 설계 — §6 비범위) · `ipc.ts`의 `CHAT_WAIT_PHASE_KINDS`·`WORKTREE_PREPARE_STEPS`는 이번 diff 밖 기존 항목 |
| 7 | 사람 실기 | 없음 — 비UI 타입 계약 |
| 8 | 운영 산출물 | ✅ 목록 A·B·C가 plan 코드 블록과 diff 0(추출 비교) · 변경 파일이 §18 목록 안 · `[구현자 기입]` 5필드 r1·r1.1 있음 · 새 `AGENTS.md` 없음, 바뀐 `app/src/AGENTS.md:85`는 plan 문장 그대로 |

### 발견

| ID | 발견 | 출처 | 처리 | 근거 |
|---|---|---|---|---|
| — | 없음 | `verify1.json` 찾은 것 0 | — | — |

못 본 것: ACP v2 원문(`agentclientprotocol.com`)과 `acp/v2.ts`의 필드 단위 대조 — 이 환경은 해당 호스트가 막혀 있다. 이 대조는 설계 턴의 §8 외부 표와 IT-01 시험(스키마 모양 값 11·23 통과 / 어긋난 값 16 차단)에 의존한다. 전체 vitest·빌드 스모크는 돌리지 않았다(타입 전용 변경, CI `CI` 1건 success). 같은 head의 두 번째 `CI` 실행 결과는 못 봤다.

환경: 이 컨테이너에 `app/node_modules`가 없어 첫 게이트가 전 pair 실패였고(환경), `ELECTRON_SKIP_BINARY_DOWNLOAD=1 npm ci --ignore-scripts` 설치 뒤 재실행한 결과가 위 `verify1`이다.

### 사람 vs 에이전트

- 사람 실기로 남긴 것: 없음.

### 갱신한 곳

- plan `[검증자 기입] 파생 이슈`: 없음
- INDEX: 행을 archive history로 이동(PASS) · 좌표 `741fd56`·`0bfc927`·`57004de`·`78ca467`·`f2c5a34`(모두 `git cat-file -t` commit · `origin/main`이 없는 환경이라 병합 여부는 확인 못 함 — 브랜치 해시)
- 후보 표: 없음
