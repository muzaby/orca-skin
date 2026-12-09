# docs/handoff/ — Claude Code ↔ 구현 에이전트 협업 가이드

이 디렉토리는 CLI 에이전트들의 handoff 채널이다. 본 문서는 **역할·상태 머신·판정 원칙·게이트·INDEX 운영**을 갖는다. 각 턴의 수행 절차는 skill이 정본이고, 기계로 판정되는 규칙은 스크립트·훅이 갖는다.

| 목적 | 정본 |
|---|---|
| `plan.md` 설계 | [`.agents/skills/handoff-plan/`](../../.agents/skills/handoff-plan/) — `SKILL.md` + `plan.template.md` |
| 구현 턴 | [`.agents/skills/handoff-impl/SKILL.md`](../../.agents/skills/handoff-impl/SKILL.md) — 산출 surface는 `plan.template.md`의 `[구현자 기입]` |
| `verify.md` 검증 | [`.agents/skills/handoff-verify/`](../../.agents/skills/handoff-verify/) — `SKILL.md` + `verify.template.md` |
| handoff 지침·도구 개선 | [`.agents/skills/handoff-review/`](../../.agents/skills/handoff-review/) |
| 판정 값 | [`gate.mjs`](../../.agents/skills/handoff-verify/scripts/gate.mjs) — handoff 고유 게이트 |
| 커밋·보호 시험·보드 규칙 | [`check-handoff.mjs`](../../.agents/skills/handoff-verify/scripts/check-handoff.mjs) — `.githooks/commit-msg`와 [`handoff.yml`](../../.github/workflows/handoff.yml) |

skill 로더가 `.agents/skills`를 인식하지 못하는 도구(Codex·Gemini CLI·Antigravity)는 `SKILL.md`를 파일로 직접 읽는다. 파일조차 읽을 수 없는 환경이면 §단계별 최소 계약이 계약이다.

## 원칙 (2026-12-04 사용자 결정 — review round 63)

1. **판정 값은 도구 출력만 쓴다.** 시험·변이·시간 예산은 `gate.mjs`가, 커밋·보호 시험·보드 형식은 `check-handoff.mjs`가 판정한다. 손으로 채우는 점수 칸을 두지 않는다 — 같은 모델이 쓰고 다시 세면 사각이 같다.
2. **plan의 골격은 V-모델이다.** 왼쪽 설계(R·SD·AR·MD)마다 오른쪽 시험(AT·ST·IT·UT)을 설계 시점에 정한다. AT·ST·IT 시험은 설계 턴이 먼저 쓰고 구현자는 바꾸지 못한다(보호 시험). UT는 구현자가 쓴다.
3. **판정자는 독립이다.** verify는 구현한 대화가 아닌 새 세션에서 Claude·Gemini(Antigravity)·Codex 중 하나가 한다. 구현과 같은 에이전트면 다른 모델로 돌린다.
4. **생존 변이는 점점 견고해지는 과정이다.** 판정을 막는 변이 의무는 MD↔UT의 계약 핵심 자리 ∩ 이번 라운드 변경 줄이다. 라운드마다 발견한 핵심 생존 변이는 다음 라운드에 닫는다.
5. **크기 상한은 시간이다.** handoff 고유 게이트는 사용자 PC에서 10분(`budgetSeconds: 600`) 안에 끝나야 한다. 시험 범위와 시간 분배는 설계 단계에서 정한다 — 작업 분할은 설계의 일이고, verify에서 초과하면 설계 결함이다. 전체 CI(`ci.yml`)는 이 예산 밖의 GitHub Actions 체크다.
6. **실패 재발 방지는 자동 검사로만 인정한다.** review가 내는 조치는 시험·훅·스크립트·게이트 규칙·템플릿 필수 필드여야 한다. 문장만 고치는 조치는 사용자 결정 반영과 참조 정정에만 쓴다.

## 역할

