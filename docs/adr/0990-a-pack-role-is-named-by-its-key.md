# ADR 0990: A pack role is named by its key, and packs add to it

Status: accepted, 2026-11-30 (the owner's decision on staging: one Coach role). Builds on ADRs
[0436](0436-pack-roles-and-the-door-role.md), [0553](0553-attendance-the-coach-role-moves-and-cancelling-a-class.md),
[0600](0600-a-pack-role-and-its-grants-add-up.md), [0660](0660-pack-screens-in-the-admin.md),
[0755](0755-the-mine-reach-for-pack-roles.md) and [0889](0889-a-pack-role-limited-to-the-people-its-holder-looks-after.md).
Amends 0436 ("an account holds one pack role": it still does, and that role may now come from
several packs).

## Context
Settings → Users and roles → Fixed role listed "Coach" twice: Bookings' `bookings.coach` (the
day's classes, a class list, ticking names) and Programs' `programs.coach` (a coach's own clients'
programs). Nothing told them apart (UI rule U13, one word, one meaning), and an account holds one
pack role, so a gym's coach who takes classes and has clients could not be both. The owner
decided: one Coach role covering both when both packs are installed. Each pack must still work
alone (Bookings without Programs gives a coach the class list only).

The fix had to be general, not a link between these two packs: a later step may give packs
ready-made roles (a manager, a front desk, an instructor) that each pack fills in.

## Decision
**A pack role is named by its key.** Packs declaring a role with the same key (`coach`) declare
parts of one role. The account still holds one pack role, stored as before as `<pack>.<key>`;
any pack's spelling names the same role (`samePackRole`, `packRoleKey` in
`packages/core/src/pack-roles.ts`).

- **What the holder gets** (`loadStaffRights`): every installed, active, shipped pack declaring
  the key gives its part. Permissions and reads are added up; each part's limits (today's records,
  ADR 0553; the People the holder looks after, ADR 0889; the records naming them, ADR 0755) are
  kept as that part's. A call of one pack's tool carries that pack's part's limits alone (Bookings'
  class list is not held to the clients Programs' part looks after; Programs' client tools are not
  held to today); a core operation (`record.list`, `record.get`) carries every part's, each acting
  only on its own pack's objects; another pack's every-staff tool (ADR 0652) carries what it did
  before. A grant still lifts the limits on what it opens (ADR 0600).
- **Read in the same statement**: the account's row, and for an account holding a pack role only
  (a `CASE`), the manifests of the installed packs declaring its key. No other staff call reads
  more.
- **Each pack alone**: with one pack declaring the key installed, the role is that pack's part
  and nothing else. An account keeps its role while any pack declaring the key is installed
  (`bookings.coach` with Bookings off and Programs on is Programs' coach); with none, it holds
  nothing (fail closed), as before.
- **An admin sees one role per key** (`user.packRoles`): named by the first installed pack (by
  id) declaring it, with every declaring pack (`packs`) and their descriptions in pack order. A
  pack writing a part words its description to sit beside the others' ("Classes: …", "Clients:
  …"); the screen adds that this is all the account may do. `user.setPackRole`, invites and a
  checklist's "who may do it" accept the spelling of any installed pack declaring the key (never a
  pack that does not: `ticketing.coach` is refused) and store the name as listed. The Users and
  roles screen matches an account's stored name to the listed role by key and shows its label,
  never the stored name.
- **Every comparison of stored names is by key**: a checklist's doers (in the host and in the
  database: migration 1550 makes migration 0816's two triggers again comparing the part after the
  pack), "must read" lists (ADR 0702), the calendar feed's revocation check, low-stock notices. No
  stored row changes: an account given either coach role before keeps working.
- **The admin's screens follow**: `screens.mine` decides each screen by the pipeline's own check,
  so a coach's shell lists every screen either part opens (Bookings' class list; Programs' client
  tab on a Person, reached from a notice's link).
- **A role client** (`cos client generate`, ADR 0451) for `<pack>.<key>` holds the operations and
  reads of every pack in the product declaring the key.
