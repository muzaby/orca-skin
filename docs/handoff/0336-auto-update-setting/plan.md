# Plan — 0336-auto-update-setting

> 절차 정본은 [`handoff-plan/SKILL.md`](../../../.agents/skills/handoff-plan/SKILL.md), 협업/상태 머신은 [`docs/handoff/AGENTS.md`](../AGENTS.md).
> 문서 순서가 계약이다: Part I Product & UX Contract → Part II Technical Design.

## 메타

| 항목 | 값 |
|---|---|
| slug | `0336-auto-update-setting` |
| 작성자 | Claude Code |
| 일자 | 2026-11-30 |
| 매핑 | 없음 |
| 상태 | READY (V1 + ΔV1) |
| V mode | `Baseline V` + `Delta V` |
| 기준 V | `V1` rev.2 @ `5d1c24ee` |
| 이번 V revision | `ΔV1` — verify 1 RETURN_TO_PLAN 정정(§20). 직전 `V1` rev.2 — EP-07 음성 검색 명령의 제외 glob 정정 |
| 유효 V | `V1 + ΔV1` |
| 구현 주체 | Claude — 구현 에이전트가 없는 세션에서 사용자가 이 세션에 직접 요청(`docs/handoff/AGENTS.md §역할 분담`) |

# Part I — Product & UX Contract

## 1. Context / 목표

- 해결하려는 문제: 업데이트 설정이 "주기 확인 켜기/끄기 + 주기 1·6·12·24시간"이라 사용자가 고를 필요 없는 값을 노출하고, 새 버전을 찾아도 언제나 사용자가 직접 내려받아 설치해야 한다. 헤더의 업데이트 진입점은 아이콘이라 눈에 띄지 않는다.
- 완료 후 달라지는 것: 설정에는 '자동 업데이트' 스위치 하나만 남는다. 켜져 있으면 앱 시작 시 찾은 새 버전을 앱을 열기 전에 내려받아 설치하고, 사용 중 찾은 새 버전은 헤더의 파란 '업데이트'/'UPDATE' 글자로만 알린다. 확인은 앱 시작 1회 + 6시간 주기로 고정된다.
- 성공을 사용자 관점에서 한 문장으로: 자동 업데이트를 켜 둔 사용자는 앱을 다시 켜기만 하면 최신 버전으로 들어간다.

## 2. 사용자 의도 / 요구 출처

| 구분 | 내용 | 출처 |
|---|---|---|
| 명시 요구 | "설정.일반.업데이트 하위 메뉴를 모두 제거하고, '자동 업데이트' 항목을 추가. 토글 스위치 배치." | 라이브 세션 2026-11-30 첫 턴 |
| 명시 요구 | "자동 업데이트 스위치를 끄면 수동 업데이트로 판정되며, 앱 시작 시 한번, 확인 주기는 6시간 강제로 설정할 것" | 같은 턴 |
| 명시 요구 | "앱 메뉴 상단의 업데이크 아이콘 제거 및 텍스트로 교체. Ko: '업데이트', en: 'UPDATE'. 폰트는 orcinus orca에서 취급하는 파란색 계열 폰트로" | 같은 턴 |
| 명시 요구(질의 답) | ON 동작: "앱 부팅 시 업데이트 버전 발견: 앱 시작 하지 않고 자동 다운로드 및 설치 진행. 앱 사용 중 새 버전 발견: 앱 상단에 업데이트 텍스트 표시만. 사용자가 원하면 틀릭 및 업데이크 가능. 아니면 재시작시에만 자동 업데이트 로직 수행" | 같은 세션 질의 1 |
| 명시 요구(질의 답) | 기본값: "켜짐 = 자동" (새 설치와 이 설정을 저장한 적 없는 기존 사용자 모두) | 같은 세션 질의 2 |
| 추론 의도 | "앱 시작 시 한번 + 6시간 강제"는 두 모드에 공통이다 — 주기 메뉴를 없애므로 ON 모드도 같은 확인 일정을 쓴다 | 첫 턴의 "하위 메뉴를 모두 제거" + 질의 1의 "재시작시에만 자동 업데이트 로직" |
| 추론 의도 | "파란색 계열 폰트" = 디자인 시스템 제어 선택 토큰 `text-selected`(white `#1f68bd` / dark `#8ec1ff`) | `docs/arch/frontend/design-system.md:52` · 파란 글자 액션 선례 `ForegroundShellActions.tsx:102`·`StatusLine.tsx:149` |

## 3. Decision Ledger

| ID | 결정 | 이유/조건 | 출처 | 상태 | 대체 관계 |
|---|---|---|---|---|---|
| D-001 | 설정 > 일반 > 업데이트 그룹의 기존 하위 행(자동 확인 토글 · 확인 주기 선택)을 모두 없애고 '자동 업데이트' 행 하나에 토글 스위치를 둔다 | "하위 메뉴를 모두 제거하고, '자동 업데이트' 항목을 추가. 토글 스위치 배치." | 사용자 첫 턴 | ACTIVE | — |
| D-002 | 스위치 OFF = 수동 업데이트 — 발견 시 헤더 진입점 → 업데이트 대화상자 → 사용자가 다운로드·재시작 설치(현재 흐름 그대로) | "끄면 수동 업데이트로 판정" | 사용자 첫 턴 | ACTIVE | — |
| D-003 | 업데이트 확인 일정 = 앱 시작 시 1회 + 6시간 주기, 사용자가 바꿀 수 없다. 두 모드 공통 | "앱 시작 시 한번, 확인 주기는 6시간 강제" · 공통 적용은 §2 추론 | 사용자 첫 턴 | ACTIVE | — |
| D-004 | ON + 앱 부팅 시 확인에서 새 버전 발견 → 메인 화면을 열지 않고 자동 다운로드 후 설치(재시작) | "앱 부팅 시 업데이트 버전 발견: 앱 시작 하지 않고 자동 다운로드 및 설치 진행" | 질의 1 답 | ACTIVE | — |
| D-005 | ON + 앱 사용 중 새 버전 발견 → 헤더에 업데이트 텍스트만 표시. 사용자가 누르면 대화상자로 업데이트, 누르지 않으면 다음 시작에서 D-004가 처리 | "앱 상단에 업데이트 텍스트 표시만. 사용자가 원하면 틀릭 및 업데이크 가능. 아니면 재시작시에만 자동 업데이트 로직 수행" | 질의 1 답 | ACTIVE | — |
| D-006 | 기본값 ON. 새 설치와 이 설정을 저장한 적 없는 기존 사용자 모두. 옛 `scheduler.updateCheck` 값은 새 설정으로 옮기지 않는다(주기 확인 on/off ≠ 자동 설치) | "켜짐 = 자동" · 질의 문구 "(새 설치와, 이 설정을 저장한 적 없는 기존 사용자 모두에 적용)" | 질의 2 답 | ACTIVE | — |
| D-007 | 헤더 업데이트 아이콘(다운로드 글리프 + 파란 점)을 없애고 텍스트 진입점으로 바꾼다. ko '업데이트', en 'UPDATE' | 사용자 문장 그대로 | 사용자 첫 턴 | ACTIVE | — |
| D-008 | 헤더 텍스트 색 = `text-selected` 토큰. hover/focus는 같은 계열 `bg-selected-soft`·`ring-selected` | "orcinus orca에서 취급하는 파란색 계열 폰트" — 제어 선택 토큰이 두 테마 값을 가진 유일한 파란 글자 토큰 | 사용자 첫 턴 + 설계 해석(§2) | ACTIVE | — |
| D-009 | 헤더 텍스트가 보이는 조건은 지금의 아이콘 조건과 같다: status ∈ {available, downloading, ready, installing}. 누르면 업데이트 대화상자 | 진입점 형태만 바꾸는 요구 — 노출 규칙 변경 요구 없음 | 설계 | ACTIVE | — |
| D-010 | 부팅 자동 설치 결정은 확인 시작부터 5초 안에 난다. 5초 안에 결과가 없으면 앱을 정상으로 열고, 그 뒤 발견은 '사용 중 발견'(D-005)으로 다룬다 | 오프라인·폐쇄망에서 피드 무응답이 앱 시작을 막지 않게 한다. 렌더러 부팅 경고 기준 3초·필수 단계 상한 10초(`app/boot/steps.ts:21-25`) 사이 값 | 설계 | ACTIVE | — |
| D-011 | 부팅 자동 설치의 다운로드가 실패하면 앱을 정상으로 열고, 업데이트를 'available'로 되돌려 헤더 텍스트로 수동 재시도할 수 있게 한다(실패 메시지는 `lastError`) | 사용자가 부르지 않은 작업의 실패는 UI를 흔들지 않는다는 기존 원칙(`updater.ts:117-118`) + 새 버전이 있다는 사실은 남긴다 | 설계 | ACTIVE | — |
| D-012 | 부팅 자동 설치 중 화면 = 부팅 화면 + 보이는 진행 문구(기존 `update.status.downloading` + 백분율 / `update.status.installing`) | "앱 시작 하지 않고" — 메인 화면 대신 무엇이 진행 중인지 보여야 한다. 새 문구 대신 대화상자 문구 재사용 | 설계 | ACTIVE | — |
| D-013 | 설치는 기존 수동 설치와 같은 경로 — 재시작 게이트 확인 후 `quitAndInstall(false, true)`(설치 뒤 새 버전 자동 실행) | 설치 경로를 둘로 만들지 않는다(`updater.ts:173-205`) | 설계 | ACTIVE | — |

### 갱신 메모

- 이번 턴에서 새로 추가된 결정: D-001~D-013 (V1).
- 변경된 결정: 없음. 기존 저장소 결정 중 바뀌는 것은 §16에 적는다(`autoDownload=false` 정책 · 0156 확인 주기 설정).
- 기존 ACTIVE 중 이번 턴에 언급되지 않았지만 유지되는 결정: 0304 D-002 "main-ready 전에는 `update.state`를 invoke하지 않는다" — 유지(§9 TO-BE는 main-ready 뒤 조회만 쓴다).
- **`ACTIVE 결정 ↔ AC` 대조**: 충돌 0. D-001↔AC1 · D-002↔AC8·AC9 · D-003↔AC3·AC4 · D-004↔AC5·AC14·AC16 · D-005↔AC9 · D-006↔AC2 · D-007·D-008·D-009↔AC17 · D-010↔AC7 · D-011↔AC10 · D-012↔AC16 · D-013↔AC5·AC11.

## 4. 요구 비판적 검토

| 질문 | 판단 | 근거 |
|---|---|---|
| 요구가 증상이 아니라 원인을 겨냥하는가 | 타당 | 수동 다운로드 강제는 `autoDownload=false` 고정 정책 때문이다(`updater.ts:92`) — 정책 자체를 모드로 바꾸는 요구다 |
| 이미 기존 코드가 충족하는가 | 아니오 | 부팅 확인은 호스트 준비 뒤라(`index.ts:450`) 렌더러가 이미 메인 화면에 들어간 뒤 결과가 온다 — "앱 시작 하지 않고"를 만들 지점이 없다 |
| 더 작은 해법이 있는가 | 검토함 — 렌더러가 부팅 뒤 직접 다운로드·설치를 부르는 안은 기각 | 렌더러는 셸의 부팅 확인이 시작됐는지 끝났는지 알 수 없다(`check()`는 진행 중이면 기다리지 않고 현재 상태를 돌려준다, `updater.ts:124-125`). 결정은 확인을 소유한 셸이 내린다 |
| 제거 요구 — 능력 자체가 없어도 되는가 | 예 | 주기 선택·주기 확인 끄기 능력은 D-003이 없앤다. 저장 키도 지운다(§9) |
| 선행 자료의 주장을 코드와 대조했는가 | 예 | 0156 "시작 시 1회 확인은 설정과 무관하게 항상" = `index.ts:450` 무조건 호출 확인. 0304 "update 조회 경쟁" — 업데이트 핸들러는 지금 창 생성 전에 셸이 등록한다(`index.ts:335` < `index.ts:426`) |
| ACTIVE 결정·기존 채택 결정과 충돌하는가 | 충돌 — 사용자 결정으로 대체 | `autoDownload=false`(TRD F11·runtime-ipc §3.1·IPC_CONTRACT §2.3-b·security.md·PRD OQ3) → ON 모드의 부팅 자동 설치로 바뀐다. 0156 확인 주기 설정은 삭제 |

