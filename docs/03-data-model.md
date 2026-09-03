# 3. Data Model

SQLite, single file, WAL mode. One counter, one machine — but the schema keeps
a `terminal_id` and UTC timestamps on every transaction so a second counter can
be added later without a migration nightmare.

## Tables

### Identity & control
```
businesses          name, logo, address, phones, receipt_footer, currency
users               name, pin_hash, role_id, active
roles               name, permissions (json)
audit_log           user_id, entity, entity_id, action, before, after, at
settings            key, value          -- printers, paper sizes, toggles
```

### Catalog & stock
```
categories          name, parent_id
brands              name
suppliers           name, phone, address, opening_balance
products            type (stocked|service|load|financial), name, alt_name,
                    category_id, brand_id, unit, purchase_price, sale_price,
                    min_sale_price, qty, low_stock_at, supplier_id, photo,
                    track_serial, active
product_barcodes    product_id, barcode, is_primary
product_serials     product_id, serial_or_imei, status (in_stock|sold|returned)
stock_movements     product_id, type (purchase|sale|return|adjust|stocktake),
                    qty_delta, ref_type, ref_id, reason, at
purchases           supplier_id, invoice_no, date, total, paid, notes
purchase_items      purchase_id, product_id, qty, cost, serials
```

### Selling
```
invoices            no, date, customer_id, subtotal, discount, round_off,
                    total, cost_total, profit, status (final|held|void),
                    edited_count, user_id, terminal_id
invoice_items       invoice_id, product_id, name_snapshot, qty, unit_price,
                    price_overridden, discount, line_total, cost_snapshot
invoice_payments    invoice_id, account_id (null when credit),
                    is_credit (bool), amount, reference
returns             invoice_id, date, reason, refund_method, amount
```

### Credit & receivables
```
customers           name, phone, cnic, address, balance,
                    credit_limit (advisory, unset by default),
                    rating (derived: ontime|slow|overdue), notes
ledger_entries      party_type (customer|supplier), party_id, direction,
                    amount, ref_type, ref_id, note, at
```

### Accounts — the drawer and every wallet

One table for the cash drawer, every wallet, and every bank account. Admin can
add rows at any time; nothing in the app hard-codes a payment method.

```
accounts            name, kind (cash|wallet|bank), provider_id (nullable),
                    opening_balance, opening_date, current_balance,
                    is_default_cash, active, sort_order
account_transfers   from_account_id, to_account_id, amount, reason
                    (float_topup|deposit|internal), note, user_id, at
```

**Mobile load has no account.** A load `service_txn` posts a cash leg only —
`wallet_account_id` is null and `wallet_delta` is zero. The load balance is the
provider's to manage.

**Every other money movement carries an `account_id`.** `invoice_payments`,
`expenses`, `cash_movements`, employee advances and payroll payments, credit
collections, and both legs of a service transaction. That single rule is what
makes each account's expected balance nothing more than
`opening + in − out`, with no special cases to get wrong.

### Money services
```
providers           name (EasyPaisa|JazzCash|Jazz|Zong|Telenor|...),
                    kind (wallet|bank|load_network), active
commission_schemes  provider_id, txn_type, name, effective_from, active,
                    default_provider_cost_percent
commission_slabs    scheme_id, from_amount, to_amount,
                    fee_mode (per_thousand|flat|percent),
                    rate,                      -- per-1000 rate, flat fee, or %
                    rounding (exact|block_up|block_down)
service_txns        provider_id, wallet_account_id, cash_account_id,
                    txn_type (cashout|sendmoney|billpay|load),
                    principal, fee_charged, fee_overridden,
                    fee_settlement (wallet|cash|deducted),
                    provider_cost, margin,
                    wallet_delta, cash_delta,   -- the two posted legs
                    counterparty_name, counterparty_mobile, cnic_last4,
                    provider_reference, invoice_id, user_id, at
```

Float top-ups are `account_transfers` (drawer → wallet), not a separate
mechanism.

**The two legs are derived, then stored.** For a cash-out of `principal` with
`fee_charged`:

| `fee_settlement` | `wallet_delta` | `cash_delta` |
|---|---|---|
| `wallet` | +principal + fee | −principal |
| `cash` | +principal | −principal + fee |
| `deducted` | +principal | −(principal − fee) |

