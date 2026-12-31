import { GEAR, GEAR_CHOICES, gearChoiceFields, gearFields, knowField } from "@composable-os/sdk";
import { CompiledQuery, sql } from "kysely";
import { z } from "zod";
import { fieldStorage, objectTableOf } from "../src/extensions/schema.ts";
import { BASE_TABLES, listObjects, setExtensionObjects } from "../src/fields/index.ts";
import type { CustomerDeclaration } from "../src/fields/types.ts";
import {
  type ActingUser,
  type CustomerPrincipal,
  coreRegistry,
  createInvoker,
  createRegistry,
  defineOperation,
  filterSchema,
  getObject,
  invoke,
  LIST_MAX_LIMIT,
  loadPerson,
  MAIN_LOCATION_ID,
  type OutsideInvocationContext,
  type PublicPrincipal,
  refreshSchemaRegistry,
  runListQuery,
  sortSchema,
  ValidationError,
} from "../src/index.ts";
import { rawSql } from "./database.ts";
import { extId, manifest, reconcile } from "./extension-helpers.ts";
import { context, createUser, db, unique } from "./helpers.ts";

/**
 * A trigger that fails every matching write to `table` (a test's way to fail a batch part-way),
 * in each database's form; returns its drop. `when` is a condition on NEW, or none.
 */
export async function failingTrigger(
  name: string,
  table: string,
  event: "INSERT" | "UPDATE OF status",
  when?: string,
): Promise<() => Promise<void>> {
  await rawSql.run(
    `CREATE FUNCTION ${name}_fn() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION '${name}'; END $$`,
  );
  await rawSql.run(
    `CREATE TRIGGER ${name} BEFORE ${event} ON ${table} FOR EACH ROW ${when ? `WHEN (${when}) ` : ""}EXECUTE FUNCTION ${name}_fn()`,
  );
  return async () => {
    await rawSql.run(`DROP TRIGGER ${name} ON ${table}`);
    await rawSql.run(`DROP FUNCTION ${name}_fn()`);
  };
}

export const SHOP = extId("shop");
export const ORDER = `${SHOP}.order`;
export const TICKET = `${SHOP}.ticket`;
/** An object that declares no customer: it must not exist for one. */
export const SUPPLIER = `${SHOP}.supplier`;
/** An object a customer may create records of: every field they must give is writable. */
export const REQUEST = `${SHOP}.request`;
/** Something for sale (stage 25): what the real orders below are for. No customer declared. */
export const ITEM = `${SHOP}.item`;
/** Readable by the public while on sale (stage 27, ADR 0438): `public` with a state of its own. */
export const SHOW = `${SHOP}.show`;
/** Readable by the public while its show is on sale: `public` through a relation. */
export const TIER = `${SHOP}.tier`;
/**
 * Stage 41 (ADR 0447): a program's assignment, its sessions and the sets logged on them. A
 * customer's own, and a class's, which every signed-in customer reads; a session's plan is a
 * document whose coach's notes no customer reads (ADR 0445).
 */
export const ASSIGNMENT = `${SHOP}.assignment`;
export const SESSION = `${SHOP}.session`;
export const LOG = `${SHOP}.log`;
/**
 * Stage 143 (ADR 2030): a customer's own workout, private to them and the staff who look after
 * them now. Only its customer makes one.
 */
export const WORKOUT = `${SHOP}.workout`;
/** Stage 172 (ADR 2320): a customer's scan, which the staff who look after them may add too. */
export const SCAN = `${SHOP}.scan`;
/**
 * Stage 176 (ADR 2360): what a customer sent to a member of staff, private to them and, while that
 * person looks after them, whoever it names, who may answer it. Only its customer makes one.
 */
export const REPORT = `${SHOP}.report`;
/**
 * Stage 28 (ADR 0442): a post, publishable, that the public reads by its slug: only its published
 * version, only the declared fields. Its working copy, a draft and an unpublished one are hidden.
 */
export const POST = `${SHOP}.post`;
/**
 * Stage 31a step 6 (ADR 0540): the family link. A visit (as a booking is) its Person's guardian
 * reads and writes for them; a holding (as a pass is) a guardian reads only; and the day a visit
 * is on, read through the visit (as a booking's class is).
 */
export const VISIT = `${SHOP}.visit`;
export const HOLDING = `${SHOP}.holding`;
export const DAY = `${SHOP}.day`;
/**
 * Stage 147 (ADR 2072): a grade, which a guardian reads of their child only where its band says
 * so (as a parent sees a child's belt); and the badge a grade gives, read through the grade.
 */
export const BAND = `${SHOP}.band`;
export const GRADE = `${SHOP}.grade`;
export const BADGE = `${SHOP}.badge`;
/**
 * Stage 179 (ADR 2390): an outing (as a booking is), what its trip needs (as a class does), and the
 * gear somebody said they would borrow for it.
 */
export const KIT = `${SHOP}.kit`;
export const TRIP = `${SHOP}.trip`;
export const OUTING = `${SHOP}.outing`;

const PLAN_SCHEMA = {
  root: {
    type: "object",
    fields: {
      label: { type: "text", max: 60 },
      notes: {
        type: "array",
        max: 5,
        of: {
          type: "object",
          fields: {
            text: { type: "text", max: 200 },
            members: { type: "boolean", optional: true },
          },
          private: { unless: "members" },
        },
      },
    },
  },
};

export const DECLARATIONS: Record<string, CustomerDeclaration> = {
  [ORDER]: { field: "buyer", read: ["title", "status", "total", "note"], write: ["note"] },
  [TICKET]: { field: "holder", read: ["code", "seat", "comment", "show"], write: ["comment"] },
  [REQUEST]: { field: "asker", read: ["text"], write: ["text"] },
};

/** Fields a customer must never learn anything about, per object. */
export const UNLISTED: Record<string, string[]> = {
  [ORDER]: ["internalNote", "margin", "buyer", "createdAt", "updatedAt", "createdBy"],
  [TICKET]: ["checkedInBy", "holder", "createdAt", "updatedAt", "createdBy"],
  [REQUEST]: ["handledBy", "asker", "createdAt", "updatedAt", "createdBy"],
};

/**
 * Attaches the `customer` declarations to the reconciled fixture objects. The registry is
 * reloaded from the database only when the schema changes, so call this after the last `reconcile`.
 */
export async function declareCustomers(
  declarations: Record<string, CustomerDeclaration> = DECLARATIONS,
): Promise<void> {
  await refreshSchemaRegistry(db.query);
  setExtensionObjects(
    new Map(
      listObjects().map((object) => {
        const customer = declarations[object.name];
        return [object.name, customer ? { ...object, customer } : object];
      }),
    ),
  );
}

