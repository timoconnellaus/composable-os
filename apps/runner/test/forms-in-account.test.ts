// Stage 187 (ADR 2476): a form shown in Account. The Forms pack in the real host, its automations
// run:
//   - a signed-in customer has the section, and the form in it, only while there is one they may
//     answer: not a draft, not one for staff, not one that isn't shown there;
//   - an answer to a form set to make tasks is a task for whoever is told, which names the form and
//     nothing that was written; a form not set to makes none.
import {
  type ActingUser,
  invokeByName,
  memoryEventSink,
  type OutsideInvocationContext,
  refreshSchemaRegistry,
} from "@composable-os/core";
import { env } from "@composable-os/db/testing/env";
import { beforeAll, describe, expect, it } from "vitest";
import { automationHost } from "../src/automations/host.ts";
import { dispatch, runWorkflows, withEvents } from "./automation-fixture.ts";
import { rawSql } from "./database.ts";
import { createAdmin, db, newCustomer, refusal, unique } from "./helpers.ts";
import { hostWith } from "./pack-files.ts";

const extensionHost = hostWith("forms");
let admin: ActingUser;
const run = async <T>(name: string, input: unknown): Promise<T> =>
  (await withEvents<T>(admin, name, input, { extensionHost })).result;

type Customer = Awaited<ReturnType<typeof newCustomer>>["principal"];
let priya: Customer;
/** As a signed-in customer, with every automation it sets off run to its end. */
async function as<T>(principal: Customer, name: string, input: unknown): Promise<T> {
  const events = memoryEventSink();
  const result = await invokeByName(name, input, {
    principal,
    db,
    extensionHost,
    automationHost: automationHost(env),
    events,
  } as OutsideInvocationContext);
  await runWorkflows(() => dispatch(events.messages));
  return result as T;
}

/** As staff, with every automation it sets off run to its end. */
async function heard(name: string, input: unknown): Promise<void> {
  const { messages } = await withEvents(admin, name, input, { extensionHost });
  await runWorkflows(() => dispatch(messages));
}

const questions = {
  items: [{ kind: "text", key: "said", label: "What would you like to tell us?" }],
};
async function form(values: Record<string, unknown>, status = "open") {
  const title = unique("Feedback");
  const { id } = await run<{ id: string }>("record.create", {
    object: "forms.form",
    values: { title, kind: "feedback", questions, answeredBy: "customers", ...values },
  });
  if (status === "open") {
    await run("record.update", { object: "forms.form", id, values: { status } });
    await run("record.publish", { object: "forms.form", id });
  }
  return { id, title };
}
const listed = async () =>
  (await as<{ items: { slug: string; title: string }[] }>(priya, "x.forms.accountForms", {})).items;
const sections = async () =>
  (await as<{ sections: { key: string }[] }>(priya, "me.portal", {})).sections.map((s) => s.key);
const tasks = (title: string) =>
  rawSql.all<{ title: string; assignee_id: string | null; status: string }>(
    "SELECT title, assignee_id, status FROM core_task WHERE title = ?",
    title,
  );

beforeAll(async () => {
  admin = await createAdmin();
  await run("extension.install", { id: "forms", shipped: true });
  await refreshSchemaRegistry(db.query);
  priya = (
    await newCustomer(
      { actor: "human", user: admin, origin: { surface: "ui" }, db, extensionHost },
      "account",
    )
  ).principal;
}, 120_000);

describe("a form shown in Account", { timeout: 60_000 }, () => {
  it("is there only while the customer may answer it, and so is its section", async () => {
    await form({ inAccount: true }, "draft");
    await form({ inAccount: true, answeredBy: "staff" });
    await form({});
    expect(await listed()).toEqual([]);
    expect(await sections()).not.toContain("forms.feedback");

    const shown = await form({ inAccount: true, answeredBy: "public" });
    expect(await listed()).toEqual([{ slug: expect.any(String), title: shown.title }]);
    expect(await sections()).toContain("forms.feedback");

    await run("record.update", {
      object: "forms.form",
      id: shown.id,
      values: { status: "closed" },
    });
    expect(await listed()).toEqual([]);
    expect(await sections()).not.toContain("forms.feedback");
  });

  it("the public has no such list, and nobody reaches the host's part without the pack", async () => {
    const visitor = {
      principal: { kind: "public" },
      db,
      extensionHost,
    } as OutsideInvocationContext;
    await refusal(invokeByName("x.forms.accountForms", {}, visitor));
    await refusal(as(priya, "intake.account", { object: "forms.form" }));
  });

  it("makes a task for whoever is told, naming the form and nothing that was written", async () => {
    const complaint = await form({ inAccount: true, makesTask: true, notify: admin.id });
    const quiet = await form({ inAccount: true });
    for (const { title } of [complaint, quiet]) {
      const slug = (await listed()).find((f) => f.title === title)?.slug;
      const open = await as<{ id: string; version: number }>(priya, "x.forms.form", { slug });
      await as(priya, "x.forms.submit", {
        id: open.id,
        version: open.version,
        answers: { said: "The showers were cold again." },
        via: "app",
      });
    }
    expect(await tasks(`Answer: ${complaint.title}`)).toEqual([
      { title: `Answer: ${complaint.title}`, assignee_id: admin.id, status: "open" },
    ]);
    expect(await tasks(`Answer: ${quiet.title}`)).toEqual([]);
    const told = await rawSql.first<{ n: number }>(
      "SELECT count(*)::int AS n FROM core_task WHERE title LIKE '%showers%' OR notes LIKE '%showers%'",
    );
    expect(told?.n).toBe(0);
    const links = await rawSql.all<{ record_id: string }>(
      "SELECT l.record_id FROM core_task_links l JOIN core_task t ON t.id = l.task_id WHERE t.title = ?",
      `Answer: ${complaint.title}`,
    );
    expect(links.map((l) => l.record_id)).toContain(priya.personId);
  });

  it("answers a person says aren't spam get their task then, once", async () => {
    const complaint = await form({ inAccount: true });
    const slug = (await listed()).find((f) => f.title === complaint.title)?.slug;
    const open = await as<{ id: string; version: number }>(priya, "x.forms.form", { slug });
    const answers = { said: "The showers were cold." };
    await as(priya, "x.forms.submit", {
      id: open.id,
      version: open.version,
      answers,
      via: "app",
    });
    const [kept] = (
      await run<{ items: { id: string }[] }>("record.list", {
        object: "forms.submission",
        filter: { field: "form", op: "eq", value: complaint.id },
      })
    ).items;
    await heard("record.update", {
      object: "forms.form",
      id: complaint.id,
      values: { makesTask: true },
    });
    const title = `Answer: ${complaint.title}`;
    await heard("x.forms.markSpam", { submissionId: kept?.id });
    expect(await tasks(title)).toEqual([]);
    await heard("x.forms.notSpam", { submissionId: kept?.id });
    expect(await tasks(title)).toHaveLength(1);
    await heard("x.forms.markSpam", { submissionId: kept?.id });
    await heard("x.forms.notSpam", { submissionId: kept?.id });
    expect(await tasks(title)).toHaveLength(1);
  });
});
