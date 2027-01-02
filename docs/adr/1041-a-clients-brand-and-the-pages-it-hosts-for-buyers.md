# ADR 1041: A client's brand, and the pages it hosts for buyers

Status: accepted, 2026-12-01 (the owner's request of that day, and his answers when he agreed the
spec the same day; the spec is [`docs/stages/84-what-you-sell.md`](../stages/84-what-you-sell.md),
parts F and G, agreed).
Builds on ADRs [0402](0402-staff-and-customers.md) (audiences),
[0421](0421-the-client-app-binding-and-customer-sign-in.md) (the client-app binding),
[0424](0424-blocks-as-built.md) (blocks) and
[1002](1002-products-built-once-added-to-or-bespoke.md) (products).

## Context

The owner: "I think we should also be able to theme clients ... And then the ticket sales etc gets
properly themed for embedding in the website." Today a client's name and logo are settings
(`org_name`, `org_logo`); nothing holds a colour, a font or a corner style. A web client's colours
live in its own copy of the template's `styles.css`, which the host never sees; a native app's are
in its product definition. What the host draws or sends for buyers (its plain buy page, mail) is
unthemed. There is no embed, and the first gym's website is its own codebase.

ADR 1002 keeps a product's menu and words the same for every client of it. A brand is different:
it is the client's identity, like its name and the address its mail comes from.

## Decision

- **A brand is a per-client setting of look only**: name, logo, one colour (an optional second), a
  font and a corner style from short lists (the owner's answer). It never adds, hides, moves or renames anything. It is
  stored in `core_settings`; the logo moves to the media store. An admin changes it in Settings →
  Your business → General (`settings.brand.update`, `settings:manage`; an AI's change waits for a
  person). It starts from the product's neutral look, `--brand-colour` at the first install, a
  bespoke client's repository, or its native colours, once.
- **The host derives the tokens and keeps them readable**: a scale from the colour, text at 4.5:1
  and buttons at 3:1 in light and dark; a colour that fails is adjusted, keeping its hue, and the
  admin is told. One contrast function serves web and native.
- **Theming is tokens.** `brand.tokens` is opened to the `public` audience, read only, returning
  only the CSS variables and the logo's address, which any visitor of a themed page sees anyway.
  The template writes them before its own `styles.css`; a client's own tokens still win. The host's
  pages, its mail (a simple HTML layout beside the plain text), the ticket page, the TV page and the
  editor's preview use them. The staff app takes the logo and an accent only. The typed client gives the tokens to a
  client's own site, so its copied blocks wear the brand with nothing entered twice.
- **Buyers buy on the client's own website, server-rendered through the typed client, the shop
  first** (the owner: "for the shop - I feel like that should be a proper SSR thing ... an SDK for
  building stuff on the client connected to the backend"). Shop's public half and its web blocks
  are built first; the client's site copies the blocks and renders them on the server. Tickets,
  memberships and courses follow the same route.
- **A client's website is tried on a staging copy kept out of search** (a `noindex` header on every
  response, a robots file disallowing everything, an address linked from nowhere, optionally a
  sign-in), deployed only by a named run, never by a merge to main. The template gains this for
  every client.
- **Hosted buying pages, then an embed, are later,** for a client whose website is not code we can
  build in; neither is needed for the first gym. Hosted pages are the template's web app with only
  the buying pages, on the client's own address. An embed is framed only from origins the admin
  lists, buys as a guest, and pays at the top of the window.

## Considered and rejected

- **The brand in the product.** Two gyms on the gym product are two businesses with two looks.
- **A free theme editor.** Stage 55 decided a short list; free design breaks blocks and contrast.
- **The admin's colour used as typed.** Some colours make text unreadable in one theme or both.
- **An embed first.** Third-party cookies, framing rules and the payment page's refusal to be
  framed make it the harder path, and a framed shop is not rendered on the server or indexed. The
  owner's first instinct was an embed; his own reasoning for the shop ("a proper SSR thing")
  set it aside.
- **Hosted buying pages first** (this ADR as proposed). They suit a site we cannot build in; the
  first gym's site is code, and the owner asked for the shop rendered in it.

## Consequences

- One public read-only operation is added (`brand.tokens`); no other audience changes.
- The template's `styles.css` stops hard-coding brand tokens (a change `cos diff` shows).
- Routine mail gains an HTML part.
- `ClientEnvironment.web` gains `search`, off for an environment that is not live; the
  template's web Worker then sends the `noindex` header and a disallowing robots file.
- Later, `cos deploy` and the fleet can deploy a client's buying pages; stage 55 reads this setting
  when built.

## Amended 2026-12-11: the staff app wears its product's theme

The owner saw the gym's staff app on v0.1.0-beta.33 drawn in the default look, where the design
(`design/README.md`, Themes and A product's theme) gives the gym product's staff app the `Gym`
brand: the navy frame, the lime main action, round buttons and bold capital headings. The tokens
held every brand (`design/tokens/tokens.css`, `[data-brand="…"]`) and the frames check drew in
them, but nothing in the app set a brand or loaded the tokens.

- **A product names its staff theme once:** `theme` in `products/<id>/product.ts`, one of
  `PRODUCT_THEMES` (`Gym`, `Tradies`), modes of the library's Brand that belong to a product.
  Left out: the default look (Composable OS). The product check and a bespoke product's parse
  refuse any other value, so a client's own brand (`Ghetto Movement`) is never a staff theme. The
  client kit's `products.json` carries it, and `cos product copy` writes it into a client's
  `product.ts` with the menu.
- **The host passes it as it passes the rest of the product:** the product a request runs under
  (`currentProduct()`: the client's own on a host of many, the deployment's otherwise, a bespoke
  one pinned by hash included), read on the server.
- **The web: the server writes `data-brand` on `<html>`,** so the first paint is themed and the
  page never asks for it. The app loads `design/tokens/tokens.css` once, over packages/ui's own
  theme, as the frames check's page does. Light or dark stays the person's choice: dark is the
  `.dark` class and the library's `data-theme="Dark"`, both set before the first paint.
- **The phone:** a client's `product.ts` that names a `theme` gets a `brand.ts` that names it
  (`product`), so the native theme takes every colour, the heading and the button corner from the
  same brand (`blocks/native-base/brands.ts`), light, as the phone has no dark choice yet.
- **A client's brand still sits on top in the staff app as this ADR decided** (its logo and an
  accent only), never as a `data-brand` of its own.

## Amended 2026-12-25: the list of product themes comes from the tokens

`PRODUCT_THEMES` was typed by hand in two shared modules (`products/src/product.ts` and
`packages/product`), so the platform's code named the gym and the trades product. Each brand in
`design/tokens/tokens.css` now says whose it is (`--brand-of`, `"product"` or `"client"`), and
`design/tools/native-brands.mjs` writes the one list, `packages/product/src/themes.ts`, from it. A
new product's theme is a block in the tokens and no platform code (a name the industry-words check
refuses is also allowed for that one file). Which themes there are, and what refuses a
client's brand, is as before.

