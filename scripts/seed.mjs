/**
 * Seeds a realistic shop for testing.
 *
 * Runs the migrations itself, so it works against a fresh machine as well as an
 * existing database. Every figure is kept internally consistent — account
 * balances are accumulated from the movements written, not made up — otherwise
 * Day Close and the reports would show nonsense and hide real bugs.
 *
 *   node scripts/seed.mjs          seed on top of whatever is there
 *   node scripts/seed.mjs --fresh  delete the database first
 */
import { DatabaseSync } from 'node:sqlite'
import { randomBytes, scryptSync } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { homedir, platform } from 'node:os'

const HERE = dirname(fileURLToPath(import.meta.url))
const MIGRATIONS = join(HERE, '..', 'src', 'main', 'db', 'migrations')

function dbPath() {
  // The installed app is named from productName ("Dukaan POS"); the dev build
  // uses the package name ("dukaan-pos"). They are separate databases, which is
  // usually what you want — pass --installed to seed the installed one.
  // Electron names the folder after productName once it is set, and both the
  // dev run and the installed app use it. --legacy reaches the older folder.
  const appDir = process.argv.includes('--legacy') ? 'dukaan-pos' : 'Dukaan POS'
  const base =
    platform() === 'win32'
      ? join(process.env.APPDATA ?? join(homedir(), 'AppData', 'Roaming'), appDir)
      : join(homedir(), 'Library', 'Application Support', appDir)
  return join(base, 'data', 'dukaan.db')
}

const FILE = dbPath()
console.log(`Database: ${FILE}`)
if (process.argv.includes('--fresh')) {
  for (const f of [FILE, `${FILE}-wal`, `${FILE}-shm`]) if (existsSync(f)) rmSync(f)
  console.log('Removed existing database')
}
mkdirSync(dirname(FILE), { recursive: true })

const db = new DatabaseSync(FILE)
db.exec('PRAGMA journal_mode = WAL')
db.exec('PRAGMA foreign_keys = ON')

// ---------- migrations ----------
db.exec('CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL)')
const applied = new Set(db.prepare('SELECT version FROM schema_migrations').all().map((r) => Number(r.version)))
for (const file of readdirSync(MIGRATIONS).filter((f) => f.endsWith('.sql')).sort()) {
  const version = Number(file.split('_')[0])
  if (applied.has(version)) continue
  db.exec('BEGIN')
  try {
    db.exec(readFileSync(join(MIGRATIONS, file), 'utf8'))
    db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(version, new Date().toISOString())
    db.exec('COMMIT')
    console.log('applied', file)
  } catch (e) {
    db.exec('ROLLBACK')
    throw e
  }
}

if (db.prepare('SELECT COUNT(*) n FROM business').get().n > 0) {
  console.error('\nThis database already has a shop set up. Run with --fresh to wipe and reseed.')
  process.exit(1)
}

// ---------- helpers ----------
const Rs = (rupees) => Math.round(rupees * 100)
const iso = (d) => d.toISOString()
const dayOffset = (n, hour = 12) => {
  const d = new Date()
  d.setDate(d.getDate() - n)
  d.setHours(hour, Math.floor(Math.random() * 59), 0, 0)
  return d
}
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)]
const between = (a, b) => a + Math.floor(Math.random() * (b - a + 1))
const pin = (value) => {
  const salt = randomBytes(16).toString('hex')
  return { hash: scryptSync(value, salt, 64).toString('hex'), salt }
}

const NOW = iso(new Date())
const balances = new Map()
const addBalance = (id, delta) => balances.set(id, (balances.get(id) ?? 0) + delta)

db.exec('BEGIN')

// ---------- shop, users ----------
db.prepare(
  `INSERT INTO business (id, name, logo_path, address, phone1, phone2, receipt_footer, currency, created_at)
   VALUES (1, ?, NULL, ?, ?, NULL, ?, 'PKR', ?)`
).run('Al-Madina Mobile & Accessories', 'Shop 14, Main Bazaar, Rawalpindi', '0300-4455661', 'Thank you! Exchange within 7 days with receipt.', NOW)

