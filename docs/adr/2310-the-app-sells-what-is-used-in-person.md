# ADR 2310: The app sells what is used in person, by card, on the gym's own payment page

Status: accepted (owner, 2026-12-25, with the gym app plan; stage 171 step 1). Amends ADRs
[0490](0490-the-course-plan-self-service-and-the-staff-side.md),
[0714](0714-the-app-shows-money-and-opens-the-website.md) and
[0905](0905-the-purchase-scan-over-a-clients-own-app-code.md).

## Context

Nothing was bought in the app (ADR 0490). That kept the stores' payment rules out of it, and left a
member who books a squash court on their phone to pay at the desk. The stores do not ask for their own
payment here: Apple's guideline 3.1.3(e) says goods and services used outside the app must be paid for
some other way than in-app purchase, and Google's payments policy leaves physical services out of Play
billing too. What is used inside the app (an online course) is the other way round (3.1.1).

## Decision

1. **An object says where what it sells is used** (`sellable.usedIn`): `in_person`, `online`, or online
   when a value of the record is one of some (`{ online: [{ first, in }] }`). A class that is also online
   is in person when the person books a place at the gym.
2. **One that says nothing is online.** A new kind of thing is never sold in the app by accident.
3. **The app has operations of its own**: `order.startInApp`, `order.payInApp`, `order.chargeSavedCard`,
   `order.inAppState`, `order.letGo`, `subscription.startInApp` and `subscription.inAppState`. Each that
   starts or pays judges `usedIn` again from the records, so an order started on the website for a course
   cannot be paid for in the app either. They are a signed-in customer's own, pressed by a person;
   only `order.letGo` is also a pack tool's, for the customer who called it.
4. **Paying opens the payment provider's own page** in the phone's browser sheet, the same page as the
   website's. We have no card field and no payment kit in the app.
5. **What the app shows is the host's answer.** Coming back from the page says nothing about whether it
   was paid. The app asks `order.inAppState`.
6. **A pack's own tool may send the price** where the object says so (`sellable.moves.tool`): a room's
   price depends on the time, the people and the plan, which Bookings works out. The host takes it only
   from that pack's shipped tool, run for a customer. Nobody else can send one.
7. **The block lint keeps `noPurchase` screens out of it**, and `cos app check` still refuses the
   website's buying operations and every change to a subscription's billing.
   `mobile.app.purchases: "none"` now means what the stores mean by it: nothing goes through their payment.
8. **A business can turn it off** (`order.settings.update`, `inApp`). It starts on, and does nothing until
   card payments are connected.

What is in person: a class or event at the gym, a room, a one to one that is not by video, a pass, gear,
and a plan with no online courses in it. A plan that includes one is bought on the website.

## Considered

- **The stores' own payment for everything.** Rejected: not allowed for what is used in person.
- **A payment kit with a card form in the app.** Rejected: card details would pass through a screen of
  ours, and each phone system would need its own copy.
- **Leaving it to the app which things to show a button for.** Rejected: an older app, or a changed one,
  would sell what it must not.

## Consequences

- What we say about both stores is our reading of their rules on 25 December 2026. Neither has reviewed an
  app that does this. What to tell them is in [`docs/app-publishing.md`](../app-publishing.md).
- A pack that sells something in person says so, or it stays on the website.
- The gym's app needs a new build: the browser sheet is a native part (`expo-web-browser`).

## Note, 2026-12-26 (stage 185)

The Shop's things are sold in the app to collect at the desk. Posting one stays on the website.
