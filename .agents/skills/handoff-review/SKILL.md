---
name: handoff-review
description: handoff 지침·도구(plan·impl·verify·review SKILL·template·script·AGENTS·훅·workflow) **자체**를 진단하거나 고칠 때 쓴다 — 특정 구현을 다시 검사하는 스킬이 아니다. 사건이 생겼을 때 로드한다 — PASS 뒤 새어 나간 결함, 게이트의 회귀(잡히던 변이가 살아남음), verify 9회째 CLOSED, 사용자의 지침 개선 요청, 지침·도구를 바꾸는 메타 수정(이미 고치는 중이어도). 원인을 A~F로 가르고, 재발 방지는 시험·훅·스크립트·게이트 규칙으로 만들며, 바꾼 지침이 과거 방어를 잃지 않았음을 회귀 검증한다.
---

# handoff-review — 지침과 도구를 고치고, 아무것도 잃지 않았음을 보인다

plan·impl·verify는 작업을 수행하고, review는 그 수행을 정하는 지침·도구를 고친다. **재발 방지는 자동 검사로만 인정한다** — 사람 행동을 바꾸려는 문장보다 시스템을 바꾸는 쪽이 신뢰성이 높고(Google SRE postmortem), 같은 모델이 문장을 쓰고 다시 읽으면 사각이 같다. 문장만 고치는 변경은 사용자 결정 반영(D)과 참조 정정(Tier 2)에 쓴다.

| 문서 | 정본인 것 |
|---|---|
| plan·impl·verify `SKILL.md` · templates | 각 턴이 지금 따르는 규칙 |
| `docs/handoff/AGENTS.md` | 역할·상태 머신·판정·게이트·INDEX 운영 |
| `handoff-verify/scripts/gate.mjs` · `check-handoff.mjs` | 판정 값 · 커밋·보호 시험·보드 규칙 |
| [`references/failure-patterns.md`](references/failure-patterns.md) | historical corpus 진입점 — 실행 지침이 아니다 |
| [`references/regression-coverage.md`](references/regression-coverage.md) | review 라운드 기록 |
| [`scripts/instruction_delta.py`](scripts/instruction_delta.py) | 6-A 후보 줄 추출 |

## 언제 하는가

트리거는 `docs/handoff/AGENTS.md §handoff-review 트리거`가 정본이다 — 새어 나간 결함 · 게이트 회귀 · 9회째 CLOSED · 사용자 요청 · 지침·도구 자체 변경. 정상 PASS·통상 FAIL마다 하지 않는다.

## 절차

```text
0. 모드와 근거        DIAGNOSE_ONLY / APPLY
1. 증거               게이트 결과 · trailer · CI · 사건 기록 · 변경 전 지침
2. 원인 분류          A~F
3. 방어 지점          막았어야 할 지침·도구를 찾는다
4. 조치               자동 검사 우선 · 교체·통합
5. 책임 경계
6. 회귀 검증          Tier → 6-A → 6-B → 6-C
7. 기록
8. 전환               판정 의미가 바뀌었으면 발동 handoff 정정
9. decision drift · 커밋 · 종료 보고
```

## 0. 실행 모드

| 모드 | 언제 | 하는 일 |
|---|---|---|
| `DIAGNOSE_ONLY` | 사용자가 검토·진단·수정안만 요청 | 파일을 바꾸지 않는다. 발견·근거·분류와 수정안 또는 유지 판단을 보고한다 |
| `APPLY` | 사용자가 수정·적용·진행을 명시 | 바꾸면 그 Tier의 회귀 검증·기록·전환·커밋·push까지 한다 |

모드의 근거가 된 사용자 문장을 기록한다. 진단 요청을 수정 승인으로 읽지 않고, APPLY 중에도 분석 범위 밖의 제품·코드 변경으로 넓히지 않는다.

## 1. 증거

