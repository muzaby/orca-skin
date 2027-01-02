# Plan — 0372-opencode-v2-catalog

> 절차 정본은 [`handoff-plan/SKILL.md`](../../../.agents/skills/handoff-plan/SKILL.md), 협업/상태 머신은 [`docs/handoff/AGENTS.md`](../AGENTS.md).
> **문서 순서가 계약이다: Part I Product & UX Contract → Part II Technical Design.**

## 메타

| 항목 | 값 |
|---|---|
| slug | `0372-opencode-v2-catalog` |
| 작성자 | Claude Code |
| 일자 | 2026-12-30 |
| 매핑 | [0369](../0369-opencode-v2-replacement/plan.md) §11의 '목록과 MCP'. 앞은 [0370 서버](../0370-opencode-v2-server/plan.md) · [0371 채널과 권한](../0371-opencode-v2-channel/plan.md) · [0378 지시문](../0378-opencode-v2-instructions/plan.md), 이것을 기다리는 것은 '코드 실행'과 '전환'이다 |
| 상태 | READY — **0378이 PASS한 뒤에 구현을 시작한다**(0369 §11)<br>구현 전에 정정할 것: 다음 질문이 다른 질문의 답 없는 요청을 기다리는 자리 둘(`server.ts:195` · `mcp.ts:164 · 167 · 239`)이 0378의 D-919와 어긋난다([0378 plan §9](../0378-opencode-v2-instructions/plan.md)) |
| V mode | `Baseline V` |
| 기준 V | `none` — 0371이 검증을 마치기 전에 쓴 plan이라 상속하지 않는다. 0370 · 0371 · 0378의 보호 시험을 `REGRESSION` pair로 다시 돌린다 |
| 이번 V revision | `V1` |
| 유효 V | `V1` |
| gate | [`gate.json`](gate.json) · 보호 시험 [`tests/`](tests/) 8파일 + 앞 handoff의 16파일 · 시간 예산 600초(사용자 PC) |
| 구현 주체 | **Claude** — 의존성 교체(비기능). 사용자가 바꿀 수 있다 |

# Part I — Product & UX Contract

## 1. Context / 목표

- 해결하려는 문제: 앱이 OpenCode의 모델 · 에이전트 · 명령 · 플러그인 · MCP를 읽고 켜고 끄는 코드는 1.x 전용이다. 저장된 엔진 설정을 2.x에 그대로 넘기면 프로젝트 설정이 제공자를 막고, 긴 대화가 요약되고, 이미지를 못 받는 게이트웨이의 대화가 망가진다(0369 C-03 · C-04 · C-28).
- 완료 후 달라지는 것: 2.x 서버에서 목록을 읽고 MCP를 연결하는 모듈이 `app/src/agent/adapters/opencode/v2/`에 생긴다. **앱은 '전환' handoff까지 지금의 1.x로 돈다.** 지금 앱에서 바로 달라지는 것은 없다.
- 성공을 사용자 관점에서 한 문장으로: 전환한 뒤에도 입력란의 목록 · MCP 켜고 끄기 · `@` 지정이 지금처럼 되고, 답하지 않는 MCP가 있어도 첫 질문은 2초만 늦고, 지금 쓰는 엔진 설정으로 그대로 답한다.

## 2. 사용자 의도 / 요구 출처

| 구분 | 내용 | 출처 |
|---|---|---|
| 명시 요구 | "opencode: 2.x 대체" · "첨부 md의 1단계까지만 적용이 목표" | 0369 사용자 턴 1(2026-12-29) |
| 명시 요구 | "369 draft를 ready 전환할 것" — 0369에서 비어 있던 하위 plan을 모두 만든다 | 사용자 턴(2026-12-30) |
| 명시 요구 | MCP 연결에 수백 초를 쓰지 않는다 · 설정을 바꾸면 답변 중에도 바로 적용한다 | 첨부 설계의 요구 17 · 21 |
| 추론 의도 | 지금 되는 것은 전환 뒤에도 같게 한다. 달라지는 것은 §5에 모두 적는다 — 추론 | "2.x 대체"는 기능을 바꾸라는 말이 아니다 |

## 3. Decision Ledger

D-001 ~ D-015는 0369 §3, D-101 ~ D-105는 0370 §3, D-201 ~ D-212는 0371 §3의 번호 그대로다. 이 handoff에 닿는 것만 옮겼다. D-301부터가 여기서 정한 것이다.

| ID | 결정 | 이유/조건 | 출처 | 상태 | 대체 관계 |
|---|---|---|---|---|---|
| D-004 | 서버는 앱을 끝낼 때까지 켜 두고, 쉬는 폴더만 60초 뒤에 닫는다 | 목록을 읽는 일도 같은 서버와 폴더를 빌린다 | 0369 D-004 | ACTIVE | — |
| D-005 | MCP 연결에 수백 초를 쓰지 않는다. OpenCode의 연결은 2.x 서버에 맡긴다 | 요구 17. 서버가 연결을 기다려 주는 시간은 합쳐 2초다 | 0369 D-005 | ACTIVE | — |
| D-007 | OpenCode 설정이 바뀌면 답변 중이어도 바로 적용한다 | 요구 21 | 0369 D-007 | ACTIVE | — |
| D-008 | 권한 규칙이 터미널에 영향을 주지 않게 한다. OpenCode 플러그인을 두지 않는다 | 요구 22 | 0369 D-008 | ACTIVE | — |
| D-011 | Windows 확인은 GitHub Actions의 Windows 러너로 한다 | 배포 타깃이 Windows다 | 0369 D-011 | ACTIVE | — |
| D-012 | 지원하는 가장 낮은 버전은 2.4.6이다 | 실제 CLI 시험을 2.4.6과 고정 버전에서 모두 돌린다 | 0369 D-012 | ACTIVE | — |
| D-013 | 모든 대화에 같은 지시문은 서버 설정의 `instructions`로 넘긴다 | 지시문이 다르면 서버도 다르다. 목록과 제목도 같은 것을 넘긴다(D-308) | 0369 D-013 | ACTIVE | — |
| D-101 | 새 모듈을 앱에 연결하지 않는다. 배치 규칙에 `staged`로 등록하고 '전환'이 등록을 지운다 | 0370과 같은 이유 | 0370 D-101 | ACTIVE | — |
| D-301 | 서버가 설정의 MCP를 스스로 등록하지 못하게 한다. 앱이 모두 꺼진 채로 등록하고 켠 것만 연결한다 | 그대로 두면 폴더를 열어 보기만 해도 모두 뜬다. 꺼 달라는 설정을 덧붙이는 방법은 듣지 않는다 | 실측 | ACTIVE | 첨부 설계의 "끈 MCP를 주입 설정에 적는다"를 바꿈 |
| D-302 | 연결을 시작하는 때는 지금과 같다 — 입력하려 할 때와 질문을 보낼 때. 목록을 보기만 하면 연결하지 않는다 | 0289 D19 | 설계 | ACTIVE | — |
| D-303 | 질문은 연결을 기다리지 않고 보낸다. 서버가 2초까지 잡아 둔다. `@`로 지정했거나 앱에서 켠 MCP만 연결되거나 실패할 때까지 기다린다 | 0289 D17의 결과와 같다. 기다리는 일을 서버가 한다 | 실측 | ACTIVE | 0289 D17의 방법 |
| D-304 | 2초를 넘겨 실패한 MCP는 `@` 지정 · 앱에서 켬 · 새로 고침 때만 다시 연결한다. 바로 실패한 것은 다음 질문이 다시 연결한다 | 다시 연결하면 질문마다 2초가 든다. 1.x는 질문마다 다시 연결했다 | 실측 | ACTIVE | — |
| D-305 | 설정 파일을 고치면 답변 중이어도 앱이 바로 다시 등록한다. 앱에서 끈 것과 앱이 관리하는 MCP의 정의는 답변이 끝난 뒤 바꾼다. 끄지 못한 것은 그 질문에서 막는다 | D-007 · 0289 D28 · 0337 D-001 | 설계 | ACTIVE | 0369 §16의 "서버가 바로 적용한다" |
| D-306 | 제공자를 고르는 값(`enabled_providers` · `disabled_providers`)은 정책 파일에 둔다. 사용자가 `OPENCODE_CONFIG`를 쓰면 주입 설정에 둔다. 그래도 막히면 고칠 파일과 키를 알린다 | 정책은 앞 문서가 이긴다. 주입 설정은 프로젝트보다 뒤다(0369 C-03) | 실측 | ACTIVE | — |
| D-307 | 모델에 적지 않은 값은 1.x와 같게 채운다 — 한도 0 · 글만 받음 · 변형 없음. 카탈로그에 있는 모델은 채우지 않는다 | 카탈로그의 모델은 채우면 한도와 이미지 입력을 잃는다. 어느 쪽인지는 서버에 물어 정한다 | 실측 | ACTIVE | 0369 C-04 · C-28의 "넣는다" |
| D-308 | 목록 읽기 · 제목 만들기도 대화와 같은 공통 지시문을 넘긴다 | 지시문은 서버를 가르는 값이다. 다르면 엔진마다 서버가 둘 뜬다 | 설계 | ACTIVE | — |
| D-309 | 첫 서버가 뜰 때까지는 서버를 하나씩 띄운다 | OpenCode의 DB가 없을 때 둘을 함께 띄우면 하나가 죽는다 | 실측 | ACTIVE | — |
| D-310 | 대화가 없는 폴더의 목록은 서버를 띄우지 않고 설정 파일에서 읽는다. 읽는 규칙은 2.x 서버와 같게 하고, 생성한 설정으로 서버와 대조한다 | 지금도 파일에서 읽는다. 1.x와 파일의 차례 · 끄는 값이 다르다 | 실측 | ACTIVE | — |
| D-311 | 서버가 스스로 바꾼 것(연결 · 설정 · 플러그인)은 화면의 목록만 다시 보낸다 | 다시 맞추면 그 요청이 또 이벤트를 낳는다 | 설계 | ACTIVE | — |

### 갱신 메모

- 추가: D-301 ~ D-311. SUPERSEDED는 없다.
- 변경: 0369 §16의 한 문장을 D-305가 바로잡는다. 결과(답변 중에도 바로 적용)는 같고 하는 쪽이 앱이다.
- 유지: 0289 D17 · D19 · D24, 0337 D-001 · D-003, 0282 D-017 · D-030.
- 보호 시험의 단언 하나를 0374가 고쳤다 — `opencode-v2-catalog.cli.integration.test.ts`의 플러그인은 켜짐 / 꺼짐만 본다. 1.x 플러그인의 상태 이름은 0374가 정한다(0374 D-507).
- 0377이 보호 시험의 가짜 하나를 고쳤다 — `opencode-v2-catalog-wiring.contract.test.ts`의 `invalidateOpenCodeDiscovery`를 값으로 적었다. 전환하면 조립점에서 그 이름이 없어진다.
- D-305의 "답변이 끝난 뒤"는 백그라운드 작업도 모두 끝난 뒤다(0377 C-54). 앱이 관리하는 MCP를 고칠 때 대화까지 다시 여는 것은 0377이 없앤다(0377 C-52).
- `ACTIVE 결정 ↔ AC` 대조: D-004 ↔ AC11 · D-005 ↔ AC2 · D-007 ↔ AC6 · D-008 ↔ AC7 · D-011 ↔ §19 · D-012 ↔ 실제 CLI 시험 전부 · D-013·D-308 ↔ AC11 · D-101 ↔ AC21 · D-301·D-302 ↔ AC1 · D-303 ↔ AC2·AC3 · D-304 ↔ AC2 · D-305 ↔ AC5·AC6·AC8·AC9 · D-306 ↔ AC15 · D-307 ↔ AC16·AC17·AC18 · D-309 ↔ AC19 · D-310 ↔ AC14 · D-311 ↔ AC20. **충돌 0**.

## 4. 요구 비판적 검토

| 질문 | 판단 | 근거 |
|---|---|---|
| 증상이 아니라 원인을 겨냥하는가 | 예 | 열어 보기만 해도 MCP가 뜨는 것은 서버의 등록 플러그인 때문이다. 연결된 것을 뒤늦게 끄지 않고 그 플러그인을 끈다 |
| 이미 되는 기능인가 | 일부 | 연결을 기다려 주는 일은 서버가 한다. 앱이 2초를 세던 코드(`v1/mcp-control.ts:269`)는 만들지 않는다 |
| 더 작은 해법이 있는가 | 없다 | 서버에 맡기기만 하면 켜고 끄기 · `@` 지정 · 앱이 관리하는 MCP가 되지 않는다. 등록과 해제는 앱이 해야 한다 |
| 요구/첨부 자료가 코드와 맞는가 | 일곱 곳이 다르다(§8 표 C) | 실측 |
| 기존 결정·규칙과 충돌하는가 | 0289 D26과 0291 D-007을 바꾼다. 0369가 이미 정했다 | §16 |