- 사용자에게 올릴 결정: 없음(ON 동작·기본값은 이번 세션 질의로 닫음).
- 코드 조사로 닫은 사실: 셸 채널은 창 생성 전에 등록된다 · 설정 zod 객체는 모르는 키를 지운다(옛 키 자동 정리, §8) · 셸은 데이터 호스트의 `ready` 메시지로 설정 사본을 받는다(`host-protocol.ts:34`).

## 5. 동작 / 사용자 흐름

```text
[앱 실행]
  → 셸: 창(부팅 화면) + 두 호스트 기동 + 업데이트 확인 1회 — 모두 병렬
  → 데이터 호스트 준비: 자동 업데이트 설정값을 셸에 알림
  ├ OFF ─────────────────────────────→ 앱 열림. 새 버전이면 헤더 '업데이트'
  └ ON  → 확인 결과(최대 5초) 대기
          ├ 새 버전 없음 / 실패 / 5초 초과 ─→ 앱 열림
          └ 새 버전 ─→ 부팅 화면에 "업데이트 다운로드 중… N%" → "업데이트 설치를 시작합니다…"
                       → 설치 → 새 버전으로 재실행
                       ↘ 다운로드 실패 → 앱 열림 + 헤더 '업데이트'(수동 재시도)
[앱 사용 중, 6시간마다 확인]
  → 새 버전 → 헤더 '업데이트'(파란 글자)만. 누르면 대화상자 → 다운로드 → 재시작 설치
```

### 상태와 전이

| 시작 상태/이벤트 | 시스템 동작 | 사용자/소비자에게 보이는 결과 |
|---|---|---|
| 셸 시작 | 부팅 게이트 `pending`, 확인 1회 시작 | 부팅 화면 |
| 데이터 호스트 준비 + OFF | 게이트 `open` | 부팅 단계가 끝나면 메인 화면 |
| ON + 확인 결과 `available` (5초 안) | 게이트 `installing`, 다운로드 시작 | 부팅 화면 + 진행 문구·백분율 |
| ON + 결과 없음·실패·피드 미구성·미패키지 | 게이트 `open` | 메인 화면 |
| ON + 5초 초과 | 게이트 `open`. 늦게 온 `available`은 자동 다운로드하지 않음 | 메인 화면, 나중에 헤더 '업데이트' |
| `installing` + 다운로드 완료 + 재시작 게이트 열림 | `quitAndInstall(false, true)` | 설치 프로그램 → 새 버전 실행 |
| `installing` + 재시작 게이트 막힘 | 대기, 게이트 재계산 때 재시도 | 부팅 화면 "설치를 시작합니다…" 유지 |
| `installing` + 다운로드 실패 | 게이트 `open`, status `available`, `lastError` | 메인 화면 + 헤더 '업데이트' |
| `installing` + 설치 내부 오류 | 게이트 `open`(status는 컨트롤러가 `error`로 둠) | 메인 화면 |
| 호스트 기동 실패 | 게이트 `open` | 기존 부팅 실패 화면 |
| 주기 확인(6시간) `available` | 게이트 그대로(`open`), 다운로드 0 | 헤더 '업데이트' |

### 파생 UX / 엣지케이스

- loading / empty / error: 부팅 자동 설치 중 진행 문구가 보인다. 다운로드 실패는 화면에 오류를 띄우지 않고 헤더 진입점으로 남긴다(D-011).
- cancel / retry / close / restart: 부팅 자동 설치는 취소 수단이 없다(앱이 열리지 않은 상태). 창 닫기는 기존 트레이 상주 규칙을 따르고 설치는 계속된다. 데이터 호스트 재기동으로 오는 두 번째 `ready`는 모드를 다시 정하지 않는다.
- concurrency / multi-session: 부팅 자동 설치 중엔 메인 화면이 없어 턴이 시작되지 않는다. 재시작 게이트는 그대로 확인한다(D-013).
- keyboard / a11y / theme: 헤더 진입점은 `<button>` + 보이는 글자가 접근성 이름이다. 내려받기·설치 중엔 `aria-busy`. 두 테마에서 `text-selected` 값이 다르다.
- 외부환경/오프라인/폐쇄망: 피드 무응답은 5초 뒤 앱을 연다(D-010). 피드 미구성(폐쇄망 배포)·dev 실행은 확인이 곧바로 끝나 게이트가 열린다.

## 6. 범위 / 비범위

- **범위**: 설정 행·저장 키 교체 · 주기 6시간 고정 · 셸 부팅 게이트 + ON 모드 부팅 자동 설치 · 렌더러 최상위 화면의 업데이트 프레임 · 헤더 텍스트 진입점 · ko/en 문구 · 현재 문서(TRD·PRD·IPC_CONTRACT·arch·guides·카탈로그) 갱신.
- **비범위**: 업데이트 대화상자 내용 · 릴리스 채널·코드 서명 · 사용 중 발견 시 자동 다운로드(사용자가 원치 않음, D-005) · 부팅 자동 설치의 취소 UI.

| 미룬 항목 | 나중에 하면 더 비싼가 | 처리 |
|---|---|---|
| 부팅 자동 설치 취소 | 아니오 | 후속(요구 시) |
| 5초 상한 조정 | 아니오 — 상수 하나 | 후속 |
| 저장 키 이름 `autoUpdate` | **예 — 설정 파일 스키마** | 지금 확정(§10) |

## 7. Requirements / Acceptance — `R ↔ AT`

| R | AT / AC | 동작 기준 | 검증 수단 — 무엇을 단언하는가 | 프로덕션 도달 경로 |
|---|---|---|---|---|
| R-01 | AT-01 / AC1 | 설정 > 일반 > 업데이트 그룹에 '자동 업데이트' 행 하나와 스위치만 있고 '자동 확인'·'확인 주기' 행은 없다. 스위치는 저장값을 보여 주고 누르면 반대 값을 저장하며 저장 실패 시 되돌린다 | `generalTab.render.test.ts`: 업데이트 그룹 행 라벨 = ['자동 업데이트'] · 옛 라벨 0 / `generalTab.autoUpdate.test.ts`(신규, fakeHooks): 저장값 false → `aria-checked=false` · 클릭 → `set({autoUpdate:true})` 1회 · 실패 → 원래 값 + `saveFailed` 보고 | `SettingsModal` → `GeneralTab` → `useAutoUpdateSetting` → `settingsApi.set` |
| R-02 | AT-02 / AC2 | 설정 `autoUpdate`는 기본 true다. 저장값이 없거나 boolean이 아니면 true, 디스크의 옛 `scheduler.updateCheck`는 로드 후 사라진다. 패치 `{autoUpdate:false}`는 저장되고 형제 설정을 바꾸지 않는다 | `settings-store.test.ts`: 기본 true · `{scheduler:{updateCheck:{enabled:false,intervalHours:24}}}` 디스크 → `autoUpdate===true` + raw에 `updateCheck` 없음 · `'yes'` → true · 패치 false → false + `usageRecompute` 보존 | `SettingsStore.load/patch` → `migrateRawSettings` |
| R-03 | AT-03 / AC3 | 데이터 호스트 스케줄러는 `update-check`를 설정과 무관하게 6시간 간격으로 예약한다 — 6시간에 1회, 12시간에 2회. 설정 재적용이 주기를 끄거나 바꾸지 않는다 | `scheduler.test.ts`: `applySettings({usageRecompute})` → 6h 1회 · 12h 2회 · 재적용 후에도 계속 | `DataBootstrap` → `scheduler.applySettings` → `update-check` → 셸 `update.check` |
| R-04 | AT-04 / AC4 | 셸은 앱 시작 때 모드와 무관하게 업데이트 확인을 정확히 1회 백그라운드로 시작하고, 호스트 준비 뒤의 두 번째 시작 확인은 없다 | `update-boot-gate.test.ts`(신규): `start()` → 포트 `check(true)` 1회 · `mode`·`hostsReady` 뒤에도 1회 | `index.ts` `app.whenReady` → `bootGate.start()` |
| R-05 | AT-05 / AC5 | ON + 시작 확인 결과가 `available`이면 게이트가 `installing`이 되고 다운로드를 1회 부른 뒤, 성공하면 설치를 1회 부른다 | `update-boot-gate.test.ts`: check→available · `mode(true)` → publish 순서 [`installing`] · download 1 · install 1 · 이후 publish 없음 | 셸 부팅 게이트 → `UpdateController.download/quitAndInstall` |
| R-06 | AT-06 / AC6 | ON + 시작 확인이 `not-available`·`check-failed`·`feed-not-configured`·예외면 게이트 `open`, 다운로드 0 | 같은 파일: 네 입력 각각 → publish [`open`] · download 0 | 같음 |
| R-07 | AT-07 / AC7 | ON + 확인 시작 후 5초 안에 결과가 없으면 게이트 `open`. 그 뒤 `available`이 와도 다운로드 0. 5초 전에 결과가 오면 상한 타이머는 결정에 쓰이지 않는다 | 같은 파일(가짜 타이머): 4999ms 아직 `pending` · 5000ms `open` · 늦은 available → download 0 / 결과 먼저 → 타이머 경과 후 publish 추가 0 | 같음 |
| R-08 | AT-08 / AC8 | OFF 모드는 확인 결과와 무관하게 모드를 받는 즉시 게이트 `open`, 다운로드 0 | 같은 파일: `mode(false)` 결과 전·후(available) 두 순서 → [`open`] · download 0 | 같음 |
| R-09 | AT-09 / AC9 | 게이트가 `open`된 뒤의 발견(주기 확인)은 두 모드 모두 자동 다운로드하지 않고 status `available`로만 남는다 | 같은 파일: open 뒤 포트 상태 available → download 0 / 컨트롤러는 기존대로 `available`(변경 없음) | 셸 `onUpdateCheck` → `updates.check(true)` |
| R-10 | AT-10 / AC10 | 부팅 자동 설치의 다운로드가 실패하면 게이트 `open` + status `available` + `lastError`=실패 메시지, 설치 0 | 같은 파일: download `{ok:false, state:{error:'net'}}` → `restoreAvailable('net')` 1 · publish [`installing`,`open`] · install 0 | 같음 |
| R-11 | AT-11 / AC11 | 설치가 `not-idle`이면 `installing`을 유지하고, 게이트 재계산에서 설치 가능이 되면 설치를 1회 더 부른다. 설치가 `internal-error`·`not-ready`면 게이트 `open` | 같은 파일: install not-idle → `gateRefreshed()`(canInstall false) 0회 추가 → (true) 1회 추가 / internal-error → [`installing`,`open`] | `index.ts` 게이트 재계산 → `bootGate.gateRefreshed()` |
| R-12 | AT-12 / AC12 | 호스트 기동이 실패하면 `pending`·`installing` 게이트는 `open`이 된다. 데이터 호스트의 두 번째 `ready`는 모드를 다시 정하지 않는다. `ready`에 모드가 없으면 호스트 준비 시 기본값 ON으로 정한다 | 같은 파일: `hostsFailed()` → `open` / `mode(false)` 후 `mode(true)` → 결과 available이어도 download 0 / `hostsReady()`만 → ON 경로 | `index.ts` `boot.whenReady()` reject·resolve |
| R-13 | AT-13 / AC13 | 데이터 호스트 `ready` 메시지는 현재 설정의 `autoUpdate`를 싣고, 셸 수신부는 그 값으로 모드 콜백을 1회 부른다(에이전트 호스트 `ready`·`shell.mirror`는 부르지 않음) | `shell-locale.test.ts`: `shellReadyMessage({uiLocale:'en',autoUpdate:false})` → `{type:'ready',mirror:{uiLocale:'en'},autoUpdate:false}` / `host-link.test.ts`: ready+false → 콜백(false) 1 · ready 모드 없음 → 0 · shell.mirror → 0 | `DataBootstrap.readyMessage` → `createHostMessageSink` → `onBootUpdateMode` |
| R-14 | AT-14 / AC14 | 최상위 화면: 게이트 `installing`이면 부팅 실패보다 먼저 '업데이트 중' 프레임, `pending`이면 부팅이 끝났어도 대기 프레임, `open`이면 기존 순서 | `rootFrame.test.ts`: (failed, installing)→`updating` · (ready, gate 통과, pending)→`waiting` · (ready, 통과, open)→`app` · 기존 케이스 유지 | `RootGate` → `rootFrame` |
| R-15 | AT-15 / AC15 | 렌더러 업데이트 상태는 처음 `boot:'pending'`이고, main-ready 뒤 조회가 실패하면 `open`으로 연다. 더미 업데이트 끄기는 `open`으로 되돌린다. main-ready 전엔 조회하지 않는다(0304 유지) | `updateStore.bootGate.test.ts`: 초기 pending · 조회 reject → boot `open` + actionError / `setDummy(false)` → boot open / 기존 0304 케이스 유지 | `UpdateProvider` → `initUpdate` |
| R-16 | AT-16 / AC16 | '업데이트 중' 화면은 부팅 화면과 같은 틀에 보이는 진행 문구를 둔다: downloading → "업데이트 다운로드 중… N%", ready·installing → "업데이트 설치를 시작합니다…", 그 밖 → "업데이트 다운로드 중…" | `BootScreen.render.test.ts`(신규, renderToStaticMarkup): 세 status 입력별 문구·백분율 · `role="status"` 안 / ko·en | `RootGate` → `BootScreen variant="updating"` |
| R-17 | AT-17 / AC17 | 헤더: status ∈ {available, downloading, ready, installing}이면 아이콘 대신 보이는 글자 버튼 ko '업데이트' / en 'UPDATE'(`text-selected`), 누르면 업데이트 대화상자를 연다. downloading·installing은 `aria-busy="true"`. idle·checking·error면 없음. 다운로드 아이콘·파란 점은 없다 | `UpdateHeaderEntry.render.test.ts`(신규): 7 status 입력별 존재·글자·클래스·aria-busy · en 'UPDATE' / 클릭 → `dialogOpen` true(fakeHooks) / `Header.tsx`에 `leadingIcon="download"` 0 | `Header` → `UpdateHeaderEntry` → `updateActions.openDialog` |
| R-18 | AT-18 / AC18 | 현재 문서가 새 동작을 서술한다 — 옛 `updateCheck`·`intervalHours`·"`autoDownload=false` — 다운로드·설치 모두 사용자 명시 액션" 서술이 현재 문서(archive·handoff·etc·spec 제외)에 없고 `autoUpdate`·`UpdateState.boot`가 정본 문서에 있다 | `gate:rg` 음성(§10 EP-07) + 양성 rg · `check-doc-inventory --check` 통과 | 문서 |
| R-19 | AT-19 / AC19 | Windows 설치본 실기: ON 부팅 자동 설치 → 새 버전 실행 · 사용 중 발견 → 헤더 글자만 · OFF → 수동 대화상자 흐름 · 두 테마 헤더 글자 색 | 사람 실기 — 패키지·실제 릴리스 피드 필요 | 설치본 |

