# ADR 1081: Tailored screens: primitives shared, patterns chosen, generic screens by choice

Status: accepted, 2026-12-02. Agreed with the owner in an interview that day; its plan and mockup
are in `.kim/plans/2026-12-02-tailored-not-generic-choosing-components.md` and `.kim/mockups/`.
Amends the shared-parts rule in AGENTS.md and `docs/screen-standards.md`, and the owner's earlier
rule "no duplication, use components", which pushed every screen towards the generic parts.
Builds on [ADR 1080](1080-slices-object-roles-and-words-in-files.md).

## Context

Reviewing the first built screens of stage 86, the owner's verdict was that many "suck",
"because we use generic components too much ... It makes us look like SAP". The aim is "a well
tailored suit". A separate effort reviews the components themselves; this decision is about
which components a screen chooses.

## Decision

1. **Three layers.**
   - **Primitives are always shared:** a button, a field, a picker, a sheet, colours and type.
     The lint that refuses a hand-written `<button>`, `<input>`, `<select>`, `<textarea>` or
     `<table>` stays.
   - **Patterns are chosen per screen:** a queue row, a catalogue card, a calendar.
   - **A generic screen** (the table, form or record page made from an object's fields) is used
     only for set-up lists, and only by deliberate choice.
2. **Reuse is still the aim.** Components are built to be reused wherever possible. What changes
   is that choosing one is a design decision, not a default. A part made for one purpose is fine.
3. **Every screen is a mockup first** (U33). The owner agrees it, the build matches it, and he
   passes the built screen in a `kim review`.
4. **Every screen is cut for its job** (U34), checked by seven tests.
5. **The bar:**
   - Linear for the look and restraint;
   - Stripe and Shopify for the business screens: money, orders, products and the live-preview
     editor;
   - Things for the day's work.

   The look of the booking systems gyms use today is the one to avoid.
6. **What is built is audited first.** A page with a screenshot of every staff screen, each
   marked keep, adjust or redesign against these rules, which the owner skims and corrects. Then
   each slice session of stage 86 fixes its screens, mockup first.
7. **Stage 86 step 1's review covers the frame only:** the links across the top, Today, search
   and the sheet. Slice homes and lists are redesigned under these rules instead of patched.

## Consequences

- AGENTS.md and the screen standards now say primitives are shared, patterns are chosen and
  generic screens are a choice. A PR that adds a generic screen outside a set-up list breaks U34.
- Each slice step of stage 86 begins from the audit's verdicts for its screens and a mockup.

## Amended 2026-12-02: the second review

Agreed with the owner the same day, after a clean-room second review:

- **Patterns are built, not mocked up.** Each pattern is built as real components with one worked
  screen using it, on the demo gym, and the owner agrees it in a `kim review` of the running
  screen. Screens that apply an agreed pattern go straight to build and his `kim review`. (He
  first chose a mockup per pattern, then the same day chose to skip mockups and go straight to
  components.)
- **A short named list of patterns** (U35): the queue, the catalogue, the library, the calendar
  with its roll, and the sell editor, plus the record page and the set-up page. Adding a pattern
  is a decision the owner agrees.
- **Two more tailoring tests** (U34.8 and U34.9): one thing is clearly first and colour marks only
  what needs attention; and nothing on the screen is about how the system works.
- **Set-up pages read as sentences with their units** (U36).

## Amended 2026-12-03: declared screen patterns

Agreed with the owner in an interview that day
([ADR 1120](1120-declared-screen-patterns-and-bindings.md)):

- **A pattern is a shared component with typed slots, and choosing one is written as a binding.**
  The three layers stand. A binding is the middle layer written as data: every slot filled by
  name, nothing from the field list. It is not the generic screen of decision 1.
- **The board joins the list** of patterns.
- **A binding to an agreed pattern is approved in the component workbench, in batches,** drawn
  from sample rows. A pattern is still agreed running, and a hand-written block still starts from
  a mockup. (Amended 2026-12-08, the owner: the workbench is dropped. A binding and a
  hand-written block are each agreed as a frame in FigCraft before the build, which takes the
  place of the mockup of decision 3; see ADR 1120's note of that day. Amended 2026-12-23: FigCraft is
  retired and each is agreed as a mock-up drawn from the shared parts, ADRs 1770 and 1830.)
- **The nine tests apply to bindings,** seven of them by a check.
