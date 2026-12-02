// Object roles (ADR 1080, U28 to U31, spec 86 Part A and Part F): every object says what it is,
// the check holds it to what its role needs, and an object's `act` names only tools and moves it
// has. One test for each rule.
import { describe, expect, it } from "vitest";
import {
  defineTool,
  manifestSchema,
  OBJECT_ROLES,
  objectRole,
  SOLD_WAITING_FOR_EDITOR,
  validateManifest,
  z,
} from "../src/index.ts";
import { toManifest } from "../src/manifest.ts";

const shipmentId = z.string();
const markPacked = defineTool({
  description: "Fixture: marks a parcel packed, ready to send.",
  input: z.object({ parcelId: shipmentId }),
  output: z.object({ ok: z.boolean() }),
  risk: "write",
  handler: () => ({ ok: true }),
});
const markSent = defineTool({
  description: "Fixture: marks a parcel sent, with its tracking.",
  input: z.object({ parcelId: shipmentId, tracking: z.string().optional() }),
  output: z.object({ ok: z.boolean() }),
  risk: "write",
  handler: () => ({ ok: true }),
});
const twoIds = defineTool({
  description: "Fixture: a tool taking two record ids.",
  input: z.object({ parcelId: shipmentId, otherId: shipmentId }),
  output: z.object({ ok: z.boolean() }),
  risk: "write",
  handler: () => ({ ok: true }),
});

type Objects = Record<string, Record<string, unknown>>;

/** A small shop: an item (sold), its variants (sold, partOf item), parcels (work), a log. */
function shop(change: (objects: Objects) => void = () => {}, extra: Record<string, unknown> = {}) {
  const objects: Objects = {
    item: {
      role: "sold",
      label: "Item",
      plural: "Items",
      titleField: "name",
      place: { key: "shop" },
      fields: { name: { type: "text", label: "Name", required: true } },
    },
    variant: {
      role: "sold",
      partOf: "item",
      label: "Variant",
      plural: "Variants",
      titleField: "name",
      fields: {
        name: { type: "text", label: "Name", required: true },
        item: { type: "relation", label: "Item", to: "door.item", required: true },
        price: { type: "currency", label: "Price", required: true },
      },
      sellable: { price: "price" },
    },
    parcel: {
      role: "work",
      label: "Parcel",
      plural: "Parcels",
      titleField: "name",
      place: { key: "shop" },
      fields: {
        name: { type: "text", label: "Name", required: true },
        kind: {
          type: "select",
          label: "Kind",
          options: [
            { value: "post", label: "Post" },
            { value: "collect", label: "Collect" },
          ],
        },
        tracking: { type: "text", label: "Tracking" },
        note: { type: "text", label: "Note" },
        state: {
          type: "select",
          label: "State",
          options: [
            { value: "to_pack", label: "To pack" },
            { value: "packed", label: "Packed" },
            { value: "sent", label: "Sent" },
          ],
        },
      },
      states: {
        field: "state",
        initial: "to_pack",
        moves: [
          { from: "to_pack", to: "packed", by: ["staff"] },
          { from: "packed", to: "to_pack", by: ["staff"] },
          { from: ["to_pack", "packed"], to: "sent", by: ["staff"], final: true },
        ],
      },
      queue: { waiting: ["to_pack", "packed"], order: { field: "createdAt" } },
    },
    delivery: {
      role: "setup",
      label: "Delivery option",
      plural: "Delivery options",
      titleField: "name",
      place: { key: "shop" },
      fields: { name: { type: "text", label: "Name", required: true } },
    },
    guide: {
      role: "library",
      label: "Guide",
      plural: "Guides",
      titleField: "title",
      fields: { title: { type: "text", label: "Title", required: true } },
    },
    ticket: {
      role: "log",
      label: "Ticket",
      plural: "Tickets",
      titleField: "name",
      fields: {
        name: { type: "text", label: "Name" },
        item: { type: "relation", label: "Item", to: "door.item", required: true },
        holder: { type: "relation", label: "Holder", to: "person" },
      },
      byHand: { label: "Add a guest", on: "item", fields: ["holder"] },
    },
  };
  change(objects);
  return validateManifest(
    toManifest({
      id: "door",
      version: "1.0.0",
      contractVersion: 1,
      tools: { markPacked, markSent, twoIds },
      objects: objects as never,
      recordTabs: {
        guests: {
          label: "Guests",
          on: "door.item",
          tab: "guests",
          view: { type: "table", object: "door.ticket", relation: "item" },
        },
      },
      ...extra,
    } as never),
  );
}

