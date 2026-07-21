# Birthday Booking and Invoice Angular UI Plan

## 1. Objective

Replace the basic birthday form inside `BookingsComponent` with a dedicated operational
workspace matching the useful workbook flow: choose the customer/child and event slot,
set kids/adults, select package, decoration, food, add-ons and extras, see a live
server-calculated quote, collect advance, block the calendar, and download/share the
invoice.

The backend remains authoritative for price, tax, discounts, paid amount and balance.
The browser must not recreate spreadsheet formulas as financial truth.

## 2. Current Angular gaps

The existing `/admin/bookings` component mixes birthday and school forms and both lists.
Its birthday form contains customer, child, date, slot start, combined guests, a single
food-box count, client-entered base, discount and one advance. The template exposes only
a subset of those controls. It has no separate kids/adults, end time, package selection,
decoration details, menu composition, add-ons, extras, quote revision, calendar view,
payment history or invoice actions.

Responses and rows are mostly `any`, and there is no detail/edit route. The new feature
should use typed models and a dedicated API service.

## 3. Routes and feature structure

| Route | Screen |
|---|---|
| `/admin/birthday-bookings` | searchable list and calendar toggle |
| `/admin/birthday-bookings/new` | booking/quote workspace |
| `/admin/birthday-bookings/:id` | operational detail, payments and invoice actions |
| `/admin/birthday-bookings/:id/edit` | permitted event/quote editing |

Suggested standalone structure:

```text
src/app/admin/birthday-bookings/
  data-access/
    birthday-booking-api.service.ts
    birthday-booking.models.ts
    birthday-booking.mapper.ts
    birthday-booking-draft.store.ts
  pages/
    birthday-booking-list/
    birthday-booking-workspace/
    birthday-booking-detail/
  components/
    customer-kid-picker/
    event-schedule/
    guest-counts/
    package-picker/
    decoration-editor/
    food-box-builder/
    add-on-picker/
    extras-editor/
    quote-summary/
    payment-panel/
    booking-timeline/
    invoice-actions/
```

Use Angular signals or a small RxJS feature store and the existing service patterns. Do
not add NgRx. Reuse customer search, auth, toast, form validation, loading spinner and
invoice document/share behavior.

## 4. Birthday workspace

Use a task-focused form with a sticky quote/payment summary.

```text
+----------------------------------------------------------------+
| Birthday booking                     Enquiry / slot availability |
+----------------------------------------+-------------------------+
| 1 Customer and birthday child         | Quote                  |
| 2 Date, start/end, branch/resource    | Play area    10,599.00 |
|   [Check availability]                | Decoration    4,000.00 |
| 3 Kids, adults, turning age           | Food          5,666.00 |
| 4 Birthday package                    | Add-ons      10,200.00 |
| 5 Decoration                          | Extras            0.00 |
| 6 Kids and adults food boxes          | Tax/discount       ... |
| 7 Add-ons and extras                  | Total        30,465.00 |
| 8 Notes and policies                  | Paid          4,500.00 |
|                                        | Pending      25,965.00 |
| [Save enquiry] [Confirm booking]      | [Record payment]        |
+----------------------------------------+-------------------------+
```

This preserves the spreadsheet's visible sections while improving them:

- package selected from valid branch/date/time options instead of typing base price;
- kids and adults entered separately, with included and extra counts explained;
- separate kids/adults box builders with unlimited components rather than six fixed
  rows;
- searchable menu picker showing item name, per-unit price and availability;
- yes/no add-ons become selectable rows with price and optional quantity;
- standard extras use catalog rows; custom charges require role, amount and reason;
- quote totals show applied rules and whether they are draft or approved.

## 5. Screen behavior

### 5.1 Customer and child

- Reuse customer search; allow new-customer onboarding without losing a saved draft.
- Load only active children belonging to the customer.
- Show child age from DOB and store the event age snapshot returned by the API.
- Keep host/contact details editable only where the customer model permits; show what
  will appear on the document.

### 5.2 Schedule and calendar

- Use typed date/time controls and show branch time zone.
- Check availability after a complete interval is entered, with debouncing.
- Confirmation always rechecks on the server.
- On `409 SLOT_CONFLICT`, preserve all selections, show the conflicting interval and
  offer a time change.
- Calendar/list view distinguishes enquiry, hold, confirmed, completed and cancelled;
  cancelled bookings remain in history without appearing as active blocks.

### 5.3 Food boxes

- Tabs or adjacent sections for Kids box and Adults box.
- Each row shows menu item, quantity per box, current unit price and component subtotal.
- Box count is independent for kids/adults and defaults from guest counts only as a user
  convenience.
- Display box unit price and total separately, matching the workbook model.
- Old bookings display inactive/renamed item snapshots without allowing them on a new
  quote.

### 5.4 Quote refresh

- Refresh the server quote whenever package, attendance or selections change.
- Debounce changes and cancel stale preview calls with `switchMap`.
- Display subtotal, discounts/adjustments, tax, rounding, total, paid and pending from
  the latest response.
- Clearly label an unsaved preview, saved draft revision and approved quote.
- A manager adjustment requires a reason and approval state.

### 5.5 Confirmation and payment

- Confirm action summarizes date/time, guest counts, selections and amount.
- Calendar reservation and quote approval happen through one backend command.
- Record every advance/balance payment separately with amount, mode, reference, date and
  note. Default to pending balance but allow a smaller advance.
- Attach an idempotency key, disable double submission and refresh the booking response
  after success. Never increment paid totals locally.
