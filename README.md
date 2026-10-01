<div align="center">

# Dukaan POS

### Offline Point of Sale for Mobile, Accessories and PCO Shops

A complete desktop POS for Pakistani retail counters. It handles retail stock, handsets tracked
by IMEI, udhaar and monthly instalments, EasyPaisa and JazzCash cash-out, staff payroll and shop
expenses. It runs fully offline on Windows and macOS. No internet, no GST, no monthly fee.

[![Platform](https://img.shields.io/badge/platform-Windows%20%7C%20macOS-2563eb)](#download)
[![Release](https://img.shields.io/badge/release-v0.4.0-16a34a)](https://github.com/AbdulHannan031/dukaan-pos/releases/latest)
[![Licence](https://img.shields.io/badge/licence-MIT-6366f1)](LICENSE)
[![Offline](https://img.shields.io/badge/works-100%25%20offline-0f172a)](#why-it-runs-offline)

### Watch the 52 second demo

<video src="https://github.com/AbdulHannan031/dukaan-pos/raw/main/docs/dukaan-pos-demo.mp4" width="880" controls muted playsinline></video>

<a href="https://github.com/AbdulHannan031/dukaan-pos/releases/latest/download/Dukaan-POS-demo.mp4">
  <img src="docs/screenshots/02-dashboard.png" alt="Watch the Dukaan POS demo" width="900">
</a>

<sub>Player not loading? <a href="https://github.com/AbdulHannan031/dukaan-pos/releases/latest/download/Dukaan-POS-demo.mp4">Click the screenshot above</a> to play the 52 second walkthrough.</sub>

</div>

---

## About the project

Most shops of this kind still run on a register book, or on POS software written for
supermarkets that does not fit how they trade. A single counter here sells accessories at
negotiated prices, sells phones on instalments with a guarantor, gives udhaar to regulars,
takes EasyPaisa cash-out commissions, and pays staff salaries with advances deducted. Those are
five different kinds of bookkeeping happening at one till.

Dukaan POS puts all of them in one application, keeps every rupee in a single local database,
and works without an internet connection because bazaar internet cannot be relied on.

---

## Download

| Platform | File | |
|---|---|---|
| **Windows 10 / 11** | [Dukaan-POS-Setup-0.4.0.exe](https://github.com/AbdulHannan031/dukaan-pos/releases/latest/download/Dukaan-POS-Setup-0.4.0.exe) | Installer, recommended |
| **Windows (portable)** | [Dukaan-POS-Portable-0.4.0.zip](https://github.com/AbdulHannan031/dukaan-pos/releases/latest/download/Dukaan-POS-Portable-0.4.0.zip) | Unzip and run, no install |
| **macOS (Apple Silicon)** | [Dukaan-POS-0.4.0-arm64.dmg](https://github.com/AbdulHannan031/dukaan-pos/releases/latest/download/Dukaan-POS-0.4.0-arm64.dmg) | M1, M2, M3, M4 |
| **macOS (Intel)** | [Dukaan-POS-0.4.0-x64.dmg](https://github.com/AbdulHannan031/dukaan-pos/releases/latest/download/Dukaan-POS-0.4.0-x64.dmg) | |
| **Service Console** | [Dukaan-Service-Console-Setup-0.4.0.exe](https://github.com/AbdulHannan031/dukaan-pos/releases/latest/download/Dukaan-Service-Console-Setup-0.4.0.exe) | Support tool, [see below](#service-console) |

All releases: **[github.com/AbdulHannan031/dukaan-pos/releases](https://github.com/AbdulHannan031/dukaan-pos/releases)**

### Activation key

The app runs a 14 day trial and then asks for a product key. Use this one. It never expires and
works on any number of computers.

```
DKN1.eyJzaG9wIjoiRHVrYWFuIFBPUyBDb21tdW5pdHkiLCJtYWNoaW5lIjpudWxsLCJpc3N1ZWQiOiIyMDI2LTA5LTAzIiwiZXhwaXJlcyI6bnVsbCwiaWQiOiIzYWExMTIxNiJ9.YNbOKt1gZ4doMwNKki2wDBEcSa65LRGZ8DabbI-CWgjRdeju4f0G3Nz5jTdV1TEmANnlYBZ_JdNGO35nkJjiAA
```

Paste it into **Settings → Licence → Activate**, or click *Activate* in the trial banner at the
top of the screen. The key is checked offline against a public key built into the app, so
nothing is sent over the network.

<img src="docs/screenshots/16-activation.png" alt="Activation screen" width="720">

### About the installer warning

The installers are not code signed. Windows SmartScreen will show *"Windows protected your PC"*
and macOS will say the app is from an unidentified developer. This means no certificate was
purchased. It is not a virus detection.

* **Windows**: click **More info**, then **Run anyway**
* **macOS**: right click the app, choose **Open**, then **Open** again

Checksums are published with every release if you want to verify the download.

---

## Why it runs offline

Shop internet in a bazaar is unreliable and often comes from a shared mobile hotspot. A POS that
stalls when the connection drops is worse than a register book, so nothing in this app needs a
network. The database, printing, reports and licensing all run on the machine itself. There is
no server to rent and no subscription that can lapse.

The whole shop lives in one SQLite file. Copy it to a USB stick and that copy is a working
backup.

---

## What it does

### Billing built for negotiated prices

Nothing in this kind of shop sells at a fixed rate. The customer always asks for a discount, so
every item carries a selling price and a protected floor price. The cashier can negotiate freely
between the two. The floor price is printed on the product card so the salesman knows his limit
without asking the owner, and every override is recorded and shows up in the reports.

Barcode scanning is always live. Scan anywhere on the screen and the item is added without
clicking into a field first. Items that came without a printed barcode get a generated code that
prints as a sticker.

<img src="docs/screenshots/03-billing.png" alt="Billing screen with change due" width="900">

Out of stock items are struck through and cannot be billed. The app says why instead of failing
quietly.

<img src="docs/screenshots/05-out-of-stock.png" alt="Out of stock handling" width="900">

### Handsets tracked one by one

Phones are not a stock quantity. Each set is recorded on its own with its IMEI, colour,
condition and the price actually paid for it, so profit per handset is exact rather than
averaged across a batch. The shop can also buy used sets from walk-in customers, which creates
the handset record and pays cash out of the drawer in one step.

Handsets are also counted apart from the rest of the counter. One phone can carry more margin
than a week of accessories, so a single figure tells the owner nothing: a good day for chargers
and cables disappears next to one Redmi, and a day with no phones looks like a collapse. The
dashboard gives mobile sets their own tile, and the profit and loss splits them from everything
else.

A set can be corrected while it is still in stock. Once it is sold its cost is already counted
in a bill's profit, so it is locked rather than allowed to rewrite figures the shop has seen.

### Udhaar and instalments

Credit and instalments are the same debt in this app. The only difference is whether a payment
schedule is attached to it. A customer can pay later in full, or ask to convert what they owe
into monthly payments at any point. Both record what the debt was for, and the original receipt
stays attached to it.

Not every debt comes from a bill. A shop lends cash, and lends things that were never stock at
all: a charger off the owner's own desk, a fan, a tool. Both are recorded against the customer,
and lending cash takes it out of the drawer without touching profit, because the money is owed
back rather than spent.

A plan that began before the software was installed can be entered on its real dates, with the
amount already paid. A customer three months into a six month plan arrives three months in, with
those months ruled off. Money paid before the software existed is written onto the debt rather
than recorded as payments: inventing drawer movements for cash that never passed through these
accounts would break every day close since.

The instalments screen is a collection list rather than a table. It shows who is overdue, who is
due this week, how much there is to collect today, and puts a one tap **Collect** button on
every row.

<img src="docs/screenshots/06-installments.png" alt="Collecting an instalment" width="900">

Clicking a customer opens the month by month record: what was due, what came in, what is left
for that month, and the running balance.

<img src="docs/screenshots/07-plan-detail.png" alt="Month by month instalment record" width="900">

Part payments are normal in this trade, so they produce their own slip showing the total, the
amount paid and the amount remaining. That way there is nothing to argue about next month.

### Money services

EasyPaisa and JazzCash cash-out, money transfer, bill payment and mobile load, with commission
slabs the owner can edit. Wallet balances are not tracked in the app because those are held by
the provider, but every rupee that moves in or out of the drawer is.

<img src="docs/screenshots/08-cash-out.png" alt="Cash out and money services" width="900">

### Inventory that stays honest

Stocked goods use moving average costing and handsets use their actual cost. Stock can never go
below zero. Each card shows the quantity, the floor price, and cost times stock in blue. One
figure sits at the top of the page: what the shop's stock is currently worth.

<img src="docs/screenshots/04-inventory.png" alt="Inventory with stock value" width="900">

### Staff, payroll and advances

Employees, payroll and advances are three separate screens rather than one crowded page. Staff
take advances against their salary during the month, and at payout those are deducted
automatically so the figure on screen is what the employee is actually handed. There is no
attendance clock. The owner enters days worked at payout, which is how these shops already
operate.

<img src="docs/screenshots/09-payroll.png" alt="Payroll" width="900">

### Reports for the owner only

Daily, weekly, monthly and date range reporting, down to individual products. Lines sold below
cost appear in red. Cost and profit figures are visible to the owner and to nobody else, so a
cashier signed into the same machine sees a smaller application.

Mobile sets and everything else can be read entirely apart. A switch at the top of the reports
drives the period summary, the product breakdown and the top sellers, and there is a separate
list of every handset sold: model, IMEI, cost, what it went out at, profit and who bought it. A
phone is not a product line, so the mobile report is a list of sets rather than a total by
model.

<img src="docs/screenshots/10-reports.png" alt="Reports" width="900">

### Day close

Count the drawer and the wallets at the end of the day. The app compares what should be there
against what was counted and names the difference.

<img src="docs/screenshots/11-day-close.png" alt="Day close" width="900">

### Returns and exchange

Find the bill by number or by scanning the receipt, then return or exchange lines from it. Stock,
cash and profit all reverse together.

A return is counted on the day it comes back, not on the day the goods went out. The bill is left
exactly as it was issued. Writing the refund back onto the original bill moved money backwards in
time: goods sold on the 23rd and returned on the 25th made the 23rd's takings shrink two days
later, so a day that had been counted and closed no longer matched its own report.

<img src="docs/screenshots/14-returns.png" alt="Return and exchange" width="900">

---

## Roles

Two roles ship by default. The difference is enforced in the main process, not just hidden in
the interface, so calling an inventory channel directly as a cashier is rejected.

| | Owner | Cashier |
|---|:---:|:---:|
| Billing and discounts within the floor price | ✅ | ✅ |
| Give udhaar, take payments | ✅ | ✅ |
| Returns and exchange | ✅ | ✅ |
| Cash out and money services | ✅ | ✅ |
| Day close | ✅ | ✅ |
| Print barcode labels | ✅ | ✅ |
| Add or edit items, stock, categories | ✅ | ❌ |
| Add handsets, buy used sets | ✅ | ❌ |
| Cost prices, profit, reports | ✅ | ❌ |
| Payroll, employees, expenses | ✅ | ❌ |
| Settings and licensing | ✅ | ❌ |

<img src="docs/screenshots/17-cashier-view.png" alt="The cashier's view" width="900">

---

## Printing

Receipts, instalment slips, payment slips and barcode labels print through the operating
system's printer spooler, so any printer the computer can see will work, thermal or otherwise.
It was built and tested against a Speed-X SP-650UL 3 inch thermal printer over USB.

Four things that matter on a real counter:

* **Preview before every print.** What is on screen is what comes out of the printer. The preview
  and the print job share one stylesheet instead of two that drift apart.
* **Paper is measured, not guessed.** The job is rendered, its real height is measured, and the
  page is cut to fit. An eight line receipt does not eject a foot of paper.
* **No printer does not mean no response.** If nothing is connected the app says so in about a
  second instead of freezing on a spinner.
* **Awkward printers have a way out.** Thermal drivers disagree about custom paper sizes, and some
  answer a perfectly good receipt with a blank strip. Each printer gets its own setting, and a
  **Try Every Setting** button prints one test slip per setting so you can keep whichever works.

### When the driver will not cooperate

Some thermal printers accept a print job and feed a few blank millimetres, whatever page size they
are offered. For those there is a fourth setting, **Direct to printer**, which leaves the driver
out of it: the receipt is rasterised at the print head's own 576 dot width and sent to the printer
in ESC/POS, its native language. On Windows the bytes go through the spooler's RAW mode, so no
extra driver is installed. It cannot clip an edge, wastes no paper, and cuts by itself.

Developed against a Black Copper BC-87AC, which does exactly this and prints perfectly once spoken
to directly.

### Calibrating the printable area

A thermal head cannot reach the full width of the roll, and the strip it can reach is not in the
same place on every model, which is why centring the slip fixes one printer and clips another.
Rather than guess, **Test Print** puts a ruler on the paper. Whatever numbers survive are the
printer's real printable strip; enter the first one and the width under Settings → Receipt. This
does not apply on the direct route, where the head starts at its own first printable dot.

### What prints on the slip

Settings → Receipt controls the shop name, address and phone number, and the return and exchange
note is two lines of editable text rather than something baked into the app.

<img src="docs/screenshots/12-receipt-preview.png" alt="Receipt preview" width="820">

Barcode labels print to a roll with the shop name, a Code128 barcode, the item code and the
price.

<img src="docs/screenshots/13-labels.png" alt="Barcode labels" width="420">

---

## Service Console

A separate application for on-site support. It is locked behind a PIN and opens any shop's
database directly, so a technician can browse and edit every table or run SQL against it. It
exists so a shop's data can be fixed on the spot instead of over the phone.

<img src="docs/screenshots/15-service-console.png" alt="Service console" width="900">

Set your own PIN before you distribute it:

```bash
npm run service:pin -- 1234
npm run dist:service
```

> Give this to technicians, not to shops.

---

## Hardware

| Device | Notes |
|---|---|
| Thermal receipt printer | 80 mm. Built and tested on a Speed-X SP-650UL over USB |
| Label printer | Roll labels, Code128 |
| Barcode scanner | Any USB keyboard wedge scanner, no configuration needed |
| Cash drawer | Opens through the receipt printer |

None of it is required. The app runs on a bare laptop and printing falls back to any installed
printer or to PDF.

---

## Building from source

Needs **Node.js 22 or newer**. The app uses the built in `node:sqlite` module, so there is no
native module to compile and no build toolchain to install.

```bash
git clone https://github.com/AbdulHannan031/dukaan-pos.git
cd dukaan-pos
npm install

npm run dev            # run with hot reload
npm run typecheck      # type check main, preload and renderer
npm run build          # production build into out/
```

### Packaging installers

```bash
npm run dist:win       # Windows NSIS installer and portable zip
npm run dist:mac       # macOS DMG, x64 and arm64
npm run dist           # both
npm run dist:service   # the Service Console
```

Output goes to `release/` and `release-service/`.

### Test data

```bash
npm run seed:fresh     # wipe and seed a demo shop with customers, stock and history
```

Sign in with **Hannan / 1234** as owner, or **Bilal / 1111** as cashier.

### Tests

The suites drive the real application through Playwright, with real windows, real clicks and a
real database, rather than mocking the interface.

```bash
npm run e2e             # 44 end to end flows
npm run e2e:permissions # 14 role and permission checks
npm run e2e:license     # licensing and activation
npm run e2e:trial       # activating during the trial period
npm run e2e:service     # service console

node scripts/verify-reports-split.mjs    # returns dated right, mobile read apart
node scripts/verify-manual-debt.mjs      # lending, and plans carried over from before
node scripts/verify-mobile-split.mjs     # handsets counted apart from the counter
node scripts/verify-page-mode.mjs        # how a page is described to each printer
node scripts/verify-receipt-settings.mjs # what prints on the slip, and where
node scripts/verify-test-print.mjs       # the printer diagnostics
```

With a USB thermal printer plugged in, these print for real:

```bash
node scripts/verify-escpos.mjs       # a sale receipt over ESC/POS
node scripts/verify-escpos-slip.mjs  # an instalment slip, which runs past one screen
```

---

## Licensing system

Product keys are signed with Ed25519 and verified offline. To issue your own instead of using
the key above, generate a keypair once:

```bash
node scripts/keygen.mjs
```

That writes `licensing/private.pem`, which is gitignored and must never be committed, and embeds
the matching public key in the app. Then issue keys:

```bash
node scripts/make-license.mjs --shop "Al-Madina Mobile"
node scripts/make-license.mjs --shop "Al-Madina" --machine A1B2-C3D4-E5F6-7788
node scripts/make-license.mjs --shop "Al-Madina" --months 12
```

Without `--machine` the key works on any computer. With it, the key is tied to the machine ID
shown on that shop's activation screen. `--months` issues a subscription instead of a permanent
licence.

---

## Where the data is kept

| | |
|---|---|
| **Windows** | `%APPDATA%\Dukaan POS\data\dukaan.db` |
| **macOS** | `~/Library/Application Support/Dukaan POS/data/dukaan.db` |

The database sits outside the installation folder on purpose. Installing a new version over an
old one updates the program and leaves the shop's data alone. Schema migrations run on first
launch, each one inside a transaction, so an interrupted upgrade cannot leave a half built
database behind.

The app also keeps rolling backups next to the database. Copy that folder to a USB stick and you
have a full restorable backup of the shop.

---

## How the code is organised

```
src/
├── main/              Electron main process, the only place that touches the database
│   ├── db/            Schema, migrations and the connection
│   ├── ipc/           Every channel the renderer may call, with permission guards
│   └── services/      Sales, inventory, credit, payroll, printing, licensing
├── preload/           The narrow typed bridge between the two
├── renderer/          React application
│   └── src/screens/   One file per screen
└── service/           The Service Console, a separate application
```

Four decisions worth knowing before reading the code:

* **Money is stored as integer paisa everywhere.** Floating point rupees produce totals that are
  off by one, and shopkeepers notice.
* **Migrations are compiled into the bundle, not read from disk.** They are plain `.sql` files
  imported as strings so they still exist inside a packaged asar archive.
* **Transactions are re-entrant.** `tx()` issues `BEGIN` at the top level and `SAVEPOINT` when
  nested, so any service can wrap its work in a transaction without knowing who called it.
* **The renderer never sees SQL.** It asks over IPC and the main process decides whether the
  signed in user is allowed to do that.

---

## Built with

**Electron 44** · **React 19** · **TypeScript** · **Vite** · **`node:sqlite`** · **bwip-js** ·
**electron-builder** · **Playwright**

### Skills used

| Area | What was involved |
|---|---|
| **Desktop application development** | Electron main and renderer processes, preload bridge, IPC design, window and lifecycle management |
| **Frontend engineering** | React 19 with TypeScript, Zustand state management, component architecture, keyboard and scanner input handling |
| **UI and UX design** | Screen flow design for low literacy users, a design token system, large touch targets, colour coded states, no truncated dialogs |
| **Database design** | SQLite schema design, versioned migrations, re-entrant transactions, moving average inventory costing, double entry style account movements |
| **Business logic** | Retail and instalment finance, receivables and repayment schedules, payroll with salary advances, commission slabs, profit and loss reporting |
| **Hardware integration** | Thermal receipt printing over both the OS spooler and raw ESC/POS, bitmap rasterising for a 203 dpi print head, print preview fidelity, paper length calculation, printable area calibration, Code128 barcode generation, keyboard wedge scanners |
| **Security and licensing** | Ed25519 offline licence signing and verification, scrypt PIN hashing, role based permissions enforced server side |
| **Build and release** | electron-builder packaging, NSIS installer scripting, upgrade safe installs, cross platform builds for Windows and macOS |
| **Testing** | Playwright end to end automation against the real application, permission bypass testing, upgrade and data retention verification |

---

## Roadmap

- [ ] Multi counter support over LAN
- [ ] WhatsApp reminders for overdue instalments
- [ ] Supplier ledger and purchase orders
- [ ] Signed installers once certification is in place
- [ ] Urdu interface option

---

## Contributing

Issues and pull requests are welcome. If you run a shop like this and something here does not
match the way you actually trade, please open an issue about it.

## Licence

[MIT](LICENSE) © Abdul Hannan