export async function installShop(): Promise<void> {
  await reconcile(
    manifest(SHOP, {
      objects: {
        order: {
          label: "Order",
          plural: "Orders",
          titleField: "title",
          fields: {
            title: { type: "text", label: "Title", required: true },
            status: {
              type: "select",
              label: "Status",
              options: [
                { value: "open", label: "Open" },
                { value: "paid", label: "Paid" },
              ],
            },
            total: { type: "number", label: "Total" },
            note: { type: "text", label: "Note from the buyer" },
            internalNote: { type: "text", label: "Staff note" },
            margin: { type: "number", label: "Margin" },
            buyer: { type: "relation", label: "Buyer", to: "person" },
          },
        },
        ticket: {
          label: "Ticket",
          plural: "Tickets",
          titleField: "code",
          fields: {
            code: { type: "text", label: "Code", required: true },
            seat: { type: "text", label: "Seat" },
            comment: { type: "text", label: "Comment" },
            checkedInBy: { type: "text", label: "Checked in by" },
            holder: { type: "relation", label: "Holder", to: "person" },
            // The show this ticket is for: its holder reads that show through it (ADR 0439).
            show: { type: "relation", label: "Show", to: `${SHOP}.show` },
          },
        },
        request: {
          label: "Request",
          plural: "Requests",
          titleField: "text",
          fields: {
            text: { type: "text", label: "Request", required: true },
            handledBy: { type: "text", label: "Handled by" },
            asker: { type: "relation", label: "Asker", to: "person" },
          },
        },
        item: {
          label: "Item",
          plural: "Items",
          titleField: "name",
          fields: {
            name: { type: "text", label: "Name", required: true },
            price: { type: "currency", label: "Price", currency: "AUD" },
          },
          sellable: { price: "price" },
          // A customer or a guest buys only what they may read (ADR 0438): every item is public.
          public: { read: ["name", "price"] },
        },
        show: {
          label: "Show",
          plural: "Shows",
          titleField: "name",
          fields: {
            name: { type: "text", label: "Name", required: true },
            status: {
              type: "select",
              label: "Status",
              options: [
                { value: "draft", label: "Draft" },
                { value: "on_sale", label: "On sale" },
              ],
            },
            backstage: { type: "text", label: "Backstage note" },
            doors: { type: "text", label: "Doors open" },
          },
          public: { read: ["name", "status"], when: { field: "status", in: ["on_sale"] } },
          // A ticket's holder reads its show's name, state and doors, whatever its state, and only
          // the public's fields of a show on sale they hold no ticket for (ADR 0439).
          customerVia: { from: `${SHOP}.ticket`, field: "show", read: ["name", "status", "doors"] },
        },
        tier: {
          label: "Tier",
          plural: "Tiers",
          titleField: "name",
          fields: {
            name: { type: "text", label: "Name", required: true },
            show: { type: "relation", label: "Show", to: `${SHOP}.show` },
            price: { type: "number", label: "Price" },
            cost: { type: "number", label: "Cost to us" },
          },
          public: {
            read: ["name", "show", "price"],
            when: { via: "show", field: "status", in: ["on_sale"] },
          },
        },
        post: {
          label: "Post",
          plural: "Posts",
          titleField: "name",
          fields: {
            name: { type: "text", label: "Title", required: true },
            slug: { type: "slug", label: "Slug" },
            teaser: { type: "text", label: "Teaser" },
            body: { type: "richText", label: "Body" },
            date: { type: "datetime", label: "Date" },
            staffNote: { type: "text", label: "Staff note" },
          },
          publishable: { content: ["name", "teaser", "body", "date"], slug: "slug", date: "date" },
          public: { read: ["name", "slug", "teaser", "body", "date"] },
        },
        visit: {
          label: "Visit",
          plural: "Visits",
          titleField: "note",
          fields: {
            note: { type: "text", label: "Note" },
            person: { type: "relation", label: "Person", to: "person" },
            madeBy: { type: "relation", label: "Made by", to: "person", readOnly: true },
            day: { type: "relation", label: "Day", to: `${SHOP}.day` },
            staffNote: { type: "text", label: "Staff note" },
          },
          customer: {
            field: "person",
            read: ["person", "note", "day"],
            write: ["note", "day"],
            guardians: { write: true, madeBy: "madeBy" },
          },
        },
        holding: {
          label: "Holding",
          plural: "Holdings",
          titleField: "label",
          fields: {
            label: { type: "text", label: "Label" },
            person: { type: "relation", label: "Person", to: "person" },
            startsAt: { type: "datetime", label: "Starts at" },
            endsAt: { type: "datetime", label: "Ends at" },
            state: {
              type: "select",
              label: "State",
              options: [
                { value: "held", label: "Held" },
                { value: "over", label: "Over" },
              ],
            },
            staffNote: { type: "text", label: "Staff note" },
          },
          states: {
            field: "state",
            initial: "held",
            moves: [{ from: "held", to: "over", by: ["staff"] }],
          },
          customer: {
            field: "person",
            read: ["person", "label", "startsAt", "endsAt", "state"],
            write: ["label"],
            guardians: {},
          },
          // In me.calendar and the private feed (stages 62 and 142).
          calendarEntry: { starts: "startsAt", ends: "endsAt", title: "label", live: ["held"] },
        },
        day: {
          label: "Day",
          plural: "Days",
          titleField: "name",
          fields: {
            name: { type: "text", label: "Name", required: true },
            staffNote: { type: "text", label: "Staff note" },
          },
          customerVia: { from: `${SHOP}.visit`, field: "day", read: ["name"] },
        },
        band: {
          label: "Band",
          plural: "Bands",
          titleField: "name",
          fields: {
            name: { type: "text", label: "Name", required: true },
            see: {
              type: "select",
              label: "Guardians see it",
              options: [
                { value: "yes", label: "Yes" },
                { value: "no", label: "No" },
              ],
            },
          },
        },
        badge: {
          label: "Badge",
          plural: "Badges",
          titleField: "name",
          fields: { name: { type: "text", label: "Name", required: true } },
          customerVia: { from: `${SHOP}.grade`, field: "badge", read: ["name"] },
        },
        grade: {
          label: "Grade",
          plural: "Grades",
          titleField: "label",
          fields: {
            label: { type: "text", label: "Label" },
            person: { type: "relation", label: "Person", to: "person" },
            band: { type: "relation", label: "Band", to: `${SHOP}.band` },
            badge: { type: "relation", label: "Badge", to: `${SHOP}.badge` },
            staffNote: { type: "text", label: "Staff note" },
            on: { type: "date", label: "On" },
            how: {
              type: "select",
              label: "How",
              default: "passed",
              options: [{ value: "passed", label: "Passed" }],
            },
            state: {
              type: "select",
              label: "State",
              options: [
                { value: "given", label: "Given" },
                { value: "undone", label: "Undone" },
              ],
            },
          },
          states: {
            field: "state",
            initial: "given",
            moves: [{ from: "given", to: "undone", by: ["staff"], final: true }],
          },
          customer: {
            field: "person",
            read: ["person", "label", "badge"],
            write: [],
            guardians: { when: { via: "band", field: "see", in: ["yes"] } },
          },
          // A certificate its customer keeps (stage 175, ADR 2351), in a band shown or not.
          certificate: {
            what: "label",
            on: "on",
            states: ["given"],
            says: { field: "how", words: { passed: "has passed" } },
          },
        },
        kit: {
          label: "Kit",
          plural: "Kits",
          titleField: "name",
          fields: { name: { type: "text", label: "Name", required: true }, ...gearFields() },
          gear: GEAR,
        },
        trip: {
          label: "Trip",
          plural: "Trips",
          titleField: "name",
          fields: {
            name: { type: "text", label: "Name", required: true },
            startsAt: { type: "datetime", label: "Starts at" },
            kit: { type: "relation", label: "Kit", to: `${SHOP}.kit`, many: true },
            know: knowField(),
            staffNote: { type: "text", label: "Staff note" },
          },
          bring: { gear: "kit", know: "know" },
          customerVia: { from: `${SHOP}.outing`, field: "trip", read: ["name", "startsAt"] },
        },
        outing: {
          label: "Outing",
          plural: "Outings",
          titleField: "note",
          fields: {
            note: { type: "text", label: "Note" },
            person: { type: "relation", label: "Person", to: "person" },
            madeBy: { type: "relation", label: "Made by", to: "person", readOnly: true },
            trip: { type: "relation", label: "Trip", to: `${SHOP}.trip` },
            state: {
              type: "select",
              label: "State",
              options: [
                { value: "going", label: "Going" },
                { value: "off", label: "Off" },
              ],
            },
            staffNote: { type: "text", label: "Staff note" },
            ...gearChoiceFields(),
          },
          states: {
            field: "state",
            initial: "going",
            moves: [{ from: "going", to: "off", by: ["customer", "staff"] }],
          },
          customer: {
            field: "person",
            read: ["person", "note", "trip", "state", "gear", "gearDue", "gearPaid"],
            write: ["note", "trip", "gear"],
            createOnly: ["trip"],
            guardians: { write: true, madeBy: "madeBy" },
          },
          bringOf: {
            person: "person",
            of: ["trip"],
            at: "trip.startsAt",
            ...GEAR_CHOICES,
            enter: ["going"],
          },
        },
        supplier: {
          label: "Supplier",
          plural: "Suppliers",
          titleField: "name",
          fields: {
            name: { type: "text", label: "Name", required: true },
            terms: { type: "text", label: "Terms" },
          },
        },
        assignment: {
          label: "Assignment",
          plural: "Assignments",
          titleField: "title",
          fields: {
            title: { type: "text", label: "Title", required: true },
            kind: {
              type: "select",
              label: "For",
              options: [
                { value: "personal", label: "Personal" },
                { value: "class", label: "Class" },
              ],
            },
            person: { type: "relation", label: "Person", to: "person" },
            goal: { type: "text", label: "Goal" },
            staffNote: { type: "text", label: "Staff note" },
          },
          customer: { field: "person", read: ["title", "kind", "goal"], write: [] },
          signedIn: { read: ["title", "kind"], when: { field: "kind", in: ["class"] } },
        },
        session: {
          label: "Session",
          plural: "Sessions",
          titleField: "name",
          fields: {
            name: { type: "text", label: "Name", required: true },
            kind: {
              type: "select",
              label: "For",
              options: [
                { value: "personal", label: "Personal" },
                { value: "class", label: "Class" },
              ],
            },
            assignment: { type: "relation", label: "Assignment", to: `${SHOP}.assignment` },
            person: { type: "relation", label: "Person", to: "person" },
            plan: { type: "document", label: "Plan", schema: PLAN_SCHEMA },
            note: { type: "text", label: "Member's note" },
            staffNote: { type: "text", label: "Staff note" },
          },
          customer: {
            field: "person",
            read: ["name", "kind", "assignment", "plan", "note"],
            write: ["note"],
          },
          signedIn: {
            read: ["name", "kind", "assignment", "plan"],
            when: { via: "assignment", field: "kind", in: ["class"] },
          },
        },
        workout: {
          label: "Workout",
          plural: "Workouts",
          titleField: "label",
          fields: {
            label: { type: "text", label: "Label", required: true },
            person: { type: "relation", label: "Person", to: "person" },
            minutes: { type: "number", label: "Minutes" },
            source: {
              type: "select",
              label: "Source",
              options: [{ value: "own", label: "Own" }],
            },
          },
          customer: {
            field: "person",
            read: ["label", "minutes", "source"],
            write: ["label", "minutes", "source"],
            createOnly: ["source"],
            private: { field: "source", in: ["own"] },
          },
        },
        scan: {
          label: "Scan",
          plural: "Scans",
          titleField: "label",
          fields: {
            label: { type: "text", label: "Label", required: true },
            person: { type: "relation", label: "Person", to: "person", required: true },
            weight: { type: "number", label: "Weight" },
          },
          customer: {
            field: "person",
            read: ["label", "weight"],
            write: ["label", "weight"],
            delete: "private",
            private: true,
            teamWrites: true,
            adults: true,
          },
        },
        report: {
          label: "Report",
          plural: "Reports",
          titleField: "label",
          fields: {
            label: { type: "text", label: "Label", required: true },
            person: { type: "relation", label: "Person", to: "person", required: true },
            coach: { type: "user", label: "Sent to" },
            slept: { type: "number", label: "Slept" },
            reply: { type: "text", label: "Reply" },
          },
          customer: {
            field: "person",
            read: ["label", "coach", "slept", "reply"],
            write: ["label", "coach", "slept"],
            private: true,
            carers: { named: ["coach"], write: ["reply"] },
          },
        },
        log: {
          label: "Logged set",
          plural: "Logged sets",
          titleField: "label",
          fields: {
            label: { type: "text", label: "Set" },
            session: { type: "relation", label: "Session", to: `${SHOP}.session` },
            person: { type: "relation", label: "Person", to: "person" },
            reps: { type: "number", label: "Reps" },
            coachNote: { type: "text", label: "Coach's note" },
          },
          customer: {
            field: "person",
            read: ["label", "session", "reps"],
            write: ["label", "session", "reps"],
          },
        },
      },
    }),
  );
  await declareCustomers();
  // Real orders (stage 25): the item is for sale (it declares `sellable`), and the deployment
  // has a currency.
  await rawSql.run(
    "INSERT INTO core_settings (key, value, updated_at, updated_by) VALUES ('order_currency', '\"AUD\"', ?, NULL) ON CONFLICT (key) DO UPDATE SET value = excluded.value",
    new Date().toISOString(),
  );
}