### AC 검증 주의사항

- 기존 테스트 재사용: `generalTab.render.test.ts:63`의 그룹 제목 순서(`['업데이트','Claude','OpenCode']`) 유지 · `rootFrame.test.ts`·`updateStore.bootGate.test.ts`(0304) 기존 케이스 유지 확인 — 둘 다 존재 확인함.
- 사람 실기 항목: AC19만. 실제 electron-updater 다운로드·NSIS 설치·재실행은 패키지된 앱 + 게시된 릴리스가 필요하다. 결정 로직은 전부 AC4~AC12 순수 테스트로 내렸다.
- N회 기준: AC4 "확인 1회" — sink `updates.check(` 프로덕션 호출부 전수 `rg -n "updates\.check\(" app/src/main --glob '!*.test.*'` → TO-BE 2건(셸 주기 확인 `index.ts` `onUpdateCheck` · 부팅 게이트 포트) + 핸들러 1건(`handlers/update.ts` `ctx.updates.check(false)` — 사용자 명시). AC4는 부팅 게이트가 내는 호출만 단언한다.
- 총량/0건 기준: AC18 음성 rg는 이력 디렉터리(`docs/archive`·`docs/handoff`·`docs/etc`·`docs/spec`)를 술어에서 뺀다.

## 7-A. V / Trace Matrix

- V mode 판정: Baseline V — 상속할 명시 V 없음(0156·0084~0086은 V 이전 handoff).
- 기준 V 상속 근거: 없음.
- `SUPERSEDED`로 분해한 pair: 해당 없음.
- 변경이 시작되는 수준: Baseline이라 해당 없음.

### Node registry

| Node | 레벨 | 계약 / 본문 절 | provenance | 기준선 출처 / 대체 node |
|---|---|---|---|---|
| R-01 | R | §7 AC1 설정 행 | NEW | — |
| R-02 | R | §7 AC2 저장 키 | NEW | — |
| R-03 | R | §7 AC3 6시간 고정 | NEW | — |
| R-04~R-12 | R | §7 AC4~AC12 부팅 게이트 | NEW | — |
| R-14~R-16 | R | §7 AC14~AC16 업데이트 화면 | NEW | — |
| R-17 | R | §7 AC17 헤더 글자 | NEW | — |
| R-18 | R | §7 AC18 문서 | NEW | — |
| R-19 | R | §7 AC19 실기 | NEW | — |
| AT-01~AT-19 | AT | §7 검증 수단 열 | NEW | — |
| SD-01 | SD | §5 부팅 흐름 — 셸 게이트 `pending → installing/open` · 렌더러 프레임 | NEW | — |
| AR-01 | AR | §9 데이터 호스트 `ready.autoUpdate` → 셸 수신부 → 부팅 게이트 | NEW | — |
| AR-02 | AR | §9 셸 `UpdateState.boot` → 브로드캐스트/조회 → 렌더러 store → `rootFrame` | NEW | — |
| AR-03 | AR | §9 설정 `autoUpdate` 렌더러 → `settings:set` → 저장소 | NEW | — |
| MD-01 | MD | §10 `UpdateBootGate` 결정 규칙 | NEW | — |
| MD-02 | MD | §10 `Scheduler.applySettings` 고정 주기 | NEW | — |
| MD-03 | MD | §10 `SettingsSchema.autoUpdate` | NEW | — |
| MD-04 | MD | §10 `rootFrame` 순서 | NEW | — |
| MD-05 | MD | §10 렌더러 store `boot` 초기·실패 | NEW | — |
| MD-06 | MD | §10 `UpdateHeaderEntry`·`BootScreen` 표시 규칙 | NEW | — |

### Pair registry

| Pair | left ↔ right | requiredness | production path `start → edges → end` | 직접 evidence oracle (자리별 좌표) | 선택적 적대 증거 | §10 강제 지점 전수 |
|---|---|---|---|---|---|---|
| VP-01 | R-01 ↔ AT-01 | REQUIRED | `GeneralTab` 렌더 → `useAutoUpdateSetting` get → Toggle `on` → click → `set({autoUpdate})` → 실패 rollback | `generalTab.render.test.ts` 신규 케이스 '업데이트 그룹은 자동 업데이트 행 하나다' · `generalTab.autoUpdate.test.ts` '저장값 표시·반대 값 저장·실패 되돌림'(입력: 저장값 false·true 두 값, set reject) | not selected — 직접 상호작용 관측 | EP-01 (3) |
| VP-02 | R-02 ↔ AT-02 | REQUIRED | 디스크 raw → `migrateRawSettings` → `SettingsSchema` → `getAll().autoUpdate` / `patch` → `mergeSettings` | `settings-store.test.ts` 신규 'autoUpdate 기본 true · 옛 updateCheck 정리 · 손상값 true · 패치 보존' | not selected | EP-02 (3) |
| VP-03 | R-03 ↔ AT-03 | REQUIRED | `applySettings` → `schedule('update-check', 고정 spec)` → interval → action | `scheduler.test.ts` 수정 케이스 '업데이트 확인은 6시간 고정 주기다'(6h·12h·재적용) | required — `UPDATE_CHECK_INTERVAL_MS`를 `1h`로 바꾸는 변이(다른 값)·`enabled:false` 변이(고정값) — 고정 주기 불변식의 방향 확인 | EP-03 (1) |
| VP-04 | R-04~R-12 ↔ AT-04~AT-12 | REQUIRED | `start` → `check` settle / timer → `mode` → decide → publish → download → install / restoreAvailable / gateRefreshed / hostsFailed | `update-boot-gate.test.ts` 신규 — 규칙 칸 분기 B1~B12(§10 EP-04)마다 한 케이스 | required — 규칙 칸 분기마다 그 분기만 지우는 변이(⑦) + 5000을 다른 값으로 | EP-04 (12 분기) |
| VP-05 | SD-01 ↔ ST-01 | REQUIRED | 셸 `whenReady` → `bootGate.start` → 데이터 `ready` → `onBootUpdateMode` → 게이트 → `UpdateState.boot` 브로드캐스트 → 렌더러 `rootFrame` | 하위 좌표 합성: edge `start`→VP-04 B1 · `ready`→`onBootUpdateMode` VP-06 · 게이트→`boot` 브로드캐스트 `updater.boot.test.ts` 'setBootGate가 boot를 바꾸고 알린다' · store→프레임 VP-07. `index.ts` 배선 4자리는 AC19 실기(§10 경계) | not selected | EP-05 (4 — 경계) |
| VP-06 | AR-01 ↔ IT-01 | REQUIRED | `DataBootstrap.readyMessage` → `shellReadyMessage(settings)` → `HostToShellSchema` → `createHostMessageSink` `ready` → `onBootUpdateMode` | `shell-locale.test.ts` 신규 'ready 메시지는 autoUpdate를 싣는다'(false·true 두 값) · `host-link.test.ts` 신규 'ready.autoUpdate → onBootUpdateMode'(false · 없음 · shell.mirror · 에이전트 ready) | not selected | EP-06 (2) |
| VP-07 | AR-02 ↔ IT-02 | REQUIRED | `UpdateController.setBootGate` → `broadcastUpdateState` / `getState` → `updateApi` → store `state.boot` → `rootFrame` → `BootScreen` | `updater.boot.test.ts`(신규, electron·send mock) '초기 pending · setBootGate 알림 · restoreAvailable' · `updateStore.bootGate.test.ts` 신규 케이스 · `rootFrame.test.ts` 신규 케이스 · `BootScreen.render.test.ts` | not selected | EP-08 (4) |
| VP-08 | AR-03 ↔ IT-03 | REQUIRED | `useAutoUpdateSetting` → `settingsApi.set({autoUpdate})` → `SettingsPatchSchema` → `SettingsStore.patch` | VP-01 좌표(렌더러 쪽 patch 인자) + `settings-store.test.ts` 패치 케이스(저장소 쪽) · `SettingsPatchSchema.parse({autoUpdate:false})` 단언 | not selected | EP-02 공유 |
| VP-09 | R-17 ↔ AT-17 | REQUIRED | `Header` → `UpdateHeaderEntry` → `useUpdateState` → 보임 규칙 → `<button>` → `openDialog` | `UpdateHeaderEntry.render.test.ts` 7 status · en · 클릭 | required — 보임 집합에서 한 status를 빼는 변이(제거)·`text-selected`를 `text-ink2`로(다른 값) | EP-09 (2) |
| VP-10 | R-18 ↔ AT-18 | REQUIRED | 문서 | `gate:` EP-07 음성·양성 rg · `node scripts/check-doc-inventory.mjs --check` | not selected | EP-07 (1) |
| VP-11 | R-19 ↔ AT-19 | REQUIRED | 설치본 | 사람 실기 | — | 0 — 실기 |

### 현재 변경의 운영 gate

| Gate | 이번 변경 산출물에 적용되는 이유 | 증거 / 명령 | 실패 범위 |
|---|---|---|---|
| app 정적 | `app/**` 변경 | `npm run lint` · `npm run typecheck` | 현재 변경 유발만 blocking |
| app 가드 | 테스트·설정·문서 변경 | `node scripts/check-migrations-appendonly.mjs` · `check-doc-inventory.mjs --check` · `check-product-naming.mjs` · `check-test-budgets.mjs` · `check-ui-thread.mjs` · `check-compositor-rules.mjs` | 같음 |
| app 테스트 | 테스트 추가·수정 | 파일 필터 없는 `./node_modules/.bin/vitest run` · `node --test scripts/*.test.mjs` | 변경 전 실패 집합과 차집합 ∅ + 환경 원인만 기준선 |
| app 빌드 스모크 | 호스트 프로토콜(`ready`) 변경 | `npx electron-vite build && node scripts/smoke-hosts.mjs && node scripts/smoke-preload.mjs out/preload` | 환경(ABI·egress) 서명이면 분리 보고 |
| message-bus | 커밋 trailer | `git log -1 --format='%(trailers:only=true)'` | 파싱 0건이면 blocking |

