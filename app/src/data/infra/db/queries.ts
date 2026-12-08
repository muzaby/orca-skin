import { isDeepStrictEqual } from 'node:util'
import type { ClassifiedError, TurnFailureReceipt } from '../../../shared/ipc'
import { HistoryIndexQueries } from './history-index-queries'
import type Database from 'better-sqlite3'
import { DEFAULT_AGENT_KIND } from '../../../shared/agent-kind'
import { isAbsolutePath } from '../../../shared/absolute-path'
import { isRecord } from '../../../shared/obj'
import type {
  DanglingToolCallRow,
  IncompleteAssistantTextPartRow,
  LoadedPartRow,
  MessageInsert,
  MessagePartInsert,
  ProjectInsert,
  ProjectRow,
  ScheduleRunFinish,
  ScheduleRunRow,
  ScheduleRunStartedInsert,
  SearchHitRow,
  SessionInsert,
  SessionLineageInsert,
  SessionLineageRow,
  SessionListRow,
  SessionTitleSource,
  ManagedWorktreeInsert,
  ManagedWorktreeRow
} from '../../../node/infra/db/types'
import { UsageQueries } from './usage-queries'
import { ArtifactQueries } from './artifact-queries'
import { BackgroundTaskQueries } from './background-task-queries'
import { NativeHistoryQueries } from './native-history-queries'
import { ScheduledTaskQueries } from './scheduled-task-queries'
import { isWithinDir } from '../../../node/infra/config/paths'
import { getLogger } from '../../../node/infra/log/registry'

export class DbQueries {
  readonly historyIndex: HistoryIndexQueries
  readonly usage: UsageQueries
  readonly artifacts: ArtifactQueries
  readonly background: BackgroundTaskQueries
  readonly nativeHistory: NativeHistoryQueries
  readonly scheduledTasks: ScheduledTaskQueries
  private readonly db: Database.Database
  private readonly insertSessionStmt: Database.Statement
  private readonly listSessionsStmt: Database.Statement
  private readonly listAllSessionsStmt: Database.Statement
  // 단건 메타 조회 — resolveTurnAgent(매 chat:send)·sessionLoad 가 사용. listSessions 전체
  // 로드 후 find 하던 N+1 패턴의 대체.
  private readonly getSessionByIdStmt: Database.Statement
  private readonly getSessionBaselineStmt: Database.Statement
  private readonly loadPartsStmt: Database.Statement
  private readonly listSessionAttachmentFilesStmt: Database.Statement
  private readonly appendMessageStmt: Database.Statement
  private readonly findMessageByKeyStmt: Database.Statement
  private readonly committedUserPartsStmt: Database.Statement
  private readonly appendMessageContentStmt: Database.Statement
  private readonly updateMessageContentStmt: Database.Statement
  private readonly markMessageCompleteStmt: Database.Statement
  private readonly appendPartStmt: Database.Statement
  private readonly updateSessionToolResultStmt: Database.Statement
  private readonly updateToolResultPartScopedStmt: Database.Statement
  private readonly updateToolCallInputStmt: Database.Statement
  private readonly findDanglingToolCallsStmt: Database.Statement
  private readonly findDanglingToolCallsBySessionStmt: Database.Statement
  private readonly findIncompleteAssistantTextPartsStmt: Database.Statement
  private readonly findIncompleteAssistantTextPartsBySessionStmt: Database.Statement
  private readonly updateSessionPreviewStmt: Database.Statement
  private readonly updateSessionProviderKeyStmt: Database.Statement
  private readonly updateSessionCwdStmt: Database.Statement
  private readonly updateSessionExtraDirsStmt: Database.Statement
  private readonly updateSessionTitleStmt: Database.Statement
  private readonly getTitleSourceStmt: Database.Statement
  private readonly updateSessionTitleAutoStmt: Database.Statement
  private insertScheduleRunStartedStmt?: Database.Statement
  private finishScheduleRunStmt?: Database.Statement
  private listScheduleRunsStmt?: Database.Statement
  // 사용자가 명시적으로 rename — 기존 title 이 있어도 덮어쓴다.
  // updateSessionTitleStmt 는 첫 init 시점 채우기 용도 (WHERE title IS NULL).
  private readonly renameSessionStmt: Database.Statement
  private readonly deleteSessionStmt: Database.Statement
  // 0129 고정(pin) — pinned_at 을 시각/NULL 로 토글. 시각값이 정렬 키를 겸한다.
  private readonly setSessionPinnedStmt: Database.Statement
  private readonly setProjectPinnedStmt: Database.Statement
  private readonly listProjectsStmt: Database.Statement
  private readonly getProjectStmt: Database.Statement
  private readonly insertProjectStmt: Database.Statement
  private readonly updateProjectStmt: Database.Statement
  private readonly deleteProjectStmt: Database.Statement
  private readonly listSessionsByProjectStmt: Database.Statement
  // files:openPath 경로 화이트리스트 — 임의 경로가 아닌 실재 세션 cwd 만 열도록 검증.
  private readonly sessionCwdExistsStmt: Database.Statement
  // 매 chat:send 마다 1회 호출 — sessionId 에서 소속 프로젝트의 name+instructions 한 방에 조회.
  private readonly getProjectContextForSessionStmt: Database.Statement
  // FTS5 검색 — messages_fts virtual table 을 messages + sessions 와 조인.
  private readonly searchMessagesStmt: Database.Statement
  // 0064 continuity — 세션 계보(fork/handoff 부모 관계) + fork display 복사.
  private readonly insertLineageStmt: Database.Statement
  private readonly getLineageStmt: Database.Statement
  private readonly listMessagesBySessionStmt: Database.Statement
  private readonly insertMessageCopyStmt: Database.Statement
  private readonly copyPartsToMessageStmt: Database.Statement
  private readonly copyMessagesTx: Database.Transaction<(src: string, dst: string) => number>
  private readonly insertManagedWorktreeStmt: Database.Statement
  private readonly listUnboundManagedWorktreesStmt: Database.Statement
  private readonly bindManagedWorktreeStmt: Database.Statement
  private readonly getManagedWorktreeBySessionStmt: Database.Statement
  private readonly deleteManagedWorktreeStmt: Database.Statement

