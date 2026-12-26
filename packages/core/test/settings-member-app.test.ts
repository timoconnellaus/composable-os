// Whether the customers' phone app is light or dark (`settings.memberApp`, ADR 2011): an admin
// chooses it with `settings.update`, staff and a signed-in customer read it alone, and nobody
// having chosen is its own answer, so an app already published keeps the look it was built with.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type ActingUser, type CustomerPrincipal, invoke } from "../src/index.ts";
import { PRODUCT_VAR, setDeployedProduct } from "../src/product.ts";
import { rawSql } from "./database.ts";
import { context, createUser, db, refusal, unique } from "./helpers.ts";

let admin: ActingUser;
let member: ActingUser;
let customer: CustomerPrincipal;

const asStaff = (user: ActingUser) => invoke("settings.memberApp", {}, context(user));
const asCustomer = () => invoke("settings.memberApp", {}, { principal: customer, db });

beforeAll(async () => {
  admin = await createUser("admin");
  member = await createUser("member");
  const person = await invoke(
    "person.create",
    { givenName: "Look", familyName: unique("Member") },
    context(admin),
  );
  customer = { kind: "customer", customerId: `cus_${unique("look")}`, personId: person.id };
  await rawSql.run("DELETE FROM core_settings WHERE key = 'member_app'");
});
afterAll(() => setDeployedProduct(null));

describe("settings.memberApp", () => {
  it("is offered by a product whose setup chooses a look, and by no other", async () => {
    await setDeployedProduct({ [PRODUCT_VAR]: "crm" });
    expect(await asStaff(admin)).toEqual({ mode: null, offered: false });
    await setDeployedProduct({ [PRODUCT_VAR]: "gym" });
    expect(await asStaff(admin)).toEqual({ mode: null, offered: true });
  });

  it("answers the look an admin chose, to staff and to a customer", async () => {
    await invoke("settings.update", { memberApp: "dark" }, context(admin));
    for (const answer of [await asStaff(member), await asCustomer()]) {
      expect(answer).toEqual({ mode: "dark", offered: true });
    }
    expect((await invoke("settings.get", {}, context(admin))).memberApp).toBe("dark");
    // Another setting saved leaves it alone.
    await invoke("settings.update", { orgName: "Kestrel Lane Gym" }, context(admin));
    expect((await asCustomer()).mode).toBe("dark");
    await invoke("settings.update", { memberApp: "light" }, context(admin));
    expect((await asCustomer()).mode).toBe("light");
  });

  it("is changed by an admin only, to light or dark only", async () => {
    expect(
      (await refusal(invoke("settings.update", { memberApp: "dark" }, context(member)))).code,
    ).toBe("forbidden");
    expect(
      (
        await refusal(
          invoke("settings.update", { memberApp: "dark" }, { principal: customer, db } as never),
        )
      ).code,
    ).toBe("unknown_operation");
    expect(
      (await refusal(invoke("settings.update", { memberApp: "navy" as never }, context(admin))))
        .code,
    ).toBe("invalid_input");
  });

  it("a value nobody could have saved counts as never chosen", async () => {
    await rawSql.run("UPDATE core_settings SET value = '\"navy\"' WHERE key = 'member_app'");
    expect((await asCustomer()).mode).toBeNull();
  });
});
