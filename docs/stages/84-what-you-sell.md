# Stage 84: What you sell, made where you see it, in the business's own colours

Read first: [`AGENTS.md`](../../AGENTS.md), [`docs/screen-standards.md`](../screen-standards.md)
(the editor kind), [`docs/ui-rules.md`](../ui-rules.md), ADRs
[1040](../adr/1040-a-thing-sold-is-made-in-one-editor-with-the-real-block-as-its-preview.md) and
[1041](../adr/1041-a-clients-brand-and-the-pages-it-hosts-for-buyers.md) (the decisions this stage
builds, accepted), [0402](../adr/0402-staff-and-customers.md) (audiences),
[0421](../adr/0421-the-client-app-binding-and-customer-sign-in.md) (the client-app binding),
[0424](../adr/0424-blocks-as-built.md) (blocks), [0479](../adr/0479-tax-at-checkout.md) (tax at
checkout), [0641](../adr/0641-agreement-points-a-pack-declares-documents-a-person-attaches.md)
(agreement points), [0680](../adr/0680-the-stock-behaviour.md) (stock),
[0910](../adr/0910-locations-a-base-record-inside-the-one-organisation.md) and
[0911](../adr/0911-located-and-agree-and-the-located-zone-default.md) (locations); stages [27](27-ticketing-and-ghetto.md),
[37](37-shop.md), [55](55-website-builder.md), [64](64-multi-location.md), [78](78-general-packs.md),
[79](79-places-and-presets.md) and [81](81-products.md); code: `packs/ticketing`, `packs/shop`,
`packs/memberships`, `packs/courses`, `packs/bookings`, `apps/app/src/components/fields/`,
`apps/screens/src/fake.ts`, `packages/core/src/orders/` (`tax.ts`, `gateway.ts`, `checkout.ts`),
`packages/core/src/fields/location.ts`, `packages/core/src/settings.ts`,
`templates/client/apps/web` (`src/server.ts`: pages rendered on the server call the host
directly), `packages/product/src/index.ts` (`ClientEnvironment`).

Status: **spec agreed (owner, 2026-12-01)**, from his reactions to the staff app on staging that
day and to a sketch of the event editor, then his agreement to the spec itself ("are the three
specs agreed so building can start?": "Yes"). His answers changed how buyers reach a client's
things: the shop first, server-rendered on the first gym's own website through the typed client,
on a staging copy of that site first; hosted pages and an embed later, and not needed for the
first gym. The build order changed with them.

## Goal

Everything a customer buys is made in one kind of screen: what you set up on the left, what the
buyer will see on the right, changing as you type. An event is made like a payment page is set up:
its name, its date, its place and its tickets, and beside them the real event page a buyer will
open. A draft stays a draft until "Put on sale", which first says what is still missing. A shop
item, a membership plan, a pass, a course and a drop-in are made the same way.

What the buyer sees carries the business's own look: its logo and its colours, on the pages a buyer
uses, in the emails a buyer gets, and in the editor's preview. A buyer buys on the business's own
website, server-rendered through the typed client with the platform's blocks: the shop first.
Hosted buying pages and an embed come later, for a business whose website is not code we can
build in.

## What exists today (from the code, `main` at 2026-12-01)

### How the staff app makes and changes a thing sold

- **Every thing sold is made by the generic form.** The list page
  (`apps/app/src/routes/_app/x/$object/index.tsx`) opens `CreateRecordDialog`
  (`apps/app/src/components/fields/create-record-dialog.tsx`): every writable field, in declaration
  order, saved with `record.create`. The record page (`apps/app/src/routes/_app/x/$object/$id.tsx`)
  edits fields inline (`fields/fields-card.tsx`) and adds `record/publish-card.tsx` for a
  publishable object. Nothing in the pack contract declares how a record is made: no form,
  sections, field order or editor (`packages/sdk/src/contract.ts`; the only "create" is a pack
  role's `writes.{object}.create`).
- **Designed screens are whole blocks a pack declares as `screens`** (`ScreenSpec`,
  `contract.ts`). Programs' builder (`packs/programs/blocks/programs-builder/program-builder.tsx`)
  is the best-designed editor: it autosaves a working copy (`programs.useWorkingCopy`,
  `packs/programs/client/index.ts`) and shows whether it is saved. Its layout, save state, versions
  and publish are hand-written inside the block, from the `ui-*` parts. Courses' builder
  (`courses-builder`) edits only a course's outline. There is no shared editor layout and no
  "leave with unsaved changes" guard anywhere in `apps/app/src`.

### What is sold, by pack

| Pack | What is sold | Its states | Made today | What the buyer sees |
| --- | --- | --- | --- | --- |
| Ticketing | `tickettype` of an `event` | event: draft, on sale, ended, cancelled | Generic form; ticket types in Settings, linked to an event by a required relation | `ticketing-events` (`EventList`, `EventSection`), `ticketing-checkout` (`TicketPicker`), from `x.ticketing.eventsOnSale` and `orderStart` |
| Shop | `variant` of an `item` | item: publishable; variant: active, retired | Generic form; variants on a record tab | Nothing: no pack tool, no blocks (stage 37 step 8, not built) |
| Memberships | `plan` (monthly), `passtype` (bought once) | draft, on sale, retired (a plain select) | Generic form | `memberships-plans`, `memberships-passes` |
| Courses | `course`, `bundle` (publishable), course `plan` (always offered) | published or not | Generic form, plus the outline builder | `courses-catalogue`, `courses-course`, `courses-subscribe` |
| Bookings | a drop-in `booking`, priced by the class type's `dropInPrice` | the class type has none | Generic form in Settings | `bookings-drop-in` |
| Offers | Nothing itself: discounts on the others | draft, active, paused, ended | Generic form and record actions | Only at checkout (`discount.check`, `order.quote`) |

The gym preset (`packages/presets/src/gym.ts`) covers the first five. Offers is a general pack the
gym does not have. `equipment` and `deals` hold money but sell nothing to a customer.

### The event in detail (`packs/ticketing/index.ts`)

- **Fields:** `name` (required), `startsAt`, `endsAt`, `timezone` (required; empty on create is
  filled with the organisation's zone, ADR 0460), `venue` (free text), five staff-only tax address
  fields (`taxCountry`, `taxRegion`, `taxPostcode`, `taxCity`, `taxAddress`), `description`
  (long text), `image` (a **url**, not a picture), `status`, `places`.
- **States:** draft to on sale and back, by staff; on sale to ended; draft or on sale to
  cancelled. **No move declares `requires`**, so an event goes on sale with no ticket types, no
  price and no tax address.
- **The ticket type** is its own record in Settings: `event` (required relation), `name`,
  `description`, `price` (currency, required), `places`, `onSaleFrom`, `onSaleUntil`,
  `maxPerOrder` (empty: 10), `depositAmount`, `balanceDue`. It is `sellable` (it grants a ticket),
  draws on the event's places (`capacity.pool: "event"`), and declares the agreement point
  `event` ("Buying a ticket", suggests a waiver). Its tax place is the event's five fields
  (`sellable.tax.place.via: "event"`).
- **The public sees** an event and its ticket types only while the event is on sale
  (`public.when`). `eventsOnSale` reads through `public.list`; it does not filter drafts itself.
- **What a buyer gets:** the routine mail kind `tickets` (plain text, `routine-mail.ts`), sent by
  the automation `ticketsByEmail` when the order is paid; each ticket's code, which its QR
  carries; the `ticketsUrl` page. There is no ticket PDF.

### The shop item in detail (`packs/shop/index.ts`)

- **Item:** `name`, `slug`, `description` (rich text), three picture fields (`image`, `image2`,
  `image3`; no gallery), `category`, up to three option names (`option1Name` to `option3Name`,
  e.g. Size, Colour), `weight`, and `whereSold` (online, in person or both; the host enforces it
  through `sellable.goods.soldIn`). It is `publishable` (draft or published, no archive).
- **Variant:** `item`, `name` (the full name), `option1` to `option3` (free text), `sku`,
  `barcode`, `price` (per variant, required), `costPrice` (read only), `maxPerOrder`, `weight`,
  `reorderAt`, `reorderQty`, `supplier` (an organisation marked as a supplier), state active or
  retired. Variants are free rows: nothing makes the rows from the options.
- **Stock** is not a field. It is the host's `stock` behaviour (ADR 0680): on hand, held and
  available in `core_capacity`, movements in `core_stock_movement`, always at the place
  `default`. Staff set it with `stock.opening` and `stock.adjust`. Stock in several places is
  stage 37 step 14, not built.
- **Delivery options** (`delivery`, in Settings) and **To send** (`shipment`) exist. Neither is a
  thing made in an editor.

### Payments, tax and readiness

- **Tax at checkout** (ADR 0479, `packages/core/src/orders/tax.ts`) is off by default
  (`order_tax`). When it is on, `placeOf` reads the sold record's place through `via` and refuses
  with `tax_place` when there is no two-letter country. It runs at `order.checkout`, after places
  are held, so a buyer finds out, not the staff member.
- **"Payments connected" has no status of its own.** `paymentsTarget`
  (`packages/core/src/orders/gateway.ts`) throws a ConfigError at checkout when no active payments
  connection exists.
- **No readiness check exists.** The closest is a state move's `requires` (fields that must be
  filled; `packages/core/src/records/transitions.ts`), used by Equipment and Leads. The refusals
  that matter for a sale are spread over buying and checkout: no currency, no return origin,
  payments not connected, `tax_place`, `no_price`, `agreements_due`, `sale_window`.

### Places, previews and the look

- **A business's place exists.** `location` is a base record (stage 64 step 1, ADR 0910, migration
  1390): name, short name, `address` (**one free-text field**), `timezone`, public, open or
  closed. The main location is always there. `located` (step 2, ADR 0911) is built; no pack uses
  it. The event does not link to a location.
- **Blocks fetch their own data** through the pack's hooks (`createTicketingHooks(react, client)`
  and the rest), passed in as a prop. `apps/screens` draws every block with dummy data by
  mounting the real hooks over a fake client (`apps/screens/src/fake.ts`), not by passing props.
  The staff app already mounts pack blocks as screens (`apps/app/screens-plugin.ts`).
