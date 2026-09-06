/**
 * Takes the real receipt out of the running app and renders it at the exact dot
 * width of an 80 mm thermal head, ready to be sent as an ESC/POS raster.
 *
 * 576 dots is the printable width of every 80 mm printer at 203 dpi. Rendering
 * to that grid rather than to a page size means the driver, and its opinions
 * about paper, are out of the picture entirely.
 */
import { _electron as electron, chromium } from 'playwright'
import { readFileSync, writeFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const src = readFileSync(join(ROOT, 'src', 'renderer', 'src', 'lib', 'print.ts'), 'utf8')
const PRINT_CSS = src.slice(
  src.indexOf('export const PRINT_CSS = `') + 'export const PRINT_CSS = `'.length,
  src.indexOf('`\n\n/**')
)

const DOTS = 576               // printable dots on an 80 mm head
const MM = 72                  // the millimetres those dots cover
const CSS_PX = (MM / 25.4) * 96
const SCALE = DOTS / CSS_PX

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
await win.waitForTimeout(1400)
await win.locator('.rail-item', { hasText: 'Installments' }).first().click()
await win.waitForTimeout(1400)
await win.locator('button', { hasText: 'Slip' }).first().click()
await win.waitForTimeout(1200)

const body = await win.evaluate(() => {
  const root = document.querySelector('.print-area')
  const clone = root.cloneNode(true)
  const sources = root.querySelectorAll('canvas')
  clone.querySelectorAll('canvas').forEach((c, i) => {
    const img = document.createElement('img')
    img.src = sources[i].toDataURL('image/png')
    const st = c.getAttribute('style')
    if (st) img.setAttribute('style', st)
    c.replaceWith(img)
  })
  return clone.outerHTML
})
await app.close()

// The head starts at its first printable dot, so an ESC/POS slip needs no left
// offset at all. The whole calibration problem simply does not exist here.
const doc = `<!doctype html><html><head><meta charset="utf-8"><style>${PRINT_CSS}
  html, body { width: ${MM}mm; margin: 0; padding: 0; background: #fff; }
  .receipt { width: ${MM}mm !important; margin: 0 !important; }
</style></head><body>${body}</body></html>`

const browser = await chromium.launch()
const page = await browser.newPage({
  viewport: { width: Math.round(CSS_PX), height: 800 },
  deviceScaleFactor: SCALE
})
await page.setContent(doc)
await page.waitForTimeout(500)
const out = join(ROOT, 'scripts', 'shots', 'escpos-slip.png')
const box = await page.evaluate(() => {
  const el = document.querySelector('.receipt')
  return { scrollW: el.scrollWidth, clientW: el.clientWidth, bodyScrollW: document.body.scrollWidth }
})
console.log('overflow check:', JSON.stringify(box))
await page.locator('.receipt').screenshot({ path: out })
await browser.close()
writeFileSync(join(ROOT, 'scripts', 'shots', 'escpos-slip.html'), doc)
console.log(`rendered ${out} at ${DOTS} dots wide`)
