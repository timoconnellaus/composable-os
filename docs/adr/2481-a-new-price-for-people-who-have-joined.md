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

**Amended 2026-12-31**, when this met leaving, health answers, suspensions and pauses:

- **Leaving with no fee is real now.** From being told until the day they can leave by, leaving through
  `leave()` (ADR [2212](2212-leaving-is-a-record-with-one-last-day.md)) asks no notice, no leaving fee and
  no yes from staff, whatever the plan says. Their contract doesn't hold them either. The Cancel screen and
  their plan's row say the day. A notice called off takes this back.
- **A plan's own notice wins when it is longer.** The leave terms kept on a subscription may ask the
  business to say sooner than the notice in Settings; that person is told that much ahead.
- **Told later** now includes somebody whose payments are stopped by a suspension, somebody whose plan
  hasn't started, and somebody who asked to leave and is waiting for staff. **Left out** includes anyone
  with a last day set.
- **A price is never written for a notice that was called off**, even when the change was already waiting
  its turn. The row stops instead. Opening a message counts once, from the state that was read, and
  somebody who had just opened it is told that their price stays the same.
- **Writing a price and calling it off never both land.** Each first locks the notice and the people's rows
  it read, and finds them as they were (`notices/as-read.ts`). Whichever comes second waits, writes
  nothing, and runs again on what is there now (`readAgain`, which staff calls and the host's own steps
  may now ask for). So a price is written with the row that says its payer was told, or not at all.

**Amended 2027-01-02** (stage 189). Free time (ADR 2491) moves a membership's payments, so the day a message names may no longer be one they pay on.
Somebody whose free time is being added is told later (`changing`). A day that is not a payment any more is worked
out again before the message goes or is read. If it had gone already, no price is written, staff see "not told",
and Send again starts afresh.