- 사용자에게 올릴 결정: 없다. 1.x와 달라지는 다섯 가지(§5의 "달라짐")는 2.x 서버의 규칙이거나 요구 17 · 21의 결과다. 릴리스 노트에 적을 것은 §6에 모았다.
- 측정으로 닫은 사실: MCP를 꺼진 채로 등록하는 방법 · 서버가 기다려 주는 시간 · 설정 파일의 차례와 끄는 값 · 모르는 모델에 붙는 기본값 · 서버 둘이 함께 뜰 때의 충돌(§8 표 B).

## 5. 동작 / 사용자 흐름

```text
대화를 열어 본다 ── 서버의 목록(모델 · 에이전트 · 플러그인 · 명령)을 읽는다. MCP는 연결하지 않는다
  │                 아직 대화가 없는 폴더면 서버를 띄우지 않고 설정 파일만 읽는다
  ▼
입력하려 한다 ───── 폴더의 MCP를 모두 꺼진 채로 등록하고, 켠 것만 함께 연결을 시작한다
  ▼
보낸다
  ├─ `@`로 지정했거나 앱에서 켠 MCP ─ 연결되거나 실패할 때까지 기다린다(멈추면 그만둔다)
  ├─ 나머지 MCP ───────────────── 기다리지 않는다. 서버가 연결을 시작한 때부터 2초까지 잡아 둔다
  ├─ 연결하지 못한 지정 MCP · 끄지 못한 MCP ─ 이번 질문에서 그 도구를 막는다
  └─ 고른 모델의 제공자가 막힘 ──── 보내지 않고, 고칠 파일과 키를 알린다
  ▼
답변 중에 바뀜
  ├─ 설정 파일을 고침 ─────────── 바로 다시 등록한다(답변 중이어도)
  ├─ 앱에서 끔 · 앱의 MCP를 고침 ── 답변이 끝난 뒤 바꾼다
  └─ 앱에서 켬 ───────────────── 바로 연결을 시작하고, 다음 질문이 그것을 기다린다
```

### 상태와 전이

**지금(1.x)과 같게 보이는 것이 기준이다.** 달라지는 줄에는 "달라짐"을 적었다.

| 시작 상태 | 일어난 일 | 시스템 동작 | 보이는 결과 |
|---|---|---|---|
| 대화가 없는 폴더 | 화면을 엶 | 설정 파일을 읽는다. 서버를 띄우지 않는다 | MCP와 플러그인의 이름 · 켜짐 |
| 대화를 엶 | 목록이 보임 | 서버에서 읽는다 | 목록. MCP는 연결 전이다 |
| 〃 | 입력하려 함 | 등록하고 켠 것을 함께 연결한다 | 연결 중 → 연결됨 · 실패 · 로그인 필요 |
| 연결 중인 MCP가 있음 | 첫 질문 | 바로 보낸다. 서버가 2초까지 잡아 둔다 | 질문이 최대 2초 늦는다. 늦은 것의 도구는 그 답변의 다음 단계부터 쓴다 |
| MCP가 2초를 넘겨 실패함 | 다음 질문 | 다시 연결하지 않는다 | **달라짐(D-304)** — 1.x는 질문마다 다시 연결하며 2초씩 기다렸다. 다시 연결하려면 `@`로 지정하거나 새로 고친다 |
| MCP가 바로 실패함 | 다음 질문 | 다시 연결한다 | 지금과 같다 |
| 켠 MCP | `@`로 지정한 질문 | 연결되거나 실패할 때까지 기다린다 | 연결되면 쓴다. 실패하면 그 도구 없이 답한다 |
| 꺼짐 | 앱에서 켬 | 연결을 시작한다 | 다음 질문이 그 연결을 끝까지 기다린다 |
| 연결됨 · 답변 중 | 앱에서 끔 | 답변이 끝난 뒤 해제한다. 그동안 목록에 `configurationPending`을 적는다 | 답변이 끝나면 꺼짐. 다음 질문에는 도구가 없다 |
| 연결됨 | 설정 파일을 고침 · 지움 | 다시 등록하고 연결한다 · 뺀다 | **달라짐(D-007)** — 답변 중이어도 바로 바뀐다. 1.x는 새 대화부터 |
| 프로젝트 설정이 전역의 MCP를 다시 정의함 | 앱에서 켜고 끔 | 따르지 않는다. 프로젝트의 값을 쓴다 | 까닭을 보인다. 지금과 같다 |
| 앱이 관리하는 MCP | 로그아웃 · 앱에서 지움 | 바로 꺼진 것으로 다룬다 | 다음 질문부터 도구가 없다 |
| 권한 설정이 금지한 MCP | 질문 | 모델에 보이지 않는다 | 묻지 않는다. 불러도 실행되지 않는다 |
| 서버의 목록을 하나 읽지 못함 | 화면을 다시 읽음 | 앞서 읽은 것을 보인다 | 목록이 비지 않는다. 일부만 읽었다고 알린다 |
| 엔진을 고름 | 프로젝트 설정이 다른 제공자만 허용함 | 엔진의 값이 이긴다 | 답한다 |
| 〃 | 전역 · 관리자 설정이 막음 | 보내지 않는다 | "OpenCode 설정이 '…' 제공자를 막았습니다"와 고칠 파일 · 키 |
| 호스트 연결(엔진 없음) | 모델 목록을 읽음 | 서버에서 읽는다 | 사용자의 설정에 있는 제공자의 모델 |

### 파생 UX / 엣지케이스

- 모델에 적지 않은 값을 채우는 일은 사용자에게 보이지 않는다. 처음 한 번은 채운 서버에 물어 카탈로그의 모델인지 확인하고, 그렇다면 채우지 않은 서버로 바꾼다. 그 뒤로는 처음부터 맞게 띄운다.
- 프로젝트 설정에서 `{"mcp": {"docs": {"enabled": false}}}`처럼 끄는 값만 적은 항목은 2.x 서버가 버린다. 전역에서 켠 `docs`가 그 프로젝트에서도 켜진다. **달라짐** — 앱도 서버와 같게 보인다.
- `OPENCODE_CONFIG_DIR`은 2.x에서 전역 폴더를 대신한다. 1.x에서는 더하는 폴더였다. **달라짐** — 앱도 서버와 같게 읽는다.
- 2.x는 작업 폴더의 위 폴더를 파일 시스템의 루트까지 읽는다. 저장소 밖의 `opencode.json`도 적용된다. **달라짐** — 앱도 서버와 같게 읽는다.
- 잘못 적은 MCP 항목은 서버가 조용히 버린다. 앱의 설정 화면에는 켜고 끌 수 없는 것으로 까닭과 함께 보인다.
- 사용자가 만든 MCP의 이름이 앱의 MCP를 부르는 이름과 겹치면, 앱의 것은 등록한 이름으로 부른다. 지금과 같다.

## 6. 범위 / 비범위

- **범위**: 2.x의 모델 · 변형 · 에이전트 · 명령 · 스킬 · 플러그인 목록, 호스트 연결의 모델 목록, 설정 파일로 만드는 목록, MCP의 등록 · 연결 · 해제 · 지정 · 제외 · 다시 읽기, 앱이 관리하는 MCP, 엔진 설정의 빈 값 채우기와 제공자 제한, 제목 만들기까지 같은 서버 쓰기.
- **비범위**: 앱에 연결하기('전환') · 코드 실행('코드 실행') · 엔진 폼에 문맥 한도 칸 추가(N-0262-3) · 플러그인을 켜고 끄기(지금도 없다).

| 미룬 항목 | 맡는 곳 | 이 handoff가 남긴 자리 |
|---|---|---|
| `index.ts`를 2.x로 바꾸기 | 전환 | `v2/index.ts`가 같은 계약(`OpenCodeImplementation`)을 채운다. `import` 한 줄을 바꾼다 |
| 1.x 폴더의 파서 · 스킬 폴더를 v1 밖으로 옮기기 | 전환 | 2.x는 `src/node/adapters/opencode/config.ts` 하나만 거친다 |
| 데이터 호스트의 스킬 목록(`data/app/skill-catalog.ts`)을 2.x의 폴더에 맞추기 | 전환 | 폴더를 고르는 규칙은 §8 표 B에 쟀다 |
| 1.x 플러그인에 "이전 필요"를 보이기 | 화면 | 목록은 `plugin:<id>` · 상태(`enabled` · `failed` · `configured`)로 온다 |
| 켠 MCP가 코드 안에서만 불리게 되는 변화 | 코드 실행 | `codemode`를 적지 않고 등록한다 |

**릴리스 노트에 적을 것**('전환'이 0369 §6의 표에 더한다)

| 바뀌는 것 | 적을 말 |
|---|---|
| 프로젝트에서 `enabled: false`만 적어 끈 전역 MCP | 프로젝트 설정에 그 MCP의 정의를 함께 적거나 앱에서 끈다 |
| `OPENCODE_CONFIG_DIR` | 2.x는 전역 폴더 대신 이 폴더만 읽는다 |
| 위 폴더의 `opencode.json` | 저장소 밖의 위 폴더에 있는 설정도 적용된다 |
| 늦게 실패한 MCP | 질문마다 다시 연결하지 않는다. `@`로 지정하거나 새로 고친다 |

## 7. Requirements / Acceptance — `R ↔ AT`

실제 CLI 시험은 2.4.6과 고정 버전(2.6.7)에서 한 벌씩 돈다. 모델은 시험이 띄운 이 PC의 모의 서버다.

| R | AT / AC | 동작 기준 (Given / When / Then) | 보호 시험 원본 → 사본 | 프로덕션 도달 경로 |
|---|---|---|---|---|
| R-01 | AC1 | 켠 MCP가 있는 폴더에서 목록을 읽기만 하면 **MCP 프로세스 0개**, 입력하려 하면 연결을 시작한다 | AT-01 · ST-01 | `prepareComposer` → `activate` → `converge` → `mcp.add` · `mcp.connect` |
| R-01 | AC2 | 답하지 않는 MCP가 있어도 **첫 질문은 2초만 더 걸리고, 다음 질문은 기다리지 않는다.** 2초를 넘겨 실패한 것은 지정 · 켬 · 새로 고침 때만 다시 연결한다 | AT-01 · ST-01 | `submit` → `retry` · 서버의 대기 |
| R-01 | AC3 | `@`로 지정한 MCP와 앱에서 켠 MCP는 **연결되거나 실패할 때까지 기다린 뒤** 보낸다. 그동안 멈추면 보내지 않는다 | AT-01 · ST-01 | `submit` → `needed` → `attempts` |
| R-01 | AC4 | 앱에서 끈 MCP는 모델에 보이지 않고, 켜면 다음 질문부터 보인다. 앱의 값은 **전역과 정의가 같은 MCP에만** 쓴다 | AT-01 · UT | `extensionControl.global` → `desired` |
| R-01 | AC5 | 답변 중에 끄면 그 답변은 MCP를 끝까지 쓰고, **끝난 뒤 해제한다.** 그동안 목록에 `configurationPending`을 적는다 | AT-01 · ST-01 · IT-01 | `observe` → `idle` → `mcp.disconnect` |
| R-01 | AC6 | 프로젝트의 설정 파일을 고치면 **답변 중이어도** 새 정의로 다시 연결한다. 지우면 뺀다. 연결하는 중에 바뀐 것은 그 시도가 끝난 뒤에 맞춘다 | AT-01 · ST-01 | `config.updated` → `reconcile` |
| R-01 | AC7 | 권한 설정이 금지한 MCP는 모델에 보이지 않고, 모델이 불러도 **묻지 않고 실행되지 않는다** | AT-01 | 서버의 규칙 |
| R-01 | AC8 | 지정했는데 연결하지 못한 MCP와 끄지 못한 MCP는 이번 질문에서 막는다. 상태를 알 수 없으면 모두 막고 보낸다 | ST-01 | `submit` → `excluded` → 채널의 승인(0371 AC13) |
| R-01 | AC9 | 앱이 관리하는 MCP를 쓴다. 바뀌지 않은 것은 다시 연결하지 않고, 로그아웃하거나 앱에서 지우면 바로 끈다. **비밀값은 앱의 파일에 남지 않는다** | AT-02 · ST-01 · UT | `ManagedMcpRuntime` → `managed-mcp.ts` → `mcp.add` |
| R-02 | AC10 | 모델과 변형 · 에이전트 · 플러그인 · 명령 · 스킬을 읽는다. 끈 변형, 하위 작업용과 숨긴 에이전트, 내장 플러그인은 보이지 않는다 | AT-02 · UT | `OpenCodeLists` |
| R-02 | AC11 | 입력란의 목록 · 대화 · 제목 만들기가 **서버 하나를 함께 쓴다** | AT-02 · IT-01 | `sharedInstructions` → `prepareComposer` · `sendMessage` · `complete` |
| R-02 | AC12 | 호스트 연결은 엔진 없이 사용자의 설정에 있는 제공자의 모델을 읽는다. 없는 제공자면 까닭과 함께 실패한다 | AT-02 | `listProviderModels` |
| R-02 | AC13 | 목록 하나를 읽지 못하면 앞서 읽은 것을 보이고 일부만 읽었다고 알린다. **닫힌 대화는 서버에 묻지 않는다** | UT | `channel.nativeResources` |
| AR-02 | AC14 | 설정 파일만 보고 만든 목록이 **서버가 읽은 것과 같다** — 시드로 만든 설정 네 벌 | IT-02 · UT | `configuredOpenCodeResources` ↔ `config.get` · `plugin.list` |
| R-02 | AC15 | 프로젝트가 다른 제공자만 쓰게 해도 고른 엔진으로 답한다. 전역 · 관리자 설정이 막으면 보내지 않고 **파일과 키를 알린다** | AT-02 · UT | `openCodeEngine` → 정책 파일 · `blockedProvider` |
| R-02 | AC16 | 한도를 적지 않은 모델은 185,000 토큰을 쓴 뒤에도 **자동 요약 0회** | AT-02 · UT | `openCodeEngine` → `limit` |
| R-02 | AC17 | 이미지를 받는다고 적지 않은 모델에 이미지를 보내면 **이미지 없이 답하고 다음 질문도 받는다** | AT-02 · UT | `openCodeEngine` → `modalities` |
| R-02 | AC18 | 카탈로그에 있는 모델의 한도 · 이미지 입력 · 변형은 그대로다 | AT-02 · UT | `recognize` → `known` |
| R-02 | AC19 | OpenCode를 처음 쓰는 PC에서 엔진 둘을 함께 써도 모두 답한다 | AT-02 · UT | `start` → `stored` |
| AR-01 | AC20 | 앱에서 MCP를 끄면 열린 폴더에서 해제하고, **서버에서 상태가 바뀌면 화면의 목록이 바뀐다** | IT-01 | `OpenCodeMcpReconcile` → `reconcileConnections` · `onResourcesChanged` |
| AR-03 | AC21 | 지금 앱은 1.x로 돈다 — 새 모듈은 `staged`로만 등록한다. 0370 · 0371 · 0378의 계약은 그대로다 | IT-03 · 0370 · 0371 · 0378의 ST · IT | `check-ui-thread` |

