# 4. Tech Stack

Cross-platform: **development and testing on macOS, production deployment on
Windows.** That decision rules the stack.

| Layer | Choice | Why |
|---|---|---|
| Shell | **Electron** + React + TypeScript + Vite | Genuinely cross-platform — same code runs on the Mac used for development and the Windows PC in the shop. Bundles its own Chromium, so no WebView2 dependency on older Windows machines. Its silent-print API talks to CUPS on macOS and the Windows print spooler through the same call. |
| Database | **SQLite via `node:sqlite`**, WAL mode | Built into Electron's bundled Node 24 — no native module, no node-gyp, no rebuild against each Electron version, and nothing to compile on the shop's machine. (better-sqlite3 was the original choice; it additionally refuses to build from a path containing a space, which this project's folder has.) Fully offline, one file, and WAL survives a hard power cut mid-write. |
| Queries | Plain SQL in small service modules, with a hand-rolled migration runner | The schema is large and evolving; numbered `.sql` files applied in one transaction each are easier to reason about than generated migrations, and they are bundled into the build as strings so a packaged app has no file paths to get wrong. |
| State | Zustand (or React context) | Small app; no need for heavier machinery. |
| Barcodes | bwip-js | Code128, EAN-13, and QR rendered locally, no internet needed. |
| Printing | **Raw ESC/POS** to the Speed-X SP-650UL, sent through the OS print queue | **USB**, with the bytes handed to the OS print queue as raw data — `lp -o raw` on macOS, winspool RAW on Windows. Identical output on both, and the Mac can print to the real printer during development. Going through the spooler rather than libusb avoids replacing the vendor driver with WinUSB on the shop machine. Electron silent print is the second backend, for A4/A5 documents. |
| Drawer kick | `ESC p 0 25 250` appended to the receipt job | Same job as the receipt, no separate connection; harmless when no drawer is attached. |
| Packaging | electron-builder | `.dmg` for the dev Mac, NSIS `.exe` installer for the shop. |

## Why not Tauri

Tauri is lighter, but it depends on the system WebView — WebView2 on Windows,
which is a real problem on Windows 7/8 shop machines, and WKWebView on macOS.
That means two different rendering engines to test against and a fragile print
path. Electron ships one engine everywhere.

## Cross-platform specifics

**Paths.** Never hard-code separators. Database, backups, and logs live under
`app.getPath('userData')` — `~/Library/Application Support/POSSystem` on macOS,
`%APPDATA%\POSSystem` on Windows.

**Printer names differ** between the two machines, so the printer selection
lives in settings and is stored **per machine**, not in the shared database.
`webContents.getPrintersAsync()` populates the dropdown on both platforms.

**Building the Windows installer from a Mac.** electron-builder can produce an
unsigned NSIS `.exe` from macOS, but the reliable path is a GitHub Actions
Windows runner producing the installer on every tagged release. Set that up in
Phase 1, before it becomes urgent.

## Scaling note

This is designed for one counter on one machine. If a second counter is ever
added, the clean path is a small LAN service (Postgres, or the same SQLite
behind a local HTTP API). The schema already carries `terminal_id` and UTC
timestamps so that migration stays boring.
