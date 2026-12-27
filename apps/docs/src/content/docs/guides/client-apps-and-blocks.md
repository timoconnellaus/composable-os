---
title: "Client apps and blocks"
description: "A company's own web and mobile apps, the typed client, and blocks copied with cos add."
sidebar:
  order: 5
editUrl: false
---

An outline; the full description is in [docs/architecture.md](https://github.com/timoconnellaus/composable-os/blob/main/docs/architecture.md#the-http-surface-and-the-typed-client),
[Packs and blocks](https://github.com/timoconnellaus/composable-os/blob/main/docs/architecture.md#packs-and-blocks) and [Client repos](https://github.com/timoconnellaus/composable-os/blob/main/docs/architecture.md#client-repos).

## The typed client

A client app reaches the host only through the typed client, generated per product from the
registry, over the HTTP surface: one route per operation, for staff, customers and the public
([ADR 0403](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/0403-http-surface-and-typed-client.md),
[ADR 0415](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/0415-the-http-surface-as-built.md),
[ADR 0418](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/0418-the-typed-client-as-built.md)). Client code never opens the database. A
web app on Cloudflare reaches its host by a service binding; the mobile app by HTTP.

## The visitor's address

The host limits calls to public operations, and sign-in, per client address for floods
([ADR 0940](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/0940-a-rate-limit-per-client-address-for-public-operations.md)). Over the
service binding every call comes from the web app, so the web app names its visitor:
`forVisitor(request)` from `@composable-os/client` gives the customer's session cookie and the
`cos-visitor-address` header (made from Cloudflare's `cf-connecting-ip` on the browser's request)
together, and `visitorAddress(request.headers)` the header alone (for a call made as the public,
such as the stop route's). Every route in the template's `src/host.ts` sends it.

- **Never pass the browser's request headers on as they came** (`env.HOST.fetch(request)`, or
  copying every header): a `cos-visitor-address` the browser sent would then reach the host. The
  host reads a forwarded `cf-connecting-ip` before the header, so such a proxy still counts the real
  visitor, but build your headers afresh as the template does.
- On the public HTTP surface (the mobile app's) the address is the connection's and the header is
  ignored.
- A web app that sends no address, built from an older template, puts all its visitors in one
  shared bucket (6,000 calls a minute per operation, never locked out of promo codes), and the
  admins are told once a day. Update its `src/host.ts` (`cos upgrade` replaces an unedited one).

## The browser-only build

The template's web screens build twice from the same routes
([ADR 0960](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/0960-screens-as-published-versions-and-one-desktop-app.md)): `pnpm build`
makes the Worker, and `COS_HOST_URL=https://<host> pnpm build:browser` makes static files in
`dist/browser/` (an `index.html`, hashed assets and `build.json`, which lists each file's SHA-256
and size and the API contract version, written only when the build succeeds). `COS_HOST_URL` is
required: the build stops without it. The static build holds no server code: its screens call
the host's `/api/v1` with the typed client, sign in with an emailed code for a device session's
tokens (kept in the tab's `sessionStorage`, never a cookie, every request `credentials: "omit"`;
a duplicated tab starts signed out) and route by hash. Screens reach the host through the ScreenHost from the router's context
(`useScreenHost()`), whichever build they are in. Served from an address other than the host's,
its origin must be in the client's `API_ALLOWED_ORIGINS`. Nothing stores, publishes or serves the
build yet.

## Blocks

A block is a screen, or part of one, in a web or a native skin: a folder with a `block.json`
naming its pack, skin, operations, files and the blocks it depends on
([ADR 0424](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/0424-blocks-as-built.md)). `cos add <block>` copies it into a client app, where
it is the app's own; `cos diff <block>` shows upstream changes. A block holds no rules: the block
lint refuses one that does. Web and native share logic (the hooks), not screens. Every block is in
the [reference](/reference/blocks/).

A block may depend on another pack's block that calls no operation, such as Content's rich text
renderers, which Knowledge's blocks draw with: `cos add` copies it whatever `product.ts` lists
([ADR 0708](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/0708-the-knowledge-packs-blocks-and-screens.md)).

**A search box on a public page** (Knowledge's help centre, `knowledge-help-centre`) calls the host
as the visitor types: add its operations (`x.knowledge.helpTopics`, `content.list`,
`content.search`, and `content.get` for `knowledge-help-page`) to the web app's operation route,
which passes each call with the visitor's address, so the host's limit is per visitor. Search is
`content.search` asked for help pages with the caller's own audience: a visitor never finds a
procedure or a draft. The help page's address is `/help/<address>` unless the site passes
`hrefOf`.

## My account

`cos add web-account` (or `native-account`) copies the customer's own area: **Needs your
attention** at the top (`me.attention`: each item says whose it is, a child's by name, and leads to
the section that deals with it), then the sections the host lists for the customer (`me.portal`):
Calendar, each installed pack's (bookings, memberships and passes, courses, tickets, training), then orders,
agreements, family, payment method, your details (with changing the sign-in address), contact
preferences, sign-in and devices, and **Delete my account**. The page names no pack:
`account-sections.gen.ts` lists the packs' copied section blocks.

The shell takes `signIn`, the app's own sign-in by code (`requestCode`, `confirm`). Changing the
sign-in address and deleting the account need a sign-in within the last 15 minutes; when the host
answers `sign_in_again`, the block signs the customer in again in place and carries on. Deleting
first shows the host's preview in full, and confirms only that preview once the customer types
DELETE. Once the host has deleted the account, the hooks forget everything the app's query cache
holds (make them with `createAccountHooks({ useQuery, useMutation, useQueryClient }, api)`), and
the native shell's `endSession` (the app's `session.signOut`) forgets the device's tokens at once;
`onDeleted` is where the app goes after (the web: its home page; the app: its sign-in). Memberships
and Courses show their subscriptions through one subscriptions part; the card is Payment method's
alone. The rest of an order to pay leads to that order in Orders: on the web its row pays it on the
provider's page (`order.checkout`, coming back to the shell's `returnUrl`). In the mobile app the
shell gives a pack's screen `onManage`: money, an order to pay included, opens the business's
website account page ([ADR 0714](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/0714-the-app-shows-money-and-opens-the-website.md),
[ADR 0715](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/0715-the-account-blocks-signing-in-again-in-place-and-one-subscriptions-part.md)).
A `form_to_fill` item opens through the shell's `onFillForm(linkId)`: an app with Forms opens
Forms' `LinkedFormBlock` (`LinkedFormScreen` in the app) with that id.

The template mobile app's Account tab is the native shell already: `cos create --with-mobile`
copies it with its sections. After `cos upgrade`, a pack's section whose copied block is older than
the release's (it lacks the export the section now names) is left out of the wiring, so the app
still compiles, and named with `cos diff <block>`; the upgrade also lists every copied block that
changed upstream.

## Paying by card in the app

The app sells what is used in person: a room, a one to one, a class, a pass, a plan with no online courses
([ADR 2310](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2310-the-app-sells-what-is-used-in-person.md)). `cos add native-pay` copies `PayStep`,
the last step of a check page: the ways to pay, the card the customer already has with the business, and
what to do when the card is declined, the signal goes or the time runs out. Give it
`createPayInAppHooks` from `@composable-os/client` and the template's `src/pay-sheet.ts`, which opens the
payment provider's page in the phone's browser sheet. The screens of Bookings and Memberships take the same
`pay` and leave the step out without it. The app never decides that something is paid: it asks the host.
An object of your own is sold in the app only when its `sellable.usedIn` says it is used in person, and
`cos app check` still refuses the website's buying operations in the app's code.

## The customer's calendar

`createCalendarHooks` (`@composable-os/client`) reads everything booked for a customer and the children
they act for (`me.calendar`), whichever pack it is. Two blocks draw it, a month over a list:

- **On the web**, give `web-account` the `calendar` hooks, the host's address as `hostUrl` and, where the
  site has a page to book on, `book`. It shows Calendar first, and "Keep my phone calendar up to date".
- **In the app**, `native-calendar`'s `CalendarScreen` is a tab or a screen. A pressed entry opens the page
  its pack draws, passed in as `openers` by the entry's kind; for a gym, `calendarTab`
  (`bookings-native-calendar`) does this. `native-account` takes `calendarLink` for the phone's link.

The template app has both, with "Add to phone calendar" (`src/calendar.ts`, expo-calendar) and the last
list kept on the phone for when there is no signal. The app takes that list off the phone at sign-out and
again at the next sign-in; an app of your own does the same with `forgetCalendar`.

## Contact preferences and the one-tap stop

My account's **Contact preferences** section (`web-account-contact`, `native-account-contact`,
over `useContactChoices` and `useSetContactChoices`) shows each kind of message a member may get,
on each channel it goes by, for them and each child they act for, and turns one channel on or off
with a tap. What may change is the host's answer: a booking's or a payment's email always goes,
news and offers need a yes and never go to a child. The template web app's `/stop` route
(`stopRoute` in `src/host.ts`) is where a stoppable email's one-tap stop and its List-Unsubscribe
header point: it shows one button and posts the host's token to the public `contact.stop`, which
can only turn that one kind off ([ADR 0675](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/0675-consent-to-be-contacted.md)).

## Alerts on the phone

The template mobile app takes the business's alerts when `product.ts` has `mobile.app.alerts`
([ADR 2080](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2080-alerts-to-the-businesss-own-app.md)). `src/alerts.ts` holds the rules and
`src/phone.ts` the phone's own parts (`expo-notifications`):

- The phone's question comes after its person first books or joins a waiting list, never as the app
  opens. A booking operation answers `result: "booked"` or `"waiting"`, which is what the app looks for.
- The phone remembers a no. Contact preferences then says that notifications are off on this phone, with
  a button to the phone's settings (`native-account-contact`'s `alerts`).
