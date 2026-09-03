/**
 * Drives the real Electron app and walks every screen as both an owner and a
 * cashier. This is the only way to know the wiring actually holds: type checks
 * pass happily on a screen that renders nothing.
 *
 *   npm run seed:fresh && npm run build && node scripts/e2e.mjs
 */
import { _electron as electron } from 'playwright'
import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { homedir, platform } from 'node:os'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const SHOTS = join(ROOT, 'scripts', 'shots')
mkdirSync(SHOTS, { recursive: true })

// Repeated runs sell every handset, so put one back on the shelf first. A test
// that depends on the order it was last run in is not a test.
const DB =
  platform() === 'win32'
    ? join(process.env.APPDATA ?? '', 'Dukaan POS', 'data', 'dukaan.db')
    : join(homedir(), 'Library', 'Application Support', 'Dukaan POS', 'data', 'dukaan.db')
function restoreAHandset() {
  try {
    const db = new DatabaseSync(DB)
    const inStock = db.prepare("SELECT COUNT(*) n FROM handset_units WHERE status='in_stock'").get().n
    if (inStock === 0) {
      db.prepare(
        "UPDATE handset_units SET status='in_stock', invoice_id=NULL, receivable_id=NULL WHERE model LIKE 'Redmi%'"
      ).run()
    }
    db.close()
  } catch {
    // No database yet; the run fails later with a clearer message.
  }
}

const results = []
let win

const pass = (name, note = '') => results.push({ ok: true, name, note })
const fail = (name, note) => results.push({ ok: false, name, note })

async function check(name, fn) {
  try {
    await clear()
    const note = await fn()
    pass(name, note ?? '')
  } catch (err) {
    fail(name, err instanceof Error ? err.message.split('\n')[0].slice(0, 120) : String(err))
  }
}

const shot = (n) => win.screenshot({ path: join(SHOTS, `${n}.png`) })
const text = () => win.innerText('body')
// Table headers and labels are uppercased by CSS, and innerText returns the
// rendered text — so comparisons are case-insensitive on purpose.
const has = async (s) => (await text()).toLowerCase().includes(s.toLowerCase())
const need = async (s, label) => {
  if (!(await has(s))) throw new Error(`expected to see "${s}"${label ? ` on ${label}` : ''}`)
  return `saw "${s}"`
}

/** Dismisses anything left open, so one failure cannot cascade into the next. */
async function clear() {
  for (let i = 0; i < 3; i++) {
    if (!(await win.locator('.scrim').first().isVisible().catch(() => false))) break
    await win.keyboard.press('Escape')
    await win.waitForTimeout(200)
    const cancel = win.getByText('Cancel', { exact: true }).first()
    if (await cancel.isVisible().catch(() => false)) await cancel.click().catch(() => undefined)
    await win.waitForTimeout(200)
  }
}

/**
 * Clicks a button by its label. Buttons only — matching page text hit things
 * like the subtitle "Find the bill", which looks like a broken app when it is
 * really a broken selector.
 */
async function click(selectorOrText, { timeout = 6000 } = {}) {
  const loc = selectorOrText.startsWith('.') || selectorOrText.startsWith('[')
    ? win.locator(selectorOrText).first()
    : win.locator('button', { hasText: selectorOrText }).first()
  await loc.waitFor({ state: 'visible', timeout })
  await loc.click()
  await win.waitForTimeout(320)
}

async function nav(label) {
  await win.locator('.rail-item', { hasText: label }).first().click()
  await win.waitForTimeout(420)
}

async function login(pin) {
  await win.waitForTimeout(500)
  for (const digit of pin) {
    await win.locator('.numpad button', { hasText: new RegExp(`^${digit}$`) }).first().click()
    await win.waitForTimeout(90)
  }
  await win.waitForTimeout(900)
}

