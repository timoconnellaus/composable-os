---
name: add-block
description: Add a block (a ready-made screen or part of one, for a pack or the base layer, in a web or native skin) to a client app on Composable OS - find it, copy it with cos add, restyle it to the company's brand, wire it to a route, and later see upstream changes with cos diff. Use when asked to add a sign-in screen, a list, a form or another standard screen to a company's web or mobile app built on Composable OS.
---

# Add a block

Describes extension contract version 1.

## When to use it

A client app needs a screen the platform already has as a block: sign-in, the base layer's
buttons, fields, lists, sheets, or a pack's screens. Blocks ship inside the platform release that
`product.ts` names, under the MIT licence; once copied, the files belong to the company.

## The steps

1. **Find it.** `pnpm cos add` with no name lists the release's blocks, one a line: its skin
   (`web` for the web app, `native` for the mobile app), its pack or `base`, the operations it
   calls and the blocks it brings with it.
2. **Check it fits.**
   - A pack's block needs that pack in `product.ts`'s `packs`.
   - A web block needs React: the template's TanStack Start app, or **an Astro site with React
     islands**. In the browser it calls the host through the web app's `operationRoute` (the
     host module), so add each operation the block calls to that route's `allow` list. A site with
     no React at all does not fit. A native block needs the mobile app.
   - The operations it calls must be in the app's generated client
     (`<app>/src/client/customer.ts`, or `src/composable-os/` in an adopted repo); a staff block
     (the door scanner) calls a role client (`src/client/roles/<pack>.<role>.ts`, from
     `mobile.roles` in `product.ts`), never the staff client. The sign-in
     blocks call no operation: `web-sign-in` posts to the web app's `/auth/*` routes, which its
     host module serves; `native-sign-in` takes `actions` with `requestCode` and `signIn`, which
     the mobile app's `hostSession` has, and says what went wrong when one fails (sign-in not
     switched on, too many tries, offline) with `signInErrorWords` from `@composable-os/client`.
3. **Copy it.** `pnpm cos add <name>`. Its files go to `<app>/src/blocks/<name>/`, with the blocks
   it depends on, and `blocks.lock.json` records each block's version and files. If it prints an
   install line, run it: those are the packages the block's files import, the platform's at the
   release's version, with the command that fits the app (`npx expo install` in an Expo app, else
   the package manager its lockfile names). Commit
   the files (`cos create` made the repo a git repository; in an adopted repo, use its own).
4. **Restyle it** to the company's brand. The web blocks use Tailwind v4 classes on the tokens in
   the template's `apps/web/src/styles.css` (`--primary`, `--primary-foreground`, `--destructive`,
   `--input`, `--ring`, `--accent`, `--muted-foreground`, `--background`, `--foreground`, ...):
   brand the app by changing those values. A block that draws a list or panel over the page
   (`ui-select`, the dropdown) needs `--popover` and `--popover-foreground` there, with their
   `--color-popover*` lines in `@theme inline`, and `@import "tw-animate-css";` for its opening:
   an app made before 2026-11-30 adds them from the template (and `tw-animate-css` to its
   dev dependencies), or the list is drawn with no background. Links and
   link buttons take `--primary-ink`, the brand's colour as words (`--primary` unless that is hard to
   read on the page), with its `--color-primary-ink` line: an app made before 2026-12-25 adds both
   from the template, or its links are drawn as plain text. Progress bars, dots, chosen edges, the
   open tab's line and the sale page's banner take `--mark`, `--mark-ink`, `--tab-current`, `--hero`,
   `--hero-foreground` and `--hero-mark`, each with its `--color-*` line: an app made before
   2027-01-03 adds all six pairs from the template before it updates a block, or those parts are
   drawn with no colour. The native blocks take their look from
   `native-base/theme.ts`: every text, spinner and surface reads its colours, and a dark brand
   background takes the base layer's dark set. When you change a copied native block, write its text with
   `native-base/text.tsx`'s `Text` (or a style with `color: theme.color.*`), never a bare React
   Native `<Text>`, which draws black; words that say what went wrong take `theme.color.dangerText`.
   Icons are lucide's, drawn with `native-base/icon.tsx` (`<Icon icon={Search} />`, the icon
   imported from `lucide-react-native`). Change the copied files freely (layout, wording); keep their calls to
   operations as they are. A control you add to a copied web block is a base-layer part
   (`cos add ui-select`, `ui-field`, `ui-textarea`, `ui-checkbox`, `ui-radio-group`, `ui-table`,
   `ui-toggle-group`, `ui-picker`, `ui-item`, `ui-empty-state`, `ui-alert`, ...), never a
   hand-written `<select>`, `<textarea>`, `<table>`, `<label>`, error line or row of toggling
   buttons: the parts carry the look, the keyboard and the 44px phone targets. With no brand given, leave the defaults.
