# ADR 2370: A yes on a health form opens a check, by the rule of that day

Status: accepted, 2026-12-25 (stage 177). Amends stage 44's decision 19 and
[ADR 0643](0643-health-answers-read-by-a-person-with-the-permission-every-read-audited.md).

## Context

A yes told the health team and stopped nothing. A business must be able to choose, question by
question, that a yes holds until staff have read it, until a doctor's letter, or for some days. The
published form cannot carry the choice: a version is what the customer read and never changes, and a
business changes its mind about one question without asking everybody to agree again.

## Decision

1. **The rule sits beside the document**, in `core_health_question`: what a yes does (`tell`, `read`,
   `letter`, `days`) and what it holds (everything, or things named). No row means `tell`.
2. **A yes opens a `core_health_check`**, in the database, by a trigger on the answer. There are five
   ways to answer (the person, a parent, the desk, staff from paper, a visitor whose payment has just
   said who they are) and one place that opens a check.
3. **The rule is copied onto the check.** A setting changed later neither holds nor lets go anybody.
4. **One check for each form and person.** A second yes joins an open one: whichever asks for more,
   and everything either holds. Days off stand beside it, because they end by themselves.
5. **A no does not close it.** Staff do, with a decision that is kept as it was said.
6. **All of it hangs on one switch**, off. Off, no check is opened and none holds. Only a human admin
   turns it on, under a warning to have a lawyer look first.

## Consequences

- An answer given while it was off never holds: turning it on starts with the next answer.
- Asking a form again every so many months is the document's own setting, as before.
