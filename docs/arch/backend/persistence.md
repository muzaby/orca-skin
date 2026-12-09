# Backend Architecture — Persistence (2계층·DB·FTS)

> 이 문서의 독자: AI agent (1순위), 팀 동료 (2순위)
> 관련 문서: [../../ARCHITECTURE.md](../../ARCHITECTURE.md) (인덱스), [overview.md](./overview.md), [adapters.md](./adapters.md), [provider-runtime.md](./provider-runtime.md)
> 진실의 기준: **코드와 어긋날 경우 코드 우선** — 발견 시 사용자에게 보고.
> Decision rationale: [ADR-009](../../decisions/009-harness-native-storage-authority.md) — native 원본과 Orcinus orca 보관 DB의 역할.

## 1. 데이터 영속성 — 2 계층 모델 (사용자 결정)

### 1.1 현재 상태 (Phase 3++)

| 항목 | 위치 | 상태 |
|---|---|---|
| **electron-store** (`infra/settings-store.ts`) | `<userData>/orcinus-orca-settings.json` (userData 는 OS별 — [runtime-ipc.md §3.3](./runtime-ipc.md)) | ✅ 완료 (키 카탈로그 §1.2) |
| **로컬 SQLite DB** (`db/`) | `<userData>/orcinus-orca.db` (better-sqlite3, WAL + foreign_keys) | ✅ Phase 3 완료 |
| **FTS5 전문 검색** | `messages_fts` 가상 테이블 (3 트리거로 `messages` 와 동기 유지) | ✅ Phase 3++ 완료 |
| **MCP 인증 비밀** | `orcinus-orca-secrets` (electron-store) + safeStorage 암호화 | ✅ Phase 3++ 완료 |
| **게시 원본 파일** | `~/.config/orcinus-orca/artifacts` (개발 profile은 `.dev` 하위) | 명시적 publisher의 문서·텍스트/코드·이미지 보관 |

### 1.2 electron-store 키 카탈로그

`app/src/data/infra/settings-store.ts` + `src/node/shared/protocol.ts` 의 `SettingsSchema` (zod 가 SSOT):

| 키 | 타입 | 기본값 | 용도 |
|---|---|---|---|
| `theme` | `'white' \| 'dark'` | `'white'` | Tweaks 테마 (2종) |
| `transcriptTextSize` | `'small' \| 'medium' \| 'large'` | `'medium'` | 대화 내용 텍스트 크기 — 트랜스크립트 글자 배율. 숫자는 renderer `shared/config/theme.ts` 가 매핑 |
| `transcriptWidth` | `'narrow' \| 'medium' \| 'wide'` | `'medium'` | 대화 기록 너비 — `--reading-column` px 매핑(같은 파일) |
| `sidebarCollapsed` | `boolean` | `false` | Sidebar 펼침 상태 |
| `sidebarWidth` | `number` | `248` | Sidebar 너비 (180–480, Phase 3+) |
| `lastBackend` | `Backend \| null` | `null` | 직전 활성 백엔드 (재시작 시 복원) |
| `lastSessionId` | `string \| null` | `null` | 재시작 후 세션 재개 |
| `windowBounds` | `{x, y, width, height} \| null` | `null` | BrowserWindow 위치·크기 복원 |
| `mcpEnabled` | `Record<string, boolean>` | `{}` | MCP 서버 on/off (키=name, 부재⇒true). mcp.json 정의와 분리. |
| `mcpMeta` | `Record<string, { description: string }>` | `{}` | MCP Orcinus orca 전용 메타 (순정 Claude 스키마 오염 방지). |
| `skillEnabled` | `Record<string, boolean>` | `{}` | Skill on/off (키=sourceId/name, 부재⇒true). |
| `authBypass` | `boolean` | `false` | 인증 게이트 우회 (디버그 패널 토글, DEV 전용 — security.md §1.7). 0157 에서 `ssoBypass` 에서 개명. |
| `language` | `string` | `'한국어'` | 선호 언어(LLM 응답 언어) — 시스템 프롬프트 `# User` 헤더로 매 턴 주입. `uiLocale` 과 별개. |
| `uiLocale` | `'ko' \| 'en'` | `'ko'` | UI 표시 언어(앱 크롬 로케일, 0096) — 렌더러 i18n 카탈로그 + 날짜/시간 포맷 로케일. 타임존은 설정 아님(항상 OS 로컬). |
| `accountInstructions` | `string` | `''` | 계정 지침 — 시스템 프롬프트 `# User` 헤더로 매 턴 주입. |
| `appFont` | `'sans' \| 'serif' \| 'mono'` | `'sans'` | 앱 전체 폰트 (`--font-app` 매핑). |
| `notifyOnComplete` | `boolean` | `false` | 턴 완료 시(창 비활성 한정) OS 네이티브 알림. |
| `spendingLimitUsd` | `number \| null` | `90` | 월간 지출 한도(USD) — 사용량 한도 바의 기준, null=무제한 (0079). |
| `autoUpdate` | `boolean` | `true` | 자동 업데이트 (0336) — 켜면 앱 시작 확인에서 찾은 새 버전을 앱을 열기 전에 설치. 손상 값은 `true` 로 복구. 데이터 호스트가 준비 메시지(`ready.autoUpdate`)로 셸에 알린다. |
| `scheduler` | `{ usageRecompute: { enabled, cron } }` | `usageRecompute.enabled: false` | 주기 실행 설정 — 사용량 recompute job (0091). 그룹은 default 를 들고 그룹 단위로 병합된다(`settings-store.ts` `mergeGroup`). 업데이트 확인 주기는 설정이 아니다(6시간 고정, 0336). |

