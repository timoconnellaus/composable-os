// The gym's side menu (ADR 2700): the areas and pages the owner agreed on 2026-12-26.
// It arranges what `menu.places` holds and opens nothing more. A page with
// `views` is one page made of several of today's, a button for each under its name; one that only
// holds several (Timetable) shows them as its tabs.
//
// Events is a page of Classes, and Courses a page of Programs. Each is one entry below, so moving
// one is moving its lines to another area.
import type { SideMenu } from "../src/side-menu.ts";

export const sideMenu: SideMenu = {
  areas: [
    {
      key: "today",
      label: "Today",
      icon: "sun",
      pages: [
        {
          key: "todayPage",
          label: "Today",
          holds: [
            { label: "Today", parts: [{ core: "today" }, { screen: "dailychecks/today" }] },
            { core: "tasks" },
            { core: "approvals", label: "Waiting for you" },
            { screen: "core/door" },
            { screen: "core/desk" },
          ],
        },
      ],
    },
    {
      key: "inbox",
      label: "Inbox",
      icon: "inbox",
      pages: [
        {
          key: "inboxPage",
          label: "Inbox",
          views: true,
          all: {
            label: "Everything",
            columns: [
              { key: "name", label: "From" },
              { key: "kind", label: "Kind" },
              { key: "about", label: "About" },
              { key: "when", label: "When" },
            ],
          },
          holds: [
            {
              core: "inbox",
              label: "Messages",
              row: { kind: "Message", cells: { kind: "#kind", about: "#about", when: "#when" } },
            },
            {
              list: "forms.submission",
              view: "newAnswers",
              label: "Form answers",
              count: true,
              row: {
                kind: "Form answer",
                name: "person",
                cells: { kind: "#kind", about: "form", when: "#when" },
              },
            },
            // No number: its screen has one line for a post however many people reported it.
            {
              screen: "community/check",
              label: "Reported posts",
              shown: "any",
              reads: { list: "community.report", where: { field: "state", is: "open" } },
              row: {
                kind: "Reported post",
                name: "who",
                cells: { kind: "#kind", about: "reason", when: "#when" },
              },
            },
          ],
          words: ["texts", "messages", "email", "answers", "to check"],
        },
      ],
    },
    {
      key: "classes",
      label: "Classes",
      icon: "calendar-days",
      settings: { group: "classes", label: "Class settings" },
      pages: [
        {
          key: "timetable",
          label: "Timetable",
          holds: [
            { screen: "bookings/timetable", label: "Calendar" },
            { screen: "bookings/classList" },
            { screen: "bookings/desk", label: "Book someone in" },
            { list: "bookings.booking" },
            { list: "bookings.series", label: "Weekly classes" },
            // Named by what it holds: "To sort" is the memberships that need someone, in Overdue.
            { screen: "bookings/toSort", label: "Missed and late" },
          ],
          words: ["calendar", "bookings", "weekly classes", "late cancels", "no-shows", "let off"],
        },
        {
          key: "oneToOnes",
          label: "One to ones",
          views: true,
          holds: [
            { list: "bookings.appointment", label: "Everyone's" },
            { screen: "bookings/oneToOnes", label: "Mine" },
          ],
          words: ["appointments", "personal training", "pt"],
        },
        // What members read about a coach, for the coach to write.
        {
          key: "myPage",
          label: "My page",
          holds: [{ screen: "bookings/myPage" }],
          words: ["photo", "about me"],
        },
        {
          key: "rooms",
          label: "Rooms",
          views: true,
          holds: [
            { screen: "bookings/roomDay", label: "By day" },
            { list: "bookings.roombooking" },
          ],
          words: ["room bookings"],
        },
        {
          key: "events",
          label: "Events",
          holds: [{ list: "ticketing.event", label: "All" }, { list: "ticketing.ticket" }],
        },
      ],
    },
    {
      key: "members",
      label: "Members",
      icon: "users",
      settings: { group: "members", label: "Member settings" },
      pages: [
        {
          key: "everyone",
          label: "Everyone",
          views: true,
          // Someone's membership and passes are on their own page.
          holds: [
            { core: "people", label: "All" },
            { list: "memberships.membership", view: "paused", label: "On hold" },
            { core: "proofs", label: "Cards to check", shown: "any", count: true },
            { core: "duplicates", shown: "any", count: true },
            { list: "memberships.membership", shown: "search" },
            { list: "memberships.pass", shown: "search" },
          ],
          words: ["people", "members", "memberships", "passes"],
        },
        {
          key: "enquiries",
          label: "Enquiries",
          holds: [{ screen: "pipelines/board" }],
          words: ["pipelines", "leads", "trials"],
        },
        { key: "levels", label: "Levels", holds: [{ screen: "levels/people" }] },
        {
          key: "plans",
          label: "Plans and passes",
          holds: [{ screen: "memberships/plans", label: "Plans" }, { screen: "offers/offers" }],
          words: ["prices", "memberships", "passes"],
        },
        {
          key: "community",
          label: "Community",
          holds: [
            { screen: "community/challenges" },
            { screen: "community/posts" },
            { core: "tell", label: "Tell members" },
            { list: "community.post", label: "Posts" },
            { list: "community.group", label: "Groups" },
            { screen: "community/chats", label: "Chats" },
            { screen: "community/settings", label: "Settings" },
          ],
        },
      ],
    },
    {
      key: "programs",
      label: "Programs",
      icon: "dumbbell",
      settings: { group: "programs", label: "Program settings" },
      pages: [
        {
          key: "classPrograms",
          label: "Class programs",
          holds: [{ screen: "programs/builder" }, { screen: "programs/plan" }],
          words: ["programs", "plan"],
        },
        { key: "clients", label: "Clients", holds: [{ screen: "programs/clients" }] },
        // What clients answer their coach each week, and who has missed a few (stage 176).
        {
          key: "weeklyUpdates",
          label: "Weekly updates",
          holds: [{ screen: "programs/updates" }],
          words: ["questions", "answers", "missed"],
        },
        {
          key: "onlinePrograms",
          label: "Online programs",
          holds: [{ screen: "programs/online" }],
        },
        {
          key: "courses",
          label: "Courses",
          holds: [
            { list: "courses.course", label: "All" },
            { list: "courses.bundle" },
            { list: "courses.enrolment", label: "Students" },
          ],
        },
        {
          key: "exercises",
          label: "Exercises",
          views: true,
          holds: [
            { screen: "programs/bank", label: "All exercises" },
            { screen: "programs/library", label: "Saved blocks" },
            { list: "programs.progression", label: "Progressions" },
          ],
          words: ["exercise bank", "library"],
        },
      ],
    },
    {
      key: "shop",
      label: "Shop",
      icon: "shopping-bag",
      settings: { group: "shop", label: "Shop settings" },
      pages: [
        { key: "sell", label: "Sell", holds: [{ screen: "shop/sell" }], words: ["sale", "till"] },
        {
          key: "ordersToSend",
          label: "Orders to send",
          holds: [{ list: "shop.shipment", view: "toPack", label: "To send" }],
          words: ["to send", "shipments"],
        },
        { key: "items", label: "Items", holds: [{ list: "shop.item" }] },
        {
          key: "stock",
          label: "Stock",
          holds: [{ screen: "shop/count" }, { list: "shop.variant", view: "stock", label: "All" }],
          words: ["count", "how many"],
        },
        {
          key: "gear",
          label: "Gear and hire",
          holds: [{ screen: "shop/gear" }],
          words: ["lockers", "borrow", "lend"],
        },
        {
          key: "suppliers",
          label: "Suppliers",
          holds: [{ core: "organisations", label: "Suppliers" }],
          words: ["organisations"],
        },
      ],
    },
    {
      key: "money",
      label: "Money",
      icon: "banknote",
      line: true,
      settings: { group: "payments", label: "Money settings" },
      pages: [
        {
          key: "overdue",
          label: "Overdue",
          views: true,
          all: {
            label: "Owed",
            columns: [
              { key: "name", label: "Member" },
              { key: "owes", label: "Owes" },
              { key: "why", label: "Why" },
              { key: "date", label: "Date" },
            ],
            oldest: true,
          },
          // Everyone who owes, for whatever: each list on its own is found by search.
          holds: [
            {
              core: "owing",
              shown: "search",
              row: {
                kind: "Payment",
                cells: { owes: "#amount", why: "#about", date: "#when" },
              },
            },
            { screen: "memberships/queue" },
            {
              list: "bookings.roombooking",
              view: "roomsToPay",
              shown: "search",
              row: {
                kind: "Room booking",
                name: "person",
                at: "startsAt",
                cells: { owes: "amount", why: "#kind", date: "#when" },
              },
            },
            {
              list: "bookings.appointment",
              view: "appointmentsToPay",
              shown: "search",
              row: {
                kind: "One to one",
                name: "person",
                at: "startsAt",
                cells: { owes: "amount", why: "#kind", date: "#when" },
              },
            },
          ],
          words: [
            "owes money",
            "to sort",
            "failed payments",
            "debts",
            "memberships",
            "asked to cancel",
          ],
        },
        { key: "payments", label: "Payments", holds: [{ core: "orders" }], words: ["orders"] },
        {
          key: "recurringPayments",
          label: "Recurring payments",
          holds: [{ core: "subscriptions", label: "Recurring payments" }],
          words: ["subscriptions"],
        },
      ],
    },
    {
      key: "team",
      label: "Team",
      icon: "contact",
      settings: { group: "team", label: "Team settings" },
      pages: [
        {
          key: "roster",
          label: "Roster",
          holds: [
            { screen: "rostering/roster", label: "Shifts" },
            { screen: "rostering/home" },
            { screen: "rostering/patterns" },
          ],
          words: ["shifts", "patterns", "who works", "home"],
        },
        // A coach's leave is what leaves one to ones to cover, so covering is a tab beside it.
        {
          key: "timeOff",
          label: "Time off",
          holds: [
            { screen: "rostering/timeOff", label: "Asked and agreed" },
            { screen: "bookings/cover" },
          ],
          words: ["leave", "away", "cover", "stand-in"],
        },
        { key: "pay", label: "Pay", holds: [{ screen: "rostering/pay" }] },
        {
          key: "staff",
          label: "Staff",
          holds: [{ screen: "rostering/qualifications" }, { screen: "rostering/certificates" }],
          words: ["who may do what", "qualifications", "coaches", "certificates"],
        },
        {
          key: "checklists",
          label: "Checklists",
          holds: [
            { screen: "rostering/checklists", label: "All" },
            { screen: "dailychecks/history" },
          ],
          words: ["checklist history"],
        },
        {
          key: "procedures",
          label: "Procedures",
          holds: [
            { list: "knowledge.procedure", label: "All" },
            { screen: "knowledge/readStatus" },
          ],
          words: ["read status"],
        },
      ],
    },
    {
      key: "equipment",
      label: "Equipment",
      icon: "wrench",
      pages: [
        {
          key: "equipmentPage",
          label: "Equipment",
          views: true,
          holds: [
            { list: "equipment.item", label: "Everything" },
            { list: "equipment.fault", view: "openFaults", label: "Faults", count: true },
            {
              list: "equipment.maintenance",
              view: "maintenanceDue",
              label: "Service due",
              count: true,
            },
            { list: "equipment.plan", label: "Service plans" },
          ],
          words: ["faults", "maintenance", "broken"],
        },
      ],
    },
    {
      key: "marketing",
      label: "Marketing",
      icon: "megaphone",
      settings: { group: "website", label: "Website settings" },
      pages: [
        {
          key: "website",
          label: "Website",
          views: true,
          all: {
            label: "Everything",
            columns: [
              { key: "name", label: "Page, post or form" },
              { key: "kind", label: "Kind" },
              { key: "state", label: "State" },
            ],
            add: "Add to website",
          },
          holds: [
            {
              list: "content.post",
              label: "Posts",
              row: { kind: "Post", cells: { kind: "#kind", state: "publishState" } },
            },
            {
              list: "forms.form",
              label: "Forms",
              row: { kind: "Form", cells: { kind: "#kind", state: "publishState" } },
            },
            {
              list: "knowledge.helppage",
              label: "Help pages",
              row: { kind: "Help page", cells: { kind: "#kind", state: "publishState" } },
            },
          ],
          words: ["posts", "help pages", "forms"],
        },
        { key: "campaigns", label: "Campaigns", holds: [{ screen: "pipelines/campaigns" }] },
        {
          key: "tvScreens",
          label: "TV screens",
          holds: [{ screen: "signage/control" }, { screen: "signage/slides" }],
          words: ["screens", "slides", "tvs"],
        },
      ],
    },
    {
      key: "reports",
      label: "Reports",
      icon: "chart-column",
      pages: [
        {
          key: "reportsPage",
          label: "Reports",
          holds: [{ core: "dashboards" }],
          words: ["dashboards"],
        },
      ],
    },
    // Someone's own shifts: in no owner's menu.
    {
      key: "myShifts",
      label: "My shifts",
      icon: "clock",
      line: true,
      pages: [
        {
          key: "shifts",
          label: "Shifts",
          holds: [
            { screen: "rostering/myShifts" },
            { screen: "rostering/offers", label: "On offer" },
            { screen: "rostering/myCalendar" },
          ],
        },
        { key: "myTimeOff", label: "Time off", holds: [{ screen: "rostering/myTimeOff" }] },
        {
          key: "toRead",
          label: "To read",
          holds: [
            { screen: "knowledge/toRead", label: "Unread" },
            { screen: "knowledge/procedures", label: "All procedures" },
          ],
        },
        {
          key: "myCertificates",
          label: "My certificates",
          holds: [{ screen: "rostering/myCertificates" }],
        },
      ],
    },
  ],
  // No line yet for an equipment fault: no page on the web takes one.
  add: [
    { key: "member", label: "Member", icon: "user-plus", create: "person" },
    {
      key: "booking",
      label: "Booking",
      icon: "calendar-plus",
      opens: { screen: "bookings/desk" },
    },
    {
      key: "class",
      label: "Class",
      icon: "calendar-days",
      opens: { list: "bookings.series" },
    },
    {
      key: "program",
      label: "Program",
      icon: "dumbbell",
      opens: { screen: "programs/builder" },
    },
    { key: "sale", label: "Sale", icon: "shopping-bag", opens: { screen: "shop/sell" } },
    { key: "task", label: "Task", icon: "check", create: "task" },
  ],
  roles: {
    admin: {
      areas: [
        "today",
        "inbox",
        "classes",
        "members",
        "programs",
        "shop",
        "money",
        "team",
        "equipment",
        "marketing",
        "reports",
      ],
      bar: ["today", "inbox", "classes", "members"],
      add: ["member", "booking", "class", "sale", "task"],
    },
    // The front desk: staff who are neither an admin nor a coach. What it leaves out they still
    // find by search, when they may open it.
    member: {
      areas: [
        "today",
        "inbox",
        "classes",
        { key: "members", pages: ["everyone", "enquiries", "plans"] },
        { key: "shop", pages: ["sell", "ordersToSend", "items", "stock", "gear"] },
        "equipment",
        "myShifts",
      ],
      bar: ["today", "classes", "members", "inbox"],
      add: ["member", "booking", "sale", "task"],
    },
    // The front desk's areas, with the roster, refunds and reports. Everybody's time off is in Team;
    // their own they find by search, since one name can't stand for both.
    manager: {
      areas: [
        "today",
        "inbox",
        "classes",
        { key: "members", pages: ["everyone", "enquiries", "plans"] },
        { key: "shop", pages: ["sell", "ordersToSend", "items", "stock", "gear"] },
        "money",
        "team",
        "equipment",
        "reports",
        { key: "myShifts", pages: ["shifts", "toRead", "myCertificates"] },
      ],
      bar: ["today", "classes", "members", "team", "inbox"],
      add: ["member", "booking", "class", "sale", "task"],
    },
    staffmember: {
      areas: [
        "today",
        { key: "classes", pages: ["timetable", "oneToOnes", "myPage"] },
        // Of Community, a coach opens Chats alone: every group's, and their own private ones.
        { key: "members", pages: ["everyone", "community"] },
        { key: "programs", pages: ["classPrograms", "clients", "weeklyUpdates", "exercises"] },
        "myShifts",
      ],
      bar: ["today", "classes", "members", "programs", "myShifts"],
      add: ["booking", "program"],
    },
  },
  settings: {
    back: "Back to the gym",
    groups: [
      {
        label: "Your gym",
        items: [
          { setting: "general", label: "Gym details" },
          {
            setting: "openingHours",
            label: "Opening hours",
            words: ["closed", "holiday", "close early"],
          },
          { setting: "locations", label: "Locations", words: ["second gym", "branch", "site"] },
          {
            setting: "gettingIn",
            label: "Getting in",
            words: ["doors", "lock", "access", "card", "fob"],
          },
          { setting: "routineEmail", label: "Messages we send" },
          { setting: "agreements", label: "Agreements" },
          {
            setting: "waivers",
            label: "Waivers and photos",
            words: ["photo consent", "emergency contact", "witness", "accident"],
          },
          {
            setting: "guests",
            label: "Guests",
            words: ["bring a friend", "bring someone", "visitor"],
          },
          {
            setting: "rewards",
            label: "Rewards",
            words: ["referral", "refer a friend", "milestones", "shout-out", "perks"],
          },
          {
            setting: "health",
            label: "Health and waivers",
            words: ["health questions", "doctor's letter", "injury"],
          },
        ],
      },
      {
        label: "By area",
        rest: true,
        items: [
          { group: "classes", label: "Classes" },
          { group: "events", label: "Events" },
          { group: "members", label: "Members" },
          { group: "people", label: "People" },
          { group: "programs", label: "Programs" },
          { group: "online", label: "Courses" },
          { group: "shop", label: "Shop" },
          { group: "payments", label: "Money" },
          { group: "team", label: "Team" },
          { group: "website", label: "Website" },
        ],
      },
      {
        label: "Devices",
        items: [
          { access: "devices", label: "Tablets" },
          { page: { screen: "signage/control" }, label: "TV screens" },
        ],
      },
      {
        label: "System",
        items: [
          { access: "users", label: "Users and roles", words: ["logins", "staff"] },
          {
            platform: "installedFeatures",
            label: "Features",
            words: ["extensions", "packs", "switch on"],
          },
          { platform: "integrations", label: "Connections" },
          { platform: "automations", label: "Automations" },
          { page: { core: "activity" }, label: "Recent activity" },
        ],
      },
    ],
  },
};
