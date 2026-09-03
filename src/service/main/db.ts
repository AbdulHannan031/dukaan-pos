import { DatabaseSync } from 'node:sqlite'
import { existsSync, mkdirSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { homedir, platform } from 'node:os'

let conn: DatabaseSync | null = null
let openPath = ''

/** Where the POS keeps its database on this machine. */
export function likelyPaths(): string[] {
  const roots =
    platform() === 'win32'
      ? [join(process.env.APPDATA ?? '', 'Dukaan POS'), join(process.env.APPDATA ?? '', 'dukaan-pos')]
      : [
          join(homedir(), 'Library', 'Application Support', 'Dukaan POS'),
          join(homedir(), 'Library', 'Application Support', 'dukaan-pos')
        ]
  return roots.map((r) => join(r, 'data', 'dukaan.db')).filter((p) => existsSync(p))
}

export function open(path: string): { path: string; tables: TableInfo[] } {
  close()
  if (!existsSync(path)) throw new Error(`No database at ${path}`)
  conn = new DatabaseSync(path)
  conn.exec('PRAGMA foreign_keys = ON')
  openPath = path
  return { path, tables: tables() }
}

export function close(): void {
  conn?.close()
  conn = null
  openPath = ''
}

function db(): DatabaseSync {
  if (!conn) throw new Error('No database is open')
  return conn
}

export interface TableInfo {
  name: string
  rows: number
}

export function tables(): TableInfo[] {
  return (
    db()
      .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
      .all() as unknown as { name: string }[]
  ).map((t) => ({
    name: t.name,
    rows: Number((db().prepare(`SELECT COUNT(*) AS n FROM "${t.name}"`).get() as { n: number }).n)
  }))
}

export interface Column {
  name: string
  type: string
  notnull: number
  pk: number
}

export function columns(table: string): Column[] {
  return db().prepare(`PRAGMA table_info("${table}")`).all() as unknown as Column[]
}

export function rows(
  table: string,
  opts: { limit?: number; offset?: number; search?: string; orderBy?: string; desc?: boolean } = {}
): { rows: Record<string, unknown>[]; total: number } {
  const cols = columns(table)
  const limit = Math.min(opts.limit ?? 100, 500)
  const offset = opts.offset ?? 0

  let where = ''
  const args: (string | number)[] = []
  if (opts.search?.trim()) {
    // Search every column as text — a support tool should find a phone number
    // without being told which column it lives in.
    where = 'WHERE ' + cols.map((c) => `CAST("${c.name}" AS TEXT) LIKE ?`).join(' OR ')
    for (const _ of cols) args.push(`%${opts.search.trim()}%`)
  }

  const total = Number(
    (db().prepare(`SELECT COUNT(*) AS n FROM "${table}" ${where}`).get(...args) as { n: number }).n
  )
  const order = opts.orderBy
    ? `ORDER BY "${opts.orderBy}" ${opts.desc ? 'DESC' : 'ASC'}`
    : cols.some((c) => c.pk)
      ? `ORDER BY "${cols.find((c) => c.pk)!.name}" DESC`
      : ''

  return {
    total,
    rows: db()
      .prepare(`SELECT rowid AS __rowid, * FROM "${table}" ${where} ${order} LIMIT ? OFFSET ?`)
      .all(...args, limit, offset) as unknown as Record<string, unknown>[]
  }
}

/**
 * A copy of the database before anything is written. This tool can delete
 * a shop's entire history in one click; that must never be the last word.
 */
export function backup(): string {
  const dir = join(openPath, '..', 'service-backups')
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
  const target = join(dir, `before-${stamp}.db`)
  db().exec(`VACUUM INTO '${target.replace(/'/g, "''")}'`)
  return target
}

export function listBackups(): { name: string; size: number; at: string }[] {
  const dir = join(openPath, '..', 'service-backups')
  if (!existsSync(dir)) return []
  return readdirSync(dir)
    .filter((f) => f.endsWith('.db'))
    .map((f) => {
      const s = statSync(join(dir, f))
      return { name: f, size: s.size, at: s.mtime.toISOString() }
    })
    .sort((a, b) => b.at.localeCompare(a.at))
}

export function updateRow(table: string, rowid: number, values: Record<string, unknown>): void {
  const keys = Object.keys(values)
  if (keys.length === 0) return
  backup()
  const sets = keys.map((k) => `"${k}" = ?`).join(', ')
  db()
    .prepare(`UPDATE "${table}" SET ${sets} WHERE rowid = ?`)
    .run(...(keys.map((k) => values[k]) as (string | number | null)[]), rowid)
}

export function insertRow(table: string, values: Record<string, unknown>): number {
  const keys = Object.keys(values).filter((k) => values[k] !== '' && values[k] !== undefined)
  if (keys.length === 0) throw new Error('Nothing to insert')
  backup()
  const info = db()
    .prepare(
      `INSERT INTO "${table}" (${keys.map((k) => `"${k}"`).join(', ')})
       VALUES (${keys.map(() => '?').join(', ')})`
    )
    .run(...(keys.map((k) => values[k]) as (string | number | null)[]))
  return Number(info.lastInsertRowid)
}

export function deleteRow(table: string, rowid: number): void {
  backup()
  db().prepare(`DELETE FROM "${table}" WHERE rowid = ?`).run(rowid)
}

export interface SqlResult {
  columns: string[]
  rows: Record<string, unknown>[]
  changes: number
  message: string
}

/** Raw SQL. Anything that writes takes a backup first. */
export function runSql(sql: string): SqlResult {
  const trimmed = sql.trim().replace(/;\s*$/, '')
  if (!trimmed) throw new Error('Nothing to run')
  const isRead = /^\s*(select|pragma|explain|with)\b/i.test(trimmed)
  if (!isRead) backup()

  if (isRead) {
    const out = db().prepare(trimmed).all() as unknown as Record<string, unknown>[]
    return {
      columns: out.length ? Object.keys(out[0]) : [],
      rows: out,
      changes: 0,
      message: `${out.length} row${out.length === 1 ? '' : 's'}`
    }
  }
  const info = db().prepare(trimmed).run()
  return {
    columns: [],
    rows: [],
    changes: Number(info.changes),
    message: `${info.changes} row${info.changes === 1 ? '' : 's'} changed — a backup was taken first`
  }
}
