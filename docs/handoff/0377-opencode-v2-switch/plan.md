# Plan — 0377-opencode-v2-switch

> 절차 정본은 [`handoff-plan/SKILL.md`](../../../.agents/skills/handoff-plan/SKILL.md), 협업/상태 머신은 [`docs/handoff/AGENTS.md`](../AGENTS.md).
> **문서 순서가 계약이다: Part I Product & UX Contract → Part II Technical Design.**

## 메타

| 항목 | 값 |
|---|---|
| slug | `0377-opencode-v2-switch` |
| 작성자 | Claude Code |
| 일자 | 2026-12-31 |
| 매핑 | [0369](../0369-opencode-v2-replacement/plan.md) §11의 '전환'. 앞은 [0370 서버](../0370-opencode-v2-server/plan.md) · [0371 채널과 권한](../0371-opencode-v2-channel/plan.md) · [0372 목록과 MCP](../0372-opencode-v2-catalog/plan.md) · [0373 이력과 저장소](../0373-opencode-v2-history/plan.md) · [0374 화면](../0374-opencode-v2-screen/plan.md) · [0375 코드 실행](../0375-opencode-v2-code/plan.md)이다. 0376(Claude MCP 대기)과는 순서가 상관없다 |
| 상태 | READY — **0375가 PASS한 뒤에 구현을 시작한다**(0369 §11) |
| V mode | `Baseline V` |
| 기준 V | `none` — 앞의 여섯이 모두 PASS하기 전에 쓴 plan이라 상속하지 않는다. 그 보호 시험을 `REGRESSION` pair로 다시 돌린다 |
| 이번 V revision | `V1` |
| 유효 V | `V1` |
| gate | [`gate.json`](gate.json) · 보호 시험 [`tests/`](tests/) 9파일 + 앞 handoff의 36파일 · 시간 예산 600초(사용자 PC) |
| 구현 주체 | **Claude** — 의존성 교체(비기능). 사용자가 바꿀 수 있다 |

# Part I — Product & UX Contract

## 1. Context / 목표

- 해결하려는 문제: 0370 ~ 0375가 만드는 2.x의 어댑터는 앱에 닿지 않는다. 앱은 아직 OpenCode 1.x로 돈다. 그래서 CLI를 2.x로 올린 사용자는 앱에서 OpenCode를 쓰지 못하고, 사용자가 금지한 명령이 실행되는 결함(0369 §5)도 남아 있다.
- 그대로 두면 생기는 일: 앱이 쓰지 않는 어댑터를 한 벌 더 관리하고, 1.x의 결함은 고칠 곳이 없다.
- 완료 후 달라지는 것: 앱이 OpenCode 2.x로 돌고 1.x의 코드와 패키지는 없어진다. 쓸 수 없는 CLI면 까닭과 할 일이 화면에 함께 보인다. 문서와 릴리스 노트가 2.x를 설명한다.
- 성공을 사용자 관점에서 한 문장으로: CLI를 2.x로 바꾸고 앱을 업데이트하면, 하던 대화를 그대로 이어서 쓴다.

## 2. 사용자 의도 / 요구 출처

| 구분 | 내용 | 출처 |
|---|---|---|
| 명시 요구 | Orcinus orca와 OpenCode CLI 모두 2.x만 지원한다. `@opencode-ai/sdk`를 없앤다 | 0369 사용자 턴 1(D-001) |
| 명시 요구 | "1단계 배포 가능하도록. Orcinus orca, cli의 동시 운영을 고려하지 않아야 함." | 0369 사용자 턴 2(D-009) |
| 명시 요구 | "opencode 결함은 2.x업데이트 하면서 고칠 것이다." | 0369 사용자 턴 4(D-010) |
| 명시 요구 | "369 draft를 ready 전환할 것" — 0369에서 비어 있던 하위 plan을 모두 만든다 | 사용자 턴(2026-12-30) |
| 추론 의도 | 이 handoff가 끝나면 배포한다. 그래서 배포 전에 사람이 볼 것과 릴리스 노트까지 여기서 만든다 — 추론 | 0369 §6 배포 조건 |

## 3. Decision Ledger

D-001 ~ D-015는 0369 §3, D-101부터는 하위 plan §3의 번호 그대로다(0370은 100번대, 0376은 700번대). 이 handoff에 닿는 것만 옮겼다. D-801부터가 여기서 정한 것이다.

| ID | 결정 | 이유/조건 | 출처 | 상태 | 대체 관계 |
|---|---|---|---|---|---|
| D-001 | 앱과 CLI 모두 2.x만 지원한다. SDK는 `@opencode/client`로 바꾸고 `@opencode-ai/sdk`를 없앤다 | 요구 1 · 2 · 3 | 0369 D-001 | ACTIVE | — |
| D-004 | 서버는 앱을 끝낼 때까지 켜 둔다 | 요구 16 · 18 | 0369 D-004 | ACTIVE | — |
| D-009 | 1단계만으로 배포한다. CLI와의 동시 운영은 고려하지 않는다 | 사용자 턴 2 | 0369 D-009 | ACTIVE | — |
| D-010 | 금지한 명령이 실행되는 결함은 2.x 교체에서 고친다 | 전환을 배포할 때까지 지금 앱에는 결함이 남는다 | 0369 D-010 | ACTIVE | — |
| D-011 | Windows 확인은 GitHub Actions의 Windows 러너로 한다 | 배포 타깃이 Windows다 | 0369 D-011 | ACTIVE | — |
| D-012 | 지원하는 가장 낮은 버전은 2.4.6이다 | 실제 CLI 시험을 2.4.6과 고정 버전에서 모두 돌린다 | 0369 D-012 | ACTIVE | — |
| D-101 | 2.x의 어댑터를 앱에 연결하지 않는다 | '전환'이 한 번에 바꾼다 | 0370 D-101 | 여기서 끝난다 | D-801이 잇는다 |
| D-801 | 조립점(`adapters/opencode/index.ts`)이 고르는 버전을 2.x로 바꾸고, 1.x의 코드 · 패키지 · 시험을 같은 변경에서 지운다. 버전을 고르는 스위치를 두지 않는다 | D-001. 남겨 두면 아무도 부르지 않는 코드라 배치 검사가 막는다 | 설계 | ACTIVE | — |
| D-802 | 쓸 수 없는 CLI의 할 일은 CLI를 판정한 자리가 만든 글을 그대로 화면까지 싣는다. 까닭의 문장 아래에 보인다 | 설치 명령은 판정마다 다르고, 판정한 자리만 그것을 안다 | 0369 §7 | ACTIVE | 0370 §6이 넘긴 일 |
| D-803 | 쓸 수 없으면 까닭과 상관없이, 앱으로 돌아왔을 때 실행 파일이 바뀌었으면 다시 확인한다 | 1.x를 지우고 2.x를 설치한 사람도 앱을 다시 켜지 않는다 | 설계 | ACTIVE | 0292 D-015 · 0370 D-104를 넓힌다 |
| D-804 | 앱이 관리하는 MCP를 더하거나 고쳐도 대화를 다시 열지 않는다 | 다시 열면 도는 백그라운드 명령이 끊긴다. 2.x는 서버에 등록만 바꾸면 된다 | 실측(C-52) | ACTIVE | — |
| D-805 | 답변을 멈춘 뒤에 온 그 답변의 조각은 보내지 않는다. 서버가 맺은 본문은 보낸다. 하위 작업의 조각은 그대로 보낸다 | 앱은 멈추는 순간 그 메시지를 닫는다. 그 뒤의 조각은 같은 글을 한 번 더 보이게 한다 | 실측(C-53) | ACTIVE | — |
| D-806 | 스킬 화면은 OpenCode 2.x가 읽는 폴더의 스킬만 보인다. 1.x 플러그인이 들고 있던 스킬은 뺀다 | 2.x는 1.x 플러그인을 실행하지 않아 그 스킬을 쓰지 못한다 | 실측 | ACTIVE | — |
| D-807 | SQLite를 여는 코드는 데이터 호스트로 옮긴다. 에이전트 호스트는 SQLite에 닿지 않는다 | OpenCode의 DB를 읽던 1.x가 없어지면 에이전트 호스트가 DB를 열 까닭이 없다 | 0373 D-401에서 따라 나옴 | ACTIVE | — |
| D-808 | 1.x의 어댑터를 보던 시험과 보호 사본은 지우고, 그것을 대신하는 시험을 표로 남긴다(§18). 여러 하네스가 함께 쓰는 배선의 시험은 2.x로 옮긴다 | 계약의 주인이 없어진다. 0344의 보호 사본 넷도 그 코드와 함께 지웠다 | 설계 | ACTIVE | — |
| D-809 | 규칙과 등록에서 1.x를 이름으로 적은 것은 버전 폴더의 자리(`opencode/vN/`)로 바꾼다. 0340의 보호 시험이 잠근 둘은 그대로 둔다 | 다음 버전 때 규칙을 또 고치지 않는다 | 설계 | ACTIVE | — |

### 갱신 메모

- 추가: D-801 ~ D-809. SUPERSEDED는 없다. D-101은 조건("전환이 한 번에 바꾼다")대로 여기서 끝난다.
- 0369 §7 '전환'의 조건 다섯은 1 → AC10, 2 → AC12와 §19의 실기, 3 → AC11, 4 → AC9, 5 → AC7이다.
- 0369 §3이 하위 plan에 미룬 물음 둘(백그라운드 명령의 멈춤 · 코드 실행의 자동 수락)은 0374와 0375가 지금 결정을 지키는 쪽으로 닫았다. 여기서 바꾸는 것은 없다.
- `ACTIVE 결정 ↔ AC` 대조: D-001·D-801 ↔ AC1·AC10 · D-004 ↔ AC5 · D-009 ↔ AC11 · D-010 ↔ AC7 · D-011 ↔ §19 · D-012 ↔ 실제 CLI 시험 전부 · D-802·D-803 ↔ AC9 · D-804 ↔ AC2·AC4 · D-805 ↔ AC3 · D-806 ↔ AC8 · D-807 ↔ AC10 · D-808 ↔ AC12 · D-809 ↔ AC10. **충돌 0**.

## 4. 요구 비판적 검토

