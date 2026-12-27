// Stage 156 (ADR 2160): people shown to each other. The picture beside what someone posted, and who
// is going to a class: only people who said yes, only to someone who holds a place or could book,
// never a child, never someone blocked, and never a Person's id.
import { validateManifest } from "@composable-os/sdk";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  type ActingUser,
  type CustomerPrincipal,
  getObject,
  invoke,
  photoLinks,
} from "../src/index.ts";
import { isShownTo, makersPictures, readGoing } from "../src/visibility/shown.ts";
import {
  CLUB_BLOCK,
  CLUB_COMMENT,
  CLUB_LIKE,
  CLUB_POST,
  CLUB_PROFILE,
  clubManifest,
  installClub,
} from "./circle-fixtures.ts";
import { call, outside } from "./customer-fixtures.ts";
import { db, rawSql } from "./database.ts";
import { extId, manifest, reconcile } from "./extension-helpers.ts";
import { context, createUser, unique } from "./helpers.ts";

const id = extId("hall");
const KLASS = `${id}.klass`;
const BOOKING = `${id}.booking`;
const option = (value: string) => ({ value, label: value });
const hall = manifest(id, {
  settings: { whosGoing: { type: "boolean", label: "Who's going", default: true } },
  objects: {
    klass: {
      label: "Class",
      plural: "Classes",
      titleField: "name",
      fields: {
        name: { type: "text", label: "Name" },
        places: { type: "number", label: "Places" },
        ends: { type: "datetime", label: "Ends" },
        state: {
          type: "select",
          label: "State",
          options: ["on", "off"].map(option),
          default: "on",
        },
        who: {
          type: "select",
          label: "For",
          options: [
            { value: "all", label: "All" },
            { value: "staff", label: "Staff" },
          ],
          default: "all",
        },
      },
      capacity: {
        places: "places",
        going: { setting: "whosGoing", until: "ends", when: { field: "state", in: ["on"] } },
      },
      signedIn: { read: ["name"], when: { field: "who", in: ["all"] } },
    },
    booking: {
      label: "Booking",
      plural: "Bookings",
      titleField: "name",
      fields: {
        name: { type: "text", label: "Name" },
        klass: { type: "relation", label: "Class", to: KLASS },
        person: { type: "relation", label: "Person", to: "person" },
        state: {
          type: "select",
          label: "State",
          options: ["booked", "cancelled"].map((value) => ({ value, label: value })),
        },
      },
      customer: {
        field: "person",
        read: ["name", "klass", "state"],
        write: [],
        guardians: { write: false },
      },
      states: {
        field: "state",
        initial: "booked",
        moves: [{ from: "booked", to: "cancelled", by: ["staff"], final: true }],
      },
      claims: { on: "klass", confirmed: ["booked"] },
    },
  },
});

let admin: ActingUser;
const profiles = new Map<string, string>();
const staff = (name: string, input: unknown) =>
  invoke(name as "record.create", input as never, context(admin)) as Promise<{ id: string }>;
const make = async (object: string, values: Record<string, unknown>) =>
  (await staff("record.create", { object, values })).id;

async function member(
  givenName: string,
  familyName: string,
  { plan = true, yes = true, picture = true } = {},
): Promise<CustomerPrincipal> {
  const person = await staff("person.create", { givenName, familyName });
  const who: CustomerPrincipal = {
    kind: "customer",
    customerId: `cus_${unique("m")}`,
    personId: person.id,
  };
  if (plan) {
    await rawSql.run(
      "INSERT INTO core_allowance (object_type, record_id, person_id, per, zone, live, updated_at) VALUES ('test.pass', ?, ?, 'total', 'Australia/Sydney', true, ?)",
      `rec_${unique("pass")}`,
      who.personId,
      new Date().toISOString(),
    );
  }
  profiles.set(who.personId, await make(CLUB_PROFILE, { person: who.personId }));
  if (yes) await say(who, true);
  if (picture) await givePicture(who);
  return who;
}
/** A profile picture, as the upload leaves it. */
async function givePicture(who: CustomerPrincipal): Promise<string> {
  const file = `mfl_${unique("face")}`;
  const now = new Date().toISOString();
  await rawSql.run(
    "INSERT INTO core_member_file (id, use, person_id, customer_id, type, key, bytes, width, height, small_key, small_bytes, attached_at, created_at) VALUES (?, 'profile', ?, ?, 'image/jpeg', ?, 10, 5, 5, ?, 5, ?, ?)",
    file,
    who.personId,
    who.customerId,
    `photos/${file}`,
    `photos/${file}-s`,
    now,
    now,
  );
  return file;
}
const pictureOf = async (who: CustomerPrincipal) =>
  (
    await rawSql.all<{ id: string }>(
      "SELECT id FROM core_member_file WHERE use = 'profile' AND person_id = ?",
      who.personId,
    )
  )[0]?.id as string;
