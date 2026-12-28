# ADR 2010: A gym's app has five tabs, and packs put parts on them

Status: accepted (owner, 2026-12-25, with the gym app plan). Amends ADR
[1790](1790-one-phone-app-shell-a-product-gives-its-tabs.md).

Amended 2026-12-26 by stage 159: Home has one more slot, `chats`: a button at the top with how many
messages are new, and the screen it opens. An alert about a chat opens it there.

## Context

The member's app had one pack to a tab: Training was Programs, Classes and Bookings were Bookings,
Account was the platform's. The gym app plan puts several packs on one tab. Home holds the next
booking, news, posts, events and challenges. Book holds classes, one to ones and rooms. Training
holds sessions and levels. Fifty pieces are built at the same time, so a piece must be able to add to
a tab without editing the file every other piece edits.

## Decision

1. **Five tabs, always these, in this order:** Home, Book, Calendar, Training, Account. The app opens
   on Home. No product setting adds, removes or reorders them.
2. **A pack gives a part; the app puts it on a tab.** A pack's block still imports no other pack's.
   The app hands parts to `memberTabs` in named slots (`home`, `book`, `calendar`, `training`,
   `trainingParts`; stage 141 says what each takes). The order in the list is the order on screen.
3. **A part is `{ key, render(context) }`, in `native-base`,** so any product's tabs can take them. A
   tab's own screen says where parts go by drawing `TabParts`. A part that has nothing to show
   draws nothing, heading included.
4. **A part opens its screen over the tab with `show`.** The tab stays as it was underneath, out of
   sight and out of a screen reader's hearing. The phone's back closes the screen first.
5. **A tab can be opened at a thing** (`open(tab, at)`), by its id. The next booking on Home opens
   under Calendar this way, and so does a link into the app. A tab that does not know the id shows its
   first screen.
6. **What goes across from a tab's title is the app's** (`headerRight`), drawn by `Screen` on a tab's
   own first screen only.

## Considered

- **A registry packs write themselves into** (a part declared in the pack's manifest). Rejected: a
  phone app is built with the packs it copies, so the join is code in the app either way, and a
  registry would hide the order.
- **A navigation library.** Rejected for now: the shell needs one screen over a tab and Android's
  back, and a library is a native package every published app would have to be rebuilt for.

## Consequences

- An app on the four tabs changes by copying the blocks again. `memberTabs` keeps its `training` and
  `bookings` arguments, so its own code compiles; the tab keys `classes` and `bookings` are now
  `book` and `calendar`.
- `BookingsScreen` takes `seeClasses` in place of `onSeeClasses`.
- Book holds three things at most, the most the switch fits on a 320 phone.

## Amended 2026-12-25 (stage 156, [ADR 2162](2162-a-part-that-scrolls-the-whole-tab.md))

One part of a tab may say it `fills` it: a list of any length, which scrolls the tab itself and draws
the tab's title and its other parts over its first row. A tab's own screen is drawn with `TabScreen`.

## Note (2026-12-25, stage 168, ADR 2286): locations

`memberTabs` takes `locations`: the picker on Book, a location's page and "Your location" in Account,
drawn only when there is more than one location.