  constructor(db: Database.Database) {
    this.db = db
    this.historyIndex = new HistoryIndexQueries(db)
    this.insertSessionStmt = db.prepare(`
      INSERT INTO sessions (id, backend, title, project_id, created_at, updated_at, last_message_preview, provider_key, cwd, extra_dirs, baseline_oid, baseline_ref, agent_kind)
      VALUES (@id, @backend, @title, @projectId, @createdAt, @createdAt, NULL, @providerKey, @cwd, @extraDirs, @baselineOid, @baselineRef, @agentKind)
      ON CONFLICT(id) DO NOTHING
    `)
    this.insertManagedWorktreeStmt = db.prepare(`
      INSERT INTO managed_worktrees
        (id, session_id, repo_root, source_cwd, worktree_root, branch, base_oid, created_at)
      VALUES (@id, NULL, @repoRoot, @sourceCwd, @worktreeRoot, @branch, @baseOid, @createdAt)
    `)
    this.listUnboundManagedWorktreesStmt = db.prepare(
      'SELECT * FROM managed_worktrees WHERE session_id IS NULL ORDER BY created_at DESC'
    )
    this.bindManagedWorktreeStmt = db.prepare(
      'UPDATE managed_worktrees SET session_id = @sessionId WHERE id = @id AND session_id IS NULL'
    )
    this.getManagedWorktreeBySessionStmt = db.prepare(
      'SELECT * FROM managed_worktrees WHERE session_id = @sessionId'
    )
    this.deleteManagedWorktreeStmt = db.prepare('DELETE FROM managed_worktrees WHERE id = @id')
    this.listSessionsStmt = db.prepare(`
      SELECT id, backend, title, updated_at, last_message_preview, project_id, title_source, provider_key, cwd, extra_dirs, pinned_at, agent_kind
      FROM sessions
      WHERE hidden_at IS NULL
      ORDER BY updated_at DESC
      LIMIT @limit
    `)
    this.listAllSessionsStmt = db.prepare(`
      SELECT id, backend, title, updated_at, last_message_preview, project_id, title_source, provider_key, cwd, extra_dirs, pinned_at, agent_kind
      FROM sessions
      WHERE hidden_at IS NULL
      ORDER BY updated_at DESC
    `)
    this.getSessionByIdStmt = db.prepare(`
      SELECT id, backend, title, updated_at, last_message_preview, project_id, title_source, provider_key, last_model, cwd, extra_dirs, agent_kind
      FROM sessions
      WHERE id = @id AND hidden_at IS NULL
    `)
    this.getSessionBaselineStmt = db.prepare(
      'SELECT baseline_oid, baseline_ref, created_at FROM sessions WHERE id = @sessionId'
    )
    this.loadPartsStmt = db.prepare(`
      SELECT
        m.id AS message_id,
        m.message_key,
        m.role AS role,
        m.created_at AS created_at,
        m.complete AS complete,
        m.idx AS message_idx,
        mp.idx AS part_idx,
        mp.type AS type,
        mp.tool_run_id AS tool_run_id,
        mp.payload_json AS payload_json
      FROM messages m
      JOIN message_parts mp ON mp.message_id = m.id
      WHERE m.session_id = @sessionId
      ORDER BY m.idx ASC, mp.idx ASC
    `)
    this.listSessionAttachmentFilesStmt = db.prepare(`
      SELECT mp.payload_json FROM messages m JOIN message_parts mp ON mp.message_id = m.id
      WHERE m.session_id = @sessionId AND m.role = 'user' AND mp.type = 'attachment'
      ORDER BY m.idx ASC, mp.idx ASC
    `)
    this.appendMessageStmt = db.prepare(`
      INSERT INTO messages (session_id, role, content, created_at, complete, idx, message_key)
      VALUES (
        @sessionId,
        @role,
        @content,
        @createdAt,
        @complete,
        COALESCE((SELECT MAX(idx) + 1 FROM messages WHERE session_id = @sessionId), 0),
        @messageKey
      )
    `)
    this.findMessageByKeyStmt = db.prepare(
      'SELECT id, role FROM messages WHERE session_id = @sessionId AND message_key = @messageKey'
    )
    this.committedUserPartsStmt = db.prepare(
      'SELECT type, payload_json FROM message_parts WHERE message_id = ? ORDER BY idx'
    )
    this.appendMessageContentStmt = db.prepare(
      'UPDATE messages SET content = content || @text WHERE id = @id'
    )
    this.updateMessageContentStmt = db.prepare(`
      UPDATE messages SET content = @content WHERE id = @id
    `)
    this.markMessageCompleteStmt = db.prepare(`
      UPDATE messages SET complete = 1 WHERE id = @id
    `)
    // 파트 append — idx 는 같은 message 내 MAX(idx)+1 로 자동 부여(호출자 미지정).
    this.appendPartStmt = db.prepare(`
      INSERT INTO message_parts (message_id, idx, type, tool_run_id, payload_json)
      VALUES (
        @messageId,
        COALESCE((SELECT MAX(idx) + 1 FROM message_parts WHERE message_id = @messageId), 0),
        @type,
        @toolRunId,
        @payloadJson
      )
    `)
    // tool_result 파트 갱신 — 같은 toolRunId 의 결과를 in-place 로 덮어쓴다(AskUserQuestion
    // 합성 후 실제 tool_result 가 늦게 와도 중복 행을 만들지 않게). 0행이면 호출자가 append.
    this.updateSessionToolResultStmt = db.prepare(`
      UPDATE message_parts
      SET payload_json = @payloadJson
      WHERE tool_run_id = @toolRunId AND type = 'tool_result'
        AND message_id IN (SELECT id FROM messages WHERE session_id = @sessionId)
    `)
    this.updateToolResultPartScopedStmt = db.prepare(`
      UPDATE message_parts
      SET payload_json = @payloadJson
      WHERE message_id = @messageId AND tool_run_id = @toolRunId AND type = 'tool_result'
    `)
    this.updateToolCallInputStmt = db.prepare(`
      UPDATE message_parts
      SET payload_json = json_set(payload_json, '$.args', json(@inputJson))
      WHERE type = 'tool_call'
        AND tool_run_id = @toolRunId
        AND json_extract(payload_json, '$.toolName') = @toolName
        AND json_extract(payload_json, '$.parentToolRunId') IS NULL
        AND message_id = @messageId
        AND message_id IN (SELECT id FROM messages WHERE session_id = @sessionId)
    `)
    const danglingToolCallsSql = `
      SELECT DISTINCT
        m.session_id AS session_id,
        m.id AS message_id,
        tc.tool_run_id AS tool_run_id,
        tc.payload_json AS payload_json
      FROM messages m
      JOIN message_parts tc ON tc.message_id = m.id
      WHERE m.role = 'assistant'
        AND m.complete = 0
        AND tc.type = 'tool_call'
        AND tc.tool_run_id IS NOT NULL
        AND NOT EXISTS (
          SELECT 1
          FROM message_parts tr
          WHERE tr.message_id = m.id
            AND tr.type = 'tool_result'
            AND tr.tool_run_id = tc.tool_run_id
        )
    `
    this.findDanglingToolCallsStmt = db.prepare(
      `${danglingToolCallsSql} ORDER BY m.id ASC, tc.idx ASC`
    )
    this.findDanglingToolCallsBySessionStmt = db.prepare(`
      ${danglingToolCallsSql}
        AND m.session_id = @sessionId
      ORDER BY m.id ASC, tc.idx ASC
    `)
    // 미완 assistant 메시지의 text 파트(0107) — finalize 이전 종료로 content(FTS 캐시)가
    // 비어 있을 수 있는 메시지의 재구성 소스. recoverDanglingToolCalls 가 complete 를 올리기
    // *전* 에 조회해야 한다(마킹 후엔 대상 식별 불가).
    const incompleteAssistantTextPartsSql = `
      SELECT mp.message_id AS message_id, mp.payload_json AS payload_json
      FROM messages m
      JOIN message_parts mp ON mp.message_id = m.id
      WHERE m.role = 'assistant' AND m.complete = 0 AND mp.type = 'text'
    `
    this.findIncompleteAssistantTextPartsStmt = db.prepare(
      `${incompleteAssistantTextPartsSql} ORDER BY mp.message_id ASC, mp.idx ASC`
    )
    this.findIncompleteAssistantTextPartsBySessionStmt = db.prepare(`
      ${incompleteAssistantTextPartsSql}
        AND m.session_id = @sessionId
      ORDER BY mp.message_id ASC, mp.idx ASC
    `)
    this.updateSessionPreviewStmt = db.prepare(`
      UPDATE sessions
      SET last_message_preview = @preview, updated_at = @updatedAt
      WHERE id = @id
    `)
    this.updateSessionProviderKeyStmt = db.prepare(`
      UPDATE sessions SET provider_key = @providerKey, last_model = @modelFamily, updated_at = @updatedAt WHERE id = @id
    `)
    // 0210 — worktree 소실 폴백이 실행 경로를 원본으로 되돌릴 때 세션행을 함께 옮긴다.
    // 이 UPDATE 가 없으면 폴백은 이번 턴만 살리고 다음 턴이 같은 죽은 경로를 다시 읽는다.
    this.updateSessionCwdStmt = db.prepare(`
      UPDATE sessions SET cwd = @cwd, updated_at = @updatedAt WHERE id = @id
    `)
    this.updateSessionExtraDirsStmt = db.prepare(
      'UPDATE sessions SET extra_dirs = @extraDirs WHERE id = @id'
    )
    this.updateSessionTitleStmt = db.prepare(`
      UPDATE sessions SET title = @title WHERE id = @id AND title IS NULL
    `)
    this.getTitleSourceStmt = db.prepare(`
      SELECT title_source FROM sessions WHERE id = @id
    `)
    this.updateSessionTitleAutoStmt = db.prepare(`
      UPDATE sessions
      SET title = @title, title_source = 'auto', updated_at = @updatedAt
      WHERE id = @id AND title_source != 'user'
    `)
    this.usage = new UsageQueries(db)
    this.artifacts = new ArtifactQueries(db)
    this.background = new BackgroundTaskQueries(db)
    this.nativeHistory = new NativeHistoryQueries(db)
    this.scheduledTasks = new ScheduledTaskQueries(db)
    this.renameSessionStmt = db.prepare(`
      UPDATE sessions
      SET title = @title, title_source = 'user', updated_at = @updatedAt
      WHERE id = @id
    `)
    this.deleteSessionStmt = db.prepare(`DELETE FROM sessions WHERE id = @id`)
    this.setSessionPinnedStmt = db.prepare(`
      UPDATE sessions SET pinned_at = @pinnedAt WHERE id = @id
    `)
    this.setProjectPinnedStmt = db.prepare(`
      UPDATE projects SET pinned_at = @pinnedAt WHERE id = @id
    `)
    this.listProjectsStmt = db.prepare(`
      SELECT id, name, instructions, created_at, updated_at, pinned_at, cwd, cwd_key
      FROM projects
      ORDER BY updated_at DESC
    `)
    this.getProjectStmt = db.prepare(`
      SELECT id, name, instructions, created_at, updated_at, pinned_at, cwd, cwd_key
      FROM projects
      WHERE id = @id
    `)
    this.insertProjectStmt = db.prepare(`
      INSERT INTO projects (id, name, instructions, created_at, updated_at, cwd, cwd_key)
      VALUES (@id, @name, @instructions, @createdAt, @createdAt, @cwd, @cwdKey)
    `)
    // 부분 업데이트 — name / instructions 둘 다 nullable 인자. NULL 이면 기존 값 유지.
    this.updateProjectStmt = db.prepare(`
      UPDATE projects
      SET name = COALESCE(@name, name),
          instructions = COALESCE(@instructions, instructions),
          updated_at = @updatedAt
      WHERE id = @id
    `)
    this.deleteProjectStmt = db.prepare(`DELETE FROM projects WHERE id = @id`)
    this.listSessionsByProjectStmt = db.prepare(`
      SELECT id, backend, title, updated_at, last_message_preview, project_id, title_source, provider_key, cwd, pinned_at, agent_kind
      FROM sessions
      WHERE project_id = @projectId AND hidden_at IS NULL
      ORDER BY updated_at DESC
    `)
    this.sessionCwdExistsStmt = db.prepare(`
      SELECT 1 FROM sessions WHERE cwd = @cwd AND hidden_at IS NULL LIMIT 1
    `)
    this.getProjectContextForSessionStmt = db.prepare(`
      SELECT p.name AS name, p.instructions AS instructions
      FROM projects p
      JOIN sessions s ON s.project_id = p.id
      WHERE s.id = @sessionId AND s.hidden_at IS NULL
    `)
    this.searchMessagesStmt = db.prepare(`
      SELECT
        m.id AS message_id,
        m.session_id,
        m.role,
        m.created_at,
        s.title AS session_title,
        snippet(messages_fts, 0, '<mark>', '</mark>', '…', 24) AS snippet
      FROM messages_fts
      JOIN messages m ON m.id = messages_fts.rowid
      JOIN sessions s ON s.id = m.session_id
      WHERE messages_fts MATCH @query
        AND s.hidden_at IS NULL
        AND ((m.id <= (SELECT marker_id FROM history_fork_prefix WHERE session_id=s.id)
           AND NOT EXISTS (SELECT 1 FROM native_session_recovery WHERE session_id=s.id))
          OR (EXISTS (SELECT 1 FROM turn_failures f WHERE f.owner_message_id=m.id)
            AND m.id > COALESCE((SELECT local_frontier FROM native_session_recovery WHERE session_id=s.id),0)
            AND NOT EXISTS (SELECT 1 FROM native_message_bindings b
              JOIN native_history_messages h ON h.session_id=s.id AND h.native_id=b.native_message_id
              WHERE b.message_id=m.id AND h.content=m.content
                AND NOT EXISTS (SELECT 1 FROM native_message_bindings previous
                  JOIN messages owner ON owner.id=previous.message_id
                  WHERE previous.native_message_id=b.native_message_id AND owner.session_id=s.id
                    AND owner.role='user' AND owner.id<m.id)))
          OR m.id > MAX(COALESCE((SELECT local_frontier FROM native_history_snapshots
          WHERE session_id = s.id), 0), COALESCE((SELECT local_frontier FROM native_session_recovery
          WHERE session_id = s.id), 0)))
      ORDER BY rank
      LIMIT @limit
    `)
    // 계보 insert 는 insertSession 과 같은 멱등 규약(첫 턴 재시도에 안전).
    this.insertLineageStmt = db.prepare(`
      INSERT INTO session_lineage
        (child_session_id, parent_session_id, relation, fork_point_message_idx, created_at)
      VALUES (@childSessionId, @parentSessionId, @relation, @forkPointMessageIdx, @createdAt)
      ON CONFLICT(child_session_id) DO NOTHING
    `)
    this.getLineageStmt = db.prepare(`
      SELECT child_session_id, parent_session_id, relation, fork_point_message_idx, created_at
      FROM session_lineage
      WHERE child_session_id = @childSessionId
    `)
    this.listMessagesBySessionStmt = db.prepare(`
      SELECT id, role, content, created_at, complete, idx, message_key
      FROM messages
      WHERE session_id = @sessionId
      ORDER BY idx ASC
    `)
    // fork display 복사 — 원본 idx 를 그대로 보존해 이후 appendMessage 의 MAX(idx)+1 이
    // 복사분 뒤로 정렬되게 한다(도착 세션의 첫 user 발화가 이력 뒤에 온다).
    this.insertMessageCopyStmt = db.prepare(`
      INSERT INTO messages (session_id, role, content, created_at, complete, idx, message_key)
      VALUES (@sessionId, @role, @content, @createdAt, @complete, @idx, @messageKey)
    `)
    this.copyPartsToMessageStmt = db.prepare(`
      INSERT INTO message_parts (message_id, idx, type, tool_run_id, payload_json)
      SELECT @dstMessageId, idx, type, tool_run_id, payload_json
      FROM message_parts
      WHERE message_id = @srcMessageId
    `)
    this.copyMessagesTx = db.transaction((src: string, dst: string): number => {
      const messageCopies = new Map<number, number>()
      const rows = this.listMessagesBySessionStmt.all({ sessionId: src }) as Array<{
        id: number
        role: string
        content: string
        created_at: number
        complete: 0 | 1
        message_key: string | null
        idx: number
      }>
      for (const m of rows) {
        const info = this.insertMessageCopyStmt.run({
          sessionId: dst,
          role: m.role,
          content: m.content,
          createdAt: m.created_at,
          complete: m.complete,
          idx: m.idx,
          messageKey: m.message_key
        })
        this.copyPartsToMessageStmt.run({
          dstMessageId: Number(info.lastInsertRowid),
          srcMessageId: m.id
        })
        messageCopies.set(m.id, Number(info.lastInsertRowid))
      }
      this.artifacts.copyForFork(src, dst, messageCopies)
      return rows.length
    })
  }

