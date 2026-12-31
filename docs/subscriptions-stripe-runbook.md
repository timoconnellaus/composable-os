# Subscriptions with Stripe: a test-mode run by hand

Stage 32a's acceptance needs one run against Stripe in test mode, which automated tests never make
(they use the fake provider). It also settles the checks that Stripe's documentation alone could
not, listed in [the spec](stages/32-memberships.md) ("Step 4's test-mode runbook: open checks").
**Status: not yet run; needs a person with a Stripe account.** Run it before any company's
subscribers move (the continuation offers, part 7).

Design: ADRs [0485](adr/0485-recurring-billing-the-provider-runs-the-schedule.md) (the provider
runs the schedule),
[0486](adr/0486-an-order-per-paid-period-and-its-refund.md) (an order per paid period, its refund),
[0489](adr/0489-one-free-trial-per-person-per-plan.md) (one trial per person per plan),
[0490](adr/0490-the-course-plan-self-service-and-the-staff-side.md) (the course plan, the blocks,
the staff side), [0491](adr/0491-continuation-offers.md) and
[0492](adr/0492-a-continuation-replaces-the-trial.md) (continuation offers). The gatekeeper:
[`packages/gatekeeper-payments/README.md`](../packages/gatekeeper-payments/README.md),
"Subscriptions". Plan prices: ADRs [2110](adr/2110-a-plans-prices-are-records.md) to
[2113](adr/2113-a-plan-paid-once-upfront-is-an-order.md), part 9. One-off payments and tax at checkout have their own run:
[`payments-stripe-runbook.md`](payments-stripe-runbook.md); do its parts 1 to 3 first.

Take a screenshot at each numbered check into `docs/stages/assets/stage-32a-stripe/`. Write down
every result, including the ones that mean "as expected": each check below says what each answer
means and what to do about it.

## You need
- Everything [`payments-stripe-runbook.md`](payments-stripe-runbook.md) lists, done through its
  part 3 (keys, the gatekeeper deployed and bound, the payments connection active, the currency
  and the sites a buyer may come back to). **Test mode only**: never live keys.
- The Courses pack installed, a published course, and a course plan (Course plans) priced, for
  example, 29.00 a month with 7 trial days.
- Customer sign-in working on the deployment (Settings → Customers: an email connection that sends
  the sign-in code), and two email addresses you can read.
- If you use a restricted key: write access to Checkout Sessions, Subscriptions, Customers,
  Invoices, Credit Notes, Refunds and Customer Portal (Billing Portal configurations and
  sessions), and read access to Payment Intents. Check the names in the Dashboard; the build did
  not.

## 1. The webhook's events
Add these to the endpoint of part 2 of the payments runbook (Stripe → Developers → Webhooks → your
endpoint → Update details): `customer.subscription.created`, `customer.subscription.updated`,
`customer.subscription.deleted`, `customer.subscription.paused`,
`customer.subscription.resumed`, `customer.subscription.trial_will_end`, `invoice.paid`,
`invoice.payment_failed`, `invoice.payment_action_required`, `invoice.finalization_failed` and
`credit_note.created` (`checkout.session.completed` is there already).

**Check 1:** the endpoint lists them. The endpoint's own API version does not matter: the
gatekeeper reads each subscription again with its own pinned version (ADR 0485).

## 2. The company's own provider settings (decisions 4 and 6)
These are the company's settings in its Stripe account, not the platform's, and nothing the host
can set or read. Open each and set it; screenshot each.

1. **Retries exhausted → cancel the subscription.** Dashboard → Settings → Billing → Subscriptions
   and emails → Manage failed payments → "If all retries for a payment fail": **cancel the
   subscription**. **Check 2:** it says cancel. If it says mark unpaid, the host keeps such a
   subscription `unpaid` (no access) and it never ends; if it says leave past due, the host gives
   access for 30 days of failing and then stops (ADR 0488) and staff are told. Either works, but
   only "cancel" ends it cleanly, which is what was decided.
