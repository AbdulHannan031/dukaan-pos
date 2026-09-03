/**
 * Proves activation actually gates the app: expires the trial, checks the
 * activation screen appears, rejects a tampered key, then accepts a real one.
 */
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

const results = []
const check = async (name, fn) => {
  try {
    results.push({ ok: true, name, note: (await fn()) ?? '' })
  } catch (e) {
    results.push({ ok: false, name, note: (e.message ?? String(e)).split('\n')[0].slice(0, 110) })
  }
}

// Mint a real key, and make a tampered copy of it.
const out = execFileSync('node', [join(ROOT, 'scripts', 'make-license.mjs'), '--shop', 'Test Shop'], {
  encoding: 'utf8'
})
const realKey = out.trim().split('\n').pop().trim()
const parts = realKey.split('.')
const tampered = `${parts[0]}.${Buffer.from(
  JSON.stringify({ shop: 'Pirated Shop', machine: null, issued: '2026-01-01', expires: null, id: 'ffffffff' })
).toString('base64url')}.${parts[2]}`

// Age the trial past its limit.
writeFileSync(LICENSE, JSON.stringify({ trialStartedAt: new Date(Date.now() - 30 * 86_400_000).toISOString() }))

const env = { ...process.env }
delete env.ELECTRON_RUN_AS_NODE
const app = await electron.launch({ args: [ROOT], env, timeout: 30000 })
const win = await app.firstWindow()
await win.waitForLoadState('domcontentloaded')
await win.waitForTimeout(2500)

// Labels are uppercased by CSS and innerText returns rendered text.
const body = async () => (await win.innerText('body')).toLowerCase()

await check('Expired trial blocks the app', async () => {
  const t = await body()
  if (!t.includes('activate dukaan pos')) throw new Error('activation screen did not appear')
  if (!t.includes('your computer id')) throw new Error('machine ID not shown')
  return 'activation screen shown'
})
await win.screenshot({ path: join(ROOT, 'scripts', 'shots', '15-activation.png') })

await check('A tampered key is rejected', async () => {
  await win.locator('#key').fill(tampered)
  await win.locator('button', { hasText: 'Activate' }).first().click()
  await win.waitForTimeout(800)
  const t = await body()
  if (!t.includes('not valid')) throw new Error(`expected rejection, saw: ${t.slice(0, 120)}`)
  return 'signature check held'
})

await check('Rubbish text is rejected clearly', async () => {
  await win.locator('#key').fill('ABCD-1234-EFGH-5678')
  await win.locator('button', { hasText: 'Activate' }).first().click()
  await win.waitForTimeout(700)
  if (!(await body()).includes('does not look like a product key')) throw new Error('no clear message')
  return 'plain error shown'
})

await check('A valid key activates', async () => {
  await win.locator('#key').fill(realKey)
  await win.locator('button', { hasText: 'Activate' }).first().click()
  await win.waitForTimeout(1500)
  if ((await body()).includes('activate dukaan pos')) throw new Error('still on the activation screen')
  return 'app unlocked'
})
await win.screenshot({ path: join(ROOT, 'scripts', 'shots', '16-activated.png') })

await app.close()

// Leave the machine in a clean state for the next run.
if (existsSync(LICENSE)) rmSync(LICENSE)

const passed = results.filter((r) => r.ok).length
console.log('\n' + '─'.repeat(66))
for (const r of results) console.log(`${r.ok ? ' PASS ' : ' FAIL '} ${r.name}${r.note ? `  — ${r.note}` : ''}`)
console.log('─'.repeat(66))
console.log(`${passed}/${results.length} passed\n`)
process.exit(passed === results.length ? 0 : 1)
