# Plan — 0340-execution-subject-layout

> 절차 정본은 [`handoff-plan/SKILL.md`](../../../.agents/skills/handoff-plan/SKILL.md), 협업·상태 머신은 [`docs/handoff/AGENTS.md`](../AGENTS.md).
> 문서 순서가 계약이다: Part I Product & UX Contract → Part II Technical Design.

## 메타

| 항목 | 값 |
|---|---|
| slug | `0340-execution-subject-layout` |
| 작성자 | Claude Code |
| 일자 | 2026-12-06 |
| 매핑 | [0334 §1-B 분할표](../0334-post-migration-cleanup/plan.md) 단계 2 · INDEX 후보 "0334 ΔV3 · D11 단계 2" 승격(사용자 요청 2026-12-06) |
| 상태 | READY |
| V mode | `Baseline V` |
| 기준 V | `none` — 0334 V는 제거(단계 1) 범위라 이 작업이 상속할 노드가 없다 |
| 이번 V revision | `V1 rev 2` — 구현 전 실무 검토 정정(R12 고유 앵커 · `check-ui-thread.test.mjs` 구 `(e)` 블록 대체 제거 명시 · AT-01 시험 상대/mock 지정자 해석 · §10 `census-fs` 48자리 + VP-09 30파일 + 교차 주체 스윕 변이 S1~S4) |
| 유효 V | `V1 rev 2` |
| gate | `gate.json` · 보호 시험 `tests/` 5개 · 시간 예산 600초(사용자 PC) — 설계 추정 420초(§19) |

**판정: READY** — 보호 시험 5개는 기준 커밋 `ebd45d5d`(및 V1 설계 뒤 현재 트리)에서 모두 실패한다(AT-01 7건 취소 · IT-01 57/77 실패 · IT-02 11/15 실패 · AT-02·AT-03 종료 1). 임시 TO-BE에서 AT-02는 `짝 1103 · main 이동 1075 · 소스 대조 1120 · 위반 0`을 냈고, 임시 트리와 사본은 지웠다. `gate.mjs 0340 --dry-run`은 형식 오류 없이 읽고(pair 10 · 핵심 자리 4 · 등록 변이 30), §10 두 census(`census` · `census-fs`) 모두 미분류 0이다.

# Part I — Product & UX Contract

## 1. Context / 목표

- 해결하려는 문제: `app/src/main/` 한 디렉토리(기준 1120 파일)에 셸·에이전트 호스트·데이터 호스트가 실행하는 코드와 둘 이상이 함께 쓰는 코드가 섞여 있다. 어느 프로세스가 실행하는지는 위치가 아니라 그래프 가드 (e)(e2·e3)가 진입점에서 import를 따라가 사후에 판정한다(`app/scripts/check-ui-thread.mjs:365-466`).
- 완료 후 달라지는 것: 소스 위치가 실행 주체를 말한다 — `app/src/{main,agent,data,node,preload,renderer,shared}`. 그래프 검사 대신 import 한 줄마다 구역 규칙 (e)와 배치 규칙 (m)이 판정하고, 진입점에서 닿지 않는 파일은 등록해야만 자리를 얻는다(fail-closed). 동작과 시험 의미는 바뀌지 않는다.
- 성공을 한 문장으로: 개발자·에이전트가 파일 경로만 보고 그 코드를 어느 프로세스가 실행하는지 알 수 있고, 이동 전후 같은 시험·빌드·가드가 같은 결과를 낸다.

## 2. 사용자 의도 / 요구 출처

| 구분 | 내용 | 출처 |
|---|---|---|
| 명시 요구 | "Main, Agent, data, renderer 를 기준으로 디렉토리를 재편성하고 역할에 맞게 코드를 배치… 새 기준을 추가하는 것" | 0334 D7 · 사용자 2026-12-05 |
| 명시 요구 | "D10 권고대로" — 의존선 시험은 처분표대로 대체한 뒤에만 지운다. 레이어 규칙·보안·하네스·채널 소유·마이그레이션 가드는 유지 | 0334 D10 · 사용자 2026-12-05 |
| 명시 요구 | "D11 3단계" — 단계 2 = 이동 전용 재배치 + ADR. 시험 재작성은 단계 3 | 0334 D11 · 사용자 2026-12-05 |
| 명시 요구 | "D12 A안 node" — `app/src/{main,agent,data,node,preload,renderer,shared}`, `main`은 셸 전용, 노드 호스트 둘 이상이 쓰는 코드는 `node` | 0334 D12 · 사용자 2026-12-05 |
| 명시 요구 | "단계 2 핸드오프 plan 작성 진행하라" | 라이브 세션 2026-12-06 |
| 추론 의도 | 위치가 규칙이 되어야 한다 — 디렉토리마다 직접 import 할 수 있는 곳을 정하면 전이 경계가 귀납으로 선다(추론) | [0334 §1-B Q3 처분표](../0334-post-migration-cleanup/plan.md) "프로세스 경계 그래프 검사" 행 |
| 추론 의도 | 이동이 동작을 바꾸지 않았다는 증거가 남아야 한다 — 이동 diff에 시험 의미 변경을 섞지 않는다(추론) | 0334 §1-B 분할표 "순서 근거" |

## 3. Decision Ledger

| ID | 결정 | 이유/조건 | 출처 | 상태 | 대체 관계 |
|---|---|---|---|---|---|
| D-001 | 소스 위치에 **실행 주체** 기준을 더한다(Main = 셸). 기존 레이어 기준을 대체하지 않는다 | "Main, Agent, data, renderer 를 기준으로 디렉토리를 재편성… 새 기준을 추가하는 것" | 0334 D7 · 사용자 2026-12-05 | ACTIVE | — |
| D-002 | 처분표대로 대체한 뒤에만 지운다 — 그래프 검사 (e)(e2·e3)는 디렉토리 규칙으로 대체, 레이어·보안·하네스·채널 소유·마이그레이션 가드는 유지 | "D10 권고대로" | 0334 D10 · 사용자 2026-12-05 | ACTIVE | — |
| D-003 | 단계 2 = **이동 전용**(`git mv` + 경로 갱신) + 새 ADR · 디렉토리 규칙 · 미도달 fail-closed 가드 · 주체 `AGENTS.md`. 동작·시험 의미 변경은 비범위 | "D11 3단계" | 0334 D11 · 사용자 2026-12-05 | ACTIVE | — |
| D-004 | 배치는 `app/src/{main,agent,data,node,preload,renderer,shared}`(A안). `main`은 셸 전용, 노드 호스트 둘 이상이 쓰는 코드는 `node` | "D12 A안 node" | 0334 D12 · 사용자 2026-12-05 | ACTIVE | — |
| D-005 | 자리 = 진입점 다섯에서 **값** 참조로 닿는 호스트의 결합(P1·P3). 창 쪽이 타입으로 참조하면 `shared`를 결합(P2), 값으로 닿지 않는 파일은 참조하는 파일들의 결합(P5). 결합: 같으면 그대로 · 서로 다른 node 쪽 둘 → `node` · 그 밖 → `shared` | 타입 참조는 실행되지 않으므로 실행 주체를 정하지 않는다. D-004의 "둘 이상이 쓰는 코드는 node"를 계산 규칙으로 옮긴 것 | 설계자 | ACTIVE | — |
| D-006 | 그래프 검사 (e)(e2·e3)를 **구역 규칙**으로 대체: 값 import 한 줄마다 `구역(import 하는 파일) ⊆ 구역(대상)`. 구역 = 위치가 허락하는 호스트 − 금지 칸(Z1·Z3~Z8) − T1. 패키지 금지는 호스트별(Z2·패키지 표). 판정할 수 없는 참조는 막는다 | 옛 검사와 같은 판정을 시드 고정 생성 트리로 보인다(새 쪽 강화는 T1·위치뿐). 옛 (e3) 진입 규율(`entryFiles`)은 승계하지 않고, 셸 `worker_threads` 금지는 (f)가 갖는다(§10 선언 경계) | 설계자 | ACTIVE | — |
| D-007 | 배치 규칙 (m) 신설 + 미도달 파일 **fail-closed 등록 표** `ALLOWED.m.unreached` — `kind`는 `fork-extension`(→ `data`) · `tooling`(→ `node`) 둘, `reason` 필수 | 진입점에서 닿지 않는 파일은 어떤 그래프 검사도 보지 않았다(0334 census 미도달 = 포크 확장 40 + 시험 도구 2) | 설계자 | ACTIVE | — |
| D-008 | 시험 지원 파일 자리: Q1 줄기 이름이 같은 프로덕션 파일의 자리 → Q2 같은 디렉토리에 프로덕션 파일이 있으면 그 자리 → Q3 참조 대상의 결합(특정 주체 우선 · 없으면 `main` 가족은 `node`, `shared` 가족은 참조 결합 또는 `shared`) | 시험은 대상 옆에 둔다. 교차 import 시험 정리는 단계 3 | 설계자 | ACTIVE | — |
| D-009 | 문서 배치: `app/src/AGENTS.md`(node 쪽 네 자리 공통 — 레이어 DAG·슬라이스·강제 규칙·작업 규칙·원격 요청) + 주체마다 `AGENTS.md`(역할·진입점·구역·패키지) + `CLAUDE.md` stub. 옛 `src/main/AGENTS.md`의 각 절은 새 자리 하나로 간다(§11 표) | 공통 규칙을 네 곳에 복제하면 갈라진다 | 설계자 | ACTIVE | — |
| D-010 | 마이그레이션 append-only 가드는 옛 자리(`movedFrom`) → 새 자리의 **같은 이름 정확 이동(R100)**만 통과시킨다 | 머지된 마이그레이션은 바뀌지 않는다(`app/AGENTS.md` DB 정책). 이동을 삭제+추가로 보면 가드가 깨지고, 내용 변경을 이동으로 숨기면 안 된다 | 설계자 | ACTIVE | — |
| D-011 | ESLint 레이어는 `src/<주체>/` 아래 나머지 경로가 정한다(L1~L7). 같은 feature·같은 엔진은 주체를 건너도 한 덩어리. 하네스 소유·버전 경계도 주체와 무관 | 레이어 규칙 유지(D-002). 주체 디렉토리마다 같은 레이어를 둔다(0334 Q3 처분표 "레이어 규칙" 행) | 설계자 | ACTIVE | — |
| D-012 | 1103 파일의 새 자리는 [`evidence/move-map.tsv`](evidence/move-map.tsv)가 고정한다. 구현은 이 지도를 따르고, 후속·재개 handoff는 이 지도로 옛 경로를 읽는다 | D-005·D-008을 기준 트리에 적용한 결과. 지도와 규칙이 어긋나면 AT-01이 잡는다 | 설계자 | ACTIVE | — |
| D-013 | ADR-013 신설 — ADR-002의 **최상위 불변식만** 대체(레이어 DAG·슬라이스·엔진명 규칙 유지). ADR-002 상단에 superseded 표기, ADR 목록에 012(기존 누락)·013 행 | ADR-002 "`src/main` 최상위는 `{app, contracts, adapters, features, infra}` + `index.ts`·`env.d.ts` 뿐"이 새 배치와 충돌한다 | 설계자 | ACTIVE | — |
| D-014 | 판정 순수부(`zoneOf`·`joinSubject`·`judgeExecution`)는 `ui-thread-rules.mjs`에 TypeScript·fs 없이 두고, `check-ui-thread.mjs`가 import 목록·해석·존재 확인을 주입한다 | 몇 초 안에 끝나는 UT oracle이 있어야 핵심 자리 변이를 예산 안에서 잰다 | 설계자 | ACTIVE | — |
| D-015 | 참조 수집에 타입 위치 `import('…')`(타입 전용)와 `new URL('./…', import.meta.url)`(값)을 더한다 | 배치·구역이 이 두 형태를 빠뜨리면 자리를 잘못 정한다. 기준 트리에 두 형태가 있다(§8) | 설계자 | ACTIVE | — |
| D-016 | 문서·도구 스크립트·빌드 설정의 경로를 새 자리로 갱신한다(지난 기록 제외). 생성 인벤토리는 네 루트 합집합으로 세고 **수는 이동 전후 같다** | 이동은 아무것도 더하거나 빼지 않는다. 인벤토리 스크립트가 옮긴 자리를 덜 세면 수가 줄어 드러난다 | 설계자 | ACTIVE | — |
| D-017 | 다른 handoff의 보호 시험 원본·`gate.json` 대상 경로를 이 설계 커밋에서 새 자리로 고친다(0331·0332·0333·0334·0339) | 사본이 없으면 `check-handoff.mjs`가 대조하지 않아 옛 경로가 조용히 남는다(0334 §1-B "단계 2 착수 조건") | 설계자 | ACTIVE | — |
| D-018 | `check-ui-thread.test.mjs`의 폐기된 옛 `(e)·(e2)(e3)` 그래프 블록(`:249-484`)만 `IT-01`로 대체·제거하고 나머지 규칙 단언은 보존한다. node 쪽 위생·배선 스윕 시험 7종은 네 주체 루트 합집합을 본다 | D-002·D-006이 옛 `(e)` 스키마·진입 규율을 폐기했으므로 구 블록은 성립 불가이며, 단일 루트 스윕은 옮긴 3개 주체를 놓친다 | 설계자(실무 검토 정정) | ACTIVE | — |

