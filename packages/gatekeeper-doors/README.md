# @composable-os/gatekeeper-doors

The doors gatekeeper's provider code, stage 190
([ADR 2500](../../docs/adr/2500-doors-through-one-gatekeeper.md)): the business's own doors, through
the lock company it has, with **the business's own** key. It is a module of the connections process
(`apps/runner/src/connections/modules/doors.ts`), never a Worker.

- **Only the host uses it**, on a queue of its own (`doors`): its minute step, and the operations a
  person presses. Every other caller (an extension, an automation, the assistant, MCP, Code Mode) is
  refused, not reviewed. An AI can never open a door.
- **There is no way to lock a door.** Whoever is inside can always leave: that is the lock's job, with
  no power and no internet. A door that is only a way out is never given an entry.
- **The company is told no name**: a person is an id. The number of a card, a fob or a code is kept
  sealed with the connection, and nowhere else.
- **A door goes on by its own list** when it can't be reached. Each time a person may come in has an
  end, so a door that hears nothing closes by itself.

## Companies

`DOORS_PROVIDER` names one of `DOORS_PROVIDERS` ([`src/provider.ts`](src/provider.ts)):

| Name | What it is |
| --- | --- |
| `fake` | Development and tests: a made-up company with four doors, a clock a test moves, a link it takes down, and events a door keeps until it is back. |

There is no real one yet. The first is picked by what the first businesses have on the wall, and is one
more module here that implements `DoorsProvider`. The fake runs on localhost, or where
`DOORS_FAKE_SECRET` is set.

## Resource and session

One resource, **The doors**, `doors://site` (binding name `DOORS`, session type `DoorsSession`,
[`src/types.d.ts`](src/types.d.ts)): `doors`, `keepKey`, `dropKey`, `put`, `open` and `events`.
