// 0373 — OpenCode 1.x에서 나눈 대화(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
// `opencode-1x-conversation.json`은 1.18.27로 실제로 나눈 대화다. `rows`는 OpenCode의 저장소에 있던 행이고,
// `archive`는 1.x 앱이 그 대화를 읽어 보관한 모양이다. 쓰던 폴더는 `@HOME@`으로 적었다.
import { createHash } from 'node:crypto'
import { mkdir, readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import type Database from 'better-sqlite3'
import { refreshNativeHistory } from '../../src/data/features/history/native-sync'
import { applyMigrations } from '../../src/data/infra/db/migrate'
import { DbQueries } from '../../src/data/infra/db/queries'
import type { NativeHistoryMessage } from '../../src/node/adapters/common/native-history'
import { openNodeSqlite } from './node-sqlite.testfixture'
import type { World } from './opencode-v2-channel.testfixture'

type Row = Record<string, string | number | null>
interface Recorded {
  id: string
  schema: string[]
  rows: Record<string, Row[]>
  archive: NativeHistoryMessage[]
}

export interface OldConversation {
  id: string
  /** 1.x 앱이 보관한 대화 */
  archive: NativeHistoryMessage[]
  /** OpenCode의 저장소 */
  path: string
}

/** 옮기는 데 걸리는 시간을 늘리려고 더하는 대화. ID가 크면 먼저 옮겨진다. */
const COPIED = new Set(['message', 'part', 'session', 'todo'])
const copied = (value: string, copy: number): string =>
  value
    .replaceAll(/(msg|prt)_2c64/g, `$1_${copy.toString(16).padStart(4, '0')}`)
    .replaceAll('ses_d39b', `ses_${(0xe000 + copy).toString(16)}`)

/**
 * 1.x가 쓰던 저장소를 만든다. 서버를 띄우기 전에 부른다.
 * `copies` — 먼저 옮겨지는 다른 대화의 수. `broken` — 2.x가 옮기다가 실패한다.
 */
export async function oldStore(
  { home }: World,
  cwd: string,
  { copies = 0, broken = false } = {}
): Promise<OldConversation> {
  const file = join(import.meta.dirname, 'opencode-1x-conversation.json')
  const { id, schema, rows, archive } = JSON.parse(await readFile(file, 'utf8')) as Recorded
  const place = (text: string, write: (path: string) => string): string =>
    text.replaceAll('@HOME@/project', () => write(cwd)).replaceAll('@HOME@', () => write(home))
  const inJson = (path: string): string => JSON.stringify(path).slice(1, -1)

  const path = join(home, 'data', 'opencode', 'opencode.db')
  await mkdir(dirname(path), { recursive: true })
  const db = new DatabaseSync(path, { enableForeignKeyConstraints: false })
  db.exec('BEGIN')
  for (const sql of schema) db.exec(sql)
  for (let copy = 0; copy <= copies; copy++)
    for (const [table, list] of Object.entries(rows)) {
      if (copy && !COPIED.has(table)) continue
      for (const row of list) {
        const values = Object.values(row).map((value) => {
          if (typeof value !== 'string') return value
          const placed = place(value, /^[[{]/.test(value) ? inJson : String)
          return copy ? copied(placed, copy) : placed
        })
        const names = Object.keys(row).map((name) => `"${name}"`)
        db.prepare(
          `INSERT INTO "${table}" (${names.join()}) VALUES (${names.map(() => '?').join()})`
        ).run(...values)
      }
    }
  if (broken) db.exec('DROP TABLE part')
  db.exec('COMMIT')
  db.close()
  return { id, archive: JSON.parse(place(JSON.stringify(archive), inJson)), path }
}

/** 1.x 앱이 쓰던 앱의 저장소. `archive`가 없으면 대화의 이름만 있다. */
export async function oldApp(
  { id, path }: OldConversation,
  cwd: string,
  archive?: NativeHistoryMessage[]
): Promise<Database.Database> {
  const database = openNodeSqlite()
  applyMigrations(database)
  const db = new DbQueries(database)
  db.insertSession({ id, backend: 'opencode', title: 'old', projectId: null, createdAt: 1, cwd })
  if (!archive) return database
  const sourceKey = createHash('sha256')
    .update(JSON.stringify([path, cwd]))
    .digest('hex')
  const at = { sourceKey, revision: '1' }
  await refreshNativeHistory(id, {
    db,
    isBusy: () => false,
    read: async () => ({
      status: 'ready',
      snapshot: { sessionId: id, cwd, ...at, messages: archive, raw: {} },
      cursor: { version: 1, ...at, checkpoint: { kind: 'opencode-sqlite', sequence: 1 } }
    })
  })
  return database
}