/**
 * Gives `customer` a real account and two real orders (stage 25, ADR 0427), each for an item
 * only they bought, started as the customer through `order.start`. Their ids, their lines' ids,
 * their totals and what they bought join the customer's records and secrets, so everything that
 * aims at B's rows aims at B's orders too.
 */
export async function giveOrders(admin: ActingUser, customer: Customer): Promise<void> {
  const tag = customer.principal.customerId.slice("cus_".length).toLowerCase();
  const now = new Date().toISOString();
  await rawSql.run(
    "INSERT INTO core_customer (id, person_id, email, email_verified, created_at, updated_at) VALUES (?, ?, ?, true, ?, ?) ON CONFLICT DO NOTHING",
    customer.principal.customerId,
    customer.principal.personId,
    `${tag}@orders.example`,
    now,
    now,
  );
  customer.records.order = [];
  customer.records.orderLine = [];
  for (let n = 1; n <= 2; n += 1) {
    const cents = secretNumber();
    const name = `Item-${tag}-${n}`;
    const item = await invoke(
      "record.create",
      { object: ITEM, values: { name, price: cents / 100 } },
      context(admin),
    );
    const order = (await invoker.invokeByName(
      "order.start",
      { lines: [{ object: ITEM, id: item.id }] },
      outside(customer.principal),
    )) as { id: string; total: number; lines: { id: string }[] };
    if (order.total !== cents) throw new Error(`fixture order priced ${order.total}, not ${cents}`);
    customer.records.order.push(order.id);
    customer.records.orderLine.push(...order.lines.map((line) => line.id));
    customer.secrets.push(order.id, ...order.lines.map((l) => l.id), String(cents), name, item.id);
    if (n === 1) {
      customer.values.order = { total: cents, state: "pending", currency: "AUD" };
      customer.values.orderLine = {
        orderId: order.id,
        title: name,
        unitPrice: cents,
        total: cents,
      };
    }
  }
  customer.secrets.push(`${tag}@orders.example`);
}

