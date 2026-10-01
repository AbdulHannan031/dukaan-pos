/**
 * Proves three things about the reports:
 *   1. A return is counted on the day it came back, not on the day the goods
 *      were sold.
 *   2. Mobile sets and other items can be read entirely apart.
 *   3. A handset records the price it actually went out at.
 *
 * Expected figures are computed straight from the database first, then the app
 * is asked the same questions, so the report is checked against the data rather
 * than against itself.
 */
import { _electron as electron } from 'playwright'
import { DatabaseSync } from 'node:sqlite'
import { homedir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const DB = join(homedir(), 'Library', 'Application Support', 'Dukaan POS', 'data', 'dukaan.db')

let pass = 0, fail = 0
const check = (name, ok, detail = '') => {
  if (ok) { pass++; console.log(`  ok   ${name}`) }
  else { fail++; console.log(`  FAIL ${name}${detail ? ` — ${detail}` : ''}`) }
}

/* ---------------------------------------------- what the data itself says */
const db = new DatabaseSync(DB, { readOnly: true })
const ret = db.prepare(
  `SELECT date(r.at,'localtime') AS return_day, date(i.at,'localtime') AS sale_day,
          r.refund_amount
     FROM returns r JOIN invoices i ON i.id = r.invoice_id LIMIT 1`
).get()
if (!ret) { console.log('No returns in the database; nothing to prove.'); process.exit(0) }

const linesOn = (day) => Number(db.prepare(
  `SELECT COALESCE(SUM(it.line_total),0) AS n FROM invoice_items it JOIN invoices i ON i.id=it.invoice_id
    WHERE i.status='final' AND date(i.at,'localtime') = ?`
).get(day).n)
const refundsOn = (day) => Number(db.prepare(
  `SELECT COALESCE(SUM(refund_amount),0) AS n FROM returns WHERE date(at,'localtime') = ?`
).get(day).n)

const expect = {
  saleDay: ret.sale_day,
  returnDay: ret.return_day,
  saleDaySales: linesOn(ret.sale_day) - refundsOn(ret.sale_day),
  returnDaySales: linesOn(ret.return_day) - refundsOn(ret.return_day)
}
const mobileAllTime = Number(db.prepare(
  `SELECT COALESCE(SUM(it.line_total),0) AS n FROM invoice_items it JOIN invoices i ON i.id=it.invoice_id
    WHERE i.status='final' AND it.handset_unit_id IS NOT NULL`
).get().n)
db.close()

console.log(`\nThe data: sold on ${expect.saleDay}, returned on ${expect.returnDay}, refund ${ret.refund_amount}`)

/* ------------------------------------------------- what the app reports */
const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE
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

const ask = (channel, payload) => win.evaluate(
  async ([c, p]) => (await window.api.report[c](p)).data, [channel, payload]
)

console.log('\nA return lands on the day it came back')
const range = { from: expect.returnDay < expect.saleDay ? expect.returnDay : expect.saleDay,
                to: expect.returnDay > expect.saleDay ? expect.returnDay : expect.saleDay }
const periods = await ask('byPeriod', { ...range, group: 'day' })
const onSaleDay = periods.find((p) => p.period === expect.saleDay)
const onReturnDay = periods.find((p) => p.period === expect.returnDay)
console.log(`  app says: ${expect.saleDay} = ${onSaleDay?.sales}, ${expect.returnDay} = ${onReturnDay?.sales}`)
check('the selling day keeps what it sold', onSaleDay?.sales === expect.saleDaySales,
  `${onSaleDay?.sales} != ${expect.saleDaySales}`)
check('the return day carries the refund', onReturnDay?.sales === expect.returnDaySales,
  `${onReturnDay?.sales} != ${expect.returnDaySales}`)

console.log('\nMobile and other read apart')
const wide = { from: '2000-01-01', to: new Date().toISOString().slice(0, 10) }
const [all, mob, oth] = await Promise.all([
  ask('byPeriod', { ...wide, group: 'month', dept: 'all' }),
  ask('byPeriod', { ...wide, group: 'month', dept: 'mobile' }),
  ask('byPeriod', { ...wide, group: 'month', dept: 'other' })
])
const sum = (rows) => rows.reduce((n, r) => n + r.sales, 0)
console.log(`  all ${sum(all)} = mobile ${sum(mob)} + other ${sum(oth)}`)
check('the two halves add back up to everything', sum(mob) + sum(oth) === sum(all),
  `${sum(mob)} + ${sum(oth)} != ${sum(all)}`)
check('the mobile half matches the handset lines in the data', sum(mob) === mobileAllTime,
  `${sum(mob)} != ${mobileAllTime}`)
check('asking for other items returns no handsets', sum(oth) === sum(all) - mobileAllTime)

const sets = await ask('mobile', wide)
console.log(`  mobile report lists ${sets.length} sets`)
check('every set lists an IMEI', sets.every((s) => s.imei && s.imei.length > 5))
check('every set lists what it sold for', sets.every((s) => typeof s.sold_for === 'number'))
check('the listed sets add up to the mobile total',
  sets.reduce((n, s) => n + s.sold_for, 0) === mobileAllTime,
  `${sets.reduce((n, s) => n + s.sold_for, 0)} != ${mobileAllTime}`)

console.log('\nA sold handset records its price')
const sold = sets.filter((s) => s.status !== 'in_stock')
check('sold sets are not recorded at zero', sold.length === 0 || sold.every((s) => s.sold_for > 0),
  `${sold.filter((s) => s.sold_for <= 0).length} of ${sold.length} at zero`)

await app.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail === 0 ? 0 : 1)
