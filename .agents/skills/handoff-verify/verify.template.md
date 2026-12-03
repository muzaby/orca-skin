# Verify — <slug>

> `docs/handoff/<NNNN-slug>/verify.md`로 복사해 작성한다.
> 검증 절차는 [`SKILL.md`](SKILL.md), 협업/상태 머신은 [`docs/handoff/AGENTS.md`](../../../docs/handoff/AGENTS.md).
> **문장은 [`§산출물 문장 규칙`](../../../docs/handoff/AGENTS.md)을 따른다** — 판정 먼저, 주장 한 줄에 관측 하나,
> 표 한 칸 3줄. 이전 라운드 판정은 보존하되 재서술하지 않는다.

## 메타

| 항목 | 값 |
|---|---|
| slug | `<NNNN-slug>` |
| 검증자 | Claude Code |
| 일자 | YYYY-MM-DD |
| 대상 커밋/range | `<base>..<head>` |
| 구현 전 plan 기준 | `<commit>` |
| V mode / 유효 V | `Baseline V: V1` / `<기준 V> + ΔV1…ΔV<N>` |
| 검증 기준 plan revision | `<plan commit>:V1` / `<plan commit>:ΔV<N>` |
| 라운드 | N |
| 상태 | PASS / FAIL / RETURN_TO_PLAN / CLOSED |
| 확장 창 | verify N회째 — 창 안(1·2회째) / 창 밖 · 창이 다시 열린 노드(사용자 요구 변경 ΔV): 없음 / … |
| 독립 축(⑥) | 축 이름·시도 수 — 구현 주체와 무관하게 최소 1개. 만들 수 없었으면 그 사실(PASS 불가) |
| 열거 sweep(⑦) | 범위(1회째 전수 / diff 범위 + 직전 실패 + 앞 verify 전수 잔여) · 항목 N · 못 잡음 M · 남긴 전수 잔여: 0 / 항목 목록(0이 아니면 판정을 쓰지 않고 같은 verify를 다음 턴에 잇는다 · 환경에서 돌 수 없는 항목만 이유와 함께 남기며 그러면 PASS 불가) |
| 발견 분류 | 이행 a · 현재 b · 확장 c(막음 c1 / 후보 표 c2) · 경계 d · 비귀속 e |
| 리뷰 필요 여부 | 필수 / 불필요 — `review_metrics.py --judge` 출력(§14, 판정과 별개) |
| 구현 주체·문맥 | 기록만 — 판정에 쓰지 않는다 · 설계자 = 검증자면 plan validity가 자기 설계 감사임을 적는다 |

## 0. 기준선 / plan 변경 확인

- 구현 커밋이 `plan.md`를 변경했는가: …
- **기준선이 diff로 성립하는가**: 예(`<plan 커밋>`) / **아니오 — 설계와 산출이 한 커밋** → 아래 항목은 "확인 불가"로 적고 채점 기준 원문을 인용해 고정
- Decision Ledger 변경: 없음 / 사용자 승인된 SUPERSEDE / **무단 변경 의심**
- Product/UX Contract 변경: …
- AC 변경: …
- V node/pair·requiredness·§10·oracle 변경: …
- 채점에 사용할 원 기준: …
- 창 밖 ΔV의 새 열거 항목과 출처(현재 결함 · plan 내부 정합 · 사용자 결정): 해당 없음 / … — 출처 없는 항목은 판정에 쓰지 않고 후보 표로 · 새 메커니즘의 사용자 확인: 해당 없음 / D-… / 없음(Review Signals) · 그 ΔV가 처음 쓴 분기·항의 ⑦ 잠금 공백은 확장

### Plan validity

| 검사 | 판정 | 근거 |
|---|---|---|
| Baseline V / Delta V mode·상속 기준 | 유효 / PLAN_GAP | … |
| NEW/CHANGED node ↔ 같은 레벨 REQUIRED pair | 유효 / PLAN_GAP | … |
| 영향받은 INHERITED ↔ REGRESSION pair | 유효 / PLAN_GAP | … |
| pair별 path·§10 자리 목록(기록된 검색의 `site_census.mjs` 미분류 0 · 술어 = 주어 · 범위 = path 파일 전부)·직접 oracle | 유효 / 목록 미고정 / PLAN_GAP | … |
| 필요한 pair의 선택적 적대 증거·선택 이유 | 유효 / PLAN_GAP | … |
| `SUPERSEDED` pair의 AC·적대 증거 이관 | 유효 / 해당 없음 / PLAN_GAP | … |
| 현재 변경 산출물의 운영 gate·범위 | 유효 / PLAN_GAP | … |

