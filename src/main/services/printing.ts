import { BrowserWindow } from 'electron'
import { getSetting } from './settings'

/** Electron page sizes are in microns. */
const mm = (v: number): number => Math.round(v * 1000)

export interface PrinterInfo {
  name: string
  displayName: string
  isDefault: boolean
}

export async function listPrinters(): Promise<PrinterInfo[]> {
  const win = BrowserWindow.getAllWindows()[0]
  if (!win) return []
  const printers = await win.webContents.getPrintersAsync()
  // Electron's PrinterInfo shape varies by version; the default flag lives in
  // options on some platforms, so it is read defensively.
  return printers.map((p) => ({
    name: p.name,
    displayName: p.displayName || p.name,
    isDefault: Boolean((p as unknown as { isDefault?: boolean }).isDefault)
  }))
}

export interface PrintOptions {
  /** 'receipt' or 'label' — which saved printer to use. */
  target?: 'receipt' | 'label'
  widthMm: number
  /** Fixed paper height. Omit for a receipt: the roll is cut to the content. */
  heightMm?: number
  copies?: number
}

/**
 * Prints HTML straight to the configured printer, with no dialog.
 *
 * The page is rendered in a hidden window rather than the app's own window, so
 * printing never disturbs what the cashier is looking at, and the receipt is
 * laid out at true paper width instead of inheriting the screen's.
 */
/** How long to wait for the spooler before giving up. */
const PRINT_TIMEOUT_MS = 20_000

export async function printHtml(html: string, opts: PrintOptions): Promise<void> {
  const deviceName =
    (opts.target === 'label' ? getSetting('label_printer') : getSetting('receipt_printer')) ?? ''

  // Fail fast and say why. Electron's print callback simply never fires when
  // there is nothing to print to, which left the button spinning for ever.
  const printers = await listPrinters()
  if (printers.length === 0) {
    throw new Error('No printer is connected to this computer. Connect one and try again.')
  }
  if (deviceName && !printers.some((p) => p.name === deviceName)) {
    throw new Error(
      `The saved printer "${deviceName}" is not available. Pick another one under Settings → Printer.`
    )
  }

  const win = new BrowserWindow({
    show: false,
    // JavaScript stays on: the paper length is measured inside this window
    // before printing, and executeJavaScript never resolves without it — which
    // left the Print button spinning for ever. The document is our own
    // generated HTML from a data: URL and contains no scripts.
    webPreferences: { offscreen: false, javascript: true, sandbox: true }
  })

  try {
    await win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`)

    // A roll has no page height — it feeds until the cut. Asking for a fixed
    // 200 mm page made the printer spit out 200 mm for a four-line receipt, so
    // the real content height is measured and used instead.
    let heightMm = opts.heightMm
    if (heightMm === undefined) {
      const px = (await win.webContents.executeJavaScript(
        'Math.ceil(document.documentElement.getBoundingClientRect().height)'
      )) as number
      // CSS pixels are 96 to the inch. A few millimetres are added for the cut.
      heightMm = Math.max(Math.ceil((px * 25.4) / 96) + 6, 25)
      console.log(`[print] content ${px}px → ${heightMm}mm of paper`)
    }

    await new Promise<void>((resolve, reject) => {
      // The callback is not guaranteed to fire — a printer that is switched
      // off, out of paper or gone from the network can leave it pending — so
      // the wait is bounded and the user gets an answer either way.
      let settled = false
      const timer = setTimeout(() => {
        if (settled) return
        settled = true
        reject(
          new Error(
            'The printer did not respond. Check it is switched on, has paper, and is connected.'
          )
        )
      }, PRINT_TIMEOUT_MS)

      const finish = (err?: Error): void => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        if (err) reject(err)
        else resolve()
      }

      try {
        win.webContents.print(
          {
            silent: true,
            printBackground: true,
            // An empty deviceName lets the OS use its default printer, which is
            // the sane fallback before anyone has been into Settings.
            ...(deviceName ? { deviceName } : {}),
            margins: { marginType: 'none' },
            copies: opts.copies ?? 1,
            pageSize: { width: mm(opts.widthMm), height: mm(heightMm) }
          },
          (success, failureReason) => {
            finish(success ? undefined : new Error(failureReason || 'The printer refused the job.'))
          }
        )
      } catch (err) {
        finish(err instanceof Error ? err : new Error(String(err)))
      }
    })
  } finally {
    // Give the spooler a moment to take the job before the window goes away.
    // This runs on failure too, so a hidden window is never left behind.
    setTimeout(() => {
      if (!win.isDestroyed()) win.destroy()
    }, 3000)
  }
}