async function logout() {
  await win.locator('.rail-user').click()
  await win.waitForTimeout(400)
  // Target the button, not the heading: "Log out?" also matches the text.
  await win.locator('.btn-confirm', { hasText: 'Log Out' }).first().click()
  await win.waitForTimeout(1200)
}

// ---------------------------------------------------------------------------

const env = { ...process.env }
delete env.ELECTRON_RUN_AS_NODE // forces Electron to run headless as plain Node

// Launch by project root, not by the entry file: Electron reads package.json
// from the app path, and without it the app name falls back to "Electron" —
// which silently points userData at a different, empty database.
const app = await electron.launch({ args: [ROOT], env, timeout: 30000 })
win = await app.firstWindow()
await win.waitForLoadState('domcontentloaded')
await win.waitForTimeout(2500)

console.log('\n── Signing in as owner ──')
await check('Login screen lists both users', async () => {
  await need('Hannan', 'login')
  return need('Bilal', 'login')
})
await shot('01-login')

await win.getByText('Hannan', { exact: false }).first().click()
await login('1234')
await check('Owner signs in with PIN 1234', () => need('Dashboard'))
await shot('02-dashboard-owner')

// ---------- owner: every screen renders ----------
console.log('── Owner: walking every screen ──')
const OWNER_SCREENS = [
  ['Dashboard', "Today's Sales"],
  ['New Sale', 'Take Payment'],
  ['Return / Exchange', 'Return or Exchange'],
  ['Sales History', 'Bill'],
  ['Customers', 'Add Customer'],
  ['Credit', 'Total Owed'],
  ['Installments', 'All running'],
  ['Items', 'New Item'],
  ['Categories', 'Categories'],
  ['Mobile Sets', 'New Handset'],
  ['Cash Out / Load', 'Commission'],
  ['Expenses', 'Record an Expense'],
  ['Accounts', 'Accounts'],
  ['Day Close', 'Close the Day'],
  ['Employees', 'Add Employee'],
  ['Advances', 'Give Advance'],
  ['Payroll', 'Payroll for'],
  ['Reports', 'Booked Profit'],
  ['Settings', 'Users & Access']
]
for (const [label, expect] of OWNER_SCREENS) {
  await check(`Screen: ${label}`, async () => {
    await nav(label)
    return need(expect, label)
  })
}
await nav('Reports')
await shot('03-reports')
await nav('Settings')
await shot('04-settings')

// ---------- owner: dashboard numbers ----------
await check('Dashboard shows profit to the owner', async () => {
  await nav('Dashboard')
  return need("Today's Profit")
})

// ---------- owner: make a sale ----------
console.log('── Owner: selling ──')
await check('Sale: add an item and take payment', async () => {
  await nav('New Sale')
  await win.locator('.product-card').first().waitFor({ state: 'visible', timeout: 6000 })
  const name = await win.locator('.product-card .pname').first().innerText()
  await win.locator('.product-card').first().click()
  await win.waitForTimeout(300)
  if (!(await has('TOTAL'))) throw new Error('bill panel did not show a total')
  await click('Take Payment')
  await win.waitForTimeout(400)
  if (!(await has('Amount Received'))) throw new Error('payment dialog missing cash tender field')
  await click('Done')
  await win.waitForTimeout(900)
  if (!(await has('Print Receipt'))) throw new Error('sale did not confirm')
  return `sold ${name}`
})
await shot('05-sale-done')
await check('Sale: confirmation clears for the next customer', () => click('Next Customer'))

await check('Sale: cash tender shows change due', async () => {
  await nav('New Sale')
  await win.locator('.product-card').first().click()
  await win.waitForTimeout(250)
  await click('Take Payment')
  await win.waitForTimeout(350)
  const chips = win.locator('.chip')
  const count = await chips.count()
  // The last quick-tender chip is the largest round-up, so it always overpays.
  await chips.nth(count - 1).click()
  await win.waitForTimeout(250)
  await need('CHANGE DUE')
  await click('Cancel')
  return 'change calculated'
})
await shot('06-change-due')