| 질문 | 판단 | 근거 |
|---|---|---|
| 증상이 아니라 원인을 겨냥하는가 | 예 | 금지한 명령이 실행되는 원인은 1.x 어댑터가 대화에 적는 규칙이다. 그 어댑터를 없앤다 |
| 이미 되는 기능인가 | 아니다 | 앞의 여섯은 `v2/`를 만들기만 한다. 앱이 부르는 것은 1.x다 |
| 더 작은 해법이 있는가 | 고르지 않았다 | ① 조립점만 바꾸고 1.x 코드는 나중에 지우기 — 아무도 부르지 않는 코드가 남아 배치 검사가 막고, D-001과 어긋난다.<br>② 한동안 둘 다 두고 고르게 하기 — 0369 §4가 이미 고르지 않았다 |
| 요구/첨부 자료가 코드와 맞는가 | 일곱 곳이 다르다(§8 표 C) | 실측 |
| 기존 결정·규칙과 충돌하는가 | 0369 §16의 것 말고 0292 D-015 하나를 넓힌다 | D-803 |

- 사용자에게 올릴 결정: 없다.
- 측정으로 닫은 사실: 앱의 MCP를 고칠 때 끊기던 것 · 멈춘 답변이 두 번 보이던 것 · 2.x가 읽는 스킬 폴더 · 에이전트 호스트가 닿는 파일(§8 표 B).

## 5. 동작 / 사용자 흐름

```text
앱을 켬 ── CLI 확인
   ├ 2.4.6 이상 ─→ 지금처럼 쓴다(하던 1.x 대화도 이어서)
   └ 없음 · 1.x · 덜 된 설치 ─→ 입력란 자리에 까닭 + 할 일 + [다시 확인]
              │  터미널에서 1.x를 지우고 2.x를 설치
              ▼
        앱의 창으로 돌아옴 ─→ 실행 파일이 바뀌었으면 다시 확인 ─→ 바로 쓴다
```

### 상태와 전이

**앱의 겉모습은 그대로이고, 답변을 만드는 CLI가 바뀐다.** 앞의 여섯이 정한 동작은 그 plan에 있고, 여기에는 앱에 이어서 비로소 보이는 것만 적는다.

| 시작 상태 | 일어난 일 | 시스템 동작 | 보이는 결과 |
|---|---|---|---|
| CLI가 없음 · 1.x · 2.4.5 이하 · 설치 스크립트가 막힘 | 앱을 켬 | 서버를 띄우지 않는다 | 까닭 한 문장과 할 일. 명령은 코드 글꼴이다 |
| 〃 | 할 일을 마치고 앱의 창으로 돌아옴 | 실행 파일이 바뀌었으면 한 번 확인한다 | 안내가 없어지고 입력란이 나온다 |
| 〃 | 아무것도 하지 않고 돌아옴 | 확인하지 않는다 | 그대로 |
| 답변 중 | 다른 질문을 적고 "지금 보내기" | 답변을 멈추고 이어서 보낸다 | 멈춘 답변은 쓰던 데까지 한 번만 남고, 새 답변이 이어진다 |
| 백그라운드 명령이 돎 | 답변을 멈추거나 앱의 MCP를 고침 | 대화도 명령도 그대로 둔다 | 명령이 끝나면 그 결과에 답한다 |
| 대화가 열려 있음 | 앱에 MCP를 더함 | 그 폴더의 서버에 등록한다 | 다음 질문부터 쓴다 |
| 답변이나 백그라운드 작업이 돎 | 〃 | 모두 끝난 뒤에 등록한다 | 〃 — 끝나기 전의 질문은 그 MCP를 쓰지 못한다(지금과 같다) |
| 명령이 도는 중 | 앱을 끝냄 | 명령을 멈추고 서버를 닫는다 | 다시 켜서 물으면 새 질문에만 답한다 |
| 1.x에서 모두 허용하던 대화 | 질문함 | 옛 규칙은 쓰지 않는다 | 승인을 묻고, 금지한 것은 묻지 않고 거절한다 |

### 파생 UX / 엣지케이스

- 할 일의 글은 화면의 언어와 상관없이 한국어다. 까닭의 문장은 화면의 언어를 따른다.
- 설정 화면의 하네스 카드에는 지금처럼 까닭만 보인다. 할 일은 대화 화면에서 본다.
- 확인하다 실패한 것(까닭이 "확인하지 못했습니다")은 실행 파일이 그대로면 저절로 다시 확인하지 않는다. [다시 확인]을 누른다.
- 스킬 화면의 "OpenCode 플러그인" 묶음이 없어진다. 같은 스킬을 `skills` 폴더에 두면 다시 보이고 쓸 수 있다.

## 6. 범위 / 비범위

- **범위**: 조립점 교체 · 1.x의 코드와 패키지와 시험 삭제 · 쓸 수 없는 CLI의 안내 · 앱에 이으며 드러난 결함 둘(C-52 · C-53) · 규칙과 등록 · 실기 도구 · 문서와 ADR-032 · 릴리스 노트.
- **비범위**: 배포(태그를 push하는 일) · 2단계 전부(D-009) · 2.x에만 있는 새 기능 · 엔진 폼의 바꾸기 · 1.x로 되돌리는 장치.

| 미룬 항목 | 맡는 곳 | 이 handoff가 남긴 자리 |
|---|---|---|
| 엔진 폼의 '가져오기'가 2.x 형식(`providers`)과 `opencode.jsonc`, `OPENCODE_CONFIG_DIR`의 폴더를 읽는 것 | INDEX의 새 handoff 후보 | 지금은 기본 폴더의 `opencode.json`에 1.x 형식으로 적은 것만 가져온다. 손으로 적을 수 있어 막히지는 않는다 |
| 2.x 공식 문서의 사본(`docs/spec/opencode/`) | `opencode.ai`를 열 수 있는 사람 | 지금 사본은 1.x의 것이라고 적었다. 2.x의 사실은 `docs/opencode-sdk-spec.md`에 잰 것으로 적었다 |
| 실제 모델 · 사내 게이트웨이 · 설치본 · 로그아웃 | 배포 전 실기(§19) | `docs/guides/release-operations.md`의 확인 목록 |

## 7. Requirements / Acceptance — `R ↔ AT`

실제 CLI 시험은 2.4.6과 고정 버전(2.7.0)에서 한 벌씩 돈다. 모델은 시험이 띄운 이 PC의 모의 서버다.

AT-01과 ST-01은 **설치본에 들어가는 것과 같은 셸 · 에이전트 호스트 · 데이터 호스트의 번들을 만들어** 그것으로 묻는다. 없는 것은 Electron의 창뿐이다.

| R | AT / AC | 동작 기준 (Given / When / Then) | 보호 시험 원본 → 사본 | 프로덕션 도달 경로 |
|---|---|---|---|---|
| R-01 | AC1 | 앱이 OpenCode 2.x로 답한다. 명령마다 승인을 묻고 승인한 것만 실행한다. 대화는 목록에 남고, 다시 열면 같은 차례로 보인다 | AT-01 | 두 호스트의 번들 → `module.ts` → 조립점 → `v2/` → 실제 CLI |
| R-01 | AC2 | 앱에 더한 MCP를 그 대화의 다음 질문부터 쓴다. 앱을 다시 켜거나 새 대화를 시작하지 않는다 | AT-01 · UT | 데이터 호스트의 MCP 저장 → 사본 → `mcp-reconcile.ts` → `v2/mcp.ts` |
| SD-01 | AC3 | 답변 중에 보낸 질문을 지금 보내면 답변을 멈추고 이어서 답한다. 멈춘 답변은 한 번만 보인다 | ST-01 · UT | `chat-turn` → `session.interrupt` → `v2/session.ts` |
| SD-01 | AC4 | 답변을 멈추거나 앱에 MCP를 더해도 백그라운드 명령은 계속 돌고, 끝나면 그 결과에 답한다 | ST-01 · UT | `restartRevision` → `respawn-policy.ts` · 백그라운드 결과의 이벤트 |
| SD-01 | AC5 | 앱을 껐다 켜도 같은 대화를 잇는다. 명령이 도는 중에 앱을 끝내면 그 명령이 남지 않는다 | ST-01 | 두 호스트의 종료 → 서버의 종료 |
| R-02 | AC6 | 앱의 내장 도구와 앱에 더한 MCP는 승인한 것만 부른다. 비밀값은 MCP 목록과 프로세스의 명령줄에 나오지 않는다. 끄고 켠 것과 나중에 로그인한 것을 그 대화의 다음 질문부터 따른다 | AT-02 | 데이터 호스트의 MCP 다리 → `v2/managed-mcp.ts` → 실제 CLI |
| R-03 | AC7 | 1.x에서 모두 허용하던 대화에서도 승인받아야 할 것은 묻고, 금지한 것은 묻지 않고 거절한다. 모델에 보이는 내장 도구는 켠 목록과 같다 | AT-03 | 앱의 저장소 → 0371의 정책 → 실제 CLI |
| R-04 | AC8 | 스킬 화면에는 OpenCode가 읽는 폴더의 스킬만 보인다. `OPENCODE_CONFIG_DIR`을 두면 기본 폴더 대신 그 폴더다 | AT-04 · UT | `skill-sources.ts` → `skill-catalog.ts` |
| R-05 | AC9 | CLI가 없거나 1.x이거나 덜 설치됐으면 까닭과 할 일이 함께 보인다. 할 일을 마치고 앱으로 돌아오면 바로 쓸 수 있다. 실행 파일이 그대로면 다시 확인하지 않는다 | AT-05 · UT | `v2/cli.ts` → `registry.ts` → `HarnessUnavailableNotice.tsx` |
| AR-01 | AC10 | 에이전트 호스트는 2.x의 어댑터와 패키지에만 닿고 SQLite에는 닿지 않는다. 1.x의 코드와 패키지와 '준비 중' 등록이 없다 | IT-01 | `entry.ts`부터 닿는 파일 전부 · `package.json` · 번들 설정 |
| AR-01 | AC11 | 문서가 2.x를 설명하고 링크가 끊기지 않는다. 릴리스 노트에 사용자가 할 일 셋과 하지 말 것 둘이 있다 | IT-01 · 문서 검사 | `docs/guides/release-operations.md` |
| R-06 | AC12 | 앞의 여섯 handoff의 조건이 앱에 이은 뒤에도 그대로다. 여러 하네스가 함께 쓰는 배선과 Claude도 같다 | 앞 handoff의 AT · IT | 조립점 → `v2/` |