### 갱신 메모

- 이번 턴에서 새로 추가된 결정: D-001~D-004(0334 사용자 결정 승계) · D-005~D-018(설계자 — 바꾸려면 말해 달라).
- 변경된 결정: 없음.
- 기존 ACTIVE 중 이번 턴에 언급되지 않았지만 유지되는 결정: 0334 D9(역할별 시험 유효성) — 처분은 단계 3이라 이 handoff AC가 아니다.
- **`ACTIVE 결정 ↔ AC` 대조**: 충돌 0 — D-001·D-004 ↔ AC1~AC3 · D-002·D-018 ↔ AC5~AC10·AC12(대체 + 유지 + 4루트 스윕) · D-003 ↔ AC4·AC12(이동 전용 · 동작 불변) · D-005·D-007·D-008 ↔ AC2·AC3·AC8 · D-006 ↔ AC5~AC8 · D-009·D-013·D-016 ↔ AC3·AC11 · D-010 ↔ AC9 · D-011 ↔ AC10 · D-014·D-015 ↔ AC8(VP-06) · D-012 ↔ AC2·AC4 · D-017 ↔ AC12(VP-10).

## 4. 요구 비판적 검토

| 질문 | 판단 | 근거 |
|---|---|---|
| 요구가 증상이 아니라 원인을 겨냥하는가 | 타당 | 섞임이 원인이다 — 0334 census에서 `main/infra` 한 디렉토리가 셸 3·에이전트 17·데이터 20을 섞었다([0334 §1-B Q1](../0334-post-migration-cleanup/plan.md)) |
| 이미 기존 코드가 충족하는가 | 아니오 | 위치 규칙이 없다 — ESLint 요소는 `src/main/<레이어>`만 본다(`app/eslint.config.mjs:125-140`), 실행 주체는 그래프 가드만 안다 |
| 더 작은 해법이 있는가 | 없음 — 이동 전용이 최소다 | 규칙만 두고 옮기지 않으면 위치가 주체를 말하지 않는다(D-001). 시험 재작성은 단계 3으로 뺐다(D-003) |
| 선행 자료의 주장을 코드와 대조했는가 | 예 — 수를 다시 셌다 | 0334의 "옮길 대상 501"은 제품 파일 기준이고, 이번 이동 지도는 시험·자산 포함 1103(§8). 미도달 42 = 0334 census와 같다 |
| ACTIVE 결정·기존 채택 결정과 충돌하는가 | ADR-002 최상위 불변식과 충돌 → D-013으로 대체 | `docs/decisions/002-feature-slice-boundaries.md` "생긴 invariant" 셋째 항목 |

- 사용자에게 올릴 결정: 없음 — 배치·이름·단계는 사용자가 정했다(D-001~D-004). 설계자 결정 D-005~D-017은 보고에 표시한다.
- 코드 조사로 닫은 사실: 빌드 입력 키 `index`·`data-host`·`agent-host`가 그대로라 셸의 호스트 기동 경로(`out/main/<kind>-host.js`)가 바뀌지 않는다(`app/electron.vite.config.ts:33-38`).

## 5. 동작 / 사용자 흐름

비UI 작업이다. 관측자는 개발자·코딩 에이전트·CI이고, 관측 대상은 가드 판정·빌드·배치다.

```text
[개발자/에이전트가 새 파일을 둔다 또는 import 를 더한다]
  → check-ui-thread (e) 구역 · (m) 배치 판정 · ESLint 레이어 판정
  → [통과] 위치가 실행 주체와 같고 경계를 지킨다 → CI green
  ↘ [위반] 그 import 줄·그 파일에서 규칙 ID 와 이유를 낸다 → CI red
```

### 상태와 전이

| 시작 상태/이벤트 | 시스템 동작 | 사용자/소비자에게 보이는 결과 |
|---|---|---|
| 셸 파일이 `features/`·`adapters/`·`infra/db/` 파일을 값으로 import | (e) 구역 규칙 | 그 import 줄에서 (e) |
| 에이전트·데이터 호스트 파일이 상대 호스트 금지 칸을 값으로 import | (e) 구역 규칙 | 그 import 줄에서 (e) |
| 두 호스트가 함께 쓰는 파일을 한 호스트 자리에 둔다 | (m) 배치 | 그 파일에서 (m) — 판정된 자리 `node` |
| 진입점에서 닿지 않는 새 파일 | (m) 등록 표 대조 | 등록 없으면 (m). `fork-extension`·`tooling` 등록 뒤 통과 |
| 리터럴 아닌 지정자 · 풀리지 않는 상대 지정자 | (e) fail-closed | 그 줄에서 (e) "판정할 수 없다" |
| 머지된 마이그레이션을 새 자리로 옮긴다 | append-only 가드 | 같은 이름 R100 이동만 통과 · 옮기며 고치면 위반 |

### 파생 UX / 엣지케이스

- loading / empty / error: 진입점 파일이 없으면 (e) "진입점 파일이 없다". 판정 대상이 0이면 AT-01이 "네 주체 디렉토리마다 판정된 파일이 있다"로 빈 통과를 막는다.
- cancel / retry / close / restart: 해당 없음 — 런타임 동작 불변(D-003). 빌드 산출 이름이 그대로다.
- concurrency / multi-session: 해당 없음.
- 외부환경/폐쇄망: 폐쇄망 포크가 배선하는 확장(`app/deployment/plugins.ts`의 `createPluginBindings`)은 `fork-extension`으로 등록돼 데이터 호스트 자리에 산다. 포크가 새 파일을 더하면 등록해야 한다 — `docs/guides/closed-network-extensions.md`가 새 경로를 안내한다.

## 6. 범위 / 비범위

- **범위**: 이동 지도대로 1103 파일 `git mv` · 상대 지정자와 경로 문자열 갱신 · 가드 (e)→구역 규칙 · (m)·등록 표 · 참조 수집 확장 · 마이그레이션 이동 판정 · ESLint·하네스 경계 일반화 · 빌드·tsconfig·도구 스크립트 경로 · 주체 `AGENTS.md` · ADR-013 · 현재 상태 문서 · 생성 인벤토리 재생성 · 다른 handoff 보호 시험 대상 경로.
- **비범위**: 제품 동작 · 시험 의미(제목·단언) · 교차 import 시험·소스 텍스트 판독 시험·mock 사슬 정리(단계 3) · renderer 내부 배치(현 위치와 `app/src/renderer/AGENTS.md` 유지) · 지난 기록 문서(`docs/archive`·`docs/etc`·`docs/handoff/<NNNN>`·`chats`·`project`)와 ADR 본문의 옛 경로.

| 미룬 항목 | 나중에 하면 더 비싼가 | 처리 |
|---|---|---|
| 시험 재작성(소스 텍스트 54 · 교차 import 60 · 회차 이름 14 · mock 사슬) | 아니오 — 이동 뒤에도 같은 비용 | 단계 3 handoff(INDEX 후보 행) |
| 등록 종류 추가(`fork-extension`·`tooling` 밖) | 아니오 — 표에 kind 를 더하면 된다 | 필요 시 후속 |

## 7. Requirements / Acceptance — `R ↔ AT`