const owner = pin('1234')
const cashier = pin('1111')
const ownerId = Number(
  db.prepare('INSERT INTO users (name, pin_hash, pin_salt, role_id, active, created_at) VALUES (?,?,?,1,1,?)')
    .run('Hannan', owner.hash, owner.salt, NOW).lastInsertRowid
)
const cashierId = Number(
  db.prepare('INSERT INTO users (name, pin_hash, pin_salt, role_id, active, created_at) VALUES (?,?,?,2,1,?)')
    .run('Bilal', cashier.hash, cashier.salt, NOW).lastInsertRowid
)

// ---------- accounts ----------
const accountRows = [
  ['Cash Drawer', 'cash', Rs(25000), 1],
  ['EasyPaisa', 'wallet', Rs(80000), 0],
  ['JazzCash', 'wallet', Rs(45000), 0],
  ['Meezan Bank', 'bank', Rs(150000), 0]
]
const accounts = {}
accountRows.forEach(([name, kind, opening, isCash], i) => {
  const id = Number(
    db.prepare(
      `INSERT INTO accounts (name, kind, provider, opening_balance, opening_date, current_balance, is_default_cash, active, sort_order, created_at)
       VALUES (?,?,NULL,?,?,?,?,1,?,?)`
    ).run(name, kind, opening, iso(dayOffset(45)).slice(0, 10), opening, isCash, i + 1, NOW).lastInsertRowid
  )
  accounts[name] = id
  balances.set(id, opening)
})
// Accounts are inserted directly here, so the default rates the service layer
// would have added have to be written too.
for (const [name, kind] of accountRows) {
  if (kind !== 'wallet') continue
  for (const svc of ['cashout', 'sendmoney']) {
    db.prepare(
      `INSERT INTO fee_rules (account_id, kind, from_amount, to_amount, fee_mode, rate, rounding, active)
       VALUES (?, ?, 0, NULL, 'per_thousand', ?, 'block_up', 1)`
    ).run(accounts[name], svc, Rs(10))
  }
}

const CASH = accounts['Cash Drawer']
const EP = accounts['EasyPaisa']
const JC = accounts['JazzCash']

// ---------- categories ----------
for (const [name, order] of [['Power Bank', 8], ['Speaker', 9], ['Smart Watch', 10]]) {
  db.prepare('INSERT INTO categories (name, sort_order) VALUES (?,?)').run(name, order)
}
const catId = (n) => db.prepare('SELECT id FROM categories WHERE name = ?').get(n)?.id ?? null

