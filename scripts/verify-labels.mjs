/** Roll prints one per page; a sheet lays out a grid and can start part-way. */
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
await win.waitForTimeout(800)

// Roll: 3 labels, each its own page.
await win.locator('#cp').fill('3')
await win.waitForTimeout(300)
await win.locator('button', { hasText: 'Preview & Print' }).click()
await win.waitForTimeout(900)
console.log('Roll — stickers in the job:', await win.locator('.print-area > .label-sticker').count())
const diag = await win.evaluate(() => {
  const e = document.querySelector('.paper .label-sticker')
  if (!e) return null
  const kids = [...e.children].map((c) => ({
    cls: c.className || c.tagName,
    h: Math.round(c.getBoundingClientRect().height)
  }))
  const cs = getComputedStyle(e)
  const nonBarcode = [...e.children]
    .filter((c) => c.tagName !== 'CANVAS')
    .reduce((s, c) => s + c.getBoundingClientRect().height, 0)
  const gap = parseFloat(cs.rowGap || '0') * ([...e.children].length - 1)
  const pad = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom)
  return {
    box: Math.round(e.clientHeight),
    content: Math.round(e.scrollHeight),
    nonBarcode: Math.round(nonBarcode),
    gapsPad: Math.round(gap + pad),
    kids
  }
})
console.log('Roll — sticker box', diag.box, 'content', diag.content, 'nonBarcode', diag.nonBarcode, 'gapsPad', diag.gapsPad)
console.log('Roll — children:', diag.kids.map((k) => `${k.cls}=${k.h}`).join(' '))
console.log('Roll — label shows:', (await win.locator('.paper .label-sticker').first().innerText()).replace(/\n/g, ' | '))
await win.locator('.paper').screenshot({ path: join(ROOT, 'scripts', 'shots', '38-labels-roll.png') })
await win.locator('.paper').locator('xpath=ancestor::div[contains(@class,"modal")]').locator('.btn-ghost').first().click()
await win.waitForTimeout(500)

// Sheet: 24-up A4, 10 labels, starting at cell 5.
await win.locator('.chip', { hasText: 'Sheet' }).click()
await win.waitForTimeout(400)
await win.locator('#cp').fill('10')
await win.locator('#sa').fill('5')
await win.waitForTimeout(400)
await win.locator('button', { hasText: 'Preview & Print' }).click()
await win.waitForTimeout(1200)
const pages = await win.locator('.print-area .label-page').count()
const cells = await win.locator('.print-area .label-page .label-sticker').count()
const filled = await win.locator('.print-area .label-page .label-sticker .ls-price').count()
console.log(`Sheet — pages: ${pages}, cells: ${cells}, printed labels: ${filled} (4 skipped, 10 wanted)`)
await win.locator('.paper').screenshot({ path: join(ROOT, 'scripts', 'shots', '39-labels-sheet.png') })
await app.close()
