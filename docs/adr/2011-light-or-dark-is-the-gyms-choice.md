# ADR 2011: Light or dark is the gym's choice, read by the member's app

Status: accepted (owner, 2026-12-25, with the gym app plan). Amends ADR
[1041](1041-a-clients-brand-and-the-pages-it-hosts-for-buyers.md) (what a product's theme gives the
phone) and ADR [0402](0402-staff-and-customers.md) (one more operation for customers).

## Context

The `Gym` brand has a light and a dark set of colours. The phone app was always light. The owner
wants a new gym's app to start dark, each gym to pick, and no gym already running to change.

## Decision

1. **The app is built with a look:** `mobile.app.mode` in `product.ts`, `"light"` when left out.
   `cos client generate` writes it to `brand.ts`. It needs a `theme`, as a client's own three colours
   have one look only.
2. **An admin changes it without a new build:** the setting `member_app` (`memberApp` in
   `settings.get` and `settings.update`), on Settings, General as "The member app is [dark]". The card
   shows only where the product's setup offers it (`core` setting `memberApp`).
3. **The member's app reads `settings.memberApp`** (`{ mode, offered }`), open to staff and customers
   and to no extension. It holds nothing about a person. `mode` is null until an admin or the
   product's setup has chosen, and then the app keeps the look it was built with.
4. **A new gym starts dark** through its product's setup, which runs for new businesses only. No
   migration, and nothing is written for a gym already running.
5. **A change shows the second time the app is opened.** The app keeps the answer on the phone and
   puts it on before its first screen is drawn.

## Considered

- **Changing the look while the app is open.** Rejected: every screen's styles are made once, when the
  app starts. Redrawing them all for a choice made once a year is not worth it, and a flash from
  light to dark at each start would be worse than waiting for the next one.
- **Following the phone's own light or dark.** Not chosen by the owner: the look is the gym's.
- **Opening `settings.get` to customers.** Rejected: it holds more than the look.

## Consequences

- The status bar, the keyboard and the phone's pickers follow the look (`userInterfaceStyle` is
  `automatic`, and the app sets its own appearance).
- A product with no `theme` is not offered the choice.
