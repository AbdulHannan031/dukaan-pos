/**
 * Prints a real receipt from the app to a USB thermal printer in ESC/POS, with
 * no driver in the way. Needs the printer plugged into this machine.
 */
import { _electron as electron } from 'playwright'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const env = { ...process.env }
delete env.ELECTRON_RUN_AS_NODE

const app = await electron.launch({ args: [ROOT], env, timeout: 30000 })
const win = await app.firstWindow()
app.process().stdout.on('data', (d) => {
  const s = String(d).trim()
  if (s.includes('[print]')) console.log('  main:', s)
})
await win.waitForLoadState('domcontentloaded')
await win.waitForTimeout(2200)
await win.getByText('Hannan', { exact: false }).first().click()
for (const d of '1234') {
  await win.locator('.numpad button', { hasText: new RegExp(`^${d}$`) }).first().click()
  await win.waitForTimeout(80)
}
await win.waitForTimeout(1400)

// A real bill, printed the way a shopkeeper would print it.
await win.locator('.rail-item', { hasText: 'Sales History' }).first().click()
await win.waitForTimeout(1300)
await win.locator('.dt tbody tr').first().click()
await win.waitForTimeout(900)
await win.locator('button', { hasText: 'Reprint' }).click()
await win.waitForTimeout(1000)

const result = await win.evaluate(async () => {
  const node = document.querySelector('.print-area')
  if (!node) return 'no receipt on screen'
  const clone = node.cloneNode(true)
  const sources = node.querySelectorAll('canvas')
  clone.querySelectorAll('canvas').forEach((c, i) => {
    const img = document.createElement('img')
    img.src = sources[i].toDataURL('image/png')
    const st = c.getAttribute('style')
    if (st) img.setAttribute('style', st)
    c.replaceWith(img)
  })
  const css = [...document.querySelectorAll('style')]
    .map((s) => s.textContent)
    .find((t) => t && t.includes('.receipt'))
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>${css}</style></head><body>${clone.outerHTML}</body></html>`
  const r = await window.api.print.html(html, { target: 'receipt', widthMm: 80, pageMode: 'escpos' })
  return r && r.ok === false ? `failed: ${r.error}` : 'sent'
})

console.log('\nresult:', result)
await win.waitForTimeout(2500)
await app.close()
process.exit(result === 'sent' ? 0 : 1)
