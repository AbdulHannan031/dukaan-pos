/** The paper fed must match the receipt, not a fixed 200 mm page. */
import { _electron as electron } from 'playwright'
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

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
await win.locator('.rail-item', { hasText: 'Sales History' }).first().click()
await win.waitForTimeout(1300)
await win.locator('.dt tbody tr').first().click()
await win.waitForTimeout(900)
await win.locator('button', { hasText: 'Reprint' }).click()
await win.waitForTimeout(900)
const body = await win.evaluate(() => {
  const root = document.querySelector('.print-area')
  const clone = root.cloneNode(true)
  const src = root.querySelectorAll('canvas')
  clone.querySelectorAll('canvas').forEach((c, i) => {
    const img = document.createElement('img')
    img.src = src[i].toDataURL('image/png')
    c.replaceWith(img)
  })
  return clone.outerHTML
})
await app.close()

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 400, height: 1400 } })
await page.setContent(`<!doctype html><html><head><meta charset="utf-8"><style>${PRINT_CSS}</style></head><body>${body}</body></html>`)
await page.waitForTimeout(400)
const px = await page.evaluate(() => Math.ceil(document.documentElement.getBoundingClientRect().height))
await browser.close()
const mm = Math.ceil((px * 25.4) / 96) + 6
console.log(`Receipt content: ${px}px → ${mm}mm of paper`)
console.log(`Old fixed page : 200mm`)
console.log(`Paper saved    : ${200 - mm}mm per receipt`)
