# 2. Features, Module by Module

## A. Catalog & Inventory

**Product types** — one table, a `type` column drives behavior:

- `stocked` — chargers, handsfree, cables, sports items. Quantity tracked.
- `service` — non-stock (repair, photocopy, printing). No quantity.
- `load` — mobile load. Records the sale and the margin; the load balance
  itself belongs to the provider and is not tracked.
- `financial` — cash-out / send / bill payment, priced by commission slab.

**Fields:** name, Urdu or alternate name, category, brand, unit
(piece / pair / dozen / meter), purchase price, sale price, **minimum sale
price (negotiation floor)**, quantity, low-stock alert level, supplier,
optional photo, and **multiple barcodes per product** (the same cable arrives
in three different packagings).

**Features**

- **Open / miscellaneous item** — type a name and a price at the counter for
  anything not in the catalog. Without this, staff abandon the software in the
  first week.
- **Optional serial / IMEI tracking** per product — power banks, earbuds, used
  handsets, anything sold with a warranty.
- Stock in (purchase entry against a supplier, creates a payable).
- Stock adjustment with a reason (damage, theft, sample, personal use).
- Physical stock take with a printed count sheet and a variance report.
- Bulk import from Excel / CSV for the initial catalog load.

## B. Sales / Billing Screen

Built for speed and the keyboard. Barcode scanners are keyboard-wedge devices,
so no driver is needed — the screen listens for fast keystrokes ending in Enter.

- Search by name, barcode, or category.
- **Favorites grid** — big touch tiles for Rs 50 / 100 / 200 load and the top
  selling accessories.
- Per-line edit: quantity, **price override for negotiation**, discount in Rs
  or %, delete line.
- **Floor-price guard** — typing below `min_sale_price` either blocks or asks
  for the admin PIN, configurable per role. The receipt can show "You saved
  Rs X", and the report shows total discount given per cashier per day.
- Bill-level discount and round-off.
- **Split payment** — cash + EasyPaisa + udhaar on a single bill.
- **Hold / park bill** and recall, so a waiting customer does not block the
  queue.
- **Return / exchange** against an invoice, with a warranty-window flag
  (accessories fail often; 7-day replacement is standard practice).
- Optional customer (name + mobile) links the bill to khata and to warranty
  lookup.
- **Editable bill** — re-open a completed invoice, change it, reprint. Every
  edit is written to the audit log with user, timestamp, and before/after
  values. Deletes are soft, never hard.

## C. Money Services

- **Providers:** EasyPaisa, JazzCash, UPaisa, NayaPay, bank transfer. Admin can
  add more.
- **Types:** cash-out (withdrawal), cash-in / send money, utility bill payment,
  mobile load.

### How the fee is calculated

The rate table is admin-editable, and it supports the three shapes these rates
actually take:

| Mode | Example | Fee on Rs 3,500 |
|---|---|---|
| **Per thousand** | Rs 10 per 1,000 | Rs 35 exact, Rs 40 rounded up by block, or Rs 30 rounded down — the rounding rule is a setting |
| **Flat per slab** | Rs 15 for 1–1,000 | Rs 15 |
| **Percent** | 1.2% | Rs 42 |

Per-thousand is the one this shop uses — *"das rupay hazaar ka"* — so it is a
first-class mode rather than something to be faked with dozens of slab rows.
Slabs still exist, so the rate can change with size: Rs 10 per thousand up to
Rs 10,000, then Rs 8 per thousand above that.

Multiple named schemes per provider per transaction type, with effective-from
dates so an old receipt keeps the rate it was billed at. **Manual override** at
the counter, permission-gated, because there is always a regular to negotiate
with.

### Where the fee lands — wallet or cash

This is the part that has to be modelled properly, because the same Rs 10 fee
moves different balances depending on how it was taken.

A customer wants **Rs 1,000 cash out of his EasyPaisa**, fee Rs 10:

