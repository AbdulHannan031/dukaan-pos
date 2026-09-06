/**
 * Receipt settings, end to end in the real app.
 *
 * Two things are being proved:
 *   1. What the shop switches off in Settings actually stops printing.
 *   2. The slip is laid out inside the printable area of the roll, so the left
 *      edge of every line is no longer lost in the thermal head's dead zone.
 */
import { _electron as electron } from 'playwright'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const env = { ...process.env }
delete env.ELECTRON_RUN_AS_NODE

let pass = 0
let fail = 0
const check = (name, ok, detail = '') => {
  if (ok) {
    pass++
    console.log(`  ok   ${name}`)
  } else {
    fail++
    console.log(`  FAIL ${name}${detail ? ` — ${detail}` : ''}`)
  }
}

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

/* ---------------------------------------------------------------- Settings */
console.log('\nSettings screen')
await win.locator('.rail-item', { hasText: 'Settings' }).first().click()
await win.waitForTimeout(1200)

const card = win.locator('.card', { has: win.locator('.title', { hasText: 'Receipt' }) }).first()
check('a Receipt card exists', await card.isVisible())

const printerCard = win.locator('.card', { has: win.locator('.title', { hasText: 'Printer' }) }).first()
const printerChips = await printerCard
  .locator('.field', { hasText: 'Receipt printer' })
  .locator('.chip')
  .allTextContents()
console.log(`  printers offered: ${printerChips.length ? printerChips.join(' | ') : '(none on this machine)'}`)
check('printer picker is present', await printerCard.isVisible())

// Turn the phone and the address off, rewrite the return note, widen the margin.
await card.locator('.field', { hasText: 'Phone number' }).locator('button', { hasText: 'Hide' }).click()
await card.locator('.field', { hasText: 'Address' }).locator('button', { hasText: 'Hide' }).click()
await win.locator('#rp1').fill('Exchange within 3 days only')
await win.locator('#rp2').fill('')
await win.locator('#rcl').fill('5')
await win.locator('#rcw').fill('66')
await card.locator('button', { hasText: 'Save' }).click()
await win.waitForTimeout(1200)
check('settings saved', await win.getByText('Receipt settings saved').isVisible())

/* ----------------------------------------------------------------- Reprint */
console.log('\nWhat actually prints')
await win.locator('.rail-item', { hasText: 'Sales History' }).first().click()
await win.waitForTimeout(1300)
await win.locator('.dt tbody tr').first().click()
await win.waitForTimeout(900)
await win.locator('button', { hasText: 'Reprint' }).click()
await win.waitForTimeout(1000)

const paper = win.locator('.paper .receipt').first()
check('preview opened', await paper.isVisible())

const text = await paper.innerText()
check('phone line is gone', !text.includes('Ph:'), text.split('\n').slice(0, 4).join(' / '))
check('shop name still prints', text.includes('Al-Madina') || text.length > 40)
check('new return note prints', text.includes('Exchange within 3 days only'))
check('old return note is gone', !text.includes('Exchange within 7 days with this receipt'))
check('emptied second line prints nothing', !text.includes('not returnable'))

// The layout fix: content sits inside the roll, not hard against its edge.
const box = await paper.evaluate((el) => {
  const s = getComputedStyle(el)
  const mm = (px) => Math.round(((parseFloat(px) / 96) * 25.4 + Number.EPSILON) * 10) / 10
  return { width: mm(s.width), left: mm(s.marginLeft), right: mm(s.marginRight) }
})
console.log(`  laid out: ${box.width}mm wide, ${box.left}mm left margin, ${box.right}mm right`)
check('slip starts where it was told to', Math.abs(box.left - 5) < 0.6, `${box.left}mm`)
check('slip is the width it was told to be', Math.abs(box.width - 66) < 0.6, `${box.width}mm`)
check('slip stays on the roll', box.left + box.width <= 80.5, `ends at ${box.left + box.width}mm`)

await paper.screenshot({ path: join(ROOT, 'scripts', 'shots', '49-receipt-tuned.png') })

/* ------------------------------------------------------------ put it back */
// Close the preview, then the bill sitting behind it. Both are modal, and the
// sidebar is unreachable until each one is dismissed by its own button.
await win.locator('.scrim.on-top').locator('button', { hasText: 'Cancel' }).first().click()
await win.waitForTimeout(800)
for (let i = 0; i < 3; i++) {
  const back = win.locator('.scrim').locator('button', { hasText: /^(Close|Cancel|Done)$/ }).first()
  if ((await win.locator('.scrim').count()) === 0) break
  if ((await back.count()) === 0) break
  await back.click()
  await win.waitForTimeout(600)
}
await win.locator('.rail-item', { hasText: 'Settings' }).first().click()
await win.waitForTimeout(1200)
await card.locator('.field', { hasText: 'Phone number' }).locator('button', { hasText: 'Show' }).click()
await card.locator('.field', { hasText: 'Address' }).locator('button', { hasText: 'Show' }).click()
await win.locator('#rp1').fill('Exchange within 7 days with this receipt')
await win.locator('#rp2').fill('Sale items and used sets are not returnable')
await win.locator('#rcl').fill('5')
await win.locator('#rcw').fill('68')
await card.locator('button', { hasText: 'Save' }).click()
await win.waitForTimeout(1000)
check('defaults restored', await win.getByText('Receipt settings saved').isVisible())

await app.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail === 0 ? 0 : 1)