- 발동 사건의 원자료: 게이트 결과(`evidence/gate/*.json` — 찾은 것·회귀·예산), verify.md, 구현 diff, CI 결과, 사용자 보고, `check-handoff.mjs --overrides`(우회 사유).
- **변경 전 지침도 1급 증거다.** `git diff <before>..<after>`로 삭제·이동·대체된 문장을 먼저 뽑는다(6-A 도구).
- 추세는 도구 출력으로 본다: handoff별 라운드 수·판정 순서(`review_metrics.py` 회차 표 — 옛 F·`--judge`는 round 63 전 이력용), 게이트 PASS율·회귀 수, 새어 나간 결함 수, Hook-Override 수. 증감만으로 원인을 귀속하지 않고 원문으로 확인한다.

## 2. 원인 분류

| 분류 | 판정 | 기본 조치 |
|---|---|---|
| A. Instruction gap | 필요한 행동이 지침·도구에 없거나, 있어도 정상 수행만으로 막을 수 없음 | 자동 검사 추가 · 지침 교체 |
| B. Execution failure | 명확한 지침·도구를 정상 수행했으면 막았음 | 같은 규칙을 문장으로 더하지 않는다 — 스크립트·필수 필드·실행 순서로 옮길지만 본다 |
| C. Communication mismatch | 두 해석이 합리적이고 사용자 의도가 특정되지 않음 | 질의 발동 조건 보완 |
| D. User decision change | 사용자가 의도적으로 결정을 바꿈 | 실패로 학습하지 않음. supersede만 |
| E. Environment limitation | 필요한 증거·실행 환경이 실제로 없음 | 검증 경계·사람 책임 명확화, 도구 이식 |
| F. Implementation defect | 지침은 충분하고 구현만 잘못됨 | 지침 변경 금지. 게이트가 잡는지 확인 |

- 사용자가 이미 정했는데 뒤 턴에 다른 안을 택했으면 B, 처음부터 선택지가 여럿인데 확인 없이 택했으면 C, 사용자가 바꿨으면 D다.
- **같은 지침의 B가 두 번째면 도구로 옮긴다**(round 49: 운반 줄 분류 → `site_census.mjs`). 이전 사례·당시 문장·해야 했던 행동·이번 증거를 잇지 못하면 귀속을 보류한다.

## 3. 방어 지점

A·B·C·E마다: 이 실패를 막으려던 지침·도구가 있는가 → 어디인가 → 정상 수행해도 실패할 수 있는가(A) → 수행만 빠졌는가(B) → 없으면 가장 일반적인 형태로 어디에 넣을지 정한다.

판정 규약을 건드리면 함께 감사한다: 트리거·owner·상태가 plan/impl/verify 사이에서 하나의 lifecycle인가 · 게이트의 찾은 것이 고침(구현자)·고침(설계자)·불필요로 일관되게 가는가 · 확장 창·plan 동결·9회 상한이 모든 문서에서 같은가 · 진행 중 plan을 형식 migration 없이 읽을 수 있는가.

## 4. 조치

| 순서 | 조치 |
|---|---|
| 1 | 게이트 규칙·`check-handoff.mjs` 검사·훅·템플릿 필수 필드로 막는다 |
| 2 | 기존 지침을 더 일반적인 규칙으로 교체·통합한다 |
| 3 | 새 causal class일 때만 새 문장을 더한다 — 규칙 한 문장 + 이유 · 조건이 셋 이상 갈리면 판정 표 · 굵게는 놓치면 깨지는 규칙에만 · 체크리스트 항목은 본문 규칙에 매핑. 사례 서사는 corpus에 두고 사례 ID를 실행 규칙으로 만들지 않는다 |

**핵심 지침 5개(plan·impl·verify·review SKILL과 `docs/handoff/AGENTS.md`)의 바이트 합을 늘리지 않는다.** 늘어나면 같은 라운드에서 통합으로 상쇄하거나 이유를 기록에 적는다 — 지시가 많을수록 준수율이 떨어진다(IFScale).

