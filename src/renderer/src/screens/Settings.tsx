import { useEffect, useState, type JSX } from 'react'
import {
  Check, DatabaseBackup, KeyRound, Percent, Plus, Printer, Store, Trash2, TriangleAlert, UserRound
} from 'lucide-react'
import { api, type AccountRow, type FeeRule, type LicenseStatus, type SessionUser } from '../lib/api'
import { Activation } from './Activation'
import { AskDialog } from '../components/AskDialog'
import { formatMoney, parseMoney } from '../lib/money'

const KIND_LABEL: Record<string, string> = {
  cashout: 'Cash Out',
  sendmoney: 'Send Money',
  billpay: 'Bill',
  load: 'Load'
}

export function Settings({ user }: { user: SessionUser }): JSX.Element {
  const [shop, setShop] = useState({ name: '', address: '', phone1: '', receipt_footer: '' })
  const [rules, setRules] = useState<FeeRule[]>([])
  const [accounts, setAccounts] = useState<AccountRow[]>([])
  const [backups, setBackups] = useState<{ name: string; at: string; size: number }[]>([])
  const [users, setUsers] = useState<{ id: number; name: string; role: string; active: number }[]>([])
  const [newUser, setNewUser] = useState<{ name: string; pin: string; role: 'admin' | 'cashier' } | null>(null)
  const [printers, setPrinters] = useState<{ name: string; displayName: string; isDefault: boolean }[]>([])
  const [settings, setSettings] = useState<Record<string, string>>({})
  const [license, setLicense] = useState<LicenseStatus | null>(null)
  const [showKey, setShowKey] = useState(false)
  const [pinFor, setPinFor] = useState<{ id: number; name: string } | null>(null)
  const [newRule, setNewRule] = useState<{
    account_id: number | null
    kind: 'cashout' | 'sendmoney' | 'billpay'
    rate: string
  } | null>(null)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState('')

  const reload = (): void => {
    api.feeRules().then(setRules).catch(() => setRules([]))
    api.backups().then(setBackups).catch(() => setBackups([]))
    api.allUsers().then(setUsers).catch(() => setUsers([]))
    api.printers().then(setPrinters).catch(() => setPrinters([]))
    api.settings().then(setSettings).catch(() => undefined)
    api.licenseStatus().then(setLicense).catch(() => undefined)
  }

  useEffect(() => {
    api.getBusiness().then((b) => {
      if (b) setShop({ name: b.name, address: b.address ?? '', phone1: b.phone1 ?? '', receipt_footer: b.receipt_footer ?? '' })
    })
    api.listAccounts().then(setAccounts)
    reload()
  }, [])

  async function act(fn: () => Promise<unknown>, msg: string): Promise<void> {
    try {
      setError('')
      await fn()
      setSaved(msg)
      reload()
      setTimeout(() => setSaved(''), 2500)
    } catch (e) {
      setError((e as Error).message)
    }
  }

  const isAdmin = user.role === 'admin'

  return (
    <div className="stack-lg" style={{ maxWidth: 900, margin: '0 auto' }}>
      {error ? <div className="error-bar" role="alert"><TriangleAlert size={20} /> {error}</div> : null}
      {saved ? (
        <div className="error-bar" style={{ background: 'var(--green-50)', borderColor: 'var(--green-600)', color: 'var(--green-600)' }}>
          <Check size={20} /> {saved}
        </div>
      ) : null}

      <div className="card stack">
        <span className="title"><Store size={20} style={{ verticalAlign: -3 }} /> Shop</span>
        <div className="field">
          <label htmlFor="sn">Name</label>
          <input id="sn" value={shop.name} onChange={(e) => setShop({ ...shop, name: e.target.value })} />
        </div>
        <div className="money-grid" style={{ gridTemplateColumns: '2fr 1fr' }}>
          <div className="field">
            <label htmlFor="sa">Address</label>
            <input id="sa" value={shop.address} onChange={(e) => setShop({ ...shop, address: e.target.value })} />
          </div>
          <div className="field">
            <label htmlFor="sp">Phone</label>
            <input id="sp" value={shop.phone1} onChange={(e) => setShop({ ...shop, phone1: e.target.value })} />
          </div>
        </div>
        <div className="field">
          <label htmlFor="sf">Receipt footer</label>
          <input id="sf" value={shop.receipt_footer} onChange={(e) => setShop({ ...shop, receipt_footer: e.target.value })} placeholder="Thank you!" />
        </div>
        <div className="actions">
          <button type="button" className="btn btn-confirm" onClick={() => act(() => api.saveBusiness(shop), 'Shop details saved')}>
            <Check size={22} strokeWidth={2.5} /> Save
          </button>
        </div>
      </div>

      <div className="card stack" style={{ gap: 0 }}>
        <span className="title" style={{ paddingBottom: 'var(--s-2)' }}>
          <Percent size={20} style={{ verticalAlign: -3 }} /> Commission Rates
        </span>
        <span className="hint" style={{ paddingBottom: 'var(--s-3)' }}>
          Charged per thousand. On Rs 3,500, "round up" charges for 4 thousand.
        </span>
        {rules.length === 0 ? (
          <div className="empty">
            <Percent size={32} strokeWidth={1.5} />
            <span>No commission rates yet</span>
            <span className="label">Add one for each wallet you take cash out from.</span>
          </div>
        ) : null}
        {rules.map((r) => (
          <div className="row" key={r.id}>
            <span style={{ flex: 1, fontWeight: 600 }}>
              {accounts.find((a) => a.id === r.account_id)?.name ?? 'Sab'} · {KIND_LABEL[r.kind] ?? r.kind}
            </span>
            <span className="label">Rs</span>
            <input
              className="price-input"
              style={{ width: 110 }}
              defaultValue={(r.rate / 100).toString()}
              disabled={!isAdmin}
              onBlur={(e) =>
                act(() => api.saveFeeRule({ ...r, rate: parseMoney(e.target.value) }), 'Rate updated')
              }
              aria-label="Rate"
            />
            <span className="label" style={{ width: 90 }}>per 1000</span>
            <select
              value={r.rounding}
              disabled={!isAdmin}
              onChange={(e) => act(() => api.saveFeeRule({ ...r, rounding: e.target.value as FeeRule['rounding'] }), 'Rate updated')}
              style={{ height: 44, border: '1px solid var(--border)', borderRadius: 'var(--r-control)', font: 'inherit', padding: '0 var(--s-2)' }}
            >
              <option value="block_up">Round up</option>
              <option value="exact">Bilkul Matches</option>
              <option value="block_down">Round down</option>
            </select>
            {isAdmin ? (
              <button
                type="button"
                className="qty-btn"
                aria-label="Remove rate"
                onClick={() => act(() => api.deleteFeeRule(r.id), 'Rate removed')}
              >
                <Trash2 size={16} color="var(--red-600)" />
              </button>
            ) : null}
          </div>
        ))}
        {!isAdmin ? <span className="hint">Rate only malik badal sakta hai.</span> : null}
      </div>

      <div className="card stack">
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--s-3)' }}>
          <span className="title" style={{ flex: 1 }}>
            <UserRound size={20} style={{ verticalAlign: -3 }} /> Users & Access
          </span>
          {isAdmin ? (
            <button type="button" className="btn btn-primary" onClick={() => setNewUser({ name: '', pin: '', role: 'cashier' })}>
              <Plus size={22} strokeWidth={2.5} /> New User
            </button>
          ) : null}
        </div>
        <span className="hint">
          Staff ko apna PIN dein. Cashier only bechta hai — munafa, kharid rate aur report only malik dekhta hai.
        </span>
        {users.map((u) => (
          <div className="row" key={u.id}>
            <span className={`tile-icon tone-${u.role === 'admin' ? 'amber' : 'blue'}`} style={{ width: 44, height: 44 }}>
              <UserRound size={22} />
            </span>
            <span style={{ flex: 1, fontWeight: 600 }}>{u.name}</span>
            <span className="pill ok">{u.role === 'admin' ? 'Owner' : 'Cashier'}</span>
            {isAdmin ? (
              <>
                <button
                  type="button"
                  className="btn btn-ghost"
                  style={{ minHeight: 44 }}
                  onClick={() => setPinFor({ id: u.id, name: u.name })}
                >
                  <KeyRound size={18} /> PIN
                </button>
                <button
                  type="button"
                  className="btn btn-ghost"
                  style={{ minHeight: 44, color: u.active ? 'var(--red-600)' : 'var(--green-600)' }}
                  onClick={() => act(() => api.setUserActive(u.id, u.active !== 1), u.active ? 'Suspended' : 'Restored')}
                >
                  {u.active ? 'Close' : 'Restore'}
                </button>
              </>
            ) : null}
          </div>
        ))}
      </div>

      {newUser ? (
        <div className="scrim" role="dialog" aria-modal="true">
          <div className="modal stack" style={{ width: 480 }}>
            <span className="title">New User</span>
            <div className="field">
              <label htmlFor="un">Name</label>
              <input id="un" value={newUser.name} onChange={(e) => setNewUser({ ...newUser, name: e.target.value })} autoFocus />
            </div>
            <div className="field">
              <label htmlFor="up">4-Digit PIN</label>
              <input
                id="up"
                className="money"
                maxLength={4}
                inputMode="numeric"
                value={newUser.pin}
                onChange={(e) => setNewUser({ ...newUser, pin: e.target.value.replace(/\D/g, '') })}
              />
            </div>
            <div className="field">
              <label>Role</label>
              <div className="chip-row">
                <button type="button" className={`chip${newUser.role === 'cashier' ? ' on' : ''}`} onClick={() => setNewUser({ ...newUser, role: 'cashier' })}>
                  Cashier — only bechna
                </button>
                <button type="button" className={`chip${newUser.role === 'admin' ? ' on' : ''}`} onClick={() => setNewUser({ ...newUser, role: 'admin' })}>
                  Owner — full access
                </button>
              </div>
            </div>
            <div className="actions">
              <button type="button" className="btn btn-ghost" onClick={() => setNewUser(null)}>Cancel</button>
              <button
                type="button"
                className="btn btn-confirm"
                disabled={!newUser.name.trim() || newUser.pin.length !== 4}
                onClick={() =>
                  act(async () => {
                    await api.createUser(newUser.name, newUser.pin, newUser.role === 'admin' ? 1 : 2)
                    setNewUser(null)
                  }, 'User created')
                }
              >
                <Check size={22} strokeWidth={2.5} /> Save
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <div className="card stack">
        <div className="card-head">
          <KeyRound size={18} />
          <h2>Licence</h2>
          <span className="grow" />
          <span className={`pill ${license?.state === 'licensed' ? 'ok' : license?.state === 'trial' ? 'warn' : 'bad'}`}>
            {license?.state === 'licensed'
              ? 'Activated'
              : license?.state === 'trial'
                ? `Trial · ${license.daysLeft} ${license.daysLeft === 1 ? 'day' : 'days'} left`
                : 'Not activated'}
          </span>
        </div>
        <table className="dt">
          <tbody>
            <tr>
              <td>Licensed to</td>
              <td className="num">{license?.shop ?? '—'}</td>
            </tr>
            <tr>
              <td>Expires</td>
              <td className="num">{license?.expires ?? (license?.state === 'licensed' ? 'Never' : '—')}</td>
            </tr>
            <tr>
              <td>Computer ID</td>
              <td className="num mono">{license?.machineId ?? '—'}</td>
            </tr>
          </tbody>
        </table>
        <div className="actions">
          <button type="button" className="btn btn-primary" onClick={() => setShowKey(true)}>
            <KeyRound size={18} /> {license?.state === 'licensed' ? 'Change Product Key' : 'Enter Product Key'}
          </button>
        </div>
      </div>

      {pinFor ? (
        <AskDialog
          title={`New PIN for ${pinFor.name}`}
          label="4-digit PIN"
          hint="They will use this to sign in from now on."
          numeric
          maxLength={4}
          confirmText="Change PIN"
          onCancel={() => setPinFor(null)}
          onSubmit={(pin) => {
            void act(() => api.changePin(pinFor.id, pin), 'PIN changed')
            setPinFor(null)
          }}
        />
      ) : null}

      {showKey ? (
        <div className="scrim" role="dialog" aria-modal="true">
          <Activation
            status={license}
            onActivated={(s) => {
              setLicense(s)
              setShowKey(false)
              setSaved('Software activated')
            }}
            onClose={() => setShowKey(false)}
          />
        </div>
      ) : null}

      <div className="card stack">
        <span className="title"><Printer size={20} style={{ verticalAlign: -3 }} /> Printer</span>
        <span className="hint">
          Pick a printer here and receipts print straight away, with no dialog.
        </span>

        {(['receipt_printer', 'label_printer'] as const).map((key) => (
          <div className="field" key={key}>
            <label>{key === 'receipt_printer' ? 'Print Receipter' : 'Label Printer'}</label>
            <div className="chip-row">
              {printers.map((pr) => (
                <button
                  key={pr.name}
                  type="button"
                  className={`chip${settings[key] === pr.name ? ' on' : ''}`}
                  onClick={() =>
                    act(async () => {
                      await api.setSetting(key, pr.name)
                      setSettings((s) => ({ ...s, [key]: pr.name }))
                    }, 'Printer set')
                  }
                >
                  {pr.displayName}
                  {pr.isDefault ? ' (default)' : ''}
                </button>
              ))}
              {printers.length === 0 ? <span className="label">No printers found</span> : null}
            </div>
          </div>
        ))}

        <div className="field">
          <label>Print the receipt automatically?</label>
          <div className="chip-row">
            <button
              type="button"
              className={`chip${settings.auto_print_receipt === 'true' ? ' on' : ''}`}
              onClick={() =>
                act(async () => {
                  await api.setSetting('auto_print_receipt', 'true')
                  setSettings((s) => ({ ...s, auto_print_receipt: 'true' }))
                }, 'Auto-print on')
              }
            >
              Yes
            </button>
            <button
              type="button"
              className={`chip${settings.auto_print_receipt !== 'true' ? ' on' : ''}`}
              onClick={() =>
                act(async () => {
                  await api.setSetting('auto_print_receipt', 'false')
                  setSettings((s) => ({ ...s, auto_print_receipt: 'false' }))
                }, 'Auto-print off')
              }
            >
              No — I'll press print
            </button>
          </div>
        </div>
      </div>

      <div className="card stack">
        <span className="title"><DatabaseBackup size={20} style={{ verticalAlign: -3 }} /> Backup</span>
        <span className="hint">
          A backup is taken automatically each day.
        </span>
        <div className="actions" style={{ justifyContent: 'flex-start' }}>
          <button type="button" className="btn btn-primary" onClick={() => act(() => api.backupNow(), 'Backup ban gaya')}>
            <DatabaseBackup size={20} /> Back Up Now
          </button>
        </div>
        <div className="stack" style={{ gap: 0 }}>
          {backups.slice(0, 6).map((b) => (
            <div className="row" key={b.name}>
              <span style={{ flex: 1 }} className="mono" >{b.name}</span>
              <span className="label">{new Date(b.at).toLocaleString('en-PK', { dateStyle: 'short', timeStyle: 'short' })}</span>
              <span className="label" style={{ width: 90, textAlign: 'right' }}>{Math.round(b.size / 1024)} KB</span>
            </div>
          ))}
          {backups.length === 0 ? <span className="label">No backups yet</span> : null}
        </div>
      </div>
    </div>
  )
}
