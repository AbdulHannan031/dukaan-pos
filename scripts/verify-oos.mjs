/** An out-of-stock item must be refused on the bill — by tap and by scan. */
import { _electron as electron } from 'playwright'
import { DatabaseSync } from 'node:sqlite'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { homedir } from 'node:os'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const DB = join(homedir(), 'Library', 'Application Support', 'Dukaan POS', 'data', 'dukaan.db')

const db = new DatabaseSync(DB)
const oos = db
  .prepare("SELECT p.name, b.barcode FROM products p JOIN product_barcodes b ON b.product_id=p.id WHERE p.qty <= 0 LIMIT 1")
  .get()
db.close()
if (!oos) { console.log('No out-of-stock product to test with'); process.exit(0) }
console.log('Testing with:', oos.name, '/', oos.barcode)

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
await win.waitForTimeout(1000)

// By tapping the card.
await win.locator('.scan-input').first().fill(oos.name)
await win.waitForTimeout(800)
const card = win.locator('.product-card').first()
console.log('Card marked unavailable:', (await card.getAttribute('class')).includes('is-out'))
await card.click()
await win.waitForTimeout(700)
const t1 = (await win.innerText('body')).toLowerCase()
console.log('Dialog shown on tap   :', t1.includes('out of stock') && t1.includes('cannot be added'))
await win.screenshot({ path: join(ROOT, 'scripts', 'shots', '26-out-of-stock.png') })
await win.locator('.modal .btn-confirm').click()
await win.waitForTimeout(500)
console.log('Bill still empty      :', (await win.innerText('body')).includes('No items yet'))

// By scanning the barcode.
await win.locator('.scan-input').first().fill(oos.barcode)
await win.locator('.scan-input').first().press('Enter')
await win.waitForTimeout(900)
const t2 = (await win.innerText('body')).toLowerCase()
console.log('Dialog shown on scan  :', t2.includes('out of stock') && t2.includes('cannot be added'))
await app.close()