await check('Sale: handsets are sellable by name', async () => {
  restoreAHandset()
  await nav('New Sale')
  // Re-enter the screen so the restored stock is picked up.
  await nav('Dashboard')
  await nav('New Sale')
  await win.locator('.scan-input').first().fill('Redmi')
  await win.waitForTimeout(600)
  await win.waitForTimeout(600)
  const card = win.locator('.product-card.is-handset').first()
  await card.waitFor({ state: 'visible', timeout: 8000 })
  const label = await card.locator('.pname').innerText()
  await card.click()
  await win.waitForTimeout(300)
  if (!(await has('1 set'))) throw new Error('handset line should be locked to one unit')
  return `added ${label}`
})
await shot('07-handset-line')

await check('Sale: scanner types into the barcode field without focusing it', async () => {
  await nav('New Sale')
  // Leave an abandoned search in the box, then scan with focus elsewhere —
  // exactly the sequence that used to produce "Redmi200000008".
  await win.locator('.scan-input').first().fill('Redmi')
  await win.waitForTimeout(300)
  await win.locator('.rail-item').first().focus()
  const code = await win.evaluate(async () => {
    const r = await window.api.catalog.products('')
    const first = r?.data?.find((p) => p.barcodes)
    return first ? String(first.barcodes).split(',')[0] : null
  })
  if (!code) throw new Error('no product barcode to scan')
  await win.keyboard.type(code, { delay: 12 })
  await win.waitForTimeout(250)
  const typed = await win.locator('.scan-input').first().inputValue()
  if (typed !== code) throw new Error(`barcode landed as "${typed}" instead of "${code}"`)
  await win.keyboard.press('Enter')
  await win.waitForTimeout(600)
  if (!(await has('TOTAL'))) throw new Error('scanning did not add the item to the bill')
  return `scanned ${code} with focus elsewhere`
})
await shot('07b-scan-no-focus')

await check('Sale: full screen hides the menu', async () => {
  await click('Full Screen')
  await win.waitForTimeout(700)
  const railVisible = await win.locator('.rail').isVisible()
  if (railVisible) throw new Error('sidebar still visible in full screen')
  await need('Exit Full Screen')
  return 'chrome hidden'
})
await shot('08-fullscreen')
await check('Sale: exit full screen', async () => {
  await click('Exit Full Screen')
  await win.waitForTimeout(600)
  if (!(await win.locator('.rail').isVisible())) throw new Error('sidebar did not come back')
  return 'menu restored'
})

await check('Sale: hold and recall a bill', async () => {
  await nav('Dashboard')
  await nav('New Sale')
  await win.waitForTimeout(400)
  await win.locator('.product-card').first().waitFor({ state: 'visible', timeout: 6000 })
  await win.locator('.product-card').first().click()
  await win.waitForTimeout(300)
  await click('Hold')
  await win.waitForTimeout(500)
  if (!(await has('Held'))) throw new Error('held bills button did not appear')
  await click('Held')
  await win.waitForTimeout(400)
  await need('Held Bills')
  await click('Open')
  await win.waitForTimeout(500)
  return 'bill parked and reopened'
})

// ---------- owner: other flows ----------
console.log('── Owner: money, staff, stock ──')
await check('Expense: record one', async () => {
  await nav('Expenses')
  await win.locator('input.money').first().fill('350')
  await win.waitForTimeout(150)
  await click('Save')
  await win.waitForTimeout(700)
  return need("Today's expenses")
})

await check('Cash Out: fee fills in from the rate table', async () => {
  await nav('Cash Out / Load')
  await win.locator('input.money').first().fill('3500')
  await win.waitForTimeout(900)
  await need('TAKE')
  await need('GIVE')
  const body = await text()
  if (!body.includes('Rs 40')) throw new Error('Rs 10/1000 rounded up should charge Rs 40 on Rs 3,500')
  return 'Rs 3,500 → Rs 40 fee'
})
await shot('09-cashout')

