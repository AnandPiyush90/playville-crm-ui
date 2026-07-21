# Birthday Booking and Invoice Backend Architecture Plan

## 1. Objective

Evolve the existing `pv_birthday_bookings` flow into the complete workbook workflow:
event and guest details, configurable packages, decoration, food-box composition,
add-ons, extras, live server-calculated totals, calendar blocking, payment tracking,
and downloadable/shareable invoices.

Extend the existing Spring booking and V9 invoice/payment modules. Do not build a second
invoice engine or keep `advance_paid` as the authoritative payment record.

## 2. Current backend assessment

The current API supports create/list/detail/status and already validates that the child
belongs to the selected customer. It stores branch, customer, child, date, a fixed
2.5-hour interval, one expected-guest count, one food-box count, base/discount/GST,
one advance and a simple status.

It does not represent the workbook accurately:

- kids and adults are collapsed into one `expectedGuests` value;
- the client submits `baseAmount`, while the server has no package/rate-card selection;
- decoration, food components, separate kids/adults boxes, add-ons and extras have no
  line-item model;
- GST is applied to discounted base only because other charges do not exist;
- one mutable `advancePaid` field replaces a real payment ledger;
- only identical start times conflict, so overlapping events can be confirmed;
- a cancelled row continues occupying the database unique key;
- status changes have no transition rules;
- invoices cannot reference a birthday booking or copy an approved booking quote;
- later balance payments cannot be appended to an issued partial invoice.

## 3. Target aggregate

```text
BirthdayBooking
  -> Customer and birthday Kid
  -> CalendarReservation
  -> current BirthdayQuoteRevision
       -> BirthdayQuoteLines
       -> FoodBox selections/components
  -> linked Invoice
       -> immutable InvoiceItems
       -> Payments and Refunds
  -> AuditEvents and ShareAttempts
```

Responsibilities:

- `BirthdayBooking`: party identity, customer/child snapshot reference, schedule,
  attendance, requirements and workflow status.
- `CalendarReservation`: active resource interval for conflict detection.
- `BirthdayQuoteRevision`: an immutable commercial calculation snapshot once approved.
- `BirthdayQuoteLine`: package, guest surcharge, decoration, food, add-on, extra,
  discount/adjustment and tax snapshots.
- Existing `Invoice`, `InvoiceItem` and `Payment`: issued financial records and ledger.

Recommended workflow:

```text
ENQUIRY -> TENTATIVE -> CONFIRMED -> EVENT_IN_PROGRESS -> COMPLETED
   |          |             |
   +----------+-------------+-> CANCELLED
```

An enquiry need not block the calendar. A tentative booking may create an expiring
hold. Confirmation requires an approved quote and a successful calendar reservation.
Completion records actual attendance/extras and issues or reconciles the final invoice.

## 4. Data model and migration

Create the next available Flyway migration after the backend's current V11.

### 4.1 Extend `pv_birthday_bookings`

Add:

- `booking_number VARCHAR(50)` unique;
- `host_name_snapshot` if the customer parent name is not sufficient;
- `birthday_age_snapshot` so the event document does not change with time;
- `expected_kids`, `expected_adults`, `confirmed_kids`, `confirmed_adults`,
  `actual_kids`, `actual_adults`;
- `resource_code` and explicit start/end values rather than assuming every event is
  exactly 2.5 hours;
- `decoration_notes`, `special_requirements` and operational notes as distinct fields;
- `current_quote_revision_id` and `invoice_id` nullable foreign keys;
- `version BIGINT NOT NULL DEFAULT 0` for optimistic locking;
- cancellation/reschedule metadata and external calendar sync state if used.

Convert the restrictive status enum to a versionable `VARCHAR(30)` before adding new
states. Keep legacy columns temporarily for compatibility and backfill existing rows,
but stop reading `base_amount`, `total_amount` and `advance_paid` as financial truth
after quote/payment migration.

### 4.2 Packages and catalogs

Create effective-dated configuration:

- `pv_birthday_packages`: branch, name, included kids/adults, included duration,
  base price, applicable weekdays/time windows, exclusive-booking flag and validity;
- `pv_booking_catalog_items`: category (`DECORATION`, `FOOD`, `ADD_ON`, `EXTRA`), name,
  unit, tax profile, active dates;
- `pv_branch_booking_prices`: branch/catalog item, price and validity;
- optional `pv_food_box_templates` and components if staff reuse named box recipes.

Seed the current workbook values as initial configuration only after PlayVille confirms
them. Values such as 400 per extra kid, 200 per extra adult and 1,000 per extra half-hour
belong to package/catalog versions, not constants.

### 4.3 Quote revisions and lines

`pv_birthday_quote_revisions`:

- booking, revision number and status (`DRAFT`, `APPROVED`, `SUPERSEDED`);
- package/version snapshot reference;
- attendance basis (`EXPECTED`, `CONFIRMED`, `ACTUAL`);
- subtotal, discount, tax, rounding and grand total as `DECIMAL(12,2)`;
- adjustment reason/approval and created/approved audit fields;
- unique `(birthday_booking_id, revision_number)`.