- Pressing an alert opens the record it is about, also when the app was closed. `TAB_OF` in
  `src/alerts.ts` names the tab for each kind of record: add your own packs' there. The calendar opens a class booking,
  a one to one and a booked room.
- Signing out stops them on that phone.

An app made before this copies `src/alerts.ts`, `src/phone.ts` and their use in `App.tsx`,
`src/link.ts` and `src/account.tsx` from the template, adds `expo-notifications`, and needs a new build.
What a business sends, and when, is in Settings, Messages.

## Opening a door from the app

Where a business has linked doors, Get in has "Open the door"
([ADR 2503](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/2503-a-person-opens-a-door-never-an-ai.md)). The host opens it only for a phone that is
at the door, so the app has to ask where the phone is. The template does when `product.ts` has
`mobile.app.doors: true`:

- `src/where.ts` (`expo-location`) asks at the press, never before, and sends the place with that one call.
  `memberTabs` and `GetInScreen` take it as `where`.
- Without `where`, Get in offers the person's own code, and says to use a card or fob when there is none.
- An app without `mobile.app.doors` gives up Android's location permissions.

An app made before this copies `src/where.ts` and its use in `src/tabs.tsx`, adds `expo-location` and the
lines about it in `app.config.ts`, and needs a new build.

## Photos a member sends

