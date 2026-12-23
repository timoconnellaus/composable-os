// Jobs and Stock together on the real host, as the first trade business will use them (stage 104,
// "First customer live": scheduling and stocktaking): a tradie who is on a job's crew also holds
// a van. The office sets the van's stock, the tradie reads it and records what they used on a
// job, and the van is counted and set. It also records what is not there yet, so the day it is
// built this test says so: a part used on a job does not come off the van (stage 105, "Not in
// this stage"). Every name and number is invented.
import {
  type ActingUser,
  type ExtensionHost,
  type InvocationContext,
  invokeByName,
  refreshSchemaRegistry,
} from "@composable-os/core";
import { beforeAll, describe, expect, it } from "vitest";
import { GPS_JPEG } from "../../../packages/core/test/fixtures/record-files/photos.ts";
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
const staff = (user: ActingUser, extra: Partial<InvocationContext> = {}): InvocationContext => ({
  actor: "human",
  user,
  origin: { surface: "ui" },
  db,
  extensionHost: shippedHost,
  ...extra,
});
/** Record files' bytes, in memory. */
const stored = new Map<string, Uint8Array>();
const media = {
  put: async (key: string, bytes: Uint8Array) => void stored.set(key, bytes.slice()),
  get: async (key: string) => {
    const bytes = stored.get(key);
    return bytes ? { body: new Response(bytes).body as ReadableStream, size: bytes.length } : null;
  },
  delete: async (keys: string[]) => {
    for (const key of keys) stored.delete(key);
  },
};
const jpeg = () => Uint8Array.from(atob(GPS_JPEG), (c) => c.charCodeAt(0));
/** A photo a person uploads from their phone, waiting for its record. */
const upload = async (user: ActingUser, input: Record<string, unknown> = {}) =>
  (
    (await invokeByName(
      "file.upload",
      { name: "photo.jpg", ...input },
      staff(user, { media, upload: { bytes: jpeg() } } as never),
    )) as { id: string }
  ).id;
const run = <T = Record<string, unknown>>(name: string, input: unknown, user: ActingUser) =>
  invokeByName(name, input, staff(user)) as Promise<T>;
const refused = async (call: Promise<unknown>) => {
  try {
    await call;
  } catch (error) {
    const e = error as { code?: string; details?: { code?: string } };
    return e.code === "extension_error" ? e.details?.code : e.code;
  }
  throw new Error("expected a refusal");
};

const PART = "stockkeeping.part";
let admin: ActingUser;
let office: ActingUser;
let tradie: ActingUser;
let van: string;
let warehouse: string;
let outlet: string;
let cable: string;

const create = async (object: string, values: Record<string, unknown>) =>
  (await run<{ id: string }>("record.create", { object, values }, admin)).id;
const held = async (part: string, place: string) =>
  (
    await run<{ places?: { place: string; onHand: number }[] }>(
      "stock.get",
      { object: PART, id: part },
      admin,
    )
  ).places?.find((p) => p.place === place)?.onHand ?? 0;

beforeAll(async () => {
  admin = await createAdmin();
  await run("extension.install", { id: "jobs", shipped: true }, admin);
  await run("extension.install", { id: "stockkeeping", shipped: true }, admin);
  await refreshSchemaRegistry(db.query);
  office = await createMember();
  const id = `usr_${unique("t")}`;
  const now = new Date().toISOString();
  await rawSql.run(
    "INSERT INTO core_user (id, name, email, email_verified, created_at, updated_at, role) VALUES (?, ?, ?, TRUE, ?, ?, 'member')",
    id,
    "Sam Example",
    `${unique("sam")}@example.com`,
    now,
    now,
  );
  tradie = { id, email: "", name: "Sam Example", role: "member" } as ActingUser;
  await run("user.setPackRole", { id: tradie.id, role: "jobs.crew" }, admin);

  warehouse = await create("stockkeeping.place", { name: unique("Warehouse "), kind: "warehouse" });
  van = await create("stockkeeping.place", { name: unique("Van "), kind: "vehicle" });
  await create("stockkeeping.holder", { place: van, staff: tradie.id, name: tradie.name });
  outlet = await create(PART, { name: unique("Double power point "), code: "GPO-2" });
  cable = await create(PART, { name: unique("Cable 2.5 mm "), unit: "Metres" });
  for (const [part, place, quantity] of [
    [outlet, warehouse, 40],
    [outlet, van, 10],
    [cable, van, 100],
  ] as const) {
    await run("stock.opening", { object: PART, id: part, place, quantity }, admin);
  }
}, 180_000);

