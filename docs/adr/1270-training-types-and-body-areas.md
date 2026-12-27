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

## Amendment, 2026-12-12: progressions and each person's level (stage 93 step 2)

The owner decided on 2026-12-12 to call a progression's rungs **levels**, not steps. Every word a
person reads says "level", and the new schema does too. The spec's `stepSet`, `stepMove` and
`steps` are built as `levelSet`, `levelMove` and `levels`; nothing shipped used "step".

1. **Three objects.** `programs.progression`: a name, a description and `ladder`, a document of
   2 to 12 levels in order, each a bank exercise with an optional label and the standard to move
   on. Every signed-in member reads it, as the bank. `programs.position`: one person's level on
   one progression, `unique` on person and progression, read by its person and changed only by
   the level operations. `programs.move`: every change of a position, from, to, by whom (a coach
   or the member), why (set, up, down) and when.
2. **A layout item that names a progression** (`kind: "progression"`): its label, the progression,
   the levels it covers (`from`, `to`) and the sets of each level that has its own. A person at a
   level with none does the nearest level below's. `programSave` names a progression by id or
   exact name, and a name not found or found twice is a problem, never guessed.
3. **Reads answer with the person's level.** `today`, `sessionGet` and `classToday` turn each
   progression item into the person's own level of it: the level's exercise and sets, and a
   `progression` field saying which, the level, whether it was set and whether it is outside the
   item's range. A person with no level set does the range's first. Read about no one (a coach's
   `classToday`, the screen on the wall), the item shows every level it covers, as an item with
   levels does. So the session blocks and the logging client read it unchanged.
4. **A logged set records the level.** `logAdd` logs a progression item at the person's level, or
   the level they say (`progressionLevel`), and the log keeps `progression` and `progressionLevel`.
5. **The level operations.** `progressionWrite` (staff, `programs:bank`). `levelSet` (staff,
   `programs:coach`): any level, a starting level included. `levelMove` (staff and customer): one
   up or one down. A member moves only their own, never before a coach has set a starting level,
   and moves down only to undo their own last move up. `levels`: a person's positions with their
   moves. `levelCounts` (staff): for the builder, a class program's people at each level (the
   people who logged on its class types' sessions) or a person's program's people, each with
   their level and when they reached it. Each change writes its move in the same call.
6. The coach role reads progressions and adds them as it adds to the bank, and reaches the
   positions and moves of the people it looks after.

## Note, 2026-12-25 (stage 147, [ADR 2070](2070-levels-and-skills-are-one-list.md))

Belts, swim levels and other levels a person moves up through are the `levels` pack's. A
progression stays what it is here: which exercise a person does today.

## Amendment, 2026-12-28: a level with more than one exercise

The owner decided on 2026-12-28 that a library progression's level can offer more than one option,
as a level typed into a class already could (ADR 0448).

1. **A level holds one to five bank exercises**, `together` (all of them, one then the next) or as
   `alternatives` (the person does one). In `ladder` the first stays `exercise`; the others, with
   the mode, are in an optional `more`. A level saved before has no `more` and reads as it did, so
   no data changes.
2. **A level is still one step.** A person's position, their moves and the standard to move up
   belong to the level, whichever of its exercises they do. A logged set keeps the exercise done,
   the progression and the level.
3. **Sets.** A progression item's level gives sets for all its exercises, and `exercises` gives one
   of them its own.
4. **Reads.** A person's own level comes back with all its exercises and a `mode` in `progression`;
   one of a set of alternatives done is that item done. A class is given each level as a typed one
   is. `levelSet`, `levelMove`, `levels` and `levelCounts` answer `exerciseIds` and `mode` beside
   `exerciseId`, the level's first exercise.
5. **The bank's count** of programs using an exercise covers every exercise of the levels a program
   names in a progression.
6. **Both kinds of ladder hold up to 12 levels.** A typed one held five, so a longer library
   progression could not be copied into a program.
