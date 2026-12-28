// A private record the person who looks after its customer may write (ADR 2320), against a real
// Postgres: a coach's client's body scans, with their file. Who may add, open and remove one, that
// nothing else hears of it, that none is made for a child, and that its file goes with it.
import { validateManifest } from "@composable-os/sdk";
import { beforeAll, describe, expect, it } from "vitest";
import {
  type ActingUser,
  type CustomerPrincipal,
  invoke,
  type MediaStore,
  photoLinks,
} from "../src/index.ts";
import { call, outside } from "./customer-fixtures.ts";
import { rawSql } from "./database.ts";
import { extId, manifest, reconcile } from "./extension-helpers.ts";
import { context, createUser, unique } from "./helpers.ts";

const EXT = extId("gym");
const CARE = `${EXT}.care`;
const SCAN = `${EXT}.scan`;
const SENT = `${EXT}.sent`;
const WORD = unique("Zebra");
const PDF = new TextEncoder().encode(
  "%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< >>\n%%EOF\n",
);

const kept = new Map<string, Uint8Array>();
const store: MediaStore = {
  put: async (key, bytes) => {
    kept.set(key, new Uint8Array(bytes as Uint8Array));
  },
  get: async () => null,
  delete: async () => {},
};
const links = photoLinks({ secret: "a-test-secret-that-is-long-enough", client: "" });

const definition = manifest(EXT, {
  roles: {
    guide: {
      label: "Guide",
      description: "Looks after their own people.",
      permissions: [],
      read: [CARE, SCAN, SENT],
      looksAfter: { [CARE]: "person", [SCAN]: "person", [SENT]: "person" },
    },
  },
  objects: {
    care: {
      label: "Care",
      plural: "Care",
      titleField: "name",
      fields: {
        name: { type: "text", label: "Name", required: true },
        person: { type: "relation", label: "Person", to: "person" },
        coach: { type: "user", label: "Coach", personApproves: true },
        state: {
          type: "select",
          label: "State",
          options: [
            { value: "active", label: "Active" },
            { value: "ended", label: "Ended" },
          ],
        },
      },
      states: {
        field: "state",
        initial: "active",
        moves: [
          { from: ["active"], to: "ended", by: ["staff"] },
          { from: ["ended"], to: "active", by: ["staff"] },
        ],
      },
      team: { person: "person", staff: ["coach"], live: ["active"] },
    },
    scan: {
      label: "Scan",
      plural: "Scans",
      titleField: "name",
      fields: {
        name: { type: "text", label: "Name", required: true },
        person: { type: "relation", label: "Person", to: "person", required: true },
        sheet: { type: "file", label: "Sheet", members: "private" },
      },
      customer: {
        field: "person",
        read: ["name", "sheet"],
        write: ["name", "sheet"],
        delete: "private",
        private: true,
        teamWrites: true,
        adults: true,
      },
    },
    // Sent to one of the people who look after them (ADR 2360).
    sent: {
      label: "Update",
      plural: "Updates",
      titleField: "name",
      fields: {
        name: { type: "text", label: "Name", required: true },
        person: { type: "relation", label: "Person", to: "person", required: true },
        coach: { type: "user", label: "Sent to" },
        photo: { type: "file", label: "Photo", members: "private" },
      },
      customer: {
        field: "person",
        read: ["name", "coach", "photo"],
        write: ["name", "coach", "photo"],
        private: true,
        carers: { named: ["coach"] },
      },
    },
  },
} as never);

let admin: ActingUser;
let coach: ActingUser;
let other: ActingUser;
let guide: ActingUser;
let a: CustomerPrincipal;
let b: CustomerPrincipal;
let care: string;

type Who = ActingUser | CustomerPrincipal;
const as = (who: Who, extra: Record<string, unknown> = {}) => {
  const more = { media: store, photoLinks: links, ...extra };
  return "role" in who ? context(who, more as never) : outside(who, more as never);
};
const run = (name: string, input: unknown, who: Who, extra = {}) =>
  call(name, input, as(who, extra) as never);
const code = async (name: string, input: unknown, who: Who, extra = {}) => {
  const out = await run(name, input, who, extra);
  return out.ok ? "allowed" : (out.error as { code: string }).code;
};
// biome-ignore lint/suspicious/noExplicitAny: a test reads what the operation answered.
const ok = async (name: string, input: unknown, who: Who, extra = {}): Promise<any> => {
  const out = await run(name, input, who, extra);
  if (!out.ok) throw new Error(`${name}: ${JSON.stringify(out.error)}`);
  return out.value;
};
const create = (person: string, more = {}) => ({
  object: SCAN,
  values: { name: `${WORD} 1 Feb`, person, ...more },
});
const upload = async (who: Who, person: string) =>
  (await ok("photo.upload", { use: "private", person }, who, { upload: { bytes: PDF } })).id;
