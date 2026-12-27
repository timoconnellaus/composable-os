# How the five designs tested

**An agent's time isn't a coach's.** Five AI agents did these jobs, not coaches. The seconds are worked out from what each job needed (0.28 s a key, 1.1 s to point, 0.2 s to click, 1.5 s to drag, 0.4 s to move between mouse and keys, 1.35 s a decision). Nobody was timed. Use them to compare the designs, not to say how long a coach will take.

Each agent tested two designs it hadn't made, in a real browser at 1440x900, so every design has two sets of figures. The jobs are in `shared/TEST-PLAN.md`.

Each box shows keys / clicks / drags, then worked-out seconds, for the first and second tester.

| Job | 1. 60 seconds | 2. 5 seconds | 3. No buttons | 4. One action | 5. Beats a spreadsheet |
|---|---|---|---|---|---|
| 1. Write 12 weeks × 3 days | 198/23/0, 176 s; 243/17/0, 171 s | 179/9/0, 111 s; 211/9/0, 120 s | 347/1/1, 160 s; 333/1/1, 150 s | **227/3/0, 109 s; 232/2/0, 110 s** | 228/2/0, 122 s; 205/2/0, 152 s |
| 3. +2.5 kg, weeks 5 to 8 | 5/0/1, 8 s; 0/3/0, 8 s | 0/4/0, 11 s; 0/4/0, 11 s | 0/1/1, 7 s; 0/1/1, 8 s | **0/2/0, 5 s; 0/2/0, 5 s** | 5/0/1, 8 s; 5/0/1, 8 s |
| 4. Swap an exercise in every week | 6/1/0, 7 s; 12/3/0, 13 s | 0/5/0, 13 s; 0/4/0, 11 s | 15/1/0, 10 s; 12/1/0, 11 s | 9/1/0, 8 s; 13/1/0, 9 s | 14/2/0, 14 s; 6/1/0, 7 s |
| 6. Make a superset, then split it | worked; partly | partly; worked | partly; worked, but not marked as one | partly; partly | partly; **no** |
| 7. Class session | 66/4/0, 46 s; 86/6/0, 66 s | 47/9/0, 52 s; 58/6/0, 58 s | 72/3/0, 46 s; 80/1/0, 43 s | 81/4/0, 43 s; 105/3/0, 45 s | 100/3/0, 63 s; 65/4/0, 56 s |
| 8. Remove a set, a column, an exercise, a day | 3/6/0, 23 s; 5/5/0, 22 s | 0/10/0, 27 s; 0/9/0, 24 s | 54/1/0, 36 s; 33/2/2, 36 s | 11/5/0, 24 s; 11/5/0, 24 s | 8/13/0, 46 s; 4/9/0, 29 s |

Job 8's figures don't compare exactly: some testers removed things from every week and some from one week only. Where a job 6 box says "worked", that is the tester's own verdict; in designs 1 and 2 the split still changed a rest time.

**Job 2, reading a week.** At full size every design showed the week's exercises correctly. At a quarter of the size, standing in for distance, only design 2 stayed readable. Designs 4 and 5 showed little more than the phase colours. The testers had already seen the data, so this wasn't a blind reading.

**Job 5, undo and redo.** Five changes came back exactly in designs 1, 2, 4 and 5 for both testers. In design 3 they came back exactly for one tester. The other needed seven presses for five changes made by typing, and five for changes made by dragging.

**Job 9, what fits on 1440x900 without scrolling.** Designs 1, 4 and 5 show all 12 weeks: 15 exercises × 12 weeks. Design 2 shows one week of 15 exercises. Design 3 shows one week with 22, counting the warm-ups.

## What went wrong

| Design | Best | Worst |
|---|---|---|
| 1 | All 12 weeks on one screen, and one action changes a line, week or phase | Adds climbs, tempo, notes and weights nobody asked for. A cleared note can come back |
| 2 | A week you can read from far away and edit in place | On a phone, the message bar covers Undo. Tempo, rest and notes aren't in the week view |
| 3 | Pull a number up, then across the weeks | Nothing looks pressable. A pull on a new program gave wrong weights, and `3x40m` could turn into 40 reps |
| 4 | One selection and one press changes any weeks, shown before you accept it | Superset does nothing on some blocks, and plain blocks look like supersets |
| 5 | Offers after typing fill in the other weeks | Superset joins week 1 only and repeats the exercise in the others |

Superset then Split was the most common fault: sets, rest or the block's heading changed. Undo restored them wherever a tester checked.