| R | AT / AC | 동작 기준 (Given / When / Then) | 보호 시험 원본 → 사본 | 프로덕션 도달 경로 |
|---|---|---|---|---|
| R-01 | AT-01 · IT-01 / AC1 | Given 이동 뒤 트리 When 진입점을 찾으면 Then `src/main/index.ts`·`src/agent/app/agent-host/entry.ts`·`src/data/app/data-host/entry.ts`·`src/preload/index.ts`·`src/renderer/src/main.tsx`가 파일로 있고, 가드 `ALLOWED.e.entries`가 같은 다섯을, `shellUsable`이 실제 파일을 가리킨다 | `tests/execution-layout.test.mjs` → `app/scripts/execution-layout.test.mjs` · `tests/execution-boundary.test.mjs` → `app/scripts/execution-boundary.test.mjs`("실제 파일을 가리킨다") | `electron.vite.config.ts` 입력 → `out/main/{index,data-host,agent-host}.js` → `app/shell/host-supervisor.ts` 기동 |
| R-01 | AT-01 / AC2 | Given 프로덕션 파일 When P1~P5(D-005)와 등록 종류(P4)로 자리를 정하면 Then ① 모든 파일이 판정된 `src/<주체>/`에 있다(어긋남 0) ② 네 주체 디렉토리마다 그 주체로 판정된 파일이 있다 ③ 미도달 파일은 모두 `ALLOWED.m.unreached`에 종류·사유와 함께 있고 등록은 미도달 파일만 가리킨다 ④ node 쪽 상대 참조는 모두 파일로 풀린다 | `tests/execution-layout.test.mjs` 2~5번째 시험 | `check-ui-thread.mjs` (m) → CI "프로세스 경계 가드" 단계 |
| R-01 | AT-01 · AT-03 / AC3 | Given 시험 지원 파일 When Q1~Q3(D-008)으로 자리를 정하고 상대·`vi.mock` 지정자를 풀면 Then 판정된 자리에 있고 node 쪽·교차 지정자가 모두 실제 대상으로 풀린다. `src/{main,agent,data,node}/AGENTS.md`가 있고 `CLAUDE.md`는 `@AGENTS.md\n` 한 줄이며, `AGENTS.md`의 경로 표기가 새 트리에서 풀린다 | `tests/execution-layout.test.mjs` 6·7번째 시험 · `tests/layout-references.mjs` ①② | 에이전트가 진입 시 읽는 `AGENTS.md` 체계(root → `app/src/` → 주체) |
| R-02 | AT-02 / AC4 | Given `--base` 이후 이 handoff 구현 커밋과 작업 트리 When 단위마다 `app/src` 변경을 보면 Then ① 지운 경로와 더한 경로가 같은 가족 나머지 경로로 1:1 짝(짝 없는 추가는 이 handoff 보호 시험 사본·`*.md`만) ② 비소스 파일 바이트 동일 ③ 프로덕션 소스는 주석·공백 뺀 토큰열이 같고 다른 토큰은 모듈 지정자뿐이며 모든 상대 지정자가 짝으로 옮긴 대상으로 풀린다 ④ 시험 소스의 describe/it/test 제목 목록(순서 포함)이 같다 ⑤ `src/main` → `src/{agent,data,node}` 이동이 1건 이상 | `tests/move-only.mjs`(사본 = 원본, `--base ebd45d5d…`) | 이동 diff 자체 — 빌드·시험이 같은 코드를 본다 |
| R-03 | AT-03 / AC11 | Given 문서(모든 `AGENTS.md` · `docs/` 최상위 · `docs/arch/**` · `docs/guides/**`, 지난 기록 제외)와 도구 스크립트·빌드 설정 When 경로 표기를 모으면 Then ① 기준 트리에서 풀리던 표기가 지금 풀리지 않는 일이 0 ② 새 세 주체 자리마다 문서 표기 ≥1, 코드 표기 합 ≥1 ③ 기준에 없던 ADR 하나가 ADR-002를 링크하고 ADR-002가 그것을 링크하며 README에 행이 있다 ④ 실행 모델 경로 표에 (m) 행 ⑤ 생성 인벤토리 수 칸이 기준과 같은 순서로 같다 | `tests/layout-references.mjs`(사본 = 원본, `--base ebd45d5d…`) | 에이전트가 읽는 문서 · CI 문서 인벤토리 가드 |
| R-04 | VP-07~VP-10 / AC12 | Given 이동 뒤 트리 When 기존 가드·도구 시험(11파일) · 가드 CLI 4개 · 이동·스윕 시험 30파일 · 다른 handoff 보호 시험 3파일을 돌리면 Then 모두 통과하고 위생 스윕 시험이 형제 주체 위반(S1~S4)을 잡는다(`check-ui-thread.test.mjs`는 IT-01로 대체된 옛 `(e)·(e2)(e3)` 블록만 덜고 나머지 제목·단언 유지, 그 밖은 제목 불변). CI의 typecheck·lint·`npm test`·빌드 + 호스트·preload 스모크도 green | 기존 시험(AT-02 ④가 `app/src` 제목 불변을, 등록 변이 S1~S4가 4주체 스캔을 잠근다) | 실제 빌드 → 두 호스트 기동(smoke-hosts) · preload 산출(smoke-preload) |
| R-01 | IT-01 / AC5 | 셸 구역(Z1·Z2): Given 셸 파일 When `features/`·`adapters/`·`infra/db/` 아래 파일(어느 주체 자리든)을 값으로 import 하거나 `better-sqlite3`를 import 하면 Then 그 import 줄에서 (e). `import type`만이면 위반 없음, 동적 `import()`는 값, 풀 수 없는 상대 import·리터럴 아닌 동적 import·진입점 부재는 (e) | `tests/execution-boundary.test.mjs` "셸 구역" | `check-ui-thread.mjs` (e) |
| R-01 | IT-01 / AC6 | 에이전트 구역(Z3~Z5): 에이전트 호스트 쪽 파일이 `infra/db/`(범용 `infra/db/file-database.ts` 제외) · `app/data-host/` · 설정·비밀 파일 모듈 3개를 값으로 import 하거나 `better-sqlite3`(허용 `infra/db/file-database.ts`)·`electron-store`를 import 하면 (e). 타입 전용은 위반 없음 | 같은 파일 "에이전트 구역" | 같음 |
| R-01 | IT-01 / AC7 | 데이터 구역(Z6~Z8): 데이터 호스트 쪽 파일이 `app/agent-host/` · 어댑터·서버 구현 6파일 · `infra/shell/shell-runner.ts`를 값으로 import 하거나 `child_process`·`node:child_process`·두 하네스 SDK를 import 하면 (e). `adapters/common/`은 허용. 구성 읽기 파일을 지나 어댑터 구현에 닿으면 그 import 줄에서 (e) | 같은 파일 "데이터 구역" | 같음 |
| R-01 | IT-01 · UT / AC8 | T1(셸 사용 등록 밖 node `app/` 파일은 셸 구역에서 빠진다) · node·shared 위치 구역 · fail-closed · 다른 규칙((d)(j) 등)이 node 쪽 네 자리 전부를 본다 · (m) 위반 6종(§10) · 시드 고정 생성 트리에서 구현 판정 = 기준 구현, 옛 위반 ⊆ 새 위반, 새 쪽 강화는 `T1`·`location`뿐 · 실제 트리 `check-ui-thread: OK` · 참조 수집이 타입 위치 `import('…')`(타입)·`new URL('./…', import.meta.url)`(값)을 센다 | 같은 파일 "위치 구역"·"다른 규칙"·"(m)"·"시드"·"실제 트리" · UT `execution-rules`·`execution-imports`(구현자) | 같음 |
| R-01 | IT-01 / AC9 | 두 마이그레이션 쌍이 데이터 호스트 자리를 가리키고 옛 자리(`movedFrom`)를 함께 적는다. 태그 뒤 옛 자리 → 새 자리 같은 이름 R100 이동은 통과, 옮기며 한 파일을 고치면 실패, 이름·쌍이 바뀐 이동·삭제·수정은 위반 | 같은 파일 "마이그레이션 이동 판정" | `check-migrations-appendonly.mjs` → CI·release 게이트 |
| R-01 | IT-02 / AC10 | L1 다른 feature는 주체가 달라도 막고 같은 feature는 건넌다 · L2 infra는 features·app을 못 쓴다 · L3 shared는 shared만 · L4 하네스 구현은 다른 엔진을 못 쓰고 같은 엔진은 건넌다 · L5 OpenCode 버전 경계(SDK는 v1 안에서만) · L6 `child_process`·Git runner 등록 · L7 콘솔은 로깅 인프라 안에서만 | `tests/execution-lint.test.mjs` → `app/scripts/execution-lint.test.mjs` | `eslint.config.mjs` · `scripts/harness-boundary.mjs` → `npm run lint` |

### AC 검증 주의사항

- 기존 테스트 재사용: VP-07의 10파일은 경로 문자열만 바뀌고 제목·단언은 그대로이며, `check-ui-thread.test.mjs`는 IT-01로 대체된 옛 `(e)·(e2)(e3)` 블록(`:249-484`)만 덜고 5진입점·주체 도달 픽스처 위에서 `(a)~(d)·(f)~(l)·문서 대조·실패 메시지·실제 트리` 제목·단언을 유지한다(D-018). VP-09 30파일은 제목 불변을 AT-02 ④가 잠그고 상대/`__dirname`/4주체 루트 경로만 바뀌며 구조 토큰 변화는 검토 목록으로 낸다.
- 보호 시험이 현재 코드에서 실패함을 확인한 방법: 사본 위치에 잠시 복사 → 실행 → AT-01 `# cancelled 7`(등록 표 없음) · IT-01 `# fail 57`(양성 짝 20 통과) · IT-02 `# fail 11`(4 통과) · AT-02 종료 1("이동이 없다") · AT-03 종료 1(위반 6) → 사본 삭제.
- 사람 실기 항목: 없음 — 모두 시험·가드·빌드로 판정한다.
- 총량/0건 기준: "어긋남 0"·"위반 0"은 양성 단언과 짝이다 — 네 주체 디렉토리마다 판정 파일 ≥1(AT-01), 이동 ≥1(AT-02 ⑤), 새 자리 표기 ≥1(AT-03 ②), 등록 표 비어 있지 않음(AT-01), 형제 주체 위반 검출(S1~S4).

## 7-A. V / Trace Matrix

- V mode 판정: Baseline V — 이 배치의 V가 처음 생긴다. 기존 동작은 INHERITED 노드(R-04·AR-03, 기준선 `ebd45d5d` 코드·시험)로 두고 REGRESSION pair로 다시 본다.
- 기준 V 상속 근거: 없음.
- `SUPERSEDED`로 분해한 pair의 AC·시험 이관: 해당 없음.

### Node registry

| Node | 레벨 | 계약 / 본문 절 | provenance | 기준선 출처 / 대체 node |
|---|---|---|---|---|
| R-01 | R | §7 AC1~AC3 · AC5~AC10 — 위치가 실행 주체를 말하고 경계가 지켜진다 | NEW | — |
| R-02 | R | §7 AC4 — 이동 전용 | NEW | — |
| R-03 | R | §7 AC11 — 문서·도구·ADR이 새 배치를 가리킨다 | NEW | — |
| R-04 | R | §7 AC12 — 동작 불변(기존 시험·빌드·스모크) | INHERITED | `ebd45d5d` 기존 시험 · `ci.yml` |
| AR-01 | AR | §9·§10 — 실행 주체 경계 가드((e) 구역 · (m) 배치 · 마이그레이션 이동) | NEW | — |
| AR-02 | AR | §9·§10 — 레이어·하네스 경계(ESLint L1~L7 · harness-boundary) | NEW | — |
| AR-03 | AR | §9·§12 — 기존 가드·도구 스크립트의 경로 계약 | INHERITED | `ebd45d5d` `app/scripts/*.test.mjs` |
| MD-01 | MD | §10·§11 — 구역·결합·배치 판정 순수부 | NEW | — |
| MD-02 | MD | §10·§11 — 참조 수집(`collectImports`) | NEW | — |

### Pair registry

| Pair | left ↔ right | requiredness | production path `start → edges → end` | 시험 (보호 원본 / UT) | 핵심 자리(§10) | 작업 |
|---|---|---|---|---|---|---|
| VP-01 | R-01 ↔ AT-01 | REQUIRED | 진입점 다섯 → 값 참조 → 결합 → 위치 · 시험 참조 해석 | `tests/execution-layout.test.mjs` | — (등록 변이 R14) | T2 |
| VP-02 | R-02 ↔ AT-02 | REQUIRED | 구현 커밋 → `app/src` diff → 짝·토큰 대조 | `tests/move-only.mjs` | — | T2 |
| VP-03 | R-03 ↔ AT-03 | REQUIRED | 문서·스크립트 경로 표기 → 기준/현재 트리 해석 | `tests/layout-references.mjs` | — | T3 |
| VP-04 | AR-01 ↔ IT-01 | REQUIRED | `check-ui-thread.mjs check()` → `judgeExecution` → (e)·(m) · `checkAppendOnly` | `tests/execution-boundary.test.mjs` | C1 · C1b · C2 | T1 |
| VP-05 | AR-02 ↔ IT-02 | REQUIRED | `eslint.config.mjs` 요소·규칙 → `ESLint.lintText` · `harness-boundary.mjs` | `tests/execution-lint.test.mjs` | C3 | T1 |
| VP-06 | MD-01·MD-02 ↔ UT-01·UT-02 | REQUIRED | `zoneOf`·`joinSubject`·`judgeExecution` · `collectImports` | 구현자 — `scripts/execution-rules.test.mjs` · `scripts/execution-imports.test.mjs`(§10 입력 칸) | C1 · C1b | T1 |
| VP-07 | AR-03 ↔ IT-03 | REGRESSION | 기존 가드·도구 스크립트 → 새 경로 | 기존 11파일(§19) | — | T2 |
| VP-08 | AR-03 ↔ IT-04 | REGRESSION | 가드 CLI 4개 → 실제 트리 | `check-migrations-appendonly` · `check-product-naming` · `check-doc-inventory --check` · `check-test-budgets` | — | T2 |
| VP-09 | R-04 ↔ AT-04 | REGRESSION | 이동한 제품 코드 → 경로·파일 읽기·주체 루트 스윕을 쓰는 시험 | 기존 시험 30파일(§19 — 문자열 16 + 파일 읽기·4주체 스윕 14) | — (등록 변이 S1~S4) | T2 |
| VP-10 | R-04 ↔ AT-05 | REGRESSION | 이동한 제품 코드 → 다른 handoff 보호 시험 | 0334 2 · 0339 1(새 대상 경로) | — | T2 |

pair의 시험·핵심 자리·작업은 `gate.json`과 같다(§19).

---

# Part II — Technical Design

## 8. Research — 현재 코드와 계약