// ---------- products ----------
const PRODUCTS = [
  ['Type-C Fast Charger 25W', 'Charger', 780, 1200, 1000, 42],
  ['Micro USB Charger', 'Charger', 320, 550, 450, 60],
  ['iPhone 20W Adapter', 'Charger', 1450, 2200, 1900, 18],
  ['Type-C Cable 1m', 'Cable', 140, 300, 220, 95],
  ['Lightning Cable 1m', 'Cable', 260, 500, 400, 40],
  ['Braided Cable 2m', 'Cable', 380, 700, 550, 25],
  ['Handsfree Wired', 'Handsfree', 210, 400, 300, 70],
  ['Airpods Pro Copy', 'Handsfree', 1650, 2800, 2400, 22],
  ['Bluetooth Neckband', 'Handsfree', 950, 1700, 1400, 15],
  ['Back Cover Silicone', 'Cover', 90, 250, 180, 120],
  ['Tempered Glass', 'Cover', 55, 200, 120, 200],
  ['Power Bank 10000mAh', 'Power Bank', 2100, 3400, 3000, 12],
  ['Power Bank 20000mAh', 'Power Bank', 3600, 5500, 5000, 6],
  ['Bluetooth Speaker Small', 'Speaker', 1250, 2200, 1900, 9],
  ['Smart Watch T500', 'Smart Watch', 1800, 3200, 2800, 11],
  ['Memory Card 32GB', 'Other', 620, 1100, 900, 30],
  ['Cricket Ball Tape', 'Sports', 130, 260, 200, 48],
  ['Badminton Racket', 'Sports', 850, 1600, 1300, 7],
  ['Mobile Stand', 'Other', 160, 350, 250, 33],
  ['Car Charger Dual', 'Charger', 340, 650, 520, 26]
]
const products = []
let internalCode = 200000000
PRODUCTS.forEach(([name, cat, cost, sale, min, baseQty]) => {
  // Opening stock has to cover 45 days of selling, or every item ends up
  // flagged low and the Running Low report says nothing useful.
  const qty = baseQty * 4
  const id = Number(
    db.prepare(
      `INSERT INTO products (type, name, alt_name, category_id, brand_id, unit, purchase_price, sale_price,
                             min_sale_price, avg_cost, qty, low_stock_at, active, created_at)
       VALUES ('stocked', ?, NULL, ?, NULL, 'piece', ?, ?, ?, ?, ?, ?, 1, ?)`
    ).run(name, catId(cat), Rs(cost), Rs(sale), Rs(min), Rs(cost), qty, 5, iso(dayOffset(50))).lastInsertRowid
  )
  db.prepare('INSERT INTO product_barcodes (product_id, barcode, is_primary) VALUES (?,?,1)').run(id, String(++internalCode))
  db.prepare(
    `INSERT INTO stock_movements (product_id, type, qty_delta, ref_type, reason, user_id, at)
     VALUES (?, 'stocktake', ?, 'opening', 'Opening stock', ?, ?)`
  ).run(id, qty, ownerId, iso(dayOffset(50)))
  products.push({ id, name, cost: Rs(cost), sale: Rs(sale), min: Rs(min) })
})
db.prepare("UPDATE settings SET value = ? WHERE key = 'internal_code_counter'").run(String(internalCode))

// ---------- handsets ----------
const HANDSETS = [
  ['Infinix Hot 40i', '356938035643801', '8/128', 'Blue', 'new', 1, 32500, 36500],
  ['Redmi Note 13', '354829116677201', '8/256', 'Black', 'new', 1, 51000, 56000],
  ['Samsung A15', '351925470012388', '6/128', 'Silver', 'new', 1, 44000, 48500],
  ['iPhone 11', '013456789012345', '64GB', 'White', 'used', 0, 78000, 89000],
  ['Vivo Y17s', '869123450098711', '6/128', 'Green', 'new', 1, 36500, 41000]
]
HANDSETS.forEach(([model, imei, variant, colour, condition, pta, cost, sale]) => {
  db.prepare(
    `INSERT INTO handset_units (product_id, model, imei1, imei2, variant, colour, condition, pta_approved,
                                box_included, cost, sale_price, warranty_months, status, created_at)
     VALUES (NULL,?,?,NULL,?,?,?,?,1,?,?,?, 'in_stock', ?)`
  ).run(model, imei, variant, colour, condition, pta, Rs(cost), Rs(sale), condition === 'new' ? 12 : 0, iso(dayOffset(between(5, 40))))
})
// One bought over the counter, with the seller on record.
const usedId = db.prepare("SELECT id FROM handset_units WHERE condition = 'used'").get().id
db.prepare(
  `INSERT INTO public_purchases (handset_unit_id, seller_name, cnic, phone, address, amount, account_id, user_id, at)
   VALUES (?,?,?,?,?,?,?,?,?)`
).run(usedId, 'Kamran Yousaf', '37405-1234567-1', '0321-5566778', 'Satellite Town', Rs(78000), CASH, ownerId, iso(dayOffset(12)))
addBalance(CASH, -Rs(78000))
db.prepare(
  `INSERT INTO cash_movements (day_id, account_id, direction, amount, category, ref_type, ref_id, note, user_id, at)
   VALUES (NULL,?, 'out', ?, 'handset_purchase', 'handset', ?, ?, ?, ?)`
).run(CASH, Rs(78000), usedId, 'iPhone 11 purchased', ownerId, iso(dayOffset(12)))

