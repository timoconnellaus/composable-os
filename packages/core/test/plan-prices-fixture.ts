// The fixture extension of the plan prices tests (stage 151): a plan with prices of their own
// records, one payment day for everybody, and the membership a plan grants.
import type { ExtensionManifest } from "@composable-os/sdk";
import {
  AGES,
  ageFields,
  LEAVING_EARLY,
  LEAVING_NOTICE_UNITS,
  WHO_CAN_FIELDS,
  whoFields,
  whoPlansField,
} from "@composable-os/sdk";
import { manifest } from "./extension-helpers.ts";
import { CURRENCY } from "./order-fixtures.ts";

const RUNNING = ["trialing", "active", "past_due", "unpaid", "paused"] as const;
const select = (label: string, values: readonly string[]) => ({
  type: "select" as const,
  label,
  options: values.map((value) => ({ value, label: value })),
});
const PAY_DAY = {
  payDay: select("Payment day", ["joined", "shared"]),
  payWeekday: select("Weekday", ["1", "2", "3", "4", "5", "6", "7"]),
  payDate: { type: "number" as const, label: "Date", min: 1, max: 28 },
  payFirst: select("First payment", ["days", "full"]),
};
const PAY_NAMES = { day: "payDay", weekday: "payWeekday", date: "payDate", first: "payFirst" };

/** The pass, and the offers, of the tests of who can have what (stage 170). */
const offersFixture = (id: string): Partial<ExtensionManifest["objects"]> => ({
  passtype: {
    label: "Pass type",
    plural: "Pass types",
    titleField: "title",
    fields: {
      title: { type: "text", label: "Title", required: true },
      price: { type: "currency", label: "Price", currency: CURRENCY },
      uses: { type: "number", label: "Uses" },
      days: { type: "number", label: "Days" },
      ...whoFields(),
      ...whoPlansField(`${id}.plan`),
    },
    whoCan: WHO_CAN_FIELDS,
    public: { read: ["title", "price"] },
    sellable: {
      price: "price",
      usedIn: "in_person",
      grants: {
        object: "pass",
        set: { person: "order.person", title: "line.title", order: "order", uses: "item.uses" },
        void: "void",
        valid: { from: "from", until: "until", days: "item.days" },
      },
    },
  },
  pass: {
    label: "Pass",
    plural: "Passes",
    titleField: "title",
    fields: {
      title: { type: "text", label: "Title", readOnly: true },
      person: { type: "relation", label: "Member", to: "person", readOnly: true },
      order: { type: "text", label: "Order", readOnly: true },
      uses: { type: "number", label: "Uses", readOnly: true },
      from: { type: "datetime", label: "From", readOnly: true },
      until: { type: "datetime", label: "Until", readOnly: true },
      status: select("Status", ["active", "void"]),
    },
    states: {
      field: "status",
      initial: "active",
      moves: [{ from: "active", to: "void", by: ["host"], final: true }],
    },
    joined: { person: "person", states: ["active"], live: ["active"], until: "until" },
  },
  offer: {
    label: "Offer",
    plural: "Offers",
    titleField: "name",
    fields: {
      name: { type: "text", label: "Name", required: true },
      kind: select("Kind", ["percent", "amount", "price", "free"]),
      percent: { type: "number", label: "Percent" },
      amount: { type: "currency", label: "Amount", currency: CURRENCY },
      automatic: { type: "boolean", label: "By itself" },
      code: { type: "text", label: "Code" },
      on: {
        type: "multiSelect",
        label: "On",
        options: [`${id}.plan`, `${id}.passtype`].map((value) => ({ value, label: value })),
      },
      plans: { type: "relation", label: "Plans", to: `${id}.plan`, many: true },
      payments: { type: "number", label: "First payments" },
      second: { type: "number", label: "Second child" },
      third: { type: "number", label: "Third child" },
      later: { type: "number", label: "Later children" },
      gift: { type: "text", label: "Given at the desk" },
      giftPass: { type: "relation", label: "A pass", to: `${id}.passtype` },
      totalUses: { type: "number", label: "In all" },
      perPerson: { type: "number", label: "Each" },
      state: { ...select("State", ["draft", "active", "ended"]), personApproves: true },
      ...whoFields(),
      ...whoPlansField(`${id}.plan`),
      ...ageFields(),
    },
    states: {
      field: "state",
      initial: "draft",
      moves: [
        { from: "draft", to: "active", by: ["staff"] },
        { from: ["draft", "active"], to: "ended", by: ["staff"], final: true },
      ],
    },
    whoCan: WHO_CAN_FIELDS,
    ages: AGES,
    discount: {
      kind: "kind",
      percent: "percent",
      amount: "amount",
      live: ["active"],
      automatic: "automatic",
      code: "code",
      objects: "on",
      records: ["plans"],
      payments: "payments",
      steps: { second: "second", third: "third", later: "later" },
      gift: "gift",
      giftRecord: "giftPass",
      totalUses: "totalUses",
      perPerson: "perPerson",
    },
  },
});

