// 0373 — 앱의 저장 계층을 Node에 든 SQLite로 여는 대역(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
// `better-sqlite3`는 실행 환경마다 빌드해야 한다. 저장 계층이 쓰는 기능만 같은 모양으로 옮긴다.
import { DatabaseSync, type SQLInputValue, type StatementSync } from 'node:sqlite'
import type Database from 'better-sqlite3'

const bound = (args: unknown[]): SQLInputValue[] =>
  args.flat().map((value) => {
    if (!value || typeof value !== 'object' || ArrayBuffer.isView(value))
      return (value ?? null) as SQLInputValue
    const fields = Object.entries(value).map(([key, field]) => [key, field ?? null])
    return Object.fromEntries(fields) as SQLInputValue
  })

class Statement {
  private plucked = false
  constructor(private readonly inner: StatementSync) {
    inner.setAllowUnknownNamedParameters(true)
  }
  pluck(): this {
    this.plucked = true
    return this
  }
  run(...args: unknown[]): unknown {
    return this.inner.run(...bound(args))
  }
  get(...args: unknown[]): unknown {
    return this.row(this.inner.get(...bound(args)))
  }
  all(...args: unknown[]): unknown[] {
    return this.inner.all(...bound(args)).map((row) => this.row(row))
  }
  private row(row: object | undefined): unknown {
    return row && this.plucked ? Object.values(row)[0] : row && { ...row }
  }
}

class Connection {
  private depth = 0
  constructor(private readonly inner: DatabaseSync) {}
  get inTransaction(): boolean {
    return this.depth > 0
  }
  prepare(sql: string): Statement {
    return new Statement(this.inner.prepare(sql))
  }
  exec(sql: string): this {
    this.inner.exec(sql)
    return this
  }
  pragma(text: string, { simple = false } = {}): unknown {
    const rows = this.inner.prepare(`PRAGMA ${text}`).all()
    return simple ? Object.values(rows[0] ?? {})[0] : rows
  }
  transaction(work: (...args: unknown[]) => unknown): unknown {
    const run = (...args: unknown[]): unknown => {
      const point = `nested${this.depth}`
      this.exec(this.depth++ ? `SAVEPOINT ${point}` : 'BEGIN')
      const nested = this.depth > 1
      try {
        const result = work(...args)
        this.exec(nested ? `RELEASE ${point}` : 'COMMIT')
        return result
      } catch (error) {
        this.exec(nested ? `ROLLBACK TO ${point}; RELEASE ${point}` : 'ROLLBACK')
        throw error
      } finally {
        this.depth--
      }
    }
    return Object.assign(run, { immediate: run, deferred: run, exclusive: run, default: run })
  }
  close(): void {
    this.inner.close()
  }
}

export function openNodeSqlite(path = ':memory:'): Database.Database {
  return new Connection(new DatabaseSync(path)) as unknown as Database.Database
}
