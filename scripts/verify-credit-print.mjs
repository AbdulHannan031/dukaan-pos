/** The bill and the plan must be printable from the debt itself. */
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
const rows = await win.locator('.card .row').count()
console.log('Scheduled plans listed:', rows)
if (rows === 0) { console.log('No plan to open'); await app.close(); process.exit(0) }

await win.locator('.card .row').first().click()
await win.waitForTimeout(1200)
const buttons = await win.locator('.modal .actions button').allInnerTexts()
console.log('Actions on the debt:', buttons.join(' | '))

// Render the schedule without sending it to a printer.
await win.evaluate(() => {
  const btns = [...document.querySelectorAll('.modal .actions button')]
  const b = btns.find((x) => x.textContent?.includes('Print Schedule'))
  b?.click()
})
await win.waitForTimeout(400)
const area = win.locator('.print-area')
if (await area.count()) {
  await win.evaluate(() => {
    const n = document.querySelector('.print-area')
    if (n) { n.style.display = 'block'; n.style.position = 'fixed'; n.style.top = '0'; n.style.left = '0'; n.style.zIndex = '9999'; n.style.background = '#fff' }
  })
  await win.waitForTimeout(300)
  console.log('Schedule slip:', (await area.innerText()).split('\n').slice(0, 12).join(' | '))
  await area.screenshot({ path: join(ROOT, 'scripts', 'shots', '32-schedule-slip.png') })
} else {
  console.log('Schedule did not render')
}
await app.close()
