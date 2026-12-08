# Handoff failure patterns — historical regression corpus 진입점

이 파일은 **실행 지침집이 아니다.** 현재 handoff 실행 규칙의 정본은 다음이다.

- 설계: `../../handoff-plan/SKILL.md`
- 구현: `../../handoff-impl/SKILL.md`
- 검증: `../../handoff-verify/SKILL.md`
- 지침 자체 개선: `../SKILL.md`
- 협업/상태 머신: `../../../../docs/handoff/AGENTS.md`

과거 실패의 원문과 `P<number>` 사례 본문은 [`failure-patterns.corpus.md`](failure-patterns.corpus.md)에 보존한다. 그 corpus는 **historical evidence**이며 현재 실행 규칙의 SSOT가 아니다. 과거 handoff가 특정 P를 “SSOT”로 지칭해도 이는 당시 구조의 기록이고, 현재 정본은 위 SKILL/AGENTS다.

기존 `handoff-plan/references/failure-patterns.md` 경로는 과거 P/라인 인용의 호환성을 위해 historical corpus로 직접 연결될 수 있다. 따라서 corpus 자체 헤더도 현재 규칙이 아니라 historical evidence임을 명시한다.

## 사용 규칙

- 정상 `handoff-plan` / `handoff-impl` / `handoff-verify`는 이 corpus를 매번 읽거나 직접 갱신하지 않는다.
- `handoff-review`가 normative SKILL/template/AGENTS 지침을 변경하는 Tier 1에서는 **Historical Failure Regression** 단계에서 현재 모든 `## P<number>`를 전수 대조한다.
- 실행 의미가 불변인 Tier 2 referential/mechanical correction은 Historical 전수를 생략할 수 있지만 affected Operational Delta + Cross-document Consistency와 생략 근거는 남긴다.
- 새 실패가 나왔다고 사례부터 추가하지 않는다. 먼저 instruction gap / execution failure / communication mismatch / user decision change / evidence limitation / implementation defect를 분류하고, **지침 자체를 바꿔야 하는지** 판단한다.
- 새로운 causal class 또는 새 지침의 대표 evidence일 때만 corpus 추가를 검토한다. 같은 원인의 반복은 사례만 계속 늘리지 않는다.
- corpus를 수정해 normative defense에 영향을 주면 같은 review에서 필요한 regression tier를 다시 적용한다. **애매하면 Tier 1**이다.

## 지침 리팩터링 주의

> round 50(2026-11-25): `docs/handoff/AGENTS.md §단계별 절차 3`(검증)을 verify SKILL 참조로 줄였다. P의 `현재 방어`에 적힌 "§단계별 절차 3"은 verify SKILL의 같은 규칙(§0·§4·§6·§8·§9·§11)으로 읽는다 — 규칙은 그대로이고 사본만 없앴다.

> round 57(2026-12-02): 같은 문서 §단계별 절차 2의 sweep·§10 강제 지점 bullet을 같은 파일 §고장 내 보기 ⑦·§공통 V 포인터로 줄였다. P의 `현재 방어`에 적힌 "§단계별 절차 2"의 그 두 규칙은 가리키는 절에서 읽는다.

과거 P corpus만으로는 기존 운영지침의 삭제나 reference의 의미 손실을 검출할 수 없다. `../SKILL.md`의 regression tier와 세 축 정의를 따른다.

1. Operational Instruction Delta — 기존 책임/명령/게이트의 KEEP·MOVE·REPLACE·DELETE 승계와 inbound semantic expectation 확인. 후보 줄은 `../scripts/instruction_delta.py`로 뽑되 이 corpus를 대조 pool에 넣지 않는다 — corpus의 `→ 규칙.` 문장이 지침에서 지운 규칙을 가린다.
2. Historical Failure Regression — Tier 1에서 먼저 `../scripts/instruction_delta.py --pset`으로 변경 전후 P 집합(삭제·추가·중복·번호 변경)을 대조하고, 이 corpus의 P 패턴을 전수 대조.
3. Cross-document Consistency — root/handoff AGENTS, SKILL, template, references/scripts, 하위 AGENTS/관련 CI 간 충돌 및 reference semantic integrity 검사.

> round 63(2026-12-04, 사용자 결정): 판정 구조를 바꿨다 — 판정 값은 `gate.mjs`, 커밋·보호 시험·보드 규칙은 `check-handoff.mjs`(훅·CI)가 갖고, 하한 ①~⑦·열거 sweep·발견 원장(F)·`--judge`·verify 진행 커밋은 폐지됐다. P의 `현재 방어`에 적힌 그 항목들은 regression-coverage.md round 63의 6-B 표가 새 방어(게이트 단계·훅 검사·SKILL 절)로 대응시킨다.
