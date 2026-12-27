# ADR 2474: What comes with a plan

Status: accepted, 2026-12-27 ([stage 187](../stages/187-free-class-and-first-weeks.md)). Builds on
[ADR 0510](0510-what-a-subscription-grants.md).

## Context

A plan gave its membership and nothing else. Gyms give a new member a first assessment, a guest pass or a
T-shirt, and staff had to remember.

## Decision

1. **A plan names what else it gives** (`sellable.recurring.grants.also`): things on sale that grant something,
   here pass types. They are given in the batch that starts the membership, marked free (ADR 2471).
2. **Each once a person.** Joining again, or changing plans, gives no second. One a plan gave can't be taken free as well
   (ADR 2471), and one taken free isn't given again.
3. **Something to hand over is words on the plan.** On a person's first membership on it, staff get a task, for
   anyone to do.
4. **The plan says it where it is sold**: "Comes with Free assessment and a T-shirt". A one to one in it is a
   button in their membership, "Book your free assessment".

## Consequences

- The words are written when the plan is saved. A pass type renamed later shows its old name there until the
  plan is saved again.
- What was given stays when the membership ends, until its own last day.
