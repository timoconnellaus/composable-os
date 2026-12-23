# Class types, rooms, coaches, plans and passes out of Settings

**Status: proposed, 22 Dec 2026. Not locked.** Drawn in the cloud while the owner was away, so no
round was run with him. Every decision below is a recommendation until he agrees it. Nothing is
built, no ADR or spec is written, and `products/gym/product.ts` is unchanged.

Mock-ups: `.kim/mockups/gym/lists-out-of-settings/`. Start with `today-and-proposed.html`.

## Proposed

- **The test for what leaves Settings:** a thing with a name that members see is not a setting. A
  class type, a room, a coach, a membership plan and a pass type all have one. A rule (when booking
  opens, when a cancel is late, what a drop-in costs) has none and stays on a set-up page.
- **Each list goes to the place where it is used,** as a tab or a page beside the work it shapes:

  | List | Today | Proposed | Mock-up |
  | --- | --- | --- | --- |
  | Class types | Settings, under Classes | Classes → Weekly classes → Class types | `class-types.html`, `a-class-type-open.html` |
  | Rooms | Settings, under Classes | Classes → Weekly classes → Rooms | `rooms.html`, `rooms-none-yet.html` |
  | Coaches | Settings, under Classes | Team → Coaches | `coaches.html` |
  | Membership plans | Settings, under Members | Members → Plans and passes | `plans-and-passes.html` |
  | Pass types | Settings, under Members | Members → Plans and passes | `plans-and-passes.html` |

- **Why Weekly classes holds class types and rooms:** a weekly class is made of a class type, a
  room and a coach, and Weekly classes is where the owner already goes to change the timetable.
  The Classes menu stays the length it is.
- **Why Team holds coaches:** the owner looks for the people who work at the gym under Team. A
  coach's page there shows whether they have a staff account and what they teach.
- **Why plans and passes sit together in Members:** both are what a person buys to become a
  member, and the Memberships tab beside them shows who holds which.
- **Each row says where the thing is used** (7 weekly classes, 38 members, 23 people hold one), so
  the owner can see what a change or an archive will touch. Something in use is archived, never
  deleted.
- **A class type's row shows only the rules that differ from the gym's.** The rest read "Usual
  booking rules".
- **A state is plain words.** "Draft" and "No longer sold" are text. On a phone "On sale" is left
  off, since it is the normal state.
- **One open at a time, with the list kept:** on a desk the class type opens beside the list. On a
  phone it takes the page, with a way back.
- **Adding from where you are stays** (U4, U17): a picker for a class type, a room or a coach still
  offers "New …". These pages are the one place each list has in the menu (U2).
- **Class settings keeps the rules,** closures and services. Member settings keeps the Memberships
  rules.
- **The same test would move other lists later** (delivery options, duties, post categories, help
  topics). Ticket types already leave Settings in stage 84. None of that is drawn here.

## What each page is

| Page | Kind | Width | Main action |
| --- | --- | --- | --- |
| Class types | a library, with its editor beside it | Wide | New class type |
| Rooms | a library | Wide | New room |
| Coaches | a library | Wide | New coach |
| Plans and passes | a library whose editor is the sell editor (stage 84 step 13, not built) | Wide | New membership plan, then New pass type |

Rules the mock-ups apply: U1, U2, U4, U6, U7, U13, U21, U25 (as it would be amended), U28, U34,
U36, U38, U41, U47, U51, U52, U53. Standards: L1 to L6, E6 through the sell editor.

## What it would change, once agreed

- **The product file only moves keys.** A place already holds lists, and a tab already takes
  several (`parts`), so no new platform concept is needed:
  - `weeklyClasses.holds` gains `bookings.classtype` and `bookings.room`;
  - `team.holds` gains `bookings.staffmember`;
  - `members.holds` gains one tab, "Plans and passes", of `memberships.plan` and
    `memberships.passtype`;
  - `settings.classes.lists` keeps `bookings.closure` and `bookings.service`;
    `settings.members.lists` becomes empty.
  A product that wants these lists in Settings leaves them there. It stays configuration.
- **Bookings and Memberships declare how the lists are drawn.** Today the four objects say
  `navigation: "settings"` and get the plain set-up table. Each needs a library binding (its row,
  its two facts, what uses it, its editor's sections). That is pack work in Bookings, which was off
  limits on 22 Dec, so nothing was started.
- **Rules and decisions to amend,** in one ADR (1460 is kept for it) and stage 126:
  - U1's example ("class types are set up in Settings and reached from Classes");
  - U15 and U25, which name class types, rooms, coaches and membership and pass types as set-up;
  - screen standard S1 and its list of examples;
  - ADR 1080 decision 6 and its role table (class type and room become `library`; coach too);
  - ADR 1000 decision 7;
  - the product-gym skill's "Settings by slice".
- **The design story gains a coach.** `coaches.html` shows Jun Park, a visiting coach with no
  staff account, to draw that state. `design/apps/gym/story.md` needs him before frames are drawn.

## Choices for the owner

Each has a working default, taken on 22 Dec so the work can go on. The owner has not agreed them
and can change any of them.

1. **Class types and rooms are tabs of Weekly classes** (default, drawn). The other ways: a Class
   settings page inside Classes, drawn as `other-way-class-settings-page.html`, which is how the
   trades' Team settings holds its duties and keeps the word "settings" on them; or two menu
   entries of their own, which would take the Classes menu to nine.
2. **Coaches are in Team** (default, drawn). The other way is Classes. The gym's Team slice has no
   agreed frame yet: the sidebar in `coaches.html` (Home, Roster, Time off, Pay, Coaches) is taken
   from the trades' Team frames and is a guess.
3. **The group's heading is "Pass types"** (default, drawn). It is the word the app uses today,
   and "Passes" already names the passes people hold (U13). The tab is "Plans and passes".
4. **Closures and services stay on Class settings** (default). By the same test a closure belongs
   on the Timetable and a service with Appointments, so they could move later.

## Not covered

- The editors for a room, a coach, a plan and a pass type. Only a class type is drawn open, with
  the fields it has today.
- Dark mode, and the 320 and 1440 widths. The pages are drawn at 1280 and 390.
- FigCraft frames. These are mock-ups; the frames come after the design is agreed
  (`skills/design-screens`). (2026-12-24: FigCraft is gone, ADR 1830, so there are no frames to draw. The build follows the
  agreed mock-ups, ADR 1770.)
- What Settings itself looks like after the move. Another thread draws the Account section and the
  Gym details page.

## To pick this up

- Branch `cloud/gym-lists-out-of-settings`, from `main` at `52f9f61`.
- `node .kim/mockups/gym/lists-out-of-settings/build.cjs` redraws the pages. It takes the shell
  from `.kim/mockups/gym/staff/timetable-the-week.html`, so the shell stays the app's own. The
  rows and words are in the script's lists.
- Next: show the owner the mock-ups and the four defaults, fold his changes into the pages, then
  lock, write ADR 1460 and stage 126, and draw the frames.
