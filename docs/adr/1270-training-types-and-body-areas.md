# ADR 1270: Programs' training types and body areas, and the `differ` rule

Status: accepted, 2026-12-12 (stage 93 step 1).

Stage 93's spec names this "ADR 1190, Programs' second ADR". When step 1 was built, 1190 was
already taken (test databases), so this ADR is 1270. It amends
[ADR 0448](0448-programs-the-layout-assignments-and-the-log.md).

## Context

Stage 93 builds charts from what programs plan and what people log: how much of each kind of
training a program has, and which body areas it works. The bank could not say any of that.
`theme` is the gym's own grouping, and `bodyAreas` is an editable list of joints and regions
(shoulders, wrists, hips). The owner decided on ten fixed training types and five body areas
(stage 93 decisions 6, 7 and 15).

## Decision

1. **Fixed lists in the pack** (`packs/programs/training.ts`). The ten types are strength, power,
   muscle, muscularEndurance, conditioning, aerobicEndurance, skill, mobility, stability and
   recovery. The five body areas are push, pull, legs, core and fullBody. Neither list is
   `editableOptions`, so the keys are the same in every gym and the charts can compare across
   programs. Each type has its behaviour in one table (`TYPE_BEHAVIOUR`): what a new exercise is
   measured by, what an assessment of it records, the rest a new set gets, and where it charts.
   The bank's editor, the builder and the later charts all read that table.
2. **Labels are words.** `gym.programs.type.<key>` and `gym.programs.area.<key>` are in the
   pack's message file. `TRAINING_WORDS` repeats them, because the manifest's options need them
   and the host bundles only a pack's top-level files. A test checks the two are equal. A product
   may rename a label, but that changes no key.
3. **On an exercise:** `type` (one of the ten), `secondType` (optional) and `area` (one or two of
   the five). `bodyAreas` is renamed to `joints` ("Joints and regions") with `renamedFrom`, so
   its values move across unchanged. It is kept for filtering the bank and is never charted.
   Exercises from before have no type. The bank lists them under "No type", each with the type
   its theme suggests (handstands suggests skill; strength, mobility, skill and conditioning
   suggest themselves). A coach confirms each one with a press. Nothing is set silently.
4. **`differ`, a platform rule** (`ObjectSpec.differ`, pairs of fields): the host refuses a
   create or update that leaves both fields of a pair holding the same value, on every path,
   with `invalid_input` naming the second field. Programs declares `[["type", "secondType"]]`.
   A pack must not hook writes (ADR 0404), so the rule sits beside `requireOneOf`
   (`assertDiffer` in `operations/record.ts`), and `cos ext check` refuses a pair that names a
   missing field or names one field twice.
5. **`x.programs.exercisesUpsert { exercises[], dryRun? }`** (staff, `programs:bank`, which the
   coach role holds too; `bulk-write`). It matches each exercise by id, or by exact name with
   case, spaces and punctuation ignored. A name the bank has twice is reported as a problem, never
   guessed. Only the fields given change. A new exercise with no measure takes its type's
   measure. Each exercise is answered as made, changed, unchanged or problem. Run twice with the
   same input, the second run changes nothing. A coach's change to an existing exercise is still
   refused by the role's writes (ADR 1001).
6. **A new set's rest** comes from its exercise's type when the builder adds it (`newSet` takes
   the bank entry with its measure and type). With no type, a new set has no rest, as before.

## Consequences

- The charts (steps 6 to 11) read types and areas from records and this table only. "No type"
  stays a counted line until the bank is filled in.
- Body areas are capped at two by the upsert's input and by the bank's form. The host does not
  cap a multi-select's length; nothing else in the platform needed that rule yet.
- `differ` is general: any extension may declare it.