export interface Customer {
  principal: CustomerPrincipal;
  /** Children staff linked to them (ADR 0540), when made with `family`. */
  dependants: string[];
  /** A letter for messages: A or B. */
  label: string;
  /** Record ids by object. */
  records: Record<string, string[]>;
  /** Their child's records they may not read (`guardians.when`, ADR 2072), by object. */
  hidden: Record<string, string[]>;
  /** Every value in this customer's rows that no one else may see, as it would print in JSON. */
  secrets: string[];
  /** Values by object and field, of the customer's first record of each object. */
  values: Record<string, Record<string, unknown>>;
}

let numbers = 700_000_000;
const secretNumber = () => {
  numbers += 7919;
  return numbers;
};

/**
 * A person, their customer principal, and two orders and two tickets of their own. With
 * `family`, also a child staff linked to them (ADR 0540) with a visit and a holding of the
 * child's, and a visit and a holding of their own: every value of the child's is the customer's
 * secret too (no one else may learn it).
 */
export async function createCustomer(
  admin: ActingUser,
  label: string,
  options: { family?: boolean } = {},
): Promise<Customer> {
  const tag = unique(label);
  const email = `${tag}@customers.example`;
  const person = await invoke(
    "person.create",
    { givenName: `Given-${tag}`, familyName: `Family-${tag}`, emails: [{ email }] },
    context(admin),
  );
  // A show only this customer holds a ticket for, not on sale (ADR 0439): they read its name,
  // state and doors through their ticket, never its backstage note; no one else reads any of it.
  const held = await invoke(
    "record.create",
    {
      object: SHOW,
      values: {
        name: `HeldShow-${tag}`,
        status: "draft",
        backstage: `HeldBackstage-${tag}`,
        doors: `HeldDoors-${tag}`,
      },
    },
    context(admin),
  );
  const customer: Customer = {
    label,
    principal: { kind: "customer", customerId: `cus_${tag}`, personId: person.id },
    dependants: [],
    hidden: {},
    records: { [ORDER]: [], [TICKET]: [], [REQUEST]: [], [SHOW]: [held.id] },
    secrets: [
      `Given-${tag}`,
      `Family-${tag}`,
      email,
      person.id,
      held.id,
      `HeldShow-${tag}`,
      `HeldBackstage-${tag}`,
      `HeldDoors-${tag}`,
    ],
    values: {
      [SHOW]: { name: `HeldShow-${tag}`, status: "draft", doors: `HeldDoors-${tag}` },
    },
  };
  for (let n = 1; n <= 2; n += 1) {
    const order = {
      title: `Order-${tag}-${n}`,
      status: n === 1 ? "open" : "paid",
      total: secretNumber(),
      note: `Note-${tag}-${n}`,
      internalNote: `Internal-${tag}-${n}`,
      margin: secretNumber(),
      buyer: person.id,
    };
    const ticket = {
      code: `Code-${tag}-${n}`,
      seat: `Seat-${tag}-${n}`,
      comment: `Comment-${tag}-${n}`,
      checkedInBy: `CheckedIn-${tag}-${n}`,
      holder: person.id,
      // The first ticket is for the show only this customer holds; the second for none.
      ...(n === 1 ? { show: held.id } : {}),
    };
    const request = {
      text: `Request-${tag}-${n}`,
      handledBy: `HandledBy-${tag}-${n}`,
      asker: person.id,
    };
    for (const [object, values] of [
      [ORDER, order],
      [TICKET, ticket],
      [REQUEST, request],
    ] as const) {
      const created = await invoke("record.create", { object, values }, context(admin));
      customer.records[object]?.push(created.id);
      customer.secrets.push(created.id);
      if (n === 1) customer.values[object] = values;
      for (const [field, value] of Object.entries(values)) {
        // `open` and `paid` are shared words, and the person id is listed once already.
        if (["status", "buyer", "holder", "asker"].includes(field)) continue;
        customer.secrets.push(String(value));
      }
    }
  }
  // On hold (stage 146, ADR 2060): why, and the private note.
  const stop = `pst_${tag}`;
  await rawSql.run(
    "INSERT INTO core_person_stop (id, person_id, kind, covers, words, note, starts_at, set_at) VALUES (?, ?, 'staff', 'both', ?, ?, ?, ?)",
    stop,
    person.id,
    `HoldWords-${tag}`,
    `HoldNote-${tag}`,
    new Date().toISOString(),
    new Date().toISOString(),
  );
  customer.secrets.push(stop, `HoldWords-${tag}`, `HoldNote-${tag}`);
  // Warnings (stage 180, ADR 2400): one they were given and answered, one only written down.
  const given = new Date().toISOString();
  for (const [id, does, told] of [
    [`wrn_${tag}`, "warn", `WarningTold-${tag}`],
    [`wrn_note_${tag}`, "note", null],
  ] as const) {
    await rawSql.run(
      "INSERT INTO core_warning (id, person_id, does, about, note, told, given_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
      id,
      person.id,
      does,
      `WarningAbout-${id}`,
      `WarningNote-${id}`,
      told,
      given,
    );
    customer.secrets.push(id, `WarningAbout-${id}`, `WarningNote-${id}`);
  }
  await rawSql.run(
    "INSERT INTO core_warning_message (id, warning_id, by_staff, author_id, words, at) VALUES (?, ?, false, ?, ?, ?)",
    `wms_${tag}`,
    `wrn_${tag}`,
    person.id,
    `WarningSide-${tag}`,
    given,
  );
  customer.secrets.push(`wms_${tag}`, `WarningTold-${tag}`, `WarningSide-${tag}`);
  // Proof, and where they live (stage 170, ADR 2301): theirs, and the staff's who check it.
  const at = new Date().toISOString();
  await rawSql.run(
    "INSERT INTO core_proof_kind (id, name, lasts, months, state, created_at, updated_at) VALUES ('prf_fixture', 'Fixture student', 'months', 12, 'open', ?, ?) ON CONFLICT DO NOTHING",
    at,
    at,
  );
  await rawSql.run(
    "INSERT INTO core_person_proof (id, person_id, kind_id, state, sent_by, sent_at, good_until, decided_at, words) VALUES (?, ?, 'prf_fixture', 'refused', 'person', ?, NULL, ?, ?)",
    `ppf_${tag}`,
    person.id,
    at,
    at,
    `ProofWords-${tag}`,
  );
  // Twelve characters is the longest a postcode may be; the end of the tag is what differs.
  const postcode = `PC${tag
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(-10)}`;
  await rawSql.run(
    "INSERT INTO core_person_postcode (person_id, postcode, given_by, set_at) VALUES (?, ?, 'person', ?)",
    person.id,
    postcode,
    at,
  );
  customer.secrets.push(`ppf_${tag}`, `ProofWords-${tag}`, postcode);
  // Getting in (stage 169, ADRs 2290 and 2292): why staff let them past, and what stopped them.
  const [visit, doorEvent] = [`vis_${tag}`, `dre_${tag}`];
  const now = new Date().toISOString();
  await rawSql.run(
    "INSERT INTO core_visit (id, person_id, location_id, at, how, reason, created_at) VALUES (?, ?, ?, ?, 'staff', ?, ?)",
    visit,
    person.id,
    MAIN_LOCATION_ID,
    now,
    `VisitReason-${tag}`,
    now,
  );
  await rawSql.run(
    "INSERT INTO core_door_event (id, person_id, location_id, what, reason, at, last_at) VALUES (?, ?, ?, 'stopped', ?, ?, ?)",
    doorEvent,
    person.id,
    MAIN_LOCATION_ID,
    `DoorReason-${tag}`,
    now,
    now,
  );
  customer.secrets.push(visit, doorEvent, `VisitReason-${tag}`, `DoorReason-${tag}`);
  // The doors that open by themselves (stage 190, ADRs 2501 and 2503): their card, what the doors
  // were told of them, and an entry.
  const [door, key, entry] = [`drl_${tag}`, `drk_${tag}`, `dle_${tag}`];
  await rawSql.run(
    `INSERT INTO core_linked_door (id, connection_id, provider_door, name, location_id, created_at, updated_at)
     VALUES (?, 'con_none', ?, 'Side door', ?, ?, ?)`,
    door,
    tag,
    MAIN_LOCATION_ID,
    now,
    now,
  );
  await rawSql.run(
    `INSERT INTO core_door_key (id, person_id, kind, label, value_hmac, given_at)
     VALUES (?, ?, 'card', ?, ?, ?)`,
    key,
    person.id,
    `Label-${tag}`,
    `Hmac-${tag}`,
    now,
  );
  await rawSql.run(
    "INSERT INTO core_door_entry (person_id, due_at, told) VALUES (?, ?, ?)",
    person.id,
    now,
    `{"mark":"Told-${tag}","keys":["${key}"]}`,
  );
  await rawSql.run(
    `INSERT INTO core_linked_door_event (id, door_id, what, person_id, key_id, how, reason, at)
     VALUES (?, ?, 'refused', ?, ?, 'card', ?, ?)`,
    entry,
    door,
    person.id,
    key,
    `Refused-${tag}`,
    now,
  );
  customer.secrets.push(key, entry, `Label-${tag}`, `Hmac-${tag}`, `Told-${tag}`, `Refused-${tag}`);
  await givePrograms(admin, customer, person.id, tag);
  if (options.family) await giveFamily(admin, customer, person.id, tag);
  return customer;
}

