# Plan — 0370-opencode-v2-server

> 절차 정본은 [`handoff-plan/SKILL.md`](../../../.agents/skills/handoff-plan/SKILL.md), 협업/상태 머신은 [`docs/handoff/AGENTS.md`](../AGENTS.md).
> **문서 순서가 계약이다: Part I Product & UX Contract → Part II Technical Design.**

## 메타

| 항목 | 값 |
|---|---|
| slug | `0370-opencode-v2-server` |
| 작성자 | Claude Code |
| 일자 | 2026-12-29 |
| 매핑 | [0369](../0369-opencode-v2-replacement/plan.md) §11의 순서 1 "서버". 다음은 '채널과 권한'이다 |
| 상태 | READY |
| V mode | `Baseline V` |
| 기준 V | `none` |
| 이번 V revision | `V1` |
| 유효 V | `V1` |
| gate | [`gate.json`](gate.json) · 보호 시험 [`tests/`](tests/) 7파일 + 0340 1파일 · 시간 예산 600초(사용자 PC) |
| 구현 주체 | **Claude** — 의존성 교체(비기능). 사용자가 바꿀 수 있다 |

# Part I — Product & UX Contract

## 1. Context / 목표

- 해결하려는 문제: 앱의 서버 코드는 OpenCode 1.x 전용이다. 띄우는 방법 · 주소를 아는 방법 · 계정 · 이벤트가 2.x와 모두 다르다(§8 표 A).
- 완료 후 달라지는 것: 2.x 서버를 띄우고, 남겨 두고, 닫는 모듈 `app/src/agent/adapters/opencode/v2/`가 생긴다. **앱은 '전환' handoff까지 지금의 1.x로 돈다 — 이 handoff만으로는 사용자가 보는 것이 바뀌지 않는다.**
- 성공을 사용자 관점에서 한 문장으로: 전환한 뒤에는 앱을 켜 둔 동안 OpenCode 서버가 한 번만 뜨고, 연결이 잠깐 끊겨도 답변이 빠지거나 겹치지 않으며, 앱을 끄면 남는 프로세스가 없다.

## 2. 사용자 의도 / 요구 출처

| 구분 | 내용 | 출처 |
|---|---|---|
| 명시 요구 | "opencode: 2.x 대체" · "첨부 md의 1단계까지만 적용이 목표" | 사용자 턴 1(2026-12-29) |
| 명시 요구 | "권장대로 진행하되 opencode 결함은 2.x업데이트 하면서 고칠 것이다." — 첫 하위 plan을 쓴다 | 사용자 턴 4 |
| 명시 요구 | 서버는 앱을 끝낼 때까지 켜 둔다 · 쉬는 폴더만 60초 뒤에 닫는다 · MCP에 수백 초를 쓰지 않는다 | 첨부 설계의 요구 16 · 17 · 18 |
| 추론 의도 | 서버 모듈을 먼저 만들고 앱에는 연결하지 않는다 — 추론 | 0369 §11의 순서. 지금 채널은 2.x 서버와 말이 통하지 않는다 |

## 3. Decision Ledger

D-001 ~ D-013은 0369 §3의 번호 그대로다. 이 handoff에 닿는 것만 옮겼다. D-101부터가 여기서 정한 것이다.

| ID | 결정 | 이유/조건 | 출처 | 상태 | 대체 관계 |
|---|---|---|---|---|---|
| D-001 | 2.x만 지원한다. 클라이언트는 `@opencode/client`를 정확한 버전으로 고정한다 | 요구 1·2·3 | 0369 D-001 | ACTIVE | — |
| D-004 | 서버는 앱을 끝낼 때까지 켜 두고, 쉬는 폴더만 60초 뒤에 닫는다. 서버 초기화를 세션마다 반복하지 않는다 | 요구 16·18 | 0369 D-004 | ACTIVE | 0289 D03 · D21의 90초 대체 |
| D-005 | MCP 연결에 수백 초를 쓰지 않는다. 연결은 2.x 서버에 맡기고 모두 합쳐 2초만 기다린다 | 요구 17 | 0369 D-005 | ACTIVE | — |
| D-008 | 권한 규칙이 터미널에 영향을 주지 않게 한다. OpenCode 플러그인을 두지 않는다 | 정책은 앱 데이터 폴더의 파일과 서버 프로세스의 환경 변수에만 둔다 | 0369 D-008 | ACTIVE | — |
| D-009 | OpenCode CLI와의 동시 운영은 고려하지 않는다 | 이미 떠 있는 서버를 찾거나 접속하지 않는다 | 0369 D-009 | ACTIVE | — |
| D-010 | 금지한 명령이 실행되는 결함은 2.x 교체에서 고친다 | 1.x 코드는 고치지 않는다 | 0369 D-010 | ACTIVE | — |
| D-011 | Windows 확인은 GitHub Actions의 Windows 러너로 한다 | 배포 타깃이 Windows다 | 0369 D-011 | ACTIVE | — |
| D-012 | 지원하는 가장 낮은 버전은 2.4.6이다 | 두 버전에서 실측 | 0369 D-012 | ACTIVE | — |
| D-101 | 새 모듈을 앱에 연결하지 않는다. 배치 규칙에 새 종류 `staged`(나중에 연결할 코드)로 등록하고, '전환'이 등록을 지운다 | 등록하지 않으면 `check-ui-thread`의 규칙 (m)이 "미도달"로 막는다 | 설계 · 0369 §11 | ACTIVE | 0340의 미도달 종류 둘에 하나를 더함 |
| D-102 | 기다리는 시간의 상한 — 서버 시작 15초 · 폴더 준비 30초 · 이벤트 연결의 침묵 45초 · 되살리기 30초 · 끝낼 때 1초 뒤 강제 종료 | 15초는 1.x와 같다. 45초는 서버가 보내는 연결 확인(15초)의 세 배다. 1초는 셸이 기다리는 3초 안에 마치는 값이다(§8 표 B) | 설계 · 실측 | ACTIVE | — |
| D-103 | 설정이 같은 대화는 서버 하나를 함께 쓴다. 설정이 바뀌면 새 서버를 띄우고, 엔진마다 마지막에 쓴 서버 하나만 쉬는 채로 남긴다 | D-004를 설정이 바뀔 때도 지킨다. 남기는 수를 정하지 않으면 설정을 바꿀 때마다 약 130 MB짜리 서버가 쌓인다 | 첨부 설계 · 실측 | ACTIVE | — |
| D-104 | 설치 스크립트가 돌지 않은 설치는 새 사유 `incomplete`로 알리고, 다시 설치하고 앱으로 돌아오면 다시 확인한다 | 첨부 설계가 이 사유를 요구한다. npm은 스크립트를 막아도 설치를 성공으로 끝낸다 | 첨부 설계 · 실측 | ACTIVE | 0292 D-015의 창 포커스 재확인에 사유 하나를 더함 |
| D-105 | Windows의 CLI 업데이트를 위한 하드 링크를 만들지 않는다 | 서버가 떠 있어도 업데이트가 된다(§8 표 B) | 실측 | ACTIVE | 첨부 설계의 "막히면" 조건이 생기지 않음 |

### 갱신 메모

- 이번 턴에서 새로 추가된 결정: D-101 ~ D-105. 0369의 결정 안에서 설계자가 정했다.
- 변경된 결정: 없음.
- 언급되지 않았지만 유지되는 결정: 0262 D-005(기존 OpenCode 프로세스를 다시 쓰거나 끝내지 않는다) · 0289 D03의 쉬는 폴더 4개 · 0292 D-015 · 0282 D-030(사용자의 설정 파일을 고치지 않는다).
- 보호 시험 하나를 0378이 고쳤다 — `server.lifecycle.test.ts`(원본과 사본을 함께). 파일을 쓰는 일을 `setImmediate` 2만 번까지만 기다려, 바쁜 PC에서 까닭 없이 실패했다. 이제 시간으로 4초까지 기다리고, 폴더를 지울 때 되풀이한다. 계약과 기대값은 그대로다(0378 plan §19).
- **`ACTIVE 결정 ↔ AC` 대조**: D-001 ↔ AC9 · AC15 / D-004 ↔ AC6 · AC7 · AC12 / D-005 ↔ AC8 / D-008 ↔ AC3 · AC4 / D-009 ↔ AC 없음(만들지 않는 것) / D-010 ↔ AC15 / D-011 ↔ §8 표 B / D-012 ↔ AC9 / D-101 ↔ AC15 / D-102 ↔ AC6 · AC11 · AC13 · AC14 / D-103 ↔ AC11 · AC12 / D-104 ↔ AC9 · AC10 / D-105 ↔ 만들지 않는 것 — **충돌 0**.

## 4. 요구 비판적 검토

| 질문 | 판단 | 근거 |
|---|---|---|
| 요구가 증상이 아니라 원인을 겨냥하는가 | 타당 — 서버의 띄우기 · 계정 · 이벤트가 새 계약이다 | §8 표 A |
| 이미 기존 코드가 충족하는가 | 아니오 — 1.x만 받고, 마지막 대화가 닫히면 서버를 끝낸다 | `v1/server.ts:18` · `:264-266` |
| 더 작은 해법이 있는가 | `v1/server.ts`를 고쳐 쓰는 안은 택하지 않는다 — 전환까지 앱이 그 파일로 돈다 | `adapters/opencode/index.ts:1` |
| 선행 자료의 주장을 코드와 대조했는가 | 했다. 고칠 것 넷(C-15 ~ C-18)을 더 찾았고, C-08은 필요 없어졌다 | §8 표 C |
| ACTIVE 결정·기존 채택 결정과 충돌하는가 | 없음 | §16 |

- 사용자에게 올릴 결정: 없음.
- 측정으로 닫은 사실: Windows에서 실행 파일 찾기 · 끝낸 뒤 남는 프로세스 · 한글 경로 · 폴더를 여는 시간 · 승인 정책 · 서버가 떠 있는 동안의 업데이트(§8 표 B).

## 5. 동작 / 사용자 흐름

```text
[첫 대화가 폴더를 염]
  → 실행 파일 판정 → 정책 파일 → 서버 시작(최대 15초) → 이벤트 연결 → 폴더 준비(최대 30초) → 질문을 보낼 수 있음
  ↘ 쓸 수 없는 CLI → 서버를 띄우지 않고 까닭과 할 일을 안내
  ↘ 시간을 넘김 · 실행하지 못함 → 서버를 닫고 까닭을 알림. 다음 시도가 새로 띄움
[대화가 모두 끝남] → 폴더는 60초 뒤에 닫음 · 서버는 남음
[앱을 끝냄] → stdin을 닫음 → 1초 뒤에도 남았으면 프로세스 트리를 끝냄
```

### 상태와 전이

"보이는 결과"는 전환 뒤의 것이다. 지금은 시험만 이 모듈을 부른다.

