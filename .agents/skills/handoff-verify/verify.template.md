# Verify — <slug>

> `docs/handoff/<NNNN-slug>/verify.md`에 회차마다 절을 더한다. 절차 정본은 [`SKILL.md`](SKILL.md),
> 판정 표·확장 창은 [`docs/handoff/AGENTS.md`](../../../docs/handoff/AGENTS.md). 판정 값은 게이트 결과 파일이 정본이다.
> 문장은 §산출물 문장 규칙 — 판정 먼저, 표 한 칸 3줄. 이전 회차 절은 그대로 두고 재서술하지 않는다.

## 판정 — verify N회째: **PASS / FAIL / RETURN_TO_PLAN / CLOSED**

<한 문장: 판정과 막는 발견 수(고침 구현자 N · 설계자 M) · 다음 주체.>

| 항목 | 값 |
|---|---|
| 검증 세션 | 새 세션 · 에이전트 `claude / gemini / codex` · 구현 턴과 같은 에이전트면 다른 모델: 예 / 아니오(판정하지 않음) |
| 대상 | 구현 커밋 `…`(rN) · 설계 `…` · 검증한 head `…` |
| 확장 창 | verify N회째 — 창 안(1·2회째) / 창 밖 · 사용자 요구 변경 ΔV로 다시 열린 노드: 없음 / … |
| 기준선 | 구현 커밋이 바꾼 plan 규범 행: 없음 / … → 원래 기준으로 판정 · 보호 시험·`gate.json` 설계 커밋 밖 변경: 없음 / Hook-Override 사유 … |
| 게이트 | `evidence/gate/verifyN.md` — **PASS / FAIL** · 경과 … s / 600 s · 보호 시험 a/b · pair c/d · 변이 e(red f · green g) |
| CI | head의 GitHub Actions `ci.yml` · `handoff.yml`: 통과 / 실패(목록) / 볼 수 없음 → 로컬 대응 결과(테스트 N파일·M케이스 · error·warning) |
| review 필요 | 불필요 / 필요 — 회귀(게이트) · 새어 나간 결함 · 9회째 CLOSED |

### 체크리스트

| # | 확인 | 결과 · 근거(파일:줄 · 시험 이름 · 명령) |
|---|---|---|
| 1 | 각 pair의 시험이 그 레벨의 설계 문장을 검사한다(AT↔AC · ST↔상태 전이 · IT↔경계 계약 · UT↔규칙 칸 분기) | … |
| 2 | 시험이 production 경로에 들어간다(mock·주입 의존성 제거·동명 재구현 없음) | … |
| 3 | AC마다 핵심 자리가 있고 인용이 맞다 · 동치 근거가 충분하다 | … |
| 4 | ACTIVE Decision · Product/UX end-to-end(producer·consumer) | … |
| 5 | diff 실패 모드(지연·부분 실패·동시·종료·오프라인·권한·false success·남는 상태·증상만 수정·캐시·worst-case) | … |
| 6 | 역방향 탐색(`scan-surface.sh`) — 미배선 export · 테스트 전용 함수 · 형제 비대칭 · 중복 규칙 · 새 레지스트리 소비처 | … |
| 7 | 사람 실기 경계 — 시험 핸들을 찾은 뒤 남은 시각·외부 환경만 | … |
| 8 | 운영 산출물 — INDEX · `[구현자 기입]` 다섯 필드 · trailer · 바뀐 `AGENTS.md` 위생 | … |

### 발견

| ID | 발견 | 출처(게이트 찾은 것 · AC · Decision · pair) | 처리 | 근거 |
|---|---|---|---|---|
| D1 | … | `verifyN.json` — 핵심 생존 변이 `TM-…` / AC… | 고침(구현자) / 고침(설계자) / 불필요 | 원문 인용 · 재현 명령 · 경계 문장 · 동치 확인 실행 |

> 고침(설계자)가 하나라도 있으면 RETURN_TO_PLAN. verify 3회째부터의 설계 공백과 범위 밖 결함은 불필요로 두고 INDEX `## 새 handoff 후보`에 올린다.

### 사람 vs 에이전트

- 사람 실기로 남긴 것과 그 이유: 없음 / …

### 갱신한 곳

- plan `[검증자 기입] 파생 이슈`: …
- INDEX: 상태 · 다음 주체 · 라운드 · 대상 커밋 좌표(`git cat-file -t` · `git merge-base --is-ancestor <hash> origin/main`으로 확인)
- 후보 표: 없음 / …

<CLOSED면: `### [검증자 기입] 종료 이관 목록` — 남은 고침을 후보 표로.>
