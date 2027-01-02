# Observability — 로깅 정본 (0123/0124)

> Orcinus orca 의 구조화 로깅 시스템 SSOT. 코드 정본: `app/src/shared/logging.ts`(계약) · `app/src/node/infra/log/`(구현) · `app/src/main/app/handlers/log.ts`(인제스트). IPC 채널은 [IPC_CONTRACT.md §2.13-b](../../IPC_CONTRACT.md), 보안 근거(마스킹 의무·DEV 가드)는 [security.md](security.md) §1.4/§1.7. 설계 이력: `docs/handoff/0123-logging-system/` · `0124-log-wiring/`.

## 1. 목표와 원칙

1. **에이전트 분석 가능** — 로그는 JSONL(1줄=1 JSON)로, 고정 이벤트명(`<domain>.<operation>.<state>`) 기준 grep/jq 만으로 "어떤 버전에서, 어떤 흐름 중, 어디서, 무엇이 실패했나"를 재구성할 수 있어야 한다.
2. **중앙집중** — 파일 소유자는 main 프로세스 하나. renderer/preload 는 제한된 IPC(`oo:log:emit`)로 `LogInput` 만 보내고, 공통 필드는 main 이 강제 부여한다(출처·버전 위조 방지).
3. **로거 장애 ≠ 앱 장애** — emit 은 절대 throw 하지 않는다. 내부 실패는 emergency 콘솔 1줄(1회성)로만 보고하고, 로거가 로거를 재귀 호출하지 않는다. 쓰기 실패 시 transport 는 스스로 비활성화된다.
4. **배포 최소화, 경계는 확실히** — prod 는 기본 `info` 이상만 파일 기록(카탈로그 화이트리스트 — §5), dev 는 `debug` 까지 파일 기록 + **콘솔 미러는 디버그 패널 "로그" 스위치 ON 일 때만**(0124 통합 게이트 — 기본 OFF 는 콘솔 침묵). dev 전용 경로는 `import.meta.env.DEV` 인라인 가드로 prod 번들에서 제거된다. **prod opt-in 디버그(0144)**: `~/.config/orcinus-orca/orcinus-orca.json` 의 `"debug": true` 면 부팅 시 `setLogDebug(true)` 가 prod 파일 레벨을 `info`→`debug` 로 올려 배포 후 진단 로그를 사용자가 직접 켤 수 있다(기본 false·미지정=off). 이때 메시지/턴 이벤트 스트림(`ipc.wire.event`)도 prod 파일에 남되 **메시지 본문은 제거**된다(§5).

## 2. 레코드 스키마 (`LogRecord`, schemaVersion 1)

| 필드 | 부여 주체 | 설명 |
|---|---|---|
| `schemaVersion` | main | 고정 `1` — 형식 변경 대비 |
| `timestamp` | main | UTC ISO 8601 |
| `level` | 호출자 | `error` · `warn` · `info` · `debug` |
| `event` | 호출자 | `<domain>.<operation>.<state>` — 소문자 세그먼트 2~5개(`LOG_EVENT_PATTERN`) |
| `scope` | 호출자 | 발생 모듈 (`child(scope)` 로 점 연결 — 예: `main.updater`) |
| `message` | 호출자(선택) | 사람용 부연 — 검색은 event 로 한다 |
| `process` | main | `main` · `renderer` · `preload` |
| `appVersion` / `sessionId` | main | 앱 버전 / 실행 단위 UUID(부팅마다 재발급) |
| `windowId` | main | renderer 발신 시 실제 sender 의 webContents id |
| `correlationId` | 호출자 or main | 작업 흐름 단위 — 미지정 시 `AsyncLocalStorage` 컨텍스트에서 자동 주입 |
| `error` | 호출자 | `SerializedError{name,message,code?,stack?,cause?}` (cause 깊이 ≤3) |
| `data` | 호출자 | 이벤트별 메타 — **원문(프롬프트/응답/도구 입출력) 금지, 수치·식별자만** |

## 3. 파이프라인과 파일