| 시작 상태/이벤트 | 시스템 동작 | 사용자에게 보이는 결과 |
|---|---|---|
| 쓸 수 없는 CLI | 서버를 띄우지 않는다 | 아래 표의 안내 |
| 같은 설정으로 대화 둘이 동시에 시작 | 서버 하나를 띄워 함께 기다린다 | 둘 다 시작한다 |
| 다른 설정의 대화를 시작 · 엔진 설정이나 CLI가 바뀜 | 새 서버를 띄운다. 앞 서버는 쓰던 대화가 끝나면 닫는다 | 하던 대화는 끊기지 않는다 |
| 이벤트 연결이 끊김 | 0.1초 뒤부터 다시 잇고, 이어지지 않으면 2초까지 늦춘다. 이어지면 빠진 본문을 서버에서 읽는다 | 답변이 이어진다. 놓친 본문은 0.5초마다 이어 보인다 |
| 30초 동안 이어지지 않음 · 서버가 스스로 끝남 | 서버를 닫고, 그 서버를 쓰던 대화에 알린다 | 대화가 실패를 보이고, 다음 질문은 새 서버에서 시작한다 |
| 폴더의 마지막 대화가 끝남 | 60초 뒤에 닫는다. 쉬는 폴더가 다섯이 되면 가장 오래 쉰 것부터 닫는다 | 다시 열 때 0.2~0.4초가 더 든다(Windows) |
| 서버가 폴더를 스스로 닫음 | 다음에 쓸 때 다시 준비한다 | 〃 |
| 앱을 끝냄 | 떠 있거나 뜨는 중인 서버를 모두 닫는다 | 남는 프로세스 0개 |

| 사유 | 조건 | 안내 |
|---|---|---|
| `missing` | PATH에 없음 | `npm i -g @opencode/cli`로 설치하거나 경로를 지정 |
| `missing` | 하네스 설정에 적은 경로가 틀림 | 적은 경로를 확인 |
| `unsupported` | 1.x | npm으로 설치했다면 `npm uninstall -g opencode-ai`를 먼저 하고 `npm i -g @opencode/cli` |
| `unsupported` | 2.4.5 이하 · 2.4.6의 시험판 | `opencode upgrade` |
| `unsupported` | 3.x 등 다른 주 버전 | 2.x를 설치 |
| `incomplete` | 설치 스크립트가 돌지 않아 실행 파일 자리에 안내문만 있음 | 설치 스크립트를 허용하고 다시 설치 |
| `failed` | 실행하지 못하거나 버전을 읽지 못함 | 하네스 설정의 실행 파일을 확인 |

### 파생 UX / 엣지케이스

- loading: 서버를 새로 띄우거나 뜨는 중인 서버를 기다릴 때 부르는 쪽에 알린다(`onStarting`). 1.x의 `serverStarting`과 같은 자리다.
- cancel: 폴더를 기다리던 대화를 그만두면 그 대화만 빠진다. 함께 기다리던 대화와 폴더 준비는 이어진다.
- retry: 시작하지 못한 서버와 준비하지 못한 폴더는 기억하지 않는다. 다음 시도가 처음부터 다시 한다.
- close / restart: 앱이 비정상 종료하면 stdin이 닫혀 서버도 끝난다(Windows 0.4~0.5초 뒤 0개).
- concurrency / multi-session: 같은 폴더의 대화는 폴더 하나를 함께 쓴다. 경로의 구분자가 달라도 같고, Windows에서는 대소문자가 달라도 같다.
- 오프라인/폐쇄망: 서버는 `127.0.0.1`에서만 듣는다. 앱은 CLI를 내려받지 않는다. 실제 CLI 시험만 npm에서 두 버전을 받는다.

## 6. 범위 / 비범위

- **범위**: `adapters/opencode/v2/`의 일곱 모듈(CLI 판정 · 서버 프로필과 정책 파일 · 클라이언트 · 서버 · 이벤트 연결 · 본문 잇기 · 폴더) · `incomplete` 사유와 화면 문구 · 클라이언트 의존성 · 배치와 import 규칙 · 실제 CLI 시험 도구와 Windows workflow · 관련 문서.
- **비범위**: 앱에 연결하기(전환) · 대화와 승인, 정책이 실제로 유효한지 확인하기, 도구 목록과 공통 지시문(채널과 권한) · 모델 목록과 `enabled_providers` · `limit`(목록과 MCP) · DB 경로(이력과 저장소) · 1.x 코드(D-010).

| 미룬 항목 | 나중에 하면 더 비싼가 | 처리 |
|---|---|---|
| 할 일(§5 표의 "안내")을 화면에 보이기 | 아니오 — 설치 상태에 칸 하나를 더하는 일이다 | 전환에서 한다. 지금 화면은 사유마다 한 문장만 보이고(`HarnessUnavailableNotice.tsx:21`) 설치 상태에 글을 담을 칸이 없다(`ipc.ts:828-834`) |
| `staged` 등록 일곱 줄 지우기 | 아니오 | 전환의 조건이다(0369 §7) |

## 7. Requirements / Acceptance — `R ↔ AT`

AT-01은 실제 CLI 2.4.6과 고정 버전(2.6.7)으로 각각 돈다. 모델은 시험 안의 가짜 끝점이고 홈 폴더는 시험마다 새로 만든다. 도달 경로는 전환이 이은 뒤의 것이다 — 지금은 시험이 진입점을 직접 부른다(D-101).

| R | AT / AC | 동작 기준 (Given / When / Then) | 보호 시험 원본 → 사본 | 프로덕션 도달 경로 |
|---|---|---|---|---|
| R-01 | AT-01 / AC1 | Given 모델이 시킨 명령과 MCP 2개(stdin이 닫혀도 스스로 끝나지 않고, 하나는 응답도 하지 않음)가 돈다. When 서버 관리자를 닫는다. Then **명령과 MCP가 도는 중에 닫아도 남은 프로세스가 0개다** | `tests/opencode-v2-server.cli.integration.test.ts` → `app/scripts/e2e/` | 셸의 `shutdown` → 에이전트 호스트 → 어댑터 종료 → `OpenCodeServers.close()` |
| 〃 | AT-01 · ST-01 / AC2 | 비밀번호 없는 요청은 401이다. 비밀번호는 명령줄 · 모델이 시킨 명령의 환경 변수 · 서버 로그 · 앱 로그에 없다. 서버는 이 PC(`127.0.0.1`)에서만 듣고, 다른 주소를 내면 쓰지 않는다 | 〃 · `tests/server.lifecycle.test.ts` | `launch` → 클라이언트의 모든 요청 |
| 〃 | AT-01 / AC3 | Given 저장소의 `opencode.json`이 `*`를 `allow`로 푼다. When 모델이 명령을 부른다. Then **받은 저장소의 설정이 승인을 풀어도 명령을 묻는다** — 허락하기 전에는 실행되지 않는다 | 〃 | 서버 프로필 → 정책 파일 → 서버의 정책 |
| 〃 | AT-01 / AC4 | **정책 파일은 서버보다 먼저 있고, 서버가 끝날 때까지 바뀌지 않는다** | 〃 | 〃 |
| 〃 | AT-01 · IT-01 / AC5 | When 답변을 받는 중에 연결을 두 번(잠깐 · 답변이 끝날 때까지) 끊는다. Then **답변 중에 이벤트 연결이 끊겼다 이어져도 본문이 빠지거나 겹치지 않는다**. 놓친 본문은 끝나기를 기다리지 않고 0.5초마다 이어 보인다 | 〃 · `tests/event-stream.contract.test.ts` | 서버 → `OpenCodeEventHub` → `OpenCodeTextFeed` → 채널 |
| 〃 | AT-01 · ST-02 / AC6 | **같은 폴더의 두 번째 대화는 다시 준비하지 않는다** — 서버에 보낸 요청 0회. 폴더가 30초 안에 열리지 않으면 까닭을 알린다 | 〃 · `tests/folders.lifecycle.test.ts` | 대화 → `OpenCodeFolders.acquire()` |
| 〃 | AT-01 · ST-02 / AC7 | **대화가 없는 폴더만 60초 뒤에 닫는다**. 쉬는 폴더는 모든 서버를 합쳐 4개다. 서버는 닫지 않는다 | 〃 | 대화 끝 → `release()` → 서버의 폴더 닫기 |
| 〃 | AT-01 / AC8 | MCP 10개 중 7개가 응답하지 않아도 첫 모델 호출이 정상일 때보다 5초 넘게 늦지 않다. 정상 MCP 3개의 도구가 보인다. 걸린 시간은 기록한다 | 〃 | 폴더 준비 → 첫 질문 |
| AR-02 | IT-02 / AC9 | **쓸 수 없는 CLI면 서버를 띄우지 않고 까닭과 할 일을 안내한다** — §5의 사유 표. 지원하는 가장 낮은 버전은 2.4.6이다 | `tests/cli.contract.test.ts` · 띄우지 않는 것은 `tests/server.lifecycle.test.ts` | 설정 · PATH → `judgeOpenCodeCli` → 설치 상태 → 화면. 할 일의 글은 전환이 화면에 잇는다(§6) |
| 〃 | IT-02 / AC10 | Given `incomplete`다. When **다시 설치하고 앱으로 돌아오면 다시 확인한다**. 화면은 한국어와 영어로 까닭과 '다시 확인'을 보인다 | 〃 · `tests/HarnessUnavailableNotice.incomplete.test.ts` | 창 포커스 → `AdapterRegistry.focusRecheck()` |
| SD-01 | ST-01 / AC11 | **같은 설정으로 동시에 부르면 서버는 하나다**. 15초 안에 준비되지 않으면 닫고 까닭을 알리며, 다음 시도가 새로 띄운다 | `tests/server.lifecycle.test.ts` | 대화 → `OpenCodeServers.acquire()` |
| 〃 | ST-01 / AC12 | **대화가 모두 끝나도 앱을 끝낼 때까지 남는다**. **엔진 설정이 바뀌면 새 대화는 새 서버에서 시작한다** — 앞 서버는 쓰던 대화가 끝나면 닫히고 다른 엔진의 서버는 남는다 | 〃 | 〃 · 설정 변경 → `retireAll()` |
| 〃 | ST-01 / AC13 | **앱을 끝내면 3초 안에 모두 끝난다** — 끝나지 않는 서버는 프로세스 트리를 끝낸다. 뜨는 중이던 서버도 남지 않는다 | 〃 | AC1과 같다 |
| AR-01 | IT-01 · ST-01 / AC14 | **연결을 30초 동안 되살리지 못하면 서버를 닫고 대화에 알린다**. 서버가 스스로 끝나도 알린다. 45초 동안 아무것도 오지 않으면 끊긴 것으로 보고 새로 잇는다 | `tests/event-stream.contract.test.ts` · `tests/server.lifecycle.test.ts` | `OpenCodeEventHub` → `lost` → 서버 닫기 → 대화의 `signal` |
| AR-03 | IT-03 / AC15 | 지금 앱은 그대로 1.x로 돈다 — 2.x 모듈은 `staged`로만 등록돼 있다. OpenCode 패키지는 자기 버전 폴더에서만, 프로세스 띄우기는 `server.ts`에서만 한다. 클라이언트는 정확한 버전의 `devDependencies`다 | `tests/opencode-v2-boundary.test.mjs` · 0340 `tests/execution-layout.test.mjs` | `check-ui-thread` · eslint |
| MD-01 | VP-07 / AC3 · AC4 · AC12 | 정책 세 줄 · 주입 설정 · 환경 변수 · 서버를 가르는 값 | UT(구현자) | `openCodeServerProfile` |
| MD-02 | VP-08 / AC10 | 버전은 실행 파일이 바뀔 때만 다시 읽는다. 확인하지 못한 결과는 기억하지 않는다 | UT(구현자) | `OpenCodeServers.cli()` |
| MD-03 | VP-09 / AC5 | 서버에서 읽은 본문이 이미 보인 것과 이어지지 않으면 내용 없이 경고만 남긴다 | UT(구현자) | `OpenCodeTextFeed` |