---

# Part II — Technical Design

## 8. Research — 현재 코드와 계약

| 발견 / 제약 | 근거 |
|---|---|
| 업데이트 행 2개(자동 확인 토글 · 확인 주기 select)가 `scheduler.updateCheck`에 바인딩 | `features/settings/components/GeneralTab.tsx:268-294` · `hooks/useUpdateCheckSetting.ts` |
| 컨트롤러는 생성 시 `autoDownload=false` 고정, 부팅 확인은 호스트 준비 뒤 1회 | `main/app/updater.ts:92` · `main/index.ts:450` |
| 주기 확인은 데이터 호스트 스케줄러가 설정의 `enabled`·`intervalHours`로 예약 → 셸에 `update.check` | `features/scheduler/scheduler.ts:69-72` · `app/data-host/bootstrap.ts:487-489` · `app/shell/host-link.ts:45-47` |
| 셸은 업데이트 핸들러를 창 생성 전에 등록하고 렌더러는 셸 채널을 `bridge`로 보낸다 | `main/index.ts:335` < `:426` · `renderer/.../transport/oo.ts:160-163` · `shared/channel-owner.ts:132-137` |
| 데이터 호스트 `ready`는 `mirror:{uiLocale}`를 싣고 셸은 첫 준비 전에 이 값을 읽지 못한다 | `app/data-host/bootstrap.ts:578` · `shared/host-protocol.ts:28-36` |
| 설정 zod 객체는 모르는 키를 지우고, 로드 결과를 raw로 다시 쓴다 → 스키마에서 키를 빼면 옛 값이 첫 로드에 사라진다 | `infra/settings-migration.ts:51-60` · `infra/settings-store.ts:54-60` |
| 재시작 게이트: 진행 중 턴 또는 데이터 호스트 미준비면 설치 불가 | `main/index.ts:320-333` · `shared/update-restart.ts` |
| 렌더러 최상위 화면은 순수 `rootFrame`이 고른다. `UpdateProvider`는 `RootGate` 위에서 mount 시 구독, main-ready 뒤 1회 조회 | `renderer/src/app/rootFrame.ts` · `App.tsx:19` · `features/update/store/updateStore.ts:151-165` |
| 파란 글자 액션 선례: `text-selected` + `hover:bg-selected-soft` + `focus-visible:ring-selected` | `transcript/ForegroundShellActions.tsx:102` · `transcript/StatusLine.tsx:149` |
| `Button`의 글자색은 variant 표가 고정한다(`uncontained: text-t6`) — className 덮기는 Tailwind 순서 의존 | `shared/ui/Button.tsx:51-61` |
| GeneralTab 상호작용 테스트 하네스(fakeHooks·fakeDom)와 정적 렌더 테스트가 이미 있다 | `generalTab.interaction.test.ts` · `generalTab.render.test.ts` |

### 전수 조사

| 대상 | 검색/방법 | N | 의미 |
|---|---|---:|---|
| 옛 설정 심볼 소비처(테스트 포함) | `rg -n "updateCheck\b\|intervalHours\|UPDATE_CHECK_INTERVAL_HOURS\|DEFAULT_UPDATE_CHECK\|SchedulerUpdateCheck" app/src app/scripts -g '!CHANNELS'` 중 채널 `CHANNELS.updateCheck`·`updateCheck: 'oo:update:check'`·`updateCheck: 'shell'`·`channel-owner.test.ts:27` 제외 | 14 파일 | `ipc.ts` · `protocol.ts` · `settings-store.ts(.test)` · `scheduler.ts(.test)` · `GeneralTab.tsx` · `useUpdateCheckSetting.ts` · `reportSites.registry.test.ts` · `scripts/fixtures/opencode-ui/native.ts` · `channel-owner.ts`(채널, 제외) — 전부 §11에서 처리 |
| `updates.check(` 프로덕션 호출부 | `rg -n "updates\.check\(" app/src/main -g '!*.test.*'` | 3 | `handlers/update.ts:8`(사용자) · `index.ts:371`(주기) · `index.ts:450`(부팅 — 제거, 게이트로 이동) |
| `updates.refreshGate()` 호출부 | `rg -n "refreshGate\(" app/src/main -g '!*.test.*'` | 2 | `index.ts:334`(수명 변화) · `index.ts:404`(데이터 준비) — 둘 다 게이트 재계산 통지 지점 |
| 헤더 업데이트 진입점 | `rg -n "header.update" app/src/renderer` | 1 | `app/Header.tsx:105` |
| 문서의 옛 서술 | `rg -n "updateCheck\|intervalHours\|autoDownload" docs -g '!**/archive/**' -g '!**/handoff/**' -g '!**/etc/**' -g '!**/spec/**'` | 15줄 / 10파일 | §18 문서 목록 |
| `ShellMirror`·`ready` 생산자 | `rg -n "type: 'ready'" app/src/main -g '!*.test.*'` | 2 | 데이터 호스트 `bootstrap.ts:578` · 에이전트 호스트(미러 없음) |

### 수치 / 전칭 표현 검산

- 재측정 수치: 렌더러 부팅 경고 3000ms · 필수 상한 10000ms(`app/boot/steps.ts:21-25`) — D-010의 5000ms는 그 사이.
- "업데이트 핸들러는 창 생성 전 등록" — `index.ts:335 registerUpdateHandlers` · `:426 createWindow` 순서 확인.
- 문서 앵커: `docs/arch/backend/runtime-ipc.md §3.1` · `docs/IPC_CONTRACT.md §2.3-b` 존재 확인.

## 9. Architecture / Data & Control Flow — AS-IS → TO-BE

### AS-IS — 현재 구조와 문제 발생 경로

- 관련 V node: `SD-01`, `AR-01`, `AR-02`
- 현재 책임 소유자: 셸 `UpdateController`(확인·다운로드·설치), 데이터 호스트 스케줄러(주기), 렌더러(헤더 아이콘·대화상자).
- 문제의 직접 원인: 부팅 확인이 호스트 준비 뒤라 렌더러가 메인 화면에 먼저 들어간다. 다운로드는 늘 사용자 클릭이다.

```text
셸 whenReady → 창 → hosts start ─┐
                                 ├→ boot.whenReady → updates.check(true) → status available
렌더러 main-ready ←──────────────┘                                     → 헤더 아이콘 → 대화상자 → download → quitAndInstall
데이터 스케줄러 (settings.updateCheck.enabled, intervalHours) → update.check → updates.check(true)
```

### TO-BE — 변경 후 목표 구조와 동작 경로

- 관련 V node: `SD-01`, `AR-01`, `AR-02`, `AR-03`
- 변경 후 책임 소유자: 부팅 자동 설치 결정 = 셸의 순수 모듈 `UpdateBootGate`(`app/update-boot-gate.ts`). 컨트롤러는 게이트 값을 `UpdateState.boot`로 알린다. 렌더러는 `boot`로 최상위 프레임만 고른다.
- 유지: 다운로드·설치 메서드·재시작 게이트·대화상자·0304 main-ready 뒤 조회. 제거: 확인 주기 설정·호스트 준비 뒤 부팅 확인 호출. 신설: 부팅 게이트·`ready.autoUpdate`·`UpdateState.boot`·업데이트 프레임·헤더 글자 컴포넌트.

```text
셸 whenReady → UpdateController(boot:'pending') → bootGate.start() ─ check(true) ─┐
            → 창 → hosts start → 데이터 ready{autoUpdate} → bootGate.mode(auto) ──┤
                                                                                  ↓ decide
     OFF → publish('open') ; ON+available(≤5s) → publish('installing') → download → install(gate 재계산 재시도)
     ON+그 밖 / 5s 초과 / 다운로드 실패 / 호스트 실패 → publish('open')
publish → updates.setBootGate → broadcastUpdateState ─→ 렌더러 store.state.boot → rootFrame
     'installing' → BootScreen(updating, 진행 문구) / 'pending' → 대기 / 'open' → 기존 순서
데이터 스케줄러 → update-check 고정 6h → update.check → updates.check(true) → available → 헤더 '업데이트'
```

### AS-IS → TO-BE Delta

| 비교 축 | AS-IS | TO-BE | 변경 이유 | V / 구현·검증 연결 |
|---|---|---|---|---|
| 책임/소유권 | 부팅 확인 호출은 `index.ts` 한 줄 | `UpdateBootGate`가 확인 시작·결정·자동 설치 | D-004·D-010 | MD-01 / VP-04 · `update-boot-gate.ts` |
| data/control flow | 확인 → 표시만 | 확인 ∥ 호스트 기동 → 모드 → 결정 → (자동 설치) | D-004 | SD-01 / VP-05 |
| state/contract | `UpdateState`에 부팅 개념 없음 · 설정 `scheduler.updateCheck` · `ready.mirror` | `UpdateState.boot` · 설정 `autoUpdate` · `ready.autoUpdate` | D-001·D-006 | AR-01·AR-02·AR-03 / VP-06·07·08 |
| error/lifecycle | 부팅 확인 실패는 `lastError`만 | 같음 + 다운로드 실패 → `available` 복귀 · 호스트 실패 → 게이트 열림 | D-011 | MD-01 / VP-04 B8~B12 |
| 주기 | 설정 주기·끄기 가능 | 6시간 고정 | D-003 | MD-02 / VP-03 |
| 표시 | 헤더 아이콘 + 파란 점 | 헤더 파란 글자 버튼 · 부팅 업데이트 화면 | D-007·D-008·D-012 | MD-04·MD-06 / VP-07·VP-09 |
| test seam | 없음 | 게이트 순수 모듈 · 컨트롤러 boot 메서드 · 헤더 진입점 컴포넌트 | 셸 `index.ts`는 electron이라 vitest 대상 아님 | VP-04·VP-07·VP-09 |

### 핵심 책임 분리

| 모듈/레이어 | 책임 | 입력/출력 | 누가 import/호출 |
|---|---|---|---|
| `main/app/update-boot-gate.ts` (app, 순수) | 부팅 게이트 상태기계 | 포트(check·download·install·canInstall·publish·restoreAvailable)·시계 / publish | `main/index.ts` |
| `main/app/updater.ts` | `boot` 상태 보관·알림, `restoreAvailable` | 게이트 값 / `UpdateState` 브로드캐스트 | `index.ts` |
| `main/app/data-host/shell-locale.ts` | `ready` 메시지 조립(`shellReadyMessage`) | 설정 / `HostToShell` | `DataBootstrap.readyMessage` |
| `main/app/shell/host-link.ts` | `ready.autoUpdate` → `onBootUpdateMode` | 메시지 / 콜백 | `index.ts` |
| `main/features/scheduler/scheduler.ts` | `update-check` 고정 주기 | 설정(usageRecompute만) | `DataBootstrap` |
| `renderer/app/rootFrame.ts` | `updateBoot` 입력 포함 프레임 순서 | 순수 | `RootGate` |
| `renderer/features/update/components/UpdateHeaderEntry.tsx` | 헤더 글자 진입점 | store / 버튼 | `Header`(app → features 허용) |
| `renderer/features/settings/hooks/useAutoUpdateSetting.ts` | 설정 바인딩 | settingsApi | `GeneralTab` |

## 10. 계약 / 타입 / 강제 지점