The `native-photos` block picks or takes a photo and sends it. Parts of other blocks take it as `photos`:
the template passes it to Training, where a question of a coach's weekly update may ask for one.
`app.config.ts` asks iOS and Android for the camera and the photo library only when the app has
`src/blocks/native-photos`, so an app that takes no photo asks for neither. Adding the block needs a new
build. An app made before this copies `app.config.ts` and its use in `src/tabs.members.tsx`; without them
the question shows with no photo to add.

## Staff screens

A shipped pack may declare staff screens: web blocks the product's admin builds in and shows to
whoever could call the tools that open them. Each pack's are on its Screens page.

A record screen (a tab on a record page) also opens at `/s/<pack>/<screen>?record=<id>`, and a
fixed-role account (a coach, a cleaner) following a record's link, such as a notice's, is sent to
the record screen it may open on that object: Knowledge's reader for a procedure.

## Role clients

A staff role on a phone (a coach, the rostered team) gets a client holding only its role's
operations and its grants ([ADR 0451](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/0451-role-clients-staff-in-the-mobile-app-and-browser-calls.md)).

`mobile.owner: true` adds the **owner's client** (`roles/owner.ts`): only the operations the
owner's Today needs (Today, the approvals, the notice inbox, who is signed in). It is not a pack
role: any staff account may sign in with it, and the host decides every call. `createOwnerHooks`
in `@composable-os/client` gives it hooks the web and native screens share
([ADR 0872](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/0872-the-owners-client.md)).


This guide is [docs/guides/client-apps-and-blocks.md](https://github.com/timoconnellaus/composable-os/blob/main/docs/guides/client-apps-and-blocks.md), written by hand beside the code.
