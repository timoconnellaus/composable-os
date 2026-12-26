# ADR 2373: The first payment waits for the day they can train

Status: accepted, 2026-12-25 (stage 177). Builds on ADRs
[0485](0485-recurring-billing-the-provider-runs-the-schedule.md) and
[2111](2111-what-a-member-agreed-is-kept-on-their-subscription.md).

## Context

A held person may still join, and must not pay for days they cannot use. Nobody knows, on the day
they join, which day staff will clear them. The provider wants a date.

## Decision

1. **The page is opened with a first charge 720 days ahead** (the provider takes 730), and says "Your
   first payment starts when you can train."
2. **Cleared, the host asks for the same price to start now**, the ask a price that starts on its own
   day already makes. It is made after the decision is saved, so a provider that is away delays the
   payment and never the decision. It is made again each hour, and first reads how the subscription
   stands, so nobody is charged a first payment twice.
3. **The far date is told to nobody.** While it waits, a subscription has no trial's end and no next
   payment, and `waits` says why.
4. **Everything counted from the first day is counted from the day they can train:** a free trial, a
   contract, a price that moves, the shared payment day.
   Joining fees too (ADR 2200): none is on the page, and each is an amount for the first payment, added
   when it is asked for. A membership that ends before it started takes its joining fees with it: they
   are taken off, not moved to the next payment or asked for by email.
5. **What is paid once is refused before paying**, when it lets somebody in or train. A drink is sold.
6. **A visitor is judged by the answers in the call alone.** Whose address was typed changes nothing, so
   nobody learns that a member is held by typing their address.
7. **One nobody cleared in 690 days is ended**, before the provider would charge it.
8. **Someone erased while it waits is never charged.** Whichever of the two was erased, whoever pays or
   whoever it is for, it ends at the provider at once, not at the end of a period nobody has paid for.
   If the provider could not be asked, the hourly step asks again to end it. One with nobody on either
   side, or already set to end, is never asked to start.
9. **People who stay held keep nobody behind them waiting.** The step looks at everyone who waits and
   limits only how many it asks the provider about.

## Consequences

- Between two payment days, the part of a period before the first shared day is not charged.
- The words on the provider's own page come from the provider. They were read against the fake, and
  need a look in the provider's test mode before a business turns this on.

## Note, 2026-12-26: offers, paying in the app, and birthdays

- **An offer waits with the membership.** The price agreed at joining, its offer, and its free
  payments are kept with the wait. Three payments at half price are the first three once it starts. A price that stands on
  a proof (a student card) is asked at the first daily check after the start whether the proof still
  holds, and moves as any other does.
- **A price moved by a birthday while it waited stays moved** when it starts.
- **Paying by card in the app is refused in the same place as any booking** (ADR 2371), before a
  place is held, an order is made or the provider is asked. A plan can always be joined there, and
  `subscription.inAppState` says `waits`, so the app says when the first payment starts and never
  "Paid".
- **A class booked every week is not booked while its person is held.** The weekly booking goes on,
  and its next class is tried as usual. Staff read "they are on hold" and nothing about health.