| V node / pair | 계약/필드 | SSOT | 누가 | 언제 강제 (자리 목록 = 분모) | 자리 검색 명령 · 제외 줄(사유) | 실패 의미 |
|---|---|---|---|---|---|---|
| AR-03 / VP-01 (EP-01 → EP-01′, §20) | 설정 행이 `autoUpdate`를 읽고 쓴다 | `GeneralTab` | 렌더러 | 3자리: `useAutoUpdateSetting` get 반영(`s.autoUpdate`) · set 인자(`{autoUpdate: next}`) · 실패 rollback(`previous`) | `rg -n "autoUpdate" app/src/renderer/src/features/settings -g '!*.test.*'` → 3 운반 줄 + GeneralTab 바인딩(훅 반환 사용, 운반 아님 — 훅 출력 소비) | 스위치가 저장값과 다르게 보이거나 저장하지 않는다 |
| MD-03 / VP-02·VP-08 (EP-02) | `autoUpdate: boolean`, 기본 true, 손상 → true; 옛 `scheduler.updateCheck` 키 제거 | `shared/protocol.ts SettingsSchema` · `shared/ipc.ts DEFAULT_AUTO_UPDATE` | 데이터 호스트 | 3자리: `SettingsSchema.autoUpdate` · `SettingsPatchSchema.autoUpdate` · `mergeSettings` scheduler 병합(updateCheck 항 제거) | `rg -n "autoUpdate\|updateCheck" app/src/shared/protocol.ts app/src/main/infra/settings-store.ts` → 3 (+ `updateCheck`는 0이어야 함) | 기본값이 OFF가 되거나 옛 키가 남는다 |
| MD-02 / VP-03 (EP-03) | `update-check`는 `{enabled:true, intervalMs: UPDATE_CHECK_INTERVAL_MS}` | `shared/ipc.ts UPDATE_CHECK_INTERVAL_HOURS=6` | 데이터 호스트 | 1자리: `Scheduler.applySettings`의 update-check spec | `rg -n "update-check" app/src/main -g '!*.test.*'` → spec 1 + register 1(`data-host/bootstrap.ts`, action 배선 — 주기 비운반) | 주기가 6시간이 아니거나 꺼진다 |
| MD-01 / VP-04 (EP-04) | 부팅 게이트 규칙 B1~B12 (아래 규칙 표) | `update-boot-gate.ts` | 셸 | 12 분기 — 아래 규칙 표의 각 행이 자리(분기)다 | `rg -n "publish\|download\|install\|restoreAvailable\|check" app/src/main/app/update-boot-gate.ts` — 구현 후 `site_census.mjs`로 미분류 0 | 아래 표 각 행의 '실패 의미' |
| SD-01 / VP-05 (EP-05) | 셸 배선 4자리: `bootGate.start()` · `onBootUpdateMode: mode` · `boot.whenReady` reject → `hostsFailed` / resolve → `hostsReady` · 게이트 재계산 2곳 → `gateRefreshed` | `main/index.ts` | 셸 | 4자리(위) | `rg -n "bootGate\." app/src/main/index.ts` → 5줄(재계산 2곳이 한 헬퍼로 모이면 4) | 자동 oracle 없음 — **선언 경계**, AC19 실기가 닫는다 |
| AR-01 / VP-06 (EP-06) | `ready`에 `autoUpdate:boolean`(선택) — 데이터 호스트만 싣는다 | `shared/host-protocol.ts` | 데이터 호스트 · 셸 | 2자리: `shellReadyMessage`(생산) · `createHostMessageSink` `ready` 분기(소비) | `rg -n "autoUpdate" app/src/main/app/data-host app/src/main/app/shell app/src/shared/host-protocol.ts -g '!*.test.*'` → 생산 1 · 소비 1 · 스키마 1(타입, 비운반) | 셸이 모드를 모르고 기본값으로만 움직인다 |
| R-18 / VP-10 (EP-07) | 현재 문서 갱신 | 문서 | 설계·구현 | 1자리: 음성 `rg -n "updateCheck\|intervalHours\|autoDownload=false" docs -g '!**/archive/**' -g '!**/handoff/**' -g '!**/etc/**' -g '!**/spec/**'` → 0 (V1 rev.2 — rev.1의 `'!archive/**'` 꼴은 `docs/` 아래 디렉터리를 빼지 못했다) · 양성 `rg -n "autoUpdate" docs/TRD.md docs/IPC_CONTRACT.md docs/arch/backend/persistence.md docs/arch/backend/runtime-ipc.md` → 각 ≥1 | (명령이 곧 자리) | 문서가 옛 정책을 정본으로 남긴다 |
| AR-02 / VP-07 (EP-08) | `UpdateState.boot: 'pending'\|'installing'\|'open'` | `shared/ipc.ts UpdateBootGate` | 셸 → 렌더러 | 4자리: 컨트롤러 초기 `boot:'pending'` · `setBootGate` patch · `sameUpdateState`의 `boot` 비교 · 렌더러 store 초기 `'pending'`·조회 실패 `'open'`·더미 리셋 `'open'` | `rg -n "boot:" app/src/main/app/updater.ts app/src/renderer/src/features/update/store/updateStore.ts` · `rg -n "\.boot\b" app/src/main/app/updater.ts` | 렌더러가 게이트를 못 보고 앱을 열거나 영원히 기다린다 |
| MD-06 / VP-09 (EP-09 → EP-09′, §20) | 헤더 글자 진입점 보임 집합 · 글자색 토큰 | `UpdateHeaderEntry.tsx` | 렌더러 | 2자리: 보임 집합 상수 · 버튼 className의 `text-selected` | `rg -n "available.*downloading\|text-selected" app/src/renderer/src/features/update/components/UpdateHeaderEntry.tsx` | 진입점이 보일 때 안 보이거나 파란 글자가 아니다 |

**EP-04 규칙 표** — 입력 = 포트 결과 · 호출 순서. 각 행이 UT 입력 칸 1개(`update-boot-gate.test.ts`).

| 분기 | 조건 | 결과 | UT 입력 |
|---|---|---|---|
| B1 | `start()` | `check()` 1회. 두 번째 `start()`는 무시 | start ×2 → check 1 |
| B2 | `mode(false)` (첫 모드) | publish `open`, 결과와 무관 | 결과 전 / 결과 available 뒤 두 순서 |
| B3 | `mode(true)` + 결과 `ok && status==='available'` (5초 안) | publish `installing` → download 1 | check→available, mode(true) |
| B4 | `mode(true)` + 결과 `not-available`·`check-failed`·`feed-not-configured` | publish `open`, download 0 | 세 reason |
| B5 | `mode(true)` + check reject | publish `open` | check reject |
| B6 | start 후 5000ms 안에 결과 없음 + 모드 true(이미 받았거나 나중에 받음) | publish `open`; 늦은 결과 무시 | 가짜 타이머 4999/5000 · 모드가 타이머 전/후 |
| B7 | 두 번째 `mode(x)` | 무시 | mode(false)→mode(true) |
| B8 | download `ok:false` | `restoreAvailable(state.error ?? state.lastError ?? '')` → publish `open`, install 0 | download {ok:false, state.error:'net'} |
| B9 | install `ok` | 추가 publish 0(앱 종료 경로) | install ok |
| B10 | install `not-idle` | 대기; `gateRefreshed()`에서 `canInstall()` true면 install 1회 더(한 번에 하나) | canInstall false→true |
| B11 (→ B11′, §20) | install `internal-error`·`not-ready` | publish `open` | 두 reason |
| B12 (→ B12′, §20) | `hostsFailed()` (게이트 `pending`·`installing`) / `hostsReady()` + 모드 미수신 | `open` / `mode(DEFAULT_AUTO_UPDATE=true)` | hostsFailed · hostsReady만 |

- 자리 목록은 구현 후 그 검색 출력과 차집합 0이어야 한다(`site_census.mjs`).
- **선언 경계**: (1) EP-05 `main/index.ts` 배선 4자리는 electron 진입점이라 vitest로 실행하지 못한다 — AC19 실기가 닫는다. 게이트·컨트롤러·수신부는 각자 좌표가 있으므로 남는 차이는 "배선 줄을 지우거나 다른 메서드에 연결한 회귀"뿐이다. (2) 렌더러가 main-ready 이후에도 셸 브로드캐스트를 놓친 경우의 무한 대기 — IPC 순서상 조회 응답 뒤 브로드캐스트가 오므로(§13) 별도 시간 상한을 두지 않는다. (3) 실제 electron-updater 이벤트 순서·NSIS 설치는 AC19.
- 열린 입력 집합: 해당 없음.
- 같은 규칙의 SSOT: 6시간 = `UPDATE_CHECK_INTERVAL_HOURS`(`shared/ipc.ts`) — 스케줄러 ms와 설정 설명 문구(`{{hours}}` 보간)가 함께 참조. 기본 ON = `DEFAULT_AUTO_UPDATE` — zod 기본·catch, 게이트 `hostsReady` 기본, 렌더러 훅 초기값이 참조. 보임 집합 = `UpdateHeaderEntry` 한 곳.
- `실패 의미`에 "다른 게이트가 막는다": 해당 없음.
- 선택적 필드: `ready.autoUpdate` — `undefined`는 "모름"이며 셸은 무시하고 `hostsReady()`에서 기본 ON을 쓴다(B12). `UpdateState.boot`는 필수.
- 외부 SDK 경계: `quitAndInstall(false, true)` 그대로(electron-updater `isSilent=false`·`isForceRunAfter=true`).

## 11. 구현 설계

| 변경/신규 파일 | 책임 | 변경 내용 | 테스트 seam |
|---|---|---|---|
| `app/src/shared/ipc.ts` | 타입·상수 | `UpdateBootGate` 타입 · `UpdateState.boot` · `UPDATE_CHECK_INTERVAL_HOURS = 6` · `UPDATE_CHECK_INTERVAL_MS` · `DEFAULT_AUTO_UPDATE = true` · `Settings.autoUpdate` · `SchedulerSettings`에서 `updateCheck` 제거 · `SettingsPatch.scheduler`에서 제거 · 옛 상수·타입 삭제 | 타입 |
| `app/src/shared/protocol.ts` | zod | `SettingsSchema.autoUpdate` · `SettingsPatchSchema.autoUpdate` · scheduler 스키마에서 updateCheck 제거 | `settings-store.test.ts` |
| `app/src/shared/host-protocol.ts` | 호스트 메시지 | `ready`에 `autoUpdate: z.boolean().optional()` | `host-link.test.ts` |
| `app/src/main/infra/settings-store.ts` | 병합 | scheduler 병합에서 updateCheck 항 제거 | 같음 |
| `app/src/main/features/scheduler/scheduler.ts` | 주기 | update-check 고정 spec | `scheduler.test.ts` |
| `app/src/main/app/update-boot-gate.ts` (신규) | 게이트 | 규칙 표 B1~B12. electron import 없음 | `update-boot-gate.test.ts` |
| `app/src/main/app/updater.ts` | 상태 | 초기 `boot:'pending'` · `setBootGate` · `restoreAvailable(message)` · `sameUpdateState`에 boot | `updater.boot.test.ts`(electron·send·config mock) |
| `app/src/main/app/data-host/shell-locale.ts` · `bootstrap.ts` | ready | `shellReadyMessage(settings)` 신설, `readyMessage`가 사용 | `shell-locale.test.ts` |
| `app/src/main/app/shell/host-link.ts` | 수신 | `onBootUpdateMode?(auto)` · `ready` 분기 | `host-link.test.ts` |
| `app/src/main/index.ts` | 배선 | 게이트 생성·start · 수신부 연결 · whenReady 결과 연결 · 재계산 헬퍼 · 옛 `updates.check(true)` 제거 | 경계(AC19) |
| `app/src/renderer/src/features/update/store/updateStore.ts` | store | 초기 pending · 조회 실패 open · 더미 open | `updateStore.bootGate.test.ts` |
| `app/src/renderer/src/features/update/components/UpdateHeaderEntry.tsx` (신규) · `index.ts` | 헤더 글자 | 보임 집합 · `text-selected` 버튼 · aria-busy · openDialog | `UpdateHeaderEntry.render.test.ts` |
| `app/src/renderer/src/app/Header.tsx` | 조립 | 아이콘 블록 → `<UpdateHeaderEntry />` | 렌더 테스트(위) + `rg` |
| `app/src/renderer/src/app/rootFrame.ts` · `RootGate.tsx` | 프레임 | `updateBoot` 입력 · `updating` 프레임 | `rootFrame.test.ts` |
| `app/src/renderer/src/app/boot/BootScreen.tsx` | 화면 | `variant='updating'` + `update?: {status, percent}` → 보이는 문구 | `BootScreen.render.test.ts` |
| `app/src/renderer/src/features/settings/hooks/useAutoUpdateSetting.ts` (개명) · `GeneralTab.tsx` | 설정 행 | boolean 바인딩 · 행 1개 | `generalTab.*.test.ts` |
| `app/src/renderer/src/shared/i18n/resources/{ko,en}.ts` | 문구 | 옛 키 7개 삭제 · `autoUpdate`·`autoUpdateDesc`(`{{hours}}`)·`autoUpdateToggle`·`boot.updatingLabel` 추가 · en `header.update`='UPDATE' | `resources.test.ts`(패리티) |
| `app/src/renderer/src/shared/errors/reportSites.registry.test.ts` | 보고 지점 표 | 훅 파일·이벤트 `settings.auto-update.save-failed` | 같음 |
| `app/scripts/fixtures/opencode-ui/native.ts` | 픽스처 | `scheduler.updateCheck` → `autoUpdate` | 타입 |