## Amended 2026-12-25: the phone can be dark

The note of 2026-12-11 said the phone is light, "as the phone has no dark choice yet". It has one now
([ADR 2011](2011-light-or-dark-is-the-gyms-choice.md)): `mobile.app.mode` says the look an app with a
product's `theme` is built with, and an admin's choice in Settings, General takes over from it.

## Amended 2027-01-02: the Gym theme is near black, off-white and orange

The owner chose new colours for the gym product. The `Gym` brand keeps its name and its place in
`products/gym/product.ts`, and its values change: near black, white and off-white, with orange as
a small accent, in place of the navy frame, the lime main action and lavender. Headings are in sentence case and buttons have the default corner.

- **Where orange goes is a rule, not a choice per screen.** The owner saw black words on orange
  buttons and turned them down. So whatever carries a word, a number or a tick is near black with
  white on it (in dark, off-white with near black), and orange is for small marks with no words: the
  open place, progress, focus, a chosen edge, dots and icons. It is words only on the dark "Next"
  card. On a light ground the marks are a slightly deeper orange, so they reach 3 to 1 on white
  (2.5 to 1 on a progress bar's grey track, where the count is always in words beside it).
- **The fill and the accent are two roles,** `primary` and `mark` (with `mark-ink`), and the lead card
  has its own, `hero`. Until now `primary` was both, which is right only for a brand whose fill is its
  accent. A theme that does not set them draws what it drew before.
- **Four parts of the frame got a role of their own** for the same reason: `tab-current`,
  `side-count` (with its words), `topbar-ring`, and the phone's `chromeCurrentText`. Every other
  brand's value is what the part drew before.
- **Errors stay apart from the brand.** The default dark red is close to this orange, so a brand may
  set its own dark red, and Gym's is pinker. Warnings are the default amber.
- **A client's own brand, Tradies and the default look keep their values.** Words that were drawn in a
  fill or attention colour now take the word colour made for them, in every theme, because they
  could not be read on a light ground: the attention lines on a class card, the assistant's sparkle
  and links in rich text on the phone.
- **A client's own website defines the new roles in its stylesheet** (`templates/client`), each equal
  to its main colour. A site made earlier adds them when it updates its blocks (`add-block` skill).
- **Charts are indigo, not orange,** so a bar of data is never taken for a mark.
