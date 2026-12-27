# ADR 2461: Managers, and where people work

Status: accepted, 2026-12-25 (stage 186). Builds on ADRs
[0449](0449-permissions-granted-one-by-one.md), [0600](0600-a-pack-role-and-its-grants-add-up.md),
[0625](0625-restricted-pack-permissions.md) and [1400](1400-a-products-own-words.md). Builds a part of
[stage 64](../stages/64-multi-location.md) step 5.

## Context

A business with two locations wants somebody to run one of them: its timetable, its roster, refunds and
holds. Today an account is an admin, with the money settings and everybody's roles, or a member with
permissions ticked one at a time. Nothing says where an account works.

## Decision

1. **A manager is a member with a named set of grants**, and a row in `core_staff_manager`. It is no new
   core role. `user.setManager` gives `MANAGER_GRANTS` (checklists, finance reports, discounts, refunds,
   holds, linking a parent to a child, the screens on the wall, subscriptions) and the permission to
   roster of each installed pack that declares one. Every check in the code goes on reading grants.
2. **A manager gets no settings, users, roles or API keys.** Only an admin makes a manager. Giving the
   account another role, or a pack's fixed role, takes back what being a manager gave and leaves what was
   granted apart.
3. **`core_user_location` holds where an account works.** No row is everywhere. Only an admin sets it,
   with `user.setLocations` or on the invite.
4. **It limits what an account changes, never what it sees.** The pipeline checks it in one place, for
   every operation, over the records it reports as changed: a record of a `located` object must be at a
   location the account works at, before and after. A located record with no location is refused too. A
   refusal undoes the whole call. An admin is not limited, nor are the host's own work, an automation
   or a customer.
5. **A business words its staff roles** (`Product.staffRoles`) and gives a short line for a pack's role
   (`Product.packRoleLines`). A gym's admin is its Owner and a member of staff its Front desk. The
   assistant, the audit log and the code go on saying admin and member.

## Consequences

The limit covers objects that declare `located`. Bookings' classes, rooms and
series do once stage 168 is on main; Rostering's duty shifts wait for stage 64 step 6. `packages/core` tests the rule on a
located object: a manager at one location is refused a move, an edit, a new record and a delete at the
other.

A coach who works at one location may still be shown an offered class at the other. Taking it is
refused. Hiding it is the read half of stage 64 step 5.

Removing an account from a location is not a way to keep anything private from it.

## Considered

- **A fourth core role.** Every place that names the three roles would need a decision, and a business
  that wants a manager without refunds would need a fifth.
- **A check in each pack's tools.** One forgotten tool is a hole. The host already knows what changed.