### 테스트 가능성

- electron 의존부와 분리할 별도 순수 파일: `update-boot-gate.ts`(포트 주입 · `setTimeout` 시계 주입).
- 기존 메커니즘 재사용: 설치는 `quitAndInstall()`이 재시작 게이트를 다시 확인하므로 게이트가 막힌 경우 B10 재시도만 더한다.
- 순서 관측: 게이트 테스트는 publish 호출 순서 배열과 포트 호출 횟수를 단언한다.

## 12. End-to-end 영향

### producer → consumer

```text
UpdateBootGate.publish → UpdateController.setBootGate → broadcastUpdateState / update.state 조회 → updateStore.state.boot → rootFrame → BootScreen/AppLayout
```

- producer 기준: 게이트 값은 셸 게이트만 바꾼다. 컨트롤러의 다른 patch는 `boot`를 보존한다(spread).
- consumer 파생 규칙: 렌더러는 `boot`만 보고 프레임을 고른다. 진행 문구는 같은 `UpdateState`의 status·progress.
- 합성값 우회: 없음 — 헤더 보임 규칙은 status만 쓴다(D-009).

### 부팅/등록/초기화 변경 시 기존 소비처

| 기존 소비처 | 값 증가/변경 시 영향 | 회귀 AC |
|---|---|---|
| `UpdateDialog` (status·progress) | `boot` 필드 추가만 — 읽지 않음 | AC17(대화상자 열림) |
| `updateStore.initUpdate` (main-ready 뒤 조회) | 조회 시점 그대로 | AC15 |
| 데이터 호스트 `scheduler.applySettings` | 설정 입력에서 updateCheck 사라짐 | AC3 |
| 에이전트 호스트 설정 사본(`settings-mirror`) | `Settings` 타입에 `autoUpdate` 추가 — 읽지 않음 | typecheck |
| 부팅 확인 시점 | 호스트 준비 뒤 → 셸 시작 직후로 앞당김. 소비처는 상태 구독뿐 | AC4 |

## 13. Lifecycle / 오류 / 정리

- 생성/시작: 셸 `whenReady`에서 컨트롤러 생성 직후 게이트 생성·`start()`.
- 취소/중단: 해당 없음(부팅 자동 설치는 취소 UI 없음 — 비범위).
- 종료/quit/crash: 설치 성공 = 앱 종료. 데이터 호스트 재기동의 두 번째 `ready`는 B7로 무시.
- retry/timeout/partial failure: 5초 상한(B6) · 설치 게이트 대기 재시도(B10) · 다운로드 실패 복귀(B8).
- cleanup: 결정 후 상한 타이머 해제.
- 렌더러 조회/브로드캐스트 순서: 렌더러는 mount 시 구독하고 main-ready 뒤 조회한다. 셸의 조회 응답과 이후 브로드캐스트는 같은 IPC 경로로 순서대로 도착하므로 응답이 늦은 브로드캐스트를 덮지 않는다.
- **다중 저장소 쓰기**: 해당 없음 — 설정 1곳(데이터 호스트 설정 파일). 문서 산출물은 `plan.md` + `INDEX.md` 행 두 곳(§10 해당 없음 — 판정 사본은 verify 턴).

## 14. 성능 / 상한 / 최적화

- 새 요청 수: 부팅당 확인 1회(이전과 같음 — 시점만 앞당김) · 6시간당 1회.
- 부팅 지연 최악값: ON + 피드 무응답 = `max(호스트 준비, 5초)`. OFF·피드 미구성·dev = 호스트 준비와 같음.
- 캐시/호출 축소: 없음.

## 15. 외부 구현 포트 / 문서 계약

- 폐쇄망 포크가 쓰는 업데이트 피드(`updater-feed.ts`)는 바뀌지 않는다. 피드 미구성이면 B4(`feed-not-configured`)로 앱이 바로 열린다.
- `docs/guides/closed-network-extensions.md`의 스케줄러 "설정 노출형" 예시가 `updateCheck`를 들면 고친다(§18).

## 16. 기존 결정·규칙과의 관계

| 기존 결정/규칙 | 출처 | 본문에서 건드리는 문장 | 결과 |
|---|---|---|---|
| `autoDownload=false` — 다운로드·설치는 사용자 명시 액션만 | TRD F11 · runtime-ipc §3.1 · IPC_CONTRACT §2.3-b · security.md:154 · PRD OQ3 · release-operations.md:16 · overview.md:41 | D-004 · §9 TO-BE | 변경 — 사용자 결정(질의 1). electron-updater `autoDownload` 속성은 계속 false이고, ON 모드 부팅에서만 셸 게이트가 `download()`를 부른다 |
| 0156 확인 주기 설정(`scheduler.updateCheck`) | TRD 설정 표 · persistence.md:44 · IPC_CONTRACT Settings | D-001 · D-003 | 변경(삭제) — 사용자 결정 |
| 0304 D-002 main-ready 전 `update.state` 조회 금지 | 0304 plan | §9 TO-BE · AC15 | 유지 |
| 렌더러 4-layer · `app → features` 허용 | `app/src/renderer/AGENTS.md` | `Header`·`RootGate`가 `features/update` 공개 export 사용 | 유지 |
| 새 CSS 금지 · 시맨틱 토큰 | 같음 | `text-selected`·`bg-selected-soft` 유틸 | 유지 |
| `Button` primitive 재사용 | 같음 §필수 디자인 계약 2 | 헤더 글자는 raw `<button>` — `Button`이 글자색을 variant로 고정해 파란 글자를 표현하지 못한다(§8). 파란 글자 액션 선례(`ForegroundShellActions`)와 같은 형태 | 유지(선례 재사용) |
| 셸 프로세스 경계 | `scripts/check-ui-thread.mjs` | 셸에 새 import는 `update-boot-gate.ts`(순수) 하나 | 유지 |

## 17. 리스크 / 트레이드오프

| 리스크 | 완화/결정 |
|---|---|
| 피드가 느린 환경에서 ON 사용자의 부팅이 최대 5초 늦어진다 | D-010 상한. 상한 뒤엔 사용 중 발견으로 처리 |
| 부팅 자동 설치 중 데이터 호스트가 준비되지 않으면 설치가 게이트에 막힌다 | 모드는 데이터 `ready`에서만 정해지므로 결정 시점엔 데이터가 준비돼 있다. 막히면 B10 재시도, 호스트 실패면 B12 |
| 셸 배선은 자동 테스트가 없다 | §10 선언 경계 + AC19 실기 |

- 되돌리기 어려운 결정: 저장 키 `autoUpdate`(설정 파일 스키마) · 옛 키 삭제(첫 로드에 지워짐).
- 신규 의존성: 없음.

## 18. 영향 받는 파일 / 문서

- `app/src/shared/{ipc,protocol,host-protocol}.ts`
- `app/src/main/{index.ts, app/updater.ts, app/update-boot-gate.ts, app/data-host/{bootstrap,shell-locale}.ts, app/shell/host-link.ts, features/scheduler/scheduler.ts, infra/settings-store.ts}`
- `app/src/renderer/src/{app/{Header,RootGate,rootFrame}.tsx|ts, app/boot/BootScreen.tsx, features/update/**, features/settings/{components/GeneralTab.tsx, hooks/useAutoUpdateSetting.ts}, shared/i18n/resources/{ko,en}.ts}`
- 테스트: 위 §11 seam 열.
- `docs/TRD.md` · `docs/PRD.md` · `docs/IPC_CONTRACT.md` · `docs/arch/backend/{runtime-ipc,persistence,security,overview}.md` · `docs/arch/frontend/{state,design-components}.md` · `docs/guides/{release-operations,closed-network-extensions}.md` · `docs/generated/inventory.md`(재생성)

## 19. 게이트

- 적용할 하위 가이드: `app/AGENTS.md §better-sqlite3 ABI · 제약 환경 게이트 가이드` · `§로컬 확인`.
- ABI/네트워크 등 환경 제약: 이 세션은 Electron 바이너리 다운로드가 막힐 수 있다 — DB 로드 스위트·빌드 스모크 실패는 환경 서명과 변경 전 실패 집합으로 분리 보고.
- 기본 정적 게이트: `npm run lint && npm run typecheck`.
- 관련 테스트: §7-A 운영 gate 표.
- 사람 실기: AC19.

## READY self-review

- 결정 보존: D-001~D-013 ACTIVE, OPEN 0 — §3.
- Part I만으로 완료 상태 설명: §1·§5.
- 조건절 보존: 질의 답 원문 인용(§2·D-004·D-005).
- 핵심 동작 ↔ AC ↔ 설계: §3 갱신 메모 대조 · §9 Delta 열.
- AS-IS/TO-BE 같은 축: §9.
- 실측: §8 전수 조사 표 · 수치 검산.
- AC 행동 단언·수단·경로: §7 세 열.
- Baseline V · NEW node마다 REQUIRED pair: §7-A (VP-01~VP-11).
- 규칙 칸 ↔ UT 입력 칸: EP-04 표 B1~B12 각 행 UT 입력.
- 선언 경계: §10 (1)~(3).
- 후보 표 겹침: `INDEX.md ## 새 handoff 후보`에 update·Header·GeneralTab·scheduler·RootGate 행 0 (`awk` 검색 0줄).
- 운영 gate: §7-A 표.
- 사람 실기로 미룬 순수 로직 없음: 결정은 VP-04 순수 테스트.
- 신규 계약 SSOT·강제 지점·seam: §10·§11.
- 부팅 변경 기존 소비처: §12 표.
- 게이트 명령 ↔ `app/AGENTS.md`: §19.

## 20. ΔV1 — verify 1 정정 (D-1 목록 고정 · D-2·D-3 확장 채택)

**판정: 열거 원문 3곳을 고치고, 확장 후보 2건을 모두 채택한다.** [verify 1](verify.md)의 PLAN_GAP 3건에 대한 답이다. 제품 동작·Decision은 바뀌지 않는다 — 코드는 이미 맞고, 새 의무는 테스트 입력 3개뿐이다. 이 ΔV는 verify가 연 것이라 창은 verify 2까지 그대로다.

| verify 발견 | 처리 | 근거 |
|---|---|---|
| D-1 EP-01·EP-09 자리 목록 ↔ 검색 출력 | **정정** — 두 pair 목록을 자리 검색으로 다시 열거해 고정(EP-01′·EP-09′). 나머지 EP-02·03·06·08도 같은 방법으로 줄 좌표를 고정했다(EP-02′·03′·06′·08′ — 자리 수 불변) | `site_census.mjs` 미분류 0(아래 명령) |
| D-2 설치 중 호스트 실패 뒤 늦게 끝난 다운로드가 설치를 부름(B08h) | **채택** — B12′ | §5 상태표 "호스트 기동 실패 → 게이트 `open` → 기존 부팅 실패 화면": 열린 뒤 설치(앱 종료)는 그 화면을 없앤다 |
| D-3 설치 포트 예외 → 게이트가 `installing`에 남음(B11b) | **채택** — B11′ | §5 "`installing` + 설치 내부 오류 → 게이트 `open`" — 예외도 내부 오류다 |
| D-4 설계 커밋 안 파일 이동 | 기록만 | 이력 — 고칠 수 없다 |

### 20-A. §10 변경

자리 검색은 저장소 루트에서 `node .agents/skills/handoff-verify/scripts/site_census.mjs --search "<명령>" --sites … --excluded …`로 돌려 모두 `상태: 정상 — 미분류 0`이다. 파일이 하나인 검색은 `-H`를 둔다(파일 이름 없는 출력은 census가 읽지 못한다).

