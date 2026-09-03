/** Every print should show the paper first, at real width. */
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

// 1. A sale, then the receipt preview.
await win.locator('.rail-item', { hasText: 'New Sale' }).first().click()
await win.waitForTimeout(900)
await win.locator('.product-card:not(.is-out)').nth(7).click()
await win.waitForTimeout(300)
await win.locator('button', { hasText: 'Take Payment' }).first().click()
await win.waitForTimeout(600)
await win.locator('.modal .btn-confirm').click()
await win.waitForTimeout(1500)
await win.locator('button', { hasText: 'Print Receipt' }).click()
await win.waitForTimeout(900)
const hasPaper = await win.locator('.paper .receipt').isVisible()
const actions = await win.locator('.scrim.on-top .actions button').allInnerTexts()
console.log(`Receipt preview shown: ${hasPaper} · buttons: ${actions.join(' / ')}`)
await win.screenshot({ path: join(ROOT, 'scripts', 'shots', '33-receipt-preview.png') })
await win.locator('.scrim.on-top .btn-ghost').click()
await win.waitForTimeout(500)
console.log('Cancel closed it without printing:', !(await win.locator('.paper').isVisible()))

// 2. The instalment schedule preview.
await win.locator('.rail-item', { hasText: 'Installments' }).first().click()
await win.waitForTimeout(1300)
if (await win.locator('.card .row').count()) {
  await win.locator('.card .row').first().click()
  await win.waitForTimeout(1000)
  await win.evaluate(() => {
    const b = [...document.querySelectorAll('.modal .actions button')].find((x) =>
      x.textContent?.includes('Print Schedule')
    )
    b?.click()
  })
  await win.waitForTimeout(800)
  console.log('Schedule preview shown:', await win.locator('.paper .receipt').isVisible())
  await win.screenshot({ path: join(ROOT, 'scripts', 'shots', '34-schedule-preview.png') })
}
await app.close()
