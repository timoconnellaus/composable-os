// The gym product (stage 81, ADR 1002): what a gym or studio runs. Its menu is the one the owner
// agreed on 2026-11-30 (stage 79, ADR 1000's table, the spec's answers and the mockups in
// `.kim/mockups/`), grouped into slices (stage 86, ADR 1080) as the gym's design draws them: Today,
// then Classes, Programs and Members, with Events, Shop, Online, Team and Website
// from ADR 1080, and People, Payments, Reports and Settings across every slice
// (docs/design/decisions.md, 2026-12-11). Staff see them as the side menu (side-menu.ts, ADR 2700). It holds only screens and lists that exist; a tab the
// mockups drew with nothing behind it yet (Mine and Unassigned in Inbox,
// Reports' own pages) is stage 80's, and the design's slice homes and the door are not built yet.
import { defineProduct } from "../src/product.ts";
import { setup } from "./setup.ts";
import { sideMenu } from "./side-menu.ts";

/** An owner's places, in order: the admin's menu. */
const OWNER = [
  "today",
  "timetable",
  "bookings",
  "appointments",
  "weeklyClasses",
  "equipment",
  "programs",
  "members",
  "inbox",
  "community",
  "events",
  "shop",
  "courses",
  "team",
  "website",
  "screens",
  "people",
  "payments",
  "reports",
  "settings",
];