```
renderer/preload ─ orcinus-orca.log.* (≤32KB) ─┐
                                       ├→ zod(LogInputSchema) → LogManager.emit
main ─ getLogger().child(scope).* ─────┘     enrich → suppress → redact → JSONL
                                                                    └→ dev 콘솔 미러(로그 스위치 게이트, 0124)
파일: ~/.config/orcinus-orca/logs/ 에 프로세스마다 하나 — 셸 application.jsonl · 에이전트 호스트 agent-host.jsonl ·
      데이터 호스트 data-host.jsonl (홈 디렉토리 고정 — dev/prod 공통, 격리 없음)
로테이션: 파일마다 10MB × 5개(base + .1~.4) — 초과 시 오래된 것부터 삭제, 재실행 후에도 연속
종료: 셸은 will-quit 에서, 호스트는 조립 종료 뒤 closeLog()(flush) · fatal 경로는 flushLogSync() 즉시
```

- **반복 억제**: warn/error 는 fingerprint(`event|error.name|error.code`) 60초 창으로 첫 건만 기록, 창 만료 시 `suppressedCount` 집계 레코드.
- **Redaction**(파일 기록 직전 필수 통과): 민감 키(authorization/cookie/password/secret/token/apiKey/credential/privateKey/pat/auth/key …) + 값 패턴(Bearer/Basic/JWT/PEM/AWS AKIA/`sk-`/GitHub PAT/Slack) 재귀 마스킹 → `[REDACTED]`. 문자열 8KB 절단.

## 4. 신뢰 경계 (renderer 인제스트)

`oo:log:emit` 은 유일한 R→M one-way send 채널. main 은 `LogInputSchema`(strict) 로 level enum·event 패턴·scope 형식·문자열 8KB·payload 32KB·깊이 6/키 64/배열 128·`__proto__` 류 키를 검증하고, 실패는 폐기 + `ipc.payload.rejected` warn 집계. 공통 필드를 실어 보내면 strict 위반으로 거부된다. preload 는 `orcinus-orca.log.{debug,info,warn,error}` 4메서드만 노출한다(`ipcRenderer` 원본 미노출).

## 5. 이벤트 카탈로그 (prod `info` 화이트리스트)

카탈로그의 정본은 **코드**다 — main 의 `.info('<event>')` 호출이 곧 등재이고, 목록은 다음 명령으로 열거한다(산문에 복제하지 않는다 — 복제본은 갈린다):

```sh
rg -o "\.info\('[a-z.]+'" app/src/main --glob '!**/*.test.ts' | sed "s/.*'\(.*\)'/\1/" | sort -u
```

원칙:

- prod 파일에 남는 것 = 카탈로그 `info` + 모든 `warn`/`error`. 그 외는 `debug`(dev 전용).
- 앱 생명주기·부팅 스텝·DB 마이그레이션·세션 생성/재개·chat 턴 시작/완료/실패(메타만)·엔진 spawn·업데이터·스케줄러·확장 배포·설정 변경(키 이름만)·IPC 검증 실패.
- **금지**: 프롬프트/응답/도구 입출력 원문 · 스트리밍 델타(`agent_message_chunk`·`agent_thought_chunk` — **전 레벨·전 경로**, 구 콘솔 wire 덤프 포함, 사용자 결정 2026-07-18) · 함수 진입/종료 · 렌더링 상태 변경 · 비밀(마스킹 의무).
- **dev 전용 예외(사용자 결정 2026-07-18)**: 디버그 패널 "로그" 스위치 ON 일 때만 발화하는 `ipc.wire.event` debug 레코드는 창에 보내는 세션 이벤트 payload 전체(redaction·8KB 절단 통과)를 실을 수 있다 — debug 레벨 + 스위치 게이트의 이중 방어. 델타 2종은 이 예외에서도 제외.
- **prod opt-in 예외(0144, 사용자 결정 2026-07-22)**: orcinus-orca.json `"debug": true` 면 prod 도 `ipc.wire.event` 스트림을 파일에 남긴다 — 단 sink 가 `stripMessageContent` 로 **메시지 본문**(메시지 갱신의 `content` · 대기 입력의 ACP 블록 · `oo.text` · `oo.attachmentViews`)을 제거하고 종류·세션·메시지 id 등 비내용 메타만 남긴다. 대화 내용 유출 없이 흐름만 재구성하기 위함. dev sink(위)는 풀 payload 유지(무회귀). 델타 2종은 prod 경로에서도 제외. **범위 밖**: `tool_call_update` 의 입력·출력(도구 I/O)은 요구 범위 밖으로 유지되나 redaction(비밀 마스킹·8KB 절단)은 계속 통과 — 완전 제거는 후속 판단.
- 로그 문자열은 영어(root AGENTS.md §6).

