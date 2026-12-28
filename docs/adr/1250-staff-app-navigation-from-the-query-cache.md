# ADR 1250: The staff app navigates from the query cache

Status: accepted, 2026-12-11.

## Context

The owner found that every menu entry of the live staff app took a while to open. The app is
TanStack Start and Router with TanStack Query, and already preloaded links on intent, but:

- The signed-in layout's guard (`routes/_app.tsx`, `beforeLoad`) called `getSession` on every
  navigation and on every hover that preloaded one: a server function that reads the acting user,
  the account's rights, a support grant and the setup wizard's state, before anything of the page
  could start. A fixed-role account's guard also called `places.mine` (and `screens.mine`) each time.
- The generic pages, which most of a product's menu is (`/x/<object>` lists and records, a pack's
  `/s/<pack>/<screen>`), had no loader: each mounted, asked for `schema.objects` or
  `screens.mine`, and only then for its rows, or loaded its screen's code. A screen's code was
  loaded in an effect after mount, so a screen waited for the list, then its code, then its data.
- Most core pages read in components after mount; only People and Organisations warmed their
  first page in a loader.
- The menu (`places.mine`), the screens and the objects were cached for a minute.

## Decision

1. **Loaders fill the query cache; components read the same entry.** Each read has one options
   factory (`opQueryOptions`, `opInfiniteQueryOptions` in `lib/query.ts`; `myPlacesQuery`,
   `myScreensQuery`, `schemaObjectsQuery`, `sessionQueryOptions`), used by a route's `loader`
   (`preloadOp`, `preloadInfiniteOp`, `ensureQueryData`) and by the component (`useOp`,
   `useSuspenseOp`, `useSuspenseQuery`). Intent preloading runs the loaders on hover, so a page
   opened after a hover renders with its data. The router keeps no loader data of its own
   (`defaultPreloadStaleTime: 0`): Query's `staleTime` decides whether a loader asks the host.
2. **What the page is drawn from is awaited; long lists are warmed.** A loader awaits what the page
   cannot be drawn without (the objects for a generic list or record, the screens list and the
   screen's code, the menu for Settings, a small page's one read) and starts, without waiting,
   the first page of a long list and its count. Pages drawn with `useSuspenseQuery` (the generic
   list, record and screen routes) render in the browser only (`ssr: false`): the server render
   reads no page data, as before, and draws the shell with the pending page.
3. **The shell's reads are cached for minutes and refreshed in the background.** The session, the
   menu, the screens list and the objects are kept five minutes; a guard or loader takes the
   cached answer at once and asks again in the background once it is stale
   (`ensureQueryData` with `revalidateIfStale`). The server render's session goes to the page's
   cache (the router's `dehydrate`/`hydrate`), so the first navigation does not ask for it again.
4. **A write that can change the shell asks for it again at once.** `invalidateAfterWrite` treats a
   write under `user.`, `setup.`, `extension.`, `screens.` or `sample.` (`SHELL_WRITES`) as
   changing the shell: it refetches the session and `places.`, `screens.`, `schema.` and
   `extension.` reads, shown or not, before the write's mutation resolves, so the next navigation's
   guard reads the new answer (finishing setup no longer sends the admin back to it).
5. **A page that waits shows its frame.** `defaultPendingComponent` (`PagePending`, in the shell
   only) after `defaultPendingMs` 150 ms, held at least 200 ms; a record page shows its own
   skeleton.
6. **Code splitting is TanStack Start's.** Start always splits each route's component and loader
   (`autoCodeSplitting` cannot be turned off there); a pack's screen is its own chunk
   (screens-plugin.ts), now loaded by the route's loader on hover and kept for the page's life.

Nothing here decides what a person may do: the host refuses any call the account may not make,
whatever the cached shell shows, and a refused screen call still asks for the screens list again
(ADR 0660). A screen's own data is still forgotten when it closes (ADR 0660), so a pack's screen
asks for its data each time it opens; only its code and the list are cached.

## The server side of one call

Not measured for this change (the owner asked for the fix, not numbers). Each `callOperation`
runs the identity middleware (the session's read), the CSRF check, the function's file check,
`ensureShippedExtensions` (once per isolate, then nothing) and `resolveActingUser` (a read or two)
before the operation; `getSession` added three or four reads of its own on every navigation, which
is now once in five minutes. Caching the acting user per request, and letting a pack's screen keep
its data for a short while after it closes (an amendment of ADR 0660), are what would cut more.

## Consequences

- A sidebar click after a hover asks the host for nothing it already has: `e2e/navigation.spec.ts`
  fails if following a menu entry asks for the session or the menu again.
- A role or menu change made elsewhere (another admin, another tab) shows within five minutes, or at
  the next full load; every call it affects is refused by the host meanwhile.
- A new route gets its data in a `loader` from the shared options, never a read after mount.

**Amended 2026-12-27 ([ADR 2900](2900-a-page-opens-finished-or-as-its-skeleton.md)):** a pack's
screen has its data fetched by its route's loader too, on hover and as it opens, so it opens
finished. The loading page takes the page's own shape. A link is hovered for 100 ms before its page
is fetched.