### AC 검증 주의사항

- 기존 시험 재사용: `app/src/agent/adapters/common/registry.availability.test.ts`가 다시 확인하는 조건을 갖고 있다. C7의 oracle이 함께 돌린다.
- 보호 시험이 현재 코드에서 실패함: 사본 자리에 복사해 돌렸다 — vitest 6파일 모두 실패(다섯은 모듈 없음, 화면 문구 시험은 '설치가 끝나지 않았습니다'가 없음), `node --test` 3건 모두 실패. 사본은 지웠다. 0340 시험은 넓힌 표로 현재 코드에서도 통과한다(7/7).
- **AT-01은 CLI를 넘겨받아야 돈다.** `node scripts/opencode-cli.mjs <시험 파일>`이 두 버전을 준비해 넘긴다. vitest로 바로 돌리면 건너뛰므로 통과로 세지 않는다.
- 시간 기준: 실제 시간으로 판정하는 것은 AC8의 5초뿐이다. 서버의 대기 2초에 두 번 재는 오차 3초를 더했다. 나머지 시간 계약은 가짜 시계로 본다(ST-01 · ST-02 · IT-01). AC8이 적는 시간은 `--reporter=default`를 붙여야 보일 수 있다 — 이 컨테이너에서 그랬다.
- 사람 실기: 없음 — 전환 전까지 앱에서 볼 것이 없다.

## 7-A. V / Trace Matrix

- V mode 판정: Baseline V — 2.x 서버의 V는 처음이다. 앞 handoff의 규칙을 바꾸는 노드는 CHANGED로 적고 기준선을 단다.
- 기준 V 상속 근거: 0292의 설치 상태 · 0340의 배치 규칙. 모두 @`fd126d78`.
- `SUPERSEDED`로 분해한 pair: 해당 없음.

### Node registry

| Node | 레벨 | 계약 / 본문 절 | provenance | 기준선 출처 / 대체 node |
|---|---|---|---|---|
| R-01 | R | 실제 CLI로 띄운 서버의 결과(AC1 ~ AC8) | NEW | — |
| SD-01 | SD | 서버의 시작 · 공유 · 남기기 · 끝내기(AC2 · AC11 ~ AC14) | NEW | — |
| SD-02 | SD | 폴더의 준비 · 쉬기 · 닫기(AC6 · AC7) | NEW | — |
| AR-01 | AR | 서버의 이벤트 연결 ↔ 듣는 쪽(AC5 · AC14) | NEW | — |
| AR-02 | AR | CLI 판정 → 사유 → 설치 상태 → 화면(AC9 · AC10) | CHANGED | 0292 D-015 |
| AR-03 | AR | 배치 · import · 의존성 규칙(AC15) | CHANGED | 0340 AR-01 |
| MD-01 | MD | 서버 프로필과 정책 파일 | NEW | — |
| MD-02 | MD | CLI 판정의 기억 | NEW | — |
| MD-03 | MD | 본문 비교 | NEW | — |

### Pair registry

| Pair | left ↔ right | requiredness | production path `start → edges → end` | 시험 (보호 원본 / UT) | 핵심 자리(§10) | 작업 |
|---|---|---|---|---|---|---|
| VP-01 | R-01 ↔ AT-01 | REQUIRED | 대화 → 서버 → 폴더 → 모델 호출 → 앱 종료 | `tests/opencode-v2-server.cli.integration.test.ts` | C2 ~ C6 | T6 |
| VP-02 | SD-01 ↔ ST-01 | REQUIRED | `acquire` → 시작 → 함께 씀 → 남김 → `close` | `tests/server.lifecycle.test.ts` | C3 · M3 · M4 · M5 | T3 |
| VP-03 | SD-02 ↔ ST-02 | REQUIRED | `acquire` → 준비 → 쉼 → 닫기 | `tests/folders.lifecycle.test.ts` | C6 · M8 · M9 · M10 | T5 |
| VP-04 | AR-01 ↔ IT-01 | REQUIRED | 서버 이벤트 → 연결 → 듣는 쪽 → 본문 | `tests/event-stream.contract.test.ts` | C4 · C5 · M6 · M7 · M11 · M13 | T4 |
| VP-05 | AR-02 ↔ IT-02 | REQUIRED | PATH · 설정 → 판정 → 사유 → 화면 글 | `tests/cli.contract.test.ts` · `tests/HarnessUnavailableNotice.incomplete.test.ts` | C1 · C7 · M1 | T1 |
| VP-06 | AR-03 ↔ IT-03 | REQUIRED | 소스 트리 → 규칙 검사 | `tests/opencode-v2-boundary.test.mjs` · 0340 `tests/execution-layout.test.mjs` | — | T6 |
| VP-07 | MD-01 ↔ UT | REQUIRED | 엔진 설정 → 프로필 → 정책 파일 | 구현자 — `server-profile.test.ts` | C2 · M2 · M12 | T2 |
| VP-08 | MD-02 ↔ UT | REQUIRED | 실행 파일 → 판정 → 기억 | 구현자 — `server.test.ts` | C3 | T3 |
| VP-09 | MD-03 ↔ UT | REQUIRED | 읽은 본문 ↔ 보인 본문 | 구현자 — `text-feed.test.ts` | C5 · M13 | T4 |

`NOT_REQUIRED` 없음. pair의 시험 · 핵심 자리 · 작업은 `gate.json`과 같다(§19). M의 작업은 자리의 것이다.

---

# Part II — Technical Design

> `v2/`의 좌표는 참조 구현([`prototype.patch`](prototype.patch))을 붙인 트리의 줄이다. `v1/`과 그 밖의 좌표는 `fd126d78`이다. `v1/` · `v2/`는 `app/src/agent/adapters/opencode/` 아래다.

## 8. Research — 현재 코드와 계약

### 표 A — 1.x 코드와 2.x 서버

| 항목 | 지금 코드(1.x) | 2.x 서버(2.4.6 · 2.6.7 실측) |
|---|---|---|
| 띄우기 | 앱이 빈 포트를 골라 `--port`로 넘긴다(`v1/server.ts:305-310`) | `serve --stdio --port 0`. 포트는 서버가 고른다 |
| 주소 | 출력에서 `opencode server listening on` 문장을 찾는다(`v1/server.ts:357`) | 첫 줄이 `{"url":"http://127.0.0.1:<포트>"}`다 |
| 계정 | `OPENCODE_SERVER_USERNAME` · `OPENCODE_SERVER_PASSWORD` | `OPENCODE_PASSWORD` 하나. 사용자 이름은 `opencode`다. 없이 부르면 401 |
| 끝내기 | 마지막 대화가 닫히면 끝낸다(`v1/server.ts:264-266`). Windows는 `taskkill /T /F`(`:285`) | stdin이 닫히면 서버가 자식까지 정리하고 끝난다 |
| 이벤트 | 끊기면 대화를 실패로 끝낸다(`v1/errors.ts:33`) | 지난 이벤트를 다시 보내지 않고, 클라이언트도 다시 잇지 않는다. 15초마다 연결 확인이 온다 |
| 쉬는 폴더 | 90초 · 4개(`app/src/node/adapters/opencode/v1/retention-policy.ts:3-4`) | 앱이 `debug.location.evict`로 닫는다 |

### 표 B — 실측

Linux 컨테이너와 GitHub의 Windows 러너에서 [`evidence/server-probe.mjs`](evidence/server-probe.mjs)로 쟀다. 두 값은 2.4.6 / 2.6.7이다.

