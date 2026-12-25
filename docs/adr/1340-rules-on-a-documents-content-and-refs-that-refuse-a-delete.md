# ADR 1340: Rules on a document's content, and refs that refuse a delete

Status: accepted, 2026-12-22 (the owner's decisions of 22 December on stage 100's issues #907 and
#908: "Yes, do it" to both host rules, and "Agree" to the phase's replacement and restore).
Extends [ADR 0445](0445-the-document-field.md) (the document field) under
[ADR 0404](0404-behaviours-are-the-vocabulary.md) (behaviours are the vocabulary). Amends stage 100's
"Rules settled after the first review" and "Open issues" ([spec](../stages/100-class-program-builder.md)).

## Context

A program's layout is one document field (ADR 0448). Three rules about it lived only in the
Programs pack's tools and screens:

1. **A class program has no weekday and no load** (ADRs 1290 and 1300, issue #907). `programSave`,
   `programCopy`, `classNext` and the class draft refused or left them out, but `record.create`,
   `record.update`, `record.restoreVersion` and `record.publish`, called by a screen, MCP or the
   assistant, were not checked.
2. **Publish refuses an empty block** (stage 100). The two builders checked it before calling
   `record.publish`; a publish made any other way was not.
3. **A phase a program uses is not deleted without a replacement** (ADR 1300 decision 47, issue
   #908). `phaseDelete` put the replacement into every working copy before the person's own call
   deleted the phase, but a plain `record.delete` skipped it. A published version that named the
   deleted phase could not be restored afterwards: the host's ref check (ADR 0445) refused the
   missing phase.

AGENTS.md and ADR 0405: a rule lives in the host, a new behaviour is platform work, and a pack
composes behaviours and never hooks a write. The schema language (ADR 0445) checks a document's
shape, but not by another field of the record (the program's kind), not only at publish, and not
across records on delete.

## Decision

### 1. `rules` on a document field

A `document` field may declare `rules`: up to 20 checks of its content that the host runs itself.
No pack code runs in the write path.

```ts
layout: {
  type: "document",
  schema: LAYOUT_SCHEMA,
  rules: [
    { key: "classNoWeekday", at: "session", absent: "day", when: { field: "kind", in: ["class"] },
      on: "write", message: "A class program's sessions are numbered 1, 2, 3, with no weekday" },
    { key: "classNoLoad", at: "set", absent: "load", when: { field: "kind", in: ["class"] },
      on: "write", message: "A class program carries no weights: use % of best or RPE" },
    { key: "noEmptyBlock", at: "block", notEmpty: "items", on: "publish",
      message: "A block holds at least one exercise before it is published" },
  ],
}
```

- **`at`** names one of the schema's `defs` (or `root`). The rule applies to every value of that
  definition wherever it is in the document: a set under a warm-up, an item, a level or a
  progression's level is one `set`. A rule names the thing once, and still holds when the schema
  later puts a set somewhere new.
- **One check per rule:** `absent: "<key>"` (the key is not there), or `notEmpty: "<key>"` (a list
  key with at least one entry). These two are all the rules need today. Another kind of check is
  platform work, added here.
- **`when`** (optional) is a `select` field of the same record and the values for which the rule
  holds, in the form a `public` condition takes (`{ field, in }`). Left out, the rule always holds.
- **`on: "write"`** is checked on `record.create` (and `createMany` and the import, which share its
  code), and on every `record.update` that writes the document or the `when` field (so turning a
  client program with loads into a class program is refused too). `record.restoreVersion` is an
  update, so a restore that would break a write rule is refused. A write rule is also checked at
  publish.
- **`on: "publish"`** is checked only by `record.publish` and `record.schedulePublish`, against the
  working copy being published. Editing is never refused by it: an empty block may be saved while it
  is being written. A scheduled publish is checked when it is scheduled, since what goes live then
  is that snapshot. `record.publishDue` publishes the snapshot without a second check.
- **The contract** (`cos ext check`) refuses a rule whose `at` is not a definition, whose key is
  not a key of that definition (of at least one variant, for a union), whose `notEmpty` key is not a
  list, whose `when` names something other than a `select` field of the object or a value it does
  not have, or whose `key` is not camelCase or is used twice on the field.

**The refusal** is the usual `invalid_input` (`ValidationError`), named and placed:

- the message is the first fault, as a document fault reads today: `layout.weeks.0.sessions.1.day:
  A class program's sessions are numbered 1, 2, 3, with no weekday`;
- `details` is `{ reason: "document_rule", field, rule, path, faults }`, where `faults` lists up to
  20 faults, each `{ rule, path, message }`, so a caller can name every one at once.

**Records that already break a rule** are left as they are. Installing a rule scans nothing. A live
record is next checked when the document or its `when` field is written, or when it is published.
Published versions are never rewritten and are read as they were. Restoring an old version that
breaks a write rule is refused, naming the fault; the person removes it in the working copy
instead. Class versions from before sessions were numbered (ADR 1290) carry weekdays, so restoring
one is refused from now on.

**The cost** is one walk of the document in memory per write that touches it. Validation already
walks it once. The rule reads nothing from the database: the `when` field comes from the values the
write already holds (on update, the record as loaded, merged with the write). Publish adds one walk
per document field with rules.

**The pack keeps its own early checks.** A tool's calls are separate operations, not one
transaction (ADR 0404), so a tool that makes a program and then its sessions still checks first,
so that it never leaves half its work done. `programSave`'s dry run also reports every fault
without writing. The pack's `classProblems` must agree with the declaration; a pack test holds the
two together.

### 2. `refuseDelete` on a ref, and `replacedBy` on the object it names

- **A `ref` node may declare `refuseDelete: true`.** While the working copy of any live record (not
  in the Trash) names a record by that ref, `record.delete` of the named record is refused.
  Published versions do not hold it: they are covered by `replacedBy`, below.
- **The refusal** is `invalid_input` with `details` `{ reason: "in_use", usedBy: [{ object, id,
  title }] }`. Its message names the records that use it, by title, for the records the caller may
  read. The others are counted, not named.
- **An object may declare `replacedBy: "<field>"`**: a relation of the object to itself that names
  the record taking a deleted one's place. The field is the object's own: it is set by an ordinary
  write before the delete, by whoever replaces the record (Programs' `phaseDelete`), and stays on
  the record in the Trash.
- **`record.restoreVersion` maps a ref to a deleted record to its replacement.** For each ref in
  the restored content whose record is not live and whose object declares `replacedBy`, the host
  follows the replacements (at most 10 hops) to a live record and writes that one instead. The
  result lists each change in `replaced` (`{ field, path, from, to }`). With no live replacement, the
  restore is refused as before, naming the path. Other writes are not mapped: a create or update
  that names a deleted record is refused, as a relation's is.
- **The cost.** Only a delete of an object that some ref with `refuseDelete` names pays anything.
  It makes one read per such object and field: the live rows whose document text holds the id,
  confirmed in memory against the schema's refs. That read scans the table, which is cheap at the
  size of a gym's programs. A restore makes one read per object only when a ref is missing.

Programs declares `refuseDelete` on the layout's `phases[].phase` and `replacedBy: "replacedBy"` on
`programs.phase`. `phaseDelete` now also writes the replacement onto the phase it names.

**Two consequences for Programs, on record** (not choices: they follow from the rules above):

- A class program that already holds a weekday or a load cannot have its layout written, or be
  published, until every weekday and load in it is gone, in one write. Its other fields can still be
  changed. `x.programs.classMove`, which numbers an old weekday program's sessions, is refused while
  any load is left; its dry run lists them.
- A class program's version from before ADR 1290 (sessions dated by weekday) cannot be restored:
  the restore is a write, and the weekday rule refuses it.

## Alternatives rejected

- **A hook in pack code before a write.** ADRs 0100 and 0404 rule it out: it cannot be dry-run, it
  costs code execution on every write, and it does not hold for every actor.
- **Paths with wildcards** (`weeks.*.sessions.*.blocks.*.items.*.exercises.*.sets.*.load`). A load
  sits in five places in the layout, and each new place would need another path. A definition is
  named once.
- **The rule inside the schema node** (`load: { ..., absentWhen }`). The layout's definitions are
  shared with the library item's content and the warm-up, whose objects have their own `kind` with
  another meaning. The condition is about the record, so it belongs with the field.
- **One schema per kind**, chosen by `kind`. That would mean two copies of a 600-line schema, and
  the view's declared paths read one schema.
- **`min: 1` on a block's items.** That refuses every save of a block still being written, which
  the owner allowed.
- **A general expression language** (JSONLogic, CEL). It is harder to check at install and to
  explain in a refusal, and the two checks cover the rules there are.
- **An index of every document's refs**, a side table kept on each write. It is exact and indexed,
  but it puts a write per ref on every document write, and needs a migration, to speed up a delete
  that is rare. Revisit if a guarded object's documents grow large.
- **The host rewriting working copies at delete**, choosing the replacement itself. The person
  chooses the replacement (ADR 1300 decision 47).
- **Mapping a deleted record's ref on every write.** That would also mend `classNext` and
  `programCopy` copying from a version that names a deleted phase, but it would silently rewrite
  what a caller wrote. Restore only, as the owner decided; widening it is his call.

## Consequences

- The class builder's and the program editor's own Publish check stays, for its message in place.
  Its rule now also holds for every other caller.
- A record put back from the Trash (`record.restore`) whose document names a record deleted
  meanwhile is not checked: relations are not checked on restore either.
- A program written to name a phase between the delete's read and its commit is not refused. The
  write's own ref check refuses a phase already in the Trash, so only two calls in the same instant
  can race.
- A version still current that names a deleted phase is read as published. How a member's screen
  shows that phase's name is unchanged by this ADR.
- A phase purged from the Trash after 30 days loses its replacement with it. A restore that names
  it is then refused as before.

## Proof

`apps/runner/test/document-rules.test.ts`, on the real host: each rule is refused on
`record.create`, `record.update`, `record.publish`, `record.schedulePublish`, a restore and through
the pack's tools. An empty block is saved and refused only at publish, and a client program keeps
its weekdays and loads. A phase in use is refused on delete, naming its programs. With a
replacement it is deleted, and a restore of a version naming it writes the replacement.
`packages/sdk/test/document-rules.test.ts` holds the contract's checks and the walk.

## Amended 2026-12-22: published versions in use hold the delete too (#908, the owner)

The owner: "also refuse it when a published program still uses that phase." "Published versions do
not hold it" (section 2) no longer holds for the versions still in use:

- **A live record's current published version** holds it, as its working copy does.
- **A version a live record still runs** holds it. A publishable object says which records run its
  versions with **`publishable.pinnedBy: { object, field, version, live: { field, in } }`**: a
  record of `object` (the same extension's) that points to it through the relation `field`, names
  the version in the number field `version`, and whose select `live.field` is one of `live.in`.
- **Every other version is history** and holds nothing: one a later version replaced and nothing
  live runs. `replacedBy` still maps it on restore.

Programs declares `pinnedBy: { object: "assignment", field: "program", version: "programVersion",
live: { field: "state", in: ["generating", "active"] } }`. That covers a class's running program,
one queued to start (an active assignment whose start week is ahead) and a person's program. An
ended or cancelled assignment, and a queue entry taken back (`classUnqueue`), hold nothing.

The refusal is the same: `in_use`, naming the programs by title. A program counts once, whether its
working copy, its current version or a version an assignment runs names the phase. To delete a
phase whose programs are published, the person replaces it (`phaseDelete`), publishes each program
again, and waits for any assignment still running an older version to end, or takes it out of the
queue.

The cost: one more read per guarded field of a publishable object, the versions whose text holds
the id, joined to the live record and, through `pinnedBy`, to the live records that run them.
`apps/runner/test/document-rules.test.ts` holds the proof: a current version, a queued class's
version and a person's running version each refuse the delete, and history does not.

## Amended 2026-12-23: after the class builder's review

- **Asked before any write.** `record.usedBy { object, id }` (staff, `records:read`) answers the
  live records that hold one out of the Trash and where: `working`, `current` or `running`. The
  delete's guard and this read are one function. `phaseDelete` asks it first: when a published
  version in use names the phase it refuses, writing nothing, with reason `published`, the
  programs to change and publish again (`publishAgain`) and those whose classes or people run an
  earlier version (`running`). The phase editor says so in its own words. Before, the tool
  rewrote every working copy and the person's delete was then refused.
- **Back from the Trash.** `record.restore` of a record whose document names, by a `refuseDelete`
  ref, a record put in the Trash meanwhile writes the replacement in, as a restored version does,
  and with no replacement is refused naming the path. Before, the record came back naming a phase
  in the Trash, and every later save of it was refused.
- **Not changed: nothing holds the delete at commit.** A save naming the phase and its delete in
  the same instant can both pass (Consequences, above). A guard in the delete's batch needs a new
  kind of `core_write_guard` (a migration) and its words; left for an issue. A scheduled publish
  whose snapshot names a phase deleted before it goes live is not mapped either.

## Amended 2026-12-23: back from the Trash, after the second review

- **Only what refuses a delete holds a restore.** `record.restore` checks, of a record's
  documents, only the refs that declare `refuseDelete`: one to a record that holds no delete (an
  exercise put in the Trash while the program was there) no longer keeps the record in the
  Trash, as a relation does not.
- **A current published version naming a record in the Trash refuses the restore.** A program in
  the Trash holds nothing, so its phase can be deleted meanwhile. Its current published version is
  never rewritten, and a live record's current version holds what it names (amended 2026-12-22),
  so the restore does not bring that version back live naming a phase in the Trash: it is refused
  with reason `published_names_trashed`, naming the records (`inTrash`), until they are restored
  first. Publishing again by itself was the other way: rejected, since it would change what
  members see without anyone choosing it. A record purged from the Trash cannot come back, so a
  version naming one does not hold the restore and is read as published, as before.
- **Not changed.** A version that a class or person still runs, of a program in the Trash, does
  not hold its phase's delete: the guard reads the versions of live programs only.

## Amended 2026-12-25 (stage 157, ADR 2170)

A record that something needs first (a level or a skill, `needed`) is held out of the Trash as a ref with
`refuseDelete` holds one, with the same refusal: by a class type, a one to one, a plan, a pass type, or a
location's door. A set is held by what needs one of its levels or skills.