/**
 * Stage 31a step 6 (ADR 0540): a child with no email, linked by staff to the customer, and a
 * visit (on a day of its own) and a holding each, the customer's and the child's.
 */
async function giveFamily(
  admin: ActingUser,
  customer: Customer,
  personId: string,
  tag: string,
): Promise<void> {
  const child = await invoke(
    "person.create",
    { givenName: `Child-${tag}`, familyName: `ChildFamily-${tag}` },
    context(admin),
  );
  const link = await invoke(
    "person.link.add",
    { guardianId: personId, dependantId: child.id },
    context(admin),
  );
  customer.dependants.push(child.id);
  customer.secrets.push(child.id, `Child-${tag}`, `ChildFamily-${tag}`, link.id);
  const make = async (object: string, values: Record<string, unknown>) => {
    const created = await invoke("record.create", { object, values }, context(admin));
    customer.records[object] = [...(customer.records[object] ?? []), created.id];
    customer.secrets.push(created.id);
    customer.values[object] ??= values;
    return created.id;
  };
  for (const [who, owner] of [
    ["Own", personId],
    ["Kid", child.id],
  ] as const) {
    const day = await make(DAY, { name: `Day${who}-${tag}`, staffNote: `DayStaff${who}-${tag}` });
    await make(VISIT, {
      note: `Visit${who}-${tag}`,
      person: owner,
      day,
      staffNote: `VisitStaff${who}-${tag}`,
    });
    await make(HOLDING, {
      label: `Holding${who}-${tag}`,
      startsAt: new Date(Date.now() + 86_400_000).toISOString(),
      endsAt: new Date(Date.now() + 90_000_000).toISOString(),
      person: owner,
      staffNote: `HoldingStaff${who}-${tag}`,
    });
    customer.secrets.push(
      `Day${who}-${tag}`,
      `DayStaff${who}-${tag}`,
      `Visit${who}-${tag}`,
      `VisitStaff${who}-${tag}`,
      `Holding${who}-${tag}`,
      `HoldingStaff${who}-${tag}`,
    );
    // An outing, and the kit for its trip that they said they would borrow.
    const kit = await make(KIT, {
      name: `Kit${who}-${tag}`,
      must: true,
      borrow: true,
      borrowPrice: 3,
    });
    const trip = await make(TRIP, {
      name: `Trip${who}-${tag}`,
      startsAt: new Date(Date.now() + 86_400_000).toISOString(),
      kit: [kit],
      know: { lines: [{ text: `Know${who}-${tag}` }] },
      staffNote: `TripStaff${who}-${tag}`,
    });
    await make(OUTING, {
      note: `Outing${who}-${tag}`,
      person: owner,
      trip,
      gear: { items: [{ item: kit, way: "borrow" }] },
      staffNote: `OutingStaff${who}-${tag}`,
    });
    customer.secrets.push(
      ...["Kit", "Know", "Trip", "TripStaff", "Outing", "OutingStaff"].map(
        (word) => `${word}${who}-${tag}`,
      ),
    );
    // A grade in a band guardians see, and one in a band they do not.
    for (const see of ["yes", "no"]) {
      const name = `${who}-${see}-${tag}`;
      const create = async (object: string, values: Record<string, unknown>) => {
        const { id } = await invoke("record.create", { object, values }, context(admin));
        customer.secrets.push(id);
        return id as string;
      };
      const band = await create(BAND, { name: `Band${name}`, see });
      const badge = await create(BADGE, { name: `Badge${name}` });
      const grade = await create(GRADE, {
        label: `Grade${name}`,
        person: owner,
        band,
        badge,
        staffNote: `GradeStaff${name}`,
      });
      const into = who === "Kid" && see === "no" ? customer.hidden : customer.records;
      into[GRADE] = [...(into[GRADE] ?? []), grade];
      into[BADGE] = [...(into[BADGE] ?? []), badge];
      customer.values[GRADE] ??= { label: `Grade${name}`, person: owner };
      customer.secrets.push(`Band${name}`, `Badge${name}`, `Grade${name}`, `GradeStaff${name}`);
    }
  }
}

/**
 * Stage 41: an assignment of the customer's own, a session of it whose plan has a coach's note
 * and a note shown to them, and a set they logged on it. Every value is the customer's secret,
 * the note shown to them included (it is theirs, not another customer's).
 */
