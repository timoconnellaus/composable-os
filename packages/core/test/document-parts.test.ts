// Issue #1152: what a declared part that adds a kind to a published document (ADR 1130) leaves
// behind when it turns on or off at an awkward moment. A publish and the change of schema race; a
// public read that began before the change ends after it; a version of the pack drops the part or
// changes what it adds; and the pack the part needs is quarantined before it is switched off.
import { beforeEach, describe, expect, it } from "vitest";
import {
  type ActingUser,
  invoke,
  refreshSchemaRegistry,
  setContentCacheStore,
} from "../src/index.ts";
import { call, outside, PUBLIC } from "./customer-fixtures.ts";
import { rawSql } from "./database.ts";
import { extId, manifest } from "./extension-helpers.ts";
import { context, createUser, db, refusal } from "./helpers.ts";
import { racingDatabase } from "./racing-database.ts";

/** A lesson of a kind, with a picture in it. */
const lesson = (extra: Record<string, unknown> = {}) => ({
  type: "object",
  fields: { picture: { type: "ref", to: "media" } },
  ...extra,
});

const things = {
  thing: {
    label: "Thing",
    plural: "Things",
    titleField: "name",
    fields: { name: { type: "text", label: "Name", required: true } },
  },
};

let admin: ActingUser;
let needed: string;
let school: string;
let COURSE: string;
let picture: string;
let versions: Map<string, unknown>;

/** The host's shipped packs: the version of each is the last put in `versions`. */
const extensionHost = {
  offers: async () => [],
  shipped: async () => [needed, school].map((id) => ({ id, version: "1.0.0" })),
  commitShipped: async (id: string) => ({
    commit: [...versions.keys()].filter((c) => c.startsWith(`${id}@`)).at(-1),
  }),
  evaluate: async ({ commit }: { commit: string }) => ({
    ok: true,
    manifest: versions.get(commit),
  }),
};

const as = (extra: Record<string, unknown> = {}) =>
  context(admin, { extensionHost, ...extra } as never);

/** The school pack: a course whose outline holds "read" lessons and, with the part, "train" ones. */
const schoolPack = (part: Record<string, unknown> | null) =>
  manifest(school, {
    objects: {
      course: {
        label: "Course",
        plural: "Courses",
        titleField: "title",
        fields: {
          title: { type: "text", label: "Title", required: true },
          slug: { type: "slug", label: "Slug" },
          outline: {
            type: "document",
            label: "Outline",
            schema: {
              root: {
                type: "object",
                fields: {
                  lessons: {
                    type: "array",
                    max: 20,
                    of: { type: "union", tag: "kind", variants: { read: lesson() } },
                  },
                },
              },
            },
          },
        },
        publishable: { content: ["title", "outline"], slug: "slug" },
        public: { read: ["title", "slug", "outline"] },
      },
    },
    ...(part
      ? {
          parts: {
            training: {
              label: "Training",
              description: "Training lessons.",
              needs: [needed],
              documentVariants: { "course.outline": { lessons: { train: part } } },
            },
          },
        }
      : {}),
  } as never);

const install = async (id: string, version: string, pack: unknown) => {
  versions.set(`${id}@${version}`, pack);
  await invoke("extension.install", { id, shipped: true, joins: [] }, as());
  await refreshSchemaRegistry(db.query);
};
const turn = async (id: string, on: boolean, extra: Record<string, unknown> = {}) => {
  await invoke(on ? "extension.enable" : "extension.disable", { id }, as(extra));
  await refreshSchemaRegistry(db.query);
};

const createCourse = (title: string) =>
  invoke(
    "record.create",
    {
      object: COURSE,
      values: { title, outline: { lessons: [{ kind: "train", picture }] } },
    },
    as(),
  );
const publish = (id: string, extra: Record<string, unknown> = {}) =>
  invoke("record.publish", { object: COURSE, id }, as(extra));
const mediaOf = async (id: string) =>
  (
    await rawSql.all<{ media_id: string; reach: string }>(
      "SELECT media_id, reach FROM core_published_media WHERE record_id = ?",
      id,
    )
  ).map((row) => [row.media_id, row.reach]);