| 이름 | 보호 시험 원본(`tests/`) | 사본(`app/`) |
|---|---|---|
| AT-01 | `opencode-v2-mcp.cli.integration.test.ts` · `opencode-v2-mcp-late.cli.integration.test.ts` | `scripts/e2e/` |
| AT-02 | `opencode-v2-catalog.cli.integration.test.ts` | `scripts/e2e/` |
| IT-02 | `opencode-v2-config.cli.integration.test.ts` | `scripts/e2e/` |
| ST-01 | `mcp.lifecycle.test.ts` | `src/agent/adapters/opencode/v2/` |
| IT-01 | `opencode-v2-catalog-wiring.contract.test.ts` | `src/agent/app/agent-host/` |
| fixture | `opencode-v2-catalog.testfixture.ts` | `scripts/e2e/` |
| fixture | `mcp.testfixture.ts` | `src/agent/adapters/opencode/v2/` |
| IT-03 · 회귀 | 0371의 5파일 · 0370의 5파일 · 0340의 `execution-layout.test.mjs` | 그대로 |

0369 §7의 조건 여섯 개는 1 → AC1 ~ AC9, 2 → AC1, 3 → AC12, 4 → AC15, 5 → AC16, 6 → AC17로 옮겼다. 0371이 미룬 "금지한 MCP의 실제 CLI 시험"은 AC7이다.

AC가 21건이라 나누지 않는다. MCP와 목록은 같은 서버 · 폴더를 빌리고 같은 픽스처를 쓴다.

### AC 검증 주의사항

- AC1의 "0개"는 시험이 만든 MCP가 켜질 때 남기는 파일의 수로 본다. 목록을 읽고 0.5초를 더 기다린 뒤 센다.
- AC2의 "2초만"은 첫 답이 끝난 뒤에도 그 MCP가 아직 연결 중인 것으로 본다. 실패할 때까지(기본 30초) 기다렸다면 `failed`가 된다. 다음 질문은 2초 안에 끝나는지 잰다.
- AC6은 답변이 도는 중에 파일을 고치고, 그 답변이 부른 도구의 결과가 새 정의의 것인지 본다.
- AC9의 "남지 않는다"는 앱의 데이터 폴더에 있는 모든 파일에서 토큰을 찾아 0건인지 본다. 토큰이 MCP에 닿은 것도 함께 본다.
- AC14는 앱이 읽은 켜짐 · 이름과 서버의 `config.get`을 견준다. 잘못 적은 항목 · 망가진 파일 · 두 형식을 섞은 파일이 시드마다 들어간다.
- AC16은 모의 모델이 185,000 토큰을 썼다고 알린 뒤 다음 질문에서 요약 요청이 오는지 본다.
- AC13 · AC8은 실제 CLI로 그 상태를 만들기 어려워 가짜 서버로 본다.

## 7-A. V / Trace Matrix

- 기준 V: 없음. 0370 · 0371과 같은 트리에 놓이지만 0371이 검증을 마치기 전에 쓴 plan이라 상속하지 않는다. 두 plan과 0378의 보호 시험은 `VP-10`이 그대로 다시 돌린다.
- 모든 노드가 `NEW`이거나 앞 handoff의 것을 바꾸는 `CHANGED`다. `INHERITED`는 없다.
- `NOT_REQUIRED`는 없다. `gate.json`의 pair와 아래 표가 같다.

### Node registry

| Node | 레벨 | 계약 / 본문 절 | provenance | 기준선 출처 / 대체 node |
|---|---|---|---|---|
| R-01 | R | AC1 ~ AC9 — MCP / §5 · §7 | NEW | — |
| R-02 | R | AC10 ~ AC13 · AC15 ~ AC19 — 목록과 엔진 설정 / §5 · §7 | NEW | — |
| SD-01 | SD | MCP 하나의 수명 — 등록 · 연결 · 해제 · 실패 뒤의 처리 / §9 · §13 | NEW | — |
| AR-01 | AR | AC11 · AC20 — 앱의 설정과 목록이 서버까지 이어지는 배선 / §12 | NEW | — |
| AR-02 | AR | AC14 — 설정 파일을 읽는 규칙이 서버와 같다 / §8 표 B | NEW | — |
| AR-03 | AR | AC21 — 배치 규칙과 지금 앱의 동작 / §11 | CHANGED | 0371 AR-03 |
| MD-01 | MD | 엔진 설정의 빈 값 · 정책 파일 · 서버 얻기 / §10 | CHANGED | 0370 MD-01 · 0371 MD-01의 서버 프로필 |
| MD-02 | MD | MCP를 모으고 맞추는 규칙 / §10 | NEW | — |
| MD-03 | MD | 목록 · 설정 파일 · 막힌 제공자 / §10 | NEW | — |
| MD-04 | MD | 채널의 목록 · 어댑터 · 공통 지시문 / §10 | CHANGED | 0371 MD-04 · MD-05 |

### Pair registry

| Pair | left ↔ right | requiredness | production path `start → edges → end` | 시험 (보호 원본 / UT) | 핵심 자리(§10) | 작업 |
|---|---|---|---|---|---|---|
| VP-01 | R-01 · R-02 ↔ AT-01 · AT-02 | REQUIRED | 어댑터 → 서버 → 실제 CLI → MCP · 모의 모델 | 보호 AT-01(2파일) · AT-02 | C1 ~ C22 | T5 |
| VP-02 | SD-01 ↔ ST-01 | REQUIRED | `activate` · `submit` · `config.updated` → `converge` → `mcp.*` | 보호 ST-01 | C9 ~ C14 | T2 |
| VP-03 | AR-01 ↔ IT-01 | REQUIRED | 앱의 데이터 → 에이전트 호스트 → 어댑터 → 서버 → 화면 방송 | 보호 IT-01 | M17 ~ M20 | T4 |
| VP-04 | AR-02 ↔ IT-02 | REQUIRED | 설정 파일 → `configuredOpenCodeResources` ↔ `config.get` | 보호 IT-02 | C17 · C18 | T5 |
| VP-05 | AR-03 ↔ IT-03 | REQUIRED | `ui-thread-rules.mjs` → 배치 검사 | 보호 `opencode-v2-boundary` · `execution-layout` | — | T5 |
| VP-06 | MD-01 ↔ UT | REQUIRED | 엔진 설정 → `openCodeEngine` → 서버 프로필 → `acquire` | UT `engine` · `server.engine` · `server-profile` | C1 ~ C6 | T1 |
| VP-07 | MD-02 ↔ UT | REQUIRED | `config.get` → `desired` → `fit` | UT `mcp` · `managed-mcp` · `folders` | C7 ~ C16 | T2 |
| VP-08 | MD-03 ↔ UT | REQUIRED | 서버의 목록 · 설정 파일 → 화면의 행 | UT `configured-resources` · `catalog` · `choice` | C17 ~ C21 | T3 |
| VP-09 | MD-04 ↔ UT | REQUIRED | 채널 · 어댑터 → 목록 · 지시문 | UT `channel` · `adapter` · `builder` · `mcp-reconcile` · `send.agent-profile` | C22 | T4 |
| VP-10 | 0370 · 0371 · 0378의 SD · AR ↔ ST · IT | REGRESSION | 0370 §9 · 0371 §9 · 0378 §9의 경로 | 0371의 보호 IT 셋 · 0378의 계약 시험 넷 · 0370의 보호 ST · IT 넷 | — | T5 |

# Part II — Technical Design

> `v2/`와 공통 코드의 좌표는 0370 · 0371을 구현한 트리에 0378과 이 handoff의 참조 구현([`prototype.patch`](prototype.patch))을 차례로 붙인 트리의 줄이다. `v1/`의 좌표는 `26bacca0`의 것이다. `v1/` · `v2/`는 `app/src/agent/adapters/opencode/` 아래다.

## 8. Research — 현재 코드와 계약

### 표 A — 1.x 코드와 2.x 서버

| 주제 | 1.x 코드 | 2.x 서버 | 할 일 |
|---|---|---|---|
| 설정의 MCP | 주입 설정에 `enabled: false`를 덧붙여 꺼진 채로 띄운다(`v1/adapter.ts:146`) | 끄는 값만 적은 항목은 버린다. 폴더를 열면 켠 것이 모두 뜬다 | 등록 플러그인을 끄고 앱이 등록한다(D-301) |
| 연결을 시작하는 때 | 입력하려 할 때와 보낼 때(`v1/mcp-control.ts:100 · 205`) | 앱이 부를 때 | 같게 둔다(D-302) |
| 질문 앞의 기다림 | 앱이 2초를 센다(`v1/mcp-control.ts:267-273`) | 서버가 연결을 시작한 때부터 2초까지 질문을 잡아 둔다 | 세지 않고 보낸다(D-303) |
| 실패한 연결 | 질문마다 다시 연결한다(`v1/mcp-control.ts:209 · 408`) | 앱이 부를 때만 다시 연결한다 | 늦게 실패한 것은 다시 연결하지 않는다(D-304) |
| 설정 파일을 고침 | 새 대화부터(0282 D-016) | `config.updated`를 알리고 `config.get`이 새 정의를 돌려준다. 등록한 것은 그대로다 | 앱이 다시 등록한다(D-305) |
| 앱이 관리하는 MCP | 값을 환경 변수로 넘기고 `{env:…}`로 적는다(`v1/managed-mcp.ts:48-59`) | `mcp.add`는 `{env:…}`를 풀지 않는다 | 값을 그대로 넘긴다. 서버의 메모리에만 있다 |
| 모델 · 에이전트 목록 | `provider.list` · `app.agents`(`v1/composer-catalog.ts:14 · 34`) | `model.list` · `agent.list` | 이름을 바꿔 읽는다. 1.x의 에이전트 `name`은 2.x의 `id`다 |
| 호스트 연결의 모델 | `opencode models <제공자> --verbose --pure`의 글을 해석한다(`v1/server.ts:403-417` · `v1/model-listing.ts`) | `model.list` | 서버에 묻는다. 글을 해석하는 코드는 만들지 않는다 |
| 제공자 제한 | 주입 설정이 가장 나중이라 이긴다(`customProvider.ts:103`이 `enabled_providers`를 넣는다) | 같은 값이 정책이 되고, 정책은 앞 문서가 이긴다 | 정책 파일로 옮긴다(D-306) |
| 적지 않은 모델 값 | 한도 0 · 글만 · 변형 없음 | 한도 200,000 · 이미지 받음 · 변형 셋 | 1.x의 값을 채운다(D-307) |
| 설정 파일을 읽는 규칙 | `node/adapters/opencode/v1/configured-resources.ts:33-43` | 차례 · 위 폴더의 끝 · 끄는 값이 다르다 | 서버의 규칙으로 새로 쓴다(D-310) |

### 표 B — 실측

2.4.6 · 2.6.7 · 2.7.0의 결과가 같으면 하나만 적었다. 모델과 MCP는 시험이 띄운 이 PC의 것이다.

