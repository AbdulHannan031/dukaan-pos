# 9. UI Structure & Flow

Replaces the earlier "home screen of tiles" navigation. That pattern cost two
taps to reach anything, gave no sense of where you were, and pushed unrelated
jobs onto one screen — adding an employee, giving an advance and running
payroll all lived together, which is not how any real POS is laid out.

## Shell

```
┌──────────────┬─────────────────────────────────────────┐
│ SIDEBAR      │ PAGE HEADER  title · subtitle · date    │
│ 248px, dark  ├─────────────────────────────────────────┤
│ grouped nav  │                                         │
│ active mark  │ PAGE BODY (scrolls)                     │
│              │                                         │
│ user + logout│                                         │
└──────────────┴─────────────────────────────────────────┘
```

Fixed rail, fixed header, only the body scrolls. The rail is always visible, so
every section is one click from every other section and the current one is
marked with both colour and a shape.

## Sections

**One screen does one job.** If two tasks have different inputs, different
outcomes and are done at different times, they are different screens.

### Sell
| Screen | Job |
|---|---|
| **Dashboard** | How today is going; shortcuts to the three most common jobs |
| **New Sale** | The counter. Scan, negotiate, take payment, print |
| **Return / Exchange** | Find a bill, take items back, swap them |
| **Sales History** | Every bill: search, view, reprint, void |

### Customers
| Screen | Job |
|---|---|
| **Customers** | The people list — add, edit, see what each one owes |
| **Credit** | Every open balance, sorted by how late it is; take payments |
| **Installments** | Plans and their dues; convert a balance to a schedule |

### Inventory
| Screen | Job |
|---|---|
| **Items** | Products, rates, quantity |
| **Categories** | The shop's own shelf names |
| **Receive Stock** | Goods arriving; updates the moving-average cost |
| **Mobile Sets** | Handsets, one row per IMEI |
| **Labels** | Print barcode stickers |

### Money
| Screen | Job |
|---|---|
| **Cash Out / Load** | Wallet transfers, withdrawals, mobile load |
| **Expenses** | Money spent from the shop |
| **Accounts** | Cash drawer and wallets, balances |
| **Day Close** | Count everything, record variances, close the day |

### Staff — three separate screens, deliberately
| Screen | Job | Why separate |
|---|---|---|
| **Employees** | Add and edit staff records | Done once per person, by the owner |
| **Advances** | Give an advance, see what is outstanding | Done any day, on the spot, and it moves cash |
| **Payroll** | Run a month, enter days worked, pay out | Done once a month, and it is a review-then-commit flow |

Putting all three on one screen meant a form, a table and a money action
fighting for the same space, and the monthly job buried under the daily one.

### Reports
Sales over time, profit & loss, per product, per staff member, stock levels,
loss-making sales.

### Settings
Shop profile · Users & access · Commission rates · Printer · Backup.

## Screen anatomy

Every screen follows the same skeleton, so learning one teaches the rest:

1. **Page header** — what this screen is, and today's date.
2. **Toolbar** — search on the left, primary action button on the right.
3. **Content** — a data table, or a form in a card.
4. **Dialogs** — for creating and editing, never a separate page.

## Language

**English throughout.** Plain, ordinary POS words — see the language rule in
`08-design-system.md`. Buttons say what happens: *Take Payment*, *Return
Items*, *Give Advance*, *Run Payroll*.
