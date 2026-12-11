// The gym product (stage 81, ADR 1002): what a gym or studio runs. Its menu is the one the owner
// agreed on 2026-11-30 (stage 79, ADR 1000's table, the spec's answers and the mockups in
// `.kim/mockups/`). It holds
// only screens and lists that exist; a tab the mockups drew with nothing behind it yet (Overdue in
// Payments, Mine and Unassigned in Inbox, Reports' own pages) is stage 80's.
import { defineProduct } from "../src/product.ts";
import { setup } from "./setup.ts";

/** An owner's places, in order: the admin's menu. */
const OWNER = [
  "today",
  "classes",
  "members",
  "programs",
  "courses",
  "events",
  "shop",
  "inbox",
  "payments",
  "team",
  "equipment",
  "screens",
  "website",
  "reports",
  "settings",
];

export const gym = defineProduct({
  id: "gym",
  label: "Gym",
  // Its staff app's theme, web and phone (design/README.md, A product's theme): the navy frame,
  // the lime main action, round buttons and the bold capital headings.
  theme: "Gym",
  // The first client's packs: what is built for it is the gym product (ADR 1002). Signage (stage
  // 83 step 5) is its screens on the wall.
  packs: [
    "bookings",
    "content",
    "courses",
    "dailychecks",
    "equipment",
    "forms",
    "knowledge",
    "memberships",
    "programs",
    "rostering",
    "shop",
    "signage",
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
          { screen: "core/desk" },
        ],
      },
      {
        key: "classes",
        label: "Classes",
        icon: "calendar-days",
        holds: [
          { screen: "bookings/timetable" },
          { screen: "bookings/classList" },
          { screen: "bookings/desk", label: "Book someone in" },
          { list: "bookings.appointment" },
          { list: "bookings.booking" },
          { list: "bookings.series", label: "Weekly classes" },
        ],
      },
      {
        key: "members",
        label: "Members",
        icon: "users",
        holds: [
          { core: "people", label: "Everyone" },
          { screen: "memberships/queue" },
          { list: "memberships.membership" },
          { list: "memberships.pass" },
          { label: "To review", parts: [{ core: "suggestedContacts" }, { core: "duplicates" }] },
          { core: "activity", label: "Recent activity" },
        ],
      },
      {
        key: "programs",
        label: "Programs",
        icon: "dumbbell",
        holds: [
          { list: "programs.program" },
          { screen: "programs/bank" },
          { list: "programs.assignment", label: "Who has what" },
          { screen: "programs/builder" },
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
          { list: "shop.shipment", view: "toPack", label: "To send" },
          { list: "shop.item" },
          { list: "shop.variant", view: "stock", label: "Stock" },
          { core: "organisations", label: "Suppliers" },
        ],
      },
      { key: "inbox", label: "Inbox", icon: "inbox", holds: [{ core: "inbox" }] },
      {
        key: "payments",
        label: "Payments",
        icon: "credit-card",
        holds: [{ core: "orders" }, { core: "subscriptions", label: "Recurring payments" }],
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
          { screen: "rostering/pay" },
          { list: "knowledge.procedure" },
          { screen: "rostering/patterns" },
          { screen: "rostering/qualifications" },
          { screen: "rostering/checklists" },
          { screen: "knowledge/readStatus" },
          { screen: "dailychecks/history" },
        ],
      },
      {
        key: "equipment",
        label: "Equipment",
        icon: "wrench",
        holds: [{ list: "equipment.item", label: "Equipment" }, { list: "equipment.fault" }],
      },
      // The TVs on the wall (stage 83 step 5): what each shows, and the slides they turn through.
      {
        key: "screens",
        label: "Screens",
        icon: "monitor",
        holds: [{ screen: "signage/control" }, { screen: "signage/slides" }],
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
      { key: "reports", label: "Reports", icon: "chart-column", holds: [{ core: "dashboards" }] },
      { key: "settings", label: "Settings", icon: "settings", holds: [{ core: "settings" }] },
      // A coach's own places (ADR 1000): in no owner's menu.
      {
        key: "myShifts",
        label: "My shifts",
        icon: "calendar-clock",
        holds: [
          { screen: "rostering/myShifts" },
          { screen: "rostering/offers", label: "On offer" },
          { screen: "rostering/myTimeOff" },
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
    ],
    menus: {
      admin: OWNER,
      // Staff who are neither admin nor a pack role see the admin's menu, cut down by the gates
      // to what they may open (the spec, "Decided by this spec").
      member: OWNER,
      viewer: OWNER,
      staffmember: ["today", "classes", "members", "programs", "myShifts", "toRead"],
    },
    absorbs: { bookings: "classes", people: "members" },
    settings: {
      classes: {
        packs: ["bookings"],
        lists: [
          "bookings.classtype",
          "bookings.room",
          "bookings.staffmember",
          "bookings.closure",
          "bookings.service",
        ],
      },
      members: { packs: ["memberships"], lists: ["memberships.plan", "memberships.passtype"] },
      courses: { lists: ["courses.plan", "courses.theme", "courses.progress"] },
      events: { packs: ["ticketing"], lists: ["ticketing.tickettype"] },
      shop: { packs: ["shop"], lists: ["shop.delivery"] },
      team: { packs: ["rostering"], lists: ["rostering.duty", "knowledge.section"] },
      website: { packs: ["forms"], lists: ["content.category", "knowledge.helptopic"] },
    },
    leaves: [
      // The bank screen is the way in to exercises, the roster to duty shifts, Patterns to duty
      // series, a person's training to logged sets, the timetable to classes.
      "programs.exercise",
      "programs.log",
      "rostering.shift",
      "rostering.dutyseries",
      "bookings.class",
      // Team settings is the trades' page for Rostering's settings and duties; a gym sets them on
      // Settings, under Team.
      "rostering/settings",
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
  // The set-up records every gym starts with (stage 91): its demo files under them.
  setup,
});