const opens = async (who: Who, id: string) => {
  const out = await run("photo.open", { ids: [id] }, who);
  return out.ok && (out.value as { items: unknown[] }).items.length === 1;
};
const files = (id: string) => rawSql.all(`SELECT id FROM core_member_file WHERE id = '${id}'`);
const setCare = (state: string) =>
  ok("record.update", { object: CARE, id: care, values: { state } }, admin);

async function customer(label: string): Promise<CustomerPrincipal> {
  const person = await ok("person.create", { displayName: unique(label) }, admin);
  const customerId = `cus_${unique(label)}`;
  const at = new Date().toISOString();
  await rawSql.run(
    "INSERT INTO core_customer (id, person_id, email, email_verified, created_at, updated_at) VALUES (?, ?, ?, true, ?, ?)",
    customerId,
    person.id,
    `${customerId.toLowerCase()}@members.example`,
    at,
    at,
  );
  return { kind: "customer", customerId, personId: person.id };
}

beforeAll(async () => {
  admin = await createUser("admin");
  coach = await createUser("member");
  other = await createUser("member");
  guide = await createUser("viewer");
  expect(validateManifest(definition).issues).toEqual([]);
  await reconcile(definition);
  const now = new Date().toISOString();
  await rawSql.run("DELETE FROM core_extensions WHERE id = ?", EXT);
  await rawSql.run(
    `INSERT INTO core_extensions (id, source, status, version, commit_oid, manifest, installed_at, user_id, updated_at)
     VALUES (?, 'shipped', 'active', '1.0.0', 'test', ?, ?, ?, ?)`,
    EXT,
    JSON.stringify(definition),
    now,
    admin.id,
    now,
  );
  await rawSql.run("UPDATE core_user SET pack_role = ? WHERE id = ?", `${EXT}.guide`, guide.id);
  a = await customer("Ana");
  b = await customer("Bea");
  const values = { name: "Ana's care", person: a.personId, coach: coach.id };
  care = (await ok("record.create", { object: CARE, values }, admin)).id;
  await ok("record.create", { object: CARE, values: { ...values, coach: guide.id } }, admin);
});

describe("who writes one", () => {
  it("the person who looks after them now, and nobody else on the staff", async () => {
    for (const who of [other, admin]) {
      expect(await code("record.create", create(a.personId), who)).toBe("forbidden");
    }
    expect(await code("record.create", create(b.personId), coach)).toBe("forbidden");
    const { id } = await ok("record.create", create(a.personId), coach);
    for (const who of [other, admin]) {
      for (const [op, more] of [
        ["record.get", {}],
        ["record.update", { values: { name: "x" } }],
        ["record.delete", {}],
      ] as const) {
        expect(await code(op, { object: SCAN, id, ...more }, who), op).toBe("not_found");
      }
    }
    // Moving it to somebody else would show it to them.
    const moved = { object: SCAN, id, values: { person: b.personId } };
    expect(await code("record.update", moved, coach)).toBe("forbidden");
    expect(
      await code("record.update", { object: SCAN, id, values: { name: "2 Feb" } }, coach),
    ).toBe("allowed");
    expect(await code("record.delete", { object: SCAN, id }, coach)).toBe("allowed");
  });

  it("no assistant, MCP client or automation working for them", async () => {
    for (const actor of ["assistant", "mcp", "automation"]) {
      const input = create(a.personId);
      expect(await code("record.create", input, coach, { actor }), actor).not.toBe("allowed");
    }
  });

  it("not once they stop: nor read, change or remove what they added", async () => {
    const { id } = await ok("record.create", create(a.personId), coach);
    await setCare("ended");
    expect(await code("record.get", { object: SCAN, id }, coach)).toBe("not_found");
    expect(await code("record.delete", { object: SCAN, id }, coach)).toBe("not_found");
    expect(await code("record.create", create(a.personId), coach)).toBe("forbidden");
    await setCare("active");
    expect(await code("record.get", { object: SCAN, id }, coach)).toBe("allowed");
  });

  it("and nothing else hears of it: no search, event, embedding or word in the audit log", async () => {
    const sent: unknown[] = [];
    const committed: { changes: unknown[] }[] = [];
    const events = {
      statements: (_db: unknown, messages: unknown[]) => {
        sent.push(...messages);
        return [];
      },
      announce: (topics: unknown[]) => {
        sent.push(...topics);
        return [];
      },
    };
    const { id } = await ok("record.create", create(a.personId), coach, {
      events,
      onCommitted: (c: { changes: unknown[] }) => committed.push(c),
    });
    expect(sent).toEqual([]);
    expect(committed.map((c) => c.changes)).toEqual([[]]);
    for (const [table, column] of [
      ["core_search_docs", "record_id"],
      ["core_embedding_queue", "record_id"],
      ["core_value_mark", "record_id"],
    ]) {
      const found = await rawSql
        .all(`SELECT 1 FROM ${table} WHERE ${column} = '${id}'`)
        .catch((error) => {
          throw new Error(`${table}: ${error}`);
        });
      expect(found, table).toEqual([]);
    }
    const words = await rawSql.all<{ n: number }>(
      `SELECT (SELECT count(*) FROM core_audit WHERE CAST(input AS text) LIKE '%${WORD}%')
        + (SELECT count(*) FROM core_audit_changes WHERE CAST(diff AS text) LIKE '%${WORD}%') AS n`,
    );
    expect(Number(words[0]?.n)).toBe(0);
    expect(
      JSON.stringify(await invoke("audit.list", { limit: 200 }, context(admin))),
    ).not.toContain(id);
  });
});

