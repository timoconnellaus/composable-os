// ADR 1420: Build is a product's to turn off (`build: false`, as the gym product does). Then, for
// a business of that product, every `build.*` operation is refused for everyone, the builder
// included, while saved views and dashboards are made as before, by a person and by the Assistant,
// and what the business published through Build stays. A product that leaves `build` out has
// Build. The Assistant is told of no Build to hand to.

import { afterEach, beforeAll, describe, expect, it } from "vitest";
import {
  type ActingUser,
  assistantInstructions,
  coreRegistry,
  invoke,
  invokeByName,
  isBuildOperation,
} from "../src/index.ts";
import {
  BUILD_OFF_MESSAGE,
  currentProduct,
  PRODUCT_VAR,
  parseBespokeProduct,
  productHasBuild,
  setDeployedProduct,
} from "../src/product.ts";
import { rawSql } from "./database.ts";
import { context, createUser, refusal, unique } from "./helpers.ts";

let owner: ActingUser;
let member: ActingUser;

const person = (user: ActingUser) => context(user);
const assistant = (user: ActingUser) =>
  context(user, { actor: "assistant", origin: { surface: "assistant", sessionId: "t" } });
const builder = (user: ActingUser) =>
  context(user, { actor: "assistant", origin: { surface: "build", sessionId: "build" } });

/** A deployment of a product that turns Build off (the gym), and one that does not. */
const off = () => setDeployedProduct({ [PRODUCT_VAR]: "gym" });
const on = () => setDeployedProduct({ [PRODUCT_VAR]: "fixture" });

const spec = { type: "board", object: "task", groupBy: "status" } as const;

beforeAll(async () => {
  owner = await createUser("admin");
  member = await createUser("member");
});

afterEach(() => setDeployedProduct(null));

describe("a product's Build switch", () => {
  it("is on unless the product says no: off for the gym, on for the others and for none", async () => {
    await off();
    expect(currentProduct()?.id).toBe("gym");
    expect(productHasBuild()).toBe(false);
    await on();
    expect(productHasBuild()).toBe(true);
    await setDeployedProduct({ [PRODUCT_VAR]: "crm" });
    expect(productHasBuild()).toBe(true);
    // No product at all: the menu is built from the packs' suggestions, and Build is there.
    await setDeployedProduct({ [PRODUCT_VAR]: "salon" });
    expect(currentProduct()).toBeNull();
    expect(productHasBuild()).toBe(true);
  });

  it("is read from a bespoke product too, which may say only true or false", () => {
    const studio = {
      id: "studio",
      label: "Studio",
      packs: [],
      menu: {
        places: [{ key: "today", label: "Today", icon: "sun", holds: [{ core: "today" }] }],
        menus: { admin: ["today"] },
      },
    };
    const parsed = parseBespokeProduct({ ...studio, build: false });
    expect(typeof parsed === "string" ? parsed : parsed.build).toBe(false);
    expect(parseBespokeProduct({ ...studio, build: "no" })).toBe("its build is not true or false");
  });
});