| 주체 | 하는 일 | 산출물 |
|---|---|---|
| 설계자 — Claude | plan · 보호 시험(AT·ST·IT) · `gate.json` · 정정(Delta V) · 비기능 구현 | `plan.md`, `tests/`, `gate.json` |
| 구현자 — Codex · Gemini · Claude | 구현 · UT · 게이트 통과 | `app/**`, plan `[구현자 기입]` |
| 검증자 — 새 세션의 Claude · Gemini · Codex | 게이트 실행 · 체크리스트 리뷰 · 판정 | `verify.md`, plan `[검증자 기입]` |
| 사용자 | 제품 결정 · Open Question · 시각 품질 · 신규 의존성 · PR merge | — |

기능 구현은 구현 에이전트가 하고 어느 에이전트가 맡을지는 사용자가 정한다. 리팩토링·버그수정 같은 비기능 작업은 Claude가 plan을 만들어 직접 구현까지 한다 — 절차(plan → impl → verify)와 trailer는 같다. 에이전트들은 분리 환경이며 git 공유 브랜치가 메시지 버스다. 작업 전 pull, 작업 후 push가 기본이다.

## 진입 트리거

- **구현·작업 요청**(구현·수정·추가·리팩토링·버그수정)이면 INDEX에서 handoff를 찾고, 없으면 `max(번호)+1`로 만들어 `handoff-plan`부터 시작한다. 자료조사·설명·요약은 handoff가 필요 없다.
- **카브아웃**: 오타·주석·한두 줄 같은 trivial 변경과 handoff 인프라 자체의 메타 수정은 `Handoff: none`으로 직접 커밋한다. 애매하면 handoff를 만든다. `Handoff: none`은 검증 면제가 아니다 — 지침·도구의 실행 의미를 바꾸면 `handoff-review` Tier 1, 실행 의미 불변의 참조 정정이면 Tier 2를 한다(애매하면 Tier 1).

### handoff-review 트리거 — 사건 기준

| 트리거 | 정하는 곳 |
|---|---|
| **새어 나간 결함** — PASS(사람 실기 대기 포함) 뒤 그 handoff 범위의 결함이 사용자·CI·다른 handoff에서 발견됨 | 발견한 주체 |
| **회귀** — 게이트가 `회귀 — 잡히던 변이가 살아남음`을 냄(덮개가 약해졌다) | verify |
| verify 9회째 `CLOSED` | verify |
| 사용자 요청 · handoff 지침·도구(SKILL·template·script·AGENTS·훅·workflow) 자체 변경 | 사용자 · 변경하는 에이전트 |

정상 PASS·통상 FAIL마다 열지 않는다. 반복 실패·같은 실수·결정 drift는 Review Signals 사실로 남긴다.

## 상태 머신

```text
plan/DRAFT → plan/READY → impl/IN_PROGRESS → impl/IMPL_DONE → verify/PASS ── 종료
                                              ├ verify/FAIL ── 구현자가 고침 → 재검증
                                              ├ verify/RETURN_TO_PLAN ── 설계자가 정정 → plan/READY
                                              └ verify/CLOSED ── verify 9회째가 PASS가 아님 → 종료
```

| 상태 | 의미 | 다음 주체 |
|---|---|---|
| plan/DRAFT | 설계 중 | 설계자 |
| plan/READY | Product/UX · V · 보호 시험 · `gate.json` 확정 | 구현자 |
| impl/IN_PROGRESS | 구현 중 | 구현자 |
| impl/IMPL_DONE | 구현 + 게이트 통과, 검증 대기 | 검증자(새 세션) |
| verify/FAIL | 구현자가 고칠 `고침` 발견 | 구현자 |
| verify/RETURN_TO_PLAN | 설계자가 고칠 `고침` 발견(계약·보호 시험·시간 분배) | 설계자 |
| verify/PASS | 완료 | — |
| verify/CLOSED | 9회 상한 종료 — PASS가 아니다 | — |