describe("a child", () => {
  it("has none, whoever asks", async () => {
    const child = await customer("Kim");
    await ok("person.birthDate.set", { personId: child.personId, birthDate: "2016-01-01" }, admin);
    const values = { name: "Theirs", person: child.personId, coach: coach.id };
    await ok("record.create", { object: CARE, values }, admin);
    expect(await run("record.create", create(child.personId), coach)).toMatchObject({
      ok: false,
      error: { code: "forbidden", details: { rule: "adults_only" } },
    });
    const own = { object: SCAN, values: { name: "Mine" } };
    expect(await code("fixture.myCreate", own, child)).toBe("forbidden");
    expect(await code("fixture.myCreate", own, b)).toBe("allowed");
  });
});

describe("its file", () => {
  it("is opened by the person and who looks after them now, and nobody else", async () => {
    const sheet = await upload(coach, a.personId);
    await ok("record.create", create(a.personId, { sheet }), coach);
    for (const [who, may] of [
      [a, true],
      [coach, true],
      [guide, true],
      [b, false],
      [other, false],
      [admin, false],
    ] as const) {
      expect(await opens(who, sheet)).toBe(may);
    }
    await setCare("ended");
    expect(await opens(coach, sheet)).toBe(false);
    await setCare("active");
  });

  it("is sent by a limited role only for the people it looks after", async () => {
    expect(
      await code("photo.upload", { use: "private", person: b.personId }, guide, {
        upload: { bytes: PDF },
      }),
    ).toBe("not_found");
    expect(await code("photo.checkUpload", { use: "shared", bytes: 1 }, guide)).toBe("not_found");
    expect(await code("photo.toCheck", {}, guide)).toBe("forbidden");
    const theirs = await upload(b, b.personId);
    await ok("fixture.myCreate", { object: SCAN, values: { name: "Mine", sheet: theirs } }, b);
    expect(await code("photo.open", { ids: [theirs] }, guide)).toBe("not_found");
    const mine = await upload(guide, a.personId);
    // Waiting for its record, it opens for nobody.
    expect(await code("photo.open", { ids: [mine] }, guide)).toBe("not_found");
  });

  it("on a record sent to one of them, is opened by that one alone, a limited role's too", async () => {
    for (const [to, not] of [
      [guide, coach],
      [coach, guide],
    ] as const) {
      const photo = await upload(a, a.personId);
      const values = { name: "This week", coach: to.id, photo };
      await ok("fixture.myCreate", { object: SENT, values }, a);
      expect(await opens(to, photo)).toBe(true);
      for (const who of [not, other, admin]) expect(await opens(who, photo)).toBe(false);
    }
  });

  it("goes at once when the record is removed", async () => {
    const sheet = await upload(a, a.personId);
    const values = { name: "Mine", sheet };
    const { id } = await ok("fixture.myCreate", { object: SCAN, values }, a);
    expect(await files(sheet)).toHaveLength(1);
    await ok("record.delete", { object: SCAN, id }, coach);
    expect(await files(sheet)).toEqual([]);
    const queued = await rawSql.all(`SELECT 1 FROM core_blob_deletion WHERE key LIKE '%${sheet}%'`);
    expect(queued.length).toBeGreaterThan(0);
  });
});

describe("the contract", () => {
  const issues = (change: (scan: Record<string, Record<string, unknown>>) => void) => {
    const copy = structuredClone(definition) as unknown as {
      objects: Record<string, Record<string, Record<string, unknown>>>;
    };
    change(copy.objects.scan as never);
    return validateManifest(copy as never).issues.map((i) => i.path);
  };
  it("takes these beside private records only, and a file of theirs names no readers", () => {
    expect(
      issues((s) => {
        delete (s.customer as Record<string, unknown>).private;
        delete (s.customer as Record<string, unknown>).delete;
      }),
    ).toEqual(
      expect.arrayContaining([
        "objects.scan.customer.teamWrites",
        "objects.scan.customer.adults",
        "objects.scan.fields.sheet.readers",
      ]),
    );
    expect(
      issues((s) => {
        (s.customer as Record<string, unknown>).private = "alone";
      }),
    ).toContain("objects.scan.customer.teamWrites");
    expect(
      issues((s) => {
        ((s.fields as Record<string, unknown>).sheet as Record<string, unknown>).readers = "x:y";
      }),
    ).toContain("objects.scan.fields.sheet.readers");
  });
});
