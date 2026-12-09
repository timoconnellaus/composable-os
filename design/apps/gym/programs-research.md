# Program builders: what makes building fast for a coach

Research for the gym's program builder, 9 December 2026. Sources are the products' own help pages
and feature pages unless marked. The designs are in `../gym-programs.figcraft`.

## What each tool does

| Tool | The main screen | What is fast in it | Source |
| --- | --- | --- | --- |
| TrainHeroic | A month calendar of session cards | Drag a box around sessions, then Repeat (1 to N times), Copy or Delete from a bar at the bottom; copy and paste a session or a whole week | [Programming shortcuts](https://support.trainheroic.com/hc/en-us/articles/18156803899661-Programming-Shortcuts-Copy-Paste-Delete-and-Repeat-Sessions), [Coach playbook](https://www.trainheroic.com/coach-playbook-create/), [a third-party description](https://github.com/Theprehabapp/Tribe-Coach/pull/35) |
| TrueCoach | One day's workout as a text-like list | Cmd+Shift+K links an exercise to the one above as a superset, and the labels (A1, A2, B1) are written for the coach; Cmd+C copies a workout; shift-click picks a range of days; paste works across clients and programs | [Creating a superset](https://help.truecoach.co/en/articles/2403842-creating-a-superset), [Copying and pasting workouts](https://help.truecoach.co/en/articles/3047914-copying-and-pasting-workouts) |
| Everfit | The Master Planner: one grid for the whole program | Three views of the same grid: the same day across weeks, every day of one week, or chosen workouts. Sets, supersets and alternates are edited in the grid; a copied workout pastes onto many days with Shift held | [Program Master Planner](https://help.everfit.io/en/articles/10448762-introducing-program-master-planner), [Alternate exercises](https://help.everfit.io/en/articles/3365668-add-an-alternate-exercise) |
| Trainerize | A library of workouts placed on a program calendar, in phases | A workout is written once and reused; a superset is made by ticking exercises and choosing Superset | [Phased programs](https://help.trainerize.com/hc/en-us/articles/115004404763-What-is-a-Phased-Program-and-How-to-Build-One), [Supersets and circuits](https://help.trainerize.com/hc/en-us/articles/208688926-How-to-Create-Superset-and-Circuit-Workouts) |
| Hevy Coach | A list of routines in a program of up to 52 weeks | Each set has its own target: load, a rep range, RPE or time, and rest. The client's logger opens with the targets filled in | [Program builder](https://hevycoach.com/features/workout-program-builder/) |
| BridgeAthletic | Phases and blocks | Load as a percentage of a tested max, worked out for each athlete; a lift with no test borrows the max of a linked lift (front squat from back squat) | [Building with %1RM](https://blog.bridgeathletic.com/strength-training-software-leveraging-athlete-maxes-building-with-1rme), [Bridge against TrainHeroic](https://info.bridgeathletic.com/bridgeathletic-vs-trainheroic) |
| TeamBuildr | A week grid | Copy a day, chosen parts of a day or a date range; tags put A1 and A2 on exercises | [BUILD hub](https://www.teambuildr.com/build-hub), [Tags](https://blog.teambuildr.com/3-ways-to-use-tags-in-teambuildr) |
| Coaches' spreadsheets | Exercises down the side, weeks across the top | A week is the last week's column copied, with the numbers changed. Loads come from a max on another tab | [Lift Vault programs](https://liftvault.com/programs/) |

## Findings

1. **A week grid and a single day are both needed, and the best tools give both over the same data.**
   Everfit's planner is the clearest: the same day across weeks is where a coach progresses a
   lift, and every day of a week is where a coach balances the week. A calendar of cards alone
   (TrainHeroic) shows the shape but hides the numbers; a single day alone (the built screen today)
   hides the shape.
2. **Superset labels are written by the tool.** In TrueCoach a coach never types "A1": linking two
   exercises makes them A1 and A2, and reordering renames them. One key does the link.
3. **Copying is the most used action.** Every tool copies a day and a week. The fast ones also
   repeat a week N times in one step (TrainHeroic) and paste onto many days (Everfit).
4. **Progressing is copying with a rule.** Only the spreadsheets do it well: next week is last
   week plus 2.5 kg, or one more rep, or 5% more of the max. None of the products offers "copy and
   add"; coaches retype the numbers. This is where the builder can be better than all of them.
5. **A percentage of a max** matters for barbell lifts and needs a max for each person
   (BridgeAthletic, TeamBuildr). For a movement gym most work is bodyweight, holds and tempo, so
   the percentage is one way to write a load, not the centre of the screen.
6. **Dragging from the exercise bank** is in every tool, and typing the name is faster. The best
   entry is a line that completes from the bank and takes the numbers after the name.
7. **The keyboard.** Help pages name few keys (TrueCoach: link a superset, copy a workout).
   Spreadsheets win here: Tab and Enter move between cells, and a filled cell is copied down.
8. **Shorthand.** Coaches already write "3x8 @ 60", "@8" for RPE and four digits for tempo. The
   one trap is "@": a number of 10 or less after it is RPE, a larger one is a load
   ([a set parser's bug report](https://github.com/ConnorNusser/morf/pull/122),
   [workout shorthand](https://www.gymnoteplus.com/blog/workout-shorthand-explained)).
9. **The member's view** is shown beside the builder in Hevy Coach and Everfit as the phone
   screen itself, with the targets filled in. Coaches check wording and order there.

## What the design takes

- One program, three views of it: the map of weeks and days, one session as a sheet, and one
  session across the weeks.
- A1 and A2 are written by the builder; a bracket joins a superset.
- A row is one line of shorthand: the name completes from the bank and the numbers fill the cells.
- Copy a day or a week, repeat a week, and progress it by a rule in the same step.
- Load is kilograms, a percentage of a max, or left to RPE.
- The member's phone preview opens beside the sheet.
