# 8. Design System

**This file overrides `design-system/dukaan-pos/MASTER.md`**, which was
generated from the UI/UX skill. The generator matched a marketing-landing
pattern with an editorial serif — wrong for a counter tool. What is kept from
it is the palette direction: **high-contrast navy and blue**, drawn from the
government / public-service palette, because it is built for legibility under
tube lights rather than for fashion.

## The one constraint that governs everything

**The person using this cannot comfortably read.**

That is not an accessibility footnote to bolt on at the end. It is the primary
design constraint, and it inverts the usual hierarchy: in most software, text
explains and visuals decorate. Here, **visuals carry the meaning and text
confirms it.**

Ten rules follow from that, and they are not negotiable per screen:

### 1. Numbers are the interface

Money is the largest thing on any screen — 32-48px, weight 700, tabular
figures. Every other element defers to it. A cashier glances at the screen and
the amount is unmissable from a metre away.

- **Never abbreviate.** `Rs 1,200` — never `1.2k`. Abbreviations require
  decoding.
- `font-variant-numeric: tabular-nums` everywhere digits stack in a column, so
  figures line up and a wrong digit is visible by shape.
- Currency prefix always present. A bare number is ambiguous.

### 2. Picture first, word second

Product tiles show the **product photo** at a usable size, with the name below.
For someone who reads slowly, a picture of the charger is recognised in a
fraction of the time the word takes. Where no photo exists, a generated tile of
the category icon on a category colour — still faster than reading.

### 3a. The language rule

**The interface is in English.** Plain, short, ordinary English — the words a
POS uses anywhere, not translated Urdu and not jargon.

> New Sale · Hold · Returns · Credit · Day Close · Expenses · Payroll ·
> Advance · Amount Received · Change Due · Remaining · Cost · Profit

Rules of form:

- **Buttons say what happens.** "Take Payment", not "Proceed". "Return Items",
  not "Submit".
- **Three words maximum** on a button, Title Case.
- **One concept, one word, everywhere.** Cancel is always *Cancel*; confirm is
  always *Confirm*; close is always *Close*.
- **No abbreviations** the reader has to decode. "Qty" is fine because it is on
  every invoice in the world; "Recv." is not.
- Field labels are nouns ("Amount Received"), not instructions ("Enter the
  amount received").

### 3b. Icon plus word, never icon alone

### 4. Colour means one thing, and never means it alone

| Colour | Meaning | Always paired with |
|---|---|---|
| Green | Money in, success, paid | ↓ arrow / check icon |
| Red | Money out, overdue, danger | ↑ arrow / alert icon |
| Amber | Needs attention, due soon | clock icon |
| Blue | Neutral action, primary CTA | action icon |

Colour is never the only carrier — an icon and a word always accompany it. This
serves colour-blindness and low literacy with the same mechanism.

### 5. The screen never moves

Same things, same place, on every screen, forever. Total is always bottom
right. Confirm is always bottom right and always green. Back is always top
left. **Muscle memory replaces reading** — after a week the cashier is not
reading the screen at all, and that only works if nothing ever relocates.

### 6. Big targets, generous gaps

Minimum **56×56px** for anything tappable — above the 44px standard, because
this is a fast counter and may be a touch monitor. 12px minimum between
targets. A mis-tap that voids a bill is a real cost.

### 7. Flat navigation, two levels maximum

A home screen of large tiles, and the screen each tile opens. No nested menus,
no hamburger, no settings buried three levels down. Everything a cashier does
daily is one tap from home.

### 8. Confirm by echo

Before anything irreversible, the screen restates it in the largest type on
screen with the relevant icon:

> **Rs 1,010** ↓ *lena hai*
> **Rs 1,000** ↑ *dena hai*

Not a sentence to parse. Two numbers, two arrows, two colours.

### 9. Sound is feedback

A short high beep on a successful scan, a distinct low buzz on error. Audio is
instant and needs no reading, and in a busy shop the cashier hears it without
looking. Volume is a setting; sound is on by default.

### 10. One light theme, executed well

**No dark mode.** A shop counter under tube lights needs one high-contrast
surface that behaves identically at 9am and 9pm. Two themes would double the
contrast testing and introduce a screen where a number could be misread. This
is a deliberate commitment, not an omission.

## Tokens

### Colour

```css
--navy-900:  #0F172A;   /* primary — headers, nav rail, key text */
--navy-700:  #334155;   /* secondary text, inactive icons */
--slate-500: #64748B;   /* muted labels */
--blue-700:  #0369A1;   /* accent — primary actions, focus ring */
--bg:        #F8FAFC;   /* app background */
--surface:   #FFFFFF;   /* cards, rows, panels */
--border:    #E2E8F0;
--ink:       #020617;   /* body text */

--green-600: #059669;   /* money in, paid, success */
--red-600:   #DC2626;   /* money out, overdue, destructive */
--amber-500: #F59E0B;   /* due soon, needs attention */
```

Neutrals are slate — cool, slightly blue-biased — so they sit with the navy
rather than fighting it. Every foreground/background pair meets 4.5:1; the
money figures clear 7:1.

### Type

**Inter** throughout, self-hosted. **JetBrains Mono** for IMEI numbers,
transaction references, and barcodes, where character-by-character
distinguishability matters more than reading flow.

> **Fonts are bundled with the app, not loaded from Google.** This is an
> offline desktop application; a webfont request that fails leaves the counter
> rendering in a fallback face.

```
money-xl   48 / 700 / tabular    day close, confirm screens
money-lg   32 / 700 / tabular    bill total
money-md   24 / 600 / tabular    line amounts, balances
title      20 / 600              screen headings
body       16 / 400              default — never smaller for anything a
                                 cashier must read
label      14 / 500 / +0.02em    field labels, tile captions
mono       16 / 400              IMEI, reference codes
```

Nothing below 14px anywhere, and nothing below 16px that carries meaning.

### Space & shape

4px base scale: 4, 8, 12, 16, 24, 32, 48. Radius 8px on controls, 12px on
cards, 0 on full-bleed bars. One elevation step for cards, one for modals —
shadows separate layers, they do not decorate.

### Motion

150-250ms, ease-out entering and ease-in leaving, transform and opacity only.
Motion confirms that something happened — a row committing, a total updating —
and nothing animates for its own sake. `prefers-reduced-motion` respected.

### Icons

**Lucide**, 24px default at 2px stroke, one family throughout. No emoji
anywhere in the interface.

## Screen shapes

**Home** — a grid of large tiles: Nayi Bill, Cash Out, Load, Udhaar, Stock,
Din Band. Each tile carries an icon, a Roman Urdu / English label, and a live
number where one exists (today's sales, how much is overdue).

**Billing counter** — three zones that never move: product search and grid on
the left, the running bill in the middle, the total and payment buttons pinned
bottom right. Scanner input is always focused.

**Money services** — pick provider, type the amount, and the screen states in
two big lines what to take and what to give.

**Day close** — one row per account, a denomination pad for cash, expected
hidden until counted.

**Admin** — the only screen that may be text-dense, because the owner uses it
occasionally and deliberately, not fifty times an hour.
