// Stage 23, acceptance criterion 9 (ADR 0417): the contract guard. The HTTP surface's manifest
// for each audience is committed as a golden file, packages/core/api/v1/<audience>.json, and this
// test fails while the registry and the files differ, saying what in the change would break a
// client compiled against the committed files. So a change to the API is always a diff, and a
// breaking one says so.
//
// To update the files after changing the API on purpose:
//   pnpm --filter @composable-os/core api-contract
import { env } from "@composable-os/db/testing/env";
import { partsSummary, toManifest, withAllParts } from "@composable-os/sdk";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import customer from "../api/v1/customer.json";
import practitioner from "../api/v1/practitioner.json";
import publicContract from "../api/v1/public.json";
import roles from "../api/v1/roles.json";
import staff from "../api/v1/staff.json";
import { audiencesOf } from "../src/audiences.ts";
import {
  API_VERSION,
  type ApiContract,
  breakingChanges,
  buildContract,
  contractFor,
  coreRegistry,
  defineOperation,
  forPacks,
  OWNER_CLIENT_OPERATIONS,
  ownerClientOperations,
  PACK_ROLE_FACES,
  PACK_ROLE_PHOTO_SERVE,
  PACK_ROLE_PRIVATE_FILES,
  type PackRolesFile,
  packRoleReaches,
  withPacks,
} from "../src/index.ts";
import { releasePackExtensions, releasePackIds, releasePackTools } from "./release-packs.ts";

