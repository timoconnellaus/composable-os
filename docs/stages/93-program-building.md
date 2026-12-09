# Stage 93: Program building

Read first: [`AGENTS.md`](../../AGENTS.md), [`CONTEXT.md`](../../CONTEXT.md), stage
[41](41-programs.md) (Programs) and [83](83-live-session-tv-and-app.md) (the live session and the
TV), ADRs [0448](../adr/0448-programs-the-layout-assignments-and-the-log.md) (Programs: the layout,
assignments and the log, with its amendments), [0445](../adr/0445-the-document-field.md) (the
document field), [0446](../adr/0446-publishable-without-its-public-half.md) (versions),
[0447](../adr/0447-the-signed-in-scope.md) (the signed-in scope),
[0889](../adr/0889-a-pack-role-limited-to-the-people-its-holder-looks-after.md) and
[1001](../adr/1001-a-pack-role-that-makes-or-changes-records-itself.md) (the coach role),
[0402](../adr/0402-staff-and-customers.md) (audiences), [0404](../adr/0404-behaviours-are-the-vocabulary.md)
(rules live in the host), [1032](../adr/1032-screens-as-built.md) (screens); the screens documents
[`ui-rules.md`](../ui-rules.md), [`screen-standards.md`](../screen-standards.md) and
[`screen-patterns.md`](../screen-patterns.md); the skills `write-extension` and
`add-automations-tools-dashboards`; code: `packs/programs` (`index.ts`, `tools.ts`, `layout.ts`,
`dashboards.ts`, `blocks/programs-builder`, `blocks/programs-bank`). The mockups the owner reviewed
are in `.kim/mockups/program-building-*.html` (A to H below).

Status: **spec proposed (2026-12-09)**, from the owner's interview of that day. Not yet agreed: build
nothing until it says "spec agreed". It waits on the pull request that removes the program text
form (branch `programs-no-text`) and, for the TV, on stage 83 step 5 (PR #852).

## Goal

A coach builds a program and sees what it does before anyone trains on it: how hard each week is,
which phase each week is in, the steps it plans towards its goals, what kinds of training and which
body areas it covers against what the gym intends, and where the gym's programs, together, leave
gaps. People work through progressions (tuck, advanced tuck, straddle, full) each at their own step,
and assessments inside ordinary sessions record where each person is. A coach sees one member's
training against their goals, and the gym's coaches against what members ask for. Every chart is
worked out from the programs, the logs, the results and the goals; nobody types a number into one.
Members see only their own step and their own results.

## What exists today (from the code, `main` at 2026-12-09)

- **The bank.** `programs.exercise` has a name, a video, cues, `theme` (editable: mobility,
  strength, handstands, skill, conditioning), `level`, `equipment`, `bodyAreas` (editable:
  shoulders, wrists, spine, hips, legs, core, upper body), `measure` (weight and reps, reps, time,
  hold) and easier and harder versions. Nothing says what kind of training an exercise is.
- **The layout** (`layout.ts`, one document per program, ADR 0445): weeks, sessions, blocks, items.
  An item is for everyone (`kind: "all"`) or has up to five levels (`kind: "levels"`); each names
  bank exercises with typed sets (reps, time, hold; load in kilograms, tempo, rest). A set's load is
  absolute: there is no "% of 1RM". A program has no phases and no goals.
- **A session is a copy** of its slice of the published layout (`SESSION_PLAN_SCHEMA`), made by
  `x.programs.assign`. The log (`programs.log`) is one row per set and person, with the exercise as
  a relation, target and actual, effort and who recorded it.
- **No progressions, assessments, results, goals or training types.** Stage 41 put assessments and
  testing protocols out of scope; this stage brings them in.
- **Programs go in as text today** (`x.programs.importText`, `x.programs.draft`, the builder's
  text form, `cos programs import` reading the shorthand). The owner decided programs are data with
  no text form; a separate pull request (branch `programs-no-text`) removes the text form. This spec
  assumes it has landed: programs go in through operations, over MCP or the builder.
- **Charts.** The Training dashboard (`dashboards.ts`) is read-only SQL over the `rec_*` views. A
  dashboard widget is `kpi`, `bar`, `line`, `donut`, `funnel`, `table`, `leaderboard` or
  `markdown`: no radar, no grid, no ladder. And what a program plans (sets per type per week) is
  inside its layout document, not in rows a view can sum. So the program charts are worked out by
  read operations in the host and drawn by blocks, not declared as dashboards.
- **The TV.** Stage 83 step 4 built screens in core; step 5 (PR #852, open) adds the Signage pack
  and the screen views, among them Programs' class view.

## Decided by the owner (2026-12-09)

1. **Programs are data.** There is no text form; programs go in through the Programs operations,
   over MCP or the builder (the text form is removed separately, branch `programs-no-text`).
2. **A progression** is its own ordered list of steps, each step an exercise from the bank. A
   program item can name a progression, and each person works on their own step. A coach or the
   member can move them up a step, and the coach sees every change. Setting a person's starting
   step is the coach's job.
3. **The class TV** shows a progression's name and all its steps.
4. **An assessment is a kind of item,** and any session can mix one in with ordinary exercises,
   whenever the gym wants. It records one result per person: reps, a time, a weight, or the
   progression step reached. It only measures and records.
5. **Results** show on the goal ladders (planned against actual) and in the member's app as their
   own results over time. The member logs their own; a coach enters or corrects anyone's.
6. **Training types are a fixed list of ten:** Strength, Power, Muscle, Muscular endurance,
   Conditioning, Aerobic endurance, Skill, Mobility, Stability and balance, Recovery and prehab. An
   exercise has one main type and an optional second. Each type carries behaviour: how it is
   measured, what an assessment of it records, its default rest, and where it charts.
7. **Body areas** (push, pull, legs, core, full body) stay a separate list.
8. **The intended balance:** the gym sets one, with an optional one per class type. The charts
   compare against it.
9. **The charts** (staff only, for building programs): the load chart (A), the phases and week grid
   (B), goal ladders (C), a radar of what a program targets (D), types by week (E) and gaps across
   all programs (F). All of them are worked out from the data; nobody fills them in by hand.
10. **Two views, staff only:** a member's training profile (G: what they train against what their
    goals need, their goals with progress, what they are working on now, results over time) and the
    coaches with the gym's capability (H: each coach's coverage, coaches against members' goals,
    gaps and cover risk).
