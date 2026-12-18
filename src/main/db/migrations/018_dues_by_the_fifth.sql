-- Every instalment falls due by the 5th.
--
-- The shop collects in the first days of the month, and that holds for every
-- customer, including the ones whose plans were written before the rule. New
-- plans are already held to it; this brings the open ones into line.
--
-- Only what is still owed moves. A paid instalment is history and keeps the
-- date it was paid against.
--
--   later than the 5th - comes back to the 5th of the SAME month, which is the
--     owner's decision: the instalment for a month is collected in that month.
--     One that was due on the 20th and is still unpaid after the 5th will show
--     as overdue from the 5th.
--
--   the 4th, on a plan set for the 5th - an old fault stored each date a day
--     early. These go to the 5th they were always meant to be.
--
--   the 1st to the 5th otherwise - already inside the rule, left alone.
--
-- The dates as they were are kept, so the change can be read back or undone.

CREATE TABLE due_date_changes (
  due_id     INTEGER PRIMARY KEY REFERENCES repayment_dues(id),
  old_date   TEXT NOT NULL,
  new_date   TEXT NOT NULL,
  changed_at TEXT NOT NULL
);

INSERT INTO due_date_changes (due_id, old_date, new_date, changed_at)
SELECT d.id,
       d.due_date,
       CASE
         WHEN CAST(strftime('%d', d.due_date) AS INTEGER) > 5
           THEN date(d.due_date, 'start of month', '+4 days')
         ELSE date(d.due_date, '+1 day')
       END,
       strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  FROM repayment_dues d
  JOIN repayment_plans p ON p.id = d.plan_id
 WHERE d.status IN ('pending', 'partial')
   AND (CAST(strftime('%d', d.due_date) AS INTEGER) > 5
        OR (strftime('%d', d.due_date) = '04' AND p.due_day = 5));

UPDATE repayment_dues
   SET due_date = (SELECT new_date FROM due_date_changes c WHERE c.due_id = repayment_dues.id)
 WHERE id IN (SELECT due_id FROM due_date_changes);

UPDATE repayment_plans SET due_day = 5 WHERE due_day > 5;
