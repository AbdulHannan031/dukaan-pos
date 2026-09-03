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
await win.waitForTimeout(1000)
await win.locator('.product-card:not(.is-out)').nth(5).click()
await win.waitForTimeout(500)
console.log('Bill line:', (await win.locator('.bill-line').first().innerText()).replace(/\n/g, ' | '))
// Now type a price under the floor and confirm the label turns red.
const min = await win.locator('.line-min').first().innerText()
console.log('Floor label:', min)
await win.screenshot({ path: join(ROOT, 'scripts', 'shots', '28-line-min.png') })
await app.close()
