// Stage 56 step 5 (ADR 1730): sharing a note with the client, against the real host.
//
// Nothing is shared until a person shares it; a client reads only notes about themselves or a
// live dependant; taking a share back removes it on the next read; the Trash, a private note
// and an ended family link do the same. An AI actor shares nothing. The audit log holds no text
// of a kept note that was shared.
import { beforeAll, describe, expect, it } from "vitest";
import { type ActingUser, type Actor, invoke } from "../src/index.ts";
import { rawSql } from "./database.ts";
import { auditChanges, context, createUser, unique } from "./helpers.ts";
import { type Buyer, createBuyer, outside, PUBLIC, refusal, run } from "./order-fixtures.ts";

interface Summary {
  id: string;
  kind: string;
  person: { id: string; name: string; self: boolean };
  sent: boolean;
  isNew: boolean;
  files: unknown[];
}
interface Doc extends Summary {
  text: string | null;
}
interface Attention {
  items: {
    kind: string;
    record: { object: string; id: string; title: string };
    person: { self: boolean };
  }[];
}

let admin: ActingUser;
let author: ActingUser;
let member: ActingUser;
let keeper: ActingUser;
let client: Buyer;
let stranger: Buyer;
let parent: Buyer;
let child: string;
let link: string;

const as = (user: ActingUser, actor: Actor = "human") =>
  context(
    user,
    actor === "human"
      ? {}
      : {
          actor,
          origin: {
            surface: actor === "mcp" ? "mcp" : actor === "assistant" ? "assistant" : "automation",
          },
        },
  );

const me = (buyer: Buyer) => outside(buyer.principal);

async function log(
  user: ActingUser,
  body: string,
  level: "staff" | "coaches" | "sensitive",
  people: string[],
): Promise<string> {
  const note = await invoke(
    "activity.log",
    { type: "note", body, level, links: people.map((id) => ({ object: "person", id })) },
    as(user),
  );
  return note.id;
}

const listed = async (buyer: Buyer) =>
  (await run<{ items: Summary[] }>("me.documents.list", {}, me(buyer))).items.map((d) => d.id);

const newOnes = async (buyer: Buyer) =>
  (await run<Attention>("me.attention", {}, me(buyer))).items.filter(
    (item) => item.kind === "document_new",
  );

async function codeOf(promise: Promise<unknown>): Promise<string> {
  return (await refusal(promise)).code;
}

beforeAll(async () => {
  admin = await createUser("admin");
  author = await createUser("member");
  member = await createUser("member");
  keeper = await createUser("member");
  await invoke(
    "user.setPermissions",
    { id: keeper.id, permissions: ["notes:sensitive"] },
    as(admin),
  );
  client = await createBuyer(admin, "client");
  stranger = await createBuyer(admin, "stranger");
  parent = await createBuyer(admin, "parent");
  child = (await invoke("person.create", { displayName: unique("Child") }, as(admin))).id;
  link = (
    await invoke(
      "person.link.add",
      { guardianId: parent.principal.personId, dependantId: child },
      as(admin),
    )
  ).id;
});

describe("nothing is shared until a person shares it", () => {
  it("shows a client no note of any level before it is shared", async () => {
    const who = client.principal.personId;
    const notes = [
      await log(author, "A staff note", "staff", [who]),
      await log(author, "A coaches note", "coaches", [who]),
      await log(author, "A sensitive note", "sensitive", [who]),
    ];
    expect(await listed(client)).toEqual([]);
    expect(await newOnes(client)).toEqual([]);
    for (const id of notes) {
      expect(await codeOf(run("me.documents.get", { id }, me(client)))).toBe("not_found");
    }
  });

  it("is closed to the public, and a customer cannot share", async () => {
    const id = await log(author, "Not theirs to share", "staff", [client.principal.personId]);
    expect(await codeOf(run("me.documents.list", {}, outside(PUBLIC)))).toBe("unknown_operation");
    expect(await codeOf(run("me.documents.get", { id }, outside(PUBLIC)))).toBe(
      "unknown_operation",
    );
    expect(await codeOf(run("note.share", { id }, me(client)))).toBe("unknown_operation");
    expect(await listed(client)).not.toContain(id);
  });

  it("refuses every AI actor, with any role", async () => {
    const id = await log(admin, "An admin's note", "staff", [client.principal.personId]);
    for (const actor of ["assistant", "mcp", "automation"] as const) {
      await refusal(invoke("note.share", { id }, as(admin, actor)));
    }
    expect(await listed(client)).not.toContain(id);
  });
});

