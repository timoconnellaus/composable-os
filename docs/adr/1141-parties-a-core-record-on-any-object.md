# ADR 1141: Parties, a core record on any object

Status: accepted, 2026-12-03. Agreed with the owner in the interview "Trades, insurance and law:
what each must do first" (part B). Built by [stage 89](../stages/89-archetypes.md) step 5
(migration 1830). Related: [ADR 1140](1140-archetypes-shapes-an-object-spreads.md).

## Context

A record often has people on it in a role. Deals has `deals.participant` (decision maker,
champion). The trades brief needs an agency, a property manager, a landlord and a tenant on a job;
the insurance and law drafts need an assessor or a repairer on a claim and the other side on a
matter. These are read across objects: the person page lists what someone is on and as what, a
conflict search (law) looks across every record, and a party may one day see the record it is on.

## Decision

1. **Parties are a core record**, `core_party`: the record it is on (kind and id), a person or an
   organisation, a role, a note, and who added it. It is core for the reason notes, files and tasks
   are: one record read the same way everywhere, rather than a copy per pack to be joined.
2. **An object declares its roles**: `parties: { roles: [{ value, label }] }`. Only an object that
   declares it has parties; `party.add`, `party.remove` and `party.list` use that object's own read
   and update permissions and refuse an undeclared role.
3. **Deals' participants move onto it** by a pack data step, and `deals.participant` is retired.
4. **No customer reach yet.** Being a party gives no access to the record. Opening one to a party
   is a reviewed change (ADR 0402), made by the stage that needs it.

## Consequences

- The person page shows "On these records" across every object, and the record page its people.
- Erase, merge and the Trash carry parties with their person and their record.
- A law product's conflict check can search one table.

## Amendment, 2026-12-03: how the data step is built

Built by stage 89 step 5. "A pack data step" is a declaration, not code a pack runs:
`parties: { roles, movedFrom: { object, record, party, role, note? } }` on the object taking the
parties names its pack's retired object and which of its fields play each part. The reconciler,
at the upgrade that hides that object, moves its live records onto `core_party` in the same batch
(each keeping its id's time as `pty_<ulid>`, who made it and when), reports the count as a
`move_parties` change, so `cos ext check` is the dry run, and stops the plan if a record's role is
one the object does not declare. A later upgrade moves nothing; the retired object's records stay
hidden with it until its table is dropped. No data is copied by a migration (core migrations never
touch `x_*` tables).
