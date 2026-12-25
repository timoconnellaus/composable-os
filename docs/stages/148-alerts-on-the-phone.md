# Stage 148: Alerts on the phone

Read first: [`AGENTS.md`](../../AGENTS.md), [`CONTEXT.md`](../../CONTEXT.md) (Routine message, Quiet
hours, Consent register, App device), stage [30](30-notifications.md) step 4, which this stage
builds, and ADRs [0670](../adr/0670-routine-messages-text-and-push-on-the-routine-mail-path.md),
[0673](../adr/0673-which-number-is-textable.md),
[0675](../adr/0675-consent-to-be-contacted.md),
[0676](../adr/0676-quiet-hours-and-urgent-messages.md) and
[1310](../adr/1310-one-target-aws.md); code:
`packages/core/src/routine-mail/`, `packages/core/src/notifications/`,
`apps/runner/src/connections/`, `templates/client/apps/mobile/`. Mock-ups:
[`.kim/mockups/gym/phone-alerts/`](../../.kim/mockups/gym/phone-alerts/index.html) (the lock screens
`#ref-lock`, `#ask-lock` and `#gone-lock`, and what each opens).

Status: **spec agreed (owner, 2026-12-25).** Built against a fake sender. A real phone is tried with
the first business that has its own keys.

## Goal

A business's own app tells a member's phone what they need to know: a place came free, a class is
cancelled, a payment failed. The email and text rows, quiet hours, the words and each person's
choices were built in stage 30 steps 1, 3 and 5. This stage builds the part that reaches the phone.

## What is built

1. **The push gatekeeper** (`packages/gatekeeper-push`): one interface, a fake, and one real
   provider module that reaches both phone platforms directly with the client's own keys.
2. **App devices** (`core_push_device`): a phone's token on its own device session, so signing out,
   ending the session, erasing or merging the person needs no second rule.
3. **The push claim** beside email's and text's: one push per person and occasion, to every phone
   they are signed in on; held in quiet hours unless urgent; the consent register asked again.
4. **A text waits for the push** when "text only without the app" is on, and goes when the push
   could not be delivered.
5. **Asking**: the app asks for permission after someone books or joins a waiting list, never on
   opening. A no is remembered, and Account says how to turn alerts on.
6. **Account, Messages**: each kind by app, email and text.
7. **Settings, Messages**: what each kind goes by, and quiet hours.
8. **Pressing an alert** opens the record it is about, also when the app was closed.
9. **Staff**: a phone column in Settings, Notifications.

## Not here

A message staff write to many people, a chat's own alerts, a list of old alerts in the app, badges
and pictures on an alert.

## Acceptance criteria

1. With the fake, every kind that has push words produces one push for each of its messages.
2. An ordinary push waits for quiet hours to end. A cancelled class and a place that came free go
   at once: a class cancelled at 9:30 pm reaches the phone at 9:30 pm.
3. Once per phone, and never twice on a retry.
4. A person signed in on two phones gets it on both. Signing out of one stops that one.
5. An alert about a child goes to the parent.
6. A token the provider says is dead is removed.
7. "Text only without the app" sends no text when the push was taken, and sends it when it was not.
8. No key, token or message body is ever logged.
9. The app does not ask on opening, and does not ask again after a no.
10. Pressing an alert opens the record it is about, also from a closed app.

Untested until a client has keys: a real phone.

## Suggested build order

1. The sender, the phones and the rules: gatekeeper, device table and operations, the push claim,
   text after push, staff pushes.
2. The screens: asking, Account, Settings, opening from an alert.
3. A real phone, with a business's own keys.

## Status

- **Step 1** — in progress — branch `claude/project-thread-bh5y8q` — The sender, the phones and the
  rules: `packages/gatekeeper-push` and its module in the connections process, `core_push_device`
  (migration 2280), `me.phone.*` and `phone.*`, the push claim, a text that waits for its push, staff
  notices. ADRs 2080 to 2083; 0172, 0670 and 0676 amended. Not used: migrations 2281 to 2289, ADRs 2084
  to 2089. Different from stage 30's plan: tokens are not encrypted a second time (ADR 2080), and staff
  use the business's quiet hours (ADR 2083). An alert goes for the kinds that have push words on main:
  Bookings' five and Ticketing's event reminder. A failed payment, a payment coming up and a pass about
  to end have no kind yet; the piece that adds one declares its words. Today's counts do not reach a
  phone.

- **Step 2** — in progress — branch `claude/project-thread-bh5y8q` — The screens: Settings, Messages
  (App, Email and Text for each kind, quiet hours) and Settings, Notifications (Phone); in the member's
  app, asking after a booking, Contact preferences when alerts are off, opening the booking. A child's
  booking opens the parent's Calendar at the list until the family's calendar is built (stage 142).

- **Step 3** — not built — needs: step 1, step 2, a business's own push keys and a phone — A real phone:
  an iPhone and an Android phone each get an alert with the app open, in the background and closed, and
  pressing it opens the booking.
