// The fixture extension of the plan prices tests (stage 151): a plan with prices of their own
// records, one payment day for everybody, and the membership a plan grants.
import type { ExtensionManifest } from "@composable-os/sdk";
import { AGES, ageFields } from "@composable-os/sdk";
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

/**
 * `prices: false`: the plan as it was before, with one price of its own a month. `fees`: joining
 * fees of their own records, on a plan or one of its prices (stage 160). `point`: where the business
 * asks for its documents when a plan is started.
 */
export function planPricesFixture(
  id: string,
  { prices = true, fees = false, point }: { prices?: boolean; fees?: boolean; point?: string } = {},
): ExtensionManifest {
  return manifest(id, {
    ...(prices ? { settings: PAY_DAY } : {}),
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
          ...(prices
            ? {
                tooOld: select("When someone is too old for it", ["move", "end", "ask"]),
                tooOldPlan: { type: "relation" as const, label: "Move to", to: `${id}.plan` },
                tooOldPrice: { type: "relation" as const, label: "At", to: `${id}.price` },
              }
            : {}),
        },
        ages: AGES,
        ...(point ? { agreements: { point, label: "Starting a plan" } } : {}),
        public: { read: ["title", "uses"], when: { field: "status", in: ["on_sale"] } },
        sellable: {
          price: "price",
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
                    shown: "shown",
                    order: "position",
                    saleWindow: { from: "saleFrom", until: "saleTo" },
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
              },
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
                },
                position: { type: "number" as const, label: "Order" },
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
      },
    },
  });
}