const klass = (values: Record<string, unknown> = {}) =>
  make(KLASS, {
    name: "Reformer",
    places: 20,
    ends: new Date(Date.now() + 3_600_000).toISOString(),
    ...values,
  });
const book = (on: string, who: CustomerPrincipal) =>
  make(BOOKING, { name: "b", klass: on, person: who.personId });
const reader = (principal: CustomerPrincipal) => ({ db: db.query, principal });
const going = (who: CustomerPrincipal, on: string) => readGoing(reader(who), KLASS, on);
const names = async (who: CustomerPrincipal, on: string) =>
  (await going(who, on))?.people.map((p) => p.name);
const say = (who: CustomerPrincipal, onLists: boolean) =>
  call(
    "fixture.myUpdate",
    { object: CLUB_PROFILE, id: profiles.get(who.personId), values: { onLists } },
    outside(who),
  );
const links = photoLinks({ secret: "a-test-secret-that-is-long-enough", client: "" });
const opens = async (who: CustomerPrincipal, picture: string) => {
  const answer = await call(
    "photo.open",
    { ids: [picture] },
    outside(who, { photoLinks: links } as never),
  );
  if (!answer.ok) throw new Error(JSON.stringify(answer.error));
  return (answer.value as { items: unknown[] }).items.length === 1;
};

let priya: CustomerPrincipal;
let tom: CustomerPrincipal;

beforeAll(async () => {
  admin = await createUser("admin");
  await installClub(admin);
  expect(validateManifest(hall).issues).toEqual([]);
  await reconcile(hall);
  const now = new Date().toISOString();
  await rawSql.run(
    "INSERT INTO core_extensions (id, source, status, version, commit_oid, manifest, user_id, installed_at, updated_at) VALUES (?, 'shipped', 'active', '1.0.0', 'c1', ?, ?, ?, ?)",
    id,
    JSON.stringify(hall),
    admin.id,
    now,
    now,
  );
  priya = await member("Priya", "Nair");
  tom = await member("Tom", "Ferreira");
});
beforeEach(async () => {
  await invoke(
    "extensionSettings.update",
    { extension: id, values: { whosGoing: true } },
    context(admin),
  );
});

describe("the declaration", () => {
  const issues = (change: (m: ReturnType<typeof clubManifest>) => void) => {
    const m = structuredClone(clubManifest(extId("bad")));
    change(m);
    return validateManifest(m).issues.map((i) => i.message);
  };
  it("asks people before it shows them, and says when a post shows", () => {
    expect(
      issues((m) => {
        const field = m.objects?.profile?.fields.onLists;
        if (field) field.default = true;
      }),
    ).toEqual(['"onLists" starts off: a person says yes to being shown']);
    expect(
      issues((m) => {
        const circle = m.objects?.post?.circle;
        if (circle?.role === "post") {
          circle.from = "words";
          circle.photos = { fields: ["words"], on: "hideAfter" };
        }
      }),
    ).toEqual([
      '"words" must be a datetime field of post',
      "Its extension says when a post shows: customer.write may not list it",
      '"words" must be a file field customers share',
      '"hideAfter" must be a boolean setting of this extension',
    ]);
  });
  it("shows who is going only by a setting of its own", () => {
    const m = structuredClone(hall);
    const capacity = m.objects?.klass?.capacity;
    if (capacity) {
      capacity.going = { setting: "nobody", until: "name", when: { field: "state", in: ["gone"] } };
    }
    expect(validateManifest(m).issues.map((i) => i.message)).toEqual([
      '"nobody" must be a boolean setting of this extension',
      '"name" must be a datetime field of klass',
      '"state" must be a select field of klass with the choices gone',
    ]);
  });
});