| Variant | What happens at the counter | EasyPaisa | Cash drawer |
|---|---|---|---|
| **Fee in wallet** | He transfers Rs 1,010, you give Rs 1,000 cash | +1,010 | −1,000 |
| **Fee in cash** | He transfers Rs 1,000 and hands over Rs 10, you give Rs 1,000 cash | +1,000 | −990 |
| **Fee deducted** | He transfers Rs 1,000, you give Rs 990 cash | +1,000 | −990 |

The shop earns Rs 10 in all three. **What differs is which account is holding
it** — and that is exactly what the day-close sheet has to get right.

So a service transaction records the **principal**, the **fee**, and the
**fee settlement** (wallet or cash), then posts the two account legs itself.
The cashier does not calculate anything; the screen tells him what to do in
plain words:

> Withdrawal Rs 1,000 · fee Rs 10
> **Take Rs 1,010 in his transfer → give Rs 1,000 cash**

Switch the fee to cash and the same line becomes:

> **Take Rs 1,000 in his transfer + Rs 10 cash → give Rs 1,000 cash**

Send money works the same way in reverse: he gives Rs 1,010 cash and you send
Rs 1,000, or he gives Rs 1,000 cash and you send Rs 990.

### Profit on services

- **Fee charged** comes from the rate table (or the override).
- **Provider cost** is what the telco deducted from *your* wallet — usually
  zero on an incoming withdrawal, real money on an outgoing transfer. Optional,
  and can be set per provider so it fills itself in.
- **Margin** = charged − cost, computed per transaction, reported per provider,
  per type, and per day.

Because the fee can land in either account, the daily report answers the two
separate questions this shop actually has: **how much did I earn today**, and
**where is it sitting** — Rs 640 earned, of which Rs 380 is in EasyPaisa and
Rs 260 in the drawer.

### The rest

- **Wallet top-ups** — when cash goes to the distributor to refill EasyPaisa,
  that is a transfer between accounts, not an expense.
- Optional counterparty capture: receiver name, mobile, last 4 of CNIC, and the
  **TID / reference number** from the agent app, so a disputed transaction is
  findable six months later.
- **Mobile load:** network (Jazz / Zong / Telenor / Ufone / SCOM), load amount
  versus cash collected, and the margin computed automatically. **No load
  balance is kept.** That balance sits with the load provider, the shop tops it
  up with them directly, and a figure the software cannot verify is a figure
  that will eventually be wrong and be trusted anyway. The cash leg is
  recorded, the margin is reported, nothing is claimed about the load float.

## D. Accounts, Day Open & Day Close

### Setting the starting point, once

On the first day the admin opens the app and enters the opening balances:

| Account | Kind | Opening |
|---|---|---|
| Cash drawer | cash | Rs 45,000 |
| EasyPaisa | wallet | Rs 120,000 |
| JazzCash | wallet | Rs 60,000 |

That is the only time anyone types an opening balance. From then on the
software carries it forward.

**The admin can add an account at any time** — NayaPay, a bank account, a
second drawer. A new account is created with its own opening balance and the
date it starts from, and it immediately appears everywhere accounts appear: as
a payment method at the counter, on the day-close sheet, and in reports. No
part of the app has a hard-coded list of wallets.

### Closing the day

One sheet, one row per account:

| Account | Opening | In | Out | Expected | Counted | Variance |
|---|---|---|---|---|---|---|
| Cash drawer | 45,000 | 38,200 | 21,500 | 61,700 | 61,400 | **−300** |
| EasyPaisa | 120,000 | 14,000 | 31,000 | 103,000 | 103,000 | 0 |
| JazzCash | 60,000 | 6,500 | 2,000 | 64,500 | 64,500 | 0 |

- **Cash is counted** with a denomination pad — 5000 / 1000 / 500 / 100 / 50 /
  20 / 10 and coins — so counting is one screen instead of mental arithmetic.
- **Wallets are read**, not counted: the cashier types the balance shown in the
  EasyPaisa or JazzCash agent app. Same variance logic either way.
- Any variance needs a **reason** before the day can close.
- **Blind close, on by default for cash.** The expected figure is hidden until
  after the count is entered. If the cashier can see what the system expects,
  the count becomes a typing exercise and the whole exercise is theatre. Admins
  can turn it off.
