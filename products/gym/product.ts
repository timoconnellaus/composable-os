// The gym product (stage 81, ADR 1002): what a gym or studio runs. Its places are grouped into the
// seven slices of ADR 1080 (stage 86): Gym, Events, Shop, Online, Memberships, Team and Website,
// each in its own file (`slices/<key>.ts`) so the sessions rebuilding slices in parallel never
// edit one file, with People, Payments, Reports and Settings across them all and Today the first
// link. It holds only screens and lists that exist; each slice's step redesigns its own.
import { defineProduct, type MenuPlace, type RoleMenu } from "../src/product.ts";
import messages from "./messages/en.ts";
import { events, eventsPlaces } from "./slices/events.ts";
import { gymPlaces, gym as gymSlice } from "./slices/gym.ts";
import { memberships, membershipsPlaces } from "./slices/memberships.ts";
import { online, onlinePlaces } from "./slices/online.ts";
import { shop, shopPlaces } from "./slices/shop.ts";
import { team, teamPlaces } from "./slices/team.ts";
import { website, websitePlaces } from "./slices/website.ts";

/** Today: where everyone lands, the first link across the top (stage 86 Part B). */
const TODAY: MenuPlace = {
  key: "today",
  label: "Today",
  icon: "sun",
  holds: [
    // Today's page shows today's checklists in it (stage 79 step 8).
    { label: "Today", parts: [{ core: "today" }, { screen: "dailychecks/today" }] },
    { core: "tasks" },
    { core: "approvals", label: "Waiting for you" },
    { screen: "core/desk" },
    // Procedures to read, with all of them under (stage 86 Part J: an item on the coach's Today
    // when Knowledge declares one).
    {
      label: "To read",
      parts: [{ screen: "knowledge/toRead" }, { screen: "knowledge/procedures" }],
    },
  ],
};

/** Across every slice (ADR 1080 decision 2). */
const ACROSS_PLACES: MenuPlace[] = [
  {
    key: "people",
    label: "People",
    icon: "users-round",
    // Everyone is Gym's Members (a member is everyone who trains, the owner's answer 2): People
    // holds what needs sorting, what happened, and the businesses the gym buys from.
    holds: [
      { label: "To review", parts: [{ core: "suggestedContacts" }, { core: "duplicates" }] },
      { core: "activity", label: "Recent activity" },
      { core: "organisations", label: "Suppliers" },
    ],
  },
  {
    key: "payments",
    label: "Payments",
    icon: "credit-card",
    holds: [{ core: "orders" }, { core: "subscriptions", label: "Recurring payments" }],
  },
  { key: "reports", label: "Reports", icon: "chart-column", holds: [{ core: "dashboards" }] },
  { key: "settings", label: "Settings", icon: "settings", holds: [{ core: "settings" }] },
];

const SLICES = [gymSlice, events, shop, online, memberships, team, website];
const ACROSS = ACROSS_PLACES.map((p) => p.key);

/** A coach's own places, in no owner's menu (ADR 1000). */
const COACH_ONLY = ["myShifts"];

/** An owner's menu: every slice, without the coach's own places, and everything across. */
const OWNER: RoleMenu = {
  slices: Object.fromEntries(
    SLICES.map((s) => [s.key, s.places.filter((p) => !COACH_ONLY.includes(p))]),
  ),
  across: ACROSS,
};

export const gym = defineProduct({
  id: "gym",
  label: "Gym",
  // The first client's twelve packs: what is built for it is the gym product (ADR 1002).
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
    "ticketing",
  ],
  // Everyone who trains is a member (the owner's answer 2, 2026-12-02).
  glossary: {
    person: { one: "member", other: "members" },
    class: { one: "class", other: "classes" },
    coach: { one: "coach", other: "coaches" },
    session: { one: "session", other: "sessions" },
    pass: { one: "pass", other: "passes" },
  },
  messages,
  menu: {
    places: [
      TODAY,
      ...gymPlaces,
      ...eventsPlaces,
      ...shopPlaces,
      ...onlinePlaces,
      ...membershipsPlaces,
      ...teamPlaces,
      ...websitePlaces,
      ...ACROSS_PLACES,
    ],
    landing: "today",
    slices: SLICES,
    across: ACROSS,
    menus: {
      admin: OWNER,
      // Staff who are neither admin nor a pack role see the admin's menu, cut down by the gates
      // to what they may open (stage 79, "Decided by this spec").
      member: OWNER,
      viewer: OWNER,
      // A coach works in the gym only, so sees no links (stage 86 Part C).
      coach: { slices: { gym: ["classes", "members", "programs", "myShifts"] }, across: [] },
    },
    // The host's own Today items in a slice's group; the rest are across the business.
    today: { "host.uncovered": "team", "host.checklists": "team" },
    absorbs: { bookings: "classes" },
    leaves: [
      // The bank screen is the way in to exercises, the roster to duty shifts, Patterns to duty
      // series, a person's training to logged sets.
      "programs.exercise",
      "programs.log",
      // The timetable screen is the way in to classes (stage 86 step 2): a week, each with its roll.
      "bookings.class",
      "rostering.shift",
      "rostering.dutyseries",
      // Logs (U31): on their parent and the person, never a tab.
      "bookings.booking",
      "ticketing.ticket",
      // A pass a member holds; the memberships in trouble are Memberships' home queue.
      "memberships.pass",
      "courses.enrolment",
      "courses.progress",
      "programs.assignment",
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
});
