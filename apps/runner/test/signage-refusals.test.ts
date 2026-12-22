// The Signage pack's refusals in the real host (stage 83 step 5, ADR 1032): its own tests run
// the tools on the SDK's test host, which checks no permission; here the host's pipeline does.
// The slides are for staff who run the screens (the core permission screens:control): a member
// without it is refused every slide tool and nothing is written, and granted it by an admin, may;
// to a customer they are no operation at all. What a screen reads (the views' reads, open to
// `device` only) is no operation to staff, an admin included. A slide is changed and removed by
// its own id only: another object's record, or none, is not found.
import {
  type ActingUser,
  type CustomerPrincipal,
  type ExtensionHost,
  type InvocationContext,
  invokeByName,
  type OutsideInvocationContext,
  refreshSchemaRegistry,
} from "@composable-os/core";
import { beforeAll, describe, expect, it } from "vitest";
import { rawSql } from "./database.ts";
import { createAdmin, createMember, db, host, newCustomer } from "./helpers.ts";

const SLIDE = "signage.slide";

const files = Object.fromEntries(
  Object.entries(
    import.meta.glob<string>("../../../packs/signage/*.ts", {
      query: "?raw",
      import: "default",
      eager: true,
    }),
  )
    .map(([path, text]) => [path.split("/").pop() as string, text] as const)
    .filter(([name]) => name !== "vitest.config.ts"),
);
const shippedHost: ExtensionHost = {
  ...host,
  shipped: async () => [
    ...(await host.shipped()).filter((s) => s.id !== "signage"),
    { id: "signage", version: "0.1.0" },
  ],
  commitShipped: (id) =>
    id === "signage"
      ? host.commit({
          id,
          files,
          message: "Shipped signage",
          author: { name: "Composable OS", email: "release@composableos.dev" },
        })
      : host.commitShipped(id),
};

let admin: ActingUser;
let member: ActingUser;
let customer: CustomerPrincipal;

const staff = (user: ActingUser): InvocationContext => ({
  actor: "human",
  user,
  origin: { surface: "ui" },
  db,
  extensionHost: shippedHost,
});
const outside = (principal: CustomerPrincipal): OutsideInvocationContext => ({
  principal,
  db,
  extensionHost: shippedHost,
});

function run<T = Record<string, unknown>>(
  name: string,
  input: unknown,
  ctx: InvocationContext | OutsideInvocationContext,
): Promise<T> {
  return invokeByName(name, input, ctx) as Promise<T>;
}

async function refusal(call: Promise<unknown>) {
  try {
    await call;
  } catch (error) {
    const e = error as { code?: string; details?: Record<string, unknown> };
    return { code: e.code, inner: e.details?.code };
  }
  throw new Error("expected a refusal");
}

async function slideCount(): Promise<number> {
  return (
    (
      await rawSql.first<{ n: number }>(
        `SELECT count(*) AS n FROM x_signage_slide WHERE deleted_at IS NULL`,
      )
    )?.n ?? 0
  );
}

const poster = { title: "Open day", html: "<h1>Open day</h1>" };

beforeAll(async () => {
  admin = await createAdmin();
  await run("extension.install", { id: "signage", shipped: true }, staff(admin));
  await refreshSchemaRegistry(db.query);
  member = await createMember();
  customer = (await newCustomer(staff(admin), "signage")).principal;
});

describe("the slide tools are for staff who run the screens", () => {
  it("refuse a member without screens:control, write nothing, and let them once granted", async () => {
    const made = await run<{ id: string }>("x.signage.slideCreate", poster, staff(admin));
    const before = await slideCount();
    for (const [tool, input] of [
      ["x.signage.slides", {}],
      ["x.signage.slideCheck", { html: "<p>x</p>" }],
      ["x.signage.slideCreate", poster],
      ["x.signage.slideUpdate", { id: made.id, title: "Changed" }],
      ["x.signage.slideRemove", { id: made.id }],
    ] as const) {
      expect((await refusal(run(tool, input, staff(member)))).code, tool).toBe("forbidden");
    }
    expect(await slideCount()).toBe(before);
    const kept = await run<{ values: Record<string, unknown> }>(
      "record.get",
      { object: SLIDE, id: made.id },
      staff(admin),
    );
    expect(kept.values.title).toBe("Open day");

    await run(
      "user.setPermissions",
      { id: member.id, permissions: ["screens:control"] },
      staff(admin),
    );
    await run<{ id: string }>("x.signage.slideCreate", poster, staff(member));
    expect(await slideCount()).toBe(before + 1);
    expect(
      (await run<{ slides: unknown[] }>("x.signage.slides", {}, staff(member))).slides,
    ).toHaveLength(before + 1);
  });

  it("are no operation to a customer", async () => {
    const before = await slideCount();
    for (const [tool, input] of [
      ["x.signage.slides", {}],
      ["x.signage.slideCheck", { html: "<p>x</p>" }],
      ["x.signage.slideCreate", poster],
    ] as const) {
      expect((await refusal(run(tool, input, outside(customer)))).code, tool).toBe(
        "unknown_operation",
      );
    }
    expect(await slideCount()).toBe(before);
  });

  it("change and remove a slide by its own id: another record, or none, is not found", async () => {
    const person = await run<{ id: string }>(
      "person.create",
      { displayName: "Not a slide" },
      staff(admin),
    );
    for (const id of [person.id, "rec_01NOTASLIDE0000000000000000"]) {
      for (const [tool, input] of [
        ["x.signage.slideUpdate", { id, title: "Changed" }],
        ["x.signage.slideRemove", { id }],
      ] as const) {
        const refused = await refusal(run(tool, input, staff(admin)));
        expect(refused.inner ?? refused.code, `${tool} ${id}`).toMatch(/not_found/);
      }
    }
    const still = await run<{ displayName: string }>("person.get", { id: person.id }, staff(admin));
    expect(still.displayName).toBe("Not a slide");
  });
});

describe("what a screen reads is a screen's", () => {
  it("is no operation to staff, an admin included", async () => {
    for (const tool of ["x.signage.slidesView", "x.signage.homeView", "x.signage.idleView"]) {
      for (const user of [admin, member]) {
        expect((await refusal(run(tool, {}, staff(user)))).code, `${tool} ${user.role}`).toBe(
          "unknown_operation",
        );
      }
    }
  });
});