11. **Members have goals of their own,** set with a coach or by the member.
12. **Uses to plan, later:** matching members to classes and programs that fit their goals;
    follow-up flags (drifting from goals, no progress); timetable planning from goals; comparing
    programs by results; coach development and hiring; the assistant checking a draft program over
    MCP before it is published.
13. **He chose all eight mockups,** A to H, as the screens' reference.

## The design in one page

```
 bank: exercise ── type (1 of 10) + second type? ── body areas (of 5)
   │
   ├── progression: ordered steps, each a bank exercise
   │        └── position: one per person and progression (current step) ── moves (history)
   ├── assessment: what is tested (an exercise or a progression) and what it records
   │        └── result: one per person, session and item
   │
 program layout (one document, versioned)
   phases (weeks from..to) · aims (assessments, progression steps, types)
   weeks → sessions → blocks → items
       item: exercises | levels | a progression (with the steps it covers) | an assessment
       set: reps/time/hold, load kg or % of 1RM, tempo, rest
   │
 goal (a person's: an assessment target, a progression step, or a training type)
 intended balance (the gym's; optional per class type)
   │
   ▼
 read operations in the host work out every chart from the above, the logs and the timetable:
   x.programs.picture (A–E) · x.programs.coverage (F) · x.programs.profile (G) · x.programs.capability (H)
```

- **Training types** are a fixed list in the Programs pack, with behaviour per type. An exercise
  has `type` and an optional `secondType`. Body areas are a fixed list of five.
- **A progression** is a library record: a name and its ordered steps. **A position** is one
  person's current step on one progression; every change is a **move**, kept as history.
- **An assessment** is a library record naming what is tested and what it records. The layout gains
  an `assessment` item that names one; a session's assessment item gets one **result** per person.
- **A program** gains **phases** and **aims** in its layout, and a set may give its load as a
  percentage of the person's one-rep max.
- **A goal** is a person's: a target on an assessment, a step on a progression, or a training type
  to do more of. **The intended balance** is the gym's, with optional ones per class type.
- **Charts are answers of read operations,** staff only, worked out in the host each time from the
  records; blocks draw them with shared chart parts. A chart never stores a number.

## Out of scope

- **A text form or a shorthand** for programs (decision 1). The program write operation takes the
  layout as data.
- **Moving a person's step from a result.** An assessment measures and records (decision 4); a
  coach or the member moves the step.
- **Measurements other than reps, time, weight and the step reached** (body measurements, distances,
  heart rate, wearables). Question 3 asks whether mobility needs a range in centimetres.
- **The uses of decision 12** beyond the steps that plan them (steps 13 to 18): each is specified in
  this stage's later steps and built only after the charts are in use.
- **A member's training profile or anyone else's results for members.** Members see their own step,
  their own results and their own goals; never a chart, never a coach's view of them.
- **Nutrition, readiness and recovery scores.**

## The data model

### Training types and body areas

A fixed list in the Programs pack (`packs/programs/training.ts`), not editable options: the charts
compare across programs and gyms, so the ten keys never change. Their labels are words in the pack's
message files (U32), so a product may rename one but cannot add or remove one.