- The day-close summary prints on the thermal printer.

### Opening the next day

Nothing to type. Each account opens at **the balance that was counted**, not
the balance that was expected — so the books always start from what is
physically there. The Rs 300 shortfall above stays recorded as a variance
rather than silently vanishing or repeating forever.

- A new day cannot be opened while the previous one is still open; the app
  offers to close it first, back-dated if needed.
- Variances accumulate into a **cash short / over** figure on the monthly
  report. A drawer that is short Rs 200–300 most days is telling you something,
  and it only becomes visible when the differences are added up.
- An admin can post a **balance adjustment** with a reason — for a genuine
  error found later — and it is audited like any other correction.

### During the day

Cash in and cash out against any account: expenses (bijli bill, chai, rent),
owner's withdrawal, employee advances, wallet top-ups from the distributor, and
transfers between accounts. Every one of them names an account, which is why
the expected column above is always right.

## E. Credit & Receivables (Udhaar, Loans, Qist)

A customer says *"yaar baad mein paise doon ga"* and walks out with the goods.
Later he might pay it all at once, or ask to pay it in three monthly parts.
A phone bought on qist is the same debt with a schedule attached from the
start.

**These are not three features. They are one receivable with an optional
schedule.** Building them separately is how a shop ends up with Rs 20,000 on
the khata page *and* Rs 20,000 on the installment page for a customer who owes
Rs 20,000 once.

### The model

Any credit sale — accessories, a phone, anything — creates **one receivable**
against the customer. That receivable is in one of two states:

| State | What it means | Typical use |
|---|---|---|
| **Open balance** | A running amount owed, no due dates | Everyday udhaar for regulars |
| **Scheduled** | The same balance, split into dated installments | Phones on qist, or a customer who asks to pay in parts |

**Moving between the states is the whole point.** An open balance can be
scheduled at any time — pick the number of months and a due day, and the app
generates the schedule *from the existing balance*. No new debt is created,
nothing is double-counted. A schedule can also be cancelled back to an open
balance if the arrangement falls apart. And in either state, the customer can
**pay it all off at any time**.

### Taking credit at the counter

**The cashier decides.** There is no credit limit and no approval step — if the
cashier judges that this customer is good for it, he gives the udhaar. The app
does not argue.

That decision shapes the whole module. With no gate to enforce, the app has
exactly two jobs: **put the facts in front of the cashier at the moment he is
deciding**, and **record who decided**, so the pattern can be looked at later.

- Choose **Udhaar** as the payment method — a customer is then required, not
  optional. Cash and credit can be split on one bill: Rs 2,000 now, Rs 3,000
  on khata.
- The moment the customer is picked, their credit state appears **inline on the
  billing screen** — current balance, oldest overdue, promises broken,
  times rescheduled:

  > **Ahmed Raza** · owes Rs 12,400 · oldest 47 days · 3 promises broken · rescheduled twice

  **Deliberately not a popup.** A confirmation dialog that fires on every credit
  sale gets clicked through without being read within a week, and then it is
  worse than nothing. One line, always visible, no click.
- A **payment-history badge** — on time, slow, or overdue — derived from that
  record. This is the judgement the cashier is making from memory anyway; the
  app simply knows it for every customer, not just the memorable ones.
- **Every credit sale records the cashier who gave it.** Not to police anyone —
  it is the only way to answer the question that matters at the end of the
  month: *of the udhaar given out, how much came back?*
- The receipt prints the new running balance.

**A limit can be switched on later.** The field exists and enforcement is
built, just turned off. If the book ever gets out of hand, the owner can set a
per-customer limit or require a PIN over some amount without any new work.

### Taking payments

- One **collections screen** covering both states: scheduled dues that fall due
  today or are overdue, and open balances that have gone quiet. This is the
  screen someone works every morning.
- Partial payments are fine. By default they clear the **oldest due first**,
  with the option to apply a payment to a specific installment.