**검증 전략**:
- Read: `SettingsSchema.safeParse()` → 실패 시 `{}` fallback (깨진 디스크 데이터 복원). read 는 순수 — 마이그레이션·디스크 쓰기는 lazy 1회 + patch 시(0092, write-on-read 제거).
- Write: `SettingsPatchSchema.parse()` → 병합 → `SettingsSchema.parse()`

### 1.3 로컬 DB (Phase 3 도입 완료)

> **선택 이유**: better-sqlite3 — 동기 API (Main thread 직접 실행, worker thread 불필요), Electron 호환, 마이그레이션 자체 관리 용이 (Drizzle/Prisma ORM 의존 없이 SQL 파일 직접 관리).

사용량 SQL은 `infra/db/usage-queries.ts`의 `UsageQueries`가 소유하며 `DbQueries.usage`로 접근한다. 같은 SQLite 연결과 transaction을 공유한다. `UsageTracker`는 이 사용량 객체만 받아 telemetry 기록·집계·발신을 맡는다. 세션 복원 조립은 `features/history/reader.ts`, row의 IPC 변환은 `infra/ipc/dto.ts`에 있다. `app/handlers/session.ts`는 입력 검증·조회 호출·현재 활동 상태 결합을 맡는다.

#### 현재 스키마

| 마이그레이션 | 내용 |
|---|---|
| `0001_initial.sql` | `sessions` + `messages` + `tool_calls` 테이블. WAL + foreign_keys pragma 설정. (`tool_calls` 는 `0004` 에서 제거) |
| `0002_projects.sql` | `projects` 테이블 + `sessions.project_id` FK (`ON DELETE SET NULL`). |
| `0003_messages_fts.sql` | `messages_fts` FTS5 가상 테이블 + INSERT/UPDATE/DELETE 3 트리거 (`messages` 와 동기 유지) + 기존 행 백필. |
| `0004_message_parts.sql` | `message_parts`(순서 보존 parts, provider-runtime.md §7) 테이블 + backfill, `tool_calls` DROP. `messages.content` 는 FTS5 text-cache 로 유지. |
| `0005_usage_events.sql` | `usage_events`(per-turn 사용량 원장) + 인덱스. (`0006` 에서 대체) |
| `0006_turn_usage.sql` | `usage_events` DROP → `turn_usage` + `turn_model_usage`(모델별 분해) 로 스키마 통일 (handoff 0002). 일/주/월 집계·컨텍스트 도넛 복원의 원장. |
| `0007_title_source.sql` | `sessions.title_source`(`'auto'` 기본) — 자동 제목 요약 vs 사용자 rename 보호 (handoff 0004). |
| `0008_provider_key.sql` | `sessions.provider_key`(nullable) — 마지막 턴에 사용된 provider key 기록 (handoff 0010). |
| `0009_message_complete.sql` | `messages.complete`(기본 1) — 중단/미완 어시스턴트 메시지 판별. |
| `0010_session_cwd.sql` | `sessions.cwd`(nullable) — 세션 작업 디렉토리 (workspace 격리, 0074~0075). |
| `0011_session_lineage.sql` | `session_lineage` 테이블 — Conversation Continuity fork/handoff 계보 (handoff 0051). |
| `0012_provider_limits.sql` | `provider_limits` 테이블 — provider별 월간 지출 한도 (0080~0082). |
| `0013_schedules.sql` | `schedule_runs` 테이블 — scheduler job 실행 이력 원장 (0091). |
| `0014_provider_usage_report_cache.sql` | `provider_usage_report_cache` 테이블 — provider 당 원격 사용량 스냅샷. `report_json`은 `{ baselineUsable, raw }` 봉투이며 `baselineUsable`은 월 계산에 쓰이지 않는 호환 필드다. `quota_{limit,used,remaining}_usd`가 한도·월 사용액을 보존하고 `usedUsd`의 월은 `asOf`, 없으면 받은 시각 `fetchedAt`으로 판정한다. 원격 fetcher를 주입한 배포에서만 채운다. |
| `0015_pinned.sql` | 고정(pin) 섹션 지원 컬럼 (0129). |
| `0016_turn_model_context_window.sql` | `turn_model_usage.context_window`(nullable) — SDK 실측 컨텍스트 윈도 영속. 재로드 도넛 분모가 라이브와 같은 실측값을 쓰게 해 렌더러의 모델명 추측 목록을 걷어냈다 (0149). |
| `0017_session_extra_dirs.sql` | `sessions.extra_dirs`(nullable JSON 배열) — 세션에 허용한 추가 참조 경로. Work는 유휴 상태의 명시 폴더 추가 명령으로 확장할 수 있다. |
| `0018_managed_worktrees.sql` | `managed_worktrees` — Orcinus orca가 생성한 Git worktree의 저장소·경로·branch·base OID와 nullable 세션 연결. |
| `0019_session_baseline.sql` | `sessions.baseline_oid` — 격리 세션이 시작된 기준 커밋 OID. |
| `0020_session_baseline_ref.sql` | `sessions.baseline_ref` — 기준 ref 이름. |
| `0021_artifacts.sql` | `artifact_files` + `session_artifacts` — 게시 원본 파일 메타와 세션별 게시 참조 (0223). |
| `0022_session_agent_kind.sql` | `sessions.agent_kind` — 에이전트 종류 컬럼 도입 (0224). |
| `0023_session_agent_kind_code.sql` | `agent_kind` 값 어휘를 `code`/`work` 로 확정 — 구 `coding` 이행. |
| `0024_artifact_preview_formats.sql` | 게시 파일 `kind` 와 텍스트/코드·이미지 미리보기 형식 재구축. |
| `0025_artifact_catalog.sql` | `kind: file` + `category` + `pinned` — 일반 출력 파일 등록과 카탈로그 고정. |
| `0026_project_paths.sql` | `projects.cwd`·`cwd_key` + 부분 UNIQUE 인덱스 — 시작 폴더 식별. |
| `0027_background_events.sql` | `background_task_events` — 백그라운드 작업 원본 journal (0231). |
| `0028_provider_usage_periods.sql` | `provider_usage_periods`의 (provider, 일/월, 기간) 합계와 `provider_usage_period_models`의 기간별 모델 내역. 개별 미제공 수치는 NULL로 보존하며 빈 내역은 기존 행을 유지한다. 제공한 기간 합계와 모델 집합은 최신 보고로 교체하고 캐시와 같은 transaction으로 저장한다. 현재 목록은 [생성 인벤토리](../../generated/inventory.md)를 따른다. |
| `0029_native_history.sql` | `sessions.hidden_at`·native snapshot/frontier·native 메시지 ID 연결·native 검색 인덱스. 기존 대화·사용량·게시 참조는 유지한다. |
| `0030_native_history_cursor.sql` | native snapshot과 원자적으로 확정하는 nullable 읽기 커서. |
| `0031_turn_context_usage.sql` | 마지막 모델 스텝의 컨텍스트 사용량과 한도를 턴 합산 원장과 구분해 보관한다. |
| `0032_native_session_recovery.sql` | 원본 보관 만료 시 replacement native ID·보관 경계·첫 입력 영수증을 영속한다. |
| `0033_session_last_model.sql` | 세션의 마지막 사용 모델(`last_model`)을 nullable로 보존한다. provider와 같은 UPDATE로 저장하고 앱 재시작의 Composer 복원에 사용한다. |
| `0035_scheduled_tasks.sql` | 사용자 예약 작업 정의(`scheduled_tasks`)와 실행 이력(`scheduled_task_runs`). 프로젝트 삭제는 `project_id`만 비우고 작업 삭제는 이력을 함께 지운다. |
| `0036_message_key.sql` | `messages.message_key`를 추가한다. 번호가 있는 행은 세션 안에서 유일하며 기존 행은 NULL을 유지한다. |

