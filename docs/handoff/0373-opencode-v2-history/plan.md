# Plan — 0373-opencode-v2-history

> 절차 정본은 [`handoff-plan/SKILL.md`](../../../.agents/skills/handoff-plan/SKILL.md), 협업/상태 머신은 [`docs/handoff/AGENTS.md`](../AGENTS.md).
> **문서 순서가 계약이다: Part I Product & UX Contract → Part II Technical Design.**

## 메타

| 항목 | 값 |
|---|---|
| slug | `0373-opencode-v2-history` |
| 작성자 | Claude Code |
| 일자 | 2026-12-30 |
| 매핑 | [0369](../0369-opencode-v2-replacement/plan.md) §11의 '이력과 저장소'. 앞은 [0370 서버](../0370-opencode-v2-server/plan.md) · [0371 채널과 권한](../0371-opencode-v2-channel/plan.md) · [0372 목록과 MCP](../0372-opencode-v2-catalog/plan.md), 이것을 기다리는 것은 '전환'이다 |
| 상태 | READY — **0372가 PASS한 뒤에 구현을 시작한다** |
| V mode | `Baseline V` |
| 기준 V | `none` — 앞의 셋이 모두 PASS하기 전에 쓴 plan이라 상속하지 않는다. 그 보호 시험을 `REGRESSION` pair로 다시 돌린다 |
| 이번 V revision | `V1` |
| 유효 V | `V1` |
| gate | [`gate.json`](gate.json) · 보호 시험 [`tests/`](tests/) 9파일 + 앞 handoff의 21파일 · 시간 예산 600초(사용자 PC) |
| 구현 주체 | **Claude** — 의존성 교체(비기능). 사용자가 바꿀 수 있다 |

# Part I — Product & UX Contract

## 1. Context / 목표

- 해결하려는 문제: 앱은 대화를 열 때마다 OpenCode에 있는 원본을 다시 읽어 앱의 보관본을 맞춘다. 지금 코드는 1.x의 DB 파일을 직접 열어 본다. 2.x는 저장 형식이 다르고, 1.x의 대화를 옮기면서 일부를 버리고, 옮기는 동안에는 그 대화가 없다고 답한다.
- 그대로 두면 생기는 일: 전환한 날 1.x에서 하던 대화를 열면 앞부분이 줄어든다. 옮기는 중에 질문을 보내면 지워진 대화로 여겨 사본을 만든다.
- 완료 후 달라지는 것: 2.x 서버에서 이력을 읽는 모듈이 `app/src/agent/adapters/opencode/v2/`에 생긴다. **앱은 '전환' handoff까지 지금의 1.x로 돈다.** 지금 앱에서 바로 달라지는 것은 없다.
- 성공을 사용자 관점에서 한 문장으로: 전환한 뒤 1.x에서 하던 대화를 열면 그대로 보이고, 이어서 물으면 앞의 대화를 아는 채로 답한다.

## 2. 사용자 의도 / 요구 출처

| 구분 | 내용 | 출처 |
|---|---|---|
| 명시 요구 | "opencode: 2.x 대체" · "첨부 md의 1단계까지만 적용이 목표" | 0369 사용자 턴 1(2026-12-29) |
| 명시 요구 | "369 draft를 ready 전환할 것" — 0369에서 비어 있던 하위 plan을 모두 만든다 | 사용자 턴(2026-12-30) |
| 명시 요구 | 대화는 OpenCode와 앱에 저장하고, 지워진 원본은 앱의 사본으로 잇는다 | 첨부 설계의 요구 4 · 8(0369 D-003) |
| 명시 요구 | 터미널에서 더한 대화가 앱에서 다시 열 때 보인다 · 열기만 해서는 모델을 부르지 않는다 | 0265 D06 · D09 |
| 추론 의도 | 1.x에서 하던 대화는 한 글자도 줄지 않아야 한다 — 추론 | "2.x 대체"는 지난 대화를 버리라는 말이 아니다 |

## 3. Decision Ledger

D-001 ~ D-015는 0369 §3, D-101 ~ D-105는 0370 §3, D-201 ~ D-212는 0371 §3, D-301 ~ D-311은 0372 §3의 번호 그대로다. 이 handoff에 닿는 것만 옮겼다. D-401부터가 여기서 정한 것이다.

| ID | 결정 | 이유/조건 | 출처 | 상태 | 대체 관계 |
|---|---|---|---|---|---|
| D-003 | 대화는 OpenCode DB(원본)와 Orca DB(사본)에 저장하고, 지워진 원본은 지금처럼 사본으로 잇는다 | 요구 4 · 8 | 0369 D-003 | ACTIVE | 0265 D14 유지 |
| D-004 | 서버는 앱을 끝낼 때까지 켜 두고, 쉬는 폴더만 60초 뒤에 닫는다 | 이력을 읽는 일도 같은 서버를 빌린다 | 0369 D-004 | ACTIVE | — |
| D-009 | 앱과 터미널을 동시에 쓰는 것은 고려하지 않는다 | 앱을 닫거나 대화를 쉬는 동안 터미널에서 더한 것은 읽는다 | 0369 D-009 | ACTIVE | — |
| D-011 | Windows 확인은 GitHub Actions의 Windows 러너로 한다 | 배포 타깃이 Windows다 | 0369 D-011 | ACTIVE | — |
| D-012 | 지원하는 가장 낮은 버전은 2.4.6이다 | 실제 CLI 시험을 2.4.6과 고정 버전에서 모두 돌린다 | 0369 D-012 | ACTIVE | — |
| D-101 | 새 모듈을 앱에 연결하지 않는다. 배치 규칙에 `staged`로 등록하고 '전환'이 등록을 지운다 | 0370과 같은 이유 | 0370 D-101 | ACTIVE | — |
| D-308 | 대화와 같은 공통 지시문을 넘긴다 | 지시문은 서버를 가르는 값이다. 다르면 이력을 읽는 서버가 따로 뜬다 | 0372 D-308 | ACTIVE | — |
| D-401 | 이력은 서버 API로만 읽는다. OpenCode의 DB 파일을 열지 않는다 | 저장 형식은 OpenCode의 것이고 버전마다 바뀐다. API는 2.4.6부터 같다 | 0369 §9 · 실측 | ACTIVE | 0262 D-035 · 0265 D12의 OpenCode 부분 |
| D-402 | 대화가 바뀌었는지는 서버가 주는 바뀐 시각으로 안다. 바뀌었으면 처음부터 다시 읽는다 | 시각을 묻는 데 4~15 ms다. 메시지 3,000개를 모두 읽어도 1.0~1.4초다 | 실측 | ACTIVE | — |
| D-403 | 1.x 앱이 보관한 메시지는 그대로 두고, 그 뒤에 더해진 것만 붙인다 | 2.x가 옮기면서 버리는 것이 보관본에는 남아 있다. 원본으로 덮으면 대화가 줄어든다 | 실측 | ACTIVE | — |
| D-404 | 1.x의 대화를 옮기는 동안의 "없음"은 지워진 것이 아니다. 30초까지 기다리고, 넘으면 사본을 만들지 않고 알린다 | 옮기는 순서가 오래된 것부터라 방금 쓰던 대화가 맨 나중이다 | 실측 | ACTIVE | — |
| D-405 | 원본의 자리를 가리는 값은 1.x와 같은 식으로 만든다. DB의 경로는 `opencode debug paths`로 얻는다. 얻지 못하면 갱신만 미루고 질문은 보낸다 | 값이 다르면 1.x가 보관한 대화가 모두 "저장 경로가 변경되었습니다"로 멈춘다(0369 C-14) | 실측 | ACTIVE | 1.x는 질문도 막았다 |
| D-406 | 이력은 그 대화와 같은 서버에서 읽는다. 폴더는 열지 않는다 | 서버가 둘 뜨지 않고, 열어 보기만 할 때 MCP와 플러그인을 띄우지 않는다 | 설계 | ACTIVE | — |
| D-407 | 요약한 자리는 경계선만 보이고, 요약한 글은 보이지 않는다 | 답변 중에 보이던 것과 같다(0371). 1.x가 보관한 요약 글은 그대로 둔다 | 설계 | ACTIVE | — |
| D-408 | 터미널에서 되돌린 채로 둔 대화는 되돌린 자리 앞까지만 보인다 | 터미널의 화면과 같다. 다음 질문을 보내면 OpenCode가 그 뒤를 지운다 | 실측 | ACTIVE | — |

### 갱신 메모

- 추가: D-401 ~ D-408. SUPERSEDED는 없다.
- 유지: 0265 D01 · D03 · D04 · D06 · D08 ~ D11 · D13 ~ D18. 바뀌는 것은 D12의 OpenCode 부분뿐이다(§16).
- 보호 시험의 바탕 하나와 주석 한 줄을 0374가 고쳤다 — `opencode-v2-app.testfixture.ts`에 화면의 창을 붙이는 자리를 더했다. 계약과 기대값은 그대로다(0374 §18).
- `ACTIVE 결정 ↔ AC` 대조: D-003 ↔ AC10 · D-004·D-308·D-406 ↔ AC18 · D-009 ↔ AC8 · D-011 ↔ §19 · D-012 ↔ 실제 CLI 시험 전부 · D-101 ↔ AC16 · D-401 ↔ AC16 · D-402 ↔ AC7·AC11 · D-403 ↔ AC1·AC15 · D-404 ↔ AC4·AC5·AC13 · D-405 ↔ AC1·AC14 · D-407 ↔ AC8 · D-408 ↔ AC9. **충돌 0**.

## 4. 요구 비판적 검토

| 질문 | 판단 | 근거 |
|---|---|---|
| 증상이 아니라 원인을 겨냥하는가 | 예 | 대화가 줄어드는 것은 2.x가 옮기며 버리기 때문이다. 버린 것을 되살리지 않고, 이미 보관한 것을 덮지 않는다 |
| 이미 되는 기능인가 | 일부 | 화면 · 앱의 DB · 사본으로 잇기는 지금 코드를 그대로 쓴다. 어댑터의 `readHistory` · `recoverSession` 둘만 새로 만든다 |
| 더 작은 해법이 있는가 | 없다 | 보관본만 보이면 터미널에서 더한 것이 보이지 않는다(0265 D06) |
| 요구/첨부 자료가 코드와 맞는가 | 네 곳이 다르다(§8 표 C) | 실측 |
| 기존 결정·규칙과 충돌하는가 | 0262 D-035와 0265 D12를 바꾼다. 0369가 이미 정했다 | §16 |