5. **Wire it** to a route. In the template web app, replace the body of the route file, for
   example `apps/web/src/routes/sign-in.tsx`:
   `<SignInForm onSignedIn={() => window.location.assign("/account")} />`. In the Expo app, render
   it from the screen the app's navigation uses (`App.tsx` in the template; an `app/` route file
   with expo-router): `<SignInScreen actions={session} onSignedIn={...} />`.
   The shared phone shell (`native-app`'s `AppShell`) takes the heights the phone keeps at its
   top and foot, so no screen sits under the status bar or the home bar: read them in `App.tsx`
   with `useSafeAreaInsets()` (react-native-safe-area-context, which the template already wraps
   the app in) and pass `top={insets.top} inset={insets.bottom}`. The template's `App.tsx` does this
   already, with its tabs in `src/tabs.tsx`. A block whose `block.json` has `appTabs` (the gym's
   `bookings-native-member-app`) brings that file with it when the packs it names are in the product.
   A pack's block (Ticketing's `ticketing-*`, Programs' `programs-*`) takes the pack's hooks as a
   prop named for the pack: make them once with
   `createTicketingHooks({ useQuery, useMutation, useState }, api)` from
   `@composable-os/pack-ticketing/client` (Programs: `createProgramsHooks({ useQuery,
   useMutation, useState, useEffect }, api)` from `@composable-os/pack-programs/client`, whose
   builder saves itself and so needs `useEffect`; Content: `createContentHooks({ useQuery,
   useMutation }, api)` from `@composable-os/pack-content/client`) and pass them down. The
   agreement blocks (`web-agree`, `web-agreements-due`, `web-my-agreements` and their `native-*`
   twins) take `agreements`: `createAgreementsHooks({ useQuery, useMutation }, api)` from
   `@composable-os/client` itself. Pass the same `agreements` to Bookings' and Memberships'
   blocks that buy or book, so what must be agreed to first shows inline; in the web app allow
   the operations their block.json lists (`agreement.guestVersions` among them, for a visitor),
   and the template's `agreementPdfRoute` serves a person's signed PDF on the app's hostname
   (its `photoRoute` sends the photo a member adds when they cancel for a reason that is free).
   My account (`web-account`, `native-account`, and their sections `*-account-details`,
   `-devices`, `-family`, `-orders`, `-payment`, `-subscriptions`) takes `account`:
   `createAccountHooks({ useQuery, useMutation, useQueryClient }, api)` from
   `@composable-os/client` (`useQueryClient` lets a deletion forget the cache at once), beside the
   same `agreements`. Pass the web shell `returnUrl` (the account page: the provider's pages for
   the card and for paying an order come back to it), `onSignOut` (post to `/auth/sign-out`) and
   `onDeleted` (leave for the home page), and the native one `websiteUrl` (the website's account
   page: money is managed there, ADR 0714), `onSignOut` (`session.signOut`, then sign-in),
   `endSession` (`session.signOut`: a deletion forgets the device's tokens with it at once) and
   `onDeleted` (back to sign-in). The template mobile app's Account tab (`src/account.tsx`) is
   wired this way already. Once the shell is copied, `cos
   add` also copies the sections of the packs `product.ts` lists and writes
   `src/blocks/account-sections.gen.ts` (do not edit it: `cos add` and `cos upgrade` write it
   again). Pass the shell `sections={usePackSections(ACCOUNT_SECTIONS, react, api, returnUrl)}`
   (the native one without `returnUrl`), with `react` a module-level `{ useQuery, useMutation,
   useState, useEffect }` so the packs' hooks are made once, and the page names no pack; the shell shows what the host's `me.portal` lists. After adding a pack to
   `product.ts`, run `cos add web-account` again to copy its section.
   Shop's web blocks (`shop-items`, `shop-item`, `shop-basket`, `shop-checkout`) take `shop`:
   `createShopHooks({ useQuery, useMutation, useState, useEffect }, api)` from
   `@composable-os/pack-shop/client`. They render on the server: the shop page's tiles and the
   item page are plain links (`itemHref`, `basketHref`, `checkoutHref` say where your pages are;
   `/shop/<slug>`, `/basket` and `/checkout` by default), and the basket is kept in the buyer's
   browser and read once the page is there. Give `Checkout` the same `agreements`, `signedIn`, a
   `returnUrl` on one of the deployment's allowed sites and an `onStarted` that keeps the order's
   id and a guest's token for the page the provider sends them back to, which shows
   `OrderPlaced` (in the same block) with them. On the web app's operation route allow what
   their block.json files list (`x.shop.itemsOnSale`, `x.shop.deliveryOptions`, `order.quote`,
   `order.start`, `order.checkout`, `order.view`, and the agreement operations).
   Rostering's blocks (`rostering-*`) take `rostering`: `createRosteringHooks({ useQuery,
   useMutation }, api)` from `@composable-os/pack-rostering/client`. They are staff screens: in
   the app, `api` is a role client, `rostering.team`'s for someone rostered with no other access,
   or a coach's generated with the grant (`mobile.roles: [{ role: "bookings.staffmember", grants:
   ["rostering:roster"] }]` in `product.ts`, then `cos client generate`); on the web they need a
   staff client, which a client web app does not have (its binding never serves staff). Each asks
   the host who is reading first and shows the rosterers' and pay screens only to who may see
   them. Content's
   rich text blocks (`content-rich-text`, `content-native-rich-text`) take the document itself
   and find pictures by themselves on the web: the template's `src/host.ts` has `mediaRoute`, which
   `src/server.ts` calls, forwarding `GET /api/media/<id>?w=` to the host over the binding (in an
   adopted site, call `mediaRoute(request, env)` from the site's own Worker before its pages; pass
   `mediaBase` for another origin). In the app, pass `mediaUrl={mediaUrlFor({ hostUrl })}` from the
   mobile template's `src/host.ts`: the host's `/api/v1/media/<id>`, and the native one an `openUrl` (React Native's `Linking.openURL`). Forms'
   blocks (`forms-form`, `forms-native-form`) take `forms`: `createFormsHooks({ useQuery,
   useMutation, useState }, api)` from `@composable-os/pack-forms/client`; give `FormBlock` (or
   `FormScreen`) the form's address, and for a public form pass the app's Turnstile widget as
   `Turnstile` (for example `@marsidev/react-turnstile` with the site key of the app's hostname,
   its `onSuccess` calling the block's `onToken`): the block loads no script of its own. For a
   form with a picture pass `mediaUrl` (on the web `(id, width) => "/api/media/" + id + "?w=" +
   width`, through the same `mediaRoute`; in the app `mediaUrlFor({ hostUrl })`), and on the web
   `business`, its name over the title. `next={() => …}` is drawn under the thank-you when the
   form's `nextStep` is on: a site with Bookings passes `<FreeClassOffer bookings={bookings}
   url="/free-class" />` from its `bookings-free-class` block. A
   member's form from Needs your attention (`form_to_fill`, whose `link` is the link's id) is
   `LinkedFormBlock` (`LinkedFormScreen` in the app) with that `linkId`: pass My account's shell
   (`web-account`, `native-account`) an `onFillForm(linkId)` that opens it. A page that shows
   `FormBlock` for a personal link's token must load no third-party script, send
   `Referrer-Policy: no-referrer` and take the token with `takeLinkToken` at once. The personal link an
   email sends (`/form?t=…`) and a form's own page (`/f/<slug>`) need no block: the template's
   `formPageRoute`, which `src/server.ts` calls, serves the host's page on the site (in an adopted
   site, call it from the site's own Worker before its pages). The Courses
   players (`courses-player`, `courses-native-player`) bring Content's rich text block with them
   (Content need not be listed): pass `renderText` drawing the lesson's value with it: `RichText` on
   the web, `RichTextView` with `mediaUrl` and `openUrl` in the app. Knowledge's blocks take
   `knowledge`: `createKnowledgeHooks({ useQuery, useMutation }, api)` from
   `@composable-os/pack-knowledge/client`. The help centre (`knowledge-help-centre`'s `HelpCentre`,
   `knowledge-help-page`'s `HelpPage` on the site's `/help/<address>` route with the address as
   `slug`; `knowledge-native-help` in the app) is public: allow `x.knowledge.helpTopics`,
   `content.list`, `content.search` and `content.get` on the web app's operation route. They bring
   Content's rich text block with them even when Content is not listed (it calls no operation).
   The staff ones (`knowledge-native-procedures`, `knowledge-native-to-read`) go in the app with a
   role client; on the web, staff read procedures in the admin. `api` is the client the
   screen's user holds: the customer client on a customer's screen, the role client
   (`staff.client(createTicketingDoorClient)`) on the door scanner. The hooks returned are only
   those that client can back, and the block's prop names the hooks it calls
   (`Pick<TicketingHooks, "useCheckIn">`): if it does not type-check, the screen needs an operation
   its user's client does not hold. Do not cast; use the right client, or say what the platform
   needs (a role that holds it). Add that package (the block's
   `packages` say so) at the release's version. A native block that needs the device (a camera,
   a QR code, the screen's brightness, haptics) takes what it needs as a prop with a small type
   (`Scanner`, `Qr`, `brightness`, `haptics`, Programs' `onRestDone`), so pass the app's own
   (for example `expo-camera`, `react-native-qrcode-svg`, `expo-brightness`, `expo-haptics`).
   To try a pack's web block before copying it, in the platform's own repository run `pnpm dev`
   and open
   `/blocks?block=<name>&component=<export>&props=<json>`: it mounts the block where it sits, in
   development only, as whoever is signed in.
6. **Later, upstream changes.** After `cos upgrade`, `pnpm cos diff <name>` says which of your
   copied files you edited and shows what changed in the block between the version you copied and
   the release you are on. Nothing changes your copy: apply what you want by hand. When you have,
   `pnpm cos diff <name> --accept` shows the changes once more and records the block as merged up
   to the version the repo is on (in `blocks.lock.json`), so the next `cos diff` shows only what
   changes after it. It refuses `--version` of another release: upgrade first. Commit the lock.
   `cos add <name>` on a block already copied leaves your copy alone. To start again from the
   release's copy instead (your edits not worth merging), `pnpm cos add <name> --replace`. It checks
   everything first and changes nothing when it refuses (the release has no such block, its pack
   or app is not in `product.ts`, a new file of the release, or of a My account section
   block it would copy, would land on one of yours, or the lock
   names a path outside the block's folder). When you edited the copy it lists the edited files
   and stops: they are deleted for good unless you committed them, so look with `cos diff <name>`,
   commit or keep what you want, then run it again with `--yes`. Its copied files are replaced and
   the lock records this release. The blocks it depends on are not touched (replace each by name),
   and the copied blocks that depend on it are named: check they still build.
   `cos upgrade` lists every copied block whose upstream files changed since it was copied (and a
   block it now depends on: `cos add <that block>`). A pack's section of My account whose copied
   block lacks the export the new release's section names is left out of
   `account-sections.gen.ts`, so the app still compiles, and named: bring the copy up to date with
   `cos diff <block>`, then run `cos add web-account` (or `native-account`) to wire it again.

**Staff screens are not added to a client app.** A company's web app never serves staff (ADR
0421). A pack's staff blocks (the front desk, a class's list, the roster, pay) are shown in the
product's admin on the host's address, for whoever may open them, because the pack declares them as
screens (`screens` in its manifest, ADR 0660; see `write-extension`, "Staff screens"). To give
staff a new screen, declare it in the shipped pack: never copy a staff block into the client app.

## The rules

- Copy blocks, do not import them from a package.
- A block never calculates a price, checks a capacity, checks a permission or decides what a
  customer may see. It calls an operation and shows the answer. The platform's block lint refuses
  a block that does.
- **When the platform lacks something** (a block, or an operation the block needs): stop that
  part, say exactly what the platform needs, and build the rest. Never fake it in the app.

## The check

`pnpm typecheck` at the root (each app's own `typecheck`) passes with the block wired in, and
`cos deploy` checks the types again before deploying.