| 발견 / 제약 | 근거 |
|---|---|
| (e)(e2·e3)는 진입점마다 값 import 그래프를 따라 금지 디렉토리·패키지 도달을 판정한다 | `app/scripts/check-ui-thread.mjs:365-466` · 규칙 표 `app/scripts/ui-thread-rules.mjs:270-311` |
| `check-ui-thread.test.mjs:249-484`는 폐기되는 `ALLOWED.e.{agent,data.entryFiles}`·입구 규율을 단언하고, `BASE`(`:31-39`)는 3진입점만 둔다 | `app/scripts/check-ui-thread.test.mjs:31-53` · `:249-484` |
| 참조 수집은 정적 import·export-from·import-equals·동적 `import()`·`require()`만 본다 — 타입 위치 `import('…')`·`new URL(…, import.meta.url)` 없음 | `app/scripts/check-ui-thread.mjs:76-120` |
| 가드 대상 파일 = `listed('src/main')` 한 루트 | `app/scripts/check-ui-thread.mjs:179` |
| 셸 `worker_threads` 금지는 (f)가 node 쪽 모든 파일에서 이미 막는다 | `app/scripts/check-ui-thread.mjs:290-308` |
| 등록 규칙 (a)(c)(d)(f)(g)(j)(k)(l)이 `MAIN = 'src/main/'` 접두 경로 66자리를 쓴다 — 등록 밖 사용은 위반이라 낡은 등록은 실제 트리에서 드러난다 | `app/scripts/ui-thread-rules.mjs:86` · `rg -c '\$\{MAIN\}'` = 66 |
| ESLint 경계 요소는 `src/main/<레이어>` 패턴만 안다 | `app/eslint.config.mjs:115-140` |
| 마이그레이션 쌍·목록 소유자는 `src/main` 경로를 쓰고 git diff에 이름 변경 감지가 없다 | `app/scripts/check-migrations-appendonly.mjs:20-44` · `:217-220` |
| 하네스 소유 판정 정규식이 `src/main/` 접두를 박고 있다 | `app/scripts/harness-boundary.mjs:33` |
| `app/src/{main,shared}` 시험 14파일이 `'main'|'shared'` 리터럴 없이 `__dirname`·`import.meta.url`로 다른 주체 파일을 읽거나 단일 루트만 스캔한다 | `evidence/census-fs/classified.tsv` 30자리(스윕 7 · 상대 읽기 7) |
| 빌드 입력 키는 그대로 두고 값만 바꾸면 산출 이름이 같다 | `app/electron.vite.config.ts:35-38` |
| ADR-002 최상위 불변식이 새 배치와 충돌 · ADR-012는 목록에 행이 없다 | `docs/decisions/002-feature-slice-boundaries.md` "생긴 invariant" · `docs/decisions/README.md:29-39` |
| `app/AGENTS.md:57`의 "TRD §1.2"는 없는 절을 가리킨다 | 0334 §1-B "단계 2 착수 조건" |

### 전수 조사

| 대상 | 검색/방법 | N | 의미 |
|---|---|---:|---|
| `app/src/main` 추적 파일 | `git ls-files app/src/main \| wc -l` | 1120 | 이동 1075 · 셸 잔류 45 |
| `app/src/shared` 추적 파일 | `git ls-files app/src/shared \| wc -l` | 113 | 이동 28 · 잔류 85 |
| 이동 지도 | [`evidence/move-map.tsv`](evidence/move-map.tsv) 행 수 | 1103 | agent 496 · data 371 · node 227 · `main/shared` 2 · `renderer/src/shared` 7 |
| 이동 지도 출처 내역 | 위 파일 첫 칸 | 1075 + 28 | main → agent 491 · data 371 · node 213 / shared → agent 5 · node 14 · main 2 · renderer 7 |
| 미도달 등록 | [`evidence/unreached.tsv`](evidence/unreached.tsv) | 42 | `fork-extension` 40(data `features/plugins` 34 · `infra/net` pop3 3 · `infra/config` 1 · `features/auth/specs` 1 · `features/harnesses/common` 1) · `tooling` 2(node) |
| 경로 문자열 운반 줄 | §10 `census` 명령 | 508 | 운반 후보 368 = 목록 248 + 제외 120 · 나머지 140은 주석·import 줄 |
| 시험 파일 읽기·스윕 줄 | §10 `census-fs` 명령 | 49 | 운반 후보 48 = 목록 30(14파일) + 제외 18 · 나머지 1은 함수 선언 |
| 시험 상대·`vi.mock` 지정자 | `app/src` 시험 지원 1269파일 AST 스캔 | 6019 | `vi.mock` 류 811 포함 — node·교차 참조 미해석 0을 AT-01이 잠근다 |
| 다른 handoff `gate.json`의 옛 경로 | `rg -l 'src/main/\|src/shared/' docs/handoff/0*/gate.json` 중 진행 중 | 5 | 0331·0332·0333·0334·0339 — D-017로 V1 설계 커밋에서 고침 |
| 진행 중 handoff 경로 겹침 | 0319·0321·0323·0338 plan의 `src/main` 표기를 이동 지도에 대조 | 4 | 0319 `background-controller.ts` → agent · 0321 없음 · 0323 `hooks.ts` → agent · 0338 12자리(예 `mcp-config.ts` → node · `app/managed-mcp.ts` → data). 재개 시 이동 지도로 읽는다 |

### 수치 / 전칭 표현 검산

- 재측정 수치: 위 표 전부 HEAD `ebd45d5d`(및 V1 설계 커밋 `dcbcb01`)에서 다시 셌다.
- 내역 합 = 총계: 491 + 371 + 213 = 1075 · 5 + 14 + 2 + 7 = 28 · 1075 + 28 = 1103 · 1120 − 1075 = 45 · 113 − 28 = 85 · 40 + 2 = 42 · 248 + 120 = 368 · 30 + 18 = 48.
- "유일한/항상/절대" 반례 검색: "셸 잔류 = 셸만 실행"은 AT-01 misplaced 0으로 판정한다(임시 TO-BE에서 0). `features/auth` 프로덕션 파일 전량이 `src/data/features/auth`로 함께 이동함을 확인했다(`no-cookie-token.test.ts` 제외 근거).
- 문서 앵커 / 기존 테스트 케이스 존재 확인: 인용한 줄 번호는 HEAD에서 확인했다. VP-09 30파일과 VP-10 3파일은 기준 트리의 옛 자리에 모두 존재한다.
- 인벤토리 기준값: `docs/generated/inventory.md` 표의 수 = `126·29·29·27·16·6·24·40·14`(AT-03 ⑤ 기준).

## 9. Architecture / Data & Control Flow — AS-IS → TO-BE

### AS-IS — 현재 구조와 문제 발생 경로

- 관련 V node: `AR-01`·`AR-02`·`AR-03`
- 현재 책임 소유자: 위치 = `src/main`(셸·두 호스트·공통) + `src/shared`(창·노드 공통 + 단일 주체 일부). 실행 주체 판정 = 그래프 가드.
- 현재 흐름: 진입점 셋 → 값 import 전이 폐포(`reach`) → 금지 디렉토리·패키지 도달 = (e)/(e2)/(e3) 위반. (e3)는 하네스별 폴더에 등록한 입구(`entryFiles`)로만 들어간다.
- 현재 오류 경로: 닿지 않는 파일은 그래프 밖이라 어떤 규칙도 판정하지 않는다(미도달 42).
- 문제의 직접 원인: 위치가 실행 주체를 말하지 않으므로 파일을 열어 보고 그래프를 따라가야 안다.

```text
src/main/index.ts · src/main/app/{agent,data}-host/entry.ts
  → check-ui-thread reach(entry) — 값 import 전이 폐포
  → ALLOWED.e{dirs, packages, agent{…}, data{…, entryFiles}}
  → (e)/(e2)/(e3) 위반 · 그래프 밖 파일은 무판정
```

### TO-BE — 변경 후 목표 구조와 동작 경로

- 관련 V node: `AR-01`·`AR-02`·`MD-01`·`MD-02`
- 변경 후 책임 소유자: 위치 = `src/main`(셸) · `src/agent` · `src/data` · `src/node`(node 쪽 둘 이상) · `src/shared`(창·노드 공통) · preload · renderer. 판정 = 파일별 구역 규칙 + 배치 규칙 + 등록 표.
- 변경 후 흐름: 파일마다 구역 계산(`zoneOf`) → 값 import 한 줄마다 구역 포함 판정 → (e). 진입점 다섯 → 값 도달 결합 → 위치와 대조 → (m). 미도달 파일 → 등록 표 → 종류의 자리.
- 변경 후 오류 경로: 판정할 수 없는 참조는 (e), 등록 없는 미도달 파일은 (m) — 둘 다 fail-closed.
- 유지: 레이어 DAG·feature 교차 금지·`import/no-cycle`·(a)~(l) 규칙 의미·하네스 경계·마이그레이션 append-only·빌드 산출 이름. 대체: (e)(e2·e3) 그래프 판정 → 구역 규칙. 제거: (e3) 진입 규율 · (e)의 `worker_threads` 칸((f)가 갖는다).

```text
src/{main,agent,data,node}/**  ·  ALLOWED.e{entries, shellUsable, zones Z1·Z3~Z8, packages}
  → judgeExecution({files, importsOf, resolve, exists})
      zoneOf(importer) ⊆ zoneOf(target)  — 값 import 한 줄마다 → (e)
      값 도달 결합 = 위치 · 미도달은 ALLOWED.m.unreached → (m)
  → check-ui-thread 위반 목록 → CI
```

### AS-IS → TO-BE Delta

| 비교 축 | AS-IS | TO-BE | 변경 이유 | V / 구현·검증 연결 |
|---|---|---|---|---|
| 책임/소유권 | `src/main` 한 곳에 셸·호스트·공통 | 주체별 디렉토리(이동 지도) | D-001·D-004 | R-01 / VP-01 · `git mv` 1103 |
| data/control flow | 진입점 그래프 전이 판정 | 파일별 구역 + 값 도달 결합 | D-006·D-005 | AR-01 / VP-04 · `check-ui-thread.mjs` |
| state/contract | `ALLOWED.e{dirs,…,agent,data}` | `ALLOWED.e{entries,shellUsable,zones,packages}` + `ALLOWED.m.unreached` | D-006·D-007 | MD-01 / VP-06 · `ui-thread-rules.mjs` |
| error/lifecycle | 그래프 밖 파일 무판정 | 미도달 등록 fail-closed · 판정 불가 참조 막음 | D-007 | AR-01 / VP-04 "(m)" |
| test seam/관측점 | 가드 전체(TS 파싱 + fs)만 | 순수 판정 함수에 import 목록·해석 주입 | D-014 | MD-01 / VP-06 · UT 2파일 |
| 레이어 경계 | `src/main/<레이어>` 요소 | `src/*/<레이어>` + feature·engine 캡처 | D-011 | AR-02 / VP-05 · `eslint.config.mjs` |
| 마이그레이션 | 옛 자리 삭제+추가 = 위반 | `movedFrom` → 새 자리 R100만 통과 | D-010 | AR-01 / VP-04 · `check-migrations-appendonly.mjs` |
| 문서 | `src/main/AGENTS.md` 하나 · ADR-002 최상위 불변식 | `app/src/AGENTS.md` + 주체 넷 · ADR-013 | D-009·D-013 | R-03 / VP-03 |

### 핵심 책임 분리

| 모듈/레이어 | 책임 | 입력/출력 | 누가 import/호출 |
|---|---|---|---|
| `ui-thread-rules.mjs` 판정 절 | 구역·결합·배치 판정(순수) | 파일 목록 · `importsOf` · `resolve` · `exists` · `ALLOWED` → `{violations, findings}` | `check-ui-thread.mjs` · `execution-rules.test.mjs` |
| `check-ui-thread.mjs` | TS 파싱(`collectImports`) · 지정자 해석 · fs · 보고 | 저장소 루트 → 규칙별 위반 | CLI · CI · `execution-boundary.test.mjs` |
| `check-migrations-appendonly.mjs` | 마이그레이션 append-only + 이동 판정 | git diff `--name-status` → 위반 | CLI · CI · release |
| `eslint.config.mjs` · `harness-boundary.mjs` | 레이어·하네스 경계 | 소스 → lint 오류 | `npm run lint` |

## 10. 계약 / 타입 / 강제 지점