- 사용자에게 올릴 결정: 없다. 1.x와 달라지는 것(§5의 "달라짐")은 2.x가 옮기는 방식의 결과다. 릴리스 노트에 적을 것은 §6에 모았다.
- 측정으로 닫은 사실: 옮기는 순서와 걸리는 시간 · 옮기며 바뀌는 것과 버리는 것 · 메시지 목록의 규칙 · 되돌린 대화의 모양 · DB 경로가 1.x와 같은지(§8 표 B).

## 5. 동작 / 사용자 흐름

```text
대화를 연다 ── 앱의 보관본을 먼저 보인다(지금과 같다)
  ▼
원본을 확인한다(모델을 부르지 않는다)
  ├─ 바뀌지 않음 ──────────── 끝
  ├─ 답변 중 · 읽는 사이에 바뀜 ─ 보관본을 그대로 두고 다음에 다시 본다
  ├─ 1.x의 대화를 옮기는 중 ─── 30초까지 기다린다. 넘으면 보관본을 그대로 둔다
  ├─ 지워짐 · 읽지 못함 ──────── 보관본을 그대로 둔다. 오류를 띄우지 않고 새 대화도 만들지 않는다
  └─ 바뀜 ──────────────── 다시 읽는다. 1.x가 보관한 앞부분은 그대로 두고 뒤에 붙인다
  ▼
보낸다 ── 같은 확인을 먼저 한다
  ├─ 있음 · 답변 중 ────────── 그 대화에 이어 묻는다
  ├─ 지워짐 ─────────────── 새 대화를 만들고 보관본을 첫 질문에 함께 넣는다
  └─ 옮기는 중(30초 넘음) · 옮기지 못함 · 폴더가 다름 ─ 보내지 않고 까닭을 알린다
```

### 상태와 전이

**지금(1.x)과 같게 보이는 것이 기준이다.** 달라지는 줄에는 "달라짐"을 적었다.

| 시작 상태 | 일어난 일 | 시스템 동작 | 보이는 결과 |
|---|---|---|---|
| 1.x 앱이 보관한 대화 | 전환한 뒤 처음 엶 | 보관본을 그대로 두고 바뀐 시각만 적는다 | 1.x에서 보던 그대로 |
| 〃 | 이어서 물음 | 같은 대화에 묻는다 | 뒤에 붙는다. 모델은 앞 대화를 안다 |
| 1.x에서 나눈 뒤 앱에서 다시 열지 않은 대화(보관본이 없음) | 엶 | 원본을 읽는다 | 글 · 도구 · 시각 · 오류가 같다. **달라짐** — 아래 "옮기며 없어지는 것" |
| 1.x의 대화를 옮기는 중 | 엶 · 물음 | 다 옮길 때까지 기다린다(30초) | 그대로 이어진다. 대화 400개를 옮기는 데 약 3초다 |
| 〃 | 물은 뒤 30초가 지남 | 보내지 않는다. 사본을 만들지 않는다 | "OpenCode가 이전 버전의 대화를 옮기고 있습니다(12/40). 잠시 뒤에 다시 보내 주세요." |
| OpenCode가 옮기지 못함 | 물음 | 〃 | "OpenCode가 이전 버전의 대화를 옮기지 못했습니다. …"와 할 일. 보관본은 그대로다 |
| 앱에서 나눈 대화 | 다시 엶 | 원본을 읽는다 | 답변 중에 보이던 것과 같다. 시각은 원본의 것으로 바뀐다 |
| 〃 | 앱을 다시 켜고 엶 | 바뀌지 않았으면 읽지 않는다 | 그대로 |
| 터미널에서 질문 · 명령 · 스킬 · 요약 · 셸 실행을 더함 | 다시 엶 | 다시 읽는다 | 뒤에 붙는다 |
| 터미널에서 되돌림 | 다시 엶 | 되돌린 자리 앞까지만 | 되돌린 것이 보이지 않는다. 취소하면 다시 보인다 |
| 터미널에서 지움 | 엶 | 원본이 없음을 확인만 한다 | 보관본이 그대로 보인다 |
| 〃 | 물음 | 새 대화를 만들고 보관본을 함께 넣는다 | 이어진다. 말풍선에는 친 글만 있다 |
| 대화의 폴더가 바뀜 | 물음 | 읽지 않고 보내지 않는다 | 원래 폴더에서 열라고 알린다 |
| DB의 경로를 알 수 없음 | 엶 | 갱신을 미룬다 | 보관본이 보인다 |
| 〃 | 물음 | 그대로 보낸다 | **달라짐(D-405)** — 1.x는 막았다 |
| 답변 중에 앱이 비정상 종료한 대화 | 엶 | 답변 중으로 보고 갱신을 미룬다 | 앱이 그때까지 저장한 것이 보인다. 다음 질문에 답하면 원본으로 맞춘다. 지금과 같다 |

### 파생 UX / 엣지케이스

- 대화를 열 때 원본을 읽지 못한 것은 알리지 않는다. 보관본이 보이고, 까닭은 질문을 보낼 때 알린다. 지금과 같다(0265 D13).
- **옮기며 없어지는 것**(보관본이 없는 1.x 대화에서만): 하위 작업을 맡기는 명령과 그 답, 요약한 글. 첨부하면서 자동으로 붙은 글은 하나로 합쳐진다. 이 글은 기본으로 감춰져 있다.
- 보관본이 있는 1.x 대화에는 모두 그대로 남는다. 보관본을 원본으로 덮지 않기 때문이다.
- 요약한 자리는 경계선으로 보인다. **달라짐(D-407)** — 1.x는 요약한 글을 답변처럼 보였다. 0371이 만든 대화 중의 모양과 같다.
- 명령(`/이름 인자`)으로 물은 것은 다시 열면 펼친 글로 보인다. 답변 중에는 친 글이 보인다. 지금과 같다.
- 모델에 닿기 전에 실패한 질문의 오류는 앱의 보관본에만 있다. 다시 열어도 앱의 것이 보인다. 지금과 같다.
- 원본을 읽지 못한 까닭 가운데 서버가 준 글은 화면과 로그에 남기지 않는다. 앱이 만든 문장과 오류의 종류만 남긴다.

## 6. 범위 / 비범위

- **범위**: 2.x에서 대화의 원본 읽기, 바뀌었는지 가리기, 1.x 앱이 보관한 대화 잇기, 1.x의 대화를 옮기는 동안 기다리기, 지워진 대화의 새 세션 만들기, 1.x의 도구 이름 두 개를 화면의 이름으로 바꾸기.
- **비범위**: 앱에 연결하기('전환') · 앱의 DB 형식과 화면 코드(바꾸지 않는다) · 터미널에서 만든 대화 목록 가져오기(0369 D-002) · 앱과 터미널을 동시에 쓰기(D-009).

| 미룬 항목 | 맡는 곳 | 이 handoff가 남긴 자리 |
|---|---|---|
| 어댑터를 앱에 잇기 | 전환 | `v2/adapter.ts`가 `readHistory` · `recoverSession`을 채운다. 앱은 1.x와 같은 이름으로 부른다 |
| 쓰이지 않게 되는 DB 파일 읽기 코드 지우기 | 전환 | `src/node/infra/db/{file-database,warm-file-sqlite}.ts`와 배치 규칙 (k)의 허용 두 줄. `implementation.ts`의 `openDatabase` · `databasePath`도 함께 지운다 |
| `persistence.md`와 ADR-009의 OpenCode 부분 | 전환 | 바뀌는 문장은 §18에 적었다 |

**릴리스 노트에 적을 것**('전환'이 0369 §6의 표에 더한다)

| 바뀌는 것 | 적을 말 |
|---|---|
| 처음 켤 때 | OpenCode 2.x가 1.x의 대화를 옮긴다. 대화가 많으면 첫 질문이 늦을 수 있다 |
| 1.x에서 나눈 뒤 앱에서 다시 열지 않은 대화 | 요약한 글과, 하위 작업을 맡긴 명령(`subtask`)의 질문 · 답은 보이지 않는다 |
| 요약한 자리 | 요약한 글 대신 경계선이 보인다 |
| 한 번 옮긴 뒤 | 1.x로 돌아가 더 쓴 내용은 2.x로 다시 옮겨지지 않는다 |
| 1.x로 되돌림(C-07) | 2.x에서 이어 쓴 부분은 1.x 앱에서 대화를 여는 순간 앱의 보관본에서도 사라진다. 되돌리기 전에 앱의 DB 파일을 복사해 둔다 |

## 7. Requirements / Acceptance — `R ↔ AT`

실제 CLI 시험은 2.4.6과 고정 버전(2.6.7)에서 한 벌씩 돈다. 모델은 시험이 띄운 이 PC의 모의 서버다. 1.x의 대화는 1.18.27로 실제로 나눈 것이다.