- **The look is tokens.** Web blocks use the shared token names (`--primary`, `--radius` and the
  rest) from `templates/client/apps/web/src/styles.css`; the staff app uses the same names from
  `@composable-os/ui/globals.css`, with a dark theme. A block drawn in the staff app today gets the
  staff app's look.
- **A client's brand is not stored anywhere except two settings.** `org_name` and `org_logo` (a
  small `data:` image) are in `core_settings` (`packages/core/src/settings.ts`, set in Settings →
  General). No colour, font or corner setting exists in core, the product package, the SDK or the
  staff app. A web client's colours are its own copy of `styles.css`, which the host never sees. A
  native app's three colours are in the product's `mobile.app.colours`, checked for contrast
  (`packages/product/src/index.ts`, `contrastRatio`).
- **Where a buyer buys today:** a client's own web app built from the template (its Worker reaches
  the host through the `ClientApp` binding; customers sign in on its hostname, never the staff
  hostname, ADR 0421), or the host's plain `/buy` and `/order/$id` pages, "for development and for
  a deployment without one", unthemed. There is no embed. Host pages that could be framed send
  `frame-ancestors 'none'`.

## Decided by the owner (2026-12-01)

His words, on staging and on the sketch:

1. On "New ticket": *"This to me feels like a lazy approach to how a ticket would be created and
   isn't thought through."*
2. *"An event as a generic form feels wrong. If I was creating an event I'd expect to see
   something like setting up a stripe checkout - how it looks etc as I go."*
3. *"Also items in the shop - similar thoughts."*
4. **The editor's shape, for everything sold**: set-up on the left, what the buyer sees on the
   right. *"Yeah that's so much better."* The sections and details of each editor below are
   proposals.
5. **Rows edited in place are typed, headed columns.** On a ticket row whose box held "20 places":
   *"why is '20 places' in an input. That would just be a number 20. And there would be a price
   too"*.
6. **No "Send myself a test ticket" in the editor.** *"what is 'send myself a ticket' ... that's
   weird on this form. Remove that."* The top bar holds the draft's state and one action, "Put on
   sale".
7. **Clients are themed.** *"I think we should also be able to theme clients - like [the first
   gym] should get [its] purple. And then the ticket sales etc gets properly themed for embedding
   in the website."*

His answers when he agreed the spec (2026-12-01), to its questions:

8. **How much of the look a client sets:** a logo, one or two colours, and a font and a corner
   style from short lists. The staff app takes only the logo and an accent colour.
9. **Selling from the client's own website.** His answer, in full: *"An embed inside the site's
   pages first — I think the first thing we would set up is the shop. But for the shop - I feel
   like that should be a proper SSR thing. So an embed might be wrong for that. Probably a better
   approach is an SDK for building stuff on the client connected to the backend".* The
   coordinator replied that this is the platform's existing path (a client's own web app, rendered
   on the server, reaching the host through the typed client, with blocks copied in) and proposed
   the order below; he then agreed the specs with it on the table:
   1. **First, the shop on the first gym's own site,** server-rendered, through the typed client
      and copied-in blocks: Shop's public operations (browse, item, basket, checkout hand-off) and
      its web blocks are built first.
   2. **The brand reaches that site as tokens** through the typed client and the blocks, so the
      site gets the client's colours and logo without entering them again.
   3. **Hosted pages and an embed are later,** for a client whose website is not code we can build
      in. They are the last steps and are not needed for the first gym.
   4. **Tickets, memberships and courses follow the same route** after the shop.