- Show a payment history with refund/void actions only for authorized roles.

### 5.6 Completion and invoice

- Completion captures actual kids/adults, additional time, consumables and other event-
  day extras.
- Show the difference between approved and final quote before confirmation.
- Once issued, show invoice number/status and View, Download PDF, Print and Share.
- Download using authenticated Blob response and revoke temporary URLs.
- Share dialog validates destination/channel and displays queued/sent/failed state.

## 6. Typed client models

Transport money as decimal strings.

```typescript
export type BirthdayBookingStatus =
  | 'ENQUIRY'
  | 'TENTATIVE'
  | 'CONFIRMED'
  | 'EVENT_IN_PROGRESS'
  | 'COMPLETED'
  | 'CANCELLED';

export interface BookingMoneySummary {
  subtotal: string;
  discountTotal: string;
  taxTotal: string;
  roundingAdjustment: string;
  grandTotal: string;
  amountPaid: string;
  balanceDue: string;
}

export interface BirthdayBookingResponse {
  id: number;
  bookingNumber: string;
  branchId: number;
  version: number;
  customer: BookingCustomerSnapshot;
  kid: BirthdayKidSnapshot;
  partyDate: string;
  slotStart: string;
  slotEnd: string;
  timeZone: string;
  expectedKids: number;
  expectedAdults: number;
  actualKids?: number;
  actualAdults?: number;
  status: BirthdayBookingStatus;
  reservationState: 'NONE' | 'HOLD' | 'CONFIRMED' | 'SYNC_FAILED';
  quote?: BirthdayQuoteResponse;
  payments: BookingPayment[];
  invoice?: BookingInvoiceSummary;
  totals: BookingMoneySummary;
  allowedActions: string[];
}
```

`BirthdayBookingApiService` should provide one typed method for each documented query
and command, unwrap the API envelope centrally, preserve error codes/field errors, and
avoid endpoint fallbacks or `any` casts.

## 7. Draft and request state

The feature-local draft store holds form values, catalog IDs and quantities, current
quote/version, dirty state and independent request statuses. Do not store customer or
payment data in browser storage.

Track loading/error states independently for initial load, customer lookup, catalog,
availability, quote refresh, save, confirm, payment, completion, document and share.
Always clear loading in both `next` and `error`, normalize responses before binding and
call `detectChanges()` where this application has known rendering issues.

On version conflict, reload the server booking and show a comparison before discarding
local edits. Offline/timeouts must never be presented as a successful booking or
payment.

## 8. Validation and errors

- customer and child required; child must belong to customer;
- party date/start/end required, end after start and allowed branch hours;
- non-negative kids/adults and package minimum explained;
- positive box/component/add-on quantities;
- selected catalog item must be active for the booking date;
- adjustment/custom charge requires amount, reason and permitted role;
- payment positive and not above current balance unless overpayment is supported;
- actual counts required for completion;
- cancellation/reschedule reasons required by policy.

Map `fieldErrors` to controls. Present codes such as `SLOT_CONFLICT`,
`BOOKING_VERSION_CONFLICT`, `CATALOG_ITEM_UNAVAILABLE` and
`ADJUSTMENT_APPROVAL_REQUIRED` with targeted recovery actions.

## 9. Theme and accessibility

- Use global tokens such as `--surface`, `--text`, `--text-muted`, `--border`,
  `--primary`, `--danger` and `--success`.
- Remove hardcoded muted text/input/table colors from the current bookings SCSS when the
  feature replaces it.
- Use the shared spinner and restrained operational panels.
- Provide visible labels, keyboard-accessible selection, associated errors and live
  announcements for saves/conflicts.
- Do not communicate payment/status only through color.
- Provide responsive table overflow or compact cards on narrow screens.

## 10. Existing invoice integration

Link birthday detail to `/admin/invoices/:id` and reuse the invoice detail/document/share
components. Extend invoice models with `sourceType`, `sourceId` and booking context.

Do not ask staff to reconstruct birthday charges manually in `/admin/invoices/new`.
Birthday invoices must originate from the approved quote revision so every amount is
traceable.

## 11. Implementation sequence

1. Update backend OpenAPI and add typed birthday models/API service.
2. Add routes, list/detail shells and navigation.
3. Build customer/child, schedule and separate guest-count sections.
4. Build package, decoration, food-box, add-on and extras selection.
5. Add server quote refresh and sticky exact totals.
6. Add save/confirm/reschedule/cancel with version/idempotency handling.
7. Add payment history and advance/balance/refund actions.
8. Add event-day actuals, completion and quote-delta review.
9. Integrate invoice view/download/share and calendar view.
10. Remove the birthday section from combined `BookingsComponent` after parity and smoke
    testing; keep school trips separate for their later design phase.

## 12. Test plan

- Unit tests for mappers, validators, allowed actions and decimal display.
- Component tests for separate guest charges, both food boxes, optional services and
  quote refresh cancellation.
- HTTP tests for exact payloads, envelope normalization, version, idempotency and Blob
  downloads.
- Conflict tests proving selections survive `409 SLOT_CONFLICT`.
- Payment tests proving UI always renders server-returned paid/pending values.
- Completion tests for actual counts and event-day extras.
- Role tests for adjustment/refund/void visibility.
- Light/dark theme, keyboard and accessibility checks.
- End-to-end: create enquiry -> select/package price -> build food boxes -> confirm and
  block calendar -> record advance -> complete with actuals -> issue invoice ->
  download/share -> verify exact paid and pending totals.