const problems = (change: (objects: Objects) => void, extra: Record<string, unknown> = {}) =>
  shop(change, extra).issues.map((i) => `${i.path}: ${i.message}`);

describe("object roles (ADR 1080, spec 86 Part A)", () => {
  it("passes a pack whose every object meets its role", () => {
    const result = shop();
    expect(result.issues).toEqual([]);
    expect(result.warnings).toEqual([]);
  });

  it("names the six roles, and reads an object without one as set-up", () => {
    expect(OBJECT_ROLES).toEqual(["sold", "scheduled", "work", "library", "setup", "log"]);
    expect(objectRole({})).toBe("setup");
    expect(objectRole({ role: "log" })).toBe("log");
    expect(SOLD_WAITING_FOR_EDITOR).toContain("shop.item");
  });

  it("loads a stored manifest without roles, and refuses it at the check", () => {
    const stored = {
      id: "old",
      version: "1.0.0",
      contractVersion: 1,
      objects: {
        thing: {
          label: "Thing",
          plural: "Things",
          titleField: "name",
          fields: { name: { type: "text", label: "Name" } },
        },
      },
    };
    const parsed = manifestSchema.parse(stored);
    expect(parsed.objects.thing?.role).toBeUndefined();
    expect(objectRole(parsed.objects.thing ?? {})).toBe("setup");
    expect(validateManifest(stored).issues.map((i) => i.path)).toEqual(["objects.thing.role"]);
  });

  it("refuses an object with no role", () => {
    expect(
      problems((o) => {
        delete o.guide?.role;
      }),
    ).toEqual([
      "objects.guide.role: guide declares no role: say what it is (sold, scheduled, work, library, setup, log) — ADR 1080, U28",
    ]);
  });

  it("refuses a sold object with nothing sellable on it or a partOf child", () => {
    expect(
      problems((o) => {
        delete o.variant?.partOf;
      }),
    ).toEqual([
      "objects.item.role: item is sold: it (or a child that is partOf it) declares sellable — what is bought",
    ]);
  });

  it("refuses a work object without states or stages", () => {
    expect(
      problems((o) => {
        const parcel = o.parcel as Record<string, unknown>;
        delete parcel.states;
        delete parcel.queue;
        parcel.queue = { waiting: ["to_pack"] };
      }),
    ).toContain(
      "objects.parcel.role: parcel is work: it declares states (or stages) that say what is waiting and what is done",
    );
  });

  it("refuses a work object without a queue", () => {
    expect(
      problems((o) => {
        delete o.parcel?.queue;
      }),
    ).toEqual([
      "objects.parcel.queue: parcel is work: it declares a queue, the states that wait for someone",
    ]);
  });

  it("refuses a queue waiting on a state that does not exist, or is final", () => {
    expect(
      problems((o) => {
        (o.parcel as Record<string, unknown>).queue = { waiting: ["to_pack", "lost", "sent"] };
      }),
    ).toEqual([
      'objects.parcel.queue.waiting.1: parcel\'s queue waits on "lost", which is not a state of its state',
      'objects.parcel.queue.waiting.2: parcel\'s queue waits on "sent", which is final: nothing waits there',
    ]);
  });

  it("lets a work object with stages wait on stage types, never a closed one", () => {
    const deals = (waiting: string[]) =>
      validateManifest({
        id: "sales",
        version: "1.0.0",
        contractVersion: 1,
        objects: {
          stage: {
            role: "setup",
            label: "Stage",
            plural: "Stages",
            titleField: "name",
            fields: {
              name: { type: "text", label: "Name", required: true },
              type: {
                type: "select",
                label: "Type",
                options: [
                  { value: "open", label: "Open" },
                  { value: "won", label: "Won" },
                  { value: "lost", label: "Lost" },
                ],
              },
              position: { type: "number", label: "Position" },
            },
            seed: { lead: { name: "Lead", type: "open", position: 1 } },
          },
          deal: {
            role: "work",
            label: "Deal",
            plural: "Deals",
            titleField: "name",
            fields: {
              name: { type: "text", label: "Name", required: true },
              stage: { type: "relation", label: "Stage", to: "sales.stage" },
            },
            stages: { field: "stage", stage: { type: "type", order: "position" } },
            queue: { waiting },
          },
        },
      }).issues.map((i) => i.message);
    expect(deals(["open", "lead"])).toEqual([]);
    expect(deals(["won"])).toEqual([
      'deal\'s queue waits on "won", which is final: nothing waits there',
    ]);
  });

  it("lets a work object with neither wait on the options of a select field it names", () => {
    expect(
      problems((o) => {
        const parcel = o.parcel as Record<string, unknown>;
        delete parcel.states;
        parcel.queue = { waiting: ["post"], field: "kind" };
      }),
    ).toEqual([]);
    expect(
      problems((o) => {
        const parcel = o.parcel as Record<string, unknown>;
        delete parcel.states;
        parcel.queue = { waiting: ["post"], field: "note" };
      }),
    ).toContain(
      'objects.parcel.queue.field: parcel\'s queue names "note": it must be a select field of parcel',
    );
  });

  // A scheduled object (ADR 1080, amended 2026-12-02): it happens at a time.
  const lesson = (more: Record<string, unknown> = {}) => ({
    role: "scheduled",
    label: "Lesson",
    plural: "Lessons",
    titleField: "name",
    fields: {
      name: { type: "text", label: "Name", required: true },
      startsAt: { type: "datetime", label: "Starts" },
      state: {
        type: "select",
        label: "State",
        options: [
          { value: "on", label: "On" },
          { value: "off", label: "Cancelled" },
        ],
      },
    },
    calendar: { date: "startsAt" },
    ...more,
  });

  it("passes a scheduled object that says when it happens", () => {
    expect(
      problems((o) => {
        o.lesson = lesson();
      }),
    ).toEqual([]);
  });

  it("refuses a scheduled object with no calendar, or worked as a queue", () => {
    expect(
      problems((o) => {
        o.lesson = lesson({ calendar: undefined });
      }),
    ).toEqual([
      "objects.lesson.calendar: lesson is scheduled: it happens at a time, so it declares calendar, the field its time is in",
    ]);
    expect(
      problems((o) => {
        o.lesson = lesson({ queue: { waiting: ["on"], field: "state" } });
      }),
    ).toEqual([
      "objects.lesson.queue: lesson is scheduled: it is drawn on a week calendar with its roll, not worked as a queue",
    ]);
  });

  // A thing a person holds (ADR 1080, amended 2026-12-02): it lives on the person.
  const pass = (more: Record<string, unknown> = {}) => ({
    role: "log",
    heldBy: "person",
    label: "Pass",
    plural: "Passes",
    titleField: "name",
    fields: {
      name: { type: "text", label: "Name" },
      person: { type: "relation", label: "Member", to: "person", readOnly: true },
      item: { type: "relation", label: "Item", to: "door.item" },
      status: {
        type: "select",
        label: "Status",
        options: [
          { value: "active", label: "Active" },
          { value: "past_due", label: "Past due" },
          { value: "ended", label: "Ended" },
        ],
      },
    },
    states: {
      field: "status",
      initial: "active",
      moves: [
        { from: "active", to: "past_due", by: ["host"] },
        { from: ["active", "past_due"], to: "ended", by: ["host"], final: true },
      ],
    },
    ...more,
  });
  const onPerson = {
    recordTabs: {
      guests: {
        label: "Guests",
        on: "door.item",
        tab: "guests",
        view: { type: "table", object: "door.ticket", relation: "item" },
      },
      passes: {
        label: "Passes",
        on: "person",
        tab: "payments",
        view: { type: "table", object: "door.pass", relation: "person" },
      },
    },
  };

  it("passes a held object shown on the person, with a queue for the ones in trouble", () => {
    expect(
      problems((o) => {
        o.pass = pass({ queue: { waiting: ["past_due"] } });
      }, onPerson),
    ).toEqual([]);
  });

  it("refuses heldBy that is not a relation to person, on a role with screens, or not shown on the person", () => {
    expect(
      problems((o) => {
        o.pass = pass({ heldBy: "item" });
      }, onPerson),
    ).toEqual([
      'objects.pass.heldBy: pass.heldBy names "item": it must be a relation (one record) of pass to person, the person who holds it',
    ]);
    expect(
      problems((o) => {
        o.pass = pass({ role: "library" });
      }, onPerson),
    ).toEqual([
      "objects.pass.heldBy: pass is held by a person: it has no screen of its own, so its role is log (it is library)",
    ]);
    // Shown only on the item it came from: a held thing lives on the person.
    expect(
      problems(
        (o) => {
          o.pass = pass();
        },
        {
          recordTabs: {
            ...onPerson.recordTabs,
            passes: {
              ...onPerson.recordTabs.passes,
              on: "door.item",
              tab: "guests",
              view: { type: "table", object: "door.pass", relation: "item" },
            },
          },
        },
      ),
    ).toEqual([
      "objects.pass.heldBy: pass is held by a person: a record tab or panel shows it on the person",
    ]);
  });

  it("refuses a queue on a log nobody holds, and a held queue waiting on a final state", () => {
    expect(
      problems((o) => {
        (o.ticket as Record<string, unknown>).queue = { waiting: ["x"], field: "name" };
      }),
    ).toContain(
      "objects.ticket.queue: ticket is a log: nothing waits in it. Only a work object, or a thing a person holds (heldBy), declares a queue",
    );
    expect(
      problems((o) => {
        o.pass = pass({ queue: { waiting: ["ended"] } });
      }, onPerson),
    ).toEqual([
      'objects.pass.queue.waiting.0: pass\'s queue waits on "ended", which is final: nothing waits there',
    ]);
  });

  it("refuses a library object without a title to search it by", () => {
    expect(
      problems((o) => {
        (o.guide as Record<string, unknown>).titleField = "";
      }),
    ).toContain(
      "objects.guide.titleField: guide is a library: it is searched and listed by its title, so it declares a titleField",
    );
  });

  it("refuses a set-up object worked as a queue", () => {
    expect(
      problems((o) => {
        (o.delivery as Record<string, unknown>).queue = { waiting: ["x"], field: "name" };
      }),
    ).toContain(
      "objects.delivery.queue: delivery is set-up: it is a plain table in settings, not a queue",
    );
  });

  it("reads a set-up object's place as its settings group, and warns on navigation: settings", () => {
    const result = shop((o) => {
      (o.delivery as Record<string, unknown>).navigation = "settings";
    });
    expect(result.issues).toEqual([]);
    expect(result.warnings.map((w) => `${w.code} ${w.path}`)).toEqual([
      "warning objects.delivery.navigation",
    ]);
  });

  it("refuses a log with a place, or in settings", () => {
    expect(
      problems((o) => {
        (o.ticket as Record<string, unknown>).place = { key: "events" };
      }),
    ).toEqual([
      "objects.ticket.place: ticket is a log: it shows on its parent and on the person, never as a tab of its own (U31)",
    ]);
    expect(
      problems((o) => {
        (o.ticket as Record<string, unknown>).navigation = "settings";
      }),
    ).toEqual([
      "objects.ticket.navigation: ticket is a log: it shows on its parent and on the person, never as a settings list",
    ]);
  });

  it("refuses a log nothing shows on its parent or the person", () => {
    expect(problems(() => {}, { recordTabs: {} })).toEqual([
      "objects.ticket.role: ticket is a log: a record tab or panel shows it on its parent or on the person",
    ]);
  });

  it("refuses a log made by hand without the relation it is opened from", () => {
    expect(
      problems((o) => {
        (o.ticket as Record<string, unknown>).byHand = {
          label: "Add a guest",
          fields: ["item", "holder"],
        };
      }),
    ).toEqual([
      "objects.ticket.byHand.on: ticket is a log: it is made by hand only from where it shows, so its form names the relation it is opened from (byHand.on)",
    ]);
  });

  it("refuses byHand.on that is not a relation, or that the form asks", () => {
    expect(
      problems((o) => {
        (o.ticket as Record<string, unknown>).byHand = {
          label: "Add a guest",
          on: "name",
          fields: ["item", "holder"],
        };
      }),
    ).toEqual([
      'objects.ticket.byHand.on: ticket.byHand.on names "name": it must be a relation (one record) of ticket, the record the form is opened on',
    ]);
    expect(
      problems((o) => {
        (o.ticket as Record<string, unknown>).byHand = {
          label: "Add a guest",
          on: "item",
          fields: ["item", "holder"],
        };
      }),
    ).toEqual([
      'objects.ticket.byHand.on: ticket.byHand.on is "item": the form fills it from where it is opened, so it never asks it',
    ]);
  });

  it("refuses partOf that is not a required relation to another object of the pack", () => {
    expect(
      problems((o) => {
        (o.variant as Record<string, unknown>).partOf = "name";
      }),
    ).toContain(
      'objects.variant.partOf: variant.partOf names "name": it must be a relation (one record) of variant to another object of this extension',
    );
    expect(
      problems((o) => {
        const fields = o.variant?.fields as Record<string, Record<string, unknown>>;
        delete fields.item?.required;
      }),
    ).toContain(
      'objects.variant.partOf: variant.partOf names "item": a child always has its parent, so the relation is required (or read-only, set by the pack\'s tools)',
    );
    expect(
      problems((o) => {
        const fields = o.variant?.fields as Record<string, Record<string, unknown>>;
        delete fields.item?.required;
        if (fields.item) fields.item.readOnly = true;
      }),
    ).toEqual([]);
  });

  it("refuses a partOf child with a place or a settings list", () => {
    expect(
      problems((o) => {
        (o.variant as Record<string, unknown>).place = { key: "shop" };
      }),
    ).toEqual([
      "objects.variant.place: variant is part of its parent (partOf): it is edited only inside it, so it suggests no place",
    ]);
    expect(
      problems((o) => {
        (o.variant as Record<string, unknown>).navigation = "settings";
      }),
    ).toEqual([
      "objects.variant.navigation: variant is part of its parent (partOf): it has no settings list of its own",
    ]);
  });
});