| R | AT / AC | 동작 기준 (Given / When / Then) | 보호 시험 원본 → 사본 | 프로덕션 도달 경로 |
|---|---|---|---|---|
| R-01 | AC1 | 1.x 앱이 보관한 대화는 열어도 그대로 보이고, 이어 쓰면 뒤에만 붙는다. 모델은 앞 대화를 받는다. **여는 동안 모델 호출 0회** | AT-01 · ST-01 | `createNativeHistoryReader` → `readHistory` → `keepArchive` → `refreshNativeHistory` |
| R-01 | AC2 | 앱을 다시 켜고 열면 바뀌지 않은 것으로 보고, 물으면 같은 대화에 이어진다 | AT-01 | `prepareNativeSession` → `unchanged` → 전송 |
| R-01 | AC3 | 보관하지 않은 1.x 대화도 글 · 도구 · 시각 · 오류가 같다. 다른 것은 §5의 "옮기며 없어지는 것"뿐이다 | AT-01 · UT | `projectOpenCodeMessages` · `normalizeOpenCodeTool` |
| R-01 | AC4 | 1.x의 대화를 옮기는 동안 물으면 옮길 때까지 30초를 기다렸다가 잇는다. **사본을 만들지 않는다** | AT-01 · ST-01 | `findSession` |
| R-01 | AC5 | OpenCode가 옮기지 못했으면 보내지 않고 까닭을 알린다. 보관본은 그대로이고 새 대화는 0개다 | AT-01 · ST-01 | `findSession` → `unavailable` → `prepareNativeSession` |
| R-02 | AC6 | 앱에서 나눈 대화를 다시 열면 보이던 것과 같다 — 글 · 첨부 · 도구와 실패 · 할 일 · 질문 · 하위 작업 · 백그라운드 명령 · 멈춘 답변 · 스킬, Code와 Work 모두 | AT-02 · UT | 답변 중의 저장 ↔ `projectOpenCodeMessages` → `projectNativeHistory` |
| R-02 | AC7 | 바뀌지 않은 대화는 목록을 읽지 않는다. 여러 번 열어도 모델 호출은 0회다 | AT-02 · ST-01 | `session.get` → `unchanged` |
| R-03 | AC8 | 터미널에서 더한 질문 · 명령 · 스킬 · 요약 · 셸 실행은 뒤에 붙는다 | AT-03 · UT | `message.list` → `partsOf` |
| R-03 | AC9 | 터미널에서 되돌린 것은 보이지 않고, 취소하면 다시 보인다. 되돌린 채로 물으면 그 자리에서 이어진다 | AT-03 · ST-01 | `session.get`의 `revert` |
| R-03 | AC10 | 지워진 대화를 열면 보관본이 남고 새 대화를 만들지 않는다. **물으면 보관본을 넣은 새 대화 하나로 이어진다.** 앱을 다시 켜도 그 하나를 쓴다 | AT-03 · UT | `missing` → `recoverSession` → `nativePrepareRecovery` |
| SD-01 | AC11 | 메시지가 200개를 넘어도 오래된 것부터 하나도 빠짐없이 읽는다 — 1 · 200 · 201 · 400 · 401개 | ST-01 | `readMessages` |
| SD-01 | AC12 | 답변 중이거나 읽는 사이에 바뀌었으면 보관한 대화를 그대로 둔다. 다음에 열면 읽는다 | ST-01 | `busy` · 다시 읽은 시각 |
| SD-01 | AC13 | 다 옮긴 뒤에도 없어야 지워진 것이다. 다른 오류와 옮기는 중의 없음은 지워진 것이 아니다 | ST-01 | `migration.v1.status` |
| SD-01 | AC14 | 폴더가 다르면 까닭을 알린다. 저장 위치를 모르면 갱신만 미룬다 | ST-01 · UT | `openCodePathKey` · `database()` |
| SD-01 | AC15 | 1.x가 보관한 글은 원본에 없는 것까지 그대로 둔다. 그 뒤에 되돌려 지운 것은 보관본에서도 뺀다. 2.x에서 읽은 것은 늘 원본을 따른다 | ST-01 | `keepArchive` → `checkpoint.kept` |
| AR-01 | AC16 | 2.x 모듈은 **실행할 때 SQLite 모듈과 앱의 DB 코드에 닿지 않는다.** 새 모듈은 `staged`로만 등록하고 지금 앱은 1.x로 돈다 | IT-01 · 0370의 IT | `v2/index.ts` → import 그래프 |
| R-02 | AC17 | 읽지 못한 까닭을 알리되 서버의 원문은 화면과 로그에 남기지 않는다 | UT · ST-01 | `readHistory` → `openCodeErrorReason` |
| R-02 | AC18 | 대화와 이력이 서버 하나를 함께 쓴다. 여는 것만으로 폴더를 열지 않고, 저장 위치는 서버마다 한 번만 묻는다 | AT-01 ~ AT-03 · UT | `acquireReader` · `database()` |

| 이름 | 보호 시험 원본(`tests/`) | 사본(`app/`) |
|---|---|---|
| AT-01 | `opencode-v2-history.cli.integration.test.ts` | `scripts/e2e/` |
| AT-02 | `opencode-v2-reopen.cli.integration.test.ts` | `scripts/e2e/` |
| AT-03 | `opencode-v2-outside.cli.integration.test.ts` | `scripts/e2e/` |
| ST-01 | `history.contract.test.ts` | `src/agent/adapters/opencode/v2/` |
| IT-01 | `opencode-v2-storage.test.mjs` | `scripts/` |
| fixture | `opencode-v2-app.testfixture.ts` · `node-sqlite.testfixture.ts` · `opencode-1x.testfixture.ts` · `opencode-1x-conversation.json` | `scripts/e2e/` |
| 회귀 | 0370의 5파일 · 0371의 6파일 · 0372의 6파일(ΔV1의 셋 포함) · 0359의 `session-events-storage.testfixture.ts` · 0340의 `execution-layout.test.mjs` | 그대로 |

0369 §7의 조건 다섯 개는 1 → AC1 · AC2(세션이 밀려난 뒤는 AT-02 · AT-03의 다시 열기), 2 → AC10, 3 → AC16, 4 → AC1 · AC14와 저장 경로 대조(§19), 5 → §6의 릴리스 노트로 옮겼다.

### AC 검증 주의사항

- AT는 앱의 실제 경로를 쓴다 — 데이터 호스트의 저장 · 갱신 코드와 에이전트 호스트의 전송 준비 코드를 함께 돌리고, 화면이 받는 메시지를 견준다. SQLite만 `node:sqlite`로 바꿨다(게이트가 `better-sqlite3`를 필요로 하지 않게).
- AC1의 "그대로"는 보관본의 메시지 20개를 통째로 견준다. AC6은 다시 열기 전과 뒤를 견주되 시각과 순서가 다른 것(§5)은 빼고 본다.
- AC4는 먼저 옮겨지는 대화 150개를 더해 시간을 벌고, 첫 조회가 "없음"인 것을 확인한 뒤에 묻는다. 그 시점에 2.5~3.0초가 남는다.
- AC5의 "옮기지 못함"은 1.x의 DB에서 표 하나를 없애 만든다. 두 버전 모두 옮기기에 실패한다.
- AC10의 "하나"는 앱을 두 번째로 켜고 물은 뒤 서버의 대화 수로 센다.
- AC13 · AC14 · AC17은 실제 CLI로 그 상태를 만들기 어려워 실측한 규칙을 흉내 낸 가짜 서버로 본다. 30초는 가짜 시계로 넘긴다.

## 7-A. V / Trace Matrix

- 기준 V: 없음. 0370 ~ 0372와 같은 트리에 놓이지만 모두 PASS하기 전에 쓴 plan이라 상속하지 않는다. 그 보호 시험은 `VP-06`과 `VP-03`이 그대로 다시 돌린다.
- 모든 노드가 `NEW`이거나 앞 handoff의 것을 바꾸는 `CHANGED`다. `INHERITED`는 없다.
- `NOT_REQUIRED`는 없다. `gate.json`의 pair와 아래 표가 같다.

### Node registry

| Node | 레벨 | 계약 / 본문 절 | provenance | 기준선 출처 / 대체 node |
|---|---|---|---|---|
| R-01 | R | AC1 ~ AC5 — 1.x에서 하던 대화 / §5 · §7 | NEW | — |
| R-02 | R | AC6 · AC7 · AC17 · AC18 — 다시 연 대화 / §5 · §7 | NEW | — |
| R-03 | R | AC8 ~ AC10 — 앱 밖에서 바뀐 대화 / §5 · §7 | NEW | — |
| SD-01 | SD | AC11 ~ AC15 — 원본을 읽고 미루고 포기하는 규칙 / §9 · §13 | NEW | — |
| AR-01 | AR | AC16 — 저장소의 경계와 배치 등록 / §11 | CHANGED | 0372 AR-03 |
| MD-01 | MD | 서버의 메시지를 화면의 메시지로 / §10 | NEW | — |
| MD-02 | MD | 서버만 빌리기 · 저장 위치 / §10 | CHANGED | 0372 MD-01의 서버 얻기 |
| MD-03 | MD | 어댑터의 읽기 · 복구 · 오류 기록, 1.x의 도구 이름 / §10 | CHANGED | 0372 MD-04 · 0371의 도구 이름 |

### Pair registry

| Pair | left ↔ right | requiredness | production path `start → edges → end` | 시험 (보호 원본 / UT) | 핵심 자리(§10) | 작업 |
|---|---|---|---|---|---|---|
| VP-01 | R-01 · R-02 · R-03 ↔ AT-01 · AT-02 · AT-03 | REQUIRED | 앱의 DB → 대화 열기 · 전송 준비 → 어댑터 → 실제 CLI → 앱의 DB → 화면의 메시지 | 보호 AT 셋 | C1 ~ C15 | T4 |
| VP-02 | SD-01 ↔ ST-01 | REQUIRED | `readOpenCodeHistory` → `session.get` · `migration.v1.status` · `message.list` → 결과 | 보호 ST-01 | C1 ~ C7 | T1 |
| VP-03 | AR-01 ↔ IT-01 | REQUIRED | `v2/index.ts` → import 그래프 · `ui-thread-rules.mjs` → 배치 검사 | 보호 IT-01 · 0370의 `opencode-v2-boundary` · 0340의 `execution-layout` | — | T4 |
| VP-04 | MD-01 ↔ UT | REQUIRED | `projectOpenCodeMessages` → `partsOf` → `normalizeOpenCodeTool` | UT `history` | C8 ~ C12 | T2 |
| VP-05 | MD-02 · MD-03 ↔ UT | REQUIRED | `readHistory` · `recoverSession` → `acquireReader` → `database` | UT `server.engine` · `server` · `adapter` · `tools` · `errors` · `session` · `events` | C13 ~ C15 | T3 |
| VP-06 | 0370 ~ 0372 · 0378의 SD · AR ↔ ST · IT | REGRESSION | 0370 §9 · 0371 §9 · 0372 §9 · 0378 §9의 경로 | 0370의 보호 ST · IT 넷 · 0371의 보호 셋 · 0372의 보호 다섯(ΔV1의 ST 셋 포함) · 0378의 계약 시험 넷 | — | T4 |

# Part II — Technical Design

> `v2/`와 공통 코드의 좌표는 0370 · 0371 · 0378과 0372의 r1을 구현한 트리에 0372의 정정(ΔV1)과 이 handoff의 참조 구현([`prototype.patch`](prototype.patch))을 차례로 붙인 트리의 줄이다. `v1/`의 좌표는 `26bacca0`의 것이다. `v1/` · `v2/`는 `app/src/agent/adapters/opencode/` 아래다.

## 8. Research — 현재 코드와 계약

### 표 A — 1.x 코드와 2.x 서버

