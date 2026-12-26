# Stage 171: Pay in the phone app

Read first: [`AGENTS.md`](../../AGENTS.md), [`skills/product-gym/SKILL.md`](../../skills/product-gym/SKILL.md),
[stage 158](158-rooms-members-book.md) (rooms), [stage 152](152-one-to-ones-a-member-books.md) (one to ones),
[stage 63](63-app-publishing.md) (the app in the stores), ADRs
[0560](../adr/0560-a-paid-line-moves-a-record-that-exists.md) (a place held while it is paid for),
[0429](../adr/0429-payments-gatekeeper-verified-events-and-refunds.md) (payments) and this stage's:
[2310](../adr/2310-the-app-sells-what-is-used-in-person.md),
[2311](../adr/2311-a-place-is-held-while-it-is-paid-for-in-the-app.md) and
[2312](../adr/2312-a-card-somebody-already-has-with-the-business.md). The drawings are in
[`.kim/mockups/gym/plans/member.html`](../../.kim/mockups/gym/plans/member.html) (`?s=room`, `?s=plans`) and
[`.kim/mockups/gym/coaching/`](../../.kim/mockups/gym/coaching/) (book a coach); code:
`packages/core/src/orders/in-app.ts` and `blocks/native-pay/`.

Status: **spec agreed** (owner, 2026-12-25). Progress is in the Status section.

## Goal

A member pays by card in the gym's app for things they use at the gym: a room, a one to one, a class, an
event, a pass, a plan or gear. Online courses stay on the website, as the phone stores ask.

## What a member can do

- See what it costs and what can pay for it on the check page: their plan, their pass, their credit, the
  card they already have with the gym, another card, or at the gym where the gym allows that.
- Press once to pay with the card they have ("Visa ending 4242"), or open the gym's payment page over the
  app and pay with another.
- Have the place kept for 10 minutes while they pay. If they close the page, lose signal or the card is
  declined, they are back on the check page with the place still theirs and what happened in words.
- Come back later: a place held and not paid for is in their calendar as "Not paid yet", and opens on
  paying for it or giving it up.
- Join a plan or buy a pass from Account, Plans and passes. The contract and the first payment are shown
  before they press.
- Get a receipt by email, and see the order in Account.

## What the host enforces

| Rule | Where it is |
| --- | --- |
| Only what is used in person is paid for in the app, by any path | `sellable.usedIn`, `orders/in-app.ts` (ADR 2310) |
| The price is the host's; a tool sends one only where its object says so | `sellable.moves.tool` (ADR 2310) |
| A place is held for the gym's minutes, then goes back | `sellable.moves.hold` (ADR 2311) |
| One payment open at a time, so nobody pays twice | `closePayments` (ADR 2311) |
| Paid means the payment provider's verified event | ADR 0429 |
| A saved card is the person's own, charged once, for the amount they saw | ADR 2312 |
| At a location, it costs what that location charges; a plan or a pass is priced at the home location of whoever will hold it | `startHeld`, `joiningHome` (ADR 2283) |
| Ages, what they need first, a parent's signature and agreements are asked before a place is held; then what they bring | `startHeld` (`orders/moves.ts`) |
| What they borrow or buy for it is on the same payment, and goes back with it | `gearForHeld` (ADR 2390) |
| Cancelled in time, the money goes back once a person approves it | `core_sellable_refund_due` (ADR 0560) |

## Children, and every week

A parent pays for a child linked to them: a class, a room, a one to one, a pass or a plan. The payment and
the saved card are the parent's; the booking, the ages and what is needed first are the child's.

"Every week" on a class nothing they hold covers: the card pays for that one class. Once it is paid for,
the weeks after are set, and each is paid for by what they hold then. The host's own weekly bookings never
open a payment, so a week nothing covers is not booked, and they are told.

## Settings

| Setting | Where | Starts as |
| --- | --- | --- |
| People can pay in the app | Settings, Orders | On, and in use once card payments are connected |
| A place is kept for this long while someone pays in the app | Settings, Classes | 10 minutes (5 to 60) |
| Pay at the gym, for each room and each one to one | the room, the one to one | Rooms on, one to ones off, as before this stage |

## Messages

None new. The confirmation of a room or a one to one goes when it is paid for, not when it is held, and
goes once. The receipt is the order's own email.

## Not here

Apple Pay or Google Pay in a button of ours (the payment page has them), the stores' own payment, card
surcharges, saving a new card, paying at the gym for a class, web rooms and one to ones by card, paying an
older order in the app, and a screen for events or gear in the app: the host sells both there, and no
screen of ours shows them yet.

## Acceptance criteria

1. Paying for a room books it once, even when the app closes on the payment page and the bank answers late.
2. Two people paying for the last place: one is booked; the other is never charged, or is refunded, and is
   told.
3. An online course has no way to be paid for in the app, whatever is called.
4. The gym can hold a court for 10 minutes and it is free again when it is not paid for.
5. A member books and pays for a squash court and sees it confirmed in their bookings.
6. The app's store notes say what is sold, and why by card.
7. Not tried: a real card, a real phone, and both stores' review.

## Suggested build order

1. **The host**: what may be sold, one payment at a time, the saved card, holding a room and a one to one.
2. **The phone**: the pay step, and the way to it from rooms, one to ones, classes, passes and plans.
3. **The gym's settings, the store notes and the docs.**

## Status

- **Step 1** — built — PR #1341 — What may be sold in the app, one payment open at a time, the saved card,
  and holding a room or a one to one while it is paid for. ADRs 2310 to 2312. No migration.

- **Step 2** — built — PR #1341 — The `native-pay` block, and paying for a room, a one to one, a class, a
  pass and a plan. Not tried on a real phone or with a real card.

- **Step 3** — built — PR #1341 — "People can pay in the app" and the minutes a place is kept, the store
  notes in `docs/app-publishing.md`, and what Stripe's webhook must send.

- **With what was merged since** — built — PR #1341 — Prices at a location, what somebody needs first, gear
  on the same payment, a class every week, a child's booking, plan and pass paid for by a parent, and joining
  fees and offers in the app. Tests: `apps/runner/test/bookings-pay-in-app.test.ts` and
  `packages/core/test/offers-on-plans.test.ts`.