// ---------- customers ----------
const CUSTOMERS = [
  ['Ahmed Raza', '0300-1234567'], ['Bilal Khan', '0321-9876543'], ['Fatima Noor', '0333-4567890'],
  ['Usman Ghani', '0345-1122334'], ['Sana Tariq', '0301-5566778'], ['Imran Sheikh', '0312-8899001'],
  ['Zubair Ali', '0308-2233445'], ['Nadia Aslam', '0334-6677889']
]
const customers = CUSTOMERS.map(([name, phone]) =>
  Number(db.prepare('INSERT INTO customers (name, phone, balance, rating, created_at) VALUES (?,?,0,?,?)')
    .run(name, phone, 'ontime', iso(dayOffset(between(20, 45)))).lastInsertRowid)
)

// ---------- sales across 45 days ----------
let invoiceNo = 1000
let salesCount = 0
const creditReceivables = []

for (let d = 44; d >= 0; d--) {
  const billsToday = d === 0 ? between(3, 6) : between(2, 7)
  for (let b = 0; b < billsToday; b++) {
    const at = iso(dayOffset(d, between(10, 20)))
    const user = Math.random() < 0.6 ? cashierId : ownerId
    const lineCount = between(1, 4)
    const chosen = []
    for (let i = 0; i < lineCount; i++) {
      const p = pick(products)
      if (chosen.some((c) => c.id === p.id)) continue
      const qty = between(1, 3)
      // Most sell at list; some are negotiated, and a couple slip below cost.
      const roll = Math.random()
      let price = p.sale
      if (roll < 0.22) price = Math.max(p.min, p.sale - Rs(between(20, 150)))
      else if (roll < 0.26) price = Rs(Math.round((p.cost * 0.92) / 100))
      chosen.push({ ...p, qty, price })
    }
    if (chosen.length === 0) continue

    const subtotal = chosen.reduce((s, l) => s + l.qty * l.price, 0)
    const costTotal = chosen.reduce((s, l) => s + l.qty * l.cost, 0)
    const profit = subtotal - costTotal

    // Roughly one bill in eight goes out on credit.
    const onCredit = Math.random() < 0.12
    const customerId = onCredit || Math.random() < 0.25 ? pick(customers) : null

    const invoiceId = Number(
      db.prepare(
        `INSERT INTO invoices (no, customer_id, subtotal, discount, round_off, total, cost_total, profit,
                               status, edited_count, user_id, terminal_id, at)
         VALUES (?,?,?,0,0,?,?,?, 'final', 0, ?, 'main', ?)`
      ).run(String(++invoiceNo), customerId, subtotal, subtotal, costTotal, profit, user, at).lastInsertRowid
      // (columns: no, customer, subtotal, total, cost_total, profit, user, at)
    )

    for (const l of chosen) {
      db.prepare(
        `INSERT INTO invoice_items (invoice_id, product_id, name_snapshot, qty, unit_price, original_price,
                                    price_overridden, discount, line_total, cost_snapshot, line_profit, returned_qty)
         VALUES (?,?,?,?,?,?,?,0,?,?,?,0)`
      ).run(invoiceId, l.id, l.name, l.qty, l.price, l.sale, l.price !== l.sale ? 1 : 0,
            l.qty * l.price, l.cost, l.qty * l.price - l.qty * l.cost)
      db.prepare('UPDATE products SET qty = qty - ? WHERE id = ?').run(l.qty, l.id)
      db.prepare(
        `INSERT INTO stock_movements (product_id, type, qty_delta, ref_type, ref_id, user_id, at)
         VALUES (?, 'sale', ?, 'invoice', ?, ?, ?)`
      ).run(l.id, -l.qty, invoiceId, user, at)
    }

    if (onCredit && customerId) {
      db.prepare('INSERT INTO invoice_payments (invoice_id, account_id, is_credit, amount, reference) VALUES (?,NULL,1,?,NULL)')
        .run(invoiceId, subtotal)
      const rid = Number(
        db.prepare(
          `INSERT INTO receivables (customer_id, given_by_user_id, origin_invoice_id, principal, markup,
                                    total_due, paid_amount, balance, mode, status, opened_at)
           VALUES (?,?,?,?,0,?,0,?, 'open', 'open', ?)`
        ).run(customerId, user, invoiceId, subtotal, subtotal, subtotal, at).lastInsertRowid
      )
      db.prepare('UPDATE customers SET balance = balance + ? WHERE id = ?').run(subtotal, customerId)
      creditReceivables.push({ id: rid, customerId, amount: subtotal, at })
    } else {
      // Sometimes split between the drawer and a wallet.
      if (Math.random() < 0.18 && subtotal > Rs(600)) {
        const part = Math.round(subtotal / 2)
        db.prepare('INSERT INTO invoice_payments (invoice_id, account_id, is_credit, amount, reference) VALUES (?,?,0,?,NULL)').run(invoiceId, CASH, part)
        db.prepare('INSERT INTO invoice_payments (invoice_id, account_id, is_credit, amount, reference) VALUES (?,?,0,?,NULL)').run(invoiceId, EP, subtotal - part)
        addBalance(CASH, part)
        addBalance(EP, subtotal - part)
      } else {
        db.prepare('INSERT INTO invoice_payments (invoice_id, account_id, is_credit, amount, reference) VALUES (?,?,0,?,NULL)').run(invoiceId, CASH, subtotal)
        addBalance(CASH, subtotal)
      }
    }
    salesCount++
  }
}
db.prepare("UPDATE settings SET value = ? WHERE key = 'invoice_counter'").run(String(invoiceNo))