## 6. 비범위 / Future

- **원격 전송/텔레메트리** — PRD §11 OQ4 미결(옵트인 정책 사용자 결정 대기). 로컬 파일이 종점.
- **crashReporter(네이티브 덤프) · Support Bundle · audit 로그 분리** — Future(0123 plan 비범위 참조).
- ~~debug 모드 런타임 토글 UI~~ — **0124 범위 편입(사용자 지시 2026-07-18)**: 디버그 패널 "로그" 스위치(기존 `oo:debug:setMock` 재사용, dev 전용)가 wire 이벤트 debug 기록 + 콘솔 미러를 통합 게이트한다.
- ~~prod 디버그 로그 토글~~ — **0144 구현(사용자 지시 2026-07-22)**: orcinus-orca.json `"debug": true` 로 prod 설치본도 debug 레벨 전체 + 본문 제거 wire 스트림을 파일에 남긴다(`setLogDebug` 런타임 setter — `initLog` 가 config 로드보다 먼저라 생성자 주입 불가). 신규 IPC 채널/설정 UI 추가는 여전히 비범위(파일 편집 기반).

## 7. 오류 보고(toast)

사용자에게 소비되지 않은 실패는 main의 `infra/error-report.reportError` 또는 renderer의 `shared/errors.reportError`로 보고한다. 두 함수는 기존 로깅 경로를 먼저 호출하고 토스트를 게시하며, 보고 과정의 예외는 다시 전파하지 않는다. 이미 transcript·인라인·모달에서 소비하는 실패와 정상 사용 가능한 폴백은 별도로 보고하지 않는다.

| 경로 | 책임 |
|---|---|
| main `infra/error-report` | Electron 비의존 보고 API·ready 창 집합·부팅 대기열·중복 cooldown |
| main `app/error-report-sink.ts`·`app/handlers/error.ts` | 창 전달·drain·파괴 정리. 로깅 및 drain 수신은 창 생성 전에 등록한다. |
| renderer `shared/errors` | 로그 동반 보고·main 보고 수신(중복 로그 없음)·스택·만료 타이머 |
| renderer `shared/ui/ErrorToastHost.tsx` | 게이트 화면에서도 표시하는 전역 호스트. Orcinus orca 테마·앱 폰트·reduced-motion을 따른다. |
| renderer `app/ErrorToastLayer.tsx` | 본문 클릭을 페이지·설정 탭 이동 또는 로그 위치 열기에 연결한다. Host에는 이동 콜백을 주입한다. |

`title`은 `APP_ERROR_TITLES`의 번역 키다. `detail` 미지정은 오류 메시지, `null`은 설명 숨김, 문자열은 명시 설명이며 `APP_ERROR_DETAIL_MAX`로 절단한다. 비밀 가능성이 있는 실패는 원문을 설명으로 보내지 않는다.
설명은 최대 8줄까지 표시하고 넘치면 말줄임한다. `target`은 선택적 이동 대상이며 기존 호출부는 생략한다. 본문 클릭은 이동 후 카드를 닫고, 닫기 버튼은 이동하지 않는다. 대상이 없으면 로그를 flush 한 뒤 셸 서비스로 로그 폴더(`infra/log.logDirectory()`)를 연다 — 프로세스마다 파일이 달라 한 파일을 고르지 않는다(`app/handlers/error.ts`). 폴더 열기 실패는 로그와 새 오류 토스트로 보고한다.

`publishErrorReport`는 같은 실패를 이미 로그한 scheduler 전이·설정 경고 합산에서만 사용한다. Scheduler는 매 실패를 로그하되 첫 실패와 성공 후 재실패에 게시하고, 설정 경고는 개별 로그를 유지하면서 카드 하나로 합친다. 파일 기록의 반복 억제·마스킹은 기존 LogManager 정책을 따른다.

동시 카드 상한·cooldown·표시 수명은 `errorToastModel.ts`, 부팅 대기열 상한은 `app-error.ts`가 소유한다. IPC의 공개 계약은 [IPC Contract](../../IPC_CONTRACT.md#213-d-error--소비되지-않은-오류-보고)에 있다.
