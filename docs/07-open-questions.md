# 7. Decisions

## Answered

| Question | Answer | Consequence |
|---|---|---|
| One counter or two? | **One counter** | Single-machine SQLite. `terminal_id` still recorded so a second counter stays possible later. |
| Which platforms? | **Windows in the shop, macOS for development** | Electron, one codebase. Windows installer built on a CI runner; hardware verified in a Windows VM before release. |
| Urdu on receipts? | **English / Roman Urdu only** | Plain text printing. No image-rendered receipts, which keeps printing fast and simple. |
| Existing product list to import? | **Start empty** | CSV import moves to the deferred list. Barcode generation and label printing matter sooner, since every product is added by hand. |
| Handsets sold? | **Yes** | IMEI tracking becomes a core phase, not an option. Handsets are serialized units with per-unit cost, PTA status, and their own purchase-from-public flow. |
| Installments? | **Yes, phones on qist** | A full financing module: schedules, KYC and guarantor, collection, late fees, defaulter tracking. Financing markup is reported separately from goods margin. |
| Credit / udhaar? | **Yes — pay-later, repayable in full or in installments** | Merged with qist into one receivable model with an optional schedule, so the same debt is never counted twice. |
| Who can give udhaar, and up to what limit? | **Any cashier, no limit — their judgement** | No gate, no approval step. Instead the customer's balance, overdue days, broken promises and reschedule count show inline on the billing screen, and every credit sale records who gave it, so recovery is reportable per cashier. Limit enforcement is built but switched off. |
| Payroll? | **Yes, with advances** | Employees, attendance, advances and loans that auto-deduct from the monthly salary run. |
| Shop expenses? | **Yes** | Expense categories and recurring bills, feeding a real net-profit figure. |
| Is the mobile load balance tracked? | **No — it is handled by the load provider** | Load sales record the cash taken and the margin earned; the software keeps no load float. EasyPaisa, JazzCash and bank accounts *are* tracked as accounts with balances. |
| How is the transfer fee taken? | **Either in the wallet (he sends 1,010) or in cash (he sends 1,000 and hands over Rs 10)** | Fee settlement is recorded per transaction and posts different account legs, so the day-close balances stay correct either way. The counter screen states what to take and what to give in plain words. |
| Opening balances and day close? | **Admin sets drawer, EasyPaisa and JazzCash balances on day one; software carries them forward** | The drawer and every wallet are rows in one `accounts` table, so the admin can add more later. Day close counts each one, requires a reason for any variance, and the **counted** figure opens the next day. |
| GST / FBR? | **Not applicable** | Tax fields exist in the schema but stay off, so it can be switched on later without a rewrite. |

## Still open

**Hardware** — the printer is a **Speed-X SP-650UL**, 80 mm, doing both
receipts and labels, connected over **USB**. Two details remain:

1. **Does it accept TSPL for label mode?** A 20-minute probe against the raw
   queue answers it. If not, labels are sent as ESC/POS raster bitmaps instead — same
   designer, different backend.
2. **Is there an ordinary printer in the shop** for A4 sticker sheets, or are
   all labels going on the 80 mm roll? If it is roll-only, the A4 sheet layout
   work in Phase 6 can be dropped.

**Credit**

2. **Per-thousand rounding.** At Rs 10 per 1,000, what is the fee on Rs 3,500 —
   Rs 35 exactly, Rs 40 (round the block up), or Rs 30? And does the rate change
   above some amount, say Rs 8 per thousand over Rs 10,000? The rate table
   handles any of these; it just needs your actual numbers.
3. **Does the telco ever deduct from your wallet** on an outgoing transfer? If
   yes, that cost can be filled in automatically per provider instead of typed.
4. **Escalation thresholds** — after how many days overdue does the guarantor
   get called, and after how many missed payments is someone treated as a
   defaulter? The ladder in the plan uses 15 / 45 / 90 days as a starting
   point; those numbers should be yours, not mine.
5. **Should a defaulted customer look any different at the counter?** The plan
   turns their line red but still allows the sale. If you would rather it
   demanded the admin PIN at some point, say where that line sits.
6. **How is the installment price set?** A fixed percentage over the cash price,
   a flat markup per month, or typed by hand for every deal? If there is a rule,
   the app can calculate it and stop the arithmetic mistakes.
7. **Late fee** — is one actually charged, and if so is it a flat amount or per
   day? If it is never charged in practice, the field can default to zero and
   stay out of the way.
8. **What is collected at plan creation** — CNIC copy, customer photo,
   guarantor, cheques? Whatever is genuinely required should be enforced;
   anything else stays optional so the counter is not slowed down.

**Payroll**

9. **How many employees**, and are any on daily wages rather than a monthly
   salary?
10. **Salary day** — the 1st, the 7th, end of month?
11. **Is attendance actually tracked**, or is salary paid in full unless
   something unusual happens? If it is the latter, attendance becomes an
   optional screen rather than a daily chore.
12. **Sales commission** — does any employee earn a percentage on sales? If yes,
   it needs to be tied to invoices, which affects the billing screen.

None of these block Phase 1 or Phase 2.