  insertSession(row: SessionInsert): void {
    this.db.transaction(() => {
      this.insertSessionStmt.run({
        ...row,
        agentKind: row.agentKind ?? DEFAULT_AGENT_KIND,
        providerKey: row.providerKey ?? null,
        cwd: row.cwd ?? null,
        baselineOid: row.baselineOid ?? null,
        baselineRef: row.baselineRef ?? null,
        // 빈 배열과 '없음' 을 같은 NULL 로 접는다 — 읽는 쪽이 두 표현을 구분할 이유가 없다.
        extraDirs: row.extraDirs && row.extraDirs.length > 0 ? JSON.stringify(row.extraDirs) : null
      })
      if (row.cwd) this.bindManagedWorktreeForCwd(row.id, row.cwd)
    })()
  }

  listSessions(limit = 50): SessionListRow[] {
    return this.listSessionsStmt.all({ limit }) as SessionListRow[]
  }

  /** 숨기지 않은 대화 전체, `updated_at` 내림차순 — '모든 대화' 페이지(0335 ΔV2). */
  listAllSessions(): SessionListRow[] {
    return this.listAllSessionsStmt.all() as SessionListRow[]
  }

  getSessionById(id: string): (SessionListRow & { last_model: string | null }) | undefined {
    return this.getSessionByIdStmt.get({ id }) as
      (SessionListRow & { last_model: string | null }) | undefined
  }