describe("a shared note", () => {
  it("is read by the client it is about, and by nobody else's account", async () => {
    const text = unique("Shared-text");
    const id = await log(author, text, "coaches", [client.principal.personId]);
    const shared = await invoke("note.share", { id }, as(author));
    expect(shared).toMatchObject({ id, personId: client.principal.personId });
    expect(shared.sharedAt).toBeTruthy();

    expect(await listed(client)).toContain(id);
    expect(await listed(stranger)).not.toContain(id);
    expect(await listed(parent)).not.toContain(id);
    expect(await codeOf(run("me.documents.get", { id }, me(stranger)))).toBe("not_found");
    expect(await codeOf(run("me.documents.get", { id }, me(parent)))).toBe("not_found");
    expect(await newOnes(stranger)).toEqual([]);

    // New until they open it; the notice names nothing of the note.
    const fresh = await newOnes(client);
    expect(fresh.map((item) => item.record.id)).toContain(id);
    expect(JSON.stringify(fresh)).not.toContain(text);
    const doc = await run<Doc>("me.documents.get", { id }, me(client));
    expect(doc).toMatchObject({ id, text, sent: false, isNew: true, person: { self: true } });
    expect((await newOnes(client)).map((item) => item.record.id)).not.toContain(id);
    const again = await run<{ items: Summary[] }>("me.documents.list", {}, me(client));
    expect(again.items.find((d) => d.id === id)?.isNew).toBe(false);

    // The timeline says it is shared; the audit log holds none of a kept note's text.
    expect((await invoke("activity.get", { id }, as(author))).sharedAt).toBe(shared.sharedAt);
    expect(JSON.stringify(await auditChanges(id))).not.toContain(text);
  });

  it("is gone the moment it is taken back, and new again if shared again", async () => {
    const id = await log(author, "Taken back", "staff", [client.principal.personId]);
    await invoke("note.share", { id }, as(author));
    await run("me.documents.get", { id }, me(client));
    expect((await invoke("note.unshare", { id }, as(member))).sharedAt).toBeNull();

    expect(await listed(client)).not.toContain(id);
    expect(await codeOf(run("me.documents.get", { id }, me(client)))).toBe("not_found");
    expect((await newOnes(client)).map((item) => item.record.id)).not.toContain(id);
    const left = await rawSql.first<{ n: number }>(
      "SELECT COUNT(*) AS n FROM core_note_share_seen WHERE activity_id = ?",
      id,
    );
    expect(Number(left?.n)).toBe(0);
    expect((await invoke("activity.get", { id }, as(author))).sharedAt).toBeUndefined();

    await invoke("note.share", { id }, as(author));
    expect((await newOnes(client)).map((item) => item.record.id)).toContain(id);
  });

  it("is not read from the Trash, and comes back only with the note", async () => {
    const id = await log(author, "Deleted while shared", "staff", [client.principal.personId]);
    await invoke("note.share", { id }, as(author));
    await invoke("activity.delete", { id }, as(author));
    expect(await listed(client)).not.toContain(id);
    expect(await codeOf(run("me.documents.get", { id }, me(client)))).toBe("not_found");
    expect((await newOnes(client)).map((item) => item.record.id)).not.toContain(id);
  });

  it("cannot be about two people, and cannot be moved to someone else while shared", async () => {
    const who = client.principal.personId;
    const two = await log(author, "About two people", "staff", [who, stranger.principal.personId]);
    expect(await codeOf(invoke("note.share", { id: two }, as(author)))).toBe("invalid_input");
    expect(await listed(client)).not.toContain(two);
    expect(await listed(stranger)).not.toContain(two);

    const id = await log(author, "About one person", "staff", [who]);
    await invoke("note.share", { id }, as(author));
    const moved = await refusal(
      invoke(
        "activity.update",
        { id, links: [{ object: "person", id: stranger.principal.personId }] },
        as(author),
      ),
    );
    expect(moved.code).toBe("invalid_input");
    expect(await listed(stranger)).not.toContain(id);
    // Even a second person link written past the operation shares it with neither.
    await rawSql.run(
      "INSERT INTO core_activity_links (activity_id, object_type, record_id) VALUES (?, 'person', ?)",
      id,
      stranger.principal.personId,
    );
    expect(await listed(client)).not.toContain(id);
    expect(await listed(stranger)).not.toContain(id);
  });
});

describe("who may share", () => {
  it("is anyone who may read the note; a note they cannot read is not found", async () => {
    const kept = await log(author, "Kept to coaches", "coaches", [client.principal.personId]);
    expect(await codeOf(invoke("note.share", { id: kept }, as(member)))).toBe("not_found");
    expect(await codeOf(invoke("note.unshare", { id: kept }, as(member)))).toBe("not_found");
    expect(await listed(client)).not.toContain(kept);
  });

  it("shares a sensitive note only with the sensitive permission; its author may take it back", async () => {
    const id = await log(author, "Their circumstance", "sensitive", [client.principal.personId]);
    expect(await codeOf(invoke("note.share", { id }, as(author)))).toBe("forbidden");
    expect(await codeOf(invoke("note.share", { id }, as(member)))).toBe("not_found");
    expect(await listed(client)).not.toContain(id);
    await invoke("note.share", { id }, as(keeper));
    expect(await listed(client)).toContain(id);
    await invoke("note.unshare", { id }, as(author));
    expect(await listed(client)).not.toContain(id);
  });
});

describe("a child's shared note", () => {
  it("is read by a live guardian, as the child's, until the link ends", async () => {
    const id = await log(author, "For the child", "staff", [child]);
    await invoke("note.share", { id }, as(author));
    const mine = await run<{ items: Summary[] }>("me.documents.list", {}, me(parent));
    expect(mine.items.find((d) => d.id === id)?.person).toMatchObject({ id: child, self: false });
    expect((await newOnes(parent)).find((item) => item.record.id === id)?.person.self).toBe(false);
    expect(await listed(client)).not.toContain(id);

    await invoke("person.link.end", { id: link }, as(admin));
    expect(await listed(parent)).not.toContain(id);
    expect(await codeOf(run("me.documents.get", { id }, me(parent)))).toBe("not_found");
    expect((await newOnes(parent)).map((item) => item.record.id)).not.toContain(id);
  });
});