| 재 본 것 | 결과 | 설계에 준 영향 |
|---|---|---|
| **등록** — 폴더를 열고 목록만 읽음 | 켠 MCP의 프로세스가 모두 뜬다 | D-301 |
| 주입 설정에 `{id: {enabled: false}}` · `{servers: {id: {disabled: true}}}` | 전역의 MCP가 꺼지지 않는다 | 〃 |
| `plugins`에 `-opencode.config.mcp`를 더함 | 폴더를 열어도 MCP 0개. `config.get`에는 정의가 그대로 보인다 | 〃 |
| 꺼진 채로 10개 등록 | 125~212 ms | 입력하려 할 때 함께 한다 |
| 같은 정의를 꺼진 채로 다시 등록함 | 아무 일도 없다. 연결된 것은 연결된 채다 | 해제는 `disconnect`로 한다 |
| 사용자의 `mcp.use` 금지 | 등록해도 오류 없이 목록에 없다 | 등록하지 못한 것으로 까닭을 보인다 |
| **연결** — 답하지 않는 7개 · 4초 · 1초 · 정상을 함께 연결하고 바로 질문 | 질문이 1.75~1.82초 뒤 모델에 닿는다. 다음 질문은 약 32 ms | D-303 |
| 연결을 부르고 기다리지 않은 채 보낸 질문 | 정상 MCP의 도구가 12번에 12번 있다 | 〃 |
| 시작 제한이 2.5초인 MCP가 5초에 실패한 뒤의 질문 | 다시 연결하지 않으면 29~36 ms, 다시 연결하면 질문마다 2,020 ms | D-304 |
| 연결 중인 MCP와 같은 이름의 다른 요청 | 그 시도가 끝날 때까지(약 31~35초) 막힌다. 다른 이름은 막히지 않는다(2~76 ms) | 이름마다 하나씩, 연결 중이면 끝난 뒤에 맞춘다 |
| 앱이 `connect` 요청을 취소함 | 서버의 시도는 계속된다 | 취소하지 않는다 |
| 폴더가 닫혔다 다시 열림 | API로 등록한 것이 없어진다 | 등록한 목록과 서버의 상태를 함께 본다 |
| 로그인이 필요한 원격 MCP | 설정으로 등록한 것과 앱이 등록한 것의 상태(`needs_auth`)와 연동 번호가 같다 | 그대로 보인다 |
| **설정 읽기** — 문서의 차례 | 전역 → `OPENCODE_CONFIG` → 위 폴더부터 작업 폴더까지의 `opencode.json(c)` → 같은 차례의 `.opencode/` → `OPENCODE_CONFIG_CONTENT` → 관리자 폴더 | D-310 |
| 위 폴더를 찾는 끝 | 파일 시스템의 루트. 1.x는 저장소의 루트였다 | 〃 |
| 끄는 값 | `mcp.<이름>`은 `enabled: false`만, `mcp.servers.<이름>`은 `disabled: true`만 본다 | 〃 |
| 잘못 적은 항목 · 망가진 파일 | 그 항목 · 그 문서만 조용히 없어진다 | 까닭을 앱이 보인다 |
| `config.json` · `OPENCODE_CONFIG_DIR` | 읽지 않는다 · 전역 폴더를 대신한다. 1.x는 읽고 더했다 | §5의 "달라짐" |
| 시간 제한 | 숫자 하나는 `startup` · `catalog` · `execution` 셋이 된다. 문서들의 기본값 위에 서버마다의 값을 얹는다 | `openCodeMcpDefinitions` |
| 플러그인 — 경로가 폴더가 아니라 파일 · 없는 패키지 · 1.x 형식 | 목록에 없음 · `failed` · `failed` | '화면'의 "이전 필요" |
| **엔진 설정** — 주입 설정의 `enabled_providers`, 프로젝트가 다른 제공자만 허용 | 질문이 `provider.no-route`로 실패한다. 정책 파일로 옮기면 답한다 | D-306 |
| 전역 설정이 막음 | 정책 파일로도 이기지 못한다. 모델이 목록에 없을 뿐 까닭을 알리지 않는다 | 앱이 문서를 차례로 보고 까닭을 만든다 |
| 이름만 적은 모델 | 한도 200,000 · 출력 32,000, 글과 이미지, 변형 `low` · `medium` · `high` | D-307 |
| 한도 0을 적음 | 185,000 토큰 뒤에도 요약 0회 | 〃 |
| `modalities.input: ['text']`를 적음 | 이미지가 "읽을 수 없다"는 글로 바뀌고 다음 질문도 답한다 | 〃 |
| 카탈로그의 모델에 같은 값을 채움 | 한도와 이미지 입력을 잃는다. 카탈로그의 모델에만 `time.released`가 있다 | 채우기 전에 확인한다 |
| 끈 변형(`disabled: true`) | 목록에서 빠지지 않는다 | 앱이 뺀다 |
| **서버** — DB가 없을 때 둘을 함께 띄움 | 하나가 종료 코드 1로 끝난다(`table account_state already exists`). DB가 있으면 함께 떠도 된다 | D-309 |
| `config.get`의 값 | `{env:…}` · `{file:…}`가 풀린 비밀값이 들어 있다 | 로그와 화면에 정의를 싣지 않는다 |

### 표 C — 첨부 설계와 다른 점

번호는 0371 §8 표 C에 이어진다.

| # | 첨부 설계 · 0369 | 실제 | 이 handoff가 한 일 |
|---|---|---|---|
| C-30 | 끈 MCP를 주입 설정에 적으면 꺼진 채로 뜬다 | 끄는 값만 적은 항목은 버린다. 폴더를 열면 모두 뜬다 | 등록 플러그인을 끄고 앱이 등록한다(D-301) |
| C-31 | 설정 파일을 고친 것은 서버가 바로 적용한다(0369 §16 D28 행) | 등록 플러그인을 껐으므로 앱이 해야 한다. 서버는 바뀌었다고 알리기만 한다 | `config.updated`를 듣고 다시 등록한다(D-305) |
| C-32 | 모델에 `limit`과 `modalities`를 넣는다(C-04 · C-28) | 카탈로그의 모델에 넣으면 한도와 이미지 입력을 잃는다. 변형도 셋이 붙는다 | 카탈로그의 모델인지 확인하고, 변형도 함께 채운다(D-307) |
| C-33 | 실패한 MCP를 질문마다 다시 연결한다(지금의 동작) | 서버가 새 시도를 다시 2초 기다린다. 늘 실패하는 MCP 하나로 질문마다 2초가 는다 | 늦게 실패한 것은 다시 연결하지 않는다(D-304) |
| C-34 | 제목 만들기와 목록 읽기를 따로 다루지 않는다 | 공통 지시문이 다르면 서버가 하나 더 뜬다 | 같은 지시문을 넘긴다(D-308) |
| C-35 | 서버를 엔진마다 하나씩 띄운다 | OpenCode를 처음 쓰는 PC에서 둘이 함께 뜨면 하나가 죽는다 | 첫 서버까지는 차례로 띄운다(D-309) |
| C-36 | 설정 파일을 읽는 코드는 1.x의 것을 옮긴다 | 파일의 차례 · 위 폴더의 끝 · 끄는 값 · 버리는 항목이 다르다 | 새로 쓰고 서버와 대조한다(D-310) |

### 전수 조사

| 대상 | 검색 / 방법 | N | 의미 |
|---|---|---:|---|
| 새 코드가 부르는 서버 API | `rg -o "client\.…"`(`catalog` · `choice` · `folders` · `mcp` · `server`) — 목록 5 · MCP 5 · 설정 1 · 기본 모델 1 · 서버 2. 0370의 폴더 닫기 둘은 뺐다 | 14 | `experimental`은 MCP의 등록 · 연결 · 해제 · 제거 넷이다 |
| `OpenCodeImplementation`의 항목 | `implementation.ts:57-68` | 10 | `v2/index.ts`가 모두 채운다. 형 검사가 빠진 것을 잡는다 |
| 하네스에 지시문을 넘기는 곳 | `rg "instructions: "`(`v2/adapter.ts`) — 입력란 · 호스트 모델 · 대화 · 제목 | 4 | 대화만 `shared`이고 나머지는 같은 함수다. IT-01이 넷을 견준다 |
| 화면의 목록을 바꾸는 서버 이벤트 | `CHANGES`(`server.ts:33`) | 3 | 나머지는 목록에 보이지 않는다 |
| 설정 파일의 자리 | `configuredOpenCodeResources`(`:130-137`) — 전역 · `OPENCODE_CONFIG` · 위 폴더와 그 `.opencode` · 관리자 | 4종 | IT-02가 시드 네 벌로 서버와 대조한다(폴더 20개 × 두 버전) |
| 1.x에만 있는 것 | `skills.paths` · `config.json` · 설치된 플러그인의 스킬 폴더 | 3 | 데이터 호스트의 스킬 목록만 쓴다. '전환'이 2.x에 맞춘다(§6) |

### 수치 / 전칭 표현 검산

- "첫 질문은 2초만": `HELD_MS` 2,000은 서버의 값이다. 앱은 그 값으로 시도가 늦었는지만 가른다. 실제로 기다리는 쪽은 서버이고 1.75~1.82초로 쟀다.
- "비밀값은 앱의 파일에 남지 않는다": 앱이 쓰는 파일은 정책 파일과 지시문 파일 둘이다(`server.ts:276-277`). 엔진 설정과 MCP의 정의는 환경 변수와 요청으로만 간다. AT-02가 앱의 데이터 폴더 전부를 뒤진다.

## 9. Architecture / Data & Control Flow — AS-IS → TO-BE

### AS-IS — 현재 구조와 문제 발생 경로

```text
입력란 → v1/adapter.ts prepareComposer → v1/session-context.ts(폴더마다 하나) → provider.list · app.agents
                                                   └ v1/mcp-control.ts   상태를 읽고, 2초를 세고, 실패한 것을 다시 연결
설정 파일 → node/…/v1/configured-resources.ts → 주입 설정에 enabled:false   ← 2.x는 버린다
엔진 설정 → OPENCODE_CONFIG_CONTENT 그대로                               ← 2.x는 제공자 제한과 빈 값을 다르게 읽는다
```

- 현재 책임 소유자: MCP의 상태는 `v1/mcp-control.ts`, 앱이 관리하는 MCP의 등록은 `v1/managed-connections.ts`, 폴더와 설정 읽기는 `v1/session-context.ts`.
- 현재 오류/정리 경로: 해제를 확인하지 못하면 그 MCP를 이번 질문에서 뺀다(0337 D-001). 상태를 읽지 못하면 켠 것을 모두 뺀다.
- 문제의 직접 원인: 2.x 서버의 설정 읽기 규칙이 다르다. 같은 값을 넘겨도 켜고 끄기 · 제공자 · 한도의 뜻이 달라진다.

### TO-BE — 변경 후 목표 구조와 동작 경로

```text
adapters/opencode/index.ts → v1/                              ← 그대로(전환 전)
(전환이 잇는다)
v2/index.ts  OpenCodeImplementation 10개 항목
  ├─ v2/adapter.ts    입력란 · 호스트 모델 · 대화 · 제목 → 같은 공통 지시문으로 서버를 빌린다
  │   ├─ v2/server.ts     엔진 설정 → v2/engine.ts(빈 값) → v2/server-profile.ts(정책 파일) → 서버
  │   │    └ 채운 모델이 카탈로그에 있으면 채우지 않은 서버로 한 번 바꾼다
  │   │    └ v2/folders.ts   폴더마다 하나
  │   │         └ v2/mcp.ts      등록 · 연결 · 해제 · 질문 앞의 기다림
  │   │              └ v2/managed-mcp.ts   앱이 관리하는 MCP의 정의와 연결 통로
  │   ├─ v2/catalog.ts    에이전트 · 모델 · 플러그인 · 명령 · 스킬
  │   └─ v2/channel.ts    대화의 목록(위 둘을 읽는다) · 질문 앞에 submit
  └─ v2/configured-resources.ts   대화가 없는 폴더 · 설정 화면의 목록
서버의 이벤트(MCP 상태 · 설정 · 플러그인) → server.ts announce → OpenCodeMcpReconcile → 화면에 다시 보냄
```

- 변경 후 책임 소유자: 폴더 하나의 MCP는 `OpenCodeFolderMcp` 하나가 갖는다. 대화와 입력란은 같은 것을 읽는다. 등록 · 해제는 폴더마다 한 줄로 하고, 연결은 기다리지 않는다.
- 변경 후 오류/정리 경로: MCP 하나의 요청이 실패해도 다른 것은 계속한다. 실패한 것은 상태 목록에 보이고, 끄지 못한 것은 이번 질문에서 막는다. 상태를 모르면 모두 막고 보낸다.
- 유지되는 불변식 / 의도적으로 바뀌는 불변식: 앱의 켬/끔은 전역과 정의가 같은 것에만 쓰고, 앱의 MCP 이름(별칭)도 그대로다. 바뀌는 것은 §5의 "달라짐" 넷이다.

### AS-IS → TO-BE Delta