`pv_birthday_quote_lines`:

- stable line number and category (`PLAY_PACKAGE`, `EXTRA_KID`, `EXTRA_ADULT`,
  `DECORATION`, `FOOD_KIDS`, `FOOD_ADULTS`, `ADD_ON`, `EXTRA`, `ADJUSTMENT`);
- optional catalog/package reference;
- description, unit and price snapshots;
- quantity, gross, discount, taxable amount, tax rate/amount and line total;
- metadata JSON for food-box composition or rule details;
- unique `(quote_revision_id, line_number)`.

For food boxes, persist each selected component and its quantity per box. The quote can
either render one summarized box line plus composition metadata or separate component
lines. In both cases, snapshot every component price.

### 4.4 Calendar reservations

Create `pv_calendar_reservations` shared by birthday and later school bookings:
branch, resource, start/end timestamp, source type/id, state (`HOLD`, `CONFIRMED`,
`RELEASED`, `EXPIRED`) and hold expiry.

For a requested interval, a conflict exists when:

```text
existing.startAt < requested.endAt
AND existing.endAt > requested.startAt
AND existing.state IN (HOLD, CONFIRMED)
```

MySQL lacks a general exclusion constraint, so serialize confirmation for the
branch/resource/day using a coordination-row lock or named advisory lock, check overlap,
then insert/update within one transaction. Cancellation and reschedule must release the
old reservation. Return `409 SLOT_CONFLICT` with the conflicting interval.

### 4.5 Invoice linkage

Extend `pv_invoices` with `source_type`, `source_id` and an index. Add invoice type
`BIRTHDAY_BOOKING` and an internally generated booking-service line type, or allow the
existing `SERVICE` type to be generated from quote snapshots without requiring SKU or
package input from the browser.

`BirthdayInvoiceService` copies the approved quote revision into invoice items. The
browser sends a booking/revision reference, never trusted descriptions, prices or tax.
Only invoice/payment tables determine paid and pending amounts after linkage.

## 5. Workbook-equivalent calculation service

Use `BigDecimal`, explicit scale and documented rounding. Rules come from package and
catalog snapshots.

```text
extraKids       = max(kids - includedKids, 0)
extraAdults     = max(adults - includedAdults, 0)
playAreaTotal   = packageBase
                + extraKids * extraKidRate
                + extraAdults * extraAdultRate

kidsBoxUnit     = sum(kidsComponentPrice * quantityPerBox)
adultBoxUnit    = sum(adultComponentPrice * quantityPerBox)
foodTotal       = kidsBoxUnit * kidsBoxCount
                + adultBoxUnit * adultBoxCount

servicesTotal   = decoration + selectedAddOns + quantityBasedExtras
grossSubtotal   = playAreaTotal + foodTotal + servicesTotal
discountTotal   = sum(eligible line discounts) + approvedAdjustment
taxableSubtotal = grossSubtotal - discountTotal
grandTotal      = apply configured inclusive/exclusive tax + rounding
amountPaid      = completed payments - completed refunds
balanceDue      = max(grandTotal - amountPaid, 0)
```

The quote response must explain each applied rule, for example included guest counts,
extra guest rates, package version, tax mode and discount scope. Never silently price a
missing/inactive catalog selection as zero.

## 6. API contract

Retain `/api/v1` and the `{ success, data, timestamp }` envelope. Use decimal strings
for money, `Idempotency-Key` for side-effect commands, and version/`If-Match` for edits.

### 6.1 Catalog and availability

- `GET /birthday-booking-catalog?date&start&end`
- `GET /birthday-packages?date&start&end`
- `GET /birthday-bookings/availability?date&start&end&resourceCode`
- `GET /birthday-bookings/calendar?from&to`

Catalog responses return IDs, effective prices, units, tax profile and availability for
the authenticated branch.

### 6.2 Booking queries

- `GET /birthday-bookings?from&to&status&paymentStatus&search&page&size`
- `GET /birthday-bookings/{id}`

The detail response includes booking version, customer/kid snapshot, schedule,
attendance, current quote and revision, payment list, invoice summary, exact totals,
reservation/sync state and `allowedActions`.

### 6.3 Booking and quote commands

- `POST /birthday-bookings`: create an enquiry/draft.
- `PUT /birthday-bookings/{id}`: update permitted event details.
- `PUT /birthday-bookings/{id}/quote`: replace selections and receive a complete
  server-calculated draft quote.
- `POST /birthday-bookings/{id}/confirm`: approve quote and atomically reserve calendar.
- `POST /birthday-bookings/{id}/reschedule`.
- `POST /birthday-bookings/{id}/cancel`.
- `POST /birthday-bookings/{id}/start-event`.
- `POST /birthday-bookings/{id}/complete`: submit actual attendance/extras and produce
  the final quote revision/invoice according to policy.