10. **A staging copy of the first gym's website.** His words: *"we should probably set up a
    staging [gym] website deployment - with all this working and have it so it doesn't show on
    google".*

## The design

### Part A: the sell editor, one shared part

One screen, built once in the staff app's shared parts and declared by a pack, used by every thing
sold. It is the **editor** kind of `docs/screen-standards.md` made concrete for a thing a customer
buys (E1 to E6 all apply), with one amendment proposed (below).

**The layout.**

- **The top bar:** the thing's name, its state in words ("Draft", "On sale", "Ended"), whether
  changes are saved, and one action. For a draft the action is **Put on sale**; for a thing on sale
  it is **Take off sale** in the menu beside it, with Duplicate and Archive. Nothing else.
- **Left, the set-up:** the pack's sections, in its order, each with a heading and a one-line
  "what this is for". A section that is complete says so with a tick; one that is missing
  something the readiness check needs says what.
- **Right, the preview:** the real customer block, drawn with the draft's values (Part B), with a
  **Phone / Desktop** switch above it. It changes as you type.
- **On a phone:** one column, two tabs at the top, **Set up** and **Preview** (the preview at phone
  width). The top bar and its action stay put.

**Saving: drafts are real records.** A new thing is created as a record in its draft state the
moment "New" is pressed (an event in `draft`, a shop item unpublished, a plan in `draft`), and
every change is saved through `record.update` as it is typed (after a short pause), like the
Programs builder's working copy. The reasons, from how states work today:

- The draft state already exists on every sold object, and the visibility seam already hides it
  from the public (`public.when`, `publishable`). Nothing new decides what a buyer can see.
- Child records need a parent to point at: a ticket type's `event` and a variant's `item` are
  required relations. Unsaved client state would have to invent ids and save a tree at the end.
- Operations stay the only writer. The assistant, the API and a second staff member see the same
  draft, and a closed tab loses nothing.
- Unsaved client state was rejected for these reasons. Its one advantage, no half-made records,
  is met by the draft state itself (U8: nothing half-set-up shows to a buyer) and by Archive.

**Once on sale, changes are not autosaved.** A thing on sale changes what buyers see and pay. The
editor then holds changes and shows **Save changes** with a line saying what buyers will see
change ("The Early bird price goes from $25 to $30"), as S3 and U11 ask. A publishable object
(shop item, course) keeps its working copy and publishes, as today.

**Child rows in place.** A section may hold the thing's child records (ticket types in an event,
variants in a shop item) as a small grid:

- Headed columns, one per field the pack names for the row (for a ticket type: **Ticket**,
  **Price**, **Places**). Each cell is the field's typed input: money with the currency sign
  beside the box, a plain number for places, a date picker for a date.
- A unit is in the heading or beside the box, never part of the value. An empty number that means
  "no limit" says so in the box ("No limit") and saves as empty.
- Each row opens downwards for its other fields ("More": on sale from and until, most per order,
  deposit and balance due). A row is added with **Add a ticket** under the grid, removed with undo
  (U20), and reordered by dragging.
- A row is a real record created at once with its parent's relation set, saved as typed, through
  `record.create` and `record.update`. A row with sales cannot be removed, only taken off sale.

**What a pack declares.** A new `editor` key on the object in the pack contract
(`packages/sdk/src/contract.ts`, checked by `cos ext check`):

```ts
editor: {
  kind: "sell",
  sections: [
    { key: "what", label: "What and when", fields: ["name", "startsAt", "endsAt", "description", "picture"] },
    { key: "where", label: "Where", place: { location: "location", elsewhere: [...] } },
    { key: "tickets", label: "Tickets", fields: ["places"],
      rows: { object: "ticketing.tickettype", via: "event",
              columns: ["name", "price", "places"],
              more: ["onSaleFrom", "onSaleUntil", "maxPerOrder", "depositAmount", "balanceDue"] } },
    { key: "before", label: "Before they buy", agreements: "event" },
  ],
  leftOut: ["venue"],            // E1: fields deliberately not on the editor
  preview: [{ block: "ticketing-events", export: "EventSection", shape: "eventOnSale" }, ...],
  sale: { to: "on_sale" },       // the move "Put on sale" makes (or `publish: true`)
}
```

- Every writable field is in a section or in `leftOut`; the check fails otherwise (E1).
- Section kinds are few and shared: fields, rows, a place (below), agreements, a picture set.
  A pack never ships its own editor screen for a thing sold; when it needs a kind that is not
  there, adding it to the shared part is part of the work (screen standards: built from the
  shared parts).
- Labels and helps come from the fields and the product's words (stage 81), never the shared part.
- The declaration is also what gives the object its **New** button and opens the editor from the
  list and from a record (the create-declaration work in Dependencies). The record page keeps its
  tabs (sales, history) beside the editor for a thing on sale.

**The amendment to the screen standards.** Two changes, made when the event editor is built:

- **E7.** *Where a customer buys the thing: it is put on sale by one action, which first says
  everything still missing, and the editor's preview is the buyer's real screen.*
- Ticket types move from the set-up example list (section 5) to the editor: they are part of
  making an event, not the business's rules.

### Part B: the live preview is the real block

- **The block is the real one,** from `packs/<id>/blocks/`, the same file a client app copies. Its
  hooks are mounted over a **preview client**: `apps/screens/src/fake.ts` moved into
  `@composable-os/client` as `previewClient`, which answers the block's public query (for an event,
  `x.ticketing.eventsOnSale`) from the draft, and answers every mutation by doing nothing (the
  Buy button says "This is a preview").
- **The draft becomes the public shape in one place.** Each pack's public tool already turns
  records into what a buyer receives (`eventsOnSale` builds `EventOnSale`). That shaping becomes a
  pure function in the pack's `client/` package (`toEventOnSale(event, ticketTypes)`), called by
  the public tool on the host and by the editor in the staff app. One function, so the preview
  cannot drift from what buyers get.
- **No public operation sees drafts.** The preview never calls the public operation: the editor
  holds the draft it is editing (read by staff through `record.get`, as now) and shapes it
  locally. The visibility seam, `public.when` and every operation's audiences are unchanged
  (ADR 0402).
- **Staff see only what the public would see.** The shaping function is given only the fields the
  object's `public.read` lists (the shared part filters them from the contract before calling it),
  so a staff-only field (a cost price, a tax postcode) cannot appear in the preview by mistake.
  Availability in a preview is the places set, since nothing is sold.
- **It is drawn in a frame.** The preview is a same-origin frame (a staff app route, framed only by
  the staff app) sized to the chosen width, so the block's own phone and desktop breakpoints apply,
  and so the client's brand tokens (Part F) and the light theme apply inside it without touching
  the staff app's look. The editor sends the draft to the frame with `postMessage`, checked by
  origin.
- **A pack without its customer block cannot have a preview.** The shop has none yet; step 1
  builds its web blocks and its shaping function (Part G), before its editor.

