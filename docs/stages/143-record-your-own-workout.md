# Stage 143: Record your own workout

Read first: [`AGENTS.md`](../../AGENTS.md), [`skills/product-gym/SKILL.md`](../../skills/product-gym/SKILL.md),
ADRs [2030](../adr/2030-records-only-their-customer-and-their-coach-read.md),
[2031](../adr/2031-a-packs-settings-in-a-customers-call.md) and
[2032](../adr/2032-a-members-own-workouts.md) (this stage's shape), ADR
[0448](../adr/0448-programs-the-layout-assignments-and-the-log.md) (sessions and sets), stages
[41](41-programs.md), [93](93-program-building.md) and [101](101-programs-for-clients-and-online.md);
the drawings in [`.kim/mockups/gym/own-workouts/`](../../.kim/mockups/gym/own-workouts/)
(`mock.html#record-a-workout`, `mock.html#set-up-a-workout`); code: `packs/programs/own.ts`,
`packs/programs/own-tools.ts`.

Status: **spec agreed** (owner, 2026-12-25). Progress is in the Status section.

## Goal

A member presses Start a workout, picks exercises, ticks off sets and saves it, with no program and no
coach. They can keep it to do again, or set one up for another day.

## What a member sees

- **Training**: a workout set for today or later at the top, the weekly goal ("2 of 3 workouts",
  "5 weeks in a row"), "Start a workout", then "Your workouts".
- **Start a workout**: New workout; Set one up for later; Do one again, newest first.
- **Add exercises**: search, Recent, All, a tick on what is picked, "Done (3)". With no match: Add
  "Zercher carry", your own exercise.
- **The workout**: each exercise a card with the set number, last time, the numbers and a round tick.
  "+ Set" copies the row above. A tick starts the rest timer. Exercises are dragged into order. The
  numbers follow the exercise: kilograms and reps, reps, time, or distance.
- **Workout done**: minutes, sets, "Best yet" beside a new best, a name, "Keep it to do again".
- **Set one up for later**: a name, a day, the exercises and their sets.
- History and Progress count these with the rest.

Closing the app part-way loses nothing: the workout is kept on the phone at every press and sent when
there is signal.

## Who reads it

The member, and the coach they are with now, who sees "Lower body, own workout" beside the week's
sessions. No other member, coach or staff account, an admin included. When the coaching ends, so does
the reading. What a member keeps to do again, and their goal, are theirs alone.

## Settings (Programs)

| Setting | Choices | Starts as |
| --- | --- | --- |
| Members can make their own workouts | on, off | on |
| They can add an exercise you don't have | on, off | on |
| Weekly goal to begin with | 1 to 7 | 3 |

## Not here

Recording on the website (it shows own workouts in History, Progress and the coach's view), made-up
own workouts in the demo gym (staff cannot make one, ADR 2030), challenges that count workouts, tests and scans, and a coach changing a member's own workout.

## Acceptance criteria

1. A member with no plan, no program and no coach records a workout from an empty screen in under ten
   presses for two exercises.
2. Closing the app midway loses nothing; a save sent twice, late or by two at once logs each set once.
3. Another member, and a coach who isn't theirs, can't read it by any tool or address.
4. Their coach sees it in the client's training; when the coaching ends, access ends.
5. Finishing one on the same day as a program session leaves both.
6. Erasing the person removes their workouts and own exercises.
7. The bank's exercises stay visible to every member, and a member's own never shows in the bank.
8. Each setting does what it says, and a gym that changes none has the values above.

## Migrations and numbers

ADRs 2030 to 2039, migrations 2230 to 2239. No migration was needed: the fields and objects are the
pack's.

## Suggested build order

1. Private records, and a pack's settings in a customer's call (the host)
2. The pack's fields, objects, settings and tools
3. The phone's screens
4. The web's history, progress and coach's view, and the docs

## Status

- **Step 1** — in progress — branch `claude/project-thread-5sr9qc` — Private records and a pack's settings in a customer's call

- **Step 2** — in progress — branch `claude/project-thread-5sr9qc` — The pack's fields, objects, settings and tools

- **Step 3** — in progress — branch `claude/project-thread-5sr9qc` — The phone's screens

- **Step 4** — in progress — branch `claude/project-thread-5sr9qc` — The web's history, progress and coach's view, and the docs
