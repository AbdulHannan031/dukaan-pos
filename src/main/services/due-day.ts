/**
 * The shop collects every instalment in the first days of the month, so a
 * plan may fall due no later than the 5th, whoever the customer is.
 */
export const MAX_DUE_DAY = 5

export function clampDueDay(day: unknown): number {
  const n = Math.floor(Number(day))
  if (!Number.isFinite(n) || n < 1) return MAX_DUE_DAY
  return Math.min(n, MAX_DUE_DAY)
}

/**
 * The date of an instalment as YYYY-MM-DD. Built from the parts rather than
 * through toISOString(), which converts to UTC first: in Pakistan that turns
 * midnight on the 5th into the evening of the 4th and every due lands a day
 * early.
 */
export function dueDate(year: number, month: number, day: number): string {
  const d = new Date(year, month, day)
  const p = (n: number): string => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

/**
 * How many months to skip so the first instalment does not fall before the
 * plan starts: a plan opened on the 20th with dues on the 5th begins next
 * month, not fifteen days in the past.
 */
export function firstDueOffset(start: Date, day: number): number {
  return start.getDate() > day ? 1 : 0
}