| 주제 | 1.x 코드 | 2.x 서버 | 할 일 |
|---|---|---|---|
| 바뀌었는지 보기 | OpenCode의 DB 파일을 열어 행 전체를 해시한다(`v1/native-cursor.ts:5-42`) | 표 이름과 형식이 다르다. `session.get`이 바뀐 시각을 준다 | 시각만 견준다(D-402) |
| 이력 읽기 | `session.messages` 한 번. 두 번 읽어 같은지 본다(`v1/native-history.ts:225-257`) | `message.list`가 200개씩 준다 | 쪽을 넘겨 모두 읽고, 시각을 다시 물어 확인한다 |
| 대화의 저장 자리 | `opencode db path`(`v1/server.ts:457-474`) → `sourceKey`(`v1/adapter.ts:373`) | 그 명령이 없다. `opencode debug paths`에 `db` 줄이 있다 | 같은 식에 넣는다(D-405) |
| 저장 자리를 모를 때 | 읽지 못한 것으로 답한다. 질문도 막힌다(`v1/native-history.ts:224`) | 〃 | 갱신만 미룬다(D-405) |
| 대화가 없음 | HTTP 404 = 지워짐 | 옮기는 중인 1.x 대화도 `SessionNotFoundError`다 | 다 옮겼는지 함께 묻는다(D-404) |
| 답변 중인지 | 마지막 답변에 끝난 시각이 없음 | `session.get`의 `busy` · `idle` 시각 | 두 시각을 견준다 |
| 지워진 대화의 새 세션 | 모든 것을 묻는 규칙과 함께 만든다(`v1/adapter.ts:310-318`) | 승인 규칙은 서버의 정책에 있다(0371) | 규칙 없이, 제목만 주어 만든다 |
| 요약 | 요약한 글이 보통 답변으로 온다 | `compaction` 메시지 하나에 글이 들어 있다 | 경계선만 보인다(D-407) |
| 되돌리기 | 보지 않는다. 되돌린 것까지 보인다 | `session.get`에 되돌린 자리가 있다 | 그 앞까지만 보인다(D-408) |

### 표 B — 실측

2.4.6 · 2.6.7 · 2.7.0의 결과가 같으면 하나만 적었다. 1.x의 대화는 1.18.27로 만들었다.

| 재 본 것 | 결과 | 설계에 준 영향 |
|---|---|---|
| **옮기기** — 1.x의 DB로 2.x 서버를 처음 띄움 | 서버는 0.58초에 준비된다. 옮기기는 그 뒤에 시작해 오래된 대화부터 하나씩 한다. 400개(16 MB)에 3.17초 | D-404 |
| 옮기는 중에 아직 옮기지 않은 대화를 물음 | `SessionNotFoundError`. 지워진 대화와 같은 답이다 | 〃 |
| 옮기는 상태 | `experimental.migration.v1.status()`가 `required` · `running`(몇 개 중 몇 개) · `completed` · `error`를 준다 | 〃 |
| 이벤트 15만 행(176 MB)인 DB | 서버의 답이 1.36초 막힌다 | 30초 안에 든다 |
| 다 옮긴 뒤 1.x에서 더 씀 | 다시 옮기지 않는다 | 릴리스 노트(§6) |
| **옮긴 내용** | 메시지 ID · 도구의 이름과 입력 · 시각이 1.x 그대로다. 도구를 실제로 시작한 시각은 없다 | 1.x의 도구 이름 `bash` · `task`를 화면의 이름으로 바꾼다 |
| 사용자의 글 | 여러 조각이 빈 줄로 이어진 글 하나가 된다. 파일 첨부는 "[Attachment unavailable after migration: …]"이라는 글이 된다 | 첨부로 되돌린다 |
| 첨부하면서 자동으로 붙은 글 | 하나로 합쳐 따로 떼어 놓는다. 시각과 ID의 앞 16자가 그 질문과 같다 | 질문에 다시 붙인다 |
| 요약 | 요약을 시킨 메시지의 ID로 `compaction` 하나가 되고, 요약한 글의 ID는 없어진다 | 보관본에서는 글까지 두 개를 남긴다 |
| 하위 작업을 맡기는 명령 · 그 답 · 실패한 요약 · 되돌린 자리 | 옮기지 않는다 | D-403 |
| **이력 읽기** — `message.list` | 기본은 최신순이다. `order`와 `cursor`를 함께 주면 `InvalidCursorError`, 200개를 넘게 달라면 `InvalidRequestError` | 첫 쪽에만 `order`를 준다 |
| 마지막 쪽 | 여기에도 다음 쪽의 위치가 있다. 그 다음은 빈 쪽이고 위치가 없다 | 위치가 없을 때까지 읽는다 |
| 메시지 3,000개(21 MB) | 모두 읽는 데 1.0~1.4초 | D-402 |
| `session.get` | 4~15 ms. 질문 · 명령 · 스킬 · 요약 · 셸 실행 · 되돌리기 · 취소 때마다 `updated`가 바뀐다 | 〃 |
| 답변 중에 서버를 강제로 끝내고 다시 띄움 | 스스로 이어 답하지 않는다(모델 호출 0회). `busy`만 있고 `idle`이 없는 채로 남는다 | 다음 질문이 끝날 때까지 갱신을 미룬다(§10 선언 경계) |
| **터미널** — 되돌리기 | 목록은 모두 돌려주고 `session.get().revert.messageID`가 자리를 알린다. 다음 질문을 보내면 그 뒤가 지워진다 | D-408 |
| 셸 실행(`!명령`) | `shell` 메시지로 남는다. 결과는 다음 답변 때 자동 입력으로 모델에 간다 | 명령과 결과로 보인다 |
| 제목 없이 세션을 만들고 물음 | 제목을 지으려고 모델을 한 번 더 부른다 | 제목을 준다 |
| **저장 자리** — 1.x의 `db path`와 2.x의 `debug paths` | 환경 네 가지에서 같다 — 기본 · `XDG_DATA_HOME` · `OPENCODE_DB`의 절대 경로와 파일 이름. `debug paths`는 0.27~0.74초 | D-405. Windows는 CI에서 같은 대조를 돌린다(§19) |

### 표 C — 첨부 설계와 다른 점

번호는 0372 §8 표 C에 이어진다.

| # | 첨부 설계 · 0369 | 실제 | 이 handoff가 한 일 |
|---|---|---|---|
| C-37 | 1.x의 대화는 2.x가 옮기므로 그대로 이어진다 | 옮기는 동안에는 없다고 답한다. 방금 쓰던 대화가 맨 나중이다. 지금 앱의 규칙이면 사본을 만든다 | 다 옮길 때까지 기다린다(D-404) |
| C-38 | 다시 연 1.x 대화는 전과 같다(0369 §7 화면 1) | 옮기면서 하위 작업 명령 · 요약한 글을 버린다 | 1.x 앱이 보관한 것을 덮지 않는다(D-403) |
| C-39 | 바뀐 것은 `message.list`로 확인한다(0369 §9) | 대화를 열 때마다 모두 읽게 된다. 시각 하나로 알 수 있다 | `session.get`의 시각을 먼저 본다(D-402) |
| C-40 | 언급 없음 | 2.x는 되돌린 것을 다음 질문까지 목록에 남긴다. 그대로 읽으면 되돌린 글이 보인다 | 되돌린 자리 앞까지만 보인다(D-408) |

### 전수 조사

| 대상 | 검색 / 방법 | N | 의미 |
|---|---|---:|---|
| `history.ts`가 부르는 서버 API | `rg -o "client\.[a-z0-9.]+\("` | 4 | `session.get` 둘 · `message.list` · `experimental.migration.v1.status`. 뒤의 것만 `experimental`이다 |
| 2.x 메시지의 종류 | 클라이언트의 `SessionMessageInfo` 유니언 | 11 | 화면에 보이는 것 6(`user` · `skill` · `synthetic` · `assistant` · `shell` · `compaction`), 경계로만 쓰는 것 1(`idle`), 건너뛰는 것 4(에이전트 · 모델 · 폴더를 바꾼 기록과 지시문) |
| 이력을 읽는 앱 코드 | `rg "readHistory\("`(`v1` · `v2` 밖) | 2 | 대화 열기(`agent/app/native-history.ts:38`)와 전송 준비(`chat-turn/native-session.ts:54`). 둘 다 바꾸지 않는다 |
| 결과의 종류를 가르는 앱 코드 | census D | 9 | 〃 — 2.x가 내는 여섯 종류를 모두 다룬다 |
| 2.x 모듈이 닿는 SQLite 모듈 | IT-01 | 0 | 형만 쓰는 import는 뺐다. 그 하나(`implementation.ts:31`)는 '전환'이 지운다 |

### 수치 / 전칭 표현 검산

- "30초": 400개에 3.17초였으므로 같은 속도면 약 3,700개까지다. 넘으면 까닭을 알리고, 다시 보내면 이어서 기다린다. 옮기기는 앱이 기다리지 않아도 계속된다.
- "모델 호출 0회": 이력을 읽는 데 쓰는 API 넷은 모두 읽기다. AT-01 · AT-02가 모의 모델의 요청 수로 확인한다.
- "환경 네 가지에서 같다": 상대 경로인 `XDG_DATA_HOME`은 다르다. 1.x 앱은 상대 경로면 오류를 내고 보관하지 않았으므로(`v1/server.ts:470`) 맞출 것이 없다.

## 9. Architecture / Data & Control Flow — AS-IS → TO-BE

### AS-IS — 현재 구조와 문제 발생 경로

```text
대화 열기 → data/…/native-sync.ts → (IPC) agent/app/native-history.ts ┐
질문 보내기 → agent/app/chat-turn/native-session.ts ──────────────────┤
                                                                     ▼
                     v1/adapter.ts readHistory → v1/native-history.ts
                       ├─ v1/native-cursor.ts → node/infra/db/file-database.ts → OpenCode의 DB 파일
                       └─ SDK session.get · session.messages
결과: unchanged · ready · busy · missing · unavailable · migration-required
```

- 현재 책임 소유자: 원본의 해석은 `v1/native-history.ts`, 바뀌었는지는 `v1/native-cursor.ts`, 보관본의 교체는 데이터 호스트의 `native-sync.ts`.
- 현재 오류/정리 경로: 원본을 읽지 못하면 보관본을 그대로 두고, 질문은 막는다. 없으면(404) 사본을 만든다.
- 문제의 직접 원인: 2.x에는 그 DB 표도, `db path` 명령도, 404도 없다. 옮기는 동안의 "없음"을 지금 규칙에 넣으면 사본이 생긴다.

### TO-BE — 변경 후 목표 구조와 동작 경로

