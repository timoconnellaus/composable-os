// Dummy invoices for the Invoicing previews: a business and customers that do not exist.
import type { InvoiceRow, InvoiceSheet } from "@composable-os/pack-invoicing/client";

const row = (
  over: Partial<InvoiceRow> & Pick<InvoiceRow, "id" | "billTo" | "total">,
): InvoiceRow => ({
  number: null,
  state: "draft",
  kind: "standard",
  currency: "AUD",
  issuedOn: null,
  dueOn: null,
  createdAt: "2026-12-08T01:00:00.000Z",
  ...over,
});

export const toSend: InvoiceRow[] = [
  row({ id: "inv_1", billTo: "Corner Bakehouse", total: 443300, kind: "final" }),
  row({ id: "inv_2", billTo: "Tom Nair", total: 41250 }),
  row({ id: "inv_3", billTo: "Wendy Liu", total: 19800 }),
];

export const unpaid: InvoiceRow[] = [
  row({
    id: "inv_4",
    number: "INV-1036",
    billTo: "Harbour Dental",
    total: 96800,
    state: "sent",
    issuedOn: "2026-11-17",
    dueOn: "2026-11-24",
  }),
  row({
    id: "inv_5",
    number: "INV-1040",
    billTo: "Marcus Bell",
    total: 250250,
    state: "part_paid",
    kind: "final",
    issuedOn: "2026-12-04",
    dueOn: "2026-12-18",
  }),
];

export const draft: InvoiceSheet = {
  id: "inv_1",
  version: 4,
  state: "draft",
  kind: "final",
  number: null,
  currency: "AUD",
  from: {
    name: "Marsh Plumbing & Gas",
    lines: ["ABN 51 824 753 556", "Unit 4, 14 Sydenham Road", "Marrickville NSW 2204"],
  },
  billTo: { name: "Corner Bakehouse", address: null, taxNumber: null, email: null },
  siteAddress: "301 King Street\nNewtown",
  title: "Grease trap and waste line replaced",
  notes: null,
  lines: [
    {
      id: "inl_1",
      description: "1,000 L grease trap, supplied",
      quantity: 1,
      unit: null,
      unitPrice: 215000,
      amount: 215000,
      deduction: false,
    },
    {
      id: "inl_2",
      description: "Old trap removed and taken away",
      quantity: 1,
      unit: null,
      unitPrice: 32000,
      amount: 32000,
      deduction: false,
    },
    {
      id: "inl_3",
      description: "Labour, plumber and apprentice",
      quantity: 8,
      unit: "hours",
      unitPrice: 15000,
      amount: 120000,
      deduction: false,
    },
    {
      id: "inl_4",
      description: "Waste line, 50 mm PVC",
      quantity: 8,
      unit: "m",
      unitPrice: 4500,
      amount: 36000,
      deduction: false,
    },
  ],
  amountsIncludeTax: false,
  netTotal: 403000,
  tax: [{ label: "GST 10%", amount: 40300 }],
  total: 443300,
  issuedOn: null,
  dueOn: "2026-12-15",
  createdAt: "2026-12-08T01:00:00.000Z",
  allowPartPayments: false,
  money: null,
  bank: [{ label: "Bank transfer", value: "BSB 062 000, account 1234 5678" }],
};

export const owed: InvoiceSheet = {
  ...draft,
  id: "inv_4",
  version: 7,
  state: "sent",
  kind: "standard",
  number: "INV-1036",
  billTo: {
    name: "Harbour Dental",
    address: "12 Wharf Road\nBalmain NSW 2041",
    taxNumber: null,
    email: "accounts@harbourdental.example",
  },
  siteAddress: null,
  title: "Hot water unit serviced",
  lines: [
    {
      id: "inl_9",
      description: "Hot water unit serviced, valves replaced",
      quantity: 1,
      unit: null,
      unitPrice: 88000,
      amount: 88000,
      deduction: false,
    },
  ],
  netTotal: 88000,
  tax: [{ label: "GST 10%", amount: 8800 }],
  total: 96800,
  issuedOn: "2026-11-17",
  dueOn: "2026-11-24",
  money: { paid: 0, credited: 0, balance: 96800 },
};