describe("an object's depths (act, spec 86 Part F)", () => {
  const act = (value: unknown) =>
    problems((o) => {
      (o.parcel as Record<string, unknown>).act = value;
    });

  it("accepts tools and moves the object has, with when on its fields", () => {
    expect(
      act({
        inPlace: [
          { tool: "markPacked", when: { state: "to_pack" }, undo: { move: "to_pack" } },
          { tool: "markSent", when: { kind: "post", state: "packed" }, final: true },
          { move: "to_pack", label: "Unpack", when: { state: "packed" } },
        ],
        sheet: { tool: "markSent", fields: ["tracking"] },
        expanded: { tabs: ["overview", "history"] },
      }),
    ).toEqual([]);
  });

  it("refuses an unknown tool or move", () => {
    expect(act({ inPlace: [{ tool: "markLost" }, { move: "lost" }] })).toEqual([
      'objects.parcel.act.inPlace.0.tool: "markLost" is not one of this extension\'s tools',
      'objects.parcel.act.inPlace.1.move: "lost" is not a state of parcel a person moves a record to',
    ]);
  });

  it("asks which input takes the record when a tool has more than one id", () => {
    expect(act({ inPlace: [{ tool: "twoIds" }] })).toEqual([
      "objects.parcel.act.inPlace.0.record: twoIds does not take exactly one <record>Id input: name the one that takes parcel's id (record)",
    ]);
    expect(act({ inPlace: [{ tool: "twoIds", record: "parcelId" }] })).toEqual([]);
  });

  it("refuses a sheet field the tool does not take, unless it is mapped to an input", () => {
    expect(act({ sheet: { tool: "markSent", fields: ["note"] } })).toEqual([
      'objects.parcel.act.sheet.fields.0: markSent does not take "note": map "note" to one of its inputs (input)',
    ]);
    expect(
      act({ sheet: { tool: "markSent", fields: ["note"], input: { note: "tracking" } } }),
    ).toEqual([]);
  });

  it("refuses a when on a field the object does not have, or a value it never holds", () => {
    expect(
      act({ inPlace: [{ tool: "markPacked", when: { colour: "red", kind: "drone" } }] }),
    ).toEqual([
      'objects.parcel.act.inPlace.0.when.colour: "colour" is not a field of parcel',
      'objects.parcel.act.inPlace.0.when.kind: "drone" is not one of kind\'s options',
    ]);
  });
});
