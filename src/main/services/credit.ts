import { getDb, tx } from '../db'
import { currentDay } from './daybook'

export interface ReceivableRow {
  id: number
  customer_id: number
  customer_name: string
  phone: string | null
  given_by: string | null
  principal: number
  total_due: number
  paid_amount: number
  balance: number
  mode: 'open' | 'scheduled'
  status: string
  opened_at: string
  days_old: number
  next_due: string | null
  overdue_days: number
  promises_broken: number
  reschedules: number
  /** The items this debt paid for, straight off the original bill. */
  items: string | null
  note: string | null
  dues_total: number
  dues_paid: number
  next_due_amount: number | null
}

const RECEIVABLE_SELECT = `
  SELECT r.*, c.name AS customer_name, c.phone, u.name AS given_by,
         (SELECT group_concat(it.name_snapshot || ' ×' || it.qty, ', ')
            FROM invoice_items it WHERE it.invoice_id = r.origin_invoice_id) AS items,
         CAST(julianday('now') - julianday(r.opened_at) AS INTEGER) AS days_old,
         (SELECT MIN(d.due_date) FROM repayment_dues d
            JOIN repayment_plans p ON p.id = d.plan_id
           WHERE p.receivable_id = r.id AND d.status IN ('pending','partial')) AS next_due,
         (SELECT COUNT(*) FROM promises_to_pay pr WHERE pr.receivable_id = r.id AND pr.status = 'broken') AS promises_broken,
         (SELECT COUNT(*) FROM reschedules rs JOIN repayment_plans p2 ON p2.id = rs.plan_id
           WHERE p2.receivable_id = r.id) AS reschedules,
         (SELECT COUNT(*) FROM repayment_dues d3 JOIN repayment_plans p3 ON p3.id = d3.plan_id
           WHERE p3.receivable_id = r.id) AS dues_total,
         (SELECT COUNT(*) FROM repayment_dues d4 JOIN repayment_plans p4 ON p4.id = d4.plan_id
           WHERE p4.receivable_id = r.id AND d4.status = 'paid') AS dues_paid,
         (SELECT d5.amount - d5.paid_amount FROM repayment_dues d5
            JOIN repayment_plans p5 ON p5.id = d5.plan_id
           WHERE p5.receivable_id = r.id AND d5.status IN ('pending','partial')
           ORDER BY d5.due_date LIMIT 1) AS next_due_amount
    FROM receivables r
    JOIN customers c ON c.id = r.customer_id
    LEFT JOIN users u ON u.id = r.given_by_user_id`

function withOverdue(rows: ReceivableRow[]): ReceivableRow[] {
  const todayMs = Date.now()
  return rows.map((r) => {
    // A scheduled debt is late against its due date; an open balance has no
    // due date to be late against, so its age stands in.
    const overdue_days = r.next_due
      ? Math.max(0, Math.floor((todayMs - new Date(r.next_due).getTime()) / 86_400_000))
      : r.mode === 'open'
        ? r.days_old
        : 0
    return { ...r, overdue_days }
  })
}

export function listReceivables(status: 'open' | 'all' = 'open'): ReceivableRow[] {
  const where = status === 'open' ? "WHERE r.status = 'open'" : ''
  const rows = getDb()
    .prepare(`${RECEIVABLE_SELECT} ${where} ORDER BY r.opened_at`)
    .all() as unknown as ReceivableRow[]
  return withOverdue(rows)
}

export function customerReceivables(customerId: number): ReceivableRow[] {
  const rows = getDb()
    .prepare(`${RECEIVABLE_SELECT} WHERE r.customer_id = ? ORDER BY r.opened_at DESC`)
    .all(customerId) as unknown as ReceivableRow[]
  return withOverdue(rows)
}