**마이그레이션 규칙**:
- `src/data/infra/db/migrations/NNNN_<name>.sql` (NNNN = 0으로 패딩된 일련번호)
- 한 번 머지된 마이그레이션은 절대 수정하지 않는다 (스키마 변경은 새 마이그레이션으로) — `app/scripts/check-migrations-appendonly.mjs` 가 CI·release 게이트에서 **기계 강제** (0087)
- 앱 시작 시 `infra/db/migrate.ts` 가 자동 실행. `_migrations` 메타 테이블로 실행 이력 추적.

#### 저장 대상 (현재 구현)

`sessions.agent_kind`는 `code|work` 출생값이며 현재 컬럼 계약은 `0023_session_agent_kind_code.sql`이 확정한다. 종류를 생략한 신규 insert의 기본값은 Code다. 재개는 DB 값을 읽고 fork/handoff는 원본 종류를 계승한다. 준비 중에는 live lease가 같은 역할을 맡으며, 종류 충돌은 큐 적재 전에 거부한다. 해제된 lease를 보존하는 별도 초안 레지스트리는 없다.

종류의 현재 저장값은 code/work다. 구형 coding 값의 이행은 후속 컬럼 migration에서 수행하며 sessions의 PK와 참조 테이블을 유지한다. 현재 DB 읽기는 엄격한 종류 검증을 거친다. Renderer의 구형 `LOAD_SESSION` 입력만 명명된 decoder에서 coding 또는 필드 누락을 code로 변환하며, 그 외 값은 오류로 처리한다.

