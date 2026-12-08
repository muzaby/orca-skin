---
name: handoff-verify
description: docs/handoff/ 의 verify.md를 작성할 때 쓴다. **구현이 끝나 보드가 `impl/IMPL_DONE`이고 다음 주체가 검증자면** 로드한다 — 외부 PR 리뷰는 verify가 아니다. 구현한 대화가 아닌 새 세션에서(Claude·Gemini·Codex, 구현과 같은 에이전트면 다른 모델) gate.mjs를 --verify로 돌려 판정 값을 얻고, head의 CI를 확인하고, 설계↔시험 대응·Product/UX·diff 실패 모드를 체크리스트로 리뷰해 고침/불필요로 가른 뒤 PASS·FAIL·RETURN_TO_PLAN·CLOSED를 낸다. 지침 개선은 handoff-review에 위임한다.
---

# handoff-verify — 이번 구현이 나가도 되는지 판정한다

검증은 "구현이 plan이 약속한 것을 하고, 그 약속이 시험으로 잠겨 있는가"를 판정한다. 판정 값은 게이트가 내고, 검증자는 게이트가 볼 수 없는 것 — 설계와 시험이 서로 맞는지, 제품 결과가 맞는지, diff가 어떻게 실패하는지 — 를 본다.

- **새 세션에서 한다.** 구현한 대화에서는 하지 않는다. Claude·Gemini(Antigravity)·Codex 중 하나이고, 구현과 같은 에이전트면 다른 모델로 돌린다 — 같은 모델은 자기 출력을 높게 본다. verify.md에는 모델 이름 대신 "다른 모델: 예/아니오"만 적는다.
- 구현 보고·코드 주석·이전 verify의 결론은 증거가 아니다. 이번 턴의 게이트 결과와 직접 읽은 것만 쓴다. 못 본 것은 못 봤다고 쓴다.

하지 않는 일: failure corpus를 고치거나 이 SKILL·plan을 고치지 않는다. 원인 분류와 지침 변경은 handoff-review의 몫이다.

## 먼저 읽을 것

1. `docs/handoff/AGENTS.md` — 원칙 · 판정 표 · 확장 창 · 게이트.
2. 대상 `plan.md` 전체와 `gate.json` · `tests/` · 구현 커밋 diff · 구현 전 plan.
3. [`verify.template.md`](verify.template.md) · 수정한 subtree의 `AGENTS.md`(`app/**`면 `app/AGENTS.md`).

## 순서

```text
0. 독립성 · 기준선 · 확장 창 고정
1. gate --verify
2. head의 CI
3. 체크리스트 리뷰 — 직접 읽는다
4. 발견을 고침/불필요로 가른다
5. 판정 · 기록 · INDEX · 커밋
```

## 0. 독립성과 기준선

- 세션 독립(새 세션 · 같은 에이전트면 다른 모델)을 메타에 적는다. 충족하지 못하면 판정하지 않는다.
- 구현 커밋이 바꾼 `plan.md` diff를 본다. 구현자가 AC·Decision·V를 자기 코드에 맞춰 완화했으면 원래 기준으로 판정한다(사용자 결정 변경이면 SUPERSEDED 근거를 확인).
- 보호 시험 원본·`gate.json`이 설계 커밋 밖에서 바뀌지 않았는지 본다(훅·CI가 막지만 `Hook-Override`가 있으면 그 사유를 읽는다 — `check-handoff.mjs --overrides`).
- 이번이 이 handoff의 verify 몇 회째인지, 사용자 요구 변경 ΔV로 창이 다시 열린 노드가 있는지 적는다(창은 1·2회째).

## 1. 게이트

```bash
node .agents/skills/handoff-verify/scripts/gate.mjs <NNNN> --label verifyN --verify
```

- 검증할 커밋의 깨끗한 트리에서 돌린다(작업 트리 변경이 있으면 게이트가 찾은 것으로 낸다).
- 결과 `evidence/gate/verifyN.json`·`.md`가 판정 값의 정본이다. 찾은 것(pair 실패 · 보호 시험 불일치 · oracle 기준 실패 · 핵심·등록·직전 생존 변이 · 회귀 · 예산 초과 · 원복 실패)은 그대로 발견 표로 옮긴다.
- 직전 verify 결과가 있으면 게이트가 그 head부터의 변경 줄만 새로 심고, 직전 red는 회귀로, 직전 핵심 생존은 해결 여부로 다시 돌린다 — 따로 재실행하지 않는다.
- `동치` 등록(`gate.json equivalents`)마다 근거를 읽고, 근거가 약하면 `고침(설계자)`로 돌린다.

## 2. CI

head의 GitHub Actions(`ci.yml`·`handoff.yml`) 결과를 본다. 볼 수 없으면 `app/AGENTS.md`의 `ci.yml` 로컬 대응을 돌린다 — 10분 예산 밖이다. 결과는 exit code가 아니라 관측한 수(테스트 파일·케이스·error·warning)로 적고 — 설정 오류로 아무것도 안 돌고 exit 0일 수 있다 — `lint --fix` 같은 명령이 트리를 바꾸면 검증 대상과 섞지 않으며 자기 명령의 잔여물은 정리한다. 실패를 기준선으로 나누려면 변경 전 실패 집합과 차집합 ∅ · 환경 원인 두 조건을 보인다. 이번 변경이 만진 파일의 규칙 가드 실패는 기준선이 아니다.

## 3. 체크리스트 리뷰 — 요약이 아니라 원문을 읽는다