| 이름 | 보호 시험 원본(`tests/`) | 사본(`app/`) |
|---|---|---|
| AT-01 · ST-01 | `opencode-v2-hosts.cli.integration.test.ts` · `opencode-v2-hosts-lifecycle.cli.integration.test.ts` | `scripts/e2e/` |
| AT-02 ~ AT-05 | `opencode-v2-{managed-mcp,moved,skills,install}.cli.integration.test.ts` | `scripts/e2e/` |
| IT-01 | `opencode-v2-switch.test.mjs`(`node --test`) | `scripts/` |
| fixture | `opencode-v2-hosts.testfixture.ts` · `smoke-host-pair.d.mts` | `scripts/e2e/` · `scripts/` |
| 회귀 | 0340 2 · 0359 1 · 0365 1 · 0366 1 · 0367 2 · 0370 2 · 0371 7 · 0372 3 · 0373 5 · 0374 5 · 0375 2파일(`gate.json`에 있다) | 그대로 |

### AC 검증 주의사항

- AC1 · AC2의 시험은 창이 쓰는 채널(`oo:chat:send` · `oo:permission:respond` · `oo:mcp:add`)로만 앱을 움직인다. 결과도 창이 받는 것과 다시 연 대화로 견준다.
- AC3 · AC4는 두 고침(C-52 · C-53)을 하나라도 빼면 실패한다. `restartRevision`을 뺐을 때 "결과에 답함"에서 멈추는 것을 봤다.
- AC6의 사내 서비스(위키 · 지라 · 메일)만 가짜다. MCP 다리와 인증, 도구의 코드는 앱의 것이다. 0339의 보호 시험이 1.x로 보던 것을 대신한다.
- AC7의 대화는 1.18.27에서 만든 DB의 기록이다. 저장된 규칙이 모두 허용이다.
- AC9에서 Windows에는 1.x인 척하는 실행 파일을 만들 수 없다. `node.exe`의 사본(다른 버전 번호)으로 "지원하지 않는 버전"을 본다. 1.x를 지우라는 글은 Linux에서 본다.
- 전환 앞의 트리(0370 ~ 0376의 참조 구현만 붙인 것)에서 새 시험을 2.7.0으로 돌리면 11건 가운데 9건이 실패한다. IT-01은 셋 다 실패한다.
- 통과한 둘은 AT-03과 AT-04의 기본 폴더다. 앞 handoff가 이미 만든 동작이 앱에 이은 뒤에도 같은지 보는 것이다.

## 7-A. V / Trace Matrix

- 기준 V: 없음. 0370 ~ 0375와 같은 트리에 놓이지만 모두 PASS하기 전에 쓴 plan이라 상속하지 않는다. 그 보호 시험은 `VP-05` · `VP-06`이 다시 돌린다.
- 모든 노드가 `NEW`이거나 앞의 것을 바꾸는 `CHANGED`다. `INHERITED`는 없다.
- `NOT_REQUIRED`는 없다. `gate.json`의 pair와 아래 표가 같다.

### Node registry

| Node | 레벨 | 계약 / 본문 절 | provenance | 기준선 출처 / 대체 node |
|---|---|---|---|---|
| R-01 | R | AC1 · AC2 — 앱이 2.x로 돌고, 앱의 MCP를 바로 쓴다 / §5 · §7 | NEW | — |
| R-02 | R | AC6 — 앱이 관리하는 MCP / §7 | CHANGED | 0339 R1 |
| R-03 | R | AC7 — 옮긴 대화의 권한 / §7 | NEW | — |
| R-04 | R | AC8 — 스킬 목록 / §7 | NEW | — |
| R-05 | R | AC9 — 쓸 수 없는 CLI / §5 · §7 | CHANGED | 0370의 판정 · 0292의 다시 확인 |
| R-06 | R | AC12 — 앞 handoff의 결과 / §7 | CHANGED | 0371 · 0374 · 0375의 R |
| SD-01 | SD | AC3 ~ AC5 — 멈춤 · 백그라운드 · 껐다 켜기 / §9 · §13 | NEW | — |
| AR-01 | AR | AC10 · AC11 — 닿는 파일과 패키지 · 문서 / §9 · §11 | NEW | — |
| AR-02 | AR | 앞 handoff의 배선이 조립점을 지난 뒤에도 같다 / §9 | CHANGED | 0367 · 0370 ~ 0372의 AR |
| MD-01 | MD | 멈춘 답변의 조각 · 대화를 다시 여는 조건 / §10 | CHANGED | 0371의 채널 |
| MD-02 | MD | 할 일 전달 · 다시 확인 · 안내 / §10 | CHANGED | 0292의 가용성 |
| MD-03 | MD | 스킬 폴더 · 설정 읽기 / §10 | CHANGED | 1.x의 같은 파일 |

### Pair registry

| Pair | left ↔ right | requiredness | production path `start → edges → end` | 시험 (보호 원본 / UT) | 핵심 자리(§10) | 작업 |
|---|---|---|---|---|---|---|
| VP-01 | R-01 ~ R-05 ↔ AT-01 ~ AT-05 | REQUIRED | 창의 채널 → 두 호스트 → 조립점 → `v2/` → 실제 CLI → 저장 → 화면 | 보호 AT 다섯 | C1 ~ C6 | T3 |
| VP-02 | SD-01 ↔ ST-01 | REQUIRED | 답변 → 지금 보내기 · 멈춤 · 앱의 MCP · 종료 → 다음 질문 | 보호 ST-01 | C1 · M1 | T3 |
| VP-03 | AR-01 ↔ IT-01 | REQUIRED | `entry.ts` → 닿는 파일 · 규칙 등록 · 문서 | 보호 IT-01 · 앞의 경계 시험 넷 · 규칙 검사 셋 | — | T2 |
| VP-04 | MD-01 ~ MD-03 ↔ UT | REQUIRED | CLI의 판정 → 안내 / 이벤트 → 창 / 폴더 → 목록 | UT 열셋 | C1 ~ C6 · M1 | T1 |
| VP-05 | AR-02 ↔ 0365 ~ 0367 · 0370 ~ 0372 · 0378의 IT | REGRESSION | 앞 plan들의 §9의 경로 | 앞의 보호 열둘 | — | T1 |
| VP-06 | R-06 ↔ 0371 · 0374 · 0375의 AT | REGRESSION | 실제 CLI → 채널 · 화면 · 코드 실행의 카드 | 앞의 보호 AT 셋 | — | T3 |

# Part II — Technical Design

## 8. Research — 현재 코드와 계약

### 표 A — 지금 코드(`26bacca0`)

좌표는 `app/src/` 아래다.

| 주제 | 지금 | 좌표 | 할 일 |
|---|---|---|---|
| 앱이 고르는 버전 | 조립점이 `./v1`을 가져온다 | `agent/adapters/opencode/index.ts:1` | `./v2`로 바꾼다(D-801) |
| 1.x의 코드 | 폴더 셋에 120파일. 생산 46파일 6,687줄 · 시험과 fixture 74파일 | `agent/adapters/opencode/v1/` 99 · `node/adapters/opencode/v1/` 18 · `renderer/src/features/engine/harnesses/opencode/v1/` 3 | 113개는 지우고 7개는 한 단계 위로 옮긴다 |
| 쓸 수 없는 CLI의 안내 | 까닭 한 문장뿐이다. 설치 상태에 할 일을 담을 칸이 없다 | `agent/adapters/common/registry.ts:45` · `renderer/…/HarnessUnavailableNotice.tsx:21` | 할 일을 싣는다(D-802) |
| 앱으로 돌아왔을 때의 다시 확인 | `missing` · `incomplete` · `failed`만 | `agent/adapters/common/registry.ts:81-82` | 까닭과 상관없이(D-803) |
| 앱의 MCP를 고쳤을 때 | 어댑터가 `restartRevision`을 채우면 대화를 그대로 둔다. 채우지 않으면 닫고 다시 연다. 1.x는 채운다 | `agent/features/sessions/session-runtime.ts:513-518` · `opencode/v1/adapter.ts:111` | 2.x도 채운다(D-804) |
| 스킬 목록 | 기본 폴더와 `OPENCODE_CONFIG_DIR`을 함께 읽고, 1.x 플러그인이 들고 있는 스킬을 더한다 | `node/adapters/opencode/v1/skill-sources.ts:6-13` · `data/app/skill-catalog.ts:33 · 50-55` | 2.x가 읽는 폴더만(D-806) |
| OpenCode의 DB | 에이전트 호스트가 여는 함수를 어댑터에 넘긴다 | `agent/app/harnesses/opencode/module.ts:28` | 넘기지 않는다(D-807) |

### 표 B — 실측

0370 ~ 0376의 참조 구현을 붙이고 조립점만 바꾼 트리에서 쟀다. 두 버전(2.4.6 · 2.7.0)의 결과가 같으면 하나만 적었다.

| 재 본 것 | 결과 | 설계에 준 영향 |
|---|---|---|
| 앱에 MCP를 더하고 다음 질문을 함(백그라운드 명령이 도는 중) | 대화를 닫았다 다시 연다. 도는 명령이 그때 끊기고 결과가 오지 않는다 | D-804 |
| 〃 `restartRevision`을 채운 뒤 | 명령이 계속 돌고, 끝나면 그 결과에 답한다. 더한 MCP는 명령이 끝난 뒤에 붙는다 | AC4 · C-54 |
| 답변이 나오는 중에 "지금 보내기" | 앱이 그 메시지를 닫은 뒤에도 서버가 조각을 더 보낸다. 쓰던 답이 창에 두 번 보인다. 다시 열면 한 번이다 | D-805 |
| 2.x가 읽는 전역 스킬 폴더 | 기본 폴더의 `skill` · `skills`. `OPENCODE_CONFIG_DIR`을 두면 그 폴더의 둘만 읽는다. 1.x 플러그인의 `skills`는 읽지 않는다 | D-806 |
| 1.x가 저장한 규칙이 모두 허용인 대화 | 승인받아야 할 것은 묻고, 금지한 것은 묻지 않고 거절한다 | AC7 — 고칠 것이 없다 |
| 쓸 수 없는 CLI의 판정 | 일곱 가지이고 모두 까닭과 할 일을 글로 준다(`v2/cli.ts:24-32 · 93-104`) | D-802 |
| npm의 가장 새 `@opencode/cli` | 2.7.0(2026-12-29). 고정 버전과 같다 | 0369 §7의 "그때의 최신 CLI"는 지금 고정 버전이다 |
| 설치본에 들어가는 번들 | 빌드하고 셸 · 두 호스트 · preload를 띄우는 검사가 통과한다. `@opencode/client`는 번들 안에 들어간다 | 설치본에 새 의존성이 없다 |

### 표 C — 0369 · 앞 handoff와 다른 점

번호는 0376 §8 표 C에 이어진다.

