# ADR 0433: What customers and the public are told about places

Status: accepted, 2026-11-21 (stage 26, build step 6). Opens `capacity.get` to customers and the
public (ADR 0402: a reviewed change, in `packages/core/open-operations.json`).

## Context
A buyer has to see whether a ticket type is on sale before they start an order. How much they are
told is the seller's choice: some show the exact number left, some say "only 3 left", some only
"sold out". Staff always see the real numbers.

## Decision
- **Each object declares `show`:** `exact` (the number left), `low` (available, `low` with the
  number at or below `lowAt`, or sold out) or `availability` (available or sold out, the
  default).
- **`capacity.get { object, id }`** (risk `read`, audiences staff, customer and public) answers
  through `ctx.records.capacity`, the visibility seam's new door
  (`packages/core/src/visibility/capacity.ts`). Staff get places, held, taken, available, `show`
  and the pool's numbers. A customer or the public get `{ object, id, status }`, plus `available`
  when `show` is `exact`, or `low` and the status is `low`. Never held, taken or the pool's numbers.
  `available` is the fewer of the record's and its pool's places left.
- **Capacity is its own scope.** A ticket type is not a customer's record, so the record seam
  shows them nothing of it. Any live record of an object that declares a capacity can be asked
  about by id; a record in Trash, or an object without a capacity, is not found.
- **The record page shows a Places panel** on objects that declare a capacity
  (`apps/app/src/components/record/capacity-card.tsx`).

## Consequences
- Anyone with a record's id can learn whether it is sold out. Ids are unguessable, and nothing
  else about the record is shown. When stage 28's `publishable` exists, outside callers should be
  limited to published records as well.
- `test/capacity-behaviour.test.ts` (criterion 8) fails if the filtering is removed.

## Amendment, 2026-11-21 (stage 27, ADR 0438)
A customer or the public is now told about the places of a record they may read only: their own,
or one public through its object's `public` declaration (an on-sale event's ticket type). Any
other record is not found. This is the narrowing this ADR said would follow once such a notion
existed. See [ADR 0438](0438-the-public-scope.md).

## Amendment, 2026-11-24 (stage 37, ADR 0680)
Stock is told the same way, through its own operation: `stock.get` gives a customer or the public
`in_stock`, `low` (with `available`, at or below `lowAt`) or `sold_out`, of a record they may read,
by the object's `stock.show`. See [ADR 0680](0680-the-stock-behaviour.md).

## Amendment, 2026-12-10 (stage 96 step 7, ADR 0520)
A record something can wait for (a class whose bookings declare a waitlist) also tells everyone
who may ask about its places how many wait, never who, and when its waitlist stops moving people
in (`waitlist: { waiting, closesAt }`, worked out in the host's seam, `visibility/capacity.ts`).
They are the class's own facts, as its places are; the member website's timetable says them in a
full class's dialog and row ("Full · 1 waiting"). With `show: "exact"` an outsider is also told
how many places the record has (`places`: "5 of 14 places left"), never held, taken or the
pool's. And when what takes the record's places declares requests (a booking's `cancel`), until
when each, made by one holding a place, enters its first state (`requests: { cancel }`: until
when a place booked now is cancelled in time). Customer-facing fields: the owner agreed on
2026-12-11 that the public may see a class's places ("5 of 14 places left").

## Amendment, 2026-12-25 (stage 154, ADR 2140)
How places are told may be the business's choice: `capacity.showSetting` names a select setting whose
options are some of `exact`, `low` and `availability`, and `show` stands while it is empty. Bookings'
"Places left" is one. For something its customer is given (a class's online link) `capacity.get` also
answers `gives`: when it opens and closes, never the value
([ADR 2141](2141-a-link-only-people-booked-are-given.md)).

## Amendment, 2026-12-25 (stage 156, ADR 2160)
Someone who holds a place, or a plan or pass to book with, may be shown who else is going: only the
people who chose it, by picture and short name, while the business's setting named by
the setting of `capacity.going` is on and the class has not ended. How many are booked is still never told
([ADR 2160](2160-people-choose-to-be-shown-to-each-other.md)).
