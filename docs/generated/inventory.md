<!-- 생성물 — 직접 편집 금지. `cd app && node scripts/check-doc-inventory.mjs` 로 재생성한다. -->

# 코드 인벤토리 (생성물)

> 이 문서는 **코드를 세어 만든 것**이다. 사람이 고치면 CI 가 실패한다
> (`check-doc-inventory.mjs --check` 가 재생성 결과와 대조한다).
>
> **다른 문서는 이 수치를 옮겨 적지 않는다.** 수치가 필요하면 이 표를 링크한다 — 사본을 만들면
> 반드시 갈라진다(0177 이 전수 동기화한 채널 수가 6일 만에 재드리프트한 것이 그 증거다).

| 항목 | 수 | 정본 |
|---|---|---|
| IPC 채널 | **126** | `app/src/shared/ipc.ts` |
| IPC 도메인 | **29** | `app/src/shared/ipc.ts` |
| NormalizedEvent variant | **29** | `app/src/shared/ipc.ts` |
| settings 키 | **27** | `app/src/node/shared/protocol.ts` |
| main 수직 슬라이스 | **16** | `app/src/{main,agent,data,node}/features/` |
| main contracts 모듈 | **7** | `app/src/{main,agent,data,node}/contracts/` |
| IPC 핸들러 | **24** | `app/src/{main,agent,data,node}/app/handlers/` |
| DB 마이그레이션 | **40** | `app/src/data/infra/db/migrations/` |
| renderer feature | **14** | `app/src/renderer/src/features/` |

## 내역

### IPC 채널 (126)

`oo:agent:list` · `oo:artifact:catalog` · `oo:artifact:list` · `oo:artifact:preview` · `oo:artifact:reveal` · `oo:artifact:save` · `oo:artifact:setPinned` · `oo:artifact:status` · `oo:artifact:trash` · `oo:backend:list` · `oo:boot:report` · `oo:boot:whenReady` · `oo:chat:backgroundEvent` · `oo:chat:backgroundState` · `oo:chat:backgroundSubagent` · `oo:chat:cancel` · `oo:chat:discardSession` · `oo:chat:event` · `oo:chat:promoteBackgroundTask` · `oo:chat:send` · `oo:chat:steerCancel` · `oo:chat:steerSendNow` · `oo:chat:stopBackgroundTask` · `oo:chat:stopSubagent` · `oo:composer:catalog` · `oo:composer:catalog-invalidated` · `oo:composer:catalog-release` · `oo:concurrency:event` · `oo:cost:refreshUsage` · `oo:cost:setProviderLimit` · `oo:cost:usage` · `oo:cost:usageEvent` · `oo:cost:usageStats` · `oo:debug:getMock` · `oo:debug:setMock` · `oo:engine:add` · `oo:engine:delete` · `oo:engine:importUserSettings` · `oo:engine:read` · `oo:engine:update` · `oo:error:drain` · `oo:error:reportEvent` · `oo:error:revealLog` · `oo:extensions:catalog` · `oo:extensions:changed` · `oo:extensions:managed-mcp-changed` · `oo:extensions:open` · `oo:extensions:opencode-plugins-changed` · `oo:extensions:setEnabled` · `oo:files:folder-changed` · `oo:files:list` · `oo:files:openContextFile` · `oo:files:openPath` · `oo:files:pickAttachments` · `oo:files:pickDirectory` · `oo:files:readAttachment` · `oo:git:branches` · `oo:git:checkout` · `oo:git:diffPatch` · `oo:git:snapshot` · `oo:harness:availability` · `oo:harness:recheck` · `oo:install:start` · `oo:install:status` · `oo:log:emit` · `oo:mcp:add` · `oo:mcp:delete` · `oo:mcp:list` · `oo:mcp:update` · `oo:notify:show` · `oo:permission:respond` · `oo:permission:setMode` · `oo:project:create` · `oo:project:delete` · `oo:project:list` · `oo:project:listSessions` · `oo:project:setPinned` · `oo:project:update` · `oo:provider:connect` · `oo:provider:continue` · `oo:provider:login` · `oo:provider:reauth` · `oo:provider:revoke` · `oo:provider:state` · `oo:schedule:changed` · `oo:schedule:create` · `oo:schedule:delete` · `oo:schedule:list` · `oo:schedule:listRuns` · `oo:schedule:promptReport` · `oo:schedule:promptStart` · `oo:schedule:runNow` · `oo:schedule:setEnabled` · `oo:schedule:update` · `oo:search:messages` · `oo:session:addDirectory` · `oo:session:cwd` · `oo:session:delete` · `oo:session:history-page` · `oo:session:list` · `oo:session:listAll` · `oo:session:load-cancel` · `oo:session:native-resources` · `oo:session:native-resources-changed` · `oo:session:refresh` · `oo:session:rename` · `oo:session:setPinned` · `oo:session:titleEvent` · `oo:settings:get` · `oo:settings:set` · `oo:skills:author` · `oo:skills:list` · `oo:skills:open` · `oo:skills:remove` · `oo:skills:setEnabled` · `oo:skills:showInFolder` · `oo:skills:upload` · `oo:update:check` · `oo:update:download` · `oo:update:progressEvent` · `oo:update:quitAndInstall` · `oo:update:state` · `oo:update:stateEvent` · `oo:window:close` · `oo:window:maximize` · `oo:window:minimize`

