---
name: product-tradies
description: What the Tradies product is - who it is for, where its build stands (stage 104, for every trade; Jobs, Rostering and Pipelines), the decisions behind it, the known gaps and where its files will live. Read before any work that touches Tradies, trades work, or a client that will run it.
---

# The Tradies product

Describes extension contract version 1.

Tradies is being built (stage 104). It has no `products/tradies/` here: its `product.ts` is the
private repository's (ADR 1180), where it was written on 2026-12-23 with its setup, a made-up
demo and a scenario. It is checked from a checkout of this repository with `pnpm cos product test
--dir <the product repository> --platform-source .`. This skill says what is agreed and links the write-up for the
detail; it does not copy it.

## Who it is for

Trade businesses of 1 to 15 people, in any trade (plumbers, electricians, builders, painters,
landscapers and the rest): an office that takes and plans the work and crews who record it on a
phone, or one person who does all of it from a phone. Some take work ordered by other businesses
(agencies, strata managers, builders, insurers); many have customers only. No question is held
for a first customer: each way of working is a setting with a default. The people, the first version and
the Australian specifics are in [`docs/domains/trades.md`](../../docs/domains/trades.md).

## The build

Tradies is being built as [stage 104](../../docs/stages/104-tradies-first-version.md), 18 steps,
on the owner's go-ahead of 2026-12-22. It is for every trade and every way a trade business works,
with one person or fifteen; each business chooses through settings that start from its trade
(`packs/jobs/settings.ts`, `packs/jobs/trades.ts`, ADR 1380). The plan with every screen is
`.kim/plans/2026-12-22-tradies-walkthrough.md`; the mock-ups are in
`.kim/mockups/trade/walkthrough/`. Shared pieces (a product's words, the weekly hours editor,
follow-ups, one-screen setup, the Pipelines board, invoice screens) land on `main` first and
Tradies builds on them; the spec lists which step waits for which.

## The first customer

The first goal (the owner, 2026-12-22) is one electrical business running on Tradies with two
things: scheduling jobs and stocktaking. What that needs, each line marked done or not, is in
[stage 104](../../docs/stages/104-tradies-first-version.md) under "First customer live"; stock
is [stage 105](../../docs/stages/105-stock-and-stocktakes.md). Its name, people and settings are
never written in this repository.

## Packs

Jobs, Rostering, Stock (`stockkeeping`) and Pipelines for the CRM (stage 104 step 18). Its menu:
Today; Jobs (Schedule, Work orders, jobs, visits, sites) and Texts; Customers (everyone, the
board, campaigns), Businesses and Inbox; Stock; Team with Hours, Time off, Qualifications and
Team settings, and no roster. Build is off. Not in it yet: Ask AI off (a product has no switch for
it) and Jobs' saved-message starters in setup. The product definition is
written in the private repository (ADR 1180), which is also where a deployed business's
configuration goes; this repository holds the packs, the plans and made-up sample data only. What
the definition must say is in the spec ("For the product definition").

A business whose switch is on (`COS_SIDE_MENU`, off for everyone;
[ADR 2700](../../docs/adr/2700-one-side-menu-behind-a-switch.md)) has the one side menu instead:
Today, Inbox, Schedule, Jobs, Customers, Stock, Money, Team, Marketing, Reports and one Settings
for the owner; the office has fewer, a tradie has Today and their time off, the stockroom adds
Stock. It is `products/tradies/side-menu.ts` in the private repository, and a place added to the
menu there is added to it too. Enquiries, quotes and past customers are one page until each board
has its own. A page's title is its name in that menu (Agencies, not Organisations).

## Words

