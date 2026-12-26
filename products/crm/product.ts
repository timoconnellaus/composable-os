// The CRM product (stage 81, ADR 1002; its menu stage 79's, ADR 1000): the CRM's menu as it was,
// without the machinery (Assistant, Automations, Trash and System status are in no menu) and with
// lists inside their place. Organisations stays a place: in a CRM the companies are what people go to find.
import { defineProduct } from "../src/product.ts";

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

export const crm = defineProduct({
  id: "crm",
  label: "CRM",
  // Lifecycle offers no screen or list: it adds stages to a person.
  packs: ["deals", "leads", "lifecycle"],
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
        key: "payments",
        label: "Payments",
        icon: "credit-card",
        holds: [{ core: "orders" }, { core: "subscriptions" }, { core: "owing" }],
      },
      { key: "reports", label: "Reports", icon: "chart-column", holds: [{ core: "dashboards" }] },
      { key: "settings", label: "Settings", icon: "settings", holds: [{ core: "settings" }] },
    ],
    menus: { admin: ALL, member: ALL, viewer: ALL },
    settings: {
      sales: { packs: ["deals", "leads"], lists: ["deals.pipeline", "deals.stage"] },
    },
    // A contact's and a company's page opens on its timeline, what a CRM is read by (U26: the
    // first tab answers what people most often open it for); then what needs doing, what we are
    // selling them, and the rest.
    recordTabs: {
      person: [
        { key: "messages", label: "Timeline" },
        { key: "overview", label: "Overview" },
        { key: "sales", label: "Sales" },
        { key: "payments", label: "Payments" },
        { key: "paperwork", label: "Paperwork" },
      ],
      organisation: [
        { key: "messages", label: "Timeline" },
        { key: "overview", label: "Overview" },
        { key: "sales", label: "Sales" },
        { key: "people", label: "People" },
        { key: "history", label: "History" },
      ],
    },
  },
});