async function givePrograms(
  admin: ActingUser,
  customer: Customer,
  personId: string,
  tag: string,
): Promise<void> {
  const make = async (object: string, values: Record<string, unknown>) => {
    const created = await invoke("record.create", { object, values }, context(admin));
    customer.records[object] = [...(customer.records[object] ?? []), created.id];
    customer.secrets.push(created.id);
    customer.values[object] = values;
    return created.id;
  };
  const assignment = await make(ASSIGNMENT, {
    title: `Assignment-${tag}`,
    kind: "personal",
    person: personId,
    goal: `Goal-${tag}`,
    staffNote: `AssignmentStaff-${tag}`,
  });
  const session = await make(SESSION, {
    name: `Session-${tag}`,
    kind: "personal",
    assignment,
    person: personId,
    plan: {
      label: `Plan-${tag}`,
      notes: [{ text: `CoachNote-${tag}` }, { text: `MemberNote-${tag}`, members: true }],
    },
    note: `SessionNote-${tag}`,
    staffNote: `SessionStaff-${tag}`,
  });
  await make(LOG, {
    label: `Set-${tag}`,
    session,
    person: personId,
    reps: secretNumber(),
    coachNote: `LogCoach-${tag}`,
  });
  // Theirs alone to make, so it is made as they make it (stage 143).
  const workout = { label: `Workout-${tag}`, minutes: secretNumber(), source: "own" };
  const scan = { label: `Scan-${tag}`, weight: secretNumber() };
  // Sent to a member of staff, and theirs alone to make too (stage 176).
  const report = { label: `Report-${tag}`, slept: secretNumber() };
  for (const [object, values] of [
    [WORKOUT, workout],
    [SCAN, scan],
    [REPORT, report],
  ] as const) {
    const made = await invoker.invokeByName(
      "fixture.myCreate",
      { object, values },
      outside(customer.principal),
    );
    const { id } = made as { id: string };
    customer.records[object] = [id];
    customer.values[object] = values;
    customer.secrets.push(id, values.label);
  }
  customer.secrets.push(String(workout.minutes), String(scan.weight), String(report.slept));
  customer.secrets.push(
    `Assignment-${tag}`,
    `Goal-${tag}`,
    `AssignmentStaff-${tag}`,
    `Session-${tag}`,
    `Plan-${tag}`,
    `CoachNote-${tag}`,
    `MemberNote-${tag}`,
    `SessionNote-${tag}`,
    `SessionStaff-${tag}`,
    `Set-${tag}`,
    String(customer.values[LOG]?.reps),
    `LogCoach-${tag}`,
  );
}

/**
 * A class's assignment and session (stage 41, ADR 0447): read by every signed-in customer, with
 * the fields `signedIn` lists. `hidden` is what none of them may learn: the staff notes and the
 * coach's note in the plan.
 */
export async function createClass(admin: ActingUser): Promise<{
  assignment: string;
  session: string;
  memberNote: string;
  hidden: string[];
}> {
  const tag = unique("class");
  const make = async (object: string, values: Record<string, unknown>) =>
    (await invoke("record.create", { object, values }, context(admin))).id;
  const assignment = await make(ASSIGNMENT, {
    title: `Class-${tag}`,
    kind: "class",
    staffNote: `ClassStaff-${tag}`,
  });
  const session = await make(SESSION, {
    name: `ClassSession-${tag}`,
    kind: "class",
    assignment,
    plan: {
      label: `ClassPlan-${tag}`,
      notes: [{ text: `ClassCoachNote-${tag}` }, { text: `ClassMemberNote-${tag}`, members: true }],
    },
    staffNote: `ClassSessionStaff-${tag}`,
  });
  return {
    assignment,
    session,
    memberNote: `ClassMemberNote-${tag}`,
    hidden: [`ClassStaff-${tag}`, `ClassCoachNote-${tag}`, `ClassSessionStaff-${tag}`],
  };
}

/**
 * Two shows with a tier each: one on sale, whose public fields anyone may read, and one in draft,
 * of which nothing may be read. `hidden` is every value no one outside the org may learn: the
 * draft show and its tier, whole, and the unlisted fields of the one on sale.
 */
export async function createShows(admin: ActingUser): Promise<{
  onSale: { show: string; tier: string; name: string; tierName: string };
  hidden: { ids: string[]; secrets: string[] };
}> {
  const tag = unique("show");
  const make = async (object: string, values: Record<string, unknown>) =>
    (await invoke("record.create", { object, values }, context(admin))).id;
  const show = await make(SHOW, {
    name: `Show-${tag}`,
    status: "on_sale",
    backstage: `Backstage-${tag}`,
    // Not the public's to read: only a holder of a ticket for it reads it (ADR 0439).
    doors: `Doors-${tag}`,
  });
  const cost = secretNumber();
  const tier = await make(TIER, { name: `Tier-${tag}`, show, price: secretNumber(), cost });
  const draftShow = await make(SHOW, {
    name: `DraftShow-${tag}`,
    status: "draft",
    backstage: `DraftBackstage-${tag}`,
  });
  const draftPrice = secretNumber();
  const draftTier = await make(TIER, {
    name: `DraftTier-${tag}`,
    show: draftShow,
    price: draftPrice,
  });
  return {
    onSale: { show, tier, name: `Show-${tag}`, tierName: `Tier-${tag}` },
    hidden: {
      ids: [draftShow, draftTier],
      secrets: [
        `Backstage-${tag}`,
        `Doors-${tag}`,
        String(cost),
        draftShow,
        draftTier,
        `DraftShow-${tag}`,
        `DraftBackstage-${tag}`,
        `DraftTier-${tag}`,
        String(draftPrice),
      ],
    },
  };
}

const prose = (text: string) => ({
  blocks: [{ type: "paragraph", content: [{ type: "text", text }] }],
});

/**
 * Stage 28 (ADR 0442): one post the public reads, whose working copy has since moved on; a draft;
 * an unpublished one. Everything but the live post's published version is a secret.
 */
export async function createPosts(admin: ActingUser): Promise<{
  live: { id: string; slug: string; name: string };
  hidden: { ids: string[]; slugs: string[]; secrets: string[] };
}> {
  const tag = unique("post")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
  const make = async (values: Record<string, unknown>) =>
    (await invoke("record.create", { object: POST, values }, context(admin))).id;
  const live = await make({
    name: `LivePost-${tag}`,
    slug: `live-${tag}`,
    body: prose(`LiveBody-${tag}`),
    staffNote: `LiveStaff-${tag}`,
  });
  await invoke("record.publish", { object: POST, id: live }, context(admin));
  await invoke(
    "record.update",
    {
      object: POST,
      id: live,
      values: {
        name: `LiveEdit-${tag}`,
        teaser: `LiveTeaser-${tag}`,
        body: prose(`LiveDraft-${tag}`),
      },
    },
    context(admin),
  );
  const draft = await make({
    name: `DraftPost-${tag}`,
    slug: `draft-${tag}`,
    body: prose(`DraftBody-${tag}`),
  });
  const gone = await make({ name: `GonePost-${tag}`, slug: `gone-${tag}` });
  await invoke("record.publish", { object: POST, id: gone }, context(admin));
  await invoke("record.unpublish", { object: POST, id: gone }, context(admin));
  return {
    live: { id: live, slug: `live-${tag}`, name: `LivePost-${tag}` },
    hidden: {
      ids: [draft, gone],
      slugs: [`draft-${tag}`, `gone-${tag}`],
      secrets: [
        `LiveStaff-${tag}`,
        `LiveEdit-${tag}`,
        `LiveTeaser-${tag}`,
        `LiveDraft-${tag}`,
        `DraftPost-${tag}`,
        `DraftBody-${tag}`,
        `GonePost-${tag}`,
        draft,
        gone,
      ],
    },
  };
}