- **설계 결함을 구현자에게 넘기지 않는다.** 구현자는 Decision·AC·V·보호 시험·`gate.json`을 고칠 수 없으므로 그대로 보내면 그 요구가 사라진다(0198 r4). 구현 중 먼저 발견하면 그 경로를 멈추고 **PLAN_GAP**으로 보고해 INDEX를 `plan/DRAFT`·다음 주체 설계자로 돌린다.
- **라운드** = plan(또는 정정) → impl → verify 한 주기. verify가 FAIL·RETURN_TO_PLAN으로 끝날 때만 +1이고 PASS면 종료한다. verify 없이 반복된 plan·impl 턴은 같은 라운드의 턴이며 impl 라벨은 `rN` → `rN.k`다. INDEX 라운드 칸 = 끝난 FAIL·RTP verify 수 + 1.
- **verify는 handoff당 9회가 상한**이다. 9회째가 PASS가 아니면 `CLOSED`로 종료하고 남은 `고침`을 `[검증자 기입] 종료 이관 목록`으로 모아 후보 표로 넘긴다.

## 판정 — 무엇이 막는가

| 발견 | 처리 | 결과 |
|---|---|---|
| **고침(구현자)** — 게이트가 낸 찾은 것(pair 실패 · 핵심 생존 변이 · 등록·직전 생존 변이 · 회귀 · 보호 시험 불일치), AC·ACTIVE Decision·Product/UX 위반 재현, CI 실패 | 다음 라운드에 구현자가 닫는다 | FAIL |
| **고침(설계자)** — 계약을 바꿔야만 고칠 수 있음: 보호 시험·AC가 틀림 · AC에 핵심 자리가 없음 · 시간 예산 초과 · plan 내부 모순 · verify 1·2회째에 찾은 설계 공백 | 설계자가 새 Delta V로 정정 | RETURN_TO_PLAN |
| **불필요(근거)** — 비핵심 자리 생존 변이 · plan 선언 경계 안 · 동치(확인 실행) · 범위 밖 · verify 3회째부터의 설계 공백 | 근거와 함께 기록. 설계 공백·범위 밖 결함은 INDEX `## 새 handoff 후보`에 | 막지 않음 |

- **확장 창**: plan이 열거하지 않은 공백(설계 공백)은 verify 1·2회째에만 막는다. verify 2회째 뒤의 설계 턴이 열거 원문을 늘릴 수 있는 마지막 턴이다(plan 동결) — 그 뒤 정정은 좌표·입력·경계로 닫고 새 메커니즘은 사용자 확인 뒤에만 넣는다. 사용자 요구 변경 ΔV의 새·바뀐 노드는 그 뒤 verify 2회 동안 창이 다시 열린다.
- 명시된 계약 위반은 시험 행이 빠졌어도 `고침(구현자)`이다. 결함을 설계 공백으로 낮추지 않는다.
- PASS = 게이트 PASS(예산 안) · head의 CI green · `고침` 0 · 검증 세션 독립 충족.

## V 추적 — 공통 어휘

| 설계 노드 | 검증 노드 | 범위 | 시험 작성 | 보호 |
|---|---|---|---|---|
| `R` Requirement | `AT` | 사용자가 관측하는 결과 · AC | 설계 턴(먼저) | 보호 |
| `SD` System Design | `ST` | 수명주기 · 상태 전이 | 설계 턴(먼저) | 보호 |
| `AR` Architecture | `IT` | 경계 · producer/consumer 계약 | 설계 턴(먼저) — 하네스는 구현자가 더해도 됨 | 보호 |
| `MD` Module Design | `UT` | 모듈 불변식 · 규칙 칸 | 구현자 | 아님 — 핵심 자리 변이가 충분성을 잰다 |

