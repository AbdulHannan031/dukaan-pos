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
await win.locator('.card .row').first().click()
await win.waitForTimeout(1100)
await win.evaluate(() => {
  const b = [...document.querySelectorAll('.modal .actions button')].find((x) => x.textContent?.includes('Print Schedule'))
  b?.click()
})
await win.waitForTimeout(900)
const paper = win.locator('.paper .receipt')
if (await paper.isVisible()) {
  const struck = await win.locator('.paper .rc-struck').count()
  console.log('Paid instalments ruled through:', struck)
  console.log('Slip:', (await paper.innerText()).split('\n').slice(-14).join(' | '))
  await paper.screenshot({ path: join(ROOT, 'scripts', 'shots', '41-schedule-paid.png') })
} else {
  console.log('Preview did not open')
}
await app.close()