- V 도입 전 plan이면 읽기 전용 합성 매핑: 해당 없음 / `AC·§10·path → VP-L…`; 형식만을 이유로 migration하지 않음
- root PLAN_GAP과 영향 pair: 없음 / …

## 1. Product & UX / ACTIVE Decision 요약

| Decision / 요구 | 기대 결과 | 실제 production path |
|---|---|---|
| D-… | … | entry → … → consumer |

### end-to-end 흐름

```text
사용자/시스템 시작점
  → main/feature
  → contract/state/store
  → consumer/UI/tool/external output
  → 성공/실패/취소 결과
```

## 2. 구현 결과 비판적 검토 — AC 전에

| 질문 | 판정 | 근거/후속 |
|---|---|---|
| 실환경 실패 방식 | … | … |
| false success 가능성 | … | … |
| partial failure/rollback | … | … |
| Product/UX의 A가 아닌 다른 B를 구현했는가 | … | … |
| 증상만 제거하고 상태 변화가 남았는가 | … | … |
| 최적화가 잃은 재검증/취소/만료 관측 | … | … |
| 출력/요청 worst-case 상한 | … | … |

## 3. 역방향 탐색

```bash
bash .agents/skills/handoff-verify/scripts/scan-surface.sh <base>..<head>
```

| 후보 | 판정 | 귀속 / 근거 |
|---|---|---|
| 미사용 export | 정상 / 미배선 | VP-… / Decision·AC·§10 / 비귀속 — … |
| 테스트 전용 참조 | 정상 / 죽은 코드 | … |
| 형제 정책 비대칭 | 의도 / 결함 | … |
| 신규 등록값의 기존 소비처 영향 | 무영향 / 회귀 | … |
| producer ↔ consumer 파생 불일치 | … | … |
| 동일 규칙 중복 구현 | SSOT 유지 / drift | … |

> 대표 evidence: `references/0157-case.md` — 형제 정책 비대칭, test-only symbol, false success, “electron이라 테스트 불가” 오판.

## 4. 기존 테스트 / semantic 검증 확인

- plan이 인용한 기존 테스트 케이스 실제 존재: …
- 핵심 입력/분기가 실제 실행됨: …
- structural proxy만으로 semantic 목표를 통과시킨 AC: 없음 / …
- **선택된 적대 증거 재측정** — pair가 등록한 변이 / 닫는 이슈의 인용 변이 / 새 구조·전수·배선 oracle 민감도: N건 중 검출 M · 미검출 K · 일반 hunk 자동 확장 0
- **자리 미지정 등록 변이** — 해당 없음 / 변이 X → pair path 자리 N곳 전부 심음(자리별 red/green)
- **직전 `못 잡음`·`동치` 재실행(③)** — 후보 표·`경계` 행 제외: N행 → 결과 나란히
- **이전 라운드 대조(④)** — diff가 닿은 행(공용 설정이 바뀌었으면 전부) 재실행: 지난 라운드 red 중 이번 green 0건 / N건 → 덮개 회귀 finding · 원문이 옮겨 간 행은 재앵커 행(원 ID → 옮긴 자리)과 원문 줄이 운반하는 것의 분류를 함께
- **독립 축(⑥)** — 구현 보고·등록 목록에 없던 축 N건(어떤 축인지와 결과) · 창 안이면 가정 입력·형태 변이 포함, 창 밖이면 열거 원문 유도·현재 결함 우선
- **열거 sweep(⑦)** — `python3 .agents/skills/handoff-verify/scripts/mutate.py <spec> --cwd app` · 예상·실제 직렬 N초(상한 900) · 기준 상한 초과 oracle 0 · 범위 …(이후 회차: diff가 닿은 항목 · 이번 Delta V가 새로 열거하거나 바꾼 항목 · 직전 실패 · 앞 verify가 남긴 전수 잔여) · 항목 N · 못 잡음 M · 기본 변이는 항목 하나만 지움(더 넓은 등록 변이로 갈음한 행 0) · 규칙 칸 분기·여러 항 §10 자리 문장의 항은 그것을 구현한 diff 자리 범위의 `term_mutants.mjs` 항 변이 K/K개(인용한 분기·항 · 동치 · 확장)
- **`잡음`의 실패 이유** — 좌표마다 실패 이유가 그 변이의 실수인지 확인 · 상태를 공유하는 좌표를 묶어 돌린 행은 좌표 하나씩 다시 돌린 결과로 적음: 해당 없음 / …