- 상속할 V가 없으면 **Baseline V**, 기존 V를 일부 바꾸면 **Delta V**(증분만). 노드는 `NEW`·`CHANGED`·`INHERITED`·`SUPERSEDED`, pair는 `REQUIRED`·`REGRESSION`·`NOT_REQUIRED`. 모든 `NEW`·`CHANGED` 노드는 같은 레벨 `REQUIRED` pair를, 변경 경로가 닿는 `INHERITED` 상위 노드는 `REGRESSION` pair를 갖는다. pair를 `SUPERSEDED`로 분해하면 그 pair가 들던 AC·시험이 어느 pair로 가는지 적는다.
- pair 판정은 `PASS`·`PAIR_FAIL`·`BLOCKED_BY:<root>`·`NOT_REQUIRED`이고 게이트의 pair 결과에서 나온다(UT → IT → ST → AT 순서).
- **§10 자리 목록**은 pair path에서 계약 값을 운반하는 줄이다. 술어는 불변식의 주어, 범위는 path가 지나는 소스 전체로 검색하고 `site_census.mjs`로 미분류 0을 보인다. 그중 **핵심 자리**는 값이 바뀌면 AC·ACTIVE Decision이 말하는 관측 결과가 바뀌는 자리로, 원문 인용과 몇 초 안에 끝나는 좁은 oracle을 `gate.json coreSites`에 적는다.
- 규칙 칸이 조건에 따라 다른 결과를 적으면 분기마다 그 분기로 가는 입력을 UT 입력 칸에 둔다. 입력 칸이 규칙 칸보다 좁으면 구현자가 규칙 칸을 따라 입력을 더한다.

## 게이트와 훅

| 무엇 | 명령(저장소 루트) | 언제 |
|---|---|---|
| handoff 고유 게이트 | `node .agents/skills/handoff-verify/scripts/gate.mjs <NNNN> --label <rN\|verifyN> [--verify] [--task T1]` | 구현 중 작업마다 · IMPL_DONE 전 전체 · verify |
| 설계 시점 실행 계획 | `node .agents/skills/handoff-verify/scripts/gate.mjs <NNNN> --dry-run` | 시간 분배 |
| 커밋 규칙 훅 | `git config core.hooksPath .githooks` (한 번) | 모든 커밋 |
| CI 재검사 | `.github/workflows/handoff.yml` | PR·main push |
| 우회 집계 | `node .agents/skills/handoff-verify/scripts/check-handoff.mjs --overrides` | review |

- 게이트는 고장을 한 번에 하나만 심는다(`mutate.mjs`) — 같은 트리에서 동시에 심으면 red가 어느 고장 때문인지 가를 수 없다. 병렬은 oracle 안의 테스트 병렬로만 얻는다.
- 훅을 꼭 넘어야 하면 trailer `Hook-Override: <사유>`를 쓴다. 보호 시험·보드 검사를 건너뛰고 CI가 센다.
- 전체 CI(`ci.yml`)는 게이트 밖이다. verify는 head의 GitHub Actions 결과를 보고, 확인할 수 없으면 `app/AGENTS.md`의 `ci.yml` 로컬 대응을 시간 예산 밖에서 돌려 기록한다.
- **app 명령의 정본은 `app/AGENTS.md`다** — better-sqlite3 ABI·egress 제약 때문에 `npm test` 대신 `node node_modules/vitest/vitest.mjs run <suite>`로 비-DB 스위트를 돌린다. 기존 실패를 기준선으로 나누려면 변경 전 실패 집합과 차집합이 ∅이고 원인이 환경(ABI·egress·다른 OS 전용·미설치 바이너리)이어야 한다. 이번 변경이 만진 파일의 저장소 규칙 가드 실패는 기준선이 아니다.

## 산출물 문장 규칙

적용: `plan.md` · `verify.md` · `[구현자 기입]` · INDEX 비고 · review 산출과 handoff 지침.