The trades words are in the glossary of [`docs/domains/trades.md`](../../docs/domains/trades.md#glossary).
Nothing is redefined here; these words have a `CONTEXT.md` entry, which is the definition:

- [Job](../../CONTEXT.md), [Visit](../../CONTEXT.md)
- [Shift](../../CONTEXT.md)
- [Stock](../../CONTEXT.md), [Stock move](../../CONTEXT.md), [Stock pack and stock place](../../CONTEXT.md)
- [Invoice](../../CONTEXT.md)

## Screens

No Tradies screens are agreed yet. Screens follow the stage 86 screen patterns
([`docs/screen-patterns.md`](../../docs/screen-patterns.md)). The first version is expected to
need:

- the dispatcher's week and the day's runs
- the crew's day on the phone
- the work-order queue
- stock by place
- invoices

Whoever agrees a Tradies screen records the choice in this skill.

A job's page (stage 104 step 18, from the CRM recordings the owner agreed on 2026-12-22): five tabs, Overview, Visits, Quote, Invoice and Photos, laid out by Jobs
([ADR 1880](../../docs/adr/1880-a-pack-lays-out-its-own-record-page.md)). Overview has **Customer**,
**Quote**, **Pipelines** (where the quote's card stands, with a link to it) and **Visits** above the
job's details and history. The button beside the job's name is the next step: Send quote, then Book
a visit once the customer accepts, or New quote after one that was declined, ran out or was
withdrawn. All are Jobs' `jobs-job` block. The badge there is the job's
stage. Only Overview was drawn; what the other tabs hold was not. The Quotes board itself is the Pipelines pack's, with Tradies' own steps
as setup: one card for each quote. An opened photo (the drawings the owner agreed on 2026-12-24) has
Download and Previous and Next between the job's photos, which sit under each visit's day and who
took them. The tab carries no count, and a downloaded file keeps the name the phone gave it.

The booking form (same step, [ADR 1860](../../docs/adr/1860-a-booking-form-makes-a-job.md)): a form
on the website makes a job, and the job's **Customer** section shows what they said about marketing,
where, when and the words they read. A no there counts at once, signed in or not, and takes their
marketing texts out of the queue; a yes from a customer already on file who did not sign in stays on
the submission for the office to ask about (ADR 1370, amended 2026-12-24). The job's history says
"Booking request from the website" with that answer. The form asks for an email, which the recording did not: a
customer's record is made from one. What the form must ask is under "For the product definition".

Service reminders (same step): a type of work with months in Due again after comes due that long
after its job is paid. Jobs records it (`jobs.service`), and the Past customers board, one card for
each customer, moves the card to Service due and texts only those who said yes to marketing. Each service that
comes due sends its own reminder, though the card is on Service due already; a customer has at most
one noted a week, and one marked Not needed sends none. The reminder ends with the page where they
book (`{booking link}`, set in Settings, Messages). A card says the job: its number (`J-1001`
up), the visit coming up and who goes, or the last job and what was paid; the board reads that from
what Jobs declares ([ADR 1870](../../docs/adr/1870-an-objects-number-and-its-few-facts.md)). What
the setup must hold is under "For the product definition" in stage 104.

Texts (stage 98, ADR 1320; the design agreed by the owner on 2026-12-22 as HTML mock-ups,
`.kim/mockups/messages/3-tradies-texts.html`): texting a customer or a tenant is the shared
message writer, a chat with the person's whole history, the same in every product. The Jobs pack
has two screens from the shared block (`web-conversation`): **Texts** (everyone the business has
texts with, and the open person's chat) and **Saved messages** (the page in Jobs settings, also
opened from the bookmark menu in the chat). Its moments (`JOBS_TEXT_MOMENTS`) and starters
(`JOBS_TEXT_STARTERS`, `packs/jobs/client/texts.ts`) are written for every trade: none names a
plumber or an electrician. A trades product's setup makes each starter with `text.saved.starter`.
Not built yet: the chat inside the work order, moving a visit and the technician's day (their
views still show the fixed draft), and a technician
reading a customer's chat (only admins and members read texts).

Settings (2026-12-11, `docs/design/decisions.md`): each slice has one set-up page made of
sentences (the Set-up page pattern, `SettingSentence`), drawn
at desk and phone widths, light and dark. Jobs settings and Stock settings are drawn and wait for
their packs (`apps/screens/waiting/`). Team settings is built: Rostering's `rostering-settings`
block, last in the Team menu, its sentences saved through `extensionSettings.update` and its
duties listed under them. The core Settings pages (General, People and access, Payments) stay
generic and are not drawn for Tradies.

## Theme

Its staff app will wear the `Tradies` brand, on the web and the phone: hi-vis yellow (words on it
near-black) on a charcoal frame (`design/README.md`, The Tradies theme). It is already one of the
product themes (`PRODUCT_THEMES`); `products/tradies/product.ts` names it with `theme: "Tradies"`
when it is written, and the app then wears it with nothing else to do
([ADR 1041](../../docs/adr/1041-a-clients-brand-and-the-pages-it-hosts-for-buyers.md), amended
2026-12-11). A tradie's own brand is never the staff app's theme.

## Decisions

The reasons are written elsewhere; read them, do not copy them here.

- [ADR 1002](../../docs/adr/1002-products-built-once-added-to-or-bespoke.md): products built once, added to, or bespoke.
- [ADR 1160](../../docs/adr/1160-a-product-holds-its-whole-composition.md): a product holds its whole composition.
- [`docs/domains/trades.md`](../../docs/domains/trades.md): the trades write-up, agreed 2026-12-03.
- [ADR 1380](../../docs/adr/1380-a-trades-settings-and-price-list-in-jobs.md): a trade's settings and price list in Jobs.
- [ADR 1383](../../docs/adr/1383-how-a-job-is-priced-and-urgent.md): how a job is priced (call-out then by the hour, fixed price, quote first), and urgent.
- [ADR 1780](../../docs/adr/1780-times-a-crew-can-all-make.md): a visit moves only to a time its whole crew can make; the office may go past hours, leave or the travel gap with a warning, a tradie may not.
- [ADR 1840](../../docs/adr/1840-a-role-held-to-its-own-records-moves-a-time-through-one-tool.md): a tradie moves their own booked visit, only to an offered time within 21 days (`moveMyVisit`), and the visit says who moved it. The phone's Move screen waits for the owner's yes to the drawing.
- [ADR 1850](../../docs/adr/1850-a-customer-accepting-a-quote-accepts-the-record-it-is-about.md): a customer accepting a job's quote accepts the job and approves the lines quoted; the job then moves to Accepted by itself.
- [ADR 1860](../../docs/adr/1860-a-booking-form-makes-a-job.md): a booking form on the website makes a job, named after the form, with its site from the address typed.
- [ADR 1890](../../docs/adr/1890-stock-moved-between-places.md): stock moves between places by a transfer that is asked for, sent, then received; the count changes only at the send and the receive. The list of stock below minimum has "Move stock in" (agreed 2026-12-24), and Undo cancels a transfer only while it has not been sent. Amended 2026-12-24 by the owner's correction: a minimum means order more, never don't transfer, so no warning or tick holds a move up; a place with fewer than were asked for sends what it has and the rest stays to send; and whoever holds a van sends and receives on the phone, with Undo for ten minutes, and asks the warehouse for parts from it (agreed 2026-12-24): never refused for what the warehouse holds, and the short part shows for the office as one to order.
- [Stage 104](../../docs/stages/104-tradies-first-version.md): the first version, its 18 steps and what each reuses.

## Known gaps

See "The first version's gaps, by layer and owner" in
[`docs/domains/trades.md`](../../docs/domains/trades.md#the-first-versions-gaps-by-layer-and-owner).

## Where things live

There is no `products/tradies/` yet. When it exists:

- `products/tradies/product.ts`: the definition (packs, menu, words, `theme: "Tradies"`).
- `products/tradies/setup.ts`: the set-up records every client starts with.
- `products/tradies/scenarios/`: scenario tests.

The domain write-up is [`docs/domains/trades.md`](../../docs/domains/trades.md).

## Rules

- Packs stay general and never know they are in Tradies.
- A change to `products/tradies/` or to Tradies' plan updates this skill in the same PR.
