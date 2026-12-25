// What the credit and gift card tests share (stage 155): the box office for sale, the payments
// gatekeeper's double, a member of staff at the desk and a manager, and reads of the ledger.
import {
  type ActingUser,
  type CustomerPrincipal,
  type InvocationContext,
  memoryEventSink,
  type PublicPrincipal,
} from "../src/index.ts";
import { mailDouble } from "./agreement-mail-double.ts";
import { rawSql } from "./database.ts";
import { extId, reconcile } from "./extension-helpers.ts";
import { context, createUser, setPreset, unique } from "./helpers.ts";
import { type Buyer, CURRENCY, createBuyer, outside, PUBLIC, run } from "./order-fixtures.ts";
import { paymentsDouble } from "./payments-double.ts";
import { boxOfficeManifest } from "./sellable-fixtures.ts";

export const RETURN = "https://shop.example.com/thanks";
export const TODAY = new Date().toISOString().slice(0, 10);

export interface OrderOut {
  id: string;
  state: string;
  total: number;
  paid: number;
  refunded: number;
  token?: string | null;
}
export interface CheckoutOut {
  url: string;
  amount: number;
  credit: number;
}
export interface CreditOut {
  balance: number;
  held: number;
  nextExpiry: { amount: number; useBy: string } | null;
  history: { amount: number; words: string; why?: string | null; byName?: string | null }[];
}

export async function creditHost(prefix: string) {
  let events = memoryEventSink();
  const payments = paymentsDouble(() => events);
  const mail = mailDouble(payments.runtime);
  const box = extId(prefix);
  const admin: ActingUser = await createUser("admin");
  const desk: ActingUser = await createUser("member");
  const member: ActingUser = await createUser("member");
  await reconcile(boxOfficeManifest(box));
  await run(
    "order.settings.update",
    {
      currency: CURRENCY,
      returnOrigins: ["https://shop.example.com"],
      minPartPayment: 1000,
      giftCardAmounts: [2000, 5000],
    },
    context(admin),
  );
  await run(
    "user.setPermissions",
    { id: desk.id, permissions: ["orders:payments", "orders:refund", "orders:discount"] },
    context(admin),
  );
  await payments.connect(admin.id);

  const staff = (user: ActingUser = desk, extra: Partial<InvocationContext> = {}) =>
    context(user, { integrations: mail.runtime, events, ...extra });
  const as = (principal: CustomerPrincipal | PublicPrincipal) =>
    outside(principal, { integrations: mail.runtime, events });
  const create = async (object: string, values: Record<string, unknown>) =>
    (await run<{ id: string }>("record.create", { object, values }, context(admin))).id;

  const host = {
    box,
    ticketObject: `${box}.tickettype`,
    admin,
    desk,
    member,
    mail,
    payments,
    staff,
    as,
    async fresh() {
      events = memoryEventSink();
      await setPreset("balanced");
    },
    /** A ticket type at `price` dollars, with places. */
    async ticket(price: number) {
      const event = await create(`${box}.event`, { name: unique("Camp"), places: 100 });
      return create(`${box}.tickettype`, { name: unique("Ticket"), price, places: 20, event });
    },
    /** An order for one ticket, by a buyer or a guest. */
    async order(price: number, buyer?: Buyer): Promise<OrderOut> {
      const id = await host.ticket(price);
      return run<OrderOut>(
        "order.start",
        {
          lines: [{ object: host.ticketObject, id, quantity: 1 }],
          pay: "full",
          ...(buyer ? {} : { email: `${unique("guest")}@buyers.example` }),
        },
        as(buyer?.principal ?? PUBLIC),
      );
    },
    buyer: () => createBuyer(admin),
    give: (personId: string, amount: number, extra: Record<string, unknown> = {}) =>
      run<CreditOut>("credit.give", { personId, amount, why: "Goodwill", ...extra }, staff(admin)),
    credit: (personId: string) => run<CreditOut>("credit.get", { personId }, staff(admin)),
    checkout: (order: OrderOut, buyer: Buyer | null, extra: Record<string, unknown> = {}) =>
      run<CheckoutOut>(
        "order.checkout",
        {
          id: order.id,
          returnUrl: RETURN,
          ...(order.token ? { token: order.token } : {}),
          ...extra,
        },
        as(buyer?.principal ?? PUBLIC),
      ),
    order_: (id: string) => run<OrderOut>("order.get", { id }, staff(admin)),
    /** Raises the limit for a test that is not about it. */
    limit: (creditLimit: number) => run("order.settings.update", { creditLimit }, context(admin)),
    /** Every balance is the sum of its entries, and none is below zero. */
    async books() {
      return rawSql.all<{ id: string }>(
        `SELECT s.id FROM core_stored_value s
         WHERE s.balance < 0
           OR s.balance <> (SELECT coalesce(sum(e.amount), 0) FROM core_stored_value_entry e WHERE e.stored_value_id = s.id)
           OR s.balance <> (SELECT coalesce(sum(l.remaining), 0) FROM core_stored_value_lot l WHERE l.stored_value_id = s.id)`,
      );
    },
  };
  return host;
}

export type CreditHost = Awaited<ReturnType<typeof creditHost>>;
