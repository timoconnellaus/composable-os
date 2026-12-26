// A pack run in the host process on a host of two clients (ADR 2600): one module, one process, and
// each client's runs read and record only its own. In the sandbox the two had a function each;
// here what keeps them apart is the run's own host object and the client scope each call enters.
import { type ActingUser, invokeByName, newId, seedRecordId } from "@composable-os/core";
import { environmentFor } from "@composable-os/db/client-environment";
import { env } from "@composable-os/db/testing/env";
import { setUpTwoClients, TWO_CLIENTS } from "@composable-os/db/testing/two-clients";
import { asD1, twoClientRegistryDb } from "@composable-os/db/testing/two-clients-db";
import { defineExtension, defineTool, z } from "@composable-os/sdk";
import { beforeAll, describe, expect, it } from "vitest";
import { inClientScope } from "../src/client-scope.ts";
import { IN_HOST_MODULES } from "../src/generated/in-host.ts";
import { ClientRunner, extensionHost } from "../src/runner.ts";

const { a, b } = TWO_CLIENTS;
const NB = seedRecordId("deals", "pipeline", "newBusiness");
type Client = { env: Env; admin: ActingUser };
const clients = {} as Record<"a" | "b", Client>;

function call<T>(client: Client, name: string, input: unknown): Promise<T> {
  return inClientScope(client.env, () =>
    invokeByName(name, input, {
      actor: "human",
      user: client.admin,
      origin: { surface: "ui" },
      db: client.env.DB,
      extensionHost: extensionHost(client.env),
    }),
  ) as Promise<T>;
}

async function setUp(id: string): Promise<Client> {
  const found = await environmentFor(env as unknown as Env, id);
  if (!found.served) throw new Error(`${id} is not served`);
  const admin = { id: newId("user"), email: `admin@${id}.test`, name: id, role: "admin" } as const;
  const now = new Date().toISOString();
  await asD1(found.env.DB)
    .prepare(
      "INSERT INTO core_user (id, name, email, email_verified, created_at, updated_at, role) VALUES (?, ?, ?, TRUE, ?, ?, 'admin')",
    )
    .bind(admin.id, id, admin.email, now, now)
    .run();
  const clientEnv = found.env as unknown as Env;
  await inClientScope(clientEnv, () => new ClientRunner(clientEnv).installShipped());
  return { env: clientEnv, admin };
}

const savesTogether = defineExtension({
  id: "deals",
  version: "0.0.0",
  contractVersion: 1,
  tools: {
    stageMetrics: defineTool({
      description: "Saves two tasks as one unit, for the two-client test.",
      risk: "write",
      input: z.object({ pipelineId: z.string() }),
      output: z.any(),
      async handler({ pipelineId: words }, ctx) {
        await ctx.together(async (ops) => {
          await ops.call("task.create", { title: `${words} 1` });
          // Long enough for the other client's to be open at the same time.
          await new Promise((resolve) => setTimeout(resolve, 100));
          await ops.call("task.create", { title: `${words} 2` });
          if (words.startsWith("undo")) throw new Error("undone here");
        });
        return {
          pipelineId: words,
          stages: [],
          velocity: { won: 0, avgDaysToWin: null, wonValue: 0 },
        };
      },
    }),
  },
});

beforeAll(async () => {
  await setUpTwoClients(env);
  // Both before either is served: the host keeps the registry it read.
  for (const id of [a.id, b.id]) {
    await twoClientRegistryDb(env)
      .prepare("INSERT INTO registry_settings (client, name, value) VALUES (?, 'COS_PACKS', ?)")
      .bind(id, "deals,jobs,leads")
      .run();
  }
  clients.a = await setUp(a.id);
  clients.b = await setUp(b.id);
  for (const name of ["One", "Two"]) {
    await call(clients.a, "record.create", {
      object: "deals.deal",
      values: { name, pipeline: NB },
    });
  }
}, 120_000);

describe("one pack in the host, two clients", () => {
  it("answers each client from its own records, with their runs side by side", async () => {
    const entered = async (client: Client) => {
      const out = await call<{ stages: { entered: number }[] }>(client, "x.deals.stageMetrics", {
        pipelineId: NB,
      });
      return out.stages.reduce((n, stage) => n + stage.entered, 0);
    };
    const runs = Array.from({ length: 8 }, (_, i) => entered(i % 2 ? clients.b : clients.a));
    expect(await Promise.all(runs)).toEqual([2, 0, 2, 0, 2, 0, 2, 0]);
  });

  it("records each client's runs in its own history, run in the host", async () => {
    for (const client of [clients.a, clients.b]) {
      const { results } = await asD1(client.env.DB)
        .prepare(
          "SELECT user_id, outcome, sandbox_cold FROM core_extension_runs WHERE extension_id = 'deals' AND kind = 'tool'",
        )
        .all<{ user_id: string; outcome: string; sandbox_cold: boolean | null }>();
      expect(results).toEqual(
        Array.from({ length: 4 }, () => ({
          user_id: client.admin.id,
          outcome: "ok",
          sandbox_cold: null,
        })),
      );
    }
  });

  it("saves each client's things together in its own database, side by side", async () => {
    // The pack's module is replaced by one that saves two tasks as one unit (ADR 2601), and gives
    // the second client's up; the installed manifest says the tool may write.
    const modules = IN_HOST_MODULES as Record<string, () => Promise<{ default: unknown }>>;
    const real = modules.deals as () => Promise<{ default: unknown }>;
    modules.deals = async () => ({ default: savesTogether });
    try {
      for (const client of [clients.a, clients.b]) {
        await asD1(client.env.DB)
          .prepare(
            `UPDATE core_extensions SET manifest = jsonb_set(manifest::jsonb, '{tools,stageMetrics,risk}', '"write"')::json WHERE id = 'deals'`,
          )
          .run();
      }
      const asked = (client: Client, words: string) =>
        call(client, "x.deals.stageMetrics", { pipelineId: words }).then(
          () => "kept",
          (error: Error) => error.message,
        );
      expect(
        await Promise.all([
          asked(clients.a, "for a"),
          asked(clients.b, "undo for b"),
          asked(clients.b, "for b"),
        ]),
      ).toEqual(["kept", expect.stringMatching(/undone here/), "kept"]);
      const titles = async (client: Client) =>
        (
          await asD1(client.env.DB)
            .prepare("SELECT title FROM core_task ORDER BY title")
            .all<{ title: string }>()
        ).results.map((row) => row.title);
      expect(await titles(clients.a)).toEqual(["for a 1", "for a 2"]);
      expect(await titles(clients.b)).toEqual(["for b 1", "for b 2"]);
    } finally {
      modules.deals = real;
    }
  });
});