// ---------- money services ----------
const KINDS = ['cashout', 'cashout', 'cashout', 'sendmoney', 'sendmoney', 'load', 'billpay']
const NETWORKS = db.prepare('SELECT id, name FROM load_networks').all()
let serviceCount = 0
for (let d = 44; d >= 0; d--) {
  for (let i = 0; i < between(1, 5); i++) {
    const kind = pick(KINDS)
    const at = iso(dayOffset(d, between(10, 20)))
    const user = Math.random() < 0.7 ? cashierId : ownerId
    const wallet = Math.random() < 0.6 ? EP : JC

    if (kind === 'load') {
      const principal = Rs(pick([50, 100, 100, 200, 300, 500]))
      const fee = Rs(pick([5, 10, 10, 15]))
      db.prepare(
        `INSERT INTO service_txns (kind, account_id, network_id, cash_account_id, principal, fee_charged,
                                   fee_overridden, fee_settlement, provider_cost, margin, wallet_delta, cash_delta,
                                   day_id, user_id, at)
         VALUES ('load', NULL, ?, ?, ?, ?, 0, 'cash', 0, ?, 0, ?, NULL, ?, ?)`
      ).run(pick(NETWORKS).id, CASH, principal, fee, fee, principal + fee, user, at)
      addBalance(CASH, principal + fee)
    } else {
      const principal = Rs(pick([1000, 1500, 2000, 3000, 5000, 10000]))
      const fee = Math.ceil(principal / Rs(1000)) * Rs(10)
      const settlement = pick(['wallet', 'cash', 'deducted'])
      let walletDelta, cashDelta
      if (kind === 'cashout') {
        if (settlement === 'wallet') { walletDelta = principal + fee; cashDelta = -principal }
        else if (settlement === 'cash') { walletDelta = principal; cashDelta = -principal + fee }
        else { walletDelta = principal; cashDelta = -(principal - fee) }
      } else {
        if (settlement === 'cash') { walletDelta = -principal; cashDelta = principal + fee }
        else { walletDelta = -(principal - fee); cashDelta = principal }
      }
      db.prepare(
        `INSERT INTO service_txns (kind, account_id, network_id, cash_account_id, principal, fee_charged,
                                   fee_overridden, fee_settlement, provider_cost, margin, wallet_delta, cash_delta,
                                   counterparty_name, counterparty_phone, reference, day_id, user_id, at)
         VALUES (?,?,NULL,?,?,?,0,?,0,?,?,?,?,?,?,NULL,?,?)`
      ).run(kind, wallet, CASH, principal, fee, settlement, fee, walletDelta, cashDelta,
            pick(['Ali', 'Rashid', 'Shabbir', 'Naeem', 'Kashif']), '03' + between(10, 49) + '-' + between(1000000, 9999999),
            'TID' + between(100000, 999999), user, at)
      addBalance(wallet, walletDelta)
      addBalance(CASH, cashDelta)
    }
    serviceCount++
  }
}