  // 기준 커밋과 그때의 브랜치 이름을 **함께** 돌려준다(0211 ΔV4 D-070). 둘을 따로 조회하면
  // 두 시점의 값이 섞여 라벨이 다른 커밋의 브랜치를 말할 수 있다.
  // 출생 시각을 함께 주는 이유: `baseline_oid` 가 없는 세션(이 기능 도입 이전 행 · 세션 시작
  // 시점에 커밋이 하나도 없던 저장소)의 기준선을 **그 시각으로 되짚기** 위해서다. 그것이 없으면
  // 조회 쪽이 질의 시점 HEAD 로 접고, 그러면 기준선이 커밋할 때마다 따라 올라가 세션이 자기
  // 커밋을 영영 보지 못한다.
  getSessionBaseline(sessionId: string): {
    oid: string | null
    ref: string | null
    bornAt: number | null
  } {
    const row = this.getSessionBaselineStmt.get({ sessionId }) as
      { baseline_oid: string | null; baseline_ref: string | null; created_at: number } | undefined
    return {
      oid: row?.baseline_oid ?? null,
      ref: row?.baseline_ref ?? null,
      bornAt: row?.created_at ?? null
    }
  }

  // 주어진 cwd 를 작업 디렉토리로 가진 세션이 존재하는지 — files:openPath 화이트리스트.
  hasSessionWithCwd(cwd: string): boolean {
    return this.sessionCwdExistsStmt.get({ cwd }) != null
  }

