/**
 * Runs the newly packaged build against the data an older version left behind.
 * If an upgrade were going to lose the shop's history, this is where it shows.
 */
import { _electron as electron } from 'playwright'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const APP = join(ROOT, 'release', 'mac', 'Dukaan POS.app', 'Contents', 'MacOS', 'Dukaan POS')
const env = { ...process.env }
delete env.ELECTRON_RUN_AS_NODE

const app = await electron.launch({ executablePath: APP, env, timeout: 40000 })
const win = await app.firstWindow()
await win.waitForLoadState('domcontentloaded')
await win.waitForTimeout(3000)

const body = await win.innerText('body')
const version = await app.evaluate(({ app }) => app.getVersion())
const dataDir = await app.evaluate(({ app }) => app.getPath('userData'))
console.log('Packaged version :', version)
console.log('Data folder      :', dataDir)
console.log('Opens on setup?  :', body.includes('Shop Details') ? 'YES — data was lost' : 'no')
console.log('Sees the users   :', body.includes('Hannan') && body.includes('Bilal') ? 'yes' : 'no')

// Sign in and confirm the history is really there.
await win.getByText('Hannan', { exact: false }).first().click()
for (const d of '1234') {
  await win.locator('.numpad button', { hasText: new RegExp(`^${d}$`) }).first().click()
  await win.waitForTimeout(90)
}
await win.waitForTimeout(1500)
await win.locator('.rail-item', { hasText: 'Sales History' }).first().click()
await win.waitForTimeout(1500)
const rows = await win.locator('.dt tbody tr').count()
console.log('Bills visible    :', rows)
await win.screenshot({ path: join(ROOT, 'scripts', 'shots', '48-upgraded.png') })
await app.close()