// ---------- bank deposits ----------
// Without these the drawer would show a month and a half of takings, which no
// shop leaves lying in a till and which makes Day Close meaningless to test.
let deposits = 0
for (let d = 43; d >= 1; d -= 2) {
  const at = iso(dayOffset(d, 19))
  const amount = Rs(between(15, 30) * 1000)
  db.prepare(
    `INSERT INTO account_transfers (from_account_id, to_account_id, amount, reason, note, day_id, user_id, at)
     VALUES (?,?,?, 'deposit', 'Cash deposited to bank', NULL, ?, ?)`
  ).run(CASH, accounts['Meezan Bank'], amount, ownerId, at)
  addBalance(CASH, -amount)
  addBalance(accounts['Meezan Bank'], amount)
  deposits++
}

// Wallet float is topped up from the drawer when it runs low.
for (const wallet of [EP, JC]) {
  for (let d = 38; d >= 5; d -= 12) {
    const at = iso(dayOffset(d, 11))
    const amount = Rs(between(15, 30) * 1000)
    db.prepare(
      `INSERT INTO account_transfers (from_account_id, to_account_id, amount, reason, note, day_id, user_id, at)
       VALUES (?,?,?, 'float_topup', 'Float top-up', NULL, ?, ?)`
    ).run(CASH, wallet, amount, ownerId, at)
    addBalance(CASH, -amount)
    addBalance(wallet, amount)
  }
}

// ---------- expenses ----------
const EXPENSES = [
  ['Bijli', 8500, 'Electricity bill'], ['Kiraya', 25000, 'Shop rent'],
  ['Chai / Khana', 450, 'Tea and lunch'], ['Internet', 3200, 'Internet bill'],
  ['Transport', 800, 'Delivery run'], ['Marammat', 1500, 'Counter light repair'],
  ['Malik ne liye', 15000, 'Owner withdrawal']
]
const expCat = (n) => db.prepare('SELECT id FROM expense_categories WHERE name = ?').get(n)?.id ?? null
let expenseCount = 0
for (let d = 40; d >= 0; d -= 3) {
  const [cat, amount, note] = pick(EXPENSES)
  const at = iso(dayOffset(d, 18))
  db.prepare(
    `INSERT INTO expenses (category_id, amount, payee, note, account_id, day_id, user_id, at)
     VALUES (?,?,NULL,?,?,NULL,?,?)`
  ).run(expCat(cat), Rs(amount), note, CASH, ownerId, at)
  addBalance(CASH, -Rs(amount))
  expenseCount++
}

// ---------- staff ----------
const STAFF = [
  ['Bilal Ahmed', 'Salesman', '0321-9876543', 35000],
  ['Waqar Hussain', 'Helper', '0345-7788990', 22000],
  ['Adnan Malik', 'Salesman', '0300-1122334', 32000]
]
const employees = STAFF.map(([name, role, phone, salary]) =>
  Number(db.prepare(
    `INSERT INTO employees (name, cnic, phone, designation, join_date, salary_type, salary_amount, pay_method, active, created_at)
     VALUES (?,NULL,?,?,?, 'monthly', ?, 'cash', 1, ?)`
  ).run(name, phone, role, iso(dayOffset(between(120, 400))).slice(0, 10), Rs(salary), NOW).lastInsertRowid)
)