await check('Advances: give-advance dialog opens and closes', async () => {
  await nav('Advances')
  await click('Give Advance')
  await win.waitForTimeout(400)
  await need('How it is recovered')
  await click('Cancel')
  await win.waitForTimeout(300)
  if (await win.locator('.scrim').first().isVisible().catch(() => false)) throw new Error('dialog stayed open')
  return 'opened and closed'
})

await check('Payroll: month totals and payslip', async () => {
  await nav('Payroll')
  await need('Days Worked')
  await need('TOTAL PAYABLE')
  return 'payroll computed'
})
await shot('10-payroll')

await check('Items: cost price visible to the owner', async () => {
  await nav('Items')
  return need('Cost')
})

await check('Return: finding a bill by number', async () => {
  await nav('Sales History')
  await win.locator('.dt tbody tr').first().waitFor({ state: 'visible', timeout: 6000 })
  const first = await win.locator('.dt tbody tr td').first().innerText()
  const billNo = first.replace('#', '').trim()
  await nav('Return / Exchange')
  await win.locator('.scan-input').first().fill(billNo)
  await click('Find')
  await win.waitForTimeout(800)
  await need('Return All')
  return `opened bill ${billNo}`
})
await shot('11-return')

await check('Day Close: blind count hides the expected figure', async () => {
  await nav('Day Close')
  await need('Counted')
  const body = await text()
  if (body.includes('Expected Rs')) throw new Error('expected figure shown before counting')
  return 'expected hidden until counted'
})
await shot('12-dayclose')

// ---------- cashier ----------
console.log('── Signing in as cashier ──')
await logout()
await shot('12b-after-logout')
await check('Logout returns to the PIN screen', () => need('Who is signing in?'))

await win.getByText('Bilal', { exact: false }).first().click()
await login('1111')
await check('Cashier signs in with PIN 1111', () => need('Dashboard'))
await shot('13-dashboard-cashier')

await check('Cashier: owner sections are hidden from the menu', async () => {
  const rail = await win.locator('.rail').innerText()
  const leaked = ['Reports', 'Settings', 'Payroll', 'Employees', 'Advances', 'Accounts'].filter((s) =>
    rail.includes(s)
  )
  if (leaked.length) throw new Error(`cashier can see: ${leaked.join(', ')}`)
  return 'no owner sections in menu'
})

await check('Cashier: no profit on the dashboard', async () => {
  const body = await text()
  if (body.includes("Today's Profit")) throw new Error('profit shown to a cashier')
  return 'profit hidden'
})

await check('Cashier: can still sell', async () => {
  await nav('New Sale')
  await win.locator('.product-card').first().click()
  await win.waitForTimeout(300)
  return need('Take Payment')
})

await check('Cashier: no cost price on Items', async () => {
  await nav('Items')
  await win.waitForTimeout(500)
  const body = await text()
  if (body.includes('Cost ')) throw new Error('cost price shown to a cashier')
  return 'cost hidden'
})
await shot('14-cashier-items')

await check('Cashier: no profit column in Sales History', async () => {
  await nav('Sales History')
  await win.waitForTimeout(500)
  const head = await win.locator('.dt thead').first().innerText()
  if (head.toUpperCase().includes('PROFIT')) throw new Error('profit column shown to a cashier')
  return 'profit column hidden'
})

await app.close()

// ---------------------------------------------------------------------------
const passed = results.filter((r) => r.ok).length
console.log('\n' + '─'.repeat(72))
for (const r of results) {
  console.log(`${r.ok ? ' PASS ' : ' FAIL '} ${r.name}${r.note ? `  — ${r.note}` : ''}`)
}
console.log('─'.repeat(72))
console.log(`${passed}/${results.length} passed · screenshots in scripts/shots\n`)
process.exit(passed === results.length ? 0 : 1)