**고장 이력** — 이번 verify가 시도한 고장 전부. 종류는 제거·빈 값·다른 값·맞바꿈·뒤집기·고정값·호출 대체 중 하나이고, 하한(①~⑦) 밖의 자리·방식은 재량이다(`docs/handoff/AGENTS.md §고장 내 보기`).

| ID | `파일:줄` | 종류 | 바꾼 내용 | 범위 | 직전 결과 | 이번 결과 | 잡은 테스트 / 동치·경계 근거 | 하한·출처 | 분류 |
|---|---|---|---|---|---|---|---|---|---|
| M-… | … | 제거 / 빈 값 / 다른 값 / 맞바꿈 / 뒤집기 / 고정값 / 호출 대체 | 원래 → 바꾼 것 | 스위트 | 잡음 / 못 잡음 / 동치 / 경계 / 신규 | 잡음 / 못 잡음 / 동치 / 경계 | `파일:테스트명` / 근거·확인 실행 / 경계 문장 | ①~⑦ · 재량 | 이행 / 현재 / 확장 / 경계 / 비귀속 |

- 검산: 시도 N = 잡음 a · 못 잡음 b · 동치 c · 경계 d. `못 잡음` b건의 분류: 이행 … · 현재 … · 확장 … → §13 disposition.
- 동작 보존 추출 라운드인가: 아니오 / 예 — hunk 되돌림의 초록은 판정 근거가 아니다
- 소거 변이의 잔여물 수렴: 해당 없음 / N단계까지 밀어 진단 0 → 그 상태의 게이트 …
- 형제 슬롯 맞바꿈 변이: 해당 없음 — 형제 슬롯 없음 / N슬롯 맞바꿔 검출 M …
- `N회` 기준의 실제 관측 주체: …
- 순서 기준의 관측 훅/로그: …

## 5. V-pair closeout — `UT → IT → ST → AT`

| Pair | left ↔ right / 레벨 | requiredness | 결과 | 직접 검증 증거 | production path / §10 전수 |
|---|---|---|---|---|---|
| VP-04 | MD-01 ↔ UT-01 / UT | REQUIRED | PASS / PAIR_FAIL / BLOCKED_BY:VP-… / NOT_REQUIRED | 자리별 `파일:테스트명` / `gate:<명령>` · 선택된 변이 | start → … → end / N/N |
| VP-03 | AR-01 ↔ IT-01 / IT | … | … | … | … |
| VP-02 | SD-01 ↔ ST-01 / ST | … | … | … | … |
| VP-01 | R-01 ↔ AT-01 / AT | … | … | … | … |

- root `PAIR_FAIL`: 없음 / VP-… — …
- 종속 `BLOCKED_BY`: 없음 / VP-… → VP-…
- 하나의 증거가 함께 닫은 pair와 직접 판정 범위: 해당 없음 / …
- 이번 라운드 실행 범위: 최초 검증 — 유효 V의 REQUIRED/REGRESSION 전건 / 재검증 — root·종속·변경 영향 pair + 현재 변경 운영 gate; 이전 PASS 참조 — 좌표 실재 확인(좌표 없이 난 PASS는 재판정) …
- 좌표의 실행 구간: 자리마다 들어간 곳 → 관측한 곳 · mock한 path 구성요소 · production 조립과 다른 의존성 주입 · 운반 항별 구별 입력·관측(호출·분기 변이와 블록·여러 항을 함께 지운 변이는 그 안의 항을 잠그지 않음) — 구간 밖 자리와 운반 값이 기본값·빈 값·형제 동일 값뿐이거나 규칙 분기 중 입력 없는 분기가 있는 자리는 닫히지 않음 / 하위 pair 좌표로 닫은 상위 pair는 path edge별 대응 …