| # | 0369 · 앞 handoff | 실제 | 이 handoff가 한 일 |
|---|---|---|---|
| C-52 | 앱이 관리하는 MCP를 고치면 서버에 다시 등록한다(0372 §9) | 등록은 하지만 앱의 배선이 대화도 닫았다 다시 연다. 2.x의 어댑터가 `restartRevision`을 채우지 않았다 | 채운다(D-804) |
| C-53 | 멈춘 답변은 쓰던 데까지 남는다(0371 §5) | 앱에 이으면 창에 두 번 보인다. 어댑터만 보던 시험은 이것을 보지 못한다 | 멈춘 뒤의 조각을 보내지 않는다(D-805) |
| C-54 | 앱에서 끈 것과 앱이 관리하는 MCP의 정의는 답변이 끝난 뒤 바꾼다(0372 D-305) | 백그라운드 작업도 모두 끝난 뒤다. 1.x도 같다 | 문서의 문장을 맞췄다. 동작은 그대로다 |
| C-55 | `node/infra/db/{file-database,warm-file-sqlite}.ts`를 지운다(0373 §6) | 앞의 것은 데이터 호스트가, 뒤의 것은 시험이 쓴다 | 앞의 것을 데이터 호스트로 옮겼다 |
| C-56 | 전환에서 자리가 바뀌는 것은 `v1/`뿐이다(0369 §11) | 1.x와 함께 쓰던 공용 파일 셋의 주인이 하나만 남는다. 배치 검사가 그 자리를 막는다 | 셋을 쓰는 쪽으로 옮겼다(§11) |
| C-57 | 실기 도구는 적지 않았다(0369 §11 · §18) | 셋이 1.x에만 있는 `db` 명령이나 1.x의 저장 형식을 쓴다. 둘은 1.x만 본다 | 셋을 2.x로 고치고 둘을 지웠다 |
| C-58 | 0374의 화면 시험은 시각을 지우고 견준다 | 오늘의 시각만 지운다. 기록한 다음 날부터 '12월 30일'로 보여 실패한다 | 날짜도 지운다(§18) |

### 전수 조사

| 대상 | 검색 / 방법 | N | 의미 |
|---|---|---:|---|
| `@opencode-ai/sdk`를 적은 파일 | `git grep -l "@opencode-ai/sdk" -- app` | 62 → 8 | 남는 여덟은 1.x를 막는 규칙 둘, 그 시험 다섯, 문서 하나(`src/data/AGENTS.md`)다. import는 0이다 |
| 1.x의 경로를 적은 파일(1.x 폴더 밖) | `git grep -l "opencode/v1" -- app` | 48 → 5 | 남는 다섯은 앞 handoff의 보호 시험 넷과 0370의 경계 시험이다. 규칙의 본보기로 쓰는 글이다 |
| 에이전트 호스트가 닿는 1.x 파일 · SQLite 모듈 | IT-01(`entry.ts`부터 import를 따라감) | 0 · 0 | D-801 · D-807 |
| `staged` 등록 | IT-01 | 27 → 0 | 전환의 조건 1 |
| 배선이 부르던 1.x 전용 이름 | `rg "invalidateOpenCodeDiscovery\|resourceActivityChanged\|configureResourceActivity\|openDatabase\|databasePath"` | 0 | 2.x는 서버가 알려 주므로 앱이 버릴 캐시도, 알려 줄 활동도 없다 |
| `HarnessAvailability`를 만드는 곳 | `rg "unavailableReason"`(시험 밖) | 4 | 확인한 결과를 만드는 곳은 `registry.ts:45` 하나다. 나머지 셋은 확인하기 전의 값이다 |
| 지우는 보호 사본 | `gate.json` 전부의 `protectedTests` ↔ 지우는 파일 | 18 | §18의 표 |

### 수치 / 전칭 표현 검산

- 지우는 파일 132 = 1.x 폴더 안 113 + 밖 19. 1.x 폴더의 120 = 지움 113 + 옮김 7.
- 옮기는 파일 12 = 1.x 폴더에서 나오는 7 + 자리가 바뀌는 공용 파일 셋과 그 시험 둘 5.
- "에이전트 호스트는 SQLite에 닿지 않는다": 형만 쓰는 import를 빼고 `entry.ts`부터 따라갔다. 값을 가져오는 파일은 `data/infra/db/file-database.ts`와 시험만 쓰는 `node/infra/db/warm-file-sqlite.ts` 둘이다.

## 9. Architecture / Data & Control Flow — AS-IS → TO-BE

### AS-IS — 현재 구조와 문제 발생 경로

```text
bootstrap.ts → module.ts ─(openFileDatabase)→ adapters/opencode/index.ts ─→ v1/ ─→ @opencode-ai/sdk ─→ CLI 1.x
                                                                        └→ OpenCode의 DB 파일
              adapters/opencode/v2/  ← 앞 handoff가 만들었지만 시험만 부른다(staged 27)
CLI 판정 → registry.ts ─(까닭)→ HarnessUnavailableNotice.tsx
```

- 현재 책임 소유자: 조립점 하나가 버전을 고른다. 앱의 나머지는 중립 계약(`implementation.ts`)만 안다.
- 현재 오류/정리 경로: 쓸 수 없는 CLI면 까닭만 보이고, 1.x를 2.x로 바꿔도 앱을 다시 켜기 전에는 모른다.
- 문제의 직접 원인: 조립점이 1.x를 가리킨다. 중립 계약에도 1.x만 쓰는 칸(서버 포트 · DB 열기 · 캐시 비우기 · 활동 알리기)이 섞여 있다.

### TO-BE — 변경 후 목표 구조와 동작 경로

```text
bootstrap.ts → module.ts → adapters/opencode/index.ts ─→ v2/ ─→ @opencode/client ─→ CLI 2.x
데이터 호스트 → node/adapters/opencode/config.ts → settings.ts · skill-sources.ts · jsonc.ts
              data/infra/db/file-database.ts  ← SQLite를 여는 유일한 생산 코드

v2/cli.ts(까닭 + 할 일) → adapter.isInstalled() → registry.ts ─→ 창 ─→ HarnessUnavailableNotice.tsx
창에 돌아옴 → registry.focusRecheck() ─(쓸 수 없고 실행 파일이 바뀜)→ 다시 판정

앱의 MCP를 고침 → mcp-reconcile.ts → v2/mcp.ts(등록) · 대화는 그대로(restartRevision)
멈춤 → 앱이 메시지를 닫음 → v2/session.ts: 그 뒤의 조각은 버리고, 맺은 본문은 보낸다
```

- 변경 후 책임 소유자: 버전을 고르는 곳은 조립점 하나 그대로다. 까닭과 할 일은 `v2/cli.ts` 하나가 만든다. SQLite는 데이터 호스트가 갖는다.
- 변경 후 오류/정리 경로: 쓸 수 없으면 서버를 띄우지 않는다. 앱으로 돌아올 때마다 실행 파일이 바뀌었는지만 본다(파일 정보 한 번).
- 유지되는 불변식 / 의도적으로 바뀌는 불변식: 창과 주고받는 채널 · 저장 형식 · 승인 정책 · Claude의 동작은 그대로다. 바뀌는 것은 답변을 만드는 CLI의 버전과 §5의 표다.

### AS-IS → TO-BE Delta

| 비교 축 | AS-IS | TO-BE | 변경 이유 / 요구 연결 |
|---|---|---|---|
| 책임/소유권 | 조립점 → `v1/` | 조립점 → `v2/`. `v1/` 셋이 없다 | D-801 · AC1 · AC10 |
| 〃 | SQLite를 여는 코드가 공용 폴더에 있다 | 데이터 호스트에 있다 | D-807 · AC10 |
| state/contract | 중립 계약에 1.x만 쓰는 칸이 있다 | 없다(`server` · `openDatabase` · `invalidateDiscovery` · 활동 알리기) | D-801 |
| 〃 | 설치 상태에 까닭만 있다 | 할 일이 함께 있다(`message`) | D-802 · AC9 |
| error/lifecycle | `missing` · `failed`만 저절로 다시 확인 | 쓸 수 없으면 모두 | D-803 · AC9 |
| 〃 | 앱의 MCP를 고치면(2.x) 대화를 다시 연다 | 그대로 둔다 | D-804 · AC4 |
| data/control flow | 멈춘 뒤의 조각도 창으로 간다(2.x) | 버린다 | D-805 · AC3 |
| 〃 | 스킬 폴더 셋(기본 · `OPENCODE_CONFIG_DIR` · 1.x 플러그인) | 2.x가 읽는 하나 | D-806 · AC8 |
| test seam/관측점 | 앱의 배선 시험이 1.x의 서버 흉내를 쓴다 | 2.x의 가짜 서버 하나(`opencode-fakes.testfixture.ts`)를 함께 쓴다 | D-808 |

### 핵심 책임 분리

| 책임 | 지금 | 이후 | 근거 |
|---|---|---|---|
| 어느 버전을 쓰는가 | 조립점 | 조립점 | 바뀌는 것은 가져오는 이름 하나다 |
| 까닭과 할 일의 글 | 까닭은 화면, 할 일은 어디에도 없음 | 까닭은 화면(언어별), 할 일은 CLI를 판정한 자리 | D-802 |
| 언제 다시 확인하는가 | `focusRecheck` | 〃 | D-803 |
| 대화를 다시 열어야 하는가 | 어댑터의 `restartRevision` | 〃 | D-804 |

**다음 일과의 계약**

- 배포는 이 handoff가 하지 않는다. `docs/guides/release-operations.md`의 "OpenCode 2.x로 바꾼 버전"을 따라 실기를 마친 뒤 사용자가 태그를 push한다.
- 배포할 때 npm의 최신 CLI가 고정 버전보다 새것이면, 고정 버전을 올리고 `node scripts/opencode-cli.mjs scripts/e2e/opencode-v2-`를 먼저 돌린다. 모델에 보이는 도구(0371 AT-03)와 코드가 쓸 수 있는 것(0375 AT-02)이 달라졌으면 그 시험이 알린다.
- 이력을 화면의 메시지로 바꾸는 규칙을 전환한 뒤에 고치면, 커서의 `KIND`를 올려야 보관본이 다시 만들어진다(0373 §9).
- 0376과는 서로 기다리지 않는다. 함께 고치는 파일은 넷이다(§11).

## 10. 계약 / 타입 / 강제 지점

자리는 `agent/`(`app/src/agent/`) · `node/` · `data/` · `renderer/` 아래의 파일이다. 앞이 비면 바로 앞의 파일과 같다.

