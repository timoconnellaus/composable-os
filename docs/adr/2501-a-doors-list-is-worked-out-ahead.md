# ADR 2501: A door's list is "may they come in", worked out ahead

Status: accepted, 2026-12-26 (stage 190). Builds on [ADR 2291](2291-may-they-come-in-now.md).

## Context

A door must work with no internet, so it needs the answer before anyone asks. A second set of rules for it
would soon disagree with the first.

## Decision

1. **The same question, asked at later moments.** For each person, "may they come in now" is asked at each
   moment its answer could change in the next 72 hours: the place opens or closes, staff come on or
   leave, a plan's times, a booking, a hold's start and end, a pass's first and last day, a pause's, a debt that
   gets old enough, a health answer that is good until a day, a signature or a document that runs out, an
   adult's visit that is over, a class's check-in closing (ADR 2331), midnight. The stretches with a yes are the entry. A new rule in
   ADR 2291 is in the list with no change here; one that turns by the clock adds its moment in
   `door/moments.ts`.
2. **As a door nobody watches** is judged: the staffed hours nobody has said are taken as nobody on.
3. **Who else a door is for** narrows it: some plans, people booked into its room for their booking's time,
   or people staff added. For those, their plan is not asked about; a hold, the hours, their age, what they
   sign and what they owe still are.
4. **Within a minute.** Each minute the host reads what changed since the last: people whose own holds,
   plans, pauses, payments, documents, health checks, family or bookings changed, or who came in with them, and whether anything that decides for everybody
   did. Those people are asked about again, one person's own change before a change for everybody.
   Whatever that misses is caught within six hours, when everyone is asked again.
5. **Only what differs is sent.** Each person's entry has a count: one worked out before a change is never
   taken after it. When the connection has a newer count than the host (a database put back from a
   backup), it says so, and the host goes on from that count and sends the entry again.
6. **A door with no link** keeps its list. An entry runs for at least 48 hours, so an outage of two days
   stops nobody. After that the door closes by itself, by its own clock.

7. **One failure is one person's.** When a batch can't be worked out or told, its people are taken one at a
   time. Whoever it fails for stays due behind the others, and admins are told after 15 minutes. What the
   doors say happened gets at most 10 seconds before anyone is told, and a fault in it never stops the
   telling.
8. **Only people with a live card or code are on a list.** Opening from the app, the tablet or the desk
   is asked about as it happens, so nobody else needs working out ahead (`core_door_entry`).
9. **Doors open only while the location's way in is "Linked doors".** Changed back, every entry there is
   taken away within a minute.
10. **A child who comes with an adult** (ADR 2270) opens a door only once that adult is in. Coming in is a
    change and not a moment: the doors hear of it within a minute, and let the child in for the three hours
    the adult's visit lasts. With the door cut off from us, the adult lets the child in.
11. **What is asked only when booking is not asked here**: an emergency contact is one (ADR 2383), so nobody
    is locked out for the want of it.

## Consequences

- One person costs about a tenth of a second and 60 reads, because the answers people share (the hours, a
  plan's times, a document) are read once for each batch. The host spends up to about 40 seconds of each
  minute on it, so a change for everybody reaches some 400 people with cards in the first minute and the
  rest in the next ones. A change to one person goes first, and keeps to the minute.

- Someone stopped while a door can't be reached keeps getting in there until it can. Staff see which door
  and since when, and admins are told after 15 minutes.
- With the connection removed or paused the host can tell the doors nothing. They go on by their last
  list for up to 72 hours, also for someone stopped since. Whoever removes it takes people off at the lock
  company too.
- Times are sent as dates, not as a week that repeats. A company that takes only a week can be given
  these: they never cover more than one.
- The work grows with the people who hold something. A change for everybody is spread over the
  following minutes when there are many.
