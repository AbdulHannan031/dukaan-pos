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
await win.locator('.rail-item', { hasText: 'Items' }).first().click()
await win.waitForTimeout(1200)
await win.locator('.row button', { hasText: 'Label' }).first().click()
await win.waitForTimeout(1000)
const modal = win.locator('.scrim.on-top .modal')
console.log('Dialogs open:', await win.locator('.scrim').count(), '(1 = preview is in the same modal)')
console.log('Buttons:', (await modal.locator('.actions button').allInnerTexts()).join(' / '))
console.log('Preview inside modal:', await modal.locator('.label-preview .label-sticker').isVisible())
await modal.screenshot({ path: join(ROOT, 'scripts', 'shots', '40-label-dialog.png') })
await app.close()
