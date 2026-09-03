/** Drives the Service Console: PIN gate, browsing, editing, deleting, SQL. */
import { _electron as electron } from 'playwright'
import { DatabaseSync } from 'node:sqlite'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { homedir, platform } from 'node:os'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const DB =
  platform() === 'win32'
    ? join(process.env.APPDATA ?? '', 'Dukaan POS', 'data', 'dukaan.db')
    : join(homedir(), 'Library', 'Application Support', 'Dukaan POS', 'data', 'dukaan.db')

const results = []
const check = async (n, f) => {
  try { results.push({ ok: true, n, note: (await f()) ?? '' }) }
  catch (e) { results.push({ ok: false, n, note: (e.message ?? String(e)).split('\n')[0].slice(0, 110) }) }
}

const env = { ...process.env }
delete env.ELECTRON_RUN_AS_NODE
const app = await electron.launch({
  args: [join(ROOT, 'out-service', 'main', 'index.js')],
  env,
  timeout: 30000
})
const win = await app.firstWindow()
await win.waitForLoadState('domcontentloaded')
await win.waitForTimeout(2000)
const body = async () => (await win.innerText('body')).toLowerCase()

await check('Locked until the service PIN is entered', async () => {
  const t = await body()
  if (!t.includes('service console')) throw new Error('lock screen missing')
  if (!t.includes('service pin')) throw new Error('no PIN prompt')
  return 'lock screen shown'
})

await check('A wrong PIN is refused', async () => {
  await win.locator('#pin').fill('0000')
  await win.locator('button', { hasText: 'Unlock' }).click()
  await win.waitForTimeout(600)
  if (!(await body()).includes('wrong pin')) throw new Error('wrong PIN was not refused')
  return 'refused'
})

await check('The service PIN unlocks it', async () => {
  await win.locator('#pin').fill('0308')
  await win.locator('button', { hasText: 'Unlock' }).click()
  await win.waitForTimeout(1200)
  const t = await body()
  if (t.includes('service pin')) throw new Error('still locked')
  return 'unlocked'
})
await win.screenshot({ path: join(ROOT, 'scripts', 'shots', '21-service-open.png') })

await check('It finds the shop database and lists every table', async () => {
  const btn = win.locator('.lock-card .btn').first()
  if (await btn.isVisible().catch(() => false)) {
    await btn.click()
    await win.waitForTimeout(1000)
  }
  const side = await win.locator('.side-list').innerText()
  for (const t of ['invoices', 'products', 'customers', 'receivables', 'employees']) {
    if (!side.includes(t)) throw new Error(`table ${t} not listed`)
  }
  return `${side.split('\n').filter(Boolean).length / 2} tables`
})

await check('A table opens and shows rows', async () => {
  await win.locator('.tbl-btn', { hasText: 'products' }).first().click()
  await win.waitForTimeout(900)
  const rows = await win.locator('.grid tbody tr').count()
  if (rows === 0) throw new Error('no rows shown')
  return `${rows} rows`
})
await win.screenshot({ path: join(ROOT, 'scripts', 'shots', '22-service-table.png') })

await check('Search filters across columns', async () => {
  await win.locator('.bar input').fill('Charger')
  await win.waitForTimeout(900)
  const text = await win.locator('.grid tbody').innerText()
  if (!text.toLowerCase().includes('charger')) throw new Error('search returned nothing')
  await win.locator('.bar input').fill('')
  await win.waitForTimeout(700)
  return 'search works'
})

await check('Editing a row writes to the database', async () => {
  await win.locator('.grid tbody tr').first().locator('button', { hasText: 'Edit' }).click()
  await win.waitForTimeout(500)
  await win.locator('#f-name').fill('EDITED BY SERVICE')
  await win.locator('button', { hasText: 'Save' }).click()
  await win.waitForTimeout(1200)
  const db = new DatabaseSync(DB)
  const n = db.prepare("SELECT COUNT(*) n FROM products WHERE name = 'EDITED BY SERVICE'").get().n
  db.close()
  if (n !== 1) throw new Error('the edit did not reach the database')
  return 'row updated on disk'
})

await check('A backup is taken before writing', async () => {
  const { readdirSync } = await import('node:fs')
  const dir = join(dirname(DB), 'service-backups')
  const files = readdirSync(dir).filter((f) => f.endsWith('.db'))
  if (files.length === 0) throw new Error('no backup was written before the edit')
  return `${files.length} backup(s) on disk`
})

await check('SQL runs and reports rows', async () => {
  await win.locator('button', { hasText: 'SQL' }).first().click()
  await win.waitForTimeout(500)
  await win.locator('textarea').fill('SELECT no, total FROM invoices ORDER BY id DESC LIMIT 5')
  await win.locator('.modal .btn-primary', { hasText: 'Run' }).click()
  await win.waitForTimeout(1000)
  if (!(await body()).includes('5 rows')) throw new Error('query did not report rows')
  return 'query ran'
})
await win.screenshot({ path: join(ROOT, 'scripts', 'shots', '23-service-sql.png') })

await app.close()

const passed = results.filter((r) => r.ok).length
console.log('\n' + '─'.repeat(70))
for (const r of results) console.log(`${r.ok ? ' PASS ' : ' FAIL '} ${r.n}${r.note ? `  — ${r.note}` : ''}`)
console.log('─'.repeat(70))
console.log(`${passed}/${results.length} passed\n`)
process.exit(passed === results.length ? 0 : 1)