```text
대화 열기 · 질문 보내기                                  ← 그대로
        ▼
v2/adapter.ts readHistory ─ acquireReader ─→ v2/server.ts   대화와 같은 서버. 폴더는 열지 않는다
        ▼                                      └ database()  서버마다 한 번 `debug paths`
v2/history.ts readOpenCodeHistory
  ├ findSession      없으면 다 옮겼는지 묻고 30초까지 기다린다
  ├ 폴더 · 답변 중 · 저장 자리 확인 → 미룸
  ├ 바뀐 시각이 같으면 unchanged
  ├ readMessages     200개씩 모두 → 시각을 다시 확인
  ├ keepArchive      1.x가 보관한 것은 그대로, 뒤의 것만
  └ projectOpenCodeMessages   서버의 메시지 → 화면의 메시지
        ▼
결과의 종류와 저장 형식은 1.x와 같다 → 데이터 호스트가 보관본을 바꾼다
```

- 변경 후 책임 소유자: 원본의 해석과 바뀌었는지는 `v2/history.ts` 하나가 갖는다. 저장 자리는 서버가 갖는다.
- 변경 후 오류/정리 경로: 서버를 빌리지 못했거나 읽다가 실패하면 `unavailable`로 답하고 서버를 놓는다. 까닭은 앱이 만든 문장만 보인다.
- 유지되는 불변식 / 의도적으로 바뀌는 불변식: 결과의 여섯 종류 · 보관 형식 · 메시지 ID로 맞추는 규칙은 그대로다. 저장 자리를 모를 때 질문을 막던 것만 바뀐다(D-405).

### AS-IS → TO-BE Delta

| 비교 축 | AS-IS | TO-BE | 변경 이유 / 요구 연결 |
|---|---|---|---|
| 책임/소유권 | 앱이 OpenCode의 DB 형식을 안다 | 서버의 API만 안다 | D-401 · AC16 |
| data/control flow | 행 전체를 해시 → 두 번 읽기 | 시각 비교 → 한 번 읽고 시각 확인 | D-402 · AC7 · AC12 |
| state/contract | 원본이 보관본을 늘 덮는다 | 1.x의 보관본은 덮지 않는다. 어디까지인지 커서에 적는다(`kept`) | D-403 · AC1 · AC15 |
| error/lifecycle | 없음 = 지워짐 | 없음 + 다 옮김 = 지워짐 | D-404 · AC4 · AC5 · AC13 |
| test seam/관측점 | SDK의 HTTP를 바꿔 끼움 · DB 파일 | 클라이언트와 `database()`를 인자로 받는다 | ST-01 |

### 핵심 책임 분리

| 책임 | 지금 | 이후 | 근거 |
|---|---|---|---|
| 이 보관본이 이 원본의 것인가 | DB 경로 + 폴더의 해시 | 같다 | D-405 |
| 바뀌었는가 | DB 행의 해시 | 서버가 주는 시각 | D-402 |
| 1.x 때의 글은 무엇이 옳은가 | 원본 | 앱의 보관본. 원본은 어디까지 남았는지만 정한다 | D-403 |
| 2.x에서 더한 글은 무엇이 옳은가 | — | 원본 | D-003 |
| 지워졌는가 | 404 | 다 옮긴 뒤의 `SessionNotFoundError` | D-404 |

**다음 handoff와의 계약**

- '전환'은 `implementation.ts`의 `openDatabase` · `databasePath?`를 지운다. 2.x는 둘을 쓰지 않는다. 그러면 `node/infra/db/{file-database,warm-file-sqlite}.ts`를 쓰는 곳이 데이터 호스트뿐인지 확인하고 배치 규칙을 고친다.
- '화면'은 이력에서 온 도구의 결과를 답변 중의 것과 같은 모양으로 받는다(`structuredOutput`은 서버의 `metadata` 그대로다). 1.x에서 옮긴 도구는 1.x의 `metadata`를 갖는다.
- 화면의 메시지로 바꾸는 규칙을 고치면 `KIND`의 값도 바꾼다. 그래야 보관한 대화를 다시 읽는다.

## 10. 계약 / 타입 / 강제 지점

자리는 `v2/` 아래의 파일이고, 앞이 비면 바로 앞의 파일과 같다.

| V node / pair | 계약/필드 | SSOT | 누가 | 언제 강제 — 자리 목록 | 자리 검색 · 제외 | 핵심 | 규칙 칸 → UT 입력 칸 | 실패 의미 |
|---|---|---|---|---|---|---|---|---|
| SD-01 / VP-02 | 지금 읽을 수 있는가 | `readOpenCodeHistory` | 이력 | `history.ts:37-54 · 63` | census A | `C1` · `C3` — AC12 · AC14 | 폴더가 같음 / 다름 · 답변 중 · 첫 답변 중 · 끝남 · 질문한 적 없음<br>저장 자리를 앎 / 모름 · 읽는 사이에 바뀜 | 반쯤 쓴 답변이 보관본을 덮거나, 다른 대화를 보인다 |
| 〃 | 같은 원본의 보관본인가 | `sourceKey` · `checkpoint` | 〃 | `history.ts:56-60 · 71 · 76-80` | 〃 | `C2` · M2 — AC1 · AC7 · AC15 | 1.x의 커서 · 2.x의 커서 · 커서 없음 × 자리가 같음 / 다름 × 시각이 같음 / 다름 | 1.x의 대화가 모두 멈추거나, 바뀐 것이 보이지 않는다 |
| 〃 | 없는 대화의 뜻 | `findSession` | 〃 | `history.ts:97-125` | 〃 | `C5` · M1 — AC4 · AC5 · AC13 | 있음 · 없음 × 다 옮김 / 옮기는 중(개수 있음 · 없음) / 옮기기 전 / 실패<br>다 옮겼다는 답과 함께 나타남 · 30초 · 다른 오류 | 전환한 날 하던 대화마다 사본이 생긴다 |
| 〃 | 빠짐없이 읽기 | `readMessages` | 〃 | `history.ts:127-140` | 〃 | `C6` — AC11 | 1 · 200 · 201 · 400 · 401개 | 긴 대화의 앞이나 뒤가 없다 |
| 〃 | 되돌린 자리 | `revert` | 〃 | `history.ts:69-70 · 88` | 〃 | `C4` · M3 — AC9 | 되돌림 · 취소 · 되돌린 적 없음 | 되돌린 글이 다시 보인다 |
| 〃 | 보관본과 원본을 잇는 자리 | `keepArchive` | 〃 | `history.ts:71 · 146-160` | 〃 | `C4` · `C7` · M2 — AC1 · AC15 | 보관본 없음 · 원본에 남은 마지막이 요약 / 요약 아님 · 합쳐진 메시지의 다른 ID · 되돌려 지움 | 1.x에서 하던 대화의 앞부분이 줄어든다 |
| MD-01 / VP-04 | 메시지를 묶는 규칙 | `projectOpenCodeMessages` | 〃 | `history.ts:163-189` | census B | `C8` — AC3 · AC6 | 이어진 답변 · `idle` 뒤의 답변 · 사용자의 글<br>1.x에서 떼어 놓은 자동 글 × 시각 / ID / 앞이 답변 | 답변 하나가 여럿으로 갈라지거나, 두 답변이 붙는다 |
| 〃 | 종류마다 보이는 것 | `partsOf` | 〃 | `history.ts:191-209 · 255-260` | 〃 | `C9` · `C12` — AC8 | 여섯 종류 · 모르는 종류 · 요약의 끝남 / 도는 중 / 실패 · 셸의 도는 중 / 끝남 / 출력 없음 | 터미널에서 더한 것이 보이지 않는다 |
| 〃 | 사용자의 메시지 | `userParts` | 〃 | `history.ts:212-226` | 〃 | `C10` — AC3 · AC6 | 글 · 첨부(주소 · 이름) · 옮기지 못한 첨부 · 스킬(앱이 넘김 / 글에 적힘) · 글 없음 | 친 글이 달라 보인다 |
| 〃 | 답변 | `answerParts` | 〃 | `history.ts:228-252 · 262-269` · `events.ts:303-319` | 〃 | `C11` — AC6 | 글 · 추론 · 빈 글 · 도구의 네 상태 · 시작 시각 있음 / 없음 · 결과의 부가 정보<br>오류 · 사용자가 멈춤 | 다시 열면 도구의 결과가 없거나, 멈춘 답변이 실패로 보인다 |
| MD-02 / VP-05 | 대화와 같은 서버 | `acquireReader` | 서버 관리자 | `server.ts:166-168` · `adapter.ts:156-162 · 234 · 255-266` | census C | `C14` · M4 — AC18 | 대화와 같은 인자 · 모델을 채운 엔진 | 대화를 열 때마다 서버나 폴더가 하나 더 뜬다 |
| 〃 | 저장 자리 | `openCodeDatabasePath` | 〃 | `server.ts:334-342 · 430-442` · `history.ts:49` | 〃 | `C13` · M5 · M6 — AC14 · AC18 | 절대 경로 · 상대 경로 · `db` 줄 없음 · 두 번 물음 · 한 번 실패 | 1.x의 보관본을 다른 대화로 본다 |
| MD-03 / VP-05 | 읽지 못한 까닭 | `openCodeErrorReason` · `isOwnError` | 어댑터 | `adapter.ts:163-172` · `errors.ts:23-32` | 〃 | `C15` — AC17 | 앱이 만든 오류 · 서버 API의 오류 · 연결 오류(종류 있음 / 없음) × 서버를 빌리기 전 / 뒤 | 인증값이 화면이나 로그에 남는다 |
| 〃 | 새 세션 | `recoverSession` | 〃 | `adapter.ts:179-190` | 〃 | M7 — AC10 | 만듦 · 실패 | 복구할 때마다 모델을 한 번 더 부른다 |
| 〃 | 1.x의 도구 이름 | `normalizeOpenCodeTool` | 도구 이름표 | `tools.ts:1-43` | census B | M8 · M9 — AC3 | `bash` · `task` · `filePath` 셋 | 옮긴 대화의 명령과 하위 작업이 카드로 보이지 않는다 |
| R-01 ~ R-03 / VP-01 | 결과의 종류 → 앱의 동작 | `NativeHistoryResult` | 앱(바꾸지 않음) | `agent/app/chat-turn/native-session.ts:61 · 95-106`<br>`data/features/history/native-sync.ts:104 · 121 · 155` · `data/app/data-host/session-load.ts:100-102` | census D | — | 여섯 종류 | 까닭 없이 막히거나, 사본이 잘못 생긴다 |

- 핵심 자리의 기준: **틀리면 1.x에서 하던 대화가 줄거나, 사본이 잘못 생기거나, 다시 연 대화가 보이던 것과 달라지는 자리**다. 원문 인용(`cite`)은 §7의 문장이고 전부 `gate.json`에 있다.
- 줄 하나가 계약인 것(M1 ~ M9)은 항 변이 대신 그 줄을 바꾸는 변이를 등록했다.