| Type | Key | A new exercise is measured by | An assessment of it records | Default rest | Where it charts |
| --- | --- | --- | --- | --- | --- |
| Strength | `strength` | weight and reps | weight (a rep max) | 180 s | radar, types by week, load chart's intensity line |
| Power | `power` | weight and reps | weight | 180 s | radar, types by week, load chart's intensity line |
| Muscle | `muscle` | weight and reps | reps (at a weight) | 90 s | radar, types by week, load chart's intensity line |
| Muscular endurance | `muscularEndurance` | reps | reps (most in a set) | 60 s | radar, types by week |
| Conditioning | `conditioning` | time | time (lower is better) | 60 s | radar, types by week |
| Aerobic endurance | `aerobicEndurance` | time | time (lower is better) | 0 s | radar, types by week |
| Skill | `skill` | hold | the progression step reached, or a hold | 120 s | radar, types by week, goal ladders by step |
| Mobility | `mobility` | hold | time (a hold) | 30 s | radar, types by week |
| Stability and balance | `stability` | hold | time (a hold) | 60 s | radar, types by week |
| Recovery and prehab | `recovery` | reps | nothing (it is not assessed) | 30 s | counted in a program's totals, never on a radar |

- **Behaviour, not decoration.** The defaults above are what the bank's editor fills in for a new
  exercise of that type, what a new assessment of it records, and the rest the builder suggests for
  a new set; a coach changes any of them. "Where it charts" is the host's: the picture operations
  read it from the same table, so a chart never lists Recovery on a radar or draws an intensity line
  for Mobility.
- **An exercise** gains `type` (one of the ten) and `secondType` (optional, never the same as
  `type`). The bank's New asks for the type; exercises from before have none and are counted under
  "No type" on every chart, with a list for the coach to fill in. The build suggests a type from
  the old `theme` where it maps (strength, mobility, skill, handstands to skill, conditioning) and a
  coach confirms each; nothing is set silently. `theme` stays, as the gym's own grouping.
- **Counting.** A set counts 1 towards its exercise's main type and 0.5 towards its second. Shares
  are of the program's counted sets, Recovery left out of the radar's whole.
- **Body areas** are a fixed list of five: push, pull, legs, core, full body (`area`, one or two
  per exercise; a set counts evenly across them). The old editable `bodyAreas` (shoulders, wrists,
  hips …) is a different thing under the same name; question 2 asks what becomes of it.

### Progressions and each person's step

| Object | What | Notes |
| --- | --- | --- |
| `programs.progression` | `name`, `description`, `steps`: a document of 2 to 12 ordered steps, each `{ exercise (ref to the bank), label?, moveOn? }`. `moveOn` is the coach's standard to move up ("3 × 10 s clean"), text | A library object. Every signed-in member reads its name and steps (`signedIn`, as the bank). Archived, never deleted, while a program or a position uses it |
| `programs.position` | `person`, `progression`, `step` (1-based), `changedBy`, `changedAt` | One per person and progression (declared `unique`). `customer: person` reads it. Written only by the step operations |
| `programs.move` | `person`, `progression`, `from`, `to`, `by` (user or person), `byRole` (coach, member), `reason` (set, up, down), `note`, `at` | A log: one row per change, the position's history. No screen of its own (U28): it shows on the person's training profile and the member's own progress |

- **A program item names a progression.** The layout's prescription gains a variant: instead of
  `exercise`, `progression` (a ref the host checks) with `steps: { from, to }`, the steps that
  week's sessions cover (mockup B, "Step 1–3"), and the same typed sets. A session's plan copies it
  as it copies everything else.
- **Each person does their own step.** `today`, `sessionGet` and `classToday` answer a progression
  item with the progression, the caller's (or the named person's) current step and that step's
  exercise. A person with no position is shown the item's first step and marked "step not set" for
  the coach. A person whose step is outside the item's range still does their own step; the coach's
  views mark it.
