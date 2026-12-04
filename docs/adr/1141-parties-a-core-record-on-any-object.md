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

## Amendment, 2026-12-04 (stage 89 step 5, the build)

- **The pack data step is declared, not run by hand.** An object names a retired object of its
  own pack in `parties.carry: { from, record, person | organisation, role, note? }`. The upgrade
  that hides `from` (the reconciler's plan) carries its live records onto `core_party` in the same
  batch, once: a fresh install or a later release carries nothing. `extension.check`, the
  install's dry run, counts them first (`carry_parties`), and a record whose role the object does
  not declare refuses the upgrade, so every record survives. A carried party's id is `pty_`
  followed by its record's ULID. The retired object's rows stay hidden for the usual 30 days.
- **Granted by object.** `party.*` names the record's object in its input, so an extension's
  grant is decided as `record.*`'s is: `permissions.write` to add or remove, `read` to list.
- **The screens are their own item.** The record page's people and the person page's "On these
  records" were split out by the owner (issue #720, after a mockup round); until then Deals has no
  People tab on a deal and no Deals tab on a person.

