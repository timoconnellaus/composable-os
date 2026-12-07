// Scenarios for stage 89 step 4 against real bindings: an object made only from
// archetypes.scheduled with a crew refuses a crew member booked in two places at once (the
// `staffed` rule, with no rule of its own), and the mark's states map reaches schema.objects.
import { env } from "cloudflare:workers";
import * as sdk from "@composable-os/sdk";
import { beforeAll, describe, expect, it } from "vitest";
import { type ActingUser, coreRegistry, createInvoker, type ObjectInfo } from "../src/index.ts";
import { extId, manifest, reconcile } from "./extension-helpers.ts";
import { context, createUser } from "./helpers.ts";

// biome-ignore lint/suspicious/noExplicitAny: scenarios read manifests loosely, as the API is the builder's
type Obj = Record<string, any>;
const { archetypes, adopt, adoptAlongside, defineExtension, toManifest } = sdk as unknown as Obj;
const { invoke } = createInvoker(coreRegistry);

const NOW = "2031-05-31T00:00:00.000Z";
const at = (day: string, time: string) => `2031-06-${day}T${time}:00.000Z`;

function crewFixture(id: string) {
  const part = archetypes.scheduled({
    object: `${id}.visit`,
    type: `${id}.kind`,
    staff: { crew: "place" },
  });
  const offered: Obj = part.alongside ?? {};
  const childName = Object.entries(offered.objects ?? {}).find(([, o]) => (o as Obj).staffed)?.[0];
  const childOwn: Obj = {};
  if (childName && !offered.objects[childName].label) {
    childOwn[childName] = { label: "Crew place", plural: "Crew places" };
  }
  const setup = adoptAlongside(part, { objects: childOwn });
  const own: Obj = {};
  if (!part.object.label) Object.assign(own, { label: "Visit", plural: "Visits" });
  if (!part.object.titleField) own.titleField = part.fields.title ?? "title";
  const extension = defineExtension({
    id,
    version: "1.0.0",
    contractVersion: 1,
    permissions: {},
    objects: {
      kind: {
        label: "Kind",
        plural: "Kinds",
        titleField: "name",
        fields: { name: { type: "text", label: "Name", required: true } },
      },
      ...setup.objects,
      visit: adopt(part, own),
    },
    settings: setup.settings,
  });
  return {
    childName: childName as string,
    manifest: sdk.manifestSchema.parse(toManifest(extension)) as Obj,
  };
}

const ext = extId("sch");
const marked = extId("schm");
let admin: ActingUser | undefined;
let fixture: ReturnType<typeof crewFixture>;
const as = (user: ActingUser | undefined) =>
  // biome-ignore lint/style/noNonNullAssertion: set in each describe's beforeAll
  context(user!, { clock: () => new Date(NOW) });
type Values = Record<string, unknown>;
const create = (object: string, values: Values) =>
  invoke("record.create", { object, values }, as(admin)) as Promise<Values & { id: string }>;
const get = async (object: string, id: string) =>
  ((await invoke("record.get", { object, id }, as(admin))) as { values: Values }).values;

const VISIT = () => `${ext}.visit`;
const CHILD = () => `${ext}.${fixture.childName}`;
const childSpec = () => fixture.manifest.objects[fixture.childName];

async function visit(starts: string, ends: string) {
  const kind = (await create(`${ext}.kind`, { name: "Electrical" })).id;
  return (
    await create(VISIT(), { title: "Visit", type: kind, starts, ends, zone: "Australia/Sydney" })
  ).id;
}
async function place(visitId: string, userId: string) {
  const spec = childSpec();
  return create(CHILD(), { [spec.staffed.timesFrom]: visitId, [spec.staffed.who.field]: userId });
}

describe("a crew object made only from archetypes.scheduled", () => {
  beforeAll(async () => {
    admin ??= await createUser("admin");
    fixture = crewFixture(ext);
    await reconcile(fixture.manifest as never, NOW);
    await env.DB.prepare(
      "INSERT INTO core_extensions (id, source, status, version, commit_oid, manifest, user_id, installed_at, updated_at) VALUES (?, 'shipped', 'active', '1.0.0', 'c1', '{}', ?, ?, ?)",
    )
      .bind(ext, admin.id, NOW, NOW)
      .run();
  }, 60_000);

  it("installs, and a crew place takes its visit's start and end", async () => {
    const v = await visit(at("10", "09:00"), at("10", "11:00"));
    const user = await createUser("member");
    const p = await place(v, user.id);
    const spec = childSpec();
    const values = await get(CHILD(), p.id);
    expect(values[spec.staffed.starts]).toBe(at("10", "09:00"));
    expect(values[spec.staffed.ends]).toBe(at("10", "11:00"));
  });

  it("refuses a crew member booked in two places at once", async () => {
    const a = await visit(at("12", "09:00"), at("12", "11:00"));
    const b = await visit(at("12", "10:00"), at("12", "12:00"));
    const user = await createUser("member");
    await place(a, user.id);
    await expect(place(b, user.id)).rejects.toMatchObject({
      code: "conflict",
      details: { rule: "double_booked" },
    });
  });

  it("books the same crew member on visits that do not overlap", async () => {
    const a = await visit(at("14", "09:00"), at("14", "11:00"));
    const b = await visit(at("14", "11:00"), at("14", "13:00"));
    const user = await createUser("member");
    await place(a, user.id);
    await expect(place(b, user.id)).resolves.toMatchObject({ id: expect.any(String) });
  });
});

describe("the mark's states map", () => {
  beforeAll(async () => {
    admin ??= await createUser("admin");
    // An object written by hand with its own states, marked scheduled with a states map.
    await reconcile(
      manifest(marked, {
        objects: {
          session: {
            label: "Session",
            plural: "Sessions",
            titleField: "title",
            fields: {
              title: { type: "text", label: "Title" },
              startsAt: { type: "datetime", label: "Starts" },
              endsAt: { type: "datetime", label: "Ends" },
              zone: { type: "timezone", label: "Time zone" },
              state: {
                type: "select",
                label: "State",
                options: [
                  { value: "booked", label: "Booked" },
                  { value: "finished", label: "Finished" },
                  { value: "called_off", label: "Called off" },
                ],
              },
            },
            states: {
              field: "state",
              initial: "booked",
              moves: [
                { from: "booked", to: "finished", by: ["staff"] },
                { from: "booked", to: "called_off", by: ["staff"] },
              ],
            },
            archetype: {
              name: "scheduled",
              fields: { starts: "startsAt", ends: "endsAt" },
              states: { booked: "scheduled", finished: "done", called_off: "cancelled" },
            },
          },
        },
      } as never),
      NOW,
    );
  }, 60_000);

  it("reaches schema.objects beside the field map", async () => {
    const info = (
      (await invoke("schema.objects", { object: `${marked}.session` }, as(admin))) as {
        objects: ObjectInfo[];
      }
    ).objects[0] as Obj;
    expect(info.archetype).toMatchObject({
      name: "scheduled",
      fields: { starts: "startsAt", ends: "endsAt" },
      states: { booked: "scheduled", finished: "done", called_off: "cancelled" },
    });
  });
});