- **A logged set on a progression item** records the exercise actually done (the step's exercise),
  the progression and the step, so the log stays self-contained (ADR 0448's rule).
- **Who moves a step.** A member moves their own up one step, or back down one (to undo a tap). A
  coach moves anyone's up or down, or sets it to any step; setting the starting step is the coach's
  (decision 2). No move waits for approval; every move is a `programs.move` row the coach sees.

### Assessments and results

| Object | What | Notes |
| --- | --- | --- |
| `programs.assessment` | `name` ("Back squat 1RM", "Planche hold"), what is tested: `exercise` or `progression` (one of), `records`: `reps`, `time`, `weight` or `step`, `better`: `higher` or `lower`, `protocol` (the coach's words: "3 attempts, best counts") | A library object. `records` and `better` default from the tested exercise's main type (the table above); `step` only for a progression. Members read name, what it tests and what it records |
| `programs.result` | `person`, `assessment`, `session`, `item` (its label), `value` (reps, seconds, kilograms or the step number), `at` (the session's date), `recordedBy`, `note`, `source` | One per person, session and item (declared `unique`), so a retried save changes it rather than adding a second. `customer: person` reads and writes it through the result operations only |

- **An assessment is a kind of item** (decision 4): the layout's item union gains
  `kind: "assessment"` with a label, the `assessment` (a ref the host checks), and notes. Any
  session may hold any number of them beside ordinary items, in any week.
- **The same test across programs** is the same `programs.assessment`, so a member's results over
  time, a goal's progress and the goal ladders read one series whatever program it was tested in.
- **What a result is not:** it moves no step and changes no plan. A result of kind `step` says the
  step a person reached on the day; their position stays where a person put it.

### Phases, aims and intensity on a program

- **Phases** (mockup B): the layout gains `phases: [{ name, from, to, intent }]`, weeks
  `from`..`to`, not overlapping, `intent` the coach's words ("More sets, moderate weight"). Weeks
  in no phase are allowed and shown as such.
- **Aims** (mockups B and C): the layout gains `aims: { assessments: [ref], steps: [{ progression,
  step }], types: [type] }`: what the program builds towards. The goal ladders draw one ladder per
  aimed assessment or progression.
- **Intensity.** A set's load may be given as `percent` (of the person's one-rep max on that
  exercise, 30 to 110) instead of, or beside, `load` in kilograms. The session answers a member's
  set with the kilograms worked out from their latest weight result for a 1RM assessment of that
  exercise, when there is one, rounded to the bar's step, and with the percentage alone when there
  is not.
- All three are in the layout, so they are versioned and published with it and copied into
  sessions.

### Goals

| Object | What | Notes |
| --- | --- | --- |
| `programs.goal` | `person`, `title`, what it aims at: `assessment` with `target` (a value), or `progression` with `step`, or `type` (more of one training type); `by` (a date, optional); `setBy`, `setByRole` (coach or member); `state`: active, met, dropped | `customer: person` reads and writes their own through the goal operations. "Met" is worked out (a result reaching the target, a position reaching the step) and proposed; a person confirms it |

- **What a goal needs** (mockup G's dashed line, H's "members' goals") is worked out: an
  assessment goal needs its tested exercise's types; a progression goal its steps' types; a type
  goal that type. Each active goal counts once.

### The intended balance

| Object | What | Notes |
| --- | --- | --- |
| `programs.balance` | `classType` (empty for the gym's own), `types`: a level per charted type, `areas`: a level per body area | One for the gym, at most one per class type (declared `unique`). Set-up, staff with `programs:balance` (admins by default) |

- A level is `none`, `light`, `some` or `main` (mockup F's words), turned into shares as 0, 1, 2
  and 3 parts of the whole. Question 4 asks whether levels are the right way to enter it.
- A program compares against its class type's balance when it is a class program with one, else the
  gym's. With no balance set, the charts show what the program does and draw no dashed line.

## How every chart is worked out

All of them are operations in the host (`packs/programs/picture.ts`, pure functions over records the
caller may read, unit-tested against fixtures worked out by hand, as the Training dashboard is). An
answer carries the numbers and the facts behind each flag; the block draws and words them from the
pack's message files. "Current" means published with an active assignment.

| Chart | Mockup | Worked out from |
| --- | --- | --- |
| Load across the program | A | Per week: working sets (sets of every item but warm-up blocks; an item with levels counts its first level), and top intensity (the highest `percent` that week, or none). ◆ on weeks with an assessment item, with the assessment's name |
| Phases and week grid | B | The layout's `phases`; rows are the aimed assessments' exercises and progressions, then the exercises with the most sets, up to eight; each cell the week's sets × reps (or time), `percent` or added load, a progression's step range, ◆ for an assessment |
| Goal ladders | C | One ladder per aim. Rungs: the week-by-week plan (intensity for a weight assessment, the step range for a progression, load or time otherwise). Against it: "the people", those with an active assignment of the program (a class program: every person with a set logged on its sessions in the last 4 weeks); for each ◆ held, how many have a result and how many are at or past each rung; for a progression, how many people's positions are at each step today. The mark "where the plan is" is today's week of the newest assignment |
| What it targets (radar) | D | Counted sets per training type (main 1, second 0.5) and per body area, as shares; the dashed line the balance that applies. A flag when a type's share is under the balance's by more than 5 points, or over by more than 10 |
| Types by week | E | Counted sets per type per week; types with none are left out; ◆ weeks as in A |
| Coverage and gaps | F | Every current program's shares by type and area as levels (main ≥ 25 %, some ≥ 10 %, light > 0, none). "The whole timetable": each class program weighted by its class type's classes in the next four weeks (`bookings.class`), each personal program by one. A gap where the timetable's share is under half the gym balance's |
| A member's training profile | G | Sets logged per type, last 8 weeks against the 8 before (`programs.log` by the exercise's types); the goals' needs as the dashed line; each goal with its progress (latest result against target, position against step, a type's share against the gym's) and "no progress in N weeks" when nothing moved for 6 weeks; working on now (active assignments, positions, last load per aimed exercise); results over time per assessment |
| Coaches and the gym's capability | H | Each coach's coverage: the types of the programs they published (the version's publisher) and of the class types they coached in the last 12 weeks (`bookings.class.coach`), weighted by sessions. The gym's coverage, all coaches together, against members' active goals' needs. Gaps where demand's share exceeds coverage's by more than 10 points; cover risk where one coach carries more than 70 % of a type's coaching |

Every number is reproducible from records; a test per chart holds its fixture. A chart reads at most
the rows ADR 0448's reads allow (2,000 sets, and says when it stopped).

## The operations

All are Programs tools (`x.programs.*`), on the registry with zod schemas, so they are on MCP as
any tool is. The **model-facing descriptions** are written so that an assistant can load a whole
program from a coach's document with them alone: each says what it is for, which tool comes before
it, the shape with an example, how names are matched, and what it refuses. A write by an assistant
goes through the approval policy as every MCP write does.

| Operation | Who (audiences, permission) | Risk | What |
| --- | --- | --- | --- |
| `exercisesUpsert { exercises[] }` | staff, `programs:bank` (coaches) | bulk-write | Adds or updates bank exercises by name or key, with types, areas and measure; answers each as made, changed or unchanged; `dryRun` |
| `progressionWrite { id?, name, steps[] }` | staff, `programs:bank` | write | A progression; steps name bank exercises by id or name |
| `assessmentWrite { id?, name, exercise \| progression, records, better?, protocol? }` | staff, `programs:bank` | write | An assessment |
| `programWrite { id?, title, kind, guidance?, layout, dryRun? }` | staff, `programs:build` (coaches) | write | The working copy, whole. Every exercise, progression and assessment is given by id or by `{ name }`, matched exactly, case and spaces ignored, then by the bank's other names; nothing is made by it. Answers faults by path and every name it could not match or found twice, and writes nothing when there is one. Never publishes |
| `picture { programId, version? \| layout }` | staff, `programs:build` | read | Charts A to E for a saved program, a version, or an unsaved layout, with flags |
| `check { programId }` | staff, `programs:build` | read | The picture's flags plus checks against the layout (a week with no sets, an aim never tested, an assessment never aimed at, items with no type), as a list an assistant or a person reads before publishing |
| `coverage { }` | staff, `programs:build` | read | Chart F |
| `balanceSet { classTypeId?, types, areas }` | staff, `programs:balance` (admins) | write | The gym's or a class type's balance |
| `stepSet { personId, progressionId, step, note? }` | staff, `programs:coach` | write | Sets a person's step, the start included |
| `stepMove { progressionId, direction, personId? }` | staff (`programs:coach`) and customer (their own) | write | Up one, or down one; a member moves only their own, and down only to undo |
| `steps { personId? }` | staff and customer (their own) | read | Positions with their moves |
| `resultAdd { sessionId, item, value, note?, personId? }` | staff (`programs:coach`) and customer (their own) | write | One result; the same person, session and item changes it |
| `resultUpdate`, `resultRemove` | staff any; customer their own | write | A member corrects their own; a coach anyone's; a removal goes to the Trash |
| `results { assessmentId?, personId? }` | staff and customer (their own) | read | Results over time, with bests |
| `goalSet { personId?, … }`, `goalUpdate` | staff (`programs:coach`) and customer (their own) | write | A member's goals (question 1) |
| `goals { personId? }` | staff and customer (their own) | read | Goals with their worked-out progress |
| `profile { personId }` | staff, `programs:coach` | read | Chart G |
| `capability { }` | staff, `programs:capability` | read | Chart H (question 5) |

- **Opening tools to customers** (`stepMove`, `steps`, `resultAdd` and the rest, `goalSet`,
  `goals`) is a reviewed change (ADR 0402); each is limited to the caller's own rows by the seam, as
  `logAdd` is, and the pull request that adds it says so.
- **A member never names another person;** staff name one. A coach reaches any client's positions,
  results and goals (stage 83 decision 8 extended to these objects, noted in ADR 1001).

## The screens

Every chart is staff only. Each screen is built from its mockup (U33); a screen that fits a named
pattern is a binding (U37). The charts need shared chart parts in `packages/ui` (bars with a line,
a radar with a dashed reference, a ladder, a week grid, a level grid): they are added to the shared
set, not drawn in a block (ADR 1081), and follow the `dataviz` skill's palette and the display
helpers.

| Screen | Mockup | Kind | Where |
| --- | --- | --- | --- |
| A program's picture: load, phases and weeks, goal ladders, what it targets, types by week | A, B, C, D, E | Editor (the builder), with the picture beside it; also a record-page tab "What it builds" on a published program | `programs-builder` and the program's page. The picture follows unsaved edits (`picture { layout }`) |
| Coverage and gaps | F | Library (every current program, a row each; L1's filters by kind and class type; a row opens the program) | Programs → Coverage |
| A member's training profile | G | Record page: a tab of the person's page, "Training" (the question: how is their training going?) | The Person page and the coach's client view; staff only |
| Coaches and the gym's capability | H | Library (a row per coach with their radar) with the gym's summary and gaps on top | Programs → Coaches; `programs:capability` |
| Progressions | (Library pattern) | Library and editor | Programs → Progressions; a binding approved in the workbench |
| Assessments | (Library pattern) | Library and editor | Programs → Assessments; a binding |
| The intended balance | none yet | Set-up page (S1 to S4) | Settings → Your business → Programs; a mockup before its step |
| A member's own step and results | none yet | In the app: the session's progression item, and their progress | `programs-native-session`, `programs-native-progress`; a mockup before its step |
| Bank: types and areas | (existing) | Library and editor (E1: the new fields; L1: filters by type and area) | `programs-bank` |

- **No explainer text on screens.** The mockups' captions ("From each exercise's type …") are for the
  review; a built screen says what it shows in its title and legend only.
- **Flags are words worked out from numbers** ("Short of the balance on Mobility and
  Conditioning"), from the pack's message files, never typed by a coach.

## Privacy

- **A member's training profile is staff only** (decision 10). Its operation is staff only; no
  member, no screen and no device reads it.
- **Coaches' radars and the capability view are staff only,** and behind `programs:capability`
  (question 5), because they compare named staff.
- **Members see their own:** their positions and moves, their results, their goals. Never another
  member's, never a chart, never a class's results; the seam enforces it (`customer: person`).
- **Results and positions are training data of a person.** Erasing a person deletes their positions,
  moves, results and goals, as their logged sets are (ADR 0448's erase); the charts lose them.
- **Coaches see every change,** members' own moves included; nothing a member does to their step is
  hidden from the gym.

## The TV

- **A progression shows its name and all its steps** on the class view (decision 3): the step
  exercises in order, with their demo pictures where the bank has them. The TV never shows anyone's
  step.
- **The class TV never shows one person's data:** no positions, no results, no goals. An assessment
  item shows what is tested and how (its protocol), not who scored what.
- This changes Programs' class view from stage 83 step 5 (PR #852), so it waits for it.

## Acceptance criteria

1. **Step 1, training types and body areas.** The fixed list with its behaviour table in the pack;
   `type`, `secondType` and `area` on an exercise; the bank's editor and filters (E1, L1); a new
   exercise's measure and rest from its type; "No type" listed; the suggested types from `theme`
   confirmed by a coach; `exercisesUpsert`. Tests: a second type equal to the main is refused; a
   label renamed in a product's words changes no key; upsert twice changes nothing.
2. **Step 2, progressions and each person's step.** `programs.progression`, `programs.position`,
   `programs.move`; the layout's progression prescription; `today`, `sessionGet` and `classToday`
   answering each person's own step; logging a progression set; `progressionWrite`, `stepSet`,
   `stepMove`, `steps`; the Progressions library and editor (a binding). Tests: two members on one
   class session each get their own step; a member moves only their own, up one or down one; a
   coach sets any step; every change leaves a move; a member reads no other member's position; the
   isolation test covers the new objects.
3. **Step 3, assessments and results.** `programs.assessment`, `programs.result`, the layout's
   assessment item, `assessmentWrite`, `resultAdd`, `resultUpdate`, `resultRemove`, `results`; the
   Assessments library and editor (a binding); logging a result in the session blocks. Tests: one
   result per person, session and item under retries; a member logs and corrects only their own; a
   coach corrects anyone's and the row says who; a `step` result moves no position.
4. **Step 4, loading a program as data.** Phases, aims and `percent` in the layout and the session
   plan; `programWrite` with name matching and `dryRun`; the builder edits phases and aims.
   Proof: an assistant, given only the MCP tools and a coach's sample program document (in the
   test fixtures, with no gym's words), loads its exercises, progressions, assessments and program
   in order and gets a working copy equal to the fixture; a name matched twice is reported, not
   guessed.
5. **Step 5, the intended balance.** `programs.balance`, `balanceSet`, its set-up page from an
   agreed mockup. Tests: one per class type; a coach without `programs:balance` refused.
6. **Step 6, the program's picture.** `picture` and `check`, the chart parts, the builder's and the
   program page's picture (mockups A to E). Tests: each chart's numbers equal a hand-worked fixture;
   Recovery never on the radar; an unsaved layout's picture changes nothing stored.
7. **Step 7, coverage and gaps.** `coverage` and its screen (mockup F), weighted by the timetable.
8. **Step 8, goals.** `programs.goal`, `goalSet`, `goalUpdate`, `goals`, "met" proposed and
   confirmed. Tests: a member sets and reads only their own; each goal's worked-out progress.
9. **Step 9, a member's training profile.** `profile` and the Person page's tab (mockup G). Tests:
   a member and a device are refused; the fixture's numbers.
10. **Step 10, a member's own step and results in the app.** The session block shows their step and
    moves it; their progress shows their results over time and their goals; from agreed mockups.
11. **Step 11, coaches and the gym's capability.** `capability` and its screen (mockup H), behind
    `programs:capability`.
12. **Step 12, the TV.** Programs' class view shows a progression's name and all its steps, and no
    person's step or result. Test: the view's answer holds no person's data.
13. **Each step** passes `cos ext check packs/programs`, `cos ext test packs/programs`, `pnpm lint`,
    `typecheck` and `test`, updates the pack's overview, the generated docs and screen pictures,
    `CONTEXT.md` (Progression, Step, Position, Assessment, Result, Training type, Body area, Goal,
    Intended balance, Phase, Aim) and the site where it describes Programs.

## Dependencies

- **The text form removed** (branch `programs-no-text`): steps 4 and after write programs only as
  data. Steps 1 to 3 change the layout schema the removal also touches, so they start after it too.
- **Stage 83 step 5** (PR #852): step 12 changes Programs' class view that it adds.
- Stage 41 and ADR 0448 (built), stage 83 step 2's coach reach (decision 8) for the coach's writes.

## Migrations and numbers

No core migration expected: the new objects are the pack's and come from the reconciler. If a
platform change needs one, it takes the next free number at build time. ADR 1190 (training types,
progressions, assessments and the picture: Programs' second ADR, amending 0448), and 1191 to 1194 if
a step needs its own.

## Suggested build order

The first useful slice is the bank's types, progressions and assessments, then the charts a coach
builds with.

| # | Step | Where |
| --- | --- | --- |
| 1 | Training types and body areas | Programs, bank block |
| 2 | Progressions and each person's step | Programs, session blocks |
| 3 | Assessments and results | Programs, session blocks |
| 4 | Loading a program as data (phases, aims, intensity, `programWrite`) | Programs, builder |
| 5 | The intended balance | Programs, settings |
| 6 | The program's picture (A to E) | Programs, `packages/ui` chart parts, builder |
| 7 | Coverage and gaps (F) | Programs |
| 8 | Goals | Programs |
| 9 | A member's training profile (G) | Programs, Person page |
| 10 | A member's own step and results in the app | native blocks |
| 11 | Coaches and the gym's capability (H) | Programs |
| 12 | The TV: a progression on the class view | Programs' screen view |
| 13 | Planned: matching members to classes and programs | Programs, Bookings |
| 14 | Planned: follow-up flags | Programs automations |
| 15 | Planned: timetable planning from goals | Programs, Bookings |
| 16 | Planned: comparing programs by results | Programs |
| 17 | Planned: coach development and hiring | Programs |
| 18 | Planned: the assistant checks a draft before publishing | Programs, approvals |

Steps 1 to 3 touch the layout and the session blocks: one after the other. Step 5 can run beside
2 to 4. Step 12 can run as soon as step 2 and stage 83 step 5 are built.

### The planned uses (steps 13 to 18)

Each is built only after the charts are in use at a gym, and its pull request starts with a short
mockup and the owner's agreement. What each is, from the decisions above:

- **13. Matching members to classes and programs** by their goals: for a person, the current
  programs and class types whose shares best meet their goals' needs, ranked, with the reason; staff
  only, a suggestion a coach acts on.
- **14. Follow-up flags:** a daily automation (`add-automations-tools-dashboards`) that makes a task
  for the member's coach when a goal has no progress for 6 weeks, a person's logged types drift from
  their goals' needs by more than the profile's flag, or a position has not moved in 8 weeks.
- **15. Timetable planning from goals:** the gym's members' goals' needs against the timetable's
  coverage (F), with the class types a change would help; read only, never changes the timetable.
- **16. Comparing programs by results:** two or more programs' people, their results on the same
  assessments before and after, and positions moved, side by side; staff only, numbers with how
  many people each rests on.
- **17. Coach development and hiring:** chart H over time, and the types no coach covers that
  members ask for; `programs:capability`.
- **18. The assistant checks a draft before publishing:** a publish request made over MCP carries
  `check`'s answer, and the approval shows it to the person who publishes. The check never blocks;
  a person decides.

## Decided by this spec, open to override

- **The ten types are a fixed list in the pack,** with their behaviour in one table the host reads.
- **A set counts 1 to its main type and 0.5 to its second.** Body areas split a set evenly.
- **Progressions, assessments and goals are records; phases and aims are in the layout,** so they
  are versioned with the program and copied into sessions.
- **A position is one row per person and progression, and its history is its moves.**
- **A member moves their own step up one, or back one;** any other change is a coach's.
- **A result never moves a step** (decision 4: it only measures).
- **Intensity as a percentage of the person's latest 1RM result,** worked out for them in the
  session, kept as a percentage in the plan.
- **Charts are read operations, not dashboards,** because a program's plan is inside its layout and
  the charts need forms dashboards do not have; the chart parts are shared.
- **The thresholds** (a flag at 5 points under or 10 over; main ≥ 25 %, some ≥ 10 %; a gap under half
  the balance; no progress in 6 weeks; cover risk over 70 %): constants in `picture.ts`, changed by
  a pull request, not settings, until a gym asks.
- **"The people" of a class program** are those who logged on its sessions in the last 4 weeks.

## Risks

- **Old exercises have no type,** so the first charts are thin. The "No type" list and the
  suggestions from `theme` make filling them a short job; a chart says how much it could not count.
- **Name matching when loading a program** could pick the wrong exercise. It matches exactly (case
  and spaces aside) and reports doubles; it never guesses.
- **Percent-of-1RM without a 1RM result** shows a percentage only; members see no kilograms until
  they are tested.
- **Comparing coaches** is sensitive; the capability view is behind its own permission.

## Status

Spec proposed (2026-12-09). Each build step changes its own line here (CONTRIBUTING.md, Working in parallel).

- **Step 1** — not built — needs: the program text form removed (branch `programs-no-text`), the owner agrees this spec — Training types and body areas

- **Step 2** — not built — needs: step 1 — Progressions and each person's step

- **Step 3** — not built — needs: step 2 — Assessments and results

- **Step 4** — not built — needs: step 3 — Loading a program as data

- **Step 5** — not built — needs: step 1 — The intended balance

- **Step 6** — not built — needs: step 4, step 5 — The program's picture

- **Step 7** — not built — needs: step 6 — Coverage and gaps

- **Step 8** — not built — needs: step 3 — Goals

- **Step 9** — not built — needs: step 6, step 8 — A member's training profile

- **Step 10** — not built — needs: step 8 — A member's own step and results in the app

- **Step 11** — not built — needs: step 7, step 8 — Coaches and the gym's capability

- **Step 12** — not built — needs: step 2, stage 83 step 5 — The TV: a progression on the class view

- **Step 13** — not built — needs: step 9, the charts in use at a gym — Planned: matching members to classes and programs

- **Step 14** — not built — needs: step 9, the charts in use at a gym — Planned: follow-up flags

- **Step 15** — not built — needs: step 7, step 8, the charts in use at a gym — Planned: timetable planning from goals

- **Step 16** — not built — needs: step 6, the charts in use at a gym — Planned: comparing programs by results

- **Step 17** — not built — needs: step 11, the charts in use at a gym — Planned: coach development and hiring

- **Step 18** — not built — needs: step 6, the charts in use at a gym — Planned: the assistant checks a draft before publishing

## Questions for the owner

1. **Who can set a member's goals?** Both a coach and the member, as he said; the question is
   whether a goal a member sets needs a coach's look before it counts in the charts. Recommended: it
   counts at once, marked "set by the member", and the coach sees new ones on the training profile.
2. **What becomes of the old "body areas" field** (shoulders, wrists, spine, hips, legs, core, upper
   body, editable)? Two lists both called body areas break "one word, one meaning" (U13).
   Recommended: the five-way list takes the name "Body areas"; the old one is renamed "Joints and
   regions" and kept for filtering the bank, not charted.
3. **Does mobility need a range measure** (mockup G's "hands 20 cm from floor")? Decision 4 lists
   reps, time, weight and the step reached. Recommended: add `distance` (centimetres, lower or
   higher is better per assessment) as a fifth thing an assessment records, in step 3.
4. **How is the intended balance entered?** Recommended: a level per type and per body area (none,
   light, some, main, as mockup F reads), not percentages that must add up to 100; the shares are
   worked out from the levels.
5. **Who sees the coaches' view (H)?** Recommended: admins, and staff an admin grants
   `programs:capability` to (a head coach), not every coach, since it compares named coaches.
