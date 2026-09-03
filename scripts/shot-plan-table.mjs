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
await win.locator('.plan-card').first().click()
await win.waitForTimeout(1000)
const tbl = win.locator('.modal .dt').nth(1)
console.log('Header:', (await tbl.locator('thead').innerText()).replace(/\n/g, ' | '))
for (const row of await tbl.locator('tbody tr').allInnerTexts()) {
  console.log('  ', row.replace(/\n/g, ' | '))
}
await win.locator('.modal').first().screenshot({ path: join(ROOT, 'scripts', 'shots', '45-plan-record.png') })
await app.close()
