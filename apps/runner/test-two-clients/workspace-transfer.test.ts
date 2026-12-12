// A client's extension workspace carried by `cos client export` and brought back by `cos client
// import` (stage 87 step 11; ADR 0615, amended 2026-12-03), through the runner's real
// `WorkspaceTransfer` entry and the real `ExtensionWorkspace` objects of a many-client host: only
// the operator's binding reaches it, only while the client is held still, and only with a proof
// of the one transfer; every other call of a held client's workspace is refused as before.
import { createExecutionContext, env, runInDurableObject } from "cloudflare:test";
import { clientObjectName } from "@composable-os/db/client-bindings";
import { runnerCallerProps } from "@composable-os/db/client-entries";
import { environmentFor } from "@composable-os/db/client-environment";
import {
  CLIENT_OBJECT,
  ClientDurableObject,
  type ClientObject,
  refreshOnEachCall,
} from "@composable-os/db/client-objects";
import { operatorCallerProps, PROOF, propsProof } from "@composable-os/db/client-proofs";
import type { ClientId } from "@composable-os/db/registry";
import { addClientRows, beginOperation, readClient } from "@composable-os/db/registry-writes";
import { setUpTwoClients, TWO_CLIENTS } from "@composable-os/db/testing/two-clients";
import { twoClientRegistryDb } from "@composable-os/db/testing/two-clients-db";
import type { TransferFile, WorkspaceFlags } from "@composable-os/db/workspace-transfer";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { WorkspaceTransfer } from "../src/extensions/transfer.ts";
import type { ExtensionWorkspace } from "../src/extensions/workspace.ts";
import { realOf } from "../src/index.ts";

const { a, b, paused, moving } = TWO_CLIENTS;
/** The suite's object-naming key (vitest.two-client.config.ts). */
const KEY = "two-client-suite-binding-key-0123456789abcdef";
const PROPS_KEY = (env as unknown as { COS_PROPS_KEY: string }).COS_PROPS_KEY;
const NEW = "gym-new";
const registry = twoClientRegistryDb(env);
const AUTHOR = { name: "Admin", email: "admin@gym-a.test" };

/** The entry as a binding with `props` reaches it. */
const transferWith = (props: unknown) =>
  new WorkspaceTransfer(
    Object.assign(createExecutionContext(), { props }) as ExecutionContext,
    env as unknown as Env,
  );
const fromOperator = () => transferWith(operatorCallerProps(PROPS_KEY, "live"));

const setStatus = (id: string, status: string) =>
  registry.prepare("UPDATE registry_clients SET status = ? WHERE id = ?").bind(status, id).run();

/** A client's workspace by the name its EXTENSION_WORKSPACE wrapper gives it, raw. */
async function rawWorkspace(id: string): Promise<DurableObjectStub<ExtensionWorkspace>> {
  const record = await readClient(registry, id as ClientId);
  const name = clientObjectName(id as ClientId, record?.secretGeneration ?? "", "workspace", KEY);
  return (
    env as unknown as { EXTENSION_WORKSPACE: DurableObjectNamespace<ExtensionWorkspace> }
  ).EXTENSION_WORKSPACE.getByName(name);
}

/** Every page of `client`'s workspace, as `cos client export` takes it. */
async function exportAll(client: string) {
  const files: TransferFile[] = [];
  let flags: WorkspaceFlags | undefined;
  let cursor: string | null = null;
  for (let page = 0; page < 100; page += 1) {
    const got = await fromOperator().exportPage(client, cursor);
    files.push(...got.files);
    flags ??= got.flags;
    cursor = got.next;
    if (!cursor) break;
  }
  return { files, flags };
}

const text = (files: TransferFile[], path: string) => {
  const found = files.find((f) => f.path === path);
  return found ? new TextDecoder().decode(found.bytes) : undefined;
};

/** Expects `run` to be refused with a message matching `pattern`. */
async function refused(run: () => Promise<unknown>, pattern: RegExp) {
  await expect((async () => run())()).rejects.toThrow(pattern);
}

let versions: { commit: string }[] = [];

