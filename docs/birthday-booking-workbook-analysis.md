# Birthday Booking Workbook Analysis

## Scope

This analysis is based on the local workbook
`docs/source-workbooks/Birthdays @ Playville.xlsx`. The workbook is the source of truth
for understanding the current birthday-booking workflow. Proposed CRM improvements are
identified separately so they are not confused with workbook rules.

## Workbook structure

The workbook contains 73 sheets:

- `Food Menu`: menu names and prices.
- `Master`: the blank birthday booking and estimate template.
- 71 copied birthday-event sheets, spanning named bookings from July 2025 through July
  2026. Recent sheets are visible and most historical sheets are hidden.

Operationally, staff copy `Master`, rename the sheet for the child/date, complete the
inputs, and use the calculated sheet as the booking record and expected bill.

## Current birthday workflow

The `Master` sheet has these sections:

| Section | Captured information | Result |
|---|---|---|
| Event details | event date, start/end time, host, child, age, venue, kids, adults, manually selected base price | play-area total |
| Decoration | standard/themed style, description and manual decoration cost | decoration total |
| Food | up to six menu items and per-box quantities for kids and adults, plus each box count | food total |
| Add-ons | Instagram reel, e-invite, pinata, tattoo artist, caricature artist | add-on total |
| Extras | socks, tea/coffee, juice, additional half-hours and manual extra charge | extras total |
| Payment | advance, advance date, adjustment and remarks | expected and remaining amount |
| Policies | guest rates, consumables, age, socks, extra time and exclusive-booking rules | customer information |

The workbook dropdowns currently enforce:

- venue: `Kadugodi` or `Nallurahalli`;
- decoration: `Standard Decoration (Included)` or `Themed Decoration`;
- each add-on: `Yes` or `No`;
- food items: names from `Food Menu!A2:A44`.

## Extracted calculations

```text
extraKidsCharge   = (numberOfKids - 10) * 400
extraAdultsCharge = (numberOfAdults - 10) * 200
playAreaTotal     = basePrice + extraKidsCharge + extraAdultsCharge

kidsBoxUnitPrice  = sum(kidsMenuItemPrice * quantityPerKidsBox)
adultBoxUnitPrice = sum(adultMenuItemPrice * quantityPerAdultBox)
kidsBoxTotal      = kidsBoxUnitPrice * numberOfKidsBoxes
adultBoxTotal     = adultBoxUnitPrice * numberOfAdultBoxes
foodTotal         = kidsBoxTotal + adultBoxTotal

addOnTotal        = sum(price of each selected add-on)
extrasTotal       = sum(extraUnitPrice * quantity)

expectedAmount    = playAreaTotal + decorationTotal + foodTotal
                  + addOnTotal + extrasTotal
remainingAmount   = expectedAmount - advanceReceived - adjustment
```

The base price is manually chosen. Historical sheets contain base prices including
4,000, 4,200, 5,999, 6,999, 7,999 and 8,999. The workbook does not encode how venue,
date, duration or package determines that price. Decoration amount, adjustment and the
generic extra charge are also manual.

The policies printed in the master template state:

- the base includes 10 kids and 10 adults;
- additional kids cost 400 and additional adults cost 200;
- guest children must be eight years old or younger;
- socks are mandatory for parents and kids;
- additional time costs 1,000 per 30 minutes;
- exclusive venue booking is available only on Tuesdays;
- consumables beyond the confirmed guest count are chargeable.

These values should become effective-dated configuration, not constants in Angular or
Java code.

## Food and optional-service findings

The current `Food Menu` contains 31 named items in rows 2-32. Event formulas use column
B as the operative price. Columns C-E retain a 1.15 increase multiplier, old price and
rounded new price, but are not the source used for booking totals.

Historical sheets contain food names no longer present in the current menu, including
renamed items such as `Crispy Paneer Fingers`, `Cream Cheese Bun`, and
`Cheese Garlic Bread`. The CRM must therefore snapshot menu item name and unit price on
the quote. Repricing an old booking from today's catalog would change its agreed total.

Across 71 historical event sheets:

- standard decoration appears 40 times;
- themed decoration appears 31 times;
- food, add-ons, extras and adjustments are genuinely optional;
- all five add-ons have been used historically;
- both branches appear, with one historical spelling variation (`Nallurhalli`).

## Workbook defects not to reproduce

1. The sixth adult-food term multiplies by `F15` rather than `F25`, so the final adult
   menu quantity can be priced incorrectly.
2. Extra-guest formulas are not capped at zero. Counts below ten produce negative
   charges instead of respecting a minimum package price.
3. Dates are a mixture of text and spreadsheet date serials. The CRM needs typed ISO
   dates and times.
4. Venue names are free text in historical copies. The CRM must use branch/resource IDs.
5. Missing food lookups silently become zero through `IFERROR`. New quotes must reject
   invalid selections while existing quotes retain their snapshots.
6. Adjustment has no type, reason, approver or audit history.
7. Advance is a single editable number rather than a payment ledger, so multiple
   receipts, corrections and refunds cannot be reconciled.
8. A copied sheet has no durable booking number, version, invoice number or audit trail.
9. The workbook has no explicit GST rule. The current backend applies 18% GST only to
   its base calculation, which is not equivalent to the full workbook estimate.

## CRM translation

| Workbook concept | CRM model |
|---|---|
| Copied event sheet | one branch-scoped `BirthdayBooking` aggregate |
| Master base price | effective-dated birthday package/rate-card snapshot |
| Kids/adults and extra charges | separate attendance counts and calculated play-area quote lines |
| Food Menu lookup | branch catalog selection with price/name/tax snapshot |
| Kids/adults box composition | reusable or booking-specific food-box selection |
| Decoration/add-ons/extras | typed quote lines, with manager-controlled manual charge |
| Expected amount | versioned quotation/pro-forma total |
| Advance and remaining | payment ledger and server-derived paid/balance totals |
| Event date/start/end | calendar reservation with overlap protection |
| Copied/printed sheet | downloadable/shareable quotation and final invoice documents |

## Decisions required before financial implementation

- Confirm which base package applies by branch, weekday/weekend, duration and guest
  capacity, including whether the historical base amounts remain valid.
- Confirm whether the workbook prices include GST. If tax-exclusive, define which line
  categories are taxable; if tax-inclusive, tax must be derived from the displayed
  price rather than added again.
- Confirm whether customer package birthday discounts apply to play-area charges only
  or to the whole quote.
- Confirm quotation, pro-forma, receipt and final tax-invoice timing.
- Confirm cancellation, reschedule, refund and no-show policies.
- Confirm whether final billing uses confirmed counts, actual counts, or the greater of
  actual attendance and the package minimum.
- Confirm whether the CRM calendar alone is sufficient or Google/Outlook Calendar
  synchronization is required.

Until these decisions are made, calculations should be configuration-driven and the
API should expose the applied rule snapshots with every quote.
