# ADR 2500: Doors go through one gatekeeper, and nothing can lock one

Status: accepted, 2026-12-26 (stage 190). Builds on
[ADR 2080](2080-alerts-to-the-businesss-own-app.md) (a gatekeeper only the host uses) and
[ADR 2291](2291-may-they-come-in-now.md).

## Context

A business with a lock company wants its doors to follow its own rules. Companies differ, none is chosen,
and a mistake here lets a stranger in or keeps somebody inside.

## Decision

1. **One gatekeeper, `gatekeeper-doors`,** a module of the connections process, with one interface: list
   the doors, put a person's entry, keep and drop a key, open a door, and what happened since. One lock
   company to a module. `DOORS_PROVIDER` names it, and the company's key is a setting of that process.
2. **Only the host uses it.** The host opens a queue of its own (`doors`). Every other caller, a person's
   own call included, is refused and not reviewed.
3. **There is no lock, close or shut.** An entry has an end and the door closes itself. A door that is only
   a way out can't be turned on and is never sent an entry, also when the company says so only later.
4. **A person says that people can always get out** before a door is turned on: who and when is kept
   (`core_linked_door.exit_by`, `exit_at`), and the database refuses a live door without it.
5. **The company is told no name.** A person is the host's id. A card's, fob's or code's number is sent to
   it, because the reader needs it, and is kept sealed with the connection.
6. **A made-up company** stands in: doors with a list and a clock of their own, a link that goes down and
   events that wait. It runs on localhost or with `DOORS_FAKE_SECRET`, and never on a live environment.

## Consequences

- Changing lock company means giving cards and codes out again: their numbers stay with the connection
  they were given on.
- What a real company can't do (keep a list on the controller, take times with an end) is a reason not to
  build a module for it.
- A host of many clients has no doors yet, as it has no alerts of its own.