  loadParts(sessionId: string): LoadedPartRow[] {
    return this.loadPartsStmt.all({ sessionId }) as LoadedPartRow[]
  }

  listSessionAttachmentFiles(sessionId: string): Array<{ path: string; sha256: string }> {
    const files: Array<{ path: string; sha256: string }> = []
    const seen = new Set<string>()
    const rows = this.listSessionAttachmentFilesStmt.all({ sessionId }) as Array<{
      payload_json: string
    }>
    for (const row of rows) {
      let payload: unknown
      try {
        payload = JSON.parse(row.payload_json)
      } catch {
        continue
      }
      if (!isRecord(payload) || !Array.isArray(payload.attachments)) continue
      for (const file of payload.attachments) {
        if (
          !isRecord(file) ||
          typeof file.path !== 'string' ||
          !isAbsolutePath(file.path) ||
          typeof file.sha256 !== 'string' ||
          !/^[a-f\d]{64}$/i.test(file.sha256)
        )
          continue
        const sha256 = file.sha256.toLowerCase()
        const key = `${file.path}\0${sha256}`
        if (!seen.has(key)) {
          seen.add(key)
          files.push({ path: file.path, sha256 })
        }
      }
    }
    return files
  }

  appendMessage(row: MessageInsert): number {
    const info = this.appendMessageStmt.run({
      ...row,
      complete: row.complete ?? 1,
      messageKey: row.messageKey ?? null
    })
    return Number(info.lastInsertRowid)
  }

  findMessageByKey(
    sessionId: string,
    messageKey: string
  ): { id: number; role: MessageInsert['role'] } | undefined {
    return this.findMessageByKeyStmt.get({ sessionId, messageKey }) as
      { id: number; role: MessageInsert['role'] } | undefined
  }

  committedUserParts(messageId: number): Pick<LoadedPartRow, 'type' | 'payload_json'>[] {
    return this.committedUserPartsStmt.all(messageId) as Pick<
      LoadedPartRow,
      'type' | 'payload_json'
    >[]
  }

