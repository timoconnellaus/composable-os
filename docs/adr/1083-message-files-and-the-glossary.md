# ADR 1083: Message files and the glossary, as built

Status: accepted, 2026-12-02. Built in stage 86 step 1 (the foundations,
[spec](../stages/86-slices-and-roles.md) Part H). Carries out [ADR 1080](1080-slices-object-roles-and-words-in-files.md)
decision 5.

## Context

ADR 1080 decided that every word a person reads lives in message files, one per pack and per
product, with a glossary per product, and that a check fails on inline text. It left the format,
the keys, the formatter and how a block carries its words to the build. This records what was
built.

## Decision

### 1. The files are TypeScript, one per pack, product, core and the app

- `packs/<id>/messages/en.ts`, `products/<id>/messages/en.ts`, `packages/core/messages/en.ts` and
  `apps/app/messages/en.ts`. The gym's is one module built from one part per slice
  (`products/gym/messages/en/<slice>.ts`), so parallel slice sessions never edit one file.
- A file is `export default defineMessages({ ... })`: a flat object of dotted keys to strings
  (`orders.markSent`, `catalogue.empty.title`, `errors.notFound`). Keys say where the words are.
- Another language is `messages/<lang>.ts`, typed `Translation<typeof en>` (a partial of the
  English file). A missing key falls back to English; an unknown key fails typecheck.
- Manifest labels (object, field and option labels, `byHand` words, screen and setting labels)
  stay in the manifest as the English default. Each has a derived key
  (`shop.object.item.label`, `manifestLabelKey`) a translation may override (`manifestLabel`),
  and a label may use `{term:…}`. Model-facing descriptions stay in English beside the code.

### 2. A small ICU subset, formatted with no dependency

`packages/sdk/src/messages.ts` (`@composable-os/sdk/messages`, re-exported from
`@composable-os/client`) formats `{name}`, `{count, plural, =0 {…} one {# order} other {# orders}}`
(with `offset:`), `{kind, select, post {Post} other {Collect}}`, ICU apostrophe quoting and
glossary terms: `{term:person}`, its other form by the term's plural (`{term:people}`), and
`{Term:person}` capitalised. Plurals use `Intl.PluralRules` and `#` the locale's number format.
A missing parameter stays as written; a template that does not parse is returned as written and
fails the glossary lint. No library was added, so the runner's bundle does not grow.

`translator(messages, { glossary, overrides, locale })` gives a typed `t(key, params)`.
`overrides` is one partial file or several, the later winning, with English beneath.

### 3. The glossary is the product's

`Product.words` became `Product.glossary`: each term with its one and other forms. The platform's
neutral defaults (`DEFAULT_GLOSSARY`: person, class, coach, session, pass) sit beneath it. The gym
says "member" for a person (the owner, 2026-12-02); the CRM says "client". A client that needs
other words is bespoke (ADR 1002 decision 6).

### 4. Who reads them

- **The app:** `useMessages("app" | "core" | <pack>)` returns `t`, with the product's glossary and
  message file from `places.mine`'s answer (`glossary`, `messages`, cached with the menu).
- **A block:** its pack's English from the pack's `client/` (`messages`), and the client app's
  own words from `../../messages/<pack>.ts`. `cos add` copies the release's file to
  `<app>/src/messages/<pack>.en.ts` and writes `<pack>.ts` once, empty, typed as a translation:
  a key the app sets there replaces the pack's words. `cos diff` lists keys added, removed and
  reworded, and `--accept` takes the release's file.
- **A block's glossary and `t`:** a pack's hooks give `useWords(own)`, which returns `t`,
  `errorText` and the glossary (`wordsHook` and `packWords` in `@composable-os/client`). The
  glossary comes from `glossary.get`, a read open to staff, customers and the public: the
  product's terms are the same for every caller. A client without that operation gets the
  neutral words. Bookings' client has `useWords`; another pack's gains it as one hook when its
  blocks move their words.
- **The host:** `coreWords()` translates core's file with the client's product glossary, server
  side, for routine mail, notification labels and the reminders the host sends.
- **A pack's mail and notifications:** `defineExtension({ messages: en })` puts the pack's
  English file in its manifest. A routine message may name a key (`routineMessage(en,
  "mail.booked")` writes `key` and the neutral English). When it is sent, the host reads
  `<key>.subject`, `.text` and the rest from the manifest's file in the client's product
  glossary (`routineMessageWords`). The counts the automation passed choose its plurals; slots
  stay for the host to fill and check. `ctx.notify(to, { key, params })` sends `key` and
  `params` with `notification.send`; from a pack's automation the host writes
  `<key>.title` and `.body` in the product's glossary. A message with no key keeps its inline
  English, so today's mail is unchanged. The check refuses a key the file lacks.
- **Errors:** an operation's error carries `key` and `params` beside its English `message`, which
  the model keeps reading. The HTTP envelope carries them; the app shows the key's words where a
  file has the key (`errors.notFound`, `errors.forbidden`, `errors.invalidInput` and the first
  conflicts), and a client app's `ApiError` has `.words`.
- **A tool's refusal:** `throw refusal(en, "errors.full", { class })` (`@composable-os/sdk`) is
  an `OpsCallError` with the key's neutral English as its `message` and `key` and `params`
  beside it. They cross the isolate boundary and the host names the key with the pack's id
  (`bookings.errors.full`) on the operation's error. The app's `errorWords` reads it in that
  pack's file with the glossary, and falls back to core's file for a host refusal a tool let
  escape. A tool that answers `{ moved: false, message }` may add `key` and `params`; the app's
  row actions show those words. A block shows them with `errorText`.

### 5. Two lints, run by `pnpm lint`

- **Inline text** (`scripts/check-inline-text.mjs`): JSX text with a letter in it, a string
  literal in a person-facing prop (`label`, `title`, `placeholder`, `aria-label`, `alt`,
  `description`, `help`; in mail code also `subject` and `body`), and a literal passed to a toast.
  It reads the app, web and native blocks, the shared parts, and pack and core mail and
  notification code. Its baseline is counts per file, split by area
  (`scripts/inline-text-baseline/<area>.json`: `app`, `core`, `ui`, `blocks`, one per pack), and
  only shrinks: a count that grows fails, a new file fails on its first inline word, a count that
  falls asks for `--update`, which only lowers. 4,630 words at the start of stage 86; empty at its
  end.
- **Glossary** (`scripts/check-glossary.mjs`): a message that spells out a glossary term's word
  where `{term:…}` is meant. A product's files are held to its own glossary; pack, core and app
  files to the neutral words and every product's. `// glossary-ok: <why>` above a key lets a
  word that is not the term through ("People", the place).

## Consequences

- A pack's English is visible in one file, and a translation is a file.
- Screens move to files as each slice is rebuilt (ADR 1080); the baselines are the to-do list.
- A pack's `messages/` files import `@composable-os/sdk`, the one module an extension may import.