| 재는 것 | Linux | Windows |
|---|---|---|
| 서버 준비(세 번) | 280~385 / 294~409 ms | 269~328 / 403~462 ms |
| 할 일이 없을 때 stdin을 닫고 끝날 때까지 | 30~37 / 22~43 ms | 46~65 / 41~80 ms |
| 명령 하나와 MCP 2개가 돌 때 — stdin만 닫음 | 3108 / 3101 ms 뒤 0개 | 3773 / 4054 ms 뒤 0개 |
| 〃 — stdin을 닫고 1초 뒤 프로세스 트리 종료 | 3126 / 3108 ms 뒤 0개(SIGTERM만 보냄) | **1411 / 1625 ms** 뒤 0개 |
| 〃 — 2초 뒤 트리 종료 | 3104 / 3099 ms 뒤 0개 | 3526 / 2618 ms 뒤 0개 |
| 〃 — 서버를 띄운 프로세스가 죽음 | 4918 / 4409 ms 뒤 0개 | 392 / 537 ms 뒤 0개 |
| 폴더: 처음 · 이미 열림 · 닫았다 다시 엶 | 705 · 18 · 265 / 866 · 5 · 356 ms | 532 · 5 · 211 / 894 · 4 · 432 ms |
| 첫 모델 호출: MCP 10개 정상 → 7개 무응답 | 1047 → 2872 / 1412 → 2729 ms | 840 → 2490 / 1312 → 2804 ms |
| 서버가 떠 있는 동안 2.4.6 → 2.6.7 업데이트 | — | 됨(npm · bun). 하드 링크가 없어도 된다 |
| 같은 폴더를 다르게 적음 | — | 구분자(`/` · 끝의 `\`)만 다르면 같은 폴더다. 드라이브 글자의 대소문자 · 모두 소문자 · 8.3 이름은 저마다 따로 열린다 |
| 쉬는 서버의 메모리(폴더 0개 → 1개) | 131 → 240 / 136 → 259 MB | — |

- **Windows에서 참조 구현과 보호 시험을 돌렸다**(D-011) — 결과는 §19. 이 plan을 쓰는 동안 러너에서만 붙였고 저장소의 앱 코드는 바뀌지 않았다.
- Electron 39의 utility process에서 묶은 클라이언트와 `net.fetch`로 서버를 띄우고 이벤트를 받았다(Linux). 한 서버에 동시에 이어지는 연결은 6개까지다.
- 셸은 에이전트 호스트에 종료를 알리고 3초 뒤에 강제로 끝낸다(`app/src/main/app/shell/host-supervisor.ts:12`). stdin만 닫으면 이 시간을 넘길 수 있다.

### 표 C — 첨부 설계와 다른 점

| # | 첨부 설계 | 실제 | 이 handoff가 한 일 |
|---|---|---|---|
| C-06 | 낮은 버전이면 업데이트를 안내한다 | npm에 1.x가 있으면 2.x 설치가 `EEXIST`로 실패한다 | 1.x 안내에 `npm uninstall -g opencode-ai`를 먼저 적는다 |
| C-08 | Windows에서 업데이트가 막히면 하드 링크를 만든다 | 막히지 않는다(표 B) | 만들지 않는다(D-105) |
| C-09 | 인증 방법을 적지 않았다 | 표 A | AC2 |
| C-10 | 첫 질문이 3초 안에 모델에 닿는다 | 느린 PC에서 흔들린다 | 정상일 때와의 차이로 판정한다(AC8) |
| C-15 | 설치 스크립트 미실행을 파일 크기로 가린다(229바이트) | bun이 PATH에 두는 Windows 실행 파일도 8,192바이트로 작다. 크기 기준은 이것을 막거나, 안내문이 바뀌면 놓친다 | 파일의 첫 4바이트가 실행 파일인지 본다 |
| C-16 | 제한 시간을 넘으면 `taskkill`(시간을 적지 않음) | stdin만 닫으면 3.8~4.1초가 걸릴 수 있고 셸은 3초만 기다린다 | 1초(D-102) |
| C-17 | 폴더의 경로 표기를 다루지 않음 | 서버는 경로의 글자로 폴더를 가른다(표 B) | 앱이 폴더마다 처음 연 경로 하나만 넘긴다 |
| C-18 | 다시 이은 뒤 쌓아 둔 이벤트를 읽은 본문 뒤에 적용한다 | 읽은 본문에 이미 든 조각이 한 번 더 붙는다. IT-01의 자리 153곳 가운데 61곳(그사이 조각 1개) · 119곳(3개)에서 겹쳤다 | 놓친 본문은 조각으로 잇지 않는다. 다시 읽은 본문과 끝 이벤트의 본문에서 나머지만 낸다 |

### 전수 조사

| 대상 | 검색/방법 | N | 의미 |
|---|---|---:|---|
| 쓸 수 없는 사유가 지나는 줄 | §10 census A | 17줄 · 운반 13 | 사유의 값으로 갈라지는 제품 코드는 `registry.ts:82` 하나다 |
| 사유 문구 | `rg -n 'harnessUnavailable: ' app/src/renderer/src/shared/i18n` | 2 | 한국어 · 영어 |
| 1.x `server.ts`의 등록 | `rg -n 'opencode/v1/server.ts' app/eslint.config.mjs app/scripts/ui-thread-rules.mjs` | 4 | `child_process` 허용 2 — `v2/server.ts`를 더한다. 동기 I/O 1 — `v2/cli.ts`를 더한다. 데이터 호스트 금지 1 — 2.x는 패키지 규칙이 막는다 |
| 새로 설치되는 패키지 | 잠금 파일 비교 | 4 | `@opencode/{client,protocol,schema}` 2.6.7 · `effect` 4.1.0 — 모두 MIT · 개발용 |

### 수치 / 전칭 표현 검산

- AC 15 = AT-01 여덟(AC1 ~ AC8) + IT-02 둘(AC9 · AC10) + ST-01 셋(AC11 ~ AC13) + IT-01 · ST-01 하나(AC14) + IT-03 하나(AC15).
- pair 9 = UT 3 + IT 3 + ST 2 + AT 1. 변이 158 = 항 145(30 + 29 + 29 + 8 + 25 + 20 + 4) + 등록 13.
- "`server.ts`에서만 프로세스를 띄운다": 시제품에서 `v2/`의 `child_process` import 1건 — IT-03이 센다.

## 9. Architecture / Data & Control Flow — AS-IS → TO-BE

### AS-IS — 현재 구조와 문제 발생 경로

```text
adapters/opencode/index.ts → v1/adapter.ts → v1/server.ts(OwnedOpenCodeServer)
  → 버전 확인 → 빈 포트 고르기 → serve --port → 출력의 문장에서 주소
  → 마지막 대화의 release() → 서버 종료
v1/session-context.ts → 이벤트 연결 → 끊기면 대화 실패
```

- 현재 책임 소유자: 서버는 `v1/server.ts`, 폴더는 `v1/instance-lifecycle.ts`, 이벤트는 `v1/session-context.ts`.
- 현재 오류/정리 경로: `close()`가 프로세스를 끝내라고만 하고 끝나기를 기다리지 않는다(`v1/server.ts` 끝의 `close(): void`).
- 문제의 직접 원인: 2.x 서버는 이 방법으로 뜨지 않고, 이벤트가 끊기면 빠진 본문을 다시 받을 길이 없다.

### TO-BE — 변경 후 목표 구조와 동작 경로

```text
adapters/opencode/index.ts → v1/                     ← 그대로(전환 전)
(전환이 잇는다)
v2/server.ts  OpenCodeServers.acquire({ engine, config, env, cwd })
  → v2/cli.ts             실행 파일을 찾아 판정
  → v2/server-profile.ts  정책 파일 · 주입 설정 · 환경 변수 · 서버를 가르는 값
  → 서버 프로세스(stdin을 쥐고 있음) → v2/client.ts
  → v2/event-hub.ts       서버마다 연결 하나 → 듣는 쪽 여럿
  → v2/folders.ts         폴더의 준비 · 공유 · 닫기
v2/text-feed.ts           답변 하나의 본문 — 다음 handoff의 채널이 쓴다
```

- 변경 후 오류/정리 경로: 서버가 끝나거나 연결을 되살리지 못하면 `signal`이 까닭과 함께 abort된다. `close()`는 모든 서버가 끝날 때까지 기다린다(최대 1초 + 트리 종료 1.5초).
- 유지하는 것: 조립 자리(`index.ts`) · 1.x 어댑터 · 설치 상태의 정본(`registry.ts`) · 비밀번호를 서버마다 새로 만들기 · 오류 출력을 로그에 넣지 않기.

### AS-IS → TO-BE Delta

| 비교 축 | AS-IS | TO-BE | 변경 이유 | V / 구현·검증 연결 |
|---|---|---|---|---|
| 책임/소유권 | 서버 = 마지막 대화가 닫힐 때까지 | 서버 = 앱이 끝날 때까지. 엔진마다 쉬는 서버 하나 | D-004 · D-103 | SD-01 / VP-02 · `server.ts` |
| data/control flow | 이벤트가 끊기면 실패 | 다시 잇고 `resync`를 알림 → 서버에서 읽어 비교 | 답변이 이어져야 한다(0369 §9) | AR-01 / VP-04 · `event-hub.ts` · `text-feed.ts` |
| state/contract | 사유 셋 | `incomplete`를 더해 넷 | D-104 | AR-02 / VP-05 · `ipc.ts` · `registry.ts` |
| error/lifecycle | `taskkill`로 바로 끝냄 | stdin을 닫고 1초를 준 뒤 트리 종료 | 서버가 MCP를 정리할 시간을 준다 | SD-01 / VP-01 · VP-02 |
| test seam/관측점 | 가짜 서버 | 가짜 서버(시계 · 프로세스 주입) + 실제 CLI 두 버전 | D-011 · D-012 | R-01 / VP-01 · `opencode-cli.mjs` |

### 핵심 책임 분리

| 모듈 | 책임 | 입력/출력 | 누가 부르나 |
|---|---|---|---|
| `cli.ts` | 실행 파일을 찾고 쓸 수 있는지 판정 | 설정 경로 · PATH → 경로와 버전, 또는 사유와 안내 | `server.ts` |
| `server-profile.ts` | 서버에 넘길 것 전부와 서버를 가르는 값 | 엔진의 설정 · 환경 변수 → `key` · `cwd` · `environment` · `policy` | `server.ts` · `folders.ts`(경로 비교) |
| `client.ts` | 클라이언트 패키지를 부르는 하나뿐인 자리 | 주소 · 비밀번호 · `fetch` → 클라이언트 | `server.ts` |
| `server.ts` | 서버의 수명 | 요청 → `client` · `events` · `folders` · `signal` · `release()` | 전환 뒤의 어댑터 |
| `event-hub.ts` | 이벤트 연결 하나를 나누고 되살리기 | 이벤트 → 듣는 쪽마다 `event` 또는 `resync` | `server.ts` · `folders.ts` · 채널 |
| `folders.ts` | 폴더의 수명 | 경로 → `directory` · `ready()` · `release()` | 채널 |
| `text-feed.ts` | 본문을 빠짐없이 한 번씩 | 본문 이벤트 · `resync` · 다시 읽기 → 이어 붙일 글 | 채널 |

**다음 handoff와의 계약**: 채널은 `resync` 뒤에 온 이벤트를 `feed.settled()`가 풀린 다음에 다룬다. 서버에는 `lease.directory`를 넘기고 자기가 받은 경로를 넘기지 않는다.

## 10. 계약 / 타입 / 강제 지점

| V node / pair | 계약/필드 | SSOT | 누가 | 언제 강제 — 자리 목록 | 자리 검색 · 제외 | 핵심 | 규칙 칸 → UT 입력 칸 | 실패 의미 |
|---|---|---|---|---|---|---|---|---|
| AR-02 / VP-05 | 실행 파일 찾기 | `findOpenCodeCli` | 서버 관리자 | `cli.ts:29-51` | census B | `C1` — AC9 | 적은 경로: 절대 · 상대 · 없음 · `.exe`가 아님(Windows)<br>PATH: 앞뒤 순서 · 세 후보 자리 · 상대 항목 · 없음 | 터미널과 다른 OpenCode를 띄운다 |
| 〃 | 판정과 사유 | `judgeOpenCodeCli` | 〃 | `cli.ts:61-76 · 81-101 · 104-123` | 〃 | `C1` · M1 — AC9 · D-012 | 머리: 실행 파일 · 스크립트 · 안내문 · 읽지 못함 × OS<br>버전: 1.x · 2.4.5 · 2.4.6 · 2.4.6 시험판 · 2.5 · 3.x · 읽지 못함 | 쓸 수 없는 서버를 띄우거나 틀린 안내를 한다 |
| 〃 | 사유가 화면까지 가는 길 | `HarnessUnavailableReason` | 설치 상태 · 화면 | `server.ts:117` · `registry.ts:45 · 81-82` · `misc.ts:56` · `runtime-catalog.ts:169` · 화면 셋 · 문구 둘 | census A | `C7` — AC10 | 사유 넷 × 실행 파일이 바뀜 / 그대로 | 다시 설치해도 앱을 껐다 켜야 한다 |
| MD-02 / VP-08 | 판정의 기억 | `OpenCodeServers.cli()` | 서버 관리자 | `server.ts:95-112` | census B | `C3` — AC9 | 그대로 · 바뀜 · `failed` · `unsupported` · 없음 → 설치 | 설치를 고쳐도 옛 판정이 남거나, 대화마다 CLI를 실행한다 |
| MD-01 / VP-07 | 승인 정책 | `OPENCODE_POLICIES` | 프로필 · 서버 관리자 | `server-profile.ts:56 · 60-64 · 89-92 · 109-115` · `server.ts:206` | census C | `C2` · M2 — AC3 · AC4 | 파일과 주입 설정에 같은 세 줄 · 사용자의 `OPENCODE_CONFIG`가 절대 / 상대 / 빈 값 / 없음<br>파일이 없음 · 같음 · 다름 · 쓸 수 없음 | 받은 저장소가 승인을 끈다 |
| 〃 | 주입 설정 | `serverConfig` | 프로필 | `server-profile.ts:47-58` | 〃 | `C2` — AC12 | 엔진 설정에 있음 / 없음 × 앱이 정한 키 여섯 | 공유 · 스냅숏이 켜지거나 서버가 폴더를 스스로 닫는다 |
| 〃 | 환경 변수와 서버를 가르는 값 | `openCodeServerProfile` | 프로필 | `server-profile.ts:66-106` | 〃 | `C2` · M12 — AC12 | PC / 엔진 / 둘 다 · 사용자의 서버 계정 셋<br>경로 변수: 절대 · 상대 · 빈 값 · 주소 · `:memory:` · 드라이브 문자 · 상대 `XDG_*`<br>실행 파일 · 설정 · 환경 변수 · 폴더가 다름 | 설정이 바뀌었는데 옛 서버를 쓰거나, 대화마다 새 서버를 띄운다 |
| SD-01 / VP-02 | 비밀번호와 주소 | `launch` · `client.ts` | 서버 관리자 | `server.ts:23 · 208-215 · 222-225 · 266-277` · `client.ts:11` | 〃 | `C3` · M3 — AC2 | 주소가 이 PC · 다른 PC · 주소가 아닌 말 · 말이 없음 | 다른 PC에서 서버에 닿는다 |
| 〃 | 시작과 공유 | `entries` | 〃 | `server.ts:114-142 · 164-192 · 194-244` | census D | `C3` · M5 — AC11 | 동시에 둘 · 뜬 뒤 · 뜨지 못함 · 15초 · 스스로 끝남 · 실행하지 못함 · 정책 파일을 쓰는 중에 앱을 끝냄 | 서버가 두 벌 뜨거나, 죽은 서버를 새 대화에 준다 |
| 〃 | 남기기와 닫기 | `latest` · `settle` | 〃 | `server.ts:126-140 · 145-162` | 〃 | `C3` — AC12 | 같은 설정 · 바뀐 설정 · 옛 설정으로 돌아옴 · 다른 엔진 · 대화 있음 / 없음 · `retireAll` | 서버가 쌓이거나 쓰는 대화의 서버를 닫는다 |
| 〃 | 끝내기 | `finish` | 〃 | `server.ts:152-157 · 246-262` | 〃 | `C3` · M4 — AC1 · AC13 | 바로 끝남 · 1초 넘게 남음 · 끝까지 남음 · 뜨는 중 · 이미 끝남 | 앱을 꺼도 서버와 MCP가 남는다 |
| SD-02 / VP-03 | 폴더의 준비와 공유 | `folders` | 폴더 관리자 | `folders.ts:37-38 · 65-79 · 82-134` | census E | `C6` · M10 — AC6 | 동시에 둘 · 준비됨 · 다르게 적음 · 실패 · 30초 · 서버가 끝남 · 그만둠 · 서버가 닫음 · 이벤트를 놓침 | 대화마다 폴더를 다시 준비한다 |
| 〃 | 쉬기와 닫기 | `OpenCodeIdleFolders` · `rest` | 〃 | `folders.ts:14-24 · 136-161` | 〃 | `C6` · M8 · M9 — D-004 · AC7 | 60초 전 / 뒤 · 다시 씀 · 다섯째 폴더 · 닫는 중에 다시 엶 · 닫지 못함 · 서버가 끝남 | 쓰는 폴더를 닫거나 폴더가 쌓인다 |
| AR-01 / VP-04 | 이벤트 연결 | `OpenCodeEventHub` | 이벤트 관리자 | `event-hub.ts:43-47 · 49-63 · 66-102` | census F | `C4` · M6 · M7 — AC5 · AC14 | 이어짐 · 끊김 · 침묵 45초 · 30초 실패 · 답이 없음 · 듣는 쪽의 예외 · 서버가 끝남 | 놓친 줄 모르고 본문이 빠진다 |
| AR-01 · MD-03 / VP-04 · VP-09 | 본문 잇기 | `OpenCodeTextFeed` | 채널 | `text-feed.ts:44-142` | 〃 | `C5` · M11 · M13 — AC5 | 끊긴 자리와 이어진 자리 153가지 × 읽는 때 5가지 · 본문 / 생각 · 여러 단계 · 읽지 못함 · 닫힘<br>읽은 본문이 이어짐 / 짧음 / 다름 | 글자가 빠지거나 겹친다 |
| AR-03 / VP-06 | 배치 · import · 의존성 | `ui-thread-rules.mjs` · `harness-boundary.mjs` · `eslint.config.mjs` | 검사 | 자리 없음 — 시험이 트리를 훑는다 | — | — | — | 1.x 앱이 2.x 코드를 끌어들인다 |

핵심 자리의 원문 인용(`cite`)은 §7과 D-012의 문장이다. 전부 `gate.json`에 있다.

**등록 변이가 찾는 글 — 구현자가 이 글자 그대로 적는다.** 다르면 게이트가 SKIP을 찾은 것으로 센다.

| 파일 | 글 |
|---|---|
| `cli.ts` | `MINIMUM_OPENCODE_VERSION = '2.4.6'` |
| `server-profile.ts` | `resource: '*', effect: 'deny'` · `{ ...process.env, ...options.env }` |
| `server.ts` | `'--hostname', '127.0.0.1'` · `CLOSE_MS = 1_000` · `START_MS = 15_000` |
| `event-hub.ts` | `GIVE_UP_MS = 30_000` · `SILENCE_MS = 45_000` |
| `folders.ts` | `IDLE_MS = 60_000` · `MAX_IDLE = 4` · `READY_MS = 30_000` |
| `text-feed.ts` | `REREAD_MS = 500` · `counts[item.type]++` |

**census 여섯 벌**(저장소 루트, 참조 구현을 붙인 트리 — 모두 종료 0 · 미분류 0 · 목록만 0). 검색 · 운반 후보 · 목록 · 제외는 A 17 · 13 · 10 · 4, B 41 · 34 · 30 · 6, C 46 · 37 · 30 · 11, D 56 · 53 · 43 · 10, E 56 · 32 · 33 · 13, F 53 · 43 · 41 · 7이다.

```bash
T=.agents/skills/handoff-verify/scripts/site_census.mjs; G="-g '!*.test.*' -g '!*.testfixture.*'"
V=app/src/agent/adapters/opencode/v2; R=app/src/renderer/src; A=app/src/agent
# A — 쓸 수 없는 사유가 화면까지 가는 길
node $T --search "rg -n 'unavailableReason|harnessUnavailable|OpenCodeUnavailableError' app/src $G" \
  --sites $V/server.ts:117,$A/adapters/common/registry.ts:45,$A/adapters/common/registry.ts:81-82,$A/app/handlers/misc.ts:56,app/src/data/features/harnesses/common/runtime-catalog.ts:169,$R/features/chat/components/HarnessUnavailableNotice.tsx:21,$R/features/engine/common/components/AgentEnvironmentView.tsx:105,$R/features/engine/common/components/EngineCard.tsx:38,$R/shared/i18n/resources/ko.ts:9,$R/shared/i18n/resources/en.ts:9 \
  --excluded $A/adapters/common/registry.ts:68,app/src/data/app/data-host/bootstrap.ts:457,$R/shared/stores/harnessAvailabilityStore.ts:7,$R/features/chat/components/HarnessUnavailableNotice.tsx:42
# B — 실행 파일의 판정
node $T --search "rg -n 'reason:|\.reason\b|\bconfigured\b|candidate|isProgram|NATIVE|VERSION\b|\bMINIMUM\b|numbers|\border\b|judged|identity' $V $G" \
  --sites $V/cli.ts:29-51,$V/cli.ts:61-76,$V/cli.ts:81-101,$V/cli.ts:104-123,$V/server.ts:95-117 \
  --excluded $V/cli.ts:7,$V/cli.ts:59,$V/cli.ts:78-79,$V/server.ts:32,$V/server.ts:87
# C — 서버를 가르는 값 · 승인 정책 · 비밀번호
node $T --search "rg -n 'OPENCODE_|[Pp]olicy|\benvironment\b|CREDENTIALS|\bPATHS\b|relativeXdg|userConfig|\bpassword\b|profile\.key|serverConfig' $V $G" \
  --sites $V/client.ts:11,$V/server-profile.ts:47-64,$V/server-profile.ts:66-106,$V/server-profile.ts:109-115,$V/server.ts:125,$V/server.ts:164-171,$V/server.ts:206-224 \
  --excluded $V/cli.ts:7,$V/cli.ts:79,$V/cli.ts:93,$V/cli.ts:98,$V/server-profile.ts:9-12,$V/server-profile.ts:31-39
# D — 서버의 수명
node $T --search "rg -n '\bentry\b|\bentries\b|\balive\b|\blatest\b|\bclosed\b|stopping|START_MS|CLOSE_MS|KILL_MS|killTree|\bended\b' $V -g server.ts" \
  --sites $V/server.ts:114-142,$V/server.ts:145-150,$V/server.ts:152-157,$V/server.ts:160-162,$V/server.ts:164-192,$V/server.ts:194-244,$V/server.ts:246-262 \
  --excluded $V/server.ts:24-27,$V/server.ts:78,$V/server.ts:82-85,$V/server.ts:88,$V/server.ts:284,$V/server.ts:300
# E — 폴더의 수명
node $T --search "rg -n 'owners|closing|\.ready\b|\.timer|\.check\b|\bwake\(|\brest\(|IDLE_MS|MAX_IDLE|READY_MS|POLL_MS|closers|evict|openCodePathKey|idle\b' $V $G" \
  --sites $V/folders.ts:15-23,$V/folders.ts:37-38,$V/folders.ts:65-79,$V/folders.ts:82-111,$V/folders.ts:113-134,$V/folders.ts:136-161,$V/server-profile.ts:42-45,$V/server.ts:237 \
  --excluded $V/folders.ts:8-11,$V/folders.ts:63,$V/server.ts:86,$V/server.ts:126,$V/server.ts:131,$V/server.ts:138,$V/server.ts:161,$V/server.ts:167,$V/server.ts:181,$V/server.ts:234
# F — 이벤트 연결과 본문
node $T --search "rg -n 'resync|\bsince\b|failures|GIVE_UP_MS|SILENCE_MS|\bopened\b|\blost\b|deliver\(|\.sent\b|behind|\bheld\b|\bagain\b|\breading\b|emit\(|REREAD_MS|ATTEMPTS' $V $G" \
  --sites $V/event-hub.ts:49-63,$V/event-hub.ts:66-92,$V/event-hub.ts:94-102,$V/text-feed.ts:44-66,$V/text-feed.ts:68-96,$V/text-feed.ts:98-106,$V/text-feed.ts:108-142,$V/folders.ts:71,$V/server.ts:229-232 \
  --excluded $V/event-hub.ts:13-14,$V/text-feed.ts:20-21,$V/text-feed.ts:29-31
```

제외 사유: A — 확인하기 전의 초깃값 셋과 '다시 확인' 단추의 글. B — 상수 · 정규식 선언과 오류 · 기억 필드의 선언. C — 상수 선언과 안내 문구. D — 상수 · 필드 선언과 `readVersion` · `killTree`의 시간 제한. E — 상수 · 필드 선언과 서버 쪽의 같은 이름(`owners` · `ready`). F — 상수 · 필드 선언.

- **선언 경계**
  - Windows의 8.3 짧은 이름으로 적은 폴더는 다른 폴더로 연다. 앱의 비교는 대소문자와 구분자만 맞춘다.
  - 준비가 끝난 뒤 지운 폴더는 준비된 것으로 남는다. 서버가 그 폴더에도 답한다(실측). 실행이 실패하는 것은 채널이 알린다.
  - 사용자가 자기 `OPENCODE_CONFIG`를 쓰면 정책 파일을 두지 않고 주입 설정의 정책만 남는다. 저장소가 풀었는지 확인하는 것은 '채널과 권한'이다(0369 §9).
  - pnpm으로 전역 설치한 CLI는 자동으로 찾지 못할 수 있다. 재지 않았다. 하네스 설정에 경로를 적으면 된다.
  - Windows가 아닌 OS에서는 1초 뒤 SIGTERM을 보내고, 정리는 서버가 마친다(3.1초, SIGTERM을 무시하는 MCP가 있으면 5.1초). 호스트가 먼저 끝나도 남지 않는다.
  - 시험은 2.4.6과 고정 버전에서만 돈다. 실제 제공자와 앱 안에서의 실행은 전환까지의 handoff가 본다.
- 열린 입력 집합을 판정하는 산출물: 해당 없음.
- 같은 규칙이 여러 자리에 있는 것: 경로 비교는 `openCodePathKey` 하나를 서버 프로필과 폴더가 함께 쓴다.
- 선택적 필드의 뜻: `policy`가 없으면 사용자가 `OPENCODE_CONFIG`를 쓰고 있다. 이벤트의 `location`이 없으면 어느 폴더의 것도 아니다.
- 시간·부하에 기대는 시험: AT-01 전체를 부하 없이 2회, 바쁜 루프 4개(코어 수)를 띄우고 2회 돌려 모두 통과했다(`repeat_under_load.sh`). 실제 시간으로 판정하는 AC8은 따로 5회씩 더 돌려 모두 통과했다 — 정상일 때와의 차이는 부하 없이 1.6~1.7초, 부하에서 1.1~1.7초이고 한도는 5초다.

## 11. 구현 설계

규범은 §3 · §5 · §7 · §10이다. [`prototype.patch`](prototype.patch)는 그것을 지키는 한 벌이다 — 생산 11 파일 · UT 3 · 규칙과 시험 도구 4 · 의존성 2 · workflow 1 · 문서 7. 보호 사본은 들어 있지 않다.

```bash
git apply docs/handoff/0370-opencode-v2-server/prototype.patch   # 설계 커밋의 트리에 그대로 붙는다
```

| 변경/신규 파일 | 책임 | 변경 내용 | 테스트 seam |
|---|---|---|---|
| `v2/cli.ts` | 찾기와 판정 | 새 파일. 버전을 읽는 함수 · PATH · OS를 인자로 받는다 | 순수(임시 폴더) |
| `v2/server-profile.ts` | 서버에 넘길 것 | 새 파일. 정책 파일의 이름은 내용의 해시다 — 떠 있는 서버가 쓰는 파일은 바뀌지 않는다. 비밀값을 넣지 않는다 | 순수(임시 폴더) |
| `v2/client.ts` | 클라이언트 | 새 파일. 패키지를 import하는 하나뿐인 자리다 | — |
| `v2/server.ts` | 서버의 수명 | 새 파일. 프로세스를 띄우는 함수 · 버전 읽기 · 트리 종료를 바꿔 끼울 수 있다 | 가짜 프로세스 · 가짜 시계 |
| `v2/event-hub.ts` | 이벤트 연결 | 새 파일. 서버마다 하나 — 대화마다 이으면 동시 연결 6개를 다 써서 다른 요청이 막힌다 | 가짜 스트림 |
| `v2/text-feed.ts` | 본문 잇기 | 새 파일. 조각에는 위치가 없으므로 놓친 본문은 서버에서 읽은 것으로만 잇는다 | 순수 |
| `v2/folders.ts` | 폴더의 수명 | 새 파일. `plugin.list`가 채워지면 준비가 끝난 것이다. 쉬는 폴더는 모든 서버가 함께 센다 | 가짜 클라이언트 |
| `app/src/shared/ipc.ts` · `adapters/common/registry.ts` · `i18n/resources/{ko,en}.ts` | 사유 | `incomplete`를 더하고, 창으로 돌아올 때 다시 확인한다 | 순수 |
| `app/package.json` · 잠금 파일 | 의존성 | `devDependencies`에 `"@opencode/client": "2.6.7"`. 번들에 들어가므로 설치본의 `dependencies`에는 넣지 않는다 | IT-03 |
| `app/eslint.config.mjs` · `app/scripts/{harness-boundary,ui-thread-rules}.mjs` | 규칙 | 패키지 ↔ 버전 폴더 표 · `child_process` 허용 · `staged` 종류와 등록 일곱 · e2e 등록 | IT-03 |
| `app/scripts/opencode-cli.mjs` | 실제 CLI 시험의 준비 | 새 파일. 두 버전을 `node_modules/.cache/opencode-cli/`에 받아 시험에 넘긴다. PATH의 OpenCode는 건드리지 않는다 | — |
| `.github/workflows/opencode-2x-windows.yml` | Windows 확인 | `main` push와 PR에서 2.x 어댑터가 바뀌면 실제 CLI 시험을 돌리게 바꾼다 | — |
| 문서 7 | 현재 상태 | `docs/IPC_CONTRACT.md` · `docs/TRD.md` · `docs/arch/execution-model.md` · `docs/arch/backend/security.md` · `app/AGENTS.md` · `app/src/{agent,data}/AGENTS.md` | `check-doc-inventory` |

### 테스트 가능성

- 바꿔 끼우는 자리: 프로세스 띄우기 · 버전 읽기 · 트리 종료 · `fetch` · 폴더가 쉬는 시간. 기본값은 실제 구현이다.
- 순서를 관측할 지점: 가짜 프로세스는 뜨는 순간의 정책 파일 내용을 적는다. 실제 CLI 시험은 앱이 보낸 요청을 차례로 적는다.
- 구현자 주의: UT 셋은 참조 구현에 들어 있다. 그대로 써도 되고 새로 써도 된다 — 충분한지는 핵심 자리의 변이가 잰다.

## 12. End-to-end 영향

### producer → consumer

```text
서버의 이벤트 → OpenCodeEventHub(순서대로, 끊기면 resync) → OpenCodeTextFeed · OpenCodeFolders · (다음 handoff) 채널
서버의 끝 → signal(까닭) → 폴더 관리자 · 대화
```

- producer 기준: `resync`는 다시 이어진 뒤의 첫 이벤트보다 먼저 온다. 듣는 쪽은 그 앞에서 무엇을 놓쳤는지 모른다고 본다.
- consumer 파생 규칙: 본문은 이미 보인 것과 비교해 나머지만 내보낸다. 폴더는 모두 다시 확인한다.
- 파생 가능한 합성값이 정본을 우회하지 않는가: 놓친 뒤의 조각은 이어 붙이지 않는다. 서버가 가진 본문이 정본이다.

### 부팅/등록/초기화 변경 시 기존 소비처

| 기존 소비처 | 값 증가/변경 시 영향 | 회귀 AC |
|---|---|---|
| 사유로 갈라지는 코드(`registry.ts:82`) | `incomplete`에서도 창으로 돌아올 때 다시 확인한다 | AC10 |
| 사유로 문구를 고르는 화면 셋 | 새 문구 하나. 1.x 앱은 이 사유를 내지 않는다 | AC10 |
| 배치 검사의 미도달 종류 | `staged`는 `src/agent/`에만 둔다 | AC15 |

## 13. Lifecycle / 오류 / 정리

- 생성/시작: 정책 파일 → 프로세스 → 주소 → 서버 정보 → 이벤트 연결까지가 15초다. 그 앞의 버전 확인은 실행 파일이 바뀌었을 때만 하고 상한이 따로 15초다.
- 취소/중단: 서버를 기다리는 것은 그만둘 수 없다(최대 15초). 폴더를 기다리는 것은 대화마다 그만둘 수 있다.
- 종료/quit/crash: 정상 종료는 `close()`가 기다린다. 호스트가 죽으면 stdin이 닫혀 서버가 스스로 끝난다.
- retry/timeout/partial failure: 시작하지 못한 서버는 목록에서 빼고 프로세스를 끝낸다. 버전을 읽지 못한 결과는 기억하지 않는다.
- cleanup/rollback: 끝난 프로세스의 번호로는 아무것도 끝내지 않는다 — 다른 프로그램의 번호일 수 있다.
- **다중 저장소 쓰기**: 정책 파일 하나뿐이다. 임시 파일에 쓰고 이름을 바꾼다. 쓰지 못하면 서버를 띄우지 않는다.

## 14. 성능 / 상한 / 최적화

| 대상 | 상한 |
|---|---|
| 쉬는 서버 | 엔진마다 1개(131~136 MB) |
| 쉬는 폴더 | 모든 서버를 합쳐 4개(첫 폴더에 102~123 MB) |
| 이벤트 연결 | 서버마다 1개 |
| 폴더 준비를 묻는 요청 | 0.25초마다 1회(준비 이벤트가 오면 바로), 최대 30초 |
| 놓친 본문을 읽는 요청 | 답변마다 0.5초에 1회. 놓치지 않았으면 0회 |
| 정책 파일 | 내용마다 1개 — 정책이 바뀌지 않으면 늘지 않는다 |

- 호출 축소로 잃는 것: 두 번째 대화가 폴더를 다시 묻지 않으므로, 서버가 폴더를 닫은 것은 이벤트로 안다. 이벤트를 놓치면 `resync`에서 모두 다시 확인한다(ST-02).

## 15. 외부 구현 포트 / 문서 계약 (해당 시)

해당 없음. 창과 주고받는 값은 사유 하나가 늘고, 같은 변경에서 `docs/IPC_CONTRACT.md`를 고친다.

## 16. 기존 결정·규칙과의 관계

| 기존 결정/규칙 | 출처 | 본문에서 건드리는 문장 | 결과 |
|---|---|---|---|
| 로컬 서버는 앱이 시작·종료하고, 기존 OpenCode 프로세스를 다시 쓰거나 끝내지 않는다 | 0262 D-005 | D-009 · §13 | 유지 |
| 쉬는 폴더 90초 · 4개, 마지막 폴더가 닫히면 서버도 끔 | 0289 D03 · D21 | D-004 | 변경 — 60초, 서버는 남긴다. 4개는 유지. 1.x 코드의 값은 그대로다 |
| `share` · `snapshot`을 끈다 | 0289 D21 | §10 주입 설정 | 유지 |
| 가용성의 정본은 설치 상태다. 창으로 돌아오면 `missing` · `failed`를 다시 확인한다 | 0292 D-015 | D-104 | 확장 — `incomplete`도 다시 확인한다 |
| 미도달 파일의 종류는 둘이다 | 0340 D-007 | D-101 | 확장 — `staged` |
| 사용자의 OpenCode 설정 파일을 고치지 않는다 | 0282 D-030 | D-008 | 유지 — 앱 데이터 폴더에 따로 둔다 |
| 버전 구현끼리 import하지 않는다 | `harness-boundary.mjs` | §9 | 유지 — `v2/`는 `v1/`을 부르지 않는다 |

## 17. 리스크 / 트레이드오프

| 리스크 | 완화/결정 |
|---|---|
| 전환까지 쓰이지 않는 코드가 `main`에 있다 | `staged` 등록이 남아 있으면 전환이 끝나지 않는다(0369 §7). 실제 CLI 시험이 계속 돈다 |
| 승인이 실험 기능 하나(`experimental.tool.auto`)에 달려 있다 | AC3이 두 버전에서 실제로 묻는지 본다. 유효 확인은 '채널과 권한'이 더한다 |
| 1초 만에 트리를 끝내면 MCP가 정리를 마치지 못할 수 있다 | 끝나지 않는 서버에만 쓴다. 보통은 0.1초 안에 스스로 끝난다(표 B) |
| CI와 새 PC는 CLI 두 버전을 npm에서 받는다(259 MB) | 한 번 받으면 `node_modules/.cache/`에 남는다. 게이트 전에 `node scripts/opencode-cli.mjs`로 받아 둔다 |
| 시제품 좌표와 구현 좌표가 다르다 | 핵심 자리의 범위는 시제품 기준이다. `prototype.patch`를 그대로 붙이면 같다. 다르면 구현 보고에 적고 검증자가 고친다 |

- 되돌리기 어려운 결정: 없음 — 앱에 연결하지 않는다. 사유 `incomplete`는 저장하지 않는 값이다.
- 신규 의존성: `@opencode/client`(MIT) — D-001에서 사용자가 정했다.

## 18. 영향 받는 파일 / 문서

- 생산 11 — 새 파일 `adapters/opencode/v2/{cli,server-profile,client,server,event-hub,text-feed,folders}.ts` 980줄 · 고친 파일 `app/src/shared/ipc.ts` · `adapters/common/registry.ts` · `i18n/resources/{ko,en}.ts`(네 줄).
- UT 3 — `v2/{server-profile,server,text-feed}.test.ts` 269줄. 구현자가 다시 쓸 수 있다.
- 보호 사본 7(새) — 구현 턴이 원본에서 복사한다. 0340의 원본과 사본은 설계 커밋이 함께 고쳤다(§19-D).
- 규칙과 시험 도구 4 — `app/eslint.config.mjs` · `app/scripts/{harness-boundary,ui-thread-rules}.mjs` · 새 파일 `app/scripts/opencode-cli.mjs`.
- 의존성 — `app/package.json` 한 줄 · 잠금 파일 53줄(패키지 4). workflow 1 · 문서 7(§11).

## 19. 게이트와 시간 분배

### 시간 분배 (이 PC에서 측정)

| 작업 | pair 시험(실행 시간) | 핵심 자리 × 항 변이 수 × oracle 시간 · 등록 변이 | 합 | 예산 |
|---|---|---|---|---|
| T1 — CLI 찾기 · 판정 · 화면 사유 | VP-05 1.1 s | C1: 30 = 25.0 s · C7: 4 = 3.2 s · M1 0.9 s | 30 s | 70 s |
| T2 — 서버 프로필 · 정책 파일 | VP-07 0.8 s | C2: 29 = 24.1 s · M2 · M12 1.5 s | 26 s | 60 s |
| T3 — 서버의 시작 · 유지 · 종료 | VP-08 0.9 s · VP-02 1.1 s | C3: 29 = 29.1 s · M3 ~ M5 6.1 s | 37 s | 90 s |
| T4 — 이벤트 연결 · 본문 잇기 | VP-09 0.8 s · VP-04 1.5 s | C4: 8 = 14.5 s · C5: 25 = 30.3 s · M6 · M7 · M11 · M13 6.6 s | 54 s | 120 s |
| T5 — 폴더의 준비 · 닫기 | VP-03 0.9 s | C6: 20 = 22.2 s · M8 ~ M10 2.8 s | 26 s | 60 s |
| T6 — 실제 CLI 시험 · 배치 등록 · 문서 | VP-06 7.4 s · VP-01 47.3 s | — | 55 s | 200 s |
| 전체 | 〃 | 변이 없는 oracle 6 = 6.0 s 포함 | **236 s** | **600 s** |

- 측정 방법: 참조 구현을 붙인 트리에서 전체 게이트를 돌렸다 — PASS, 보호 8/8 · pair 9/9 · red 158 · green 0 · SKIP 0.
- GitHub의 Windows 러너에서도 같은 게이트를 돌렸다 — PASS, 253초. 보호 8/8 · pair 9/9 · red 158 · green 0 · SKIP 0([실행 52496309909](https://github.com/muzaby/orca-skin/actions/runs/52496309909)).
- 사용자 PC: 앞 handoff들의 게이트는 이 PC의 1.04~2.1배였다(0367은 1.6배). 2.1배면 약 496초다.
- 예산 밖의 준비: 첫 실행은 CLI 두 버전을 받는다(이 PC 4.9초 · 러너 7~9초). 게이트 전에 `node scripts/opencode-cli.mjs`로 받아 둔다.
- 줄인 방법: 핵심 자리의 oracle을 자기 모듈의 시험 한두 파일로 좁혔다. 첫 게이트에서 산 변이 하나는 시험을 엄격하게 고쳐 닫았다(`folders.ts:130` — 까닭의 글까지 본다).
- 넘칠 때 줄일 순서: C5의 oracle에서 153가지 시험을 뺀 나머지만 돌린다 → VP-01의 두 버전을 작업 둘로 나눈다. 시험을 빼지 않는다.
- 결과 파일은 설계 커밋에 넣지 않는다 — 구현 게이트가 정본이다.

### gate.json

[`gate.json`](gate.json)이 정본이다 — `base` `fd126d78bf348c8e3064c02198ac53ef879e3ef0` · 보호 8(새 7 + 0340 1) · pair 9 · 핵심 자리 7 · 등록 변이 13 · 동치 0 · 작업 6.

- 현재 코드에는 `v2/`가 없어 `--dry-run`이 핵심 자리의 파일을 찾지 못한다. 참조 구현을 붙인 트리에서 읽었다 — pair 9 · 핵심 자리 7 · 변이 158.
- 작업마다 `--task T1`처럼 따로 돌릴 수 있다. T1 → T6의 순서면 앞의 작업이 뒤의 작업을 기다리지 않는다.

### 19-D. 0340의 보호 시험

원본과 사본에서 미도달 종류의 표 한 줄에 `staged: 'agent'`를 더했다. 고친 시험은 현재 코드와 참조 구현에서 모두 통과한다(7/7).

### 그 밖의 gate

- 적용할 하위 가이드: `app/AGENTS.md §better-sqlite3 ABI · 제약 환경 게이트 가이드`. 게이트는 `node node_modules/vitest/vitest.mjs run`과 `node scripts/opencode-cli.mjs`만 쓴다.
- 구현 마지막: 전체 게이트 PASS + `npm run lint && npm run typecheck` + `node scripts/check-ui-thread.mjs` · `node scripts/check-doc-inventory.mjs --check`. CI는 GitHub Actions(`ci.yml` · 새 Windows workflow).
- 사람 실기: 없음.

## READY self-review

- [x] Decision Ledger가 0369의 결정(번호 그대로)과 이번 결정 D-101 ~ D-105를 담았고, 조건절을 다르게 풀지 않았다.
- [x] Part I만 읽어도 완료 상태가 이해되고, 각 핵심 동작이 AC와 Technical Design에 연결된다.
- [x] AS-IS와 TO-BE가 같은 축으로 있고, Delta의 각 변경이 파일과 V에 추적된다.
- [x] 수치 · 전칭 표현 · 외부 규약 · 문서 앵커 · 기존 시험 인용을 실측했다. 재지 않은 것은 §10 선언 경계에 적었다.
- [x] AC 15건이 실행 가능한 동작 기준 · 시험 · 도달 경로를 가진다.
- [x] Baseline V의 노드 9개에 같은 레벨 REQUIRED pair가 있다. INHERITED 노드는 없다.
- [x] **보호 시험 원본 7개가 `tests/`에 있고 현재 코드에서 실패한다**(설계 커밋에 사본 없음). 0340의 시험은 현재 코드에서 통과한다.
- [x] §10 census 여섯이 미분류 0이고, 핵심 자리 7곳에 원문 인용과 좁은 oracle이 있고, 규칙 칸의 분기마다 UT 입력이 있다.
- [x] **시간 분배 합 236초 ≤ 600초**이고 `gate.mjs 0370 --dry-run`이 참조 구현을 붙인 트리에서 형식 오류 없이 읽는다.
- [x] 선언 경계는 잰 것과 재지 않은 것을 갈라 적었다. 열린 입력 집합 판정은 없다.
- [x] 사유가 늘어나는 기존 소비처(제품 코드 1 · 화면 3), 이벤트의 producer/consumer 의미, 상한을 확인했다. 되돌리기 어려운 결정은 없다.
- [x] INDEX `## 새 handoff 후보`에서 겹치는 행이 없음을 확인했다(0364 plan §10 → 채널, 0365 D6 · D8 · D9 → 전환). 사람 실기로 미룬 순수 로직이 없다.
- [x] 게이트 명령이 `app/AGENTS.md`의 제약 환경 가이드와 충돌하지 않는다.
- [x] `ACTIVE 결정 ↔ AC` 대조 결과를 §3 갱신 메모에 적었고, 산출물 문장 규칙을 지켰다.

---

> **[구현자 기입]** 이하는 구현 턴에서 채운다. 절차 정본은 [`handoff-impl/SKILL.md`](../../../.agents/skills/handoff-impl/SKILL.md).

## [구현자 기입] 구현 보고 (r1)

| 필드 | 내용 |
|---|---|
| 구현 보고 | `prototype.patch` 적용(28파일) + 보호 시험 사본 7파일 복사(0340 1파일 포함 8/8 `cmp` 바이트 동일). 새 생산 모듈 `app/src/agent/adapters/opencode/v2/{cli,server-profile,client,server,event-hub,text-feed,folders}.ts`, UT `v2/{server-profile,server,text-feed}.test.ts`, `incomplete` 사유·문구(`ipc.ts` · `registry.ts` · `i18n/resources/{ko,en}.ts`), 의존성(`@opencode/client` 2.6.7 `devDependencies`), 경계·배치 규칙(`eslint.config.mjs` · `harness-boundary.mjs` · `ui-thread-rules.mjs`), CLI 준비 도구(`app/scripts/opencode-cli.mjs`), Windows workflow, 문서 7건을 반영했다. |
| 게이트 결과 | [`evidence/gate/r1.md`](evidence/gate/r1.md) — **PASS** · 249s / 600s · 보호 8/8 동일 · pair 9/9 통과(VP-01 48.4s · VP-02 1.1s · VP-03 0.9s · VP-04 1.5s · VP-05 1.1s · VP-06 8.0s · VP-07 1.0s · VP-08 0.9s · VP-09 0.8s) · 변이 158개(red 158 · green 0 · SKIP 0) · 찾은 것 없음. |
| 설계 대비 차이 | 없음 — `prototype.patch` 그대로 적용했고 핵심 자리 좌표·등록 변이 문자열이 모두 일치했다. |
| Product/UX 파생 검토 | 전환 전까지 앱에 연결하지 않는다(`staged` 등록). 새 `incomplete` 사유는 `registry.ts` 포커스 재확인 및 `ko.ts`/`en.ts` 문구에 소비자가 있다. 할 일 안내 글의 화면 노출은 plan §6대로 전환에서 다룬다. |
| 발견 | `gate.mjs` 실행 전 shallow clone에 기준 커밋 `fd126d78`이 없어 `git fetch origin fd126d78bf348c8e3064c02198ac53ef879e3ef0`으로 받았다. `npm run lint`(`--fix`)가 무관한 기존 테스트 11파일을 건드려 `git checkout --`로 원복했다. |

- 테스트 파일 규칙: `check-test-budgets.mjs` OK(18 real-git suites ok · all budget sites scaled). 보호 사본 8/8 원본과 바이트 동일.
- CI: 로컬 대응 실행 완료 — `npm run lint` 0 errors(기존 warning 20건), `npm run typecheck`(node/web/test) OK, `check-ui-thread.mjs` OK, `check-doc-inventory.mjs --check` OK(9 items, 126 channels), `check-product-naming.mjs` OK(3286파일 · 허용 7항목), `check-test-budgets.mjs` OK. 전체 `ci.yml`과 Windows workflow는 push 후 GitHub Actions에서 확인한다.
- 대상 커밋: `(r1 구현 — 좌표는 INDEX)`

## [구현자 기입] 구현 보고 (r2)

| 필드 | 내용 |
|---|---|
| 구현 보고 | verify 1의 D1 · D2를 고쳤다.<br>- D1([`event-hub.ts`](../../../app/src/agent/adapters/opencode/v2/event-hub.ts)): `run()`이 `since + GIVE_UP_MS` 마감을 `connect(deadline)`에 넘기고, `server.connected`가 오기 전에는 `giveUp` 타이머가 마감에 `silent.abort()`를 호출한다. 연결되면 `clearTimeout(giveUp)`으로 해제해 정상 스트림은 `SILENCE_MS`(45초)만 적용된다.<br>- D2([`folders.ts`](../../../app/src/agent/adapters/opencode/v2/folders.ts)): `acquire()`에서 `folder.closing` 대기 루프를 `READY_MS`(30초)와 `this.deps.signal` · 호출자 `signal`로 묶어 `evict`가 끝나지 않아도 제한 시간에 실패하고 서버 종료 시 즉시 빠진다.<br>- 새 가짜 시계 UT: [`event-hub.test.ts`](../../../app/src/agent/adapters/opencode/v2/event-hub.test.ts)(처음부터 답 없음 · 10초/28초 거절 뒤 답 없음 · 연결 후 마감 해제 4케이스) · [`folders.test.ts`](../../../app/src/agent/adapters/opencode/v2/folders.test.ts)(`evict` 무한 대기 30초 실패 · 대기 중 서버 종료 즉시 실패 2케이스). 보호 시험 사본은 건드리지 않았다. |
| 게이트 결과 | [`evidence/gate/r2.md`](evidence/gate/r2.md) — **PASS** · 250s / 600s · 보호 8/8 동일 · pair 9/9 통과 · 변이 159개(red 158 · green 0 · SKIP 1) · 찾은 것 없음. SKIP 1건(`TM-event-hub.ts:54-if1@verify1`)은 D1 수정으로 54줄 원문(`this.connect()` → `this.connect(since + GIVE_UP_MS)`)이 바뀌어 생긴 것이며, 새 항 변이 `TM-event-hub.ts:54-if1`은 red로 잡혔다. |
| 설계 대비 차이 | 없음 — `verify.md`가 제시한 수정 방향과 일치하며 AC · D-102 · 등록 변이 문자열을 그대로 유지했다. |
| Product/UX 파생 검토 | 답 없는 재연결은 이제 AC14 · D-102대로 30초에 `lost`를 알리고, `evict`가 멈춘 폴더 재열기는 AC6 · D-102대로 30초에 `'제한 시간'` 오류로 실패한다. 연결된 상태에서는 `giveUp`을 지우므로 정상 연결을 30초에 끊지 않는다. |
| 발견 | `npm run lint`(`--fix`)가 무관한 기존 테스트 11파일을 건드려 `git checkout --`로 원복했다. |

- 테스트 파일 규칙: `check-test-budgets.mjs` OK(18 real-git suites ok · all budget sites scaled). 보호 사본 8/8 원본과 바이트 동일.
- CI: 로컬 대응 실행 완료 — 새 UT 2파일 6/6 passed, `npm run lint` 0 errors(기존 warning 20건, `event-hub.test.ts` 단독 eslint 통과), `npm run typecheck`(node/web/test) OK, `check-ui-thread.mjs` OK, `check-doc-inventory.mjs --check` OK(9 items, 126 channels), `check-product-naming.mjs` OK(3304파일 · 허용 7항목), `check-test-budgets.mjs` OK. 전체 `ci.yml`과 Windows workflow는 push 후 GitHub Actions에서 확인한다.
- 대상 커밋: `(r2 구현 — 좌표는 INDEX)`

## [구현자 기입] 구현 보고 (r3)

| 필드 | 내용 |
|---|---|
| 구현 보고 | verify 2의 D3(과 권고 N2)를 고쳤다.<br>- D3([`folders.ts`](../../../app/src/agent/adapters/opencode/v2/folders.ts)): `acquire()`에서 `deadline = Date.now() + READY_MS`를 잡고 `while (folder?.closing)`에 진입할 때만 마감 타이머와 결합 `waitSignal`을 만들어 `lease.ready(waitSignal)`까지 유지한다. 닫기 중이 아닌 빠른 경로에서는 `signal`을 그대로 넘겨 `prepare()`의 30초 오류 경로가 가려지지 않는다(`TM-folders.ts:130-ternary2@verify2` 회귀 없음). 먼저 온 호출자가 마감에 걸려도 `waitFor`가 공유 `owned.ready`를 취소하지 않는다.<br>- 새 가짜 시계 UT([`folders.test.ts`](../../../app/src/agent/adapters/opencode/v2/folders.test.ts), 6케이스 추가 → 파일 총 8케이스): 닫기 0/5/20/29초 후 준비 무한 대기 모두 30초 실패 · 닫기 후 먼저 온 호출자 타임아웃이 공유 준비를 끊지 않음 · 닫기 대기 중 호출자 abort 즉시 실패(N2). `check-test-budgets` 회피를 위해 수동 `resolveEvict`를 썼다. 보호 시험 사본은 건드리지 않았다. |
| 게이트 결과 | [`evidence/gate/r3.md`](evidence/gate/r3.md) — **PASS** · 235s / 600s · 보호 8/8 동일 · pair 9/9 통과 · 변이 161개(red 160 · green 0 · SKIP 1) · 찾은 것 없음. 첫 실행에서 `TM-folders.ts:130-ternary2@verify2`가 살아남아 `while (folder?.closing)` 안에서만 타이머를 켜도록 고쳐 재실행에서 red로 닫았다. SKIP 1건(`TM-folders.ts:90-if1@verify2`)은 `try` 경계와 `waitSignal` 생성 위치가 바뀐 결과다. |
| 설계 대비 차이 | 없음 — `verify.md`가 제시한 수정 방향과 일치하며 AC6 · D-102 · 등록 변이 문자열을 그대로 유지했다. |
| Product/UX 파생 검토 | 닫기 대기와 준비 대기를 합쳐 30초 안에 `'제한 시간'` 오류로 실패한다. 함께 기다리는 다른 대화의 준비는 취소되지 않으며, 닫기 대기 중 호출자 취소도 즉시 반영된다. |
| 발견 | 없음. |

- 테스트 파일 규칙: `check-test-budgets.mjs` OK(18 real-git suites ok · all budget sites scaled). 보호 사본 8/8 원본과 바이트 동일.
- CI: 로컬 대응 실행 완료 — `event-hub.test.ts` · `folders.test.ts` 12/12 passed, `eslint`(`folders.ts` · `folders.test.ts`) 0 errors · 0 warnings, `typecheck:node` · `typecheck:test` OK, `check-test-budgets.mjs` · `check-ui-thread.mjs` · `check-doc-inventory.mjs --check` · `check-product-naming.mjs` OK. 전체 `ci.yml`과 Windows workflow는 push 후 GitHub Actions에서 확인한다.
- 대상 커밋: `(r3 구현 — 좌표는 INDEX)`

---

## [검증자 기입] 파생 이슈

| # | 이슈 | 출처 | 처리 | 상태 |
|---|---|---|---|---|
| D1 | 다시 잇는 요청에 서버가 답하지 않으면 30초가 아니라 45~74초 뒤에 알린다(`event-hub.ts:58 · 71`) | [verify 1](verify.md) · AC14 · D-102 | 고침(구현자) | 닫힘 — r2 `1f1e2e77`, [verify 2](verify.md) |
| D2 | 닫는 중인 폴더를 다시 열 때 서버가 답하지 않으면 30초가 지나도 까닭을 알리지 않는다(`folders.ts:85-88 · 152-154`) | [verify 1](verify.md) · AC6 · D-102 | 고침(구현자) | 닫힘 — r2 `1f1e2e77`, [verify 2](verify.md) |
| N1 | 메타의 구현 주체(Claude)와 실제 구현자(`gemini`)가 다르다 | [verify 1](verify.md) | 불필요 — 사용자가 바꿀 수 있는 값이다 | 닫힘 |
| D3 | 닫는 중인 폴더를 다시 열면 닫기 대기와 준비 대기가 30초를 따로 세어 34~59초 뒤에 까닭을 알린다(`folders.ts:98-100 · 126-130`) | [verify 2](verify.md) · AC6 · D-102 | 고침(구현자) | 닫힘 — r3 `7bc4e6c5`, [verify 3](verify.md) |
| N2 | 닫기를 기다리다 그만두는 입력을 보는 시험이 없다(`folders.ts:91`) | [verify 2](verify.md) | 불필요 — 동작은 맞고 핵심 자리의 변이가 아니다. D3과 함께 잠그기를 권한다 | 닫힘 |
| N3 | 직전 변이 하나가 SKIP(`event-hub.ts:54`) | [verify 2](verify.md) | 불필요 — 원문이 바뀌었고 새 변이가 red다 | 닫힘 |
| N4 | `folders.ts:95 · 125`의 변이 둘이 시험을 통과한다 | [verify 3](verify.md) | 불필요 — 동작은 맞고 관측 결과가 달라지는 입력을 찾지 못했다 | 닫힘 |
| N5 | Linux에서는 `close()`가 풀린 뒤 2~4초 더 프로세스가 남는다 | [verify 3](verify.md) · AC13 | 불필요 — plan §8이 이미 잰 값이고 배포 타깃은 Windows다(D-011) | 닫힘 |
| N6 | 직전 변이 하나가 SKIP(`folders.ts:90`) | [verify 3](verify.md) | 불필요 — 원문이 바뀌었고 새 변이가 red다 | 닫힘 |