beforeAll(async () => {
  await setUpTwoClients(env);
  // gym-a's workspace: two commits of an extension, then an edit not committed yet.
  const found = await environmentFor(env as unknown as Env, a.id);
  if (!found.served) throw new Error("gym-a is not served");
  const workspace = found.env.EXTENSION_WORKSPACE.getByName("workspace");
  await workspace.commit({
    id: "notes",
    files: { "index.ts": "// v1\n", "objects/note.ts": "// a note\n" },
    message: "First",
    author: AUTHOR,
  });
  await workspace.commit({
    id: "notes",
    files: { "index.ts": "// v2\n", "objects/note.ts": "// a note\n" },
    message: "Second",
    author: AUTHOR,
  });
  await workspace.writeFiles({
    id: "notes",
    files: { "index.ts": "// v3, a draft\n" },
    replace: false,
  });
  versions = await workspace.versions("notes");
  expect(versions).toHaveLength(2);
  // The new client an import makes: paused until the import ends, added as imported, its import
  // run open (`cos client import` begins it before it adds the client).
  await beginOperation(registry, "import", NEW, { step: "rows" });
  await addClientRows(registry, {
    id: NEW,
    environment: "live",
    tier: "standard",
    imported: true,
    hostnames: [{ hostname: "gym-new.test", surface: "staff" }],
  });
});

/** A proof of one transfer as `WorkspaceTransfer` mints it, for any client and generation. */
const transferProof = (client: string, generation: string, direction: "export" | "import") =>
  propsProof(env, PROOF.workspaceTransfer, client, generation, direction);

/** A stand-in for a client object's base: keeps `ctx` and `env` (entries.test.ts's `ProbeBase`). */
class ProbeBase {
  ctx: DurableObjectState;
  env: unknown;
  constructor(ctx: DurableObjectState, env: unknown) {
    this.ctx = ctx;
    this.env = env;
  }
}

/** A class with one transfer method, an ordinary one, and an ordinary one that calls the transfer. */
class TransferProbe extends ClientDurableObject(ProbeBase, { transfers: { out: "export" } }) {
  out(_proof: string): string {
    return "carried";
  }
  ordinary(): string {
    return "ran";
  }
  nested(proof: string): string {
    return this.out(proof);
  }
}
refreshOnEachCall(TransferProbe);

const probeOf = async (client: string, generation: string) => {
  const probe = new TransferProbe(
    {
      id: { name: clientObjectName(client as ClientId, generation, "probe", KEY) },
      blockConcurrencyWhile: (run: () => Promise<unknown>) => run(),
    } as unknown as DurableObjectState,
    env,
  );
  const owner = (probe as unknown as Record<symbol, ClientObject<Env>>)[CLIENT_OBJECT];
  return { probe, owner: owner as ClientObject<Env> };
};

afterAll(async () => {
  await setStatus(a.id, "active");
});