/**
 * `prices: false`: the plan as it was before, with one price of its own a month. `fees`: joining
 * fees of their own records, on a plan or one of its prices (stage 160). `point`: where the business
 * asks for its documents when a plan is started. `who`: the plan and its prices say who can have
 * them, with offers and passes beside. `leaving`: notice, what
 * leaving a contract costs, a later start and the cooling-off days (stage 161).
 */
export function planPricesFixture(
  id: string,
  {
    prices = true,
    fees = false,
    who = false,
    leaving = false,
    point,
  }: {
    prices?: boolean;
    fees?: boolean;
    who?: boolean;
    leaving?: boolean;
    point?: string;
  } = {},
): ExtensionManifest {
  const forWhom = who ? { whoCan: WHO_CAN_FIELDS } : {};
  const whoCanFields = who ? { ...whoFields(), ...whoPlansField(`${id}.plan`) } : {};
  return manifest(id, {
    ...(prices
      ? {
          settings: {
            ...PAY_DAY,
            ...(leaving
              ? {
                  leavingOn: {
                    type: "boolean" as const,
                    label: "Notice and leaving fees",
                    default: false,
                    personApproves: true,
                  },
                  tellDays: { type: "number" as const, label: "Told before", default: 30, min: 0 },
                  startWithin: {
                    type: "number" as const,
                    label: "Start within",
                    default: 0,
                    min: 0,
                  },
                  coolingOffDays: {
                    type: "number" as const,
                    label: "Cooling off",
                    default: 0,
                    min: 0,
                    max: 90,
                    personApproves: true,
                  },
                }
              : {}),
          },
        }
      : {}),
    objects: {
      plan: {
        label: "Plan",
        plural: "Plans",
        titleField: "title",
        fields: {
          title: { type: "text", label: "Title", required: true },
          price: { type: "currency", label: "Price", currency: CURRENCY },
          uses: { type: "number", label: "Uses" },
          status: select("Status", ["draft", "on_sale", "retired"]),
          ...ageFields(),
          ...(prices ? PAY_DAY : {}),
          ...whoCanFields,
          ...(prices
            ? {
                tooOld: select("When someone is too old for it", ["move", "end", "ask"]),
                tooOldPlan: { type: "relation" as const, label: "Move to", to: `${id}.plan` },
                tooOldPrice: { type: "relation" as const, label: "At", to: `${id}.price` },
              }
            : {}),
          ...(leaving
            ? {
                noticeCount: { type: "number" as const, label: "Notice" },
                noticeUnit: select("Notice in", LEAVING_NOTICE_UNITS),
                leaveEarly: select("Leaving early", LEAVING_EARLY),
                leaveAmount: {
                  type: "currency" as const,
                  label: "Leaving fee",
                  currency: CURRENCY,
                },
                leaveShare: { type: "number" as const, label: "Share of what is left" },
                leaveReasons: { type: "text" as const, label: "Free for" },
              }
            : {}),
        },
        ages: AGES,
        ...forWhom,
        ...(point ? { agreements: { point, label: "Starting a plan" } } : {}),
        public: { read: ["title", "uses"], when: { field: "status", in: ["on_sale"] } },
        sellable: {
          price: "price",
          usedIn: "in_person",
          recurring: {
            interval: "month",
            ...(prices
              ? {
                  prices: {
                    object: "price",
                    plan: "plan",
                    amount: "amount",
                    unit: "unit",
                    count: "count",
                    lengthUnit: "lengthUnit",
                    length: "length",
                    next: "next",
                    ...(who ? { after: "after" } : {}),
                    shown: "shown",
                    order: "position",
                    saleWindow: { from: "saleFrom", until: "saleTo" },
                    ...(leaving
                      ? { contract: "contract", stops: "stops", leaveAmount: "leaveAmount" }
                      : {}),
                  },
                  payDay: { settings: PAY_NAMES, plan: PAY_NAMES },
                  tooOld: { what: "tooOld", plan: "tooOldPlan", price: "tooOldPrice" },
                }
              : {}),
            ...(fees
              ? {
                  joiningFees: {
                    object: "fee",
                    plan: "plan",
                    price: "price",
                    name: "name",
                    amount: "amount",
                    order: "position",
                    ...(leaving ? { kept: "kept" } : {}),
                  },
                }
              : {}),
            ...(leaving
              ? {
                  coolingOff: { setting: "coolingOffDays" },
                  leaving: {
                    settings: { on: "leavingOn", tellDays: "tellDays", startWithin: "startWithin" },
                    plan: {
                      noticeCount: "noticeCount",
                      noticeUnit: "noticeUnit",
                      early: "leaveEarly",
                      amount: "leaveAmount",
                      share: "leaveShare",
                      reasons: "leaveReasons",
                    },
                  },
                }
              : {}),
            pause: {},
            grants: {
              object: "membership",
              set: {
                person: "subscription.holder",
                plan: "item",
                subscription: "subscription",
                title: "item.title",
                uses: "item.uses",
              },
              from: "from",
              until: "until",
              states: {
                trialing: "trialing",
                active: "active",
                past_due: "past_due",
                unpaid: "unpaid",
                paused: "paused",
                ended: "ended",
              },
            },
          },
        },
      },
      ...(prices
        ? {
            price: {
              label: "Price",
              plural: "Prices",
              titleField: "title",
              fields: {
                title: { type: "text" as const, label: "Title" },
                plan: {
                  type: "relation" as const,
                  label: "Plan",
                  to: `${id}.plan`,
                  required: true,
                },
                amount: {
                  type: "currency" as const,
                  label: "Amount",
                  currency: CURRENCY,
                  required: true,
                  // Each location may have its own (stage 168, ADR 2283).
                  byLocation: true,
                },
                unit: { ...select("Every", ["week", "month", "year", "once"]), required: true },
                count: { type: "number" as const, label: "How many" },
                lengthUnit: select("Length", ["none", "weeks", "months", "payments"]),
                length: { type: "number" as const, label: "How long" },
                next: { type: "relation" as const, label: "Then", to: `${id}.price` },
                shown: select("Shown on the list of plans", ["shown", "hidden"]),
                position: { type: "number" as const, label: "Order" },
                saleFrom: { type: "date" as const, label: "On sale from" },
                saleTo: { type: "date" as const, label: "On sale to" },
                ...(who
                  ? { after: { type: "relation" as const, label: "After", to: `${id}.price` } }
                  : {}),
                ...whoCanFields,
                ...(leaving
                  ? {
                      contract: { type: "boolean" as const, label: "A contract" },
                      stops: { type: "boolean" as const, label: "Stops" },
                      leaveAmount: {
                        type: "currency" as const,
                        label: "Leaving fee",
                        currency: CURRENCY,
                      },
                    }
                  : {}),
              },
              ...forWhom,
              public: {
                read: ["title", "plan", "amount", "unit", "count", "lengthUnit", "length", "next"],
                when: [{ field: "shown", in: ["shown"] }, { via: "plan" }],
              },
            },
          }
        : {}),
      ...(fees
        ? {
            fee: {
              label: "Joining fee",
              plural: "Joining fees",
              titleField: "name",
              fields: {
                name: { type: "text" as const, label: "Name", required: true },
                plan: {
                  type: "relation" as const,
                  label: "Plan",
                  to: `${id}.plan`,
                  required: true,
                },
                price: { type: "relation" as const, label: "Price", to: `${id}.price` },
                amount: {
                  type: "currency" as const,
                  label: "Amount",
                  currency: CURRENCY,
                  required: true,
                  byLocation: true,
                },
                position: { type: "number" as const, label: "Order" },
                ...(leaving ? { kept: { type: "boolean" as const, label: "Kept" } } : {}),
              },
            },
          }
        : {}),
      membership: {
        label: "Membership",
        plural: "Memberships",
        titleField: "title",
        fields: {
          title: { type: "text", label: "Title", readOnly: true },
          person: { type: "relation", label: "Member", to: "person", readOnly: true },
          plan: { type: "relation", label: "Plan", to: `${id}.plan`, readOnly: true },
          subscription: { type: "text", label: "Subscription", readOnly: true },
          uses: { type: "number", label: "Uses", readOnly: true },
          from: { type: "datetime", label: "From", readOnly: true },
          until: { type: "datetime", label: "Until", readOnly: true },
          status: select("Status", [...RUNNING, "ended"]),
        },
        states: {
          field: "status",
          initial: "active",
          moves: [
            ...RUNNING.map((to) => ({
              from: RUNNING.filter((s) => s !== to),
              to,
              by: ["host" as const],
            })),
            { from: [...RUNNING], to: "ended", by: ["host" as const], final: true },
          ],
        },
        customer: {
          field: "person",
          read: ["title", "uses", "status"],
          write: [],
          guardians: {},
        },
        ...(who
          ? {
              joined: {
                person: "person",
                states: [...RUNNING, "ended"],
                live: [...RUNNING],
                until: "until",
                plan: "plan",
              },
            }
          : {}),
      },
      ...(who ? offersFixture(id) : {}),
    },
  });
}