1. **판정을 첫 문장에 쓴다.** PASS/FAIL/RETURN_TO_PLAN · 유지/변경 · ✅/⚠️/❌를 먼저 적고 이유를 뒤에 붙인다.
2. **주장 한 줄에 관측 하나.** `파일:줄` · 검색 결과와 개수 · 테스트 이름 · 재현 명령 · 게이트 결과 파일 중 하나를 붙인다.
3. **길이 상한**: 표 한 칸 3줄 · 산문 한 문단 3문장 · INDEX 비고 5줄(훅이 센다). 이번 턴에 새로 쓰는 문장에 걸리고, 기존 문서를 형식만 맞추려 일괄 재작성하지 않는다.
4. **쓰지 않는 것**: 같은 사실의 요약 → 재서술 → 강조 · 교훈조 마무리 · 근거 없는 강조 볼드 · 장식 기호 목록 · 결론 없는 양쪽 서술.
5. **간결함은 증거를 줄이는 근거가 아니다.** 관측값·전수 개수·재현 명령·AC·자리 목록은 그대로 남긴다.

## INDEX.md 운영

`docs/handoff/INDEX.md`가 "지금 누구 차례인가"의 단일 진실원이다.

- 착수 전 자기 차례를 확인하고, 작업 후 상태·다음 주체·대상 커밋을 갱신한다.
- **다음 주체 칸에는 지금 차례인 주체 하나만 굵게 적는다**(훅이 검사) — 이후 순서는 비고에 둔다(0198 r6).
- **대상 커밋 좌표는 검증자가 기입한다.** 설계자·구현자는 `(rN 구현 — 검증자 기입)` 같은 자리표시자를 남긴다. 검증자는 `git cat-file -t`와 `git merge-base --is-ancestor <hash> origin/main`으로 확인한 해시만 적는다 — PR이 rebase 병합되면 PR 브랜치 해시는 main에 도착하지 않는다(0290 r3).
- PASS·CLOSED 행은 archive history로 옮긴다.
- 설계 공백(창 밖)·범위 밖 결함·CLOSED 종료 이관은 `## 새 handoff 후보` 표에 handoff별 1행으로 두고 상세는 verify.md에 둔다. 승격은 그 형태가 실제 코드에 나타났을 때나 사용자 요청일 때만 한다.

## 외부 리뷰는 verify를 대체하지 않는다

PR 리뷰·사용자가 붙여넣은 검토·다른 에이전트의 지적은 상태가 아니라 입력이다. 먼저 코드로 확인해 `[검증자 기입] 파생 이슈`로 옮기고, 재현되지 않으면 근거와 함께 기각한다. 그 피드백으로 재구현하면 같은 라운드의 impl 턴(`rN.k`)이 늘고 다음 주체는 여전히 검증자다. 외부 피드백만으로 PASS를 주지 않는다. 밀린 verify가 있는데 피드백이 또 오면 — 이번 산출물의 필수 gate가 red라는 보고면 묻지 않고 고치고, 새 결함·설계 의견이면 순서를 사용자에게 묻는다.

## 단계별 최소 계약 — skill을 읽을 수 없는 환경

1. **설계**: Decision Ledger를 보존하고 Product/UX를 먼저 고정한다. V pair마다 AT·ST·IT 보호 시험을 `docs/handoff/<slug>/tests/`에 쓰고 `gate.json`에 핵심 자리·시간 분배(10분 이내)를 적는다.
2. **구현**: 보호 시험 원본을 `gate.json`의 target에 그대로 복사하고 바꾸지 않는다. ACTIVE Decision·AC를 고치지 않는다 — 고쳐야 하면 설계자에게 돌린다. 작업마다 게이트를 돌려 PASS로 만들고, IMPL_DONE 전 전체 게이트와 lint·typecheck를 돈다. 테스트를 추가·수정했으면 `app/AGENTS.md`의 테스트 소스 규칙을 파일마다 지킨다. 구현 보고는 이번 턴에 재현한 관측(게이트 결과 파일)으로 쓴다.
3. **검증**: 새 세션에서 게이트를 `--verify`로 돌리고 head의 CI를 확인한 뒤 체크리스트로 리뷰한다. 구현 보고는 증거가 아니다.
4. **메타 리뷰**: 사건이 생겼을 때만 연다. 조치는 자동 검사로 만든다.