describe("carrying a client's extension workspace (stage 87 step 11)", () => {
  it("is offered only to the operator's binding, and only while the client is held still", async () => {
    // No props, or the app's own: refused before anything is read.
    await refused(() => transferWith(undefined).exportPage(a.id, null), /only to the operator/);
    await refused(
      () => transferWith(runnerCallerProps(PROPS_KEY, "live")).exportPage(a.id, null),
      /only to the operator/,
    );
    await refused(
      () => transferWith(operatorCallerProps(PROPS_KEY, "staging")).exportPage(a.id, null),
      /only to the operator/,
    );
    // A client served now is never exported (its writes would be lost) nor imported into.
    await refused(() => fromOperator().exportPage(b.id, null), /only while the client is moving/);
    await refused(
      () => fromOperator().importPage(b.id, { files: [] }),
      /only while the client is paused/,
    );
    // A paused client not added as imported: nothing is imported into it.
    await refused(
      () => fromOperator().importPage(paused.id, { files: [] }),
      /not added as imported/,
    );
    await refused(() => fromOperator().exportPage("gym-none", null), /no client gym-none/);
  });

  it("exports a moving client's repositories, working copies and flags, and refuses every other call meanwhile", async () => {
    await setStatus(a.id, "moving");
    const { files, flags } = await exportAll(a.id);
    // The working copy as it is (the draft), the repository whole (every commit's objects).
    expect(text(files, "extensions/notes/index.ts")).toBe("// v3, a draft\n");
    expect(text(files, "extensions/notes/objects/note.ts")).toBe("// a note\n");
    expect(files.some((f) => f.path.startsWith("extensions/notes/.git/objects/"))).toBe(true);
    expect(flags).toEqual({ ejected: {}, dirty: { notes: true } });
    // The object itself refuses a transfer without the entry's proof, or of the other direction.
    const workspace = await rawWorkspace(a.id);
    await refused(() => workspace.exportTransfer("0".repeat(32), null), /no proof of a transfer/);
    await refused(
      () => workspace.importTransfer("0".repeat(32), { files: [] }),
      /only while the client is paused/,
    );
    // Every ordinary call of the held client's workspace is refused, as before this step (the
    // isolate reads the registry's stamp at most every 10 seconds).
    await new Promise((resolve) => setTimeout(resolve, 10_500));
    await refused(() => workspace.versions("notes"), /not served now/);
    await refused(
      () => workspace.writeFiles({ id: "notes", files: { "x.ts": "" }, replace: false }),
      /not served now/,
    );
  }, 30_000);

  it("refuses a real proof of another client, of another generation, or under another generation's name", async () => {
    // gym-moving is held still (moving): its workspace would take an export with its own proof.
    const held = await rawWorkspace(moving.id);
    // gym-a's valid export proof, presented to gym-moving's workspace.
    await refused(
      () => held.exportTransfer(transferProof(a.id, a.generation, "export"), null),
      /no proof of a transfer/,
    );
    // gym-moving's own id and direction, under a previous generation.
    await refused(
      () => held.exportTransfer(transferProof(moving.id, "f0".repeat(16), "export"), null),
      /no proof of a transfer/,
    );
    // gym-moving's own import proof for an export.
    await refused(
      () => held.exportTransfer(transferProof(moving.id, moving.generation, "import"), null),
      /no proof of a transfer/,
    );
    // The object of a previous generation (a client id removed and added again): its name is no
    // longer the host's for the client, whatever proof it is shown.
    const old = (
      env as unknown as { EXTENSION_WORKSPACE: DurableObjectNamespace<ExtensionWorkspace> }
    ).EXTENSION_WORKSPACE.getByName(
      clientObjectName(moving.id as ClientId, "f0".repeat(16), "workspace", KEY),
    );
    await refused(
      () => old.exportTransfer(transferProof(moving.id, moving.generation, "export"), null),
      /name is not the host's/,
    );
    // Its own current proof is admitted.
    await expect(
      held.exportTransfer(transferProof(moving.id, moving.generation, "export"), null),
    ).resolves.toMatchObject({ next: null });
  });

  it("admits a transfer method only at the call that enters the object, and drops the admission it held", async () => {
    // gym-b is served: an ordinary call is admitted, and the transfer it makes from inside is not.
    const served = await probeOf(b.id, b.generation);
    expect(await served.probe.ordinary()).toBe("ran");
    await refused(
      async () => served.probe.nested(transferProof(b.id, b.generation, "export")),
      /never called from inside another call/,
    );
    // gym-moving is held: its transfer method is admitted on its proof, its ordinary one is not.
    const held = await probeOf(moving.id, moving.generation);
    await refused(async () => held.probe.ordinary(), /not served now/);
    expect(await held.probe.out(transferProof(moving.id, moving.generation, "export"))).toBe(
      "carried",
    );
    // After the transfer the object holds no admission: no environment, and the next ordinary call
    // reads the admission again (and is refused while the client is held).
    expect(held.owner.fresh).toBe(false);
    expect(() => held.owner.env).toThrow(/not decided/);
    await refused(async () => held.probe.ordinary(), /not served now/);
    // An object of gym-b, warm and admitted a moment ago, gives up that admission at a transfer
    // call, even one that is refused.
    expect(served.owner.fresh).toBe(true);
    await refused(
      async () => served.probe.out(transferProof(b.id, b.generation, "export")),
      /only while the client is moving/,
    );
    expect(served.owner.fresh).toBe(false);
  });

  it("never imports into an imported client that has been served, even paused again", async () => {
    // Imported, served (its import finished), then paused by the operator or an update.
    const OLD = "gym-old";
    const run = await beginOperation(registry, "import", OLD, { step: "rows" });
    await addClientRows(registry, {
      id: OLD,
      environment: "live",
      tier: "standard",
      imported: true,
      hostnames: [{ hostname: "gym-old.test", surface: "staff" }],
    });
    await setStatus(OLD, "active");
    await setStatus(OLD, "paused");
    // Even with an import run still open, the registry remembers it was served.
    await refused(
      () => fromOperator().importPage(OLD, { files: [] }),
      /has been served: nothing is imported/,
    );
    const firstServed = await registry
      .prepare("SELECT first_served_at FROM registry_clients WHERE id = ?")
      .bind(OLD)
      .first<{ first_served_at: string | null }>();
    expect(firstServed?.first_served_at).not.toBeNull();
    // And it is never cleared.
    await expect(
      registry
        .prepare("UPDATE registry_clients SET first_served_at = NULL WHERE id = ?")
        .bind(OLD)
        .run(),
    ).rejects.toThrow(/written once/);
    // A paused, imported client never served but with no import running is refused too.
    await registry
      .prepare("UPDATE registry_operations SET finished_at = CURRENT_TIMESTAMP WHERE id = ?")
      .bind(run.id)
      .run();
    const IDLE = "gym-idle";
    await addClientRows(registry, {
      id: IDLE,
      environment: "live",
      tier: "standard",
      imported: true,
      hostnames: [{ hostname: "gym-idle.test", surface: "staff" }],
    });
    await refused(() => fromOperator().importPage(IDLE, { files: [] }), /no import running/);
  });

  it("refuses a file too large for one call, naming it", async () => {
    const big = { path: "extensions/notes/big.bin", bytes: new Uint8Array(24 * 1024 * 1024 + 1) };
    await refused(
      () => fromOperator().importPage(NEW, { files: [big] }),
      /extensions\/notes\/big.bin is 24.0 MiB: a workspace file over 24 MiB is not carried/,
    );
  });

  it("imports the export into a new client's workspace: the same commits, working copy and flags", async () => {
    await setStatus(a.id, "moving");
    const exported = await exportAll(a.id);
    // In two calls of files, then the flags, as `cos client import` sends them.
    const half = Math.ceil(exported.files.length / 2);
    await fromOperator().importPage(NEW, { files: exported.files.slice(0, half) });
    await fromOperator().importPage(NEW, { files: exported.files.slice(half) });
    await fromOperator().importPage(NEW, { flags: exported.flags as WorkspaceFlags });
    // A bad path is refused before anything is written.
    await refused(
      () =>
        fromOperator().importPage(NEW, {
          files: [{ path: "extensions/notes/../../x", bytes: new Uint8Array(1) }],
        }),
      /\.\. part/,
    );
    const imported = await rawWorkspace(NEW);
    const seen = await runInDurableObject(imported, async (shell, state) => {
      const instance = await realOf<ExtensionWorkspace>(shell);
      return {
        log: (await instance.workspace.git.log({ dir: "/extensions/notes" })).map((c) => c.oid),
        draft: await instance.workspace.fs.readFile("/extensions/notes/index.ts", "utf8"),
        dirty: await state.storage.get("dirty:notes"),
      };
    });
    expect(seen).toEqual({
      log: versions.map((v) => v.commit),
      draft: "// v3, a draft\n",
      dirty: true,
    });
    // Taken out again, it is what went in.
    await setStatus(NEW, "moving");
    try {
      const again = await exportAll(NEW);
      expect(again.flags).toEqual(exported.flags);
      expect(again.files.map((f) => f.path)).toEqual(exported.files.map((f) => f.path));
      for (const [i, file] of again.files.entries()) {
        expect([...file.bytes], file.path).toEqual([...(exported.files[i]?.bytes ?? [])]);
      }
    } finally {
      await setStatus(NEW, "paused");
    }
  });
});