2. **Smart Retries** on (the default for new accounts): up to 8 retries within 2 weeks. **Check 3:**
   on, and the window is what the company wants (1 week to 2 months).
3. **Customer emails** (Settings → Billing → Subscriptions and emails → Customer emails): **send
   emails when card payments fail**, **send reminders when cards are about to expire**, and
   **send a link to a Stripe-hosted page when a payment needs to be confirmed (3D Secure)** on;
   the trial reminder (7 days before a trial ends) is the company's choice, but **off for a
   business with a shared payment day**: Stripe holds the first charge as a trial, so it would tell a
   member who has paid that a free trial is ending (part 9). **Check 4:** each is
   on. If they are off, nobody tells the member their payment failed: the host tells staff only
   (decision 6).
4. **Nobody pauses collection.** Stripe's "Pause payment collection" (`pause_collection`) keeps a
   subscription `active`, so the host keeps giving access while nothing is charged (ADR 0488).
   **Check 5:** tell everyone with Dashboard access not to use it; staff end or (in 32b) pause a
   subscription from the host. Nothing to screenshot; write down who was told.

## 3. The pinned API version
Start a subscription (part 4, step 1) and watch the connections process's log on the host.

**Check 6:** the checkout opens. Every subscription call sends
`Stripe-Version: 2026-11-18.endive` (`STRIPE_BILLING_VERSION`). If Stripe refuses it (an
`invalid_request_error` naming the version, or "Invalid Stripe API version"), the account cannot
use it yet: no subscription can be started. Stop, and change `STRIPE_BILLING_VERSION` in
`packages/gatekeeper-payments/src/stripe.ts` to the newest version the account accepts, then
re-read the fields ADR 0485 lists for that version before going on.

## 4. A subscription with a free trial
1. In a private window, sign in on the site as a customer (your first address) and open the page
   with the subscribe block. **Check 7:** the plan shows "Start your 7-day free trial".
2. Start it. On Stripe's page (`checkout.stripe.com`) pay with `4242 4242 4242 4242`. **Check 8:**
   Stripe's page says the trial and the date of the first charge, and asks for the card; after it,
   the member's subscription block says "Free until <date>, then charged each month", and every
   published course opens.
3. **Check 9 (the checkout status the trial rule asks):** in the log, the host's
   `getSubscriptionCheckout` read of an earlier page answers `status` `open`, `complete` or
   `expired`. To see it: start a second subscription as the same customer before paying the
   first, then come back. If the status is anything else, or the call fails, the host gives no
   trial (`noTrial: "unconfirmed"`): safe, but every second attempt says "try again later". Record
   what Stripe answered.
4. Start a trial again as the same customer after the first is confirmed. **Check 10:** no trial is
   offered; Stripe's page asks for the first payment at once.

