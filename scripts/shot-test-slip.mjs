/** Renders the calibration slip exactly as the print window would. */
import { _electron as electron, chromium } from 'playwright'
import { readFileSync, writeFileSync } from 'node:fs'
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
await win.waitForTimeout(1400)
await win.locator('.rail-item', { hasText: 'Settings' }).first().click()
await win.waitForTimeout(1400)
const body = await win.evaluate(() => document.querySelector('#test-slip').outerHTML)
await app.close()

const doc = `<!doctype html><html><head><meta charset="utf-8"><style>${PRINT_CSS}
  body { background: #fff; }
  /* The roll itself, so the paper edges are visible in the picture. */
  #test-slip { outline: 1px dashed #c00; width: 80mm; }
</style></head><body>${body}</body></html>`
writeFileSync(join(ROOT, 'scripts', 'shots', 'test-slip.html'), doc)

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 420, height: 900 }, deviceScaleFactor: 3 })
await page.setContent(doc)
await page.waitForTimeout(400)
await page.locator('#test-slip').screenshot({ path: join(ROOT, 'scripts', 'shots', '50-test-slip.png') })
await browser.close()
console.log('rendered scripts/shots/50-test-slip.png')
