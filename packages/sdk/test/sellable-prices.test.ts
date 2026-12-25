// `sellable.recurring.prices` and `payDay` (stage 151, ADRs 2110 and 2112): a plan's prices are
// records of another object, and one payment day is the extension's settings.
import { describe, expect, it } from "vitest";
import { validateManifest } from "../src/index.ts";

const select = (values: string[], more: Record<string, unknown> = {}) => ({
  type: "select",
  label: "One of",
  options: values.map((value) => ({ value, label: value })),
  ...more,
});

const PAY_DAY = {
  payDay: select(["joined", "shared"]),
  payWeekday: select(["1", "2", "3", "4", "5", "6", "7"]),
  payDate: { type: "number", label: "Date", min: 1, max: 28 },
  payFirst: select(["days", "full"]),
};
const NAMES = { day: "payDay", weekday: "payWeekday", date: "payDate", first: "payFirst" };

interface Changes {
  price?: Record<string, unknown>;
  public?: Record<string, unknown> | null;
  prices?: Record<string, unknown>;
  settings?: Record<string, unknown>;
  plan?: Record<string, unknown>;
}

function gym(change: Changes = {}) {
  return {
    id: "gym",
    version: "1.0.0",
    contractVersion: 1,
    permissions: {},
    settings: { ...PAY_DAY, ...change.settings },
    objects: {
      plan: {
        label: "Plan",
        plural: "Plans",
        titleField: "title",
        fields: {
          title: { type: "text", label: "Title", required: true },
          price: { type: "currency", label: "Price", currency: "AUD" },
          status: select(["draft", "on_sale"]),
          ...PAY_DAY,
          ...change.plan,
        },
        public: { read: ["title"], when: { field: "status", in: ["on_sale"] } },
        sellable: {
          price: "price",
          recurring: {
            interval: "month",
            prices: {
              object: "price",
              plan: "plan",
              amount: "amount",
              unit: "unit",
              count: "count",
              lengthUnit: "lengthUnit",
              length: "length",
              next: "next",
              shown: "shown",
              order: "position",
              saleWindow: { from: "saleFrom", until: "saleTo" },
              ...change.prices,
            },
            payDay: { settings: NAMES, plan: NAMES },
          },
        },
      },
      price: {
        label: "Price",
        plural: "Prices",
        titleField: "title",
        fields: {
          title: { type: "text", label: "Title" },
          plan: { type: "relation", label: "Plan", to: "gym.plan", required: true },
          amount: { type: "currency", label: "Amount", currency: "AUD", required: true },
          unit: select(["week", "month", "year", "once"], { required: true }),
          count: { type: "number", label: "Every" },
          lengthUnit: select(["none", "weeks", "months", "payments"]),
          length: { type: "number", label: "Length" },
          next: { type: "relation", label: "Then", to: "gym.price" },
          shown: select(["shown", "hidden"]),
          position: { type: "number", label: "Order" },
          saleFrom: { type: "date", label: "From" },
          saleTo: { type: "date", label: "To" },
          ...change.price,
        },
        ...(change.public === null
          ? {}
          : {
              public: change.public ?? {
                read: ["amount"],
                when: [{ field: "shown", in: ["shown"] }, { via: "plan" }],
              },
            }),
      },
    },
  };
}

const issues = (change?: Changes) => validateManifest(gym(change)).issues.map((i) => i.message);

describe("sellable.recurring.prices", () => {
  it("accepts a price object with every field, and one with only what a price needs", () => {
    expect(issues()).toEqual([]);
    expect(
      issues({
        public: null,
        prices: { next: undefined, shown: undefined, order: undefined, saleWindow: undefined },
      }),
    ).toEqual([]);
  });

  it("refuses another object, or a field that is not the kind it needs", () => {
    expect(issues({ prices: { object: "plan" } })[0]).toMatch(
      /another of this extension's objects/,
    );
    expect(issues({ price: { unit: select(["week", "month"], { required: true }) } })[0]).toMatch(
      /offering week, month, year, once/,
    );
    expect(issues({ price: { lengthUnit: select(["none", "days"]) } })[0]).toMatch(
      /offering none, weeks, months, payments/,
    );
    expect(
      issues({ price: { plan: { type: "relation", label: "Plan", to: "gym.plan" } } })[0],
    ).toMatch(/required relation/);
    expect(
      issues({
        price: { amount: { type: "currency", label: "A", currency: "USD", required: true } },
      }),
    ).toEqual([`"amount" must be in the currency plan's price is in`]);
    expect(issues({ price: { saleTo: { type: "text", label: "To" } } })[0]).toMatch(/date/);
  });

  it("refuses a hidden price the public would read", () => {
    expect(issues({ public: { read: ["amount"], when: { via: "plan" } } })).toEqual([
      'price is public only while "shown" is shown: a price hidden from customers is staff\'s to sell',
    ]);
  });
});

describe("sellable.recurring.payDay", () => {
  it("refuses a date a month may not have, and days that are not days", () => {
    expect(
      issues({ settings: { payDate: { type: "number", label: "Date", min: 1, max: 31 } } })[0],
    ).toMatch(/from 1 to at most 28/);
    expect(issues({ plan: { payWeekday: select(["mon"]) } })[0]).toMatch(/offering 1, 2, 3/);
  });
});