## 신규 템플릿 적용 경계 — 진행 중 handoff

- 새 구조(보호 시험 · `gate.json` · 새 verify)는 신규 handoff부터 적용한다. 진행 중 handoff는 **다음 verify부터** 새 규칙을 쓰고, 그 전에 설계 턴이 `gate.json`과 보호 시험·시간 분배를 더한다. 이미 쓴 plan·verify를 형식만 맞추려 다시 쓰지 않고, 제품 결정·설계 변경으로 실질적으로 다시 쓸 때만 새 구조로 올린다.
- 옛 발견 원장·F 점수(`review_metrics.py --judge`)는 읽기 전용 이력이다. 새 판정에 쓰지 않는다.
- 다른 주체가 진행 중인 턴(`impl/IN_PROGRESS`)은 건드리지 않는다 — 그 턴 뒤의 verify가 새 규칙으로 판정한다.

## 여러 턴의 사용자 결정

Decision Ledger는 결정 단위 + provenance의 정본이다. 최신 턴에 언급되지 않았다는 이유로 ACTIVE 결정을 버리지 않고, 사용자가 명시적으로 바꾸면 기존 결정을 SUPERSEDED 처리한다. 변경인지 보완인지 불명확하고 제품 결과가 달라지면 질문한다. 사용자 변심은 실패 패턴이 아니다.

## 충돌 최소화

- Claude → `docs/handoff/**`와 handoff skill 문서. 구현 에이전트 → `app/**` 기능 코드.
- `plan.md`는 공유하되 설계자는 상단 Part I/II, 구현자는 `[구현자 기입]`, 검증자는 `[검증자 기입]`만 고친다. 보호 시험 원본과 `gate.json`은 설계 커밋만 바꾼다(검증 커밋은 `gate.json`의 동치·좌표만) — 훅과 CI가 막는다.

## 커밋·git 규약

- 커밋: `<type>(<scope>): <한국어 메시지>`. trailer 정본은 root `AGENTS.md`와 `docs/git-template.md`이고 `check-handoff.mjs`가 허용값·역할 조합·파싱을 막는다.
- 설계 산출(plan 규범 행·보호 시험·`gate.json`)과 구현 산출을 한 커밋에 담지 않는다 — verify의 기준선 대조가 그 diff에 기댄다(0189 r1).
- push는 작업 브랜치로 한다. PR은 사용자가 요청할 때 만든다.

## 디렉토리 구조

```text
docs/handoff/
├── AGENTS.md · INDEX.md
└── <NNNN-slug>/
    ├── plan.md · verify.md · gate.json
    ├── tests/                     # 보호 시험 원본(AT·ST·IT) — 설계 커밋만 바꾼다
    └── evidence/gate/<label>.json · .md   # 게이트 결과 — 판정 값의 정본

.agents/skills/
├── handoff-plan/    SKILL.md · plan.template.md · references/failure-patterns.md(호환 링크)
├── handoff-impl/    SKILL.md
├── handoff-verify/  SKILL.md · verify.template.md · references/0157-case.md
│   └── scripts/     gate.mjs · mutate.mjs · term_mutants.mjs · site_census.mjs · check-handoff.mjs · scan-surface.sh · repeat_under_load.sh
└── handoff-review/  SKILL.md · scripts/(instruction_delta.py · review_metrics.py) · references/(failure-patterns · regression-coverage)
.githooks/commit-msg · .github/workflows/handoff.yml
```
