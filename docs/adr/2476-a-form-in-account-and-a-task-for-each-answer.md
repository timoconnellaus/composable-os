# ADR 2476: A form in Account, and a task for each answer

Status: accepted, 2026-12-27 ([stage 187](../stages/187-free-class-and-first-weeks.md)). Builds on
[ADR 0710](0710-my-account-the-portal-declaration.md) and
[ADR 0720](0720-the-intake-door-one-public-write.md).

## Context

A member with a complaint had nowhere to say it but the desk. Forms could already take one; no member could
find it, and an answer could sit in an inbox that nobody owned.

## Decision

1. **A form may be shown in Account** (`inAccount`, named by the form object's `intake.account`). A person turns
   it on. `intake.account` lists, to a signed-in customer, the forms they may answer now: not a draft, not a
   closed one, not one for staff.
2. **A section of Account may name a form object.** It is there while there is a form to open, on the website and
   in the app. Until now a section showed only for a customer's own records.
3. **A form may make a task of each answer** (`makesTask`), for whoever is told of its answers, or for anyone.
   The task stays until somebody marks it done. Its title names the form, and nothing that was written.
4. **A new gym starts with one as a draft**, "Feedback or a complaint". Nobody sees it until the gym opens it.

## Consequences

- An answer is read by staff only, as every submission is. The member sees the form's thanks.
- An answer kept as spam makes no task until a person says it isn't spam. Then it makes one, once.
