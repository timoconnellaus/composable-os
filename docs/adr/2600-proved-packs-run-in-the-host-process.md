# ADR 2600: Proved packs run in the host process

Status: accepted, 2026-12-25 (issue #1326; the owner asked for it on 2026-12-25). Built for one
pack, Deals, behind a setting that is off by default. Amends, by dated notes, ADRs
[0025](0025-extension-authority-and-runtime.md) (no static fast path) and
[1315](1315-pack-and-extension-code-in-lambda-as-built.md) (points 2, 6 and 9).
[ADR 2601](2601-several-saves-as-one-unit.md) is what it makes possible.

## Context

Every pack's tools and automations run in the client's sandbox function, as code a customer or
their AI wrote does. Each call a tool makes goes back to the host through the door as an operation
and a transaction of its own. So a pack's tool cannot save several things together: if the third
save fails, the first two stay. Packs work around it with claims, and with tidying up after a
failure. It also puts a Lambda call and a network round trip per operation in front of code that is
reviewed, tested and released with the host.

The sandbox is there for code nobody here has read. Packs are not that code. They are in this
repository, go through the same reviews and the same release as the host, and a release is what a
deployment trusts already.

## Decision

1. **Trusted means compiled into the release.** Nothing else is: not who wrote it, not a flag on
   its record. The runner's bundle carries each proved pack as a module, and that module is what
   runs. Source is never read out of a database and run in the host.
2. **A pack runs in the host only when all of these hold,** and in the sandbox otherwise:
   - the deployment names it in `COS_IN_HOST_PACKS`, a comma-separated list, empty by default. It
     is an environment setting for the whole deployment. No screen, operation or AI changes it;
   - the release lists it as proved (`apps/runner/scripts/in-host-packs.mjs`), which is a reviewed
     change per pack. A name that is not on the list is warned about at start and runs in the
     sandbox;
   - it is installed as shipped;
   - the installed version's source hash is the hash of the release's own source.
   So a pack an admin ejected or edited, an organisation's own extension, one written in the app, an
   automation being drafted, and a pack still on an earlier release's version run in the sandbox.
   Code Mode scripts and saved producers always do.
3. **What a run may do does not change.** The executor makes the same `RunHost` it makes for the
   sandbox: the principal `extension:<id>`, the modules the manifest declares, the permission checks,
   approvals, audit, run history, the time limit and quarantine are the same code. Only the way the
   pack's function is called differs. Values cross as copies made through JSON, with the door's
   size limit, so a pack cannot hold on to or change an object of the host's.
4. **Clients stay apart by the run's own host object.** A run in the host is given one `RunHost`,
   bound to its client's environment and database handle, and it is the only way out it has. The
   process now holds one copy of the pack for every client of a fleet, so state kept in the pack's
   module would be shared between them. `pnpm lint` refuses it for every pack
   (`scripts/check-module-state.mjs`), and a test runs two clients' calls side by side.
5. **The build refuses code that reaches past what the sandbox gave it.** For each proved pack the
   runner's build reads the source and fails on a global that is not plain computation (`process`,
   `fetch`, timers, `globalThis`), on a change to a built-in or to the SDK the pack now shares with
   the host (its `z` and zod's settings included), on a dynamic import, and on a file or module from
   outside the pack other than the SDK. It reads names and does not follow values, so it keeps
   honest code honest and is not a wall: code written to get past it would. The review is what
   stands there, as it does for the host's own code.
6. **Checks and builds stay where they are.** Reading a manifest, building and type checking still
   run in the sandbox for every pack, so the sandbox copy is always ready and switching back is
   removing the name and restarting the processes. No data changes either way.
7. **A pack is proved when** its own suites pass both ways in CI (`apps/runner/scripts/test.mjs`
   runs them a second time in the host), and it has had a security review by someone who wrote none
   of it.

## What is lost without the wall

- **An endless loop cannot be stopped.** The time limit ends a run that is waiting, and refuses
  every call it makes afterwards. Code that never waits holds the process, and with it every client
  on that process, until the process is restarted. The sandbox killed it.
- **Memory is the host's.** A pack that uses too much can take the process down.
- **One client's busy pack can slow the others.** The sandbox gave each client a function of its
  own, and refused runs past Lambda's limit on runs at once. In the host every client's runs share
  one process and its one thread, and nothing here limits how many run together.
- **A run is not a new process.** Nothing one run leaves behind is cleared. The module state check
  and the build's check are what prevent it.
- **A flaw in a pack, or in a library it brings in, is now a flaw in the host.** The network and
  the credentials are out of a pack's reach by its review and not by where it runs.
- A failure a pack leaves unhandled is logged with the pack's name and does not end the process, as
  a rejection anywhere else in the host still does.
- Run history has no sandbox start time or memory for these runs.
- In the sandbox a pack's date and word helpers had the platform's own words. In the host they have
  the running product's.

## Consequences

- No deployment changes with this release. Each switches a pack over by naming it.
- A pack's code is not written differently, and no shared rule moves out of core: what two packs
  need is still a behaviour ([ADR 0404](0404-behaviours-are-the-vocabulary.md)).
- Proving the other packs is a change of one line each and their suites run both ways. A pack whose
  server code uses something the build refuses is changed first.
- The sandbox stays, for runtime extensions, Code Mode, builds and every pack not named.

## Rejected

- **All packs at once.** The setting and the list let one be proved and put back alone.
- **A thread or `vm` context in the host.** Neither is a security boundary, and a thread would put
  back the copying and the round trips without the shared transaction ADR 2601 needs.
- **Trusting the record's `source` alone.** The record says how a pack was installed, not that its
  code is what this release was reviewed with. The hash does.

## Amendment (2026-12-26): Leads

The release lists a second pack as proved, Leads. Its files needed no change to pass the build's
check, and its runner tests (tools, both automations, parties) pass in the sandbox and in the host.
Its `convert` tool still saves in separate operations and finishes when it is run again; it does not
use a unit ([ADR 2601](2601-several-saves-as-one-unit.md)), so it runs the same in both places.

## Amendment (2026-12-27): more packs

These are proved too. Each pack's runner tests pass in the sandbox and in the host, and none uses a
unit. Only Knowledge's own code changed: how it reads a heading, a bullet or a step in notes took over
a second on a line made to be slow, which in the host would hold up every client. A client on an
earlier version of Knowledge runs it in the sandbox until it is updated.

- Lifecycle: its one automation.
- Knowledge: its tools, the public's help pages and the review reminder.
- Feedback: its tools, on a test environment and refused on a live one.
- Forms: its tools for staff, members and visitors, and both automations; the low rating message gets its
  first runner test.
- Offers: its tools and the approvals they wait for.
