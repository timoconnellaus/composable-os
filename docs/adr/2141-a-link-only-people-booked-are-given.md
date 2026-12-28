# ADR 2141: A link only people booked are given

Status: accepted, 2026-12-25 (stage 154). Builds on [ADR 0402](0402-staff-and-customers.md) (one
place decides what a customer reads).

## Context

A class can be joined online. The link has to reach the people booked, shortly before it starts, and
nobody else: a link passed around fills the call with people who did not pay. A field a customer may
read is in every list, get and search that returns the record. There was no way to say "this value,
to this person, between these two times".

## Decision

1. **An object may declare `gives`**: a value its customer is given while a record of theirs is live.
   A booking gives `link`, read from the class's own link or else its class type's, while the booking
   is `booked` or `attended` (marked as come, whose call may drop) and the class can be joined online, from the setting's minutes before the start until
   the class ends.
2. **One operation answers it.** `my.given { object, id, key }` answers `{ value, opensAt, closesAt }`
   for one of the caller's own records, or a child's where the object opens to parents. The value is
   null before it opens, after it closes, and when the business has pasted none.
3. **The value is in no read.** The contract check refuses a pack whose `gives` reads a field that any
   object opens to the public, to signed-in people or to customers. It is in no list, no search, no
   message and no automation's text.
4. **Everyone is told when, never what.** `capacity.get` carries the two times for a class that can be
   joined online, so a page can say "Link opens 6:15 pm" before anyone books.
5. **A record that is not yours is not found.** So is one in a state that gives nothing. Neither says
   which it was.
6. **It is not on MCP.** An assistant working for staff reads the class; one working for a customer
   has no reason to hold the link.
7. **The link is a person's to set** (`personApproves`): an assistant's change to it waits for one.
8. **It is a web address.** Members open it on their own phones, so the field has the format `web`,
   which the host takes only as http or https. The contract check asks it of every url that is given.

## Consequences

Someone who books ten minutes before the class gets the link straight away, because the times are
the class's and not the booking's. A person who cancels stops being given it at once. Whoever was
given it can still pass it on: that is the video service's to control.

A guest who pays for one class with only an email address signs in with that address to get the link.

## Considered

- **Sending the link by email.** It arrives days early or, close to the start, late.
- **A field readable by the booking's customer** (`customerVia`). It has no times, and it would be in
  every list of their bookings.

## Amended 2026-12-27: one to ones by video (stage 174, [ADR 2341](2341-the-same-time-every-week-with-one-coach.md))

An appointment gives its client a video link from 15 minutes before it starts until it ends: the coach's
own, else the one to one's. An address that isn't https is given only where no https one is set. The reminder
says where the link will be and never holds it.