### AT / AC 세부와 합계

| AT / AC | 제품/동작 기준 | 결과 | 검증 증거 | production path |
|---|---|---|---|---|
| AT-01 / AC1 | … | ✅ / ⚠️ / ❌ | 테스트/명령/실기 | … |

- **합계 재측정**: `✅ N · ⚠️ M · ❌ K = 총 T`(분모를 직접 세어 적는다) · 자기보고 값 … · 일치/불일치
- **합계 사본 대조**: 본문 T ↔ 커밋 trailer `Criteria-Met` ↔ INDEX 비고 — 일치 / 갈림(…)

> 코드 존재는 “구현됨”이지 “검증됨”이 아니다. `Criteria-Met` 자기보고를 증거로 쓰지 않는다.

### pair별 plan §10 강제 지점 분모

| Pair | 계약/필드 | plan §10 자리 목록 | 목록 자리별 확인 · oracle 좌표 | 목록 밖 발견 · 고장 이력 ID | 결과 |
|---|---|---|---|---|---|
| VP-… | … | `commit·revoke·expiry·401` (4) | … (N/4) · 자리별 oracle 좌표 | 없음 / `파일:줄` — 이력 ID · 분류 | PASS / PAIR_FAIL / PLAN_GAP |

- 표에 없는데 같은 불변식이 필요한 지점: 없음 / … → 분류(§13): 목록 미고정이면 이행(PLAN_GAP) · 원본 동작 결함이면 현재 · 아니면 확장(창 안 PLAN_GAP / 창 밖 후보 표) · 범위 밖이면 비귀속
- `실패 의미`가 “다른 게이트가 막는다”고 적은 행의 재측정: 해당 없음 / …

### 현재 변경의 운영 gate

| Gate | 현재 변경에 적용되는 이유 | 결과 | 증거 / 범위 판정 |
|---|---|---|---|
| subtree / repository / message-bus | … | PASS / FAIL / 환경·기준선 한계 | … |

> gate는 이번 변경 산출물의 완료 조건이다. 관련 없는 기존 실패를 새 제품 blocking 범위로 올리지 않는다.

## 6. 외부 포트 / 문서 계약 (해당 시)

| 계약 | shape 검증 | semantics 검증 | 결과 |
|---|---|---|---|
| … | 문서 예제 typecheck | 성공/실패/null/retry contract test | … |

## 7. 숫자 / 음성 기준 / 상한 재측정

- N개 소비처/파일/테스트 재측정: …
- 내역 합 = 총계: …
- 0건 게이트의 정당한 예외 보존: …
- 총량 임계의 제거/허용 형태 분해: …
- 출력/요청 상한 실측/계산: …

## 8. 테스트 가능한 핸들 탐색 후 남은 사람 실기

> UI/SDK/electron이라는 이유만으로 넘기지 않는다. in-memory transport, pure seam, composition 재구성, port fake를 먼저 시도한다.

| 항목 | 기계 검증한 범위 | 남은 사람 실기 | 실행 방법 |
|---|---|---|---|
| … | … | … | 무엇을 띄우고/누르고/관측하는가 |

## 9. 게이트 재실행

> **generic `npm test`를 기본 명령으로 쓰지 않는다.** 변경한 subtree의 가장 구체적인 `AGENTS.md`가 gate 명령의 정본이다.
> `app/**`가 대상이면 `app/AGENTS.md §better-sqlite3 ABI · 제약 환경 게이트 가이드`를 먼저 읽는다.

```text
# app 기본 ABI-중립 gate
$ cd app && npm run lint && npm run typecheck

# 관련 비-DB/순수 테스트 — pretest 우회
$ ./node_modules/.bin/vitest run <relevant-suite>

# npm test — DB 동작 자체를 검증해야 할 때만 의도적으로 실행
```

