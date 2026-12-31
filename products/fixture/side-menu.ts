// The fixture's side menu (ADR 2700), for the platform's own tests. It has one
// of each thing a side menu may have: an area of one page and areas of several, a page of several
// tabs, a page with views and one list of several things, a tab of two parts, a line, an area's
// settings link, old names, a role given some of an area's pages, a role given less than it may
// open, and a role it does not name (Jobs' crew).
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
            { core: "today" },
            { core: "tasks" },
            { core: "approvals", label: "Waiting for you" },
          ],
        },
      ],
    },
    {
      key: "inbox",
      label: "Inbox",
      icon: "inbox",
      pages: [{ key: "inboxPage", label: "Inbox", holds: [{ core: "inbox" }], words: ["email"] }],
    },
    {
      key: "bookings",
      label: "Bookings",
      icon: "calendar-days",
      settings: { group: "bookings", label: "Booking settings" },
      pages: [
        {
          key: "timetable",
          label: "Timetable",
          holds: [
            { screen: "bookings/timetable", label: "Calendar" },
            { screen: "bookings/classList" },
            { screen: "bookings/desk", label: "Book someone in" },
            { screen: "bookings/cover" },
          ],
          words: ["calendar"],
        },
        {
          key: "allBookings",
          label: "All bookings",
          views: true,
          all: {
            label: "Everything",
            columns: [
              { key: "name", label: "Booking or class" },
              { key: "kind", label: "Kind" },
              { key: "state", label: "State" },
            ],
            add: "Add",
          },
          holds: [
            {
              list: "bookings.series",
              label: "Weekly classes",
              row: { kind: "Weekly class", cells: { kind: "#kind", state: "state" } },
            },
            {
              list: "bookings.booking",
              label: "Class bookings",
              row: { kind: "Class booking", cells: { kind: "#kind", state: "state" } },
            },
            {
              list: "bookings.appointment",
              view: "appointmentsToPay",
              label: "Appointments to pay",
              count: true,
            },
            {
              list: "bookings.appointment",
              shown: "any",
              row: { kind: "Appointment", cells: { kind: "#kind", state: "state" } },
            },
          ],
          words: ["appointments", "weekly classes"],
        },
      ],
    },
    {
      key: "customers",
      label: "Customers",
      icon: "users",
      settings: { group: "members", label: "Member settings" },
      pages: [
        {
          key: "everyone",
          label: "Everyone",
          holds: [
            { core: "people", label: "All" },
            { label: "To review", parts: [{ core: "suggestedContacts" }, { core: "duplicates" }] },
          ],
          words: ["people", "contacts"],
        },
        { key: "organisations", label: "Organisations", holds: [{ core: "organisations" }] },
        {
          key: "memberships",
          label: "Memberships",
          holds: [
            { list: "memberships.membership", label: "All" },
            { list: "memberships.pass" },
            { screen: "memberships/plans" },
          ],
          words: ["passes"],
        },
      ],
    },
    {
      key: "sales",
      label: "Sales",
      icon: "handshake",
      settings: { group: "sales", label: "Sales settings" },
      pages: [
        { key: "leads", label: "Leads", holds: [{ list: "leads.lead" }] },
        { key: "deals", label: "Deals", holds: [{ list: "deals.deal" }] },
      ],
    },
    {
      key: "jobs",
      label: "Jobs",
      icon: "wrench",
      settings: { group: "jobs", label: "Job settings" },
      pages: [
        { key: "schedule", label: "Schedule", holds: [{ screen: "jobs/schedule" }] },
        {
          key: "allJobs",
          label: "All jobs",
          holds: [{ list: "jobs.job" }, { list: "jobs.visit" }],
        },
        { key: "workOrders", label: "Work orders", holds: [{ screen: "jobs/workOrders" }] },
        { key: "sites", label: "Sites", holds: [{ list: "jobs.site" }] },
        {
          key: "texts",
          label: "Texts",
          holds: [{ screen: "jobs/texts", label: "Chats" }, { screen: "jobs/savedMessages" }],
          words: ["messages"],
        },
      ],
    },
    {
      key: "money",
      label: "Money",
      icon: "banknote",
      line: true,
      pages: [
        {
          key: "overdue",
          label: "Overdue",
          views: true,
          all: {
            label: "Owed",
            columns: [
              { key: "name", label: "Customer" },
              { key: "owes", label: "Owes" },
              { key: "why", label: "Why" },
              { key: "date", label: "Date" },
            ],
            oldest: true,
          },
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
          ],
          words: ["owes money", "memberships"],
        },
        { key: "payments", label: "Payments", holds: [{ core: "orders" }] },
        { key: "recurring", label: "Recurring payments", holds: [{ core: "subscriptions" }] },
      ],
    },
    {
      key: "reports",
      label: "Reports",
      icon: "chart-column",
      pages: [{ key: "reportsPage", label: "Reports", holds: [{ core: "dashboards" }] }],
    },
  ],
  add: [
    { key: "customer", label: "Customer", icon: "user-plus", create: "person" },
    {
      key: "booking",
      label: "Booking",
      icon: "calendar-plus",
      opens: { screen: "bookings/desk" },
    },
    { key: "lead", label: "Lead", icon: "handshake", opens: { list: "leads.lead" } },
    { key: "task", label: "Task", icon: "check", create: "task" },
  ],
  roles: {
    admin: {
      areas: ["today", "inbox", "bookings", "customers", "sales", "jobs", "money", "reports"],
      bar: ["today", "inbox", "bookings", "customers"],
      add: ["customer", "booking", "lead", "task"],
    },
    // Given less than it may open: the rest is found by search.
    member: {
      areas: [
        "today",
        "inbox",
        "bookings",
        { key: "customers", pages: ["everyone", "memberships"] },
        "jobs",
      ],
      bar: ["today", "bookings", "customers", "inbox"],
      add: ["customer", "booking", "task"],
    },
    staffmember: {
      areas: ["today", "bookings", { key: "customers", pages: ["everyone"] }],
      bar: ["today", "bookings", "customers"],
      // A coach has no form of a customer (it opens none of the app's own forms).
      add: ["customer", "booking"],
    },
  },
  settings: {
    back: "Back to work",
    groups: [
      {
        label: "Your business",
        items: [
          { setting: "general", label: "Business details" },
          { setting: "openingHours", label: "Opening hours", words: ["closed", "holiday"] },
        ],
      },
      {
        label: "By area",
        rest: true,
        items: [
          { group: "bookings", label: "Bookings" },
          { group: "members", label: "Members" },
        ],
      },
      {
        label: "System",
        items: [
          { access: "users", label: "Users and roles", words: ["logins"] },
          { platform: "installedFeatures", label: "Features", words: ["extensions"] },
          { platform: "integrations", label: "Connections" },
          { page: { core: "activity" }, label: "Recent activity" },
        ],
      },
    ],
  },
};