**등록 변이가 찾는 글 — 구현자가 이 글자 그대로 적는다.** 다르면 게이트가 SKIP을 찾은 것으로 센다.

| 파일 | 글 |
|---|---|
| `v2/history.ts` | `MIGRATION_MS = 30_000` · `kept: kept.length }` · `raw: { session, messages: all }` |
| `v2/server.ts` | `acquireReader`의 본문 `return (await this.lease(request)).lease`(바로 뒤가 `private`으로 시작하는 메서드)<br>`(path ??= this.deps.readDatabase(` · `path = undefined` 다음 줄에 `throw error` |
| `v2/adapter.ts` | `title: TITLE` 다음 줄들이 `})` · `return { sessionId: id` |
| `v2/tools.ts` | `bash: 'Bash',` · `task: 'Task',` |

**census 네 벌**(저장소 루트, 참조 구현을 붙인 트리 — 모두 종료 0 · 미분류 0 · 목록만 0). 검색 · 운반 후보 · 목록 · 제외는 A 47 · 44 · 40 · 7, B 37 · 24 · 27 · 10, C 36 · 25 · 29 · 7, D 36 · 36 · 21 · 15이다.

```bash
T=.agents/skills/handoff-verify/scripts/site_census.mjs
V=app/src/agent/adapters/opencode/v2; A=app/src/agent/app; D=app/src/data
# A — 원본 읽기: 바뀌었는지 · 어디까지 보관본인지
node $T --search "rg -nH '\bupdated\b|\bbusy\b|sourceKey|\bknown\b|\bown\b|checkpoint|revert|\barchive\b|\bkept\b|\brest\b|\bplaces\b|\bmigration\b|\bcursor\b|\bfound\b' $V/history.ts" \
  --sites $V/history.ts:37-90,$V/history.ts:101-123,$V/history.ts:131-139,$V/history.ts:150-159 \
  --excluded $V/history.ts:18,$V/history.ts:99,$V/history.ts:128-129,$V/history.ts:147-149,$V/history.ts:212
# B — 메시지를 화면의 메시지로
node $T --search "rg -nH 'normalizeOpenCodeTool|receivedInput|\btextOf\b|projectOpenCodeMessages|partsOf|userParts|answerParts|shellParts|toolCall\(|isSplit|sourceIds|\bLOST\b' $V/history.ts $V/tools.ts $V/events.ts $V/session.ts $V/channel.ts $V/approval.ts" \
  --sites $V/history.ts:87,$V/history.ts:151-152,$V/history.ts:163-269,$V/tools.ts:34-43,$V/events.ts:303-319 \
  --excluded $V/approval.ts:6,$V/approval.ts:64,$V/events.ts:13,$V/events.ts:129,$V/events.ts:226,$V/events.ts:246,$V/session.ts:18,$V/session.ts:580,$V/history.ts:10-14
# C — 서버 빌리기 · 저장 위치 · 앱이 부르는 자리
node $T --search "rg -nH 'acquireReader|readDatabase|openCodeDatabasePath|\bdatabase\b|serverRequest|readOpenCodeHistory|readHistory|recoverSession\b|openCodeErrorReason|isOwnError' $V/server.ts $V/adapter.ts $V/history.ts $V/errors.ts $A/native-history.ts $A/chat-turn/native-session.ts $A/chat-turn/resolve-turn.ts" \
  --sites $V/server.ts:166-168,$V/server.ts:334-342,$V/server.ts:430-442,$V/adapter.ts:156-190,$V/adapter.ts:234,$V/adapter.ts:255-266,$V/history.ts:31-53,$V/errors.ts:23-32,$A/native-history.ts:24,$A/native-history.ts:38,$A/chat-turn/native-session.ts:28,$A/chat-turn/native-session.ts:54,$A/chat-turn/native-session.ts:61-68,$A/chat-turn/resolve-turn.ts:129 \
  --excluded $V/server.ts:67,$V/server.ts:97,$V/adapter.ts:18-19,$V/errors.ts:47,$A/chat-turn/native-session.ts:20,$A/chat-turn/resolve-turn.ts:41
# D — 결과의 종류가 앱에서 갈리는 자리
node $T --search "rg -nH \"status(:| ===| !==) '(busy|missing|unavailable|migration-required|unchanged|ready)'\" $V/history.ts $V/adapter.ts $A/native-history.ts $A/chat-turn/native-session.ts $D/features/history/native-sync.ts $D/features/history/reader.ts $D/app/data-host/session-load.ts $D/app/data-host/session-hooks.ts app/src/node/features/history/native-recovery.ts" \
  --sites $V/history.ts:37-75,$V/history.ts:105-120,$V/adapter.ts:167,$A/chat-turn/native-session.ts:61,$A/chat-turn/native-session.ts:95-106,$D/features/history/native-sync.ts:104,$D/features/history/native-sync.ts:121,$D/features/history/native-sync.ts:155,$D/app/data-host/session-load.ts:100-102,app/src/node/features/history/native-recovery.ts:35 \
  --excluded $A/native-history.ts:22-24,$D/features/history/native-sync.ts:80-93,$D/features/history/native-sync.ts:114,$D/features/history/native-sync.ts:158,$D/features/history/reader.ts:96-107,$D/app/data-host/session-load.ts:71-96,$D/app/data-host/session-load.ts:105-119,$D/app/data-host/session-hooks.ts:45
```

제외 사유는 다음과 같다.

- A: 상수 · 형 · 변수의 선언. `:212`는 옮기지 못한 첨부의 글이다.
- B: import와, 같은 함수를 쓰는 답변 중의 자리(0371의 자리).
- C: 선언 · import와 답변의 오류를 만드는 자리(0371).
- D: 원본의 결과가 아니라 앱의 요청이나 보관본의 상태를 적는 자리.

- **선언 경계**
  - 답변 중에 앱이 비정상 종료한 대화는 다음 질문에 답할 때까지 원본으로 맞추지 않는다. 서버가 그 대화를 답변 중으로 적어 두기 때문이다. 1.x와 같이 앱이 그때까지 저장한 것이 보인다.
  - 시작도 못 한 답변의 오류는 이력에 넣지 않는다. 앱의 보관본에는 있다. 터미널에서 난 것은 보이지 않는다.
  - 30초를 기다리는 동안 멈춤을 누르면, 기다리기가 끝난 뒤에 처리한다. 이력을 읽는 계약에 취소 신호가 없다(1.x도 같다).
  - 되돌리지 않고 지운 메시지는 다루지 않는다. 2.x의 API에 메시지 하나를 지우는 기능이 없다.
  - 1.x의 보관본이 있는데 원본에 그 메시지가 하나도 없으면 원본만 보인다. 같은 ID로 다른 대화를 만들어 넣은 경우뿐이다.
  - 바뀐 시각은 1/1000초 단위다. 같은 순간에 두 번 바뀌고 그 사이에 읽으면 뒤의 것을 다음 변화 때 읽는다.
  - 사본으로 이은 새 대화는 터미널의 목록에 `Orcinus orca`라는 제목으로 보인다.
- 열린 입력 집합을 판정하는 산출물은 `partsOf` 하나다. 모르는 종류의 메시지는 건너뛴다 — 2.x는 버전마다 종류를 더한다.
- 같은 규칙이 두 자리에 있는 것: 답변 중의 화면(0371 `events.ts` · `session.ts`)과 다시 연 화면(`history.ts`)이다. 도구 이름 · 결과의 글 · 자동 입력은 같은 함수를 쓰고, 나머지는 AT-02가 둘을 견준다.
- 선택적 필드의 뜻: `previous`가 없으면 원본만 읽는다. `cursor`가 없거나 다른 종류면 보관본 전체를 1.x의 것으로 본다. `idle`이 없으면 0으로 본다 — 한 번도 끝나지 않은 답변은 답변 중이다.
- 시간·부하에 기대는 시험: AT-01의 "옮기는 동안" 하나다. 첫 조회가 "없음"이 아니면 실패로 알린다. 그 시점에 남은 시간은 2.5~3.0초였다(두 버전, 부하가 있을 때).

## 11. 구현 설계

규범은 §3 · §5 · §7 · §10이다. [`prototype.patch`](prototype.patch)는 그것을 지키는 한 벌이다 — 생산 7 파일 · UT 6 · 배치 규칙 1. 보호 사본은 들어 있지 않다.

```bash
git apply docs/handoff/0373-opencode-v2-history/prototype.patch   # 0372의 정정(ΔV1)까지 붙인 트리에 그대로 붙는다
```

앞의 구현이 참조 구현과 다르면 `v2/{adapter,errors,events,server,session,tools}.ts` · `ui-thread-rules.mjs`의 부분이 어긋날 수 있다. 그 부분은 앞의 구현을 기준으로 손으로 맞추고 구현 보고에 적는다.

| 변경/신규 파일 | 책임 | 변경 내용 | 테스트 seam |
|---|---|---|---|
| `v2/history.ts` | 원본을 읽어 화면의 메시지로 | 새 파일. 찾기 · 미루기 · 읽기 · 보관본과 잇기 · 메시지로 바꾸기 | 클라이언트와 저장 자리를 인자로 받는다. 바꾸는 부분은 순수 |
| `v2/server.ts` | 서버 얻기 | 폴더를 열지 않는 빌리기(`acquireReader`). 서버마다 한 번 묻는 저장 자리(`database`) | 0370의 가짜 프로세스 · `readDatabase`를 바꿔 끼운다 |
| `v2/adapter.ts` | 어댑터 | `readHistory` · `recoverSession`. 서버를 빌리는 인자를 한 함수로 모은다 | 가짜 서버 |
| `v2/errors.ts` | 오류 | 로그에 적을 까닭(`openCodeErrorReason`) — 앱이 만든 문장이거나 오류의 종류 | 순수 |
| `v2/tools.ts` | 도구 이름표 | 1.x의 이름 `bash` · `task`와 입력 칸 `filePath`를 더한다 | 순수 |
| `v2/session.ts` · `v2/events.ts` | 답변 중의 화면 | 자동 입력의 글(`receivedInput`)을 `session.ts`에서 `events.ts`로 옮기고, 도구 결과의 글(`textOf`)과 함께 내보낸다. 동작은 그대로다 | 0371의 시험 |
| `app/scripts/ui-thread-rules.mjs` | 배치 | `history`를 `staged`로, 실제 CLI 시험과 바탕 여섯을 허용 목록에 | IT-01 · 0340 |

### 테스트 가능성