Send money is the same table with the signs reversed. Storing `wallet_delta`
and `cash_delta` rather than recomputing them means a rate change or a slab
edit next month cannot retroactively alter what a past day's balances were —
the same reason invoice lines snapshot their cost.

`margin = fee_charged − provider_cost`, and because the fee can settle into
either account, margin is reported **both by provider and by the account it
landed in**.

### Business day & close
```
business_days       date, opened_by, opened_at, closed_by, closed_at,
                    status (open|closed), note
day_close_lines     day_id, account_id, opening, total_in, total_out,
                    expected, counted, variance, reason
denominations       day_close_line_id, note_value, count
cash_movements      day_id, account_id, direction (in|out), amount,
                    category (expense|withdrawal|advance|transfer|other),
                    ref_type, ref_id, note, user_id, at
balance_adjustments account_id, amount, reason, approved_by, at
```

**Rules**

- `day_close_lines.counted` becomes the next day's `opening` for that account.
  Never `expected` — the books start from what is physically there, so a
  discrepancy is recorded once instead of repeating forever.
- A day cannot be opened while another is `open`; closing may be back-dated.
- `expected` is computed, never stored by hand:
  `opening + total_in − total_out`.
- `settings.blind_close` (default **on** for cash accounts) hides `expected`
  until `counted` has been entered and saved.
- A non-zero `variance` requires a `reason` before the day can close, and the
  sum of variances is the **cash short / over** line on the monthly report.
- Accounts added mid-life start from their own `opening_date`; earlier days
  simply have no line for them.

### Printing
```
receipt_templates   name, doc_type (sale|service|khata|warranty),
                    width_mm, blocks (json), is_default
label_templates     name, width_mm, height_mm, columns, rows, margins,
                    gutters, elements (json), is_default
```

### Housekeeping
```
backups             path, size, taken_at, kind (auto|manual)
```

## Design rules

- **Snapshot prices and names on `invoice_items`.** A reprint from six months
  ago must show what was actually charged, not today's price.
- **Never hard-delete.** Void with a reason; the audit log keeps the original.
- **Money as integers (paisa).** No floats anywhere in money columns.
- **UTC timestamps, display in PKT.** Cheap now, saves a whole class of
  day-close bugs later.

---

## Costing & profit — the rule

Every product carries a **purchase price** and a **sale price**, and every
invoice line stores its cost at the moment of sale. But the same charger gets
bought at Rs 180, then Rs 210, then Rs 195. Which cost is the profit measured
against?

**Two methods, chosen by product type:**

- **Stocked goods → moving average cost.** Each purchase recalculates
  `avg_cost = (qty_on_hand × avg_cost + qty_in × new_cost) / (qty_on_hand + qty_in)`.
  Simple, stable, and it does not need batch tracking. `products.avg_cost` is
  maintained by the purchase entry; the billing screen snapshots it onto
  `invoice_items.cost_snapshot`.
- **Serialized units (handsets) → actual cost of that unit.** A phone's cost is
  known exactly, so averaging it would be throwing away information. Profit on
  an IMEI is its sale price minus what was paid for that specific handset.

**Profit is therefore computed at the line, not the report.** Each invoice line
stores `unit_price`, `discount`, `cost_snapshot`, and `line_profit`. Reports
sum stored numbers rather than re-deriving history — which means a reprint or a
report from six months ago still shows what actually happened, even if the
product's prices have changed since.

**Negotiation is fully modelled.** A line records the original `sale_price`,
the `unit_price` actually charged, whether the price was overridden, and by
whom. So the discount report answers three separate questions: how much
discount was given, on which products, and by which cashier. A line sold below
`min_sale_price` is flagged and requires the admin PIN.

**Three profit streams, kept separate:** goods margin, service commission
(load, cash-out, transfers), and installment financing markup. Blending them
hides which part of the shop actually makes money.

---

## Additional tables

### Handsets
```
handset_units       product_id, imei1, imei2, variant, colour, condition,
                    pta_approved, box_included, cost, warranty_months,
                    status (in_stock|sold|on_installment|returned|repossessed),
                    purchase_ref, invoice_id, plan_id
public_purchases    seller_name, cnic, phone, address, cnic_photo_path,
                    handset_unit_id, amount, at, user_id
```

### Receivables and repayment plans

One table holds the debt; the schedule is optional and attached to it. This is
what stops udhaar and qist from double-counting the same money.