| 비교 축 | AS-IS | TO-BE | 변경 이유 / 요구 연결 |
|---|---|---|---|
| 책임/소유권 | 서버가 등록하고 앱이 끈다 | 앱이 등록하고 켠 것만 연결한다 | D-301 · AC1 · AC4 |
| data/control flow | 앱이 2초를 세고 보낸다 | 바로 보내고 서버가 잡아 둔다 | D-303 · AC2 · AC3 |
| state/contract | 엔진 설정을 그대로 넘긴다 | 제공자 제한은 정책 파일로, 빈 값은 채워서 넘긴다 | D-306 · D-307 · AC15 ~ AC18 |
| error/lifecycle | 설정 파일은 새 대화부터 · 실패하면 질문마다 다시 연결 | 답변 중에도 바로 · 늦게 실패한 것은 다시 연결하지 않음 | D-304 · D-305 · AC2 · AC6 |
| test seam/관측점 | SDK의 HTTP를 바꿔 끼움 | 가짜 MCP 서버(`FakeMcpServer`)와 실제 CLI + 시험이 만든 MCP | ST · AT |

### 핵심 책임 분리

| 책임 | 지금 | 이후 | 근거 |
|---|---|---|---|
| 어떤 MCP가 있는가 | 앱이 설정 파일을 읽는다 | 대화가 있으면 서버가 읽은 것(`config.get`), 없으면 앱이 읽은 것. 둘이 같은지 IT-02가 본다 | D-310 |
| 켤지 말지 | 앱의 값 → 전역 정의가 같을 때만 | 같다 | 0282 |
| 질문 앞에서 얼마나 기다리는가 | 앱 | 서버. 지정한 것만 앱이 기다린다 | D-303 |
| 어느 제공자를 쓰는가 | 주입 설정 | 정책 파일. 막혔을 때의 까닭은 앱이 찾는다 | D-306 |
| 모델의 한도 | 1.x의 기본값 0 | 앱이 0을 적는다. 카탈로그의 모델은 서버의 값 | D-307 |

**다음 handoff와의 계약**

- '코드 실행'은 `mcp.add`에 `codemode`를 적지 않은 것에서 시작한다. 적으면 도구가 모델에 바로 보인다.
- '화면'은 플러그인의 행(`id`는 `plugin:<해시>`, 상태는 `enabled` · `failed`)과 설정 파일에서 읽은 행(`configured`)을 견줘 "이전 필요"를 보인다. 설정에 적혔는데 서버의 목록에 없는 것도 있다(표 B).
- '전환'은 `adapters/opencode/index.ts:1`의 `./v1`을 `./v2`로 바꾸고, `node/adapters/opencode/v1/`의 파서와 스킬 폴더를 옮긴 뒤 `node/adapters/opencode/config.ts`의 경로만 고친다. `mcp-reconcile.test.ts`는 1.x의 모듈을 가져다 쓰므로 그때 다시 쓴다.

## 10. 계약 / 타입 / 강제 지점

자리는 `v2/` 아래의 파일이고, 앞이 비면 바로 앞의 파일과 같다.

| V node / pair | 계약/필드 | SSOT | 누가 | 언제 강제 — 자리 목록 | 자리 검색 · 제외 | 핵심 | 규칙 칸 → UT 입력 칸 | 실패 의미 |
|---|---|---|---|---|---|---|---|---|
| MD-01 / VP-06 | 모델의 빈 값 | `openCodeEngine` | 서버 관리자 | `engine.ts:24-53` · `server.ts:165-176` | census C | `C1` · M2 — AC16 · AC17 | 모두 비움 · 일부만 적음 · 모두 적음 · `reasoning: true` · 카탈로그의 모델<br>모델이 객체가 아님 · 제공자에 모델이 없음 | 긴 대화가 요약되거나, 이미지 하나로 대화가 망가진다 |
| 〃 | 채우면 안 되는 모델 | `recognize` · `known` | 〃 | `server.ts:147-149 · 194-196 · 360-367` | 〃 | `C3` · `C4` · M4 — AC18 | 모르는 모델 · 카탈로그의 모델(한 번 바꿈 → 그 뒤로는 처음부터) · 채운 것 없음 · 폴더 없이 빌림 · 확인하지 못함 | 카탈로그의 한도와 이미지 입력을 잃는다 |
| 〃 | 제공자 제한의 자리 | `openCodeServerProfile` | 〃 | `server-profile.ts:136-147` | 〃 | `C5` · `C6` — AC15 | `OPENCODE_CONFIG`를 사용자가 씀 / 쓰지 않음 / 빔 × 제한 있음 / 없음 | 프로젝트 설정이 고른 엔진을 막는다 |
| 〃 | 서버의 MCP 등록을 끔 | `OWN_MCP` | 〃 | `server-profile.ts:96 · 147` | 〃 | `C6` · M1 — AC1 | 앱이 등록함 / 하지 않음 | 열어 보기만 해도 모두 뜬다 |
| 〃 | 처음 뜨는 서버 | `stored` | 〃 | `server.ts:242-256` | 〃 | M3 — AC19 | 첫 서버가 뜸 · 뜨지 못함 · 그 뒤의 둘 | 처음 쓰는 PC에서 하나가 죽는다 |
| 〃 | 끈 변형 | `isOpenCodeVariantOff` | 목록 | `engine.ts:62-64` · `catalog.ts:54` | 〃 | `C2` — AC10 | 끔 · 적지 않음 · 다른 모델의 것 | 고를 수 없는 변형이 보인다 |
| MD-02 / VP-07 | 설정의 MCP 모으기 | `openCodeMcpDefinitions` | 폴더의 MCP | `mcp.ts:55-79 · 264-266` | census A | `C7` · `C8` · M5 — AC4 · AC14 | 같은 이름을 여러 문서가 적음 · 시간 제한의 기본값 / 서버의 값<br>앱의 파일 있음 / 없음 × 경로 없는 문서가 앞 / 뒤 / 없음 | 프로젝트의 MCP를 전역의 것으로 본다 |
| 〃 | 켤지 말지 | `desired` | 〃 | `mcp.ts:264-278` | 〃 | `C12` · M9 — AC4 | 전역에만 · 프로젝트가 같게 / 다르게 적음 · 프로젝트에만 × 앱의 값 켬 / 끔 / 없음 | 앱에서 끈 MCP가 켜진다 |
| 〃 | 등록 · 해제 · 연결 | `fit` | 〃 | `mcp.ts:238-254 · 290-311 · 320-333` | 〃 | `C10` · `C11` · `C13` · `C14` · M6 · M9 — AC1 · AC2 · AC5 · AC6 | 서버에 없음 · 정의가 같음 / 다름 · 지워짐<br>켬: 연결됨 · 바로 실패 · 늦게 실패 · 연결 중. 끔: 쉬는 중 · 답변 중 | 고친 정의가 듣지 않거나, 답변 중인 도구가 끊긴다 |
| 〃 | 질문 앞 | `submit` | 〃 | `mcp.ts:153-179 · 184-191` | 〃 | `C9` · M7 — AC2 · AC3 · AC8 | 지정함 · 앱에서 켬 · 둘 다 아님 × 연결됨 · 실패 · 연결 중<br>끄지 못함 · 상태를 모름 · 기다리다 취소함 · 서버가 끝남 | 오래 멈추거나, 지정한 MCP 없이 말없이 답한다 |
| 〃 | 시작하는 때 | `activate` · `reconcile` | 〃 | `mcp.ts:131-145 · 195-202` · `folders.ts:110 · 139 · 179` | 〃 | M8 · M10 — AC1 | 열어 보기만 함 · 입력하려 함 · 설정이 바뀜 · 폴더를 닫음 | 보기만 한 폴더에서 연결하거나, 닫은 폴더가 다시 열린다 |
| 〃 | 앱이 관리하는 MCP | `OpenCodeManagedMcp` | 〃 | `managed-mcp.ts:46-91 · 97-116 · 123-130` | census B | `C15` · `C16` — AC9 | 판이 같음 / 다름 · 바뀐 것 / 그대로인 것 · 통로가 없음<br>사용자 / 내장 × 켬 · 끔 · 없음 · 지움 · 로그아웃. 이름이 겹침 | 로그아웃한 뒤에도 도구가 남거나, 매번 다시 연결한다 |
| MD-03 / VP-08 | 설정 파일로 만든 목록 | `declared` | 목록 | `configured-resources.ts:30 · 71-77 · 121-139 · 149-154` | census D | `C17` · `C18` · M11 · M12 — AC14 | 파일의 차례 · 같은 파일 두 번 · 프로젝트 설정을 끔<br>두 형식 × `enabled` / `disabled` · 잘못 적은 항목(앞 파일의 것 있음 / 없음) · 없는 파일 · 망가진 파일 | 대화를 열 때 목록이 바뀐다 |
| 〃 | 막힌 제공자 | `blockedProvider` | 채널 | `choice.ts:57-60 · 80-101` | 〃 | `C19` · `C20` · M13 — AC15 | 허용 · 금지 · 말하지 않음 · 한 문서에 여러 문장 · `*`<br>앱이 넘긴 문서 · 사용자의 문서(목록 둘 / `policies` / 읽지 못함) | "모델이 없다"로만 보여 고칠 곳을 모른다 |
| 〃 | 보일 에이전트 | `OpenCodeLists.agents` · `openCodeCatalog` | 목록 | `catalog.ts:37-41 · 107-111` | 자리 하나 | `C21` — AC10 | 기본 · 하위 작업용 · 숨김 · 모델을 정한 것 | 고를 수 없는 에이전트가 보인다 |
| MD-04 / VP-09 | 대화의 목록 | `resources` | 채널 | `channel.ts:384-426` | 자리 하나 | `C22` — AC13 | 열기 전 · 닫힌 뒤 · 읽는 중에 닫힘 · 서버가 끝남 · 하나만 실패 | 닫은 폴더가 다시 열리거나, 목록이 빈다 |
| 〃 | 답변 중인지 | `observe` | 〃 | `channel.ts:200 · 376` · `mcp.ts:131-134 · 245` | census A | M16 — AC5 | 답변 중 · 쉬는 중 · 닫힘 | 답변 중인 MCP를 끊는다 |
| AR-01 / VP-03 · VP-09 | 공통 지시문 | `ExtensionBuilder.sharedInstructions` | 앱 · 어댑터 | `builder.ts:46-59` · `send.ts:224-231` · `bootstrap.ts:274` · `module.ts:28` · `adapter.ts:83 · 115 · 140 · 154` | census E | M14 · M15 · M18 · M19 — AC11 · D-308 | 입력란 · 호스트 모델 · 대화 · 제목 · 나누지 않은 지시문 | 엔진마다 서버가 둘 뜬다 |
| 〃 | 바뀐 것을 알리는 길 | `OpenCodeMcpReconcile` | 〃 | `mcp-reconcile.ts:34-61` · `server.ts:33 · 202 · 309 · 330` · `adapter.ts:71 · 75` · `mcp.ts:120` | 〃 | M17 · M20 — AC20 · D-311 | 앱이 바꿈 · 서버가 바꿈 · 앱을 끄는 중 | 켜고 끈 값이 서버에 가지 않거나, 화면이 옛 상태로 남는다 |

- 핵심 자리의 기준: **틀리면 열어 보기만 해도 MCP가 뜨거나, 켜고 끈 것과 다르게 동작하거나, 고른 엔진으로 답하지 못하는 자리**다. 원문 인용(`cite`)은 §7의 문장이고 전부 `gate.json`에 있다.
- 배선(M10 · M14 ~ M20)은 줄 하나가 계약이라 항 변이 대신 그 줄을 지우거나 바꾸는 변이를 등록했다.

**등록 변이가 찾는 글 — 구현자가 이 글자 그대로 적는다.** 다르면 게이트가 SKIP을 찾은 것으로 센다.

| 파일 | 글 |
|---|---|
| `v2/server-profile.ts` · `v2/engine.ts` | `...(ownMcp ? [OWN_MCP] : [])` · `...(model.reasoning === true ? {} : { variants: {} }),` 다음 줄에 `...model` |
| `v2/server.ts` | `.then((stored) => {` 다음 줄에 `if (stored) own.resolve(true)` · `if (!(await mistaken())) return lease` |
| `v2/mcp.ts` | `{ ...timeout, ...config.timeout }` · `HELD_MS = 2_000` · `if (this.active) await this.apply(() => false)`<br>`=> ({ ...config, disabled: true })` |
| `v2/folders.ts` · `v2/choice.ts` · `v2/channel.ts` | `folder.mcp?.close()` · `.findLast(` · `session?.quiet === false` |
| `v2/configured-resources.ts` | `add(legacy, ({ enabled }) => enabled === false)` 다음 줄에 `add(servers, ({ disabled }) => disabled === true)`<br>`...directories.flatMap(documents),` 다음 줄에 `...directories.flatMap((directory) => documents(join(directory, '.opencode')))` |
| `v2/adapter.ts` | `this.connect({ ...req, instructions: this.instructions() })`<br>`{ ...req, cwd: req.cwd ?? homedir(), instructions: this.instructions() }` |
| `v2/index.ts` · `harnesses/opencode/mcp-reconcile.ts` | `mcp: { control: extensionControl, managed: managedMcp }` · `if (!this.closed) void deps.changed()` |
| `agent-host/bootstrap.ts` · `harnesses/opencode/module.ts` | `sharedInstructions: (harnessId) => this.extensions?.sharedInstructions(harnessId)` · `instructions: () => options.sharedInstructions?.('opencode'),` |

