// Stage 150 (ADRs 2100 to 2102): members' photos and private files, through the operations and the
// photo route, against real pictures and the real picture thread. The step's "Done when": a place is
// in no stored copy; an address stops working and never works for somebody else or outside the
// group; a private file is not opened by staff who are not named; an upload cut off leaves nothing;
// a program dressed as a picture is refused. And the limits, the children's switch, taking down,
// deleting, the purge, a merge and an erase.
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { createPictureMaker } from "@composable-os/pictures";
import { sourcePictureFiles } from "@composable-os/pictures/files";
import { validateManifest } from "@composable-os/sdk";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  type ActingUser,
  type CustomerPrincipal,
  coreInvoker,
  drainAllBlobDeletions,
  handlePhotos,
  invoke,
  MEMBER_FILES_MAX_BYTES,
  MEMBER_FILES_PER_DAY,
  MEMBER_PICTURE_TRIES_PER_DAY,
  type MediaStore,
  photoLinks,
  purgeMemberFiles,
  setPictureMaker,
} from "../src/index.ts";
import { clubManifest } from "./circle-fixtures.ts";
import { call, outside, PUBLIC } from "./customer-fixtures.ts";
import { rawSql } from "./database.ts";
import { extId, manifest, reconcile } from "./extension-helpers.ts";
import { context, createUser, db, refusal, unique } from "./helpers.ts";

const maker = createPictureMaker(sourcePictureFiles());
afterAll(async () => {
  setPictureMaker(null);
  await maker.close();
});

/** What is kept, by key, as a bucket would. */
const kept = new Map<string, Uint8Array>();
let failing = false;
const store: MediaStore = {
  put: async (key, bytes) => {
    if (failing && key.endsWith("-small")) throw new Error("the bucket is away");
    kept.set(key, new Uint8Array(bytes as Uint8Array));
  },
  get: async (key) => {
    const bytes = kept.get(key);
    return bytes
      ? { body: new Response(bytes as BodyInit).body as never, size: bytes.length }
      : null;
  },
  delete: async (keys) => {
    for (const key of keys) kept.delete(key);
  },
};
const drain = () =>
  drainAllBlobDeletions(db.query, {
    get: async () => null,
    put: async () => {},
    delete: (keys: string[]) => store.delete(keys),
  } as never);

const fixture = async (name: string) =>
  new Uint8Array(
    await readFile(
      fileURLToPath(new URL(`../../pictures/test/fixtures/${name}`, import.meta.url).href),
    ),
  );
const text = (s: string) => new TextEncoder().encode(s);
const latin = (bytes: Uint8Array) => new TextDecoder("latin1").decode(bytes);
const PDF = text("%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< >>\n%%EOF\n");
let small: Uint8Array;

