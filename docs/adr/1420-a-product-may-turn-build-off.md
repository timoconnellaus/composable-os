# ADR 1420: A product may turn Build off

Status: accepted, 2026-12-22. The owner's request of 2026-12-22: "per-product Build page switch,
off for gym and tradies; keep saved views and dashboards".

Amends [ADR 1090](1090-the-builder.md) (the builder), with a dated note there. Adds one field to
the product of [ADR 1002](1002-products-built-once-added-to-or-bespoke.md).

## Context

ADR 1090 gave every business's owner and admins a Build link the frame always draws, "so no menu
can remove it". That fits a business that designs its own app, such as one started from the CRM.
A gym or a trades business runs a product that is designed for it: its owner should not be offered
a page for redesigning the app, and no menu setting could take the link away.

Two things the builder makes are also made outside it, and a business must keep them when Build
goes: saved views and dashboards. Their operations (`view.*`, `dashboard.*`) are the builder's
first tools, and the Assistant was told to hand a request for one "for the whole business" to
Build.

## Decision

1. **Whether a business has Build is its product's to say.** `Product.build` in
   `products/<id>/product.ts`: left out, the business has Build, as before; `false` turns it off.
   It is a property of the product, like its theme, written once and changed in one place. No
   product's menu can remove the link, as ADR 1090 decided; only the product can, whole.
2. **The gym turns it off** (`build: false` in `products/gym/product.ts`). The CRM and the fixture
   leave it out and keep Build. Tradies is to turn it off the same way: `build: false` in
   `products/tradies/product.ts`, when that file is written.
3. **Off is enforced in the host, in four places that read one function**
   (`productHasBuild()`, `packages/core/src/product.ts`):
   - the pipeline refuses every `build.*` operation, for every caller, before its input is looked
     at (`forbidden`, rule `product_build_off`);
   - the builder's chat and `/api/build/*` answer 404;
   - the session says `build: false`, so the frame draws no Build link and `/build` is not found;
   - the Assistant's instructions name no Build, and say it makes saved views and dashboards
     itself.
4. **Saved views and dashboards are not Build's.** `view.*` and `dashboard.*` are ordinary
   operations a person calls from a list's views and from Dashboards, and the Assistant through
   `call_operation`. With Build off they work exactly as before, for one person or shared with the
   whole business.
5. **Nothing is dropped.** What a business published through Build stays live. Its draft, its
   history and its chat stay in its database, untouched and unreachable while Build is off, and
   are where they were left if the product turns Build on again.
6. **A bespoke product carries the switch.** The client kit's `products.json` carries
   `build: false`; `cos product copy gym` writes it into the client's `product.ts` beside the
   menu; `cos deploy` pins it with the menu and the host reads it (`parseBespokeProduct` refuses
   anything but true or false). A bespoke client turns Build on by removing the line.

## Considered and rejected

- **A setting the business changes in Settings.** Whether a business may redesign its app is what
  kind of product it runs, not a preference its admin sets; and a switch an admin can flip back
  removes nothing.
- **Hiding the link only.** The page, the chat and the operations would still answer anyone who
  typed the address. The host decides, and the screens follow it.
- **On by a product's say-so, off by default.** It would take Build from every client of the CRM
  and from a host with no product, which have it today.
- **Answering as an unknown operation.** A client developer who calls `build.draft` on a gym is
  better told why than told the name does not exist.

## Consequences

- A client of a product with Build off that needs Build is bespoke (ADR 1002): there is no
  addition that turns it on. If one client of a shared product should have it, that is a new kind
  of addition and a later decision.
- Extension authoring by the builder (`extension.read`, `extension.write`, `extension.check`) has
  no caller where Build is off. Settings → Extensions and the operator's commands are unchanged.
- A product that turns Build off after businesses have used it leaves their drafts unpublished.
  Publish or discard first if that matters.
