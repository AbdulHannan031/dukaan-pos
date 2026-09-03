/** Activating during the trial — the case a shop hits when they buy on day one. */
import { _electron as electron } from 'playwright'
import { execFileSync } from 'node:child_process'
import { writeFileSync, rmSync, existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { homedir, platform } from 'node:os'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const USER_DATA =
  platform() === 'win32'
    ? join(process.env.APPDATA ?? '', 'Dukaan POS')
    : join(homedir(), 'Library', 'Application Support', 'Dukaan POS')
const LICENSE = join(USER_DATA, 'license.json')

const key = execFileSync('node', [join(ROOT, 'scripts', 'make-license.mjs'), '--shop', 'Al-Madina Mobile'], {
  encoding: 'utf8'
}).trim().split('\n').pop().trim()

// A trial that started today: still valid, days remaining.
writeFileSync(LICENSE, JSON.stringify({ trialStartedAt: new Date().toISOString() }))

const env = { ...process.env }
delete env.ELECTRON_RUN_AS_NODE
const app = await electron.launch({ args: [ROOT], env, timeout: 30000 })
const win = await app.firstWindow()
await win.waitForLoadState('domcontentloaded')
await win.waitForTimeout(2500)

const results = []
const check = async (n, f) => {
  try { results.push({ ok: true, n, note: (await f()) ?? '' }) }
  catch (e) { results.push({ ok: false, n, note: (e.message ?? String(e)).split('\n')[0].slice(0, 110) }) }
}
const body = async () => (await win.innerText('body')).toLowerCase()

// Sign in first — the trial pill lives in the app header.
await win.getByText('Hannan', { exact: false }).first().click()
for (const d of '1234') {
  await win.locator('.numpad button', { hasText: new RegExp(`^${d}$`) }).first().click()
  await win.waitForTimeout(90)
}
await win.waitForTimeout(1200)

await check('Trial pill is shown and says Activate', async () => {
  // The header renders after the licence status resolves, so wait for it
  // rather than sampling the page at a fixed moment.
  await win.locator('.pill', { hasText: 'Trial' }).first().waitFor({ state: 'visible', timeout: 8000 })
  const t = await body()
  if (!t.includes('trial')) throw new Error('no trial indicator')
  if (!t.includes('activate')) throw new Error('trial pill does not offer activation')
  return 'pill offers activation'
})

await check('Trial pill opens the activation dialog', async () => {
  await win.locator('.pill', { hasText: 'Trial' }).first().click()
  await win.waitForTimeout(600)
  const t = await body()
  if (!t.includes('your computer id')) throw new Error('dialog did not open')
  if (!t.includes('later')) throw new Error('no way to dismiss during trial')
  return 'dialog opens and is dismissable'
})
await win.screenshot({ path: join(ROOT, 'scripts', 'shots', '18-activate-in-trial.png') })

await check('A key activates without waiting for the trial to end', async () => {
  await win.locator('#key').fill(key)
  await win.locator('.modal .btn-confirm').first().click()
  await win.waitForTimeout(1500)
  const t = await body()
  if (t.includes('trial ·')) throw new Error('still showing the trial pill')
  return 'activated during trial'
})

await check('Settings shows the licence as activated', async () => {
  await win.locator('.rail-item', { hasText: 'Settings' }).first().click()
  await win.waitForTimeout(900)
  const t = await body()
  if (!t.includes('licence')) throw new Error('no licence section in Settings')
  if (!t.includes('activated')) throw new Error('licence not reported as activated')
  if (!t.includes('al-madina mobile')) throw new Error('licensed shop name not shown')
  return 'settings reports the licence'
})
await win.screenshot({ path: join(ROOT, 'scripts', 'shots', '19-settings-licence.png') })

await app.close()
if (existsSync(LICENSE)) rmSync(LICENSE)

const passed = results.filter((r) => r.ok).length
console.log('\n' + '─'.repeat(66))
for (const r of results) console.log(`${r.ok ? ' PASS ' : ' FAIL '} ${r.n}${r.note ? `  — ${r.note}` : ''}`)
console.log('─'.repeat(66))
console.log(`${passed}/${results.length} passed\n`)
process.exit(passed === results.length ? 0 : 1)