  // The part owns the error and its immutable receipt. Its insertion trigger registers the
  // session-scoped occurrence in the same transaction, including when copying a fork.
  commitTurnFailure(
    sessionId: string,
    failure: TurnFailureReceipt,
    error: ClassifiedError,
    allowInsert: boolean,
    nativeMessageId?: string
  ): TurnFailureReceipt | null {
    return this.db
      .transaction(() => {
        const saved = this.db
          .prepare(
            `
        SELECT p.payload_json FROM turn_failures f JOIN message_parts p ON p.id = f.part_id
        WHERE f.session_id = ? AND f.failure_id = ?
      `
          )
          .pluck()
          .get(sessionId, failure.failureId) as string | undefined
        const payload = JSON.stringify({ error, failure })
        if (saved !== undefined) {
          const part = JSON.parse(saved) as { error: ClassifiedError; failure: TurnFailureReceipt }
          if (!isDeepStrictEqual(part, JSON.parse(payload)))
            throw new Error('Conflicting turn failure receipt')
          return part.failure
        }
        if (!allowInsert) return null
        const owner = this.findMessageByKey(sessionId, failure.ownerUserMessageKey)
        if (owner?.role !== 'user') throw new Error('Missing committed failure owner')
        const assistant = this.findMessageByKey(sessionId, failure.assistantMessageKey)
        let messageId: number
        if (assistant) {
          const owningUserId = this.db
            .prepare(
              `
          SELECT u.id FROM messages u JOIN messages a ON a.id = ?
          WHERE u.session_id = a.session_id AND u.role = 'user' AND u.idx < a.idx
          ORDER BY u.idx DESC LIMIT 1
        `
            )
            .pluck()
            .get(assistant.id)
          if (assistant.role !== 'assistant' || owningUserId !== owner.id)
            throw new Error('Failure assistant belongs to another input')
          messageId = assistant.id
        } else {
          // An earlier prompt can finish after a steer has already been committed.
          const next = this.db
            .prepare(
              `
          SELECT MIN(idx) FROM messages WHERE session_id = ? AND role = 'user'
            AND idx > (SELECT idx FROM messages WHERE id = ?)
        `
            )
            .pluck()
            .get(sessionId, owner.id) as number | null
          if (next !== null)
            this.db
              .prepare('UPDATE messages SET idx = idx + 1 WHERE session_id = ? AND idx >= ?')
              .run(sessionId, next)
          messageId = this.appendMessage({
            sessionId,
            role: 'assistant',
            content: '',
            createdAt: failure.occurredAt,
            messageKey: failure.assistantMessageKey
          })
          if (next !== null)
            this.db.prepare('UPDATE messages SET idx = ? WHERE id = ?').run(next, messageId)
        }
        let beforeEnd: number | undefined
        if (failure.responseBoundaryId !== undefined) {
          const edges = this.db
            .prepare(
              `
            SELECT idx,json_extract(payload_json,'$.boundary.phase') AS phase FROM message_parts
            WHERE message_id=? AND type='response_boundary'
              AND json_extract(payload_json,'$.boundary.id')=?
          `
            )
            .all(messageId, failure.responseBoundaryId) as Array<{ idx: number; phase: string }>
          if (!edges.some((edge) => edge.phase === 'begin'))
            throw new Error('Missing failure response boundary')
          beforeEnd = edges.find((edge) => edge.phase === 'end')?.idx
        }
        if (beforeEnd !== undefined) {
          this.db
            .prepare('UPDATE message_parts SET idx=idx+1 WHERE message_id=? AND idx>=?')
            .run(messageId, beforeEnd)
        }
        const partId = this.appendPart({
          messageId,
          type: 'error',
          toolRunId: null,
          payloadJson: payload
        })
        if (beforeEnd !== undefined)
          this.db.prepare('UPDATE message_parts SET idx=? WHERE id=?').run(beforeEnd, partId)
        if (nativeMessageId) this.nativeHistory.bind(messageId, nativeMessageId)
        return failure
      })
      .immediate()
  }

  commitUserWrite<T>(write: () => T): T {
    return this.db.transaction(write)()
  }

  appendMessageContent(id: number, text: string): void {
    this.appendMessageContentStmt.run({ id, text })
  }

  // messages.content 는 text/reasoning parts 의 concat 캐시(FTS5 색인용). 파트 append 와
  // 별개로 호출해 캐시를 동기화한다.
  updateMessageContent(id: number, content: string): void {
    this.updateMessageContentStmt.run({ id, content })
  }

  markMessageComplete(id: number): void {
    this.markMessageCompleteStmt.run({ id })
  }

  appendPart(row: MessagePartInsert): number {
    const info = this.appendPartStmt.run(row)
    return Number(info.lastInsertRowid)
  }

  // tool_result 파트 upsert — 같은 toolRunId 가 있으면 갱신, 없으면 append. messageId 는
  // append 폴백에만 쓰인다(현재 assistant 메시지).
  upsertToolResultPartInSession(
    sessionId: string,
    messageId: number,
    toolRunId: string,
    payloadJson: string
  ): void {
    const info = this.updateSessionToolResultStmt.run({ sessionId, toolRunId, payloadJson })
    if (info.changes === 0) {
      this.appendPart({ messageId, type: 'tool_result', toolRunId, payloadJson })
    }
  }

  upsertToolResultPartScoped(messageId: number, toolRunId: string, payloadJson: string): void {
    const info = this.updateToolResultPartScopedStmt.run({ messageId, toolRunId, payloadJson })
    if (info.changes === 0) {
      this.appendPart({ messageId, type: 'tool_result', toolRunId, payloadJson })
    }
  }

  // 특정 메시지의 메인 도구 호출 입력만 교정하고 나머지 payload·파트 순서는 보존한다.
  updateToolCallInput(
    sessionId: string,
    messageId: number,
    toolRunId: string,
    toolName: string,
    input: unknown
  ): void {
    this.updateToolCallInputStmt.run({
      sessionId,
      messageId,
      toolRunId,
      toolName,
      inputJson: JSON.stringify(input)
    })
  }