| V node / pair | 계약/필드 | SSOT | 누가 | 언제 강제 — 자리 목록 | 자리 검색 · 제외 | 핵심 | 규칙 칸 → UT 입력 칸 | 실패 의미 |
|---|---|---|---|---|---|---|---|---|
| MD-01 / VP-04 | 멈춘 답변의 조각 | `OpenCodeSession.answer` | 채널 | `v2/session.ts:412` | census A | `C1` — AC3 · D-805 | 멈추는 중 / 아님 × 조각 / 맺은 본문 × 질문한 대화 / 하위 작업 | 쓰던 답이 두 번 보인다 |
| 〃 | 앱의 MCP가 바뀌면 대화를 다시 여는가 | `restartRevision` | 어댑터 | `v2/adapter.ts:74-76` → `session-runtime.ts:510-517` → `respawn-inputs.ts:74` → `respawn-policy.ts:38` | 〃 | `M1` — AC4 · D-804 | 앱의 MCP를 더함 / 그대로 × 다음 질문 | 도는 백그라운드 명령이 끊긴다 |
| MD-02 / VP-04 | 할 일을 싣기 | `HarnessAvailability.message` | 가용성 | `v2/cli.ts:86-124` → `v2/adapter.ts:54-59` → `common/registry.ts:28 · 45-48` | census B | `C2` — AC9 · D-802 | 쓸 수 있음 / 없음 × 까닭 있음 / 없음 × 할 일 있음 / 없음 | 1.x인 사람이 무엇을 해야 할지 모른다 |
| 〃 | 언제 다시 확인하는가 | `focusRecheck` | 〃 | `registry.ts:78-88` ← `bootstrap.ts:478` | 〃 | `C3` — AC9 · D-803 | 쓸 수 있음 / `missing` · `unsupported` · `failed` × 실행 파일이 바뀜 / 그대로(`incomplete`는 AT-05) | 설치했는데 앱을 다시 켜야 한다 |
| 〃 | 안내에 보이기 | `HarnessUnavailableNotice` | 화면 | `HarnessUnavailableNotice.tsx:10-19 · 56-57` | 〃 | `C4` · `C5` — AC9 | 할 일 있음(명령 있음) / 없음 | 〃 |
| MD-03 / VP-04 | 전역 스킬 폴더 | `openCodeSkillDirectories` | 스킬 목록 · 2.x의 목록 | `node/adapters/opencode/skill-sources.ts:10-12 · 24` → `data/app/skill-catalog.ts:40` · `v2/catalog.ts:77` | census C | `C6` — AC8 · D-806 | 둘 다 없음 / `XDG_CONFIG_HOME`만 / `OPENCODE_CONFIG_DIR`까지 | 쓸 수 없는 스킬이 보이거나, 쓸 수 있는 스킬이 보이지 않는다 |
| 〃 | 주석이 있는 설정 파일 읽기 | `parseOpenCodeConfig` | 2.x의 설정 읽기 | `node/adapters/opencode/jsonc.ts` ← `v2/configured-resources.ts:49` · `v2/choice.ts:92` | — | — | 주석 두 가지 / 끝 쉼표 / 글 안의 `//` / BOM / 변수 / 형식 오류 | MCP와 플러그인이 화면에 나오지 않는다 |
| AR-01 / VP-03 | 조립점이 고르는 버전 | `index.ts` | 규칙 `harness/version-boundary` · (m) | `index.ts:5-16` · `v2/index.ts:15-28` · `app/harnesses/opencode/module.ts:24` | census D | — (IT-01이 닿는 파일 전부를 센다) | — | 앱이 1.x로 돈다 |

- 핵심 자리의 기준: **틀리면 도는 명령이 끊기거나, 같은 글이 두 번 보이거나, 사용자가 할 일을 모르는 자리**다. 원문 인용(`cite`)은 §7의 문장이고 전부 `gate.json`에 있다.
- `restartRevision`은 줄을 지워도 형이 맞으므로 항 변이 대신 이름을 바꾸는 변이(M1)를 등록했다.
- `parseOpenCodeConfig`는 1.x의 것을 그대로 옮긴 순수 함수다. 이번에 처음으로 자기 시험을 갖는다.

**등록 변이가 찾는 글 — 구현자가 이 글자 그대로 적는다.** 다르면 게이트가 SKIP을 찾은 것으로 센다.

| 파일 | 글 |
|---|---|
| `v2/adapter.ts` | `restartRevision(): undefined {` |

**census 네 벌**(저장소 루트, 참조 구현을 붙인 트리 — 모두 종료 0 · 미분류 0 · 목록만 0). 검색 · 운반 후보 · 목록 · 제외는 A 22 · 19 · 7 · 13, B 23 · 18 · 20 · 3, C 12 · 7 · 4 · 3, D 15 · 12 · 12 · 0이다.

```bash
T=.agents/skills/handoff-verify/scripts/site_census.mjs
A=app/src/agent; V=$A/adapters/opencode/v2; N=app/src/node/adapters/opencode; C=app/src/renderer/src/features/chat/components
# A — 멈춘 답변의 조각을 버리고, 앱의 MCP가 바뀌어도 대화를 그대로 두는 자리
node $T --search "rg -nH -g !*.test.ts -g !*.testfixture.ts '\bstopping\b|restartRevision|spawnedManagedMcpRevision' $V/session.ts $V/adapter.ts $A/features/sessions $A/app/chat-turn" \
  --sites $V/session.ts:412,$V/adapter.ts:74-76,$A/features/sessions/session-runtime.ts:510-517,$A/features/sessions/respawn-policy.ts:38,$A/app/chat-turn/respawn-inputs.ts:74 \
  --excluded $V/session.ts:156,$V/session.ts:284,$V/session.ts:309-321,$V/session.ts:668-685,$V/session.ts:991,$V/session.ts:1020,$V/session.ts:1060,$V/session.ts:1152
# B — 할 일이 CLI의 판정에서 화면까지 가고, 실행 파일이 바뀌면 다시 확인하는 자리
node $T --search "rg -nH -g !*.test.ts -g !*.testfixture.ts 'message: (configured|INCOMPLETE|FAILED|info|.OpenCode)|return refuse\(|\bmessage\).*\}|cli\.message|availability\.message|withCommands|focusRecheck|executableIdentity|\bidentities\b|servers\.cli\(' $V/cli.ts $V/adapter.ts $A/adapters/common/registry.ts $A/app/agent-host/bootstrap.ts $C" \
  --sites $V/cli.ts:86-124,$V/adapter.ts:54-59,$A/adapters/common/registry.ts:28,$A/adapters/common/registry.ts:45-48,$A/adapters/common/registry.ts:78-88,$A/app/agent-host/bootstrap.ts:478,$C/HarnessUnavailableNotice.tsx:10-19,$C/HarnessUnavailableNotice.tsx:56-57 \
  --excluded $V/adapter.ts:64-65,$A/adapters/common/registry.ts:9
# C — OpenCode가 읽는 스킬 폴더
node $T --search "rg -nH -g !*.test.ts -g !*.testfixture.ts 'openCodeSkillDirectories|openCodeSkillRoots|env\.OPENCODE_CONFIG_DIR|XDG_CONFIG_HOME' $N app/src/data/app/skill-catalog.ts $V" \
  --sites $N/skill-sources.ts:10-12,$N/skill-sources.ts:24,app/src/data/app/skill-catalog.ts:40,$V/catalog.ts:77 \
  --excluded $V/configured-resources.ts:25-31,$N/settings.ts:13
# D — 앱이 2.x를 고르는 자리와 어댑터를 만드는 자리
node $T --search "rg -nH -g !*.test.ts -g !*.testfixture.ts '\bimplementation\b|createOpenCodeAdapter' $A/adapters/opencode $A/app" \
  --sites $A/adapters/opencode/index.ts:5-16,$V/index.ts:15-28,$A/app/harnesses/opencode/module.ts:24 \
  --excluded ""
```

- 제외한 줄: 멈춤을 시작하고 기다리는 자리(`session.ts:156 · 284 · 309-321 · 668-685 · 991`, 0371) · 멈추는 동안 입력을 다시 넣지 않는 자리(`session.ts:1020 · 1060 · 1152`, 0371) · 설치 흐름과 형 선언(`adapter.ts:64-65` · `registry.ts:9`) · 스킬이 아닌 설정을 읽는 자리(`configured-resources.ts:25-31` · `settings.ts:13`).

- **선언 경계**
  - 할 일의 글은 한국어뿐이다. 영어 화면에서도 까닭은 영어, 할 일은 한국어다.
  - 설정 화면의 하네스 카드는 까닭만 보인다. 할 일은 대화 화면의 몫이다.
  - 확인하다 실패한 것은 실행 파일이 그대로면 저절로 다시 확인하지 않는다. 실행 중에 잠긴 파일처럼 잠깐의 실패도 같다. [다시 확인]은 언제나 다시 본다.
  - 쓸 수 있던 CLI를 앱을 켠 채로 지우거나 1.x로 되돌린 것은 창에 돌아와도 알아채지 못한다. 지금과 같다. 서버를 새로 띄워야 하는 질문이 그 까닭으로 실패한다(`v2/server.ts:177`).
  - 배치 규칙에 1.x를 이름으로 적은 것이 둘 남는다 — 버전 폴더의 입구로 허용한 `config.ts`, 에이전트 호스트의 SQLite 예외(`infra/db/file-database.ts`)다. 0340의 보호 시험이 잠갔다. SQLite를 여는 파일은 규칙 (k)가 데이터 호스트의 하나로 막는다.
  - 1.x의 원문 사본(`docs/spec/opencode/`)은 지우지 않는다. 1.x의 것이라고 적었다.
  - 되돌리는 장치는 없다. 1.x로 도는 앱으로 되돌리는 방법과 잃는 것은 릴리스 가이드에 적었다.
- 열린 입력 집합을 판정하는 산출물은 없다. CLI의 판정은 0370의 것이고 모르는 버전은 거절한다.
- 같은 규칙이 두 자리에 있는 것은 없다. 스킬 폴더는 스킬 화면과 2.x의 목록이 `openCodeSkillDirectories` 하나를 쓴다.
- 선택적 필드의 뜻: `message`가 없으면 까닭만 보인다(Claude가 그렇다). `restartRevision`이 없으면 앱의 MCP 판으로 다시 연다(Claude가 그렇다).
- 시간·부하에 기대는 시험: 없다. 두 호스트의 시험은 이벤트를 기다린다.

## 11. 구현 설계

규범은 §3 · §5 · §7 · §10이다. [`prototype.patch`](prototype.patch)와 [`removed-files.txt`](removed-files.txt)는 그것을 지키는 한 벌이다. 지우는 파일 132개는 목록에만 있고, 보호 사본은 들어 있지 않다.

