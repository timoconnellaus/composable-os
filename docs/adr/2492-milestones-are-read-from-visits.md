# ADR 2492: Milestones are read from visits

Status: accepted (stage 189). Builds on ADRs [2290](2290-a-visit-is-one-record.md) and
[2440](2440-counting-what-people-did.md).

## Decision

1. **A milestone is a number of visits, or years as a member.** Nothing keeps a running count: the host finds
   the visit that is somebody's 100th by its date, some minutes after it, so one taken back is not counted.
2. **It is given once** (`core_milestone`), and only for a visit in the last two days, after milestones were
   turned on. Turning them on, or bringing in old visits, gives nothing for the past.
3. **They always hear it themselves**: "100 visits!" on Home and by email.
4. **A shout-out is asked of the visibility seam when it is posted**: the person said yes in What others see,
   is not under 18, and is shown by first name and last initial. The Community pack posts it; the host only
   hands it a name it may show. With no Community pack, nothing is posted. The class list says
   "100th visit" beside the name that day, for staff (`person.listMarks`).
5. **A gift is credit with an end date, a visit to give away, or words** the desk hands over against.

## Consequences

- Somebody who says yes after the milestone was posted for others is not posted late.