  findDanglingToolCalls(sessionId?: string): DanglingToolCallRow[] {
    const stmt = sessionId
      ? this.findDanglingToolCallsBySessionStmt
      : this.findDanglingToolCallsStmt
    return stmt.all(sessionId ? { sessionId } : {}) as DanglingToolCallRow[]
  }

  findIncompleteAssistantTextParts(sessionId?: string): IncompleteAssistantTextPartRow[] {
    const stmt = sessionId
      ? this.findIncompleteAssistantTextPartsBySessionStmt
      : this.findIncompleteAssistantTextPartsStmt
    return stmt.all(sessionId ? { sessionId } : {}) as IncompleteAssistantTextPartRow[]
  }

  updateSessionPreview(id: string, preview: string, updatedAt: number): void {
    this.updateSessionPreviewStmt.run({ id, preview, updatedAt })
  }

  updateSessionCwd(id: string, cwd: string, updatedAt: number): void {
    this.updateSessionCwdStmt.run({ id, cwd, updatedAt })
  }

  updateSessionExtraDirs(id: string, extraDirs: readonly string[]): void {
    this.updateSessionExtraDirsStmt.run({ id, extraDirs: JSON.stringify(extraDirs) })
  }

  updateSessionProviderKey(
    id: string,
    providerKey: string | null,
    updatedAt: number,
    modelFamily: string | null = null
  ): void {
    this.updateSessionProviderKeyStmt.run({ id, providerKey, updatedAt, modelFamily })
  }

  updateSessionTitle(id: string, title: string): void {
    this.updateSessionTitleStmt.run({ id, title })
  }

  getTitleSource(id: string): SessionTitleSource | null {
    const row = this.getTitleSourceStmt.get({ id }) as
      { title_source: SessionTitleSource } | undefined
    return row?.title_source ?? null
  }

  updateSessionTitleAuto(id: string, title: string, updatedAt: number): boolean {
    const info = this.updateSessionTitleAutoStmt.run({ id, title, updatedAt })
    return info.changes > 0
  }

  insertScheduleRunStarted(row: ScheduleRunStartedInsert): number {
    const info = this.scheduleStartStmt().run(row)
    return Number(info.lastInsertRowid)
  }

  finishScheduleRun(row: ScheduleRunFinish): void {
    this.scheduleFinishStmt().run(row)
  }

  listScheduleRuns(jobKey: string, limit = 20): ScheduleRunRow[] {
    return this.scheduleListStmt().all({ jobKey, limit }) as ScheduleRunRow[]
  }

  private scheduleStartStmt(): Database.Statement {
    this.insertScheduleRunStartedStmt ??= this.db.prepare(`
      INSERT INTO schedule_runs (job_key, started_at, finished_at, status, error)
      VALUES (@jobKey, @startedAt, NULL, 'running', NULL)
    `)
    return this.insertScheduleRunStartedStmt
  }

  private scheduleFinishStmt(): Database.Statement {
    this.finishScheduleRunStmt ??= this.db.prepare(`
      UPDATE schedule_runs
      SET finished_at = @finishedAt, status = @status, error = @error
      WHERE id = @id
    `)
    return this.finishScheduleRunStmt
  }

  private scheduleListStmt(): Database.Statement {
    this.listScheduleRunsStmt ??= this.db.prepare(`
      SELECT id, job_key, started_at, finished_at, status, error
      FROM schedule_runs
      WHERE job_key = @jobKey
      ORDER BY started_at DESC, id DESC
      LIMIT @limit
    `)
    return this.listScheduleRunsStmt
  }

  renameSession(id: string, title: string, updatedAt: number): void {
    this.renameSessionStmt.run({ id, title, updatedAt })
  }

  deleteSession(id: string): void {
    this.deleteSessionStmt.run({ id })
  }

  hideSession(id: string, now = Date.now()): void {
    this.db
      .prepare('UPDATE sessions SET hidden_at = COALESCE(hidden_at, ?) WHERE id = ?')
      .run(now, id)
  }

  insertManagedWorktree(row: ManagedWorktreeInsert): void {
    this.insertManagedWorktreeStmt.run(row)
  }

  bindManagedWorktreeForCwd(sessionId: string, cwd: string): void {
    const matches = (this.listUnboundManagedWorktreesStmt.all() as ManagedWorktreeRow[]).filter(
      (candidate) => isWithinDir(cwd, candidate.worktree_root)
    )
    if (matches.length === 1) {
      this.bindManagedWorktreeStmt.run({ id: matches[0].id, sessionId })
      return
    }
    if (matches.length > 1) {
      getLogger().child('db').warn('managed-worktree.bind.ambiguous', {
        sessionId,
        candidateCount: matches.length
      })
    }
  }

  getManagedWorktreeBySession(sessionId: string): ManagedWorktreeRow | null {
    return (
      (this.getManagedWorktreeBySessionStmt.get({ sessionId }) as ManagedWorktreeRow | undefined) ??
      null
    )
  }

  deleteManagedWorktree(id: string): void {
    this.deleteManagedWorktreeStmt.run({ id })
  }

  // 0129 고정 토글 — pinnedAt=시각(고정) 또는 null(해제). 시각값이 정렬 키를 겸한다.
  setSessionPinned(id: string, pinnedAt: number | null): void {
    this.setSessionPinnedStmt.run({ id, pinnedAt })
  }

  setProjectPinned(id: string, pinnedAt: number | null): void {
    this.setProjectPinnedStmt.run({ id, pinnedAt })
  }

  listProjects(): ProjectRow[] {
    return this.listProjectsStmt.all() as ProjectRow[]
  }

