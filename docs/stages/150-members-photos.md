# Stage 150: Members' photos

Read first: [`AGENTS.md`](../../AGENTS.md), [`CONTEXT.md`](../../CONTEXT.md),
[`docs/ui-rules.md`](../ui-rules.md), ADRs
[0834](../adr/0834-record-files.md) (record files, with its amendment for a pack's record),
[0444](../adr/0444-media-the-editor-and-the-content-pack.md) (the media library),
[0410](../adr/0410-the-seams-first-door-as-built.md) (the visibility seam) and
[0320](../adr/0320-erase-reaches-every-store.md) (erase); the skill `product-gym`. The mock-ups are
in `.kim/mockups/gym/members-photos/`: the new post and the full-screen photo of the member's app,
and "Take a photo of it" from the running pages.

Status: **spec agreed (owner, 2026-12-25)**. It is piece 10 of the gym app plan, "Members' photos",
which the owner approved on 2026-12-25. What the build decided itself is under "Decided by this
spec, open to override".

## Goal

A member adds a picture from their phone. Before this stage only staff could upload anything. Posts,
chats, proof of an exercise and doctor's letters are other pieces of the plan; each uses the one
door, the one set of rules and the one set of phone parts made here.

## What it adds

1. **An upload door for customers**, in core: JPEG, PNG, HEIC and WebP pictures up to 15 MB, each
   turned into two sizes (at most 1600 and 400 wide), with the place, the camera and everything else
   that is not the picture gone before anything is stored. A PDF up to 10 MB, for a private file only.
2. **Two uses, chosen by the caller and never mixed.** *Shared*: whoever may read the record it is on
   sees it. *Private*: the person it belongs to, and the staff a rule names; every opening is
   recorded. A private file has no public address, no search entry and no AI read.
3. **Short-lived signed addresses**, checked against the record on every request.
4. **A profile picture**: optional and square, seen by the person and by staff.
5. **"I'm in this photo, take it down"**: hidden for everyone at once, and listed to be checked.
6. **Limits**: 30 pictures a day and 500 MB a person, and the business's total under the storage cap
   that exists (ADR 0834).
7. **Phone parts**: pick or take a picture, a square crop, a progress mark, try again with no signal;
   a picture full screen with next and back.
8. **Deleting** the post, the person or the picture deletes the file and both its sizes.

Settings: "Share photos" is on the Community page (piece 09), not here. This stage keeps one rule of
its own for it to show: whether children may share photos, off until a person turns it on.

Not here: videos, checking pictures by AI, progress photos (stage 93).

## Decided by this spec, open to override

- Members' files are their own table, not more columns on the staff's
  ([ADR 2100](../adr/2100-members-files-are-their-own-store.md)).
- A picture is always made again from its pixels, never stored as it was sent
  ([ADR 2101](../adr/2101-a-members-picture-is-made-again-from-its-pixels.md)).
- An address is signed for the one person who asked and still needs their session
  ([ADR 2102](../adr/2102-a-signed-address-is-one-persons.md)).
- A profile picture is seen by nobody but the person, their guardians and staff until "What others
  see" (piece 16) exists to hold the person's yes.
- Staff add pictures through the same door (a post by the gym), without the daily and personal limits.
- Once staff have looked at a picture and put it back, asking again lists it again but does not hide
  it, so that one person cannot keep a picture down that staff have allowed.
- An account marked as a child's may keep private files and a profile picture (their parent and staff
  see those), and may not share a picture until the switch is on.

## Acceptance criteria

1. A picture's GPS data is gone from every stored copy, for each of the four picture types.
2. An address copied from one member's phone stops working within 10 minutes, and never works for
   someone who may not read the record.
3. A private file cannot be opened by staff the rule does not name; every opening is in the audit log.
4. An upload cut off halfway leaves no row and no stored object.
5. A program renamed `.jpg` is refused, as is SVG, HTML, a truncated picture and one with more pixels
   than the limit, before it is decoded.
6. A picture asked to be taken down, or on a record that is hidden or deleted, stops opening at once,
   for addresses already given out too.
7. The daily and personal limits and the storage cap hold with uploads arriving together.
8. Deleting the record, the person or the picture deletes the row and both stored sizes.
9. The new store is in the isolation suite: another client reads none of it.

## Suggested build order

1. The host: the store, the picture maker, the operations and the route.
2. The phone: the client's upload, the parts, and Expo's camera and picker behind them.

**Since stage 156 (2026-12-25)** a profile picture is seen by other members where its person is shown
to them (ADR 2160), and a gym can switch members' photos in posts off.

## Status

Spec agreed (owner, 2026-12-25).

- **Step 1** — built — PR #1299 — The host: the store, the picture maker, the operations and the
  route; migration 2300, ADRs 2100-2102. The list of photos to check and the children's switch are
  on the Community pack's screens (stage 149, step 3)

- **Step 2** — built — PR #1299 — The phone: the client's sending and hooks, and the
  `native-photos` block with Expo's camera and pickers. Left: a try on a real phone

## Questions for the owner

None open.
