---
title: "Parties"
description: "People and organisations on a record in a role its object declares, one core record read the same way on every object."
sidebar:
  label: "Overview"
  order: 0
editUrl: false
---

People and organisations on a record in a role its object declares, one core record read the same way on every object.


## What it is for

A record often has people on it besides its customer: a deal's decision maker and champion, a
job's agency, property manager, landlord and tenant. Parties hold them once for the whole
platform, as notes, files and tasks are held, so anything that reads across objects (what a
person is on, and as what) reads one table instead of a copy in every pack.

Being a party gives no access to the record: a tenant on a job cannot see the job because of it.

## Concepts

- **Party**: a person or an organisation on one record, in one role, with an optional note and who
  added it (`core_party`, migration 1830).
- **Roles**: what an object declares a party can be on its records,
  `parties: { roles: [{ value, label }] }`. Only an object that declares roles has parties.
  `schema.objects` lists them. The words are the object's label for each role.
- **Carry**: a pack's data step. An object can name a retired object of its own pack whose records
  become its parties (`parties.carry`), once, as the upgrade that retires it is applied. Deals
  carried its old `deals.participant` records this way.

## How the pieces fit

- `party.add` puts a person or an organisation on a record in a role. It needs the same rights as
  changing the record (`records:write`, and the record visible to the caller), and refuses a role
  the object does not declare, an object with no roles, and the same person or organisation twice
  in one role.
- `party.remove` takes one off, with the same rights.
- `party.list` reads a record's parties in the order they were added, or everything one person or
  organisation is on across every object, only on records the caller may read.
- An extension calls them through `ops` like `record.*`: granted by the object it names
  (`permissions.write` for adding and removing, `permissions.read` for listing a record's).
- A merge moves the merged person's or organisation's parties to the one kept, once per role on
  each record. An erase removes the erased person's parties, the parties on records it deletes,
  and the note of any other party that names them.
- The Trash keeps parties: a person or a record in the Trash keeps theirs, unseen until it is
  restored, and a person or organisation purged for good takes theirs with them.
- A carry is part of the upgrade's plan: `extension.check` counts the records it will carry, and
  the install carries them in the same batch that hides the retired object. A record whose role
  the object does not declare stops the upgrade, so every record survives.

## Main flows

1. A pack declares roles on an object: Jobs declares agency, property manager, landlord and tenant
   on a job; Deals declares decision maker, champion, influencer, user and other on a deal.
2. Someone puts a person on a record with `party.add`; Leads' convert puts the lead's person on the
   new deal as Other.
3. `party.list` reads who is on a record, or what a person is on.

## What is built

The `core_party` record, the roles on an object, `party.add`, `party.remove` and `party.list`,
erase, merge and the Trash, and the carry, with Deals' participants carried and Jobs' four roles
declared. Not built yet: the record page's people and the person page's "On these records"
(issue #720).


## Reference

Generated from the code:

- [Operations](/capabilities/parties/operations/)
- [Permissions](/capabilities/parties/permissions/)
- [Behaviours](/capabilities/parties/behaviours/)
- [Screens](/capabilities/parties/screens/)
- [Decisions](/capabilities/parties/decisions/)

The specification is stage 89's, [89-archetypes.md](https://github.com/timoconnellaus/composable-os/blob/main/docs/stages/89-archetypes.md).

This page is [parties/docs/overview.md](https://github.com/timoconnellaus/composable-os/blob/main/packages/core/src/parties/docs/overview.md), written by hand beside the code.
