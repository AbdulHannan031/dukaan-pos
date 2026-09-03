/**
 * Compares the preview against the print job by measuring both, rather than
 * hashing pixels from two different rendering contexts.
 */
import { _electron as electron, chromium } from 'playwright'
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const src = readFileSync(join(ROOT, 'src', 'renderer', 'src', 'lib', 'print.ts'), 'utf8')
const PRINT_CSS = src.slice(src.indexOf('export const PRINT_CSS = `') + 'export const PRINT_CSS = `'.length, src.indexOf('`\n\n/**'))

const MEASURE = () => {
  const pick = (sel) => {
    const n = document.querySelector(sel)
    if (!n) return null
    const s = getComputedStyle(n)
    return { font: s.fontFamily, size: s.fontSize, weight: s.fontWeight, align: s.textAlign }
  }
  return {
    shop: pick('.rc-shop'),
    total: pick('.rc-total'),
    item: pick('.rc-name'),
    kv: pick('.rc-kv'),
    width: document.querySelector('.receipt')?.getBoundingClientRect().width
  }
}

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

// Measure the preview copy only.
const preview = await win.evaluate(() => {
  const scope = document.querySelector('.paper')
  const pick = (sel) => {
    const n = scope.querySelector(sel)
    if (!n) return null
    const s = getComputedStyle(n)
    return { font: s.fontFamily, size: s.fontSize, weight: s.fontWeight, align: s.textAlign }
  }
  return {
    shop: pick('.rc-shop'),
    total: pick('.rc-total'),
    item: pick('.rc-name'),
    kv: pick('.rc-kv'),
    width: scope.querySelector('.receipt')?.getBoundingClientRect().width
  }
})
const body = await win.evaluate(() => {
  const root = document.querySelector('.print-area')
  const clone = root.cloneNode(true)
  const sources = root.querySelectorAll('canvas')
  clone.querySelectorAll('canvas').forEach((c, i) => {
    const img = document.createElement('img')
    img.src = sources[i].toDataURL('image/png')
    c.replaceWith(img)
  })
  return clone.outerHTML
})
await app.close()

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 400, height: 1200 } })
await page.setContent(`<!doctype html><html><head><meta charset="utf-8"><style>${PRINT_CSS}</style></head><body>${body}</body></html>`)
await page.waitForTimeout(300)
const printed = await page.evaluate(MEASURE)
await page.locator('.receipt').screenshot({ path: join(ROOT, 'scripts', 'shots', '37-printed.png') })
await browser.close()

let same = true
for (const key of ['shop', 'total', 'item', 'kv']) {
  const a = preview[key], b = printed[key]
  const match = JSON.stringify(a) === JSON.stringify(b)
  if (!match) same = false
  console.log(`${key.padEnd(6)} preview ${a?.size}/${a?.weight}/${a?.align}  printed ${b?.size}/${b?.weight}/${b?.align}  ${match ? 'match' : 'DIFFERENT'}`)
}
console.log(`width  preview ${Math.round(preview.width)}px  printed ${Math.round(printed.width)}px`)
console.log('Typography identical:', same)
