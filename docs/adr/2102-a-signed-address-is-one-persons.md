# ADR 2102: A signed address is one person's, for five minutes, and opens nothing alone

Status: accepted, 2026-12-25 (stage 150). Beside [ADR 0834](0834-record-files.md) (a file's route)
and [ADR 1030](1030-live-updates-screens-and-the-live-session.md) (a ticket signed for one use).

## Context

A picture in an app is drawn from an address. An address can be copied, kept in a phone's cache or
in a proxy's log. The piece asks that one copied from a member's phone stops within ten minutes and
never works for somebody outside the group.

## Decision

1. **`photo.open` answers addresses** for the files the caller may see now, at most fifty at a time.
   One they may not see is left out, and no answer says why.
2. **An address names the file, the size, the one account it was made for and the moment it lapses**
   (five minutes), under an HMAC key derived for each client from its staff auth secret, for this
   use alone.
3. **It opens nothing by itself.** The route asks for the same account's own session with it, and
   `photo.serve` reads the record again on every request: hidden, deleted, moved to the Trash, no
   longer in the group, and it stops at once, whatever the address says. Every failure is the same
   not-found.
4. **Nothing keeps it.** The answer is `private, no-store`, a picture inline and a PDF as a
   download, with ADR 0834's headers. A private file's opening is audited each time it is sent.
5. **The app sends its session's headers with the picture.** `createPhotosHooks` gives both
   together, and React Native's `Image` takes them. When an address lapses while a screen is open,
   the part asks for a new one, once.

## Considered

- **An address that works alone for ten minutes.** Simpler for an app, and a copied one then works
  for anybody until it lapses.
- **No signature, only the session.** Enough to decide who sees it. The signature adds that an
  address found later is dead even to its own person, and that ids cannot be tried one by one.
- **The bucket's own signed addresses.** The bucket cannot read a record: a picture taken down would
  open until its address lapsed.

## Consequences

- A company's own website cannot draw members' pictures: its host binding does not carry this route.
  The phone app does.
- A list scrolled for a long time asks for its addresses again every few minutes.

## Amended 2026-12-25 (stage 156, [ADR 2160](2160-people-choose-to-be-shown-to-each-other.md))

Another member's profile picture opens where they are shown to the caller: beside a post or comment
the caller reads, or on a class list they see. Never a child's, and nothing once either blocked the
other.