```bash
# 0370 ~ 0375 · 0378의 구현 위에서(저장소 루트)
git apply docs/handoff/0377-opencode-v2-switch/prototype.patch
xargs git rm -q < docs/handoff/0377-opencode-v2-switch/removed-files.txt
```

앞의 구현이 참조 구현과 다르면 어긋날 수 있다. 그 부분은 앞의 구현을 기준으로 손으로 맞추고 구현 보고에 적는다.

0376을 아직 넣지 않았으면 `git apply --reject`로 붙인다. 세 자리가 `.rej`로 남고, 손으로 옮긴다 — `ui-thread-rules.mjs`의 1.x 시험 등록 하나 지우기 · `docs/arch/backend/adapters.md` §1.3의 OpenCode 문단 둘 · `docs/decisions/README.md`의 032 행이다.

| 변경/신규 파일(`app/src/` 아래) | 책임 | 변경 내용 | 테스트 seam |
|---|---|---|---|
| `agent/adapters/opencode/{index,implementation}.ts` · `v2/index.ts` | 조립점 · 중립 계약 | 2.x를 고른다. 1.x만 쓰던 칸을 지운다 | IT-01 |
| `agent/adapters/opencode/v2/adapter.ts` | 어댑터 | `restartRevision` | 두 호스트 · `managed-mcp-revision.test.ts` |
| `agent/adapters/opencode/v2/session.ts` | 채널 | 멈춘 답변의 조각 | 0371의 가짜 서버 |
| `agent/adapters/common/registry.ts` · `shared/ipc.ts` · `node/adapters/common/types.ts` | 가용성 | `message` · 다시 확인 | 가짜 어댑터 |
| `renderer/…/HarnessUnavailableNotice.tsx` | 안내 | 할 일과 명령 | 글로 그린다 |
| `agent/app/agent-host/bootstrap.ts` · `agent/app/harnesses/opencode/{module,global-watch,mcp-reconcile}.ts` · `agent/app/project-resource-sync.ts` · `node/adapters/common/project-resources.ts` | 배선 | 1.x의 캐시 비우기 · 활동 알리기 · DB 열기를 뺀다 | 기존 자리 |
| `node/adapters/opencode/{config,settings,skill-sources,jsonc}.ts` | 데이터 호스트가 쓰는 설정 · 스킬 폴더 | `v1/`에서 한 단계 위로. `jsonc.ts`는 1.x의 파서에서 읽는 함수만 | 순수(임시 폴더) |
| `data/app/skill-catalog.ts` | 스킬 목록 | 1.x 플러그인의 뿌리를 뺀다 | 임시 폴더 |
| `data/infra/db/file-database.ts` · `agent/infra/config/fingerprint-watch.ts` · `agent/adapters/common/plugin-description.ts` | 자리만 바뀜 | `node/`에서 쓰는 호스트로 | — |
| `renderer/…/engine/harnesses/opencode/{configuration,customProvider,index}.ts` | 엔진 폼 | 폴더에서 `v1`을 뺀다. 내용은 그대로 | — |
| `app/package.json` · `package-lock.json` · `electron.vite.config.ts` | 의존성 | `@opencode-ai/sdk`를 뺀다 | IT-01 |
| `app/scripts/{ui-thread-rules,harness-boundary,check-test-budgets}.mjs` · `eslint.config.mjs` | 규칙 | `staged`와 1.x의 등록을 지우고 버전 폴더의 자리로 | 0340 · 0370의 시험 |
| `app/scripts/smoke-extension-restart.mjs` · `transcript-layout/{accepted-failures,opencode-model}.mjs` | 실기 도구 | 2.x의 API로 | 손으로 돌림 |

### 테스트 가능성

- 바꿔 끼우는 자리: 가용성은 어댑터를, 안내는 상태 값을, 스킬 폴더는 홈과 환경 변수를 받는다. 모두 기존 자리다.
- 두 호스트의 시험은 `smoke-host-pair.mjs`(0358)로 번들을 띄운다. 셸이 하는 일(승인 · 창의 채널)은 fixture가 대신한다.
- 순서를 관측할 지점: 모의 모델이 답을 붙잡아 두고(`hold`), 백그라운드 명령은 파일이 생길 때까지 돈다. 시험이 둘을 놓는 때를 정한다.
- 멈추는 시험은 앱이 그 명령을 안 뒤에 멈춘다(`chatBackgroundState`). 앱은 기록을 저장한 뒤에야 명령이 도는 것을 안다.
  - 그 전에 멈추면 앱이 대화까지 끝내고, 이어서 보낸 질문은 대기열에 남는다. 2.x 전부터 있던 공통 코드의 결함이다(INDEX 후보 0367 ②). 이 handoff는 고치지 않는다.
- 구현자 주의
  - 두 호스트의 시험은 데이터 호스트가 DB를 연다. `better-sqlite3`가 Node의 것이어야 한다 — `node scripts/ensure-sqlite-abi.mjs node`.
  - T1만 끝낸 상태에서는 1.x의 폴더가 남아 `check-ui-thread.mjs`가 실패한다. 그 검사는 T2에 있다.
  - 핵심 자리의 oracle은 시험 파일을 통째로 돌린다. 시험 이름에 기대지 않는다.

## 12. End-to-end 영향

### producer → consumer

```text
v2/cli.ts {usable, reason, message} → registry → oo:harness:availability ─→ 창의 상태 ─→ 안내
서버의 이벤트(멈춘 뒤) → v2/session.ts ─×(조각)  ─→(맺은 본문) → 발행기 → 저장
```

- producer 기준: `message`는 쓸 수 없을 때만 있다. 쓸 수 있으면 싣지 않는다.
- consumer 파생 규칙: 안내는 까닭을 화면의 언어로, `message`를 그대로 보인다. 백틱 사이의 글은 코드로 보인다.
- 파생 가능한 합성값이 정본을 우회하지 않는가: 화면은 `message`를 읽어 판단하지 않는다. 쓸 수 있는지는 `usable`이다.

### 부팅/등록/초기화 변경 시 기존 소비처

| 기존 소비처 | 값 증가/변경 시 영향 | 회귀 AC |
|---|---|---|
| `HarnessAvailability`를 받는 화면 — 대화 · 설정 · 엔진 | 칸이 하나 는다. 읽는 곳은 안내 하나다 | AC9 · VP-05 |
| 창에 돌아올 때의 다시 확인 | Claude도 `unsupported` · `incomplete`면 실행 파일이 바뀌었는지 본다. 쓸 수 있으면 보지 않는다 | VP-04 |
| `plugin:opencode` 묶음의 스킬 | 목록에서 없어진다. 이름표는 남겨 두어 저장된 선택을 읽어도 실패하지 않는다 | AC8 |
| 배선 시험이 쓰던 1.x의 서버 흉내 | 2.x의 가짜 서버로 바꾼다 | VP-04 · 전체 시험 |
| `src/node/infra/db/file-database.ts`를 가져오던 곳(데이터 호스트 둘) | 경로만 바뀐다 | 전체 시험 |

## 13. Lifecycle / 오류 / 정리

- 생성/시작: 앱을 켜면 CLI만 판정한다. 서버는 목록이나 질문이 처음 필요할 때 뜬다(0370).
- 다음 전이: 쓸 수 없다가 쓸 수 있게 되면 셸이 창에 알리고, 안내 자리에 입력란이 나온다.
- 취소/중단: 앱이 먼저 메시지를 닫고 서버를 멈춘다. 그 뒤에 서버가 맺은 본문은 저장본을 맞추는 데 쓴다. 다시 열면 한 번만 보인다(ST-01).
- 종료/quit/crash: 대화를 먼저 끝내고 서버를 닫는다(0370 · 0371). 1.x의 서버를 정리하던 코드는 없어진다.
- retry/timeout/partial failure: 다시 확인하다 실패하면 앞의 안내가 그대로 남는다. 함께 부른 확인은 하나로 합친다(지금과 같다).
- cleanup/rollback: 1.x의 어댑터는 앱 데이터 폴더에 파일을 남기지 않았다. 지울 것이 없다.
- **다중 저장소 쓰기**: 없다.

## 14. 성능 / 상한 / 최적화

| 대상 | 상한 |
|---|---|
| 창에 돌아올 때 | 쓸 수 없는 하네스마다 파일 정보를 한 번 읽는다. 바뀌었을 때만 `--version`을 부른다 |
| 안내의 글 | 할 일은 한두 문장이다. 줄바꿈으로 좁은 창에서도 다 보인다 |
| 1.x의 대화가 많은 PC의 첫 질문 | OpenCode가 옮기는 동안 기다린다. 30초를 넘기면 보내지 않고 그렇다고 알린다(0373 D-404) |
| 코드의 양 | 생산 코드가 6,577줄 줄고 86줄 는다 |

## 15. 외부 구현 포트 / 문서 계약 (해당 시)

해당 없음. 창이 받는 `HarnessAvailability`에 선택적인 칸(`message`)이 하나 는다. `docs/IPC_CONTRACT.md`에 함께 적었다.

## 16. 기존 결정·규칙과의 관계

0262 ~ 0348과 ADR-017 · 021 · 024 · 025에서 바뀌는 결정 열다섯은 ADR-032의 "바뀐 앞 결정" 표에 적었다(0369 §16을 옮기고 하위 plan이 고친 것을 맞췄다). 아래는 이 handoff에서 처음 닿는 것이다.

| 기존 결정/규칙 | 출처 | 본문에서 건드리는 문장 | 결과 |
|---|---|---|---|
| 앱으로 돌아왔을 때 `missing` · `failed`만 다시 확인한다 | 0292 D-015 · 0370 D-104 | D-803 | 넓힌다. 사용자가 고른 결정이 아니고, 확인은 파일 정보 한 번이다 |
| 아무도 부르지 않는 코드를 두지 않는다 — 배치 규칙 (m) | 0340 | D-801 | 유지 — 예외(`staged`)가 0이 된다 |
| SQLite를 여는 파일은 둘뿐이다 — 배치 규칙 (k) | 0340 | D-807 | 유지 — 하나의 자리가 데이터 호스트로 바뀐다 |
| 버전 폴더의 입구 · 에이전트 호스트의 SQLite 예외 | 0340 보호 시험 | D-809 | 유지 |
| 앱의 MCP를 실제 CLI로 본다 | 0339 R1 | AC6 | 같은 것을 2.x로 본다 |
| ADR은 고쳐 쓰지 않는다 | `docs/decisions/README.md` | §18 | 유지 — 바뀐 ADR 여섯의 머리에 표시만 하고 032를 새로 쓴다. 0369 §16의 "ADR-010의 문구를 고친다"도 이렇게 한다 |

