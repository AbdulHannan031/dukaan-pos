/** A credit sale should record what it was for, and show it on the Credit screen. */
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
await win.locator('.product-card:not(.is-out)').nth(6).click()
await win.waitForTimeout(400)
await win.locator('.customer-strip').click()
await win.waitForTimeout(600)
await win.locator('.scrim .row').first().click()
await win.waitForTimeout(600)
await win.locator('button', { hasText: 'Take Payment' }).first().click()
await win.waitForTimeout(700)
await win.locator('.pay-option', { hasText: 'Credit' }).click()
await win.waitForTimeout(500)
await win.locator('#cnote').fill('Charger for his shop, paying after Eid')
await win.waitForTimeout(300)
await win.locator('.modal .btn-confirm').click()
await win.waitForTimeout(1800)

const db = new DatabaseSync(DB)
const r = db.prepare('SELECT note, origin_invoice_id FROM receivables ORDER BY id DESC LIMIT 1').get()
const items = db
  .prepare("SELECT group_concat(name_snapshot || ' ×' || qty, ', ') AS i FROM invoice_items WHERE invoice_id = ?")
  .get(r.origin_invoice_id)
db.close()
console.log('Note stored :', r.note)
console.log('Items on it :', items.i)

await win.locator('.rail-item', { hasText: 'Credit' }).first().click()
await win.waitForTimeout(1200)
const list = await win.locator('.card').last().innerText()
console.log('Shown in list:', list.includes('Charger for his shop'))
await win.screenshot({ path: join(ROOT, 'scripts', 'shots', '30-credit-detail.png') })
await app.close()
