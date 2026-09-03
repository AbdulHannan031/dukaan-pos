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
await win.waitForTimeout(900)
await win.locator('.product-card:not(.is-out)').nth(6).click()
await win.waitForTimeout(400)
await win.locator('button', { hasText: 'Take Payment' }).first().click()
await win.waitForTimeout(700)
await win.locator('.pay-option', { hasText: 'Credit' }).click()
await win.waitForTimeout(500)
// Open the picker from inside the payment modal.
await win.locator('button', { hasText: 'Pick a customer' }).click()
await win.waitForTimeout(800)
const scrims = await win.locator('.scrim').count()
const top = await win.locator('.scrim.on-top').isVisible()
// Is the picker's search box actually reachable, or buried?
const reachable = await win.locator('.scrim.on-top input').first().isVisible()
console.log(`Dialogs open: ${scrims} · picker layered on top: ${top} · its input reachable: ${reachable}`)
await win.locator('.scrim.on-top input').first().fill('Ahmed')
await win.waitForTimeout(700)
await win.screenshot({ path: join(ROOT, 'scripts', 'shots', '31-picker-over-pay.png') })
const rows = await win.locator('.scrim.on-top .row').count()
console.log('Customer rows shown in the picker:', rows)
await app.close()