Work의 표시 경계는 `message_parts`에 `response_boundary` JSON으로 저장한다. `begin`과 `end`는 수신 구간 ID를 공유하고 `end.outcome`은 `ended|aborted|failed|unknown`이다. `ended`는 수신 구간 종료를 뜻하며 작업 성공 판정이 아니다. writer는 begin이 속한 메시지 주소에 end를 추가하므로 telemetry 이후에도 marker만 있는 새 메시지를 만들지 않는다. 이 part는 FTS 본문·모델 컨텍스트·복사 텍스트에 합류하지 않는다. crash로 end가 없으면 불완전 구간으로 복원한다.

| 테이블 | 저장 내용 |
|---|---|
| `sessions` | sessionId, title, title_source, backend, agent_kind, provider_key, cwd, extra_dirs, baseline_oid, baseline_ref, projectId, createdAt, updatedAt, lastMessagePreview |
| `managed_worktrees` | Orcinus orca 가 만든 Git worktree — 저장소·경로·branch·base OID·nullable 세션 연결 (0209~0211). 표시명 정본 |
| `artifact_files` / `session_artifacts` | 게시 원본 파일 메타(profile 상대 경로·hash·휴지통 이력) / 세션별 게시 참조 — §1.4 |
| `background_task_events` | 백그라운드 작업 원본 journal — [background-tasks.md](./background-tasks.md) |
| `messages` | sessionId FK, role, content(text — FTS5 text-cache), complete, createdAt, `message_key`, metadata(JSON) |
| `message_parts` | messageId FK, 순서 보존 parts (text/tool/reasoning …, provider-runtime.md §7) |
| `turn_failures` | 세션의 실패 발생 ID에 원래 user 행과 오류 part를 연결한다. 데이터 호스트는 part와 영수증을 한 트랜잭션으로 저장하고, 동일 요청이 재전달되면 최초 영수증을 반환한다. |
| `projects` | id, name, instructions, cwd, cwd_key, pinned_at, createdAt, updatedAt |
| `turn_usage` / `turn_model_usage` | per-turn 사용량 원장 + 모델별 분해 (토큰·cost_usd·context_window) |
| `provider_limits` | provider별 월간 지출 한도 (0080) |
| `provider_usage_report_cache` | 원격 스냅샷의 한도·월 사용액·수신 시각·호환 봉투 |
| `provider_usage_periods` / `provider_usage_period_models` | 원격 일/월 합계·기간별 모델 집합. 표시 합성은 [IPC 계약 §2.12](../../IPC_CONTRACT.md#212-cost-phase-3)를 따른다. |
| `session_lineage` | fork/handoff 계보 (0051) |
| `schedule_runs` | scheduler job 실행 이력 (0091) |
| `scheduled_tasks` | 사용자 예약 작업. 트리거·명령은 JSON 열(`trigger_json`·`action_json`, 형태는 `shared/scheduled-tasks.ts`)이고 재시작 복원의 정본이다. |
| `scheduled_task_runs` | 예약 작업 실행 이력 — 출처·상태·사유·대화 id·종료 코드·출력 꼬리. 작업당 최근 실행만 보존한다. |
| `messages_fts` | FTS5 가상 테이블 (content + sessionId 인덱싱. rank 정렬. `toFtsMatch` 가 토큰마다 `*` wildcard 부착.) |

프로젝트는 선택한 시작 폴더를 nullable `cwd`에 저장하며 `cwd_key`의 부분 UNIQUE 인덱스로 같은 정규화 경로를 재사용한다. Windows 경로의 대소문자·구분자·끝 구분자는 식별에 영향을 주지 않고, 이름이 같아도 경로가 다르면 별개다. 경로 정규화는 lexical 비교이며 심볼릭 링크를 다른 실제 경로로 바꾸지 않는다. 시작 폴더와 격리 worktree의 실행 cwd는 별도 값이다. 신규 전송은 실행 준비가 성공한 뒤 프로젝트를 ensure하고 SDK 확인 시 세션에 연결한다. SDK 시작이 실패하면 준비된 빈 프로젝트가 남을 수 있다. 기존 경로 없는 프로젝트·미분류 세션은 강제 재분류하지 않는다.

#### FTS5 검색

`db/queries.ts` 의 `toFtsMatch(q)` — 공백으로 토큰 분리 후 모든 토큰에 prefix wildcard `*` 부착 (예: `진행 중` → `"진행"* "중"*`). 결과는 FTS5 rank 정렬, LIMIT 적용.

#### PRAGMA · content 기록 시점 (0107 — 스트리밍 영속 핫패스)

- **`synchronous = NORMAL`** (WAL 공식 권장 조합). PRAGMA 한 벌(WAL · `synchronous=NORMAL` ·
  `foreign_keys`)은 `infra/db/file-database.ts` 가 소유하고 Core DB(`infra/db/index.ts`)와 plugin
  파일 DB가 같은 사본을 쓴다 — 갈리면 한쪽만 기본 FULL 로 돌아간다. 기본 FULL 은 커밋마다 fsync 해 스트리밍 persist(동기 better-sqlite3, 버스 critical 구독자)가 이벤트 루프를 점유했다. **트레이드오프**: 앱 크래시는 무손실, 정전/OS 크래시 시에만 최근 커밋 롤백 가능(DB 무결성은 보존 — WAL 특성).
- **`messages.content`(FTS5 text-cache) 는 메시지 마감 시 1회 기록** — 스트리밍 중 블록마다 누적 전체를 재기록하면 `messages_au` 트리거가 매번 전체 재색인(응답 길이에 초선형). 마감 경계 = telemetry persist · `commitUserMessage` · chatCancel(`finalizeTurn`). 트랜스크립트 복원은 `message_parts` 만 쓰므로(loadParts) 화면 영향 없음.
- **finalize 이전 비정상 종료(크래시·adapter error·중단 시 DB 마감 실패)의 FTS 공백**은 `rebuildIncompleteMessageContent`(features/chat/recovery)가 복구 — 부팅(chat-recovery 스텝) + 해당 세션 다음 `chat:send` 초입, 둘 다 `recoverDanglingToolCalls` **이전** 실행(complete=0 이 대상 식별자).

#### 1.4 계층 2 — 게시 원본 파일

`features/artifacts`가 게시 파일 검증·보관·상태·휴지통을 소유한다. 본문은 `~/.config/orcinus-orca/artifacts/<artifactFileId>/<filename>`, 개발 profile은 같은 루트의 `.dev/<artifactFileId>/<filename>`에 둔다. DB의 `artifact_files`는 profile 상대 경로·초기 hash/크기·휴지통 이동 이력을 저장하며 세션 FK를 갖지 않는다. `session_artifacts`는 세션별 게시 참조이고 같은 SQLite 연결의 `DbQueries.artifacts`가 transaction을 소유한다.

- 도구는 채널의 cwd·extraDirs 또는 OS 사용자 Temp 아래의 `orcinus-orca` 앱 폴더와 그 하위에 있는 완성된 로컬 Markdown/HTML·텍스트/코드·이미지 파일을 읽어 게시 원본으로 복사한다. OS Temp 부모와 형제는 자동 게시 입력에 포함하지 않는다. Temp 경로는 `infra/config/temp-path.ts`를 따르며 게시 입력 허용에만 사용한다. 허용 확장자·언어·MIME 정본은 `features/artifacts/formats.ts`이며 UTF-8 또는 이미지 서명과 파일 크기를 검사한다. 입력 원본을 이동하거나 삭제하지 않는다. 일반 readRoots의 앱 설정/런타임 경로는 게시 입력 권한에 포함하지 않는다.
- 일반 출력은 Work에만 주입하는 `TurnExtensions.outputFiles`로 수집한다. 완성본 위치는 OS 사용자 임시 폴더 아래 `orcinus-orca` 앱 폴더 바로 아래 파일이다. 공통 `infra/config/temp-path.ts`가 OS의 `os.tmpdir()` override를 기준으로 앱 폴더를 결정한다. Code와 Work 모두 SDK의 additionalDirectories와 workspace 가드에 같은 앱 루트를 추가하며 사용자 extraDirs 기록은 바꾸지 않는다. 성공한 Write/Edit의 파일과 Stop 응답의 명시적 로컬 Markdown 파일 링크를 수집하고, 루트 바로 아래 파일만 받아 중간 하위 폴더와 다른 경로·리디렉션을 제외한다. 디렉터리 전체를 스캔하지 않는다.
- 일반 파일은 `category: file`의 메타데이터와 세션 참조를 등록하며 보관 사본을 만들지 않는다. 파일 작업은 등록한 `input_source`가 `orcinus-orca` 앱 폴더 바로 아래의 일반 파일인지 재검사하여 원본을 사용한다. 기존 DB의 고유 `relative_path` 필드는 일반 파일에서 `temporary/<파일 ID>/<파일명>` 등록 키이며 실제 읽기 경로가 아니다. 같은 세션·원본 경로·category의 최신 버전을 표시하며 동일 내용의 반복 수신은 기존 참조를 재사용한다. Office·PDF 등은 원본 다운로드를 지원하고 미리보기 지원 형식과 별개로 분류한다. 크기 제한과 DTO는 [IPC 계약](../../IPC_CONTRACT.md#26-a-산출물-게시-파일)을 따른다.
- `orcinus-orca` 앱 임시 폴더는 Code와 Work 세션이 공유하므로 모델에는 작업별로 다른 파일명을 사용하도록 안내한다. Write 수집은 입력 본문과 읽은 파일 내용까지 확인하고 불일치는 거부한다. Stop 링크는 모델이 완성본으로 명시한 현재 파일을 등록하며 파일 작성 주체를 증명하는 별도 OS 격리는 아니다. 동일 내용이면 기존 참조를 재사용하고 변경된 내용은 새 메타데이터로 등록한다. 같은 시각의 버전도 원본별 게시 시각을 단조 증가시켜 최신 순서를 보존한다. 정책 변경 전 OS Temp 부모의 일반 출력은 이관하거나 새 자동 범위에서 읽지 않으며, 새 앱 폴더 원본 소실 시 관리 사본으로 대체하지 않는다.
- 일반 출력 hook 결과는 SDK result 경계에서 telemetry 전에 `output.captured`로 합류한다. Write/Edit는 원래 tool ID의 메시지, Stop은 현재 확인된 응답 경계의 메시지에 artifact part를 영속한다. 다른 세션·없는 호출·없는 경계는 연결하지 않는다. 같은 파일의 같은 메시지 연결은 멱등이며, 이후 턴에서 명시적으로 재수집하면 그 턴에도 연결한다. 중단된 호출의 지각 결과는 버린다.
- 아티팩트 카탈로그는 최신 버전을 먼저 고른 후 휴지통 이력 항목을 제외하여 삭제한 파일의 이전 버전이 다시 나타나지 않게 한다. 같은 파일을 참조하는 fork는 하나로 표시하고 파일 단위 고정 상태를 저장한다. 고정 상태는 같은 원본의 새 게시 버전에 승계한다. 일반 출력 파일은 카탈로그 대상이 아니다.
- Composer의 파일 선택·드래그·클립보드 이미지 첨부는 전송 정규화 단계에서 같은 `orcinus-orca` 임시 폴더 아래 고유 파일명으로 보관한다. 원래 표시 이름과 보관 경로·SHA-256을 첨부 파트에 보존하고, 이미지 썸네일과 기존 모델 본문 주입은 유지한다. 컨텍스트는 이 첨부 메타데이터를 사용하며 경로가 없는 과거 첨부는 이름만 표시한다. 출력 수집은 세션에 등록된 첨부와 경로·내용 hash가 같은 파일을 제외한다.
- 미리보기는 저장과 같은 파일 큐·제한 읽기·읽기 전후 소유권 검사를 사용한다. DB에 본문을 추가하지 않으며 현재 파일을 다시 검증해 경로 없는 본문 DTO로 전달한다.
- 게시 성공은 파일과 세션 publication 확정이다. 실제 publisher tool_result 영수증과 원래 tool_call을 검증한 뒤 그 메시지에 artifact part를 연결한다. 중간 종료로 연결이 없더라도 우측 목록에 게시를 보존한다.
- 파일은 외부에서 수정·삭제될 수 있다. missing/unavailable은 실제 상태 조회 결과이며 영속 삭제 플래그가 아니다. 게시 당시 hash를 불변 백업 보장이나 현재 소실 판정에 사용하지 않는다.
- fork는 기존 메시지 복사 transaction 안에서 자식 publication과 part ID를 복제하고 같은 artifactFileId를 참조한다. 대화 목록 제거는 게시 참조와 파일을 보존한다.
- 사용자 삭제는 OS 휴지통 이동이다. 게시 기록은 보존하며 `lastTrashedAt`는 과거 행위일 뿐 현재 파일 없음의 원인을 단정하지 않는다. 이동 후 DB 기록 실패는 별도로 보고한다.
- 새 요청이 만든 임시/실패 파일만 정리한다. 전역 orphan scan·자동 GC는 없다. 종료는 신규 commit을 차단하며 강제 프로세스 종료 때 미등록 파일이 남을 수 있다.
- Jira 첨부 저장은 DB나 세션 publication을 만들지 않는 Plugin 임시 산출물이다. 공통
  `orcinus-orca` Temp 아래 `jira/<auth>/<selector>/<batch>/`에만 공개하고, 먼저 숨은 `.staging`
  디렉터리에 배타적으로 쓴 뒤 전체 결과의 출력 예산까지 통과한 batch만 디렉터리 rename으로 한 번에
  공개한다. 요청 실패·취소·예산 초과는 그 stage만 지우며, 충돌 파일을 덮어쓰지 않는다. 비정상 종료로
  남은 오래된 stage는 다음 Jira store 준비 때 정리하고 이미 공개된 batch는 자동 삭제하지 않는다.

#### Mail Plugin 캐시

POP3 Mail Plugin은 Core `orcinus-orca.db`와 분리된 계정별 `mail.db`를 `<userData>/plugins/mail/<accountId>/`
아래에 소유한다. DB는 Core와 같은 PRAGMA 한 벌을 쓰고 `_migrations` 메타도 Core와 같은 사본
(`infra/db/migration-meta.ts`)을 쓰며, 적용할 SQL 목록만 플러그인이 갖는다. UIDL ledger·메일 본문
및 FTS5 색인·첨부 metadata·동기화 상태를 함께 기록한다. 메일 행은 저장 본문의 출처(`plain`·`html`·`attachment`·`none`)를
함께 기록하며, 플러그인 마이그레이션은 한 건씩 SQL과 적용 기록을 같은 트랜잭션으로 적용한다(0302). 원격 UIDL 소실은 ledger를 `missing`으로 표시할
뿐이고 본문·색인·첨부는 retention 정리 시점까지 남긴다. 첨부 바이트는 같은 계정 디렉터리의 내부 파일로
저장하고, 모델에는 불투명 attachment id만 돌려주며 요청 시 Temp로 복사한다.

공개 계약은 [IPC_CONTRACT.md](../../IPC_CONTRACT.md#26-a-산출물-게시-파일), 설계 근거와 검증 기준은 [게시 도구 계획](../../handoff/0223-artifact-publisher/plan.md)에 있다.

파일 SQLite 연결은 `infra/db/file-database.ts`가 열고 초기화 실패 시 닫는다. 스키마와 SQL은
메일 플러그인 소유다. 도구 작업마다 연결을 열고 `finally`에서 닫으며, 동시 sync는 Promise만
공유한다. 메시지 저장 취소 시 미완성 첨부를 정리하고 이미 완료된 메시지는 보존한다.

#### 어댑터 외부 저장과의 관계

- 하네스의 native 저장소가 세션·실행 컨텍스트의 원본이다. Claude는 `CLAUDE_CONFIG_DIR` 또는 기본 루트, OpenCode는 native 환경의 DB·리소스를 사용한다. Orcinus orca 엔진 설정은 실행 오버라이드다.
- 일반 대화 열기는 `session.load`에서 `oo:session:history-page`의 `latest`를 요청한다. 데이터 호스트는 SQLite에 출판한 세대에서 최신 5턴과 backend를 반환한다. 응답 상한에 닿으면 창은 유휴 시간에 `withinUnit` 커서로 같은 단위를 마저 읽는다. renderer는 첫 paint 기회를 준 뒤 `session.refresh`를 호출하고, 요청 번호와 세대로 늦은 응답을 거른다. 미준비 세션은 색인을 우선 준비한다. 복구와 분기에는 전체 보관 이력을 사용한다.
- 작업·에이전트·프로세스·컨텍스트 소스 목록은 같은 세대에 저장한다. 패널을 열면 해당 목록을 커서로 읽고, 항목을 선택하면 필요한 상세를 64 KiB씩 읽는다.
- `native_history_snapshots.cursor_json`은 마지막 성공한 source/revision/checkpoint를 영속한다. null은 아직 커서를 확정하지 않은 자료다. Claude는 UTF-8 byte offset·파일 identity·prefix digest, OpenCode 1.x는 session별 sequence·projection digest를 사용한다. 실패/경합에서는 커서를 앞당기지 않는다.

보관 표시용 `payload_json`은 메시지·커서 기준 정보만 담고 어댑터 원본은 같은 행의 `raw_json`에 보존한다. 전체 보관 이력을 읽는 경로는 legacy 행의 내장 raw를 원자적으로 분리하며, 분리가 끝난 행에는 다시 쓰지 않는다. Claude의 검증된 이어붙이기 경로만 `previous.raw()`로 원본 열을 읽고, 표시·원본 누락 복구는 메시지 사본을 사용한다.

- Claude 표시 투영은 완전한 command-message/name/args 래퍼를 slash 입력으로 복원하며 native 원본·UUID·인수는 보존한다. cursor의 adapter 소유 `projectionVersion`이 다르면 원본 식별자를 유지한 채 표시 사본을 다시 만들며, 일반·인용·불완전 XML과 자동 입력 origin은 유지한다.
- `SessionAdapter.readHistory`는 모델 호출 없이 원본을 읽고, `app/native-history.ts`가 실행과 같은 backend/env/settings를 전달한다. 살아 있는 runtime은 유휴 상태여도 화면 재진입으로 폐기하지 않는다. 해당 세션의 조회는 busy로 반환해 실시간 상태와 보관 화면을 유지한다. runtime이 없는 세션에서 `features/history/native-sync.ts`는 유휴 상태와 변경 토큰을 읽기 전후 확인한 뒤 snapshot·frontier·검색 인덱스·읽기 커서를 원자 교체한다. native 형식은 하네스 모듈만 해석한다.
- `features/history/native-projection.ts`가 native 본문에 실제 message/tool ID로 Orcinus orca 첨부·도구 메타데이터를 결합하고 frontier 이후 live 행을 붙인다. 매핑이 없는 과거 부가 기록은 말미에 보존하며 안내한다. 원래 messages/parts·사용량·artifact·background journal은 삭제하거나 재발행하지 않는다.
- 원본 미완료·접근 실패·부재·이관 미완료는 마지막 정상 사본을 유지하고 `nativeSync`로 반환한다. renderer의 보조 조회 실패는 기존 transcript를 유지하며 세션 열기 오류를 띄우지 않는다.
- 명시 전송에서 원본 부재가 확인되면 하네스별 `recoverSession`으로 복구한다. Claude는 Orcinus orca가 발급한 새 UUID를 SDK의 `sessionId`로 전달하고 OpenCode는 서버가 발급한 새 native ID를 사용한다. 이후 원본 조회·재개·분기는 새 native ID를 사용하며, 화면과 DB의 대화 ID 및 분기 계보는 기존 Orcinus orca 세션에 연결한다. 접근·인증 실패는 원본 부재로 간주하지 않는다.
- 복구는 native 생성과 DB binding 변경 전에 입력 예산을 검사한다. 전체 보관 문맥·새 입력·정규화 첨부·추가 지시의 UTF-8 바이트 상한이 컨텍스트 창의 80%를 넘으면 전송을 중단하고 보관 대화를 유지한다. OpenCode는 선택된 설정 모델의 `limit.context`, Claude는 명시 1m 표시를 사용하며 모르는 창은 200k로 보수적으로 처리한다. 미수신 replacement 재시도도 같은 검사를 거친다. 임의 생략·요약은 하지 않는다.
- `native_session_recovery`는 이전 표시 대화와 local frontier, native ID, 첫 입력의 native message ID·사용자 표시 텍스트·수신 여부를 저장한다. 복구 첫 prompt에만 보관 대화와 새 입력을 함께 전달하고, echo와 원본 재조회는 새 입력만 사용자 버블에 표시한다. 이전 대화는 보관 prefix로 유지하며 기존 native cursor는 폐기한다. 재만료하면 전체 표시 대화를 다시 보관한다.
- native 생성과 Orcinus orca DB 저장은 분산 transaction이 아니다. 생성 후 DB 경합이 발생하면 빈 native 세션이 남을 수 있으나 보관 대화는 보존한다. 첫 prompt 수신 여부는 원본 message ID로 확인하여 재시작 후 동일 문맥을 반복 전송하지 않는다.
- Orcinus orca 대화 제거는 `hidden_at`을 기록해 목록·검색·load·send에서 제외한다. native 세션과 작업 폴더, 보관 행·게시 참조를 보존한다. 늦게 도착한 insert는 숨김을 해제하지 않는다.

#### 백업 전략

- 앱 데이터 백업에는 해당 profile의 DB와 게시 원본 폴더가 필요하며, CLI 재개를 보존하려면 하네스 native 저장소와 작업 폴더도 별도로 보존해야 한다. 현재 앱 내 전체 백업/복원 기능은 없다.
- export 형식: TBD (zip / tar.gz / DB dump)

---



## sessions.provider_key (0008, handoff 0010)

`0008_provider_key.sql` 은 `sessions.provider_key TEXT` nullable 컬럼을 추가한다. 세션의 adapter 잠금 제약은 `sessions.backend`가 담당한다. 자격 토큰은 평문·해시 어느 형태로도 DB에 저장하지 않는다.

기존 세션의 idle 전송은 모델 해석을 마친 직후 실행 전에 `provider_key`·`last_model`을 함께 기록한다. 새 세션은 SDK init에서 기록하고 이후 echo 커밋에서도 같은 턴 값을 기록한다. busy 큐 전송·보내지 않은 칩 변경은 기록하지 않으며 preview·메시지는 echo 커밋 시점에 남긴다.
