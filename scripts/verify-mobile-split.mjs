/**
 * Three changes, checked in the running app:
 *   1. Handset takings are counted apart from the rest of the counter.
 *   2. A handset already in stock can be corrected.
 *   3. Items can be filtered to what is available and what has run out.
 */
import { _electron as electron } from 'playwright'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const env = { ...process.env }
delete env.ELECTRON_RUN_AS_NODE

let pass = 0
let fail = 0
const check = (name, ok, detail = '') => {
  if (ok) {
    pass++
    console.log(`  ok   ${name}`)
  } else {
    fail++
    console.log(`  FAIL ${name}${detail ? ` — ${detail}` : ''}`)
  }
}

const app = await electron.launch({ args: [ROOT], env, timeout: 30000 })
const win = await app.firstWindow()
await win.waitForLoadState('domcontentloaded')
await win.waitForTimeout(2200)
await win.getByText('Hannan', { exact: false }).first().click()
for (const d of '1234') {
  await win.locator('.numpad button', { hasText: new RegExp(`^${d}$`) }).first().click()
  await win.waitForTimeout(80)
}
await win.waitForTimeout(1600)

/* ------------------------------------------------- 1. the split, on the data */
console.log('\nHandsets counted apart')
const t = await win.evaluate(async () => (await window.api.sales.today()).data)
console.log(`  today: sales ${t.sales}, of which mobile ${t.mobile_sales} · profit ${t.profit}, of which mobile ${t.mobile_profit}`)
check('shop sales and mobile sales add up to the total', t.shop_sales + t.mobile_sales === t.sales,
  `${t.shop_sales} + ${t.mobile_sales} != ${t.sales}`)
check('shop profit and mobile profit add up to the total', t.shop_profit + t.mobile_profit === t.profit,
  `${t.shop_profit} + ${t.mobile_profit} != ${t.profit}`)
check('a handset count is reported', typeof t.mobile_count === 'number')

const pnl = await win.evaluate(async () => {
  const to = new Date().toISOString().slice(0, 10)
  return (await window.api.report.pnl({ from: '2000-01-01', to })).data
})
check('the P&L splits goods into mobile and other',
  pnl.mobile_margin + pnl.other_margin === pnl.goods_margin,
  `${pnl.mobile_margin} + ${pnl.other_margin} != ${pnl.goods_margin}`)
check('the bottom line still counts handsets',
  pnl.booked_profit === pnl.goods_margin + pnl.service_margin - pnl.expenses - pnl.salaries)
console.log(`  all time: goods ${pnl.goods_margin} = mobile ${pnl.mobile_margin} + other ${pnl.other_margin}`)
check('handsets actually earned something to split off', pnl.mobile_margin !== 0,
  'no handset sales in the data, so the split is untested')
check('other items earned something too', pnl.other_margin !== 0)

/* ------------------------------------------------------- the dashboard tiles */
console.log('\nDashboard')
await win.locator('.rail-item', { hasText: 'Dashboard' }).first().click()
await win.waitForTimeout(1200)
const kpis = await win.locator('.kpi-label').allTextContents()
console.log(`  tiles: ${kpis.join(' | ')}`)
check('a Mobile Sets tile exists', kpis.includes('Mobile Sets'))
check('profit is labelled as the shop\'s', kpis.includes('Shop Profit'))
check('the profit tile says handsets are excluded',
  (await win.locator('.kpi-note').allTextContents()).some((n) => n.includes('without mobile sets')))

/* --------------------------------------------------------- 3. items filters */
console.log('\nItems filters')
await win.locator('.rail-item', { hasText: 'Items' }).first().click()
await win.waitForTimeout(1400)
const chips = await win.locator('.chip-row .chip').allTextContents()
console.log(`  filters: ${chips.map((c) => c.trim()).join(' | ')}`)
check('all three filters are offered',
  chips.some((c) => c.includes('All items')) && chips.some((c) => c.includes('Available')) &&
  chips.some((c) => c.includes('Out of stock')))

const allRows = await win.locator('.card .row').count()
await win.locator('.chip', { hasText: 'Out of stock' }).first().click()
await win.waitForTimeout(700)
const outRows = await win.locator('.card .row').count()
const outPills = await win.locator('.card .row .pill.bad', { hasText: 'Out of stock' }).count()
console.log(`  all ${allRows} rows → out of stock ${outRows} rows, ${outPills} carrying the pill`)
check('the out of stock filter narrows the list', outRows <= allRows)
check('every row shown has actually run out', outRows === outPills, `${outRows} rows but ${outPills} pills`)

await win.locator('.chip', { hasText: 'Available' }).first().click()
await win.waitForTimeout(700)
const inPills = await win.locator('.card .row .pill.bad', { hasText: 'Out of stock' }).count()
check('the available filter hides everything that has run out', inPills === 0, `${inPills} still shown`)

await win.locator('.chip', { hasText: 'All items' }).first().click()
await win.waitForTimeout(700)
check('all items comes back', (await win.locator('.card .row').count()) === allRows)

/* -------------------------------------------------------- 2. editing a set */
console.log('\nEditing a handset in stock')
await win.locator('.rail-item', { hasText: 'Mobile Sets' }).first().click()
await win.waitForTimeout(1400)
const before = await win.locator('.card .row').count()
const editable = win.locator('.card .row', { has: win.locator('button', { hasText: 'Edit' }) }).first()
check('an in-stock set offers Edit', (await editable.count()) > 0)

const originalModel = (await editable.locator('span', { hasText: /./ }).first().innerText()).split('\n')[0]
await editable.locator('button', { hasText: 'Edit' }).click()
await win.waitForTimeout(900)
check('the form says it is editing', await win.getByText('Edit Handset').isVisible())

const modelBox = win.locator('.modal input').first()
const prefilled = await modelBox.inputValue()
check('the form arrives filled in', prefilled.length > 0, `got "${prefilled}"`)

await modelBox.fill('EDITED BY TEST')
await win.locator('.modal button', { hasText: 'Save' }).first().click()
await win.waitForTimeout(1400)

const after = await win.locator('.card .row').count()
check('the change is saved', await win.getByText('EDITED BY TEST').first().isVisible())
check('no second set was created', after === before, `${before} → ${after}`)

// Put the model back so the seeded data is left as it was found.
const again = win.locator('.card .row', { hasText: 'EDITED BY TEST' }).first()
await again.locator('button', { hasText: 'Edit' }).click()
await win.waitForTimeout(800)
await win.locator('.modal input').first().fill(prefilled)
await win.locator('.modal button', { hasText: 'Save' }).first().click()
await win.waitForTimeout(1200)
check('restored', !(await win.getByText('EDITED BY TEST').first().isVisible().catch(() => false)))
console.log(`  model was "${originalModel.slice(0, 40)}", restored to "${prefilled}"`)

await app.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail === 0 ? 0 : 1)