| EP | 검색 명령(`app/src/…` 축약 없이) | 자리(분모) | 제외 줄(사유) | 자리별 직접 oracle |
|---|---|---|---|---|
| EP-01′ (CHANGED — EP-01 대체) | `rg -n -H 'autoUpdate\b\|setAutoUpdate\(\|setValue\(' app/src/renderer/src/features/settings/hooks/useAutoUpdateSetting.ts app/src/renderer/src/features/settings/components/GeneralTab.tsx` | 6 — 훅 `:15` 저장값 반영 · `:26` 낙관 반영 · `:30` 저장 인자 · `:31` 실패 되돌림 · `GeneralTab.tsx:276` `on` · `:277` `onClick` 반대 값 | `GeneralTab.tsx:80` 훅 반환 구조분해(운반은 `:276`·`:277`) · `:270` i18n 라벨 키 문자열 | `generalTab.autoUpdate.test.ts` '저장된 꺼짐을 보여 주고, 누르면 켜짐을 저장한다'(`:15`·`:26`·`:30`·`:276`·`:277` — 저장값 false → 클릭 → `{autoUpdate:true}` · 표시 true) · '켜짐에서 누르면 꺼짐을 저장하고, 저장이 실패하면 되돌리고 알린다'(`:31` — 저장값 true · reject → true) |
| EP-02′ | `rg -n -H 'autoUpdate' app/src/shared/protocol.ts app/src/main/infra/settings-store.ts` · 음성 `rg -n 'updateCheck\b' app/src/shared/protocol.ts app/src/main/infra/settings-store.ts` → 주석 `protocol.ts:850` 1줄만 | 2 — `protocol.ts:852` `SettingsSchema.autoUpdate`(기본·손상) · `:898` 패치 | — | `settings-store.test.ts` 'SettingsStore — autoUpdate (0336)'(기본 true · `'yes'` → true · 옛 `updateCheck{false,24}` → raw에서 제거 · 패치 false + 형제 보존) |
| EP-03′ | `rg -n -H 'update-check' app/src/main -g '!*.test.*'` | 1 — `scheduler.ts:70` | `data-host/bootstrap.ts:487` action 등록(주기 비운반) · `scheduler/types.ts:1` 키 타입 | `scheduler.test.ts` '…fixed 6-hour interval…' |
| EP-06′ | `rg -n -H 'autoUpdate' app/src/main/app/data-host app/src/main/app/shell app/src/shared/host-protocol.ts -g '!*.test.*'` | 2 — `shell-locale.ts:16` 생산 · `host-link.ts:42` 소비 | `host-protocol.ts:39` zod 필드(형태 — `shell-locale.test.ts`가 `HostToShellSchema.parse`로 함께 본다) | `shell-locale.test.ts` '데이터 호스트 준비 메시지'(false·true) · `host-link.test.ts` '준비 메시지의 autoUpdate 는…'(false · 없음 · `shell.mirror`) |
| EP-08′ | `rg -n -H 'boot:\|\.boot\b\|boot \}' app/src/main/app/updater.ts app/src/renderer/src/features/update/store/updateStore.ts app/src/renderer/src/app/RootGate.tsx` | 8 — `updater.ts:100` 초기 · `:122` 패치 · `:293` 비교 · `updateStore.ts:11` 초기 · `:15` 앱 연 뒤 리셋 · `:44` 더미 · `:174` 조회 실패 · `RootGate.tsx:44` 프레임 입력 | `updater.ts:121` 매개변수 선언(운반은 `:122`) | `updater.boot.test.ts` 5 · `updateStore.bootGate.test.ts` 0336 4 · `RootGate.update.render.test.ts` 3 |
| EP-09′ (CHANGED — EP-09 대체) | `rg -n -H 'available\|downloading\|ready\|installing\|text-selected\|busy\|openDialog\|VISIBLE_STATUSES' app/src/renderer/src/features/update/components/UpdateHeaderEntry.tsx` | 9 — 보임 집합 `:13`·`:14`·`:15`·`:16` · 보임 판정 `:22` · busy 계산 `:23` · `aria-busy` `:27` · 클릭 `:28` · 글자색 `:29` | `:12` 상수 선언(운반은 원소 줄) | `UpdateHeaderEntry.render.test.ts` 7 status 입력(보임 4 · 숨김 3) · busy 두 값 · `text-selected` · en 'UPDATE' · 클릭 → `dialogOpen` |

- EP-04(부팅 게이트)의 분모는 규칙 표 분기다 — 아래 B11′·B12′로 두 분기가 늘어 14 분기가 된다.

### 20-B. EP-04 규칙 표 변경 (B11′·B12′)

| 분기 | 조건 | 결과 | UT 입력(`update-boot-gate.test.ts`) |
|---|---|---|---|
| B11′ (CHANGED — B11 대체) | install 결과 `internal-error`·`not-ready` **또는 install 포트 예외(reject)** | publish `open` | 두 reason + install reject(`new Error('boom')`) → published `['installing','open']` |
| B12′ (CHANGED — B12 대체) | `hostsFailed()`(게이트 `pending`·`installing`) / `hostsReady()` + 모드 미수신 / **`installing` 중 `hostsFailed()` 뒤 다운로드가 끝남** | `open` / `mode(true)` / **설치 0 · `restoreAvailable` 0 · 추가 publish 0** | 기존 둘 + start · mode(true) · check available · hostsFailed · download resolve `{ok:true}` → install 0 · published `['installing','open']`; 같은 순서에서 download resolve `{ok:false}` → `restoreAvailable` 0 |

- 선택 적대 증거(VP-04에 추가): `update-boot-gate.ts:127` 다운로드 뒤 `if (this.gate !== 'installing') return` 제거 → B12′ 입력 red · `:142-147` 설치 try/catch 제거 → B11′ 입력 red. 둘 다 verify 1에서 green이었던 자리다.

### 20-C. V 변경 (ΔV1)

| Node / Pair | provenance | 변경 |
|---|---|---|
| MD-01 ↔ UT-01 / VP-04 | CHANGED | 규칙 표 B11′·B12′ · 등록 변이 2 |
| R-01 / VP-01 · R-17 / VP-09 | CHANGED(§10만) | EP-01′ · EP-09′ 자리 목록 — AC1·AC17 동작 기준 불변 |
| MD-02·MD-03·AR-01·AR-02 / VP-02·03·06·07·08 | INHERITED · REGRESSION | 줄 좌표만 고정(자리 수 불변) — 기존 좌표로 다시 닫는다 |
| 그 밖(VP-05·VP-10·VP-11) | INHERITED · NOT_REQUIRED | 이번 ΔV가 닿지 않는다 — 기존 증거 verify 1 §5 |

- AC: 분모 19 그대로. AC5·AC10·AC12의 동작 기준은 바뀌지 않고, 그 AC를 닫는 VP-04 입력만 늘었다.
- 운영 gate: §7-A 그대로(테스트만 추가 — `vitest run` 필터 없음 · 가드 6종 · lint · typecheck).
- 구현 의무: `update-boot-gate.test.ts`에 B11′·B12′ 입력 3개. 코드 변경 예상 0 — 입력이 red면 그 분기를 고친다.

### ΔV1 self-review

- `ACTIVE 결정 ↔ AC` 대조: 충돌 0 — B11′는 §5 "설치 내부 오류 → open", B12′는 §5 "호스트 기동 실패 → open"과 같은 방향이다.
- 자리 목록: 6개 EP 검색 모두 census 미분류 0(EP-01′ 6 · EP-02′ 2 · EP-03′ 1 · EP-06′ 2 · EP-08′ 8 · EP-09′ 9).
- 등록 변이 2개는 자리(`:127`·`:142-147`)를 적었다.

---

> **[구현자 기입]** 이하는 구현 턴에서 채운다. 절차 정본은 [`handoff-impl/SKILL.md`](../../../.agents/skills/handoff-impl/SKILL.md).

## [구현자 기입] 설계 리뷰 (r1)

- 동의 / 그대로 진행: 부팅 게이트 순수 모듈 + `UpdateState.boot` + `ready.autoUpdate` 구조 그대로.
- 이견 / 현실성 문제: §10 EP-01 검색 출력의 운반 줄은 `useAutoUpdateSetting.ts:15·30` + `GeneralTab.tsx:276·277`(Toggle `on`·`onClick`) 4줄이고, rollback 줄은 술어(`autoUpdate`) 밖이다 — 목록 3자리와 다르다. 네 줄 모두 `generalTab.autoUpdate.test.ts`가 관측한다(S01~S05 red). 📝 설계자가 EP-01 목록을 이 4줄 + rollback 1줄로 고칠 것을 제안.
- ACTIVE Decision과 충돌하는 설계 발견: 없음.

## [구현자 기입] 강제 지점 전수 (§10 대조)

| Pair | 계약/필드 | §10이 적은 지점 | 닫은 지점 | 재현 명령 / 관측 · 자리별 oracle 좌표 | 운반 항 · 구별 값 · 관측 | 남긴 곳 |
|---|---|---|---|---|---|---|
| VP-01 | 설정 행 ↔ `autoUpdate` | get·set·rollback (3) | 3/3 (+GeneralTab 2줄) | `generalTab.autoUpdate.test.ts` 두 케이스 · `generalTab.render.test.ts` '업데이트 그룹은 자동 업데이트 행 하나다' | 저장값 false/true · 클릭 → `{autoUpdate:true}`/`false` · reject → 되돌림 | — |
| VP-02·08 | 스키마 기본·catch·patch | 3 | 3/3 | `settings-store.test.ts` 'SettingsStore — autoUpdate (0336)' 6케이스 | 옛 `updateCheck{false,24}` → `true`·raw에서 제거 · `'yes'`→true · patch false | — |
| VP-03 | 6시간 고정 | 1 | 1/1 | `scheduler.test.ts` 'applySettings keeps the update check on a fixed 6-hour interval…' | 6h-1 미발화 · 6h 1회 · 재적용 후 2회 · 상수=6h | — |
| VP-04 | B1~B12 | 12 | 12/12 | `update-boot-gate.test.ts` 30케이스(분기별 이름 B1~B12) | 규칙 표 UT 입력 전부 | — |
| VP-05 | 셸 배선 | 4 (경계) | 4/4 소스 관측 | `host-assemblies.order.test.ts` '부팅 게이트는 창보다 먼저 확인을 시작하고…' · '…게이트를 다시 계산한다' | 구조 관측(소스 문자열·순서) — 실행 관측은 AC19 | 실행 경로는 AC19 |
| VP-06 | `ready.autoUpdate` | 2 | 2/2 | `shell-locale.test.ts` '데이터 호스트 준비 메시지' · `host-link.test.ts` '준비 메시지의 autoUpdate 는…' | false/true · 없음 · shell.mirror · 비boolean | — |
| VP-07 | `UpdateState.boot` | 4 | 4/4 | `updater.boot.test.ts` 5 · `updateStore.bootGate.test.ts` 0336 4 · `rootFrame.test.ts` 0336 3 · `RootGate.update.render.test.ts` 3 · `BootScreen.render.test.ts` 9 | pending/installing/open 각각 | — |
| VP-09 | 헤더 글자 | 2 | 2/2 | `UpdateHeaderEntry.render.test.ts` 9 · `Header.update.render.test.ts` | 7 status · en 'UPDATE' · 클릭 | 색 실기(AC19) |
| VP-10 | 문서 | 1 | 1/1 | 음성 rg(EP-07 rev.2) 0줄 · 양성 4문서 각 ≥1 · `check-doc-inventory --check` OK | — | — |

- §10 자리 목록 밖 운반 자리: EP-01의 GeneralTab 2줄(위 설계 리뷰) — 목록 미고정, oracle로 이미 닫힘.
- 직전 verify 고장 이력: 해당 없음(r1).

**V-pair 자기확인**

