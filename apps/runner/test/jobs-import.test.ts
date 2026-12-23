// Stage 132: `cos jobs import` on the real host. The command's own engine
// (packages/create-composable-os/src/jobs-import) runs against the host's operations and the Jobs
// and Stock packs' tools in the sandbox, as a member of staff, with real Postgres.
//
// What it shows, by the spec's acceptance: the made-up folder comes in whole, each job at its
// first stage with its customer and site (1); a dry run writes nothing and says what the write
// then does (2); a second run writes nothing (3); a row changed in the file updates its record,
// and one edited here is a conflict and left (4); a customer with the mobile of someone on file
// is not written until same_as says who (5); a crew account is refused (8); and nobody brought
// in is given an account. Every name, number and address is invented.
import {
  type ActingUser,
  type ExtensionHost,
  type InvocationContext,
  invokeByName,
  refreshSchemaRegistry,
} from "@composable-os/core";
import { beforeAll, describe, expect, it } from "vitest";
import type { ImportHost } from "../../../packages/create-composable-os/src/import-door/host.ts";
import {
  allThrough,
  runTradeImport,
  type TradeReport,
  tradeReportLines,
} from "../../../packages/create-composable-os/src/jobs-import/engine.ts";
import { readTradeFolder } from "../../../packages/create-composable-os/src/jobs-import/format.ts";
import { rawSql } from "./database.ts";
import { createAdmin, createMember, db, host, unique } from "./helpers.ts";

const packFiles = (sources: Record<string, string>) =>
  Object.fromEntries(
    Object.entries(sources)
      .map(([path, text]) => [path.split("/").pop() as string, text] as const)
      .filter(([name]) => name !== "vitest.config.ts"),
  );
const files: Record<string, Record<string, string>> = {
  jobs: packFiles(
    import.meta.glob<string>("../../../packs/jobs/*.ts", {
      query: "?raw",
      import: "default",
      eager: true,
    }),
  ),
  stockkeeping: packFiles(
    import.meta.glob<string>("../../../packs/stockkeeping/*.ts", {
      query: "?raw",
      import: "default",
      eager: true,
    }),
  ),
};
const OURS = new Set(Object.keys(files));
const shippedHost: ExtensionHost = {
  ...host,
  shipped: async () => [
    ...(await host.shipped()).filter((s) => !OURS.has(s.id)),
    { id: "jobs", version: "0.1.0" },
    { id: "stockkeeping", version: "0.1.0" },
  ],
  commitShipped: (id) =>
    files[id]
      ? host.commit({
          id,
          files: files[id] as Record<string, string>,
          message: `Shipped ${id}`,
          author: { name: "Composable OS", email: "release@composableos.dev" },
        })
      : host.commitShipped(id),
};

const staff = (user: ActingUser): InvocationContext => ({
  actor: "human",
  user,
  origin: { surface: "ui" },
  db,
  extensionHost: shippedHost,
});
function run<T = Record<string, unknown>>(name: string, input: unknown, user: ActingUser) {
  return invokeByName(name, input, staff(user)) as Promise<T>;
}
/** The host as the command reaches it, for one member of staff. */
const as = (user: ActingUser): ImportHost => ({
  call: <T>(name: string, input: unknown) => run<T>(name, input, user),
  upload: async () => {
    throw new Error("an import of jobs uploads nothing");
  },
});

// This run's own keys, addresses and names, so the shared database's earlier runs are not met.
const tag = unique("t")
  .toLowerCase()
  .replace(/[^a-z0-9]/g, "");
const made = import.meta.glob<string>(
  "../../../packages/create-composable-os/test/fixtures/trade-folder/*.csv",
  { query: "?raw", import: "default", eager: true },
);
const samEmail = `sam-${tag}@example.com`;
const daleEmail = `dale-${tag}@example.com`;
const crewName = `Van ${tag}`;
function folderFiles(change: Record<string, (text: string) => string> = {}) {
  return Object.fromEntries(
    Object.entries(made).map(([path, raw]) => {
      const name = path.split("/").pop() as string;
      const text = raw
        .replace(/\b([BCSJVP])-(\d)/g, `$1${tag}-$2`)
        .replace(/WO-/g, "WO-")
        .replaceAll("sam@example.com", samEmail)
        .replaceAll("dale@example.com", daleEmail)
        .replaceAll("@example.com", `@${tag}.example.com`)
        .replaceAll(`sam-${tag}@${tag}.example.com`, samEmail)
        .replaceAll(`dale-${tag}@${tag}.example.com`, daleEmail)
        .replaceAll("Van 1", crewName)
        .replaceAll("Power point", `Power point ${tag}`)
        .replaceAll("Switchboard upgrade", `Switchboard upgrade ${tag}`)
        .replaceAll("Safety check", `Safety check ${tag}`);
      return [name, (change[name] ?? ((t: string) => t))(text)] as const;
    }),
  );
}
const read = (change?: Record<string, (text: string) => string>) => {
  const folder = readTradeFolder(folderFiles(change));
  expect(folder.problems).toEqual([]);
  return folder;
};
const outcomes = (report: TradeReport, file: string) =>
  report.rows.filter((row) => row.file === file).map((row) => row.outcome);

