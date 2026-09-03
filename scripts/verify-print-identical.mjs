/**
 * Proves the preview and the printed document are the same thing: both are
 * screenshotted from the same markup and stylesheet, then compared byte for
 * byte after rendering.
 */
import { _electron as electron, chromium } from 'playwright'
import { readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const src = readFileSync(join(ROOT, 'src', 'renderer', 'src', 'lib', 'print.ts'), 'utf8')
const PRINT_CSS = src.slice(src.indexOf('export const PRINT_CSS = `') + 'export const PRINT_CSS = `'.length, src.indexOf('`\n\n/**'))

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

// Reprint an existing bill from Sales History.
await win.locator('.rail-item', { hasText: 'Sales History' }).first().click()
await win.waitForTimeout(1300)
await win.locator('.dt tbody tr').first().click()
await win.waitForTimeout(900)
await win.locator('button', { hasText: 'Reprint' }).click()
await win.waitForTimeout(900)

const previewShown = await win.locator('.paper .receipt').isVisible()
console.log('Reprint shows a preview:', previewShown)
await win.locator('.paper .receipt').screenshot({ path: join(ROOT, 'scripts', 'shots', '36-preview.png') })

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

const doc = `<!doctype html><html><head><meta charset="utf-8"><style>${PRINT_CSS}</style></head><body>${body}</body></html>`
writeFileSync(join(ROOT, 'scripts', 'shots', 'print-job.html'), doc)

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 400, height: 1200 }, deviceScaleFactor: 2 })
await page.setContent(doc)
await page.waitForTimeout(400)
await page.locator('.receipt').screenshot({ path: join(ROOT, 'scripts', 'shots', '37-printed.png') })
await browser.close()

const hash = (f) => createHash('sha256').update(readFileSync(join(ROOT, 'scripts', 'shots', f))).digest('hex').slice(0, 12)
console.log('Preview render :', hash('36-preview.png'))
console.log('Printer render :', hash('37-printed.png'))
console.log('Identical pixels:', hash('36-preview.png') === hash('37-printed.png'))
