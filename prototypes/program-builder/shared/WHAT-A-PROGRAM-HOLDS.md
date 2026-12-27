# What a program holds

The facts only. The exact shape is `packs/programs/layout.ts` (types from `SetTarget` to `Layout`),
and `demo-program.json` is written in it.

- **A program** has a title, a kind (one person, online, or class) and up to 52 **weeks**.
- **Phases** (Base, Build, Peak, Deload, Test) each cover a run of weeks and never overlap. A gym has one list of them.
- **A week** has up to 14 **sessions** (days). A week after its phase's first may *repeat* that first week; it then has no sessions of its own until it is made different.
- **A session** has an optional name, focus, notes, a **warm-up** (words, exercises or both; no letter) and up to 10 **blocks**.
- **A block** has a letter, an optional name, how its load or reps change over the rounds in words, notes, up to 12 **items**, and an optional kind with settings:
  rounds (count, rest) · every minute (every N minutes, total) · as many rounds as possible (minutes) · intervals (rounds, work, rest) · for time (optional cap) · practice (minutes) · ladder (from, to, step) · death by (start).
- **An item** (A1, A2) is one of: exercises for everyone (1 to 5 done together); levels 1 to 5, possibly with gaps, each one exercise, several together, or alternatives; or a **progression** (an ordered list of harder exercises, each person doing their own level, with sets for each level).
  A superset is two or more items in one block, done in turn.
- **An exercise** has 1 to 12 **sets**, "each side", a note members see, a separate note only coaches see, and an optional target in the coach's own words. In a rounds block it may have one amount for every round or a different one each round.
- **A set** counts reps (or a range, 8 to 12), time, a hold, a distance, or as many as possible. It may carry weight (kg, in quarters), % of best, RPE (1 to 10 in halves), tempo (four characters, 31X1) and rest (seconds). Sets of one exercise may differ.
- **A class program carries no kilograms.** It uses % of best or RPE. One person's and online programs may carry kilograms.
- Changing a program is ordinary: coaches add, move, copy, swap and remove every one of these, at every level.
