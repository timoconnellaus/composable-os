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
(rules live in the host), [0834](../adr/0834-record-files.md) (record files: the private store, the
serve check) and [0320](../adr/0320-erase-reaches-every-store.md) (erase and the blob deletion queue)
for progress photos, [1032](../adr/1032-screens-as-built.md) (screens); the screens documents
[`ui-rules.md`](../ui-rules.md), [`screen-standards.md`](../screen-standards.md) and
[`screen-patterns.md`](../screen-patterns.md); the skills `write-extension` and
`add-automations-tools-dashboards`; code: `packs/programs` (`index.ts`, `tools.ts`, `layout.ts`,
`dashboards.ts`, `blocks/programs-builder`, `blocks/programs-bank`). The mockups the owner reviewed
are in `.kim/mockups/program-building-*.html` (A to H below).

Status: **spec agreed (2026-12-09)**. The owner agreed the plan in that day's interview, then the
spec the same day, taking the recommended answer to each of its five questions (decisions 14 to
18). It waits on the pull request that removes the program text
form (branch `programs-no-text`) and, for the TV, on stage 83 step 5 (PR #852). *Amended
2026-12-09:* the owner added progress photos the same day (decisions 19 to 22, step 3a) and then
confirmed its open points (decisions 23 to 27). *Amended 2026-12-12:* a progression's rung is a
**level**, not a step; the builder's design is the sheet; and programs for one person and online,
and how online programs are sold, are decided (decisions 28 to 31, below).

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
   *Amended 2026-12-28:* a step holds one to five exercises, together or as alternatives, and is
   still one step (ADR 1270).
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

His answers when he agreed the spec (2026-12-09), each the spec's recommendation:

14. **Goals are set by a coach or the member.** A goal the member sets counts at once, marked as
    set by them, and the coach sees it on the member's training profile.
15. **"Body areas" is the five-way list** (push, pull, legs, core, full body). The old editable
    field (shoulders, wrists, spine, hips …) becomes "Joints and regions", kept for filtering the
    bank and not charted.
16. **Assessments also record distance,** in centimetres (a mobility range: "hands 20 cm from
    floor"), lower or higher being better per assessment.
17. **The intended balance is entered as a level** per training type and per body area: none,
    light, some or main.
18. **The coaches view (H) is for admins,** and for staff an admin grants it to.

### Amended 2026-12-09: progress photos (the owner, that day)

After the spec was agreed, the owner added progress photos to the stage as step 3a, after
assessments. Nothing above changes except where this section says so.

19. **Progress photos are a step of this stage, after assessments.** A photo (a split in week 1
    against week 10, a body before and after) is a kind of assessment result, beside reps, time,
    weight, the step reached and centimetres, linked to an exercise or an assessment. A member
    compares two of their photos side by side, with a pose guide, and a program can prompt for one.
20. **A photo is seen by the member only.** The member shares it with their coach one photo at a
    time, and can take a share back.
21. **A coach can take one for a member** through the app. It is uploaded straight away and nothing
    is kept on the coach's phone: not in the camera roll, not in a cache, ideally no local copy at
    all. Who the photo belongs to and who sees it are decisions 23 and 24.
22. **A photo is never shown on the TV or in a chart, and no AI reads one at all** (the assistant's
    reports, MCP, for staff or members: decision 25), and deleting one removes it for good: the
    stored file as well as its record.

The owner confirmed the amendment's open points the same day (2026-12-09):

23. **A photo a coach takes belongs to the member** and stays shared with the coach who took it
    until the member unshares it. The member sees who took it.
24. **The coach who took a photo can delete it** while it is still shared with them.
25. **No AI reads photos at all,** for members as well as staff: no AI actor lists, reads, takes,
    shares or deletes one, and none is on MCP.
26. **A member shares only with a coach who coaches them.**
27. **Photos count towards the existing file storage cap.**

### Amended 2026-12-12: levels, the sheet, one person and online (the owner, that day)

Decided in the interview on the program builder's own components. Nothing here is built by this
note: the sheet's look and the new program page are (ADR 0448, amended 2026-12-12); progressions,
each person's level and online programs are still this stage's steps.

28. **A progression's rung is a level, not a step.** "Step" in this spec (a progression's steps,
    a person's step, `stepSet`, `stepMove`, `steps`, "step not set", a result of kind `step`)
    reads "level" in everything a person sees, and in the names chosen when step 2 is built
    (`levelSet`, `levelMove`, `levels`). `CONTEXT.md` has the entry (**Level**). A build step of
    this stage is still a step.
29. **The builder's design is the sheet,** made of the Programs pack's own components, with the
    shared parts kept for menus, popovers and inputs. No boxes: a block is a letter in the margin
    with a line down it and a name ("A Strength"); an exercise is a flat row; its sets are a grid
    of cells typed into. A progression comes from the library, marked by a rising-bar meter, each
    level with its own sets; the sheet shows the levels the block covers, the others read "Add
    sets", and beside each level is how many of the class are at it. Levels typed by hand are an
    unsaved progression, with "Save to library". An exercise is added in place or from a library
    panel, one search for both, progressions first; an exercise that is a level of a progression
    offers the progression instead. A new program is one page: it starts from a copy of the
    class's current program with an optional "Make it harder" rule, and its phases come filled
    in and are moved on the week strip. A phone has its own layout: the set grid under the name,
    levels stacked, the library as a bottom sheet. The frames are on the Programs page of
    `design/apps/gym.figcraft`, with their pictures in `design/apps/gym/programs/`:
    [the session](../../design/apps/gym/programs/session.png),
    [adding in place](../../design/apps/gym/programs/adding-in-place.png),
    [the library panel](../../design/apps/gym/programs/library-panel.png),
    [a new program](../../design/apps/gym/programs/new-program.png),
    [the session on a phone](../../design/apps/gym/programs/session-phone.png) and
    [in dark](../../design/apps/gym/programs/session-dark.png).
    *Amended 2026-12-13:* for class programs the sheet's look gives way to the card design of
    decisions 46 to 58 (ADR 1300); decision 30 stands, and one person and online are redrawn on it
    before their screens change.
30. **The same editor for a class, one person and online.** Only the header, the sessions' names,
    the column beside each level and the set-up page change.
    - **One person**
      ([the session](../../design/apps/gym/programs/session-for-one-person.png),
      [a new program](../../design/apps/gym/programs/new-program-for-one-person.png)): sessions
      are numbered; the person is marked on their own level; each exercise has a "where they
      are" column, a small trend with the latest figure, its date and its change, and their
      history when it is pointed at; kilograms are worked out from their one-rep max. Set-up
      starts from the person: their goal, their levels now and their last program. A program
      starts from any program: the person's earlier ones, the library's, or another person's.
      Picking one makes a linked copy; the tile is "Program library"; "Save to library" makes a
      named program to reuse; a library program can be given to several people unchanged. No
      automatic grouping.
    - **Online**
      ([the session](../../design/apps/gym/programs/session-online.png),
      [a new program](../../design/apps/gym/programs/new-program-online.png)): sessions are
      numbered and each person starts the day they join. The column reads "Members at this
      level". Each member picks their own starting level, from each level's video and standard.
      Set-up covers sessions a week, home or gym, how the starting level is set, and how it is
      sold.
31. **An online program is sold as a course,** in every way listed: bought once; a subscription
    to all online programs with a free trial; included with a gym membership; in a bundle; and
    coached online (one person's program billed monthly, with check-ins), which needs its own
    design later.

What the sheet's build left for later steps: the library panel and the Progressions library
screen, a person's goal and "Levels now" in the set-up summary, "Save to library" for levels typed
by hand, online programs and selling them. Their components are drawn in the design file and not
wired. Built on step 2: a progression row with its meter and the levels it covers, the ladder
with each level's own sets and its standard to move on, "Add sets" on a level outside it, how
many of the class are at each level, the person's own level marked, and progressions first when
an exercise is added in place.

## The design in one page

```
 bank: exercise ── type (1 of 10) + second type? ── body areas (of 5)
   │
   ├── progression: ordered steps, each a bank exercise
   │        └── position: one per person and progression (current step) ── moves (history)
   ├── assessment: what is tested (an exercise or a progression) and what it records
   │        ├── result: one per person, session and item
   │        └── photo (records: photo): the person's, in core, never a Programs record (step 3a)
   │                 └── shares: one staff account per row, given by the member photo by photo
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
- **A progress photo** (step 3a) is the result of an assessment that records `photo`, or a
  photo of a bank exercise. It is kept by the platform's private photos (new, in core, built on
  record files), not as a Programs record, so no view, chart, search or AI read reaches it. Its
  readers are the member and the staff accounts the member shared that one photo with.
- **Charts are answers of read operations,** staff only, worked out in the host each time from the
  records; blocks draw them with shared chart parts. A chart never stores a number.

## Out of scope

- **A text form or a shorthand** for programs (decision 1). The program write operation takes the
  layout as data.
- **Moving a person's step from a result.** An assessment measures and records (decision 4); a
  coach or the member moves the step.
- **Measurements other than reps, time, weight, distance, the step reached and a photo** (body
  measurements, heart rate, wearables). (*2026-12-26:* the owner brought body scans in, turned off to
  start: stage [172](172-tests-scans-and-goals.md).)
- **Anything worked out from a photo** (pose detection, body measurements, an AI's comment on it),
  **video**, and a photo shared with anyone but a staff account that coaches the member (no link,
  no other member, no export of photos).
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
  hips …) becomes "Joints and regions" (`joints`), kept for filtering the bank and never charted
  (decision 15); its values move across unchanged.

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
| `programs.assessment` | `name` ("Back squat 1RM", "Planche hold"), what is tested: `exercise` or `progression` (one of), `records`: `reps`, `time`, `weight`, `distance` (centimetres) or `step`, `better`: `higher` or `lower`, `protocol` (the coach's words: "3 attempts, best counts") | A library object. `records` and `better` default from the tested exercise's main type (the table above); `step` only for a progression. Members read name, what it tests and what it records |
| `programs.result` | `person`, `assessment`, `session`, `item` (its label), `value` (reps, seconds, kilograms, centimetres or the step number), `at` (the session's date), `recordedBy`, `note`, `source` | One per person, session and item (declared `unique`), so a retried save changes it rather than adding a second. `customer: person` reads and writes it through the result operations only |

- **An assessment is a kind of item** (decision 4): the layout's item union gains
  `kind: "assessment"` with a label, the `assessment` (a ref the host checks), and notes. Any
  session may hold any number of them beside ordinary items, in any week.
- **The same test across programs** is the same `programs.assessment`, so a member's results over
  time, a goal's progress and the goal ladders read one series whatever program it was tested in.
- **What a result is not:** it moves no step and changes no plan. A result of kind `step` says the
  step a person reached on the day; their position stays where a person put it.

### Progress photos (step 3a, amended 2026-12-09)

A progress photo is the most private thing the stage keeps: it shows the person's body. So it is
not a Programs record. It is kept by **private photos**, a new platform piece in core built on
record files (ADR 0834), which no `rec_*` view, dashboard, chart, search, embedding,
`query.sql`, automation event, TV view or AI read reaches. Programs names a photo only through the
photo operations (ADR 0405: platform work, not a pack workaround).

- **A photo is a kind of assessment result** (decision 19). `programs.assessment.records` gains
  `photo`. A photo assessment tests an exercise or a progression like any other assessment, and
  adds `pose`: the gym's guide in words ("Side on, front leg straight, hands on the floor") and an
  optional guide picture (an `image` field, from the media library: a model's picture, never a
  member's). `better` does not apply to it. A member can also take a photo of a bank exercise
  outside any assessment ("my split today"), linked to the exercise.
- **Its result is the photo, not a `programs.result` row.** A result row is read by coaches and
  counted by the charts, so a photo assessment writes none. Its result for a person is the photo
  itself, which names the assessment, session and item it answers and has no value. So no staff
  read, view, chart or export learns that a photo was taken. There is one photo per person, session
  and item, as there is one result: a retake replaces the photo and deletes the old one for good
  (below).

| Table (core, a migration) | What | Notes |
| --- | --- | --- |
| `core_photo` | `id`; `owner` (the Person it is of and belongs to); `key` (`photos/<id>` in the bucket the host already binds, its own prefix: never `media/` or `files/`); `type`, `bytes`, `width`, `height`, `sha256` (integrity only); `taken_by` (the account that took it: the member's own, or a staff account) and `taken_at`; `about`: the object and id it is of (`programs.assessment` or `programs.exercise`), and the session and item it answers when it answers one | Not a record: no `rec_*` view, no Trash, no history, no search entry, no embedding, nothing in `query.sql`. Its readers are the owner and the staff accounts it is shared with now. Unique on owner, `about`, session and item when a session is named |
| `core_photo_share` | `photo`, `user` (a staff account), `granted_by` (the owner, or `taken` for a photo the coach took), `at` | One row per photo and account. Deleted in the same batch as its photo, and when its account is removed |

- **The photo scope in the visibility seam** (new, `packages/core/src/visibility/photos.ts`, like
  the note scope of stage 56): a caller reads a photo only when it is the caller's own (`owner` is
  the signed-in member's Person) or a share row names the caller's staff account now. Every read of
  `core_photo` goes through it, and a test holds that nothing else selects from the table. No
  permission widens it: no admin, owner of the business, grant or pack role reads a photo that is
  not shared with them, and no AI actor reads one at all.
- **Sharing is one photo at a time** (decisions 20 and 26). The member shares a photo with one staff account
  that coaches them (stage 83 decision 8's coach reach: their own coach and the coaches of their
  classes), and can take the share back at any time. A share takes effect at once and ends at once.
  There is no "share all", no share with another member, and no link. The coach gets an in-app
  notice naming the member and the test, never the picture.
- **A photo a coach takes** (decisions 21, 23 and 24): it belongs to the member, as one
  they took. It is shared with the coach who took it from the moment it is stored (`granted_by:
  taken`) until the member unshares it. The member sees "Taken by <coach>, <date>" on it. The coach
  who took it may delete it while it is still shared with them (a wrong shot). A coach can take a
  photo only of a member they coach.
- **Comparing two photos** (decision 19): the member picks two of their own photos of the same
  assessment or exercise (the first and the latest by default) and sees them side by side, or one
  over the other with a slider, with the pose guide beside them. The comparison is drawn on the
  phone from two reads and nothing is stored. A coach compares two only when both are shared with
  them.
- **The pose guide at capture:** the camera shows the guide picture faintly over the view. On the
  member's own phone it may show their previous photo of the same test instead, because it is
  theirs, on their phone. On a coach's phone it shows only the gym's guide, never the member's
  earlier photos (unless those are shared with that coach).
- **A program prompts for one** (decision 19): a session's assessment item whose assessment records
  `photo` shows "Take your photo" in the member's session, with the guide, and in the coach's
  class list as something a coach can take for a member. The charts leave photo assessments out
  entirely: no ◆, no aim, no goal, no ladder (decision 22).
- **Deleting is for good** (decision 22): `photo.delete` removes the row and its shares in one
  batch, and a trigger queues the stored object on `core_blob_deletion` in the same batch. It is
  deleted after the commit, and the 10-minute cron retries (ADR 0320). There is no Trash, no restore
  and no undo. A retake deletes the photo it replaces the same way.
- **Erasing a person deletes every photo they own,** with its shares and objects, in the erase's
  batch and through the blob deletion path. The erase log records it, so `erasure.reapply` after a
  restore deletes them again. A removed staff account loses its shares. Nothing of an erased
  person's photos is left readable.

### Private photos: what the platform reuses and what it adds

| Need | Reused (exists on `main`) | New (step 3a, platform work in core) |
| --- | --- | --- |
| Private storage, never a public URL | Record files' store (ADR 0834): a prefix of its own in the bucket the host binds (`BLOBS`), no new binding or bucket; the bytes go in only through a route, never an operation's input; stored after the row commits, so no object is left that no row names | `core_photo`, `core_photo_share` and the `photos/` prefix |
| What a photo may be | `sniffRecordFile` (`packages/sdk/src/media.ts`): JPEG, PNG or WebP by the first bytes (no PDF for a photo); the whole-file check and the metadata removal (`records/files.ts`: location, camera, times gone, orientation kept); the 10 MB picture limit; HEIC converted to JPEG on the phone before it is sent | none |
| Reads checked per viewer | `file.serve`'s shape: decided on every request, one not-found for every refusal, the serving headers (`private, no-store`, `nosniff`, the sandboxing policy, `same-origin`, `no-referrer`) | `photo.serve` through the photo scope. The picture's address is a **read ticket** signed for that viewer and that photo, good for 60 seconds, with an HMAC key derived per client under its own purpose (as live tickets are, `live/ticket.ts`), and checked again when it is used (the share still stands, the photo still exists, the session is not revoked). Never cached by the host, the browser or the app |
| Per-photo visibility in the seam | The seam's scopes (`visibility/`), the customer scope for the member's own (`customer: person`) | The photo scope (owner, or a share row now) and `photo.share` / `photo.unshare` |
| Hard delete with the stored object | The blob deletion queue (`core_blob_deletion` by trigger, drained after the commit, the 10-minute cron; ADR 0320) | A trigger on `core_photo`; `photo.delete` with no Trash |
| Erasing a person | `person.erase` and its stores (`records/erase.ts`, as `deleteFilesOfNotes`), the erase log and `erasure.reapply` | Erase deletes the person's photos and shares; the erase preview counts them |
| A member's upload | The HTTP surface and the typed client (ADR 0403) | The first customer upload door on the host (reviewed, ADR 0402), for photos only: the member's own, to `/api/v1/photos`. Stage 56 step 6 (a customer's upload to a note) is not built; whichever is built second reuses the other's route checks |
| Upload-only capture on staff devices | The native camera the ticketing scanner uses; the staff app's device sign-in | A shared native capture part (`packages/ui`, native skin) that holds the picture in memory, or in a file it deletes as soon as the upload answers, and sends it at once. It never writes to the photo library, never offers the library picker on a staff device, never queues (the staff app's upload queue is not used for photos), and sweeps any leftover capture from the app's cache when it starts. Pictures show with no cache (`cachePolicy: "none"`) and are dropped when the screen closes. `pnpm lint` refuses `expo-media-library` in a staff block |
| A photo kind of assessment result | `programs.assessment` (step 3) | `records: photo` and `pose` on the assessment; the session blocks' photo item |
| Storage limit | The file storage cap (`file.storage.*`, ADR 0834) | Photos count towards the same cap (decision 27), and `file.storage.get` shows them as their own line |

**An ADR is needed:** ADR 1191, "Private photos: owned by a person, shared one at a time, deleted
for good", written with step 3a. It records the photo scope, the read ticket, the customer upload
door, upload-only capture and why a photo is not a record. ADR 1190 (Programs' second ADR) records
the `photo` kind of assessment.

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
  and 3 parts of the whole (decision 17); nobody enters a percentage.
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
| `assessmentWrite { id?, name, exercise \| progression, records, better?, protocol?, pose? }` | staff, `programs:bank` | write | An assessment; one that records `photo` takes `pose` (step 3a) |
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
| `results { assessmentId?, personId? }` | staff and customer (their own) | read | Results over time, with bests. Never a photo |
| `goalSet { personId?, … }`, `goalUpdate` | staff (`programs:coach`) and customer (their own) | write | A member's goals; one a member sets counts at once, marked as theirs (decision 14) |
| `goals { personId? }` | staff and customer (their own) | read | Goals with their worked-out progress |
| `profile { personId }` | staff, `programs:coach` | read | Chart G |
| `capability { }` | staff, `programs:capability` | read | Chart H (decision 18) |

**Progress photos (step 3a)** are core operations (`photo.*`), not Programs tools, because their
reads must not pass through any Programs read. Every one has `actors: ["human"]` and `mcp: { expose:
false }`: no AI actor, for staff or a member, lists, reads, takes, shares or deletes a photo, and
none is on MCP (decision 22). Their audiences are the member (their own) and staff only for photos
shared with them.

| Operation | Who (audiences, permission) | Risk | What |
| --- | --- | --- | --- |
| `photo.checkUpload { size, about, sessionId?, item?, personId? }` | customer (their own); staff, `photos:take`, for a member they coach | read | May this upload go ahead: asked with the size before the bytes are read |
| `photo.upload { about, sessionId?, item?, personId? }` | customer (their own); staff, `photos:take`, for a member they coach | write | Stores a photo from the route's bytes. A staff upload is the member's, shared with its taker (decision 21). The same person, session and item replaces the photo |
| `photo.list { about?, personId? }` | customer (their own); staff: only photos shared with them, of a member they name | read | Photos with who took them, when, what they are of, and (for the owner) who each is shared with. Never the key |
| `photo.serve { photoId }` | customer (their own); staff (shared with them) | read | A 60-second read ticket for this viewer, or the one not-found. A serve to staff is audited, ids only |
| `photo.share { photoId, userId }`, `photo.unshare { photoId, userId }` | customer (their own photo only) | write | One photo with one coach; taking it back ends the coach's reads at once |
| `photo.delete { photoId }` | customer (their own); staff: the coach who took it, while it is shared with them | write | For good: the row, its shares and the stored object (decision 22) |

- `photos:take` is a new core permission. No one holds it by default; Programs' coach role
  (ADRs 0889 and 1001) grants it. It allows taking a photo, never reading one: reading needs a
  share.
- **Opening the photo operations to customers** is a reviewed change (ADR 0402), and so is the upload
  door. The pull request says so.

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
| A member's photos: take, see, compare, share, delete | none yet | In the app: the session's photo item (the capture part with the pose guide), and "Photos" in their progress (a library of their own, by test; a photo's page with who took it and who it is shared with; compare two) | `programs-native-session`, `programs-native-progress`; a mockup before step 3a |
| A coach takes a photo; photos shared with a coach | none yet | Staff app: "Take a photo" on a member in the class list (the capture part, upload only). Person page: a "Shared photos" section, only the photos shared with the viewer, and nothing at all when there are none | Staff native session block, the Person page; a mockup before step 3a |
| Bank: types and areas | (existing) | Library and editor (E1: the new fields; L1: filters by type and area) | `programs-bank` |

- **No explainer text on screens.** The mockups' captions ("From each exercise's type …") are for the
  review; a built screen says what it shows in its title and legend only.
- **Flags are words worked out from numbers** ("Short of the balance on Mobility and
  Conditioning"), from the pack's message files, never typed by a coach.

## Privacy

- **A member's training profile is staff only** (decision 10). Its operation is staff only; no
  member, no screen and no device reads it.
- **Coaches' radars and the capability view are staff only,** and behind `programs:capability`
  (admins, and staff an admin grants it to: decision 18), because they compare named staff.
- **Members see their own:** their positions and moves, their results, their goals. Never another
  member's, never a chart, never a class's results; the seam enforces it (`customer: person`).
- **Results and positions are training data of a person.** Erasing a person deletes their positions,
  moves, results and goals, as their logged sets are (ADR 0448's erase); the charts lose them.
- **Coaches see every change,** members' own moves included; nothing a member does to their step is
  hidden from the gym.
- **Progress photos are the member's** (decisions 20 to 22, step 3a). Only the member sees all of
  them. A staff account sees exactly the photos shared with it, one by one, while the share stands,
  and nothing else, not even that others exist. No admin, grant, pack role, AI actor, MCP client,
  device, TV view, chart, dashboard, `rec_*` view, search, export, digest or summary reads a photo
  or learns of one. The training profile (G) and every chart leave photos out.
- **Nothing is kept on a coach's phone:** upload-only capture, no photo library, no cache, no queue
  (decision 21).
- **Deleting is for good, and so is erasing:** the stored object goes with the row, through the
  blob deletion path. Metadata (location, camera, times) is removed before the photo is stored. The
  audit log holds a photo's id, type and size, and the ids of a share or a serve, never the picture.

## The TV

- **A progression shows its name and all its steps** on the class view (decision 3): the step
  exercises in order, with their demo pictures where the bank has them. The TV never shows anyone's
  step.
- **The class TV never shows one person's data:** no positions, no results, no goals, no photos. An
  assessment item shows what is tested and how (its protocol), not who scored what; a photo
  assessment shows its name and pose guide picture only, never a member's photo (decision 22).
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
3a. **Step 3a, progress photos.** `core_photo`, `core_photo_share`, the `photos/` prefix and its
    deletion trigger (a core migration); the photo scope in the seam; `photo.*` and the read
    ticket; the member's upload door; `photos:take`; `records: photo` and `pose` on an
    assessment; the shared capture part; the member's photos, compare and share, and the coach's
    "Take a photo" and "Shared photos", from agreed mockups; ADR 1191. Tests: a staff account with
    no share, an admin, an AI actor, an MCP client, a device and the public each get the one
    not-found, and `photo.list` shows them nothing; a shared coach reads that photo and no other;
    an unshare ends the coach's reads, and a ticket used after it or after 60 seconds is refused; a
    coach-taken photo is the member's, shared with its taker, and shows who took it; a coach cannot
    take a photo of a member they do not coach; a delete, a retake and an erase leave no row, no
    share and no object in the bucket once the queue drains (the test reads the bucket);
    `erasure.reapply` deletes them again; one photo per person, session and item under retries;
    location and camera metadata are gone from the stored bytes; no `rec_*` view, `query.sql`
    table, search entry, embedding, chart answer (`picture`, `profile`, `coverage`,
    `capability`), TV view answer or AI read holds a photo or its id; no staff block imports
    `expo-media-library`, and the capture part leaves no file behind after an upload or a failure.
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
    Intended balance, Phase, Aim, Progress photo, Share) and the site where it describes Programs.

## Dependencies

- **The text form removed** (branch `programs-no-text`): steps 4 and after write programs only as
  data. Steps 1 to 3 change the layout schema the removal also touches, so they start after it too.
- **Stage 83 step 5** (PR #852): step 12 changes Programs' class view that it adds.
- **Stage 56 step 3** (record files, built, PR #506): step 3a builds private photos on its store,
  typing, metadata removal, serving rules and cap. Stage 56 step 6 (a customer's upload) is not a
  need: step 3a opens its own photo upload door, and whichever of the two is built second reuses the
  other's checks.
- Stage 41 and ADR 0448 (built), stage 83 step 2's coach reach (decision 8) for the coach's writes.

## Migrations and numbers

No core migration expected for steps other than 3a: the new objects are the pack's and come from the
reconciler. *Amended 2026-12-09:* step 3a needs one core migration (`core_photo`,
`core_photo_share`, the deletion trigger and the share's index), which takes the next free number
at build time. ADR 1191 is step 3a's (private photos). ADR 1190 (training types,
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
| 3a | Progress photos (private photos, a photo kind of assessment) | `packages/core` (photos, seam, route, erase), `packages/db`, `packages/ui` capture part, Programs, session blocks, Person page |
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

Steps 1 to 3 touch the layout and the session blocks: one after the other. Step 3a follows step 3
(it adds a kind of assessment and the session blocks' photo item) and can run beside step 4 and
after it. Step 5 can run beside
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

## Online programs (step 19, amended 2026-12-12)

*Amended 2026-12-12:* the owner decided online programs, a person's numbered sessions and how
programs are reused in the interview of 2026-12-12. These are decisions 32 to 39. They follow
decisions 28 to 31, which record the builder's design from the same interview. Step 19 builds
what they need, after step 2.

### Decided by the owner (2026-12-12)

32. **A program's kind gains Online,** besides a class's and a person's own. An online program is
    done by people on their own, each from the day they join.
33. **Its sessions are numbered** (Session 1, 2, 3), not named for weekdays. Each person starts the
    day they join, so there are no class days.
34. **Each person picks their own starting level** on a progression item, from each level's video
    and its standard to move on.
35. **The builder shows "Members at this level"** beside each level, as it shows the class's
    counts for a class program.
36. **Setting one up** asks for: its name; whether it starts from the program library or blank;
    sessions a week; where it is done (home or gym); how the starting level is set (each person
    picks, a test on day 1, or everyone at level 1); and its weeks and phases.
37. **It is sold as a course** (the Courses pack), in every way a course is:
    - bought once;
    - in a bundle;
    - a subscription to all online programs, with a free trial (the existing course plan);
    - included with a gym membership (Memberships);
    - coached online: one person's program billed monthly, with check-ins. This needs its own
      design later and is not part of step 19.

    Joining makes an assignment for that person, starting that day.
38. **A person's sessions are numbered** (Session 1, 2, 3) and done on any day. This holds for a
    person's own program as well as an online one.
39. **Programs are reused, never grouped automatically.**
    - Starting from another program makes a linked copy, which records the program it was
      copied from.
    - "Save to library" makes a named program to reuse.
    - A library program can be given to several people unchanged.
    - The start tile is called "Program library".

### What step 19 builds

- **The kind.** Stage 42 already shipped a program kind for an online course's sessions, stored
  as `course`. That kind is the online program. Everything a person reads calls it **Online**,
  and its stored key stays `course`. The platform has no rename for a select's option, and a
  migration of pack records is not worth a label.
  `programSave` takes `online` as well as `course`. An online program is assigned to a person,
  never to a class type.
- **Set-up on the program:** `sessionsPerWeek` (1 to 7), `where` (`home`, `gym`) and
  `startLevel`:
  - `pick`: each person picks;
  - `test`: a test on day 1, which needs step 3's assessments and is refused until step 3 is
    built;
  - `first`: everyone starts at the item's first level.

  Weeks and phases are the layout's (phases with step 4).
- **Numbered sessions.** Assigning an online or a person's own program makes its sessions in
  order, each with a `number` (1, 2, 3 …).
  - Each session's date is only a suggestion, spread over `sessionsPerWeek` from the start.
  - A person may do any session on any day.
  - `today` answers a person's next session not yet done, plus any marked done that day. A
    class program's sessions stay dated to the class's days.
- **Joining.** Courses already assigns a course's session programs to a student from the day they
  open it (stage 42, step 6), and that is the joining. Access comes from:
  - a bought course;
  - a bundle;
  - a course plan subscription;
  - a membership: new. The host's `subscription` access source may name a plan object of
    another extension that the declaring extension lists as optional. The business chooses which
    membership plans include online programs (a Courses setting). A plan that is not chosen, or
    an extension that is not installed, gives nothing. Platform work, with an ADR.
- **The starting level, picked.** `levelPick { progressionId, level }`, for a member.
  - It sets their starting position once, only on a progression that an online program assigned
    to them names, and only where that program's `startLevel` is `pick`.
  - A position already set is the level operations' to move (step 2).
  - It reads each level's exercise video and `moveOn`.
  - The pick is a move (`reason: "set"`, `byRole: "member"`).
- **Counts.** `levelCounts` answers an online program as it answers a class: the people it is
  assigned to (active), counted at each level.
- **Reuse.**
  - `programCopy { programId, title? }` makes a working copy whose `copiedFrom` names the program
    it came from.
  - `library` (yes or no) on a program marks it "Save to library"; the builder's start offers
    the "Program library".
  - Assigning one library program to several people is `assign`, as now.

### Acceptance criteria (step 19)

19. **Step 19, online programs.**
    - The Online kind, `sessionsPerWeek`, `where` and `startLevel` on a program.
    - Numbered sessions for online and person's programs, and `today`'s next session.
    - The `subscription` access source reaching chosen membership plans (ADR).
    - `levelPick`, `levelCounts` for online programs, `programCopy` with `copiedFrom`, and
      `library`.
    - The builder's minimum to set these up. Its look is the sheet's.

    Tests:
    - A student who buys an online course, holds a bundle with it, subscribes to the course plan,
      or holds a chosen membership plan is assigned its program from that day. One on a plan
      that is not chosen is not.
    - Sessions are numbered and the next one is today's.
    - A member picks a starting level once, only where the program says `pick`, and moves it
      afterwards only as step 2 allows.
    - `levelCounts` counts an online program's people.
    - A copy names its source.
    - A library program given to two people is one program with two assignments.
    - A `test` start is refused until step 3 is built.

    The screens with no agreed frame are listed in its pull request and not built: the online
    set-up page, the member's level picker, and the library start.

## Class programs follow the timetable (step 20, amended 2026-12-13)

*Amended 2026-12-13:* in the interview about the program builder, the owner decided how a class
program meets the timetable. These are decisions 40 to 45, recorded in ADR 1290. Step 20 builds
them.

### Decided by the owner (2026-12-13)

40. **A class program's week has sessions numbered 1, 2, 3, each with an optional name.** No
    weekday. One session a week is the common case; blocks inside keep their letters (A1, A2).
41. **Each weekly class in the timetable runs one session number** of its class type's current
    program: Tuesday's Handstands runs 1, Thursday's 2, Saturday's 3. A class type with one
    session a week runs it at every class, with nothing to set.
42. **A class type's programming is a queue of programs, each from a start week.** When one ends
    the next starts. With nothing queued the classes run without a program, and the programs list
    says so.
43. **Two different programs on one class type in the same week are left out** for now.
44. **People read "Handstands 1 · Press day"**, the name leading where there is one. A class type
    with one session a week reads only "Bodyweight".
45. **Live programs move across once:** each week's sessions numbered in weekday order, the
    series set to match, checked by a person before publishing.

### What step 20 builds

- The session `number` and optional `name` in the layout for class programs; `day` kept read only
  for old versions and refused on new class saves once the move is done.
- A Programs field on `bookings.series`: the session number the class runs (empty is 1).
- The class type's queue: `assign` for a class type adds the program at a start week; the class
  type's programs page lists the queue, the current program and the classes whose number the week
  lacks.
- `classToday` and `screenClass` answer a class by its series and date, from the queue's current
  program and week.
- Coverage (chart F) reads the session each series runs.
- The one-off move of live class programs (decision 45), as a script a person runs and checks.
- The builder's week and session picking as ADR 1300 draws it (decision 46); the rest of the
  builder is step 21.

### Acceptance criteria (step 20)

- A one-session class program runs the same session at every class of its class type that week.
- A three-session program runs session 1, 2 or 3 at each class as its series says.
- Queuing a second program from a later start week switches the classes over on that week.
- A class whose series names a number the week lacks runs no session and is listed on the class
  type's programs page.
- A person's past sessions and logged sets read as before.

## The class program builder (step 21, amended 2026-12-13)

*Amended 2026-12-13:* the owner designed the builder for class programs one step at a time in the
interview of 2026-12-13, Hevy-like and subtle: the interface shows what things are, with no words
explaining them. These are decisions 46 to 58, recorded in ADR 1300, with the mockups in
`.kim/mockups/class-builder-*.html` and the plan in `.kim/plans/2026-12-13-class-program-builder.md`.
Step 21 builds them.

### Decided by the owner (2026-12-13)

46. **Getting around:** the program's phases as a strip of week tiles across the top, then the
    week's sessions as numbered pills with their names. Two screens a tap apart: the session and
    the whole program.
47. **Phases are the gym's labels,** like Trello: one list for the gym (name, colour, optionally
    what it's for), picked on the strip, the same in every program, edited once for all. Deleting
    one in use asks which replaces it. A new gym starts with Base, Build, Peak, Deload and Test.
48. **Repeats look looped:** a phase's first week solid, its repeats striped with ↻; a striped week
    can be made different, which splits it off as a copy.
49. **Editing the weeks:** "+" at the end and between phases; the phase menu (rename, colour,
    number of weeks, make a week different, duplicate after, delete); drag a phase by its name.
50. **Reordering** in a reorder view (⇅): blocks by their letter, exercises within and across
    blocks; letters renumber; dropping below every block makes a block and an empty block goes; in
    a repeating phase it applies to every week. Dragging over a session or week holds 0.7 s with a
    filling bar, then opens it; dropping outside goes back.
51. **Progressions:** always every level. Level bars under the name, solid from the library (with
    a tint and a link icon, folded at first), outlined for a program's own. Editing a library
    exercise offers changing the library or making a copy; "Save to library" promotes a program's
    own.
52. **The exercise card** is a summary that opens to edit. **No weights in class programs;** % of
    best and RPE are optional, per set.
53. **Editing an open card:** a set table; the column's name picks reps, time or distance; "+" in
    the header adds % of best, RPE or tempo; changing set 1 changes the matching sets below; rest
    from the clock; a note members see and a coach-only note; "Change by round" in a rounds block.
54. **Adding:** a search where the card goes, the full picker one tap away; a new card starts with
    the exercise's last-used sets.
55. **Blocks:** exercises done together joined by a blue line; kinds Rounds, Every minute, AMRAP,
    Intervals, For time (optional cap), Practice, Ladder and Death by, each with a tooltip.
56. **Sessions:** added to and deleted from every week; dragging a pill renumbers; the warm-up is
    its own card above A with no letter, folded, and can be a saved warm-up.
57. **The whole program:** a grid of phases across and sessions down, each cell its blocks and
    exercises, repeats as thin striped columns; a cell opens the session, a session's pill shows
    its exercises across the weeks.
58. **Empty, saving and the phone:** a new program opens straight in the builder (no set-up
    steps); a search with no match offers "Create", adding the exercise to the bank by name; the
    working copy saves as you go and a live program's changes wait for Publish, which lists them
    with Discard; one undo for the page; on a phone everything works, "+ Block" is a sheet with
    each kind explained, long-press reorders, and the whole program is a list of weeks.

### What step 21 builds

- First, the frames: each screen drawn in FigCraft from the library's components, from the
  mockups, and agreed by the owner before it is built (done 2026-12-13; FigCraft was retired on
  2026-12-23, ADR 1830).
- The gym's phase list (a Programs object with name, colour and purpose, five seeded), a program's
  phases by reference to it, and "made different" on a repeated week.
- A block's kind and settings, a card's two notes, the measured column (reps, time, distance) and
  the optional % of best, RPE and tempo columns in the layout schema, with its migration; class
  programs refuse a load.
- Saved warm-ups, reused by reference.
- The session screen, the reorder view with spring-loaded drops, the open card, the search and
  picker, "+ Block", sessions, the whole program and its one-session view, empty states, saving
  and Publish with its list of changes, and undo; the phone layouts.
- "Create" through the bank's own operation.

### Acceptance criteria (step 21)

- A coach builds a three-session, eight-week class program with looped phases from an empty start
  without leaving the builder, on a computer and on a phone.
- Renaming a phase in one program renames it in every program that uses it.
- Reordering in a repeating phase changes every week of it; undo puts it back.
- A library progression's exercise changed in the library shows changed in every program using it;
  a copy does not.
- A live program's edits reach no class until Publish; Publish lists them; Discard returns to the
  live version.
- A class program refuses a set with a load.

## Who has a program, and progressions in the bank (step 22, amended 2026-12-16)

The owner, reviewing the Programs slice on 2026-12-16: "Who has what" felt like the assignments
table drawn as a screen, and progressions are "just part of the exercise bank". He agreed the
mockups in `.kim/mockups/gym/programs-changes/` the same day (drawn from the shared parts:
`apps/screens/waiting/programs/`).

### Decided by the owner (2026-12-16)

59. **The Who has what place goes.** The programs list says who has each program, and a program's
    "Who has it" opens a side panel: each person or class who has it now, where they are in it and
    its dates, with End; those who had it before; Assign at the foot.
60. **The members list shows each person's program:** a Program column (what they follow and where
    they are in it, in red when it ends within two weeks) and a filter "No program, or ending
    soon", the job the Who has what list did.
61. **The Progressions place goes.** A progression is listed in the exercise bank with its levels;
    a filter shows exercises, progressions or both; opening one shows its levels in the side panel
    an exercise uses, and "Add progression" sits beside "Add exercise". On a phone the filters are
    one Filter button.
62. **A class program's assignment shows its class** (the class type) as its "who", with its week.

### What step 22 builds

- The programs list's "who" and the Who has it panel, over `programs.assignment` (End and Assign
  are the existing operations).
- A column and a filter that a pack gives another object's list (platform: a list extension
  declared by the pack, read through operations, never the database); Programs gives the members
  list its Program column and filter.
- The bank with progressions in it, its filter and the side panel.
- The gym's menu loses "Who has what" and "Progressions" (`products/gym/product.ts`, the
  `product-gym` skill and the docs site in the same PR).

### Acceptance criteria (step 22)

1. The built screens match the agreed mockups at 1280 and 390.
2. No gym menu place lists `programs.assignment` or `programs.progression`.
3. The members filter finds a person with no live assignment and one whose ends within 14 days;
   a coach sees only their own clients (ADR 0889).
4. `cos ext check packs/programs`, `cos ext test packs/programs`, `pnpm lint`, `pnpm typecheck`,
   `pnpm test`; the e2e journey "a coach finds a member with no program and assigns one" passes.

## Decided by this spec, open to override

- **The ten types are a fixed list in the pack,** with their behaviour in one table the host reads.
- **A set counts 1 to its main type and 0.5 to its second.** Body areas split a set evenly.
- **Progressions, assessments and goals are records; phases and aims are in the layout,** so they
  are versioned with the program and copied into sessions.
- **A position is one row per person and progression, and its history is its moves.**
- **A member moves their own step up one, or back one;** any other change is a coach's.
- **A result never moves a step** (decision 4: it only measures).
- **A photo is in core, not a Programs record, and a photo assessment writes no result row,** so
  that nothing which reads records or results can reach a photo (decision 22).
- **A coach is told of a share by a notice with no picture.**
- **A photo read is a 60-second ticket for one viewer.**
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
- **A phone can keep what an app shows it** (a screenshot, an operating system's own caches). The
  app keeps no copy and asks the system not to cache; a screenshot is the person's own act, and
  is not prevented.
- **The first customer upload door** widens what the host takes from the public internet; it takes
  only pictures of a signed-in member's own, typed from the bytes and with metadata removed, within
  the cap.

## Status

Spec agreed (2026-12-09). Each build step changes its own line here (CONTRIBUTING.md, Working in parallel).

Amended 2026-12-09: the owner added progress photos as step 3a, after assessments (decisions 19
to 22); no other step's number or needs changed. He then confirmed its open points (decisions 23
to 27).

Amended 2026-12-13: class programs follow the timetable (decisions 40 to 45, step 20, ADR 1290).

Amended 2026-12-16: who has a program is shown on the program and on the members list, and
progressions join the exercise bank (decisions 59 to 62, step 22). The class type's queue page and
the session picker left by step 20 (#911) are built in stage 99 step 7.

Amended 2026-12-13: the class program builder (decisions 46 to 58, step 21, ADR 1300); decision 29's
look gives way to it for class programs.

Amended 2026-12-12: a progression's rung is a level, not a step; the builder's design is the
sheet; programs for one person and online and how online programs are sold are decided (decisions
28 to 31). No step's number or needs changed. The sheet's look, the new program page and the read
of where one person stands on an exercise (`x.programs.standing`) were built beside the steps
(ADR 0448, amended 2026-12-12), and step 2's progression item is drawn as the sheet's ladder.

Amended 2026-12-28 (issue #1434): a library progression's level holds one to five exercises, as a
typed level does, and both kinds of ladder hold up to 12 levels (ADR 1270). No step's number or
needs changed.

- **Step 1** — built — PR #900 — Training types and body areas: the fixed lists with their behaviour (`training.ts`), `type`, `secondType` and `area` on an exercise (`bodyAreas` renamed `joints`), the platform's `differ` rule, `exercisesUpsert`, the bank's types, filter and "No type" list, ADR 1270

- **Step 2** — built — PR #901 — Progressions and each person's level: `programs.progression`, `position` and `move`; the layout's progression item resolved per person in `today`, `sessionGet`, `classToday` and `screenClass`; logged sets keep the level; `progressionWrite`, `levelSet`, `levelMove`, `levels`, `levelCounts` (the spec's step operations, named for levels); a minimal builder card; the Progressions library screen not built (needs an agreed frame); ADR 1270 amended

- **Step 3** — not built — needs: step 2 — Assessments and results

- **Step 3a** — not built — needs: step 3, stage 56 step 3 — Progress photos (private photos in
  core, a photo kind of assessment, upload-only capture): added 2026-12-09, decisions 19 to 22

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

- **Step 19** — built — PR #904 — Online programs: the Online kind, numbered sessions, joining from a course sale or access (a membership too), levels picked by the member (`levelPick`), reuse (`programCopy`, `library`), the `subscription` source reaching chosen membership plans; set-up page, level picker and library start not built (need agreed frames); ADR 1280

- **Step 20** — built — PR #912 — Class programs follow the timetable: numbered sessions, each weekly class runs one, a class type's queue of programs, the move of live programs (added 2026-12-13, decisions 40 to 45, ADR 1290): numbered sessions (a weekday refused on a class save), `programs.sessionNumber` on `bookings.series`, the queue through `assign`, `classToday` and `screenClass` by series and date, `classQueue`, `classMove`; the class type's queue page and each class's session picker not built (no frames yet, #911)

- **Step 21** — built — PR #912 — The class program builder (added 2026-12-13, decisions 46 to 58, ADR 1300; frames agreed 2026-12-13 in `design/apps/gym.figcraft`, "Class builder"): phases as the gym's labels, looped repeats, the reorder view with spring-loaded drops, cards that open, block kinds, sessions and warm-ups, the whole program and one session across the weeks, saving with Publish and its changes, one undo, the phone; class programs only (one person and online keep the sheet until redrawn)

- **Step 22** — not built — needs: step 21 — Who has a program on the program and the members list, progressions in the exercise bank (added 2026-12-16, decisions 59 to 62)

## Questions for the owner

None open. His answers are decisions 14 to 18 and, for progress photos, 23 to 27 under "Decided by
the owner".