### Part C: readiness, a host rule

"Put on sale" first asks the host what is missing, and the host refuses the move for the same
reasons whoever asks.

- **One operation, `sale.readiness`** (staff, `records:read`, every actor): given an object and an
  id, it answers `{ ready, missing: [{ code, message, field?, section?, fix? }] }`. The editor
  shows each line under its section with a way to fix it in place (U17); the assistant and the
  API get the same list.
- **The same check runs inside the move.** The state move a pack names in `editor.sale` (or the
  publish) calls it and refuses with `rule: "not_ready"` and the list. So a thing cannot be put
  on sale by a route that skipped the screen.
- **What the host checks, from what the object already declares** (no pack writes these):
  - a `sellable` thing, or at least one sellable child row (`no_rows`: "Add at least one ticket");
  - every sellable row has a price (`no_price`), and the business has a currency (`no_currency`);
  - payments are connected (`payments_not_connected`, from the same test as `paymentsTarget`,
    with a link to Settings → Integrations; this also gives the app a status it lacks today);
  - a return origin is set (`return_origin`), so checkout can come back;
  - when tax at checkout is on, the thing's tax place resolves to a country (`tax_place`), using
    `placeOf` itself;
  - fields the move `requires`, as today.
- **What a pack may add** is declarative only: `requires` on its move, and row rules
  (`rows: { min: 1 }`). No pack code runs in the check.
- **Warnings that do not block** are in the same list with `blocking: false`: no picture, no
  description, a sale window that has already closed, an agreement point with nothing attached.

### Part D: "Where" for an event

- **One choice:** **Our place** (a location; with one location it is just that, with several, a
  picker) or **Somewhere else** (a name and an address). The time zone and the tax address come
  from the location and are asked for only for somewhere else.
- **The location needs a structured address.** Today `location.address` is one free-text field,
  so it cannot be a tax place. The location gets the five parts the tax place reads (country,
  region, postcode, city, street), entered with the proper country, state and postcode inputs
  being built elsewhere (Dependencies); the free-text address stays as the line shown to people.
  If that work already adds the parts, this stage uses them and adds no migration.
- **The event gets a `location` relation**, optional, empty meaning somewhere else. Not
  `located`, which requires one. Its zone follows the location's while it has one (ADR 0911's
  rule, applied to an optional relation).
- **The tax place reads one address.** `sellable.tax.place` gains a first choice: through `event`,
  then the event's `location` if set, else the event's own address. `placeOf` is unchanged apart
  from following the extra step.
- **Existing events lose nothing.** The five tax fields and `venue` stay where they are, as the
  "somewhere else" address (`venue` becomes its name), relabelled and no longer staff-only in the
  editor. A one-off pack data step links an event to the main location when its time zone is the
  location's and its address fields are empty or match the location's; every other event stays
  "somewhere else" with its fields untouched. The event's own `timezone` stays and is filled from
  the location when one is set. No column is dropped.

### Part E: each thing sold

#### The event (Ticketing), in full

| Section | Fields | Notes |
| --- | --- | --- |
| **What and when** | Name; Starts; Ends; About it; Picture | Starts and ends in the place's zone, shown beside them. The picture is a real picture (E3): a new `picture` image field; an existing `image` link is kept and shown until a picture is chosen |
| **Where** | Our place, or somewhere else (name and address) | Part D. Replaces the time zone field and the five tax fields |
| **Tickets** | Places at the event; the ticket grid: Ticket, Price, Places; under each: on sale from and until, most per order, deposit and balance due | Places empty: "No limit beyond each ticket's". Deposit and balance due shown together, both or neither |
| **Before they buy** | The agreement buyers sign at the point "Buying a ticket", or none | Agreements attach per point today (ADR 0641), so this is every event's, shown and changed here (decided by this spec) |

