# ADR 2430: What members pay is a price on the thing

Status: accepted (owner, 2026-12-25, with the gym app plan; stage 183 step 1). Amends ADRs
[0427](0427-orders-are-priced-by-the-host-and-paid-only-by-a-verified-payment.md) and
[0435](0435-sellable-what-may-be-bought-and-what-a-paid-line-grants.md).

## Context

A gym's workshop is $330, or $190 for a member. Its barbecue is free for members and $15 for the friend
they bring. The price of a room had this already, in the Bookings pack's own rules (stage 158). Tickets,
casual visits and the shop did not, and an offer (ADR 2302) is the wrong tool: it is money off for a time,
set up away from the thing, and never brings a price to nothing for a person who keeps coming.

## Decision

1. **An object that is for sale says where its member price is**: `sellable.memberPrice: { price, plans }`.
   The two fields are written once in the SDK (`memberPriceField()`, `memberPlansField(plan)`,
   `MEMBER_PRICE`) and spread into the object. An empty price is no member price. No plans named is any plan.
2. **The host decides who is a member**, when it prices an order, from what `whoCan` already reads
   (ADR 2300): somebody on one of those plans now. Paused and behind on a payment count, as they do there.
3. **It is asked about the person who will hold the thing.** A visitor pays the usual price whatever
   address they type, because typing one proves nothing.
4. **Where buying gives each person something** (a ticket, a pass), one on the order is at the member
   price, the holder's own. The others are at the usual price, on a second line of the order. Where it does
   not (goods), all of that line is.
5. **No offer goes on top.** It is a price of its own, as a price for some people is (ADR 2302). A code
   still works on the other lines.
6. **Members can be let in first**: `saleWindow.membersFrom` opens sales for them before `from`.
7. **`order.prices` tells a list what each thing costs**: everybody's price, the members' price, and the
   price for the person asking. It answers only what the caller may read.
8. **A pack's tool that works a price out itself asks the host who is on a plan** (`order.onPlan`): a one
   to one adds what a coach costs on top, so its price is not one field. The rule is still written once.

## Considered

- **A discount that applies by itself.** Rejected: see above, and a page could not show both prices.
- **Each pack working it out.** Rejected: rules live in the host, and four packs would each decide who is a
  member.

## Consequences

- An order can have two lines for one record. Places are claimed once for both.
- A gym that sets no member price sees no change.
