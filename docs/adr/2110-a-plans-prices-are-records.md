# ADR 2110: A plan's prices are records, and a hidden price is refused by the host

Status: accepted, 2026-12-25 (stage 151; [the spec](../stages/151-plan-prices.md), agreed by the
owner). Builds on ADRs [0435](0435-sellable-what-may-be-bought-and-what-a-paid-line-grants.md),
[0438](0438-a-draft-that-names-a-price-is-checked-as-a-buyer.md) and
[0485](0485-recurring-billing-the-provider-runs-the-schedule.md).

## Context

A plan had one price, a field of its own, paid every month. A business charges for the same plan
every week, every 2 weeks, every 4 weeks, every month, every 3 months, every year or once, with a
contract at one amount and without at another, and often less for the first weeks. A second plan for
each of these splits one thing over several records: its classes, its members and its numbers.

## Decision

1. **`sellable.recurring.prices` names an object of the pack that holds the prices.** It says which
   fields are the plan, the amount, how often (`week`, `month`, `year` or `once`, and how many), the
   length (none, weeks, months or payments), the price it moves to, whether members see it, its order
   and the dates it is on sale. The install refuses a declaration whose fields cannot hold these.
   Memberships declares `memberships.price`; courses' plan declares none and works as before.
2. **An amount of 0 is a price.** The provider still keeps the card and the schedule.
3. **`subscription.start` takes a `priceId`, checked through the visibility seam.** A member buys
   only a price they may read. One that is hidden, not yet on sale, of another plan or made up gets
   the same answer. Staff who may start a subscription for a person may sell a hidden one. A plan
   with one price on sale needs no `priceId`.
4. **`subscription.quote` answers what someone will pay before they pay it**, from the same functions
   the start uses, so the screen and the charge cannot differ.
5. **A price that moves to another is for joining.** A running membership is not changed to it, and
   the price it moves to may not move again.
6. **The upgrade gives each plan with a price of its own one price record**: that amount, every
   month, no contract. It runs once for each installation and touches no subscription.

## Consequences

- One plan, one set of members and numbers, whatever people pay.
- "Hide the price" hides every price of the plan: a member reads "Contact us". It is the price
  records' visibility, not a rule in a screen.
- What later pieces add to a price (who may have it, where it holds) is a field of the record and a
  check beside `enforcePurchase`.
- A plan is made in the plan editor, not on the general form, since a plan without a price cannot be
  sold.
- Saving a plan (`savePlan`) needs `memberships:plans`, which admins and members of the staff have and
  an admin can give to a role such as a coach. A plan's prices and ages are a person's act (ADR
  0552): an assistant's or an automation's save waits for a person as one approval, so a plan is
  never left with half its prices.
- Migration 2310 is marked breaking. It only adds, but a release from before it reads a price paid
  every 2 weeks as paid every week, so a rollback must not cross it.

## Note (2026-12-25, stage 168, ADR 2283): a price at a location

A price's amount may differ at a location. What a member pays is the amount at their home location
when they join, and it moves with their home as the business chose, by the same move decision 5 uses.

**Amended 2026-12-25** ([ADR 2300](2300-one-rule-for-who-can-have-something.md)): a price may be for some
people only (students, locals), and says which price they move to when it stops being theirs.
