/**
 * Debts that no bill created: money lent out, an item lent that was never
 * stock, and an instalment plan carried over from before the software.
 */
import { _electron as electron } from 'playwright'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE

let pass = 0, fail = 0
const check = (n, ok, d = '') => { ok ? (pass++, console.log(`  ok   ${n}`)) : (fail++, console.log(`  FAIL ${n}${d ? ` — ${d}` : ''}`)) }

const app = await electron.launch({ args: [ROOT], env, timeout: 30000 })
const win = await app.firstWindow()
await win.waitForLoadState('domcontentloaded')
await win.waitForTimeout(2200)
await win.getByText('Hannan', { exact: false }).first().click()
for (const d of '1234') {
  await win.locator('.numpad button', { hasText: new RegExp(`^${d}$`) }).first().click()
  await win.waitForTimeout(80)
}
await win.waitForTimeout(1500)

const call = (input) => win.evaluate(
  async (i) => {
    const me = await window.api.auth.listUsers()
    const owner = me.data.find((u) => u.role === 'admin') ?? me.data[0]
    return await window.api.credit.openManual(i, owner.id)
  }, input
)
const customerId = await win.evaluate(async () => (await window.api.customer.list('')).data[0].id)
const accountId = await win.evaluate(async () => (await window.api.accounts.list()).data[0].id)
const balBefore = await win.evaluate(async (id) => (await window.api.accounts.list()).data.find((a) => a.id === id).current_balance, accountId)

/* ------------------------------------------------------- an old plan ----- */
console.log('\nAn instalment plan carried over from before')
const legacy = await call({
  customer_id: customerId, kind: 'legacy',
  note: 'Vivo Y17s sold in March, before the software',
  principal: 3000000, markup: 300000,
  opened_at: '2026-03-05', already_paid: 1650000,
  plan: { months: 6, due_day: 5, start_date: '2026-03-05' }
})
check('the plan was created', legacy.ok !== false && legacy.data?.plan_id > 0, JSON.stringify(legacy).slice(0, 120))

const detail = await win.evaluate(async (id) => (await window.api.credit.detail(id)).data, legacy.data.receivable_id)
console.log(`  total ${detail.receivable.total_due}, paid ${detail.receivable.paid_amount}, left ${detail.receivable.balance}`)
check('it carries the interest', detail.receivable.total_due === 3300000)
check('it arrives part paid', detail.receivable.paid_amount === 1650000)
check('the balance is what is really left', detail.receivable.balance === 1650000)
check('it is dated when it really started', detail.receivable.opened_at.startsWith('2026-03'),
  detail.receivable.opened_at)

const dues = detail.dues ?? detail.plan?.dues ?? []
const paidDues = dues.filter((d) => d.status === 'paid')
console.log(`  months: ${dues.map((d) => `${d.due_date.slice(0, 7)}:${d.status}`).join(' ')}`)
check('the months sit on their real dates', dues[0]?.due_date.startsWith('2026-03'), dues[0]?.due_date)
check('the paid months are already ruled off', paidDues.length === 3, `${paidDues.length} of ${dues.length}`)
check('the rest are still owed', dues.filter((d) => d.status === 'pending').length === 3)

/* ----------------------------------------------------------- lending ----- */
console.log('\nLending')
const goods = await call({
  customer_id: customerId, kind: 'lent_goods',
  note: 'Pedestal fan off the shop floor', principal: 450000,
  opened_at: new Date().toISOString().slice(0, 10)
})
check('an item that was never stock can be lent', goods.data?.receivable_id > 0)
const balAfterGoods = await win.evaluate(async (id) => (await window.api.accounts.list()).data.find((a) => a.id === id).current_balance, accountId)
check('lending an item moves no money', balAfterGoods === balBefore, `${balBefore} → ${balAfterGoods}`)

const cash = await call({
  customer_id: customerId, kind: 'lent_cash',
  note: 'Cash for his shop rent', principal: 500000,
  opened_at: new Date().toISOString().slice(0, 10), account_id: accountId
})
check('cash can be lent', cash.data?.receivable_id > 0)
const balAfterCash = await win.evaluate(async (id) => (await window.api.accounts.list()).data.find((a) => a.id === id).current_balance, accountId)
console.log(`  drawer: ${balBefore} → ${balAfterCash}`)
check('lent cash leaves the drawer', balAfterCash === balBefore - 500000, `${balAfterCash} != ${balBefore - 500000}`)

const refused = await call({
  customer_id: customerId, kind: 'lent_cash', note: 'no account given',
  principal: 100, opened_at: new Date().toISOString().slice(0, 10)
})
check('lending cash from nowhere is refused', refused.ok === false, JSON.stringify(refused).slice(0, 90))
const noReason = await call({
  customer_id: customerId, kind: 'lent_goods', note: '   ',
  principal: 100, opened_at: new Date().toISOString().slice(0, 10)
})
check('a debt with no reason is refused', noReason.ok === false)

/* ------------------------------------------------- it shows on screen ---- */
await win.locator('.rail-item', { hasText: 'Credit' }).first().click()
await win.waitForTimeout(1400)
const body = await win.locator('body').innerText()
check('the lent fan shows on the Credit screen', body.includes('Pedestal fan'))
check('the Lend button is offered to the owner', await win.locator('button', { hasText: 'Lend / Old Debt' }).isVisible())

await app.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail === 0 ? 0 : 1)
