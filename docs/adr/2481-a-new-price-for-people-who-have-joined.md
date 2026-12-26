# ADR 2481: A new price for people who have joined

Status: accepted, 2026-12-26 (stage 188; [the spec](../stages/188-tell-members-about-a-change.md)).
Builds on ADRs [2111](2111-what-a-member-agreed-is-kept-on-their-subscription.md),
[2283](2283-a-price-of-its-own-at-a-location.md) and
[1750](1750-a-members-own-payments-and-notice-on-cancel.md).

## Context

What a member agreed is kept on their subscription, so changing a plan's price changes it for new people
only. A business that wants to raise the price for people already paying had no way to do it, and doing it
badly means charging somebody an amount they weren't told of.

## Decision

1. **Off until an admin turns it on** (Settings, Telling people), with "Ask a lawyer before you turn this
   on" always beside the switch. While it is off, staff can write the message and see who it would reach.
2. **Nobody is charged a price they weren't told.** The change is written on a subscription only after a
   message to its payer reached them in writing with the day they can leave by: an email, a text, or their
   opening the message in the app or on the website. An alert has no room for that day, so an alert alone
   doesn't count until they open it. Everybody else goes on paying what they paid, and staff see them under
   Not told, with why.
3. **The message and the charge come from the same facts**, worked out for each membership and kept on the
   person's row: the price now, the new one, the first payment at it and the day they can leave by. The
   host writes those lines after staff's words, and staff can't change them. They
   are worked out when the message is queued, and again as it goes if the full notice no longer fits (it
   waited for an email channel, say). One that waited for somebody's approval goes with the words that were
   approved; if that is more than a day too late for the full notice, no price changes and staff can send it
   again. Once the leave-by day has come, a message sent again no longer mentions it.
4. **The notice is the business's number of days** (30 to start). The day can't be sooner. Each person's
   first payment at the new price is the first one on or after both the day chosen and the full notice
   counted from when they were told.
5. **Told later**: somebody in a contract, on a pause, or with another change under way. They are looked
   at again when that is over, and get the full notice from then. **Left out**: somebody leaving, somebody
   paying a price of their own (kept, or an offer), those who joined lately if staff say so, and a
   plan a child pays for, since a child is never written to.
6. **The payer is told**, one message for each membership, always by email so that they have it in writing.
7. **Staff can let one person keep their price, or call the whole thing off, with a reason.** Those already
   told get a message saying that their price stays the same. Another change of theirs, such as a pause set
   for later, goes on as it was.
8. On the day, the plan's own price becomes the new one, unless somebody changed it by hand since.
9. **Somebody who joins between the send and that day** joins at the price then, isn't told of the new one
   and keeps what they joined at. Staff read that before they send, and on the message's page.

## What was not chosen

- Changing every subscription at once when staff press Send. A message that failed would leave somebody
  charged without being told.
- Asking the payment provider to change them all on the day. The provider would hold a change the host
  can no longer take back for one person.
- A rise every year by itself, or one tied to inflation.

## Consequences

- Two people on the same plan can move on different days, a payment apart.
- A second rise of the same price is refused while one is on its way.
- Not run against a real Stripe account.