| Pair | requiredness | 자기 상태 | 직접 oracle 좌표 | 선택된 적대 증거 결과 |
|---|---|---|---|---|
| VP-01 | REQUIRED | SELF_PASS | 위 표 | not selected |
| VP-02·08 | REQUIRED | SELF_PASS | 위 표 | not selected |
| VP-03 | REQUIRED | SELF_PASS | 위 표 | S11(enabled false)·S12(1h) red |
| VP-04 | REQUIRED | SELF_PASS | 위 표 | B01~B12c 전부 red(B06d 5000→6000 포함) |
| VP-05 | REQUIRED | SELF_BLOCKED(실행 관측은 AC19) | 소스 관측만 | — |
| VP-06·07 | REQUIRED | SELF_PASS | 위 표 | not selected |
| VP-09 | REQUIRED | SELF_PASS | 위 표 | S32~S36 red |
| VP-10 | REQUIRED | SELF_PASS | gate | not selected |
| VP-11 | REQUIRED | SELF_BLOCKED — 사람 실기 | — | — |

## [구현자 기입] 이번 라운드 수정의 잠금 (r1)

| 심은 결함 | 출처 | 이전 라운드 결과 | 실패한 테스트 / 케이스 수 | 결과 |
|---|---|---|---|---|
| spec `sweep.jsonl` 65행(S01~S42 · B01~B12c) — 자리·분기·등록 변이마다 하나 | sweep · VP-03/04/09 선택 증거 | 최초 | 61 red · 4 green | 아래 |
| B04b `result.ok &&` 제거 | sweep B4 | 최초 | green → 테스트 'B4 ok 가 아니면 status 가 available 이어도 연다' 추가 후 red | 잠김 |
| B07 두 번째 모드 가드 제거 | sweep B7 | 최초 | green → 'B7 판정 전 두 번째 모드(꺼짐)도 무시한다' 추가 후 red | 잠김 |
| S20 `lastError` 갱신 제거 | sweep EP-08 | 최초 | green → 구별 값(`'restored: net down'`)으로 바꾼 뒤 red | 잠김 |
| B10c 설치 재진입 가드 제거 | sweep B10 | 최초 | green — 도달 불가(재시도는 이전 설치가 끝난 뒤에만) | 동치 — 가드를 코드에서 지움 |

- 분모 검산: 선택 증거 0(sweep에 포함) · 인용 변이 0 · 새 oracle 0 · sweep 65 = 표 65행. 원복: mutate.py "모든 파일 원문 그대로".
- 덮개 회귀: 해당 없음(r1).

## [구현자 기입] Product/UX 파생 검토

| 질문 | 판정 | 후속 |
|---|---|---|
| 새 사용자 대면 문구·상태에 소비자가 있는가 | 있음 — `autoUpdate*` → GeneralTab, `boot.updatingLabel` → BootScreen `data-screen-label`, 진행 문구는 기존 `update.status.*` 재사용 | — |
| seam 재배치로 정리 코드 스코프가 깨졌는가 | 재배치 없음 — 부팅 확인 호출을 `index.ts` 끝에서 게이트로 옮김 | — |
| 실패 경로가 상태 전이표 어느 행인가 | 다운로드 실패·설치 오류·호스트 실패·5초 초과 각각 §5 표의 행 | — |
| 실패가 "아무 일도 안 일어남"으로 보이는가 | 아니오 — 다운로드 실패 뒤 헤더 '업데이트'가 남는다(D-011) | — |
| 늦은 응답이 화면을 되돌리는가 | 아니오 — 상한 뒤 결과는 무시(B6), 데이터 호스트 두 번째 ready 무시(B7) | — |

## [구현자 기입] 놓친 잠재 문제 + 대응

| # | 문제 | 대응 | 근거 |
|---|---|---|---|
| 1 | 0324 소스 스캔 테스트(`host-assemblies.order.test.ts`)가 옛 배선 문자열을 고정 | ✅ 새 배선으로 단언 갱신 + 게이트 배선 케이스 추가 | 전체 실행에서 3건 red → 수정 후 24/24 |
| 2 | 헤더 '파란 뱃지'·업데이트 버튼을 서술한 현재 문서 4곳(§18 목록 밖) | ✅ 갱신 — `arch/frontend/{layers,ux-domains,overview}.md` · `guides/release-operations.md` 수동 체크리스트(기본 켜짐이면 시작 자동 설치로 흐름이 바뀜) | `rg "파란 뱃지\|업데이트 버튼"` 0줄 |
| 3 | EP-01 자리 목록이 검색 출력과 다름 | 📝 plan 수정 제안(설계 리뷰) | 위 |

### 설계 대비 명시적 차이

- 없음(B10c 재진입 가드는 설계에 없던 방어 코드라 지웠다).

## [구현자 기입] 구현 보고

| 항목 | 내용 |
|---|---|
| 변경 파일 | §18 목록 + 테스트 신규 7(`update-boot-gate.test.ts` · `updater.boot.test.ts` · `generalTab.autoUpdate.test.ts` · `UpdateHeaderEntry.render.test.ts` · `BootScreen.render.test.ts` · `RootGate.update.render.test.ts` · `Header.update.render.test.ts`) · 문서 추가 4(위 #2) |
| 실행 명령 | `npm run lint` · `npm run typecheck` · 가드 6종 · `vitest run`(필터 없음) · `node --test scripts/*.test.mjs` · `npx electron-vite build` · `smoke-preload` · `smoke-hosts` |
| **관측한 게이트 산출** | lint 0 error / 18 warning(변경 파일 0 — `eslint <변경 파일>` 출력 0줄) · typecheck 0 · 가드 6종 OK · vitest 1182파일 중 실패 57/433 → 소스 스캔 3건 수정 후 남은 56파일/430케이스는 변경 전 트리(`git stash`)의 같은 파일 실행 결과 56/430과 같다 — 원인 better-sqlite3 네이티브 모듈 로드 실패(`Module did not self-register` · `compiled against a different Node.js version`)와 Electron 바이너리 부재(egress) · `node --test` 1256 pass/0 fail · build OK · smoke-preload OK · smoke-hosts FAIL(데이터 호스트 종료 1) — 변경 전 트리도 같은 실패(네이티브 모듈) |
| **추가·수정 테스트의 subtree 규칙** | 테스트 파일 15 · `check-test-budgets` OK · 타이머는 주입 시계·production 상수만 · 실제 git·프로세스·SQLite 없음(unit 풀) |
| V-pair 자기확인 | SELF_PASS 9 / SELF_BLOCKED 2(VP-05 실행 관측·VP-11 실기 — AC19) |
| 강제 지점 전수 | 30/30(EP-05 4자리는 소스 관측) |
| **AC 자기보고**(`Criteria-Met`) | AC1~AC18 ✅(각 AC의 위 좌표 이번 턴 실행) · AC19 ⚠️ 사람 실기 |
| **합계 검산** | ✅ 18 · ⚠️ 1 · ❌ 0 = 총 19 |
| 블로커 / 역질문 | 없음 |
| 대상 커밋 | `(r1 구현 — 좌표는 INDEX)` |

## [구현자 기입] Review Signals — 사실만

- 이번에 닫은 불변식이 이전 라운드와 같은 축인가: 해당 없음(r1).
- 막았어야 할 plan 지침: EP-07 음성 rg의 제외 glob이 이력 디렉터리를 빼지 못했다(V1 rev.2로 정정) · EP-01 목록이 검색 출력과 다름.
- 반복해서 부딪히는 환경 한계: better-sqlite3 네이티브 로드 · Electron 바이너리 다운로드 차단(56파일 기준선 · smoke-hosts).
- 현재 라운드·impl 턴: `r1`

---

## [구현자 기입] r2 — ΔV1 (verify 1 정정)

### 설계 리뷰
- ΔV1 그대로 — B11′·B12′ 입력 3개만 더했고 코드 변경 0(입력이 처음부터 green — 규칙을 코드가 이미 지킨다).

### 강제 지점 전수 (§10 대조)
| Pair | §10이 적은 지점 | 닫은 지점 | 자리별 oracle 좌표 | 남긴 곳 |
|---|---|---|---|---|
| VP-04 | B1~B10 · B11′ · B12′ (14 분기) | 14/14 | `update-boot-gate.test.ts` — 'B11′ 설치 포트가 예외를 던지면 internal-error 와 같이 연다' · 'B12′ 설치 중 호스트 실패로 연 뒤 다운로드가 끝나도(ok=…) 설치·복귀·추가 알림이 없다'(ok true·false 2입력) · 기존 B1~B12 | — |
| VP-01 | EP-01′ 6 | 6/6 | `generalTab.autoUpdate.test.ts` 두 케이스(verify 1 V01~V05 red + 이번 `:26` 변이 red) | — |
| VP-02·03·06·07·08·09 | EP-02′ 2 · 03′ 1 · 06′ 2 · 08′ 8 · 09′ 9 | 22/22 | verify 1 좌표 그대로(코드 불변) | — |

### 이번 라운드 수정의 잠금
| 심은 결함 | 출처 | 결과 |
|---|---|---|
| `update-boot-gate.ts:127` 다운로드 뒤 가드 제거(R2-B08h) | ΔV1 등록 변이 | red — 2 failed(B12′ 두 입력) |
| `:142-147` 설치 try/catch 제거(R2-B11b) | ΔV1 등록 변이 | red — 1 failed(B11′) |
| `useAutoUpdateSetting.ts:26` 낙관 반영을 옛 값으로(R2-E01-26) | sweep — EP-01′ 새 자리 | red — '저장된 꺼짐을 보여 주고…' |

- 검산: `선택 증거 2 · 인용 변이 0 · 새 oracle 0 · sweep 1 = 표 행 3`. sweep 범위 = ΔV1이 새로 열거한 항목(B11′·B12′ 분기 2 · EP-01′ 새 자리 `:26` 1) 3/3 — 나머지 자리는 verify 1 ⑦ 전수(87)에서 잠김 확인. spec·결과 [`impl-r2/`](impl-r2/).

### Product/UX 파생 검토
- 해당 없음 — 사용자 관측 동작 불변(테스트만 추가).

### 놓친 잠재 문제 + 대응
- 없음.

### 구현 보고
| 항목 | 내용 |
|---|---|
| 변경 | `update-boot-gate.test.ts` 입력 3 |
| gate | 가드 6종 OK(compositor-rules 발견 4·허용 4 · test-budgets 18 suites) · `eslint ./src ./scripts` 0 error·19 warning(이번 변경 파일 0 — prettier 정리 뒤 재실행) · typecheck 0 · 필터 없는 vitest 1,202파일 중 실패 2 — `claude-input.cli.integration` 8(root CLI 기준선) · `test-environment.hostile` 1(내부 `discovery-cache` 간헐 — 단독 2회 8/8, 손대지 않은 파일, r1.2 보고와 같은 관측) + `discovery-cache.test.ts` 1(같은 간헐) · `node --test` 1,269/1,269 · build·smoke-hosts·smoke-preload exit 0 |
| AC | AC1~AC18 ✅(각 좌표 이번 턴 필터 실행 green) · AC19 ⚠️ 사람 실기 |
| 합계 검산 | `✅ 18 · ⚠️ 1 · ❌ 0 = 총 19` |
| 대상 커밋 | `(r2 구현 — 검증자 기입)` |

### Review Signals — 사실만
- verify 1 확장 2건은 입력 부재였고 코드는 맞았다. 현재 라운드·impl 턴: `r2`.

---

## [검증자 기입] 파생 이슈

| # | 이슈 | 출처 pair / 계약·gate | 대응 방향 | 발견 분류 | disposition | 상태 |
|---|---|---|---|---|---|---|
| D-1 | §10 자리 목록 ↔ 검색 출력 불일치(EP-01 미분류 6 · EP-09 검색이 보임 집합을 못 찾음) | VP-01·VP-09 | 검색·목록 고정 | plan 내부 불일치 | PLAN_GAP | 닫힘 — [verify 2](verify.md) |
| D-2 | 다운로드 중 호스트 실패로 열린 뒤 설치 0 가드 미잠금(B08h) | VP-04 / B12 | B12 칸 채택 또는 경계 | 확장 | PLAN_GAP | 닫힘 — [verify 2](verify.md) |
| D-3 | 설치 포트 예외 → `internal-error` catch 미잠금(B11b) | VP-04 / B11 | B11 칸 채택 또는 경계 | 확장 | PLAN_GAP | 닫힘 — [verify 2](verify.md) |
| D-4 | 설계 커밋 `5d1c24ee`에 파일 이동 1건 | commit | 기록 | 비귀속 | NON_BLOCKING | 닫힘 — [verify 2](verify.md) |
