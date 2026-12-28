---
title: "Memberships: decisions"
sidebar:
  label: "Decisions"
  order: 90
editUrl: false
---

The decisions this pack rests on, as recorded in the repository's ADRs.

| ADR | Decision |
| --- | --- |
| [ADR 0485](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/0485-recurring-billing-the-provider-runs-the-schedule.md) | Recurring billing: the provider runs the schedule, the host mirrors current reads |
| [ADR 0487](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/0487-the-payer-and-the-holder.md) | A subscription's payer and its holder are two People |
| [ADR 0489](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/0489-one-free-trial-per-person-per-plan.md) | One free trial per Person per plan object, for a proved holder, used when the provider confirms it |
| [ADR 0493](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/0493-the-allowance-behaviour.md) | The allowance behaviour: holders, spenders, and a limit the database keeps |
| [ADR 0494](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/0494-which-holder-pays-and-what-happens-to-uses.md) | Which holder pays, and what happens to uses when a holder or its Person changes |
| [ADR 0510](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/0510-what-a-subscription-grants.md) | What a subscription grants, kept in step with it (`sellable.recurring.grants`) |
| [ADR 0511](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/0511-the-memberships-pack-and-passes.md) | The Memberships pack: plans, memberships, pass types and passes |
| [ADR 0512](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/0512-one-per-person-and-tools-only-a-person-may-call.md) | Bought once per Person (the intro offer), and tools only a person may call |
| [ADR 0513](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/0513-a-granted-holder-keeps-what-it-was-granted.md) | A granted holder keeps what it was granted: the Trash, moves only a person's tool makes, and its terms |
| [ADR 0530](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/0530-plan-changes-upgrade-now-downgrade-next-period.md) | Plan changes: an upgrade now, applied once paid; a downgrade from the next period |
| [ADR 0531](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/0531-staff-pause-a-membership-for-a-set-time.md) | Staff pause a membership for a set time: the provider's pause, followed by the host |
| [ADR 0532](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/0532-the-memberships-dashboard-and-staff-side.md) | The Memberships dashboard, views, the Person page and the members' blocks |
| [ADR 0647](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/0647-cooling-off-a-new-member-ends-it-for-a-full-refund-a-person-approves.md) | Cooling off: a new member ends it for a full refund, a person approves each refund |
| [ADR 0764](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/0764-appointments-in-the-bookings-pack.md) | Appointments in the Bookings pack, booked by staff |
| [ADR 0980](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/0980-general-and-domain-packs.md) | General and domain packs, and the class type in Bookings |
| [ADR 2040](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2040-a-date-of-birth-and-who-is-a-child.md) | A date of birth, and who is a child |
| [ADR 2041](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2041-ages-checked-wherever-someone-books-or-buys.md) | Ages, checked wherever someone books or buys |
| [ADR 2110](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2110-a-plans-prices-are-records.md) | A plan's prices are records, and a hidden price is refused by the host |
| [ADR 2111](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2111-what-a-member-agreed-is-kept-on-their-subscription.md) | What a member agreed is kept on their subscription, and the host makes the move |
| [ADR 2112](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2112-one-payment-day.md) | One payment day for everybody, by holding the first charge |
| [ADR 2113](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2113-a-plan-paid-once-upfront-is-an-order.md) | A plan paid once, upfront, is an order |
| [ADR 2170](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2170-a-thing-says-what-it-needs-and-a-pack-says-what-can-be-needed.md) | A thing says what it needs, and a pack says what can be needed |
| [ADR 2171](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2171-needs-are-asked-where-ages-are.md) | Needs are asked where ages are, and nowhere else |
| [ADR 2182](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2182-a-plan-counts-room-bookings-apart.md) | A plan includes chosen rooms, counted apart from its classes |
| [ADR 2200](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2200-joining-fees-are-records-and-taken-with-the-first-payment.md) | Joining fees are records, taken with the first payment |
| [ADR 2210](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2210-what-leaving-takes-is-kept-on-the-subscription.md) | What leaving takes is said on the plan and kept on the subscription |
| [ADR 2211](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2211-a-contract-ends-by-carrying-on-moving-or-stopping.md) | A contract ends by carrying on, moving to a price, or stopping |
| [ADR 2212](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2212-leaving-is-a-record-with-one-last-day.md) | Leaving is a record with one last day, worked out before the person confirms |
| [ADR 2213](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2213-a-plan-may-start-on-a-later-day.md) | A plan may start on a later day than somebody joins |
| [ADR 2214](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2214-a-business-keeps-the-joining-fees-it-ticks.md) | In the cooling-off days a business keeps the joining fees it ticks |
| [ADR 2215](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2215-emails-about-a-plan-are-the-hosts.md) | The host emails the terms, a contract's end and the last day |
| [ADR 2220](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2220-what-pausing-takes-is-kept-on-the-subscription.md) | What pausing takes is said on the plan and kept on the subscription |
| [ADR 2221](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2221-a-member-pauses-by-themselves-inside-the-rules.md) | A member pauses by themselves, inside the rules |
| [ADR 2222](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2222-a-pauses-fee.md) | A pause's fee goes on the payment that starts them again |
| [ADR 2223](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2223-a-pause-moves-the-contracts-end.md) | A pause moves a contract's end by the days paused |
| [ADR 2224](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2224-special-reasons-to-pause.md) | A special reason to pause is asked for and staff say yes |
| [ADR 2231](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2231-a-parent-buys-and-the-child-holds.md) | A parent buys, and the child holds it |
| [ADR 2233](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2233-a-child-too-old-for-their-plan.md) | A child too old for their plan |
| [ADR 2281](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2281-where-a-plan-works.md) | Where a plan works |
| [ADR 2282](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2282-a-persons-home-location.md) | A Person's home location |
| [ADR 2283](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2283-a-price-of-its-own-at-a-location.md) | A price of its own at a location |
| [ADR 2300](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2300-one-rule-for-who-can-have-something.md) | One rule for who can have something |
| [ADR 2302](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2302-an-offer-on-a-membership.md) | An offer on a membership |
| [ADR 2310](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2310-the-app-sells-what-is-used-in-person.md) | The app sells what is used in person, by card, on the gym's own payment page |
| [ADR 2420](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2420-when-a-pass-starts.md) | When a pass's days start |
| [ADR 2421](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2421-how-many-uses-one-thing-takes.md) | How many uses one thing takes |
| [ADR 2423](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2423-a-refusal-names-what-would-pay.md) | A refusal names what would pay |

The specification is stage 32's, [32-memberships.md](https://github.com/timoconnellaus/composable-os/blob/main/docs/stages/32-memberships.md).