  getProject(id: string): ProjectRow | null {
    const row = this.getProjectStmt.get({ id }) as ProjectRow | undefined
    return row ?? null
  }

  insertProject(row: ProjectInsert): void {
    this.insertProjectStmt.run({ ...row, cwd: row.cwd ?? null, cwdKey: row.cwdKey ?? null })
  }

  /** The unique path key owns reuse, including starts arriving from different windows. */
  ensurePathProject(row: ProjectInsert & { cwd: string; cwdKey: string }): ProjectRow {
    return this.db.transaction(() => {
      const existing = this.db.prepare('SELECT * FROM projects WHERE cwd_key = ?').get(row.cwdKey)
      if (existing) return existing as ProjectRow
      this.insertProject(row)
      return this.getProject(row.id)!
    })()
  }

  // name / instructions 둘 다 undefined 면 updated_at 만 갱신되지만, 호출 측에서
  // 최소 하나는 채워 보내는 게 일반적이다. SQLite 의 named bind 는 missing key 를
  // 거부하므로 호출자가 빠진 키도 명시적으로 null 로 전달해야 한다.
  updateProject(
    id: string,
    patch: { name?: string; instructions?: string },
    updatedAt: number
  ): void {
    this.updateProjectStmt.run({
      id,
      name: patch.name ?? null,
      instructions: patch.instructions ?? null,
      updatedAt
    })
  }

  deleteProject(id: string): void {
    this.deleteProjectStmt.run({ id })
  }

  listSessionsByProject(projectId: string): SessionListRow[] {
    return this.listSessionsByProjectStmt.all({ projectId }) as SessionListRow[]
  }

  getProjectContextForSession(sessionId: string): { name: string; instructions: string } | null {
    const row = this.getProjectContextForSessionStmt.get({ sessionId }) as
      { name: string; instructions: string } | undefined
    return row ?? null
  }

  insertLineage(row: SessionLineageInsert): void {
    this.insertLineageStmt.run(row)
  }

  getLineage(childSessionId: string): SessionLineageRow | undefined {
    return this.getLineageStmt.get({ childSessionId }) as SessionLineageRow | undefined
  }

  // 소스 세션의 messages+parts 전체를 대상 세션으로 복사한다(fork display, 트랜잭션).
  // 대상 세션행이 먼저 존재해야 한다(FK). 반환값 = 복사한 메시지 수.
  copyMessagesToSession(srcSessionId: string, dstSessionId: string): number {
    return this.copyMessagesTx(srcSessionId, dstSessionId)
  }

  forkPrefix(sessionId: string): number | undefined {
    return this.db
      .prepare('SELECT marker_id FROM history_fork_prefix WHERE session_id=?')
      .pluck()
      .get(sessionId) as number | undefined
  }

  recordForkPrefix(sessionId: string, marker: number): void {
    this.db.prepare('INSERT INTO history_fork_prefix VALUES (?,?)').run(sessionId, marker)
  }

  // 사용자 입력어를 FTS5 MATCH 표현식으로 안전하게 변환 후 검색.
  // 입력어가 비어 있거나 quote 처리 후 empty 면 빈 결과 반환.
  searchMessages(rawQuery: string, limit = 30): SearchHitRow[] {
    const fts = toFtsMatch(rawQuery)
    if (!fts) return []
    const local = this.searchMessagesStmt.all({ query: fts, limit }) as SearchHitRow[]
    const native = this.nativeHistory.search(fts, limit)
    // A merged native prompt may represent several distinct committed inputs. When FTS
    // found the local owner, select that locator instead of the merged native alias.
    const superseded = new Map<string, Set<string>>()
    if (local.length && native.length) {
      const aliases = this.db
        .prepare(
          `
        SELECT DISTINCT f.session_id,b.native_message_id FROM turn_failures f
        JOIN native_message_bindings b ON b.message_id=f.owner_message_id
        WHERE f.owner_message_id IN (SELECT value FROM json_each(?))
      `
        )
        .all(JSON.stringify(local.map((row) => row.message_id))) as Array<{
        session_id: string
        native_message_id: string
      }>
      for (const alias of aliases) {
        const ids = superseded.get(alias.session_id) ?? new Set<string>()
        ids.add(alias.native_message_id)
        superseded.set(alias.session_id, ids)
      }
    }
    const hits = native.filter(
      (row) => !row.native_id || !superseded.get(row.session_id)?.has(row.native_id)
    )
    return [...hits, ...local].slice(0, limit).map((row) => {
      const recovery = row.native_id && /^orcinus-orca-recovery:(\d+)$/.exec(row.native_id)
      const locator = this.historyIndex.locator(
        row.session_id,
        recovery ? 'archive' : row.native_id ? 'native' : 'local',
        recovery ? recovery[1] : (row.native_id ?? String(row.message_id))
      )
      return { ...row, locator }
    })
  }
}

// 사용자 입력을 FTS5 MATCH 식으로 변환. 공백 기준 토큰 분리 후 각 토큰을 quote 로
// 감싸 AND / OR / NEAR / NOT / 콜론 등 FTS5 연산자를 리터럴로 취급. 모든 토큰에
// `*` prefix wildcard 부착 — 사용자가 어느 토큰이든 미완성으로 타이핑 중일 수 있다는
// 가정 (예: "함 호" → "함수 호출" 매칭). 짧은 토큰의 매치 폭증은 LIMIT + FTS5 rank
// 정렬로 흡수. 토큰이 0개면 null (호출자가 빈 결과 처리).
function toFtsMatch(raw: string): string | null {
  const tokens = raw
    .trim()
    .split(/\s+/)
    .filter((t) => t !== '')
  if (tokens.length === 0) return null
  return tokens.map((t) => '"' + t.replace(/"/g, '""') + '"*').join(' ')
}
