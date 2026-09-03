// Migrations are imported as strings so they are bundled into the main-process
// build. Reading them from disk at runtime works in dev and then fails in a
// packaged app, which is exactly the kind of bug that only shows up on the
// shop's machine.
import init from './001_init.sql?raw'
import catalogSales from './002_catalog_sales.sql?raw'
import moneyDaybook from './003_money_daybook.sql?raw'
import credit from './004_credit.sql?raw'
import full from './005_full.sql?raw'
import accessLedger from './006_access_ledger.sql?raw'
import payrollDays from './007_payroll_days.sql?raw'
import returns from './008_returns.sql?raw'
import sellHandsets from './009_sell_handsets.sql?raw'
import creditNote from './010_credit_note.sql?raw'
import cashierInventory from './011_cashier_inventory.sql?raw'

export interface Migration {
  version: number
  name: string
  sql: string
}

/** Ordered. Append new migrations; never edit one that has shipped. */
export const migrations: Migration[] = [
  { version: 1, name: '001_init', sql: init },
  { version: 2, name: '002_catalog_sales', sql: catalogSales },
  { version: 3, name: '003_money_daybook', sql: moneyDaybook },
  { version: 4, name: '004_credit', sql: credit },
  { version: 5, name: '005_full', sql: full },
  { version: 6, name: '006_access_ledger', sql: accessLedger },
  { version: 7, name: '007_payroll_days', sql: payrollDays },
  { version: 8, name: '008_returns', sql: returns },
  { version: 9, name: '009_sell_handsets', sql: sellHandsets },
  { version: 10, name: '010_credit_note', sql: creditNote },
  { version: 11, name: '011_cashier_inventory', sql: cashierInventory }
]
