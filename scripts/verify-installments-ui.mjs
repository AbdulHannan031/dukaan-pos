import { _electron as electron } from 'playwright'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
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
await win.locator('.rail-item', { hasText: 'Installments' }).first().click()
await win.waitForTimeout(1500)
console.log('Default tab:', await win.locator('.chip.on').first().innerText())

// Clicking the row opens the month-by-month record.
await win.locator('.plan-card').first().click()
await win.waitForTimeout(1000)
const modal = win.locator('.modal').first()
const heads = await modal.locator('.card-head h2').allInnerTexts()
console.log('Detail sections:', heads.join(' / '))
const monthRows = await modal.locator('.dt tbody tr').count()
console.log('Rows in the record:', monthRows)
console.log('Statuses:', (await modal.locator('.dt .pill').allInnerTexts()).join(', ') || 'none')
await win.screenshot({ path: join(ROOT, 'scripts', 'shots', '43-plan-detail.png') })

// The slip must preview, not print straight away.
await modal.locator('button', { hasText: 'Print Slip' }).click()
await win.waitForTimeout(1000)
console.log('Slip preview shown:', await win.locator('.paper .receipt').isVisible())
await win.screenshot({ path: join(ROOT, 'scripts', 'shots', '44-slip-preview.png') })
await app.close()
