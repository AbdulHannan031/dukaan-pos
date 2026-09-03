/** Sells a phone on instalments and checks the plan that lands in the database. */
import { _electron as electron } from 'playwright'
import { DatabaseSync } from 'node:sqlite'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { homedir } from 'node:os'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const DB = join(homedir(), 'Library', 'Application Support', 'Dukaan POS', 'data', 'dukaan.db')
const env = { ...process.env }
delete env.ELECTRON_RUN_AS_NODE

const app = await electron.launch({ args: [ROOT], env, timeout: 30000 })
const win = await app.firstWindow()
await win.waitForLoadState('domcontentloaded')
await win.waitForTimeout(2200)
await win.getByText('Hannan', { exact: false }).first().click()
for (const d of '1234') {
  await win.locator('.numpad button', { hasText: new RegExp(`^${d}$`) }).first().click()
  await win.waitForTimeout(80)
}
await win.waitForTimeout(1200)

await win.locator('.rail-item', { hasText: 'New Sale' }).first().click()
await win.waitForTimeout(900)
await win.locator('.scan-input').first().fill('Samsung')
await win.waitForTimeout(700)
await win.locator('.product-card.is-handset').first().click()
await win.waitForTimeout(500)

// Attach a customer — a plan is credit, so one is required.
await win.locator('.customer-strip').click()
await win.waitForTimeout(600)
await win.locator('.scrim .row').first().click()
await win.waitForTimeout(600)

await win.screenshot({ path: join(ROOT, 'scripts', 'shots', '29a-before-pay.png') })
console.log('Before pay:', (await win.innerText('body')).slice(0, 160).replace(/\n/g, ' | '))
await win.locator('button', { hasText: 'Take Payment' }).first().click()
await win.waitForTimeout(900)
await win.screenshot({ path: join(ROOT, 'scripts', 'shots', '29b-pay-modal.png') })
console.log('Pay options:', await win.locator('.pay-option').allInnerTexts())
await win.locator('.pay-option', { hasText: 'Installments' }).click()
await win.waitForTimeout(400)

await win.locator('#adv').fill('10000')
await win.locator('#mon').fill('6')
await win.locator('#int').fill('3000')
await win.waitForTimeout(600)

const summary = await win.locator('.modal .dt').innerText()
console.log('Terms:', summary.replace(/\n/g, ' | '))
console.log('Monthly:', (await win.locator('.modal .total-row').last().innerText()).replace(/\n/g, ' '))
await win.screenshot({ path: join(ROOT, 'scripts', 'shots', '29-installment.png') })

await win.locator('.modal .btn-confirm').click()
await win.waitForTimeout(1800)

const db = new DatabaseSync(DB)
const r = db.prepare("SELECT * FROM receivables ORDER BY id DESC LIMIT 1").get()
const plan = db.prepare('SELECT * FROM repayment_plans WHERE receivable_id = ?').get(r.id)
const dues = db.prepare('SELECT seq, due_date, amount FROM repayment_dues WHERE plan_id = ? ORDER BY seq').all(plan?.id ?? 0)
const unit = db.prepare("SELECT model, status FROM handset_units WHERE receivable_id = ?").get(r.id)
db.close()

const m = (p) => 'Rs ' + (p / 100).toLocaleString('en-PK')
console.log(`Receivable: financed ${m(r.principal)} + interest ${m(r.markup)} = ${m(r.total_due)} · mode ${r.mode}`)
console.log(`Plan: ${plan?.months} months, monthly ${m(plan?.monthly_amount)}, advance ${m(plan?.down_payment)}`)
console.log('Dues:', dues.map((d) => `${d.seq}:${d.due_date} ${m(d.amount)}`).join('  '))
console.log('Dues add up to total_due:', dues.reduce((s, d) => s + d.amount, 0) === r.total_due)
console.log('Handset:', unit ? `${unit.model} → ${unit.status}` : 'not linked')
await app.close()