/** The kinds of lesson the public reads in a course. */
const kindsRead = async (slug: string, handle = db) => {
  const read = await call(
    "content.get",
    { object: COURSE, slug },
    outside(PUBLIC, { db: handle } as never),
  );
  const { values } = (read as { value: { values: { outline: { lessons: { kind: string }[] } } } })
    .value;
  return values.outline.lessons.map((l) => l.kind);
};
const partsOn = async () =>
  (
    await rawSql.first<{ parts_on: string }>(
      "SELECT CAST(parts_on AS text) AS parts_on FROM core_extensions WHERE id = ?",
      school,
    )
  )?.parts_on;

beforeEach(async () => {
  admin = await createUser("admin");
  needed = extId("gear");
  school = extId("school");
  COURSE = `${school}.course`;
  versions = new Map();
  const media = await invoke(
    "media.upload",
    { name: "p.png", alt: "A picture" },
    as({
      media: { put: async () => {}, get: async () => null, delete: async () => {} },
      upload: {
        bytes: new Uint8Array([
          0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 1,
          0, 0, 0, 1, 0, 0, 0, 0, 0,
        ]),
      },
    }),
  );
  picture = media.id;
  await install(needed, "1", manifest(needed, { objects: things } as never));
  await install(school, "1", schoolPack(lesson()));
  expect(await partsOn()).toContain("training");
});

describe("a publish and a part that turns on, at once (issue #1152, 1)", () => {
  it("a publish planned before the part turned on is refused, and its media is found the next time", async () => {
    const course = await createCourse("Raced");
    await turn(needed, false);
    const racing = racingDatabase(db, { beforeBatch: () => turn(needed, true) });
    const refused = await refusal(publish(course.id, { db: racing.db }));
    expect(racing.fired).toBe(true);
    expect(refused).toMatchObject({ code: "conflict", details: { reason: "moved_meanwhile" } });
    await publish(course.id);
    expect(await mediaOf(course.id)).toEqual([[picture, "all"]]);
  });

  it("the part is refused when a publish lands after it read what is published, and turns on the next time", async () => {
    const course = await createCourse("Raced");
    await turn(needed, false);
    const racing = racingDatabase(db, { beforeBatch: () => publish(course.id) });
    const refused = await refusal(turn(needed, true, { db: racing.db }));
    expect(racing.fired).toBe(true);
    expect(refused).toMatchObject({ code: "conflict", details: { reason: "moved_meanwhile" } });
    expect(await mediaOf(course.id)).toEqual([]);
    await turn(needed, true);
    expect(await mediaOf(course.id)).toEqual([[picture, "all"]]);
  });
});

describe("a public read that spans the change (issue #1152, 2)", () => {
  it("keeps its old answer where no later read finds it", async () => {
    const entries = new Map<string, string>();
    setContentCacheStore({
      async match(request) {
        const hit = entries.get(request.url);
        return hit === undefined ? undefined : new Response(hit);
      },
      async put(request, response) {
        entries.set(request.url, await response.text());
      },
    });
    try {
      const course = await createCourse("Spanned");
      await publish(course.id);
      await turn(needed, false);
      // The schema is loaded, then the part turns on, then the generation is read.
      const racing = racingDatabase(db, {
        afterRead: {
          matches: (sql) => sql.includes("core_extension_fields") && sql.includes("AS stamp"),
          run: () => turnElsewhere(needed),
        },
      });
      expect(await kindsRead("spanned", racing.db)).toEqual([]);
      expect(racing.fired).toBe(true);
      expect(entries.size).toBe(1);
      expect(await kindsRead("spanned")).toEqual(["train"]);
      // And a second read of the new schema is answered from the cache.
      const kept = entries.size;
      expect(await kindsRead("spanned")).toEqual(["train"]);
      expect(entries.size).toBe(kept);
    } finally {
      setContentCacheStore(undefined);
    }
  });

  /** Turns the pack on as another process would: this one's registry keeps the schema it has. */
  async function turnElsewhere(id: string) {
    await invoke("extension.enable", { id }, as());
  }
});