/** Records a payment against a debt, oldest due first when a schedule exists. */
export function recordCreditPayment(
  p: { receivable_id: number; amount: number; account_id: number; discount?: number },
  userId: number
): void {
  const db = getDb()
  if (p.amount <= 0) throw new Error('Amount likhein')
  tx(() => {
    const day = currentDay(userId)
    const r = db.prepare('SELECT * FROM receivables WHERE id = ?').get(p.receivable_id) as unknown as
      | { id: number; customer_id: number; balance: number; paid_amount: number }
      | undefined
    if (!r) throw new Error('Udhaar nahi mila')

    const discount = p.discount ?? 0
    const applied = p.amount + discount
    if (applied > r.balance) throw new Error(`Sirf ${r.balance / 100} baqi hai`)

    db.prepare(
      `INSERT INTO credit_payments (receivable_id, amount, discount, account_id, day_id, user_id, at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(p.receivable_id, p.amount, discount, p.account_id, day.id, userId, new Date().toISOString())

    const newBalance = r.balance - applied
    db.prepare(
      `UPDATE receivables SET paid_amount = paid_amount + ?, balance = ?,
         status = CASE WHEN ? <= 0 THEN 'settled' ELSE status END,
         settled_at = CASE WHEN ? <= 0 THEN ? ELSE settled_at END
       WHERE id = ?`
    ).run(applied, newBalance, newBalance, newBalance, new Date().toISOString(), p.receivable_id)

    db.prepare('UPDATE customers SET balance = balance - ? WHERE id = ?').run(applied, r.customer_id)
    db.prepare('UPDATE accounts SET current_balance = current_balance + ? WHERE id = ?').run(p.amount, p.account_id)

    // Oldest due first, which is what a partial payment means in practice.
    let left = applied
    const dues = db
      .prepare(
        `SELECT d.* FROM repayment_dues d JOIN repayment_plans pl ON pl.id = d.plan_id
          WHERE pl.receivable_id = ? AND d.status IN ('pending','partial') ORDER BY d.due_date`
      )
      .all(p.receivable_id) as unknown as { id: number; amount: number; paid_amount: number }[]
    for (const d of dues) {
      if (left <= 0) break
      const owed = d.amount - d.paid_amount
      const pay = Math.min(owed, left)
      db.prepare("UPDATE repayment_dues SET paid_amount = paid_amount + ?, status = CASE WHEN paid_amount + ? >= amount THEN 'paid' ELSE 'partial' END WHERE id = ?")
        .run(pay, pay, d.id)
      left -= pay
    }

    // A payment keeps whatever promise was outstanding.
    db.prepare("UPDATE promises_to_pay SET status = 'kept' WHERE receivable_id = ? AND status = 'pending'").run(
      p.receivable_id
    )
    refreshRating(r.customer_id)
  })
}

/**
 * Attaches a schedule to an existing balance. No new debt is created — the
 * balance is simply split into dated instalments, which is what stops udhaar
 * and qist from counting the same money twice.
 */
export function schedule(
  p: { receivable_id: number; months: number; due_day: number; start_date: string; late_fee_type?: 'none' | 'flat' | 'per_day'; late_fee_amount?: number },
  _userId: number
): number {
  const db = getDb()
  return tx(() => {
    const r = db.prepare('SELECT * FROM receivables WHERE id = ?').get(p.receivable_id) as unknown as
      | { balance: number; mode: string }
      | undefined
    if (!r) throw new Error('Udhaar nahi mila')
    if (r.mode === 'scheduled') throw new Error('Pehle se qist bani hui hai')
    if (p.months < 1) throw new Error('Kitne maheene?')

    const monthly = Math.ceil(r.balance / p.months)
    const info = db
      .prepare(
        `INSERT INTO repayment_plans
           (receivable_id, months, monthly_amount, down_payment, start_date, due_day,
            late_fee_type, late_fee_amount, created_from_balance, status, created_at)
         VALUES (?, ?, ?, 0, ?, ?, ?, ?, ?, 'active', ?)`
      )
      .run(
        p.receivable_id,
        p.months,
        monthly,
        p.start_date,
        p.due_day,
        p.late_fee_type ?? 'none',
        p.late_fee_amount ?? 0,
        r.balance,
        new Date().toISOString()
      )
    const planId = Number(info.lastInsertRowid)

    let remaining = r.balance
    const start = new Date(p.start_date)
    for (let i = 0; i < p.months; i++) {
      const due = new Date(start.getFullYear(), start.getMonth() + i, p.due_day)
      const amount = Math.min(monthly, remaining)
      remaining -= amount
      db.prepare('INSERT INTO repayment_dues (plan_id, seq, due_date, amount) VALUES (?, ?, ?, ?)').run(
        planId,
        i + 1,
        due.toISOString().slice(0, 10),
        amount
      )
    }
    db.prepare("UPDATE receivables SET mode = 'scheduled' WHERE id = ?").run(p.receivable_id)
    return planId
  })
}

/** Reschedules, keeping the original so the count of reschedules is visible. */
export function reschedule(
  p: { plan_id: number; months: number; reason: string },
  userId: number
): void {
  const db = getDb()
  tx(() => {
    const plan = db.prepare('SELECT * FROM repayment_plans WHERE id = ?').get(p.plan_id) as unknown as
      | { id: number; receivable_id: number; due_day: number }
      | undefined
    if (!plan) throw new Error('Plan nahi mila')
    const old = db.prepare('SELECT * FROM repayment_dues WHERE plan_id = ?').all(p.plan_id)
    const r = db.prepare('SELECT balance FROM receivables WHERE id = ?').get(plan.receivable_id) as unknown as {
      balance: number
    }
    const monthly = Math.ceil(r.balance / p.months)

    db.prepare(
      'INSERT INTO reschedules (plan_id, old_schedule, new_months, new_monthly_amount, reason, approved_by, at) VALUES (?, ?, ?, ?, ?, ?, ?)'
    ).run(p.plan_id, JSON.stringify(old), p.months, monthly, p.reason, userId, new Date().toISOString())

    db.prepare("DELETE FROM repayment_dues WHERE plan_id = ? AND status = 'pending'").run(p.plan_id)
    let remaining = r.balance
    const now = new Date()
    for (let i = 0; i < p.months; i++) {
      const due = new Date(now.getFullYear(), now.getMonth() + i + 1, plan.due_day)
      const amount = Math.min(monthly, remaining)
      remaining -= amount
      db.prepare('INSERT INTO repayment_dues (plan_id, seq, due_date, amount) VALUES (?, ?, ?, ?)').run(
        p.plan_id,
        i + 1,
        due.toISOString().slice(0, 10),
        amount
      )
    }
    db.prepare('UPDATE repayment_plans SET months = ?, monthly_amount = ? WHERE id = ?').run(p.months, monthly, p.plan_id)
  })
}

export function addPromise(
  p: { receivable_id: number; promised_date: string; promised_amount: number; note?: string },
  userId: number
): void {
  getDb()
    .prepare(
      `INSERT INTO promises_to_pay (receivable_id, promised_date, promised_amount, status, note, user_id, made_at)
       VALUES (?, ?, ?, 'pending', ?, ?, ?)`
    )
    .run(p.receivable_id, p.promised_date, p.promised_amount, p.note ?? null, userId, new Date().toISOString())
}

export function addFollowUp(
  p: { receivable_id: number; channel: string; outcome?: string; note?: string; next_follow_up_date?: string },
  userId: number
): void {
  getDb()
    .prepare(
      `INSERT INTO follow_ups (receivable_id, channel, outcome, note, next_follow_up_date, user_id, at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      p.receivable_id,
      p.channel,
      p.outcome ?? null,
      p.note ?? null,
      p.next_follow_up_date ?? null,
      userId,
      new Date().toISOString()
    )
}

export function writeOff(p: { receivable_id: number; reason: string }, userId: number): void {
  const db = getDb()
  tx(() => {
    const r = db.prepare('SELECT * FROM receivables WHERE id = ?').get(p.receivable_id) as unknown as
      | { balance: number; customer_id: number }
      | undefined
    if (!r) throw new Error('Udhaar nahi mila')
    db.prepare('INSERT INTO write_offs (receivable_id, amount, reason, approved_by, at) VALUES (?, ?, ?, ?, ?)').run(
      p.receivable_id,
      r.balance,
      p.reason,
      userId,
      new Date().toISOString()
    )
    // Stays visible in history rather than quietly disappearing.
    db.prepare("UPDATE receivables SET status = 'written_off', balance = 0 WHERE id = ?").run(p.receivable_id)
    db.prepare('UPDATE customers SET balance = balance - ? WHERE id = ?').run(r.balance, r.customer_id)
  })
}

/**
 * Marks promises broken once their date has passed unpaid, then derives the
 * customer's rating. Never set by hand — it is evidence, not an opinion.
 */
export function refreshPromisesAndRatings(): void {
  const db = getDb()
  db.prepare("UPDATE promises_to_pay SET status = 'broken' WHERE status = 'pending' AND date(promised_date) < date('now')").run()
  const customers = db.prepare('SELECT id FROM customers').all() as unknown as { id: number }[]
  for (const c of customers) refreshRating(c.id)
}

function refreshRating(customerId: number): void {
  const db = getDb()
  const stats = db
    .prepare(
      `SELECT
         (SELECT COUNT(*) FROM promises_to_pay p JOIN receivables r ON r.id = p.receivable_id
           WHERE r.customer_id = ?1 AND p.status = 'broken') AS broken,
         (SELECT COUNT(*) FROM receivables r WHERE r.customer_id = ?1 AND r.status = 'open'
            AND julianday('now') - julianday(r.opened_at) > 45) AS stale`
    )
    .get(customerId) as unknown as { broken: number; stale: number }
  const rating = stats.broken >= 2 || stats.stale > 0 ? 'overdue' : stats.broken === 1 ? 'slow' : 'ontime'
  db.prepare('UPDATE customers SET rating = ? WHERE id = ?').run(rating, customerId)
}

export function receivableDetail(id: number): {
  receivable: ReceivableRow | null
  dues: unknown[]
  payments: unknown[]
  promises: unknown[]
  followUps: unknown[]
} {
  const db = getDb()
  const rows = withOverdue(
    db.prepare(`${RECEIVABLE_SELECT} WHERE r.id = ?`).all(id) as unknown as ReceivableRow[]
  )
  return {
    receivable: rows[0] ?? null,
    dues: db
      .prepare('SELECT d.* FROM repayment_dues d JOIN repayment_plans p ON p.id = d.plan_id WHERE p.receivable_id = ? ORDER BY d.due_date')
      .all(id),
    payments: db.prepare('SELECT * FROM credit_payments WHERE receivable_id = ? ORDER BY id DESC').all(id),
    promises: db.prepare('SELECT * FROM promises_to_pay WHERE receivable_id = ? ORDER BY id DESC').all(id),
    followUps: db.prepare('SELECT * FROM follow_ups WHERE receivable_id = ? ORDER BY id DESC').all(id)
  }
}

/** Total exposure, and how much of it is old, broken down by who gave it. */
export function creditExposure(): {
  total: number
  overdue90: number
  written_off: number
  by_user: { name: string; given: number; outstanding: number }[]
} {
  const db = getDb()
  const total = (db.prepare("SELECT COALESCE(SUM(balance),0) AS n FROM receivables WHERE status = 'open'").get() as unknown as { n: number }).n
  const overdue90 = (db
    .prepare("SELECT COALESCE(SUM(balance),0) AS n FROM receivables WHERE status = 'open' AND julianday('now') - julianday(opened_at) > 90")
    .get() as unknown as { n: number }).n
  const written_off = (db.prepare('SELECT COALESCE(SUM(amount),0) AS n FROM write_offs').get() as unknown as { n: number }).n
  const by_user = db
    .prepare(
      `SELECT COALESCE(u.name,'—') AS name,
              COALESCE(SUM(r.total_due),0) AS given,
              COALESCE(SUM(CASE WHEN r.status='open' THEN r.balance ELSE 0 END),0) AS outstanding
         FROM receivables r LEFT JOIN users u ON u.id = r.given_by_user_id
        GROUP BY u.name ORDER BY outstanding DESC`
    )
    .all() as unknown as { name: string; given: number; outstanding: number }[]
  return { total, overdue90, written_off, by_user }
}
