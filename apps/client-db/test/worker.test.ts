// The Worker that holds clients' databases exports ClientDb and ClientDbQueries, answers no
// request, and is in no single-client release (ADR 0614).
import { env, exports } from "cloudflare:workers";
import { clientDatabase, clientDatabaseService } from "@composable-os/db/client-db";
import type { ClientDbQueryService, ClientDbService } from "@composable-os/db/client-db-service";
import { bindingProof, clientDbCallerProps, PROOF } from "@composable-os/db/client-proofs";
import { describe, expect, it } from "vitest";

const keys = env as unknown as { TEST_PROPS_KEY: string; TEST_PROPS_KEY_PREVIOUS: string };
const KEY = keys.TEST_PROPS_KEY;

type Minting = (options: { props: unknown }) => ClientDbQueryService;
const mint = (props: unknown) =>
  (exports as unknown as { ClientDbQueries: Minting }).ClientDbQueries({ props });

/** The query service, as the app binds it (`CLIENT_DB_QUERIES`, the deploy's props, #515 S1). */
const queries = mint(clientDbCallerProps(KEY, "live", "cos-app"));

/** A client's database as the directory opens it: each call with the host's proof of it. */
const proven = (client: string, options: { locationHint?: DurableObjectLocationHint } = {}) =>
  clientDatabaseService(queries, client, {
    ...options,
    proof: bindingProof(KEY, PROOF.clientDb, "live", client),
  });

describe("cos-client-db", () => {
  it("holds a client's database behind its binding", async () => {
    const db = clientDatabase(env.CLIENT_DB, "a-client");
    await db.prepare("CREATE TABLE t (v)").run();
    await db.prepare("INSERT INTO t VALUES (1)").run();
    expect(await db.prepare("SELECT count(*) AS n FROM t").first("n")).toBe(1);
  });

  it("answers no request itself", async () => {
    const response = await exports.default.fetch("https://client-db.example/anything");
    expect(response.status).toBe(404);
  });
});

describe("ClientDbQueries, the query path only (S6)", () => {
  it("serves a client's database, the same object the namespace reaches", async () => {
    const db = proven("gym-service", { locationHint: "oc" });
    await db.prepare("CREATE TABLE t (v)").run();
    await db.batch([
      db.prepare("INSERT INTO t VALUES (1)"),
      db.prepare("INSERT INTO t VALUES (2)"),
    ]);
    expect(await db.prepare("SELECT count(*) AS n FROM t").first("n")).toBe(2);
    const direct = clientDatabase(env.CLIENT_DB, "gym-service");
    expect(await direct.prepare("SELECT count(*) AS n FROM t").first("n")).toBe(2);
  });

  it("refuses a client id the registry's rule refuses, and an unknown hint", async () => {
    for (const client of ["Admin", "cos-host", "", "a b"]) {
      await expect(proven(client).prepare("SELECT 1").all(), client).rejects.toThrow(
        /Not a client id/,
      );
    }
    await expect(
      proven("gym-service", { locationHint: "moon" as DurableObjectLocationHint })
        .prepare("SELECT 1")
        .all(),
    ).rejects.toThrow(/unknown location hint/);
  });

  it("offers none of the operator's methods", async () => {
    const service = queries as unknown as Record<string, (...args: unknown[]) => Promise<unknown>>;
    for (const method of [
      "restart",
      "restore",
      "setSizeLimits",
      "migrate",
      "migrateAndReport",
      "bookmark",
      "hold",
      "place",
    ]) {
      await expect(
        Promise.resolve().then(() => service[method]?.({ client: "gym-service" })),
        method,
      ).rejects.toThrow();
    }
    // The object was not restarted or held: it still answers.
    const db = proven("gym-service");
    expect(await db.prepare("SELECT count(*) AS n FROM t").first("n")).toBe(2);
  });
});

