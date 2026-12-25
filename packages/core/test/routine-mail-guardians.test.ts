// Which guardians a record's email goes to (ADRs 0540 and 2072): a parent is never written to
// about a child's record they may not read, whatever the message.
import { beforeAll, expect, it } from "vitest";
import { type ActingUser, invoke } from "../src/index.ts";
import { recipientsOf } from "../src/routine-mail/recipients.ts";
import { Records } from "../src/routine-mail/records.ts";
import {
  BAND,
  type Customer,
  createCustomer,
  GRADE,
  HOLDING,
  installShop,
} from "./customer-fixtures.ts";
import { context, createUser, db } from "./helpers.ts";

let admin: ActingUser;
let parent: Customer;

beforeAll(async () => {
  admin = await createUser("admin");
  await installShop();
  parent = await createCustomer(admin, "P", { family: true });
});

/** Whose guardian or own address an email about this record goes to. */
async function to(object: string, id: string) {
  const records = new Records(db.query);
  const record = await records.get(object, id);
  if (!record) throw new Error(`no ${object} ${id}`);
  const { recipients } = await recipientsOf(db.query, records, object, record);
  return recipients.map((r) => [r.rule, r.personId]);
}
const childs = async (object: string, ids: readonly string[]) => {
  const child = parent.dependants[0];
  for (const id of ids) {
    const { values } = await invoke("record.get", { object, id }, context(admin));
    if (values.person === child) return id;
  }
  throw new Error(`no ${object} of the child's`);
};

it("a parent is written to about a child's record they may read", async () => {
  const guardian = [["guardian", parent.principal.personId]];
  const holding = await childs(HOLDING, parent.records[HOLDING] ?? []);
  expect(await to(HOLDING, holding)).toEqual(guardian);
  const grade = await childs(GRADE, parent.records[GRADE] ?? []);
  expect(await to(GRADE, grade)).toEqual(guardian);
});

it("not about one its condition keeps from them, until it opens, and not once it closes", async () => {
  const grade = await childs(GRADE, parent.hidden[GRADE] ?? []);
  expect(await to(GRADE, grade)).toEqual([]);
  const { values } = await invoke("record.get", { object: GRADE, id: grade }, context(admin));
  const see = (value: string) =>
    invoke(
      "record.update",
      { object: BAND, id: String(values.band), values: { see: value } },
      context(admin),
    );
  await see("yes");
  expect(await to(GRADE, grade)).toEqual([["guardian", parent.principal.personId]]);
  await see("no");
  expect(await to(GRADE, grade)).toEqual([]);
});

it("the condition is never asked of the person's own", async () => {
  const band = await invoke(
    "record.create",
    { object: BAND, values: { name: "Own", see: "no" } },
    context(admin),
  );
  const own = await invoke(
    "record.create",
    {
      object: GRADE,
      values: { label: "Own", person: parent.principal.personId, band: band.id },
    },
    context(admin),
  );
  expect(await to(GRADE, own.id)).toEqual([["person", parent.principal.personId]]);
});
