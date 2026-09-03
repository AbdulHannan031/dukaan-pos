/**
 * Printing with no printer must fail with a message, not hang. The saved
 * printer is pointed at something that does not exist to force the case.
 */
import { _electron as electron } from 'playwright'
import { DatabaseSync } from 'node:sqlite'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { homedir } from 'node:os'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const DB = join(homedir(), 'Library', 'Application Support', 'Dukaan POS', 'data', 'dukaan.db')

const db = new DatabaseSync(DB)
const prev = db.prepare("SELECT value FROM settings WHERE key='receipt_printer'").get()?.value ?? ''
db.prepare("INSERT INTO settings (key,value) VALUES ('receipt_printer','No Such Printer 9000') ON CONFLICT(key) DO UPDATE SET value=excluded.value").run()
db.close()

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

const started = Date.now()
await win.locator('.scrim.on-top .btn-primary').click()
// Wait for either an error or the button coming back to life.
await win.waitForFunction(
  () => {
    const b = document.querySelector('.scrim.on-top .btn-primary')
    return !!document.querySelector('.scrim.on-top .error-bar') || (b && !b.disabled && !b.textContent.includes('Printing'))
  },
  { timeout: 30000 }
).catch(() => null)
const took = Math.round((Date.now() - started) / 1000)

const err = await win.locator('.scrim.on-top .error-bar').innerText().catch(() => '')
const btn = await win.locator('.scrim.on-top .btn-primary').innerText().catch(() => '')
console.log(`Answered in ${took}s`)
console.log('Message:', err.replace(/\n/g, ' ') || '(none)')
console.log('Button back to normal:', btn.includes('Print') && !btn.includes('Printing'))
await win.screenshot({ path: join(ROOT, 'scripts', 'shots', '47-no-printer.png') })
await app.close()

const db2 = new DatabaseSync(DB)
db2.prepare("UPDATE settings SET value=? WHERE key='receipt_printer'").run(prev)
db2.close()
console.log('Printer setting restored')
