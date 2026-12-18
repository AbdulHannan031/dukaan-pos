import { app } from 'electron'
import { DatabaseSync } from 'node:sqlite'
import { existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { migrations } from './migrations'

/**
 * SQLite comes from `node:sqlite`, built into Electron's bundled Node 24.
 *
 * The alternative, better-sqlite3, is a native module: it needs node-gyp to
 * rebuild against every Electron version, on every machine, and it cannot
 * build at all from a directory whose path contains a space. Using the runtime's
 * own SQLite means no compiler on the shop's machine, no rebuild step, and the
 * same behaviour on macOS and Windows.
 */
let db: DatabaseSync | null = null

let txDepth = 0

/**
 * Runs `fn` in a transaction, rolling back if it throws.
 *
 * Re-entrant: a service that wraps its own work in `tx` can be called from
 * inside another `tx` — setup writes the business, the admin user and every
 * account as one unit, and `createAccount` is itself transactional. SQLite has
 * no nested BEGIN, so inner levels use savepoints and only the outermost call
 * commits.
 */
export function tx<T>(fn: () => T): T {
  const conn = getDb()
  const depth = txDepth
  const savepoint = `sp_${depth}`
  conn.exec(depth === 0 ? 'BEGIN' : `SAVEPOINT ${savepoint}`)
  txDepth = depth + 1
  try {
    const result = fn()
    conn.exec(depth === 0 ? 'COMMIT' : `RELEASE ${savepoint}`)
    return result
  } catch (err) {
    if (depth === 0) conn.exec('ROLLBACK')
    else conn.exec(`ROLLBACK TO ${savepoint}; RELEASE ${savepoint}`)
    throw err
  } finally {
    txDepth = depth
  }
}

function runMigrations(conn: DatabaseSync): void {
  conn.exec(
    `CREATE TABLE IF NOT EXISTS schema_migrations (
       version    INTEGER PRIMARY KEY,
       applied_at TEXT NOT NULL
     )`
  )
  const applied = new Set(
    conn
      .prepare('SELECT version FROM schema_migrations')
      .all()
      .map((r) => Number((r as { version: number }).version))
  )

  // An upgrade is about to change a database that already holds the shop's
  // records. Take a copy first, into the same folder as the daily backups, so
  // whatever a migration does can be undone.
  const pending = migrations.filter((m) => !applied.has(m.version))
  if (applied.size > 0 && pending.length > 0) {
    try {
      const dir = join(app.getPath('userData'), 'backups')
      if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
      const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
      const target = join(dir, `dukaan-before-v${pending[0].version}-${stamp}.db`)
      conn.exec(`VACUUM INTO '${target.replace(/'/g, "''")}'`)
      console.log(`[db] backup before upgrade: ${target}`)
    } catch (err) {
      console.error('[db] backup before upgrade failed', err)
    }
  }

  for (const m of migrations) {
    if (applied.has(m.version)) continue
    // One transaction per migration: it applies fully or not at all, so a power
    // cut mid-upgrade cannot leave a half-built schema behind.
    conn.exec('BEGIN')
    try {
      conn.exec(m.sql)
      conn
        .prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)')
        .run(m.version, new Date().toISOString())
      conn.exec('COMMIT')
      console.log(`[db] applied migration ${m.name}`)
    } catch (err) {
      conn.exec('ROLLBACK')
      throw err
    }
  }
}

export function getDb(): DatabaseSync {
  if (db) return db

  const dir = join(app.getPath('userData'), 'data')
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
  const file = join(dir, 'dukaan.db')

  db = new DatabaseSync(file)
  // WAL survives a hard power cut mid-write, which is the normal case here.
  db.exec('PRAGMA journal_mode = WAL')
  db.exec('PRAGMA synchronous = FULL')
  db.exec('PRAGMA foreign_keys = ON')
  runMigrations(db)
  console.log(`[db] ready at ${file}`)
  return db
}

export function closeDb(): void {
  db?.close()
  db = null
}
