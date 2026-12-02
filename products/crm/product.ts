// The CRM product (stage 81, ADR 1002; its menu stage 79's, ADR 1000): one slice, Sales (stage 86
// Part J), so it shows no links across the top: Today is the first link, then Inbox,
// Organisations, Leads and Deals, then Sales settings, with People, Payments, Reports and
// Settings across. The machinery (Assistant, Automations, Trash and System status) is in no menu.
// Organisations stays a place: in a CRM the companies are what people go to find.
import { defineProduct, type RoleMenu } from "../src/product.ts";
import messages from "./messages/en.ts";

const ALL: RoleMenu = { slices: ["sales"], across: ["people", "payments", "reports", "settings"] };

export const crm = defineProduct({
  id: "crm",
  label: "CRM",
  // Lifecycle offers no screen or list: it adds stages to a person.
  packs: ["deals", "leads", "lifecycle"],
  // A CRM's people are its clients, where the gym's are members (ADR 1080 decision 5).
  glossary: { person: { one: "client", other: "clients" } },
  messages,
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
        key: "organisations",
        label: "Organisations",
        icon: "building-2",
        holds: [{ core: "organisations" }],
      },
      { key: "leads", label: "Leads", icon: "user-plus", holds: [{ list: "leads.lead" }] },
      { key: "deals", label: "Deals", icon: "handshake", holds: [{ list: "deals.deal" }] },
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
        key: "payments",
        label: "Payments",
        icon: "credit-card",
        holds: [{ core: "orders" }, { core: "subscriptions" }],
      },
      { key: "reports", label: "Reports", icon: "chart-column", holds: [{ core: "dashboards" }] },
      { key: "settings", label: "Settings", icon: "settings", holds: [{ core: "settings" }] },
    ],
    landing: "today",
    slices: [
      {
        key: "sales",
        label: "slice.sales",
        icon: "handshake",
        places: ["inbox", "organisations", "leads", "deals"],
        settings: { packs: ["deals", "leads"], lists: ["deals.pipeline", "deals.stage"] },
      },
    ],
    across: ["people", "payments", "reports", "settings"],
    menus: { admin: ALL, member: ALL, viewer: ALL },
    // A pack suggesting the old Sales place lands among the leads and deals.
    absorbs: { sales: "deals" },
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
