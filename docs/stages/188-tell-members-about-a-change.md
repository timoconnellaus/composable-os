# Stage 188: Tell members about a change

Read first: [`AGENTS.md`](../../AGENTS.md), [`CONTEXT.md`](../../CONTEXT.md),
[`docs/ui-rules.md`](../ui-rules.md), [`docs/screen-standards.md`](../screen-standards.md), ADRs
[0675](../adr/0675-consent-to-be-contacted.md),
[0678](../adr/0678-every-sender-asks-the-consent-register.md),
[2111](../adr/2111-what-a-member-agreed-is-kept-on-their-subscription.md),
[2283](../adr/2283-a-price-of-its-own-at-a-location.md), the skill `product-gym`; code:
`packages/core/src/notices/`, `packages/core/src/contact/`, `packages/core/src/subscriptions/`.

Status: **spec agreed (owner, 2026-12-25)**. Progress is in the Status section. The owner agreed the gym
app's pieces and their drawings; this is piece 48.

## Goal

One screen to tell the right people about new hours, new rules or a new price, with enough notice, and to
raise the price for people who have already joined.

## Drawings

`.kim/mockups/gym/community/gym-screens.html`, "Tell members" and "Messages". The steps for a new price
were not drawn, so the owner agrees their pictures (`.kim/mockups/gym/community/built/tell-*.png`) before
this merges.

## What is built

1. **What's changing and who hears.** A price, opening hours, the rules, a class, or something else.
   Everyone, on a plan, at a location, booked in a class, or people picked, with how many and their names.
2. **The words**, ready to change, filled with each person's details. App, email or text, now or later. A
   test to yourself.
3. **Who has opened it**, and send again to the rest.
4. **A new price** for a plan, from a day no sooner than the business's notice.
5. **Who is left out**: people in a contract until it ends, people with a price of their own, and people
   who joined lately if staff say so.
6. **Each person's own facts**: the price now, the new one, their first payment at it, and the day they
   can leave by with no fee.
7. **A booking rule that changes on a day.** Bookings made before keep the old rule.
8. **"What's changed"** in My account, on the website and in the phone app.

Settings, Telling people: raise prices for people who've joined (off), notice (30 days), leaving with no
fee (14 days), leave out people in a contract (on).

## Who can read what

| | Reads |
| --- | --- |
| Staff with `notices:send` | Every notice, who was told and who opened it. Names go through the same rules as the rest of the app. |
| Staff without it | Neither the page nor the settings |
| A member | What they were told, and what everyone was told about hours, rules and classes. Their own price only. |
| A child | Nothing by message. Their parent or guardian is told. |

## Words

"Tell members", "Who hears", "Starts on", "Opened by 301 of 412", "Told later", "Left out", "Keep their
price", "Call off the new price", "What's changed".

## Acceptance criteria

Each is a test (`packages/core/test/notices.test.ts`, `bookings-platform.test.ts`).

1. A price can't start sooner than the notice.
2. Someone in a contract until June isn't charged the new price before June, and is told then.
3. Someone who turned off news and offers still gets the notice, with no sales line in it.
4. Each member's next charge equals what their message said.
5. A booking made before a rule changes keeps the old rule.
6. Somebody no message reached goes on paying what they paid.
7. A message that goes late still gives the full notice, and the charge matches it.
8. A price can be called off for everybody, whatever else is changing on one person's plan.
9. A child is never written to. One with no parent or guardian on file is shown as not told.
10. Somebody told of a new price leaves before the day with no notice and no fee (`leaving.test.ts`).
11. A guest coming to a class is told by email, or the person bringing them is (`guests.test.ts`).

## Not here

A rise every year by itself, and one tied to inflation.

## Not tested

No price has moved on a real Stripe account, and no phone alert or text has reached a real phone. Raising
prices for people who have joined stays off until a lawyer has looked.

## Status

- **Step 1** — built — PR #1380 — Telling members, a new price, a rule on a day and "What's changed"
  (issue #1197). Migration 2680 only adds. ADRs 2480 to 2483.

What the build settled or left:

- **Not drawn**: who is left out, who was told, letting one person keep their price, the settings page, and
  the members' list. They are made from the parts the screens beside them use.
- **A new permission, `notices:send`.** Admins have it and can give it to a role.
- A new price always goes by email as well, so that people have it in writing.
- An alert alone doesn't count as being told of a new price, since it has no room for the day to leave by.
  It counts once they open it.
- An email that waited for somebody's approval goes in the words they approved. When that leaves less than
  the full notice, no price changes and staff can send it again.
- Somebody who joins between the send and the day pays the price then and keeps it. Staff read that before
  they send.
- A plan a child pays for is left out of a new price.
- Opened is counted when somebody opens it signed in. Reading the email isn't counted.
- **Leaving with no fee.** The message says so and its button opens Cancel for that plan. Until that day the host
  asks no notice, no leaving fee and no yes from staff (stage 161's `leave()`).
- Told later also covers a suspension that stops payments, a plan that hasn't started and somebody waiting
  for staff to agree to their leaving. A plan whose own terms ask for longer notice gets it.
- A change to a class reaches guests by email, or whoever brings them, and the adult named with a child.
- Deleting an account still means cancelling the plan first, which costs nothing before the day.
- The demo gym has no notices: sending one needs a real way to send, and the demo has none.