## 17. 리스크 / 트레이드오프

| 리스크 | 완화/결정 |
|---|---|
| 실제 모델 · 사내 게이트웨이 · 실제 1.x 대화에서 다르게 돈다 | 배포 전 실기 일곱이 본다. 마치기 전에는 태그를 push하지 않는다 |
| 배포한 뒤 1.x로 되돌리면 이어 쓴 내용이 사라진다 | 릴리스 노트가 DB를 복사해 두라고 한다. 되돌리기보다 고친 버전을 먼저 낸다 |
| 1.x의 시험이 보던 것을 잃는다 | §18의 표가 하나씩 대신하는 시험을 적었다 |
| 앞의 구현이 참조 구현과 달라 패치가 어긋난다 | 계약은 §10과 보호 시험이다. 패치는 본보기다 |
| CLI의 새 버전이 동작을 바꾼다 | 앱은 고정 버전으로 시험한다. 배포할 때 최신 CLI로 한 번 더 돌린다(§9) |

- 되돌리기 어려운 결정: 배포 자체다(0369 §17). 이 handoff의 커밋은 되돌릴 수 있다.
- 신규 의존성: 없음. 하나를 뺀다.

## 18. 영향 받는 파일 / 문서

- 생산 — 고친 파일 22 · 새 파일 1(`jsonc.ts`) · 옮긴 파일 7 · 지운 파일 43. 의존성 2 · 규칙과 설정 5 · 실기와 측정 도구 7(고친 것 5 · 지운 것 2).
- 시험 — 지운 파일 87 · 옮긴 파일 5 · 고친 파일 49(앞 handoff의 보호 사본 여섯 포함) · 새 UT 1 · 새 fixture 1 · 새 보호 사본 9.
- CI 1 — `.github/workflows/opencode-2x-windows.yml`이 두 호스트의 시험을 위해 `better-sqlite3`를 Node의 것으로 맞춘다. 설계 턴이 만든 `opencode-2x-reference.yml`은 구현 턴이 지운다.

### 문서(패치에 들어 있다)

| 문서 | 바뀌는 것 |
|---|---|
| 새 `decisions/032-opencode-2x.md` · `decisions/README.md` | 2.x만 지원하고 서버의 API만 쓴다. 바뀐 앞 결정 열다섯 |
| `decisions/{010,017,019,021,024,025}-*.md` | 머리에 어느 결정이 바뀌었는지 표시 |
| `arch/backend/{adapters,security,persistence,overview,background-tasks,standardization,runtime-ipc,provider-runtime}.md` · `arch/execution-model.md` · `arch/frontend/{layers,rendering}.md` | 2.x의 서버 · 승인 · 코드 실행 · 이력 · 자리 |
| `opencode-sdk-spec.md` | 2.x의 API 해설로 다시 씀 |
| `spec/opencode/INDEX.md` · `spec/AGENTS.md` | 1.x의 원문이라고 밝힘 |
| `IPC_CONTRACT.md` · `TRD.md` · `GLOSSARY.md` · `ARCHITECTURE.md` · `INDEX.md` | `message` 칸 · 의존성 · 용어 · 자리 |
| `guides/release-operations.md` | "OpenCode 2.x로 바꾼 버전" — 실기 목록과 릴리스 노트. 되돌리기 전에 DB 복사 |
| `guides/closed-network-extensions.md` | 2.x의 설정 형식 |
| `app/AGENTS.md` · `app/src/AGENTS.md` · `app/src/{agent,data,node}/AGENTS.md` | SDK 이름 · 자리 · SQLite의 주인 |

ADR-009는 고치지 않는다. 원본이 지워진 대화를 잇는 규칙은 그대로이고, 까닭 하나만 ADR-032에 적었다.

### 지운 보호 사본과 대신하는 시험

원본은 각 handoff에 그대로 있다. 그 handoff는 모두 끝났다. `v1/`은 `src/agent/adapters/opencode/v1/`이다.

| 지운 보호 사본(18) | 가진 gate | 보던 것 | 대신하는 시험 |
|---|---|---|---|
| `v1/channel.acp-connection` · `channel.acp-run` | 0364 ~ 0366 | 연결 · 실행의 끝 · 멈춘 뒤의 요청 | 0371 `channel.contract` · `opencode-v2-runtime.contract` |
| `v1/channel.acp-content` · `acp-fact-carrier` | 0351 · 0362 · 0365 · 0366 | 글과 도구의 차례 · 실패의 분류 | 0371 `opencode-v2-port.cli` · UT `events` · `errors` |
| `v1/channel.acp-requests` | 0355 · 0365 · 0366 | 승인과 질문의 요청과 답 | 0371 `opencode-v2-permission.cli` · `opencode-v2-port.cli` |
| `v1/channel.acp-config` · `channel.acp-config-defaults` | 0352 · 0365 · 0366 | 모델 · 에이전트 · 변형을 바꾸고 되돌리기 | 0371 `channel.contract` · UT `channel` |
| `v1/channel.acp-background` · `channel.acp-cancel` · `channel.background-facts` · `adapter.background-facts` | 0356 · 0357 · 0363 · 0365 · 0366 | 백그라운드 작업을 알리고 멈추기 | 0371 `opencode-v2-subtask.cli` · UT `background` · 0374 `opencode-v2-panel.cli` |
| `v1/acp-signals.recorded` | 0348 · 0366 | 1.19.0에서 기록한 이벤트 | 없앤다. 2.x는 실제 CLI로 본다 |
| `scripts/e2e/opencode-acp-port.cli` · `opencode-acp-content.cli` | 0348 · 0351 | 실제 1.x CLI의 대화 | 0371 `opencode-v2-port.cli` · 0374 `opencode-v2-screen.cli` |
| `scripts/policy/opencode-acp-port-docs` | 0348 | 문서가 1.x의 파일을 가리킴 | 없앤다. 문서가 2.x의 자리를 가리키고 링크는 `check-doc-inventory.mjs`가 본다 |
| `chat-turn/opencode-acp-prompt` · `opencode-insertion-confirm` | 0353 · 0354 · 0364 · 0366 | 입력을 한 번만 넣고 확인하기 | 0371 `channel.contract`("넘긴 입력의 결말") · `opencode-v2-runtime.contract` |
| `scripts/e2e/managed-mcp.cli` | 0339 | 내장 도구와 앱에 더한 MCP | 이 handoff의 AT-02 |

- 보호 시험이 아닌 1.x의 채팅 시험 둘도 지웠다. `opencode-continuation`은 0371의 `opencode-v2-runtime.contract` · `channel.contract` · UT `session`과 이 handoff의 ST-01이 대신한다. `opencode-runtime`은 앞의 둘과 UT `wait-phase`가 대신한다.
- 0331 · 0339 ~ 0341 · 0344 · 0348 · 0351 ~ 0360 · 0362 ~ 0366의 gate에는 지운 시험을 부르는 pair가 있다. 전환한 뒤에는 그 pair를 다시 돌릴 수 없다.

### 보드에 사람 확인으로 남은 OpenCode의 항목

지금 INDEX에는 1.x로 구현하고 사람의 확인만 남은 handoff가 있다. 전환하면 1.x로는 볼 수 없다.

| 남은 확인 | 전환한 뒤 |
|---|---|
| 0275 AC12 · AC21과 0289 AC22 · AC33 — 1.x 서버를 나눠 쓰고 유지하는 것 | 없앤다. 볼 코드가 없다. 2.x의 것은 0370의 `opencode-v2-server.cli`와 UT `folders.lifecycle`이 본다 |
| 0360 §19-G — 1.x CLI 통합 | 없앤다. 0374의 `opencode-v2-screen.cli`가 대신한다 |
| 0291 AC24(배포가 채운 연결) · 0296 AC15(기다리는 단계의 글) | 배포 전 실기의 셋째 항목에서 2.x로 본다 |
| 0263 VP7-V(패널의 모습) · 0268 AC4(Windows 토스트) · 0295(포크 CI) · 0299 AC14(알림의 깜빡임) · 0333 AC8(설치본) | 그대로 남는다. OpenCode 쪽은 2.x로 본다 |

구현 턴이 INDEX의 그 행들을 이 표대로 고친다.

### 2.x로 옮긴 시험

`src/agent/app/opencode-fakes.testfixture.ts` 하나가 가짜 서버 · 가짜 MCP 서버 · 2.x의 어댑터를 묶어 준다.

- 채팅 — `chat-turn/{resolve-turn.runtime-catalog,execution-config,returned-input,context-usage,managed-mcp-revision}`
- 창의 요청 — `handlers/{misc.runtime-catalog,engine.ipc,engine.opencode.integration,managed-mcp-resources}`
- 목록과 설정 — `composer-catalog` · `composer-preparation-service` · `opencode-connection-deployment` · `native-config-boundaries` · `project-resource-sync` · `harnesses/registry.preferences` · `harnesses/opencode/{global-watch,mcp-reconcile}`

### 앞 handoff의 보호 시험 원본을 고친 것

계약은 모두 그대로다. 위의 넷은 이미 구현된 것이라 원본과 사본을 이 설계 커밋에서 함께 고쳤고, 지금 코드에서도 통과한다. 아래 둘은 구현 전이라 원본만 고쳤다.

| 원본 | 고친 것 | 까닭 |
|---|---|---|
| 0367 `send-progress.testfixture.ts` | OpenCode 어댑터를 앱의 조립점에서 만든다. 1.x의 서버 흉내를 뺀다 | 1.x의 클래스를 직접 만들었다 |
| 0365 `acp-only-output.test.ts` · 0366 `acp-sdk-connect.test.ts` | 훑는 파일 목록의 실기 도구 이름 하나(`smoke-opencode-retention.mjs` → `smoke-extension-restart.mjs`) | 앞의 도구를 지웠다 |
| 0371 `channel.contract.test.ts` | "빼라고 하는 사이에…"가 멈춘 뒤의 조각이 와도 안 와도 통과한다 | D-805. 조각을 보내는 0371의 지금 구현에서도 통과한다 |
| 0372 `opencode-v2-catalog-wiring.contract.test.ts` | 1.x에만 있던 함수의 가짜를 값으로 적는다 | 조립점에서 그 이름이 없어진다 |
| 0374 `opencode-v2-screen.testfixture.ts` | 시각을 지울 때 '12월 30일'도 지운다 | 기록한 날이 지나면 시각이 날짜로 보인다(C-58) |