| V node / pair | 계약/필드 | SSOT | 누가 | 언제 강제 — 자리 목록 | 자리 검색 명령 · 제외 줄(사유) | 핵심 | 규칙 칸 → UT 입력 칸 | 실패 의미 |
|---|---|---|---|---|---|---|---|---|
| AR-01·R-03 / VP-03·VP-04·VP-07 | 이동한 자리를 가리키는 경로 문자열 | 이동 지도 | 구현자(T2·T3) | [`evidence/census/sites.txt`](evidence/census/sites.txt) 248자리 | 아래 `census` 명령 → 508줄 · 제외 120([`excluded.txt`](evidence/census/excluded.txt) · 사유 [`classified.tsv`](evidence/census/classified.tsv)) | 비핵심 — 값을 바꾸지 않고 넘기는 배선. AT-03 ① · IT-01 실제 트리 · typecheck · VP-07/08이 잡는다 | 해당 없음 | 낡은 경로 → 빌드·가드·문서 불일치 |
| R-04 / VP-09 | 파일 읽기 · 4주체 루트 스윕 시험 자리 | 이동 지도 · 네 주체 루트 | 구현자(T2) | [`evidence/census-fs/sites.txt`](evidence/census-fs/sites.txt) 30자리(14파일) | 아래 `census-fs` 명령 → 49줄 · 제외 18([`excluded.txt`](evidence/census-fs/excluded.txt) · 사유 [`classified.tsv`](evidence/census-fs/classified.tsv)) | 비핵심 — VP-09 30파일과 등록 변이 S1~S4(형제 주체 위반)가 잡는다 | 해당 없음 | 이동 뒤 `ENOENT` · 단일 주체 스캔으로 위생 가드 사각 발생 |
| MD-01 / VP-06·VP-04 | `zoneOf` · `joinSubject` · `KIND_SUBJECT` · `judgeExecution` · `ALLOWED.e` · `ALLOWED.m` | `app/scripts/ui-thread-rules.mjs` | 구현자(T1) | 판정 절 · `ALLOWED.e` · `ALLOWED.m` | 해당 없음(신설) | **C1** — cite "(e) 구역 ⊆ · fail-closed · (m) 결합 · 등록 종류" · oracle `execution-rules.test.mjs` | 아래 MD-01 표 | 경계 위반이 통과하거나 정상 배치가 막힌다 |
| MD-02 / VP-06 | `collectImports` 참조 형태 | `app/scripts/check-ui-thread.mjs:76-142` | 구현자(T1) | 같은 범위 | 해당 없음 | **C1b** — cite "타입 위치 `import('…')` · `new URL`" · oracle `execution-imports.test.mjs` | 아래 MD-02 표 | 참조를 빠뜨려 자리를 잘못 정한다 |
| AR-01 / VP-04 | 마이그레이션 이동 판정 | `app/scripts/check-migrations-appendonly.mjs` | 구현자(T1) | `MIGRATION_PAIRS` · `checkAppendOnly` · git diff 인자 | 해당 없음 | **C2** — cite AC9·D-010 · oracle 기존 UT + IT-01 마이그레이션 | 이름 같은 R100 · R100 아닌 이동 · 다른 이름 · 다른 쌍 · 삭제 · 수정 · 추가 | 머지된 마이그레이션 변경이 이동으로 숨는다 |
| AR-02 / VP-05 | 하네스 소유·버전 경계 | `app/scripts/harness-boundary.mjs` | 구현자(T1) | `owner()` · 버전 판정 · dirname 비교 | 해당 없음 | **C3** — cite AC10 · oracle `execution-lint.test.mjs` | 주체 넷 × 엔진 · 같은 버전 다른 주체 · 입구 아닌 파일 | 엔진·버전 경계가 주체를 건너 새어 나간다 |
| AR-02 / VP-05 | ESLint 요소·규칙 | `app/eslint.config.mjs` | 구현자(T1) | 요소 패턴 · child_process 허용 · git runner 제한 · SDK 버전 · log 콘솔 | 해당 없음 | 비핵심(등록 변이 E1~E5로 잰다) | 해당 없음 | 레이어 위반이 lint를 통과한다 |

census 명령 2종(저장소 루트, `census`: `검색 508줄 · 운반 후보 368 · 목록 248 · 제외 120 · 미분류 0` / `census-fs`: `검색 49줄 · 운반 후보 48 · 목록 30 · 제외 18 · 미분류 0`):

```sh
for E in docs/handoff/0340-execution-subject-layout/evidence/{census,census-fs}; do
  node .agents/skills/handoff-verify/scripts/site_census.mjs --search "$(cat $E/search.txt)" \
    --sites "$(cat $E/sites.txt)" --excluded "$(cat $E/excluded.txt)"
done
```

- 술어 = 불변식의 주어: ① `census`("옮긴 자리를 가리키는 경로")는 `src/(main|shared)` 표기 · 따옴표 안 `(main|shared)/` · `'src'|'..', 'main'|'shared'` 마디 결합(`app/scripts` · 설정 · `app/src`). ② `census-fs`("리터럴 없이 상대 경로로 읽거나 주체 루트를 스윕하는 시험")는 `app/src/{main,shared}` 시험 파일의 `import.meta.url` · `__dirname` · `sourceFiles` · `scanOffenders` · `productionFiles`.
- 제외 사유: `census` 120건 = 합성·임의 문자열 시험 입력 58 · renderer 안 경로 33 · 비이동 실제 경로 시험 입력 18 · 비이동 실제 경로 9 · 기준에도 없던 smoke 표기 2. `census-fs` 18건 = 같은 주체로 함께 이동하거나 잔류해 상대 깊이·대상이 불변인 참조 16 · 인자 전달 내부 헬퍼 2([`census-fs/classified.tsv`](evidence/census-fs/classified.tsv)).
- census가 운반 줄로 세지 않는 import 줄(`app/scripts/**`의 `../../src/main/…` 지정자 등)은 AT-03 ① 코드 스캔이 따옴표 뒤 표기로 잡는다. `app/src` 프로덕션 상대 지정자는 AT-02 ③과 typecheck가, 시험 상대·`vi.mock` 지정자는 AT-01이 잡는다.

### MD-01 규칙 칸 → UT 입력 칸 (`app/scripts/execution-rules.test.mjs`)

| 규칙 칸 | 분기 | UT 입력(구현자가 메모리 트리로 쓴다) |
|---|---|---|
| `zoneOf` 위치 | `src/shared/…` → {main, agent, data, renderer, preload} · `src/node/…` → {main, agent, data} · `src/<r>/…`(r = main·agent·data) · renderer · preload → {r} | 위치마다 1개씩 다섯 + `src/node/shared/x.ts`(node 위치) |
| `zoneOf` 금지 칸 | `dirs` 접두 일치 · `except` 일치는 빠짐 · `files` 정확 일치 · 칸의 `hosts`만 뺌 | Z1 `features/a.ts` · Z3 `infra/db/x.ts` vs `infra/db/file-database.ts` · Z5 `infra/settings-store.ts` · Z7 `adapters/claude/adapter.ts` vs `adapters/claude/settings.ts` · Z8 · 칸과 무관한 경로 |
| `zoneOf` T1 | node `app/` 파일이 `shellUsable` 밖이면 main 제외 · 안이면 유지 · node `app/` 밖이면 유지 | `src/node/app/x.ts` · `src/node/app/host-runtime.ts` · `src/node/infra/x.ts` |
| `joinSubject` | 한쪽 없음 → 다른 쪽 · 같음 → 그대로 · node 쪽 둘 → `node` · 창 쪽 섞임 → `shared` | `(null,'agent')` · `('agent',null)` · `('data','data')` · `('agent','data')` · `('main','node')` · `('agent','renderer')` · `('node','preload')` |
| `KIND_SUBJECT` | `fork-extension` → data · `tooling` → node · 그 밖 → 없음 | 세 kind + 모르는 kind |
| `judgeExecution` (e) | 값 import 구역 ⊄ → 위반 · 타입 전용 → 없음 · 동적 `import()` → 값 · 리터럴 아님 → 위반 · 풀리지 않음 → 위반 · 진입점 없음 → 위반 · 패키지 금지 호스트 → 위반 · `allow` 파일 → 통과 | 분기마다 2파일 트리 하나 |
| `judgeExecution` (m) | 결합 ≠ 위치 → 위반 · 미도달 미등록 → 위반 · 등록이 도달 파일 · 없는 파일 · 모르는 kind · 빈 reason → 위반 · 등록 종류 자리 ≠ 위치 → 위반 · 창 쪽 타입 참조 → shared | 분기마다 트리 하나 · 창 쪽은 renderer · preload 각각 · 정상 짝(위반 0) 하나 |

UT는 TypeScript·`check-ui-thread.mjs`·fs를 import 하지 않는다(목표 0.2초 안팎 — C1 oracle 비용, §19).

### MD-02 규칙 칸 → UT 입력 칸 (`app/scripts/execution-imports.test.mjs`)

| 규칙 칸 | 분기 | UT 입력 |
|---|---|---|
| 정적 import | 기본·이름·네임스페이스 → 값 · `import type` · 이름이 모두 `type` → 타입 전용 · 부작용 import → 값 | 각 1줄 |
| export-from · import-equals · `require()` · 동적 `import()` | 값(타입 export는 타입 전용) · 리터럴 아님 → `literal: false` | 각 1줄 + 비리터럴 1줄 |
| 타입 위치 `import('…')` | `typeOnly: true` | `type T = import('./a').A` |
| `new URL` | 호출 대상 `URL` · 인자 정확히 2개 · 첫 인자 `.`로 시작하는 문자열 리터럴 · 둘째 인자 `import.meta.url` → 값 | 통과 1 + 근접 음성 각 1: 대상 `Foo` · 인자 1개 · 인자 3개 · 첫 인자 변수 · 첫 인자 `'a.txt'`·`'https://…'` · 둘째 인자 `location.href` |

임시 TO-BE 측정에서 `new URL` 조건 항 6개 · 창 쪽 판정의 `preload` 항 · 결합의 `!b ? a` 분기가 입력 없이 살아남았다 — 그래서 근접 음성 · preload 입력 · 결합 분기를 입력 칸에 박았다. `term_mutants.mjs`는 `&&`·`||`·`??` 피연산자 · 삼항·`if` 조건 · 스프레드만 항으로 낸다 — 등록 표·문구 같은 자료 줄은 항이 없고, 그 값은 등록 변이(R·K·J·E·H·G·S)와 실제 트리 시험이 잰다.

- **선언 경계**:
  - 옛 (e3) 진입 규율(데이터 호스트가 하네스별 폴더에 등록한 구성 읽기 입구로만 들어간다)은 승계하지 않는다. 새 규칙은 대상의 구역으로 판정하므로 입구를 지나 어댑터 구현(Z7)에 닿는 줄은 그 줄에서 걸린다(IT-01 "구성 읽기 파일을 지나…"), 입구 목록 자체만 계약에서 빠진다(D-006).
  - 셸 `worker_threads` 금지는 (e)에서 빼고 (f)가 node 쪽 모든 파일에서 막는다(`check-ui-thread.mjs:290-308`).
  - AT-03 코드 스캔은 따옴표 바로 뒤의 경로만 센다 — 템플릿 조각(`${MAIN}…`)·마디 분할(`join('src','main')`)은 세지 않는다. 등록 규칙의 템플릿 경로는 IT-01 실제 트리 시험이(등록 밖 사용 = 위반), 마디 분할은 census가 센다.
  - 문서의 부분 경로 표기(`app/data-host/session-load.ts`처럼 주체 루트 없는 나머지 경로)는 이동 전후 같다 — 나머지 경로가 주체 사이에서 유일하다(AT-02 ① 가족 1:1 짝).
  - 시험 파일은 (e)·(m) 판정 대상이 아니다(`TEST_FILE`) — 자리와 상대·`vi.mock` 지정자 해석은 AT-01이 본다(renderer 내부 가상 모듈 mock은 제외, node·교차 참조는 전수 강제).
- **열린 입력 집합 판정**: (e)는 판정할 수 없는 참조(리터럴 아닌 지정자 · 파일로 풀 수 없는 상대 지정자 · 진입점 부재)를 위반으로 막고, (m)은 등록 없는 미도달 파일과 잘못된 등록을 막는다(fail-closed). 구현 판정을 기준 구현(옛 (e) 의미 + 새 구역)과 시드 고정 생성 트리 120개로 대조한다 — 같음 ≥ 84 · 같은 실패 ≥ 24 · 같은 통과 ≥ 24 · 강화 ≥ 1이고 강화 종류는 정확히 `T1`·`location`(IT-01 "시드 고정 생성 트리").
- 같은 규칙이 여러 레이어에 있으면: 배치 규칙은 가드(`judgeExecution`)가 SSOT이고 AT-01은 다른 코드로 다시 세는 대조자다. 결합·kind 표는 두 곳이 같은 값을 써야 한다 — 어긋나면 AT-01이 실제 트리에서 red.
- 선택적 필드 의미: 등록의 `reason` 미지정·빈 문자열 → 위반. 패키지 칸 `allow` 미지정 → 허용 파일 없음.
- 시간·부하에 기대는 시험: 해당 없음.
- 창 밖 정정: 해당 없음.