- **Preview:** the event as `ticketing-events`' `EventSection` shows it, then the ticket picker
  (`ticketing-checkout`'s `TicketPicker`) with the agreement step when one is attached.
- **Readiness:** at least one ticket; every ticket priced; a start; payments; the tax place when
  tax is on. Warning: no picture; a ticket whose sale window has closed.
- **Put on sale** moves draft to on sale. **Take off sale** moves it back (no sales) or, with
  sales, asks whether to stop sales and keep the event (a new move is not needed: on sale to draft
  already exists, and tickets sold stay valid).
- **Ticket types leave Settings.** They are made only inside their event. The Settings list goes;
  the object stays (`navigation: none`) and its record page opens the event.

#### The shop item (Shop), in full

What Shop's model supports today, and what this adds, per part:

| Section | Fields | Model today | This stage |
| --- | --- | --- | --- |
| **What it is** | Name; About it; Category | Yes | None |
| **Pictures** | Up to three, ordered, the first is the tile | Three image fields | A picture set section over the three fields (drag to order, add and see in place); more than three is out of scope |
| **Options and variants** | Option names (Size, Colour, up to three), each with its values; the variant grid | Option names on the item; free-text values per variant; free rows | The grid is **made from the options**: values entered as chips per option make one row per combination; a row can be turned off. Columns: **Variant** (read only, from the options), **Price**, **SKU**, **In stock**. Under each: barcode, most per order, weight, reorder at and quantity, supplier |
| **Price** | One price for all, or per variant | Per variant only | "Same price for all" sets every row; changing one row turns it off |
| **Stock** | In stock per variant, where it is kept | `stock` behaviour, one place (`default`) | The grid's **In stock** cell sets opening stock through `stock.opening` (a new item) and `stock.adjust` with a reason (an item on sale); "Kept at" shows the one place until stage 37 step 14 |
| **Supplier** | The supplier for the item, overridable per variant | Per variant, an organisation | An item-level picker fills every row; picked by search (E4) |
| **Where it is sold** | Online and at the desk; online only; at the desk only | `whereSold` | Shown as three choices with what each means; "At the desk only" hides the online preview tab |

- **Preview:** the shop page tile and the item page: `shop-items` and `shop-item`, which step 1
  builds first for the client's own website (Part G), with their hooks, their shaping function in
  `packs/shop/client`, their `apps/screens` previews and docs. They are the web part of stage 37
  step 8, built here and not twice.
- **Readiness:** at least one variant on; every variant priced; a picture (blocking: a shop tile
  without one is broken); payments; a delivery option when sold online; the tax place when tax is
  on. Warning: no stock on any variant.
- **Put on sale** publishes the item (`publishable`); its variants are already active.

#### The others

Each has the same layout; their sections:

| Thing sold | Sections | Preview (real block) | Put on sale | Model changes |
| --- | --- | --- | --- | --- |
| **Membership plan** | What it is (title, summary, about); Price (price, per week or month, trial days); What it covers (classes or sessions, which class types and services, days and times, uses per period); Pausing (shortest, longest); Before they join (agreement) | `memberships-plans`' plan card | draft to on sale | `status` becomes declared `states` with the move, so readiness can sit on it |
| **Pass** | What it is; Price; What it covers (uses, valid for days, the same limits); Intro offer (one per person); Before they buy | `memberships-passes`' pass card | draft to on sale | As plans |
| **Course** | What it is (title, summary, about, level, theme); Pictures (cover, trailer); Price and when on sale; Outline (the existing builder, as a section) | `courses-course`, and its catalogue tile | publish | None |
| **Bundle** | What it is; Pictures; Courses in it (picked by search, two to ten); Price | `courses-catalogue` tile | publish | None |
| **Course plan** | What it is; Price; Trial | `courses-subscribe` | draft to on sale | Gains a draft and on sale status (today every plan is offered at once) |
| **Drop-in** (on the class type) | Drop-ins (allowed, price, empty meaning the business's price) | `bookings-drop-in` for a class of that type | none: the class type is set-up, so its editor is the set-up page with this section and the preview beside it | `dropInPrice` becomes a currency field |

Offers sells nothing itself and keeps its form for now; a discount's preview (the checkout with it
applied) is out of scope. Delivery options and services are set-up, not things sold.

### Part F: a client's brand

**What it is** (the owner's decision 8). A short, fixed set: the business's **name** and **logo**
(both exist), **one brand colour**, an optional **second colour** for highlights, a **font** from a
short list, and a **corner style** (square, soft, round). The same set stage 55 decided for its sites ("its logo, a
few colours, one font from a short list"), so stage 55 reads this setting rather than making its
own.

**Why it is the client's, when the menu and the words are the product's.** Stage 81 keeps
structure and words with the product: every gym has the same menu and the same words, and a client
never changes them. A brand is not structure. It is the client's identity, like its name and the
address its email comes from, which are already the client's. So it is a per-client setting, it
changes **look only** (tokens), and it can never add, hide, move or rename anything.

**Where it is stored, who changes it, how it starts.**

- In `core_settings`, beside `org_name` and `org_logo`: one `brand` value (colours as `#rrggbb`,
  the font's key, the corner style). The logo moves from a `data:` URL to the media store, so a
  mail and a page can show it by address; the setting keeps its id. No migration.
- Changed by an admin in **Settings → Your business → General**, through `settings.brand.update`
  (`settings:manage`; an AI's change waits for a person). The page shows the staff sidebar, a
  buyer's event page and a ticket email side by side as it changes.
- **A sensible start:** the product's default (the template's neutral look) until set. At the
  first install, `cos deploy` and `cos client add` take an optional `--brand-colour`; a bespoke
  client's repository product definition may carry a `brand`, used at its first install and never
  again (the admin's setting wins afterwards). A native app's `mobile.app.colours.primary` seeds it
  when present.

**Safe colours, decided by the host.** The host derives every token from the chosen colours, never
the colours themselves:

- From the brand colour it makes a scale (light to dark) and picks the button colour and the text
  on it so text reaches 4.5:1 and the button reaches 3:1 against the page, in light and in dark.
- A colour that cannot pass is adjusted (made darker or lighter, keeping its hue) and the admin is
  told plainly: "Text on your purple was hard to read, so buttons use a slightly darker purple."
  The admin can see both and keep the adjusted one; a failing colour is never used as is.
- The contrast function already written for native colours (`contrastRatio`) moves to a shared
  package so one rule decides both.

**What it themes.**

- **Everything a customer sees that the host draws or sends:** the customer blocks (through the
  tokens, below), the hosted buying pages (Part G), the host's own `/buy` and order pages, the
  routine mail (a simple HTML layout with the logo and a button in the brand colour, keeping the
  plain-text part; today's mail is plain text only), the ticket page and its QR, and the TV page
  (stage 83 reads the same tokens).
- **The staff app, a little** (decision 8): the logo at the top of the sidebar and the brand colour
  as the accent (primary buttons, the selected menu item, focus rings), in its safe light and dark forms.
  Nothing else changes; the staff app is not restyled.
- **The editor's preview** shows the brand, because it is the real block with the client's
  tokens.

**How it reaches the blocks.** The web blocks already draw only with tokens (`--primary`,
`--primary-foreground`, `--radius`, the font). Theming is setting tokens, not changing blocks:

- `brand.tokens` (public audience, read only, no personal data) returns the derived tokens as CSS
  variables, and the typed client gives them to a client's own site (decision 9.2): a page
  rendered on the server reads them through the `ClientApp` binding, as it reads everything else. Opening it to `public` is a reviewed change (ADR 0402), recorded in ADR 1041: it
  returns only what any visitor sees on the page.
- The template's web app writes them into the page's `<style>` before its own `styles.css`, read
  through the `ClientApp` binding and cached. The template's `styles.css` stops hard-coding the
  brand tokens. A client that restyled its copied blocks keeps its own: its `styles.css` comes
  after and wins for any token it sets (ADR 0424: blocks are the client's once copied). `cos diff`
  shows the template change.
- Native apps keep `brand.ts`, written at build time; `cos deploy` writes it from the setting.
  A changed brand reaches a native app at its next build.

### Part G: buying on the client's own website

**Today** a client either runs the template's web app (TanStack Start, rendered on the server; its
Worker reaches the host through the `ClientApp` binding, and pages rendered on the server call the
host directly; customers sign in on its own hostname, never the staff hostname, ADR 0421) or has no
buying pages but the host's plain, unthemed `/buy` page. The first gym's website is its own
codebase with the platform beside it.

**The route, in the owner's order** (decision 9):

1. **The shop on the client's own site, server-rendered (first).** Shop's public half is built in
   this repository: the public reads a shop page and an item page need (published items sold
   online, with their variants, prices and stock shown as `stock.get`'s `show` allows), shaped by
   one function in `packs/shop/client` (Part B's rule, so the editor's preview later uses the same
   one), the basket on the device priced by `order.quote` (public, built), and the checkout
   hand-off through `order.start` (public, built) to the provider's page and back. Then the web
   blocks: **shop** (`shop-items`, the tile grid), **item** (`shop-item`: pictures, options, price,
   stock low or sold out, Add to basket), **basket** and **checkout** (delivery choice, address for
   post, the agreement step if any, then the provider). The client's site copies them (`cos add`)
   and renders them on the server through the typed client. Any shop tool opened to `public` is a
   reviewed change (ADR 0402), named in its PR.
2. **The brand as tokens on that site.** `brand.tokens` through the typed client, written before
   the site's own styles, so the copied blocks wear the client's colours, font, corners and logo
   with nothing typed twice (Part F).
3. **A staging copy of the client's website, out of search** (decision 10), where all of this is
   tried before the live site gets it. Below.
4. **Tickets, memberships and courses follow the same route** after the shop: their web blocks
   exist (`ticketing-events`, `ticketing-checkout`, `memberships-plans`, `memberships-passes`,
   `courses-catalogue`, `courses-course`, `courses-subscribe`), so on the client's site this is
   copying them in, with the brand, on staging first.
5. **Hosted buying pages, later** (not needed for the first gym). For a client whose website is
   not code we can build in: the platform deploys the template's web app for the client with only
   the buying pages, on the client's own address (`shop.<their domain>` once they connect it,
   `<client>.composableos.dev` until then, as their email does), themed by the brand, linked from
   its site. Checkout leaves for the payment provider's page and comes back, at the top of the
   window. No public operation is opened beyond the route above.
6. **An embed, later still** (not needed for the first gym). A short script the client pastes
   into its site, which puts one buying page in a frame that resizes itself (`postMessage`,
   origin-checked). The host allows framing only from the origins the admin lists
   (`frame-ancestors`, like the return origins). Payment opens at the top of the window or a new
   tab. Browsers block a framed site's cookies, so a frame buys as a guest (email and the order's
   link) and "Sign in" opens the hosted page. The owner's own words weigh against it for the shop
   ("an embed might be wrong for that").

**Why this order.** It is what the owner asked for, and it is the platform's existing path: the
template already renders on the server and reaches the host through the typed client; blocks are
copied in and restyled (ADR 0424). A server-rendered shop is indexed by search engines, has the
buyer's sign-in first-party on the client's own hostname, and has none of a frame's cookie and
clickjacking problems. Hosted pages are the same blocks in the template, so building the route
first wastes nothing for them.

**Not yet confirmed:** whether the first gym's website already calls the host through the typed
client. It is its own codebase; the first build step in its repository checks this there and says
what it found. If it does not, that step adds the typed client and the `ClientApp` binding (the
`start-client-app` skill's `cos init`, adopting the repository in place) before any block is
copied in.

**How this meets stage 37 step 8** (Shop's customer blocks, not built). Step 1 here builds the
**web** customer blocks for the shop, the item, the basket and checkout, with their hooks and
previews: that part of stage 37 step 8 is done here and not built twice. Stage 37 step 8 keeps
what is left: the native blocks, the web "At the gym" page and "my orders" with shipment state,
the staff screens for stage 47, and its e2e test. Stage 37's spec carries a dated note saying so.

#### A staging copy of the client's website, kept out of search

The owner's decision 10. A staging deployment of the client's website, pointed at the staging
host, where the shop and the rest are tried before the live site has them:

- **Kept out of search three ways:** an `X-Robots-Tag: noindex, nofollow` header on every
  response; a `/robots.txt` that disallows everything; and an address linked from nowhere (not the
  live site, not a sitemap, not mail). Optionally behind a sign-in (Cloudflare Access on its
  hostname, set up by a person), so only people asked can open it.
- **Work in the client's repository,** delivered as a pull request the owner merges. A build
  session there opens it and never merges.
- **In an environment a merge to main cannot confuse with live:** its own named environment
  (`staging`) with its own Worker and hostname, deployed by `cos deploy --env staging` (or a
  workflow that names `staging` and is run by a person), never by the job that deploys live. The
  step checks that repository's CI for a deploy on merge and says what it found.

**What the template needs** so every client gets this. The template's `product.ts` already allows
environments (`environments.staging`, with `live: false` and `web.hostname`), and `cos deploy
--env staging` deploys a host and a web Worker named for it. What it lacks is keeping a web
environment out of search:

- `ClientEnvironment.web` gains `search` (default `false` for an environment that is not live,
  `true` for live); `cos deploy` passes it to the web Worker as a variable;
- the template's web Worker (`src/server.ts`), when `search` is off, adds the header to every
  response it serves (pages, routes and errors alike) and answers `/robots.txt` with
  `Disallow: /`;
- `cos deploy` warns when a live environment has `search` off, and `docs/deploying.md` gains the
  staging website's runbook, the optional sign-in included.

## Out of scope

- The generic create form as a default, list view types, and the time zone, country, state and
  post code inputs (other work in flight; Dependencies).
- Seeing a ticket email before buyers do. Not built.
- Discounts' editor and preview; delivery options; services and appointments (stage 49).
- Stock in several places (stage 37 step 14); more than three pictures on a shop item.
- An agreement chosen per event (decided by this spec: one per "Buying a ticket").
- A free design or theme editor, fonts outside the short list, pages and menus (stage 55).
- The native customer blocks in the preview (the staff app does not run react-native-web); the
  preview is the web block.
- The shop's native blocks, "At the gym" and "my orders": stage 37 step 8.
- What each place shows on its Overview, and "what good looks like" for each place: stage 80,
  reserved for that. This stage is what stage 80's Events and Shop places open when you make or
  change a thing sold; stage 80 should take these editors as given.

## Acceptance criteria

**Step 1, the shop's public half.**

1. The public reads for a shop page and an item page: published items sold online only, their
   active variants, prices, and stock as `stock.get`'s `show` allows; a draft, an unpublished item,
   a retired variant and an item sold only at the desk are never returned (a test calls each as
   the public).
2. The shaping is one function in `packs/shop/client`, used by the public read; the editor's
   preview (step 5) uses the same one.
3. Web blocks `shop-items`, `shop-item`, the basket (kept on the device, priced by `order.quote`)
   and checkout (delivery, address for post, the agreement step, then `order.start` and the
   provider's page and back), each with its hooks over the typed client, its `apps/screens`
   preview and its docs; drawn only with tokens; they render on the server in the template.
4. Any shop operation opened to `public` is named in the PR as a reviewed change (ADR 0402).
5. One e2e test in the template: a visitor opens the shop, picks a hoodie's size, puts it in the
   basket and reaches the provider's (test) page.

**Step 2, the sell editor.**

1. The SDK has the `editor` declaration; `cos ext check` fails a sell editor that leaves a
   writable field out of every section and out of `leftOut`, names an unknown field, or rows of an
   object with no required relation to it.
2. The shared part draws the top bar (name, state, saved or not, one action), the sections with
   their ticks, and the preview pane; on a phone, two tabs, Set up and Preview.
3. **New** creates the draft record at once and opens the editor; every change in a draft is saved
   through `record.update` after a pause, with "Saved" or what failed; leaving while a save waits
   asks first (E5).
4. A thing on sale holds changes behind **Save changes**, which first lists what buyers will see
   change.
5. **Child rows are a grid with headed columns.** Every cell is the field's typed input: money
   with the currency sign beside the box, a plain number for a count, empty shown as "No limit"
   where empty means that. A unit is in the heading or beside the box, never in the value. A test
   fails a grid cell rendered as free text for a currency or number field.
6. A row is added, opened for its other fields, removed with undo and reordered; each is a real
   record saved through operations; a row with sales cannot be removed.
7. Labels come from fields and the product's words; the shared part contains no pack's words. A
   fixture pack (not ticketing) gets a working editor from the declaration alone.
8. `docs/screen-standards.md` gains E7 and moves ticket types to the editor, with the owner's
   agreement.

**Step 3, the live preview.**

1. `previewClient` is in `@composable-os/client`; `apps/screens` uses it from there.
2. A pack's public shaping is one function in its `client/` package, used by its public tool and by
   the preview; the tool's tests pass unchanged.
3. The preview gets only the fields in `public.read`; a test puts a staff-only value in the draft
   and finds it nowhere in the preview.
4. No operation's audiences change; a test calls each public operation as the public for a draft
   and gets nothing, as before.
5. The preview is a same-origin frame at phone or desktop width, framed only by the staff app;
   it updates within a second of typing; its Buy buttons do nothing and say so.

**Step 4, readiness.**

1. `sale.readiness` returns each missing thing listed in Part C, with its section and fix.
2. The move or publish in `editor.sale` refuses with `rule: "not_ready"` and the same list,
   whoever calls it, including the assistant; a test moves a draft with no rows by `record.transition`
   and is refused.
3. Payments not connected, no return origin and a missing tax place while tax is on each appear
   before checkout, not at it.

**Step 5, the shop item editor.**

1. Shop declares the editor; options make the variant grid (sizes and colours typed once, a row
   per combination, any row switched off); "Same price for all" works; In stock sets and adjusts
   stock through the stock operations.
2. The preview is step 1's `shop-items` tile and `shop-item` page, fed by step 1's shaping
   function.
3. Readiness covers a picture and a delivery option when sold online.
4. One e2e test: make a hoodie in three sizes and two colours, set stock, put it on sale.

**Step 6, the brand setting.**

1. `settings.brand.get` and `settings.brand.update`; the logo in the media store.
2. The derived tokens pass 4.5:1 for text and 3:1 for buttons in light and dark for any colour; a
   failing colour is adjusted and the admin told; a test runs a set of hard colours (yellow, light
   grey, pure blue).
3. The start from `--brand-colour`, a client repository's `brand` or the native colours, used
   once.

**Step 7, the brand on what customers see.**

1. `brand.tokens` is public, read only, and returns only tokens and the logo's address; the typed
   client offers it.
2. The template writes them before its `styles.css`, on the server; a client's own token in
   `styles.css` wins.
3. Routine mail has the HTML layout with the logo and brand button and keeps its plain text.
4. The host's buy and order pages, the ticket page and the editor's preview use them.

**Step 8, a staging website kept out of search: the template.**

1. `ClientEnvironment.web.search`, off by default for an environment that is not live; `cos
   deploy --env <name>` passes it to the web Worker.
2. With it off, every response the template's web Worker serves carries
   `X-Robots-Tag: noindex, nofollow`, and `/robots.txt` disallows everything; a test checks a
   page, an operation route, a redirect and an error.
3. `docs/deploying.md` has the staging website's runbook: its environment, its hostname linked
   from nowhere, the optional sign-in in front, and that only a named run deploys it.

**Step 9, the first gym's staging website.** In the first gym's repository (a build session there
opens a PR and never merges; the owner merges):

1. It says what it found: whether the site calls the host through the typed client, and whether
   any CI job deploys on a merge to main.
2. A `staging` environment pointed at the staging host, with its own Worker and an address linked
   from nowhere, kept out of search the three ways (step 8's template work, or the same three in
   the site's own code when it is not built from the template), optionally behind a sign-in.
3. It cannot be deployed by the job that deploys live, and a merge to main does not deploy it.

**Step 10, the shop on the first gym's website.** In the first gym's repository, on staging first:
the typed client in place (added if step 9 found none), step 1's blocks copied in (`cos add`) and
rendered on the server, wearing the brand's tokens (step 7); a visitor on staging buys an item
with the test provider. Live only when the owner merges it.

**Step 11, Where.**

1. The location has the five address parts; the event has an optional `location`; the tax place
   follows the location when set.
2. The data step links events that match the main location and leaves the others as somewhere
   else; a test with both kinds shows every old value still there and the same tax place for each.
3. The time zone and tax address are asked for only for somewhere else.

**Step 12, the event editor.**

1. Ticketing declares the editor with the four sections; the preview is `EventSection` and
   `TicketPicker` with the draft's values and the client's brand.
2. Ticket types are made and changed only in their event; the Settings list is gone; an old link
   to a ticket type opens its event.
3. "Before they buy" shows the agreement attached to "Buying a ticket" and changes it there, for
   every event (decided by this spec).
4. "Put on sale" with no ticket says "Add at least one ticket" under Tickets; with everything set,
   the event is on sale and appears in `eventsOnSale`.
5. The picture is added and seen in place; an existing image link still shows.
6. One e2e test: make an event, add two tickets, see them in the preview, put it on sale.

**Steps 13 to 15, the others.** Each thing in the table has its editor, its preview and its
readiness; plans and pass types have declared states; the course plan has a status (its existing
plans on sale); `dropInPrice` is a currency field with its values kept.

**Step 16, tickets, memberships and courses on the first gym's website.** In the first gym's
repository, on staging first: the existing web blocks for events and tickets, plans and passes,
and courses copied in and rendered on the server with the brand; a visitor on staging buys a
ticket and a pass with the test provider.

**Step 17, the staff app's accent.** The logo in the sidebar and the accent in its safe forms;
nothing else changes; a screenshot test in light and dark.

**Step 18, docs, pictures and the site.** Pack overviews and a guide to making things sold,
setting the brand and selling on a client's own site (a staging copy first); `pnpm --filter
@composable-os/screens shoot`; `SITE.md` checked for what it says about selling and the look.

**Step 19, hosted buying pages** (later; not needed for the first gym). `cos deploy` (and the
fleet) can deploy the buying pages for a client on its address; they show the client's events,
shop, plans, courses and drop-ins, themed; checkout goes to the provider and back; the buyer signs
in on that hostname.

**Step 20, the embed** (later; not needed for the first gym). The script, the self-sizing frame,
the admin's list of allowed sites, `frame-ancestors` from it, payment at the top of the window,
guest buying in a frame.

## Dependencies

- **The create declaration** (in flight elsewhere): a record has a New button only when its pack
  declares how it is made by hand. The `editor` declaration is one such way.
- **List view types** (in flight): no calendar of shop items; the libraries these editors open from.
- **Proper inputs for time zone, country, state and post code** (in flight): Part D's address uses
  them.
- **Stage 37 step 8** (the shop's customer blocks): step 1 here builds their web part (shop,
  item, basket, checkout); stage 37 step 8 keeps the native blocks, "At the gym", "my orders", the
  staff screens and its e2e test.
- **Stage 64** (locations): built steps 1 and 2.
- **Stage 81** (products): the words labels come from; the brand is the client's, beside it.
- **Stage 83** (the TV): reads the brand tokens.
- **Stage 55** (website builder): reads the brand setting when built.
- **The first client** (stage 66 step 9) and its repository for steps 9, 10 and 16, and a staging
  host for it to point at.

## Migrations and numbers

Block CM: migrations 1650 to 1669, ADRs 1040 to 1049.

- ADR **1040**, a thing sold is made in one editor with the real block as its preview (Parts A to
  E). ADR **1041**, a client's brand and the pages it hosts for buyers (Parts F and G).
- Migration **1650**, only if the address inputs work has not added them: the location's five
  address parts. Everything else is pack fields (the schema reconciler) and `core_settings` rows.
  The staging website (steps 8 and 9) needs no migration.
- The event's data step (Part D) is a pack data step, not a core migration.

## Suggested build order

The owner's order (decision 9): the shop's public half on the client's own site first, then its
item editor; the brand beside them, reaching that site as tokens; a staging copy of the first
gym's website to try it on; then events and the rest; hosted pages and the embed last, and not
needed for the first gym.

| # | Step | Where |
| --- | --- | --- |
| 1 | The shop's public half: public reads, shaping, basket and checkout hand-off, web blocks | Shop, template |
| 2 | The sell editor (Part A) | SDK, staff app |
| 3 | The live preview (Part B) | client package, staff app, packs |
| 4 | Readiness (Part C) | core |
| 5 | The shop item editor | Shop |
| 6 | The brand setting | core |
| 7 | The brand on what customers see, through the typed client | core, client package, template, mail |
| 8 | A staging website kept out of search: the template | product, `cos`, template |
| 9 | The first gym's staging website | the first gym's repository |
| 10 | The shop on the first gym's website | the first gym's repository |
| 11 | Where (Part D) | core, Ticketing |
| 12 | The event editor | Ticketing |
| 13 | Membership plans and passes | Memberships |
| 14 | Courses, bundles and course plans | Courses |
| 15 | Drop-ins on the class type | Bookings |
| 16 | Tickets, memberships and courses on the first gym's website | the first gym's repository |
| 17 | The staff app's accent | staff app |
| 18 | Docs, pictures and the site | docs |
| 19 | Hosted buying pages (later; not needed for the first gym) | template, `cos`, fleet |
| 20 | The embed (later; not needed for the first gym) | host, template |

**First, and in parallel:** steps 1, 2, 6, 8 and 11 need nothing and can start together (1 and 5
both touch Shop: one after the other). Then 3 and 4 after 2; 7 after 6; 9 once the first client's
repository and a staging host exist (with 8 for the template's part); 5 after 1, 3 and 4; 10 after
1, 7 and 9; 12 after 3, 4 and 11; 13 to 15 after 3 and 4, beside each other; 16 after 10; 17 after
6.

## Decided by this spec (open to override)

Decided by the coordinator, the spec's questions 1, 2 and 5, and agreed with the spec by the owner
on 2026-12-01; not his words:

- **The agreement stays one per "Buying a ticket",** shown and changeable in each event's "Before
  they buy" section. A per-event choice only when an event needs a different one.
- **Shop variants are made from options:** type the sizes and colours once, get a row per
  combination, switch off what is not stocked.
- **The brand stays in this stage,** built beside the editors.

The rest of the design:

- Drafts are real records in their draft state, saved as typed; a thing on sale saves only when
  asked, after saying what buyers will see change.
- The preview is the real web block over a preview client, fed by the pack's own shaping function,
  in a frame; no public operation sees drafts.
- Readiness is one host operation and the same check inside the move; packs add only declarations.
- The event's place is a location or somewhere else; old fields are kept as the somewhere-else
  address; ticket types are made only inside their event.
- The shop's variant grid is made from its options; one price for all is the default.
- The brand is look only, one colour plus an optional second, a font and a corner style from short
  lists, with colours made safe by the host.
- A staging copy of a client's website is kept out of search three ways (a header, a robots file,
  an unlinked address), deployed only by a named run, never by a merge to main.

## Risks

- **A shared part too narrow for the next thing sold.** The section kinds are few on purpose; a
  pack that needs another adds it to the shared part, which slows that pack's step.
- **Autosaving a draft makes half-made records.** They stay drafts, hidden from buyers; the
  library's draft filter and Archive clear them.
- **The shaping function moving out of the tool** changes code buyers depend on. The tools' tests
  must pass unchanged before the preview uses it.
- **Brand colours on dark backgrounds** can look different from what the admin chose. The page
  shows both themes before saving.
- **The first gym's website may not call the host through the typed client yet.** Not confirmed;
  step 9 checks it in that repository, and adopting it in place (`cos init`) comes first if not.
- **A staging site found by search engines** would show test prices and a test checkout to the
  public. The three ways it is kept out (and the optional sign-in) are tested on every response.
- **Hosted pages beside a client's own site** (later) can confuse a buyer if they look different;
  the brand is what keeps them close.

## Status

Spec agreed (owner, 2026-12-01). Each build step changes its own line here (CONTRIBUTING.md, Working in parallel).

- **Step 1** — built — PR #622 — The shop's public half: `x.shop.itemsOnSale` and `x.shop.deliveryOptions` open to customers and the public, `toItemOnSale` the one shaping function, `createShopHooks`, web blocks `shop-items`, `shop-item`, `shop-basket` and `shop-checkout` with previews, and the e2e journey. ADR 1042.

- **Step 2** — not built — The sell editor

- **Step 3** — not built — needs: step 2 — The live preview

- **Step 4** — not built — needs: step 2 — Readiness

- **Step 5** — not built — needs: step 1, step 3, step 4 — The shop item editor

- **Step 6** — not built — The brand setting

- **Step 7** — not built — needs: step 6 — The brand on what customers see, through the typed client

- **Step 8** — not built — A staging website kept out of search: the template

- **Step 9** — not built — needs: step 8, the first client, a staging host for it — The first gym's staging website

- **Step 10** — not built — needs: step 1, step 7, step 9 — The shop on the first gym's website

- **Step 11** — not built — Where

- **Step 12** — not built — needs: step 3, step 4, step 11 — The event editor

- **Step 13** — not built — needs: step 3, step 4 — Membership plans and passes

- **Step 14** — not built — needs: step 3, step 4 — Courses, bundles and course plans

- **Step 15** — not built — needs: step 3, step 4 — Drop-ins on the class type

- **Step 16** — not built — needs: step 7, step 10 — Tickets, memberships and courses on the first gym's website

- **Step 17** — not built — needs: step 6 — The staff app's accent

- **Step 18** — not built — needs: step 5, step 7, step 12 — Docs, pictures and the site

- **Step 19** — not built — needs: step 7, a client whose website we cannot build in — Hosted buying pages (later; not needed for the first gym)

- **Step 20** — not built — needs: step 19 — The embed (later; not needed for the first gym)

## Questions for the owner

None open. His answers are decisions 8 to 10 under "Decided by the owner"; questions 1, 2 and 5
are under "Decided by this spec".