/** A job with a visit booked for the tradie, some days out. */
async function bookedJob(days = 3): Promise<{ jobId: string; visitId: string }> {
  const customer = await run<{ id: string }>(
    "person.create",
    { givenName: "Mira", familyName: unique("Example") },
    admin,
  );
  const job = await run<{ jobId: string }>(
    "x.jobs.enquire",
    {
      title: "Two power points in the garage",
      customerId: customer.id,
      site: { line1: `${unique("")} Example Street`, suburb: "Tarrow Bend" },
    },
    office,
  );
  const type = (
    await run<{ items: { id: string }[] }>(
      "record.list",
      { object: "jobs.visittype", limit: 1 },
      admin,
    )
  ).items[0]?.id;
  const starts = new Date(Date.now() + days * 86_400_000).toISOString();
  const booked = await run<{ visitId: string }>(
    "x.jobs.bookVisit",
    { jobId: job.jobId, visitTypeId: type, starts, crew: [{ staffId: tradie.id }] },
    office,
  );
  return { ...job, visitId: booked.visitId };
}

describe("a tradie with a van, a job and a stocktake", () => {
  it("the tradie, held to the crew role, reads their own van and no other place", async () => {
    const places = await run<{ places: { id: string }[] }>("x.stockkeeping.myPlaces", {}, tradie);
    expect(places.places.map((p) => p.id)).toEqual([van]);
    const mine = await run<{ parts: { partId: string; onHand: number }[] }>(
      "x.stockkeeping.myStockAt",
      { placeId: van },
      tradie,
    );
    expect(mine.parts.map((p) => [p.partId, p.onHand]).sort()).toEqual(
      [
        [outlet, 10],
        [cable, 100],
      ].sort(),
    );
    expect(await refused(run("x.stockkeeping.myStockAt", { placeId: warehouse }, tradie))).toBe(
      "forbidden",
    );
  });

  it("parts used on a job are written on the job, and the van is set right by its next count", async () => {
    const job = await bookedJob();
    // The tradie writes what they used: two power points, with the part's code.
    const used = await run<{ lineId: string; existing: boolean }>(
      "x.jobs.addMaterial",
      { jobId: job.jobId, description: "Double power point", quantity: 2, itemCode: "GPO-2" },
      tradie,
    );
    expect(used.lineId).toBeTruthy();
    expect(used.existing).toBe(false);
    // Not built (stage 105, "Not in this stage"): the van still says 10. The job's line and the
    // van's stock are not joined, so the number is wrong until the van is counted.
    expect(await held(outlet, van)).toBe(10);

    // The office starts a stocktake of the van; the tradie counts it; the office finishes.
    expect(await refused(run("x.stockkeeping.startStocktake", { placeId: van }, tradie))).toBe(
      "forbidden",
    );
    const { stocktakeId } = await run<{ stocktakeId: string }>(
      "x.stockkeeping.startStocktake",
      { placeId: van },
      office,
    );
    for (const [partId, counted] of [
      [outlet, 8],
      [cable, 100],
    ] as const) {
      await run(
        "x.stockkeeping.countMine",
        { stocktakeId, partId, counted, countId: unique("count-") },
        tradie,
      );
    }
    const detail = await run<{ short: number; over: number; notCounted: unknown[] }>(
      "x.stockkeeping.stocktake",
      { stocktakeId },
      office,
    );
    expect(detail).toMatchObject({ short: 1, over: 0, notCounted: [] });
    expect(await refused(run("x.stockkeeping.finishStocktake", { stocktakeId }, tradie))).toBe(
      "forbidden",
    );
    await run("x.stockkeeping.finishStocktake", { stocktakeId }, office);
    expect(await held(outlet, van)).toBe(8);
    expect(await held(outlet, warehouse)).toBe(40);
  });
  it("a part used on a visit comes off the van and goes on the job, and Undo takes both back", async () => {
    const job = await bookedJob(5);
    await run("user.setPermissions", { id: tradie.id, permissions: ["stockkeeping:use"] }, admin);
    const before = await held(cable, van);
    const requestId = unique("use-");
    const use = (quantity: number) =>
      run<{ useId: string; quantity: number; onHand: number }>(
        "x.stockkeeping.useMine",
        { placeId: van, partId: cable, quantity, usedOn: "12 Example Street", requestId },
        tradie,
      );
    const used = await use(5);
    expect(used).toMatchObject({ quantity: 5, onHand: before - 5 });
    // The press sent again as another number: what came off the van is what is answered.
    expect(await use(3)).toMatchObject({ useId: used.useId, quantity: 5, onHand: before - 5 });
    expect(await held(cable, van)).toBe(before - 5);

    // The use's id is the job's key: sent twice, one line.
    const add = () =>
      run<{ lineId: string; existing: boolean }>(
        "x.jobs.addMaterial",
        {
          jobId: job.jobId,
          description: "Cable 2.5 mm",
          quantity: used.quantity,
          unit: "Metres",
          requestId: used.useId,
        },
        tradie,
      );
    const line = await add();
    expect((await add()).lineId).toBe(line.lineId);
    const materials = async () =>
      (
        await run<{ materials: { id: string; quantity: number; mine: boolean }[] }>(
          "x.jobs.myJob",
          { jobId: job.jobId },
          tradie,
        )
      ).materials;
    expect(await materials()).toEqual([
      expect.objectContaining({ id: line.lineId, quantity: 5, mine: true }),
    ]);

    // Undo: off the job, then back on the van. Under the crew role, their own draft only.
    await run("x.jobs.removeMaterial", { lineId: line.lineId }, tradie);
    expect(await materials()).toEqual([]);
    await run("x.stockkeeping.putBackMine", { useId: used.useId }, tradie);
    expect(await held(cable, van)).toBe(before);
    // The office's line on the same job is not the tradie's to take back.
    const theirs = await run<{ lineId: string }>(
      "x.jobs.addMaterial",
      { jobId: job.jobId, description: "Conduit", quantity: 1 },
      office,
    );
    expect(await refused(run("x.jobs.removeMaterial", { lineId: theirs.lineId }, tradie))).toBe(
      "forbidden",
    );
  });

  it("a tradie adds a photo to their visit from the phone, and takes back only their own", async () => {
    const job = await bookedJob(7);
    const { visitId } = job;

    // The crew role uploads a waiting file and nothing else of files.
    const fileId = await upload(tradie);
    expect(await refused(run("file.serve", { id: fileId }, tradie))).toBe("forbidden");
    expect(await refused(run("file.delete", { id: fileId }, tradie))).toBe("forbidden");
    const requestId = unique("photo-");
    const add = () =>
      run<{ photoId: string; existing: boolean }>(
        "x.jobs.addPhoto",
        { visitId, fileId, requestId },
        tradie,
      );
    const photo = await add();
    expect(photo.existing).toBe(false);
    // Sent again, one photo.
    expect(await add()).toEqual({ photoId: photo.photoId, existing: true });
    const photos = async () =>
      (
        await run<{
          photos: {
            id: string;
            visitId: string;
            mine: boolean;
            takenByName: string;
            sent: boolean;
          }[];
        }>("x.jobs.myJob", { jobId: job.jobId }, tradie)
      ).photos;
    expect(await photos()).toEqual([
      // No time came with it, so the photo says its time is when it was sent.
      expect.objectContaining({
        id: photo.photoId,
        visitId,
        mine: true,
        takenByName: tradie.name,
        sent: true,
      }),
    ]);
    // The office is given the job's photos with each picture's file and its visit's times; the
    // tradie's role is not (it never reads a picture back).
    const listed = await run<{
      photos: {
        id: string;
        picture: string | null;
        sent: boolean;
        takenByName: string | null;
        visit: { id: string; starts: string | null } | null;
      }[];
      more: boolean;
    }>("x.jobs.jobPhotos", { jobId: job.jobId }, office);
    expect(listed.more).toBe(false);
    expect(listed.photos).toEqual([
      expect.objectContaining({
        id: photo.photoId,
        picture: fileId,
        sent: true,
        takenByName: tradie.name,
        visit: expect.objectContaining({ id: visitId, starts: expect.any(String) }),
      }),
    ]);
    expect(await refused(run("x.jobs.jobPhotos", { jobId: job.jobId }, tradie))).toBe("forbidden");
    // The office reads the picture with the job; the tradie's role does not read it back.
    expect(
      (await invokeByName("file.serve", { id: fileId }, staff(office, { media } as never))) as {
        id: string;
      },
    ).toMatchObject({ id: fileId, type: "image/jpeg" });
    expect(
      await refused(run("record.get", { object: "jobs.photo", id: photo.photoId }, tradie)),
    ).toBe("forbidden");

    // Someone else's upload is not theirs to attach, and a visit they are not on takes none.
    const theirs = await upload(office);
    expect(
      await refused(
        run("x.jobs.addPhoto", { visitId, fileId: theirs, requestId: unique("photo-") }, tradie),
      ),
    ).toBe("invalid_input");
    const other = await run<{ jobId: string }>(
      "x.jobs.enquire",
      {
        title: "Someone else's job",
        site: { line1: `${unique("")} Sample Road`, suburb: "Fig Hollow" },
      },
      office,
    );
    const type = (
      await run<{ items: { id: string }[] }>(
        "record.list",
        { object: "jobs.visittype", limit: 1 },
        admin,
      )
    ).items[0]?.id;
    const elsewhere = await run<{ visitId: string }>(
      "x.jobs.bookVisit",
      {
        jobId: other.jobId,
        visitTypeId: type,
        starts: new Date(Date.now() + 9 * 86_400_000).toISOString(),
        crew: [{ staffId: office.id }],
      },
      office,
    );
    const mine = await upload(tradie);
    expect(
      await refused(
        run(
          "x.jobs.addPhoto",
          { visitId: elsewhere.visitId, fileId: mine, requestId: unique("photo-") },
          tradie,
        ),
      ),
    ).toBe("not_found");
    // A note is not the crew's to put a file on.
    expect(await refused(upload(tradie, { note: "act_nothing" }))).toBe("forbidden");

    // The office's photo on the tradie's visit stays; their own goes.
    const officePhoto = await run<{ photoId: string }>(
      "x.jobs.addPhoto",
      { visitId, fileId: theirs, requestId: unique("photo-") },
      office,
    );
    expect(await refused(run("x.jobs.removePhoto", { photoId: officePhoto.photoId }, tradie))).toBe(
      "forbidden",
    );
    await run("x.jobs.removePhoto", { photoId: photo.photoId }, tradie);
    await run("x.jobs.removePhoto", { photoId: photo.photoId }, tradie);
    expect((await photos()).map((p) => p.id)).toEqual([officePhoto.photoId]);
    // One taken off a visit is not among the job's photos in the office either.
    expect(
      (
        await run<{ photos: { id: string }[] }>("x.jobs.jobPhotos", { jobId: job.jobId }, office)
      ).photos.map((p) => p.id),
    ).toEqual([officePhoto.photoId]);
  });
});
