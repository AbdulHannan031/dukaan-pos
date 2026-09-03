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
console.log('KPIs:', (await win.locator('.kpi-grid').innerText()).replace(/\n/g, ' | '))
console.log('Tabs:', (await win.locator('.chip-row').first().innerText()).replace(/\n/g, ' '))
// Switch to "All running" so there is something to act on.
await win.locator('.chip', { hasText: 'All running' }).click()
await win.waitForTimeout(700)
const cards = await win.locator('.plan-card').count()
console.log('Plan rows:', cards)
if (cards) {
  console.log('First row:', (await win.locator('.plan-card').first().innerText()).replace(/\n/g, ' | '))
  await win.locator('.plan-card').first().locator('button', { hasText: 'Collect' }).click()
  await win.waitForTimeout(700)
  console.log('Collect dialog:', (await win.locator('.modal').innerText()).split('\n').slice(0, 6).join(' | '))
}
await win.screenshot({ path: join(ROOT, 'scripts', 'shots', '42-installments.png') })
await app.close()
