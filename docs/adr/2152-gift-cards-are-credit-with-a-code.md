# ADR 2152: Gift cards are credit with a code

Status: accepted, 2026-12-25 (stage 155). Amends
[ADR 0940](0940-a-rate-limit-per-client-address-for-public-operations.md): an operation for
customers only may declare `publicLimit` when it takes a code that could be guessed.

## Decision

**A gift card is a stored value row with no person.** It is bought as an ordinary order with one
line, for one of the fixed amounts in the settings. No discount, credit or other gift card pays for
one. No amounts is the starting setting: none are sold until an admin chooses.

**The code is in the email and nowhere else.** It is made as the email is sent: 16 characters from
an alphabet without look-alikes (about 79 bits), kept as a hash. Sending it again makes a new code
and stops the ones before. Nobody on staff can read one.

**Its email is sent or refused, never held.** A held email waits in Approvals with all its words, the
code too. So a gift card's email has a queue of its own (`gift-cards`, a host message as an order's
confirmation is), which goes at once unless the deploy floor denies it. Nothing in it can make it
wait, and the check that reads an assistant's messages never sees it. One that does not go is marked
failed, and admins are told.

**Another address needs an admin.** Staff with `orders:discount` send a card again to the address it
has. A different one hands the card to someone else, whatever it is worth, so it waits for an admin
to approve, unless an admin asked. The audit log says the address changed, not what it is.

**It goes on its day**, in the business's time zone, by the minute's job through the notification
email connection, and tries again as other emails do. With no connection set, admins
are told. The subject has no amount, since a lock screen shows it.

**A code does one of two things**: it adds the card to the credit of the person signed in
(`giftCard.add`), once and for all of it, or it pays towards one order at a checkout, a guest's too
(`order.applyGiftCard`), and what is left stays on the card. Credit from a card keeps the card's
last day.

**Guessing.** Every code that does not work has the same answer: wrong, used, run out or refunded.
Twenty wrong codes stop that caller (or that order, for a guest) for the rest of the hour, and many
across the host raise the alarm ADR 0940 has. There is no count per code: a wrong code names no
card, so there is nothing to count against.

**Refunds.** A gift card's order is refunded in full, and only while none of it is used. While
the refund waits, no code opens the card and its email does not go. It stops for good when the money
goes back, and works again if the refund is turned down, runs out or fails. A refund made at the provider after some of it was used is not
stopped by the host: it takes what is left and tells admins.

**It lasts** three years or more: the setting refuses less, which is Australia's minimum
(Competition and Consumer Act 2010, Schedule 2, section 99B).