export async function createSupplier(
  admin: ActingUser,
): Promise<{ id: string; secrets: string[] }> {
  const tag = unique("supplier");
  const created = await invoke(
    "record.create",
    { object: SUPPLIER, values: { name: `Supplier-${tag}`, terms: `Terms-${tag}` } },
    context(admin),
  );
  return { id: created.id, secrets: [`Supplier-${tag}`, `Terms-${tag}`, created.id] };
}

/** Rows of theirs that are no record. */
const CORE_ROWS: Record<string, string> = {
  memberFile: "core_member_file",
  conversation: "core_conversation",
  activity: "core_activity",
};

/** The rows of a customer's records and their Person, exactly as stored. */
/**
 * A customer's own files (stage 150, ADR 2100): a private one on no record yet and their profile
 * picture. Rows only: the host is asked for them, never for their bytes.
 */
export async function givePhotos(customer: Customer): Promise<void> {
  const tag = customer.principal.customerId.slice("cus_".length);
  customer.records.memberFile = [];
  for (const use of ["private", "profile"]) {
    const id = `mfl_${use}${tag}`;
    await rawSql.run(
      "INSERT INTO core_member_file (id, use, person_id, customer_id, type, width, height, key, bytes, small_key, small_bytes, attached_at, created_at) VALUES (?, ?, ?, ?, 'image/jpeg', 4, 4, ?, 10, ?, 5, ?, ?)",
      id,
      use,
      customer.principal.personId,
      customer.principal.customerId,
      `members/${id}`,
      `members/${id}-small`,
      use === "profile" ? new Date().toISOString() : null,
      new Date().toISOString(),
    );
    customer.records.memberFile.push(id);
    customer.secrets.push(id);
  }
}

/**
 * Their chat with the business and a private one with whoever looks after them (stage 159): what
 * was said and the ids are secrets like any other value of theirs. Gives the account that looks
 * after them.
 */
export async function giveChats(admin: ActingUser, customer: Customer): Promise<string> {
  const tag = customer.principal.customerId.slice("cus_".length);
  const coach = await createUser("member");
  await invoke(
    "carer.set",
    { personId: customer.principal.personId, userId: coach.id },
    context(admin),
  );
  customer.records.conversation = [];
  customer.records.activity = [];
  for (const to of ["business", coach.id]) {
    const words = `said-${to === "business" ? "gym" : "coach"}-${tag}`;
    const sent = await call(
      "chat.send",
      { to, key: `chat-${tag}-${customer.records.conversation.length}`, words },
      outside(customer.principal),
    );
    if (!sent.ok) throw new Error(JSON.stringify(sent.error));
    const { id, chatId } = sent.value as { id: string; chatId: string };
    customer.records.conversation.push(chatId);
    customer.records.activity.push(id);
    customer.secrets.push(words, chatId, id);
  }
  return coach.id;
}

export async function snapshot(customer: Customer): Promise<string> {
  const rows: unknown[] = [];
  for (const [object, ids] of Object.entries(customer.records)) {
    const table = (
      object in CORE_ROWS
        ? CORE_ROWS[object]
        : (objectTableOf(object) ?? BASE_TABLES[object as keyof typeof BASE_TABLES])
    ) as string;
    for (const id of ids) {
      rows.push(await rawSql.first(`SELECT * FROM ${table} WHERE id = ?`, id));
    }
  }
  rows.push(
    await rawSql.first("SELECT * FROM core_person WHERE id = ?", customer.principal.personId),
    await rawSql.all(
      "SELECT * FROM core_person_emails WHERE person_id = ? ORDER BY id",
      customer.principal.personId,
    ),
  );
  // And what stops them booking (ADR 2060).
  rows.push(
    await rawSql.all(
      "SELECT * FROM core_person_stop WHERE person_id = ? ORDER BY id",
      customer.principal.personId,
    ),
  );
  // And when they came in (ADR 2290).
  for (const table of [
    "core_visit",
    "core_door_event",
    "core_door_key",
    "core_linked_door_event",
  ]) {
    rows.push(
      await rawSql.all(
        `SELECT * FROM ${table} WHERE person_id = ? ORDER BY id`,
        customer.principal.personId,
      ),
    );
  }
  // And what the doors were told of them (ADR 2501).
  rows.push(
    await rawSql.first(
      "SELECT * FROM core_door_entry WHERE person_id = ?",
      customer.principal.personId,
    ),
  );
  // Their children and the links (ADR 0540): no one else's call may change them either.
  for (const id of customer.dependants) {
    rows.push(await rawSql.first("SELECT * FROM core_person WHERE id = ?", id));
  }
  // Their dates of birth (stage 144): given once by them or their parent, by nobody else.
  for (const id of [customer.principal.personId, ...customer.dependants]) {
    rows.push(await rawSql.first("SELECT * FROM core_person_birth_date WHERE person_id = ?", id));
    // Their proof and postcode (stage 170), the same.
    rows.push(
      await rawSql.all("SELECT * FROM core_person_proof WHERE person_id = ? ORDER BY id", id),
      await rawSql.first("SELECT * FROM core_person_postcode WHERE person_id = ?", id),
    );
  }
  rows.push(
    await rawSql.all(
      "SELECT * FROM core_person_link WHERE guardian_id = ? OR dependant_id = ? ORDER BY id",
      customer.principal.personId,
      customer.principal.personId,
    ),
  );
  return JSON.stringify(rows);
}

// --- Operations open to customers and the public ---------------------------------------------
//
// A handler here has what a real one has (ADR 0413): `ctx.records` and nothing else of the
// database. `rawAccess` tries the rest, and `bookkeeping` is the one kind allowed to keep it.

const objectName = z.string().min(1).max(80);
const recordOut = z.object({
  object: z.string(),
  id: z.string(),
  values: z.record(z.string(), z.unknown()),
});
const valuesIn = z.record(
  z.string().max(80),
  z.union([z.string(), z.number(), z.boolean(), z.null()]),
);
const customerOnly = {
  permission: "records:read",
  audiences: ["customer"],
} as const;

/** What `my.list` will be: a page of the caller's own records of any object. */
const myList = defineOperation({
  ...customerOnly,
  name: "fixture.myList",
  description: "Fixture: a page of the caller's own records of an object, through the seam.",
  input: z.object({
    object: objectName,
    filter: filterSchema.optional(),
    sort: sortSchema.optional(),
    cursor: z.string().max(1000).optional(),
    limit: z.number().int().min(1).max(LIST_MAX_LIMIT).default(50),
  }),
  output: z.object({ items: z.array(recordOut), nextCursor: z.string().nullable() }),
  risk: "read",
  handler: (input, ctx) => ctx.records.list(input.object, input),
});

/** What `my.get` will be. */
const myGet = defineOperation({
  ...customerOnly,
  name: "fixture.myGet",
  description: "Fixture: one of the caller's own records, through the seam.",
  input: z.object({ object: objectName, id: z.string().min(1).max(64) }),
  output: recordOut,
  risk: "read",
  handler: (input, ctx) => ctx.records.get(input.object, input.id),
});

const myCount = defineOperation({
  ...customerOnly,
  name: "fixture.myCount",
  description: "Fixture: how many of the caller's own records match a filter.",
  input: z.object({ object: objectName, filter: filterSchema.optional() }),
  output: z.object({ count: z.number(), capped: z.boolean() }),
  risk: "read",
  handler: (input, ctx) => ctx.records.count(input.object, input.filter),
});