| # | 확인 | 어떻게 |
|---|---|---|
| 1 | 각 pair의 시험이 그 레벨의 설계 문장을 실제로 검사하는가 | AT ↔ AC 동작 기준, ST ↔ 상태 전이, IT ↔ 경계 계약, UT ↔ 규칙 칸의 분기마다 입력 |
| 2 | 시험이 주장하는 production 경로에 들어가는가 | mock한 구성요소 · production 조립이 주입하는 의존성을 뺀 시험 · 동명 로컬 재구현은 배선을 잠그지 않는다 |
| 3 | AC마다 핵심 자리가 있고 원문 인용이 맞는가 | `gate.json coreSites.cite` ↔ AC·Decision |
| 4 | ACTIVE Decision과 Product/UX가 end-to-end로 성립하는가 | 시작점 → 진입점 → 계약·저장 → 소비자 → 성공·실패·취소. 표시 계약은 producer와 consumer 둘 다. 외부 SDK·port 문서·fixture는 실제 타입(shape)과 의미(semantics) 둘 다 |
| 5 | diff가 어떻게 실패하는가 | 지연 · 부분 실패 · 동시 호출 · 종료 중 · 오프라인 · 권한 거부 · false success · 실패 중 남는 상태 · 증상만 없앤 수정 · 캐시가 없앤 재검증 · 출력·요청 worst-case |
| 6 | 역방향 탐색 | `bash .agents/skills/handoff-verify/scripts/scan-surface.sh <base>..<head>`(`app/src` 후보만 준다 — 범위 밖 변경은 직접 본다) — 프로덕션 참조 0인 export · 테스트에만 있는 함수 · 형제 파일 비대칭 · 같은 규칙의 중복 구현 · 새 레지스트리 값의 기존 소비처([0157 사례](references/0157-case.md)) |
| 7 | 사람 실기로 넘기기 전에 시험 핸들을 찾았는가 | in-memory·test transport · fake 주입 · electron 비의존 조립. 남는 시각·실제 외부 환경만 사람에게 |
| 8 | 운영 산출물 | INDEX 상태·다음 주체 하나·대상 커밋 · `[구현자 기입]` 다섯 필드 · trailer 파싱(훅·CI 결과) · 바뀐 `AGENTS.md`의 위생(비밀·토큰·이메일·IP · 일회성 정보 · 부모↔자식 충돌 · 새 파일이면 `CLAUDE.md` stub) · 옮기거나 지운 reference·script의 소비처 |

## 4. 발견을 가른다

| 분류 | 조건 | 처리 |
|---|---|---|
| 고침(구현자) | 게이트의 찾은 것 · AC·Decision·Product/UX 위반을 실제 입력으로 재현 · CI 실패 | 다음 라운드에 구현자 |
| 고침(설계자) | 보호 시험·AC가 틀림 · AC에 핵심 자리 없음 · 예산 초과 · plan 내부 모순 · 약한 동치 근거 · **verify 1·2회째**의 설계 공백(plan이 열거하지 않은 잠금 공백) | 설계자가 Delta V로 |
| 불필요(근거) | 비핵심 자리 생존 변이 · 선언 경계 안 · 동치 확인 · 범위 밖 · **verify 3회째부터**의 설계 공백 | 근거와 함께 기록, 공백·범위 밖 결함은 후보 표 |

- 원문 인용이 되면 계약 위반, 재현이 되면 현재 결함, 둘 다 아니면 설계 공백이다. 근거 없이 올리지 않는다 — 근거 없는 승격이 라운드를 늘린다.
- 사용자 요구 변경 ΔV의 새·바뀐 노드는 그 뒤 verify 2회 동안 그 범위에서 창 안이다.

## 5. 판정과 기록

| 판정 | 조건 |
|---|---|
| PASS | 게이트 PASS(예산 안) · CI green · 고침 0 · 세션 독립 |
| FAIL | 고침(구현자)만 있음 |
| RETURN_TO_PLAN | 고침(설계자)가 하나라도 있음 — FAIL과 함께여도 설계자가 먼저다 |
| CLOSED | 이번이 9회째이고 PASS가 아님 — 남은 고침을 `[검증자 기입] 종료 이관 목록`으로 후보 표에 |

- `verify.md`(템플릿) · plan `[검증자 기입] 파생 이슈` · INDEX(상태 · 다음 주체 하나 · 라운드 · 대상 커밋 좌표 — `git cat-file -t`와 `git merge-base --is-ancestor <hash> origin/main`으로 확인한 해시만) · 후보 표를 갱신한다.
- **review 필요 여부**는 사건으로만 정한다: 게이트가 `회귀`를 냈거나, 이 handoff 범위의 새어 나간 결함을 보고받았거나, 9회째 CLOSED면 `필요 — <사건>`이고 그 밖은 `불필요`다. verify는 review를 부르지 않는다.
- 검증 커밋 trailer: `Agent: <자기>` · `Handoff: docs/handoff/<slug>/` · `Status: verified` · `Verified-By: <자기 에이전트>:pass|fail` · `Next-Action: codex|gemini|claude|none`(RETURN_TO_PLAN은 `fail` + 설계자). `gate.json`은 동치·좌표만 고칠 수 있다.
- PASS면 INDEX 행을 archive history로 옮긴다(사람 실기가 남으면 실기 뒤).

## 문서 문장 규칙

`docs/handoff/AGENTS.md §산출물 문장 규칙`. 판정 먼저, 표 한 칸 3줄. 이전 라운드 판정은 그 자리에 두고 재서술하지 않는다. 줄이는 것은 서술이고 게이트 결과·재현 명령·못 본 것은 줄이지 않는다.