- **Full settlement at any time**, with an optional discount for early payoff
  that is recorded rather than fudged into the totals.
- Every payment prints a receipt showing amount paid, remaining balance, and
  the next due date if there is one.
- **Late fee** applies only to scheduled receivables, is configurable, and is
  waivable with permission — because in practice it gets waived constantly.
- **Markup on credit is off by default.** Everyday udhaar carries none; a phone
  on qist usually does. It is a per-receivable setting, so neither case is
  forced on the other.

### Keeping the book honest

- Aging (1–30 / 31–60 / 60+) across both states, and a defaulter list.
- A printable **customer statement** — every purchase and payment on their
  account — for the argument that eventually happens.
- Per-customer reminder text, ready to paste into WhatsApp.
- **Write-off** for debt that is never coming back: permission-gated, with a
  reason, and it stays visible in history rather than quietly disappearing.
- Supplier payables use the same ledger machinery in reverse.

### When the promise is broken

A schedule is a promise, not a payment. Plenty of customers will say *"teen
maheenay mein doon ga"* and then not. The app cannot collect the money — what
it can do is make sure the debt never goes quiet, and make the customer's real
behaviour visible before the next sale.

**Promise-to-pay log.** Separate from the formal schedule. When someone says
*"Friday ko aaoon ga"*, that gets logged with a date. Friday passes with no
payment and it is automatically a **broken promise**. Over a few months this
produces the only honest measure of a customer: promises kept versus broken.
The payment-history badge at the counter is driven by this, so it is evidence
rather than a feeling.

**Follow-up log.** Who was called, when, what they said, and the next follow-up
date. Without it a shop calls the same person twice in one week and forgets
another for two months. Each overdue receivable carries its own thread of
attempts.

**An escalation ladder**, with thresholds the admin can set:

| Days overdue | What the app does |
|---|---|
| 1–15 | On the daily worklist, soft reminder message ready to send |
| 16–45 | Escalated on the list; prompts to call the **guarantor** — this is why we collected one |
| 46–90 | Final notice, and any security held (cheque, documents) is surfaced |
| 90+ | Marked **defaulted**; repossession or write-off decision required |

**Rescheduling, with the history kept.** The customer asks for two more months.
That is allowed — but the original schedule is preserved and the receivable
carries a **reschedule count**. A plan rescheduled three times is a very
different customer from one rescheduled once, and that count is exactly what a
shop forgets between conversations. It shows on the badge.

**Automatic consequences,** so nothing depends on the shopkeeper remembering:

- After a configurable number of missed dues, the plan flips to `defaulted` on
  its own.
- Defaulted and 90+ day balances appear on the home screen until they are
  resolved one way or another.
- A defaulted customer's line on the billing screen turns red. It still does
  not stop the sale — **blocking is a setting, off by default** — but nobody
  can say afterwards that they did not know.

**Repossession, for a phone on qist.** Close the plan, mark the handset
returned to stock or written off, and record what the customer had already
paid — because that amount is usually part of the negotiation. The IMEI keeps
its full history: bought from, sold to, plan defaulted, repossessed, resold.

### Profit on paper vs money in hand

This is why the module matters beyond collections. A shop with a large khata
book can read as profitable while having no cash. So every profit report shows
**two figures**:

```
booked profit      — all sales, including what was sold on credit
cash-realized      — booked profit minus the credit that is still unpaid
```

Plus what is at risk: total outstanding, how much of it is 90+ days overdue,
and how much has been written off this year — **broken down by the cashier who
gave it**. Since the decision sits with the cashier, that report is the whole
feedback loop. Nobody needs a rule imposed on them; they need to see that of
the Rs 80,000 they lent out last quarter, Rs 22,000 has not come back.

## F. Barcode & Label Printing

For products that arrive with no barcode on the packet.

- Generate internal barcodes — **Code128** (recommended: any length, prints
  clean at small sizes), **EAN-13** if a "real looking" 13-digit code is
  preferred, or **QR**.
- **Label designer** — set label size in mm and place elements: shop name,
  product name, price, barcode, size / variant, date. Save as named templates.
