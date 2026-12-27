# ADR 2233: A child too old for their plan

Status: accepted, 2026-12-25 ([stage 163](../stages/163-parents-and-children.md)). Uses ADRs
[2041](2041-ages-checked-wherever-someone-books-or-buys.md) (a plan's ages) and
[2111](2111-what-a-member-agreed-is-kept-on-their-subscription.md) (a move agreed beforehand).

## Decision

1. **Three things can happen** on the birthday that takes a plan's holder past its ages: they move to
   a plan and price it names, it ends, or the family is asked. A plan says which
   (`sellable.recurring.tooOld`), or the business's setting does (`family_too_old`, starting at ask).
   A move that names no plan still on sale asks instead.
2. **The family is told once**, some weeks before (`family_tell_weeks`, starting at 4), with the date
   and the price. What they were told is kept in `core_age_step`, and what happens is read from that
   row. A plan edited afterwards changes nothing they were told.
3. **Whoever pays may choose** another plan that fits the age, or to end it, until the day. Staff with
   `subscriptions:manage` may choose for them, and may also keep the plan as it is.
4. **No answer to "ask" keeps the plan**, and staff are told on the day. Nobody loses a plan for not
   reading an email.
5. **Nobody loses days they paid for.** A move or an end comes on the birthday, or when what is paid
   by then runs out. A price that already moves by itself moves first.
6. A date of birth put right cancels the step and what it set up.
7. **A choice made after the plan was set to end is kept until the provider says it carries on**
   (`resume_asked_at`), though the plan still reads as ending meanwhile. If the provider can't be
   asked, or refuses, staff are told.
8. **The ordinary Resume on a plan the birthday is ending** is staff's answer that it carries on.
   Whoever pays is refused (`too_old_ends`) and told to choose another plan in Family: the next sweep
   would otherwise end it again without a word.

## Consequences

- The host's minute step tells and moves; it does nothing where nobody has a date of birth on a plan
  with ages.
- A plan paid once upfront ends by itself, and is left alone.
