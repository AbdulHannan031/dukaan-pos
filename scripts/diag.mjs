import { _electron as electron } from 'playwright'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const env = { ...process.env }
delete env.ELECTRON_RUN_AS_NODE
const app = await electron.launch({ args: [ROOT], env, timeout: 30000 })
app.process().stderr.on('data', (d) => process.stderr.write('[main] ' + d))
const win = await app.firstWindow()
win.on('console', (m) => console.log('[renderer]', m.type(), m.text().slice(0, 300)))
win.on('pageerror', (e) => console.log('[pageerror]', e.message.slice(0, 400)))
await win.waitForLoadState('domcontentloaded')
await win.waitForTimeout(3500)
console.log('BODY:', (await win.innerText('body')).slice(0, 200).replace(/\n/g, ' | '))
await app.close()