도구를 바꾸면 그 도구의 시험(`*.test.mjs`·`test_review_scripts.py`)을 함께 고치고 Linux(CI)·Windows(사용자 PC) 양쪽에서 돈다.

## 5. 책임 경계

| skill | 남기는 책임 |
|---|---|
| handoff-plan | 요구 비판 · Ledger · Product/UX · V · 보호 시험 · 핵심 자리 · 시간 분배 · 설계 공백 채택/경계 |
| handoff-impl | 계약 수행 · UT · 게이트 통과 · 구현 중에만 보이는 결함 · 불변식 전수 적용 · plan 되먹임 |
| handoff-verify | 독립 세션 · 게이트 판정 · 설계↔시험 대응 · Product/UX · diff 실패 모드 · 발견 분류 |
| handoff-review | 원인 분류 · 지침·도구 수정 · corpus 유지 · 회귀 검증 · 전환 |

## 6. 회귀 검증 — 변경 의미에 비례한다

| Tier | 해당 | 수행 |
|---|---|---|
| 1 Full | 트리거·owner · 명령·gate·실패 의미 · 판정·확장 창 · 필수 필드·lifecycle · 도구의 판정 동작 · 그 밖의 normative behavior | 6-A + 6-B + 6-C |
| 2 Referential | 실행 의미 불변 · 참조·링크·오타만 | 영향 받은 6-A + 6-C, 6-B 생략 이유 기록 |

**애매하면 Tier 1이다.** 세 축은 서로를 대신하지 않는다.

### 6-A. Operational Instruction Delta

변경 전 지침·도구의 실행 가능한 책임(trigger · owner · command · evidence · 사람/에이전트 책임 · INDEX·commit·hygiene 절차 · reference/script 연결)을 전수 추출해 판정한다.

```bash
python3 .agents/skills/handoff-review/scripts/instruction_delta.py --base <변경 전> [--head <변경 후>] --prose \
  --pool docs/handoff/AGENTS.md <바꾼 지침 파일들>
```

| 판정 | 완료 조건 |
|---|---|
| KEEP | 의미·발동 조건이 약화되지 않음 |
| MOVE | 새 위치(지침·스크립트·훅)와 소비 경로를 적음 |
| REPLACE | 구 규칙이 막던 실패를 새 규칙·도구도 막음 |
| DELETE | 더 이상 필요 없는 근거(사용자 결정 등) |

**설명 없이 사라진 항목은 regression이다.** 규칙을 스크립트로 옮겼으면 그 스크립트의 시험 이름을 MOVE 근거로 적는다. reference·script를 옮기면 old path inbound reference `N`과 의미 target `M`을 세어 새 target에서 M/M을 보인다. 후보 0은 회귀 0이 아니다 — 작은 수정은 `git diff --word-diff`로 지운 단어를 본다.

### 6-B. Historical Failure Regression

Tier 1에서 6-A 뒤에 corpus의 모든 `## P<number>`를 읽는다.

1. `instruction_delta.py --base <변경 전> --pset .agents/skills/handoff-review/references/failure-patterns.corpus.md`로 P 집합 변화를 본다.
2. 패턴마다 교훈 한 문장 · 변경 전·후 방어 지점 · `COVERED / PARTIAL / GAP / OBSOLETE`. `COVERED`는 실패 전에 발동하는 실행 가능한 절차·도구여야 한다.
3. 변경 전 COVERED가 PARTIAL·GAP이 되면 회귀 실패다 — 고치거나 근거를 남긴다.
4. 판정 규약을 바꾸면 실제 handoff anchor를 새 상태 머신으로 다시 판정해 거짓 PASS·FAIL inflation·다음 주체 없는 상태가 0인지 보이고, 새 전이(창 경계 · 창 안 사용자 요구 변경 · 외부 피드백 · 9회째 CLOSED · 예산 초과 · 보호 시험 수정 필요)를 시나리오로 재생한다.

### 6-C. Cross-document Consistency

