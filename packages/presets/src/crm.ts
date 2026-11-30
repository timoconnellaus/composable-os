// The CRM preset (stage 79, ADR 1000): the CRM's menu as it was, without the machinery
// (Assistant, Automations, Trash and System status are in no menu) and with lists inside their
// place. Organisations stays a place: in a CRM the companies are what people go to find.
import { definePreset } from "./preset.ts";

const ALL = [
  "today",
  "inbox",
  "people",
  "organisations",
  "sales",
  "payments",
  "reports",
  "settings",
];

export const crm = definePreset({
  id: "crm",
  label: "CRM",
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
      key: "payments",
      label: "Payments",
      icon: "credit-card",
      holds: [{ core: "orders" }, { core: "subscriptions" }],
    },
    { key: "reports", label: "Reports", icon: "chart-column", holds: [{ core: "dashboards" }] },
    { key: "settings", label: "Settings", icon: "settings", holds: [{ core: "settings" }] },
  ],
  menus: { admin: ALL, member: ALL, viewer: ALL },
  settings: {
    sales: { packs: ["deals", "leads"], lists: ["deals.pipeline", "deals.stage"] },
  },
  // `products/crm`'s packs. Lifecycle offers no screen or list: it adds stages to a person.
  covers: ["deals", "leads", "lifecycle"],
  // A contact's and a company's page: what needs doing, what we are selling them, and the
  // timeline a CRM is read by.
  recordTabs: {
    person: [
      { key: "overview", label: "Overview" },
      { key: "sales", label: "Sales" },
      { key: "messages", label: "Timeline" },
      { key: "payments", label: "Payments" },
      { key: "paperwork", label: "Paperwork" },
    ],
    organisation: [
      { key: "overview", label: "Overview" },
      { key: "sales", label: "Sales" },
      { key: "people", label: "People" },
      { key: "messages", label: "Timeline" },
      { key: "history", label: "History" },
    ],
  },
});