- 바꿔 끼우는 자리: 서버 클라이언트 · 저장 자리를 묻는 함수 · 로그. 모두 인자나 기존 등록 자리다.
- 순서를 관측할 지점: 가짜 서버는 `session.get`을 부를 때마다 시험이 정한 답을 준다. "읽는 사이에 바뀜"과 "다 옮겼다는 답과 함께 나타남"을 이것으로 만든다. 30초는 가짜 시계로 넘긴다.
- 구현자 주의: 핵심 자리의 oracle이 시험 이름으로 고르는 것이 있으므로 `adapter.test.ts`의 묶음 이름 "대화의 원본"과 `server.engine.test.ts`의 "이력을 읽으려고 빌린 서버"는 그대로 둔다. **읽기와 기다리기는 조건 하나가 뒤집히면 끝나지 않는다** — 가짜 서버가 호출 횟수로 끊는다.

## 12. End-to-end 영향

### producer → consumer

```text
OpenCode의 원본 → v2/history.ts → NativeHistoryResult
  ├ 열기: agent/app/native-history.ts → (IPC) → data/…/native-sync.ts → 보관본 · 커서 · 색인을 한 번에 바꿈 → 화면
  └ 보내기: agent/app/chat-turn/native-session.ts → 이어 묻기 · 사본으로 잇기 · 까닭 알리기
```

- producer 기준: 메시지의 `id`는 서버의 것이다. 답변 여럿을 하나로 묶으면 나머지 ID를 `sourceIds`에 남긴다. 도구는 서버의 호출 ID를 쓴다.
- consumer 파생 규칙: 데이터 호스트는 메시지 ID와 도구 ID로 앱의 첨부 · 도구 기록을 붙이고, 앱에만 있는 뒤의 행을 이어 보인다. 지금과 같다.
- 파생 가능한 합성값이 정본을 우회하지 않는가: `kept`는 앞에서부터 몇 개가 1.x의 것인지다. 원본에서 다시 만들 수 없으므로 커서에 적는다. 보관본과 커서는 한 트랜잭션으로 바뀐다.

### 부팅/등록/초기화 변경 시 기존 소비처

| 기존 소비처 | 값 증가/변경 시 영향 | 회귀 AC |
|---|---|---|
| `SessionAdapter.readHistory`를 부르는 곳 둘 | 결과의 종류와 형이 같다. 코드를 바꾸지 않는다 | AC1 · AC10 |
| `OpenCodeServers.acquire`를 쓰는 곳(대화 · 제목 · 목록) | 그대로다. 새 메서드를 옆에 둔다 | VP-06 |
| `receivedInput` · `textOf`를 쓰던 답변 중의 화면 | 자리를 옮기고 내보냈을 뿐이다 | VP-05의 `session` · `events` · VP-06 |
| 도구 이름표 | 1.x의 이름 둘이 는다. 2.x 서버는 그 이름을 쓰지 않는다 | VP-05의 `tools` · VP-06 |
| 배치 검사의 `staged` | 1개가 는다. '전환'이 모두 지운다 | AC16 |

## 13. Lifecycle / 오류 / 정리

- 생성/시작: 이력을 읽을 때 서버가 없으면 띄운다. 대화를 여는 일은 대개 앱을 켠 뒤 처음 하는 일이라, 서버를 띄우는 시간(약 0.4초)이 여기에 든다. 폴더는 열지 않는다.
- 다음 전이: 원본을 처음 읽으면 1.x의 커서를 2.x의 커서로 바꾼다. 그 뒤로는 시각만 견준다.
- 취소/중단: 이력 읽기에는 취소가 없다(1.x도 같다). 끝까지 읽고 결과를 버린다. 기다리는 시간은 30초를 넘지 않는다.
- 종료/quit/crash: 읽는 중에 서버가 끝나면 `unavailable`이다. 보관본은 그대로이고, 다음에 열거나 물을 때 새 서버로 다시 읽는다.
- retry/timeout/partial failure: 다시 시도는 사용자가 한다(다시 열기 · 다시 보내기). 저장 자리를 묻다가 실패한 것은 기억하지 않고 다음에 다시 묻는다.
- cleanup/rollback: 서버는 결과와 상관없이 놓는다. 복구하려고 만든 세션은 첫 질문을 보내기 전에 실패하면 빈 채로 남는다. 1.x와 같고, 보관본은 잃지 않는다(0265).
- **다중 저장소 쓰기**: 이 handoff의 코드는 원본에도 앱의 DB에도 쓰지 않는다. `recoverSession`만 원본에 빈 세션을 만든다. 보관본의 교체는 지금의 데이터 호스트 코드가 한 트랜잭션으로 한다.

## 14. 성능 / 상한 / 최적화

| 대상 | 상한 |
|---|---|
| 바뀌지 않은 대화를 열거나 물을 때 | `session.get` 한 번(4~15 ms). 서버마다 처음 한 번은 저장 자리를 묻는 0.3~0.7초가 더 든다 |
| 바뀐 대화 | 메시지 200개마다 요청 하나. 3,000개(21 MB)에 1.0~1.4초 |
| 1.x의 대화를 처음 열 때 | 서버를 띄우고 옮기고 읽는 데 2.2~2.4초(대화 두 개인 DB) |
| 옮기기를 기다리는 시간 | 30초. 0.2초마다 다시 묻는다 |
| 보관본 | 원본의 응답을 그대로 함께 저장한다(0292). 상한은 두지 않는다 — 지금과 같다 |

- 호출 축소로 잃는 것: 행 전체를 견주던 것을 시각 하나로 바꾼다. 시각이 바뀌지 않는 변화는 보이지 않는다. 2.x의 API로 할 수 있는 변화 여덟 가지에서 모두 시각이 바뀌는 것을 쟀다(§8 표 B).

## 15. 외부 구현 포트 / 문서 계약 (해당 시)

해당 없음. 창과 주고받는 값도, 저장 형식(`native_history_snapshots`)도 바뀌지 않는다. 커서의 `checkpoint`는 하네스가 뜻을 정하는 칸이다.

## 16. 기존 결정·규칙과의 관계

| 기존 결정/규칙 | 출처 | 본문에서 건드리는 문장 | 결과 |
|---|---|---|---|
| OpenCode의 DB 파일을 읽어 전송 전에 확인한다 | 0262 D-035 | D-401 | 변경 — 서버 API로 확인한다(0369 §16) |
| OpenCode SQLite의 변경 위치를 읽기 커서로 쓴다 | 0265 D12 | D-402 | 변경 — 바뀐 시각을 쓴다. Claude의 부분은 그대로다 |
| 읽지 못했거나 견줄 수 없으면 커서를 앞당기지 않는다 | 0265 D10 | AC12 | 유지 |
| 원본은 하네스의 기본 자리에 두고, 다른 자리면 막는다 | 0265 D01 · D07 | D-405 | 일부 변경 — 자리를 모르기만 하면 막지 않는다. 다른 자리로 확인되면 지금처럼 막는다 |
| 터미널에서 더한 대화를 다시 열 때 보인다 | 0265 D06 | AC8 | 유지 |
| 열기만 해서는 모델을 부르지 않는다 | 0265 D09 | AC1 · AC7 | 유지 |
| 지워진 원본은 물을 때만 복구하고, OpenCode는 새 ID를 쓴다 | 0265 D14 | AC10 | 유지 |
| 말풍선에는 새 입력만 보인다 | 0265 D15 | AC10 | 유지 |
| 원본의 응답을 보관본 옆에 저장한다 | 0292 AC17 | §14 | 유지 |
| 배치 규칙 (k) — DB 모듈은 데이터 호스트만 | 0340 | AC16 | 유지 — '전환'이 OpenCode의 예외 두 줄을 지운다 |

바뀌는 세 줄은 '전환'이 ADR-032에 적는다.

## 17. 리스크 / 트레이드오프

| 리스크 | 완화/결정 |
|---|---|
| 옮기는 상태를 묻는 것이 `experimental` API다 | 고정 버전을 올릴 때 AT-01 ③ · ④가 드러낸다. 답이 없으면 30초 뒤에 알리고 보내지 않는다 — 사본을 잘못 만들지 않는 쪽이다 |
| 저장 자리를 명령으로 묻는다. 출력의 모양이 바뀔 수 있다 | 읽지 못하면 갱신만 멈추고 질문은 된다. AT-01이 두 버전의 실제 출력으로 본다 |
| 2.x가 옮긴 글의 모양이 바뀌면 첨부가 글로 보인다 | 보관본이 없는 1.x 대화에만 해당한다. AT-01 ②가 드러낸다 |
| 1.x가 보관한 앞부분과 원본이 다르다 | 원본에서 지운 것만 따르고, 그 밖에는 보관본이 옳다고 정했다(D-403). 1.x의 메시지는 더 바뀌지 않는다 |
| 전환까지 쓰이지 않는 코드가 늘어난다 | `staged` 등록이 남아 있으면 전환이 끝나지 않는다(0369 §7) |

- 되돌리기 어려운 결정: 1.x의 커서를 2.x의 커서로 바꾼다. 그러나 1.x로 되돌리면 1.x가 원본을 처음부터 다시 읽는다. 그때 2.x에서 이어 쓴 부분이 사라지는 것은 0369 C-07에 적은 것이다.
- 신규 의존성: 없음.

## 18. 영향 받는 파일 / 문서

- 생산 7 — 새 파일 1(`v2/history.ts` 270줄), 고친 파일 6(`v2/{adapter,errors,events,server,session,tools}.ts`).
- UT 6 — 새 파일 1(`v2/history.test.ts`), 고친 파일 5(`v2/{adapter,errors,server.engine,session,tools}.test.ts`). 구현자가 다시 쓸 수 있다.
- 보호 사본 9(새) — 구현 턴이 원본에서 복사한다.
- 배치 규칙 1 — `app/scripts/ui-thread-rules.mjs`.
- `session.test.ts`(0371)에서는 기대값 하나만 고친다 — `toMatchObject` 안의 정규식이라 지금은 무엇이든 통과한다. 동작은 그대로다.
- 문서는 '전환'이 고친다. 바뀌는 문장은 아래와 같다.

| 문서 | 지금 문장 | 바뀔 내용 |
|---|---|---|
| `docs/arch/backend/persistence.md:185` | "OpenCode는 native 환경의 DB·리소스를 사용한다" | 앱은 그 DB 파일을 열지 않고 서버의 API로 읽는다 |
| 〃 `:188` | "OpenCode 1.x는 session별 sequence·projection digest를 사용한다" | OpenCode는 서버가 준 바뀐 시각과, 앞에서부터 1.x가 보관한 메시지의 수를 쓴다 |
| `docs/decisions/009-harness-native-storage-authority.md:21` | "사용자 지정 ID 생성이 없는 OpenCode는 새 native ID를 …" | ADR은 고치지 않는다. 2.x는 ID를 정할 수 있지만 새 ID를 쓰는 결정은 그대로라고 ADR-032에 적는다 |

