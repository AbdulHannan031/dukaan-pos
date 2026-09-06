/**
 * The printer diagnostics: a test slip that can be printed without making a
 * sale, and the escape hatch for drivers that refuse a custom page size.
 */
import { _electron as electron } from 'playwright'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const env = { ...process.env }
delete env.ELECTRON_RUN_AS_NODE

let pass = 0, fail = 0
const check = (n, ok, d = '') => { ok ? (pass++, console.log(`  ok   ${n}`)) : (fail++, console.log(`  FAIL ${n}${d ? ` — ${d}` : ''}`)) }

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
await win.waitForTimeout(1200)

const slip = win.locator('#test-slip-measured')
const inner = slip.locator('.receipt').first()
check('a slip exists per page setting', (await win.locator('[id^="test-slip-"]').count()) === 3)
const slipText = await slip.innerText()
check('slip carries the ruler', slipText.includes('BOTH EDGES MUST SHOW'))
check('slip states the paper width', slipText.includes('80 mm'))
check('slip states the printable window', /Printing/.test(slipText))
check('slip carries a ruler', slipText.includes('Read the ruler above'))

const geom = await inner.evaluate((el) => {
  const s = getComputedStyle(el)
  const mm = (px) => Math.round(((parseFloat(px) / 96) * 25.4) * 10) / 10
  return { w: mm(s.width), l: mm(s.marginLeft), pos: s.position }
})
check('slip uses the configured window', geom.w === 68 && geom.l === 5, JSON.stringify(geom))
check('slip is not positioned itself', geom.pos === 'static', geom.pos)
const ticks = await slip.locator('div[style*="5mm"]').count()
check('ruler has millimetre marks', ticks >= 15, `${ticks} marks`)
await slip.screenshot({ path: join(ROOT, 'scripts', 'shots', '50-test-slip.png') })

console.log('\nPage size setting')
const printerCard = win.locator('.card', { has: win.locator('.title', { hasText: 'Printer' }) }).first()
await printerCard.locator('.chip', { hasText: "Printer's own size" }).click()
await win.waitForTimeout(900)
check('switches to driver paper size', await win.getByText("Page setting: Printer's own size").isVisible())
check('each slip names its own setting', (await win.locator('#test-slip-printer').innerText()).includes("Printer's own size"))

await printerCard.locator('.chip', { hasText: 'Cut to the receipt' }).click()
await win.waitForTimeout(900)
check('switches back', await win.getByText('Page setting: Cut to the receipt').isVisible())
check('a third mode is offered', await printerCard.locator('.chip', { hasText: 'Fixed length' }).isVisible())

console.log('\nTest Print reaches the print pipeline')
await printerCard.locator('button', { hasText: 'Try All Three Settings' }).click()
await win.waitForTimeout(2500)
const bar = await win.locator('.error-bar').first().innerText()
console.log(`  answered: ${bar.trim()}`)
check('answers instead of hanging', bar.length > 0)

await app.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail === 0 ? 0 : 1)
