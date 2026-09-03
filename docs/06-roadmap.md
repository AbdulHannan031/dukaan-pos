# 6. Build Roadmap

Each phase ends at something the shop could actually use, so feedback arrives
early instead of at the end.

## Phase 1 — Foundation

Electron shell running on macOS and Windows, SQLite schema and migrations,
settings store, users and PIN login with roles and permissions, business
profile (name, logo, address, phones, receipt footer). GitHub Actions building
the Windows installer from day one.

Plus the **accounts model and first-run setup**: the cash drawer, EasyPaisa,
JazzCash and any account the admin adds, each with its opening balance. This
belongs in Phase 1 rather than later, because every payment written in Phase 2
must post to an account. Retrofitting that afterwards would mean rewriting the
billing screen.

## Phase 2 — Retail POS core

Categories, brands, products with multiple barcodes, purchase entry, stock
movements, and **moving-average costing**. The billing screen: scanner input,
search, favorites grid, line editing, **price override with the floor-price
guard**, per-line profit, bill discount, round-off, split payment, hold and
recall, and a basic receipt print.

**This is the first version that can run the counter.**

## Phase 3 — Handsets & IMEI

Serialized units with IMEI 1 and 2, PTA status, condition and per-unit cost;
buying used phones from walk-in customers with a CNIC record; selling by IMEI;
warranty lookup; and IMEI search across purchase, sale, and plan history.

Built before installments because the installment module sells these units.

## Phase 4 — Credit: udhaar, loans and installments

One module, because they are one thing. Receivables created from a credit sale,
the customer's credit state shown inline at the counter (balance, overdue days,
broken promises, reschedule count) with the cashier recorded as the giver,
open balances,
**converting an open balance into a schedule** and cancelling back, plan
creation with cash price vs installment price and financing markup, down
payment, KYC and guarantor capture with document photos, the collections screen
with partial payments and oldest-due-first allocation, late fees, early
settlement with a recorded discount, the **due today / overdue panel** on the
home screen, customer statements, aging and defaulter reports, write-offs, and
repossession.

Plus the collections side, because a schedule nobody chases is just a wish: the
**promise-to-pay log** with automatic broken-promise detection, the follow-up
log, the escalation ladder with guarantor prompts, **rescheduling that keeps
the original schedule and counts how often it happened**, limit enforcement built but switched off, and
**booked profit vs cash-realized profit** on the reports, broken down by the
cashier who gave the credit.

## Phase 5 — Money services

Providers and float accounts, commission scheme and slab editor, cash-out,
send money, bill payment, mobile load per network (sale and margin only, no
load balance), manual fee override with
permission, cost-vs-charged margin, and float top-up entries.

## Phase 6 — Barcode & receipt designers

Internal barcode generation (Code128 / EAN-13 / QR), the label designer with
roll and A4 sheet layouts and "start at cell N", and the block-based receipt
designer with live preview at true paper width and separate templates per
document type.

## Phase 7 — Day close & money control

Day open and close across all accounts, the denomination pad, wallet balances
read from the agent app, blind close, expected vs counted with variances that
require a reason, counted balances carrying forward to the next day, cash
short/over on the monthly report, balance adjustments, **shop expenses with categories and recurring bills**,
and supplier payables on the same ledger machinery.

## Phase 8 — Payroll

Employees and attendance, advances and multi-month loans, the monthly payroll
run with automatic advance deduction and carry-forward, salary slips, and the
employee ledger.

## Phase 9 — Reports, backup, release

The full report set including profit & loss across all three profit streams,
automatic nightly backup to folder and USB with one-click restore, CSV export,
the audit log viewer, the signed Windows installer, and on-site setup.

## Deferred, deliberately

Excel/CSV catalog import (the shop starts empty), multi-counter LAN mode, and
any GST / FBR integration.

## A note on sequencing

Phases 3 and 4 (handsets and installments) are ahead of money services because
an unpaid installment book is where a shop's money actually gets lost. Load and
cash-out are high-volume but each transaction is small and settles instantly.
If you would rather have the daily-volume features first, phases 5 and 3–4 can
swap without any rework — they touch different tables.