**census 다섯 벌**(저장소 루트, 참조 구현을 붙인 트리 — 모두 종료 0 · 미분류 0 · 목록만 0). 검색 · 운반 후보 · 목록 · 제외는 A 72 · 66 · 59 · 7, B 32 · 30 · 28 · 3, C 50 · 37 · 29 · 8, D 33 · 25 · 24 · 1, E 46 · 34 · 30 · 6이다.

```bash
T=.agents/skills/handoff-verify/scripts/site_census.mjs
V=app/src/agent/adapters/opencode/v2; A=app/src/agent
# A — MCP의 등록 · 연결 · 해제
node $T --search "rg -nH '\bwanted\b|\bregistered\b|\battempts?\b|\bexcluded\b|\bslow\b|\bagain\b|\brequired\b|restricted|HELD_MS|\bactive\b|\banswering\b|\bidle\b|\bretry\b' $V/mcp.ts" \
  --sites $V/mcp.ts:131-141,$V/mcp.ts:145,$V/mcp.ts:153-179,$V/mcp.ts:184-191,$V/mcp.ts:195-202,$V/mcp.ts:226-232,$V/mcp.ts:238-254,$V/mcp.ts:264-278,$V/mcp.ts:290-311,$V/mcp.ts:320-333,$V/mcp.ts:340 \
  --excluded $V/mcp.ts:82,$V/mcp.ts:91-96,$V/mcp.ts:285
# B — 앱이 관리하는 MCP
node $T --search "rg -nH 'definitions|bridge|\bversion\b|stale|\bon\(|mentionId|released|\btaken\b|authorized' $V/managed-mcp.ts" \
  --sites $V/managed-mcp.ts:46-47,$V/managed-mcp.ts:51-91,$V/managed-mcp.ts:97-116,$V/managed-mcp.ts:123-130 \
  --excluded $V/managed-mcp.ts:36-38
# C — 엔진 설정 · 서버 얻기
node $T --search "rg -nH '\bfilled\b|\bknown\b|mistaken|recognize|PROVIDER_LISTS|\bproviders\b|ownMcp|OWN_MCP|openCodeEngine|\bstored\b|VariantOff' $V/engine.ts $V/server.ts $V/server-profile.ts $V/catalog.ts" \
  --sites $V/engine.ts:24-53,$V/catalog.ts:54,$V/server.ts:147-149,$V/server.ts:165-176,$V/server.ts:194-196,$V/server.ts:242-246,$V/server.ts:360-367,$V/server-profile.ts:96,$V/server-profile.ts:136-147 \
  --excluded $V/engine.ts:13,$V/engine.ts:21,$V/server.ts:103,$V/server.ts:112,$V/server.ts:356-358,$V/server-profile.ts:38,$V/server-profile.ts:78
# D — 설정 파일 · 막힌 제공자
node $T --search "rg -nH 'documents\(|ancestors|systemDirectory|isRunnable|isOff|broken|openCodeGlobalConfigFiles|declared\(|provider\.use|blockedProvider|listed\(' $V/configured-resources.ts $V/choice.ts $V/index.ts" \
  --sites $V/configured-resources.ts:30,$V/configured-resources.ts:71-77,$V/configured-resources.ts:121-139,$V/configured-resources.ts:149-154,$V/configured-resources.ts:166,$V/configured-resources.ts:174,$V/configured-resources.ts:179,$V/index.ts:18,$V/choice.ts:58,$V/choice.ts:82,$V/choice.ts:99-100 \
  --excluded $V/configured-resources.ts:56
# E — 서버 하나를 함께 쓰는 지시문 · 바뀐 것을 알리는 길
node $T --search "rg -nH '\b(sharedInstructions|withHarnessInstructions|onResourcesChanged|reconcileConnections|reconcile|changed|announce)\b|\binstructions: (\(|session|shared|this)|\binstructions\(\)' $V/adapter.ts $V/server.ts $V/folders.ts $V/mcp.ts $A/app/harnesses/opencode/mcp-reconcile.ts $A/app/harnesses/opencode/module.ts $A/app/agent-host/bootstrap.ts $A/app/chat-turn/send.ts $A/features/extensions/common/builder.ts $A/features/extensions/common/system-header.ts" \
  --sites $A/app/agent-host/bootstrap.ts:274,$A/app/agent-host/bootstrap.ts:623,$A/app/agent-host/bootstrap.ts:743,$A/app/agent-host/bootstrap.ts:780,$A/app/chat-turn/send.ts:224-231,$A/features/extensions/common/builder.ts:46-59,$A/app/harnesses/opencode/module.ts:28,$A/app/harnesses/opencode/mcp-reconcile.ts:34-61,$V/adapter.ts:71,$V/adapter.ts:75,$V/adapter.ts:83,$V/adapter.ts:115,$V/adapter.ts:140-141,$V/adapter.ts:154,$V/folders.ts:139,$V/mcp.ts:120,$V/mcp.ts:140,$V/mcp.ts:333,$V/server.ts:33,$V/server.ts:202,$V/server.ts:309,$V/server.ts:330 \
  --excluded $A/features/extensions/common/system-header.ts:102,$V/adapter.ts:39,$V/server.ts:106,$A/app/agent-host/bootstrap.ts:211,$A/app/agent-host/bootstrap.ts:768,$A/app/agent-host/bootstrap.ts:816
```

제외 사유: A · B · C · D — 상수 · 필드 · 인자의 선언이다. E — 함수 · 인자 · 필드의 선언(`system-header.ts:102` · `adapter.ts:39` · `server.ts:106`)과 이름만 같은 다른 `changed`(엔진 임대 `bootstrap.ts:211`, Claude의 플러그인 `:768`, 앱이 관리하는 MCP의 실행기 `:816`)다.

- **선언 경계**
  - 앱이 등록하지 않은 MCP(사용자의 OpenCode 플러그인이 서버에 직접 등록한 것)는 목록에 보이지 않고 막지도 않는다. 그런 플러그인이 실제로 등록할 수 있는지는 재지 않았다.
  - 엔진 설정을 2.x 형식(`providers` · `agents`)으로 적으면 빈 값을 채우지 않는다. 앱의 엔진 폼과 가져오기는 1.x 형식만 만든다.
  - 카탈로그에 없는 모델에 사용자가 `release_date`를 적으면 카탈로그의 모델로 본다. 그 모델에는 빈 값을 채우지 않는다.
  - 폴더 없이 서버만 빌리면 카탈로그의 모델인지 확인하지 않는다. 앱이 빌리는 곳 넷은 모두 폴더를 준다.
  - 서버를 바꾸는 사이에 카탈로그가 갱신되어 새 서버에도 채우면 안 되는 모델이 있으면, 다음에 빌릴 때 고친다.
  - 첫 서버를 터미널의 OpenCode와 동시에 띄우는 것은 막지 못한다. 실패하면 앱에 까닭이 보이고, 다시 보내면 된다.
  - 권한 설정의 `mcp.use`로 금지한 MCP는 서버의 목록에 나타나지 않아, 질문마다 등록을 다시 시도한다(짧은 요청 둘).
  - 플러그인이 준 스킬은 스킬 목록에 보이지 않고 `/이름`으로는 부를 수 있다. 플러그인의 설명(`package.json`)과 MCP가 준 명령의 출처도 표시하지 않는다.
  - 상대 경로로 적은 `OPENCODE_CONFIG_DIR`, `timeout` · `servers`라는 이름의 1.x MCP, 전역 설정 폴더 자체를 작업 폴더로 연 경우, 프로젝트마다 따로 두는 서버의 덮어쓰기 문서는 대화가 없는 폴더의 목록에서 서버와 다를 수 있다. 대화를 열면 서버의 것을 보인다.
  - Windows의 관리자 폴더(`ProgramData`)를 읽는 규칙은 서버의 코드에서 읽었고, 실제로 파일을 두고 재지는 않았다.
- 열린 입력 집합을 판정하는 산출물은 둘이다 — 설정 파일 읽기(`declared`)와 막힌 제공자(`blockedProvider`).
  - `declared`는 시드 네 벌로 만든 설정 폴더 20개를 두 버전의 서버와 대조한다(IT-02). 모르는 형태의 항목은 버린다 — 서버와 같다.
  - `blockedProvider`는 까닭을 만드는 데만 쓴다. 모델이 목록에 없다는 판정은 서버의 것이다.
- 같은 규칙이 여러 자리에 있는 것: "서버와 같은 순서로 설정을 읽는다"는 대화가 없을 때(`configured-resources.ts`)와 있을 때(`mcp.ts:55-79`) 두 곳이고, IT-02가 둘을 견준다. 별칭을 만드는 식은 `managed-mcp.ts:16-19` 하나다.
- 선택적 필드의 뜻
  - `OpenCodeServers`의 `mcp`가 없으면 앱이 MCP를 등록하지 않고 서버에 맡긴다(0370의 시험). `extensionControl`이 없으면 앱의 켬/끔을 쓰지 않는다.
  - `sharedInstructions`가 없으면 지시문 없이 서버를 빌린다. `configurationPending`은 채널이 늘 `true` · `false`로 준다.
- 시간·부하에 기대는 시험: 실제 CLI 시험 40건을 고치지 않고 다섯 번 돌려 모두 통과했다(51~58초). 무응답 MCP의 시험은 서버가 2초를 넘겨 잡지 않는 것만 보고, 앞 시험이 끝난 시각에 기대지 않는다.

## 11. 구현 설계

규범은 §3 · §5 · §7 · §10이다. [`prototype.patch`](prototype.patch)는 그것을 지키는 한 벌이다 — 생산 23 파일 · UT 13 · 배치와 예산 규칙 2. 보호 사본은 들어 있지 않다.

```bash
git apply docs/handoff/0372-opencode-v2-catalog/prototype.patch   # 0378의 참조 구현을 붙인 트리에 그대로 붙는다
```

0378의 구현이 참조 구현과 다르면 `v2/{channel,server,session}.ts` · `ui-thread-rules.mjs`의 부분이 어긋날 수 있다. 그 부분은 앞의 구현을 기준으로 손으로 맞추고 구현 보고에 적는다.

| 변경/신규 파일 | 책임 | 변경 내용 | 테스트 seam |
|---|---|---|---|
| `v2/index.ts` | 하네스의 입구 | 새 파일. 1.x의 `index.ts`와 같은 항목 10개 | 형 검사 · IT-01 |
| `v2/engine.ts` | 엔진 설정 | 새 파일. 제공자 제한을 떼어 내고 빈 값을 채운다. 끈 변형을 가린다 | 순수 |
| `v2/catalog.ts` | 서버에서 읽는 목록 | 새 파일. 에이전트 · 모델 · 플러그인 · 명령 · 스킬. 서버 없이 만드는 엔진의 목록 | 클라이언트를 인자로 받는다 |
| `v2/configured-resources.ts` | 설정 파일에서 읽는 목록 | 새 파일. 대화가 없는 폴더 · 설정 화면 · 플러그인과 확장이 바뀌었는지 | 환경 변수 · 홈 · 관리자 폴더를 인자로 받는다 |
| `v2/mcp.ts` | 폴더 하나의 MCP | 새 파일. 모으기 · 등록 · 연결 · 해제 · 질문 앞의 기다림 · 상태 | 클라이언트 · 이벤트를 인자로 받는다 |
| `v2/managed-mcp.ts` | 앱이 관리하는 MCP | 새 파일. 정의와 연결 통로의 수명 | 실행기를 인자로 받는다 |
| `v2/server.ts` | 서버 얻기 | 빈 값을 채운 설정으로 띄우고 확인한 뒤 바꾼다. 첫 서버까지 차례로 띄운다. 목록이 바뀌었다고 모아서 알린다 | 0370의 가짜 프로세스 |
| `v2/server-profile.ts` · `v2/folders.ts` | 서버에 넘길 것 · 폴더 | 정책 파일에 제공자 제한 · 등록 플러그인 끄기. 폴더마다 MCP 하나를 두고 닫을 때 놓는다 | 순수 · 0370의 가짜 서버 |
| `v2/adapter.ts` · `v2/channel.ts` · `v2/choice.ts` · `v2/session.ts` | 어댑터 · 대화 | 입력란의 목록 · 호스트 모델 · 켜고 끈 값 맞추기. 대화의 목록. 막힌 제공자의 까닭. 답변 중인지 밖에 알린다(`quiet`) | 가짜 서버 |
| `adapters/opencode/implementation.ts` · `node/adapters/common/types.ts` · `node/app/harnesses/common/contracts.ts` | 공통 계약 | 공통 지시문을 읽는 함수 · 목록이 바뀌었다는 알림. 둘 다 선택 항목이라 1.x와 Claude는 그대로다 | 형 검사 |
| `node/adapters/opencode/config.ts` | 버전 폴더로 가는 길 | 2.x가 쓰는 파서 · 스킬 폴더를 함께 내보낸다 | 배치 검사 |
| `features/extensions/common/{builder,system-header}.ts` · `app/chat-turn/send.ts` | 공통 지시문 | 대화와 같은 지시문을 한 함수로 만든다 | `builder.test.ts` · `send.agent-profile.test.ts` |
| `app/agent-host/bootstrap.ts` · `app/harnesses/opencode/{module,mcp-reconcile}.ts` | 앱 배선 | 지시문을 넘기고, 서버가 바꾼 것을 화면에 다시 보낸다 | IT-01 · `mcp-reconcile.test.ts` |
| `app/scripts/ui-thread-rules.mjs` · `check-test-budgets.mjs` | 배치 · 시험 예산 | 새 모듈 여섯을 `staged`로, 실제 CLI 시험 다섯을 허용 목록에. 시험의 2.5초(MCP의 시작 제한)를 뜻이 있는 값으로 등록 | IT-03 |

