import { useCallback, useEffect, useState, type JSX } from 'react'

import type { Svc } from '../../preload'

declare global {
  interface Window {
    svc: Svc
  }
}

interface TableInfo { name: string; rows: number }
interface Column { name: string; type: string; notnull: number; pk: number }
type Row = Record<string, unknown>

async function call<T>(p: Promise<{ ok: boolean; data?: T; error?: string }>): Promise<T> {
  const r = await p
  if (!r.ok) throw new Error(r.error ?? 'Failed')
  return r.data as T
}

const show = (v: unknown): JSX.Element | string =>
  v === null || v === undefined ? <span className="null">null</span> : String(v)

export function App(): JSX.Element {
  const [locked, setLocked] = useState(true)
  const [pin, setPin] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const [dbPath, setDbPath] = useState('')
  const [candidates, setCandidates] = useState<string[]>([])
  const [tables, setTables] = useState<TableInfo[]>([])
  const [table, setTable] = useState('')
  const [columns, setColumns] = useState<Column[]>([])
  const [rows, setRows] = useState<Row[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(0)
  const [search, setSearch] = useState('')

  const [editing, setEditing] = useState<Row | null>(null)
  const [creating, setCreating] = useState(false)
  const [draft, setDraft] = useState<Record<string, string>>({})
  const [sqlOpen, setSqlOpen] = useState(false)
  const [sql, setSql] = useState('')
  const [sqlOut, setSqlOut] = useState<{ columns: string[]; rows: Row[]; message: string } | null>(null)

  const PAGE = 100

  async function unlock(): Promise<void> {
    try {
      setError('')
      await call(window.svc.unlock(pin))
      setLocked(false)
      const found = await call(window.svc.candidates())
      setCandidates(found)
      if (found.length === 1) await openDb(found[0])
    } catch (e) {
      setError((e as Error).message)
      setPin('')
    }
  }

  async function openDb(path: string): Promise<void> {
    try {
      setError('')
      const res = await call(window.svc.open(path))
      setDbPath(res.path)
      setTables(res.tables)
      setTable('')
      setRows([])
    } catch (e) {
      setError((e as Error).message)
    }
  }

  const load = useCallback(async () => {
    if (!table) return
    try {
      setError('')
      const cols = await call(window.svc.columns(table))
      setColumns(cols)
      const res = await call(window.svc.rows({ table, limit: PAGE, offset: page * PAGE, search }))
      setRows(res.rows)
      setTotal(res.total)
    } catch (e) {
      setError((e as Error).message)
    }
  }, [table, page, search])

  useEffect(() => { void load() }, [load])

  async function refreshTables(): Promise<void> {
    setTables(await call(window.svc.tables()))
  }

  async function act(fn: () => Promise<unknown>, msg: string): Promise<void> {
    try {
      setError('')
      await fn()
      setNotice(msg)
      setTimeout(() => setNotice(''), 3000)
      await load()
      await refreshTables()
    } catch (e) {
      setError((e as Error).message)
    }
  }

  if (locked) {
    return (
      <div className="lock">
        <div className="lock-card">
          <h1>Service Console</h1>
          <p>Engineer access to a shop&apos;s database.</p>
          <div className="field">
            <label htmlFor="pin">Service PIN</label>
            <input
              id="pin"
              type="password"
              value={pin}
              autoFocus
              onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
              onKeyDown={(e) => { if (e.key === 'Enter') void unlock() }}
            />
          </div>
          {error ? <div className="banner err">{error}</div> : null}
          <button className="btn btn-primary" style={{ width: '100%' }} onClick={unlock} disabled={pin.length < 4}>
            Unlock
          </button>
        </div>
      </div>
    )
  }

  if (!dbPath) {
    return (
      <div className="lock">
        <div className="lock-card" style={{ width: 560 }}>
          <h1>Open a database</h1>
          <p>Pick the shop&apos;s POS database on this machine.</p>
          {candidates.map((c) => (
            <button key={c} className="btn" style={{ width: '100%', marginBottom: 8 }} onClick={() => openDb(c)}>
              <span className="mono" style={{ fontSize: 12 }}>{c}</span>
            </button>
          ))}
          {candidates.length === 0 ? <div className="banner warn">No POS database found in the usual place.</div> : null}
          <button
            className="btn btn-primary"
            style={{ width: '100%' }}
            onClick={async () => {
              const p = await call(window.svc.browse())
              if (p) await openDb(p)
            }}
          >
            Browse…
          </button>
          {error ? <div className="banner err" style={{ marginTop: 12 }}>{error}</div> : null}
        </div>
      </div>
    )
  }

  const pages = Math.max(1, Math.ceil(total / PAGE))

  return (
    <div className="shell">
      <aside className="side">
        <div className="side-top">
          <div className="side-title">Database</div>
          <div className="side-path mono">{dbPath}</div>
        </div>
        <div className="side-list">
          {tables.map((t) => (
            <button
              key={t.name}
              className={`tbl-btn${table === t.name ? ' on' : ''}`}
              onClick={() => { setTable(t.name); setPage(0); setSearch('') }}
            >
              <span className="mono">{t.name}</span>
              <span className="tbl-count">{t.rows.toLocaleString()}</span>
            </button>
          ))}
        </div>
        <div style={{ padding: 10, borderTop: '1px solid var(--line)', display: 'flex', gap: 8 }}>
          <button className="btn btn-sm" onClick={() => act(() => call(window.svc.backup()), 'Backup saved')}>
            Backup
          </button>
          <button
            className="btn btn-sm"
            onClick={async () => { await call(window.svc.lock()); setLocked(true); setDbPath(''); setPin('') }}
          >
            Lock
          </button>
        </div>
      </aside>

      <main className="main">
        <div className="bar">
          <h2 className="mono">{table || 'Select a table'}</h2>
          {table ? <span className="tbl-count">{total.toLocaleString()} rows</span> : null}
          <span className="grow" />
          {table ? (
            <>
              <input
                style={{ width: 240 }}
                placeholder="Search any column"
                value={search}
                onChange={(e) => { setSearch(e.target.value); setPage(0) }}
              />
              <button className="btn btn-sm" onClick={() => { setCreating(true); setDraft({}) }}>New Row</button>
            </>
          ) : null}
          <button className="btn btn-sm" onClick={() => setSqlOpen(true)}>SQL</button>
        </div>

        <div className="content">
          {error ? <div className="banner err">{error}</div> : null}
          {notice ? <div className="banner ok">{notice}</div> : null}
          {!table ? (
            <div className="banner warn">
              Every change here writes to the shop&apos;s live database. A backup is taken automatically before any
              edit, insert, delete or write query.
            </div>
          ) : null}

          {table && rows.length > 0 ? (
            <table className="grid">
              <thead>
                <tr>
                  <th style={{ width: 96 }} />
                  {columns.map((c) => (
                    <th key={c.name} className={c.pk ? 'pk' : undefined}>
                      {c.name}
                      {c.pk ? ' •' : ''}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={String(r.__rowid)}>
                    <td>
                      <div className="row-actions">
                        <button
                          className="btn btn-sm"
                          onClick={() => {
                            setEditing(r)
                            setDraft(
                              Object.fromEntries(
                                columns.map((c) => [c.name, r[c.name] === null || r[c.name] === undefined ? '' : String(r[c.name])])
                              )
                            )
                          }}
                        >
                          Edit
                        </button>
                        <button
                          className="btn btn-sm btn-danger"
                          onClick={() => {
                            if (!window.confirm(`Delete this row from ${table}? A backup is taken first.`)) return
                            void act(() => call(window.svc.remove(table, Number(r.__rowid))), 'Row deleted')
                          }}
                        >
                          Del
                        </button>
                      </div>
                    </td>
                    {columns.map((c) => (
                      <td key={c.name} className={c.pk ? 'pk mono' : undefined} title={String(r[c.name] ?? '')}>
                        {show(r[c.name])}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          ) : null}

          {table && rows.length === 0 ? <div className="banner warn">No rows.</div> : null}

          {table && pages > 1 ? (
            <div className="pager">
              <button className="btn btn-sm" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>Previous</button>
              <span>Page {page + 1} of {pages}</span>
              <button className="btn btn-sm" disabled={page + 1 >= pages} onClick={() => setPage((p) => p + 1)}>Next</button>
            </div>
          ) : null}
        </div>
      </main>

      {(editing || creating) ? (
        <div className="scrim">
          <div className="modal">
            <h3 className="mono">{creating ? `New row in ${table}` : `Edit row in ${table}`}</h3>
            {columns.map((c) => (
              <div className="field" key={c.name}>
                <label htmlFor={`f-${c.name}`}>
                  {c.name} <span style={{ opacity: 0.6, textTransform: 'none' }}>{c.type}{c.pk ? ' · primary key' : ''}{c.notnull ? ' · required' : ''}</span>
                </label>
                <input
                  id={`f-${c.name}`}
                  className="mono"
                  value={draft[c.name] ?? ''}
                  onChange={(e) => setDraft({ ...draft, [c.name]: e.target.value })}
                />
              </div>
            ))}
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 8 }}>
              <button className="btn" onClick={() => { setEditing(null); setCreating(false) }}>Cancel</button>
              <button
                className="btn btn-primary"
                onClick={() => {
                  const values: Record<string, unknown> = {}
                  for (const c of columns) {
                    const v = draft[c.name] ?? ''
                    // An empty box means NULL, not an empty string — the
                    // difference matters in a database.
                    values[c.name] = v === '' ? null : /^-?\d+$/.test(v) ? Number(v) : v
                  }
                  if (creating) {
                    void act(() => call(window.svc.insert(table, values)), 'Row inserted').then(() => setCreating(false))
                  } else {
                    delete values.__rowid
                    void act(
                      () => call(window.svc.update(table, Number(editing!.__rowid), values)),
                      'Row updated'
                    ).then(() => setEditing(null))
                  }
                }}
              >
                {creating ? 'Insert' : 'Save'}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {sqlOpen ? (
        <div className="scrim">
          <div className="modal" style={{ width: 820 }}>
            <h3>SQL</h3>
            <div className="banner warn">
              Anything that writes takes a backup first. There is no undo beyond that backup.
            </div>
            <textarea rows={6} value={sql} onChange={(e) => setSql(e.target.value)} placeholder="SELECT * FROM invoices ORDER BY id DESC LIMIT 20" />
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', margin: '12px 0' }}>
              <button className="btn" onClick={() => { setSqlOpen(false); setSqlOut(null) }}>Close</button>
              <button
                className="btn btn-primary"
                disabled={!sql.trim()}
                onClick={async () => {
                  try {
                    setError('')
                    const out = await call(window.svc.sql(sql))
                    setSqlOut(out)
                    await refreshTables()
                    await load()
                  } catch (e) {
                    setError((e as Error).message)
                  }
                }}
              >
                Run
              </button>
            </div>
            {sqlOut ? (
              <>
                <div className="banner ok">{sqlOut.message}</div>
                {sqlOut.rows.length > 0 ? (
                  <div style={{ maxHeight: 320, overflow: 'auto' }}>
                    <table className="grid">
                      <thead>
                        <tr>{sqlOut.columns.map((c) => <th key={c}>{c}</th>)}</tr>
                      </thead>
                      <tbody>
                        {sqlOut.rows.map((r, i) => (
                          <tr key={i}>{sqlOut.columns.map((c) => <td key={c}>{show(r[c])}</td>)}</tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : null}
              </>
            ) : null}
            {error ? <div className="banner err">{error}</div> : null}
          </div>
        </div>
      ) : null}
    </div>
  )
}
