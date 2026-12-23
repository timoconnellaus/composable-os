# ADR 1880: A pack lays out its own record's page, and a screen can stand in its header

Status: accepted, 2026-12-24 (built with stage 104 step 18, the CRM, from the recordings the owner
agreed on 2026-12-22). Adds to [ADR 1000](1000-places-and-presets-how-a-business-sees-the-admin.md) (a record page's tabs are
named keys), [ADR 0660](0660-pack-screens-in-the-admin.md) (record screens) and
[ADR 1860](1860-a-booking-form-makes-a-job.md) (a booking form makes a job).

## Context

The agreed job page has five tabs, Overview, Visits, Quote, Invoice and Photos, its stage beside
its name, "Work orders" to go back to, and one button at the top for what to do next. The page
could only put a pack's sections into tabs. The host's own Details, Timeline and History each took
a tab, keys the platform does not know came last in no chosen order, and nothing of a pack's could
stand in the header. A product's menu can order tabs, but a job reads the same way in any product
that has Jobs, and a business with no preset would get none of it.

## Decision

1. **An object may lay out its page** (`recordPage`): its tabs in order, each with a label where
   the key's own words will not do. A tab may hold the host's own sections (`fields`, `timeline`,
   `history`), each under the heading given there; one left out keeps its own tab. `badge` names a
   field shown beside the record's name, and `list` the pack's screen the link back opens, for
   whoever may open it.
2. **A product's menu still comes first.** It orders and names the tabs it lists; the layout orders
   the rest, and a tab another pack brings follows. A tab with nothing for the reader is left out.
3. **A record screen may stand in the header** (`record: { object, as, at: "header" }`), only on
   an object of the same pack. It is the next thing to do with the record, and draws nothing when
   there is none. The host lists it for exactly the people who may open it, as any record screen.
4. **A screen may ask the page to read again** (`links.refresh`). A write already does so. This is
   for a screen that finds the page out of date before it writes: a quote is never sent from a
   page that no longer shows what would go.
5. **A record a form makes may say so in its history** (`intake.history` on the destination). The
   host writes the line on the record's timeline with what the person answered about marketing.
   Answers staff typed in write none, since they did not come from the website.

## Considered

- **Order the tabs in the product's preset alone.** Every product with Jobs would repeat it, and
  the business that runs the pack with no preset would have the old page.
- **A page of the pack's own in place of the host's.** It would lose the host's fields, actions,
  timeline and other packs' sections, or draw them a second time.
- **Tools as buttons in the header** (`recordAction`). Sending a quote reads the job, writes the
  draft and sends it as the person signed in, and says why it did not go: more than one tool.

## Consequences

- The badge is the field as it is kept. A job's is its stage, so sending a quote does not change
  it unless the stage moves.
- A product whose menu orders a job's old tabs (`order`, `lines`, `variations`) fails its own check
  until it names the new ones, since those keys no longer exist.
- The history line says what the person answered. What the business may send is the consent
  register's to say, in the Customer section (ADR 1370).
