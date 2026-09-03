/**
 * A cashier must not be able to change what the shop owns — not through the
 * screen, and not through the channels behind it.
 */
import { _electron as electron } from 'playwright'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const env = { ...process.env }
delete env.ELECTRON_RUN_AS_NODE

async function signIn(win, name, pin) {
  await win.getByText(name, { exact: false }).first().click()
  for (const d of pin) {
    await win.locator('.numpad button', { hasText: new RegExp(`^${d}$`) }).first().click()
    await win.waitForTimeout(90)
  }
  await win.waitForTimeout(1400)
}

const app = await electron.launch({ args: [ROOT], env, timeout: 30000 })
const win = await app.firstWindow()
await win.waitForLoadState('domcontentloaded')
await win.waitForTimeout(2400)
await signIn(win, 'Bilal', '1111')

const results = []
const check = (name, ok, note = '') => results.push({ ok, name, note })

await win.locator('.rail-item', { hasText: 'Items' }).first().click()
await win.waitForTimeout(1400)
const itemsText = await win.innerText('body')
check('Items: no New Item button', !itemsText.includes('New Item'))
// Scope to the page: the sidebar has its own read-only Categories link.
check('Items: no Categories button', (await win.locator('.main button', { hasText: 'Categories' }).count()) === 0)
check('Items: no Edit buttons', (await win.locator('.row button', { hasText: 'Edit' }).count()) === 0)
check('Items: no Stock buttons', (await win.locator('.row button', { hasText: 'Stock' }).count()) === 0)
check('Items: can still print a label', (await win.locator('.row button', { hasText: 'Label' }).count()) > 0)

await win.locator('.rail-item', { hasText: 'Mobile Sets' }).first().click()
await win.waitForTimeout(1200)
const setsText = await win.innerText('body')
check('Handsets: no New Handset button', !setsText.includes('New Handset'))
check('Handsets: no Buy from Customer', !setsText.includes('Buy from Customer'))

await win.locator('.rail-item', { hasText: 'Categories' }).first().click()
await win.waitForTimeout(1200)
check('Categories: read only', (await win.innerText('body')).includes('Only the owner can add'))

// Now the part that matters: go around the screen entirely.
const direct = await win.evaluate(async () => {
  const out = {}
  const me = 2 // Bilal
  out.saveProduct = await window.api.catalog.saveProduct({ name: 'HACK', purchase_price: 1, sale_price: 1, min_sale_price: 1 }, me)
  out.category = await window.api.catalog.createCategory('HACK', me)
  out.stock = await window.api.catalog.receiveStock([{ product_id: 1, qty: 999, cost: 1 }], me)
  out.handset = await window.api.handset.save({ model: 'HACK', imei1: '999999999999999', cost: 1, sale_price: 1 }, me)
  return out
})
for (const [call, res] of Object.entries(direct)) {
  check(`Blocked at the channel: ${call}`, res.ok === false, res.error ?? '')
}

// The owner still can.
await win.locator('.rail-user').click()
await win.waitForTimeout(400)
await win.locator('.btn-confirm', { hasText: 'Log Out' }).first().click()
await win.waitForTimeout(1400)
await signIn(win, 'Hannan', '1234')
await win.locator('.rail-item', { hasText: 'Items' }).first().click()
await win.waitForTimeout(1400)
check('Owner: New Item is available', (await win.innerText('body')).includes('New Item'))
check('Owner: Edit is available', (await win.locator('.row button', { hasText: 'Edit' }).count()) > 0)

await app.close()
const passed = results.filter((r) => r.ok).length
console.log('\n' + '─'.repeat(72))
for (const r of results) console.log(`${r.ok ? ' PASS ' : ' FAIL '} ${r.name}${r.note ? `  — ${r.note}` : ''}`)
console.log('─'.repeat(72))
console.log(`${passed}/${results.length} passed\n`)
process.exit(passed === results.length ? 0 : 1)