- **Two print modes, both required:**
  - **Roll labels** (38×25 mm, 50×25 mm) on a dedicated label printer.
  - **A4 sticker sheets** (e.g. 3 across × 8 down) with configurable margins
    and gutters, plus **"start at cell N"** so a half-used sheet can be reused
    instead of wasted.
- Print N copies per product, batch-select many products at once, and preview
  at true size before printing.

## G. Receipt Designer

- Widths: **58 mm**, **80 mm**, plus A4 / A5 for a proper warranty invoice.
- Block-based editor — logo, business name, address, phone, invoice meta, item
  table (choose which columns appear), totals, payment breakdown, footer
  message, QR code (shop WhatsApp), warranty terms. Each block can be toggled,
  with font size, alignment, bold, and spacing.
- **Separate templates per document:** sale receipt, service / cash-out
  receipt, khata payment receipt, warranty slip.
- Live preview rendered at the real paper width; automatic paper cut and
  cash-drawer kick pulse at the end of the job.
- **Urdu caveat:** thermal printers cannot render Nastaliq in text mode. If
  Urdu receipts are wanted, the receipt is rendered as an image and printed
  that way — slightly slower, but correct. Decide this early, it affects the
  print pipeline.

## H. Admin Panel

- **Business profile:** name, logo, address, phone numbers, receipt footer,
  currency PKR. Tax fields exist but default to off, so GST can be switched on
  later without a rewrite.
- **Users & roles:** owner/admin and cashier, PIN login. Permissions cover max
  discount %, selling below floor price, editing or deleting a bill, viewing
  reports and profit, editing commission slabs, and opening the drawer without
  a sale.
- **Hardware settings:** which printer for receipts, which for labels, paper
  sizes, drawer kick on/off, and test-print buttons for each.
- **Backup & restore:** automatic nightly backup to a local folder and a USB
  path, one-click restore, full CSV export.
- **Audit log:** every bill edit, deletion, price override, and rate change —
  searchable by user and date.

## I. Handsets & IMEI

Phones are not like accessories. Each handset is a **unique unit**, not a
quantity, and it carries legal and resale baggage that a charger does not.

**Per-unit record:** IMEI 1 and IMEI 2 (dual SIM), model, storage/RAM variant,
colour, condition (new / used / open box), **PTA approved or not** — this
materially changes the price and what the buyer can do with the phone, so it is
a first-class field, not a note — box and accessories included, per-unit
purchase price, warranty period, and current status (in stock / sold / on
installment / returned / repossessed).

**Buying used phones from walk-in customers.** A separate purchase-from-public
flow that records seller name, CNIC number, phone, and the IMEI, with an
optional photo of the CNIC. Shops keep this register anyway; having it in the
system means it is searchable when someone comes asking about a stolen set.

**Selling.** Scanning or typing the IMEI pulls the exact unit onto the bill.
The IMEI prints on the invoice and the warranty slip, and the unit is marked
sold. Warranty lookup later is by IMEI.

**Search by IMEI** from anywhere in the app: who we bought it from, what we
paid, who we sold it to, when, and whether it is on an active installment plan.

## J. Installment Plans (Qist)

Selling phones on monthly instalments, with the shop carrying the credit.

This is a **scheduled receivable** from Module E, plus the paperwork that a
phone deal specifically needs. The money mechanics — payments, partial
payments, early settlement, aging — are the same ones described there and are
not rebuilt here.

**Creating a plan**

- Pick the handset (by IMEI), the customer, and the plan terms.
- **Cash price vs installment price.** The installment price is higher; the
  difference is the financing markup and must be reported separately from the
  goods margin, or the profit figures lie.
- Down payment (advance) taken at the counter, number of months, monthly
  amount, start date, and the due day of each month.
- The schedule is generated automatically — every due date, amount, and running
  balance, printed and handed to the customer.

**KYC and security** — normal practice for qist sales, so the app should make
it fast rather than optional-by-neglect:

