// A pack run in the host process (ADR 2600), against the real pack: when it runs there, when it
// runs in the sandbox all the same, and that the caller, the run history and the permissions are
// what they were. How it behaves when its code goes wrong is in-host-faults.test.ts; the pack's
// own suite runs both ways (scripts/test.mjs).
import {
  type ActingUser,
  installShippedExtensions,
  invokeByName,
  seedRecordId,
} from "@composable-os/core";
import type { Sandbox } from "@composable-os/db/sandbox";
import { env } from "@composable-os/db/testing/env";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { IN_HOST_PACKS, inHostFaults } from "../scripts/in-host-packs.mjs";
import { inHostProblem, inHostWorker, namedInHost } from "../src/executor/in-host.ts";
import { extensionHost } from "../src/runner.ts";
import { rawSql } from "./database.ts";
import { context, createAdmin, extensionRow, install, source, unique } from "./helpers.ts";

const NB = seedRecordId("deals", "pipeline", "newBusiness");
let admin: ActingUser;

/** The tool workers the sandbox was asked for. */
const asked: string[] = [];
const loader: Sandbox = {
  get(id, code) {
    if (id?.startsWith("ext:")) asked.push(id);
    return (env.SANDBOX as unknown as Sandbox).get(id, code);
  },
  load: (code) => (env.SANDBOX as unknown as Sandbox).load(code),
};
const hostWith = (packs: string) =>
  extensionHost({ ...env, COS_IN_HOST_PACKS: packs } as unknown as Env, { loader });
const metrics = (packs: string) =>
  invokeByName(
    "x.deals.stageMetrics",
    { pipelineId: NB },
    context(admin, { extensionHost: hostWith(packs) }),
  );
const lastRun = async () => {
  const [row] = await rawSql.all<Record<string, unknown>>(
    "SELECT outcome, name, user_id, actor, sandbox_cold, logs::text AS logs, operations::text AS operations FROM core_extension_runs WHERE extension_id = 'deals' AND kind = 'tool' ORDER BY id DESC LIMIT 1",
  );
  return row as Record<string, string | boolean | null>;
};

beforeAll(async () => {
  admin = await createAdmin();
  await installShippedExtensions({ db: env.DB, host: hostWith("") });
  await invokeByName(
    "record.create",
    { object: "deals.deal", values: { name: "One", pipeline: NB } },
    context(admin),
  );
});
beforeEach(() => {
  asked.length = 0;
});

describe("where a pack runs", () => {
  it("runs in the sandbox until the deployment names it, and there again once it does not", async () => {
    const before = await metrics("");
    expect(asked).toHaveLength(1);
    expect((await lastRun()).sandbox_cold).not.toBeNull();

    const inHost = await metrics("deals");
    expect(asked).toHaveLength(1);
    expect(inHost).toEqual(before);

    expect(await metrics("")).toEqual(before);
    expect(asked).toHaveLength(2);
  });

  it("keeps the same run history: the caller, the calls and the logs", async () => {
    await metrics("");
    const sandboxed = await lastRun();
    await metrics(" deals , ");
    const inHost = await lastRun();
    const calls = (row: typeof inHost) =>
      (JSON.parse(String(row.operations)) as { operation: string; ok: boolean }[]).map((o) => [
        o.operation,
        o.ok,
      ]);
    expect(inHost).toMatchObject({ outcome: "ok", name: "stageMetrics", user_id: admin.id });
    expect(calls(inHost)).toEqual(calls(sandboxed));
    expect(calls(inHost)).toEqual([
      ["query.sql", true],
      ["query.sql", true],
    ]);
    expect(String(inHost.logs)).toContain("stage metrics");
    // The sandbox's numbers are the sandbox's: there are none.
    expect(inHost.sandbox_cold).toBeNull();
  });

  it("never runs an extension written in the app there, whatever the setting names", async () => {
    const id = unique("mine").slice(0, 24);
    await install(
      admin,
      id,
      source(
        id,
        `tools: { ping: defineTool({ description: "Returns pong for the setting's test.", input: z.object({}), output: z.string(), handler: async () => "pong" }) },`,
      ),
    );
    const ctx = context(admin, { extensionHost: hostWith(`deals,${id}`) });
    expect(await invokeByName(`x.${id}.ping`, {}, ctx)).toBe("pong");
    expect(asked).toHaveLength(1);
    expect(namedInHost({ COS_IN_HOST_PACKS: `deals,${id}` }, id)).toBe(false);
  });

  it("asks that the installed version is the release's own source", async () => {
    const on = { ...env, COS_IN_HOST_PACKS: "deals" } as unknown as Env;
    const { commit_oid: commit } = await extensionRow("deals");
    const worker = (installed: { source: string; commit: string }) =>
      inHostWorker(on, { id: "deals", ...installed }, ["ops"]);
    expect(await worker({ source: "shipped", commit })).not.toBeNull();
    // Ejected, or written in the app under the pack's id.
    expect(await worker({ source: "runtime", commit })).toBeNull();
    // A version nobody has.
    expect(await worker({ source: "shipped", commit: "f".repeat(40) })).toBeNull();
    // An earlier release's version, whose source is not this one's.
    await rawSql.run(
      "INSERT INTO core_extension_version SELECT (jsonb_populate_record(v, jsonb_build_object('version_id', repeat('a', 40), 'source_hash', repeat('b', 64), 'parent', version_id))).* FROM core_extension_version v WHERE extension_id = 'deals' AND version_id = ?",
      commit,
    );
    const warned = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    expect(await worker({ source: "shipped", commit: "a".repeat(40) })).toBeNull();
    expect(await worker({ source: "shipped", commit: "a".repeat(40) })).toBeNull();
    expect(
      warned.mock.calls.flat().filter((line) => /runs in the sandbox/.test(line)),
    ).toHaveLength(1);
    warned.mockRestore();
  });

  it("says which named packs still run in the sandbox", () => {
    expect(inHostProblem(undefined)).toBeNull();
    expect(inHostProblem("deals")).toBeNull();
    expect(inHostProblem("deals,constructor,nope")).toMatch(/names constructor, nope,/);
    expect(namedInHost({ COS_IN_HOST_PACKS: "constructor" }, "constructor")).toBe(false);
  });
});

