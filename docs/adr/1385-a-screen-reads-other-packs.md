# ADR 1385: A screen names the other packs it reads

Status: accepted, 2026-12-22 (built with stage 104 step 7, for the first customer's scheduling).
Amends [ADR 0660](0660-pack-screens-in-the-admin.md) (what a screen is given).

## Context

A pack's staff screen in the admin is given its own pack's hooks and nothing else (ADR 0660). Jobs'
schedule is drawn from two packs: the week is the roster's (Rostering's `week`, `me` and
`people`), the visits and crews are Jobs'. The development page (`/blocks`) could already give a
block other packs' hooks; the admin could not, so the schedule could be pictured and never opened
by the office. The same will be true of the next screen that reads two packs (a part used on a
job comes off the van's stock).

## Decision

1. **A screen may name other packs** (`uses: ["rostering"]`, at most five). The admin gives it
   each one's hooks as the prop named for the pack, made over the same staff client and held for
   as long as the screen is open, exactly as its own.
2. **Nothing is opened by it.** The gate stays the screen's own pack's (`opens`, `writes`). Every
   call to the other pack is decided by the host as any call is: a person who may open the screen
   and may not read the roster sees the block's own words for that refusal.
3. **The screen is listed only where every pack it names is installed and active**
   (`screens.mine`), so a product with Jobs and no Rostering shows no Schedule and not a broken
   one.
4. **The build finds the other pack's hooks** as it finds the screen's own (its headless entry's
   `create…Hooks` and `…_HOOKS_CALL`), and fails on a screen naming a pack that has none. The
   admin's source still names no pack.
5. **The check refuses** a screen that names its own pack, a name that is not a pack's id, or
   one named twice.

## Considered

- **A Jobs tool that answers the week.** Jobs would keep a second copy of what the roster already
  answers (who is on what, who is away, the clash warnings), and the two would drift.
- **Giving every screen every installed pack's hooks.** A screen would then read packs its
  manifest never names, and the build could not say which code a screen pulls in.

## Noted 2026-12-24 (stage 104 step 18, [ADR 1860](1860-a-booking-form-makes-a-job.md))

A screen is also given the words a product sets for each pack it names (`pipelines.offers`), as
`words`, beside its own pack's. A part of the other pack then reads the same on both packs' screens.

## Consequences

- `uses` is not part of the gate fingerprint: it changes what a screen is given, not who may open
  it.
- A product that places a screen which names a pack it does not install gets no such place. The
  product check does not say so yet.

## Amended 2026-12-25: packs a screen can do without (stage 158, [ADR 2182](2182-a-plan-counts-room-bookings-apart.md))

`usesIfInstalled` names packs whose hooks a screen is given only where they are installed. `screens.mine`
answers which of them are (`with`). Room settings uses it for Memberships: a business without plans
has the same screen with nothing about plans in it. Every pack screen is also given `mediaUrl`, the
address of one of the business's pictures at a width.

## Amended 2027-01-02: the board's card says the next class and the question (issue 1497)

The Pipelines board uses Bookings and Forms where they are installed (`usesIfInstalled`). Each answers
one read for its card: `x.bookings.nextClasses`, the next class a person is booked into, and
`x.forms.lastAsked`, the last question they sent on a form. Both take up to 100 people, so a list of
cards asks once. Each needs the permission of its own pack (`bookings:desk`, `forms:answer`); the
card leaves out what the host refuses. Pipelines holds no copy of either, and a product without these
packs has the same card with nothing about a class or a form in it.