root `AGENTS.md` ↔ `docs/handoff/AGENTS.md` ↔ 네 SKILL(frontmatter description 포함) ↔ templates ↔ scripts·훅·workflow ↔ 수정 subtree `AGENTS.md`·`ci.yml`을 대조한다.

- 같은 행위를 다른 owner에게 맡기거나, 한 문서는 금지하고 다른 문서는 요구하지 않는가.
- 어휘(Baseline/Delta V · 노드·pair 상태 · 고침/불필요 · FAIL/RETURN_TO_PLAN/CLOSED · 확장 창·동결 · 9회 상한 · 시간 예산 · 보호 시험 · 핵심 자리)의 의미가 같은가.
- 문서가 적은 규칙과 `check-handoff.mjs`·`gate.mjs`의 실제 판정이 같은가 — 문서만 바꾸고 도구를 두거나 그 반대면 충돌이다.
- template 명령이 하위 `AGENTS.md`의 ABI·egress 안전 규칙과 충돌하지 않는가. `AGENTS.md`를 바꿨으면 root 위생 규칙(비밀·일회성 정보 금지)과 `CLAUDE.md` stub을 확인한다.

## 7. 기록

- `regression-coverage.md` 끝에 `# review round K — <대상>(<발동>): <요약>`: 발동·모드 · 분류 표 · 조치(도구·지침) · Tier · 6-A(기준 commit · 후보 수 · 판정) · 6-B(P 수 · 분포 · 바뀐 P · replay) · 6-C · 효과 지표 · 남은 한계.
- corpus에는 새 causal class나 새 도구의 대표 증거일 때만 더한다. 규칙이 바뀌어 기존 P의 방어가 달라지면 P 끝에 개정 메모를 단다(본문은 당시 증거라 고치지 않는다).
- 효과 지표: 앞 라운드 변경마다 적용 기회가 있었는지 먼저 보고 `적용 기회 없음 / 앞 단계에서 검출 / 같은 단계에서 재발 / 증거 부족`. 게이트 PASS율·회귀 수·새어 나간 결함 수·핵심 지침 bytes 전후를 함께 적는다.
- 압축 대상은 서술이다. Tier 판정 · 세 축 결과 · inbound `N`/semantic `M/M` · P 전수 판정은 줄이지 않는다.
- 별도 `roundN-review.md`는 사용자가 감사·원문 보존을 요구했거나 보존 사유와 출처를 첫머리에 적을 때만, 동시에 1개만 둔다.

## 8. 전환

판정 의미가 바뀌어 발동 handoff의 마지막 판정이나 다음 주체가 달라지면 그 `verify.md` 끝에 `# rN 판정 정정 — review round K (날짜)`를 더한다. verify 횟수·라운드를 바꾸지 않고, 이미 있는 발견의 재분류와 그 확인 실행까지만 하며(사후에 안 사실을 발동 근거로 소급하지 않는다), 정정으로 PASS를 주지 않는다(막는 발견이 0이면 `PASS 후보` · INDEX `impl/IMPL_DONE`). review 커밋과 분리한 검증 커밋이다. 다른 주체가 진행 중인 턴과 `verify/CLOSED`는 건드리지 않고, 그 밖의 진행 중 handoff는 다음 verify부터 새 규칙을 쓴다.

## 9. Decision drift · 커밋 · 종료 보고

- drift: `사용자 결정 → 당시 Ledger → 후속 턴 → 최종 Product/UX → AC` 순으로 추적해 B(사라짐)·D(사용자 변경)·C(질문 없이 진행)를 가른다.
- review 커밋: `docs(handoff-review): round K — <요약>` · `Agent: claude` · `Handoff: none` · `Status: designed`(훅이 파싱을 검사).
- 종료 보고: 모드와 근거 · 사건별 답 · 원인과 조치(도구·지침) · Tier · 6-A 후보 수와 판정 · 6-B 분포·replay · 6-C · 전환 · 효과 지표 · 남은 한계.