- Customer CNIC number, photo of CNIC front and back, customer photo.
- Home and work address.
- **Guarantor** with name, CNIC, phone, and address.
- Two reference phone numbers.
- Any security held: post-dated cheque numbers, or documents.
- Files are stored on disk under the app data folder, with paths in the
  database — never as blobs inside SQLite.

**Collecting**

- A collection screen searchable by customer name, phone, or IMEI.
- Partial payments allowed; the receipt always shows amount paid, remaining
  balance, and the next due date.
- **Late fee** rule, flat or per-day, set by the admin and waivable with
  permission — because in practice it is waived constantly.
- **Early settlement** — pay off the remaining balance, with an optional
  discount that is recorded rather than fudged into the numbers.

**Watching the book**

- A **due today / overdue** panel on the home screen. This is the module's
  real job: an installment book nobody looks at every morning turns into bad
  debt.
- Aging report (1–30 / 31–60 / 60+ days overdue) and a defaulter list.
- Per-customer reminder message, ready to paste into WhatsApp.
- Cancellation and repossession: close the plan, mark the handset returned to
  stock or written off, and keep the whole history intact.

## K. Payroll

**Employees** — name, CNIC, phone, designation, join date, salary type
(monthly fixed or daily wage), salary amount, and payment method (cash,
EasyPaisa, or bank). An employee may or may not also be a system user; the two
records are linked, not merged, because the shop's helper needs a salary but
not a login.

**Attendance** — a simple daily marking: present, absent, half day, or leave.
Absent days deduct at the configured rate (typically monthly salary ÷ 30 per
day), and the rule is a setting, not hard-coded.

**Advances (peshgi)** — this is the piece specifically asked for, and it has
two distinct shapes that both have to work:

1. **One-time advance** — Rs 5,000 taken mid-month, deducted in full from that
   month's salary.
2. **Loan** — Rs 30,000 taken, deducted over an agreed number of months at a
   fixed amount per month.

Either way, paying an advance takes cash out of the drawer, so it posts as a
cash movement *and* an entry on the employee's ledger. The payroll run then
picks up whatever is due that month automatically — nobody has to remember.

**Payroll run** for a month, per employee:

```
gross salary
  − absent deductions
  − advance / loan installment due
  − fines
  + overtime
  + bonus or sales commission
= net payable  →  paid by cash / EasyPaisa / bank  →  salary slip printed
```

**Guards that matter:** net payable can never go below zero — if deductions
exceed salary, the remainder carries forward to next month rather than the
employee ending the month owing money. Payroll runs are locked once paid, and
reopening one is an audited action.

**Employee ledger** — every advance, deduction, and payment in one view, so an
argument about what was taken and when has an answer.

## L. Shop Expenses

More than the drawer's cash-out line — a proper expense book, because net
profit is meaningless without it.

- **Categories:** rent, electricity, internet, tea and food, transport,
  repairs and maintenance, packaging, marketing, government or union charges,
  miscellaneous. Admin can add more.
- **Recurring expenses** — rent on the 1st, the electricity bill mid-month, the
  internet bill — set up once, with a reminder on the home screen when one is
  due. This is where shops leak money they never account for.
- Paid from the cash drawer or from a bank/wallet account; either way it posts
  to the ledger.
- Optional payee, note, and a photo of the bill.
- **Owner's withdrawal is a separate category, not an expense.** Mixing the two
  is the single most common way a small shop miscalculates its own profit.

**The point of all this** is one honest number at the bottom of the monthly
report:

```
goods margin
+ service commission          (load, cash-out, transfers)
+ installment financing markup
= gross profit
− shop expenses
− salaries
= net profit
```

## M. Reports

Daily summary (cash, float, and profit on one page), item-wise, category-wise,
cashier-wise, discount given, service commission per provider, low stock, dead
stock (nothing sold in 90 days), khata outstanding, float movement.

Plus, from the new modules: **installments due and overdue with aging**,
defaulter list, financing markup earned, IMEI stock and sales register,
employee ledgers and payroll history, expense breakdown by category and month,
and the profit & loss above. All printable and CSV-exportable.