### 테스트 가능성

- 바꿔 끼우는 자리: 서버 클라이언트 · 이벤트 · 앱의 켬/끔 · 앱이 관리하는 MCP의 실행기 · 환경 변수와 홈. 모두 생성자나 함수의 인자다.
- 순서를 관측할 지점: 가짜 MCP 서버는 받은 요청을 차례로 적고(`calls`), 연결의 결과를 시험이 정한 때에 준다(`outcome`). "연결하는 중에 바뀜"과 "늦게 실패함"을 이것으로 만든다. 2초의 경계는 `performance.now`를 바꿔 넘긴다.
- 구현자 주의: UT는 참조 구현에 들어 있다. 핵심 자리의 oracle이 시험 이름으로 고르는 것이 있으므로 `channel.test.ts`의 묶음 이름 "화면의 목록"은 그대로 둔다. **끝나지 않는 반복을 만들지 않는다** — 변이가 조건을 뒤집으면 게이트가 300초를 기다린다.

## 12. End-to-end 영향

### producer → consumer

```text
앱의 켬/끔 · 앱이 관리하는 MCP → 데이터 호스트 → bootstrap → OpenCodeMcpReconcile.changed()
   → 어댑터 reconcileConnections → 서버마다 → 폴더마다 → 등록 · 해제 → 화면의 목록을 다시 보냄
서버의 이벤트 → 서버 관리자(0.1초 모음) → onResourcesChanged → 화면의 목록을 다시 보냄
화면 → oo:session:native-resources → 채널 nativeResources · 초안이면 PreparedMcpResources → 어댑터의 lease
```

- producer 기준: 켜짐(`enabled`)은 앱의 값과 설정 파일이 정하고, 상태(`status`)는 서버의 것이다. 연결을 부른 뒤 서버가 아직 답하지 않았으면 `pending`이다.
- consumer 파생 규칙: 화면은 `managedSource`가 있는 행을 앱의 것으로 묶고(`mentionId`로 지정한다), 없는 행은 OpenCode의 것으로 보인다. 지금과 같다.
- 파생 가능한 합성값이 정본을 우회하지 않는가: 이번 질문에서 막을 MCP는 상태를 다시 읽어 정한다. 화면에 보인 목록을 쓰지 않는다.

### 부팅/등록/초기화 변경 시 기존 소비처

| 기존 소비처 | 값 증가/변경 시 영향 | 회귀 AC |
|---|---|---|
| `SessionAdapter`를 구현하는 셋(Claude · 1.x · 모의 어댑터) | `onResourcesChanged`가 없으면 지금과 같다 | AC21 |
| `OpenCodeMcpReconcile`을 만드는 곳 하나(`bootstrap.ts:728`) | 1.x 어댑터에는 알림이 없어 지금과 같다 | AC20 · `mcp-reconcile.test.ts` |
| 대화의 지시문(`send.ts:224-231`) | 붙이는 글이 같다. 함수로 뺐을 뿐이다 | AC21 · `send.agent-profile.test.ts` |
| 하네스 모듈의 `sharedInstructions` | 선택 항목이다. OpenCode만 읽는다 | AC21 |
| 배치 검사의 `staged` | 6개가 는다. '전환'이 모두 지운다 | AC21 |

## 13. Lifecycle / 오류 / 정리

- 생성/시작: 폴더를 열 때 `OpenCodeFolderMcp`를 하나 만든다. 요청은 하지 않는다. `activate`나 첫 `submit`이 등록을 시작한다.
- 맞추기: 앱의 정의 읽기 → 설정 읽기 → 상태 읽기 → 이름마다 등록 · 해제 · 제거. 폴더마다 한 줄로 하고, 앞의 것이 실패해도 다음은 한다.
- 연결: 이름마다 하나씩, 끝나기를 기다리지 않는다. 연결 중에 바뀐 것은 표시만 하고, 그 시도가 끝나면 다시 맞춘다.
- 취소/중단: 질문을 취소하면 기다리기만 그만둔다. 등록과 연결은 끝까지 한다 — 서버의 시도는 멈추지 않고, 다음 질문이 쓴다.
- 종료/quit/crash: 폴더를 닫으면 이벤트를 그만 듣고 연결 통로를 놓는다. 서버가 끝나면 기다리던 질문이 그 까닭으로 돌아온다. MCP 프로세스는 서버가 끝낸다.
- retry/timeout/partial failure: 연결의 시작 제한은 설정의 값이고 서버가 센다. 앱은 2초를 넘겼는지만 기억한다. 설정이 고쳐지면 그 기억도 지운다.
- cleanup/rollback: 앱이 관리하는 MCP의 새 정의를 읽으면 쓰지 않게 된 통로를 바로 놓는다. 읽는 사이에 폴더가 닫혔으면 새 통로도 놓는다.
- **다중 저장소 쓰기**: 없다. 켬/끔은 지금처럼 데이터 호스트가 저장한다. 앱의 정책 파일은 0370의 규칙(내용이 이름)을 그대로 쓴다.

## 14. 성능 / 상한 / 최적화

| 대상 | 상한 |
|---|---|
| 목록을 처음 여는 데 드는 시간 | 서버 0.4초 + 폴더 1.0~1.2초. 카탈로그의 모델이면 처음 한 번만 서버를 하나 더 띄운다(약 1.5초) |
| 질문마다 더하는 요청 | 설정 읽기 1 · MCP 상태 읽기 2. 이 PC의 서버에 묻고 약 30 ms다 |
| 연결을 기다리는 시간 | 서버가 합쳐 2초. 지정한 MCP만 그 MCP의 시작 제한(기본 30초)까지 |
| 화면에 다시 알리는 횟수 | 0.1초 안의 이벤트를 하나로 모은다 |
| 위 폴더의 설정 파일 | 폴더마다 4개를 연다. 없는 파일은 넘어간다 |

- 호출 축소로 잃는 것: 없음. 1.x에 있던 조회 결과 보관(`discovery-cache`)은 만들지 않는다. 파일을 읽는 것뿐이라 필요하지 않다.

## 15. 외부 구현 포트 / 문서 계약 (해당 시)

해당 없음. 창과 주고받는 값(`NativeResource` · `configurationPending`)은 바뀌지 않는다.

## 16. 기존 결정·규칙과의 관계

| 기존 결정/규칙 | 출처 | 본문에서 건드리는 문장 | 결과 |
|---|---|---|---|
| 첫 질문은 연결 중인 MCP를 2초까지 기다리고, 지정한 것은 끝까지 기다린다 | 0289 D17 | D-303 | 유지 — 기다리는 쪽이 서버로 바뀐다 |
| 입력하려 할 때 연결을 시작한다 | 0289 D19 | D-302 | 유지 |
| 상태를 5초보다 오래되면 다시 읽는다(`mcpFreshMs`) | 0289 D21 | D-311 | 변경 — 이벤트로 안다(0369 §16) |
| MCP는 Orca가 연결한다 | 0289 D26 | D-303 · D-301 | 변경 — 앱이 등록하고 시작만 하며, 재고 기다리는 일은 서버가 한다(0369 D-005) |
| 해제와 정의 변경은 답변이 끝난 뒤 | 0289 D28 | D-305 | 일부 변경 — 설정 파일의 것만 바로 적용한다. 하는 쪽은 앱이다(0369 §16의 문구를 고친다) |
| 해제를 확인하지 못하면 질문을 막지 않고 그 도구를 뺀다 | 0337 D-001 · D-003 | AC8 | 유지 |
| 바뀐 설정은 새 대화부터 | 0282 D-016 · D-020 | D-305 | 변경 — 바로 적용(0369 D-007) |
| 앱의 켬/끔은 전역과 같은 정의에만 | 0282 | AC4 | 유지 |
| 호스트 모델 목록은 `models` 명령으로 읽는다 | 0291 D-007 | D-310 · AC12 | 변경 — 서버의 목록으로 읽는다(0369 §16) |
| 사용자의 OpenCode 설정 파일을 고치지 않는다 | 0282 D-030 | D-306 | 유지 — 읽기만 한다 |
| 미도달 파일의 종류 `staged` | 0370 D-101 | D-101 | 유지 |

바뀌는 네 줄은 '전환'이 ADR-032에 적는다.

## 17. 리스크 / 트레이드오프

| 리스크 | 완화/결정 |
|---|---|
| 서버의 등록 플러그인 이름(`opencode.config.mcp`)이 바뀌면 끄지 못한다 | 폴더를 열어 보기만 했을 때 MCP가 0개인지 AT-01이 두 버전에서 본다. 고정 버전을 올릴 때 먼저 드러난다 |
| MCP의 등록 · 연결이 `experimental` API다 | 〃 — 등록 · 연결 · 해제 · 제거를 실제 CLI 시험이 모두 쓴다 |
| 설정 읽기 규칙이 서버의 것과 갈라질 수 있다 | IT-02가 서버와 대조한다. 어긋나면 대화가 없는 폴더의 목록만 틀리고, 대화를 열면 서버의 것이 보인다 |
| 채우는 값이 새 버전의 기본값과 겹친다 | 채우는 것은 카탈로그에 없는 모델뿐이다. AT-02가 요약 0회와 이미지 없는 답을 본다 |
| 늦게 실패한 MCP가 뒤늦게 살아나도 다음 질문이 쓰지 못한다 | `@`로 지정하거나 목록을 새로 고치면 다시 연결한다. 릴리스 노트에 적는다(§6) |
| 전환까지 쓰이지 않는 코드가 늘어난다 | `staged` 등록이 남아 있으면 전환이 끝나지 않는다(0369 §7) |

- 되돌리기 어려운 결정: 없음 — 앱에 연결하지 않고 저장 형식도 바꾸지 않는다.
- 신규 의존성: 없음.

## 18. 영향 받는 파일 / 문서

- 생산 23 — 새 파일 6(`v2/{catalog,configured-resources,engine,index,managed-mcp,mcp}.ts` · 921줄) · 앞 handoff의 `v2/` 파일 일곱(`adapter` · `channel` · `choice` · `folders` · `server` · `server-profile` · `session`) · 공통 코드 열(§11).
- UT 13 — 새 파일 6(`v2/{catalog,configured-resources,engine,managed-mcp,mcp,server.engine}.test.ts`), 고친 파일 7(`v2/{adapter,channel,choice,folders,server-profile}` · `builder` · `mcp-reconcile`). 구현자가 다시 쓸 수 있다.
- 보호 사본 8(새) — 구현 턴이 원본에서 복사한다.
- 0371의 보호 시험 하나를 이 설계 턴이 원본과 사본 모두 고쳤다 — `opencode-v2-channel.testfixture.ts`의 모델 `m1`에 `modalities`를 적었다. 적지 않으면 D-307 때문에 이미지가 가지 않아 0371 AC2의 시험이 실패한다. 그 밖의 기대값은 그대로다.
- 배치와 예산 규칙 2 — `app/scripts/ui-thread-rules.mjs` · `check-test-budgets.mjs`.
- 문서는 '전환'이 고친다. 지금 앱의 동작이 바뀌지 않아 `docs/arch/`에 적을 것이 없다.

## 19. 게이트와 시간 분배

### 시간 분배 (이 PC에서 측정)

