# ADR 2900: A page opens finished, or as a skeleton in its own shape

Status: accepted, 2026-12-27.

Amends [ADR 0660](0660-pack-screens-in-the-admin.md) (a pack's screens in the admin) and
[ADR 1250](1250-staff-app-navigation-from-the-query-cache.md) (the staff app navigates from the query cache).

## Context

The owner opened Pipelines from the menu and saw the word "Loading…". Measured with every call to
the host slowed by 1.5 s, the word showed for as long as the call took, whether or not the link was
hovered first.

A pack's screen is one route for every screen (`/s/<pack>/<screen>`). On hover, its loader fetched
the list of screens and the screen's code, never its data: the block's own hooks asked for that once
the block was on the page. The router's loading page did not show either, because its loader had
already finished. So each block drew its own waiting state, and many wrote a line of text. Every
pack's screen had the same fault.

## Decision

1. **A page opens finished, or as a skeleton in its own shape.** Never waiting words, an empty area,
   or a body that moves when the data comes.
2. **What a screen reads is found from the screen, not declared beside it.** The route's loader
   draws the screen in memory (`renderToStaticMarkup`) over the page's own query cache, notes the
   reads its hooks ask for, fetches them, and draws it again for the reads that need those answers,
   up to four times (`apps/app/src/lib/screen-reads.ts`). A list in the manifest was the other
   choice. It would name each read a second time, with its input, and fall out of step with the
   block. No effect runs and nothing is written, so finding the reads changes nothing.
3. **A screen's shape is declared.** `skeleton` in the pack's manifest (`ScreenSpec`), one of
   `board`, `table`, `calendar`, `form`, `record`, `cards`, `stack` (cards one under another) and `list`, drawn by one shared part,
   `PageSkeleton`. A screen without one fails the extension check and the app's build, as one
   without a width does (ADR 1316). A screen drawn inside another page (Today, a record's tab)
   fetches its reads the same way and shows a shorter skeleton (`inPage`).
4. **Hovering fetches one screen's data at a time.** A link must be hovered or focused for 100 ms;
   while one screen's reads are on their way only the last screen hovered waits its turn, and at most
   one page is fetched ahead each 300 ms (`apps/app/src/lib/open-screens.ts`). A click never waits
   for another screen's reads. In the search box the lit row is the hovered one, whether the pointer,
   the arrow keys or a new result lit it, so Enter opens a page already fetched.
5. **What a screen read is still forgotten when it closes** (ADR 0660). Data fetched for a screen
   that is never opened is forgotten after 30 seconds; opened before that, it opens at once and asks
   again in the background for what is over 15 seconds old. Opened again after it closed, it waits as
   its skeleton again, as the first time.
6. **The app's own pages say what they read, on the route.** `loader: (page) => opensWith(page,
   [read("approval.list", …)])` and `staticData.skeleton` (`apps/app/src/lib/page-reads.ts`). Unlike
   a block, a whole page is drawn from the router, the account and the frame, so it can't be drawn in
   memory to find its reads. A part of it can: `readDrawn(() => <Part />)` finds what a part shared
   with the packs reads, drawn with the app's router around it. The page frame draws the title, tabs and actions at once and the skeleton as
   the body, until everything named has come. The lint asks both of every route (`readsNothing("why")`
   for one that reads nothing), and a browser test finds a read a page forgot to name. This replaces
   each route's own `preloadOp` calls; ADR 1250's rule stays: a loader only warms the query cache.
7. **A slow or failed read does not hold a page.** After eight seconds the screen is drawn with what
   has come. A read that fails is left to the screen, which asks again and says what went wrong.

8. **A list opens on its view, not after it.** An address that names only a saved view (`?view=…`)
   is sent on to that view's filter, sort and columns before anything is read, so its rows are read
   once.
9. **A link in a pack's screen is one of the app's.** A block draws a plain `<a href>`, as it knows
   no router. The app wraps the screen (`InAppLinks`): a link to a page of the staff app fetches it
   on hover or focus, and opens it without loading the app again.
10. **The members' website and the phone apps draw the same skeletons.** A website's block uses
    `ui-page-skeleton`; a phone's uses `PageSkeleton` in `native-base`, the only one there, with the
    shapes a phone has (`list`, `feed`, `cards`, `record`, `form`, `calendar`). The website
    template fetches a page's code on hover; its data is each site's own to fetch. A phone has no
    hover.

## Consequences

- A read a screen starts only from an effect is not found. The screen opens and draws its own
  skeleton for it. The same is true of a read more than three answers deep.
- A screen's render code runs before the screen is on the page, so it must do nothing but draw, as
  React already asks.
- React's server renderer is loaded in the browser, as its own chunk, the first time a pack's screen
  is hovered or opened.