/** A write as a tool makes it: through the seam's helper, which checks whose record it is. */
const myUpdate = defineOperation({
  ...customerOnly,
  name: "fixture.myUpdate",
  description: "Fixture: changes fields of one of the caller's own records.",
  input: z.object({ object: objectName, id: z.string().min(1).max(64), values: valuesIn }),
  output: recordOut,
  risk: "write",
  async handler(input, ctx) {
    await ctx.records.update(input.object, input.id, input.values);
    return ctx.afterCommit(() => ctx.records.get(input.object, input.id));
  },
});

/** A create that passes on whatever its caller sent, the owner field included. */
const myCreate = defineOperation({
  ...customerOnly,
  name: "fixture.myCreate",
  description: "Fixture: creates a record for the caller from the values given.",
  input: z.object({
    object: objectName,
    values: valuesIn,
    forPersonId: z.string().max(64).optional(),
  }),
  output: z.object({ id: z.string() }),
  risk: "write",
  handler: (input, ctx) =>
    ctx.records.create(input.object, input.values, { forPersonId: input.forPersonId }),
});

/**
 * A handler that reaches past the seam, each way there is: the raw database, a queued statement,
 * a change it only claims to have made, an activity. None of them is there for it.
 */
const rawAccess = defineOperation({
  ...customerOnly,
  name: "fixture.rawAccess",
  description: "Fixture: tries to read or write a record without the seam's helpers.",
  input: z.object({
    how: z.enum(["db", "write", "recordChange", "postActivity", "loader", "list"]),
    object: objectName,
    id: z.string().min(1).max(64),
  }),
  output: z.object({ got: z.unknown() }),
  risk: "write",
  async handler(input, ctx) {
    const table = objectTableOf(input.object) ?? "core_person";
    switch (input.how) {
      case "db":
        return {
          got: await sql`SELECT * FROM ${sql.table(table)} WHERE id = ${input.id}`.execute(ctx.db),
        };
      case "write":
        ctx.write(
          CompiledQuery.raw(`UPDATE ${table} SET updated_at = ? WHERE id = ?`, ["x", input.id]),
        );
        return { got: "queued" };
      case "recordChange":
        ctx.recordChange({ object: input.object, id: input.id, action: "update", diff: {} });
        return { got: "recorded" };
      case "postActivity":
        return {
          got: ctx.postActivity({
            subject: "from a customer",
            payload: { kind: "note" },
            links: [{ object: input.object, id: input.id }],
          }),
        };
      case "loader":
        return { got: await loadPerson(ctx, input.id) };
      case "list": {
        const definition = getObject(input.object);
        if (!definition) throw new ValidationError(`Unknown object "${input.object}"`);
        return { got: await runListQuery<{ id: string }>(ctx, definition, { limit: 50 }) };
      }
    }
  },
});

/**
 * Core bookkeeping (`hostInternal`): it keeps the raw database and write queue. A record change
 * it records itself is still checked in full by the seam before anything commits.
 */
const bookkeeping = defineOperation({
  ...customerOnly,
  name: "fixture.bookkeeping",
  description: "Fixture: a hostInternal operation that writes a note on a record with raw SQL.",
  input: z.object({
    object: objectName,
    id: z.string().min(1).max(64),
    field: z.string().default("note"),
  }),
  output: z.object({ people: z.number() }),
  risk: "write",
  hostInternal: true,
  async handler(input, ctx) {
    const table = objectTableOf(input.object);
    const column = fieldStorage(input.object, input.field)?.column;
    if (!table || !column) throw new ValidationError(`Unknown object "${input.object}"`);
    const { rows } = await sql<{ n: number }>`SELECT count(*) AS n FROM core_person`.execute(
      ctx.db,
    );
    ctx.write(
      CompiledQuery.raw(`UPDATE ${table} SET ${column} = ? WHERE id = ?`, [
        "kept by the host",
        input.id,
      ]),
    );
    ctx.recordChange({
      object: input.object,
      id: input.id,
      action: "update",
      before: { [input.field]: null },
      after: { [input.field]: "kept by the host" },
    });
    return { people: Number(rows[0]?.n ?? 0) };
  },
});

/** A handler written for staff by mistake: it reads the staff user. */
const staffHabit = defineOperation({
  ...customerOnly,
  name: "fixture.staffHabit",
  description: "Fixture: reads ctx.user, which a customer's call does not have.",
  input: z.object({}),
  output: z.object({ userId: z.string() }),
  risk: "read",
  handler: async (_input, ctx) => ({ userId: ctx.user.id }),
});

const whoAmI = defineOperation({
  name: "fixture.whoAmI",
  description: "Fixture: says which kind of caller this is. Open to everyone.",
  input: z.object({}),
  output: z.object({ kind: z.string() }),
  permission: "records:read",
  risk: "read",
  audiences: ["staff", "customer", "public"],
  handler: async (_input, ctx) => ({ kind: ctx.principal.kind }),
});

/** A public read that tries to read records: the public have no scope on anything. */
const publicPeek = defineOperation({
  name: "fixture.publicPeek",
  description: "Fixture: a public operation that tries to list an object.",
  input: z.object({ object: objectName }),
  output: z.object({
    items: z.array(recordOut),
    nextCursor: z.string().nullable(),
    currency: z.string().nullable().optional(),
  }),
  permission: "records:read",
  risk: "read",
  audiences: ["public"],
  handler: (input, ctx) => ctx.records.list(input.object),
});

/** A public write: the public change nothing. */
const publicWrite = defineOperation({
  name: "fixture.publicWrite",
  description: "Fixture: a public operation that tries to change a record.",
  input: z.object({ object: objectName, id: z.string().min(1).max(64) }),
  output: z.object({ ok: z.boolean() }),
  permission: "records:read",
  risk: "write",
  audiences: ["public"],
  async handler(input, ctx) {
    await ctx.records.update(input.object, input.id, { note: "written by the public" });
    return { ok: true };
  },
});

export const fixtureOperations = [
  myList,
  myGet,
  myCount,
  myUpdate,
  myCreate,
  rawAccess,
  bookkeeping,
  staffHabit,
  whoAmI,
  publicPeek,
  publicWrite,
] as const;

/** The core registry plus the fixtures: what a deployment with opened operations looks like. */
export const fixtureRegistry = createRegistry([...coreRegistry.list(), ...fixtureOperations]);
const invoker = createInvoker(fixtureRegistry);

export const PUBLIC: PublicPrincipal = { kind: "public" };

export function outside(
  principal: CustomerPrincipal | PublicPrincipal,
  overrides: Partial<OutsideInvocationContext> = {},
): OutsideInvocationContext {
  return { principal, db, ...overrides };
}

export type Outcome = { ok: true; value: unknown } | { ok: false; error: Record<string, unknown> };

/** Calls an operation of the fixture registry and returns what the caller would be sent. */
export async function call(
  name: string,
  input: unknown,
  ctx: Parameters<typeof invoker.invokeByName>[2],
): Promise<Outcome> {
  try {
    return { ok: true, value: await invoker.invokeByName(name, input, ctx) };
  } catch (error) {
    const e = error as { toJSON?: () => Record<string, unknown>; message?: string };
    return {
      ok: false,
      error: typeof e.toJSON === "function" ? e.toJSON() : { thrown: String(e.message ?? error) },
    };
  }
}