| 작업 | pair 시험(실행 시간) | 핵심 자리 × 항 변이 수 × oracle 시간 · 등록 변이 | 합 | 예산 |
|---|---|---|---|---|
| T1 — 엔진 설정 · 서버 얻기 | VP-06 1.9 s | C1: 9 = 5.7 s · C2: 2 = 1.3 s · C3: 2 = 1.7 s · C4: 1 = 0.8 s · C5: 5 = 3.5 s · C6: 4 = 2.8 s<br>M1 ~ M4 3.2 s | 24 s | 65 s |
| T2 — MCP — 모으기 · 등록 · 연결 · 해제 | VP-07 0.9 s · VP-02 1.2 s | C7: 8 = 6.0 s · C8: 4 = 3.0 s · C9: 11 = 10.4 s · C10: 2 = 1.7 s · C11: 2 = 2.7 s · C12: 6 = 4.4 s<br>C13: 17 = 14.6 s · C14: 1 = 1.9 s · C15: 6 = 4.1 s · C16: 12 = 8.2 s<br>M5 ~ M10 6.2 s | 72 s | 165 s |
| T3 — 목록 — 설정 파일 · 에이전트 · 막힌 제공자 | VP-08 1.0 s | C17: 4 = 2.9 s · C18: 10 = 7.6 s · C19: 12 = 9.7 s · C20: 3 = 2.3 s · C21: 4 = 3.1 s<br>M11 ~ M13 2.2 s | 32 s | 75 s |
| T4 — 채널 · 어댑터 · 앱 배선 | VP-09 5.0 s · VP-03 3.1 s | C22: 5 = 6.2 s<br>M14 ~ M20 15.6 s | 39 s | 95 s |
| T5 — 실제 CLI 시험 · 배치 등록 · 0370과 0371 회귀 | VP-05 7.2 s · VP-04 19.4 s · VP-10 5.7 s · VP-01 37.8 s | — | 70 s | 200 s |
| 전체 | 〃 | 변이 없는 oracle 21개 = 21.6 s 포함 | **241 s** | **600 s** |

- 측정 방법: 참조 구현을 붙인 트리에서 전체 게이트를 돌렸다 — PASS, 보호 19/19 · pair 10/10 · red 150 · green 0 · SKIP 0.
- GitHub의 Windows 러너에서도 같은 게이트를 돌렸다 — PASS, 425초. 보호 19/19 · pair 10/10 · red 150 · green 0 · SKIP 0([실행 52716092192](https://github.com/muzaby/orca-skin/actions/runs/52716092192)). 같은 실행에서 0370 · 0371의 것까지 실제 CLI 시험 124건과 단위 시험 3,109건도 통과했다.
- 0378의 참조 구현 위로 옮긴 뒤 다시 돌렸다(2026-12-31) — PASS, 230초. 보호 21/21 · pair 10/10 · red 149 · green 0 · SKIP 0. GitHub Windows 러너도 PASS, 409초([실행 52993601805](https://github.com/muzaby/orca-skin/actions/runs/52993601805)).
- 0378의 정정(ΔV2) 위로 옮긴 뒤 다시 돌렸다(2027-01-01) — PASS, 199초. 보호 24/24 · pair 10/10 · red 149 · green 0 · SKIP 0. GitHub Windows 러너도 PASS, 426초([실행 53123043586](https://github.com/muzaby/orca-skin/actions/runs/53123043586)).
- 0378의 정정(ΔV3) 위로 옮긴 뒤 다시 돌렸다(2027-01-01, Linux) — PASS, 339초. 보호 24/24 · pair 10/10 · red 149 · green 0 · SKIP 0. 다른 게이트와 함께 돌린 시간이라 혼자 돌릴 때보다 길고, 이 PC는 앞줄의 값을 잰 PC보다 느리다(0378 plan §19). GitHub Windows 러너에서는 돌리지 않았다.
- 사용자 PC: 앞 handoff들의 게이트는 이 PC의 1.04~2.1배였다(0371 §19). 2.1배면 약 506초다.
- 작업별 예산: 그 작업만 돌린 시간(변이 없는 oracle 포함)이 2.1배가 돼도 넘지 않게 나눴다.
- 예산 밖의 준비: 첫 실행은 CLI 두 버전을 받는다. 게이트 전에 `node scripts/opencode-cli.mjs`로 받아 둔다.
- 줄인 방법: 가장 긴 실제 CLI 시험을 둘로 나눠 함께 돌린다(파일 셋이면 72초, 넷이면 58초). 배선은 핵심 자리로 두지 않고 줄 하나를 바꾸는 변이로 대신했다. 0370 · 0371의 실제 CLI 시험은 게이트에서 빼고 라운드마다 한 번 돌린다(아래).
- 넘치면: 실제 CLI 시험의 2.4.6을 CI의 Windows workflow로 옮긴다(약 25초). 시험이나 핵심 자리를 없애지 않는다.
- 결과 파일은 설계 커밋에 넣지 않는다 — 구현 게이트가 정본이다.

### gate.json

[`gate.json`](gate.json)이 정본이다 — `base` `26bacca0` · 보호 24(새 8 + 0378 5 + 0371 5 + 0370 5 + 0340 1) · pair 10 · 핵심 자리 22 · 등록 변이 20 · 동치 0 · 작업 5.

- 현재 코드에는 `mcp.ts`처럼 이번에 만드는 파일이 없어 `--dry-run`이 핵심 자리를 다 찾지 못한다. 참조 구현을 붙인 트리에서 읽었다 — pair 10 · 핵심 자리 22 · 변이 149.
- 항 변이는 `base` 뒤에 바뀐 줄에만 생긴다. 0370 · 0371이 만든 파일에서는 그 뒤에 바뀐 줄만 본다.
- 작업마다 `--task T1`처럼 따로 돌릴 수 있다. T1 → T5의 순서면 앞의 작업이 뒤의 작업을 기다리지 않는다.

### 그 밖의 gate

- 적용할 하위 가이드: `app/AGENTS.md §better-sqlite3 ABI · 제약 환경 게이트 가이드`. 게이트는 `node node_modules/vitest/vitest.mjs run`과 `node scripts/opencode-cli.mjs`만 쓴다.
- 구현 마지막에 한 번: `node scripts/opencode-cli.mjs`에 0370 · 0371 · 0378의 실제 CLI 시험 일곱(`server` · `port` · `permission` · `lifecycle` · `subtask` · `instructions` · `waiting`)을 넘긴다. 서버 프로필 · 서버 얻기 · 채널을 바꾸므로 함께 본다. CI의 Windows workflow도 돌린다.
- 전체 게이트 PASS + `npm run lint && npm run typecheck` + `node scripts/check-ui-thread.mjs` · `node scripts/check-test-budgets.mjs` · `node scripts/check-doc-inventory.mjs --check`.
- 사람 실기: 없음. 사용자의 실제 MCP와 게이트웨이로 보는 것은 '전환'의 Windows 실기에 넣는다(0369 §7).

## READY self-review

- [x] Decision Ledger가 0369 ~ 0371의 결정(번호 그대로)과 이번 결정 D-301 ~ D-311을 담았고, 조건절을 다르게 풀지 않았다.
- [x] Part I만 읽어도 완료 상태가 이해되고, 각 핵심 동작이 AC와 Technical Design에 연결된다.
- [x] AS-IS와 TO-BE가 같은 축으로 있고, Delta의 각 변경이 파일과 V에 추적된다.
- [x] 수치 · 전칭 표현 · 외부 규약 · 문서 앵커 · 기존 시험 인용을 실측했다. 재지 않은 것은 §10 선언 경계에 적었다.
- [x] AC 21건이 실행 가능한 동작 기준 · 시험 · 도달 경로를 가진다.
- [x] Baseline V의 노드 10개에 같은 레벨 `REQUIRED` pair가 있고, 앞 handoff의 노드는 `REGRESSION` pair 하나가 맡는다. INHERITED 노드는 없다.
- [x] **보호 시험 원본 8개가 `tests/`에 있고 현재 코드에서 실패한다**(설계 커밋에 사본 없음). 0370 · 0371을 구현한 `26bacca0`에서도 시험 파일 6개가 모두 실패한다.
- [x] §10 census 다섯이 미분류 0이고, 핵심 자리 22곳에 원문 인용과 좁은 oracle이 있고, 규칙 칸의 분기마다 UT 입력이 있다.
- [x] **시간 분배 합 241초 ≤ 600초**이고 `gate.mjs 0372 --dry-run`이 참조 구현을 붙인 트리에서 형식 오류 없이 읽는다.
- [x] 선언 경계는 잰 것과 재지 않은 것을 갈라 적었다. 열린 입력을 판정하는 것은 둘이고, 하나는 서버와 시드로 대조한다.
- [x] 공통 계약에 더한 둘(`sharedInstructions` · `onResourcesChanged`)은 선택 항목이고 기존 소비처를 확인했다. 되돌리기 어려운 결정은 없다.
- [x] INDEX `## 새 handoff 후보`에서 겹치는 행을 봤다 — N-0262-3(엔진 폼의 문맥 한도)은 비범위로 두고 후보에 남긴다. 사람 실기로 미룬 순수 로직이 없다.
- [x] 게이트 명령이 `app/AGENTS.md`의 제약 환경 가이드와 충돌하지 않는다.
- [x] `ACTIVE 결정 ↔ AC` 대조 결과를 §3 갱신 메모에 적었고, 산출물 문장 규칙을 지켰다.

---

> **[구현자 기입]** 이하는 구현 턴에서 채운다. 절차 정본은 [`handoff-impl/SKILL.md`](../../../.agents/skills/handoff-impl/SKILL.md).

## [구현자 기입] 구현 보고 (r1)

| 필드 | 내용 |
|---|---|
| 구현 보고 | 보호 시험 원본 8개를 사본 위치에 바이트 그대로 복사해 첫 커밋(`85fb92d`)으로 두고, `prototype.patch`를 수정 없이 적용했다. 생산 26파일(`v2/{catalog,configured-resources,engine,index,managed-mcp,mcp}.ts` 신규 6 + 기존 `v2/`·공통 계약·앱 배선 수정), UT 13파일(신규 6 + 수정 7), 배치·예산 규칙 2파일(`ui-thread-rules.mjs` · `check-test-budgets.mjs`). |
| 게이트 결과 | [`evidence/gate/r1.md`](evidence/gate/r1.md) **PASS** — 501s / 600s · 보호 24/24 동일 · pair 10/10 통과 · 변이 149개(red 149 · green 0 · SKIP 0) · 찾은 것 없음.<br>작업별 pair: VP-06(49) · VP-07(32) · VP-08(62) · VP-09(97) · VP-03(2) · VP-05(node --test fail 0) · VP-04(8) · VP-02(15) · VP-10(171 passed, 1 skipped) · VP-01(32). |
| 설계 대비 차이 | 없음 — `prototype.patch`를 수정 없이 적용했다. |
| Product/UX 파생 검토 | 이 handoff는 `staged` 등록으로 앱에 연결하지 않으므로(D-101) 현재 앱 화면·동작 변화는 없다. 릴리스 노트에 적을 4가지(§6)는 '전환'이 반영한다. |
| 발견 | **PLAN_GAP 후보(0378 D-919 정렬 2자리, 기존 plan §메타 · 0378 plan §9에 기록됨)**: ① `server.ts:195` — `entry.mistaken ??= recognize(...)`를 그 서버의 모든 질문이 함께 기다려 답이 없으면 다음 질문도 묶인다. ② `mcp.ts:164 · 167 · 239` — 폴더마다 한 줄로 서는 `this.last` 큐(`apply`)와 `waitFor` 밖의 `this.statuses()` 호출 때문에 앞의 답 없는 요청(`config.get` · `mcp.list` · `mcp.add`)이 다음 질문을 묶거나 멈춰도 풀리지 않는다. 이번 r1은 기존 계약·보호 시험·`gate.json`을 바꾸지 않고 `prototype.patch` 그대로 구현했으며, verify 1 또는 후속 plan 정정에서 다룰지 결정이 필요하다. |

- 테스트 파일 규칙: 변경/추가된 테스트 파일 13개(신규 6 + 수정 7)와 보호 시험 8개 모두 `eslint` 0 error / 0 warning · `check-test-budgets` (`18 real-git suites ok · all budget sites scaled`) · `check-ui-thread` OK 통과.
- CI: 로컬 대응 실행 완료 — `eslint`(변경/신규 38파일 0 error / 0 warning) · `typecheck`(node/web/test 모두 통과) · `check-ui-thread`(OK) · `check-test-budgets`(OK) · `check-doc-inventory --check`(OK) · 0370/0371/0378 실제 CLI 시험 7파일(`server` · `port` · `permission` · `lifecycle` · `subtask` · `instructions` · `waiting`) 7/7 files, 110/110 passed (178.37s). GitHub Actions(`ci.yml`)는 push 후 확인.
- 대상 커밋: `(r1 구현 — 좌표는 INDEX)`

---

## [검증자 기입] 파생 이슈

| # | 이슈 | 출처 | 처리 | 상태 |
|---|---|---|---|---|
| 1 | 답이 없는 요청 하나가 다음 질문을 묶고, 일부는 멈춰도 돌아오지 않는다(`mcp.ts:164 · 167 · 198 · 227 · 239` · `server.ts:194-195`) | verify 1 D1 · 0378 D-919 | 고침(설계자) | 열림 |
| 2 | 모델 확인이 한 번 실패하면 그 서버를 쓰는 모든 폴더가 계속 실패한다(`server.ts:195`) | verify 1 D2 | 고침(설계자) | 열림 |
| 3 | AC12에 핵심 자리도 등록 변이도 없다(`adapter.ts:121-122`) | verify 1 D3 | 고침(설계자) | 열림 |
