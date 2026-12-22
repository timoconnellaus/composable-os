// Host modules from the sandbox (stage 73 step 7, criterion 8): an extension tool running in the
// sandbox reaches a gatekeeper of the connections process through its `codemode:<gatekeeper>`
// host module and the door, as the extension principal; one the host does not offer is left out
// of `availableVendors`, refused at the call, and a runtime extension that declares it fails its
// check and install with the reason. Real Postgres, the local sandbox, the connections process in
// process with the fake provider.

import { type ActingUser, invokeByName } from "@composable-os/core";
import { env } from "@composable-os/db/testing/env";
import { beforeAll, describe, expect, it } from "vitest";
import { fakeProviderStub } from "../src/connections/modules/fake.ts";
import { integrationRuntime } from "../src/integrations/runtime.ts";
import { connectFake } from "./fake-connection.ts";
import { context, createAdmin, install, refusal, unique } from "./helpers.ts";

const integrations = integrationRuntime(env);

/** An extension whose tool asks `gatekeeper` for its connections, then searches a mailbox. */
function probe(id: string, modules: string[]): Record<string, string> {
  return {
    "index.ts": `import { defineExtension, defineTool, z } from "@composable-os/sdk";

export default defineExtension({
  id: "${id}",
  version: "1.0.0",
  contractVersion: 1,
  label: "Gatekeeper probe",
  permissions: { read: [], write: [], modules: ${JSON.stringify(modules)} },
  tools: {
    search: defineTool({
      description: "Lists a gatekeeper's connections and searches the first one's mailbox.",
      input: z.object({ gatekeeper: z.string(), query: z.string() }),
      output: z.object({ connections: z.array(z.string()), found: z.unknown() }),
      async handler({ gatekeeper, query }, ctx) {
        const module = ctx.gatekeeper(gatekeeper as "fake");
        const connections = await module.connections();
        const first = connections[0];
        const found = first ? await module.call(first.id, "MAILBOX", "searchMessages", query) : null;
        return { connections: connections.map((c) => c.id), found };
      },
    }),
    callBlind: defineTool({
      description: "Calls a gatekeeper without listing its connections first.",
      input: z.object({ gatekeeper: z.string() }),
      output: z.object({ code: z.string(), message: z.string() }),
      async handler({ gatekeeper }, ctx) {
        try {
          await ctx.gatekeeper(gatekeeper as "fake").call("any", "MAILBOX", "searchMessages", "x");
          return { code: "ok", message: "" };
        } catch (error) {
          const e = error as { code?: string; message?: string };
          return { code: String(e.code), message: String(e.message) };
        }
      },
    }),
  },
});
`,
  };
}

let admin: ActingUser;
let address: string;

const op = <T>(name: string, input: unknown) =>
  invokeByName(name, input, { ...context(admin), integrations }) as Promise<T>;

beforeAll(async () => {
  admin = await createAdmin();
  await op("integration.setVendor", { vendor: "fake", enabled: true });
  address = `${unique("probe")}@fake.test`;
  const connection = await connectFake(op, address, "org");
  await op("connection.bindResource", { id: connection, url: `fake://mailbox/${address}` });
  await fakeProviderStub(env, address).putMessage({
    id: unique("m"),
    messageId: `<${unique("m")}@fake.test>`,
    from: { email: "ada@fake.test" },
    to: [{ email: address }],
    subject: "Quarterly figures",
    text: "Attached.",
    sentAt: new Date().toISOString(),
  });
});

describe("what is offered", () => {
  it("lists the moved gatekeepers and leaves out those with no module or no settings", async () => {
    const offered = await integrations.availableVendors();
    expect(offered).toEqual(expect.arrayContaining(["fake", "webhook", "email-send", "payments"]));
    // No module in the connections process (decision 29: deleted, not ported).
    for (const vendor of ["websearch", "slack", "mcp", "zoominfo"]) {
      expect(offered).not.toContain(vendor);
    }
    // A module whose provider's settings are not set here.
    expect(offered).not.toContain("google");
  });
});

describe("a tool in the sandbox", () => {
  it("reaches a moved gatekeeper through its host module", async () => {
    const id = unique("gkok");
    await install(admin, id, probe(id, ["fake"]));
    const result = await op<{ connections: string[]; found: unknown }>(`x.${id}.search`, {
      gatekeeper: "fake",
      query: "Quarterly",
    });
    expect(result.connections).toHaveLength(1);
    expect(JSON.stringify(result.found)).toContain("Quarterly figures");
  });

  it("is refused a gatekeeper the host does not offer, with the reason", async () => {
    // Installed before what is offered changed (here: installed without a host to ask).
    const id = unique("gkno");
    // Microsoft and Google are modules of the process, offered only with their provider's app
    // (none here). The deleted gatekeepers are no host module at all (stage 73 step 9).
    await install(admin, id, probe(id, ["fake", "microsoft", "google"]));
    for (const gatekeeper of ["microsoft", "google"]) {
      const blind = await op<{ code: string; message: string }>(`x.${id}.callBlind`, {
        gatekeeper,
      });
      expect(blind.code).toBe("forbidden");
      expect(blind.message).toContain(`codemode:${gatekeeper} is not available`);
      const listed = await refusal(op(`x.${id}.search`, { gatekeeper, query: "x" }));
      expect(listed.message).toMatch(/is not offered on this host/);
    }
    // The offered one still answers in the same extension.
    const fake = await op<{ connections: string[] }>(`x.${id}.search`, {
      gatekeeper: "fake",
      query: "Quarterly",
    });
    expect(fake.connections).toHaveLength(1);
  });
});

describe("a runtime extension that declares a gatekeeper not offered", () => {
  it("fails its check and its install, naming the module", async () => {
    const id = unique("gkdecl");
    const files = probe(id, ["fake", "google"]);
    const checked = await op<{
      ok: boolean;
      issues: { code: string; path: string; message: string }[];
    }>("extension.check", { id, files });
    expect(checked.ok).toBe(false);
    expect(checked.issues).toEqual([
      expect.objectContaining({
        code: "not_offered",
        path: "permissions.modules.1",
        message: expect.stringContaining(
          "the Google Calendar gatekeeper is not offered on this host",
        ),
      }),
    ]);
    const refused = await refusal(op("extension.install", { id, files }));
    expect(refused.message).toMatch(/permissions\.modules\.1: codemode:google is not available/);
    // One that declares only what is offered installs.
    const ok = unique("gkfine");
    await expect(
      op("extension.install", { id: ok, files: probe(ok, ["fake"]) }),
    ).resolves.toBeTruthy();
  });
});