describe("a version of the pack that changes what a part adds (issue #1152, 3)", () => {
  const generation = async () =>
    Number(
      (
        await rawSql.first<{ generation: number }>(
          "SELECT generation FROM core_content_generation WHERE object_type = ?",
          COURSE,
        )
      )?.generation ?? 0,
    );

  it("lists the media again and drops cached reads, on an upgrade and on a rollback", async () => {
    const course = await createCourse("Upgraded");
    await publish(course.id);
    expect(await mediaOf(course.id)).toEqual([[picture, "all"]]);

    // The part stays on, and its lessons' pictures are now for those with access.
    let before = await generation();
    await install(school, "2", schoolPack(lesson({ holders: true })));
    expect(await mediaOf(course.id)).toEqual([[picture, "holders"]]);
    expect(await generation()).toBeGreaterThan(before);

    // The part is dropped: nothing the public reads shows the picture.
    before = await generation();
    await install(school, "3", schoolPack(null));
    expect(await mediaOf(course.id)).toEqual([]);
    expect(await generation()).toBeGreaterThan(before);

    // Back to the first version.
    before = await generation();
    await invoke("extension.rollback", { id: school, commit: `${school}@1` }, as());
    await refreshSchemaRegistry(db.query);
    expect(await mediaOf(course.id)).toEqual([[picture, "all"]]);
    expect(await generation()).toBeGreaterThan(before);
  });

  it("reads what is published a page at a time, and all of it", async () => {
    const course = await createCourse("Many");
    await publish(course.id);
    await turn(needed, false);
    // More versions than one page holds, each a copy of this one.
    await rawSql.run(
      "INSERT INTO core_publish_version (object_type, record_id, version, content, bytes, current, published_at) SELECT object_type, 'copy_' || lpad(CAST(n AS text), 3, '0'), 1, content, bytes, true, published_at FROM core_publish_version, generate_series(1, 120) n WHERE record_id = ?",
      course.id,
    );
    await turn(needed, true);
    const listed = await rawSql.first<{ n: number }>(
      "SELECT count(DISTINCT record_id) AS n FROM core_published_media WHERE object_type = ? AND media_id = ?",
      COURSE,
      picture,
    );
    expect(Number(listed?.n)).toBe(121);
  });

  it("an object that keeps no versions any more lists no media, and lists it again once it does", async () => {
    const course = await createCourse("Ended");
    await publish(course.id);
    const next = schoolPack(lesson());
    const { course: object } = next.objects;
    delete (object as { publishable?: unknown }).publishable;
    await install(school, "2", next);
    expect(await mediaOf(course.id)).toEqual([]);
    await install(school, "3", schoolPack(lesson()));
    expect(await mediaOf(course.id)).toEqual([[picture, "all"]]);
  });

  it("an upgrade that leaves the documents as they are reads nothing again", async () => {
    const course = await createCourse("Unchanged");
    await publish(course.id);
    const before = await generation();
    const next = schoolPack(lesson());
    const { course: object } = next.objects;
    if (object) object.plural = "All courses";
    await install(school, "2", next);
    expect(await generation()).toBe(before);
    expect(await mediaOf(course.id)).toEqual([[picture, "all"]]);
  });
});

describe("a quarantined pack that is switched off (issue #1152, 4)", () => {
  it("turns off the parts that wait on it, and on again with it", async () => {
    await rawSql.run("UPDATE core_extensions SET status = 'quarantined' WHERE id = ?", needed);
    expect(await partsOn()).toContain("training");
    await turn(needed, false);
    expect(await partsOn()).not.toContain("training");
    await turn(needed, true);
    expect(await partsOn()).toContain("training");
  });

  it("switched on from quarantine, leaves them on", async () => {
    await rawSql.run("UPDATE core_extensions SET status = 'quarantined' WHERE id = ?", needed);
    await turn(needed, true);
    expect(await partsOn()).toContain("training");
  });
});