```
receivables         customer_id, given_by_user_id, origin_invoice_id (nullable),
                    handset_unit_id (nullable), principal, markup,
                    total_due, paid_amount, balance,
                    mode (open|scheduled), markup_enabled,
                    status (open|settled|written_off|defaulted),
                    opened_at, settled_at
repayment_plans     receivable_id, months, monthly_amount, down_payment,
                    start_date, due_day, late_fee_type (none|flat|per_day),
                    late_fee_amount, created_from_balance,
                    status (active|completed|cancelled|repossessed),
                    created_at, cancelled_at, cancel_reason
repayment_dues      plan_id, seq, due_date, amount, paid_amount, late_fee,
                    status (pending|partial|paid|overdue|waived)
credit_payments     receivable_id, due_id (nullable), amount, late_fee,
                    discount, method, receipt_no, user_id, at
guarantors          receivable_id, name, cnic, phone, address, relation
credit_documents    receivable_id, kind (cnic_front|cnic_back|photo|cheque
                    |other), file_path, note
write_offs          receivable_id, amount, reason, approved_by, at
```

### Collections — promises, follow-ups, escalation
```
promises_to_pay     receivable_id, promised_date, promised_amount,
                    status (pending|kept|broken), made_at, user_id, note
follow_ups          receivable_id, channel (call|whatsapp|visit|guarantor),
                    outcome, note, next_follow_up_date, user_id, at
reschedules         plan_id, old_schedule (json snapshot), new_months,
                    new_monthly_amount, reason, approved_by, at
escalation_rules    stage, days_overdue_from, days_overdue_to, action_label,
                    notify_guarantor (bool), blocks_new_credit (bool)
```

**Behaviour tied to these tables**

- A `promises_to_pay` row flips to `broken` automatically once its date passes
  with no payment against the receivable. `customers.rating` is derived from
  the kept/broken ratio plus current days-overdue — never set by hand.
- `reschedules` keeps a **snapshot of the old schedule** and the count of rows
  per plan is the reschedule count shown at the counter.
- Overdue days and `rating` are shown inline on the billing screen but do not
  block the sale. `settings.credit_block_enabled` is **false** by default; the
  enforcement path exists so it can be switched on without new work.
- `receivables.given_by_user_id` is what makes recovery reportable per cashier —
  how much each person lent out, and how much of it came back.
- Reports read `receivables.balance` for exposure and `credit_payments` for
  cash actually collected, which is what separates **booked profit** from
  **cash-realized profit**.

**Rules that keep it consistent**

- `receivables.balance` is the single source of truth for what a customer owes.
  `customers.balance` is the sum of their open receivables and is derived, never
  edited by hand.
- **Scheduling does not create debt.** Attaching a `repayment_plan` to an open
  receivable splits the *existing* balance into dues. `created_from_balance`
  records what the balance was at that moment, so the conversion is auditable.
- **Cancelling a plan** returns the receivable to `mode = open` with whatever
  balance remains. Dues are kept for history, not deleted.
- **Payments post to the receivable**, and to a specific due only when one
  applies. Unallocated payments clear the oldest due first.
- `credit_payments.discount` records an early-settlement concession explicitly,
  so a settled-short receivable never looks like an arithmetic error.
- Late fees only exist on scheduled receivables; an open balance has no due
  date to be late against.

### Payroll
```
employees           name, cnic, phone, designation, join_date,
                    salary_type (monthly|daily), salary_amount,
                    pay_method, user_id (nullable), active
attendance          employee_id, date, status (present|absent|half|leave), note
employee_advances   employee_id, amount, kind (onetime|loan), months,
                    per_month_amount, outstanding, taken_at, note
employee_ledger     employee_id, direction, amount, ref_type
                    (advance|deduction|salary|bonus|fine), ref_id, note, at
payroll_runs        month, status (draft|paid|locked), total_net, run_at
payroll_lines       run_id, employee_id, gross, absent_deduction,
                    advance_deduction, fines, overtime, bonus, net,
                    paid_method, carried_forward
```

### Expenses
```
expense_categories  name, is_owner_withdrawal (bool)
expenses            category_id, amount, payee, note, bill_photo_path,
                    account_id, day_id, user_id, at
recurring_expenses  category_id, amount, day_of_month, label, active,
                    last_generated_month
```
