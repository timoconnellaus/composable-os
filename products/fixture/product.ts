// The fixture product (stage 92 Part D, ADR 1180): what the platform's own tests, local
// development and the e2e suite run, in place of a product a business buys. It is not sold and
// never deployed. Each part of it is something a real product relies on, so a platform change that
// breaks a product breaks the fixture first:
//   - packs with pack roles and record tabs: Deals, Leads and Lifecycle (a CRM's), Jobs (its crew),
//     Bookings (its coach) and Memberships;
//   - a menu with places, tabs, a tab of several parts, Settings by place, and a pack role's own
//     menu (Bookings' coach, `staffmember`);
//   - slices (stage 86, ADR 1080): Sales, Jobs, Bookings and Members, and the rest
//     across every slice;
//   - the one side menu (ADR 2700, side-menu.ts);
//   - a retired pack (Offers): updated where a business has it, installed for none anew;
//   - setup with every kind of entry and reference, and an upgrade entry (setup.ts);
//   - a small demo (demo/) and a scenario across two packs (scenarios/).
// Its history is `fixture` in products/released.json. Tests that need a second product define a
// variant of it in the test, with an id `fixture-<name>` (`fixture-b` for the two-client tests).
import { defineProduct } from "../src/product.ts";
import { setup } from "./setup.ts";
import { sideMenu } from "./side-menu.ts";

/** Every place an admin sees, in order. */
const ALL = [
  "today",
  "inbox",
  "people",
  "organisations",
  "sales",
  "jobs",
  "bookings",
  "members",
  "payments",
  "reports",
  "settings",
];

export const fixture = defineProduct({
  id: "fixture",
  label: "Fixture",
  packs: ["bookings", "deals", "jobs", "leads", "lifecycle", "memberships"],
  // A pack it once listed: every business that has it keeps it updated (stage 81 step 4).
  retired: ["offers"],
  menu: {
    places: [
      {
        key: "today",
        label: "Today",
        icon: "sun",
        holds: [
          { core: "today" },
          { core: "tasks" },
          { core: "approvals", label: "Waiting for you" },
        ],
      },
      { key: "inbox", label: "Inbox", icon: "inbox", holds: [{ core: "inbox" }] },
      {
        key: "people",
        label: "People",
        icon: "users",
        holds: [
          { core: "people" },
          { label: "To review", parts: [{ core: "suggestedContacts" }, { core: "duplicates" }] },
          { core: "activity", label: "Recent activity" },
        ],
      },
      {
        key: "organisations",
        label: "Organisations",
        icon: "building-2",
        holds: [{ core: "organisations" }],
      },
      {
        key: "sales",
        label: "Sales",
        icon: "handshake",
        holds: [{ list: "leads.lead" }, { list: "deals.deal" }],
      },
      {
        key: "jobs",
        label: "Jobs",
        icon: "wrench",
        holds: [
          { screen: "jobs/schedule" },
          { screen: "jobs/workOrders" },
          { screen: "jobs/texts" },
          { screen: "jobs/savedMessages" },
          { list: "jobs.job" },
          { list: "jobs.visit" },
          { list: "jobs.site" },
        ],
      },
      {
        key: "bookings",
        label: "Bookings",
        icon: "calendar-days",
        holds: [
          { screen: "bookings/timetable" },
          { screen: "bookings/classList" },
          { screen: "bookings/desk", label: "Book someone in" },
          { list: "bookings.appointment" },
          { screen: "bookings/cover" },
          { list: "bookings.booking" },
          { list: "bookings.series", label: "Weekly classes" },
        ],
      },
      {
        key: "members",
        label: "Members",
        icon: "contact",
        holds: [
          { screen: "memberships/queue" },
          { screen: "memberships/plans" },
          { list: "memberships.membership" },
          { list: "memberships.pass" },
        ],
      },
      {
        key: "payments",
        label: "Payments",
        icon: "credit-card",
        holds: [{ core: "orders" }, { core: "subscriptions" }, { core: "owing" }],
      },
      { key: "reports", label: "Reports", icon: "chart-column", holds: [{ core: "dashboards" }] },
      { key: "settings", label: "Settings", icon: "settings", holds: [{ core: "settings" }] },
    ],
    menus: {
      admin: ALL,
      member: ALL,
      viewer: ALL,
      // Bookings' coach: a menu of its own (ADR 1000), of one slice.
      staffmember: ["today", "people", "bookings"],
    },
    landing: "today",
    slices: [
      { key: "sales", label: "Sales", icon: "handshake", places: ["sales"] },
      { key: "jobs", label: "Jobs", icon: "wrench", places: ["jobs"] },
      {
        key: "bookings",
        label: "Bookings",
        icon: "calendar-days",
        places: ["bookings"],
        settingsLabel: "Booking settings",
      },
      {
        key: "members",
        label: "Members",
        icon: "contact",
        places: ["members"],
        settingsLabel: "Member settings",
      },
    ],
    across: ["inbox", "people", "organisations", "payments", "reports", "settings"],
    sideMenu,
    settings: {
      sales: { packs: ["deals", "leads"], lists: ["deals.pipeline", "deals.stage"] },
      jobs: {
        packs: ["jobs"],
        lists: [
          "jobs.pipeline",
          "jobs.stage",
          "jobs.visittype",
          "jobs.rate",
          "jobs.price",
          "jobs.crewteam",
          "jobs.crewmember",
        ],
      },
      bookings: {
        packs: ["bookings"],
        lists: [
          "bookings.stream",
          "bookings.label",
          "bookings.classtype",
          "bookings.room",
          "bookings.staffmember",
          "bookings.closure",
          "bookings.term",
          "bookings.service",
        ],
        screens: ["bookings/bringSetup"],
      },
      members: {
        packs: ["memberships"],
        lists: ["memberships.passtype", "memberships.pausereason"],
      },
    },
    // A contact's page opens on its timeline; each pack's tab after.
    // The timetable screen is the way in to classes (stage 96 step 7).
    leaves: [
      "bookings.class",
      "bookings.repeat",
      "bookings.classcoach",
      "bookings.stopped",
      "bookings.ask",
      "bookings.makeup",
      "bookings/oneToOnes",
      "bookings/oneToOneSetup",
      "bookings/myPage",
      "bookings/roomDay",
      "bookings/roomSetup",
      "bookings/toSort",
      "bookings.roombooking",
      "memberships.plan",
    ],
    recordTabs: {
      person: [
        { key: "messages", label: "Timeline" },
        { key: "overview", label: "Overview" },
        { key: "sales", label: "Sales" },
        { key: "jobs", label: "Jobs" },
        { key: "bookings", label: "Bookings" },
        { key: "payments", label: "Payments" },
        { key: "paperwork", label: "Paperwork" },
      ],
      organisation: [
        { key: "messages", label: "Timeline" },
        { key: "overview", label: "Overview" },
        { key: "sales", label: "Sales" },
        { key: "jobs", label: "Jobs" },
        { key: "people", label: "People" },
        { key: "history", label: "History" },
      ],
    },
  },
  setup,
});
