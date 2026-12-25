# ADR 2052: Public holidays ship as data

Status: accepted, 2026-12-25 (stage 145). Builds on ADR
[2050](2050-opening-hours-and-special-days.md).

## Context

An owner should not have to remember Labour Day. The dates differ by state, move each year, and are
published a year or two ahead by each government. A lookup from another company's service would be a
new outside call, on every host, for a list of about a dozen dates a year.

## Decision

**The dates are a file in core**, `packages/core/src/opening/holidays.ts`, copied by hand from the
government pages it names, with the day they were read. It holds the Australian states and
territories, New Zealand and the nations of the United Kingdom.

- **A region says how far its list goes** (`until`). Past that, nothing is listed. A date is never
  worked out from a rule: governments move them, and a wrong one shuts a gym on the wrong day.
- **Each is on the usual hours until someone changes it.** Nothing is stored for a holiday nobody
  has changed, so a new year's dates need no migration.
- **The region starts as the obvious one**: the country's, when it has one list, or the state in
  the main location's address. Otherwise the page asks. Settings can change it.
- **Left out, for the business to add as a special day**: a holiday held in one town or region
  (a show day, a provincial anniversary, regional Tasmania's), and one whose date is not yet
  announced (the Friday before the AFL Grand Final).

## Consequences

- Someone brings the file up to date once a year, when the next year's dates are published. New
  South Wales, Tasmania and New Zealand are known to the end of 2027, the rest to the end of 2028.
- A country with no list still has special days, added by hand.