describe("a post written for later", () => {
  it("is nobody's to read, answer or report until its time", async () => {
    const later = new Date(Date.now() + 3_600_000).toISOString();
    const post = await make(CLUB_POST, { words: "Tomorrow's news", kind: "business", at: later });
    const read = () => call("my.get", { object: CLUB_POST, id: post }, outside(tom));
    expect(await read()).toMatchObject({ ok: false, error: { code: "not_found" } });
    expect(
      await call("fixture.myCreate", { object: CLUB_LIKE, values: { post } }, outside(tom)),
    ).toMatchObject({ ok: false, error: { code: "not_found" } });
    await invoke(
      "record.update",
      { object: CLUB_POST, id: post, values: { at: new Date(Date.now() - 1000).toISOString() } },
      context(admin),
    );
    expect(await read()).toMatchObject({ ok: true });
  });
});

describe("who is going", () => {
  it("is the person's own yes: no staff, AI or import says it for them, or takes it back", async () => {
    const wes = await member("Wes", "Hart", { yes: false });
    const id = profiles.get(wes.personId);
    const { personId } = await member("Uma", "Reid", { yes: false });
    for (const ctx of [context(admin), context(admin, { actor: "assistant" } as never)]) {
      for (const [name, input] of [
        ["record.update", { object: CLUB_PROFILE, id, values: { onLists: true } }],
        ["record.create", { object: CLUB_PROFILE, values: { person: personId, onLists: true } }],
      ] as const) {
        await expect(invoke(name as "record.create", input as never, ctx)).rejects.toMatchObject({
          code: "forbidden",
          details: { reason: "their_choice" },
        });
      }
    }
    expect(await say(wes, true)).toMatchObject({ ok: true });
  });

  it("shows those who said yes, by picture and short name, and never whose", async () => {
    const quiet = await member("Quinn", "Hale", { yes: false });
    const plain = await member("Zed", "Moss", { picture: false });
    const on = await klass();
    for (const who of [tom, quiet, plain]) await book(on, who);
    const seen = await going(priya, on);
    expect(seen).toEqual({
      count: 2,
      people: [
        { name: "Tom F", picture: await pictureOf(tom) },
        { name: "Zed M", picture: null },
      ],
    });
    const said = JSON.stringify(seen);
    for (const secret of ["Quinn", "Ferreira", tom.personId]) expect(said).not.toContain(secret);
  });

  it("counts them all and shows five", async () => {
    const on = await klass();
    for (const name of ["Ada", "Bo", "Cy", "Di", "Eli", "Flo", "Gus"]) {
      await book(on, await member(name, "Test"));
    }
    const seen = await going(priya, on);
    expect(seen?.count).toBe(7);
    expect(seen?.people).toHaveLength(5);
  });

  it("a change of mind takes them off every class at once, and their picture with it", async () => {
    const nia = await member("Nia", "Park");
    const [one, two] = [await klass(), await klass()];
    for (const on of [one, two]) await book(on, nia);
    const face = await pictureOf(nia);
    expect([await names(priya, one), await names(priya, two)]).toEqual([["Nia P"], ["Nia P"]]);
    expect(await opens(priya, face)).toBe(true);
    expect(await say(nia, false)).toMatchObject({ ok: true });
    expect([await names(priya, one), await names(priya, two)]).toEqual([[], []]);
    expect(await opens(priya, face)).toBe(false);
    expect(await opens(nia, face)).toBe(true);
  });

  it("is told only to someone who holds a place or could book", async () => {
    const on = await klass();
    await book(on, tom);
    const passing = await member("Pat", "Drew", { plan: false });
    expect(await going(passing, on)).toBeNull();
    expect(await opens(passing, await pictureOf(tom))).toBe(false);
    const own = await book(on, passing);
    expect(await names(passing, on)).toEqual(["Pat D", "Tom F"]);
    await invoke(
      "record.update",
      { object: BOOKING, id: own, values: { state: "cancelled" } },
      context(admin),
    );
    expect(await going(passing, on)).toBeNull();
    // A class they can't read is not there.
    const hidden = await klass({ who: "staff" });
    await book(hidden, tom);
    await expect(going(priya, hidden)).rejects.toMatchObject({ code: "not_found" });
  });

  it("never shows a child, nor shows one anybody, whatever was chosen", async () => {
    const leo = await member("Leo", "Nair");
    const on = await klass();
    await book(on, leo);
    await book(on, tom);
    const face = await pictureOf(leo);
    await staff("person.birthDate.set", { personId: leo.personId, birthDate: "2016-04-02" });
    expect(await names(priya, on)).toEqual(["Tom F"]);
    expect(await opens(priya, face)).toBe(false);
    expect(await going(leo, on)).toBeNull();
    // And nobody turns it on for them.
    expect(await say(leo, true)).toMatchObject({ ok: false, error: { code: "forbidden" } });
  });

  it("keeps two people apart once either blocked the other", async () => {
    const ana = await member("Ana", "Bell");
    const ben = await member("Ben", "Cole");
    const on = await klass();
    for (const who of [ana, ben]) await book(on, who);
    const post = await call(
      "fixture.myCreate",
      { object: CLUB_POST, values: { words: "Hi" } },
      outside(ben),
    );
    if (!post.ok) throw new Error("no post");
    expect(await names(ana, on)).toEqual(["Ana B", "Ben C"]);
    await call(
      "fixture.myCreate",
      { object: CLUB_BLOCK, values: { post: (post.value as { id: string }).id } },
      outside(ana),
    );
    expect(await names(ana, on)).toEqual(["Ana B"]);
    expect(await names(ben, on)).toEqual(["Ben C"]);
    expect(await opens(ben, await pictureOf(ana))).toBe(false);
  });

  it("is off when the business turns it off", async () => {
    const on = await klass();
    await book(on, tom);
    await invoke(
      "extensionSettings.update",
      { extension: id, values: { whosGoing: false } },
      context(admin),
    );
    expect(await going(priya, on)).toBeNull();
  });

  it("is told to nobody once the class is over or cancelled, and closes the pictures", async () => {
    const rae = await member("Rae", "Lund");
    const face = await pictureOf(rae);
    for (const change of [
      { ends: new Date(Date.now() - 60_000).toISOString() },
      { state: "off" },
    ]) {
      const on = await klass();
      for (const who of [rae, priya]) await book(on, who);
      expect(await names(priya, on)).toEqual(["Priya N", "Rae L"]);
      expect(await opens(priya, face)).toBe(true);
      await invoke("record.update", { object: KLASS, id: on, values: change }, context(admin));
      expect(await going(priya, on)).toBeNull();
      expect(await opens(priya, face)).toBe(false);
    }
  });

  it("is a pack's to ask for, never a caller's", async () => {
    const on = await klass();
    for (const [name, input] of [
      ["circle.going", { object: KLASS, id: on }],
      ["circle.pictures", { object: CLUB_POST, ids: ["rec_1"] }],
    ] as const) {
      expect((await call(name, input, outside(priya))).ok, name).toBe(false);
    }
  });
});

