# Stage 147: Levels and skills

Read first: [`AGENTS.md`](../../AGENTS.md), ADRs [0980](../adr/0980-general-and-domain-packs.md)
(a general pack belongs to no industry), [0540](../adr/0540-the-family-link.md) (what a parent
reads of a child's), [0660](../adr/0660-pack-screens-in-the-admin.md) and
[1260](../adr/1260-a-screen-as-a-records-page.md) (a pack's screens),
[1270](../adr/1270-training-types-and-body-areas.md) (exercise progressions, which stay
as they are) and [1770](../adr/1770-a-screen-is-built-from-the-mock-up-the-owner-agreed.md). New:
[2070](../adr/2070-levels-and-skills-are-one-list.md),
[2071](../adr/2071-a-screen-on-another-packs-record.md),
[2072](../adr/2072-what-a-guardian-reads-can-have-a-condition.md) and
[2073](../adr/2073-a-set-up-list-opens-its-own-screen.md).

Status: **spec agreed (owner, 2026-12-25)**. Progress is in the Status section.

## Goal

One list covers belts, swim levels, beginner to advanced, an induction and a climbing pass. A
business sets up levels in order, or one skill on its own. A coach ticks a skill or moves someone
up. The person, and the parent of a child, see where they are and what is left.

Drawings: `.kim/mockups/gym/levels-and-skills/mock.html`, `#set-up-levels`, `#move-someone-up` and
`#a-childs-level`.

## What is built

A new general pack, `levels`, which requires nothing.

1. **`levels.set`** is one entry of the list: levels in order, or one skill. It holds the name, how
   its levels are drawn (a belt or a coloured mark), its place in the list, whether parents see it
   and, where Bookings is on, the class types it is for.
2. **`levels.level`** is one level of a set: name, colour, stripes on a belt, place in the order,
   and what it takes: skills to tick, classes at the level before (with Bookings), time at the
   level before (weeks or months), and who moves people up.
3. **`levels.skill`** belongs to a level, or is the one skill of its set. It may have a video, may
   run out after a number of months, and with Bookings may be done by itself after a number of
   classes.
4. **`levels.standing`** is that a person reached a level: since when, and by whom.
   **`levels.done`** is that a person has a skill: when, by whom, and the day it runs out. Neither
   is ever rewritten. A mistake is undone, and the undone record stays.
5. **Start from** Belts, Swim levels, Beginner to advanced or One skill. Each opens filled in.
6. **The coach** has "Levels" beside the class list, a "Levels" screen that needs no class, and
   the same on a person's page.
7. **The person** has "Levels" in My account, on the web and in the app. A parent sees each
   child's. The app's part is a native block of its own, so the Training tab can hold it (piece 01).

### Moving up

| Who moves people up | What happens |
| --- | --- |
| A coach, any time | "Ready" shows once everything is done. A coach presses Move up. |
| At a grading | The same, and the screen says it is decided at a grading. Grading days are piece 35. |
| By itself | The person moves as soon as everything is done: when a skill is ticked, when a class is marked attended, and once a day for time. |

Someone is never "Ready" for a level that asks for nothing, and never moves to it by itself: a coach
gives it.

A coach may move someone who is not ready. The screen says what is not done yet, and Undo takes it
back.

Classes counted are the ones marked attended on a later day than the day the person reached their
level, of the set's class types, or of the level's own when it names some. Nothing is stored: a
mark taken back stops counting at once. An automatic move stays if a mark is taken back afterwards.

A skill that runs out counts up to the day before the date it runs out, by the business's own
calendar day.

### The question other packs ask

**Does this person have this level or higher (and no higher than another), or this skill, today?**

- `x.levels.holds` answers it for staff, automations and other packs:
  `{ personId, levelId, noHigherThanId? }` or `{ personId, skillId }`. The answer is
  `{ holds, reason, level }`, with `reason` one of `ok`, `no_level`, `below`, `above`,
  `not_done`, `ran_out`, `not_found`.
- The person's level in a set is the highest-ordered `levels.level` for which a live
  `levels.standing` has `state: "given"`. They have a skill while a live `levels.done` has
  `state: "done"` and `runsOut` is empty or after today.
- A customer cannot ask it. A rule that stops a booking (piece 17) is the host's, read in the
  booking's own transaction from those two objects (built in [stage 157](157-needs.md), ADR 2170), whatever the parent may see. "Parents see it"
  hides the level on a screen and never decides whether a child may book.

## Settings (Class settings, Levels and skills)

| Setting | Choices | Starts as |
| --- | --- | --- |
| Who moves people up | a coach any time, at a grading, by itself | a coach any time |
| Classes at the level before | a number, or none | none |
| Time at that level | weeks or months, or none | none |
| A skill runs out after | never, or a number of months | never |
| Parents see it | on, off | on |

The first three belong to a level, the fourth to a skill and the last to a set.

## Not here

Stopping a booking by level ([stage 157](157-needs.md)); grading days, certificates and telling the parent (piece
35); a member ticking their own skill.

## Done when

1. A gym sets up six belts with skills in one sitting, and one lone skill, without help.
2. Fifteen attended classes and four ticks show "Ready" on the coach's phone and the parent's.
3. A skill that runs out after 12 months stops counting on that day.
4. One child's level is never seen by another family.
5. A trades business can use it for a licence or ticket without a gym word showing.

## Status

Decisions made while building are in the ADRs above.

- **Step 1** — built — PR #1323 — The pack, its screens, the
  platform changes, docs and demo: ADRs 2070-2073, no migration. The
  member app's Training tab shows it (stage 141's slots). Left: the native coach's class list has no Levels
  view; the desk's side sheet of a class does not show it either; the site names it once the
  member's screen has been tried on a phone; `cos add bookings-native-member-app`
  should leave out a tab's part whose pack is not in `product.ts`, in place of asking for every pack

**2026-12-27, stage 175.** Grading days, certificates and telling a person or a parent are built there. A
level's "At a grading" now has a grading to be passed at, and still can be passed on any day.