let admin: ActingUser;
let member: ActingUser;
let crew: ActingUser;

async function staffAccount(name: string, email: string) {
  const id = `usr_${unique("j")}`;
  const now = new Date().toISOString();
  await rawSql.run(
    "INSERT INTO core_user (id, name, email, email_verified, created_at, updated_at, role) VALUES (?, ?, ?, TRUE, ?, ?, 'member')",
    id,
    name,
    email,
    now,
    now,
  );
  return { id, email, name, role: "member" } as ActingUser;
}
const personByKey = async (key: string) =>
  (
    await rawSql.first<{ record_id: string }>(
      "SELECT record_id FROM core_import_key WHERE object_type = 'person' AND import_key = ?",
      `C${tag}-${key}`,
    )
  )?.record_id;
const jobByKey = async (key: string) =>
  (
    await run<{ items: { id: string; values: Record<string, unknown> }[] }>(
      "record.list",
      {
        object: "jobs.job",
        filter: { field: "requestKey", op: "eq", value: `import:J${tag}-${key}` },
      },
      admin,
    )
  ).items[0];

beforeAll(async () => {
  admin = await createAdmin();
  await run("extension.install", { id: "jobs", shipped: true }, admin);
  await run("extension.install", { id: "stockkeeping", shipped: true }, admin);
  await refreshSchemaRegistry(db.query);
  member = await createMember();
  const sam = await staffAccount("Sam Example", samEmail);
  const dale = await staffAccount("Dale Example", daleEmail);
  crew = sam;
  for (const account of [sam, dale]) {
    await run("user.setPackRole", { id: account.id, role: "jobs.crew" }, admin);
  }
  const team = await run<{ id: string }>(
    "record.create",
    { object: "jobs.crewteam", values: { name: crewName } },
    admin,
  );
  await run(
    "record.create",
    { object: "jobs.crewmember", values: { crew: team.id, staff: dale.id, lead: true } },
    admin,
  );
});