describe("what a pack's source must keep to in the host", () => {
  const faults = (text: string) => inHostFaults({ "index.ts": text });

  it("passes the packs on the list, and ordinary code", () => {
    expect(IN_HOST_PACKS).toContain("deals");
    expect(
      faults(`import { z } from "@composable-os/sdk";
const by = <T extends object>(rows: T[]) => new Map(rows.map((r) => [JSON.stringify(r), r]));
export const at = (d: Date) => Object.entries({ d: d.toISOString(), process: 1 }).length + by([]).size;
export const kind = z.string();`),
    ).toEqual([]);
  });

  it.each([
    ["process.env.SECRET", "uses process"],
    ["fetch('https://example.com')", "uses fetch"],
    ["globalThis.x = 1", "uses globalThis"],
    ["console.log(1)", "uses console"],
    ["setTimeout(() => 1, 1)", "uses setTimeout"],
    ["new Function('return 1')()", "uses Function"],
    ["(() => 1).constructor('return 1')()", "reads .constructor"],
    ["({})['__proto__']", 'reads ["__proto__"]'],
    ["Array.prototype", "reads .prototype"],
    ["Object.setPrototypeOf({}, null)", "uses Object.setPrototypeOf"],
    ["Math.max = () => 1", "changes Math.max"],
    ["delete JSON.parse", "deletes JSON.parse"],
    ["import('./other.ts')", "loads a module while it runs"],
    ["Object.assign(Math, {})", "changes Math"],
    ["Math.max++", "changes Math.max"],
    ["[Math.max] = [1]", "changes Math.max"],
    ["({ a: [Math.max = 1] } = { a: [] })", "changes Math.max"],
    ["for (JSON.parse of [1]) {}", "changes JSON.parse"],
    ["(Math as { max: unknown }).max = 1", "changes (Math as"],
    ["const m = Math", "hands on Math"],
    ["((process: number) => process)(1); process.exit()", "uses process"],
    ['export { setGlossary } from "@composable-os/sdk"', "passes on another module's exports"],
    ['export * from "@composable-os/sdk"', "passes on another module's exports"],
  ])("refuses %s", (code, message) => {
    expect(faults(`export const x = 1;\n${code};`).join("\n")).toContain(`index.ts:2: ${message}`);
  });

  it.each([
    ["z.config({})", "uses z.config"],
    ["z.core.config({})", "uses z.core"],
    ["z.globalRegistry.clear()", "uses z.globalRegistry"],
    ["z['config']({})", "hands on z"],
    ["const { config } = z", "hands on z"],
    ["z.string = z.number", "changes z.string"],
    ["Object.assign(addDays, {})", "changes addDays"],
    ["FIELD_TYPES.push('x')", "changes FIELD_TYPES"],
  ])("refuses a change to the host's copy of the SDK: %s", (code, message) => {
    const from = 'import { addDays, FIELD_TYPES, z } from "@composable-os/sdk";';
    expect(faults(`${from}\n${code};`).join("\n")).toContain(`index.ts:2: ${message}`);
  });

  it("leaves a pack's own names alone", () => {
    expect(
      faults(`import { rows } from "./rows.ts";
export function own() { const Math = { max: 1 }; Math.max = 2; rows.push(Math); return Math; }`),
    ).toEqual([]);
  });

  it("refuses what sets the whole process's words", () => {
    expect(faults(`import { setGlossary } from "@composable-os/sdk";`)).toHaveLength(1);
    expect(faults(`import * as sdk from "@composable-os/sdk";`)).toHaveLength(1);
  });
});
