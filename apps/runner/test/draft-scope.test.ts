// biome-ignore-all lint/suspicious/noTemplateCurlyInString: the fixture is extension source text; its template literals run in the sandbox.
// The draft scope in the runner (stage 87 step 2, ADR 1091): nothing sends from a draft. An
// automation on the preview copy that sends an email through its bound connection runs, on the
// copy, in a Workflow stamped as the draft's; its send is refused at the integration host, recorded
// in the copy as "would have sent", and nothing reaches the provider. Live is untouched.
import { introspectWorkflow } from "cloudflare:test";
import { env, exports } from "cloudflare:workers";
import { type ActingUser, invokeByName } from "@composable-os/core";
import { createCrmDb } from "@composable-os/db";
import { previewCopyOf, wouldHaveSent } from "@composable-os/db/client-draft";
import { beforeAll, describe, expect, it } from "vitest";
import { automationHost } from "../src/automations/host.ts";
import { fakeProviderStub } from "../src/integrations/fake.ts";
import { integrationRuntime } from "../src/integrations/runtime.ts";
import { setPreset } from "./automation-fixture.ts";
import { connectFake } from "./fake-connection.ts";
import { context, createAdmin, db, install, unique } from "./helpers.ts";

const EXT = "draftsend";
const ITEM = `${EXT}.item`;
const WELCOME = `${EXT}.welcome`;

const FILES: Record<string, string> = {
  "index.ts": `import { defineAutomation, defineExtension } from "@composable-os/sdk";

export default defineExtension({
  id: "${EXT}",
  version: "1.0.0",
  contractVersion: 1,
  label: "Draft sends",
  objects: {
    item: { label: "Item", plural: "Items", role: "setup", titleField: "name", fields: { name: { type: "text", label: "Name" } } },
  },
  permissions: { read: ["person"], write: [], modules: ["ops", "fake"] },
  automations: {
    welcome: defineAutomation({
      label: "Welcome email",
      description: "Sends a welcome email from the bound mailbox.",
      trigger: { type: "manual", object: "${ITEM}", label: "Send welcome" },
      connections: [{ id: "mailbox", gatekeeper: "fake", purpose: "Send the welcome email" }],
      steps: [{ name: "send" }],
      async run(event, step, ctx) {
        return step.do("send", () =>
          ctx.gatekeeper("fake").call("mailbox", "OUTBOX", "send", {
            to: ["sam@fake.test"],
            subject: \`Welcome \${String(event.record?.data?.name)}\`,
            text: "Hi",
            internal: true,
          }),
        );
      },
    }),
  },
});
`,
};

let admin: ActingUser;
let address: string;

beforeAll(async () => {
  admin = await createAdmin();
  await setPreset("balanced");
  const op = (name: string, input: unknown) =>
    invokeByName(name, input, { ...context(admin), integrations: integrationRuntime(env) });
  await op("integration.setVendor", { vendor: "fake", enabled: true });
  await install(admin, EXT, FILES);
  address = `${unique("owner")}@fake.test`;
  const connection = await connectFake(op, address, "personal");
  await op("connection.bindResource", { id: connection, url: `fake://outbox/${address}` });
  await op("automation.bindConnection", { id: WELCOME, slot: "mailbox", connectionId: connection });
});

describe("nothing sends from a draft", () => {
  it("an automation on the copy that sends an email is refused, recorded, and sends nothing", async () => {
    const copy = previewCopyOf(env);
    if (!copy) throw new Error("the runner's tests bind DRAFT_DB");
    await copy.fill();
    const draft = copy.environment<Env>();
    const draftDb = createCrmDb(draft.DB);
    const inDraft = context(admin, {
      db: draftDb,
      integrations: integrationRuntime(draft),
      automationHost: automationHost(draft),
    });
    await using introspector = await introspectWorkflow(env.AUTOMATION_WORKFLOW);
    await introspector.modifyAll(async (m) => {
      await m.disableSleeps();
      await m.disableRetryDelays();
    });
    const item = (await invokeByName(
      "record.create",
      { object: ITEM, values: { name: "Ada" } },
      inDraft,
    )) as { id: string };
    const { runIds } = (await invokeByName(
      "automation.run",
      { id: WELCOME, object: ITEM, recordIds: [item.id] },
      inDraft,
    )) as { runIds: string[] };
    const runId = runIds[0] as string;
    const [instance] = await introspector.get();
    await instance?.waitForStatus("complete").catch(() => {});

    let run: { status: string; error: string | null } | undefined;
    for (let i = 0; i < 200; i++) {
      run = await draftDb.query
        .selectFrom("core_automation_runs")
        .select(["status", "error"])
        .where("id", "=", runId)
        .executeTakeFirst();
      if (run && !["running", "queued", "pending"].includes(run.status)) break;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    // The run is the copy's: it never reached live.
    expect(
      await db.query
        .selectFrom("core_automation_runs")
        .select("id")
        .where("id", "=", runId)
        .executeTakeFirst(),
    ).toBeUndefined();
    expect(run?.status).toBe("failed");
    expect(run?.error).toMatch(/would have sent/);
    const refused = await wouldHaveSent(draft.DB);
    expect(refused.map((r) => r.words)).toContain(
      'would have sent: send to sam@fake.test ("Welcome Ada")',
    );
    // Nothing reached the provider, and live recorded nothing.
    expect(await fakeProviderStub(env, address).sent()).toEqual([]);
    expect(await wouldHaveSent(env.DB)).toEqual([]);
  });
});

describe("the runner's draft entry", () => {
  it("runs a method in the draft scope of a single-client deployment, and only a runner method", async () => {
    const runner = exports.default as unknown as {
      callDraft(method: string, args: unknown[]): Promise<unknown>;
    };
    // Through an async function: an RPC promise awaited by `expect` alone is reported unhandled.
    const call = async (method: string) => runner.callDraft(method, []);
    await expect(call("ping")).resolves.toMatchObject({ ok: true });
    await expect(call("callAs")).rejects.toThrow(/not one of the runner's methods/);
  });
});