## 19. 게이트와 시간 분배

### 시간 분배 (이 PC에서 측정)

| 작업 | pair 시험(실행 시간) | 핵심 자리 × 항 변이 수 × oracle 시간 · 등록 변이 | 합 | 예산 |
|---|---|---|---|---|
| T1 — 원본 읽기 — 찾기 · 미루기 · 쪽 넘기기 · 보관본 | VP-02 1.6 s | C1: 3 = 4.7 s · C2: 5 = 7.4 s · C3: 1 = 1.4 s · C4: 6 = 10.0 s · C5: 10 = 17.0 s · C6: 3 = 4.8 s · C7: 5 = 7.6 s · M1 · M2 · M3 4.8 s | 62 s | 150 s |
| T2 — 원본의 메시지를 화면의 메시지로 | VP-04 1.7 s | C8: 14 = 21.9 s · C9: 2 = 3.0 s · C10: 11 = 17.9 s · C11: 14 = 22.1 s · C12: 3 = 4.8 s | 73 s | 150 s |
| T3 — 서버 빌리기 · 저장 위치 · 어댑터 · 1.x 도구 이름 | VP-05 4.7 s | C13: 3 = 5.3 s · C14: 2 = 4.9 s · C15: 4 = 11.1 s · M4 · M5 · M6 · M7 · M8 · M9 11.5 s | 45 s | 100 s |
| T4 — 실제 CLI 시험 · 규칙 · 앞 handoff 회귀 | VP-03 16.6 s · VP-06 8.0 s · VP-01 49.3 s | — | 74 s | 200 s |
| 전체 | 〃 | 변이 없는 oracle 5개 = 12.1 s 포함 | **254 s** | **600 s** |

- 측정 방법: 참조 구현을 붙인 트리에서 전체 게이트를 돌렸다 — PASS, 보호 25/25 · pair 6/6 · red 95 · green 0 · SKIP 0. 이 PC는 0372를 잴 때보다 약 2배 느린 상태였다.
- GitHub Windows 러너: 같은 게이트를 돌렸다 — PASS, 182초. 보호 25/25 · pair 6/6 · red 95 · green 0 · SKIP 0([실행 52734011061](https://github.com/muzaby/orca-skin/actions/runs/52734011061)). 같은 실행에서 실제 CLI 시험 140건과 어댑터 · 에이전트 호스트의 단위 시험 3,186건도 통과했다.
- 0378의 참조 구현 위로 옮긴 뒤 다시 돌렸다(2026-12-31) — PASS, 115초. 보호 27/27 · pair 6/6 · red 95 · green 0 · SKIP 0. GitHub Windows 러너도 PASS, 238초([실행 52993601805](https://github.com/muzaby/orca-skin/actions/runs/52993601805)).
- 0378의 정정(ΔV2) 위로 옮긴 뒤 다시 돌렸다(2027-01-01) — PASS, 110초. 보호 30/30 · pair 6/6 · red 95 · green 0 · SKIP 0. GitHub Windows 러너도 PASS, 264초([실행 53123043586](https://github.com/muzaby/orca-skin/actions/runs/53123043586)).
- 0378의 정정(ΔV3) 위로 옮긴 뒤 다시 돌렸다(2027-01-01, Linux) — PASS, 193초. 보호 30/30 · pair 6/6 · red 95 · green 0 · SKIP 0. 다른 게이트와 함께 돌린 시간이라 혼자 돌릴 때보다 길고, 이 PC는 앞줄의 값을 잰 PC보다 느리다(0378 plan §19). GitHub Windows 러너에서는 돌리지 않았다.
- 0372의 정정(ΔV1) 위로 옮긴 뒤 다시 돌렸다(2027-01-02, Linux) — PASS, 174초. 보호 33/33 · pair 6/6 · red 95 · green 0 · SKIP 0. 게이트 둘을 함께 돌린 시간이다. GitHub Windows 러너에서는 돌리지 않았다.
- 사용자 PC: 앞 handoff들의 게이트는 이 PC의 1.04~2.1배였다(0371 §19). 2.1배여도 약 550초로 예산 안이다.
- 작업별 예산: 그 작업만 돌린 시간(변이 없는 oracle 포함)이 늘어나도 넘지 않게 나눴다.
- 예산 밖의 준비: 첫 실행은 CLI 두 버전을 받는다. 게이트 전에 `node scripts/opencode-cli.mjs`로 받아 둔다.
- 줄인 방법: 자리의 oracle을 `history`의 시험 두 파일로 나눠 하나씩만 돌린다. 이력 모듈이 세션 모듈을 불러오지 않게 해 시험 하나를 2.3초에서 1.3초로 줄였다(전체 347초 → 262초). 0370 ~ 0372의 실제 CLI 시험은 게이트에서 빼고 라운드마다 한 번 돌린다(아래).
- 넘치면: 실제 CLI 시험의 2.4.6을 CI의 Windows workflow로 옮긴다. 시험이나 핵심 자리를 없애지 않는다.
- 결과 파일은 설계 커밋에 넣지 않는다 — 구현 게이트가 정본이다.

### gate.json

[`gate.json`](gate.json)이 정본이다 — `base` `26bacca0` · 보호 33(새 9 + 0378 5 + 0371 6 + 0370 5 + 0372 6 + 0359 1 + 0340 1) · pair 6 · 핵심 자리 15 · 등록 변이 9 · 동치 0 · 작업 4.

- 현재 코드에는 `history.ts`가 없어 `--dry-run`이 핵심 자리의 파일을 찾지 못한다. 참조 구현을 붙인 트리에서 읽었다 — pair 6 · 핵심 자리 15 · 변이 95.
- 작업마다 `--task T1`처럼 따로 돌릴 수 있다. T1 → T4의 순서면 앞의 작업이 뒤의 작업을 기다리지 않는다.

### 그 밖의 gate

- 적용할 하위 가이드: `app/AGENTS.md §better-sqlite3 ABI · 제약 환경 게이트 가이드`. 게이트는 `node node_modules/vitest/vitest.mjs run` · `node --test` · `node scripts/opencode-cli.mjs`만 쓴다.
- **저장 경로 대조**: `app/`에서 `node ../docs/handoff/0373-opencode-v2-history/evidence/opencode-db-path.mjs`. 1.x(1.18.27)와 2.x 두 버전이 같은 저장 위치를 말하는지 본다. Linux와 Windows에서 모두 같았다.
- 구현 마지막에 한 번: `node scripts/opencode-cli.mjs scripts/e2e/opencode-v2-`로 0370 ~ 0372 · 0378의 실제 CLI 시험까지 돌린다. CI의 Windows workflow도 돌린다.
- 전체 게이트 PASS + `npm run lint && npm run typecheck` + `node scripts/check-ui-thread.mjs` · `node scripts/check-test-budgets.mjs` · `node scripts/check-doc-inventory.mjs --check`.
- 사람 실기: 없음. 실제로 쓰던 1.x 대화를 여는 것은 '전환'의 Windows 실기에 넣는다(0369 §7).

## READY self-review

- [x] Decision Ledger가 0369 ~ 0372의 결정(번호 그대로)과 이번 결정 D-401 ~ D-408을 담았고, 조건절을 다르게 풀지 않았다.
- [x] Part I만 읽어도 완료 상태가 이해되고, 각 핵심 동작이 AC와 Technical Design에 연결된다.
- [x] AS-IS와 TO-BE가 같은 축으로 있고, Delta의 각 변경이 파일과 V에 추적된다.
- [x] 수치 · 전칭 표현 · 외부 규약 · 문서 앵커 · 기존 시험 인용을 실측했다. 재지 않은 것은 §10 선언 경계에 적었다.
- [x] AC 18건이 실행 가능한 동작 기준 · 시험 · 도달 경로를 가진다.
- [x] Baseline V의 노드 8개에 같은 레벨 `REQUIRED` pair가 있고, 앞 handoff의 노드는 `REGRESSION` pair 하나가 맡는다. INHERITED 노드는 없다.
- [x] **보호 시험 원본 9개가 `tests/`에 있고 현재 코드에서 실패한다**(설계 커밋에 사본 없음). 0370 ~ 0372의 참조 구현만 붙인 트리에서 실제 CLI 시험 16건이 모두 실패하고, 계약 시험은 모듈이 없어 읽히지 않고, 경계 시험은 양성 대조만 통과한다.
- [x] §10 census 넷이 미분류 0이고, 핵심 자리 15곳에 원문 인용과 좁은 oracle이 있고, 규칙 칸의 분기마다 UT 입력이 있다.
- [x] **시간 분배 합 254초 ≤ 600초**이고 `gate.mjs 0373 --dry-run`이 참조 구현을 붙인 트리에서 형식 오류 없이 읽는다.
- [x] 선언 경계는 잰 것과 재지 않은 것을 갈라 적었다. 열린 입력을 판정하는 것은 하나이고, 모르는 종류는 건너뛴다.
- [x] 공통 계약은 바꾸지 않는다. 되돌리기 어려운 결정은 없다.
- [x] INDEX `## 새 handoff 후보`에 겹치는 행이 없다. 0265가 남긴 N-0265-5(이미지의 base64를 문맥 예산으로 세는 것)는 공통 코드의 일이라 건드리지 않는다. 사람 실기로 미룬 순수 로직이 없다.
- [x] 게이트 명령이 `app/AGENTS.md`의 제약 환경 가이드와 충돌하지 않는다.
- [x] `ACTIVE 결정 ↔ AC` 대조 결과를 §3 갱신 메모에 적었고, 산출물 문장 규칙을 지켰다.

---

> **[구현자 기입]** 이하는 구현 턴에서 채운다. 절차 정본은 [`handoff-impl/SKILL.md`](../../../.agents/skills/handoff-impl/SKILL.md).

## [구현자 기입] 구현 보고 (r1)

| 필드 | 내용 |
|---|---|
| 구현 보고 | |
| 게이트 결과 | |
| 설계 대비 차이 | |
| Product/UX 파생 검토 | |
| 발견 | |

- 테스트 파일 규칙:
- CI:
- 대상 커밋: `(r1 구현 — 좌표는 INDEX)`

---

## [검증자 기입] 파생 이슈

| # | 이슈 | 출처 | 처리 | 상태 |
|---|---|---|---|---|