Example draft request:

```json
{
  "customerId": 412,
  "kidId": 733,
  "partyDate": "2026-08-16",
  "slotStart": "16:00:00",
  "slotEnd": "18:30:00",
  "resourceCode": "PLAY_AREA",
  "expectedKids": 15,
  "expectedAdults": 18,
  "birthdayAge": 6,
  "notes": "Blue and white theme"
}
```

Example quote replacement:

```json
{
  "version": 2,
  "packageId": 21,
  "decoration": {
    "catalogItemId": 301,
    "notes": "Blue and white balloon arch"
  },
  "kidsFoodBox": {
    "boxCount": 15,
    "components": [
      { "catalogItemId": 101, "quantityPerBox": "1" },
      { "catalogItemId": 118, "quantityPerBox": "1" }
    ]
  },
  "adultFoodBox": {
    "boxCount": 18,
    "components": [
      { "catalogItemId": 107, "quantityPerBox": "1" }
    ]
  },
  "addOns": [
    { "catalogItemId": 401, "quantity": "1" }
  ],
  "extras": [
    { "catalogItemId": 501, "quantity": "8" }
  ]
}
```

### 6.4 Payments and invoices

- `POST /birthday-bookings/{id}/payments`: append an advance or balance payment.
- `GET /birthday-bookings/{id}/payments`.
- `POST /birthday-bookings/{id}/refunds` for authorized roles.
- `POST /birthday-bookings/{id}/invoice`: issue from an approved quote when issuance is
  not automatic.
- Reuse `GET /invoices/{id}`, `GET /invoices/{id}/document` and
  `POST /invoices/{id}/share`.

Extend the invoice service with post-issue `addPayment`. It must support a legitimate
unpaid or partially paid issued invoice rather than requiring all payment activity in
one finalization request.

## 7. Transactions and integrations

- Confirm: lock booking/version, validate quote, acquire interval lock, create confirmed
  reservation, transition status, append audit/outbox records, commit.
- Payment: lock invoice, enforce idempotency, append ledger row, recompute payment
  status/paid/balance, append audit record, commit.
- Complete: lock booking, validate actual attendance, create final quote revision and
  invoice snapshot, complete reservation/status, append outbox events, commit.

Use an outbox for PDF generation, email/WhatsApp share, staff notifications and external
calendar synchronization. Provider failure must not undo a confirmed CRM reservation;
store sync status and support idempotent retry.

## 8. Security, audit and errors

- Resolve branch from JWT and enforce it on booking, quote, invoice, payment and catalog
  lookups.
- Staff may manage drafts and collect permitted payments. Manager/admin approval is
  required for large manual adjustments, refunds, voids and policy overrides.
- Audit schedule, quote revisions, approvals, status transitions, payment/refund,
  invoice and share activity.
- Mask personal and payment-reference data in logs.

Stable error codes should include:

- `SLOT_CONFLICT` (409);
- `BOOKING_VERSION_CONFLICT` (409);
- `INVALID_STATUS_TRANSITION` (422);
- `QUOTE_NOT_APPROVED` (422);
- `CATALOG_ITEM_UNAVAILABLE` (422);
- `ADJUSTMENT_APPROVAL_REQUIRED` (403/422);
- `PAYMENT_EXCEEDS_BALANCE` (422 unless overpayment is supported);
- `IDEMPOTENCY_KEY_REUSED` (409);
- `INVOICE_ALREADY_ISSUED` (409).

## 9. Implementation sequence

1. Confirm package/rate, GST, discount scope, invoice timing and cancellation policies.
2. Add characterization tests for existing birthday APIs and legacy data.
3. Add booking version/status/snapshot fields and catalog/rate configuration.
4. Implement quote revision/line persistence and calculation tests.
5. Implement interval availability plus transactional confirm/reschedule/cancel.
6. Backfill legacy birthday rows into initial quote snapshots where possible.
7. Add invoice source linkage and approved-quote-to-invoice mapping.
8. Add ledger-based advance, balance payment and refund APIs.
9. Add completion/actual-attendance reconciliation and document/share outbox.
10. Publish OpenAPI and migrate Angular to the new typed contracts.
11. Retire reads/writes of legacy totals and advance after a monitored compatibility
    period.

## 10. Required tests

- Calculation tests reproducing workbook scenarios, including extra guests, both food
  boxes, every add-on, extras, discounts, adjustments and tax.
- Regression test proving the sixth adult-food quantity uses the correct component.
- Tests proving counts below the included minimum never reduce package price.
- Concurrency tests proving overlapping confirmations cannot both succeed.
- Cancel/reschedule release, status-transition, role and branch-isolation tests.
- Idempotent invoice/payment/refund/share tests.
- Catalog snapshot tests proving later menu changes do not alter historical quotes.
- Migration tests for existing `pv_birthday_bookings`.
- PDF golden tests verifying booking, line, tax, paid and pending figures.