// Every pack the release carries (packs/*), each tool named with its pack in the files.
const shippedTools = releasePackTools;
const contract = buildContract([...coreRegistry.list(), ...shippedTools]);
// The release's files are the union over every pack it carries, each tool named with its pack.
const computed = {
  staff: withPacks(contractFor(contract, "staff"), releasePackIds),
  customer: withPacks(contractFor(contract, "customer"), releasePackIds),
  public: withPacks(contractFor(contract, "public"), releasePackIds),
  // Stage 43 (ADR 0581): what a signed-in practitioner may call.
  practitioner: withPacks(contractFor(contract, "practitioner"), releasePackIds),
};
// Each carried pack's roles (ADR 0436) and the operations a holder may call: the tools whose
// permission the role holds, any pack's tools open to every staff account (ADR 0652), and the
// generic reads (record.get, record.list) of the objects it reads. `cos client generate` writes a role's client from this and the staff contract, so a
// customer-facing app that needs a role names no other staff operation (ADR 0451).
const computedRoles: PackRolesFile = {
  version: API_VERSION,
  roles: releasePackExtensions.flatMap((extension) => {
    // Every declared part on (stage 78 step 5): a role's part a pack adds with one is listed.
    const manifest = withAllParts(toManifest(extension));
    const ops = [
      ...coreRegistry.list(),
      ...releasePackTools.filter((op) => op.name.startsWith(`x.${manifest.id}.`)),
      // Any carried pack's tools open to every staff account (ADR 0652: Daily checklists' today,
      // day, tick and done), which a role reaches wherever that pack is installed.
      ...releasePackTools.filter(
        (op) => op.packAnyStaff === true && !op.name.startsWith(`x.${manifest.id}.`),
      ),
    ];
    return Object.entries(manifest.roles ?? {})
      .map(([local, role]) => {
        const held = {
          name: `${manifest.id}.${local}`,
          extension: manifest.id,
          label: role.label,
          permissions: role.permissions,
          read: role.read,
          // Anyone's basics (stage 79): person.find and person.basics.
          ...(role.people ? { people: role.people } : {}),
          // The records it makes or changes itself (ADR 1001): the record writes.
          ...(role.writes ? { writes: role.writes } : {}),
        };
        // The private files of the People it looks after (ADR 2320): the host asks the installed
        // objects (`opensPrivateFiles`), and here none is installed, so the manifest's are read.
        const files = Object.keys(role.looksAfter ?? {}).some((name) => {
          const object = manifest.objects?.[name.slice(manifest.id.length + 1)];
          return (
            object?.customer?.private === true &&
            Object.values(object.fields).some((f) => f.type === "file" && f.members === "private")
          );
        });
        // The faces on its lists of the day (ADR 2334): the same, by the manifest's objects.
        const today = Object.keys(role.today ?? {}).filter(
          (name) => manifest.objects?.[name.slice(manifest.id.length + 1)]?.healthNotes,
        );
        const faces = role.people === "basics" && today.length > 0;
        return {
          name: held.name,
          pack: manifest.id,
          label: role.label,
          description: role.description,
          read: [...role.read].sort(),
          operations: ops
            // Not what only a pack's tool may call: no client of the role ever does.
            .filter((op) => audiencesOf(op).includes("staff") && !op.toolOnly)
            .filter(
              (op) =>
                packRoleReaches(held, op) ||
                (files && PACK_ROLE_PRIVATE_FILES.includes(op.name)) ||
                (faces && [PACK_ROLE_FACES, PACK_ROLE_PHOTO_SERVE].includes(op.name)),
            )
            .map((op) => op.name)
            .sort(),
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }),
  // Each grantable pack permission and the tools a grant of it opens (ADR 0600): a role client
  // generated with grants holds these too (stage 45 step 7).
  grants: releasePackExtensions
    .flatMap((extension) => {
      const manifest = withAllParts(toManifest(extension));
      const tools = releasePackTools.filter((op) => op.name.startsWith(`x.${manifest.id}.`));
      return (manifest.grantable ?? []).map((permission) => ({
        permission,
        pack: manifest.id,
        label: manifest.grantableLabels?.[permission] ?? permission,
        restricted: (manifest.restricted ?? []).includes(permission),
        operations: tools
          .filter(
            (op) =>
              audiencesOf(op).includes("staff") && (op.packGrantable ?? []).includes(permission),
          )
          .map((op) => op.name)
          .sort(),
      }));
    })
    .sort((a, b) => a.permission.localeCompare(b.permission)),
  // The packs each pack requires (Memberships: Bookings), so a client repo's tools bring
  // them: the host installs them first, and a block may use theirs.
  requires: Object.fromEntries(
    releasePackExtensions
      .map((extension) => toManifest(extension))
      .filter((manifest) => manifest.requires?.length)
      .map((manifest): [string, string[]] => [manifest.id, [...(manifest.requires ?? [])]])
      .sort(([a], [b]) => a.localeCompare(b)),
  ),
  // Each pack's tier (ADR 0980, stage 78 step 4), for a product's check and a client repo's tools.
  tiers: Object.fromEntries(
    releasePackExtensions
      .map((extension) => toManifest(extension))
      .map((manifest): [string, "general" | "domain"] => {
        if (!manifest.tier) throw new Error(`packs/${manifest.id} declares no tier`);
        return [manifest.id, manifest.tier];
      })
      .sort(([a], [b]) => a.localeCompare(b)),
  ),
  // The owner's client (stage 60, ADR 0872): the listed operations this release serves to staff.
  owner: { operations: ownerClientOperations(computed.staff) },
};

// Each carried pack's declared parts (stage 78 step 5, ADR 1130), for stage 91's product check:
// the names a product's `features` may list are its switchable ones.
const partsPacks = releasePackExtensions
  .map((extension) => toManifest(extension))
  .filter((manifest) => manifest.parts && Object.keys(manifest.parts).length);
if (partsPacks.length) {
  computedRoles.parts = Object.fromEntries(
    partsPacks.map((manifest) => [manifest.id, partsSummary(manifest)]),
  );
}

// Each carried pack's client entry, read as text for the hooks factory it exports (`cos add`
// writes a client app's account sections with it, stage 48, ADR 0710).
const packClients = import.meta.glob<string>("../../../packs/*/client/index.ts", {
  query: "?raw",
  import: "default",
  eager: true,
});
const hooksFactoryOf = (pack: string): string => {
  const source = Object.entries(packClients).find(([path]) =>
    path.endsWith(`/packs/${pack}/client/index.ts`),
  )?.[1];
  const found = [...(source ?? "").matchAll(/export function (create[A-Za-z]+Hooks)\b/g)].map(
    (m) => m[1] as string,
  );
  if (found.length !== 1) {
    throw new Error(
      `packs/${pack}/client/index.ts must export one create<Name>Hooks for its account sections`,
    );
  }
  return found[0] as string;
};
const portalPacks = releasePackExtensions
  .map((extension) => withAllParts(toManifest(extension)))
  .filter((manifest) => manifest.portal && Object.keys(manifest.portal).length);
if (portalPacks.length) {
  computedRoles.portal = Object.fromEntries(
    portalPacks.map((manifest) => [
      manifest.id,
      {
        hooks: hooksFactoryOf(manifest.id),
        sections: Object.fromEntries(
          Object.entries(manifest.portal ?? {}).map(([key, s]) => [
            key,
            {
              label: s.label,
              order: s.order,
              ...(s.web ? { web: s.web } : {}),
              ...(s.native ? { native: s.native } : {}),
            },
          ]),
        ),
      },
    ]),
  );
}

// scripts/write-api-contract.mjs reads these lines (only it asks for them: they are large).
if ((env as { PRINT_API_CONTRACT?: string }).PRINT_API_CONTRACT === "1") {
  for (const [audience, value] of Object.entries(computed)) {
    console.log(`API_CONTRACT ${audience} ${JSON.stringify(value)}`);
  }
  console.log(`API_CONTRACT roles ${JSON.stringify(computedRoles)}`);
}

const committed = {
  staff: staff as ApiContract,
  customer: customer as ApiContract,
  public: publicContract as ApiContract,
  practitioner: practitioner as ApiContract,
};

describe("the committed roles file", () => {
  it("is every carried pack's roles, with the operations each may call", () => {
    expect(
      computedRoles,
      "api/v1/roles.json differs: run `pnpm --filter @composable-os/core api-contract`.",
    ).toEqual(roles);
  });

  it("gives the owner's client only its listed staff operations, as this release serves them (ADR 0872)", () => {
    const owner = computedRoles.owner?.operations ?? [];
    expect(owner.every((name) => OWNER_CLIENT_OPERATIONS.includes(name))).toBe(true);
    // The approvals and the inbox are built; Today's own operations join when their step does.
    for (const name of [
      "approval.approve",
      "approval.get",
      "approval.list",
      "approval.reject",
      "notification.list",
      "notification.markRead",
      "notification.unreadCount",
      "user.me",
    ]) {
      expect(owner).toContain(name);
    }
    const byName = new Map(computed.staff.operations.map((op) => [op.name, op]));
    for (const name of owner) expect(byName.get(name)?.pack).toBeUndefined();
    expect(owner).not.toContain("record.list");
    expect(owner).not.toContain("approval.decide");
    // Nothing in it is open to customers or the public (ADR 0402).
    const outside = [...computed.customer.operations, ...computed.public.operations];
    expect(outside.filter((op) => OWNER_CLIENT_OPERATIONS.includes(op.name))).toEqual([]);
  });

  it("gives the door role its tools and its reads, and nothing else", () => {
    const door = computedRoles.roles.find((r) => r.name === "ticketing.door");
    expect(door?.operations).toEqual([
      // What it may do, for a screen to offer only that (ADR 1001): every pack role reaches it.
      "access.mine",
      // Every pack role's own read-and-understood list and confirmations (ADR 0702).
      "ack.confirm",
      "ack.mine",
      // The published versions every staff account reads (ADR 0701), on a staff-read object only.
      "content.search",
      "content.staffGet",
      "content.staffList",
      // Its menu of them (stage 79, ADR 1000): every pack role reaches it, as screens.mine.
      "places.mine",
      "record.get",
      "record.list",
      // The screens of the admin it may open (stage 47, ADR 0660): every pack role reaches it.
      "screens.mine",
      // The organisation's time zone alone, its day (ADR 0402, 2026-12-22): every pack role's.
      "settings.timezone",
      // Its own Today (stage 60, ADR 0874): every pack role reaches it, each item gated by what
      // the account could already call.
      "today.get",
      "today.rows",
      // Today's checklists (ADR 0652): every staff account's, the host answering each with only
      // the checklists it may do.
      "x.dailychecks.day",
      "x.dailychecks.done",
      "x.dailychecks.tick",
      "x.dailychecks.today",
      // Knowledge's own list and confirm (ADR 0706): every staff account's, through the host's
      // ack.mine and ack.confirm.
      "x.knowledge.confirm",
      "x.knowledge.toRead",
      // Stock's holder tools (stage 105): every staff account's, in person, each answering only
      // for a stock place the caller holds (a tradie and their van).
      "x.stockkeeping.countMine",
      "x.stockkeeping.myPlaces",
      "x.stockkeeping.myStockAt",
      "x.stockkeeping.myStocktake",
      "x.stockkeeping.myTransfers",
      "x.stockkeeping.partsToAsk",
      "x.ticketing.checkIn",
      "x.ticketing.undoCheckIn",
    ]);
    // Every operation it names is in the staff contract.
    const names = new Set(committed.staff.operations.map((op) => op.name));
    for (const role of computedRoles.roles)
      for (const op of role.operations) expect(names.has(op), op).toBe(true);
  });
});

describe("the committed API contract", () => {
  for (const audience of ["staff", "customer", "public"] as const) {
    it(`for ${audience} is the registry's`, () => {
      const breaking = breakingChanges(committed[audience], computed[audience]);
      expect(
        computed[audience],
        `The ${audience} API differs from api/${API_VERSION}/${audience}.json` +
          (breaking.length
            ? `, and the change would break a client compiled against it (${breaking.join("; ")}): ` +
              "that is a new API version (ADR 0417)."
            : ". If you meant to change the API, run `pnpm --filter @composable-os/core api-contract`."),
      ).toEqual(committed[audience]);
    });
  }

  it("names every tool's pack, and a pack's slice is what a host with only that pack serves", () => {
    for (const audience of ["staff", "customer", "public"] as const) {
      for (const op of committed[audience].operations) {
        expect(op.pack, op.name).toBe(op.name.startsWith("x.") ? op.name.split(".")[1] : undefined);
      }
    }
    for (const pack of releasePackIds) {
      const tools = releasePackTools.filter((op) => op.name.startsWith(`x.${pack}.`));
      const served = contractFor(buildContract([...coreRegistry.list(), ...tools]), "staff");
      expect(forPacks(committed.staff, [pack]), pack).toEqual(served);
    }
    // No pack installed: the core operations only.
    expect(forPacks(committed.staff, [])).toEqual(
      contractFor(buildContract(coreRegistry.list()), "staff"),
    );
  });

  it("names no staff operation to customers or the public", () => {
    const staffOnly = new Set(
      contract.operations.filter((op) => op.audiences.join() === "staff").map((op) => op.name),
    );
    const outside = JSON.stringify([committed.customer, committed.public]);
    expect([...staffOnly].filter((name) => outside.includes(`"${name}"`))).toEqual([]);
  });

  it("each mutation lists the queries it makes stale", () => {
    const update = computed.customer.operations.find((op) => op.name === "me.update");
    expect(update?.kind).toBe("mutation");
    expect(update?.invalidates).toEqual(expect.arrayContaining(["me.get", "my.get", "my.list"]));
    const personUpdate = computed.staff.operations.find((op) => op.name === "person.update");
    expect(personUpdate?.invalidates).toEqual(
      expect.arrayContaining(["person.get", "person.list"]),
    );
  });
});

describe("breaking changes", () => {
  const op = (input: z.ZodObject, name = "fixture.op") =>
    defineOperation({
      name,
      description: "A fixture operation for the contract guard's own test of breaking changes.",
      input,
      output: z.object({ id: z.string() }),
      permission: "records:read",
      risk: "read",
      audiences: ["customer"],
      handler: async () => ({ id: "x" }),
    });
  const before = buildContract([op(z.object({ a: z.string().optional() }))]);

  it("an added optional input is not one", () => {
    const after = buildContract([
      op(z.object({ a: z.string().optional(), b: z.number().optional() })),
    ]);
    expect(breakingChanges(before, after)).toEqual([]);
  });

  it("a newly required input, a removed input and a removed operation are", () => {
    expect(breakingChanges(before, buildContract([op(z.object({ a: z.string() }))]))).toEqual([
      "fixture.op now requires input a",
    ]);
    expect(breakingChanges(before, buildContract([op(z.object({}))]))).toEqual([
      "fixture.op no longer takes input a",
    ]);
    expect(breakingChanges(before, buildContract([]))).toEqual(["fixture.op was removed"]);
  });
});