- **One label, one role** (U13): `packRoleLabelClashes` finds packs presenting one label for two
  different keys, or one key under two labels; a core test runs it over every pack the release
  carries and fails on any. Today the coach is the one key two packs share; the door (Ticketing),
  the stockroom (Shop) and the rostered team (Rostering) are each their pack's own and their labels
  are unique.

## Why
- Naming the role by its key is the least that makes "Coach" one thing everywhere, and it is
  general: any pack may add a part to a role another pack declares by using its key, with no
  list of which packs combine. A later step of ready-made roles (`manager`, `frontDesk`,
  `instructor`) is this mechanism with keys the platform names and labels taken from the
  business's wording: each pack declares its part of each, and the host adds them up as it does
  the coach's.
- Keeping limits per part keeps each pack's rule its own: a coach's ticks stay today's and their
  clients stay theirs, and neither limit reaches into the other pack's tools, where it would
  refuse what that pack's tool needs (the reason ADR 0889 already skipped other packs' tools).
- Keeping the stored names, and comparing by key, needs no data migration and keeps every account
  and every saved "who may do it" working, whichever packs are installed later. A canonical name
  that depended on what is installed would have needed rewriting rows each time a pack came or
  went.

## Consequences
- An account holding a pack role reads the manifests of every installed pack declaring its key
  (two today) on each call, in the statement it already made; accounts without one read nothing
  more.
- A pack declaring a role whose key another shipped pack uses joins that role: its label must be
  the same (the release test), and its description must read as a part.
- Roles an admin composes, several roles per account, and teams remain stage 14's.

## Amendment, 2026-11-30 (review of #571)
- **A part never widens another.** A call of one pack's tool carries that pack's part's limits
  alone, so the premise that each part's tools act only on its own pack's objects is now checked,
  not assumed: `rolePartProblems` (`pack-roles.ts`) refuses a pack declaring a part of a role
  whose tools may reach (its `permissions.read` or `write`) an object another pack's part of the
  same role limits. Such a pack gives its role another key, or does not reach the object. Today's
  packs pass (Programs reads `bookings.classtype`, which Bookings' part does not limit).
- **Checked wherever a pack joins a role.** The same check, with one label for one role (U13),
  runs in `checkManifest` for a shipped pack declaring roles, against the installed, active,
  shipped packs, on install and upgrade, and in `cos ext check` against the packs beside it (in
  this repository every carried pack; in a client repository its own); and a core test runs it
  over the release.
- **A person installing confirms a join.** Installing a shipped pack that adds a part to a role
  live accounts already hold is refused by `extension.install` (conflict, `rule: "role_join"`,
  each role's label and how many hold it) until it is called again with those keys in `joins`;
  Settings → Extensions shows that sentence and asks before installing. A deploy's own install
  (a person ran it) and an upgrade of a pack already giving its part are not asked.
- **A smaller read.** The statement reads, of each installed pack naming the key (a substring
  test first), only its declaration of the role and, of its objects, those with a `team` or
  states (their states field), not the whole manifest.
- **Exact keys.** The managers' list of who may do a checklist compares a pack role's key
  exactly, as the triggers and the host do.

## Amendment, 2026-11-30 (stage 79 step 12: the coach's own shifts)
- **Rostering declares a part of the coach role** (`rostering.coach`, the rostered team's own
  tools, `rostering:team`): every coach sees the roster and their own shifts, offers and takes
  shifts, says when they are away and sees their own hours, with no grant. Its tools reach no
  object another part of the role limits (`rolePartProblems` passes). The Coach an admin is offered
  is described by three parts: Classes, Clients and Shifts.

## Amendment, 2026-12-22 (issue #909)
A part's `today` limit on changes alone (`only: "changes"`, Bookings' class and booking) leaves
reading open to the role, so another part's `permissions.read` of that object no longer refuses
the role; its `permissions.write` still does. Programs reads `bookings.class` (ADR 1290 amended).
