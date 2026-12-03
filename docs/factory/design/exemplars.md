# Exemplars

Screens the owner considers well designed: in this product, or anywhere. Designers and critics
compare their work with these. Concrete examples teach taste better than principles.

Add one with a screenshot in `docs/factory/design/exemplars/`, and a line on what makes it good:

- `exemplars/<name>.png`: what it is, and why it's good (the one thing to learn from it).

The first five were chosen by the owner on 2026-12-03. Each meets the rules in
`docs/ui-rules.md` and `docs/screen-standards.md` with nothing to excuse. Between them they cover
two day's-work screens in the app, a wide desktop screen, a phone screen in the member app and a
client-facing web page. No screen is a pattern binding yet (stage 86), so these are reference
pictures. Replace them as the patterns arrive.

- `exemplars/today-1280.png`, `exemplars/today-390.png`: **Today**, the owner's day (`apps/app`,
  `/`). It opens on now. The day's numbers are tiles you can tap, with one red mark where something
  needs attention, then the tasks left, each ticked in one tap. Learn: lead with what matters
  now, and use colour only for what needs you. (U1, U12, U20, D1 to D4.) The pictures stop above
  "Waiting for you", whose approval card showed a record id in the demo (U14).
- `exemplars/tasks-1280.png`, `exemplars/tasks-390.png`: **Tasks**, grouped by when they are due
  (`/tasks`). Overdue, today, this week and later, with counts. The only colour is the overdue
  date, and the phone layout is the same screen, not a squeezed table. Learn: calm grouping
  beats a table. (U12, U20, U24, U34, D1, D3, D4.)
- `exemplars/roster-week-1440.png`: **Roster week**, with a shift open (block `rostering-week`).
  It uses the desktop's width to show the whole week. Colour shows only what is wrong (nobody on
  it, away, not qualified), with the fix beside it, sorted by who could take the shift. Learn:
  use the width, and put the fix next to the problem. (U9, U12, U17, U30, U34.8, D1, D5.)
- `exemplars/lesson-player-native-390.png`: **A lesson in the member's app** (block
  `courses-native-player`). One clear main action: the video with "Resume from 3:34", short
  readable teaching text, then Mark as done with the next lesson under it. Learn: one main action,
  and a clear order. (U6, U10, U21, U22.)
- `exemplars/course-catalogue-1024.png`: **Course catalogue on the website** (block
  `courses-catalogue`). It looks designed, not generated: picture tiles with level, lessons and
  price, a filter by theme, and bundles kept apart below. Learn: a client-facing page should look
  made for the business. (U6, U9, L1, L2.)
