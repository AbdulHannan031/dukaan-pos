import { app, BrowserWindow, ipcMain, dialog } from 'electron'
import { join } from 'node:path'
import { existsSync } from 'node:fs'
import { scryptSync, timingSafeEqual } from 'node:crypto'
import { SERVICE_PIN_HASH, SERVICE_PIN_SALT } from './pin'
import * as store from './db'

let unlocked = false

/** The PIN is compiled in, so a shop cannot read it out of their own database. */
function checkPin(pin: string): boolean {
  const attempt = Buffer.from(scryptSync(pin, SERVICE_PIN_SALT, 64).toString('hex'), 'hex')
  const stored = Buffer.from(SERVICE_PIN_HASH, 'hex')
  return attempt.length === stored.length && timingSafeEqual(attempt, stored)
}

function guard<T>(fn: () => T): T {
  if (!unlocked) throw new Error('Locked')
  return fn()
}

function handle<T>(channel: string, fn: (p: any) => T | Promise<T>): void {
  ipcMain.handle(channel, async (_e, p) => {
    try {
      return { ok: true, data: await fn(p) }
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) }
    }
  })
}

function createWindow(): void {
  const icon = app.isPackaged ? undefined : join(process.cwd(), 'build/icon-service.png')
  const win = new BrowserWindow({
    width: 1360,
    height: 880,
    minWidth: 1000,
    minHeight: 640,
    show: false,
    backgroundColor: '#0b1220',
    title: 'Dukaan POS — Service Console',
    ...(icon && existsSync(icon) ? { icon } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false
    }
  })
  win.on('ready-to-show', () => win.show())

  const devUrl = process.env['ELECTRON_RENDERER_URL']
  if (devUrl) win.loadURL(devUrl)
  else win.loadFile(join(__dirname, '../renderer/index.html'))
}

app.whenReady().then(() => {
  handle('svc:unlock', (p: { pin: string }) => {
    unlocked = checkPin(p.pin)
    if (!unlocked) throw new Error('Wrong PIN')
    return true
  })
  handle('svc:locked', () => !unlocked)
  handle('svc:lock', () => {
    unlocked = false
    store.close()
    return true
  })

  handle('svc:candidates', () => guard(() => store.likelyPaths()))
  handle('svc:open', (p: { path: string }) => guard(() => store.open(p.path)))
  handle('svc:tables', () => guard(() => store.tables()))
  handle('svc:columns', (p: { table: string }) => guard(() => store.columns(p.table)))
  handle('svc:rows', (p: any) => guard(() => store.rows(p.table, p)))
  handle('svc:update', (p: { table: string; rowid: number; values: Record<string, unknown> }) =>
    guard(() => store.updateRow(p.table, p.rowid, p.values))
  )
  handle('svc:insert', (p: { table: string; values: Record<string, unknown> }) =>
    guard(() => store.insertRow(p.table, p.values))
  )
  handle('svc:delete', (p: { table: string; rowid: number }) => guard(() => store.deleteRow(p.table, p.rowid)))
  handle('svc:sql', (p: { sql: string }) => guard(() => store.runSql(p.sql)))
  handle('svc:backup', () => guard(() => store.backup()))
  handle('svc:backups', () => guard(() => store.listBackups()))

  ipcMain.handle('svc:browse', async () => {
    if (!unlocked) return { ok: false, error: 'Locked' }
    const res = await dialog.showOpenDialog({
      title: 'Open a POS database',
      properties: ['openFile'],
      filters: [{ name: 'SQLite database', extensions: ['db', 'sqlite', 'sqlite3'] }]
    })
    return { ok: true, data: res.canceled ? null : res.filePaths[0] }
  })

  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  store.close()
  if (process.platform !== 'darwin') app.quit()
})
