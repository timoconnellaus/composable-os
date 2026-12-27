# ADR 2433: A place can be booked for somebody by name

Status: accepted (owner, 2026-12-25, with the gym app plan; stage 183 step 2). Builds on ADRs
[0435](0435-sellable-what-may-be-bought-and-what-a-paid-line-grants.md) and
[2230](2230-a-parent-adds-their-own-child.md).

## Context

An order line said how many. Six tickets were six tickets of the buyer's, so nobody knew who was coming,
one person agreed to the waiver for everybody, and a limit "per person" could not be kept.

## Decision

1. **A line may say who.** `people` names each: the buyer, a child of theirs, or a guest by name with an
   email address if the buyer has one. One place each. A thing says with `sellable.people` that it is
   booked this way, and which fields hold its limits.
2. **They are kept in `core_order_person`**, one row for each place, from the moment it is held. The ticket
   a place gives is that person's own.
3. **Three limits**: the most for one person, for one booking with everybody in it, and for guests. They
   count over every order of the same buyer for the same event. The database asks them again in the write,
   so two orders at once can't pass one. The refusal says "For more than 6, message us". Staff may let
   somebody past with the rule `people_limit`, recorded as any other.
4. **Each person pays their own price and is asked their own rules.** Ages, needs and who can have it are
   asked of the buyer and their children. A guest is somebody the host doesn't know, so only the last two
   are asked of them, and their age is the door's to ask.
5. **A guest signs for themselves, by a link.** It holds 256 random bits, kept as a hash, for 60 days or
   until the place is given up. With an address it goes there and the buyer is not shown it. Without one the
   buyer is given it to pass on. It shows the event, the guest's name and what there is to sign, and
   nothing else. They say they are 18 or over. A parent signs for a child in the app as before. The buyer
   is told the same about every address, so they learn nothing of whose it is. When it leads to nobody
   (several people have it), the ticket has no holder and staff are told.
6. **A guest is a person in the business's list**, made once the order is paid, so their agreement is kept
   like anybody's. A guest is never matched to somebody already there by their name. When staff merge a guest who gave no address with
   somebody else, whichever of the two is kept, the link their buyer was given ends and no more are made.
   It would open what a member still has to sign.
7. **A visitor may give an address for five guests at most**, at one event, whatever its limits are. Each
   is emailed, a free order costs nothing, and a visitor has not shown that their own address is theirs.
   Somebody signed in has, so only the event's limits hold for them.

## Considered

- **The buyer signs for their guests.** Rejected: one adult can't agree for another.
- **A guest needs an account.** Rejected: most come once.
- **Email a visitor's guests only once the visitor opens a link of their own.** Rejected for now: a buyer
  who misses that email has guests who never get theirs.

## Consequences

- A thing that doesn't declare `people` works as it did, and so does an event with no limits set.
- Erasing or merging a person covers these rows. An erased guest's link stops.