그 원본을 부르는 앞 게이트를 각자의 참조 구현까지 붙인 트리에서 다시 돌렸고 모두 PASS했다 — 0371 281초 · 0372 246초(Windows 344초) · 0374 174초(Windows 265초).

## 19. 게이트와 시간 분배

### 시간 분배 (이 PC에서 측정)

| 작업 | pair 시험(실행 시간) | 핵심 자리 × 항 변이 수 × oracle 시간 · 등록 변이 | 합 | 예산 |
|---|---|---|---|---|
| T1 — 조립점과 배선을 2.x로 · 멈춘 답변 · 안내 · 스킬 목록 | VP-04 7.2 s · VP-05 5.4 s | C1: 4 = 7.4 s · C2: 5 = 2.7 s · C3: 1 = 0.6 s · C4: 2 = 1.6 s · C5: 2 = 1.5 s · C6: 4 = 2.3 s · M1 0.9 s | 35 s | 150 s |
| T2 — 1.x 코드와 등록과 시험을 지움 · 문서 | VP-03 24.2 s | — | 24 s | 90 s |
| T3 — 실제 CLI와 설치본 번들 · 앞 handoff의 회귀 | VP-02 36.6 s · VP-01 18.0 s · VP-06 15.3 s | — | 70 s | 330 s |

- 측정 방법: 참조 구현을 붙인 트리에서 전체 게이트를 돌렸다 — PASS, 131초(표의 합 129초 + oracle의 기준 실행 5번 5.6초는 T1에 넣었다).
- GitHub Windows 러너: 같은 게이트를 돌렸다 — PASS, 237초. 보호 40/40 · pair 6/6 · red 19 · green 0 · SKIP 0([실행 52905630337](https://github.com/muzaby/orca-skin/actions/runs/52905630337)). 같은 실행에서 실제 CLI 시험 215건과 앱 전체 시험 15,409건도 통과했고, 두 호스트를 빌드해 띄웠다.
- 0378의 참조 구현 위로 옮긴 뒤 다시 돌렸다(2026-12-31) — PASS, 131초. 보호 42/42 · pair 6/6 · red 19 · green 0 · SKIP 0. GitHub Windows 러너도 PASS, 264초([실행 52993601805](https://github.com/muzaby/orca-skin/actions/runs/52993601805)).
- 0378의 정정(ΔV2) 위로 옮긴 뒤 다시 돌렸다(2027-01-01) — PASS, 121초. 보호 45/45 · pair 6/6 · red 19 · green 0 · SKIP 0. GitHub Windows 러너도 PASS, 205초([실행 53123043586](https://github.com/muzaby/orca-skin/actions/runs/53123043586)).
- 0378의 정정(ΔV3) 위로 옮긴 뒤 다시 돌렸다(2027-01-01, Linux) — PASS, 189초. 보호 45/45 · pair 6/6 · red 19 · green 0 · SKIP 0. 다른 게이트와 함께 돌린 시간이라 혼자 돌릴 때보다 길고, 이 PC는 앞줄의 값을 잰 PC보다 느리다(0378 plan §19). GitHub Windows 러너에서는 돌리지 않았다.
- 0372의 정정(ΔV1) 위로 옮긴 뒤 다시 돌렸다(2027-01-02, Linux) — PASS, 176초. 보호 45/45 · pair 6/6 · red 19 · green 0 · SKIP 0. 게이트 둘을 함께 돌린 시간이다. GitHub Windows 러너에서는 돌리지 않았다.
  - 같은 실행의 실제 CLI 시험에서 ST-01 하나가 시간을 넘겼다. 명령이 막 시작했을 때 멈춘 것이 까닭이라 시험을 고쳤다(§11 테스트 가능성). 요청과 이벤트에 무작위 지연을 넣으면 고치기 전에는 140번 중 3번, 고친 뒤에는 120번 중 0번 실패한다. 0378의 정정 탓이 아니다 — 정정하기 전의 트리에서도 120번 중 4번 같은 일이 일어났다.
  - 고친 시험으로 GitHub Windows 러너에서 다시 돌렸다 — 게이트 PASS, 220초. 실제 CLI 시험 237건과 앱 전체 시험 15,576건도 통과했다([실행 53131063619](https://github.com/muzaby/orca-skin/actions/runs/53131063619)).
- 부하를 걸어 그 시험만 되풀이하면(Windows 러너 셋, 6벌씩) 드물게 실패한다. **둘 다 까닭을 확인하지 못했다.**
  - 시험을 돌리던 프로세스가 갑자기 끝난다 — 432번 중 2번([실행 53135081460](https://github.com/muzaby/orca-skin/actions/runs/53135081460)), 다음 실행에서는 440번 중 0번. vitest는 종료 코드를 남기지 않는다. 두 호스트만 켰다 끄는 것은 Windows에서 2,522번 해도 멀쩡하다.
    - 그다음 실행에서는 385번 중 1번([실행 53146107907](https://github.com/muzaby/orca-skin/actions/runs/53146107907)). 시험 둘이 통과한 약 1초 뒤 종료 코드 0xC0000005로 끝났다.
  - 시간을 넘긴다 — 440번 중 2번([실행 53138431296](https://github.com/muzaby/orca-skin/actions/runs/53138431296)). 다음 실행의 385번에서는 나오지 않았고 0378의 5초 상한에 걸린 요청도 없었다([0378 §17](../0378-opencode-v2-instructions/plan.md)).
- 사용자 PC: 앞 handoff들의 게이트는 이 PC의 1.04 ~ 2.1배였다(0371 §19). 2.1배여도 약 275초로 예산 안이다.
- 작업별 예산: 작업 하나만 따로 돌린 시간의 2.1배보다 넉넉하게 잡았다.
- 예산 밖의 준비: 첫 실행은 CLI 두 버전을 받는다. 게이트 전에 `node scripts/opencode-cli.mjs`로 받아 두고 `node scripts/ensure-sqlite-abi.mjs node`를 돌린다.
- 줄인 방법: 앞 handoff의 실제 CLI 시험은 앱에 이은 뒤 달라질 수 있는 셋(`port` · `screen` · `code-screen`)만 게이트에 두었다. 나머지는 구현 마지막에 한 번 돌린다(아래).
- 넘치면: VP-06을 CI의 Windows workflow로 옮긴다. 시험이나 핵심 자리를 없애지 않는다.
- 결과 파일은 설계 커밋에 넣지 않는다 — 구현 게이트가 정본이다.

### gate.json

[`gate.json`](gate.json)이 정본이다 — `base` `26bacca0` · 보호 45(새 9 + 앞 handoff 36) · pair 6 · 핵심 자리 6 · 등록 변이 1 · 동치 0 · 작업 3.

- 현재 코드에는 `skill-sources.ts`가 아직 `v1/` 아래에 있어 `--dry-run`이 핵심 자리를 다 찾지 못한다. 참조 구현을 붙인 트리에서 읽었다 — pair 6 · 핵심 자리 6 · 변이 19.
- 작업마다 `--task T1`처럼 따로 돌릴 수 있다. T1 → T2 → T3의 순서다.

### 그 밖의 gate

- 적용할 하위 가이드: `app/AGENTS.md §better-sqlite3 ABI · 제약 환경 게이트 가이드`. 게이트는 `node node_modules/vitest/vitest.mjs run` · `node --test` · `node scripts/opencode-cli.mjs` · 검사 스크립트만 쓴다.
- 구현 마지막에 한 번
  - `node scripts/opencode-cli.mjs scripts/e2e/opencode-v2-` — 0370 ~ 0375 · 0378의 실제 CLI 시험까지 전부.
  - 전체 시험 — `node node_modules/vitest/vitest.mjs run`과 `npm test`의 규칙 시험.
  - `node node_modules/electron-vite/bin/electron-vite.js build` 뒤 `node scripts/smoke-hosts.mjs out/main` · `node scripts/smoke-preload.mjs out/preload`.
  - `npm run lint && npm run typecheck` · `node scripts/check-product-naming.mjs`.
  - CI의 Windows workflow(`opencode-2x-windows.yml`)와 `ci.yml`.
- 사람 실기: 배포하기 전에 한다. 일곱 가지이고 `docs/guides/release-operations.md`의 "배포 전 실기"에 있다. 이 handoff의 PASS에는 들지 않는다.

## READY self-review

- [x] Decision Ledger가 0369 ~ 0375의 결정(번호 그대로)과 이번 결정 D-801 ~ D-809를 담았고, 조건절을 다르게 풀지 않았다.
- [x] Part I만 읽어도 완료 상태가 이해되고, 각 핵심 동작이 AC와 Technical Design에 연결된다.
- [x] AS-IS와 TO-BE가 같은 축으로 있고, Delta의 각 변경이 파일과 V에 추적된다.
- [x] 수치 · 전칭 표현 · 외부 규약 · 문서 앵커 · 기존 시험 인용을 실측했다. 재지 않은 것은 §6과 §10 선언 경계에 적었다.
- [x] AC 12건이 실행 가능한 동작 기준 · 시험 · 도달 경로를 가진다. 0369 §7의 조건 다섯이 모두 AC나 실기에 대응한다.
- [x] Baseline V의 노드 12개에 같은 레벨 pair가 있고, 앞 handoff의 노드는 `REGRESSION` pair 둘이 맡는다. INHERITED 노드는 없다.
- [x] **보호 시험 원본 9개가 `tests/`에 있고 현재 코드에서 실패한다**(설계 커밋에 사본 없음). 0370 ~ 0376의 참조 구현만 붙인 트리에서도 새 시험 11건 가운데 9건과 IT-01 셋이 실패한다(§7).
- [x] §10 census 넷이 미분류 0이고, 핵심 자리 6곳에 원문 인용과 좁은 oracle이 있고, 규칙 칸의 분기마다 UT 입력이 있다.
- [x] **시간 분배 합 129초 ≤ 600초**이고 `gate.mjs 0377 --dry-run`이 참조 구현을 붙인 트리에서 형식 오류 없이 읽는다.
- [x] 선언 경계는 잰 것과 재지 않은 것을 갈라 적었다. 열린 입력을 판정하는 산출물은 새로 만들지 않는다.
- [x] 공통 계약의 변경은 선택적인 칸 하나(`message`)다. 되돌리기 어려운 결정은 배포이고 사용자가 한다.
- [x] INDEX `## 새 handoff 후보`에서 겹치는 행을 정리했다(0364 plan §10 · 0365 D6 · D8 · D9). 새 후보 하나(엔진 폼의 가져오기)를 올렸다. 사람 실기로 미룬 순수 로직이 없다.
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
