# ADR 2140: What the public reads can follow a setting

Status: accepted, 2026-12-25 (stage 154). Amends [ADR 0438](0438-the-public-scope.md) (conditions
on a public read) and [ADR 0433](0433-what-outsiders-are-told-about-places.md) (`show`).

## Context

A pack's object says which of its records the public reads, and that is fixed in the pack. Three
things a gym asks for could not be said: "keep this class off the website but let members see it",
"our timetable is for members only", and "show how many places are left only when it is nearly full".
Each could have been done in the timetable tool. The records would still have answered anyone who
asked for them another way.

## Decision

1. **A condition may bind visitors only.** `visitorsOnly: true` on a `public.when` condition holds
   for a caller who is not signed in. A signed-in customer reads the record whatever it says. It is
   refused on any read but the public's.
2. **A condition may test a setting.** `{ setting: "timetableFor", in: ["everyone"] }` names a select
   setting of the same pack. The host reads what the business stored, or the setting's default.
3. **A tick box may sit on the record pointed to.** `is` now takes `via`: a class is public while its
   class type's `offWebsite` is not ticked. A class with no class type counts as not ticked.
4. **A setting may choose how places are told.** `capacity.showSetting` names a select setting whose
   options are some of `exact`, `low` and `availability`. `show` stands while it is empty, and `lowAt`
   is the number for "nearly full".
5. **The host holds it for every read.** These are part of the one public scope (`publicScope`), so a
   list, a get, a search, a relation's title, the places count and a pack's own tool all follow it.

"Members" here is anyone signed in as a customer. Whether somebody has a membership is not asked: a
gym that hides its timetable from passers-by still wants a new customer to see it before they pay.

`x.bookings.timetable` binds classes. A class type's name and its stream stay readable by the public,
as before, because the forms and the join page name them.

## Consequences

Nothing changes for a gym that sets nothing. There is no migration: a setting and a tick box are pack
data. A visitor to a members-only timetable reads an empty list, and the website says to sign in.

## Considered

- **Checks in the timetable tool.** `public.list` on the class would still have answered.
- **A new audience, "member".** It would mean a third copy of every read rule, for two conditions.