const id = extId("club");
const POST = `${id}.post`;
const NOTICE = `${id}.notice`;
const SEAT = `${id}.seat`;
const FORM = `${id}.form`;
const HEALTH = `${id}:health`;
const CARE = `${id}.care`;
const UPDATE = `${id}.update`;
const club = manifest(id, {
  tools: {
    readLetters: {
      description: "Reads the letters members sent to the staff.",
      inputSchema: { type: "object", properties: {} },
      outputSchema: {},
      humanOnly: true,
      permission: HEALTH,
      risk: "read",
    },
  },
  restricted: [HEALTH],
  grantable: [HEALTH],
  objects: {
    // A member's post: its writer's, and read by every signed-in member when it is for everyone.
    post: {
      label: "Post",
      plural: "Posts",
      titleField: "words",
      fields: {
        words: { type: "text", label: "Words" },
        writer: { type: "relation", label: "Writer", to: "person" },
        who: {
          type: "select",
          label: "For",
          options: [
            { value: "everyone", label: "Everyone" },
            { value: "me", label: "Me" },
          ],
        },
        photo: { type: "file", label: "Photo", members: "shared" },
      },
      customer: {
        field: "writer",
        read: ["words", "who", "photo"],
        write: ["words", "who", "photo"],
      },
      signedIn: { read: ["words", "photo"], when: { field: "who", in: ["everyone"] } },
    },
    // A group's notice: staff's, and read by whoever has a seat in the group.
    notice: {
      label: "Notice",
      plural: "Notices",
      titleField: "words",
      fields: {
        words: { type: "text", label: "Words" },
        photo: { type: "file", label: "Photo", members: "shared" },
      },
      customerVia: { from: SEAT, field: "notice", read: ["words", "photo"] },
    },
    seat: {
      label: "Seat",
      plural: "Seats",
      titleField: "name",
      fields: {
        name: { type: "text", label: "Name" },
        holder: { type: "relation", label: "Holder", to: "person" },
        notice: { type: "relation", label: "Notice", to: NOTICE },
      },
      customer: { field: "holder", read: ["name", "notice"], write: [] },
    },
    form: {
      label: "Form",
      plural: "Forms",
      titleField: "name",
      fields: {
        name: { type: "text", label: "Name" },
        person: { type: "relation", label: "Person", to: "person" },
        letter: { type: "file", label: "Letter", members: "private", readers: HEALTH },
      },
      customer: {
        field: "person",
        read: ["name", "letter"],
        write: ["name", "letter"],
        guardians: { write: true },
      },
    },
    // Who looks after whom, and what a member sends to that person alone (ADR 2360).
    care: {
      label: "Care",
      plural: "Care",
      titleField: "name",
      fields: {
        name: { type: "text", label: "Name", required: true },
        person: { type: "relation", label: "Person", to: "person" },
        coach: { type: "user", label: "Coach", personApproves: true },
      },
      team: { person: "person", staff: ["coach"] },
    },
    update: {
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

const links = photoLinks({ secret: "a-test-secret-that-is-long-enough", client: "" });
const NOW = Date.now();
type Who = CustomerPrincipal | ActingUser;
const isStaff = (who: Who): who is ActingUser => "role" in who;
/** A caller's context, at a moment. */
const as = (who: Who, extra: Record<string, unknown> = {}) => {
  const more = { media: store, photoLinks: links, ...extra };
  return isStaff(who) ? context(who, more as never) : outside(who, more as never);
};
const run = (name: string, input: unknown, who: Who, extra: Record<string, unknown> = {}) =>
  call(name, input, as(who, extra) as never);
const ok = async (name: string, input: unknown, who: Who, extra: Record<string, unknown> = {}) => {
  const answer = await run(name, input, who, extra);
  if (!answer.ok) throw new Error(`${name}: ${JSON.stringify(answer.error)}`);
  // biome-ignore lint/suspicious/noExplicitAny: a test reads what the operation answered.
  return answer.value as any;
};
const errorOf = async (name: string, input: unknown, who: Who, extra = {}) => {
  const answer = await run(name, input, who, extra);
  if (answer.ok) throw new Error(`${name} was allowed`);
  // biome-ignore lint/suspicious/noExplicitAny: as above.
  return answer.error as any;
};
const add = async (
  who: Who,
  use = "shared",
  bytes: Uint8Array = small,
  person?: string,
): Promise<string> =>
  (await ok("photo.upload", { use, ...(person ? { person } : {}) }, who, { upload: { bytes } })).id;

const route = (who: Who | typeof PUBLIC, now?: () => Date) => (request: Request) =>
  handlePhotos(request, {
    invoker: coreInvoker,
    context: async () =>
      ("kind" in who && who.kind === "public"
        ? outside(who, { photoLinks: links } as never)
        : as(who as Who, now ? { clock: now } : {})) as never,
    store,
  });
const HOST = "https://gym.example";
const fetchAs = (who: Who | typeof PUBLIC, path: string, now?: () => Date) =>
  route(who, now)(new Request(`${HOST}${path}`));

let admin: ActingUser;
let coach: ActingUser;
let nurse: ActingUser;
let writer: CustomerPrincipal;
let mate: CustomerPrincipal;
let stranger: CustomerPrincipal;
let parent: CustomerPrincipal;
let child: CustomerPrincipal;

async function member(label: string): Promise<CustomerPrincipal> {
  const person = (await invoke("person.create", { displayName: unique(label) }, context(admin))).id;
  const customerId = `cus_${unique(label)}`;
  const at = new Date().toISOString();
  await rawSql.run(
    "INSERT INTO core_customer (id, person_id, email, email_verified, created_at, updated_at) VALUES (?, ?, ?, true, ?, ?)",
    customerId,
    person,
    `${customerId}@members.example`,
    at,
    at,
  );
  return { kind: "customer", customerId, personId: person };
}

/** A post of the writer's with a photo, which every member may read. */
async function post(by = writer) {
  const photo = await add(by);
  const values = { words: "Hi", who: "everyone", photo };
  const record = await ok("fixture.myCreate", { object: POST, values }, by);
  return { photo, record: record.id as string };
}
/** A group's notice with a photo, whose group is the writer and their mate. */
async function notice() {
  const photo = await add(coach);
  const make = async (object: string, values: Record<string, unknown>) =>
    (await invoke("record.create", { object, values }, context(coach))).id;
  const record = await make(NOTICE, { words: "Hi", photo });
  const seats: string[] = [];
  for (const who of [writer, mate]) {
    seats.push(await make(SEAT, { name: "Seat", holder: who.personId, notice: record }));
  }
  return { photo, record, matesSeat: seats[1] as string };
}
const opens = async (who: Who, photo: string) =>
  ((await ok("photo.open", { ids: [photo] }, who)).items as unknown[]).length === 1;
const addressOf = async (who: Who, photo: string, size: "url" | "smallUrl" = "url") =>
  (await ok("photo.open", { ids: [photo] }, who)).items[0][size] as string;
const rows = (where: string, ...values: unknown[]) =>
  rawSql.all<Record<string, unknown>>(
    `SELECT * FROM core_member_file WHERE ${where}`,
    ...(values as never[]),
  );

beforeAll(async () => {
  setPictureMaker(maker);
  small = await fixture("see-through.png");
  admin = await createUser("admin");
  coach = await createUser("member");
  nurse = await createUser("member");
  expect(validateManifest(club).issues).toEqual([]);
  await reconcile(club);
  const now = new Date().toISOString();
  await rawSql.run(
    "INSERT INTO core_extensions (id, source, status, version, commit_oid, manifest, user_id, installed_at, updated_at) VALUES (?, 'shipped', 'active', '1.0.0', 'c1', ?, ?, ?, ?)",
    id,
    JSON.stringify(club),
    admin.id,
    now,
    now,
  );
  await invoke("user.setPermissions", { id: nurse.id, permissions: [HEALTH] }, context(admin));
  [writer, mate, stranger, parent, child] = [
    await member("writer"),
    await member("mate"),
    await member("stranger"),
    await member("parent"),
    await member("child"),
  ];
  await invoke(
    "person.link.add",
    { guardianId: parent.personId, dependantId: child.personId },
    context(admin),
  );
});

describe("what is stored", () => {
  it.each(["gps.jpg", "gps.png", "gps.webp", "gps.heic"])(
    "%s: the place and the camera are in neither stored copy",
    async (name) => {
      const photo = await add(writer, "shared", await fixture(name));
      const [row] = await rows("id = ?", photo);
      const copies = [row?.key, row?.small_key].map((key) => kept.get(key as string) as Uint8Array);
      for (const copy of copies) {
        expect([...copy.subarray(0, 3)]).toEqual([0xff, 0xd8, 0xff]);
        for (const word of ["Exif", "GPS", "33.87", "PhoneCo", "http://ns.adobe.com"]) {
          expect(latin(copy)).not.toContain(word);
        }
      }
      expect(row).toMatchObject({ type: "image/jpeg", attached_at: null, use: "shared" });
      expect(Number(row?.bytes) + Number(row?.small_bytes)).toBe(
        copies.reduce((n, copy) => n + copy.length, 0),
      );
    },
    60_000,
  );

  it("refuses a program, a page and a drawing dressed as a picture, and a PDF that is shared", async () => {
    const before = kept.size;
    const jpeg = await fixture("gps.jpg");
    const dressed: Uint8Array[] = [
      text("MZ\u0090\u0000\u0003 This program cannot be run in DOS mode"),
      text("#!/bin/sh\nrm -rf /"),
      text("<!doctype html><script>alert(1)</script>"),
      text("<svg xmlns='http://www.w3.org/2000/svg' onload='alert(1)'/>"),
      text("GIF89a"),
      // The first bytes of a picture, and a program after them.
      new Uint8Array([0xff, 0xd8, 0xff, ...text("MZ this is a program")]),
      jpeg.subarray(0, Math.floor(jpeg.length / 2)),
      (await fixture("gps.heic")).subarray(0, 4000),
      await fixture("bomb.png"),
      PDF,
    ];
    for (const bytes of dressed) {
      const error = await errorOf("photo.upload", { use: "shared" }, writer, { upload: { bytes } });
      expect(error.code).toBe("invalid_input");
      expect(error.message).toMatch(/^That picture /);
    }
    // A picture with a program after its end keeps the picture alone.
    const tail = new Uint8Array([...jpeg, ...text("MZ hidden program")]);
    const photo = await add(writer, "shared", tail);
    const [row] = await rows("id = ?", photo);
    expect(latin(kept.get(row?.key as string) as Uint8Array)).not.toContain("hidden program");
    expect(kept.size).toBe(before + 2);
  }, 60_000);

  it("keeps a PDF only as a private file, and says what is too big", async () => {
    const letter = await add(writer, "private", PDF);
    expect((await rows("id = ?", letter))[0]).toMatchObject({
      type: "application/pdf",
      small_key: null,
    });
    const big = new Uint8Array(15 * 1024 * 1024 + 1).fill(1);
    expect(
      (await errorOf("photo.upload", { use: "shared" }, writer, { upload: { bytes: big } }))
        .message,
    ).toBe("That picture is too big. Pick one under 15 MB.");
    const long = new Uint8Array(10 * 1024 * 1024 + 1).fill(0x20);
    long.set(PDF);
    expect(
      (await errorOf("photo.upload", { use: "private" }, writer, { upload: { bytes: long } }))
        .message,
    ).toBe("That file is too big. Pick one under 10 MB.");
  });

  it("leaves nothing when the second copy cannot be stored", async () => {
    const before = [...kept.keys()];
    const had = (await rows("true")).length;
    failing = true;
    const error = await errorOf("photo.upload", { use: "shared" }, writer, {
      upload: { bytes: small },
    });
    failing = false;
    expect(error.message).toBe("Your photo wasn't added. Try again in a moment.");
    expect((await rows("true")).length).toBe(had);
    await drain();
    expect([...kept.keys()]).toEqual(before);
  });
});

describe("who may open a shared photo", () => {
  it("whoever reads its post, by an address for them alone, for minutes", async () => {
    const { photo } = await notice();
    expect(await opens(writer, photo)).toBe(true);
    expect(await opens(mate, photo)).toBe(true);
    expect(await opens(coach, photo)).toBe(true);
    expect(await opens(stranger, photo)).toBe(false);

    const address = await addressOf(mate, photo);
    const sent = await fetchAs(mate, address);
    expect(sent.status).toBe(200);
    expect(Object.fromEntries(sent.headers)).toMatchObject({
      "content-type": "image/jpeg",
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'; sandbox",
    });
    expect((await sent.arrayBuffer()).byteLength).toBe(Number(sent.headers.get("content-length")));

    // Copied from the member's phone: nobody else, in the group or outside it, signed in or not.
    const nothing = await (await fetchAs(mate, `/api/v1/photos/mfl_NOTHING`)).text();
    for (const who of [writer, stranger, coach, admin, PUBLIC]) {
      const refused = await fetchAs(who, address);
      expect([refused.status, await refused.text()]).toEqual([404, nothing]);
    }
    // The same member's own, but changed: the size, the time, the file.
    for (const changed of [
      address.replace("large", "small"),
      address.replace(/until=(\d+)/, (_, n) => `until=${Number(n) + 1000}`),
      address.replace(photo, (await notice()).photo),
      address.replace(/signature=.*/, "signature="),
    ]) {
      expect((await fetchAs(mate, changed)).status).toBe(404);
    }
    // Ten minutes on it opens for nobody.
    const later = () => new Date(NOW + 10 * 60_000);
    expect((await fetchAs(mate, address, later)).status).toBe(404);
  });

  it("stops at once when the post is changed, trashed, or its reader leaves the group", async () => {
    const one = await notice();
    const address = await addressOf(mate, one.photo);
    expect((await fetchAs(mate, address)).status).toBe(200);
    await invoke("record.delete", { object: SEAT, id: one.matesSeat }, context(admin));
    expect((await fetchAs(mate, address)).status).toBe(404);
    expect(await opens(writer, one.photo)).toBe(true);
    const two = await notice();
    const second = await addressOf(mate, two.photo);
    await invoke("record.delete", { object: NOTICE, id: two.record }, context(admin));
    expect((await fetchAs(mate, second)).status).toBe(404);
    expect(await opens(writer, two.photo)).toBe(false);
    await invoke("record.restore", { object: NOTICE, id: two.record }, context(admin));
    expect(await opens(mate, two.photo)).toBe(true);

    const three = await post();
    const next = await add(writer);
    await ok(
      "fixture.myUpdate",
      { object: POST, id: three.record, values: { photo: next } },
      writer,
    );
    expect(await opens(mate, three.photo)).toBe(false);
    expect(await opens(mate, next)).toBe(true);
    expect(await rows("id = ?", three.photo)).toEqual([]);
  });

  it("goes only on a record of whoever sent it, once, and only where its use fits", async () => {
    const mine = await add(writer);
    const letter = await add(writer, "private", PDF);
    const create = (who: Who, object: string, values: Record<string, unknown>) =>
      run("fixture.myCreate", { object, values }, who);
    expect((await create(mate, POST, { photo: mine })).ok).toBe(false);
    expect((await create(writer, POST, { photo: letter })).ok).toBe(false);
    expect((await create(writer, FORM, { letter: mine })).ok).toBe(false);
    expect((await create(writer, POST, { photo: mine })).ok).toBe(true);
    expect((await create(writer, POST, { photo: mine })).ok).toBe(false);
    // Staff's own goes on what staff write; a member's does not.
    const staffs = await add(coach);
    const created = await invoke(
      "record.create",
      { object: POST, values: { words: "News", photo: staffs } },
      context(coach),
    );
    expect(created.id).toBeTruthy();
    const other = await add(writer);
    expect(
      (
        await refusal(
          invoke("record.create", { object: POST, values: { photo: other } }, context(coach)),
        )
      ).code,
    ).toBe("invalid_input");
  });
});

describe("a private file", () => {
  it("is opened by its person, their parent and the staff named, each time recorded", async () => {
    const letter = await add(parent, "private", PDF, child.personId);
    await ok(
      "fixture.myCreate",
      { object: FORM, values: { name: "Letter", letter }, forPersonId: child.personId },
      parent,
    );
    expect(await opens(parent, letter)).toBe(true);
    expect(await opens(child, letter)).toBe(true);
    expect(await opens(admin, letter)).toBe(true);
    expect(await opens(nurse, letter)).toBe(true);
    // A coach reads the form, and is not named.
    expect((await ok("record.list", { object: FORM }, coach)).items.length).toBeGreaterThan(0);
    expect(await opens(coach, letter)).toBe(false);
    for (const who of [writer, mate, stranger]) expect(await opens(who, letter)).toBe(false);

    const recorded = async () =>
      rawSql.all<{ result: unknown; customer_id: string | null; user_id: string | null }>(
        "SELECT * FROM core_audit WHERE operation = 'photo.serve' AND CAST(result AS text) LIKE ?",
        `%${letter}%`,
      );
    const before = (await recorded()).length;
    const sent = await fetchAs(parent, await addressOf(parent, letter));
    expect(sent.headers.get("content-disposition")).toMatch(/^attachment/);
    expect((await fetchAs(nurse, await addressOf(nurse, letter))).status).toBe(200);
    expect((await recorded()).length).toBe(before + 2);
    // Someone in it cannot have it "taken down", and it is never listed to be checked.
    expect((await errorOf("photo.takeDown", { id: letter }, parent)).code).toBe("not_found");
  });

  it("is not opened from an address given before its reader lost the permission or the link", async () => {
    const letter = await add(parent, "private", small, child.personId);
    await ok(
      "fixture.myCreate",
      { object: FORM, values: { name: "Two", letter }, forPersonId: child.personId },
      parent,
    );
    const nurses = await addressOf(nurse, letter);
    await invoke("user.setPermissions", { id: nurse.id, permissions: [] }, context(admin));
    expect((await fetchAs(nurse, nurses)).status).toBe(404);
    await invoke("user.setPermissions", { id: nurse.id, permissions: [HEALTH] }, context(admin));
    expect((await fetchAs(nurse, nurses)).status).toBe(200);
    // It is the child's: it goes on no record of the parent's own.
    const next = await add(parent, "private", small, child.personId);
    expect(
      (await run("fixture.myCreate", { object: FORM, values: { letter: next } }, parent)).ok,
    ).toBe(false);
    expect(
      (
        await errorOf("photo.upload", { use: "private", person: child.personId }, stranger, {
          upload: { bytes: small },
        })
      ).code,
    ).toBe("not_found");
  });
});

describe("a private file on a private record", () => {
  it("is opened by the coach it was sent to while they look after its person, and no other staff", async () => {
    const values = { name: "Care", person: writer.personId, coach: coach.id };
    const care = (await invoke("record.create", { object: CARE, values }, context(admin))).id;
    const photo = await add(writer, "private");
    await ok(
      "fixture.myCreate",
      { object: UPDATE, values: { name: "This week", coach: coach.id, photo } },
      writer,
    );
    expect(await opens(writer, photo)).toBe(true);
    expect(await opens(coach, photo)).toBe(true);
    for (const who of [admin, nurse, mate]) expect(await opens(who, photo)).toBe(false);
    // Nor by an assistant or an MCP client of that coach's.
    for (const actor of ["assistant", "mcp"]) {
      const answer = await run("photo.open", { ids: [photo] }, coach, { actor });
      expect(answer.ok ? (answer.value as { items: unknown[] }).items : [], actor).toEqual([]);
    }
    const address = await addressOf(coach, photo);
    expect((await fetchAs(coach, address)).status).toBe(200);
    await invoke(
      "record.update",
      { object: CARE, id: care, values: { coach: nurse.id } },
      context(admin),
    );
    expect((await fetchAs(coach, address)).status).toBe(404);
    expect(await opens(nurse, photo)).toBe(false);
  });
});

describe("the route", () => {
  const send = (
    who: Who | typeof PUBLIC,
    body: Uint8Array,
    headers: Record<string, string> = {},
    query = "use=shared",
  ) =>
    route(who)(
      new Request(`${HOST}/api/v1/photos?${query}`, {
        method: "POST",
        body: body as BodyInit,
        headers: { "content-length": String(body.length), ...headers },
      }),
    );

  it("takes a photo, and leaves nothing of one cut off halfway", async () => {
    const sent = await send(writer, small);
    expect(sent.status).toBe(200);
    const { data } = (await sent.json()) as { data: { id: string } };
    expect((await rows("id = ?", data.id)).length).toBe(1);

    const before = [(await rows("true")).length, kept.size];
    const cut = await send(writer, small.subarray(0, 300), {
      "content-length": String(small.length),
    });
    expect(cut.status).toBe(400);
    expect(await cut.text()).toContain("Your photo didn't all arrive. Try again.");
    // The connection dies while it is read.
    const dying = new Request(`${HOST}/api/v1/photos?use=shared`, {
      method: "POST",
      headers: { "content-length": String(small.length) },
      body: new ReadableStream({
        start(controller) {
          controller.enqueue(small.subarray(0, 100));
          controller.error(new Error("gone"));
        },
      }),
      duplex: "half",
    } as RequestInit);
    expect((await route(writer)(dying)).status).toBeGreaterThanOrEqual(400);
    expect([(await rows("true")).length, kept.size]).toEqual(before);
  });

  it("refuses one said to be too big before reading it, another site's page, and no session", async () => {
    let read = false;
    const huge = new Request(`${HOST}/api/v1/photos?use=shared`, {
      method: "POST",
      headers: { "content-length": String(16 * 1024 * 1024) },
      body: new ReadableStream(
        {
          pull(controller) {
            read = true;
            controller.close();
          },
        },
        { highWaterMark: 0 },
      ),
      duplex: "half",
    } as RequestInit);
    expect((await route(writer)(huge)).status).toBe(413);
    expect(read).toBe(false);
    expect((await send(writer, small, { origin: "https://elsewhere.example" })).status).toBe(403);
    expect((await send(PUBLIC, small)).status).toBeGreaterThanOrEqual(400);
    expect((await send(writer, small, {}, "use=other")).status).toBe(400);
  });
});

describe("limits", () => {
  it(`takes ${MEMBER_FILES_PER_DAY} a day, however many arrive at once, and more the next day`, async () => {
    const busy = await member("busy");
    await rawSql.run(
      "INSERT INTO core_member_file_day (customer_id, day, files) VALUES (?, ?, ?)",
      busy.customerId,
      new Date().toISOString().slice(0, 10),
      MEMBER_FILES_PER_DAY - 1,
    );
    const both = await Promise.all(
      [1, 2, 3].map(() =>
        // PDFs, which wait for no picture to be made: all three reach the count together.
        run("photo.upload", { use: "private" }, busy, { upload: { bytes: PDF } }),
      ),
    );
    expect(both.filter((answer) => answer.ok).length).toBe(1);
    expect(both.find((answer) => !answer.ok)).toMatchObject({
      error: { message: "You've added 30 photos today. You can add more tomorrow." },
    });
    const tomorrow = () => new Date(NOW + 86_400_000);
    expect(
      (
        await run("photo.upload", { use: "shared" }, busy, {
          upload: { bytes: small },
          clock: tomorrow,
        })
      ).ok,
    ).toBe(true);
  });

  it("makes one picture at a time for an account, and nobody else waits for it", async () => {
    const [greedy, other] = [await member("greedy"), await member("other")];
    let release = () => {};
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    let started = 0;
    setPictureMaker({
      make: async (...args) => {
        started += 1;
        if (started === 1) await held;
        return maker.make(...args);
      },
    });
    try {
      const first = run("photo.upload", { use: "shared" }, greedy, { upload: { bytes: small } });
      await expect.poll(() => started).toBe(1);
      for (let i = 0; i < 10; i++) {
        const again = await errorOf("photo.upload", { use: "shared" }, greedy, {
          upload: { bytes: small },
        });
        expect(again).toMatchObject({ code: "rate_limited", details: { reason: "busy" } });
      }
      expect(started).toBe(1);
      await add(other);
      release();
      expect((await first).ok).toBe(true);
      // The turn was given back.
      await add(greedy);
    } finally {
      release();
      setPictureMaker(maker);
    }
  });

  it("counts a refused picture as a try, and stops an account that keeps sending them", async () => {
    const bad = await member("bad");
    let made = 0;
    setPictureMaker({
      make: async () => {
        made += 1;
        return { ok: false, reason: "damaged" };
      },
    });
    const send = (extra = {}) =>
      errorOf("photo.upload", { use: "shared" }, bad, { upload: { bytes: small }, ...extra });
    try {
      expect((await send()).details.reason).toBe("type");
      await rawSql.run(
        "UPDATE core_member_file_turn SET tries = ? WHERE account = ?",
        MEMBER_PICTURE_TRIES_PER_DAY - 1,
        bad.customerId,
      );
      expect((await send()).details.reason).toBe("type");
      expect(await send()).toMatchObject({
        message: "You've tried a lot of photos today. You can add more tomorrow.",
        details: { reason: "day_full" },
      });
      expect(made).toBe(2);
      // The next day starts again.
      const clock = () => new Date(NOW + 86_400_000);
      expect((await send({ clock })).details.reason).toBe("type");
      // A turn the host never gave back, because it stopped, lapses.
      await rawSql.run(
        "UPDATE core_member_file_turn SET making_at = ? WHERE account = ?",
        new Date(NOW + 86_400_000).toISOString(),
        bad.customerId,
      );
      expect((await send({ clock })).details.reason).toBe("busy");
      const later = () => new Date(NOW + 86_400_000 + 6 * 60_000);
      expect((await send({ clock: later })).details.reason).toBe("type");
    } finally {
      setPictureMaker(maker);
    }
  });

  it("holds a member to their own space, and gives it back when they delete one", async () => {
    const full = await member("full");
    const photo = await add(full);
    await rawSql.run(
      "INSERT INTO core_member_file (id, use, customer_id, person_id, type, key, bytes, width, height, small_key, small_bytes, created_at) VALUES (?, 'shared', ?, ?, 'image/jpeg', ?, ?, 10, 10, ?, 0, ?)",
      "mfl_FULL",
      full.customerId,
      full.personId,
      "photos/mfl_FULL",
      MEMBER_FILES_MAX_BYTES - 100,
      "photos/mfl_FULL-small",
      new Date().toISOString(),
    );
    expect(
      (await errorOf("photo.checkUpload", { use: "shared", bytes: 5000 }, full)).details.reason,
    ).toBe("person_full");
    // Somebody else's cannot be deleted, and says no more than that it is not found.
    expect((await errorOf("photo.delete", { id: "mfl_FULL" }, writer)).code).toBe("not_found");
    await ok("photo.delete", { id: "mfl_FULL" }, full);
    await ok("photo.checkUpload", { use: "shared", bytes: 5000 }, full);
    expect(await rows("id = ?", photo)).toHaveLength(1);
  });

  it("counts in the business's own storage, which no upload goes past", async () => {
    const before = await ok("file.storage.get", {}, admin);
    const photo = await add(writer);
    const [row] = await rows("id = ?", photo);
    const after = await ok("file.storage.get", {}, admin);
    expect(after.usedBytes - before.usedBytes).toBe(Number(row?.bytes) + Number(row?.small_bytes));
    const cap = () =>
      rawSql.run("INSERT INTO core_member_file_guard (rule, ok) SELECT 'cap', false");
    await expect(cap()).rejects.toThrow();
  });
});

describe("taking one down", () => {
  it("hides it from everyone at once, asks staff to check, and they put it back or remove it", async () => {
    const { photo } = await notice();
    const [mates, writers] = [await addressOf(mate, photo), await addressOf(writer, photo)];
    expect((await errorOf("photo.takeDown", { id: photo }, stranger)).code).toBe("not_found");
    expect(await ok("photo.takeDown", { id: photo }, mate)).toEqual({ id: photo, hidden: true });
    expect((await fetchAs(mate, mates)).status).toBe(404);
    expect((await fetchAs(writer, writers)).status).toBe(404);
    for (const who of [mate, writer, coach, admin]) expect(await opens(who, photo)).toBe(false);

    expect((await errorOf("photo.toCheck", {}, coach)).code).toBe("forbidden");
    expect((await errorOf("photo.toCheck", {}, writer)).code).toBe("unknown_operation");
    const item = (await ok("photo.toCheck", {}, admin)).items.find(
      (i: { id: string }) => i.id === photo,
    );
    // Added by staff, so by nobody; and whoever checks reads who asked.
    expect(item).toMatchObject({
      object: NOTICE,
      askedBy: mate.personId,
      askedByName: expect.stringMatching(/^mate/),
      addedBy: null,
      hidden: true,
    });
    expect((await fetchAs(admin, item.url)).status).toBe(200);

    await ok("photo.putBack", { id: photo }, admin);
    expect(await opens(mate, photo)).toBe(true);
    expect(
      (await ok("photo.toCheck", {}, admin)).items.map((i: { id: string }) => i.id),
    ).not.toContain(photo);
    // Asked again: listed again, and up until staff have looked.
    expect(await ok("photo.takeDown", { id: photo }, mate)).toEqual({ id: photo, hidden: false });
    expect(await opens(writer, photo)).toBe(true);
    expect((await ok("photo.toCheck", {}, admin)).items.map((i: { id: string }) => i.id)).toContain(
      photo,
    );

    const theirs = await post();
    await ok("photo.takeDown", { id: theirs.photo }, stranger);
    expect(
      (await ok("photo.toCheck", {}, admin)).items.find(
        (i: { id: string }) => i.id === theirs.photo,
      ),
    ).toMatchObject({ addedBy: { id: writer.personId, name: expect.stringMatching(/^writer/) } });

    const [row] = await rows("id = ?", photo);
    await ok("photo.remove", { id: photo }, admin);
    expect(await opens(writer, photo)).toBe(false);
    await drain();
    expect([kept.has(row?.key as string), kept.has(row?.small_key as string)]).toEqual([
      false,
      false,
    ]);
  });
});

describe("a profile picture", () => {
  it("is a square its person, their parent and staff see, and nobody else; a new one replaces it", async () => {
    const first = await add(writer, "profile", await fixture("gps.jpg"));
    const [row] = await rows("id = ?", first);
    expect(row?.width).toBe(row?.height);
    const seen = async (who: Who, person: string) =>
      (await ok("photo.profile.get", { people: [person] }, who)).items.length;
    expect(await seen(writer, writer.personId)).toBe(1);
    expect(await seen(coach, writer.personId)).toBe(1);
    expect(await seen(mate, writer.personId)).toBe(0);
    await add(parent, "profile", small, child.personId);
    expect(await seen(parent, child.personId)).toBe(1);
    expect(await seen(writer, child.personId)).toBe(0);

    const next = await add(writer, "profile");
    expect(
      (await rows("use = 'profile' AND person_id = ?", writer.personId)).map((r) => r.id),
    ).toEqual([next]);
    await drain();
    expect(kept.has(row?.key as string)).toBe(false);
    expect((await errorOf("photo.profile.remove", { person: writer.personId }, mate)).code).toBe(
      "not_found",
    );
    await ok("photo.profile.remove", {}, writer);
    expect(await seen(writer, writer.personId)).toBe(0);
  });
});

describe("children", () => {
  it("share nothing until a human admin turns it on, and what they sent before cannot go up after it is off", async () => {
    const refusedFor = async (who: Who) =>
      (await errorOf("photo.upload", { use: "shared" }, who, { upload: { bytes: small } })).details
        .rule;
    expect(await refusedFor(child)).toBe("child_no_sharing");
    // Their own file for staff, and their picture, are not sharing.
    await add(child, "private", PDF);
    const settings = await ok("photo.settings.get", {}, admin);
    expect(settings.childrenMayShare).toBe(false);
    expect(settings.warning).toContain("lawyer");
    expect((await errorOf("photo.settings.set", { childrenMayShare: true }, coach)).code).toBe(
      "forbidden",
    );
    expect(
      (
        await refusal(
          invoke(
            "photo.settings.set",
            { childrenMayShare: true },
            context(admin, { actor: "mcp", origin: { surface: "mcp" } } as never),
          ),
        )
      ).code,
    ).toBeTruthy();
    await ok("photo.settings.set", { childrenMayShare: true }, admin);
    const photo = await add(child);
    await ok("photo.settings.set", { childrenMayShare: false }, admin);
    const tried = await run("fixture.myCreate", { object: POST, values: { photo } }, child);
    expect(tried.ok).toBe(false);
  });
});

describe("who is a child", () => {
  it("goes by the date of birth when one is held, linked to a parent or not", async () => {
    const share = async (who: Who) =>
      (await run("photo.upload", { use: "shared" }, who, { upload: { bytes: small } })).ok;
    const year = new Date().getUTCFullYear();
    const born = (who: CustomerPrincipal, age: number) =>
      invoke(
        "person.birthDate.set",
        { personId: who.personId, birthDate: `${year - age}-01-01` },
        context(admin),
      );
    const teen = await member("teen");
    expect(await share(teen)).toBe(true);
    await born(teen, 14);
    expect(await share(teen)).toBe(false);
    // Grown up, though a parent is still linked.
    const grown = await member("grown");
    await invoke(
      "person.link.add",
      { guardianId: parent.personId, dependantId: grown.personId },
      context(admin),
    );
    expect(await share(grown)).toBe(false);
    await born(grown, 30);
    expect(await share(grown)).toBe(true);
  });
});

describe("what goes with what", () => {
  it("purges what nothing took and what is a day in the Trash, and nothing else", async () => {
    const waiting = await add(writer);
    const gone = await post();
    const stays = await post();
    await invoke("record.delete", { object: POST, id: gone.record }, context(admin));
    await purgeMemberFiles(db.query, new Date());
    expect(await rows("id IN (?, ?)", waiting, gone.photo)).toHaveLength(2);
    await purgeMemberFiles(db.query, new Date(Date.now() + 25 * 3_600_000));
    expect(await rows("id IN (?, ?)", waiting, gone.photo)).toHaveLength(0);
    expect(await rows("id = ?", stays.photo)).toHaveLength(1);
  });

  it("moves with a merge, and is deleted with its person, both sizes", async () => {
    const [keep, twice] = [await member("keep"), await member("twice")];
    const face = await add(twice, "profile");
    const letter = await add(twice, "private", PDF);
    await rawSql.run("UPDATE core_customer SET status = 'disabled' WHERE id = ?", twice.customerId);
    await invoke(
      "person.merge",
      { survivorId: keep.personId, mergedId: twice.personId },
      context(admin),
    );
    expect((await rows("id IN (?, ?)", face, letter)).map((r) => r.person_id)).toEqual([
      keep.personId,
      keep.personId,
    ]);
    const keys = (await rows("person_id = ?", keep.personId)).flatMap((r) =>
      [r.key, r.small_key].filter(Boolean),
    ) as string[];
    expect(keys.length).toBe(3);
    await invoke("person.erase", { id: keep.personId, confirm: true } as never, context(admin));
    expect(await rows("person_id = ?", keep.personId)).toEqual([]);
    await drain();
    expect(keys.some((key) => kept.has(key))).toBe(false);
  });

  it("after a merge, a member deletes what the deleted account sent, and nothing a parent sent", async () => {
    const [keep, twice] = [await member("kept"), await member("double")];
    const [mine, letter] = [await add(twice), await add(twice, "private", PDF)];
    expect((await errorOf("photo.delete", { id: letter }, keep)).code).toBe("not_found");
    await rawSql.run("UPDATE core_customer SET status = 'disabled' WHERE id = ?", twice.customerId);
    await invoke(
      "person.merge",
      { survivorId: keep.personId, mergedId: twice.personId },
      context(admin),
    );
    expect((await errorOf("photo.delete", { id: letter }, stranger)).code).toBe("not_found");
    await ok("photo.delete", { id: mine }, keep);
    await ok("photo.delete", { id: letter }, keep);
    expect(await rows("id IN (?, ?)", mine, letter)).toEqual([]);

    // About the child, but the parent's account sent it and is still here: the parent's to delete.
    const about = await add(parent, "private", PDF, child.personId);
    expect((await errorOf("photo.delete", { id: about }, child)).code).toBe("not_found");
    await ok("photo.delete", { id: about }, parent);
  });

  it("no AI, no MCP client and no practitioner reaches any of it", async () => {
    const names = ["photo.open", "photo.upload", "photo.toCheck", "photo.remove", "photo.takeDown"];
    for (const name of names) {
      const error = await refusal(
        coreInvoker.invokeByName(
          name,
          { id: "mfl_A", ids: ["mfl_A"], use: "shared" },
          context(admin, { actor: "assistant", origin: { surface: "assistant" } } as never),
        ),
      );
      expect(["forbidden", "unknown_operation", "invalid_input"]).toContain(error.code);
      if (name !== "photo.upload") expect(error.code).not.toBe("not_found");
    }
  });
});

describe("a photo on a post in a group (ADR 2090)", () => {
  const circle = extId("circle");
  const GROUP_POST = `${circle}.post`;
  const make = async (object: string, values: Record<string, unknown>) =>
    (await invoke("record.create", { object: `${circle}.${object}`, values }, context(admin))).id;

  beforeAll(async () => {
    // The circle the other tests use, open to people without a plan, with a photo on its posts.
    const given = structuredClone(clubManifest(circle));
    const posts = given.objects?.post;
    if (!posts?.customer || posts.circle?.role !== "post") throw new Error("no posts");
    const declared = {
      ...given,
      settings: {
        ...given.settings,
        holders: { type: "boolean", label: "Only people with a plan", default: false },
        sharePhotos: { type: "boolean", label: "Share photos", default: true },
      },
      objects: {
        ...given.objects,
        post: {
          ...posts,
          fields: { ...posts.fields, photo: { type: "file", label: "Photo", members: "shared" } },
          customer: {
            ...posts.customer,
            read: [...posts.customer.read, "photo"],
            write: [...(posts.customer.write ?? []), "photo"],
          },
          circle: {
            ...posts.circle,
            read: [...posts.circle.read, "photo"],
            photos: { fields: ["photo"], on: "sharePhotos" },
          },
        },
      },
    } as typeof given;
    expect(validateManifest(declared).issues).toEqual([]);
    await reconcile(declared);
    const now = new Date().toISOString();
    await rawSql.run(
      "INSERT INTO core_extensions (id, source, status, version, commit_oid, manifest, user_id, installed_at, updated_at) VALUES (?, 'shipped', 'active', '1.0.0', 'c1', ?, ?, ?, ?)",
      circle,
      JSON.stringify(declared),
      admin.id,
      now,
      now,
    );
  });

  it("opens for its author and the group, for nobody else, and for the author alone once removed", async () => {
    const group = await make("group", { name: "Early crew", people: "join" });
    await make("member", { group, person: writer.personId });
    const seat = await make("member", { group, person: mate.personId });
    const photo = await add(writer);
    const { id: record } = await ok(
      "fixture.myCreate",
      { object: GROUP_POST, values: { words: "Hi", group, photo } },
      writer,
    );
    expect(await opens(writer, photo)).toBe(true);
    expect(await opens(mate, photo)).toBe(true);
    expect(await opens(stranger, photo)).toBe(false);

    // An address already given stops with the read: the mate leaves the group, then comes back.
    const address = await addressOf(mate, photo);
    expect((await fetchAs(mate, address)).status).toBe(200);
    const seated = (state: string) =>
      invoke(
        "record.update",
        { object: `${circle}.member`, id: seat, values: { state } },
        context(admin),
      );
    await seated("left");
    expect(await opens(mate, photo)).toBe(false);
    expect((await fetchAs(mate, address)).status).toBe(404);
    await seated("in");
    expect(await opens(mate, photo)).toBe(true);

    await invoke(
      "record.update",
      { object: GROUP_POST, id: record, values: { state: "removed" } },
      context(admin),
    );
    expect(await opens(mate, photo)).toBe(false);
    expect(await opens(writer, photo)).toBe(true);
  });

  it("is refused while the business has people's photos off; words still go", async () => {
    const share = (on: boolean) =>
      invoke(
        "extensionSettings.update",
        { extension: circle, values: { sharePhotos: on } },
        context(admin),
      );
    const post = (values: Record<string, unknown>) =>
      ["fixture.myCreate", { object: GROUP_POST, values }, writer] as const;
    await share(false);
    const photo = await add(writer);
    expect(await errorOf(...post({ words: "Hi", photo }))).toMatchObject({
      code: "forbidden",
      details: { reason: "photos_off" },
    });
    await ok(...post({ words: "Hi" }));
    await share(true);
    await ok(...post({ words: "Hi", photo }));
  });
});
