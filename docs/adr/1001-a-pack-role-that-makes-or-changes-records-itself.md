# ADR 1001: A pack role that makes or changes records itself

Status: accepted, 2026-12-01 (stage 79 step 12; the owner's decision of 2026-11-30 that a coach
"builds programs for own clients" and adds to the exercise bank, class programs staying the
owner's, with the coordinator's reading of what a coach may change, recorded in the spec for the
owner to confirm). Builds on ADRs [0436](0436-pack-roles-and-the-door-role.md),
[0889](0889-a-pack-role-limited-to-the-people-its-holder-looks-after.md),
[0990](0990-a-pack-role-is-named-by-its-key.md) and
[1000](1000-places-and-presets-how-a-business-sees-the-admin.md).

## Context

A pack role (ADR 0436) calls its pack's tools and reads the records its role lists, and nothing
else: every record write it makes is a tool's. That kept a coach, a door account and a rostered
cleaner small, but the gym's coach builds programs for their clients. The builder is the same
screen an owner uses: a publishable record edited through the host's record operations (a working
copy saved with `record.update`, `record.publish`, `record.versions`, `record.restoreVersion`),
and the bank's exercises through `record.create` and `record.update`. Writing tools that copy
those operations for a coach would be a second builder (ADR 0405 refuses a workaround in pack
code), and opening the record operations to the role whole would let a coach change class
programs, other coaches' programs and the bank.

What the owner decided, read for the rules: a coach makes client programs, never a class or a
course one; changes, publishes and assigns only a client program they made or that a client they
look after has; another coach's client program is not theirs to change (nor, here, to see); and
they add exercises to the bank without changing or removing any.

## Decision

**A role may declare the records it makes or changes itself** (`RoleSpec.writes`), by object of its
own pack:

- `where`: values every record it makes or changes must hold, by select field (`{ kind: ["client"]
  }`);
- `create`: it may make new records holding them;
- `change`: which existing records it may change, publish and restore: `made`, those its holder
  made (`created_by`), and `through`, those a live record of another of its pack's objects points
  at (`{ object: "programs.assignment", field: "program" }`) while that record is about a Person
  its holder looks after (the object must be in the role's `looksAfter`, ADR 0889).

It never deletes, archives or trashes a record, and never writes in a batch or an import.

**The host holds it** (`packages/core/src/pack-role-writes.ts`), on every call the account makes
and every call of a tool run it started, as it holds today's, the looked-after People's and the
`mine` limits:

- the pipeline lets a role with `writes` reach `record.create`, `record.update`, `record.publish`,
  `record.restoreVersion` and `record.versions` on those objects (`PACK_ROLE_WRITES`), a create
  only where `create` is declared and a change only where `change` is;
- `record.create`: the new record's `where` fields must hold one of their values (forbidden,
  `rule: "role_writes"`);
- `record.update`, `record.publish`, `record.restoreVersion`: the stored record must be one it may
  change, else not found; an update setting a `where` field to another value is refused;
- reads of the object (`record.get`, `record.versions`, `record.version`, and `record.list` by a
  predicate in its own query), when the role does not read the object whole: only the records it
  may change; any other operation naming the object is refused.

**A screen asks what the person may do** (`access.mine`, a core read every pack role reaches):
which of the named pack tools they may call, and per object whether they may add a record and
which of the given records they may change and publish, decided by the pipeline's own checks. The
builder offers starting, drafting, importing and publishing as it says; the bank offers adding and
editing as it says. A screen that `writes` an object is opened to someone who may change its
records or add one.

**Programs' coach part** declares it: `programs.program` with `where: { kind: ["client"] }`,
`create`, and `change: { made, through: programs.assignment.program }`; `programs.exercise` with
`create` only, and the bank in its `read`. Its `programs:assign` permission opens `assign`, whose
writes the looked-after limit holds: a new assignment and its sessions (`record.createMany`, now
held one record at a time) must be about a client the coach looks after, and the client's name it
reads (`person.get`, inside the tool run only) must be one too. The builder's people picker is
`person.find` for everyone.

## Why

- It is the host's record operations, held by a limit, not a second builder in pack code: one
  builder for the owner and the coach, every rule in the host.
- The limit is general: any pack's role may say which of its objects it writes, under which values
  and to which records, in the shape the other limits already take. A later manager or front-desk
  role writes the same way.
- Reading a written object only as far as it may change it keeps another coach's client programs
  out of a coach's sight, which is the strict reading of "builds programs for own clients"; the
  owner may loosen it to read-only by adding the object to the role's `read`.

## Consequences

- A pack role holding `writes` reaches the record writes on those objects; the roles file and a
  role client generated from it carry them (`cos client generate`).
- `access.mine` is the way a screen avoids offering what the host would refuse (UI rule U3); a
  screen must not decide it itself.
- The looked-after limit now checks `record.createMany` item by item and passes `record.publish`,
  `record.restoreVersion`, `record.versions` and `record.version` on objects it is not about (ADR
  0889's fail-closed list grew, each named).

## Amendment, 2026-12-01 (the owner's decision on a coach's programs)
- **The owner overruled the strict reading**: a coach may read and change *any* client program,
  the client programs being shared templates ("any client program, treat them as shared
  templates"). Class and course programs stay invisible and refused; assigning only to the People
  a coach looks after, and adding to the bank without changing it, are unchanged.
- **The contract says so with `change: { any: true }`**: every record holding `where` may be
  changed, published and restored, and is read as such where the role does not read the object
  whole. Programs' coach part declares `programs.program` with `where: { kind: ["client"] }`,
  `create` and `change: { any: true }`; `made` and `through` remain for a role that needs them.
- Tested in `apps/runner/test/programs-coach.test.ts`: another coach's client program is now read
  and changed; a class program is still not found.

## Note, 2026-12-01: any coach reaches any client's sessions (decided, not built)
- The owner, agreeing stage 83: "any coach can always see any client's sessions". Once
  [stage 83](../stages/83-live-session-tv-and-app.md) step 2 is built
  ([ADR 1030](1030-live-updates-screens-and-the-live-session.md), decision 6), the coach role reads
  `programs.session` and `programs.log` whole, not only for the people it looks after, and may
  change a session's plan (`x.programs.sessionChange`) and log sets for any client. It is the same
  reading as `change: { any: true }` on client programs above.
- Unchanged: class and course programs stay invisible and refused; `assign` still writes only for
  the people a coach looks after; the bank is added to, never changed.

## Note, 2026-12-01: any coach assigns a program to any client (decided, not built)
- The owner, asked "should any coach be able to assign a program to any client, not only those
  they look after?", answered "yes". So, in the gym product, the coach role may assign a client
  program to any client. This replaces "`assign` still writes only for the people a coach looks
  after" in the note above and "must be about a client the coach looks after" under Decision.
- "My clients" stays the list of the people a coach looks after (an active assignment naming them
  `coach`): a convenience list, not a limit. Assigning does not make a coach look after a client;
  who a client's coach is stays a person's choice (`personApproves`, ADR 0889).
- Built with [stage 83](../stages/83-live-session-tv-and-app.md) step 2 (decision 12): the role's
  looks-after limit no longer holds on what `x.programs.assign` writes and reads in one call (the
  new assignment, its sessions, the part-made assignment it finishes, the client's name through
  `person.get`). A coach then reads the assignments they made (`assignedBy`), as well as those
  about the people they look after (decided by the coordinator, shown to the owner without
  objection, 2026-12-01). Nothing else is widened: other assignments stay out of a coach's sight;
  class and course programs stay invisible and refused; the bank is added to, never changed.
