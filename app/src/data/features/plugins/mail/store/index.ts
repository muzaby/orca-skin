import { MAIL_SEARCH_SNIPPET_CHARS, sliceBody } from '../body-window'
import { randomUUID } from 'node:crypto'
import { mkdir, readFile, readdir, unlink, writeFile } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { openFileDatabase } from '../../../../../node/infra/db/file-database'
import { applyMailMigrations } from './migrate'
import { retentionCutoff } from '../retention-window'
import { sanitizeAttachmentFilename } from '../../attachment-fs'
import type { MailBodySource, MailDocument, MailSearchHit } from '../types'
import type { ProtectionState } from '../protection'

export interface MailStoreOptions {
  readonly root: string
  readonly accountId: string
  readonly authId: string
  readonly host: string
  readonly port: number
  readonly tls: boolean
  readonly now?: () => number
}

export interface MailSyncState {
  readonly lastSyncAt: number | null
  readonly lastErrorCode: string | null
  readonly protection: ProtectionState
}

export interface StoredAttachment {
  readonly id: string
  readonly filename: string
  readonly mimeType: string
  readonly sizeBytes: number
  readonly storedName: string
}

type MailRow = {
  id: number
  date: number
  fromAddr: string
  toAddrs: string
  subject: string
  bodyText: string
  bodySource: MailBodySource
}

export type StoredMail = Omit<MailSearchHit, 'snippet' | 'rank'> & {
  readonly cc: string
  readonly bodyText: string
}

function mailMeta(
  row: MailRow
): Pick<MailSearchHit, 'mailId' | 'date' | 'from' | 'to' | 'subject' | 'bodySource'> {
  return {
    mailId: String(row.id),
    date: row.date,
    from: row.fromAddr,
    to: row.toAddrs,
    subject: row.subject,
    bodySource: row.bodySource
  }
}

function attachmentManifest(
  rows: { id: number; filename: string; mimeType: string; sizeBytes: number }[],
  limit: number
): Pick<MailSearchHit, 'attachmentCount' | 'attachments' | 'attachmentsTruncated'> {
  const attachments = rows.slice(0, Math.min(10, limit)).map((row) => ({
    attachmentId: String(row.id),
    filename: row.filename,
    mimeType: row.mimeType,
    sizeBytes: row.sizeBytes
  }))
  return {
    attachmentCount: rows.length,
    attachments,
    ...(rows.length > attachments.length ? { attachmentsTruncated: true } : {})
  }
}

export interface MailStore {
  readonly dbPath: string
  readonly attachmentRoot: string
  state(): MailSyncState
  saveState(state: {
    lastSyncAt?: number | null
    lastErrorCode?: string | null
    protection?: ProtectionState
  }): void
  ledger(): { uidl: string; messageNumber: number; state: 'active' | 'missing' }[]
  markMissing(uidls: readonly string[]): void
  saveMessage(document: MailDocument, signal?: AbortSignal): Promise<void>
  cleanupExpired(now: number, retentionDays?: number): Promise<number>
  getMail(mailId: string): StoredMail | null
  search(query: string, limit: number, mode?: 'match' | 'like'): MailSearchHit[]
  findAttachment(
    mailId: string,
    attachmentId: string
  ): Promise<(StoredAttachment & { path: string }) | null>
  readAttachment(attachment: StoredAttachment & { path: string }): Promise<Uint8Array>
  countMail(): number
  close(): void
}

function protectionFromRow(row: {
  protection_kind: string
  protection_first_observed_at: number | null
  protection_observations: number | null
  protection_fingerprint: string | null
}): ProtectionState {
  return row.protection_kind === 'suspected'
    ? {
        kind: 'suspected',
        firstObservedAt: row.protection_first_observed_at ?? undefined,
        observations: row.protection_observations ?? undefined,
        fingerprint: row.protection_fingerprint ?? undefined
      }
    : { kind: 'none' }
}

function safeRoot(root: string, accountId: string): string {
  if (
    !/^[A-Za-z0-9_-][A-Za-z0-9._-]*$/.test(accountId) ||
    accountId.endsWith('.') ||
    /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(accountId)
  )
    throw new Error('invalid_account_id')
  return join(root, 'plugins', 'mail', accountId)
}

