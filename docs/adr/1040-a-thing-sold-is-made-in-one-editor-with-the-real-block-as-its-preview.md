# ADR 1040: A thing sold is made in one editor, with the real block as its preview

Status: accepted, 2026-12-01 (the owner's reactions on staging that day, and his agreement to the
spec the same day; the spec is [`docs/stages/84-what-you-sell.md`](../stages/84-what-you-sell.md),
agreed). Amends
[`docs/screen-standards.md`](../screen-standards.md) (a line E7) once built. Builds on ADRs
[0402](0402-staff-and-customers.md) (audiences), [0424](0424-blocks-as-built.md) (blocks),
[0479](0479-tax-at-checkout.md) (tax at checkout) and
[0911](0911-located-and-agree-and-the-located-zone-default.md) (located records).

## Context

Every thing a customer buys (an event's tickets, a shop item, a plan, a pass, a course, a drop-in)
is made in the staff app by the generic record form: every writable field in declaration order.
An event's ticket types are separate records in Settings, linked back. Its place is a free-text
venue, a time zone and five tax fields. Nothing checks that an event can be bought before it goes
on sale; the buyer finds out at checkout. The owner called this "a lazy approach" and asked for
something like setting up a payment page, seeing "how it looks as I go", for events and for shop
items. He agreed the shape: set-up on the left, what the buyer sees on the right, for everything
sold.

## Decision

- **One shared editor for things sold, declared by the pack.** An object declares `editor:
  { kind: "sell", sections, leftOut, preview, sale }` in the pack contract. The staff app draws it
  from shared parts: a top bar (state, saved or not, one action), sections on the left, the preview
  on the right, two tabs on a phone. A pack never hand-writes an editor for a thing sold.
- **Child records are edited in place** as a grid of headed, typed columns (money with its sign
  beside the box, plain numbers, "No limit" for an empty limit; a unit never in the value). Each
  row is a real record saved through operations.
- **Drafts are real records in their draft state**, made when New is pressed and saved as typed
  through `record.update`. The draft states and the visibility seam that hides them already exist;
  child rows need a parent to point at; operations stay the only writer. A thing on sale saves only
  when asked, after saying what buyers will see change.
- **The preview is the real customer web block**, mounted over a preview client that answers its
  public query from the draft and does nothing for a mutation. The draft is shaped by the same
  pure function the pack's public tool uses, given only the fields `public.read` lists, inside a
  same-origin frame at phone or desktop width. No public operation is opened to drafts.
- **Readiness is a host rule.** `sale.readiness` answers what is missing (rows, prices, currency,
  payments connected, return origin, the tax place while tax is on, required fields), and the move
  or publish named by `editor.sale` runs the same check and refuses with `rule: "not_ready"`.
  Packs add declarations only.
- **An event's place is a location or somewhere else.** An optional `location` relation on the
  event; the tax place follows it when set, else the event's own address, which is the old five
  fields and `venue`, kept.

## Considered and rejected

- **Unsaved client state, saved at the end.** It invents ids for child rows, loses work on a closed
  tab, and hides the draft from the assistant and other staff.
- **A preview drawn by the staff app** (a picture of the page). It drifts from what buyers see.
- **Opening the public operations to staff drafts** with a flag. It widens a public door for a
  staff need (ADR 0402).
- **Readiness in the screen only.** The API and the assistant would put things on sale the screen
  would refuse.
- **`located` for events.** It requires a location; an event elsewhere has none.

## Consequences

- The pack contract gains `editor`; `cos ext check` checks it (every writable field placed).
- `apps/screens`' fake client moves into `@composable-os/client` as `previewClient`.
- Each selling pack's public shaping moves into its `client/` package.
- Ticket types leave Settings; plans, passes and course plans get declared states; `dropInPrice`
  becomes a currency field.
- The shop's customer web blocks are built with its editor.