### IPC 도메인 (29)

`session 13` · `chat 12` · `schedule 10` · `artifact 8` · `files 7` · `skills 7` · `extensions 6` · `project 6` · `provider 6` · `update 6` · `cost 5` · `engine 5` · `git 4` · `mcp 4` · `composer 3` · `error 3` · `window 3` · `boot 2` · `debug 2` · `harness 2` · `install 2` · `permission 2` · `settings 2` · `agent 1` · `backend 1` · `concurrency 1` · `log 1` · `notify 1` · `search 1`

### NormalizedEvent variant (29)

`artifact.published` · `chat.activity` · `error` · `input.echo` · `input.received` · `message.cancelled` · `message.committed` · `message.completed` · `message.delta` · `message.queued` · `message.reasoning` · `message.reasoning.delta` · `message.submitted` · `output.captured` · `permission.requested` · `permission.resolved` · `response.boundary` · `session.compacted` · `session.schedules` · `session.updated` · `subagent.task` · `telemetry` · `tool.call.completed` · `tool.call.retracted` · `tool.call.started` · `turn.aborted` · `turn.ended` · `turn.retrying` · `worktree.preparing`

### settings 키 (27)

`accountInstructions` · `appFont` · `authBypass` · `autoUpdate` · `harnesses` · `language` · `lastAgentKind` · `lastBackend` · `lastCwd` · `lastSessionId` · `mcpEnabled` · `mcpMeta` · `nativeExtensionChoices` · `nativeExtensionRevision` · `notifyOnComplete` · `rightPanelOpen` · `rightPanelWidths` · `scheduler` · `sidebarCollapsed` · `sidebarWidth` · `skillEnabled` · `spendingLimitUsd` · `theme` · `transcriptTextSize` · `transcriptWidth` · `uiLocale` · `windowBounds`

### main 수직 슬라이스 (16)

`agents` · `approvals` · `artifacts` · `auth` · `chat` · `extensions` · `gate` · `harnesses` · `history` · `orchestration` · `plugins` · `scheduled-tasks` · `scheduler` · `sessions` · `usage` · `worktrees`

### main contracts 모듈 (7)

`auth` · `client` · `ports` · `session-facts` · `session-publisher` · `session-state` · `turn`

### IPC 핸들러 (24)

`artifacts` · `boot` · `composer-catalog` · `context-file` · `cost` · `engine` · `error` · `extension-catalog` · `files` · `git` · `install-status` · `log` · `mcp` · `misc` · `project` · `providers` · `scheduled-tasks` · `session` · `session-cwd` · `session-directory` · `session-resources` · `settings` · `skills` · `update`

### DB 마이그레이션 (40)

`0001_initial` · `0002_projects` · `0003_messages_fts` · `0004_message_parts` · `0005_usage_events` · `0006_turn_usage` · `0007_title_source` · `0008_provider_key` · `0009_message_complete` · `0010_session_cwd` · `0011_session_lineage` · `0012_provider_limits` · `0013_schedules` · `0014_provider_usage_report_cache` · `0015_pinned` · `0016_turn_model_context_window` · `0017_session_extra_dirs` · `0018_managed_worktrees` · `0019_session_baseline` · `0020_session_baseline_ref` · `0021_artifacts` · `0022_session_agent_kind` · `0023_session_agent_kind_code` · `0024_artifact_preview_formats` · `0025_artifact_catalog` · `0026_project_paths` · `0027_background_events` · `0028_provider_usage_periods` · `0029_native_history` · `0030_native_history_cursor` · `0031_turn_context_usage` · `0032_native_session_recovery` · `0033_session_last_model` · `0034_native_snapshot_raw` · `0035_scheduled_tasks` · `0036_message_key` · `0037_turn_history_index` · `0038_history_panels` · `0039_history_fork_prefix` · `0040_turn_failures`

### renderer feature (14)

`artifacts` · `backend` · `captures` · `chat` · `cost` · `debug` · `engine` · `projects` · `providers` · `schedules` · `sessions` · `settings` · `skills` · `update`

