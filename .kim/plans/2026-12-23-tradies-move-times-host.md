# Tradies: moving a visit only to a time that works, the host side

The owner's answer (23 December): a visit is offered only times when its whole crew is free,
inside usual hours, with nobody away and 30 minutes clear either side of a visit at another
site. The office may go past hours, leave or the travel gap with a clear warning. A tradie may
not. Nobody is ever put in two places at once. The drawings are in
`.kim/mockups/trade/crew-app-first-version/the-crew-app.html` (Move visit) and
`.kim/mockups/trade/move-a-visit/times-that-work.html` (the office's Move sheet). The decision
is ADR 1780.

## What was already there

- The host refuses a write that puts someone in two places (`double_booked`), and a visit's crew
  moves with it in one write.
- Usual hours, time off and the roster are the host's. Jobs already read usual hours to say who
  works a day (`crewDays`), which only the person or a rosterer may read.
- Nothing answered before a write, and nothing knew about travel.

## Pieces

| # | Piece | State |
| --- | --- | --- |
| 1 | `staffing.fit` in the host: a group's shifts in a window, and for each candidate time whether everyone is inside usual hours and not away. Reasons only to a person who rosters | Built |
| 2 | A crew account may ask it only about a visit it is on | Built |
| 3 | The travel gap as a Jobs setting, `travelGapMinutes` (30 to start, 0 to 240) | Built |
| 4 | `moveTimes`: a day's times that work, the crew's other visits that day, and the next day with a time | Built |
| 5 | `moveVisit` says what a move goes against, and with `onlyIfClear` refuses it and names each | Built |
| 6 | The office's Move sheet as drawn: day, the crew's other visits, times that work, "Move anyway" | Waits for the owner's yes to the drawing |
| 7 | The phone's Move visit screen as drawn | Waits for the owner's yes, and for the phone app |
| 8 | The tradie's own move: only a time that works, no way past a caution (`moveMyVisit`, ADR 1840) | Built in the host. The phone's screen is piece 7 |
| 9 | The setting on the Jobs settings page | Not built: the page waits for the product's words |
| 10 | A text to the customer when a visit moves | Not built: the sheet says to ring them |
| 11 | Real driving times in place of the fixed gap | Later |

## Open

- Someone who schedules but does not roster, and is not on the visit, gets no times and no
  cautions: the host tells usual hours and leave only to a rosterer. Either scheduling comes
  with rostering in Tradies, or the read is opened to whoever may move the visit.
- A tradie is offered times by the 30 minute gap even where the business chose another, since
  a crew account does not read Jobs' settings. To fix with the tradie's own move (piece 8).
- A tradie sees when the others on a shared visit are booked, from yesterday to 21 days ahead,
  as the drawing shows. Times only: no site or customer of a visit they are not on.
- A shift Jobs cannot place (another pack's, or a visit the caller does not read) is treated as
  another site, so a tradie may be offered fewer times than the office for the same day.

## Checks

- `packages/core/test/staffing-fit.test.ts`, `packages/core/test/pack-role-mine.test.ts`
- `packages/core/test/pack-role-mine-retime.test.ts`
- `packs/jobs/test/move-times.test.ts`
- `apps/runner/test/jobs-move-times.test.ts` (the real host, an office account and two crew accounts)
