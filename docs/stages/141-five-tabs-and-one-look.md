# Stage 141: Five tabs and one look

Read first: [`AGENTS.md`](../../AGENTS.md), [`skills/product-gym/SKILL.md`](../../skills/product-gym/SKILL.md),
ADR [1790](../adr/1790-one-phone-app-shell-a-product-gives-its-tabs.md) (the phone app's shell), ADR
[2010](../adr/2010-five-tabs-and-the-parts-packs-put-on-them.md) (this stage's shape), ADR
[2011](../adr/2011-light-or-dark-is-the-gyms-choice.md) (light or dark); the
drawings in [`.kim/mockups/gym/five-tabs/`](../../.kim/mockups/gym/five-tabs/); code:
`blocks/native-app/app-shell.tsx`, `blocks/native-base/`,
`packs/bookings/blocks/bookings-native-member-app/`.

Status: **spec agreed** (owner, 2026-12-25). Progress is in the Status section.

## Goal

A member's app opens on Home and has five tabs along the foot: Home, Book, Calendar, Training,
Account. Home says what is next and what is new at the gym. The gym picks whether the app is light or
dark. Later stages of the gym app add their own cards and screens to these tabs, each from its own
pack, without editing the shell.

## What a member sees

| Tab | Icon | Holds in this stage |
| --- | --- | --- |
| Home | `House` | The next booking on the lime card, pressed to open it. Under it, News: the three newest published posts in the gym's News category, each opened to read. With nothing booked, a quiet card, "Nothing booked", with "Book a class" |
| Book | `CirclePlus` | The timetable, as the Classes tab was. A switch between Classes, One to ones and Rooms shows once a second one exists |
| Calendar | `CalendarDays` | The member's bookings, as the Bookings tab was |
| Training | `Zap` | Today's training, History and Progress, as before |
| Account | `UserRound` | The account, as before |

- A gym with no News posts has no News heading.
- A screen that takes the whole phone (a class, a session) still does, with its own button along the
  foot.
- Android's back: out of an opened screen, then to Home, then out of the app.

## The slots

What other packs put on a tab is passed to `memberTabs` by the app, since a pack's block may not
import another pack's (ADR 2010). These names are the contract later stages build on:

| Slot | What it takes | For |
| --- | --- | --- |
| `home` | A list of `TabPart` | Cards and sections under the next booking, in the order given |
| `book` | Up to two `BookPart` | What is booked beside classes: One to ones, Rooms. Each draws its own `Screen` |
| `calendar` | `(context) => ReactNode` | The Calendar tab's whole screen, in place of the member's bookings. It opens the booking `context.at` names |
| `training` | A `ReactNode` | The Training tab's whole screen (`TrainingTab`) |
| `trainingParts` | A list of `TabPart` | Cards and sections under the training: a member's levels |

- `TabPart` is `{ key, render(context) }` (`native-base/tab-parts.tsx`). Its `context` has `from` (the
  tab's name, for the way back), `show(screen)` (opens a screen over the tab, which stays as it was)
  and `open(tab, at?)` (goes to another tab, and there to the thing with that id).
- `BookPart` is a `TabPart` with a `label`, its words in the switch. `open("book", key)` opens Book at
  it.
- `AppShell` takes `headerRight(tab, context)`: what goes across from a tab's title (Get in, Home's
  chat icon). A screen opened from a tab never has it.
- `AppShell` takes `link`, `{ tab, at }`: where a link into the app goes, after signing in when it has
  to. A booking is `{ tab: "calendar", at: <booking id> }`.

## Light or dark

- `brand.ts` says `mode: "light"` or `"dark"`: the look the app was built with (`mobile.app.mode` in
  `product.ts`).
- The gym changes it in Settings, General: "The member app is [dark]". Only an admin can, as with the
  rest of General. The app asks for it once a member has signed in and keeps it on the phone, so a
  change shows the second time the app is opened after it.
- A new gym starts dark. A gym already running has no choice stored, and its app stays as it was built.
- The status bar, the keyboard and the phone's own pickers follow the look.

## Not here

Posts, photos and chat; rooms and one to ones; the family calendar (stage 142); "Get in"; push
notifications. No migration.

## Acceptance criteria

1. The app opens on Home at 320 and 390 wide, in light and dark, and each tab holds what it held
   before.
2. A link to a booking opens it, under Calendar, also when the member has to sign in first.
3. A gym with no news and nothing booked shows one clear next step on Home.
4. A screen that takes the whole phone hides the tabs and keeps its own button along the foot.
5. Android's back goes to the tab, then Home, then out.
6. The admin's choice of light or dark is stored, read by a signed-in member's app, and worn the next
   time the app opens. A gym that never chose keeps the look its app was built with.
7. A new client app made from the template starts on the shared shell.

## Suggested build order

1. **The five tabs and their slots**: the shell's parts, Home, Book, Calendar, the news part.
2. **Light or dark**: the setting, the operation a member's app reads, the app wearing it.
3. **The template**: a new client app starts with the shell; a gym's with the five tabs.

**Since stage 156 (2026-12-25)** Home's News is one feed with what the gym and its members post, where
the app has the Community pack. `content-native-news` stays for an app without it.

## Status

- **Step 1** — built — PR #1296 — The five tabs and their slots: the shell opens on Home, a pack adds
  a part to a tab (ADR 2010), and Content gains the `content-native-news` block

- **Step 2** — built — PR #1296 — Light or dark: the setting, `settings.memberApp` and the app wearing
  it (ADR 2011). No migration. Left: seeing the status bar, the keyboard and the look kept between
  openings on a real phone

- **Step 3** — built — PR #1296 — The template: a new client app starts on the shared shell, and
  `cos add bookings-native-member-app` writes a gym's five tabs