## 11. 구현 설계

구현 순서: `0340` 보호 시험 3파일(`app/scripts/execution-{layout,boundary,lint}.test.mjs`) 복사 → T2 원자적 이동(1103 파일 `git mv` + 프로덕션·시험 상대·`vi.mock` 지정자 전수 갱신 + 타 handoff 보호 시험 사본 4파일을 같은 이동 단위의 1:1 삭제·추가 짝으로 동기화) → T1 가드·도구 → T2 등록·회귀 → T3 문서. **AT-02(`move-only.mjs`)는 스쿼시가 아니라 구현 커밋마다 개별 판정**하므로 `git mv`와 상대 지정자 갱신을 다른 커밋으로 쪼개거나 타 handoff 사본을 이동 전에 먼저 추가하지 않는다(`짝 없는 추가`·미해석 지정자로 실패).

| 변경/신규 파일 | 책임 | 변경 내용 | 테스트 seam |
|---|---|---|---|
| `app/src/**` 1103 파일 + 잔류 참조처 | 이동 | 이동 지도대로 `git mv` · 프로덕션·시험 상대 지정자 및 `vi.mock` 류 문자열 갱신(프로덕션은 모듈 지정자 토큰만 변경) | AT-01 · AT-02 · typecheck |
| `app/scripts/ui-thread-rules.mjs` | 규칙 표 · 판정 순수부 | 아래 "판정 절" · `ALLOWED.e`·`ALLOWED.m` · `RULES.e` 문구와 `RULES.l` 뒤 `RULES.m` 신설(사전순 유지) · 옛 경로 3곳(`:31`·`:44`·`:49`) · `MAIN` 접두 66자리를 주체별 접두로(`R4`·`R4b`·`R14` 위쪽에 동명 리터럴 주석 금지) | UT `execution-rules` · IT-01 |
| `app/scripts/check-ui-thread.mjs` · `.test.mjs` | 수집 · 해석 · 보고 · 기존 규칙 시험 | `collectImports`에 타입 `import('…')`·`new URL` · 대상 = 네 node 루트 · `judgeExecution` 호출 · `reach()`는 (f)용 유지. `.test.mjs`는 IT-01로 대체된 옛 `(e)·(e2)(e3)` 블록(`:249-484`)만 덜고 `BASE`/`tree`를 5진입점·주체 도달로 맞춰 나머지 규칙 제목·단언 유지(D-018) | UT `execution-imports` · IT-01 · VP-07 |
| `app/scripts/check-migrations-appendonly.mjs` | 이동 판정 | `MIGRATION_PAIRS`에 `movedFrom` · `LIST_OWNERS` 데이터 자리 · `checkAppendOnly(lines, pairs = MIGRATION_PAIRS)` · git diff `'--relative', '-M100%'` + 쌍의 `dir`·`movedFrom` pathspec | 기존 UT · IT-01 |
| `app/scripts/harness-boundary.mjs` | 하네스 경계 | 소유 정규식을 주체 넷으로 · 최상위 `subjectFree`로 버전·dirname 비교 | IT-02 |
| `app/eslint.config.mjs` | 레이어 경계 | 아래 "ESLint" (`src/shared` 포함 유지) | IT-02 |
| `app/scripts/check-doc-inventory.mjs` · `.test.mjs` | 인벤토리 | `protocol.ts` → `src/node/shared/protocol.ts` · 슬라이스·contracts·handlers 네 루트 합집합(중복 제거) · 마이그레이션 `src/data/…` · fixture 경로 · `docs/generated/inventory.md` 재생성(수 동일 — AT-03 ⑤) | 기존 UT · VP-08 |
| `app/electron.vite.config.ts` · `tsconfig.{node,web,test}.json` | 빌드 | 입력 값(키 유지) · include를 `src/{main,agent,data,node}/**/*` + `src/shared/**/*`로 | typecheck · CI 빌드 |
| `app/scripts/{test-pools,check-test-budgets,vitest-setup,smoke-*,stage-*,…}` | 도구 경로 | `census/sites.txt` 해당 자리 · `stage-d-shell/probe.ts` import | VP-07·VP-08 · AT-03 ① |
| 경로·파일 읽기·스윕을 쓰는 기존 시험 | 회귀 | `census/sites.txt`(문자열, `migrate.test.ts`·`io-git-guard.probe.testfixture.ts`·`product-identity.test.ts` 신규 `AGENTS.md` 목록 포함) + `census-fs/sites.txt`(파일 읽기 7파일 상대 경로 + 위생·배선 스윕 7파일 네 주체 루트 합집합). 제목 불변 | VP-07·VP-09 · S1~S4 · CI `npm test` |
| `app/scripts/execution-{layout,boundary,lint}.test.mjs` | 보호 시험 사본 | 원본 그대로 복사 | — |
| `app/scripts/execution-{rules,imports}.test.mjs` | UT(신규) | §10 입력 칸 | VP-06 |
| 다른 handoff 보호 시험 사본 4파일 | 회귀 | `git mv`와 같은 커밋에서 V1이 고친 원본 바이트 그대로 새 대상 자리에 둔다(0333 · 0334 2 · 0339 1) | VP-10 · check-handoff 사본 대조 |
| 문서(T3) | 현재 상태 | 아래 "문서" (`src/main/AGENTS.md`도 `execution-model.md`·`check-ui-thread` 언급 유지) | AT-01 · AT-03 · VP-07 |

### 판정 절 — `ui-thread-rules.mjs` (`RULE_IDS` 바로 뒤)

```js
export const NODE_SIDE = ['main', 'agent', 'data', 'node']
const KIND_SUBJECT = { 'fork-extension': 'data', tooling: 'node' }
const mixedSubject = (a, b) => (NODE_SIDE.includes(a) && NODE_SIDE.includes(b) ? 'node' : 'shared')
export const joinSubject = (a, b) => (!a ? b : !b ? a : a === b ? a : mixedSubject(a, b))
// zoneOf(file, e = ALLOWED.e) → Set<host>
// judgeExecution({ files, importsOf, resolve, exists, allowed = ALLOWED })
//   → { violations: [{ rule: 'e' | 'm', file, line, detail }], findings: [{ rule, file, line, detail, ok }] }
```

- 네 줄은 prettier 뒤에도 한 줄씩이어야 한다(등록 변이 K1·K2·J1 앵커). 판정 절이 `:354`를 넘기면 C1 범위를 `[구현자 기입]`에 적는다(검증자가 좌표를 고친다).
- `check()`는 `importsOf: (f) => load(f).imports` · `resolve: (f, s) => resolveSpecifier(root, f, s)` · `exists: (p) => existsSync(join(root, p))`를 넘기고, 결과를 기존 `fail`·`found` 형태로 옮긴다.
- `RULES.m`(`RULES.l` 바로 뒤): `{ title: '실행 주체 배치', ask: '배치 규칙(값으로 닿는 호스트의 결합)', route: '`src/<주체>/` — 닿지 않는 파일은 `ALLOWED.m.unreached` 에 등록' }`.

### `ALLOWED.e`·`ALLOWED.m` (prettier 여러 줄 형식으로 쓴다)

```js
e: {
  entries: { main: 'src/main/index.ts', agent: 'src/agent/app/agent-host/entry.ts',
             data: 'src/data/app/data-host/entry.ts', preload: 'src/preload/index.ts',
             renderer: 'src/renderer/src/main.tsx' },
  shellUsable: ['src/node/app/host-runtime.ts', 'src/node/app/host-shell-client.ts',
                'src/node/app/native-settings-lifecycle.ts'],
  zones: [
    { id: 'Z1', hosts: ['main'], dirs: ['features/', 'adapters/', 'infra/db/'] },
    { id: 'Z3', hosts: ['agent'], dirs: ['infra/db/'], except: ['infra/db/file-database.ts'] },
    { id: 'Z4', hosts: ['agent'], dirs: ['app/data-host/'] },
    { id: 'Z5', hosts: ['agent'], files: ['infra/settings-store.ts', 'infra/config/secret-store.ts', 'infra/config/secret-file.ts'] },
    { id: 'Z6', hosts: ['data'], dirs: ['app/agent-host/'] },
    { id: 'Z7', hosts: ['data'], files: ['adapters/claude/adapter.ts', 'adapters/claude/mock.ts', 'adapters/opencode/index.ts',
      'adapters/opencode/v1/index.ts', 'adapters/opencode/v1/adapter.ts', 'adapters/opencode/v1/server.ts'] },
    { id: 'Z8', hosts: ['data'], files: ['infra/shell/shell-runner.ts'] }
  ],
  packages: [
    { names: ['better-sqlite3'], hosts: ['main', 'agent'], allow: { agent: ['infra/db/file-database.ts'] } },
    { names: ['electron-store'], hosts: ['agent'] },
    { names: ['child_process', 'node:child_process', '@anthropic-ai/claude-agent-sdk', '@opencode-ai/sdk'], hosts: ['data'] }
  ]
},
m: { unreached: [ /* evidence/unreached.tsv 42행 — { file, kind: 'fork-extension' | 'tooling', reason } */ ] }
```

- 칸의 `dirs`·`files`·`except`·`allow`는 `src/<주체>/` 아래 나머지 경로다 — 어느 주체 자리에 있든 같은 나머지 경로면 같은 칸이다.
- Z2(셸 패키지)는 `packages` 첫 행이다. `packages` 둘째 행은 한 줄(`{ names: ['electron-store'], hosts: ['agent'] }`)로 두어 등록 변이 `R12` 앵커와 일치시킨다.

### ESLint (`app/eslint.config.mjs`)

- `files`: `['src/{main,agent,data,node}/**/*.ts', 'src/shared/**/*.ts']`, `boundaries/include`: `['src/{main,agent,data,node}/**/*', 'src/shared/**/*']` (`src/shared` 누락 금지 — L3 `src/agent/shared` → `src/shared` 해석에 필요). 요소: `main-root` `src/main/*.ts` · `shared` `src/*/shared` · `app` `src/*/app` · `adapter-common` `src/*/adapters/common` · `adapter-impl` `src/*/adapters/*`(capture `['subject','engine']`) · `adapters` `src/*/adapters` · `features` `src/*/features/*`(capture `['subject','feature']`, 여러 줄 객체) · `contracts` `src/*/contracts` · `infra` `src/*/infra` · `shared` `src/shared`. 규칙은 feature·engine만 비교한다.
- `child_process` 허용: `src/agent/infra/git/gateway.ts` · `src/agent/infra/git/runner.ts` · `src/agent/adapters/opencode/v1/server.ts` · `src/*/features/plugins/**` · `src/node/infra/shell/shell-runner.ts` · 시험.
- Git runner 제한 경로는 네 주체 루트(`./src/main`·`./src/agent`·`./src/data`·`./src/node`)마다 `from: './src/agent/infra/git/runner.ts'` zone을 둔다. SDK 버전 ignores `src/*/adapters/opencode/v1/**`. 콘솔 허용 `src/*/infra/log/**/*.ts`.

### 하네스 경계 (`app/scripts/harness-boundary.mjs`)

```js
/\/src\/(?:(?:main|agent|data|node)\/(?:adapters|app\/harnesses|features\/(?:harnesses|extensions)|shared\/harnesses)|shared\/harnesses|renderer\/src\/features\/[^/]+\/harnesses)\/([^/]+)(?:\/|$)/
const subjectFree = (file) => file.replace(/\/src\/(?:main|agent|data|node)\//, '/src/<node>/')
```

`subjectFree`는 모듈 최상위에 두고(prettier가 한 줄로 둔다 — 등록 변이 H2 앵커) 버전 판정과 dirname 비교에 쓴다.

### 마이그레이션 쌍 (`app/scripts/check-migrations-appendonly.mjs`)