describe("with Build off", () => {
  it("refuses every build operation, for the owner and for the builder", async () => {
    await off();
    const names = coreRegistry
      .list()
      .map((op) => op.name)
      .filter(isBuildOperation);
    // The draft, the preview, Publish, History, the allowance: all of Build's own.
    expect(names).toEqual(
      expect.arrayContaining([
        "build.draft",
        "build.change",
        "build.publish",
        "build.history",
        "build.preview",
        "build.usage",
        "build.extension",
      ]),
    );
    for (const name of names) {
      for (const caller of [person(owner), builder(owner)]) {
        const refused = await refusal(invokeByName(name, {}, caller));
        expect(refused.code, name).toBe("forbidden");
        expect(refused.message, name).toBe(BUILD_OFF_MESSAGE);
      }
    }
    // Nothing was started: no draft row.
    const drafts = await rawSql.all<{ n: number }>(
      "SELECT count(*)::int AS n FROM core_build_draft",
    );
    expect(drafts[0]?.n).toBe(0);
  });

  it("keeps saved views and dashboards: a person and the Assistant make and change them", async () => {
    await off();
    const mine = await invoke("view.create", { name: unique("Mine "), spec }, person(member));
    const shared = await invoke(
      "view.create",
      { name: unique("Team board "), spec, shared: true },
      person(owner),
    );
    expect(shared).toMatchObject({ shared: true, ownerId: owner.id });
    const renamed = await invoke(
      "view.update",
      { id: shared.id, name: "Team board, renamed" },
      person(owner),
    );
    expect(renamed.name).toBe("Team board, renamed");
    const listed = (await invoke("view.list", { object: "task" }, person(member))).items.map(
      (v) => v.id,
    );
    expect(listed).toEqual(expect.arrayContaining([mine.id, shared.id]));

    const title = unique("Sales ");
    const board = await invoke("dashboard.create", { title, shared: true }, person(owner));
    const seen = await invoke("dashboard.get", { id: board.id }, person(member));
    expect(seen.title).toBe(title);

    // The Assistant makes them itself, where it handed them to Build before.
    const byAssistant = await invoke(
      "view.create",
      { name: unique("By the assistant "), spec, shared: true },
      assistant(owner),
    );
    expect(byAssistant.shared).toBe(true);
    const boardByAssistant = await invoke(
      "dashboard.create",
      { title: unique("By the assistant "), shared: true },
      assistant(owner),
    );
    expect(boardByAssistant.id).toBeTruthy();
  });

  it("keeps what was published through Build, and Build's own rows, when it is turned off", async () => {
    await on();
    await invoke("build.discard", {}, person(owner));
    const title = unique("Published ");
    await invokeByName(
      "build.change",
      { operation: "dashboard.create", input: { title, shared: true } },
      builder(owner),
    );
    const draft = await invoke("build.draft", {}, person(owner));
    await invoke("build.publish", { through: draft.changes.at(-1)?.seq ?? 0 }, person(owner));
    const waiting = unique("Waiting ");
    await invokeByName(
      "build.change",
      { operation: "dashboard.create", input: { title: waiting, shared: true } },
      builder(owner),
    );

    await off();
    // The published dashboard is the business's, like any other.
    const live = await rawSql.all<{ id: string }>(
      "SELECT id FROM core_dashboards WHERE title = ?",
      title,
    );
    expect(live).toHaveLength(1);
    const opened = await invoke("dashboard.get", { id: live[0]?.id ?? "" }, person(member));
    expect(opened.title).toBe(title);
    // The draft and the history are kept, untouched and unreachable: nothing is dropped.
    expect((await refusal(invoke("build.draft", {}, person(owner)))).code).toBe("forbidden");
    const kept = await rawSql.all<{ drafts: number; versions: number }>(
      "SELECT (SELECT count(*)::int FROM core_build_draft) AS drafts, (SELECT count(*)::int FROM core_build_version) AS versions",
    );
    expect(kept[0]).toEqual({ drafts: 1, versions: 1 });

    // Turned on again, the draft is where it was left.
    await on();
    const again = await invoke("build.draft", {}, person(owner));
    expect(again.changes.map((c) => c.words)).toEqual([`New dashboard: ${waiting}`]);
    expect(again.versions).toBe(1);
    await invoke("build.discard", {}, person(owner));
  });
});

describe("the Assistant's instructions", () => {
  const input = { name: "Sam", user: { name: "Ada", role: "admin" } };

  it("hand a design request to Build where the business has it", () => {
    for (const text of [
      assistantInstructions(input),
      assistantInstructions({ ...input, build: true }),
    ]) {
      expect(text).toContain("[Open Build](/build?ask=");
    }
  });

  it("name no Build where the product turns it off, and say views and dashboards are made here", () => {
    const text = assistantInstructions({ ...input, build: false });
    expect(text).not.toContain("/build");
    expect(text).not.toMatch(/\bBuild\b/);
    expect(text).toContain("view.create");
    expect(text).toContain("dashboard.create");
  });
});