## 5. The portal, cancel and resume
1. In the subscription block, "Card and invoices". **Check 11 (`allowed_updates`):** the portal
   opens. The gatekeeper creates its portal configuration once with
   `features[customer_update][allowed_updates]` = address, email, name, tax_id. If Stripe refuses
   the configuration (the log shows `/v1/billing_portal/configurations` answered 400 naming
   `allowed_updates`), the portal cannot open for anyone: record Stripe's message and change the
   list in `#portalConfiguration` (`stripe.ts`) to what it accepts. In the portal, **check 12:**
   there is no cancel, no plan change and no pause (those are the host's).
2. Back on the site, "Cancel subscription". **Check 13:** within seconds the block says it ends on
   the period's end; in Stripe the subscription shows "Cancels <date>".
3. "Keep my subscription". **Check 14:** Stripe no longer shows a cancellation.
4. As staff, the subscription's page → "End now", with a reason. **Check 15
   (`cancellation_details`):** Stripe shows it cancelled, and its cancellation comment is the reason
   you typed. The gatekeeper sends `DELETE /v1/subscriptions/:id` with
   `cancellation_details[comment]` in a form body. If Stripe refuses the body (400) or ignores the
   comment, ending at once fails or loses the reason: record which, and move the comment to a
   `POST` before the `DELETE` in `cancelSubscription` (`stripe.ts`).

## 6. Renewal, failure and a period's refund
Use a [test clock](https://docs.stripe.com/billing/testing/test-clocks) to move time, or a plan
with no trial.

1. Renew: advance the clock past the trial. **Check 16:** the host shows a paid order for the
   period with the plan's price (Orders), and the subscription is Active.
2. Fail: update the customer's card to `4000 0000 0000 0341` (attaches, then declines) and advance
   to the next renewal. **Check 17:** the subscription is Past due, staff got "A subscription's
   payment failed", the member keeps every course, and (if check 4 holds) Stripe emailed them.
   Advance until the retries run out. **Check 18:** the subscription Ended (with check 2's
   setting), staff were told, and the courses no longer open.
3. Refund a period: on a paid period's order, Refund the full amount; approve it. **Check 19
   (a credit note linked to an existing refund):** Stripe shows the refund and a credit note on
   the invoice for the same amount, linked to that refund. The gatekeeper sends the refund, then
   `POST /v1/credit_notes` with `refunds[0][refund]` = the refund and `amount` equal to it, on an
   invoice paid in full. If Stripe refuses the credit note, the refund still stands, and the host
   keeps retrying the credit note (the order shows the refund's tax as not yet known): record
   Stripe's message.
4. With tax on (the payments runbook, part 8) and a taxed plan, refund a period. **Check 20
   (amount-only credit note tax):** the credit note's `total_taxes` has the tax given back, and the
   order shows "Tax refunded" with that figure. If `total_taxes` is empty on an automatic-tax
   invoice, the host keeps the refund's tax unknown, never a zero (built so already): record it,
   and the company's accountant reads the tax back from Stripe's reports instead.

## 7. Continuation offers: moving subscribers from another platform
The run that the course subscribers' move depends on. Use your second address.

1. As staff, create a Person with the second address (the people import, or People → New).
2. Write `offers.csv`:
   ```csv
   email,paid_up_to,reference
   <second address>,<a date three weeks away, YYYY-MM-DD>,old-sub-1
   ```
   and run, as a person with `subscriptions:manage` and `users:manage`:
   ```sh
   cos subscriptions offers import offers.csv --host https://<crm-origin> --plan courses.plan --dry-run
   cos subscriptions offers import offers.csv --host https://<crm-origin> --plan courses.plan --invite
   ```
   **Check 21:** the dry run says 1 would be created and writes nothing (Subscriptions →
   Continuation offers is empty); the import says 1 created and 1 invited; running it again says 1
   unchanged.
3. Set customer sign-up to **invite only** (Settings → Customers; with the setting "anyone starting
   a subscription" on, invites are not needed: try that too, a third person signing in by the
   subscribe block's code step on the plan, who must see the offer, not the trial), sign in as the second address
   in a private window, and open the subscribe block. **Check 22:** the plan says the
   subscription is paid up to that date and offers "Continue, free until <date>"; no trial is
   offered on any plan.
4. Continue. **Check 23 (`trial_end`):** Stripe's page says nothing is charged until that date
   (00:00 in the organisation's time zone), asks for the card, and shows no 7-day trial. After
   paying, the block says "Free until <date>"; every course opens; Orders has no paid order for
   them; in Stripe the subscription's trial ends on that date.
5. Staff: Subscriptions → Continuation offers. **Check 24:** the offer is Taken, "Charged from"
   is that date, and Download CSV has the row with `status` `taken` and `charges_from`.
   `cos subscriptions offers report --host https://<crm-origin> --status taken` prints the same.
6. **The 48-hour floor.** Import a third person with a paid-up date about 47 hours away. **Check 25:**
   the import notes "under 48 hours"; the block says continuing is charged from today; Stripe's
   page asks for the first payment at once, with no trial; the report says Taken, charged at once.
   Then import a fourth with a date 49 hours away, open the provider's page, and wait more than an
   hour before paying (so the date is under 48 hours away when the page is completed).
   **Check 26:** record what Stripe does: completes with the trial end as sent, refuses the
   payment, or changes the date. The host opens the page only with at least 48 hours and 15
   minutes left; if Stripe refuses a page completed later, raise `OFFER_MIN_FREE_MS`
   (`packages/core/src/subscriptions/offers.ts`) by a day, so a page that lasts 24 hours never
   crosses it.
7. **Only its own person.** Sign in as your first address and open the subscribe block. **Check
   27:** no offer is shown. As a guest (signed out), **check 28:** no offer is shown, and the trial
   needs signing in.
8. Withdraw: import a fifth person, then Continuation offers → Withdraw, with a reason. Sign in as
   them. **Check 29:** no offer is shown.

## 8. Plan changes and pauses (stage 32b, ADRs 0530 and 0531)
Use a membership plan of 30.00 and two more (70.00, 15.00), with `pauseMinDays` 7 and
`pauseMaxDays` 60 on the first, and a member subscribed to it with a test card.
1. **Upgrade.** As the member, Change plan to the 70.00 plan. **Check 30:** Stripe accepts a new
   Price on the item's product, then `items[0][price]` with `proration_behavior=always_invoice`
   and `payment_behavior=pending_if_incomplete` on the flexible subscription; an invoice for the
   rest of the period is paid at once; the subscription's read shows 70.00; the membership shows
   the new plan; the order for the proration is not flagged. Record the invoice's
   `billing_reason` (the host does not rely on it).
2. **Declined upgrade.** With a test card that attaches and then declines charges (Stripe's
   testing page lists one), ask an upgrade. **Check 31:** the subscription keeps 30.00 and a `pending_update`; staff are told the
   upgrade's charge failed; after 23 hours the pending update is gone, and the host shows the
   change lapsed after a day.
3. **Downgrade.** Change to the 15.00 plan. **Check 32:** `items[0][price_data][product]` with
   `proration_behavior=none` is accepted; nothing is invoiced; the read shows 15.00 at once; the
   membership keeps its plan until the next period (advance a test clock), then shows the new one,
   and the renewal is 15.00.
4. **Pause now.** Staff pause the first member for 14 days. **Check 33:** Stripe accepts a schedule
   made `from_subscription` alone, then `pause_schedules[0]` with `pause_at` now and `resume_at` a
   timestamp; the subscription is `paused`; `customer.subscription.paused` arrives; the membership
   is paused and a booking is refused.
5. **Resume on its date.** Advance the test clock past the end. **Check 34:** the provider resumes
   it on its own and charges the new period less the unused part of the one paused in; whether the
   schedule is still attached afterwards (if it is, record it: a later plan change would be
   refused until it is released).
6. **Pause later, then withdraw; end a pause early.** **Check 35:** a `pause_at` timestamp is
   accepted and nothing changes until then; `pause_schedules=""` on the schedule clears it (then a
   release); on a paused one, updating the schedule with `pause_schedules[0][key]` and
   `pause_schedules[0][resume][resume_at][type]=now` resumes it at once and charges the new period.
   Record whether a release on its own keeps a paused subscription paused (not documented).
   **Check 37:** with a card that declines, ending a pause leaves it paused; the host shows "ending
   the pause did not finish", and asking again once the card works resumes it.
   **Check 37b:** suspend a member for 2 weeks (Give a warning), then again for 4: the schedule's
   `resume_at` moves to the later day, the subscription stays `paused` and nothing is charged. End the
   longer one: it moves back. End the last one: it resumes and charges once.
   **Check 38:** `POST /v1/subscriptions/:id/resume` on a paused subscription with no schedule
   accepts `billing_cycle_anchor[type]=now` with the pinned version.
6a. **Upgrade needing 3D Secure.** With a card that requires authentication, ask an upgrade.
   **Check 39:** `invoice.payment_action_required` arrives for the update invoice
   (`billing_reason` `subscription_update`); the member's block shows "Confirm the new plan's
   payment" with the provider's page; confirming it applies the upgrade.
6b. **A pending update's charge paid after it expired.** **Check 40:** record what Stripe does with
   an update invoice paid after 23 hours (voided, or paid and applied): the host tells staff for
   each such invoice, and a read at the new price is reported as a change at the provider.
6c. **Withdraw a waiting downgrade.** **Check 41:** staff Withdraw the change; Stripe accepts the
   old price as `price_data` with `proration_behavior=none`; the next renewal is the old price.
6d. **Withdraw an upgrade not yet paid.** With a declining card, ask an upgrade, then Withdraw the
   change. **Check 42:** `POST /v1/invoices/:id/void` on the subscription's `latest_invoice` is
   accepted, the `pending_update` is gone, and paying that invoice is no longer possible.
6e. **A plan change after a pause.** After a pause has run its course, ask a plan change.
   **Check 43:** the expanded `schedule` shows `pause_schedules[].resume.status.type` `succeeded`,
   the release is accepted, and the change then applies; with a pause still to come, the change is
   refused and nothing changes. Record whether Stripe would have accepted the item update with the
   schedule attached (not documented).
6f. **A late webhook.** Disable the endpoint for a day, ask an upgrade and pay it, re-enable it.
   **Check 44:** the redelivered events (after the change's day) are followed as the upgrade, the
   proration order is not flagged.
6g. **Renewal order.** Ask a downgrade minutes before a renewal (a test clock). **Check 45:** the
   renewal's `invoice.paid` (`billing_reason` `subscription_cycle`) bills the new price and the
   member holds the new plan from that period.
7. **Nobody pauses collection.** **Check 36:** the dashboard's "pause payment collection" is not
   used: it keeps a subscription active, and the host keeps giving access.

## 9. Prices paid every 2 weeks, once, or on one day (stage 151, ADRs 2110 to 2113)
**No plan with these prices goes on sale at a real business until this part has been run.** Use the
Memberships pack, a plan with the prices each step names, a new customer for each step, and a
[test clock](https://docs.stripe.com/billing/testing/test-clocks) for each to move time.

1. **How often.** Join at $54 every 2 weeks, at $50 every 3 months and at $500 every year. **Check
   46:** each subscription's price in Stripe shows the same interval **and count** (2 weeks, 3 months,
   1 year); the host shows the same words; nothing is flagged. Advance two periods: one invoice and one
   order a period.
2. **The count changed by hand.** In the Dashboard, change the 3 month one to $50 every month.
   **Check 47:** staff are told the terms changed at the provider and the membership does not move.
3. **Shared day, by the day.** Set the payment day to a date about 12 days ahead and join at $60 every
   month. **Check 48:** Stripe's page shows one line for the days until then, charged today, and the
   first $60 on the shared day. Checkout accepts a one-off line together with
   `subscription_data[trial_end]`. The subscription is `trialing` until the day, and the host shows it
   as running, not as a free trial. Its first order is the part, for the days it covers, not flagged.
   Record what words Stripe's page uses for the days ("free trial" is Stripe's wording and cannot be
   changed).
4. **Shared day, in full.** The same with the first payment set to full. **Check 49:** $60 is charged
   today and $60 again on the day.
5. **Shared day under 49 hours away.** Join the day before the shared day. **Check 50:** the first
   payment covers the days until the shared day after it.
6. **Trial and shared day.** A plan with 7 free days. **Check 51:** nothing is charged today, and the
   first charge is on the first shared day after the 7 days.
7. **A short price that moves.** $14 every 2 weeks for 7 weeks, then $50 every 2 weeks. Advance the
   clock to days 15, 29, 43, 50 and 64, waiting each time for the host's minute cron, whose own clock
   must match: use dates close to today for this step, or run it over real days. **Check 52:** three
   payments of $14, $7 on day 43, $50 on day 50 and on day 64; no flag; the price change for the part
   makes no invoice of its own (`proration_behavior=none`); the change to the new price on day 50
   starts a new cycle (`trial_end` on an active subscription is accepted with the new
   `price_data`).
8. **A price of $0.** **Check 53:** Checkout still asks for a card (`payment_method_collection`
   `always`), the subscription is `active`, and its invoices of 0 make no order.
9. **Changing to a price paid at another time.** From $54 every 2 weeks to $110 every month. **Check
   54:** nothing is charged until what is paid runs out; then $110, monthly from that day.
10. **Once, upfront.** Buy a year at $500. **Check 55:** Checkout is a payment, not a subscription;
    the membership runs a year from the payment; the order shows the year as its period. Refund it in
    full: the membership ends at once.
11. **A page left open.** Open a plan's payment page, change the price as staff, then pay the open
    page. **Check 56:** the member pays and keeps what the page said.

## 10. Joining fees, amounts on the next payment and failed payments (stage 160, ADRs 2200 to 2202)
**No plan with a joining fee goes on sale, and no fee is switched on, at a real business until this part
has been run.** Set the business to charge tax first, and use a test clock for each customer.

1. **A joining fee.** Join at $62 every 2 weeks with a $75 joining fee. **Check 57:** Stripe's page shows
   both lines and takes $137; the host's order has a line for each, with tax on both, adding up to $137.
   Advance one period: $62, one order, nothing flagged.
2. **With a free trial.** **Check 58:** $75 is taken today and the first $62 when the trial ends.
3. **With a shared payment day.** **Check 59:** the page takes the fee and the days until the day.
4. **An amount on the next payment.** Add $10 to that member in the host. **Check 60:** within two
   minutes the customer's upcoming invoice in Stripe shows the plan and "$10.00", with the row's id in
   its metadata. Advance the clock: one invoice of $72, one order with both lines, tax on both. Send
   `invoice.paid` again from the Dashboard: no second order and no second $10.
5. **Taken off.** Add $10, wait until Stripe shows it, take it off in the host. **Check 61:** it is gone
   from the upcoming invoice and the next payment is $62.
6. **A payment that fails.** Change the card to one that is refused and advance the clock. **Check 62:**
   the host shows $62.00 owed with the day of the next try; the email arrives once; the link in it opens
   Stripe's page for that invoice, and paying there clears it in the host within a minute.
7. **Leaving with an amount waiting.** Add $10 and cancel at the period's end. **Check 63:** Stripe makes
   a last invoice of $10 when the subscription ends, or none. Record which: the host moves an amount no
   invoice took to an order.

## 11. Notice, contracts and leaving (stage 161, ADRs 2210 to 2214)
**No business turns on "Notice and leaving fees", and no plan that stops goes on sale, until this part has
been run.** Use a test clock for each customer, with dates close to today.

1. **An end inside a period.** Join at $59 every month with 14 days' notice. Cancel the day before the
   second payment. **Check 64:** the host's screen shows the last day and a part payment. Stripe's
   subscription has `cancel_at` at the end of that day. The upcoming invoice shows the same part, to within
   one cent. Record how Stripe words the line.
2. Advance to the payment, then past the last day, then three more months. **Check 65:** one invoice for the
   part, the subscription `canceled` on the day, and no invoice after it.
3. **Several payments, then a fee.** Notice of 2 payments and a $200 leaving fee inside a 12 month contract.
   **Check 66:** the first payment is $59 and the last is $259, with "Leaving fee" as its own line and tax
   on both. One order each, neither flagged.
4. **Staying.** Cancel as in step 1, then keep it before the payment. **Check 67:** `cancel_at` is gone and
   the next invoice is a whole $59.
5. **Staying in the last days.** Cancel as in step 1, take the part payment, then keep it. **Check 68:** the
   rest of that month is invoiced and paid at once, in the amount the host showed, and the next payment day
   has not moved.
6. **A price that moves while they leave.** $14 every 2 weeks for 6 weeks, then $50, with a last day after
   the move. **Check 69:** the move happens and the last payment is part of $50. The subscription's schedule
   is released, not cancelled, when the end is set.
7. **Paused.** Pause a member, then cancel for them with 4 weeks' notice. **Check 70:** the pause ends, the
   payment taken is the one shown, and `cancel_at` is set within an hour.
8. **A plan that stops.** A 2 month contract that stops. **Check 71:** two payments, then `canceled`, with
   nothing after.
9. **Starting later.** Join today and start in 5 days, with a joining fee. **Check 72:** the fee is taken
   today and $59 on the day. Leaving before the day takes nothing.
10. **Cooling off with a fee kept.** Join at $59 with a $75 joining fee and a $20 key fee that is kept, then
    cool off. **Check 73:** the refund waiting in Approvals is $134, and Stripe refunds that amount with its
    tax.

## 12. Pausing with rules and fees (stage 162, ADRs 2220 to 2224)
**No business charges for a pause until this part has been run.** Use a test clock for each customer. The
plan is $64 every 2 weeks, with pauses of 1 to 8 weeks at $5 a week and a 12 month contract.

1. **A short pause.** Pause for 2 weeks from today, 4 days after a payment. **Check 74:** Stripe's
   subscription is `paused` with no invoice in between. Two days before the end, "Pause" for $10 waits on the
   customer. On the day, one invoice has $64, the credit for the unused days and the $10, and its total is the
   next payment the member was shown.
2. **Back early.** Pause for 3 weeks and come back after 10 days. **Check 75:** one invoice that day, with a
   $10 fee, for the amount the screen showed. There is no second one on the old date.
3. **A long pause.** Pause for 8 weeks. **Check 76:** at each usual payment date an order for $10 is charged to
   the card on the subscription, once, with nobody there. Together with the last one on the day they are back
   they come to $40.
4. **A card that wants its bank.** The same with a card that asks for confirmation. **Check 77:** the charge is
   refused, the order stays owed and is not tried again, and the member can pay it from their account.
5. **Longer, then longer again.** Move a running pause's end twice. **Check 78:** the subscription stays
   paused past the first two dates and starts once, on the last.
6. **Starting on a payment day.** Plan a pause from the next payment day. **Check 79:** the payment of that day
   is not taken. If Stripe makes the invoice first, record it: the host must then start the pause earlier.
7. **No set end.** Pause for a special reason with no end and advance 11 months. **Check 80:** the host has
   moved the end on and the subscription is still paused.
8. **The contract.** After check 74, **check 81:** the host's contract end is 14 days later, and a price that
   was going to move does so 14 days later too.

## 13. Rewards on a payment (stage 189, ADR 2491)

In Settings, Rewards, turn on Bring a friend with one day to stay. On a test clock, one member on a monthly plan and
one on a 4-week plan each bring a friend who joins and pays.

1. **Money off.** Give $30.00 off, with a monthly payment of $80.00. **Check 82:** Stripe accepts the pending
   invoice item with an amount below zero; the renewal is $50.00; the order says $80.00 and $30.00 off; nothing says
   that it was paid less.
2. **More off than the payment.** Give $100.00 off the same plan. **Check 83:** one renewal is nothing, or $1.00 where
   what would be left is too small to charge, and the rest comes off the one after. No credit is left on
   Stripe's customer balance.
3. **Four free weeks.** Give the member on the 4-week plan 4 free weeks. **Check 84:** the next payment is exactly 28 days
   later, at the same price; nothing is charged on the old day; the membership works on every day between.
   Record whether Stripe makes a $0 invoice for the day it moved.
4. **Asked twice.** Stop the host between the call and its answer (or send the call again with its key).
   **Check 85:** the amount is on once, and the day has moved once.
5. **More off than a part payment.** With $100.00 off waiting on the monthly plan, move the member to a dearer plan in
   the middle of the month. Then do the same with a pause that ends early. **Check 86:** record which invoice takes
   the money off. The pretend provider keeps it for the renewal. Stripe may put it on the smaller invoice and keep the
   rest as customer balance, so a later payment would read as paid less. If it does, the host has to hold the
   amount back until the renewal, before a gym turns this on.

## Afterwards
Cancel the test subscriptions, delete the test clock if you made one, set customer sign-up back to
what it was, and record the date, who ran it and every check's result in this file's status line.
Anything that answered differently from what a check expected is a change to make before a
company's subscribers move.