- 실제 실행 명령: …
- **관측한 실행 산출**(exit code 아님): 테스트 N파일 / M케이스 · 정적 검사 error·warning 수 — …
- 시간·부하에 기대는 결정적 gate의 `repeat_under_load.sh` 결과(부하 없음 k/N · 부하 k/N): 해당 없음 / …
- `npm test`를 썼다면 DB 검증 필요성: …
- 실행 집합이 `ci.yml` 단계 전부의 로컬 대응을 덮는가(파일 필터 없는 테스트): 예 / 돌리지 못한 단계와 이유 …
- 기준선 분리 근거 — 변경 전 실패 집합과 차집합 ∅ + 환경 원인(ABI 전환·egress 403·다른 OS 전용 경로·미설치 바이너리), 이번 변경이 추가·수정한 파일의 규칙 가드 실패 0(`docs/handoff/AGENTS.md §판정 범위와 운영 gate`): …
- **게이트가 작업 트리를 바꿨는가**(autofix·formatter·codegen): 없음 / … → 검증 대상 포함 여부 판정
- **검증 중 실행한 명령이 남긴 잔여물**: 없음 / … → 정리 또는 파생 이슈

## 10. 검증 책임 분리 — 사람 vs 에이전트

| 항목 | 에이전트 | 사람 | 결과 |
|---|---|---|---|
| lint/typecheck/관련 자동 테스트 | 실행·출력 증거 | — | … |
| AC ↔ 코드/production path | 1:1 대조 | 이견 시 결정 보조 | … |
| 레이어/계약/문서 형식·링크 | 기계·정적 검증 | — | … |
| AGENTS 위생/부모-자식 모순 | 스캔·대조 | 민감 맥락 최종 판단 | … |
| 제품 의도 / Open Question | 보조 의견 | **결정** | … |
| UI/UX 시각 품질 | 로직은 기계 검증 | **시각 확인** | … |
| 신규 의존성 / PR merge | 제안·상태 확인 | **승인** | … |

## 11. Repository operation checks

### AGENTS.md 위생 / 정합성 (AGENTS 변경 시)

- 키/토큰/PW/이메일/IP 등 민감 패턴 스캔: …
- 일회성·자주 변하는 운영정보·장문 구현 설명 혼입: 없음 / …
- 부모 `AGENTS.md` ↔ 하위 `AGENTS.md` 명령 충돌: 없음 / …
- 새 `AGENTS.md`라면 `CLAUDE.md` stub 및 root 디렉토리 표 갱신: 해당 없음 / …

### INDEX 보드 정합성

- 상태 / 다음 주체 / 대상 커밋 일치: …
- 「다음 주체」 칸이 주체 하나만 담는가: …
- 대상 커밋 좌표 기입(검증자 몫, `git cat-file -t` + `main` 조상 확인 — 이전 라운드 좌표 포함): …
- 비고 5줄 이내(상세는 원본 문서 링크): …
- PASS 시 archive 이동: 해당 없음 / 완료 …
- `## 새 handoff 후보` 표 등록(NEXT_HANDOFF 확장·독립 · CLOSED 종료 이관): 해당 없음 / handoff 1행 …

### Commit / reference 정합성

- trailer가 root `AGENTS.md` / `docs/git-template.md` 허용값을 따름: …
- trailer가 실제로 파싱됨(`git log -1 --format='%(trailers:only=true)' <커밋>`이 적힌 키를 그대로 반환): …
- 인용된 커밋 해시 실재(`git cat-file -t <hash>`): …
- 재구현 턴 `[구현자 기입]` 7필드 전수 존재(산문으로 접힌 필드 0) · 강제 지점 전수 표가 pair §10 자리 전부와 `남긴 곳`을 담음 · 잠금 표에 sweep 행: …
- 이동/삭제한 reference·script의 살아 있는 소비처 또는 archive 근거: …

## 12. 구현자 코멘트 / 선조치 경계

| 구현자 코멘트 | 검증자 판단 | 반영 |
|---|---|---|
| … | 타당 / 무단 제품·AC 변경 / 구현 세부 보완 | … |

## 13. Finding disposition / 파생 이슈

| # | finding | 분류 · 근거 | 귀속 | disposition | root / 영향 pair | 후속 |
|---|---|---|---|---|---|---|
| D… | … | 이행(원문 인용) / 현재(재현) / 확장 / 경계 / 비귀속 | VP-… / Decision·AC·§10·현재 산출물 gate | BLOCKING / PLAN_GAP / NON_BLOCKING / NEXT_HANDOFF(확장·독립) | … | 구현 / planner(채택·경계) / 기록 / 후보 표 |