describe("the picture beside what someone wrote", () => {
  const wrote = async (who: CustomerPrincipal, object: string, values: Record<string, unknown>) => {
    const made = await call("fixture.myCreate", { object, values }, outside(who));
    if (!made.ok) throw new Error(JSON.stringify(made.error));
    return (made.value as { id: string }).id;
  };
  const object = (name: string) => {
    const found = getObject(name);
    if (!found) throw new Error(name);
    return found;
  };
  it("opens for whoever reads the post, and closes when it is removed", async () => {
    const ivy = await member("Ivy", "Lane", { yes: false });
    const face = await pictureOf(ivy);
    expect(await opens(priya, face)).toBe(false);
    const post = await wrote(ivy, CLUB_POST, { words: "First one" });
    const seen = await makersPictures(reader(priya), object(CLUB_POST), [post]);
    expect([...seen]).toEqual([[post, face]]);
    expect(await opens(priya, face)).toBe(true);
    // To look at, never to change: another's picture is not theirs to take away.
    expect(
      await call("photo.profile.remove", { person: ivy.personId }, outside(priya)),
    ).toMatchObject({ ok: false });
    await invoke(
      "record.update",
      { object: CLUB_POST, id: post, values: { state: "removed" } },
      context(admin),
    );
    expect(await opens(priya, face)).toBe(false);
    expect((await makersPictures(reader(priya), object(CLUB_POST), [post])).size).toBe(0);
    // A comment shows it too.
    const other = await wrote(tom, CLUB_POST, { words: "Mine" });
    const comment = await wrote(ivy, CLUB_COMMENT, { words: "Nice", post: other });
    expect(
      (await makersPictures(reader(priya), object(CLUB_COMMENT), [comment])).get(comment),
    ).toBe(face);
    expect(await isShownTo(reader(priya), ivy.personId)).toBe(true);
  });
});
