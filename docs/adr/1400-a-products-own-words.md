# ADR 1400: A product's own words

Status: accepted for build, 2026-12-22 (stage [78](../stages/78-general-packs.md) step 10, on
branch `cloud/product-words`; the owner's review is still to come). Builds on ADRs
[0980](0980-general-and-domain-packs.md) (decision 5: wording is configuration),
[1002](1002-products-built-once-added-to-or-bespoke.md) (decision 6: words belong to the product)
and [1080](1080-slices-object-roles-and-words-in-files.md) (decision 5: each product has a
glossary of its terms). It records how the glossary is built, and the points where the specs left
a choice.

## Context

Packs were written for a gym, and the gym's words are still in the general packs: Bookings says
"Coach", Equipment says "Listed for members". Stage 78 made the identifiers neutral
(`staffmember`, ADR 1130) and left the labels for step 10. Stage 86 Part H designed the answer: a
product has a glossary, and a message refers to a term (`{term:member}`) in place of the word.
Until this ADR `Product.words` was an empty map that nothing read.

Two specs name the terms differently. Stage 86 Part H lists `person`, `class`, `coach`, `session`
and `pass` as the platform's defaults. Stage 78 step 10, settled later (ADR 1130), writes
`{term:staffmember}` and has the model's descriptions say "staff member" and "customer".

## Decision

1. **The platform names the terms; a product gives words.** `TERMS` in
   `packages/sdk/src/messages.ts` is the whole list, each with neutral words: `business`,
   `customer`, `staffmember`, `class`, `session`, `pass`. A product's `glossary`
   (`Product.glossary`, in place of `Product.words`) gives its own words for the terms it says
   differently, each for one and for other: the Gym says `customer: { one: "member", other:
   "members" }`, "coach" for `staffmember` and "gym" for `business`. A term a product leaves out
   keeps the platform's word. A product cannot add a term: a new term is platform work, as a new
   behaviour is, so that every pack means the same thing by it. `checkProduct` refuses a key that
   is not a term, a term without both forms and a word with braces in it.

2. **The term keys follow stage 78, not stage 86's first list.** `customer` (not `person`: a
   person is the base record, and not everyone on file is a customer) and `staffmember` (not
   `coach`, the gym's word, which ADR 1130 renamed). `business` is added, because "the gym" is in
   the packs' messages ("Cancelled by the gym") and step 10's lint is to refuse it.

3. **A reference is written as stage 86 gives it:** `{term:customer}`, `{term:customers}` for
   the other form, `{Term:customer}` with a capital. The other form's name is declared beside
   the term (`plural`), not guessed by adding an s. A reference to no term is left as written,
   and `validateManifest` refuses it, so `cos ext check` and the install do.

4. **Words are filled when they are read, and never stored.** A manifest keeps the reference; the
   client's database keeps the reference. The host fills it for the product the request runs
   under (`currentGlossary`, `inProductWords` in `packages/core/src/product.ts`):
   - the schema registry (object and field labels, option labels, by-hand words), which every
     record operation and `schema.objects` read. Its cache is keyed by the product as well as the
     schema, so a business moved to another product reads again;
   - an installed manifest read for a person or the model: places, screens, views, dashboards,
     Today's items, tools, pack roles, approvals' names, routine mail, a person's settings.
   So a change to a product's glossary reaches every business of it at the next release with
   nothing installed again, and "nothing of a product is stored per client, its words included"
   (the owner, 2026-12-01) still holds. Filling at install was considered and rejected: the words
   would be a copy in each client's database, a client moved to another product would keep the old
   ones until every pack was installed again, and the unchanged-install shortcut would have to
   learn about words.

5. **The formatter is the sdk's, with no dependency.** `formatMessage` fills `{name}`, a plural
   (`Intl.PluralRules`, `#` as the number), a select and terms; anything it does not know stays
   as written. `messagesIn(file, { glossary })` gives a `t(key, values)` over one file of
   messages. It is importable alone as `@composable-os/sdk/messages`, so the products package and
   `cos` do not take the rest of the sdk with it.

6. **The app is given the glossary once.** `places.mine` answers `glossary`, the words in force,
   and `useGlossary()` (`apps/app/src/lib/places.ts`) reads it, for a screen's own messages.
   Labels in every answer are in the product's words already.

7. **The assistant is told the product's words** (stage 78, question 4): tool and operation
   descriptions keep the platform's words, and the instructions list what this business says
   instead. A product with no words of its own adds nothing, so its prompt is unchanged.

8. **A business that needs other words has its own product.** A client's `product.ts` may carry
   a `glossary` (`ClientProductDefinition`); `cos product copy` writes the copied product's,
   `cos deploy` holds it to the terms and pins it with the menu, and the host reads it from the
   pinned definition. This is ADR 1002's bespoke path; a client of a shipped product still
   changes no word.

## What is deliberately left for later

- **The packs' labels are not moved.** No shipped pack refers to a term yet, so no screen's
  words change with this ADR. Moving Bookings', Memberships', Equipment's and Rostering's labels
  to terms is the rest of step 10, pack by pack, each checked against the Gym's screens word for
  word. Bookings' class set-up was being changed elsewhere when this was built.
- **The packs' message files** (`packs/<id>/messages/en.ts`) keep their own `t()`. They move to
  `messagesIn` with the glossary as each slice is rebuilt (stage 86).
- **The lint** that refuses "coach", "gym" and "member" in a general pack's descriptions (step
  10, point 3), with a baseline that only shrinks.