export async function createMailStore(options: MailStoreOptions): Promise<MailStore> {
  const accountRoot = safeRoot(options.root, options.accountId)
  const attachmentRoot = join(accountRoot, 'attachments')
  await mkdir(attachmentRoot, { recursive: true })
  const dbPath = join(accountRoot, 'mail.db')
  const db = openFileDatabase(dbPath, {
    initialize(db) {
      applyMailMigrations(db)
      // Windows path aliases and old sanitized names must not merge account caches.
      if (db.prepare('SELECT id FROM account WHERE id <> ? LIMIT 1').get(options.accountId)) {
        throw new Error('account_id_conflict')
      }
      db.prepare(
        `INSERT INTO account (id, auth_id, host, port, tls, created_at) VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET auth_id=excluded.auth_id, host=excluded.host, port=excluded.port, tls=excluded.tls`
      ).run(
        options.accountId,
        options.authId,
        options.host,
        options.port,
        options.tls ? 1 : 0,
        (options.now ?? Date.now)()
      )
      db.prepare(
        `INSERT INTO sync_state (account_id, last_sync_at, last_error_code, protection_kind)
     VALUES (?, NULL, NULL, 'none') ON CONFLICT(account_id) DO NOTHING`
      ).run(options.accountId)
    }
  })

  const getStateRow = (): {
    last_sync_at: number | null
    last_error_code: string | null
    protection_kind: string
    protection_first_observed_at: number | null
    protection_observations: number | null
    protection_fingerprint: string | null
  } =>
    db
      .prepare(
        'SELECT last_sync_at, last_error_code, protection_kind, protection_first_observed_at, protection_observations, protection_fingerprint FROM sync_state WHERE account_id = ?'
      )
      .get(options.accountId) as {
      last_sync_at: number | null
      last_error_code: string | null
      protection_kind: string
      protection_first_observed_at: number | null
      protection_observations: number | null
      protection_fingerprint: string | null
    }

  const readManifest = (id: number, limit = 10): ReturnType<typeof attachmentManifest> =>
    attachmentManifest(
      db
        .prepare(
          'SELECT id, filename, mime_type AS mimeType, size_bytes AS sizeBytes FROM attachment WHERE mail_id=? ORDER BY id'
        )
        .all(id) as { id: number; filename: string; mimeType: string; sizeBytes: number }[],
      limit
    )

  return {
    dbPath,
    attachmentRoot,
    state: () => {
      const row = getStateRow()
      return {
        lastSyncAt: row.last_sync_at,
        lastErrorCode: row.last_error_code,
        protection: protectionFromRow(row)
      }
    },
    saveState: (next) => {
      const current = getStateRow()
      const protection = next.protection ?? protectionFromRow(current)
      db.prepare(
        `UPDATE sync_state SET last_sync_at=?, last_error_code=?, protection_kind=?, protection_first_observed_at=?, protection_observations=?, protection_fingerprint=? WHERE account_id=?`
      ).run(
        next.lastSyncAt === undefined ? current.last_sync_at : next.lastSyncAt,
        next.lastErrorCode === undefined ? current.last_error_code : next.lastErrorCode,
        protection.kind,
        protection.kind === 'suspected' ? (protection.firstObservedAt ?? null) : null,
        protection.kind === 'suspected' ? (protection.observations ?? null) : null,
        protection.kind === 'suspected' ? (protection.fingerprint ?? null) : null,
        options.accountId
      )
    },
    ledger: () =>
      db
        .prepare(
          'SELECT uidl, message_number AS messageNumber, state FROM uidl_ledger WHERE account_id = ?'
        )
        .all(options.accountId) as {
        uidl: string
        messageNumber: number
        state: 'active' | 'missing'
      }[],
    markMissing: (uidls) => {
      if (uidls.length === 0) return
      const update = db.prepare(
        `UPDATE uidl_ledger SET state='missing' WHERE account_id=? AND uidl=?`
      )
      const transaction = db.transaction(() =>
        uidls.forEach((uidl) => update.run(options.accountId, uidl))
      )
      transaction()
    },
    saveMessage: async (document, signal) => {
      const written: string[] = []
      try {
        signal?.throwIfAborted()
        const storedNames = new Map<number, string>()
        for (const [index, attachment] of document.attachments.entries()) {
          signal?.throwIfAborted()
          if (!attachment.bytes) continue
          const storedName = `${randomUUID()}-${sanitizeAttachmentFilename(attachment.filename)}`
          // writeFile may fail after creating a partial file; register before awaiting it.
          written.push(storedName)
          try {
            await writeFile(join(attachmentRoot, storedName), attachment.bytes, {
              flag: 'wx',
              mode: 0o600,
              signal
            })
          } catch (error) {
            // Exclusive-open failure means this invocation never owned that file.
            if ((error as NodeJS.ErrnoException).code === 'EEXIST') written.pop()
            throw error
          }
          storedNames.set(index, storedName)
        }
        signal?.throwIfAborted()
        const previous = db
          .prepare(
            'SELECT a.stored_name AS storedName FROM attachment a JOIN mail m ON m.id=a.mail_id WHERE m.account_id=? AND m.uidl=?'
          )
          .all(options.accountId, document.uidl) as { storedName: string }[]
        const transaction = db.transaction(() => {
          signal?.throwIfAborted()
          const result = db
            .prepare(
              `INSERT INTO mail (account_id, uidl, header_date, first_seen_at, from_addr, to_addrs, cc_addrs, subject, body_text, body_source, size_bytes)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT(account_id, uidl) DO UPDATE SET header_date=excluded.header_date, from_addr=excluded.from_addr, to_addrs=excluded.to_addrs, cc_addrs=excluded.cc_addrs, subject=excluded.subject, body_text=excluded.body_text, body_source=excluded.body_source, size_bytes=excluded.size_bytes`
            )
            .run(
              options.accountId,
              document.uidl,
              document.headerDate,
              document.firstSeenAt,
              document.fromAddr,
              document.toAddrs,
              document.ccAddrs,
              document.subject,
              document.bodyText,
              document.bodySource,
              document.sizeBytes ?? 0
            )
          const row = db
            .prepare('SELECT id FROM mail WHERE account_id=? AND uidl=?')
            .get(options.accountId, document.uidl) as { id: number }
          db.prepare(
            `INSERT INTO uidl_ledger (account_id, uidl, message_number, first_seen_at, state) VALUES (?, ?, ?, ?, 'active') ON CONFLICT(account_id, uidl) DO UPDATE SET message_number=excluded.message_number, state='active'`
          ).run(options.accountId, document.uidl, document.messageNumber, document.firstSeenAt)
          if (result.changes > 0) db.prepare('DELETE FROM attachment WHERE mail_id=?').run(row.id)
          const insertAttachment = db.prepare(
            'INSERT INTO attachment (mail_id, filename, mime_type, size_bytes, stored_name) VALUES (?, ?, ?, ?, ?)'
          )
          document.attachments.forEach((attachment, index) => {
            const storedName = storedNames.get(index)
            if (storedName)
              insertAttachment.run(
                row.id,
                attachment.filename,
                attachment.mimeType,
                attachment.sizeBytes,
                storedName
              )
          })
        })
        transaction()
        await Promise.all(
          previous.map((row) =>
            unlink(join(attachmentRoot, basename(row.storedName))).catch(() => undefined)
          )
        )
      } catch (error) {
        await Promise.all(
          written.map((name) => unlink(join(attachmentRoot, name)).catch(() => undefined))
        )
        throw error
      }
    },
    cleanupExpired: async (now, retentionDays) => {
      // 수집 경계와 같은 사본을 쓴다 (EP-28 ③).
      const cutoff = retentionCutoff(now, retentionDays)
      const rows = db
        .prepare(
          `SELECT m.id, a.stored_name AS storedName FROM mail m LEFT JOIN attachment a ON a.mail_id=m.id WHERE m.account_id=? AND COALESCE(m.header_date,m.first_seen_at) < ?`
        )
        .all(options.accountId, cutoff) as { id: number; storedName: string | null }[]
      const transaction = db.transaction(() =>
        rows.forEach((row) => db.prepare('DELETE FROM mail WHERE id=?').run(row.id))
      )
      transaction()
      // DB deletion commits first. The same sweep recovers interrupted writes/deletions.
      const referenced = new Set(
        (
          db.prepare('SELECT stored_name AS storedName FROM attachment').all() as {
            storedName: string
          }[]
        ).map((row) => row.storedName)
      )
      const files = await readdir(attachmentRoot, { withFileTypes: true })
      await Promise.all(
        files
          .filter((file) => !file.isDirectory() && !referenced.has(file.name))
          .map((file) => unlink(join(attachmentRoot, file.name)).catch(() => undefined))
      )
      return new Set(rows.map((row) => row.id)).size
    },
    getMail: (mailId) => {
      if (!/^[1-9][0-9]*$/.test(mailId)) return null
      const row = db
        .prepare(
          'SELECT m.id, COALESCE(m.header_date,m.first_seen_at) AS date, m.from_addr AS fromAddr, m.to_addrs AS toAddrs, m.cc_addrs AS cc, m.subject, m.body_text AS bodyText, m.body_source AS bodySource FROM mail m WHERE m.id=? AND m.account_id=?'
        )
        .get(mailId, options.accountId) as (MailRow & { cc: string }) | undefined
      if (!row) return null
      return { ...mailMeta(row), cc: row.cc, bodyText: row.bodyText, ...readManifest(row.id) }
    },
    search: (query, limit, mode = 'match') => {
      const rows = query.trim()
        ? mode === 'like'
          ? db
              .prepare(
                `SELECT m.id, COALESCE(m.header_date,m.first_seen_at) AS date, m.from_addr AS fromAddr, m.to_addrs AS toAddrs, m.subject, m.body_text AS bodyText, m.body_source AS bodySource, 0 AS rank FROM mail m WHERE m.account_id=? AND (m.from_addr || ' ' || m.to_addrs || ' ' || m.cc_addrs || ' ' || m.subject || ' ' || m.body_text) LIKE ? ESCAPE '\\' ORDER BY date DESC LIMIT ?`
              )
              .all(options.accountId, query, limit)
          : db
              .prepare(
                `SELECT m.id, COALESCE(m.header_date,m.first_seen_at) AS date, m.from_addr AS fromAddr, m.to_addrs AS toAddrs, m.subject, m.body_text AS bodyText, m.body_source AS bodySource, bm25(mail_fts) AS rank FROM mail_fts JOIN mail m ON m.id=mail_fts.rowid WHERE m.account_id=? AND mail_fts MATCH ? ORDER BY rank LIMIT ?`
              )
              .all(options.accountId, query, limit)
        : db
            .prepare(
              `SELECT m.id, COALESCE(m.header_date,m.first_seen_at) AS date, m.from_addr AS fromAddr, m.to_addrs AS toAddrs, m.subject, m.body_text AS bodyText, m.body_source AS bodySource, 0 AS rank FROM mail m WHERE m.account_id=? ORDER BY date DESC LIMIT ?`
            )
            .all(options.accountId, limit)
      let remainingAttachments = 50
      return (rows as (MailRow & { rank: number })[]).map((row) => {
        const manifest = readManifest(row.id, remainingAttachments)
        remainingAttachments -= manifest.attachments.length
        return {
          ...mailMeta(row),
          snippet: sliceBody(row.bodyText, 0, MAIL_SEARCH_SNIPPET_CHARS).text,
          rank: row.rank,
          ...manifest
        }
      })
    },
    findAttachment: async (mailId, attachmentId) => {
      const row = db
        .prepare(
          'SELECT id, filename, mime_type AS mimeType, size_bytes AS sizeBytes, stored_name AS storedName FROM attachment WHERE mail_id=? AND id=?'
        )
        .get(Number(mailId), Number(attachmentId)) as
        | { id: number; filename: string; mimeType: string; sizeBytes: number; storedName: string }
        | undefined
      if (!row) return null
      return {
        id: String(row.id),
        filename: row.filename,
        mimeType: row.mimeType,
        sizeBytes: row.sizeBytes,
        storedName: row.storedName,
        path: join(attachmentRoot, basename(row.storedName))
      }
    },
    readAttachment: (attachment) => readFile(attachment.path),
    countMail: () =>
      (
        db
          .prepare('SELECT COUNT(*) AS count FROM mail WHERE account_id=?')
          .get(options.accountId) as { count: number }
      ).count,
    close: () => db.close()
  }
}
