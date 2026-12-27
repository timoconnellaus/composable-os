# ADR 2020: One calendar for everything booked: `me.calendar`

Status: accepted (owner, 2026-12-25, with the gym app plan; stage 142). Amends ADRs
[0891](0891-calendar-entry-packs-declare-what-a-customer-feed-shows.md) (what a `calendarEntry` may
say), [0710](0710-my-account-the-portal-declaration.md) (two base sections) and
[0628](0628-the-staff-calendar-feed-and-the-shared-calendar-writer.md) (where the calendar writer
lives). Builds on [0540](0540-the-family-link.md) (guardians) and
[2010](2010-five-tabs-and-the-parts-packs-put-on-them.md) (the Calendar tab's slot).

## Context

A member with two children looks in several places for what is on: their classes, each child's
classes, a one to one, an event ticket. Each is another pack's. The owner's drawing is one month and
one list with all of it. Packs already say which of their records are events, for the private link a
phone's calendar app follows (`calendarEntry`).

## Decision

1. **One read, `me.calendar`,** open to customers. It takes a first and a last day, at most 62 days,
   and answers every entry of every shipped, active pack that declares `calendarEntry`, in the order
   they start. It names no pack. A new kind of booking joins by declaring the key.
2. **It is read as the customer, through the visibility seam,** with the query the link uses
   (`customers/calendar-entries.ts`): their own records, and a live dependant's where the object opens
   to guardians. An entry whose person is neither is dropped.
3. **`says` gives each state one of seven words:** booked, waiting, to pay, came, missed, cancelled,
   called off. The set is fixed, so a screen can say it without knowing the pack. A state with no word
   is in no list. A live state with none is `booked`.
4. **`zone` and `who`,** two more paths: the entry's own time zone (else the business's) and who runs
   it. `who` is held to the rule a title is: a public or signed-in field of the object it names.
5. **The link is unchanged.** It shows `live` alone, so a place waited for, an unpaid booking and the
   past are in the person's own list and never in a file others may hold.
6. **What they cancelled is listed once its day has come,** as part of what happened. Before then it
   would only clutter what is ahead. What the business called off shows at once.
7. **An entry leads to its pack by its kind and id.** On the phone the app passes a page for each kind
   (`openers`), as a pack's block imports no other's; a kind with none opens on what the list knows. On
   the web it leads to the pack's account section, when it has one.
8. **Two base sections of My account,** listed by the host only while a shipped, active pack declares
   an entry: `calendar`, first, and `calendarLink` ("Keep my phone calendar up to date"). An app whose
   calendar is a tab draws only the second.
9. **The shared logic is the typed client's** (`packages/client/src/calendar.ts`): the month, the days,
   the words, the kept copy. Web and phone draw it apart.
10. **With no signal, the last answer kept on the device is shown, and says from when.** The app gives
    the storage. A refusal (signed out, not allowed) is never answered from the kept copy. The template
    keeps it in the phone's cache folder, out of its backups, and deletes it at sign-out and at the next
    sign-in.
11. **One entry is saved to a phone's calendar on the device,** from what the list holds: the
    template opens the phone's own "new event" page; the website downloads a file. The calendar writer
    moves into the SDK (`@composable-os/sdk/calendar-file`) so the client app can make that file;
    `@composable-os/calendar-file` re-exports it.
12. **A child's colour is a role of the phone's theme** (`child`, from `--native-child`), so each brand
    has one that reads on its own ground.

## Considered

- **One read per pack, joined by the app.** Rejected: the order, the family and the days would be
  worked out in every app, and a new pack would need a change in each.
- **Showing the link's file in the app.** Rejected: it has no states, no pages to open and only 14 days
  back.
- **A copy of every booking in one table.** Rejected: a second truth to keep in step; the read is one
  statement for each declaring object.

## Consequences

- `me.calendar` answers at most 500 entries, and says when there are more.
- Repeats and moving a class are later stages; the opened booking has room for both.
- Android never says whether an event was saved from its "new event" page, so the app says "Added to
  your phone calendar" on an iPhone alone.

## Proof

`packages/core/test/customer-calendar.test.ts` (order, family, states, the clock change, limits),
the isolation suite, `apps/runner/test/member-calendar.test.ts` (the real packs),
`packages/client/test/calendar.test.ts`, `packs/bookings/test/native-calendar.dom.test.tsx` and
`blocks/test/calendar.dom.test.tsx`.

## Amended 2026-12-26 (stage 167, [ADR 2270](2270-an-adult-with-a-child.md))

An entry may say who comes with the person it is for (`calendarEntry.with`, `withPerson`): "Ava, with
you". `me.calendar` gives the first name. The calendar link never does.
