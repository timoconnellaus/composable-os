# Stage 163: Parents and children

Read first: [`AGENTS.md`](../../AGENTS.md); ADRs [0540](../adr/0540-the-family-link.md) (the family
link), [0487](../adr/0487-the-payer-and-the-holder.md) (the payer and the holder),
[2040](../adr/2040-a-date-of-birth-and-who-is-a-child.md) and
[2041](../adr/2041-ages-checked-wherever-someone-books-or-buys.md) (dates of birth and ages),
[2111](../adr/2111-what-a-member-agreed-is-kept-on-their-subscription.md) (a price that moves by
itself). Decisions made here: ADRs [2230](../adr/2230-a-parent-adds-their-own-child.md),
[2231](../adr/2231-a-parent-buys-and-the-child-holds.md),
[2232](../adr/2232-a-parent-or-guardian-signs-before-a-child-joins.md),
[2233](../adr/2233-a-child-too-old-for-their-plan.md) and
[2234](../adr/2234-turning-18-ends-a-parents-access.md).

Status: **spec agreed (owner, 2026-12-25)**. Piece 23 of the gym app plan
([#1176](https://github.com/timoconnellaus/composable-os/issues/1176)). Progress is in the Status
section.

## Goal

A parent adds a child, signs for them, joins them to a plan, books, pays, pauses and cancels, all
from their own account. Something sensible happens when the child gets too old for the plan, and when
they turn 18.

A business that changes no setting is as it was: staff link a child to a parent.

## What is built

1. **Family in the account** (ADR 2230): each child with their age, what they hold, what it costs
   whoever pays, the next payment and the next booking. "Add a child" takes a first name, a last
   name, a date of birth and anything staff should know. Someone on file with that name and birthday
   is checked by staff first.
2. **"Who is it for?"** on the class, plan and pass screens: Me, then each child by first name.
3. **Buying for a child** (ADR 2231): the parent pays and the child holds it, whether it is paid
   once or again and again. Each child's plan is its own charge, on one card.
4. **Signing** (ADR 2232): with the switch on, nobody under the signing age joins or books until a
   parent or guardian signs: in the app, by an emailed link, or on paper at the desk. A class, a room
   and a one to one ask for it where the booking is made.
5. **Two parents**: staff link a second adult. Each sees the child's bookings. Only whoever pays sees
   prices and payments.
6. **Too old for a plan** (ADR 2233): move to a chosen plan and price, end, or ask the family, who
   are told some weeks before with the date and the price.
7. **Turning 18** (ADR 2234): a parent's access ends that day unless the grown child says yes.
   Payments carry on until someone changes them.
8. **A child's own sign-in**, from an age the business sets, seeing only their own. No sign-in code goes
   to an address on a younger child's record; staff are told, since it is often the parent's.
9. **Taking a child off the account**: at once with no plan; staff are asked where there is one.
10. **Settings → Ages and families**: parents can add children, nobody joins until it is signed, what
    happens to a plan someone is too old for, how long before the family is told, and the youngest
    with a sign-in of their own.

## Acceptance criteria

- A parent adds a child, buys a plan and books a class, with nobody on the staff.
- A parent can never read or act for a child they are not linked to. A link ended yesterday gives
  nothing today.
- The charge is on the parent's card, and the plan is the child's.
- At 13 the plan moves on the right day at the price the family was shown.
- Erasing a child leaves the parent's payment history right.
- With signing on, a child who joins alone cannot finish until a parent or guardian has signed.

## Switched off until a lawyer has read it

A parent signing for a child is off in every business, new ones included. Settings says to ask a
lawyer first: what a parent can sign for a child is different in each state.

## Not here

One plan with several people on it, family prices (piece 30), a child checked in at class (piece
33), who may collect a child, an adult who must stay (piece 27), and a child's level on the account. A plan paid once upfront ends by itself, so nothing happens to it on a
birthday.

## Status

- **Step 1** — built — PR #1331 — migration 2430, ADRs 2230 to 2234.