describe("cos jobs import on the real host (stage 132)", () => {
  it("a dry run writes nothing and says what the write then does; a second run writes nothing", async () => {
    const dry = await runTradeImport(read(), as(member), { apply: false });
    expect(dry.problems).toEqual([]);
    expect(dry.rows.map((row) => row.outcome)).toEqual(dry.rows.map(() => "new"));
    expect(await personByKey("1")).toBeUndefined();
    expect(await jobByKey("1")).toBeUndefined();

    const wrote = await runTradeImport(read(), as(member), { apply: true });
    expect(wrote.problems).toEqual([]);
    expect(tradeReportLines(wrote).filter((line) => line.startsWith("  "))).toEqual([]);
    expect(wrote.rows.map((row) => [row.file, row.line, row.outcome])).toEqual(
      dry.rows.map((row) => [row.file, row.line, row.outcome]),
    );
    expect(allThrough(wrote)).toBe(true);

    // The job is there at its first stage, with its customer and its site.
    const job = await jobByKey("1");
    const mira = await personByKey("1");
    expect(job?.values).toMatchObject({
      title: "Two power points in the garage",
      customer: mira,
      urgent: false,
    });
    expect(job?.values.stage).toBeTruthy();
    const site = await run<{ values: Record<string, unknown> }>(
      "record.get",
      { object: "jobs.site", id: job?.values.site },
      admin,
    );
    expect(site.values).toMatchObject({ customer: mira, suburb: "Tarrow Bend" });
    // Its visit is booked, with both people on it.
    const visits = await run<{ items: { id: string; values: Record<string, unknown> }[] }>(
      "record.list",
      { object: "jobs.visit", filter: { field: "job", op: "eq", value: job?.id } },
      admin,
    );
    expect(visits.items.map((v) => v.values.state)).toEqual(["booked"]);
    const places = await run<{ items: unknown[] }>(
      "record.list",
      {
        object: "jobs.assignment",
        filter: { field: "visit", op: "eq", value: visits.items[0]?.id },
      },
      admin,
    );
    expect(places.items).toHaveLength(2);
    // A customer with a mobile and no email is a person; nobody brought in has an account.
    const oskar = await run<{ emails: unknown[]; phones: { number: string }[] }>(
      "person.get",
      { id: await personByKey("2") },
      admin,
    );
    expect(oskar.emails).toEqual([]);
    expect(oskar.phones).toHaveLength(1);
    expect(
      (
        await rawSql.first<{ n: number }>(
          "SELECT count(*)::int AS n FROM core_user WHERE email LIKE ?",
          `%@${tag}.example.com`,
        )
      )?.n,
    ).toBe(0);

    const again = await runTradeImport(read(), as(member), { apply: true });
    expect(again.rows.map((row) => row.outcome)).toEqual(again.rows.map(() => "unchanged"));
    expect(
      (
        await run<{ items: unknown[] }>(
          "record.list",
          { object: "jobs.visit", filter: { field: "job", op: "eq", value: job?.id } },
          admin,
        )
      ).items,
    ).toHaveLength(1);
  });

  it("takes a row the file changed, and leaves what was edited or booked here", async () => {
    // J-3 has no visit: its title changes in the file. Mira's notes are edited here and then
    // changed in the file. J-1 is booked: a change to it in the file is not taken.
    const mira = await personByKey("1");
    await run("person.update", { id: mira, description: "Ring the mobile, not the door" }, admin);
    const changed = read({
      "jobs.csv": (text) =>
        text
          .replace("before sale", "before the sale")
          .replace("Two power points in the garage", "Three power points in the garage"),
      "customers.csv": (text) => text.replace("Gate code on file, ring first", "Gate code on file"),
    });
    const report = await runTradeImport(changed, as(member), { apply: true });
    expect(outcomes(report, "jobs.csv")).toEqual(["left", "unchanged", "updated"]);
    expect(outcomes(report, "customers.csv")).toEqual(["conflict", "unchanged", "unchanged"]);
    expect(allThrough(report)).toBe(false);
    expect((await jobByKey("1"))?.values.title).toBe("Two power points in the garage");
    expect((await jobByKey("3"))?.values.title).toContain("before the sale");
    expect(
      (await run<{ description: string }>("person.get", { id: mira }, admin)).description,
    ).toBe("Ring the mobile, not the door");
    // The report names rows by file and line, and nothing a row holds.
    const lines = tradeReportLines(report).join("\n");
    expect(lines).toContain("customers.csv:2: changed here (left as they are)");
    expect(lines).toContain("jobs.csv:2: left: booked here already");
    for (const held of ["Mira", "Tannock", "0491", "Gate code", "power points", tag]) {
      expect(lines).not.toContain(held);
    }
  });

  it("writes nobody who may be on file until same_as says who, and skips what belongs to them", async () => {
    const number = `0000 ${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`;
    const onFile = await run<{ id: string }>(
      "person.create",
      { givenName: "Una", familyName: unique("Onfile"), phones: [{ number }] },
      admin,
    );
    const more = (sameAs = "") => ({
      "customers.csv": (text: string) =>
        `${text.trimEnd().replace("tags", "tags,same_as")}\nC${tag}-9,Una,,${number},,,,,${sameAs}\n`,
      "sites.csv": (text: string) => {
        const columns = (text.split("\n")[0] ?? "").split(",");
        const row = columns.map((c) =>
          c === "key"
            ? `S${tag}-9`
            : c === "customer_key"
              ? `C${tag}-9`
              : c === "line1"
                ? "9 Sample Lane"
                : "",
        );
        return `${text.trimEnd()}\n${row.join(",")}\n`;
      },
    });
    const first = await runTradeImport(read(more()), as(member), { apply: true });
    expect(outcomes(first, "customers.csv").at(-1)).toBe("may_be_on_file");
    expect(outcomes(first, "sites.csv").at(-1)).toBe("skipped");
    expect(tradeReportLines(first).join("\n")).toContain(onFile.id);
    expect(await personByKey("9")).toBeUndefined();

    const second = await runTradeImport(read(more(onFile.id)), as(member), { apply: true });
    expect(outcomes(second, "customers.csv").at(-1)).toBe("on_file");
    expect(outcomes(second, "sites.csv").at(-1)).toBe("new");
    expect(await personByKey("9")).toBe(onFile.id);
  });

  it("is refused to a crew account, and stops before writing when a visit names staff or a crew that is not set up", async () => {
    const refused = await runTradeImport(read(), as(crew), { apply: true });
    expect(refused.rows).toEqual([]);
    expect(refused.problems.map((p) => p.message)).toEqual([
      "your account may not bring jobs in: it needs to manage jobs (jobs:manage)",
    ]);
    const unknown = read({
      "visits.csv": (text) =>
        text.replace(samEmail, `nobody-${tag}@example.com`).replace(crewName, `No crew ${tag}`),
    });
    const stopped = await runTradeImport(unknown, as(member), { apply: true });
    expect(stopped.rows).toEqual([]);
    expect(stopped.problems).toEqual([
      {
        file: "visits.csv:2",
        message:
          "1 of its staff_emails has no staff account: invite them first (an import makes no account)",
      },
      {
        file: "visits.csv:3",
        message: "crew is not a crew here: make it first (an import makes no crew)",
      },
    ]);
  });
});
