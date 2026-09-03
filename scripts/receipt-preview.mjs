/** Renders the receipt at true 80 mm width so the layout can be checked. */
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

await win.locator('.rail-item', { hasText: 'New Sale' }).first().click()
await win.waitForTimeout(800)
// A mixed bill: a negotiated item, a couple of accessories.
for (const n of [1, 2, 3]) {
  await win.locator('.product-card').nth(n).click()
  await win.waitForTimeout(200)
}
await win.locator('.price-input').first().fill('900')
await win.locator('.price-input').first().press('Enter')
await win.waitForTimeout(400)
await win.locator('button', { hasText: 'Take Payment' }).first().click()
await win.waitForTimeout(500)
const chips = win.locator('.chip')
await chips.nth((await chips.count()) - 1).click()
await win.waitForTimeout(300)
await win.locator('button', { hasText: 'Done' }).first().click()
await win.waitForTimeout(1600)

const el = win.locator('.print-area.receipt')
await el.waitFor({ state: 'attached', timeout: 8000 })
await win.evaluate(() => {
  const n = document.querySelector('.print-area')
  if (n) {
    n.style.display = 'block'
    n.style.position = 'fixed'
    n.style.top = '0'
    n.style.left = '0'
    n.style.zIndex = '9999'
    n.style.background = '#fff'
  }
})
await win.waitForTimeout(600)
await el.screenshot({ path: join(ROOT, 'scripts', 'shots', '20-receipt.png') })
console.log('Wrote scripts/shots/20-receipt.png')
await app.close()
