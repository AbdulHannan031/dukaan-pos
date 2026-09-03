import { useEffect, useState, type JSX } from 'react'
import { Check, Plus, Search, ShieldCheck, ShieldX, Smartphone, TriangleAlert } from 'lucide-react'
import { api, canManageInventory, type AccountRow, type Handset, type SessionUser } from '../lib/api'
import { formatMoney, parseMoney } from '../lib/money'

const BLANK = {
  model: '',
  imei1: '',
  imei2: '',
  variant: '',
  colour: '',
  condition: 'new' as 'new' | 'used' | 'open_box',
  pta: true,
  cost: '',
  sale: ''
}

export function Handsets({ user }: { user: SessionUser }): JSX.Element {
  const canEdit = canManageInventory(user)
  const [items, setItems] = useState<Handset[]>([])
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('in_stock')
  const [form, setForm] = useState<(typeof BLANK & { buying?: boolean }) | null>(null)
  const [seller, setSeller] = useState({ name: '', cnic: '', phone: '' })
  const [accounts, setAccounts] = useState<AccountRow[]>([])
  const [accountId, setAccountId] = useState<number | null>(null)
  const [error, setError] = useState('')

  const reload = (): void => {
    api.handsets(search, statusFilter).then(setItems).catch(() => setItems([]))
  }
  useEffect(reload, [search, statusFilter])
  useEffect(() => {
    api.listAccounts().then((a) => {
      setAccounts(a)
      const cash = a.find((x) => x.is_default_cash === 1) ?? a[0]
      if (cash) setAccountId(cash.id)
    })
  }, [])

  async function save(): Promise<void> {
    if (!form) return
    try {
      setError('')
      const handset = {
        model: form.model.trim(),
        imei1: form.imei1.trim(),
        imei2: form.imei2.trim() || null,
        variant: form.variant.trim() || null,
        colour: form.colour.trim() || null,
        condition: form.condition,
        pta_approved: form.pta,
        cost: parseMoney(form.cost),
        sale_price: parseMoney(form.sale)
      }
      if (form.buying) {
        if (!accountId) throw new Error('Account chunein')
        await api.buyHandset(
          {
            handset,
            seller_name: seller.name,
            cnic: seller.cnic,
            phone: seller.phone,
            amount: parseMoney(form.cost),
            account_id: accountId
          },
          user.id
        )
      } else {
        await api.saveHandset(handset, user.id)
      }
      setForm(null)
      setSeller({ name: '', cnic: '', phone: '' })
      reload()
    } catch (e) {
      setError((e as Error).message)
    }
  }

  return (
    <div className="stack-lg" style={{ maxWidth: 1000, margin: '0 auto' }}>
      <div style={{ display: 'flex', gap: 'var(--s-3)', alignItems: 'center' }}>
        <div style={{ position: 'relative', flex: 1 }}>
          <Search size={20} style={{ position: 'absolute', left: 14, top: 18, color: 'var(--slate-500)' }} />
          <input
            className="scan-input"
            style={{ paddingLeft: 44, borderWidth: 1, borderColor: 'var(--border)' }}
            value={search}
            placeholder="Scan IMEI or type a model"
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        {canEdit ? (
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setForm({ ...BLANK, buying: true })}>
              Buy from Customer
            </button>
            <button type="button" className="btn btn-primary" onClick={() => setForm({ ...BLANK })}>
              <Plus size={22} strokeWidth={2.5} /> New Handset
            </button>
          </>
        ) : null}
      </div>

      <div className="chip-row">
        {[
          { k: 'in_stock', l: 'Stock mein' },
          { k: 'sold', l: 'Sold' },
          { k: 'on_installment', l: 'On installments' },
          { k: 'all', l: 'Sab' }
        ].map((f) => (
          <button key={f.k} type="button" className={`chip${statusFilter === f.k ? ' on' : ''}`} onClick={() => setStatusFilter(f.k)}>
            {f.l}
          </button>
        ))}
      </div>

      <div className="card stack" style={{ gap: 0 }}>
        {items.map((h) => (
          <div className="row" key={h.id}>
            <span className="tile-icon" style={{ width: 44, height: 44 }}><Smartphone size={22} /></span>
            <span style={{ flex: 1 }}>
              <span style={{ fontWeight: 600, display: 'block' }}>
                {h.model} {h.variant ? `· ${h.variant}` : ''} {h.colour ? `· ${h.colour}` : ''}
              </span>
              <span className="label mono" style={{ fontSize: 13 }}>{h.imei1}</span>
            </span>
            <span className={`pill ${h.pta_approved ? 'ok' : 'bad'}`}>
              {h.pta_approved ? <ShieldCheck size={14} style={{ verticalAlign: -2 }} /> : <ShieldX size={14} style={{ verticalAlign: -2 }} />}
              {' '}{h.pta_approved ? 'PTA' : 'Non-PTA'}
            </span>
            <span className="badge-kind">{h.condition === 'new' ? 'Naya' : h.condition === 'used' ? 'Used' : 'Open box'}</span>
            <span className="label" style={{ width: 110, textAlign: 'right' }}>Cost {formatMoney(h.cost)}</span>
            <span className="money-md" style={{ width: 120, textAlign: 'right' }}>{formatMoney(h.sale_price)}</span>
          </div>
        ))}
        {items.length === 0 ? <div className="label" style={{ padding: 'var(--s-6)' }}>No handsets found</div> : null}
      </div>

      {form ? (
        <div className="scrim" role="dialog" aria-modal="true">
          <div className="modal stack" style={{ width: 760, gap: 'var(--s-3)' }}>
            <span className="title">{form.buying ? 'Buy Handset from Customer' : 'New Handset'}</span>

            <div className="money-grid" style={{ gridTemplateColumns: '2fr 1fr' }}>
              <div className="field">
                <label htmlFor="hm">Model</label>
                <input id="hm" value={form.model} onChange={(e) => setForm({ ...form, model: e.target.value })} autoFocus />
              </div>
              <div className="field">
                <label htmlFor="hv">Variant</label>
                <input id="hv" value={form.variant} onChange={(e) => setForm({ ...form, variant: e.target.value })} placeholder="8/256" />
              </div>
            </div>

            <div className="money-grid" style={{ gridTemplateColumns: '1fr 1fr 1fr' }}>
              <div className="field">
                <label htmlFor="i1">IMEI 1</label>
                <input id="i1" className="mono" value={form.imei1} onChange={(e) => setForm({ ...form, imei1: e.target.value })} />
              </div>
              <div className="field">
                <label htmlFor="i2">IMEI 2</label>
                <input id="i2" className="mono" value={form.imei2} onChange={(e) => setForm({ ...form, imei2: e.target.value })} />
              </div>
              <div className="field">
                <label htmlFor="hc">Colour</label>
                <input id="hc" value={form.colour} onChange={(e) => setForm({ ...form, colour: e.target.value })} />
              </div>
            </div>

            <div className="field">
              <label>Condition and PTA</label>
              <div className="chip-row">
                {[
                  { k: 'new', l: 'Naya' },
                  { k: 'used', l: 'Used' },
                  { k: 'open_box', l: 'Open box' }
                ].map((c) => (
                  <button
                    key={c.k}
                    type="button"
                    className={`chip${form.condition === c.k ? ' on' : ''}`}
                    onClick={() => setForm({ ...form, condition: c.k as typeof form.condition })}
                  >
                    {c.l}
                  </button>
                ))}
                <button type="button" className={`chip${form.pta ? ' on' : ''}`} onClick={() => setForm({ ...form, pta: true })}>
                  <ShieldCheck size={16} /> PTA approved
                </button>
                <button type="button" className={`chip${!form.pta ? ' on' : ''}`} onClick={() => setForm({ ...form, pta: false })}>
                  <ShieldX size={16} /> Non-PTA
                </button>
              </div>
            </div>

            <div className="money-grid" style={{ gridTemplateColumns: '1fr 1fr' }}>
              <div className="field">
                <label htmlFor="hcost">{form.buying ? 'Purchase price' : 'Kharid'}</label>
                <input id="hcost" className="money" value={form.cost} onChange={(e) => setForm({ ...form, cost: e.target.value })} />
              </div>
              <div className="field">
                <label htmlFor="hsale">Bech</label>
                <input id="hsale" className="money" value={form.sale} onChange={(e) => setForm({ ...form, sale: e.target.value })} />
              </div>
            </div>

            {form.buying ? (
              <>
                <span className="hint">
                  Seller's name aur CNIC IMEI ke sath mehfooz rehta hai — mahinon baad koi poochhe to jawab mil jata hai.
                </span>
                <div className="money-grid" style={{ gridTemplateColumns: '1fr 1fr 1fr' }}>
                  <div className="field">
                    <label htmlFor="sn">Seller's name</label>
                    <input id="sn" value={seller.name} onChange={(e) => setSeller({ ...seller, name: e.target.value })} />
                  </div>
                  <div className="field">
                    <label htmlFor="sc">CNIC</label>
                    <input id="sc" className="mono" value={seller.cnic} onChange={(e) => setSeller({ ...seller, cnic: e.target.value })} />
                  </div>
                  <div className="field">
                    <label htmlFor="sp">Phone</label>
                    <input id="sp" value={seller.phone} onChange={(e) => setSeller({ ...seller, phone: e.target.value })} />
                  </div>
                </div>
                <div className="field">
                  <label>Paisa Paid from</label>
                  <div className="chip-row">
                    {accounts.map((a) => (
                      <button key={a.id} type="button" className={`chip${accountId === a.id ? ' on' : ''}`} onClick={() => setAccountId(a.id)}>
                        {a.name}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            ) : null}

            {error ? <div className="error-bar" role="alert"><TriangleAlert size={20} /> {error}</div> : null}

            <div className="actions">
              <button type="button" className="btn btn-ghost" onClick={() => setForm(null)}>Cancel</button>
              <button
                type="button"
                className="btn btn-confirm"
                disabled={!form.model.trim() || !form.imei1.trim() || (form.buying && !seller.name.trim())}
                onClick={save}
              >
                <Check size={22} strokeWidth={2.5} /> Save
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
