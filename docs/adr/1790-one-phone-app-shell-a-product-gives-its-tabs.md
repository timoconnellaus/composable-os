# ADR 1790: One phone app shell; a product gives its tabs

Status: accepted for the build, 2026-12-23. The owner asked for a real crew phone app at once
("no- app right away") and had already said screens are shared by every client of a product
(2026-12-22). Whether Gym and Tradies share one shell was put to him and not answered; this
records the pick it is built on, which is cheap to change.

## Context

The client template's phone app signs a customer in with a plain form and holds two tabs in a
`useState`. Each product's phone screens exist as blocks (`<pack>-native-*`) that no app puts
together. The gym members' app and the trades crew app both need the same things around their
screens: sign in by emailed code, tabs along the bottom, an Account tab, signing out, and later
saves that wait for signal. The gym plan suggested its shell live with the Gym product, which
would leave Tradies to write a second one.

## Decision

1. **The shell is the platform's, a base-layer block: `native-app`.** `AppShell` takes the app's
   session and a product's tabs. It shows the shared sign-in screen until the phone has a
   session, then the tabs, each drawing its own screen inside the shell's screen. It calls no
   operation and knows no product.
2. **A session is whatever signs in by code.** The template's customer session and its staff
   session (ADR 0455) both fit: `signedIn`, `requestCode`, `signIn`, `signOut`. A crew account
   signs in as staff and calls the host through its role's client (ADR 0451).
3. **Signing out forgets the account on the phone**, whether or not the host could be told, and
   the app is told so it clears what it kept (its query cache, the email). The call to the host
   has the refresh's time limit. Only a phone that could not drop its tokens stays signed in, and
   Account says so. A session the host ended is noticed when the app comes back to the front or
   a tab is pressed, and sign-in shows.
4. **A staff app's Account tab is `StaffAccount`**: who is signed in, the business, a product's
   own rows, Sign out. A customer's app keeps its own account shell (`native-account`). The email
   is the one typed at sign-in; the app keeps it and hands it back when it is opened again.
5. **A tab is drawn in the shell's screen unless its block draws its own** (`ownScreen`, as the
   Stock pack's van screen does), so no screen scrolls inside another.
6. **A product's tabs are a block of the pack that leads it.** The crew's are
   `jobs-native-crew-app` (`crewTabs`): My day, Van stock when the app passes the Stock pack's
   screen in, and Account with the iPhone's "Directions open in". A gym's members' are
   `bookings-native-member-app` (`memberTabs`, added 2026-12-23): Training, which is the Programs
   pack's `TrainingTab` passed in by the app, Classes, Bookings, and Account on `native-account`,
   which takes a title, rows of the app's own and a Sign out. A pack's block does not import
   another pack's block; the app joins them.
7. **What is kept on the phone is given by the app** (a storage shaped like AsyncStorage), never
   reached for by a block.
8. **A tab can open another, and Android's back works** (added 2026-12-23). A tab's screen is
   handed `open(key)`, for a way to another tab from inside one ("See classes" on a gym's
   Bookings with nothing booked). Android's back does what the way back on screen does
   (`BackHeader`), then goes to the first tab, then out of the app.
9. **A screen opened from a tab can take the whole phone** (added 2026-12-23): it calls
   `useWholeScreen` (`native-base`), and the shell hides the tab bar while it is drawn. The gym's
   agreed screens do (a class, a session: each has its own button along the foot); the crew's keep
   the tabs under a visit, as agreed there.
10. **Several packs can share a tab** (added 2026-12-25, ADR
    [2010](2010-five-tabs-and-the-parts-packs-put-on-them.md)): a tab takes `parts`, a tab can be
    opened at a thing by its id, `show` draws a screen over a tab, and the shell takes `headerRight`
    and `link`. A gym's members have five tabs: Home, Book, Calendar, Training and Account. What was
    Classes is under Book, and what was Bookings is Calendar.

## Not decided here

- Whether a client's repository copies these blocks (as today, `cos add`) or takes them from the
  release so every client's app updates together. The owner's "share screens" points at the
  release; the mechanism is stage 63's and the gym plan's step 3.
- The save queue for marks, parts and photos (ADR 1388 covers counts only).
- The template's own app moving onto the shell.

## Consequences

- The gym members' app asks for agreements in Account, not over a class being booked: that step
  (`native-agree` over `TimetableScreen`) has no agreed design yet, so `memberTabs` leaves it off.
  2026-12-24: it has one now, and is built: `memberTabs` gives the Classes tab the account's
  agreements, and "Book class" asks for what is due on the way to the booking.
- A video and a buzz are the app's (`DemoVideo`, `onRestDone`, `onHoldDone`): they need native
  packages a block does not bring.
- An account's name is not on the Account tab yet: no operation a crew role may call gives it.