// Two advances: one cleared next salary, one spread over months.
const ADVANCES = [
  [employees[0], 8000, 'onetime', 1, 12],
  [employees[1], 30000, 'loan', 5, 20]
]
for (const [empId, amount, kind, months, daysAgo] of ADVANCES) {
  const at = iso(dayOffset(daysAgo))
  const perMonth = Math.ceil(Rs(amount) / months)
  const advId = Number(db.prepare(
    `INSERT INTO employee_advances (employee_id, amount, kind, months, per_month_amount, outstanding, note, account_id, user_id, taken_at)
     VALUES (?,?,?,?,?,?,?,?,?,?)`
  ).run(empId, Rs(amount), kind, months, perMonth, Rs(amount), kind === 'loan' ? 'Family expense' : 'Advance', CASH, ownerId, at).lastInsertRowid)
  db.prepare("INSERT INTO employee_ledger (employee_id, direction, amount, ref_type, ref_id, note, at) VALUES (?, 'out', ?, 'advance', ?, NULL, ?)")
    .run(empId, Rs(amount), advId, at)
  db.prepare(
    `INSERT INTO expenses (category_id, amount, payee, note, account_id, day_id, user_id, at)
     VALUES (?,?,?,?,?,NULL,?,?)`
  ).run(expCat('Staff Advance'), Rs(amount), db.prepare('SELECT name FROM employees WHERE id=?').get(empId).name, 'Advance', CASH, ownerId, at)
  addBalance(CASH, -Rs(amount))
}

// ---------- credit: payments, a schedule, promises ----------
if (creditReceivables.length > 0) {
  // Someone pays part of what they owe.
  const partial = creditReceivables[0]
  const paid = Math.round(partial.amount / 2)
  db.prepare('INSERT INTO credit_payments (receivable_id, amount, discount, account_id, day_id, user_id, at) VALUES (?,?,0,?,NULL,?,?)')
    .run(partial.id, paid, CASH, ownerId, iso(dayOffset(2)))
  db.prepare('UPDATE receivables SET paid_amount = ?, balance = balance - ? WHERE id = ?').run(paid, paid, partial.id)
  db.prepare('UPDATE customers SET balance = balance - ? WHERE id = ?').run(paid, partial.customerId)
  addBalance(CASH, paid)

  // Another converts their balance into a three-month plan.
  if (creditReceivables.length > 1) {
    const r = creditReceivables[1]
    const balance = db.prepare('SELECT balance FROM receivables WHERE id = ?').get(r.id).balance
    // Whole rupees — nobody pays an instalment in paisa.
    const monthly = Math.ceil(balance / 3 / 100) * 100
    const planId = Number(db.prepare(
      `INSERT INTO repayment_plans (receivable_id, months, monthly_amount, down_payment, start_date, due_day,
                                    late_fee_type, late_fee_amount, created_from_balance, status, created_at)
       VALUES (?,3,?,0,?,?, 'none', 0, ?, 'active', ?)`
    ).run(r.id, monthly, iso(dayOffset(10)).slice(0, 10), 5, balance, iso(dayOffset(10))).lastInsertRowid)
    let left = balance
    for (let i = 0; i < 3; i++) {
      const due = new Date()
      due.setMonth(due.getMonth() + i - 1, 5)
      const amt = Math.min(monthly, left)
      left -= amt
      db.prepare('INSERT INTO repayment_dues (plan_id, seq, due_date, amount, paid_amount, status) VALUES (?,?,?,?,0,?)')
        .run(planId, i + 1, due.toISOString().slice(0, 10), amt, i === 0 ? 'pending' : 'pending')
    }
    db.prepare("UPDATE receivables SET mode = 'scheduled' WHERE id = ?").run(r.id)
  }

  // A promise that has already come and gone unpaid.
  if (creditReceivables.length > 2) {
    db.prepare(
      `INSERT INTO promises_to_pay (receivable_id, promised_date, promised_amount, status, note, user_id, made_at)
       VALUES (?,?,?, 'broken', ?, ?, ?)`
    ).run(creditReceivables[2].id, iso(dayOffset(6)).slice(0, 10), Rs(2000), 'Said he would come Friday', ownerId, iso(dayOffset(14)))
    db.prepare("UPDATE customers SET rating = 'slow' WHERE id = ?").run(creditReceivables[2].customerId)
    db.prepare(
      `INSERT INTO follow_ups (receivable_id, channel, outcome, note, user_id, at)
       VALUES (?, 'call', 'no answer', ?, ?, ?)`
    ).run(creditReceivables[2].id, 'Phone rang, no answer', ownerId, iso(dayOffset(4)))
  }
}