```js
{ dir: 'src/data/infra/db/migrations', source: 'src/data/infra/db/migrate.ts', movedFrom: 'src/main/infra/db/migrations' },
{ dir: 'src/data/features/plugins/mail/migrations', source: 'src/data/features/plugins/mail/store/migrate.ts',
  movedFrom: 'src/main/features/plugins/mail/migrations' }
```

`checkAppendOnly`는 `movedFrom` → `dir`의 같은 이름 `R100`만 통과시키고, git diff는 `--relative`·`-M100%`와 `MIGRATION_PAIRS.flatMap((pair) => [pair.dir, pair.movedFrom])` pathspec을 쓴다.

### 문서 (T3)

| 파일 | 내용 |
|---|---|
| `app/src/AGENTS.md` + `CLAUDE.md`(`@AGENTS.md\n`) 신규 | node 쪽 네 자리 공통 — 레이어 DAG · 레이어↔디렉토리 매핑(`src/<주체>/…`) · feature 슬라이스 · 두 강제 규칙 · 작업 규칙 · 원격 요청 Chromium 스택 · 배치 요약(실행 모델 링크) |
| `app/src/main/AGENTS.md` 재작성 | 셸 가이드 — 역할 · 진입점 · Z1·Z2 · `shellUsable`·T1 |
| `app/src/agent/AGENTS.md` + `CLAUDE.md` 신규 | 역할 · 진입점 · Z3~Z5 · 패키지 · `app/chat-turn/` 분해 · 단일 턴 이벤트 파이프라인 |
| `app/src/data/AGENTS.md` + `CLAUDE.md` 신규 | 역할 · 진입점 · Z6~Z8 · 패키지 · 미도달 `fork-extension` 등록 · 마이그레이션(`movedFrom`) · 스케줄러·예약 작업 |
| `app/src/node/AGENTS.md` + `CLAUDE.md` 신규 | node 쪽 둘 이상이 쓰는 코드 · 위치 구역·T1 · 공용 호스트 인프라 · `tooling` 등록 |
| `docs/decisions/013-execution-subject-layout.md` 신규 | ADR-002 링크 · 문제 → 선택지(A·B) → 선택(A + node) → 포기 → invariant(최상위 불변식 대체만) |
| `docs/decisions/002-feature-slice-boundaries.md` | 상단 `> superseded by [ADR-013](013-execution-subject-layout.md) — 최상위 불변식만, 레이어 DAG·슬라이스 규칙 유지` |
| `docs/decisions/README.md` | 012 행("실행과 상태를 셸 밖 두 호스트로 나눈다", 기존 누락) · 013 행 · 002 행 관련 → `app/src/AGENTS.md` |
| `docs/arch/execution-model.md` | 실행 주체 표의 자리 · 진입점 경로 · (e) 표 → 구역 표 · 경로 표 (m) 행 · "새 코드를 어디에 두는가" |
| root `AGENTS.md` · `app/AGENTS.md` | `app/src/main/` 행 → `app/src/` 행 + 주체 디렉토리 행 · 모듈 레이아웃의 main 경로 표 · `:57` "TRD §1.2" → ADR-013 |
| 그 밖 현재 상태 문서 | `src/main/AGENTS.md` 링크 · 옮긴 경로(`docs/arch/backend/{auth,overview,runtime-ipc}.md` · `docs/guides/closed-network-extensions.md` 등 — AT-03 ①이 남은 곳을 낸다). ADR 본문·지난 기록·시험 fixture는 고치지 않는다 |

옛 `src/main/AGENTS.md` 절 → 새 자리(하나씩):

| 옛 절 | 새 자리 |
|---|---|
| 머리말 | `app/src/AGENTS.md` 머리말 + `src/main/AGENTS.md` 셸 역할 |
| 레이어 DAG · 레이어↔디렉토리 매핑 · feature 수직 슬라이스 · 두 가지 강제 규칙 · 작업 규칙 · 원격 요청은 Chromium 스택으로만 | `app/src/AGENTS.md` |
| `app/chat-turn/` 분해 · 단일 턴 이벤트 파이프라인 | `src/agent/AGENTS.md` |

코드 주석의 `src/main/AGENTS.md` 링크(9곳 — `turn.ts:212` 등)는 해당 절의 새 자리로 바꾼다. 주석 변경은 AT-02 ③(주석 제외 토큰열)에 걸리지 않는다.

### 테스트 가능성

- 별도 순수 파일: 판정 절은 TS·fs를 쓰지 않는다(D-014). `execution-rules.test.mjs`는 `ui-thread-rules.mjs`만 import 한다.
- 기존 메커니즘 재사용: `reach()`는 (f) 판정에 남는다 — 진입점 경로만 새 자리로.
- 관측 지점: `check()` 결과의 규칙별 `fail`·`found` · `--list`.

## 12. End-to-end 영향

### producer → consumer

```text
이동 지도(move-map.tsv) → git mv · 지정자 갱신 → 빌드 입력·tsconfig·vitest·가드 → CI · 에이전트 문서
```

- producer 기준: 이동 지도와 등록 표가 자리의 정본이다.
- consumer 파생 규칙: 가드·ESLint·하네스 경계는 나머지 경로로 레이어·칸을 판정한다(주체 무관). 인벤토리는 네 루트 합집합으로 센다.
- 파생 가능한 합성값이 정본을 우회하지 않는가: AT-01이 가드와 다른 코드로 배치를 다시 세 등록·지도·규칙의 어긋남을 잡는다.

### 부팅/등록/초기화 변경 시 기존 소비처

| 기존 소비처 | 값 증가/변경 시 영향 | 회귀 AC |
|---|---|---|
| `electron.vite.config.ts` 입력 | 값만 바뀌고 키 그대로 → `out/main/{index,data-host,agent-host}.js` 이름 불변 | AC12(CI 빌드 · smoke-hosts) |
| `app/shell/host-supervisor.ts`의 호스트 기동 경로 | 산출 이름 불변이라 변경 없음 | AC12(smoke-hosts) |
| vitest 풀 분류(`test-pools.mjs`)·`vitest-setup.mjs` 경로 | 경로 문자열 갱신 | AC12(VP-07) |
| 다른 handoff 게이트 | `gate.json` 대상·pair 경로를 이번 커밋에서 갱신(D-017) | AC12(VP-10) |

## 13. Lifecycle / 오류 / 정리

- 생성/시작 · 취소/중단 · 종료/crash · retry/timeout: 해당 없음 — 런타임 동작 불변(D-003).
- cleanup/rollback: 이동은 `git mv`라 되돌리기는 revert 하나다.
- **다중 저장소 쓰기**: 판정·상태의 사본이 사는 곳 — `plan.md` · `INDEX.md` 보드 · `gate.json` · 다른 handoff `gate.json`·보호 시험 원본(D-017). 설계 커밋 하나에 함께 담아 부분 상태를 남기지 않는다.

## 14. 성능 / 상한 / 최적화

- 새 출력의 `원천 상한 × 배치 상한`: 해당 없음.
- 가드 실행 시간: (e)를 import 줄 단위 판정으로 바꿔도 파싱은 그대로 한 번이다. 실제 트리 `run([])`은 IT-01 안에서 측정된다(IT-01 전체 5.6초, 컨테이너).
- 구조적 목표: 이동 1103 · 셸 잔류 45 — 이동 지도로 고정(D-012).

## 15. 외부 구현 포트 / 문서 계약 (해당 시)

- 외부/배포가 구현할 port: 폐쇄망 포크의 확장 배선(`createPluginBindings`)은 새 경로 `src/data/app/deployment/plugins.ts`를 쓴다. 포크가 더하는 미도달 파일은 `ALLOWED.m.unreached`에 `fork-extension`으로 등록해야 한다 — `docs/guides/closed-network-extensions.md`가 안내한다.
- shape·semantics 검증: 등록 형식은 IT-01 "(m)" 시험이 잠근다.

## 16. 기존 결정·규칙과의 관계

| 기존 결정/규칙 | 출처 | 본문에서 건드리는 문장 | 결과 |
|---|---|---|---|
| ADR-002 최상위 불변식 | `docs/decisions/002-feature-slice-boundaries.md` | §11 문서 · D-013 | 변경 — ADR-013이 대체(레이어 DAG·슬라이스·엔진명 규칙 유지) |
| ADR-012 실행 주체 셋 | `docs/decisions/012-execution-contexts.md` | §9 TO-BE | 유지 — 위치가 그 주체를 따른다 |
| ADR-003 원격 요청 Chromium 스택 | `docs/decisions/003-electron-network-stack.md` | §11 `app/src/AGENTS.md` | 유지 — 절만 옮긴다 |
| 레이어 DAG · feature 교차 금지 · `import/no-cycle` | `app/src/main/AGENTS.md` · `eslint.config.mjs` | §11 ESLint | 유지 — 주체 넷에 같은 규칙(D-011) |
| (a)~(l) 프로세스 경계 규칙 의미 | `ui-thread-rules.mjs` · `docs/arch/execution-model.md` | §11 등록 경로 | 유지 — 경로만 갱신 |
| (e)(e2·e3) 그래프 검사 · 구 블록 시험 | 0324 · `check-ui-thread.mjs:365-466` · `.test.mjs:249-484` | §10 · §11 · D-006·D-018 | 변경 — 구역 규칙·IT-01로 대체(시드 대조) |
| node 쪽 위생·배선 스윕 시험(전역 fetch·창 생성자·소켓·git·오류 보고·인증 배선) | `app/src/main/**/*.test.ts` 7파일 | §10 `census-fs` · §11 · D-018 | 유지 — 네 주체 루트 합집합을 스캔(S1~S4 잠금) |
| 마이그레이션 append-only | `app/AGENTS.md` DB 정책 | §11 · D-010 | 유지 — 정확 이동만 허용 |
| renderer 4-layer · 그룹 격리 | `app/src/renderer/AGENTS.md` | §6 비범위 | 유지 — 옛 `src/shared` 7파일이 `renderer/src/shared`로 들어갈 뿐 |
| 문서 인벤토리 규칙 | `docs/AGENTS.md` 작성 규칙 2 | §11 · D-016 | 유지 — 수 동일 |

## 17. 리스크 / 트레이드오프

| 리스크 | 완화/결정 |
|---|---|
| 큰 이동 diff에 동작 변경이 섞인다 | AT-02 ③이 프로덕션 토큰열을 대조한다(다른 토큰은 모듈 지정자뿐) |
| 진행 중 다른 handoff와 경로 충돌 | 0331~0334·0339 `gate.json`을 V1 설계 커밋에서 갱신(D-017). 0319·0323·0338은 재개 시 이동 지도로 읽는다 |
| 옛 진입 규율을 잃어 하네스 폴더의 새 파일이 데이터 호스트에 새어 든다 | 새 파일이 어댑터 구현을 값으로 끌어오면 Z7에 걸린다. 구현 파일 목록 밖의 새 SDK 사용은 패키지 칸이 막는다 |
| 단일 디렉토리 위생 스윕이 옮긴 3개 주체를 놓친다 | `census-fs`로 스윕·파일 읽기 시험 전수를 잡고 VP-09 + 형제 주체 위반 변이 S1~S4로 잠근다(D-018) |
| 폐쇄망 포크의 경로가 깨진다 | `closed-network-extensions.md` 경로 갱신 · 등록 형식 안내 |

- 되돌리기 어려운 결정: 디렉토리 이름(D-004 — 사용자 결정). 나머지는 revert 하나로 되돌린다.
- 신규 의존성: 없음.

## 18. 영향 받는 파일 / 문서

- `app/src/**` — 이동 1103(이동 지도) · 상대·`vi.mock` 지정자와 `census-fs` 자리를 고치는 잔류·이동 파일.
- `app/scripts/` — `ui-thread-rules.mjs` · `check-ui-thread.mjs` · `check-ui-thread.test.mjs` · `check-migrations-appendonly.mjs` · `harness-boundary.mjs` · `check-doc-inventory.mjs` · `census` 목록의 도구 스크립트 · 신규 UT 2 · 보호 시험 사본 3.
- `app/eslint.config.mjs` · `app/electron.vite.config.ts` · `app/tsconfig.{node,web,test}.json`.
- `AGENTS.md` · `app/AGENTS.md` · `app/src/AGENTS.md`(신규) · `app/src/{main,agent,data,node}/{AGENTS,CLAUDE}.md`.
- `docs/decisions/{002,013,README}` · `docs/arch/execution-model.md` · AT-03이 내는 그 밖 현재 상태 문서 · `docs/generated/inventory.md`(재생성).
- 설계 커밋(V1 + V1 rev 2): `docs/handoff/0340-execution-subject-layout/**` · `docs/handoff/INDEX.md` · `docs/handoff/{0331,0332,0333,0334,0339}-*/gate.json` · 0333·0334·0339 보호 시험 원본.

