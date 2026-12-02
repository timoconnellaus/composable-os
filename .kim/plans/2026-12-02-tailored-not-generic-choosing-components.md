# Tailored, not generic (settled 2 December 2026): rules for choosing components

## Why
Your verdict on the first built screens: many "suck", because they lean on generic components by default, and that makes the product look like SAP. The aim is a well-tailored suit: every screen is cut for its job. A separate session is reviewing the components themselves; this interview is about **which** components a screen chooses, and when a generic one is allowed.

## The tension to settle
Today's rules push the other way: AGENTS.md says "never hand-write an element or pattern a shared part holds", and an earlier rule of yours says "no duplication, use components". Those were written to stop inconsistency. This interview decides what stays shared and what becomes a choice.

## Decisions
- **Three layers.**
  - **Primitives are always shared:** button, field, picker, sheet, colours and type.
  - **Patterns are chosen per screen:** a queue row, a catalogue card, a calendar.
  - **Whole generic screens** (the auto table, form and record page) are used only for set-up lists, and only by deliberate choice.
- **Reuse is still the aim (your caveat).** Build reusable components wherever possible; what changes is that choosing which one fits a screen is a design decision, not a default. Some parts will serve one purpose only, and that's fine.
- **Every screen is a mockup first.** You agree it, the build matches it, and a generic screen appears only where the mockup chose one.
- **The tailoring tests every screen is reviewed against.** It must:
  1. show things as people know them (pictures, names, prices, dates and states in words; never ids or raw values);
  2. answer the job's question before any list;
  3. have one obvious main action, where the work is;
  4. show only the fields the job needs;
  5. have a density that suits the job;
  6. have its own empty state, which offers a first step;
  7. read well on a phone wherever staff use it on one.
- **The bar.** Linear for the look and restraint. Stripe and Shopify for the business screens: money, orders, products and the live-preview editor. Things for the day's work. The look of the booking systems gyms use today is the one to avoid.
- **Review what's built with an audit first.** A page with a screenshot of every staff screen, each marked keep, adjust or redesign against these rules, for you to skim and correct. Then each slice session fixes its screens, mockup first.
- **The running review covers the frame only.** That means the links across the top, Today, search and the sheet. The slice homes and lists are redesigned under these rules rather than patched.

## Next steps
1. Write the agreed rules into `docs/ui-rules.md`, `docs/screen-standards.md` and AGENTS.md (with an ADR if it reverses the shared-parts rule)
2. Review every screen against them, as agreed below
3. Fix through the slice sessions (stage 86), each with its mockup first