// ---------- a return ----------
const returnable = db.prepare(
  `SELECT it.id, it.invoice_id, it.product_id, it.name_snapshot, it.unit_price, it.cost_snapshot
     FROM invoice_items it JOIN invoices i ON i.id = it.invoice_id
    WHERE it.qty >= 1 ORDER BY i.id DESC LIMIT 1`
).get()
if (returnable) {
  const at = iso(dayOffset(1))
  const rid = Number(db.prepare(
    `INSERT INTO returns (invoice_id, kind, refund_amount, refund_profit, account_id, reason, day_id, user_id, at)
     VALUES (?, 'return', ?, ?, ?, ?, NULL, ?, ?)`
  ).run(returnable.invoice_id, returnable.unit_price, -(returnable.unit_price - returnable.cost_snapshot), CASH, 'Faulty on arrival', ownerId, at).lastInsertRowid)
  db.prepare(
    `INSERT INTO return_items (return_id, invoice_item_id, product_id, name_snapshot, qty, unit_price, line_total, cost_snapshot)
     VALUES (?,?,?,?,1,?,?,?)`
  ).run(rid, returnable.id, returnable.product_id, returnable.name_snapshot, returnable.unit_price, returnable.unit_price, returnable.cost_snapshot)
  db.prepare('UPDATE invoice_items SET returned_qty = 1 WHERE id = ?').run(returnable.id)
  db.prepare('UPDATE products SET qty = qty + 1 WHERE id = ?').run(returnable.product_id)
  db.prepare('UPDATE invoices SET total = total - ?, profit = profit - ? WHERE id = ?')
    .run(returnable.unit_price, returnable.unit_price - returnable.cost_snapshot, returnable.invoice_id)
  addBalance(CASH, -returnable.unit_price)
}

// ---------- final sweep to the bank ----------
// A month and a half of takings would otherwise sit in the drawer. Shops bank
// the excess and keep a working float, and Day Close is only worth testing
// against a number someone could actually count.
const drawer = balances.get(CASH) ?? 0
const FLOAT = Rs(between(35, 55) * 1000)
if (drawer > FLOAT) {
  const excess = drawer - FLOAT
  db.prepare(
    `INSERT INTO account_transfers (from_account_id, to_account_id, amount, reason, note, day_id, user_id, at)
     VALUES (?,?,?, 'deposit', 'Cash deposited to bank', NULL, ?, ?)`
  ).run(CASH, accounts['Meezan Bank'], excess, ownerId, iso(dayOffset(1, 19)))
  addBalance(CASH, -excess)
  addBalance(accounts['Meezan Bank'], excess)
}

// ---------- settle balances ----------
for (const [id, bal] of balances) {
  db.prepare('UPDATE accounts SET current_balance = ? WHERE id = ?').run(bal, id)
}

db.exec('COMMIT')

const money = (p) => 'Rs ' + (p / 100).toLocaleString('en-PK')
console.log(`
Seeded "Al-Madina Mobile & Accessories"

  Sign in       Hannan (owner)   PIN 1234
                Bilal (cashier)  PIN 1111

  Items         ${products.length}          Handsets   ${HANDSETS.length}
  Customers     ${customers.length}          Staff      ${employees.length}
  Sales         ${salesCount} bills over 45 days
  Services      ${serviceCount} cash-out / send / load
  Expenses      ${expenseCount}          Deposits   ${deposits} to bank
  Credit        ${creditReceivables.length} outstanding, 1 part-paid, 1 on a plan, 1 broken promise

  Balances      ${accountRows.map(([n]) => `${n} ${money(balances.get(accounts[n]))}`).join('\n                ')}
`)
db.close()
