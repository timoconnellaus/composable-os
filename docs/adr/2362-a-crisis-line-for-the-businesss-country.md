# ADR 2362: A crisis line for the business's country

Status: accepted, 2026-12-26 (stage 176).

## Context

Under the last question of a weekly update there is always "If you're not OK, talk to someone now",
with the country's crisis line. The owner's rule is that a machine tells the coach nothing about it.
A number typed into a screen would be wrong in the next country, and nobody would check it.

## Decision

1. **The host ships the lines as data** (`packages/core/src/help-lines.ts`): Australia, New Zealand, the
   United Kingdom, Ireland, the United States and Canada, each checked against the service's own page, with
   the date it was checked.
2. **`settings.helpLine`** answers the one for the business's country: its name, number, website and the
   country's emergency number. A country not on the list, or none set, gets the directory at
   findahelpline.com, which lists every country's.
3. **It is the same for everyone who asks,** and nothing is kept about who did. Pressing it is between
   the person and their phone. No answer is read by a machine to decide whether to show it: it always
   shows.
4. The business cannot change or remove it.

## Considered

- **A setting for the number.** One typed wrong would be found out by the person who needed it.
- **Showing it only after certain answers.** Something would have to read how a person feels and judge
  it, and it would be wrong in the way that matters most.

## Consequences

- Adding a country is a line of data and a check of the service's own page. The numbers need checking
  again now and then: the file says when they last were.
