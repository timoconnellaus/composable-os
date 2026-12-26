# Stage 183: Events for members

Read first: [`AGENTS.md`](../../AGENTS.md), [`skills/product-gym/SKILL.md`](../../skills/product-gym/SKILL.md),
ADR [0435](../adr/0435-sellable-what-may-be-bought-and-what-a-paid-line-grants.md) (ticketing), [stage 170](170-offers-and-who-can-have-them.md)
(who can have it), [stage 171](171-pay-in-the-phone-app.md) (paying in the app), and this stage's ADRs:
[2430](../adr/2430-what-members-pay-is-a-price-on-the-thing.md) and
[2431](../adr/2431-a-free-order-is-an-order-with-no-payment.md). The drawings are in
[`.kim/mockups/gym/community/`](../../.kim/mockups/gym/community/) (`member-app.html#event`,
`gym-screens.html#pass` and `#community`).

Status: **spec agreed** (owner, 2026-12-25). Progress is in the Status section.

## Goal

A gym runs a barbecue, a workshop or a competition from the same app its members book classes in. Members
pay less or nothing, bring their family and friends, and can pull out. The gym sees who is coming.

## What a member can do

- See an event on Home and in their calendar: what it costs them, what it costs a guest, and what to bring.
- Say who is coming: themselves, their children and guests. Pay once, or nothing when it is free.
- Give what they like where the gym asks for that, or give something to the gym's cause.
- Send each guest a link to read and sign the waiver. They accept for the children they bring.
- See what pulling out gives back, before they pay and before they pull out.
- Press "Tell me" on an event that is full or not on sale yet, and be told once.

## What the gym can do

- Set the price for others and for members, and which plans get the member price.
- Set the most for one person, for a family and for the guests in a group, and when sales open for members
  and for everybody.
- Set what pulling out gives back, by how long before.
- See the list, tick people in, write to everyone going, and call the event off with refunds.

## Settings, for each event

| Setting | Starts as |
| --- | --- |
| Price for others, price for members | free for members |
| Pay what you like: off, the least, a suggested amount | off |
| Most for one person, most for a family | 1 and 6 |
| Guests in a group booking, up to | 5 |
| Pulling out | money back until 7 days before, gym credit until 48 hours, then nothing |
| On sale from, for members and for everybody | now |

An event made before this stage has none of these, and works as it did.

## Not here

Courses with set dates, teams and results, parties, and school groups.

## Acceptance criteria

1. A free ticket takes a place, sends a confirmation and can be given up. No payment report shows it as money.
2. Pulling out at each step gives exactly what the screen said.
3. A group of six makes six people, with six waivers to sign and one payment.
4. A member price needs a live plan on the day of booking.

## Suggested build order

1. **Prices**: the member price, free orders, and members first.
2. **Who is coming**: people on an order, the limits, and each guest's waiver.
3. **Pulling out**, calling it off, and pay what you like.
4. **The screens**: the app, the website and the gym's.

## Status

- **Step 1** — in progress — branch `claude/project-thread-zcqoe6` — The member price, free orders and
  members first in the host. ADRs 2430 and 2431. No migration.

- **Step 2** — in progress — branch `claude/project-thread-zcqoe6` — Who is coming: people on an order,
  the three limits, and a guest's own link. ADR 2433. Migration 2630.

- **Step 3** — in progress — branch `claude/project-thread-zcqoe6` — One place given up at a time, pay what
  you like, and gifts. ADRs 2432 and 2434. Migration 2630.

- **Step 4** — in progress — branch `claude/project-thread-zcqoe6` — The screens: the event page, Home
  card and calendar in the app (`ticketing-native-events`), booking on a site (`ticketing-book-event`),
  giving a ticket up from My tickets, a guest's page (`/guest/<id>`), and staff's "Who's coming" on an
  event. Member prices on casual visits and one to ones. No drawing shows most of them: they wait for the
  owner's look. Left: the card in the Home feed (piece 16), a chat for an event (piece 19), member prices
  in the shop (piece 45) and gear on a ticket.