describe("ClientDbQueries checks its caller and each call's client (#515, S1)", () => {
  const select = (service: ClientDbQueryService, client: string, proof?: string) =>
    clientDatabaseService(service, client, proof ? { proof } : {})
      .prepare("SELECT 1 AS one")
      .first("one");

  it("answers the host's Workers, by their binding's props, under the key or the one before", async () => {
    for (const caller of ["cos-app", "cos-runner"] as const) {
      for (const key of [KEY, keys.TEST_PROPS_KEY_PREVIOUS]) {
        const service = mint(clientDbCallerProps(key, "live", caller));
        expect(
          await select(service, "gym-a", bindingProof(KEY, PROOF.clientDb, "live", "gym-a")),
        ).toBe(1);
      }
    }
  });

  it("refuses a binding with no props, another caller, a copied name, or another key's proof", async () => {
    const plain = (exports as unknown as { ClientDbQueries: ClientDbQueryService }).ClientDbQueries;
    const proof = bindingProof(KEY, PROOF.clientDb, "live", "gym-a");
    for (const service of [
      plain,
      mint({}),
      mint({ caller: "cos-front", proof: clientDbCallerProps(KEY, "live", "cos-app").proof }),
      mint({ caller: "cos-app" }),
      mint({ caller: "cos-runner", proof: clientDbCallerProps(KEY, "live", "cos-app").proof }),
      mint(clientDbCallerProps(`${KEY}-other`, "live", "cos-app")),
      // A staging host's binding, under the same key: this cos-client-db serves live (M4).
      mint(clientDbCallerProps(KEY, "staging", "cos-app")),
    ]) {
      await expect(select(service, "gym-a", proof)).rejects.toThrow(
        /not one of the host's Workers/,
      );
    }
  });

  it("refuses a call with no proof of its client, or another client's, or another key's", async () => {
    for (const proof of [
      undefined,
      bindingProof(KEY, PROOF.clientDb, "live", "gym-b"),
      bindingProof(KEY, PROOF.clientApp, "live", "gym-a"),
      bindingProof(`${KEY}-other`, PROOF.clientDb, "live", "gym-a"),
      // A staging host's proof of the same client, under the same key (review of #520, M4).
      bindingProof(KEY, PROOF.clientDb, "staging", "gym-a"),
      "0".repeat(32),
    ]) {
      await expect(select(queries, "gym-a", proof), String(proof)).rejects.toThrow(
        /no proof of its client/,
      );
    }
  });
});

describe("a client's preview copy (stage 87 step 2, ADR 1091)", () => {
  const copyProof = (client: string) => bindingProof(KEY, PROOF.clientDbCopy, "live", client);
  const liveProof = (client: string) => bindingProof(KEY, PROOF.clientDb, "live", client);
  const service = queries as unknown as ClientDbService;

  it("is its own object, opened only with the proof of the copy", async () => {
    const live = proven("gym-copy");
    await live.prepare("CREATE TABLE t (v)").run();
    await live.prepare("INSERT INTO t VALUES ('live')").run();
    const filled = await service.fillCopy({
      client: "gym-copy",
      copy: true,
      proof: copyProof("gym-copy"),
    });
    expect(filled.parts).toBeGreaterThan(0);
    // Taken in one pass inside live's object (stage 87 step 2), not under a hold.
    expect(filled.method).toBe("snapshot");
    const copy = clientDatabaseService(queries, "gym-copy", {
      copy: true,
      proof: copyProof("gym-copy"),
    });
    expect(await copy.prepare("SELECT v FROM t").first("v")).toBe("live");
    await copy.prepare("UPDATE t SET v = 'copy'").run();
    expect(await live.prepare("SELECT v FROM t").first("v")).toBe("live");
    // The object is `draft:<client>`, which no client id names.
    const direct = clientDatabase(env.CLIENT_DB, "draft:gym-copy");
    expect(await direct.prepare("SELECT v FROM t").first("v")).toBe("copy");
    await service.discardCopy({ client: "gym-copy", copy: true, proof: copyProof("gym-copy") });
    await expect(direct.prepare("SELECT v FROM t").first("v")).rejects.toThrow(/no such table/);
    expect(await live.prepare("SELECT v FROM t").first("v")).toBe("live");
  });

  it("refuses the copy with live's proof, live with the copy's, and a fill without the copy", async () => {
    const asCopyWithLiveProof = clientDatabaseService(queries, "gym-copy", {
      copy: true,
      proof: liveProof("gym-copy"),
    });
    await expect(asCopyWithLiveProof.prepare("SELECT 1").all()).rejects.toThrow(
      /no proof of its client/,
    );
    const asLiveWithCopyProof = clientDatabaseService(queries, "gym-copy", {
      proof: copyProof("gym-copy"),
    });
    await expect(asLiveWithCopyProof.prepare("SELECT 1").all()).rejects.toThrow(
      /no proof of its client/,
    );
    // Through an async function: an RPC promise awaited by `expect` alone is reported unhandled.
    const fill = async (target: Parameters<ClientDbService["fillCopy"]>[0]) => {
      await service.fillCopy(target);
    };
    await expect(fill({ client: "gym-copy", proof: liveProof("gym-copy") })).rejects.toThrow(
      /name the copy/,
    );
    await expect(
      fill({ client: "gym-copy", copy: true, proof: copyProof("gym-other") }),
    ).rejects.toThrow(/no proof of its client/);
    // Local workerd has no point-in-time recovery: a restore says so, and Undo fills anew.
    expect(
      await service.restoreCopy(
        { client: "gym-copy", copy: true, proof: copyProof("gym-copy") },
        "0000000000000000000000000000000000000000000000000000000000000000",
      ),
    ).toBe(false);
  });
});