export const gym = defineProduct({
  id: "gym",
  label: "Gym",
  // Its staff app's theme, web and phone (design/README.md, A product's theme): the navy frame,
  // the lime main action, round buttons and the bold capital headings.
  theme: "Gym",
  // The gym's words for what the packs name generally (stage 78 step 10, ADR 1400): a label or a
  // message that says `{term:customer}` reads "member" in every gym. The menu's labels below are
  // the gym's words already.
  glossary: {
    business: { one: "gym", other: "gyms" },
    customer: { one: "member", other: "members" },
    staffmember: { one: "coach", other: "coaches" },
  },
  // A gym does not design its own app (ADR 1420): no Build link, page or builder. Saved views and
  // dashboards stay, made on their own screens.
  build: false,
  // The first client's packs: what is built for it is the gym product (ADR 1002). Signage (stage
  // 83 step 5) is its screens on the wall.
  packs: [
    "bookings",
    // Members' posts, likes and comments (stage 149). Off until the gym switches it on.
    "community",
    "content",
    "courses",
    "dailychecks",
    "equipment",
    // Review comments on the running app (stage 105): its tools run on local development and
    // staging only, so a live gym never uses it.
    "feedback",
    "forms",
    "knowledge",
    // Belts, swim levels and single skills such as an induction (stage 147).
    "levels",
    "memberships",
    "offers",
    "pipelines",
    "programs",
    "rostering",
    "shop",
    "signage",
    // Counts at each location (stage 185): a thing the shop counts in two places is kept there. Its
    // own screens are a trades business's, so a gym's menu leaves them out.
    "stockkeeping",
    "ticketing",
  ],
  menu: {
    places: [
      {
        key: "today",
        label: "Today",
        icon: "sun",
        holds: [
          // Today's page shows today's checklists in it (step 8).
          { label: "Today", parts: [{ core: "today" }, { screen: "dailychecks/today" }] },
          { core: "tasks" },
          { core: "approvals", label: "Waiting for you" },
          { screen: "core/door" },
          { screen: "core/desk" },
        ],
      },
      // Classes (the design's menu: Timetable, Bookings, One to ones, Weekly classes, then Class
      // settings), with Equipment: the gym floor's (the owner's answer 1 to stage 86).
      {
        key: "timetable",
        label: "Timetable",
        icon: "calendar-days",
        holds: [
          { screen: "bookings/timetable" },
          { screen: "bookings/classList" },
          { screen: "bookings/oneToOnes" },
          // What members read about a coach, on the coach's own account (stage 186).
          { screen: "bookings/myPage" },
          // Who has the sauna, the studio, the court (stage 158).
          { screen: "bookings/roomDay" },
          { screen: "bookings/desk", label: "Book someone in" },
        ],
      },
      {
        key: "bookings",
        label: "Bookings",
        icon: "ticket",
        holds: [
          { list: "bookings.booking" },
          // Late cancels and no-shows, to let someone off (stage 164).
          { screen: "bookings/toSort" },
          { list: "bookings.roombooking" },
          { list: "bookings.roombooking", view: "roomsToPay" },
        ],
      },
      {
        key: "appointments",
        label: "One to ones",
        icon: "calendar-clock",
        holds: [
          { list: "bookings.appointment", label: "One to ones" },
          { list: "bookings.appointment", view: "appointmentsToPay" },
          // Those booked with a coach who is away (stage 174).
          { screen: "bookings/cover" },
        ],
      },
      {
        key: "weeklyClasses",
        label: "Weekly classes",
        icon: "repeat",
        holds: [{ list: "bookings.series", label: "Weekly classes" }],
      },
      {
        key: "equipment",
        label: "Equipment",
        icon: "wrench",
        holds: [
          { list: "equipment.item", label: "Equipment" },
          { list: "equipment.fault" },
          { list: "equipment.maintenance" },
          { list: "equipment.plan" },
        ],
      },
      {
        key: "programs",
        label: "Programs",
        icon: "dumbbell",
        holds: [
          { screen: "programs/builder" },
          // The classes' programs along the weeks, and the blocks and sessions saved to add to
          // any program (stage 100).
          { screen: "programs/plan" },
          { screen: "programs/library" },
          { screen: "programs/bank" },
          // A coach's clients and each one's program (stage 101), where "Who has what" was.
          { screen: "programs/clients" },
          // What clients answer each week, and who has missed a few (stage 176).
          { screen: "programs/updates" },
          // The gym's online programs: when people start and who is on each (stage 101).
          { screen: "programs/online" },
          // Until the Progressions library is drawn and agreed (stage 93 step 2), its list.
          { list: "programs.progression", label: "Progressions" },
        ],
      },
      {
        key: "members",
        label: "Members",
        icon: "users",
        holds: [
          { core: "people", label: "Everyone" },
          // Who is at each belt or level, and who is ready to move up (stage 147).
          { screen: "levels/people" },
          { screen: "pipelines/board" },
          { screen: "pipelines/campaigns" },
          { screen: "memberships/queue" },
          // Plans with their prices, and the plan editor (stage 151); passes open from it.
          { screen: "memberships/plans" },
          { list: "memberships.membership" },
          { list: "memberships.pass" },
          // Offers and the cards staff check for them (stage 170).
          { screen: "offers/offers" },
          { core: "proofs", label: "Cards to check" },
        ],
      },
      { key: "inbox", label: "Inbox", icon: "inbox", holds: [{ core: "inbox" }] },
      // What members and the gym post (stage 149): what was reported first, for whoever looks.
      {
        key: "community",
        label: "Community",
        icon: "message-circle",
        holds: [
          { screen: "community/check" },
          { screen: "community/challenges" },
          { screen: "community/posts" },
          { core: "tell", label: "Tell members" },
          { list: "community.post", label: "Posts" },
          { list: "community.group", label: "Groups" },
          { screen: "community/chats" },
          { screen: "community/settings", label: "Settings" },
        ],
      },
      {
        key: "events",
        label: "Events",
        icon: "ticket",
        holds: [{ list: "ticketing.event" }, { list: "ticketing.ticket" }],
      },
      {
        key: "shop",
        label: "Shop",
        icon: "shopping-bag",
        holds: [
          { screen: "shop/sell" },
          { list: "shop.shipment", view: "toPack", label: "To send" },
          { list: "shop.item" },
          { screen: "shop/count" },
          { list: "shop.variant", view: "stock", label: "Stock" },
          { screen: "shop/gear" },
          { core: "organisations", label: "Suppliers" },
        ],
      },
      {
        key: "courses",
        label: "Courses",
        icon: "graduation-cap",
        holds: [
          { list: "courses.course" },
          { list: "courses.bundle" },
          { list: "courses.enrolment", label: "Students" },
        ],
      },
      {
        key: "team",
        label: "Team",
        icon: "contact",
        holds: [
          // Team home (stage 96 step 4) first: what waits on whoever runs the team (owner's call).
          { screen: "rostering/home" },
          { screen: "rostering/roster" },
          { screen: "rostering/timeOff" },
          // Who holds which certificate, and what is about to run out (stage 186).
          { screen: "rostering/certificates" },
          { screen: "rostering/pay" },
          { list: "knowledge.procedure" },
          { screen: "rostering/patterns" },
          { screen: "rostering/qualifications" },
          { screen: "rostering/checklists" },
          { screen: "knowledge/readStatus" },
          { screen: "dailychecks/history" },
        ],
      },
      // A coach's own places (ADR 1000), in Team: in no owner's menu.
      {
        key: "myShifts",
        label: "My shifts",
        icon: "calendar-clock",
        holds: [
          { screen: "rostering/myShifts" },
          { screen: "rostering/offers", label: "On offer" },
          { screen: "rostering/myTimeOff" },
          { screen: "rostering/myCertificates" },
          { screen: "rostering/myCalendar" },
        ],
      },
      {
        key: "toRead",
        label: "To read",
        icon: "book-open",
        holds: [
          { screen: "knowledge/toRead" },
          { screen: "knowledge/procedures", label: "All procedures" },
        ],
      },
      {
        key: "website",
        label: "Website",
        icon: "globe",
        holds: [
          { list: "content.post" },
          { list: "knowledge.helppage" },
          { list: "forms.form" },
          { list: "forms.submission", label: "Answers" },
        ],
      },
      // The TVs on the wall (stage 83 step 5): what each shows, and the slides they turn through.
      {
        key: "screens",
        label: "Screens",
        icon: "monitor",
        holds: [{ screen: "signage/control" }, { screen: "signage/slides" }],
      },
      // Across every slice (ADR 1080): who needs sorting and what happened, the money, the
      // reports and the settings. Everyone who trains is Members' (the owner's answer 2).
      {
        key: "people",
        label: "People",
        icon: "users-round",
        holds: [
          // Suggested contacts is left out (`without`): its tab was "To review" with Duplicates.
          { core: "duplicates" },
          { core: "activity", label: "Recent activity" },
        ],
      },
      {
        key: "payments",
        label: "Payments",
        icon: "credit-card",
        holds: [
          { core: "orders" },
          { core: "subscriptions", label: "Recurring payments" },
          { core: "owing" },
        ],
      },
      { key: "reports", label: "Reports", icon: "chart-column", holds: [{ core: "dashboards" }] },
      { key: "settings", label: "Settings", icon: "settings", holds: [{ core: "settings" }] },
    ],
    menus: {
      admin: OWNER,
      // Staff who are neither admin nor a pack role see the admin's menu, cut down by the gates
      // to what they may open (the spec, "Decided by this spec").
      member: OWNER,
      viewer: OWNER,
      // A coach (`staffmember`): a pack role's small shell holds screens, never a list, so its
      // Classes is the timetable, Community the chats of the groups it can answer in (stage 159)
      // and Team its own shifts and reading.
      staffmember: ["today", "timetable", "programs", "members", "community", "myShifts", "toRead"],
    },
    // Slices (stage 86, ADR 1080): the gym design's Classes, Programs and Members, with Events,
    // Shop, Online, Team and Website after them (docs/design/decisions.md, 2026-12-11).
    landing: "today",
    slices: [
      {
        key: "classes",
        label: "Classes",
        icon: "calendar-days",
        places: ["timetable", "bookings", "appointments", "weeklyClasses", "equipment"],
        settingsLabel: "Class settings",
      },
      {
        key: "programs",
        label: "Programs",
        icon: "dumbbell",
        places: ["programs"],
        settingsLabel: "Program settings",
      },
      {
        key: "members",
        label: "Members",
        icon: "users",
        places: ["members", "inbox", "community"],
        settingsLabel: "Member settings",
      },
      {
        key: "events",
        label: "Events",
        icon: "ticket",
        places: ["events"],
        settingsLabel: "Event settings",
      },
      { key: "shop", label: "Shop", icon: "shopping-bag", places: ["shop"] },
      { key: "online", label: "Online", icon: "graduation-cap", places: ["courses"] },
      { key: "team", label: "Team", icon: "contact", places: ["team", "myShifts", "toRead"] },
      { key: "website", label: "Website", icon: "globe", places: ["website", "screens"] },
    ],
    across: ["people", "payments", "reports", "settings"],
    // The menu staff see (ADR 2700). What is above says where each list is and what a role may open.
    sideMenu,
    absorbs: { bookings: "timetable" },
    // What a gym does not have (ADR 1440): Suggested contacts, the companies a business emails
    // with, grouped by their domain and read from a connected mailbox. A gym's people are its
    // members, and no mailbox connection ships (ADR 1310 decision 29).
    without: ["suggestedContacts"],
    settings: {
      classes: {
        packs: ["bookings"],
        lists: [
          "bookings.stream",
          "bookings.label",
          "bookings.classtype",
          "bookings.staffmember",
          "bookings.closure",
          "bookings.term",
          "levels.set",
        ],
        screens: ["bookings/oneToOneSetup", "bookings/bringSetup", "bookings/roomSetup"],
      },
      members: {
        packs: ["memberships", "community"],
        lists: ["memberships.passtype", "memberships.pausereason"],
      },
      programs: { packs: ["programs"], lists: ["programs.test", "programs.bodynumber"] },
      online: { lists: ["courses.plan", "courses.theme", "courses.progress"] },
      events: { packs: ["ticketing"], lists: ["ticketing.tickettype", "ticketing.ask"] },
      shop: { packs: ["shop"], lists: ["shop.delivery"], screens: ["shop/hireSetup"] },
      team: {
        packs: ["rostering"],
        lists: ["rostering.duty", "knowledge.section"],
        // The certificates the gym asks for, and who needs each (stage 186).
        screens: ["rostering/certificateSetup"],
      },
      website: { packs: ["forms"], lists: ["content.category", "knowledge.helptopic"] },
    },
    leaves: [
      // Who has a class every week is on the class's page and the person's (stage 166).
      "bookings.repeat",
      // Who else gives a class is on its card, and who has stopped coming is on Today (stage 173).
      "bookings.classcoach",
      "bookings.stopped",
      "bookings.makeup",
      // Plans and passes is the way in to plans, which only its editor makes (ADR 2110).
      "memberships.plan",
      // Offers is a screen, with its editor; a code is made and seen on its offer (stage 170).
      "offers.discount",
      "offers.code",
      // Who asked for a place is answered on Today (stage 157).
      "bookings.ask",
      // The builder is the way in to programs (its list, and a program opens in it, ADR 1260), the
      // bank screen to exercises, the roster to duty shifts, Patterns to duty series, a person's
      // training to logged sets, the timetable to classes.
      "programs.program",
      "programs.exercise",
      "programs.log",
      // Each person's levels and their changes are read from the person and the level operations.
      "programs.position",
      "programs.move",
      // Phases and saved warm-ups are kept in the class program builder (ADR 1300).
      "programs.phase",
      "programs.warmup",
      // The library has its own screen (stage 100).
      "programs.libraryitem",
      // Clients has its own screen, which reads who is on what (stage 101).
      "programs.client",
      "programs.assignment",
      // Weekly updates has its own screen, and only the two people in one read its answers.
      "programs.update",
      "programs.updatedue",
      "programs.updateanswer",
      // A date kept for a person is set where it is used: the Online screen.
      "programs.keydate",
      // A result is read in the person's training, beside what it is a result of (stage 172).
      "programs.result",
      "rostering.shift",
      "rostering.dutyseries",
      "bookings.class",
      // Levels and skills are set up whole on their own page (stage 147, ADR 2073), and what a
      // person reached is on their page and the Levels screens.
      "levels.level",
      "levels.skill",
      "levels.standing",
      "levels.done",
      // A grading is set up and read on its event's page, and an invitation and a result there and
      // on the person's (stage 175).
      "levels.grading",
      "levels.invitation",
      "levels.result",
      // One to ones are set up on their own screen (stage 152); it opens this list's records.
      "bookings.service",
      // And rooms on theirs (stage 158).
      "bookings.room",
      // Pipelines, their steps and the sources people arrive from are set up on the pipeline
      // pages (stage 103), never as bare lists.
      "pipelines.pipeline",
      "pipelines.step",
      "pipelines.source",
      // What moves a card and the pipelines to start from are kept on those pages too.
      "pipelines.move",
      "pipelines.template",
      // Team settings is the trades' page for Rostering's settings and duties; a gym sets them on
      // Settings, under Team.
      "rostering/settings",
      // The shop's Count screen counts what a gym sells (stage 185). Vans, parts, transfers and
      // stocktakes are a trades business's.
      "stockkeeping.place",
      "stockkeeping.holder",
      "stockkeeping.part",
      "stockkeeping/stock",
      "stockkeeping/transfers",
      "stockkeeping/stocktakes",
      // Hours is for a business whose people work the same hours every week (ADR 1389); a gym
      // fills shifts on the Roster.
      "rostering/hours",
    ],
    // A member's page (ADR 1000, U26): what they hold and what needs sorting, what they are booked
    // into (classes, appointments, event tickets), their training (programs, sessions, courses and
    // lessons), what they pay (memberships, passes, shipments, recurring payments), what was said,
    // and their paperwork (agreements, form answers, the history of changes).
    recordTabs: {
      person: [
        { key: "overview", label: "Overview" },
        { key: "bookings", label: "Bookings" },
        { key: "training", label: "Training" },
        { key: "payments", label: "Payments" },
        { key: "messages", label: "Messages" },
        { key: "paperwork", label: "Paperwork" },
      ],
      // A supplier.
      organisation: [
        { key: "overview", label: "Overview" },
        { key: "supplies", label: "Supplies" },
        { key: "people", label: "People" },
        { key: "messages", label: "Messages" },
        { key: "history", label: "History" },
      ],
    },
  },
  // A gym's own words for what packs name neutrally (ADR 0980 decision 5), by `<pack>.<key>`.
  words: {
    "pipelines.offersQuestion": "Want free trials and offers by text?",
    "pipelines.termsCount": "Accepting the terms for a free trial or a membership counts as a yes.",
    "pipelines.endingHint": "Joined, Not now",
  },
  // What a gym calls its staff (ADR 2461). Coach is Bookings' own role.
  staffRoles: {
    admin: { label: "Owner", description: "Everything, including billing and roles" },
    manager: {
      label: "Manager",
      description: "What Front desk does, plus the roster, refunds and reports",
    },
    member: {
      label: "Front desk",
      // Taking money is let person by person (`orders:payments`, ADR 0694), never by a role.
      description: "Bookings and check-in, and selling once you let them take payments",
    },
  },
  packRoleLines: {
    staffmember: "Their classes, their clients and their shifts",
    team: "Their own shifts, time and leave",
    stockroom: "Receives and counts stock",
    door: "Checks event tickets in",
  },
  // The set-up records every gym starts with (stage 91): its demo files under them.
  setup,
  // The gym's time zone is chosen before setup closes (the owner, 2026-12-22): classes, programs
  // and the screens on the wall count the gym's day in it.
  // Its name too: the screen marks it required, and the host holds it to that.
  setupRequires: ["timezone", "name"],
  // Setup is one screen (the owner, 2026-12-22): the gym's name, time zone, country and currency,
  // then Today with what a new gym usually does next. None of it is required: some gyms run no
  // classes.
  setupScreen: {
    title: "Your gym",
    nameLabel: "Gym name",
    nameMissing: "Enter the gym's name",
    getStarted: [
      { key: "class", label: "Add a class", in: "Classes", opens: { list: "bookings.series" } },
      {
        key: "plan",
        label: "Add a membership plan",
        in: "Members",
        opens: { screen: "memberships/plans" },
      },
      { key: "members", label: "Import members", in: "Members", opens: { import: "person" } },
      {
        key: "hours",
        label: "Set your opening hours",
        in: "Settings",
        opens: { settings: "opening-hours" },
      },
      {
        key: "gettingIn",
        label: "Say how people get in",
        in: "Settings",
        opens: { settings: "getting-in" },
      },
    ],
    // Two ways to start (stage 191, ADR 2513): each only sets what Settings already has, and is
    // changed there. Where a start says nothing, it is as every new gym starts (setup.ts).
    starts: {
      label: "How do people use your gym?",
      choices: [
        {
          key: "classes",
          label: "Classes",
          line:
            "People book a class. Booking opens 7 days before, ten people can wait for a full " +
            "class, and cancelling is free until 4 hours before.",
          entries: [
            {
              key: "start:classes:bookings",
              settings: {
                pack: "bookings",
                values: { opensDays: 7, waitlistMost: 10, lateMinutes: 240 },
              },
            },
          ],
          getStarted: ["class", "plan", "members"],
        },
        {
          key: "openGym",
          label: "Open gym",
          line:
            "People come in whenever you are open. If you run classes too, cancelling one is free " +
            "until 1 hour before, and a class type called Open gym is there for times with a coach.",
          entries: [
            {
              key: "start:openGym:bookings",
              settings: {
                pack: "bookings",
                values: { opensDays: 7, waitlistMost: 10, lateMinutes: 60 },
              },
            },
            {
              key: "start:openGym:type",
              record: {
                object: "bookings.classtype",
                find: { name: "Open gym" },
                values: { name: "Open gym", lateMinutes: 0 },
              },
            },
          ],
          getStarted: ["hours", "gettingIn", "plan", "members"],
        },
      ],
    },
  },
});
