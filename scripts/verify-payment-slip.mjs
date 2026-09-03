/** A part payment must produce a slip stating total, paid, and what is left. */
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
await win.waitForTimeout(1400)

const before = await win.locator('.plan-card').first().innerText()
console.log('Before:', before.replace(/\n/g, ' | ').slice(0, 120))

await win.locator('.plan-card').first().locator('button', { hasText: 'Collect' }).click()
await win.waitForTimeout(700)
// Pay part of what is asked.
await win.locator('#amt').fill('500')
await win.waitForTimeout(300)
await win.locator('.modal .btn-confirm').click()
await win.waitForTimeout(1800)

const shown = await win.locator('.paper .receipt').isVisible()
console.log('Slip previewed after payment:', shown)
if (shown) {
  console.log('Slip:', (await win.locator('.paper .receipt').innerText()).replace(/\n/g, ' | '))
  await win.locator('.paper .receipt').screenshot({ path: join(ROOT, 'scripts', 'shots', '46-payment-slip.png') })
}
await app.close()
