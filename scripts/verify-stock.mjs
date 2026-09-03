/** Checks the stock edit path end to end, including the negative guard. */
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
await win.locator('.rail-item', { hasText: 'Items' }).first().click()
await win.waitForTimeout(1400)

console.log('KPI:', (await win.locator('.kpi-grid').innerText()).replace(/\n/g, ' | '))

// Edit the first item and change its stock.
await win.locator('.row button', { hasText: 'Edit' }).first().click()
await win.waitForTimeout(600)
const name = await win.locator('#pn').inputValue()
const before = await win.locator('#qt').inputValue()
await win.locator('#qt').fill(String(Number(before) + 7))
await win.locator('.modal .btn-confirm').click()
await win.waitForTimeout(1200)

const db = new DatabaseSync(DB)
const row = db.prepare('SELECT qty FROM products WHERE name = ?').get(name)
const move = db
  .prepare("SELECT qty_delta, reason FROM stock_movements WHERE type='adjust' ORDER BY id DESC LIMIT 1")
  .get()
db.close()

console.log(`Stock: ${before} -> ${row.qty} (expected ${Number(before) + 7})`)
console.log(`Movement recorded: ${move?.qty_delta} — ${move?.reason}`)

// A negative quantity must be impossible to type.
await win.locator('.row button', { hasText: 'Edit' }).first().click()
await win.waitForTimeout(500)
await win.locator('#qt').fill('-5')
const typed = await win.locator('#qt').inputValue()
console.log(`Typing "-5" gives: "${typed}" (must not be negative)`)
await win.locator('.modal .btn-ghost').click()

await win.waitForTimeout(400)
await win.screenshot({ path: join(ROOT, 'scripts', 'shots', '25-items-final.png') })
await app.close()