- **The builder's `build.setWords`** (stage 87) writes an own product's glossary; not built.
- **Other languages.** A term has two forms, enough for English. A language with more plural
  forms needs more forms per term.

### Amended 2026-12-25: the packs, their blocks and the lint

The first three points above are built (stage 78 step 10).

- **Every general pack's labels, messages, help, notices and seeds refer to terms.** The Gym's
  text was compared with what it said before, line by line, and is the same but for a few lines
  that were wrong for every product (Jobs said "plumber's licence" to any trade).
- **A page and an app are told the glossary once** (`setGlossary`, in `@composable-os/sdk/messages`
  and `@composable-os/client`): the staff app from its server's first page, a client's web and phone
  app from their generated client, which carries the product's glossary. A pack's messages file
  makes its `t` with `packWords`, and a base block says a line with `say`; both read the words in
  force. So a word is read as it is drawn, never as a file loads.
- **What extension code writes is filled by the host as it is written**: a notice, a task, an
  email, a status line, and a seed's records. These are the business's own records from then on,
  so a record a business already has keeps the name it was given (a gym's "Collect at the gym"),
  and one written before a change of product keeps the words of that day. This is the one place
  decision 4's "never stored" does not hold: a sent email cannot be read again in other words.
- **Extension code may import `@composable-os/sdk/messages`** beside `@composable-os/sdk` (ADR
  0025). It is the same module in the sandbox; the narrow path keeps the rest of the sdk out of a
  phone app that uses a pack's messages.
- **The lint is `scripts/check-industry-words.mjs`**, in `pnpm lint`. It refuses a trade's word
  ("coach", "gym", "member", "tradie", "plumber", "TAFE" and the like) in a general pack, a base
  block, the platform and the staff app, and a term read as a file loads. What a pack may say, with
  the reason, is `scripts/industry-words.mjs`; the old ones left, nearly all in the platform's own
  descriptions, are counted per file in `scripts/industry-words-left.json`, which only shrinks. The
  packs' own documents (`packs/*/docs`) are not read by it.
- **A client's own product with no glossary says the platform's words** ("customer", "staff
  member", "business"), where a general pack used to say the gym's. Writing the typed client then
  says so, with where to give the words.

- **A term brings no article.** "a {term:customer}" is written for words that start with a
  consonant, as every shipped product's do. A product whose word is "athlete" reads "a athlete" until
  terms gain an article form; write "the" or a plural where a sentence allows it.
- **`extension.get` answers a pack's manifest as it was written**, terms and all: it is what the
  author reads. Every other answer is in the product's words. The docs site shows the platform's
  words, and its check refuses a page with a term left in it.

Still left: `build.setWords`, and other languages.

**Amended 2026-12-25 (stage 78 step 22): core's words too.** What core writes for a person to read
(a notice's title, a routine email's sample, a refusal) goes through `inProductWords` where it is
written, inside the function, as a pack's label does. An operation's description keeps the
platform's words, since the assistant is told the product's. `errors.ts` stays free of the registry,
so its refusals are worded without a term. `scripts/check-industry-words.mjs` holds core, the
runner and every gatekeeper to it; the booking system's file format (stage 65) keeps its own words,
each file named in `scripts/industry-words.mjs` with why.

## Consequences

- `Product.words` is gone; nothing read it.
  (Amended 2026-12-23: `Product.words` stays beside `glossary`. Pipelines reads it for whole
  lines a product words itself, by `<pack>.<key>`, which a term cannot give: ADR 1370 as amended
  2026-12-22. The two were built at the same time on separate branches.)
- A release's `products.json` carries each product's `glossary` when it has one.
- `places.mine` has a new field, `glossary` (the staff API contract is regenerated).
- A pinned bespoke product with a glossary that names something other than a term is refused
  when the host reads it, as one with a bad theme is.

## Proof

- `packages/sdk/test/messages.test.ts`: the terms, a product's glossary checked, terms in a
  label and a whole manifest, a manifest refused a reference to no term, values, plurals, selects.
- `packages/core/test/product-words.test.ts`: one installed extension read under the fixture
  (the platform's words) and under the Gym ("Member visit", "Coach", "Members only") with nothing
  installed again, in `schema.objects` and `places.mine`; what is stored keeps the reference; the
  assistant's instructions; a bespoke product's glossary kept or refused.
- `products/test/products.test.ts`: the check's refusals, and the kit carrying the Gym's glossary.
- `packages/create-composable-os/test/client-repo.test.ts`: `cos product copy gym` writes the
  glossary; `cos deploy` pins a changed one and refuses a word for no term.

## Amended 2026-12-25 (stage 186, ADR 2461): the staff roles

A product may also name the staff roles (`staffRoles`: a gym's admin is its Owner) and give one short line
for each pack's role (`packRoleLines`). Only what an admin reads where roles are chosen changes. See
[ADR 2461](2461-managers-and-where-people-work.md).