## 19. 게이트와 시간 분배

### 시간 분배

컨테이너 실측 × 3 = 사용자 PC 추정(2-vCPU 개발 컨테이너에서는 V1 16파일 VP-09 30.0s → 30파일 VP-09 42.6s, S1~S4 단독 4건 합 7.7s로 측정되어 기준 컨테이너 환산 VP-09 ≈ 6.8s · S1~S4 기준+변이 ≈ 4.9s).

| 작업 | pair 시험(컨테이너) | 핵심 자리 × 항 변이 수 × oracle 시간 · 등록 변이 | 합(×3 + 멈춤 여유) | 예산 |
|---|---|---|---|---|
| T1 — 가드·도구 | VP-06 ~0.8s · VP-04 5.6s · VP-05 2.4s | C1 ~100 × 0.2s · C1b ~13 × 0.6s · C2 8 × 0.7s · C3 1 × 2.4s = 35.8s · 등록 25개 ≈ 28.3s · oracle 기준 실행 ≈ 6.7s | ≈ 260 s | 300 s |
| T2 — 이동·회귀 | VP-07 ~13s · VP-08 14.8s · VP-01 1.5s · VP-02 7.1s · VP-09 6.8s · VP-10 2.2s | R14 1 × 1.5s · S1~S4 4건(기준+변이 ≈ 4.9s) | ≈ 160 s | 240 s |
| T3 — 문서 | VP-03 0.1s | — | ≈ 0.3 s | 30 s |
| 전체 | 컨테이너 ≈ 131.5 s (2-vCPU 실측 환산 ≤ 235 s) | | **≈ 420 s** | **600 s** |

- 측정 방법: 기존 시험은 실제 실행(VP-09 16→30파일 증분과 S1~S4 oracle 4건은 현재 트리에서 vitest 실측), 새 시험·변이는 임시 TO-BE에서 `gate.mjs`와 같은 방식(`mutate.mjs` 한 번에 하나)으로 실행, 항 변이 수는 임시 TO-BE 변경 줄에 `term_mutants.mjs`를 적용해 셌다. 멈춤 여유 25초는 변이가 무한 루프를 만들 때 oracle 파일별 `--test-timeout`이 끊는 시간의 여유분이다.
- 예산을 넘던 안과 줄인 방법: C1 oracle을 IT-01(5.6초)에서 순수 UT(0.2초 목표)로 좁혔다 · `check-test-budgets.test.mjs`(100초 이상)와 DB 네이티브 ABI가 필요한 `migrate.test.ts`는 CI로만 돈다 · C3 oracle에서 `harness-boundary.test.mjs`(11초)를 빼고 IT-02로 잰다 · 등록 변이 oracle은 IT-01·S4를 이름 패턴으로 좁혔다.

### gate.json

정본은 [`gate.json`](gate.json)이다. 요지:

- `base` `ebd45d5d7180634139ea36f9c54f552789bab1ee` · `cwd` `app` · `budgetSeconds` 600.
- 보호 시험 5: AT-01 → `app/scripts/execution-layout.test.mjs` · AT-02·AT-03 → 원본 자리 그대로 · IT-01 → `app/scripts/execution-boundary.test.mjs` · IT-02 → `app/scripts/execution-lint.test.mjs`.
- pair 10(§7-A 표와 같다). VP-07: `check-ui-thread` · `harness-boundary` · `git-boundary` · `check-doc-inventory` · `check-migrations-appendonly` · `test-pools` · `check-product-naming` · `measure-ui-inputs` · `history-seed` · `test-spawn-trace` · `smoke-hosts`의 `.test.mjs`. VP-09: 문자열 자리 16 + 파일 읽기·4주체 스윕 14 = 30파일(agent 7 · node 13 · data 4 · main 4 · renderer 2). VP-10: `src/data/app/data-host/session-load.refresh.test.ts` · `src/data/features/history/native-sync.legacy-raw.test.ts` · `src/data/app/managed-mcp.cli.integration.test.ts`.
- 핵심 자리 4(전부 T1): C1 `scripts/ui-thread-rules.mjs` 1-354 · C1b `scripts/check-ui-thread.mjs` 76-142 · C2 `scripts/check-migrations-appendonly.mjs` 1-247 · C3 `scripts/harness-boundary.mjs` 1-143. 범위는 기준 좌표다 — 구현으로 줄이 늘면 검증자가 고친다.
- 등록 변이 30: 구역·진입점·패키지 칸 R1~R13(R4b 포함, R12는 `names: ['electron-store'], hosts: ['agent']` 고유 앵커) · kind·결합 K1·K2·J1 · ESLint E1~E5 · 하네스 H1·H2 · 마이그레이션 G1 · 등록 종류 R14(T2, oracle AT-01) · 위생 스윕 형제 주체 위반 S1~S4(T2, `mode: 'append'`). 앵커는 §11의 처방 문자열이다 — 앵커가 없으면 SKIP이고 게이트를 막는다.

### 그 밖의 gate

- 적용할 하위 가이드: `app/AGENTS.md §better-sqlite3 ABI · 제약 환경 게이트 가이드` — 게이트는 `node --test`·`node node_modules/vitest/vitest.mjs run`만 쓴다(ABI 중립).
- 구현 마지막: 전체 게이트 PASS + `npm run lint && npm run typecheck` · CI(`ci.yml` — `npm test`의 `check-test-budgets.test.mjs`·`migrate.test.ts` · 빌드 + `smoke-hosts`·`smoke-preload` · `check-ui-thread`·`check-compositor-rules` CLI)는 GitHub Actions. 0333 `claude-input.cli.integration.test.ts`는 root 실행에서 실패하는 기준선이라 게이트 밖(CI)에서 본다.
- 사람 실기: 없음.

## READY self-review

- [x] Decision Ledger의 ACTIVE가 0334 사용자 결정 넷을 보존하고, 조건절("새 기준을 추가")을 대체로 재해석하지 않았다(D-001).
- [x] Part I만 읽어도 완료 상태가 이해되고, 각 동작이 AC와 Technical Design에 연결된다.
- [x] Technical Design에 AS-IS·TO-BE가 같은 축으로 있고, Delta의 각 변경이 파일·AC에 추적된다.
- [x] 수치·문서 앵커·기존 시험 인용을 HEAD `ebd45d5d`(및 V1 `dcbcb01`)에서 실측했다(§8).
- [x] 각 AC가 실행 가능한 동작 기준·보호 시험·프로덕션 도달 경로를 가진다.
- [x] Baseline V이고 모든 NEW node에 같은 레벨 REQUIRED pair, INHERITED R-04·AR-03에 REGRESSION pair가 있다.
- [x] 보호 시험 원본이 `tests/`에 있고 현재 코드에서 실패함을 확인했다(설계 커밋에 사본 없음).
- [x] §10 census 2종(`census` · `census-fs`) 모두 미분류 0 · 핵심 자리마다 원문 인용과 좁은 oracle · 규칙 칸 분기마다 UT 입력.
- [x] 시간 분배 합 ≈ 420초 ≤ 600초 · `gate.mjs 0340 --dry-run` 형식 오류 0.
- [x] 선언 경계는 측정한 것만 적었다. 가드는 fail-closed이고 시드 고정 생성 트리 대조가 있다.
- [x] 부팅·등록 소비처(빌드 입력 키·호스트 기동 경로)를 확인했다. one-way door는 디렉토리 이름(사용자 결정)뿐이다.
- [x] INDEX 후보 표의 이 행을 승격하고 단계 3 행은 그대로 둔다. 사람 실기로 미룬 순수 로직이 없다.
- [x] 게이트 명령이 `app/AGENTS.md`의 ABI 중립 규칙과 충돌하지 않는다.
- [x] `ACTIVE 결정 ↔ AC` 대조를 §3 갱신 메모에 적었다.

---

> **[구현자 기입]** 이하는 구현 턴에서 채운다. 절차 정본은 [`handoff-impl/SKILL.md`](../../../.agents/skills/handoff-impl/SKILL.md).

## [구현자 기입] 구현 보고 (r1)

| 필드 | 내용 |
|---|---|
| 구현 보고 | 이동 지도 1,103파일 `git mv`·AST 지정자 갱신(1,528건) + 다른 handoff 보호 시험 사본 4건 동기화, T1 가드·규칙·ESLint·하네스 경계·마이그레이션 R100 이동 판정 + UT 2종, T2 설정·스크립트·`census`/`census-fs` 30파일 및 4주체 위생 스윕 갱신, T3 주체별 `AGENTS.md`·ADR-013·현재 상태 문서·인벤토리 재생성까지 완료했다. |
| 게이트 결과 | [`evidence/gate/r1.md`](evidence/gate/r1.md) — **PASS** (`341s / 600s`, 보호 시험 `5/5` 동일, pair `10/10` 통과, 변이 `126/126` red · `green 0` · `SKIP 0`, 찾은 것 0). |
| 설계 대비 차이 | 없음 — V1 rev 2 기준선(D-001~D-018)과 처방 앵커·배치 규칙을 그대로 구현했다. `ipc-integration.test.ts:111` `CHILD_PROCESS_IMPORT` 는 side-effect `import 'node:child_process'`(S4)까지 잡도록 `(?:from\|import)` 로 일반화했다(제목 불변). |
| Product/UX 파생 검토 | 런타임 동작·빌드 산출 이름(`out/main/{index,data-host,agent-host}.js`, `out/preload/index.js`) 불변. 폐쇄망 포크 확장 경로(`src/data/app/deployment/plugins.ts`)와 `ALLOWED.m.unreached` `fork-extension` 등록 절차를 `docs/guides/closed-network-extensions.md` 및 `app/src/data/AGENTS.md` 에 반영했다. |
| 발견 | `app/src/node/app/managed-mcp-document-contract.test.ts` 의 가상 픽스처 경로가 이동 뒤 `src/node/app/deployment/` 를 가리켜 `src/data/app/deployment/` 로 교정했다. `check-ui-thread.test.mjs:6` 미사용 `existsSync` import 1건을 제거해 ESLint error 0을 맞췄다. |

- 테스트 파일 규칙: 보호 시험 사본 3파일(`app/scripts/execution-{layout,boundary,lint}.test.mjs`)과 다른 handoff 보호 시험 사본 4파일 바이트 동일 유지 · UT 2파일(`app/scripts/execution-{rules,imports}.test.mjs`) 추가 · `app/src` 테스트 제목 불변(`move-only.mjs` 0 위반).
- CI: 로컬 ABI-중립 확인 완료 — `npm run typecheck`(node·web·test 0 error) · `npx eslint ./src ./scripts`(0 error) · `check-ui-thread` OK · `check-compositor-rules` OK · `npx electron-vite build` + `smoke-preload` OK. `better-sqlite3` Node ABI 가 필요한 `migrate.test.ts` · `smoke-hosts` 와 전체 `npm test` 는 push 뒤 GitHub Actions(`ci.yml`)에서 확인한다.
- 대상 커밋: `(r1 구현 — 좌표는 INDEX)`

---

## [검증자 기입] 파생 이슈

| # | 이슈 | 출처 | 처리 | 상태 |
|---|---|---|---|---|
| 1 | `smoke-native-plugin-skills.mjs:177`의 존재하지 않는 경로 표기(기준 트리부터) | verify1 VP-03 정보 행 | 불필요(범위 밖) | 기록 |
| 2 | AT-01 `isViMock`의 항상 참 항 `callee.arguments === undefined` | verify 1 직접 읽음 | 불필요(판정 불변) | 기록 |
