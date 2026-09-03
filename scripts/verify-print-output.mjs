/**
 * Renders the exact document that goes to the printer — same CSS, same HTML —
 * so the paper can be compared against the preview instead of trusted.
 */
import { _electron as electron, chromium } from 'playwright'
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')

// Pull the very stylesheet printElement ships with the job.
const src = readFileSync(join(ROOT, 'src', 'renderer', 'src', 'lib', 'print.ts'), 'utf8')
const PRINT_CSS = src.slice(src.indexOf('const PRINT_CSS = `') + 'const PRINT_CSS = `'.length, src.indexOf('`\n\n/**'))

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
await win.locator('.product-card:not(.is-out)').nth(7).click()
await win.waitForTimeout(300)
await win.locator('button', { hasText: 'Take Payment' }).first().click()
await win.waitForTimeout(600)
const chips = win.locator('.modal .chip')
if (await chips.count()) await chips.nth((await chips.count()) - 1).click()
await win.waitForTimeout(300)
await win.locator('.modal .btn-confirm').click()
await win.waitForTimeout(1600)

// Exactly what serialize() produces, from the live DOM.
const body = await win.evaluate(() => {
  const root = document.querySelector('.print-area')
  if (!root) return null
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

if (!body) { console.log('No receipt rendered'); process.exit(1) }
console.log('Wrapper kept in the print job:', body.startsWith('<div class="print-area receipt"'))

const doc = `<!doctype html><html><head><meta charset="utf-8"><style>${PRINT_CSS}</style></head><body>${body}</body></html>`
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 320, height: 900 }, deviceScaleFactor: 3 })
await page.setContent(doc)
await page.waitForTimeout(400)
const el = await page.locator('.receipt')
await el.screenshot({ path: join(ROOT, 'scripts', 'shots', '35-what-the-printer-gets.png') })
const centred = await page.locator('.rc-shop').evaluate((n) => getComputedStyle(n).textAlign)
const totalSize = await page.locator('.rc-total').evaluate((n) => getComputedStyle(n).fontSize)
console.log(`Shop name alignment on paper: ${centred} (must be center)`)
console.log(`TOTAL font size on paper: ${totalSize} (must not be default 16px)`)
await browser.close()
