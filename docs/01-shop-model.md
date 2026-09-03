# 1. The Shop Model

## The core insight

Most POS software assumes every sale reduces stock. Here, roughly half the
counter's activity never touches stock at all — it moves money between a
**cash drawer** and an **e-money float** (EasyPaisa / JazzCash agent balance,
).

Mobile load is the exception: that balance sits with the load provider, so the
software does **not** track it — see below.

So the spine of the system is not "sales and inventory". It is:

> **Every transaction moves value between accounts.**

## Everything is an account

The cash drawer is not special. It is one account among several, and so is
every wallet:

- **Cash drawer** — kind `cash`
- **EasyPaisa**, **JazzCash**, **UPaisa** — kind `wallet`
- **Bank account** — kind `bank`
- Anything the admin adds later — NayaPay, SadaPay, a second drawer

**Mobile load is not an account.** The load balance is managed by the load
provider, not by the shop, so the software never tries to hold a figure for it
— a number it cannot verify would only ever be wrong. A load sale is recorded
for the cash taken and the margin earned, and that is all.

**Every money movement in the app names an account.** A sale paid in cash
credits the drawer. An expense debits it. A cash-out debits the drawer and
credits the EasyPaisa account. An employee advance debits the drawer. There is
no separate "float" concept bolted on the side — a wallet is an account with a
balance, exactly like the drawer.

This one decision makes the day-close arithmetic trivially correct, because
every account's expected balance is just:

```
opening balance + everything in − everything out
```

## The daily cycle

The admin enters the opening balances **once**, on the first day: how much cash
is in the drawer, how much is in EasyPaisa, how much in JazzCash. After that
the software carries it:

```
Day 1 close  →  counted cash and counted wallet balances
                        ↓
Day 2 open   →  those counted figures are the opening balances
```

The **counted** figure carries forward, never the expected one. If the drawer
was Rs 300 short, tomorrow starts from what is actually there and the Rs 300 is
recorded as a variance — otherwise the same discrepancy repeats forever and the
books drift away from reality.

## The dual ledger in practice

| Transaction | Cash drawer | E-float |
|---|---|---|
| Sell a charger (cash) | +price | — |
| EasyPaisa cash-out Rs 1,000 | −1,000, +15 fee | +1,000 |
| Send money Rs 1,000 | +1,000, +20 fee | −1,000 |
| Mobile load Rs 100 | +110 | — (balance is the provider's, not tracked) |
| Top up float from distributor | −50,000 | +50,000 |
| Expense (chai, bijli bill) | −amount | — |

## Why this matters

Model it correctly and the app can answer the question these shops can never
answer at closing time:

> **How much cash and how much float should I have right now?**

Counted cash vs expected cash, counted float vs expected float, and the
variance between them. That single report is the reason the shop will keep
using the software after the novelty wears off.

It also produces the real profit number, which is otherwise invisible:

- **Goods margin** = sale price − purchase price
- **Service margin** = fee charged to the customer − fee the telco deducted
