# Stage 172: Tests, scans and goals

Read first: [`AGENTS.md`](../../AGENTS.md), [`skills/product-gym/SKILL.md`](../../skills/product-gym/SKILL.md),
ADRs [2320](../adr/2320-a-private-record-their-coach-may-write.md),
[2321](../adr/2321-body-scans.md) and [2322](../adr/2322-tests-results-and-goals.md) (this stage's
shape), ADRs [2030](../adr/2030-records-only-their-customer-and-their-coach-read.md) and
[2100](../adr/2100-members-files-are-their-own-store.md), stages [93](93-program-building.md) and
[143](143-own-workouts.md); the drawings in
[`.kim/mockups/gym/tests-scans-goals/`](../../.kim/mockups/gym/tests-scans-goals/)
(`mock.html#see-progress`); code: `packs/programs/results.ts`, `packs/programs/results-tools.ts`,
`packs/programs/client/results.ts`.

Status: **spec agreed** (owner, 2026-12-25). Progress is in the Status section.

## Goal

A member sees whether training is working: the gym's tests, whole-workout results, a graph for each number
off a body scan, and a goal with how far along it is. Their coach sees the same for the people they
coach.

## What a member sees

Training, Progress has four parts: Lifts, Tests, Scans and Goals. Tests shows once the gym has a test
or the member has a result, Scans once the gym turns scans on or the member has one.

- **Tests**: each of the gym's tests with their best, their latest, a graph and "Next test, week of
  1 Mar". They add a result unless the gym says a coach does. A faster time is the best where lower is
  better.
- **A whole workout**: on a session done for time or for as many rounds as possible, the time or the
  rounds and reps, the weight used, "As written" or "Changed", and what they did last time.
- **A set at 70%** reads "72.5 kg".
- **Body scans**: "Only you and your coach see these." The first, middle and latest side by side, a graph for
  each number, and each scan with its picture or PDF, which they can delete.
- **Goals**: words, or a number by a day, with how far along. Reached: "You did it", and it stays in
  the list.

A coach has the same in the phone app and on the web, from a client's training.

## Who reads it

- **Tests and results**: the member, and the staff who read training, as for logged sets.
- **Body scans and goals**: the member, and the coach they are with now. No other staff account, an
  admin included, no list, search, export, board or AI. When the coaching ends, so does the reading.
- **Under 18**: no body scans.

## Settings (Programs)

| Setting | Choices | Starts as |
| --- | --- | --- |
| Tests | the gym's list: name, measured in, which is better, again every so many weeks, only coaches add results | none |
| Body scans | on, off | off |
| Body scan numbers | tick the ones used, add its own | weight, body fat and muscle ticked; waist and visceral fat listed |
| Members add their own scans | on, off | off |
| Round weights to | 1 kg, 2.5 kg, 5 kg | 2.5 kg |

Body scans stay off for a real gym until a lawyer has looked at them as health information (issue
#1155). The setting says so.

## Not here

Leaderboards (piece 44), watches, food diaries, training zones, before and after photos, a target
weight, a colour or a message about a body number, reading a scan with AI, and a scan's picture on the
member's website (the numbers show there; the picture opens in the phone app).

## Acceptance criteria

1. A coach who stops coaching somebody can't open their scans. The front desk and an admin never could.
2. 70% of a best of 102.5 kg shows 72.5 kg, to the coach and to the member.
3. A test where lower is better marks the faster time as the best.
4. Deleting a scan removes its file and its point on the graph.
5. A workout logged as a time or as rounds, with the weight and whether it was changed, shows that
   result the next time the same workout comes up.
6. A client sees each number from each scan on a graph, and the first, middle and latest side by side.
7. Nobody under 18 has a scan, whoever tries to add one.
8. A number goal is reached by reaching it and stays in the list; a goal is read by the member and
   their coach alone.
9. Each setting does what it says, and a gym that changes none has the values above.

## Migrations and numbers

ADRs 2320 to 2329, migrations 2520 to 2529. No migration was needed: the objects are the pack's.

## Suggested build order

1. A private record a coach may write, with its file, and adults only (the host)
2. The pack's tests, results, scans, goals, settings and tools, and percentages in kilos
3. The phone's screens
4. The coach's screens on the web, the demo gym's tests and the docs

## Status

- **Step 1** — built — PR #0000 — Private records a coach may write, with a file, adults only

- **Step 2** — built — PR #0000 — The pack's objects, settings and tools, and percentages in kilos

- **Step 3** — built — PR #0000 — The phone's screens

- **Step 4** — built — PR #0000 — The coach's screens on the web, the demo gym's tests, and the docs