> plan의 `[검증자 기입] 파생 이슈`로 이관한다. 분류와 disposition의 정본은 `docs/handoff/AGENTS.md §판정 범위와 운영 gate`다.

### 발견 원장 — verify N

| ID | disposition | 직전 상태 | 이번 결과 | 직전 기록 | 증거 |
|---|---|---|---|---|---|
| D… | BLOCKING / PLAN_GAP / NON_BLOCKING / NEXT_HANDOFF(…) / 경계 | — / 열림 / closed 보고(구현자 보고) / 닫힘(verify 종결 확인) | 열림 / 닫힘 | — / 검사 완료 / 명시 이월 / 확인 불가 | 새 실행 / 기존 증거 재분류 |

> 이번 판정 시점에 남은 것과 이번에 닫힌 것을 모두 적는다. 합계(F)는 적지 않는다 — `review_metrics.py`가 `이번 결과 = 열림`인 `BLOCKING`·`PLAN_GAP` 고유 ID를 센다(SKILL §11 발견 원장). 판정 정정은 `### 발견 원장 — verify N 정정(round K)`로 다시 적는다.
> 이행·현재 결함은 창과 무관하게 막는다(`BLOCKING`, 계약 정정이 필요하면 `PLAN_GAP`). 확장 후보는 verify 1·2회째에만 `PLAN_GAP`(설계자 채택·경계)이고, 3회째부터는 `NEXT_HANDOFF(확장)`로 후보 표에 간다 — 고칠 의무·재실행 의무 없음.
> `PLAN_GAP`이 하나라도 있으면 결과는 `RETURN_TO_PLAN`이고 다음 주체는 설계자다. 명시 계약 위반은 `PAIR_FAIL`로 유지하며 gap으로 낮추지 않는다.

## 14. Review Signals — 사실과 리뷰 필요 여부

> 원인 분류와 SKILL 변경은 `handoff-review`가 한다. verify는 review를 호출하지 않는다.

| 리뷰 필요 여부 | 근거 | 검토할 질문 |
|---|---|---|
| 필수 / 불필요 | `--judge` 출력 한 줄(예: `F 7 → 10 줄지 않음 · 검사 완료 범위의 늦은 발견 D-26`) · 9회째 CLOSED · 판정 불가면 원장을 고쳐 다시 돌린 출력 | 필수면 한 문장. 불필요면 `—` |

- 이전 라운드와 동일/유사 증상: 없음 / …
- 관련 plan 지침/AC의 존재 여부: …
- 사용자 결정 변경 근거: 없음 / …
- 반복된 검증 환경 한계: 없음 / …
- 독립 축(⑥)에서 나온 발견 수와 분류: …

## 15. 결론

- 상태: PASS / FAIL / RETURN_TO_PLAN / CLOSED(이 handoff의 verify 9회째, PASS 아님)
- verify 횟수: N회째 — 확장 창 안/밖 (9회째면 종료)
- 리뷰 필요 여부: `리뷰 <필수|불필요> — <--judge 근거>. <검토할 질문>` (예: 리뷰 필수 — F 11 → 3이지만 검사 완료 범위의 늦은 발견 G2·G3. ΔV5 설계와 verify 3이 같은 검색 결과에서 운반 줄을 누락했다. 두 단계의 대조 절차가 왜 이 누락을 걸러내지 못했는지 검토.)
- 후보 표로 간 확장 후보: 없음 / N건(INDEX `## 새 handoff 후보` 행)
- 종료 이관 목록(CLOSED일 때만): 남은 BLOCKING · PLAN_GAP · 고장 이력 `못 잡음` · ⑦ 전수 잔여 → 새 handoff 후보
- pair 결과: REQUIRED/REGRESSION PASS N · root PAIR_FAIL M · BLOCKED_BY K
- PLAN_GAP: 없음 / root gap … → 영향 pair …
- Product/UX 및 ACTIVE Decision 충족: …
- AC 충족: …
- 현재 변경 운영 gate: …
- NON_BLOCKING / NEXT_HANDOFF: 없음 / …
- repository operation checks: …
- 남은 사람 확인: …
- 다음 단계: …
