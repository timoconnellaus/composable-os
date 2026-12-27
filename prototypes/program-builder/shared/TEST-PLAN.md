# The test plan

Written before any design was finished. Every tester does the same jobs in the same order with real clicks and key presses, in Chromium at 1440x900, starting each job from a fresh load unless it says otherwise.

**An agent's time is not a coach's.** An agent types instantly and reads the page's structure. So the time recorded is worked out the same way for every design, from what a hand has to do: 0.28 s a key press, 1.1 s to point at something, 0.2 s a click, 0.4 s to move a hand between keyboard and mouse, 1.35 s for each decision (the keystroke-level model, average typist). It compares the designs; it does not predict a coach.

For each job record: done, partly or not; key presses; clicks and drags; worked-out seconds; mistakes (a wrong turn, a thing that did something else than it looked like, a step undone); and what the screen showed. The first honest try counts, using only what the screen says. Then, if it failed, one more try after reading the notes, marked as such.

1. **Write** a new 12-week, three-day strength program from nothing: 4 exercises a day, the main lift getting heavier over the weeks.
2. **Read** week 6 of the demo: from one screenshot, say its days, main lifts, sets, reps and weights, and which phase. Then again from the same screenshot shrunk to a quarter (about how it looks from across a room). Count what was right out of what week 6 holds.
3. **Add 2.5 kg** to back squat in weeks 5 to 8.
4. **Swap** pull-up for lat pulldown everywhere.
5. **Undo** five different changes, then redo them. Check the program is exactly as before.
6. **Superset** two exercises that are not one, then split them.
7. **Class session**: warm-up with an exercise, then a 12-minute as-many-rounds-as-possible with three exercises, one of them in metres.
8. **Remove** a set, a column (such as tempo), an exercise and a day.
9. **Count** the exercises fully readable, with their sets and reps, without scrolling, at 1440x900 as the demo opens. Count an exercise once per day and week.

## The program in job 1

Exactly this, so the work is the same everywhere. Week 1:
- Day 1: back squat 5 × 5 at 100 kg; Romanian deadlift 3 × 8 at 70 kg; leg curl 3 × 12; plank 3 × 45 seconds
- Day 2: bench press 5 × 5 at 80 kg; barbell row 3 × 8 at 60 kg; face pull 3 × 15; Pallof press 3 × 10
- Day 3: deadlift 3 × 5 at 120 kg; front squat 3 × 6 at 70 kg; chin-up 3 × 6; farmer carry 3 × 40 m

Weeks 2 to 12: the same, with the first lift of each day 2.5 kg heavier each week. A design's own ready-made program may be used as a head start only if the result is this program; report that as a second figure, not instead.

`recorder.mjs` in this folder does the counting.
